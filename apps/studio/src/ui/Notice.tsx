import type { Notice as Kind } from "../live/classroom";
import { settings } from "../live/settings";

const TEXT: Record<Exclude<Kind, "long">, string> = {
  key: "Sarvam did not accept the key. Check it, then ask again.",
  credit: "The Sarvam credit is used up. Add credit, then ask again.",
  busy: "Sarvam is not answering right now. Ask again in a moment.",
  network: "No connection to Sarvam. Check your internet, then ask again.",
  refused: "That did not work. Try it in another way.",
  microphone: "I can't hear you. Allow the microphone for this page, or type.",
  voice: "The voice stopped working. The lesson goes on in writing.",
  file: "I can't open this kind of file. Bring a PDF, a Word, Excel or PowerPoint file, a photo or a text.",
  old: "This is an older Office file, or it has a password. Save it as .docx, .xlsx or .pptx without one, and bring it again.",
  photo: "I can't open this kind of picture. Save it as JPG or PNG, and bring it again.",
  empty: "I found nothing to read in this file.",
  cut: "This file is very long. I read the first part of it.",
  fault: "Something went wrong in Eklavya, not with your credit. Try it once more.",
  large: "One page of this file is too large. Bring a smaller scan.",
  limit: "This lesson has used about ₹60 of credit, so I stopped to ask.",
  low: "Less than ₹10 of your Sarvam credit is left.",
  storage: "This lesson could not be stored. Your disk may be full.",
};

export function Notice({ kind, onKey, onUsage, onAnyway }: { kind: Kind | null; onKey: () => void; onUsage?: () => void; onAnyway?: () => void }) {
  return kind && (
    <p role="alert" className="max-w-[92vw] rounded-xl bg-ground px-3 py-1 text-center text-[17px] text-sindoor">
      {kind === "key" && !settings.hasOwnKey ? "Eklavya needs a key from Sarvam before it can teach." : kind === "long" ? `I read the first ${settings.mostPages} pages. For the rest, bring the chapter you need.` : TEXT[kind]}{" "}
      {kind === "limit" && onAnyway && <button type="button" onClick={onAnyway} className="border-b-[1.5px] border-sindoor font-medium">Go on anyway</button>}
      {kind === "low" && onUsage && <button type="button" onClick={onUsage} className="border-b-[1.5px] border-sindoor font-medium">Show usage</button>}
      {(kind === "key" || kind === "credit") && <button type="button" onClick={onKey} className="border-b-[1.5px] border-sindoor font-medium">Open settings</button>}
    </p>
  );
}
