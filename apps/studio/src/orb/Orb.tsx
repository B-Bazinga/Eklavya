import { useEffect, useRef } from "react";
import { fragment, vertex } from "./feather.glsl";

export type OrbState = "idle" | "listening" | "thinking" | "speaking" | "held" | "muted" | "trouble";

type Look = { lean: number; fold: number; sat: number; gain: number; base: number };
const LOOKS: Record<OrbState, Look> = {
  idle: { lean: 0, fold: 0.12, sat: 1, gain: 0, base: 0.08 },
  listening: { lean: 1.3, fold: 0, sat: 1, gain: 1.1, base: 0.12 },
  thinking: { lean: -3, fold: 0.1, sat: 1, gain: 0, base: 0.2 },
  speaking: { lean: 0, fold: 0, sat: 1, gain: 1.5, base: 0.1 },
  held: { lean: 0, fold: 1, sat: 1, gain: 0.4, base: 0 },
  muted: { lean: 0, fold: 0.5, sat: 0, gain: 0, base: 0 },
  trouble: { lean: -1, fold: 0.7, sat: 0.25, gain: 0, base: 0 },
};

function start(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: false, antialias: false });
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
  const at = Object.fromEntries(["R", "t", "level", "lean", "fold", "sat"].map((n) => [n, gl.getUniformLocation(program, n)]));
  return (time: number, look: Look, level: number) => {
    const { width, height } = canvas;
    gl.viewport(0, 0, width, height);
    gl.uniform2f(at.R!, width, height);
    gl.uniform1f(at.t!, time);
    gl.uniform1f(at.level!, level);
    gl.uniform1f(at.lean!, look.lean);
    gl.uniform1f(at.fold!, look.fold);
    gl.uniform1f(at.sat!, look.sat);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

/** `level` is read on every frame and answers with the loudness, 0 to 1. */
export function Orb({ state, level, size }: { state: OrbState; level: () => number; size: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef({ state, level });
  live.current = { state, level };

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
    let time = 3;
    let last = performance.now();
    let frame = 0;
    const loop = (t: number) => {
      frame = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      const goal = LOOKS[live.current.state];
      const ease = 1 - Math.exp(-dt * 7);
      for (const k of ["lean", "fold", "sat", "gain", "base"] as const) now[k] += (goal[k] - now[k]) * ease;
      const target = now.base + now.gain * live.current.level();
      loud += (target - loud) * (1 - Math.exp(-dt * (target > loud ? 26 : 9)));
      time += dt * (calm.matches ? 0 : live.current.state === "thinking" ? 2.6 : 1);
      paint(time, now, loud);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, []);

  const pixels = Math.round(size * Math.min(2, globalThis.devicePixelRatio || 1));
  return <canvas ref={ref} width={pixels} height={pixels} style={{ width: "100%", height: "100%", display: "block" }} aria-hidden />;
}
