import type { Book } from "../harness/book";
import { mend } from "./mermaid";
import { PENS, SHAPES, type Cell, type Line, type Mark, type Pen, type Shape, type Trouble } from "./types";

type Diagram = { cols: number; rows: number; taken: Map<string, string> };

const PEN_NAMES: Record<string, Pen> = {
  black: "ink", white: "ink", grey: "ink", gray: "ink",
  blue: "peacock", teal: "peacock", cyan: "peacock",
  green: "leaf", yellow: "turmeric", orange: "turmeric", gold: "turmeric",
  red: "sindoor", pink: "sindoor", purple: "jamun", violet: "jamun",
};
const SHAPE_NAMES: Record<string, Shape> = {
  rect: "box", rectangle: "box", square: "box", oval: "circle", ellipse: "circle",
  rounded: "round", pill: "round", rhombus: "diamond", decision: "diamond", text: "plain", none: "plain",
};

/** Letters of a passage that fit on the board in one piece. */
const PASSAGE = 620;

/** The end of the group that begins at `i`, or its begin when `step` is -1. */
function other(s: string, i: number, step: 1 | -1): number {
  let depth = 0;
  for (let k = i; k >= 0 && k < s.length; k += step) {
    if ("([{".includes(s[k]!)) depth += step;
    else if (")]}".includes(s[k]!)) depth -= step;
    if (!depth) return k;
  }
  return -1;
}

/** Models sometimes write formulas the way they are typed: (a+b)/2, sqrt(x). This makes LaTeX of it. */
export function toTex(source: string): string {
  let s = source.replace(/(?<!\\)\bsqrt\s*\(/g, "\\sqrt(").replace(/<=/g, "\\le ").replace(/>=/g, "\\ge ").replace(/!=/g, "\\ne ").replace(/(?<![\\-])->/g, "\\to ").replace(/(?<=[\w)])\s*\*\s*(?=[\w(])/g, " \\cdot ").replace(/(?<!\\)\b(sin|cos|tan|log|ln)\b/g, "\\$1");
  for (let i = s.indexOf("\\sqrt("); i >= 0; i = s.indexOf("\\sqrt(")) {
    const end = other(s, i + 5, 1);
    if (end < 0) break;
    s = `${s.slice(0, i + 5)}{${s.slice(i + 6, end)}}${s.slice(end + 1)}`;
  }
  // What was written as LaTeX with fractions knows what its strokes mean, and so do words and units.
  if (/\\[dt]?frac|\\text|\\mathrm/.test(source)) return s;
  const bare = (t: string) => (/^\(.*\)$/.test(t) && other(t, 0, 1) === t.length - 1 ? t.slice(1, -1) : t);
  for (let i = s.indexOf("/"), n = 0; i > 0 && n < 12; i = s.indexOf("/", i + 1), n++) {
    let a = i - 1;
    while (s[a] === " ") a--;
    const last = a;
    // A power or a root belongs to what stands before it.
    for (;;) {
      if (")}".includes(s[a]!)) a = other(s, a, -1);
      else while (a > 0 && /[\p{L}\p{N}.]/u.test(s[a - 1]!) && /[\p{L}\p{N}.]/u.test(s[a]!)) a--;
      if (a <= 0) break;
      const root = /\\[a-z]+$/.exec(s.slice(0, a));
      if (root) a -= root[0].length;
      else if ("^_".includes(s[a - 1]!) && a > 1) { a -= 2; continue; }
      else if (s[a] === "(" && /[\p{L}\p{N})]/u.test(s[a - 1]!) && !/\)$/.test(s.slice(0, a))) break;
      break;
    }
    let b = i + 1;
    while (s[b] === " ") b++;
    const first = b;
    const group = /^\\[a-z]+/.exec(s.slice(b));
    if (group) b += group[0].length;
    if (s[b] && "({".includes(s[b]!)) b = other(s, b, 1) + 1;
    else while (b < s.length && /[\p{L}\p{N}.]/u.test(s[b]!)) b++;
    const power = /^[\^_](\{[^{}]*\}|\w)/.exec(s.slice(b));
    if (power) b += power[0].length;
    if (a < 0 || b <= first || !/[\p{L}\p{N})}]/u.test(s[last]!)) continue;
    const made = `\\frac{${bare(s.slice(a, last + 1))}}{${bare(s.slice(first, b))}}`;
    s = s.slice(0, a) + made + s.slice(b);
    i = a + 4;
  }
  return s;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Splits `node sun "Sun light" 1,1 box` into words and quoted texts. */
function split(source: string) {
  const texts: string[] = [];
  const words: string[] = [];
  // A closing quote may be missing when the model was cut off, so it is optional.
  for (const m of source.matchAll(/["“”]([^"“”]*)["“”]?|(\S+)/g)) {
    if (m[1] !== undefined) texts.push(m[1].trim());
    else if (m[2]) words.push(m[2]);
  }
  return { texts, words };
}

/** How many single-letter changes turn a into b. */
function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++)
      row[j] = Math.min(prev[j]! + 1, row[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[b.length]!;
}

/** 60000000 is hard to read from far away, 60 million is not. A year stays as it is. */
const short = (s: string) => s.replace(/(₹\s*)?(\d{5,}|\d{1,3}(?:,\d{2,3}){2,})(?:\.\d+)?/g, (_, rupee: string | undefined, d: string) => {
  const n = Number(d.replace(/,/g, ""));
  // Money is counted in lakh and crore in India.
  if (rupee) return `${rupee}${n >= 1e7 ? `${+(n / 1e7).toFixed(2)} crore` : n >= 1e5 ? `${+(n / 1e5).toFixed(2)} lakh` : n.toLocaleString("en-IN")}`;
  return n >= 1e6 && n < 1e12 ? (n >= 1e9 ? `${+(n / 1e9).toFixed(2)} billion` : `${+(n / 1e6).toFixed(2)} million`) : n.toLocaleString("en-IN");
});

/** `icon:sun` */
const icon = (words: string[]) => {
  const found = words.map((w) => /^icon[:=](\w+)$/i.exec(w)?.[1]).find(Boolean);
  return found ? { icon: found.toLowerCase() } : {};
};

export const slug = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "");

/**
 * Reads chalk script while it is being written. Feed it any pieces of text;
 * it answers with the lines that became complete. It knows what is already on
 * the board, so it can repair references and positions as it goes.
 */
export class ChalkReader {
  readonly troubles: Trouble[] = [];
  private buffer = "";
  private count = 0;
  private known = new Map<string, Mark>();
  private diagrams = new Map<string, Diagram>();
  private last: { diagram?: string; table?: string; cycle?: string; timeline?: string } = {};
  private order = new Map<string, number>();
  /** The last circle or timeline is still being written, so more may come than was announced. */
  private growing = false;
  private code: { id: string; lines: string[]; title?: string; chart?: true; data?: { form: "bar" | "line" | "share"; unit: string } } | null = null;

  feed(text: string): Line[] {
    this.buffer += text;
    const parts = this.buffer.split(/\r?\n/);
    this.buffer = parts.pop() ?? "";
    return parts.flatMap((p) => this.line(p));
  }

  /** Call when the model has finished; reads what is left without a line end. */
  end(): Line[] {
    const rest = this.buffer;
    this.buffer = "";
    const out = this.line(rest);
    if (this.counted?.waits) out.push(...this.line("@end"));
    this.counted = null;
    return this.code ? [...out, ...this.closeCode()] : out;
  }

  /** Forgets a line that was begun but is not wanted any more. */
  discard() {
    this.buffer = "";
    this.code = null;
    this.counted = null;
  }

  /** Everything on the board, for telling the teacher what it can point at. */
  marks(): Mark[] {
    return [...this.known.values()];
  }

  /** Puts earlier marks back, when a lesson is opened again. */
  restore(marks: Mark[]) {
    for (const m of marks) {
      this.known.set(m.id, m);
      this.count++;
      if (m.kind === "diagram") {
        this.diagrams.set(m.id, { cols: m.cols, rows: m.rows, taken: new Map() });
        this.last.diagram = m.id;
      }
      if (m.kind === "node") this.diagrams.get(m.diagram)?.taken.set(`${m.cell.col},${m.cell.row}`, m.id);
      if (m.kind === "table") this.last.table = m.id;
      if (m.kind === "cycle") this.last.cycle = m.id;
      if (m.kind === "timeline") this.last.timeline = m.id;
      if (m.kind === "step") this.order.set(m.cycle, m.index + 1);
      if (m.kind === "event") this.order.set(m.timeline, m.index + 1);
    }
  }

  /** What the student brought. Figures, quotations and counted numbers come from it. */
  book: Book | null = null;
  /** A table was begun without the names of its columns. */
  private headless = false;
  /** The line before belonged to a table. */
  private inTable = false;
  private ready: Mark[] = [];
  /** Drawings that were made beforehand. The line "@ready" puts them on the board. */
  prepare(marks: Mark[]) { this.ready = marks; }

  /** The line before drew from a table. Models like to write rows below it, which nobody should hear, and whose numbers are not counted. */
  private counted: { title: string; waits: boolean } | null = null;

  /** The line before asked for a picture. */
  private described = false;

  private line(raw: string): Line[] {
    if (this.code) {
      if (/^\s*(```|@end\b)/.test(raw)) return this.closeCode();
      // A new command means that the closing line was forgotten.
      if (/^\s*(>|@[a-z]+)/.test(raw)) return [...this.closeCode(), ...this.line(raw)];
      // Models like to close on the last line of the text.
      const last = /^(.*\S)\s*@end\s*$/.exec(raw);
      this.code.lines.push((last?.[1] ?? raw).replace(/\s+$/, ""));
      return last ? this.closeCode() : [];
    }
    const text = raw.trim();
    if (this.counted) {
      const { title, waits } = this.counted;
      if (!/^(>|@)/.test(text)) {
        if (!text || !waits || !text.includes("|")) return [];
        // The names of the columns stand below it, so these are the columns that are wanted.
        this.counted = { title, waits: false };
        const names = text.split("|").map((c) => c.trim()).filter(Boolean);
        return this.command(`@data table "${title}" ${names.join(", ")} sort ${names.at(-1)} down top 5`).concat(this.keep());
      }
      this.counted = null;
      const shown = waits ? this.command(`@data table "${title}" top 5`) : [];
      this.counted = null;
      return /^@\s*end\b/.test(text) ? shown : [...shown, ...this.line(raw)];
    }
    if (!text || /^```/.test(text)) return [];
    if (/^[>@]/.test(text)) this.inTable = /^@\s*(table|row)\b/.test(text);
    if (/^@\s*(panel|diagram|table)\b/.test(text)) this.growing = false;
    const described = this.described;
    if (text.startsWith(">")) { this.described = false; return described && /^>\s*an?\b.*\blabel+ed\b/i.test(text) ? [] : this.say(text.slice(1)); }
    this.described = /^@\s*(figure|sketch|picture)\b/.test(text);
    if (text.startsWith("@")) return this.command(text);
    // Rows of a table without their sign. Nobody reads a table aloud.
    if (this.inTable && text.includes("|")) return /^[\s|:-]+$/.test(text) ? [] : this.command(`@row ${text.replace(/^\||\|$/g, "")}`);
    // What a model writes on the line below a picture says what it should look like. Nobody says that aloud.
    if (described) return [];
    // Models sometimes forget the ">". Plain words are meant to be spoken.
    return /[\p{L}\p{N}]/u.test(text) ? this.say(text) : [];
  }

  private keep(): Line[] { this.counted = { title: "", waits: false }; return []; }

  /** "grid_2.plan" is for the board. Whoever says it aloud means the thing that is called so. */
  private byName(text: string): string {
    if (!/\w[_.]\w/.test(text)) return text;
    const marks = this.marks();
    const label = (m: Mark | undefined) => (m && "text" in m && m.text) || "";
    return text.replace(/[`*]*\b([A-Za-z]\w*)\.([A-Za-z]\w*)\b[`*]*/g, (all, id: string, part: string) => {
      const m = marks.find((x) => x.id === id);
      if (m?.kind === "mermaid") return m.parts.find((p) => p.id === part)?.text ?? part.replace(/_/g, " ");
      return m || /_/.test(id) ? label(marks.find((x) => x.id === part)) || label(m) || part.replace(/_/g, " ") : all;
    }).replace(/\b[A-Za-z]\w*_\w+\b/g, (id) => label(marks.find((x) => x.id === id)) || id);
  }

  private say(text: string): Line[] {
    const clean = this.byName(text).replace(/[*_`#]+/g, " ").replace(/\s+/g, " ").trim();
    // "source: page 11" is not something a person says.
    if (/^\(?(sources?|references?|स्रोत|संदर्भ)\s*[:：]/iu.test(clean)) return [];
    return clean ? [{ type: "say", text: clean }] : [];
  }

  private closeCode(): Line[] {
    const { id, lines, title, chart, data } = this.code!;
    this.code = null;
    while (lines.length && !lines.at(-1)) lines.pop();
    if (data) {
      const rows = lines.flatMap((l) => {
        const m = /^\s*[-*]?\s*["“]?(.+?)["”]?\s*[|:=,]\s*[₹$€]?\s*(-?\d[\d,]*(?:\.\d+)?)\s*\S*\s*$/.exec(l);
        return m ? [{ label: m[1]!.trim(), value: Number(m[2]!.replace(/,/g, "")) }] : [];
      }).slice(0, data.form === "line" ? 14 : 8);
      const bad = rows.length < 2 || (data.form === "share" && rows.some((r) => r.value < 0));
      return bad ? this.drop(`@chart ${id}`, "chart without numbers") : this.put({ kind: "chart", id, text: title ?? "", form: data.form, unit: data.unit, data: rows });
    }
    if (chart) {
      const made = mend(lines.join("\n"));
      const same = made && this.marks().find((m) => m.kind === "mermaid" && ((!!title && slug(m.text) === slug(title)) || (made.parts.length > 2 && made.parts.every((p) => m.parts.some((x) => slug(x.text) === slug(p.text))))));
      if (same) { this.fix(`@mermaid ${id}`, "this diagram is on the board already"); return []; }
      return made ? this.put({ kind: "mermaid", id, text: title ?? "", source: made.source, type: made.kind, parts: made.parts, links: made.links }) : this.drop(`@mermaid ${id}`, "empty diagram");
    }
    if (title !== undefined) return this.passage(id, title, lines);
    return lines.length ? this.put({ kind: "code", id, text: lines.join("\n") }) : [];
  }

  /** A long passage becomes several, so that each finds room on the board. */
  private passage(id: string, title: string, lines: string[]): Line[] {
    const clean = lines.map((l) => l.replace(/\*\*|__|`|^#+\s*/g, "").replace(/\$([^$]*)\$/g, "$1").replace(/^\s*[•*]\s+/, "- ").trim()).filter(Boolean)
      // A single paragraph may be as long as a page.
      .flatMap((l) => (l.length > PASSAGE ? l.match(/[^.!?।]+[.!?।]*\s*/g) ?? [l] : [l]));
    const parts: string[] = [];
    for (const l of clean) {
      if (parts.length && parts.at(-1)!.length + l.length < PASSAGE) parts[parts.length - 1] += `\n${l}`;
      else parts.push(l);
    }
    return parts.flatMap((text, i) => this.put({ kind: "write", id: i ? this.newId(undefined, `${id}_${i + 1}`) : id, text, ...(title && !i && { title }) }));
  }

  private cellOf(word?: string) {
    const at = /^\(?(\d+),(\d+)\)?$/.exec(word ?? "");
    return at && { col: Number(at[1]), row: Number(at[2]) };
  }

  private put(mark: Mark): Line[] {
    this.known.set(mark.id, mark);
    return [{ type: "mark", mark }];
  }

  private drop(line: string, reason: string): Line[] {
    this.troubles.push({ line, reason, fixed: false });
    return [];
  }

  private fix(line: string, reason: string) {
    this.troubles.push({ line, reason, fixed: true });
  }

  private newId(wanted: string | undefined, text: string): string {
    const base = slug(wanted ?? "") || slug(text).slice(0, 24) || "m";
    let id = base;
    while (this.known.has(id)) id = `${base}_${++this.count}`;
    return id;
  }

  private pen(words: string[], fallback: Pen = "ink"): Pen {
    for (const w of words) {
      const k = w.toLowerCase();
      if ((PENS as readonly string[]).includes(k)) return k as Pen;
      if (PEN_NAMES[k]) return PEN_NAMES[k];
    }
    return fallback;
  }

  private shape(words: string[]): Shape {
    for (const w of words) {
      const k = w.toLowerCase();
      if ((SHAPES as readonly string[]).includes(k)) return k as Shape;
      if (SHAPE_NAMES[k]) return SHAPE_NAMES[k];
    }
    return "box";
  }

  /** The mark meant by a word: same id, same text, or the closest spelling. */
  private find(name: string | undefined, among?: (m: Mark) => boolean): string | null {
    if (!name) return null;
    const wanted = slug(name);
    const all = this.marks().filter((m) => !among || among(m)).reverse();
    const textOf = (m: Mark) => ("text" in m ? slug(m.text ?? "") : "");
    const exact = all.find((m) => m.id === name || m.id === wanted) ?? all.find((m) => textOf(m) === wanted);
    if (exact) return exact.id;
    // A bar or a point in a chart, and a row of a table by what stands in it.
    if (!among && wanted) for (const c of all) {
      if (c.kind === "chart" && c.form !== "dots") {
        const part = c.data.find((d) => slug(d.label) === wanted || `${c.id}.${slug(d.label)}` === name || slug(`${c.id} ${d.label}`) === wanted);
        if (part) return `${c.id}.${slug(part.label)}`;
      }
      if (c.kind === "row" && c.cells.some((x) => slug(x) === wanted)) return c.id;
    }
    if (!among) for (const c of all) {
      if (c.kind !== "mermaid") continue;
      const own = name.startsWith(`${c.id}.`) ? name.slice(c.id.length + 1) : name;
      const part = c.parts.find((p) => p.id === own) ?? c.parts.find((p) => slug(p.id) === slug(own) || slug(p.text) === slug(own));
      if (part) return `${c.id}.${part.id}`;
    }
    let best: string | null = null;
    let score = Math.max(1, Math.floor(wanted.length / 4)) + 1;
    for (const m of all)
      for (const candidate of [m.id, textOf(m)]) {
        const d = candidate ? distance(wanted, candidate) : Infinity;
        if (d < score) [best, score] = [m.id, d];
      }
    if (best) return best;
    if (wanted.length < 3) return null;
    return all.find((m) => m.id.includes(wanted) || textOf(m).includes(wanted))?.id ?? null;
  }

  /** Where the teacher imagines it. The board arranges diagrams by itself; this is only for arrows that name a cell. */
  private place(d: Diagram, wanted: Cell | null, id: string): Cell {
    const start = wanted ?? { col: 1, row: 1 };
    const col = clamp(start.col, 1, d.cols);
    const row = clamp(start.row, 1, d.rows);
    const free: Cell[] = [];
    for (let r = 1; r <= d.rows; r++)
      for (let c = 1; c <= d.cols; c++) if (!d.taken.has(`${c},${r}`)) free.push({ col: c, row: r });
    const far = (p: Cell) => Math.abs(p.col - col) + Math.abs(p.row - row) * 1.1;
    free.sort((a, b) => far(a) - far(b));
    const cell = free[0] ?? { col: 1, row: ++d.rows };
    d.taken.set(`${cell.col},${cell.row}`, id);
    return cell;
  }

  private command(line: string): Line[] {
    const m = /^@\s*([\p{L}_-]+)\s*(.*)$/u.exec(line);
    if (!m) return this.drop(line, "not a command");
    const name = m[1]!.toLowerCase();
    const rest = m[2]!;
    const { texts, words } = split(rest);
    const text = texts[0] ?? "";
    // Many models leave the quotes out when a command takes only a text.
    const loose = text || rest.trim();

    switch (name) {
      case "ask":
        return loose ? [{ type: "ask", text: loose }] : this.drop(line, "empty question");
      case "search":
      case "material":
      case "calculate":
      case "recall":
        return loose ? [{ type: "tool", name, query: loose }] : this.drop(line, "empty query");
      case "panel": {
        // After an interruption the teacher goes on where it was. The same title again means the same panel.
        const open = this.marks().filter((x) => x.kind === "panel").at(-1);
        if (loose && open?.kind === "panel" && slug(open.text) === slug(loose)) { this.fix(line, "this panel is open already"); return []; }
        // What comes now belongs to this panel, not to the diagram of the one before.
        if (loose) this.last = {};
        return loose ? this.put({ kind: "panel", id: this.newId(texts.length ? words[0] : undefined, loose), text: loose }) : this.drop(line, "panel without a title");
      }
      case "heading":
      case "note":
      case "bullet": {
        const value = text || words.filter((w) => !(PENS as readonly string[]).includes(w)).join(" ");
        if (!value) return this.drop(line, `${name} without text`);
        const id = this.newId(texts.length ? words.find((w) => this.pen([w], "ink") === "ink" && w !== "ink") : undefined, value);
        return this.put({ kind: name, id, text: value, pen: this.pen(words) });
      }
      case "term":
      case "fact": {
        const [what, means] = texts.length > 1 ? [texts[0]!, texts[1]!] : loose.split(/\s*[|=:]\s*/).map((s) => s.trim()) as [string, string?];
        if (!what || !means) return what ? this.command(`@bullet "${what}"`) : this.drop(line, `${name} without text`);
        // Somebody wrote a sentence where a number belongs.
        if (name === "fact" && what.length > 18) return this.command(`@bullet "${what}: ${means}"`);
        if (name === "fact" && !/\p{N}/u.test(what)) return this.command(`@term "${what}" "${means}"`);
        return this.put({ kind: name, id: this.newId(texts.length > 1 ? words.find((w) => this.pen([w], "ink") === "ink" && w !== "ink") : undefined, what), text: name === "fact" ? short(what) : what, means, pen: this.pen(texts.length > 1 ? words : [], "peacock") });
      }
      case "original": {
        // "@original p3_1", "@original "Figure 2"": a figure as it is printed in the document.
        const f = this.book?.figure(words[0] ?? "") ?? this.book?.figure(text) ?? this.book?.figure(rest.replace(/"[^"]*"?/g, " "));
        if (!f) return this.drop(line, "no such figure in the document");
        if (this.marks().some((x) => x.kind === "picture" && x.of?.figure === f.id && x.of.material === f.of)) { this.fix(line, "this figure is on the board already"); return []; }
        const caption = texts.find((t) => t.length > 2 && !/^p\d+_\d+$/.test(t) && !/^\W*fig(ure)?\W*\d+\W*((from|on|of)\W+(the\W+)?(page|document|paper).*)?$/i.test(t)) ?? f.caption.replace(/^(fig(ure)?\.?|चित्र|आकृति)\s*[\d.]+\s*[:.\-–]?\s*/i, "");
        return this.put({ kind: "picture", id: this.newId(undefined, f.id), query: "", text: caption.slice(0, 70) || `Page ${f.page}`, of: { material: f.of, figure: f.id, page: f.page } });
      }
      case "quote": {
        const q = this.book?.quote(texts.length ? texts.reduce((a, b) => (b.length > a.length ? b : a)) : rest.replace(/\s+\d+\s*$/, ""));
        // Words that nobody wrote are not put into anybody's mouth.
        if (!q) return this.drop(line, "these words do not stand in the document");
        const sentence = q.text.length > 300 ? /^.{80,300}?[.!?।](?=\s)/s.exec(q.text)?.[0] ?? `${q.text.slice(0, 280).replace(/\s\S*$/, "")} …` : q.text;
        if (this.marks().some((x) => x.kind === "quote" && x.text === sentence)) { this.fix(line, "this is quoted already"); return []; }
        return this.put({ kind: "quote", id: this.newId(undefined, "quote"), text: sentence, source: q.source, ...(q.page && { page: q.page }) });
      }
      case "data": {
        const form = (["bar", "line", "share", "dots", "table", "fact"] as const).find((f) => f === words[0]?.toLowerCase()) ?? (/^(pie|donut)$/i.test(words[0] ?? "") ? "share" : /^(scatter|points)$/i.test(words[0] ?? "") ? "dots" : /^(rows)$/i.test(words[0] ?? "") ? "table" : /^(number)$/i.test(words[0] ?? "") ? "fact" : /^(charts?|graph|plot|column|columns|bars)$/i.test(words[0] ?? "") ? (/\bby\s+("?date|day|month|quarter|year)/i.test(rest) ? "line" : "bar") : null);
        if (!form) return this.drop(line, "data without a form");
        const ask = rest.replace(/^\s*\S+\s*/, "");
        // An id may stand before the title, as in a chart.
        const at = /^(?:[a-z]\w*\s+)?["“]([^"”]*)["”]\s*(.*)$/i.exec(ask);
        this.counted = { title: at?.[1]?.trim() ?? "", waits: false };
        if (form === "table" && this.book?.sheets.length && !(at ? at[2]! : ask).trim()) { this.counted.waits = true; return []; }
        const made = this.book?.draw(form, at?.[1]?.trim() ?? "", at ? at[2]! : ask) ?? "there is no table";
        if (typeof made === "string") return this.drop(line, made);
        if (made.kind === "fact") return this.put({ kind: "fact", id: this.newId(undefined, made.means), text: made.value, means: made.means, pen: "peacock" });
        if (made.kind === "chart") return this.put({ ...made, id: this.newId(undefined, made.text) });
        const id = this.newId(undefined, "rows");
        this.last.table = id;
        return [...this.put({ kind: "table", id, head: made.head }), ...made.rows.flatMap((cells) => this.put({ kind: "row", id: this.newId(undefined, `${id}_row`), table: id, cells }))];
      }
      case "ready": {
        const marks = this.ready;
        this.ready = [];
        return marks.flatMap((m) => {
          // Something else may have taken its name meanwhile.
          const same = this.marks().find((x) => x.id === m.id);
          if (same?.kind === m.kind) return [];
          if (this.known.has(m.id) && m.kind !== "row") m = { ...m, id: this.newId(undefined, m.id) };
          if (m.kind === "table") this.last.table = m.id;
          return this.put(m);
        });
      }
      case "math": {
        const tex = toTex(loose.replace(/^\$+|\$+$/g, "").trim());
        return tex ? this.put({ kind: "math", id: this.newId(undefined, `eq${this.count + 1}`), tex, pen: "ink" }) : this.drop(line, "empty formula");
      }
      case "code":
        this.code = { id: this.newId(words[0], "code"), lines: [] };
        return [];
      case "mermaid":
      case "flow":
        this.code = { id: this.newId(texts.length ? words[0] : undefined, loose || "chart").replace(/\./g, "_"), lines: [], title: text || (words.length > 1 ? loose : ""), chart: true };
        return [];
      case "chart": {
        const form = /\b(bars?|columns?)\b/i.test(words.join(" ")) ? "bar" : /\b(lines?|curve)\b/i.test(words.join(" ")) ? "line" : /\b(share|pie|donut|doughnut)\b/i.test(words.join(" ")) ? "share" : null;
        // Many call a diagram a chart.
        if (!form) return this.command(line.replace(/^@\s*chart/i, "@mermaid"));
        const own = words.find((w) => !/^(bars?|columns?|lines?|curve|share|pie|donut|doughnut)$/i.test(w));
        this.code = { id: this.newId(own, text || "chart").replace(/\./g, "_"), lines: [], title: text, data: { form, unit: texts[1] ?? "" } };
        return [];
      }
      case "make": {
        const what = /note|summary/i.test(rest) ? "notes" : /card/i.test(rest) ? "cards" : /quiz|test|question/i.test(rest) ? "quiz" : /podcast|audio/i.test(rest) ? "podcast" : null;
        return what ? [{ type: "make", what }] : this.drop(line, "nothing to make");
      }
      case "write":
      case "text":
        this.code = { id: this.newId(texts.length ? words[0] : undefined, loose || "text"), lines: [], title: loose };
        return [];
      case "divider":
        return this.put({ kind: "divider", id: this.newId(undefined, `divider${++this.count}`) });
      case "table": {
        // A name may stand before the columns, or alone: then the first row has the names of the columns.
        const after = texts.length === 1 ? rest.slice(rest.search(/["“][^"”]*["”]/)).replace(/^["“][^"”]*["”]/, "") : "";
        const head = texts.length > 1 ? texts : (after.includes("|") ? after : loose).split("|").map((s) => s.trim()).filter(Boolean);
        this.headless = head.length === 1;
        if (this.headless) return [];
        if (!head.length) return this.drop(line, "table without columns");
        const id = this.newId(texts.length ? words[0] : undefined, "table");
        this.last.table = id;
        return this.put({ kind: "table", id, head: head.slice(0, 5) });
      }
      case "row": {
        if (this.headless) { this.headless = false; return this.command(`@table ${texts.length > 1 ? texts.map((t) => `"${t}"`).join(" ") : loose}`); }
        const table = this.last.table;
        const mark = table ? this.known.get(table) : undefined;
        if (mark?.kind !== "table") return this.drop(line, "row without a table");
        const cells = texts.length > 1 ? texts : loose.split("|").map((s) => s.trim());
        while (cells.length < mark.head.length) cells.push("");
        return this.put({ kind: "row", id: this.newId(undefined, `${table}_row`), table: mark.id, cells: cells.slice(0, mark.head.length) });
      }
      case "diagram": {
        const size = /(\d+)\s*[x×*]\s*(\d+)/i.exec(rest.replace(/"[^"]*"?/g, " "));
        const cols = clamp(Number(size?.[1] ?? 3), 1, 5);
        const rows = clamp(Number(size?.[2] ?? 3), 1, 5);
        const id = this.newId(words.find((w) => !/^\d+[x×*]\d+$/i.test(w)), text || "diagram");
        this.diagrams.set(id, { cols, rows, taken: new Map() });
        this.last.diagram = id;
        return this.put({ kind: "diagram", id, cols, rows, text });
      }
      case "node": {
        const before: Line[] = [];
        if (!this.last.diagram) {
          // Models forget to announce the diagram. It gets the usual size.
          this.fix(line, "node without a diagram");
          before.push(...this.command("@diagram 4x3"));
        }
        const diagram = this.last.diagram!;
        const d = this.diagrams.get(diagram)!;
        const at = words.map((w) => /^\(?(\d+),(\d+)\)?$/.exec(w)).find(Boolean);
        const wanted = at ? { col: Number(at[1]), row: Number(at[2]) } : null;
        const first = words[0] && !/^\(?\d+,\d+\)?$/.test(words[0]) ? words[0] : undefined;
        const label = text || first?.replace(/_/g, " ") || "";
        if (!label) return [...before, ...this.drop(line, "node without a name")];
        const id = this.newId(first, label);
        const cell = this.place(d, wanted, id);
        const looks = words.slice(first ? 1 : 0);
        return [...before, ...this.put({ kind: "node", id, diagram, text: label, cell, shape: this.shape(looks), pen: this.pen(looks), ...icon(looks), ...(looks.some((w) => /^(big|main)$/i.test(w)) && { big: true as const }) })];
      }
      case "edge":
      case "arrow": {
        const names = words.filter((w) => !/^(-+>?|→|to|dashed|dotted)$/i.test(w));
        const nodes = (x: Mark) => x.kind === "node";
        const ends = [names[0], names[1]].map((w) => this.cellOf(w));
        const both = !!ends[0] && !!ends[1];
        const before: Line[] = [];
        const end = (i: 0 | 1): string | null => {
          const cell = ends[i];
          if (!cell) {
            // The same thing may stand in an earlier diagram too. The arrow belongs to the open one.
            const wanted = slug(names[i] ?? "");
            const here = wanted && this.marks().find((m) => m.kind === "node" && m.diagram === this.last.diagram && (m.id === wanted || slug(m.text) === wanted || m.id.replace(/_\d+$/, "") === wanted));
            return here ? here.id : this.find(names[i], name === "edge" ? nodes : undefined);
          }
          const { diagram } = this.last, d = diagram && this.diagrams.get(diagram);
          if (!d) return null;
          const there = [...this.known.values()].find((m) => m.kind === "node" && m.diagram === diagram && m.cell.col === cell.col && m.cell.row === cell.row);
          // Between two cells: the things that stand there. From a thing to a free cell: what the arrow says goes there.
          if (there) return both ? there.id : null;
          if (both || !text) return null;
          this.fix(line, "arrow into an empty cell");
          before.push(...this.command(`@node "${text}" ${cell.col},${cell.row} plain`));
          const made = before.at(-1);
          return made?.type === "mark" ? made.mark.id : null;
        };
        const [from, to] = [end(0), end(1)];
        if (!from || !to || from === to) return this.drop(line, "unknown start or end");
        if (from !== names[0] || to !== names[1]) this.fix(line, "name corrected");
        const pen = this.pen(names.slice(2));
        const id = this.newId(undefined, `${from}_${to}`);
        const a = this.known.get(from)!;
        const b = this.known.get(to)!;
        if (a.kind === "node" && b.kind === "node" && a.diagram === b.diagram)
          return [...before, ...this.put({ kind: "edge", id, diagram: a.diagram, from, to, text: before.length ? "" : text, pen, dashed: /\b(dashed|dotted)\b/i.test(words.join(" ")) })];
        return [...before, ...this.put({ kind: "arrow", id, from, to, text: before.length ? "" : text, pen })];
      }
      case "cycle":
      case "timeline": {
        const n = clamp(Number(words.find((w) => /^\d+$/.test(w)) ?? 4), 2, name === "cycle" ? 6 : 7);
        this.growing = true;
        const id = this.newId(words.find((w) => !/^\d+$/.test(w)), text || name);
        this.last[name] = id;
        this.order.set(id, 0);
        return this.put(name === "cycle" ? { kind: "cycle", id, text, steps: n } : { kind: "timeline", id, text, events: n });
      }
      case "step":
      case "event": {
        const parent = name === "step" ? this.last.cycle : this.last.timeline;
        const mark = parent ? this.known.get(parent) : undefined;
        if (!parent || !mark) return this.drop(line, `${name} without its ${name === "step" ? "cycle" : "timeline"}`);
        const index = this.order.get(parent) ?? 0;
        const room = this.growing ? (name === "step" ? 6 : 7) : mark.kind === "cycle" ? mark.steps : mark.kind === "timeline" ? mark.events : 0;
        if (index >= room) return this.drop(line, `more than ${room}`);
        this.order.set(parent, index + 1);
        if (name === "step") {
          const label = text || words.join(" ");
          if (!label) return this.drop(line, "step without text");
          return this.put({ kind: "step", id: this.newId(texts.length ? words.find((w) => !/^icon:/i.test(w) && !(PENS as readonly string[]).includes(w.toLowerCase())) : undefined, label), cycle: parent, text: label, index, pen: this.pen(words, "peacock"), ...icon(words) });
        }
        const [when, what] = texts.length > 1 ? [texts[0]!, texts[1]!] : [words[0] ?? "", text];
        if (!what) return this.drop(line, "event without text");
        return this.put({ kind: "event", id: this.newId(undefined, what), timeline: parent, when, text: what, index, pen: this.pen(words, "peacock") });
      }
      case "plot": {
        const range = /(-?\d+(?:\.\d+)?)\s*(?:\.\.|to)\s*(-?\d+(?:\.\d+)?)/.exec(rest);
        const [from, to] = [Number(range?.[1] ?? -5), Number(range?.[2] ?? 5)];
        if (!text) return this.drop(line, "plot without a function");
        return this.put({ kind: "plot", id: this.newId(words.find((w) => /^[a-z]\w*$/i.test(w) && w !== "to" && this.pen([w], "ink") === "ink"), "plot"), fn: text, from: Math.min(from, to), to: from === to ? from + 1 : Math.max(from, to), text: texts[1] ?? "", pen: this.pen(words, "peacock") });
      }
      case "figure":
      case "sketch": {
        if (!loose) return this.drop(line, "figure without a description");
        // Models mix up the two texts. The long one says what to build, the short one is the caption.
        const [brief, caption] = texts[1] && texts[1].length > loose.length ? [texts[1], loose] : [loose, texts[1]];
        return this.put({ kind: "sketch", id: this.newId(texts.length ? words[0] : undefined, "figure"), brief, ...(caption && { text: caption }) });
      }
      case "picture":
      case "photo":
      case "image":
        if (loose && this.marks().some((m) => m.kind === "picture" && slug(m.query) === slug(loose))) { this.fix(line, "this picture is on the board already"); return []; }
        return loose ? this.put({ kind: "picture", id: this.newId(texts.length ? words[0] : undefined, "picture"), query: loose, text: texts[1] ?? loose }) : this.drop(line, "picture without a description");
      case "circle":
      case "box":
      case "underline":
      case "highlight":
      case "strike":
      case "point": {
        const wanted = words[0] ?? text;
        const target = this.find(wanted);
        if (!target) return this.drop(line, "nothing with that name on the board");
        if (target !== wanted) this.fix(line, "name corrected");
        if (this.marks().some((m) => m.kind === name && m.target === target)) { this.fix(line, "this is marked already"); return []; }
        const pen = this.pen(words.slice(1), name === "highlight" ? "turmeric" : "sindoor");
        return this.put({ kind: name, id: this.newId(undefined, `${name}_${target}`), target, pen });
      }
      case "notes": {
        const all = rest.toLowerCase();
        const words = /\bmix|both/.test(all) ? "mix" : /english/.test(all) ? "english" : /voice|spoken|same/.test(all) ? "voice" : null;
        const notes = /full|sentence/.test(all) ? "full" : /exam/.test(all) ? "exam" : /point|short/.test(all) ? "points" : null;
        const look = /picture|diagram|visual/.test(all) ? "pictures" : /more words|more text|text/.test(all) ? "words" : /balanced/.test(all) ? "balanced" : null;
        return words || notes || look ? [{ type: "style", words, notes, ...(look && { look }) }] : this.drop(line, "unknown kind of notes");
      }
      case "end":
        return [];
      default:
        return this.drop(line, "unknown command");
    }
  }
}
