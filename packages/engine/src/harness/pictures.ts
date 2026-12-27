import { post, type Route } from "../sarvam/route";

/** A free picture with everything that has to be said about it. */
export type FoundPicture = { title: string; url: string; src: string; w: number; h: number; credit: string };

const WIDTH = "960";
type Info = { mime?: string; width?: number; height?: number; thumburl?: string; thumbwidth?: number; thumbheight?: number; descriptionurl?: string; extmetadata?: Record<string, { value?: unknown }> };
type Page = { title: string; index?: number; pageimage?: string; imageinfo?: Info[] };

const plain = (html: unknown) => String(html ?? "").replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&#0?39;|&quot;/g, "'").replace(/&\w+;/g, " ").replace(/\s+/g, " ").trim();

/** Keeps what may be shown and is large enough. */
export function readPictures(pages: Page[]): FoundPicture[] {
  return pages.flatMap((p) => {
    const i = p.imageinfo?.[0];
    if (!i?.thumburl || !/^image\/(jpeg|png|webp|svg)/.test(i.mime ?? "") || (i.width ?? 0) < 300) return [];
    const [w, h] = [i.thumbwidth ?? 0, i.thumbheight ?? 0];
    if (!w || !h || w / h > 3.2 || h / w > 2.4) return [];
    const licence = plain(i.extmetadata?.LicenseShortName?.value);
    if (!licence) return [];
    const maker = plain(i.extmetadata?.Artist?.value).slice(0, 60);
    return [{ title: p.title.replace(/^[^:]+:/, "").replace(/\.\w+$/, "").replace(/_/g, " "), url: i.descriptionurl ?? "", src: i.thumburl, w, h, credit: [maker, licence, "Wikimedia Commons"].filter(Boolean).join(", ") }];
  });
}

async function ask(site: string, params: Record<string, string>, signal: AbortSignal): Promise<Page[]> {
  const read = async () => {
    const res = await fetch(`https://${site}/w/api.php?${new URLSearchParams({ action: "query", format: "json", formatversion: "2", origin: "*", ...params })}`, { signal });
    return await res.json() as { error?: object; query?: { pages?: Page[] } };
  };
  let answer = await read();
  // The search of Wikimedia is sometimes busy for a moment.
  if (answer.error) answer = await new Promise((r) => setTimeout(r, 700)).then(read);
  return (answer.query?.pages ?? []).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
}
const INFO = { prop: "imageinfo", iiprop: "url|mime|size|extmetadata", iiextmetadatafilter: "Artist|LicenseShortName", iiurlwidth: WIDTH };

/** The main pictures of the articles that fit. Editors chose them, so they usually show the thing itself. */
async function fromArticles(query: string, signal: AbortSignal): Promise<FoundPicture[]> {
  const site = "en.wikipedia.org";
  const articles = await ask(site, { generator: "search", gsrsearch: query, gsrlimit: "4", prop: "pageimages", piprop: "name", pilicense: "free" }, signal);
  const names = articles.flatMap((a) => (a.pageimage ? [`File:${a.pageimage}`] : []));
  if (!names.length) return [];
  const found = await ask(site, { titles: names.join("|"), ...INFO }, signal);
  const place = (p: Page) => names.findIndex((n) => n.replace(/_/g, " ") === p.title);
  return readPictures(found.sort((a, b) => place(a) - place(b)));
}

async function fromCommons(query: string, signal: AbortSignal, most: number): Promise<FoundPicture[]> {
  return readPictures(await ask("commons.wikimedia.org", { generator: "search", gsrnamespace: "6", gsrsearch: `${query} filetype:bitmap|drawing`, gsrlimit: String(most), ...INFO }, signal));
}

/** Free pictures from Wikipedia and Wikimedia Commons. Needs no key. */
export async function findPictures(query: string, signal: AbortSignal, most = 4): Promise<FoundPicture[]> {
  const time = AbortSignal.any([signal, AbortSignal.timeout(5000)]);
  const [articles, commons] = await Promise.all([fromArticles(query, time).catch(() => []), fromCommons(query, time, Math.max(5, most * 2)).catch(() => [])]);
  // The best of both first.
  const mixed = [articles[0], commons[0], articles[1], commons[1], ...articles.slice(2), ...commons.slice(2)].filter((p) => !!p);
  return mixed.filter((p, i) => mixed.findIndex((q) => q.src === p.src || (q.title === p.title && Math.abs(q.w / q.h - p.w / p.h) < 0.03)) === i).slice(0, most);
}

/** A model with eyes takes the picture that fits, or none. A search alone would show wrong or unsuitable ones. */
export async function choosePicture(route: Route, pictures: string[], wanted: string, lesson: string, signal: AbortSignal): Promise<number | null> {
  const res = await post(route, "/v2/chat/completions", {
    model: "glm5.3-flash", max_tokens: 1200, temperature: 0, reasoning_effort: "low",
    messages: [{
      role: "user",
      content: [
        { type: "text", text: `A teacher wants to show "${wanted}" in a lesson about "${lesson}". Here are ${pictures.length} pictures, numbered from 1 in their order. Which one shows it clearly and correctly, and can be shown to children in school? Words in it must be English or an Indian language, or there must be none. Answer with its number only, or 0 if none does.` },
        ...pictures.map((url) => ({ type: "image_url", image_url: { url } })),
      ],
    }],
  }, signal);
  const { choices } = await res.json() as { choices?: { message?: { content?: string | null } }[] };
  const n = Number(/\d+/.exec(choices?.[0]?.message?.content ?? "")?.[0] ?? 0);
  return n >= 1 && n <= pictures.length ? n - 1 : null;
}
