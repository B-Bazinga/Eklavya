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
import { Vault, type Shelf } from "./ui/Vault";

gsap.registerPlugin(ScrollTrigger);
const h2 = "text-[clamp(38px,4.9vw,62px)] leading-[1.04] font-[520] tracking-[-0.022em] text-balance [font-stretch:104%]";
const lead = "text-[clamp(18px,1.6vw,21px)] leading-[1.5] text-ink-2";

/** A board on which a lesson plays by itself, with orb and caption under it. */
function Board({ script, sketches, pictures, children, crop = 0 }: { script: string; sketches?: ConstructorParameters<typeof Stage>[2]; pictures?: ConstructorParameters<typeof Stage>[4]; children?: (stage: Stage, state: StageState) => ReactNode; /** The part of the board below that stays empty. */ crop?: number }) {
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
      <div className="relative h-[min(48vw,540px)] max-md:h-[92vw] max-md:max-h-[540px]"><svg ref={svg} className="board !touch-pan-y" role="group" aria-label="A lesson that draws itself" /></div>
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
        gsap.fromTo(line, { clipPath: "inset(-20% 100% -20% 0%)" }, { clipPath: "inset(-20% -5% -20% 0%)", ease: "none", scrollTrigger: { trigger: line, start: "top 92%", end: "top 58%", scrub: 0.4 } });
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

function Story() {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = gsap.fromTo(image.current, { yPercent: -6 }, { yPercent: 6, ease: "none", scrollTrigger: { trigger: image.current!.parentElement, start: "top bottom", end: "bottom top", scrub: true } });
    return () => { t.scrollTrigger?.kill(); t.kill(); };
  }, []);
  return (
    <section id="story" className="pt-44 max-sm:pt-28">
      <div className="h-[min(56vw,720px)] overflow-hidden max-sm:h-[72vw]"><img ref={image} src="/art/eklavya.webp" width="1332" height="738" loading="lazy" alt="Eklavya, a young archer, draws his bow in a forest clearing in front of a clay statue of his teacher" className="h-[114%] w-full -translate-y-[6%] object-cover object-[50%_70%]" /></div>
      <div className={`${wide} mt-14 grid gap-x-24 gap-y-6 md:grid-cols-[1fr_1.2fr]`}>
        <h2 className={h2}>He had no teacher, so he made one</h2>
        <div className="text-[clamp(18px,1.6vw,21px)] leading-[1.6]">
          <p>In the Mahabharata, the great Drona refused to teach Eklavya, because of the family he was born into. So Eklavya shaped a statue of Drona from clay, set it up in the forest and practised before it every day, until few archers could match him.</p>
          <p className="mt-5">Many people still have the will and not the teacher. The class is too full, the tuition too expensive, the book in the wrong language. This is for them.</p>
        </div>
      </div>
    </section>
  );
}

const INSIDE = [["Hears you", "Saaras V4", "in real time, also when you mix languages"], ["Thinks", "Sarvam 105B", "writes what is said and what is drawn, in one stream"], ["Speaks", "Bulbul V4 Flash", "starts before the sentence is written to its end"], ["Knows when to stop", "Sarvam Prism", "tells a question from a nod in a moment"], ["Reads your book", "Document AI", "scans and photos too, page by page"], ["Translates", "Sarvam Translate", "your notes, into any of the eleven languages"]] as const;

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
    <section id="library" className="scroll-mt-18 pt-44 max-sm:pt-24">
      <div className={`${wide} grid items-end gap-x-24 gap-y-6 md:grid-cols-2`}>
        <h2 className={h2}>Every lesson has a place on your shelf</h2>
        <p className={lead}>Your lessons, notes, cards, quizzes, podcasts and every drawing, one click away. Go through them here: these three are open for you.</p>
      </div>
      <div className={`${wide} relative mt-14 h-[760px] overflow-hidden rounded-t-[2rem] border-x-[1.5px] border-t-[1.5px] border-line bg-ground pt-10 [mask-image:linear-gradient(black_82%,transparent)] max-sm:mt-10 max-sm:h-[660px] max-sm:rounded-t-3xl max-sm:pt-7`}>
        {ready && <Vault things={things} shelf={shelf} onShelf={setShelf} reload={() => {}} onAsk={() => {}} onBook={() => {}} still
          onPractice={() => { location.href = "/learn#lesson/example-feather/cards"; }}
          onOpen={(id, part) => { location.href = `/learn#lesson/${id}${part ? `/${part.toLowerCase()}` : ""}`; }} />}
      </div>
    </section>
  );
}

function Night() {
  return (
    <section data-ground="slate" className="relative mt-44 overflow-hidden bg-[#0b1a33] text-ink max-sm:mt-28">
      <img src="/art/night.webp" width="1324" height="736" loading="lazy" alt="A young woman writes in her notebook on a roof at night, beside a small oil lamp" className="block h-[max(56.25vw,560px)] max-h-[900px] w-full object-cover object-[50%_100%] max-md:h-[190vw] max-md:object-[14%_100%]" />
      <div className="absolute inset-x-0 top-0">
        <div className={`${wide} pt-[clamp(56px,6.5vw,120px)] max-md:pt-14`}>
          <div className="max-w-[31rem] md:ml-[42%] md:max-lg:max-w-[23rem]">
            <h2 className={h2}>Ask it five times. Nobody sighs.</h2>
            <p className="mt-6 text-[clamp(18px,1.6vw,21px)] leading-[1.55] text-[#c9d6e6]">It is there at eleven at night, before the exam, in your own language. Say “slower”, say “again”, say “I still don’t get it”, and it finds another way to explain.</p>
          </div>
        </div>
      </div>
    </section>
  );
}

const ASKED = [
  ["Does it cost anything?", "Eklavya is free and open source. The website gives you a few free lessons a day. For more, add your own key from Sarvam, which comes with some free credit."],
  ["What can I learn with it?", "Whatever can be explained: school subjects, exam topics, how UPI works, why bread rises. For recent facts it searches the web and names its sources."],
  ["Can it be wrong?", "Yes, like every teacher. It shows where a fact comes from when it looked it up, and the page when it teaches from your book. For an exam, check what matters."],
  ["Which languages does it speak?", "English, Hindi, Bengali, Tamil, Telugu, Gujarati, Kannada, Malayalam, Marathi, Punjabi and Odia. You can mix two of them, as people do."],
  ["Where are my lessons?", "On your own device. There are no accounts and nobody counts what you learn. What you say, type and upload goes to Sarvam to be answered."],
  ["Do I need a microphone?", "No. You can type every question and read every sentence. Talking is only quicker."],
] as const;

function Asked() {
  return (
    <section className={`${wide} grid gap-x-24 gap-y-8 pt-44 max-sm:pt-24 md:grid-cols-[1fr_1.35fr]`}>
      <div><h2 className={h2}>Before you ask</h2><p className={`${lead} mt-5`}>The <a href="/docs" className="border-b-[1.5px] border-line text-ink hover:border-peacock">docs</a> explain everything else.</p></div>
      <div>{ASKED.map(([q, a]) => (
        <details key={q} name="asked" className="group border-t-[1.5px] border-line last:border-b-[1.5px]">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-[21px] leading-[1.3] font-medium [&::-webkit-details-marker]:hidden">{q}<span className="shrink-0 transition-transform duration-200 group-open:rotate-45"><Icon icon={Add01Icon} /></span></summary>
          <p className="max-w-[38em] pb-6 text-[18px] leading-[1.6] text-ink-2">{a}</p>
        </details>
      ))}</div>
    </section>
  );
}

/** The painting has its own paper, so this part stays light. */
function Closing() {
  return (
    <section data-ground="paper" className="mt-44 bg-[linear-gradient(var(--page),#f9f6f0_16%)] text-ink max-sm:mt-28">
      <div className={`${wide} relative z-1 pt-24 text-center max-sm:pt-16`}>
        <h2 className="mx-auto max-w-[14em] text-[clamp(38px,5.6vw,72px)] leading-[1.03] font-[520] tracking-[-0.026em] text-balance [font-stretch:104%]">What have you always wanted to understand?</h2>
        <div className="mt-9 flex flex-wrap justify-center gap-3"><a href={DOWNLOAD} className={plain}>Download for Windows</a></div>
      </div>
      <img src="/art/banyan.webp" width="1336" height="744" loading="lazy" alt="People of every age read, write and draw under a huge banyan tree, with two peacocks beside them" className="-mt-[13vw] block w-full [mask-image:linear-gradient(transparent,black_34%)] max-md:mt-[-24vw] max-md:h-[118vw] max-md:object-cover max-md:object-[42%_100%]" />
    </section>
  );
}

function Landing() {
  return (
    <MotionConfig reducedMotion="user">
      <Nav />

      <main>
        <section className="pt-20 max-sm:pt-12">
          <div className={`${wide} text-center`}>
            <h1 className="mx-auto max-w-[12em] text-[clamp(44px,7.1vw,92px)] leading-[0.99] font-[520] tracking-[-0.03em] text-balance [font-stretch:106%]">A teacher for everyone who was turned away</h1>
            <p className={`${lead} mx-auto mt-7 max-w-[36em] text-balance`}>Say what you want to understand. Eklavya talks, draws on the board as it talks, and stops the moment you interrupt. In eleven languages.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3"><a href={DOWNLOAD} className={plain}>Download for Windows</a></div>
          </div>
          <div className="relative mt-12 max-sm:mt-10">
            <div aria-hidden className="absolute inset-0" style={{ backgroundImage: "radial-gradient(var(--line) 1.1px, transparent 1.2px)", backgroundSize: "26px 26px", maskImage: "linear-gradient(transparent, #000 12%, #000 80%, transparent)" }} />
            <div className="relative mx-auto max-w-[1280px]"><Board script={SKY} crop={0.32}>{(stage, state) => <Again stage={stage} state={state} note="An example lesson, without sound." />}</Board></div>
          </div>
        </section>

        <section id="interrupt" className={`${wide} scroll-mt-0 pt-40 max-sm:pt-24`}>
          <div className="grid items-end gap-x-24 gap-y-6 md:grid-cols-2">
            <h2 className={h2}>Go on, interrupt</h2>
            <p className={lead}>The sound stops mid-word and the pen stops mid-line. You get your answer on the same board, and then the lesson goes on from where it was. Try it while it draws.</p>
          </div>
          <div className="mt-12">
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

        <section className={`${wide} pt-40 max-sm:pt-24`}>
          <div className="grid items-end gap-x-24 gap-y-6 md:grid-cols-2">
            <h2 className={h2}>Some things have to be seen</h2>
            <p className={lead}>When a drawing is not enough, a real picture goes on the board: a heart, a fort, a cell under the microscope. The teacher finds a free one, checks that it fits, and shows you where to look. Or drop in your own.</p>
          </div>
          <div className="mt-12"><Board script={FEATHER} pictures={FEATHER_PICTURE} crop={0.12}>{(stage, state) => state.over && <Again stage={stage} state={state} note="" />}</Board></div>
        </section>

        <section id="languages" className={`${wide} pt-40 max-sm:pt-24`}>
          <h2 className={`${h2} max-w-[13em]`}>It speaks the language you think in</h2>
          <Languages />
        </section>

        <Night />

        <section className={`${wide} pt-44 max-sm:pt-24`}>
          <div className="grid items-end gap-x-24 gap-y-6 md:grid-cols-2">
            <h2 className={h2}>Bring the page you are stuck on</h2>
            <p className={lead}>A chapter, a paper, or a photo of your textbook. Eklavya reads it, teaches from it, and tells you which page it is talking about.</p>
          </div>
          <div className="mt-14 grid items-center gap-10 lg:grid-cols-[0.62fr_1fr]"><Page /><Board script={LEVER} sketches={LEVER_SKETCH} crop={0.1} /></div>
        </section>

        <Library />

        <section className={`${wide} pt-44 max-sm:pt-24`}>
          <h2 className={`${h2} max-w-[13em]`}>Learn it once, keep it for good</h2>
          <div className="mt-12 grid items-center gap-x-24 gap-y-10 md:grid-cols-[1.25fr_1fr]">
            <dl>{KIT.map(([name, text]) => <div key={name} className="grid gap-x-6 gap-y-1 border-t-[1.5px] border-line py-5 sm:grid-cols-[7.5rem_1fr]"><dt className="text-[24px] leading-[1.3] font-[560]">{name}</dt><dd className="text-[18px] leading-[1.5] text-ink-2">{text}</dd></div>)}</dl>
            <Card />
          </div>
        </section>

        <Story />

        <section className={`${wide} pt-44 max-sm:pt-24`}>
          <div className="grid items-start gap-x-24 gap-y-8 md:grid-cols-[1fr_1.35fr]">
            <div><h2 className={h2}>Made in India, all the way down</h2><p className={`${lead} mt-5`}>Hearing, thinking, speaking and reading run on models from Sarvam in Bengaluru, built for Indian languages from the start.</p></div>
            <dl>{INSIDE.map(([what, model, how]) => <div key={what} className="grid gap-x-6 border-t-[1.5px] border-line py-4 sm:grid-cols-[13rem_1fr]"><dt className="text-[18px] font-medium">{what}</dt><dd className="text-[17px] leading-[1.5] text-ink-2"><span className="text-ink">{model}</span>, {how}</dd></div>)}</dl>
          </div>
        </section>

        <Asked />
        <Closing />
      </main>
      <Footer />
    </MotionConfig>
  );
}

createRoot(document.getElementById("root")!).render(<Landing />);
