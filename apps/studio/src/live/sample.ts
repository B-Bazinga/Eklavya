import { BulbulVoice, LANGUAGES, personaOf, wavHead, type PersonaId } from "@eklavya/engine";
import { settings } from "./settings";

const heard = new Map<PersonaId, Blob>();
let now: { audio: HTMLAudioElement; stop: AbortController } | null = null;

export function endSample() { now?.stop.abort(); now?.audio.pause(); now = null; }

/** Lets the student hear a teacher before choosing. Each is recorded once while the app is open. Ends when the voice has ended. */
export async function playSample(id: PersonaId): Promise<void> {
  endSample();
  const me = { audio: new Audio(), stop: new AbortController() };
  now = me;
  let sound = heard.get(id);
  if (!sound) {
    const p = personaOf(id);
    const voice = new BulbulVoice(() => settings.route());
    voice.speaker = LANGUAGES["en-IN"][p.voice];
    voice.pace = settings.pace * p.pace;
    const parts: Int16Array<ArrayBuffer>[] = [];
    try { await voice.speak(p.sample, (s) => parts.push(Int16Array.from(s, (v) => Math.max(-1, Math.min(1, v)) * 32767)), me.stop.signal); } finally { voice.close(); }
    if (me.stop.signal.aborted) return;
    if (!parts.length) throw new Error("No sound");
    sound = new Blob([wavHead(parts.reduce((n, p) => n + p.length, 0), voice.rate), ...parts], { type: "audio/wav" });
    heard.set(id, sound);
  }
  me.audio.src = URL.createObjectURL(sound);
  await new Promise<void>((done) => { me.audio.onended = me.audio.onpause = me.audio.onerror = () => done(); me.audio.play().catch(() => done()); });
  URL.revokeObjectURL(me.audio.src);
}
