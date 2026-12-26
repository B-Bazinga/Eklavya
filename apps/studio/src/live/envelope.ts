import type { Bands } from "./bands";

/** How loud a recording is, 50 times a second, in low, middle and high tones, each from 0 to 1. */
export type Envelope = { rate: number; bands: Float32Array };
const RATE = 50;

export function envelope(sound: Int16Array, rate: number): Envelope {
  const step = Math.round(rate / RATE);
  const n = Math.ceil(sound.length / step);
  const bands = new Float32Array(n * 3);
  // Two simple filters part the tones at about 400 and 2000 Hz.
  const [a, b] = [1 - Math.exp((-2 * Math.PI * 400) / rate), 1 - Math.exp((-2 * Math.PI * 2000) / rate)];
  let [low, mid] = [0, 0];
  for (let i = 0; i < n; i++) {
    let [l, m, h] = [0, 0, 0];
    const end = Math.min(sound.length, (i + 1) * step);
    for (let k = i * step; k < end; k++) {
      const s = sound[k]! / 32768;
      low += (s - low) * a;
      mid += (s - mid) * b;
      l += low * low;
      m += (mid - low) ** 2;
      h += (s - mid) ** 2;
    }
    const c = Math.max(1, end - i * step);
    bands.set([Math.sqrt(l / c), Math.sqrt(m / c), Math.sqrt(h / c)], i * 3);
  }
  // Against the loud parts of this recording, not against its one loudest click.
  for (let t = 0; t < 3; t++) {
    const all = Array.from({ length: n }, (_, i) => bands[i * 3 + t]!).sort((x, y) => x - y);
    const top = all[Math.floor(n * 0.96)] || 1e-6;
    for (let i = 0; i < n; i++) bands[i * 3 + t] = Math.min(1, bands[i * 3 + t]! / Math.max(top, 1e-4));
  }
  return { rate: RATE, bands };
}

export const at = (e: Envelope | null, seconds: number): Bands => {
  const i = Math.floor(seconds * (e?.rate ?? 1)) * 3;
  return e && i >= 0 && i + 2 < e.bands.length ? [e.bands[i]!, e.bands[i + 1]!, e.bands[i + 2]!] : [0, 0, 0];
};

/** The whole recording in a few bars, for the line on which one jumps. */
export function bars(e: Envelope, count: number): number[] {
  const n = e.bands.length / 3;
  const out = Array.from({ length: count }, (_, i) => {
    const [from, to] = [Math.floor((i * n) / count), Math.max(Math.floor((i * n) / count) + 1, Math.floor(((i + 1) * n) / count))];
    let sum = 0;
    for (let k = from; k < to; k++) sum += e.bands[k * 3]! + e.bands[k * 3 + 1]!;
    return sum / (to - from);
  });
  const top = Math.max(...out, 1e-6);
  return out.map((v) => v / top);
}
