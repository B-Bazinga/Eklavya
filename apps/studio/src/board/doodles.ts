/** The pictograms of the board: width, height and outline, by name. They are fetched once, when a board needs them. */
export type Doodle = [w: number, h: number, d: string];
let all: Record<string, Doodle> | null = null;
let coming: Promise<void> | null = null;

export const doodle = (name: string): Doodle | null => all?.[name] ?? null;
export const doodlesReady = () => (coming ??= fetch("/ink/doodles.json").then((r) => r.json()).then((d) => { all = d; }, () => { coming = null; }));

/** For files that leave the app. */
export function doodleFile(name: string): string | null {
  const d = doodle(name);
  return d && `data:image/svg+xml;base64,${btoa(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${(d[0] - 300) / 2} ${(d[1] - 300) / 2} 300 300" width="300" height="300"><path fill="#14201d" fill-rule="evenodd" d="${d[2]}"/></svg>`)}`;
}
