import { doodleOf } from "../board/doodles";
import type { Beat, Mark } from "../chalk/types";
import { SarvamError } from "../sarvam/route";

/** Plays sound. Its clock stands still while paused, and everything follows it. */
export type Output = {
  now(): number;
  /** Plays samples at a time on the clock. */
  play(samples: Float32Array, at: number): void;
  pause(): void;
  resume(): void;
  /** Lower, while somebody may be saying something. */
  soften?(on: boolean): void;
  /** Forgets everything that has not been heard yet. */
  cut(): void;
};

/** Turns a sentence into sound, piece by piece. */
export type Voice = {
  rate: number;
  speak(text: string, onSamples: (samples: Float32Array) => void, signal: AbortSignal): Promise<void>;
};

export type ConductorEvents = {
  beat?(beat: Beat, start: number): void;
  mark?(mark: Mark, start: number, duration: number): void;
  /** `sound` is what was heard; it is empty when there was no voice. */
  beatEnd?(beat: Beat, start: number, end: number, sound: Float32Array[]): void;
  /** Everything given so far has been said and drawn. */
  done?(): void;
  /** There is something to play: from now on `tick` has to be called, until `idle`. */
  wake?(): void;
  /** The voice failed; the lesson goes on in writing. */
  voiceLost?(error: unknown): void;
};

type Playing = {
  beat: Beat;
  marks: Mark[];
  pieces: Float32Array[];
  scheduled: number;
  sound: number;
  complete: boolean;
  requested: boolean;
  silent: boolean;
  start: number | null;
  nextMark: number;
  marksEnd: number;
  soundEnd: number;
};

const GAP = 0.14;
const LEAD = 0.06;
const AHEAD = 2;

/** Seconds a sentence will take, before its sound is known. */
export function guess(text: string): number {
  // Indian scripts write vowels as separate signs, so signs do not count.
  const letters = text.replace(/\p{M}/gu, "").length;
  return letters ? 0.35 + letters * 0.066 : 0;
}

/** Seconds a hand needs for a mark. */
export function handTime(mark: Mark): number {
  const words = (s: string) => 0.25 + s.replace(/\p{M}/gu, "").length * 0.034;
  switch (mark.kind) {
    case "panel": case "heading": case "note": case "bullet": return Math.min(2.6, words(mark.text));
    case "term": case "fact": return Math.min(2.8, words(mark.text + mark.means));
    case "chart": return 1.6;
    case "math": return Math.min(2.4, 0.4 + mark.tex.length * 0.03);
    case "quote": return Math.min(5, 0.5 + mark.text.length * 0.014);
    case "write": return Math.min(9, 0.6 + mark.text.length * 0.014);
    case "code": return Math.min(3.5, 0.4 + mark.text.length * 0.014);
    case "node": case "step": return (doodleOf(mark) ? 1.05 : 0.6) + Math.min(0.7, mark.text.length * 0.025);
    case "event": return 0.55 + Math.min(0.7, mark.text.length * 0.025);
    case "edge": case "arrow": return 0.45 + (mark.text ? 0.3 : 0);
    case "row": case "table": return 0.8;
    case "plot": return 1.8;
    case "picture": return 0.05;
    case "diagram": case "cycle": case "sketch": return "text" in mark && mark.text ? 0.4 : 0.05;
    case "timeline": return 0.7;
    case "divider": return 0.25;
    case "mermaid": return 0.5;
    case "show": return 0.55;
    default: return 0.45;
  }
}

/**
 * Plays beats: one sentence and its marks at a time. Sentences are turned into
 * sound ahead of time, marks may still arrive while their sentence is heard.
 */
export class Conductor {
  private queue: Playing[] = [];
  private free = 0;
  private held = false;
  private wasBusy = false;
  private work: AbortController = new AbortController();
  private speaking = false;
  private mute = false;
  /** Sentences in a row that got no voice. */
  private lost = 0;

  constructor(private out: Output, private voice: Voice, private on: ConductorEvents = {}) {}

  get busy() {
    return this.queue.length > 0;
  }

  /** Nothing to do for `tick`. */
  get idle() {
    return !this.queue.length && !this.wasBusy;
  }

  /** Sentences that are not finished yet. */
  get pending() {
    return this.queue.length;
  }

  add(beat: Beat) {
    this.queue.push({
      beat, marks: [...beat.marks], pieces: [], scheduled: 0, sound: 0, complete: !beat.say, requested: !beat.say, silent: !beat.say,
      start: null, nextMark: 0, marksEnd: 0, soundEnd: 0,
    });
    this.wasBusy = true;
    this.on.wake?.();
    this.request();
  }

  mark(beatId: number, mark: Mark) {
    const p = this.queue.find((q) => q.beat.id === beatId);
    // The sentence may be over already; its mark is then drawn right away.
    if (p) {
      if (!p.marks.includes(mark)) p.marks.push(mark);
    } else this.on.mark?.(mark, this.out.now(), handTime(mark) * 0.7);
  }

  hold() {
    this.held = true;
    this.out.pause();
  }

  /** Goes on, but quietly. */
  soften(on: boolean) {
    this.out.soften?.(on);
  }

  release() {
    this.held = false;
    this.out.resume();
  }

  /** Stops for good. Answers with the beats that were not finished. */
  cut(): Beat[] {
    this.work.abort();
    this.work = new AbortController();
    this.speaking = false;
    this.out.cut();
    const rest = this.queue.map((p) => p.beat);
    this.queue = [];
    this.free = 0;
    this.wasBusy = false;
    if (this.held) this.release();
    return rest;
  }

  /** Call often, about 60 times a second. */
  tick() {
    if (this.held) return;
    const now = this.out.now();
    for (let p = this.queue[0]; p; p = this.queue[0]) {
      if (p.start === null) {
        if (!p.pieces.length && !p.complete) return;
        const start = Math.max(this.free, now + LEAD);
        if (start > now + LEAD + 0.05) return;
        p.start = p.soundEnd = p.marksEnd = start;
        this.on.beat?.(p.beat, start);
      }
      this.sound(p, now);
      this.draw(p, now);
      const end = Math.max(p.soundEnd, p.marksEnd - 0.5);
      const allDrawn = p.nextMark >= p.marks.length;
      if (!p.complete || !allDrawn || now < end) {
        // The next sentence can be put on the clock just before this one ends.
        if (!p.complete || !allDrawn || now < end - 0.03) return;
      }
      this.free = end + (p.beat.say ? GAP : 0);
      this.on.beatEnd?.(p.beat, p.start, Math.max(p.soundEnd, p.marksEnd), p.silent ? [] : p.pieces);
      this.queue.shift();
      this.request();
    }
    if (this.wasBusy && now >= this.free - GAP) {
      this.wasBusy = false;
      this.on.done?.();
    }
  }

  private sound(p: Playing, now: number) {
    while (p.scheduled < p.pieces.length) {
      const piece = p.pieces[p.scheduled++]!;
      const at = Math.max(p.soundEnd, now + 0.02);
      this.out.play(piece, at);
      p.soundEnd = at + piece.length / this.voice.rate;
    }
  }

  private draw(p: Playing, now: number) {
    if (p.nextMark >= p.marks.length || p.start === null) return;
    const spoken = p.complete ? p.soundEnd - p.start : Math.max(guess(p.beat.say), p.sound);
    const times = p.marks.map(handTime);
    const total = times.reduce((a, b) => a + b, 0);
    const pace = p.beat.say ? Math.min(1.25, Math.max(0.45, (spoken * 0.92) / total)) : 0.8;
    while (p.nextMark < p.marks.length) {
      // Spread over the sentence: a mark starts when its share of it begins.
      const before = times.slice(0, p.nextMark).reduce((a, b) => a + b, 0) / total;
      const start = Math.max(p.start + 0.1 + before * spoken * 0.9, p.marksEnd);
      if (start > now + 0.05) return;
      const mark = p.marks[p.nextMark]!;
      const duration = times[p.nextMark]! * pace;
      p.nextMark++;
      p.marksEnd = Math.max(start, now) + duration;
      this.on.mark?.(mark, Math.max(start, now), duration);
    }
  }

  /** Asks for the sound of the next sentences, one after another. */
  private request() {
    if (this.speaking) return;
    const next = this.queue.slice(0, AHEAD + 1).find((p) => !p.requested);
    if (!next) return;
    next.requested = true;
    if (this.mute) return this.silent(next);
    this.speaking = true;
    const { signal } = this.work;
    const speak = () => this.voice.speak(next.beat.say, (samples) => {
      if (signal.aborted) return;
      next.pieces.push(samples);
      next.sound += samples.length / this.voice.rate;
    }, signal);
    speak()
      // One dropped connection must not silence the rest of the lesson.
      .catch((error) => {
        // A sentence that is being heard already cannot begin again: it loses its end, and the next one is whole.
        if (signal.aborted || next.start !== null) throw error;
        next.pieces = [];
        next.sound = 0;
        return speak();
      })
      .then(() => { this.lost = 0; }, (error) => {
        if (signal.aborted) return;
        const forGood = error instanceof SarvamError && (error.kind === "key" || error.kind === "credit");
        if (!forGood && ++this.lost < 3) return;
        this.mute = true;
        this.on.voiceLost?.(error);
      })
      .then(() => {
        if (signal.aborted) return;
        if (!next.pieces.length) this.silent(next);
        next.complete = true;
        this.speaking = false;
        this.request();
      });
  }

  /** Without a voice the sentence still gets the time to be read. */
  private silent(p: Playing) {
    p.silent = true;
    p.pieces.push(new Float32Array(Math.round(guess(p.beat.say) * this.voice.rate)));
    p.complete = true;
    if (this.mute) queueMicrotask(() => this.request());
  }

  /** Try the voice again, for example after a new key was entered. */
  unmute() {
    this.mute = false;
    this.lost = 0;
  }
}
