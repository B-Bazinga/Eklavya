import type { CSSProperties } from "react";

/** Lettering and drawings hold only shape. Their colour comes from the page, by day and by night. */
const SIZE = { teach: [2073, 1629], taught: [2893, 1560], ask: [691, 387], interrupt: [1644, 496], look: [840, 391], practise: [1455, 395], keep: [822, 498], yours: [992, 468], archer: [1500, 2320], clay: [1600, 1684], tree: [2400, 1440], arrow: [450, 64], land: [2688, 911] } as const;
export type InkName = keyof typeof SIZE;
const DRAWN: InkName[] = ["archer", "clay", "tree", "arrow", "land"];
const file = (n: string, ext: string) => `url(/ink/${n}.${ext})`;
const cut = (image: string): CSSProperties => ({ maskImage: image, maskSize: "100% 100%", maskRepeat: "no-repeat" });

/** One word or drawing. Give it a width or a height; the other follows. */
export function Ink({ name, label, className = "", style, ref }: { name: InkName; label?: string; className?: string; style?: CSSProperties; ref?: React.Ref<HTMLSpanElement> }) {
  const [w, h] = SIZE[name];
  return <span ref={ref} {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })} className={`block bg-current ${className}`} style={{ aspectRatio: `${w} / ${h}`, ...cut(file(name, DRAWN.includes(name) ? "webp" : "svg")), ...style }} />;
}

/** A person is cut out of paper: whatever lies behind does not shine through, and at night a face stays a face. */
export function Figure({ name, label, className = "", style, ref }: { name: "archer" | "clay"; label: string; className?: string; style?: CSSProperties; ref?: React.Ref<HTMLSpanElement> }) {
  const [w, h] = SIZE[name];
  const lines = file(name, "webp"), body = file(`${name}-fill`, "webp");
  return (
    <span ref={ref} role="img" aria-label={label} className={`relative block ${className}`} style={{ aspectRatio: `${w} / ${h}`, ...style }}>
      <span className="absolute inset-0 bg-ink" style={cut(lines)} />
      <span className="absolute inset-0 bg-[var(--figure)]" style={cut(body)} />
      <span className="absolute inset-0 bg-[var(--figure-ink)]" style={{ ...cut(`${lines}, ${body}`), maskComposite: "intersect" }} />
    </span>
  );
}
