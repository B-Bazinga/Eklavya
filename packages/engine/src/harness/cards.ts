import { createEmptyCard, fsrs, Rating, type Card as Memory, type Grade } from "ts-fsrs";
import type { CardText } from "./kit";

export type Card = CardText & { id: string; memory: Memory };
export const GRADES = ["again", "hard", "good", "easy"] as const;
export type Answer = (typeof GRADES)[number];

const planner = fsrs({ request_retention: 0.9, enable_fuzz: false });
const RATING: Record<Answer, Grade> = { again: Rating.Again, hard: Rating.Hard, good: Rating.Good, easy: Rating.Easy };

export const newCard = (c: CardText, id: string, now = new Date()): Card => ({ ...c, id, memory: createEmptyCard(now) });

/** The card after an answer; it comes back shortly before it would be forgotten. */
export const answer = (c: Card, a: Answer, now = new Date()): Card => ({ ...c, memory: planner.next(c.memory, now, RATING[a]).card });

export const due = (cards: Card[], now = new Date()): Card[] =>
  cards.filter((c) => new Date(c.memory.due) <= now).sort((a, b) => +new Date(a.memory.due) - +new Date(b.memory.due));

/** "10 min", "3 days": when each answer would bring the card back. */
export function preview(c: Card, now = new Date()): Record<Answer, string> {
  return Object.fromEntries(GRADES.map((a) => {
    const minutes = Math.max(1, Math.round((+new Date(answer(c, a, now).memory.due) - +now) / 60_000));
    const [n, unit] = minutes < 60 ? [minutes, "min"] : minutes < 1440 ? [Math.round(minutes / 60), "h"] : [Math.round(minutes / 1440), "day"];
    return [a, `${n} ${unit}${unit === "day" && n > 1 ? "s" : ""}`];
  })) as Record<Answer, string>;
}
