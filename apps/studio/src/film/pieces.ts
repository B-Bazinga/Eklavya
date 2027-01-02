import type { BoardView, View } from "../board/BoardView";
import { asData, boardVars, inSheets } from "../board/picture";

/** One drawing as a picture, and where it stands on the board. */
type Piece = { canvas: HTMLCanvasElement; x: number; y: number; w: number; h: number };
type Face = { family: string; ranges: [number, number][]; css: string };

const AIR = 28;
const PLAIN = /[&<]/g;
const escape = (s: string) => s.replace(PLAIN, (c) => (c === "&" ? "&amp;" : "&lt;"));

/**
 * The drawings of a board as pictures. A picture of the whole board would take
 * too long for a video, so every drawing is kept by itself, and made again
 * only when something in it has changed.
 */
export class Pieces {
  private pieces = new Map<Element, Piece>();
  private dirty = new Set<Element>();
  private watch = new MutationObserver((all) => this.note(all));
  private faces: Face[] = [];
  private known = 0;
  private rules: { board: string; katex: string; mermaid: string };
  private vars: string;
  readonly defs: SVGDefsElement;

  constructor(private view: BoardView, private svg: SVGSVGElement, private scale: number) {
    this.vars = boardVars(svg);
    const css = inSheets().map(({ rule }) => rule).filter((r) => !(r instanceof CSSFontFaceRule)).map((r) => r.cssText);
    const of = (e: RegExp) => css.filter((c) => e.test(c)).join("");
    this.rules = { board: css.filter((c) => /\.board|\.picture/.test(c) && !/katex|\.mermaid/.test(c)).join(""), katex: of(/katex/), mermaid: of(/\.mermaid/) };
    this.defs = svg.querySelector("defs")!;
    for (const el of [view.root, this.defs]) this.watch.observe(el, { subtree: true, childList: true, attributes: true, characterData: true });
  }

  private note(all: MutationRecord[]) {
    for (const { target, addedNodes, type } of all) {
      const from = target instanceof Element ? target : target.parentElement;
      if (!from) continue;
      if (this.defs.contains(from)) {
        const id = (from.closest("clipPath") ?? from.querySelector("clipPath:last-child"))?.id;
        const user = id && this.view.root.querySelector(`[clip-path="url(#${id})"]`);
        if (user) this.touch(user);
      } else if (from === this.view.root) continue;
      else if (from.parentNode === this.view.root) { if (type === "childList") for (const n of addedNodes) if (n instanceof Element) this.dirty.add(n); }
      else this.touch(from);
    }
  }

  /** Remembers the drawing in which something changed. */
  private touch(el: Element) {
    let at: Element | null = el;
    while (at && at.parentNode?.parentNode !== this.view.root) at = at.parentElement;
    if (at) this.dirty.add(at);
  }

  get changed() { this.note(this.watch.takeRecords()); return this.dirty.size > 0; }

  /** Makes new pictures of what has changed. */
  async update() {
    this.note(this.watch.takeRecords());
    if (!this.dirty.size) return;
    if (document.fonts.status === "loading") await document.fonts.ready;
    await this.readFaces();
    const all = [...this.dirty];
    this.dirty.clear();
    await Promise.all(all.map((el) => this.make(el)));
    for (const el of this.pieces.keys()) if (!el.isConnected) this.pieces.delete(el);
  }

  private async make(el: Element) {
    if (!el.isConnected) return void this.pieces.delete(el);
    const [r, o, v] = [el.getBoundingClientRect(), this.svg.getBoundingClientRect(), this.shown()];
    if (!r.width && !r.height) return;
    const x = (r.left - o.left - v.x) / v.k - AIR, y = (r.top - o.top - v.y) / v.k - AIR;
    const w = r.width / v.k + AIR * 2, h = r.height / v.k + AIR * 2;
    const text = new XMLSerializer().serializeToString(el);
    const clips = [...new Set([...text.matchAll(/url\((?:&quot;|")?#([\w-]+)/g)].map((m) => m[1]!))].map((id) => this.defs.querySelector(`#${CSS.escape(id)}`)).filter((c) => !!c).map((c) => new XMLSerializer().serializeToString(c)).join("");
    const words = el.textContent ?? "";
    const formula = text.includes("katex");
    const fonts = needed(this.faces, words, formula).map((f) => f.css).join("");
    const style = escape(`:root{${this.vars}}${fonts}${this.rules.board}${formula ? this.rules.katex : ""}${text.includes("mermaid") ? this.rules.mermaid : ""}`);
    const [pw, ph] = [Math.max(1, Math.ceil(w * this.scale)), Math.max(1, Math.ceil(h * this.scale))];
    const image = new Image();
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" class="board" width="${pw}" height="${ph}" viewBox="${x} ${y} ${w} ${h}"><style>${style}</style><defs>${clips}</defs>${text}</svg>`)}`;
    await image.decode();
    const canvas = this.pieces.get(el)?.canvas ?? document.createElement("canvas");
    [canvas.width, canvas.height] = [pw, ph];
    canvas.getContext("2d")!.drawImage(image, 0, 0, pw, ph);
    this.pieces.set(el, { canvas, x, y, w, h });
  }

  /** How the board stands on the page right now, by the element itself. */
  private shown(): View {
    const m = /translate\(([-\d.e]+) ([-\d.e]+)\) scale\(([-\d.e]+)\)/.exec(this.view.root.getAttribute("transform") ?? "");
    return m ? { x: Number(m[1]), y: Number(m[2]), k: Number(m[3]) } : { x: 0, y: 0, k: 1 };
  }

  draw(g: CanvasRenderingContext2D, v: View) {
    for (const layer of this.view.root.children) for (const el of layer.children) {
      const p = this.pieces.get(el);
      if (p) g.drawImage(p.canvas, p.x * v.k + v.x, p.y * v.k + v.y, p.w * v.k, p.h * v.k);
    }
    const { tip } = this.view;
    if (tip.getAttribute("opacity") === "1") {
      g.fillStyle = getComputedStyle(tip).fill;
      g.beginPath();
      g.arc(Number(tip.getAttribute("cx")) * v.k + v.x, Number(tip.getAttribute("cy")) * v.k + v.y, 5 * v.k, 0, 7);
      g.fill();
    }
  }

  /** The fonts that are loaded, each as a rule that needs no file. */
  private async readFaces() {
    const loaded = [...document.fonts].filter((f) => f.status === "loaded");
    if (loaded.length === this.known) return;
    this.known = loaded.length;
    const plain = (range: string) => range.replace(/\s/g, "").toUpperCase();
    const names = new Set(loaded.map((f) => `${f.family.replace(/["']/g, "")}|${f.weight}|${plain(f.unicodeRange)}`));
    this.faces = [];
    for (const { rule, base } of inSheets()) {
      if (!(rule instanceof CSSFontFaceRule)) continue;
      const s = rule.style;
      const family = s.getPropertyValue("font-family").replace(/["']/g, "");
      const range = s.getPropertyValue("unicode-range") || "U+0-10FFFF";
      const weight = s.getPropertyValue("font-weight") || "normal";
      const url = /url\(["']?([^"')]+\.woff2[^"')]*)["']?\)/.exec(s.getPropertyValue("src"))?.[1];
      if (!url || !names.has(`${family}|${weight}|${plain(range)}`) || !/^(KaTeX|Kalam|Anek)/.test(family)) continue;
      let data = files.get(url);
      if (!data) files.set(url, (data = await asData(new URL(url, base).href)));
      this.faces.push({ family, ranges: ranges(range), css: `@font-face{font-family:"${family}";font-weight:${weight};font-style:${s.getPropertyValue("font-style") || "normal"};unicode-range:${range};src:url(${data})}` });
    }
  }

  end() { this.watch.disconnect(); this.pieces.clear(); }
}

const files = new Map<string, string>();
const ranges = (r: string) => r.split(",").map((p) => { const [a, b] = p.trim().replace(/^U\+/i, "").split("-"); return /\?/.test(a!) ? [parseInt(a!.replace(/\?/g, "0"), 16), parseInt(a!.replace(/\?/g, "F"), 16)] : [parseInt(a!, 16), parseInt(b ?? a!, 16)]; }) as [number, number][];
/**
 * The fonts that one drawing needs. Signs such as the rupee stand in the font
 * of every Indian script. One of them must not bring all those fonts along,
 * because each goes into the picture again and makes it ten times as heavy.
 */
const SHARED = /[\u200B-\u200D\u20A0-\u20CF\u25CC\u0964\u0965]/gu;
const needed = (all: Face[], words: string, formula: boolean) => {
  const faces = all.filter((f) => !f.family.startsWith("KaTeX")), letters = words.replace(SHARED, "");
  const out = faces.filter((f) => uses(letters, f.ranges));
  for (const sign of new Set(words.match(SHARED))) {
    if (out.some((f) => uses(sign, f.ranges))) continue;
    const able = faces.filter((f) => uses(sign, f.ranges)), first = able.find((f) => f.family === "Kalam") ?? able[0];
    out.push(...able.filter((f) => f.family === first!.family));
  }
  return formula ? [...out, ...all.filter((f) => f.family.startsWith("KaTeX"))] : out;
};
const uses = (text: string, all: [number, number][]) => { for (const c of text) { const n = c.codePointAt(0)!; if (n > 32 && all.some(([a, b]) => n >= a && n <= b)) return true; } return false; };
