import { ArrowRight01Icon, Menu01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { CODE, Footer, Nav, wide } from "./site/Site";
import { PAGES, idOf, plainText, type Block, type Page } from "./site/pages";
import "./styles.css";
import { Icon } from "./ui/Icon";

const at = (slug: string) => (slug ? `/docs/${slug}` : "/docs");
const slugNow = () => location.pathname.replace(/^\/docs(\.html)?\/?|\/$/g, "");
const link = "border-b-[1.5px] border-line font-medium transition-colors duration-150 hover:border-peacock";

/** **bold**, `code` and [links](/docs). */
function Text({ children }: { children: string }) {
  return <>{children.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/).map((s, i): ReactNode => {
    const to = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(s);
    if (to) return <a key={i} href={to[2]} className={link}>{to[1]}</a>;
    if (s.startsWith("**")) return <b key={i} className="font-semibold">{s.slice(2, -2)}</b>;
    if (s.startsWith("`")) return <code key={i} className="rounded-md bg-line/60 px-1.5 py-0.5 text-[0.9em]">{s.slice(1, -1)}</code>;
    return <Fragment key={i}>{s}</Fragment>;
  })}</>;
}

function Part({ b }: { b: Block }) {
  switch (b.t) {
    case "p": return <p><Text>{b.text}</Text></p>;
    case "note": return <p className="rounded-2xl bg-[color-mix(in_srgb,var(--turmeric)_11%,var(--ground))] px-6 py-4"><Text>{b.text}</Text></p>;
    case "code": return <pre className="overflow-x-auto rounded-2xl border-[1.5px] border-line bg-raised px-6 py-5 text-[15px] leading-[1.7]">{b.text}</pre>;
    case "list": return <ul className="grid gap-2">{b.items.map((i) => <li key={i} className="relative pl-6 before:absolute before:top-[0.8em] before:left-0.5 before:h-[2px] before:w-3 before:bg-turmeric"><Text>{i}</Text></li>)}</ul>;
    case "steps": return <ol className="grid gap-4">{b.items.map((i, n) => <li key={i} className="grid grid-cols-[2.25rem_1fr] gap-4"><span className="grid size-9 place-items-center rounded-full border-[1.5px] border-line font-hand text-[19px] leading-none">{n + 1}</span><span className="pt-1"><Text>{i}</Text></span></li>)}</ol>;
    case "table": return <dl className="border-t-[1.5px] border-line">{b.rows.map(([k, v]) => <div key={k} className="grid gap-x-6 border-b-[1.5px] border-line py-3 sm:grid-cols-[13rem_1fr]"><dt className="font-medium">{k}</dt><dd className="text-ink-2">{v}</dd></div>)}</dl>;
    case "image": return <figure className="my-2"><img src={b.src} width={b.w} height={b.h} loading="lazy" alt={b.text} className="w-full rounded-2xl border-[1.5px] border-line" /><figcaption className="mt-2.5 text-[15px] text-ink-2">{b.text}</figcaption></figure>;
  }
}

function Search({ onGo }: { onGo: (to: string) => void }) {
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState(0);
  const field = useRef<HTMLInputElement>(null);
  const all = useMemo(() => PAGES.flatMap((p) => [{ to: at(p.slug), page: p.title, title: p.title, text: p.intro }, ...p.parts.map((s) => ({ to: `${at(p.slug)}#${idOf(s.title)}`, page: p.title, title: s.title, text: s.blocks.map(plainText).join(" ") }))]), []);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = words.length ? all.filter((e) => words.every((w) => `${e.title} ${e.page} ${e.text}`.toLowerCase().includes(w)))
    .sort((a, b) => Number(b.title.toLowerCase().includes(words[0]!)) - Number(a.title.toLowerCase().includes(words[0]!))).slice(0, 7) : [];
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "/" || (e.target as HTMLElement).closest("input, dialog")) return;
      e.preventDefault();
      field.current?.focus();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  const go = (to: string) => { setQuery(""); field.current?.blur(); onGo(to); };
  return (
    <div className="relative">
      <label className="flex h-12 items-center gap-2.5 rounded-full border-[1.5px] border-line bg-raised px-4 focus-within:border-ink-2"><Icon icon={Search01Icon} size={19} />
        <input ref={field} type="search" value={query} placeholder="Search the docs" aria-label="Search the docs" className="min-w-0 flex-1 bg-transparent text-[16px] !outline-none placeholder:text-ink-2" onChange={(e) => { setQuery(e.target.value); setChosen(0); }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setQuery("");
            if (e.key === "ArrowDown") { e.preventDefault(); setChosen(Math.min(found.length - 1, chosen + 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setChosen(Math.max(0, chosen - 1)); }
            if (e.key === "Enter" && found[chosen]) go(found[chosen].to);
          }} />
        <kbd aria-hidden className="rounded-md border-[1.5px] border-line px-1.5 font-sans text-[13px] text-ink-2 max-lg:hidden">/</kbd></label>
      {words.length > 0 && (
        <div className="absolute inset-x-0 top-14 z-20 overflow-hidden rounded-2xl border-[1.5px] border-line bg-raised p-1.5 shadow-[0_18px_50px_rgb(0_0_0/0.13)] lg:w-96">
          {found.map((e, i) => <a key={e.to} href={e.to} onMouseEnter={() => setChosen(i)} onClick={() => setQuery("")} className={`block rounded-xl px-3.5 py-2.5 ${i === chosen ? "bg-line/60" : ""}`}><span className="block text-[16px] font-medium">{e.title}</span><span className="block truncate text-[14px] text-ink-2">{e.title === e.page ? e.text : e.page}</span></a>)}
          {!found.length && <p className="px-3.5 py-2.5 text-[16px] text-ink-2">Nothing found for “{query}”.</p>}
        </div>
      )}
    </div>
  );
}

function Contents({ page }: { page: Page }) {
  const groups = [...new Set(PAGES.map((p) => p.group))];
  return <>{groups.map((g) => (
    <div key={g} className="mt-7"><p className="text-[15px] font-semibold">{g}</p>
      <ul className="mt-1.5">{PAGES.filter((p) => p.group === g).map((p) => <li key={p.slug}><a href={at(p.slug)} aria-current={p === page ? "page" : undefined} className="-ml-3 block rounded-lg px-3 py-1.5 text-[16px] text-ink-2 transition-colors duration-150 hover:text-ink aria-[current]:bg-line/60 aria-[current]:font-medium aria-[current]:text-ink">{p.title}</a></li>)}</ul></div>
  ))}</>;
}

/** The parts of a page; the one that is being read is marked. */
function OnThisPage({ page }: { page: Page }) {
  const [now, setNow] = useState("");
  useEffect(() => {
    const look = () => {
      const heads = [...document.querySelectorAll<HTMLElement>("article h2")];
      const end = innerHeight + scrollY >= document.querySelector("article")!.getBoundingClientRect().bottom + scrollY;
      setNow((end ? heads.at(-1) : heads.findLast((h) => h.getBoundingClientRect().top < 180))?.id ?? heads[0]?.id ?? "");
    };
    look();
    addEventListener("scroll", look, { passive: true });
    return () => removeEventListener("scroll", look);
  }, [page]);
  return (
    <nav aria-label="On this page"><p className="text-[15px] font-semibold">On this page</p>
      <ul className="mt-2 border-l-[1.5px] border-line">{page.parts.map(({ title }) => <li key={title}><a href={`#${idOf(title)}`} aria-current={now === idOf(title) ? "location" : undefined} className="-ml-[1.5px] block border-l-[1.5px] border-transparent py-1 pl-4 text-[15px] leading-[1.45] text-ink-2 hover:text-ink aria-[current]:border-ink aria-[current]:text-ink">{title}</a></li>)}</ul></nav>
  );
}

function Docs() {
  const [slug, setSlug] = useState(slugNow);
  const page = PAGES.find((p) => p.slug === slug);
  const next = page && PAGES[PAGES.indexOf(page) + 1];
  const go = (to: string) => {
    history.pushState(null, "", to);
    setSlug(slugNow());
    const id = location.hash.slice(1);
    requestAnimationFrame(() => (id ? document.getElementById(id)?.scrollIntoView() : scrollTo({ top: 0, behavior: "instant" })));
  };
  useEffect(() => {
    const back = () => setSlug(slugNow());
    // Links between pages of the docs do not load the site again.
    const click = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest("a");
      if (!a || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || a.origin !== location.origin || !/^\/docs(\/|$)/.test(a.pathname) || (a.pathname === location.pathname && a.hash)) return;
      e.preventDefault();
      go(a.pathname + a.hash);
    };
    addEventListener("popstate", back);
    document.addEventListener("click", click);
    return () => { removeEventListener("popstate", back); document.removeEventListener("click", click); };
  }, []);
  useEffect(() => { document.title = page?.slug ? `${page.title}, Eklavya docs` : "Eklavya docs"; }, [page]);
  useEffect(() => { if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView(); }, []);

  return (
    <>
      <Nav here="/docs" />
      <div className={`${wide} grid gap-x-16 lg:grid-cols-[232px_minmax(0,1fr)] xl:grid-cols-[232px_minmax(0,1fr)_190px]`}>
        <aside className="lg:sticky lg:top-18 z-10 lg:flex lg:h-[calc(100dvh-4.5rem)] lg:flex-col lg:pt-10 max-lg:pt-6">
          <Search onGo={go} />
          <nav aria-label="Docs" className="-ml-3 min-h-0 flex-1 overflow-y-auto pb-10 pl-3 [scrollbar-width:none] max-lg:hidden">{<Contents page={page ?? PAGES[0]!} />}</nav>
          <details key={slug} className="mt-3 border-b-[1.5px] border-line lg:hidden"><summary className="flex h-13 cursor-pointer list-none items-center gap-2.5 text-[17px] font-medium [&::-webkit-details-marker]:hidden"><Icon icon={Menu01Icon} size={20} />{page?.title ?? "All pages"}</summary><nav aria-label="Docs" className="pb-6 pl-3">{<Contents page={page ?? PAGES[0]!} />}</nav></details>
        </aside>
        <main className="min-w-0 pt-14 pb-28 max-sm:pt-9 max-sm:pb-20">
          {page ? (
            <article className="max-w-[44rem] text-[18px] leading-[1.65]">
              <h1 className="text-[clamp(38px,4.4vw,56px)] leading-[1.05] font-[540] tracking-[-0.022em] text-balance [font-stretch:104%]">{page.title}</h1>
              <p className="mt-4 text-[21px] leading-[1.5] text-ink-2">{page.intro}</p>
              {page.parts.map((s) => <section key={s.title} className="mt-13"><h2 id={idOf(s.title)} className="scroll-mt-26 text-[28px] leading-[1.2] font-semibold tracking-[-0.01em]">{s.title}</h2><div className="mt-4 grid gap-5">{s.blocks.map((b, i) => <Part key={i} b={b} />)}</div></section>)}
              {next && <a href={at(next.slug)} className="group mt-18 flex items-center justify-between gap-6 border-y-[1.5px] border-line py-6 hover:border-ink-2"><span><span className="block text-[15px] text-ink-2">Next</span><span className="text-[24px] leading-[1.3] font-semibold">{next.title}</span></span><span className="transition-transform duration-200 group-hover:translate-x-1.5"><Icon icon={ArrowRight01Icon} size={28} /></span></a>}
              <p className="mt-7 text-[16px] text-ink-2">Is something missing here? <a href={`${CODE}/issues`} className={`${link} text-ink`}>Tell us</a></p>
            </article>
          ) : (
            <div><h1 className="text-[clamp(38px,4.4vw,56px)] leading-[1.05] font-[540] tracking-[-0.022em]">This page does not exist</h1><p className="mt-4 text-[20px]"><a href="/docs" className={link}>Go to the first page of the docs</a></p></div>
          )}
        </main>
        {page && <aside className="sticky top-18 self-start pt-16 max-xl:hidden"><OnThisPage page={page} /></aside>}
      </div>
      <Footer />
    </>
  );
}

createRoot(document.getElementById("root")!).render(<Docs />);
