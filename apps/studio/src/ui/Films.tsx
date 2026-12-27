import { Delete02Icon, Download04Icon, PlayIcon, Refresh01Icon } from "@hugeicons/core-free-icons";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { films } from "../film/films";
import type { Classroom } from "../live/classroom";
import type { Film, Lesson } from "../live/store";
import { store } from "../live/store";
import { Cover } from "./Cover";
import { Doodle } from "./Doodle";
import { Icon, IconButton, pill, strong } from "./Icon";
import { minutes } from "./Player";

export const useFilms = () => { useSyncExternalStore(films.subscribe, films.snapshot); return films; };
const small = `${pill} gap-2 !h-10 !px-3.5 !text-[15px]`;
const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long" });
const size = (n: number) => `${n < 1e7 ? (n / 1e6).toFixed(1) : Math.round(n / 1e6)} MB`;

/** How far a recording is. */
function Making({ id }: { id: string }) {
  const all = useFilms();
  const p = all.now?.id === id ? all.now.p : 0;
  return (
    <div role="status" className="grid max-w-[30em] gap-4">
      <p className="text-[17px] text-ink-2">{all.now?.id === id ? `Recording this class, ${Math.round(p * 100)} %. You can go on with something else.` : "It is recorded after the one before it."}</p>
      <span className="block h-1.5 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-peacock transition-[width] duration-500" style={{ width: `${p * 100}%` }} /></span>
    </div>
  );
}

/** The recording of the lesson that is open: the video, and its parts to jump to. */
export function Recording({ room, large }: { room: Classroom; large?: boolean | undefined }) {
  const all = useFilms();
  const lesson = room.lesson!;
  const film = all.of(lesson.id);
  const video = useRef<HTMLVideoElement>(null);
  const [url, setUrl] = useState("");
  const [part, setPart] = useState(0);
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!film) return setUrl("");
    let made = "", gone = false;
    void store.video(film.id).then((v) => { if (v && !gone) setUrl((made = URL.createObjectURL(v))); });
    return () => { gone = true; if (made) URL.revokeObjectURL(made); };
  }, [film?.id, film?.made]);
  const busy = all.now?.id === lesson.id || all.waits(lesson.id);
  if (!film) return busy ? <Making id={lesson.id} /> : (
    <div className="grid max-w-[30em] justify-items-start gap-3 text-[17px]">
      <Doodle name="lens" className="-ml-2 size-28 text-peacock" />
      <h2 className="text-[24px] leading-[1.25] font-semibold">{all.failed.has(lesson.id) ? "That did not work" : "The whole class as a video"}</h2>
      <p className="leading-[1.6] text-ink-2">The board as it was drawn, the teacher's voice, and every word as a subtitle. It is made on this computer, costs nothing, and can be sent to anybody.</p>
      <button type="button" className={`${strong} mt-2`} onClick={() => films.make(lesson.id)}>{all.failed.has(lesson.id) ? "Try again" : "Record this class"}</button>
    </div>
  );
  const saving = room.kit.work.file === "making";
  return (
    <div>
      <div className="overflow-hidden rounded-2xl border-[1.5px] border-line bg-[#111917]">
        <video ref={video} src={url || undefined} controls playsInline preload="metadata" aria-label={`Recording: ${film.title}`} className="block aspect-video w-full" onPlay={() => room.hush()}
          onTimeUpdate={(e) => { const t = e.currentTarget.currentTime; setPart(Math.max(0, film.chapters.findLastIndex((c) => c.at <= t + 0.1))); }} />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" disabled={saving} className={small} onClick={() => void room.kit.export("recording")}><Icon icon={Download04Icon} size={18} />{saving ? "Saving it" : "Download"}</button>
        {all.isOld(lesson) && !busy && <button type="button" className={small} onClick={() => films.make(lesson.id)}><Icon icon={Refresh01Icon} size={18} />Record the rest too</button>}
        <span className="text-[15px] text-ink-2">{minutes(film.seconds)} min, {size(film.size)}, recorded on {day.format(film.made)}</span>
        <span className="ml-auto">{!asking && <IconButton icon={Delete02Icon} label="Delete the recording" onClick={() => setAsking(true)} />}</span>
      </div>
      {asking && <div className="mt-1 flex flex-wrap items-center gap-x-5 text-[16px]"><p>Delete the recording? The session itself stays.</p><button type="button" autoFocus className="h-11 font-medium" onClick={() => setAsking(false)}>Keep it</button><button type="button" className="h-11 font-medium text-sindoor" onClick={() => void films.remove(film.id).then(() => setAsking(false))}>Delete</button></div>}
      {busy && <div className="mt-5"><Making id={lesson.id} /></div>}
      {film.chapters.length > 1 && (
        <ol aria-label="Parts" className={`-mx-3 mt-6 grid gap-0.5 ${large ? "sm:grid-cols-2" : ""}`}>
          {film.chapters.map((c, i) => (
            <li key={i}><button type="button" aria-current={i === part || undefined} onClick={() => { const v = video.current; if (v) { v.currentTime = c.at; room.hush(); void v.play().catch(() => {}); } }} className={`flex min-h-12 w-full items-center gap-3.5 rounded-xl px-3 py-2 text-left transition-colors duration-150 ${i === part ? "bg-line/60" : "hover:bg-line/40"}`}>
              <span className={`w-11 shrink-0 text-[15px] tabular-nums ${i === part ? "text-peacock" : "text-ink-2"}`}>{minutes(c.at)}</span><span lang={film.language} className={`min-w-0 flex-1 text-[16px] leading-[1.35] ${i === part ? "font-semibold" : ""}`}>{c.title}</span></button></li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** All recordings, in the library. */
export function FilmShelf({ lessons, onOpen, wanted }: { lessons: Lesson[]; onOpen: (id: string) => void; wanted: string }) {
  const all = useFilms();
  const known = new Map(lessons.map((l) => [l.id, l]));
  const shown = all.all.filter((f) => known.has(f.id) && (!wanted || `${f.title} ${f.chapters.map((c) => c.title).join(" ")}`.toLowerCase().includes(wanted)));
  const coming = [...(all.now ? [all.now.id] : []), ...lessons.filter((l) => all.waits(l.id)).map((l) => l.id)].flatMap((id) => known.get(id) ?? []);
  return (
    <>
      <h2 className="text-[26px] leading-[1.25] font-semibold">Recordings</h2>
      <p className="mt-1 mb-6 max-w-[36em] text-[16px] text-ink-2">Every class is recorded by itself when it is over, so that you can watch it again. To record an older one, open it and choose Recording.</p>
      <ul className="grid gap-x-5 gap-y-7 grid-cols-[repeat(auto-fill,minmax(min(16rem,100%),1fr))]">
        {coming.map((l) => <Tile key={`c${l.id}`} lesson={l} note={all.now?.id === l.id ? `Being recorded, ${Math.round(all.now.p * 100)} %` : "Waiting to be recorded"} onOpen={() => onOpen(l.id)} />)}
        {shown.filter((f) => !coming.some((l) => l.id === f.id)).map((f) => <Tile key={f.id} lesson={known.get(f.id)!} film={f} note={`${day.format(f.made)}, ${size(f.size)}`} onOpen={() => onOpen(f.id)} />)}
      </ul>
      {!coming.length && !shown.length && <p className="max-w-[34em] text-[17px] leading-[1.6] text-ink-2">{wanted ? "No recording with these words." : "None yet. The next class you take is the first."}</p>}
    </>
  );
}

const Tile = ({ lesson, film, note, onOpen }: { lesson: Lesson; film?: Film; note: string; onOpen: () => void }) => (
  <li>
    <button type="button" onClick={onOpen} className="group block w-full text-left">
      <span className="dots relative block aspect-video w-full overflow-hidden rounded-2xl border-[1.5px] border-line bg-raised p-4 transition-colors duration-150 group-hover:border-ink-2">
        <Cover lesson={lesson} part />
        <span aria-hidden className={`absolute inset-0 grid place-items-center ${film ? "" : "bg-ground/70"}`}>{film && <span className="grid size-13 place-items-center rounded-full bg-ink text-ground transition-transform duration-150 group-hover:scale-108"><Icon icon={PlayIcon} size={24} /></span>}</span>
        {film && <span className="absolute right-2.5 bottom-2.5 rounded-md bg-ink px-1.5 text-[13px] leading-[1.6] text-ground tabular-nums">{minutes(film.seconds)}</span>}
      </span>
      <span lang={lesson.language} className="mt-2.5 line-clamp-2 text-[17px] leading-[1.35] font-semibold">{lesson.title}</span>
      <span className="block text-[15px] text-ink-2">{note}</span>
    </button>
  </li>
);
