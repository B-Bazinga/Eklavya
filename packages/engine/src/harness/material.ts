import { SarvamError, kindOf, post, type Route } from "../sarvam/route";
import type { Piece } from "./index-search";

export type Page = { page: number; text: string };
export type Material = { id: string; name: string; pages: number; pieces: Piece[]; added: number };

const plain = (html: string) => html
  .replace(/<\/(td|th)>/gi, " | ").replace(/<\/(tr|p|div|li|h\d)>|<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")
  .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();

/** Reads a PDF or a photo with Document AI, page by page. */
export async function readDocument(route: Route, file: Blob, name: string, language: string, signal: AbortSignal, onProgress: (done: number, all: number) => void): Promise<Page[]> {
  // Document AI does not answer pages of other sites, so there may be another way to it.
  const base = `${route.files ?? route.http}/doc-ai/v1/job`;
  const headers: Record<string, string> = route.key ? { "api-subscription-key": route.key } : {};
  const call = async (path: string, init: RequestInit = {}) => {
    const res = await (route.fetch ?? fetch)(base + path, { ...init, headers, signal }).catch((e) => {
      if (signal.aborted) throw e;
      throw new SarvamError("network", "Document AI cannot be reached");
    });
    if (!res.ok) throw new SarvamError(kindOf(res.status), (await res.text()).slice(0, 300), res.status);
    return res.json();
  };
  const form = new FormData();
  form.append("file", file, name);
  form.append("language", language);
  form.append("output_format", "md");
  const { job_id } = await call("/parse", { method: "POST", body: form }) as { job_id: string };
  const id = encodeURIComponent(job_id);
  for (let wait = 700; ; wait = Math.min(4000, wait * 1.3)) {
    await new Promise((r) => setTimeout(r, wait));
    signal.throwIfAborted();
    const s = await call(`/${id}/status`) as { status: string; usage?: { pages_total?: number; pages_processed?: number }; error?: { message?: string } };
    onProgress(s.usage?.pages_processed ?? 0, s.usage?.pages_total ?? 0);
    if (s.status === "completed" || s.status === "partially_completed") break;
    if (s.status === "failed" || s.status === "rejected") throw new SarvamError("refused", s.error?.message ?? "The document could not be read");
  }
  const pages: Page[] = [];
  let cursor = "";
  do {
    const r = await call(`/${id}/results${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`) as {
      next_cursor?: string | null; documents?: { pages?: { page_num?: number; blocks?: { text?: string; layout_tag?: string; reading_order?: number }[] }[] }[];
    };
    for (const p of r.documents?.[0]?.pages ?? []) {
      const blocks = [...(p.blocks ?? [])].sort((a, b) => (a.reading_order ?? 0) - (b.reading_order ?? 0));
      const text = blocks.filter((b) => b.text && !/^(header|footer|page-number)$/.test(b.layout_tag ?? ""))
        .map((b) => (/title|heading/.test(b.layout_tag ?? "") ? `# ${plain(b.text!)}` : plain(b.text!))).join("\n\n");
      if (text) pages.push({ page: p.page_num ?? pages.length + 1, text });
    }
    cursor = r.next_cursor ?? "";
  } while (cursor);
  if (!pages.length) throw new SarvamError("refused", "No text was found in the document");
  return pages;
}

/** Cuts pages into pieces of about 300 words, at headings and paragraphs, never across pages. */
export function cut(pages: Page[], source: string, size = 300): Piece[] {
  const pieces: Piece[] = [];
  const count = (s: string) => s.split(/\s+/).length;
  for (const { page, text } of pages) {
    let now = "";
    const flush = () => {
      if (now.trim()) pieces.push({ id: `${source}#${pieces.length}`, text: now.trim(), source, page });
      now = "";
    };
    // A paragraph longer than a piece is cut at sentence ends.
    const blocks = text.split(/\n\s*\n/).flatMap((b) => (count(b) > size ? b.match(/[^.!?।]+[.!?।]*\s*/g) ?? [b] : [`${b}\n\n`]));
    for (const b of blocks) {
      if (now && (count(now) + count(b) > size || (/^#/.test(b) && count(now) > 60))) flush();
      now += b;
    }
    flush();
  }
  return pieces;
}

export async function embed(route: Route, texts: string[], signal?: AbortSignal): Promise<number[][]> {
  const out: number[][] = [];
  const starts = Array.from({ length: Math.ceil(texts.length / 32) }, (_, i) => i * 32);
  // Four at a time: a book has dozens of these parts.
  const work = async () => {
    const i = starts.shift();
    if (i === undefined) return;
    const res = await post(route, "/v2/embeddings", { model: "embeddinggemma-2", input: texts.slice(i, i + 32) }, signal);
    const { data } = await res.json() as { data: { index: number; embedding: number[] }[] };
    for (const d of data) out[i + d.index] = d.embedding.map((v) => Math.round(v * 1e5) / 1e5);
    await work();
  };
  await Promise.all([work(), work(), work(), work()]);
  return out;
}
export const asDocument = (text: string) => `title: none | text: ${text}`;
export const asQuery = (text: string) => `task: search result | query: ${text}`;
