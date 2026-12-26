import { ArrowTurnBackwardIcon, Book02Icon, LibraryIcon, Mic01Icon, MicOff01Icon, Moon02Icon, PencilEdit02Icon, Settings01Icon, Sun03Icon, Target02Icon, TextIcon } from "@hugeicons/core-free-icons";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { fontsReady } from "./board/measure";
import { Classroom } from "./live/classroom";
import { desktop, settings } from "./live/settings";
import type { PenStroke } from "./live/store";
import { Orb } from "./orb/Orb";
import "./styles.css";
import { Caption } from "./ui/Caption";
import { Icon, IconButton, Mark, pill } from "./ui/Icon";
import { KitDrawer } from "./ui/KitDrawer";
import { LanguageMenu } from "./ui/LanguageMenu";
import { Library } from "./ui/Library";
import { Notice } from "./ui/Notice";
import { Numbers } from "./ui/Numbers";
import { Settings } from "./ui/Settings";
import { Surface } from "./ui/Surface";
import { TypeBar } from "./ui/TypeBar";

const travel = { type: "spring", stiffness: 260, damping: 30 } as const;
const PROMPTS = [["What shall we learn?", "en"], ["आज क्या सीखें?", "hi"], ["இன்று என்ன கற்கலாம்?", "ta"], ["আজ কী শিখব?", "bn"], ["ఈరోజు ఏం నేర్చుకుందాం?", "te"], ["आज काय शिकायचं?", "mr"]] as const;
const PENS: [PenStroke["pen"], string][] = [["ink", "Black"], ["peacock", "Blue"], ["sindoor", "Red"]];
const FILES = ".pdf,.png,.jpg,.jpeg,.webp,.txt,.md,.csv";
const isField = (e: Event) => !!(e.target as HTMLElement).closest?.("input, textarea, select, [popover]");

function App() {
  const room = useMemo(() => new Classroom(), []);
  if (import.meta.env.DEV) Object.assign(window, { room });
  const state = useSyncExternalStore(room.subscribe, room.snapshot);
  const svg = useRef<SVGSVGElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const [ready, setReady] = useState(false);
  const [ground, setGround] = useState(document.documentElement.dataset.ground);
  /** What is in the text field when it opens; null while it is closed. */
  const [typing, setTyping] = useState<string | null>(null);
  const [drawer, setDrawer] = useState<"kit" | "library" | "settings" | null>(desktop && !settings.hasOwnKey ? "settings" : null);
  const [pen, setPen] = useState<PenStroke["pen"] | null>(null);
  const [numbers, setNumbers] = useState(false);
  const [dropping, setDropping] = useState(false);
  const [phone, setPhone] = useState(() => matchMedia("(max-width: 899px)").matches);
  const started = state.phase !== "start";
  const close = useCallback(() => setDrawer(null), []);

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

  useEffect(() => { if (!started) { setPen(null); setDrawer((d) => (d === "kit" ? null : d)); } }, [started]);
  // On phones the drawer hides the board, so it goes away when something happens there.
  useEffect(() => { if (phone && (state.replaying || state.orb === "thinking")) setDrawer((d) => (d === "kit" ? null : d)); }, [phone, state.replaying, state.orb]);

  useEffect(() => {
    let hold: ReturnType<typeof setTimeout> | undefined;
    let talking = false;
    const down = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === ".") return setNumbers((n) => !n);
      if (e.key === "Escape" && !document.querySelector(":popover-open") && !(e.target as HTMLElement).closest?.("main form")) {
        if (room.conductor.busy) room.hush();
        else { setDrawer(null); setPen(null); }
        return;
      }
      if (isField(e) || e.isComposing) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); return room.undoStroke(); }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === " ") {
        // On a button the space key presses the button.
        if (e.repeat ? talking || hold : (e.target as HTMLElement).closest("button, a")) return void (hold && e.preventDefault());
        e.preventDefault();
        if (!e.repeat && !room.state.microphone) hold = setTimeout(() => { talking = true; void room.toggleMicrophone(); }, 180);
        return;
      }
      if (e.key.length !== 1) return;
      // Whoever starts typing wants the text field.
      e.preventDefault();
      setTyping((now) => now ?? e.key);
    };
    const up = (e: KeyboardEvent) => {
      if (e.key !== " ") return;
      clearTimeout(hold);
      hold = undefined;
      if (talking) room.finishTalking();
      talking = false;
    };
    addEventListener("keydown", down);
    addEventListener("keyup", up);
    addEventListener("blur", blur);
    function blur() { up(new KeyboardEvent("keyup", { key: " " })); }
    return () => { removeEventListener("keydown", down); removeEventListener("keyup", up); removeEventListener("blur", blur); };
  }, [room]);

  const say = (text: string) => {
    setTyping(null);
    void room.say(text);
  };
  const toggleGround = () => {
    const next = ground === "slate" ? "paper" : "slate";
    document.documentElement.dataset.ground = next;
    localStorage.setItem("ground", next);
    setGround(next);
  };
  const addFile = (list: FileList | null | undefined) => {
    const file = list?.[0];
    if (!file) return;
    void room.addFile(file);
    setTyping((t) => t ?? "");
  };

  const stops = state.orb === "speaking" || state.orb === "thinking";
  const orbLabel = stops && started ? "Stop the teacher" : state.microphone ? "Turn the microphone off" : "Turn the microphone on";
  const orb = (size: number) => (
    <motion.button layoutId="orb" transition={travel} type="button" aria-label={orbLabel} title={orbLabel} onClick={() => (stops && started ? room.hush() : void room.toggleMicrophone())} style={{ width: size, height: size }} className="shrink-0 rounded-full">
      <Orb state={state.notice && state.orb !== "speaking" ? "trouble" : state.orb} level={room.level} size={300} />
    </motion.button>
  );
  const type = typing !== null && <TypeBar start={typing} material={state.material} reading={state.reading} onSend={say} onClose={() => setTyping(null)} onFile={() => files.current?.click()} onDrop={() => room.dropMaterial()} />;
  const quiet = started && state.orb === "listening" && !state.replaying;

  return (
    <MotionConfig reducedMotion="user">
      <main className="relative h-full overflow-hidden"
        onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDropping(true); } }}
        onDragLeave={(e) => { if (!e.relatedTarget) setDropping(false); }}
        onDrop={(e) => { e.preventDefault(); setDropping(false); addFile(e.dataTransfer.files); }}>
        <input ref={files} type="file" accept={FILES} hidden aria-hidden onChange={(e) => { addFile(e.target.files); e.target.value = ""; }} />

        <div className="absolute inset-0" style={drawer && !phone ? { right: "min(440px, 50vw)" } : undefined}>
          <div className="absolute inset-0 overflow-hidden" style={{ backgroundImage: "radial-gradient(var(--line) 1.1px, transparent 1.2px)", backgroundSize: "26px 26px" }}>
            <Surface svg={svg} room={room} pen={pen} />
          </div>

          <header className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-4 p-5 max-sm:p-3 [&>*]:pointer-events-auto">
            <div className="flex min-w-0 items-center gap-2.5">
              {started ? (
                <button type="button" aria-label="Eklavya, new lesson" title="New lesson" onClick={() => room.leave()} className="flex h-11 shrink-0 items-center gap-2.5 rounded-full"><Mark /><Name small /></button>
              ) : <span className="flex h-11 items-center gap-2.5"><Mark /><Name /></span>}
              {started && <span className="truncate text-[16px] text-ink-2 max-lg:hidden">{state.title}</span>}
            </div>
            <div className="flex shrink-0 items-center gap-1.5 max-sm:gap-0.5">
              <IconButton icon={LibraryIcon} label="My lessons" pressed={drawer === "library"} onClick={() => setDrawer(drawer === "library" ? null : "library")} />
              <IconButton icon={ground === "slate" ? Sun03Icon : Moon02Icon} label={ground === "slate" ? "Paper" : "Slate"} onClick={toggleGround} />
              <IconButton icon={Settings01Icon} label="Settings" pressed={drawer === "settings"} onClick={() => setDrawer(drawer === "settings" ? null : "settings")} />
              <LanguageMenu value={state.language} onChange={(l) => room.setLanguage(l)} />
            </div>
          </header>

          {started && <Sections sections={state.sections} current={state.current} onGo={(i) => room.goTo(i)} />}
          {numbers && <Numbers room={room} />}

          <AnimatePresence>
            {!started && ready && (
              <motion.section key="start" exit={{ opacity: 0 }} transition={{ duration: 0.16 }} className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-5 pb-14 [&>*]:pointer-events-auto">
                {orb(Math.min(300, innerWidth * 0.62, innerHeight * 0.38))}
                <Rotating />
                <div className="mt-3 flex min-h-14 w-full flex-col items-center gap-3">
                  {type || (
                    <p className="text-center text-[19px] text-ink-2 text-balance">
                      {state.microphone ? "I am listening." : <><span className="whitespace-nowrap"><Plain onClick={() => void room.toggleMicrophone()}>Tap the orb and talk</Plain>,</span> <span className="whitespace-nowrap"><Plain onClick={() => setTyping("")}>type</Plain>,</span> or <Plain onClick={() => files.current?.click()}>bring a book</Plain>.</>}
                    </p>
                  )}
                  <Notice kind={state.notice} onKey={() => setDrawer("settings")} />
                </div>
                <div className="absolute bottom-10 flex flex-wrap justify-center gap-x-11 gap-y-1 px-4 font-hand text-[24px] max-sm:bottom-6 max-sm:text-[20px] [@media(max-height:560px)]:hidden">
                  {["Why is the sky blue?", "क्रेब्स चक्र समझाओ", "UPI எப்படி வேலை செய்கிறது?"].map((s) => (
                    <button key={s} type="button" onClick={() => say(s)} className="border-b-2 border-line px-1 py-1.5 text-ink-2 transition-colors duration-150 hover:border-peacock hover:text-ink">{s}</button>
                  ))}
                </div>
              </motion.section>
            )}
          </AnimatePresence>

          {started && (
            <div className="pointer-events-none absolute inset-x-0 bottom-4 flex flex-col items-center gap-2 max-sm:bottom-2 [&>*]:pointer-events-auto">
              <Notice kind={state.notice} onKey={() => setDrawer("settings")} />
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
              {type}
              {!type && !pen && (state.replaying ? <button type="button" className={pill} onClick={() => room.stopReplay()}>Stop the replay</button> : quiet && (room.canGoOn || state.complete) && (
                <div className="flex gap-2">
                  {room.canGoOn && <button type="button" className={pill} onClick={() => room.goOn()}>Go on with the lesson</button>}
                  {state.complete && <button type="button" className={pill} onClick={() => room.replay(0)}>Play it again</button>}
                  {state.complete && !drawer && <button type="button" className={pill} onClick={() => setDrawer("kit")}>Study kit</button>}
                </div>
              ))}
              <div className="flex items-center gap-3 max-sm:gap-1">
                <IconButton icon={state.microphone ? Mic01Icon : MicOff01Icon} label={state.microphone ? "Turn the microphone off" : "Turn the microphone on"} pressed={state.microphone} onClick={() => void room.toggleMicrophone()} />
                <IconButton icon={PencilEdit02Icon} label="Draw" pressed={!!pen} onClick={() => setPen(pen ? null : "ink")} />
                {orb(phone || innerHeight < 560 ? 76 : 100)}
                <IconButton icon={TextIcon} label="Type" pressed={typing !== null} onClick={() => setTyping(typing === null ? "" : null)} />
                <IconButton icon={Book02Icon} label="Study kit" pressed={drawer === "kit"} onClick={() => setDrawer(drawer === "kit" ? null : "kit")} />
              </div>
            </div>
          )}

          {started && !state.following && !state.complete && (
            <button type="button" onClick={() => room.view?.followAgain()} className={`${pill} absolute right-5 bottom-8 gap-2 max-md:top-18 max-md:right-3 max-md:bottom-auto`}><Icon icon={Target02Icon} size={18} />Follow the teacher</button>
          )}
        </div>

        <AnimatePresence>
          {drawer === "kit" && started && <KitDrawer key="kit" room={room} onClose={close} />}
          {drawer === "library" && <Library key="library" room={room} onClose={close} />}
          {drawer === "settings" && <Settings key="settings" room={room} onClose={close} />}
        </AnimatePresence>

        {dropping && (
          <div className="pointer-events-none absolute inset-3 z-30 grid place-items-center rounded-3xl border-2 border-dashed border-ink bg-ground/90">
            <p className="px-6 text-center text-[29px] font-medium text-balance">Drop it here and I will teach you from it</p>
          </div>
        )}
      </main>
    </MotionConfig>
  );
}

const Name = ({ small }: { small?: boolean }) => <span className={`text-[21px] leading-none font-semibold [font-stretch:112%] ${small ? "max-sm:hidden" : "max-[400px]:hidden"}`}>Eklavya</span>;

const Plain = (p: { onClick: () => void; children: string }) => (
  <button type="button" onClick={p.onClick} className="border-b-[1.5px] border-line text-ink transition-colors duration-150 hover:border-peacock">{p.children}</button>
);

function Rotating() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % PROMPTS.length), 3600);
    return () => clearInterval(t);
  }, []);
  const [text, lang] = PROMPTS[i]!;
  return (
    <h1 className="relative mt-7 grid h-[1.5em] w-full place-items-center text-center text-[46px] leading-[1.5] font-medium tracking-[-0.018em] max-sm:text-[31px]">
      <AnimatePresence initial={false}>
        <motion.span key={lang} lang={lang} className="[grid-area:1/1]" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.35 }}>{text}</motion.span>
      </AnimatePresence>
    </h1>
  );
}

function Sections({ sections, current, onGo }: { sections: { title: string }[]; current: number; onGo: (i: number) => void }) {
  return (
    <nav aria-label="Sections" className="group absolute top-1/2 left-5 -translate-y-1/2 max-md:hidden">
      {sections.map((s, i) => (
        <button key={i} type="button" onClick={() => onGo(i)} className="flex h-6 items-center gap-3 text-left text-[15px]">
          <span className={`h-[3px] rounded-full bg-ink transition-all duration-200 ${i === current ? "w-9" : "w-5 opacity-35"}`} />
          <span className="rounded-md bg-ground px-1.5 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">{s.title}</span>
        </button>
      ))}
    </nav>
  );
}

void settings.load().finally(() => createRoot(document.getElementById("root")!).render(<App />));
