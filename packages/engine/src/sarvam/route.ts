/**
 * The way to Sarvam. With a key the page talks to Sarvam directly; without one
 * something in between adds it (the desktop app, the demo gateway, the dev server).
 */
export type Route = { http: string; ws: string; key?: string; /** Way to Document AI, where it is another one. */ files?: string };

export const DIRECT = { http: "https://api.sarvam.ai", ws: "wss://api.sarvam.ai" } as const;

export type Trouble = "key" | "credit" | "busy" | "network" | "refused";

export class SarvamError extends Error {
  constructor(readonly kind: Trouble, message: string, readonly status = 0) {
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

export async function post(route: Route, path: string, body: unknown, signal?: AbortSignal): Promise<Response> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (route.key) headers["api-subscription-key"] = route.key;
  const init: RequestInit = { method: "POST", headers, body: JSON.stringify(body) };
  if (signal) init.signal = signal;
  let res: Response;
  try {
    res = await fetch(route.http + path, init);
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new SarvamError("network", "Sarvam cannot be reached");
  }
  if (!res.ok) throw new SarvamError(kindOf(res.status), (await res.text().catch(() => "")).slice(0, 300), res.status);
  return res;
}

export function socket(route: Route, path: string, query: Record<string, string>): WebSocket {
  // Browsers cannot send headers with a socket, so the key goes in as a subprotocol.
  const url = `${route.ws}${path}?${new URLSearchParams(query)}`;
  return route.key ? new WebSocket(url, [`api-subscription-key.${route.key}`]) : new WebSocket(url);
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
