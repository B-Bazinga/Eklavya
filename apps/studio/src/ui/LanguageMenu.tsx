import { Tick02Icon } from "@hugeicons/core-free-icons";
import { LANGUAGES, type Language } from "@eklavya/engine";
import { useRef } from "react";
import { Icon } from "./Icon";

/** The language of the teacher. By itself it follows the student. */
export function LanguageMenu({ value, onChange }: { value: Language | null; onChange: (l: Language | null) => void }) {
  const menu = useRef<HTMLDivElement>(null);
  const choose = (l: Language | null) => { onChange(l); menu.current?.hidePopover(); };
  const row = (l: Language | null, name: string, note: string) => (
    <button key={note} type="button" role="menuitemradio" aria-checked={value === l} onClick={() => choose(l)}
      className="flex h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-[17px] transition-colors duration-150 hover:bg-line/60">
      <span className="flex-1">{name}</span>
      <span className="text-[15px] text-ink-2">{note !== name && note}</span>
      <span className="w-5">{value === l && <Icon icon={Tick02Icon} size={20} />}</span>
    </button>
  );
  return (
    <>
      <button type="button" popoverTarget="languages" className="h-9 shrink-0 rounded-lg px-3 text-[15px] font-medium transition-colors duration-150 [anchor-name:--languages] hover:bg-line/70">{value ? LANGUAGES[value].name : <><span className="max-sm:hidden">Your language</span><span className="sm:hidden">Auto</span></>}</button>
      <div ref={menu} id="languages" popover="auto" role="menu" aria-label="Language"
        className="fixed inset-auto top-[calc(anchor(bottom)+8px)] right-[anchor(right)] [position-anchor:--languages] m-0 max-h-[calc(100dvh-7rem)] w-72 overflow-y-auto rounded-2xl border-[1.5px] border-line bg-raised p-1.5 text-ink shadow-[0_12px_40px_rgb(0_0_0/0.12)]">
        {row(null, "Your language", "as you ask")}
        {(Object.keys(LANGUAGES) as Language[]).map((l) => row(l, LANGUAGES[l].name, LANGUAGES[l].english))}
      </div>
    </>
  );
}
