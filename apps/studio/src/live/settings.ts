import { DIRECT, SarvamError, USUAL, post, type BoardStyle, type Depth, type PersonaId, type Route, type SarvamTrouble as Trouble } from "@eklavya/engine";
import { desktop } from "./desktop";
import { usage } from "./usage";

export { desktop };
const KEY = "sarvam-key";
const EXA = "exa-key";
let onDesktop = false;
export type Ground = "paper" | "slate" | "auto";
export const PACES = [["Slower", 0.82], ["Normal", 0.95], ["Faster", 1.12]] as const;

export const settings = {
  /** Call before anything else. */
  async load() { if (desktop) onDesktop = await desktop.hasKey(); },
  get hasOwnKey() { return desktop ? onDesktop : !!localStorage.getItem(KEY); },
  async setKey(key: string) {
    const k = key.trim();
    if (desktop) onDesktop = await desktop.setKey(k);
    else if (k) localStorage.setItem(KEY, k);
    else localStorage.removeItem(KEY);
  },
  /** Asks Sarvam something very small. Answers with what is wrong, or null. */
  async check(): Promise<Trouble | null> {
    try { await post(this.route(), "/text-lid", { input: "Namaste" }, AbortSignal.timeout(8000)); return null; }
    catch (e) { return e instanceof SarvamError ? e.kind : "network"; }
  },
  /** A longer document is read up to here: every page costs half a rupee, and the free demo has 30 a day. */
  get mostPages() { return this.hasOwnKey ? 100 : 20; },

  /** Whether a video is kept of every class. */
  get films() { return localStorage.getItem("films") !== "no"; },
  setFilms(on: boolean) { on ? localStorage.removeItem("films") : localStorage.setItem("films", "no"); },

  /** What the student wrote about themselves: class, exam, interests. */
  get about() { return localStorage.getItem("about") ?? ""; },
  setAbout(text: string) { const t = text.trim().slice(0, 240); t ? localStorage.setItem("about", t) : localStorage.removeItem("about"); },

  /** How far the teacher goes into things, and whether the notes are written out. */
  get depth(): Depth { return (localStorage.getItem("depth") as Depth | null) ?? "deep"; },
  setDepth(d: Depth) { localStorage.setItem("depth", d); },

  /** How the board and the notes are written. Null until the student has chosen. */
  get chosenBoard(): BoardStyle | null { try { return JSON.parse(localStorage.getItem("board") ?? "null") as BoardStyle | null; } catch { return null; } },
  get board(): BoardStyle { return this.chosenBoard ?? USUAL; },
  setBoard(b: BoardStyle) { localStorage.setItem("board", JSON.stringify(b)); },

  /** Who teaches. */
  get persona(): PersonaId { return (localStorage.getItem("persona") as PersonaId | null) ?? "asha"; },
  setPersona(p: PersonaId) { localStorage.setItem("persona", p); },

  get exaKey() { return localStorage.getItem(EXA) || undefined; },
  setExaKey(key: string) { key.trim() ? localStorage.setItem(EXA, key.trim()) : localStorage.removeItem(EXA); },

  get ground(): Ground { return (localStorage.getItem("ground") as Ground | null) ?? "auto"; },
  setGround(g: Ground) { localStorage.setItem("ground", g); this.showGround(); },
  showGround() { document.documentElement.dataset.ground = this.ground === "auto" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "slate" : "paper") : this.ground; },

  /** How fast the teacher talks. */
  get pace() { return Number(localStorage.getItem("pace")) || 0.95; },
  setPace(p: number) { localStorage.setItem("pace", String(p)); },

  /** Whether real pictures are looked for. */
  get pictures() { return localStorage.getItem("pictures") !== "no"; },
  setPictures(on: boolean) { on ? localStorage.removeItem("pictures") : localStorage.setItem("pictures", "no"); },

  /** The Windows app asks through its shell, an own key goes straight to Sarvam, the free demo through our gateway. */
  route(): Route {
    const { meter } = usage;
    if (desktop) return { ...desktop.route, meter };
    const { protocol, host, origin } = location;
    const gateway = { http: `${origin}/api/sarvam`, ws: `${protocol === "https:" ? "wss" : "ws"}://${host}/api/sarvam` };
    const key = localStorage.getItem(KEY);
    return key ? { ...DIRECT, key, files: gateway.http, meter } : { ...gateway, meter };
  },
};
