import { ArrowUp02Icon, Cancel01Icon, FileUploadIcon, Mic01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { useEffect, useReducer, useRef, useState } from "react";
import type { Dictation } from "../live/dictation";
import type { RoomState } from "../live/classroom";
import { frames } from "./frames";
import { Icon } from "./Icon";
import { FileCard } from "./Upload";

type Props = { start: string; /** On the first page the field is always there and waits. */ waits?: boolean; material: RoomState["material"]; reading: RoomState["reading"]; dictation: Dictation; /** The teacher is listening already. */ heard?: boolean; onSend: (text: string) => void; onClose: () => void; onFile: () => void; onDrop: () => void };

/** The loudness of the last seconds, running from right to left. */
function Wave({ level }: { level: () => number }) {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const last = Array<number>(28).fill(0);
    let then = 0;
    return frames(() => {
      if (performance.now() - then < 70) return;
      then = performance.now();
      last.push(level());
      last.shift();
      box.current?.querySelectorAll<HTMLElement>("i").forEach((el, i) => { el.style.transform = `scaleY(${0.12 + 0.88 * last[i]!})`; });
    });
  }, [level]);
  return <span ref={box} aria-hidden className="flex h-6 shrink-0 items-center gap-[2.5px] text-peacock max-sm:hidden">{Array.from({ length: 28 }, (_, i) => <i key={i} className="h-full w-[2.5px] rounded-full bg-current" style={{ transform: "scaleY(.12)" }} />)}</span>;
}

/** The question field. One can type into it, or say it and see it written. */
export function TypeBar({ start, waits, material, reading, dictation, heard, onSend, onClose, onFile, onDrop }: Props) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(start);
  const [, again] = useReducer((n: number) => n + 1, 0);
  /** What stood in the field before one began to speak. */
  const before = useRef("");
  useEffect(() => dictation.subscribe(again), [dictation]);
  useEffect(() => () => dictation.cancel(), [dictation]);
  useEffect(() => {
    if (waits) return;
    const el = input.current!;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [waits]);
  const { on, ending } = dictation;
  const shown = on ? [before.current, dictation.text].filter(Boolean).join(" ") : text;
  // As high as the text, up to six lines.
  useEffect(() => { const el = input.current!; el.style.height = "0"; el.style.height = `${Math.min(168, Math.max(44, el.scrollHeight))}px`; el.scrollTop = el.scrollHeight; }, [shown]);

  const speak = () => { before.current = text.trim(); void dictation.start(); };
  const finish = async (send: boolean) => {
    const said = await dictation.stop();
    const all = [before.current, said].filter(Boolean).join(" ");
    setText(all);
    if (send && all.trim()) return onSend(all.trim());
    requestAnimationFrame(() => { const el = input.current; el?.focus(); el?.setSelectionRange(all.length, all.length); });
  };
  const send = () => {
    if (on) return void finish(true);
    const t = text.trim() || (material || reading ? "Teach me this." : "");
    if (t) onSend(t);
  };
  const round = "grid size-11 shrink-0 place-items-center rounded-full transition-colors duration-150 hover:bg-line/70 disabled:opacity-40";
  return (
    <div className="w-[min(40rem,calc(100vw-2.5rem))] max-w-full">
      {(reading || material) && <div className="mb-2"><FileCard reading={reading} material={material} onDrop={onDrop} onTeach={waits || reading ? () => onSend("Teach me this.") : undefined} /></div>}
      <form className={`flex items-end rounded-[1.65rem] border-[1.5px] bg-raised p-1 transition-colors duration-150 ${on ? "border-peacock" : "border-line focus-within:border-ink-2"}`} onSubmit={(e) => { e.preventDefault(); send(); }}>
        {on ? <button type="button" aria-label="Throw it away" title="Throw it away" onClick={() => dictation.cancel()} className={round}><Icon icon={Cancel01Icon} /></button>
          : <button type="button" aria-label="Upload a chapter, a paper or a photo" title="Upload a chapter, a paper or a photo" onClick={onFile} className={round}><Icon icon={FileUploadIcon} /></button>}
        <textarea ref={input} rows={1} value={shown} readOnly={on} onChange={(e) => setText(e.target.value)} aria-label="Your question" aria-live={on ? "polite" : undefined} placeholder={on ? "Speak, in any language" : reading ? "Teach me this. You can begin while I read it" : material ? "What do you want to know from it?" : "What do you want to understand?"} enterKeyHint="send" autoComplete="off" maxLength={2000}
          onKeyDown={(e) => { if (e.key === "Escape") { if (on) { e.stopPropagation(); dictation.cancel(); } else onClose(); } if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
          className="min-w-0 flex-1 resize-none bg-transparent px-1.5 py-2 text-[18px] leading-[28px] outline-none [scrollbar-width:thin] placeholder:text-ink-2 max-sm:text-[17px]" />
        {on ? <span className="flex h-11 items-center gap-2 pl-2"><Wave level={dictation.level} /><button type="button" disabled={ending} aria-label="Done, let me read it" title="Done, let me read it" onClick={() => void finish(false)} className={round}><Icon icon={Tick02Icon} /></button></span>
          : !heard && <button type="button" data-do="dictate" aria-label="Say it instead of typing" title="Say it instead of typing" onClick={speak} className={round}><Icon icon={Mic01Icon} /></button>}
        <button type="submit" disabled={ending} aria-label="Send" title="Send" className="ml-0.5 grid size-11 shrink-0 place-items-center rounded-full bg-ink text-ground disabled:opacity-40"><Icon icon={ArrowUp02Icon} /></button>
      </form>
    </div>
  );
}
