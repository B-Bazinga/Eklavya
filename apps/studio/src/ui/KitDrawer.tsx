import { Add01Icon, ArrowExpand01Icon, BookOpen01Icon, Cards01Icon, Download04Icon, HeadphonesIcon, Link01Icon, Note01Icon, PlayIcon, QuizIcon, Refresh01Icon, Share08Icon, TranslateIcon, Video01Icon } from "@hugeicons/core-free-icons";
import { LANGUAGES, READING, directionOf, type Reading, due, partsOfPodcast, type Card, type Language, type Notes as NotesType, type QuizItem } from "@eklavya/engine";
import { motion } from "motion/react";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import type { Classroom } from "../live/classroom";
import { at, type Envelope } from "../live/envelope";
import type { FileKind } from "../live/files";
import { podcastsOf, type Lesson } from "../live/store";
import { films } from "../film/films";
import { Recording } from "./Films";
import type { Part } from "../live/studykit";
import { Cover } from "./Cover";
import { Deck, toneOf } from "./Deck";
import { Doodle } from "./Doodle";
import { Drawer } from "./Drawer";
import { Icon, IconButton, pill, strong } from "./Icon";
import { Markdown } from "./Markdown";
import { Player, minutes, type PlayerPart } from "./Player";
import { QuizPlay } from "./QuizPlay";
import { Rich } from "./Rich";

export const TABS = ["Notes", "Cards", "Quiz", "Podcast", "Recording", "Sources"] as const;
export type Tab = (typeof TABS)[number];
export const TAB_ICONS = { Notes: Note01Icon, Cards: Cards01Icon, Quiz: QuizIcon, Podcast: HeadphonesIcon, Recording: Video01Icon, Sources: Link01Icon } as const;

/** In a few letters, how far a part of the kit is. Empty when there is nothing of it yet. */
export function stateOf(l: Lesson, tab: Tab): string {
  const { kit } = l;
  if (tab === "Notes") return kit.notes ? "Ready" : "";
  if (tab === "Cards") { const n = kit.cards ? due(kit.cards).length : 0; return kit.cards ? (n ? `${n} waiting` : `${kit.cards.length}`) : ""; }
  if (tab === "Quiz") return kit.quiz ? (kit.result ? `${kit.result.right} of ${kit.result.of}` : `${kit.quiz.length} questions`) : "";
  if (tab === "Podcast") { const n = podcastsOf(kit).length; return n > 1 ? `${n} languages` : kit.podcast ? minutes(kit.podcast.seconds) : ""; }
  if (tab === "Recording") { const f = films.of(l.id); return films.now?.id === l.id ? `${Math.round(films.now.p * 100)} %` : f ? minutes(f.seconds) : ""; }
  const n = l.sources.length + Object.values(l.pictures ?? {}).filter((p) => p.credit).length;
  return n ? String(n) : "";
}

/** The parts of the kit as a row, beside the board and on phones. */
export const Tabs = ({ tab, onTab }: { tab: Tab; onTab: (t: Tab) => void }) => TABS.map((t) => (
  <button key={t} role="tab" type="button" data-do={t} aria-selected={tab === t} onClick={() => onTab(t)}
    className={`flex h-10 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[15px] transition-colors duration-150 ${tab === t ? "bg-ink font-medium text-ground" : "text-ink-2 hover:bg-line/60 hover:text-ink"}`}><Icon icon={TAB_ICONS[t]} size={18} />{t}</button>
));

/** Beside the board. */
export function KitDrawer({ room, tab, onTab, onLarge, onClose }: { room: Classroom; tab: Tab; onTab: (t: Tab) => void; onLarge: () => void; onClose: () => void }) {
  return (
    <Drawer label="Study kit" onClose={onClose} action={<IconButton icon={ArrowExpand01Icon} label="Open as a page" onClick={onLarge} />}>
      <div role="tablist" aria-label="Study kit" className="flex shrink-0 gap-0.5 overflow-x-auto border-b-[1.5px] border-line px-4 pb-3 [scrollbar-width:none]"><Tabs tab={tab} onTab={onTab} /></div>
      <div role="tabpanel" aria-label={tab} className={`min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin] ${plays(room, tab) ? "" : "px-6 pt-5 pb-8"}`}>
        <KitPart room={room} tab={tab} />
      </div>
    </Drawer>
  );
}

/** The podcast fills its place to the edges. */
export const plays = (room: Classroom, tab: Tab) => tab === "Podcast" && !!room.lesson?.kit.podcast;

/** One part of the kit, in the drawer or on a page of its own. `others`: lessons whose podcasts can be heard next. */
export function KitPart({ room, tab, large, others = [], onOther }: { room: Classroom; tab: Tab; large?: boolean; others?: Lesson[]; onOther?: (id: string) => void }) {
  const kit = room.lesson?.kit;
  const enough = (room.lesson?.beats.filter((b) => b.say && b.by === "teacher").length ?? 0) >= 4;
  useEffect(() => { if (enough) room.kit.prepare(); }, [room, enough]);
  if (tab === "Recording" && room.lesson?.beats.length) return <Recording room={room} large={large} />;
  return !kit || !enough ? <Nothing name="seedling" title="Not yet">Your notes, cards and podcast are made from the lesson. Come back when the teacher has said a little more.</Nothing>
    : tab === "Notes" ? <Made room={room} part="notes" wait="Writing your notes">{kit.notes && <Notes room={room} notes={kit.notes} large={large} />}</Made>
    : tab === "Cards" ? <Made room={room} part="cards" wait="Writing your cards">{kit.cards && <Cards key={room.lesson!.id} room={room} cards={kit.cards} />}</Made>
    : tab === "Podcast" ? <Podcast key={room.lesson!.id} room={room} large={large} others={others} onOther={onOther} />
    : tab === "Quiz" ? <Quiz room={room} items={kit.quiz} large={large} />
    : <Sources room={room} />;
}

/** A place where something could be. */
const Nothing = ({ name, title, children, action }: { name: string; title: string; children: ReactNode; action?: ReactNode }) => (
  <div className="grid max-w-[30em] justify-items-start gap-3 text-[17px]">
    <Doodle name={name} className="-ml-2 size-28 text-peacock" />
    <h2 className="text-[24px] leading-[1.25] font-semibold">{title}</h2>
    <p className="leading-[1.6] text-ink-2">{children}</p>
    {action && <div className="mt-2">{action}</div>}
  </div>
);

/** A button that offers a part as a file, in one or more forms. */
export function Download({ room, files, label = "Download" }: { room: Classroom; files: (readonly [FileKind, string, string])[]; label?: string }) {
  const id = useId().replace(/\W/g, "");
  const menu = useRef<HTMLDivElement>(null);
  const work = room.kit.work.file;
  const look = `${pill} gap-2 !h-10 !px-3.5 !text-[15px]`;
  const inside = <><Icon icon={Download04Icon} size={18} />{work === "making" ? "Packing it" : work === "failed" ? "Try again" : label}</>;
  if (files.length === 1) return <button type="button" disabled={work === "making"} className={look} onClick={() => void room.kit.export(files[0]![0])}>{inside}</button>;
  return (
    <>
      <button type="button" disabled={work === "making"} popoverTarget={id} className={look} style={{ anchorName: `--${id}` }}>{inside}</button>
      <div ref={menu} id={id} popover="auto" role="menu" aria-label={label} style={{ positionAnchor: `--${id}` }}
        className="fixed inset-auto top-[calc(anchor(bottom)+6px)] right-[anchor(right)] m-0 w-72 rounded-2xl border-[1.5px] border-line bg-raised p-1.5 text-ink shadow-[0_12px_40px_rgb(0_0_0/0.12)] [position-try-fallbacks:flip-block]">
        {files.map(([what, name, about]) => (
          <button key={what} type="button" role="menuitem" onClick={() => { menu.current?.hidePopover(); void room.kit.export(what); }} className="block w-full rounded-xl px-3 py-2 text-left hover:bg-line/60"><span className="block text-[16px] leading-[1.35] font-medium">{name}</span><span className="block text-[14px] leading-[1.4] text-ink-2">{about}</span></button>
        ))}
      </div>
    </>
  );
}

/** What one can do with a part, always at the same place above it. */
const Actions = ({ children }: { children: ReactNode }) => <div lang="en" dir="ltr" className="mb-6 flex flex-wrap items-center gap-2">{children}</div>;
const small = `${pill} gap-2 !h-10 !px-3.5 !text-[15px]`;

/** Something that is being made, was made, or could not be made. */
function Made({ room, part, wait, children, p = 0 }: { room: Classroom; part: Part; wait: string; children: ReactNode; /** How far it is, from 0 to 1. */ p?: number }) {
  const work = room.kit.work[part];
  if (children) return children;
  if (work === "failed") return (
    <div className="grid justify-items-start gap-4">
      <p className="text-[17px]">That did not work.</p>
      <button type="button" className={strong} onClick={() => void room.kit.make(part, true)}>Try again</button>
    </div>
  );
  return (
    <div role="status" className="grid max-w-[30em] gap-4">
      <p className="flex items-center gap-3 text-[17px] text-ink-2"><Dots />{wait}{p > 0 && `, ${Math.round(p * 100)} %`}</p>
      {p > 0 ? <span className="block h-1.5 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-peacock transition-[width] duration-500" style={{ width: `${p * 100}%` }} /></span>
        : <span aria-hidden className="grid gap-3">{[92, 100, 76, 0, 96, 64].map((w, i) => <span key={i} className="h-3.5 animate-pulse rounded-full bg-line" style={{ width: `${w}%`, animationDelay: `${i * 0.12}s` }} />)}</span>}
    </div>
  );
}
const Dots = () => (
  <span aria-hidden className="flex gap-1">{[0, 1, 2].map((i) => <motion.span key={i} className="size-1.5 rounded-full bg-ink-2" animate={{ opacity: [0.25, 1, 0.25] }} transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.18 }} />)}</span>
);

function Notes({ room, notes, large }: { room: Classroom; notes: NotesType; large?: boolean | undefined }) {
  const lesson = room.lesson!;
  const written = lesson.kit.read ?? lesson.kit.language;
  const shown = new Set<number>();
  const { details } = room.kit.work;
  return (
    <article lang={written} dir={directionOf(written)} className={large ? "text-[18px] leading-[1.7]" : "text-[16px] leading-[1.6]"}>
      <Actions>
        <button type="button" className={small} onClick={() => room.replay(0)}><Icon icon={PlayIcon} size={18} />Play the lesson</button>
        <Translate room={room} />
        {details !== "making" && !room.kit.work.notes && !lesson.example && notes.sections.some((s) => !s.detail) && <button type="button" className={small} onClick={() => void room.kit.detail()}>Write it out in detail</button>}
        <Download room={room} files={[["notes", "Notes as a page", "Opens in any browser, and prints well"], ["notes-md", "Notes as text", "Markdown, for Notion or Obsidian"], ["picture", "The board as a picture", "PNG"], ["board", "The board to draw on", "For Excalidraw"]]} />
      </Actions>
      <h2 className={`font-display text-balance ${large ? "text-[clamp(34px,4.2vw,52px)] leading-[1.08]" : "text-[27px] leading-[1.15]"}`}>{lesson.title}</h2>
      <p className={`mt-4 border-s-4 border-peacock ps-5 ${large ? "text-[20px] leading-[1.6]" : "text-[17px] leading-[1.55]"}`}><Rich>{notes.summary}</Rich></p>
      {notes.sections.map((s, i) => {
        const panel = lesson.beats.find((b) => b.id === s.beat)?.panel ?? 0;
        const picture = !shown.has(panel) && shown.add(panel);
        return (
          <section key={i} className={large ? "mt-12" : "mt-8"}>
            <h3 className={`flex gap-3 font-semibold ${large ? "text-[26px] leading-[1.25]" : "text-[20px] leading-[1.3]"}`}><span className="text-peacock tabular-nums">{i + 1}</span><span><Rich>{s.title}</Rich></span></h3>
            {s.paragraphs.map((p, k) => (
              <button key={k} type="button" title="Play this part" onClick={() => room.replay(p.beat)} className="group -mx-3 mt-1.5 block rounded-xl px-3 py-1.5 text-start transition-colors duration-150 hover:bg-line/50"><Rich>{p.text}</Rich></button>
            ))}
            {picture && <Pictures room={room} section={panel} />}
            {s.points.length > 0 && <ul className="mt-4 grid gap-2 rounded-2xl bg-line/40 px-5 py-4">{s.points.map((p, k) => <li key={k} className="flex gap-3"><span aria-hidden className="mt-[0.62em] size-1.5 shrink-0 rounded-full bg-peacock" /><span className="min-w-0"><Rich>{p}</Rich></span></li>)}</ul>}
            {s.detail ? (
              <details className="group mt-3 [&_summary]:list-none">
                <summary className="flex h-11 w-fit cursor-pointer items-center gap-2 font-medium text-peacock"><span aria-hidden className="transition-transform duration-150 group-open:rotate-90">›</span>In detail</summary>
                <div className="border-s-[1.5px] border-line ps-5"><Markdown>{s.detail}</Markdown></div>
              </details>
            ) : details === "making" && <p role="status" className="mt-4 flex items-center gap-3 text-[15px] text-ink-2"><Dots />Writing it out in detail</p>}
          </section>
        );
      })}
      {notes.confused && <section className="mt-10 rounded-2xl border-[1.5px] border-sindoor/50 bg-sindoor/8 px-6 py-5"><h3 className="text-[18px] font-semibold text-sindoor">Often confused</h3><p className="mt-1.5"><Rich>{notes.confused}</Rich></p></section>}
    </article>
  );
}

/** The drawings of one section, in the notes. */
function Pictures({ room, section }: { room: Classroom; section: number }) {
  const from = room.state.sections[section]?.panel;
  const copies = useMemo(() => (from === undefined ? [] : room.view?.copiesOf(from) ?? []), [room, from]);
  return copies.map((c, i) => <svg key={i} role="img" aria-label="Drawing from the board" viewBox={`${c.box.x} ${c.box.y} ${c.box.w} ${c.box.h}`} ref={(el) => el?.replaceChildren(...c.nodes)} className="picture my-5 max-h-96 w-full" />);
}

function Translate({ room }: { room: Classroom }) {
  const now = room.lesson!.kit.read ?? room.lesson!.kit.language;
  const busy = room.kit.work.translate === "making";
  return (
    <label className={`${small} relative focus-within:outline-2 focus-within:outline-peacock ${busy ? "opacity-50" : ""}`}>
      <Icon icon={TranslateIcon} size={18} />{busy ? "Translating" : "Translate"}
      <select aria-label="Translate notes and cards" disabled={busy} value={now} onChange={(e) => void room.kit.translate(e.target.value as Reading)} className="absolute inset-0 cursor-pointer opacity-0">
        {(Object.keys(READING) as Reading[]).map((l) => <option key={l} value={l}>{READING[l].name === READING[l].english ? READING[l].name : `${READING[l].name}, ${READING[l].english}`}</option>)}
      </select>
    </label>
  );
}

function Cards({ room, cards }: { room: Classroom; cards: Card[] }) {
  const lesson = room.lesson!;
  const [round, setRound] = useState(0);
  // Again and again if one likes, not only when they are due.
  const start = useMemo(() => (round ? cards : due(cards)).map((card) => ({ lesson, card })), [round]);
  const next = cards.reduce((a, c) => Math.min(a, +new Date(c.memory.due)), Infinity) - Date.now();
  const hours = Math.max(1, Math.round(next / 3_600_000));
  return (<>
    <Actions><Translate room={room} /><Download room={room} files={[["cards", "Cards as a page", "Turn them in any browser, or print and cut them out"], ["cards-anki", "Cards for Anki", "Import the file there"]]} /></Actions>
    <Deck key={round} start={start} onAnswer={({ card }, g) => void room.kit.answerCard(card.id, g)} onHear={({ card }) => room.replay(card.beat)} end={(known, all) => (
      <Nothing name="bird" title="Done for now" action={<button type="button" className={strong} onClick={() => setRound((r) => r + 1)}>Go through all of them again</button>}>{all > 0 && `You knew ${known} of ${all} at once. `}{next < 3_600_000 ? "The next card comes back within the hour." : hours < 24 ? `The next card comes back in ${hours} ${hours === 1 ? "hour" : "hours"}.` : `The next card comes back in ${Math.round(hours / 24)} ${Math.round(hours / 24) === 1 ? "day" : "days"}.`}</Nothing>
    )} /></>
  );
}

/** The lesson went on after this was made. */
const Older = ({ room, part, children }: { room: Classroom; part: Part; children: string }) => room.kit.isOld(part) && !room.kit.work[part] && (
  <p className="mb-6 text-[16px] text-ink-2">{children} <button type="button" onClick={() => void room.kit.make(part, true)} className="border-b-[1.5px] border-line font-medium text-ink hover:border-peacock">Make it new</button></p>
);

function Quiz({ room, items, large }: { room: Classroom; items: QuizItem[] | undefined; large?: boolean | undefined }) {
  const { quiz: work } = room.kit.work;
  if (!items && work !== "making" && work !== "failed") return (
    <Nothing name="lens" title="Did it stick?" action={<button type="button" className={strong} onClick={() => void room.kit.make("quiz")}>Write the quiz</button>}>A few questions about this lesson, against the clock if you like. A wrong answer is explained at once, with a drawing if you want one.</Nothing>
  );
  if (!items || work === "making") return <Made room={room} part="quiz" wait="Thinking of questions">{null}</Made>;
  return <><Actions><button type="button" className={small} onClick={() => void room.kit.make("quiz", true)}><Icon icon={Refresh01Icon} size={18} />New questions</button><Download room={room} files={[["quiz", "Quiz as a page", ""]]} /></Actions><Older room={room} part="quiz">The lesson went on after this quiz was written.</Older><QuizPlay key={items[0]?.question} items={items} title={room.lesson!.title} large={large} onHear={(q) => room.replay(q.beat)}
    onResult={(r) => room.kit.saveResult({ right: r.right, of: r.of, at: Date.now() })}
    onDraw={(q, chose) => void room.say(chose >= 0 ? `In the quiz I was asked "${q.question}" and chose "${q.options[chose]}". Draw me why "${q.options[q.answer]}" is right.` : `In the quiz I did not know this: "${q.question}". Draw it for me.`)}
    onNew={() => void room.kit.make("quiz", true)} /></>;
}

/** The sleeve of a podcast: the drawing of its lesson, on a colour that is always the same for it. */
export const Sleeve = ({ lesson }: { lesson: Lesson }) => (
  <span aria-hidden className={`grid size-full place-items-center ${toneOf(lesson.id)}`}><span data-ground="paper" className="block h-[72%] w-[78%] -rotate-2 rounded-[8%] bg-raised text-ink p-[6%] shadow-[0_10px_30px_rgb(0_0_0/0.22)]"><Cover lesson={lesson} part /></span></span>
);

export const partsOfKit = (p: NonNullable<Lesson["kit"]["podcast"]>): PlayerPart[] => {
  if (p.parts?.length) return p.parts;
  const starts = partsOfPodcast(p.lines, p.seconds);
  // An older one has no titles, so its parts are named by how they begin.
  return starts.map((from) => ({ from, title: starts.length < 2 ? "" : `${p.lines[from]!.text.split(/\s+/).slice(0, 6).join(" ").replace(/[,.;:?!।]+$/, "")} …` }));
};

/** The podcast that is opened next begins to play by itself. */
let goesOn = false;

/** The languages in which the podcast is there, and all others in which it can be made. */
function Languages({ room, now, onNow }: { room: Classroom; now: Language; onNow: (l: Language) => void }) {
  const have = podcastsOf(room.lesson!.kit).map((p) => p.language);
  const all = Object.keys(LANGUAGES) as Language[];
  const making = all.filter((l) => !have.includes(l) && room.kit.work[`podcast ${l}`]);
  const shown = [...have, ...making];
  const rest = all.filter((l) => !shown.includes(l));
  return (
    <div role="group" aria-label="Languages of the podcast" className="flex flex-wrap items-center gap-1.5">
      {shown.map((l) => <button key={l} type="button" lang={l} aria-pressed={l === now} onClick={() => onNow(l)} className={`flex h-9 items-center gap-2 rounded-full px-3.5 text-[15px] transition-colors duration-150 ${l === now ? "bg-ink font-medium text-ground" : "border-[1.5px] border-line text-ink-2 hover:text-ink"}`}>{LANGUAGES[l].name}{room.kit.work[`podcast ${l}`] === "making" && <span className="text-[13px] tabular-nums">{Math.round(room.kit.progress(l) * 100)} %</span>}</button>)}
      {rest.length > 0 && <label className={`${pill} relative gap-1.5 !h-9 !px-3 !text-[15px] focus-within:outline-2 focus-within:outline-peacock`}><Icon icon={Add01Icon} size={17} />In another language
        <select aria-label="Make the podcast in another language" value="" onChange={(e) => { const l = e.target.value as Language; if (!l) return; onNow(l); void room.kit.makePodcast(l); }} className="absolute inset-0 cursor-pointer opacity-0"><option value="">Choose a language</option>{rest.map((l) => <option key={l} value={l}>{LANGUAGES[l].name === LANGUAGES[l].english ? LANGUAGES[l].name : `${LANGUAGES[l].name}, ${LANGUAGES[l].english}`}</option>)}</select></label>}
    </div>
  );
}

function Podcast({ room, large, others, onOther }: { room: Classroom; large?: boolean | undefined; others: Lesson[]; onOther?: ((id: string) => void) | undefined }) {
  const lesson = room.lesson!;
  const all = podcastsOf(lesson.kit);
  const [chosen, setChosen] = useState<Language | null>(null);
  const language = chosen ?? (all.find((p) => p.language === lesson.kit.language) ?? all[0])?.language ?? lesson.kit.language;
  const podcast = all.find((p) => p.language === language);
  const work = room.kit.work[`podcast ${language}`];
  const audio = useRef<HTMLAudioElement>(null);
  const [url, setUrl] = useState("");
  const [sound, setSound] = useState<Envelope | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  useEffect(() => {
    setUrl("");
    setPlaying(false);
    if (!podcast) return;
    let made = "";
    let gone = false;
    void room.kit.podcast(language).then((p) => { if (!p || gone) return; setUrl((made = URL.createObjectURL(p.file))); setSound(p.envelope); });
    return () => { gone = true; if (made) URL.revokeObjectURL(made); };
  }, [room, podcast, language]);
  useEffect(() => { if (url && goesOn) { goesOn = false; void audio.current?.play().catch(() => {}); } }, [url]);
  const now = useCallback(() => audio.current?.currentTime ?? 0, []);
  const bands = useCallback((t: number) => (audio.current?.paused === false ? at(sound, t) : at(null, 0)), [sound]);
  const parts = useMemo(() => (podcast ? partsOfKit(podcast) : []), [podcast]);
  const name = LANGUAGES[language].name;
  if (!podcast) return (
    <div className={plays(room, "Podcast") ? "px-6 pt-5 pb-8" : ""}>
      {(all.length > 0 || work) && <div className="mb-7"><Languages room={room} now={language} onNow={setChosen} /></div>}
      {work === "making" ? <Made room={room} part="cards" p={room.kit.progress(language)} wait={room.kit.progress(language) ? `Recording it in ${name}` : `Writing the conversation in ${name}`}>{null}</Made>
        : <Nothing name="train" title={work === "failed" ? "That did not work" : "For the bus"} action={<div className="flex flex-wrap items-center gap-2"><button type="button" className={strong} onClick={() => void room.kit.makePodcast(language)}>{work === "failed" ? "Try again" : `Make it in ${name}`}</button>{!all.length && !work && <Languages room={room} now={language} onNow={setChosen} />}</div>}>Two voices talk this lesson through, in short parts that you can hear one by one, and you can read along. Make it in your own language, and in that of a friend. It takes about a minute.</Nothing>}
    </div>
  );
  const narrow = matchMedia("(max-width: 1023px)").matches;
  const queue = others.filter((l) => l.kit.podcast && l.id !== lesson.id);
  const go = (id: string) => { goesOn = true; onOther?.(id); };
  const old = podcast.upTo !== undefined && lesson.beats.filter((b) => b.say && b.id > podcast.upTo!).length >= 3;
  return (
    <div className="flex h-full flex-col">
      <audio ref={audio} src={url || undefined} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
      <div className={`flex shrink-0 flex-wrap items-center gap-2 pb-4 ${!large || narrow ? "px-6 pt-4" : ""}`}>
        <Languages room={room} now={language} onNow={setChosen} />
        <button type="button" disabled={room.kit.work.file === "making"} onClick={() => void room.kit.share(language)} className={`${pill} gap-2 !h-9 !px-3.5 !text-[15px] lg:ml-auto`}><Icon icon={Share08Icon} size={17} />{room.kit.work.file === "making" ? "Packing it" : "Share"}</button>
      </div>
      {(old || work) && <div className={`shrink-0 pb-4 ${!large || narrow ? "px-6" : ""}`}>{work === "making" ? <p role="status" className="text-[15px] text-ink-2">Making it new, {Math.round(room.kit.progress(language) * 100)} %</p> : <p className="text-[15px] text-ink-2">{work === "failed" ? "That did not work." : "The lesson went on after this was recorded."} <button type="button" onClick={() => void room.kit.makePodcast(language)} className="border-b-[1.5px] border-line font-medium text-ink hover:border-peacock">{work === "failed" ? "Try again" : "Make it new"}</button></p>}</div>}
      <div className="min-h-0 flex-1"><Player key={language} title={podcast.title ?? lesson.title} lines={podcast.lines} parts={parts} seconds={podcast.seconds} now={now} bands={bands} playing={playing} lang={podcast.language} small={!large || narrow} speed={speed} cover={<Sleeve lesson={lesson} />}
        onToggle={() => { room.hush(); void (playing ? audio.current?.pause() : audio.current?.play()); }}
        onJump={(to) => { if (audio.current) { audio.current.currentTime = Math.min(podcast.seconds - 0.05, Math.max(0, to)); if (!playing) { room.hush(); void audio.current.play(); } } }}
        onSpeed={() => { const s = speed >= 1.75 ? 0.75 : speed + 0.25; setSpeed(s); if (audio.current) audio.current.playbackRate = s; }}
        onSave={() => void room.kit.export("podcast", language)} onNext={queue[0] && onOther ? () => go(queue[0]!.id) : undefined}
        more={queue.length > 0 && onOther && (
          <div className="mt-6 border-t-[1.5px] border-line pt-5">
            <h3 className="mb-2 text-[15px] font-semibold text-ink-2">From your other sessions</h3>
            <ul className="-mx-3 grid">{queue.map((l) => (
              <li key={l.id}><button type="button" lang={l.kit.podcast!.language} onClick={() => go(l.id)} className="flex w-full items-center gap-3.5 rounded-xl px-3 py-2 text-left transition-colors duration-150 hover:bg-line/40"><span className="block size-11 shrink-0 overflow-hidden rounded-lg"><Sleeve lesson={l} /></span><span className="min-w-0 flex-1 truncate text-[16px]">{l.title}</span><span className="text-[14px] text-ink-2 tabular-nums">{minutes(l.kit.podcast!.seconds)}</span></button></li>
            ))}</ul>
          </div>
        )} /></div>
    </div>
  );
}

function Sources({ room }: { room: Classroom }) {
  const { sources, pictures = {} } = room.lesson!;
  const shown = Object.values(pictures).filter((p) => p.credit);
  if (!sources.length && !shown.length) return <Nothing name="book" title="Nothing was looked up">The teacher used general knowledge for this lesson, so check important facts in your textbook.</Nothing>;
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
