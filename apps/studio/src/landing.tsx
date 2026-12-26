import { Add01Icon } from "@hugeicons/core-free-icons";
import { MotionConfig, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { fontsReady } from "./board/measure";
import { given } from "./board/panels";
import { Demo } from "./landing/Demo";
import { Morphing } from "./landing/Sentence";
import { Valley } from "./landing/Valley";
import { EXAMPLE_PICTURES, exampleLessons } from "./live/examples";
import "./styles.css";
import { DOWNLOAD, Footer, Nav, plain, strong, wide } from "./site/Site";
import { Icon } from "./ui/Icon";
import { Vault, type Shelf } from "./ui/Vault";

const h2 = "font-display text-[clamp(38px,5.2vw,76px)] leading-[1.02] text-balance";
const lead = "text-[clamp(18px,1.6vw,21px)] leading-[1.5] text-ink-2";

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

const ASKED = [
  ["Does it cost anything?", "Eklavya is free and open source. The website gives you a few free lessons a day. For more, add your own key from Sarvam, which comes with some free credit."],
  ["What can I learn with it?", "Whatever can be explained: school subjects, exam topics, how UPI works, why bread rises. For recent facts it searches the web and names its sources."],
  ["Can it be wrong?", "Yes, like every teacher. It shows where a fact comes from when it looked it up, and the page when it teaches from your book. For an exam, check what matters."],
  ["Which languages does it speak?", "English, Hindi, Bengali, Tamil, Telugu, Gujarati, Kannada, Malayalam, Marathi, Punjabi and Odia. You can mix two of them, as people do."],
  ["Where are my lessons?", "On your own device. There are no accounts and nobody counts what you learn. What you say, type and upload goes to Sarvam to be answered."],
  ["Do I need a microphone?", "No. You can type every question and read every sentence. Talking is only quicker."],
] as const;

/** The mark of Sarvam as it comes from them: black by day, white by night. */
const Powered = () => (
  <p className="flex items-center gap-3 text-[17px] text-ink-2">Powered by
    <a href="https://www.sarvam.ai" className="py-2" aria-label="Sarvam"><img src="/brand/sarvam-black.svg" alt="Sarvam" width={202} height={32} className="day-only h-[19px] w-auto" /><img src="/brand/sarvam-white.svg" alt="Sarvam" width={202} height={32} className="night-only h-[19px] w-auto" /></a>
  </p>
);

function Hero() {
  const text = useRef<HTMLDivElement>(null);
  return (
    <section className="relative h-[calc(100svh-4.5rem)] max-h-[1100px] min-h-[640px] overflow-hidden max-sm:min-h-[760px]">
      <Valley clear={text} />
      <div className={`${wide} relative pt-[clamp(16px,4.5svh,64px)]`}>
        <div ref={text} className="w-fit">
          <h1 className="font-display text-[clamp(56px,min(9.4vw,15.5svh),150px)] leading-[0.9] tracking-[-0.015em]">Teach<br />yourself<br />anything</h1>
          <p className={`${lead} mt-[clamp(18px,2vw,30px)] max-w-[27rem]`}>Ask, and Eklavya talks and draws on the board until you understand. Interrupt it whenever you like, in eleven languages.</p>
          <div className="mt-7 flex flex-wrap gap-3"><a href={DOWNLOAD} className={plain}>Download for Windows</a></div>
          <div className="mt-5"><Powered /></div>
        </div>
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
    <section id="library" className={`${wide} scroll-mt-24 pt-44 max-sm:pt-28`}>
      <div className="grid items-end gap-x-16 gap-y-5 md:grid-cols-[1.2fr_1fr]">
        <h2 className={h2}>What you learn stays with you</h2>
        <p className={`${lead} max-w-[29rem] md:pb-2`}>After each lesson your notes, cards, a quiz and a podcast are ready. Everything is on your own shelf. Go through it, these three are open for you.</p>
      </div>
      <div className="mt-12 h-[760px] overflow-hidden rounded-t-[2rem] border-x-[1.5px] border-t-[1.5px] border-line bg-ground pt-10 [mask-image:linear-gradient(black_82%,transparent)] max-sm:mt-8 max-sm:h-[660px] max-sm:rounded-t-3xl max-sm:pt-7">
        {ready && <Vault things={things} shelf={shelf} onShelf={setShelf} reload={() => {}} onAsk={() => {}} onBook={() => {}} still
          onPractice={() => { location.href = "/learn#lesson/example-feather/cards"; }}
          onOpen={(id, part) => { location.href = `/learn#lesson/${id}${part ? `/${part.toLowerCase()}` : ""}`; }} />}
      </div>
      <div className="mt-16 grid items-center gap-x-24 gap-y-10 max-sm:mt-10 md:grid-cols-[1fr_1.25fr]">
        <Card />
        <dl>{KIT.map(([name, text]) => <div key={name} className="grid gap-x-6 gap-y-1 border-t-[1.5px] border-line py-5 sm:grid-cols-[7.5rem_1fr]"><dt className="text-[24px] leading-[1.3] font-[560]">{name}</dt><dd className="text-[18px] leading-[1.5] text-ink-2">{text}</dd></div>)}</dl>
      </div>
    </section>
  );
}

function Asked() {
  return (
    <section id="asked" className={`${wide} scroll-mt-24 pt-44 pb-44 max-sm:pt-28 max-sm:pb-28`}>
      <div className="grid gap-x-24 gap-y-10 lg:grid-cols-[1fr_1.35fr]">
        <h2 className={h2}>Before you begin</h2>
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

function Landing() {
  return (
    <MotionConfig reducedMotion="user">
      <Nav />
      <main>
        <Hero />
        <section id="demo" className={`${wide} scroll-mt-24 pt-36 max-sm:pt-24`}>
          <h2 className={`${h2} mx-auto mb-10 max-w-[13em] text-center max-sm:mb-7`}>A teacher that draws while it talks</h2>
          <Demo />
        </section>
        <section id="languages" className={`${wide} scroll-mt-24 pt-40 max-sm:pt-24`}><Morphing /></section>
        <Library />
        <Asked />
      </main>
      <Footer />
    </MotionConfig>
  );
}

createRoot(document.getElementById("root")!).render(<Landing />);
