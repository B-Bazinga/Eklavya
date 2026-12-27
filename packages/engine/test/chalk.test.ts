import { describe, expect, it } from "vitest";
import { BeatMaker, ChalkReader, type Line, type Mark } from "../src";

const read = (script: string, piece = script.length || 1) => {
  const reader = new ChalkReader();
  const lines: Line[] = [];
  for (let i = 0; i < script.length; i += piece) lines.push(...reader.feed(script.slice(i, i + piece)));
  lines.push(...reader.end());
  return { reader, lines, marks: lines.flatMap((l) => (l.type === "mark" ? [l.mark] : [])) };
};
const one = <K extends Mark["kind"]>(marks: Mark[], kind: K) => marks.find((m) => m.kind === kind) as Extract<Mark, { kind: K }>;

const LEAF = `@panel "How a leaf makes food"
> Everything a leaf needs comes in from outside.
@diagram leaf 3x2
@node sun "Sunlight" 1,1 circle turmeric
@node cell "Leaf cell" 2,1 box leaf
@edge sun cell "energy"
> Light carries the energy, but light is not food yet.
@underline sun
@math "6CO_2 + 6H_2O \\rightarrow C_6H_{12}O_6 + 6O_2"
@ask "So what happens at night?"`;

describe("reading chalk script", () => {
  it("does not say aloud what a figure should look like", () => {
    const { lines } = read('> Look at the box.\n@figure box "energy in and out" "Balance"\nA box with an arrow in from the left.\n> That is the balance.\n@figure b "more" "Two"\n> A box with an arrow labelled 360 J.\nPlain words are said.');
    expect(lines.flatMap((l) => (l.type === "say" ? [l.text] : []))).toEqual(["Look at the box.", "That is the balance.", "Plain words are said."]);
  });

  it("gives the same result however the text is cut into pieces", () => {
    const whole = read(LEAF).lines;
    expect(whole).toHaveLength(10);
    for (const size of [1, 3, 7, 50]) expect(read(LEAF, size).lines).toEqual(whole);
  });

  it("gives a sentence out as soon as its line is complete", () => {
    const r = new ChalkReader();
    expect(r.feed("> Light carries")).toEqual([]);
    expect(r.feed(" energy.\n@no")).toEqual([{ type: "say", text: "Light carries energy." }]);
  });

  it("keeps Indian scripts, vowel signs included", () => {
    const { lines, marks } = read('> पत्ती को धूप चाहिए।\n@note "ఆకు ఆహారం" leaf\n@underline "ఆకు ఆహారం"');
    expect(lines[0]).toEqual({ type: "say", text: "पत्ती को धूप चाहिए।" });
    expect(one(marks, "note").text).toBe("ఆకు ఆహారం");
    expect(one(marks, "underline").target).toBe(one(marks, "note").id);
  });

  it("speaks a line whose > was forgotten, and leaves out Markdown signs", () => {
    expect(read("**Light** is energy.").lines).toEqual([{ type: "say", text: "Light is energy." }]);
  });
});

describe("repair", () => {
  it("moves a node from a taken cell to the nearest free one", () => {
    const { marks, reader } = read('@diagram d 2x2\n@node a "A" 1,1\n@node b "B" 1,1\n@node c "C" 9,9');
    const cells = marks.flatMap((m) => (m.kind === "node" ? [`${m.cell.col},${m.cell.row}`] : []));
    expect(new Set(cells).size).toBe(3);
    expect(cells[2]).toBe("2,2");
    expect(reader.troubles.every((t) => t.fixed)).toBe(true);
  });

  it("never drops a node because the announced size was too small", () => {
    const { lines, reader } = read('@diagram d 1x1\n@node a "A" 1,1\n@node b "B" 1,1\n> Next.');
    expect(lines.filter((l) => l.type === "mark" && l.mark.kind === "node")).toHaveLength(2);
    expect(reader.troubles).toEqual([]);
    expect(lines.at(-1)).toEqual({ type: "say", text: "Next." });
  });

  it("finds a mark by a misspelt name or by its text", () => {
    const { marks } = read('@diagram d 2x1\n@node pyruvate "Pyruvate" 1,1\n@node acetyl "Acetyl CoA" 2,1\n@edge pyruvat acetyl_coa\n@circle pyruvte');
    expect(one(marks, "edge")).toMatchObject({ from: "pyruvate", to: "acetyl" });
    expect(one(marks, "circle").target).toBe("pyruvate");
  });

  it("does not invent a target that is not there", () => {
    const { marks, reader } = read('@note "Glucose"\n@circle mitochondrion');
    expect(marks).toHaveLength(1);
    expect(reader.troubles[0]?.fixed).toBe(false);
  });

  it("turns common colour and shape names into ours", () => {
    const { marks } = read('@diagram d 1x1\n@node a "A" 1,1 oval red');
    expect(one(marks, "node")).toMatchObject({ shape: "circle", pen: "sindoor" });
  });

  it("does not take the name of a node for its colour or shape", () => {
    const { marks } = read('@diagram d 1x1\n@node red "Red cell" 1,1 box leaf');
    expect(one(marks, "node")).toMatchObject({ id: "red", pen: "leaf", shape: "box" });
  });

  it("gives every mark its own id", () => {
    const { marks } = read('@note "Same"\n@note "Same"\n@note "Same"');
    expect(new Set(marks.map((m) => m.id)).size).toBe(3);
  });

  it("accepts a text whose closing quote never came", () => {
    expect(one(read('@note "Cut off her').marks, "note").text).toBe("Cut off her");
  });

  it("closes code when the end was forgotten", () => {
    const { marks, lines } = read("@code\nfor i in range(3):\n    print(i)\n> This prints three numbers.");
    expect(one(marks, "code").text).toBe("for i in range(3):\n    print(i)");
    expect(lines.at(-1)?.type).toBe("say");
  });

  it("keeps rows as wide as their table", () => {
    const { marks } = read("@table Stage | ATP\n@row Glycolysis | 2 | extra\n@row Krebs");
    expect(marks.flatMap((m) => (m.kind === "row" ? [m.cells] : []))).toEqual([["Glycolysis", "2"], ["Krebs", ""]]);
  });

  it("survives nonsense", () => {
    const junk = '@\n@@@\n@node\n@edge a\n@diagram\n@plot\n@row\n@step "x"\n@table\n""\n@ask\n@circle';
    expect(() => read(junk, 2)).not.toThrow();
  });
});

describe("beats", () => {
  it("puts marks with the sentence before them", () => {
    const maker = new BeatMaker();
    const beats = read(LEAF).lines.flatMap((l) => maker.take(l)).flatMap((e) => (e.type === "beat" ? [e.beat] : []));
    expect(beats.map((b) => b.marks.length)).toEqual([1, 4, 2, 0]);
    expect(beats.at(-1)?.ask).toBe(true);
  });

  it("a new panel waits until the sentence before it is over", () => {
    const maker = new BeatMaker();
    const beats = read('> One.\n@note "a"\n@panel "Two"\n> Two.').lines.flatMap((l) => maker.take(l)).flatMap((e) => (e.type === "beat" ? [e.beat] : []));
    expect(beats.map((b) => [b.say, b.marks.length])).toEqual([["One.", 1], ["", 1], ["Two.", 0]]);
  });

  it("goes on correctly after a lesson was opened again", () => {
    const first = read('@diagram d 2x1\n@node a "A" 1,1');
    const again = new ChalkReader();
    again.restore(first.reader.marks());
    const lines = [...again.feed('@node b "B" 1,1\n@edge a b\n'), ...again.end()];
    expect(lines).toMatchObject([{ mark: { kind: "node", cell: { col: 2, row: 1 } } }, { mark: { kind: "edge", from: "a", to: "b" } }]);
  });
});

it("reads names, numbers and charts", () => {
  const r = new ChalkReader();
  const marks = r.feed('@term "Economic dispatch" "the cheapest plants run first"\n@fact "22" "districts" sindoor\n@fact "This is a whole sentence and no number" "x"\n@chart bar cap "Capacity" "GW"\nCoal | 1,218\nSolar: 92.5 GW\nnonsense\n@end\n@chart leaf "Way"\na --> b\n@end\n').map((l) => (l.type === "mark" ? l.mark : null));
  expect(marks).toMatchObject([{ kind: "term", text: "Economic dispatch", pen: "peacock" }, { kind: "fact", text: "22", means: "districts", pen: "sindoor" }, { kind: "bullet" }, { kind: "chart", form: "bar", unit: "GW", data: [{ label: "Coal", value: 1218 }, { label: "Solar", value: 92.5 }] }, { kind: "mermaid" }]);
});

it("says the names of things, never their ids", () => {
  const r = new ChalkReader();
  const lines = r.feed('@mermaid grid_2 "The grid"\ngen[Power plants] --> plan[Schedule]\n@end\n> First grid_2.gen send power, then `grid_2.plan` follows in grid_2.\n> It costs 2.5 rupees, e.g. in U.P. or on vercel.com.\n');
  expect(lines.flatMap((l) => (l.type === "say" ? [l.text] : []))).toEqual(["First Power plants send power, then Schedule follows in The grid.", "It costs 2.5 rupees, e.g. in U.P. or on vercel.com."]);
});
