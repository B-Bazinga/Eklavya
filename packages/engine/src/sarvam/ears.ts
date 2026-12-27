import { HEARD } from "./meter";
import { SarvamError, kindOf, socket, toBase64, type Wire, type Route } from "./route";

export type EarsEvents = {
  start?(): void;
  end?(): void;
  partial?(text: string): void;
  final?(text: string, language?: string): void;
  trouble?(error: SarvamError): void;
};

/** Saaras in realtime: finds out by itself when somebody starts and stops speaking. */
export class Ears {
  private ws: Wire | null = null;
  private wanted = false;
  private waiting: string[] = [];
  private tries = 0;
  private refused = false;
  /** Somebody is speaking right now, as far as is known. */
  private speaking = false;

  constructor(private route: () => Route, private on: EarsEvents, private language = "auto") {}

  open() {
    this.wanted = true;
    this.refused = false;
    this.tries = 0;
    if (!this.ws) this.connect();
  }

  close() {
    this.wanted = false;
    this.waiting = [];
    this.speaking = false;
    const ws = this.ws;
    this.ws = null;
    if (ws?.readyState === 1) ws.send(JSON.stringify({ event: "end" }));
    ws?.close();
  }

  /** 16 kHz mono samples. */
  hear(samples: Float32Array) {
    if (!this.wanted) return;
    this.route().meter?.({ kind: "hear", what: "hearing", rupees: (samples.length / 16000) * HEARD });
    const pcm = new Int16Array(samples.length);
    for (let i = 0; i < pcm.length; i++) pcm[i] = Math.max(-1, Math.min(1, samples[i]!)) * 32767;
    const message = JSON.stringify({ event: "audio_input", audio: toBase64(new Uint8Array(pcm.buffer)) });
    if (this.ws?.readyState === 1) this.ws.send(message);
    else {
      // The first words must not be lost while the connection is being made.
      this.waiting.push(message);
      if (this.waiting.length > 60) this.waiting.shift();
    }
  }

  private silence() {
    if (!this.speaking) return;
    this.speaking = false;
    this.on.end?.();
  }

  private connect() {
    const ws = socket(this.route(), "/speech-to-text-realtime/ws", {
      model: "saaras:v4", language_code: this.language, stream_type: "fast", mode: "codemix", endpointing: "vad",
      silence_duration_ms: "550", min_speech_duration_ms: "160", sample_rate: "16000", encoding: "linear16",
    });
    this.ws = ws;
    ws.onopen = () => {
      for (const m of this.waiting.splice(0)) ws.send(m);
    };
    ws.onmessage = (e) => {
      const m = JSON.parse(String(e.data)) as { event: string; text?: string; language?: string; is_fatal?: boolean; status_code?: number; message?: string };
      this.tries = 0;
      if (m.event === "vad.speech_start") { this.speaking = true; this.on.start?.(); }
      else if (m.event === "vad.speech_end") this.silence();
      else if (m.event === "transcript.partial") this.on.partial?.(m.text ?? "");
      else if (m.event === "transcript.final") this.on.final?.((m.text ?? "").trim(), m.language);
      else if (m.event === "error" && m.is_fatal) {
        const error = new SarvamError(kindOf(m.status_code ?? 500), m.message ?? "Hearing failed", m.status_code);
        this.refused = error.kind !== "busy";
        if (this.refused) this.on.trouble?.(error);
      }
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      // The end of the sentence will never be told, and the teacher must not wait for it.
      this.silence();
      if (!this.wanted || this.refused) return;
      if (++this.tries > 4) {
        this.wanted = false;
        this.on.trouble?.(new SarvamError("network", "The microphone lost its connection"));
      } else setTimeout(() => this.wanted && !this.ws && this.connect(), 250 * 2 ** this.tries);
    };
  }
}
