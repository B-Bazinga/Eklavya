import { Download04Icon } from "@hugeicons/core-free-icons";
import { useSyncExternalStore } from "react";
import { INSTALLER, update } from "../live/update";
import { Icon } from "./Icon";

/** Says in the bar that there is a newer version. A press downloads it in the browser. */
export function Update() {
  const newer = useSyncExternalStore(update.subscribe, update.snapshot);
  if (!newer) return null;
  return (
    <a href={INSTALLER} target="_blank" rel="noreferrer" title={`Download Eklavya ${newer} and open the file. Your lessons and settings stay.`} className="mr-1 flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-peacock px-3 text-[14.5px] leading-none font-medium text-ground transition-opacity duration-150 hover:opacity-85">
      <Icon icon={Download04Icon} size={16} />Update<span className="max-sm:hidden">to {newer}</span>
    </a>
  );
}
