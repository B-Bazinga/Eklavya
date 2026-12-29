import { VolumeHighIcon } from "@hugeicons/core-free-icons";
import { directionOf, GRADES, preview, type Answer, type Card } from "@eklavya/engine";
import { AnimatePresence, motion, useMotionValue, useTransform, type PanInfo } from "motion/react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { fontsReady } from "../board/measure";
import { findLabel, given } from "../board/panels";
import { store, type Lesson } from "../live/store";
import { Cover } from "./Cover";
import { Doodle } from "./Doodle";
import { Icon, strong } from "./Icon";
import { Rich } from "./Rich";

export type Waiting = { lesson: Lesson; card: Card };

/** Grounds for cards and tiles: strong colours that white, or in one case black, stands well on. */
export const TONES = ["bg-[#0a5a78] text-white", "bg-[#b5432c] text-white", "bg-[#25663f] text-white", "bg-[#f2b63c] text-[#14201d]", "bg-[#553285] text-white"] as const;
/** The same card always has the same colour. */
export const toneOf = (id: string) => TONES[[...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % TONES.length]!;

/** The picture that was on the board last, at one place of the lesson. */
function usePicture(lesson: Lesson, beat: number, wanted: boolean): string | null {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!wanted) return;
    const names = lesson.beats.filter((b) => b.id <= beat).flatMap((b) => b.marks).filter((m) => lesson.pictures?.[m.id]).map((m) => m.id);
    const name = names.at(-1) ?? Object.keys(lesson.pictures ?? {})[0];
    if (!name) return;
    const key = `${lesson.id}/${name}`;
    let gone = false;
    void Promise.resolve(given.get(key) ?? store.picture(key).catch(() => undefined)).then((s) => { if (!gone) setSrc(s ?? null); });
    return () => { gone = true; };
  }, [lesson, beat, wanted]);
  return src;
}

/** Where the covered label is. Undefined until the fonts are there, null if the board does not have it. */
function useLabel(lesson: Lesson, card: Card): { panel: number; id: string } | null | undefined {
  const [ready, setReady] = useState(false);
  useEffect(() => { let gone = false; void fontsReady().then(() => { if (!gone) setReady(true); }); return () => { gone = true; }; }, []);
  return useMemo(() => (card.kind !== "board" ? null : ready ? findLabel(lesson, card.back) : undefined), [lesson, card.kind, card.back, ready]);
}

const Gap = ({ text, fill }: { text: string; fill?: string }) => {
  const [before, ...after] = text.split(/_{2,}/);
  return <><Rich>{before!}</Rich>{fill === undefined ? <span className="mx-[0.1em] inline-block w-[3.2em] border-b-[0.1em] border-current" /> : <mark className="bg-[#f2b63c]/45 px-[0.12em] text-inherit"><Rich>{fill}</Rich></mark>}<Rich>{after.join(" ")}</Rich></>;
};

/** One side of a card. All sizes follow its width, so that it can be small on a shelf and large in the hand. */
export function CardFace({ lesson, card, back }: Waiting & { back?: boolean }) {
  const label = useLabel(lesson, card);
  const photo = usePicture(lesson, card.beat, card.kind === "picture");
  const kind = card.kind === "board" ? (label === null ? "question" : "board") : card.kind === "picture" ? (photo ? "picture" : "question") : (card.kind ?? "question");
  const long = (back ? card.back : card.front).length;
  const size = long > 120 ? "text-[6cqw]" : long > 60 ? "text-[7cqw]" : "text-[8.2cqw]";
  const words = `font-display ${size} leading-[1.16] text-balance`;
  const shell = "relative flex size-full flex-col overflow-hidden rounded-[6cqw] text-left";
  if (kind === "board") return (
    <span className={`${shell} border-[1.5px] border-line bg-raised text-ink`}>
      <span className="dots block min-h-0 flex-1 p-[5cqw]">{label && <Cover lesson={lesson} panel={label.panel} part hide={back ? undefined : label.id} />}</span>
      <span className="flex min-h-[34%] flex-col justify-center border-t-[1.5px] border-line px-[8cqw] py-[5cqw]"><span className={words}><Rich>{back ? card.back : card.front}</Rich></span></span>
    </span>
  );
  if (kind === "picture") return (
    <span className={`${shell} bg-[#0d1614] text-white`}>
      <img src={photo!} alt="" draggable={false} className={`min-h-0 w-full flex-1 object-contain p-[4cqw] transition-opacity ${back ? "opacity-35" : ""}`} />
      <span className={`${words} ${back ? "absolute inset-0 flex items-center px-[9cqw]" : "px-[9cqw] pb-[9cqw]"}`}><span><Rich>{back ? card.back : card.front}</Rich></span></span>
    </span>
  );
  if (back) return (
    <span className={`${shell} justify-center border-[1.5px] border-line bg-raised px-[9cqw] text-ink`}>
      {card.doodle && <Doodle name={card.doodle} className="absolute top-[7cqw] left-[7cqw] w-[20cqw]" />}
      <span className={words}>{kind === "gap" ? <Gap text={card.front} fill={card.back} /> : <Rich>{card.back}</Rich>}</span>
    </span>
  );
  return (
    <span className={`${shell} ${toneOf(card.id)}`}>
      {card.doodle
        ? <span className="relative grid min-h-0 flex-1 place-items-center"><span aria-hidden className="absolute aspect-square h-[74%] rounded-[46%_54%_57%_43%/52%_44%_56%_48%] bg-current opacity-[0.13]" /><Doodle name={card.doodle} className="relative h-[66%] w-auto" /></span>
        : <span aria-hidden className="block min-h-0 flex-1 pt-[4cqw] pl-[8cqw] font-display text-[46cqw] leading-none opacity-20">?</span>}
      <span className={`${words} px-[9cqw] pb-[10cqw]`}>{kind === "gap" ? <Gap text={card.front} /> : <Rich>{card.front}</Rich>}</span>
    </span>
  );
}

const box = "[container-type:inline-size]";

/** A card that still waits in the pile, in its own colour. */
const Pile = ({ n, id }: { n: number; id: string }) => (
  <motion.span aria-hidden initial={false} animate={{ y: n * 13, scale: 1 - n * 0.035, rotate: n % 2 ? 1.6 : -1.2 }} transition={{ type: "spring", stiffness: 260, damping: 28 }} className={`absolute inset-0 rounded-[1.6rem] ${toneOf(id)}`} style={{ zIndex: -n }} />
);

function Hand({ now, open, onTurn, onAnswer }: { now: Waiting; open: boolean; onTurn: () => void; onAnswer: (a: Answer) => void }) {
  const x = useMotionValue(0);
  const tilt = useTransform(x, [-260, 260], [-11, 11]);
  const [no, yes] = [useTransform(x, [-120, -30], [1, 0]), useTransform(x, [30, 120], [0, 1])];
  const dragged = useRef(false);
  const drop = (_: unknown, i: PanInfo) => { if (Math.abs(i.offset.x) > 110) onAnswer(i.offset.x > 0 ? "good" : "again"); };
  const tag = "pointer-events-none absolute top-6 z-10 rounded-full px-4 py-1.5 text-[17px] font-semibold";
  return (
    <motion.div className="absolute inset-0 cursor-grab touch-pan-y active:cursor-grabbing" style={{ x, rotate: tilt }} drag={open ? "x" : false} dragSnapToOrigin dragElastic={0.9} dragConstraints={{ left: 0, right: 0 }} onDragStart={() => { dragged.current = true; }} onDragEnd={drop}
      variants={{ out: (a: Answer) => ({ x: a === "again" ? -520 : 520, y: a === "again" ? 90 : -40, rotate: a === "again" ? -22 : 18, opacity: 0, transition: { duration: 0.34, ease: [0.4, 0, 0.8, 0.5] } }) }} initial={{ scale: 0.96, y: 11 }} animate={{ scale: 1, y: 0 }} exit="out">
      <button type="button" aria-label={open ? "Show the question" : "Show the answer"} onClick={() => { if (dragged.current) dragged.current = false; else onTurn(); }} data-do="turn" className="block size-full drop-shadow-[0_18px_28px_rgb(0_0_0/0.14)] [perspective:1600px]">
        <motion.span initial={false} animate={{ rotateY: open ? 180 : 0 }} transition={{ type: "spring", stiffness: 190, damping: 23 }} className="relative block size-full [transform-style:preserve-3d]">
          <span aria-hidden={open} className={`${box} absolute inset-0 [backface-visibility:hidden]`}><CardFace {...now} /></span>
          <span aria-hidden={!open} className={`${box} absolute inset-0 [transform:rotateY(180deg)] [backface-visibility:hidden]`}><CardFace {...now} back /></span>
        </motion.span>
      </button>
      <motion.span aria-hidden style={{ opacity: yes }} className={`${tag} left-6 bg-[#25663f] text-white`}>I knew it</motion.span>
      <motion.span aria-hidden style={{ opacity: no }} className={`${tag} right-6 bg-[#b5432c] text-white`}>Again</motion.span>
    </motion.div>
  );
}

/**
 * A pile of cards to go through. What was forgotten goes to the bottom of the
 * pile, so nobody is done before every card was known once.
 */
export function Deck({ start, onAnswer, onHear, hear = "Hear this part of the lesson", end, keys = true }: { hear?: string; start: Waiting[]; onAnswer: (w: Waiting, a: Answer) => void; onHear?: ((w: Waiting) => void) | undefined; end: (known: number, all: number) => ReactNode; keys?: boolean }) {
  const [queue, setQueue] = useState(start);
  const [all] = useState(start.length);
  const [missed, setMissed] = useState<string[]>([]);
  const [turn, setTurn] = useState({ n: 0, open: false, last: "good" as Answer });
  const now = queue[0];
  const reply = (a: Answer) => {
    if (!now) return;
    onAnswer(now, a);
    const same = now.lesson.kit.cards?.find((c) => c.id === now.card.id) ?? now.card;
    if (a === "again") setMissed((m) => (m.includes(now.card.id) ? m : [...m, now.card.id]));
    setQueue([...queue.slice(1), ...(a === "again" ? [{ lesson: now.lesson, card: same }] : [])]);
    setTurn({ n: turn.n + 1, open: false, last: a });
  };
  const flip = () => setTurn((t) => ({ ...t, open: !t.open }));
  const latest = useRef({ reply, flip, open: turn.open });
  latest.current = { reply, flip, open: turn.open };
  useEffect(() => {
    if (!keys) return;
    const key = (e: KeyboardEvent) => {
      if (!document.querySelector("[data-sheet]") || (e.target as HTMLElement).closest?.("input, select, textarea, dialog, [popover]")) return;
      if (e.key === " " && !(e.target as HTMLElement).closest?.("button, a")) { e.preventDefault(); return latest.current.flip(); }
      const g = GRADES[Number(e.key) - 1];
      if (latest.current.open && g) latest.current.reply(g);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [keys]);
  if (!now) return <>{end(all - missed.length, all)}</>;
  const when = preview(now.card);
  const done = all - queue.length;
  return (
    <div className="mx-auto w-full max-w-[var(--deck,25.5rem)]">
      <div className="mb-5 flex items-center gap-3 text-[15px] text-ink-2 tabular-nums"><span role="progressbar" aria-label="Cards done" aria-valuemin={0} aria-valuemax={all} aria-valuenow={done} className="h-1.5 flex-1 overflow-hidden rounded-full bg-line"><span className="block h-full origin-left rounded-full bg-ink transition-transform duration-300" style={{ transform: `scaleX(${done / all})` }} /></span>{done} of {all}</div>
      <div lang={now.lesson.kit.read ?? now.lesson.kit.language} dir={directionOf(now.lesson.kit.read ?? now.lesson.kit.language)} className="relative isolate aspect-[4/5]">
        {queue[2] && <Pile n={2} id={queue[2].card.id} />}{queue[1] && <Pile n={1} id={queue[1].card.id} />}
        <AnimatePresence custom={turn.last} initial={false}><Hand key={turn.n} now={now} open={turn.open} onTurn={flip} onAnswer={reply} /></AnimatePresence>
      </div>
      <div className="mt-11 h-17">
        {turn.open ? (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }} className="grid grid-cols-4 gap-2">
            {GRADES.map((g, i) => (
              <button key={g} type="button" data-do={g} onClick={() => reply(g)} className="h-17 rounded-2xl border-[1.5px] border-line bg-raised text-[17px] leading-[1.3] font-medium capitalize transition-colors duration-150 hover:border-ink-2" aria-keyshortcuts={String(i + 1)}>
                {g}<span className="block text-[14px] font-normal text-ink-2 normal-case">{when[g]}</span>
              </button>
            ))}
          </motion.div>
        ) : <button type="button" className={`${strong} h-13 w-full justify-center text-[17px]`} onClick={flip}>Turn the card</button>}
      </div>
      {onHear && <button type="button" onClick={() => onHear(now)} className="mx-auto mt-2 flex h-11 items-center gap-2 text-[16px] text-ink-2 hover:text-ink">{hear.startsWith("Hear") && <Icon icon={VolumeHighIcon} size={20} />}{hear}</button>}
    </div>
  );
}
