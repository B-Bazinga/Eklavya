import {
  BulbulVoice, LANGUAGES, answer, cardsToAnki, makeCards, makeNotes, makePodcast, makeQuiz, newCard, notesToMarkdown, toExcalidraw, wavHead, translateCards, translateNotes, textOf,
  type Answer, type Language, type Told,
} from "@eklavya/engine";
import { doodleFile } from "../board/doodles";
import type { Classroom } from "./classroom";
import { envelope, type Envelope } from "./envelope";
import { settings } from "./settings";
import { store, type Lesson, type QuizResult } from "./store";

export type Part = "notes" | "cards" | "quiz" | "podcast";
export type Work = "making" | "failed" | undefined;

/** Everything that is made from a lesson afterwards. */
export class StudyKit {
  work: Partial<Record<Part | "translate", Work>> = {};
  /** How much of the podcast has been spoken, 0 to 1. */
  progress = 0;
  private abort = new AbortController();
  private running = new Map<Part, Promise<void>>();

  constructor(private room: Classroom) {}

  /** Notes and cards are ready when the student looks for them. */
  prepare() {
    void this.make("notes");
    void this.make("cards");
  }

  stop() {
    this.abort.abort();
    this.abort = new AbortController();
    this.running.clear();
    this.work = {};
  }

  make(part: Part, again = false): Promise<void> {
    const lesson = this.room.lesson;
    if (!lesson || (lesson.kit[part] && !again)) return Promise.resolve();
    const running = this.running.get(part);
    if (running) return running;
    const p = this.run(part, lesson).finally(() => { if (this.running.get(part) === p) this.running.delete(part); });
    this.running.set(part, p);
    return p;
  }

  private async run(part: Part, lesson: Lesson) {
    const { signal } = this.abort;
    this.show(part, "making");
    try {
      const told: Told[] = lesson.beats.filter((b) => b.say).map((b) => {
        const board = b.marks.map(textOf).filter(Boolean).join("; ");
        return { beat: b.id, by: b.by, text: b.say, ...(board && { board }) };
      });
      const job = { route: settings.route(), title: lesson.title, language: lesson.kit.language, told, signal, onUsage() {} };
      if (part === "notes") lesson.kit.notes = await makeNotes(job);
      if (part === "cards") lesson.kit.cards = (await makeCards(job)).map((c) => newCard(c, crypto.randomUUID()));
      if (part === "quiz") lesson.kit.quiz = await makeQuiz(job);
      if (part === "podcast") await this.record(lesson, await makePodcast(job), signal);
      if (signal.aborted) return;
      await store.save(lesson);
      this.show(part, undefined);
    } catch (e) {
      if (signal.aborted) return;
      this.show(part, "failed");
      this.room.trouble(e);
    }
  }

  /** Two voices, spoken side by side, joined with short pauses. */
  private async record(lesson: Lesson, lines: { who: "A" | "B"; text: string }[], signal: AbortSignal) {
    const { language } = lesson.kit;
    const voices = { A: new BulbulVoice(() => settings.route()), B: new BulbulVoice(() => settings.route()) };
    for (const v of Object.values(voices)) Object.assign(v, { language, pace: 1.04 });
    voices.B.speaker = LANGUAGES[language].second;
    this.progress = 0;
    const spoken: Float32Array[][] = Array.from(lines, () => []);
    let done = 0;
    try {
      await Promise.all((["A", "B"] as const).map(async (who) => {
        for (const [i, line] of lines.entries()) {
          if (line.who !== who) continue;
          await voices[who].speak(line.text, (s) => spoken[i]!.push(s), signal);
          signal.throwIfAborted();
          this.progress = ++done / lines.length;
          this.show("podcast", "making");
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
    await store.saveSound(`${lesson.id}/podcast`, all);
    lesson.kit.podcast = { lines: timed, seconds: at, language };
  }

  /** Notes and cards in another language. The learning history of the cards stays. */
  async translate(to: Language) {
    const lesson = this.room.lesson;
    if (!lesson || lesson.kit.language === to) return;
    const { signal } = this.abort;
    const { notes, cards, podcast, language } = lesson.kit;
    this.show("translate", "making");
    try {
      const [n, c] = await Promise.all([
        notes && translateNotes(settings.route(), notes, language, to, signal),
        cards && translateCards(settings.route(), cards, language, to, signal),
      ]);
      lesson.kit = { language: to, ...(podcast && { podcast }), ...(lesson.kit.result && { result: lesson.kit.result }), ...(n && { notes: n }), ...(c && cards && { cards: cards.map((card, i) => ({ ...card, ...c[i]! })) }) };
      await store.save(lesson);
      this.show("translate", undefined);
    } catch (e) {
      if (signal.aborted) return;
      this.show("translate", "failed");
      this.room.trouble(e);
    }
  }

  async answerCard(id: string, a: Answer) {
    const lesson = this.room.lesson;
    if (!lesson?.kit.cards) return;
    lesson.kit.cards = lesson.kit.cards.map((c) => (c.id === id ? answer(c, a) : c));
    this.changed();
    await store.save(lesson).catch(() => this.room.set({ notice: "storage" }));
  }

  saveResult(result: QuizResult) {
    const lesson = this.room.lesson;
    if (!lesson) return;
    lesson.kit.result = result;
    void store.save(lesson).catch(() => this.room.set({ notice: "storage" }));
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

  private show(part: Part | "translate", work: Work) {
    this.work = { ...this.work, [part]: work };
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
