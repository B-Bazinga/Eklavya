import { existsSync, readFileSync, statSync } from "node:fs";
import http from "node:http";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createGateway } from "../api/gateway.ts";
import { startStandin } from "./standin/server.ts";

/**
 * Serves the built site with its gateway, as Vercel does: `node tools/site.ts`.
 * Without SARVAM_API_KEY the lessons come from the stand-in.
 */
const root = fileURLToPath(new URL("..", import.meta.url));
const dist = join(root, "apps/studio/dist");
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".jpg": "image/jpeg", ".webp": "image/webp", ".png": "image/png", ".json": "application/json", ".mp4": "video/mp4" };
const headers = Object.fromEntries((JSON.parse(readFileSync(join(root, "vercel.json"), "utf8")).headers[0].headers as { key: string; value: string }[]).map((h) => [h.key, h.value]));

const key = process.env.SARVAM_API_KEY ?? "";
const standin = key ? null : await startStandin();
const gate = createGateway({ key: key || "stand-in", secret: "local", ...(standin && { target: `http://127.0.0.1:${standin.port}`, allowance: 1000 }) });

const server = http.createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname);
  if (path.startsWith("/api/")) return void gate.emit("request", req, res);
  const wanted = normalize(join(dist, /^\/docs\/[\w-]*$/.test(path) ? "/docs" : path));
  const file = [wanted, `${wanted}.html`, join(wanted, "index.html")].find((f) => existsSync(f) && statSync(f).isFile());
  if (!file || !file.startsWith(dist + sep)) return void res.writeHead(404).end("Not found");
  res.writeHead(200, { ...headers, "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
});
server.on("upgrade", (req, socket, head) => gate.emit("upgrade", req, socket, head));
server.listen(Number(process.env.PORT) || 5190, "127.0.0.1", () => console.log(`http://localhost:${Number(process.env.PORT) || 5190}`));
