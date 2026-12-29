import { due } from "@eklavya/engine";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { given } from "../board/panels";
import { EXAMPLE_PICTURES, exampleLessons } from "../live/examples";
import { Cover } from "../ui/Cover";
import { Deck } from "../ui/Deck";
import type { Lesson } from "../live/store";
import { Sleeve } from "../ui/KitDrawer";
import { Player } from "../ui/Player";
import { Question } from "../ui/QuizPlay";
import { LINES, PARTS, SECONDS, murmur } from "./podcast";

for (const [key, src] of EXAMPLE_PICTURES) given.set(key, src);

/** True while a part of the page can be seen. */
function useSeen<T extends Element>(): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => { const o = new IntersectionObserver(([e]) => setSeen(!!e?.isIntersecting), { threshold: 0.35 }); o.observe(ref.current!); return () => o.disconnect(); }, []);
  return [ref, seen];
}

const Panel = ({ name, about, className = "", children, box }: { name: string; about: string; className?: string; children: ReactNode; box?: React.Ref<HTMLElement> }) => (
  <article ref={box} aria-label={name} className={`relative flex flex-col overflow-hidden rounded-[2rem] ${className}`}>
    <header className="px-9 pt-8 max-sm:px-6 max-sm:pt-6"><h3 className="font-display text-[clamp(30px,2.7vw,40px)] leading-[1.1]">{name}</h3><p className="mt-1.5 max-w-[27em] text-[17px] leading-[1.5] text-ink-2">{about}</p></header>
    {children}
  </article>
);

/** What is made from a lesson, to be tried here: these are the parts of the application itself. */
export function Kept() {
  const lessons = useMemo(() => exampleLessons(), []);
  const [feather, sky, curd] = lessons as [typeof lessons[0], typeof lessons[0], typeof lessons[0]];
  const pile = useMemo(() => [[feather, 0], [sky, 2], [sky, 0], [feather, 3], [curd, 0], [feather, 1], [feather, 2], [sky, 3]].map(([l, i]) => ({ lesson: l as typeof feather, card: due((l as typeof feather).kit.cards!)[i as number]! })), [feather, sky, curd]);
  const [again, setAgain] = useState(0);
  const questions = useMemo(() => [sky.kit.quiz![0]!, feather.kit.quiz![1]!, sky.kit.quiz![1]!, curd.kit.quiz![0]!, feather.kit.quiz![3]!], [sky, feather, curd]);
  const [asked, setAsked] = useState(0);
  const [answered, setAnswered] = useState(false);
  const [quiz, quizSeen] = useSeen<HTMLElement>();
  const [started, setStarted] = useState(false);
  /** The clock begins when somebody reaches for the quiz, not when it is scrolled past. */
  const [touched, setTouched] = useState(false);
  const touch = () => setTouched(true);
  useEffect(() => { if (quizSeen) setStarted(true); }, [quizSeen]);
  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <Panel name="Cards" about="With pictures, drawings and gaps. They come back just before you would forget them." className="bg-line/50 lg:col-span-5">
        <div className="flex flex-1 items-center px-6 pt-8 pb-6 [--deck:19.5rem]"><Deck key={again} start={pile} onAnswer={() => {}} keys={false} end={(known, all) => (
          <div className="mx-auto text-center"><p className="font-display text-[88px] leading-none">{known}<span className="text-[0.45em] text-ink-2"> of {all}</span></p><p className="mt-3 text-[18px] text-ink-2">you knew at once.</p><button type="button" onClick={() => setAgain(again + 1)} className="mt-6 h-13 rounded-full bg-ink px-7 text-[17px] font-medium text-ground">Once more</button></div>
        )} /></div>
      </Panel>
      <Panel box={quiz} name="Quiz" about="Against the clock if you like, and every wrong answer is explained." className="border-[1.5px] border-line bg-raised lg:col-span-7">
        <div onPointerMove={touch} onPointerDown={touch} onFocus={touch} className="relative min-h-[40rem] flex-1 px-9 pt-9 pb-9 max-sm:min-h-[44rem] max-sm:px-6">{started && <Question key={asked} item={questions[asked % questions.length]!} seed={asked + 3} timed waits={!touched} onDone={() => setAnswered(true)} last={false} onNext={() => { setAnswered(false); setAsked(asked + 1); }} />}{!answered && <p className="absolute inset-x-9 bottom-9 rounded-2xl bg-line/40 px-6 py-5 text-[17px] leading-[1.5] text-ink-2 max-sm:inset-x-6 max-sm:bottom-6">Choose one. If it is wrong, the reason appears here, and why the right one is right.</p>}</div>
      </Panel>
      <Listen lesson={sky} />
      <Panel name="Notes" about="Ready when the lesson ends, with its drawings." className="border-[1.5px] border-line bg-raised lg:col-span-5">
        <div className="relative mx-9 mt-7 block h-[34rem] overflow-hidden max-sm:mx-6">
          <span className="block font-display text-[30px] leading-[1.1] text-balance">{feather.title}</span>
          <span className="mt-3 block text-[18px] leading-[1.5] font-medium">{feather.kit.notes!.summary}</span>
          <span className="mt-5 block h-64"><Cover lesson={feather} panel={1} part /></span>
          <span className="mt-5 block font-display text-[23px] leading-[1.2]">{feather.kit.notes!.sections[1]!.title}</span>
          <span className="mt-2 block text-[17px] leading-[1.55] text-ink-2">{feather.kit.notes!.sections[1]!.paragraphs[0]!.text}</span>
          <span aria-hidden className="absolute inset-x-0 bottom-0 h-32 bg-linear-to-t from-raised to-transparent" />
        </div>
      </Panel>
    </div>
  );
}

function Listen({ lesson }: { lesson: Lesson }) {
  const [box, seen] = useSeen<HTMLDivElement>();
  const [playing, setPlaying] = useState(true);
  const clock = useRef({ at: 0, since: 0 });
  const runs = seen && playing;
  useEffect(() => {
    const c = clock.current;
    if (!runs) return;
    c.since = performance.now();
    return () => { c.at = (c.at + (performance.now() - c.since) / 1000) % SECONDS; c.since = 0; };
  }, [runs]);
  const now = useCallback(() => { const { at, since } = clock.current; return (at + (since ? (performance.now() - since) / 1000 : 0)) % SECONDS; }, []);
  const bands = useCallback((t: number) => (clock.current.since ? murmur(t) : ([0, 0, 0] as [number, number, number])), []);
  return (
    <article ref={box} data-ground="land" aria-label="Podcast" style={{ "--peacock": "#f2b63c", "--turmeric": "#8fd3e4" } as CSSProperties} className="flex h-[44rem] flex-col overflow-hidden rounded-[2rem] bg-ground text-ink lg:col-span-7">
      <header className="px-9 pt-8 max-sm:px-6 max-sm:pt-6"><h3 className="font-display text-[clamp(30px,2.7vw,40px)] leading-[1.1]">Podcast</h3><p className="mt-1.5 max-w-[27em] text-[17px] leading-[1.5] text-ink-2">Two voices talk the lesson through, and you read along. This page keeps quiet; the app does not.</p></header>
      <div className="min-h-0 flex-1 max-sm:-mx-0 sm:px-3"><Player small title={lesson.title} parts={PARTS} cover={<Sleeve lesson={lesson} />} lines={LINES} seconds={SECONDS} now={now} bands={bands} playing={playing} lang="en" onToggle={() => setPlaying(!playing)}
        onJump={(to) => { clock.current.at = Math.min(SECONDS - 0.1, Math.max(0, to)); if (clock.current.since) clock.current.since = performance.now(); }} /></div>
    </article>
  );
}
