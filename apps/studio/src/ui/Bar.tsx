import { useEffect, useState, type ReactNode } from "react";
import { desktop } from "../live/desktop";
import { Mark } from "./Icon";
import { Update } from "./Update";

const drag = desktop ? { "data-tauri-drag-region": "" } : {};

/** The one bar at the top. In the Windows app it is the title bar too: the window is moved with it. */
export function Bar({ title, onHome, children }: { title?: string | undefined; onHome: () => void; children: ReactNode }) {
  return (
    <header {...drag} className="absolute inset-x-0 top-0 z-30 flex h-12 items-center gap-3 border-b-[1.5px] border-line bg-ground pl-3 select-none">
      <button type="button" aria-label="Eklavya, to the library" title="To the library" onClick={onHome} className="flex h-9 shrink-0 items-center gap-2 rounded-lg px-1.5 transition-colors duration-150 hover:bg-line/60"><Mark size={25} /><span className="text-[17px] leading-none font-semibold [font-stretch:112%] max-[400px]:hidden">Eklavya</span></button>
      {title && <><span aria-hidden className="h-5 w-[1.5px] shrink-0 bg-line max-sm:hidden" /><h1 {...drag} className="min-w-0 truncate text-[16px] leading-[1.6] text-ink-2 max-sm:hidden">{title}</h1></>}
      <div {...drag} className="flex h-full min-w-0 flex-1 items-center justify-end gap-0.5 pr-2"><Update />{children}</div>
      {desktop && <WindowButtons />}
    </header>
  );
}

/** Smaller buttons than on the page, as fits a bar. */
export const barButton = "grid size-9 shrink-0 place-items-center rounded-lg text-ink transition-colors duration-150 hover:bg-line/70";

function WindowButtons() {
  const { window: w } = desktop!;
  const [large, setLarge] = useState(false);
  useEffect(() => {
    const look = () => void w.isMaximized().then(setLarge, () => {});
    look();
    addEventListener("resize", look);
    return () => removeEventListener("resize", look);
  }, [w]);
  const b = "grid h-full w-[46px] place-items-center transition-colors duration-100 hover:bg-line";
  const line = { fill: "none", stroke: "currentColor", strokeWidth: 1 };
  return (
    <div className="flex h-full shrink-0 self-stretch">
      <button type="button" tabIndex={-1} aria-label="Minimise" onClick={() => void w.minimize()} className={b}><svg aria-hidden width="10" height="10" {...line}><path d="M0 5.5H10" /></svg></button>
      <button type="button" tabIndex={-1} aria-label={large ? "Restore" : "Maximise"} onClick={() => void w.toggleMaximize()} className={b}><svg aria-hidden width="11" height="11" {...line}>{large ? <path d="M.5 2.5h8v8h-8zM2.5 2.5v-2h8v8h-2" /> : <path d="M.5.5h10v10H.5z" />}</svg></button>
      <button type="button" tabIndex={-1} aria-label="Close" onClick={() => void w.close()} className={`${b} hover:!bg-[#c42b1c] hover:text-white`}><svg aria-hidden width="10" height="10" {...line}><path d="M0 0 10 10M10 0 0 10" /></svg></button>
    </div>
  );
}
