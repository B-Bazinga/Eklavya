import { useEffect, useRef } from "react";
import { useNight } from "../ui/ground";

/** Bayer's pattern, 4 × 4: which dots of the print stay when it gets thinner. */
const ORDER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16);
const DOT = 2;
/** How much of the letters is above the end of the page. */
const SHOWN = 0.79;

/** The name as wide as the page, cut by its end. The letters thin out into dots on the way down. */
export function Name() {
  const ref = useRef<HTMLCanvasElement>(null);
  const night = useNight();
  useEffect(() => {
    const canvas = ref.current!;
    let gone = false;
    const print = () => {
      const width = canvas.parentElement!.clientWidth;
      const ratio = Math.min(2, devicePixelRatio || 1);
      const pen = canvas.getContext("2d")!;
      const set = (size: number) => { pen.font = `400 ${size}px "Rozha One"`; pen.letterSpacing = `${-size * 0.012}px`; };
      set(100);
      const at100 = pen.measureText("Eklavya");
      const size = (100 * width) / (at100.actualBoundingBoxLeft + at100.actualBoundingBoxRight);
      const tall = (at100.actualBoundingBoxAscent * size) / 100;
      const height = Math.round(tall * SHOWN);
      [canvas.width, canvas.height] = [Math.round(width * ratio), Math.round(height * ratio)];
      canvas.style.height = `${height}px`;
      pen.scale(ratio, ratio);
      set(size);
      const [from, to] = getComputedStyle(canvas).getPropertyValue("--print").split("/") as [string, string];
      const fill = pen.createLinearGradient(0, 0, 0, height);
      fill.addColorStop(0, from.trim());
      fill.addColorStop(1, to.trim());
      pen.fillStyle = fill;
      pen.fillText("Eklavya", (at100.actualBoundingBoxLeft * size) / 100, tall);
      // Take dots out: none in the upper part, most of them at the end.
      pen.globalCompositeOperation = "destination-out";
      pen.beginPath();
      for (let y = 0, row = 0; y < height; y += DOT, row++) {
        const thin = Math.max(0, (y / height - 0.38) / 0.62) ** 1.4 * 0.86;
        for (let x = 0, col = 0; x < width; x += DOT, col++) if (ORDER[(row % 4) * 4 + (col % 4)]! < thin) pen.rect(x, y, DOT, DOT);
      }
      pen.fill();
      pen.globalCompositeOperation = "source-over";
    };
    const size = new ResizeObserver(() => { if (!gone) print(); });
    void document.fonts.load('100px "Rozha One"', "Eklavya").then(() => { if (!gone) size.observe(canvas.parentElement!); });
    return () => { gone = true; size.disconnect(); };
  }, [night]);
  return <canvas ref={ref} role="img" aria-label="Eklavya" className="block w-full" />;
}
