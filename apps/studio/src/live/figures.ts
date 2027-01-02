import type { Figure, Found, Spot } from "@eklavya/engine";
import { fromFile } from "./photo";

const LARGE = 1200;

/** Opens a PDF here, on this computer, and cuts its figures out of their pages. What cannot be cut out is left away. */
export async function cutOut(file: Blob, spots: Spot[], signal: AbortSignal): Promise<{ figure: Figure; src: string }[]> {
  if (!spots.length) return [];
  const [pdf, { default: worker }] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
  pdf.GlobalWorkerOptions.workerSrc = worker;
  const base = new URL("/pdf/", location.href).href;
  const task = pdf.getDocument({ data: new Uint8Array(await file.arrayBuffer()), wasmUrl: `${base}wasm/`, standardFontDataUrl: `${base}fonts/`, useSystemFonts: true, isEvalSupported: false, verbosity: 0 } as Parameters<typeof pdf.getDocument>[0]);
  const out: { figure: Figure; src: string }[] = [];
  try {
    const book = await task.promise;
    for (const n of new Set(spots.map((s) => s.page))) {
      if (signal.aborted || n > book.numPages) break;
      try {
        const page = await book.getPage(n);
        const own = spots.filter((s) => s.page === n);
        const one = page.getViewport({ scale: 1 });
        // Sharp enough for the smallest figure on the page, and no larger than a screen can hold.
        const widest = Math.min(...own.map((s) => s.box[2] - s.box[0]));
        const view = page.getViewport({ scale: Math.min(3200 / Math.max(one.width, one.height), Math.max(1.6, 1000 / (one.width * widest))) });
        const canvas = document.createElement("canvas");
        [canvas.width, canvas.height] = [Math.ceil(view.width), Math.ceil(view.height)];
        await page.render({ canvas, viewport: view, background: "#fff" }).promise;
        for (const s of own) {
          const [x1, y1, x2, y2] = s.box;
          // A little air, because the edges were only estimated.
          const air = 0.006, x = Math.max(0, x1 - air) * canvas.width, y = Math.max(0, y1 - air) * canvas.height;
          const w = Math.min(1, x2 + air) * canvas.width - x, h = Math.min(1, y2 + air) * canvas.height - y;
          const k = Math.min(1, LARGE / Math.max(w, h));
          const cut = document.createElement("canvas");
          [cut.width, cut.height] = [Math.round(w * k), Math.round(h * k)];
          cut.getContext("2d")!.drawImage(canvas, x, y, w, h, 0, 0, cut.width, cut.height);
          out.push({ figure: { id: s.id, page: s.page, caption: s.caption, shows: s.shows, w: cut.width, h: cut.height }, src: cut.toDataURL("image/jpeg", 0.88) });
          cut.width = 0;
        }
        canvas.width = 0;
        page.cleanup();
      } catch { /* One page that cannot be drawn must not cost the others. */ }
    }
  } finally {
    void task.destroy();
  }
  return out;
}

/** The pictures that stood in a Word file, on slides or in a book. Tiny ones are only ornament. */
export async function ready(found: Found[]): Promise<{ figure: Figure; src: string; small: string }[]> {
  const all = await Promise.all(found.map(async (f) => {
    const p = await fromFile(f.file).catch(() => null);
    return p && p.w >= 160 && p.h >= 100 && p.w / p.h < 6 && p.h / p.w < 4 ? { figure: { id: f.id, page: f.page, caption: f.caption, shows: "", w: p.w, h: p.h }, src: p.src, small: p.small } : null;
  }));
  return all.filter((f) => !!f);
}
