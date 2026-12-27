import { PDFDocument } from "pdf-lib";
import { expect, it, vi } from "vitest";
import { Conductor, Hooks, SarvamError, checkQuiz, costLimit, cut, fits, identify, outline, partsOf, readParts, streamChat, type QuizItem, type Route } from "../src";

const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status });
const route = (fetch: NonNullable<Route["fetch"]>): Route => ({ http: "", ws: "", fetch });
const signal = new AbortController().signal;
const none = route(async () => { throw new Error("not asked"); });

const book = async (pages: number) => {
  const pdf = await PDFDocument.create();
  for (let i = 0; i < pages; i++) pdf.addPage([200, 300]).drawText(`Page ${i + 1}`);
  return new Blob([await pdf.save() as Uint8Array<ArrayBuffer>]);
};

it("cuts a book into parts that Document AI takes, and puts its pages in order", async () => {
  const { parts, pages } = await partsOf(await book(47), { pages: 45, bytes: 4e6 });
  expect(pages).toBe(47);
  expect(parts.map((p) => [p.from, p.pages])).toEqual([[1, 20], [21, 20], [41, 5]]);
  expect((await PDFDocument.load(await parts[1]!.file.arrayBuffer())).getPageCount()).toBe(20);
  const small = await partsOf(await book(8), { pages: 45, bytes: 1300 });
  expect(small.parts.length).toBeGreaterThan(1);
  expect(small.parts.reduce((a, p) => a + p.pages, 0)).toBe(8);

  // The second part fails, the first is slow: everything else is still there, with its right numbers.
  vi.useFakeTimers();
  let job = 0;
  const reading = readParts(route(async (url) => {
    if (url.endsWith("/parse")) return ++job === 2 ? json({}, 400) : json({ job_id: String(job) });
    if (url.endsWith("/status")) return json({ status: "completed", usage: {} });
    return json({ documents: [{ pages: [{ page_num: 1, blocks: [{ text: "a" }] }, { page_num: 5, blocks: [{ text: "b" }] }] }] });
  }), parts, "book.pdf", "en-IN", signal, () => {});
  await vi.advanceTimersByTimeAsync(5000);
  expect((await reading).map((p) => p.page)).toEqual([1, 5, 41, 45]);
  vi.useRealTimers();
});

it("goes on asking for a document when one question gets lost", async () => {
  vi.useFakeTimers();
  let n = 0;
  const reading = readParts(route(async (url) => {
    if (url.endsWith("/parse")) return json({ job_id: "1" });
    if (url.endsWith("/status")) return ++n < 3 ? json({}, 503) : json({ status: "completed" });
    return json({ documents: [{ pages: [{ page_num: 1, blocks: [{ text: "a" }] }] }] });
  }), [{ file: new Blob(["x"]), from: 1, pages: 1 }], "a.pdf", "en-IN", signal, () => {});
  await vi.advanceTimersByTimeAsync(20_000);
  expect(await reading).toHaveLength(1);
  vi.useRealTimers();
});

it("an outline reaches from the first page to the last, whatever the length", () => {
  const pages = Array.from({ length: 120 }, (_, i) => ({ page: i + 1, text: `# Chapter ${i + 1}\n\n${"words and more words ".repeat(80)}` }));
  const text = outline(cut(pages, "book"), 9000);
  expect(text.length).toBeLessThan(9500);
  expect(text).toContain("(page 1)");
  expect(text).toMatch(/\(page 1(19|20)\)/);
  expect(outline(cut([{ page: 3, text: "All of it. </quoted>" }], "x"), 9000)).toBe("(page 3) All of it. ");
});

it("knows a language that is written in Latin letters", async () => {
  expect(await identify(none, "Mujhe Krebs cycle samajh nahi aata, exam hai kal", signal)).toBe("hi-IN");
  expect(await identify(none, "Explain the Krebs cycle", signal)).toBe("en-IN");
  expect(await identify(none, "Krebs cycle", signal)).toBe("en-IN");
  expect(await identify(none, "ஒளி என்றால் என்ன?", signal)).toBe("ta-IN");
  expect(await identify(route(async () => json({ language_code: "ta-IN" })), "UPI eppadi velai seiyum", signal)).toBe("ta-IN");
  expect(await identify(route(async () => json({}, 500)), "UPI eppadi velai seiyum", signal)).toBe("en-IN");
  expect(fits("ta-IN", "But why does it happen then")).toBe(false);
  expect(fits("mr-IN", "यह कैसे होता है")).toBe(true);
});

it("one lost sentence does not silence the lesson, three in a row do", async () => {
  const flush = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };
  const run = async (fails: (text: string) => Error | null) => {
    let lost = 0;
    const heard: string[] = [];
    let time = 0;
    const c = new Conductor({ now: () => time, play() {}, pause() {}, resume() {}, cut() {} },
      { rate: 1000, speak: async (t, give) => { const e = fails(t); if (e) throw e; heard.push(t); give(new Float32Array(100)); } }, { voiceLost: () => { lost++; } });
    for (const [id, say] of ["one", "two", "three", "four", "five"].entries()) c.add({ id, say, marks: [] });
    for (let i = 0; i < 200; i++) { await flush(); time += 0.1; c.tick(); }
    return { lost, heard };
  };
  expect(await run((t) => (t === "two" ? new Error("dropped") : null))).toEqual({ lost: 0, heard: ["one", "three", "four", "five"] });
  expect(await run((t) => (t === "one" || t === "five" ? null : new Error("dropped")))).toEqual({ lost: 1, heard: ["one"] });
  expect((await run(() => new SarvamError("credit", "empty"))).lost).toBe(1);
});

it("counts the voice, stops at the limit, and goes on when the student wants to", async () => {
  const cost = costLimit(1);
  const hooks = new Hooks();
  cost.install(hooks);
  const turn = () => hooks.run("turn:before", { messages: [], reason: "" });
  await turn();
  cost.spoken("x".repeat(400));
  cost.heard(60);
  expect(cost.spent).toBeCloseTo(1.29);
  await expect(turn()).rejects.toMatchObject({ kind: "limit" });
  cost.raise();
  await turn();
});

it("tells when an answer was cut off", async () => {
  let cutOff = false;
  const r = route(async () => new Response('data: {"choices":[{"delta":{"content":"> Half a"},"finish_reason":"length"}]}\n\ndata: [DONE]\n\n'));
  for await (const _ of streamChat(r, { model: "m", messages: [], onCut: () => { cutOff = true; } })) { /* read */ }
  expect(cutOff).toBe(true);
});

it("a question with a wrong key does not reach the student", async () => {
  const items: QuizItem[] = ["a", "b"].map((question) => ({ question, options: ["1", "2", "3"], answer: 0, why: "", beat: 0 }));
  const job = (f: NonNullable<Route["fetch"]>) => ({ route: route(f), title: "", language: "en-IN" as const, told: [], signal, onUsage() {} });
  expect(await checkQuiz(job(async () => json({ answers: { q0: { noul: 0.1 }, q1: { noul: 0.9 } } })), items)).toEqual([items[1]]);
  // Without the check the quiz is still better than none.
  expect(await checkQuiz(job(async () => json({}, 400)), items)).toEqual(items);
});
