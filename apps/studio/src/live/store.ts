import type { Card, Language, Mark, Material, Message, Move, Notes, Plan, PodcastLine, Point, QuizItem, Reading, Section, Sketch, Source } from "@eklavya/engine";
import { fromBase64, toBase64 } from "@eklavya/engine";
import { pack, unpack, type Packed } from "./opus";

export type StoredBeat = { id: number; say: string; marks: Mark[]; start: number; end: number; panel: number; by: "teacher" | "student" };
export type PenStroke = { points: Point[]; pen: "ink" | "peacock" | "sindoor" };
export type Kit = {
  language: Language;
  /** Notes and cards were put into this language, which no voice speaks. Everything else stays in the one above. */
  read?: Reading;
  /** Notes and cards as they were written. Every translation starts here, so that nothing is lost on the way. */
  source?: { language: Reading; notes?: Notes; cards?: Card[] };
  notes?: Notes; cards?: Card[]; quiz?: QuizItem[]; result?: QuizResult;
  /** The last sentence that each part knows of. The lesson may have gone on since. */
  upTo?: Partial<Record<"notes" | "cards" | "quiz" | "podcast", number>>;
  podcast?: Podcast;
  /** The same in more languages, for friends who speak them. */
  podcasts?: Partial<Record<Language, Podcast>>;
};
export type Podcast = {
  lines: (PodcastLine & { at: number })[]; seconds: number; language: Language;
  /** Where each part begins, by its line. Podcasts from before version 0.9 have none. */
  parts?: { title: string; from: number }[];
  /** What the lesson is called in its language. */
  title?: string;
  /** The last sentence of the lesson that it knows of. */
  upTo?: number;
};
/** All podcasts of a lesson, the first one that was made first. */
export const podcastsOf = (kit: Kit): Podcast[] => [...(kit.podcast ? [kit.podcast] : []), ...Object.values(kit.podcasts ?? {}).filter((p) => !!p)];
/** Where the sound of one of them is kept. */
export const podcastKey = (l: { id: string; kit: Kit }, language: Language) => (!l.kit.podcast || l.kit.podcast.language === language ? `${l.id}/podcast` : `${l.id}/podcast/${language}`);
/** A picture on the board. Its image is stored on its own, because lists of lessons do not need it. */
export type LessonPicture = { w: number; h: number; title: string; credit: string; url: string; /** The text came up to it, see `Layout.picture`. */ close?: boolean };
export type QuizResult = { right: number; of: number; at: number };
export type Lesson = {
  id: string; title: string; question: string; language: Language; created: number; updated: number;
  /** Length of the voice, in seconds. */
  seconds: number;
  beats: StoredBeat[]; sketches: Record<string, Sketch>; strokes: PenStroke[]; /** Its strokes and moved pictures belong to pages with three columns, as they do since version 0.9. */ pages?: true; /** What was drawn on it before. */ before?: { strokes: PenStroke[]; moves?: Record<string, Move> }; sources: Source[]; material: string | null;
  pictures?: Record<string, LessonPicture>;
  /** Where the student put pictures and drawings. */
  moves?: Record<string, Move>;
  /** The subject it was filed under. */
  subject?: string;
  /** Written in advance, to look around in. */
  example?: true;
  memory: Message[]; plan: Plan | null; left: Section[]; kit: Kit;
};
/** What is known about the recording of a class. The video itself is stored on its own. */
export type Film = {
  /** The same as that of its lesson. */
  id: string; title: string; language: Language; seconds: number; made: number;
  /** The last sentence that is in it. The lesson may have gone on since. */
  upTo: number; size: number; chapters: { title: string; at: number }[];
};
/** A folder for lessons that belong together, with documents that all of them may use. */
export type Subject = { id: string; name: string; tone: number; books: string[]; created: number };
export type Learner = { hard: { what: string; lesson: string; at: number }[] };

const RATE = 24000;
let opened: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  return (opened ??= new Promise((resolve, reject) => {
    const r = indexedDB.open("eklavya", 4);
    r.onupgradeneeded = () => { for (const name of ["lessons", "sound", "material", "learner", "pictures", "subjects", "films", "videos"]) if (!r.result.objectStoreNames.contains(name)) r.result.createObjectStore(name); };
    r.onsuccess = () => {
      // Another window may bring a newer version; then this one steps aside.
      r.result.onversionchange = () => { r.result.close(); opened = null; };
      resolve(r.result);
    };
    r.onerror = () => { opened = null; reject(r.error); };
  }));
}

async function run<T>(name: string, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(name, mode);
    const r = f(t.objectStore(name));
    t.oncomplete = () => resolve(r.result);
    t.onerror = t.onabort = () => reject(t.error);
  });
}

async function write(id: string, f: (old: Lesson | undefined) => Lesson | undefined): Promise<void> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction("lessons", "readwrite");
    const s = t.objectStore("lessons");
    const r = s.get(id) as IDBRequest<Lesson | undefined>;
    r.onsuccess = () => { const l = f(r.result); if (l) s.put(l, id); };
    t.oncomplete = () => resolve();
    t.onerror = t.onabort = () => reject(t.error);
  });
}

const toPcm = (pieces: Float32Array[]) => {
  const out = new Int16Array(pieces.reduce((a, p) => a + p.length, 0));
  let at = 0;
  for (const p of pieces) for (const s of p) out[at++] = Math.max(-1, Math.min(1, s)) * 32767;
  return out;
};
const toFloat = (pcm: Int16Array) => Float32Array.from(pcm, (s) => s / 32768);

/** Everything that is kept, in the order in which it is put back. Recordings of classes are not in it: they are made from the rest. */
const ALL = ["lessons", "material", "learner", "pictures", "sound", "subjects"] as const;
const ARRAYS = { u8: Uint8Array, u16: Uint16Array, i16: Int16Array };
const FIRST = "eklavya-lessons-1";

/** One thing as a line of text. JSON has no words for sound and dates. */
export const toLine = (o: unknown) => JSON.stringify(o, function (this: Record<string, unknown>, k, v: unknown) {
  const real = this[k];
  if (real instanceof Date) return { $: "date", d: +real };
  const name = (Object.keys(ARRAYS) as (keyof typeof ARRAYS)[]).find((n) => v instanceof ARRAYS[n]);
  if (!name) return v;
  const a = v as Uint8Array;
  return { $: name, d: toBase64(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)) };
});
export const fromLine = (line: string): unknown => JSON.parse(line, (_, v: { $?: string; d?: unknown }) => {
  if (!v || typeof v !== "object" || !("$" in v)) return v;
  if (v.$ === "date") return new Date(Number(v.d));
  const make = Object.hasOwn(ARRAYS, String(v.$)) ? ARRAYS[v.$ as keyof typeof ARRAYS] : null;
  return make ? new make(fromBase64(String(v.d)).buffer as ArrayBuffer) : v;
});

let kept: Promise<boolean> | undefined;

/** Everything stays in this browser. */
export const store = {
  rate: RATE,
  /** Asks the browser not to throw the lessons away when the disk is nearly full. */
  keep: () => (kept ??= navigator.storage?.persist?.().catch(() => false)),
  lessons: async () => (await run<Lesson[]>("lessons", "readonly", (s) => s.getAll())).sort((a, b) => b.updated - a.updated),
  lesson: (id: string) => run<Lesson | undefined>("lessons", "readonly", (s) => s.get(id)),
  /** Stores the lesson, but not its study kit: that changes only through `change`, so that nobody overwrites it with an older one. */
  save: (l: Lesson) => write(l.id, (old) => ({ ...l, kit: old?.kit ?? l.kit })),
  /** Changes a stored lesson in one step. A lesson that was deleted stays deleted. */
  change: (id: string, f: (l: Lesson) => void) => write(id, (old) => { if (old) f(old); return old; }),
  async remove(id: string) {
    await run("lessons", "readwrite", (s) => s.delete(id));
    for (const name of ["films", "videos"]) await run(name, "readwrite", (s) => s.delete(id));
    for (const name of ["sound", "pictures"]) await run(name, "readwrite", (s) => s.delete(IDBKeyRange.bound(`${id}/`, `${id}/\uffff`)));
  },
  sound: async (key: string) => {
    const pcm = await store.pcm(key);
    return pcm ? toFloat(pcm) : null;
  },
  async pcm(key: string) {
    const kept = await run<Int16Array<ArrayBuffer> | Packed | undefined>("sound", "readonly", (s) => s.get(key));
    return kept && "opus" in kept ? unpack(kept) : kept;
  },
  async saveSound(key: string, pieces: Float32Array[]) {
    const pcm = toPcm(pieces);
    const kept = (await pack(pcm, RATE)) ?? pcm;
    return run("sound", "readwrite", (s) => s.put(kept, key));
  },
  /** The image of a picture, as a data address, so that it also works in exports. */
  picture: (key: string) => run<string | undefined>("pictures", "readonly", (s) => s.get(key)),
  savePicture: (key: string, src: string) => run("pictures", "readwrite", (s) => s.put(src, key)),
  async removeAll() { for (const name of [...ALL, "films", "videos"]) await run(name, "readwrite", (s) => s.clear()); },
  async removeMaterial(id: string) {
    await run("material", "readwrite", (s) => s.delete(id));
    await run("pictures", "readwrite", (s) => s.delete(IDBKeyRange.bound(`material/${id}/`, `material/${id}/\uffff`)));
    for (const s of await store.subjects()) if (s.books.includes(id)) await store.saveSubject({ ...s, books: s.books.filter((b) => b !== id) });
  },
  films: async () => (await run<Film[]>("films", "readonly", (s) => s.getAll())).sort((a, b) => b.made - a.made),
  video: (id: string) => run<Blob | undefined>("videos", "readonly", (s) => s.get(id)),
  async saveFilm(film: Film, video: Blob) { await run("videos", "readwrite", (s) => s.put(video, film.id)); await run("films", "readwrite", (s) => s.put(film, film.id)); },
  async removeFilm(id: string) { for (const name of ["films", "videos"]) await run(name, "readwrite", (s) => s.delete(id)); },
  subjects: async () => (await run<Subject[]>("subjects", "readonly", (s) => s.getAll())).sort((a, b) => a.created - b.created),
  saveSubject: (x: Subject) => run("subjects", "readwrite", (s) => s.put(x, x.id)),
  /** Its lessons and documents stay. */
  async removeSubject(id: string) {
    await run("subjects", "readwrite", (s) => s.delete(id));
    for (const l of await store.lessons()) if (l.subject === id) await store.change(l.id, (x) => { delete x.subject; });
  },
  material: (id: string) => run<Material | undefined>("material", "readonly", (s) => s.get(id)),
  materials: () => run<Material[]>("material", "readonly", (s) => s.getAll()),
  saveMaterial: (m: Material) => run("material", "readwrite", (s) => s.put(m, m.id)),
  learner: async (): Promise<Learner> => (await run<Learner | undefined>("learner", "readonly", (s) => s.get("me"))) ?? { hard: [] },
  saveLearner: (l: Learner) => run("learner", "readwrite", (s) => s.put(l, "me")),

  /** Everything in one file, to take to another browser or into the Windows app. Keys for Sarvam are not in it. */
  async backup(): Promise<Blob> {
    const parts = [`${toLine({ kind: FIRST })}\n`];
    for (const name of ALL) for (const key of await run(name, "readonly", (s) => s.getAllKeys())) {
      const value = await run<unknown>(name, "readonly", (s) => s.get(key));
      parts.push(`${toLine({ name, key, value })}\n`);
    }
    return new Blob(parts, { type: "application/x-ndjson" });
  },
  /** Puts such a file back. What is here already stays, unless the file has a newer one. Answers with the number of lessons. */
  async restore(file: Blob): Promise<number> {
    const lines = (await file.text()).split("\n").filter(Boolean);
    const first = (() => { try { return fromLine(lines.shift() ?? "") as { kind?: string }; } catch { return null; } })();
    if (first?.kind !== FIRST) throw new Error("Not a file of Eklavya");
    let n = 0;
    for (const line of lines) {
      const { name, key, value } = fromLine(line) as { name: (typeof ALL)[number]; key: string; value: unknown };
      if (!ALL.includes(name) || typeof key !== "string" || !value) continue;
      if (name === "pictures" && !/^data:image\//.test(String(value))) continue;
      if (name === "learner") {
        const mine = await store.learner();
        const theirs = (value as Learner).hard ?? [];
        await store.saveLearner({ hard: [...mine.hard, ...theirs.filter((h) => !mine.hard.some((m) => m.at === h.at))].sort((a, b) => a.at - b.at).slice(-30) });
        continue;
      }
      if (name === "lessons") {
        const old = await store.lesson(key);
        if (old && old.updated >= (value as Lesson).updated) continue;
        if (!(value as Lesson).example) n++;
      }
      await run(name, "readwrite", (s) => s.put(value, key));
    }
    return n;
  },
};
