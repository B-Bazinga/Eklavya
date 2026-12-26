import gsap from "gsap";
import { useCallback, useEffect, useRef, useState } from "react";

type Arrangement = { k: number; at: [x: number, y: number][] };
type Sentence = { lang: string; name: string; text: string; letters: string[]; wide: Arrangement; narrow: Arrangement };
const SIZE = { wide: [1200, 330], narrow: [600, 470] } as const;
const STAY = 2800;
const PENS = ["var(--peacock)", "var(--ink)", "var(--sindoor)", "var(--ink)", "var(--turmeric)", "var(--leaf)", "var(--ink)"];

/** How often a letter changes while it is looking for its script, in seconds. */
const TICK = 0.062;

/**
 * One sentence in eleven scripts. A change begins where the pointer is and runs
 * outwards: every letter flickers through letters of all the scripts, like the
 * boards in an old station, and stays at that of the next language.
 */
export function Morphing() {
  const svg = useRef<SVGSVGElement>(null);
  const [all, setAll] = useState<Sentence[]>([]);
  const [at, setAt] = useState(0);
  const [narrow, setNarrow] = useState(() => matchMedia("(max-width: 767px)").matches);
  const shown = useRef<{ i: number; narrow: boolean } | null>(null);
  const moving = useRef<gsap.core.Timeline | null>(null);
  /** Where the change begins, in the units of the drawing. */
  const from = useRef<[number, number] | null>(null);
  /** Until then nothing changes by itself. */
  const quiet = useRef(0);
  const seen = useRef(false);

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
    const shape = narrow ? "narrow" : "wide";
    const { k, at: places } = s[shape];
    const slots = [...svg.current.querySelectorAll("path")];
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const still = !shown.current || shown.current.narrow !== narrow || calm;
    shown.current = { i, narrow };
    moving.current?.progress(1).kill();
    const [fx, fy] = from.current ?? [0, SIZE[shape][1] / 2];
    from.current = null;
    const t = gsap.timeline();
    slots.forEach((slot, n) => {
      const j = Math.floor((n * s.letters.length) / slots.length);
      const [x, y] = places[j]!;
      // Where there are fewer letters than places, only one of them carries it.
      const double = j === Math.floor(((n - 1) * s.letters.length) / slots.length) && n > 0;
      const settle = () => { slot.setAttribute("d", double ? "" : s.letters[j]!); slot.setAttribute("transform", `translate(${x} ${y}) scale(${k})`); slot.style.opacity = "1"; slot.style.fill = ""; };
      if (still) return settle();
      const begin = (Math.hypot(x - fx, (y - fy) * 1.4) / SIZE[shape][0]) * 0.95 + Math.random() * 0.06;
      const turns = 7 + Math.floor(Math.random() * 6);
      const [, x0 = x, y0 = y, k0 = k] = (slot.getAttribute("transform") ?? "").match(/translate\((\S+) (\S+)\) scale\((\S+)\)/)?.map(Number) ?? [];
      const state = { p: 0 };
      let last = -1;
      t.to(state, { p: 1, duration: turns * TICK, ease: "none", onUpdate: () => {
        const step = Math.floor(state.p * turns);
        if (step === last) return;
        last = step;
        if (step >= turns) return;
        const other = all[Math.floor(Math.random() * all.length)]!;
        const q = 1 - (1 - (step + 1) / turns) ** 3;
        slot.setAttribute("d", double && q > 0.5 ? "" : other.letters[Math.floor(Math.random() * (other.letters.length - 1))]!);
        // Other scripts have other sizes; while it flickers a letter is as large as its place.
        const size = (k0 + (k - k0) * q) * 0.94;
        slot.setAttribute("transform", `translate(${(x0 + (x - x0) * q).toFixed(1)} ${(y0 + (y - y0) * q).toFixed(1)}) scale(${size.toFixed(3)})`);
        slot.style.fill = PENS[(n + step) % PENS.length]!;
      }, onComplete: settle }, begin);
    });
    moving.current = t;
  }, [all, narrow]);
  useEffect(() => { show(at); }, [show, at]);
  useEffect(() => () => void moving.current?.kill(), []);

  const next = useCallback(() => setAt((n) => (n + 1) % Math.max(1, all.length)), [all]);
  useEffect(() => {
    if (!all.length || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const see = new IntersectionObserver(([e]) => { seen.current = !!e?.isIntersecting; }, { threshold: 0.5 });
    see.observe(svg.current!);
    const timer = setInterval(() => { if (seen.current && !document.hidden && Date.now() > quiet.current && !moving.current?.isActive()) { quiet.current = Date.now() + STAY; next(); } }, 200);
    return () => { see.disconnect(); clearInterval(timer); };
  }, [all, next]);

  /** The letter under the pointer sets it off. */
  const touch = (e: React.PointerEvent<SVGSVGElement>) => {
    if (moving.current?.isActive() || !all.length || Date.now() < quiet.current - STAY + 900) return;
    const r = svg.current!.getBoundingClientRect();
    from.current = [((e.clientX - r.left) / r.width) * SIZE[narrow ? "narrow" : "wide"][0], ((e.clientY - r.top) / r.height) * SIZE[narrow ? "narrow" : "wide"][1]];
    quiet.current = Date.now() + STAY + 1400;
    next();
  };

  const [w, h] = SIZE[narrow ? "narrow" : "wide"];
  const slots = Math.max(0, ...all.map((s) => s.letters.length));
  const now = all[at];
  return (
    <>
      <h2 className="sr-only">No question is too small to ask.</h2>
      <svg ref={svg} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={now?.text ?? ""} lang={now?.lang} onPointerEnter={touch} onPointerMove={touch} onPointerDown={touch} className="w-full cursor-default overflow-visible" fill="currentColor">
        <rect width={w} height={h} fill="transparent" stroke="none" />
        {Array.from({ length: slots }, (_, i) => <path key={i} />)}
      </svg>
      <div className="mt-8 flex flex-wrap justify-center gap-x-1.5 gap-y-1 max-sm:mt-5">
        {all.map((s, i) => (
          <button key={s.lang} type="button" lang={s.lang} aria-pressed={i === at} onClick={() => { quiet.current = Date.now() + 9000; setAt(i); }} className={`h-11 rounded-full px-3.5 text-[18px] transition-colors duration-150 ${i === at ? "bg-ink text-ground" : "text-ink-2 hover:text-ink"}`}>{s.name}</button>
        ))}
      </div>
    </>
  );
}
