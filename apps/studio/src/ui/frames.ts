/** Calls back about 60 times a second, also on screens that are twice as fast: nothing here looks better for it, but costs double. */
export function frames(f: (t: number) => void): () => void {
  let frame = 0;
  let last = -Infinity;
  const loop = (t: number) => {
    frame = requestAnimationFrame(loop);
    if (t - last < 12) return;
    last = t;
    f(t);
  };
  frame = requestAnimationFrame(loop);
  return () => cancelAnimationFrame(frame);
}
