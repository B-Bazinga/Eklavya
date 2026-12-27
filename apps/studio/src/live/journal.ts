import { desktop } from "./desktop";

/**
 * What happens in the app, line by line, for finding faults. The Windows app
 * keeps it in a file on this computer; in a browser it lives until the page is
 * closed. It is never sent anywhere.
 */
const lines: string[] = [];
let waiting: string[] = [];
let later: ReturnType<typeof setTimeout> | undefined;

export function journal(what: string, data: Record<string, unknown> = {}) {
  const line = JSON.stringify({ at: new Date().toISOString(), what, ...data }, (_, v: unknown) => (typeof v === "string" && v.length > 4000 ? `${v.slice(0, 4000)}…` : v));
  lines.push(line);
  if (lines.length > 3000) lines.splice(0, 1000);
  if (!desktop) return;
  waiting.push(line);
  later ??= setTimeout(() => { later = undefined; const all = waiting; waiting = []; void desktop!.journal(all).catch(() => {}); }, 400);
}
export const journalText = () => lines.join("\n");
export function forgetJournal() {
  lines.length = 0;
  waiting = [];
  void desktop?.forgetJournal().catch(() => {});
}

addEventListener("error", (e) => journal("fault", { message: e.message, where: `${e.filename}:${e.lineno}` }));
addEventListener("unhandledrejection", (e) => journal("fault", { message: String((e.reason as Error | undefined)?.stack ?? e.reason) }));
