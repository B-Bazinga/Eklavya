import { frames } from "./frames";
import { useEffect, useRef, type RefObject } from "react";
import { useNight } from "./ground";

const vertex = "attribute vec2 v;void main(){gl_Position=vec4(v,0.,1.);}";
/**
 * A painting printed in dots of ink. Each cell of the grid asks an ordered
 * pattern (Bayer, 8 × 8) whether the painting is dark enough there. The red
 * part of the image is the painting, the green part says where the bird is:
 * only the bird has colour.
 *
 * R size, S place and size of the painting in pixels, c cell, q what must stay
 * readable (left, top, right, bottom), a how much is printed, B where the bird's
 * neck is and which way its train falls. In the valley (tree 1) the leaves and the
 * water move, at the lake (tree 0) only the tips of the reeds.
 */
const fragment = /* glsl */ `precision highp float;uniform vec2 R;uniform vec4 S,q,B;uniform float c,t,a,px,tree,night;uniform vec3 ink;uniform sampler2D pic;
float b2(vec2 p){p=floor(p);return fract(p.x*.5+p.y*p.y*.75);}
float bayer(vec2 p){return b2(p*.25)*.0625+b2(p*.5)*.25+b2(p);}
void main(){vec2 f=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y),id=floor(f/c),p=(id+.5)*c;
vec2 u=(p-S.xy)/S.zw;
float leaves=mix(smoothstep(.62,.43,u.y)*max(smoothstep(.2,.12,u.x),smoothstep(.87,.92,u.x)),smoothstep(.45,.2,u.y)*smoothstep(.45,.6,u.x),tree);
u.x+=leaves*.0032*sin(t*1.1+u.y*22.+u.x*9.)+tree*smoothstep(.62,.8,u.y)*smoothstep(.5,.3,u.x)*.0028*sin(u.y*150.-t*1.8);
u.y+=leaves*.0022*sin(t*1.5+u.x*31.);
vec3 s=texture2D(pic,clamp(u,.002,.998)).rgb;float bird=smoothstep(.35,.65,s.g);
float d=1.-s.r;d=mix(smoothstep(.14,1.12,d),smoothstep(.14,.92,d),bird);
d*=smoothstep(0.,S.y>1.?.32:.10,u.y);d*=mix(1.,max(smoothstep(1.,.80,u.y),bird*smoothstep(1.,.95,u.y)),tree);
vec2 o=max(max(q.xy-p,p-q.zw),0.);d*=smoothstep(0.,1.,length(o)/(px*90.));
vec2 e=(u-vec2(.62,.55))*vec2(1.7,1.);d*=smoothstep(0.,.5,a*2.1-length(e));
if(d<=bayer(id)*.985+.008)discard;
float along=dot(u-B.xy,B.zw);
vec3 plume=mix(vec3(.07,.13,.60),vec3(.01,.45,.62),smoothstep(.0,.13,along));plume=mix(plume,vec3(.03,.46,.38),smoothstep(.13,.24,along));plume=mix(plume,vec3(.36,.46,.10),smoothstep(.30,.50,along)*.75);
plume=mix(plume,vec3(.16,.13,.58),smoothstep(.16,.24,along)*smoothstep(.74,.9,d));
vec3 k=mix(ink,plume,bird);
float bright=night;gl_FragColor=vec4(mix(k,k*1.35+.12,bright*bird),1.);}`;

type Box = { wide: number; left: number };
/** `bird`: its neck, and the way down its train, longer for a smaller bird. */
const PAINTINGS = {
  valley: {
    src: "/ink/valley.webp",
    label: "A peacock on a rock under a banyan tree, beside a river with lotus flowers, printed in dots of ink",
    bird: [0.585, 0.42, 0.616, 0.788], tree: 1,
    // As wide as the window or as high, but never so large that only a part of the bird is left.
    // Where the text is above the scene, the head of the bird stays below it.
    place: (W: number, H: number, bottom: number | null): Box => {
      const below = W < 1024 && bottom !== null ? ((H - bottom) / 0.7) * 1.778 : Infinity;
      const wide = Math.max(W, Math.min(H * 1.778, W * 2.15, below));
      return { wide, left: Math.min(0, Math.max(W - wide, W / 2 - wide * 0.7)) };
    },
  },
  lake: {
    src: "/ink/lake-tones.webp",
    label: "Two cranes stand in a lotus lake, and a peacock sits on the rocks, printed in dots of ink",
    bird: [0.793, 0.546, 1.18, 1.65], tree: 0,
    place: (W: number): Box => (W < 640 ? { wide: 864, left: W / 2 - 864 * 0.24 } : { wide: Math.max(W, 992), left: (W - Math.max(W, 992)) / 2 }),
  },
} as const;

/** A scene that stands at the bottom of a page and runs on behind the words. `text` is everything over it, `clear` what must stay readable: around it the print fades. */
export function Painting({ name, text: over, clear }: { name: keyof typeof PAINTINGS; text?: RefObject<HTMLElement | null>; clear?: RefObject<HTMLElement | null> }) {
  const painting = PAINTINGS[name];
  const ref = useRef<HTMLCanvasElement>(null);
  const night = useNight();
  const dark = useRef(night);
  const repaint = useRef(() => {});
  useEffect(() => { dark.current = night; repaint.current(); }, [night]);
  useEffect(() => {
    const canvas = ref.current!;
    const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: false, antialias: false });
    if (!gl) return;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, source);
      gl.compileShader(s);
      gl.attachShader(program, s);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const at = (n: string) => gl.getUniformLocation(program, n);
    const u = { R: at("R"), S: at("S"), c: at("c"), t: at("t"), a: at("a"), q: at("q"), ink: at("ink"), px: at("px"), night: at("night") };
    gl.uniform4fv(at("B"), painting.bird);
    gl.uniform1f(at("tree"), painting.tree);
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let ready = false, seen = true, began = 0;

    const paint = (now: number) => {
      if (!ready) return;
      const ratio = Math.min(2, Math.max(1, devicePixelRatio || 1));
      const [W, H] = [canvas.clientWidth, canvas.clientHeight];
      const [w, h] = [Math.round(W * ratio), Math.round(H * ratio)];
      if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
      const box = canvas.getBoundingClientRect();
      const text = over?.current?.getBoundingClientRect();
      const line = clear?.current?.getBoundingClientRect();
      const { wide, left } = painting.place(W, H, text ? text.bottom - box.top : null);
      const [high, top] = [wide / 1.778, H - wide / 1.778];
      const time = (now - began) / 1000;
      gl.viewport(0, 0, w, h);
      gl.uniform2f(u.R, w, h);
      gl.uniform4f(u.S, left * ratio, top * ratio, wide * ratio, high * ratio);
      gl.uniform1f(u.c, ratio < 1.5 ? 1 : 2);
      gl.uniform1f(u.px, ratio);
      gl.uniform1f(u.t, calm ? 4 : time);
      gl.uniform1f(u.a, calm ? 2 : time / 1.7);
      gl.uniform4f(u.q, ...(line ? [line.left - box.left, line.top - box.top, line.right - box.left, line.bottom - box.top].map((n) => n * ratio) : [0, 0, 0, 0]) as [number, number, number, number]);
      gl.uniform1f(u.night, dark.current ? 1 : 0);
      // Softer than the words, so that the words are read first and the bird is seen first.
      gl.uniform3f(u.ink, ...(dark.current ? [0.4, 0.5, 0.465] : [0.47, 0.565, 0.53]) as [number, number, number]);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    let stop = () => {};
    const still = () => paint(performance.now() + 6000);
    if (calm) repaint.current = still;

    const image = new Image();
    image.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
      ready = true;
      began = performance.now();
      if (calm) still(); else stop = frames((now) => { if (seen) paint(now); });
    };
    image.src = painting.src;
    const see = new IntersectionObserver(([e]) => { seen = !!e?.isIntersecting; });
    see.observe(canvas);
    const size = new ResizeObserver(() => { if (calm) still(); });
    size.observe(canvas);
    return () => { stop(); see.disconnect(); size.disconnect(); gl.getExtension("WEBGL_lose_context")?.loseContext(); };
  }, [painting, over, clear]);
  return <canvas ref={ref} role="img" aria-label={painting.label} className="absolute inset-0 size-full" />;
}
