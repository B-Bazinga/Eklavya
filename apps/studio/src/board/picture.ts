import type { Box } from "@eklavya/engine";

const asData = async (url: string) => {
  const blob = await (await fetch(url)).blob();
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
};

/** A picture stands alone, so styles, colours and fonts have to go into it. */
export async function boardPicture(root: SVGGElement, box: Box): Promise<Blob> {
  const loaded = new Set([...document.fonts].filter((f) => f.status === "loaded").map((f) => `${f.family.replace(/["']/g, "")}|${f.weight}|${f.unicodeRange}`));
  const fonts: string[] = [];
  const rules: string[] = [];
  for (const sheet of document.styleSheets) {
    for (const rule of sheet.cssRules) {
      if (rule instanceof CSSFontFaceRule) {
        const s = rule.style;
        const family = s.getPropertyValue("font-family").replace(/["']/g, "");
        const range = s.getPropertyValue("unicode-range") || "U+0-10FFFF";
        const weight = s.getPropertyValue("font-weight") || "normal";
        const match = [...loaded].some((l) => l.startsWith(`${family}|`) && l.split("|")[1] === weight && l.split("|")[2]!.replace(/\s/g, "").toUpperCase() === range.replace(/\s/g, "").toUpperCase());
        const url = /url\(["']?([^"')]+\.woff2[^"')]*)["']?\)/.exec(s.getPropertyValue("src"))?.[1];
        if (match && url) fonts.push(`@font-face{font-family:"${family}";font-weight:${weight};font-style:${s.getPropertyValue("font-style") || "normal"};unicode-range:${range};src:url(${await asData(new URL(url, sheet.href ?? location.href).href)})}`);
      } else if (/katex|\.board/.test(rule.cssText)) rules.push(rule.cssText);
    }
  }
  const css = getComputedStyle(document.documentElement);
  const vars = ["ground", "ink", "ink-2", "line", "peacock", "leaf", "turmeric", "sindoor", "jamun", "hand", "ui", "indic"].map((v) => `--${v}:${css.getPropertyValue(`--${v}`)}`).join(";");
  const [w, h] = [box.w + 120, box.h + 120];
  const copy = root.cloneNode(true) as SVGGElement;
  copy.removeAttribute("transform");
  const text = new XMLSerializer().serializeToString(copy);
  const style = `:root{${vars}}${fonts.join("")}${rules.join("")}`.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" class="board" width="${w}" height="${h}" viewBox="${box.x - 60} ${box.y - 60} ${w} ${h}"><style>${style}</style><rect x="${box.x - 60}" y="${box.y - 60}" width="${w}" height="${h}" style="fill:var(--ground)"/>${text}</svg>`;
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  const k = Math.min(2, 8000 / Math.max(w, h));
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [Math.round(w * k), Math.round(h * k)];
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("No picture"))), "image/png"));
}
