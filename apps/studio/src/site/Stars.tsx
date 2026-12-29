import { GithubStars, GithubStarsIcon, GithubStarsLogo, GithubStarsNumber, GithubStarsParticles } from "@animate-ui/react/primitives/github-stars";
import { StarIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useEffect, useState, type ComponentProps } from "react";

/**
 * One number for the whole page. It is asked for when the page opens, every two
 * minutes while somebody looks, and when they come back. After a press on the
 * button that is most likely from giving a star, so it then asks a few times
 * more. GitHub allows 60 questions an hour, so tabs share the answer.
 */
const KEY = "eklavya stars";
const FRESH = 2 * 60_000;
const BACK = 15_000;
const AGAIN = [0, 3, 8, 20, 45, 75];
type Seen = { n: number | null; at: number };
let seen: Seen = { n: null, at: 0 };
let [asking, started, went, rest] = [false, false, false, 0];
let later: ReturnType<typeof setTimeout>[] = [];
const told = new Set<(n: number | null) => void>();
const keep = (s: Seen) => { seen = s; told.forEach((f) => f(s.n)); };
const recall = () => { try { const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Seen | null; if (s && s.at > seen.at) keep(s); } catch { /* storage is off */ } };

async function ask(repo: string, age: number) {
  recall();
  if (asking || document.hidden || Date.now() < rest || Date.now() - seen.at < age) return;
  asking = true;
  let n: number | null = null;
  try {
    const r = await fetch(`https://api.github.com/repos/${repo}`, { headers: { Accept: "application/vnd.github+json" }, cache: "no-store" });
    if (r.ok) n = ((await r.json()) as { stargazers_count: number }).stargazers_count;
    // A repository that is not public yet has no stars.
    else if (r.status === 404) n = 0;
    else rest = Number(r.headers.get("x-ratelimit-remaining")) === 0 ? Number(r.headers.get("x-ratelimit-reset")) * 1000 : Date.now() + 60_000;
  } catch { /* no connection: the last number stays */ }
  asking = false;
  if (n === null) return;
  keep({ n, at: Date.now() });
  try { localStorage.setItem(KEY, JSON.stringify(seen)); } catch { /* storage is off */ }
}

function listen(repo: string) {
  if (started) return;
  started = true;
  const back = () => {
    if (document.hidden) return;
    if (!went) return void ask(repo, BACK);
    went = false;
    later.forEach(clearTimeout);
    later = AGAIN.map((s) => setTimeout(() => void ask(repo, 0), s * 1000));
  };
  void ask(repo, FRESH);
  setInterval(() => void ask(repo, FRESH), 30_000);
  document.addEventListener("visibilitychange", back);
  addEventListener("focus", back);
  addEventListener("storage", (e) => { if (e.key === KEY) recall(); });
}

const Star = (p: Omit<ComponentProps<typeof HugeiconsIcon>, "icon">) => <HugeiconsIcon icon={StarIcon} strokeWidth={2} size={18} {...p} />;

/** GitHub's stars, with the button from Animate UI: the number rolls up, the star fills with it, and sparks fly. */
export function Stars({ href }: { href: string }) {
  const [n, set] = useState<number | null>(null);
  useEffect(() => { told.add(set); listen(new URL(href).pathname.slice(1)); set(seen.n); return () => { told.delete(set); }; }, [href]);
  const on = n !== null && n > 0;
  const press = () => { went = true; };
  // The key starts it afresh when the number arrives, so that it counts from zero.
  return (
    <GithubStars key={String(on)} asChild value={n ?? 0}>
      <a href={href} target="_blank" rel="noreferrer" onClick={press} onAuxClick={press} aria-label={!on ? "Star Eklavya on GitHub" : `Eklavya on GitHub, ${n} ${n === 1 ? "star" : "stars"}`} className="relative inline-flex h-11 shrink-0 items-center gap-2 rounded-full border-[1.5px] border-line px-4 text-[16px] leading-none font-medium whitespace-nowrap transition-colors duration-150 hover:border-ink-2 max-sm:hidden [&>svg:first-child]:size-[18px]">
        <GithubStarsLogo />
        {!on && <span>Star</span>}
        {on && <GithubStarsNumber className="tabular-nums" />}
        {on ? <GithubStarsParticles className="text-[#e2ae2e]"><GithubStarsIcon icon={Star} className="block size-[18px] fill-line stroke-line" color="#e2ae2e" /></GithubStarsParticles> : <Star aria-hidden="true" className="block text-ink-2" />}
      </a>
    </GithubStars>
  );
}
