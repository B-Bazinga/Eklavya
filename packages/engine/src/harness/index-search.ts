export type Piece = { id: string; text: string; source: string; page?: number; vector?: number[] };
export type Found = Piece & { score: number };

const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{M}\p{N}]{2,}/gu) ?? [];

/** Finds pieces by words (BM25) and, where there are vectors, by meaning. */
export function find(pieces: Piece[], query: string, most = 4, vector?: number[]): Found[] {
  if (!pieces.length) return [];
  const docs = pieces.map((p) => {
    const count = new Map<string, number>();
    for (const w of words(p.text)) count.set(w, (count.get(w) ?? 0) + 1);
    return { count, length: [...count.values()].reduce((a, b) => a + b, 0) };
  });
  const average = docs.reduce((a, d) => a + d.length, 0) / docs.length || 1;
  const asked = [...new Set(words(query))];
  const known = asked.map((w) => docs.filter((d) => d.count.has(w)).length);
  const byWords = docs.map((d) => asked.reduce((sum, w, i) => {
    const tf = d.count.get(w) ?? 0;
    const idf = Math.log(1 + (docs.length - known[i]! + 0.5) / (known[i]! + 0.5));
    return sum + (idf * tf * 2.2) / (tf + 1.2 * (0.25 + (0.75 * d.length) / average));
  }, 0));
  const byMeaning = pieces.map((p) => (vector && p.vector ? p.vector.reduce((s, v, i) => s + v * (vector[i] ?? 0), 0) : 0));
  // Ranks can be added, scores of two different kinds cannot.
  const rank = (scores: number[]) => {
    const order = scores.map((s, i) => [s, i] as const).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]);
    return new Map(order.map(([, i], place) => [i, 1 / (20 + place)]));
  };
  const [a, b] = [rank(byWords), rank(byMeaning)];
  return pieces
    .map((p, i) => ({ ...p, score: (a.get(i) ?? 0) + (b.get(i) ?? 0) }))
    .filter((p) => p.score > 0).sort((x, y) => y.score - x.score).slice(0, most);
}
