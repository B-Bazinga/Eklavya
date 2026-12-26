import { askJson, type Usage } from "../sarvam/chat";
import { LANGUAGES, type Language } from "../sarvam/languages";
import { post, type Route } from "../sarvam/route";

/** What the study kit is made from: the lesson as it really was. */
export type Told = { beat: number; by: "teacher" | "student"; text: string; board?: string };

export type Notes = { summary: string; sections: { title: string; beat: number; paragraphs: { text: string; beat: number }[]; points: string[] }[]; confused: string };
export type CardText = { front: string; back: string; beat: number };
export type QuizItem = { question: string; options: string[]; answer: number; why: string; beat: number };
export type PodcastLine = { who: "A" | "B"; text: string };

type Job = { route: Route; title: string; language: Language; told: Told[]; signal: AbortSignal; onUsage: (u: Usage) => void };

const object = (properties: Record<string, object>) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });
const text = { type: "string" };
const whole = { type: "integer" };
const list = (items: object, minItems: number, maxItems: number) => ({ type: "array", items, minItems, maxItems });

/** The lesson in lines, each with the number of its sentence. */
export function transcript(told: Told[], most = 60_000): string {
  const lines = told.map((t) => `[${t.beat}] ${t.by === "student" ? "STUDENT: " : ""}${t.text}${t.board ? `  {board: ${t.board}}` : ""}`);
  let size = 0;
  const from = lines.length - [...lines].reverse().findIndex((l) => (size += l.length) > most);
  return (size > most ? lines.slice(from) : lines).join("\n");
}

function ask<T>(j: Job, name: string, schema: object, task: string, maxTokens = 6000): Promise<T> {
  return askJson<T>(j.route, {
    model: "sarvam-105b", name, schema, effort: "low", maxTokens, signal: j.signal, onUsage: j.onUsage,
    messages: [
      { role: "system", content: `You make study material from a lesson that has just been taught. Write in ${LANGUAGES[j.language].english}, with technical terms in English where students know them that way. Use only what is in the lesson. Every line of the lesson starts with its number in brackets; where a "beat" is asked for, give the number of the line it comes from. Formulas in LaTeX between $ signs. No other markdown, no emojis.\n\n${task}` },
      { role: "user", content: `Lesson: ${j.title}\n\n${transcript(j.told)}` },
    ],
  });
}

const beats = (told: Told[]) => {
  const known = told.map((t) => t.beat);
  // A number the model made up is replaced by the closest real one.
  return (n: number) => known.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a), known[0] ?? 0);
};

export async function makeNotes(j: Job): Promise<Notes> {
  const n = await ask<Notes>(j, "notes", object({
    summary: text,
    sections: list(object({ title: text, beat: whole, paragraphs: list(object({ text, beat: whole }), 1, 5), points: list(text, 0, 6) }), 1, 7),
    confused: text,
  }), "Write notes that a student can revise from in five minutes. summary: 2 or 3 sentences. One section for each part of the lesson, in its order; short paragraphs that explain, points for what must be known by heart. Include what the student asked, answered in its place. confused: what is most easily mixed up here, and how to keep it apart.");
  const real = beats(j.told);
  return { ...n, sections: n.sections.map((s) => ({ ...s, beat: real(s.beat), paragraphs: s.paragraphs.map((p) => ({ ...p, beat: real(p.beat) })) })) };
}

export async function makeCards(j: Job): Promise<CardText[]> {
  const { cards } = await ask<{ cards: CardText[] }>(j, "cards", object({ cards: list(object({ front: text, back: text, beat: whole }), 4, 14) }),
    "Write flashcards. front: one question that has exactly one answer; ask for reasons and connections, not only for words. back: the answer in at most 25 words. One idea per card, no card that gives away another.");
  const real = beats(j.told);
  return cards.filter((c) => c.front && c.back).map((c) => ({ ...c, beat: real(c.beat) }));
}

export async function makeQuiz(j: Job): Promise<QuizItem[]> {
  const { items } = await ask<{ items: QuizItem[] }>(j, "quiz", object({ items: list(object({ question: text, options: list(text, 4, 4), answer: whole, why: text, beat: whole }), 3, 8) }),
    "Write a quiz with four options for each question. Wrong options are mistakes that students really make, about as long as the right one. answer: the index of the right option, 0 to 3; spread it. why: the reason in one or two sentences, also why the most tempting wrong option is wrong. Mix easy ones with some where the idea is used on a new case.");
  const real = beats(j.told);
  return items.filter((q) => q.question && q.options.length === 4 && q.options[q.answer] !== undefined).map((q) => ({ ...q, beat: real(q.beat) }));
}

export async function makePodcast(j: Job): Promise<PodcastLine[]> {
  const { lines } = await ask<{ lines: PodcastLine[] }>(j, "podcast", object({ lines: list(object({ who: { type: "string", enum: ["A", "B"] }, text }), 12, 44) }),
    "Write a conversation between two people who talk the lesson through for somebody on a bus. A knows the subject and tells it with pictures from daily life. B is curious, asks what a listener would ask, and says things back in own words, once a little wrong so that A can put it right. Start in the middle of a thought, not with a welcome. 3 to 5 minutes, each line at most 40 words. Spoken language only: no formulas, no signs, numbers as words, nothing that needs to be seen. End with the one thing to remember.", 8000);
  return lines.filter((l) => l.text.trim());
}

/** Translates short texts with Sarvam Translate, keeping formulas as they are. */
export async function translate(route: Route, texts: string[], from: Language, to: Language, signal: AbortSignal): Promise<string[]> {
  if (from === to) return texts;
  const one = async (input: string) => {
    if (!/\p{L}/u.test(input)) return input;
    const kept: string[] = [];
    const safe = input.replace(/\$[^$]+\$/g, (f) => `{${kept.push(f) - 1}}`);
    const parts = safe.match(/[\s\S]{1,1800}(?=[\s.।!?]|$)[.।!?]?/g) ?? [safe];
    const done: string[] = [];
    for (const part of parts) {
      const res = await post(route, "/translate", { input: part, source_language_code: from, target_language_code: to, model: "sarvam-translate:v1" }, signal);
      done.push((await res.json() as { translated_text: string }).translated_text);
    }
    return done.join("").replace(/\{\s*(\d+)\s*\}/g, (m, i) => kept[Number(i)] ?? m);
  };
  const out: string[] = Array(texts.length);
  let next = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let i = next++; i < texts.length; i = next++) out[i] = await one(texts[i]!);
  }));
  return out;
}

export async function translateNotes(route: Route, n: Notes, from: Language, to: Language, signal: AbortSignal): Promise<Notes> {
  const texts = [n.summary, n.confused, ...n.sections.flatMap((s) => [s.title, ...s.paragraphs.map((p) => p.text), ...s.points])];
  const t = await translate(route, texts, from, to, signal);
  let i = 2;
  return {
    summary: t[0]!, confused: t[1]!,
    sections: n.sections.map((s) => ({ ...s, title: t[i++]!, paragraphs: s.paragraphs.map((p) => ({ ...p, text: t[i++]! })), points: s.points.map(() => t[i++]!) })),
  };
}

export async function translateCards(route: Route, cards: CardText[], from: Language, to: Language, signal: AbortSignal): Promise<CardText[]> {
  const t = await translate(route, cards.flatMap((c) => [c.front, c.back]), from, to, signal);
  return cards.map((c, i) => ({ ...c, front: t[i * 2]!, back: t[i * 2 + 1]! }));
}

// ---- files to take along ----------------------------------------------------

export type Reference = { title: string; url?: string; page?: number };

export function notesToMarkdown(title: string, n: Notes, sources: Reference[] = []): string {
  return [
    `# ${title}`, n.summary,
    ...n.sections.flatMap((s) => [`## ${s.title}`, ...s.paragraphs.map((p) => p.text), ...(s.points.length ? [s.points.map((p) => `- ${p}`).join("\n")] : [])]),
    ...(n.confused ? ["## Often confused", n.confused] : []),
    ...(sources.length ? ["## Sources", sources.map((s) => `- ${s.url ? `[${s.title}](${s.url})` : s.title}${s.page ? `, page ${s.page}` : ""}`).join("\n")] : []),
  ].join("\n\n") + "\n";
}

/** Anki reads this with "Import file"; formulas become its MathJax. */
export function cardsToAnki(cards: { front: string; back: string }[]): string {
  const cell = (s: string) => {
    const t = s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\$([^$]+)\$/g, "\\($1\\)").replace(/\r?\n/g, "<br>");
    return /["\t]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return `#separator:tab\n#html:true\n${cards.map((c) => `${cell(c.front)}\t${cell(c.back)}`).join("\n")}\n`;
}

/** One WAV file, 16 bit, mono. */
export function toWav(pieces: Float32Array[], rate: number): Uint8Array<ArrayBuffer> {
  const n = pieces.reduce((a, p) => a + p.length, 0);
  const bytes = new Uint8Array(44 + n * 2);
  const view = new DataView(bytes.buffer);
  const word = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  word(0, "RIFF"); view.setUint32(4, 36 + n * 2, true); word(8, "WAVEfmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  word(36, "data"); view.setUint32(40, n * 2, true);
  let at = 44;
  for (const p of pieces) for (const s of p) { view.setInt16(at, Math.max(-1, Math.min(1, s)) * 32767, true); at += 2; }
  return bytes;
}
