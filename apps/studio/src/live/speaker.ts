import type { Output } from "@eklavya/engine";
import { SILENT, bandsOf } from "./bands";

/** Sound through Web Audio. The audio clock is the clock of the whole lesson. */
export class Speaker implements Output {
  readonly ctx = new AudioContext({ latencyHint: "interactive" });
  private gain = this.ctx.createGain();
  private ear = this.ctx.createAnalyser();
  private samples: Float32Array<ArrayBuffer>;
  private playing = new Set<AudioBufferSourceNode>();

  constructor(private rate: number) {
    this.ear.fftSize = 512;
    this.samples = new Float32Array(this.ear.fftSize);
    this.gain.connect(this.ear).connect(this.ctx.destination);
  }

  /** Browsers allow sound only after a click or key press. */
  unlock = () => this.ctx.resume();
  /** Gives the sound card back. The next `unlock` takes it again. */
  rest = () => { if (!this.playing.size) void this.ctx.suspend(); };
  now = () => this.ctx.currentTime;

  play(samples: Float32Array, at: number) {
    const buffer = this.ctx.createBuffer(1, Math.max(1, samples.length), this.rate);
    buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
    const node = this.ctx.createBufferSource();
    node.buffer = buffer;
    node.connect(this.gain);
    node.onended = () => this.playing.delete(node);
    this.playing.add(node);
    node.start(at);
  }

  pause() {
    // The sound is cut first: stopping the clock takes a few milliseconds more.
    this.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.008);
    void this.ctx.suspend();
  }

  resume() {
    this.gain.gain.cancelScheduledValues(0);
    this.gain.gain.setTargetAtTime(this.loud, this.ctx.currentTime, 0.02);
    void this.ctx.resume();
  }

  private loud = 1;
  /** Goes on quietly while somebody else may be talking. */
  soften(on: boolean) {
    this.loud = on ? 0.4 : 1;
    if (this.ctx.state !== "running") return;
    this.gain.gain.cancelScheduledValues(0);
    this.gain.gain.setTargetAtTime(this.loud, this.ctx.currentTime, on ? 0.05 : 0.15);
  }

  cut() {
    for (const node of this.playing) node.stop();
    this.playing.clear();
  }

  private tones = new Uint8Array(this.ear.frequencyBinCount);
  bands = () => (this.ctx.state === "running" ? bandsOf(this.ear, this.tones) : SILENT);

  /** Loudness right now, 0 to 1. */
  level = () => {
    if (this.ctx.state !== "running") return 0;
    this.ear.getFloatTimeDomainData(this.samples);
    let sum = 0;
    for (const s of this.samples) sum += s * s;
    return Math.min(1, Math.sqrt(sum / this.samples.length) * 4.2);
  };
}
