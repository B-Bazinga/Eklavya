import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv, type Plugin } from "vite";
import { startStandin } from "../../tools/standin/server.ts";

const root = fileURLToPath(new URL("../..", import.meta.url));

/**
 * While developing, `/api/sarvam` goes to Sarvam with the key from `.env`. The
 * key stays in this process. Without a key it goes to the stand-in.
 */
function sarvam(key: string): Plugin {
  return {
    name: "sarvam",
    apply: "serve",
    async config() {
      const standin = key ? null : await startStandin();
      console.log(key ? "Lessons use the real Sarvam API" : "No SARVAM_API_KEY in .env: lessons use the stand-in");
      return {
        server: {
          proxy: {
            "/api/sarvam": {
              target: key ? "https://api.sarvam.ai" : `http://127.0.0.1:${standin!.port}`,
              changeOrigin: true,
              ws: true,
              rewrite: (p: string) => p.replace("/api/sarvam", ""),
              ...(key && { headers: { "api-subscription-key": key } }),
            },
          },
        },
      };
    },
  };
}

/** The site serves pages without their ending, and all of the docs from one, so the dev server does too. */
const shortNames: Plugin = {
  name: "short-names",
  configureServer: (server) => void server.middlewares.use((req, _, next) => { if (req.url === "/learn") req.url = "/learn.html"; if (/^\/docs(\/[\w-]*)?(\?|$)/.test(req.url ?? "")) req.url = "/docs.html"; next(); }),
};

export default defineConfig(({ mode }) => ({
  plugins: [shortNames, react(), tailwind(), sarvam(process.env.SARVAM_API_KEY || loadEnv(mode, root, "SARVAM_").SARVAM_API_KEY || "")],
  server: { port: 5180, strictPort: true },
  build: { target: "es2023", rollupOptions: { input: { index: "index.html", learn: "learn.html", docs: "docs.html" } } },
}));
