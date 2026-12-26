import { useEffect, useRef } from "react";
import { drawPanel, panelsOf } from "../board/panels";
import { fontsReady } from "../board/measure";
import type { Lesson } from "../live/store";

/** A still picture of one panel. It is drawn when it comes near the window. */
export function Cover({ lesson, panel, part, className = "" }: { lesson: Lesson; panel?: number; part?: boolean; className?: string }) {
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
        if (at !== undefined) void drawPanel(svg.current, lesson, at, part);
      });
    }, { rootMargin: "300px" });
    see.observe(svg.current!);
    return () => { gone = true; see.disconnect(); };
  }, [lesson, panel, part]);
  return <svg ref={svg} aria-hidden className={`picture pointer-events-none size-full ${className}`} />;
}
