import { BulbulVoice, Conductor, Ears, Layout, SarvamError, Tutor, languageOf, readSkill, toLanguage, type Beat, type Language, type Mark, type Phase, type Route } from "@eklavya/engine";
import { BoardView } from "../board/BoardView";
import { createMeasure } from "../board/measure";
import type { OrbState } from "../orb/Orb";
import { Microphone } from "./microphone";
import { Speaker } from "./speaker";

export type Section = { title: string; panel: number };
export type Notice = "key" | "credit" | "busy" | "network" | "refused" | "microphone" | "voice";
export type RoomState = {
  phase: "start" | "lesson";
  orb: OrbState;
  title: string;
  sections: Section[];
  current: number;
  following: boolean;
  microphone: boolean;
  /** null: the teacher follows the language of the student. */
  language: Language | null;
  notice: Notice | null;
};
export type Caption = { text: string; start: number; end: number; by: "teacher" | "student" };

const saved = toLanguage(localStorage.getItem("language") ?? undefined);
const EMPTY: RoomState = { phase: "start", orb: "idle", title: "", sections: [], current: 0, following: true, microphone: false, language: saved, notice: null };
const ORB: Record<Phase, OrbState> = { idle: "idle", thinking: "thinking", teaching: "speaking", held: "held", listening: "listening", over: "idle" };
const SKILLS = Object.values(import.meta.glob("../../../../skills/*.md", { query: "?raw", import: "default", eager: true }) as Record<string, string>).map(readSkill);

/**
 * The room in which a lesson happens: it connects teacher, voice, ears, board
 * and orb. React only reads its state.
 */
export class Classroom {
  readonly voice = new BulbulVoice(() => this.route());
  readonly speaker = new Speaker(this.voice.rate);
  readonly conductor: Conductor;
  readonly microphone = new Microphone((samples) => this.ears.hear(samples));
  private ears = new Ears(() => this.route(), {
    start: () => { this.set({ orb: this.tutor ? this.state.orb : "listening" }); this.tutor?.speechStarted(); },
    end: () => this.tutor?.speechEnded(),
    partial: (text) => this.heard(text),
    final: (text, language) => { this.heard(text); if (text) this.say(text, toLanguage(language)); else void this.tutor?.hear(""); },
    trouble: (error) => { this.closeMicrophone(); this.trouble(error); },
  });
  tutor: Tutor | null = null;
  state: RoomState = EMPTY;
  caption: Caption | null = null;
  view: BoardView | null = null;
  private listeners = new Set<() => void>();
  private layout: Layout | null = null;
  private frame = 0;

  constructor() {
    this.conductor = new Conductor(this.speaker, this.voice, {
      beat: (beat, start) => this.onBeat(beat, start),
      mark: (mark, start, duration) => this.onMark(mark, start, duration),
      beatEnd: (beat, start, end) => {
        if (this.caption?.start === start) this.caption.end = end;
        this.tutor?.beatEnded(beat);
      },
      done: () => this.tutor?.allSaid(),
      voiceLost: () => this.set({ notice: "voice" }),
    });
  }

  /** Something between page and Sarvam adds the key, unless the student has an own one. */
  private route(): Route {
    const { protocol, host, origin } = location;
    return { http: `${origin}/api/sarvam`, ws: `${protocol === "https:" ? "wss" : "ws"}://${host}/api/sarvam` };
  }

  /** What the orb moves to. */
  level = () => (this.state.orb === "listening" || this.state.orb === "held" ? this.microphone.level() : this.speaker.level());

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

  // ---- what the student does ----------------------------------------------

  /** Something was typed or said. */
  say(text: string, spoken: Language | null = null) {
    if (!text.trim()) return;
    void this.speaker.unlock();
    this.set({ notice: null });
    this.conductor.unmute();
    if (this.tutor) {
      // Typing interrupts like speaking does.
      this.tutor.speechStarted();
      return void this.tutor.hear(text);
    }
    const language = this.state.language ?? spoken ?? languageOf(text);
    this.voice.language = language;
    this.voice.warm();
    this.set({ phase: "lesson", title: text, sections: [], current: 0 });
    this.tutor = new Tutor({
      route: () => this.route(), conductor: this.conductor, language, skills: SKILLS,
      onPhase: (phase) => this.set({ orb: ORB[phase] }),
      onPlan: (plan) => this.set({ title: plan.title }),
      onTrouble: (error) => this.trouble(error),
    });
    this.tutor.start(text);
  }

  async toggleMicrophone() {
    void this.speaker.unlock();
    if (this.state.microphone) return this.closeMicrophone();
    try {
      this.ears.open();
      await this.microphone.open();
      this.set({ microphone: true, notice: null, ...(!this.tutor && { orb: "listening" }) });
    } catch {
      this.ears.close();
      this.microphone.close();
      this.set({ notice: "microphone" });
    }
  }

  private closeMicrophone() {
    this.ears.close();
    this.microphone.close();
    this.tutor?.speechEnded();
    this.set({ microphone: false, ...(!this.tutor && { orb: "idle" }) });
  }

  setLanguage(language: Language | null) {
    if (language) localStorage.setItem("language", language);
    else localStorage.removeItem("language");
    this.set({ language });
  }

  private heard(text: string) {
    if (!text) return;
    const now = this.speaker.now();
    this.caption = { text, start: now, end: now + 3, by: "student" };
  }

  private trouble(error: unknown) {
    this.set({ notice: error instanceof SarvamError ? error.kind : "busy" });
  }

  // ---- what the conductor plays -------------------------------------------

  private onBeat(beat: Beat, start: number) {
    if (beat.say) this.caption = { text: beat.say, start, end: start + 0.35 + beat.say.length * 0.066, by: "teacher" };
    this.tutor?.beatStarted();
  }

  private onMark(mark: Mark, start: number, duration: number) {
    const drawing = this.layout?.place(mark) ?? null;
    this.tutor?.markDrawn(mark);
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
