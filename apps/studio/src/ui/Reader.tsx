import type { Classroom } from "../live/classroom";
import { store, type Lesson } from "../live/store";
import { due, type Answer, type Card, answer } from "@eklavya/engine";
import { useState } from "react";
import { pill, strong } from "./Icon";
import { Flip, KitPart, Tabs, type Tab } from "./KitDrawer";
import { Sheet } from "./Sheet";

/** Notes, cards, quiz, podcast or sources of one lesson, on a page of their own. */
export function Reader({ room, tab, onTab, onBoard, onBack }: { room: Classroom; tab: Tab; onTab: (t: Tab) => void; onBoard: () => void; onBack: () => void }) {
  return (
    <Sheet label="Study kit" back="Library" onBack={onBack} tabs={<Tabs tab={tab} onTab={onTab} />} action={<button type="button" onClick={onBoard} className={pill}>Open the board</button>}>
      <div role="tabpanel" aria-label={tab} className={`mx-auto pt-14 pb-24 max-sm:pt-9 ${tab === "Cards" ? "w-[min(560px,100%-2.5rem)]" : "w-[min(720px,100%-2.5rem)]"}`}>
        {tab !== "Notes" && <p className="mb-7 text-[17px] text-ink-2">{room.state.title}</p>}
        <KitPart room={room} tab={tab} large />
      </div>
    </Sheet>
  );
}

type Waiting = { lesson: Lesson; card: Card };
export const waitingIn = (lessons: Lesson[]): Waiting[] =>
  lessons.flatMap((lesson) => due(lesson.kit.cards ?? []).map((card) => ({ lesson, card })));

/** Every card that is waiting, from all lessons. */
export function Practice({ lessons, onBack, onLesson }: { lessons: Lesson[]; onBack: () => void; onLesson: (id: string) => void }) {
  const [queue, setQueue] = useState(() => waitingIn(lessons));
  const [all] = useState(queue.length);
  const [done, setDone] = useState(0);
  const now = queue[0];
  const reply = (a: Answer) => {
    if (!now) return;
    const card = answer(now.card, a);
    now.lesson.kit.cards = now.lesson.kit.cards!.map((c) => (c.id === card.id ? card : c));
    void store.save(now.lesson);
    // What was forgotten comes back at the end of this round.
    setQueue([...queue.slice(1), ...(a === "again" ? [{ lesson: now.lesson, card }] : [])]);
    if (a !== "again") setDone(done + 1);
  };
  return (
    <Sheet label="Practise" back="Library" onBack={onBack} action={<span className="text-[16px] text-ink-2 tabular-nums">{done} of {all}</span>}>
      <div aria-hidden className="h-[3px] origin-left bg-ink transition-transform duration-300" style={{ transform: `scaleX(${all ? done / all : 1})` }} />
      <div className="mx-auto w-[min(560px,100%-2.5rem)] pt-14 pb-24 max-sm:pt-9">
        {now ? (
          <>
            <button type="button" onClick={() => onLesson(now.lesson.id)} className="mb-4 text-left text-[17px] text-ink-2 hover:text-ink">{now.lesson.title}</button>
            <Flip key={`${now.card.id}${now.card.memory.reps}`} card={now.card} onAnswer={reply} />
            <p className="mt-6 text-[15px] text-ink-2 max-sm:hidden">Press 1 to 4 to answer.</p>
          </>
        ) : (
          <div className="grid justify-items-start gap-4">
            <h2 className="text-[clamp(34px,4.4vw,52px)] leading-[1.06] font-semibold tracking-[-0.02em] text-balance">{all ? "That was all of them" : "Nothing is waiting"}</h2>
            <p className="text-[19px] leading-[1.6] text-ink-2">Every card comes back shortly before you would forget it.</p>
            <button type="button" className={strong} onClick={onBack}>Back to the library</button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
