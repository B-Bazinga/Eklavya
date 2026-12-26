import type { Notice as Kind } from "../live/classroom";

const TEXT: Record<Kind, string> = {
  key: "Sarvam did not accept the key. Check it, then ask again.",
  credit: "The Sarvam credit is used up. Add credit, then ask again.",
  busy: "Sarvam is not answering right now. Ask again in a moment.",
  network: "No connection to Sarvam. Check your internet, then ask again.",
  refused: "That did not work. Try asking in another way.",
  microphone: "The microphone is blocked. Allow it for this page, or type.",
  voice: "The voice stopped working. The lesson goes on in writing.",
};

export const Notice = ({ kind }: { kind: Kind | null }) =>
  kind && <p role="alert" className="max-w-[92vw] rounded-xl bg-ground px-3 py-1 text-center text-[17px] text-sindoor">{TEXT[kind]}</p>;
