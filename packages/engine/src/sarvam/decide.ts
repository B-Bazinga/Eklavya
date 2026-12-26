import { post, type Route } from "./route";

export type Question =
  | { type: "noul"; instructions: string; criteria?: { true: string; false: string } }
  | { type: "choice"; instructions?: string; criteria: Record<string, string> }
  | { type: "score"; instructions?: string; criteria: string[] };

type AnswerOf<Q> = Q extends { type: "noul" } ? { noul: number }
  : Q extends { type: "choice"; criteria: infer C } ? { choice: keyof C & string; confidence: number; probabilities: Record<string, number> }
  : { score: number; confidence: number; probabilities: Record<string, number> };

/** Fast typed judgements by Sarvam Prism: no text is generated. */
export async function decide<Q extends Record<string, Question>>(route: Route, state: string, questions: Q, signal?: AbortSignal): Promise<{ [K in keyof Q]: AnswerOf<Q[K]> }> {
  const res = await post(route, "/v2/systemone", { model: "sarvam-prism", state, questions }, signal);
  return (await res.json() as { answers: { [K in keyof Q]: AnswerOf<Q[K]> } }).answers;
}
