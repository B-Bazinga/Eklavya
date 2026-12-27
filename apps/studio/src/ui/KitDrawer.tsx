import { PlayIcon } from "@hugeicons/core-free-icons";
import { LANGUAGES, due, type Card, type Language, type Notes as NotesType, type QuizItem } from "@eklavya/engine";
import { motion } from "motion/react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Classroom } from "../live/classroom";
import { at, bars, type Envelope } from "../live/envelope";
import type { Part } from "../live/studykit";
import { Deck } from "./Deck";
import { Doodle } from "./Doodle";
import { Drawer } from "./Drawer";
import { Icon, pill, strong } from "./Icon";
import { Markdown } from "./Markdown";
import { Player } from "./Player";
import { QuizPlay } from "./QuizPlay";
import { Rich } from "./Rich";

export const TABS = ["Notes", "Cards", "Quiz", "Podcast", "Sources"] as const;
export type Tab = (typeof TABS)[number];

export const Tabs = ({ tab, onTab }: { tab: Tab; onTab: (t: Tab) => void }) => TABS.map((t) => (
  <button key={t} role="tab" type="button" data-do={t} aria-selected={tab === t} onClick={() => onTab(t)}
    className={`relative h-11 shrink-0 text-[17px] transition-colors duration-150 ${tab === t ? "font-semibold text-ink after:absolute after:inset-x-0 after:-bottom-[1.5px] after:h-[2px] after:bg-ink" : "text-ink-2 hover:text-ink"}`}>{t}</button>
));

/** Beside the board. */
export function KitDrawer({ room, tab, onTab, onLarge, onClose }: { room: Classroom; tab: Tab; onTab: (t: Tab) => void; onLarge: () => void; onClose: () => void }) {
  return (
    <Drawer label="Study kit" onClose={onClose}>
      <div role="tablist" aria-label="Study kit" className="mx-7 mt-4 flex gap-5 overflow-x-auto border-b-[1.5px] border-line pr-10 [scrollbar-width:none] max-sm:mx-5 max-sm:gap-4"><Tabs tab={tab} onTab={onTab} /></div>
      <div role="tabpanel" aria-label={tab} className={`min-h-0 flex-1 overflow-y-auto ${plays(room, tab) ? "" : "px-7 pt-6 pb-8 max-sm:px-5"}`}>
        <KitPart room={room} tab={tab} />
        {!plays(room, tab) && <button type="button" onClick={onLarge} className="mt-8 border-b-[1.5px] border-line text-[16px] text-ink-2 hover:text-ink">Open as a page</button>}
      </div>
    </Drawer>
  );
}

/** The podcast fills its place to the edges. */
export const plays = (room: Classroom, tab: Tab) => tab === "Podcast" && !!room.lesson?.kit.podcast;

/** One part of the kit, in the drawer or on a page of its own. */
export function KitPart({ room, tab, large }: { room: Classroom; tab: Tab; large?: boolean }) {
  const kit = room.lesson?.kit;
  const enough = (room.lesson?.beats.filter((b) => b.say && b.by === "teacher").length ?? 0) >= 4;
  useEffect(() => { if (enough) room.kit.prepare(); }, [room, enough]);
  return !kit || !enough ? <p className="text-[17px] text-ink-2">Your notes, cards and podcast are made from the lesson. Come back when the teacher has said a little more.</p>
    : tab === "Notes" ? <Made room={room} part="notes" wait="Writing your notes">{kit.notes && <Notes room={room} notes={kit.notes} large={large} />}</Made>
    : tab === "Cards" ? <Made room={room} part="cards" wait="Writing your cards">{kit.cards && <Cards key={room.lesson!.id} room={room} cards={kit.cards} />}</Made>
    : tab === "Podcast" ? <Podcast room={room} large={large} />
    : tab === "Quiz" ? <Quiz room={room} items={kit.quiz} large={large} />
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
  const { details } = room.kit.work;
  return (
    <article className={large ? "text-[19px] leading-[1.65] [&_h3]:text-[34px] [&_section]:mt-14 [&_.picture]:my-7 [&_.picture]:max-h-[26rem]" : "text-[17px] leading-[1.6]"}>
      <h2 className={`${large ? "text-[clamp(44px,6vw,78px)] leading-[1]" : "text-[34px] leading-[1.08]"} font-display text-balance`}>{lesson.title}</h2>
      <p className="mt-3 text-[15px] text-ink-2">{Math.max(1, Math.round(lesson.seconds / 60))} min, {room.state.sections.length} {room.state.sections.length === 1 ? "panel" : "panels"}</p>
      <p className={`mt-6 font-medium ${large ? "text-[24px] leading-[1.5]" : "text-[19px] leading-[1.5]"}`}><Rich>{notes.summary}</Rich></p>
      {notes.sections.map((s, i) => {
        const panel = lesson.beats.find((b) => b.id === s.beat)?.panel ?? 0;
        const picture = !shown.has(panel) && shown.add(panel);
        return (
          <section key={i} className="mt-7">
            <h3 className="font-display text-[25px] leading-[1.15]"><Rich>{s.title}</Rich></h3>
            {s.paragraphs.map((p, k) => (
              <button key={k} type="button" title="Play this part" onClick={() => room.replay(p.beat)} className="-mx-3 mt-1 block rounded-xl px-3 py-1.5 text-left transition-colors duration-150 hover:bg-line/50"><Rich>{p.text}</Rich></button>
            ))}
            {picture && pagesOf(room, panel).map((n) => <Picture key={n} room={room} panel={n} />)}
            {s.points.length > 0 && <ul className={`mt-4 grid gap-1.5 font-hand ${large ? "text-[26px]" : "text-[21px]"} leading-[1.35] text-peacock`}>{s.points.map((p, k) => <li key={k} className="flex gap-3"><svg aria-hidden viewBox="0 0 26 8" className="mt-[0.55em] h-2 w-6.5 shrink-0"><path d="M1 5C7 2 15 6.5 25 2.6L24.4 5.4C16 8.4 8 5 1.6 7Z" fill="currentColor" /></svg><span className="min-w-0"><Rich>{p}</Rich></span></li>)}</ul>}
            {s.detail ? (
              <details open={large} className="group mt-5 border-t-[1.5px] border-line pt-1 [&_summary]:list-none">
                <summary className="flex h-11 w-fit cursor-pointer items-center gap-2 font-medium text-peacock"><span aria-hidden className="transition-transform duration-150 group-open:rotate-90">›</span>In detail</summary>
                <div className="max-w-[44em]"><Markdown>{s.detail}</Markdown></div>
              </details>
            ) : details === "making" && <p role="status" className="mt-4 flex items-center gap-3 text-[16px] text-ink-2"><Dots />Writing it out in detail</p>}
          </section>
        );
      })}
      {notes.confused && <section className={`mt-9 bg-[#b5432c] text-white ${large ? "rounded-[2rem] p-10 max-sm:p-7" : "rounded-3xl p-6"}`}><h3 className="font-display text-[25px] leading-[1.15]">Often confused</h3><p className="mt-3"><Rich>{notes.confused}</Rich></p></section>}
      <div className="mt-9 flex flex-wrap gap-2">
        {details !== "making" && !room.kit.work.notes && !lesson.example && notes.sections.some((s) => !s.detail) && <button type="button" className={pill} onClick={() => void room.kit.detail()}>Write it out in detail</button>}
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
  const lesson = room.lesson!;
  const start = useMemo(() => due(cards).map((card) => ({ lesson, card })), []);
  const next = cards.reduce((a, c) => Math.min(a, +new Date(c.memory.due)), Infinity) - Date.now();
  const hours = Math.max(1, Math.round(next / 3_600_000));
  return (
    <Deck start={start} onAnswer={({ card }, g) => void room.kit.answerCard(card.id, g)} onHear={({ card }) => room.replay(card.beat)} end={(known, all) => (
      <div className="grid justify-items-start gap-4 text-[18px]">
        <Doodle name="bird" className="-ml-3 size-44" />
        <h2 className="font-display text-[40px] leading-[1.04]">Done for now</h2>
        <p className="leading-[1.55] text-ink-2">{all > 0 && `You knew ${known} of ${all} at once. `}{next < 3_600_000 ? "The next card comes back within the hour." : hours < 24 ? `The next card comes back in ${hours} ${hours === 1 ? "hour" : "hours"}.` : `The next card comes back in ${Math.round(hours / 24)} ${Math.round(hours / 24) === 1 ? "day" : "days"}.`}</p>
        <button type="button" className={pill} onClick={() => void room.kit.export("cards")}>Take the cards to Anki</button>
      </div>
    )} />
  );
}

/** The lesson went on after this was made. */
const Older = ({ room, part, children }: { room: Classroom; part: Part; children: string }) => room.kit.isOld(part) && !room.kit.work[part] && (
  <p className="mb-6 text-[16px] text-ink-2">{children} <button type="button" onClick={() => void room.kit.make(part, true)} className="border-b-[1.5px] border-line font-medium text-ink hover:border-peacock">Make it new</button></p>
);

function Quiz({ room, items, large }: { room: Classroom; items: QuizItem[] | undefined; large?: boolean | undefined }) {
  const { quiz: work } = room.kit.work;
  if (!items && work !== "making" && work !== "failed") return (
    <div className="grid justify-items-start gap-4 text-[18px]">
      <h2 className="font-display text-[40px] leading-[1.04]">Did it stick?</h2>
      <p className="leading-[1.55] text-ink-2">A few questions about this lesson, against the clock if you like. A wrong answer is explained at once, with a drawing if you want one.</p>
      <button type="button" className={strong} onClick={() => void room.kit.make("quiz")}>Write the quiz</button>
    </div>
  );
  if (!items || work === "making") return <Made room={room} part="quiz" wait="Thinking of questions">{null}</Made>;
  return <><Older room={room} part="quiz">The lesson went on after this quiz was written.</Older><QuizPlay key={items[0]?.question} items={items} title={room.lesson!.title} large={large} onHear={(q) => room.replay(q.beat)}
    onResult={(r) => room.kit.saveResult({ right: r.right, of: r.of, at: Date.now() })}
    onDraw={(q, chose) => void room.say(chose >= 0 ? `In the quiz I was asked "${q.question}" and chose "${q.options[chose]}". Draw me why "${q.options[q.answer]}" is right.` : `In the quiz I did not know this: "${q.question}". Draw it for me.`)}
    onNew={() => void room.kit.make("quiz", true)} /></>;
}

function Podcast({ room, large }: { room: Classroom; large?: boolean | undefined }) {
  const podcast = room.lesson!.kit.podcast;
  const audio = useRef<HTMLAudioElement>(null);
  const [url, setUrl] = useState("");
  const [sound, setSound] = useState<Envelope | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  useEffect(() => {
    if (!podcast) return;
    let made = "";
    let gone = false;
    void room.kit.podcast().then((p) => { if (!p || gone) return; setUrl((made = URL.createObjectURL(p.file))); setSound(p.envelope); });
    return () => { gone = true; if (made) URL.revokeObjectURL(made); };
  }, [room, podcast]);
  const now = useCallback(() => audio.current?.currentTime ?? 0, []);
  const bands = useCallback((t: number) => (audio.current?.paused === false ? at(sound, t) : at(null, 0)), [sound]);
  const shape = useMemo(() => (sound ? bars(sound, large ? 130 : 64) : Array.from({ length: large ? 130 : 64 }, () => 0)), [sound, large]);
  if (!podcast) {
    if (room.kit.work.podcast) return <Made room={room} part="podcast" wait={room.kit.progress ? "Recording" : "Writing the conversation"}>{null}</Made>;
    return (
      <div className="grid justify-items-start gap-4 text-[18px]">
        <div aria-hidden className="flex gap-2"><Doodle name="bird" className="size-36 -scale-x-100" /><Doodle name="bird" className="size-36 text-peacock" /></div>
        <h2 className="font-display text-[40px] leading-[1.04]">For the bus</h2>
        <p className="leading-[1.55] text-ink-2">Two voices talk this lesson through in {LANGUAGES[room.lesson!.kit.language].name}, and you can read along word by word. Making it takes about a minute.</p>
        <button type="button" className={strong} onClick={() => void room.kit.make("podcast")}>Make the podcast</button>
      </div>
    );
  }
  const other = podcast.language !== room.lesson!.kit.language;
  return (
    <div className="flex h-full flex-col">
      <audio ref={audio} src={url || undefined} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
      <div className="min-h-0 flex-1"><Player lines={podcast.lines} seconds={podcast.seconds} now={now} bands={bands} shape={shape} playing={playing} lang={podcast.language} small={!large} speed={speed}
        onToggle={() => { room.hush(); void (playing ? audio.current?.pause() : audio.current?.play()); }}
        onJump={(to) => { if (audio.current) { audio.current.currentTime = Math.min(podcast.seconds, Math.max(0, to)); void audio.current.play(); } }}
        onSpeed={() => { const s = speed >= 1.5 ? 0.75 : speed + 0.25; setSpeed(s); if (audio.current) audio.current.playbackRate = s; }}
        onSave={() => void room.kit.export("podcast")} /></div>
      {!other && <div className="shrink-0 px-6 empty:hidden [&>p]:my-3"><Older room={room} part="podcast">The lesson went on after this was recorded.</Older></div>}
      {other && <div className="shrink-0 px-6 py-3">{room.kit.work.podcast ? <Made room={room} part="podcast" wait="Recording">{null}</Made> : <button type="button" className={pill} onClick={() => void room.kit.make("podcast", true)}>Make it in {LANGUAGES[room.lesson!.kit.language].name}</button>}</div>}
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
