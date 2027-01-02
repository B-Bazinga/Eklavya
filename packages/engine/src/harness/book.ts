import type { Mark } from "../chalk/types";
import { calculate, digest, inWords, mainNumber, told, views, type Form, type Sheet } from "./data";
import { outline, type Figure, type Material } from "./material";
import type { Kind } from "./office";

/** What the student brought, as the board needs it: its own pictures, its own words, and its numbers, counted. */
const wordsOf = (t: string) => new Set(t.toLowerCase().match(/[\p{L}\p{M}]{4,}/gu) ?? []);
/** "Page 3, atoms.pdf", and "Slide 3" for slides. */
export const cited = (page: number | undefined, source: string) => (page ? `${/\.(pptx?|odp)$/i.test(source) ? "Slide" : "Page"} ${page}, ${source}` : source);

/** The section in which a figure is explained: the one that was planned with it, or else the one that talks about the same things. */
export function placeOf(f: { id: string; caption: string; shows: string }, sections: { title: string; goal: string; draw: string; look?: string }[]): string | undefined {
  const planned = sections.find((s) => new RegExp(`\\b${f.id}\\b`).test(s.draw));
  if (planned) return planned.title;
  const own = wordsOf(`${f.caption} ${f.shows}`);
  // Words that stand in every section decide nothing.
  const all = sections.map((s) => wordsOf(`${s.title} ${s.goal} ${s.draw} ${s.look ?? ""}`));
  const fits = all.map((w) => [...w].reduce((n, x) => n + (own.has(x) ? 1 / all.filter((o) => o.has(x)).length : 0), 0));
  return sections[fits.indexOf(Math.max(...fits))]?.title;
}

export class Book {
  readonly figures: (Figure & { of: string })[];
  readonly sheets: Sheet[];
  constructor(readonly all: Material[]) {
    this.figures = all.flatMap((m) => (m.figures ?? []).map((f) => ({ ...f, of: m.id })));
    this.sheets = all.flatMap((m) => m.sheets ?? []);
  }

  /** What it mainly is: the first thing that was brought. */
  get kind(): Kind | null { return this.all[0] ? kindOfMaterial(this.all[0]) : null; }

  /** A figure by its name, by its number as it is printed, or by its page. */
  figure(name: string) {
    const n = name.trim().replace(/^[[("']+|[\])"']+$/g, "").replace(/^figure\s+(?=p\d)/i, "");
    return this.figures.find((f) => f.id.toLowerCase() === n.toLowerCase())
      ?? this.figures.find((f) => { const k = /(\d+(?:\.\d+)?)/.exec(n)?.[1]; return !!k && /fig|diagram|picture|चित्र|आकृति/i.test(n) && new RegExp(`^\\D{0,12}${k.replace(".", "\\.")}(?![\\d.]*\\d)`).test(f.caption); })
      ?? null;
  }

  /** How many parts a lesson about all of it can have without making things up. */
  get sections(): number {
    const words = this.all.reduce((n, m) => n + m.pieces.reduce((k, p) => k + p.text.split(/\s+/).length, 0), 0);
    return words < 120 ? 2 : words < 350 ? 3 : words < 800 ? 5 : Infinity;
  }

  /**
   * What the document says beside the passages that were found: all of it when it
   * is short, or else how each of its chapters begins. A teacher who knows only
   * the names of the other chapters makes their numbers up.
   */
  rest(have: string, most = 14_000): string {
    const known = flat(have).text, parts: string[] = [];
    for (const m of this.all) for (const p of m.pieces) {
      const where = p.page ? `(page ${p.page}) ` : "";
      // Each heading begins a part of its own.
      for (const t of p.text.split(/\n(?=#{1,4}\s)/)) { const text = tidy(t.replace(/^#{1,4}\s+(.*)$/gm, "$1.")); if (text && !known.includes(flat(text).text.slice(0, 160))) parts.push(`${where}${text}`); }
    }
    if (parts.reduce((n, p) => n + p.length + 1, 0) <= most) return parts.join("\n");
    const room = parts.length * 130 > most ? parts.filter((_, i) => i % Math.ceil((parts.length * 130) / most) === 0) : parts;
    const each = Math.floor(most / room.length) - 1;
    return room.map((p) => (p.length > each ? `${p.slice(0, each - 2).replace(/\s\S*$/, "")} …` : p)).join("\n");
  }

  /** The sentence that says something about each of these names, for those that the passages found do not mention. */
  sentences(names: string[], have: string, most = 14): string {
    const out: string[] = [], known = flat(have).text;
    for (const name of names) {
      const n = flat(name).text;
      if (n.length < 3 || known.includes(n) || out.length >= most) continue;
      search: for (const m of this.all) for (const p of m.pieces) for (const s of p.text.replace(/\[Figure [^\]]*\]/g, " ").split(/(?<=[.!?।])\s+|\n+/)) {
        if (/^#/.test(s) || s.length < n.length + 15 || !flat(s).text.includes(n)) continue;
        out.push(`${p.page ? `(page ${p.page}) ` : ""}${tidy(s).slice(0, 260)}`);
        break search;
      }
    }
    return out.join("\n");
  }

  /** Figures that are named in some passages. */
  named(text: string) { return [...new Set([...text.matchAll(/\[Figure (p\d+_\d+)/g)].map((m) => m[1]!))].flatMap((id) => this.figure(id) ?? []); }

  /** The words as they really stand in the document. Null when nothing like them does. */
  quote(wanted: string): { text: string; page?: number; source: string } | null {
    const ask = flat(wanted.replace(/^["“”'…\s]+|["“”'…\s]+$/g, "")).text;
    if (ask.length < 8) return null;
    for (const m of this.all) for (const p of m.pieces) {
      const own = p.text.replace(/\[Figure [^\]]*\]/g, " ");
      const { text, at } = flat(own);
      const i = text.indexOf(ask);
      if (i < 0) continue;
      let [from, to] = [at[i]!, at[i + ask.length - 1]! + 1];
      // The stop at its end belongs to it.
      if (/[.!?।]/.test(own[to] ?? "")) to++;
      return { text: tidy(own.slice(from, to)), source: m.name, ...(p.page && { page: p.page }) };
    }
    // Nearly right: then the sentence that was meant, as it is printed.
    const words = new Set(ask.split(" "));
    if (words.size < 4) return null;
    let best: { text: string; page?: number; source: string; score: number } | null = null;
    for (const m of this.all) for (const p of m.pieces) for (const s of p.text.replace(/\[Figure [^\]]*\]/g, " ").replace(/([^\n|])\n(?=[^\n#|-])/g, "$1 ").match(/[^.!?।\n]+(?:\.(?=\d)[^.!?।\n]+)*[.!?।]?/g) ?? []) {
      const own = new Set(flat(s).text.split(" "));
      const same = [...words].filter((w) => own.has(w)).length;
      const score = same / Math.max(words.size, own.size * 0.6);
      if (score > 0.72 && score > (best?.score ?? 0)) best = { text: tidy(s), source: m.name, ...(p.page && { page: p.page }), score };
    }
    return best && best.text.split(" ").length <= 60 ? { text: best.text, source: best.source, ...(best.page && { page: best.page }) } : null;
  }

  /** A chart, a table or a number from the student's own table. A text says why there is none. */
  draw(form: Form, title: string, query: string): Drawable | string {
    // The first rows of a table say nothing. Whoever does not ask for them gets the highest.
    if (form === "table" && !/\b(sort|top|bottom|where)\b/i.test(query) && !/\b(first|sample|example|rows? of|begin)/i.test(title)) {
      const main = mainNumber(this.sheets, query);
      if (main) query = `${query} sort ${main} down top 5`;
    }
    const a = calculate(this.sheets, form, query);
    if (typeof a === "string") return a;
    if (a.type === "groups" && /\bcount\b/i.test(query) && a.series.every((s) => s.values.length > 1 && new Set(s.values).size === 1)) {
      const main = mainNumber(this.sheets, "");
      return `Every group has the same number of rows, so that shows nothing.${main ? ` For how much, write: sum ${main} by ...` : ""}`;
    }
    if (a.type === "number") return { kind: "fact", value: inWords({ ...a, note: "" }).slice(a.what.length + 2), means: title || a.what };
    if (a.type === "rows") return a.rows.length ? { kind: "table", head: a.head, rows: a.rows } : "No row fits";
    const text = title || a.what.replace(/^./, (c) => c.toUpperCase());
    if (a.type === "dots") return { kind: "chart", text, form: "dots", unit: a.units[1], axes: a.axes, data: a.points.slice(0, 250).map((p) => ({ label: p.label, value: p.y, x: p.x })), ...(a.units[0] && { unitX: a.units[0] }), fits: a.r };
    const [first, ...more] = a.series;
    // A place without a number cannot be drawn in a single row of bars.
    const use = a.labels.map((_, i) => i).filter((i) => a.series.some((s) => s.values[i] !== null));
    if (use.length < 2) return `That is only one group: ${inWords(a)}`;
    return {
      kind: "chart", text, form: a.form, unit: a.unit, data: use.map((i) => ({ label: a.labels[i]!, value: first!.values[i] ?? (more.length ? null : 0) })) as { label: string; value: number }[],
      ...(more.length && { name: first!.name, more: more.map((s) => ({ name: s.name, values: use.map((i) => s.values[i]!) })) }), ...(a.note && { note: a.note }),
    };
  }

  /** The answer to a question to the tables, in words. */
  count(query: string): string {
    const form: Form = /\bwith\b|\bagainst\b|correlat/i.test(query) ? "dots" : /\bby\b|\bsplit\b/i.test(query) ? "line" : /\b(sum|total|average|avg|mean|count|number of|highest|lowest|max|min|median)\b/i.test(query) ? "fact" : "table";
    const a = calculate(this.sheets, form, query);
    return typeof a === "string" ? a : a.type === "number" && Math.abs(a.value) >= 1e5 ? `${inWords(a)}. Spoken: ${told(a.value, a.unit)}` : inWords(a);
  }

  /** Drawings of its tables that are worth a look. */
  views(): string { return views(this.sheets).map((v) => `${v.line}\n   shows ${v.shows}`).join("\n"); }

  digest(most: number) { return this.sheets.length ? digest(this.sheets, most) : ""; }

  /** What it holds, from its beginning to its end. A table says more when it is counted than when it is read out. */
  outline(most: number): string {
    const each = Math.floor(most / Math.max(1, this.all.length));
    return this.all.map((m) => {
      const data = kindOfMaterial(m) === "data" && m.sheets?.length;
      // Small numbers inside a text come after it.
      const tables = !data && m.sheets?.length ? `\nTables in it that can be counted with @data: ${m.sheets.slice(0, 8).map((s) => `"${s.name}" (${s.columns.map((c) => c.name).join(", ")})`).join("; ").slice(0, each / 5)}` : "";
      return `${m.name}\n${data ? digest(m.sheets!, Math.min(each, 9000)) : outline(m.pieces, each - tables.length)}${tables}`;
    }).join("\n\n");
  }
}

type Of<K extends Mark["kind"]> = Extract<Mark, { kind: K }>;
export type Drawable = Omit<Of<"chart">, "id"> | { kind: "table"; head: string[]; rows: string[][] } | { kind: "fact"; value: string; means: string };

/** Documents from before version 0.11 do not say what they are. */
export const kindOfMaterial = (m: Material): Kind => m.kind ?? (/\.(png|jpe?g|webp|gif|bmp|avif|jfif)$/i.test(m.name) ? "photo" : /\.pptx?$/i.test(m.name) ? "slides" : "paper");

const tidy = (s: string) => s.replace(/^[#\-•\s]+/, "").replace(/\*\*|__/g, "").replace(/\s+/g, " ").trim();
/** Only the letters, with the place of each one in the text. */
function flat(s: string): { text: string; at: number[] } {
  let text = "";
  const at: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (/[\p{L}\p{M}\p{N}]/u.test(c)) { text += c.toLowerCase().slice(0, 1) || c; at.push(i); }
    else if (text && !text.endsWith(" ") && !/['’]/.test(c)) { text += " "; at.push(i); }
  }
  while (text.endsWith(" ")) { text = text.slice(0, -1); at.pop(); }
  return { text, at };
}
