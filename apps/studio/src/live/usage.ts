import type { Metered, Spending } from "@eklavya/engine";
import { journal } from "./journal";

/** What the app has asked of Sarvam on this device. Sarvam has no address that tells the credit of a key, so it is counted here. */
type Day = Partial<Record<Spending, number>>;
type Kept = { days: Record<string, Day>; total: number; /** What the student read at Sarvam, and what had been spent here by then. */ credit?: { rupees: number; at: number; total: number } };
const NAME = "usage";
export const LOW = 10;
const sum = (d: Day | undefined) => Object.values(d ?? {}).reduce((a, b) => a + b, 0);
const day = (back = 0) => { const d = new Date(); d.setDate(d.getDate() - back); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

class Usage {
  private kept: Kept = this.read();
  private later: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<() => void>();
  /** Called once when the credit gets low. */
  onLow: (() => void) | null = null;
  private warned = false;

  constructor() {
    addEventListener("pagehide", () => this.write());
    // Another window of Eklavya counts too.
    addEventListener("storage", (e) => { if (e.key === NAME && !this.later) { this.kept = this.read(); this.tell(); } });
  }

  private read(): Kept {
    try { const k = JSON.parse(localStorage.getItem(NAME) ?? "") as Kept; if (k.days && Number.isFinite(k.total)) return k; } catch { /* Nothing was counted yet. */ }
    return { days: {}, total: 0 };
  }
  private write() {
    if (!this.later) return;
    clearTimeout(this.later);
    this.later = undefined;
    for (const old of Object.keys(this.kept.days).sort().slice(0, -60)) delete this.kept.days[old];
    try { localStorage.setItem(NAME, JSON.stringify(this.kept)); } catch { /* The disk is full, and that is told elsewhere. */ }
    this.tell();
  }
  private tell() { this.listeners.forEach((f) => f()); }
  private soon() { this.later ??= setTimeout(() => this.write(), 800); }

  meter = (m: Metered) => {
    if (m.kind !== "hear" || m.status !== undefined) journal("sarvam", { call: m.what, ms: m.ms, rupees: Number(m.rupees.toFixed(4)), ...(m.status !== undefined && { status: m.status }) });
    // Sarvam itself says that nothing is left.
    if (m.status === 402 && this.kept.credit) { this.kept.credit = { rupees: 0, at: Date.now(), total: this.kept.total }; this.soon(); }
    if (!m.rupees) return;
    const today = (this.kept.days[day()] ??= {});
    today[m.kind] = (today[m.kind] ?? 0) + m.rupees;
    this.kept.total += m.rupees;
    this.soon();
    const { left } = this;
    if (left !== null && left < LOW && !this.warned) { this.warned = true; this.onLow?.(); }
  };

  subscribe = (f: () => void) => { this.listeners.add(f); return () => void this.listeners.delete(f); };

  /** What should be left of the credit, or null when nobody said how much there was. */
  get left() { const c = this.kept.credit; return c ? Math.max(0, c.rupees - (this.kept.total - c.total)) : null; }
  get credit() { return this.kept.credit ?? null; }
  /** The same in whole percent. */
  get share() { const c = this.kept.credit; return c ? (c.rupees ? Math.min(100, Math.round((this.left! / c.rupees) * 100)) : 0) : null; }
  setCredit(rupees: number | null) {
    if (rupees === null) delete this.kept.credit;
    else this.kept.credit = { rupees, at: Date.now(), total: this.kept.total };
    this.warned = false;
    this.soon();
    this.write();
  }
  get today() { return sum(this.kept.days[day()]); }
  get total() { return this.kept.total; }
  /** The last days, oldest first. */
  days(n: number) { return Array.from({ length: n }, (_, i) => { const name = day(n - 1 - i); return { name, rupees: sum(this.kept.days[name]) }; }); }
  /** What the last days went to, largest first. */
  kinds(n: number) {
    const all: Day = {};
    for (let i = 0; i < n; i++) for (const [k, v] of Object.entries(this.kept.days[day(i)] ?? {}) as [Spending, number][]) all[k] = (all[k] ?? 0) + v;
    return (Object.entries(all) as [Spending, number][]).sort((a, b) => b[1] - a[1]);
  }
}
export const usage = new Usage();
