import { Cancel01Icon, GithubIcon, Linkedin02Icon, Menu01Icon, Moon02Icon, NewTwitterIcon, Sun03Icon } from "@hugeicons/core-free-icons";
import { motion, useReducedMotion } from "motion/react";
import { useRef, type ReactNode } from "react";
import { Icon, Mark, Windows } from "../ui/Icon";
import { Ink } from "../ui/Ink";
import { turn, useNight } from "../ui/ground";
import { Stars } from "./Stars";

export const CODE = "https://github.com/B-Bazinga/Eklavya";
/** The installer itself, always the newest. */
export const DOWNLOAD = `${CODE}/releases/latest/download/Eklavya-Setup.exe`;
export const wide = "mx-auto w-[min(1240px,100%-3rem)] max-sm:w-[calc(100%-2.5rem)]";
export const strong = "inline-flex h-13 items-center rounded-full bg-ink px-7 text-[18px] font-medium text-ground transition-opacity duration-150 hover:opacity-85";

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
          <Stars href={CODE} />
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
  ["Learn", [["See it work", "/#demo"], ["Languages", "/#languages"], ["What stays", "/#library"], ["Download for Windows", DOWNLOAD]]],
  ["Docs", [["Getting started", "/docs"], ["Talk and interrupt", "/docs/talking"], ["Pictures and drawings", "/docs/board"], ["The study kit", "/docs/study-kit"]]],
  ["Help", [["If something is wrong", "/docs/problems"], ["Report a problem", `${CODE}/issues`], ["Your data", "/docs/your-data"]]],
  ["Eklavya", [["What is new", "/docs/whats-new"], ["How it works", "/docs/how-it-works"], ["Source code", CODE], ["MIT license", `${CODE}/blob/main/LICENSE`]]],
];
const ELSEWHERE = [["GitHub", CODE, GithubIcon], ["X", "https://x.com/NeveChrono", NewTwitterIcon], ["LinkedIn", "https://www.linkedin.com/in/r4rover/", Linkedin02Icon]] as const;

/** The end of every page: the question and the links in the sky, the name on the horizon, and the land in front of it. The sun above the name can be pressed. */
export function Footer() {
  const night = useNight();
  const still = useReducedMotion();
  return (
    <footer data-ground="land" className="relative overflow-hidden bg-ground text-ink">
      <div className={`${wide} relative z-2 grid gap-x-12 gap-y-14 pt-20 max-sm:pt-16 lg:grid-cols-[minmax(0,1fr)_auto]`}>
        <div>
          <p className="max-w-[8em] text-[clamp(38px,3.7vw,54px)] leading-[1.02] font-[520] tracking-[-0.03em] text-balance [font-stretch:104%]">What will you teach yourself?</p>
          <p className="mt-5 max-w-[24em] text-[17px] leading-[1.5] text-ink-2">Free and open source, and made for the <span className="whitespace-nowrap">Sarvam Year-End Hackathon</span>.</p>
          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3"><Download className={`${strong} shrink-0 whitespace-nowrap`} />
            <nav aria-label="Eklavya elsewhere" className="-ml-1 flex">{ELSEWHERE.map(([name, to, icon]) => <a key={name} href={to} target="_blank" rel="noreferrer" aria-label={name} title={name} className="grid size-12 place-items-center rounded-full transition-colors duration-150 hover:bg-raised"><Icon icon={icon} size={24} /></a>)}</nav></div>
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 pt-1.5 sm:grid-cols-[repeat(4,auto)] xl:gap-x-12">
          {COLUMNS.map(([title, links]) => (
            <nav key={title} aria-label={title}><p className="text-[16px] font-semibold">{title}</p>
              <ul className="mt-3">{links.map(([name, to]) => <li key={name}><a href={to} className="block py-1.5 text-[16px] leading-[1.4] text-ink-2 transition-colors duration-150 hover:text-ink">{name}</a></li>)}</ul></nav>
          ))}
        </div>
      </div>
      <div className="relative mt-[clamp(0rem,1vw,1.5rem)] max-md:mt-24">
        <div className="absolute right-[4.5vw] bottom-[15.2vw] max-md:static max-md:flex max-md:justify-center max-md:-mb-[9vw]">
          <div className="relative w-fit">
            <button type="button" onClick={(e) => turn(e.currentTarget)} aria-label={night ? "Make it day" : "Make it night"} title={night ? "Make it day" : "Make it night"} className="group absolute right-[13%] bottom-[64%] size-[9.5vw] rounded-full max-md:size-[17vw]">
              <span aria-hidden className="halo absolute -inset-[70%] rounded-full" />
              <span className="absolute inset-0 overflow-hidden rounded-full bg-[#f6c453] transition-transform duration-300 group-hover:scale-105">{night && <span className="absolute inset-0 -translate-x-[27%] -translate-y-[13%] rounded-full bg-ground transition-transform duration-300 group-hover:-translate-x-[34%]" />}</span>
            </button>
            <p aria-label="Eklavya" className="pointer-events-none relative flex font-display text-[14vw] leading-[0.8] tracking-[-0.02em] max-md:text-[25vw]">
              {[..."Eklavya"].map((c, i) => <motion.span key={i} aria-hidden initial={still ? false : { y: "45%", opacity: 0 }} whileInView={{ y: 0, opacity: 1 }} viewport={{ once: true, amount: 0.2 }} transition={{ duration: 0.7, delay: i * 0.05, ease: [0.2, 0.8, 0.3, 1] }}>{c}</motion.span>)}
            </p>
          </div>
        </div>
        <Ink name="land" label="A boy draws under a huge banyan tree in front of a small clay statue. A peacock walks through the grass." className="pointer-events-none relative -mb-px w-full max-md:ml-[-3%] max-md:w-[190%]" />
      </div>
    </footer>
  );
}
