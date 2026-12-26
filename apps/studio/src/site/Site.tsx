import { ArrowRight01Icon, Cancel01Icon, GithubIcon, Menu01Icon, Moon02Icon, Sun03Icon } from "@hugeicons/core-free-icons";
import { useRef, type ReactNode } from "react";
import { Icon, Mark, Windows } from "../ui/Icon";
import { Ink } from "../ui/Ink";
import { turn, useNight } from "../ui/ground";

export const CODE = "https://github.com/B-Bazinga/Eklavya";
/** The installer itself, always the newest. */
export const DOWNLOAD = `${CODE}/releases/latest/download/Eklavya-Setup.exe`;
export const wide = "mx-auto w-[min(1240px,100%-3rem)] max-sm:w-[calc(100%-2.5rem)]";
export const strong = "inline-flex h-13 items-center rounded-full bg-ink px-7 text-[18px] font-medium text-ground transition-opacity duration-150 hover:opacity-85";
export const plain = "inline-flex h-13 items-center rounded-full border-[1.5px] border-line bg-ground px-7 text-[18px] font-medium transition-colors duration-150 hover:border-ink-2";

export const Download = ({ className = "" }: { className?: string }) => <a href={DOWNLOAD} className={`${className} gap-2.5`}><span>Download<span data-for> for</span></span><Windows /></a>;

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
          <a href={CODE} aria-label="Source code on GitHub" className="grid size-11 place-items-center rounded-full hover:bg-line/70 max-sm:hidden"><Icon icon={GithubIcon} /></a>
          <button type="button" aria-label={night ? "Day" : "Night"} title={night ? "Day" : "Night"} onClick={(e) => turn(e.currentTarget)} className="grid size-11 place-items-center rounded-full hover:bg-line/70"><Icon icon={night ? Sun03Icon : Moon02Icon} /></button>
          <Download className="inline-flex h-11 items-center rounded-full bg-ink px-5 text-[16px] font-medium whitespace-nowrap text-ground transition-opacity duration-150 hover:opacity-85 max-sm:px-4 max-[380px]:px-3.5 max-[380px]:[&_[data-for]]:hidden" />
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
  ["Learn", [["Your library", "/learn#lessons"], ["Practise your cards", "/learn#practise"], ["Download for Windows", DOWNLOAD]]],
  ["Docs", [["Getting started", "/docs"], ["Talk and interrupt", "/docs/talking"], ["Pictures and drawings", "/docs/board"], ["The study kit", "/docs/study-kit"], ["All pages", "/docs"]]],
  ["Help", [["If something is wrong", "/docs/problems"], ["Report a problem", `${CODE}/issues`], ["Your data", "/docs/your-data"]]],
  ["Eklavya", [["See it work", "/#demo"], ["What is new", "/docs/whats-new"], ["How it works", "/docs/how-it-works"], ["Source code", CODE]]],
];

/** The end of every page: a sky with the links in it, and the land below. The sun in it can be pressed. */
export function Footer() {
  const night = useNight();
  return (
    <footer data-ground="land" className="relative overflow-hidden bg-ground text-ink">
      <div className={`${wide} relative z-1 pt-24 max-sm:pt-16`}>
        <div className="flex items-start justify-between gap-10">
          <div>
            <p className="max-w-[10em] text-[clamp(40px,6.2vw,88px)] leading-[0.98] font-[520] tracking-[-0.03em] text-balance [font-stretch:104%]">What will you teach yourself?</p>
            <div className="mt-9 flex flex-wrap gap-3"><Download className={`${plain} !bg-transparent`} /></div>
          </div>
          <button type="button" onClick={(e) => turn(e.currentTarget)} aria-label={night ? "Make it day" : "Make it night"} title={night ? "Make it day" : "Make it night"} className="group relative mt-2 size-[clamp(84px,13vw,184px)] shrink-0 overflow-hidden rounded-full bg-[#f6c453] transition-transform duration-300 hover:scale-104 max-sm:absolute max-sm:top-8 max-sm:right-0 max-sm:size-16">
            {night && <span className="absolute inset-0 -translate-x-[27%] -translate-y-[13%] rounded-full bg-ground transition-transform duration-300 group-hover:-translate-x-[34%]" />}
          </button>
        </div>
        <div className="mt-24 grid grid-cols-2 gap-x-8 gap-y-10 max-sm:mt-16 sm:grid-cols-4">
          {COLUMNS.map(([title, links]) => (
            <nav key={title} aria-label={title}><p className="text-[16px] font-semibold">{title}</p>
              <ul className="mt-3">{links.map(([name, to]) => <li key={name}><a href={to} className="block py-1.5 text-[16px] leading-[1.4] text-ink-2 transition-colors duration-150 hover:text-ink">{name}</a></li>)}</ul></nav>
          ))}
        </div>
        <div className="mt-14 flex flex-wrap justify-between gap-x-10 gap-y-1 text-[15px] text-ink-2"><p>Free and open source, under the MIT license.</p><p>Built for the Sarvam Year-End Hackathon.</p></div>
      </div>
      <Ink name="land" label="A boy draws under a huge banyan tree in front of a small clay statue. A peacock walks through the grass." className="relative mt-6 -mb-px w-full max-md:ml-[-3%] max-md:w-[190%]" />
    </footer>
  );
}
