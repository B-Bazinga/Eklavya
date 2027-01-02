import { headAt, sheetOf, turned, type Sheet } from "./data";
import type { Page } from "./material";

/** What was found in a file: its text by pages, slides, sheets or chapters, and the pictures in it that may hold more. */
export type Opened = { pages: Page[]; pictures: Blob[]; long: boolean; kind: Kind; sheets: Sheet[]; figures: Found[] };
/** What sort of thing was brought. It decides how the lesson is taught. */
export type Kind = "data" | "paper" | "slides" | "code" | "photo";
/** A picture that stands in a file. The text of its page has `[Figure id]` where it stands. */
export type Found = { id: string; page: number; caption: string; file: Blob };
/** A file that cannot be opened here, and why. */
export class FileTrouble extends Error { constructor(readonly kind: "file" | "old") { super(kind); } }

const ROWS = 6000;
const CHARS = 1_500_000;
const LARGEST = 120e6;

// ---- the package: Office files, OpenDocument and EPUB are all ZIP files ----

type Zip = { names: string[]; bytes(name: string): Promise<Uint8Array<ArrayBuffer>>; text(name: string): Promise<string> };

async function unzip(file: Blob): Promise<Zip> {
  const all = new Uint8Array(await file.arrayBuffer());
  const v = new DataView(all.buffer);
  let end = all.length - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new FileTrouble("file");
  const at = new Map<string, { from: number; size: number; full: number; packed: boolean }>();
  const utf8 = new TextDecoder();
  for (let i = v.getUint16(end + 10, true), p = v.getUint32(end + 16, true); i > 0 && p + 46 <= all.length && v.getUint32(p, true) === 0x02014b50; i--) {
    const n = v.getUint16(p + 28, true);
    const head = v.getUint32(p + 42, true);
    if (v.getUint16(p + 8, true) & 1) throw new FileTrouble("old");
    if (head + 30 <= all.length) at.set(utf8.decode(all.subarray(p + 46, p + 46 + n)), {
      from: head + 30 + v.getUint16(head + 26, true) + v.getUint16(head + 28, true), size: v.getUint32(p + 20, true), full: v.getUint32(p + 24, true), packed: v.getUint16(p + 10, true) === 8,
    });
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  const bytes = async (name: string) => {
    const e = at.get(name);
    if (!e) return new Uint8Array(0);
    if (e.full > LARGEST) throw new FileTrouble("file");
    const raw = all.slice(e.from, e.from + e.size);
    return e.packed ? new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer()) : raw;
  };
  return { names: [...at.keys()], bytes, text: async (name) => utf8.decode(await bytes(name)) };
}

/** The pictures of a file, in the order in which they are met. */
class Art {
  private all: { id: string; page: number; caption: string; part: string }[] = [];
  constructor(private zip: Zip) {}
  /** Keeps a picture, and answers with the sign that stands for it in the text. */
  add(part: string, page: number, alt: string): string {
    if (!/\.(png|jpe?g|webp|gif|bmp)$/i.test(part) || !this.zip.names.includes(part) || this.all.length > 400) return "";
    const id = `p${page}_${this.all.filter((a) => a.page === page).length + 1}`;
    // Word invents descriptions of its own, which help nobody.
    this.all.push({ id, page, part, caption: /generated|^(picture|image|graphic|bild)\s*\d*$/i.test(alt) ? "" : alt.replace(/\s+/g, " ").trim().slice(0, 200) });
    return `[Figure ${id}]`;
  }
  /** Without what comes again on many pages, like a logo, and without lines and dots. */
  async take(most = 40): Promise<Found[]> {
    const often = new Map<string, number>();
    for (const a of this.all) often.set(a.part, (often.get(a.part) ?? 0) + 1);
    const out: Found[] = [];
    for (const a of this.all) {
      if (out.length >= most || often.get(a.part)! > 2) continue;
      const bytes = await this.zip.bytes(a.part);
      if (bytes.length > 5000) out.push({ id: a.id, page: a.page, caption: a.caption, file: new Blob([bytes], { type: `image/${a.part.match(/\w+$/)![0].toLowerCase().replace("jpg", "jpeg")}` }) });
    }
    return out;
  }
}
type Links = Map<string, { type: string; to: string }>;

// ---- marks ----------------------------------------------------------------

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", deg: "°", times: "×", middot: "·", bull: "•", copy: "©" };
const letters = (s: string) => s.replace(/&(#x?[\da-f]+|\w+);/gi, (all, n: string) => {
  if (n[0] !== "#") return NAMED[n] ?? all;
  const code = /^#x/i.test(n) ? parseInt(n.slice(2), 16) : Number(n.slice(1));
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
});
const attr = (tag: string, name: string) => { const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(tag); return m ? letters(m[1] ?? m[2] ?? "") : undefined; };

/** Goes through XML from front to back. Names come without their prefix. */
function walk(xml: string, on: { open?: (name: string, tag: string, empty: boolean) => void; close?: (name: string) => void; text?: (s: string) => void }) {
  for (const m of xml.matchAll(/<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<[?!][^>]*>|<\/([^>\s]+)\s*>|<([^\s/>]+)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>|([^<]+)/g)) {
    if (m[1] !== undefined) on.text?.(m[1]);
    else if (m[2]) on.close?.(m[2].replace(/^.*:/, ""));
    else if (m[3]) { const n = m[3].replace(/^.*:/, ""); on.open?.(n, m[4] ?? "", !!m[5]); if (m[5]) on.close?.(n); }
    else if (m[6]) on.text?.(letters(m[6]));
  }
}

const folder = (path: string) => path.replace(/[^/]*$/, "");
const join = (base: string, to: string) => {
  const out: string[] = [];
  for (const p of (to.startsWith("/") ? to : base + to).split("/")) { if (p === "..") out.pop(); else if (p && p !== ".") out.push(p); }
  return out.join("/");
};
/** What the names in a part of an Office file stand for. */
async function links(zip: Zip, part: string) {
  const base = folder(part);
  const out = new Map<string, { type: string; to: string }>();
  walk(await zip.text(`${base}_rels/${part.slice(base.length)}.rels`), { open: (n, tag) => { if (n === "Relationship") out.set(attr(tag, "Id") ?? "", { type: attr(tag, "Type") ?? "", to: join(base, attr(tag, "Target") ?? "") }); } });
  return out;
}

/** Rows as text. The names of the columns come again every few rows, so that each piece can be understood alone. */
function table(rows: string[][], name = ""): string {
  const full = rows.map((r) => r.map((c) => c.replace(/\s+/g, " ").trim())).filter((r) => r.some(Boolean));
  if (!full.length) return "";
  // A title above the table is not its head.
  const k = headAt(full);
  const line = (r: string[]) => r.join(" | ").replace(/( \| )+$/, "");
  const head = full[k]!;
  const body = full.slice(k + 1);
  const words = head.join(" ").split(" ").length + head.length;
  const step = Math.max(3, Math.min(25, Math.floor(220 / Math.max(8, words))));
  const out = [...(name ? [`# ${name}`] : []), ...full.slice(0, k).map(line)];
  if (!body.length) return [...out, line(head)].join("\n\n");
  if (name) out.push(`A table with ${body.length} rows. Its columns: ${head.filter(Boolean).join(", ")}`);
  for (let i = 0; i < body.length; i += step) out.push([line(head), ...body.slice(i, i + step).map(line)].join("\n"));
  return out.join("\n\n");
}

// ---- Word -----------------------------------------------------------------

async function word(zip: Zip, art: Art): Promise<Page[]> {
  const heads = new Set<string>();
  let style = "";
  walk(await zip.text("word/styles.xml"), { open: (n, tag) => { if (n === "style") style = attr(tag, "w:styleId") ?? ""; else if (n === "name" && /^(heading|title)/i.test(attr(tag, "w:val") ?? "")) heads.add(style); } });
  const pages: string[][] = [[]];
  const read = (xml: string, to: Links) => {
    let text = "";
    let on = false;
    let alt = "";
    let head = false;
    let item = false;
    const tables: { rows: string[][]; cell: string[] }[] = [];
    // What is only there for old versions of Word would come twice.
    walk(xml.replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, ""), {
      open: (n, tag) => {
        if (n === "p") { text = ""; head = item = false; }
        else if (n === "t") on = true;
        else if (n === "tab") text += " ";
        else if (n === "pStyle") { const s = attr(tag, "w:val") ?? ""; head = heads.has(s) || /^(heading|title)/i.test(s); item ||= /^list/i.test(s); }
        else if (n === "numPr") item = true;
        else if (n === "docPr") alt = attr(tag, "descr") ?? "";
        else if (n === "blip") { const l = to.get(attr(tag, "r:embed") ?? ""); const sign = l && art.add(l.to, pages.length, alt); if (sign) pages.at(-1)!.push(sign); }
        else if (n === "tbl") tables.push({ rows: [], cell: [] });
        else if (n === "tr") tables.at(-1)?.rows.push([]);
        else if (n === "tc" && tables.length) tables.at(-1)!.cell = [];
        else if ((n === "br" && attr(tag, "w:type") === "page") || n === "lastRenderedPageBreak") { if (!tables.length && pages.at(-1)!.length) pages.push([]); }
        else if (n === "br" || n === "cr") text += "\n";
      },
      text: (s) => { if (on) text += s; },
      close: (n) => {
        if (n === "t") on = false;
        else if (n === "p") {
          const s = text.trim();
          text = "";
          if (!s) return;
          if (tables.length) tables.at(-1)!.cell.push(s);
          else pages.at(-1)!.push(head ? `# ${s}` : item ? `- ${s}` : s);
        }
        else if (n === "tc") { const t = tables.at(-1); t?.rows.at(-1)?.push(t.cell.join(" ")); }
        else if (n === "tbl") {
          const t = tables.pop()!;
          const outer = tables.at(-1);
          if (outer) outer.cell.push(t.rows.map((r) => r.join(", ")).join("; "));
          else pages.at(-1)!.push(table(t.rows));
        }
      },
    });
  };
  const main = [...(await links(zip, "")).values()].find((l) => /\/officeDocument$/.test(l.type))?.to ?? "word/document.xml";
  read(await zip.text(main), await links(zip, main));
  for (const n of ["word/footnotes.xml", "word/endnotes.xml"]) read(await zip.text(n), new Map());
  return pages.map((p, i) => ({ page: i + 1, text: p.join("\n\n") }));
}

// ---- PowerPoint -----------------------------------------------------------

function slide(xml: string, picture: (id: string, alt: string) => string = () => ""): string[] {
  const out: string[] = [];
  let text = "";
  let on = false;
  let title = false;
  let skip = false;
  let rows: string[][] | null = null;
  let cell: string[] = [];
  let alt = "";
  walk(xml.replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, ""), {
    open: (n, tag) => {
      if (n === "sp") title = skip = false;
      else if (n === "cNvPr") alt = attr(tag, "descr") ?? "";
      else if (n === "blip") { const sign = picture(attr(tag, "r:embed") ?? "", alt); if (sign) out.push(sign); }
      else if (n === "ph") { const t = attr(tag, "type") ?? ""; title = /title/i.test(t); skip = /^(sldNum|dt|ftr|hdr)$/.test(t); }
      else if (n === "p") text = "";
      else if (n === "t") on = true;
      else if (n === "br") text += "\n";
      else if (n === "tbl") rows = [];
      else if (n === "tr") rows?.push([]);
      else if (n === "tc") cell = [];
    },
    text: (s) => { if (on) text += s; },
    close: (n) => {
      if (n === "t") on = false;
      else if (n === "p") { const s = text.trim(); text = ""; if (s && !skip) { if (rows) cell.push(s); else out.push(title ? `# ${s}` : s); } }
      else if (n === "tc") rows?.at(-1)?.push(cell.join(" "));
      else if (n === "tbl" && rows) { out.push(table(rows)); rows = null; }
    },
  });
  return out;
}

async function slides(zip: Zip, art: Art): Promise<Page[]> {
  const to = await links(zip, "ppt/presentation.xml");
  const order: string[] = [];
  walk(await zip.text("ppt/presentation.xml"), { open: (n, tag) => { const l = n === "sldId" ? to.get(attr(tag, "r:id") ?? "") : undefined; if (l) order.push(l.to); } });
  return Promise.all(order.map(async (part, i) => {
    const own = await links(zip, part);
    const notes = [...own.values()].find((l) => /\/notesSlide$/.test(l.type));
    const said = notes ? slide(await zip.text(notes.to)) : [];
    return { page: i + 1, text: [...slide(await zip.text(part), (id, alt) => { const l = own.get(id); return l ? art.add(l.to, i + 1, alt) : ""; }), ...(said.length ? [`Notes of the speaker: ${said.join(" ")}`] : [])].join("\n\n") };
  }));
}

// ---- Excel ----------------------------------------------------------------

const DAY = 86_400_000;
const date = (n: number, from1904: boolean) => {
  const iso = new Date(Math.round((n + (from1904 ? 1462 : 0) - 25569) * DAY)).toISOString();
  return n < 1 ? iso.slice(11, 16) : n % 1 ? iso.slice(0, 16).replace("T", " ") : iso.slice(0, 10);
};
const column = (ref: string) => [...ref.replace(/\d+$/, "")].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
const short = (n: number) => String(Number(n.toPrecision(12)));

async function sheets(zip: Zip): Promise<{ pages: Page[]; long: boolean; sheets: Sheet[] }> {
  const shared: string[] = [];
  let on = false;
  let aloud = false;
  walk(await zip.text("xl/sharedStrings.xml"), {
    // The reading aid for Japanese is not part of the text.
    open: (n) => { if (n === "si") shared.push(""); else if (n === "t") on = !aloud; else if (n === "rPh") aloud = true; },
    text: (s) => { if (on) shared[shared.length - 1] += s; },
    close: (n) => { if (n === "t") on = false; else if (n === "rPh") aloud = false; },
  });
  // Dates are numbers in Excel. Only the way they are shown tells them apart, and the same goes for percent.
  const shown = new Map<number, string>();
  const styles: string[] = [];
  let cells = false;
  walk(await zip.text("xl/styles.xml"), {
    open: (n, tag) => {
      if (n === "numFmt") shown.set(Number(attr(tag, "numFmtId")), (attr(tag, "formatCode") ?? "").replace(/"[^"]*"|\[[^\]]*\]|\\./g, ""));
      else if (n === "cellXfs") cells = true;
      else if (n === "xf" && cells) {
        const id = Number(attr(tag, "numFmtId") ?? 0);
        const code = shown.get(id) ?? "";
        styles.push((id >= 14 && id <= 22) || (id >= 45 && id <= 47) || (/[ymdhs]/i.test(code) && !/general/i.test(code)) ? "date" : id === 9 || id === 10 || code.includes("%") ? "percent" : "");
      }
    },
    close: (n) => { if (n === "cellXfs") cells = false; },
  });
  const to = await links(zip, "xl/workbook.xml");
  const all: { name: string; part: string }[] = [];
  let from1904 = false;
  walk(await zip.text("xl/workbook.xml"), { open: (n, tag) => {
    const l = n === "sheet" ? to.get(attr(tag, "r:id") ?? "") : undefined;
    if (l && /\/worksheet$/.test(l.type)) all.push({ name: attr(tag, "name") ?? "", part: l.to });
    if (n === "workbookPr") from1904 = /^(1|true)$/.test(attr(tag, "date1904") ?? "");
  } });
  const pages: Page[] = [];
  const counted: Sheet[] = [];
  let left = ROWS;
  let long = false;
  for (const { name, part } of all) {
    const rows: string[][] = [];
    let row: string[] = [];
    let type = "";
    let style = "";
    let at = 0;
    let value = "";
    let sum = "";
    let take = false;
    let formula = false;
    walk(await zip.text(part), {
      open: (n, tag) => {
        if (n === "row") row = [];
        else if (n === "c") { type = attr(tag, "t") ?? ""; style = styles[Number(attr(tag, "s") ?? 0)] ?? ""; const r = attr(tag, "r"); at = r ? column(r) : row.length; value = sum = ""; }
        else if (n === "v" || n === "t") take = true;
        else if (n === "f") formula = true;
      },
      text: (s) => { if (take) value += s; else if (formula) sum += s; },
      close: (n) => {
        if (n === "v" || n === "t") take = false;
        else if (n === "f") formula = false;
        else if (n === "c") {
          // Some programs save a formula without what comes out of it.
          if (!value && sum) { value = `=${sum}`; type = "str"; }
          const x = Number(value);
          const s = type === "s" ? shared[x] ?? "" : type === "b" ? (value === "1" ? "yes" : "no") : (type && type !== "n") || !value || !Number.isFinite(x) ? value
            : style === "date" && x >= 0 && x < 2_958_466 ? date(x, from1904) : style === "percent" ? `${short(x * 100)}%` : short(x);
          if (s && at < 500) { while (row.length < at) row.push(""); row[at] = s; }
        }
        else if (n === "row" && row.length) { if (rows.length < left) rows.push(row); else long = true; }
      },
    });
    left -= rows.length;
    const text = table(rows, name);
    if (text) { pages.push({ page: pages.length + 1, text }); counted.push(...sheetsOf(name, rows)); }
  }
  return { pages, long, sheets: counted };
}

// ---- OpenDocument, as LibreOffice and Google Docs save it ------------------

/** A table to count with, and the same turned when its columns are months. */
const sheetsOf = (name: string, rows: string[][], page?: number) => { const s = sheetOf(name, rows, page), t = s && turned(s); return [...(s ? [s] : []), ...(t ? [t] : [])]; };

async function open(zip: Zip, art: Art): Promise<{ pages: Page[]; long: boolean; sheets: Sheet[] }> {
  const pages: { name: string; text: string[] }[] = [{ name: "", text: [] }];
  const type = await zip.text("mimetype");
  const sheet = type.includes("spreadsheet");
  const shows = type.includes("presentation");
  let text = "";
  let deep = 0;
  let rows: string[][] | null = null;
  let cell: string[] = [];
  let times = 1;
  const counted: Sheet[] = [];
  let left = ROWS;
  let long = false;
  walk((await zip.text("content.xml")).replace(/<office:annotation[\s\S]*?<\/office:annotation>/g, ""), {
    open: (n, tag) => {
      if (n === "p" || n === "h") { if (!deep++) text = ""; }
      else if (n === "s") text += " ".repeat(Math.min(20, Number(attr(tag, "text:c") ?? 1)));
      else if (n === "tab") text += " ";
      else if (n === "line-break") text += "\n";
      else if (n === "image" && !sheet && !rows) { const p = pages.length - (shows ? 1 : 0), sign = art.add(attr(tag, "xlink:href") ?? "", Math.max(1, p), ""); if (sign) pages.at(-1)!.text.push(sign); }
      else if (n === "page" && shows) pages.push({ name: "", text: [] });
      else if (n === "table") { rows = []; if (sheet) pages.push({ name: attr(tag, "table:name") ?? "", text: [] }); }
      else if (n === "table-row") rows?.push([]);
      else if (n === "table-cell" || n === "covered-table-cell") { cell = []; times = Math.min(200, Number(attr(tag, "table:number-columns-repeated") ?? 1)); }
    },
    text: (s) => { if (deep) text += s; },
    close: (n) => {
      if ((n === "p" || n === "h") && !--deep) { const s = text.trim(); if (s) { if (rows) cell.push(s); else pages.at(-1)!.text.push(n === "h" ? `# ${s}` : s); } }
      else if (n === "table-cell" || n === "covered-table-cell") { const row = rows?.at(-1); for (let i = 0; row && i < times; i++) row.push(cell.join(" ")); }
      else if (n === "table-row" && rows) { if (!rows.at(-1)!.some(Boolean)) rows.pop(); else if (left-- <= 0) { rows.pop(); long = true; } }
      else if (n === "table" && rows) { const p = pages.at(-1)!; const t = table(rows, sheet ? p.name : ""); if (t) p.text.push(t); if (sheet) counted.push(...sheetsOf(p.name, rows)); rows = null; }
    },
  });
  return { pages: pages.filter((p) => p.text.length).map((p, i) => ({ page: i + 1, text: p.text.join("\n\n") })), long, sheets: counted };
}

// ---- text of every kind ----------------------------------------------------

export const fromHtml = (html: string) => letters(html
  .replace(/<!--[\s\S]*?-->|<(script|style|head|noscript|svg|nav)\b[\s\S]*?<\/\1\s*>/gi, "")
  .replace(/\s+/g, " ").replace(/<h[1-6]\b[^>]*>/gi, "\n\n# ").replace(/<li\b[^>]*>/gi, "\n- ").replace(/<\/(td|th)\s*>/gi, " | ").replace(/<br\s*\/?>|<\/tr\s*>/gi, "\n").replace(/<\/?(p|div|section|article|h[1-6]|ul|ol|table|blockquote|pre)\b[^>]*>/gi, "\n\n").replace(/<[^>]+>/g, ""))
  .replace(/[ \t]*\n[ \t]*/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

async function book(zip: Zip, art: Art): Promise<Page[]> {
  let opf = "";
  walk(await zip.text("META-INF/container.xml"), { open: (n, tag) => { if (n === "rootfile") opf ||= attr(tag, "full-path") ?? ""; } });
  const items = new Map<string, string>();
  const order: string[] = [];
  walk(await zip.text(opf), { open: (n, tag) => { if (n === "item") items.set(attr(tag, "id") ?? "", join(folder(opf), decodeURIComponent(attr(tag, "href") ?? ""))); else if (n === "itemref") order.push(attr(tag, "idref") ?? ""); } });
  return Promise.all(order.map(async (id, i) => {
    const part = items.get(id) ?? "";
    const html = (await zip.text(part)).replace(/<(?:img|image)\b([^>]*)>/gi, (_, tag: string) => { const src = attr(tag, "src") ?? attr(tag, "xlink:href"); return src ? `<p>${art.add(join(folder(part), decodeURIComponent(src)), i + 1, attr(tag, "alt") ?? "")}</p>` : ""; });
    return { page: i + 1, text: fromHtml(html) };
  }));
}

function fromRtf(rtf: string): string {
  let out = "";
  let skip = 0;
  let after = 1;
  const before: [number, number][] = [];
  const latin = new TextDecoder("windows-1252");
  for (const m of rtf.matchAll(/\\'([\da-f]{2})|\\u(-?\d+) ?\??|\\([a-z]+)(-?\d+)? ?|\\([^a-z])|([{}])|[\r\n]+|([^\\{}\r\n]+)/gi)) {
    if (m[6] === "{") before.push([skip, after]);
    else if (m[6] === "}") [skip, after] = before.pop() ?? [0, 1];
    else if (m[5] === "*" || /^(fonttbl|colortbl|stylesheet|info|pict|object|header|footer|themedata|datastore|listtable|listoverridetable|generator)[lrf]?$/.test(m[3] ?? "")) skip = 1;
    else if (skip) continue;
    else if (m[1]) out += latin.decode(new Uint8Array([parseInt(m[1], 16)]));
    else if (m[2]) out += String.fromCharCode(Number(m[2]) & 0xffff);
    else if (/^(par|sect|page)$/.test(m[3] ?? "")) out += "\n\n";
    else if (m[3] === "line" || m[3] === "row") out += "\n";
    else if (m[3] === "tab") out += " ";
    else if (m[3] === "cell") out += " | ";
    else if (m[5]) out += m[5] === "~" ? " " : /[\\{}]/.test(m[5]) ? m[5] : "";
    else if (m[7]) out += m[7];
  }
  return out.replace(/\n{3,}/g, "\n\n").trim();
}

/** Letters from bytes, in the way they were written. Null when it is no text at all. */
export function decode(bytes: Uint8Array): string | null {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  const start = bytes.subarray(0, 8000);
  if (start.includes(0)) return null;
  if (start.filter((b) => b < 9 || (b > 13 && b < 32 && b !== 27)).length > start.length * 0.02) return null;
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return new TextDecoder("windows-1252").decode(bytes); }
}

/** A table with commas, semicolons or tabs between its cells. */
export function rowsOf(text: string): string[][] {
  const first = text.slice(0, 5000).split(/\r?\n/, 1)[0] ?? "";
  const by = ["\t", ";", ","].map((c) => [c, first.split(c).length] as const).sort((a, b) => b[1] - a[1])[0]![0];
  const rows: string[][] = [[""]];
  let inside = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    const row = rows.at(-1)!;
    if (inside) { if (c !== '"') row[row.length - 1] += c; else if (text[i + 1] === '"') { row[row.length - 1] += c; i++; } else inside = false; }
    else if (c === '"' && !row.at(-1)) inside = true;
    else if (c === by) row.push("");
    else if (c === "\n") { if (rows.length > ROWS + 1) break; rows.push([""]); }
    else if (c !== "\r") row[row.length - 1] += c;
  }
  return rows;
}

/** A list of things with the same fields is a table too. */
function records(json: string): string[][] | null {
  try {
    const all = JSON.parse(json) as unknown;
    const list = Array.isArray(all) ? all : all && typeof all === "object" ? Object.values(all).find((v) => Array.isArray(v)) : null;
    if (!Array.isArray(list) || list.length < 2 || !list.every((x) => x && typeof x === "object" && !Array.isArray(x))) return null;
    const head = [...new Set(list.slice(0, 200).flatMap((x) => Object.keys(x as object)))];
    return [head, ...list.map((x) => head.map((h) => { const v = (x as Record<string, unknown>)[h]; return v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v); }))];
  } catch { return null; }
}

const notebook = (json: string) => {
  const { cells = [] } = JSON.parse(json) as { cells?: { cell_type: string; source: string | string[] }[] };
  return cells.map((c) => { const s = [c.source].flat().join(""); return c.cell_type === "code" ? `Code:\n${s}` : s; }).join("\n\n");
};

/** Opens everything that is neither a PDF nor a picture, without asking anybody: it is quick, free, and stays here. */
export async function openFile(file: Blob, name: string): Promise<Opened> {
  const start = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const is = (...b: number[]) => b.every((x, i) => start[i] === x);
  // Word, Excel and PowerPoint until 2003, and the new ones with a password.
  if (is(0xd0, 0xcf, 0x11, 0xe0)) throw new FileTrouble("old");
  let pages: Page[];
  let long = false;
  let pictures: Blob[] = [];
  let kind: Kind = "paper";
  let counted: Sheet[] = [];
  let figures: Found[] = [];
  if (is(0x50, 0x4b)) {
    const zip = await unzip(file);
    const art = new Art(zip);
    const has = (n: string) => zip.names.includes(n);
    // What it is stands inside. The name of a file can be wrong.
    if (has("xl/workbook.xml")) { ({ pages, long, sheets: counted } = await sheets(zip)); kind = "data"; }
    else if (has("ppt/presentation.xml")) { pages = await slides(zip, art); kind = "slides"; }
    else if (zip.names.some((n) => n.startsWith("word/"))) pages = await word(zip, art);
    else if (has("META-INF/container.xml")) pages = await book(zip, art);
    else if (has("content.xml")) { ({ pages, long, sheets: counted } = await open(zip, art)); const type = await zip.text("mimetype"); kind = type.includes("spreadsheet") ? "data" : type.includes("presentation") ? "slides" : "paper"; }
    else throw new FileTrouble("file");
    // A paper or a slide that was scanned, and then put into Word: what it says stands in its pictures.
    if (pages.reduce((a, p) => a + p.text.replace(/\[Figure \w+\]/g, "").trim().length, 0) < 200 * Math.max(1, pages.length)) {
      const found = zip.names.filter((n) => /(^|\/)(media|Pictures|images)\/[^/]+\.(png|jpe?g|webp|bmp|gif)$/i.test(n)).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
      pictures = (await Promise.all(found.slice(0, 60).map(async (n) => new Blob([await zip.bytes(n)], { type: `image/${/png$/i.test(n) ? "png" : "jpeg"}` })))).filter((b) => b.size > 15_000).slice(0, 20);
    }
    if (!pictures.length) figures = await art.take();
    // What is not kept leaves no sign behind, and what stands below a picture is its caption.
    const kept = new Map(figures.map((f) => [f.id, f]));
    for (const p of pages) p.text = p.text.replace(/\[Figure (\w+)\]\s*((?:#\s*)?(?:fig(?:ure)?|abb|diagram|picture|photo|चित्र|आकृति)\.?\s*\d[^\n]*)?/gi, (_, id: string, caption?: string) => {
      const f = kept.get(id);
      if (f && caption) f.caption = caption.replace(/^#\s*/, "").slice(0, 200);
      return f ? `[Figure ${id}${f.caption ? `: ${f.caption}` : ""}]\n\n` : caption ?? "";
    }).trim();
  } else {
    let text = decode(new Uint8Array(await file.arrayBuffer()));
    if (text === null) throw new FileTrouble("file");
    text = text.replace(/^\ufeff/, "");
    if (/\.(csv|tsv|tab)$/i.test(name)) { const rows = rowsOf(text); long = rows.length > ROWS; counted = sheetsOf(name.replace(/\.\w+$/, ""), rows.slice(0, ROWS)); kind = "data"; text = table(rows.slice(0, ROWS), name); }
    else if (text.startsWith("{\\rtf")) text = fromRtf(text);
    else if (/\.ipynb$/i.test(name)) { text = notebook(text); kind = "code"; }
    else if (/\.json$/i.test(name) && records(text)) { const rows = records(text)!; counted = sheetsOf(name.replace(/\.\w+$/, ""), rows.slice(0, ROWS)); long = rows.length > ROWS; kind = "data"; text = table(rows.slice(0, ROWS), name); }
    else if (/\.(py|jsx?|tsx?|mjs|java|kt|c|h|cc|cpp|hpp|cs|go|rs|rb|php|swift|sql|r|m|sh|ps1|lua|dart|scala|css)$/i.test(name)) kind = "code";
    else if (/\.(html?|xhtml|svg|mht)$/i.test(name) || /^\s*<(!doctype html|html)\b/i.test(text)) text = /\.svg$/i.test(name) ? fromHtml(text.replace(/<\/?svg\b[^>]*>/gi, "")) : fromHtml(text);
    pages = [{ page: 1, text }];
  }
  let room = CHARS;
  const kept: Page[] = [];
  for (const p of pages) {
    if (!p.text.trim()) continue;
    if (room <= 0) { long = true; break; }
    if (p.text.length > room) long = true;
    kept.push({ ...p, text: p.text.slice(0, room) });
    room -= p.text.length;
  }
  return { pages: kept, pictures, long, kind: kind === "data" && !counted.length ? "paper" : kind, sheets: counted, figures };
}
