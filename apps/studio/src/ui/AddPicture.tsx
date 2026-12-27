import { Cancel01Icon, ImageUploadIcon, PencilEdit02Icon, Search01Icon } from "@hugeicons/core-free-icons";
import { findPictures, type FoundPicture } from "@eklavya/engine";
import { useEffect, useRef, useState } from "react";
import type { Classroom } from "../live/classroom";
import { Icon, IconButton, pill, strong } from "./Icon";

/** Puts a picture on the board: from the web, from a file, or built for the student. */
export function AddPicture({ room, onFile, onClose }: { room: Classroom; onFile: () => void; onClose: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const looking = useRef<AbortController | null>(null);
  const [words, setWords] = useState("");
  const [found, setFound] = useState<FoundPicture[] | null>(null);
  const [busy, setBusy] = useState<"search" | "draw" | string | null>(null);
  const [trouble, setTrouble] = useState("");
  useEffect(() => { input.current?.focus(); return () => looking.current?.abort(); }, []);

  const search = async () => {
    const wanted = words.trim();
    if (!wanted) return input.current?.focus();
    looking.current?.abort();
    const abort = (looking.current = new AbortController());
    setBusy("search");
    setTrouble("");
    const pictures = await findPictures(wanted, abort.signal, 12);
    if (abort.signal.aborted) return;
    setFound(pictures);
    setBusy(null);
  };
  const take = async (p: FoundPicture) => {
    setBusy(p.src);
    setTrouble("");
    if (await room.takePicture(p)) onClose();
    else { setBusy(null); setTrouble("This picture could not be loaded. Try another one."); }
  };
  const draw = async () => {
    const wanted = words.trim();
    if (!wanted) return input.current?.focus();
    setBusy("draw");
    setTrouble("");
    if (await room.makePicture(wanted)) onClose();
    else { setBusy(null); setTrouble("The figure did not work this time. Try to say it differently."); }
  };

  return (
    <section aria-label="Add a picture" onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }} className="w-[min(44rem,calc(100vw-1.5rem))] rounded-3xl border-[1.5px] border-line bg-raised p-4 shadow-[0_18px_60px_rgb(0_0_0/0.10)]">
      <form onSubmit={(e) => { e.preventDefault(); void search(); }} className="flex items-center gap-2">
        <label className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full border-[1.5px] border-line px-4 focus-within:border-ink-2"><Icon icon={Search01Icon} size={19} />
          <input ref={input} value={words} onChange={(e) => setWords(e.target.value)} placeholder="A human heart, the Red Fort, a lever" aria-label="What the picture shows" maxLength={200} className="min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-ink-2" /></label>
        <IconButton icon={Cancel01Icon} label="Close" onClick={onClose} />
      </form>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={!!busy} className={strong} onClick={() => void search()}>{busy === "search" ? "Looking" : "Find on the web"}</button>
        <button type="button" disabled={!!busy} className={`${pill} gap-2 disabled:opacity-40`} onClick={() => void draw()}><Icon icon={PencilEdit02Icon} size={18} />{busy === "draw" ? "Building it" : "Build a figure"}</button>
        <button type="button" className={`${pill} gap-2`} onClick={onFile}><Icon icon={ImageUploadIcon} size={18} />From this device</button>
      </div>
      {trouble && <p role="alert" className="mt-3 text-[16px] text-sindoor">{trouble}</p>}
      {busy === "draw" && <p role="status" className="mt-3 text-[16px] text-ink-2">This takes a few seconds.</p>}
      {found && (found.length ? (
        <ul className="mt-4 grid max-h-[min(46vh,25rem)] gap-3 overflow-y-auto grid-cols-[repeat(auto-fill,minmax(9rem,1fr))]">
          {found.map((p) => (
            <li key={p.src}>
              <button type="button" disabled={!!busy} title={`${p.title}. ${p.credit}`} onClick={() => void take(p)} className="group block w-full text-left disabled:opacity-60">
                <span className="grid h-28 place-items-center overflow-hidden"><Thumb src={p.src} title={p.title} /></span>
                <span className="mt-1 block truncate text-[15px] group-hover:text-peacock">{busy === p.src ? "Putting it there" : p.title}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="mt-4 text-[16px] text-ink-2">No free picture was found. Try the English name, or build a figure of it.</p>)}
      {found && found.length > 0 && <p className="mt-3 text-[14px] text-ink-2">Free pictures from Wikipedia and Wikimedia Commons. The maker is named on the board.</p>}
    </section>
  );
}

/** Pages may only show images they fetched themselves. */
function Thumb({ src, title }: { src: string; title: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    let made = "";
    fetch(src, { signal: abort.signal }).then((r) => r.blob()).then((b) => { if (!abort.signal.aborted) setUrl(made = URL.createObjectURL(b)); }).catch(() => {});
    return () => { abort.abort(); URL.revokeObjectURL(made); };
  }, [src]);
  return url ? <img src={url} alt={title} className="max-h-28 max-w-full object-contain transition-transform duration-200 group-hover:scale-103" /> : <span className="size-full animate-pulse rounded-lg bg-line/60" />;
}
