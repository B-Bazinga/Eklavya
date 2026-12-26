import { Cancel01Icon, Download04Icon, Forward01Icon, Backward01Icon, PauseIcon, PlayIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import { GRADES, LANGUAGES, due, preview, type Answer, type Card, type Language, type Notes as NotesType, type QuizItem } from "@eklavya/engine";
import { motion } from "motion/react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Classroom } from "../live/classroom";
import type { Part } from "../live/studykit";
import { Drawer } from "./Drawer";
import { Icon, IconButton, pill, strong } from "./Icon";
import { Rich } from "./Rich";

export const TABS = ["Notes", "Cards", "Quiz", "Podcast", "Sources"] as const;
export type Tab = (typeof TABS)[number];
export const minutes = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export const Tabs = ({ tab, onTab }: { tab: Tab; onTab: (t: Tab) => void }) => TABS.map((t) => (
  <button key={t} role="tab" type="button" aria-selected={tab === t} onClick={() => onTab(t)}
    className={`relative h-11 shrink-0 text-[17px] transition-colors duration-150 ${tab === t ? "font-semibold text-ink after:absolute after:inset-x-0 after:-bottom-[1.5px] after:h-[2px] after:bg-ink" : "text-ink-2 hover:text-ink"}`}>{t}</button>
));

/** Beside the board. */
export function KitDrawer({ room, tab, onTab, onLarge, onClose }: { room: Classroom; tab: Tab; onTab: (t: Tab) => void; onLarge: () => void; onClose: () => void }) {
  return (
    <Drawer label="Study kit" onClose={onClose}>
      <div role="tablist" aria-label="Study kit" className="mx-7 mt-4 flex gap-5 overflow-x-auto border-b-[1.5px] border-line pr-10 [scrollbar-width:none] max-sm:mx-5 max-sm:gap-4"><Tabs tab={tab} onTab={onTab} /></div>
      <div role="tabpanel" aria-label={tab} className="min-h-0 flex-1 overflow-y-auto px-7 pt-6 pb-8 max-sm:px-5">
        <KitPart room={room} tab={tab} />
        <button type="button" onClick={onLarge} className="mt-8 border-b-[1.5px] border-line text-[16px] text-ink-2 hover:text-ink">Open as a page</button>
      </div>
    </Drawer>
  );
}

/** One part of the kit, in the drawer or on a page of its own. */
export function KitPart({ room, tab, large }: { room: Classroom; tab: Tab; large?: boolean }) {
  const kit = room.lesson?.kit;
  const enough = (room.lesson?.beats.filter((b) => b.say && b.by === "teacher").length ?? 0) >= 4;
  useEffect(() => { if (enough) room.kit.prepare(); }, [room, enough]);
  return !kit || !enough ? <p className="text-[17px] text-ink-2">Your notes, cards and podcast are made from the lesson. Come back when the teacher has said a little more.</p>
    : tab === "Notes" ? <Made room={room} part="notes" wait="Writing your notes">{kit.notes && <Notes room={room} notes={kit.notes} large={large} />}</Made>
    : tab === "Cards" ? <Made room={room} part="cards" wait="Writing your cards">{kit.cards && <Cards room={room} cards={kit.cards} />}</Made>
    : tab === "Podcast" ? <Podcast room={room} />
    : tab === "Quiz" ? <Quiz room={room} items={kit.quiz} />
    : <Sources room={room} />;
}

/** Something that is being made, was made, or could not be made. */
function Made({ room, part, wait, children }: { room: Classroom; part: Part; wait: string; children: React.ReactNode }) {
  const work = room.kit.work[part];
  if (children) return children;
  if (work === "failed") return (
    <div className="grid justify-items-start gap-4">
      <p className="text-[17px]">That did not work.</p>
      <button type="button" className={strong} onClick={() => void room.kit.make(part, true)}>Try again</button>
    </div>
  );
  return <p role="status" className="flex items-center gap-3 text-[17px] text-ink-2"><Dots />{wait}{part === "podcast" && room.kit.progress > 0 && `, ${Math.round(room.kit.progress * 100)} %`}</p>;
}
const Dots = () => (
  <span aria-hidden className="flex gap-1">{[0, 1, 2].map((i) => <motion.span key={i} className="size-1.5 rounded-full bg-ink-2" animate={{ opacity: [0.25, 1, 0.25] }} transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.18 }} />)}</span>
);

function Notes({ room, notes, large }: { room: Classroom; notes: NotesType; large?: boolean | undefined }) {
  const lesson = room.lesson!;
  const shown = new Set<number>();
  return (
    <article className={large ? "text-[19px] leading-[1.65] [&_h3]:text-[24px] [&_section]:mt-11 [&_.picture]:my-7 [&_.picture]:max-h-[26rem]" : "text-[17px] leading-[1.6]"}>
      <h2 className={`${large ? "text-[clamp(34px,4.4vw,52px)] leading-[1.06] tracking-[-0.02em]" : "text-[29px] leading-[1.15] tracking-[-0.01em]"} font-semibold text-balance`}>{lesson.title}</h2>
      <p className="mt-1.5 text-[15px] text-ink-2">{Math.max(1, Math.round(lesson.seconds / 60))} min, {room.state.sections.length} {room.state.sections.length === 1 ? "panel" : "panels"}</p>
      <p className="mt-5"><Rich>{notes.summary}</Rich></p>
      {notes.sections.map((s, i) => {
        const panel = lesson.beats.find((b) => b.id === s.beat)?.panel ?? 0;
        const picture = !shown.has(panel) && shown.add(panel);
        return (
          <section key={i} className="mt-7">
            <h3 className="text-[19px] font-semibold"><Rich>{s.title}</Rich></h3>
            {s.paragraphs.map((p, k) => (
              <button key={k} type="button" title="Play this part" onClick={() => room.replay(p.beat)} className="-mx-3 mt-1 block rounded-xl px-3 py-1.5 text-left transition-colors duration-150 hover:bg-line/50"><Rich>{p.text}</Rich></button>
            ))}
            {picture && pagesOf(room, panel).map((n) => <Picture key={n} room={room} panel={n} />)}
            {s.points.length > 0 && <ul className="mt-3 grid list-disc gap-1.5 pl-5 marker:text-ink-2">{s.points.map((p, k) => <li key={k}><Rich>{p}</Rich></li>)}</ul>}
          </section>
        );
      })}
      {notes.confused && <section className="mt-7"><h3 className="text-[19px] font-semibold text-sindoor">Often confused</h3><p className="mt-1.5"><Rich>{notes.confused}</Rich></p></section>}
      <div className="mt-9 flex flex-wrap gap-2">
        <button type="button" className={strong} onClick={() => room.replay(0)}><Icon icon={PlayIcon} size={19} />Play the lesson</button>
        <Translate room={room} />
        <ExportMenu room={room} />
      </div>
    </article>
  );
}

/** A section fills one panel or, when it is full, some more. */
function pagesOf(room: Classroom, section: number): number[] {
  const { sections } = room.state;
  const from = sections[section]?.panel;
  if (from === undefined) return [];
  const to = Math.max(from, (sections[section + 1]?.panel ?? from + 3) - 1);
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

/** The drawings of one panel, in the notes. */
function Picture({ room, panel }: { room: Classroom; panel: number }) {
  const svg = useRef<SVGSVGElement>(null);
  const [there, setThere] = useState(true);
  useLayoutEffect(() => {
    const copy = room.view?.copyOf(panel);
    setThere(!!copy);
    if (!copy || !svg.current) return;
    svg.current.setAttribute("viewBox", `${copy.box.x} ${copy.box.y} ${copy.box.w} ${copy.box.h}`);
    svg.current.replaceChildren(...copy.nodes);
  }, [room, panel, there]);
  return there && <svg ref={svg} role="img" aria-label="Drawing from the board" className="picture my-4 max-h-80 w-full" />;
}

function Translate({ room }: { room: Classroom }) {
  const now = room.lesson!.kit.language;
  const busy = room.kit.work.translate === "making";
  return (
    <label className={`${pill} relative ${busy ? "opacity-50" : ""}`}>
      {busy ? "Translating" : "Translate"}
      <select aria-label="Translate notes and cards" disabled={busy} value={now} onChange={(e) => void room.kit.translate(e.target.value as Language)} className="absolute inset-0 cursor-pointer opacity-0">
        {(Object.keys(LANGUAGES) as Language[]).map((l) => <option key={l} value={l}>{LANGUAGES[l].name}</option>)}
      </select>
    </label>
  );
}

function ExportMenu({ room }: { room: Classroom }) {
  const menu = useRef<HTMLDivElement>(null);
  const { kit } = room.lesson!;
  const all = [
    ["notes", "Notes", "Markdown", !!kit.notes], ["cards", "Cards", "for Anki", !!kit.cards], ["podcast", "Podcast", "WAV", !!kit.podcast],
    ["picture", "Board", "picture", true], ["board", "Board", "for Excalidraw", true],
  ] as const;
  return (
    <>
      <button type="button" popoverTarget="exports" className={`${pill} [anchor-name:--exports]`}>Export</button>
      <div ref={menu} id="exports" popover="auto" role="menu" aria-label="Export"
        className="fixed inset-auto m-0 w-60 rounded-2xl border-[1.5px] border-line bg-raised p-1.5 text-ink shadow-[0_12px_40px_rgb(0_0_0/0.12)] [bottom:calc(anchor(top)+8px)] [position-anchor:--exports] [right:anchor(right)]">
        {all.filter((a) => a[3]).map(([what, name, kind]) => (
          <button key={what} type="button" role="menuitem" onClick={() => { menu.current?.hidePopover(); void room.kit.export(what); }}
            className="flex h-11 w-full items-center rounded-lg px-3 text-[17px] hover:bg-line/60"><span className="flex-1 text-left">{name}</span><span className="text-[15px] text-ink-2">{kind}</span></button>
        ))}
      </div>
    </>
  );
}

function Cards({ room, cards }: { room: Classroom; cards: Card[] }) {
  const waiting = due(cards);
  const card = waiting[0];
  const next = useMemo(() => cards.reduce((a, c) => Math.min(a, +new Date(c.memory.due)), Infinity), [cards]);
  if (!card) {
    const hours = Math.max(1, Math.round((next - Date.now()) / 3_600_000));
    return (
      <div className="grid justify-items-start gap-4 text-[17px]">
        <h2 className="text-[29px] leading-[1.15] font-semibold">Done for now</h2>
        <p className="text-ink-2">{next - Date.now() < 3_600_000 ? "The next card comes back within the hour." : hours < 24 ? `The next card comes back in ${hours} hours.` : `The next card comes back in ${Math.round(hours / 24)} days.`}</p>
        <button type="button" className={pill} onClick={() => void room.kit.export("cards")}>Take the cards to Anki</button>
      </div>
    );
  }
  return (
    <div>
      <p className="mb-3 text-[15px] text-ink-2">{waiting.length} {waiting.length === 1 ? "card" : "cards"} to go</p>
      <Flip card={card} onAnswer={(g) => void room.kit.answerCard(card.id, g)} />
      <button type="button" className="mt-5 border-b-[1.5px] border-line text-[16px] text-ink-2 hover:text-ink" onClick={() => room.replay(card.beat)}>Play this part of the lesson</button>
    </div>
  );
}

/** One card: think, turn it, say how well it went. */
export function Flip({ card, onAnswer }: { card: Card; onAnswer: (a: Answer) => void }) {
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [card.id, card.memory.reps]);
  const latest = useRef({ open, onAnswer });
  latest.current = { open, onAnswer };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!document.querySelector("[data-sheet]") || (e.target as HTMLElement).closest?.("input, select, textarea, dialog")) return;
      const g = GRADES[Number(e.key) - 1];
      if (latest.current.open && g) latest.current.onAnswer(g);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  const when = preview(card);
  const side = "absolute inset-0 grid place-items-center overflow-y-auto rounded-3xl border-[1.5px] border-line bg-ground p-7 text-center text-[21px] leading-[1.45] text-balance [backface-visibility:hidden]";
  return (
    <div>
      <button type="button" onClick={() => setOpen(!open)} aria-label={open ? "Show the question" : "Show the answer"} className="block h-72 w-full [perspective:1200px]">
        <motion.span key={card.id} initial={false} animate={{ rotateY: open ? 180 : 0 }} transition={{ duration: 0.38, ease: [0.3, 0.7, 0.2, 1] }} className="relative block size-full [transform-style:preserve-3d]">
          <span aria-hidden={open} className={side}><span><Rich>{card.front}</Rich></span></span>
          <span aria-hidden={!open} className={`${side} [transform:rotateY(180deg)]`}><span><Rich>{card.back}</Rich></span></span>
        </motion.span>
      </button>
      {open ? (
        <div className="mt-4 grid grid-cols-4 gap-2">
          {GRADES.map((g: Answer) => (
            <button key={g} type="button" onClick={() => onAnswer(g)} className="rounded-2xl border-[1.5px] border-line py-2.5 text-[16px] font-medium capitalize transition-colors duration-150 hover:border-ink-2">
              {g}<span className="block text-[14px] font-normal text-ink-2 normal-case">{when[g]}</span>
            </button>
          ))}
        </div>
      ) : <button type="button" className={`${strong} mt-4 w-full justify-center`} onClick={() => setOpen(true)}>Show the answer</button>}
    </div>
  );
}

function Quiz({ room, items }: { room: Classroom; items: QuizItem[] | undefined }) {
  const [given, setGiven] = useState<Record<number, number>>({});
  if (!items && room.kit.work.quiz !== "making" && room.kit.work.quiz !== "failed") return (
    <div className="grid justify-items-start gap-4 text-[17px]">
      <h2 className="text-[29px] leading-[1.15] font-semibold">Did it stick?</h2>
      <p className="text-ink-2">A few questions about this lesson. A wrong answer gets a reason, and a drawing if you want one.</p>
      <button type="button" className={strong} onClick={() => void room.kit.make("quiz")}>Start the quiz</button>
    </div>
  );
  if (!items) return <Made room={room} part="quiz" wait="Thinking of questions">{null}</Made>;
  const right = items.filter((q, i) => given[i] === q.answer).length;
  const choose = (i: number, k: number) => {
    const next = { ...given, [i]: k };
    setGiven(next);
    if (Object.keys(next).length === items.length) room.kit.saveResult({ right: items.filter((q, n) => next[n] === q.answer).length, of: items.length, at: Date.now() });
  };
  return (
    <ol className="grid gap-9">
      {items.map((q, i) => {
        const g = given[i];
        return (
          <li key={i}>
            <p className="text-[19px] leading-[1.4] font-semibold"><Rich>{q.question}</Rich></p>
            <div className="mt-3 grid gap-2">
              {q.options.map((o, k) => {
                const mark = g === undefined ? null : k === q.answer ? "right" : k === g ? "wrong" : null;
                return (
                  <button key={k} type="button" disabled={g !== undefined} onClick={() => choose(i, k)}
                    className={`flex min-h-11 items-center gap-3 rounded-xl border-[1.5px] px-4 py-2 text-left text-[17px] leading-[1.4] transition-colors duration-150 ${mark === "right" ? "border-leaf text-leaf" : mark === "wrong" ? "border-sindoor text-sindoor" : `border-line ${g === undefined ? "hover:border-ink-2" : "text-ink-2"}`}`}>
                    <span className="flex-1"><Rich>{o}</Rich></span>
                    {mark && <span className="flex items-center gap-1 text-[15px]"><Icon icon={mark === "right" ? Tick02Icon : Cancel01Icon} size={19} />{mark === "right" ? "Right" : "Not this"}</span>}
                  </button>
                );
              })}
            </div>
            {g !== undefined && (
              <div className="mt-3 text-[17px] leading-[1.55]">
                <p><Rich>{q.why}</Rich></p>
                {g !== q.answer && <button type="button" className="mt-2 border-b-[1.5px] border-line font-medium hover:border-peacock" onClick={() => void room.say(`In the quiz I was asked "${q.question}" and chose "${q.options[g]}". Draw me why "${q.options[q.answer]}" is right.`)}>Draw it for me</button>}
              </div>
            )}
          </li>
        );
      })}
      {Object.keys(given).length === items.length && (
        <li className="grid justify-items-start gap-3 border-t-[1.5px] border-line pt-6">
          <p className="text-[21px] font-semibold">{right} of {items.length} right</p>
          <button type="button" className={pill} onClick={() => { setGiven({}); room.lesson!.kit.quiz = undefined as never; delete room.lesson!.kit.quiz; void room.kit.make("quiz"); }}>New questions</button>
        </li>
      )}
    </ol>
  );
}

function Podcast({ room }: { room: Classroom }) {
  const podcast = room.lesson!.kit.podcast;
  const audio = useRef<HTMLAudioElement>(null);
  const [url, setUrl] = useState("");
  const [now, setNow] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const line = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (!podcast) return;
    let made = "";
    let gone = false;
    void room.kit.podcast().then((b) => { if (b && !gone) setUrl((made = URL.createObjectURL(b))); });
    return () => { gone = true; if (made) URL.revokeObjectURL(made); };
  }, [room, podcast]);
  const current = podcast?.lines.findLastIndex((l) => l.at <= now + 0.05) ?? -1;
  useEffect(() => { if (playing) line.current?.scrollIntoView({ block: "center", behavior: "smooth" }); }, [current, playing]);
  if (!podcast) {
    if (room.kit.work.podcast) return <Made room={room} part="podcast" wait={room.kit.progress ? "Recording" : "Writing the conversation"}>{null}</Made>;
    return (
      <div className="grid justify-items-start gap-4 text-[17px]">
        <h2 className="text-[29px] leading-[1.15] font-semibold">For the bus</h2>
        <p className="text-ink-2">Two people talk this lesson through, in {LANGUAGES[room.lesson!.kit.language].name}. Making it takes about a minute.</p>
        <button type="button" className={strong} onClick={() => void room.kit.make("podcast")}>Make the podcast</button>
      </div>
    );
  }
  const jump = (to: number) => { if (audio.current) audio.current.currentTime = Math.min(podcast.seconds, Math.max(0, to)); };
  const toggle = () => { room.hush(); void (playing ? audio.current?.pause() : audio.current?.play()); };
  return (
    <div>
      <audio ref={audio} src={url || undefined} onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
      <div className="sticky -top-6 z-10 -mx-7 bg-raised px-7 pt-1 pb-4 max-sm:-mx-5 max-sm:px-5">
        <div className="flex items-center gap-1">
          <IconButton icon={Backward01Icon} label="Back 10 seconds" onClick={() => jump(now - 10)} />
          <button type="button" aria-label={playing ? "Pause" : "Play"} disabled={!url} onClick={toggle} className="grid size-13 place-items-center rounded-full bg-ink text-ground"><Icon icon={playing ? PauseIcon : PlayIcon} size={24} /></button>
          <IconButton icon={Forward01Icon} label="Forward 10 seconds" onClick={() => jump(now + 10)} />
          <button type="button" aria-label={`Speed ${speed}`} className="ml-1 h-11 min-w-14 rounded-full text-[16px] font-medium hover:bg-line/70"
            onClick={() => { const s = speed >= 1.5 ? 0.75 : speed + 0.25; setSpeed(s); if (audio.current) audio.current.playbackRate = s; }}>{speed}×</button>
          <span className="flex-1" />
          <IconButton icon={Download04Icon} label="Download" onClick={() => void room.kit.export("podcast")} />
        </div>
        <input type="range" aria-label="Position" min={0} max={podcast.seconds} step={0.1} value={now} onChange={(e) => jump(Number(e.target.value))} className="mt-3 w-full accent-ink" />
        <div className="flex justify-between text-[14px] text-ink-2 tabular-nums"><span>{minutes(now)}</span><span>{minutes(podcast.seconds)}</span></div>
      </div>
      {podcast.language !== room.lesson!.kit.language && (room.kit.work.podcast
        ? <Made room={room} part="podcast" wait="Recording">{null}</Made>
        : <button type="button" className={`${pill} my-2`} onClick={() => void room.kit.make("podcast", true)}>Make it in {LANGUAGES[room.lesson!.kit.language].name}</button>)}
      <ol className="mt-2 grid gap-1">
        {podcast.lines.map((l, i) => (
          <li key={i} ref={i === current ? line : null}>
            <button type="button" onClick={() => { jump(l.at); void audio.current?.play(); }} className={`-mx-3 block rounded-xl px-3 py-1.5 text-left text-[17px] leading-[1.55] transition-colors duration-150 hover:bg-line/50 ${l.who === "B" ? "pl-9" : ""} ${i === current ? "text-ink" : "text-ink-2"}`}>{l.text}</button>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Sources({ room }: { room: Classroom }) {
  const { sources, pictures = {} } = room.lesson!;
  const shown = Object.values(pictures).filter((p) => p.credit);
  if (!sources.length && !shown.length) return <p className="text-[17px] leading-[1.6] text-ink-2">Nothing was looked up for this lesson. The teacher used general knowledge, so check important facts in your textbook.</p>;
  return (
    <ul className="grid gap-6">
      {shown.map((p) => (
        <li key={p.title} className="text-[17px] leading-[1.55]">
          {p.url ? <a href={p.url} target="_blank" rel="noreferrer" className="border-b-[1.5px] border-line font-semibold hover:border-peacock">{p.title}</a> : <span className="font-semibold">{p.title}</span>}
          <span className="block text-[15px] text-ink-2">Picture: {p.credit}</span>
        </li>
      ))}
      {sources.map((s, i) => (
        <li key={i} className="text-[17px] leading-[1.55]">
          {s.url ? <a href={s.url} target="_blank" rel="noreferrer" className="border-b-[1.5px] border-line font-semibold hover:border-peacock">{s.title}</a> : <span className="font-semibold">{s.title}</span>}
          {s.page && <span className="text-ink-2">, page {s.page}</span>}
          {s.url && <span className="block text-[15px] text-ink-2">{new URL(s.url).hostname}</span>}
          <p className="mt-1 line-clamp-4 text-ink-2">{s.text}</p>
        </li>
      ))}
    </ul>
  );
}
