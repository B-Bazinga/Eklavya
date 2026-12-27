import {
  BulbulVoice, LANGUAGES, answer, cardsToAnki, find, makeCards, makeDetails, makeNotes, makePodcast, makeQuiz, newCard, notesToMarkdown, toExcalidraw, wavHead, translateCards, translateNotes, textOf,
  type Answer, type Language, type Notes, type Piece, type Told, type Usage,
} from "@eklavya/engine";
import { doodleFile } from "../board/doodles";
import type { Classroom } from "./classroom";
import { envelope, type Envelope } from "./envelope";
import { settings } from "./settings";
import { store, type Kit, type Lesson, type QuizResult } from "./store";

export type Part = "notes" | "cards" | "quiz" | "podcast";
export type Work = "making" | "failed" | undefined;

/** Everything that is made from a lesson afterwards. */
export class StudyKit {
  private works = new Map<string, Partial<Record<Part | "translate" | "details", Work>>>();
  private spoken = new Map<string, number>();
  private abort = new AbortController();
  private running = new Map<string, Promise<void>>();

  constructor(private room: Classroom) {}

  /** What is being made for the lesson that is open. */
  get work() { return this.works.get(this.room.lesson?.id ?? "") ?? {}; }
  /** How much of its podcast has been spoken, 0 to 1. */
  get progress() { return this.spoken.get(this.room.lesson?.id ?? "") ?? 0; }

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
        const notes = await makeNotes(job);
        // The notes can be read while they are being written out.
        await this.put(id, (k) => { k.notes = notes; k.upTo = { ...k.upTo, notes: upTo }; });
        change = () => {};
        if (settings.depth !== "short") void this.write(id, job, notes, pieces);
      } else if (part === "cards") {
        const cards = (await makeCards(job)).map((c) => newCard(c, crypto.randomUUID()));
        change = (k) => { const old = known < 0 ? [] : k.cards ?? []; k.cards = [...old, ...cards.filter((c) => !old.some((o) => o.front === c.front))]; };
      } else if (part === "quiz") {
        const quiz = await makeQuiz(job);
        change = (k) => { k.quiz = quiz; };
      } else {
        const podcast = await this.record(id, kit.language, await makePodcast(job), signal);
        change = (k) => { k.podcast = podcast; };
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
      await makeDetails(job, notes, (q) => find(pieces, q, 5).map((p) => `${p.page ? `(page ${p.page}) ` : ""}${p.text}`).join("\n\n"), async (i, detail) => {
        await this.put(id, (k) => { const s = k.notes?.sections[i]; if (s && s.title === notes.sections[i]!.title) s.detail = detail; });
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
      const board = b.marks.map(textOf).filter(Boolean).join("; ");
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
    this.spoken.set(id, 0);
    const spoken: Float32Array[][] = Array.from(lines, () => []);
    let done = 0;
    try {
      await Promise.all((["A", "B"] as const).map(async (who) => {
        for (const [i, line] of lines.entries()) {
          if (line.who !== who) continue;
          await voices[who].speak(line.text, (s) => spoken[i]!.push(s), signal);
          signal.throwIfAborted();
          cost?.spoken(line.text);
          this.spoken.set(id, ++done / lines.length);
          this.show(id, "podcast", "making");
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
    await store.saveSound(`${id}/podcast`, all);
    return { lines: timed, seconds: at, language };
  }

  /** Notes and cards in another language. The learning history of the cards stays. */
  async translate(to: Language) {
    const lesson = this.room.lesson;
    if (!lesson || lesson.kit.language === to) return;
    const { signal } = this.abort;
    const { id } = lesson;
    const { notes, cards, language } = lesson.kit;
    this.show(id, "translate", "making");
    try {
      const [n, c] = await Promise.all([
        notes && translateNotes(settings.route(), notes, language, to, signal),
        cards && translateCards(settings.route(), cards, language, to, signal),
      ]);
      await this.put(id, (k) => {
        k.language = to;
        // A quiz is not translated: its wrong answers have to be mistakes in that language too.
        delete k.quiz;
        if (n) k.notes = n;
        if (c && cards) k.cards = k.cards?.map((card) => { const i = cards.findIndex((x) => x.id === card.id); return i < 0 ? card : { ...card, ...c[i]!, memory: card.memory }; });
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

  async podcast(): Promise<{ file: Blob; envelope: Envelope } | null> {
    const sound = this.room.lesson && (await store.pcm(`${this.room.lesson.id}/podcast`));
    return sound ? { file: new Blob([wavHead(sound.length, store.rate), sound], { type: "audio/wav" }), envelope: envelope(sound, store.rate) } : null;
  }

  async export(what: "notes" | "cards" | "podcast" | "board" | "picture") {
    const lesson = this.room.lesson;
    if (!lesson) return;
    const { kit, title } = lesson;
    if (what === "notes" && kit.notes) save(`${title}.md`, new Blob([notesToMarkdown(title, kit.notes, lesson.sources)], { type: "text/markdown" }));
    if (what === "cards" && kit.cards) save(`${title}.txt`, new Blob([cardsToAnki(kit.cards)], { type: "text/plain" }));
    if (what === "podcast") {
      const p = await this.podcast();
      if (p) save(`${title}.wav`, p.file);
    }
    if (what === "board" && this.room.view) save(`${title}.excalidraw`, new Blob([toExcalidraw(this.room.view.shown(), doodleFile)], { type: "application/json" }));
    if (what === "picture" && this.room.view) save(`${title}.png`, await this.room.view.picture());
  }

  private show(id: string, part: Part | "translate" | "details", work: Work) {
    this.works.set(id, { ...this.works.get(id), [part]: work });
    this.changed();
  }
  private changed() { this.room.set({ version: this.room.state.version + 1 }); }
}

function save(name: string, blob: Blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name.replace(/[\\/:*?"<>|]+/g, " ").trim();
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
