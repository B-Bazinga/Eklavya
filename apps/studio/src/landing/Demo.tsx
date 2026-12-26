import { ArrowUp02Icon, Attachment01Icon, Book02Icon, Mic01Icon, PencilEdit02Icon, TextIcon } from "@hugeicons/core-free-icons";
import type { Picture, Sketch } from "@eklavya/engine";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { fontsReady, renderMath } from "../board/measure";
import { Orb } from "../orb/Orb";
import { Icon, Mark } from "../ui/Icon";
import { FEATHER, FEATHER_PICTURE, KREBS, LEVER, LEVER_SKETCH, QUESTIONS, SKY } from "./lessons";
import { Stage } from "./Stage";

type Scene = { tab: string; asked: string; title: string; script: string; sketches?: Record<string, Sketch>; pictures?: Record<string, Picture>; /** A page of a book is brought along. */ file?: string; /** Seconds after which the student has a question. */ breaks?: number; about: string; /** The part of the board below that stays empty. */ crop: number };
const SCENES: Scene[] = [
  { tab: "Ask", asked: "Why is the sky blue?", title: "Why the sky is blue", script: SKY, crop: 0.26, about: "Say it or type it. It starts to talk within a moment, and draws what it says while you listen." },
  { tab: "Interrupt", asked: "Explain the Krebs cycle", title: "The Krebs cycle", script: KREBS, crop: 0.1, breaks: 15, about: "The voice stops mid-word and the pen mid-line. You get your answer, then the lesson goes on. Try it:" },
  { tab: "See the real thing", asked: "Why does a peacock feather shine?", title: "Why a feather shines", script: FEATHER, pictures: FEATHER_PICTURE, crop: 0.16, about: "When a drawing is not enough, a real picture goes on the board. You can add, move and resize your own." },
  { tab: "Bring your page", asked: "Teach me this", title: "Why a long handle helps", script: LEVER, sketches: LEVER_SKETCH, file: "Physics, page 71", crop: 0.1, about: "A chapter, a paper or a photo of your textbook. It asks what you need from it, and teaches exactly that." },
];

/** The app at work: it asks itself, draws, is interrupted, and goes on to the next example. */
export function Demo() {
  const [at, setAt] = useState(0);
  const [round, setRound] = useState(0);
  const go = (i: number) => { setAt(i % SCENES.length); setRound((n) => n + 1); };
  const scene = SCENES[at]!;
  const tabs = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const t = tabs.current!.children[at] as HTMLElement;
    tabs.current!.scrollTo({ left: t.offsetLeft - tabs.current!.offsetLeft - 40, behavior: "smooth" });
  }, [at]);
  const [stage, setStage] = useState<Stage | null>(null);
  return (
    <div>
      <div ref={tabs} role="tablist" aria-label="Examples" className="mx-auto mb-6 flex w-fit max-w-full gap-1 overflow-x-auto [scrollbar-width:none]">
        {SCENES.map((s, i) => <button key={s.tab} type="button" role="tab" aria-selected={i === at} onClick={() => go(i)} className={`h-11 shrink-0 rounded-full px-5 text-[17px] font-medium whitespace-nowrap transition-colors duration-150 max-sm:px-3.5 max-sm:text-[16px] ${i === at ? "bg-ink text-ground" : "text-ink-2 hover:text-ink"}`}>{s.tab}</button>)}
      </div>
      <div role="tabpanel" aria-label={scene.tab} className="relative h-[min(47rem,88svh)] min-h-[36rem] overflow-hidden rounded-[2rem] border-[1.5px] border-line bg-ground shadow-[0_40px_120px_rgb(0_0_0/0.13)] max-sm:h-[38rem] max-sm:rounded-3xl">
        <div aria-hidden className="dots absolute inset-0" />
        <Play key={round} scene={scene} onStage={setStage} onEnd={() => go(at + 1)} />
      </div>
      <div className="mx-auto mt-6 flex min-h-26 max-w-[44rem] flex-col items-center gap-2 text-center max-sm:min-h-44">
        <p className="text-[18px] leading-[1.5] text-ink-2 text-balance">{scene.about}</p>
        {scene.breaks && stage && <Questions stage={stage} />}
      </div>
    </div>
  );
}

function Questions({ stage }: { stage: Stage }) {
  const state = useSyncExternalStore(stage.subscribe, stage.snapshot);
  return (
    <div className="flex flex-wrap justify-center gap-x-7 gap-y-1">
      {QUESTIONS.map((q) => <button key={q.ask} type="button" lang={q.lang} disabled={state.orb === "held"} onClick={() => stage.interrupt(q.ask, q.answer, q.back)} className="border-b-2 border-line px-1 py-1.5 font-hand text-[22px] transition-colors duration-150 hover:border-peacock disabled:opacity-50 max-sm:text-[20px]">{q.ask}</button>)}
    </div>
  );
}

function Play({ scene, onStage, onEnd }: { scene: Scene; onStage: (s: Stage | null) => void; onEnd: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [typed, setTyped] = useState(0);
  const [begun, setBegun] = useState(false);
  const [stage, setStage] = useState<Stage | null>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const see = new IntersectionObserver(([e]) => setSeen(!!e?.isIntersecting), { threshold: 0.25 });
    see.observe(box.current!);
    return () => see.disconnect();
  }, []);
  // The question is typed, then sent.
  useEffect(() => {
    if (!seen || begun) return;
    const done = typed >= scene.asked.length;
    const t = setTimeout(() => (done ? setBegun(true) : setTyped(typed + 1)), done ? 650 : typed === 0 ? (scene.file ? 1500 : 700) : 38 + 30 * ((typed * 7) % 3));
    return () => clearTimeout(t);
  }, [seen, begun, typed, scene]);
  useEffect(() => {
    if (!begun) return;
    let gone = false;
    let stop = () => {};
    void fontsReady().then(() => {
      if (gone) return;
      const s = new Stage(svg.current!, scene.script, scene.sketches, scene.crop, scene.pictures, { top: 74, right: 34, bottom: 170, left: 34 });
      setStage(s);
      onStage(s);
      stop = s.watch();
    });
    return () => { gone = true; stop(); onStage(null); };
  }, [begun, scene, onStage]);

  return (
    <div ref={box} className="absolute inset-0">
      <svg ref={svg} className="board !touch-pan-y" role="group" aria-label="A lesson that draws itself" />
      <header className="absolute inset-x-0 top-0 flex h-16 items-center gap-2.5 px-6 max-sm:px-4"><Mark size={30} /><span className="text-[19px] leading-none font-semibold [font-stretch:112%]">Eklavya</span>{begun && <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="ml-1 truncate text-[16px] text-ink-2">{scene.title}</motion.span>}</header>
      <AnimatePresence>
        {!begun && (
          <motion.div key="ask" exit={{ opacity: 0, y: -16 }} transition={{ duration: 0.3 }} className="absolute inset-0 flex flex-col items-center justify-center gap-7 px-5 pt-8">
            {scene.file ? <motion.div initial={{ opacity: 0, y: 40, rotate: -5 }} animate={{ opacity: 1, y: 0, rotate: -1.5 }} transition={{ type: "spring", stiffness: 160, damping: 20 }} className="w-[min(21rem,84%)]"><Page /></motion.div> : <span className="size-36"><Orb state="idle" level={() => 0} size={280} /></span>}
            <div className="w-[min(36rem,100%)]">
              {scene.file && <p className="mb-1.5 pl-5 text-[16px] font-medium">{scene.file}</p>}
              <div className="flex items-center rounded-full border-[1.5px] border-line bg-raised p-1">
                <span className="grid size-11 place-items-center"><Icon icon={Attachment01Icon} /></span>
                <span className="min-w-0 flex-1 truncate text-[19px] max-sm:text-[17px]">{scene.asked.slice(0, typed)}<span className="ml-px inline-block h-[1.1em] w-[2px] translate-y-[0.2em] bg-peacock" /></span>
                <span className="grid size-11 place-items-center rounded-full bg-ink text-ground"><Icon icon={ArrowUp02Icon} /></span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {stage && <Under stage={stage} scene={scene} onEnd={onEnd} />}
    </div>
  );
}

const idle = (icon: typeof TextIcon) => <span className="grid size-11 place-items-center text-ink max-sm:size-9"><Icon icon={icon} /></span>;

function Under({ stage, scene, onEnd }: { stage: Stage; scene: Scene; onEnd: () => void }) {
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
      if (scene.breaks && !asked && stage.playing > scene.breaks && stage.state.orb === "speaking") { asked = true; const q = QUESTIONS[0]!; stage.interrupt(q.ask, q.answer, q.back); }
      if (!stage.state.over) over = now;
      else if (now - over > 4.5) { over = Infinity; end.current(); }
    };
    loop();
    return () => cancelAnimationFrame(frame);
  }, [stage, scene]);
  const large = state.by === "student" && state.orb === "held";
  return (
    <div className="absolute inset-x-0 bottom-3 flex flex-col items-center gap-1 px-4">
      <p ref={words} className={`max-w-[40rem] rounded-2xl bg-ground/90 px-4 py-1 text-center leading-[1.4] text-balance ${state.by === "student" ? "font-hand text-[23px] max-sm:text-[19px]" : "text-[19px] max-sm:text-[16px]"}`}>
        {state.text.split(" ").map((w, i) => <span key={`${state.start}${i}`} className="transition-colors duration-150">{w} </span>)}
      </p>
      <div aria-hidden className="flex items-center gap-3 max-sm:gap-1">
        {idle(Mic01Icon)}{idle(PencilEdit02Icon)}
        <motion.div animate={{ width: large ? 150 : 88, height: large ? 150 : 88 }} transition={{ type: "spring", stiffness: 240, damping: 24 }}><Orb state={state.orb} level={stage.level} bands={stage.bands} size={300} /></motion.div>
        {idle(TextIcon)}{idle(Book02Icon)}
      </div>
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
