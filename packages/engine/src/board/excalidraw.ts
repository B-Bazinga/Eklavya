import type { Drawn, Pen } from "../chalk/types";
import type { Drawing, Item, Point } from "./layout";

const COLORS: Record<Pen, string> = { ink: "#14201d", peacock: "#0b6e86", leaf: "#2f7d4f", turmeric: "#a56b00", sindoor: "#c2412d", jamun: "#6b3fa0" };

/** The board as an Excalidraw file, every part of it editable. */
export function toExcalidraw(drawings: Drawing[], /** A pictogram as a data address. */ art?: (name: string) => string | null, /** A mermaid diagram as a data address. */ chart?: (d: Drawn) => string | null): string {
  let n = 0;
  const files: Record<string, object> = {};
  const base = (type: string, pen: Pen, x: number, y: number, width: number, height: number, group: string, more: object) => ({
    id: `e${++n}`, type, x, y, width, height, angle: 0, strokeColor: COLORS[pen], backgroundColor: "transparent", fillStyle: "solid", strokeWidth: 2, strokeStyle: "solid",
    roughness: 1, opacity: 100, groupIds: [group], frameId: null, roundness: null, seed: n * 7919, version: 1, versionNonce: n, isDeleted: false, boundElements: null, updated: 1, link: null, locked: false, ...more,
  });
  const line = (points: Point[], pen: Pen, group: string, more: object = {}) => {
    const [x, y] = points[0]!;
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    return base("line", pen, x, y, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), group, {
      points: points.map((p) => [p[0] - x, p[1] - y]), lastCommittedPoint: null, startBinding: null, endBinding: null, startArrowhead: null, endArrowhead: null, ...more,
    });
  };
  const text = (value: string, x: number, y: number, size: number, pen: Pen, align: string, group: string, family = 5) => {
    const lines = value.split("\n");
    const width = Math.max(...lines.map((l) => l.length)) * size * 0.52;
    const left = align === "center" ? x - width / 2 : align === "right" ? x - width : x;
    return base("text", pen, left, y, width, lines.length * size * 1.25, group, {
      text: value, originalText: value, fontSize: size, fontFamily: family, textAlign: align, verticalAlign: "top", containerId: null, lineHeight: 1.25, autoResize: true,
    });
  };
  const one = (i: Item, group: string): object | [] => {
    switch (i.t) {
      case "text": return text(i.text, i.x, i.y - i.size * 0.95, i.size, i.pen, { start: "left", middle: "center", end: "right" }[i.anchor], group);
      case "line": return line(i.points, i.pen, group, { strokeWidth: i.width, strokeStyle: i.dashed ? "dashed" : "solid", opacity: i.quiet ? 30 : 100, ...(i.curved && { roundness: { type: 2 } }) });
      case "area": return line([...i.points, i.points[0]!], i.pen, group, { roundness: { type: 2 }, backgroundColor: i.full ? COLORS[i.pen] : `${COLORS[i.pen]}22`, ...(i.clean && { roundness: null, roughness: 0, strokeWidth: 1 }) });
      case "marker": return line([i.from, i.to], i.pen, group, { strokeWidth: 24, opacity: 26, roughness: 0 });
      case "math": return text(i.tex, i.box.x, i.box.y, 24, i.pen, "left", group);
      case "code": return text(i.text, i.box.x + 24, i.box.y + 18, i.size, "ink", "left", group, 8);
      case "doodle": {
        const src = art?.(i.name);
        if (!src) return [];
        files[i.name] = { id: i.name, mimeType: "image/svg+xml", dataURL: src, created: 1 };
        return base("image", "ink", i.box.x, i.box.y, i.box.w, i.box.h, group, { fileId: i.name, status: "saved", scale: [1, 1] });
      }
      case "part": return [];
      case "frame": return base("rectangle", i.pen, i.box.x, i.box.y, i.box.w, i.box.h, group, { strokeWidth: 3, roundness: { type: 3 } });
      case "chart": {
        const src = chart?.(i.drawn);
        if (!src) return [];
        const id = `c${n}`;
        files[id] = { id, mimeType: "image/svg+xml", dataURL: src, created: 1 };
        return base("image", "ink", i.box.x, i.box.y, i.box.w, i.box.h, group, { fileId: id, status: "saved", scale: [1, 1] });
      }
      case "image": {
        const id = `f${n}`;
        files[id] = { id, mimeType: /^data:([^;,]+)/.exec(i.src)?.[1] ?? "image/jpeg", dataURL: i.src, created: 1 };
        return base("image", "ink", i.box.x, i.box.y, i.box.w, i.box.h, group, { fileId: id, status: "saved", scale: [1, 1] });
      }
      case "shape": return base(i.shape === "circle" ? "ellipse" : i.shape === "diamond" ? "diamond" : "rectangle", i.pen, i.box.x, i.box.y, i.box.w, i.box.h, group, {
        backgroundColor: `${COLORS[i.pen]}1a`, ...((i.shape === "round" || i.shape === "cloud") && { roundness: { type: 3 } }),
      });
    }
  };
  return JSON.stringify({ type: "excalidraw", version: 2, source: "eklavya", elements: drawings.flatMap((d) => d.items.flatMap((i) => one(i, d.id))), appState: { viewBackgroundColor: "#fcfdfd", gridSize: null }, files }, null, 1);
}
