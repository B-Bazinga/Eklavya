import { BeatMaker, ChalkReader, Conductor, Layout, guess, spread, type Beat, type Mark, type Output, type Picture, type Sketch } from "@eklavya/engine";
import { BoardView } from "../board/BoardView";
import { drawAll } from "../board/mermaid";
import { createMeasure } from "../board/measure";
import type { OrbState } from "../orb/Orb";

/** A clock that can stand still, and runs a little faster than speech. There is no sound on this page. */
class Clock implements Output {
  private base = 0;
  private since: number | null = performance.now();
  now = () => this.base + (this.since === null ? 0 : ((performance.now() - this.since) / 1000) * 1.2);
  play() {}
  cut() {}
  pause() { this.base = this.now(); this.since = null; }
  resume() { this.since ??= performance.now(); }
}

export type StageState = { text: string; start: number; end: number; by: "teacher" | "student"; orb: OrbState; over: boolean };
const RATE = 1000;

const beatsOf = (script: string, first: number, reader = new ChalkReader()): Beat[] => {
  const maker = new BeatMaker(first);
  return spread([...reader.feed(`${script.trim()}\n`), ...reader.end()]).flatMap((l) => maker.take(l)).flatMap((e) => (e.type === "beat" ? [e.beat] : []));
};

/** Plays a written lesson on a real board, with the same parts as the app. */
export class Stage {
  readonly clock = new Clock();
  state: StageState = { text: "", start: 0, end: 0, by: "teacher", orb: "idle", over: false };
  private listeners = new Set<() => void>();
  private view: BoardView;
  private layout: Layout;
  private conductor: Conductor;
  private drawn = new Set<string>();
  private marks: Mark[] = [];
  private visible = false;
  private stopped = false;
  private frame = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private started = false;
  private next = 0;
  private turn = 0;

  constructor(private svg: SVGSVGElement, private script: string, private sketches: Record<string, Sketch> = {}, private crop = 0, private pictures: Record<string, Picture> = {}, private insets = { top: 14, right: 20, bottom: 20, left: 20 }) {
    [this.view, this.layout] = this.clean();
    this.conductor = new Conductor(this.clock, { rate: RATE, speak: async (text, give) => give(new Float32Array(Math.round(guess(text) * RATE))) }, {
      beat: (b, start) => { if (b.say) this.set({ text: b.say, start, end: start + guess(b.say), by: "teacher", orb: "speaking" }); },
      mark: (m, start, duration) => {
        if (this.drawn.has(m.id)) return;
        this.drawn.add(m.id);
        this.marks.push(m);
        const d = this.layout.place(m);
        if (d) this.view.add(d, start, duration);
        const s = this.sketches[m.id] && this.layout.sketch(m.id, this.sketches[m.id]!);
        if (s) this.view.add(s, start, 4.5, false);
        const p = this.pictures[m.id] && this.layout.picture(m.id, this.pictures[m.id]!);
        if (p) this.view.add(p, start + 0.4, 1.8);
      },
      done: () => {
        this.view.reveal();
        this.set({ orb: "idle", over: true });
        // A phone shows half a board at a time; what was drawn is the half to end with.
        const drawn = this.svg.clientWidth < 700 && this.view.drawings.filter((d) => d.art && d.items.length).at(0);
        if (drawn) this.view.visit(drawn.box);
      },
    });
  }

  private clean(): [BoardView, Layout] {
    this.drawn.clear();
    this.marks = [];
    this.view = new BoardView(this.svg, this.clock.now);
    const { top, right, bottom, left } = this.insets;
    this.view.insets = { top, right, bottom: bottom - this.crop * this.svg.clientHeight, left };
    this.view.narrow = { top, right: Math.min(14, right), bottom, left: Math.min(14, left) };
    this.layout = new Layout(createMeasure());
    this.view.fit();
    return [this.view, this.layout];
  }

  subscribe = (f: () => void) => {
    this.listeners.add(f);
    return () => void this.listeners.delete(f);
  };
  snapshot = () => this.state;
  private set(part: Partial<StageState>) {
    this.state = { ...this.state, ...part };
    this.listeners.forEach((f) => f());
  }

  /** Plays while it can be seen. */
  watch() {
    const see = new IntersectionObserver(([e]) => {
      this.visible = !!e?.isIntersecting;
      if (this.visible && !this.started) this.restart();
      if (this.stopped) return;
      if (this.visible) this.clock.resume();
      else this.clock.pause();
    }, { threshold: 0.3 });
    const size = new ResizeObserver(() => this.view.fit());
    see.observe(this.svg);
    size.observe(this.svg);
    const loop = () => {
      this.frame = requestAnimationFrame(loop);
      if (!this.visible) return;
      this.conductor.tick();
      this.view.frame();
    };
    loop();
    return () => { see.disconnect(); size.disconnect(); cancelAnimationFrame(this.frame); clearTimeout(this.timer); };
  }

  /** Seconds since the beginning, without the time in which it stood still. */
  get playing() { return this.clock.now() - this.began; }
  private began = 0;

  restart() {
    this.began = this.clock.now();
    this.started = true;
    clearTimeout(this.timer);
    this.stopped = false;
    this.conductor.cut();
    this.clock.resume();
    this.clean();
    this.set({ text: "", over: false, orb: "thinking" });
    const beats = beatsOf(this.script, this.next), turn = ++this.turn;
    void drawAll(beats.flatMap((b) => b.marks)).then(() => { if (turn === this.turn) this.add(beats); });
  }

  private add(beats: Beat[]) {
    for (const b of beats) this.conductor.add({ ...b, id: this.next++ });
  }

  /** Everything stands still, then the answer comes, then the lesson goes on. */
  interrupt(question: string, answer: string, back: string) {
    if (this.stopped) return;
    this.stopped = true;
    this.conductor.hold();
    this.set({ text: question, start: this.clock.now(), end: this.clock.now(), by: "student", orb: "held", over: false });
    this.timer = setTimeout(() => {
      const rest = this.conductor.cut();
      this.stopped = false;
      const reader = new ChalkReader();
      reader.restore(this.marks);
      this.add(beatsOf(answer, this.next, reader));
      if (rest.some((b) => b.say)) this.add([...beatsOf(`> ${back}`, this.next), ...rest]);
    }, 1500);
  }

  bands = (): [number, number, number] => {
    const t = this.clock.now();
    const l = this.state.orb === "held" ? 0.75 : this.level();
    const s = performance.now() / 1000;
    return this.state.orb === "held" ? [0.55 + 0.4 * Math.sin(s * 5.1), 0.5 + 0.4 * Math.sin(s * 7.7), 0.4 + 0.3 * Math.sin(s * 11)] : [l * (0.7 + 0.3 * Math.sin(t * 4)), l * 0.6, l * (0.5 + 0.5 * Math.sin(t * 9))];
  };

  /** Like a voice: loud in the middle of words, quiet between them. */
  level = () => {
    if (this.state.orb !== "speaking") return 0;
    const t = this.clock.now();
    return Math.max(0, 0.42 + 0.3 * Math.sin(t * 19) * Math.sin(t * 5.3) + 0.2 * Math.sin(t * 2.1));
  };
}
