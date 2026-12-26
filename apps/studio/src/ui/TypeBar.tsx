import { ArrowUp02Icon, Attachment01Icon, Cancel01Icon } from "@hugeicons/core-free-icons";
import { useEffect, useRef } from "react";
import type { RoomState } from "../live/classroom";
import { Icon } from "./Icon";

type Props = { start: string; /** On the first page the field is always there and waits. */ waits?: boolean; material: RoomState["material"]; reading: RoomState["reading"]; onSend: (text: string) => void; onClose: () => void; onFile: () => void; onDrop: () => void };

export function TypeBar({ start, waits, material, reading, onSend, onClose, onFile, onDrop }: Props) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (waits) return;
    const el = input.current!;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [waits]);
  return (
    <div className="w-[min(38rem,calc(100vw-2.5rem))] max-w-full">
      {(reading || material) && (
        <p role="status" className="mb-1.5 flex items-center gap-2 pl-5 text-[16px]">
          <span className="truncate font-medium">{reading?.name ?? material!.name}</span>
          <span className="shrink-0 text-ink-2">{reading ? (reading.all ? `reading page ${Math.max(1, reading.done)} of ${reading.all}` : "opening") : `${material!.pages} ${material!.pages === 1 ? "page" : "pages"}`}</span>
          <button type="button" aria-label="Remove the file" onClick={onDrop} className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-line/70"><Icon icon={Cancel01Icon} size={17} /></button>
        </p>
      )}
      <form className="flex items-center rounded-full border-[1.5px] border-line bg-raised p-1 transition-colors duration-150 focus-within:border-ink-2"
        onSubmit={(e) => { e.preventDefault(); const text = input.current!.value.trim() || (material || reading ? "Teach me this." : ""); if (text) onSend(text); }}>
        <button type="button" aria-label="Add a book, a paper or a photo" title="Add a book, a paper or a photo" onClick={onFile} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-line/70"><Icon icon={Attachment01Icon} /></button>
        <input ref={input} defaultValue={start} aria-label="Your question" placeholder={reading ? "Teach me this. You can begin while I read it" : material ? "What do you want to know from it?" : "What do you want to understand?"} enterKeyHint="send" autoComplete="off" maxLength={2000}
          onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}
          className="h-11 min-w-0 flex-1 bg-transparent px-1 text-[19px] text-ellipsis outline-none placeholder:text-ink-2 max-sm:text-[17px]" />
        <button type="submit" aria-label="Send" className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-ground"><Icon icon={ArrowUp02Icon} /></button>
      </form>
    </div>
  );
}
