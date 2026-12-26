/** Reads a function of x such as `x^2 - 3sin(x)`. No `eval`: the text comes from a model. */
const FUNCTIONS: Record<string, (n: number) => number> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
  exp: Math.exp, ln: Math.log, log: Math.log10, sqrt: Math.sqrt, abs: Math.abs,
};
const CONSTANTS: Record<string, number> = { pi: Math.PI, "π": Math.PI, e: Math.E };

type Fn = (x: number) => number;

export function compile(source: string): Fn | null {
  const text = source.replace(/^\s*(y|f\(x\))\s*=\s*/i, "").replace(/\*\*/g, "^").replace(/[·×]/g, "*").replace(/−/g, "-");
  const tokens = text.match(/\d+(?:\.\d+)?|\.\d+|[a-zπ]+|[-+*/^()]|\S/gi) ?? [];
  let i = 0;
  const fail = (): never => {
    throw new Error("not a function of x");
  };
  const eat = (t: string) => tokens[i] === t && !!++i;

  const sum = (): Fn => {
    let left = product();
    for (;;) {
      const a = left;
      if (eat("+")) { const b = product(); left = (x) => a(x) + b(x); }
      else if (eat("-")) { const b = product(); left = (x) => a(x) - b(x); }
      else return left;
    }
  };
  const product = (): Fn => {
    let left = signed();
    for (;;) {
      const a = left;
      const next = tokens[i];
      if (eat("*")) { const b = signed(); left = (x) => a(x) * b(x); }
      else if (eat("/")) { const b = signed(); left = (x) => a(x) / b(x); }
      else if (next && /^[\d.a-zπ(]/i.test(next)) { const b = power(); left = (x) => a(x) * b(x); }
      else return left;
    }
  };
  const signed = (): Fn => {
    if (eat("-")) { const a = signed(); return (x) => -a(x); }
    eat("+");
    return power();
  };
  const power = (): Fn => {
    const base = atom();
    if (!eat("^")) return base;
    const exponent = signed();
    return (x) => base(x) ** exponent(x);
  };
  const atom = (): Fn => {
    const t = tokens[i++] ?? fail();
    if (/^[\d.]/.test(t)) { const n = Number(t); return () => n; }
    if (t === "(") { const inner = sum(); if (!eat(")")) fail(); return inner; }
    const name = t.toLowerCase();
    if (name === "x" || name === "t") return (x) => x;
    if (Object.hasOwn(CONSTANTS, name)) { const n = CONSTANTS[name]!; return () => n; }
    const f = Object.hasOwn(FUNCTIONS, name) ? FUNCTIONS[name]! : fail();
    const inner = tokens[i] === "(" ? atom() : power();
    return (x) => f(inner(x));
  };

  try {
    const f = sum();
    return i === tokens.length ? f : null;
  } catch {
    return null;
  }
}
