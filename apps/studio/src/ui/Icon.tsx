import type { MouseEvent } from "react";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";

export const Icon = ({ icon, size = 22 }: { icon: IconSvgElement; size?: number }) => <HugeiconsIcon icon={icon} size={size} strokeWidth={1.5} aria-hidden />;

export function IconButton({ icon, label, onClick, pressed }: { icon: IconSvgElement; label: string; onClick?: (e: MouseEvent<HTMLButtonElement>) => void; pressed?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={pressed} onClick={onClick}
      className={`grid size-11 place-items-center rounded-full transition-colors duration-150 ${pressed ? "bg-ink text-ground" : "text-ink hover:bg-line/70"}`}>
      <Icon icon={icon} />
    </button>
  );
}

/** The feather, which is the logo everywhere. */
export const Mark = ({ size = 34 }: { size?: number }) => <img src="/icon.svg" width={size} height={size} alt="" className="shrink-0" />;

/** The one thing to do next. */
export const strong = "inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-[16px] font-medium text-ground transition-opacity duration-150 hover:opacity-85 disabled:opacity-40";
export const pill = "inline-flex h-11 items-center rounded-full border-[1.5px] border-line bg-ground px-4 text-[16px] leading-none font-medium transition-colors duration-150 hover:border-ink-2";
