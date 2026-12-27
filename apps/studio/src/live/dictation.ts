import { Ears } from "@eklavya/engine";
import { Microphone } from "./microphone";
import { settings } from "./settings";

/** Turns speech into text for the question field, in whatever language it is spoken. The teacher hears nothing of it. */
export class Dictation {
  on = false;
  /** The microphone is off, and the last words are still being written. */
  ending = false;
  text = "";
  private sure = "";
  private listeners = new Set<() => void>();
  private last: (() => void) | null = null;
  private ears = new Ears(() => settings.route(), {
    partial: (t) => this.show(t),
    final: (t) => { this.sure = `${this.sure} ${t}`.trim(); this.show(""); this.last?.(); },
    trouble: () => { this.cancel(); this.onTrouble(); },
  });
  private microphone = new Microphone((samples) => this.ears.hear(samples), () => { this.cancel(); this.onTrouble(); });

  constructor(private onTrouble: () => void) {}

  subscribe = (f: () => void) => { this.listeners.add(f); return () => void this.listeners.delete(f); };
  level = () => this.microphone.level();

  async start() {
    if (this.on) return;
    [this.on, this.ending, this.text, this.sure] = [true, false, "", ""];
    this.tell();
    this.ears.open();
    try { if (!(await this.microphone.open())) this.cancel(); } catch { this.cancel(); this.onTrouble(); }
  }

  /** Ends it, and answers with everything that was said. */
  async stop(): Promise<string> {
    if (!this.on) return this.text;
    this.microphone.close();
    this.ending = true;
    this.tell();
    if (this.text !== this.sure || !this.text) {
      // A little silence tells the ears that the sentence is over.
      for (let i = 0; i < 14; i++) this.ears.hear(new Float32Array(1024));
      await new Promise<void>((done) => { this.last = done; setTimeout(done, 1600); });
      this.last = null;
    }
    const { text } = this;
    this.cancel();
    return text;
  }

  cancel() {
    this.microphone.close();
    this.ears.close();
    [this.on, this.ending] = [false, false];
    this.last?.();
    this.tell();
  }

  private show(part: string) { if (this.on) { this.text = `${this.sure} ${part.trim()}`.trim(); this.tell(); } }
  private tell() { this.listeners.forEach((f) => f()); }
}
