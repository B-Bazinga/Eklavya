import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { IconButton } from "./Icon";

/** Comes from the right, on phones from below. */
export function Drawer({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const phone = matchMedia("(max-width: 767px)").matches;
  const away = phone ? { y: "100%" } : { x: "100%" };
  return (
    <motion.aside aria-label={label} initial={away} animate={{ x: 0, y: 0 }} exit={away} transition={{ type: "spring", stiffness: 260, damping: 32 }}
      className="absolute z-20 flex flex-col bg-raised md:inset-y-0 md:right-0 md:w-[min(440px,50vw)] md:border-l-[1.5px] md:border-line max-md:inset-x-0 max-md:bottom-0 max-md:h-[82dvh] max-md:rounded-t-3xl max-md:border-t-[1.5px] max-md:border-line">
      <div className="absolute top-3 right-3 z-10"><IconButton icon={Cancel01Icon} label="Close" onClick={onClose} /></div>
      {children}
    </motion.aside>
  );
}
