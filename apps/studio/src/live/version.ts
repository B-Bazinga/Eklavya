/** Whether version `a` came after version `b`. */
export const isNewer = (a: string, b: string) => {
  const [x, y] = [a, b].map((v) => v.replace(/^v/, "").split(".").map(Number)) as [number[], number[]];
  if (x.length !== 3 || x.some((n) => !Number.isInteger(n))) return false;
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i]! > (y[i] ?? 0);
};

/** What is new, in a few words: the bold beginning of each point in the notes of a release, or the whole point. */
export const points = (notes: string, most = 3) => [...notes.matchAll(/^[-*] +(.+)$/gm)]
  .map(([, line]) => (/^\*\*(.+?)\*\*/.exec(line!)?.[1] ?? line!).replace(/[*_`]/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[.:\s]+$/, ""))
  .filter((t) => t.length <= 110).slice(0, most);
