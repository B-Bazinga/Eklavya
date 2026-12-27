import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import http, { type IncomingMessage, type ServerResponse } from "node:http";
import { Readable } from "node:stream";
import { WebSocket, WebSocketServer } from "ws";

/**
 * The free demo. It adds our key to a small list of calls, so the key never
 * reaches a page, and gives every visitor a daily allowance in rupees. The
 * allowance is soft: the hard limit is the prepaid credit of the demo key.
 * Whoever brings an own key passes through here only with files, uncounted,
 * because Document AI does not answer pages of other sites.
 */
export type GatewayOptions = { key: string; secret: string; target?: string; allowance?: number; /** What all visitors together may use in a day, as far as this instance knows. */ together?: number };

const MODELS: Record<string, [input: number, output: number]> = { "sarvam-105b": [10, 25], "sarvam-105b-conversations": [10, 25], "glm5.3": [126, 390], "glm5.3-flash": [13.5, 45] };
const SPEAK = 2 / 1000; // ₹ for a letter
const HEAR = 0.01; // ₹ for a second
const PAGE = 0.5; // ₹ for a page of a file
const MOST = { json: 1_200_000, file: 4_400_000, message: 100_000 };
const JOB = /^\/doc-ai\/v1\/job\/[\w%~-]+\/(status|results)$/;

type Purse = { id: string; day: string; spent: number };
type Job = { messages?: unknown; input?: unknown; model?: string; max_tokens?: number; [k: string]: unknown };

export function createGateway({ key, secret, target = "https://api.sarvam.ai", allowance = 30, together = 300 }: GatewayOptions): http.Server {
  /** What this instance has seen, so that deleting the cookie does not help. */
  const seen = new Map<string, number>();
  let seenDay = "";
  let everybody = 0;
  const today = () => new Date().toISOString().slice(0, 10);
  const sign = (text: string) => createHmac("sha256", secret).update(text).digest("base64url");
  const place = (req: IncomingMessage) => createHash("sha256").update(secret + String(req.headers["x-forwarded-for"] ?? req.socket.remoteAddress).split(",")[0]).digest("base64url").slice(0, 16);

  function purse(req: IncomingMessage): Purse {
    const day = today();
    if (seenDay !== day) { seen.clear(); seenDay = day; everybody = 0; }
    const [id, date, spent, mark] = (/(?:^|;\s*)visit=([^;]+)/.exec(req.headers.cookie ?? "")?.[1] ?? "").split("~");
    const mine = `${id}~${date}~${spent}`;
    const good = !!mark && mark.length === sign(mine).length && timingSafeEqual(Buffer.from(mark), Buffer.from(sign(mine)));
    const p = { id: good ? id! : randomUUID(), day, spent: good && date === day ? Number(spent) : 0 };
    p.spent = Math.max(p.spent, seen.get(p.id) ?? 0);
    return p;
  }
  const used = (req: IncomingMessage, p: Purse) => everybody >= together ? Infinity : Math.max(p.spent, (seen.get(place(req)) ?? 0) / 8);
  function pay(req: IncomingMessage, p: Purse, rupees: number) {
    p.spent += rupees;
    everybody += rupees;
    seen.set(p.id, p.spent);
    // A school may share one address, so an address gets eight allowances.
    seen.set(place(req), (seen.get(place(req)) ?? 0) + rupees);
  }
  const cookie = (p: Purse) => {
    const mine = `${p.id}~${p.day}~${p.spent.toFixed(3)}`;
    return `visit=${mine}~${sign(mine)}; Path=/; Max-Age=86400; HttpOnly; SameSite=Strict; Secure`;
  };

  /** Only our own page may use our key. */
  const ours = (req: IncomingMessage) => {
    const { origin, host } = req.headers;
    if (origin) { try { return new URL(origin).host === (req.headers["x-forwarded-host"] ?? host); } catch { return false; } }
    return req.headers["sec-fetch-site"] === "same-origin";
  };
  function address(req: IncomingMessage) {
    const url = new URL(req.url ?? "/", "http://x");
    const inside = url.searchParams.get("path");
    url.searchParams.delete("path");
    // The host may give the address before or after its rewrite.
    const path = url.pathname.startsWith("/api/sarvam/") ? url.pathname.slice("/api/sarvam".length) : `/${inside ?? ""}`;
    return { path, query: url.searchParams };
  }

  const server = http.createServer((req, res) => {
    void answer(req, res).catch(() => {
      if (res.headersSent) return res.destroy();
      say(res, 502, "Sarvam cannot be reached");
    });
  });

  async function answer(req: IncomingMessage, res: ServerResponse) {
    const { path, query } = address(req);
    const own = String(req.headers["api-subscription-key"] ?? "");
    const files = path === "/doc-ai/v1/job/parse" && req.method === "POST";
    const job = JOB.test(path) && !path.includes("..") && req.method === "GET";
    const json = req.method === "POST" && ["/v2/chat/completions", "/v2/embeddings", "/v2/systemone", "/translate", "/text-lid"].includes(path);
    if (!files && !job && !json) return say(res, 404, "Not part of the demo");
    if (!ours(req)) return say(res, 403, "Only for the Eklavya page");
    if (own && json) return say(res, 400, "With your own key, talk to Sarvam directly");
    if (!own && !key) return say(res, 402, "There is no demo key");

    const p = purse(req);
    if (!own && !job && used(req, p) >= allowance) return say(res, 402, "The allowance for today is used up");
    const body = req.method === "POST" ? await read(req, files ? MOST.file : MOST.json) : null;
    if (body === "large") return say(res, 413, "Too large");
    let send: Buffer | string | null = body;
    if (json) {
      const checked = check(path, body!);
      if (typeof checked === "string") return say(res, 400, checked);
      pay(req, p, checked.rupees);
      send = JSON.stringify(checked.job);
    } else if (files && !own) pay(req, p, pagesIn(body!) * PAGE);

    const stop = new AbortController();
    res.on("close", () => stop.abort());
    const headers: Record<string, string> = { "api-subscription-key": own || key };
    if (send) headers["content-type"] = json ? "application/json" : String(req.headers["content-type"] ?? "");
    const cursor = query.get("cursor");
    const reply = await fetch(`${target}${path}${job && cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`, { method: req.method!, headers, signal: stop.signal, ...(send && { body: send as BodyInit }) });
    // When the demo key itself fails, that is not the visitor's key.
    const status = !own && [401, 403].includes(reply.status) ? 402 : reply.status;
    res.writeHead(status, { "content-type": reply.headers.get("content-type") ?? "application/json", "cache-control": "no-store", "x-accel-buffering": "no", ...(!own && { "set-cookie": cookie(p) }) });
    if (!reply.body) return void res.end();
    const stream = Readable.fromWeb(reply.body as Parameters<typeof Readable.fromWeb>[0]);
    stream.on("error", () => res.destroy());
    stream.pipe(res);
  }

  /** Lets through what the app needs, no more. */
  function check(path: string, raw: Buffer): string | { job: Job; rupees: number } {
    let job: Job;
    try { job = JSON.parse(raw.toString("utf8")); } catch { return "Not JSON"; }
    if (!job || typeof job !== "object" || Array.isArray(job)) return "Not an object";
    const tokens = (x: unknown) => JSON.stringify(x ?? "").length / 3.5;
    if (path === "/v2/embeddings") return job.model === "embeddinggemma-2" ? { job, rupees: tokens(job.input) * 2e-6 } : "Unknown model";
    if (path === "/v2/systemone") return job.model === "sarvam-prism" ? { job, rupees: tokens(job) * 4e-6 } : "Unknown model";
    if (path === "/translate") return job.model === "sarvam-translate:v1" && String(job.input).length <= 2500 ? { job, rupees: String(job.input).length * 2e-3 } : "Unknown model";
    if (path === "/text-lid") return String(job.input).length <= 1000 ? { job, rupees: String(job.input).length * 0.35e-3 } : "Too long";
    const price = MODELS[job.model ?? ""];
    if (!price) return "Unknown model";
    job.max_tokens = Math.min(Number(job.max_tokens) || 1500, 8000);
    delete job.n;
    // A picture is counted by itself, not by the letters it is sent in.
    const pictures = JSON.stringify(job.messages ?? "").split('"image_url":{').length - 1;
    const input = job.model === "glm5.3-flash" ? 500 + 1500 * Math.max(1, pictures) : tokens(job.messages);
    return { job, rupees: (input * price[0] + job.max_tokens * 0.35 * price[1]) / 1e6 };
  }

  // ---- the two sockets for hearing and speaking ----------------------------

  const sockets = new WebSocketServer({ server, maxPayload: MOST.message });
  sockets.on("connection", (page, req) => {
    const { path, query } = address(req);
    const speaks = path === "/text-to-speech/ws" && query.get("model") === "bulbul:v4-flash";
    const hears = path === "/speech-to-text-realtime/ws" && query.get("model") === "saaras:v4";
    if ((!speaks && !hears) || !ours(req)) return page.close(1008, "Not part of the demo");
    const p = purse(req);
    const refuse = (code: number, message: string) => {
      page.send(JSON.stringify(speaks ? { type: "error", data: { code, message } } : { event: "error", is_fatal: true, status_code: code, message }));
      page.close(1008, message);
    };
    if (!key || used(req, p) >= allowance) return refuse(402, "The allowance for today is used up");

    const there = new WebSocket(`${target.replace(/^http/, "ws")}${path}?${query}`, { headers: { "api-subscription-key": key }, maxPayload: 4_000_000 });
    const waiting: string[] = [];
    page.on("message", (data) => {
      const text = data.toString();
      const m = parse(text) as { type?: string; audio?: string; data?: { text?: string } } | null;
      if (!m) return page.close(1003, "Not JSON");
      pay(req, p, speaks ? (m.type === "text" ? String(m.data?.text ?? "").length * SPEAK : 0) : (String(m.audio ?? "").length * 0.75 / 32000) * HEAR);
      if (used(req, p) >= allowance * 1.1) return refuse(402, "The allowance for today is used up");
      if (there.readyState === WebSocket.OPEN) there.send(text);
      else if (waiting.length < 80) waiting.push(text);
    });
    there.on("open", () => waiting.splice(0).forEach((t) => there.send(t)));
    there.on("message", (data) => { if (page.readyState === WebSocket.OPEN) page.send(data.toString()); });
    there.on("unexpected-response", (_, reply) => { refuse(reply.statusCode === 401 || reply.statusCode === 403 ? 402 : reply.statusCode ?? 502, "Sarvam refused"); there.terminate(); });
    there.on("error", () => page.close(1011));
    there.on("close", () => page.close());
    page.on("error", () => there.terminate());
    page.on("close", () => (there.readyState === WebSocket.CONNECTING ? there.terminate() : there.close()));
  });
  server.on("close", () => sockets.clients.forEach((c) => c.terminate()));
  return server;
}

/** How many pages a file has. Our page writes PDFs in which they can be counted. Any other PDF counts as 20, the most that Sarvam takes. */
function pagesIn(file: Buffer) {
  const text = file.toString("latin1");
  if (!text.includes("%PDF-")) return 1;
  return Math.min(20, text.match(/\/Type\s*\/Page(?!\w)/g)?.length || 20);
}

function parse(text: string): unknown {
  try { return JSON.parse(text); } catch { return null; }
}
function say(res: ServerResponse, status: number, message: string) {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify({ error: { message } }));
}
async function read(req: IncomingMessage, most: number): Promise<Buffer | "large"> {
  const all: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > most) return "large";
    all.push(chunk as Buffer);
  }
  return Buffer.concat(all);
}

const key = process.env.SARVAM_API_KEY ?? "";
export default createGateway({ key, secret: process.env.GATEWAY_SECRET || createHash("sha256").update(`gateway ${key}`).digest("hex"), allowance: Number(process.env.DAILY_RUPEES) || 30, together: Number(process.env.DAILY_RUPEES_TOGETHER) || 300 });
