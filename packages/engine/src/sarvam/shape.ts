/**
 * JSON in a fixed shape, without Sarvam's own JSON mode: that mode gets stuck
 * and prints blanks until the allowance is used up, more often the longer the
 * answer is. Asked for in words the same models answer reliably, and what
 * comes back is checked here.
 */
type Schema = { type?: string; properties?: Record<string, Schema>; items?: Schema; enum?: unknown[]; minItems?: number; maxItems?: number };

/** The shape in the way models read it best. */
export function shapeOf(schema: object): string {
  const s = schema as Schema;
  if (s.enum) return s.enum.map((e) => JSON.stringify(e)).join(" | ");
  if (s.type === "object") return `{${Object.entries(s.properties ?? {}).map(([k, v]) => `"${k}": ${shapeOf(v)}`).join(", ")}}`;
  if (s.type === "array") return `[${shapeOf(s.items ?? {})}, ...]${s.maxItems ? ` (${s.minItems ?? 0} to ${s.maxItems})` : ""}`;
  return s.type === "integer" ? "whole number" : s.type === "number" ? "number" : s.type ?? "string";
}

/** Words of LaTeX that begin like an escape of JSON: \frac would become a form feed and "rac". */
const TEX = "frac|forall|beta|begin|bar|big|binom|boxed|bullet|nabla|neq?|neg|nu|not|rho|right|rightarrow|times|theta|tan|tau|text|tfrac|to|triangle|underline|uparrow";
const STRAY = new RegExp(String.raw`\\\\|\\(?:(?:${TEX})(?![a-zA-Z])|(?!["\\/bfnrtu]))`, "g");

/** The JSON object in an answer. Forgives fences, words around it, single backslashes and line breaks. */
export function parseLoose(text: string): unknown {
  const body = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1).replace(STRAY, (m) => (m === "\\\\" ? m : "\\" + m));
  try { return JSON.parse(body); } catch { return JSON.parse(body.replace(/[\n\r\t]+/g, " ").replace(/,\s*([}\]])/g, "$1")); }
}

/** Makes the value fit, or throws when something is missing that cannot be guessed. */
export function fit(schema: object, value: unknown, at = "answer"): unknown {
  const s = schema as Schema;
  if (s.enum) {
    if (!s.enum.includes(value)) throw new Error(`${at}: ${String(value)}`);
    return value;
  }
  if (s.type === "object") {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${at} is no object`);
    return Object.fromEntries(Object.entries(s.properties ?? {}).map(([k, v]) => [k, fit(v, (value as Record<string, unknown>)[k], `${at}.${k}`)]));
  }
  if (s.type === "array") {
    const list = Array.isArray(value) ? value : [];
    // One entry that is wrong does not spoil the others.
    const good = list.flatMap((v, i) => { try { return [fit(s.items ?? {}, v, `${at}[${i}]`)]; } catch { return []; } });
    if (s.minItems && !good.length) throw new Error(`${at} is empty`);
    return s.maxItems ? good.slice(0, s.maxItems) : good;
  }
  if (s.type === "integer" || s.type === "number") {
    const n = typeof value === "number" ? value : parseFloat(String(value));
    if (!Number.isFinite(n)) throw new Error(`${at} is no number`);
    return s.type === "integer" ? Math.round(n) : n;
  }
  if (value === null || value === undefined) return "";
  if (typeof value === "object") throw new Error(`${at} is no text`);
  return String(value);
}
