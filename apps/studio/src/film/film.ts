import { Conductor, Layout, withParts, type Beat, type Mark } from "@eklavya/engine";
import type * as Media from "mediabunny";
import { BoardView, type View } from "../board/BoardView";
import { drawAll } from "../board/mermaid";
import { createMeasure, fontsReady } from "../board/measure";
import { given } from "../board/panels";
import { at, envelope, type Envelope } from "../live/envelope";
import { store, type Film, type Lesson } from "../live/store";
import { LOOKS, start as feather } from "../orb/Orb";
import { Pieces } from "./pieces";

const [W, H] = [1920, 1080];
const FPS = 24;
/** The hand moves in this many frames: every one of them needs a new picture of what it writes. */
const HAND = 2;
const RATE = 48_000;

/** Lets the page work between two frames. In a window that is seen, its next picture comes first; behind others there is none, and timers would be too slow. */
const breathe = () => new Promise<void>((resolve) => {
  if (document.visibilityState === "visible") {
    const on = () => { clearTimeout(late); setTimeout(resolve); }, late = setTimeout(() => { cancelAnimationFrame(frame); resolve(); }, 120), frame = requestAnimationFrame(on);
    return;
  }
  const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); resolve(); }; c.port2.postMessage(0);
});
const ease = (p: number) => (p < 0.5 ? 8 * p ** 4 : 1 - (-2 * p + 2) ** 4 / 2);

/** Sound that is being put together, until it goes into the video. */
class Track {
  private pieces: { from: number; samples: Float32Array; loud: Envelope }[] = [];
  private done = 0;
  constructor(private rate: number) {}
  add(samples: Float32Array, seconds: number) { this.pieces.push({ from: seconds, samples, loud: envelope(Int16Array.from(samples, (s) => s * 32767), this.rate) }); }
  bands(t: number) { const p = this.pieces.findLast((x) => t >= x.from && t < x.from + x.samples.length / this.rate); return at(p?.loud ?? null, p ? t - p.from : 0); }
  /** Everything up to a moment that has not been taken yet. */
  take(until: number): { data: Float32Array; at: number } | null {
    const [a, b] = [this.done, Math.round(until * RATE)];
    if (b <= a) return null;
    const data = new Float32Array(b - a);
    for (const { from, samples } of this.pieces) {
      const [first, last] = [Math.max(a, Math.ceil(from * RATE)), Math.min(b, Math.floor((from + samples.length / this.rate) * RATE))];
      for (let i = first; i < last; i++) {
        const s = (i / RATE - from) * this.rate, k = Math.floor(s);
        data[i - a]! += (samples[k] ?? 0) + ((samples[k + 1] ?? 0) - (samples[k] ?? 0)) * (s - k);
      }
    }
    this.done = b;
    this.pieces = this.pieces.filter((p) => p.from + p.samples.length / this.rate > until - 1);
    return { data, at: a / RATE };
  }
}

/** Breaks a sentence into lines that fit. */
function lines(g: CanvasRenderingContext2D, text: string, most: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && g.measureText(next).width > most) { out.push(line); line = word; } else line = next;
  }
  return line ? [...out, line] : out;
}

export type FilmJob = { signal: AbortSignal; /** From 0 to 1. */ onProgress: (p: number) => void; /** Waits while the computer is needed for something else. */ rest: () => Promise<void>; /** Words about the lesson for the file itself. */ tags: Media.MetadataTags };

/**
 * Plays a stored lesson once more, faster than it was, and films it: the board
 * as it was drawn, the feather, the voice, and what was said as subtitles.
 */
export async function filmLesson(lesson: Lesson, { signal, onProgress, rest, tags }: FilmJob): Promise<{ film: Film; video: Blob }> {
  const media = await import("mediabunny");
  const marks = lesson.beats.flatMap((b) => b.marks);
  const words = `${lesson.title} ${lesson.beats.map((b) => b.say).join(" ")} ${marks.map((m) => JSON.stringify(m)).join(" ")}`;
  const css = getComputedStyle(document.documentElement);
  const hand = css.getPropertyValue("--hand").replace(/var\(--indic\)/, css.getPropertyValue("--indic"));
  const ui = css.getPropertyValue("--ui").replace(/var\(--indic\)/, css.getPropertyValue("--indic"));
  await fontsReady();
  await Promise.all([hand, ui].flatMap((f) => [400, 600, 700].map((weight) => document.fonts.load(`${weight} 24px ${f}`, words).catch(() => []))));
  await drawAll(marks);
  const images = new Map<string, string>();
  for (const k of Object.keys(lesson.pictures ?? {})) {
    const src = given.get(`${lesson.id}/${k}`) ?? (await store.picture(`${lesson.id}/${k}`).catch(() => undefined));
    if (src) images.set(k, src);
  }

  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "board");
  svg.setAttribute("aria-hidden", "true");
  svg.style.cssText = `position:fixed;inset:auto;left:-${W + 200}px;top:0;width:${W}px;height:${H}px;pointer-events:none;contain:strict`;
  // A place of its own: the board moves the dots of what it stands in.
  const host = document.createElement("div");
  host.setAttribute("data-ground", document.documentElement.dataset.ground ?? "paper");
  host.append(svg);
  document.body.append(host);

  let t = 0;
  const track = new Track(store.rate);
  const view = new BoardView(svg, () => t);
  Object.assign(view.insets, { top: 104, right: 70, bottom: 196, left: 70 });
  let camera: { from: View; to: View; start: number; seconds: number } | null = null;
  const look = (to: View, seconds: number) => {
    if (seconds) { camera = { from: { ...view.view }, to, start: t, seconds }; return; }
    camera = null;
    Object.assign(view.view, to);
    svg.querySelector("g")!.setAttribute("transform", `translate(${to.x} ${to.y}) scale(${to.k})`);
  };
  view.onMove = look;
  view.look(view.sheet(0), 0);
  const pieces = new Pieces(view, svg, Math.min(1.5, view.view.k * 1.05));
  const layout = new Layout(createMeasure());
  for (const [id, m] of Object.entries(lesson.moves ?? {})) view.shift(id, m);
  const chapters: Film["chapters"] = [];
  let section = "";

  const put = (id: string, d: ReturnType<Layout["place"]> | false | undefined | "", seconds: number) => {
    if (!d) return;
    view.add(d, t, seconds, d.page === layout.pages - 1);
    view.loose(id, d.box);
    const m = lesson.moves?.[id];
    if (m) layout.shift(id, d.box, m);
  };
  const show = (mark: Mark, start: number, seconds: number) => {
    const d = layout.place(mark);
    if (!d) return;
    view.add(d, start, seconds);
    if (mark.kind === "panel") { section = mark.text; chapters.push({ title: mark.text, at: Math.max(0, start) }); }
    const sketch = lesson.sketches[mark.id];
    if (sketch) put(mark.id, layout.sketch(mark.id, sketch), 3);
    const [src, about] = [images.get(mark.id), lesson.pictures?.[mark.id]];
    if (src && about) put(mark.id, layout.picture(mark.id, { src, w: about.w, h: about.h, credit: about.credit }, about.close), 1.6);
  };

  // The conductor of the lessons conducts this one too, on a clock that stands still until everything is ready.
  let loading = 0;
  const keys = new Map(lesson.beats.map((b) => [b.say, `${lesson.id}/${b.id}`]));
  const student = new Set(lesson.beats.filter((b) => b.by === "student").map((b) => b.id));
  let said: { text: string; start: number; end: number; me: boolean } | null = null;
  let over = false;
  const conductor = new Conductor({ now: () => t, play: (samples, when) => track.add(samples, when), pause() {}, resume() {}, cut() {} }, {
    rate: store.rate,
    speak: async (text, give) => {
      loading++;
      try {
        const key = keys.get(text);
        const sound = key ? await store.sound(key).catch(() => null) : null;
        // What the student said is not kept as sound. It is shown as long as it takes to read it.
        give(sound?.length ? sound : new Float32Array(Math.round(store.rate * Math.min(5, 0.9 + text.length * 0.045))));
      } finally { loading--; }
    },
  }, {
    beat: (b, start) => { if (b.say) said = { text: b.say, start, end: Infinity, me: student.has(b.id) }; },
    beatEnd: (_, start, end) => { if (said?.start === start) said.end = end; },
    mark: show,
    done: () => { over = true; },
  });
  const all = new Map(withParts(marks).map((m) => [m.id, m]));
  const beats: Beat[] = lesson.beats.map((b) => ({ id: b.id, say: b.say, marks: b.marks.map((m) => all.get(m.id) ?? m) }));
  for (const b of beats) conductor.add(b);

  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [W, H];
  const g = canvas.getContext("2d", { alpha: false })!;
  const colours = getComputedStyle(svg);
  const [ground, ink, ink2, line, peacock] = ["ground", "ink", "ink-2", "line", "peacock"].map((v) => colours.getPropertyValue(`--${v}`).trim()) as [string, string, string, string, string];
  /** What does not change from one frame to the next. */
  const still = document.createElement("canvas");
  [still.width, still.height] = [W, H];
  const s = still.getContext("2d", { alpha: false })!;
  const dots = document.createElement("canvas");
  const eye = document.createElement("canvas");
  eye.width = eye.height = 150;
  const paintEye = feather(eye, true);
  let loud = 0;

  const format = new media.Mp4OutputFormat({ fastStart: "in-memory" });
  const target = new media.BufferTarget();
  const out = new media.Output({ format, target });
  const videoCodec = await media.getFirstEncodableVideoCodec(["avc", "vp9", "av1"], { width: W, height: H, bitrate: 800_000 });
  const audioCodec = await media.getFirstEncodableAudioCodec(["aac", "opus"], { numberOfChannels: 1, sampleRate: RATE, bitrate: 96_000 });
  if (!videoCodec || !audioCodec) throw new Error("This browser cannot make videos");
  const picture = new media.CanvasSource(canvas, { codec: videoCodec, bitrate: 800_000, keyFrameInterval: 4 });
  const sound = new media.AudioSampleSource({ codec: audioCodec, bitrate: 96_000 });
  out.addVideoTrack(picture, { frameRate: FPS });
  out.addAudioTrack(sound);
  out.setMetadataTags(tags);

  const hear = async (until: number) => {
    const part = track.take(until);
    if (!part) return;
    const sample = new media.AudioSample({ data: part.data, format: "f32", numberOfChannels: 1, sampleRate: RATE, timestamp: part.at });
    await sound.add(sample);
    sample.close();
  };

  const background = (v: View) => {
    s.fillStyle = ground;
    s.fillRect(0, 0, W, H);
    const step = 26 * v.k;
    const n = Math.max(4, Math.round(step * 4));
    if (dots.width !== n) {
      dots.width = dots.height = n;
      const d = dots.getContext("2d")!;
      d.fillStyle = line;
      for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) { d.beginPath(); d.arc((i + 0.5) * (n / 4), (k + 0.5) * (n / 4), 1.3, 0, 7); d.fill(); }
    }
    s.save();
    s.translate(v.x % n, v.y % n);
    s.fillStyle = s.createPattern(dots, "repeat")!;
    s.fillRect(-n, -n, W + n * 2, H + n * 2);
    s.restore();
    pieces.draw(s, v);
    // The title stands above the board, on every page.
    s.fillStyle = ground;
    s.fillRect(0, 0, W, 76);
    s.textBaseline = "middle";
    s.textAlign = "left";
    s.fillStyle = ink;
    s.font = `600 25px ${ui}`;
    s.fillText(lesson.title, 70, 40, W * 0.55);
    if (section && section !== lesson.title) { s.textAlign = "right"; s.fillStyle = ink2; s.font = `400 22px ${ui}`; s.fillText(section, W - 70, 40, W * 0.34); }
    s.fillStyle = line;
    s.fillRect(0, 75, W, 1.5);
    const fade = s.createLinearGradient(0, H - 210, 0, H - 150);
    fade.addColorStop(0, `${ground}00`);
    fade.addColorStop(1, ground);
    s.fillStyle = fade;
    s.fillRect(0, H - 210, W, 210);
  };

  try {
    await out.start();
    const until = Math.max(1, lesson.seconds);
    let end = Infinity, frame = 0, drawnAt = "", breath = performance.now();
    while (t < end) {
      signal.throwIfAborted();
      if (performance.now() - breath > 12) { await breathe(); await rest(); breath = performance.now(); }
      if (!over) {
        conductor.tick();
        while (loading) { await breathe(); signal.throwIfAborted(); if (!loading) { await breathe(); conductor.tick(); } }
        if (over) {
          view.reveal();
          for (const k of lesson.strokes) view.addStroke(k);
          view.overview(1.2);
          end = t + 3.5;
        }
      }
      if (frame % HAND === 0) { view.frame(); if (pieces.changed) { await pieces.update(); drawnAt = ""; } }
      if (camera) {
        const { from, to, start, seconds } = camera as { from: View; to: View; start: number; seconds: number };
        const p = Math.min(1, (t - start) / seconds), q = ease(p);
        look({ x: from.x + (to.x - from.x) * q, y: from.y + (to.y - from.y) * q, k: from.k + (to.k - from.k) * q }, 0);
        if (p < 1) camera = { from, to, start, seconds };
      }
      const v = view.view, now = `${v.x} ${v.y} ${v.k} ${section}`;
      if (now !== drawnAt) { background(v); drawnAt = now; }
      g.drawImage(still, 0, 0);
      const tones = track.bands(t);
      const level = said && !(said as { me: boolean }).me ? Math.min(1, tones[0] * 0.7 + tones[1] * 0.5) : 0;
      loud += (LOOKS.speaking.base + LOOKS.speaking.gain * level * 0.6 - loud) * (level > loud ? 0.55 : 0.25);
      if (paintEye) { paintEye(t + 3, LOOKS.speaking, loud, tones); g.drawImage(eye, 64, H - 168); }
      const c = said as { text: string; start: number; end: number; me: boolean } | null;
      if (c && t >= c.start && t < c.end + 0.5) {
        g.font = `500 30px ${ui}`;
        g.textAlign = "left";
        g.textBaseline = "middle";
        const rows = lines(g, c.text, W - 250 - 90);
        // A long sentence is shown two lines at a time.
        const share = Number.isFinite(c.end) ? 1 : Math.min(0.999, (t - c.start) / Math.max(1, 0.35 + c.text.replace(/\p{M}/gu, "").length * 0.066));
        const pages = Math.ceil(rows.length / 2), page = Math.min(pages - 1, Math.floor(share * pages));
        const two = rows.slice(page * 2, page * 2 + 2);
        if (c.me) { g.fillStyle = peacock; g.fillRect(236, H - 93 - two.length * 21, 4, two.length * 42); }
        g.fillStyle = c.me ? ink2 : ink;
        two.forEach((r, i) => g.fillText(r, 256, H - 93 + (i - (two.length - 1) / 2) * 42));
      }
      await picture.add(t, 1 / FPS);
      if (frame % FPS === 0) { await hear(t); onProgress(Math.min(0.99, t / (until + 4))); }
      t = ++frame / FPS;
    }
    await hear(t);
    await out.finalize();
    const video = new Blob([target.buffer!], { type: "video/mp4" });
    if (!chapters.length || chapters[0]!.at > 1) chapters.unshift({ title: lesson.title, at: 0 });
    return { film: { id: lesson.id, title: lesson.title, language: lesson.language, seconds: t, made: Date.now(), upTo: lesson.beats.at(-1)?.id ?? 0, size: video.size, chapters }, video };
  } catch (e) {
    if (out.state !== "finalized") await out.cancel().catch(() => {});
    throw e;
  } finally {
    conductor.cut();
    pieces.end();
    host.remove();
    eye.getContext("webgl")?.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
