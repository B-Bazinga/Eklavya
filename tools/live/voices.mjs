/** Asks Bulbul for one word in every voice the app uses. Run: node --env-file=.env tools/live/voices.mjs */
import { readFileSync } from "node:fs";
const key = process.env.SARVAM_API_KEY;
const src = readFileSync(new URL("../../packages/engine/src/sarvam/languages.ts", import.meta.url), "utf8");
for (const [, code, voices] of src.matchAll(/"([a-z]{2,3}-IN)":\s*\{([^}]*)\}/g)) {
  for (const [, field, speaker] of voices.matchAll(/(voice|other|second|guest|\w*[vV]oice\w*):\s*"([^"]+)"/g)) await new Promise((done) => {
    const t = performance.now();
    const ws = new WebSocket("wss://api.sarvam.ai/text-to-speech/ws?model=bulbul:v4-flash&send_completion_event=true", [`api-subscription-key.${key}`]);
    let bytes = 0, first = 0, open = 0, said = "";
    const timer = setTimeout(() => { said ||= "timeout"; ws.close(); }, 8000);
    ws.onopen = () => {
      open = performance.now() - t;
      ws.send(JSON.stringify({ type: "config", data: { language_code: code, speaker, speech_sample_rate: "24000", output_audio_codec: "linear16", pace: 0.95, min_buffer_size: 30, max_chunk_length: 200 } }));
      ws.send(JSON.stringify({ type: "text", data: { text: "Namaste." } }));
      ws.send(JSON.stringify({ type: "flush" }));
    };
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.type === "audio") { first ||= performance.now() - t - open; bytes += m.data.audio.length * 0.75; } else { said = m.type === "event" ? "ok" : e.data.slice(0, 400); ws.close(); } };
    ws.onclose = () => { clearTimeout(timer); console.log(code, field, speaker, `open ${open | 0} ms, first sound ${first | 0} ms, ${(bytes / 48000).toFixed(1)} s, ${said}`); done(); };
  });
}
