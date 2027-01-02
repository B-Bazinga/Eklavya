/** The pens on the board. Meanings are listed in docs/DESIGN.md. */
export const PENS = ["ink", "peacock", "leaf", "turmeric", "sindoor", "jamun"] as const;
export type Pen = (typeof PENS)[number];

export const SHAPES = ["box", "round", "circle", "diamond", "plain", "cloud"] as const;
export type Shape = (typeof SHAPES)[number];

/** In which language the board is written: like the voice, in English, or both mixed. */
export type BoardWords = "voice" | "english" | "mix";
/** What is written beside the drawings: short points, whole sentences, or what an exam asks for. */
export type NoteStyle = "points" | "full" | "exam";
/** What there is more of: drawings and pictures, or sentences. */
export type BoardLook = "balanced" | "pictures" | "words";
export type BoardStyle = { words: BoardWords; notes: NoteStyle; look?: BoardLook };

export type Cell = { col: number; row: number };

/** Something drawn on the board. `id` is unique within a lesson. */
export type Mark =
  | { kind: "panel"; id: string; text: string }
  | { kind: "heading"; id: string; text: string; pen: Pen }
  | { kind: "note"; id: string; text: string; pen: Pen }
  | { kind: "bullet"; id: string; text: string; pen: Pen }
  /** A name and what it means. */
  | { kind: "term"; id: string; text: string; means: string; pen: Pen }
  /** A number that matters, large, and what it counts. */
  | { kind: "fact"; id: string; text: string; means: string; pen: Pen }
  /** Numbers that are compared, that change, or that are parts of a whole. */
  | { kind: "chart"; id: string; text: string; form: "bar" | "line" | "share" | "dots"; unit: string; data: { label: string; value: number; x?: number }[];
      /** More rows of numbers beside the first, which is called `name`. Null where there is none. */
      name?: string; more?: { name: string; values: (number | null)[] }[];
      /** What is left out, in a few words. */
      note?: string;
      /** For dots: what goes to the right and what goes up, and how closely they go together, from -1 to 1. */
      axes?: [string, string]; unitX?: string; fits?: number }
  /** Words from the student's document, exactly as they stand there. */
  | { kind: "quote"; id: string; text: string; page?: number; source: string }
  | { kind: "math"; id: string; tex: string; pen: Pen }
  | { kind: "code"; id: string; text: string }
  /** A passage in full sentences. A line that begins with "- " is a point. */
  | { kind: "write"; id: string; text: string; title?: string }
  | { kind: "divider"; id: string }
  | { kind: "table"; id: string; head: string[]; /** What will stand in it, so that its place can be kept. */ rows?: string[][] }
  | { kind: "row"; id: string; table: string; cells: string[] }
  /** `nodes` and `edges` are its parts. They are known before the first one is drawn, so that the whole can be arranged at once. */
  | { kind: "diagram"; id: string; cols: number; rows: number; text: string; nodes?: Extract<Mark, { kind: "node" }>[]; edges?: Extract<Mark, { kind: "edge" }>[] }
  | { kind: "node"; id: string; diagram: string; text: string; cell: Cell; shape: Shape; pen: Pen; /** A pictogram, or "none". */ icon?: string; /** The one that matters most. */ big?: true }
  | { kind: "edge"; id: string; diagram: string; from: string; to: string; text: string; pen: Pen; dashed: boolean }
  /** A diagram in the language of mermaid. `drawn` is its picture; it is made before the diagram is shown. */
  | { kind: "mermaid"; id: string; text: string; source: string; type: string; parts: { id: string; text: string }[]; links: { from: string; to: string }[]; drawn?: Drawn }
  /** A thing in such a diagram appears. Its name is `diagram.part`. */
  | { kind: "show"; id: string; diagram: string; part: string; text: string }
  | { kind: "cycle"; id: string; text: string; steps: number }
  | { kind: "step"; id: string; cycle: string; text: string; index: number; pen: Pen; icon?: string }
  | { kind: "timeline"; id: string; text: string; events: number }
  | { kind: "event"; id: string; timeline: string; when: string; text: string; index: number; pen: Pen }
  | { kind: "plot"; id: string; fn: string; from: number; to: number; text: string; pen: Pen }
  /** An isometric figure that is built for the lesson. */
  | { kind: "sketch"; id: string; brief: string; text?: string }
  /** A real picture. `query` is what to look for; it is empty when the student brought it. */
  | { kind: "picture"; id: string; query: string; text: string; /** It is a figure of the student's document: which document, which figure, on which page. */ of?: { material: string; figure: string; page: number } }
  | { kind: "circle"; id: string; target: string; pen: Pen }
  | { kind: "box"; id: string; target: string; pen: Pen }
  | { kind: "underline"; id: string; target: string; pen: Pen }
  | { kind: "highlight"; id: string; target: string; pen: Pen }
  | { kind: "strike"; id: string; target: string; pen: Pen }
  | { kind: "point"; id: string; target: string; pen: Pen }
  | { kind: "arrow"; id: string; from: string; to: string; text: string; pen: Pen };

/** The picture of a mermaid diagram: its svg, its size, and where its things are in it. */
export type Drawn = { svg: string; w: number; h: number; parts: Record<string, { x: number; y: number; w: number; h: number }> };

export type MarkKind = Mark["kind"];

/** One line of chalk script, understood. */
export type Line =
  /** The student wants something to study with. */
  | { type: "make"; what: "notes" | "cards" | "quiz" | "podcast" }
  | { type: "say"; text: string }
  | { type: "mark"; mark: Mark }
  | { type: "ask"; text: string }
  /** The student wants the notes another way from now on. */
  | { type: "style"; words: BoardWords | null; notes: NoteStyle | null; look?: BoardLook | null }
  | { type: "tool"; name: "search" | "material" | "recall" | "calculate"; query: string };

/** One spoken sentence and the marks drawn while it is spoken. */
export type Beat = { id: number; say: string; marks: Mark[]; ask?: boolean };

export type Trouble = { line: string; reason: string; fixed: boolean };
