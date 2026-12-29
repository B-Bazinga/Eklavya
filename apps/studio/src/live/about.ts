import { READING, type Reading } from "@eklavya/engine";
import type { FileKind } from "./files";
import { store, type Lesson } from "./store";

/** What a file is and where it comes from: in its name, and written inside it. */
export type About = {
  name: string;
  /** The folder of its session, inside that of its subject if it has one. */
  folder: string;
  title: string; description: string; kind: string; session: string; id: string; subject: string; language: string; date: string; sections: string[];
};

const KINDS: Record<FileKind, string> = {
  notes: "Notes", "notes-md": "Notes", cards: "Cards", "cards-anki": "Cards for Anki", quiz: "Quiz", podcast: "Podcast", picture: "Board", board: "Board for Excalidraw", recording: "Class recording",
};
const ENDS: Record<FileKind, string> = { notes: "html", "notes-md": "md", cards: "html", "cards-anki": "txt", quiz: "html", podcast: "m4a", picture: "png", board: "excalidraw", recording: "mp4" };

/** Without signs that Windows does not allow in names, and not too long. */
export const nameOf = (s: string, most = 80) => [...s.replace(/\$/g, "").replace(/[\\/:*?"<>|\p{Cc}]+/gu, " ").replace(/\s+/g, " ").trim()].slice(0, most).join("").replace(/[. ]+$/, "") || "Lesson";
const day = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

export async function aboutFile(l: Lesson, what: FileKind, language: Reading = what === "podcast" || what === "recording" ? l.language : what === "quiz" ? l.kit.language : l.kit.read ?? l.kit.language): Promise<About> {
  const subject = l.subject ? (await store.subjects().catch(() => [])).find((s) => s.id === l.subject)?.name ?? "" : "";
  const speech = READING[language].english;
  const kind = what === "podcast" || language !== l.language ? `${KINDS[what]} (${speech})` : KINDS[what];
  const date = day(l.created);
  const title = nameOf(l.title);
  const sections = [...new Set(l.beats.flatMap((b) => b.marks).flatMap((m) => (m.kind === "panel" ? [m.text] : [])))];
  const summary = (l.kit.notes?.summary ?? l.question).replace(/\$/g, "").replace(/\s+/g, " ").trim();
  return { name: `${title} - ${kind} - ${date}.${ENDS[what]}`, folder: subject ? `${nameOf(subject, 60)}/${title}` : title, title: `${l.title}: ${kind}`, description: summary, kind, session: l.title, id: l.id, subject, language: speech, date, sections };
}

/** For music and video files. */
export const tagsOf = (a: About) => ({
  title: a.title, description: a.description, artist: "Eklavya", album: a.session, albumArtist: "Eklavya", genre: "Education", date: new Date(`${a.date}T12:00`),
  comment: `${a.kind} of the session "${a.session}"${a.subject ? `, subject ${a.subject}` : ""}, held on ${a.date}. ${a.sections.length ? `In it: ${a.sections.join("; ")}. ` : ""}Session ${a.id}`,
});

/** For web pages. */
export const metaTags = (a: About, esc: (s: string) => string) => Object.entries({
  description: a.description, author: "Eklavya", generator: "Eklavya", keywords: [a.session, a.subject, ...a.sections].filter(Boolean).join(", "),
  "eklavya:kind": a.kind, "eklavya:session": a.session, "eklavya:session-id": a.id, "eklavya:subject": a.subject, "eklavya:language": a.language, "eklavya:date": a.date,
}).filter(([, v]) => v).map(([k, v]) => `<meta name="${k}" content="${esc(v)}">`).join("");

/** For Markdown: programs like Obsidian read it as the properties of the note. */
export const frontMatter = (a: About) => `---\n${Object.entries({ title: a.title, session: a.session, session_id: a.id, subject: a.subject, language: a.language, date: a.date, about: a.description }).filter(([, v]) => v).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join("\n")}\n---\n\n`;

const TABLE = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = TABLE[(c ^ x) & 255]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

/** Writes words into a PNG, right after its head. */
export async function pngWith(png: Blob, a: About): Promise<Blob> {
  const code = new TextEncoder();
  const chunks = Object.entries({ Title: a.title, Description: a.description, Author: "Eklavya", Software: "Eklavya", Session: a.session, "Session ID": a.id, Subject: a.subject, "Creation Time": a.date }).filter(([, v]) => v).map(([k, v]) => {
    const body = code.encode(`iTXt${k}\0\0\0\0\0${v}`);
    const out = new Uint8Array(body.length + 8), view = new DataView(out.buffer);
    view.setUint32(0, body.length - 4);
    out.set(body, 4);
    view.setUint32(body.length + 4, crc(body));
    return out;
  });
  return new Blob([png.slice(0, 33), ...chunks, png.slice(33)], { type: "image/png" });
}
