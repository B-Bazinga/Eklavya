import { DIRECT, type Route } from "@eklavya/engine";

/** What the Windows app offers to the page. The key itself never comes back. */
type Desktop = { hasKey(): Promise<boolean>; setKey(key: string): Promise<boolean>; /** Calls back when the talk key was pressed anywhere in Windows. */ onTalk?(f: () => void): () => void };
declare global { interface Window { eklavya?: Desktop } }

export const desktop = window.eklavya ?? null;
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

  /** The Windows app and an own key go straight to Sarvam, the free demo through our gateway. */
  route(): Route {
    if (desktop) return { ...DIRECT };
    const { protocol, host, origin } = location;
    const gateway = { http: `${origin}/api/sarvam`, ws: `${protocol === "https:" ? "wss" : "ws"}://${host}/api/sarvam` };
    const key = localStorage.getItem(KEY);
    return key ? { ...DIRECT, key, files: gateway.http } : gateway;
  },
};
