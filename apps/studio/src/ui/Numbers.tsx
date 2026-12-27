import { useEffect, useState } from "react";
import type { Classroom } from "../live/classroom";

const middle = (all: number[]) => [...all].sort((a, b) => a - b)[Math.floor(all.length / 2)];

/** For people who want to know how fast it is and what it costs. Ctrl + . */
export function Numbers({ room }: { room: Classroom }) {
  const [, again] = useState(0);
  useEffect(() => {
    const t = setInterval(() => again((n) => n + 1), 500);
    return () => clearInterval(t);
  }, []);
  const { firstWord, firstSound } = room.log;
  const line = (name: string, all: number[]) => (
    <><dt className="text-ink-2">{name}</dt><dd className="text-right">{all.length ? `${all.at(-1)} ms` : "none yet"}</dd><dd className="text-right text-ink-2">{all.length > 1 && `middle ${middle(all)}`}</dd></>
  );
  return (
    <dl className="absolute top-20 left-5 z-10 grid grid-cols-[auto_auto_auto] gap-x-4 rounded-xl border-[1.5px] border-line bg-raised px-4 py-2.5 text-[15px] tabular-nums max-sm:left-3">
      {line("Question to first sound", firstSound)}
      {line("Request to first word", firstWord)}
      <dt className="text-ink-2">This lesson, voice included</dt><dd className="text-right">₹{(room.cost?.spent ?? 0).toFixed(2)}</dd><dd />
    </dl>
  );
}
