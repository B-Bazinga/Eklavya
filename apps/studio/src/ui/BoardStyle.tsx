import { NoteEditIcon } from "@hugeicons/core-free-icons";
import type { BoardStyle, BoardWords, NoteStyle } from "@eklavya/engine";
import { USUAL } from "@eklavya/engine";
import { useState, type ReactNode } from "react";
import { Icon, pill, strong } from "./Icon";

export const NOTES: [NoteStyle, string, string][] = [["points", "Key points", "Short lines beside the drawings"], ["full", "Full sentences", "To copy into your exercise book"], ["exam", "For an exam", "Definitions, formulas, what is asked"]];
export const WORDS: [BoardWords, string, string][] = [["mix", "Mixed", "Names in English, the rest in your language"], ["english", "English", "I speak your language and write in English"], ["voice", "Your language", "The same as I speak"]];

/** What each kind of notes looks like, in a few lines. */
const LOOKS: Record<NoteStyle, ReactNode> = {
  points: <path d="M4 9h7M16 9c12-2 22 1 34 0M4 22h7M16 22c9-1 16 1 26 0M4 35h7M16 35c11-2 18 1 30 0" />,
  full: <path d="M4 7c16-2 32 1 50 0M4 16c18 1 30-1 48 0M4 25c14-2 34 1 50 0M4 34c10 1 20-1 30 0" />,
  exam: <path d="M5 6h48v13H5zM11 13c10-2 22 1 34 0M4 28h7M16 28c9-1 16 1 26 0M4 37l3 3 6-7M18 37c9-1 14 1 22 0" />,
};

/** What sort of notes the student wants, and in which language. */
export function BoardChoice({ value, onChange }: { value: BoardStyle; onChange: (b: BoardStyle) => void }) {
  return (
    <div className="grid gap-5">
      <div role="radiogroup" aria-label="Kind of notes" className="grid grid-cols-3 gap-2">
        {NOTES.map(([v, name, note]) => (
          <button key={v} type="button" role="radio" aria-checked={value.notes === v} onClick={() => onChange({ ...value, notes: v })}
            className={`rounded-2xl border-[1.5px] p-3 text-left transition-colors duration-150 ${value.notes === v ? "border-ink outline-1 outline-ink" : "border-line hover:border-ink-2"}`}>
            <svg aria-hidden viewBox="0 0 58 42" className={`h-10 ${value.notes === v ? "text-peacock" : "text-ink-2"}`} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">{LOOKS[v]}</svg>
            <span className="mt-2 block text-[16px] leading-[1.25] font-medium">{name}</span><span className="mt-0.5 block text-[14px] leading-[1.35] text-ink-2 max-sm:hidden">{note}</span>
          </button>
        ))}
      </div>
      <div>
        <p className="text-[15px] text-ink-2">Written in</p>
        <div role="radiogroup" aria-label="Language of the board" className="mt-1.5 flex w-full rounded-full border-[1.5px] border-line p-0.5">
          {WORDS.map(([v, name]) => <button key={v} type="button" role="radio" aria-checked={value.words === v} onClick={() => onChange({ ...value, words: v })} className={`h-10 flex-1 rounded-full px-2 text-[16px] whitespace-nowrap transition-colors duration-150 ${value.words === v ? "bg-ink font-medium text-ground" : "text-ink-2 hover:text-ink"}`}>{name}</button>)}
        </div>
        <p className="mt-2 text-[15px] text-ink-2">{WORDS.find(([v]) => v === value.words)![2]}.</p>
      </div>
    </div>
  );
}

const nameOf = (b: BoardStyle) => NOTES.find(([v]) => v === b.notes)![1];

export function BoardMenu({ value, onChange, short }: { value: BoardStyle | null; onChange: (b: BoardStyle) => void; /** Only the pictogram. */ short?: boolean }) {
  const now = value ?? USUAL;
  return (
    <>
      <button type="button" popoverTarget="notes-style" aria-label={`Notes: ${nameOf(now)}`} title="How your notes are written" className={short ? "grid size-11 place-items-center rounded-full transition-colors duration-150 [anchor-name:--notes-style] hover:bg-line/70" : `${pill} gap-2 [anchor-name:--notes-style]`}><Icon icon={NoteEditIcon} size={short ? 22 : 19} />{!short && `Notes: ${nameOf(now).toLowerCase()}`}</button>
      <div id="notes-style" popover="auto" role="dialog" aria-label="Your notes"
        className={`fixed inset-auto m-0 w-[min(27rem,calc(100vw-1.5rem))] rounded-3xl border-[1.5px] border-line bg-raised p-5 text-ink shadow-[0_12px_40px_rgb(0_0_0/0.12)] [position-anchor:--notes-style] top-[calc(anchor(bottom)+8px)] ${short ? "right-[anchor(right)] max-sm:right-3" : "left-[anchor(center)] -translate-x-1/2 [position-try-fallbacks:flip-block]"}`}>
        <h2 className="mb-4 text-[19px] leading-[1.3] font-semibold">How should I write your notes?</h2>
        <BoardChoice value={now} onChange={onChange} />
      </div>
    </>
  );
}

/** Asked in the first lesson, when it is the student's turn. Nobody has to answer. */
export function AskBoard({ onDone }: { onDone: (b: BoardStyle) => void }) {
  const [value, setValue] = useState(USUAL);
  return (
    <section aria-label="Your notes" className="w-[min(27rem,calc(100vw-1.5rem))] rounded-3xl border-[1.5px] border-line bg-raised p-5 shadow-[0_18px_60px_rgb(0_0_0/0.10)]">
      <h2 className="text-[19px] leading-[1.3] font-semibold">How should I write your notes?</h2>
      <p className="mt-1 mb-4 text-[15px] leading-[1.45] text-ink-2">You can answer first, or change this at any time.</p>
      <BoardChoice value={value} onChange={setValue} />
      <button type="button" className={`${strong} mt-5 w-full justify-center`} onClick={() => onDone(value)}>Write them like this</button>
    </section>
  );
}
