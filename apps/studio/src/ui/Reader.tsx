import type { Classroom } from "../live/classroom";
import { store, type Lesson } from "../live/store";
import { due, answer } from "@eklavya/engine";
import { useState } from "react";
import { Deck, type Waiting } from "./Deck";
import { Doodle } from "./Doodle";
import { pill, strong } from "./Icon";
import { KitPart, Tabs, plays, type Tab } from "./KitDrawer";
import { Sheet } from "./Sheet";

/** Notes, cards, quiz, podcast or sources of one lesson, on a page of their own. */
export function Reader({ room, tab, onTab, onBoard, onBack }: { room: Classroom; tab: Tab; onTab: (t: Tab) => void; onBoard: () => void; onBack: () => void }) {
  return (
    <Sheet label="Study kit" back="Library" onBack={onBack} tabs={<Tabs tab={tab} onTab={onTab} />} action={<button type="button" onClick={onBoard} className={pill}>Open the board</button>}>
      <div role="tabpanel" aria-label={tab} className={plays(room, tab) ? "min-h-0 flex-1" : `mx-auto ${tab === "Cards" ? "w-[min(560px,100%-2.5rem)] pt-8 pb-10" : tab === "Quiz" ? "w-[min(960px,100%-2.5rem)] pt-14 pb-24 max-sm:pt-9" : "w-[min(760px,100%-2.5rem)] pt-16 pb-24 max-sm:pt-9"}`}>
        <KitPart room={room} tab={tab} large />
      </div>
    </Sheet>
  );
}

export const waitingIn = (lessons: Lesson[]): Waiting[] =>
  lessons.flatMap((lesson) => due(lesson.kit.cards ?? []).map((card) => ({ lesson, card })));

/** Every card that is waiting, from all lessons. */
export function Practice({ lessons, onBack, onLesson }: { lessons: Lesson[]; onBack: () => void; onLesson: (id: string) => void }) {
  const [start] = useState(() => waitingIn(lessons));
  return (
    <Sheet label="Practise" back="Library" onBack={onBack}>
      <div className="mx-auto w-[min(560px,100%-2.5rem)] pt-8 pb-10">
        <Deck start={start} onHear={(w) => onLesson(w.lesson.id)} hear="Open its lesson"
          onAnswer={({ lesson, card }, a) => {
            const after = answer(card, a);
            const learn = (l: Lesson) => { l.kit.cards = l.kit.cards?.map((c) => (c.id === card.id ? after : c)); };
            learn(lesson);
            void store.change(lesson.id, learn);
          }}
          end={(known, all) => (
            <div className="grid justify-items-start gap-4 pt-6">
              <Doodle name="bird" className="-ml-4 size-52" />
              <h2 className="font-display text-[clamp(40px,5vw,64px)] leading-[1.02] text-balance">{all ? "That was all of them" : "Nothing is waiting"}</h2>
              <p className="text-[19px] leading-[1.6] text-ink-2">{all > 0 && `You knew ${known} of ${all} at once. `}Every card comes back shortly before you would forget it.</p>
              <button type="button" className={strong} onClick={onBack}>Back to the library</button>
            </div>
          )} />
      </div>
    </Sheet>
  );
}
