import { Mic01Icon, MicOff01Icon, Moon02Icon, Sun03Icon, Target02Icon, TextIcon } from "@hugeicons/core-free-icons";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { fontsReady } from "./board/measure";
import { Classroom } from "./live/classroom";
import { Orb } from "./orb/Orb";
import "./styles.css";
import { Caption } from "./ui/Caption";
import { Icon, IconButton, Mark, pill } from "./ui/Icon";
import { LanguageMenu } from "./ui/LanguageMenu";
import { Notice } from "./ui/Notice";
import { TypeBar } from "./ui/TypeBar";

const travel = { type: "spring", stiffness: 260, damping: 30 } as const;
const PROMPTS = [["What shall we learn?", "en"], ["आज क्या सीखें?", "hi"], ["இன்று என்ன கற்கலாம்?", "ta"], ["আজ কী শিখব?", "bn"], ["ఈరోజు ఏం నేర్చుకుందాం?", "te"], ["आज काय शिकायचं?", "mr"]] as const;

function App() {
  const room = useMemo(() => new Classroom(), []);
  if (import.meta.env.DEV) Object.assign(window, { room });
  const state = useSyncExternalStore(room.subscribe, room.snapshot);
  const svg = useRef<SVGSVGElement>(null);
  const [ready, setReady] = useState(false);
  const [ground, setGround] = useState(document.documentElement.dataset.ground);
  /** What is in the text field when it opens; null while it is closed. */
  const [typing, setTyping] = useState<string | null>(null);
  const started = state.phase !== "start";

  useEffect(() => {
    let stop = () => {};
    void fontsReady().then(() => {
      stop = room.attach(svg.current!);
      setReady(true);
    });
    return () => stop();
  }, [room]);

  // Whoever starts typing wants the text field.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1 || e.key === " " || e.isComposing) return;
      if ((e.target as HTMLElement).closest("input, textarea, [popover]")) return;
      e.preventDefault();
      setTyping((now) => now ?? e.key);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);

  const say = (text: string) => {
    setTyping(null);
    room.say(text);
  };
  const toggleGround = () => {
    const next = ground === "slate" ? "paper" : "slate";
    document.documentElement.dataset.ground = next;
    localStorage.setItem("ground", next);
    setGround(next);
  };

  const orb = (size: number) => (
    <motion.button layoutId="orb" transition={travel} type="button" aria-label={state.microphone ? "Turn the microphone off" : "Turn the microphone on"} onClick={() => void room.toggleMicrophone()} style={{ width: size, height: size }} className="shrink-0 rounded-full">
      <Orb state={state.notice && state.orb !== "speaking" ? "trouble" : state.orb} level={room.level} size={300} />
    </motion.button>
  );

  return (
    <MotionConfig reducedMotion="user">
      <main className="relative h-full overflow-hidden" style={{ backgroundImage: "radial-gradient(var(--line) 1.1px, transparent 1.2px)", backgroundSize: "26px 26px" }}>
        <BoardSurface svg={svg} room={room} />

        <header className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-4 p-5 max-sm:p-3 [&>*]:pointer-events-auto">
          <div className="flex min-w-0 items-center gap-2.5 pt-1.5">
            <Mark />
            <span className="text-[21px] leading-none font-semibold [font-stretch:112%]">Eklavya</span>
            {started && <span className="ml-1 truncate text-[16px] text-ink-2 max-sm:hidden">{state.title}</span>}
          </div>
          <div className="flex items-center gap-1.5">
            <IconButton icon={ground === "slate" ? Sun03Icon : Moon02Icon} label={ground === "slate" ? "Paper" : "Slate"} onClick={toggleGround} />
            <LanguageMenu value={state.language} onChange={(l) => room.setLanguage(l)} locked={started} />
          </div>
        </header>

        {started && <Sections sections={state.sections} current={state.current} onGo={(i) => room.goTo(i)} />}

        <AnimatePresence>
          {!started && ready && (
            <motion.section key="start" exit={{ opacity: 0 }} transition={{ duration: 0.16 }} className="absolute inset-0 flex flex-col items-center justify-center px-5 pb-14">
              {orb(Math.min(300, innerWidth * 0.62))}
              <Rotating />
              <div className="mt-3 flex min-h-14 w-full flex-col items-center gap-3">
                {typing !== null ? <TypeBar start={typing} onSend={say} onClose={() => setTyping(null)} /> : (
                  <p className="text-center text-[19px] text-ink-2">
                    {state.microphone ? "I am listening." : <><Plain onClick={() => void room.toggleMicrophone()}>Tap the orb and talk</Plain>, or <Plain onClick={() => setTyping("")}>type</Plain>.</>}
                  </p>
                )}
                <Notice kind={state.notice} />
              </div>
              <div className="absolute bottom-10 flex flex-wrap justify-center gap-x-11 gap-y-1 px-4 font-hand text-[24px] max-sm:text-[20px]">
                {["Why is the sky blue?", "क्रेब्स चक्र समझाओ", "UPI எப்படி வேலை செய்கிறது?"].map((s) => (
                  <button key={s} type="button" onClick={() => say(s)} className="border-b-2 border-line px-1 py-1.5 text-ink-2 transition-colors duration-150 hover:border-peacock hover:text-ink">{s}</button>
                ))}
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        {started && (
          <div className="pointer-events-none absolute inset-x-0 bottom-4 flex flex-col items-center gap-2 [&>*]:pointer-events-auto">
            <Notice kind={state.notice} />
            <Caption room={room} />
            {typing !== null && <TypeBar start={typing} onSend={say} onClose={() => setTyping(null)} />}
            <div className="flex items-center gap-3 max-sm:gap-1">
              <IconButton icon={state.microphone ? Mic01Icon : MicOff01Icon} label={state.microphone ? "Turn the microphone off" : "Turn the microphone on"} pressed={state.microphone} onClick={() => void room.toggleMicrophone()} />
              {orb(innerWidth < 640 ? 76 : 100)}
              <IconButton icon={TextIcon} label="Type" pressed={typing !== null} onClick={() => setTyping(typing === null ? "" : null)} />
            </div>
          </div>
        )}

        {started && !state.following && (
          <button type="button" onClick={() => room.view?.followAgain()} className={`${pill} absolute right-5 bottom-8 gap-2`}><Icon icon={Target02Icon} size={18} />Follow the teacher</button>
        )}
      </main>
    </MotionConfig>
  );
}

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

function BoardSurface({ svg, room }: { svg: React.RefObject<SVGSVGElement | null>; room: Classroom }) {
  const fingers = useRef(new Map<number, [number, number]>());
  useEffect(() => {
    const el = svg.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) room.view?.zoom(Math.exp(-e.deltaY * 0.01), [e.clientX, e.clientY]);
      else room.view?.pan(-e.deltaX - (e.shiftKey ? e.deltaY : 0), e.shiftKey ? 0 : -e.deltaY);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [svg, room]);
  return (
    <svg ref={svg} className="board cursor-grab active:cursor-grabbing" role="img" aria-label="Board"
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); fingers.current.set(e.pointerId, [e.clientX, e.clientY]); }}
      onPointerUp={(e) => fingers.current.delete(e.pointerId)}
      onPointerCancel={(e) => fingers.current.delete(e.pointerId)}
      onPointerMove={(e) => {
        const before = fingers.current.get(e.pointerId);
        if (!before || room.state.phase === "start") return;
        const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1];
        const now: [number, number] = [e.clientX, e.clientY];
        if (other) {
          const d = (p: [number, number]) => Math.hypot(p[0] - other[0], p[1] - other[1]) || 1;
          room.view?.zoom(d(now) / d(before), [(now[0] + other[0]) / 2, (now[1] + other[1]) / 2]);
        } else room.view?.pan(now[0] - before[0], now[1] - before[1]);
        fingers.current.set(e.pointerId, now);
      }} />
  );
}

createRoot(document.getElementById("root")!).render(<App />);
