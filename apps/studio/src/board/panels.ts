import { Layout, PAGE, withParts, type Box, type Drawing, type Mark } from "@eklavya/engine";
import { store, type Lesson } from "../live/store";
import { BoardView } from "./BoardView";
import { drawAll } from "./mermaid";
import { boardPicture } from "./picture";
import { createMeasure } from "./measure";

/** One panel of a stored lesson. `drawn` means that it holds more than text. */
export type Panel = { panel: number; title: string; drawn: boolean };

/** Images that are not in the store, like those of the examples on the first page of the site. */
export const given = new Map<string, string>();

let measure: ReturnType<typeof createMeasure> | null = null;
const known = new WeakMap<Lesson, { panels: Panel[]; drawings: Placed[] }>();
const WORDS: Mark["kind"][] = ["panel", "heading", "bullet", "term", "fact", "note"];
type Placed = { d: Drawing; words: boolean };
const shown = ({ d, words }: Placed) => !words && d.art;

function layOut(lesson: Lesson, images?: Map<string, string>) {
  measure ??= createMeasure();
  const layout = new Layout(measure);
  const drawings: Placed[] = [];
  const titles = new Map<number, string>();
  for (const m of withParts(lesson.beats.flatMap((b) => b.marks))) {
    const d = layout.place(m);
    if (!d) continue;
    if (d.title) { const old = drawings.find((p) => p.d.id === d.title!.id); if (old) old.d = d.title; }
    if (m.kind === "panel") titles.set(d.panel, m.text);
    drawings.push({ d, words: WORDS.includes(m.kind) });
    const about = lesson.pictures?.[m.id];
    const src = images?.get(m.id);
    const more = about ? src && layout.picture(m.id, { src, w: about.w, h: about.h, credit: about.credit }, about.close) : lesson.sketches[m.id] && layout.sketch(m.id, lesson.sketches[m.id]!);
    if (more) drawings.push({ d: more, words: false });
  }
  const all = [...new Set(drawings.map((p) => p.d.panel))];
  let title = lesson.title;
  const panels = all.map((panel) => ({ panel, title: (title = titles.get(panel) ?? title), drawn: drawings.some((p) => p.d.panel === panel && shown(p)) }));
  return { panels, drawings };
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

/** Draws one panel of a stored lesson, or its whole board, into an empty svg. `part` leaves the text out. */
export async function drawPanel(svg: SVGSVGElement, lesson: Lesson, panel: number | null, part = false): Promise<{ view: BoardView; box: Box }> {
  const marks = lesson.beats.flatMap((b) => b.marks);
  if (marks.some((m) => m.kind === "mermaid" && !m.drawn)) { await drawAll(marks); known.delete(lesson); }
  const names = Object.keys(lesson.pictures ?? {});
  const images = new Map<string, string>();
  for (const n of names) {
    const key = `${lesson.id}/${n}`;
    const src = given.get(key) ?? (await store.picture(key).catch(() => undefined));
    if (src) images.set(n, src);
  }
  const drawings = (names.length ? layOut(lesson, images).drawings : (panelsOf(lesson), known.get(lesson)!.drawings)).filter((p) => panel === null || p.d.panel === panel);
  const some = part ? drawings.filter(shown) : drawings;
  const wanted = (some.length ? some : drawings).map((p) => p.d);
  const view = new BoardView(svg, () => 0);
  for (const d of wanted) {
    // The lines between sections and columns belong to the whole page.
    view.add({ ...d, items: d.items.filter((i) => !(panel !== null && i.t === "line" && i.rule)) }, 0, 0, false);
    const m = lesson.moves?.[d.id];
    if (m && d.items.length) { view.loose(d.id, d.box); view.shift(d.id, m); }
  }
  const all = around(wanted.map((d) => view.boxNow(d)), 30);
  for (const k of lesson.strokes) { const [x, y] = k.points[0]!; if (x > all.x && x < all.x + all.w && y > all.y && y < all.y + all.h) view.addStroke(k); }
  view.reveal();
  const box = around(wanted.map((d) => view.boxNow(d)), part ? 26 : 20);
  view.crop(box);
  return { view, box };
}

/** The same as an image, for files that leave the app. `before` may still change the drawing. */
export async function panelPicture(lesson: Lesson, panel: number | null, part = false, before?: (svg: SVGSVGElement) => void): Promise<Blob> {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "picture");
  svg.style.cssText = "position:fixed;left:0;top:0;width:900px;height:700px;visibility:hidden;pointer-events:none";
  document.body.append(svg);
  try {
    const { view, box } = await drawPanel(svg, lesson, panel, part);
    before?.(svg);
    return await boardPicture(view.root, box, panel === null ? 60 : 8);
  } finally { svg.remove(); }
}

function around(boxes: Box[], air: number): Box {
  if (!boxes.length) return { x: 0, y: 0, w: PAGE.w, h: PAGE.h };
  const [x, y] = [Math.min(...boxes.map((b) => b.x)) - air, Math.min(...boxes.map((b) => b.y)) - air];
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) + air - x, h: Math.max(...boxes.map((b) => b.y + b.h)) + air - y };
}
