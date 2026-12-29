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

/** The logo: the letter ए, drawn by a peacock. */
export const Mark = ({ size = 32 }: { size?: number }) => (
  <svg aria-hidden viewBox="0 0 1024 1024" height={size} width={size} className="shrink-0"><rect width="1024" height="1024" rx="228" fill="#e6a01c" /><g fill="#142a63" stroke="#142a63" strokeWidth="3" strokeLinejoin="round"><path d="M150 167H842L884 267H192Z" /><path d="M256 260H373V515C373 660 480 745 672 739C652 758 632 769 612 775L596 826C610 848 617 870 618 895C590 850 540 825 470 790C330 722 256 640 256 495Z" /><path d="M596 826L612 775C642 770 660 755 697 755C752 755 790 810 815 873C775 897 740 912 702 912C642 912 622 870 596 826Z" /><path d="M636 260H740C758 320 768 370 768 420C768 545 700 640 599 658L520 570C590 572 638 525 638 470C638 430 620 402 592 400C580 420 560 430 536 430C520 436 510 446 504 462C499 442 503 425 512 413C505 370 535 343 578 343C620 343 650 365 669 397C666 350 655 305 636 260Z" /><circle cx="521" cy="319" r="11" /><circle cx="546" cy="304" r="11" /><circle cx="574" cy="308" r="11" /></g><path d="M534 360Q532 335 521 319M545 356Q551 330 546 304M556 354Q572 332 574 308" fill="none" stroke="#142a63" strokeWidth="8" /><path d="M637 829C637 800 657 780 690 780C727 780 757 815 757 850C757 875 730 882 697 882C660 882 637 860 637 829Z" fill="#19b5d8" /><circle cx="688" cy="829" r="29" fill="#142a63" /><path d="M526 404C528 380 545 368 568 362C570 384 556 400 526 404Z" fill="#19b5d8" /></svg>
);

/** The sign of Windows, for the button that downloads the app. */
export const Windows = ({ size = 20 }: { size?: number }) => <svg role="img" aria-label="Windows" viewBox="0 0 20 20" width={size} height={size} fill="currentColor" className="windows shrink-0 overflow-visible">{["M0 0H9.5V9.5H0Z", "M10.5 0H20V9.5H10.5Z", "M0 10.5H9.5V20H0Z", "M10.5 10.5H20V20H10.5Z"].map((d) => <path key={d} d={d} />)}</svg>;

/** The one thing to do next. */
export const strong = "inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-[16px] font-medium text-ground transition-opacity duration-150 hover:opacity-85 disabled:opacity-40";
export const pill = "inline-flex h-11 items-center rounded-full border-[1.5px] border-line bg-ground px-4 text-[16px] leading-none font-medium transition-colors duration-150 hover:border-ink-2";
