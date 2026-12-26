import type { CSSProperties } from "react";

/** Drawings hold only shape. Their colour comes from the page, by day and by night. */
const SIZE = { land: [2688, 911], lake: [2688, 960], nest: [676, 1087] } as const;
export type InkName = keyof typeof SIZE;
const cut = (image: string): CSSProperties => ({ maskImage: image, maskSize: "100% 100%", maskRepeat: "no-repeat" });

/** One drawing. Give it a width or a height; the other follows. */
export function Ink({ name, label, className = "", style, ref }: { name: InkName; label?: string; className?: string; style?: CSSProperties; ref?: React.Ref<HTMLSpanElement> }) {
  const [w, h] = SIZE[name];
  return <span ref={ref} {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })} className={`block bg-current ${className}`} style={{ aspectRatio: `${w} / ${h}`, ...cut(`url(/ink/${name}.webp)`), ...style }} />;
}
