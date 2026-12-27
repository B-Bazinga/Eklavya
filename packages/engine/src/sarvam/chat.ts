import { SarvamError, post, type Route } from "./route";

export type Message = { role: "system" | "user" | "assistant"; content: string };
export type Usage = { prompt_tokens: number; completion_tokens: number };
export type ChatOptions = {
  model: string;
  messages: Message[];
  maxTokens?: number;
  temperature?: number;
  effort?: "low" | "medium" | "high";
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
  const res = await post(route, "/v2/chat/completions", {
    model: o.model, messages: o.messages, stream: true, stream_options: { include_usage: true },
    max_tokens: o.maxTokens ?? 1600, temperature: o.temperature ?? 0.5,
    ...(o.effort && { reasoning_effort: o.effort }),
  }, o.signal);
  if (!res.body) throw new SarvamError("network", "Empty answer");
  for await (const data of events(res.body)) {
    alive();
    if (data === "[DONE]") return;
    let part: { choices?: { delta?: { content?: string | null }; finish_reason?: string | null }[]; usage?: Usage | null; error?: { message?: string } };
    try { part = JSON.parse(data); } catch { continue; }
    if (part.error) throw new SarvamError("busy", part.error.message ?? "The model stopped");
    if (part.usage) o.onUsage?.(part.usage);
    const text = part.choices?.[0]?.delta?.content;
    if (text) yield text;
    if (part.choices?.[0]?.finish_reason === "length") o.onCut?.();
  }
}

/** One answer in a fixed shape. */
export async function askJson<T>(route: Route, o: ChatOptions & { name: string; schema: object }): Promise<T> {
  const res = await post(route, "/v2/chat/completions", {
    model: o.model, messages: o.messages, max_tokens: o.maxTokens ?? 3000, temperature: o.temperature ?? 0.3,
    ...(o.effort && { reasoning_effort: o.effort }),
    response_format: { type: "json_schema", json_schema: { name: o.name, schema: o.schema, strict: true } },
  }, o.signal);
  const answer = await res.json() as { choices?: { message?: { content?: string | null } }[]; usage?: Usage };
  if (answer.usage) o.onUsage?.(answer.usage);
  const text = answer.choices?.[0]?.message?.content ?? "";
  try {
    return JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as T;
  } catch {
    throw new SarvamError("refused", "The answer was not in the asked shape");
  }
}
