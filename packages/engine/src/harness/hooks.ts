import type { Beat } from "../chalk/types";
import type { Usage } from "../sarvam/chat";
import { SarvamError } from "../sarvam/route";

/** Fixed points in a lesson. A hook may look at what passes, change it, or stop it by throwing. */
export type HookPoints = {
  "lesson:start": { question: string };
  "turn:before": { messages: { role: string; content: string }[]; reason: string };
  "turn:after": { reason: string; script: string; firstWord: number; total: number };
  "tool:before": { name: string; query: string };
  "tool:after": { name: string; query: string; result: string };
  "beat:spoken": { beat: Beat };
  "interrupt": { text: string; kind: string; confidence: number };
  "usage": { model: string; usage: Usage };
  "lesson:end": { title: string };
};
type Hook<K extends keyof HookPoints> = (payload: HookPoints[K]) => void | Promise<void>;

export class Hooks {
  private all = new Map<keyof HookPoints, Hook<never>[]>();

  on<K extends keyof HookPoints>(name: K, hook: Hook<K>): this {
    this.all.set(name, [...(this.all.get(name) ?? []), hook as Hook<never>]);
    return this;
  }

  async run<K extends keyof HookPoints>(name: K, payload: HookPoints[K]): Promise<HookPoints[K]> {
    for (const hook of (this.all.get(name) ?? []) as Hook<K>[]) await hook(payload);
    return payload;
  }
}

/** Rupees per million tokens, from Sarvam's price list on 26 December 2026. */
const PRICES: Record<string, [number, number]> = { "sarvam-105b": [10, 25], "sarvam-105b-conversations": [10, 25], "glm5.3": [126, 390], "glm5.3-flash": [13.5, 45] };

/** Rupees for a letter that is spoken, and for a second that is listened to. */
const SPOKEN = 2 / 1000;
const HEARD = 0.49 / 60;

/** Counts what a lesson costs, voice and hearing included, and stops it at a limit. */
export function costLimit(rupees: number) {
  let spent = 0;
  let limit = rupees;
  const usage = (model: string, u: Usage) => {
    const [input, output] = PRICES[model] ?? [10, 25];
    spent += (u.prompt_tokens * input + u.completion_tokens * output) / 1e6;
  };
  return {
    get spent() { return spent; },
    get reached() { return spent >= limit; },
    usage,
    spoken(text: string) { spent += text.length * SPOKEN; },
    heard(seconds: number) { spent += seconds * HEARD; },
    /** The student wants to go on anyway. */
    raise() { limit = spent + rupees; },
    install(hooks: Hooks) {
      hooks.on("usage", (u) => usage(u.model, u.usage));
      hooks.on("turn:before", () => {
        if (spent >= limit) throw new SarvamError("limit", "The limit for this lesson is reached");
      });
    },
  };
}
export type Cost = ReturnType<typeof costLimit>;
