import { ArrowDown01Icon, Cancel01Icon, ChartHistogramIcon, ComputerIcon, Database01Icon, FolderDownloadIcon, Key01Icon, KeyboardIcon, Moon02Icon, Note01Icon, PauseIcon, Search01Icon, Sun03Icon, TeacherIcon, Tick02Icon, VolumeHighIcon } from "@hugeicons/core-free-icons";
import { LANGUAGES, PERSONAS, type PersonaId, type Depth, type Language, type Spending } from "@eklavya/engine";
import { useEffect, useReducer, useRef, useState, type ReactNode } from "react";
import type { Classroom } from "../live/classroom";
import { PACES, desktop, settings, type Ground } from "../live/settings";
import { endSample, playSample } from "../live/sample";
import { forgetJournal } from "../live/journal";
import { store, type Learner } from "../live/store";
import { folder } from "../live/folder";
import { films } from "../film/films";
import { LOW, usage } from "../live/usage";
import { BoardChoice } from "./BoardStyle";
import { Icon, IconButton, pill } from "./Icon";

const PARTS = [["Teacher", TeacherIcon], ["Board and notes", Note01Icon], ["Usage", ChartHistogramIcon], ["Sarvam key", Key01Icon], ["Look", Sun03Icon], ["Files", FolderDownloadIcon], ["Search", Search01Icon], ["Keyboard", KeyboardIcon], ["Your data", Database01Icon]] as const;
export type SettingsPart = (typeof PARTS)[number][0];

const field = "h-12 min-w-0 flex-1 rounded-full border-[1.5px] border-line bg-transparent px-5 text-[17px] outline-none placeholder:text-ink-2 focus:border-ink-2";
const quiet = "border-b-[1.5px] border-line text-ink-2 transition-colors duration-150 hover:text-ink";

/** Opens over the page. The browser keeps the focus inside and gives it back afterwards. */
export function Settings({ room, start, onClose, onChanged }: { room: Classroom; start: SettingsPart; onClose: () => void; onChanged: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const [part, setPart] = useState<SettingsPart>(start);
  useEffect(() => { box.current!.showModal(); }, []);
  const close = () => {
    const el = box.current!;
    el.close();
    // The closing movement of the style sheet takes this long.
    setTimeout(onClose, 180);
  };
  return (
    <dialog ref={box} aria-label="Settings" onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => { if (e.target === box.current) close(); }}
      className="popup m-auto h-[min(620px,100dvh-3rem)] w-[min(880px,100vw-3rem)] overflow-hidden rounded-3xl border-[1.5px] border-line bg-raised p-0 text-ink shadow-[0_30px_90px_rgb(0_0_0/0.22)] max-sm:h-dvh max-sm:max-h-none max-sm:w-screen max-sm:max-w-none max-sm:rounded-none max-sm:border-0">
      <div className="grid h-full grid-cols-[230px_1fr] max-md:grid-cols-1 max-md:grid-rows-[auto_1fr]">
        <div className="border-line p-4 max-md:border-b-[1.5px] max-md:px-3 max-md:pb-0 md:border-r-[1.5px]">
          <h2 className="px-3 pt-2 pb-4 text-[24px] leading-[1.2] font-semibold max-md:pb-2">Settings</h2>
          <div role="tablist" aria-label="Settings" className="flex gap-0.5 overflow-x-auto [scrollbar-width:none] md:flex-col max-md:pb-2">
            {PARTS.map(([name, icon]) => (
              <button key={name} type="button" role="tab" aria-selected={part === name} onClick={() => setPart(name)}
                className={`flex h-11 shrink-0 items-center gap-3 rounded-xl px-3 text-left text-[17px] transition-colors duration-150 ${part === name ? "bg-line/70 font-medium" : "text-ink-2 hover:text-ink"}`}><span className="max-md:hidden"><Icon icon={icon} size={20} /></span>{name}</button>
            ))}
          </div>
        </div>
        <div className="absolute top-3 right-3 z-10"><IconButton icon={Cancel01Icon} label="Close" onClick={close} /></div>
        <div role="tabpanel" aria-label={part} className="min-h-0 overflow-y-auto px-9 pt-7 pb-9 text-[17px] leading-[1.6] max-sm:px-6">
          <h3 className="pr-12 text-[24px] leading-[1.2] font-semibold">{part}</h3>
          {part === "Sarvam key" ? <Key room={room} /> : part === "Usage" ? <Usage /> : part === "Teacher" ? <Teacher room={room} /> : part === "Board and notes" ? <Board room={room} /> : part === "Look" ? <Look /> : part === "Files" ? <Files /> : part === "Search" ? <Search /> : part === "Keyboard" ? <Keyboard /> : <Data room={room} onChanged={onChanged} />}
        </div>
      </div>
    </dialog>
  );
}

const Row = ({ name, note, children }: { name: string; note?: string; children: ReactNode }) => (
  <div className="grid gap-x-6 gap-y-3 border-b-[1.5px] border-line py-6 last:border-0 sm:grid-cols-[1fr_auto] sm:items-center"><div><p className="font-medium">{name}</p>{note && <p className="text-[16px] leading-[1.5] text-ink-2">{note}</p>}</div>{children}</div>
);

/** One of a few. */
function Choice<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [string, T, ReactNode?])[]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex w-fit rounded-full border-[1.5px] border-line p-0.5">
      {options.map(([name, v, icon]) => (
        <button key={name} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)} className={`flex h-10 items-center gap-2 rounded-full px-4 text-[16px] transition-colors duration-150 ${value === v ? "bg-ink font-medium text-ground" : "text-ink-2 hover:text-ink"}`}>{icon}{name}</button>
      ))}
    </div>
  );
}

function Key({ room }: { room: Classroom }) {
  const [own, setOwn] = useState(settings.hasOwnKey);
  const [failed, setFailed] = useState(false);
  const [saved, setSaved] = useState<"asking" | "good" | "wrong" | "empty" | "unsure" | null>(null);
  const save = async (form: HTMLFormElement) => {
    const key = String(new FormData(form).get("key") ?? "");
    if (!key.trim()) return;
    setSaved("asking");
    await settings.setKey(key);
    form.reset();
    setOwn(settings.hasOwnKey);
    setFailed(!settings.hasOwnKey);
    room.bulbul.close();
    room.set({ notice: null });
    if (!settings.hasOwnKey) return setSaved(null);
    // A mistake shows here, and not in the middle of the first question.
    const trouble = await settings.check();
    setSaved(!trouble ? "good" : trouble === "key" ? "wrong" : trouble === "credit" ? "empty" : "unsure");
  };
  return (
    <>
      <p className="mt-3 max-w-[36em] text-ink-2">
        {own ? `Your own key is in use. ${desktop ? "Windows keeps it encrypted on this computer." : "It is kept in this browser. Lessons go straight from here to Sarvam. Only files take the way through our server, because Sarvam accepts them in no other way from a website; nothing of them is kept there."}`
          : `Eklavya needs a key from Sarvam to teach. Sarvam gives you a key with some free credit.`}
      </p>
      <form className="mt-5 flex gap-2" onSubmit={(e) => { e.preventDefault(); void save(e.currentTarget); }}>
        <input name="key" type="password" autoComplete="off" spellCheck={false} aria-label="Sarvam key" placeholder={own ? "Replace the key" : "Paste your key"} onChange={() => setSaved(null)} className={field} />
        <button type="submit" className={`${pill} !h-12`}>Save</button>
      </form>
      {failed && <p role="alert" className="mt-3 text-sindoor">Windows could not store the key.</p>}
      {saved === "asking" && <p role="status" className="mt-3 text-ink-2">Trying the key</p>}
      {saved === "good" && <p role="status" className="mt-3 flex items-center gap-2"><Icon icon={Tick02Icon} size={20} />The key works. Ask your first question.</p>}
      {saved === "wrong" && <p role="alert" className="mt-3 text-sindoor">Sarvam does not accept this key. Copy it once more, from its beginning to its end.</p>}
      {saved === "empty" && <p role="alert" className="mt-3 text-sindoor">The key is right, but there is no credit left on it.</p>}
      {saved === "unsure" && <p role="status" className="mt-3 text-ink-2">Saved. Sarvam did not answer just now, so the key was not tried.</p>}
      <p className="mt-5 flex gap-6">
        {own ? <button type="button" className={quiet} onClick={() => void settings.setKey("").then(() => { setOwn(false); setSaved(null); room.bulbul.close(); })}>Remove the key</button>
          : <a href="https://indus.sarvam.ai" target="_blank" rel="noreferrer" className="border-b-[1.5px] border-line font-medium hover:border-peacock">Get a key</a>}
      </p>
    </>
  );
}

const SPENT: Record<Spending, string> = { think: "Teaching, planning, notes", voice: "The voice", hear: "Listening to you", read: "Reading files", draw: "Drawings and pictures", other: "Translation and languages" };
const many = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const lasts = (min: number) => (min < 90 ? many(Math.max(1, Math.round(min)), "minute") : many(Math.round(min / 60), "hour"));
const rupees = (n: number) => `₹${n < 10 ? n.toFixed(2) : Math.round(n)}`;

/** What Sarvam costs, counted on this device. */
function Usage() {
  const [, again] = useReducer((n: number) => n + 1, 0);
  const [editing, setEditing] = useState(false);
  const [wrong, setWrong] = useState(false);
  useEffect(() => usage.subscribe(again), []);
  const { left, credit } = usage;
  const days = usage.days(14);
  const most = Math.max(...days.map((d) => d.rupees), 0.01);
  const kinds = usage.kinds(14);
  const all = kinds.reduce((a, [, v]) => a + v, 0);
  const daily = all / 14;
  const save = (form: HTMLFormElement) => {
    const text = String(new FormData(form).get("credit") ?? "").replace(/[₹,\s]/g, "");
    const n = Number(text);
    if (!text || !Number.isFinite(n) || n < 0) return setWrong(true);
    usage.setCredit(n);
    setWrong(false);
    setEditing(false);
  };
  return (
    <>
      {credit && left !== null && !editing ? (
        <section className="mt-6 flex flex-wrap items-center gap-x-9 gap-y-5">
          <div role="img" aria-label={`${usage.share} percent left`} className="relative grid size-40 shrink-0 place-items-center">
            <svg aria-hidden viewBox="0 0 100 100" className={`absolute inset-0 -rotate-90 ${left < LOW ? "text-sindoor" : "text-peacock"}`} fill="none" strokeWidth="9" strokeLinecap="round"><circle cx="50" cy="50" r="44" stroke="var(--line)" />{usage.share! > 0 && <circle cx="50" cy="50" r="44" pathLength="100" strokeDasharray={`${usage.share} 100`} stroke="currentColor" />}</svg>
            <p className="text-center"><span className="block text-[38px] leading-none font-semibold tabular-nums">{usage.share}%</span><span className="mt-1 block text-[15px] leading-none text-ink-2">left</span></p>
          </div>
          <div className="min-w-56 flex-1">
            <p className="text-[21px] leading-[1.35] font-semibold">{rupees(left)} of {rupees(credit.rupees)}</p>
            <p className="mt-1 text-ink-2">{left < LOW ? "This is enough for a few minutes. Add credit at Sarvam before a long lesson." : `Enough for about ${lasts(left / 1.8)} of lessons.`}{left >= LOW && daily > 0 && ` At the pace of the last two weeks it lasts ${left / daily > 60 ? "more than two months" : many(Math.max(1, Math.round(left / daily)), "day")}.`}</p>
            <button type="button" className={`${pill} mt-4 !h-10 !text-[15px]`} onClick={() => setEditing(true)}>I added credit</button>
          </div>
        </section>
      ) : (
        <form className="mt-3" onSubmit={(e) => { e.preventDefault(); save(e.currentTarget); }}>
          <p className="max-w-[36em] text-ink-2">Sarvam does not tell apps how much credit a key has. Look it up on <a href="https://indus.sarvam.ai" target="_blank" rel="noreferrer" className="border-b-[1.5px] border-line font-medium text-ink hover:border-peacock">your Sarvam page</a> and write it here once. From then on Eklavya subtracts what it uses, and tells you when less than ₹{LOW} is left.</p>
          <div className="mt-4 flex max-w-md gap-2"><input name="credit" inputMode="decimal" autoComplete="off" aria-label="Credit in rupees" placeholder="₹ 100" onChange={() => setWrong(false)} className={field} /><button type="submit" className={`${pill} !h-12`}>Save</button></div>
          {wrong && <p role="alert" className="mt-3 text-sindoor">Write a number, like 100.</p>}
        </form>
      )}
      <dl className="mt-8 grid grid-cols-3 gap-3">{([["Today", usage.today], ["Last 7 days", days.slice(-7).reduce((a, d) => a + d.rupees, 0)], ["Since the beginning", usage.total]] as const).map(([k, v]) => <div key={k} className="rounded-2xl bg-line/45 px-4 py-3.5"><dt className="text-[15px] leading-[1.35] text-ink-2">{k}</dt><dd className="mt-1 text-[24px] leading-[1.2] font-semibold tabular-nums">{rupees(v)}</dd></div>)}</dl>
      <h4 className="mt-8 text-[19px] font-semibold">The last two weeks</h4>
      <ol aria-label="Rupees for each day" className="mt-5 flex h-28 items-end gap-1.5">
        {days.map((d) => <li key={d.name} title={`${new Date(`${d.name}T12:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" })}: ${rupees(d.rupees)}`} aria-label={`${d.name}: ${rupees(d.rupees)}`} className={`flex-1 rounded-t-md ${d.rupees ? "bg-peacock" : "bg-line"}`} style={{ height: d.rupees ? `${Math.max(5, (d.rupees / most) * 100)}%` : "3px" }} />)}
      </ol>
      <p className="mt-2 flex justify-between text-[15px] text-ink-2"><span>{new Date(`${days[0]!.name}T12:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span><span>Today</span></p>
{kinds.length > 0 && <><h4 className="mt-8 text-[19px] font-semibold">What it went to</h4><dl className="mt-3 grid gap-4">{kinds.map(([k, v]) => <div key={k}><div className="flex justify-between gap-6"><dt>{SPENT[k]}</dt><dd className="tabular-nums"><span className="text-ink-2">{Math.round((v / all) * 100)}%</span><span className="ml-4 inline-block min-w-14 text-right">{rupees(v)}</span></dd></div><div aria-hidden className="mt-1.5 h-2 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-peacock" style={{ width: `${(v / all) * 100}%` }} /></div></div>)}</dl></>}
      <p className="mt-5 max-w-[36em] text-[16px] text-ink-2">Counted from Sarvam's price list, without tax. What other programs use with the same key is not in it, so your Sarvam page has the last word.</p>
    </>
  );
}

/** Who teaches, and how they talk. */
function Teacher({ room }: { room: Classroom }) {
  const [who, setWho] = useState<PersonaId>(settings.persona);
  const [pace, setPace] = useState<number>(settings.pace);
  const [depth, setDepth] = useState<Depth>(settings.depth);
  const [heard, setHeard] = useState<PersonaId | null>(null);
  const [silent, setSilent] = useState(false);
  useEffect(() => endSample, []);
  const hear = (id: PersonaId) => {
    if (heard === id) { endSample(); return setHeard(null); }
    room.hush();
    setHeard(id);
    setSilent(false);
    void playSample(id).catch(() => setSilent(true)).finally(() => setHeard((h) => (h === id ? null : h)));
  };
  return (
    <div className="mt-1">
      <p className="mt-2 text-[16px] text-ink-2">Every one of them knows the same. They only tell it in their own way.</p>
      <div role="radiogroup" aria-label="Who teaches" className="mt-4 grid gap-2">
        {PERSONAS.map((p) => (
          <div key={p.id} className={`relative rounded-2xl border-[1.5px] transition-colors duration-150 ${who === p.id ? "border-ink outline-1 outline-ink" : "border-line hover:border-ink-2"}`}>
            <button type="button" role="radio" aria-checked={who === p.id} onClick={() => { room.setPersona(p.id); setWho(p.id); }} className="block w-full rounded-2xl py-3.5 pr-18 pl-5 text-left">
              <span className="text-[18px] leading-[1.35] font-semibold">{p.name}</span><span className="ml-2.5 text-[16px] text-ink-2">{p.line}</span>
              <span className="mt-0.5 block text-[16px] leading-[1.5]">“{p.sample}”</span>
            </button>
            <span className="absolute top-1/2 right-3 -translate-y-1/2"><IconButton icon={heard === p.id ? PauseIcon : VolumeHighIcon} label={heard === p.id ? "Stop" : `Hear ${p.name}`} pressed={heard === p.id} onClick={() => hear(p.id)} /></span>
          </div>
        ))}
      </div>
      {silent && <p role="alert" className="mt-3 text-sindoor">The voice could not be reached. Check your key and your internet.</p>}
      <label className="mt-2 block border-b-[1.5px] border-line py-6"><span className="font-medium">About you</span><span className="block text-[16px] leading-[1.5] text-ink-2">Your class, your exam, what you like. The next lesson is made for that.</span>
        <input defaultValue={settings.about} maxLength={240} placeholder="Class 10, CBSE. I like cricket." onChange={(e) => settings.setAbout(e.target.value)} className={`${field} mt-3 w-full`} /></label>
      <Row name="Language" note="By itself the teacher answers in the language you ask in.">
        <span className="relative flex w-fit items-center"><select aria-label="Language" value={room.state.language ?? ""} onChange={(e) => room.setLanguage((e.target.value || null) as Language | null)} className={`${pill} appearance-none bg-raised !pr-11`}>
          <option value="">As you ask</option>
          {(Object.keys(LANGUAGES) as Language[]).map((l) => <option key={l} value={l}>{LANGUAGES[l].name === LANGUAGES[l].english ? LANGUAGES[l].name : `${LANGUAGES[l].name}, ${LANGUAGES[l].english}`}</option>)}
        </select><span className="pointer-events-none absolute right-3"><Icon icon={ArrowDown01Icon} size={18} /></span></span>
      </Row>
      <Row name="Speed of the voice" note="From the next sentence on."><Choice label="Speed" value={pace} options={PACES} onChange={(p) => { room.setPace(p); setPace(p); }} /></Row>
      <Row name="Detail" note="How far lessons and notes go. From the next lesson on."><Choice label="Detail" value={depth} options={[["Short", "short"], ["Normal", "normal"], ["Thorough", "deep"]]} onChange={(d) => { settings.setDepth(d); setDepth(d); }} /></Row>
    </div>
  );
}

/** What stands on the board, and later in the notes. */
function Board({ room }: { room: Classroom }) {
  const [pictures, setPictures] = useState(settings.pictures);
  const [board, setBoard] = useState(settings.board);
  return (
    <>
      <p className="mt-2 mb-6 max-w-[36em] text-[16px] text-ink-2">How the teacher fills the board, and how your notes are written. You can also just say it during a lesson, like “more diagrams, please”.</p>
      <BoardChoice value={board} onChange={(b) => { room.setBoard(b); setBoard(b); }} />
      <div className="mt-3 border-t-[1.5px] border-line"><Row name="Pictures from the web" note="Photographs and maps from Wikipedia and Wikimedia Commons. Without them, a figure is built."><Choice label="Pictures from the web" value={pictures ? "yes" : "no"} options={[["Show", "yes"], ["Only figures", "no"]]} onChange={(v) => { settings.setPictures(v === "yes"); setPictures(v === "yes"); }} /></Row></div>
    </>
  );
}

function Look() {
  const [ground, setGround] = useState<Ground>(settings.ground);
  const all = [["Day", "paper", Sun03Icon, "#fcfdfd", "#14201d", "#0b6e86"], ["Night", "slate", Moon02Icon, "#111917", "#eef3f0", "#5cc6db"], ["Like this computer", "auto", ComputerIcon, "linear-gradient(115deg,#fcfdfd 50%,#111917 50%)", "#5b6965", "#0b6e86"]] as const;
  return (
    <div role="radiogroup" aria-label="Look" className="mt-6 grid gap-5 sm:grid-cols-3">
      {all.map(([name, v, icon, back, ink, blue]) => (
        <button key={v} type="button" role="radio" aria-checked={ground === v} onClick={() => { settings.setGround(v); setGround(v); }} className="group text-left">
          <span aria-hidden className={`block h-32 rounded-2xl border-[1.5px] p-5 ${ground === v ? "border-ink outline-2 outline-ink" : "border-line group-hover:border-ink-2"}`} style={{ background: back }}>
            <svg viewBox="0 0 120 74" className="size-full" fill="none" strokeLinecap="round" strokeWidth="2.4"><path d="M4 10c22-3 40 2 62-1M4 26c14 2 26-2 40 0M4 40c10-1 20 1 32 0" stroke={ink} /><path d="M78 40a18 15 0 1 0 36 0 18 15 0 1 0-36 0M52 52c8 6 16 4 24-4" stroke={blue} /></svg>
          </span>
          <span className="mt-3 flex items-center gap-2"><Icon icon={icon} size={20} />{name}</span>
        </button>
      ))}
    </div>
  );
}

/** Where everything goes that is saved, and what is kept of a class. */
function Files() {
  const [where, setWhere] = useState<string | null>(null);
  const [own, setOwn] = useState(settings.films);
  const [failed, setFailed] = useState(false);
  const look = () => void folder.where().then(setWhere, () => setWhere(""));
  useEffect(look, []);
  return (
    <>
      <p className="mt-2 max-w-[36em] text-[16px] text-ink-2">Podcasts, recordings, notes, cards, quizzes and boards are all saved in one place. Every session has a folder of its own there.</p>
      <section className="mt-6 rounded-2xl border-[1.5px] border-line p-5">
        <p className="text-[15px] text-ink-2">Folder for downloads</p>
        <p className="mt-0.5 font-medium [overflow-wrap:anywhere]">{where || (where === null ? "…" : "The downloads of your browser")}</p>
        {failed && <p role="alert" className="mt-2 text-sindoor">This folder cannot be used. Choose another one.</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          {folder.canChoose ? <button type="button" className={`${pill} !h-10 !text-[15px]`} onClick={() => { setFailed(false); void folder.choose().then(look, () => setFailed(true)); }}>Choose a folder</button> : <p className="text-[16px] text-ink-2">This browser lets no page choose a folder. The Windows app, Chrome and Edge can.</p>}
          {folder.open && <button type="button" className={`${pill} !h-10 !text-[15px]`} onClick={folder.open}>Open it</button>}
          {folder.canChoose && where && <button type="button" className={`${quiet} ml-3`} onClick={() => void folder.reset().then(look)}>Back to the usual one</button>}
        </div>
      </section>
      <h4 className="mt-8 font-medium">What the files are called</h4>
      <p className="mt-1 max-w-[36em] text-[16px] text-ink-2">Each name says which session it belongs to, what it is, and when the session was. The same stands inside the file, with the subject and what it is about.</p>
      <p className="mt-3 rounded-xl bg-line/45 px-4 py-2.5 text-[15px] [overflow-wrap:anywhere]">Why the sky is blue - Podcast (Hindi) - 2026-12-27.m4a</p>
      <div className="mt-6 border-t-[1.5px] border-line"><Row name="Record every class" note="After a class, a video of it is made on this computer: the board, the voice and subtitles. It costs nothing, and about 7 MB for a minute."><Choice label="Record every class" value={own ? "yes" : "no"} options={[["Yes", "yes"], ["No", "no"]]} onChange={(v) => { settings.setFilms(v === "yes"); setOwn(v === "yes"); }} /></Row></div>
    </>
  );
}

function Search() {
  const [saved, setSaved] = useState(!!settings.exaKey);
  return (
    <>
      <p className="mt-3 max-w-[36em] text-ink-2">The teacher looks things up on the web when a lesson needs recent facts. This works without a key, through Exa and Wikipedia. With an Exa key of your own you are not slowed down when many people search.</p>
      <form className="mt-5 flex gap-2" onSubmit={(e) => { e.preventDefault(); settings.setExaKey(String(new FormData(e.currentTarget).get("exa") ?? "")); e.currentTarget.reset(); setSaved(!!settings.exaKey); }}>
        <input name="exa" type="password" autoComplete="off" spellCheck={false} aria-label="Exa key" placeholder={saved ? "A key is saved. Empty removes it" : "Exa key, if you have one"} className={field} />
        <button type="submit" className={`${pill} !h-12`}>Save</button>
      </form>
    </>
  );
}

const KEYS = [["Any letter", "Start typing"], ["Ctrl + M", "Microphone on and off, also while you type"], ["Space", "The same. Held: talk while you hold it"], ...(desktop ? [["Ctrl + Shift + E", "Talk from anywhere in Windows"]] : []), ["Escape", "The teacher stops"], ["Ctrl + V", "Put a picture on the board"], ["Delete", "Take the chosen picture off the board"], ["Ctrl + Z", "Take back a pen line"], ["1 to 4", "Answer a card while you practise"], ["Ctrl + .", "Show delays and cost"]];
const Keyboard = () => <dl className="mt-3">{KEYS.map(([k, v]) => <div key={k} className="grid grid-cols-[9rem_1fr] items-center border-b-[1.5px] border-line py-3 last:border-0"><dt><kbd className="rounded-lg border-[1.5px] border-line px-2.5 py-1 font-sans text-[15px] font-medium">{k}</kbd></dt><dd>{v}</dd></div>)}</dl>;

function Data({ room, onChanged }: { room: Classroom; onChanged: () => void }) {
  const [learner, setLearner] = useState<Learner>({ hard: [] });
  const [used, setUsed] = useState("");
  const [asking, setAsking] = useState(false);
  const [moved, setMoved] = useState("");
  const taken = useRef<HTMLInputElement>(null);
  const take = async () => {
    setMoved("Packing everything");
    try {
      await folder.save(`Eklavya - all sessions - ${new Date().toISOString().slice(0, 10)}.eklavya`, await store.backup());
      setMoved("");
    } catch { setMoved("That did not work. The lessons may be too many for one file."); }
  };
  const bring = async (file: File | undefined) => {
    if (!file) return;
    setMoved("Unpacking");
    try {
      const n = await store.restore(file);
      setMoved(n ? `${n} ${n === 1 ? "lesson is" : "lessons are"} here now.` : "Everything in this file was here already.");
      void store.learner().then(setLearner);
      count();
      onChanged();
    } catch { setMoved("This is not a file that Eklavya made."); }
  };
  const count = () => void navigator.storage?.estimate?.().then(({ usage = 0 }) => setUsed(usage > 1e6 ? `${Math.round(usage / 1e6)} MB` : "less than 1 MB"));
  useEffect(() => { void store.learner().then(setLearner, () => {}); count(); }, []);
  const forget = (l: Learner) => { setLearner(l); void store.saveLearner(l).then(onChanged); };
  return (
    <>
      <p className="mt-3 max-w-[36em] text-ink-2">Lessons, files and notes stay on this device{used && ` and take ${used}`}. What you say, type and upload goes to Sarvam to be answered. Search words go to the search service, and words for pictures to Wikipedia. Nobody counts or watches what you learn.{desktop && " A log of what the app did is kept on this computer too, for finding faults. It is never sent. A few times a day the app asks GitHub whether there is a newer version."}</p>
      <h4 className="mt-8 text-[19px] font-semibold">What the teacher remembers</h4>
      {learner.hard.length ? (
        <>
          <p className="text-ink-2">These questions were hard, so they are explained with more care. Remove what is no longer true.</p>
          <ul className="mt-2">{learner.hard.map((h) => <li key={h.at} className="flex items-center gap-1 border-b-[1.5px] border-line text-[16px]"><span className="flex-1 py-2.5 leading-[1.45]">{h.what}</span><IconButton icon={Cancel01Icon} label="Forget this" onClick={() => forget({ hard: learner.hard.filter((x) => x !== h) })} /></li>)}</ul>
        </>
      ) : <p className="text-ink-2">Nothing yet.</p>}
      <h4 className="mt-8 text-[19px] font-semibold">Take it with you</h4>
      <p className="max-w-[36em] text-ink-2">One file with all lessons, voices, books and cards, for another computer or the Windows app. Your keys are not in it.</p>
      <p className="mt-3 flex flex-wrap gap-2"><button type="button" className={pill} onClick={() => void take()}>Save to a file</button><button type="button" className={pill} onClick={() => taken.current?.click()}>Bring a file</button></p>
      <input ref={taken} type="file" accept=".eklavya" hidden aria-hidden onChange={(e) => { void bring(e.target.files?.[0]); e.target.value = ""; }} />
      {moved && <p role="status" className="mt-3">{moved}</p>}
      <h4 className="mt-8 text-[19px] font-semibold">Start from nothing</h4>
      {asking ? (
        <div className="mt-1 flex flex-wrap items-center gap-x-6"><p className="w-full">All sessions, subjects, documents, cards and voices are deleted from this device. This cannot be undone.</p>
          <button type="button" autoFocus className="h-11 font-medium" onClick={() => setAsking(false)}>Keep them</button>
          <button type="button" className="h-11 font-medium text-sindoor" onClick={() => { room.leave(); room.kit.stop(); films.end(); forgetJournal(); void store.removeAll().then(() => { setAsking(false); setLearner({ hard: [] }); count(); onChanged(); }); }}>Delete everything</button></div>
      ) : <button type="button" className={`${quiet} mt-1`} onClick={() => setAsking(true)}>Delete everything on this device</button>}
    </>
  );
}
