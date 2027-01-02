import type { Mark } from "../chalk/types";
import type { Box, Point } from "./layout";

export type Target = { id: string; text: string; box: Box };

const frame = (points: Point[]): Box => {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
};
const name = (t: Target) => `${t.text ? `"${t.text}" ` : ""}(${t.id})`;

/** Words for what a mark shows. */
export function textOf(m: Mark): string {
  switch (m.kind) {
    case "math": return m.tex;
    case "code": return m.text.split("\n")[0]!;
    case "row": return m.cells.join(", ");
    case "table": return m.head.join(", ");
    case "sketch": return m.brief;
    case "quote": return `“${m.text}”`;
    default: return "text" in m ? m.text : "";
  }
}

/** Says what a line of the student's pen means. null: it is a drawing of its own. */
export function readStroke(points: Point[], targets: Target[]): string | null {
  if (points.length < 2 || !targets.length) return null;
  const box = frame(points);
  const length = points.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - points[i]![0], p[1] - points[i]![1]), 0);
  const [a, b] = [points[0]!, points.at(-1)!];
  const gap = Math.hypot(a[0] - b[0], a[1] - b[1]);
  const inside = targets.filter((t) => {
    const [x, y] = [t.box.x + t.box.w / 2, t.box.y + t.box.h / 2];
    return x > box.x && x < box.x + box.w && y > box.y && y < box.y + box.h;
  });
  // A ring: it comes back to where it began.
  if (length > 80 && gap < length * 0.25 && box.w > 20 && box.h > 20) return inside.length ? `circled ${inside.slice(0, 5).map(name).join(" and ")}` : null;
  const near = (p: Point, air = 38) => targets
    .map((t) => ({ t, d: Math.hypot(Math.max(t.box.x - p[0], 0, p[0] - t.box.x - t.box.w), Math.max(t.box.y - p[1], 0, p[1] - t.box.y - t.box.h)) }))
    .filter((n) => n.d < air).sort((m, n) => m.d - n.d || m.t.box.w * m.t.box.h - n.t.box.w * n.t.box.h)[0]?.t;
  const straight = gap > length * 0.8;
  if (straight && box.w > 40 && box.h < box.w * 0.25) {
    const y = box.y + box.h / 2;
    const under = targets.filter((t) => t.box.x < box.x + box.w && box.x < t.box.x + t.box.w)
      .map((t) => ({ t, d: y - (t.box.y + t.box.h) })).filter((n) => n.d > -n.t.box.h && n.d < 26).sort((m, n) => Math.abs(m.d) - Math.abs(n.d))[0];
    if (under) return `${under.d < -under.t.box.h * 0.25 ? "crossed out" : "underlined"} ${name(under.t)}`;
  }
  const [from, to] = [near(a), near(b)];
  if (from && to && from !== to) return `drew a line from ${name(from)} to ${name(to)}`;
  if (length < 60 && from) return `pointed at ${name(from)}`;
  if (straight && (to ?? from)) return `drew a line to ${name((to ?? from)!)}`;
  return null;
}
