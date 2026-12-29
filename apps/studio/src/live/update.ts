import { version } from "../../package.json";
import { desktop } from "./desktop";

const LATEST = "https://api.github.com/repos/B-Bazinga/Eklavya/releases/latest";
export const INSTALLER = "https://github.com/B-Bazinga/Eklavya/releases/latest/download/Eklavya-Setup.exe";

/** Whether version `a` came after version `b`. */
export const isNewer = (a: string, b: string) => {
  const [x, y] = [a, b].map((v) => v.replace(/^v/, "").split(".").map(Number)) as [number[], number[]];
  if (x.length !== 3 || x.some((n) => !Number.isInteger(n))) return false;
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i]! > (y[i] ?? 0);
};

let found: string | null = null;
const heard = new Set<() => void>();
export const update = {
  subscribe: (f: () => void) => { heard.add(f); return () => void heard.delete(f); },
  /** The newer version, if there is one. */
  snapshot: () => found,
};

async function look() {
  try {
    const r = await fetch(LATEST, { headers: { Accept: "application/vnd.github+json" }, cache: "no-store" });
    const { tag_name: tag } = (await r.json()) as { tag_name?: string };
    if (!r.ok || !tag || !isNewer(tag, version)) return;
    found = tag.replace(/^v/, "");
    for (const f of heard) f();
  } catch { /* No network. The next look is in a few hours. */ }
}

// A little after the start, so that it is never in the way of the first question, and then a few times a day.
if (desktop) { setTimeout(look, 4000); setInterval(look, 6 * 3600_000); }
