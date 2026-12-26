import type { Notice as Kind } from "../live/classroom";
import { settings } from "../live/settings";

const TEXT: Record<Kind, string> = {
  key: "Sarvam did not accept the key. Check it, then ask again.",
  credit: "The Sarvam credit is used up. Add credit, then ask again.",
  demo: "The free lessons for today are used up. Add your own key to go on.",
  busy: "Sarvam is not answering right now. Ask again in a moment.",
  network: "No connection to Sarvam. Check your internet, then ask again.",
  refused: "That did not work. Try it in another way.",
  microphone: "I can't hear you. Allow the microphone for this page, or type.",
  voice: "The voice stopped working. The lesson goes on in writing.",
  file: "I can read PDFs, photos of pages, and text files.",
  large: "On the website a file can have 4 MB. Use the Windows app for bigger ones, or bring only the chapter.",
  storage: "This lesson could not be stored. Your disk may be full.",
};

export function Notice({ kind, onKey }: { kind: Kind | null; onKey: () => void }) {
  return kind && (
    <p role="alert" className="max-w-[92vw] rounded-xl bg-ground px-3 py-1 text-center text-[17px] text-sindoor">
      {kind === "key" && !settings.hasOwnKey ? "Eklavya needs a key from Sarvam before it can teach." : TEXT[kind]}{" "}
      {(kind === "key" || kind === "demo" || kind === "credit") && <button type="button" onClick={onKey} className="border-b-[1.5px] border-sindoor font-medium">Open settings</button>}
    </p>
  );
}
