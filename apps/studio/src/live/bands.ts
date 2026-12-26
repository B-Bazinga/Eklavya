/** How strong the low, middle and high tones of a voice are right now, each 0 to 1. */
export type Bands = [low: number, mid: number, high: number];
export const SILENT: Bands = [0, 0, 0];

const EDGES = [90, 420, 1700, 6500] as const;
const GAIN = [1.05, 1.25, 1.7] as const;

/** Reads the tones from an analyser. */
export function bandsOf(ear: AnalyserNode, into: Uint8Array<ArrayBuffer>): Bands {
  ear.getByteFrequencyData(into);
  const step = ear.context.sampleRate / ear.fftSize;
  return GAIN.map((gain, i) => {
    const [from, to] = [Math.floor(EDGES[i]! / step), Math.min(into.length, Math.ceil(EDGES[i + 1]! / step))];
    let sum = 0;
    for (let k = from; k < to; k++) sum += into[k]!;
    return Math.min(1, Math.max(0, (sum / Math.max(1, to - from) / 255 - 0.18) * 1.6 * gain));
  }) as Bands;
}
