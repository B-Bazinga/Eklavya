import { slug } from "../chalk/reader";
import { cited } from "../harness/book";
import type { Drawn, Mark, Pen, Shape } from "../chalk/types";
import { doodleOf } from "./doodles";
import { flow, levels } from "./flow";
import { compile } from "./formula";
import { sketchItems, type Sketch } from "./sketch";

export type Point = [number, number];
export type Box = { x: number; y: number; w: number; h: number };

/** What the renderer has to draw. All numbers are board units. */
export type Item =
  | { t: "text"; x: number; y: number; size: number; text: string; pen: Pen; anchor: "start" | "middle" | "end"; bold?: boolean; quiet?: boolean }
  | { t: "line"; points: Point[]; pen: Pen; width: number; curved?: boolean; dashed?: boolean; quiet?: boolean; clean?: boolean; /** One quick stroke of many. */ light?: boolean; /** It separates parts of a page and belongs to nothing on it. */ rule?: boolean }
  | { t: "shape"; shape: Exclude<Shape, "plain">; box: Box; pen: Pen; /** With even lines, like a printed diagram. */ clean?: boolean }
  | { t: "area"; points: Point[]; pen: Pen; /** Filled with ink. */ full?: boolean; /** With even edges, and without an outline. */ clean?: boolean; /** It grows from the left. */ grows?: boolean }
  /** A pictogram, by its name. */
  | { t: "doodle"; name: string; box: Box; pen: Pen }
  | { t: "marker"; from: Point; to: Point; pen: Pen }
  | { t: "math"; box: Box; tex: string; pen: Pen; scale: number }
  | { t: "code"; box: Box; text: string; size: number }
  | { t: "image"; box: Box; src: string; text: string }
  /** A whole mermaid diagram. Its things are faint until their turn comes. */
  | { t: "chart"; box: Box; drawn: Drawn; links: { from: string; to: string }[] }
  /** One thing of the diagram with the name `of`. */
  | { t: "part"; of: string; part: string; box: Box }
  /** A frame that says: this one. */
  | { t: "frame"; box: Box; pen: Pen; corners?: boolean };

/** A picture that was found. `w` and `h` are its own size, `credit` says who made it. */
export type Picture = { src: string; w: number; h: number; credit: string };

/** How far something was moved from where it was drawn, and how much larger it was made. */
export type Move = { dx: number; dy: number; k: number };
export const moved = (b: Box, m: Move, from: Box = b): Box => ({ x: from.x + m.dx + (b.x - from.x) * m.k, y: from.y + m.dy + (b.y - from.y) * m.k, w: b.w * m.k, h: b.h * m.k });

/** `panel` is the section it belongs to, `page` the sheet it stands on. `art`: it is a drawing, not text. */
export type Drawing = { id: string; panel: number; page: number; art: boolean; box: Box; items: Item[]; /** The title of its section, which would have been left alone on the page before. It stands here now, and no longer there. */ title?: Drawing };

export type Measure = {
  text(text: string, size: number, bold?: boolean): number;
  math(tex: string): { w: number; h: number };
};

/**
 * A page is as wide as a screen and has three columns, like a magazine. Sections follow each other
 * down the columns, large drawings stand across two or three of them. Pages stand below each other.
 */
export const PAGE = { w: 1640, h: 740, gap: 110, columns: 3 };
const GUTTER = 58;
const COLUMN = (PAGE.w - GUTTER * (PAGE.columns - 1)) / PAGE.columns;
const across = (span: number) => COLUMN * span + GUTTER * (span - 1);
export const columnX = (c: number) => c * (COLUMN + GUTTER);
/** Less than this below a title looks lost. */
const START = 430;
/** A short line may stand a little lower than everything else, rather than alone in the next column. */
const SLACK = 26;
const AIR = 30;
const SIZE = { title: 38, heading: 28, text: 25, body: 22, label: 22, small: 19 };
const LEAD = 1.36;

/** The size of a pictogram on a card, and the sizes of the words beside it. */
const ICON = 58;
const CARD = [23, 21, 19, 17, 15];

type NodeMark = Extract<Mark, { kind: "node" }>;
type EdgeMark = Extract<Mark, { kind: "edge" }>;
type Placed = { mark: Mark; box: Box; panel: number; page: number; /** Where its lines of text are. */ lines: Box[]; /** What can be seen of it, when that is less than its place. */ seen?: Box };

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

const TEXT = new Set<Mark["kind"]>(["panel", "heading", "note", "bullet", "term", "fact", "write", "quote", "divider", "math", "circle", "box", "underline", "highlight", "strike", "point"]);

/**
 * Decides where everything goes. Marks arrive one at a time and nothing that is
 * already on the board ever moves: a diagram knows its parts and reserves the
 * place of each of them at once.
 */
export class Layout {
  private panel = -1;
  private page = 0;
  /** How far each column of this page is filled. */
  private y = Array<number>(PAGE.columns).fill(0);
  /** Where the text goes on. */
  private col = 0;
  /** A drawing of this section stands further on, because it had no room here. */
  private ahead: number | null = null;
  /** How far the lines between the columns go. */
  private rules = Array<number>(PAGE.columns).fill(0);
  private pending: Item[] = [];
  /** A title that was taken along to a new page. */
  private taken: Drawing | null = null;
  private lastKind: Mark["kind"] | null = null;
  private plans = new Map<string, { nodes: Map<string, Box>; edges: Map<string, { lines: Point[][]; label: Box | null }>; art: Map<string, string | null> }>();
  private placed = new Map<string, Placed>();
  readonly closed = new Set<string>();
  private extra = new Map<string, { x: number[]; rowY: number; widths: number[]; left: number }>();
  private labels: { panel: number; box: Box }[] = [];
  private get top() { return this.page * (PAGE.h + PAGE.gap); }

  constructor(private measure: Measure) {}

  get panels() {
    return this.panel + 1;
  }

  get pages() { return this.page + 1; }

  boxOf(id: string): (Box & { panel: number }) | null {
    const p = this.at(id);
    return p ? { ...(p.seen ?? p.box), panel: p.panel } : null;
  }

  /** Something on the board. A thing in a diagram that could not be found stands for the whole diagram. */
  private at(id: string) { return this.placed.get(id) ?? this.placed.get(id.replace(/\..*$/, "")); }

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
    this.pending = [];
    this.taken = null;
    const out = this.draw(mark);
    if (!out) return null;
    const title = this.taken as Drawing | null;
    const page = out.page ?? this.page;
    const lines = out.items.flatMap((i): Box[] => {
      if (i.t !== "text" || i.quiet) return [];
      const w = this.measure.text(i.text, i.size, i.bold);
      return [{ x: i.anchor === "start" ? i.x : i.anchor === "middle" ? i.x - w / 2 : i.x - w, y: i.y - i.size * 0.82, w, h: i.size * 1.08 }];
    });
    this.placed.set(mark.id, { mark, box: out.box, panel: out.panel, page, lines });
    this.lastKind = mark.kind;
    return { id: mark.id, panel: out.panel, page, art: !TEXT.has(mark.kind), box: out.box, items: [...this.pending, ...out.items], ...(title && { title }) };
  }

  /** Puts a picture into its place, with a caption by hand and its maker. */
  /**
   * `close`: the text may come up to a picture that is lower than the place that was kept for it.
   * Whether it did is in `closed`, so that the lesson looks the same when it is opened again.
   */
  picture(id: string, p: Picture, close = false): Drawing | null {
    const kept = this.placed.get(id);
    if ((kept?.mark.kind !== "picture" && kept?.mark.kind !== "sketch") || !(p.w > 0 && p.h > 0)) return null;
    const { box, mark } = kept, words = mark.kind === "sketch" ? mark.text ?? "" : mark.text;
    const caption = this.fit(words, box.w, 34, [SIZE.label, SIZE.small, 17]);
    const below = (words ? 34 : 4) + (p.credit ? 20 : 0);
    const k = Math.min(box.w / p.w, (box.h - below) / p.h, 2.4);
    const [w, h] = [p.w * k, p.h * k];
    const at = { x: box.x + (box.w - w) / 2, y: box.y, w, h };
    const b = at.y + h + 4;
    kept.seen = at;
    const items: Item[] = [
      { t: "image", box: at, src: p.src, text: words || (mark.kind === "sketch" ? mark.brief : "") },
      ...this.lines(words ? caption.lines : [], at.x + w / 2, b + 6, caption.size, "ink", "middle"),
    ];
    if (p.credit) items.push({ t: "text", x: at.x + w / 2, y: b + (words ? 34 : 0) + 13, size: 13, text: this.fit(p.credit, box.w, 20, [14]).lines[0]!, pen: "ink", anchor: "middle", quiet: true });
    const end = box.y + h + 4 + below, spare = box.y + box.h - end;
    const c = Math.round((box.x - columnX(0)) / (columnX(1) - columnX(0)));
    if (close && spare > 24 && kept.page === this.page && this.y[c] === box.y - this.top + box.h + AIR) {
      this.y[c] = end - this.top + AIR;
      box.h -= spare;
      this.closed.add(id);
    }
    return { id, panel: kept.panel, page: kept.page, art: true, box: { ...at, h: Math.min(h + 4 + below, box.y + box.h - at.y) }, items };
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
    return { id, panel: p.panel, page: p.page, art: true, box: p.box, items: sketchItems(sketch, p.box, (t, s) => this.measure.text(t, s)) };
  }

  // ---- space -------------------------------------------------------------

  private newPage() {
    this.page++;
    this.y.fill(0);
    this.rules.fill(0);
    this.col = 0;
    this.ahead = null;
  }

  /** Whether something fits into a column, or stands alone in it. */
  private fits(c: number, h: number) { return this.y[c] === 0 || this.y[c]! + h <= PAGE.h + (h < 50 ? SLACK : 1); }

  /** A place across some columns that lie equally far down. It may leave a little of them empty, but not much. */
  private level(span: number, h: number, from = this.col): { c: number; y: number } | null {
    for (let c = from; c + span <= PAGE.columns; c++) {
      const part = this.y.slice(c, c + span), y = Math.max(...part);
      if ((y === 0 || y + h <= PAGE.h + 1) && Math.min(...part) >= y - (span === 1 ? 0 : 70)) return { c, y };
    }
    return null;
  }

  private take(c: number, span: number, y: number, h: number, air: number): Box {
    // The lines between the columns grow with what stands beside them, and stop where something lies across.
    for (let b = c; b <= c + span; b++) {
      if (b < 1 || b >= PAGE.columns) continue;
      if (b > c && b < c + span) { this.rules[b] = y + h + air; continue; }
      const to = Math.min(Math.max(b === c ? this.y[b - 1]! - AIR : this.y[b]! - AIR, y + h), PAGE.h);
      const used = b === c ? this.y[b - 1]! > 0 : this.y[b]! > 0;
      if (!used || to <= this.rules[b]! + 8) continue;
      const x = columnX(b) - GUTTER / 2;
      this.pending.push({ t: "line", points: [[x, this.top + this.rules[b]!], [x, this.top + to]], pen: "ink", width: 1.2, quiet: true, rule: true });
      this.rules[b] = to;
    }
    for (let k = c; k < c + span; k++) this.y[k] = y + h + air;
    return { x: columnX(c), y: this.top + y, w: across(span), h };
  }

  /** Text goes on where it is, then at the top of the next column, then on the next page. */
  private flow(h: number, air = AIR): Box {
    while (!this.fits(this.col, h)) this.next();
    return this.take(this.col, 1, this.y[this.col]!, h, air);
  }

  private next() {
    if (this.col + 1 < PAGE.columns) this.col++;
    else this.newPage();
  }

  /** A drawing. When it has no room here it stands further on, and the text goes on filling its column. */
  private drawing(h: number, span = 1, air = AIR): Box {
    // Points stand close together, but what follows them does not belong to their list.
    if (this.lastKind === "bullet" && this.y[this.col]) this.y[this.col]! += 16;
    let at = this.level(span, h);
    if (!at) {
      const alone = this.lastKind === "panel" ? [...this.placed.values()].findLast((p) => p.mark.kind === "panel") : undefined;
      this.newPage();
      if (alone && alone.box.h + 24 + h <= PAGE.h) {
        this.panel--;
        this.taken = this.place(alone.mark);
        this.pending = [];
      }
      at = this.level(span, h) ?? { c: 0, y: 0 };
    }
    // The text goes on behind the drawing, unless much is left before it: the order in which one reads matters more than a full column.
    if (at.c > this.col) { if (this.y[this.col]! > PAGE.h - 300) this.col = at.c; else this.ahead = at.c; }
    return this.take(at.c, span, at.y, h, air);
  }

  /** The height that is left for a drawing in this column, or a whole one when that is too little. */
  private room(wanted: number, least: number) {
    const left = PAGE.h - this.y[this.col]!;
    return this.y[this.col] && left >= least && left < wanted ? left : wanted;
  }

  private lines(lines: string[], x: number, y: number, size: number, pen: Pen, anchor: "start" | "middle" | "end" = "start", bold = false, lead = LEAD): Item[] {
    return lines.map((text, i) => ({ t: "text", x, y: y + size * 0.86 + i * size * lead, size, text, pen, anchor, ...(bold ? { bold } : {}) }));
  }

  private row(cells: string[], widths: number[]) {
    const all = cells.map((c, i) => this.fit(c, (widths[i] ?? 80) - 16, 110, [SIZE.label, SIZE.small, 16]));
    return { cells: all, h: Math.max(...all.map((c) => c.lines.length * c.size * LEAD), 30) + 18 };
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

  private draw(mark: Mark): { panel: number; page?: number; box: Box; items: Item[] } | null {
    const done = (box: Box, items: Item[], panel = this.panel, page?: number) => ({ panel, box, items, ...(page !== undefined && { page }) });
    /** The space above depends on what stands there: points hang together, everything else has air around it. */
    const { lastKind: before } = this;

    switch (mark.kind) {
      case "panel": {
        this.panel++;
        if (this.ahead !== null) this.col = this.ahead;
        this.ahead = null;
        const first = !this.placed.size;
        while (this.y[this.col]! > 0 && this.y[this.col]! + START > PAGE.h) this.next();
        const f = this.fit(mark.text, COLUMN - 44, SIZE.title * LEAD * 2, [SIZE.title, 34, 30, 26, 23]);
        // A line separates a section from the one above it.
        const line = this.y[this.col]! > 0 && !first;
        const above = line ? 34 : 0;
        const text = f.lines.length * f.size * 1.22;
        const box = this.flow(above + text + 12, 14);
        const [x, y] = [box.x, box.y + above];
        const w = Math.max(...f.lines.map((l) => this.measure.text(l, f.size, true)));
        return done({ x, y, w: Math.min(COLUMN, w + 44), h: text + 8 }, [
          ...(line ? [{ t: "line", points: [[x, box.y + 4], [x + COLUMN, box.y + 4]], pen: "ink", width: 2, quiet: true, rule: true } as Item] : []),
          { t: "text", x: x + 14, y: y + f.size * 0.86, size: f.size * 0.86, text: String(this.panel + 1), pen: "turmeric", anchor: "middle", bold: true },
          ...f.lines.map((t, i): Item => ({ t: "text", x: x + 44, y: y + f.size * 0.86 + i * f.size * 1.22, size: f.size, text: t, pen: "ink", anchor: "start", bold: true })),
        ]);
      }
      case "heading": {
        const lines = this.wrap(mark.text, SIZE.heading, COLUMN, true);
        const box = this.flow(lines.length * SIZE.heading * LEAD, 8);
        return done(box, this.lines(lines, box.x, box.y, SIZE.heading, mark.pen === "ink" ? "peacock" : mark.pen, "start", true));
      }
      case "note": {
        // Something to remember: set apart by a bar in its colour.
        const lines = this.wrap(mark.text, SIZE.text, COLUMN - 26);
        const h = lines.length * SIZE.text * LEAD;
        const box = this.flow(h + 4, 24);
        const pen = mark.pen === "ink" ? "turmeric" : mark.pen;
        return done(box, [
          { t: "line", points: [[box.x + 4, box.y], [box.x + 4, box.y + h + 2]], pen, width: 4, clean: true },
          ...this.lines(lines, box.x + 26, box.y, SIZE.text, "ink"),
        ]);
      }
      case "bullet": {
        const lines = this.wrap(mark.text, SIZE.text - 1, COLUMN - 28);
        const size = SIZE.text - 1;
        const box = this.flow(lines.length * size * LEAD, 9);
        const y = box.y + size * 0.6;
        return done(box, [
          { t: "area", points: Array.from({ length: 9 }, (_, i) => [box.x + 8 + 4.5 * Math.cos(i * 0.7), y + 4.5 * Math.sin(i * 0.7)] as Point), pen: mark.pen === "ink" ? "turmeric" : mark.pen, full: true },
          ...this.lines(lines, box.x + 28, box.y, size, "ink"),
        ]);
      }
      case "term": {
        const head = this.wrap(mark.text, SIZE.text, COLUMN, true), body = this.wrap(mark.means, SIZE.body, COLUMN);
        const top = head.length * SIZE.text * 1.24;
        const box = this.flow(top + body.length * SIZE.body * LEAD, 18);
        return done(box, [...this.lines(head, box.x, box.y, SIZE.text, mark.pen, "start", true, 1.24), ...this.lines(body, box.x, box.y + top, SIZE.body, "ink")]);
      }
      case "fact": {
        const size = [54, 46, 38, 32].find((s) => this.measure.text(mark.text, s, true) <= COLUMN * 0.46) ?? 28;
        const w = this.measure.text(mark.text, size, true) + 20;
        const words = this.wrap(mark.means, SIZE.body, COLUMN - w);
        const h = Math.max(size * 1.06, words.length * SIZE.body * LEAD);
        const box = this.flow(h, 20);
        return done(box, [
          { t: "text", x: box.x, y: box.y + h / 2 + size * 0.33, size, text: mark.text, pen: mark.pen, anchor: "start", bold: true },
          ...this.lines(words, box.x + w, box.y + (h - words.length * SIZE.body * LEAD) / 2, SIZE.body, "ink"),
        ]);
      }
      case "quote": {
        const lines = this.wrap(`“${mark.text}”`, SIZE.body, COLUMN - 30);
        const words = lines.length * SIZE.body * LEAD;
        const box = this.flow(words + 34, 20);
        return done(box, [
          { t: "line", points: [[box.x + 5, box.y + 4], [box.x + 5, box.y + words + 24]], pen: "turmeric", width: 5 },
          ...this.lines(lines, box.x + 30, box.y, SIZE.body, "ink"),
          { t: "text", x: box.x + 30, y: box.y + words + 20, size: 17, text: this.fit(cited(mark.page, mark.source), COLUMN - 40, 24, [17, 15]).lines[0]!, pen: "ink", anchor: "start", quiet: true },
        ]);
      }
      case "chart": {
        const [box, items] = this.chart(mark);
        return done(box, items);
      }
      case "math": {
        const m = this.measure.math(mark.tex);
        const wide = m.w > COLUMN * 1.4;
        const scale = Math.min(1.12, across(wide ? 2 : 1) / m.w);
        const h = m.h * scale + 10;
        const box = wide ? this.drawing(h, 2, 18) : this.flow(h, 16);
        return done({ ...box, w: m.w * scale }, [{ t: "math", box: { ...box, w: m.w * scale }, tex: mark.tex, pen: mark.pen, scale }]);
      }
      case "code": {
        const all = mark.text.split("\n").slice(0, 26);
        const longest = Math.max(...all.map((l) => l.length), 1) * 0.6;
        const span = (COLUMN - 48) / longest < 13.5 ? 2 : 1;
        const size = Math.min(19, (across(span) - 48) / longest);
        const box = this.drawing(all.length * size * 1.5 + 36, span);
        return done(box, [{ t: "code", box, text: all.join("\n"), size }]);
      }
      case "write": {
        const size = SIZE.body;
        const head = mark.title ? this.wrap(mark.title, SIZE.heading, COLUMN, true) : [];
        const body = mark.text.split("\n").map((l) => { const point = l.startsWith("- "); return { point, lines: this.wrap(point ? l.slice(2) : l, size, COLUMN - (point ? 28 : 0)) }; });
        const top = head.length * SIZE.heading * LEAD;
        const h = top + body.reduce((a, b) => a + b.lines.length * size * 1.42 + 9, 0);
        const box = this.flow(h, 18);
        let y = box.y + top;
        return done(box, [...this.lines(head, box.x, box.y, SIZE.heading, "peacock", "start", true), ...body.flatMap(({ point, lines }): Item[] => {
          const at = y;
          y += lines.length * size * 1.42 + 9;
          return [...(point ? [{ t: "line" as const, points: [[box.x + 2, at + size * 0.6], [box.x + 14, at + size * 0.6]] as Point[], pen: "turmeric" as const, width: 3 }] : []), ...this.lines(lines, box.x + (point ? 28 : 0), at, size, "ink", "start", false, 1.42)];
        })]);
      }
      case "divider": {
        const box = this.flow(4, 22);
        return done(box, [{ t: "line", points: [[box.x, box.y], [box.x + box.w, box.y]], pen: "ink", width: 1.4, quiet: true }]);
      }
      case "mermaid": {
        const d = mark.drawn;
        if (!d) return null;
        const title = mark.text ? 38 : 0;
        // As large as it can be read, in as few columns as it needs.
        const scale = (span: number) => Math.min(1.25, across(span) / d.w, (PAGE.h - title) / d.h);
        const least = [1, 2, 3].find((n) => scale(n) >= 0.95) ?? 3;
        const good = [1, 2, 3].filter((n) => scale(n) >= 0.78);
        const spans = [least, ...good.filter((n) => n !== least)];
        const span = spans.find((n) => this.level(n, title + d.h * scale(n))) ?? least;
        const k = scale(span);
        const box = this.drawing(title + d.h * k, span);
        const at = { x: box.x + (box.w - d.w * k) / 2, y: box.y + title, w: d.w * k, h: d.h * k };
        for (const [id, b] of Object.entries(d.parts))
          this.placed.set(`${mark.id}.${id}`, { mark: { kind: "show", id: `${mark.id}.${id}`, diagram: mark.id, part: id, text: mark.parts.find((p) => p.id === id)?.text ?? id }, box: { x: at.x + b.x * k, y: at.y + b.y * k, w: b.w * k, h: b.h * k }, panel: this.panel, page: this.page, lines: [] });
        return done(box, [...(title ? this.lines([this.fit(mark.text, box.w, 34, [SIZE.label, SIZE.small, 16]).lines[0]!], box.x, box.y, SIZE.label, "peacock", "start", true) : []), { t: "chart", box: at, drawn: d, links: mark.links }]);
      }
      case "show": {
        const p = this.placed.get(mark.id);
        return p ? done(p.box, [{ t: "part", of: mark.diagram, part: mark.part, box: p.box }], p.panel, p.page) : null;
      }
      case "table": {
        const n = mark.head.length;
        const span = n > 3 || (mark.rows ?? []).some((r) => r.join("").length > 74) ? 2 : 1;
        const w = across(span);
        const widths = mark.head.map((_, i) => (i ? (w * 0.94) / n : w - ((w * 0.94) / n) * (n - 1)));
        const x0 = widths.map((_, i) => widths.slice(0, i).reduce((a, b) => a + b, 0));
        const rows = (mark.rows ?? []).reduce((a, r) => a + this.row(r, widths).h, 0);
        const box = this.drawing(44 + rows, span);
        this.extra.set(mark.id, { x: x0.map((x) => x + box.x), rowY: box.y + 44, widths, left: rows });
        return done({ ...box, h: 44 }, [
          ...mark.head.flatMap((h, i) => {
            const f = this.fit(h, widths[i]! - 16, 36, [SIZE.label, SIZE.small, 16]);
            return this.lines(f.lines, box.x + x0[i]!, box.y, f.size, "peacock", "start", true);
          }),
          { t: "line", points: [[box.x, box.y + 38], [box.x + box.w, box.y + 38]], pen: "peacock", width: 2.4, clean: true },
        ]);
      }
      case "row": {
        const table = this.extra.get(mark.table);
        const parent = this.placed.get(mark.table);
        if (!table || !parent) return null;
        const { cells, h } = this.row(mark.cells, table.widths);
        const kept = table.left >= h - 0.5;
        // One that nobody knew of stands wherever the text is now.
        const free = kept ? null : this.drawing(h, Math.round((parent.box.w + GUTTER) / (COLUMN + GUTTER)), 0);
        const y = free?.y ?? table.rowY;
        const dx = (free?.x ?? parent.box.x) - parent.box.x;
        if (kept) { table.rowY += h; table.left -= h; }
        const box = { x: parent.box.x + dx, y, w: parent.box.w, h };
        return done(box, [
          ...cells.flatMap((c, i) => this.lines(c.lines, table.x[i]! + dx, y + 8, c.size, "ink")),
          { t: "line", points: [[box.x, y + h], [box.x + box.w, y + h]], pen: "ink", width: 1.1, quiet: true },
        ], kept ? parent.panel : this.panel, kept ? parent.page : this.page);
      }
      case "diagram": {
        const title = mark.text ? 38 : 0;
        const plan = this.arrange(mark.id, mark.nodes ?? [], mark.edges ?? []);
        const box = this.drawing(title + plan.h, plan.w > across(2) ? 3 : plan.w > COLUMN + 1 ? 2 : 1);
        this.settle(mark.id, plan, box, title);
        return done(box, title ? this.lines([mark.text], box.x, box.y, SIZE.label, "peacock", "start", true) : []);
      }
      case "node": {
        const d = this.placed.get(mark.diagram);
        if (d?.mark.kind !== "diagram") return null;
        let plan = this.plans.get(mark.diagram)!;
        let { panel, page } = d;
        if (!plan.nodes.has(mark.id)) {
          // It was added later. What is there does not move, so it stands below.
          const late = this.arrange(mark.id, [mark], []);
          const box = this.drawing(late.h);
          this.settle(mark.id, late, box, 0);
          plan = this.plans.get(mark.id)!;
          [panel, page] = [this.panel, this.page];
        }
        return done(plan.nodes.get(mark.id)!, this.card(mark, plan.nodes.get(mark.id)!, plan.art.get(mark.id) ?? null), panel, page);
      }
      case "edge":
      case "arrow": {
        const a = this.placed.get(mark.from);
        const b = this.placed.get(mark.to);
        if (!a || !b || overlaps(a.box, b.box) || a.page !== b.page) return null;
        // Between things that stand far from each other an arrow crosses everything else. One of a mermaid diagram is drawn in it.
        const words = (p: Placed) => TEXT.has(p.mark.kind);
        if (mark.kind === "arrow" && (words(a) || words(b) || (a.mark.kind === "show" && b.mark.kind === "show" && a.mark.diagram === b.mark.diagram) || Math.hypot(mid(a.box)[0] - mid(b.box)[0], mid(a.box)[1] - mid(b.box)[1]) > COLUMN * 1.3)) return null;
        const plan = mark.kind === "edge" && this.plans.get(mark.diagram)?.edges.get(mark.id);
        if (plan) return done(...this.link(mark, plan), a.panel, a.page);
        const blocks = [...this.placed.values()].filter((p) => p.panel === a.panel && p.mark.kind === "node" && p !== a && p !== b).map((p) => p.box);
        const back = [...this.placed.values()].some((p) => p.mark.kind === "edge" && p.mark.from === mark.to && p.mark.to === mark.from);
        const straight = [border(a.box, mid(b.box), 8), border(b.box, mid(a.box), 10)] as const;
        // A line through a picture or a text explains nothing.
        if ([...this.placed.values()].some((p) => p !== a && p !== b && ["picture", "sketch", "write", "plot", "table", "math", "mermaid", "chart", "code", "bullet", "term", "fact", "note", "quote", "panel"].includes(p.mark.kind) && crosses(straight[0], straight[1], p.box))) return null;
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
        return done(around(boxes), items, a.panel, a.page);
      }
      case "cycle": {
        const box = this.drawing(400);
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
          return [cx + (COLUMN / 2 - w / 2) * Math.cos(angle), cy + (200 - h / 2) * Math.sin(angle)];
        };
        const [w, h] = n > 4 ? [132, 72] : [146, 90];
        const art = doodleOf(mark);
        const size = art ? h * 0.6 : 0;
        const f = this.fit(mark.text, w - 14, art ? h - size : h - 26, art ? [21, 18, 16, 14] : [23, 20, 18, 16]);
        const cell = (i: number): Box => ({ x: at(i)[0] - w / 2, y: at(i)[1] - h / 2, w, h });
        const box = cell(mark.index);
        const items: Item[] = [
          art ? { t: "doodle", name: art, box: { x: box.x + (w - size) / 2, y: box.y, w: size, h: size }, pen: mark.pen } : { t: "shape", shape: "round", clean: true, box: { ...box, y: box.y + 8, h: h - 16 }, pen: mark.pen },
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
        return done(box, items, c.panel, c.page);
      }
      case "timeline": {
        const box = this.drawing(236, mark.events > 4 ? 3 : 2);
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
        ], t.panel, t.page);
      }
      case "plot":
        return this.plot(mark);
      case "sketch":
      case "picture": {
        // Rather a little smaller than away from what it belongs to.
        return done(this.drawing(this.room(mark.kind === "sketch" ? 330 : 372, 250)), []);
      }
      case "circle":
      case "box":
      case "underline":
      case "highlight":
      case "strike":
      case "point": {
        const target = this.at(mark.target);
        if (!target) return null;
        const [box, items] = this.annotate(mark.kind, target, mark.pen);
        return done(box, items, target.panel, target.page);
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
    const w = Math.min(widest, beside === 1 ? 330 : (COLUMN - 34 * (beside - 1)) / beside);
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
    return { ...flow(sized, words, COLUMN), art };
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
    const items: Item[] = [{ t: "shape", shape: "round", clean: true, box, pen: n.pen }];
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
    const items: Item[] = plan.lines.map((points) => ({ t: "line", points, pen: e.pen, width: 2, clean: true, ...(points.length > 2 ? { curved: true } : {}), ...(e.dashed ? { dashed: true } : {}) }));
    items.push(head(plan.lines.at(-1)!, e.pen, 2));
    if (plan.label && e.text) items.push(...this.lines(this.wrap(e.text, SIZE.small, 150), plan.label.x + plan.label.w / 2, plan.label.y, SIZE.small, e.pen, "middle"));
    return [around([...plan.lines.flat().map(([x, y]) => ({ x, y, w: 1, h: 1 })), ...(plan.label ? [plan.label] : [])]), items];
  }

  /** How something is marked depends on what it is: a line under words, a box around a formula or a thing in a diagram, corners around a picture. */
  private annotate(kind: "circle" | "box" | "underline" | "highlight" | "strike" | "point", p: Placed, pen: Pen): [Box, Item[]] {
    const b = p.seen ?? p.box, of = p.mark.kind;
    const grow = (n: number): Box => ({ x: b.x - n, y: b.y - n, w: b.w + 2 * n, h: b.h + 2 * n });
    if (kind === "strike") return [b, [{ t: "line", points: [[b.x - 6, b.y + b.h * 0.62], [b.x + b.w + 6, b.y + b.h * 0.4]], pen, width: 3 }]];
    const written = ["panel", "heading", "note", "bullet", "term", "fact", "write", "quote"].includes(of) && p.lines.length;
    if (written) {
      // A long passage gets a line beside it, not under each of its lines.
      const lines = of === "panel" ? p.lines.slice(1) : p.lines;
      if (lines.length > 3) return [{ x: b.x - 14, y: b.y, w: 6, h: b.h }, [{ t: "line", points: [[b.x - 12, b.y + 4], [b.x - 14, b.y + b.h / 2], [b.x - 12, b.y + b.h - 6]], pen, width: 3.4, curved: true }]];
      if (kind === "highlight") return [b, lines.map((l) => ({ t: "marker", from: [l.x - 4, l.y + l.h / 2], to: [l.x + l.w + 4, l.y + l.h / 2], pen }))];
      const y = (l: Box) => l.y + l.h;
      return [{ ...b, h: b.h + 8 }, lines.map((l) => ({ t: "line", points: [[l.x, y(l) + 2], [l.x + l.w / 2, y(l) + 4.5], [l.x + l.w, y(l) + 1]], pen, width: 2.8, curved: true }))];
    }
    if (kind === "point") {
      const y = b.y + b.h, points: Point[] = [[b.x - 44, y + 30], [b.x - 26, y + 18], [b.x - 6, y - 4]];
      return [{ x: b.x - 44, y: b.y, w: b.w + 44, h: b.h + 30 }, [{ t: "line", points, pen, width: 2.8, curved: true }, head(points, pen, 2.8)]];
    }
    if (of === "row") return [b, [{ t: "marker", from: [b.x, b.y + b.h / 2], to: [b.x + b.w, b.y + b.h / 2], pen }]];
    if (["picture", "sketch", "plot", "diagram", "mermaid", "chart", "code", "table", "cycle", "timeline"].includes(of)) return [grow(8), [{ t: "frame", box: grow(8), pen, corners: true }]];
    const box = grow(of === "math" ? 7 : 6);
    return [box, [{ t: "frame", box, pen }]];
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
          if (box.x < 0 || box.x + w > PAGE.w) continue;
          if (taken.some((b) => overlaps(b, box, 2))) continue;
          if (points.slice(1).some((e, i) => crosses(points[i]!, e, box))) continue;
          this.labels.push({ panel, box });
          return { box, lines, size };
        }
      }
    return null;
  }

  /** Something in a chart that can be pointed at. */
  private part(mark: Extract<Mark, { kind: "chart" }>, label: string, box: Box) {
    const id = `${mark.id}.${slug(label)}`;
    this.placed.set(id, { mark: { kind: "show", id, diagram: mark.id, part: slug(label), text: label }, box, panel: this.panel, page: this.page, lines: [] });
  }

  /** Numbers as bars, as a line, or as parts of a whole. Every number stands beside what it belongs to, so there are no scales to read. */
  private chart(mark: Extract<Mark, { kind: "chart" }>): [Box, Item[]] {
    const { data } = mark;
    const title = mark.text ? this.wrap(mark.text, SIZE.label, COLUMN, true) : [];
    const names = mark.more?.length ? [mark.name ?? "", ...mark.more.map((m) => m.name)] : [];
    const under = mark.note ? 24 : 0;
    const head = title.length ? title.length * SIZE.label * LEAD + 12 : 0;
    // The names of several rows of numbers stand above them, each with its colour.
    const key: { x: number; y: number; text: string; pen: Pen }[] = [];
    let [kx, ky] = [0, 0];
    names.forEach((n, i) => {
      const text = this.fit(n, COLUMN - 30, 26, [18, 16]).lines[0]!, w = this.measure.text(text, 18) + 46;
      if (kx && kx + w > COLUMN) [kx, ky] = [0, ky + 26];
      key.push({ x: kx, y: ky, text, pen: ROWS[i]! });
      kx += w;
    });
    const top = head + under + (names.length ? ky + 36 : 0);
    const said = (v: number) => (/^[₹$€£]$/.test(mark.unit) ? `${mark.unit}${grouped(v)}` : `${grouped(v)}${mark.unit ? (/^[%°]/.test(mark.unit) ? "" : " ") + mark.unit : ""}`);
    const above = (box: Box): Item[] => [
      ...this.lines(title, box.x, box.y, SIZE.label, "ink", "start", true),
      ...(mark.note ? [{ t: "text" as const, x: box.x, y: box.y + head + 9, size: 17, text: mark.note, pen: "ink" as const, anchor: "start" as const, quiet: true }] : []),
      ...key.flatMap((k): Item[] => [{ t: "area", points: rect(box.x + k.x, box.y + head + under + k.y + 3, 15, 15), pen: k.pen, full: true, clean: true }, { t: "text", x: box.x + k.x + 23, y: box.y + head + under + k.y + 17, size: 18, text: k.text, pen: "ink", anchor: "start" }]),
    ];
    const rect = (x: number, y: number, w: number, h: number): Point[] => {
      const r = Math.min(5, w / 2);
      return [[x, y], [x + w - r, y], [x + w - r * 0.3, y + r * 0.3], [x + w, y + r], [x + w, y + h - r], [x + w - r * 0.3, y + h - r * 0.3], [x + w - r, y + h], [x, y + h]];
    };

    if (mark.form === "dots") return this.dots(mark, top, above, said);
    if (mark.form === "line" && mark.more?.length) return this.manyLines(mark, top, above, said);

    if (mark.form === "share") {
      const all = data.reduce((a, d) => a + d.value, 0) || 1;
      const rows = data.map((d) => this.fit(d.label, COLUMN - 330, 60, [SIZE.label, SIZE.small, 16]));
      const high = rows.map((r) => r.lines.length * r.size * LEAD + 14);
      const list = high.reduce((a, b) => a + b, 0), h = Math.max(216, list);
      const box = this.drawing(top + h);
      const [cx, cy, R, r] = [box.x + 106, box.y + top + h / 2, 104, 62];
      let turn = -Math.PI / 2, y = box.y + top + (h - list) / 2;
      const items = above(box);
      data.forEach((d, i) => {
        const to = turn + (d.value / all) * Math.PI * 2;
        const gap = data.length > 1 ? 1.4 : 0;
        const n = Math.max(2, Math.ceil((to - turn) / 0.05));
        const arc = (radius: number, back = false): Point[] => Array.from({ length: n + 1 }, (_, k) => { const a = turn + gap / radius + ((to - turn - (2 * gap) / radius) * (back ? n - k : k)) / n; return [cx + radius * Math.cos(a), cy + radius * Math.sin(a)]; });
        const pen = SHARES[i % SHARES.length]!;
        items.push({ t: "area", points: [...arc(R), ...arc(r, true)], pen, full: true, clean: true });
        const f = rows[i]!, x = box.x + 240;
        items.push({ t: "area", points: rect(x, y + f.size * 0.3, 15, 15), pen, full: true, clean: true }, ...this.lines(f.lines, x + 27, y, f.size, "ink"),
          { t: "text", x: box.x + COLUMN, y: y + f.size * 0.86, size: f.size, text: said(d.value), pen: "ink", anchor: "end", bold: true });
        this.part(mark, d.label, { x: x - 4, y: y - 2, w: COLUMN - 232, h: high[i]! - 8 });
        y += high[i]!;
        turn = to;
      });
      return [box, items];
    }

    if (mark.form === "line") {
      const h = 236, box = this.drawing(top + h + 34);
      const values = data.map((d) => d.value), most = Math.max(...values), least = Math.min(...values);
      const lo = least >= 0 && least < most * 0.6 ? 0 : least - (most - least) * 0.25, range = most - lo || 1;
      const [x0, y0, w] = [box.x + 30, box.y + top + 30, COLUMN - 72];
      const at = data.map((d, i): Point => [x0 + (w * i) / (data.length - 1), y0 + (1 - (d.value - lo) / range) * (h - 44)]);
      const base = y0 + h - 40;
      const items: Item[] = [...above(box), { t: "line", points: [[box.x, base], [box.x + COLUMN, base]], pen: "ink", width: 1.4, quiet: true }];
      items.push({ t: "area", points: [...at, [at.at(-1)![0], base], [at[0]![0], base]], pen: "peacock", clean: true, grows: true }, { t: "line", points: at.length < 6 ? at.flatMap((p, i) => (i ? [0.25, 0.5, 0.75, 1].map((k): Point => [at[i - 1]![0] + (p[0] - at[i - 1]![0]) * k, at[i - 1]![1] + (p[1] - at[i - 1]![1]) * k]) : [p])) : at, pen: "peacock", width: 2.6, clean: true });
      // The ends and the turning points are named, the others can be seen.
      const named = new Set([0, data.length - 1, values.indexOf(most), values.indexOf(least)]);
      const every = Math.max(1, Math.ceil((data.length * Math.max(...data.map((d) => this.measure.text(d.label, 17) + 14))) / COLUMN));
      data.forEach((d, i) => {
        const [x, y] = at[i]!;
        this.part(mark, d.label, { x: x - 9, y: y - 9, w: 18, h: 18 });
        items.push({ t: "area", points: Array.from({ length: 16 }, (_, k) => [x + 5 * Math.cos((k * Math.PI) / 8), y + 5 * Math.sin((k * Math.PI) / 8)] as Point), pen: "peacock", full: true, clean: true });
        const near = [...named].some((k) => k !== i && k < i && Math.abs(k - i) * (w / (data.length - 1)) < 70);
        // The line may come down across the number, so that stands above it.
        const wide = this.measure.text(said(d.value), 18, true), [from, to] = i ? (i === data.length - 1 ? [x - wide, x] : [x - wide / 2, x + wide / 2]) : [x, x + wide];
        const high = [from, to].map((p) => { const k = Math.min(data.length - 2, Math.max(0, Math.floor(((p - x0) / w) * (data.length - 1)))); return at[k]![1] + (at[k + 1]![1] - at[k]![1]) * Math.min(1, Math.max(0, ((p - x0) / w) * (data.length - 1) - k)); });
        if (named.has(i) && !near) items.push({ t: "text", x, y: Math.min(y, ...high) - 14, size: 18, text: said(d.value), pen: "ink", anchor: i ? (i === data.length - 1 ? "end" : "middle") : "start", bold: true });
        if (i % every === 0) items.push({ t: "text", x, y: base + 24, size: 17, text: d.label, pen: "ink", anchor: "middle", quiet: true });
      });
      return [box, items];
    }

    if (mark.more?.length) {
      const all = [data.map((d) => d.value as number | null), ...mark.more.map((m) => m.values)];
      const most = Math.max(...all.flat().map((v) => Math.abs(v ?? 0))) || 1;
      const left = Math.min(COLUMN * 0.36, Math.max(...data.map((d) => this.measure.text(d.label, SIZE.small))) + 14);
      const right = Math.max(...all.flat().map((v) => this.measure.text(v === null ? "" : said(v), 17, true))) + 12;
      const high = all.length * 20 + 16;
      const box = this.drawing(top + data.length * high);
      const items = above(box), x = box.x + left;
      data.forEach((d, i) => {
        const y = box.y + top + i * high, f = this.fit(d.label, left - 12, high - 8, [SIZE.small, 16, 14]);
        items.push(...this.lines(f.lines, x - 12, y + (high - 8 - f.lines.length * f.size * 1.24) / 2, f.size, "ink", "end", false, 1.24));
        this.part(mark, d.label, { x: box.x, y, w: COLUMN, h: high - 8 });
        all.forEach((values, k) => {
          const v = values[i];
          if (v === null || v === undefined) return;
          const w = Math.max(3, (Math.abs(v) / most) * (COLUMN - left - right)), at = y + 4 + k * 20;
          items.push({ t: "area", points: rect(x, at, w, 15), pen: ROWS[k]!, full: true, clean: true, grows: true }, { t: "text", x: x + w + 8, y: at + 13, size: 17, text: said(v), pen: "ink", anchor: "start", bold: true });
        });
      });
      items.push({ t: "line", points: [[x, box.y + top], [x, box.y + top + data.length * high - 6]], pen: "ink", width: 1.4, quiet: true });
      return [box, items];
    }

    const most = Math.max(...data.map((d) => Math.abs(d.value))) || 1;
    const left = Math.min(COLUMN * 0.42, Math.max(...data.map((d) => this.measure.text(d.label, SIZE.small + 1))) + 16);
    const right = Math.max(...data.map((d) => this.measure.text(said(d.value), SIZE.small + 1, true))) + 14;
    const rows = data.map((d) => this.fit(d.label, left - 14, 56, [SIZE.small + 1, SIZE.small, 16]));
    const high = rows.map((r) => Math.max(40, r.lines.length * r.size * 1.24 + 14));
    const box = this.drawing(top + high.reduce((a, b) => a + b, 0));
    const items = above(box);
    const x = box.x + left;
    let y = box.y + top;
    const best = data.findIndex((d) => Math.abs(d.value) === most);
    data.forEach((d, i) => {
      const f = rows[i]!, w = Math.max(3, (Math.abs(d.value) / most) * (COLUMN - left - right)), m = y + high[i]! / 2;
      this.part(mark, d.label, { x: box.x, y: y + 4, w: left + w + 12 + this.measure.text(said(d.value), SIZE.small + 1, true), h: high[i]! - 8 });
      items.push(...this.lines(f.lines, box.x + left - 14, m - (f.lines.length * f.size * 1.24) / 2, f.size, "ink", "end", false, 1.24),
        { t: "area", points: rect(x, m - 10, w, 20), pen: i === best ? "turmeric" : "peacock", full: true, clean: true, grows: true },
        { t: "text", x: x + w + 10, y: m + 7, size: SIZE.small + 1, text: said(d.value), pen: "ink", anchor: "start", bold: true });
      y += high[i]!;
    });
    items.push({ t: "line", points: [[x, box.y + top], [x, y]], pen: "ink", width: 1.4, quiet: true });
    return [box, items];
  }

  /** Several developments in one picture. Each ends with its number. */
  private manyLines(mark: Extract<Mark, { kind: "chart" }>, top: number, above: (b: Box) => Item[], said: (v: number) => string): [Box, Item[]] {
    const all = [mark.data.map((d) => d.value as number | null), ...mark.more!.map((m) => m.values)];
    const there = all.flat().filter((v): v is number => v !== null), n = mark.data.length;
    const most = Math.max(...there), least = Math.min(...there), lo = least >= 0 && least < most * 0.6 ? 0 : least - (most - least) * 0.15, range = most - lo || 1;
    const right = Math.max(...there.map((v) => this.measure.text(said(v), 17, true))) + 16;
    const h = 250, box = this.drawing(top + h + 34), [x0, w, y0, base] = [box.x + 14, COLUMN - 14 - right, box.y + top + 10, box.y + top + h];
    const at = (v: number, i: number): Point => [x0 + (w * i) / Math.max(1, n - 1), y0 + (1 - (v - lo) / range) * (base - y0 - 8)];
    const items: Item[] = [...above(box), { t: "line", points: [[box.x, base], [box.x + COLUMN, base]], pen: "ink", width: 1.4, quiet: true }];
    const ends: { y: number; x: number; text: string }[] = [];
    all.forEach((values, k) => {
      let run: Point[] = [];
      const flush = () => { if (run.length > 1) items.push({ t: "line", points: run, pen: ROWS[k]!, width: 2.8, clean: true }); run = []; };
      values.forEach((v, i) => {
        if (v === null) return flush();
        const p = at(v, i);
        run.push(p);
        if (n <= 16) items.push({ t: "area", points: Array.from({ length: 14 }, (_, a) => [p[0] + 4.5 * Math.cos((a * Math.PI) / 7), p[1] + 4.5 * Math.sin((a * Math.PI) / 7)] as Point), pen: ROWS[k]!, full: true, clean: true });
      });
      flush();
      const last = values.findLastIndex((v) => v !== null);
      if (last >= 0) { const p = at(values[last]!, last); ends.push({ x: p[0] + 11, y: p[1] + 6, text: said(values[last]!) }); }
    });
    // Two that end close together move apart.
    ends.sort((a, b) => a.y - b.y).forEach((e, i) => { const before = ends[i - 1]; if (before && e.y - before.y < 20 && Math.abs(e.x - before.x) < right) e.y = before.y + 20; });
    for (const e of ends) items.push({ t: "text", x: e.x, y: e.y, size: 17, text: e.text, pen: "ink", anchor: "start", bold: true });
    const every = Math.max(1, Math.ceil((n * Math.max(...mark.data.map((d) => this.measure.text(d.label, 17) + 14))) / w));
    mark.data.forEach((d, i) => { if (i % every === 0) items.push({ t: "text", x: at(lo, i)[0], y: base + 24, size: 17, text: d.label, pen: "ink", anchor: i ? "middle" : "start", quiet: true }); });
    return [box, items];
  }

  /** One dot for each row: whether two things go together. */
  private dots(mark: Extract<Mark, { kind: "chart" }>, top: number, above: (b: Box) => Item[], said: (v: number) => string): [Box, Item[]] {
    const points = mark.data.flatMap((d) => (d.x === undefined ? [] : [[d.x, d.value] as Point]));
    const span = (v: number[]): [number, number] => { const [a, b] = [Math.min(...v), Math.max(...v)], air = (b - a || Math.abs(b) || 1) * 0.06; return [a >= 0 && a < b * 0.35 ? 0 : a - air, b + air]; };
    const [xa, xb] = span(points.map((p) => p[0])), [ya, yb] = span(points.map((p) => p[1]));
    const ticks = (a: number, b: number) => { const step = niceStep((b - a) * 1.6); return Array.from({ length: 12 }, (_, i) => Math.ceil(a / step - 1e-9) * step + i * step).filter((v) => v <= b); };
    const left = Math.max(...ticks(ya, yb).map((v) => this.measure.text(said(v), 16))) + 14;
    const h = 290, box = this.drawing(top + 26 + h + 56), [x0, y0, w] = [box.x + left, box.y + top + 26, COLUMN - left - 10], base = y0 + h;
    const X = (v: number) => x0 + ((v - xa) / (xb - xa)) * w, Y = (v: number) => base - ((v - ya) / (yb - ya)) * h;
    const [across, up] = mark.axes ?? ["", ""];
    const items: Item[] = [...above(box), { t: "text", x: box.x, y: box.y + top + 12, size: 17, text: `↑ ${up}`, pen: "peacock", anchor: "start", bold: true }, { t: "text", x: box.x + COLUMN, y: base + 50, size: 17, text: `${across}${mark.unitX && !across.includes(mark.unitX) ? ` (${mark.unitX})` : ""} →`, pen: "peacock", anchor: "end", bold: true }];
    for (const v of ticks(ya, yb)) items.push({ t: "line", points: [[x0, Y(v)], [x0 + w, Y(v)]], pen: "ink", width: 1, quiet: true }, { t: "text", x: x0 - 8, y: Y(v) + 5, size: 16, text: said(v), pen: "ink", anchor: "end", quiet: true });
    for (const v of ticks(xa, xb)) items.push({ t: "text", x: X(v), y: base + 24, size: 16, text: grouped(v), pen: "ink", anchor: "middle", quiet: true });
    items.push({ t: "line", points: [[x0, base], [x0 + w, base]], pen: "ink", width: 1.6 });
    const r = points.length > 60 ? 4 : 5.5;
    for (const [x, y] of points) items.push({ t: "area", points: Array.from({ length: 12 }, (_, a) => [X(x) + r * Math.cos((a * Math.PI) / 6), Y(y) + r * Math.sin((a * Math.PI) / 6)] as Point), pen: "peacock", full: true, clean: true });
    if (Math.abs(mark.fits ?? 0) > 0.3) {
      const n = points.length, mx = points.reduce((a, p) => a + p[0], 0) / n, my = points.reduce((a, p) => a + p[1], 0) / n;
      const k = points.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / (points.reduce((a, p) => a + (p[0] - mx) ** 2, 0) || 1);
      // The line goes as far as there are dots, and stays in the picture.
      const line = Array.from({ length: 41 }, (_, i) => { const x = Math.min(...points.map((p) => p[0])) + (i / 40) * (Math.max(...points.map((p) => p[0])) - Math.min(...points.map((p) => p[0]))); return [x, my + k * (x - mx)] as Point; }).filter(([, y]) => y >= ya && y <= yb);
      if (line.length > 1) items.push({ t: "line", points: line.map(([x, y]): Point => [X(x), Y(y)]), pen: "turmeric", width: 3.2 });
    }
    return [box, items];
  }

  private plot(mark: Extract<Mark, { kind: "plot" }>): { panel: number; box: Box; items: Item[] } | null {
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

    const box = this.drawing(this.room(360, 270));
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

/** The colours of the parts of a whole, in an order in which neighbours can be told apart. */
/** The colours of several rows of numbers, always in this order. */
const ROWS: Pen[] = ["peacock", "turmeric", "jamun", "leaf"];
const SHARES: Pen[] = ["sindoor", "peacock", "turmeric", "jamun", "leaf"];
/** 1234567 as it is written in India: 12,34,567. */
const grouped = (v: number) => v.toLocaleString("en-IN", { maximumFractionDigits: 2 }).replace("-", "−");

function niceStep(range: number): number {
  const raw = range / 7;
  const unit = 10 ** Math.floor(Math.log10(raw));
  return unit * ([1, 2, 5, 10].find((n) => n * unit >= raw) ?? 10);
}
