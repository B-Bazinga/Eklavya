import { PAGE, columnX, moved, type Box, type Drawing, type Item, type Move, type Pen, type Point } from "@eklavya/engine";
import gsap from "gsap";
import { doodle } from "./doodles";
import { brush, byHand, even, frame, wash, type Inked } from "./hand";
import { clean } from "./mermaid";
import { boardPicture } from "./picture";
import { renderMath } from "./measure";
import type { PenStroke } from "../live/store";

// The camera keeps real time, like the voice, also when frames are missing
// because the window was hidden or the computer is slow.
gsap.ticker.lagSmoothing(0);

const NS = "http://www.w3.org/2000/svg";
const color = (pen: Pen) => `var(--${pen})`;

const make = <K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number>, parent?: Element): SVGElementTagNameMap[K] => {
  const el = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  parent?.append(el);
  return el;
};

/** One movement of the hand: `show(0)` before, `show(1)` when it is complete. */
type Stroke = { weight: number; show(p: number): void; tip?(p: number): Point | null };
type Active = { strokes: Stroke[]; total: number; start: number; duration: number; pen: Pen };
export type View = { x: number; y: number; k: number };

/** Where the pen is on a long outline. Looking that up is slow, so a few places are looked up once and the rest lies between them. */
function track(el: SVGPathElement, length: number): (p: number) => Point {
  const known: Point[] = [];
  const at = (i: number) => (known[i] ??= (({ x, y }) => [x, y] as Point)(el.getPointAtLength((length * i) / 48)));
  return (p) => {
    const i = Math.min(47, Math.floor(p * 48));
    const [a, b, k] = [at(i), at(i + 1), p * 48 - i];
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  };
}

const seedOf = (id: string) => [...id].reduce((h, c) => (h * 31 + c.codePointAt(0)!) >>> 0, 7) % 2 ** 30 + 1;

/** Names of clip paths count for the whole page, on which there can be several boards. */
let clips = 0;

export class BoardView {
  readonly root: SVGGElement;
  private under: SVGGElement;
  private over: SVGGElement;
  private student: SVGGElement;
  readonly tip: SVGCircleElement;
  private defs: SVGDefsElement;
  private active: Active[] = [];
  private boxes: Box[] = [];
  /** Everything on the board, for exports. */
  readonly drawings: Drawing[] = [];
  private stroke: { points: Point[]; el: SVGPathElement; pen: PenStroke["pen"] } | null = null;
  view: View = { x: 0, y: 0, k: 1 };
  following = true;
  onFollow?: (following: boolean) => void;
  /** Somebody else moves the camera, like a video that has a clock of its own. */
  onMove?: (to: View, seconds: number) => void;
  /** Space taken by the interface at each side of the board, in pixels. */
  insets = { top: 24, right: 44, bottom: 172, left: 44 };
  /** The same on narrow screens, which have less room. */
  narrow = { top: 16, right: 16, bottom: 184, left: 16 };

  constructor(readonly svg: SVGSVGElement, private clock: () => number) {
    svg.replaceChildren();
    this.defs = make("defs", {}, svg);
    this.root = make("g", {}, svg);
    this.under = make("g", {}, this.root);
    this.over = make("g", {}, this.root);
    this.student = make("g", {}, this.root);
    this.tip = make("circle", { r: 5, opacity: 0 }, this.root);
    this.look(this.sheet(0), 0);
  }

  // ---- drawing -----------------------------------------------------------

  add(d: Drawing, start: number, duration: number, follow = true) {
    if (d.title) {
      const old = this.drawings.find((x) => x.id === d.title!.id);
      if (old) this.boxes = this.boxes.filter((b) => b !== old.box);
      this.drop(d.title.id);
      this.add(d.title, start, Math.min(duration, 0.5), false);
    }
    this.drawings.push(d);
    const group = make("g", { "data-mark": d.id, "data-panel": d.panel }, this.over);
    const strokes = d.items.flatMap((item, i) => this.item(item, group, seedOf(`${d.id}/${i}`)));
    for (const s of strokes) s.show(0);
    const instant = duration <= 0 || matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (instant) for (const s of strokes) s.show(1);
    else {
      const pen = d.items.find((i) => "pen" in i) as { pen: Pen } | undefined;
      this.active.push({ strokes, total: strokes.reduce((a, s) => a + s.weight, 0) || 1, start, duration, pen: pen?.pen ?? "ink" });
    }
    this.boxes.push(d.box);
    if (instant) this.reveal(d.id);
    if (follow && this.following && d.items.length) this.follow(d, instant ? 0 : 0.9);
  }

  // ---- the student's pen ---------------------------------------------------

  startStroke(at: Point, pen: PenStroke["pen"]) {
    const el = make("path", { stroke: "none" }, this.student);
    el.style.fill = color(pen);
    this.stroke = { points: [at], el, pen };
  }

  moveStroke(at: Point) {
    const s = this.stroke;
    const last = s?.points.at(-1);
    if (!s || !last || Math.hypot(at[0] - last[0], at[1] - last[1]) < 1.5) return;
    s.points.push(at);
    s.el.setAttribute("d", brush(s.points, 6, true));
  }

  endStroke(): PenStroke | null {
    const s = this.stroke;
    this.stroke = null;
    if (!s) return null;
    if (s.points.length < 2) return s.el.remove(), null;
    return { points: s.points.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]), pen: s.pen };
  }

  addStroke(s: PenStroke) {
    make("path", { d: brush(s.points, 6, true), stroke: "none" }, this.student).style.fill = color(s.pen);
  }

  undoStroke() {
    this.student.lastElementChild?.remove();
  }

  /** The board as a picture, with its fonts. */
  picture(): Promise<Blob> {
    return boardPicture(this.root, this.everything());
  }

  /** A whole page. */
  sheet(page: number): Box { return { x: 0, y: page * (PAGE.h + PAGE.gap), w: PAGE.w, h: PAGE.h }; }
  /** The page on which a section begins. */
  pageOf(panel: number) { return this.drawings.find((d) => d.panel === panel)?.page ?? 0; }
  /** What a section covers. */
  section(panel: number): Box {
    const mine = this.drawings.filter((d) => d.panel === panel && d.page === this.pageOf(panel));
    if (!mine.length) return this.sheet(0);
    const all = mine.map((d) => this.boxNow(d));
    const [x, y] = [Math.min(...all.map((b) => b.x)), Math.min(...all.map((b) => b.y))];
    return { x, y, w: Math.max(...all.map((b) => b.x + b.w)) - x, h: Math.max(...all.map((b) => b.y + b.h)) - y };
  }

  /** A copy of the drawings of a section, to be put somewhere else: each by itself, with its frame. */
  copiesOf(panel: number): { nodes: Node[]; box: Box }[] {
    const main = this.drawings.filter((d) => d.panel === panel && d.art && d.items.length && ["chart", "image", "code"].some((t) => d.items.some((i) => i.t === t)) || d.panel === panel && d.art && d.box.h > 190);
    return main.map((m) => {
      const b = this.boxNow(m);
      const inside = this.drawings.filter((d) => d.panel === panel && d.art && d.box.x >= m.box.x - 12 && d.box.y >= m.box.y - 12 && d.box.x + d.box.w <= m.box.x + m.box.w + 12 && d.box.y + d.box.h <= m.box.y + m.box.h + 12);
      const ids = new Set(inside.map((d) => d.id));
      return { box: { x: b.x - 12, y: b.y - 12, w: b.w + 24, h: b.h + 24 }, nodes: [...this.over.children].filter((g) => ids.has(g.getAttribute("data-mark") ?? "")).map((g) => g.cloneNode(true)) };
    }).filter((c, i, all) => !all.some((o, k) => k !== i && c.box.x >= o.box.x && c.box.y >= o.box.y && c.box.x + c.box.w <= o.box.x + o.box.w && c.box.y + c.box.h <= o.box.y + o.box.h && (o.box.w * o.box.h > c.box.w * c.box.h || k < i)));
  }

  /** Makes a still picture of it that fits into any frame. */
  crop(b: Box) {
    gsap.killTweensOf(this.view);
    this.root.removeAttribute("transform");
    this.tip.remove();
    this.svg.setAttribute("viewBox", `${b.x} ${b.y} ${b.w} ${b.h}`);
    this.svg.parentElement?.style.removeProperty("background-size");
    this.svg.parentElement?.style.removeProperty("background-position");
  }

  /** Call on every frame. */
  frame() {
    if (!this.active.length && !this.tipSeen) return;
    const now = this.clock();
    let tip: Point | null = null;
    let pen: Pen = "ink";
    this.active = this.active.filter((a) => {
      const p = Math.min(1, Math.max(0, (now - a.start) / a.duration));
      let done = p * a.total;
      for (const s of a.strokes) {
        const part = p === 1 ? 1 : Math.min(1, Math.max(0, done / s.weight));
        s.show(part);
        if (part > 0 && part < 1) [tip, pen] = [s.tip?.(part) ?? tip, a.pen];
        done -= s.weight;
      }
      return p < 1;
    });
    if (tip) {
      this.tip.setAttribute("cx", String(tip[0]));
      this.tip.setAttribute("cy", String(tip[1]));
      this.tip.style.fill = color(pen);
    }
    this.tip.setAttribute("opacity", tip ? "1" : "0");
    this.tipSeen = !!tip;
  }
  /** The tip of the pen can be seen. */
  private tipSeen = false;

  private item(item: Item, group: SVGGElement, seed: number): Stroke[] {
    switch (item.t) {
      case "chart": return [this.chart(item, group)];
      case "part": return [this.part(item)];
      case "frame": return this.frameAround(item, group);
      case "text":
        return [this.text(item, group)];
      case "line":
        // Rules and strokes of a shadow are quick, and nobody looks at them one by one.
        if (item.quiet || item.light || (item.clean && item.points.length < 6)) return [this.path(`M${item.points.map((q) => q.join(" ")).join("L")}`, item.pen, item.width, group, item)];
        // The pen cuts corners. Between points that lie close together it cannot, and a line of numbers goes through every one.
        return [this.inked(item.clean ? (item.curved ? item.points : even(item.points, 5)).map(([x, y]): Inked => [x, y, 0.5]) : byHand(item.points, seed, { curved: item.curved }), item.pen, item.width * 1.45, group, item.dashed)];
      case "shape": {
        if (item.clean) return this.card(item, group);
        const around = frame(item.shape, item.box, seed);
        const [wet, line] = [this.wash(wash(around, seed, Math.min(6, item.box.h * 0.12)), item.pen, group), this.inked(byHand(around, seed, { curved: item.shape === "circle" || item.shape === "cloud" }), "ink", 3, group)];
        return [line, wet];
      }
      case "area": {
        if (item.clean) {
          const el = make("path", { d: `M${item.points.map((p) => p.join(" ")).join("L")}Z`, stroke: "none", opacity: item.full ? 1 : 0.13 }, group);
          el.style.fill = color(item.pen);
          return [{ weight: item.grows ? 260 : 60, show: (p) => { el.style.clipPath = p >= 1 ? "" : item.grows ? `inset(0 ${100 - p * 100}% 0 0)` : ""; el.style.visibility = p > 0 ? "" : "hidden"; el.style.opacity = item.grows || p >= 1 ? "" : String(p); } }];
        }
        const closed = [...item.points, item.points[0]!];
        // Few points are corners, many points are a round outline.
        const line = this.inked(byHand(closed, seed, { curved: item.points.length > 6 }), item.pen, 3, group);
        const tint = make("path", { d: `M${item.points.map((p) => p.join(" ")).join("L")}Z`, stroke: "none", opacity: 0 }, group);
        tint.style.fill = color(item.pen);
        return [line, { weight: 40, show: (p) => tint.setAttribute("opacity", String((item.full ? 1 : 0.17) * p)) }];
      }
      case "doodle": {
        const { x, y, w, h } = item.box;
        const ring = frame("circle", { x: x + w * 0.1, y: y + h * 0.14, w: w * 0.84, h: h * 0.78 }, seed);
        const wet = this.wash(wash(ring, seed, 7), item.pen, group);
        const [W, H, d] = doodle(item.name) ?? [1, 1, ""];
        const k = Math.min(w / W, h / H);
        const el = make("path", { d, "fill-rule": "evenodd", transform: `translate(${x + (w - W * k) / 2} ${y + (h - H * k) / 2}) scale(${k})`, "stroke-width": 2.6 / k, "stroke-linecap": "round" }, group);
        el.style.fill = el.style.stroke = "var(--ink)";
        const length = d ? el.getTotalLength() : 1;
        const where = track(el, length);
        return [{
          weight: 420,
          // First its contours are drawn, then the ink spreads in them.
          show: (p) => {
            el.setAttribute("visibility", p > 0 ? "visible" : "hidden");
            if (p >= 1) return void (el.style.stroke = "none", el.removeAttribute("fill-opacity"), el.removeAttribute("stroke-dasharray"));
            el.setAttribute("stroke-dasharray", `${length * Math.min(1, p * 1.25)} ${length}`);
            el.setAttribute("fill-opacity", String(Math.max(0, (p - 0.55) / 0.45)));
          },
          tip: (p) => { const q = where(Math.min(1, p * 1.25)); return [x + (w - W * k) / 2 + q[0] * k, y + (h - H * k) / 2 + q[1] * k]; },
        }, wet];
      }
      case "marker": {
        const line = make("path", { d: `M${item.from}L${item.to}`, "stroke-width": 26, fill: "none", opacity: 0.26 }, this.under);
        line.style.stroke = color(item.pen);
        const length = Math.hypot(item.to[0] - item.from[0], item.to[1] - item.from[1]);
        return [{ weight: length, show: (p) => { line.setAttribute("stroke-dasharray", `${length * p} ${length + 30}`); line.setAttribute("visibility", p ? "visible" : "hidden"); }, tip: (p) => [item.from[0] + (item.to[0] - item.from[0]) * p, item.from[1]] }];
      }
      case "math": {
        const { x, y, w, h } = item.box;
        const div = this.html(group, item.box);
        div.style.cssText += `transform:scale(${item.scale});transform-origin:0 0;color:${color(item.pen)}`;
        div.innerHTML = renderMath(item.tex);
        return [this.wipe(div, w, [x, y + h * 0.5])];
      }
      case "image": {
        const { x, y, w, h } = item.box;
        const el = make("image", { x, y, width: w, height: h, href: item.src, preserveAspectRatio: "xMidYMid slice", role: "img", "aria-label": item.text }, group);
        el.style.clipPath = "inset(0 round 10px)";
        // It appears like a print in its bath: everywhere at once, from faint to clear.
        return [{ weight: 900, show: (p) => { el.style.opacity = String(Math.min(1, p * 1.05)); el.style.filter = p >= 1 ? "" : `saturate(${p}) brightness(${1.35 - 0.35 * p})`; } }];
      }
      case "code": {
        const frame = this.item({ t: "shape", shape: "round", box: item.box, pen: "ink" }, group, seed);
        const div = this.html(group, item.box);
        const pre = document.createElement("pre");
        pre.style.cssText = `font-size:${item.size}px;padding:18px 24px`;
        pre.textContent = item.text;
        div.append(pre);
        const lines = item.text.split("\n").length;
        return [...frame, { weight: item.text.length * 9, show: (p) => { div.style.clipPath = `inset(0 0 ${100 - Math.ceil(p * lines) / lines * 100}% 0)`; } }];
      }
    }
  }

  /** A card with even lines. */
  private card(item: Extract<Item, { t: "shape" }>, group: SVGGElement): Stroke[] {
    const { x, y, w, h } = item.box;
    const el = make("rect", { x, y, width: w, height: h, rx: Math.min(14, h / 3), "stroke-width": 1.7, opacity: 0 }, group);
    const pen = item.pen === "ink" ? "peacock" : item.pen;
    el.style.fill = `color-mix(in srgb, var(--${pen}) 10%, var(--raised))`;
    el.style.stroke = `color-mix(in srgb, var(--${pen}) 65%, var(--ground))`;
    return [{ weight: 160, show: (p) => el.setAttribute("opacity", String(Math.min(1, p * 1.2))) }];
  }

  // ---- mermaid -------------------------------------------------------------

  private charts = new Map<string, { el: SVGSVGElement; shown: Set<string> }>();

  private chart(item: Extract<Item, { t: "chart" }>, group: SVGGElement): Stroke {
    const { x, y, w, h } = item.box;
    // The same diagram can stand on the page several times, and the names in it count for the whole page.
    const own = /<svg[^>]*?\sid="([^"]+)"/.exec(item.drawn.svg)?.[1];
    const source = own ? item.drawn.svg.replaceAll(own, `${own}x${++clips}`) : item.drawn.svg;
    const el = clean(source);
    for (const [k, v] of Object.entries({ x, y, width: w, height: h })) el.setAttribute(k, String(v));
    el.style.overflow = "visible";
    group.append(el);
    const id = group.getAttribute("data-mark")!;
    this.charts.set(id, { el, shown: new Set() });
    const parts = el.querySelectorAll<SVGElement>("[data-part],[data-from]");
    // At first it can only be guessed; what is talked about becomes clear.
    for (const e of parts) { e.style.opacity = e.dataset.part ? "0.13" : "0"; e.style.transition = "opacity .45s"; }
    if (parts.length) this.waiting.add(id);
    return { weight: 100, show: (p) => { el.style.opacity = String(p); } };
  }
  /** Diagrams that are not complete yet. */
  private waiting = new Set<string>();

  private part(item: Extract<Item, { t: "part" }>): Stroke {
    const { x, y, w, h } = item.box;
    let done = false;
    return {
      weight: 100,
      show: (p) => {
        const c = this.charts.get(item.of);
        if (!c || done || p <= 0) return;
        done = true;
        c.shown.add(item.part);
        for (const e of c.el.querySelectorAll<SVGElement>("[data-part],[data-from]")) {
          const d = e.dataset;
          if (d.part ? c.shown.has(d.part) : c.shown.has(d.from!) && c.shown.has(d.to!)) e.style.opacity = "1";
        }
      },
      tip: (p) => [x + w * p, y + h * 0.8],
    };
  }

  /** Shows all of a diagram, or of every one: the lesson is over, or it is not being played. */
  reveal(id?: string) {
    for (const k of id ? [id] : [...this.waiting]) {
      if (!this.waiting.delete(k)) continue;
      for (const e of this.charts.get(k)!.el.querySelectorAll<SVGElement>("[data-part],[data-from]")) e.style.opacity = "1";
    }
  }

  private frameAround(item: Extract<Item, { t: "frame" }>, group: SVGGElement): Stroke[] {
    const { x, y, w, h } = item.box, r = 12;
    if (!item.corners) return [this.path(`M${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}H${x + r}Q${x} ${y + h} ${x} ${y + h - r}V${y + r}Q${x} ${y} ${x + r} ${y}`, item.pen, 3, group, {})];
    const l = Math.min(34, w / 3, h / 3);
    return ([[x, y, 1, 1], [x + w, y, -1, 1], [x + w, y + h, -1, -1], [x, y + h, 1, -1]] as const).map(([a, b, dx, dy]) => this.path(`M${a} ${b + dy * l}V${b + dy * r}Q${a} ${b} ${a + dx * r} ${b}H${a + dx * l}`, item.pen, 3.4, group, {}));
  }

  private wash(d: string, pen: Pen, group: SVGGElement): Stroke {
    const el = make("path", { d, stroke: "none", opacity: 0 }, group);
    el.style.fill = color(pen);
    return { weight: 45, show: (p) => el.setAttribute("opacity", String((pen === "ink" ? 0.09 : 0.24) * p)) };
  }

  /** A line that grows while the pen moves, thick where it is pressed. */
  private inked(points: Inked[], pen: Pen, size: number, group: SVGGElement, dashed = false): Stroke {
    const el = make("path", { stroke: "none" }, group);
    el.style.fill = color(pen);
    const n = points.length;
    const until = (m: number) => {
      if (!dashed) return brush(points.slice(0, m), size);
      let d = "";
      for (let i = 0; i < m; i += 5) d += brush(points.slice(i, Math.min(i + 3, m)).map(([x, y]) => [x, y, 0.5]), size);
      return d;
    };
    let shown = -1;
    return {
      weight: n * 5,
      show: (p) => {
        const m = Math.ceil(p * n);
        if (m === shown) return;
        shown = m;
        el.setAttribute("d", m > 1 ? until(m) : "");
      },
      tip: (p) => { const [x, y] = points[Math.min(n - 1, Math.floor(p * n))]!; return [x, y]; },
    };
  }

  // ---- moving pictures ---------------------------------------------------

  private moves = new Map<string, Move>();
  private origin = new Map<string, Box>();
  private chosen: string | null = null;
  private grip: SVGGElement | null = null;

  /** Everything stands where it was drawn. */
  forget() { this.moves.clear(); }

  /** These can be moved by the student: pictures and free drawings. */
  loose(id: string, box: Box) {
    this.origin.set(id, box);
    const m = this.moves.get(id);
    if (m) this.shift(id, m);
  }

  private at(id: string): Box | null {
    const box = this.origin.get(id);
    return box ? moved(box, this.moves.get(id) ?? { dx: 0, dy: 0, k: 1 }) : null;
  }

  /** What lies under a point: the corner of the chosen picture, or a picture. */
  beneath([x, y]: Point): { id: string; corner: boolean } | null {
    const c = this.chosen && this.at(this.chosen);
    const near = 16 / this.view.k;
    if (c && Math.hypot(x - c.x - c.w, y - c.y - c.h) < near) return { id: this.chosen!, corner: true };
    const id = [...this.origin.keys()].reverse().find((k) => { const b = this.at(k)!; return x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h; });
    return id ? { id, corner: false } : null;
  }

  shift(id: string, m: Move) {
    this.moves.set(id, m);
    const b = this.origin.get(id);
    if (!b) return;
    for (const g of this.over.querySelectorAll(`[data-mark="${CSS.escape(id)}"]`)) {
      g.setAttribute("transform", `translate(${b.x + m.dx} ${b.y + m.dy}) scale(${m.k}) translate(${-b.x} ${-b.y})`);
    }
    if (this.chosen === id) this.choose(id);
  }
  moveOf = (id: string): Move => this.moves.get(id) ?? { dx: 0, dy: 0, k: 1 };
  originOf = (id: string) => this.origin.get(id) ?? null;

  /** Shows where a picture can be made larger. */
  choose(id: string | null) {
    this.chosen = id;
    this.grip?.remove();
    this.grip = null;
    const b = id && this.at(id);
    if (!b) return;
    this.grip = make("g", {}, this.root);
    const r = 7 / this.view.k;
    make("circle", { cx: b.x + b.w, cy: b.y + b.h, r, "stroke-width": 1.8 / this.view.k }, this.grip).style.cssText = "fill:var(--ground);stroke:var(--ink)";
  }
  get choice() { return this.chosen; }

  /** Takes something off the board. */
  drop(id: string) {
    for (const g of this.over.querySelectorAll(`[data-mark="${CSS.escape(id)}"]`)) g.remove();
    this.origin.delete(id);
    for (let i = this.drawings.length - 1; i >= 0; i--) if (this.drawings[i]!.id === id) this.drawings.splice(i, 1);
    if (this.chosen === id) this.choose(null);
  }

  /** Where a drawing lies now. */
  boxNow(d: Drawing): Box {
    const [m, from] = [this.moves.get(d.id), this.origin.get(d.id)];
    return m && from ? moved(d.box, m, from) : d.box;
  }

  /** Everything as it lies now, for exports. */
  shown(): Drawing[] {
    return this.drawings.map((d) => {
      const [m, from] = [this.moves.get(d.id), this.origin.get(d.id)];
      if (!m || !from) return d;
      return { ...d, box: moved(d.box, m, from), items: d.items.map((i) => ("box" in i ? { ...i, box: moved(i.box, m, from) } : i.t === "text" ? { ...i, x: from.x + m.dx + (i.x - from.x) * m.k, y: from.y + m.dy + (i.y - from.y) * m.k, size: i.size * m.k } : i)) };
    });
  }

  private html(group: SVGGElement, b: Box): HTMLDivElement {
    const holder = make("foreignObject", { x: b.x, y: b.y, width: b.w + 40, height: b.h + 20 }, group);
    holder.style.overflow = "visible";
    const div = document.createElement("div");
    holder.append(div);
    return div;
  }

  private wipe(div: HTMLElement, w: number, at: Point): Stroke {
    return { weight: w * 1.6, show: (p) => { div.style.clipPath = p >= 1 ? "none" : `inset(-20px ${100 - p * 100}% -20px 0)`; }, tip: (p) => [at[0] + w * p, at[1]] };
  }

  private text(item: Extract<Item, { t: "text" }>, group: SVGGElement): Stroke {
    const el = make("text", { x: item.x, y: item.y, "font-size": item.size, "text-anchor": item.anchor, "font-weight": item.bold ? 700 : 400 }, group);
    el.style.fill = item.quiet ? "var(--ink-2)" : color(item.pen);
    el.textContent = item.text;
    let box: DOMRect | null = null;
    let rect: SVGRectElement | null = null;
    const id = `w${++clips}`;
    return {
      weight: item.text.length * item.size * 0.8,
      show: (p) => {
        if (p >= 1) {
          el.removeAttribute("clip-path");
          el.removeAttribute("visibility");
          rect?.parentElement?.remove();
          rect = null;
          return;
        }
        if (p <= 0) return void el.setAttribute("visibility", "hidden");
        if (!rect) {
          el.removeAttribute("visibility");
          box = el.getBBox();
          rect = make("rect", { x: box.x - 6, y: box.y - item.size * 0.3, height: box.height + item.size * 0.6, width: 0 }, make("clipPath", { id }, this.defs));
          el.setAttribute("clip-path", `url(#${id})`);
        }
        rect.setAttribute("width", String((box!.width + 12) * p));
      },
      // The pen goes up and down a little, like a hand that writes.
      tip: (p) => (box ? [box.x + box.width * p, item.y - item.size * (0.26 + 0.2 * Math.sin(p * item.text.length * 2.4))] : null),
    };
  }

  private path(d: string, pen: Pen, width: number, group: SVGGElement, o: { quiet?: boolean }): Stroke {
    const el = make("path", { d, fill: "none", "stroke-width": width, "stroke-linecap": "round", "stroke-linejoin": "round" }, group);
    el.style.stroke = o.quiet ? "var(--line)" : color(pen);
    const length = el.getTotalLength() || 1;
    const where = track(el, length);
    return {
      weight: length,
      show: (p) => {
        el.setAttribute("visibility", p > 0 ? "visible" : "hidden");
        if (p >= 1) el.removeAttribute("stroke-dasharray");
        else el.setAttribute("stroke-dasharray", `${length * p} ${length}`);
      },
      tip: where,
    };
  }

  // ---- camera ------------------------------------------------------------

  private room() {
    const r = this.svg.getBoundingClientRect();
    const i = r.width < 768 ? this.narrow : this.insets;
    const [top, bottom] = [Math.min(i.top, r.height * 0.15), Math.min(i.bottom, r.height * 0.38)];
    return { x: i.left, y: top, w: Math.max(80, r.width - i.left - i.right), h: Math.max(80, r.height - top - bottom) };
  }

  private follow(d: Drawing, seconds: number) {
    this.focus = null;
    const sheet = this.sheet(d.page);
    const room = this.room();
    // A whole page, always at the same place. Nothing moves until the next page begins.
    if (Math.min(room.w / PAGE.w, room.h / PAGE.h) >= 0.44) return this.look(sheet, seconds);
    // On small screens only the column that is being used.
    const wide = d.box.w > 700;
    const b = wide ? { x: d.box.x, w: d.box.w } : { x: columnX(Math.round(d.box.x / columnX(1))), w: columnX(1) - 40 };
    const h = (room.h / room.w) * b.w;
    const end = d.box.y + d.box.h;
    this.look({ ...b, y: Math.max(sheet.y, Math.min(d.box.y - 20, end + 24 - h)), h }, seconds);
  }

  look(b: Box, seconds = 0.9) {
    const room = this.room();
    const k = Math.min(room.w / b.w, room.h / b.h, 1.6);
    this.move({ k, x: room.x + (room.w - b.w * k) / 2 - b.x * k, y: room.y + (room.h - b.h * k) / 2 - b.y * k }, seconds);
  }

  private everything(): Box {
    const last = Math.max(0, ...this.drawings.map((d) => d.page));
    const end = Math.max(this.sheet(last).y + PAGE.h * 0.6, ...this.boxes.map((b) => b.y + b.h));
    return { x: 0, y: 0, w: PAGE.w, h: end + 10 };
  }

  /** Shows everything that was drawn, if it can still be read then. */
  overview(seconds = 1.2): boolean {
    const all = this.everything();
    const room = this.room();
    if (Math.min(room.w / all.w, room.h / all.h) < 0.34) return false;
    this.focus = all;
    this.look(all, seconds);
    return true;
  }

  /** Looks at one place and stays there. */
  visit(b: Box) {
    this.free();
    this.focus = b;
    // On a phone a whole page would be too small to read, so its first column comes first.
    if (b.w > 1100 && this.svg.clientWidth < 700) this.look({ x: b.x, y: b.y, w: columnX(1) - 40, h: Math.min(b.h, 760) });
    else this.look(b);
  }

  /** The space for the board has changed. */
  fit() {
    this.goal = null;
    if (this.focus) this.look(this.focus, 0.35);
    else if (this.following) this.followAgain();
  }

  set(view: View) {
    this.free();
    Object.assign(this.view, view);
    this.apply();
  }

  private focus: Box | null = null;
  private goal: View | null = null;
  private move(to: View, seconds: number) {
    // Marks arrive faster than the camera moves. Starting again for the same
    // goal would keep it in its slow first phase for ever.
    if (seconds && this.goal && Math.hypot(this.goal.x - to.x, this.goal.y - to.y) < 1 && Math.abs(this.goal.k - to.k) < 0.001) return;
    gsap.killTweensOf(this.view);
    this.goal = to;
    if (this.onMove) return this.onMove(to, seconds);
    if (seconds && !matchMedia("(prefers-reduced-motion: reduce)").matches) gsap.to(this.view, { ...to, duration: seconds, ease: "power3.inOut", onUpdate: () => this.apply() });
    else {
      Object.assign(this.view, to);
      this.apply();
    }
  }

  private apply() {
    const { x, y, k } = this.view;
    this.root.setAttribute("transform", `translate(${x} ${y}) scale(${k})`);
    const dots = 26 * k * (k < 0.5 ? 2 : 1);
    const host = this.svg.parentElement;
    if (host) {
      host.style.backgroundSize = `${dots}px ${dots}px`;
      host.style.backgroundPosition = `${x}px ${y}px`;
    }
  }

  private free() {
    this.focus = null;
    gsap.killTweensOf(this.view);
    this.goal = null;
    if (this.following) {
      this.following = false;
      this.onFollow?.(false);
    }
  }

  pan(dx: number, dy: number) {
    this.free();
    this.view.x += dx;
    this.view.y += dy;
    this.apply();
  }

  zoom(factor: number, at: Point) {
    this.free();
    const k = Math.min(3, Math.max(0.12, this.view.k * factor));
    const f = k / this.view.k;
    this.view = { k, x: at[0] - (at[0] - this.view.x) * f, y: at[1] - (at[1] - this.view.y) * f };
    this.apply();
  }

  followAgain() {
    this.focus = null;
    if (!this.following) {
      this.following = true;
      this.onFollow?.(true);
    }
    const last = this.drawings.findLast((d) => d.items.length);
    if (last) this.follow(last, 0.9);
    else this.look(this.sheet(0));
  }

  /** From the screen to the board. */
  toBoard(x: number, y: number): Point {
    const r = this.svg.getBoundingClientRect();
    return [(x - r.left - this.view.x) / this.view.k, (y - r.top - this.view.y) / this.view.k];
  }
}
