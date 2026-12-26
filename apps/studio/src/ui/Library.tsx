import { Delete02Icon } from "@hugeicons/core-free-icons";
import { LANGUAGES, due } from "@eklavya/engine";
import { useEffect, useState } from "react";
import type { Classroom } from "../live/classroom";
import { store, type Learner, type Lesson } from "../live/store";
import { Drawer } from "./Drawer";
import { IconButton } from "./Icon";

const day = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "long" });

export function Library({ room, onClose }: { room: Classroom; onClose: () => void }) {
  const [lessons, setLessons] = useState<Lesson[] | null>(null);
  const [learner, setLearner] = useState<Learner>({ hard: [] });
  const [query, setQuery] = useState("");
  const [asking, setAsking] = useState("");
  const load = () => void Promise.all([store.lessons().then(setLessons), store.learner().then(setLearner)]).catch(() => setLessons([]));
  useEffect(load, []);
  const wanted = query.trim().toLowerCase();
  const shown = lessons?.filter((l) => !wanted || `${l.title} ${l.question} ${l.beats.map((b) => b.say).join(" ")}`.toLowerCase().includes(wanted));
  const saveLearner = (l: Learner) => { setLearner(l); void store.saveLearner(l); };
  return (
    <Drawer label="My lessons" onClose={onClose}>
      <div className="min-h-0 flex-1 overflow-y-auto px-7 pt-6 pb-8 max-sm:px-5">
        <h2 className="pr-12 text-[29px] leading-[1.15] font-semibold">My lessons</h2>
        {lessons && lessons.length > 5 && (
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search in all lessons" aria-label="Search in all lessons"
            className="mt-5 h-11 w-full rounded-full border-[1.5px] border-line bg-transparent px-5 text-[17px] outline-none placeholder:text-ink-2 focus:border-ink-2" />
        )}
        {lessons?.length === 0 && <p className="mt-4 text-[17px] leading-[1.6] text-ink-2">Your lessons are kept here, on this device. You can play them again with voice and board, without internet.</p>}
        {wanted && shown?.length === 0 && <p className="mt-6 text-[17px] text-ink-2">No lesson mentions this.</p>}
        <ul className="mt-4">
          {shown?.map((l) => {
            const waiting = l.kit.cards ? due(l.kit.cards).length : 0;
            return (
              <li key={l.id} className="group flex items-center gap-1 border-b-[1.5px] border-line">
                {asking === l.id ? (
                  <div className="flex min-h-19 flex-1 flex-wrap items-center gap-x-4 gap-y-1 py-2 text-[17px]">
                    <span className="flex-1">Delete this lesson?</span>
                    <button type="button" autoFocus className="h-11 px-2 font-medium" onClick={() => setAsking("")}>Keep</button>
                    <button type="button" className="h-11 px-2 font-medium text-sindoor" onClick={() => { if (room.lesson?.id === l.id) room.leave(); void store.remove(l.id).then(load); setAsking(""); }}>Delete</button>
                  </div>
                ) : (
                  <>
                    <button type="button" onClick={() => { void room.openLesson(l.id); onClose(); }} className="min-w-0 flex-1 py-3.5 text-left">
                      <span className="block truncate text-[18px] font-medium group-hover:text-peacock">{l.title}</span>
                      <span className="text-[15px] text-ink-2">{day.format(l.created)}, {Math.max(1, Math.round(l.seconds / 60))} min, {LANGUAGES[l.language].name}{waiting > 0 && `, ${waiting} ${waiting === 1 ? "card" : "cards"} waiting`}</span>
                    </button>
                    <IconButton icon={Delete02Icon} label={`Delete ${l.title}`} onClick={() => setAsking(l.id)} />
                  </>
                )}
              </li>
            );
          })}
        </ul>
        {learner.hard.length > 0 && (
          <section className="mt-10">
            <h3 className="text-[19px] font-semibold">What the teacher remembers</h3>
            <p className="mt-1 text-[16px] leading-[1.55] text-ink-2">These questions were hard, so they are explained with more care. Delete what is no longer true.</p>
            <ul className="mt-2">
              {learner.hard.map((h) => (
                <li key={h.at} className="flex items-center gap-1 border-b-[1.5px] border-line text-[16px]">
                  <span className="flex-1 py-2.5 leading-[1.45]">{h.what}</span>
                  <IconButton icon={Delete02Icon} label="Forget this" onClick={() => saveLearner({ hard: learner.hard.filter((x) => x !== h) })} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Drawer>
  );
}
