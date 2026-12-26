import { useEffect, useMemo, useRef, useState } from "react";
import { doodle, doodlesReady } from "../board/doodles";
import { brush, byHand } from "../board/hand";
import type { Bands } from "../live/bands";
import { frames } from "./frames";
import type { Said } from "./Player";

// The drawn bird is 300 wide and looks to the left. It is moved like a puppet:
// its outline is not turned as a whole, every point goes as far as the part of
// the body it belongs to. So the neck bends, and the feet stay where they are.
type Pose = { /** How far the beak is open, 0 to 1. */ open: number; /** Of the head, in degrees; more is down. */ head: number; lean: number; tail: number; /** 0 while blinking. */ eye: number };
type Point = [x: number, y: number];
const EYE = 2; // the part of its outline that is the eye
const smooth = (from: number, to: number, v: number) => { const t = Math.min(1, Math.max(0, (v - from) / (to - from))); return t * t * (3 - 2 * t); };
const turned = ([x, y]: Point, [cx, cy]: Point, degrees: number): Point => {
  if (!degrees) return [x, y];
  const [s, c] = [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)];
  return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c];
};

/** Head, body and tail; the beak comes before. */
function body(p: Point, o: Pose): Point {
  const [x, y] = p;
  let q = turned(p, [78, 92], -o.head * smooth(112, 60, y));
  if (x > 215) q = turned(q, [232, 168], o.tail * smooth(215, 285, x));
  return turned(q, [118, 214], -o.lean * smooth(222, 165, y));
}
const HINGE: Point = [45, 48];
function bent([x, y]: Point, o: Pose): Point {
  const beak = x < 45 && y > 24 && y < 60 ? smooth(45, 26, x) * o.open : 0;
  return body(turned([x, y], HINGE, beak * (y > 47.2 ? -34 : 14)), o);
}

const parse = (d: string) => d.split("M").slice(1).map((part) => part.split(/(?=[CL])/).map((s) => {
  const n = s.match(/-?[\d.]+/g)!.map(Number);
  return { letter: /^[CL]/.test(s) ? s[0]! : "M", points: Array.from({ length: n.length / 2 }, (_, i): Point => [n[i * 2]!, n[i * 2 + 1]!]) };
}));
const show = (p: Point) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
function outline(bird: ReturnType<typeof parse>, o: Pose) {
  return bird.map((part, i) => part.map(({ letter, points }) => letter + points.map((p) => show(bent(i === EYE ? [p[0], 34.6 + (p[1] - 34.6) * o.eye] : p, o))).join(" ")).join("") + "Z").join("");
}
/** The gap between the two halves of the beak. */
function gap(o: Pose) {
  if (o.open < 0.03) return "";
  // The drawing has a fine line between the halves, from y 47 to 48. The gap goes on where that line ends.
  const edge = (y: number) => [40, 34, 28, 22, 14, 6, -4].map((x) => show(bent([x, y], o)));
  return `M${[...edge(47), ...edge(48).reverse()].join("L")}Z`;
}

const BARS = 25;
/** Seconds that the voice needs from one bar to the next, on its way to the other bird. */
const STEP = 0.034;
const COLORS = ["#ffffff", "#ffd277"] as const;
const PERCH = brush(byHand(Array.from({ length: 13 }, (_, i): Point => [24 + i * 79.4, 252 + Math.sin((i / 12) * Math.PI) * 7 + (i % 3) * 1.6]), 11, { curved: true }), 7);

/**
 * The two who talk. Whoever speaks opens its beak with every syllable, and one
 * sees the voice fly over to the other, who listens, blinks and nods.
 */
export function Birds({ now, bands, lines, playing }: { now: () => number; bands: (t: number) => Bands; lines: Said[]; playing: boolean }) {
  const box = useRef<SVGSVGElement>(null);
  const live = useRef({ now, bands, lines, playing });
  live.current = { now, bands, lines, playing };
  const [, setReady] = useState(false);
  useEffect(() => { let gone = false; void doodlesReady().then(() => { if (!gone) setReady(true); }); return () => { gone = true; }; }, []);
  const drawn = doodle("bird")?.[2];
  const bird = useMemo(() => (drawn ? parse(drawn) : null), [drawn]);

  useEffect(() => {
    const svg = box.current;
    if (!bird || !svg) return;
    const [birds, bars] = [[...svg.querySelectorAll<SVGGElement>("[data-bird]")], [...svg.querySelectorAll<SVGLineElement>("line")]];
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const state = birds.map((_, i) => ({ talk: 0, open: 0, nod: 0, blink: 1.2 + i * 1.7, nodAt: 2 + i * 1.3 }));
    let sound = 0;
    let last = performance.now();
    let seen = true;
    const see = new IntersectionObserver(([e]) => { seen = !!e?.isIntersecting; });
    see.observe(svg);
    const ease = (from: number, to: number, speed: number, dt: number) => from + (to - from) * (1 - Math.exp(-dt * speed));
    const stop = frames((ms) => {
      if (!seen) return;
      const dt = Math.min(0.05, (ms - last) / 1000);
      last = ms;
      const t = ms / 1000;
      const { now, bands, lines, playing } = live.current;
      const at = now();
      const who = (s: number) => (lines.findLast((l) => l.at <= s)?.who === "B" ? 1 : 0);
      const loud = (s: number) => { const [l, m, h] = bands(s); return Math.min(1, l * 0.62 + m * 0.5 + h * 0.18); };
      const speaker = who(at + 0.05);
      sound = ease(sound, playing ? 1 : 0, 9, dt);
      const voice = loud(at) * sound;

      state.forEach((s, i) => {
        const talks = i === speaker;
        s.talk = ease(s.talk, talks ? 1 : 0, 6, dt);
        const open = talks ? Math.max(0, voice - 0.1) / 0.9 : 0;
        s.open = ease(s.open, open, open > s.open ? 34 : 18, dt);
        // The head goes with the stress of a sentence, slower than the beak.
        s.nod = ease(s.nod, talks ? voice : 0, 7, dt);
        if (t > s.blink + 0.15) s.blink = t + 1.8 + Math.random() * 3.4;
        if (t > s.nodAt + 0.7) s.nodAt = t + 1.7 + Math.random() * 2.6;
        // Whoever listens agrees now and then.
        const yes = t > s.nodAt ? Math.sin(((t - s.nodAt) / 0.7) * Math.PI * 2) ** 2 * 5 * (1 - s.talk) * sound : 0;
        const pose: Pose = calm ? { open: s.open * 0.6, head: 0, lean: 0, tail: 0, eye: 1 } : {
          open: s.open,
          head: s.talk * (s.nod * -7 + Math.sin(t * 1.7 + i) * 1.6) + (1 - s.talk) * (3 + Math.sin(t * 0.8 + i * 2) * 1.8) + yes,
          lean: s.talk * (2.4 + s.nod * 2.2) - (1 - s.talk) * 1.2 + Math.sin(t * 1.5 + i * 2.1) * 0.7,
          tail: Math.sin(t * 1.1 + i) * 1.6 - s.nod * 5 * s.talk,
          eye: t > s.blink ? Math.abs(1 - (t - s.blink) / 0.075) * 0.9 + 0.1 : 1,
        };
        const [line, mouth] = birds[i]!.children;
        line!.setAttribute("d", outline(bird, pose));
        mouth!.setAttribute("d", gap(pose));
      });

      bars.forEach((bar, j) => {
        let [height, side] = [0, speaker];
        for (const i of [0, 1]) {
          const then = at - (i ? BARS - 1 - j : j) * STEP;
          if (then < 0 || who(then) !== i) continue;
          const v = loud(then) * sound;
          if (v >= height) [height, side] = [v, i];
        }
        const p = j / (BARS - 1);
        const half = 1.5 + height * 36 * (0.45 + 0.55 * Math.sin(Math.PI * (0.12 + p * 0.76)));
        const y = 62 - Math.sin(p * Math.PI) * 10;
        bar.setAttribute("y1", String(y - half));
        bar.setAttribute("y2", String(y + half));
        bar.style.stroke = COLORS[side as 0 | 1];
        bar.style.opacity = String(0.3 + Math.min(0.7, height * 1.6));
      });
    });
    return () => { stop(); see.disconnect(); };
  }, [bird]);

  return (
    <svg ref={box} aria-hidden viewBox="0 0 1000 282" className="block w-full overflow-visible" fill="currentColor">
      <path d={PERCH} opacity="0.7" />
      {Array.from({ length: BARS }, (_, j) => <line key={j} x1={372 + (j * 256) / (BARS - 1)} x2={372 + (j * 256) / (BARS - 1)} y1="60" y2="63" strokeWidth="5" strokeLinecap="round" />)}
      {[0, 1].map((i) => <g key={i} data-bird fill={COLORS[i as 0 | 1]} transform={i ? "translate(655 14)" : "translate(345 14) scale(-1 1)"}><path fillRule="evenodd" d={drawn} /><path style={{ fill: "var(--ground)" }} /></g>)}
    </svg>
  );
}
