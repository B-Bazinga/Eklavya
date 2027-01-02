import type { Box, Point } from "@eklavya/engine";
import { getStroke } from "perfect-freehand";

/** x, y and how hard the pen is pressed, 0 to 1. */
export type Inked = [number, number, number];

/** Numbers that are the same every time for one seed. */
const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};

/** A smooth line through all points. */
function smooth(p: Point[]): Point[] {
  if (p.length < 3) return p;
  const out: Point[] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, d] = [p[i - 1] ?? p[i]!, p[i]!, p[i + 1]!, p[i + 2] ?? p[i + 1]!];
    for (let k = 0; k < 8; k++) {
      const t = k / 8;
      const at = (n: 0 | 1) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3);
      out.push([at(0), at(1)]);
    }
  }
  return [...out, p.at(-1)!];
}

/** Points at equal distances. */
export function even(p: Point[], step: number): Point[] {
  const out: Point[] = [p[0]!];
  let left = step;
  for (let i = 1; i < p.length; i++) {
    const [a, b] = [p[i - 1]!, p[i]!];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let at = left;
    for (; at < length; at += step) out.push([a[0] + ((b[0] - a[0]) * at) / length, a[1] + ((b[1] - a[1]) * at) / length]);
    left = at - length;
  }
  const [x, y] = out.at(-1)!;
  const end = p.at(-1)!;
  if (Math.hypot(end[0] - x, end[1] - y) > 0.5) out.push(end);
  return out;
}

/** What a hand makes of a line: it sways a little and presses harder here than there. */
export function byHand(points: Point[], seed: number, o: { curved?: boolean | undefined; sway?: number } = {}): Inked[] {
  const r = random(seed);
  const p = even(o.curved ? smooth(points) : points, 5);
  const length = p.length * 5;
  const sway = Math.min(o.sway ?? 1.5, length * 0.012 + 0.25);
  const [a, b, c, d] = [r() * 6.3, r() * 6.3, 70 + r() * 60, 23 + r() * 14];
  return p.map(([x, y], i) => {
    const [q, n] = [p[Math.max(0, i - 1)]!, p[Math.min(p.length - 1, i + 1)]!];
    const l = Math.hypot(n[0] - q[0], n[1] - q[1]) || 1;
    const s = i * 5;
    const off = sway * (Math.sin((s / c) * 6.28 + a) + 0.35 * Math.sin((s / d) * 6.28 + b));
    // The pen lands softly, runs, and is lifted while it still moves.
    const land = Math.min(1, (s + 5) / 26);
    const lift = Math.min(1, (length - s) / 40);
    const press = (0.52 + 0.2 * Math.sin((s / (c * 1.7)) * 6.28 + b)) * (0.55 + 0.45 * land) * (0.35 + 0.65 * lift);
    return [x - ((n[1] - q[1]) / l) * off, y + ((n[0] - q[0]) / l) * off, press];
  });
}

/** The outline of a pen line, thick where it was pressed. */
export function brush(points: (Inked | Point)[], size: number, live = false): string {
  const o = getStroke(points, live ? { size, thinning: 0.45, smoothing: 0.6, streamline: 0.4 } : { size, thinning: 0.62, smoothing: 0.5, streamline: 0.12, simulatePressure: false, last: true });
  if (o.length < 3) return "";
  const f = (n: number) => n.toFixed(1);
  const [first, ...rest] = o as Point[];
  return `M${f(first![0])} ${f(first![1])}Q${[...rest, first!].map((p, i, all) => {
    const n = all[i + 1] ?? first!;
    return `${f(p[0])} ${f(p[1])} ${f((p[0] + n[0]) / 2)} ${f((p[1] + n[1]) / 2)}`;
  }).join(" ")}Z`;
}

/** The line a hand draws around something, a little more than once around. */
export function frame(shape: "box" | "round" | "circle" | "diamond" | "cloud", b: Box, seed: number): Point[] {
  const r = random(seed);
  const [cx, cy] = [b.x + b.w / 2, b.y + b.h / 2];
  if (shape === "circle" || shape === "cloud") {
    const from = -2.1 + r() * 0.5;
    const bumps = Math.max(7, Math.round((b.w + b.h) / 34));
    const n = shape === "cloud" ? 160 : 60;
    return Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n;
      const a = from + t * (shape === "cloud" ? 6.283 : 6.62);
      const k = shape === "cloud" ? 0.93 + 0.13 * Math.abs(Math.sin((t * bumps) * Math.PI)) : 0.985 + t * 0.045;
      return [cx + (b.w / 2) * k * Math.cos(a), cy + (b.h / 2) * k * Math.sin(a)];
    });
  }
  if (shape === "diamond") return [[cx - 3, b.y + 2], [b.x + b.w, cy], [cx, b.y + b.h], [b.x, cy], [cx + 5, b.y - 4]];
  const q = shape === "round" ? Math.min(20, b.h / 2.4) : 3;
  const corner = (x: number, y: number, from: number): Point[] => Array.from({ length: 6 }, (_, i) => { const a = from + (i / 5) * 1.571; return [x + q * Math.cos(a), y + q * Math.sin(a)]; });
  const lean = () => (r() - 0.5) * 3.5;
  return [
    [b.x + q + 6, b.y + lean()], ...corner(b.x + b.w - q, b.y + q + lean(), -1.571), ...corner(b.x + b.w - q + lean(), b.y + b.h - q, 0),
    ...corner(b.x + q, b.y + b.h - q + lean(), 1.571), ...corner(b.x + q + lean(), b.y + q, 3.142), [b.x + q + 26, b.y - 2.5 + lean() / 2],
  ];
}

/** A wash of colour that was put on quickly: beside the line, not exactly inside it. */
export function wash(outline: Point[], seed: number, off = 5): string {
  const r = random(seed + 9);
  const p = even([...outline, outline[0]!], 16);
  const [a, b] = [r() * 6.3, r() * 6.3];
  const [dx, dy] = [off * (0.6 + r() * 0.6), off * (0.5 + r() * 0.6)];
  const q = p.map(([x, y], i): Point => [x + dx + 2.6 * Math.sin(i * 0.55 + a), y + dy + 2.6 * Math.cos(i * 0.47 + b)]);
  const m = (i: number) => { const [c, n] = [q[i % q.length]!, q[(i + 1) % q.length]!]; return `${((c[0] + n[0]) / 2).toFixed(1)} ${((c[1] + n[1]) / 2).toFixed(1)}`; };
  return `M${m(0)}${q.map((_, i) => `Q${q[(i + 1) % q.length]!.map((n) => n.toFixed(1)).join(" ")} ${m(i + 1)}`).join("")}Z`;
}
