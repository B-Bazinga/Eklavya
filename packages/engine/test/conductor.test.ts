import { describe, expect, it } from "vitest";
import { Conductor, type Beat, type Mark, type Voice } from "../src";

const RATE = 1000;
class FakeOutput {
  time = 0;
  paused = false;
  played: { at: number; seconds: number }[] = [];
  now = () => this.time;
  play = (s: Float32Array, at: number) => void this.played.push({ at, seconds: s.length / RATE });
  pause = () => void (this.paused = true);
  resume = () => void (this.paused = false);
  cut = () => void (this.played = this.played.filter((p) => p.at < this.time));
}
const note = (id: string): Mark => ({ kind: "note", id, text: "a short note", pen: "ink" });
const beat = (id: number, say: string, marks: Mark[] = []): Beat => ({ id, say, marks });
const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

function setup(voice: Partial<Voice> = {}) {
  const out = new FakeOutput();
  const log: { what: string; id: string | number; start: number; end: number }[] = [];
  let done = 0;
  let lost = 0;
  const conductor = new Conductor(out, {
    rate: RATE,
    // Two pieces of one second for every sentence.
    speak: async (_t, give) => { give(new Float32Array(RATE)); await Promise.resolve(); give(new Float32Array(RATE)); },
    ...voice,
  }, {
    beat: (b, start) => log.push({ what: "beat", id: b.id, start, end: 0 }),
    mark: (m, start, d) => log.push({ what: "mark", id: m.id, start, end: start + d }),
    beatEnd: (b, start, end) => log.push({ what: "end", id: b.id, start, end }),
    done: () => done++,
    voiceLost: () => lost++,
  });
  const run = async (seconds: number) => {
    for (const stop = out.time + seconds; out.time < stop; ) {
      await flush();
      conductor.tick();
      if (!out.paused) out.time += 0.016;
      else return;
    }
  };
  return { out, log, conductor, run, get done() { return done; }, get lost() { return lost; } };
}

describe("conductor", () => {
  it("plays sentences one after another with short gaps", async () => {
    const s = setup();
    for (let i = 0; i < 4; i++) s.conductor.add(beat(i, "Hello there."));
    await s.run(12);
    expect(s.log.filter((l) => l.what === "end").map((l) => l.id)).toEqual([0, 1, 2, 3]);
    const starts = s.out.played.map((p) => p.at);
    for (let i = 1; i < s.out.played.length; i++) {
      const gap = starts[i]! - (starts[i - 1]! + s.out.played[i - 1]!.seconds);
      expect(gap).toBeGreaterThan(-0.001);
      expect(gap).toBeLessThan(0.25);
    }
    expect(s.done).toBe(1);
  });

  it("draws the marks of a sentence while it is spoken", async () => {
    const s = setup();
    s.conductor.add(beat(0, "First sentence here.", [note("a"), note("b")]));
    s.conductor.add(beat(1, "Second sentence here.", [note("c")]));
    await s.run(6);
    const [first, second] = s.log.filter((l) => l.what === "end");
    const at = (id: string) => s.log.find((l) => l.id === id)!;
    for (const id of ["a", "b"]) {
      expect(at(id).start).toBeGreaterThanOrEqual(first!.start);
      expect(at(id).end).toBeLessThanOrEqual(first!.end + 0.01);
    }
    expect(at("b").start).toBeGreaterThanOrEqual(at("a").end - 0.02);
    expect(at("c").start).toBeGreaterThanOrEqual(second!.start);
  });

  it("draws a mark that arrives while its sentence is heard", async () => {
    const s = setup();
    s.conductor.add(beat(0, "A sentence."));
    await s.run(0.8);
    s.conductor.mark(0, note("late"));
    await s.run(3);
    expect(s.log.find((l) => l.id === "late")!.start).toBeLessThan(2);
  });

  it("draws a mark that arrives after its sentence", async () => {
    const s = setup();
    s.conductor.add(beat(0, "A sentence."));
    await s.run(4);
    s.conductor.mark(0, note("very late"));
    expect(s.log.some((l) => l.id === "very late")).toBe(true);
  });

  it("waits with talking when the hand needs longer", async () => {
    const s = setup();
    s.conductor.add(beat(0, "Short.", Array.from({ length: 14 }, (_, i) => note(`n${i}`))));
    s.conductor.add(beat(1, "Next."));
    await s.run(20);
    const last = s.log.find((l) => l.id === "n13")!;
    const next = s.log.find((l) => l.what === "beat" && l.id === 1)!;
    expect(next.start).toBeGreaterThan(last.end - 0.6);
  });

  it("stands still while held and goes on afterwards", async () => {
    const s = setup();
    s.conductor.add(beat(0, "One.", [note("a"), note("b"), note("c"), note("d")]));
    await s.run(0.5);
    s.conductor.hold();
    const before = s.log.length;
    for (let i = 0; i < 50; i++) s.conductor.tick();
    expect(s.log.length).toBe(before);
    s.conductor.release();
    await s.run(5);
    expect(s.log.some((l) => l.id === "d")).toBe(true);
    expect(s.done).toBe(1);
  });

  it("gives back what was not said when it is cut", async () => {
    const s = setup();
    for (let i = 0; i < 5; i++) s.conductor.add(beat(i, "Some words."));
    await s.run(2.6);
    s.conductor.hold();
    expect(s.conductor.cut().map((b) => b.id)).toEqual([1, 2, 3, 4]);
    expect(s.conductor.busy).toBe(false);
    s.conductor.add(beat(9, "An answer."));
    await s.run(4);
    expect(s.log.filter((l) => l.what === "end").at(-1)!.id).toBe(9);
  });

  it("ignores sound of a sentence that was cut", async () => {
    let give!: (s: Float32Array) => void;
    let finish!: () => void;
    const s = setup({ speak: (_t, g) => { give = g; return new Promise((r) => (finish = r)); } });
    s.conductor.add(beat(0, "Old."));
    const old = [give, finish] as const;
    s.conductor.cut();
    s.conductor.add(beat(1, "New."));
    old[0](new Float32Array(RATE));
    old[1]();
    await s.run(1);
    expect(s.out.played).toEqual([]);
  });

  it("goes on in writing when the voice fails", async () => {
    const s = setup({ speak: async () => { throw new Error("no credit"); } });
    for (let i = 0; i < 3; i++) s.conductor.add(beat(i, "Words to read.", [note(`m${i}`)]));
    await s.run(12);
    expect(s.lost).toBe(1);
    expect(s.log.filter((l) => l.what === "end")).toHaveLength(3);
    expect(s.done).toBe(1);
  });

  it("does not ask for more than it needs soon", async () => {
    const asked: string[] = [];
    const s = setup({ speak: async (t, give) => { asked.push(t); give(new Float32Array(RATE * 2)); } });
    for (let i = 0; i < 10; i++) s.conductor.add(beat(i, `Sentence ${i}.`));
    await flush();
    expect(asked).toHaveLength(3);
  });
});
