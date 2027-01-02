/**
 * Tables that the student brought, and everything that is counted from them.
 * A model that adds up sixty rows in its head is wrong, and sounds sure. So the
 * teacher only says what it wants to know, and the numbers come from here.
 */
export type Cell = string | number | null;
export type Column = { name: string; kind: "number" | "date" | "text"; unit?: string };
export type Sheet = { name: string; page?: number; columns: Column[]; rows: Cell[][] };

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const low = (s: string) => clean(s.toLowerCase().replace(/[_"“”'’]/g, " "));
export const said = (v: number, unit = "") => {
  const n = v.toLocaleString("en-IN", { maximumFractionDigits: Math.abs(v) < 10 ? 2 : Math.abs(v) < 1000 ? 1 : 0 }).replace("-", "−");
  return /^[₹$€£]$/.test(unit) ? `${unit}${n}` : unit ? `${n}${/^[%°]/.test(unit) ? "" : " "}${unit}` : n;
};

/** A number as somebody says it: 13,86,650 is 13.9 lakh. */
export const told = (v: number, unit = "") => {
  const a = Math.abs(v), [n, word] = a >= 1e7 ? [v / 1e7, " crore"] : a >= 1e5 ? [v / 1e5, " lakh"] : [0, ""];
  if (!word) return said(v, unit);
  const s = `${+n.toPrecision(3)}${word}`.replace("-", "−");
  return /^[₹$€£]$/.test(unit) ? `${unit}${s}` : unit ? `${s} ${unit}` : s;
};

// ---- what a cell holds -----------------------------------------------------

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const MONTH = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?";
const two = (n: number) => String(n).padStart(2, "0");
const year = (s: string) => (s.length === 2 ? `20${s}` : s);

function toDate(s: string, monthFirst = false): string | null {
  let m = /^(\d{4})-(\d\d)(?:-(\d\d))?(?:[ T].*)?$/.exec(s);
  if (m) return +m[2]! >= 1 && +m[2]! <= 12 ? s.slice(0, m[3] ? 10 : 7) : null;
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/.exec(s);
  if (m) { const [d, mo] = monthFirst ? [+m[2]!, +m[1]!] : [+m[1]!, +m[2]!]; return mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? `${year(m[3]!)}-${two(mo)}-${two(d)}` : null; }
  const month = (x: string) => two(MONTHS.indexOf(x.slice(0, 3).toLowerCase()) + 1);
  m = new RegExp(`^(\\d{1,2})[ -]${MONTH}[ ,-]+(\\d{4}|\\d{2})$`, "i").exec(s);
  if (m) return `${year(m[3]!)}-${month(m[2]!)}-${two(+m[1]!)}`;
  m = new RegExp(`^${MONTH} (\\d{1,2}),? (\\d{4})$`, "i").exec(s);
  if (m) return `${m[3]}-${month(m[1]!)}-${two(+m[2]!)}`;
  m = new RegExp(`^${MONTH}[ ,'’-]+(\\d{4}|\\d{2})$`, "i").exec(s);
  return m ? `${year(m[2]!)}-${month(m[1]!)}` : null;
}

function toNumber(s: string): { value: number; unit: string } | null {
  const m = /^(\()?\s*(₹|\$|€|£|rs\.?|inr)?\s*([-−+]?)\s*(₹|\$|€|£)?\s*(\d[\d,]*(?:\.\d+)?|\.\d+)(e[-+]?\d+)?\s*(%|[\p{L}°µ²³/]{1,8})?\s*(\))?$/iu.exec(s);
  if (!m) return null;
  const value = Number(m[5]!.replace(/,/g, "") + (m[6] ?? "")) * (/[-−]/.test(m[3]!) || (m[1] && m[8]) ? -1 : 1);
  const money = m[2] ?? m[4] ?? "";
  return Number.isFinite(value) ? { value, unit: /^(rs|inr)/i.test(money) ? "₹" : money || (m[7] ?? "") } : null;
}

const EMPTY = /^(-+|–|—|n\/?a|nil|null|none|#n\/a|#ref!|#div\/0!|#value!|=.*)?$/i;
const TOTAL = /^(grand |sub ?)?(total|sum|average|mean|कुल|योग)s?\b/i;
/** Numbers that are names: nobody adds up telephone numbers. */
const NAME_ONLY = /(^|[\s_.-])(id|no|nr|number|code|pin|pincode|zip|phone|mobile|roll|serial|s\.? ?no|sl|index|key)\.?$|^#$/i;
const YEAR = /\b(year|yr|fy|साल|वर्ष)\b/i;
/** What is averaged, because its sum means nothing. */
const RATE = /%|\b(price|rate|percent|percentage|average|avg|mean|marks?|score|grade|rating|temperature|temp|age|height|weight|speed|density|share|ratio|per|cost per|gpa|cgpa|bmi|index|heat|humidity|pressure)\b/i;
const isRate = (c: Column) => c.unit === "%" || RATE.test(c.name);

/** Where the names of the columns stand. A title above the table is not its head. */
export function headAt(rows: string[][]): number {
  const wide = Math.max(0, ...rows.map((r) => r.filter(Boolean).length));
  return Math.max(0, rows.findIndex((r) => r.filter(Boolean).length >= Math.max(2, wide * 0.6)));
}

/** Makes a table that can be counted with from rows of text. Null when there is nothing in it to count. */
export function sheetOf(name: string, source: string[][], page?: number): Sheet | null {
  const rows = source.map((r) => r.map(clean)).filter((r) => r.some(Boolean));
  const k = headAt(rows);
  let [head, body] = [rows[k] ?? [], rows.slice(k + 1)];
  // A table without names for its columns begins with its first row.
  if (head.filter(Boolean).length > 1 && head.filter(Boolean).every((h) => toNumber(h) && !/^(19|20)\d\d$/.test(h))) [head, body] = [head.map((_, i) => `Column ${i + 1}`), rows.slice(k)];
  const wide = Math.min(60, Math.max(head.length, ...body.slice(0, 50).map((r) => r.length)));
  const use = Array.from({ length: wide }, (_, i) => i).filter((i) => body.some((r) => r[i]));
  // The student's own total would be counted twice.
  body = body.filter((r) => !TOTAL.test(r.find(Boolean) ?? "") && r.filter(Boolean).length > 1);
  if (use.length < 2 || body.length < 2) return null;
  const taken = new Set<string>();
  const columns: Column[] = [];
  const cells: Cell[][] = body.map(() => []);
  for (const i of use) {
    let title = head[i] || `Column ${i + 1}`;
    for (let n = 2; taken.has(low(title)); n++) title = `${head[i] || "Column"} ${n}`;
    taken.add(low(title));
    const all = body.map((r) => (EMPTY.test(r[i] ?? "") ? "" : r[i]!));
    const full = all.filter(Boolean);
    const most = (n: number) => full.length > 0 && n >= full.length * 0.85;
    const monthFirst = !full.some((s) => +(/^(\d{1,2})[/.-]/.exec(s)?.[1] ?? 0) > 12) && full.some((s) => +(/^\d{1,2}[/.-](\d{1,2})[/.-]/.exec(s)?.[1] ?? 0) > 12);
    const dates = all.map((s) => (s ? toDate(s, monthFirst) : null));
    const numbers = all.map((s) => (s ? toNumber(s) : null));
    const years = full.length > 0 && full.every((s) => /^(18|19|20)\d\d$/.test(s));
    let column: Column = { name: title, kind: "text" };
    let values: Cell[] = all.map((s) => s || null);
    if (most(dates.filter(Boolean).length)) [column, values] = [{ name: title, kind: "date" }, dates];
    else if (years && (YEAR.test(title) || new Set(full).size === full.length)) column = { name: title, kind: "date" };
    else if (most(numbers.filter(Boolean).length) && !NAME_ONLY.test(title)) {
      const units = new Set(numbers.flatMap((n) => (n?.unit ? [n.unit] : [])));
      // 10A and 10B are classes, not amperes.
      if (units.size < 2) {
        const named = /[([]\s*([^)\]]{1,8})\s*[)\]]\s*$/.exec(title)?.[1]?.replace(/^(rs\.?|inr)$/i, "₹");
        const unit = [...units][0] ?? (named && !/^\d/.test(named) ? named : "");
        [column, values] = [{ name: title, kind: "number", ...(unit && { unit }) }, numbers.map((n) => n?.value ?? null)];
      }
    }
    columns.push(column);
    values.forEach((v, r) => cells[r]!.push(v));
  }
  return { name: clean(name) || "Table", ...(page && { page }), columns, rows: cells };
}

const isTime = (s: string) => new RegExp(`^(${MONTH}([ '’-]*\\d{2,4})?|q[1-4]([ -]*\\d{2,4})?|(fy ?)?(19|20)\\d\\d([-–/]\\d{2,4})?|(mon|tue|wed|thu|fri|sat|sun)[a-z]*|(week|day|month|class|grade|term|sem(ester)?) ?\\d+)$`, "i").test(s.trim());

/** Months that stand beside each other as columns are turned, so that one can ask for a development. */
export function turned(s: Sheet): Sheet | null {
  const times = s.columns.map((c, i) => [c, i] as const).filter(([c]) => c.kind === "number" && isTime(c.name));
  const names = s.columns.map((c, i) => [c, i] as const).filter(([c]) => c.kind === "text");
  if (times.length < 3 || !names.length) return null;
  const unit = times[0]![0].unit;
  return {
    name: `${s.name} by period`, ...(s.page && { page: s.page }),
    columns: [...names.map(([c]) => c), { name: "Period", kind: "text" }, { name: "Value", kind: "number", ...(unit && { unit }) }],
    rows: s.rows.flatMap((r) => times.map(([c, i]) => [...names.map(([, n]) => r[n] ?? null), c.name, r[i] ?? null])),
  };
}

// ---- questions to a table --------------------------------------------------

export type Form = "bar" | "line" | "share" | "dots" | "table" | "fact";
type Agg = "sum" | "average" | "count" | "highest" | "lowest" | "median";
export type Counted =
  | { type: "groups"; form: "bar" | "line" | "share"; labels: string[]; series: { name: string; values: (number | null)[] }[]; unit: string; what: string; note: string }
  | { type: "dots"; points: { label: string; x: number; y: number }[]; axes: [string, string]; units: [string, string]; r: number; what: string; note: string }
  | { type: "rows"; head: string[]; rows: string[][]; what: string; note: string }
  | { type: "number"; value: number; unit: string; what: string; note: string };

const AGGS: [RegExp, Agg][] = [
  [/\b(sum|total)( of)?\b/gi, "sum"], [/\b(average|avg|mean)( of)?\b/gi, "average"], [/\b(count|number of|how many)( of)?\b/gi, "count"],
  [/\b(max(imum)?|highest|largest)( of)?\b/gi, "highest"], [/\b(min(imum)?|lowest|smallest)( of)?\b/gi, "lowest"], [/\bmedian( of)?\b/gi, "median"],
];
const combine = (how: Agg, v: number[], rows: number): number | null => {
  if (how === "count") return rows;
  if (!v.length) return null;
  if (how === "sum") return v.reduce((a, b) => a + b, 0);
  if (how === "average") return v.reduce((a, b) => a + b, 0) / v.length;
  if (how === "highest") return v.reduce((a, b) => Math.max(a, b));
  if (how === "lowest") return v.reduce((a, b) => Math.min(a, b));
  const s = [...v].sort((a, b) => a - b);
  return (s[(s.length - 1) >> 1]! + s[s.length >> 1]!) / 2;
};

type Bucket = "day" | "month" | "quarter" | "year" | "weekday";
const bucketOf = (iso: string, b: Bucket): string => {
  if (b === "year" || iso.length === 4) return iso.slice(0, 4);
  if (b === "month") return iso.slice(0, 7);
  if (b === "quarter") return `${iso.slice(0, 4)} Q${Math.ceil(+iso.slice(5, 7) / 3)}`;
  if (b === "weekday") return iso.length < 10 ? "" : `${(new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7}`;
  return iso;
};
const name3 = (i: number) => MONTHS[i]!.replace(/^./, (c) => c.toUpperCase());
/** Times as people read them. The year is left out when it is always the same. */
function readable(keys: string[], b: Bucket): string[] {
  const one = new Set(keys.map((k) => k.slice(0, 4))).size === 1;
  return keys.map((k) => {
    if (b === "weekday") return DAYS[+k]!.replace(/^./, (c) => c.toUpperCase());
    if (b === "quarter") return one ? k.slice(5) : `${k.slice(5)} ${k.slice(0, 4)}`;
    if (k.length === 4) return k;
    const month = name3(+k.slice(5, 7) - 1), day = k.length > 7 ? `${+k.slice(8)} ` : "";
    return `${day}${month}${one ? "" : ` ${k.slice(0, 4)}`}`;
  });
}
const shown = (v: Cell, c: Column) => (v === null ? "" : typeof v === "number" ? said(v, /^[₹$€£%]/.test(c.unit ?? "") ? c.unit : "") : c.kind === "date" ? readable([v, "0000"], "day")[0]! : v);
/** Labels that have an order of their own: months, classes, ages. */
const ordered = (labels: string[]) => labels.length > 1 && labels.every((l) => isTime(l) || /^[<>]?\s*\d/.test(l));
const place = (l: string) => { const s = l.slice(0, 3).toLowerCase(), m = MONTHS.indexOf(s), d = DAYS.indexOf(s), y = +(/\b(19|20)\d\d\b/.exec(l)?.[0] ?? 0); return y * 100 + (m >= 0 ? m : d >= 0 ? d : +(/\d+/.exec(l.replace(/\b(19|20)\d\d\b/, ""))?.[0] ?? 0)); };

/** Finds the column that is meant, also when its name was not written exactly. */
function column(s: Sheet, words: string): number {
  const w = low(words).replace(/^(the|of|each|every)\s+/, "");
  if (!w) return -1;
  const names = s.columns.map((c) => low(c.name));
  const exact = names.indexOf(w);
  if (exact >= 0) return exact;
  const bare = names.map((n) => clean(n.replace(/[([].*$/, "")));
  const near = bare.indexOf(w);
  if (near >= 0) return near;
  const single = (x: string) => x.replace(/s$/, "");
  return bare.findIndex((n) => n && (single(n) === single(w) || (w.length > 2 && (` ${n} `.includes(` ${w} `) || ` ${w} `.includes(` ${n} `)))));
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** The names of columns become signs, so that a column called "Order by" does not look like a command. */
function mask(s: Sheet, q: string): string {
  const names = s.columns.flatMap((c, i) => [...new Set([c.name, clean(c.name.replace(/[([].*$/, ""))])].filter((n) => n.length > 1).map((n) => [n, i] as const)).sort((a, b) => b[0].length - a[0].length);
  for (const [n, i] of names) q = q.replace(new RegExp(`(?<![\\p{L}\\p{N}\\u0001])["“\\[]?${escape(n).replace(/[ _]+/g, "[ _]+")}["”\\]]?(?![\\p{L}\\p{N}\\u0002])`, "giu"), `\u0001${i}\u0002`);
  return q;
}
const SIGN = /\u0001(\d+)\u0002/;
const PART = (name: string) => new RegExp(`\\b${name}\\b\\s*(.*?)\\s*(?=\\b(?:by|split|where|sort|top|bottom|from)\\b|$)`, "i");

type Test = (r: Cell[]) => boolean;
function filters(s: Sheet, text: string): { test: Test; says: string } | string {
  const tests: Test[] = [];
  const says: string[] = [];
  for (const part of text.split(/\s*(?:,|\band\b|&&)\s*(?=[^,]*(?:[=<>]|\bis\b|\bcontains\b|\bin\b))/i)) {
    const m = /^(.*?)\s*(!=|<>|>=|<=|=+|>|<|\bis not\b|\bis\b|\bcontains\b|\bin\b)\s*(.+)$/i.exec(part.trim());
    const i = m ? Number(SIGN.exec(m[1]!)?.[1] ?? column(s, m[1]!)) : -1;
    if (!m || i < 0) return `I do not understand the condition "${unmask(s, part)}"`;
    const c = s.columns[i]!;
    const op = m[2]!.toLowerCase().replace(/^(==|is|in)$/, "=").replace(/^(<>|is not)$/, "!=");
    const want = clean(unmask(s, m[3]!).replace(/^["“'(]+|["”')]+$/g, ""));
    says.push(`${c.name} ${op === "contains" ? "with" : op === "=" ? "is" : op === "!=" ? "is not" : op} ${want}`);
    if (c.kind === "number") {
      const n = toNumber(want)?.value;
      if (n === undefined) return `"${want}" is not a number`;
      tests.push((r) => { const v = r[i]; return typeof v === "number" && (op === "=" ? Math.abs(v - n) < 1e-9 : op === "!=" ? v !== n : op === ">" ? v > n : op === "<" ? v < n : op === ">=" ? v >= n : v <= n); });
    } else if (c.kind === "date") {
      const d = /^\d{4}$/.test(want) ? want : toDate(want), month = d ? -1 : MONTHS.indexOf(want.slice(0, 3).toLowerCase());
      if (!d && month < 0) return `"${want}" is not a date`;
      tests.push((r) => {
        const v = r[i];
        if (typeof v !== "string") return false;
        if (!d) return (+v.slice(5, 7) - 1 === month) === (op !== "!=");
        const head = v.slice(0, d.length);
        return op === "=" ? head === d : op === "!=" ? head !== d : op === ">" ? head > d : op === "<" ? head < d : op === ">=" ? head >= d : head <= d;
      });
    } else {
      const all = want.split(/\s*(?:\||\bor\b)\s*/i).map(low);
      if (op !== "contains" && !s.rows.some((r) => all.includes(low(String(r[i] ?? ""))))) {
        const some = [...new Set(s.rows.map((r) => r[i]))].filter(Boolean).slice(0, 8).join(", ");
        return `There is no "${want}" in ${c.name}. It has: ${some}`;
      }
      tests.push((r) => { const v = low(String(r[i] ?? "")); return op === "contains" ? all.some((a) => v.includes(a)) : all.includes(v) === (op === "="); });
    }
  }
  return { test: (r) => tests.every((t) => t(r)), says: says.join(" and ") };
}
const unmask = (s: Sheet, q: string) => q.replace(/\u0001(\d+)\u0002/g, (_, i) => s.columns[Number(i)]!.name);

/** The table that a question is about: the one that is named, or the one that has most of the columns in it. */
function choose(sheets: Sheet[], q: string): [Sheet, string] {
  const from = /\bfrom\s+["“]?([^"”]+?)["”]?\s*$/i.exec(q);
  const named = from && (sheets.find((s) => low(s.name) === low(from[1]!)) ?? sheets.find((s) => low(s.name).includes(low(from[1]!))));
  const rest = named ? q.slice(0, from.index) : q;
  // A name that fits better counts more: "Price per kg" is not "Price".
  const score = (s: Sheet) => { const m = mask(s, rest); return [...m.matchAll(/\u0001(\d+)\u0002/g)].reduce((a, x) => a + 1 + s.columns[Number(x[1])]!.name.length / 100, 0); };
  return [named || sheets.map((s) => [s, score(s)] as const).sort((a, b) => b[1] - a[1])[0]![0], rest];
}

const correlation = (p: { x: number; y: number }[]) => {
  const [mx, my] = [p.reduce((a, q) => a + q.x, 0) / p.length, p.reduce((a, q) => a + q.y, 0) / p.length];
  const [a, b, c] = p.reduce(([a, b, c], q) => [a! + (q.x - mx) * (q.y - my), b! + (q.x - mx) ** 2, c! + (q.y - my) ** 2], [0, 0, 0]);
  return b && c ? a! / Math.sqrt(b * c) : 0;
};

/** Counts. A text as answer says why it could not. */
export function calculate(sheets: Sheet[], form: Form, question: string): Counted | string {
  if (!sheets.length) return "There is no table";
  const [s, rest] = choose(sheets, question);
  let q = mask(s, clean(rest.replace(/[|;]/g, " ")));
  const where = PART("where").exec(q);
  let rows = s.rows, only = "";
  if (where) {
    const f = filters(s, where[1]!);
    if (typeof f === "string") return f;
    rows = rows.filter(f.test);
    only = f.says;
    q = q.replace(where[0], " ");
    if (!rows.length) return `No row fits: ${only}`;
  }
  const top = /\b(top|bottom|first|last)\s+(\d+)\b/i.exec(q);
  if (top) q = q.replace(top[0], " ");
  const sort = PART("sort").exec(q);
  if (sort) q = q.replace(sort[0], " ").replace(/^\s*by\b/i, " ");
  const limit = top ? Math.max(1, Number(top[2])) : 0;
  const lowest = /bottom|last/i.test(top?.[1] ?? "");
  const index = (t: string) => Number(SIGN.exec(t)?.[1] ?? column(s, unmask(s, t)));

  if (form === "table") {
    let use = [...q.matchAll(/\u0001(\d+)\u0002/g)].map((m) => Number(m[1]));
    if (!use.length) use = s.columns.map((_, i) => i);
    // What the rows are sorted by is shown too.
    const key = sort ? index(sort[1]!.replace(/\b(by|up|down|asc(ending)?|desc(ending)?)\b/gi, "").trim() || (/\u0001\d+\u0002/.exec(q)?.[0] ?? "")) : -1;
    use = [...new Set([...use.slice(0, key >= 0 && !use.slice(0, 5).includes(key) ? 4 : 5), ...(key >= 0 ? [key] : [])])];
    if (key >= 0) {
      const down = !/\b(up|asc)/i.test(sort![1]!) !== lowest;
      rows = rows.filter((r) => r[key] !== null).sort((a, b) => { const [x, y] = [a[key]!, b[key]!]; return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "en", { numeric: true })) * (down ? -1 : 1); });
    } else if (lowest) rows = rows.slice(-limit);
    const part = rows.slice(0, Math.min(limit || 5, 8));
    const unit = (c: Column) => (c.unit && !/^[₹$€£%]/.test(c.unit) && !c.name.includes(c.unit) ? `${c.name} (${c.unit})` : c.name);
    return { type: "rows", head: use.map((i) => unit(s.columns[i]!)), rows: part.map((r) => use.map((i) => shown(r[i]!, s.columns[i]!))), what: `${s.name}${only ? `, ${only}` : ""}`, note: rows.length > part.length ? `${part.length} of ${said(rows.length)} rows` : "" };
  }

  if (form === "dots") {
    const pair = [...new Set([...q.matchAll(/\u0001(\d+)\u0002/g)].map((m) => Number(m[1])))].filter((i) => s.columns[i]!.kind === "number");
    if (pair.length < 2) return "Two columns with numbers are needed";
    const [x, y] = pair as [number, number];
    const label = s.columns.findIndex((c) => c.kind === "text");
    const points = rows.flatMap((r) => (typeof r[x] === "number" && typeof r[y] === "number" ? [{ label: label >= 0 ? String(r[label] ?? "") : "", x: r[x], y: r[y] }] : []));
    if (points.length < 4) return "There are too few rows for that";
    const [a, b] = [s.columns[x]!, s.columns[y]!];
    return { type: "dots", points, axes: [a.name, b.name], units: [a.unit ?? "", b.unit ?? ""], r: correlation(points), what: `${b.name} against ${a.name}${only ? `, ${only}` : ""}`, note: "" };
  }

  // What is counted.
  const split = PART("split(?: by)?").exec(q);
  if (split) q = q.replace(split[0], " ");
  const by = PART("by").exec(q);
  const measure = by ? q.slice(0, by.index) : q;
  const hows = AGGS.flatMap(([re, how]) => [...measure.matchAll(re)].map((m) => ({ at: m.index, how }))).sort((a, b) => a.at - b.at);
  const which = [...measure.matchAll(/\u0001(\d+)\u0002/g)].map((m) => ({ i: Number(m[1]), at: m.index }));
  if (!which.length && !hows.some((h) => h.how === "count")) {
    const words = AGGS.reduce((t, [re]) => t.replace(re, " "), unmask(s, measure));
    const i = column(s, words);
    if (i < 0) return `There is no column "${clean(words)}". There are: ${s.columns.map((c) => c.name).join(", ")}`;
    which.push({ i, at: measure.length });
  }
  type Measure = { i: number; how: Agg; name: string };
  let measures: Measure[] = which.length ? which.map(({ i, at }): Measure => {
    const c = s.columns[i]!;
    const how = hows.filter((h) => h.at < at).at(-1)?.how ?? (c.kind !== "number" ? "count" : isRate(c) ? "average" : "sum");
    return { i, how: c.kind === "number" ? how : "count", name: how === "count" || c.kind !== "number" ? "Number of rows" : how === "sum" ? c.name : `${how[0]!.toUpperCase()}${how.slice(1)} ${c.name}` };
  }) : [{ i: -1, how: "count", name: "Number of rows" }];
  const unitOf = (m: Measure) => (m.how === "count" ? "" : s.columns[m.i]!.unit ?? "");
  // Two scales in one chart would invite a wrong comparison.
  measures = measures.filter((m, k) => measures.findIndex((x) => x.i === m.i && x.how === m.how) === k && unitOf(m) === unitOf(measures[0]!)).slice(0, 3);
  const first = measures[0]!, unit = unitOf(first);
  const count = (m: Measure, r: Cell[][]) => combine(m.how, r.flatMap((x) => (typeof x[m.i] === "number" ? [x[m.i] as number] : [])), r.length);

  if (!by || form === "fact") {
    if (by && form === "fact") return "A single number has no groups";
    const value = count(first, rows);
    return value === null ? "There are no numbers in these rows" : { type: "number", value, unit, what: `${first.name}${only ? `, ${only}` : ""}`, note: `from ${said(rows.length)} rows` };
  }

  // By what it is grouped.
  const words = by[1]!.replace(/\bof\b/gi, " ");
  let bucket = /\b(day|month|quarter|year|weekday)s?\b/i.exec(words.replace(/\u0001\d+\u0002/g, ""))?.[1]?.toLowerCase() as Bucket | undefined;
  let key = SIGN.test(words) ? Number(SIGN.exec(words)![1]) : bucket ? s.columns.findIndex((c) => c.kind === "date") : column(s, unmask(s, words));
  if (key < 0) return `There is no column "${clean(unmask(s, words))}". There are: ${s.columns.map((c) => c.name).join(", ")}`;
  const col = s.columns[key]!;
  const dated = col.kind === "date";
  if (dated) {
    const many = (b: Bucket) => new Set(rows.flatMap((r) => (r[key] ? [bucketOf(r[key] as string, b)] : []))).size;
    bucket ??= (["day", "month", "quarter", "year"] as const).find((b) => many(b) <= (b === "day" ? 20 : 30)) ?? "year";
  }
  // Names that differ only in how they were typed are one.
  const spelled = new Map<string, string>();
  const keyOf = (r: Cell[], i: number) => {
    const v = r[i];
    if (v === null || v === undefined) return "";
    if (i === key && dated) return bucketOf(v as string, bucket!);
    const k = low(String(v));
    if (!spelled.has(k)) spelled.set(k, String(v));
    return spelled.get(k)!;
  };
  const groups = new Map<string, Cell[][]>();
  for (const r of rows) { const k = keyOf(r, key); if (k) { const g = groups.get(k); if (g) g.push(r); else groups.set(k, [r]); } }
  let keys = [...groups.keys()];
  if (!keys.length) return `${col.name} is empty`;
  const size = new Map(keys.map((k) => [k, count(first, groups.get(k)!)]));
  const inOrder = dated || (ordered(keys) && !top && !sort);
  const big = (k: string) => size.get(k) ?? -Infinity;
  if (dated) keys.sort();
  else if (inOrder) keys.sort((a, b) => place(a) - place(b));
  if (!inOrder) keys.sort((a, b) => (lowest ? big(a) - big(b) : big(b) - big(a)));
  else if (top) { const keep = new Set([...keys].sort((a, b) => (lowest ? big(a) - big(b) : big(b) - big(a))).slice(0, limit)); keys = keys.filter((k) => keep.has(k)); }
  if (sort && /\b(up|asc)/i.test(sort[1]!) && !dated) keys.reverse();

  const second = split ? index(split[1]!) : -1;
  let series: { name: string; pick(r: Cell[][]): number | null }[] = measures.map((m) => ({ name: m.name, pick: (r) => count(m, r) }));
  let note = "";
  if (split && second < 0) return `There is no column "${clean(unmask(s, split[1]!))}". There are: ${s.columns.map((c) => c.name).join(", ")}`;
  if (second >= 0 && second !== key) {
    const kinds = new Map<string, Cell[][]>();
    for (const r of rows) { const k = keyOf(r, second); if (k) { const g = kinds.get(k); if (g) g.push(r); else kinds.set(k, [r]); } }
    const names = [...kinds].sort((a, b) => (count(first, b[1]) ?? 0) - (count(first, a[1]) ?? 0)).map(([k]) => k);
    if (names.length > 3) note = `the 3 largest of ${names.length} in ${s.columns[second]!.name}`;
    series = names.slice(0, 3).map((n) => ({ name: n, pick: (r) => { const own = r.filter((x) => keyOf(x, second) === n); return own.length ? count(first, own) : null; } }));
  }

  let shape: "bar" | "line" | "share" = form;
  const adds = first.how === "sum" || first.how === "count";
  if (shape === "line" && !dated && !ordered(keys)) shape = "bar";
  if (shape === "share" && (!adds || series.length > 1 || keys.some((k) => (size.get(k) ?? 0) < 0))) shape = "bar";
  if (shape === "bar" && dated && keys.length > 8 && !top) shape = "line";
  const room = shape === "line" ? 36 : shape === "share" ? 6 : series.length > 1 ? 6 : 8;
  const all = keys.length;
  let others: string[] = [];
  if (limit) keys = keys.slice(0, Math.min(limit, room));
  if (all > keys.length && limit) note ||= `${lowest ? "the lowest" : "the top"} ${keys.length} of ${all}`;
  else if (keys.length > room) {
    if (shape === "line") keys = keys.slice(-room);
    else if (adds && !inOrder && series.length === 1) [keys, others] = [keys.slice(0, room - 1), keys.slice(room - 1)];
    else keys = keys.slice(0, room);
    note ||= others.length ? "" : `${keys.length} of ${all}`;
  }
  const values = series.map((x) => ({ name: x.name, values: [...keys.map((k) => x.pick(groups.get(k)!)), ...(others.length ? [x.pick(others.flatMap((k) => groups.get(k)!))] : [])] }));
  const labels = [...(dated ? readable(keys, bucket!) : keys), ...(others.length ? [`${others.length} others`] : [])];
  const by2 = dated ? (bucket === "day" ? col.name : bucket!) : col.name;
  return { type: "groups", form: shape, labels, series: values, unit, what: `${series.length > 1 && second < 0 ? measures.map((m) => m.name).join(" and ") : first.name} by ${by2}${second >= 0 ? ` and ${s.columns[second]!.name}` : ""}${only ? `, ${only}` : ""}`, note };
}

const strength = (r: number) => `${Math.abs(r) > 0.8 ? "strong" : Math.abs(r) > 0.5 ? "clear" : Math.abs(r) > 0.3 ? "weak" : "hardly any"} connection${Math.abs(r) > 0.3 ? (r > 0 ? ", more of one goes with more of the other" : ", more of one goes with less of the other") : ""} (r = ${r.toFixed(2)})`;

/** An answer in words, for the teacher. `say`: how its numbers are written. */
export function inWords(a: Counted, say: typeof said = said): string {
  const note = a.note ? ` (${a.note})` : "";
  if (a.type === "number") return `${a.what}: ${say(a.value, a.unit)}${note}`;
  if (a.type === "rows") return `${a.what}${note}\n${a.head.join(" | ")}\n${a.rows.map((r) => r.join(" | ")).join("\n")}`;
  if (a.type === "dots") return `${a.what}: ${a.points.length} points, ${strength(a.r)}`;
  const all = a.series.length === 1 && a.form === "share" ? a.series[0]!.values.reduce<number>((x, y) => x + (y ?? 0), 0) : 0;
  return `${a.what}${note}: ${a.series.map((s) => `${a.series.length > 1 ? `${s.name}: ` : ""}${a.labels.map((l, i) => { const v = s.values[i]; return v === null || v === undefined ? "" : `${l} ${say(v, a.unit)}${all ? ` (${said((v / all) * 100, "%")})` : ""}`; }).filter(Boolean).join(", ")}`).join("; ")}`;
}

// ---- what is in it ---------------------------------------------------------

type Numbered = { c: Column; i: number };
/** The number a table is mostly about. */
const mainOf = (numbers: Numbered[]) => numbers.find(({ c }) => /\b(sales|revenue|amount|total|profit|marks?|score|population|value|income|expense|quantity|cost)\b/i.test(c.name)) ?? numbers.filter(({ c }) => !isRate(c)).at(-1) ?? numbers.at(-1);
/** The name of the number that a question, or else a table, is mostly about. */
export function mainNumber(sheets: Sheet[], query: string): string | null {
  const s = sheets.find((x) => query.includes(x.name)) ?? sheets.find((x) => x.columns.filter((c) => query.includes(c.name)).length > 1) ?? sheets[0];
  const all = (s?.columns ?? []).map((c, i) => ({ c, i })).filter(({ c }) => c.kind === "number"), named = all.filter(({ c }) => query.includes(c.name));
  return mainOf(named.length ? named : all)?.c.name ?? null;
}
/** Columns that put the rows into groups. */
const sortsOf = (s: Sheet) => s.columns.filter((c, i) => c.kind === "text" && ((n) => n > 1 && n <= 40 && (n < s.rows.length * 0.7 || s.rows.length <= 40))(new Set(s.rows.map((r) => r[i])).size));

/** Drawings that are worth making from these tables, each tried out, with what it shows. */
export function views(sheets: Sheet[], most = 12): { line: string; shows: string }[] {
  const out: { line: string; shows: string }[] = [];
  for (const s of sheets.slice(0, 4)) {
    const numbers = s.columns.map((c, i) => ({ c, i })).filter(({ c }) => c.kind === "number"), main = mainOf(numbers), groups = sortsOf(s);
    const from = sheets.length > 1 ? ` from "${s.name}"` : "";
    const add = (form: Form, title: string, q: string) => {
      const a = calculate([s], form, q);
      if (typeof a === "string" || (a.type === "groups" && (a.labels.length < 2 || a.series.every((x) => new Set(x.values).size < 2)))) return;
      if (a.type === "dots" && Math.abs(a.r) < 0.25) return;
      out.push({ line: `@data ${form} "${title}" ${q}${from}`, shows: a.type === "rows" ? `${a.rows.length} rows, the first is ${a.rows[0]?.join(", ")}` : inWords(a, told).slice(0, 330) });
    };
    if (!main) { for (const g of groups.slice(0, 3)) add("bar", `Rows by ${g.name}`, `count by ${g.name}`); continue; }
    const m = main.c, how = isRate(m) ? "average" : "sum", day = s.columns.some((c) => c.kind === "date"), others = numbers.filter((n) => n !== main).map((n) => n.c);
    const name = s.columns.findIndex((c) => c.kind === "text"), shown = [...(name >= 0 ? [s.columns[name]!] : []), ...s.columns.filter((c, i) => i !== name && c !== m).slice(0, 3), m].map((c) => c.name).join(", ");
    add("table", `The highest ${m.name}`, `${shown} sort ${m.name} down top 5`);
    for (const g of groups.slice(0, 2)) add("bar", `${m.name} by ${g.name}`, `${how} ${m.name} by ${g.name}`);
    const small = groups.filter((g) => { const n = new Set(s.rows.map((r) => r[s.columns.indexOf(g)])).size; return n > 1 && n < 7; });
    if (day) { add("line", `${m.name} over time`, `${how} ${m.name} by month`); if (small[0]) add("line", `${m.name} by ${small[0].name}, over time`, `${how} ${m.name} by month split ${small[0].name}`); }
    if (small.length > 1) add("bar", `${small[1]!.name} in each ${small[0]!.name}`, `${how} ${m.name} by ${small[0]!.name} split ${small[1]!.name}`);
    for (const o of others.slice(0, 3)) add("dots", `${o.name} and ${m.name}`, `${o.name} with ${m.name}`);
    for (const o of others.slice(0, 2)) if (groups[0]) add("bar", `${o.name} by ${groups[0].name}`, `${isRate(o) ? "average" : "sum"} ${o.name} by ${groups[0].name}`);
    if (!isRate(m) && small[0]) add("share", `Shares of ${m.name}`, `sum ${m.name} by ${small.at(-1)!.name}`);
    add("table", `The lowest ${m.name}`, `${shown} sort ${m.name} up top 4`);
  }
  return out.slice(0, most);
}

/** What stands in a table and what stands out in it, all of it counted. */
export function digest(sheets: Sheet[], most = 3500): string {
  const out: string[] = [];
  const each = Math.max(700, Math.floor(most / Math.max(1, Math.min(sheets.length, 5))));
  for (const s of sheets.slice(0, 5)) {
    const lines: string[] = [`Table "${s.name}"${s.page ? ` (page ${s.page})` : ""}: ${said(s.rows.length)} rows.`];
    const numbers = s.columns.map((c, i) => ({ c, i })).filter(({ c }) => c.kind === "number");
    const who = s.columns.findIndex((c, i) => c.kind === "text" && new Set(s.rows.map((r) => r[i])).size > s.rows.length * 0.7);
    const label = (r: Cell[]) => (who >= 0 ? String(r[who] ?? "") : "");
    lines.push(`Columns: ${s.columns.map((c, i) => {
      if (c.kind === "number") {
        const have = s.rows.filter((r) => typeof r[i] === "number");
        if (!have.length) return `${c.name} (number, empty)`;
        const lo = have.reduce((a, b) => ((b[i] as number) < (a[i] as number) ? b : a)), hi = have.reduce((a, b) => ((b[i] as number) > (a[i] as number) ? b : a));
        const v = have.map((r) => r[i] as number);
        const at = (r: Cell[]) => (label(r) ? ` at ${label(r)}` : "");
        return `${c.name} (number: lowest ${told(lo[i] as number, c.unit)}${at(lo)}, highest ${told(hi[i] as number, c.unit)}${at(hi)}, average ${told(combine("average", v, 0)!, c.unit)}${isRate(c) ? "" : `, total ${told(combine("sum", v, 0)!, c.unit)}`}${have.length < s.rows.length ? `, ${s.rows.length - have.length} missing` : ""})`;
      }
      const values = s.rows.flatMap((r) => (r[i] === null ? [] : [String(r[i])]));
      if (c.kind === "date") { const d = [...values].sort(); return `${c.name} (date: ${d[0]} to ${d.at(-1)})`; }
      const kinds = [...new Map(values.map((v) => [low(v), v])).values()];
      return `${c.name} (${kinds.length} different: ${kinds.slice(0, 6).join(", ")}${kinds.length > 6 ? ", …" : ""})`;
    }).join("; ")}`);

    const counted: string[] = [];
    const ask = (form: Form, q: string) => { const a = calculate([s], form, q); if (typeof a !== "string") counted.push(inWords(a, told)); return typeof a === "string" ? null : a; };
    const main = mainOf(numbers);
    const quoted = (c: Column) => `"${c.name}"`;
    const found: string[] = [];
    const sorts = sortsOf(s);
    for (const c of sorts.slice(0, 3)) {
      const a = main ? ask("bar", `${quoted(main.c)} by ${quoted(c)}`) : ask("bar", `count by ${quoted(c)}`);
      if (!a || a.type !== "groups" || a.labels.length < 3) continue;
      const v = a.series[0]!.values.map((x) => x ?? 0), sum = v.reduce((x, y) => x + y, 0);
      if (!main || !isRate(main.c)) { if (sum > 0 && v[0]! / sum > 0.3 && v.every((x) => x >= 0)) found.push(`${a.labels[0]} alone makes ${said((v[0]! / sum) * 100, "%")} of all ${main?.c.name ?? "rows"}.`); }
    }
    const day = s.columns.find((c) => c.kind === "date");
    for (const { c } of day ? (main ? [main, ...numbers.filter((n) => n !== main).slice(0, 1)] : []) : []) {
      const at = s.columns.indexOf(day!), months = new Set(s.rows.map((r) => String(r[at] ?? "").slice(0, 7)).filter((m) => m.length === 7)).size;
      const a = ask("line", `${quoted(c)} by ${months > 2 ? "month of " : ""}${quoted(day!)}`);
      if (a?.type !== "groups") continue;
      // Where nothing was written down, nothing was low.
      const there = a.labels.flatMap((l, k) => { const n = a.series[0]!.values[k]; return typeof n === "number" ? [[l, n] as const] : []; });
      if (there.length < 3) continue;
      const v = there.map((t) => t[1]), names = there.map((t) => t[0]), [x, y] = [v[0]!, v.at(-1)!];
      const hi = v.indexOf(Math.max(...v)), lo = v.indexOf(Math.min(...v));
      found.push(`${a.series[0]!.name} went from ${told(x, a.unit)} in ${names[0]} to ${told(y, a.unit)} in ${names.at(-1)}${a.unit === "%" ? "" : x > 0 ? `, ${y >= x ? "up" : "down"} ${said(Math.abs(y / x - 1) * 100, "%")}` : ""}; highest in ${names[hi]}, lowest in ${names[lo]}.`);
    }
    for (const { c, i } of numbers.slice(0, 6)) {
      const have = s.rows.filter((r) => typeof r[i] === "number");
      if (have.length < 8) continue;
      const v = have.map((r) => r[i] as number), mid = combine("median", v, 0)!, off = combine("median", v.map((x) => Math.abs(x - mid)), 0)!;
      const odd = off ? have.filter((r) => Math.abs((r[i] as number) - mid) > off * 7) : [];
      if (odd.length && odd.length <= 3) found.push(`Far from all others in ${c.name}: ${odd.map((r) => `${told(r[i] as number, c.unit)}${label(r) ? ` (${label(r)})` : ""}`).join(", ")}, while the middle is ${told(mid, c.unit)}.`);
    }
    const pairs = numbers.slice(0, 7).flatMap((a, k) => numbers.slice(k + 1, 7).map((b) => {
      const p = s.rows.flatMap((r) => (typeof r[a.i] === "number" && typeof r[b.i] === "number" ? [{ x: r[a.i] as number, y: r[b.i] as number }] : []));
      return { a: a.c, b: b.c, r: p.length >= 8 ? correlation(p) : 0 };
    })).filter((p) => Math.abs(p.r) > 0.5).sort((x, y) => Math.abs(y.r) - Math.abs(x.r));
    for (const p of pairs.slice(0, 2)) found.push(`${p.a.name} and ${p.b.name}: ${strength(p.r)}. That does not say which causes which.`);
    if (found.length) lines.push(`What stands out: ${found.join(" ")}`);
    if (counted.length) lines.push(`Counted: ${counted.join("\n")}`);
    const first = calculate([s], "table", "top 3");
    if (typeof first !== "string") lines.push(`First rows: ${inWords(first).split("\n").slice(1).join(" / ")}`);
    let text = "";
    for (const l of lines) if (!text || text.length + l.length < each) text += `${text ? "\n" : ""}${l}`; else { const room = each - text.length; if (room > 120) text += `\n${l.slice(0, room)}…`; break; }
    out.push(text);
  }
  if (sheets.length > 5) out.push(`More tables: ${sheets.slice(5).map((s) => s.name).join(", ")}`);
  return out.join("\n\n");
}
