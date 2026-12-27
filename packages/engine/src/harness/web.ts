import type { Language } from "../sarvam/languages";

export type Source = { title: string; url: string; text: string; page?: number };

const EXA = "https://mcp.exa.ai/mcp";

/** Reads the text that Exa answers with: blocks that begin with "Title:" and "URL:". */
export function readExa(text: string): Source[] {
  return text.split(/(?=^Title: )/m).flatMap((block) => {
    const title = /^Title: (.+)$/m.exec(block)?.[1]?.trim();
    const url = /^URL: (https?:\/\/\S+)$/m.exec(block)?.[1];
    if (!title || !url) return [];
    const body = block.replace(/^(Title|URL|Published|Published Date|Author|Highlights|Text|Score|ID):[ \t]*/gm, "").replace(title, "").replace(url, "");
    return [{ title, url, text: body.replace(/\s+/g, " ").trim().slice(0, 1200) }];
  });
}

async function exa(query: string, key: string | undefined, signal: AbortSignal): Promise<Source[]> {
  const res = await fetch(EXA, {
    method: "POST", signal,
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(key && { "x-api-key": key }) },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "web_search_exa", arguments: { query, objective: "Facts for teaching a student", numResults: 4 } } }),
  });
  const raw = await res.text();
  const data = raw.split(/\r?\n/).find((l) => l.startsWith("data:"))?.slice(5) ?? raw;
  const { result } = JSON.parse(data) as { result?: { isError?: boolean; content?: { text?: string }[] } };
  return !result || result.isError ? [] : readExa(result.content?.map((c) => c.text ?? "").join("\n") ?? "");
}

async function wikipedia(query: string, wiki: string, signal: AbortSignal): Promise<Source[]> {
  const q = new URLSearchParams({
    action: "query", generator: "search", gsrsearch: query, gsrlimit: "3", prop: "extracts|info", exintro: "1", explaintext: "1", exchars: "1000", exlimit: "3",
    inprop: "url", format: "json", origin: "*",
  });
  const res = await fetch(`https://${wiki}.wikipedia.org/w/api.php?${q}`, { signal });
  const { query: found } = await res.json() as { query?: { pages: Record<string, { title: string; index: number; extract?: string; fullurl: string }> } };
  return Object.values(found?.pages ?? {}).sort((a, b) => a.index - b.index).filter((p) => p.extract).map((p) => ({ title: `${p.title} (Wikipedia)`, url: p.fullurl, text: p.extract! }));
}

/** Searches the web. Exa first; when it has no answer, Wikipedia in English and in the student's language. */
export async function searchWeb(query: string, language: Language, signal: AbortSignal, exaKey?: string): Promise<Source[]> {
  const found = await exa(query, exaKey, AbortSignal.any([signal, AbortSignal.timeout(4000)])).catch(() => []);
  if (found.length) return found.slice(0, 4);
  const own = language === "od-IN" ? "or" : language.slice(0, 2);
  const wikis = own === "en" ? ["en"] : ["en", own];
  const all = await Promise.all(wikis.map((w) => wikipedia(query, w, signal).catch(() => [])));
  return all.flat().slice(0, 5);
}

/** A text may not end the quotation it stands in. */
export const safe = (s: string) => s.replace(/<\s*\/?\s*quoted\s*>/gi, " ");
export const quote = (sources: Source[]) =>
  sources.map((s, i) => `[${i + 1}] ${safe(s.title)}${s.page ? `, page ${s.page}` : ""}\n${safe(s.text)}`).join("\n\n");
