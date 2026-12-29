import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { WebSocketServer, type WebSocket } from "ws";
import { INTERRUPTION, MEANWHILE, MEET, OPENING, PAGES, PLAN, REPLY, SECTIONS, SHAPES, STEER } from "./scripts.ts";

export type Standin = { port: number; seen: { path: string; body: unknown }[]; close(): Promise<void> };
export type StandinOptions = {
  port?: number;
  /** 1 is about as fast as a real model, 0 has no delays. */
  delay?: number;
  /** Answer every request with this status. Can be changed while it runs. */
  fail?: number | undefined;
  /** What the judge says about every answer, 0 to 1. */
  judge?: number;
  /** What the teacher writes, instead of the prepared lesson. */
  script?(last: string): string | null | undefined;
  /** What the draughtsman and the scribe answer. */
  drawing?: string;
  notes?: { n: number; kind: string; text: string; means: string }[];
};

const RATE = 24000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Imitates the Sarvam endpoints that Eklavya uses, for work and tests without a key. */
export function startStandin(o: StandinOptions = {}): Promise<Standin> {
  const { port = 0, delay = 1 } = o;
  const seen: Standin["seen"] = [];
  let polls = 0;
  const server = createServer((req, res) => void answer(req, res).catch(() => res.destroy()));
  const sockets = new WebSocketServer({ server, handleProtocols: (p) => [...p][0] ?? false });

  async function answer(req: IncomingMessage, res: ServerResponse) {
    res.setHeader("access-control-allow-origin", "*");
    res.setHeader("access-control-allow-headers", "*");
    if (req.method === "OPTIONS") return void res.writeHead(204).end();
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const raw = Buffer.concat(chunks).toString("utf8");
    const path = new URL(req.url ?? "/", "http://x").pathname;
    const body = req.headers["content-type"]?.includes("json") ? JSON.parse(raw || "{}") : { bytes: raw.length };
    seen.push({ path, body });
    if (o.fail) return void res.writeHead(o.fail, { "content-type": "application/json" }).end(JSON.stringify({ error: { message: `status ${o.fail}` } }));
    const json = (o: unknown) => void res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(o));

    if (path === "/v2/systemone") {
      await sleep(80 * delay);
      const said = /(?:student says|microphone heard): "(.*)"$/s.exec(body.state)?.[1] ?? "";
      const kind = /(teach me|instead|other topic)/i.test(said) ? "subject" : "question";
      return json({
        model: "sarvam-prism", usage: { input_tokens: 40, output_tokens: 0 },
        answers: Object.fromEntries(Object.entries(body.questions as Record<string, { type: string }>).map(([id, q]) =>
          [id, q.type === "noul" ? { type: "noul", noul: id === "test" ? 0.9 : id === "forme" ? (/charger|dinner|मम्मी/.test(said) ? 0.06 : 0.9) : o.judge ?? 0.9 } : { type: "choice", choice: kind, confidence: 0.9, probabilities: { [kind]: 0.9 } }])),
      });
    }
    if (path === "/v2/embeddings")
      return json({ data: (body.input as string[]).map((text, index) => ({ index, embedding: vector(text.replace(/^.*?(text|query): /, "")) })) });
    if (path === "/text-lid") return json({ request_id: "x", language_code: /\b(enna|eppadi|seiyum)\b/i.test(body.input) ? "ta-IN" : "en-IN", script_code: "Latn" });
    if (path === "/translate") return json({ request_id: "x", translated_text: String(body.input).split("\n").map((l) => l && `${body.target_language_code.slice(0, 2)}: ${l}`).join(String(body.input).includes("glued") ? " " : "\n"), source_language_code: body.source_language_code });
    if (path === "/doc-ai/v1/job/parse") {
      polls = 0;
      return json({ job_id: "job 1", status: "pending", run_id: "r" });
    }
    if (path.endsWith("/status")) return json({ job_id: "job 1", status: ++polls > 1 ? "completed" : "running", usage: { pages_total: 2, pages_processed: Math.min(2, polls) } });
    if (path.endsWith("/results"))
      return json({ type: "digitise", job_id: "job 1", status: "completed", usage: {}, documents: [{ pages: PAGES.map((p) => ({ page_num: p.page, blocks: [
        { text: p.text, layout_tag: "paragraph", reading_order: 2 }, { text: p.title, layout_tag: "section-title", reading_order: 1 }, { text: "Journal 12", layout_tag: "header", reading_order: 0 },
      ] })) }] });
    if (path !== "/v2/chat/completions") return void res.writeHead(404).end("{}");
    const said = body.messages.at(-1).content;
    const last: string = typeof said === "string" ? said : said[0].text;
    const usage = { prompt_tokens: 1200, completion_tokens: 300 };
    if (typeof said !== "string") {
      await sleep(500 * delay);
      return json({ choices: [{ message: { role: "assistant", content: last.includes("Which one shows it") ? "1" : "A photograph of light in the evening sky above the sea." } }], usage });
    }
    const shape = /one JSON object "(\w+)"/.exec(String(body.messages[0].content))?.[1];
    if (shape) {
      await sleep(1500 * delay);
      return json({ choices: [{ message: { role: "assistant", content: JSON.stringify(shape === "board_notes" ? { notes: o.notes ?? [] } : SHAPES[shape]) } }], usage });
    }
    // The draughtsman, who works beside the teacher.
    const script = String(body.messages[0].content).startsWith("You draw the diagrams") ? o.drawing ?? "none" : o.script?.(last) ?? (last.startsWith("The student asks") || last.startsWith("Now you have read it") ? OPENING
      : last.startsWith("The student brought") ? MEET
      : last.startsWith("The student answers") ? (last.includes("still reading") ? MEANWHILE : STEER)
      : last.startsWith("The student interrupts") ? INTERRUPTION
      : last.startsWith("From now on speak") ? "> So the light changes its direction, not its colour.\n"
      : last.startsWith("The student says") ? REPLY
      : SECTIONS.find((s) => PLAN.sections.some((p) => last.includes(`"${p.title}"`) && s.includes(p.title))) ?? SECTIONS.at(-1)!);
    res.writeHead(200, { "content-type": "text/event-stream" });
    await sleep(280 * delay);
    for (const piece of script.match(/[\s\S]{1,5}/g) ?? []) {
      if (res.destroyed) return;
      res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: piece } }] })}\n\n`);
      if (delay) await sleep(9 * delay);
    }
    res.write(`data: ${JSON.stringify({ choices: [], usage })}\n\n`);
    res.end("data: [DONE]\n\n");
  }

  sockets.on("connection", (ws, req) => {
    const url = new URL(req.url ?? "/", "http://x");
    seen.push({ path: url.pathname, body: Object.fromEntries(url.searchParams) });
    if (url.pathname.startsWith("/text-to-speech")) voice(ws, delay, seen);
    else hearing(ws);
  });

  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve({
    port: (server.address() as AddressInfo).port, seen,
    close: () => new Promise((done) => {
      for (const c of sockets.clients) c.terminate();
      server.closeAllConnections();
      server.close(() => done());
    }),
  })));
}

/** Texts with the same words get similar vectors. */
function vector(text: string): number[] {
  const v = Array<number>(64).fill(0);
  for (const w of text.toLowerCase().match(/\p{L}{3,}/gu) ?? []) v[[...w].reduce((h, c) => (h * 31 + c.codePointAt(0)!) >>> 0, 7) % 64]! += 1;
  const length = Math.hypot(...v) || 1;
  return v.map((n) => n / length);
}

/** Hums the sentence: one soft tone per syllable, so that length and loudness are lifelike. */
function voice(ws: WebSocket, delay: number, seen: Standin["seen"]) {
  let text = "";
  let queue = Promise.resolve();
  ws.on("message", (raw) => {
    const m = JSON.parse(String(raw));
    if (m.type === "config") seen.push({ path: "config", body: m.data });
    if (m.type === "text") text += m.data.text;
    if (m.type !== "flush") return;
    const said = text;
    text = "";
    queue = queue.then(async () => {
      await sleep(140 * delay);
      const syllables = Math.max(2, Math.round(said.length / 3));
      for (let from = 0; from < syllables; from += 6) {
        const n = Math.min(6, syllables - from);
        const pcm = new Int16Array(Math.round(n * 0.19 * RATE));
        for (let i = 0; i < pcm.length; i++) {
          const t = i / RATE;
          const s = Math.floor(t / 0.19) + from;
          const pitch = 170 + 26 * Math.sin(s * 1.7) - 24 * (s / syllables);
          const shape = Math.sin(Math.PI * ((t % 0.19) / 0.19)) ** 1.4;
          pcm[i] = 5200 * shape * (Math.sin(2 * Math.PI * pitch * t) + 0.35 * Math.sin(4 * Math.PI * pitch * t));
        }
        if (ws.readyState !== 1) return;
        ws.send(JSON.stringify({ type: "audio", data: { content_type: "audio/pcm", audio: Buffer.from(pcm.buffer).toString("base64") } }));
        await sleep(40 * delay);
      }
      if (ws.readyState === 1) ws.send(JSON.stringify({ type: "event", data: { event_type: "final" } }));
    });
  });
}

const HEARD = ["Why is the sky blue?", "But does the light lose its colour then?", "Because our eyes do not see violet so well?"];

/** Finds speech by loudness and answers with prepared sentences. */
function hearing(ws: WebSocket) {
  let n = 0;
  let loud = 0;
  let quiet = 0;
  let speaking = false;
  ws.send(JSON.stringify({ event: "session.begin", request_id: "standin", config: {} }));
  ws.on("message", (raw) => {
    const m = JSON.parse(String(raw));
    if (m.event === "end") return ws.close();
    if (m.event !== "audio_input") return;
    const bytes = Buffer.from(m.audio, "base64");
    const pcm = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length >> 1);
    const level = Math.sqrt(pcm.reduce((a, b) => a + b * b, 0) / pcm.length) / 32768;
    const ms = pcm.length / 16;
    if (level > 0.02) [loud, quiet] = [loud + ms, 0];
    else [loud, quiet] = [speaking ? loud : 0, quiet + ms];
    if (!speaking && loud > 160) {
      speaking = true;
      ws.send(JSON.stringify({ event: "vad.speech_start", utterance_idx: n }));
    }
    if (speaking && quiet > 550) {
      speaking = false;
      loud = 0;
      ws.send(JSON.stringify({ event: "vad.speech_end", utterance_idx: n }));
      ws.send(JSON.stringify({ event: "transcript.final", utterance_idx: n, text: HEARD[n++ % HEARD.length], language: "en-IN" }));
    }
  });
}
