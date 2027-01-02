import {
  BulbulVoice, LANGUAGES, SarvamError, answer, find, makeCards, makeDetails, makeNotes, makePodcast, makeQuiz, newCard, translate, wavHead, translateCards, translateNotes, isSpoken, textOf,
  type Answer, type Language, type Notes, type Reading, type Piece, type Told, type Usage,
} from "@eklavya/engine";
import { doodleFile } from "../board/doodles";
import { chartPicture } from "../board/mermaid";
import type { Classroom } from "./classroom";
import { envelope, type Envelope } from "./envelope";
import { download, makeFile, type FileKind } from "./files";
import { folder } from "./folder";
import { journal } from "./journal";
import { settings } from "./settings";
import { podcastKey, store, type Kit, type Lesson, type Podcast, type QuizResult } from "./store";

export type Part = "notes" | "cards" | "quiz" | "podcast";
export type Work = "making" | "failed" | undefined;

/** Everything that is made from a lesson afterwards. */
export class StudyKit {
  private works = new Map<string, Partial<Record<Part | "translate" | "details" | "file" | `podcast ${Language}`, Work>>>();
  private spoken = new Map<string, number>();
  private keeping: Promise<void> = Promise.resolve();
  private abort = new AbortController();
  private running = new Map<string, Promise<void>>();

  constructor(private room: Classroom) {}

  /** What is being made for the lesson that is open. */
  get work() { return this.works.get(this.room.lesson?.id ?? "") ?? {}; }
  /** How much of its podcast in a language has been spoken, 0 to 1. */
  progress(language: Language) { return this.spoken.get(`${this.room.lesson?.id} ${language}`) ?? 0; }

  /** Notes and cards are ready when the student looks for them, and know the whole lesson. */
  prepare() {
    for (const part of ["notes", "cards"] as const) void this.make(part, this.isOld(part));
  }

  /** What there is already learns what was said since. */
  refresh() {
    for (const part of ["notes", "cards"] as const) if (this.isOld(part)) void this.make(part, true);
  }

  /** The lesson went on after this part was made. */
  isOld(part: Part, lesson = this.room.lesson): boolean {
    const known = lesson?.kit.upTo?.[part];
    return !!lesson?.kit[part] && known !== undefined && lesson.beats.filter((b) => b.say && b.id > known).length >= 3;
  }

  /** For when everything is deleted. Leaving a lesson stops nothing: a podcast is finished also when nobody watches. */
  stop() {
    this.abort.abort();
    this.abort = new AbortController();
    this.running.clear();
    this.works.clear();
  }

  make(part: Part, again = false): Promise<void> {
    const lesson = this.room.lesson;
    if (!lesson || (lesson.kit[part] && !again)) return Promise.resolve();
    if (part === "podcast") return this.makePodcast(lesson.kit.language);
    const name = `${lesson.id}/${part}`;
    const running = this.running.get(name);
    if (running) return running;
    const p = this.run(part, lesson).finally(() => { if (this.running.get(name) === p) this.running.delete(name); });
    this.running.set(name, p);
    return p;
  }

  /** Changes the kit where it is stored, and in the lesson that is open. */
  private async put(id: string, change: (kit: Kit) => void) {
    const open = this.room.lesson;
    if (open?.id === id) change(open.kit);
    await store.change(id, (l) => { if (l !== open) change(l.kit); });
  }

  /** Two voices talk the lesson through, in any language: another one than that of the lesson, for a friend. */
  async makePodcast(language: Language): Promise<void> {
    const lesson = this.room.lesson;
    if (!lesson) return;
    const { id } = lesson;
    const name = `${id}/podcast ${language}`;
    if (this.running.has(name)) return this.running.get(name);
    const { signal } = this.abort;
    const p = (async () => {
      this.show(id, `podcast ${language}`, "making");
      this.show(id, "podcast", "making");
      let failed = false;
      try {
        const upTo = lesson.beats.filter((b) => b.say).at(-1)?.id ?? 0;
        const route = settings.route();
        const [parts, [title = lesson.title]] = await Promise.all([makePodcast({ ...this.job(lesson), language }), translate(route, [lesson.title], lesson.language, language, signal).catch(() => [lesson.title])]);
        const made = await this.record(id, language, parts.flatMap((x) => x.lines), signal);
        let from = 0;
        const starts = parts.map((x) => { const at = from; from += x.lines.length; return { title: x.title, from: at }; });
        const podcast: Podcast = { ...made.podcast, parts: starts, title, upTo };
        signal.throwIfAborted();
        // Where it is kept depends on what is there by now, so two that are ready at once take turns.
        await (this.keeping = this.keeping.catch(() => {}).then(async () => {
          const now = await store.lesson(id);
          if (!now) return;
          await store.saveSound(podcastKey(now, language), made.sound);
          await this.put(id, (k) => {
            if (!k.podcast || k.podcast.language === language) { k.podcast = podcast; k.upTo = { ...k.upTo, podcast: upTo }; }
            else k.podcasts = { ...k.podcasts, [language]: podcast };
          });
        }));
      } catch (e) {
        if (signal.aborted) return;
        failed = true;
        if (this.room.lesson?.id === id) this.room.trouble(e);
      }
      this.show(id, `podcast ${language}`, failed ? "failed" : undefined);
      this.show(id, "podcast", undefined);
    })().finally(() => this.running.delete(name));
    this.running.set(name, p);
    return p;
  }

  private async run(part: Part, lesson: Lesson) {
    const { signal } = this.abort;
    const { id, kit } = lesson;
    this.show(id, part, "making");
    try {
      const said = lesson.beats.filter((b) => b.say);
      const upTo = said.at(-1)?.id ?? 0;
      // Cards that were practised stay as they are. Only what is new gets new ones.
      const known = part === "cards" && kit.cards ? kit.upTo?.cards ?? -1 : -1;
      const job = this.job(lesson, known);
      let change: (k: Kit) => void;
      if (part === "notes") {
        const pieces = this.room.pieces;
        const made = await makeNotes(job);
        const notes = kit.read ? await translateNotes(job.route, made, job.language, kit.read, signal) : made;
        // The notes can be read while they are being written out.
        await this.put(id, (k) => { k.notes = notes; delete k.source; k.upTo = { ...k.upTo, notes: upTo }; });
        change = () => {};
        if (settings.depth !== "short") void this.write(id, job, notes, pieces);
      } else if (part === "cards") {
        const made = await makeCards(job);
        const cards = (kit.read ? await translateCards(job.route, made, job.language, kit.read, signal) : made).map((c) => newCard(c, crypto.randomUUID()));
        change = (k) => { const old = known < 0 ? [] : k.cards ?? []; k.cards = [...old, ...cards.filter((c) => !old.some((o) => o.front === c.front))]; delete k.source; };
      } else {
        const quiz = await makeQuiz(job);
        change = (k) => { k.quiz = quiz; };
      }
      if (signal.aborted) return;
      await this.put(id, (k) => { change(k); k.upTo = { ...k.upTo, [part]: upTo }; });
      this.show(id, part, undefined);
    } catch (e) {
      if (signal.aborted) return;
      this.show(id, part, "failed");
      if (this.room.lesson?.id === id) this.room.trouble(e);
    }
  }

  /** Writes the notes out in detail, section by section. What is there already stays. */
  private async write(id: string, job: Parameters<typeof makeDetails>[0], notes: Notes, pieces: Piece[]) {
    if (this.works.get(id)?.details === "making") return;
    this.show(id, "details", "making");
    try {
      await makeDetails(job, notes, (q) => find(pieces, q, 5).map((p) => `${p.page ? `(page ${p.page}) ` : ""}${p.text}`).join("\n\n"), async (i, written) => {
        const read = this.room.lesson?.id === id ? this.room.lesson.kit.read : undefined;
        const detail = read ? (await translateNotes(job.route, { summary: "", confused: "", sections: [{ ...notes.sections[i]!, detail: written }] }, job.language, read, job.signal)).sections[0]!.detail! : written;
        await this.put(id, (k) => { const s = k.notes?.sections[i]; if (s && s.title === notes.sections[i]!.title) { s.detail = detail; delete k.source; } });
        this.show(id, "details", "making");
      });
    } catch (e) {
      if (!job.signal.aborted && this.room.lesson?.id === id) this.room.trouble(e);
    }
    this.show(id, "details", undefined);
  }

  /** For notes that were written before, or whose details could not be written. */
  async detail() {
    const lesson = this.room.lesson;
    if (lesson?.kit.notes) await this.write(lesson.id, this.job(lesson), lesson.kit.notes, this.room.pieces);
  }

  private job(lesson: Lesson, after = -1) {
    const { cost } = this.room;
    const told: Told[] = lesson.beats.filter((b) => b.say && b.id > after).map((b) => {
      const board = b.marks.map((m) => (m.kind === "chart" && m.form !== "dots" ? `${m.text}: ${m.data.map((d) => `${d.label} ${d.value}${m.unit}`).join(", ")}` : m.kind === "fact" || m.kind === "term" ? `${m.text}: ${m.means}` : textOf(m))).filter(Boolean).join("; ");
      return { beat: b.id, by: b.by, text: b.say, ...(board && { board }) };
    });
    return { style: settings.board.notes, route: settings.route(), title: lesson.title, language: lesson.kit.language, told, signal: this.abort.signal, onUsage: (u: Usage) => cost?.usage("sarvam-105b-conversations", u) };
  }

  /** Two voices, spoken side by side, joined with short pauses. */
  private async record(id: string, language: Language, lines: { who: "A" | "B"; text: string }[], signal: AbortSignal) {
    const { cost } = this.room;
    const voices = { A: new BulbulVoice(() => settings.route()), B: new BulbulVoice(() => settings.route()) };
    for (const v of Object.values(voices)) Object.assign(v, { language, pace: 1.04 });
    voices.B.speaker = LANGUAGES[language].second;
    const name = `${id} ${language}`;
    this.spoken.set(name, 0);
    const spoken: Float32Array[][] = Array.from(lines, () => []);
    let done = 0;
    try {
      await Promise.all((["A", "B"] as const).map(async (who) => {
        for (const [i, line] of lines.entries()) {
          if (line.who !== who) continue;
          // One sentence that gets stuck must not cost the whole podcast. It is spoken again over a new connection.
          for (let attempt = 1; ; attempt++) {
            try { await voices[who].speak(line.text, (s) => spoken[i]!.push(s), signal); break; }
            catch (e) {
              if (signal.aborted || attempt === 4 || !(e instanceof SarvamError && (e.kind === "busy" || e.kind === "network"))) throw e;
              spoken[i] = [];
              voices[who].close();
              await new Promise((r) => setTimeout(r, attempt * 1500));
            }
          }
          signal.throwIfAborted();
          cost?.spoken(line.text);
          this.spoken.set(name, ++done / lines.length);
          this.show(id, `podcast ${language}`, "making");
        }
      }));
    } finally {
      voices.A.close();
      voices.B.close();
    }
    let at = 0;
    const all: Float32Array[] = [];
    const timed = lines.map((l, i) => {
      const line = { ...l, at };
      all.push(...spoken[i]!, new Float32Array(Math.round(store.rate * 0.22)));
      at += spoken[i]!.reduce((a, s) => a + s.length, 0) / store.rate + 0.22;
      return line;
    });
    return { podcast: { lines: timed, seconds: at, language }, sound: all };
  }

  /** Notes and cards in another language. The learning history of the cards stays. */
  async translate(to: Reading) {
    const lesson = this.room.lesson;
    if (!lesson || (lesson.kit.read ?? lesson.kit.language) === to) return;
    const { signal } = this.abort;
    const { id } = lesson;
    const { notes, cards } = lesson.kit;
    const source = lesson.kit.source ?? { language: lesson.kit.read ?? lesson.kit.language, ...(notes && { notes }), ...(cards && { cards }) };
    const from = source.language;
    this.show(id, "translate", "making");
    try {
      const [n, c] = await Promise.all([
        source.notes && translateNotes(settings.route(), source.notes, from, to, signal),
        source.cards && translateCards(settings.route(), source.cards, from, to, signal),
      ]);
      await this.put(id, (k) => {
        if (isSpoken(to)) {
          // A quiz is not translated: its wrong answers have to be mistakes in that language too.
          if (k.language !== to) delete k.quiz;
          k.language = to;
          delete k.read;
        } else k.read = to;
        if (to === from) delete k.source;
        else k.source = source;
        if (n) k.notes = n;
        if (c) k.cards = k.cards?.map((card) => { const i = source.cards!.findIndex((x) => x.id === card.id); return i < 0 ? card : { ...card, ...c[i]!, memory: card.memory }; });
      });
      this.show(id, "translate", undefined);
    } catch (e) {
      if (signal.aborted) return;
      this.show(id, "translate", "failed");
      if (this.room.lesson?.id === id) this.room.trouble(e);
    }
  }

  async answerCard(id: string, a: Answer) {
    const lesson = this.room.lesson;
    const card = lesson?.kit.cards?.find((c) => c.id === id);
    if (!lesson || !card) return;
    const after = answer(card, a);
    await this.put(lesson.id, (k) => { k.cards = k.cards?.map((c) => (c.id === id ? after : c)); }).catch(() => this.room.set({ notice: "storage" }));
    this.changed();
  }

  saveResult(result: QuizResult) {
    const lesson = this.room.lesson;
    if (lesson) void this.put(lesson.id, (k) => { k.result = result; }).catch(() => this.room.set({ notice: "storage" }));
  }

  async podcast(language: Language): Promise<{ file: Blob; envelope: Envelope } | null> {
    const sound = this.room.lesson && (await store.pcm(podcastKey(this.room.lesson, language)));
    return sound ? { file: new Blob([wavHead(sound.length, store.rate), sound], { type: "audio/wav" }), envelope: envelope(sound, store.rate) } : null;
  }

  /** One part of the open lesson as a file. */
  async export(what: FileKind, language?: Language) {
    const { lesson, view } = this.room;
    if (!lesson) return;
    this.show(lesson.id, "file", "making");
    try { await download(lesson, what, language, view ? () => view.shown() : undefined, doodleFile, chartPicture); this.show(lesson.id, "file", undefined); }
    catch (e) { journal("file", { what, error: String(e) }); this.show(lesson.id, "file", "failed"); }
  }

  /** Gives the podcast to another program, like a messenger. Where that is not possible it is saved. */
  async share(language: Language) {
    const { lesson } = this.room;
    if (!lesson) return;
    this.show(lesson.id, "file", "making");
    try {
      const made = await makeFile(lesson, "podcast", language);
      if (made) {
        const file = new File([made.blob], made.name, { type: made.blob.type });
        const data = { files: [file], title: made.about.title, text: made.about.description };
        const given = navigator.canShare?.(data) && (await navigator.share(data).then(() => true, (e: unknown) => (e as Error).name === "AbortError"));
        if (!given) await folder.save(made.name, made.blob, made.about.folder);
      }
      this.show(lesson.id, "file", undefined);
    } catch (e) { journal("share", { error: String(e) }); this.show(lesson.id, "file", "failed"); }
  }

  private show(id: string, part: Part | "translate" | "details" | "file" | `podcast ${Language}`, work: Work) {
    this.works.set(id, { ...this.works.get(id), [part]: work });
    this.changed();
  }
  private changed() { this.room.set({ version: this.room.state.version + 1 }); }
}
