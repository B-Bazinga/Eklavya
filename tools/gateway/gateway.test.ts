import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterEach, beforeEach, expect, test } from "vitest";
import { WebSocket } from "ws";
import { createGateway } from "../../api/gateway.ts";
import { startStandin, type Standin } from "../standin/server.ts";

let sarvam: Standin;
let gate: Server;
let at = "";
const start = async (o: { together?: number; allowance?: number; key?: string; target?: string } = {}) => {
  gate = createGateway({ key: o.key ?? "demo-key", secret: "s", target: o.target ?? `http://127.0.0.1:${sarvam.port}`, allowance: o.allowance ?? 30, ...(o.together && { together: o.together }) });
  await new Promise<void>((r) => gate.listen(0, "127.0.0.1", r));
  at = `127.0.0.1:${(gate.address() as AddressInfo).port}`;
};
beforeEach(async () => { sarvam = await startStandin({ delay: 0 }); });
afterEach(async () => { gate.closeAllConnections(); gate.close(); await sarvam.close(); });

const chat = (body: object = {}, headers: Record<string, string> = {}) => fetch(`http://${at}/api/sarvam/v2/chat/completions`, {
  method: "POST", headers: { "content-type": "application/json", origin: `http://${at}`, ...headers },
  body: JSON.stringify({ model: "sarvam-105b", stream: true, messages: [{ role: "user", content: "The student asks: why?" }], ...body }),
});

test("a lesson passes through, also when the host has rewritten the address", async () => {
  await start();
  const res = await chat();
  expect(res.status).toBe(200);
  expect(await res.text()).toContain("data: [DONE]");
  const again = await fetch(`http://${at}/api/gateway?path=translate`, { method: "POST", headers: { origin: `http://${at}` }, body: JSON.stringify({ model: "sarvam-translate:v1", input: "a", target_language_code: "hi-IN" }) });
  expect(again.status).toBe(200);
});

test("only known calls, models and pages get in", async () => {
  await start();
  expect((await chat({ model: "something-expensive" })).status).toBe(400);
  expect((await chat({}, { origin: "https://elsewhere.example" })).status).toBe(403);
  const send = (path: string, method = "POST") => fetch(`http://${at}/api/sarvam${path}`, { method, headers: { origin: `http://${at}` }, ...(method === "POST" && { body: "{}" }) });
  expect((await send("/v1/files")).status).toBe(404);
  expect((await send("/doc-ai/v1/job/a%2F..%2Fb/other", "GET")).status).toBe(404);
  expect(sarvam.seen).toHaveLength(0);
  await chat({ max_tokens: 90_000, n: 20 });
  expect(sarvam.seen[0]!.body).toMatchObject({ max_tokens: 8000 });
  expect(sarvam.seen[0]!.body).not.toHaveProperty("n");
});

test("the allowance ends, and a changed or deleted cookie does not bring it back", async () => {
  await start({ allowance: 0.03 });
  const first = await chat();
  await first.text();
  const visit = first.headers.get("set-cookie")!.split(";")[0]!;
  expect(first.headers.get("set-cookie")).toContain("HttpOnly");
  let status = 200;
  for (let i = 0; i < 6 && status === 200; i++) status = (await chat({}, { cookie: visit })).status;
  expect(status).toBe(402);
  expect((await chat({}, { cookie: visit.replace(/~[\d.]+~/, "~0.000~") })).status).toBe(200);
  let tries = 0;
  while ((await chat()).status === 200 && tries < 60) tries++;
  expect(tries).toBeLessThan(60);
});

test("an own key is used for files only and is never replaced by ours", async () => {
  await start({ allowance: 0 });
  const form = new FormData();
  form.append("file", new Blob(["%PDF"]), "a.pdf");
  const headers = { origin: `http://${at}`, "api-subscription-key": "mine" };
  expect((await fetch(`http://${at}/api/sarvam/doc-ai/v1/job/parse`, { method: "POST", headers, body: form })).status).toBe(200);
  expect((await fetch(`http://${at}/api/sarvam/doc-ai/v1/job/abc/status`, { headers })).status).toBe(200);
  expect((await chat({}, { "api-subscription-key": "mine" })).status).toBe(400);
  const big = new FormData();
  big.append("file", new Blob([new Uint8Array(4_600_000)]), "b.pdf");
  expect(await fetch(`http://${at}/api/sarvam/doc-ai/v1/job/parse`, { method: "POST", headers, body: big }).then((r) => r.status, () => 413)).toBe(413);
});

const talk = (path: string, first: object, origin = `http://${at}`) => new Promise<{ messages: { type?: string; data?: { code?: number } }[]; code: number }>((resolve) => {
  const ws = new WebSocket(`ws://${at}/api/sarvam${path}`, { origin });
  const messages: { type?: string; data?: { code?: number; event_type?: string } }[] = [];
  ws.on("open", () => { ws.send(JSON.stringify({ type: "config", data: {} })); ws.send(JSON.stringify(first)); ws.send(JSON.stringify({ type: "flush" })); });
  ws.on("message", (d) => { const m = JSON.parse(d.toString()); messages.push(m); if (m.data?.event_type === "final") ws.close(); });
  ws.on("close", (code) => resolve({ messages, code }));
  ws.on("error", () => {});
});

test("all visitors together have a limit too", async () => {
  await start({ together: 0.02 });
  let n = 0;
  while ((await chat({}, { "x-forwarded-for": `10.0.0.${n}` })).status === 200 && n < 30) n++;
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThan(30);
});

test("finding out the language is allowed, for short texts", async () => {
  await start();
  const ask = (input: string) => fetch(`http://${at}/api/sarvam/text-lid`, { method: "POST", headers: { origin: `http://${at}` }, body: JSON.stringify({ input }) });
  expect((await ask("Mujhe samajh nahi aata")).status).toBe(200);
  expect((await ask("a".repeat(1001))).status).toBe(400);
});

test("a file costs what its pages cost, and one that hides them costs the most", async () => {
  await start();
  const spent = async (body: string) => {
    const form = new FormData();
    form.append("file", new Blob([body]), "a.pdf");
    const res = await fetch(`http://${at}/api/sarvam/doc-ai/v1/job/parse`, { method: "POST", headers: { origin: `http://${at}` }, body: form });
    return Number(res.headers.get("set-cookie")!.split("~")[2]);
  };
  expect(await spent("%PDF-1.7 /Type /Pages /Type /Page /Type/Page /Type /Page")).toBe(1.5);
  expect(await spent("%PDF-1.7 /ObjStm")).toBe(10);
  expect(await spent("a photo")).toBe(0.5);
});

test("the voice passes through and stops when the allowance is used up", async () => {
  await start({ allowance: 0.5 });
  const say = { type: "text", data: { text: "Hello there. ".repeat(3) } };
  const heard = await talk("/text-to-speech/ws?model=bulbul:v4-flash&send_completion_event=true", say);
  expect(heard.messages.some((m) => m.type === "audio")).toBe(true);
  const over = await talk("/text-to-speech/ws?model=bulbul:v4-flash", { type: "text", data: { text: "x".repeat(2000) } });
  expect(over.messages.at(-1)).toMatchObject({ type: "error", data: { code: 402 } });
  expect((await talk("/text-to-speech/ws?model=other", say)).code).toBe(1008);
  expect((await talk("/text-to-speech/ws?model=bulbul:v4-flash", say, "https://elsewhere.example")).code).toBe(1008);
});

test("without a demo key the page is told to use an own one", async () => {
  await start({ key: "" });
  expect((await chat()).status).toBe(402);
});
