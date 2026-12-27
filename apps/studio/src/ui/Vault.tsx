import { Cards01Icon, Delete02Icon, HeadphonesIcon, Note01Icon, QuizIcon, Search01Icon } from "@hugeicons/core-free-icons";
import { LANGUAGES, due, type Material } from "@eklavya/engine";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { panelsOf } from "../board/panels";
import { addExamples } from "../live/examples";
import { store, type Learner, type Lesson } from "../live/store";
import { Cover } from "./Cover";
import { Icon, IconButton, pill, strong } from "./Icon";
import { Ink } from "./Ink";
import type { Tab } from "./KitDrawer";
import { CardFace, toneOf } from "./Deck";
import { Doodle } from "./Doodle";
import { minutes } from "./Player";
import { Rich } from "./Rich";
import { waitingIn } from "./Reader";
import { DropZone, kindOf } from "./Upload";

export const SHELVES = ["Lessons", "Notes", "Cards", "Quizzes", "Podcasts", "Drawings", "Books"] as const;
export type Shelf = (typeof SHELVES)[number];
export type Things = { lessons: Lesson[]; books: Material[]; learner: Learner };

/** Everything that is stored. It is read again when `version` changes. */
export function useThings(version: unknown): [Things | null, () => void] {
  const [things, setThings] = useState<Things | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    let gone = false;
    void Promise.all([store.lessons(), store.materials(), store.learner()]).then(
      ([lessons, books, learner]) => { if (!gone) setThings({ lessons, books: books.sort((a, b) => b.added - a.added), learner }); },
      () => { if (!gone) setThings({ lessons: [], books: [], learner: { hard: [] } }); },
    );
    return () => { gone = true; };
  }, [version, n]);
  return [things, () => setN((k) => k + 1)];
}

const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long" });
const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const about = (l: Lesson) => `${l.example ? "Example" : day.format(l.created)}, ${Math.max(1, Math.round(l.seconds / 60))} min, ${LANGUAGES[l.language].name}`;
const textOf = (l: Lesson) => `${l.title} ${l.question} ${l.beats.map((b) => b.say).join(" ")} ${l.kit.notes?.summary ?? ""} ${l.kit.cards?.map((c) => `${c.front} ${c.back}`).join(" ") ?? ""}`.toLowerCase();

type Open = (id: string, part?: Tab, panel?: number) => void;

/** The library: every lesson, and everything that was made from one. */
export function Vault({ things, reload, shelf, onShelf, onOpen, onPractice, onAsk, onBook, onFile = () => {}, onFiles = () => {}, still }: {
  things: Things; reload: () => void; shelf: Shelf; onShelf: (s: Shelf) => void; onOpen: Open; onPractice: () => void; onAsk: (text: string) => void; onBook: (m: Material) => void; onFile?: () => void; onFiles?: (files: FileList) => void; /** On the site it is only looked at. */ still?: boolean;
}) {
  const [query, setQuery] = useState("");
  const { lessons, books, learner } = things;
  const wanted = query.trim().toLowerCase();
  const found = useMemo(() => (wanted ? lessons.filter((l) => textOf(l).includes(wanted)) : lessons), [lessons, wanted]);
  const foundBooks = books.filter((b) => !wanted || `${b.name} ${b.pieces.map((p) => p.text).join(" ")}`.toLowerCase().includes(wanted));
  const waiting = waitingIn(lessons).length;
  const hard = learner.hard.at(-1);
  const recent = still ? undefined : lessons.find((l) => !l.example);
  const count: Record<Shelf, number> = {
    Lessons: lessons.length, Notes: lessons.filter((l) => l.kit.notes).length, Cards: lessons.reduce((n, l) => n + (l.kit.cards?.length ?? 0), 0), Quizzes: lessons.filter((l) => l.kit.quiz).length,
    Podcasts: lessons.filter((l) => l.kit.podcast).length, Drawings: lessons.reduce((n, l) => n + panelsOf(l).filter((p) => p.drawn).length, 0), Books: books.length,
  };

  if (!lessons.length && !books.length) return <Empty onDone={reload} />;
  const row = { lessons: found, onOpen };
  return (
    <section aria-label="Library" className="relative mx-auto w-[min(1240px,100%-3rem)] pb-28 max-sm:w-[calc(100%-2.5rem)]">
      {(recent || waiting > 0 || hard) && (
        <div className={`mb-14 grid divide-line lg:grid-flow-col lg:auto-cols-fr lg:divide-x-[1.5px] max-lg:divide-y-[1.5px] max-sm:mb-9 [&>*]:py-5 lg:[&>*]:px-8 lg:[&>*:first-child]:pl-0 lg:[&>*:last-child]:pr-0 border-b-[1.5px] ${still ? "border-line border-t-[1.5px]" : "border-line"}`}>
          {recent && <button type="button" onClick={() => onOpen(recent.id)} className="group flex min-w-0 items-center gap-5 text-left max-sm:gap-4">
            <span className="dots block h-21 w-32 shrink-0 overflow-hidden rounded-xl border-[1.5px] border-line bg-raised p-2 transition-colors duration-150 group-hover:border-ink-2 max-sm:w-26"><Cover lesson={recent} part /></span>
            <span className="min-w-0 flex-1"><span lang={recent.language} className="block truncate text-[19px] leading-[1.4] font-semibold">{recent.title}</span><span className="block truncate text-[16px] text-ink-2">{recent.left.length ? `${many(recent.left.length, "part")} still to come` : about(recent)}</span></span>
            <span className={`${pill} shrink-0 group-hover:border-ink-2`}>{recent.left.length ? "Go on" : "Open it"}</span>
          </button>}
          {waiting > 0 && <div className="flex items-center justify-between gap-5"><p className="text-[19px] leading-[1.4]"><b className="font-semibold">{many(waiting, "card")}</b> {waiting === 1 ? "is" : "are"} waiting for you</p><button type="button" className={strong} onClick={onPractice}>Practise</button></div>}
          {hard && <div className="flex items-center justify-between gap-5"><p className="line-clamp-2 text-[17px] leading-[1.45]"><span className="text-ink-2">This was hard for you: </span>{hard.what}</p><button type="button" className={`${pill} shrink-0`} onClick={() => onAsk(`Explain this to me again, in another way: ${hard.what}`)}>Try again</button></div>}
        </div>
      )}
      <div className={still ? "" : "sticky top-0 z-10 bg-ground pt-2"}>
        <div className="flex items-end gap-x-8 border-b-[1.5px] border-line max-lg:flex-col-reverse max-lg:items-stretch">
          <div role="tablist" aria-label="Library" className="flex min-w-0 flex-1 gap-7 overflow-x-auto [scrollbar-width:none] max-sm:gap-5">
            {SHELVES.map((s) => (
              <button key={s} type="button" role="tab" aria-selected={shelf === s} onClick={() => onShelf(s)}
                className={`relative h-13 shrink-0 text-[18px] transition-colors duration-150 ${shelf === s ? "font-semibold after:absolute after:inset-x-0 after:-bottom-px after:h-[2.5px] after:bg-ink" : "text-ink-2 hover:text-ink"}`}>{s}{count[s] > 0 && <span className="ml-1.5 text-[14px] font-normal text-ink-2 tabular-nums">{count[s]}</span>}</button>
            ))}
          </div>
          <label className="mb-2 flex h-11 w-64 items-center gap-2 rounded-full border-[1.5px] border-line px-4 focus-within:border-ink-2 max-lg:w-full"><Icon icon={Search01Icon} size={19} />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search everything" aria-label="Search everything" className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-ink-2" /></label>
        </div>
      </div>
      <div role="tabpanel" aria-label={shelf} className="pt-9">
        {wanted && !(shelf === "Books" ? foundBooks : found).length ? <p className="text-[19px] text-ink-2">Nothing here mentions “{query.trim()}”.</p>
          : shelf === "Lessons" ? <Lessons {...row} {...(!still && { reload })} />
          : shelf === "Notes" ? <Notes {...row} />
          : shelf === "Cards" ? <Decks {...row} />
          : shelf === "Quizzes" ? <Quizzes {...row} />
          : shelf === "Podcasts" ? <Podcasts {...row} />
          : shelf === "Drawings" ? <Drawings {...row} />
          : <Books books={foundBooks} onBook={onBook} reload={reload} onFile={onFile} onFiles={onFiles} />}
      </div>
    </section>
  );
}

type Row = { lessons: Lesson[]; onOpen: Open };
const grid = "grid gap-x-7 gap-y-10 grid-cols-[repeat(auto-fill,minmax(min(17.5rem,100%),1fr))]";
const Hint = ({ children }: { children: ReactNode }) => <p className="max-w-[34em] text-[18px] leading-[1.6] text-ink-2">{children}</p>;

function Lessons({ lessons, onOpen, reload }: Row & { reload?: () => void }) {
  const [asking, setAsking] = useState("");
  if (!lessons.length) return <Hint>Ask something above. The whole lesson is kept here, with its board and its voice.</Hint>;
  return (
    <ul className={grid}>
      {lessons.map((l) => {
        const cards = l.kit.cards ? due(l.kit.cards).length : 0;
        const parts = [["Notes", Note01Icon, !!l.kit.notes], ["Cards", Cards01Icon, !!l.kit.cards], ["Quiz", QuizIcon, !!l.kit.quiz], ["Podcast", HeadphonesIcon, !!l.kit.podcast]] as const;
        return (
          <li key={l.id} className="group">
            <button type="button" onClick={() => onOpen(l.id)} aria-label={`Open ${l.title}`} className="dots block aspect-[16/11] w-full overflow-hidden rounded-2xl border-[1.5px] border-line bg-raised p-4 transition-colors duration-150 hover:border-ink-2"><Cover lesson={l} part /></button>
            {asking === l.id ? (
              <div className="mt-3 flex min-h-24 flex-wrap content-start items-center gap-x-5 text-[17px]"><p className="w-full">Delete this lesson and everything made from it?</p>
                <button type="button" autoFocus className="h-11 font-medium" onClick={() => setAsking("")}>Keep</button><button type="button" className="h-11 font-medium text-sindoor" onClick={() => void store.remove(l.id).then(() => reload?.())}>Delete</button></div>
            ) : (
              <div className="mt-3.5">
                <h3 lang={l.language} className="text-[19px] leading-[1.3] font-semibold"><button type="button" tabIndex={-1} onClick={() => onOpen(l.id)} className="line-clamp-2 text-left">{l.title}</button></h3>
                <p className="mt-0.5 text-[15px] text-ink-2">{about(l)}</p>
                <div className="mt-1.5 -ml-2.5 flex items-center">
                  {parts.filter((p) => p[2]).map(([name, icon]) => <button key={name} type="button" title={name} aria-label={`${name} of ${l.title}`} onClick={() => onOpen(l.id, name)} className="flex h-11 min-w-11 items-center justify-center gap-1 rounded-full px-2.5 hover:bg-line/70"><Icon icon={icon} size={20} />{name === "Cards" && cards > 0 && <span className="text-[14px] tabular-nums">{cards}</span>}</button>)}
                  {reload && <span className="ml-auto opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100"><IconButton icon={Delete02Icon} label={`Delete ${l.title}`} onClick={() => setAsking(l.id)} /></span>}
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Lessons from which this can still be made. */
const Missing = ({ lessons, part, onOpen, text }: Row & { part: Tab; text: string }) => lessons.length > 0 && (
  <div className="mt-14">
    <h3 className="text-[19px] font-semibold">{text}</h3>
    <ul className="mt-3 flex flex-wrap gap-2">{lessons.map((l) => <li key={l.id}><button type="button" lang={l.language} onClick={() => onOpen(l.id, part)} className={`${pill} max-w-[19rem]`}><span className="truncate leading-[1.5]">{l.title}</span></button></li>)}</ul>
  </div>
);

function Notes({ lessons, onOpen }: Row) {
  const have = lessons.filter((l) => l.kit.notes);
  return (
    <>
      {!have.length && <Hint>When a lesson ends, its notes are written for you and put here.</Hint>}
      <ul className="grid gap-6 grid-cols-[repeat(auto-fill,minmax(min(20rem,100%),1fr))]">
        {have.map((l) => {
          const n = l.kit.notes!;
          return (
            <li key={l.id}>
              <button type="button" lang={l.kit.language} onClick={() => onOpen(l.id, "Notes")} className="relative flex h-[23rem] flex-col w-full overflow-hidden rounded-t-md rounded-b-2xl border-[1.5px] border-line bg-raised px-7 pt-7 text-left transition-colors duration-150 hover:border-ink-2">
                <span className="block font-display text-[27px] leading-[1.12] text-balance">{l.title}</span>
                <span className="mt-3 block text-[16px] leading-[1.6]"><Rich>{n.summary}</Rich></span>
                {n.sections.map((s, i) => <span key={i} className="mt-4 block text-[16px] leading-[1.6]"><b className="font-semibold"><Rich>{s.title}</Rich></b><span className="block text-ink-2"><Rich>{s.paragraphs[0]?.text ?? ""}</Rich></span></span>)}
                <span aria-hidden className="absolute inset-x-0 bottom-0 h-24 bg-linear-to-t from-raised to-transparent" />
              </button>
              <p className="mt-2.5 text-[15px] text-ink-2">{about(l)}</p>
            </li>
          );
        })}
      </ul>
      <Missing lessons={lessons.filter((l) => !l.kit.notes)} part="Notes" onOpen={onOpen} text="Write notes for" />
    </>
  );
}

function Decks({ lessons, onOpen }: Row) {
  const have = lessons.filter((l) => l.kit.cards?.length);
  return (
    <>
      {!have.length && <Hint>Cards are written after each lesson. They come back shortly before you would forget them.</Hint>}
      <ul className={grid}>
        {have.map((l) => {
          const cards = l.kit.cards!;
          const waiting = due(cards);
          return (
            <li key={l.id}>
              <button type="button" lang={l.kit.language} onClick={() => onOpen(l.id, "Cards")} aria-label={`Cards of ${l.title}`} className="group relative isolate block aspect-[4/5] w-full">
                {cards.length > 2 && <span aria-hidden className="absolute inset-0 -z-2 origin-bottom-left rotate-[2.4deg] [container-type:inline-size] transition-transform duration-300 group-hover:translate-x-3 group-hover:rotate-[6deg]"><CardFace lesson={l} card={cards[2]!} /></span>}
                {cards.length > 1 && <span aria-hidden className="absolute inset-0 -z-1 origin-bottom-left rotate-[1.1deg] [container-type:inline-size] transition-transform duration-300 group-hover:translate-x-1.5 group-hover:rotate-[2.8deg]"><CardFace lesson={l} card={cards[1]!} /></span>}
                <span className="block size-full [container-type:inline-size] transition-transform duration-300 group-hover:-rotate-1"><CardFace lesson={l} card={waiting[0] ?? cards[0]!} /></span>
              </button>
              <h3 lang={l.language} className="mt-4 truncate text-[19px] leading-[1.4] font-semibold">{l.title}</h3>
              <p className="text-[15px] text-ink-2">{many(cards.length, "card")}, {waiting.length ? `${waiting.length} waiting` : "none waiting"}</p>
            </li>
          );
        })}
      </ul>
      <Missing lessons={lessons.filter((l) => !l.kit.cards)} part="Cards" onOpen={onOpen} text="Write cards for" />
    </>
  );
}

const tile = "group relative flex aspect-[4/3] w-full flex-col justify-between overflow-hidden rounded-[1.6rem] p-6 text-left transition-transform duration-200 hover:-translate-y-1";
const big = "line-clamp-2 pb-0.5 font-display text-[clamp(24px,2.2vw,31px)] leading-[1.12] text-balance";

function Quizzes({ lessons, onOpen }: Row) {
  const have = lessons.filter((l) => l.kit.quiz?.length);
  return (
    <>
      {!have.length && <Hint>A few questions show you what stayed. Choose a lesson to be asked about.</Hint>}
      <ul className={grid}>{have.map((l) => {
        const r = l.kit.result;
        const doodle = l.kit.quiz!.find((q) => q.doodle)?.doodle;
        return (
          <li key={l.id}>
            <button type="button" lang={l.kit.language} onClick={() => onOpen(l.id, "Quiz")} aria-label={`Quiz of ${l.title}`} className={`${tile} ${toneOf(`${l.id}quiz`)}`}>
              <span className="flex items-start justify-between gap-4"><span className="font-display text-[64px] leading-[0.8] tabular-nums">{r ? <>{r.right}<span className="text-[0.45em] opacity-70">/{r.of}</span></> : l.kit.quiz!.length}</span>{doodle && <Doodle name={doodle} className="size-20 shrink-0" />}</span>
              <span className={big}>{l.title}</span>
            </button>
            <p className="mt-3 text-[15px] text-ink-2">{r ? `Last tried on ${day.format(r.at)}` : "questions, not tried yet"}</p>
          </li>
        );
      })}</ul>
      <Missing lessons={lessons.filter((l) => !l.kit.quiz)} part="Quiz" onOpen={onOpen} text="Make a quiz from" />
    </>
  );
}

function Podcasts({ lessons, onOpen }: Row) {
  const have = lessons.filter((l) => l.kit.podcast);
  return (
    <>
      {!have.length && <Hint>Two voices talk a lesson through while you are on the bus, and you can read along. Making one takes about a minute.</Hint>}
      <ul className={grid}>{have.map((l) => (
        <li key={l.id}>
          <button type="button" lang={l.kit.podcast!.language} data-ground="land" onClick={() => onOpen(l.id, "Podcast")} aria-label={`Podcast of ${l.title}`} className={`${tile} bg-ground text-ink`}>
            <span aria-hidden className="absolute top-4 right-5 flex w-[46%]"><Doodle name="bird" className="w-1/2 -scale-x-100" /><Doodle name="bird" className="w-1/2 text-[#ffd277]" /></span>
            <span className="text-[17px] tabular-nums">{minutes(l.kit.podcast!.seconds)}</span>
            <span className={`${big} relative`}>{l.title}</span>
          </button>
          <p className="mt-3 text-[15px] text-ink-2">{LANGUAGES[l.kit.podcast!.language].name}</p>
        </li>
      ))}</ul>
      <Missing lessons={lessons.filter((l) => !l.kit.podcast)} part="Podcast" onOpen={onOpen} text="Make a podcast from" />
    </>
  );
}

function Drawings({ lessons, onOpen }: Row) {
  const all = lessons.flatMap((l) => panelsOf(l).filter((p) => p.drawn).map((p) => ({ l, p })));
  if (!all.length) return <Hint>Every diagram, graph and picture that was put on the board is kept here.</Hint>;
  return (
    <ul className="grid gap-6 grid-cols-[repeat(auto-fill,minmax(min(24rem,100%),1fr))]">
      {all.map(({ l, p }) => (
        <li key={`${l.id}${p.panel}`}>
          <button type="button" onClick={() => onOpen(l.id, undefined, p.panel)} aria-label={`${p.title}, on the board of ${l.title}`} className="dots block aspect-[4/3] w-full rounded-2xl border-[1.5px] border-line bg-raised p-5 transition-colors duration-150 hover:border-ink-2"><Cover lesson={l} panel={p.panel} part /></button>
          <p lang={l.language} className="mt-3 text-[17px] leading-[1.45]">{p.title}{p.title !== l.title && <span className="block text-[15px] text-ink-2">{l.title}</span>}</p>
        </li>
      ))}
    </ul>
  );
}

function Books({ books, onBook, reload, onFile, onFiles }: { books: Material[]; onBook: (m: Material) => void; reload: () => void; onFile: () => void; onFiles: (files: FileList) => void }) {
  if (!books.length) return <div className="mx-auto max-w-3xl"><DropZone large onChoose={onFile} onFiles={onFiles} /></div>;
  return (
    <>
    <div className="mb-8 max-w-2xl"><DropZone onChoose={onFile} onFiles={onFiles} /></div>
    <ul>
      {books.map((b) => (
        <li key={b.id} className="flex min-h-21 items-center gap-5 border-b-[1.5px] border-line py-3 first:border-t-[1.5px] max-sm:gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-peacock/12 text-peacock"><Icon icon={kindOf(b.name)} size={27} /></span>
          <span className="min-w-0 flex-1"><span className="block truncate text-[20px] leading-[1.4] font-semibold">{b.name}</span><span className="text-[16px] text-ink-2">{many(b.pages, "page")}, since {day.format(b.added)}</span></span>
          <button type="button" className={pill} onClick={() => onBook(b)}>Learn from it</button>
          <IconButton icon={Delete02Icon} label={`Delete ${b.name}`} onClick={() => void store.removeMaterial(b.id).then(reload)} />
        </li>
      ))}
    </ul>
    </>
  );
}

/** The first visit. */
function Empty({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <section aria-label="Library" className="mx-auto grid w-[min(1000px,100%-3rem)] items-center gap-x-20 gap-y-8 pt-10 pb-24 md:grid-cols-[0.7fr_1fr] max-sm:w-[calc(100%-2.5rem)]">
      <Ink name="nest" label="A weaver bird builds its nest" className="mx-auto w-[min(74%,330px)]" />
      <div>
        <h2 className="font-display text-[clamp(34px,4vw,52px)] leading-[1.08] text-balance">Your nest is still empty</h2>
        <p className="mt-4 text-[19px] leading-[1.6] text-ink-2">Every lesson you begin is kept here, on this device: the board, the voice, your notes, cards, quizzes and podcasts. It grows one straw at a time.</p>
        <button type="button" disabled={busy} className={`${pill} mt-6`} onClick={() => { setBusy(true); void addExamples().then(onDone, onDone); }}>{busy ? "Putting them there" : "Put three example lessons there"}</button>
      </div>
    </section>
  );
}
