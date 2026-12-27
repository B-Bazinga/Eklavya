import type { Line, Mark } from "./types";

type Of<K extends Mark["kind"]> = Extract<Mark, { kind: K }>;
type Whole = Of<"diagram"> | Of<"cycle"> | Of<"timeline"> | Of<"table"> | Of<"mermaid">;
type Part = Of<"node"> | Of<"edge"> | Of<"step"> | Of<"event"> | Of<"row"> | Of<"show">;

const WHOLE = new Set(["diagram", "cycle", "timeline", "table", "mermaid"]);
const PART = new Set(["node", "edge", "step", "event", "row", "show"]);
const wholeOf = (m: Part) => (m.kind === "node" || m.kind === "edge" || m.kind === "show" ? m.diagram : m.kind === "step" ? m.cycle : m.kind === "event" ? m.timeline : m.table);

/** Tells every diagram which parts it has, where that is not known yet: in lessons from before version 0.8, and in written scripts. */
export function withParts(marks: Mark[]): Mark[] {
  return marks.map((m) => (m.kind === "table" && !m.rows ? { ...m, rows: marks.flatMap((r) => (r.kind === "row" && r.table === m.id ? [r.cells] : [])) } : m.kind !== "diagram" || m.nodes ? m : {
    ...m,
    nodes: marks.filter((n): n is Of<"node"> => n.kind === "node" && n.diagram === m.id),
    edges: marks.filter((n): n is Of<"edge"> => n.kind === "edge" && n.diagram === m.id),
  }));
}

const flat = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim()} `;
/** The beginnings of words by which a sentence shows that it talks about something. */
const signs = (...names: (string | undefined)[]) => [...new Set(names.flatMap((n) => flat(n ?? "").trim().split(" ")).filter((w) => w.length > 2).map((w) => ` ${w.length > 5 ? w.slice(0, -2) : w}`))];

type Piece = { say: Line | null; said: string; marks: Mark[] };
/** Most new things that appear with one sentence. */
const MOST = 2;

/**
 * Stands between what the teacher writes and what is played. Models write one
 * sentence, then a whole diagram, then the rest of the explanation. Or they
 * write everything they say, and after it everything they draw. Here the marks
 * move to the sentences that talk about them. A turn is
 * written within about a second, so waiting for the end of a diagram costs no
 * time that anybody can hear: the first sentence never waits.
 */
export class Spreader {
  private held: Line[] | null = null;
  private whole: Whole | null = null;
  private last = "";
  private spoken = false;

  take(line: Line): Line[] {
    const whole = line.type === "mark" && WHOLE.has(line.mark.kind);
    if (whole && this.whole) {
      return [...this.end(), ...this.take(line)];
    }
    if (whole) {
      this.whole = (line as { mark: Whole }).mark;
      (this.held ??= []).push(line);
      // The things of a mermaid diagram appear one by one, each with the sentence about it.
      const chart = this.whole;
      if (chart.kind === "mermaid") for (const p of chart.parts) this.held.push({ type: "mark", mark: { kind: "show", id: `${chart.id}.${p.id}`, diagram: chart.id, part: p.id, text: p.text } });
      return [];
    }
    if (!this.held && (!this.spoken || (line.type === "mark" && line.mark.kind === "panel") || line.type !== "say" && line.type !== "mark")) return this.pass(line);
    this.held ??= [];
    if (line.type === "ask") {
      // Models like to say a question and then to ask it. Heard once is enough, and the longer one sounds better.
      const i = this.held.findLastIndex((l) => l.type === "say"), before = this.held[i];
      if (before?.type === "say" && /[?？]\s*$/.test(before.text)) {
        const words = (s: string) => [...new Set(s.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean))];
        const [a, b] = [words(before.text), words(line.text)], [few, many] = a.length < b.length ? [a, b] : [b, a];
        if (few.length > 2 && few.filter((w) => many.includes(w)).length / few.length > 0.7) { this.held.splice(i, 1); line = { ...line, text: a.length > b.length ? before.text : line.text }; }
      }
    }
    if (line.type === "tool" || line.type === "ask" || (line.type === "mark" && line.mark.kind === "panel")) return [...this.end(), ...this.pass(line)];
    // Somebody is waiting for the first words.
    if (line.type === "say" && !this.spoken) return this.pass(line);
    this.held.push(line);
    return [];
  }

  /** Gives out what was kept. */
  end(): Line[] {
    const { held, whole } = this;
    this.held = this.whole = null;
    if (!held) return [];
    const pieces: Piece[] = [{ say: null, said: flat(this.last), marks: [] }];
    for (const l of held) {
      if (l.type === "say") { pieces.push({ say: l, said: flat(l.text), marks: [] }); this.last = l.text; }
      else if (l.type === "mark") pieces.at(-1)!.marks.push(l.mark);
    }
    if (whole) this.order(whole, pieces);
    else {
      const all = pieces.map((p) => p.marks);
      for (const p of pieces) p.marks = [];
      all.forEach((marks, i) => { for (const [m, to] of this.loose(marks, i, all, pieces)) pieces[to]!.marks.push(m); });
    }
    return pieces.flatMap((p): Line[] => [...(p.say ? [p.say] : []), ...p.marks.map((mark) => ({ type: "mark" as const, mark }))]);
  }

  private pass(line: Line): Line[] {
    if (line.type === "say") { this.last = line.text; this.spoken = true; }
    return [line];
  }

  /** Notes that were written after several silent sentences go back to them, and many at once go on to the silent ones after them. */
  private loose(marks: Mark[], i: number, all: Mark[][], pieces: Piece[]): [Mark, number][] {
    let from = i;
    while (from > 0 && !all[from - 1]!.length) from--;
    const back = i - from >= 2;
    let last = i;
    if (!back) { from = i; if (marks.length > 1) while (last < i + marks.length - 1 && last + 1 < all.length && !all[last + 1]!.length) last++; }
    if (from === last) return marks.map((m) => [m, i]);
    let before = from;
    return marks.map((m, k) => {
      const names = signs("text" in m ? m.text : "").filter((s) => s.length > 4);
      const even = from + Math.floor(((back ? k + 1 : k) * (last - from + (back ? 0 : 1))) / marks.length);
      // A note belongs to the sentence that shares most words with it.
      const score = pieces.map((p, n) => (n < before || n > last ? 0 : names.filter((s) => p.said.includes(s)).length));
      const best = Math.max(0, ...score);
      before = best > 0 ? score.indexOf(best) : Math.max(before, Math.min(even, last));
      return [m, before];
    });
  }

  private order(whole: Whole, pieces: Piece[]) {
    const mine = (m: Mark): m is Part => PART.has(m.kind) && wholeOf(m as Part) === whole.id;
    const written = new Map<Part, number>();
    pieces.forEach((p, i) => { for (const m of p.marks) if (mine(m)) written.set(m, i); });
    const parts = [...written.keys()];
    const nodes = parts.filter((m) => m.kind === "node" || m.kind === "show");
    const edges = parts.filter((m) => m.kind === "edge");
    if (whole.kind === "diagram") Object.assign(whole, { nodes: nodes.filter((n) => n.kind === "node"), edges });
    if (whole.kind === "table") whole.rows = parts.flatMap((m) => (m.kind === "row" ? [m.cells] : []));
    const net = whole.kind === "diagram" || whole.kind === "mermaid";
    // The number that was announced is often wrong.
    if (whole.kind === "cycle" && parts.length > 1) whole.steps = parts.length;
    if (whole.kind === "timeline" && parts.length > 1) whole.events = parts.length;

    const at = new Map<string, number>();
    const load = pieces.map(() => 0);
    const put = (m: Mark, i: number) => { at.set(m.id, i); if (m.kind !== "edge") load[i]!++; };
    const mentioned = (names: string[], from = 0) => { const all = signs(...names); return pieces.findIndex((p, i) => i >= from && all.some((s) => p.said.includes(s))); };
    const things = net ? nodes : parts;
    const most = Math.max(pieces.length > things.length ? 1 : MOST, Math.ceil(things.length / pieces.length));
    if (net) {
      for (const n of nodes) { const i = mentioned([n.text, n.kind === "show" ? n.part : n.id]); if (i >= 0 && load[i]! < most + 1) put(n, i); }
      for (const n of nodes) {
        if (at.has(n.id)) continue;
        const from = written.get(n)!;
        // The next sentence with room for it, or one before.
        let i = load.findIndex((l, k) => k >= from && l < most);
        if (i < 0) i = load.findLastIndex((l) => l < most);
        put(n, i < 0 ? from : i);
      }
    } else {
      // These come one after another.
      let before = 0;
      things.forEach((m, k) => {
        const i = mentioned(m.kind === "row" ? [m.cells[0] ?? ""] : m.kind === "event" ? [m.when, m.text] : "text" in m ? [m.text] : [], before);
        const even = Math.floor((k * pieces.length) / things.length);
        before = i >= 0 && i <= even + 2 ? i : Math.max(before, Math.min(even, pieces.length - 1));
        put(m, before);
      });
    }
    // An arrow comes when both of its ends are there.
    for (const e of edges) put(e, Math.max(at.get(e.from) ?? 0, at.get(e.to) ?? 0));
    const first = parts.length ? Math.min(...parts.map((m) => at.get(m.id)!)) : pieces.findIndex((p) => p.marks.includes(whole));

    const rest = pieces.map((p) => p.marks.filter((m) => m !== whole && !mine(m)));
    pieces.forEach((p, i) => { p.marks = [...(i === first ? [whole] : []), ...parts.filter((m) => at.get(m.id) === i)]; });
    rest.forEach((marks, i) => {
      for (const [m, i0] of this.loose(marks, i, rest, pieces)) {
        // What points at something comes after it.
        const ends = "target" in m ? [m.target] : m.kind === "arrow" ? [m.from, m.to] : [];
        const to = Math.max(i0, ...ends.map((e) => (e === whole.id ? first : at.get(e) ?? 0)));
        pieces[to]!.marks.push(m);
        at.set(m.id, to);
      }
    });
  }
}

/** The same for a script that is there already. */
export function spread(lines: Line[]): Line[] {
  const s = new Spreader();
  return [...lines.flatMap((l) => s.take(l)), ...s.end()];
}
