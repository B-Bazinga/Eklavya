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

/** The logo: a feather whose eye is a speech bubble. Its colour is that of the text beside it. */
export const Mark = ({ size = 32 }: { size?: number }) => (
  <svg aria-hidden viewBox="0 0 400 578" height={size} width={(size * 400) / 578} className="shrink-0"><path fill="currentColor" fillRule="evenodd" d="M200 4C104 68 10 172 10 292C10 348 33 399 71 434C83 486 70 530 40 574C116 566 180 540 226 481C321 468 390 390 390 292C390 172 296 68 200 4ZM200 168A122 122 0 1 1 204 412C188 442 166 463 132 479C139 446 138 418 130 390A122 122 0 0 1 200 168Z" /><circle cx="200" cy="290" r="54" fill="var(--peacock)" /></svg>
);

/** The sign of Windows, for the button that downloads the app. */
export const Windows = ({ size = 20 }: { size?: number }) => <svg role="img" aria-label="Windows" viewBox="0 0 20 20" width={size} height={size} fill="currentColor" className="windows shrink-0 overflow-visible">{["M0 0H9.5V9.5H0Z", "M10.5 0H20V9.5H10.5Z", "M0 10.5H9.5V20H0Z", "M10.5 10.5H20V20H10.5Z"].map((d) => <path key={d} d={d} />)}</svg>;

/** The one thing to do next. */
export const strong = "inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-[16px] font-medium text-ground transition-opacity duration-150 hover:opacity-85 disabled:opacity-40";
export const pill = "inline-flex h-11 items-center rounded-full border-[1.5px] border-line bg-ground px-4 text-[16px] leading-none font-medium transition-colors duration-150 hover:border-ink-2";
