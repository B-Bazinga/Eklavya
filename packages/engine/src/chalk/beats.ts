import type { Beat, Line, Mark } from "./types";

/**
 * Groups lines into beats. A sentence is given out at once, because the voice
 * needs it as early as possible; the marks that belong to it follow one by one.
 */
export type BeatEvent =
  | { type: "beat"; beat: Beat }
  | { type: "mark"; beat: number; mark: Mark }
  | { type: "tool"; name: string; query: string };

export class BeatMaker {
  private current: Beat | null = null;

  constructor(private nextId = 0) {}

  take(line: Line): BeatEvent[] {
    if (line.type === "tool") return [line];
    if (line.type === "style" || line.type === "make") return [];
    if (line.type === "mark") {
      // Marks before the first sentence are drawn in a beat without words.
      // So is a new panel: the eye must not leave before the sentence is over.
      const opened = this.current && !(line.mark.kind === "panel" && this.current.say) ? [] : this.open("");
      this.current!.marks.push(line.mark);
      return [...opened, { type: "mark", beat: this.current!.id, mark: line.mark }];
    }
    return this.open(line.text, line.type === "ask");
  }

  /** Marks that come now belong to a new beat. */
  close() {
    this.current = null;
  }

  private open(say: string, ask = false): BeatEvent[] {
    this.current = ask ? { id: this.nextId++, say, marks: [], ask } : { id: this.nextId++, say, marks: [] };
    return [{ type: "beat", beat: this.current }];
  }
}
