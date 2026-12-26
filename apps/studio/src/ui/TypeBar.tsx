import { ArrowUp02Icon } from "@hugeicons/core-free-icons";
import { useEffect, useRef } from "react";
import { Icon } from "./Icon";

export function TypeBar({ start, onSend, onClose }: { start: string; onSend: (text: string) => void; onClose: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const el = input.current!;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);
  return (
    <form className="flex w-[min(38rem,92vw)] items-center rounded-full border-[1.5px] border-line bg-raised py-1 pr-1 pl-5 transition-colors duration-150 focus-within:border-ink-2"
      onSubmit={(e) => { e.preventDefault(); const text = input.current!.value.trim(); if (text) onSend(text); }}>
      <input ref={input} defaultValue={start} aria-label="Your question" placeholder="What do you want to understand?" enterKeyHint="send" autoComplete="off" maxLength={2000}
        onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}
        className="h-11 min-w-0 flex-1 bg-transparent text-[19px] outline-none placeholder:text-ink-2" />
      <button type="submit" aria-label="Send" className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-ground"><Icon icon={ArrowUp02Icon} /></button>
    </form>
  );
}
