import { Download04Icon } from "@hugeicons/core-free-icons";
import { useSyncExternalStore } from "react";
import { INSTALLER, update } from "../live/update";
import { Icon } from "./Icon";

/** Says in the bar that there is a newer version. A press downloads it in the browser. */
export function Update() {
  const newer = useSyncExternalStore(update.subscribe, update.snapshot);
  if (!newer) return null;
  return (
    <a href={INSTALLER} target="_blank" rel="noreferrer" title={`Download Eklavya ${newer.version} and open the file. Your lessons and settings stay.`} className="mr-1 flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-peacock px-3 text-[14.5px] leading-none font-medium text-ground transition-opacity duration-150 hover:opacity-85">
      <Icon icon={Download04Icon} size={16} />Update<span className="max-sm:hidden">to {newer.version}</span>
    </a>
  );
}

/** Says once for each version what it brings, on the first page only. A lesson is never interrupted for it. */
export function UpdateMessage() {
  const newer = useSyncExternalStore(update.subscribe, update.message);
  if (!newer) return null;
  return (
    <section role="status" aria-label="Update" className="absolute top-4 right-4 z-20 w-[19rem] max-w-[calc(100vw-2rem)] rounded-2xl border-[1.5px] border-line bg-raised p-5 max-xl:top-auto max-xl:right-1/2 max-xl:bottom-20 max-xl:flex max-xl:w-max max-xl:translate-x-1/2 max-xl:items-center max-xl:gap-5 max-xl:rounded-full max-xl:py-2 max-xl:pr-2 max-xl:max-sm:gap-3">
      <h2 className="text-[18px] leading-[1.35] font-semibold max-xl:text-[16px]">Eklavya {newer.version} is here</h2>
      {newer.news.length > 0 && <ul className="mt-2 max-xl:hidden list-disc space-y-1 pl-5 text-[15.5px] leading-[1.45] text-ink-2 marker:text-peacock">{newer.news.map((n) => <li key={n}>{n}</li>)}</ul>}
      <p className="mt-2 max-xl:hidden text-[15.5px] leading-[1.45] text-ink-2">Download it and open the file. Your lessons and settings stay.</p>
      <div className="mt-4 flex gap-2 max-xl:mt-0 max-xl:shrink-0 max-xl:gap-0.5">
        <a href={INSTALLER} target="_blank" rel="noreferrer" onClick={() => update.putAway()} title="Download it and open the file. Your lessons and settings stay." className="flex h-10 items-center gap-2 rounded-full bg-peacock px-4 text-[15.5px] font-medium text-ground transition-opacity duration-150 hover:opacity-85"><Icon icon={Download04Icon} size={17} />Update</a>
        <button type="button" onClick={() => update.putAway()} className="h-10 rounded-full px-4 text-[15.5px] font-medium text-ink-2 transition-colors duration-150 hover:bg-line/70 hover:text-ink">Later</button>
      </div>
    </section>
  );
}
