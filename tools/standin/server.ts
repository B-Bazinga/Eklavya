import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { WebSocketServer, type WebSocket } from "ws";
import { INTERRUPTION, OPENING, PLAN, REPLY, SECTIONS } from "./scripts.ts";

export type Standin = { port: number; seen: { path: string; body: unknown }[]; close(): Promise<void> };
export type StandinOptions = {
  port?: number;
  /** 1 is about as fast as a real model, 0 has no delays. */
  delay?: number;
  /** Answer every request with this status. */
  fail?: number;
};

const RATE = 24000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Imitates the Sarvam endpoints that Eklavya uses, for work and tests without a key. */
export function startStandin({ port = 0, delay = 1, fail }: StandinOptions = {}): Promise<Standin> {
  const seen: Standin["seen"] = [];
  const server = createServer((req, res) => void answer(req, res).catch(() => res.destroy()));
  const sockets = new WebSocketServer({ server, handleProtocols: (p) => [...p][0] ?? false });
  let section = 0;

  async function answer(req: IncomingMessage, res: ServerResponse) {
    res.setHeader("access-control-allow-origin", "*");
    res.setHeader("access-control-allow-headers", "*");
    if (req.method === "OPTIONS") return void res.writeHead(204).end();
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const path = new URL(req.url ?? "/", "http://x").pathname;
    const body = JSON.parse(raw || "{}");
    seen.push({ path, body });
    if (fail) return void res.writeHead(fail, { "content-type": "application/json" }).end(JSON.stringify({ error: { message: `status ${fail}` } }));
    const json = (o: unknown) => void res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(o));

    if (path === "/v2/systemone") {
      await sleep(80 * delay);
      const said = /says in the middle of it: "(.*)"$/s.exec(body.state)?.[1] ?? "";
      const kind = /(teach me|instead|other topic)/i.test(said) ? "subject" : "question";
      return json({
        model: "sarvam-prism", usage: { input_tokens: 40, output_tokens: 0 },
        answers: Object.fromEntries(Object.entries(body.questions as Record<string, { type: string }>).map(([id, q]) =>
          [id, q.type === "noul" ? { type: "noul", noul: 0.9 } : { type: "choice", choice: kind, confidence: 0.9, probabilities: { [kind]: 0.9 } }])),
      });
    }
    if (path !== "/v2/chat/completions") return void res.writeHead(404).end("{}");
    const last: string = body.messages.at(-1).content;
    const usage = { prompt_tokens: 1200, completion_tokens: 300 };
    if (body.response_format) {
      await sleep(1500 * delay);
      return json({ choices: [{ message: { role: "assistant", content: JSON.stringify(PLAN) } }], usage });
    }
    if (last.startsWith("The student asks")) section = 0;
    const script = last.startsWith("The student asks") ? OPENING
      : last.startsWith("The student interrupts") ? INTERRUPTION
      : last.startsWith("The student says") ? REPLY
      : last.startsWith("Go back") ? SECTIONS[Math.max(0, section - 1)]!
      : SECTIONS[Math.min(section++, SECTIONS.length - 1)]!;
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
