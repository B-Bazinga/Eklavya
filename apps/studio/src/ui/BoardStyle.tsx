import type { BoardStyle, BoardWords, NoteStyle } from "@eklavya/engine";
import type { ReactNode } from "react";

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
