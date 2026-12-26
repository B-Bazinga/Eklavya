import { SILENT, bandsOf } from "./bands";

const WORKLET = `registerProcessor("mic", class extends AudioWorkletProcessor {
  constructor() { super(); this.block = new Float32Array(1024); this.n = 0; }
  process([input]) {
    const samples = input[0];
    if (samples) for (const s of samples) {
      this.block[this.n++] = s;
      if (this.n === this.block.length) { this.port.postMessage(this.block.slice()); this.n = 0; }
    }
    return true;
  }
});`;

/** The student's voice in blocks of 64 ms at 16 kHz, without the teacher's voice in it. */
export class Microphone {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private loud = 0;
  private ear: AnalyserNode | null = null;
  private tones = new Uint8Array(256);

  /** Closing while Windows or the person is still being asked makes the answer void. */
  private turn = 0;

  constructor(private onBlock: (samples: Float32Array) => void, private onLost: () => void) {}

  get on() {
    return !!this.stream;
  }

  /** Answers whether it is open now. */
  async open(): Promise<boolean> {
    if (this.stream) return true;
    const turn = ++this.turn;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    if (turn !== this.turn) return stream.getTracks().forEach((t) => t.stop()), false;
    this.stream = stream;
    for (const t of stream.getTracks()) t.onended = () => { if (this.stream === stream) this.onLost(); };
    const ctx = new AudioContext({ sampleRate: 16000 });
    this.ctx = ctx;
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
    await ctx.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url));
    if (this.stream !== stream) return false;
    const node = new AudioWorkletNode(ctx, "mic", { numberOfOutputs: 0 });
    node.port.onmessage = (e: MessageEvent<Float32Array>) => {
      let sum = 0;
      for (const s of e.data) sum += s * s;
      this.loud = Math.min(1, Math.sqrt(sum / e.data.length) * 7);
      this.onBlock(e.data);
    };
    const source = ctx.createMediaStreamSource(stream);
    source.connect(node);
    const ear = ctx.createAnalyser();
    ear.fftSize = 512;
    ear.smoothingTimeConstant = 0.55;
    source.connect(ear);
    this.ear = ear;
    return true;
  }

  close() {
    this.turn++;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    void this.ctx?.close();
    this.ctx = null;
    this.ear = null;
    this.loud = 0;
  }

  bands = () => (this.ear ? bandsOf(this.ear, this.tones) : SILENT);

  /** Loudness right now, 0 to 1. */
  level = () => this.loud;
}
