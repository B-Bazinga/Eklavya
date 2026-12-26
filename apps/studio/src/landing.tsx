import { Add01Icon } from "@hugeicons/core-free-icons";
import { MotionConfig } from "motion/react";
import { Suspense, lazy, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Morphing } from "./landing/Sentence";
import { Valley } from "./landing/Valley";
import "./styles.css";
import { Download, Footer, Nav, plain, strong, wide } from "./site/Site";
import { Icon } from "./ui/Icon";
import { Ink } from "./ui/Ink";

// The two parts with the whole application in them come after the first picture is there.
const Demo = lazy(() => import("./landing/Demo").then((m) => ({ default: m.Demo })));
const Kept = lazy(() => import("./landing/Kept").then((m) => ({ default: m.Kept })));

const h2 = "font-display text-[clamp(38px,5.2vw,76px)] leading-[1.02] text-balance";
const ASKED = [
  ["Does it cost anything?", "Eklavya is free and open source. The website gives you a few free lessons a day. For more, add your own key from Sarvam, which comes with some free credit."],
  ["What can I learn with it?", "Whatever can be explained: school subjects, exam topics, how UPI works, why bread rises. For recent facts it searches the web and names its sources."],
  ["Can it be wrong?", "Yes, like every teacher. It shows where a fact comes from when it looked it up, and the page when it teaches from your book. For an exam, check what matters."],
  ["Which languages does it speak?", "English, Hindi, Bengali, Tamil, Telugu, Gujarati, Kannada, Malayalam, Marathi, Punjabi and Odia. You can mix two of them, as people do."],
  ["Where are my lessons?", "On your own device. There are no accounts and nobody counts what you learn. What you say, type and upload goes to Sarvam to be answered."],
  ["Do I need a microphone?", "No. You can type every question and read every sentence. Talking is only quicker."],
] as const;

/** The sign of Sarvam as it comes from them: black by day, white by night. It begins where the words in the buttons above it begin. */
const Powered = () => (
  <a href="https://www.sarvam.ai" className="inline-flex h-13 items-center gap-2.5 px-7 text-[17px] text-ink-2 transition-colors duration-150 hover:text-ink" aria-label="Powered by Sarvam">Powered by
    <img src="/brand/sarvam-mark-black.svg" alt="" width={32} height={32} className="day-only size-8" /><img src="/brand/sarvam-mark-white.svg" alt="" width={32} height={32} className="night-only size-8" />
  </a>
);

function Hero() {
  const text = useRef<HTMLDivElement>(null);
  return (
    <section className="relative h-[calc(100svh-10.5rem)] max-h-[1060px] min-h-[600px] overflow-hidden max-sm:min-h-[740px]">
      <Valley clear={text} />
      <div className={`${wide} relative pt-[clamp(16px,6svh,84px)]`}>
        <div ref={text} className="w-fit">
          {/* The T begins a little inside its box; the margin puts it on the same line as everything below. */}
          <h1 className="-ml-[0.032em] font-display text-[clamp(56px,min(9.8vw,17svh),164px)] leading-[0.9] tracking-[-0.015em]">Teach<br />yourself<br />anything</h1>
          <p className="mt-[clamp(20px,2.4vw,34px)] text-[clamp(20px,1.7vw,24px)] leading-[1.4]">Ask. It talks, and draws while you listen.</p>
          <div className="mt-7 flex flex-wrap items-center gap-3"><Download className={strong} /></div>
          <div className="mt-3"><Powered /></div>
        </div>
      </div>
    </section>
  );
}

function Asked() {
  return (
    <section id="asked" className={`${wide} scroll-mt-24 pt-44 pb-44 max-sm:pt-28 max-sm:pb-28`}>
      <div className="grid gap-x-24 gap-y-10 lg:grid-cols-[1fr_1.35fr]">
        <div className="flex flex-col lg:min-h-full">
          <h2 className={h2}>Before you begin</h2>
          <p className="mt-5 max-w-[22em] text-[20px] leading-[1.5] text-ink-2">What people ask first. For everything else, there is somebody here who likes questions.</p>
          <Ink name="nest" label="A weaver bird builds its nest" className="mt-9 w-[13rem] max-lg:hidden" />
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

function Landing() {
  return (
    <MotionConfig reducedMotion="user">
      <Nav />
      <main>
        <Hero />
        <section id="demo" className={`${wide} scroll-mt-24 pt-12`}>
          <h2 className={`${h2} mx-auto mb-10 max-w-[13em] text-center max-sm:mb-7`}>A teacher that draws while it talks</h2>
          <Suspense fallback={<div className="h-[min(860px,92svh)]" />}><Demo /></Suspense>
        </section>
        <section id="languages" className={`${wide} scroll-mt-24 pt-40 max-sm:pt-24`}><Morphing /></section>
        <section id="library" className={`${wide} scroll-mt-24 pt-44 max-sm:pt-28`}><h2 className={`${h2} mx-auto mb-12 max-w-[11em] text-center max-sm:mb-8`}>What you learn stays with you</h2><Suspense fallback={<div className="h-[95rem]" />}><Kept /></Suspense></section>
        <Asked />
      </main>
      <Footer />
    </MotionConfig>
  );
}

createRoot(document.getElementById("root")!).render(<Landing />);
