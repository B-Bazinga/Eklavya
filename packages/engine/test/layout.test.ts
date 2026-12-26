import { describe, expect, it } from "vitest";
import { ChalkReader, compile, Layout, readStroke, textOf, toExcalidraw, overlaps, PANEL, type Box, type Drawing, type Mark } from "../src";

const measure = {
  text: (t: string, size: number, bold?: boolean) => t.length * size * (bold ? 0.52 : 0.48),
  math: (tex: string) => ({ w: tex.length * 13, h: 40 }),
};
function draw(script: string) {
  const reader = new ChalkReader();
  const layout = new Layout(measure);
  const marks = [...reader.feed(script), ...reader.end()].flatMap((l) => (l.type === "mark" ? [l.mark] : []));
  const drawings = new Map<string, Drawing>();
  for (const m of marks) {
    const d = layout.place(m);
    if (d) drawings.set(m.id, d);
  }
  return { marks, drawings, layout };
}
const CONTAINERS = new Set(["diagram", "cycle", "timeline", "circle", "underline", "highlight", "strike", "point", "edge", "arrow"]);
function collisions(marks: Mark[], drawings: Map<string, Drawing>) {
  const solid = marks.filter((m) => !CONTAINERS.has(m.kind) && drawings.has(m.id));
  const hits: string[] = [];
  solid.forEach((a, i) => solid.slice(i + 1).forEach((b) => {
    if (overlaps(drawings.get(a.id)!.box, drawings.get(b.id)!.box, -1)) hits.push(`${a.id} / ${b.id}`);
  }));
  return hits;
}
const inside = (b: Box, p: Box) => b.x >= p.x - 1 && b.y >= p.y - 1 && b.x + b.w <= p.x + p.w + 1 && b.y + b.h <= p.y + p.h + 1;

const FULL = `@panel "Where the energy comes out"
@note "One glucose is broken in three stages, and most of the energy comes out in the last one."
@bullet "Glycolysis gives 2 ATP"
@bullet "The Krebs cycle gives 2 ATP"
@heading "Remember"
@note "NADH and FADH2 are not energy yet."
@math "C_6H_{12}O_6 + 6O_2 \\to 6CO_2"
@diagram d 3x4 "Inside the cell"
@node glucose "Glucose" 1,1
@node pyruvate "Two pyruvate" 3,1 round
@node acetyl "Acetyl coenzyme A" 3,2 circle
@node krebs "Krebs cycle" 2,3 diamond
@node out "Carbon dioxide leaves" 1,4 cloud
@edge glucose pyruvate "glycolysis"
@edge pyruvate acetyl "loses CO2"
@edge acetyl krebs
@edge krebs out "breathed out"
@edge out krebs
@circle krebs`;

describe("layout", () => {
  it("draws every mark of a full panel without overlaps, inside the panel", () => {
    const { marks, drawings } = draw(FULL);
    expect(drawings.size).toBe(marks.length);
    expect(collisions(marks, drawings)).toEqual([]);
    for (const [id, d] of drawings) if (id !== "circle_krebs") expect(inside(d.box, Layout.panelBox(d.panel)), id).toBe(true);
  });

  it("starts another panel when one is full", () => {
    const { marks, drawings, layout } = draw('@panel "Long"\n' + Array.from({ length: 40 }, (_, i) => `@note "Sentence number ${i} says something about the subject at some length."`).join("\n"));
    expect(layout.panels).toBeGreaterThan(1);
    expect(collisions(marks, drawings)).toEqual([]);
    for (const d of drawings.values()) expect(inside(d.box, Layout.panelBox(d.panel))).toBe(true);
  });

  it("never moves what is already there", () => {
    const { marks, drawings } = draw(FULL);
    const again = new Layout(measure);
    marks.slice(0, 12).forEach((m) => expect(again.place(m)).toEqual(drawings.get(m.id)));
  });

  it("keeps labels off the nodes", () => {
    const { marks, drawings } = draw(FULL);
    const nodes = marks.filter((m) => m.kind === "node").map((m) => drawings.get(m.id)!.box);
    for (const m of marks) {
      if (m.kind !== "edge") continue;
      for (const item of drawings.get(m.id)!.items) {
        if (item.t !== "text") continue;
        const w = measure.text(item.text, item.size);
        const box = { x: item.x - w / 2, y: item.y - item.size * 0.8, w, h: item.size };
        for (const n of nodes) expect(overlaps(n, box), `${item.text}`).toBe(false);
      }
    }
  });

  it("holds for every size of diagram, completely filled", () => {
    for (let cols = 1; cols <= 5; cols++)
      for (let rows = 1; rows <= 5; rows++) {
        const nodes = Array.from({ length: cols * rows }, (_, i) => `@node n${i} "Quite a long name ${i}"`).join("\n");
        const { marks, drawings } = draw(`@panel "Grid"\n@diagram g ${cols}x${rows} "Full"\n${nodes}`);
        expect(collisions(marks, drawings), `${cols}x${rows}`).toEqual([]);
        for (const d of drawings.values()) expect(inside(d.box, Layout.panelBox(d.panel))).toBe(true);
      }
  });

  it("draws cycles, timelines, tables and plots", () => {
    const { marks, drawings } = draw(`@panel "All kinds"
@cycle c 4 "Water cycle"
@step "Evaporation"
@step "Condensation"
@step "Rain"
@step "Rivers run to the sea"
@panel "More"
@table Stage | Where | ATP
@row Glycolysis | Cytoplasm | 2
@row Electron transport | Inner membrane | 28
@timeline t 3 "Freedom"
@event "1857" "First war of independence"
@event "1942" "Quit India"
@event "1947" "Independence"
@panel "Graph"
@plot "x^2 - 2x" -2..4 "y = x² − 2x"`);
    expect(drawings.size).toBe(marks.length);
    expect(collisions(marks, drawings)).toEqual([]);
    expect(PANEL.w).toBe(1120);
  });

  it("goes around a node that stands in the way", () => {
    const { drawings } = draw('@diagram d 3x1\n@node a "A" 1,1\n@node b "B" 2,1\n@node c "C" 3,1\n@edge a c');
    const line = drawings.get("a_c")!.items[0]!;
    const b = drawings.get("b")!.box;
    if (line.t !== "line") throw new Error("no line");
    for (const [x, y] of line.points) expect(x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h).toBe(false);
  });
});

describe("formulas for plots", () => {
  it.each([["x^2", 3, 9], ["2x + 1", 2, 5], ["-x^2", 2, -4], ["sin(x)", 0, 0], ["3sin(pi x)", 0.5, 3], ["y = 1/x", 4, 0.25], ["2^-x", 1, 0.5], ["(x+1)(x-1)", 3, 8], ["e^x", 0, 1], ["sqrt(x) / 2", 16, 2]])("%s", (text, x, y) => {
    expect(compile(text)!(x)).toBeCloseTo(y);
  });
  it("refuses anything else", () => {
    for (const bad of ["alert(1)", "x +", "((x)", "", "constructor", "x; y"]) expect(compile(bad)).toBeNull();
  });
});

describe("the student's pen", () => {
  const box = (x: number, y: number) => ({ x, y, w: 120, h: 60 });
  const targets = [{ id: "sun", text: "Sun", box: box(0, 0) }, { id: "eye", text: "Your eye", box: box(400, 0) }];
  const ring = (cx: number, cy: number, r: number) => Array.from({ length: 30 }, (_, i) => [cx + r * Math.cos(i / 4.6), cy + r * Math.sin(i / 4.6)] as [number, number]);
  it("understands rings, lines, underlining and pointing", () => {
    expect(readStroke(ring(60, 30, 80), targets)).toBe('circled "Sun" (sun)');
    expect(readStroke([[5, 70], [60, 72], [118, 69]], targets)).toBe('underlined "Sun" (sun)');
    expect(readStroke([[2, 34], [60, 30], [118, 28]], targets)).toBe('crossed out "Sun" (sun)');
    expect(readStroke([[125, 90], [260, 120], [395, 50]], targets)).toBe('drew a line from "Sun" (sun) to "Your eye" (eye)');
    expect(readStroke([[430, 30], [440, 36]], targets)).toBe('pointed at "Your eye" (eye)');
  });
  it("leaves free drawings to the eyes of a model", () => {
    expect(readStroke(ring(250, 400, 60), targets)).toBeNull();
    expect(readStroke([[0, 500], [40, 420], [80, 500], [20, 450]], targets)).toBeNull();
  });
});

it("a board can be opened in Excalidraw", () => {
  const { drawings, marks } = draw(FULL);
  const file = JSON.parse(toExcalidraw([...drawings.values()]));
  expect(file.elements.length).toBeGreaterThan(40);
  expect(file.elements.every((e: { x: number; y: number; width: number }) => [e.x, e.y, e.width].every(Number.isFinite))).toBe(true);
  expect(marks.map(textOf)).toContain("Glycolysis gives 2 ATP");
});
