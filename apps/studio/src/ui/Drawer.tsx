import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { IconButton } from "./Icon";

/** Comes from the right, on phones from below. */
export function Drawer({ label, action, onClose, children }: { label: string; action?: ReactNode; onClose: () => void; children: ReactNode }) {
  const phone = matchMedia("(max-width: 899px)").matches;
  const away = phone ? { y: "100%" } : { x: "100%" };
  return (
    <motion.aside aria-label={label} initial={away} animate={{ x: 0, y: 0 }} exit={away} transition={{ type: "spring", stiffness: 260, damping: 32 }}
      className="absolute z-20 flex flex-col bg-raised min-[900px]:top-12 min-[900px]:right-0 min-[900px]:bottom-0 min-[900px]:w-[var(--drawer)] min-[900px]:border-l-[1.5px] min-[900px]:border-line max-[899px]:inset-x-0 max-[899px]:bottom-0 max-[899px]:h-[82dvh] max-[899px]:rounded-t-3xl max-[899px]:border-t-[1.5px] max-[899px]:border-line">
      <header className="flex h-14 shrink-0 items-center pr-2 pl-6"><h2 className="flex-1 text-[18px] font-semibold">{label}</h2>{action}<IconButton icon={Cancel01Icon} label="Close" onClick={onClose} /></header>
      {children}
    </motion.aside>
  );
}
