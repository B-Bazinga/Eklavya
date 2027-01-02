import { expect, test } from "vitest";
import { calculate, digest, inWords, sheetOf, turned, type Counted, type Sheet } from "../src";

const rows = [
  ["Sales 2026"], ["Date", "Region", "Product", "Price (₹)", "Units", "Share"],
  ["05/01/2026", "North", "Lamp", "1,200", "3", "10%"], ["18/01/2026", "South", "Lamp", "1,000", "5", "20%"], ["02/02/2026", "North", "Fan", "3,000", "2", "30%"],
  ["14/02/2026", "west", "Fan", "2,500", "4", "40%"], ["03/03/2026", "West", "Lamp", "900", "1", ""], ["29/03/2026", "South", "Fan", "4,100", "6", "20%"],
  ["Total", "", "", "12,700", "21", ""],
];
const sheet = sheetOf("Sales", rows)!;
const ask = (form: Parameters<typeof calculate>[1], q: string, s: Sheet[] = [sheet]) => calculate(s, form, q);
const groups = (a: Counted | string) => { if (typeof a === "string" || a.type !== "groups") throw new Error(typeof a === "string" ? a : a.type); return { form: a.form, ...Object.fromEntries(a.labels.map((l, i) => [l, a.series.length > 1 ? a.series.map((s) => s.values[i]) : a.series[0]!.values[i]])) }; };

test("columns are understood, and a total is not counted twice", () => {
  expect(sheet.columns.map((c) => [c.name, c.kind, c.unit])).toEqual([["Date", "date", undefined], ["Region", "text", undefined], ["Product", "text", undefined], ["Price (₹)", "number", "₹"], ["Units", "number", undefined], ["Share", "number", "%"]]);
  expect(sheet.rows).toHaveLength(6);
  expect(sheet.rows[0]).toEqual(["2026-01-05", "North", "Lamp", 1200, 3, 10]);
});
test("sums, averages and counts by groups", () => {
  expect(groups(ask("bar", "sum Price by Region"))).toEqual({ form: "bar", South: 5100, North: 4200, west: 3400 });
  expect(groups(ask("bar", "average Units by Product"))).toEqual({ form: "bar", Fan: 4, Lamp: 3 });
  expect(groups(ask("share", "count by Region"))).toEqual({ form: "share", North: 2, South: 2, west: 2 });
  expect(groups(ask("bar", "sum Units by Region top 1"))).toEqual({ form: "bar", South: 11 });
  expect(groups(ask("bar", "sum Units by Region bottom 1"))).toEqual({ form: "bar", North: 5 });
});
test("times stand in their order, and split makes several lines", () => {
  expect(groups(ask("line", "sum Price by month"))).toEqual({ form: "line", Jan: 2200, Feb: 5500, Mar: 5000 });
  expect(groups(ask("line", "sum Price by month of Date split Product"))).toEqual({ form: "line", Jan: [null, 2200], Feb: [5500, null], Mar: [4100, 900] });
  expect(groups(ask("bar", "sum Units by quarter"))).toEqual({ form: "bar", Q1: 21 });
  expect(groups(ask("bar", "sum Price by Region where Date = Feb"))).toEqual({ form: "bar", North: 3000, west: 2500 });
});
test("conditions", () => {
  const n = (q: string) => { const a = ask("fact", q); return typeof a === "string" ? a : a.type === "number" ? a.value : a.type; };
  expect(n("sum Price where Region = North")).toBe(4200);
  expect(n("sum Price where Region = North and Product = Fan")).toBe(3000);
  expect(n("count where Units > 3")).toBe(3);
  expect(n("highest Price where Date >= 2026-03")).toBe(4100);
  expect(n("average Share")).toBe(24);
  expect(n("median Units")).toBe(3.5);
  expect(n("sum Price where Region = Mars")).toBe('There is no "Mars" in Region. It has: North, South, west, West');
  expect(n("sum Weight")).toContain('There is no column "Weight"');
});
test("rows as they stand in the file", () => {
  expect(ask("table", "Date, Product, Price where Region = South sort Price down top 2")).toMatchObject({ head: ["Date", "Product", "Price (₹)"], rows: [["29 Mar 2026", "Fan", "₹4,100"], ["18 Jan 2026", "Lamp", "₹1,000"]] });
  expect(ask("table", "")).toMatchObject({ note: "5 of 6 rows" });
  expect(ask("table", "Region, Units sort Units top 1")).toMatchObject({ rows: [["South", "6"]] });
});
test("two columns against each other", () => {
  const marks = sheetOf("Marks", [["Roll No", "Name", "Hours", "Marks"], ...Array.from({ length: 10 }, (_, i) => [`${i + 1}`, `S${i}`, `${i}`, `${30 + i * 6}`])])!;
  expect(marks.columns[0]!.kind).toBe("text");
  expect(ask("dots", "Hours with Marks", [marks])).toMatchObject({ type: "dots", r: expect.closeTo(1), axes: ["Hours", "Marks"] });
  expect(digest([marks])).toContain("Hours and Marks: strong connection");
});
test("small groups are put together, and nothing gets lost", () => {
  const many = sheetOf("Many", [["Town", "People"], ...Array.from({ length: 20 }, (_, i) => [`T${i}`, `${(i + 1) * 10}`])])!;
  const a = ask("bar", "sum People by Town", [many]);
  if (typeof a === "string" || a.type !== "groups") throw new Error("no groups");
  expect(a.labels).toHaveLength(8);
  expect(a.labels.at(-1)).toBe("13 others");
  expect(a.series[0]!.values.reduce<number>((x, y) => x + (y ?? 0), 0)).toBe(2100);
});
test("months that stand beside each other become a development", () => {
  const wide = sheetOf("Rain", [["City", "Jan", "Feb", "Mar", "Apr"], ["Pune", "1", "2", "3", "40"], ["Delhi", "20", "18", "13", "8"]])!;
  const t = turned(wide)!;
  expect(groups(ask("line", "sum Value by Period split City", [t]))).toEqual({ form: "line", Jan: [20, 1], Feb: [18, 2], Mar: [13, 3], Apr: [8, 40] });
});
test("difficult names, sheets and dates", () => {
  const a = sheetOf("Orders", [["Order by", "Price per kg", "Price"], ["Asha", "5", "50"], ["Ravi", "7", "70"], ["Asha", "9", "90"]])!;
  const b = sheetOf("Staff", [["Name", "Salary"], ["Asha", "100"], ["Ravi", "200"]])!;
  expect(groups(ask("bar", "sum Price by Order by", [b, a]))).toEqual({ form: "bar", Asha: 140, Ravi: 70 });
  expect(inWords(ask("fact", "highest Salary", [a, b]) as Counted)).toBe("Highest Salary: 200 (from 2 rows)");
  expect(sheetOf("US", [["When", "N"], ["01/25/2026", "1"], ["02/03/2026", "2"]])!.rows.map((r) => r[0])).toEqual(["2026-01-25", "2026-02-03"]);
  expect(sheetOf("Class", [["Class", "Pupils"], ["10A", "30"], ["10B", "32"]])!.columns[0]!.kind).toBe("text");
  expect(sheetOf("Words", [["Just a line of text"]])).toBeNull();
});
test("the digest says what stands out, in true numbers", () => {
  const d = digest([sheet]);
  expect(d).toContain('Table "Sales": 6 rows.');
  expect(d).toContain("Region (3 different: North, South, West)");
  expect(d).toContain("total 21)");
  expect(d).toContain("Units by Region: South 11, North 5, west 5");
  expect(d).toContain("Units went from 8 in Jan to 7 in Mar, down 12.5%; highest in Jan, lowest in Feb.");
  expect(digest([sheetOf("Gap", [["Day", "Litres"], ["1 Jan 2026", "5"], ["2 Jan 2026", "3"], ["3 Jan 2026", ""], ["4 Jan 2026", "9"]])!])).toContain("lowest in 2 Jan");
});
