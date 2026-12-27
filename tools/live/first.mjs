/** One small call to each Sarvam service that Eklavya uses. Costs well under a rupee. Run: node --env-file=.env tools/live/first.mjs */
import { writeFileSync } from "node:fs";
const key = process.env.SARVAM_API_KEY;
if (!key) throw new Error("No SARVAM_API_KEY in .env");
const base = "https://api.sarvam.ai";
const post = async (path, body) => {
  const t = performance.now();
  const r = await fetch(base + path, { method: "POST", headers: { "api-subscription-key": key, "content-type": "application/json" }, body: JSON.stringify(body) });
  const text = await r.text();
  console.log(`\n${path} ${body.model ?? ""}: ${r.status} in ${Math.round(performance.now() - t)} ms`);
  for (const [k, v] of r.headers) if (/limit|credit|balance|usage|request-id/i.test(k)) console.log(`  ${k}: ${v}`);
  console.log("  " + text.slice(0, 500));
  return r.ok ? JSON.parse(text) : null;
};
const hello = [{ role: "user", content: "In one short sentence: why is the sky blue?" }];
await post("/v2/chat/completions", { model: "sarvam-105b-conversations", messages: hello, max_tokens: 80 });
for (const model of ["sarvam-105b", "glm5.3-flash"]) await post("/v2/chat/completions", { model, messages: hello, max_tokens: 400 });
await post("/text-lid", { input: "Mujhe Krebs cycle samajh nahi aata" });
await post("/v2/embeddings", { model: "embeddinggemma-2", input: ["Light is scattered by air."] });
await post("/translate", { model: "sarvam-translate:v1", input: "The sky is blue.", source_language_code: "en-IN", target_language_code: "hi-IN" });

const t = performance.now();
let first = 0;
const sound = [];
await new Promise((resolve) => {
  const ws = new WebSocket(`${base.replace("http", "ws")}/text-to-speech/ws?model=bulbul:v4-flash&send_completion_event=true`, [`api-subscription-key.${key}`]);
  ws.onopen = () => {
    ws.send(JSON.stringify({ type: "config", data: { language_code: "hi-IN", speaker: "ritu_hi_edtech", output_audio_codec: "linear16", speech_sample_rate: "24000" } }));
    ws.send(JSON.stringify({ type: "text", data: { text: "नमस्ते, मैं एकलव्य हूँ।" } }));
    ws.send(JSON.stringify({ type: "flush" }));
  };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.type === "audio") { first ||= performance.now() - t; sound.push(Buffer.from(m.data.audio, "base64")); }
    else { console.log("  voice:", e.data.slice(0, 300)); ws.close(); }
  };
  ws.onclose = (e) => { console.log(`\nvoice: first sound after ${Math.round(first)} ms, closed ${e.code} ${e.reason}`); resolve(); };
  setTimeout(() => ws.close(), 15000);
});
if (sound.length) {
  const pcm = Buffer.concat(sound), head = Buffer.alloc(44);
  head.write("RIFF", 0); head.writeUInt32LE(36 + pcm.length, 4); head.write("WAVEfmt ", 8); head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(24000, 24); head.writeUInt32LE(48000, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34);
  head.write("data", 36); head.writeUInt32LE(pcm.length, 40);
  writeFileSync(new URL("hello.wav", import.meta.url), Buffer.concat([head, pcm]));
  console.log(`voice: ${(pcm.length / 48000).toFixed(1)} s saved to tools/live/hello.wav`);
}
