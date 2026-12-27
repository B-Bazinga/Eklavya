/** What everything costs, in rupees without tax, from Sarvam's price list on 26 December 2026. */
export const PRICES: Record<string, [input: number, output: number]> = { "sarvam-105b": [10, 25], "sarvam-105b-conversations": [10, 25], "glm5.3": [126, 390], "glm5.3-flash": [13.5, 45] };
export const SPOKEN = 2 / 1000; // a letter
export const HEARD = 0.49 / 60; // a second
export const PAGE = 0.5;
const TRANSLATED = 2 / 1000;
const RECOGNISED = 0.35 / 1000;

export type Spending = "think" | "voice" | "hear" | "read" | "draw" | "other";
/** One thing that was asked of Sarvam. `ms`: until the answer began. `status`: only when it was refused. */
export type Metered = { kind: Spending; what: string; rupees: number; ms?: number; status?: number };

export const chatCost = (model: string, input: number, output: number) => { const [a, b] = PRICES[model] ?? [10, 25]; return (input * a + output * b) / 1e6; };
export const kindOfModel = (model: string): Spending => (model.startsWith("glm") ? "draw" : "think");

/** About as many tokens as a text has. Indian scripts need more of them for a letter than Latin. */
export function tokens(text: string): number {
  const latin = text.match(/[\x00-\x7f]/g)?.length ?? 0;
  return Math.ceil(latin / 4 + (text.length - latin) / 1.6);
}

/** What a call costs by its question alone, or null when its answer has to be known. */
export function askedCost(path: string, body: Record<string, unknown>): Pick<Metered, "kind" | "rupees"> | null {
  const input = String(body.input ?? "");
  if (path === "/translate") return { kind: "other", rupees: input.length * TRANSLATED };
  if (path === "/text-lid") return { kind: "other", rupees: input.length * RECOGNISED };
  if (path === "/v2/embeddings") return { kind: "read", rupees: tokens(JSON.stringify(body.input)) * 2e-6 };
  if (path === "/v2/systemone") return { kind: "think", rupees: tokens(JSON.stringify(body)) * 4e-6 };
  return null;
}
