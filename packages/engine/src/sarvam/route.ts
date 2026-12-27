import { askedCost, chatCost, kindOfModel, type Metered } from "./meter";

/**
 * The way to Sarvam. With a key the page talks to Sarvam directly; without one
 * something in between adds it (the desktop app, the demo gateway, the dev server).
 */
export type Route = {
  http: string; ws: string; key?: string;
  /** Way to Document AI, where it is another one. */
  files?: string;
  /** Another way to make calls and sockets than the page's own. The Windows app has one. */
  fetch?: (url: string, init?: RequestInit) => Promise<Response>;
  socket?: (url: string) => Wire;
  /** Hears of everything that is asked and what it costs. */
  meter?: (m: Metered) => void;
};
/** As much of a WebSocket as is used here. */
export type Wire = {
  readyState: number; send(text: string): void; close(): void;
  onopen: (() => void) | null; onmessage: ((e: { data: unknown }) => void) | null; onclose: ((e: { status?: number }) => void) | null;
};

export const DIRECT = { http: "https://api.sarvam.ai", ws: "wss://api.sarvam.ai" } as const;

/** "limit": not Sarvam says no, but our own limit for what a lesson may cost. */
export type Trouble = "key" | "credit" | "busy" | "network" | "refused" | "limit";

export class SarvamError extends Error {
  constructor(readonly kind: Trouble, message: string, readonly status = 0, /** Seconds to wait before asking again. */ readonly after = 0) {
    super(message);
    this.name = "SarvamError";
  }
}

export function kindOf(status: number): Trouble {
  if (status === 401 || status === 403) return "key";
  if (status === 402) return "credit";
  if (status === 429 || status >= 500) return "busy";
  return status ? "refused" : "network";
}

const AGAIN = [350, 1200] as const;
/** Waits, unless nobody wants the answer any more. */
const pause = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  const stop = () => { clearTimeout(t); reject(signal!.reason); };
  const t = setTimeout(() => { signal?.removeEventListener("abort", stop); resolve(); }, ms);
  signal?.addEventListener("abort", stop, { once: true });
});

/** Asks again when Sarvam was busy or the line dropped for a moment. */
export async function post(route: Route, path: string, body: unknown, signal?: AbortSignal): Promise<Response> {
  for (let n = 0; ; n++) {
    try {
      return await once(route, path, body, signal);
    } catch (e) {
      const wait = AGAIN[n];
      if (!(e instanceof SarvamError) || (e.kind !== "busy" && e.kind !== "network") || wait === undefined || e.after > 5) throw e;
      await pause(Math.max(wait * (0.8 + Math.random() * 0.4), e.after * 1000), signal);
    }
  }
}

async function once(route: Route, path: string, body: unknown, signal?: AbortSignal): Promise<Response> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (route.key) headers["api-subscription-key"] = route.key;
  const init: RequestInit = { method: "POST", headers, body: JSON.stringify(body) };
  if (signal) init.signal = signal;
  const { model = "", stream = false } = body as { model?: string; stream?: boolean };
  const what = `${path}${model && ` ${model}`}`;
  const began = performance.now();
  let res: Response;
  try {
    res = await (route.fetch ?? fetch)(route.http + path, init);
  } catch (e) {
    if (signal?.aborted) throw e;
    route.meter?.({ kind: "other", what, rupees: 0, status: 0 });
    throw new SarvamError("network", "Sarvam cannot be reached");
  }
  const ms = Math.round(performance.now() - began);
  if (!res.ok) route.meter?.({ kind: "other", what, rupees: 0, ms, status: res.status });
  else if (route.meter) {
    const known = askedCost(path, body as Record<string, unknown>);
    if (known) route.meter({ ...known, what, ms });
    // The answer says what it cost. A stream is counted where it is read.
    else if (!stream) void res.clone().json().then(({ usage: u }: { usage?: { prompt_tokens: number; completion_tokens: number } }) => u && route.meter!({ kind: kindOfModel(model), what, rupees: chatCost(model, u.prompt_tokens, u.completion_tokens), ms }), () => {});
  }
  if (!res.ok) throw new SarvamError(kindOf(res.status), (await res.text().catch(() => "")).slice(0, 300), res.status, Number(res.headers.get("retry-after")) || 0);
  return res;
}

export function socket(route: Route, path: string, query: Record<string, string>): Wire {
  // Browsers cannot send headers with a socket, so the key goes in as a subprotocol.
  const url = `${route.ws}${path}?${new URLSearchParams(query)}`;
  if (route.socket) return route.socket(url);
  return (route.key ? new WebSocket(url, [`api-subscription-key.${route.key}`]) : new WebSocket(url)) as Wire;
}

export function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function fromBase64(text: string): Uint8Array {
  const s = atob(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
