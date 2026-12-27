import { Cancel01Icon, FolderOpenIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useSyncExternalStore } from "react";
import { folder } from "../live/folder";
import { Icon } from "./Icon";

/** Says for a moment where a file went. */
export function SavedNote() {
  const saved = useSyncExternalStore(folder.subscribe, folder.last);
  useEffect(() => { if (!saved) return; const t = setTimeout(folder.forget, 9000); return () => clearTimeout(t); }, [saved]);
  return (
    <AnimatePresence>
      {saved && (
        <motion.div key={saved.at} role="status" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 14 }} transition={{ duration: 0.2 }} className="fixed right-5 bottom-5 z-40 flex max-w-[min(34rem,calc(100vw-2.5rem))] items-center gap-3 rounded-2xl border-[1.5px] border-line bg-raised py-2.5 pr-2 pl-4 shadow-[0_12px_40px_rgb(0_0_0/0.14)]">
          <span className="text-leaf"><Icon icon={Tick02Icon} size={22} /></span>
          <div className="min-w-0"><p className="truncate text-[16px] leading-[1.4] font-medium">{saved.name}</p><p className="truncate text-[14px] leading-[1.4] text-ink-2">{saved.where || "In the downloads of your browser"}</p></div>
          {saved.show && <button type="button" onClick={saved.show} className="flex h-9 shrink-0 items-center gap-2 rounded-full px-3 text-[15px] font-medium hover:bg-line/60"><Icon icon={FolderOpenIcon} size={18} />Show</button>}
          <button type="button" aria-label="Close" onClick={folder.forget} className="grid size-9 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-line/60"><Icon icon={Cancel01Icon} size={18} /></button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
