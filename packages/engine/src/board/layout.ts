import type { Mark, Pen, Shape } from "../chalk/types";
import { doodleOf } from "./doodles";
import { flow, levels } from "./flow";
import { compile } from "./formula";
import { sketchItems, type Sketch } from "./sketch";

export type Point = [number, number];
export type Box = { x: number; y: number; w: number; h: number };

/** What the renderer has to draw. All numbers are board units. */
export type Item =
  | { t: "text"; x: number; y: number; size: number; text: string; pen: Pen; anchor: "start" | "middle" | "end"; bold?: boolean; quiet?: boolean }
  | { t: "line"; points: Point[]; pen: Pen; width: number; curved?: boolean; dashed?: boolean; quiet?: boolean; clean?: boolean; /** One quick stroke of many. */ light?: boolean }
  | { t: "shape"; shape: Exclude<Shape, "plain">; box: Box; pen: Pen }
  | { t: "area"; points: Point[]; pen: Pen; /** Filled with ink. */ full?: boolean }
  /** A pictogram, by its name. */
  | { t: "doodle"; name: string; box: Box; pen: Pen }
  | { t: "marker"; from: Point; to: Point; pen: Pen }
  | { t: "math"; box: Box; tex: string; pen: Pen; scale: number }
  | { t: "code"; box: Box; text: string; size: number }
  | { t: "image"; box: Box; src: string; text: string };

/** A picture that was found. `w` and `h` are its own size, `credit` says who made it. */
export type Picture = { src: string; w: number; h: number; credit: string };

/** How far something was moved from where it was drawn, and how much larger it was made. */
export type Move = { dx: number; dy: number; k: number };
export const moved = (b: Box, m: Move, from: Box = b): Box => ({ x: from.x + m.dx + (b.x - from.x) * m.k, y: from.y + m.dy + (b.y - from.y) * m.k, w: b.w * m.k, h: b.h * m.k });

export type Drawing = { id: string; panel: number; box: Box; items: Item[] };

export type Measure = {
  text(text: string, size: number, bold?: boolean): number;
  math(tex: string): { w: number; h: number };
};

/** Panels stand below each other, like the parts of a page. A panel is as high as what is on it, and `h` at most, unless one thing alone needs more. */
export const PANEL = { w: 1120, h: 720, gap: 84 };
const LEFT = { x: 0, w: 480 };
const RIGHT = { x: 540, w: 580 };
const TOP = 96;
const AIR = 34;
const SIZE = { title: 44, heading: 31, text: 27, label: 23, small: 20 };
const LEAD = 1.36;

/** The size of a pictogram on a card, and the sizes of the words beside it. */
const ICON = 58;
const CARD = [23, 21, 19, 17, 15];

type NodeMark = Extract<Mark, { kind: "node" }>;
type EdgeMark = Extract<Mark, { kind: "edge" }>;
type Column = "left" | "right" | "full";
type Placed = { mark: Mark; box: Box; panel: number; /** What can be seen of it, when that is less than its place. */ seen?: Box };

const mid = (b: Box): Point => [b.x + b.w / 2, b.y + b.h / 2];
export const overlaps = (a: Box, b: Box, air = 0) =>
  a.x < b.x + b.w + air && b.x < a.x + a.w + air && a.y < b.y + b.h + air && b.y < a.y + a.h + air;

const around = (boxes: Box[]): Box => {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
};

/** Where a line from the middle of a box towards `to` leaves the box. */
function border(b: Box, to: Point, air: number): Point {
  const [cx, cy] = mid(b);
  const [dx, dy] = [to[0] - cx, to[1] - cy];
  const k = Math.min((b.w / 2 + air) / Math.abs(dx || 1e-9), (b.h / 2 + air) / Math.abs(dy || 1e-9), 1);
  return [cx + dx * k, cy + dy * k];
}

function crosses(a: Point, b: Point, box: Box): boolean {
  for (let i = 1; i < 24; i++) {
    const [x, y] = [a[0] + ((b[0] - a[0]) * i) / 24, a[1] + ((b[1] - a[1]) * i) / 24];
    if (x > box.x && x < box.x + box.w && y > box.y && y < box.y + box.h) return true;
  }
  return false;
}

/** Points on a line that is bent sideways by `bow`. */
function bend(a: Point, b: Point, bow: number): Point[] {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const n: Point = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
  return [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const k = 4 * t * (1 - t) * bow;
    return [a[0] + (b[0] - a[0]) * t + n[0] * k, a[1] + (b[1] - a[1]) * t + n[1] * k];
  });
}

function head(points: Point[], pen: Pen, width = 2.2): Item {
  const [b, a] = [points.at(-1)!, points.at(-2)!];
  const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const wing = (d: number): Point => [b[0] + 14 * Math.cos(angle + d), b[1] + 14 * Math.sin(angle + d)];
  return { t: "line", points: [wing(2.62), b, wing(-2.62)], pen, width };
}

/**
 * Decides where everything goes. Marks arrive one at a time and nothing that is
 * already on the board ever moves: a diagram knows its parts and reserves the
 * place of each of them at once.
 */
export class Layout {
  private panel = -1;
  /** Where this panel begins, and how far its columns are filled. */
  private top = 0;
  /** Where its columns begin: below the title, or at once when it only continues the one above. */
  private first = TOP;
  private y = { left: TOP, right: TOP };
  private plans = new Map<string, { nodes: Map<string, Box>; edges: Map<string, { lines: Point[][]; label: Box | null }>; art: Map<string, string | null> }>();
  private placed = new Map<string, Placed>();
  private extra = new Map<string, { x: number[]; rowY: number; widths: number[] }>();
  private labels: { panel: number; box: Box }[] = [];

  constructor(private measure: Measure) {}

  get panels() {
    return this.panel + 1;
  }

  boxOf(id: string): (Box & { panel: number }) | null {
    const p = this.placed.get(id);
    return p ? { ...(p.seen ?? p.box), panel: p.panel } : null;
  }

  /** Where the newest panel begins. */
  get start() { return this.top; }

  wrap(text: string, size: number, width: number, bold = false): string[] {
    const lines: string[] = [];
    let line = "";
    for (const word of text.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (line && this.measure.text(next, size, bold) > width) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
    return lines;
  }

  place(mark: Mark): Drawing | null {
    if (this.panel < 0 && mark.kind !== "panel") this.panel = 0;
    const out = this.draw(mark);
    if (!out) return null;
    this.placed.set(mark.id, { mark, box: out.box, panel: out.panel });
    return { id: mark.id, ...out };
  }

  /** Puts a picture into its place, with a caption by hand and its maker. */
  picture(id: string, p: Picture): Drawing | null {
    const kept = this.placed.get(id);
    if ((kept?.mark.kind !== "picture" && kept?.mark.kind !== "sketch") || !(p.w > 0 && p.h > 0)) return null;
    const { box, mark } = kept, words = mark.kind === "sketch" ? mark.text ?? "" : mark.text;
    const caption = this.fit(words, box.w, 34, [SIZE.label, SIZE.small, 17]);
    const below = (words ? 36 : 4) + (p.credit ? 22 : 0);
    const k = Math.min((box.w - 16) / p.w, (box.h - below - 16) / p.h);
    const [w, h] = [p.w * k, p.h * k];
    const at = { x: box.x + (box.w - w) / 2, y: box.y + 8 + (box.h - below - 16 - h) / 2, w, h };
    const b = at.y + h + 4;
    kept.seen = at;
    const items: Item[] = [
      { t: "image", box: at, src: p.src, text: words || (mark.kind === "sketch" ? mark.brief : "") },
      ...this.lines(words ? caption.lines : [], at.x + w / 2, b + 6, caption.size, "ink", "middle"),
    ];
    if (p.credit) items.push({ t: "text", x: at.x + w / 2, y: b + 6 + 34 + 13, size: 14, text: this.fit(p.credit, box.w, 20, [14]).lines[0]!, pen: "ink", anchor: "middle", quiet: true });
    return { id, panel: kept.panel, box: { ...at, h: Math.min(h + 4 + below, box.y + box.h - at.y) }, items };
  }

  /** The student moved something. `from` is where it was drawn. Rings and arrows find it at its new place. */
  shift(id: string, from: Box, m: Move) {
    const p = this.placed.get(id);
    if (p) p.seen = moved(from, m);
  }

  /** Fills the place that was kept for a free drawing. Only lessons from before version 0.7 have them. */
  sketch(id: string, sketch: Sketch): Drawing | null {
    const p = this.placed.get(id);
    // A picture that was not found is drawn instead.
    if (p?.mark.kind !== "sketch" && p?.mark.kind !== "picture") return null;
    return { id, panel: p.panel, box: p.box, items: sketchItems(sketch, p.box, (t, s) => this.measure.text(t, s)) };
  }

  // ---- space -------------------------------------------------------------

  private newPanel(titled = false) {
    if (this.panel >= 0) this.top += Math.max(this.y.left, this.y.right) - 20 + (titled ? PANEL.gap : AIR);
    this.panel++;
    this.first = titled ? TOP : 0;
    this.y = { left: this.first, right: this.first };
  }

  private reserve(column: Column, h: number, air = AIR): Box {
    const height = h;
    // A drawing may be higher than usual. Then there is as much room beside it.
    const fits = (y: number) => y === this.first || y + height <= Math.max(PANEL.h, column === "left" ? this.y.right - AIR : 0) + 1;
    let col = column;
    if (col === "full") {
      if (!fits(Math.max(this.y.left, this.y.right))) this.newPanel();
      const y = Math.max(this.y.left, this.y.right);
      this.y = { left: y + height + air, right: y + height + air };
      return { x: 0, y: this.top + y, w: PANEL.w, h: height };
    }
    if (!fits(this.y[col])) {
      // Text may go on in the right column if nothing was drawn there yet.
      if (col === "left" && this.y.right === this.first) col = "right";
      else this.newPanel();
    }
    const side = col === "left" ? LEFT : RIGHT;
    const box = { x: side.x, y: this.top + this.y[col], w: side.w, h: height };
    this.y[col] += height + air;
    return box;
  }

  /** A drawing stands on the right. When that side is full and nothing is written yet, it stands beside the first one instead of far below it. */
  private drawing(h: number, w: number): Box {
    const free = this.y.left === this.first && this.y.right > this.first && w <= LEFT.w && this.first + h <= PANEL.h + 1;
    return this.reserve(free && this.y.right + h > PANEL.h + 1 ? "left" : "right", h);
  }

  private lines(lines: string[], x: number, y: number, size: number, pen: Pen, anchor: "start" | "middle" | "end" = "start", bold = false): Item[] {
    return lines.map((text, i) => ({ t: "text", x, y: y + size * 0.86 + i * size * LEAD, size, text, pen, anchor, ...(bold ? { bold } : {}) }));
  }

  /** The largest size at which a text fits into a box, with its lines. */
  private fit(text: string, w: number, h: number, sizes: number[]) {
    for (const size of sizes) {
      const lines = this.wrap(text, size, w);
      if (lines.length * size * LEAD <= h && lines.every((l) => this.measure.text(l, size) <= w)) return { size, lines };
    }
    const size = sizes.at(-1)!;
    const lines = this.wrap(text, size, w).slice(0, Math.max(1, Math.floor(h / (size * LEAD))));
    const widest = Math.max(...lines.map((l) => this.measure.text(l, size)));
    return { size: widest > w ? Math.max(13, (size * w) / widest) : size, lines };
  }

  // ---- marks -------------------------------------------------------------

  private draw(mark: Mark): Omit<Drawing, "id"> | null {
    const done = (box: Box, items: Item[], panel = this.panel) => ({ panel, box, items });

    switch (mark.kind) {
      case "panel": {
        this.newPanel(true);
        const [x, y] = [0, this.top];
        let size = SIZE.title;
        while (size > 26 && this.measure.text(mark.text, size, true) > PANEL.w) size -= 2;
        const w = Math.min(PANEL.w, this.measure.text(mark.text, size, true));
        return done({ x, y, w, h: 66 }, [
          { t: "text", x, y: y + 42, size, text: mark.text, pen: "ink", anchor: "start", bold: true },
          { t: "line", points: [[x, y + 60], [x + w / 2, y + 65], [x + w, y + 58]], pen: "turmeric", width: 3.4, curved: true },
        ]);
      }
      case "heading": {
        const lines = this.wrap(mark.text, SIZE.heading, LEFT.w, true);
        const box = this.reserve("left", lines.length * SIZE.heading * LEAD, 10);
        const pen = mark.pen === "ink" ? "peacock" : mark.pen;
        return done(box, this.lines(lines, box.x, box.y, SIZE.heading, pen, "start", true));
      }
      case "note": {
        const lines = this.wrap(mark.text, SIZE.text, LEFT.w);
        const box = this.reserve("left", lines.length * SIZE.text * LEAD, 20);
        return done({ ...box, w: Math.min(box.w, Math.max(...lines.map((l) => this.measure.text(l, SIZE.text)))) }, this.lines(lines, box.x, box.y, SIZE.text, mark.pen));
      }
      case "bullet": {
        const lines = this.wrap(mark.text, SIZE.text, LEFT.w - 30);
        const box = this.reserve("left", lines.length * SIZE.text * LEAD, 10);
        const y = box.y + SIZE.text * 0.6;
        return done(box, [
          { t: "line", points: [[box.x + 2, y], [box.x + 15, y]], pen: mark.pen === "ink" ? "turmeric" : mark.pen, width: 3 },
          ...this.lines(lines, box.x + 30, box.y, SIZE.text, mark.pen),
        ]);
      }
      case "math": {
        const m = this.measure.math(mark.tex);
        const wide = m.w > LEFT.w * 1.45;
        const scale = Math.min(1.25, (wide ? PANEL.w : LEFT.w) / m.w);
        const box = this.reserve(wide ? "full" : "left", m.h * scale + 12, 22);
        return done({ ...box, w: m.w * scale }, [{ t: "math", box: { ...box, w: m.w * scale }, tex: mark.tex, pen: mark.pen, scale }]);
      }
      case "code": {
        const all = mark.text.split("\n").slice(0, 20);
        const size = Math.min(21, (RIGHT.w - 48) / (Math.max(...all.map((l) => l.length), 1) * 0.6));
        const box = this.reserve("right", all.length * size * 1.5 + 36);
        return done(box, [{ t: "code", box, text: all.join("\n"), size }]);
      }
      case "write": {
        const size = 23;
        const set = (w: number) => {
          const head = mark.title ? this.wrap(mark.title, SIZE.heading, w, true) : [];
          const body = mark.text.split("\n").map((l) => { const point = l.startsWith("- "); return { point, lines: this.wrap(point ? l.slice(2) : l, size, w - (point ? 30 : 0)) }; });
          const top = head.length * SIZE.heading * LEAD;
          return { head, body, top, h: top + body.reduce((a, b) => a + b.lines.length * size * LEAD + 9, 0) };
        };
        // Beside the drawing when there is room for it, else across the whole page.
        const slim = set(LEFT.w);
        const beside = this.y.right > this.first && this.y.left + slim.h <= Math.max(PANEL.h, this.y.right) + 1;
        const { head, body, top, h } = beside ? slim : set(PANEL.w);
        const box = this.reserve(beside ? "left" : "full", h, 22);
        let y = box.y + top;
        return done(box, [...this.lines(head, box.x, box.y, SIZE.heading, "peacock", "start", true), ...body.flatMap(({ point, lines }): Item[] => {
          const at = y;
          y += lines.length * size * LEAD + 9;
          return [...(point ? [{ t: "line" as const, points: [[box.x + 2, at + size * 0.6], [box.x + 15, at + size * 0.6]] as Point[], pen: "turmeric" as const, width: 3 }] : []), ...this.lines(lines, box.x + (point ? 30 : 0), at, size, "ink")];
        })]);
      }
      case "divider": {
        const box = this.reserve("left", 4, 24);
        return done(box, [{ t: "line", points: [[box.x, box.y], [box.x + box.w / 2, box.y + 3], [box.x + box.w, box.y]], pen: "ink", width: 1.4, quiet: true, curved: true }]);
      }
      case "table": {
        const box = this.reserve("right", 44, 0);
        const n = mark.head.length;
        const widths = mark.head.map((_, i) => (i ? (box.w * 0.94) / n : box.w - ((box.w * 0.94) / n) * (n - 1)));
        const x = widths.map((_, i) => box.x + widths.slice(0, i).reduce((a, b) => a + b, 0));
        this.extra.set(mark.id, { x, rowY: box.y + 44, widths });
        return done(box, [
          ...mark.head.flatMap((h, i) => {
            const f = this.fit(h, widths[i]! - 16, 36, [SIZE.label, SIZE.small, 17]);
            return this.lines(f.lines, x[i]!, box.y, f.size, "peacock", "start", true);
          }),
          { t: "line", points: [[box.x, box.y + 38], [box.x + box.w, box.y + 36]], pen: "peacock", width: 2.4 },
        ]);
      }
      case "row": {
        const table = this.extra.get(mark.table);
        const parent = this.placed.get(mark.table);
        if (!table || !parent) return null;
        const cells = mark.cells.map((c, i) => this.fit(c, table.widths[i]! - 16, 90, [SIZE.label, SIZE.small, 17]));
        const h = Math.max(...cells.map((c) => c.lines.length * c.size * LEAD), 30) + 18;
        // A table on an older panel cannot grow into the one below.
        if (parent.panel !== this.panel) return null;
        const y = table.rowY;
        table.rowY += h;
        this.y.right = Math.max(this.y.right, table.rowY - this.top + AIR);
        const box = { x: parent.box.x, y, w: parent.box.w, h };
        return done(box, [
          ...cells.flatMap((c, i) => this.lines(c.lines, table.x[i]!, y + 8, c.size, "ink")),
          { t: "line", points: [[box.x, y + h], [box.x + box.w, y + h]], pen: "ink", width: 1.1, quiet: true },
        ], parent.panel);
      }
      case "diagram": {
        const title = mark.text ? 40 : 0;
        const plan = this.arrange(mark.id, mark.nodes ?? [], mark.edges ?? []);
        const box = plan.w > RIGHT.w ? this.reserve("full", title + plan.h) : this.drawing(title + plan.h, plan.w);
        this.settle(mark.id, plan, box, title);
        return done(box, title ? this.lines([mark.text], box.x, box.y, SIZE.label, "ink", "start", true) : []);
      }
      case "node": {
        const d = this.placed.get(mark.diagram);
        if (d?.mark.kind !== "diagram") return null;
        let plan = this.plans.get(mark.diagram)!;
        let panel = d.panel;
        if (!plan.nodes.has(mark.id)) {
          // It was added later. What is there does not move, so it stands below.
          const late = this.arrange(mark.id, [mark], []);
          const box = this.reserve("right", late.h);
          this.settle(mark.id, late, box, 0);
          plan = this.plans.get(mark.id)!;
          panel = this.panel;
        }
        return done(plan.nodes.get(mark.id)!, this.card(mark, plan.nodes.get(mark.id)!, plan.art.get(mark.id) ?? null), panel);
      }
      case "edge":
      case "arrow": {
        const a = this.placed.get(mark.from);
        const b = this.placed.get(mark.to);
        if (!a || !b || overlaps(a.box, b.box) || (a.panel !== b.panel && Math.abs(mid(a.box)[1] - mid(b.box)[1]) > PANEL.h)) return null;
        const plan = mark.kind === "edge" && this.plans.get(mark.diagram)?.edges.get(mark.id);
        if (plan) return done(...this.link(mark, plan), a.panel);
        const blocks = [...this.placed.values()].filter((p) => p.panel === a.panel && p.mark.kind === "node" && p !== a && p !== b).map((p) => p.box);
        const back = [...this.placed.values()].some((p) => p.mark.kind === "edge" && p.mark.from === mark.to && p.mark.to === mark.from);
        const straight = [border(a.box, mid(b.box), 8), border(b.box, mid(a.box), 10)] as const;
        // A line through a picture or a text explains nothing.
        if ([...this.placed.values()].some((p) => p !== a && p !== b && ["picture", "sketch", "write", "plot", "table", "math"].includes(p.mark.kind) && crosses(straight[0], straight[1], p.box))) return null;
        let bow = back ? 26 : 0;
        if (blocks.some((k) => crosses(straight[0], straight[1], k)))
          bow = [70, -70, 110, -110].find((n) => {
            const pts = bend(straight[0], straight[1], n);
            return !blocks.some((k) => pts.slice(1).some((p, i) => crosses(pts[i]!, p, k)));
          }) ?? 90;
        const points = bend(straight[0], straight[1], bow);
        const dashed = mark.kind === "edge" && mark.dashed;
        const items: Item[] = [{ t: "line", points, pen: mark.pen, width: 2.4, curved: true, ...(dashed ? { dashed } : {}) }, head(points, mark.pen, 2.4)];
        const boxes: Box[] = [around(points.map(([x, y]) => ({ x, y, w: 1, h: 1 })))];
        if (mark.text) {
          const label = this.label(mark.text, points, [...blocks, a.box, b.box], a.panel);
          if (label) {
            items.push(...this.lines(label.lines, label.box.x + label.box.w / 2, label.box.y, label.size, mark.pen, "middle"));
            boxes.push(label.box);
          }
        }
        return done(around(boxes), items, a.panel);
      }
      case "cycle": {
        const box = this.reserve("right", 430);
        const f = this.fit(mark.text, 170, 90, [30, 26, 22, 19]);
        const [cx, cy] = mid(box);
        return done(box, mark.text ? this.lines(f.lines, cx, cy - (f.lines.length * f.size * LEAD) / 2, f.size, "peacock", "middle", true) : []);
      }
      case "step": {
        const c = this.placed.get(mark.cycle);
        if (c?.mark.kind !== "cycle" || mark.index >= c.mark.steps) return null;
        const n = c.mark.steps;
        const [cx, cy] = mid(c.box);
        const at = (i: number): Point => {
          const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n;
          return [cx + (290 - w / 2) * Math.cos(angle), cy + (215 - h / 2) * Math.sin(angle)];
        };
        const [w, h] = n > 4 ? [142, 76] : [156, 96];
        const art = doodleOf(mark);
        const size = art ? h * 0.6 : 0;
        const f = this.fit(mark.text, w - 14, art ? h - size : h - 26, art ? [21, 18, 16, 14] : [23, 20, 18, 16]);
        const cell = (i: number): Box => ({ x: at(i)[0] - w / 2, y: at(i)[1] - h / 2, w, h });
        const box = cell(mark.index);
        const items: Item[] = [
          art ? { t: "doodle", name: art, box: { x: box.x + (w - size) / 2, y: box.y, w: size, h: size }, pen: mark.pen } : { t: "shape", shape: "round", box: { ...box, y: box.y + 8, h: h - 16 }, pen: mark.pen },
          ...this.lines(f.lines, box.x + w / 2, art ? box.y + size : box.y + (h - f.lines.length * f.size * LEAD) / 2 + f.size * 0.13, f.size, "ink", "middle"),
        ];
        const link = (from: number, to: number) => {
          // Along the circle, from where it leaves one box to where it meets the next.
          const outside = ([x, y]: Point, b: Box, air: number) => x < b.x - air || x > b.x + b.w + air || y < b.y - air || y > b.y + b.h + air;
          const way = Array.from({ length: 61 }, (_, i) => at(from + i / 60)).filter((p) => outside(p, cell(from), 6) && outside(p, cell(to), 9));
          const points = [0, 0.33, 0.67, 1].map((k) => way[Math.round(k * (way.length - 1))]!);
          items.push({ t: "line", points, pen: "peacock", width: 2.2, curved: true }, head(points, "peacock"));
        };
        if (mark.index > 0) link(mark.index - 1, mark.index);
        if (mark.index === n - 1) link(n - 1, n);
        return done(box, items, c.panel);
      }
      case "timeline": {
        const box = this.reserve("full", 250);
        const y = box.y + 132;
        const line: Point[] = [[box.x, y], [box.x + box.w / 2, y + 3], [box.x + box.w, y]];
        return done(box, [...(mark.text ? this.lines([mark.text], box.x, box.y, SIZE.label, "ink", "start", true) : []), { t: "line", points: line, pen: "ink", width: 2.4, curved: true }, head(line, "ink")]);
      }
      case "event": {
        const t = this.placed.get(mark.timeline);
        if (t?.mark.kind !== "timeline" || mark.index >= t.mark.events) return null;
        const w = t.box.w / t.mark.events;
        const x = t.box.x + w * (mark.index + 0.5) - 8;
        const y = t.box.y + 132;
        const f = this.fit(mark.text, w - 18, 92, [SIZE.label, SIZE.small, 17, 15]);
        const when = this.fit(mark.when, w - 18, 32, [25, 21, 18]);
        return done({ x: x - w / 2 + 9, y: y - 48, w: w - 18, h: 156 }, [
          { t: "shape", shape: "circle", box: { x: x - 8, y: y - 8, w: 16, h: 16 }, pen: mark.pen },
          ...this.lines(when.lines, x, y - 48, when.size, mark.pen, "middle", true),
          ...this.lines(f.lines, x, y + 20, f.size, "ink", "middle"),
        ], t.panel);
      }
      case "plot":
        return this.plot(mark);
      case "sketch":
      case "picture": {
        // Rather a little smaller than away from what it belongs to.
        const left = PANEL.h - this.y.right;
        const beside = this.y.left === this.first && left < 380;
        return done(this.drawing(left >= 260 && !beside ? Math.min(430, left) : 430, LEFT.w), []);
      }
      case "circle":
      case "underline":
      case "highlight":
      case "strike":
      case "point": {
        const target = this.placed.get(mark.target);
        if (!target) return null;
        return done(...this.annotate(mark.kind, target.seen ?? target.box, mark.pen), target.panel);
      }
    }
  }

  /** Decides how large the parts of a diagram are and where they stand. All cards of one diagram are equally wide. */
  private arrange(_id: string, nodes: NodeMark[], edges: EdgeMark[]) {
    // One pictogram for two different things explains neither.
    const art = new Map<string, string | null>();
    for (const n of nodes) { const a = doodleOf(n); art.set(n.id, a && ![...art.values()].includes(a) ? a : null); }
    const known = new Set(nodes.map((n) => n.id));
    const good = edges.filter((e) => known.has(e.from) && known.has(e.to) && e.from !== e.to);
    const { level } = levels(nodes.map((n) => n.id), good);
    const perLevel = [...level.values()].reduce((m, l) => m.set(l, (m.get(l) ?? 0) + 1), new Map<number, number>());
    const beside = good.length ? Math.min(3, Math.max(1, ...perLevel.values())) : Math.min(nodes.length > 4 ? 3 : 2, Math.max(1, nodes.length));
    const widest = Math.max(120, ...nodes.map((n) => this.measure.text(n.text, SIZE.label) + 40 + (art.get(n.id) ? ICON + 8 : 0)));
    const w = Math.min(widest, beside === 1 ? 330 : (RIGHT.w - 34 * (beside - 1)) / beside);
    // Three narrow cards leave no room beside a pictogram, so there it stands above the words.
    const stacked = w < 200;
    const sized = nodes.map((n) => {
      const icon = art.get(n.id) ? (n.big ? ICON + 14 : ICON) : 0;
      const f = this.fit(n.text, w - 28 - (stacked ? 0 : icon && icon + 8), 100, CARD);
      const text = f.lines.length * f.size * LEAD;
      return { id: n.id, w, h: Math.max(54, stacked && icon ? icon + text + 18 : Math.max(icon + 14, text + 22)) };
    });
    // What stands on one level is equally high.
    for (const n of sized) n.h = Math.max(...sized.filter((o) => !good.length || level.get(o.id) === level.get(n.id)).map((o) => o.h));
    const words = good.map((e) => {
      const lines = e.text ? this.wrap(e.text, SIZE.small, 150) : [];
      return { id: e.id, from: e.from, to: e.to, w: lines.length ? Math.max(...lines.map((l) => this.measure.text(l, SIZE.small))) + 12 : 0, h: lines.length * SIZE.small * LEAD };
    });
    return { ...flow(sized, words, RIGHT.w), art };
  }

  /** Gives the parts of a diagram their places on the board. */
  private settle(id: string, plan: ReturnType<Layout["arrange"]>, box: Box, title: number) {
    const [dx, dy] = [box.x + (box.w - plan.w) / 2, box.y + title];
    const to = (b: Box): Box => ({ ...b, x: b.x + dx, y: b.y + dy });
    this.plans.set(id, {
      art: plan.art,
      nodes: new Map([...plan.nodes].map(([k, b]) => [k, to(b)])),
      edges: new Map([...plan.edges].map(([k, e]) => [k, { lines: e.lines.map((l) => l.map(([x, y]) => [x + dx, y + dy] as Point)), label: e.label && to(e.label) }])),
    });
  }

  /** One part of a diagram: a card with its name, and a pictogram if there is one for it. */
  private card(n: NodeMark, box: Box, art: string | null): Item[] {
    const stacked = box.w < 200;
    const icon = art ? (n.big ? ICON + 14 : ICON) : 0;
    const f = this.fit(n.text, box.w - 28 - (stacked ? 0 : icon && icon + 8), 100, CARD);
    const [h, w] = [f.lines.length * f.size * LEAD, Math.max(...f.lines.map((l) => this.measure.text(l, f.size)))];
    const items: Item[] = [{ t: "shape", shape: "round", box, pen: n.pen }];
    if (icon && stacked) {
      const y = box.y + (box.h - icon - h) / 2;
      items.push({ t: "doodle", name: art!, box: { x: box.x + (box.w - icon) / 2, y, w: icon, h: icon }, pen: n.pen }, ...this.lines(f.lines, box.x + box.w / 2, y + icon + 2, f.size, "ink", "middle"));
    } else {
      const x = box.x + (box.w - w - (icon && icon + 8)) / 2;
      if (icon) items.push({ t: "doodle", name: art!, box: { x, y: box.y + (box.h - icon) / 2, w: icon, h: icon }, pen: n.pen });
      items.push(...this.lines(f.lines, icon ? x + icon + 8 : box.x + box.w / 2, box.y + (box.h - h) / 2 + f.size * 0.1, f.size, "ink", icon ? "start" : "middle"));
    }
    return items;
  }

  /** An arrow of a diagram, on the way that was kept free for it. */
  private link(e: EdgeMark, plan: { lines: Point[][]; label: Box | null }): [Box, Item[]] {
    const items: Item[] = plan.lines.map((points) => ({ t: "line", points, pen: e.pen, width: 2.6, ...(points.length > 2 ? { curved: true } : {}), ...(e.dashed ? { dashed: true } : {}) }));
    items.push(head(plan.lines.at(-1)!, e.pen, 2.6));
    if (plan.label && e.text) items.push(...this.lines(this.wrap(e.text, SIZE.small, 150), plan.label.x + plan.label.w / 2, plan.label.y, SIZE.small, e.pen, "middle"));
    return [around([...plan.lines.flat().map(([x, y]) => ({ x, y, w: 1, h: 1 })), ...(plan.label ? [plan.label] : [])]), items];
  }

  private annotate(kind: "circle" | "underline" | "highlight" | "strike" | "point", b: Box, pen: Pen): [Box, Item[]] {
    const y = b.y + b.h;
    switch (kind) {
      case "circle": {
        const box = { x: b.x - 16, y: b.y - 13, w: b.w + 32, h: b.h + 26 };
        return [box, [{ t: "line", points: ring(box), pen, width: 2.8, curved: true }]];
      }
      case "underline":
        return [{ x: b.x, y, w: b.w, h: 10 }, [{ t: "line", points: [[b.x, y + 5], [b.x + b.w / 2, y + 8], [b.x + b.w, y + 3]], pen, width: 3, curved: true }]];
      case "highlight":
        return [b, [{ t: "marker", from: [b.x - 4, b.y + b.h / 2], to: [b.x + b.w + 4, b.y + b.h / 2 - 2], pen }]];
      case "strike":
        return [b, [{ t: "line", points: [[b.x - 6, b.y + b.h * 0.62], [b.x + b.w + 6, b.y + b.h * 0.4]], pen, width: 3 }]];
      case "point": {
        const points: Point[] = [[b.x - 58, y + 34], [b.x - 34, y + 20], [b.x - 8, y - 4]];
        return [{ x: b.x - 58, y: b.y, w: b.w + 58, h: b.h + 34 }, [{ t: "line", points, pen, width: 2.8, curved: true }, head(points, pen, 2.8)]];
      }
    }
  }

  /** Finds a place beside a line where a label covers nothing. */
  private label(text: string, points: Point[], blocks: Box[], panel: number) {
    const taken = [...blocks, ...this.labels.filter((l) => l.panel === panel).map((l) => l.box)];
    const spots: [number, number][] = [[2, 1], [2, -1], [1, 1], [3, 1], [1, -1], [3, -1]];
    for (const size of [SIZE.small, 17, 15])
      for (const width of [150, 104, 72, 240]) {
        const lines = this.wrap(text, size, width);
        const w = Math.max(...lines.map((l) => this.measure.text(l, size)));
        const h = lines.length * size * LEAD;
        if (lines.length > 3) continue;
        for (const [at, side] of spots) {
          const [x, y] = points[at]!;
          const [p, q] = [points[at - 1]!, points[at + 1]!];
          const flat = Math.abs(q[0] - p[0]) > Math.abs(q[1] - p[1]);
          const box = flat ? { x: x - w / 2, y: side > 0 ? y - h - 7 : y + 9, w, h } : { x: side > 0 ? x + 12 : x - w - 12, y: y - h / 2, w, h };
          if (box.x < 0 || box.x + w > PANEL.w) continue;
          if (taken.some((b) => overlaps(b, box, 2))) continue;
          if (points.slice(1).some((e, i) => crosses(points[i]!, e, box))) continue;
          this.labels.push({ panel, box });
          return { box, lines, size };
        }
      }
    return null;
  }

  private plot(mark: Extract<Mark, { kind: "plot" }>): Omit<Drawing, "id"> | null {
    const f = compile(mark.fn);
    if (!f) return null;
    const samples = Array.from({ length: 161 }, (_, i) => {
      const x = mark.from + ((mark.to - mark.from) * i) / 160;
      return [x, f(x)] as Point;
    });
    const ys = samples.map((s) => s[1]).filter(Number.isFinite).sort((a, b) => a - b);
    if (ys.length < 8) return null;
    // Poles would flatten everything else, so the outer 4 % do not set the scale.
    let lo = ys[Math.floor(ys.length * 0.04)]!;
    let hi = ys[Math.ceil(ys.length * 0.96) - 1]!;
    if (Math.abs(ys.at(-1)! - ys[0]!) < (hi - lo) * 2.5) [lo, hi] = [ys[0]!, ys.at(-1)!];
    if (hi - lo < 1e-9) [lo, hi] = [lo - 1, hi + 1];
    if (lo > 0 && lo < (hi - lo) * 0.6) lo = 0;
    const room = (hi - lo) * 0.08;
    [lo, hi] = [lo - room, hi + room];

    const box = this.reserve("right", 380);
    const [x0, y0, w, h] = [box.x + 24, box.y + 16, box.w - 48, box.h - 56];
    const X = (x: number) => x0 + ((x - mark.from) / (mark.to - mark.from)) * w;
    const Y = (y: number) => y0 + (1 - (y - lo) / (hi - lo)) * h;
    const axisY = lo <= 0 && hi >= 0 ? Y(0) : y0 + h;
    const axisX = mark.from <= 0 && mark.to >= 0 ? X(0) : x0;
    const horizontal: Point[] = [[x0 - 14, axisY], [x0 + w + 16, axisY]];
    const vertical: Point[] = [[axisX, y0 + h + 10], [axisX, y0 - 14]];
    const items: Item[] = [
      { t: "line", points: horizontal, pen: "ink", width: 1.8 }, head(horizontal, "ink", 1.8),
      { t: "line", points: vertical, pen: "ink", width: 1.8 }, head(vertical, "ink", 1.8),
    ];
    const step = niceStep(mark.to - mark.from);
    for (let v = Math.ceil(mark.from / step) * step; v <= mark.to + 1e-9; v += step) {
      const n = Math.round(v * 1000) / 1000;
      if (n === 0) continue;
      items.push({ t: "line", points: [[X(n), axisY - 5], [X(n), axisY + 5]], pen: "ink", width: 1.4 });
      items.push({ t: "text", x: X(n), y: axisY + 24, size: 17, text: String(n).replace("-", "−"), pen: "ink", anchor: "middle", quiet: true });
    }
    let run: Point[] = [];
    const flush = () => {
      if (run.length > 1) items.push({ t: "line", points: run, pen: mark.pen, width: 3, curved: true, clean: true });
      run = [];
    };
    for (const [x, y] of samples) Number.isFinite(y) && y >= lo && y <= hi ? run.push([X(x), Y(y)]) : flush();
    flush();
    if (mark.text) items.push({ t: "text", x: box.x + box.w - 6, y: box.y + 22, size: SIZE.label, text: mark.text, pen: mark.pen, anchor: "end", bold: true });
    return { panel: this.panel, box, items };
  }
}

function ring(b: Box): Point[] {
  const [cx, cy] = mid(b);
  // A little more than one turn, ending outside its start, as a hand does it.
  return Array.from({ length: 20 }, (_, i) => {
    const a = -2.2 + (i / 19) * 6.75;
    const k = 1 + (i / 19) * 0.07;
    return [cx + (b.w / 2) * k * Math.cos(a), cy + (b.h / 2) * k * Math.sin(a)];
  });
}

function niceStep(range: number): number {
  const raw = range / 7;
  const unit = 10 ** Math.floor(Math.log10(raw));
  return unit * ([1, 2, 5, 10].find((n) => n * unit >= raw) ?? 10);
}
