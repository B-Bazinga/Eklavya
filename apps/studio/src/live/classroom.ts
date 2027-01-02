import {
  cited,
  Book, BulbulVoice, Conductor, Ears, FileTrouble, openFile, Hooks, LANGUAGES, Layout, isOffer, personaOf, SarvamError, Tutor, asDocument, asQuery, choosePicture, costLimit, cut, embed, find, findPictures, fits, identify, illustrate, isRomanHindi, languageOf, look, partsOf, readParts, readSkill, readStroke, searchWeb, textOf, toLanguage,
  type Beat, type Figure, type Found, type Page, type BoardStyle, type Box, type Cost, type FoundPicture, type Language, type Made, type Mark, type Move, type Material, type PersonaId, type Phase, type Piece, type Point, type Sketch, type Source, type TutorOptions, type Voice, withParts,
} from "@eklavya/engine";
import { drawAll, drawMermaid, loadMermaid } from "../board/mermaid";
import { BoardView } from "../board/BoardView";
import { frames } from "../ui/frames";
import { createMeasure } from "../board/measure";
import type { OrbState } from "../orb/Orb";
import { Microphone } from "./microphone";
import { cutOut, ready as readyFigures } from "./figures";
import { fromFile, fromWeb, smaller } from "./photo";
import { journal } from "./journal";
import { usage } from "./usage";
import { desktop, settings } from "./settings";
import { Speaker } from "./speaker";
import { store, type Learner, type Lesson, type LessonPicture, type PenStroke, type StoredBeat } from "./store";
import { StudyKit } from "./studykit";

export type Section = { title: string; panel: number };
export type Notice = "key" | "credit" | "busy" | "network" | "refused" | "microphone" | "voice" | "file" | "old" | "photo" | "empty" | "cut" | "fault" | "large" | "long" | "limit" | "low" | "storage";
export type RoomState = {
  phase: "start" | "lesson";
  /** Which lesson is on the board. */
  id: string | null;
  orb: OrbState;
  title: string;
  sections: Section[];
  current: number;
  following: boolean;
  microphone: boolean;
  /** null: the teacher follows the language of the student. */
  language: Language | null;
  notice: Notice | null;
  /** A file that is being read. */
  reading: { name: string; done: number; all: number } | null;
  material: { name: string; /** "12 pages and 4 figures" */ holds: string } | null;
  /** The folder in which lessons are begun, and how many documents it holds. */
  subject: { id: string; name: string; books: number } | null;
  /** Something that was heard and not taken for a question. */
  aside: string | null;
  /** How the board is written, or null as long as nobody has chosen. */
  board: BoardStyle | null;
  replaying: boolean;
  /** Something to study with that the student asked for while talking. */
  made: "notes" | "cards" | "quiz" | "podcast" | null;
  /** The lesson came to its end, so there is something to study. */
  complete: boolean;
  /** Counts up when something about the lesson changed that the study kit shows. */
  version: number;
};
export type Caption = { text: string; start: number; end: number; by: "teacher" | "student" };

const EMPTY: RoomState = {
  phase: "start", id: null, orb: "idle", title: "", sections: [], current: 0, following: true, microphone: false, language: toLanguage(localStorage.getItem("language") ?? undefined),
  notice: null, reading: null, material: null, subject: null, aside: null, board: settings.chosenBoard, replaying: false, made: null, complete: false, version: 0,
};
const ORB: Record<Phase, OrbState> = { idle: "idle", thinking: "thinking", teaching: "speaking", held: "held", listening: "listening", over: "idle" };
const SKILLS = Object.values(import.meta.glob("../../../../skills/*.md", { query: "?raw", import: "default", eager: true }) as Record<string, string>).map(readSkill);
export const LIMIT = 60;

/**
 * The room in which a lesson happens: it connects teacher, voice, ears, board,
 * orb and memory. React only reads its state.
 */
export class Classroom {
  readonly bulbul = new BulbulVoice(() => settings.route());
  readonly speaker = new Speaker(this.bulbul.rate);
  readonly conductor: Conductor;
  readonly microphone = new Microphone((samples) => { this.ears.hear(samples); this.cost?.heard(samples.length / 16000); }, () => { this.closeMicrophone(); this.set({ notice: "microphone" }); });
  readonly kit = new StudyKit(this);
  private ears = new Ears(() => settings.route(), {
    start: () => { if (this.state.replaying) return; if (!this.tutor) this.set({ orb: "listening" }); this.tutor?.speechStarted(); },
    end: () => this.tutor?.speechEnded(),
    partial: (text) => { if (this.isEcho(text)) return; this.heard(text); void this.tutor?.overhear(text); },
    final: (text, language) => {
      const sure = this.pressed;
      this.pressed = false;
      if (!text || this.isEcho(text)) return void this.tutor?.hear("");
      const spoken = toLanguage(language) ?? null;
      // A lesson that is being played again stops only for a question.
      if (this.state.replaying && !sure) return void this.tutor?.isForMe(text).then((n) => { if (n > 0.6 && this.state.replaying) void this.say(text, spoken, true); }, () => {});
      this.heard(text);
      void this.say(text, spoken, sure);
    },
    trouble: (error) => { this.closeMicrophone(); this.trouble(error); },
  });
  /** The talk key is held, so every word is for the teacher. */
  private pressed = false;
  tutor: Tutor | null = null;
  lesson: Lesson | null = null;
  state: RoomState = EMPTY;
  caption: Caption | null = null;
  view: BoardView | null = null;
  /** For the panel that developers can open: delays in milliseconds, and cost. */
  readonly log = { firstWord: [] as number[], firstSound: [] as number[] };
  /** What the open lesson has cost. */
  cost: Cost | null = null;
  /** The last sentences of the teacher, to know them when they come back through the microphone. */
  private recent: string[] = [];
  private listeners = new Set<() => void>();
  private layout: Layout | null = null;
  private svg: SVGSVGElement | null = null;
  private material: Material | null = null;
  /** All documents together, as the board needs them. */
  private book: Book | null = null;
  /** The documents of the subject. */
  private books: Material[] = [];
  private tools: NonNullable<TutorOptions["tools"]> = {};
  private targets = new Map<string, { id: string; text: string; panel: number }>();
  private undescribed: PenStroke[] = [];
  private current: StoredBeat | null = null;
  private lessonStart = 0;
  private saving: ReturnType<typeof setTimeout> | undefined;
  private replayed: Map<string, string> | null = null;
  private asked = 0;
  /** The images on the board, by the names of their marks. */
  private images = new Map<string, string>();
  /** A picture the student brought before there was a board to put it on. */
  private waiting: { src: string; w: number; h: number; name: string; seen: string }[] = [];
  private reading: AbortController | null = null;
  /** The file that is being read, for a lesson that begins before that is over. */
  private opening: { name: string; ready: Promise<boolean> } | null = null;

  constructor() {
    const voice: Voice = {
      rate: this.bulbul.rate,
      speak: async (text, give, signal) => {
        if (!this.replayed) { this.cost?.spoken(text); return this.bulbul.speak(text, give, signal); }
        const key = this.replayed.get(text);
        const sound = key ? await store.sound(key).catch(() => null) : null;
        if (sound?.length && !signal.aborted) give(sound);
      },
    };
    this.conductor = new Conductor(this.speaker, voice, {
      beat: (beat, start) => this.onBeat(beat, start),
      mark: (mark, start, duration) => this.onMark(mark, start, duration),
      beatEnd: (beat, start, end, sound) => this.onBeatEnd(beat, start, end, sound),
      done: () => { if (this.state.replaying) return this.stopReplay(); this.view?.reveal(); this.tutor?.allSaid(); },
      voiceLost: () => this.set({ notice: "voice" }),
      wake: () => this.wake(),
    });
    addEventListener("pagehide", () => { if (this.saving) void this.save(); });
    usage.onLow = () => { if (!this.state.notice) this.set({ notice: "low" }); };
  }

  /** Whose voice moves the orb. */
  bands = () => (this.state.orb === "listening" || this.state.orb === "held" ? this.microphone.bands() : this.speaker.bands());

  /** What the orb moves to. */
  level = () => (this.state.orb === "listening" || this.state.orb === "held" ? this.microphone.level() : this.speaker.level());

  subscribe = (f: () => void) => {
    this.listeners.add(f);
    return () => void this.listeners.delete(f);
  };
  snapshot = () => this.state;
  set(part: Partial<RoomState>) {
    if (part.orb && part.orb !== this.state.orb) journal("orb", { now: part.orb });
    if (part.notice && part.notice !== this.state.notice) journal("notice", { kind: part.notice });
    if (part.microphone !== undefined && part.microphone !== this.state.microphone) journal("microphone", { on: part.microphone });
    this.state = { ...this.state, ...part };
    this.listeners.forEach((f) => f());
  }

  /** The voice must go on when the window is hidden, so it has its own timer. It runs only while there is something to play. */
  private wake() {
    this.timer ??= setInterval(() => {
      this.conductor.tick();
      if (!this.conductor.idle) return;
      clearInterval(this.timer);
      this.timer = undefined;
    }, 16);
  }
  private timer: ReturnType<typeof setInterval> | undefined;

  attach(svg: SVGSVGElement) {
    this.svg = svg;
    this.clearBoard();
    const stop = frames(() => this.view?.frame());
    const size = new ResizeObserver(() => this.view?.fit());
    size.observe(svg);
    return () => {
      stop();
      size.disconnect();
    };
  }

  private clearBoard() {
    if (!this.svg) return;
    this.layout = new Layout(createMeasure());
    this.view = new BoardView(this.svg, this.speaker.now);
    this.view.onFollow = (following) => this.set({ following });
    for (const [id, m] of Object.entries(this.lesson?.moves ?? {})) this.view.shift(id, m);
    this.targets.clear();
    this.undescribed = [];
    this.set({ sections: [], current: 0, following: true });
  }

  // ---- what the student does ----------------------------------------------

  /** Something was typed or said. `sure`: it is certainly meant for the teacher. */
  async say(text: string, spoken: Language | null = null, sure = !spoken) {
    if (!text.trim()) return;
    journal("student", { text, spoken });
    void this.speaker.unlock();
    this.stopReplay();
    this.set({ notice: null, aside: null });
    this.conductor.unmute();
    this.asked = performance.now();
    if (!this.tutor) return this.begin(text, spoken);
    // The connection may have been closed during a long pause. It is made while the answer is written.
    this.bulbul.warm();
    // Typing interrupts like speaking does.
    const { tutor } = this;
    if (sure) tutor.speechStarted(true);
    this.words = { text, spoken };
    await this.describeDrawing();
    if (tutor !== this.tutor) return;
    await tutor.hear(text, sure);
  }

  /** What was heard last, and in which language. */
  private words: { text: string; spoken: Language | null } | null = null;

  /** The student changed the language. This is asked only for words that are part of the lesson: the television changes nothing. */
  private followLanguage() {
    const { tutor, words } = this;
    this.words = null;
    if (!tutor || !words) return;
    const { text, spoken } = words;
    if (!this.state.following) this.view?.followAgain();
    const to = this.state.language ? null : this.languageIn(text, spoken, tutor.language);
    if (to) {
      this.useVoice(to);
      tutor.useLanguage(to);
      if (this.lesson) {
        this.lesson.language = to;
        // Notes that are not written yet are written in the language of the lesson.
        this.writeKitIn(to);
      }
    }
  }

  private writeKitIn(spoken: Language) {
    if (!this.lesson) return;
    const follow = (l: Lesson) => { if (!l.kit.notes && !l.kit.cards) l.kit.language = this.written(spoken); };
    follow(this.lesson);
    void store.change(this.lesson.id, follow).catch(() => {});
  }
  /** The language of the notes, when this one is spoken. */
  private written = (spoken: Language): Language => (settings.board.words === "english" ? "en-IN" : spoken);

  /** The student chose how the board is written. It holds from the next words of the teacher on. */
  setBoard(board: BoardStyle) {
    settings.setBoard(board);
    journal("board", { ...board });
    this.tutor?.useBoard(board);
    if (this.lesson) this.writeKitIn(this.lesson.language);
    this.set({ board });
  }

  forgetAside() {
    this.set({ aside: null });
  }

  /** It was for the teacher after all. */
  meantIt() {
    const text = this.state.aside;
    this.set({ aside: null });
    if (text) void this.say(text, null, true);
  }

  /** The language to go on in, when the student has changed it. One misheard sentence is no reason. */
  private languageIn(text: string, spoken: Language | null, now: Language): Language | null {
    const words = text.trim().split(/\s+/).length;
    if (spoken) return spoken !== now && words > 3 && fits(spoken, text) ? spoken : null;
    if (words < 3) return null;
    if (isRomanHindi(text)) return now === "en-IN" ? "hi-IN" : null;
    const written = languageOf(text);
    return written !== "en-IN" && !fits(now, text) ? written : null;
  }

  /** The teacher's own words, heard through the loudspeaker. */
  private isEcho(text: string) {
    const flat = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
    const heard = flat(text);
    return this.conductor.busy && heard.split(" ").length > 3 && flat(this.recent.join(" ")).includes(heard);
  }

  /** One lesson follows another, so the microphone stays on. */
  private staying = false;
  private starting = "";
  private async begin(text: string, spoken: Language | null) {
    // Something said while the language of the first words is still being found out belongs to them.
    const question = (this.starting = `${this.starting} ${text}`.trim());
    this.set({ orb: "thinking" });
    const [language, learner] = await Promise.all([
      this.state.language ?? (spoken && fits(spoken, question) ? spoken : identify(settings.route(), question, AbortSignal.timeout(1500))),
      store.learner().catch(() => ({ hard: [] })),
    ]);
    if (this.starting !== question) return;
    this.starting = "";
    this.open(question, language, learner);
  }

  /** Another subject gets a lesson of its own. The one before stays as it is. */
  private async elsewhere(question: string) {
    const from = this.lesson;
    const language = this.state.language ?? (await identify(settings.route(), question, AbortSignal.timeout(1500)));
    const learner = await store.learner().catch(() => ({ hard: [] }));
    if (this.lesson !== from) return;
    this.staying = true;
    this.leave();
    void this.speaker.unlock();
    this.open(question, language, learner);
  }

  private open(question: string, language: Language, learner: Learner) {
    const now = Date.now();
    this.lesson = {
      id: crypto.randomUUID(), title: question, question, language, created: now, updated: now, seconds: 0, beats: [], sketches: {}, strokes: [], sources: [], pictures: {},
      material: this.material?.id ?? null, memory: [], plan: null, left: [], kit: { language: this.written(language) }, pages: true,
      ...(this.state.subject && { subject: this.state.subject.id }),
    };
    journal("lesson", { id: this.lesson.id, question, language, depth: settings.depth, material: this.material?.name ?? this.opening?.name });
    this.lessonStart = this.speaker.now();
    this.clearBoard();
    this.bulbul.language = language;
    this.bulbul.warm();
    this.images.clear();
    this.useVoice(language);
    void loadMermaid().catch(() => {});
    this.set({ phase: "lesson", id: this.lesson.id, title: question, complete: false, orb: "thinking" });
    // Only what has to do with this question: trouble with fractions says nothing about the Mughals.
    const hard = find(learner.hard.map((h, i) => ({ id: String(i), source: h.what, text: `${h.what} ${h.lesson}` })), question, 3).map((h) => h.source).join("; ");
    this.talksAbout = this.known.length ? null : this.opening;
    this.tutor = this.newTutor(language, [settings.about, hard && `Found these questions hard before: ${hard}`].filter(Boolean).join("\n"));
    this.tutor.start(question);
  }

  /** The file with which this lesson began. */
  private talksAbout: { name: string; ready: Promise<boolean> } | null = null;

  private newTutor(language: Language, student: string): Tutor {
    const cost = (this.cost = costLimit(LIMIT));
    const hooks = new Hooks()
      .on("turn:after", ({ firstWord, reason, script, total }) => {
        this.log.firstWord.push(Math.round(firstWord));
        journal("turn", { reason, firstWord: Math.round(firstWord), total: Math.round(total), script });
        const wrong = this.tutor?.takeTroubles();
        if (wrong?.length) journal("chalk", { wrong });
      })
      .on("tool:after", ({ name, query, result }) => journal("looked up", { name, query, found: result.length }))
      .on("interrupt", ({ text, kind, confidence }) => journal("interrupted", { text, kind, confidence }))
      .on("beat:spoken", () => this.saveSoon());
    cost.install(hooks);
    this.tools = {
      search: (query, signal) => searchWeb(query, this.tutor?.language ?? language, signal, settings.exaKey),
      recall: (query) => this.recall(query),
    };
    this.useBooks();
    return new Tutor({
      route: () => settings.route(), conductor: this.conductor, language, skills: SKILLS, hooks, tools: this.tools, student, depth: settings.depth, board: settings.board,
      persona: settings.persona,
      onChart: async (mark) => { const drawn = await drawMermaid(mark); if (drawn) mark.drawn = drawn; else journal("diagram", { failed: mark.source }); },
      onMake: (what) => { journal("make", { what }); this.set({ made: what }); void this.kit.make(what); },
      onBoard: (board) => this.setBoard(board),
      onAside: (text) => { journal("not for the teacher", { text }); this.words = null; this.caption = null; this.set({ aside: text }); }, fromMaterial: this.known.length > 0, opening: this.talksAbout,
      book: () => this.book,
      onSubject: (question) => void this.elsewhere(question),
      onPhase: (phase) => { if (!this.state.replaying) this.set({ orb: ORB[phase] }); },
      onPlanFailed: (error) => journal("no plan", { error: String(error) }),
      onPlan: (plan) => {
        journal("plan", { plan });
        if (this.lesson) Object.assign(this.lesson, { plan, title: plan.title || this.lesson.title });
        this.set({ title: plan.title || this.state.title });
      },
      onTurn: (text) => { this.followLanguage(); this.record(text); },
      onFigure: (id, made) => this.onFigure(id, made),
      onPicture: (id, query, _, of) => void (of ? this.showOriginal(id, of) : this.findPicture(id, query)),
      onSources: (sources) => {
        const known = this.lesson?.sources;
        for (const s of sources) if (known && !s.title.endsWith(", counted") && !known.some((k) => k.url === s.url && k.title === s.title && k.page === s.page)) known.push(s);
        this.set({ version: this.state.version + 1 });
        this.saveSoon();
      },
      onUnderstood: (question, score) => { journal("understood", { question, score }); void this.remember(question, score); },
      onComplete: () => { this.view?.reveal(); this.set({ complete: true }); this.saveSoon(); this.kit.prepare(); if (this.state.following) this.view?.overview(); },
      onTrouble: (error) => this.trouble(error),
    });
  }

  /** The teacher stops and waits. "Go on" brings the lesson back. */
  hush() {
    if (this.state.replaying) return this.stopReplay();
    if (!this.conductor.busy && this.state.orb !== "thinking") return;
    this.finishBeat();
    this.tutor?.rest();
  }

  get canGoOn() { return !this.conductor.busy && !!(this.tutor?.left.length || this.tutor?.canRetry); }

  /** The teacher asked something and waits for the answer. */
  get isAsked() { return !this.conductor.busy && !!this.tutor?.isWaiting; }

  /** The lesson costs more than planned, and the student wants it anyway. */
  goOnAnyway() {
    this.cost?.raise();
    this.goOn();
  }

  goOn() {
    void this.speaker.unlock();
    this.set({ notice: null });
    this.conductor.unmute();
    this.tutor?.goOn();
  }

  /** The talk key was let go: what was said is still understood. */
  finishTalking() {
    // Let go before the microphone was open: then it must not open any more.
    if (!this.state.microphone) return void (this.asking && this.closeMicrophone());
    this.microphone.close();
    // The ears need a moment of silence to know that the sentence is over.
    this.pressed = true;
    this.ears.hear(new Float32Array(16000));
    this.set({ microphone: false });
    clearTimeout(this.quiet);
    this.quiet = setTimeout(() => { if (!this.state.microphone) this.ears.close(); }, 4000);
  }
  private quiet: ReturnType<typeof setTimeout> | undefined;

  async toggleMicrophone() {
    void this.speaker.unlock();
    if (this.state.microphone || this.asking) return this.closeMicrophone();
    this.asking = true;
    if (this.tutor) this.bulbul.warm();
    try {
      this.ears.open();
      if (!(await this.microphone.open())) return;
      this.asking = false;
      clearTimeout(this.quiet);
      this.set({ microphone: true, notice: null, ...(!this.tutor && { orb: "listening" }) });
    } catch {
      this.asking = false;
      this.ears.close();
      this.microphone.close();
      this.set({ notice: "microphone" });
    }
  }
  /** The microphone was asked for and is not open yet. */
  private asking = false;

  closeMicrophone() {
    this.asking = false;
    this.ears.close();
    this.microphone.close();
    this.tutor?.speechEnded();
    this.set({ microphone: false, ...(!this.tutor && { orb: "idle" }) });
  }

  setLanguage(language: Language | null) {
    if (language) localStorage.setItem("language", language);
    else localStorage.removeItem("language");
    this.set({ language });
    if (language && this.tutor) this.speakIn(language);
  }

  private speakIn(language: Language) {
    this.stopReplay();
    this.useVoice(language);
    this.tutor?.setLanguage(language);
    if (this.lesson) this.lesson.language = language;
  }

  // ---- the student's pen --------------------------------------------------

  drew(stroke: PenStroke) {
    this.lesson?.strokes.push(stroke);
    const targets = [...this.targets.values()].flatMap((t) => {
      const box = this.layout?.boxOf(t.id);
      return box && t.text ? [{ id: t.id, text: t.text, box }] : [];
    });
    const meaning = readStroke(stroke.points, targets);
    if (meaning) this.tutor?.note(meaning);
    else this.undescribed.push(stroke);
    this.saveSoon();
  }

  undoStroke() {
    const last = this.lesson?.strokes.pop();
    this.undescribed = this.undescribed.filter((s) => s !== last);
    this.view?.undoStroke();
    this.saveSoon();
  }

  /** A drawing that means nothing by its place is looked at by a model with eyes. */
  private async describeDrawing() {
    const strokes = this.undescribed.splice(0);
    if (!strokes.length || strokes.reduce((a, s) => a + s.points.length, 0) < 8) return;
    const seen = await look(settings.route(), picture(strokes.map((s) => s.points)), this.lesson?.title ?? "", AbortSignal.timeout(6000)).catch(() => "");
    this.tutor?.note(seen ? `a drawing: ${seen}` : "a drawing that could not be recognised");
  }

  // ---- material -----------------------------------------------------------

  addFile(file: File): Promise<boolean> {
    const ready = this.readFile(file);
    const opening = { name: file.name || "Picture", ready };
    this.opening = opening;
    void ready.finally(() => { if (this.opening === opening) this.opening = null; });
    return ready;
  }

  /** Answers whether there is something in it to teach from. */
  private async readFile(file: File): Promise<boolean> {
    this.reading?.abort();
    const abort = new AbortController();
    this.reading = abort;
    const name = file.name || "Picture";
    const show = (done: number, all: number) => this.set({ reading: { name, done, all } });
    this.set({ notice: null });
    show(0, 0);
    try {
      const pdf = /\.pdf$/i.test(file.name) || (await file.slice(0, 5).text()) === "%PDF-";
      const isPhoto = !pdf && (/\.(png|jpe?g|jfif|webp|gif|bmp|avif|heic|heif|tiff?)$/i.test(file.name) || (file.type.startsWith("image/") && !file.type.includes("svg")));
      // Everything else is opened here: Word, Excel, PowerPoint, books, and text of every kind.
      const opened = pdf || isPhoto ? null : await openFile(file, file.name);
      const plain = !!opened && !opened.pictures.length;
      const language = this.state.language ?? this.tutor?.language ?? "en-IN";
      const image = isPhoto ? await fromFile(file).catch(() => null) : null;
      if (isPhoto && !image) return this.set({ notice: "photo" }), false;
      // The way to Sarvam on the website takes 4.4 MB at once.
      const bytes = desktop ? 60e6 : 4_200_000;
      const { parts, pages: all } = opened ? { parts: await this.photosIn(opened.pictures), pages: opened.pages.length }
        : pdf ? await partsOf(file, { pages: settings.mostPages, bytes, countable: !settings.hasOwnKey })
        : { parts: [{ file: file.size > bytes || !/\.(png|jpe?g|webp)$/i.test(file.name) ? await smaller(file).catch(() => file) : file, from: 1, pages: 1 }], pages: 1 };
      if (abort.signal.aborted) return false;
      if (parts.some((p) => p.file.size > bytes)) return this.set({ notice: "large" }), false;
      // A photo is put on the board, looked at, and read, if there is something to read.
      const [read, seen] = await Promise.all([
        plain ? opened.pages : readParts(settings.route(), parts, pdf ? `${name.replace(/\.pdf$/i, "")}.pdf` : parts[0]?.file === file ? name : "photo.jpg", language, abort.signal, show).then((found) => [...(opened?.pages ?? []), ...found]).catch((e) => { if (opened?.pages.length && !abort.signal.aborted) return opened.pages; if (!image || (e instanceof SarvamError && e.kind !== "refused")) throw e; return []; }),
        image ? look(settings.route(), image.src, "", AbortSignal.any([abort.signal, AbortSignal.timeout(15_000)]), true).catch(() => "") : "",
      ]);
      if (abort.signal.aborted) return false;
      const id = crypto.randomUUID();
      const figures = await this.figuresIn(id, read, pdf ? file : null, opened?.figures ?? [], abort.signal);
      if (abort.signal.aborted) return false;
      const pages = seen ? [...read, { page: 1, text: `What the picture shows: ${seen}` }] : read;
      if (image) {
        this.waiting.push({ ...image, name, seen });
        if (this.tutor) this.putPictures();
        if (!pages.length) return false;
      }
      const pieces = cut(pages, name);
      if (!pieces.length) return this.set({ notice: "empty" }), false;
      // Without vectors the search by words still works.
      const vectors = await embed(settings.route(), pieces.map((p) => asDocument(p.text)), abort.signal).catch(() => []);
      pieces.forEach((p, i) => { const v = vectors[i]; if (v) p.vector = v; });
      if (abort.signal.aborted) return false;
      const sheets = [...(opened?.sheets ?? []), ...read.flatMap((p) => p.sheets ?? [])];
      const material: Material = { id, name, pages: read.length || 1, pieces, added: Date.now(), kind: image ? "photo" : opened?.kind ?? "paper", ...(figures.length && { figures }), ...(sheets.length && { sheets }) };
      journal("document", { kind: material.kind, pages: material.pages, pieces: pieces.length, figures: figures.length, tables: sheets.map((s) => ({ name: s.name, rows: s.rows.length, columns: s.columns.map((c) => `${c.name}: ${c.kind}`) })) });
      await store.saveMaterial(material).catch(() => this.set({ notice: "storage" }));
      // A document that comes in a subject belongs to all its lessons.
      if (this.state.subject) await this.fileUnder(this.state.subject.id, [material]);
      this.useMaterial(material);
      if (opened?.long) this.set({ notice: "cut" });
      else if (pdf && all > settings.mostPages) this.set({ notice: "long" });
      if (this.lesson) this.lesson.material = material.id;
      if (this.tutor && !this.talksAbout) this.tutor.note(`nothing, but added the document "${name}" with ${read.length || 1} pages. Use @material to look into it`);
      return true;
    } catch (e) {
      if (abort.signal.aborted) return false;
      if (e instanceof SarvamError && e.status === 413) this.set({ notice: "large" });
      else if (e instanceof FileTrouble) { journal("file", { kind: e.kind, ending: name.match(/\.\w+$/)?.[0] }); this.set({ notice: e.kind }); }
      else this.trouble(e);
      return false;
    } finally {
      if (this.reading === abort) this.set({ reading: null });
    }
  }

  /** Takes the figures out of a document and stores them. The text says where each stands, and what it shows. */
  private async figuresIn(material: string, pages: Page[], pdf: File | null, found: Found[], signal: AbortSignal): Promise<Figure[]> {
    const spots = pages.flatMap((p) => p.figures ?? []).slice(0, 60);
    const made: { figure: Figure; src: string; small?: string }[] = pdf ? await cutOut(pdf, spots, signal).catch((e) => { journal("figures", { failed: String(e) }); return []; }) : await readyFigures(found);
    // Nobody has described the pictures of a Word file yet.
    await Promise.all(made.slice(0, 16).map(async (m) => { if (m.small) m.figure.shows = await look(settings.route(), m.src, "", AbortSignal.any([signal, AbortSignal.timeout(15_000)]), true).catch(() => ""); }));
    if (signal.aborted) return [];
    const there = new Map(made.map((m) => [m.figure.id, m.figure]));
    for (const p of pages) p.text = p.text.replace(/\[Figure (p\d+_\d+)([^\]]*)\]/g, (all, id: string, rest: string) => { const f = there.get(id); return !f ? rest.replace(/^:\s*/, "") : pdf || !f.shows ? all : `${all}\nIt shows: ${f.shows}`; });
    await Promise.all(made.map((m) => store.savePicture(`material/${material}/${m.figure.id}`, m.src))).catch(() => this.set({ notice: "storage" }));
    return made.map((m) => m.figure);
  }

  /** A figure of the student's document, as it is printed there. */
  private async showOriginal(id: string, of: { material: string; figure: string; page: number }) {
    const { lesson } = this;
    const m = this.known.find((k) => k.id === of.material), f = m?.figures?.find((x) => x.id === of.figure);
    const src = f && await store.picture(`material/${of.material}/${of.figure}`).catch(() => undefined);
    if (!lesson || this.lesson !== lesson) return;
    if (!src) return this.tutor?.note(`nothing. The figure ${id} is not there any more and its place on the board is empty. Do not mention it`);
    this.keepPicture(id, src, { w: f.w, h: f.h, title: f.caption || m!.name, credit: cited(of.page, m!.name), url: "" });
    if (this.layout?.boxOf(id)) this.drawPicture(id, 1.6);
    this.set({ version: this.state.version + 1 });
    this.saveSoon();
  }

  /** Scanned pages that stand in a Word file or on slides, made ready to be read like photos. */
  private async photosIn(pictures: Blob[]) {
    const ready = await Promise.all(pictures.map((p) => smaller(p).catch(() => null)));
    return ready.filter((p) => !!p).map((p, i) => ({ file: p, from: i + 1, pages: 1 }));
  }

  /** Puts what the student brought on the board. */
  private putPictures() {
    const { lesson, tutor } = this;
    if (!lesson || !tutor) return;
    for (const p of this.waiting.splice(0)) {
      const id = this.pictureName();
      this.keepPicture(id, p.src, { w: p.w, h: p.h, title: p.name, credit: "", url: "" });
      this.putMark({ kind: "picture", id, query: "", text: "Your picture" });
      tutor.note(`nothing, but put a picture on the board, with the name ${id}.${p.seen ? ` It shows: ${p.seen}` : ""}`);
    }
    this.saveSoon();
  }

  private pictureName() {
    const { lesson } = this;
    const taken = new Set([...Object.keys(lesson?.pictures ?? {}), ...Object.keys(lesson?.sketches ?? {}), ...(lesson?.beats.flatMap((b) => b.marks.map((m) => m.id)) ?? [])]);
    let n = 1;
    while (taken.has(`your_picture${n}`)) n++;
    return `your_picture${n}`;
  }

  /** Something of the student becomes a part of the lesson. */
  private putMark(mark: Mark) {
    const { lesson, tutor } = this;
    if (!lesson || !tutor) return;
    const now = this.speaker.now() - this.lessonStart;
    if (this.current) this.current.marks.push(mark);
    else lesson.beats.push({ id: this.nextId(), say: "", marks: [mark], start: now, end: now, panel: this.state.current, by: "teacher" });
    tutor.put(mark);
    this.show(mark, this.speaker.now(), 1);
  }

  /** A picture that the student chose on the web. */
  async takePicture(p: FoundPicture): Promise<boolean> {
    const { lesson } = this;
    this.stopReplay();
    const image = await fromWeb(p.src, AbortSignal.timeout(20_000)).catch(() => null);
    if (!image || !lesson || this.lesson !== lesson) return false;
    const id = this.pictureName();
    this.keepPicture(id, image.src, { w: image.w, h: image.h, title: p.title, credit: p.credit, url: p.url });
    this.putMark({ kind: "picture", id, query: p.title, text: p.title.slice(0, 60) });
    this.tutor?.note(`nothing, but put a picture from the web on the board, with the name ${id}: ${p.title}`);
    this.set({ version: this.state.version + 1 });
    this.saveSoon();
    return true;
  }

  /** A picture that does not exist yet: an isometric figure is built for it. */
  async makePicture(what: string): Promise<boolean> {
    const { lesson, tutor } = this;
    if (!lesson || !tutor) return false;
    this.stopReplay();
    const made = await illustrate(settings.route(), what, lesson.title, AbortSignal.timeout(40_000), () => {}, LANGUAGES[lesson.language].english).catch((e) => { this.trouble(e); return null; });
    if (!made || this.lesson !== lesson) return false;
    const id = this.pictureName();
    this.keepPicture(id, made.src, { w: made.w, h: made.h, title: what, credit: "", url: "" });
    this.putMark({ kind: "sketch", id, brief: what, text: what.slice(0, 60) });
    tutor.note(`nothing, but asked for a figure on the board, with the name ${id}: ${what}`);
    this.saveSoon();
    return true;
  }

  // ---- moving pictures ----------------------------------------------------

  movePicture(id: string, m: Move, last: boolean) {
    this.view?.shift(id, m);
    if (!last || !this.lesson) return;
    (this.lesson.moves ??= {})[id] = m;
    const from = this.view?.originOf(id);
    if (from) this.layout?.shift(id, from, m);
    this.saveSoon();
  }

  removePicture(id: string) {
    const { lesson } = this;
    this.view?.drop(id);
    this.targets.delete(id);
    if (!lesson) return;
    for (const b of [...lesson.beats, ...(this.current ? [this.current] : [])]) b.marks = b.marks.filter((m) => m.id !== id);
    delete lesson.sketches[id];
    delete lesson.pictures?.[id];
    delete lesson.moves?.[id];
    this.images.delete(id);
    this.tutor?.note(`nothing, but took the picture ${id} off the board`);
    this.set({ version: this.state.version + 1 });
    this.saveSoon();
  }

  /** It can be moved from now on. */
  private loosen(id: string, box: Box) {
    this.view?.loose(id, box);
    const m = this.lesson?.moves?.[id];
    if (m) this.layout?.shift(id, box, m);
  }

  /** Looks for a real picture while the lesson goes on. When there is none, a figure is built. */
  private async findPicture(id: string, query: string) {
    const { lesson, tutor } = this;
    if (!lesson || !tutor) return;
    try {
      if (!settings.pictures) throw new Error("Pictures are turned off");
      const signal = AbortSignal.timeout(16_000);
      const found = await findPictures(query, signal);
      const images = (await Promise.all(found.map((p) => fromWeb(p.src, signal).then((image) => ({ ...p, ...image }), () => null)))).filter((p) => !!p);
      if (!images.length) throw new Error("Nothing was found");
      const best = await choosePicture(settings.route(), images.map((p) => p.small), query, lesson.title, signal);
      const p = best === null ? null : images[best];
      if (!p) throw new Error("Nothing fits");
      if (this.lesson !== lesson) return;
      this.keepPicture(id, p.src, { w: p.w, h: p.h, title: p.title, credit: p.credit, url: p.url });
      if (this.layout?.boxOf(id)) this.drawPicture(id, 1.6);
      this.set({ version: this.state.version + 1 });
      this.saveSoon();
    } catch {
      if (this.lesson === lesson) tutor.buildInstead(id, query);
    }
  }

  private keepPicture(id: string, src: string, about: LessonPicture) {
    if (!this.lesson) return;
    this.images.set(id, src);
    (this.lesson.pictures ??= {})[id] = about;
    void store.savePicture(`${this.lesson.id}/${id}`, src).catch(() => this.set({ notice: "storage" }));
  }

  private drawPicture(id: string, seconds: number) {
    const [src, about] = [this.images.get(id), this.lesson?.pictures?.[id]];
    const drawing = src && about && this.layout?.picture(id, { src, w: about.w, h: about.h, credit: about.credit }, true);
    if (!drawing) return;
    if (this.layout!.closed.has(id)) about!.close = true;
    this.view?.add(drawing, this.speaker.now(), seconds, drawing.page === this.layout!.pages - 1);
    this.loosen(id, drawing.box);
  }

  /** Something from an earlier day, to be taught from again. */
  takeMaterial(m: Material) {
    this.useMaterial(m);
  }

  dropMaterial() {
    this.waiting = [];
    this.reading?.abort();
    this.material = null;
    this.set({ material: null, reading: null });
    this.useBooks();
  }

  private useMaterial(m: Material) {
    this.material = m;
    this.set({ material: { name: m.name, holds: holdsOf(m) } });
    this.useBooks();
  }

  /** Everything the teacher can look into: the document of this lesson first, then those of its subject. */
  private get known() { return [...(this.material ? [this.material] : []), ...this.books.filter((b) => b.id !== this.material?.id)]; }

  private useBooks() {
    const { known } = this;
    const book = (this.book = known.length ? new Book(known) : null);
    if (book?.sheets.length) this.tools.calculate = async (query) => [{ title: "Counted from the table", url: "", text: book.count(query) }];
    else delete this.tools.calculate;
    if (!known.length) return void delete this.tools.material;
    const all = known.flatMap((m) => m.pieces);
    this.tools.material = async (query, signal) => {
      const vector = all.some((p) => p.vector) ? (await embed(settings.route(), [asQuery(query)], signal).catch(() => []))[0] : undefined;
      const found = find(all, query, 4, vector);
      // Single rows say little about a table, so what was counted from all of them comes first.
      const counted = book?.kind === "data" ? [{ title: `${known[0]!.name}, counted`, url: "", text: book.digest(2600) }] : [];
      // "Explain this paper" matches nothing; then its beginning is the best start.
      return [...counted, ...(found.length ? found : known[0]!.pieces.slice(0, 3)).slice(0, counted.length ? 2 : 4).map((p) => ({ title: known.find((m) => m.pieces.includes(p))?.name ?? p.source, url: "", text: p.text, ...(p.page && { page: p.page }) }))];
    };
  }

  /** The next lessons are begun in this subject, or in none. */
  async setSubject(id: string | null) {
    const s = id ? (await store.subjects().catch(() => [])).find((x) => x.id === id) : undefined;
    const books = s ? (await Promise.all(s.books.map((b) => store.material(b).catch(() => undefined)))).filter((b) => !!b) : [];
    this.books = books;
    this.set({ subject: s ? { id: s.id, name: s.name, books: books.length } : null });
    this.useBooks();
  }

  /** Puts documents into a subject. */
  async fileUnder(id: string, books: Material[]) {
    const s = (await store.subjects()).find((x) => x.id === id);
    if (!s) return;
    await store.saveSubject({ ...s, books: [...new Set([...s.books, ...books.map((b) => b.id)])] });
    if (this.state.subject?.id === id) await this.setSubject(id);
  }

  private async recall(query: string): Promise<Source[]> {
    const pieces: Piece[] = (await store.lessons()).filter((l) => l.id !== this.lesson?.id).flatMap((l) => {
      const said = l.beats.filter((b) => b.say && b.by === "teacher").map((b) => b.say);
      return Array.from({ length: Math.ceil(said.length / 8) }, (_, i) => ({ id: `${l.id}${i}`, source: `Your lesson "${l.title}"`, text: said.slice(i * 8, i * 8 + 8).join(" ") }));
    });
    return find(pieces, query, 3).map((p) => ({ title: p.source, url: "", text: p.text }));
  }

  /** Keeps what was hard, and forgets it when it was explained well. */
  private async remember(what: string, score: number) {
    if (isOffer(what)) return;
    if (score >= 0.4 && score < 0.75) return;
    const lesson = this.lesson?.title ?? "";
    const learner = await store.learner().catch(() => ({ hard: [] }) as Learner);
    learner.hard = score < 0.4 ? [...learner.hard, { what, lesson, at: Date.now() }].slice(-30) : learner.hard.filter((h) => h.lesson !== lesson);
    await store.saveLearner(learner).catch(() => {});
  }

  // ---- stored lessons -----------------------------------------------------

  /** Shows a stored lesson. It can be replayed, or continued by asking. */
  async openLesson(id: string) {
    const turn = ++this.visits;
    const lesson = await store.lesson(id);
    if (!lesson) return false;
    const images = await Promise.all(Object.keys(lesson.pictures ?? {}).map(async (k) => [k, await store.picture(`${id}/${k}`).catch(() => undefined)] as const));
    // Another one was opened meanwhile.
    if (turn !== this.visits) return true;
    await drawAll(lesson.beats.flatMap((b) => b.marks));
    if (turn !== this.visits) return true;
    this.leave();
    this.lesson = lesson;
    for (const [k, src] of images) if (src) this.images.set(k, src);
    this.material = null;
    const material = lesson.material ? await store.material(lesson.material).catch(() => undefined) : undefined;
    await this.setSubject(lesson.subject ?? null);
    if (this.lesson !== lesson) return true;
    if (material) this.material = material;
    this.bulbul.language = lesson.language;
    this.lessonStart = this.speaker.now() - lesson.seconds;
    this.clearBoard();
    this.useVoice(lesson.language);
    this.set({ phase: "lesson", id, title: lesson.title, complete: true, orb: "listening", material: material ? { name: material.name, holds: holdsOf(material) } : null, version: this.state.version + 1 });
    this.restore(lesson.beats);
    this.tutor = this.newTutor(lesson.language, settings.about);
    this.tutor.resume(lesson.question, lesson.memory, withParts(lesson.beats.flatMap((b) => b.marks)), lesson.plan, lesson.left);
    this.set({ complete: !lesson.left.length });
    // At a size that can be read; the other panels are below.
    this.goTo(0);
    return true;
  }

  private visits = 0;
  /** Whoever goes back before a lesson is open does not want it any more. */
  dontOpen() { this.visits++; }

  /** The next sentence is spoken at the new speed. */
  setPace(p: number) {
    settings.setPace(p);
    this.useVoice(this.bulbul.language);
  }

  /** Somebody else teaches, from the next answer on. */
  setPersona(id: PersonaId) {
    settings.setPersona(id);
    this.tutor?.usePersona(id);
    this.useVoice(this.bulbul.language);
    this.set({ version: this.state.version + 1 });
  }

  /** The voice of the teacher that was chosen, in this language. */
  private useVoice(language: Language) {
    const p = personaOf(settings.persona);
    this.bulbul.language = language;
    this.bulbul.speaker = LANGUAGES[language][p.voice];
    this.bulbul.pace = settings.pace * p.pace;
  }

  private restore(beats: StoredBeat[]) {
    const { lesson } = this;
    // Everything stands somewhere else than before version 0.9, so what was drawn over it no longer fits. It is kept, but not shown.
    if (lesson && !lesson.pages) {
      if (lesson.strokes.length || Object.keys(lesson.moves ?? {}).length) lesson.before = { strokes: lesson.strokes, ...(lesson.moves && { moves: lesson.moves }) };
      Object.assign(lesson, { strokes: [], moves: {}, pages: true });
      this.view?.forget();
    }
    const whole = this.whole();
    for (const m of beats.flatMap((b) => b.marks)) this.show(whole(m), 0, 0);
    if (!this.lesson) return;
    for (const s of this.lesson.strokes) this.view?.addStroke(s);
  }

  /** Diagrams have to know all of their parts, also those that come later. */
  private whole() {
    const all = new Map(withParts(this.lesson?.beats.flatMap((b) => b.marks) ?? []).map((m) => [m.id, m]));
    return (m: Mark) => all.get(m.id) ?? m;
  }

  /** Plays the lesson again from a sentence, with the stored voice. Costs nothing. */
  replay(from = 0) {
    const lesson = this.lesson;
    if (!lesson) return;
    void this.speaker.unlock();
    this.stopReplay();
    this.finishBeat();
    this.tutor?.rest();
    const i = Math.max(0, lesson.beats.findIndex((b) => b.id >= from));
    this.replayed = new Map(lesson.beats.map((b) => [b.say, `${lesson.id}/${b.id}`]));
    this.clearBoard();
    this.set({ replaying: true, orb: "speaking", notice: null });
    this.restore(lesson.beats.slice(0, i));
    this.conductor.unmute();
    const whole = this.whole();
    for (const b of lesson.beats.slice(i)) if (b.by === "teacher") this.conductor.add({ id: b.id, say: b.say, marks: b.marks.map(whole) });
  }

  /** Ends the replay and leaves the finished board. */
  stopReplay() {
    if (!this.state.replaying || !this.lesson) return;
    this.conductor.cut();
    this.replayed = null;
    this.caption = null;
    const view = this.view ? { ...this.view.view } : null;
    this.clearBoard();
    this.restore(this.lesson.beats);
    if (view) this.view?.set(view);
    this.set({ replaying: false, orb: "listening" });
  }

  /** Back to the empty page. The lesson is stored. */
  leave() {
    this.stopReplay();
    this.finishBeat();
    if (this.saving) void this.save();
    this.kit.refresh();
    this.starting = "";
    this.recent = [];
    this.cost = null;
    this.tutor?.end();
    this.tutor = null;
    this.lesson = null;
    this.caption = null;
    this.images.clear();
    this.talksAbout = null;
    this.dropMaterial();
    this.clearBoard();
    // Nobody is listening on the first page: what is said there is not meant for a lesson.
    if (this.state.microphone && !this.staying) this.closeMicrophone();
    this.staying = false;
    this.bulbul.close();
    this.speaker.rest();
    this.set({ ...EMPTY, language: this.state.language, board: this.state.board, microphone: this.state.microphone, orb: this.state.microphone ? "listening" : "idle", version: this.state.version + 1 });
  }

  /** Stores soon, but not after every word. */
  saveSoon() {
    clearTimeout(this.saving);
    this.saving = setTimeout(() => void this.save(), 900);
  }

  private async save() {
    clearTimeout(this.saving);
    this.saving = undefined;
    const l = this.lesson;
    if (!l || !l.beats.length) return;
    if (this.tutor) Object.assign(l, { memory: this.tutor.memory, left: this.tutor.left, question: this.tutor.about });
    l.updated = Date.now();
    void store.keep();
    await store.save(l).catch(() => this.set({ notice: "storage" }));
  }

  // ---- small things -------------------------------------------------------

  private heard(text: string) {
    if (!text) return;
    const now = this.speaker.now();
    this.caption = { text, start: now, end: now + 3, by: "student" };
  }

  /** Puts the student's words between the sentences of the teacher. */
  private record(text: string) {
    this.finishBeat();
    const l = this.lesson;
    if (!l) return;
    const at = this.speaker.now() - this.lessonStart;
    l.beats.push({ id: this.nextId(), say: text, marks: [], start: at, end: at, panel: this.state.current, by: "student" });
  }
  private nextId = () => (this.lesson?.beats.at(-1)?.id ?? -1) + 1;

  /** The parts of the open document, for the study kit. */
  get pieces() { return this.known.flatMap((m) => m.pieces); }

  trouble(error: unknown) {
    journal("trouble", { error: String(error), ...(error instanceof SarvamError && { kind: error.kind, status: error.status }) });
    const kind = error instanceof SarvamError ? error.kind : error instanceof SyntaxError ? "fault" : "busy";
    this.set({ notice: kind });
  }

  // ---- what the conductor plays -------------------------------------------

  private onBeat(beat: Beat, start: number) {
    if (beat.say) this.caption = { text: beat.say, start, end: start + 0.35 + beat.say.length * 0.066, by: "teacher" };
    if (this.state.replaying) return;
    if (beat.say) this.recent = [...this.recent, beat.say].slice(-3);
    if (this.asked) {
      this.log.firstSound.push(Math.round(performance.now() - this.asked));
      journal("first sound", { ms: this.log.firstSound.at(-1) });
      this.asked = 0;
    }
    this.finishBeat();
    this.current = { id: this.nextId(), say: beat.say, marks: [], start: start - this.lessonStart, end: 0, panel: this.state.current, by: "teacher" };
    this.tutor?.beatStarted();
  }

  private onBeatEnd(beat: Beat, start: number, end: number, sound: Float32Array[]) {
    if (this.caption?.start === start) this.caption.end = end;
    if (this.state.replaying) return;
    const b = this.current;
    if (b && this.lesson) {
      this.current = null;
      b.end = end - this.lessonStart;
      this.lesson.beats.push(b);
      this.lesson.seconds = Math.max(this.lesson.seconds, b.end);
      if (sound.length) void store.saveSound(`${this.lesson.id}/${b.id}`, sound).catch(() => this.set({ notice: "storage" }));
    }
    this.tutor?.beatEnded(beat);
  }

  /** A sentence that was cut off keeps what was drawn, but not its words. */
  private finishBeat() {
    const b = this.current;
    this.current = null;
    if (!b || !this.lesson || !b.marks.length) return;
    this.lesson.beats.push({ ...b, say: "", end: this.speaker.now() - this.lessonStart });
  }

  private onMark(mark: Mark, start: number, duration: number) {
    if (!this.state.replaying) {
      const beat = this.current ?? this.lesson?.beats.at(-1);
      beat?.marks.push(mark);
      this.tutor?.markDrawn(mark);
    }
    this.show(mark, start, duration);
  }

  private show(mark: Mark, start: number, duration: number) {
    const drawing = this.layout?.place(mark);
    if (!drawing) return;
    this.view?.add(drawing, start, duration);
    this.targets.set(mark.id, { id: mark.id, text: textOf(mark), panel: drawing.panel });
    const sketch = this.lesson?.sketches[mark.id];
    if (sketch) this.drawSketch(mark.id, sketch, duration ? 3 : 0);
    if (this.images.has(mark.id)) this.drawPicture(mark.id, duration ? 1.6 : 0);
    if (mark.kind === "panel") {
      const sections = [...this.state.sections, { title: mark.text, panel: drawing.panel }];
      this.set({ sections, current: sections.length - 1 });
      if (this.current) this.current.panel = sections.length - 1;
      // Now there is a board to put it on.
      if (this.waiting.length) queueMicrotask(() => this.putPictures());
    }
  }

  private onFigure(id: string, made: Made | null) {
    if (!this.lesson) return;
    // The teacher must not point at something that is not there.
    if (!made) return this.tutor?.note(`nothing. The picture ${id} could not be made and its place on the board is empty. Do not mention it`);
    this.keepPicture(id, made.src, { w: made.w, h: made.h, title: "", credit: "", url: "" });
    // The pen may not be there yet; then it is drawn when its line is reached.
    if (this.layout?.boxOf(id)) this.drawPicture(id, 1.6);
    this.saveSoon();
  }

  private drawSketch(id: string, sketch: Sketch, seconds: number) {
    const drawing = this.layout?.sketch(id, sketch);
    if (!drawing) return;
    this.view?.add(drawing, this.speaker.now(), seconds, drawing.page === this.layout!.pages - 1);
    this.loosen(id, drawing.box);
  }

  goTo(i: number) {
    const s = this.state.sections[i];
    if (!s || !this.view) return;
    this.view.visit(this.view.sheet(this.view.pageOf(s.panel)));
    if (!this.conductor.busy) this.set({ current: i });
  }
}

const many = (n: number, one: string) => `${n.toLocaleString("en-IN")} ${one}${n === 1 ? "" : "s"}`;
/** What was found in a document, in a few words. */
export function holdsOf(m: Material): string {
  const own = (m.sheets ?? []).filter((s) => !s.name.endsWith(" by period"));
  if (m.kind === "data" && own.length) return `${own.length > 1 ? `${many(own.length, "table")} with ` : ""}${many(own.reduce((a, s) => a + s.rows.length, 0), "row")}`;
  const parts = [many(m.pages, m.kind === "slides" ? "slide" : "page"), ...(m.figures?.length ? [many(m.figures.length, "figure")] : []), ...(own.length ? [many(own.length, "table")] : [])];
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0]!;
}

/** The student's lines alone, black on white. */
function picture(strokes: Point[][]): string {
  const all = strokes.flat();
  const [x0, y0] = [Math.min(...all.map((p) => p[0])) - 20, Math.min(...all.map((p) => p[1])) - 20];
  const [w, h] = [Math.max(...all.map((p) => p[0])) + 20 - x0, Math.max(...all.map((p) => p[1])) + 20 - y0];
  const k = Math.min(2, 768 / Math.max(w, h));
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [Math.ceil(w * k), Math.ceil(h * k)];
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#fff";
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
  [c.lineWidth, c.lineCap, c.lineJoin] = [4, "round", "round"];
  for (const s of strokes) {
    c.beginPath();
    s.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
    c.stroke();
  }
  return canvas.toDataURL("image/png");
}
