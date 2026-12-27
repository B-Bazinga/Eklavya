import type { Measure } from "@eklavya/engine";
import { doodlesReady } from "./doodles";
import katex from "katex";
import "katex/dist/katex.min.css";

let output: "html" | "mathml" = "html";
/** Formulas that need no style sheet and no fonts, for files that leave the app. */
export function asMathML<T>(f: () => T): T { output = "mathml"; try { return f(); } finally { output = "html"; } }
export const renderMath = (tex: string) => katex.renderToString(tex, { throwOnError: false, displayMode: false, output, strict: false, trust: false });

/** Measures with the real fonts. Call after they are loaded. */
export function createMeasure(): Measure {
  const ctx = document.createElement("canvas").getContext("2d")!;
  const family = getComputedStyle(document.documentElement).getPropertyValue("--hand").replace(/var\(--indic\)/, getComputedStyle(document.documentElement).getPropertyValue("--indic"));
  const seen = new Map<string, number>();
  return {
    text(text, size, bold) {
      const key = `${bold ? 1 : 0}${text}`;
      let w = seen.get(key);
      if (w === undefined) {
        ctx.font = `${bold ? 700 : 400} 100px ${family}`;
        w = ctx.measureText(text).width / 100;
        seen.set(key, w);
      }
      return w * size;
    },
    math(tex) {
      const probe = document.createElement("div");
      probe.className = "board";
      probe.style.cssText = "position:absolute;left:-9999px;top:0;width:auto;height:auto;inset:auto auto auto -9999px";
      probe.innerHTML = `<span style="display:inline-block">${renderMath(tex)}</span>`;
      document.body.append(probe);
      const r = probe.firstElementChild!.getBoundingClientRect();
      probe.remove();
      return { w: Math.max(10, r.width), h: Math.max(34, r.height) };
    },
  };
}

export const fontsReady = () =>
  Promise.all([
    doodlesReady(),
    document.fonts.load("400 27px Kalam", "Aक"),
    document.fonts.load("700 27px Kalam", "Aक"),
    document.fonts.load('400 18px "Anek Latin Variable"', "A"),
  ]);
