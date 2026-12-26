import type { Card, Language, Mark, Material, Message, Notes, Plan, PodcastLine, Point, QuizItem, Section, Sketch, Source } from "@eklavya/engine";

export type StoredBeat = { id: number; say: string; marks: Mark[]; start: number; end: number; panel: number; by: "teacher" | "student" };
export type PenStroke = { points: Point[]; pen: "ink" | "peacock" | "sindoor" };
export type Kit = {
  language: Language;
  notes?: Notes; cards?: Card[]; quiz?: QuizItem[];
  podcast?: { lines: (PodcastLine & { at: number })[]; seconds: number; language: Language };
};
export type Lesson = {
  id: string; title: string; question: string; language: Language; created: number; updated: number;
  /** Length of the voice, in seconds. */
  seconds: number;
  beats: StoredBeat[]; sketches: Record<string, Sketch>; strokes: PenStroke[]; sources: Source[]; material: string | null;
  memory: Message[]; plan: Plan | null; left: Section[]; kit: Kit;
};
export type Learner = { hard: { what: string; lesson: string; at: number }[] };

const RATE = 24000;
let opened: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  return (opened ??= new Promise((resolve, reject) => {
    const r = indexedDB.open("eklavya", 1);
    r.onupgradeneeded = () => { for (const name of ["lessons", "sound", "material", "learner"]) r.result.createObjectStore(name); };
    r.onsuccess = () => resolve(r.result);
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

const toPcm = (pieces: Float32Array[]) => {
  const out = new Int16Array(pieces.reduce((a, p) => a + p.length, 0));
  let at = 0;
  for (const p of pieces) for (const s of p) out[at++] = Math.max(-1, Math.min(1, s)) * 32767;
  return out;
};
const toFloat = (pcm: Int16Array) => Float32Array.from(pcm, (s) => s / 32768);

/** Everything stays in this browser. */
export const store = {
  rate: RATE,
  lessons: async () => (await run<Lesson[]>("lessons", "readonly", (s) => s.getAll())).sort((a, b) => b.updated - a.updated),
  lesson: (id: string) => run<Lesson | undefined>("lessons", "readonly", (s) => s.get(id)),
  save: (l: Lesson) => run("lessons", "readwrite", (s) => s.put(l, l.id)),
  async remove(id: string) {
    await run("lessons", "readwrite", (s) => s.delete(id));
    await run("sound", "readwrite", (s) => s.delete(IDBKeyRange.bound(`${id}/`, `${id}/\uffff`)));
  },
  sound: async (key: string) => {
    const pcm = await run<Int16Array | undefined>("sound", "readonly", (s) => s.get(key));
    return pcm ? toFloat(pcm) : null;
  },
  saveSound: (key: string, pieces: Float32Array[]) => run("sound", "readwrite", (s) => s.put(toPcm(pieces), key)),
  material: (id: string) => run<Material | undefined>("material", "readonly", (s) => s.get(id)),
  materials: () => run<Material[]>("material", "readonly", (s) => s.getAll()),
  saveMaterial: (m: Material) => run("material", "readwrite", (s) => s.put(m, m.id)),
  learner: async (): Promise<Learner> => (await run<Learner | undefined>("learner", "readonly", (s) => s.get("me"))) ?? { hard: [] },
  saveLearner: (l: Learner) => run("learner", "readwrite", (s) => s.put(l, "me")),
};
