import { version } from "../../package.json";
import { desktop } from "./desktop";
import { isNewer, points } from "./version";

const LATEST = "https://api.github.com/repos/B-Bazinga/Eklavya/releases/latest";
export const INSTALLER = "https://github.com/B-Bazinga/Eklavya/releases/latest/download/Eklavya-Setup.exe";

export type Newer = { version: string; news: string[] };
const LATER = "update-later";
let found: Newer | null = null;
let later = desktop ? localStorage.getItem(LATER) : null;
const heard = new Set<() => void>();
const tell = () => { for (const f of heard) f(); };
export const update = {
  subscribe: (f: () => void) => { heard.add(f); return () => void heard.delete(f); },
  /** The newer version, if there is one. */
  snapshot: () => found,
  /** The same, until the person has put the message about this version away. */
  message: () => (found && found.version !== later ? found : null),
  putAway() { if (found) { later = found.version; localStorage.setItem(LATER, later); tell(); } },
};

const HOURS = 6 * 3600_000, SOON = 10 * 60_000;
let next: ReturnType<typeof setTimeout> | undefined;
let due = 0;
function plan(wait: number) { clearTimeout(next); due = Date.now() + wait; next = setTimeout(look, wait); }

async function look() {
  plan(SOON); // Without an answer it asks again soon. Otherwise one bad moment would hide an update for hours.
  try {
    const r = await fetch(LATEST, { headers: { Accept: "application/vnd.github+json" }, cache: "no-store", signal: AbortSignal.timeout(20_000) });
    const { tag_name: tag, body } = (await r.json()) as { tag_name?: string; body?: string | null };
    if (!r.ok || !tag) return;
    plan(HOURS);
    const newer = tag.replace(/^v/, "");
    if (!isNewer(newer, version) || newer === found?.version) return;
    found = { version: newer, news: points(body ?? "") };
    tell();
  } catch { /* No network. */ }
}

// A little after the start, so that it is never in the way of the first question, and then a few times a day.
if (desktop) {
  plan(4000);
  // A computer that slept has missed its time, and one that was offline may be online again.
  const back = () => { if (Date.now() >= due) void look(); };
  addEventListener("focus", back);
  addEventListener("online", () => { if (!found) plan(3000); });
}
