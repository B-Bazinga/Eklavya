import { afterEach, beforeEach, expect, test } from "vitest";
import { startStandin, type Standin } from "../../../tools/standin/server.ts";
import { ChalkReader, Layout, PAGE, askJson, toTex, makeDetails, streamChat, translateNotes, type Metered, type Notes } from "../src/index";
import { instructions } from "../src/harness/teacher";
import { fit, parseLoose, shapeOf } from "../src/sarvam/shape";
import { tokens } from "../src/sarvam/meter";

let sarvam: Standin;
beforeEach(async () => { sarvam = await startStandin({ delay: 0 }); });
afterEach(() => sarvam.close());
const measure = { text: (t: string, size: number) => t.length * size * 0.5, math: () => ({ w: 100, h: 30 }) };
const notes: Notes = { summary: "S", confused: "C", sections: [{ title: "One", beat: 0, paragraphs: [], points: [] }, { title: "Two", beat: 1, paragraphs: [], points: [] }] };

test("a long passage is kept whole and finds room on the board", () => {
  const text = Array.from({ length: 30 }, (_, i) => `Sentence number ${i} says something that a student has to know by heart.`);
  const reader = new ChalkReader();
  const marks = reader.feed(`@panel "P"\n@write "Proof"\n${text.join(" ")}\n- a **point** with $x$\n@end\n`).flatMap((l) => (l.type === "mark" ? [l.mark] : []));
  const parts = marks.filter((m) => m.kind === "write");
  expect(parts.length).toBeGreaterThan(1);
  expect(parts[0]).toMatchObject({ title: "Proof" });
  const all = parts.map((p) => p.text).join("\n");
  for (const t of text) expect(all).toContain(t);
  expect(all).toContain("- a point with x");
  const layout = new Layout(measure);
  let end = 0;
  let column = 0;
  for (const m of marks) {
    const d = layout.place(m)!;
    if (d.box.x !== column) [column, end] = [d.box.x, 0];
    expect(d.box.y).toBeGreaterThanOrEqual(end);
    end = d.box.y + d.box.h;
    expect(d.box.h).toBeLessThanOrEqual(PAGE.h);
  }
});

test("things without an announced diagram get one of their own, on the panel they were meant for", () => {
  const reader = new ChalkReader();
  const marks = reader.feed(`@panel "A"\n@diagram d 2x1\n@node x "X" 1,1\n@panel "B"\n@node y "Y" 1,2\n@node z "Z" 3,2\n@edge y z\n`).flatMap((l) => (l.type === "mark" ? [l.mark] : []));
  expect(marks.map((m) => m.kind)).toEqual(["panel", "diagram", "node", "panel", "diagram", "node", "node", "edge"]);
  expect(marks[5]).toMatchObject({ diagram: marks[4]!.id, cell: { col: 1, row: 2 } });
});

test("a passage that is closed on its last line", () => {
  const lines = new ChalkReader().feed(`@write "A"\nOne sentence. @end\n> Spoken.\n`);
  expect(lines[0]).toMatchObject({ mark: { kind: "write", text: "One sentence." } });
  expect(lines[1]).toMatchObject({ type: "say" });
});

test("JSON is asked for in words, and what comes back is made to fit", () => {
  const list = { type: "object", properties: { items: { type: "array", minItems: 1, maxItems: 2, items: { type: "object", properties: { t: { type: "string" }, n: { type: "integer" }, k: { type: "string", enum: ["a", "b"] } } } } } };
  expect(shapeOf(list)).toBe('{"items": [{"t": string, "n": whole number, "k": "a" | "b"}, ...] (1 to 2)}');
  const text = 'Here:\n```json\n{"items":[{"t":"$\\frac{a}{b} \\times \\sqrt{2}$","n":"3","k":"a","more":1},{"t":"x","n":1,"k":"z"},{"n":2,"k":"b"},{"t":"y","n":1,"k":"a"},]}\n```';
  expect(fit(list, parseLoose(text))).toEqual({ items: [{ t: "$\\frac{a}{b} \\times \\sqrt{2}$", n: 3, k: "a" }, { t: "", n: 2, k: "b" }] });
  expect(parseLoose('{"a":"one\\nTwo \\\\frac"}')).toEqual({ a: "one\nTwo \\frac" });
  expect(() => fit(list, { items: [] })).toThrow();
  expect(() => fit(list, [])).toThrow();
});

test("an arrow into a free cell brings what it says there, and never points at the wrong thing", () => {
  const read = (s: string) => new ChalkReader().feed(`@diagram d 3x2\n@node a "A" 1,1\n@node b "B" 2,1\n${s}\n`).flatMap((l) => (l.type === "mark" ? [l.mark] : [])).slice(3);
  expect(read('@arrow b 3,1 "to body"')).toMatchObject([{ kind: "node", text: "to body", cell: { col: 3, row: 1 } }, { kind: "edge", from: "b", text: "" }]);
  expect(read('@edge 1,1 2,1 "valve"')).toMatchObject([{ kind: "edge", from: "a", to: "b", text: "valve" }]);
  expect(read('@arrow a 2,1 "to lungs"')).toEqual([]);
});

test("a passage without its end is closed by the next command", () => {
  const lines = new ChalkReader().feed(`@write "A"\nOne sentence.\n> Spoken.\n`);
  expect(lines.map((l) => (l.type === "mark" ? l.mark.kind : l.type))).toEqual(["write", "say"]);
});

test.each([
  ["x = (-b ± sqrt(b^2 - 4ac))/(2a)", "x = \\frac{-b ± \\sqrt{b^2 - 4ac}}{2a}"],
  ["(b/2)^2 = b^2/4", "(\\frac{b}{2})^2 = \\frac{b^2}{4}"],
  ["x^2 + (b/a)x = -c/a", "x^2 + (\\frac{b}{a})x = -\\frac{c}{a}"],
  ["sqrt(49) = 7", "\\sqrt{49} = 7"],
  ["x = 2/4 = 1/2", "x = \\frac{2}{4} = \\frac{1}{2}"],
  ["(b^2 - 4ac)/(4a^2)", "\\frac{b^2 - 4ac}{4a^2}"],
  ["\\frac{a}{b} + c/d", "\\frac{a}{b} + c/d"],
  ["6CO_2 + 6H_2O -> C_6H_{12}O_6", "6CO_2 + 6H_2O \\to  C_6H_{12}O_6"],
  ["v = 3 \\text{ m/s}", "v = 3 \\text{ m/s}"],
])("a typed formula becomes LaTeX: %s", (typed, tex) => { expect(toTex(typed)).toBe(tex); });

test("a broken JSON answer is asked again from the other model", async () => {
  const asked: string[] = [];
  const reply = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }));
  const route = { http: "x", ws: "", fetch: async (_: string, i?: RequestInit) => { const { model } = JSON.parse(String(i!.body)); asked.push(model); return reply(asked.length === 1 ? '{"a": \n \n \n' : '{"a":1}'); } };
  expect(await askJson(route, { model: "sarvam-105b-conversations", name: "n", schema: { type: "object", properties: { a: { type: "integer" } } }, messages: [{ role: "system", content: "s" }] })).toEqual({ a: 1 });
  expect(asked).toEqual(["sarvam-105b-conversations", "glm5.3-flash"]);
});

test("the student's choice of detail reaches the teacher", () => {
  expect(instructions("en-IN", null, [], "", "deep")).toContain("derive instead of claiming");
  expect(instructions("en-IN", null, [], "", "short")).toContain("in a hurry");
});

test("everything is counted, also an answer that was not heard to its end", async () => {
  const seen: Metered[] = [];
  const route = { http: `http://127.0.0.1:${sarvam.port}`, ws: "", meter: (m: Metered) => void seen.push(m) };
  for await (const _ of streamChat(route, { model: "sarvam-105b", messages: [{ role: "user", content: "The student asks: why?" }] })) break;
  expect(seen).toHaveLength(1);
  expect(seen[0]).toMatchObject({ kind: "think" });
  expect(seen[0]!.rupees).toBeGreaterThan(0);
  expect(tokens("नमस्ते")).toBeGreaterThan(tokens("namast"));
});

test("every section is written out, and one that fails does not stop the others", async () => {
  const got: number[] = [];
  let n = 0;
  const http = `http://127.0.0.1:${sarvam.port}`;
  const route = { http, ws: "", fetch: (u: string, i?: RequestInit) => (n++ === 0 ? Promise.resolve(new Response("no", { status: 400 })) : fetch(u, i)) };
  await makeDetails({ route, title: "T", language: "en-IN", told: [{ beat: 0, by: "teacher", text: "Hello." }], signal: new AbortController().signal, onUsage: () => {} }, notes, () => "", (i) => void got.push(i));
  expect(got).toHaveLength(1);
});

test("translated details keep their form", async () => {
  const detail = "### Head\nText.\n| a | b |\n|---|---|\n| c | d |\n- point\n$$x^2$$\n```\ncode here\n```";
  const t = await translateNotes({ http: `http://127.0.0.1:${sarvam.port}`, ws: "" }, { ...notes, sections: [{ ...notes.sections[0]!, detail }] }, "en-IN", "hi-IN", new AbortController().signal);
  const lines = t.sections[0]!.detail!.split("\n");
  expect(lines).toHaveLength(10);
  expect(lines[0]).toMatch(/^### \S/);
  expect(lines[2]!.split("|")).toHaveLength(4);
  expect(lines.slice(6)).toEqual(["$$x^2$$", "```", "code here", "```"]);
  expect(lines[5]).toMatch(/^- \S/);
});
