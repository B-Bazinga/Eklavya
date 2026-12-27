import type { Voice } from "../live/conductor";
import { LANGUAGES, type Language } from "./languages";
import { SPOKEN } from "./meter";
import { SarvamError, fromBase64, socket, type Wire, type Route } from "./route";

type Job = { give(samples: Float32Array): void; done(): void; fail(e: unknown): void; odd: number | null; first: boolean };

/**
 * Bulbul over one socket that stays open for the whole lesson, so only the very
 * first sentence pays for connecting.
 */
export class BulbulVoice implements Voice {
  readonly rate = 24000;
  language: Language = "en-IN";
  pace = 0.95;
  /** Another speaker than the teacher of this language. */
  speaker: string | null = null;
  private ws: Wire | null = null;
  private opened: Promise<Wire> | null = null;
  private configured = "";
  private job: Job | null = null;
  private beat: ReturnType<typeof setInterval> | null = null;

  constructor(private route: () => Route) {}

  /** Connects before the first sentence is there. */
  warm() {
    this.open().catch(() => {});
  }

  close() {
    if (this.beat) clearInterval(this.beat);
    this.beat = null;
    const ws = this.ws;
    this.ws = null;
    this.opened = null;
    this.configured = "";
    ws?.close();
  }

  async speak(text: string, give: (samples: Float32Array) => void, signal: AbortSignal): Promise<void> {
    const ws = await this.open();
    if (signal.aborted) return;
    const began = performance.now();
    let sounded = false;
    await new Promise<void>((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout>;
      const settle = (f: () => void) => {
        clearTimeout(timer);
        signal.removeEventListener("abort", stop);
        this.job = null;
        f();
      };
      // A sentence cannot be taken back, so stopping means a fresh socket.
      const stop = () => settle(() => { this.close(); this.warm(); resolve(); });
      const wait = (ms: number) => {
        clearTimeout(timer);
        timer = setTimeout(() => settle(() => { this.close(); reject(new SarvamError("busy", "The voice did not answer")); }), ms);
      };
      // After the computer slept a dead connection still looks open, so the first sound is not awaited for long.
      wait(6000);
      signal.addEventListener("abort", stop);
      this.job = {
        give: (s) => { wait(10_000); if (!sounded) { sounded = true; this.route().meter?.({ kind: "voice", what: "voice", rupees: text.length * SPOKEN, ms: Math.round(performance.now() - began) }); } give(s); }, done: () => settle(resolve), fail: (e) => settle(() => reject(e)), odd: null, first: true,
      };
      this.configure(ws);
      ws.send(JSON.stringify({ type: "text", data: { text } }));
      ws.send(JSON.stringify({ type: "flush" }));
    });
  }

  private configure(ws: Wire) {
    const data = {
      language_code: this.language, speaker: this.speaker ?? LANGUAGES[this.language].voice, speech_sample_rate: String(this.rate),
      output_audio_codec: "linear16", pace: this.pace, min_buffer_size: 30, max_chunk_length: 200,
    };
    const next = JSON.stringify({ type: "config", data });
    if (next === this.configured) return;
    this.configured = next;
    ws.send(next);
  }

  private open(): Promise<Wire> {
    if (this.opened) return this.opened;
    const ws = socket(this.route(), "/text-to-speech/ws", { model: "bulbul:v4-flash", send_completion_event: "true" });
    this.ws = ws;
    this.opened = new Promise((resolve, reject) => {
      const late = setTimeout(() => { reject(new SarvamError("network", "The voice cannot be reached")); if (this.ws === ws) this.close(); }, 8000);
      ws.onopen = () => {
        clearTimeout(late);
        this.beat = setInterval(() => ws.readyState === 1 && ws.send(JSON.stringify({ type: "ping" })), 25_000);
        resolve(ws);
      };
      ws.onclose = () => {
        clearTimeout(late);
        const error = new SarvamError("network", "The voice connection was closed");
        reject(error);
        if (this.ws !== ws) return;
        this.close();
        this.job?.fail(error);
      };
    });
    this.opened.catch(() => {});
    ws.onmessage = (e) => { if (this.ws === ws) this.receive(String(e.data)); };
    return this.opened;
  }

  private receive(raw: string) {
    const m = JSON.parse(raw) as { type: string; data?: { audio?: string; event_type?: string; message?: string; code?: number } };
    const job = this.job;
    if (m.type === "audio" && m.data?.audio && job) {
      const samples = this.decode(fromBase64(m.data.audio), job);
      if (samples.length) job.give(samples);
    } else if (m.type === "event" && m.data?.event_type === "final") job?.done();
    else if (m.type === "error") job?.fail(new SarvamError(m.data?.code === 402 ? "credit" : "busy", m.data?.message ?? "The voice failed"));
  }

  private decode(bytes: Uint8Array, job: Job): Float32Array {
    // Some encoders put a WAV header in front of the first piece.
    if (job.first && bytes.length > 44 && String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF") bytes = bytes.subarray(44);
    job.first = false;
    // A piece may end in the middle of a sample.
    if (job.odd !== null) {
      const joined = new Uint8Array(bytes.length + 1);
      joined[0] = job.odd;
      joined.set(bytes, 1);
      bytes = joined;
    }
    job.odd = bytes.length % 2 ? bytes.at(-1)! : null;
    const n = bytes.length >> 1;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = view.getInt16(i * 2, true) / 32768;
    return out;
  }
}
