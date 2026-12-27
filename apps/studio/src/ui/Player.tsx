import { Download04Icon, GoBackward10SecIcon, GoForward10SecIcon, NextIcon, PauseIcon, PlayIcon, PreviousIcon } from "@hugeicons/core-free-icons";
import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import type { Bands } from "../live/bands";
import { frames } from "./frames";
import { Icon } from "./Icon";

export type Said = { who: "A" | "B"; text: string; at: number };
/** A part of the podcast, by the line it begins with. */
export type PlayerPart = { title: string; from: number };
export const minutes = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** When each word of a line is spoken: long words take longer, and there is a breath after a comma or a full stop. */
function timed(line: Said, until: number) {
  const words = line.text.split(" ");
  const cost = words.map((w) => w.length + 1.5 + (/[.?!।]$/.test(w) ? 5 : /[,;:]$/.test(w) ? 3 : 0));
  const all = cost.reduce((a, c) => a + c, 0) - (/[.?!।]$/.test(words.at(-1)!) ? 5 : 0);
  let at = line.at;
  return words.map((word, i) => { const from = at; at += (cost[i]! / all) * (until - line.at - 0.22); return { word, from, to: at }; });
}

/** The line on which one goes to any place. It has a gap where a new part begins, and tells the time under the pointer. */
function Track({ seconds, starts, titles, now, onJump, still }: { seconds: number; starts: number[]; titles: string[]; now: () => number; onJump: (to: number) => void; still?: boolean | undefined }) {
  const line = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState<number | null>(null);
  const [at, setAt] = useState(0);
  const held = useRef(false);
  useEffect(() => frames(() => {
    const t = now();
    line.current?.querySelectorAll<HTMLElement>("[data-p]").forEach((el, i) => { const [a, b] = [starts[i]!, starts[i + 1] ?? seconds]; el.style.transform = `scaleX(${Math.min(1, Math.max(0, (t - a) / (b - a)))})`; });
    line.current?.style.setProperty("--at", `${(Math.min(t, seconds) / seconds) * 100}%`);
    setAt(Math.floor(t));
  }), [now, seconds, starts]);
  const place = (e: PointerEvent) => { const r = line.current!.getBoundingClientRect(); return Math.min(seconds, Math.max(0, ((e.clientX - r.left) / r.width) * seconds)); };
  const part = over === null ? 0 : Math.max(0, starts.findLastIndex((s) => s <= over));
  return (
    <div className={`group relative ${still ? "pointer-events-none" : "cursor-pointer"} touch-none py-2.5`} role="slider" tabIndex={still ? -1 : 0} aria-label="Position" aria-valuemin={0} aria-valuemax={Math.round(seconds)} aria-valuenow={at} aria-valuetext={`${minutes(at)} of ${minutes(seconds)}`}
      onKeyDown={(e) => { const d = { ArrowLeft: -5, ArrowRight: 5, ArrowDown: -5, ArrowUp: 5 }[e.key]; if (d) { e.preventDefault(); onJump(now() + d); } if (e.key === "Home") onJump(0); }}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); held.current = true; onJump(place(e)); }} onPointerUp={() => { held.current = false; }} onPointerCancel={() => { held.current = false; }}
      onPointerMove={(e) => { const t = place(e); setOver(t); if (held.current) onJump(t); }} onPointerLeave={() => setOver(null)}>
      <div ref={line} className="relative flex h-1.5 gap-[3px] transition-[height] duration-150 group-hover:h-2">
        {starts.map((s, i) => <span key={i} className="relative h-full overflow-hidden rounded-full bg-line" style={{ flexGrow: Math.max(0.01, (starts[i + 1] ?? seconds) - s), flexBasis: 0 }}><span data-p className="absolute inset-0 origin-left scale-x-0 bg-peacock" /></span>)}
        <span aria-hidden className="absolute top-1/2 left-[var(--at)] size-3.5 -translate-1/2 rounded-full bg-peacock shadow-[0_0_0_3px_var(--ground)] transition-transform duration-150 group-hover:scale-125" />
      </div>
      {over !== null && !still && <span aria-hidden className="pointer-events-none absolute bottom-full z-10 max-w-52 -translate-x-1/2 truncate rounded-lg bg-ink px-2.5 py-1 text-[13px] text-ground tabular-nums" style={{ left: `${(over / seconds) * 100}%` }}>{minutes(over)}{titles.length > 1 && ` ${titles[part]}`}</span>}
    </div>
  );
}

/** Three bars that move with the voices. */
function Pulse({ now, bands, playing }: { now: () => number; bands: (t: number) => Bands; playing: boolean }) {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => frames(() => { const b = playing ? bands(now()) : [0, 0, 0]; box.current?.querySelectorAll<HTMLElement>("i").forEach((el, i) => { el.style.transform = `scaleY(${0.22 + 0.78 * (b[[1, 0, 2, 0][i]!] ?? 0)})`; }); }), [now, bands, playing]);
  return <span ref={box} aria-hidden className="flex h-5 items-center gap-[3px]">{[0, 1, 2, 3].map((i) => <i key={i} className="h-full w-[3px] rounded-full bg-current transition-transform duration-75" style={{ transform: "scaleY(.22)" }} />)}</span>;
}

/**
 * A podcast like in a music app: its cover, a line to jump on, its parts as a
 * list, and the text to read along with. It knows nothing about where the
 * sound comes from.
 */
export function Player({ title, lines, parts, seconds, now, bands, playing, onToggle, onJump, speed, onSpeed, onSave, lang, small, still, cover, more, onNext }: {
  title: string; lines: Said[]; parts: PlayerPart[]; seconds: number; now: () => number; bands: (t: number) => Bands; playing: boolean; onToggle: () => void; onJump: (to: number) => void;
  speed?: number; onSpeed?: () => void; onSave?: () => void; lang: string; small?: boolean | undefined; /** Nothing here can be pressed. */ still?: boolean; cover: ReactNode; /** What can be heard after it. */ more?: ReactNode; /** To the podcast after this one. */ onNext?: (() => void) | undefined;
}) {
  const words = useMemo(() => lines.map((l, i) => timed(l, lines[i + 1]?.at ?? seconds)), [lines, seconds]);
  const starts = useMemo(() => parts.map((p) => lines[p.from]?.at ?? 0), [parts, lines]);
  const titles = useMemo(() => parts.map((p) => p.title), [parts]);
  const [at, setAt] = useState(0);
  const [second, setSecond] = useState(0);
  const text = useRef<HTMLDivElement>(null);
  /** Somebody scrolls through the text, so it does not run away. */
  const reading = useRef(0);
  const part = Math.max(0, parts.findLastIndex((p) => p.from <= at));

  useEffect(() => {
    let line = -1;
    return frames(() => {
      const t = now();
      const i = Math.max(0, lines.findLastIndex((l) => l.at <= t + 0.05));
      if (i !== line) { line = i; setAt(i); }
      setSecond(Math.floor(t));
      text.current?.querySelector(`[data-line="${i}"]`)?.querySelectorAll<HTMLElement>("[data-w]").forEach((w, k) => { const s = words[i]?.[k]; if (s) w.style.color = t >= s.from ? "var(--ink)" : ""; });
    });
  }, [lines, words, seconds, now]);

  useEffect(() => {
    const box = text.current;
    const line = box?.querySelector<HTMLElement>(`[data-line="${at}"]`);
    if (!box || !line || Date.now() < reading.current) return;
    box.scrollTo({ top: line.offsetTop - box.clientHeight * 0.36, behavior: "smooth" });
  }, [at]);

  const read = () => { reading.current = Date.now() + 5000; };
  const jump = (to: number) => { reading.current = 0; onJump(to); };
  const back = () => jump(now() - starts[part]! > 3 || !part ? starts[part]! : starts[part - 1]!);
  const next = part + 1 < parts.length ? () => jump(starts[part + 1]!) : onNext;
  const round = "grid size-11 place-items-center rounded-full transition-colors duration-150 hover:bg-line/70 disabled:pointer-events-none disabled:opacity-35";
  const tab = still ? -1 : 0;

  const controls = (
    <div>
      <Track seconds={seconds} starts={starts} titles={titles} now={now} onJump={jump} still={still} />
      <p className="flex justify-between text-[14px] text-ink-2 tabular-nums"><span>{minutes(second)}</span><span>{minutes(seconds)}</span></p>
      <div className={`flex items-center justify-between ${small ? "mt-1" : "mt-2"}`}>
        {onSpeed ? <button type="button" aria-label={`Speed ${speed}`} title="Speed" onClick={onSpeed} className={`${round} text-[15px] font-semibold tabular-nums`}>{speed}×</button> : <span className="w-2" />}
        <div className="flex items-center gap-1">
          <button type="button" tabIndex={tab} aria-label="Previous part" title="Previous part" onClick={back} className={round}><Icon icon={PreviousIcon} /></button>
          <button type="button" tabIndex={tab} aria-label="Back 10 seconds" title="Back 10 seconds" onClick={() => jump(now() - 10)} className={round}><Icon icon={GoBackward10SecIcon} /></button>
          <button type="button" tabIndex={tab} data-do="play" aria-label={playing ? "Pause" : "Play"} onClick={onToggle} className="mx-1 grid size-14 place-items-center rounded-full bg-ink text-ground transition-transform duration-150 hover:scale-105"><Icon icon={playing ? PauseIcon : PlayIcon} size={26} /></button>
          <button type="button" tabIndex={tab} aria-label="Forward 10 seconds" title="Forward 10 seconds" onClick={() => jump(now() + 10)} className={round}><Icon icon={GoForward10SecIcon} /></button>
          <button type="button" tabIndex={tab} disabled={!next} aria-label="Next part" title={part + 1 < parts.length ? "Next part" : "Next podcast"} onClick={next} className={round}><Icon icon={NextIcon} /></button>
        </div>
        {onSave ? <button type="button" aria-label="Download" title="Download" onClick={onSave} className={round}><Icon icon={Download04Icon} size={21} /></button> : <span className="w-2" />}
      </div>
    </div>
  );
  const list = parts.length > 1 && (
    <ol aria-label="Parts" className="grid">
      {parts.map((p, i) => (
        <li key={i}><button type="button" tabIndex={tab} aria-current={i === part || undefined} onClick={() => jump(starts[i]!)} className={`flex min-h-12 w-full items-center gap-3.5 rounded-xl px-3 py-2 text-left transition-colors duration-150 ${i === part ? "bg-line/60" : "hover:bg-line/40"}`}>
          <span className={`grid w-5 shrink-0 place-items-center text-[15px] tabular-nums ${i === part ? "text-peacock" : "text-ink-2"}`}>{i === part ? <Pulse now={now} bands={bands} playing={playing} /> : i + 1}</span>
          <span lang={lang} className={`min-w-0 flex-1 text-[16px] leading-[1.35] ${i === part ? "font-semibold" : ""}`}>{p.title}</span>
          <span className="text-[14px] text-ink-2 tabular-nums">{minutes((starts[i + 1] ?? seconds) - starts[i]!)}</span>
        </button></li>
      ))}
    </ol>
  );
  const script = (
    <div ref={text} lang={lang} onWheel={read} onTouchMove={read} aria-label="Text" className={`relative min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin] ${small ? "px-6 pb-8" : "pr-3 pb-24"}`}>
      {lines.map((l, i) => {
        const head = parts.length > 1 && parts.find((p) => p.from === i);
        const same = i > 0 && !head && lines[i - 1]!.who === l.who;
        return (
          <div key={i}>
            {head && <h3 className={`${i ? "mt-7" : ""} mb-2 text-[14px] font-semibold text-ink-2`}>{head.title}</h3>}
            <button type="button" data-line={i} disabled={still} tabIndex={tab} aria-current={i === at || undefined} onClick={() => jump(l.at)} className={`group grid w-full grid-cols-[14px_1fr] gap-x-3 rounded-lg py-1.5 text-left text-[16px] leading-[1.55] transition-colors duration-150 disabled:cursor-default ${same ? "" : "mt-1"}`}>
              <span aria-hidden className={`mt-[0.55em] size-2 rounded-full ${same ? "" : l.who === "A" ? "bg-peacock" : "bg-turmeric"}`} />
              <span className={i === at ? "font-medium text-ink-2" : `text-ink-2 group-hover:text-ink ${i < at ? "" : "opacity-85"}`}>{i === at ? words[i]!.map((w, k) => <span key={k} data-w className="transition-colors duration-200">{w.word} </span>) : l.text}</span>
            </button>
          </div>
        );
      })}
    </div>
  );

  if (small) return (
    <section aria-label="Podcast" className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 px-6 pt-5">
        <div className="flex items-center gap-4"><span className="block size-18 shrink-0 overflow-hidden rounded-2xl">{cover}</span><div className="min-w-0"><h2 lang={lang} className="line-clamp-2 text-[18px] leading-[1.3] font-semibold">{title}</h2>{parts.length > 1 && <p className="truncate text-[15px] text-ink-2">{parts[part]?.title}</p>}</div></div>
        <div className="mt-3">{controls}</div>
        {list && <div className="-mx-3 mt-3 max-h-40 overflow-y-auto border-t-[1.5px] border-line pt-2 [scrollbar-width:thin]">{list}</div>}
      </div>
      <div className="mx-6 mt-3 mb-4 border-t-[1.5px] border-line" />
      {script}
    </section>
  );
  return (
    <section aria-label="Podcast" className="grid h-full min-h-0 gap-x-14 gap-y-8 lg:grid-cols-[minmax(300px,380px)_1fr] max-lg:overflow-y-auto">
      <div className="-mx-3 min-h-0 px-3 lg:overflow-y-auto lg:pb-10 [scrollbar-width:none]">
        <span className="block aspect-[4/3] w-full overflow-hidden rounded-3xl max-lg:mx-auto max-lg:max-w-sm">{cover}</span>
        <h2 lang={lang} className="mt-6 text-[24px] leading-[1.25] font-semibold text-balance">{title}</h2>
        <p className="mt-0.5 min-h-[1.5em] truncate text-[16px] text-ink-2">{parts.length > 1 ? parts[part]?.title : "Two voices, one lesson"}</p>
        <div className="mt-3">{controls}</div>
        {list && <div className="-mx-3 mt-6">{list}</div>}
        {more}
      </div>
      <div className="flex min-h-0 flex-col max-lg:max-h-[60dvh]">{script}</div>
    </section>
  );
}
