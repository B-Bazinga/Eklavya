import type { Line, Mark } from "../chalk/types";
import { ChalkReader } from "../chalk/reader";
import { WRITER, askJson, type Usage } from "../sarvam/chat";
import type { Route } from "../sarvam/route";

/** A spoken sentence, and whether something is written or drawn while it is heard. */
export type Spoken = { id: number; say: string; marked: boolean };

const SCHEMA = {
  type: "object", additionalProperties: false, required: ["notes"],
  properties: {
    notes: {
      type: "array", maxItems: 14,
      items: {
        type: "object", additionalProperties: false, required: ["n", "kind", "text", "means"],
        properties: { n: { type: "number" }, kind: { type: "string", enum: ["point", "term", "fact", "remember"] }, text: { type: "string" }, means: { type: "string" } },
      },
    },
  },
};

const flat = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim()} `;
const words = (s: string) => flat(s).trim().split(" ").filter((w) => w.length > 2);
/** Most of its words stand on the board already. */
const isThere = (text: string, board: string) => { const w = words(text); return w.length > 0 && w.filter((x) => board.includes(` ${x} `)).length / w.length > 0.74; };
export const wordsOn = (marks: Mark[]) => marks.map((m) => flat([("text" in m && m.text) || "", "means" in m ? m.means : "", m.kind === "table" ? [...m.head, ...(m.rows ?? []).flat()].join(" ") : "", m.kind === "mermaid" ? m.parts.map((p) => p.text).join(" ") : ""].join(" "))).join(" ");

/** Sentences during which nothing happens on the board, when that is more than a breath. */
export const silent = (all: Spoken[]) => all.filter((s) => !s.marked && s.say.replace(/\p{M}/gu, "").length > 24);

/**
 * The teacher talks and forgets the chalk. The scribe listens, and writes down
 * what somebody would write into an exercise book: names, numbers, reasons.
 * Answers with one mark at most for each sentence.
 */
export async function takeNotes(route: Route, o: { lesson: string; spoken: Spoken[]; there: Mark[]; language: string; reader: ChalkReader; signal: AbortSignal; onUsage(u: Usage): void }): Promise<{ id: number; mark: Mark }[]> {
  const { spoken, there } = o;
  const open = silent(spoken);
  if (!open.length) return [];
  const board = wordsOn(there);
  const at = new Map(open.map((s) => [spoken.indexOf(s) + 1, s]));
  const { notes } = await askJson<{ notes: { n: number; kind: string; text: string; means: string }[] }>(route, {
    model: WRITER, name: "board_notes", schema: SCHEMA, maxTokens: 900, temperature: 0.2, signal: o.signal, onUsage: o.onUsage,
    messages: [
      {
        role: "system",
        content: `A teacher talks in front of a board. You stand at the board and write down what matters while it is said, the way a very good student takes notes: whoever only reads the board later knows the important facts. You get the numbered sentences. Those with * have nothing on the board yet. Write numbers as digits with their signs, like "₹13.9 lakh", "42 m" and "49%", although the spoken lines spell them out.
For each * sentence that carries a fact, a name, a number, a reason, a condition or an example, give one note. Skip small talk, questions, transitions, repetitions and whatever stands on the board already. Usually about two of three * sentences deserve a note, and never leave three * sentences in a row without one unless they say nothing.
n: the number of the sentence.
kind:
"fact" when the sentence has a number, date or quantity that matters. text: only the number with its unit, at most 12 letters, like "22", "₹4.5 crore", "1903", "50 Hz", "60 million", never a word without a number. means: what it counts, 2 to 7 words.
"term" when a name or idea is introduced or explained. text: the term, 1 to 3 words. means: what it is, 3 to 9 words.
"point" for a reason, cause, step, example or consequence. text: 3 to 9 words, no full stop. means: "".
"remember" at most once, for the one sentence everything hangs on. text: at most 12 words. means: "".
Vary the kinds. Where a fact comes from ("the page says") deserves no note. Take facts only from the sentences, never add any. Write numbers as digits, formulas with signs. ${o.language}`,
      },
      { role: "user", content: `Lesson: ${o.lesson}\nOn the board already: ${there.slice(-24).map((m) => ("text" in m ? m.text : "")).filter(Boolean).join(" | ").slice(0, 900) || "nothing"}\n\n${spoken.map((s, i) => `${i + 1}${at.has(i + 1) ? "*" : ""} ${s.say}`).join("\n")}` },
    ],
  });
  const out: { id: number; mark: Mark }[] = [];
  let seen = board;
  const used = new Set<number>();
  let remembered = false;
  for (const note of notes.toSorted((a, b) => a.n - b.n)) {
    const s = at.get(Math.round(note.n));
    const text = note.text.replace(/["“”]/g, "'").trim(), means = note.means.replace(/["“”]/g, "'").trim();
    if (!s || used.has(s.id) || !text || isThere(`${text} ${means}`, seen)) continue;
    if (note.kind === "remember" && remembered) continue;
    if (note.kind === "fact" && [...there, ...out.map((x) => x.mark)].some((m) => m.kind === "fact" && m.text === text)) continue;
    // A long number is no number, and a term without a meaning is only a word.
    const kind = note.kind === "fact" && (!means || text.length > 16 || !/\p{N}/u.test(text)) ? "point" : note.kind === "term" && !means ? "point" : note.kind;
    const line = kind === "fact" ? `@fact "${text}" "${means}"` : kind === "term" ? `@term "${text}" "${means}"` : kind === "remember" ? `@note "${text}"` : `@bullet "${means ? `${text}: ${means}` : text}"`;
    const [made] = o.reader.feed(`${line}\n`) as Extract<Line, { type: "mark" }>[];
    if (made?.type !== "mark") continue;
    remembered ||= kind === "remember";
    used.add(s.id);
    seen += flat(`${text} ${means}`);
    out.push({ id: s.id, mark: made.mark });
  }
  return out;
}

/** A mark as the teacher would have written it, so that it knows what stands on the board. */
export function asLine(m: Mark): string {
  return m.kind === "fact" || m.kind === "term" ? `@${m.kind} "${m.text}" "${m.means}"` : `@${m.kind} "${"text" in m ? m.text : ""}"`;
}
