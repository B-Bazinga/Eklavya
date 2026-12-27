import { chatCost, kindOfModel, tokens } from "./meter";
import { fit, parseLoose, shapeOf } from "./shape";
import { SarvamError, post, type Route } from "./route";

export type Message = { role: "system" | "user" | "assistant"; content: string };
export type Usage = { prompt_tokens: number; completion_tokens: number };
export type ChatOptions = {
  model: string;
  messages: Message[];
  maxTokens?: number;
  temperature?: number;
  effort?: "low" | "high" | "max";
  signal?: AbortSignal;
  onUsage?(usage: Usage): void;
  /** The answer was longer than allowed, so its last line is not whole. */
  onCut?(): void;
};

/** Reads the `data:` lines of a server-sent event stream, whatever way it is cut. */
export async function* events(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  let rest = "";
  for await (const chunk of body as unknown as AsyncIterable<Uint8Array>) {
    rest += decoder.decode(chunk, { stream: true });
    const lines = rest.split(/\r?\n/);
    rest = lines.pop() ?? "";
    for (const line of lines) if (line.startsWith("data:")) yield line.slice(5).trim();
  }
  if (rest.startsWith("data:")) yield rest.slice(5).trim();
}

/** Longest silence of a model that is still working. */
const SILENCE = 20_000;

/** The words of the model, as they come. */
export async function* streamChat(route: Route, o: ChatOptions): AsyncGenerator<string> {
  // A stream that stops without ending would leave the student waiting for ever.
  const stalled = new AbortController();
  let watch: ReturnType<typeof setTimeout> | undefined;
  const alive = () => {
    clearTimeout(watch);
    watch = setTimeout(() => stalled.abort(new SarvamError("busy", "The model stopped answering")), SILENCE);
  };
  alive();
  const signal = o.signal ? AbortSignal.any([o.signal, stalled.signal]) : stalled.signal;
  try {
    for await (const text of words(route, { ...o, signal }, alive)) yield text;
  } catch (e) {
    throw stalled.signal.aborted && !o.signal?.aborted ? stalled.signal.reason : e;
  } finally {
    clearTimeout(watch);
  }
}

async function* words(route: Route, o: ChatOptions, alive: () => void): AsyncGenerator<string> {
  const began = performance.now();
  let first = 0;
  let written = "";
  let used: Usage | null = null;
  const res = await post(route, "/v2/chat/completions", {
    model: o.model, messages: o.messages, stream: true, stream_options: { include_usage: true },
    max_tokens: o.maxTokens ?? 1600, temperature: o.temperature ?? 0.5,
    ...(o.effort && { reasoning_effort: o.effort }),
  }, o.signal);
  if (!res.body) throw new SarvamError("network", "Empty answer");
  try { for await (const data of events(res.body)) {
    alive();
    if (data === "[DONE]") return;
    let part: { choices?: { delta?: { content?: string | null }; finish_reason?: string | null }[]; usage?: Usage | null; error?: { message?: string } };
    try { part = JSON.parse(data); } catch { continue; }
    if (part.error) throw new SarvamError("busy", part.error.message ?? "The model stopped");
    if (part.usage) used = part.usage;
    const text = part.choices?.[0]?.delta?.content;
    if (text) {
      first ||= Math.round(performance.now() - began);
      written += text;
      yield text;
    }
    if (part.choices?.[0]?.finish_reason === "length") o.onCut?.();
  } } finally {
    // Whoever stops listening before the end never hears what it cost, so that is estimated.
    const u: Usage = used ?? { prompt_tokens: tokens(o.messages.map((m) => m.content).join("\n")), completion_tokens: tokens(written) };
    o.onUsage?.(u);
    route.meter?.({ kind: kindOfModel(o.model), what: `/v2/chat/completions ${o.model}`, rupees: chatCost(o.model, u.prompt_tokens, u.completion_tokens), ms: first });
  }
}

/** Writes and plans. It does not think first, and that makes it dependable: `sarvam-105b` can use up its whole allowance with thoughts and say nothing. */
export const WRITER = "sarvam-105b-conversations";
/** Steps in when the writer's answer cannot be used, or its room of 32,000 tokens is too small. */
export const RESERVE = "glm5.3-flash";
/** The model for a text of this size. */
export const writerFor = (messages: Message[], maxTokens: number) => (tokens(messages.map((m) => m.content).join("\n")) + maxTokens > 31_000 ? RESERVE : WRITER);

/** One answer in a fixed shape. When it is broken, the other model is asked. */
export async function askJson<T>(route: Route, o: ChatOptions & { name: string; schema: object }): Promise<T> {
  try {
    return await askOnce<T>(route, o);
  } catch (e) {
    if (o.signal?.aborted || o.model === RESERVE || !(e instanceof SarvamError) || (e.kind !== "refused" && e.kind !== "busy")) throw e;
    return askOnce<T>(route, { ...o, model: RESERVE, effort: "low" });
  }
}

async function askOnce<T>(route: Route, o: ChatOptions & { name: string; schema: object }): Promise<T> {
  const [first, ...others] = o.messages;
  const asked = `${first!.content}\nAnswer with one JSON object "${o.name}" and nothing else, in this shape: ${shapeOf(o.schema)}`;
  const res = await post(route, "/v2/chat/completions", {
    model: o.model, messages: [{ ...first!, content: asked }, ...others], max_tokens: o.maxTokens ?? 3000, temperature: o.temperature ?? 0.3,
    ...(o.effort && { reasoning_effort: o.effort }),
  }, o.signal);
  const answer = await res.json() as { choices?: { message?: { content?: string | null } }[]; usage?: Usage };
  if (answer.usage) o.onUsage?.(answer.usage);
  const text = answer.choices?.[0]?.message?.content ?? "";
  try {
    return fit(o.schema, parseLoose(text)) as T;
  } catch {
    throw new SarvamError("refused", "The answer was not in the asked shape");
  }
}
