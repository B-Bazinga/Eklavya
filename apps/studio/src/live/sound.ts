import { wavHead } from "@eklavya/engine";
import type { MetadataTags } from "mediabunny";

const RATE = 48_000;

/** Speech as an M4A file, which every phone plays and every messenger sends. Where that cannot be made, a WAV file. */
export async function soundFile(pcm: Int16Array<ArrayBuffer>, rate: number, tags: MetadataTags): Promise<{ blob: Blob; end: "m4a" | "wav" }> {
  const wav = { blob: new Blob([wavHead(pcm.length, rate), pcm], { type: "audio/wav" }), end: "wav" as const };
  try {
    const m = await import("mediabunny");
    if (!(await m.canEncodeAudio("aac", { numberOfChannels: 1, sampleRate: RATE, bitrate: 96_000 }))) return wav;
    const target = new m.BufferTarget();
    const out = new m.Output({ format: new m.Mp4OutputFormat({ fastStart: "in-memory" }), target });
    const source = new m.AudioSampleSource({ codec: "aac", bitrate: 96_000 });
    out.addAudioTrack(source);
    out.setMetadataTags(tags);
    await out.start();
    const all = Math.floor((pcm.length / rate) * RATE);
    for (let from = 0; from < all; from += RATE) {
      const data = new Float32Array(Math.min(RATE, all - from));
      for (let i = 0; i < data.length; i++) {
        const s = ((from + i) / RATE) * rate, k = Math.floor(s);
        data[i] = ((pcm[k] ?? 0) + ((pcm[k + 1] ?? 0) - (pcm[k] ?? 0)) * (s - k)) / 32768;
      }
      const sample = new m.AudioSample({ data, format: "f32", numberOfChannels: 1, sampleRate: RATE, timestamp: from / RATE });
      await source.add(sample);
      sample.close();
    }
    await out.finalize();
    return { blob: new Blob([target.buffer!], { type: "audio/mp4" }), end: "m4a" };
  } catch { return wav; }
}
