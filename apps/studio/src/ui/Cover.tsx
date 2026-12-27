import { useEffect, useRef } from "react";
import { drawPanel, panelsOf } from "../board/panels";
import { fontsReady } from "../board/measure";
import type { Lesson } from "../live/store";

/** A dab of colour over everything that is written in one part of a drawing. */
export function cover(svg: SVGSVGElement, id: string) {
  // A thing in a mermaid diagram is named `diagram.thing`.
  const [chart, thing] = id.split(".");
  const words = [...svg.querySelectorAll<SVGGElement>(thing ? `[data-mark="${CSS.escape(chart!)}"] [data-part="${CSS.escape(thing)}"] text` : `[data-mark="${CSS.escape(id)}"] text`)];
  const to = svg.getScreenCTM()?.inverse();
  if (!words.length || !to) return;
  const boxes = words.map((w) => { const b = w.getBoundingClientRect(); const [p, q] = [new DOMPoint(b.left, b.top).matrixTransform(to), new DOMPoint(b.right, b.bottom).matrixTransform(to)]; return [p.x, p.y, q.x, q.y] as const; });
  const [x, y, r, b] = [Math.min(...boxes.map((n) => n[0])) - 14, Math.min(...boxes.map((n) => n[1])) - 5, Math.max(...boxes.map((n) => n[2])) + 14, Math.max(...boxes.map((n) => n[3])) + 5];
  const [w, h] = [r - x, b - y];
  const make = (name: string, all: Record<string, string | number>, into: Element) => { const e = document.createElementNS("http://www.w3.org/2000/svg", name); for (const [k, v] of Object.entries(all)) e.setAttribute(k, String(v)); return into.appendChild(e); };
  const g = make("g", { class: "covered" }, svg.querySelector("g") ?? svg);
  // One quick stroke with a wide brush, not quite straight.
  make("path", { d: `M${x} ${y + h * 0.16}C${x + w * 0.3} ${y - h * 0.08} ${x + w * 0.7} ${y + h * 0.1} ${r} ${y + h * 0.02}L${r + 5} ${y + h * 0.4}L${r - 2} ${b - h * 0.04}C${x + w * 0.65} ${b + h * 0.08} ${x + w * 0.3} ${b - h * 0.08} ${x + 3} ${b}L${x - 5} ${y + h * 0.55}Z`, fill: "#f2b63c" }, g);
  const t = make("text", { x: x + w / 2, y: y + h / 2 + 12, "text-anchor": "middle", "font-size": 34, "font-weight": 700, fill: "#14201d" }, g);
  t.textContent = "?";
}

/** A still picture of one panel. It is drawn when it comes near the window. `hide` is the part whose words are covered. */
export function Cover({ lesson, panel, part, hide, className = "" }: { lesson: Lesson; panel?: number; part?: boolean; hide?: string | undefined; className?: string }) {
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    let gone = false;
    const see = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting) return;
      see.disconnect();
      void fontsReady().then(() => {
        if (gone || !svg.current) return;
        const all = panelsOf(lesson);
        const at = panel ?? all.find((p) => p.drawn)?.panel ?? all[0]?.panel;
        if (at !== undefined) void drawPanel(svg.current, lesson, at, part).then(() => { if (hide && !gone && svg.current) cover(svg.current, hide); });
      });
    }, { rootMargin: "300px" });
    see.observe(svg.current!);
    return () => { gone = true; see.disconnect(); };
  }, [lesson, panel, part, hide]);
  return <svg ref={svg} aria-hidden className={`picture pointer-events-none size-full ${className}`} />;
}
