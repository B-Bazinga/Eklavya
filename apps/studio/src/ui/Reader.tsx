import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { motion } from "motion/react";
import type { Classroom } from "../live/classroom";
import { store, type Lesson } from "../live/store";
import { due, answer } from "@eklavya/engine";
import { useState } from "react";
import { Cover } from "./Cover";
import { Deck, type Waiting } from "./Deck";
import { Doodle } from "./Doodle";
import { Icon, pill, strong } from "./Icon";
import { KitPart, TABS, TAB_ICONS, plays, stateOf, type Tab } from "./KitDrawer";
import { Sheet } from "./Sheet";
import { useFilms } from "./Films";

/** A session on a page of its own: its parts at the left, one of them open. */
export function Reader({ room, tab, lessons, onTab, onBoard, onBack, onOther }: { room: Classroom; tab: Tab; lessons: Lesson[]; onTab: (t: Tab) => void; onBoard: () => void; onBack: () => void; onOther: (id: string) => void }) {
  useFilms();
  const l = room.lesson!;
  const work = room.kit.work as Record<string, string | undefined>;
  const same = lessons.filter((x) => (x.subject ?? "") === (l.subject ?? ""));
  return (
    <motion.section data-sheet aria-label="Study kit" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }} className="absolute inset-x-0 top-12 bottom-0 z-20 grid bg-ground md:grid-cols-[264px_1fr] max-md:grid-cols-[minmax(0,1fr)] max-md:grid-rows-[auto_minmax(0,1fr)]">
      <aside className="flex min-h-0 flex-col border-line px-3 pt-4 pb-4 max-md:border-b-[1.5px] max-md:pt-2 max-md:pb-2 md:border-r-[1.5px]">
        <button type="button" onClick={onBack} className="flex h-10 w-fit items-center gap-1.5 rounded-full pr-3 pl-1.5 text-[15px] text-ink-2 hover:text-ink"><Icon icon={ArrowLeft01Icon} size={20} />Library</button>
        <div className="px-3 max-md:hidden">
          <button type="button" onClick={onBoard} aria-label="Open the board" className="dots mt-2 block aspect-[16/10] w-full overflow-hidden rounded-xl border-[1.5px] border-line bg-raised p-2.5 transition-colors duration-150 hover:border-ink-2"><Cover lesson={l} part /></button>
          <h1 lang={l.language} className="mt-3 line-clamp-3 text-[17px] leading-[1.35] font-semibold">{l.title}</h1>
          <button type="button" onClick={onBoard} className={`${pill} mt-3 !h-10 w-full justify-center !text-[15px]`}>Open the board</button>
        </div>
        <nav aria-label="Parts of this session" className="mt-4 grid gap-0.5 max-md:mt-0 max-md:flex max-md:overflow-x-auto [scrollbar-width:none]">
          {TABS.map((t) => (
            <button key={t} type="button" data-do={t} aria-current={tab === t ? "page" : undefined} onClick={() => onTab(t)} className={`flex h-11 shrink-0 items-center gap-3 rounded-xl px-3 text-left text-[16px] transition-colors duration-150 ${tab === t ? "bg-line/70 font-semibold" : "text-ink-2 hover:bg-line/40 hover:text-ink"}`}>
              <Icon icon={TAB_ICONS[t]} size={20} /><span className="flex-1">{t}</span><span className="text-[14px] font-normal text-ink-2 tabular-nums max-md:hidden">{work[t.toLowerCase()] === "making" ? "Being made" : stateOf(l, t)}</span>
            </button>
          ))}
        </nav>
      </aside>
      <div role="tabpanel" aria-label={tab} className={`min-h-0 ${plays(room, tab) ? "lg:px-[clamp(1.25rem,4vw,3.5rem)] lg:pt-8" : "overflow-y-auto"}`}>
        <div className={plays(room, tab) ? "mx-auto h-full max-w-[1180px]" : `mx-auto pt-8 pb-24 ${tab === "Cards" ? "w-[min(480px,100%-2.5rem)] [--deck:min(25.5rem,calc((100dvh-20rem)*0.8))]" : tab === "Quiz" ? "w-[min(860px,100%-2.5rem)]" : tab === "Recording" ? "w-[min(1060px,100%-2.5rem)]" : "w-[min(740px,100%-2.5rem)]"}`}>
          <KitPart room={room} tab={tab} large others={same} onOther={onOther} />
        </div>
      </div>
    </motion.section>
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
