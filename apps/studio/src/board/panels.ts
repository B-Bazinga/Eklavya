import { Layout, PANEL, withParts, type Box, type Drawing, type Mark } from "@eklavya/engine";
import { store, type Lesson, type PenStroke } from "../live/store";
import { BoardView } from "./BoardView";
import { createMeasure } from "./measure";

/** One panel of a stored lesson. `drawn` means that it holds more than text. */
export type Panel = { panel: number; title: string; drawn: boolean };

/** Images that are not in the store, like those of the examples on the first page of the site. */
export const given = new Map<string, string>();

let measure: ReturnType<typeof createMeasure> | null = null;
const known = new WeakMap<Lesson, { panels: Panel[]; drawings: Placed[] }>();
const WORDS: Mark["kind"][] = ["panel", "heading", "bullet", "note"];
type Placed = { d: Drawing; words: boolean };
const shown = ({ d, words }: Placed) => !words && (d.box.x > 500 || d.box.w > 700);

function layOut(lesson: Lesson, images?: Map<string, string>) {
  measure ??= createMeasure();
  const layout = new Layout(measure);
  const drawings: Placed[] = [];
  const titles = new Map<number, string>();
  for (const m of withParts(lesson.beats.flatMap((b) => b.marks))) {
    const d = layout.place(m);
    if (!d) continue;
    if (m.kind === "panel") titles.set(d.panel, m.text);
    drawings.push({ d, words: WORDS.includes(m.kind) });
    const about = lesson.pictures?.[m.id];
    const src = images?.get(m.id);
    const more = about ? src && layout.picture(m.id, { src, w: about.w, h: about.h, credit: about.credit }) : lesson.sketches[m.id] && layout.sketch(m.id, lesson.sketches[m.id]!);
    if (more) drawings.push({ d: more, words: false });
  }
  const all = [...new Set(drawings.map((p) => p.d.panel))];
  let title = lesson.title;
  const panels = all.map((panel) => ({ panel, title: (title = titles.get(panel) ?? title), drawn: drawings.some((p) => p.d.panel === panel && shown(p)) }));
  return { panels, drawings };
}

/** Until version 0.8 the panels stood side by side. What the student drew then moves to where the panel is now. */
export function strokesOf(lesson: Lesson, top: (panel: number) => number): PenStroke[] {
  if (lesson.downward) return lesson.strokes;
  return lesson.strokes.map((s) => {
    const panel = Math.max(0, Math.floor((s.points[0]![0] + 80) / 1280));
    return { ...s, points: s.points.map(([x, y]) => [x - panel * 1280, y + top(panel)] as [number, number]) };
  });
}

/** What is on the boards of a lesson, without drawing it. The fonts must be loaded. */
export function panelsOf(lesson: Lesson): Panel[] {
  let k = known.get(lesson);
  if (!k) known.set(lesson, (k = layOut(lesson)));
  return k.panels;
}

const flat = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

/** Where a label stands on the boards of a lesson, so that a card can cover it. */
export function findLabel(lesson: Lesson, label: string): { panel: number; id: string } | null {
  const wanted = flat(label);
  if (!wanted) return null;
  const marks = lesson.beats.flatMap((b) => b.marks).filter((m) => !WORDS.includes(m.kind) && "text" in m && flat(m.text ?? "") === wanted);
  panelsOf(lesson);
  for (const m of marks) {
    const d = known.get(lesson)!.drawings.find((p) => p.d.id === m.id);
    if (d) return { panel: d.d.panel, id: m.id };
  }
  return null;
}

/** Draws one panel of a stored lesson into an empty svg. `part` leaves the text column out. */
export async function drawPanel(svg: SVGSVGElement, lesson: Lesson, panel: number, part = false) {
  const names = Object.keys(lesson.pictures ?? {});
  const images = new Map<string, string>();
  for (const n of names) {
    const key = `${lesson.id}/${n}`;
    const src = given.get(key) ?? (await store.picture(key).catch(() => undefined));
    if (src) images.set(n, src);
  }
  const drawings = (names.length ? layOut(lesson, images).drawings : (panelsOf(lesson), known.get(lesson)!.drawings)).filter((p) => p.d.panel === panel);
  const some = part ? drawings.filter(shown) : drawings;
  const wanted = (some.length ? some : drawings).map((p) => p.d);
  const view = new BoardView(svg, () => 0);
  for (const d of wanted) {
    view.add(d, 0, 0, false);
    const m = lesson.moves?.[d.id];
    if (m && d.items.length) { view.loose(d.id, d.box); view.shift(d.id, m); }
  }
  const page = view.page(panel);
  const tops = known.get(lesson)?.drawings ?? drawings;
  for (const s of strokesOf(lesson, (n) => Math.min(...tops.filter((p) => p.d.panel === n).map((p) => p.d.box.y), Infinity))) if (s.points[0]![1] > page.y - 40 && s.points[0]![1] < page.y + page.h + 40) view.addStroke(s);
  view.crop(around(wanted.map((d) => view.boxNow(d)), part ? 26 : 20));
}

function around(boxes: Box[], air: number): Box {
  if (!boxes.length) return { x: 0, y: 0, w: PANEL.w, h: PANEL.h };
  const [x, y] = [Math.min(...boxes.map((b) => b.x)) - air, Math.min(...boxes.map((b) => b.y)) - air];
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) + air - x, h: Math.max(...boxes.map((b) => b.y + b.h)) + air - y };
}
