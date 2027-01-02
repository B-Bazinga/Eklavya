import { Add01Icon, ArrowDown01Icon, Delete02Icon, Edit02Icon, Folder01Icon, FolderLibraryIcon, PlayIcon, Search01Icon } from "@hugeicons/core-free-icons";
import { LANGUAGES, due, isOffer, type Material } from "@eklavya/engine";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { panelsOf } from "../board/panels";
import { holdsOf } from "../live/classroom";
import { addExamples } from "../live/examples";
import { store, type Learner, type Lesson, type Subject } from "../live/store";
import { Cover } from "./Cover";
import { CardFace } from "./Deck";
import { Icon, IconButton, pill, strong } from "./Icon";
import { Ink } from "./Ink";
import { FilmShelf, useFilms } from "./Films";
import { Sleeve, TAB_ICONS, stateOf, type Tab } from "./KitDrawer";
import { minutes } from "./Player";
import { Rich } from "./Rich";
import { waitingIn } from "./Reader";
import { DropZone, kindOf } from "./Upload";

export type Things = { lessons: Lesson[]; books: Material[]; learner: Learner; subjects: Subject[] };
/** What the library shows: everything, the documents, or one subject by its id. */
export type Shelf = "all" | "documents" | "recordings" | (string & {});

/** Everything that is stored. It is read again when `version` changes. */
export function useThings(version: unknown): [Things | null, () => void] {
  const [things, setThings] = useState<Things | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    let gone = false;
    void Promise.all([store.lessons(), store.materials(), store.learner(), store.subjects()]).then(
      ([lessons, books, learner, subjects]) => { if (!gone) setThings({ lessons, books: books.sort((a, b) => b.added - a.added), learner, subjects }); },
      () => { if (!gone) setThings({ lessons: [], books: [], learner: { hard: [] }, subjects: [] }); },
    );
    return () => { gone = true; };
  }, [version, n]);
  return [things, () => setN((k) => k + 1)];
}

const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long" });
const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const about = (l: Lesson) => `${l.example ? "Example" : day.format(l.created)}, ${Math.max(1, Math.round(l.seconds / 60))} min, ${LANGUAGES[l.language].name}`;
const textOf = (l: Lesson) => `${l.title} ${l.question} ${l.beats.map((b) => b.say).join(" ")} ${l.kit.notes?.summary ?? ""} ${l.kit.cards?.map((c) => `${c.front} ${c.back}`).join(" ") ?? ""}`.toLowerCase();
/** The colours of subjects. */
const DOTS = ["#0b7c98", "#c2512f", "#2f7d4f", "#d79a1e", "#7a4db3", "#b23a6b"] as const;
const Dot = ({ tone, size = 11 }: { tone: number; size?: number }) => <span aria-hidden className="shrink-0 rounded-[3px]" style={{ background: DOTS[tone % DOTS.length], width: size, height: size }} />;

type Open = (id: string, part?: Tab, panel?: number) => void;

/** The library: subjects at the left, sessions at the right. A session opens to show everything that was made from it. */
export function Vault({ things, reload, shelf, onShelf, onOpen, onPractice, onAsk, onBook, onAdd, onFile, onFiles }: {
  things: Things; reload: () => void; shelf: Shelf; onShelf: (s: Shelf) => void; onOpen: Open; onPractice: () => void; onAsk: (text: string) => void; onBook: (m: Material) => void;
  /** Puts documents that are here already into a subject. */ onAdd: (subject: string, books: Material[]) => void; onFile: () => void; onFiles: (files: FileList) => void;
}) {
  const films = useFilms();
  const [query, setQuery] = useState("");
  const [making, setMaking] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const { lessons, books, learner, subjects } = things;
  const subject = subjects.find((s) => s.id === shelf);
  const wanted = query.trim().toLowerCase();
  const mine = useMemo(() => lessons.filter((l) => (!subject || l.subject === subject.id) && (!wanted || textOf(l).includes(wanted))), [lessons, subject, wanted]);
  const waiting = waitingIn(subject ? mine : lessons).length;
  const hard = learner.hard.findLast((h) => !isOffer(h.what));

  const create = async (name: string) => {
    setMaking(false);
    if (!name.trim()) return;
    const s: Subject = { id: crypto.randomUUID(), name: name.trim().slice(0, 60), tone: subjects.length, books: [], created: Date.now() };
    await store.saveSubject(s);
    reload();
    onShelf(s.id);
  };
  if (!lessons.length && !books.length && !subjects.length) return <Empty onDone={reload} />;

  const row = (now: boolean) => `flex h-11 w-full shrink-0 items-center gap-3 rounded-xl px-3 text-left text-[16px] transition-colors duration-150 ${now ? "bg-line/70 font-semibold" : "text-ink-2 hover:bg-line/40 hover:text-ink"}`;
  const count = (n: number) => <span className="text-[14px] font-normal text-ink-2 tabular-nums">{n || ""}</span>;
  return (
    <section aria-label="Library" className="relative mx-auto grid w-[min(1240px,100%-3rem)] gap-x-12 gap-y-6 pb-28 max-lg:grid-cols-[minmax(0,1fr)] max-sm:w-[calc(100%-2.5rem)] lg:grid-cols-[232px_1fr]">
      <nav aria-label="Subjects" className="min-w-0 lg:sticky lg:top-6 lg:self-start">
        <div className="flex gap-1 max-lg:overflow-x-auto lg:flex-col [scrollbar-width:none]">
          <button type="button" aria-current={!subject && shelf !== "documents" && shelf !== "recordings" ? "page" : undefined} onClick={() => onShelf("all")} className={`${row(!subject && shelf !== "documents" && shelf !== "recordings")} max-lg:w-auto`}><Icon icon={FolderLibraryIcon} size={20} /><span className="flex-1 whitespace-nowrap">All sessions</span>{count(lessons.length)}</button>
          <button type="button" aria-current={shelf === "documents" ? "page" : undefined} onClick={() => onShelf("documents")} className={`${row(shelf === "documents")} max-lg:w-auto`}><Icon icon={kindOf("a.pdf")} size={20} /><span className="flex-1">Documents</span>{count(books.length)}</button>
          <button type="button" aria-current={shelf === "recordings" ? "page" : undefined} onClick={() => onShelf("recordings")} className={`${row(shelf === "recordings")} max-lg:w-auto`}><Icon icon={TAB_ICONS.Recording} size={20} /><span className="flex-1">Recordings</span>{count(films.all.length)}</button>
          <div className="mt-4 mb-1 flex items-center justify-between pl-3 text-[14px] text-ink-2 max-lg:hidden">Subjects</div>
          {subjects.map((s) => <button key={s.id} type="button" aria-current={subject === s ? "page" : undefined} onClick={() => onShelf(s.id)} className={`${row(subject === s)} max-lg:w-auto`}><span className="grid w-5 place-items-center"><Dot tone={s.tone} /></span><span className="min-w-0 flex-1 truncate leading-[1.5] max-lg:flex-none">{s.name}</span>{count(lessons.filter((l) => l.subject === s.id).length)}</button>)}
          {making ? <Name label="Name of the subject" start="" onDone={(n) => void create(n)} /> : <button type="button" onClick={() => setMaking(true)} className={`${row(false)} max-lg:w-auto`}><Icon icon={Add01Icon} size={20} /><span className="whitespace-nowrap">New subject</span></button>}
        </div>
      </nav>
      <div className="min-w-0">
        {shelf === "documents" ? <Books books={books.filter((b) => !wanted || b.name.toLowerCase().includes(wanted))} onBook={onBook} reload={reload} onFile={onFile} onFiles={onFiles} /> : shelf === "recordings" ? <FilmShelf lessons={lessons} wanted={wanted} onOpen={(id) => onOpen(id, "Recording")} /> : (
          <>
            {subject ? <SubjectHead key={subject.id} subject={subject} books={books} reload={reload} onGone={() => onShelf("all")} onAdd={onAdd} onFile={onFile} /> : <h2 className="text-[26px] leading-[1.25] font-semibold">Your sessions</h2>}
            {!wanted && (waiting > 0 || (hard && !subject)) && (
              <div className="mt-5 flex flex-wrap gap-3">
                {waiting > 0 && <div className="flex min-w-72 flex-1 items-center justify-between gap-5 rounded-2xl bg-line/45 py-3 pr-3 pl-5"><p className="text-[17px] leading-[1.4]"><b className="font-semibold">{many(waiting, "card")}</b> {waiting === 1 ? "is" : "are"} waiting for you</p><button type="button" className={`${strong} !h-10`} onClick={onPractice}>Practise</button></div>}
                {hard && !subject && <div className="flex min-w-72 flex-1 items-center justify-between gap-5 rounded-2xl bg-line/45 py-3 pr-3 pl-5"><p className="line-clamp-2 text-[16px] leading-[1.4]"><span className="text-ink-2">This was hard: </span>{hard.what}</p><button type="button" className={`${pill} !h-10 shrink-0`} onClick={() => onAsk(`Explain this to me again, in another way: ${hard.what}`)}>Try again</button></div>}
              </div>
            )}
            {(lessons.length > 3 || wanted) && <label className="mt-5 flex h-11 items-center gap-2.5 rounded-full border-[1.5px] border-line px-4 focus-within:border-ink-2"><Icon icon={Search01Icon} size={19} /><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={subject ? `Search in ${subject.name}` : "Search everything that was said, written and asked"} aria-label="Search" className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-ink-2" /></label>}
            {!mine.length ? <p className="mt-8 max-w-[34em] text-[17px] leading-[1.6] text-ink-2">{wanted ? `Nothing here mentions “${query.trim()}”.` : subject ? "No session yet. Ask something above, and it is kept in this subject. The teacher looks into the documents of the subject in every one of its sessions." : "Ask something above. The whole session is kept here, with its board and its voice."}</p> : (
              <ul className="mt-4">
                {mine.map((l) => <Session key={l.id} lesson={l} subjects={subjects} subject={subject ? undefined : subjects.find((s) => s.id === l.subject)} open={open === l.id} onToggle={() => setOpen(open === l.id ? null : l.id)} onOpen={onOpen} reload={reload} />)}
              </ul>
            )}
          </>
        )}
      </div>
    </section>
  );
}

/** A field for a name. Enter keeps it, Escape does not. */
function Name({ label, start, onDone }: { label: string; start: string; onDone: (name: string) => void }) {
  const over = useRef(false);
  const end = (name: string) => { if (!over.current) { over.current = true; onDone(name); } };
  return <input autoFocus defaultValue={start} maxLength={60} aria-label={label} placeholder="Physics, class 12" onFocus={(e) => e.currentTarget.select()} onBlur={(e) => end(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === "Enter") end(e.currentTarget.value); if (e.key === "Escape") { e.stopPropagation(); end(start); } }} className="h-11 w-full min-w-44 rounded-xl border-[1.5px] border-ink-2 bg-transparent px-3 text-[16px] outline-none placeholder:text-ink-2" />;
}

/** The name of a subject, and the documents that all of its sessions use. */
function SubjectHead({ subject, books, reload, onGone, onAdd, onFile }: { subject: Subject; books: Material[]; reload: () => void; onGone: () => void; onAdd: (subject: string, books: Material[]) => void; onFile: () => void }) {
  const [naming, setNaming] = useState(false);
  const [asking, setAsking] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const mine = subject.books.flatMap((id) => books.find((b) => b.id === id) ?? []);
  const others = books.filter((b) => !subject.books.includes(b.id));
  return (
    <header>
      <div className="flex min-h-11 items-center gap-3">
        <Dot tone={subject.tone} size={16} />
        {naming ? <Name label="Name of the subject" start={subject.name} onDone={(n) => { setNaming(false); if (n.trim()) void store.saveSubject({ ...subject, name: n.trim() }).then(reload); }} /> : <h2 className="min-w-0 truncate text-[26px] leading-[1.35] font-semibold">{subject.name}</h2>}
        {!naming && <span className="flex"><IconButton icon={Edit02Icon} label="Rename the subject" onClick={() => setNaming(true)} /><IconButton icon={Delete02Icon} label="Delete the subject" onClick={() => setAsking(true)} /></span>}
      </div>
      {asking && <div className="mt-1 flex flex-wrap items-center gap-x-5 text-[16px]"><p>Delete this subject? Its sessions and documents stay in your library.</p><button type="button" autoFocus className="h-11 font-medium" onClick={() => setAsking(false)}>Keep it</button><button type="button" className="h-11 font-medium text-sindoor" onClick={() => void store.removeSubject(subject.id).then(() => { onGone(); reload(); })}>Delete</button></div>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {mine.map((b) => <span key={b.id} className="flex h-10 max-w-72 items-center gap-2 rounded-full bg-peacock/10 pr-1 pl-3.5 text-[15px]"><span className="text-peacock"><Icon icon={kindOf(b.name)} size={18} /></span><span className="truncate">{b.name}</span><button type="button" aria-label={`Take ${b.name} out of the subject`} title="Take it out of the subject" onClick={() => void store.saveSubject({ ...subject, books: subject.books.filter((x) => x !== b.id) }).then(() => { onAdd(subject.id, []); reload(); })} className="grid size-8 place-items-center rounded-full text-[18px] leading-none text-ink-2 hover:bg-line hover:text-ink">×</button></span>)}
        {others.length ? (
          <>
            <button type="button" popoverTarget="add-books" className={`${pill} gap-2 !h-10 !px-3.5 !text-[15px] [anchor-name:--add-books]`}><Icon icon={Add01Icon} size={18} />Add a document</button>
            <div ref={menu} id="add-books" popover="auto" role="menu" aria-label="Documents" className="fixed inset-auto top-[calc(anchor(bottom)+6px)] left-[anchor(left)] m-0 max-h-80 w-80 overflow-y-auto rounded-2xl border-[1.5px] border-line bg-raised p-1.5 text-ink shadow-[0_12px_40px_rgb(0_0_0/0.12)] [position-anchor:--add-books] [position-try-fallbacks:flip-inline]">
              <button type="button" role="menuitem" onClick={() => { menu.current?.hidePopover(); onFile(); }} className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[16px] font-medium hover:bg-line/60"><Icon icon={Add01Icon} size={19} />Upload a new one</button>
              {others.map((b) => <button key={b.id} type="button" role="menuitem" onClick={() => { menu.current?.hidePopover(); onAdd(subject.id, [b]); }} className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[16px] hover:bg-line/60"><Icon icon={kindOf(b.name)} size={19} /><span className="truncate leading-[1.5]">{b.name}</span></button>)}
            </div>
          </>
        ) : <button type="button" onClick={onFile} className={`${pill} gap-2 !h-10 !px-3.5 !text-[15px]`}><Icon icon={Add01Icon} size={18} />Add a document</button>}
        {!mine.length && <span className="text-[15px] text-ink-2">Every session in this subject can look into them.</span>}
      </div>
    </header>
  );
}

const PARTS = ["Notes", "Cards", "Quiz", "Podcast"] as const;
const tile = "relative flex h-44 flex-col justify-start [&>*]:w-full w-full overflow-hidden rounded-2xl border-[1.5px] border-line bg-raised text-left transition-colors duration-150 hover:border-ink-2";

/** One session. Closed it is a line, open it shows its board and everything that was made from it. */
export function Session({ lesson: l, subjects, subject, open, onToggle, onOpen, reload }: { lesson: Lesson; subjects: Subject[]; subject?: Subject | undefined; open: boolean; onToggle: () => void; onOpen: Open; /** Without it nothing can be changed. */ reload?: () => void }) {
  const [asking, setAsking] = useState(false);
  const films = useFilms();
  return (
    <li className="border-b-[1.5px] border-line last:border-0">
      <button type="button" aria-expanded={open} onClick={onToggle} className="group flex w-full items-center gap-4 py-3 text-left">
        <span className="dots block h-16 w-24 shrink-0 overflow-hidden rounded-lg border-[1.5px] border-line bg-raised p-1.5 transition-colors duration-150 group-hover:border-ink-2 max-sm:w-20"><Cover lesson={l} part /></span>
        <span className="min-w-0 flex-1"><span lang={l.language} className="line-clamp-2 text-[18px] leading-[1.35] font-semibold">{l.title}</span><span className="mt-0.5 flex items-center gap-2 text-[15px] text-ink-2">{subject && <><Dot tone={subject.tone} size={9} /><span className="truncate">{subject.name},</span></>}<span className="truncate">{about(l)}{l.left.length > 0 && `, ${many(l.left.length, "part")} to go`}</span></span></span>
        <span aria-hidden className="flex gap-2.5 text-ink-2 max-sm:hidden">{PARTS.map((p) => <span key={p} className={l.kit[p.toLowerCase() as "notes"] ? "text-peacock" : "opacity-30"}><Icon icon={TAB_ICONS[p]} size={19} /></span>)}</span>
        <span aria-hidden className={`text-ink-2 transition-transform duration-200 ${open ? "rotate-180" : ""}`}><Icon icon={ArrowDown01Icon} size={22} /></span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.24, ease: [0.3, 0.8, 0.4, 1] }} className="overflow-hidden">
            <Inside lesson={l} onOpen={onOpen} />
            {reload && <div className="flex flex-wrap items-center gap-2 pb-6">
              {asking ? <><p className="w-full text-[16px]">Delete this session and everything made from it?</p><button type="button" autoFocus className={`${pill} !h-10 !text-[15px]`} onClick={() => setAsking(false)}>Keep it</button><button type="button" className={`${pill} !h-10 !text-[15px] text-sindoor`} onClick={() => void store.remove(l.id).then(() => { reload(); void films.read(); })}>Delete</button></> : <>
                <button type="button" className={`${strong} !h-10 !text-[15px]`} onClick={() => onOpen(l.id)}>{l.left.length ? "Go on with the lesson" : "Open the board"}</button>
                {subjects.length > 0 && <label className={`${pill} relative gap-2 !h-10 !px-3.5 !text-[15px] focus-within:outline-2 focus-within:outline-peacock`}><Icon icon={Folder01Icon} size={18} />{subjects.find((s) => s.id === l.subject)?.name ?? "Put into a subject"}
                  <select aria-label="Subject" value={l.subject ?? ""} onChange={(e) => { const id = e.target.value; void store.change(l.id, (x) => { if (id) x.subject = id; else delete x.subject; }).then(reload); }} className="absolute inset-0 cursor-pointer opacity-0"><option value="">No subject</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
                <span className="ml-auto"><IconButton icon={Delete02Icon} label={`Delete ${l.title}`} onClick={() => setAsking(true)} /></span>
              </>}
            </div>}
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}

/** Everything that belongs to a session, each thing as a small picture of itself. */
export function Inside({ lesson: l, onOpen }: { lesson: Lesson; onOpen: Open }) {
  const films = useFilms();
  const { kit } = l;
  const drawings = panelsOf(l).filter((p) => p.drawn);
  const cap = (name: Tab, state: string) => <span className="mt-2 flex items-center gap-2 text-[15px]"><span className="font-medium">{name}</span><span className="text-ink-2">{state || "Not made yet"}</span></span>;
  const missing = (name: Tab, what: string) => <span className="grid h-full place-content-center justify-items-center gap-2 px-4 text-center text-[15px] text-ink-2"><Icon icon={TAB_ICONS[name]} size={26} />{what}</span>;
  return (
    <div className="pt-1 pb-5">
      <ul className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(9.6rem,100%),1fr))]">
        <li><button type="button" onClick={() => onOpen(l.id, "Notes")} className={tile}>{kit.notes ? <span lang={kit.read ?? kit.language} className="block px-4 pt-3.5"><span className="line-clamp-2 text-[15px] leading-[1.35] font-semibold">{l.title}</span><span className="mt-1.5 block text-[13px] leading-[1.5] text-ink-2"><Rich>{kit.notes.summary}</Rich></span><span aria-hidden className="absolute inset-x-0 bottom-0 h-14 bg-linear-to-t from-raised to-transparent" /></span> : missing("Notes", "Write the notes")}</button>{cap("Notes", kit.notes ? "Ready" : "")}</li>
        <li><button type="button" onClick={() => onOpen(l.id, "Cards")} className={`${tile} !bg-line/40`}>{kit.cards?.length ? <span lang={kit.read ?? kit.language} className="absolute top-4 left-1/2 block !w-32 -translate-x-1/2"><span aria-hidden className="absolute inset-0 origin-bottom-left rotate-6 [container-type:inline-size]">{kit.cards[1] && <CardFace lesson={l} card={kit.cards[1]} />}</span><span className="relative block aspect-[4/5] [container-type:inline-size]"><CardFace lesson={l} card={due(kit.cards)[0] ?? kit.cards[0]!} /></span></span> : missing("Cards", "Write the cards")}</button>{cap("Cards", stateOf(l, "Cards"))}</li>
        <li><button type="button" onClick={() => onOpen(l.id, "Quiz")} className={tile}>{kit.quiz?.length ? <span lang={kit.language} className="flex h-full flex-col justify-between px-4 py-3.5"><span className="line-clamp-4 text-[16px] leading-[1.35] font-semibold">{kit.quiz[0]!.question}</span><span className="grid gap-1.5" aria-hidden>{[0, 1, 2].map((i) => <span key={i} className="flex items-center gap-2"><span className="size-3.5 shrink-0 rounded-[4px] bg-line" /><span className="h-2 rounded-full bg-line" style={{ width: `${[72, 54, 64][i]}%` }} /></span>)}</span></span> : missing("Quiz", "Write a quiz")}</button>{cap("Quiz", stateOf(l, "Quiz"))}</li>
        <li><button type="button" onClick={() => onOpen(l.id, "Podcast")} className={tile}>{kit.podcast ? <Sleeve lesson={l} /> : missing("Podcast", "Make a podcast")}</button>{cap("Podcast", stateOf(l, "Podcast"))}</li>
        <li><button type="button" onClick={() => onOpen(l.id, "Recording")} className={`${tile} dots`}>{films.of(l.id) ? <><span className="block h-full p-4"><Cover lesson={l} part /></span><span aria-hidden className="absolute inset-0 grid place-items-center"><span className="grid size-12 place-items-center rounded-full bg-ink text-ground"><Icon icon={PlayIcon} size={22} /></span></span></> : missing("Recording", films.now?.id === l.id ? "Being recorded" : "Record the class")}</button>{cap("Recording", stateOf(l, "Recording"))}</li>
      </ul>
      {drawings.length > 0 && (
        <div className="mt-5">
          <h4 className="text-[15px] text-ink-2">On the board</h4>
          <ul className="mt-2 flex gap-3 overflow-x-auto pb-2 [scrollbar-width:thin]">{drawings.map((p) => <li key={p.panel} className="w-40 shrink-0"><button type="button" onClick={() => onOpen(l.id, undefined, p.panel)} aria-label={`${p.title}, on the board`} className="dots block h-26 w-full rounded-xl border-[1.5px] border-line bg-raised p-2 transition-colors duration-150 hover:border-ink-2"><Cover lesson={l} panel={p.panel} part /></button><p lang={l.language} className="mt-1.5 truncate text-[14px] leading-[1.5] text-ink-2">{p.title}</p></li>)}</ul>
        </div>
      )}
    </div>
  );
}

function Books({ books, onBook, reload, onFile, onFiles }: { books: Material[]; onBook: (m: Material) => void; reload: () => void; onFile: () => void; onFiles: (files: FileList) => void }) {
  return (
    <>
      <h2 className="text-[26px] leading-[1.25] font-semibold">Documents</h2>
      <p className="mt-1 mb-5 max-w-[36em] text-[16px] text-ink-2">Chapters, papers and photos you gave me. Put them into a subject, and every session there can use them.</p>
      <DropZone large={!books.length} onChoose={onFile} onFiles={onFiles} />
      <ul className="mt-4">
        {books.map((b) => (
          <li key={b.id} className="flex min-h-18 items-center gap-4 border-b-[1.5px] border-line py-2.5 last:border-0">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-peacock/12 text-peacock"><Icon icon={kindOf(b.name)} size={24} /></span>
            <span className="min-w-0 flex-1"><span className="block truncate text-[17px] leading-[1.4] font-semibold">{b.name}</span><span className="text-[15px] text-ink-2">{holdsOf(b)}, since {day.format(b.added)}</span></span>
            <button type="button" className={`${pill} !h-10 !text-[15px]`} onClick={() => onBook(b)}>Learn from it</button>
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
        <p className="mt-4 text-[18px] leading-[1.6] text-ink-2">Every session you begin is kept here, on this device: the board, the voice, your notes, cards, quizzes and podcasts. It grows one straw at a time.</p>
        <button type="button" disabled={busy} className={`${pill} mt-6`} onClick={() => { setBusy(true); void addExamples().then(onDone, onDone); }}>{busy ? "Putting them there" : "Put three example lessons there"}</button>
      </div>
    </section>
  );
}
