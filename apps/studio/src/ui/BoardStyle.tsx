import type { BoardLook, BoardStyle, BoardWords, NoteStyle } from "@eklavya/engine";
import type { ReactNode } from "react";

export const NOTES: [NoteStyle, string, string][] = [["points", "Key points", "Short lines beside the drawings"], ["full", "Full sentences", "To copy into your exercise book"], ["exam", "For an exam", "Definitions, formulas, what is asked"]];
export const WORDS: [BoardWords, string, string][] = [["mix", "Mixed", "Names in English, the rest in your language"], ["english", "English", "I speak your language and write in English"], ["voice", "Your language", "The same as I speak"]];

const MIX: [BoardLook, string, string, ReactNode][] = [
  ["pictures", "Mostly pictures", "Diagrams, photos and figures lead", <path key="p" d="M4 5h22v15H4zM32 5h22v15H32zM4 26h22v12H4zM35 28h16M35 34h11" />],
  ["balanced", "A mix", "Pictures and text take turns", <path key="b" d="M4 5h24v17H4zM35 7h18M35 13h14M35 19h17M4 29h48M4 35h38" />],
  ["words", "Mostly text", "More to read, fewer drawings", <path key="w" d="M4 6h26M4 12h23M4 18h26M4 24h48M4 30h45M4 36h34M38 5h15v13H38z" />],
];

/** What each kind of notes looks like, in a few lines. */
const LOOKS: Record<NoteStyle, ReactNode> = {
  points: <path d="M4 9h7M16 9c12-2 22 1 34 0M4 22h7M16 22c9-1 16 1 26 0M4 35h7M16 35c11-2 18 1 30 0" />,
  full: <path d="M4 7c16-2 32 1 50 0M4 16c18 1 30-1 48 0M4 25c14-2 34 1 50 0M4 34c10 1 20-1 30 0" />,
  exam: <path d="M5 6h48v13H5zM11 13c10-2 22 1 34 0M4 28h7M16 28c9-1 16 1 26 0M4 37l3 3 6-7M18 37c9-1 14 1 22 0" />,
};

/** One of three, each with a small picture of what it means. */
function Tiles<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string, string, ReactNode])[]; onChange: (v: T) => void }) {
  return (
    <div>
      <p className="mb-1.5 text-[15px] text-ink-2">{label}</p>
      <div role="radiogroup" aria-label={label} className="grid grid-cols-3 gap-2">
        {options.map(([v, name, note, picture]) => (
          <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}
            className={`rounded-2xl border-[1.5px] p-3 text-left transition-colors duration-150 ${value === v ? "border-ink outline-1 outline-ink" : "border-line hover:border-ink-2"}`}>
            <svg aria-hidden viewBox="0 0 58 42" className={`h-10 ${value === v ? "text-peacock" : "text-ink-2"}`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">{picture}</svg>
            <span className="mt-2 block text-[16px] leading-[1.25] font-medium">{name}</span><span className="mt-0.5 block text-[14px] leading-[1.35] text-ink-2 max-sm:hidden">{note}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** What sort of notes the student wants, and in which language. */
export function BoardChoice({ value, onChange }: { value: BoardStyle; onChange: (b: BoardStyle) => void }) {
  return (
    <div className="grid gap-5">
      <Tiles label="Pictures or text" value={value.look ?? "balanced"} options={MIX} onChange={(look) => onChange({ ...value, look })} />
      <Tiles label="Kind of notes" value={value.notes} options={NOTES.map(([v, name, note]) => [v, name, note, LOOKS[v]] as const)} onChange={(notes) => onChange({ ...value, notes })} />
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
