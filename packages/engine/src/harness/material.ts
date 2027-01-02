import type { PDFDocument as Pdf } from "pdf-lib";
import { SarvamError, kindOf, post, type Route } from "../sarvam/route";
import { PAGE } from "../sarvam/meter";
import { sheetOf, type Sheet } from "./data";
import type { Piece } from "./index-search";
import type { Kind } from "./office";
import { safe } from "./web";

export type Page = { page: number; text: string; figures?: Spot[]; sheets?: Sheet[] };
/** Where a figure stands on its page: left, top, right and bottom, as parts of the page. */
export type Spot = { id: string; page: number; caption: string; shows: string; box: [number, number, number, number] };
/** A picture of the document. Its image is stored on its own. */
export type Figure = { id: string; page: number; caption: string; shows: string; w: number; h: number };
export type Material = { id: string; name: string; pages: number; pieces: Piece[]; added: number; kind?: Kind; figures?: Figure[]; sheets?: Sheet[] };

const plain = (html: string) => html
  .replace(/<\/(td|th)>/gi, " | ").replace(/<\/(tr|p|div|li|h\d)>|<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")
  .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();

/** Document AI reads this many pages at once. */
const AT_ONCE = 20;
export type Part = { file: Blob; from: number; pages: number };

/** Cuts a PDF into parts that Document AI takes: few enough pages, and few enough bytes for the way there. */
export async function partsOf(file: Blob, most: { pages: number; bytes: number; countable?: boolean }): Promise<{ parts: Part[]; pages: number }> {
  const { PDFDocument } = await import("pdf-lib");
  let pdf: Pdf;
  try {
    pdf = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false });
  } catch {
    // Locked or unusual. Sarvam may still be able to read it as it is.
    return { parts: [{ file, from: 1, pages: 0 }], pages: 0 };
  }
  const pages = pdf.getPageCount();
  const all = Math.min(pages, most.pages);
  if (!most.countable && pages <= AT_ONCE && all === pages && file.size <= most.bytes) return { parts: [{ file, from: 1, pages }], pages };
  const parts: Part[] = [];
  const cutOut = async (from: number, n: number): Promise<void> => {
    const part = await PDFDocument.create();
    for (const p of await part.copyPages(pdf, Array.from({ length: n }, (_, i) => from + i))) part.addPage(p);
    // Without object streams, so that the pages can be counted.
    const blob = new Blob([await part.save({ useObjectStreams: false }) as Uint8Array<ArrayBuffer>], { type: "application/pdf" });
    if (blob.size > most.bytes && n > 1) {
      const half = Math.ceil(n / 2);
      await cutOut(from, half);
      return cutOut(from + half, n - half);
    }
    parts.push({ file: blob, from: from + 1, pages: n });
  };
  for (let i = 0; i < all; i += AT_ONCE) await cutOut(i, Math.min(AT_ONCE, all - i));
  return { parts, pages };
}

/** Reads all parts of a document, three at a time, and puts its pages in order. */
export async function readParts(route: Route, parts: Part[], name: string, language: string, signal: AbortSignal, onProgress: (done: number, all: number) => void): Promise<Page[]> {
  const pages: Page[][] = [];
  const done = parts.map(() => 0);
  const known = parts.map((p) => p.pages);
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  let next = 0;
  let trouble: unknown = null;
  await Promise.all(Array.from({ length: Math.min(3, parts.length) }, async () => {
    for (let i = next++; i < parts.length; i = next++) {
      const { file, from } = parts[i]!;
      try {
        const read = await readDocument(route, file, name, language, signal, (d, all) => { done[i] = d; known[i] ||= all; onProgress(sum(done), sum(known)); }, from);
        pages[i] = read;
      } catch (e) {
        // One part that cannot be read must not cost the student the others.
        if (signal.aborted || (e instanceof SarvamError && (e.kind === "key" || e.kind === "credit"))) throw e;
        trouble ??= e;
      }
    }
  }));
  const all = pages.flat().filter(Boolean);
  if (!all.length) throw trouble ?? new SarvamError("refused", "No text was found in the document");
  return all;
}

/** What a document holds, for planning a lesson: all of it when it is short, else the beginning of every part of it. */
export function outline(pieces: Piece[], most: number): string {
  const line = (p: Piece, n: number) => `${p.page ? `(page ${p.page}) ` : ""}${safe(p.text).replace(/\s+/g, " ").slice(0, n)}`;
  const size = pieces.reduce((a, p) => a + p.text.length + 12, 0);
  if (size <= most) return pieces.map((p) => line(p, Infinity)).join("\n");
  // Not every part of a long book has room, so they are taken at equal distances.
  const n = Math.max(1, Math.min(pieces.length, Math.floor(most / 90)));
  const each = Math.max(60, Math.floor(most / n) - 14);
  return Array.from({ length: n }, (_, i) => line(pieces[Math.floor((i * pieces.length) / n)]!, each)).join("\n");
}

type Block = { text?: string; layout_tag?: string; reading_order?: number; bbox_norm?: number[] };
const CAPTION = /caption/;
/** The text of a page in its order, where its figures stand on it, and its tables to count with. */
export function pageOf(blocks: Block[], page: number): { text: string; figures: Spot[]; sheets: Sheet[] } {
  const figures: Spot[] = [], sheets: Sheet[] = [];
  const tag = (b?: Block) => b?.layout_tag ?? "";
  const used = new Set<Block>();
  /** The caption below it, or above it. */
  const captionOf = (i: number, what: RegExp) => {
    const near = [blocks[i + 1], blocks[i - 1]].find((b) => b?.text && !used.has(b) && (CAPTION.test(tag(b)) || what.test(b.text)) && plain(b.text).length < 400);
    if (near) used.add(near);
    return near ? plain(near.text!).replace(/\s+/g, " ") : "";
  };
  const rowsOf = (text: string) => (/<t[rdh]\b/i.test(text) ? [...text.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((r) => [...r[1]!.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => plain(c[1]!)))
    : text.split("\n").filter((l) => /^\s*\|/.test(l) && !/^[\s|:-]+$/.test(l)).map((l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim())));
  const parts = blocks.map((b, i): [Block, string] => {
    const text = b.text ?? "";
    if (/^(header|footer|page-number)$/.test(tag(b))) return [b, ""];
    if (/^(image|figure|picture|chart|diagram)$/.test(tag(b))) {
      const caption = captionOf(i, /^\s*(fig(ure)?|abb|chart|diagram|image|चित्र|आकृति)\b\.?\s*\d/i), shows = plain(text).replace(/\s+/g, " ").slice(0, 700);
      const rows = tag(b) === "chart" ? rowsOf(text) : [];
      const sheet = rows.length ? sheetOf(caption || `Chart on page ${page}`, rows, page) : null;
      if (sheet) sheets.push(sheet);
      const [x1, y1, x2, y2] = b.bbox_norm ?? [];
      const large = x1 !== undefined && y1 !== undefined && x2 !== undefined && y2 !== undefined && (x2 - x1) * (y2 - y1) > (caption ? 0.018 : 0.045) && x2 - x1 > 0.1 && y2 - y1 > 0.05;
      // A sign of the publisher teaches nothing. A small picture that nobody wrote a line below is mostly one.
      if (!large || (!caption && /\b(logo|qr code|barcode|watermark|signature|icon|decorative)\b/i.test(shows.slice(0, 120)))) return [b, caption || shows];
      const id = `p${page}_${figures.length + 1}`;
      figures.push({ id, page, caption, shows, box: [x1, y1, x2, y2] });
      return [b, `[Figure ${id}${caption ? `: ${caption.replace(/[[\]]/g, "")}` : ""}]\n${rows.length ? "Its numbers" : "It shows"}: ${shows}`];
    }
    if (tag(b) === "table") {
      const caption = captionOf(i, /^\s*(table|tab|तालिका|सारणी)\b\.?\s*\d/i);
      const sheet = sheetOf(caption || `Table on page ${page}`, rowsOf(text), page);
      if (sheet) sheets.push(sheet);
      return [b, `${caption ? `${caption}\n` : ""}${plain(text)}`];
    }
    return [b, text && (/title|heading|headline/.test(tag(b)) ? `# ${plain(text)}` : plain(text))];
  });
  return { text: parts.filter(([b, t]) => t && !used.has(b)).map(([, t]) => t).join("\n\n"), figures, sheets };
}

/** Longest time a document may take. */
const PATIENCE = 8 * 60_000;

/** Reads a PDF of at most 20 pages or a photo with Document AI, page by page. */
export async function readDocument(route: Route, file: Blob, name: string, language: string, signal: AbortSignal, onProgress: (done: number, all: number) => void, /** The number of its first page. */ from = 1): Promise<Page[]> {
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
  // Text that is in the file as text is taken from there, whatever its language. Only the rest is read by eye.
  if (/\.pdf$/i.test(name)) form.append("digital_text", "true");
  const { job_id } = await call("/parse", { method: "POST", body: form }) as { job_id: string };
  const id = encodeURIComponent(job_id);
  const began = Date.now();
  let missed = 0;
  let read = 0;
  for (let wait = 1000; ; wait = Math.min(5000, wait * 1.35)) {
    await new Promise((r) => setTimeout(r, wait));
    signal.throwIfAborted();
    if (Date.now() - began > PATIENCE) throw new SarvamError("busy", "Reading the document took too long");
    let s: { status: string; usage?: { pages_total?: number; pages_processed?: number }; error?: { message?: string } };
    try {
      s = await call(`/${id}/status`);
      missed = 0;
    } catch (e) {
      // The work goes on at Sarvam, also when one question about it got lost.
      if (!(e instanceof SarvamError) || (e.kind !== "busy" && e.kind !== "network") || ++missed > 3) throw e;
      continue;
    }
    read = s.usage?.pages_processed ?? read;
    onProgress(s.usage?.pages_processed ?? 0, s.usage?.pages_total ?? 0);
    if (s.status === "completed" || s.status === "partially_completed") break;
    if (s.status === "failed" || s.status === "rejected") throw new SarvamError("refused", s.error?.message ?? "The document could not be read");
  }
  route.meter?.({ kind: "read", what: "/doc-ai", rupees: Math.max(1, read) * PAGE, ms: Date.now() - began });
  const pages: Page[] = [];
  let cursor = "";
  do {
    const r = await call(`/${id}/results${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`) as {
      next_cursor?: string | null; documents?: { pages?: { page_num?: number; blocks?: Block[] }[] }[];
    };
    for (const p of r.documents?.[0]?.pages ?? []) {
      const blocks = [...(p.blocks ?? [])].sort((a, b) => (a.reading_order ?? 0) - (b.reading_order ?? 0));
      const page = (p.page_num ?? pages.length + 1) + from - 1;
      const { text, figures, sheets } = pageOf(blocks, page);
      if (text) pages.push({ page, text, ...(figures.length && { figures }), ...(sheets.length && { sheets }) });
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
