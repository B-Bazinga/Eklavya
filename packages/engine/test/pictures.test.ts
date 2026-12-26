import { afterEach, expect, test } from "vitest";
import { startStandin, type Standin } from "../../../tools/standin/server.ts";
import { ChalkReader, Layout, PANEL, choosePicture, readPictures, toExcalidraw } from "../src";

const measure = { text: (t: string, size: number) => t.length * size * 0.48, math: (tex: string) => ({ w: tex.length * 13, h: 40 }) };
const photo = { src: "data:image/jpeg;base64,AAAA", w: 960, h: 640, credit: "Somebody, CC BY-SA 4.0, Wikimedia Commons" };
const board = (script: string) => {
  const reader = new ChalkReader();
  const layout = new Layout(measure);
  const marks = [...reader.feed(script), ...reader.end()].flatMap((l) => (l.type === "mark" ? [l.mark] : []));
  const drawings = marks.flatMap((m) => layout.place(m) ?? []);
  return { marks, layout, drawings };
};
let standin: Standin | null = null;
afterEach(async () => { await standin?.close(); standin = null; });

test("a picture has a name, search words and a caption, under any of its names", () => {
  for (const word of ["picture", "photo", "image"])
    expect(board(`@${word} heart "human heart anatomy" "The heart from the front"`).marks[0]).toMatchObject({ kind: "picture", id: "heart", query: "human heart anatomy", text: "The heart from the front" });
});

test("a picture keeps its shape and stays in its place, with its maker below", () => {
  const { layout } = board('@panel "How blood moves"\n@picture heart "human heart" "The heart"');
  for (const [w, h] of [[960, 640], [400, 900], [1600, 500]] as const) {
    const d = layout.picture("heart", { ...photo, w, h })!;
    const image = d.items.find((i) => i.t === "image")!;
    expect(image.box.w / image.box.h).toBeCloseTo(w / h, 3);
    expect(image.box.x).toBeGreaterThanOrEqual(d.box.x);
    const words = d.items.flatMap((i) => (i.t === "text" ? [i] : []));
    expect(words.map((t) => t.text)).toEqual(["The heart", expect.stringContaining("Somebody")]);
    expect(Math.max(...words.map((t) => t.y))).toBeLessThanOrEqual(d.box.y + d.box.h + 1);
  }
  expect(layout.picture("nothing", photo)).toBeNull();
  expect(layout.picture("heart", { ...photo, w: 0 })).toBeNull();
});

test("a picture after a table becomes smaller and does not move to another panel", () => {
  const { layout } = board('@panel "Sunset"\n@table When | What\n@row Noon | blue\n@row Evening | red\n@picture evening "sunset" "Evening"');
  const box = layout.boxOf("evening")!;
  expect(box.panel).toBe(0);
  expect(box.h).toBeGreaterThanOrEqual(240);
  expect(box.y + box.h).toBeLessThanOrEqual(PANEL.h);
});

test("Excalidraw gets the image itself", () => {
  const { layout } = board('@panel "How blood moves"\n@picture heart "human heart" "The heart"');
  const file = JSON.parse(JSON.stringify(toExcalidraw([layout.picture("heart", photo)!])));
  const scene = typeof file === "string" ? JSON.parse(file) : file;
  const image = scene.elements.find((e: { type: string }) => e.type === "image");
  expect(scene.files[image.fileId].dataURL).toBe(photo.src);
});

test("only free pictures that are large enough are offered, and their maker is plain text", () => {
  const info = { mime: "image/jpeg", width: 2000, height: 1500, thumburl: "https://upload.wikimedia.org/a.jpg", thumbwidth: 960, thumbheight: 720, descriptionurl: "https://commons.wikimedia.org/wiki/File:A.jpg", extmetadata: { LicenseShortName: { value: "CC BY 4.0" }, Artist: { value: '<a href="x">Asha &amp; Ravi</a>' } } };
  const found = readPictures([
    { title: "File:A_heart.jpg", imageinfo: [info] },
    { title: "File:No licence.jpg", imageinfo: [{ ...info, extmetadata: {} }] },
    { title: "File:Tiny.jpg", imageinfo: [{ ...info, width: 80 }] },
    { title: "File:Sound.ogg", imageinfo: [{ ...info, mime: "audio/ogg" }] },
    { title: "File:Empty.jpg" },
  ]);
  expect(found).toHaveLength(1);
  expect(found[0]).toMatchObject({ title: "A heart", credit: "Asha & Ravi, CC BY 4.0, Wikimedia Commons" });
});

test("a model looks at the pictures and takes one", async () => {
  standin = await startStandin({ delay: 0 });
  const route = { http: `http://127.0.0.1:${standin.port}`, ws: "" };
  expect(await choosePicture(route, [photo.src, photo.src], "a sunset", "Why the sky is blue", AbortSignal.timeout(5000))).toBe(0);
  expect(JSON.stringify(standin.seen[0]!.body)).toContain("image_url");
});

test("marks go around the image, not around the place that was kept for it", () => {
  const { layout } = board('@panel "How blood moves"\n@picture heart "human heart" "The heart"');
  const image = layout.picture("heart", { ...photo, w: 400, h: 900 })!.items.find((i) => i.t === "image")!;
  const ring = layout.place({ kind: "circle", id: "c", target: "heart", pen: "sindoor" })!;
  expect(ring.box.x).toBeCloseTo(image.box.x - 16, 0);
  expect(ring.box.w).toBeCloseTo(image.box.w + 32, 0);
});
