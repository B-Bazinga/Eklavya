import { expect, test } from "vitest";
import { ChalkReader, Layout, drawIso, type IsoScene } from "../src";
import { align } from "../src/harness/kit";
import { PARTS, TONES } from "../src/board/iso";

const part = (p: Partial<IsoScene["parts"][number]>) => ({ part: "box", at: [0, 0, 0], size: [20, 20, 20], to: [], tone: "paper", label: "", ...p }) as IsoScene["parts"][number];

test("every part can be built in every tone, with no number missing", () => {
  for (const name of PARTS) for (const tone of TONES) {
    const f = drawIso({ parts: [part({ size: [100, 100, 4] }), part({ at: [60, 60, 4] }), part({ part: name, tone, at: [30, 30, 4], to: [[80, 30, 4], [80, 80, 40]], label: "A <b> & c" })] })!;
    expect(f.svg).not.toMatch(/NaN|undefined|Infinity/);
    expect(f.svg).toContain("A &lt;b&gt; &amp; c");
    expect(f.w).toBeGreaterThan(200);
  }
});

test("what stands in front is painted later, whatever the order of the parts", () => {
  const back = part({ at: [0, 0, 0], tone: "sindoor" }), front = part({ at: [30, 30, 0], tone: "leaf" }), above = part({ at: [0, 0, 20], tone: "jamun" });
  for (const parts of [[back, front, above], [above, front, back], [front, above, back]]) {
    const { svg } = drawIso({ parts })!;
    const body = svg.slice(svg.indexOf("</defs>"));
    expect(body.indexOf("#eda697")).toBeLessThan(body.indexOf("#b5d3a4"));
    expect(body.indexOf("#eda697")).toBeLessThan(body.indexOf("#c8a9d1"));
  }
});

test("names do not lie on each other", () => {
  const parts = [part({ size: [150, 100, 4] }), ...Array.from({ length: 10 }, (_, i) => part({ at: [10 * i, 40, 4], size: [8, 8, 10], label: `Name ${i}` }))];
  const { svg } = drawIso({ parts })!;
  const at = [...svg.matchAll(/<text x="([-\d.]+)" y="([-\d.]+)" text-anchor="(\w+)" font-size="([\d.]+)"/g)].map((m) => ({ side: m[3], y: Number(m[2]), size: Number(m[4]) }));
  expect(at).toHaveLength(10);
  for (const a of at) for (const b of at) if (a !== b && a.side === b.side) expect(Math.abs(a.y - b.y)).toBeGreaterThan(a.size);
});

test("explanations of a quiz stand at their options", () => {
  expect(align(["lava", "ash", "gas", ""], 1, 4)).toEqual(["lava", "", "ash", "gas"]);
  expect(align(["lava", "", "ash", "gas"], 1, 4)).toEqual(["lava", "", "ash", "gas"]);
  expect(align(["No", ""], 0, 2)).toEqual(["", "No"]);
  expect(align([], 0, 2)).toEqual([]);
});

test("nonsense from a model does no harm", () => {
  expect(drawIso({ parts: [] })).toBeNull();
  expect(drawIso({ parts: [part({ part: "arrow" })] })).toBeNull();
  const f = drawIso({ parts: [part({ at: [], size: [] }), part({ at: [1e9, NaN, -5], size: [-3, 0, 1e9] }), part({ part: "pipe", to: [[1], [5, 5]] }), part({ part: "arrow", to: [] })] })!;
  expect(f.svg).not.toMatch(/NaN|Infinity/);
});

test("a figure gets its place on the board and its caption", () => {
  const layout = new Layout({ text: (t, s) => t.length * s * 0.5, math: () => ({ w: 1, h: 1 }) });
  const marks = new ChalkReader().feed('@panel "P"\n@figure dam "How a dam works" "a dam with a reservoir and a turbine below it"\n').flatMap((l) => (l.type === "mark" ? [l.mark] : []));
  expect(marks[1]).toMatchObject({ kind: "sketch", brief: "a dam with a reservoir and a turbine below it", text: "How a dam works" });
  for (const m of marks) layout.place(m);
  const d = layout.picture("dam", { src: "data:x", w: 600, h: 400, credit: "" })!;
  expect(d.items.map((i) => i.t)).toEqual(["image", "text"]);
});
