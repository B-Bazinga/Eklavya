import { cardsToAnki, directionOf, type Reading, notesToMarkdown, shuffled, toExcalidraw, type Language, type Notes } from "@eklavya/engine";
import { asMathML, renderMath } from "../board/measure";
import { drawAll } from "../board/mermaid";
import { doodle, doodlesReady } from "../board/doodles";
import { fontRules } from "../board/picture";
import { findLabel, given, panelPicture, panelsOf } from "../board/panels";
import { cover } from "../ui/Cover";
import { Markdown } from "../ui/Markdown";
import { aboutFile, frontMatter, metaTags, pngWith, tagsOf, type About } from "./about";
import { folder } from "./folder";
import { soundFile } from "./sound";
import { podcastKey, store, type Lesson } from "./store";

/** Everything of a lesson that can be taken along. The files need neither Eklavya nor the internet. */
export type FileKind = "notes" | "notes-md" | "cards" | "cards-anki" | "quiz" | "podcast" | "picture" | "board" | "recording";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Text with formulas between $ signs. */
const rich = (s: string) => asMathML(() => s.split(/(\$[^$]+\$)/).map((p) => (/^\$[^$]+\$$/.test(p) ? renderMath(p.slice(1, -1)) : esc(p))).join(""));
const data = (b: Blob) => new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result as string); r.onerror = () => reject(r.error); r.readAsDataURL(b); });
const script = (o: unknown) => JSON.stringify(o).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
const ink = (name: string | undefined) => { const d = name && doodle(name); return d ? `<svg class="doodle" aria-hidden="true" viewBox="${(d[0] - 300) / 2} ${(d[1] - 300) / 2} 300 300"><path fill="currentColor" fill-rule="evenodd" d="${d[2]}"/></svg>` : ""; };

const STYLE = `*{box-sizing:border-box}:root{--ground:#fcfdfd;--raised:#fff;--ink:#14201d;--ink-2:#5b6965;--line:#e1e7e5;--peacock:#0b6e86;--leaf:#2f7d4f;--sindoor:#c2412d;--turmeric:#a56b00;color-scheme:light dark}
@media(prefers-color-scheme:dark){:root{--ground:#111917;--raised:#1a2421;--ink:#eef3f0;--ink-2:#9baba5;--line:#2a3733;--peacock:#5cc6db;--leaf:#7ccb97;--sindoor:#f08a75;--turmeric:#ebbe58}}
body{margin:0;background:var(--ground);color:var(--ink);font:18px/1.6 var(--ui)}h1,h2,h3{font-family:var(--display);font-weight:400;line-height:1.12;text-wrap:balance;margin:0}main{width:min(720px,100% - 40px);margin:0 auto;padding:44px 0 80px}
button{font:inherit;color:inherit;cursor:pointer}button:focus-visible{outline:2px solid var(--peacock);outline-offset:3px}.go{height:48px;border:0;border-radius:24px;padding:0 24px;background:var(--ink);color:var(--ground);font-weight:600}.quiet{color:var(--ink-2)}.doodle{display:block}
.bar{display:flex;align-items:center;gap:14px;color:var(--ink-2);font-size:15px;font-variant-numeric:tabular-nums}.bar i{flex:1;height:6px;border-radius:3px;background:var(--line);overflow:hidden}.bar b{display:block;height:100%;background:var(--ink);transition:width .3s}footer{margin-top:56px;color:var(--ink-2);font-size:14px}`;

async function page(title: string, lang: Reading, style: string, body: string, about: About, run = ""): Promise<Blob> {
  const css = getComputedStyle(document.documentElement);
  const families = [...`${css.getPropertyValue("--ui")},${css.getPropertyValue("--indic")},${css.getPropertyValue("--display")}`.matchAll(/"([^"]+)"/g)].map((m) => m[1]!);
  // Only what this text needs: every script has a font of its own.
  const fonts = await fontRules((f) => families.includes(f)).catch(() => "");
  return new Blob([`<!doctype html><html lang="${lang.split("-")[0]}" dir="${directionOf(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>${metaTags(about, esc)}<style>${fonts}:root{--ui:${css.getPropertyValue("--ui").replace(/var\(--indic\)/, css.getPropertyValue("--indic"))};--display:${css.getPropertyValue("--display")}}${STYLE}${style}</style></head><body>${body}${run && `<script>${run}</script>`}</body></html>`], { type: "text/html" });
}

async function notesPage(l: Lesson, notes: Notes, about: About): Promise<Blob> {
  const { renderToStaticMarkup } = await import("react-dom/server");
  const drawn = new Set(panelsOf(l).filter((p) => p.drawn).map((p) => p.panel));
  const parts: string[] = [];
  for (const s of notes.sections) {
    const panel = l.beats.find((b) => b.id === s.beat)?.panel ?? -1;
    const picture = drawn.delete(panel) ? await panelPicture(l, panel, true).then(data, () => "") : "";
    parts.push(`<section><h2>${rich(s.title)}</h2>${s.paragraphs.map((p) => `<p>${rich(p.text)}</p>`).join("")}${picture && `<img src="${picture}" alt="${esc(s.title)}">`}${s.points.length ? `<ul class="points">${s.points.map((p) => `<li>${rich(p)}</li>`).join("")}</ul>` : ""}${s.detail ? `<details open><summary>In detail</summary>${asMathML(() => renderToStaticMarkup(<Markdown>{s.detail!}</Markdown>))}</details>` : ""}</section>`);
  }
  const sources = l.sources.length ? `<section><h2>Sources</h2><ul>${l.sources.map((s) => `<li>${/^https?:/.test(s.url) ? `<a href="${esc(s.url)}">${esc(s.title)}</a>` : esc(s.title)}${s.page ? `, page ${s.page}` : ""}</li>`).join("")}</ul></section>` : "";
  return page(l.title, l.kit.read ?? l.kit.language, `h1{font-size:clamp(38px,7vw,60px)}h2{font-size:28px;margin:48px 0 10px}.lead{font-size:21px;line-height:1.5;font-weight:500}img{display:block;max-width:100%;max-height:460px;margin:22px auto;border-radius:16px;background:#fcfdfd}.points{padding-left:1.2em}.points li{margin:.3em 0}.points li::marker{color:var(--peacock)}summary{cursor:pointer;color:var(--peacock);font-weight:600}details{border-top:1.5px solid var(--line);padding-top:10px;margin-top:20px}h4{margin:24px 0 4px;font-size:1.1em}table{width:100%;border-collapse:collapse;text-align:left}td,th{border-bottom:1.5px solid var(--line);padding:8px 16px 8px 0;vertical-align:top}th{border-color:var(--peacock)}pre{overflow:auto;border:1.5px solid var(--line);border-radius:14px;padding:18px;font-size:15px}a{color:inherit}.confused{background:#b5432c;color:#fff;border-radius:24px;padding:26px 30px;margin-top:48px}.confused h2{margin-top:0}@media print{body{font-size:12pt}main{width:auto;padding:0}section{break-inside:avoid-page}.confused{background:none;color:inherit;border:1.5px solid}}`,
    `<main><h1>${rich(l.title)}</h1><p class="lead">${rich(notes.summary)}</p>${parts.join("")}${notes.confused ? `<section class="confused"><h2>Often confused</h2><p>${rich(notes.confused)}</p></section>` : ""}${sources}<footer>Notes from a lesson with Eklavya, ${about.date}</footer></main>`, about);
}

const TONES = ["#0a5a78", "#b5432c", "#25663f", "#8a5a00", "#553285"];

async function cardsPage(l: Lesson, about: About): Promise<Blob> {
  const cards = [];
  for (const [i, c] of (l.kit.cards ?? []).entries()) {
    let [front, back] = ["", ""];
    if (c.kind === "board") {
      const at = findLabel(l, c.back);
      if (at) [front, back] = await Promise.all([panelPicture(l, at.panel, true, (svg) => cover(svg, at.id)).then(data, () => ""), panelPicture(l, at.panel, true).then(data, () => "")]);
    } else if (c.kind === "picture") {
      const name = l.beats.filter((b) => b.id <= c.beat).flatMap((b) => b.marks).filter((m) => l.pictures?.[m.id]).at(-1)?.id ?? Object.keys(l.pictures ?? {})[0];
      const src = name ? given.get(`${l.id}/${name}`) ?? (await store.picture(`${l.id}/${name}`).catch(() => undefined)) : undefined;
      front = back = src ? (src.startsWith("data:image/") ? src : await fetch(src).then((r) => r.blob()).then(data, () => "")) : "";
    }
    const gap = c.kind === "gap";
    cards.push({
      tone: TONES[i % TONES.length], ink: front ? "" : ink(c.doodle), pf: front, pb: back,
      f: gap ? rich(c.front).replace(/_{2,}/g, '<span class="gap"></span>') : rich(c.front), b: gap ? rich(c.front).replace(/_{2,}/g, () => `<mark>${rich(c.back)}</mark>`) : rich(c.back),
    });
  }
  const style = `main{max-width:460px;padding-top:28px}h1{font-size:26px;margin-bottom:18px}.card{position:relative;display:block;width:100%;aspect-ratio:4/5;border:0;padding:0;background:none;perspective:1600px;margin-top:20px}.card>span{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .5s cubic-bezier(.3,.9,.4,1)}.open>span{transform:rotateY(180deg)}.side{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:flex-end;gap:20px;border-radius:26px;padding:34px;text-align:left;backface-visibility:hidden;font:400 clamp(23px,6.4vw,31px)/1.2 var(--display);overflow:hidden}.front{color:#fff}.back{transform:rotateY(180deg);background:var(--raised);color:var(--ink);border:1.5px solid var(--line);justify-content:center}.side img{min-height:0;flex:1;object-fit:contain;width:100%;border-radius:14px;background:#fcfdfd}.front .doodle{flex:1;min-height:0;width:66%;margin:auto}.gap{display:inline-block;width:3em;border-bottom:.09em solid}mark{background:#f2b63c66;color:inherit;padding:0 .12em}.ask{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:22px}.ask button{height:52px;border-radius:26px;border:1.5px solid var(--line);background:var(--raised);font-weight:600}.ask .go{border:0;background:var(--ink)}.one{grid-column:1/-1}.end{padding:60px 0;text-align:center}.end b{display:block;font:400 92px/1 var(--display)}.paper{display:none}@media print{main{display:none}.paper{display:block;padding:0}.paper div{display:grid;grid-template-columns:1fr 1fr;break-inside:avoid;border:1px dashed #999}.paper p{margin:0;padding:18px;min-height:110px}.paper p+p{border-left:1px dashed #999}}@media(prefers-reduced-motion:reduce){.card>span{transition:none}}`;
  const run = `const C=${script(cards)};let q=C.map((_,i)=>i),miss=new Set,open=false;const m=document.getElementById("deck");
function side(c,b){const p=b?c.pb:c.pf;return'<span class="side '+(b?"back":"front")+'"'+(b?"":' style="background:'+c.tone+'"')+">"+(p?'<img alt="" src="'+p+'">':b?"":c.ink)+"<span>"+(b?c.b:c.f)+"</span></span>"}
function show(){const n=C.length;if(!q.length){m.innerHTML='<div class="end"><b>'+(n-miss.size)+" / "+n+'</b><p class="quiet">known at once</p><button class="go" id="again">Once more</button></div>';document.getElementById("again").onclick=()=>{q=C.map((_,i)=>i).sort(()=>Math.random()-.5);miss.clear();show()};return}open=false;m.innerHTML='<div class="bar"><i><b style="width:'+(n-q.length)/n*100+'%"></b></i>'+(n-q.length)+" of "+n+'</div><button class="card" aria-label="Turn the card"><span>'+side(C[q[0]])+side(C[q[0]],1)+'</span></button><div class="ask"></div>';m.querySelector(".card").onclick=turn;ask()}
function ask(){const a=m.querySelector(".ask");a.innerHTML=open?'<button data-a="0">Again</button><button class="go" data-a="1">I knew it</button>':'<button class="go one">Turn the card</button>';a.querySelectorAll("button").forEach(b=>b.onclick=()=>b.dataset.a?reply(+b.dataset.a):turn())}
function turn(){open=!open;m.querySelector(".card").classList.toggle("open",open);ask()}function reply(k){const c=q.shift();if(!k){miss.add(c);q.push(c)}show()}
addEventListener("keydown",e=>{if(!q.length)return;if(e.key===" "){e.preventDefault();turn()}else if(open&&e.key==="1")reply(0);else if(open&&(e.key==="2"||e.key==="Enter")){e.preventDefault();reply(1)}});show()`;
  return page(`Cards: ${l.title}`, l.kit.read ?? l.kit.language, style, `<main><h1>${rich(l.title)}</h1><div id="deck"></div><footer>Space turns the card, 1 is again, 2 is known. Printed, the cards can be cut out. Made with Eklavya</footer></main><div class="paper">${cards.map((c) => `<div><p>${c.f}</p><p>${c.b}</p></div>`).join("")}</div>`, about, run);
}

async function quizPage(l: Lesson, about: About): Promise<Blob> {
  const items = (l.kit.quiz ?? []).map((q, n) => {
    const kind = q.kind ?? "choice";
    const places = kind === "truth" ? [0, 1] : shuffled(q.options.length, n + 5);
    return { kind, q: rich(q.question), ink: ink(q.doodle), why: rich(q.why), right: q.answer, o: places.map((i) => ({ i, t: rich(q.options[i]!), w: q.wrong?.[i] ? rich(q.wrong[i]!) : "" })) };
  });
  const style = `h1{font-size:22px;margin-bottom:16px}h2{font-size:clamp(28px,5.4vw,42px);margin:30px 0 24px}.ask{display:flex;align-items:start;gap:24px}.ask h2{flex:1}.ask .doodle{width:104px;margin-top:22px;color:var(--peacock)}.o{display:flex;gap:16px;align-items:center;width:100%;min-height:62px;margin:10px 0;padding:10px 18px 10px 12px;text-align:left;border:1.5px solid var(--line);border-radius:18px;background:var(--raised)}.o:not(:disabled):hover{border-color:var(--ink-2)}.o i{flex:none;display:grid;place-items:center;width:40px;height:40px;border-radius:11px;background:var(--line);font:400 20px/1 var(--display)}.o small{display:block;color:var(--ink-2);font-size:16px}.o:disabled{cursor:default;opacity:.62}.o.right{border-color:var(--leaf);opacity:1}.o.right i{background:var(--leaf);color:var(--ground)}.o.wrong{border-color:var(--sindoor);opacity:1}.o.wrong i{background:var(--sindoor);color:var(--ground)}.why{margin:22px 0;padding-left:18px;border-left:4px solid var(--turmeric)}.end{padding:50px 0}.end b{display:block;font:400 104px/1 var(--display)}`;
  const run = `const Q=${script(items)};let n=0,good=0,order=[];const m=document.getElementById("quiz"),L="ABCDE";
function show(){if(n>=Q.length){m.innerHTML='<div class="end"><b>'+good+" / "+Q.length+'</b><p class="quiet">'+(good===Q.length?"All of them. That is yours now.":"The ones that were wrong are worth another look.")+'</p><button class="go">Once more</button></div>';m.querySelector("button").onclick=()=>{n=good=0;show()};return}const q=Q[n];order=[];m.innerHTML='<div class="bar"><i><b style="width:'+n/Q.length*100+'%"></b></i>'+(n+1)+" of "+Q.length+'</div><div class="ask"><h2>'+q.q+"</h2>"+q.ink+"</div>"+(q.kind==="order"?'<p class="quiet">Press the steps in their order.</p>':"")+q.o.map((o,k)=>'<button class="o"><i>'+(q.kind==="order"?"":L[k])+"</i><span>"+o.t+"</span></button>").join("")+'<div id="after"></div>';const b=[...m.querySelectorAll(".o")];b.forEach((x,k)=>x.onclick=()=>{if(q.kind!=="order")return done(q.o[k].i===q.right,k);const at=order.indexOf(k);at<0?order.push(k):order.splice(at,1);b.forEach((y,j)=>y.firstChild.textContent=order.includes(j)?order.indexOf(j)+1:"");if(order.length===b.length)done(order.every((v,j)=>q.o[v].i===j),-1)})}
function done(ok,k){const q=Q[n];if(ok)good++;const b=[...m.querySelectorAll(".o")];b.forEach((x,j)=>{x.disabled=true;const o=q.o[j];if(q.kind==="order"){x.classList.add(q.o[order[o.i]].i===o.i?"right":"wrong");x.firstChild.textContent=o.i+1}else if(o.i===q.right)x.classList.add("right");else if(j===k){x.classList.add("wrong");if(o.w)x.lastChild.innerHTML+="<small>"+o.w+"</small>"}});const a=document.getElementById("after");a.innerHTML='<p class="why">'+q.why+'</p><button class="go">'+(n+1<Q.length?"Next question":"See the result")+"</button>";const g=a.querySelector("button");g.onclick=()=>{n++;show()};g.focus()}show()`;
  return page(`Quiz: ${l.title}`, l.kit.language, style, `<main><h1>${rich(l.title)}</h1><div id="quiz"></div><footer>Made with Eklavya</footer></main>`, about, run);
}

/** Makes the file, with words in it that say what it is, and puts it into the folder of its session. */
export async function download(lesson: Lesson, what: FileKind, language?: Language, shown?: () => Parameters<typeof toExcalidraw>[0], picture?: (n: string) => string | null, chart?: Parameters<typeof toExcalidraw>[2]): Promise<void> {
  const file = await makeFile(lesson, what, language, shown, picture, chart);
  if (file) await folder.save(file.name, file.blob, file.about.folder);
}

export async function makeFile(lesson: Lesson, what: FileKind, language?: Language, shown?: () => Parameters<typeof toExcalidraw>[0], picture?: (n: string) => string | null, chart?: Parameters<typeof toExcalidraw>[2]): Promise<{ name: string; blob: Blob; about: About } | null> {
  const { kit, title } = lesson;
  const about = await aboutFile(lesson, what, language);
  let { name } = about;
  let blob: Blob | null = null;
  if (what === "recording") blob = (await store.video(lesson.id)) ?? null;
  else if (what === "podcast") {
    const spoken = language ?? kit.podcast?.language ?? kit.language;
    const sound = await store.pcm(podcastKey(lesson, spoken));
    if (sound) { const f = await soundFile(sound, store.rate, tagsOf(about)); blob = f.blob; name = name.replace(/m4a$/, f.end); }
  } else {
    await Promise.all([doodlesReady(), drawAll(lesson.beats.flatMap((b) => b.marks))]);
    if (what === "notes" && kit.notes) blob = await notesPage(lesson, kit.notes, about);
    if (what === "notes-md" && kit.notes) blob = new Blob([frontMatter(about), notesToMarkdown(title, kit.notes, lesson.sources)], { type: "text/markdown" });
    if (what === "cards" && kit.cards) blob = await cardsPage(lesson, about);
    // Anki reads the lines with # at the beginning as settings, and the deck gets the name of the session.
    if (what === "cards-anki" && kit.cards) blob = new Blob([cardsToAnki(kit.cards).replace(/^((?:#.*\n)+)/, (head) => `${head}#deck:Eklavya::${about.session.replace(/:+|\s+/g, " ")}\n#tags:eklavya ${about.date}\n`)], { type: "text/plain" });
    if (what === "quiz" && kit.quiz) blob = await quizPage(lesson, about);
    if (what === "picture") blob = await pngWith(await panelPicture(lesson, null), about);
    if (what === "board" && shown && picture) {
      const { name: _, folder: __, ...eklavya } = about;
      blob = new Blob([JSON.stringify({ ...(JSON.parse(toExcalidraw(shown(), picture, chart)) as object), eklavya }, null, 1)], { type: "application/json" });
    }
  }
  return blob && { name, blob, about };
}
