import type { Drawn, Mark } from "@eklavya/engine";
import { addBadges } from "./badges";

type Chart = Extract<Mark, { kind: "mermaid" }>;

/** Mermaid is loaded when the first lesson begins, not with the page. */
let loading: Promise<typeof import("mermaid").default> | null = null;
export const loadMermaid = () => (loading ??= import("mermaid").then(({ default: m }) => {
  const css = getComputedStyle(document.documentElement);
  // It measures the letters with the fonts of the page. How everything looks is in styles.css.
  const fontFamily = css.getPropertyValue("--ui").replace(/var\(--indic\)/, css.getPropertyValue("--indic"));
  m.initialize({ securityLevel: "strict", fontFamily, themeVariables: { fontFamily, fontSize: "18px" }, flowchart: { nodeSpacing: 36, rankSpacing: 44, padding: 14, wrappingWidth: 190 } });
  return m;
}).catch((e) => { loading = null; throw e; }));

let count = 0;

async function once(source: string, chart: Chart): Promise<Drawn> {
  const m = await loadMermaid();
  await document.fonts.ready;
  const { svg } = await m.render(`mm${Date.now().toString(36)}${++count}`, source);
  const host = document.createElement("div");
  host.className = "board";
  host.style.cssText = "position:absolute;inset:auto;left:-9999px;top:0;width:auto;height:auto;visibility:hidden";
  // Mermaid has cleaned it. What could still run is taken out once more, because it is stored with the lesson.
  const el = clean(svg);
  const [vx, vy, vw, vh] = (el.getAttribute("viewBox") ?? "0 0 300 200").split(/[\s,]+/).map(Number) as [number, number, number, number];
  // Room for the signs at the corners.
  const edge = chart.parts.length ? 10 : 0, w = vw + 2 * edge, h = vh + 2 * edge;
  el.setAttribute("viewBox", `${vx - edge} ${vy - edge} ${w} ${h}`);
  el.setAttribute("width", String(w));
  el.setAttribute("height", String(h));
  el.style.maxWidth = "none";
  host.append(el);
  document.body.append(host);
  try {
    const origin = el.getBoundingClientRect();
    const parts: Drawn["parts"] = {};
    for (const g of el.querySelectorAll<SVGGElement>(".nodes [data-id]")) {
      const id = g.dataset.id!;
      if (!chart.parts.some((p) => p.id === id)) continue;
      g.setAttribute("data-part", id);
      // The shape, not the words, which may be wider in some scripts.
      const r = (g.firstElementChild ?? g).getBoundingClientRect();
      parts[id] = { x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height };
    }
    addBadges(el, chart.parts);
    // Each arrow gets to know its ends, so that it can appear with them.
    for (const e of el.querySelectorAll<SVGGElement>(".edgePaths [data-id], .edgeLabels [data-id]")) {
      const l = chart.links.find((k) => e.dataset.id!.startsWith(`L_${k.from}_${k.to}_`));
      if (l) { e.setAttribute("data-from", l.from); e.setAttribute("data-to", l.to); }
    }
    return { svg: new XMLSerializer().serializeToString(el), w, h, parts };
  } finally {
    host.remove();
  }
}

/** The picture without anything that could run. It may come from a lesson that somebody restored from a file. */
export function clean(svg: string): SVGSVGElement {
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  const el = document.importNode(doc.documentElement, true) as unknown as SVGSVGElement;
  for (const x of el.querySelectorAll("script,iframe,object,embed,foreignObject,a,image,use,animate,set")) x.remove();
  for (const x of [el, ...el.querySelectorAll("*")]) for (const a of [...x.attributes]) if (/^on/i.test(a.name) || /javascript:/i.test(a.value)) x.removeAttribute(a.name);
  return el;
}

/** Draws a diagram, lying down when it would be a tower. null: mermaid does not understand it. */
export async function drawMermaid(chart: Chart): Promise<Drawn | null> {
  try {
    const d = await once(chart.source, chart);
    const now = /^flowchart (TD|LR)/.exec(chart.source)?.[1];
    const groups = /^subgraph /m.test(chart.source);
    if (!now || (now === "TD" || groups ? d.h < 640 : d.w < 1200)) return d;
    const other = await once(chart.source.replace(/^flowchart \w+/, `flowchart ${now === "TD" ? "LR" : "TD"}`), chart).catch(() => null);
    const size = (x: Drawn) => Math.min(1, 1640 / x.w, 800 / x.h);
    return other && (size(other) > size(d) + 0.05 || (groups && other.h < d.h * 0.7)) ? other : d;
  } catch {
    return null;
  }
}

/** Draws every diagram that has no picture yet. What cannot be drawn is left out. */
export async function drawAll(marks: Mark[]): Promise<void> {
  await Promise.all(marks.map(async (m) => { if (m.kind === "mermaid" && !m.drawn) { const d = await drawMermaid(m); if (d) m.drawn = d; } }));
}

/** A diagram as a picture of its own, for other programs. */
export function chartPicture(d: Drawn): string {
  const css = getComputedStyle(document.documentElement);
  const vars = ["ground", "raised", "ink", "ink-2", "line", "peacock", "leaf", "turmeric", "sindoor", "jamun"].map((v) => `--${v}:${css.getPropertyValue(`--${v}`)}`).join(";");
  const rules = [...document.styleSheets].flatMap((s) => [...s.cssRules]).map((r) => r.cssText).filter((t) => t.includes(".mermaid")).join("");
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(d.svg.replace(/>/, `><style>:root{${vars};--ui:sans-serif}${rules.replace(/</g, "")}</style>`))}`;
}
