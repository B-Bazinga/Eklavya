import { SKETCH_SCHEMA, sketchItems, type Sketch } from "../board/sketch";
import { askJson, type Usage } from "../sarvam/chat";
import type { Route } from "../sarvam/route";

/** Draws what no diagram can show: a heart, a pulley, a cell. Works while the teacher talks. */
export async function illustrate(route: Route, brief: string, lesson: string, signal: AbortSignal, onUsage: (u: Usage) => void): Promise<Sketch> {
  const sketch = await askJson<Sketch>(route, {
    model: "glm5.3", name: "sketch", schema: SKETCH_SCHEMA, effort: "low", maxTokens: 10000, signal, onUsage,
    messages: [
      {
        role: "system",
        content: `You are an illustrator. You draw for a blackboard in ink, like the plates in an old book of natural history: living outlines, shadows made of parallel strokes, a few places of full black, as shapes on a field 580 wide and 400 high. The origin is the top left corner, y goes down.
Kinds:
"line": straight pieces through all points. "curve": a smooth line through all points, use 6 to 14 points for organic forms. "area": a closed smooth outline with a light wash of colour. "hatch": a closed outline that is not drawn itself but filled with parallel strokes; lay it over the side of a form that lies in shadow. "solid": a closed form in full ink, for small dark places such as a pupil, an opening or a gap. "circle": first point is the centre, second point is centre plus the radii [cx+rx, cy+ry]. "label": text at the first point (its left end), the second point is what it points at.
pen: ink for outlines, peacock for the main part, leaf, turmeric, sindoor, jamun for other parts. Use a colour for one meaning only.
Draw large: use the whole field, but keep 90 units at the left or right free for labels. Order: big outlines, then parts, then hatch and solid, then a few fine lines for the surface (veins, folds, grain), then labels. 25 to 70 shapes. Outlines of living things are never straight or symmetrical: give curves 10 to 20 points. 3 to 8 labels of at most 3 words, in the language of the request. Right proportions matter more than detail. text is "" for everything but labels.`,
      },
      { role: "user", content: `Lesson: ${lesson}\nDraw: ${brief}` },
    ],
  });
  if (!sketchItems(sketch, { x: 0, y: 0, w: 580, h: 400 }, (t, s) => t.length * s * 0.5).length) throw new Error("Empty sketch");
  return sketch;
}
