import { useEffect, useRef, useState } from "react";
import type { Caption as Line, Classroom } from "../live/classroom";

/** The sentence being said. Words that were spoken are in ink, coming ones in grey. */
export function Caption({ room }: { room: Classroom }) {
  const [line, setLine] = useState<Line | null>(null);
  const words = useRef<HTMLSpanElement[]>([]);
  useEffect(() => {
    let frame = 0;
    const loop = () => {
      frame = requestAnimationFrame(loop);
      const c = room.caption;
      setLine(c);
      if (!c) return;
      const p = (room.speaker.now() - c.start) / Math.max(0.1, c.end - c.start);
      const total = c.text.length;
      let at = 0;
      for (const w of words.current) {
        if (!w) continue;
        w.style.color = c.by === "student" || at / total <= p ? "var(--ink)" : "var(--ink-2)";
        at += w.textContent!.length + 1;
      }
    };
    loop();
    return () => cancelAnimationFrame(frame);
  }, [room]);
  if (!line) return null;
  words.current = [];
  return (
    <p aria-live="polite" className="max-w-[min(46rem,92vw)] rounded-2xl bg-ground/90 px-4 py-1 text-center text-[20px] leading-[1.45] text-balance max-sm:text-[17px]">
      {line.text.split(" ").map((w, i) => (
        <span key={`${line.start}-${i}`} ref={(el) => { if (el) words.current[i] = el; }} className="text-ink-2 transition-colors duration-150">{w} </span>
      ))}
    </p>
  );
}
