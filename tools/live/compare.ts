/** Compares models at the two jobs that need depth. Costs a few rupees. Run: node --env-file=.env tools/live/compare.ts [section|notes|json] */
import { writeFileSync } from "node:fs";
const key = process.env.SARVAM_API_KEY!;
const job = process.argv[2] ?? "notes";
const ask = async (name: string, body: object) => {
  const t = performance.now();
  const r = await fetch("https://api.sarvam.ai/v2/chat/completions", { method: "POST", headers: { "api-subscription-key": key, "content-type": "application/json" }, body: JSON.stringify(body) });
  const a = await r.json() as { error?: object; choices?: { finish_reason: string; message: { content: string | null; reasoning_content?: string } }[]; usage?: { completion_tokens: number; prompt_tokens: number } };
  const text = a.choices?.[0]?.message.content ?? "";
  let json = "";
  if (job === "json") { try { JSON.parse(text); json = " json ok"; } catch { json = " JSON BROKEN"; } }
  console.log(`${name}: ${r.status} ${Math.round(performance.now() - t)} ms, ${a.choices?.[0]?.finish_reason}, out ${a.usage?.completion_tokens}, letters ${text.trim().length}, thought ${a.choices?.[0]?.message.reasoning_content?.length ?? 0}${json}${a.error ? JSON.stringify(a.error).slice(0, 300) : ""}`);
  if (json && process.argv[4]) console.log("   " + text.slice(0, 700).replace(/\s+/g, " "));
  return text;
};
const notes = [
  { role: "system", content: "You write the detailed notes for one section of a lesson for class 10. Exact definitions, full explanation with reasons, derivations with every step, one or two worked examples with real numbers, limits, common mistakes, two practice questions with answers. Markdown, headings with ###, formulas in LaTeX between $ signs. No title." },
  { role: "user", content: "Lesson: deriving the quadratic formula. Write the section: Completing the square." },
];
if (job === "notes") {
  const all: [string, object][] = [
    ["105b none", { model: "sarvam-105b", reasoning_effort: null }], ["105b low", { model: "sarvam-105b", reasoning_effort: "low" }],
    ["conversations", { model: "sarvam-105b-conversations" }], ["glm flash low", { model: "glm5.3-flash", reasoning_effort: "low" }], ["glm low", { model: "glm5.3", reasoning_effort: "low" }],
  ];
  const out = await Promise.all(all.map(async ([n, o]) => `\n\n######## ${n}\n${await ask(n, { ...o, messages: notes, max_tokens: 6000, temperature: 0.3 })}`));
  writeFileSync(process.argv[3] ?? "compare.txt", out.join(""));
} else {
  const schema = { type: "object", additionalProperties: false, required: ["title", "sections", "worked"], properties: { title: { type: "string" }, worked: { type: "string" }, sections: { type: "array", minItems: 1, maxItems: 7, items: { type: "object", additionalProperties: false, required: ["title", "goal", "draw"], properties: { title: { type: "string" }, goal: { type: "string" }, draw: { type: "string" } } } } } };
  const messages = [{ role: "system", content: "You plan short lessons: 2 to 7 sections with title, goal and the drawing that helps; worked: the solution of the student's problem." }, { role: "user", content: "Teach me how to derive the quadratic formula, with every step." }];
  const compact = [{ role: "system", content: `${messages[0]!.content} Answer with JSON on a single line, without line breaks or indentation.` }, messages[1]!];
  const hindi = (m: typeof compact) => [{ role: "system", content: `${m[0]!.content} Write in Hindi, in Devanagari.` }, { role: "user", content: "Mujhe Krebs cycle samajhna hai, class 11." }];
  const shape = { response_format: { type: "json_schema", json_schema: { name: "plan", schema, strict: true } }, max_tokens: 2500, temperature: 0.3 };
  for (const [n, o] of [["105b", { model: "sarvam-105b", messages }], ["105b compact", { model: "sarvam-105b", messages: compact }], ["glm flash", { model: "glm5.3-flash", reasoning_effort: "low", messages }], ["glm flash compact", { model: "glm5.3-flash", reasoning_effort: "low", messages: compact }],
    ["conversations", { model: "sarvam-105b-conversations", messages }], ["conversations compact", { model: "sarvam-105b-conversations", messages: compact }],
    ["conversations Hindi", { model: "sarvam-105b-conversations", messages: hindi(compact) }], ["glm flash Hindi", { model: "glm5.3-flash", reasoning_effort: "low", messages: hindi(compact) }]].filter(([n]) => !process.argv[3] || String(n).includes(process.argv[3])) as [string, object][])
    await Promise.all([1, 2, 3, 4, 5, 6].map((i) => ask(`${n} ${i}`, { ...shape, ...o })));
}
