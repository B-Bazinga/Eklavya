import type { Box, Point } from "./layout";

export type FlowNode = { id: string; w: number; h: number };
/** `w` and `h` are the size of what is written on the arrow, 0 when nothing is. */
export type FlowEdge = { id: string; from: string; to: string; w: number; h: number };
export type Flow = {
  w: number;
  h: number;
  nodes: Map<string, Box>;
  /** The line of an arrow, in one piece or, around its label, in two. It ends at the head. */
  edges: Map<string, { lines: Point[][]; label: Box | null }>;
};

const GAP = 34;
const ROW = 30;

type Link = { from: string; to: string };

/** On which level everything stands: what comes from something is below it. Arrows that lead back up are named. */
export function levels(ids: string[], links: Link[]): { level: Map<string, number>; back: Set<Link> } {
  const known = new Set(ids);
  const good = links.filter((l) => known.has(l.from) && known.has(l.to) && l.from !== l.to);
  const out = new Map(ids.map((id) => [id, good.filter((l) => l.from === id)]));
  const into = (id: string) => good.filter((l) => l.to === id && !back.has(l));
  const back = new Set<Link>();
  const state = new Map<string, 1 | 2>();
  const order: string[] = [];
  const visit = (id: string) => {
    state.set(id, 1);
    for (const l of out.get(id)!) {
      if (state.get(l.to) === 1) back.add(l);
      else if (!state.has(l.to)) visit(l.to);
    }
    state.set(id, 2);
    order.unshift(id);
  };
  // What nothing leads to is the beginning.
  for (const id of [...ids.filter((i) => !good.some((l) => l.to === i)), ...ids]) if (!state.has(id)) visit(id);
  const level = new Map<string, number>();
  for (const id of order) level.set(id, Math.max(0, ...into(id).map((l) => level.get(l.from)! + 1)));
  // What only leads to something deep down stands right above it, not at the very top.
  for (const id of [...order].reverse()) {
    const next = out.get(id)!.filter((l) => !back.has(l)).map((l) => level.get(l.to)!);
    if (next.length && !into(id).length) level.set(id, Math.min(...next) - 1);
  }
  return { level, back };
}

type Spot = { id: string; w: number; h: number; row: number; x: number; up: Spot[]; down: Spot[] };

const mean = (n: number[]) => n.reduce((a, b) => a + b, 0) / n.length;

/** Puts one row in order without overlaps, everything as near as possible to where it wants to be. */
function settle(row: Spot[], wish: (s: Spot) => number) {
  // Neighbours that push each other become one block, which stands in the middle of their wishes.
  type Block = { spots: Spot[]; w: number; sum: number };
  const at = (b: Block) => b.sum / b.spots.length;
  const blocks: Block[] = [];
  for (const s of row) {
    let b: Block = { spots: [s], w: s.w, sum: wish(s) - s.w / 2 };
    for (let last = blocks.at(-1); last && at(last) + last.w + GAP > at(b); last = blocks.at(-1)) {
      blocks.pop();
      const shift = last.w + GAP;
      b = { spots: [...last.spots, ...b.spots], w: shift + b.w, sum: last.sum + b.sum - shift * b.spots.length };
    }
    blocks.push(b);
  }
  for (const b of blocks) {
    let x = at(b);
    for (const s of b.spots) { s.x = x + s.w / 2; x += s.w + GAP; }
  }
}

function crossings(rows: Spot[][]): number {
  let n = 0;
  for (const row of rows) {
    const lines = row.flatMap((s, i) => s.down.map((d) => [i, rows[d.row]!.indexOf(d)] as const));
    lines.forEach((a, i) => lines.slice(i + 1).forEach((b) => { if ((a[0] - b[0]) * (a[1] - b[1]) < 0) n++; }));
  }
  return n;
}

/** Parts that hang together, from top to bottom. */
function arrange(nodes: FlowNode[], edges: FlowEdge[], width: number): Flow {
  const { level, back } = levels(nodes.map((n) => n.id), edges);
  // A level that is too wide goes on below. Its arrows find their way between the first ones.
  const wide: FlowNode[][] = [];
  const deepest = Math.max(...level.values());
  for (let l = 0; l <= deepest; l++) {
    let row: FlowNode[] = [];
    for (const n of nodes.filter((m) => level.get(m.id) === l)) {
      if (row.length && [...row, n].reduce((a, b) => a + b.w + GAP, -GAP) > width) { wide.push(row); row = []; }
      row.push(n);
    }
    wide.push(row);
  }
  const rows: Spot[][] = Array.from({ length: wide.length * 2 - 1 }, () => []);
  const spots = new Map<string, Spot>();
  wide.forEach((row, i) => row.forEach((n) => { const s: Spot = { ...n, row: i * 2, x: 0, up: [], down: [] }; spots.set(n.id, s); rows[i * 2]!.push(s); }));
  // An arrow takes a place in every row that it passes. In the first row between, its label stands in its way.
  const ways = new Map<string, { spots: Spot[]; label: Spot | null; up: boolean }>();
  for (const e of edges) {
    let [a, b] = [spots.get(e.from), spots.get(e.to)];
    if (!a || !b || a === b || a.row === b.row) continue;
    const up = back.has(e) || a.row > b.row;
    if (up) [a, b] = [b, a];
    const way = [a];
    // Where many come together the label stands near its beginning, else near its end.
    const labelled = up ? b.row - 1 : edges.filter((o) => o.to === e.to).length > 1 ? a.row + 1 : b.row - 1;
    let label: Spot | null = null;
    for (let r = a.row + 1; r < b.row; r++) {
      const mine = r === labelled && e.w > 0;
      const s: Spot = { id: `${e.id}/${r}`, w: mine ? e.w : 8, h: mine ? e.h : 0, row: r, x: 0, up: [], down: [] };
      if (mine) label = s;
      rows[r]!.push(s);
      way.push(s);
    }
    way.push(b);
    way.slice(1).forEach((s, i) => { way[i]!.down.push(s); s.up.push(way[i]!); });
    ways.set(e.id, { spots: way, label, up });
  }

  // Order within the rows: everything stands below what it comes from, and the order with the fewest crossings stays.
  let best = rows.map((r) => [...r]);
  let least = crossings(rows);
  for (let turn = 0; turn < 8 && least; turn++) {
    const down = turn % 2 === 0;
    for (const r of down ? rows.keys() : [...rows.keys()].reverse()) {
      const place = new Map(rows[r]!.map((s, i) => {
        const near = down ? s.up : s.down;
        return [s, near.length ? mean(near.map((n) => (rows[n.row]!.indexOf(n) + 0.5) / rows[n.row]!.length)) : (i + 0.5) / rows[r]!.length];
      }));
      rows[r]!.sort((a, b) => place.get(a)! - place.get(b)!);
    }
    const n = crossings(rows);
    if (n < least) [least, best] = [n, rows.map((r) => [...r])];
  }
  best.forEach((r, i) => { rows[i] = r; });

  for (const row of rows) settle(row, () => 0);
  for (let turn = 0; turn < 12; turn++) {
    const down = turn % 2 === 0;
    for (const r of down ? rows.keys() : [...rows.keys()].reverse()) {
      settle(rows[r]!, (s) => {
        const near = turn > 9 ? [...s.up, ...s.down] : down ? s.up : s.down;
        return near.length ? mean(near.map((n) => n.x)) : s.x;
      });
    }
  }

  const all = rows.flat();
  const left = Math.min(...all.map((s) => s.x - s.w / 2));
  for (const s of all) s.x -= left;
  const w = Math.max(...all.map((s) => s.x + s.w / 2));
  const top: number[] = [];
  const height = rows.map((r) => Math.max(0, ...r.map((s) => s.h)));
  let y = 0;
  rows.forEach((_, i) => { top.push(y); y += height[i]! + ROW; });
  const middle = (s: Spot) => top[s.row]! + height[s.row]! / 2;

  /** Arrows leave and reach a thing side by side, in the order of where they go. */
  const port = (s: Spot, other: Spot, side: "up" | "down") => {
    const list = [...s[side]].sort((a, b) => a.x - b.x);
    if (list.length < 2) return s.x;
    const step = Math.min(30, (s.w * 0.62) / (list.length - 1));
    return s.x + (list.indexOf(other) - (list.length - 1) / 2) * step;
  };
  const made: Flow = { w, h: y - ROW, nodes: new Map(), edges: new Map() };
  for (const n of nodes) { const s = spots.get(n.id)!; made.nodes.set(n.id, { x: s.x - s.w / 2, y: middle(s) - s.h / 2, w: s.w, h: s.h }); }
  for (const [id, { spots: way, label, up }] of ways) {
    const lines: Point[][] = [[]];
    const [first, last] = [way[0]!, way.at(-1)!];
    let from: Point = [port(first, way[1]!, "down"), middle(first) + first.h / 2 + (up ? 9 : 5)];
    lines[0]!.push(from);
    way.slice(1).forEach((s) => {
      const end = s === last;
      const to: Point = end ? [port(s, way.at(-2)!, "up"), middle(s) - s.h / 2 - (up ? 5 : 9)] : [s.x, s === label ? middle(s) - s.h / 2 - 2 : top[s.row]!];
      // Down, over to the side, down again. A line that is nearly straight is straight.
      const dx = to[0] - from[0];
      if (Math.abs(dx) > 3) for (const t of [0.2, 0.4, 0.6, 0.8]) lines.at(-1)!.push([from[0] + dx * t * t * (3 - 2 * t), from[1] + (to[1] - from[1]) * t]);
      lines.at(-1)!.push(to);
      if (end) return;
      from = [s.x, s === label ? middle(s) + s.h / 2 + 3 : top[s.row]! + height[s.row]!];
      if (s === label) lines.push([from]);
      else if (from[1] - to[1] > 1) lines.at(-1)!.push(from);
    });
    const drawn = up ? lines.reverse().map((l) => l.reverse()) : lines;
    made.edges.set(id, { lines: drawn, label: label && { x: label.x - label.w / 2, y: middle(label) - label.h / 2, w: label.w, h: label.h } });
  }
  return made;
}

/** Decides where the parts of a diagram stand. What hangs together is one group; groups stand side by side or below each other. */
export function flow(nodes: FlowNode[], edges: FlowEdge[], width: number): Flow {
  const group = new Map(nodes.map((n) => [n.id, n.id]));
  const root = (id: string): string => { const g = group.get(id)!; return g === id ? id : root(g); };
  const good = edges.filter((e) => group.has(e.from) && group.has(e.to) && e.from !== e.to);
  for (const e of good) group.set(root(e.to), root(e.from));
  const groups = [...new Set(nodes.map((n) => root(n.id)))].map((g) => arrange(nodes.filter((n) => root(n.id) === g), good.filter((e) => root(e.from) === g), width));
  const out: Flow = { w: 0, h: 0, nodes: new Map(), edges: new Map() };
  let [x, y, low] = [0, 0, 0];
  for (const g of groups) {
    if (x && x + g.w > width) { x = 0; y = low + GAP; }
    const move = (b: Box): Box => ({ ...b, x: b.x + x, y: b.y + y });
    for (const [id, b] of g.nodes) out.nodes.set(id, move(b));
    for (const [id, e] of g.edges) out.edges.set(id, { lines: e.lines.map((l) => l.map(([a, b]) => [a + x, b + y] as Point)), label: e.label && move(e.label) });
    x += g.w + GAP * 1.4;
    low = Math.max(low, y + g.h);
    out.w = Math.max(out.w, x - GAP * 1.4);
  }
  out.h = low;
  return out;
}
