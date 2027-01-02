import { ArrowDown01Icon, ArrowTurnBackwardIcon, Book02Icon, CloudUploadIcon, Delete02Icon, FileUploadIcon, Folder01Icon, Home01Icon, ImageAdd02Icon, Mic01Icon, MicOff01Icon, Moon02Icon, PencilEdit02Icon, Settings01Icon, Sun03Icon, Target02Icon, TextIcon } from "@hugeicons/core-free-icons";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Component, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { fontsReady } from "./board/measure";
import { Classroom } from "./live/classroom";
import { Dictation } from "./live/dictation";
import { addExamples } from "./live/examples";
import { desktop, settings } from "./live/settings";
import { LOW, usage } from "./live/usage";
import type { PenStroke } from "./live/store";
import { Orb } from "./orb/Orb";
import "./styles.css";
import { AddPicture } from "./ui/AddPicture";
import { Bar, barButton } from "./ui/Bar";
import { UpdateMessage } from "./ui/Update";
import { Caption } from "./ui/Caption";
import { Icon, IconButton, pill } from "./ui/Icon";
import { Painting } from "./ui/Painting";
import { turn, useNight } from "./ui/ground";
import { KitDrawer, TABS, type Tab } from "./ui/KitDrawer";
import { LanguageMenu } from "./ui/LanguageMenu";
import { Notice } from "./ui/Notice";
import { Numbers } from "./ui/Numbers";
import { Practice, Reader } from "./ui/Reader";
import { Settings, type SettingsPart } from "./ui/Settings";
import { Surface } from "./ui/Surface";
import { TypeBar } from "./ui/TypeBar";
import { DropZone, FILES } from "./ui/Upload";
import { SavedNote } from "./ui/SavedNote";
import { films } from "./film/films";
import { Vault, useThings, type Shelf } from "./ui/Vault";

const travel = { type: "spring", stiffness: 260, damping: 30 } as const;
const PROMPTS = [["What shall we learn?", "en"], ["आज क्या सीखें?", "hi"], ["இன்று என்ன கற்கலாம்?", "ta"], ["আজ কী শিখব?", "bn"], ["ఈరోజు ఏం నేర్చుకుందాం?", "te"], ["आज काय शिकायचं?", "mr"]] as const;
const PENS: [PenStroke["pen"], string][] = [["ink", "Black"], ["peacock", "Blue"], ["sindoor", "Red"]];
const isField = (e: Event) => !!(e.target as HTMLElement).closest?.("input, textarea, select, [popover], dialog");

/** Where one is, as it stands behind the # of the address: the library, a subject, the cards, a lesson, or a part of its kit. */
type Place = { shelf: Shelf; practice: boolean; lesson: string | null; part: Tab | null };
const readPlace = (hash: string): Place => {
  const [a = "", b = "", c = ""] = hash.replace(/^#/, "").split("/");
  const named = <T extends string>(all: readonly T[], s: string) => all.find((t) => t.toLowerCase() === s) ?? null;
  return { shelf: a === "documents" || a === "recordings" ? a : a === "subject" && b ? decodeURIComponent(b) : "all", practice: a === "practise", lesson: a === "lesson" && b ? decodeURIComponent(b) : null, part: a === "lesson" ? named(TABS, c) : null };
};
const go = (to: string) => { location.hash = to; };
const shelfAt = (s: Shelf) => (s === "all" ? "library" : s === "documents" || s === "recordings" ? s : `subject/${encodeURIComponent(s)}`);
const lessonAt = (id: string, part?: Tab | null) => `lesson/${encodeURIComponent(id)}${part ? `/${part.toLowerCase()}` : ""}`;
const onHash = (f: () => void) => { addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); };

function App() {
  const room = useMemo(() => new Classroom(), []);
  if (import.meta.env.DEV) Object.assign(window, { room });
  const state = useSyncExternalStore(room.subscribe, room.snapshot);
  useEffect(() => void films.begin(room), [room]);
  // A class that is over is recorded.
  useEffect(() => { if (state.phase !== "start") return; const t = setTimeout(() => void films.catchUp(), 2500); return () => clearTimeout(t); }, [state.phase]);
  const dictation = useMemo(() => new Dictation(() => room.set({ notice: "microphone" })), [room]);
  const svg = useRef<SVGSVGElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const night = useNight();
  /** What is in the text field when it opens; null while it is closed. */
  const [typing, setTyping] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [tab, setTab] = useState<Tab>("Notes");
  const [popup, setPopup] = useState<SettingsPart | null>(desktop && !settings.hasOwnKey ? "Sarvam key" : null);
  const hash = useSyncExternalStore(onHash, () => location.hash);
  const place = useMemo(() => readPlace(hash), [hash]);
  /** A panel of the board to look at when the lesson is open. */
  const look = useRef<number | null>(null);
  const [things, reload] = useThings(`${state.id}${place.practice}${place.part}${state.material?.name}${state.subject?.books}`);
  const [pen, setPen] = useState<PenStroke["pen"] | null>(null);
  const [numbers, setNumbers] = useState(false);
  const [dropping, setDropping] = useState(false);
  /** The field with which a picture is added is open. */
  const [adding, setAdding] = useState(false);
  /** The picture on the board that the student has chosen. */
  const [chosen, setChosen] = useState<string | null>(null);
  useEffect(() => {
    if (!state.aside) return;
    const t = setTimeout(() => room.forgetAside(), 7000);
    return () => clearTimeout(t);
  }, [state.aside]);
  const vault = useRef<HTMLDivElement>(null);
  /** The suggestions. The painting behind them leaves them free. */
  const asking = useRef<HTMLDivElement>(null);
  const [phone, setPhone] = useState(() => matchMedia("(max-width: 899px)").matches);
  const started = state.phase !== "start";
  const close = useCallback(() => setDrawer(false), []);
  // What is asked on the page of a subject belongs to that subject.
  const subject = place.shelf === "all" || place.shelf === "documents" || place.shelf === "recordings" ? null : place.shelf;
  useEffect(() => { if (!place.lesson && !started) void room.setSubject(subject); }, [room, subject, place.lesson, started]);
  // Who asks for cards while learning sees them being made.
  useEffect(() => { if (!state.made) return; setTab(({ notes: "Notes", cards: "Cards", quiz: "Quiz", podcast: "Podcast" } as const)[state.made]); setDrawer(true); room.set({ made: null }); }, [room, state.made]);
  // The one who is dictating does not talk to the teacher at the same time.
  useEffect(() => { if (state.microphone) dictation.cancel(); }, [dictation, state.microphone]);

  useEffect(() => {
    let stop = () => {};
    void fontsReady().then(() => {
      stop = room.attach(svg.current!);
      setReady(true);
    });
    const q = matchMedia("(max-width: 899px)");
    const change = () => setPhone(q.matches);
    q.addEventListener("change", change);
    return () => { stop(); q.removeEventListener("change", change); };
  }, [room]);

  useEffect(() => { if (!started) { setPen(null); setDrawer(false); setAdding(false); } setChosen(null); }, [started, state.id, state.replaying]);
  // From anywhere in Windows: the window comes forward and listens.
  useEffect(() => desktop?.onTalk(() => void room.toggleMicrophone()), [room]);
  // The address decides what is open, so that "back" and reloading work.
  useEffect(() => {
    if (!ready) return;
    if (!place.lesson) { room.dontOpen(); if (room.lesson) room.leave(); return; }
    if (place.lesson !== room.lesson?.id) {
      const id = place.lesson;
      // The site links to the examples, which may not be here yet.
      void room.openLesson(id).then(async (there) => there || (id.startsWith("example-") && (await addExamples(), room.openLesson(id)))).then((there) => { if (!there) return go(""); lookAt(); }, () => go(""));
    }
    else lookAt();
    function lookAt() {
      const at = look.current;
      look.current = null;
      if (at !== null) room.goTo(Math.max(0, room.state.sections.findLastIndex((s) => s.panel <= at)));
    }
  }, [room, ready, place.lesson]);
  // A new question begins a lesson, which then has an address too.
  useEffect(() => { if (state.id && readPlace(location.hash).lesson !== state.id) go(lessonAt(state.id)); }, [state.id]);
  useEffect(() => { if (place.part) setTab(place.part); }, [place.part]);
  // From its page to the board, when something happens there.
  useEffect(() => { if (place.lesson && place.part && (state.replaying || state.orb === "thinking")) { go(lessonAt(place.lesson)); if (!phone) setDrawer(true); } }, [state.replaying, state.orb, place, phone]);
  // On phones the drawer hides the board, so it goes away when something happens there.
  useEffect(() => { if (phone && (state.replaying || state.orb === "thinking")) setDrawer(false); }, [phone, state.replaying, state.orb]);

  useEffect(() => {
    let hold: ReturnType<typeof setTimeout> | undefined;
    let talking = false;
    let pressed = false;
    const down = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === ".") return setNumbers((n) => !n);
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "m") { e.preventDefault(); return void (e.repeat || room.toggleMicrophone()); }
      if (document.querySelector("dialog[open]")) return;
      if (document.querySelector("[data-sheet]")) return void (e.key === "Escape" && !document.querySelector(":popover-open") && go(""));
      if (e.key === "Escape" && !document.querySelector(":popover-open") && !(e.target as HTMLElement).closest?.("main form")) {
        if (room.conductor.busy) room.hush();
        else { setDrawer(false); setPen(null); setAdding(false); room.view?.choose(null); setChosen(null); }
        return;
      }
      const picked = room.view?.choice;
      if (picked && !isField(e)) {
        if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); room.removePicture(picked); return setChosen(null); }
        const step = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key];
        if (step) { e.preventDefault(); const m = room.view!.moveOf(picked); return room.movePicture(picked, { ...m, dx: m.dx + step[0] * 12, dy: m.dy + step[1] * 12 }, true); }
      }
      if (isField(e) || e.isComposing) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); return room.undoStroke(); }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === " ") {
        // On a button the space key presses the button.
        if (e.repeat ? pressed : (e.target as HTMLElement).closest("button, a")) return void (pressed && e.preventDefault());
        e.preventDefault();
        if (e.repeat) return;
        pressed = true;
        // Held, it listens while it is held. A short press turns listening on or off.
        if (!room.state.microphone) hold = setTimeout(() => { talking = true; void room.toggleMicrophone(); }, 240);
        return;
      }
      if (e.key.length !== 1) return;
      // Whoever starts typing wants the text field.
      e.preventDefault();
      setTyping((now) => now ?? e.key);
    };
    const up = (e: KeyboardEvent) => {
      if (e.key !== " " || !pressed) return;
      clearTimeout(hold);
      hold = undefined;
      pressed = false;
      if (talking) room.finishTalking();
      else if (e.isTrusted) void room.toggleMicrophone();
      talking = false;
    };
    addEventListener("keydown", down);
    addEventListener("keyup", up);
    addEventListener("blur", blur);
    const paste = (e: ClipboardEvent) => {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith("image/"));
      if (!file || document.querySelector("dialog[open], [data-sheet]")) return;
      e.preventDefault();
      void room.addFile(file);
    };
    addEventListener("paste", paste);
    function blur() { up(new KeyboardEvent("keyup", { key: " " })); }
    return () => { removeEventListener("keydown", down); removeEventListener("keyup", up); removeEventListener("blur", blur); removeEventListener("paste", paste); };
  }, [room]);

  const say = (text: string) => {
    setTyping(null);
    void room.say(text);
  };
  const addFile = (list: FileList | null | undefined) => {
    const file = list?.[0];
    if (!file) return;
    void room.addFile(file);
    if (started) setTyping((t) => t ?? "");
    scroller.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

  const stops = state.orb === "speaking" || state.orb === "thinking";
  const micLabel = state.microphone ? "Mute the microphone (Ctrl + M)" : "Turn the microphone on (Ctrl + M)";
  const orbLabel = stops && started ? "Stop the teacher" : micLabel;
  /** The student has the word, so the feather is all there is. */
  const heard = state.microphone && (state.orb === "listening" || state.orb === "held");
  const orb = (size: number) => (
    <motion.button layoutId="orb" transition={travel} type="button" aria-label={orbLabel} title={orbLabel} onClick={() => (stops && started ? room.hush() : void room.toggleMicrophone())} style={{ width: size, height: size }} className="shrink-0 rounded-full">
      <Orb state={state.notice && state.orb !== "speaking" ? "trouble" : state.orb} level={room.level} bands={room.bands} />
    </motion.button>
  );
  const typeBar = <TypeBar key={typing === null ? "waits" : "on"} waits={typing === null} start={typing ?? ""} material={state.material} reading={state.reading} dictation={dictation} heard={state.microphone} onSend={say} onClose={() => setTyping(null)} onFile={() => files.current?.click()} onDrop={() => room.dropMaterial()} />;
  const microphone = (
    <button type="button" aria-pressed={state.microphone} aria-label={micLabel} title={micLabel} onClick={() => void room.toggleMicrophone()}
      className={`flex h-11 shrink-0 items-center gap-2 rounded-full border-[1.5px] px-4 text-[16px] font-medium transition-colors duration-150 max-sm:px-3 ${state.microphone ? "border-ink bg-ink text-ground" : "border-line bg-ground hover:border-ink-2"}`}>
      <Icon icon={state.microphone ? Mic01Icon : MicOff01Icon} size={20} /><span className="max-sm:hidden">{state.microphone ? "Mute" : "Talk"}</span><kbd aria-hidden className="font-sans text-[13px] font-normal opacity-65 max-lg:hidden">Ctrl M</kbd>
    </button>
  );
  const type = typing !== null && !heard && typeBar;
  const open = (id: string, part?: Tab, panel?: number) => { look.current = panel ?? null; go(lessonAt(id, part)); };
  const showShelf = (s: Shelf) => { history.replaceState(null, "", `#${shelfAt(s)}`); dispatchEvent(new HashChangeEvent("hashchange")); };
  const quiet = started && state.orb === "listening" && !state.replaying;

  return (
    <MotionConfig reducedMotion="user">
      <main className="relative h-full overflow-hidden [--drawer:min(520px,46vw)]"
        onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDropping(true); } }}
        onDragLeave={(e) => { if (!e.relatedTarget) setDropping(false); }}
        onDrop={(e) => { e.preventDefault(); setDropping(false); addFile(e.dataTransfer.files); }}>
        <input ref={files} type="file" accept={FILES} hidden aria-hidden onChange={(e) => { addFile(e.target.files); e.target.value = ""; }} />

        <Bar title={started ? state.title : undefined} onHome={() => go("")}>
          {started && <button type="button" title="Library" aria-label="Library" onClick={() => go("")} className={barButton}><Icon icon={Home01Icon} size={20} /></button>}
          <Credit onOpen={() => setPopup("Usage")} />
          <button type="button" title={night ? "Day" : "Night"} aria-label={night ? "Day" : "Night"} onClick={(e) => turn(e.currentTarget)} className={barButton}><Icon icon={night ? Sun03Icon : Moon02Icon} size={20} /></button>
          <button type="button" title="Settings" aria-label="Settings" onClick={() => setPopup("Teacher")} className={barButton}><Icon icon={Settings01Icon} size={20} /></button>
          <LanguageMenu value={state.language} onChange={(l) => room.setLanguage(l)} />
        </Bar>

        <div className="absolute inset-x-0 top-12 bottom-0" inert={!!place.part || place.practice} style={drawer && !phone ? { right: "var(--drawer)" } : undefined}>
          <div className="absolute inset-0 overflow-hidden" style={started ? { backgroundImage: "radial-gradient(var(--line) 1.1px, transparent 1.2px)", backgroundSize: "26px 26px" } : undefined}>
            <Surface svg={svg} room={room} pen={pen} onChoose={setChosen} />
          </div>

          {started && <Sections sections={state.sections} current={state.current} onGo={(i) => room.goTo(i)} />}
          {numbers && <Numbers room={room} />}

          <AnimatePresence>
            {!started && ready && (
              <motion.div key="start" ref={scroller} exit={{ opacity: 0 }} transition={{ duration: 0.16 }} className="absolute inset-0 overflow-y-auto bg-ground">
                <section aria-label="Ask" className="relative flex min-h-[max(38rem,100%)] flex-col overflow-hidden">
                  <Painting name="lake" clear={asking} />
                  <div className="relative mx-auto flex w-full max-w-[44rem] min-w-0 flex-col items-center px-5">
                    {orb(heard ? Math.min(200, innerHeight * 0.24) : Math.min(168, innerWidth * 0.4, innerHeight * 0.19))}
                    <Rotating />
                    <div className="mt-4 flex w-full flex-col items-center gap-3">
                      {state.subject && <p className="flex h-10 max-w-full items-center gap-2 rounded-full border-[1.5px] border-line bg-raised pr-1 pl-4 text-[15px]"><Icon icon={Folder01Icon} size={18} /><span className="truncate leading-[1.5]"><b className="font-semibold">{state.subject.name}</b>{state.subject.books > 0 && <span className="text-ink-2">, with {state.subject.books} {state.subject.books === 1 ? "document" : "documents"}</span>}</span><button type="button" aria-label="Leave the subject" title="Leave the subject" onClick={() => showShelf("all")} className="grid size-8 place-items-center rounded-full text-[18px] leading-none text-ink-2 hover:bg-line hover:text-ink">×</button></p>}
                      {typeBar}
                      {!state.material && !state.reading && <div className="w-[min(38rem,calc(100vw-2.5rem))] max-w-full"><DropZone onChoose={() => files.current?.click()} onFiles={(f) => { setDropping(false); addFile(f); }} /></div>}
                      <div className="flex flex-wrap items-center justify-center gap-2">{microphone}</div>
                      {state.microphone && <p role="status" className="rounded-full bg-ground px-3 text-[17px] text-ink-2">I am listening. Ask me anything.</p>}
                      <Notice kind={state.notice} onKey={() => setPopup("Sarvam key")} />
                    </div>
                    <div ref={asking} className="mt-4 flex max-w-[27rem] flex-wrap justify-center gap-x-6 gap-y-1 font-hand text-[21px] max-sm:text-[19px]">
                      {["Why is the sky blue?", "क्रेब्स चक्र समझाओ", "UPI எப்படி வேலை செய்கிறது?"].map((s) => (
                        <button key={s} type="button" onClick={() => say(s)} className="border-b-2 border-line bg-ground px-1.5 py-1.5 text-ink-2 transition-colors duration-150 hover:border-peacock hover:text-ink">{s}</button>
                      ))}
                    </div>
                  </div>
                  {things && <button type="button" onClick={() => vault.current?.scrollIntoView({ behavior: "smooth" })} className={`${pill} relative mx-auto mt-auto mb-5 gap-2`}>{things.lessons.length ? "Your sessions" : "Your library"}<Icon icon={ArrowDown01Icon} size={18} /></button>}
                </section>
                <div ref={vault} className="pt-10" />
                {things && <Vault things={things} reload={reload} shelf={place.shelf} onShelf={showShelf} onAdd={(id, books) => void room.fileUnder(id, books).then(reload)} onOpen={open} onPractice={() => go("practise")} onAsk={say} onFile={() => files.current?.click()} onFiles={(f) => { setDropping(false); addFile(f); }} onBook={(m) => { room.takeMaterial(m); setTyping(""); scroller.current?.scrollTo({ top: 0, behavior: "smooth" }); }} />}
              </motion.div>
            )}
          </AnimatePresence>

          {!started && ready && <UpdateMessage />}
          {started && <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-linear-to-t from-ground from-62% to-transparent" />}
          {started && (
            <div className="pointer-events-none absolute inset-x-0 bottom-3 flex flex-col items-center gap-2 max-sm:bottom-2 [&>*]:pointer-events-auto">
              <Notice kind={state.notice} onKey={() => setPopup("Sarvam key")} onUsage={() => setPopup("Usage")} onAnyway={() => room.goOnAnyway()} />
              {state.aside && <p role="status" className="flex max-w-[92vw] items-center gap-3 rounded-full border-[1.5px] border-line bg-raised py-1 pr-1.5 pl-4 text-[15px] text-ink-2"><span className="truncate">“{state.aside}” was not for me, I think</span><button type="button" onClick={() => room.meantIt()} className="h-8 shrink-0 rounded-full bg-line/70 px-3 font-medium text-ink hover:bg-line">It was</button></p>}
              <Caption room={room} />
              {pen && (
                <div role="toolbar" aria-label="Pen" className="flex items-center gap-1 rounded-full border-[1.5px] border-line bg-raised px-1.5">
                  {PENS.map(([p, name]) => (
                    <button key={p} type="button" aria-label={name} title={name} aria-pressed={pen === p} onClick={() => setPen(p)} className="grid size-11 place-items-center">
                      <span className={`size-5 rounded-full ${pen === p ? "outline-2 outline-offset-3 outline-ink" : ""}`} style={{ background: `var(--${p})` }} />
                    </button>
                  ))}
                  <IconButton icon={ArrowTurnBackwardIcon} label="Take back the last line" onClick={() => room.undoStroke()} />
                </div>
              )}
              {adding && !heard && <AddPicture room={room} onFile={() => { setAdding(false); files.current?.click(); }} onClose={() => setAdding(false)} />}
              {chosen && !adding && !pen && !heard && (
                <div role="toolbar" aria-label="Picture" className="flex items-center gap-1 rounded-full border-[1.5px] border-line bg-raised pr-1.5 pl-5 text-[16px]">
                  <span className="mr-2 text-ink-2">Drag it, or pull its corner</span>
                  <button type="button" className="flex h-11 items-center gap-2 rounded-full px-3 font-medium hover:bg-line/70" onClick={() => { room.removePicture(chosen); setChosen(null); }}><Icon icon={Delete02Icon} size={19} />Remove</button>
                </div>
              )}
              {!adding && type}
              {!type && !pen && !adding && !chosen && !heard && (state.replaying ? <button type="button" className={pill} onClick={() => room.stopReplay()}>Stop the replay</button> : quiet && (room.canGoOn || state.complete || (room.isAsked && !state.microphone)) && (
                <div className="flex flex-wrap justify-center gap-2">
                  {room.isAsked && !state.microphone && <button type="button" className={`${pill} gap-2`} onClick={() => void room.toggleMicrophone()}><Icon icon={Mic01Icon} size={19} />Answer</button>}
                  {room.canGoOn && state.notice !== "limit" && <button type="button" className={pill} onClick={() => room.goOn()}>{room.tutor?.canRetry ? "Try again" : "Go on with the lesson"}</button>}
                  {state.complete && <button type="button" className={pill} onClick={() => room.replay(0)}>Play it again</button>}
                  {state.complete && !drawer && <button type="button" className={pill} onClick={() => setDrawer(true)}>Study kit</button>}
                </div>
              ))}
              <div className="flex items-center gap-3 max-sm:gap-1">
                {microphone}
                <IconButton icon={PencilEdit02Icon} label="Draw" pressed={!!pen} onClick={() => { setPen(pen ? null : "ink"); setAdding(false); }} />
                <IconButton icon={ImageAdd02Icon} label="Add a picture" pressed={adding} onClick={() => { setAdding(!adding); setPen(null); setTyping(null); }} />
                {orb(heard ? Math.min(124, innerHeight * 0.16) : phone || innerHeight < 560 ? 64 : 76)}
                <IconButton icon={TextIcon} label="Type" pressed={typing !== null} onClick={() => { setTyping(typing === null ? "" : null); setAdding(false); }} />
                <span className="max-sm:hidden"><IconButton icon={FileUploadIcon} label="Upload a document or a photo" onClick={() => files.current?.click()} /></span>
                <IconButton icon={Book02Icon} label="Study kit" pressed={drawer} onClick={() => setDrawer(!drawer)} />
              </div>
            </div>
          )}

          {started && !state.following && !state.complete && (
            <button type="button" onClick={() => room.view?.followAgain()} className={`${pill} absolute right-5 bottom-8 gap-2 max-md:top-18 max-md:right-3 max-md:bottom-auto`}><Icon icon={Target02Icon} size={18} />Follow the teacher</button>
          )}
        </div>

        <AnimatePresence>
          {drawer && started && !place.part && <KitDrawer key="kit" room={room} tab={tab} onTab={setTab} onLarge={() => go(lessonAt(state.id!, tab))} onClose={close} />}
          {place.part && place.lesson === state.id && <Reader key="reader" room={room} tab={place.part} lessons={things?.lessons ?? []} onOther={(id) => { history.replaceState(null, "", `#${lessonAt(id, "Podcast")}`); dispatchEvent(new HashChangeEvent("hashchange")); }} onTab={(t) => { history.replaceState(null, "", `#${lessonAt(place.lesson!, t)}`); dispatchEvent(new HashChangeEvent("hashchange")); }} onBoard={() => go(lessonAt(place.lesson!))} onBack={() => go(shelfAt(room.lesson?.subject ?? "all"))} />}
          {place.practice && things && <Practice key="practice" lessons={things.lessons} onBack={() => go("library")} onLesson={(id) => open(id)} />}
        </AnimatePresence>
        <SavedNote />
        {popup && <Settings room={room} start={popup} onClose={() => setPopup(null)} onChanged={reload} />}

        {dropping && (
          <div className="pointer-events-none absolute inset-3 z-30 grid place-items-center rounded-3xl border-2 border-dashed border-ink bg-ground/90">
            <div className="flex flex-col items-center px-6 text-center"><span className="grid size-24 place-items-center rounded-full bg-peacock/12 text-peacock"><Icon icon={CloudUploadIcon} size={52} /></span><p className="mt-6 text-[29px] font-medium text-balance">Drop it here and I will teach you from it</p></div>
          </div>
        )}
      </main>
    </MotionConfig>
  );
}

/** How much of the credit is left, always in sight once the student has said how much there was. */
function Credit({ onOpen }: { onOpen: () => void }) {
  const share = useSyncExternalStore(usage.subscribe, () => usage.share);
  if (share === null) return null;
  const low = (usage.left ?? 0) < LOW;
  const label = `${share} percent of your credit is left`;
  return (
    <button type="button" title={label} aria-label={label} onClick={onOpen} className={`flex h-9 shrink-0 items-center gap-2 rounded-lg px-2 text-[14px] tabular-nums transition-colors duration-150 hover:bg-line/70 ${low ? "text-sindoor" : "text-ink-2"}`}>
      <svg aria-hidden viewBox="0 0 20 20" className="size-[18px] -rotate-90" fill="none" strokeWidth="3"><circle cx="10" cy="10" r="8" stroke="var(--line)" /><circle cx="10" cy="10" r="8" pathLength="100" strokeDasharray={`${share} 100`} stroke="currentColor" className={low ? "" : "text-peacock"} /></svg>{share}%
    </button>
  );
}

function OneLine({ children }: { children: string }) {
  const el = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const s = el.current!;
      s.style.fontSize = "";
      const [is, may] = [s.offsetWidth, s.parentElement!.clientWidth];
      if (is > may) s.style.fontSize = `${Math.floor((may / is) * 98) / 100}em`;
    };
    const size = new ResizeObserver(fit);
    size.observe(el.current!.parentElement!);
    void document.fonts.ready.then(() => el.current && fit());
    fit();
    return () => size.disconnect();
  }, [children]);
  return <span ref={el} className="inline-block whitespace-nowrap">{children}</span>;
}

function Rotating() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % PROMPTS.length), 3600);
    return () => clearInterval(t);
  }, []);
  const [text, lang] = PROMPTS[i]!;
  return (
    // One line in every script: what is too long is written smaller, never on two lines.
    <h1 className="relative mt-3 grid h-[1.45em] w-full grid-cols-[minmax(0,1fr)] items-center justify-items-center text-center font-display text-[clamp(32px,4.1vw,58px)] leading-[1.45]">
      <AnimatePresence initial={false}>
        <motion.span key={lang} lang={lang} className="w-full [grid-area:1/1]" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.35 }}><OneLine>{text}</OneLine></motion.span>
      </AnimatePresence>
    </h1>
  );
}

function Sections({ sections, current, onGo }: { sections: { title: string }[]; current: number; onGo: (i: number) => void }) {
  return (
    <nav aria-label="Sections" className="group absolute top-1/2 left-2 -translate-y-1/2 max-md:hidden">
      {sections.map((s, i) => (
        <button key={i} type="button" onClick={() => onGo(i)} className="flex h-6 items-center gap-3 text-left text-[15px]">
          <span className={`h-[3px] rounded-full bg-ink transition-all duration-200 ${i === current ? "w-5" : "w-2.5 opacity-35"}`} />
          <span className="rounded-md bg-ground px-1.5 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">{s.title}</span>
        </button>
      ))}
    </nav>
  );
}

/** If the page itself breaks there is still a way on, instead of an empty window. */
class Safe extends Component<{ children: ReactNode }, { broken: boolean }> {
  override state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  override render() {
    if (!this.state.broken) return this.props.children;
    return (
      <main className="grid h-full place-items-center px-6 text-center"><div>
        <h1 className="font-display text-[clamp(34px,4vw,52px)] leading-[1.08]">Something broke</h1>
        <p className="mt-4 text-[19px] text-ink-2">Your lessons are safe on this device.</p>
        <button type="button" className={`${pill} mt-7`} onClick={() => { history.replaceState(null, "", location.pathname); location.reload(); }}>Start again</button>
      </div></main>
    );
  }
}

void settings.load().finally(() => createRoot(document.getElementById("root")!).render(<Safe><App /></Safe>));
