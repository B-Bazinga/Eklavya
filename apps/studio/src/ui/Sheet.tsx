import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { Icon } from "./Icon";

/** A page of its own over everything else. */
export function Sheet({ label, back, onBack, tabs, action, children }: { label: string; back: string; onBack: () => void; tabs?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <motion.section data-sheet aria-label={label} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 14 }} transition={{ duration: 0.2 }} className="absolute inset-x-0 top-12 bottom-0 z-20 flex flex-col overflow-y-auto bg-ground">
      <header className="sticky top-0 z-10 shrink-0 border-b-[1.5px] border-line bg-ground">
        <div className="mx-auto flex w-[min(1180px,100%-3rem)] items-center gap-x-8 max-md:flex-wrap max-sm:w-[calc(100%-2rem)]">
          <button type="button" onClick={onBack} className="-ml-2 flex h-16 items-center gap-1.5 rounded-full pr-3 text-[17px] font-medium hover:text-peacock max-md:h-13"><Icon icon={ArrowLeft01Icon} />{back}</button>
          {tabs && <div role="tablist" aria-label={label} className="flex flex-1 justify-center gap-7 overflow-x-auto self-end [scrollbar-width:none] max-md:order-last max-md:basis-full max-md:justify-start max-md:gap-5">{tabs}</div>}
          <div className="ml-auto py-2.5">{action}</div>
        </div>
      </header>
      {children}
    </motion.section>
  );
}
