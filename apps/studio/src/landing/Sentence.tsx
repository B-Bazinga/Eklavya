import gsap from "gsap";
import { MorphSVGPlugin } from "gsap/MorphSVGPlugin";
import { useCallback, useEffect, useRef, useState } from "react";

gsap.registerPlugin(MorphSVGPlugin);
type Arrangement = { k: number; at: [x: number, y: number][] };
type Sentence = { lang: string; name: string; text: string; letters: string[]; wide: Arrangement; narrow: Arrangement };
const SIZE = { wide: [1200, 330], narrow: [600, 470] } as const;
const STAY = 2600;

/**
 * One sentence that turns from script to script. Every letter becomes a letter
 * of the next language; where there are fewer, several of them become the same one.
 */
export function Morphing() {
  const svg = useRef<SVGSVGElement>(null);
  const [all, setAll] = useState<Sentence[]>([]);
  const [at, setAt] = useState(0);
  const [narrow, setNarrow] = useState(() => matchMedia("(max-width: 767px)").matches);
  const shown = useRef<{ i: number; narrow: boolean } | null>(null);
  const moving = useRef<gsap.core.Timeline | null>(null);
  /** Somebody chose a language, so it stays longer. */
  const chosen = useRef(0);

  useEffect(() => {
    let gone = false;
    void fetch("/ink/sentences.json").then((r) => r.json()).then((s: Sentence[]) => { if (!gone) setAll(s); }, () => {});
    const q = matchMedia("(max-width: 767px)");
    const change = () => setNarrow(q.matches);
    q.addEventListener("change", change);
    return () => { gone = true; q.removeEventListener("change", change); };
  }, []);

  const show = useCallback((i: number) => {
    const s = all[i];
    if (!s || !svg.current) return;
    const { k, at: places } = s[narrow ? "narrow" : "wide"];
    const slots = [...svg.current.children] as SVGPathElement[];
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const still = !shown.current || shown.current.narrow !== narrow || calm;
    shown.current = { i, narrow };
    moving.current?.progress(1).kill();
    const t = gsap.timeline();
    slots.forEach((slot, n) => {
      const j = Math.floor((n * s.letters.length) / slots.length);
      const to = { x: places[j]![0], y: places[j]![1], scale: k };
      if (still) { gsap.set(slot, { ...to, transformOrigin: "0 0", svgOrigin: "0 0" }); slot.setAttribute("d", s.letters[j]!); return; }
      const begin = (n / slots.length) * 0.55;
      t.to(slot, { ...to, duration: 0.95, ease: "expo.inOut" }, begin).to(slot, { morphSVG: { shape: s.letters[j]!, map: "complexity" }, duration: 0.95, ease: "expo.inOut" }, begin);
    });
    moving.current = t;
  }, [all, narrow]);
  useEffect(() => { show(at); }, [show, at]);
  useEffect(() => () => void moving.current?.kill(), []);

  useEffect(() => {
    if (!all.length || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let seen = false;
    const see = new IntersectionObserver(([e]) => { seen = !!e?.isIntersecting; }, { threshold: 0.5 });
    see.observe(svg.current!);
    const timer = setInterval(() => { if (seen && !document.hidden && Date.now() > chosen.current) setAt((n) => (n + 1) % all.length); }, STAY);
    return () => { see.disconnect(); clearInterval(timer); };
  }, [all]);

  const [w, h] = SIZE[narrow ? "narrow" : "wide"];
  const slots = Math.max(0, ...all.map((s) => s.letters.length));
  return (
    <>
      <h2 className="sr-only">No question is too small to ask.</h2>
      <svg ref={svg} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={all[at]?.text ?? ""} lang={all[at]?.lang} className="w-full overflow-visible" fill="currentColor">
        {Array.from({ length: slots }, (_, i) => <path key={i} />)}
      </svg>
      <div className="mt-8 flex flex-wrap justify-center gap-x-1.5 gap-y-1 max-sm:mt-5">
        {all.map((s, i) => (
          <button key={s.lang} type="button" lang={s.lang} aria-pressed={i === at} onClick={() => { chosen.current = Date.now() + 9000; setAt(i); }} className={`h-11 rounded-full px-3.5 text-[18px] transition-colors duration-150 ${i === at ? "bg-ink text-ground" : "text-ink-2 hover:text-ink"}`}>{s.name}</button>
        ))}
      </div>
    </>
  );
}
