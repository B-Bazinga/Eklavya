import { useEffect, useRef } from "react";
import { SILENT, type Bands } from "../live/bands";
import { frames } from "../ui/frames";
import { fragment, vertex } from "./feather.glsl";

export type OrbState = "idle" | "listening" | "thinking" | "speaking" | "held" | "muted" | "trouble";

type Look = { lean: number; fold: number; sat: number; gain: number; base: number };
export const LOOKS: Record<OrbState, Look> = {
  idle: { lean: 0, fold: 0.12, sat: 1, gain: 0, base: 0.08 },
  listening: { lean: 1.3, fold: 0, sat: 1, gain: 1.1, base: 0.12 },
  thinking: { lean: -3, fold: 0.1, sat: 1, gain: 0, base: 0.2 },
  speaking: { lean: 0, fold: 0, sat: 1, gain: 1.5, base: 0.1 },
  held: { lean: 0, fold: 1, sat: 1, gain: 0.4, base: 0 },
  muted: { lean: 0, fold: 0.5, sat: 0, gain: 0, base: 0 },
  trouble: { lean: -1, fold: 0.7, sat: 0.25, gain: 0, base: 0 },
};

/** Paints the feather. `keep`: the picture is read afterwards, as for a video. */
export function start(canvas: HTMLCanvasElement, keep = false) {
  const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: false, antialias: false, preserveDrawingBuffer: keep });
  if (!gl) return null;
  const shader = (type: number, source: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    return s;
  };
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const at = Object.fromEntries(["R", "t", "level", "lean", "fold", "sat", "tones"].map((n) => [n, gl.getUniformLocation(program, n)]));
  return (time: number, look: Look, level: number, tones: Bands) => {
    const { width, height } = canvas;
    gl.viewport(0, 0, width, height);
    gl.uniform2f(at.R!, width, height);
    gl.uniform1f(at.t!, time);
    gl.uniform1f(at.level!, level);
    gl.uniform1f(at.lean!, look.lean);
    gl.uniform1f(at.fold!, look.fold);
    gl.uniform1f(at.sat!, look.sat);
    gl.uniform3f(at.tones!, ...tones);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

/** `level` and `bands` are read on every frame: the loudness, and how strong the low, middle and high tones are. */
export function Orb({ state, level, bands }: { state: OrbState; level: () => number; bands?: () => Bands }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef({ state, level, bands });
  live.current = { state, level, bands };

  useEffect(() => {
    const canvas = ref.current!;
    const paint = start(canvas);
    if (!paint) {
      canvas.style.background = "radial-gradient(circle,#2c2090 24%,#12a5ad 26% 36%,#a5682f 40% 54%,#a8b545 58%,#1e7d5a 66%,transparent 72%)";
      return;
    }
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const now: Look = { ...LOOKS[live.current.state] };
    let loud = 0;
    const tones: Bands = [0, 0, 0];
    let time = 3;
    let last = performance.now();
    let seen = true;
    const see = new IntersectionObserver(([e]) => { seen = !!e?.isIntersecting; });
    see.observe(canvas);
    // As many pixels as are shown: every frame is painted anew, and the feather of a lesson is small.
    const measure = new ResizeObserver(([e]) => {
      const n = Math.round(Math.max(48, e!.contentRect.width) * Math.min(2, devicePixelRatio || 1));
      if (canvas.width !== n) canvas.width = canvas.height = n;
    });
    measure.observe(canvas);
    const stop = frames((t) => {
      if (!seen) return;
      // While nobody speaks it only breathes, for which half of the frames are enough.
      const still = live.current.state !== "speaking" && live.current.state !== "thinking" && loud < now.base + 0.03;
      if (still && t - last < 30) return;
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      const goal = LOOKS[live.current.state];
      const ease = 1 - Math.exp(-dt * 7);
      for (const k of ["lean", "fold", "sat", "gain", "base"] as const) now[k] += (goal[k] - now[k]) * ease;
      const target = now.base + now.gain * live.current.level();
      loud += (target - loud) * (1 - Math.exp(-dt * (target > loud ? 26 : 9)));
      time += dt * (calm.matches ? 0 : live.current.state === "thinking" ? 2.6 : 1);
      const heard = live.current.bands?.() ?? SILENT;
      for (const i of [0, 1, 2] as const) tones[i] += (heard[i] - tones[i]) * (1 - Math.exp(-dt * (heard[i] > tones[i] ? 22 : 6)));
      paint(time, now, loud, calm.matches ? SILENT : tones);
    });
    return () => { stop(); see.disconnect(); measure.disconnect(); };
  }, []);

  return <canvas ref={ref} width={200} height={200} style={{ width: "100%", height: "100%", display: "block" }} aria-hidden />;
}
