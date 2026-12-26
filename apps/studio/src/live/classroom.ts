import { BeatMaker, ChalkReader, Conductor, Layout, type Beat, type Drawing, type Line, type Mark, type Voice } from "@eklavya/engine";
import { BoardView } from "../board/BoardView";
import { createMeasure } from "../board/measure";
import { Speaker } from "./speaker";
import type { OrbState } from "../orb/Orb";

export type Section = { title: string; panel: number };
export type RoomState = {
  phase: "start" | "lesson" | "after";
  orb: OrbState;
  title: string;
  sections: Section[];
  current: number;
  following: boolean;
};
export type Caption = { text: string; start: number; end: number; by: "teacher" | "student" };

const EMPTY: RoomState = { phase: "start", orb: "idle", title: "", sections: [], current: 0, following: true };

/**
 * The room in which a lesson happens: it connects what the teacher writes with
 * voice, board and orb. React only reads its state.
 */
export class Classroom {
  readonly speaker: Speaker;
  readonly conductor: Conductor;
  state: RoomState = EMPTY;
  caption: Caption | null = null;
  view: BoardView | null = null;
  private listeners = new Set<() => void>();
  private reader = new ChalkReader();
  private beats = new BeatMaker();
  private layout: Layout | null = null;
  private drawings = new Map<string, Drawing | null>();
  private frame = 0;

  constructor(voice: Voice) {
    this.speaker = new Speaker(voice.rate);
    this.conductor = new Conductor(this.speaker, voice, {
      beat: (beat, start) => this.onBeat(beat, start),
      mark: (mark, start, duration) => this.onMark(mark, start, duration),
      beatEnd: (_beat, start, end) => { if (this.caption?.start === start) this.caption.end = end; },
      done: () => this.set({ orb: "idle" }),
    });
  }

  subscribe = (f: () => void) => {
    this.listeners.add(f);
    return () => void this.listeners.delete(f);
  };
  snapshot = () => this.state;
  set(part: Partial<RoomState>) {
    this.state = { ...this.state, ...part };
    this.listeners.forEach((f) => f());
  }

  attach(svg: SVGSVGElement) {
    this.layout = new Layout(createMeasure());
    this.view = new BoardView(svg, this.speaker.now);
    this.view.onFollow = (following) => this.set({ following });
    const loop = () => {
      this.frame = requestAnimationFrame(loop);
      this.view?.frame();
    };
    // The voice must go on when the window is hidden, so it has its own timer.
    const timer = setInterval(() => this.conductor.tick(), 16);
    loop();
    return () => {
      cancelAnimationFrame(this.frame);
      clearInterval(timer);
    };
  }

  begin(title: string) {
    this.set({ ...EMPTY, phase: "lesson", title });
  }

  /** Text from the teacher, in any pieces. */
  hear(text: string) {
    this.take(this.reader.feed(text));
  }
  finish() {
    this.take(this.reader.end());
  }

  private take(lines: Line[]) {
    for (const line of lines)
      for (const e of this.beats.take(line)) {
        if (e.type === "beat") this.conductor.add({ ...e.beat, marks: [...e.beat.marks] });
        else if (e.type === "mark") this.conductor.mark(e.beat, e.mark);
      }
  }

  private onBeat(beat: Beat, start: number) {
    if (beat.say) this.caption = { text: beat.say, start, end: start + 0.35 + beat.say.length * 0.066, by: "teacher" };
    this.set({ orb: beat.say ? "speaking" : this.state.orb });
  }

  private onMark(mark: Mark, start: number, duration: number) {
    const drawing = this.layout?.place(mark) ?? null;
    this.drawings.set(mark.id, drawing);
    if (!drawing) return;
    this.view?.add(drawing, start, duration);
    if (mark.kind === "panel") {
      const sections = [...this.state.sections, { title: mark.text, panel: drawing.panel }];
      this.set({ sections, current: sections.length - 1 });
    }
  }

  goTo(i: number) {
    const s = this.state.sections[i];
    if (s && this.view) this.view.look(Layout.panelBox(s.panel));
  }
}

/** Gives every sentence its time but makes no sound. */
export const silentVoice: Voice = {
  rate: 8000,
  speak: async (text, give) => give(new Float32Array(Math.round((0.35 + text.length * 0.066) * 8000))),
};
