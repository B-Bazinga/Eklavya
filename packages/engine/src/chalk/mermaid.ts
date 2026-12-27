import { PENS } from "./types";

/** One thing in a flow chart, under the name it has in the source. */
export type Part = { id: string; text: string };
export type Chart = {
  /** Source that mermaid can read. */
  source: string;
  kind: string;
  /** The things in a flow chart, in the order in which they were written. Other kinds of diagrams have none. */
  parts: Part[];
  links: { from: string; to: string }[];
};

const KINDS = ["sequenceDiagram", "classDiagram", "stateDiagram-v2", "stateDiagram", "erDiagram", "mindmap", "timeline", "pie", "quadrantChart", "gantt", "journey", "xychart-beta", "xychart", "block-beta", "gitGraph"];
/** Brackets of the shapes, the longest first. */
const SHAPES: [string, string][] = [["(((", ")))"], ["((", "))"], ["([", "])"], ["[[", "]]"], ["[(", ")]"], ["{{", "}}"], ["[/", "/]"], ["[\\", "\\]"], ["[", "]"], ["(", ")"], ["{", "}"], [">", "]"]];
const PEN: Record<string, string> = { green: "leaf", red: "sindoor", yellow: "turmeric", orange: "turmeric", gold: "turmeric", blue: "peacock", teal: "peacock", purple: "jamun", violet: "jamun" };
/** Words that mean something to mermaid. */
const TAKEN = new Set(["end", "graph", "flowchart", "subgraph", "style", "class", "click", "default", "direction", "linkstyle", "classdef"]);

const clean = (s: string) => s.trim().replace(/^["“`']([\s\S]*)["”`']$/, "$1").replace(/^["“](?=[^"”]*$)/, "").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, "").replace(/\*\*|__|\$/g, "").replace(/\s+/g, " ").trim();
const quoted = (s: string) => `"${s.replace(/"/g, "'").replace(/#(?!\w+;)/g, "＃")}"`;

type Node = { id: string; text: string | null; open: string; close: string; pen: string };

/** Reads one statement of a flow chart: things, and the arrows between them. */
class Reader {
  private i = 0;
  constructor(private s: string) {}
  private space() { while (/\s/.test(this.s[this.i] ?? "")) this.i++; }
  get done() { this.space(); return this.i >= this.s.length; }

  node(): Node | null {
    this.space();
    const m = /^[\p{L}\p{M}\p{N}_.]+(?:-[\p{L}\p{N}_]+)*/u.exec(this.s.slice(this.i));
    if (!m) return null;
    this.i += m[0].length;
    const n: Node = { id: m[0], text: null, open: "[", close: "]", pen: "" };
    // A space before the bracket is a mistake that is easy to understand.
    const gap = /^\s*(?=[[({])/.exec(this.s.slice(this.i));
    if (gap) this.i += gap[0].length;
    const shape = SHAPES.find(([open]) => this.s.startsWith(open, this.i));
    if (shape) {
      const [open, close] = shape;
      const from = this.i + open.length;
      const text = /^\s*["“]/.test(this.s.slice(from));
      let end = text ? this.s.indexOf(close, Math.max(from, this.s.slice(from + 1).search(/["”]\s*[\])}/\\]/) + from + 1)) : this.close(from, open, close);
      if (end < 0) end = this.s.length;
      n.text = clean(this.s.slice(from, end));
      this.i = Math.min(this.s.length, end + close.length);
      [n.open, n.close] = [open, close];
    }
    const cls = /^\s*:{2,}\s*([\w-]+)/.exec(this.s.slice(this.i));
    if (cls) { this.i += cls[0].length; const k = cls[1]!.toLowerCase(); n.pen = PEN[k] ?? k; }
    return n;
  }

  /** Where a bracket closes that may hold brackets of the same kind. */
  private close(from: number, open: string, close: string) {
    if (open.length > 1) return this.s.indexOf(close, from);
    let depth = 0;
    for (let i = from; i < this.s.length; i++) {
      if (this.s[i] === open) depth++;
      else if (this.s[i] === close && depth-- === 0) return i;
    }
    return -1;
  }

  and() { this.space(); if (this.s[this.i] !== "&") return false; this.i++; return true; }

  link(): { arrow: string; text: string } | null {
    this.space();
    const rest = this.s.slice(this.i);
    const m = /^(<?(?:-\.+->?|={2,}>?|-{2,}[>ox]?|~{3,}|→|->))\s*\|([^|]*)\|/.exec(rest)
      ?? /^(<?(?:--|==|-\.))\s*(["“]?[^-=.>|\s"“][^>|]*?["”]?)\s*(-{2,}>?|={2,}>?|\.+->?)/.exec(rest)
      ?? /^(<?(?:-\.+->?|={2,}>?|-{2,}[>ox]?|~{3,}|→|->))/.exec(rest);
    if (!m) return null;
    this.i += m[0].length;
    const dotted = /\./.test(m[1]!), open = m[3] ? !m[3].includes(">") : /^(-{2,}|={2,}|-\.+-?|~+)$/.test(m[1]!);
    const both = m[1]!.startsWith("<");
    return { arrow: `${both ? "<" : ""}${dotted ? (open ? "-.-" : "-.->") : /=/.test(m[1]!) ? (open ? "===" : "==>") : open ? "---" : "-->"}`, text: clean(m[2] ?? "") };
  }
}

/** Makes something that surely can be drawn from what a model wrote. null: there is nothing in it. */
export function mend(source: string): Chart | null {
  const lines = source.replace(/\r/g, "").split("\n").map((l) => l.replace(/%%.*$/, "").replace(/;\s*$/, "")).filter((l) => l.trim() && !/^\s*(```|mermaid\s*$|title\s*:|---\s*$)/.test(l));
  if (!lines.length) return null;
  const first = lines[0]!.trim();
  const other = KINDS.find((k) => first.startsWith(k));
  if (other) return lines.length > 1 ? { source: lines.join("\n"), kind: other, parts: [], links: [] } : null;

  const head = /^(?:flowchart|graph)\b\s*(TB|TD|BT|LR|RL)?/i.exec(first);
  const direction = (head?.[1] ?? "TD").toUpperCase().replace("TB", "TD");
  if (head) lines[0] = first.slice(head[0].length);
  const nodes = new Map<string, Node>();
  const links: Chart["links"] = [];
  const out: string[] = [];
  let groups = 0, depth = 0;
  const name = (id: string) => (TAKEN.has(id.toLowerCase()) ? `${id}_` : id).replace(/[.-]/g, "_");
  const know = (n: Node): string => {
    const id = name(n.id), before = nodes.get(id);
    if (!before) nodes.set(id, { ...n, id });
    else {
      if (n.text !== null) Object.assign(before, { text: n.text, open: n.open, close: n.close });
      if (n.pen) before.pen = n.pen;
    }
    return id;
  };

  for (const raw of lines.flatMap((l) => l.split(/;\s*/))) {
    const line = raw.trim();
    if (!line || /^(style|classDef|click|linkStyle|accTitle|accDescr)\b/.test(line)) continue;
    const cls = /^class\s+([\w,\s]+?)\s+([\w-]+)$/.exec(line);
    if (cls) { for (const id of cls[1]!.split(/[,\s]+/)) { const n = nodes.get(name(id)); if (n) n.pen = PEN[cls[2]!.toLowerCase()] ?? cls[2]!.toLowerCase(); } continue; }
    const group = /^subgraph\s+(.*)$/i.exec(line);
    if (group) {
      const title = /[[(]\s*(.+?)\s*[\])]\s*$/.exec(group[1]!)?.[1] ?? group[1]!;
      out.push(`subgraph group${++groups}[${quoted(clean(title))}]`);
      depth++;
      continue;
    }
    if (/^end$/i.test(line)) { if (depth) { out.push("end"); depth--; } continue; }
    if (/^direction\s+(TB|TD|BT|LR|RL)$/i.test(line)) { if (depth) out.push(line); continue; }
    const r = new Reader(line);
    const side = () => { const all: string[] = []; do { const n = r.node(); if (!n) break; all.push(know(n)); } while (r.and()); return all; };
    let from = side();
    if (!from.length) continue;
    if (r.done) { out.push(from.join(" & ")); continue; }
    while (!r.done) {
      const l = r.link();
      if (!l) break;
      const to = side();
      if (!to.length) break;
      for (const a of from) for (const b of to) {
        if (a === b || links.some((k) => k.from === a && k.to === b)) continue;
        links.push({ from: a, to: b });
        out.push(`${a} ${l.arrow}${l.text ? `|${quoted(l.text)}|` : ""} ${b}`);
      }
      from = to;
    }
  }
  while (depth--) out.push("end");
  if (!nodes.size) return null;
  const pen = (p: string) => ((PENS as readonly string[]).includes(p) || p === "main" ? `:::${p}` : "");
  const label = (n: Node) => n.text || n.id.replace(/_+/g, " ").trim();
  // Every thing is described once, before anything leads to it. Inside a group it is named again where it belongs.
  return {
    kind: "flowchart",
    source: [`flowchart ${direction}`, ...[...nodes.values()].map((n) => `${n.id}${n.open}${quoted(label(n))}${n.close}${pen(n.pen)}`), ...out].join("\n"),
    parts: [...nodes.values()].map((n) => ({ id: n.id, text: label(n) })),
    links,
  };
}
