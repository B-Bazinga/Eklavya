import { afterEach, describe, expect, it, vi } from "vitest";
import { Conductor, Ears, SarvamError, Tutor, embed, type Route, type Wire } from "../src";
import { post } from "../src/sarvam/route";
import { streamChat } from "../src/sarvam/chat";

// What happens when the network, the voice or the student does something at a bad moment.

afterEach(() => { vi.useRealTimers(); });
const json = (o: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(o), { status, headers });
const route = (fetch: NonNullable<Route["fetch"]>, more: Partial<Route> = {}): Route => ({ http: "", ws: "", fetch, ...more });
const flush = async (n = 30) => { for (let i = 0; i < n; i++) await Promise.resolve(); };

describe("calls", () => {
  it("asks again when Sarvam is busy, but not when the key is wrong", async () => {
    let n = 0;
    expect((await post(route(async () => (++n < 3 ? json({}, 503) : json({}))), "/x", {})).status).toBe(200);
    expect(n).toBe(3);
    n = 0;
    await expect(post(route(async () => (n++, json({}, 401))), "/x", {})).rejects.toMatchObject({ kind: "key" });
    expect(n).toBe(1);
  });
  it("does not wait for an answer that nobody wants any more", async () => {
    const abort = new AbortController();
    let n = 0;
    const asked = post(route(async () => (n++, json({}, 429))), "/x", {}, abort.signal);
    setTimeout(() => abort.abort(new Error("left")), 30);
    await expect(asked).rejects.toThrow("left");
    expect(n).toBe(1);
  });
  it("gives up on a stream that stops without ending", async () => {
    vi.useFakeTimers();
    const silent = route(async (_u, init) => new Response(new ReadableStream({ start: (c) => { init!.signal!.addEventListener("abort", () => c.error(init!.signal!.reason)); } })));
    const read = (async () => { for await (const _ of streamChat(silent, { model: "m", messages: [] })) { /* nothing comes */ } })();
    const failed = expect(read).rejects.toMatchObject({ kind: "busy" });
    await vi.advanceTimersByTimeAsync(21_000);
    await failed;
  });
  it("puts vectors in order, whichever part answers first", async () => {
    const r = route(async (_u, init) => {
      const { input } = JSON.parse(String(init!.body)) as { input: string[] };
      await new Promise((f) => setTimeout(f, input[0] === "0" ? 30 : 1));
      return json({ data: input.map((t, index) => ({ index, embedding: [Number(t)] })) });
    });
    const out = await embed(r, Array.from({ length: 200 }, (_, i) => String(i)));
    expect(out.map(([v]) => v)).toEqual(Array.from({ length: 200 }, (_, i) => i));
  });
});

describe("hearing", () => {
  const lines: Wire[] = [];
  const socket = () => { const w: Wire = { readyState: 1, send() {}, close() {}, onopen: null, onmessage: null, onclose: null }; lines.push(w); return w; };
  it("ends the sentence when the connection drops in the middle of it", () => {
    let [starts, ends] = [0, 0];
    const ears = new Ears(() => route(async () => json({}), { socket }), { start: () => { starts++; }, end: () => { ends++; } });
    ears.open();
    lines.at(-1)!.onmessage!({ data: JSON.stringify({ event: "vad.speech_start" }) });
    lines.at(-1)!.onclose!({});
    expect([starts, ends]).toEqual([1, 1]);
    ears.close();
  });
});

describe("the voice", () => {
  const out = () => ({ now: () => 0, play() {}, pause() {}, resume() {}, cut() {} });
  it("is tried once more before the lesson goes on in writing", async () => {
    let [asked, lost] = [0, 0];
    const speak = async (_t: string, give: (s: Float32Array) => void) => { if (++asked === 1) throw new Error("dropped"); give(new Float32Array(10)); };
    const c = new Conductor(out(), { rate: 1000, speak }, { voiceLost: () => { lost++; } });
    c.add({ id: 1, say: "Hello there.", marks: [] });
    await flush();
    expect([asked, lost]).toEqual([2, 0]);
  });
});

describe("the student", () => {
  /** A lesson in which the voice never ends and every judgement waits for us. */
  function lesson() {
    const judged: (() => void)[] = [];
    const prompts: string[] = [];
    const fetch: Route["fetch"] = async (url, init) => {
      const body = JSON.parse(String(init!.body)) as { messages?: { content: string }[] };
      if (url.endsWith("systemone")) return new Promise((r) => { judged.push(() => r(json({ answers: { kind: { choice: "question", confidence: 1 } } }))); });
      if (/one JSON object "/.test(body.messages?.[0]?.content ?? "")) return json({}, 400);
      prompts.push(body.messages!.at(-1)!.content);
      return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: "> A long sentence that is being said.\n> And one more after it.\n" } }] })}\n\ndata: [DONE]\n\n`);
    };
    const conductor = new Conductor({ now: () => 0, play() {}, pause() {}, resume() {}, cut() {} }, { rate: 1000, speak: () => new Promise(() => {}) });
    const tutor = new Tutor({ route: () => route(fetch), conductor, language: "en-IN" });
    return { tutor, conductor, judged, prompts };
  }
  const settle = () => new Promise((r) => setTimeout(r, 20));

  it("gets one answer to two sentences said quickly after each other", async () => {
    const { tutor, judged, prompts } = lesson();
    tutor.start("Why is the sky blue?");
    await settle();
    tutor.beatStarted();
    const before = prompts.length;
    void tutor.hear("Wait, what is scattering");
    void tutor.hear("and why does it need air?");
    await settle();
    judged.reverse().forEach((f) => f());
    await settle();
    expect(prompts.length).toBe(before + 1);
    expect(prompts.at(-1)).toContain("Wait, what is scattering and why does it need air?");
    tutor.end();
  });
  it("hears nothing more from a lesson that was closed", async () => {
    const { tutor, conductor, judged, prompts } = lesson();
    tutor.start("Why is the sky blue?");
    await settle();
    tutor.beatStarted();
    const before = prompts.length;
    void tutor.hear("Wait, what is scattering");
    await settle();
    tutor.end();
    judged.forEach((f) => f());
    await settle();
    expect(prompts.length).toBe(before);
    expect(conductor.busy).toBe(false);
    expect(tutor.phase).toBe("over");
  });
});
