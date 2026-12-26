import { ArrowRight01Icon, Cancel01Icon, Clock01Icon, PencilEdit02Icon, Tick02Icon, VolumeHighIcon } from "@hugeicons/core-free-icons";
import { shuffled, type QuizItem } from "@eklavya/engine";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { TONES } from "./Deck";
import { Doodle } from "./Doodle";
import { Icon, pill, strong } from "./Icon";
import { Rich } from "./Rich";

const SECONDS = { choice: 30, truth: 20, order: 45 } as const;
const LETTERS = "ABCDE";
type Given = { right: boolean; /** The option that was chosen, by its place in the item. */ chose: number | null; seconds: number };
export type Outcome = { right: number; of: number; seconds: number };

const kindOf = (q: QuizItem) => q.kind ?? "choice";
const Letter = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => <span aria-hidden className={`grid size-11 shrink-0 place-items-center rounded-xl font-display text-[23px] leading-none transition-colors duration-200 ${className}`}>{children}</span>;

/** The time that is left, as a ring that burns down. It turns red at the end. */
function Clock({ all, left }: { all: number; left: number }) {
  return (
    <span role="timer" aria-label={`${Math.ceil(left)} seconds left`} className={`relative grid size-14 shrink-0 place-items-center text-[18px] font-semibold tabular-nums transition-colors duration-300 ${left <= 5 ? "text-sindoor" : ""}`}>
      <svg aria-hidden viewBox="0 0 56 56" className="absolute inset-0 -rotate-90" fill="none" strokeWidth="4" strokeLinecap="round"><circle cx="28" cy="28" r="25" stroke="var(--line)" /><circle cx="28" cy="28" r="25" stroke="currentColor" pathLength="100" strokeDasharray={`${(left / all) * 100} 200`} /></svg>
      {Math.ceil(left)}
    </span>
  );
}

/** One question. It mixes its options, takes one answer and says why. */
export function Question({ item, seed, timed, waits, large, onDone, onNext, last, onDraw, onHear }: {
  item: QuizItem; seed: number; timed: boolean; /** The clock does not run yet. */ waits?: boolean; large?: boolean | undefined; onDone: (g: Given) => void; onNext: () => void; last: boolean;
  onDraw?: ((chose: number) => void) | undefined; onHear?: (() => void) | undefined;
}) {
  const kind = kindOf(item);
  const places = useMemo(() => (kind === "truth" ? [0, 1] : shuffled(item.options.length, seed)), [item, kind, seed]);
  const [given, setGiven] = useState<Given | null>(null);
  const [order, setOrder] = useState<number[]>([]);
  const all = SECONDS[kind];
  const [left, setLeft] = useState<number>(all);
  const began = useRef(performance.now());
  const box = useRef<HTMLDivElement>(null);
  const answer = (right: boolean, chose: number | null) => {
    if (given) return;
    const g = { right, chose, seconds: (performance.now() - began.current) / 1000 };
    setGiven(g);
    onDone(g);
  };
  const choose = (i: number) => {
    if (given) return;
    if (kind !== "order") return answer(i === item.answer, i);
    setOrder((o) => (o.includes(i) ? o.filter((x) => x !== i) : [...o, i]));
  };
  const check = () => answer(order.every((v, i) => v === i), null);
  const latest = useRef({ choose, check, answer, onNext, given, order });
  latest.current = { choose, check, answer, onNext, given, order };

  useEffect(() => {
    if (!timed || given || waits) return;
    began.current = performance.now();
    const t = setInterval(() => {
      const rest = all - (performance.now() - began.current) / 1000;
      setLeft(Math.max(0, rest));
      if (rest <= 0) latest.current.answer(false, null);
    }, 100);
    return () => clearInterval(t);
  }, [timed, given, all, waits]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.("input, select, textarea, dialog, [popover]") || e.ctrlKey || e.metaKey || e.altKey || !box.current?.closest("[data-sheet]")) return;
      const n = /^[1-5]$/.test(e.key) ? Number(e.key) - 1 : LETTERS.indexOf(e.key.toUpperCase());
      const now = latest.current;
      if (e.key.length === 1 && n >= 0 && places[n] !== undefined) now.choose(places[n]!);
      else if (e.key === "Enter" && !(e.target as HTMLElement).closest?.("button, a")) { e.preventDefault(); /* or the same press would also hit the button that appears */ if (now.given) now.onNext(); else if (kind === "order" && now.order.length === places.length) now.check(); }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [places, kind]);
  // The reason must be seen, also where the window is low.
  const reason = useRef<HTMLDivElement>(null);
  useEffect(() => { if (given && box.current?.closest("[data-sheet], aside")) reason.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [given]);

  const wrong = given && !given.right;
  const mistake = given?.chose !== null && given?.chose !== undefined ? item.wrong?.[given.chose] : "";
  const shown = given && kind === "order" ? places.map((_, i) => i) : places;
  return (
    <div ref={box}>
      <div className={`flex items-start gap-6 ${large ? "min-h-40 max-sm:min-h-0" : ""}`}>
        <div className="min-w-0 flex-1">
          {kind !== "choice" && <p className="mb-2 text-[17px] text-ink-2">{kind === "truth" ? "True or false?" : given ? "This is the order:" : "Tap them in the right order"}</p>}
          <h3 className={`font-display text-balance ${large ? "text-[clamp(27px,3.3vw,42px)] leading-[1.14]" : "text-[25px] leading-[1.2]"}`}><Rich>{item.question}</Rich></h3>
        </div>
        {timed && <Clock all={all} left={given ? Math.max(0, all - given.seconds) : left} />}
        {item.doodle && large && <span className={`grid size-36 shrink-0 place-items-center rounded-[44%_56%_52%_48%/55%_46%_54%_45%] max-md:hidden ${TONES[seed % TONES.length]}`}><Doodle name={item.doodle} className="size-24" /></span>}
      </div>
      <motion.ul initial="off" animate="on" variants={{ on: { transition: { staggerChildren: 0.05 } } }} className={`mt-7 grid gap-3 ${large && kind !== "order" ? "sm:grid-cols-2" : ""}`}>
        {shown.map((i, n) => {
          const taken = order.indexOf(i);
          const state = !given ? (taken >= 0 ? "taken" : "open") : kind === "order" ? (order[n] === i ? "right" : "missed") : i === item.answer ? "right" : i === given.chose ? "wrong" : "other";
          const look = { open: "border-line bg-raised hover:border-ink hover:-translate-y-0.5", taken: "border-ink bg-raised", right: "border-[#25663f] bg-[#25663f] text-white", wrong: "border-[#b5432c] bg-[#b5432c] text-white", missed: "border-sindoor bg-raised", other: "border-line bg-transparent text-ink-2 opacity-60" }[state];
          return (
            <motion.li key={i} layout={kind === "order"} variants={{ off: { opacity: 0, y: 14 }, on: { opacity: 1, y: 0 } }} transition={{ type: "spring", stiffness: 300, damping: 28 }}>
              <motion.button type="button" data-do={`option-${i}`} disabled={!!given} aria-pressed={kind === "order" ? taken >= 0 : undefined} onClick={() => choose(i)} animate={state === "wrong" ? { x: [0, -9, 8, -6, 4, 0] } : state === "right" && given ? { scale: [1, 1.025, 1] } : {}} transition={{ duration: 0.42 }}
                className={`flex min-h-17 w-full items-center gap-4 rounded-2xl border-[1.5px] p-3 pr-5 text-left text-[18px] leading-[1.35] transition-[border-color,background-color,color,opacity,translate] duration-200 ${look}`}>
                <Letter className={state === "right" || state === "wrong" ? "bg-white/18" : state === "taken" ? "bg-ink text-ground" : "bg-line/60"}>
                  {state === "right" ? <Icon icon={Tick02Icon} size={26} /> : state === "wrong" ? <Icon icon={Cancel01Icon} size={26} /> : kind === "order" ? (given ? n + 1 : taken >= 0 ? taken + 1 : "") : LETTERS[n]}
                </Letter>
                <span className="flex-1"><Rich>{item.options[i]!}</Rich></span>
                {state === "missed" && <span className="shrink-0 text-[15px] text-sindoor">{order.indexOf(i) >= 0 ? `You had it ${order.indexOf(i) + 1}.` : "Missing"}</span>}
              </motion.button>
            </motion.li>
          );
        })}
      </motion.ul>
      {kind === "order" && !given && <button type="button" disabled={order.length < places.length} onClick={check} className={`${strong} mt-5 h-13 px-7 text-[17px]`}>Check the order</button>}
      <div ref={reason} aria-live="polite" className="scroll-mb-8">
        {given && (
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25, type: "spring", stiffness: 240, damping: 28 }} className={`mt-7 border-l-[5px] pl-6 ${given.right ? "border-leaf" : "border-sindoor"}`}>
            <p className={`font-display text-[27px] leading-[1.2] ${given.right ? "text-leaf" : "text-sindoor"}`}>{given.right ? "Yes, exactly" : given.chose === null && kind !== "order" ? "Time is up" : "Not quite"}</p>
            {wrong && mistake && <p className="mt-2 max-w-[36em] text-[18px] leading-[1.55]"><Rich>{mistake}</Rich></p>}
            <p className="mt-2 max-w-[36em] text-[18px] leading-[1.55]"><Rich>{item.why}</Rich></p>
            <div className="mt-5 flex flex-wrap gap-2">
              <button type="button" autoFocus={!!box.current?.closest("[data-sheet]")} className={`${strong} h-13 px-7 text-[17px]`} onClick={onNext}>{last ? "See how it went" : "Next question"}<Icon icon={ArrowRight01Icon} size={20} /></button>
              {wrong && onDraw && <button type="button" className={`${pill} h-13 gap-2`} onClick={() => onDraw(given.chose ?? -1)}><Icon icon={PencilEdit02Icon} size={20} />Draw it for me</button>}
              {onHear && <button type="button" className={`${pill} h-13 gap-2`} onClick={onHear}><Icon icon={VolumeHighIcon} size={20} />Hear this part</button>}
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}

/** What the questions are about, in a few drawings. */
export function Pictures({ names, large }: { names: string[]; large?: boolean | undefined }) {
  const all = [...new Set(names)].slice(0, 3);
  const at = [["left-0 top-[4%] w-[62%]", "46% 54% 57% 43%/52% 44% 56% 48%"], ["right-0 top-[26%] w-[46%]", "57% 43% 48% 52%/46% 55% 45% 54%"], ["left-[17%] bottom-0 w-[42%]", "50% 50% 42% 58%/58% 46% 54% 42%"]] as const;
  if (!all.length) return null;
  return <div aria-hidden className={`relative aspect-square ${large ? "mx-auto w-[min(100%,25rem)] max-md:hidden" : "w-56"}`}>{all.map((n, i) => <motion.span key={n} initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 180, damping: 15, delay: i * 0.09 }} className={`absolute grid aspect-square place-items-center ${at[i]![0]} ${TONES[[0, 3, 1][i]!]}`} style={{ borderRadius: at[i]![1] }}><Doodle name={n} className="size-[68%]" /></motion.span>)}</div>;
}

const span = (s: number) => (s < 60 ? `${Math.max(1, Math.round(s))} seconds` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`);

/** A whole round: the start, one question after the other, and how it went. */
export function QuizPlay({ items, title, large, onResult, onDraw, onHear, onNew }: {
  items: QuizItem[]; title: string; large?: boolean | undefined; onResult: (r: Outcome) => void; onDraw: (q: QuizItem, chose: number) => void; onHear: (q: QuizItem) => void; onNew: () => void;
}) {
  const [timed, setTimed] = useState(() => localStorage.getItem("quiz-timer") !== "off");
  const [round, setRound] = useState<{ seed: number; list: number[]; at: number } | null>(null);
  const [given, setGiven] = useState<Record<number, Given>>({});
  const begin = (list: number[]) => { setRound({ seed: Date.now() % 100_000, list, at: 0 }); setGiven((g) => Object.fromEntries(Object.entries(g).filter(([k]) => !list.includes(Number(k))))); };

  if (!round) return (
    <div className={large ? "grid items-center gap-x-16 gap-y-8 md:grid-cols-[1.25fr_1fr]" : "grid gap-7"}>
      <div>
        <h2 className={`font-display text-balance ${large ? "text-[clamp(44px,6vw,84px)] leading-[0.98]" : "text-[40px] leading-[1.02]"}`}>Did it stick?</h2>
        <p className="mt-4 text-[19px] leading-[1.5] text-ink-2">{items.length} questions about “{title}”. Whatever goes wrong is explained at once.</p>
        <label className="mt-7 flex w-fit cursor-pointer items-center gap-3.5 text-[18px]">
          <input type="checkbox" role="switch" checked={timed} onChange={(e) => { setTimed(e.target.checked); localStorage.setItem("quiz-timer", e.target.checked ? "on" : "off"); }} className="peer sr-only" />
          <span aria-hidden className="relative h-7 w-12 rounded-full bg-line transition-colors duration-200 peer-checked:bg-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-peacock after:absolute after:top-1 after:left-1 after:size-5 after:rounded-full after:bg-ground after:transition-transform after:duration-200 peer-checked:after:translate-x-5" />
          <span className="flex items-center gap-2"><Icon icon={Clock01Icon} size={21} />Against the clock</span>
        </label>
        <button type="button" className={`${strong} mt-8 h-14 px-9 text-[19px]`} onClick={() => begin(items.map((_, i) => i))}>Start the quiz</button>
      </div>
      <Pictures names={items.flatMap((q) => q.doodle ?? [])} large={large} />
    </div>
  );

  const i = round.list[round.at];
  if (i !== undefined) return (
    <div>
      <div className="mb-8 flex items-center gap-4">
        <span className="text-[16px] whitespace-nowrap text-ink-2 tabular-nums">Question {round.at + 1} of {round.list.length}</span>
        <span aria-hidden className="flex flex-1 gap-1.5">{round.list.map((k, n) => <span key={k} className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${given[k] ? (given[k].right ? "bg-leaf" : "bg-sindoor") : n === round.at ? "bg-ink" : "bg-line"}`} />)}</span>
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={`${round.seed}${i}`} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40, transition: { duration: 0.14 } }} transition={{ type: "spring", stiffness: 260, damping: 30 }}>
          <Question item={items[i]!} seed={round.seed + i} timed={timed} large={large} last={round.at === round.list.length - 1} onHear={() => onHear(items[i]!)} onDraw={(chose) => onDraw(items[i]!, chose)}
            onDone={(g) => {
              const next = { ...given, [i]: g };
              setGiven(next);
              if (round.at === round.list.length - 1) onResult({ right: Object.values(next).filter((x) => x.right).length, of: items.length, seconds: Object.values(next).reduce((a, x) => a + x.seconds, 0) });
            }}
            onNext={() => setRound({ ...round, at: round.at + 1 })} />
        </motion.div>
      </AnimatePresence>
    </div>
  );

  const right = items.filter((_, k) => given[k]?.right).length;
  const missed = items.flatMap((_, k) => (given[k]?.right ? [] : [k]));
  const answerOf = (q: QuizItem) => (kindOf(q) === "order" ? q.options.join(" → ") : q.options[q.answer]!);
  return (
    <div>
      <div className={`flex items-end justify-between gap-8 ${right === items.length ? "text-leaf" : ""}`}>
        <motion.p initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 200, damping: 16 }} className={`origin-left font-display leading-[0.9] tabular-nums ${large ? "text-[clamp(110px,17vw,210px)]" : "text-[96px]"}`}>{right}<span className="text-[0.42em] text-ink-2"> of {items.length}</span></motion.p>
      </div>
      <p className="mt-3 text-[20px] leading-[1.5]">{right === items.length ? "All of it stuck." : right >= items.length / 2 ? "Most of it stuck. Look at the rest once more." : "Now you know what to look at again."} <span className="text-ink-2">It took you {span(Object.values(given).reduce((a, g) => a + g.seconds, 0))}.</span></p>
      <div className="mt-7 flex flex-wrap gap-2">
        {missed.length > 0 && <button type="button" className={`${strong} h-13 px-7 text-[17px]`} onClick={() => begin(missed)}>Try the missed {missed.length === 1 ? "one" : missed.length} again</button>}
        <button type="button" className={`${pill} h-13`} onClick={() => begin(items.map((_, k) => k))}>All of them again</button>
        <button type="button" className={`${pill} h-13`} onClick={onNew}>New questions</button>
      </div>
      <ol className="mt-10 border-t-[1.5px] border-line">
        {items.map((q, k) => (
          <li key={k} className="flex gap-4 border-b-[1.5px] border-line py-4.5">
            <span className={`mt-0.5 shrink-0 ${given[k]?.right ? "text-leaf" : "text-sindoor"}`}><Icon icon={given[k]?.right ? Tick02Icon : Cancel01Icon} size={26} /><span className="sr-only">{given[k]?.right ? "Right" : "Wrong"}</span></span>
            <span className="min-w-0"><span className="block text-[18px] leading-[1.4] font-medium"><Rich>{q.question}</Rich></span><span className="mt-0.5 block text-[17px] leading-[1.5] text-ink-2"><Rich>{answerOf(q)}</Rich></span></span>
          </li>
        ))}
      </ol>
    </div>
  );
}
