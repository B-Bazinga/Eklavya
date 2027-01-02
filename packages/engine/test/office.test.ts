import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";
import { cut, openFile, type FileTrouble } from "../src";

const open = async (name: string) => openFile(new Blob([await readFile(new URL(`files/${name}`, import.meta.url))]), name);
const text = async (name: string) => (await open(name)).pages.map((p) => p.text).join("\n--\n");
const why = (name: string) => open(name).then(() => "opened", (e: FileTrouble) => e.kind);

test("Word: headings, lists, tables, pages and Hindi", async () => {
  const { pages, pictures } = await open("word.docx");
  expect(pages).toHaveLength(2);
  expect(pages[0]!.text).toBe("# The Zorblat Pump\n\n# How it works\n\nIt lifts water 42 metres with three hollow copper rings & a belt.\n\n- Fill the ring\n\nRing | Hours\nCopper | 900\nSteel | 7000");
  expect(pages[1]!.text).toContain("यह पंप पुणे में 1987 में बना।");
  expect(pictures).toHaveLength(0);
});
test("a scan in Word gives its picture, to be read by eye", async () => {
  const { pages, pictures } = await open("scanned.docx");
  expect([pages.length, pictures.length]).toEqual([0, 1]);
});
test("Excel: every sheet, dates, percent, formulas, and the head of the table in each piece", async () => {
  const { pages, long } = await open("excel.xlsx");
  expect(pages).toHaveLength(2);
  expect(pages[0]!.text).toContain("# Sales\n\nMonth report\n\nA table with 60 rows. Its columns: Date, Item, Price, Share");
  expect(pages[0]!.text).toContain("2026-01-02 | Lamp 1 | 20.5 | 25%");
  expect(pages[1]!.text).toContain("All | =SUM(Sales!C3:C62)\nOK | yes");
  expect(long).toBe(false);
  const rows = cut(pages, "x").filter((p) => p.text.includes("Lamp"));
  expect(rows.length).toBeGreaterThan(1);
  for (const p of rows) expect(p.text).toContain("Date | Item | Price | Share");
});
test("PowerPoint: slides in order, tables and the notes of the speaker", async () => {
  const { pages } = await open("slides.pptx");
  expect(pages[0]!.text).toBe("# Tides\n\nThe moon pulls the sea.\n\nTwo high tides a day.\n\nNotes of the speaker: Ask who has seen low tide.");
  expect(pages[1]!.text).toBe("# Heights\n\nPlace | Metres\nKhambhat | 11");
});
test("OpenDocument and books", async () => {
  expect(await text("open.odt")).toBe("# Salt\n\nSalt melts at 801 degrees.");
  expect(await text("open.ods")).toContain("Tree | Age\nBanyan | 250");
  expect(await text("book.epub")).toBe("# One\n\nA whale & a boat.\n--\n# Two\n\nThe storm.");
});
test("text of every kind, however it was written", async () => {
  expect(await text("note.rtf")).toBe("Glass\n\nGlass is café sand, ₹5 a kilo.");
  expect(await text("page.html")).toBe("# Rust\n\nIron and water.");
  expect(await text("notes.md")).toContain("सेब नीचे गिरता है।");
  expect(await text("wide.txt")).toBe("Sound travels 343 metres a second.");
  expect(await text("old.txt")).toBe("A café in Zürich.");
  expect(await text("list.csv")).toContain("City | Rain\nCherrapunji; Meghalaya | 11777\nJaisalmer | 209");
  expect(await text("code.ipynb")).toBe("# Loops\n\nCode:\nfor i in range(3):\n  print(i)");
});
test("what cannot be opened says why", async () => {
  expect(await why("old.doc")).toBe("old");
  expect(await why("program.bin")).toBe("file");
  expect(await why("broken.docx")).toBe("file");
  expect(await why("other.zip")).toBe("file");
  expect((await open("empty.txt")).pages).toHaveLength(0);
});
