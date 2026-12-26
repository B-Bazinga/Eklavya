// Turns one sentence in eleven languages into outlines of its letters, in the order they are read,
// so that the page can change one script into another. Needs "harfbuzzjs" and "wawoff2" (SHAPE_MODULES).
// SHAPE_MODULES=…/node_modules node tools/sentences.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const modules = process.env.SHAPE_MODULES;
const hb = await import(pathToFileURL(join(modules, "harfbuzzjs/dist/index.mjs")));
const { decompress } = createRequire(import.meta.url)(join(modules, "wawoff2"));
const FONTS = "apps/studio/node_modules/@fontsource";

const SENTENCES = [
  ["en", "English", "No question is too small to ask.", "rozha"], ["hi", "हिन्दी", "कोई सवाल छोटा नहीं होता।", "rozha-devanagari"], ["ta", "தமிழ்", "எந்தக் கேள்வியும் சிறியதல்ல.", "tamil"],
  ["bn", "বাংলা", "কোনো প্রশ্নই ছোট নয়।", "bengali"], ["te", "తెలుగు", "ఏ ప్రశ్నా చిన్నది కాదు.", "telugu"], ["gu", "ગુજરાતી", "કોઈ સવાલ નાનો નથી.", "gujarati"], ["kn", "ಕನ್ನಡ", "ಯಾವ ಪ್ರಶ್ನೆಯೂ ಚಿಕ್ಕದಲ್ಲ.", "kannada"],
  ["ml", "മലയാളം", "ഒരു ചോദ്യവും ചെറുതല്ല.", "malayalam"], ["mr", "मराठी", "कोणताही प्रश्न लहान नसतो.", "rozha-devanagari"], ["pa", "ਪੰਜਾਬੀ", "ਕੋਈ ਸਵਾਲ ਛੋਟਾ ਨਹੀਂ ਹੁੰਦਾ।", "gurmukhi"], ["or", "ଓଡ଼ିଆ", "କୌଣସି ପ୍ରଶ୍ନ ଛୋଟ ନୁହେଁ।", "oriya"],
];
const SHAPES = [["wide", 1200, 330, 2], ["narrow", 600, 470, 4]];
const LEAD = 1.34;

const load = async (file, weight) => {
  const font = new hb.Font(new hb.Face(new hb.Blob(new Uint8Array(await decompress(readFileSync(file))).buffer)));
  if (weight) font.setVariations([hb.Variation.fromString(`wght=${weight}`)]);
  return { font, upem: font.face.upem, has: new Set(font.face.collectUnicodes()) };
};
const latin = await load(`${FONTS}/rozha-one/files/rozha-one-latin-400-normal.woff2`);
const fonts = { rozha: latin, "rozha-devanagari": await load(`${FONTS}/rozha-one/files/rozha-one-devanagari-400-normal.woff2`) };

/** One word as letters: outline and place, at a size of 1. */
function word(text, main) {
  const letters = [];
  let x = 0;
  for (const part of text.match(/[.?!]+|[^.?!]+/g)) {
    const f = [...part].every((c) => main.has.has(c.codePointAt(0)) || c === "\u200d" || c === "\u200c") ? main : latin;
    const buffer = new hb.Buffer();
    buffer.addText(part);
    buffer.guessSegmentProperties();
    hb.shape(f.font, buffer);
    const [infos, places] = [buffer.getGlyphInfos(), buffer.getGlyphPositions()];
    infos.forEach((g, i) => {
      if (!g.codepoint) throw new Error(`No letter for ${text}`);
      const p = places[i];
      const cluster = `${part}${g.cluster}`;
      let at = letters.at(-1);
      if (at?.cluster !== cluster) letters.push((at = { cluster, x, parts: [] }));
      at.parts.push({ d: f.font.glyphToPath(g.codepoint), dx: x + p.xOffset / f.upem - at.x, dy: -p.yOffset / f.upem, k: 1 / f.upem });
      x += p.xAdvance / f.upem;
    });
  }
  return { letters, w: x };
}

/** The outline at a size, moved, with y going down. */
const outline = (parts, size) => parts.map(({ d, dx, dy, k }) => {
  let i = 0;
  return d.replace(/-?\d+(\.\d+)?/g, (n) => { const v = i++ % 2 ? (dy - n * k) * size : (dx + n * k) * size; return ` ${Math.round(v * 10) / 10}`; }).replace(/,/g, "").replace(/([A-Z]) /g, "$1");
}).join("");

function lines(words, count, space) {
  let best = null;
  const cuts = (from, left, made) => {
    if (left === 1) { made = [...made, words.slice(from)]; } else { for (let to = from + 1; to <= words.length - left + 1; to++) cuts(to, left - 1, [...made, words.slice(from, to)]); return; }
    const w = Math.max(...made.map((l) => l.reduce((a, x) => a + x.w, 0) + space * (l.length - 1)));
    if (!best || w < best.w) best = { w, made };
  };
  if (count <= words.length) cuts(0, count, []);
  return best;
}

const out = [];
for (const [lang, name, text, font] of SENTENCES) {
  const f = (fonts[font] ??= await load(`${FONTS}-variable/noto-serif-${font}/files/noto-serif-${font}-${font}-wght-normal.woff2`, 850));
  const words = text.split(" ").map((w) => word(w, f));
  const space = 0.26;
  const shapes = SHAPES.map(([key, W, H, most]) => {
    let best = null;
    for (let n = 1; n <= most; n++) {
      const l = lines(words, n, space);
      if (!l) continue;
      const size = Math.min(W / l.w, H / (n * LEAD));
      if (!best || size > best.size) best = { size, made: l.made, n };
    }
    const { size, made, n } = best;
    const top = (H - n * LEAD * size) / 2;
    return [key, { k: Math.round(size * 10) / 1000, at: made.flatMap((line, i) => {
      let x = (W - (line.reduce((a, w) => a + w.w, 0) + space * (line.length - 1)) * size) / 2;
      return line.flatMap((w) => { const at = x; x += (w.w + space) * size; return w.letters.map((l) => [Math.round(at + l.x * size), Math.round(top + (i + 0.8) * LEAD * size)]); });
    }) }];
  });
  // The outlines have a size of 100; each arrangement says how large it needs them.
  out.push({ lang, name, text, letters: words.flatMap((w) => w.letters.map((l) => outline(l.parts, 100))), ...Object.fromEntries(shapes) });
}
writeFileSync("apps/studio/public/ink/sentences.json", JSON.stringify(out));
console.log(out.map((o) => `${o.lang} ${o.letters.length}`).join(", "));
