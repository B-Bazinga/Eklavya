/** A voice as Opus, the way calls are sent: a tenth of the room of plain samples. `n` samples at `rate`. */
export type Packed = { opus: Uint8Array<ArrayBuffer>; sizes: Uint16Array; rate: number; n: number };

const config = (rate: number) => ({ codec: "opus", sampleRate: rate, numberOfChannels: 1, bitrate: 32_000 });
let able: Promise<boolean> | undefined;
const can = (rate: number) => (able ??= (async () => typeof AudioEncoder === "function" && typeof AudioDecoder === "function" && !!(await AudioEncoder.isConfigSupported(config(rate))).supported)().catch(() => false));

/** Answers null where the browser cannot do it; then the samples are kept as they are. */
export async function pack(pcm: Int16Array<ArrayBuffer>, rate: number): Promise<Packed | null> {
  if (!pcm.length || !(await can(rate))) return null;
  const parts: Uint8Array[] = [];
  let failed = false;
  const encoder = new AudioEncoder({
    output: (c) => { const b = new Uint8Array(c.byteLength); c.copyTo(b); parts.push(b); },
    error: () => { failed = true; },
  });
  try {
    encoder.configure(config(rate));
    // Some silence at the end pushes the last words out of the encoder.
    const all = new Int16Array(pcm.length + Math.round(rate * 0.06));
    all.set(pcm);
    for (let i = 0; i < all.length; i += rate) {
      const data = all.subarray(i, i + rate);
      const audio = new AudioData({ format: "s16", sampleRate: rate, numberOfFrames: data.length, numberOfChannels: 1, timestamp: Math.round((i / rate) * 1e6), data });
      encoder.encode(audio);
      audio.close();
    }
    await encoder.flush();
  } catch { failed = true; }
  if (encoder.state !== "closed") encoder.close();
  if (failed || !parts.length) return null;
  const opus = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let at = 0;
  for (const p of parts) { opus.set(p, at); at += p.length; }
  return { opus, sizes: Uint16Array.from(parts, (p) => p.length), rate, n: pcm.length };
}

/** An encoder begins with 6.5 ms that belong to nobody. */
const EARLY = 312 / 48000;

export async function unpack({ opus, sizes, rate, n }: Packed): Promise<Int16Array<ArrayBuffer>> {
  const out = new Int16Array(n);
  let at = -Math.round(EARLY * rate);
  let trouble: unknown = null;
  const decoder = new AudioDecoder({
    output: (data) => {
      const s = new Float32Array(data.numberOfFrames);
      data.copyTo(s, { planeIndex: 0, format: "f32-planar" });
      // Opus answers at 48 kHz, whatever went in.
      const k = Math.max(1, Math.round(data.sampleRate / rate));
      for (let i = 0; i + k <= s.length; i += k, at++) {
        if (at < 0 || at >= n) continue;
        let sum = 0;
        for (let j = 0; j < k; j++) sum += s[i + j]!;
        out[at] = Math.max(-1, Math.min(1, sum / k)) * 32767;
      }
      data.close();
    },
    error: (e) => { trouble = e; },
  });
  decoder.configure({ codec: "opus", sampleRate: rate, numberOfChannels: 1 });
  let from = 0;
  for (const [i, size] of sizes.entries()) {
    decoder.decode(new EncodedAudioChunk({ type: "key", timestamp: i * 20_000, data: opus.subarray(from, from + size) }));
    from += size;
  }
  await decoder.flush().catch((e) => { trouble ??= e; });
  if (decoder.state !== "closed") decoder.close();
  if (trouble) throw trouble;
  return out;
}
