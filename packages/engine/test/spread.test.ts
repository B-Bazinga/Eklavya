import { expect, it } from "vitest";
import { ChalkReader, Spreader, spread, type Line } from "../src";

const read = (script: string) => { const r = new ChalkReader(); return [...r.feed(script), ...r.end()]; };
/** Every sentence with the names of what is drawn while it is said. */
const beats = (lines: Line[]) => lines.reduce<string[][]>((all, l) => { if (l.type === "say") all.push([]); else if (l.type === "mark") (all.at(-1) ?? all[all.push([]) - 1]!).push(l.mark.id); return all; }, []);

// As the model wrote it in the first live lesson: one sentence, the whole diagram, then the explanation.
const LIVE = `@panel "Light stage"
> The light stage happens in the thylakoid.
@diagram light 3x3
@node sun "Sunlight" 1,1
@node water "Water" 1,2
@node thylakoid "Thylakoid" 2,1
@node atp "ATP" 3,1
@node oxygen "Oxygen" 3,3
@edge sun thylakoid "energy"
@edge water thylakoid
@edge thylakoid atp
@edge thylakoid oxygen "leaves"
> Sunlight hits the green membrane first.
> Then water is split.
> Its oxygen goes out into the air.
> What stays is energy, packed as ATP.
@bullet "ATP carries energy"`;

it("the parts of a diagram come with the sentences that talk about them", () => {
  const b = beats(spread(read(LIVE)));
  expect(b.map((x) => x.length > 0)).toEqual([true, true, true, true, true, true]);
  expect(b[1]).toEqual(["light", "thylakoid"]);
  expect(b[2]).toEqual(["sun", "sun_thylakoid"]);
  expect(b[3]).toEqual(["water", "water_thylakoid"]);
  expect(b[4]).toEqual(["oxygen", "thylakoid_oxygen"]);
  expect(b[5]).toEqual(["atp", "thylakoid_atp", "atp_carries_energy"]);
});

it("the diagram knows all of its parts before the first is drawn, and nothing is lost", () => {
  const lines = read(LIVE);
  const out = spread(lines);
  expect(out).toHaveLength(lines.length);
  const d = out.find((l) => l.type === "mark" && l.mark.kind === "diagram");
  if (d?.type !== "mark" || d.mark.kind !== "diagram") throw new Error("no diagram");
  expect([d.mark.nodes!.length, d.mark.edges!.length]).toEqual([5, 4]);
});

it("the first sentence never waits, and what points at something comes after it", () => {
  const s = new Spreader();
  const lines = read('@panel "P"\n@diagram d\n@node a "Alpha"\n> First words.\n@node b "Bravo"\n@circle b\n> Something else.\n> Now bravo comes.\n');
  const out = lines.map((l) => s.take(l));
  expect(out[3]).toEqual([{ type: "say", text: "First words." }]);
  const rest = beats([lines[3]!, ...s.end()]);
  expect(rest).toEqual([["d", "a"], [], ["b", "circle_b"]]);
});

it("steps of a circle stay in their order and their number is right", () => {
  const out = spread(read('@panel "P"\n> One.\n@cycle c 2 "Round"\n@step "Rain"\n@step "River"\n@step "Sea"\n> Two.\n> Three.\n'));
  expect(beats(out).slice(1)).toEqual([["c", "rain"], ["river"], ["sea"]]);
  const c = out.find((l) => l.type === "mark" && l.mark.kind === "cycle");
  expect(c?.type === "mark" && c.mark.kind === "cycle" && c.mark.steps).toBe(3);
});

it("the same panel is not opened twice, and the student can ask for other notes", () => {
  const r = new ChalkReader();
  expect(r.feed('@panel "Two stages"\n@panel "Two stages."\n')).toHaveLength(1);
  expect(r.feed("@notes english full\n")).toEqual([{ type: "style", words: "english", notes: "full" }]);
});

// The second section of the first lesson with the new instructions: everything is said, then everything is drawn.
const LATE = `@panel "Light reaction"
> The light reactions begin in the membrane.
> Two photosystems sit there.
> The first one splits water into its parts.
> Oxygen leaves the plant.
> Electrons go on along the chain.
> They fill up ATP and NADPH.
> source: Unit 4, page 11.
@write "Light reactions"
They need light.
@end
@diagram d "Light"
@node water "Water"
@node oxygen "Oxygen"
@node atp "ATP"
@edge water oxygen
@edge water atp
@bullet "Water is split" leaf
@bullet "ATP carries energy"`;

it("what is drawn after everything was said goes back to its sentences", () => {
  const lines = read(LATE);
  expect(lines.filter((l) => l.type === "say")).toHaveLength(6);
  const s = new Spreader();
  expect(lines.slice(0, 2).flatMap((l) => s.take(l))).toHaveLength(2);
  const b = beats(spread(lines));
  expect(b.flat()).toHaveLength(10);
  expect(b.at(-1)!.length).toBeLessThan(5);
  expect(b.filter((x) => x.length).length).toBeGreaterThanOrEqual(5);
  expect(b.findIndex((x) => x.includes("water"))).toBe(3);
  expect(b.findIndex((x) => x.includes("water_is_split"))).toBe(3);
});

it("many notes at once are shared out to the sentences after them", () => {
  const b = beats(spread(read('@panel "P"\n> A valve is a door.\n> There are four.\n@bullet "Tricuspid"\n@bullet "Pulmonary"\n@bullet "Mitral"\n@bullet "Aortic"\n> They stop the blood from going back.\n> The mitral one is on the left.\n> The last is the aortic valve.\n')));
  expect(b.slice(2).every((x) => x.length > 0 && x.length < 3)).toBe(true);
  expect(b.at(-1)).toEqual(["aortic"]);
});

it("notes without a diagram are spread too, and sentences without drawings are not lost", () => {
  const b = beats(spread(read('@panel "P"\n> One thing.\n> Force makes it faster.\n> Mass makes it slower.\n> So both count.\n@bullet "More force, faster"\n@bullet "More mass, slower"\n')));
  expect(b.slice(1).map((x) => x.length)).toEqual([0, 1, 1, 0]);
  expect(spread(read("> One.\n> Two.\n> Three.\n"))).toHaveLength(3);
});

it("asks a question once, also when it was written twice", () => {
  const lines = spread(read("> The grid must stay in balance.\n> So every second counts.\n> Now tell me, why can it not wait?\n@ask \"Why can it not wait?\"\n"));
  expect(lines).toEqual([{ type: "say", text: "The grid must stay in balance." }, { type: "say", text: "So every second counts." }, { type: "ask", text: "Now tell me, why can it not wait?" }]);
  const other = spread(read("> One.\n> Is it warm?\n@ask \"What would you do with the ice now?\"\n"));
  expect(other.map((l) => l.type)).toEqual(["say", "say", "ask"]);
});
