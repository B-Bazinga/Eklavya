import { Add01Icon } from "@hugeicons/core-free-icons";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { MotionConfig, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { fontsReady, renderMath } from "./board/measure";
import { given } from "./board/panels";
import { FEATHER, FEATHER_PICTURE, KREBS, LANGUAGES, LEVER, LEVER_SKETCH, QUESTIONS, SKY } from "./landing/lessons";
import { Stage, type StageState } from "./landing/Stage";
import { EXAMPLE_PICTURES, exampleLessons } from "./live/examples";
import { Orb } from "./orb/Orb";
import "./styles.css";
import { DOWNLOAD, Footer, Nav, plain, strong, wide } from "./site/Site";
import { Icon } from "./ui/Icon";
import { Figure, Ink, type InkName } from "./ui/Ink";
import { Vault, type Shelf } from "./ui/Vault";

gsap.registerPlugin(ScrollTrigger);
const h3 = "text-[clamp(32px,3.7vw,50px)] leading-[1.06] font-[520] tracking-[-0.022em] text-balance [font-stretch:104%]";
const lead = "text-[clamp(18px,1.6vw,21px)] leading-[1.5] text-ink-2";

/** A board on which a lesson plays by itself, with orb and caption under it. */
function Board({ script, sketches, pictures, children, crop = 0, low }: { script: string; sketches?: ConstructorParameters<typeof Stage>[2]; pictures?: ConstructorParameters<typeof Stage>[4]; children?: (stage: Stage, state: StageState) => ReactNode; /** The part of the board below that stays empty. */ crop?: number; /** For lessons that are wide rather than high. */ low?: boolean }) {
  const svg = useRef<SVGSVGElement>(null);
  const [stage, setStage] = useState<Stage | null>(null);
  useEffect(() => {
    let stop = () => {};
    let gone = false;
    void fontsReady().then(() => {
      if (gone) return;
      const s = new Stage(svg.current!, script, sketches, crop, pictures);
      setStage(s);
      stop = s.watch();
    });
    return () => { gone = true; stop(); };
  }, [script, sketches, crop, pictures]);
  return (
    <div>
      <div className={`relative max-md:h-[92vw] max-md:max-h-[540px] ${low ? "h-[min(37vw,440px)]" : "h-[min(48vw,540px)]"}`}><svg ref={svg} className="board !touch-pan-y" role="group" aria-label="A lesson that draws itself" /></div>
      {stage && <Under stage={stage}>{children}</Under>}
    </div>
  );
}

function Under({ stage, children }: { stage: Stage; children?: ((stage: Stage, state: StageState) => ReactNode) | undefined }) {
  const state = useSyncExternalStore(stage.subscribe, stage.snapshot);
  const words = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    let frame = 0;
    const loop = () => {
      frame = requestAnimationFrame(loop);
      const { start, end, by, text } = stage.state;
      const p = (stage.clock.now() - start) / Math.max(0.1, end - start);
      let at = 0;
      for (const w of words.current?.children ?? []) {
        (w as HTMLElement).style.color = by === "student" || at / text.length <= p ? "var(--ink)" : "var(--ink-2)";
        at += w.textContent!.length;
      }
    };
    loop();
    return () => cancelAnimationFrame(frame);
  }, [stage]);
  return (
    <div className="mt-2 flex flex-col items-center gap-1 px-5">
      <div className="size-24"><Orb state={state.orb} level={stage.level} size={240} /></div>
      <p ref={words} className={`min-h-[3em] max-w-[36rem] text-center text-[20px] leading-[1.45] text-balance max-sm:text-[18px] ${state.by === "student" ? "font-hand text-[24px]" : ""}`}>
        {state.text.split(" ").map((w, i) => <span key={`${state.start}${i}`} className="transition-colors duration-150">{w} </span>)}
      </p>
      {children?.(stage, state)}
    </div>
  );
}

const Again = ({ stage, state, note }: { stage: Stage; state: StageState; note: string }) => (
  <p className="text-[15px] text-ink-2">{note}{state.over && <> <button type="button" onClick={() => stage.restart()} className="border-b-[1.5px] border-line text-ink hover:border-peacock">Draw it again</button></>}</p>
);

function Languages() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = gsap.context(() => {
      for (const line of gsap.utils.toArray<HTMLElement>("p", box.current!)) {
        gsap.fromTo(line, { clipPath: "inset(-20% 100% -20% 0%)" }, { clipPath: "inset(-20% -5% -20% 0%)", duration: 1.2, ease: "power1.inOut", scrollTrigger: { trigger: line, start: "top 88%", once: true } });
      }
    }, box);
    return () => ctx.revert();
  }, []);
  return (
    <div ref={box} className="mt-14 max-sm:mt-9">
      {LANGUAGES.map(([lang, text, pen, size, shift]) => (
        <p key={lang} lang={lang} className="w-fit whitespace-nowrap font-hand leading-[1.55]" style={{ color: `var(--${pen})`, fontSize: `clamp(${Math.round(size * 0.42)}px, ${size / 12.4}vw, ${size}px)`, marginLeft: `min(${shift}%, ${shift * 0.9}vw)` }}>{text}</p>
      ))}
    </div>
  );
}

/** A word in large letters that is written when it is reached. */
function Word({ name, label, className = "" }: { name: InkName; label: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const see = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { ref.current!.classList.add("on"); see.disconnect(); } }, { rootMargin: "0px 0px -18% 0px" });
    see.observe(ref.current!.parentElement!);
    return () => see.disconnect();
  }, []);
  return <h2 className={`text-[var(--pen)] ${/\bw-/.test(className) ? "w-full" : "w-fit"}`}><Ink ref={ref} name={name} label={label} className={`written ${className}`} /></h2>;
}

function Page() {
  return (
    <div className="relative mx-auto w-full max-w-[400px] rotate-[-1.2deg] border-[1.5px] border-line bg-raised px-9 py-10 shadow-[0_18px_50px_rgb(0_0_0/0.08)] max-sm:px-6 max-sm:py-7" style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}>
      <p className="text-[13px] text-ink-2">4.2 Simple machines</p>
      <p className="mt-4 text-[16px] leading-[1.65]">A lever is a rigid bar free to rotate about a fixed point, the fulcrum. In equilibrium the moments of the two forces about the fulcrum are equal in magnitude:</p>
      <p className="my-4 text-center" dangerouslySetInnerHTML={{ __html: renderMath("F_1 d_1 = F_2 d_2") }} />
      <svg viewBox="0 0 320 96" className="my-3 w-full" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden>
        <path d="M20 54H300M98 54l12 20H86ZM38 22v28M34 43l4 8 4-8M288 32v18M284 43l4 8 4-8" /><g fill="currentColor" stroke="none" fontSize="13" fontStyle="italic"><text x="46" y="30">F₁</text><text x="266" y="38">F₂</text><text x="62" y="70">d₁</text><text x="188" y="70">d₂</text></g>
      </svg>
      <p className="text-center text-[13px] text-ink-2">Fig. 4.3. Lever in equilibrium</p>
      <p className="mt-5 text-[16px] leading-[1.65]">Hence a small force acting at a large distance balances a large force acting at a small distance.</p>
      <p className="mt-7 text-center text-[13px] text-ink-2">71</p>
    </div>
  );
}

const KIT = [["Notes", "With the drawings in place. Click a paragraph to hear that part again."], ["Cards", "They come back just before you would forget them."], ["Podcast", "Two people talk it through while you are on the bus."], ["Quiz", "A wrong answer gets a reason and, if you like, a drawing."]] as const;

function Card() {
  const [open, setOpen] = useState(false);
  const side = "absolute inset-0 grid place-items-center rounded-3xl border-[1.5px] border-line bg-raised p-9 text-center text-[clamp(21px,2vw,26px)] leading-[1.4] text-balance [backface-visibility:hidden]";
  return (
    <button type="button" onClick={() => setOpen(!open)} aria-label={open ? "Show the question" : "Show the answer"} className="block h-80 w-full [perspective:1400px]">
      <motion.span initial={false} animate={{ rotateY: open ? 180 : 0 }} transition={{ duration: 0.45, ease: [0.3, 0.7, 0.2, 1] }} className="relative block size-full [transform-style:preserve-3d]">
        <span className={side} aria-hidden={open}><span>Which step of the Krebs cycle gives FADH₂?<span className="mt-5 block text-[16px] text-ink-2">Think first, then turn the card</span></span></span>
        <span className={`${side} [transform:rotateY(180deg)]`} aria-hidden={!open}><span>Succinate becoming fumarate. FAD takes the two hydrogens.<span className="mt-5 block text-[16px] text-ink-2">See you again in 3 days</span></span></span>
      </motion.span>
    </button>
  );
}

const INSIDE = [["Hears you", "Saaras V4", "in real time, also when you mix languages"], ["Thinks", "Sarvam 105B", "writes what is said and what is drawn, in one stream"], ["Speaks", "Bulbul V4 Flash", "starts before the sentence is written to its end"], ["Knows when to stop", "Sarvam Prism", "tells a question from a nod in a moment"], ["Reads your book", "Document AI", "scans and photos too, page by page"], ["Translates", "Sarvam Translate", "your notes, into any of the eleven languages"]] as const;

const ASKED = [
  ["Does it cost anything?", "Eklavya is free and open source. The website gives you a few free lessons a day. For more, add your own key from Sarvam, which comes with some free credit."],
  ["What can I learn with it?", "Whatever can be explained: school subjects, exam topics, how UPI works, why bread rises. For recent facts it searches the web and names its sources."],
  ["Can it be wrong?", "Yes, like every teacher. It shows where a fact comes from when it looked it up, and the page when it teaches from your book. For an exam, check what matters."],
  ["Which languages does it speak?", "English, Hindi, Bengali, Tamil, Telugu, Gujarati, Kannada, Malayalam, Marathi, Punjabi and Odia. You can mix two of them, as people do."],
  ["Where are my lessons?", "On your own device. There are no accounts and nobody counts what you learn. What you say, type and upload goes to Sarvam to be answered."],
  ["Do I need a microphone?", "No. You can type every question and read every sentence. Talking is only quicker."],
] as const;

/** He stands in front of the words, and his arrow leaves when the page is scrolled. */
function Hero() {
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = gsap.context(() => {
      gsap.from("[data-archer]", { xPercent: 9, opacity: 0, duration: 1.1, delay: 0.35, ease: "power3.out" });
      gsap.to("[data-archer]", { yPercent: 7, ease: "none", scrollTrigger: { trigger: box.current, start: "top top", end: "bottom top", scrub: true } });
    }, box);
    return () => ctx.revert();
  }, []);
  return (
    <section ref={box} className="relative overflow-hidden">
      <div className={`${wide} relative flex min-h-[calc(100svh-4.5rem)] flex-col justify-center pt-4 pb-14 lg:min-h-[min(calc(100svh-4.5rem),900px)] max-lg:justify-start max-lg:pt-8 max-lg:pb-0`}>
        <Word1 />
        <div className="relative z-2 mt-[clamp(22px,2.4vw,36px)] max-w-[36rem]">
          <p className={lead}>Eklavya talks, draws on the board while it talks, and stops the moment you interrupt. You bring the question. In eleven languages.</p>
          <div className="mt-7 flex flex-wrap gap-3"><a href={DOWNLOAD} className={plain}>Download for Windows</a></div>
        </div>
        <div data-archer className="absolute right-[1%] bottom-0 z-1 h-[96%] max-h-[800px] max-lg:relative max-lg:right-auto max-lg:mt-6 max-lg:ml-auto max-lg:mr-[4%] max-lg:h-auto max-lg:max-h-none max-lg:w-[66%] sm:max-lg:w-[44%]"><Figure name="archer" label="Eklavya, a young archer with a peacock feather in his hair, draws his bow" className="h-full max-lg:h-auto max-lg:w-full" /></div>
      </div>
    </section>
  );
}

function Word1() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => { const t = setTimeout(() => ref.current?.classList.add("on"), 120); return () => clearTimeout(t); }, []);
  return <h1 className="relative w-fit text-[var(--pen)]"><Ink ref={ref} name="teach" label="Teach yourself anything" className="written h-[clamp(330px,min(60svh,49vw),600px)] max-lg:h-auto max-lg:w-[min(90vw,620px)]" /></h1>;
}

function Story() {
  return (
    <section id="story" className={`${wide} scroll-mt-24 pt-40 max-sm:pt-28`}>
      <div className="grid items-end gap-x-16 gap-y-12 lg:grid-cols-[1.08fr_1fr]">
        <Figure name="clay" label="Eklavya kneels and shapes a teacher out of clay" className="w-full max-w-[640px] max-lg:order-2 max-lg:mx-auto" />
        <div className="lg:pb-10">
          <Word name="taught" label="He taught himself" className="w-[min(100%,560px)] lg:-ml-24 lg:w-[660px]" />
          <div className="mt-10 max-w-[31rem] text-[clamp(18px,1.6vw,21px)] leading-[1.6]">
            <p>Eklavya wanted to master the bow. So he shaped a teacher out of clay, stood it in the forest, and practised in front of it every single day. The clay never said a word. He became one of the finest archers of the Mahabharata.</p>
            <p className="mt-5">The wish to learn was always enough. This is for everyone who has it: a teacher of your own, made for your question. Only this one answers.</p>
          </div>
        </div>
      </div>
    </section>
  );
}

/** One more arrow, along the same line as the one before. */
function Practise() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = gsap.context(() => {
      const t = gsap.timeline({ scrollTrigger: { trigger: box.current, start: "top 45%", toggleActions: "restart none none none" } });
      t.fromTo("[data-arrow]", { x: () => -box.current!.clientWidth * 0.8 }, { x: 0, duration: 0.5, ease: "power1.in" })
        .fromTo("[data-arrow]", { rotate: 0 }, { keyframes: { rotate: [0, 1.6, -1.2, 0.6, 0] }, duration: 0.5, ease: "none" })
        .fromTo("[data-tree]", { x: 0 }, { keyframes: { x: [0, 5, -3, 1, 0] }, duration: 0.35, ease: "none" }, "<");
    }, box);
    return () => ctx.revert();
  }, []);
  return (
    <section id="practise" className="scroll-mt-10 overflow-hidden pt-36 max-sm:pt-24">
      <div ref={box} className="relative">
        <div data-tree className="ml-auto w-[min(100%,1500px)] [mask-image:linear-gradient(transparent,black_16%)] max-md:w-[150%] max-md:-ml-[50%]"><Ink name="tree" label="An old tree with a target on it, full of arrows" /></div>
        <div className="absolute top-0 right-0 aspect-[2400/1440] w-[min(100%,1500px)] max-md:w-[150%]"><span data-arrow className="absolute block origin-right" style={{ right: "35.4%", top: "47.6%", width: "17.4%" }}><Ink name="arrow" /></span></div>
        <div className="absolute inset-x-0 top-0 max-md:static">
          <div className={wide}>
            <Word name="practise" label="Practise" className="w-[min(100%,clamp(280px,46vw,680px))]" />
            <p className={`${lead} mt-7 max-w-[25rem] lg:max-w-[29rem]`}>He shot one arrow after another until they met in the same place. After each lesson your notes, cards, a quiz and a podcast are ready, and the cards come back just before you would forget them.</p>
          </div>
        </div>
      </div>
      <div className={`${wide} mt-16 grid items-center gap-x-24 gap-y-10 max-sm:mt-10 md:grid-cols-[1fr_1.25fr]`}>
        <Card />
        <dl>{KIT.map(([name, text]) => <div key={name} className="grid gap-x-6 gap-y-1 border-t-[1.5px] border-line py-5 sm:grid-cols-[7.5rem_1fr]"><dt className="text-[24px] leading-[1.3] font-[560]">{name}</dt><dd className="text-[18px] leading-[1.5] text-ink-2">{text}</dd></div>)}</dl>
      </div>
    </section>
  );
}

/** The library of the app itself, with the three written lessons in it. */
function Library() {
  const [shelf, setShelf] = useState<Shelf>("Lessons");
  const [ready, setReady] = useState(false);
  const things = useMemo(() => ({ lessons: exampleLessons(), books: [], learner: { hard: [] } }), []);
  useEffect(() => {
    for (const [key, src] of EXAMPLE_PICTURES) given.set(key, src);
    void fontsReady().then(() => setReady(true));
  }, []);
  return (
    <section id="library" className={`${wide} scroll-mt-24 pt-40 max-sm:pt-24`}>
      <div className="flex items-end justify-between gap-x-16 gap-y-8 max-md:flex-col max-md:items-start">
        <Word name="keep" label="Keep" className="h-[clamp(150px,21vw,300px)]" />
        <p className={`${lead} max-w-[29rem] pb-20 max-md:pb-0`}>Lessons, notes, cards, quizzes, podcasts and every drawing: all on your own shelf, one click away. Go through it here. These three are open for you.</p>
      </div>
      <div className="relative -mt-[clamp(22px,3.4vw,50px)] h-[760px] overflow-hidden rounded-t-[2rem] border-x-[1.5px] border-t-[1.5px] border-line bg-ground pt-10 [mask-image:linear-gradient(black_82%,transparent)] max-md:mt-8 max-sm:h-[660px] max-sm:rounded-t-3xl max-sm:pt-7">
        {ready && <Vault things={things} shelf={shelf} onShelf={setShelf} reload={() => {}} onAsk={() => {}} onBook={() => {}} still
          onPractice={() => { location.href = "/learn#lesson/example-feather/cards"; }}
          onOpen={(id, part) => { location.href = `/learn#lesson/${id}${part ? `/${part.toLowerCase()}` : ""}`; }} />}
      </div>
    </section>
  );
}

function Yours() {
  return (
    <section id="yours" className={`${wide} scroll-mt-24 pt-36 pb-44 max-sm:pt-24 max-sm:pb-28`}>
      <div className="grid gap-x-24 gap-y-12 lg:grid-cols-[1fr_1.35fr]">
        <div>
          <Word name="yours" label="Yours" className="w-[min(100%,440px)]" />
          <p className={`${lead} mt-9 max-w-[27rem]`}>Free, open source and on your own device. Hearing, thinking, speaking and reading run on models from Sarvam in Bengaluru, built for Indian languages from the start.</p>
          <dl className="mt-8 max-w-[27rem]">{INSIDE.map(([what, model]) => <div key={what} className="flex justify-between gap-6 border-t-[1.5px] border-line py-2.5 text-[17px]"><dt className="text-ink-2">{what}</dt><dd className="font-medium">{model}</dd></div>)}</dl>
        </div>
        <div>{ASKED.map(([q, a]) => (
          <details key={q} name="asked" className="group border-t-[1.5px] border-line last:border-b-[1.5px]">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-[21px] leading-[1.3] font-medium [&::-webkit-details-marker]:hidden">{q}<span className="shrink-0 transition-transform duration-200 group-open:rotate-45"><Icon icon={Add01Icon} /></span></summary>
            <p className="max-w-[38em] pb-6 text-[18px] leading-[1.6] text-ink-2">{a}</p>
          </details>
        ))}<p className="mt-6 text-[17px] text-ink-2">The <a href="/docs" className="border-b-[1.5px] border-line text-ink hover:border-peacock">docs</a> explain everything else.</p></div>
      </div>
    </section>
  );
}

const dots = <div aria-hidden className="absolute inset-0" style={{ backgroundImage: "radial-gradient(var(--line) 1.1px, transparent 1.2px)", backgroundSize: "26px 26px", maskImage: "linear-gradient(transparent, #000 12%, #000 80%, transparent)" }} />;

function Landing() {
  return (
    <MotionConfig reducedMotion="user">
      <Nav />
      <main>
        <Hero />
        <Story />

        <section id="ask" className="scroll-mt-24 pt-40 max-sm:pt-28">
          <div className={`${wide} flex items-end gap-x-14 gap-y-7 max-md:flex-col max-md:items-start`}>
            <Word name="ask" label="Ask" className="h-[clamp(140px,19vw,270px)]" />
            <p className={`${lead} max-w-[29rem] md:pb-7`}>Say it or type it, the way you would ask a friend. It starts to talk within a moment, and everything it says appears on the board while you listen.</p>
          </div>
          <div className="relative mt-8">{dots}<div className="relative mx-auto max-w-[1280px]"><Board script={SKY} crop={0.3} low>{(stage, state) => <Again stage={stage} state={state} note="An example lesson, without sound." />}</Board></div></div>
        </section>

        <section id="interrupt" className={`${wide} scroll-mt-24 pt-40 max-sm:pt-24`}>
          <Word name="interrupt" label="Interrupt" className="w-[min(100%,1000px)]" />
          <p className={`${lead} mt-6 ml-auto max-w-[33rem] max-md:ml-0`}>The voice stops mid-word and the pen stops mid-line. You get your answer on the same board, and then the lesson goes on from where it was. Try it while it draws.</p>
          <div className="mt-6">
            <Board script={KREBS} crop={0.2}>{(stage, state) => (
              <>
                <div className="flex flex-wrap justify-center gap-x-8 gap-y-1">
                  {QUESTIONS.map((q) => <button key={q.ask} type="button" lang={q.lang} disabled={state.orb === "held"} onClick={() => stage.interrupt(q.ask, q.answer, q.back)} className="border-b-2 border-line px-1 py-1.5 font-hand text-[24px] transition-colors duration-150 hover:border-peacock disabled:opacity-50 max-sm:text-[21px]">{q.ask}</button>)}
                </div>
                <div className="mt-3 h-6">{state.over && <Again stage={stage} state={state} note="" />}</div>
              </>
            )}</Board>
          </div>
        </section>

        <section id="look" className={`${wide} scroll-mt-24 pt-40 max-sm:pt-24`}>
          <div className="flex items-end justify-between gap-x-14 gap-y-7 max-md:flex-col max-md:items-start">
            <p className={`${lead} max-w-[29rem] max-md:order-2 md:pb-7`}>Some things have to be seen: a heart, a fort, a cell under the microscope. When a drawing is not enough, a real picture goes on the board, and the teacher shows you where to look.</p>
            <Word name="look" label="Look" className="h-[clamp(130px,18vw,250px)]" />
          </div>
          <div className="mt-10"><Board script={FEATHER} pictures={FEATHER_PICTURE} crop={0.12}>{(stage, state) => state.over && <Again stage={stage} state={state} note="" />}</Board></div>
          <div className="mt-24 grid items-center gap-x-14 gap-y-12 lg:grid-cols-[0.62fr_1fr]">
            <Page />
            <div><h3 className={h3}>Bring the page you are stuck on</h3><p className={`${lead} mt-4 max-w-[32rem]`}>A chapter, a paper, or a photo of your textbook. Eklavya reads it, teaches from it, and tells you which page it is talking about.</p><div className="mt-4"><Board script={LEVER} sketches={LEVER_SKETCH} crop={0.1} /></div></div>
          </div>
        </section>

        <section id="languages" className={`${wide} scroll-mt-24 pt-36 max-sm:pt-24`}>
          <h2 className={`${h3} max-w-[13em]`}>It speaks the language you think in</h2>
          <Languages />
        </section>

        <Practise />
        <Library />
        <Yours />
      </main>
      <Footer />
    </MotionConfig>
  );
}

createRoot(document.getElementById("root")!).render(<Landing />);
