import type { Box } from "@eklavya/engine";

export const asData = async (url: string) => {
  const blob = await (await fetch(url)).blob();
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
};

export const inSheets = () => [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules].map((rule) => ({ rule, base: sheet.href ?? location.href })));

/** The fonts that are in use on this page, as rules that need no other file. */
export async function fontRules(wanted: (family: string) => boolean = () => true): Promise<string> {
  const plain = (range: string) => range.replace(/\s/g, "").toUpperCase();
  const loaded = new Set([...document.fonts].filter((f) => f.status === "loaded").map((f) => `${f.family.replace(/["']/g, "")}|${f.weight}|${plain(f.unicodeRange)}`));
  const out: string[] = [];
  for (const { rule, base } of inSheets()) {
    if (!(rule instanceof CSSFontFaceRule)) continue;
    const s = rule.style;
    const family = s.getPropertyValue("font-family").replace(/["']/g, "");
    const range = s.getPropertyValue("unicode-range") || "U+0-10FFFF";
    const weight = s.getPropertyValue("font-weight") || "normal";
    const url = /url\(["']?([^"')]+\.woff2[^"')]*)["']?\)/.exec(s.getPropertyValue("src"))?.[1];
    if (url && wanted(family) && loaded.has(`${family}|${weight}|${plain(range)}`)) out.push(`@font-face{font-family:"${family}";font-weight:${weight};font-style:${s.getPropertyValue("font-style") || "normal"};unicode-range:${range};src:url(${await asData(new URL(url, base).href)})}`);
  }
  return out.join("");
}

/** The colours and fonts that drawings use, as they are at this element. */
export const boardVars = (at: Element) => { const css = getComputedStyle(at); return ["ground", "raised", "ink", "ink-2", "line", "peacock", "leaf", "turmeric", "sindoor", "jamun", "hand", "ui", "indic"].map((v) => `--${v}:${css.getPropertyValue(`--${v}`)}`).join(";"); };

/** A picture stands alone, so styles, colours and fonts have to go into it. */
export async function boardPicture(root: SVGGElement, box: Box, air = 60): Promise<Blob> {
  const fonts = await fontRules();
  const rules = inSheets().filter(({ rule }) => !(rule instanceof CSSFontFaceRule) && /katex|\.board|\.mermaid/.test(rule.cssText)).map(({ rule }) => rule.cssText);
  const vars = boardVars(document.documentElement);
  const [w, h] = [box.w + air * 2, box.h + air * 2];
  const copy = root.cloneNode(true) as SVGGElement;
  copy.removeAttribute("transform");
  const text = new XMLSerializer().serializeToString(copy);
  const style = `:root{${vars}}${fonts}${rules.join("")}`.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" class="board" width="${w}" height="${h}" viewBox="${box.x - air} ${box.y - air} ${w} ${h}"><style>${style}</style><rect x="${box.x - air}" y="${box.y - air}" width="${w}" height="${h}" style="fill:var(--ground)"/>${text}</svg>`;
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  const k = Math.min(2, 8000 / Math.max(w, h));
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [Math.round(w * k), Math.round(h * k)];
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("No picture"))), "image/png"));
}
