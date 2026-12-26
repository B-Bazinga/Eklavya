// Cuts the drawn sheets into pictograms and traces them into one file for the board.
// node tools/doodles.mjs ; needs ImageMagick and the package "potrace" (see tools/ink.mjs).
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DOODLES } from "../packages/engine/src/board/doodles.ts";

const dir = mkdtempSync(join(tmpdir(), "doodles-"));
const out = {};
for (const [sheet, names] of Object.entries(DOODLES)) {
  const file = `design/assets/raw/doodles-${sheet}-1.jpg`;
  const [w, h] = execFileSync("magick", ["identify", "-format", "%w %h", file]).toString().split(" ").map(Number);
  names.forEach((name, i) => {
    const [x, y] = [Math.round((i % 5) * w / 5), Math.round(Math.floor(i / 5) * h / 4)];
    const cell = join(dir, `${name}.png`);
    const svg = join(dir, `${name}.svg`);
    execFileSync("magick", [file, "-crop", `${Math.round(w / 5)}x${Math.round(h / 4)}+${x}+${y}`, "+repage", cell]);
    execFileSync("node", ["tools/ink.mjs", cell, svg, "56", "10"]);
    const s = readFileSync(svg, "utf8");
    const [, W, H] = s.match(/viewBox="0 0 (\d+) (\d+)"/).map(Number);
    // Into a field of 300, in whole numbers: a pictogram is never shown larger than that.
    const k = 300 / Math.max(W, H);
    const d = s.match(/ d="([^"]+)"/)[1].replace(/-?\d+(\.\d+)?/g, (n) => String(Math.round(n * k)));
    out[name] = [Math.round(W * k), Math.round(H * k), d];
  });
}
writeFileSync("apps/studio/public/ink/doodles.json", JSON.stringify(out));
console.log(Object.keys(out).length, "pictograms");
