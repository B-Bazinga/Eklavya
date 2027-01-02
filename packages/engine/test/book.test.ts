import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";
import { Book, cited, placeOf, ChalkReader, Layout, cut, openFile, pageOf, sheetOf, type Mark, type Material } from "../src";

const file = (name: string) => readFile(new URL(`files/${name}`, import.meta.url));
const answer = JSON.parse(String(await file("document.json"))) as { documents: { pages: { page_num: number; blocks: Parameters<typeof pageOf>[0] }[] }[] };
const pages = answer.documents[0]!.pages.map((p) => ({ page: p.page_num, ...pageOf(p.blocks, p.page_num) }));
const paper: Material = { id: "m1", name: "paper.pdf", pages: 2, added: 0, kind: "paper", pieces: cut(pages, "paper.pdf"), sheets: pages.flatMap((p) => p.sheets), figures: pages.flatMap((p) => p.figures.map((f) => ({ id: f.id, page: f.page, caption: f.caption, shows: f.shows, w: 600, h: 400 }))) };
const sales: Material = { id: "m2", name: "sales.csv", pages: 1, added: 0, kind: "data", pieces: [], sheets: [sheetOf("Sales", [["Region", "Product", "Sales", "Cost"], ["North", "Lamp", "10", "4"], ["South", "Lamp", "30", "9"], ["North", "Fan", "25", "11"], ["South", "Fan", "5", "1"]])!] };

const write = (book: Book, script: string) => {
  const reader = new ChalkReader();
  reader.book = book;
  const marks = reader.feed(`${script}\n`).flatMap((l) => (l.type === "mark" ? [l.mark] : []));
  return { marks, troubles: reader.troubles.map((t) => t.reason), reader };
};

test("figures, captions and tables of a page are found", () => {
  expect(paper.figures!.map((f) => [f.id, f.caption.slice(0, 9)])).toEqual([["p1_1", "Figure 1."], ["p2_1", "Figure 2."]]);
  expect(pages[0]!.text).toContain("[Figure p1_1: Figure 1. The three rings of the Zorblat pump and the seams between them.]\nIt shows:");
  expect(pages[0]!.text.match(/Figure 1\. The three rings/g)).toHaveLength(1);
  expect(pages[0]!.text).toMatch(/^# Ring Wear/);
  expect(paper.sheets!.map((s) => s.rows.length)).toEqual([expect.any(Number), 2]);
});
test("a figure is found by its name and by its printed number", () => {
  const book = new Book([paper]);
  expect(book.figure("p2_1")?.page).toBe(2);
  expect(book.figure("Figure 2")?.id).toBe("p2_1");
  expect(book.figure("Figure 12")).toBeNull();
  const { marks, troubles } = write(book, '@original p1_1 "The three rings"\n@original "Figure 1"\n@original p9_9');
  expect(marks).toMatchObject([{ kind: "picture", text: "The three rings", query: "", of: { material: "m1", figure: "p1_1", page: 1 } }]);
  expect(troubles).toEqual(["this figure is on the board already", "no such figure in the document"]);
});
test("a quotation is what really stands there, or nothing", () => {
  const book = new Book([paper]);
  expect(book.quote("copper cracked after 900 hours because it softens")).toMatchObject({ text: "Copper cracked after 900 hours because it softens", page: 2 });
  expect(book.quote("The ring life is limited by the heat at the seam, not by load")).toMatchObject({ text: "We show that ring life is limited by heat at the seam and not by load.", page: 1 });
  expect(book.quote("The pump was invented on the moon by a very clever cat")).toBeNull();
  const { marks, troubles } = write(book, '@quote "We tested with clean water only." 2\n@quote "Pumps are the best machines in the world"');
  expect(marks).toMatchObject([{ kind: "quote", text: "We tested with clean water only.", page: 2, source: "paper.pdf" }]);
  expect(troubles).toEqual(["these words do not stand in the document"]);
});
test("charts, tables and numbers are counted from the table", () => {
  const { marks, troubles } = write(new Book([sales]), '@data bar "South and North" sum Sales by Region\n@data bar "What is left" sum Sales and sum Cost by Region\n@data table "Best" Region, Product, Sales sort Sales down top 2\n@data fact "sold in the north" sum Sales where Region = North\n@data line sum Profit by Region');
  expect(marks).toMatchObject([
    { kind: "chart", form: "bar", text: "South and North", data: [{ label: "North", value: 35 }, { label: "South", value: 35 }] },
    { kind: "chart", name: "Sales", more: [{ name: "Cost", values: [15, 10] }] },
    { kind: "table", head: ["Region", "Product", "Sales"] }, { kind: "row", cells: ["South", "Lamp", "30"] }, { kind: "row", cells: ["North", "Fan", "25"] },
    { kind: "fact", text: "35", means: "sold in the north" },
  ]);
  expect(troubles[0]).toContain('There is no column "Profit"');
  expect(new Book([sales]).count("average Cost by Product")).toBe("Average Cost by Product: Lamp 6.5, Fan 6");
});
test("one bar and one row can be pointed at by their names", () => {
  const { marks, reader } = write(new Book([sales]), '@panel "All"\n@data bar "By region" sum Sales by Region\n@box North\n@data table "Best" Product, Region, Sales top 2\n@highlight Fan');
  expect(marks.filter((m) => "target" in m)).toMatchObject([{ target: "by_region.north" }]);
  expect(reader.troubles.at(-1)?.reason).toBe("nothing with that name on the board");
  const layout = new Layout({ text: (t, s) => t.length * s * 0.5, math: () => ({ w: 100, h: 40 }) } as ConstructorParameters<typeof Layout>[0]);
  const box = marks.map((m) => layout.place(m))[2]!.box, chart = layout.boxOf("by_region")!;
  expect(box.h).toBeLessThan(chart.h / 2);
});
test("a chart that was made beforehand is drawn although a panel has its name", () => {
  const made = write(new Book([sales]), '@data bar "Sales by Region" sum Sales by Region').marks;
  const reader = new ChalkReader();
  reader.feed('@panel "Sales by Region"\n');
  reader.prepare(made);
  expect(reader.feed("@ready\n")).toMatchObject([{ mark: { kind: "chart" } }]);
});
test("equal counts are no finding, and a table without a wish shows the highest", () => {
  const book = new Book([sales]);
  expect(book.draw("table", "Sales", "Product, Region, Sales")).toMatchObject({ rows: [["Lamp", "South", "30"], ["Fan", "North", "25"], ["Lamp", "North", "10"], ["Fan", "South", "5"]] });
  expect(book.draw("share", "Sales", "count by Region")).toMatch(/same number of rows.*sum Sales by/);
});
test("a figure is explained in the section that it belongs to", () => {
  const sections = [
    { title: "How the pump lifts water", goal: "The rings of the pump turn", draw: "original p1_1, then a chain" },
    { title: "Which metal lasts", goal: "Steel lasts longer than copper, hours until the first crack", draw: "a chart" },
  ];
  expect(paper.figures!.map((f) => placeOf(f, sections))).toEqual(["How the pump lifts water", "Which metal lasts"]);
});
test("a table that begins with its name takes its first row as its head", () => {
  const rows = '@row "Metal" "Hours"\n@row "Copper" "900"';
  for (const script of [`@table heat "Seam heat"\n${rows}`, `@table "Seam heat"\n${rows.replace(/" "/g, " | ").replace(/"/g, "")}`, '@table heat "Seam heat" Metal | Hours\n@row Copper | 900'])
    expect(write(new Book([]), script).marks).toMatchObject([{ kind: "table", head: ["Metal", "Hours"] }, { kind: "row", cells: ["Copper", "900"] }]);
});
test("the same diagram is not drawn twice, and slides are cited as slides", () => {
  const chart = (id: string) => `@mermaid ${id} "How the valve works"\nflowchart TD\na[Heat] --> b[Valve]\nb --> c[Flow]\n@end\n`;
  const { marks, troubles } = write(new Book([]), chart("one") + chart("two"));
  expect(marks.filter((m) => m.kind === "mermaid")).toHaveLength(1);
  expect(troubles).toEqual(["this diagram is on the board already"]);
  expect([cited(3, "talk.pptx"), cited(3, "a.pdf"), cited(undefined, "a.md")]).toEqual(["Slide 3, talk.pptx", "Page 3, a.pdf", "a.md"]);
});
test("rows without their sign are written and not read aloud", () => {
  const lines = new ChalkReader().feed("@table n | action\nn=2 | mark 4, 6, 8\n|---|---|\n| n=3 | mark 9 |\n> Now look.\n");
  expect(lines.map((l) => (l.type === "say" ? l.text : l.type === "mark" && l.mark.kind === "row" ? l.mark.cells : l.type))).toEqual(["mark", ["n=2", "mark 4, 6, 8"], ["n=3", "mark 9"], "Now look."]);
});
test("names that a search leaves out come with their sentence and page", () => {
  const mill: Material = { id: "m9", name: "mill.pdf", pages: 9, added: 0, kind: "paper", pieces: [
    { text: "# Chapter 4. The Salt filter\nThe mill is old. The salt filter was rebuilt in 1921.", page: 7, vector: [] }, { text: "## The Night valve\nThe night valve was rebuilt in 1935.", page: 11, vector: [] }] } as unknown as Material;
  const book = new Book([mill]);
  expect(book.rest("")).toBe("(page 7) Chapter 4. The Salt filter. The mill is old. The salt filter was rebuilt in 1921.\n(page 11) The Night valve. The night valve was rebuilt in 1935.");
  const long = { ...mill, pieces: Array.from({ length: 10 }, (_, i) => ({ text: `# Chapter ${i + 1}\nPart ${i + 1} was rebuilt in ${1900 + i}. ${"The mill is old. ".repeat(30)}`, page: i + 1, vector: [] })) } as unknown as Material;
  const all = new Book([long]).rest("", 2000);
  expect(all.length).toBeLessThanOrEqual(2000);
  for (let i = 0; i < 10; i++) expect(all).toContain(`(page ${i + 1}) Chapter ${i + 1}. Part ${i + 1} was rebuilt in ${1900 + i}.`);
});
test("the charts that are suggested can all be drawn", () => {
  const book = new Book([sales]);
  const lines = book.views().split("\n").filter((l) => l.startsWith("@data"));
  expect(lines.length).toBeGreaterThan(4);
  const { marks, troubles } = write(book, lines.join("\n"));
  expect(troubles).toEqual([]);
  expect(marks.filter((m) => m.kind === "chart" || m.kind === "table")).toHaveLength(lines.length);
});
test("rows that a model types below a question to the table are neither heard nor drawn", () => {
  const reader = new ChalkReader();
  reader.book = new Book([sales]);
  const script = '@data chart "By region" sum Sales by Region\nNorth | 99\nSouth | 98\n@end\n> Look at this.\n@data table "Best sales"\nRegion | Product | Sales\nNorth | Fan | 77\n@end\n> And now?\n@data table "All"\n> Good.\n';
  const lines = reader.feed(script);
  expect(lines.map((l) => (l.type === "say" ? l.text : l.type === "mark" ? l.mark.kind : l.type))).toEqual(["chart", "Look at this.", "table", "row", "row", "row", "row", "And now?", "table", "row", "row", "row", "row", "Good."]);
  expect(lines[3]).toMatchObject({ mark: { cells: ["South", "Lamp", "30"] } });
  expect(reader.feed('@fact "₹13,86,650" "sales in Kochi"\n')).toMatchObject([{ mark: { text: "₹13.87 lakh" } }]);
});
test("everything finds its place on the board", () => {
  const book = new Book([paper, sales]);
  const { marks } = write(book, '@panel "All"\n@quote "We tested with clean water only."\n@data bar "Two" sum Sales and sum Cost by Region\n@data line "Lines" sum Sales by Region split Product\n@data dots "Dots" Sales with Cost\n@data share "Parts" sum Sales by Product\n@original p1_1');
  const layout = new Layout({ text: (t, s) => t.length * s * 0.5, math: () => ({ w: 100, h: 40 }) } as ConstructorParameters<typeof Layout>[0]);
  const drawn = marks.map((m: Mark) => layout.place(m));
  expect(drawn.every((d) => d && d.box.w > 0 && d.box.h > 0)).toBe(true);
  const numbers = drawn.flatMap((d) => d!.items).flatMap((i) => ("points" in i ? i.points.flat() : [])).filter((n) => !Number.isFinite(n));
  expect(numbers).toEqual([]);
});
test("pictures in Word and on slides become figures, with their captions", async () => {
  const word = await openFile(new Blob([await file("figures.docx")]), "figures.docx");
  expect(word.figures).toMatchObject([{ id: "p1_1", page: 1, caption: "Figure 1: The valve" }]);
  expect(word.pages[0]!.text).toContain("[Figure p1_1: Figure 1: The valve]");
  const slides = await openFile(new Blob([await file("figures.pptx")]), "figures.pptx");
  expect(slides.kind).toBe("slides");
  expect(slides.figures.map((f) => f.id)).toEqual(["p2_2"]);
});
