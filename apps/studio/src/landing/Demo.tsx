import { ArrowUp02Icon, Attachment01Icon, Book02Icon, Cancel01Icon, Home01Icon, ImageAdd02Icon, Mic01Icon, MinusSignIcon, Moon02Icon, PencilEdit02Icon, Settings01Icon, SquareIcon, TextIcon } from "@hugeicons/core-free-icons";
import type { Sketch } from "@eklavya/engine";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { fontsReady, renderMath } from "../board/measure";
import { exampleLessons } from "../live/examples";
import { Orb } from "../orb/Orb";
import { Cover } from "../ui/Cover";
import { Deck } from "../ui/Deck";
import { Icon, Mark } from "../ui/Icon";
import { Ink } from "../ui/Ink";
import { Tabs, type Tab } from "../ui/KitDrawer";
import { Player } from "../ui/Player";
import { Question } from "../ui/QuizPlay";
import { KREBS, LEVER, LEVER_SKETCH, QUESTIONS, SKY } from "./lessons";
import { LINES, SECONDS, murmur, shapeOf } from "./podcast";
import { Stage } from "./Stage";

type Lesson = { asked: string; title: string; script: string; sketches?: Record<string, Sketch>; /** A page of a book is dropped in first. */ file?: string; /** Seconds after which the student has a question. */ breaks?: number; /** The part of the board below that stays empty. */ crop: number };
type Chapter = { name: string; about: string; lesson?: Lesson };
const CHAPTERS: Chapter[] = [
  { name: "Ask", about: "Say it or type it. It answers within a moment, and draws what it says.", lesson: { asked: "Why is the sky blue?", title: "Why the sky is blue", script: SKY, crop: 0.26 } },
  { name: "Interrupt", about: "Speak up at any time. The pen stops, you get your answer, and the lesson goes on.", lesson: { asked: "Explain the Krebs cycle", title: "The Krebs cycle", script: KREBS, breaks: 11, crop: 0.1 } },
  { name: "Bring your page", about: "Drop in a chapter, a paper or a photo, and say “teach me this”.", lesson: { asked: "Teach me this", title: "Why a long handle helps", script: LEVER, sketches: LEVER_SKETCH, file: "Physics, page 71", crop: 0.1 } },
  { name: "Keep it", about: "Cards, a quiz, a podcast and notes are made from the lesson while you listen." },
];

type Hand = { x: number; y: number; press: number; show: boolean };
const HOME: Hand = { x: 0.72, y: 0.8, press: 0, show: false };
const nap = (ms: number, signal: AbortSignal) => new Promise<void>((resolve, reject) => { const t = setTimeout(resolve, ms); signal.addEventListener("abort", () => { clearTimeout(t); reject(signal.reason); }, { once: true }); });

/** The application at work, from the first page to the study kit, again and again. */
export function Demo() {
  const [at, setAt] = useState(0);
  const [round, setRound] = useState(0);
  const [hand, setHand] = useState<Hand>(HOME);
  const [seen, setSeen] = useState(false);
  const [stage, setStage] = useState<Stage | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const go = useCallback((i: number) => { setAt(i % CHAPTERS.length); setRound((n) => n + 1); setHand((h) => ({ ...h, show: false })); }, []);
  const chapter = CHAPTERS[at]!;
  // Nothing lies over the board while it is being drawn.
  useEffect(() => { if (stage) setHand((h) => ({ ...h, show: false })); }, [stage]);
  useEffect(() => {
    const see = new IntersectionObserver(([e]) => setSeen(!!e?.isIntersecting), { threshold: 0.25 });
    see.observe(box.current!);
    return () => see.disconnect();
  }, []);
  /** Moves the pointer onto something, and presses it. */
  const press = useCallback(async (what: string, signal: AbortSignal, click = true) => {
    const el = [...box.current!.querySelectorAll<HTMLElement>(what)].at(-1);
    if (!el) return;
    const [b, r] = [box.current!.getBoundingClientRect(), el.getBoundingClientRect()];
    const place = { x: (r.left + Math.min(r.width * 0.5, 180) - b.left) / b.width, y: (r.top + r.height * (r.height > 200 ? 0.62 : 0.55) - b.top) / b.height };
    setHand((h) => ({ ...h, ...place, show: true }));
    await nap(820, signal);
    if (!click) return;
    setHand((h) => ({ ...h, press: h.press + 1 }));
    await nap(130, signal);
    el.click();
  }, []);

  return (
    <div>
      <div ref={box} className="relative isolate flex h-[min(47rem,calc(100svh-7.5rem))] min-h-[36rem] flex-col overflow-hidden rounded-[1.4rem] border-[1.5px] border-line bg-ground shadow-[0_50px_130px_rgb(0_0_0/0.17)] max-sm:h-[40rem]" role="img" aria-label={`Eklavya at work: ${chapter.about}`}>
        <Bar title={chapter.lesson?.title ?? "Why the sky is blue"} />
        <div className="relative min-h-0 flex-1" inert>
          {chapter.lesson ? <Play key={round} lesson={chapter.lesson} seen={seen} press={press} onStage={setStage} onEnd={() => go(at + 1)} /> : <Keep key={round} seen={seen} press={press} onEnd={() => go(at + 1)} />}
        </div>
        <Pointer hand={hand} box={box} />
      </div>
      <div role="group" aria-label="Parts of the demonstration" className="mt-7 grid grid-cols-4 gap-5 max-md:grid-cols-2 max-md:gap-x-4 max-md:gap-y-3">
        {CHAPTERS.map((c, i) => (
          <button key={c.name} type="button" aria-pressed={i === at} onClick={() => go(i)} className="group flex flex-col items-start text-left">
            <span aria-hidden className={`h-[3px] w-full rounded-full transition-colors duration-300 ${i === at ? "bg-ink" : "bg-line group-hover:bg-ink-2"}`} />
            <span className={`mt-3 font-display text-[22px] leading-[1.2] transition-colors duration-300 ${i === at ? "" : "text-ink-2"}`}>{c.name}</span>
            <span className="mt-1 text-[16px] leading-[1.45] text-ink-2 max-md:hidden">{c.about}</span>
          </button>
        ))}
        <p className="col-span-2 text-[17px] leading-[1.5] text-ink-2 md:hidden">{chapter.about}</p>
      </div>
      <div className="mt-5 flex min-h-12 flex-wrap items-center justify-center gap-x-7 gap-y-1">{chapter.lesson?.breaks && stage && <Questions stage={stage} />}</div>
    </div>
  );
}

/** The bar of the window, as it is on Windows. */
const Bar = ({ title }: { title: string }) => (
  <div aria-hidden className="flex h-10 shrink-0 items-center gap-2.5 border-b-[1.5px] border-line bg-raised pl-4 text-[14px]">
    <Mark size={19} /><span className="truncate">Eklavya<span className="text-ink-2 max-sm:hidden">, {title}</span></span>
    <span className="ml-auto flex h-full text-ink-2">{[MinusSignIcon, SquareIcon, Cancel01Icon].map((i, n) => <span key={n} className="grid w-12 place-items-center max-sm:w-9"><Icon icon={i} size={n === 1 ? 13 : 16} /></span>)}</span>
  </div>
);

function Pointer({ hand, box }: { hand: Hand; box: RefObject<HTMLDivElement | null> }) {
  const [size, setSize] = useState([0, 0]);
  useEffect(() => { const o = new ResizeObserver(([e]) => setSize([e!.contentRect.width, e!.contentRect.height])); o.observe(box.current!); return () => o.disconnect(); }, [box]);
  return (
    <motion.div aria-hidden className="pointer-events-none absolute top-0 left-0 z-30" initial={false} animate={{ x: hand.x * size[0]!, y: hand.y * size[1]!, opacity: hand.show ? 1 : 0 }} transition={{ x: { duration: 0.75, ease: [0.45, 0, 0.15, 1] }, y: { duration: 0.75, ease: [0.5, 0, 0.1, 1] }, opacity: { duration: 0.25 } }}>
      {hand.press > 0 && <motion.span key={hand.press} initial={{ scale: 0.2, opacity: 0.5 }} animate={{ scale: 1, opacity: 0 }} transition={{ duration: 0.5 }} className="absolute -top-6 -left-6 size-12 rounded-full bg-peacock" />}
      <motion.svg key={`p${hand.press}`} animate={{ scale: hand.press ? [1, 0.82, 1] : 1 }} transition={{ duration: 0.26 }} width="27" height="30" viewBox="0 0 27 30" className="relative origin-top-left drop-shadow-[0_3px_5px_rgb(0_0_0/0.28)]"><path d="M2 2L24 13.6L14.4 16.2L9.8 25.6Z" fill="#14201d" stroke="#fff" strokeWidth="2.4" strokeLinejoin="round" /></motion.svg>
    </motion.div>
  );
}

function Questions({ stage }: { stage: Stage }) {
  const state = useSyncExternalStore(stage.subscribe, stage.snapshot);
  return <><span className="text-[17px] text-ink-2">Try it yourself:</span>{QUESTIONS.map((q) => <button key={q.ask} type="button" lang={q.lang} disabled={state.orb === "held"} onClick={() => stage.interrupt(q.ask, q.answer, q.back)} className="border-b-2 border-line px-1 py-1.5 font-hand text-[22px] transition-colors duration-150 hover:border-peacock disabled:opacity-50 max-sm:text-[20px]">{q.ask}</button>)}</>;
}

type Press = (what: string, signal: AbortSignal, click?: boolean) => Promise<void>;
/** Runs one chapter, and stops when it leaves the page. */
function useRun(seen: boolean, run: (signal: AbortSignal) => Promise<void>) {
  const latest = useRef(run);
  latest.current = run;
  const began = useRef(false);
  const stop = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!seen || began.current) return;
    began.current = true;
    stop.current = new AbortController();
    latest.current(stop.current.signal).catch(() => {});
  }, [seen]);
  useEffect(() => () => { stop.current?.abort(); began.current = false; }, []);
}

const still = () => 0;

function Play({ lesson, seen, press, onStage, onEnd }: { lesson: Lesson; seen: boolean; press: Press; onStage: (s: Stage | null) => void; onEnd: () => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const [typed, setTyped] = useState(0);
  const [page, setPage] = useState<"away" | "over" | "in">("away");
  const [begun, setBegun] = useState(false);
  const [stage, setStage] = useState<Stage | null>(null);
  useRun(seen, async (signal) => {
    await nap(700, signal);
    if (lesson.file) {
      setPage("over");
      await nap(1500, signal);
      setPage("in");
      await nap(500, signal);
    }
    await press("[data-do=field]", signal);
    for (let i = 1; i <= lesson.asked.length; i++) { setTyped(i); await nap(34 + 26 * ((i * 7) % 3), signal); }
    await nap(250, signal);
    await press("[data-do=send]", signal);
    setBegun(true);
  });
  useEffect(() => {
    if (!begun) return;
    let gone = false;
    let stop = () => {};
    void fontsReady().then(() => {
      if (gone) return;
      const s = new Stage(svg.current!, lesson.script, lesson.sketches, lesson.crop, {}, { top: 74, right: 34, bottom: 170, left: 34 });
      setStage(s);
      onStage(s);
      stop = s.watch();
    });
    return () => { gone = true; stop(); onStage(null); };
  }, [begun, lesson, onStage]);
  const icon = (i: typeof TextIcon) => <span className="grid size-10 place-items-center"><Icon icon={i} size={20} /></span>;
  return (
    <div className="absolute inset-0">
      <div aria-hidden className="dots absolute inset-0" />
      <svg ref={svg} className="board" />
      <header className="absolute inset-x-0 top-0 z-2 flex h-15 items-center gap-2 px-5 max-sm:px-4"><Mark size={29} /><span className="text-[19px] leading-none font-semibold [font-stretch:112%]">Eklavya</span>{begun && <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="ml-1.5 truncate text-[16px] text-ink-2">{lesson.title}</motion.span>}<span className="ml-auto flex">{begun && icon(Home01Icon)}{icon(Moon02Icon)}{icon(Settings01Icon)}</span></header>
      <AnimatePresence>
        {!begun && (
          <motion.div key="ask" exit={{ opacity: 0, scale: 1.03 }} transition={{ duration: 0.35 }} className="absolute inset-0 overflow-hidden bg-ground">
            <Ink name="lake" className="!absolute bottom-0 left-1/2 w-[max(100%,58rem)] -translate-x-1/2 max-sm:-translate-x-[24%]" />
            <div className="relative mx-auto flex h-full max-w-[40rem] flex-col items-center px-5 pt-[clamp(3rem,8%,5rem)]">
              <span className="size-[clamp(7rem,21cqh,10rem)] shrink-0"><Orb state="idle" level={still} size={340} /></span>
              <p className="mt-2 text-center font-display text-[clamp(30px,3.8vw,50px)] leading-[1.3]">What shall we learn?</p>
              <div className="mt-3 w-full">
                {page === "in" && <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mb-1.5 pl-5 text-[16px] font-medium">{lesson.file}</motion.p>}
                <div data-do="field" className="flex items-center rounded-full border-[1.5px] border-line bg-raised p-1">
                  <span className="grid size-11 place-items-center"><Icon icon={Attachment01Icon} /></span>
                  <span className={`min-w-0 flex-1 truncate text-[19px] max-sm:text-[17px] ${typed ? "" : "text-ink-2"}`}>{typed ? lesson.asked.slice(0, typed) : "What do you want to understand?"}{typed > 0 && <span className="ml-px inline-block h-[1.1em] w-[2px] translate-y-[0.2em] bg-peacock" />}</span>
                  <span data-do="send" className="grid size-11 place-items-center rounded-full bg-ink text-ground"><Icon icon={ArrowUp02Icon} /></span>
                </div>
              </div>
            </div>
            {lesson.file && (
              <motion.div initial={{ x: "-70%", y: "85%", rotate: -14, opacity: 0 }} animate={page === "away" ? {} : page === "over" ? { x: "0%", y: "0%", rotate: -3, opacity: 1, scale: 1 } : { x: "0%", y: "18%", scale: 0.12, opacity: 0 }} transition={page === "in" ? { duration: 0.4, ease: [0.5, 0, 0.8, 0.4] } : { type: "spring", stiffness: 90, damping: 17 }} className="absolute inset-0 grid place-items-center"><div className="w-[min(21rem,80%)]"><Page /></div></motion.div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      {stage && <Under stage={stage} lesson={lesson} onEnd={onEnd} />}
    </div>
  );
}

const Tools = ({ children }: { children: React.ReactNode }) => {
  const idle = (icon: typeof TextIcon, name?: string) => <span data-do={name} className="grid size-11 place-items-center text-ink max-sm:size-9 max-[380px]:size-8"><Icon icon={icon} /></span>;
  return <div className="flex items-center gap-3 max-sm:gap-1">{idle(Mic01Icon)}{idle(PencilEdit02Icon)}{idle(ImageAdd02Icon)}{children}{idle(TextIcon)}{idle(Attachment01Icon)}{idle(Book02Icon, "book")}</div>;
};

function Under({ stage, lesson, onEnd }: { stage: Stage; lesson: Lesson; onEnd: () => void }) {
  const state = useSyncExternalStore(stage.subscribe, stage.snapshot);
  const words = useRef<HTMLParagraphElement>(null);
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    let frame = 0;
    let asked = false;
    let over = 0;
    const loop = () => {
      frame = requestAnimationFrame(loop);
      const { start, end: until, by, text } = stage.state;
      const now = stage.clock.now();
      const p = (now - start) / Math.max(0.1, until - start);
      let at = 0;
      for (const w of words.current?.children ?? []) {
        (w as HTMLElement).style.color = by === "student" || at / text.length <= p ? "var(--ink)" : "var(--ink-2)";
        at += w.textContent!.length;
      }
      if (stage.state.orb === "held") asked = true;
      // Nobody interrupted, so the example shows it.
      if (lesson.breaks && !asked && stage.playing > lesson.breaks && stage.state.orb === "speaking") { asked = true; const q = QUESTIONS[0]!; stage.interrupt(q.ask, q.answer, q.back); }
      if (!stage.state.over) over = now;
      else if (now - over > 3) { over = Infinity; end.current(); }
    };
    loop();
    return () => cancelAnimationFrame(frame);
  }, [stage, lesson]);
  const large = state.by === "student" && state.orb === "held";
  return (
    <>
      <div aria-hidden className={`absolute inset-x-0 bottom-0 h-[70%] bg-linear-to-t from-ground from-40% to-transparent transition-opacity duration-300 ${large ? "" : "opacity-0"}`} />
      <div className="absolute inset-x-0 bottom-3 flex flex-col items-center gap-1 px-4">
        <p ref={words} className={`max-w-[40rem] rounded-2xl bg-ground/90 px-4 py-1 text-center leading-[1.4] text-balance ${state.by === "student" ? "font-hand text-[25px] max-sm:text-[20px]" : "text-[19px] max-sm:text-[16px]"}`}>
          {state.text.split(" ").map((w, i) => <span key={`${state.start}${i}`} className="transition-colors duration-150">{w} </span>)}
        </p>
        <Tools><motion.div animate={{ width: large ? 190 : 88, height: large ? 190 : 88 }} transition={{ type: "spring", stiffness: 240, damping: 24 }}><Orb state={state.orb} level={stage.level} bands={stage.bands} size={300} /></motion.div></Tools>
      </div>
    </>
  );
}

/** After the lesson: its cards, its quiz, its podcast. */
function Keep({ seen, press, onEnd }: { seen: boolean; press: Press; onEnd: () => void }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("Cards");
  const lesson = useMemo(() => exampleLessons().find((l) => l.id === "example-sky")!, []);
  const start = useMemo(() => lesson.kit.cards!.map((card) => ({ lesson, card })), [lesson]);
  const began = useRef(0);
  const now = useCallback(() => (performance.now() - began.current) / 1000, []);
  const shape = useMemo(() => shapeOf(64), []);
  useRun(seen, async (signal) => {
    await nap(900, signal);
    await press("[data-do=book]", signal);
    setOpen(true);
    await nap(1500, signal);
    for (const grade of ["good", "easy"]) {
      await press("[data-do=turn]", signal);
      await nap(1700, signal);
      await press(`[data-do=${grade}]`, signal);
      await nap(1100, signal);
    }
    await press("[data-do=Quiz]", signal);
    await nap(2300, signal);
    await press("[data-do=option-0]", signal);
    await nap(4600, signal);
    began.current = performance.now();
    await press("[data-do=Podcast]", signal);
    await nap(11500, signal);
    onEnd();
  });
  return (
    <div className="absolute inset-0">
      <div aria-hidden className="dots absolute inset-0" />
      <header className="absolute inset-x-0 top-0 flex h-15 items-center gap-2 px-5"><Mark size={29} /><span className="text-[19px] leading-none font-semibold [font-stretch:112%]">Eklavya</span><span className="ml-1.5 truncate text-[16px] text-ink-2 max-sm:hidden">{lesson.title}</span></header>
      <motion.div initial={false} animate={{ right: open ? 440 : 0 }} transition={{ type: "spring", stiffness: 200, damping: 30 }} className="absolute inset-y-0 left-0 max-md:!right-0">
        <div className="absolute inset-x-[7%] top-[12%] bottom-[25%]"><Cover lesson={lesson} /></div>
        <div className="absolute inset-x-0 bottom-3 flex justify-center"><Tools><span className="size-22"><Orb state="idle" level={still} size={260} /></span></Tools></div>
      </motion.div>
      <AnimatePresence>
        {open && (
          <motion.aside initial={{ x: "100%" }} animate={{ x: 0 }} transition={{ type: "spring", stiffness: 220, damping: 30 }} className="absolute inset-y-0 right-0 flex w-[min(440px,100%)] flex-col border-l-[1.5px] border-line bg-raised [--deck:18.5rem]">
            <div role="tablist" className="mx-7 mt-3 flex gap-5 overflow-hidden border-b-[1.5px] border-line"><Tabs tab={tab} onTab={setTab} /></div>
            <div className={`min-h-0 flex-1 overflow-hidden ${tab === "Podcast" ? "" : "px-7 pt-6"}`}>
              {tab === "Cards" && <Deck start={start} onAnswer={() => {}} end={() => null} keys={false} />}
              {tab === "Quiz" && <Question item={lesson.kit.quiz![0]!} seed={3} timed onDone={() => {}} onNext={() => {}} last={false} />}
              {tab === "Podcast" && <Player lines={LINES} seconds={SECONDS} now={now} bands={murmur} shape={shape} playing onToggle={() => {}} onJump={() => {}} lang="en" small still />}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
}

function Page() {
  return (
    <div className="bg-[#fffefa] px-7 py-7 text-[#14201d] shadow-[0_18px_50px_rgb(0_0_0/0.16)] max-sm:px-5 max-sm:py-5" style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}>
      <p className="text-[12px] opacity-60">4.2 Simple machines</p>
      <p className="mt-2 text-[14px] leading-[1.55]">A lever is a rigid bar free to rotate about a fixed point, the fulcrum. In equilibrium the moments of the two forces about the fulcrum are equal:</p>
      <p className="my-2 text-center" dangerouslySetInnerHTML={{ __html: renderMath("F_1 d_1 = F_2 d_2") }} />
      <svg viewBox="0 0 320 84" className="my-1 w-full" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden>
        <path d="M20 50H300M98 50l12 20H86ZM38 18v28M34 39l4 8 4-8M288 28v18M284 39l4 8 4-8" /><g fill="currentColor" stroke="none" fontSize="13" fontStyle="italic"><text x="46" y="26">F₁</text><text x="266" y="34">F₂</text><text x="62" y="66">d₁</text><text x="188" y="66">d₂</text></g>
      </svg>
      <p className="text-center text-[12px] opacity-60">Fig. 4.3. Lever in equilibrium</p>
    </div>
  );
}
