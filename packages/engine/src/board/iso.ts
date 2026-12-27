/**
 * Isometric figures. The model says which solid parts stand where, this file
 * makes the picture: one camera, three tones on every solid, painted from back
 * to front. The approach (a thing built of many small solid parts, seen by a
 * fixed camera) comes from github.com/wheresryan22/anatomy, MIT, by Ryan.
 *
 * x runs to the lower right, y to the lower left, z up. The floor is z = 0.
 */
export const TONES = ["paper", "ink", "peacock", "leaf", "turmeric", "sindoor", "jamun", "glass", "water"] as const;
export type Tone = (typeof TONES)[number];
export const PARTS = ["box", "cylinder", "cone", "ball", "pipe", "arrow", "roof", "house", "tree", "cloud", "sun", "mountain", "battery", "bulb", "beaker", "flask", "flame", "wheel", "factory", "person", "gear"] as const;
export type IsoPart = { part: (typeof PARTS)[number]; at: number[]; size: number[]; to?: number[][]; tone: Tone; label: string };
export type IsoScene = { parts: IsoPart[] };

export const ISO_SCHEMA = {
  type: "object", properties: {
    parts: {
      type: "array", minItems: 2, maxItems: 60,
      items: {
        type: "object",
        properties: {
          part: { type: "string", enum: [...PARTS] },
          at: { type: "array", items: { type: "number" } },
          size: { type: "array", items: { type: "number" } },
          to: { type: "array", items: { type: "array", items: { type: "number" } } },
          tone: { type: "string", enum: [...TONES] },
          label: { type: "string" },
        },
      },
    },
  },
};

type P3 = [number, number, number];
type P2 = [number, number];
type Box3 = { min: P3; max: P3 };
type Solid = Box3 & { svg: string };

/** Top, left, right and edge of a solid. */
const COLOUR: Record<Tone, [string, string, string, string]> = {
  paper: ["#fdfdfc", "#ececea", "#dadad7", "#5d6361"],
  ink: ["#5a6462", "#3b4442", "#28302e", "#141a19"],
  peacock: ["#8cc7cf", "#4b9aa6", "#2c7a87", "#0f4f5a"],
  leaf: ["#b5d3a4", "#86b173", "#649352", "#38602a"],
  turmeric: ["#f7d98a", "#e8b84a", "#cc9729", "#83600f"],
  sindoor: ["#eda697", "#d6705c", "#b64f3c", "#772a1c"],
  jamun: ["#c8a9d1", "#9d74ab", "#7b5289", "#4b2c57"],
  glass: ["#eef7f8", "#dcedf0", "#cbe2e6", "#6f9299"],
  water: ["#a9d8ea", "#7dbfd8", "#5ea7c4", "#2f7391"],
};
const COS = Math.cos(Math.PI / 6);
/** How much larger round things look in this projection. */
const SCALE = Math.sqrt(1.5);
const flat = ([x, y, z]: P3): P2 => [(x - y) * COS, (x + y) / 2 - z];
const n1 = (n: number) => String(Math.round(n * 10) / 10);
const path = (points: P3[]) => `M${points.map((p) => flat(p).map(n1).join(" ")).join("L")}Z`;
const see = (t: Tone) => (t === "glass" ? 0.45 : t === "water" ? 0.75 : 1);
const face = (points: P3[], fill: string, edge: string, o: number) => `<path d="${path(points)}" fill="${fill}" fill-opacity="${o}" stroke="${edge}"/>`;

function box([x, y, z]: P3, [w, d, h]: P3, t: Tone): Solid {
  const [top, left, right, edge] = COLOUR[t], [X, Y, Z] = [x + w, y + d, z + h], o = see(t);
  return {
    min: [x, y, z], max: [X, Y, Z],
    svg: face([[x, Y, z], [X, Y, z], [X, Y, Z], [x, Y, Z]], left, edge, o) + face([[X, y, z], [X, Y, z], [X, Y, Z], [X, y, Z]], right, edge, o) + face([[x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]], top, edge, o),
  };
}

/** A round part on its axis; `top` is the radius at its upper end. A circle on the floor is an ellipse here. */
function round([x, y, z]: P3, r: number, top: number, h: number, t: Tone): Solid {
  const [light, , , edge] = COLOUR[t], o = see(t), k = SCALE;
  const [cx, cy] = flat([x, y, z]), [, ty] = flat([x, y, z + h]);
  const [a, b, A, B] = [r * k, r * k / Math.sqrt(3), top * k, top * k / Math.sqrt(3)];
  const side = top > 0.5
    ? `M${n1(cx - a)} ${n1(cy)}A${n1(a)} ${n1(b)} 0 0 0 ${n1(cx + a)} ${n1(cy)}L${n1(cx + A)} ${n1(ty)}A${n1(A)} ${n1(B)} 0 0 1 ${n1(cx - A)} ${n1(ty)}Z`
    : `M${n1(cx - a)} ${n1(cy)}A${n1(a)} ${n1(b)} 0 0 0 ${n1(cx + a)} ${n1(cy)}L${n1(cx)} ${n1(ty)}Z`;
  const id = `r-${t}`;
  return {
    min: [x - r, y - r, z], max: [x + r, y + r, z + h],
    svg: `<path d="${side}" fill="url(#${id})" fill-opacity="${o}" stroke="${edge}"/>${top > 0.5 ? `<ellipse cx="${n1(cx)}" cy="${n1(ty)}" rx="${n1(A)}" ry="${n1(B)}" fill="${light}" fill-opacity="${o}" stroke="${edge}"/>` : ""}`,
  };
}

function ball([x, y, z]: P3, r: number, t: Tone): Solid {
  const [cx, cy] = flat([x, y, z + r]);
  return { min: [x - r, y - r, z], max: [x + r, y + r, z + 2 * r], svg: `<circle cx="${n1(cx)}" cy="${n1(cy)}" r="${n1(r * SCALE)}" fill="url(#b-${t})" fill-opacity="${see(t)}" stroke="${COLOUR[t][3]}"/>` };
}

/** A disc that stands upright and turns, like a pulley. Its axle runs along y. */
function wheel([x, y, z]: P3, [w, d, h]: P3, t: Tone): Solid {
  const [top, left, right, edge] = COLOUR[t], r = Math.min(w, h) / 2, [cx, cz] = [x + w / 2, z + h / 2];
  const ring = (k: number, at: number) => Array.from({ length: 32 }, (_, i): P3 => [cx + Math.cos((i * Math.PI) / 16) * r * k, at, cz + Math.sin((i * Math.PI) / 16) * r * k]);
  const [back, front] = [ring(1, y), ring(1, y + d)];
  const rim = back.map((p, i) => { const j = (i + 1) % 32; return `<path d="${path([p, back[j]!, front[j]!, front[i]!])}" fill="${right}" stroke="${right}"/>`; }).join("");
  return { min: [cx - r, y, cz - r], max: [cx + r, y + d, cz + r], svg: face(back, right, edge, 1) + rim + face(front, left, edge, 1) + face(ring(0.72, y + d), top, edge, 1) + face(ring(0.14, y + d), COLOUR.ink[2], edge, 1) };
}

function roof([x, y, z]: P3, [w, d, h]: P3, t: Tone): Solid {
  const [top, left, right, edge] = COLOUR[t], [X, Y, m] = [x + w, y + d, y + d / 2];
  return {
    min: [x, y, z], max: [X, Y, z + h],
    svg: face([[x, y, z], [X, y, z], [X, m, z + h], [x, m, z + h]], right, edge, 1) + face([[x, Y, z], [X, Y, z], [X, m, z + h], [x, m, z + h]], left, edge, 1) + face([[X, y, z], [X, Y, z], [X, m, z + h]], top, edge, 1),
  };
}

/** Pipes are cut into pieces, so that each of them is painted at its own depth. */
function pipe(points: P3[], r: number, t: Tone): Solid[] {
  const [light, left, , edge] = COLOUR[t], out: Solid[] = [];
  points.slice(1).forEach((b, i) => {
    const a = points[i]!, length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.min(12, Math.round(length / 14)));
    const at = (k: number): P3 => [0, 1, 2].map((q) => a[q]! + ((b[q]! - a[q]!) * k) / n) as P3;
    for (let k = 0; k < n; k++) {
      const [p, q] = [at(k), at(k + 1)], d = `M${flat(p).map(n1).join(" ")}L${flat(q).map(n1).join(" ")}`;
      out.push({
        min: p.map((v, j) => Math.min(v, q[j]!) - r * 0.8) as P3, max: p.map((v, j) => Math.max(v, q[j]!) + r * 0.8) as P3,
        svg: `<path d="${d}" stroke="${edge}" stroke-width="${n1(2 * r + 2)}"/><path d="${d}" stroke="${left}" stroke-width="${n1(2 * r)}" stroke-linecap="round"/><path d="${d}" stroke="${light}" stroke-width="${n1(r * 0.7)}" stroke-linecap="round" transform="translate(0 ${n1(-r * 0.35)})"/>`,
      });
    }
  });
  return out;
}

/** Arrows lie over everything: they say something about the thing and are no part of it. */
function arrow(points: P3[], t: Tone): string {
  const f = points.map(flat), [a, b] = [f.at(-2)!, f.at(-1)!], turn = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const c = t === "paper" || t === "glass" ? COLOUR.ink[2] : COLOUR[t][2];
  const wing = (s: number) => `${n1(b[0] - 11 * Math.cos(turn + s))} ${n1(b[1] - 11 * Math.sin(turn + s))}`;
  const line = `M${f.map((p) => p.map(n1).join(" ")).join("L")}`;
  return `<path d="${line}" stroke="#fdfdfc" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round" stroke-opacity=".85"/><path d="${line}" stroke="${c}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M${wing(0.45)}L${b.map(n1).join(" ")}L${wing(-0.45)}Z" fill="${c}" stroke="${c}" stroke-linejoin="round"/>`;
}

const num = (v: unknown, or: number, least: number, most: number) => (Number.isFinite(Number(v)) && v !== null && v !== "" && v !== undefined ? Math.min(most, Math.max(least, Number(v))) : or);

/** Every part is made of solids. Things of the world stand ready, so that a model does not have to invent a tree. */
function build(p: IsoPart): Solid[] {
  const at = [0, 1, 2].map((i) => num(p.at[i], 0, -400, 400)) as P3;
  const [w, d, h] = [num(p.size[0], 20, 1, 400), num(p.size[1], num(p.size[0], 20, 1, 400), 1, 400), num(p.size[2], num(p.size[0], 20, 1, 400), 1, 400)];
  // The sky is above everything.
  if (p.part === "sun" || p.part === "cloud") at[2] = Math.max(at[2], 95);
  const [x, y, z] = at, mid = [x + w / 2, y + d / 2] as const, r = Math.min(w, d) / 2, t = p.tone;
  const over = (dx: number, dy: number, dz: number): P3 => [x + dx * w, y + dy * d, z + dz * h];
  switch (p.part) {
    case "box": return [box(at, [w, d, h], t)];
    case "cylinder": return [round([...mid, z], r, r, h, t)];
    case "cone": return [round([...mid, z], r, 0, h, t)];
    case "ball": return [ball([...mid, z], r, t)];
    case "roof": return [roof(at, [w, d, h], t)];
    case "pipe": return pipe([at, ...points(p)], num(p.size[0], 3, 1, 14), t);
    case "arrow": return [];
    case "house": return [box(at, [w, d, h * 0.6], t), box([x + w - 0.4, y + d * 0.38, z], [0.8, d * 0.24, h * 0.36], "ink"), roof([x - 2, y - 2, z + h * 0.6], [w + 4, d + 4, h * 0.4], t === "sindoor" ? "ink" : "sindoor")];
    case "tree": return [round([...mid, z], r * 0.2, r * 0.16, h * 0.4, "turmeric"), ball([...mid, z + h * 0.3], Math.min(r, h * 0.36), t === "paper" ? "leaf" : t)];
    case "cloud": return [...[[0.25, 0.5, 0.1, 0.55], [0.5, 0.3, 0.2, 0.75], [0.6, 0.65, 0.05, 0.6], [0.85, 0.45, 0.1, 0.5]].map(([a, b, c, k]) => ball(over(a!, b!, c!), r * k!, t === "glass" ? "paper" : t))];
    case "sun": return [ball([...mid, z], r, "turmeric")];
    case "mountain": return [round([x + w * 0.4, y + d * 0.4, z], r * 0.8, 0, h, t), round([x + w * 0.68, y + d * 0.68, z], r * 0.6, 0, h * 0.62, t)];
    case "battery": return [round([...mid, z], r, r, h * 0.7, "ink"), round([...mid, z + h * 0.7], r, r, h * 0.22, t === "paper" ? "turmeric" : t), round([...mid, z + h * 0.92], r * 0.35, r * 0.35, h * 0.08, "paper")];
    case "bulb": return [round([...mid, z], r * 0.5, r * 0.5, h * 0.3, "ink"), ball([...mid, z + h * 0.26], Math.min(r, h * 0.37), t === "paper" ? "turmeric" : t)];
    case "beaker": return [round([...mid, z + 1], r * 0.94, r * 0.94, h * 0.55, t === "glass" || t === "paper" ? "water" : t), round([...mid, z], r, r, h, "glass")];
    case "flask": return [round([...mid, z + 1], r * 0.93, r * 0.6, h * 0.32, t === "glass" || t === "paper" ? "water" : t), round([...mid, z], r, r * 0.3, h * 0.66, "glass"), round([...mid, z + h * 0.66], r * 0.3, r * 0.3, h * 0.34, "glass")];
    case "flame": return [round([...mid, z], r, 0, h, "sindoor"), round([...mid, z + 0.6], r * 0.5, 0, h * 0.55, "turmeric")];
    case "wheel": return [wheel(at, [w, d, h], t)];
    case "factory": return [box(at, [w, d, h * 0.5], t), round([x + w * 0.25, y + d * 0.3, z + h * 0.5], r * 0.22, r * 0.17, h * 0.5, "sindoor"), round([x + w * 0.65, y + d * 0.3, z + h * 0.5], r * 0.22, r * 0.17, h * 0.4, "sindoor")];
    case "person": return [round([...mid, z], r * 0.6, r * 0.42, h * 0.68, t), ball([...mid, z + h * 0.7], h * 0.15, "turmeric")];
    case "gear": {
      const teeth = Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6).map((a) => box([mid[0] + Math.cos(a) * r * 0.9 - r * 0.1, mid[1] + Math.sin(a) * r * 0.9 - r * 0.1, z], [r * 0.2, r * 0.2, h], t));
      return [...teeth, round([...mid, z], r * 0.84, r * 0.84, h, t), round([...mid, z + h], r * 0.2, r * 0.2, 1, "ink")];
    }
  }
}
const points = (p: IsoPart) => (p.to ?? []).filter((q) => Array.isArray(q) && q.length >= 2).slice(0, 12).map((q) => [0, 1, 2].map((i) => num(q[i], 0, -400, 400)) as P3);

/** Which solid is painted first: one that lies wholly behind, left of or below another. */
function sorted(solids: Solid[]): Solid[] {
  const screen = solids.map((s) => { const c = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => flat([i & 1 ? s.max[0] : s.min[0], i & 2 ? s.max[1] : s.min[1], i & 4 ? s.max[2] : s.min[2]])); const [xs, ys] = [c.map((p) => p[0]), c.map((p) => p[1])]; return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const; });
  const mid = (s: Solid) => s.min[0] + s.max[0] + s.min[1] + s.max[1] + s.min[2] + s.max[2];
  const before = (a: Solid, b: Solid) => {
    const e = 0.5, ab = [0, 1, 2].some((i) => a.max[i]! <= b.min[i]! + e), ba = [0, 1, 2].some((i) => b.max[i]! <= a.min[i]! + e);
    // One inside the other, or crossing: the larger one is painted later when it is clear, because its content shows through.
    return ab === ba ? mid(a) < mid(b) : ab;
  };
  const behind = solids.map((s, i) => solids.flatMap((o, j) => (i !== j && screen[i]![0] < screen[j]![2] && screen[j]![0] < screen[i]![2] && screen[i]![1] < screen[j]![3] && screen[j]![1] < screen[i]![3] && before(o, s) ? [j] : [])));
  const out: Solid[] = [], state = new Uint8Array(solids.length);
  const visit = (i: number) => {
    if (state[i]) return;
    state[i] = 1;
    for (const j of behind[i]!) visit(j);
    out.push(solids[i]!);
  };
  solids.map((_, i) => i).sort((a, b) => mid(solids[a]!) - mid(solids[b]!)).forEach(visit);
  return out;
}

const escape = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** The finished picture as SVG, with its size. Null when there is not enough to see. */
export function drawIso(scene: IsoScene): { svg: string; w: number; h: number } | null {
  const built = scene.parts.map((p) => ({ p, solids: build(p), line: p.part === "arrow" ? [[0, 1, 2].map((i) => num(p.at[i], 0, -400, 400)) as P3, ...points(p)] : null }));
  const solids = built.flatMap((b) => b.solids);
  if (solids.length < 2) return null;
  const corners = [...solids.flatMap((s) => [flat([s.min[0], s.max[1], s.min[2]]), flat([s.max[0], s.min[1], s.min[2]]), flat([s.max[0], s.max[1], s.min[2]]), flat([s.min[0], s.min[1], s.max[2]])]), ...built.flatMap((b) => (b.line ?? []).map(flat))];
  let [x0, y0, x1, y1] = [Math.min(...corners.map((c) => c[0])), Math.min(...corners.map((c) => c[1])), Math.max(...corners.map((c) => c[0])), Math.max(...corners.map((c) => c[1]))];
  // Every scene gets the same size on the board, so letters and lines do too.
  const k = 420 / Math.max(x1 - x0, (y1 - y0) * 1.25, 1), middle = (x0 + x1) / 2;

  // Names stand in two columns beside the thing, each with a thin line to its part.
  const names = built.filter((b) => b.p.label.trim() && (b.solids.length || (b.line?.length ?? 0) > 1)).slice(0, 12).map((b) => {
    const s = b.solids.at(-1);
    const from = b.line ? flat([0, 1, 2].map((i) => (b.line!.at(-2)![i]! + b.line!.at(-1)![i]!) / 2) as P3)
      : b.p.part === "pipe" ? flat(b.solids[Math.floor(b.solids.length / 2)]!.min)
      : flat([(s!.min[0] + s!.max[0]) / 2, (s!.min[1] + s!.max[1]) / 2, s!.max[2]]);
    return { text: b.p.label.trim().slice(0, 34), x: from[0], y: from[1], at: from[1] };
  });
  const order = [...names].sort((a, b) => a.x - b.x), left = order.slice(0, Math.floor(order.length / 2) + (order.length % 2 && order[Math.floor(order.length / 2)]!.x < middle ? 1 : 0));
  const GAP = 25 / k, size = 16 / k, sides = [left, order.filter((n) => !left.includes(n))];
  for (const side of sides) {
    side.sort((a, b) => a.y - b.y);
    side.forEach((n, i) => { if (i) n.at = Math.max(n.at, side[i - 1]!.at + GAP); });
    const over = side.length ? side.at(-1)!.at - Math.max(y1, side[0]!.at + GAP * (side.length - 1)) : 0;
    if (over > 0) side.forEach((n) => { n.at -= over; });
  }
  const wide = (n: { text: string }) => n.text.length * size * 0.56;
  const [lx, rx] = [x0 - 22 / k, x1 + 22 / k];
  const labels = sides.flatMap((side, right) => side.map((n) => {
    const ex = right ? rx : lx;
    return `<path d="M${n1(n.x)} ${n1(n.y)}L${n1(ex + (right ? -10 : 10) / k)} ${n1(n.at)}L${n1(ex)} ${n1(n.at)}" stroke="#5d6361" stroke-width="${n1(1.1 / k)}"/><circle cx="${n1(n.x)}" cy="${n1(n.y)}" r="${n1(2.4 / k)}" fill="#28302e"/><text x="${n1(ex + (right ? 5 : -5) / k)}" y="${n1(n.at + size * 0.35)}" text-anchor="${right ? "start" : "end"}" font-size="${n1(size)}" fill="#28302e">${escape(n.text)}</text>`;
  }));
  const pad = 14 / k;
  const box2 = [Math.min(x0, ...sides[0]!.map((n) => lx - wide(n))) - pad, Math.min(y0, ...names.map((n) => n.at - size)) - pad, Math.max(x1, ...sides[1]!.map((n) => rx + wide(n))) + pad, Math.max(y1, ...names.map((n) => n.at + size)) + pad] as const;
  const [w, h] = [box2[2] - box2[0], box2[3] - box2[1]];
  const defs = TONES.map((t) => { const [a, b, c] = COLOUR[t]; return `<linearGradient id="r-${t}"><stop offset="0" stop-color="${b}"/><stop offset=".35" stop-color="${a}"/><stop offset="1" stop-color="${c}"/></linearGradient><radialGradient id="b-${t}" cx=".38" cy=".3" r=".75"><stop offset="0" stop-color="${a}"/><stop offset=".6" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient>`; }).join("");
  // The sheet is part of the picture, so that it reads the same by day and by night.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${[box2[0], box2[1], w, h].map(n1).join(" ")}" width="${Math.round(w * k)}" height="${Math.round(h * k)}" fill="none" stroke-width="${n1(1.2 / k)}" stroke-linejoin="round" font-family="'Segoe UI', system-ui, 'Noto Sans', 'Nirmala UI', sans-serif"><defs>${defs}</defs><rect x="${n1(box2[0])}" y="${n1(box2[1])}" width="${n1(w)}" height="${n1(h)}" rx="${n1(14 / k)}" fill="#fbfcfb"/>${sorted(solids).map((s) => s.svg).join("")}${built.map((b) => (b.line && b.line.length > 1 ? arrow(b.line, b.p.tone) : "")).join("")}${labels.join("")}</svg>`;
  return { svg, w: Math.round(w * k), h: Math.round(h * k) };
}
