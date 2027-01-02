import { BeatMaker } from "../chalk/beats";
import { ChalkReader } from "../chalk/reader";
import { Spreader } from "../chalk/spread";
import type { Beat, BoardStyle, Line, Mark, Trouble } from "../chalk/types";
import type { Conductor } from "../live/conductor";
import { streamChat, type Message } from "../sarvam/chat";
import { decide } from "../sarvam/decide";
import { LANGUAGES, type Language } from "../sarvam/languages";
import type { Route } from "../sarvam/route";
import { SarvamError } from "../sarvam/route";
import { tokens } from "../sarvam/meter";
import type { Book } from "./book";
import { Hooks } from "./hooks";
import { MANNERS, type Manner } from "./manners";
import { plan, solve, type Brief, type Plan, type Section } from "./planner";
import type { Skill } from "./skills";
import { illustrate, type Made } from "./illustrator";
import { personaOf, type PersonaId } from "./personas";
import { draught, type Ready } from "./draughtsman";
import { placeOf } from "./book";
import { asLine, silent, takeNotes, type Spoken } from "./scribe";
import { quote, type Source } from "./web";
import { USUAL, ask, describe, instructions, unfinished, type Depth, type ToolName } from "./teacher";

export type Phase = "idle" | "thinking" | "teaching" | "held" | "listening" | "over";
export type Tool = (query: string, signal: AbortSignal) => Promise<Source[]>;
export type TutorOptions = {
  route(): Route;
  conductor: Conductor;
  language: Language;
  skills?: Skill[];
  tools?: Partial<Record<ToolName, Tool>>;
  hooks?: Hooks;
  /** What is known about the student, in a few words. */
  student?: string;
  /** The lesson goes on without a plan, or with the old one. */
  onPlanFailed?(error: unknown): void;
  /** How far the teacher goes into things. */
  depth?: Depth;
  /** How the student wants the board to be written. */
  board?: BoardStyle;
  /** Who the teacher is. */
  persona?: PersonaId;
  /** Draws a mermaid diagram into its mark, before it is shown. One without a picture is left out. */
  onChart?(mark: Extract<Mark, { kind: "mermaid" }>): Promise<void>;
  /** The student asked for something to study with. */
  onMake?(what: "notes" | "cards" | "quiz" | "podcast"): void;
  /** The student asked the teacher for other notes. */
  onBoard?(board: BoardStyle): void;
  /** Something was heard that was not meant for the teacher. The lesson goes on. */
  onAside?(text: string): void;
  /** The student uploaded something, so the lesson is taught from it. */
  fromMaterial?: boolean;
  /** Something that is still being read. The talk begins meanwhile. `ready` answers whether it could be read. */
  opening?: { name: string; ready: Promise<boolean> } | null;
  /** What the student brought. Its kind decides how the lesson is taught. */
  book?(): Book | null;
  /** A note was given to a sentence that is about to be heard. */
  onNote?(beat: number, mark: Mark): void;
  /** A figure is ready. Null when it could not be made: then its place is given back. */
  onFigure?(id: string, made: Made | null): void;
  /** A picture is wanted. Whoever cannot find one calls `drawInstead`. */
  onPicture?(id: string, query: string, caption: string, of?: Extract<Mark, { kind: "picture" }>["of"]): void;
  onSources?(sources: Source[]): void;
  /** These words of the student became part of the lesson; "hmm" and the like do not. */
  onTurn?(text: string): void;
  /** The last planned section is over and the final question was asked. */
  onComplete?(): void;
  /** The student explained something well (1) or not at all (0). */
  onUnderstood?(question: string, score: number): void;
  /** The student wants to learn something else, which deserves a lesson of its own. Without this it goes on this board. */
  onSubject?(question: string): void;
  onPhase?(phase: Phase): void;
  onPlan?(plan: Plan): void;
  onTrouble?(error: unknown): void;
};

type Todo = Section & { again?: boolean };
/** What the teacher is told. Some of it may have to be looked up first. */
type Words = string | (() => Promise<string>);
type Turn = { abort: AbortController; reason: string; section: Todo | null; failed: boolean; script: string; spoken: number; beats: Set<number>; streaming: boolean; asked: boolean; from: number; answer: Message | null };

/** Turns that end with a question which is no test. */
const CHAT = new Set(["meet", "opening", "crux"]);
/** Turns during which the board stays as it is. */
const WITHOUT_NOTES = new Set(["meet", "meanwhile", "goodbye", "language"]);
const TEACHER = "sarvam-105b-conversations";
/** Letters of a document's outline: for the teacher, who has little room, and for the planner, who has much. */
const SHORT = 3500;
const LONG = 45_000;
/** Words that mean "go on". Known ones need no model. */
const AGREE = /^(h+m+|m+h*m*|uh ?huh|ok(ay)?|yes|yeah|right|got it|i see|go on|continue|carry on|haan?( ji)?|ji( haan)?|achh?a|theek hai|sahi|samajh gay[ai]|हम्म*|हाँ( जी)?|हां( जी)?|जी( हाँ| हां)?|अच्छा|ठीक( है)?|सही( है)?|ओके|समझ गय[ाी]|होय|हो|बरं|சரி|ஆமா|ஆம்|ఓకే|సరే|అవును|হ্যাঁ|আচ্ছা|ঠিক আছে|ಸರಿ|ಹೌದು|ശരി|അതെ|હા|બરાબર|ਹਾਂ|ਠੀਕ ਹੈ|ହଁ|ଠିକ ଅଛି)[\s.!,।]*$/iu;
const STOP = /^(stop|please stop|stop it|enough|bas|ruko|ruk jao|बस|रुको|रुक जाओ|थांब|நிறுத்து|ఆపు|থামো|ನಿಲ್ಲಿಸು|നിർത്തൂ|બસ|ਰੁਕੋ|ରୁହ)[\s.!,।]*$/iu;

/** Words with which people end a conversation. */
const BYE = /\b(i'?m (good|done|fine)|that'?s (all|it|enough)|(good ?)?bye|thanks?|thank you|see you|let'?s (stop|finish|end)|(end|finish|stop|close|wrap up) (the |this |our |today'?s )?(session|class|lesson)|session (over|end)|we (can|could|should) (stop|end|finish)|i (have )?(understood|got) (it all|everything|all)|no more|enough for (now|today)|shukriya|dhanyava+d|alvida|bas itna)\b|धन्यवाद|शुक्रिया|अलविदा|(सब|सारा|पूरा) (कुछ )?समझ (गय[ाी]|आ गया)|(खत्म|ख़त्म|समाप्त|बंद) कर(ते हैं|ें| सकते| दो| दीजिए)|आज के लिए (बस|इतना)|நன்றி|ధన్యవాద|ধন্যবাদ|ধন্যবাদ|ધન્યવાદ|આભાર|ಧನ್ಯವಾದ|നന്ദി|ਧੰਨਵਾਦ|ଧନ୍ୟବାଦ/iu;
const isBye = (text: string) => BYE.test(text) && text.trim().split(/\s+/).length < 24 && !/[?？]|\b(but|what|why|how|explain|next|another|again|more about|make|tell|show)\b/i.test(text);
/** Questions that ask what the student wants, not what they understood. */
export const isOffer = (question: string) => /\b(anything else|any (other )?questions?|would you like|do you want|want (me )?to|shall (we|i)|should (we|i)|ready (to|for)|does (that|this) make sense|which (part|side)|what would you)\b|और कुछ|कुछ और|क्या आप चाह/iu.test(question);

const FOR_ME = {
  type: "noul", instructions: "Is this said to the teacher, so that the teacher has to react now?",
  criteria: {
    true: "A question, doubt, objection or answer about the lesson, or a wish how to go on: slower, an example, other notes, another language, another subject, wait, stop",
    false: "Talk with somebody else in the room or on the phone, television, a name being called, something that has nothing to do with the lesson, thinking aloud, or a piece of a sentence that asks for nothing",
  },
} as const;

/**
 * Runs a lesson: asks the teacher for one part after another, keeps ahead of
 * the voice, and deals with whatever the student says in between.
 */
/** How long sentences may wait for the end of a turn, in ms. A first sentence takes longer than this to say. */
const PATIENCE = 2200;

export class Tutor {
  phase: Phase = "idle";
  plan: Plan | null = null;
  readonly hooks: Hooks;
  private reader = new ChalkReader();
  private beats = new BeatMaker();
  private spreader = new Spreader();
  private messages: Message[] = [];
  private turn: Turn | null = null;
  /** The part before, while its last sentences are still being said. */
  private previous: Turn | null = null;
  private todo: Todo[] = [];
  /** The parts that a new plan is about to replace. They come back when it fails. */
  private before: Todo[] = [];
  /**
   * What the student said last, as long as the answer has not been heard. People
   * stop to think in the middle of a sentence: if more words come now, both
   * halves are one sentence, and `again` answers it anew.
   */
  private fresh: { text: string; again(text: string): void } | null = null;
  /** Asks once more for what failed. */
  private retry: (() => void) | null = null;
  private planning: AbortController | null = null;
  private planFailed = false;
  private held = false;
  /** The teacher goes on in a low voice, because somebody makes a sound. */
  private soft = false;
  private heard = false;
  /** The last sentence that was heard to its end. */
  private lastSaid = "";
  private patience: ReturnType<typeof setTimeout> | undefined;
  private question = "";
  private drawn: Mark[] = [];
  private facts = "";
  private drew: string[] = [];
  private sketching = new AbortController();
  readonly troubles: Trouble[] = [];
  /** Lines of the script that had to be repaired or dropped since the last time. */
  takeTroubles(): Trouble[] { return [...this.troubles.splice(0), ...this.reader.troubles.splice(0)]; }

  constructor(private o: TutorOptions) {
    this.hooks = o.hooks ?? new Hooks();
  }

  get language() { return this.o.language; }

  start(question: string) {
    void this.hooks.run("lesson:start", { question });
    this.begin(question);
  }

  private begin(question: string) {
    const from = this.messages.length;
    const { opening } = this.o;
    this.question = question;
    this.fresh = { text: question, again: (all) => { this.undo(from); if (opening) this.o.opening = opening; this.begin(all); } };
    void this.open(question);
  }

  /** What the lesson is about, in the words of the student. */
  get about() { return this.question; }

  /** Continues a lesson that was stored. */
  resume(question: string, messages: Message[], drawn: Mark[], plan: Plan | null = null, left: Section[] = []) {
    this.question = question;
    this.messages = messages.map((m) => ({ ...m }));
    this.drawn = [...drawn];
    this.plan = plan;
    this.todo = left.map((s) => ({ ...s, again: true }));
    this.reader.restore(drawn);
    this.enter("listening");
  }

  /** What has to be stored to continue later. */
  get memory(): Message[] { return this.messages; }

  /** The student drew something. It is told to the teacher with the next words. */
  note(what: string) {
    this.drew.push(what);
  }

  private takeDrew() {
    return this.drew.splice(0).join("; ");
  }

  /** Stops talking and keeps the rest of the plan for later. */
  rest() {
    this.fresh = null;
    this.opening++;
    this.hearing++;
    this.unanswered = [];
    this.todo.unshift(...this.stopTurn());
    this.enter("listening");
  }

  /** Parts of the plan that were not taught to their end. */
  get left(): Section[] {
    const now = this.o.conductor.busy || this.turn?.streaming ? [this.previous?.section, this.turn?.section].filter((s) => !!s) : [];
    return [...now, ...this.before, ...this.todo].map(({ title, goal, draw, look }) => ({ title, goal, draw, ...(look && { look }) }));
  }

  /** Takes up the plan again after a pause. */
  goOn() {
    this.over = false;
    if (this.held) return this.release();
    if (this.o.conductor.busy || this.turn?.streaming || this.phase === "over") return;
    if (this.retry) return this.retry();
    const section = this.plan && this.todo.shift();
    if (section) this.teach(section);
    else void this.open(this.question);
  }

  /** The teacher has asked something that was not answered yet. */
  get isWaiting() { return this.phase === "listening" && (!!this.lastQuestion || this.chatting); }

  /** Something failed that can be asked for once more. */
  get canRetry() { return !!this.retry; }

  /** The language of the next answer. */
  useLanguage(language: Language) {
    this.o.language = language;
  }

  /** How the board is written from the next answer on. */
  useBoard(board: BoardStyle) {
    this.o.board = board;
  }

  /** Who talks from the next answer on. */
  usePersona(persona: PersonaId) {
    this.o.persona = persona;
  }

  /** The next sentence is in the new language. */
  setLanguage(language: Language) {
    if (language === this.o.language) return;
    const busy = this.o.conductor.busy || !!this.turn?.streaming;
    this.o.language = language;
    // Nothing was heard yet, so there is nothing to say again.
    if (this.fresh) return this.fresh.again(this.fresh.text);
    if (!busy) return;
    this.todo.unshift(...this.stopTurn());
    this.speak("language", ask.language(LANGUAGES[language].english));
  }

  private async open(question: string) {
    const turn = ++this.opening;
    this.complete = false;
    this.facts = "";
    this.wish = "";
    this.book = null;
    this.enter("thinking");
    const student = this.o.student ?? "";
    const { opening } = this.o;
    if (opening) {
      this.o.opening = null;
      this.o.fromMaterial = true;
      return this.meet(question, opening.name, opening.ready);
    }
    // Material is searched first: a lesson about a paper cannot begin with a guess.
    const own = this.o.tools?.material;
    if (this.o.fromMaterial && own) this.facts = quote(await this.collect("material", question, 6000));
    if (turn !== this.opening || this.phase === "over") return;
    this.makePlan();
    this.speak("opening", ask.opening(question, this.facts, student, this.outline(SHORT), this.shows()));
  }
  private outline(most: number) { return (this.o.fromMaterial && this.o.tools?.material && this.material()?.outline(most)) || ""; }
  /** What the student brought, as long as the lesson is about it. */
  private material(): Book | null { return this.o.book?.() ?? null; }
  private get manner(): Manner | null { const kind = this.o.fromMaterial ? this.material()?.kind : null; return kind ? MANNERS[kind] : null; }
  /** With the name of a figure that is really there, because examples are copied. */
  private own(text: string): string {
    const figures = this.material()?.figures ?? [];
    if (!text.includes("@original") && !text.includes("p3_1")) return text;
    return figures.length ? text.replaceAll("p3_1", figures[0]!.id) : `${text}\nThere are no figures in it, so nothing is shown with @original.`;
  }
  /** What is seen first. */
  private shows(): string {
    const b = this.o.fromMaterial ? this.material() : null;
    if (b?.kind === "data") return `a small @data table with the rows that matter most and one @data chart with the strongest finding. Say what the chart shows, in rounded numbers. These lines were tried out, take two of them:\n${b.views().split("\n").filter((l) => l.startsWith("@data")).slice(0, 4).join("\n")}\n`;
    if (b?.kind === "code") return "the 4 to 12 lines of the file that everything hangs on, copied exactly into @code, and no picture from the web";
    if (!b?.figures.length || (b.kind !== "paper" && b.kind !== "slides")) return "";
    return "the one figure of the document that shows it best, if there is one (@original), or a simple drawing, and one @quote with its most important sentence; name the page";
  }
  /** Figures that a part of the document has, and that were not shown yet. */
  private unseen(facts: string, section: Section): string {
    const sections = this.plan?.sections ?? [section];
    const shown = new Set(this.reader.marks().flatMap((m) => (m.kind === "picture" && m.of ? [m.of.figure] : [])));
    return (this.material()?.named(facts) ?? []).filter((f) => !shown.has(f.id) && placeOf(f, sections) === section.title).slice(0, 2).map((f) => `@original ${f.id} (page ${f.page}${f.caption ? `, "${f.caption.slice(0, 120)}"` : ""}${f.shows ? `; it shows: ${f.shows.slice(0, 260)}` : ""})`).join(" and ");
  }
  private opening = 0;
  /** What the student said they need. */
  private wish = "";
  /** Material that is being read, or was read and has not been talked about. */
  private book: "reading" | "read" | null = null;

  /** The student brought something that takes a while to read. Nobody waits in silence. */
  private async meet(question: string, name: string, ready: Promise<boolean>) {
    const turn = this.opening;
    this.book = "reading";
    this.speak("meet", ask.meet(question, name, this.o.student));
    const there = await ready;
    if (turn !== this.opening || this.phase === "over") return;
    const own = there && this.o.tools?.material;
    if (!own) {
      // It could not be read. The person was told why, and the talk goes on without it.
      this.book = null;
      this.makePlan();
      return;
    }
    this.facts = quote(await this.collect("material", this.wish ? `${question} ${this.wish}` : question, 6000));
    if (turn !== this.opening) return;
    this.book = "read";
    this.makePlan();
    this.tellSoon();
  }

  /** Comes to the point as soon as nobody is talking. */
  private tellSoon(wait = 1800) {
    clearTimeout(this.telling);
    this.telling = setTimeout(() => {
      if (this.book !== "read" || this.held || this.phase === "over") return;
      if (this.o.conductor.busy || this.turn?.streaming) return this.tellSoon(400);
      this.book = null;
      this.speak("crux", ask.crux(this.question, this.facts, this.wish, this.outline(SHORT), this.shows()));
    }, wait);
  }
  private telling: ReturnType<typeof setTimeout> | undefined;
  private complete = false;

  /** Runs a tool and remembers where its facts come from. */
  private async collect(name: ToolName, query: string, limit: number, signal?: AbortSignal, most = 6): Promise<Source[]> {
    const run = this.o.tools?.[name];
    if (!run) return [];
    await this.hooks.run("tool:before", { name, query });
    const time = AbortSignal.timeout(limit);
    const found = (await run(query, signal ? AbortSignal.any([signal, time]) : time).catch(() => [])).slice(0, most);
    if (found.length && name !== "calculate") this.o.onSources?.(found);
    await this.hooks.run("tool:after", { name, query, result: `${found.length} found` });
    return found;
  }

  /** What the student's material says about something. A quick answer matters more here than a complete one. */
  private async passages(query: string): Promise<string> {
    if (!this.o.tools?.material || AGREE.test(query) || STOP.test(query)) return "";
    return quote(await this.collect("material", query, 1500, undefined, 2));
  }

  private looked = new Map<string, Promise<string>>();
  /** What the material says about a part of the plan. Looked up once, for the drawing and for the talk. */
  private factsFor(section: Section): Promise<string> {
    const query = section.look || `${section.title}. ${section.goal}`;
    let found = this.looked.get(query);
    if (!found) this.looked.set(query, (found = this.collect("material", query, 4000).then(quote).then((facts) => {
      // A search finds a few passages. What the plan names and they leave out must not be made up.
      const more = this.manner && this.manner !== MANNERS.data ? this.material()?.sentences(query.split(/[,;]/).map((x) => x.trim()), facts) : "";
      return more ? `${facts}\n${more}` : facts;
    })));
    return found;
  }

  /** The next part of the plan, with what the material says about exactly this part. */
  private teach(section: Todo) {
    const p = this.plan!;
    const last = !this.todo.length;
    this.speak("section", async () => {
      const found = this.o.tools?.material ? await this.factsFor(section) : "";
      // It is nearly always there by now. Nobody waits long for it.
      const draft = section.again ? null : await Promise.race([this.drafts.get(section.title) ?? null, new Promise<null>((done) => setTimeout(() => done(null), this.o.conductor.busy ? 4000 : 700))]);
      const ready = draft && this.isShown(draft) ? await this.deeper(section) : draft;
      this.reader.prepare(ready?.marks ?? []);
      return ask.section(section, p, last, !!section.again, found || this.facts, this.o.depth, section.again ? unfinished(this.drawn) : "", ready?.holds, section.again ? "" : this.unseen(found || this.facts, section), this.manner && this.manner !== MANNERS.data ? this.material()?.rest(found || this.facts) : "");
    }, section);
  }

  /** Looks things up beforehand when the subject needs more than general knowledge. */
  private async research(question: string, signal: AbortSignal): Promise<string> {
    if (this.facts || !this.o.tools?.search) return this.facts;
    const { needs } = await decide(this.o.route(), question, {
      needs: {
        type: "noul", instructions: "Does a correct lesson about this need facts that must be looked up?",
        criteria: { true: "Recent events, current numbers, laws, prices, living people, products, or little known details", false: "School or university knowledge that has been settled for years" },
      },
    }, AbortSignal.any([signal, AbortSignal.timeout(1500)])).catch(() => ({ needs: { noul: 0 } }));
    if (needs.noul < 0.55) return "";
    const web = quote(await this.collect("search", question, 6000, signal));
    return (this.facts = web && `(Found on the web just now, not brought by the student.)\n${web}`);
  }

  end() {
    this.opening++;
    this.hearing++;
    this.unanswered = [];
    this.sketching.abort();
    clearTimeout(this.patience);
    clearTimeout(this.telling);
    this.planning?.abort();
    this.turn?.abort.abort();
    this.turn = null;
    this.todo = [];
    this.before = [];
    this.fresh = this.retry = null;
    this.held = false;
    this.quiet(false);
    this.o.conductor.cut();
    this.enter("over");
  }

  // ---- the student --------------------------------------------------------

  /**
   * Somebody makes a sound. It may be a question, but also a cough, the family
   * or the television. So the teacher only lowers the voice and goes on until
   * it is clear that the words are meant for the lesson. `sure`: they are.
   */
  speechStarted(sure = false) {
    clearTimeout(this.patience);
    clearTimeout(this.telling);
    this.heard = false;
    // Also while the teacher is still thinking: nobody begins to talk while somebody else does.
    if (this.held || !(this.o.conductor.busy || this.turn?.streaming || this.phase === "thinking")) return;
    // Who has just said something is probably going on with it.
    if (sure || this.fresh) this.stopToListen();
    else this.quiet(true);
  }

  private stopToListen() {
    this.quiet(false);
    this.held = true;
    this.o.conductor.hold();
    this.enter("held");
  }

  private quiet(on: boolean) {
    if (this.soft === on) return;
    this.soft = on;
    this.o.conductor.soften(on);
  }

  /** The first words of a sentence that is still being said. If they are for the teacher, the teacher stops at once. */
  async overhear(text: string) {
    if (!this.soft || this.held || this.listening) return;
    if (STOP.test(text)) return this.stopToListen();
    if (text.trim().split(/\s+/).length < 3 || AGREE.test(text)) return;
    this.listening = true;
    const mine = await this.isForMe(text).catch(() => 0);
    this.listening = false;
    if (mine > 0.6 && this.soft && !this.held) this.stopToListen();
  }
  private listening = false;

  /** If no words follow it was only noise, and the lesson goes on. */
  speechEnded() {
    clearTimeout(this.patience);
    if (this.held || this.soft) this.patience = setTimeout(() => { if (!this.heard) this.release(); }, 1500);
  }

  /** `sure`: it was typed, or said while the talk key was held, so it is for the teacher. */
  async hear(text: string, sure = false): Promise<void> {
    this.heard = true;
    clearTimeout(this.patience);
    if (!/[\p{L}\p{N}]/u.test(text)) return this.release();
    if (this.phase === "idle" || this.phase === "over") return this.start(text);
    const { fresh } = this;
    if (fresh) {
      if (AGREE.test(text)) return this.release();
      if (STOP.test(text)) return this.rest();
      if (!sure && (await this.isForMe(text, fresh.text).catch(() => 1)) < 0.3) return this.aside(text);
      if (this.fresh !== fresh) return this.hear(text, sure);
      this.o.onTurn?.(text);
      return fresh.again(`${fresh.text} ${text}`);
    }
    const during = this.held || this.o.conductor.busy || !!this.turn?.streaming;
    if (!during) {
      const n = this.hearing;
      // Whoever was asked may answer in any way. Otherwise the room is as full of talk as before.
      if (!sure && !AGREE.test(text) && (await this.isForMe(text).catch(() => 1)) < (this.isWaiting ? 0.2 : 0.4)) return this.aside(text);
      if (n !== this.hearing) return this.hear(text, sure);
      return this.reply(text, () => this.o.onTurn?.(text));
    }
    this.unanswered.push(text);
    const n = ++this.hearing;
    const all = this.unanswered.join(" ");
    const facts = this.passages(all);
    const { kind, confidence } = await this.kindOf(text, sure);
    await this.hooks.run("interrupt", { text, kind, confidence });
    // The student said more meanwhile, and that is answered together. Or the lesson was closed.
    if (n !== this.hearing) {
      if (kind === "aside") this.unanswered = this.unanswered.filter((t) => t !== text);
      return;
    }
    if (kind === "aside" && this.unanswered.length < 2) { this.unanswered = []; return this.aside(text); }
    this.unanswered = [];
    text = all;
    if (kind === "agreement") return this.release();
    if (kind === "subject" && this.o.onSubject) return this.o.onSubject(text);
    this.o.onTurn?.(text);
    const cutOff = this.stopTurn();
    if (kind === "goodbye") {
      this.todo.unshift(...cutOff);
      return this.farewell(text);
    }
    if (kind === "stop") {
      this.todo.unshift(...cutOff);
      return this.enter("listening");
    }
    if (kind === "subject") {
      this.plan = null;
      this.todo = [];
      return this.begin(text);
    }
    this.todo.unshift(...cutOff);
    this.answer(text, facts);
  }

  /** It was not for the teacher. */
  private aside(text: string) {
    this.release();
    this.o.onAside?.(text);
  }

  /** The student has had enough for today. What was not taught stays for another time. */
  private farewell(text: string) {
    this.planning?.abort();
    this.chatting = false;
    this.lastQuestion = "";
    this.over = true;
    this.speak("goodbye", ask.goodbye(text));
  }
  /** The student said goodbye, so nothing begins by itself. */
  private over = false;

  /** Answers a question that came in the middle of something. */
  private answer(text: string, facts: Promise<string>) {
    const from = this.messages.length;
    const drew = this.takeDrew();
    this.fresh = { text, again: (all) => { this.undo(from); if (drew) this.note(drew); this.answer(all, this.passages(all)); } };
    this.speak("interruption", async () => ask.interruption(text, describe(this.drawn), drew, await facts, this.o.depth));
  }

  /** Forgets an answer that nobody has heard, and the question for it. */
  private undo(from: number) {
    this.hearing++;
    this.fresh = null;
    this.todo.unshift(...this.stopTurn());
    this.messages.length = Math.min(from, this.messages.length);
  }

  /** Counts what the student says, so that only the newest is answered. */
  private hearing = 0;
  private unanswered: string[] = [];

  private release() {
    this.quiet(false);
    if (!this.held) return;
    this.held = false;
    this.o.conductor.release();
    this.enter(this.o.conductor.busy ? "teaching" : "thinking");
    this.next();
  }

  /** What the judge has to know about the moment in which something was heard. */
  private moment(text: string, before = "") {
    const { lastQuestion, lastSaid } = this;
    return `A voice teacher explains "${this.question}" to a student at home. The microphone picks up everything in the room, also talk that is not meant for the teacher.\n${lastQuestion || this.isWaiting ? `The teacher has asked the student and waits for the answer: "${lastQuestion || lastSaid}"` : `The teacher just said: "${lastSaid}"`}\n${before ? `The student said just before: "${before}"\n` : ""}The microphone heard: "${text}"`;
  }

  /** How sure it is, from 0 to 1, that words are said to the teacher. */
  async isForMe(text: string, before = ""): Promise<number> {
    return (await decide(this.o.route(), this.moment(text, before), { forme: FOR_ME }, AbortSignal.timeout(1200))).forme.noul;
  }

  private async kindOf(text: string, sure: boolean): Promise<{ kind: "agreement" | "question" | "subject" | "stop" | "goodbye" | "aside"; confidence: number }> {
    if (AGREE.test(text)) return { kind: "agreement", confidence: 1 };
    if (STOP.test(text)) return { kind: "stop", confidence: 1 };
    if (isBye(text)) return { kind: "goodbye", confidence: 1 };
    try {
      const { kind, forme } = await decide(this.o.route(), this.moment(text), {
        forme: FOR_ME,
        kind: {
          type: "choice", instructions: "If it was said to the teacher, what does the student want?",
          criteria: {
            agreement: "Only shows that they are listening or agree; the teacher should go on",
            question: "Asks or remarks something about this lesson, or did not understand something",
            subject: "Wants to learn about a completely different subject now",
            stop: "Wants the teacher to stop talking",
          },
        },
      }, AbortSignal.timeout(1500));
      if (!sure && forme.noul < 0.5) return { kind: "aside", confidence: 1 - forme.noul };
      // Nobody is silenced or sent to another lesson by a guess.
      if (kind.choice !== "question" && kind.confidence < 0.5) return { kind: sure || forme.noul > 0.7 ? "question" : "aside", confidence: kind.confidence };
      return { kind: kind.choice, confidence: kind.confidence };
    } catch {
      // Answering is the safe choice: nothing of the lesson is lost.
      return { kind: "question", confidence: 0 };
    }
  }

  /** The student said something while the teacher was silent. `taken` is called when it belongs to this lesson. */
  private async reply(text: string, taken?: () => void) {
    const n = ++this.hearing;
    const from = this.messages.length;
    const drew = this.takeDrew();
    const { chatting, wish, book, lastQuestion: asked } = this;
    this.fresh = {
      text, again: (all) => {
        this.undo(from);
        Object.assign(this, { chatting, wish, book, lastQuestion: asked });
        if (drew) this.note(drew);
        void this.reply(all);
      },
    };
    if (isBye(text)) { taken?.(); return this.farewell(text); }
    this.over = false;
    if (chatting) {
      taken?.();
      this.chatting = false;
      // "Yes, go on" needs no words in between.
      const agrees = AGREE.test(text);
      if (!agrees) this.wish = [wish, text].filter(Boolean).join(" ");
      if (book === "read") {
        if (!agrees) this.replan();
        this.book = null;
        return this.speak("crux", ask.crux(this.question, this.facts, this.wish, this.outline(SHORT), this.shows()));
      }
      if (book) return this.speak("meanwhile", ask.meanwhile(text));
      if (agrees && this.plan && this.todo.length) return this.goOn();
      if (!agrees) this.replan();
      // A question about the document is answered from the document, here as everywhere.
      const facts = this.passages(text);
      return this.speak("steer", async () => ask.steer(text, drew, await facts, !!this.material()));
    }
    this.lastQuestion = "";
    const facts = this.passages(text);
    // After the end, or when nothing was asked, it may be the beginning of something else.
    if ((!asked || this.complete) && text.trim().split(/\s+/).length > 2) {
      this.enter("thinking");
      const elsewhere = await this.isElsewhere(text);
      if (n !== this.hearing) return;
      if (elsewhere && this.o.onSubject) return this.o.onSubject(text);
    }
    taken?.();
    if (asked && !isOffer(asked)) void this.judge(asked, text, n);
    this.speak("reply", async () => ask.reply(text, asked, drew, await facts, this.plan?.worked, this.o.depth));
  }

  private isElsewhere(text: string): Promise<boolean> {
    return decide(this.o.route(), `A teacher has explained "${this.question}". Afterwards the student says: "${text}"`, {
      kind: {
        type: "choice", instructions: "What does the student want?",
        criteria: { question: "Answers, or asks or remarks something about this lesson", subject: "Wants to learn about a completely different subject now" },
      },
    }, AbortSignal.timeout(1200)).then(({ kind }) => kind.choice === "subject" && kind.confidence > 0.6, () => false);
  }

  /** Runs beside the teacher's reaction. What was not understood changes the rest of the lesson. */
  private async judge(asked: string, text: string, n: number) {
    const understood = await decide(this.o.route(), `Lesson: ${this.question}\nTeacher asks: ${asked}\nStudent answers: ${text}`, {
      right: { type: "noul", instructions: "Does the answer show that the student understood?", criteria: { true: "The reasoning is right, even if the words are loose", false: "Wrong, a guess without a reason, or does not know" } },
      test: { type: "noul", instructions: "Does the teacher's question test the subject?", criteria: { true: "It asks for a fact, a reason or a prediction about the subject", false: "It asks what the student wants, needs, knows already or would like next" } },
    }, AbortSignal.timeout(3000)).then((a) => (a.test && a.test.noul < 0.5 ? null : a.right.noul), () => null);
    if (n !== this.hearing || understood === null || this.phase === "over") return;
    this.o.onUnderstood?.(asked, understood);
    if (understood < 0.4 && this.todo.length && !this.planning) this.replan(`${asked} The student said: ${text}`);
  }
  private lastQuestion = "";
  /** The teacher asked something that is not a test: what is needed, or what is known already. */
  private chatting = false;

  /** What was planned did not know yet what the student wants. */
  private replan(stuck = "") {
    this.before = [...this.before, ...this.todo];
    this.todo = [];
    this.makePlan(stuck);
  }

  // ---- the conductor ------------------------------------------------------

  /** A mark is really on the board now. */
  markDrawn(mark: Mark) {
    this.drawn.push(mark);
  }

  beatStarted() {
    this.fresh = null;
    if (!this.held) this.enter("teaching");
  }

  beatEnded(beat: Beat) {
    if (beat.say) this.lastSaid = beat.say;
    for (const t of [this.previous, this.turn]) if (beat.say && t?.beats.delete(beat.id)) t.spoken++;
    if (!this.previous?.beats.size) this.previous = null;
    if (beat.ask) {
      if (CHAT.has(this.turn?.reason ?? "")) this.chatting = true;
      else this.lastQuestion = beat.say;
    }
    void this.hooks.run("beat:spoken", { beat });
    this.next();
  }

  /** Everything that was written so far has been said. */
  allSaid() {
    if (this.turn?.streaming) return this.enter("thinking");
    this.next();
    if (this.turn?.streaming) return;
    if (this.book === "read") this.tellSoon();
    if (!this.complete && (this.turn?.reason === "goodbye" || (this.turn?.asked && !CHAT.has(this.turn.reason) && !this.book && !this.todo.length && !this.planning))) {
      this.complete = true;
      void this.hooks.run("lesson:end", { title: this.plan?.title ?? this.question });
      this.o.onComplete?.();
    }
    this.enter(this.waitingForPlan() ? "thinking" : "listening");
  }

  // ---- the teacher --------------------------------------------------------

  private waitingForPlan() {
    return !!this.planning && !this.turn?.asked && !this.turn?.failed;
  }

  private makePlan(stuck = "") {
    this.planning?.abort();
    const abort = new AbortController();
    this.planning = abort;
    this.planFailed = false;
    const { question, wish, before, plan: old } = this;
    const taught = stuck && old ? old.sections.filter((s) => !before.some((b) => b.title === s.title)) : [];
    this.research(question, abort.signal)
      .then((facts) => {
        const outline = this.outline(LONG);
        const brief: Brief = { question, facts: outline ? "" : facts, outline, student: this.o.student ?? "", wish, taught: taught.map((s) => s.title), stuck, words: (this.o.board ?? USUAL).words, ...(this.o.depth && { depth: this.o.depth }), ...(this.manner && this.manner !== MANNERS.data && this.manner !== MANNERS.photo && { most: this.material()!.sections }), ...(this.manner && { manner: this.own(this.manner.plan), ...(this.manner.visual && { visual: `${this.manner.visual}\nTried out:\n${this.material()?.views()}` }) }) };
        return plan(this.o.route(), brief, this.o.language, this.manner === MANNERS.data ? [] : this.o.skills ?? [], abort.signal, (usage) => void this.hooks.run("usage", { model: TEACHER, usage }));
      })
      .then((p) => {
        if (abort.signal.aborted) return;
        this.plan = taught.length ? { ...p, title: old!.title, sections: [...taught, ...p.sections] } : p;
        this.before = [];
        this.todo.push(...p.sections);
        this.draftAll(p.sections);
        if (p.worked) {
          const mine = this.plan;
          solve(this.o.route(), question, AbortSignal.any([this.sketching.signal, AbortSignal.timeout(40_000)]), (usage) => void this.hooks.run("usage", { model: "glm5.3-flash", usage }))
            .then((s) => { if (s && this.plan === mine) mine.worked = s; }, () => {});
        }
        this.o.onPlan?.(this.plan);
      }, (error) => {
        if (abort.signal.aborted) return;
        this.o.onPlanFailed?.(error);
        // The plan there was is better than none.
        if (this.before.length) this.todo.push(...this.before.splice(0));
        else this.planFailed = true;
      })
      .finally(() => {
        if (this.planning !== abort) return;
        this.planning = null;
        this.next();
      });
  }

  /** Asks for the next part while the last sentences of this one are still heard. */
  private next() {
    if (this.book || this.held || !this.turn || this.turn.streaming || this.turn.asked || this.turn.failed || this.o.conductor.pending > 2) return;
    if (this.over) return;
    const section = this.plan && this.todo.shift();
    if (section) return this.teach(section);
    if (this.planFailed) {
      this.planFailed = false;
      this.speak("rest", ask.rest(this.o.depth));
    }
  }

  /** Stops everything and forgets what was not said. Answers with the sections that are not finished. */
  private stopTurn(): (Section & { again?: boolean })[] {
    const { turn, previous } = this;
    this.turn = this.previous = null;
    this.held = false;
    this.quiet(false);
    this.o.conductor.cut();
    // Marks that were written but never drawn are not on the board.
    this.troubles.push(...this.reader.troubles);
    this.reader = new ChalkReader();
    this.reader.restore(this.drawn);
    this.beats.close();
    turn?.abort.abort();
    const open: (Section & { again?: boolean })[] = [];
    if (previous?.section) open.push({ ...previous.section, again: true });
    if (turn?.section) open.push({ ...turn.section, again: turn.section.again || turn.spoken > 0 });
    // A section nobody heard was never taught.
    if (turn?.section && !turn.spoken) this.messages.length = turn.from;
    else if (turn) this.remember(turn);
    if (previous) this.remember(previous);
    return open;
  }

  private remember(turn: Turn) {
    const content = saidPart(turn.script, turn.spoken) || "(interrupted)";
    if (turn.answer) turn.answer.content = content;
    else this.messages.push({ role: "assistant", content });
  }

  /** A table has rows and no pages. */
  private cite = (text: string) => (this.manner === MANNERS.data ? text.replace(/,? (and |, )?name the page( when you use it| inside a sentence)?/gi, (_, and: string | undefined) => `${and ?? ""} say "in your table"`)
    : this.manner === MANNERS.slides ? text.replace(/name the page/g, "name the slide")
    : this.manner === MANNERS.code ? text.replace(/name the page/g, "name the function") : text);

  private speak(reason: string, words: Words, section: Todo | null = null) {
    this.retry = null;
    if (this.turn?.streaming) this.stopTurn();
    const from = this.messages.length;
    const told: Message = { role: "user", content: typeof words === "string" ? this.cite(words) : "Go on." };
    this.messages.push(told);
    this.chatting = false;
    if (this.turn?.beats.size) this.previous = this.turn;
    const turn: Turn = { abort: new AbortController(), reason, section, script: "", spoken: 0, beats: new Set(), streaming: true, asked: false, failed: false, from, answer: null };
    this.turn = turn;
    if (!this.o.conductor.busy) this.enter("thinking");
    const go = async () => {
      if (typeof words !== "string") told.content = this.cite(await words());
      if (!turn.abort.signal.aborted) await this.write(turn);
    };
    go().catch((error) => {
      if (turn.abort.signal.aborted) return;
      turn.streaming = false;
      turn.failed = true;
      this.fresh = null;
      this.reader.discard();
      this.take(this.spreader.end(), turn, false);
      // What was written completely is still said, and the teacher has to know it.
      const whole = turn.script.slice(0, turn.script.lastIndexOf("\n") + 1).trim();
      if (whole) this.messages.push((turn.answer = { role: "assistant", content: whole }));
      else this.messages.length = turn.from;
      // Nothing of the plan may get lost, and "Go on" begins here.
      if (section) this.todo.unshift({ ...section, again: !!section.again || !!whole });
      else this.retry = () => this.speak(reason, words);
      turn.section = null;
      this.o.onTrouble?.(error);
      if (!this.o.conductor.busy) this.enter("listening");
    });
  }

  private async write(turn: Turn, depth = 0): Promise<void> {
    const { signal } = turn.abort;
    // A table is analysed. Ways to tell a story do not fit.
    const skill = this.manner === MANNERS.data ? null : this.o.skills?.find((s) => s.name === this.plan?.skill) ?? null;
    const tools = depth < 3 ? (Object.keys(this.o.tools ?? {}) as ToolName[]) : [];
    const messages: Message[] = [{ role: "system", content: instructions(this.o.language, skill, tools, this.o.student, this.o.depth, this.o.board, personaOf(this.o.persona), this.manner && { ...this.manner, teacher: this.own(this.manner.teacher) }) }, ...this.recent(turn.from)];
    this.reader.book = this.material();
    await this.hooks.run("turn:before", { messages, reason: turn.reason });
    const began = performance.now();
    let firstWord = 0;
    let part = "";
    let tool: Extract<Line, { type: "tool" }> | null = null;
    let cut = false;
    let spoke = 0;
    const spreader = (this.spreader = new Spreader());
    const stream = streamChat(this.o.route(), { model: TEACHER, messages: this.inLanguage(messages), signal, maxTokens: 5000, temperature: 0.4, onCut: () => { cut = true; }, onUsage: (usage) => void this.hooks.run("usage", { model: TEACHER, usage }) });
    for await (const text of stream) {
      if (signal.aborted) return;
      firstWord ||= performance.now() - began;
      part += text;
      turn.script += text;
      const lines = this.reader.feed(text).flatMap((l) => spreader.take(l));
      // A slow model must not leave a silence: what is there by now is played.
      if (lines.some((l) => l.type === "say")) spoke = performance.now();
      else if (spoke && performance.now() - spoke > PATIENCE) { lines.push(...spreader.end()); spoke = performance.now(); }
      await this.charts(lines);
      if (signal.aborted) return;
      tool = this.take(lines, turn, tools.length > 0);
      if (tool || turn.asked) break;
    }
    if (signal.aborted) return;
    if (!tool && !turn.asked) {
      const rest = cut ? [] : this.reader.end();
      const lines = [...rest.flatMap((l) => spreader.take(l)), ...spreader.end()];
      await this.charts(lines);
      if (signal.aborted) return;
      tool = this.take(lines, turn, tools.length > 0);
    }
    this.reader.discard();
    // While the first sentence is heard, somebody writes down what the others hold.
    if (!tool) this.fill(turn);
    turn.answer = { role: "assistant", content: part.trim() || "(nothing)" };
    this.messages.push(turn.answer);
    await this.hooks.run("turn:after", { reason: turn.reason, script: part, firstWord, total: performance.now() - began });
    if (tool) {
      const { name, query } = tool;
      const found = await this.collect(name, query, 8000, signal);
      if (signal.aborted) return;
      this.messages.push({ role: "user", content: ask.tool(name, query, quote(found) || "Nothing was found. Say so and teach from what you know for certain.") });
      turn.answer = null;
      turn.script += "\n";
      return this.write(turn, depth + 1);
    }
    if (!turn.script.trim()) throw new SarvamError("busy", "The teacher said nothing");
    turn.streaming = false;
    if (!this.o.conductor.busy) this.allSaid();
    else this.next();
  }

  /** What is said in a turn, and whether the board moves with it. */
  private spoken = new Map<number, Spoken>();

  /**
   * Gives the silent sentences of a turn their notes. The voice does not wait
   * for it: a note comes to its sentence as long as that has not been heard.
   */
  private fill(turn: Turn) {
    const spoken = [...this.spoken.values()].filter((s) => turn.beats.has(s.id));
    this.spoken.clear();
    if (WITHOUT_NOTES.has(turn.reason) || !silent(spoken).length) return;
    const { signal } = turn.abort;
    const { reader } = this;
    const words = (this.o.board ?? USUAL).words, { english } = LANGUAGES[this.o.language];
    const language = this.o.language === "en-IN" || words === "english" ? "Write in simple English, whatever language is spoken."
      : words === "voice" ? `Write in ${english}, in its own script; technical names stay English.`
      : `Write names, terms and numbers in English, in Latin letters, and the explaining words in ${english}, in its own script.`;
    // Also what is written in this turn, but not drawn yet.
    const there = reader.marks().slice(-60);
    takeNotes(this.o.route(), { lesson: this.plan?.title ?? this.question, spoken, there, language, reader, signal: AbortSignal.any([signal, AbortSignal.timeout(12_000)]), onUsage: (usage) => void this.hooks.run("usage", { model: TEACHER, usage }) })
      .then((notes) => {
        if (signal.aborted || reader !== this.reader) return;
        for (const { id, mark } of notes) {
          // What was said already is not written afterwards.
          if (!turn.beats.has(id)) continue;
          this.o.conductor.mark(id, mark);
          this.o.onNote?.(id, mark);
          if (turn.answer) turn.answer.content = withNote(turn.answer.content, spoken.find((s) => s.id === id)!.say, asLine(mark));
        }
      }, () => { /* The lesson is good without them. */ });
  }

  /** The same numbers are on the board already, for example since the opening. */
  private isShown(r: Ready): boolean {
    const same = (m: Mark) => (m.kind === "chart" ? JSON.stringify([m.data, m.more]) : "");
    const main = r.marks.find((m) => m.kind === "chart");
    return !!main && this.drawn.some((m) => m.kind === "chart" && same(m) === same(main));
  }
  /** Another look at the same question, from the table itself, that no section has. */
  private async deeper(section: Section): Promise<Ready | null> {
    const book = this.material(), taken = this.plan?.sections.map((s) => s.draw).join("\n") ?? "";
    const words = (t: string) => t.toLowerCase().match(/[\p{L}\p{M}]{3,}/gu) ?? [];
    const about = new Set(words(section.title));
    const query = (line: string) => line.replace(/^@data \w+ "[^"]*" /, "");
    const lines = (book?.views() ?? "").split("\n").filter((l) => /^@data (bar|line|share|dots)/.test(l) && !taken.includes(query(l)))
      .map((line) => ({ line, fits: words(line).filter((w) => about.has(w)).length + (/ split /.test(line) ? 1 : 0) })).sort((a, b) => b.fits - a.fits);
    for (const { line } of lines) {
      const nth = this.drafts.size + ++this.extra;
      const made = await draught(this.o.route(), { lesson: this.question, section: { ...section, draw: line }, nth, facts: "", before: [], language: this.o.language, words: (this.o.board ?? USUAL).words, signal: this.sketching.signal, onUsage: () => {}, book }).catch(() => null);
      if (made && !this.isShown(made)) return made;
    }
    return null;
  }
  private extra = 0;

  /** Drawings of the sections to come, made while the ones before are taught. */
  private drafts = new Map<string, Promise<Ready | null>>();
  private known: string[] = [];
  private draftAll(sections: Section[]) {
    const { signal } = this.sketching;
    let before: Promise<unknown> = Promise.resolve();
    for (const section of sections) {
      if (this.drafts.has(section.title)) continue;
      const nth = this.drafts.size + 1;
      const made = async () => {
        const facts = this.o.tools?.material ? await this.factsFor(section) : this.facts;
        const ready = await draught(this.o.route(), {
          lesson: this.question, section, nth, facts, before: [...this.known], language: this.o.language, words: (this.o.board ?? USUAL).words,
          signal: AbortSignal.any([signal, AbortSignal.timeout(45_000)]), onUsage: (usage) => void this.hooks.run("usage", { model: "glm5.3-flash", usage }), draw: this.o.onChart,
          book: this.material(), own: this.unseen(facts, section), ...(this.manner && { manner: this.manner.draw }),
        });
        if (ready) this.known.push(ready.holds.slice(0, 90));
        return ready;
      };
      // The first two at once, because the first is needed soon; then one after another.
      const wait = nth > 2 ? before : Promise.resolve();
      const job = wait.then(made).catch(() => null);
      before = job;
      this.drafts.set(section.title, job);
    }
  }

  /** Diagrams are drawn before anything of them is played. */
  private async charts(lines: Line[]) {
    const all = lines.flatMap((l) => (l.type === "mark" && l.mark.kind === "mermaid" && !l.mark.drawn ? [l.mark] : []));
    if (!all.length || !this.o.onChart) return;
    await Promise.race([Promise.all(all.map((m) => this.o.onChart!(m).catch(() => {}))), new Promise((done) => setTimeout(done, 5000))]);
    for (const m of all) if (!m.drawn) { this.lostCharts.add(m.id); this.troubles.push({ line: `@mermaid ${m.id}`, reason: "mermaid cannot draw it", fixed: false }); }
  }
  /** Diagrams that nobody can see. */
  private lostCharts = new Set<string>();

  private take(lines: Line[], turn: Turn, mayLook: boolean) {
    for (const line of lines) {
      if (line.type === "mark" && (line.mark.kind === "mermaid" ? this.lostCharts.has(line.mark.id) : line.mark.kind === "show" && this.lostCharts.has(line.mark.diagram))) continue;
      if (line.type === "make") { this.o.onMake?.(line.what); continue; }
      // Whoever says goodbye is not asked anything any more.
      if (line.type === "ask" && turn.reason === "goodbye") continue;
      if (line.type === "style") {
        const now = this.o.board ?? USUAL;
        this.o.board = { words: line.words ?? now.words, notes: line.notes ?? now.notes, look: line.look ?? now.look ?? "balanced" };
        this.o.onBoard?.(this.o.board);
      }
      for (const e of this.beats.take(line)) {
        // After some searches it has to do with what it has found.
        if (e.type === "tool") { if (mayLook) return line as Extract<Line, { type: "tool" }>; continue; }
        if (e.type === "beat") {
          if (e.beat.say) { turn.beats.add(e.beat.id); this.spoken.set(e.beat.id, { id: e.beat.id, say: e.beat.say, marked: !!e.beat.ask }); }
          this.o.conductor.add({ ...e.beat, marks: [...e.beat.marks] });
        } else {
          if (e.mark.kind === "sketch") this.sketch(e.mark.id, e.mark.brief);
          if (e.mark.kind === "picture") {
            if (this.o.onPicture) this.o.onPicture(e.mark.id, e.mark.query, e.mark.text, e.mark.of);
            else this.sketch(e.mark.id, e.mark.query);
          }
          const heard = this.spoken.get(e.beat);
          if (heard) heard.marked = true;
          this.o.conductor.mark(e.beat, e.mark);
        }
      }
      if (line.type === "ask") {
        turn.asked = true;
        return null;
      }
    }
    return null;
  }

  /** No picture was found, so a figure is built. */
  buildInstead(id: string, brief: string) {
    this.sketch(id, brief);
  }

  /** Something the student put on the board. The teacher can point at it. */
  put(mark: Mark) {
    this.drawn.push(mark);
    this.reader.restore([mark]);
  }

  /** Starts as soon as the line is written, long before the pen gets there. */
  private sketch(id: string, brief: string) {
    illustrate(this.o.route(), brief, this.question, this.sketching.signal, (usage) => void this.hooks.run("usage", { model: "glm5.3-flash", usage }), LANGUAGES[this.o.language].english)
      .then((made) => this.o.onFigure?.(id, made), () => { if (!this.sketching.signal.aborted) this.o.onFigure?.(id, null); });
  }

  /** The language stands at the very end: a model that reads English instructions tends to answer in English. */
  private inLanguage(messages: Message[]): Message[] {
    const last = messages.at(-1);
    if (this.o.language === "en-IN" || last?.role !== "user") return messages;
    const { english } = LANGUAGES[this.o.language];
    const words = (this.o.board ?? USUAL).words;
    const board = words === "english" ? `Everything on the board is English, in Latin letters: every @ line except @ask, the panel title, and every line of a @write passage.`
      : words === "voice" ? `Write on the board in ${english} too. Only technical names stay English, in Latin letters.`
      : `On the board, panel titles, technical names and names in diagrams are English, in Latin letters, and the explaining words are ${english}.`;
    return [...messages.slice(0, -1), { ...last, content: `${last.content}\n(Every ">" line and @ask is ${english}, in its own script, never in Latin letters. Only technical terms may stay English. ${board})` }];
  }

  /** The start of the lesson and its latest part: the model has room for 32,000 tokens. */
  private recent(from: number): Message[] {
    // Quotations fill the room quickly. In earlier turns the teacher's own words about them are enough.
    const all = this.messages.map((m, i) => (i < from && m.role === "user" ? { ...m, content: m.content.replace(/<quoted>[\s\S]*?<\/quoted>/g, "(a quotation that was shown here)") } : m));
    // What was said last matters most, so the room is filled from the end.
    const size = all.map((m) => tokens(m.content) + 4);
    let room = 20_000 - (size[0] ?? 0) - (size[1] ?? 0);
    let first = all.length;
    while (first > 0 && (all.length - first < 2 || room - size[first - 1]! > 0)) room -= size[--first]!;
    if (first <= 2) return [...all];
    // The cut part begins with the student, so that the roles keep alternating.
    const tail = all.slice(first);
    while (tail[0] && tail[0].role !== "user") tail.shift();
    return [...all.slice(0, 2), ...tail];
  }

  private enter(phase: Phase) {
    if (this.phase === phase) return;
    this.phase = phase;
    this.o.onPhase?.(phase);
  }
}

/** The script with one more line after a sentence. */
function withNote(script: string, say: string, note: string): string {
  const lines = script.split("\n");
  const i = lines.findIndex((l) => /^\s*>/.test(l) && l.replace(/^\s*>/, "").replace(/[*_`#]+/g, " ").replace(/\s+/g, " ").trim() === say);
  if (i >= 0) lines.splice(i + 1, 0, note);
  return lines.join("\n");
}

/** The script up to the last sentence that was heard to its end. */
export function saidPart(script: string, sentences: number): string {
  const out: string[] = [];
  let n = 0;
  for (const line of script.split(/\r?\n/)) {
    if (/^\s*(>|@ask\b)/.test(line) && ++n > sentences) break;
    out.push(line);
  }
  return out.join("\n").trim();
}
