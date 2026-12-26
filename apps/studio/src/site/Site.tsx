import { ArrowRight01Icon, Cancel01Icon, GithubIcon, Menu01Icon } from "@hugeicons/core-free-icons";
import { useRef, type ReactNode } from "react";
import { Icon, Mark } from "../ui/Icon";

export const CODE = "https://github.com/B-Bazinga/Eklavya";
export const DOWNLOAD = `${CODE}/releases/latest`;
export const wide = "mx-auto w-[min(1240px,100%-3rem)] max-sm:w-[calc(100%-2.5rem)]";
export const strong = "inline-flex h-13 items-center rounded-full bg-ink px-7 text-[18px] font-medium text-ground transition-opacity duration-150 hover:opacity-85";
export const plain = "inline-flex h-13 items-center rounded-full border-[1.5px] border-line bg-ground px-7 text-[18px] font-medium transition-colors duration-150 hover:border-ink-2";

const LINKS = [["How it teaches", "/#interrupt"], ["Library", "/#library"], ["Languages", "/#languages"], ["The story", "/#story"], ["Docs", "/docs"]] as const;

/** On top of every page of the site. */
export function Nav({ here, children }: { here?: string; children?: ReactNode }) {
  const menu = useRef<HTMLDialogElement>(null);
  return (
    <header className="sticky top-0 z-30 border-b-[1.5px] border-line bg-ground">
      <div className={`${wide} flex h-18 items-center gap-6`}>
        <a href="/" aria-label="Eklavya, first page" className="flex h-11 items-center gap-2.5"><Mark /><span className="text-[21px] leading-none font-semibold [font-stretch:112%]">Eklavya</span></a>
        <nav aria-label="Site" className="mx-auto flex items-center gap-8 text-[17px] max-lg:hidden">
          {LINKS.map(([name, to]) => <a key={to} href={to} aria-current={here === to ? "page" : undefined} className="py-2 text-ink-2 transition-colors duration-150 hover:text-ink aria-[current]:font-medium aria-[current]:text-ink">{name}</a>)}
        </nav>
        <div className="flex items-center gap-2 max-lg:ml-auto">
          {children}
          <a href={CODE} aria-label="Source code on GitHub" className="grid size-11 place-items-center rounded-full hover:bg-line/70 max-sm:hidden"><Icon icon={GithubIcon} /></a>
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
  ["Eklavya", [["The story", "/#story"], ["What is new", "/docs/whats-new"], ["How it works", "/docs/how-it-works"], ["Source code", CODE]]],
];

export function Footer() {
  return (
    <footer data-ground="slate" className="overflow-hidden bg-[#0e1613] text-ink">
      <div className={`${wide} pt-20 max-sm:pt-14`}>
        <div className="grid gap-x-16 gap-y-12 lg:grid-cols-[1.35fr_2fr]">
          <div>
            <p className="max-w-[12em] text-[clamp(28px,2.6vw,36px)] leading-[1.15] font-medium tracking-[-0.015em] text-balance">A teacher for everyone who was turned away</p>
          </div>
          <div className="grid grid-cols-2 gap-x-8 gap-y-10 sm:grid-cols-4">
            {COLUMNS.map(([title, links]) => (
              <nav key={title} aria-label={title}><p className="text-[16px] font-semibold">{title}</p>
                <ul className="mt-3">{links.map(([name, to]) => <li key={name}><a href={to} className="block py-1.5 text-[16px] leading-[1.4] text-ink-2 transition-colors duration-150 hover:text-ink">{name}</a></li>)}</ul></nav>
            ))}
          </div>
        </div>
        <div className="mt-16 flex flex-wrap items-center justify-between gap-x-10 gap-y-2 border-t-[1.5px] border-line pt-6 text-[15px] text-ink-2">
          <p>Free and open source, under the MIT license.</p><p>Built for the Sarvam Year-End Hackathon.</p>
        </div>
      </div>
      <p aria-hidden className="mt-8 -mb-[0.24em] text-center text-[25.5vw] leading-[0.94] font-semibold tracking-[-0.045em] text-[#1b2723] select-none [font-stretch:112%]">Eklavya</p>
    </footer>
  );
}
