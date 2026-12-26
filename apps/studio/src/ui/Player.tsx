import { Backward01Icon, Download04Icon, Forward01Icon, PauseIcon, PlayIcon } from "@hugeicons/core-free-icons";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Bands } from "../live/bands";
import { frames } from "./frames";
import { Icon } from "./Icon";
import { Birds } from "./Birds";

export type Said = { who: "A" | "B"; text: string; at: number };
export const minutes = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** When each word of a line is spoken: long words take longer, and there is a breath after a comma or a full stop. */
function timed(line: Said, until: number) {
  const words = line.text.split(" ");
  const cost = words.map((w) => w.length + 1.5 + (/[.?!।]$/.test(w) ? 5 : /[,;:]$/.test(w) ? 3 : 0));
  const all = cost.reduce((a, c) => a + c, 0) - (/[.?!।]$/.test(words.at(-1)!) ? 5 : 0);
  let at = line.at;
  return words.map((word, i) => { const from = at; at += (cost[i]! / all) * (until - line.at - 0.22); return { word, from, to: at }; });
}

/** A podcast one can read along with, word by word. It knows nothing about where the sound comes from. */
export function Player({ lines, seconds, now, bands, shape, playing, onToggle, onJump, speed, onSpeed, onSave, lang, small, still }: {
  lines: Said[]; seconds: number; now: () => number; bands: (t: number) => Bands; /** Bars from 0 to 1 for the whole length. */ shape: number[]; playing: boolean; onToggle: () => void; onJump: (to: number) => void;
  speed?: number; onSpeed?: () => void; onSave?: () => void; lang: string; small?: boolean | undefined; /** Nothing here can be pressed. */ still?: boolean;
}) {
  const words = useMemo(() => lines.map((l, i) => timed(l, lines[i + 1]?.at ?? seconds)), [lines, seconds]);
  const [at, setAt] = useState(0);
  const text = useRef<HTMLOListElement>(null);
  const [second, setSecond] = useState(0);
  /** Somebody scrolls through the text, so it does not run away. */
  const reading = useRef(0);

  useEffect(() => {
    let line = -1;
    return frames(() => {
      const t = now();
      const i = Math.max(0, lines.findLastIndex((l) => l.at <= t + 0.05));
      if (i !== line) { line = i; setAt(i); }
      setSecond(Math.floor(t));
      const spoken = text.current?.children[i]?.querySelectorAll<HTMLElement>("[data-w]");
      spoken?.forEach((w, k) => { const { from, to } = words[i]![k]!; w.style.setProperty("--p", `${Math.round(Math.min(1, Math.max(0, (t - from) / (to - from))) * 100)}%`); });
    });
  }, [lines, words, seconds, now]);

  useEffect(() => {
    const [box, line] = [text.current, text.current?.children[at] as HTMLElement | undefined];
    if (!box || !line || Date.now() < reading.current) return;
    box.scrollTo({ top: line.offsetTop - box.clientHeight * 0.3, behavior: "smooth" });
  }, [at]);

  const round = "grid size-11 place-items-center rounded-full transition-colors duration-150 hover:bg-white/12";
  return (
    <section data-ground="land" aria-label="Podcast" className={`flex h-full min-h-0 flex-col bg-ground text-ink ${small ? "px-6 pb-5" : "px-[clamp(1.25rem,5vw,5rem)] pb-7"}`}>
      <div className={`mx-auto w-full shrink-0 ${small ? "max-w-[25rem] pt-5" : "max-w-[42rem] pt-3"}`}><Birds now={now} bands={bands} lines={lines} playing={playing} /></div>
      <ol ref={text} lang={lang} onWheel={() => { reading.current = Date.now() + 4000; }} onTouchMove={() => { reading.current = Date.now() + 4000; }}
        className={`relative mx-auto min-h-0 w-full flex-1 overflow-y-auto [mask-image:linear-gradient(transparent,black_14%,black_72%,transparent)] [scrollbar-width:none] ${small ? "max-w-[25rem] py-10" : "max-w-[46rem] py-16"}`}>
        {lines.map((l, i) => (
          <li key={i} className={`font-display transition-opacity duration-300 ${small ? "py-2 text-[25px] leading-[1.22]" : "py-3.5 text-[clamp(27px,3.2vw,42px)] leading-[1.18]"} ${i === at ? "" : i < at ? "opacity-35" : "opacity-55"} ${l.who === "B" ? "[--said:#ffd277]" : "[--said:#ffffff]"}`}>
            <button type="button" disabled={still} tabIndex={still ? -1 : 0} aria-current={i === at || undefined} onClick={() => { reading.current = 0; onJump(l.at); }} className="block w-full text-left text-balance disabled:cursor-default">
              {i === at ? words[i]!.map((w, k) => <span key={k} data-w className="bg-[linear-gradient(90deg,var(--said)_var(--p,0%),color-mix(in_srgb,var(--said)_42%,transparent)_var(--p,0%))] bg-clip-text text-transparent [box-decoration-break:clone]">{w.word} </span>) : <span className="text-[var(--said)]">{l.text}</span>}
            </button>
          </li>
        ))}
      </ol>
      <div className={`mx-auto w-full shrink-0 ${small ? "max-w-[25rem]" : "max-w-[46rem]"}`}>
        <div className="relative h-12">
          <div aria-hidden className={`flex h-full items-center gap-[2px] ${shape.length > 100 ? "max-sm:[&>:nth-child(even)]:hidden" : ""}`}>
            {shape.map((v, i) => <span key={i} className="min-w-px flex-1 rounded-full" style={{ height: `${Math.max(7, v * 100)}%`, background: "currentColor", opacity: (i + 0.5) / shape.length <= second / seconds ? 1 : 0.32 }} />)}
          </div>
          {!still && <input type="range" aria-label="Position" aria-valuetext={minutes(second)} min={0} max={seconds} step={0.1} value={Math.min(seconds, now())} onChange={(e) => onJump(Number(e.target.value))} className="absolute inset-0 size-full cursor-pointer opacity-0" />}
        </div>
        <div className="mt-2 flex items-center">
          <span className="w-16 text-[15px] text-ink-2 tabular-nums">{minutes(second)}</span>
          <div className="flex flex-1 items-center justify-center gap-2">
            <button type="button" disabled={still} aria-label="Back 10 seconds" title="Back 10 seconds" onClick={() => onJump(now() - 10)} className={round}><Icon icon={Backward01Icon} /></button>
            <button type="button" aria-label={playing ? "Pause" : "Play"} onClick={onToggle} className="grid size-15 place-items-center rounded-full bg-[#ffd277] text-[#14201d] transition-transform duration-150 hover:scale-105"><Icon icon={playing ? PauseIcon : PlayIcon} size={27} /></button>
            <button type="button" disabled={still} aria-label="Forward 10 seconds" title="Forward 10 seconds" onClick={() => onJump(now() + 10)} className={round}><Icon icon={Forward01Icon} /></button>
          </div>
          <span className="w-16 text-right text-[15px] text-ink-2 tabular-nums">{minutes(seconds)}</span>
        </div>
        {(onSpeed || onSave) && <div className="mt-1 flex items-center justify-between">
          {onSpeed && <button type="button" aria-label={`Speed ${speed}`} onClick={onSpeed} className="h-11 min-w-11 rounded-full text-left text-[16px] font-medium">{speed}×</button>}
          {onSave && <button type="button" aria-label="Download" title="Download" onClick={onSave} className={`${round} -mr-3`}><Icon icon={Download04Icon} /></button>}
        </div>}
      </div>
    </section>
  );
}
