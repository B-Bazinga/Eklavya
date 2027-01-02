import type { Classroom } from "../live/classroom";
import { journal } from "../live/journal";
import { settings } from "../live/settings";
import { store, type Film, type Lesson } from "../live/store";

const SINCE = "films-since";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** When the person did something last. Nobody waits for a recording that nobody watches. */
let touched = 0;
for (const e of ["pointerdown", "keydown", "wheel", "drop"]) addEventListener(e, () => { touched = performance.now(); }, { capture: true, passive: true });
const lastOf = (l: Lesson) => l.beats.at(-1)?.id ?? 0;

/**
 * The recordings of the classes. One after the other is made in the
 * background, and never while a teacher is talking.
 */
class Films {
  all: Film[] = [];
  now: { id: string; p: number } | null = null;
  failed = new Set<string>();
  version = 0;
  private queue: string[] = [];
  private stop: AbortController | null = null;
  private room: Classroom | null = null;
  private listeners = new Set<() => void>();

  subscribe = (f: () => void) => { this.listeners.add(f); return () => void this.listeners.delete(f); };
  snapshot = () => this.version;
  private changed() { this.version++; this.listeners.forEach((f) => f()); }

  of(id: string) { return this.all.find((f) => f.id === id); }
  waits(id: string) { return this.queue.includes(id); }
  /** The lesson went on after it was recorded. */
  isOld(l: Lesson) { const f = this.of(l.id); return !!f && f.upTo < lastOf(l); }

  /** Call once. From the first time on every class is recorded. */
  async begin(room: Classroom) {
    this.room = room;
    if (!localStorage.getItem(SINCE)) localStorage.setItem(SINCE, String(Date.now()));
    await this.read();
    // Whatever was cut short the last time is made now. The app itself comes first.
    setTimeout(() => void this.catchUp(), 6000);
  }
  async read() { this.all = await store.films().catch(() => []); this.changed(); }

  /** Records every class that has none yet, or went on since. */
  async catchUp() {
    if (!settings.films) return;
    const since = Number(localStorage.getItem(SINCE));
    for (const l of await store.lessons().catch(() => [])) {
      const old = this.of(l.id);
      const spoken = l.beats.filter((b) => b.by === "teacher" && b.say).length;
      if (!l.example && l.updated >= since && spoken >= 4 && l.id !== this.room?.lesson?.id && !this.failed.has(l.id) && (!old || old.upTo < lastOf(l))) this.make(l.id);
    }
  }

  make(id: string) {
    this.failed.delete(id);
    if (this.now?.id !== id && !this.queue.includes(id)) this.queue.push(id);
    this.changed();
    void this.work();
  }

  private async work() {
    if (this.stop) return;
    const stop = (this.stop = new AbortController());
    for (let id = this.queue.shift(); id && !stop.signal.aborted; id = this.queue.shift()) {
      this.now = { id, p: 0 };
      this.changed();
      const began = performance.now();
      try {
        const lesson = await store.lesson(id);
        if (!lesson) continue;
        const [{ filmLesson }, { aboutFile, tagsOf }] = await Promise.all([import("./film"), import("../live/about")]);
        const { film, video } = await filmLesson(lesson, {
          signal: stop.signal, tags: tagsOf(await aboutFile(lesson, "recording")),
          onProgress: (p) => { if (this.now && p - this.now.p > 0.01) { this.now = { id: id!, p }; this.changed(); } },
          rest: async () => { while (!stop.signal.aborted && (this.room?.conductor.busy || this.room?.state.reading || this.room?.state.orb === "thinking" || performance.now() - touched < 2500)) await sleep(500); },
        });
        // It may have been deleted meanwhile.
        if (await store.lesson(id)) await store.saveFilm(film, video);
        journal("recording", { seconds: Math.round(film.seconds), took: Math.round((performance.now() - began) / 1000), mb: Math.round(film.size / 1e5) / 10 });
      } catch (e) {
        if (!stop.signal.aborted) { this.failed.add(id); journal("recording failed", { error: String(e) }); }
      }
      this.now = null;
      await this.read();
    }
    this.now = null;
    if (this.stop === stop) this.stop = null;
    this.changed();
  }

  async remove(id: string) { await store.removeFilm(id); await this.read(); }
  /** For when everything is deleted. */
  end() { this.stop?.abort(); this.stop = null; this.queue = []; this.now = null; this.all = []; this.changed(); }
}

export const films = new Films();
