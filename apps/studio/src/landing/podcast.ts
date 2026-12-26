import { guess } from "@eklavya/engine";
import type { Bands } from "../live/bands";
import type { Said } from "../ui/Player";

const WORDS: [Said["who"], string][] = [
  ["A", "Picture a crowded market, and you roll a football and a hundred marbles through it."],
  ["B", "The marbles hit every foot on the way, and the football just rolls through?"],
  ["A", "Exactly. The marbles are blue light. The football is red light."],
  ["B", "So the blue is bouncing around everywhere. That is why the whole sky is blue!"],
  ["A", "And in the evening, the market is forty times longer."],
  ["B", "Then only the football comes out at the far end. That is the red sun."],
];
let at = 0;
export const LINES: Said[] = WORDS.map(([who, text]) => { const line = { who, text, at }; at += guess(text) + 0.35; return line; });
export const SECONDS = at;

/** The site makes no sound. This moves like a voice: loud in syllables, quiet between the words and lines. */
export function murmur(t: number): Bands {
  const line = LINES.findLast((l) => l.at <= t);
  if (!line || t > line.at + guess(line.text)) return [0, 0, 0];
  const beat = Math.max(0, Math.sin(t * 15.7 + Math.sin(t * 3.1) * 2)) ** 0.7;
  const phrase = 0.62 + 0.38 * Math.sin(t * 1.9 + 1);
  return [beat * phrase, beat * phrase * (0.5 + 0.5 * Math.sin(t * 7.3)), phrase * Math.max(0, Math.sin(t * 23)) * 0.6];
}
export const shapeOf = (n: number) => Array.from({ length: n }, (_, i) => { const from = (i / n) * SECONDS; let s = 0; for (let k = 0; k < 8; k++) s += murmur(from + (k / 8) * (SECONDS / n))[0]; return Math.min(1, (s / 8) * 1.7); });
