import { PENS, type Pen } from "../chalk/types";
import type { Box, Item, Point } from "./layout";

/** A free drawing in a field of 580 x 400. */
export type Sketch = { shapes: SketchShape[] };
export type SketchShape = { kind: "line" | "curve" | "area" | "circle" | "hatch" | "solid" | "label"; points: number[][]; pen: string; text: string };
export const FIELD = { w: 580, h: 400 };

export const SKETCH_SCHEMA = {
  type: "object", additionalProperties: false, required: ["shapes"],
  properties: {
    shapes: {
      type: "array", minItems: 2, maxItems: 90,
      items: {
        type: "object", additionalProperties: false, required: ["kind", "points", "pen", "text"],
        properties: {
          kind: { type: "string", enum: ["line", "curve", "area", "circle", "hatch", "solid", "label"] },
          points: { type: "array", items: { type: "array", items: { type: "number" } } },
          pen: { type: "string", enum: [...PENS] },
          text: { type: "string" },
        },
      },
    },
  },
};

/** Parallel strokes inside an outline, the way an engraver makes a shadow. */
export function hatch(outline: Point[], gap: number): [Point, Point][] {
  const [c, s] = [Math.cos(-0.9), Math.sin(-0.9)];
  // Turned so that the strokes lie flat, cut there, and turned back.
  const flat = outline.map(([x, y]): Point => [x * c + y * s, y * c - x * s]);
  const ys = flat.map((p) => p[1]);
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  const step = Math.max(gap, (bottom - top) / 45, 1);
  const out: [Point, Point][] = [];
  const back = (x: number, y: number): Point => [x * c - y * s, y * c + x * s];
  for (let y = top + step / 2; y < bottom; y += step) {
    const xs = flat.flatMap((p, i) => {
      const q = flat[(i + 1) % flat.length]!;
      return p[1] <= y === q[1] <= y ? [] : [p[0] + ((y - p[1]) / (q[1] - p[1])) * (q[0] - p[0])];
    }).sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1]! - xs[i]! > 4) out.push([back(xs[i]! + 1, y), back(xs[i + 1]! - 1, y)]);
  }
  return out;
}

/** Turns a sketch into things the board can draw. Anything odd in it is left out. */
export function sketchItems(sketch: Sketch, box: Box, width: (text: string, size: number) => number): Item[] {
  const k = Math.min(box.w / FIELD.w, box.h / FIELD.h);
  const clamp = (n: number, max: number) => Math.min(max, Math.max(0, n));
  const items: Item[] = [];
  const labels: Box[] = [];
  for (const s of Array.isArray(sketch?.shapes) ? sketch.shapes.slice(0, 100) : []) {
    const pen: Pen = (PENS as readonly string[]).includes(s.pen) ? (s.pen as Pen) : "ink";
    const points = (Array.isArray(s.points) ? s.points : [])
      .filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))
      .map((p): Point => [box.x + clamp(p[0]!, FIELD.w) * k, box.y + clamp(p[1]!, FIELD.h) * k]);
    const [a, b] = points;
    if (!a) continue;
    if (s.kind === "line" && b) items.push({ t: "line", points, pen, width: 2.4 });
    else if (s.kind === "curve" && b) items.push({ t: "line", points, pen, width: 2.4, curved: points.length > 2 });
    else if (s.kind === "area" && points.length > 2) items.push({ t: "area", points, pen });
    else if (s.kind === "solid" && points.length > 2) items.push({ t: "area", points, pen, full: true });
    else if (s.kind === "hatch" && points.length > 2) for (const l of hatch(points, 9 * k)) items.push({ t: "line", points: l, pen, width: 1.3, light: true });
    else if (s.kind === "circle" && b) {
      // The second point is a corner of the circle's frame, so ovals work too.
      const [rx, ry] = [Math.max(4, Math.abs(b[0] - a[0])), Math.max(4, Math.abs(b[1] - a[1]) || Math.abs(b[0] - a[0]))];
      items.push({ t: "shape", shape: "circle", pen, box: { x: a[0] - rx, y: a[1] - ry, w: rx * 2, h: ry * 2 } });
    } else if (s.kind === "label" && s.text) {
      const size = 21;
      const w = width(s.text, size);
      const at = { x: Math.min(Math.max(a[0], box.x), box.x + box.w - w), y: a[1] - size * 0.7, w, h: size * 1.3 };
      // Labels never cover each other: a later one moves down.
      for (let i = 0; i < 12 && labels.some((l) => at.x < l.x + l.w + 6 && l.x < at.x + at.w + 6 && at.y < l.y + l.h && l.y < at.y + at.h); i++) at.y += 14;
      at.y = Math.min(at.y, box.y + box.h - at.h);
      labels.push(at);
      if (b) {
        // Above or below its text the pointer starts at the edge, never in the middle of a word.
        const beside = b[0] < at.x || b[0] > at.x + w;
        const from: Point = [b[0] < at.x ? at.x - 5 : b[0] > at.x + w ? at.x + w + 5 : at.x + w / 2, beside ? at.y + at.h / 2 : b[1] > at.y ? at.y + at.h + 3 : at.y - 3];
        items.push({ t: "line", points: [from, b], pen, width: 1.5 });
      }
      items.push({ t: "text", x: at.x, y: at.y + size * 0.95, size, text: s.text, pen, anchor: "start" });
    }
  }
  return items;
}
