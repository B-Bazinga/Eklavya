import { Cancel01Icon, GithubIcon, Linkedin02Icon, Menu01Icon, Moon02Icon, NewTwitterIcon, Sun03Icon } from "@hugeicons/core-free-icons";
import { useRef, type ReactNode } from "react";
import { Icon, Mark, Windows } from "../ui/Icon";
import { turn, useNight } from "../ui/ground";
import { Name } from "./Name";
import { Stars } from "./Stars";

export const CODE = "https://github.com/B-Bazinga/Eklavya";
/** The installer itself, always the newest. */
export const DOWNLOAD = `${CODE}/releases/latest/download/Eklavya-Setup.exe`;
export const wide = "mx-auto w-[min(1240px,100%-3rem)] max-sm:w-[calc(100%-2.5rem)]";

/** The one thing to do here. The panes of the window open a little when it is pointed at. */
export const Download = ({ className = "" }: { className?: string }) => (
  <a href={DOWNLOAD} className={`get group inline-flex w-fit items-center gap-4 rounded-[1.35rem] p-2 pr-7 ${className}`}>
    <span className="pane grid size-14 shrink-0 place-items-center rounded-[0.95rem]"><Windows size={24} /></span>
    <span className="grid gap-1.5 text-left whitespace-nowrap"><span className="text-[20px] leading-none font-semibold">Download for Windows</span><span className="text-[15px] leading-none opacity-80">Free, 11 MB, Windows 10 and 11</span></span>
  </a>
);

const LINKS = [["See it work", "/#demo"], ["Languages", "/#languages"], ["What stays", "/#library"], ["Questions", "/#asked"], ["Docs", "/docs"]] as const;

/** On top of every page of the site. */
export function Nav({ here, children }: { here?: string; children?: ReactNode }) {
  const night = useNight();
  const menu = useRef<HTMLDialogElement>(null);
  return (
    <header className="sticky top-0 z-30 bg-ground">
      <div className={`${wide} flex h-18 items-center gap-6 max-sm:gap-2 max-[380px]:gap-0`}>
        <a href="/" aria-label="Eklavya, first page" className="flex h-11 items-center gap-2.5"><Mark /><span className="text-[21px] leading-none font-semibold [font-stretch:112%]">Eklavya</span></a>
        <nav aria-label="Site" className="mx-auto flex items-center gap-8 text-[17px] max-lg:hidden">
          {LINKS.map(([name, to]) => <a key={to} href={to} aria-current={here === to ? "page" : undefined} className="py-2 text-ink-2 transition-colors duration-150 hover:text-ink aria-[current]:font-medium aria-[current]:text-ink">{name}</a>)}
        </nav>
        <div className="flex items-center gap-2 max-lg:ml-auto max-sm:gap-0">
          {children}
          <Stars href={CODE} />
          <button type="button" aria-label={night ? "Day" : "Night"} title={night ? "Day" : "Night"} onClick={(e) => turn(e.currentTarget)} className="grid size-11 place-items-center rounded-full hover:bg-line/70"><Icon icon={night ? Sun03Icon : Moon02Icon} /></button>
          <a href={DOWNLOAD} aria-label="Download for Windows" className="get group inline-flex h-11 items-center gap-2.5 rounded-[0.9rem] px-4 text-[16px] font-medium whitespace-nowrap max-[380px]:px-3.5"><Windows size={16} /><span className="max-[380px]:hidden">Download</span></a>
          <button type="button" aria-label="Menu" onClick={() => menu.current?.showModal()} className="-mr-2 grid size-11 place-items-center rounded-full hover:bg-line/70 lg:hidden"><Icon icon={Menu01Icon} /></button>
        </div>
      </div>
      <dialog ref={menu} aria-label="Menu" onClick={(e) => { if ((e.target as HTMLElement).closest("a, button") || e.target === menu.current) menu.current!.close(); }} className="popup m-0 w-screen max-w-none border-b-[1.5px] border-line bg-ground p-5 text-ink">
        <div className="flex justify-end"><button type="button" aria-label="Close" className="grid size-11 place-items-center rounded-full hover:bg-line/70"><Icon icon={Cancel01Icon} /></button></div>
        <nav aria-label="Site" className="grid">{[...LINKS, ["Source code", CODE] as const].map(([name, to]) => <a key={to} href={to} className="border-t-[1.5px] border-line py-4 text-[24px] leading-[1.2] font-medium">{name}</a>)}</nav>
      </dialog>
    </header>
  );
}

const COLUMNS: [string, [string, string][]][] = [
  ["Learn", [["See it work", "/#demo"], ["Languages", "/#languages"], ["What stays", "/#library"], ["Download for Windows", DOWNLOAD]]],
  ["Docs", [["Getting started", "/docs"], ["Talk and interrupt", "/docs/talking"], ["Pictures and drawings", "/docs/board"], ["The study kit", "/docs/study-kit"]]],
  ["Help", [["If something is wrong", "/docs/problems"], ["Report a problem", `${CODE}/issues`], ["Your data", "/docs/your-data"]]],
  ["Eklavya", [["What is new", "/docs/whats-new"], ["How it works", "/docs/how-it-works"], ["Source code", CODE], ["MIT license", `${CODE}/blob/main/LICENSE`]]],
];
const ELSEWHERE = [["GitHub", CODE, GithubIcon], ["X", "https://x.com/NeveChrono", NewTwitterIcon], ["LinkedIn", "https://www.linkedin.com/in/r4rover/", Linkedin02Icon]] as const;

/** The end of every page: the question beside the links, room to breathe, and the name, half below the edge. */
export function Footer() {
  return (
    <footer data-ground="land" className="overflow-hidden rounded-t-[clamp(1.75rem,3.4vw,3.25rem)] bg-ground text-ink">
      <div className={`${wide} grid gap-x-16 gap-y-14 pt-24 max-sm:pt-16 lg:grid-cols-[minmax(0,1fr)_auto]`}>
        <div>
          <p className="font-display text-[clamp(40px,4.2vw,62px)] leading-[1.02] text-balance">What will you teach yourself?</p>
          <Download className="mt-9" />
        </div>
        <div className="grid grid-cols-2 gap-x-8 gap-y-10 pt-2 sm:grid-cols-[repeat(4,auto)] xl:gap-x-14">
          {COLUMNS.map(([title, links]) => (
            <nav key={title} aria-label={title}><p className="text-[16px] font-semibold">{title}</p>
              <ul className="mt-3">{links.map(([name, to]) => <li key={name}><a href={to} className="block py-1.5 text-[16px] leading-[1.4] text-ink-2 transition-colors duration-150 hover:text-ink">{name}</a></li>)}</ul></nav>
          ))}
        </div>
      </div>
      <div className={`${wide} mt-24 flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-t-[1.5px] border-line pt-5 max-sm:mt-14`}>
        <p className="text-[16px] leading-[1.5] text-ink-2">Free and open source. Made for the <span className="whitespace-nowrap">Sarvam Year-End Hackathon</span>.</p>
        <nav aria-label="Eklavya elsewhere" className="-mx-3 flex">{ELSEWHERE.map(([name, to, icon]) => <a key={name} href={to} target="_blank" rel="noreferrer" aria-label={name} title={name} className="grid size-12 place-items-center rounded-full text-ink-2 transition-colors duration-150 hover:bg-raised hover:text-ink"><Icon icon={icon} size={23} /></a>)}</nav>
      </div>
      <div className="mx-auto mt-[clamp(3rem,6vw,6.5rem)] w-[calc(100%-4vw)]"><Name /></div>
    </footer>
  );
}
