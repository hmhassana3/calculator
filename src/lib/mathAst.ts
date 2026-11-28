// Structured (AST based) calculation engine for the 2D book-style math editor.
//
//   LaTeX (from MathLive)  ->  MathJSON tree (Compute Engine's LaTeX parser)
//                          ->  evaluate() below (complex numbers, matrices, calculus, DEG/RAD)
//
// Nothing here guesses: anything the engine cannot evaluate exactly raises a MathError
// that is shown to the user as "Math Error: <reason>".

import { parse as parseLatexToJson } from '@cortex-js/compute-engine/latex-syntax';
import { formatNumber, type AngleMode } from './mathEngine';

/* ------------------------------------------------------------------ */
/* Tree normalisation                                                  */
/* ------------------------------------------------------------------ */

export type MJ = number | string | MJ[];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function norm(n: any): MJ {
  if (typeof n === 'number') return n;
  if (typeof n === 'string') return n;
  if (Array.isArray(n)) return n.map(norm);
  if (n && typeof n === 'object') {
    if ('num' in n) {
      const s = String(n.num);
      if (s === '+Infinity' || s === 'Infinity') return 'PositiveInfinity';
      if (s === '-Infinity') return ['Negate', 'PositiveInfinity'];
      return Number(s.replace(/[()]/g, ''));
    }
    if ('sym' in n) return String(n.sym);
    if ('str' in n) return ['__str', String(n.str)];
    if ('fn' in n) return norm(n.fn);
  }
  return ['Error', 'bad-node'];
}

export class MathError extends Error {
  /** 'incomplete' errors are hidden while typing, the others are shown. */
  code: 'incomplete' | 'error';
  constructor(message: string, code: 'incomplete' | 'error' = 'error') {
    super(message);
    this.code = code;
  }
}
const err = (m: string) => new MathError(m);

function hasError(n: MJ): boolean {
  if (!Array.isArray(n)) return false;
  if (n[0] === 'Error') return true;
  return n.some(hasError);
}

export function parseToTree(latex: string): MJ {
  const src = latex.trim();
  if (!src) throw new MathError('empty', 'incomplete');
  if (src.includes('\\placeholder')) throw new MathError('incomplete expression', 'incomplete');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let json: any;
  try { json = parseLatexToJson(src); } catch { throw err('could not read this expression'); }
  const tree = norm(json);
  if (hasError(tree)) throw new MathError('incomplete or invalid expression', 'incomplete');
  return tree;
}

/* ------------------------------------------------------------------ */
/* Values                                                              */
/* ------------------------------------------------------------------ */

interface Cx { re: number; im: number }
interface Sc extends Cx { k: 's'; ang?: boolean }
interface Mat { k: 'm'; rows: Cx[][] }
interface Bool { k: 'b'; v: boolean }
type Val = Sc | Mat | Bool;

const S = (re: number, im = 0, ang = false): Sc => ({ k: 's', re, im, ang });
const clean = (x: number) => (Number.isFinite(x) ? parseFloat(x.toPrecision(15)) : x);
const isInt = (x: number) => Math.abs(x - Math.round(x)) < 1e-9;
const TOL = 1e-12;

function cleanCx(z: Cx): Cx {
  const mag = Math.hypot(z.re, z.im);
  let { re, im } = z;
  if (mag > 0) {
    if (Math.abs(im) < 1e-14 * mag) im = 0;
    if (Math.abs(re) < 1e-14 * mag) re = 0;
  }
  return { re: clean(re), im: clean(im) };
}

const cAdd = (a: Cx, b: Cx): Cx => ({ re: a.re + b.re, im: a.im + b.im });
const cSub = (a: Cx, b: Cx): Cx => ({ re: a.re - b.re, im: a.im - b.im });
const cMul = (a: Cx, b: Cx): Cx => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re });
function cDiv(a: Cx, b: Cx): Cx {
  const d = b.re * b.re + b.im * b.im;
  if (d === 0) throw err('Cannot divide by zero');
  return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
}
const cAbs = (a: Cx) => Math.hypot(a.re, a.im);
const cExp = (a: Cx): Cx => { const e = Math.exp(a.re); return { re: e * Math.cos(a.im), im: e * Math.sin(a.im) }; };
function cLn(a: Cx): Cx {
  if (a.re === 0 && a.im === 0) throw err('ln(0) is undefined');
  return { re: Math.log(cAbs(a)), im: Math.atan2(a.im, a.re) };
}
function cSqrt(a: Cx): Cx {
  if (a.im === 0) return a.re >= 0 ? { re: Math.sqrt(a.re), im: 0 } : { re: 0, im: Math.sqrt(-a.re) };
  const m = cAbs(a);
  const re = Math.sqrt((m + a.re) / 2);
  const im = Math.sign(a.im) * Math.sqrt((m - a.re) / 2);
  return { re, im };
}
function cPowInt(a: Cx, n: number): Cx {
  let result: Cx = { re: 1, im: 0 };
  let base = a;
  let e = Math.abs(n);
  while (e > 0) {
    if (e & 1) result = cMul(result, base);
    base = cMul(base, base);
    e = Math.floor(e / 2);
  }
  return n < 0 ? cDiv({ re: 1, im: 0 }, result) : result;
}
function cPow(a: Cx, b: Cx): Cx {
  const aZero = a.re === 0 && a.im === 0;
  if (b.im === 0 && isInt(b.re) && Math.abs(b.re) <= 1024) {
    const n = Math.round(b.re);
    if (aZero) {
      if (n === 0) throw err('0^0 is undefined');
      if (n < 0) throw err('Cannot divide by zero');
      return { re: 0, im: 0 };
    }
    if (a.im === 0) return { re: Math.pow(a.re, n), im: 0 };
    return cPowInt(a, n);
  }
  if (aZero) {
    if (b.im === 0 && b.re > 0) return { re: 0, im: 0 };
    throw err('0 raised to this power is undefined');
  }
  if (a.im === 0 && b.im === 0 && a.re > 0) return { re: Math.pow(a.re, b.re), im: 0 };
  return cExp(cMul(b, cLn(a)));
}

function real(v: Val, what = 'This operation'): number {
  if (v.k !== 's') throw err(`${what} needs a number`);
  if (Math.abs(v.im) > TOL * Math.max(1, Math.abs(v.re))) throw err(`${what} needs a real number (got a complex value)`);
  return v.re;
}
function scalar(v: Val, what = 'This operation'): Sc {
  if (v.k !== 's') throw err(`${what} needs a number`);
  return v;
}

/* ------------------------------------------------------------------ */
/* Number theory helpers                                               */
/* ------------------------------------------------------------------ */

const LANCZOS = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
  -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
];
function gammaFn(x: number): number {
  if (x <= 0 && isInt(x)) throw err('Gamma/factorial is undefined for zero and negative integers');
  if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gammaFn(1 - x));
  if (isInt(x) && x <= 171) { let r = 1; for (let i = 2; i < Math.round(x); i++) r *= i; return r; }
  x -= 1;
  let a = LANCZOS[0];
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += LANCZOS[i] / (x + i);
  return Math.sqrt(2 * Math.PI) * Math.pow(t, x + 0.5) * Math.exp(-t) * a;
}
function factorialFn(x: number): number {
  if (x < 0 && isInt(x)) throw err('Factorial is undefined for negative integers');
  if (isInt(x)) {
    const n = Math.round(x);
    if (n > 170) throw err('Number too large (overflow)');
    let r = 1; for (let i = 2; i <= n; i++) r *= i; return r;
  }
  return clean(gammaFn(x + 1));
}
function doubleFactorialFn(x: number): number {
  if (!isInt(x) || x < -1) throw err('Double factorial needs an integer ≥ −1');
  let n = Math.round(x); let r = 1;
  if (n > 300) throw err('Number too large (overflow)');
  for (; n > 1; n -= 2) r *= n;
  return r;
}
function intArg(x: number, what: string): number {
  if (!isInt(x)) throw err(`${what} needs integers`);
  return Math.round(x);
}
function gcd2(a: number, b: number): number { a = Math.abs(a); b = Math.abs(b); while (b) { [a, b] = [b, a % b]; } return a; }
function binomial(n: number, k: number): number {
  n = intArg(n, 'Combinations'); k = intArg(k, 'Combinations');
  if (n < 0 || k < 0) throw err('Combinations need non-negative integers');
  if (k > n) return 0;
  k = Math.min(k, n - k);
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}

/* ------------------------------------------------------------------ */
/* Evaluator                                                           */
/* ------------------------------------------------------------------ */

interface Ctx { angle: AngleMode; steps: number }
type Env = Record<string, Val>;
const MAX_STEPS = 4_000_000;

const GREEK: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', iota: 'ι', kappa: 'κ',
  lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', omicron: 'ο', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ',
  chi: 'χ', psi: 'ψ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'π', Sigma: 'Σ',
  Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
};
const prettySym = (s: string) => GREEK[s] ?? s;

const TRIG_NAMES = new Set(['Sin', 'Cos', 'Tan', 'Cot', 'Sec', 'Csc']);
const HYP_NAMES = new Set(['Sinh', 'Cosh', 'Tanh', 'Coth', 'Sech', 'Csch']);
const INVERSE_OF: Record<string, string> = {
  Sin: 'Arcsin', Cos: 'Arccos', Tan: 'Arctan', Cot: 'Arccot', Sec: 'Arcsec', Csc: 'Arccsc',
  Sinh: 'Arsinh', Cosh: 'Arcosh', Tanh: 'Artanh', Coth: 'Arcoth', Sech: 'Arsech', Csch: 'Arcsch',
};
const FN_APPLY = new Set(['Re', 'Im', 'Gamma', 'Arg', 'Lg', 'Sign', 'Floor', 'Ceil', 'Round', 'Abs']);

function angleToRad(a: Sc, ctx: Ctx): number {
  const x = real(a, 'Trigonometric functions');
  if (a.ang) return x;
  return ctx.angle === 'deg' ? (x * Math.PI) / 180 : x;
}
function trig(name: string, a: Sc, ctx: Ctx): number {
  const x = real(a, 'Trigonometric functions');
  const useDeg = !a.ang && ctx.angle === 'deg';
  let s: number, c: number;
  if (useDeg) {
    // exact values on the axes (sin 180° is exactly 0, cos 90° is exactly 0, ...)
    const d = x;
    const m = (v: number, k: number) => Math.abs(v % k) < 1e-12 || Math.abs((v % k) - k) < 1e-12 || Math.abs((v % k) + k) < 1e-12;
    const r = (d * Math.PI) / 180;
    s = m(d, 180) ? 0 : m(d - 90, 360) ? 1 : m(d + 90, 360) ? -1 : Math.sin(r);
    c = m(d - 90, 180) ? 0 : m(d, 360) ? 1 : m(d - 180, 360) ? -1 : Math.cos(r);
  } else {
    const r = x;
    s = Math.sin(r); c = Math.cos(r);
    if (Math.abs(s) < 1e-15 && Math.abs(r) > 1e-3) s = 0;
    if (Math.abs(c) < 1e-15 && Math.abs(r) > 1e-3) c = 0;
  }
  switch (name) {
    case 'Sin': return clean(s);
    case 'Cos': return clean(c);
    case 'Tan': if (c === 0) throw err('tan is undefined here'); return clean(s / c);
    case 'Cot': if (s === 0) throw err('cot is undefined here'); return clean(c / s);
    case 'Sec': if (c === 0) throw err('sec is undefined here'); return clean(1 / c);
    default: if (s === 0) throw err('csc is undefined here'); return clean(1 / s);
  }
}
function fromRad(r: number, ctx: Ctx): Sc {
  return S(clean(ctx.angle === 'deg' ? (r * 180) / Math.PI : r));
}
function inverseTrig(name: string, x: number, ctx: Ctx): Sc {
  const tolerance = 1e-12;
  switch (name) {
    case 'Arcsin': if (Math.abs(x) > 1 + tolerance) throw err('arcsin needs a value between −1 and 1'); return fromRad(Math.asin(Math.max(-1, Math.min(1, x))), ctx);
    case 'Arccos': if (Math.abs(x) > 1 + tolerance) throw err('arccos needs a value between −1 and 1'); return fromRad(Math.acos(Math.max(-1, Math.min(1, x))), ctx);
    case 'Arctan': return fromRad(Math.atan(x), ctx);
    case 'Arccot': return fromRad(x === 0 ? Math.PI / 2 : Math.atan(1 / x), ctx);
    case 'Arcsec': if (Math.abs(x) < 1 - tolerance) throw err('arcsec needs |x| ≥ 1'); return fromRad(Math.acos(1 / x), ctx);
    default: if (Math.abs(x) < 1 - tolerance) throw err('arccsc needs |x| ≥ 1'); return fromRad(Math.asin(1 / x), ctx);
  }
}
function hyperbolic(name: string, x: number): number {
  switch (name) {
    case 'Sinh': return clean(Math.sinh(x));
    case 'Cosh': return clean(Math.cosh(x));
    case 'Tanh': return clean(Math.tanh(x));
    case 'Coth': if (x === 0) throw err('coth(0) is undefined'); return clean(1 / Math.tanh(x));
    case 'Sech': return clean(1 / Math.cosh(x));
    default: if (x === 0) throw err('csch(0) is undefined'); return clean(1 / Math.sinh(x));
  }
}
function inverseHyperbolic(name: string, x: number): number {
  switch (name) {
    case 'Arsinh': return clean(Math.asinh(x));
    case 'Arcosh': if (x < 1) throw err('arcosh needs x ≥ 1'); return clean(Math.acosh(x));
    case 'Artanh': if (Math.abs(x) >= 1) throw err('artanh needs |x| < 1'); return clean(Math.atanh(x));
    case 'Arcoth': if (Math.abs(x) <= 1) throw err('arcoth needs |x| > 1'); return clean(Math.atanh(1 / x));
    case 'Arsech': if (x <= 0 || x > 1) throw err('arsech needs 0 < x ≤ 1'); return clean(Math.acosh(1 / x));
    default: if (x === 0) throw err('arcsch(0) is undefined'); return clean(Math.asinh(1 / x));
  }
}

function matrixOf(v: Val, what: string): Cx[][] {
  if (v.k !== 'm') throw err(`${what} needs a matrix`);
  return v.rows;
}
function matMul(a: Cx[][], b: Cx[][]): Cx[][] {
  if (a[0].length !== b.length) throw err('Matrix sizes do not match for multiplication');
  return a.map((row) => b[0].map((_, j) => row.reduce<Cx>((acc, _x, k) => cAdd(acc, cMul(row[k], b[k][j])), { re: 0, im: 0 })));
}
function matDet(m: Cx[][]): number {
  const n = m.length;
  if (m.some((r) => r.length !== n)) throw err('Determinant needs a square matrix');
  if (m.some((r) => r.some((c) => c.im !== 0))) throw err('Determinant of complex matrices is not supported');
  const a = m.map((r) => r.map((c) => c.re));
  let det = 1;
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r;
    if (Math.abs(a[p][i]) < 1e-300) return 0;
    if (p !== i) { [a[p], a[i]] = [a[i], a[p]]; det = -det; }
    det *= a[i][i];
    for (let r = i + 1; r < n; r++) {
      const f = a[r][i] / a[i][i];
      for (let c = i; c < n; c++) a[r][c] -= f * a[i][c];
    }
  }
  return clean(det);
}
function matInv(m: Cx[][]): Cx[][] {
  const n = m.length;
  if (m.some((r) => r.length !== n)) throw err('Inverse needs a square matrix');
  if (m.some((r) => r.some((c) => c.im !== 0))) throw err('Inverse of complex matrices is not supported');
  const a = m.map((r, i) => [...r.map((c) => c.re), ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r;
    if (Math.abs(a[p][i]) < 1e-12) throw err('Matrix is singular (determinant is 0), so it has no inverse');
    [a[p], a[i]] = [a[i], a[p]];
    const d = a[i][i];
    for (let c = 0; c < 2 * n; c++) a[i][c] /= d;
    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const f = a[r][i];
      for (let c = 0; c < 2 * n; c++) a[r][c] -= f * a[i][c];
    }
  }
  return a.map((r) => r.slice(n).map((x) => ({ re: clean(x), im: 0 })));
}

function bump(ctx: Ctx) {
  if (++ctx.steps > MAX_STEPS) throw err('This calculation is too large');
}

function evalBound(n: MJ, env: Env, ctx: Ctx): number {
  if (n === 'PositiveInfinity') return Infinity;
  if (n === 'NegativeInfinity') return -Infinity;
  if (Array.isArray(n) && n[0] === 'Negate' && n[1] === 'PositiveInfinity') return -Infinity;
  return real(ev(n, env, ctx), 'A limit of integration');
}

function evalReal(body: MJ, env: Env, ctx: Ctx, name: string, x: number): number {
  const v = ev(body, { ...env, [name]: S(x) }, ctx);
  const r = real(v, 'The function');
  if (!Number.isFinite(r)) throw err('The function is undefined or infinite at a sample point');
  return r;
}

/* ---- numerical integration: adaptive Gauss-Kronrod (G7, K15) ---- */
const XGK = [0.991455371120812639, 0.949107912342758525, 0.864864423359769073, 0.741531185599394440, 0.586087235467691130, 0.405845151377397167, 0.207784955007898468, 0];
const WGK = [0.022935322010529225, 0.063092092629978553, 0.104790010322250184, 0.140653259715525919, 0.169004726639267903, 0.190350578064785410, 0.204432940075298892, 0.209482141084727828];
const WG = [0.129484966168869693, 0.279705391489276668, 0.381830050505118945, 0.417959183673469388];

function gk15(f: (x: number) => number, a: number, b: number): { v: number; e: number } {
  const c = (a + b) / 2, h = (b - a) / 2;
  const fc = f(c);
  let rk = fc * WGK[7];
  let rg = fc * WG[3];
  for (let j = 0; j < 7; j++) {
    const dx = h * XGK[j];
    const s = f(c - dx) + f(c + dx);
    rk += WGK[j] * s;
    if (j % 2 === 1) rg += WG[(j - 1) / 2] * s;
  }
  return { v: rk * h, e: Math.abs((rk - rg) * h) };
}
function integrateFinite(f: (x: number) => number, a: number, b: number): number {
  if (a === b) return 0;
  let total = 0;
  const stack: Array<[number, number, number]> = [[a, b, 0]];
  const tol = 1e-11;
  let iterations = 0;
  while (stack.length) {
    const [lo, hi, depth] = stack.pop()!;
    const { v, e } = gk15(f, lo, hi);
    if (e <= Math.max(tol * Math.abs(v), 1e-14) || depth >= 40 || ++iterations > 6000) { total += v; continue; }
    const mid = (lo + hi) / 2;
    stack.push([lo, mid, depth + 1], [mid, hi, depth + 1]);
  }
  return total;
}
function integrate(f: (x: number) => number, a: number, b: number): number {
  if (a === b) return 0;
  if (a > b) return -integrate(f, b, a);
  if (Number.isFinite(a) && Number.isFinite(b)) return integrateFinite(f, a, b);
  if (Number.isFinite(a)) { // [a, inf): x = a + t/(1-t)
    return integrateFinite((t) => { const x = a + t / (1 - t); return f(x) / ((1 - t) * (1 - t)); }, 0, 1);
  }
  if (Number.isFinite(b)) { // (-inf, b]: x = b - t/(1-t)
    return integrateFinite((t) => { const x = b - t / (1 - t); return f(x) / ((1 - t) * (1 - t)); }, 0, 1);
  }
  return integrateFinite((t) => { const x = t / (1 - t * t); return (f(x) * (1 + t * t)) / ((1 - t * t) * (1 - t * t)); }, -1, 1);
}

/* ---- limits ---- */
function limitAt(f: (x: number) => number, target: number): number {
  const estimate = (dir: 1 | -1): { v: number; e: number } | null => {
    const vals: number[] = [];
    for (let k = 2; k <= 9; k++) {
      try {
        const h = Math.pow(10, -k);
        const x = Number.isFinite(target) ? target + dir * h : dir * Math.pow(10, k + 1);
        vals.push(f(x));
      } catch { /* sample outside the domain: skip it */ }
    }
    if (vals.length < 3) return null;
    let best = { v: vals[vals.length - 1], e: Infinity };
    for (let i = 1; i < vals.length; i++) {
      const e = Math.abs(vals[i] - vals[i - 1]);
      if (e < best.e) best = { v: vals[i], e };
    }
    return best;
  };
  const sides: Array<{ v: number; e: number }> = [];
  if (Number.isFinite(target)) {
    const r = estimate(1), l = estimate(-1);
    if (r) sides.push(r);
    if (l) sides.push(l);
  } else {
    const r = estimate(target > 0 ? 1 : -1);
    if (r) sides.push(r);
  }
  if (!sides.length) throw err('The function is not defined near this point');
  for (const s of sides) {
    if (!(s.e <= 1e-6 * Math.max(1, Math.abs(s.v)))) throw err('The limit does not exist or does not converge to a finite number');
  }
  if (sides.length === 2 && Math.abs(sides[0].v - sides[1].v) > 1e-5 * Math.max(1, Math.abs(sides[0].v))) {
    throw err('The limit does not exist (left and right sides differ)');
  }
  const v = sides.reduce((a, s) => a + s.v, 0) / sides.length;
  if (Math.abs(v) < 1e-9) return 0;
  return parseFloat(v.toPrecision(9));
}

function compare(op: string, a: number, b: number): boolean {
  const eq = Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(a), Math.abs(b));
  switch (op) {
    case 'Equal': return eq;
    case 'NotEqual': return !eq;
    case 'Less': return a < b && !eq;
    case 'Greater': return a > b && !eq;
    case 'LessEqual': return a < b || eq;
    default: return a > b || eq;
  }
}

function arith(op: 'Add' | 'Subtract', a: Val, b: Val): Val {
  if (a.k === 'm' || b.k === 'm') {
    const A = matrixOf(a, 'Matrix arithmetic'), B = matrixOf(b, 'Matrix arithmetic');
    if (A.length !== B.length || A[0].length !== B[0].length) throw err('Matrix sizes do not match');
    return { k: 'm', rows: A.map((r, i) => r.map((c, j) => (op === 'Add' ? cAdd(c, B[i][j]) : cSub(c, B[i][j])))) };
  }
  const x = scalar(a), y = scalar(b);
  const r = op === 'Add' ? cAdd(x, y) : cSub(x, y);
  return { k: 's', ...r, ang: !!(x.ang || y.ang) };
}
function times(a: Val, b: Val): Val {
  if (a.k === 'm' && b.k === 'm') return { k: 'm', rows: matMul(a.rows, b.rows) };
  if (a.k === 'm' || b.k === 'm') {
    const m = (a.k === 'm' ? a : b) as Mat;
    const s = scalar(a.k === 'm' ? b : a, 'Matrix scaling');
    return { k: 'm', rows: m.rows.map((r) => r.map((c) => cMul(c, s))) };
  }
  const x = scalar(a), y = scalar(b);
  return { k: 's', ...cMul(x, y), ang: !!x.ang !== !!y.ang };
}

// eslint-disable-next-line complexity
function ev(node: MJ, env: Env, ctx: Ctx): Val {
  bump(ctx);
  if (typeof node === 'number') {
    if (!Number.isFinite(node)) throw err('Number too large');
    return S(node);
  }
  if (typeof node === 'string') {
    if (node in env) return env[node];
    switch (node) {
      case 'Pi': case 'pi': return S(Math.PI);
      case 'ExponentialE': case 'e': return S(Math.E);
      case 'ImaginaryUnit': case 'i': return S(0, 1);
      case 'tau': return S(2 * Math.PI);
      case 'phi': case 'GoldenRatio': return S((1 + Math.sqrt(5)) / 2);
      case 'PositiveInfinity': case 'NegativeInfinity': throw err('∞ cannot be used as a number here');
      case 'True': return { k: 'b', v: true };
      case 'False': return { k: 'b', v: false };
      default: throw err(`"${prettySym(node)}" has no value (letters are not variables here)`);
    }
  }
  if (!Array.isArray(node) || node.length === 0) throw new MathError('incomplete expression', 'incomplete');
  const head = node[0] as string;
  const a = node.slice(1);
  const arg = (i: number): Val => {
    if (a[i] === undefined) throw new MathError('incomplete expression', 'incomplete');
    return ev(a[i], env, ctx);
  };
  const num = (i: number, what = 'This function') => real(arg(i), what);

  switch (head) {
    case 'Delimiter': {
      const inner = a[0];
      if (Array.isArray(inner) && (inner[0] === 'Sequence' || inner[0] === 'Tuple') && inner.length !== 2) throw err('Unexpected comma or empty brackets');
      return ev(inner, env, ctx);
    }
    case 'Sequence': if (a.length === 1) return ev(a[0], env, ctx); throw err('Unexpected comma');
    case 'Add': return a.map((x) => ev(x, env, ctx)).reduce((p, c) => arith('Add', p, c));
    case 'Subtract': return arith('Subtract', arg(0), arg(1));
    case 'Negate': { const v = arg(0); if (v.k === 'm') return { k: 'm', rows: v.rows.map((r) => r.map((c) => ({ re: -c.re, im: -c.im }))) }; const s = scalar(v); return { k: 's', re: -s.re, im: -s.im, ang: s.ang }; }
    case 'Multiply': return a.map((x) => ev(x, env, ctx)).reduce((p, c) => times(p, c));
    case 'InvisibleOperator': {
      // implicit multiplication, plus function application like Re(z) or Gamma(5)
      const ops = [...a];
      const vals: Val[] = [];
      for (let i = 0; i < ops.length; i++) {
        const o = ops[i];
        if (typeof o === 'string' && FN_APPLY.has(o) && Array.isArray(ops[i + 1]) && (ops[i + 1] as MJ[])[0] === 'Delimiter') {
          vals.push(ev([o, ((ops[i + 1] as MJ[])[1])], env, ctx));
          i++;
        } else vals.push(ev(o, env, ctx));
      }
      return vals.reduce((p, c) => times(p, c));
    }
    case 'Divide': {
      const x = arg(0), y = arg(1);
      if (x.k !== 's' || y.k !== 's') throw err('Division of matrices is not defined (multiply by the inverse instead)');
      return { k: 's', ...cDiv(x, y), ang: !!(x.ang && !y.ang) };
    }
    case 'Rational': { return { k: 's', ...cDiv(scalar(arg(0)), scalar(arg(1))) }; }
    case 'Power': {
      // sin^-1(x) means arcsin(x)
      const base = a[0], exp = a[1];
      if (Array.isArray(base) && typeof base[0] === 'string' && INVERSE_OF[base[0]] && (exp === -1 || (Array.isArray(exp) && exp[0] === 'Negate' && exp[1] === 1))) {
        return ev([INVERSE_OF[base[0]], base[1]], env, ctx);
      }
      const x = arg(0), y = arg(1);
      if (x.k === 'm') {
        const n = real(y, 'A matrix power');
        if (!isInt(n)) throw err('Matrix powers must be integers');
        let m = x.rows;
        if (m.length !== m[0].length) throw err('Only square matrices can be raised to a power');
        const k = Math.round(n);
        if (k < 0) { m = matInv(m); }
        let result: Cx[][] = m.map((r, i) => r.map((_, j) => ({ re: i === j ? 1 : 0, im: 0 })));
        for (let i = 0; i < Math.abs(k); i++) result = matMul(result, m);
        return { k: 'm', rows: result };
      }
      return S(...(Object.values(cleanCx(cPow(scalar(x), scalar(y)))) as [number, number]));
    }
    case 'Square': { const x = scalar(arg(0)); return { k: 's', ...cleanCx(cMul(x, x)) }; }
    case 'Sqrt': { const x = scalar(arg(0)); return { k: 's', ...cleanCx(cSqrt(x)) }; }
    case 'Root': {
      const x = scalar(arg(0)); const n = real(arg(1), 'The root index');
      if (n === 0) throw err('The root index cannot be 0');
      if (x.im === 0 && x.re < 0 && isInt(n) && Math.round(n) % 2 !== 0) return S(clean(-Math.pow(-x.re, 1 / n)));
      return { k: 's', ...cleanCx(cPow(x, cDiv({ re: 1, im: 0 }, { re: n, im: 0 }))) };
    }
    case 'Exp': return { k: 's', ...cleanCx(cExp(scalar(arg(0)))) };
    case 'Ln': { const x = scalar(arg(0)); return { k: 's', ...cleanCx(cLn(x)) }; }
    case 'Log': case 'Lg': case 'Lb': {
      const x = scalar(arg(0));
      let base: Cx = { re: head === 'Lb' ? 2 : 10, im: 0 };
      if (head === 'Log' && a.length > 1) base = scalar(arg(1), 'The logarithm base');
      if (base.re <= 0 && base.im === 0) throw err('The logarithm base must be positive');
      const lb = cLn(base);
      if (lb.re === 0 && lb.im === 0) throw err('The logarithm base cannot be 1');
      return { k: 's', ...cleanCx(cDiv(cLn(x), lb)) };
    }
    case 'Abs': {
      const v = arg(0);
      if (v.k === 'm') return S(matDet(v.rows));
      return S(clean(cAbs(scalar(v))));
    }
    case 'Determinant': { const v = arg(0); return v.k === 'm' ? S(matDet(v.rows)) : v; }
    case 'Transpose': { const m = matrixOf(arg(0), 'Transpose'); return { k: 'm', rows: m[0].map((_, j) => m.map((r) => r[j])) }; }
    case 'Inverse': return { k: 'm', rows: matInv(matrixOf(arg(0), 'Inverse')) };
    case 'Matrix': {
      const list = a[0];
      if (!Array.isArray(list) || list[0] !== 'List') throw err('Invalid matrix');
      const rows = (list.slice(1) as MJ[]).map((r) => {
        if (!Array.isArray(r) || r[0] !== 'List') throw err('Invalid matrix');
        return (r.slice(1) as MJ[]).map((c) => cleanCx(scalar(ev(c, env, ctx), 'A matrix entry')));
      });
      if (!rows.length || rows.some((r) => r.length !== rows[0].length || r.length === 0)) throw new MathError('incomplete matrix', 'incomplete');
      return { k: 'm', rows };
    }
    case 'Conjugate': { const x = scalar(arg(0)); return { k: 's', re: x.re, im: -x.im }; }
    case 'Re': return S(scalar(arg(0)).re);
    case 'Im': return S(scalar(arg(0)).im);
    case 'Arg': { const x = scalar(arg(0)); const r = Math.atan2(x.im, x.re); return fromRad(r, ctx); }
    case 'Floor': return S(Math.floor(num(0, 'Floor') + 1e-12));
    case 'Ceil': return S(Math.ceil(num(0, 'Ceiling') - 1e-12));
    case 'Round': return S(Math.round(num(0, 'Round')));
    case 'Sign': { const x = num(0, 'Sign'); return S(Math.sign(x)); }
    case 'Max': case 'Min': {
      const xs = a.map((_, i) => num(i, head));
      if (!xs.length) throw new MathError('incomplete expression', 'incomplete');
      return S(head === 'Max' ? Math.max(...xs) : Math.min(...xs));
    }
    case 'Mod': {
      const x = num(0, 'Modulo'), y = num(1, 'Modulo');
      if (y === 0) throw err('Cannot divide by zero');
      return S(clean(x - y * Math.floor(x / y)));
    }
    case 'GCD': return S(a.map((_, i) => intArg(num(i, 'GCD'), 'GCD')).reduce(gcd2));
    case 'LCM': return S(a.map((_, i) => intArg(num(i, 'LCM'), 'LCM')).reduce((p, c) => (p === 0 || c === 0 ? 0 : Math.abs(p * c) / gcd2(p, c))));
    case 'Binomial': return S(binomial(num(0, 'Combinations'), num(1, 'Combinations')));
    case 'Gamma': return S(clean(gammaFn(num(0, 'Gamma'))));
    case 'Factorial': return S(factorialFn(num(0, 'Factorial')));
    case 'Factorial2': return S(doubleFactorialFn(num(0, 'Double factorial')));
    case 'Percent': return S(num(0, 'Percent') / 100);
    case 'Degrees': { const x = scalar(arg(0)); return { k: 's', re: (x.re * Math.PI) / 180, im: 0, ang: true }; }
    case 'Radians': { const x = scalar(arg(0)); return { k: 's', re: x.re, im: 0, ang: true }; }
    case 'Equal': case 'NotEqual': case 'Less': case 'Greater': case 'LessEqual': case 'GreaterEqual': {
      const xs = a.map((_, i) => num(i, 'Comparison'));
      if (xs.length < 2) throw new MathError('incomplete expression', 'incomplete');
      let ok = true;
      for (let i = 0; i + 1 < xs.length; i++) ok = ok && compare(head, xs[i], xs[i + 1]);
      return { k: 'b', v: ok };
    }
    case 'Sum': case 'Product': {
      const spec = a[1];
      if (!Array.isArray(spec) || spec[0] !== 'Tuple' || typeof spec[1] !== 'string' || spec.length < 4) throw new MathError('The sum/product needs a variable, a start and an end value', 'incomplete');
      const name = spec[1];
      const lo = intArg(real(ev(spec[2], env, ctx), 'The start value'), 'The start value');
      const hiRaw = evalBound(spec[3], env, ctx);
      if (!Number.isFinite(hiRaw)) throw err('Infinite sums and products are not supported');
      const hi = intArg(hiRaw, 'The end value');
      if (hi - lo > 1_000_000) throw err('The range is too large (limit: 1,000,000 terms)');
      let acc: Cx = head === 'Sum' ? { re: 0, im: 0 } : { re: 1, im: 0 };
      for (let i = lo; i <= hi; i++) {
        const t = scalar(ev(a[0], { ...env, [name]: S(i) }, ctx), 'The term');
        acc = head === 'Sum' ? cAdd(acc, t) : cMul(acc, t);
      }
      return { k: 's', ...cleanCx(acc) };
    }
    case 'Integrate': {
      const spec = a[1];
      if (!Array.isArray(spec) || spec[0] !== 'Tuple' || typeof spec[1] !== 'string' || spec.length < 4) {
        throw err('Indefinite integrals are not supported. Enter the lower and upper limits.');
      }
      const name = spec[1];
      const lo = evalBound(spec[2], env, ctx), hi = evalBound(spec[3], env, ctx);
      const f = (x: number) => evalReal(a[0], env, ctx, name, x);
      const val = integrate(f, lo, hi);
      if (!Number.isFinite(val)) throw err('The integral diverges or is undefined');
      return S(parseFloat(val.toPrecision(11)));
    }
    case 'Limit': {
      const fn = a[0];
      if (!Array.isArray(fn) || fn[0] !== 'Function' || typeof fn[2] !== 'string') throw new MathError('The limit needs a variable and a target', 'incomplete');
      const name = fn[2] as string;
      const target = evalBound(a[1], env, ctx);
      return S(limitAt((x) => evalReal(fn[1], env, ctx, name, x), target));
    }
    case 'D': case 'Derivative':
      throw err('Symbolic derivatives are not supported here. Use Advanced Math Tools → Numerical differentiation.');
    default:
      break;
  }

  if (TRIG_NAMES.has(head)) return S(trig(head, scalar(arg(0)), ctx));
  if (HYP_NAMES.has(head)) return S(hyperbolic(head, num(0, head.toLowerCase())));
  if (head.startsWith('Arc') || head.startsWith('Ar')) {
    const canon = head.replace('Arcsinh', 'Arsinh').replace('Arccosh', 'Arcosh').replace('Arctanh', 'Artanh').replace('Arccoth', 'Arcoth').replace('Arcsech', 'Arsech').replace('Arccsch', 'Arcsch');
    if (['Arcsin', 'Arccos', 'Arctan', 'Arccot', 'Arcsec', 'Arccsc'].includes(canon)) return inverseTrig(canon, num(0, canon), ctx);
    if (['Arsinh', 'Arcosh', 'Artanh', 'Arcoth', 'Arsech', 'Arcsch'].includes(canon)) return S(inverseHyperbolic(canon, num(0, canon)));
  }
  throw err(`"${head}" is not supported`);
}

/* ------------------------------------------------------------------ */
/* Public evaluation API                                               */
/* ------------------------------------------------------------------ */

export type EvalResult =
  | { ok: true; kind: 'number' | 'complex' | 'matrix' | 'boolean'; text: string; latex: string; value?: number }
  | { ok: false; code: 'empty' | 'incomplete' | 'error'; message: string };

function fmtReal(x: number, precision: number): string {
  return formatNumber(x, precision);
}
export function numberToLatex(x: number, precision = 10): string {
  if (!Number.isFinite(x)) return '';
  if (Math.abs(x) > 0 && (Math.abs(x) < 1e-9 || Math.abs(x) >= 1e15)) {
    const [m, e] = x.toExponential(6).split('e');
    return `${parseFloat(m)}\\times10^{${parseInt(e, 10)}}`;
  }
  return String(parseFloat(x.toPrecision(precision))).replace('-', '-');
}
function fmtComplex(z: Cx, precision: number): { text: string; latex: string } {
  const re = parseFloat(z.re.toPrecision(precision));
  const im = parseFloat(z.im.toPrecision(precision));
  const imAbs = Math.abs(im);
  const imText = imAbs === 1 ? 'i' : `${fmtReal(imAbs, precision)}i`;
  const imLatex = imAbs === 1 ? '\\mathrm{i}' : `${numberToLatex(imAbs, precision)}\\mathrm{i}`;
  if (re === 0) return { text: `${im < 0 ? '-' : ''}${imText}`, latex: `${im < 0 ? '-' : ''}${imLatex}` };
  return {
    text: `${fmtReal(re, precision)} ${im < 0 ? '−' : '+'} ${imText}`,
    latex: `${numberToLatex(re, precision)}${im < 0 ? '-' : '+'}${imLatex}`,
  };
}

function describe(v: Val, ctx: Ctx, precision: number): EvalResult {
  if (v.k === 'b') return { ok: true, kind: 'boolean', text: v.v ? 'True' : 'False', latex: '' };
  if (v.k === 'm') {
    const rows = v.rows.map((r) => r.map((c) => (c.im === 0 ? fmtReal(c.re, precision) : fmtComplex(c, precision).text)));
    return { ok: true, kind: 'matrix', text: `[${rows.map((r) => r.join(', ')).join('; ')}]`, latex: '' };
  }
  let { re, im } = cleanCx(v);
  const imag = Math.abs(im) > TOL * Math.max(1, Math.abs(re));
  if (v.ang && ctx.angle === 'deg') { re = clean((re * 180) / Math.PI); im = 0; }
  if (!Number.isFinite(re) || !Number.isFinite(im)) return { ok: false, code: 'error', message: 'Number too large (overflow)' };
  if (imag) {
    const f = fmtComplex({ re, im }, precision);
    return { ok: true, kind: 'complex', text: f.text, latex: f.latex };
  }
  const text = fmtReal(re, precision) + (v.ang && ctx.angle === 'deg' ? '°' : '');
  return { ok: true, kind: 'number', text, value: re, latex: numberToLatex(re, precision) + (v.ang && ctx.angle === 'deg' ? '^{\\circ}' : '') };
}

export function evaluateTree(tree: MJ, opts: { angleMode?: AngleMode; precision?: number } = {}): EvalResult {
  const ctx: Ctx = { angle: opts.angleMode ?? 'deg', steps: 0 };
  try {
    return describe(ev(tree, {}, ctx), ctx, opts.precision ?? 10);
  } catch (e) {
    if (e instanceof MathError) return { ok: false, code: e.code, message: e.message };
    if (e instanceof RangeError) return { ok: false, code: 'error', message: 'This expression is too deeply nested' };
    return { ok: false, code: 'error', message: 'Could not calculate this expression' };
  }
}

export function evaluateLatex(latex: string, opts: { angleMode?: AngleMode; precision?: number } = {}): EvalResult {
  let tree: MJ;
  try {
    tree = parseToTree(latex);
  } catch (e) {
    if (e instanceof MathError) {
      return { ok: false, code: e.message === 'empty' ? 'empty' : e.code, message: e.message === 'empty' ? '' : e.message };
    }
    return { ok: false, code: 'error', message: 'could not read this expression' };
  }
  return evaluateTree(tree, opts);
}

/* ------------------------------------------------------------------ */
/* Pretty text of a tree (used for the History record)                 */
/* ------------------------------------------------------------------ */

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };
const FN_TEXT: Record<string, string> = {
  Sin: 'sin', Cos: 'cos', Tan: 'tan', Cot: 'cot', Sec: 'sec', Csc: 'csc',
  Arcsin: 'sin⁻¹', Arccos: 'cos⁻¹', Arctan: 'tan⁻¹', Arccot: 'cot⁻¹', Arcsec: 'sec⁻¹', Arccsc: 'csc⁻¹',
  Sinh: 'sinh', Cosh: 'cosh', Tanh: 'tanh', Coth: 'coth', Sech: 'sech', Csch: 'csch',
  Arsinh: 'sinh⁻¹', Arcosh: 'cosh⁻¹', Artanh: 'tanh⁻¹', Arcoth: 'coth⁻¹', Arsech: 'sech⁻¹', Arcsch: 'csch⁻¹',
  Ln: 'ln', Log: 'log', Lg: 'log', Lb: 'log₂', Exp: 'exp', Abs: 'abs', Floor: 'floor', Ceil: 'ceil', Round: 'round', Sign: 'sign',
  Re: 'Re', Im: 'Im', Arg: 'arg', GCD: 'gcd', LCM: 'lcm', Max: 'max', Min: 'min', Gamma: 'Γ', Determinant: 'det', Mod: 'mod',
};

export function toText(node: MJ): string {
  const t = (n: MJ): string => toText(n);
  const wrap = (n: MJ): string => {
    const s = t(n);
    return Array.isArray(n) && ['Add', 'Subtract', 'Multiply', 'Divide', 'Negate', 'InvisibleOperator', 'Power', 'Equal'].includes(n[0] as string) ? `(${s})` : s;
  };
  if (typeof node === 'number') return String(node);
  if (typeof node === 'string') {
    if (node === 'Pi') return 'π';
    if (node === 'ExponentialE') return 'e';
    if (node === 'ImaginaryUnit') return 'i';
    if (node === 'PositiveInfinity') return '∞';
    if (node === 'NegativeInfinity') return '−∞';
    return prettySym(node);
  }
  const [h, ...a] = node as [string, ...MJ[]];
  switch (h) {
    case 'Delimiter': return `(${t(a[0])})`;
    case 'Add': return a.map(t).join(' + ').replace(/ \+ −/g, ' − ');
    case 'Subtract': return `${t(a[0])} − ${wrap(a[1])}`;
    case 'Negate': return `−${wrap(a[0])}`;
    case 'Multiply': return a.map(wrap).join(' × ');
    case 'InvisibleOperator': return a.map((x) => (Array.isArray(x) && x[0] === 'Add' ? `(${t(x)})` : t(x))).join('');
    case 'Divide': return `${wrap(a[0])} ÷ ${wrap(a[1])}`;
    case 'Power': {
      const e = a[1];
      const sup = typeof e === 'number' && Number.isInteger(e) && e >= 0 && e < 10 ? SUP[String(e)] : null;
      if (sup) return `${wrap(a[0])}${sup}`;
      if (Array.isArray(e) && e[0] === 'Negate' && typeof e[1] === 'number' && e[1] < 10 && Number.isInteger(e[1])) return `${wrap(a[0])}⁻${SUP[String(e[1])]}`;
      return `${wrap(a[0])}^(${t(e)})`;
    }
    case 'Square': return `${wrap(a[0])}²`;
    case 'Sqrt': return `√(${t(a[0])})`;
    case 'Root': return typeof a[1] === 'number' && SUP[String(a[1])] ? `${SUP[String(a[1])]}√(${t(a[0])})` : `root(${t(a[0])}, ${t(a[1])})`;
    case 'Abs': return `|${t(a[0])}|`;
    case 'Factorial': return `${wrap(a[0])}!`;
    case 'Factorial2': return `${wrap(a[0])}!!`;
    case 'Degrees': return `${t(a[0])}°`;
    case 'Conjugate': return `conj(${t(a[0])})`;
    case 'Binomial': return `C(${t(a[0])}, ${t(a[1])})`;
    case 'Equal': return a.map(t).join(' = ');
    case 'NotEqual': return a.map(t).join(' ≠ ');
    case 'Less': return a.map(t).join(' < ');
    case 'Greater': return a.map(t).join(' > ');
    case 'LessEqual': return a.map(t).join(' ≤ ');
    case 'GreaterEqual': return a.map(t).join(' ≥ ');
    case 'Log': return a.length > 1 ? `log₍${t(a[1])}₎(${t(a[0])})` : `log(${t(a[0])})`;
    case 'Sum': case 'Product': {
      const s = a[1] as MJ[];
      return `${h === 'Sum' ? 'Σ' : '∏'}(${t(s[1])}=${t(s[2])}..${t(s[3])}) ${wrap(a[0])}`;
    }
    case 'Integrate': {
      const s = a[1] as MJ[];
      return `∫(${t(s[2])}→${t(s[3])}) ${t(a[0])} d${t(s[1])}`;
    }
    case 'Limit': {
      const f = a[0] as MJ[];
      return `lim(${t(f[2])}→${t(a[1])}) ${t(f[1])}`;
    }
    case 'Matrix': {
      const rows = ((a[0] as MJ[]).slice(1) as MJ[][]).map((r) => (r.slice(1) as MJ[]).map(t).join(', '));
      return `[${rows.join('; ')}]`;
    }
    default:
      return `${FN_TEXT[h] ?? h.toLowerCase()}(${a.map(t).join(', ')})`;
  }
}

export function latexToText(latex: string): string {
  try { return toText(parseToTree(latex)); } catch { return latex; }
}

/* ------------------------------------------------------------------ */
/* Linear (text) <-> 2D conversion, so switching modes keeps the work  */
/* ------------------------------------------------------------------ */

const LIN_FN: Record<string, string> = {
  Sin: 'sin', Cos: 'cos', Tan: 'tan', Cot: 'cot', Sec: 'sec', Csc: 'csc',
  Arcsin: 'asin', Arccos: 'acos', Arctan: 'atan', Arccot: 'acot', Arcsec: 'asec', Arccsc: 'acsc',
  Sinh: 'sinh', Cosh: 'cosh', Tanh: 'tanh', Coth: 'coth', Sech: 'sech', Csch: 'csch',
  Arsinh: 'asinh', Arcosh: 'acosh', Artanh: 'atanh', Arcoth: 'acoth', Arsech: 'asech', Arcsch: 'acsch',
  Ln: 'ln', Log: 'log', Lg: 'log', Exp: 'exp', Abs: 'abs', Floor: 'floor', Ceil: 'ceil', Round: 'round', Sign: 'sign', Sqrt: 'sqrt',
};
/** 2D tree -> text for the linear keypad. Returns null when the notation has no linear equivalent. */
export function toLinear(node: MJ): string | null {
  const lin = (n: MJ): string | null => toLinear(n);
  const all = (xs: MJ[]): string[] | null => { const o: string[] = []; for (const x of xs) { const s = lin(x); if (s === null) return null; o.push(s); } return o; };
  if (typeof node === 'number') return String(node);
  if (typeof node === 'string') {
    if (node === 'Pi') return 'pi';
    if (node === 'ExponentialE' || node === 'e') return 'e';
    if (node === 'tau') return 'tau';
    if (node === 'phi') return 'phi';
    return null;
  }
  const [h, ...a] = node as [string, ...MJ[]];
  const s = all(a);
  if (!s) return null;
  switch (h) {
    case 'Delimiter': return `(${s[0]})`;
    case 'Add': return s.join('+').replace(/\+-/g, '-');
    case 'Subtract': return `${s[0]}-(${s[1]})`;
    case 'Negate': return `-(${s[0]})`;
    case 'Multiply': return s.map((x) => `(${x})`).join('*');
    case 'InvisibleOperator': return s.map((x) => `(${x})`).join('*');
    case 'Divide': return `(${s[0]})/(${s[1]})`;
    case 'Power': {
      const e = a[1];
      if (Array.isArray(e) && e[0] === 'Negate' && e[1] === 1 && Array.isArray(a[0]) && INVERSE_OF[a[0][0] as string]) return lin([INVERSE_OF[a[0][0] as string], a[0][1]]);
      return `(${s[0]})^(${s[1]})`;
    }
    case 'Square': return `(${s[0]})^2`;
    case 'Root': return `nthroot(${s[1]},${s[0]})`;
    case 'Factorial': return `(${s[0]})!`;
    case 'Factorial2': return `(${s[0]})!!`;
    case 'Mod': return `(${s[0]}) mod (${s[1]})`;
    case 'Binomial': return `ncr(${s[0]},${s[1]})`;
    case 'GCD': return `gcd(${s.join(',')})`;
    case 'LCM': return `lcm(${s.join(',')})`;
    case 'Lb': return `logb(2,${s[0]})`;
    case 'Log': return a.length > 1 ? `logb(${s[1]},${s[0]})` : `log(${s[0]})`;
    case 'Degrees': return `(${s[0]})*pi/180`;
    default: return LIN_FN[h] ? `${LIN_FN[h]}(${s.join(',')})` : null;
  }
}
export function latexToLinear(latex: string): string | null {
  try { return toLinear(parseToTree(latex)); } catch { return null; }
}

/** Linear keypad text -> LaTeX for the 2D editor. Returns null when it cannot be converted exactly. */
export function linearToLatex(input: string): string | null {
  let s = input.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/π/g, 'pi').replace(/√/g, 'sqrt').replace(/\s+/g, '');
  // unclosed brackets are closed automatically, as the linear keypad does
  let open = 0;
  for (const ch of s) { if (ch === '(') open++; else if (ch === ')') open--; }
  s += ')'.repeat(Math.max(0, open));
  let i = 0;
  const peek = () => s[i];
  const fn1 = (name: string) => (a: string[]) => `\\${name}\\left(${a[0]}\\right)`;
  const FUNC_LATEX: Record<string, (a: string[]) => string | null> = {
    sin: fn1('sin'), cos: fn1('cos'), tan: fn1('tan'), cot: fn1('cot'), sec: fn1('sec'), csc: fn1('csc'),
    asin: fn1('arcsin'), arcsin: fn1('arcsin'), acos: fn1('arccos'), arccos: fn1('arccos'), atan: fn1('arctan'), arctan: fn1('arctan'),
    sinh: fn1('sinh'), cosh: fn1('cosh'), tanh: fn1('tanh'),
    ln: fn1('ln'), log: fn1('log'), exp: (a) => `e^{${a[0]}}`,
    sqrt: (a) => `\\sqrt{${a[0]}}`, cbrt: (a) => `\\sqrt[3]{${a[0]}}`, abs: (a) => `\\left|${a[0]}\\right|`,
    floor: (a) => `\\left\\lfloor ${a[0]}\\right\\rfloor`, ceil: (a) => `\\left\\lceil ${a[0]}\\right\\rceil`,
    recip: (a) => `\\frac{1}{${a[0]}}`,
    nthroot: (a) => (a.length === 2 ? `\\sqrt[${a[0]}]{${a[1]}}` : null),
    logb: (a) => (a.length === 2 ? `\\log_{${a[0]}}\\left(${a[1]}\\right)` : null),
    ncr: (a) => (a.length === 2 ? `\\binom{${a[0]}}{${a[1]}}` : null),
    gcd: (a) => `\\operatorname{gcd}\\left(${a.join(',')}\\right)`,
    lcm: (a) => `\\operatorname{lcm}\\left(${a.join(',')}\\right)`,
  };
  const fail = (): never => { throw new Error('unsupported'); };
  const expr = (): string => {
    let out = term();
    while (peek() === '+' || peek() === '-') { const op = s[i++]; out += op + term(); }
    return out;
  };
  const term = (): string => {
    let out = unary();
    for (;;) {
      if (peek() === '*') { i++; out += '\\times ' + unary(); }
      else if (peek() === '/') { i++; out = `\\frac{${out}}{${unary()}}`; }
      else if (s.startsWith('mod', i)) { i += 3; out += '\\bmod ' + unary(); }
      else break;
    }
    return out;
  };
  const unary = (): string => {
    if (peek() === '-') { i++; return '-' + unary(); }
    if (peek() === '+') { i++; return unary(); }
    return power();
  };
  const power = (): string => {
    const base = postfix();
    if (peek() === '^') { i++; return `${base}^{${unary()}}`; }
    return base;
  };
  const postfix = (): string => {
    let v = primary();
    for (;;) {
      if (s.startsWith('!!', i)) { i += 2; v += '!!'; }
      else if (peek() === '!') { i++; v += '!'; }
      else if (peek() === '%') { i++; v += '\\%'; }
      else break;
    }
    return v;
  };
  const primary = (): string => {
    const c = peek();
    if (c === undefined) return fail();
    if (/[0-9.]/.test(c)) { const m = /^[0-9]*\.?[0-9]*/.exec(s.slice(i))![0]; i += m.length; return m; }
    if (c === '(') { i++; const e = expr(); if (peek() !== ')') return fail(); i++; return `\\left(${e}\\right)`; }
    if (/[a-zA-Z_]/.test(c)) {
      const m = /^[a-zA-Z_]+/.exec(s.slice(i))![0]; i += m.length;
      if (m === 'pi') return '\\pi';
      if (m === 'e') return '\\exponentialE';
      if (m === 'tau') return '\\tau';
      if (m === 'phi') return '\\phi';
      const f = FUNC_LATEX[m];
      if (!f || peek() !== '(') return fail();
      i++;
      const args = [expr()];
      while (peek() === ',') { i++; args.push(expr()); }
      if (peek() !== ')') return fail();
      i++;
      return f(args) ?? fail();
    }
    return fail();
  };
  try {
    if (!s) return '';
    const out = expr();
    return i < s.length ? null : out;
  } catch {
    return null;
  }
}
