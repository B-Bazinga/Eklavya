import { afterEach, beforeEach, expect, test } from "vitest";
import { startStandin, type Standin } from "../../../tools/standin/server.ts";
import { translate, answer, asQuery, cardsToAnki, cut, due, embed, find, makeCards, makeNotes, makePodcast, partsOfPodcast, makeQuiz, newCard, notesToMarkdown, preview, readDocument, shuffled, readExa, sketchItems, wavHead, transcript, translateNotes, type Told } from "../src";

let s: Standin;
beforeEach(async () => { s = await startStandin({ delay: 0 }); });
afterEach(() => s.close());
const route = () => ({ http: `http://127.0.0.1:${s.port}`, ws: "" });
const signal = new AbortController().signal;
const told: Told[] = [{ beat: 0, by: "teacher", text: "Light is mixed." }, { beat: 3, by: "teacher", text: "Blue scatters.", board: "Air" }, { beat: 4, by: "student", text: "Why?" }];
const job = () => ({ route: route(), title: "Sky", language: "en-IN" as const, told, signal, onUsage() {} });

test("notes, cards, quiz and podcast come from the lesson and point at real sentences", async () => {
  const notes = await makeNotes(job());
  expect(notes.sections.flatMap((x) => [x.beat, ...x.paragraphs.map((p) => p.beat)]).every((b) => told.some((t) => t.beat === b))).toBe(true);
  const cards = await makeCards(job());
  // "Air molecules" is not on this board, so that card becomes a plain question.
  expect(cards.map((c) => c.kind)).toEqual(["question", "gap", "question", "question"]);
  expect(cards[0]!.doodle).toBe("wind");
  const drawn = await makeCards({ ...job(), told: [{ beat: 2, by: "teacher", text: "Look.", board: "Sun; Air molecules" }] });
  expect(drawn[0]!.kind).toBe("board");
  const quiz = await makeQuiz(job());
  expect(quiz.map((q) => q.kind)).toEqual(["choice", "truth", "order", "choice"]);
  expect(quiz[0]!.wrong).toHaveLength(4);
  expect(quiz[2]!.wrong).toBeUndefined();
  const parts = await makePodcast(job());
  expect(parts.map((p) => p.title)).toEqual(["Marbles in a market", "Where the red goes"]);
  expect(parts[0]!.lines.map((l) => l.who).slice(0, 2)).toEqual(["A", "B"]);
  // An older podcast gets parts of about a minute that begin with the one who tells.
  const lines = Array.from({ length: 40 }, (_, i) => ({ who: (i % 2 ? "B" : "A") as "A" | "B", at: i * 5.3 }));
  expect(partsOfPodcast(lines, 212).map((i) => lines[i]!.who)).toEqual(["A", "A", "A"]);
  expect(transcript(told)).toBe("[0] Light is mixed.\n[3] Blue scatters.  {board: Air}\n[4] STUDENT: Why?");
  const md = notesToMarkdown("Sky", notes, [{ title: "Paper", page: 2 }, { title: "Wiki", url: "https://x.org" }]);
  expect(md).toContain("## Often confused");
  expect(md).toContain("- Paper, page 2\n- [Wiki](https://x.org)");
});

test("options are mixed, the same way for the same seed, and never left as they were", () => {
  for (let seed = 0; seed < 400; seed++) {
    const m = shuffled(4, seed);
    expect([...m].sort()).toEqual([0, 1, 2, 3]);
    expect(m).not.toEqual([0, 1, 2, 3]);
    expect(shuffled(4, seed)).toEqual(m);
  }
  const first = Array.from({ length: 4000 }, (_, s) => shuffled(4, s)[0]);
  for (const k of [0, 1, 2, 3]) expect(first.filter((f) => f === k).length).toBeGreaterThan(700);
  expect(shuffled(1, 3)).toEqual([0]);
});

test("translation leaves formulas alone", async () => {
  const notes = await makeNotes(job());
  const hindi = await translateNotes(route(), notes, "en-IN", "hi-IN", signal);
  expect(hindi.summary).toMatch(/^hi: Sunlight/);
  expect(hindi.sections[1]!.paragraphs[0]!.text).toContain("$\\frac{1}{\\lambda^4}$");
  const sent = s.seen.filter((x) => x.path === "/translate").map((x) => (x.body as { input: string }).input);
  expect(sent.some((t) => t.includes("lambda"))).toBe(false);
});

test("many texts are translated with a few requests, each in its place", async () => {
  const texts = Array.from({ length: 200 }, (_, i) => (i % 50 === 7 ? `Two lines,\nnumber ${i}` : i % 40 === 3 ? "$x$" : `Sentence number ${i} with $x_{${i}}$ in it.`));
  const hindi = await translate(route(), texts, "en-IN", "hi-IN", signal);
  expect(hindi).toHaveLength(200);
  expect(hindi[10]).toBe("hi: Sentence number 10 with $x_{10}$ in it.");
  expect(hindi[7]).toContain("number 7");
  expect(hindi[3]).toBe("$x$");
  expect(s.seen.filter((x) => x.path === "/translate").length).toBeLessThan(20);
});

test("lines that ran together are asked for again, half as many at once", async () => {
  const texts = Array.from({ length: 120 }, (_, i) => (i === 100 ? "These are glued." : `Sentence number ${i}.`));
  const urdu = await translate(route(), texts, "en-IN", "ur-IN", signal);
  expect(urdu).toEqual(texts.map((x) => `ur: ${x}`));
  expect(s.seen.filter((x) => x.path === "/translate").length).toBeLessThan(20);
});

test("cards come back later after a good answer and soon after a bad one", () => {
  const now = new Date("2026-12-26T10:00:00Z");
  let c = newCard({ front: "f", back: "b", beat: 0 }, "1", now);
  expect(due([c], now)).toHaveLength(1);
  const p = preview(c, now);
  expect(p.again).toMatch(/min/);
  expect(p.easy).toMatch(/day/);
  c = answer(c, "easy", now);
  expect(due([c], now)).toHaveLength(0);
  // Stored cards have their dates as text.
  const stored = JSON.parse(JSON.stringify(c));
  expect(due([stored], new Date("2027-03-01"))).toHaveLength(1);
  expect(+new Date(answer(stored, "good", new Date("2027-03-01")).memory.due)).toBeGreaterThan(+new Date("2027-03-01"));
});

test("a document is read page by page and searched by word and meaning", async () => {
  const steps: string[] = [];
  const pages = await readDocument(route(), new Blob(["%PDF"]), "a.pdf", "en-IN", signal, (a, b) => steps.push(`${a}/${b}`));
  expect(pages.map((p) => p.page)).toEqual([1, 2]);
  expect(pages[0]!.text).toMatch(/^# Light in the atmosphere\n\nRayleigh/);
  expect(pages[0]!.text).not.toContain("Journal");
  expect(steps.at(-1)).toBe("2/2");
  const pieces = cut(pages, "a.pdf");
  const vectors = await embed(route(), pieces.map((p) => p.text));
  pieces.forEach((p, i) => { p.vector = vectors[i]!; });
  const [v] = await embed(route(), [asQuery("measured intensity at 400 nm")]);
  expect(find(pieces, "measured intensity at 400 nm", 1, v)[0]!.page).toBe(2);
  expect(find(pieces, "zebra", 3)).toEqual([]);
});

test("long pages are cut at sentences and keep their page number", () => {
  const long = Array.from({ length: 200 }, (_, i) => `Sentence number ${i} is here.`).join(" ");
  const pieces = cut([{ page: 7, text: long }], "b");
  expect(pieces.length).toBeGreaterThan(2);
  expect(pieces.every((p) => p.page === 7 && p.text.split(/\s+/).length <= 305)).toBe(true);
  expect(pieces.map((p) => p.text).join(" ").replace(/\s+/g, " ")).toBe(long);
});

test("search results are read, broken ones are skipped", () => {
  const found = readExa("Title: Blue sky\nURL: https://a.org/x\nHighlights: Light is\nscattered.\n\nTitle: No address\nText: nothing");
  expect(found).toEqual([{ title: "Blue sky", url: "https://a.org/x", text: "Light is scattered." }]);
});

test("a sketch stays in its place and survives nonsense", () => {
  const box = { x: 100, y: 50, w: 580, h: 400 };
  const items = sketchItems({ shapes: [
    { kind: "area", points: [[0, 0], [9999, 0], [50, -90]], pen: "neon", text: "" },
    { kind: "label", points: [[570, 390], [10, 10]], pen: "leaf", text: "Left ventricle" },
    { kind: "line", points: [["a", 2] as never, [3, 3]], pen: "ink", text: "" },
    { kind: "circle", points: [[100, 100], [130, 100]], pen: "ink", text: "" },
  ] }, box, (t, z) => t.length * z * 0.5);
  expect(items.map((i) => i.t)).toEqual(["area", "line", "text", "shape"]);
  for (const i of items) if ("points" in i) for (const [x, y] of i.points) {
    expect(x).toBeGreaterThanOrEqual(95); expect(x).toBeLessThanOrEqual(680);
    expect(y).toBeGreaterThanOrEqual(50); expect(y).toBeLessThanOrEqual(450);
  }
  expect(sketchItems(null as never, box, () => 1)).toEqual([]);
});

test("files for other programs are well formed", () => {
  expect(cardsToAnki([{ front: 'What is "x"?', back: "$x^2$ < 3" }])).toBe('#separator:tab\n#html:true\n"What is ""x""?"\t\\(x^2\\) &lt; 3\n');
  const head = new DataView(wavHead(3, 24000).buffer);
  expect([head.byteLength, head.getUint32(4, true), head.getUint32(40, true)]).toEqual([44, 42, 6]);
});
