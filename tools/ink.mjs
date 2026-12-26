// Traces black ink on white into one vector path, which then takes the colour of the page.
// node tools/ink.mjs in.jpg out.svg [threshold %] [smallest speck] ; needs ImageMagick and the package "potrace".
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const { Potrace } = createRequire(process.env.INK_MODULES ? join(process.env.INK_MODULES, "x.js") : import.meta.url)("potrace");
const [input, output, threshold = "50", speck = "12"] = process.argv.slice(2);
const png = join(mkdtempSync(join(tmpdir(), "ink-")), "in.png");
execFileSync("magick", [input, "-colorspace", "Gray", "-resize", "250%", "-blur", "0x1", "-threshold", `${threshold}%`, "-bordercolor", "white", "-border", "8", "-trim", "+repage", "-bordercolor", "white", "-border", "4", png]);
const p = new Potrace({ turdSize: +speck, optTolerance: 0.6, alphaMax: 1.1 });
p.loadImage(png, (error) => {
  if (error) throw error;
  const svg = p.getSVG();
  const [, w, h] = svg.match(/width="(\d+)" height="(\d+)"/);
  const d = svg.match(/ d="([^"]+)"/)[1].replace(/(\d+)\.(\d)\d*/g, "$1.$2").replace(/\.0\b/g, "").replace(/\s*,\s*/g, " ").replace(/\s+/g, " ");
  writeFileSync(output, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><path fill-rule="evenodd" d="${d}"/></svg>`);
  console.log(output, `${w}x${h}`, `${Math.round(d.length / 1024)} kB`);
});
