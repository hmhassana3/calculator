import type { ReactNode } from 'react';

/** What a key does to the MathLive field. */
export type KeyAction =
  | { t: 'ins'; latex: string }          // insert LaTeX at the caret (placeholders #? are filled in order)
  | { t: 'cmd'; cmd: string }            // run a MathLive command
  | { t: 'pow' }                         // start a superscript (power) at the caret
  | { t: 'sub' }                         // start a subscript at the caret
  | { t: 'seq'; steps: KeyAction[] }
  | { t: 'special'; id: 'eq' | 'ac' | 'bksp' | 'mc' | 'mr' | 'mplus' | 'mminus' | 'ms' };

export interface KeyDef {
  id: string;
  label: ReactNode;
  title: string;
  action: KeyAction;
  /** 'cont' keys continue from a previous result (operators); the rest start a new calculation. */
  cont?: boolean;
  tone?: 'num' | 'op' | 'fn' | 'accent';
  /** extra words for the searchable palette */
  keywords?: string;
}

const ins = (latex: string): KeyAction => ({ t: 'ins', latex });
const k = (id: string, label: ReactNode, title: string, action: KeyAction, extra: Partial<KeyDef> = {}): KeyDef => ({ id, label, title, action, ...extra });
const sym = (id: string, glyph: string, latex: string, title: string, keywords = '', extra: Partial<KeyDef> = {}): KeyDef =>
  k(id, glyph, title, ins(latex), { keywords, ...extra });

const Frac = () => (
  <span className="inline-flex flex-col items-center leading-none text-[11px] font-semibold">
    <span className="border-b border-current px-1 pb-px">a</span>
    <span className="pt-px">b</span>
  </span>
);
const Sup = ({ base, exp }: { base: string; exp: string }) => (
  <span className="font-serif italic">{base}<sup className="not-italic text-[0.65em] -ml-px">{exp}</sup></span>
);
const Sub = ({ base, s }: { base: string; s: string }) => (
  <span className="font-serif italic">{base}<sub className="not-italic text-[0.65em] -ml-px">{s}</sub></span>
);

/* ---------------- tab: 123 ---------------- */
const digit = (n: string): KeyDef => k(`d${n}`, n, n, ins(n), { tone: 'num' });
export const KEYS_NUMBERS: KeyDef[] = [
  digit('7'), digit('8'), digit('9'), k('div', '÷', 'Divide', ins('\\div '), { tone: 'op', cont: true }), k('lp', '(', 'Open bracket', ins('\\left(#?\\right)'), { tone: 'op' }),
  digit('4'), digit('5'), digit('6'), k('mul', '×', 'Multiply', ins('\\times '), { tone: 'op', cont: true }), k('rp', ')', 'Close bracket', { t: 'cmd', cmd: 'moveToNextChar' }, { tone: 'op', cont: true }),
  digit('1'), digit('2'), digit('3'), k('sub-op', '−', 'Subtract', ins('-'), { tone: 'op', cont: true }), k('pow', <Sup base="x" exp="n" />, 'Power (exponent)', { t: 'pow' }, { tone: 'fn', cont: true }),
  digit('0'), k('dot', '.', 'Decimal point', ins('.'), { tone: 'num' }), k('pct', '%', 'Percent', ins('\\%'), { tone: 'op', cont: true }), k('add', '+', 'Add', ins('+'), { tone: 'op', cont: true }), k('frac', <Frac />, 'Fraction', ins('\\frac{#@}{#?}'), { tone: 'fn', cont: true }),
];

/* ---------------- tab: symbols (operators, structures) ---------------- */
export const KEYS_SYMBOLS: KeyDef[] = [
  k('sq', <Sup base="x" exp="2" />, 'Square', { t: 'seq', steps: [{ t: 'pow' }, ins('2'), { t: 'cmd', cmd: 'moveToNextChar' }] }, { tone: 'fn', cont: true, keywords: 'square power two' }),
  k('cube', <Sup base="x" exp="3" />, 'Cube', { t: 'seq', steps: [{ t: 'pow' }, ins('3'), { t: 'cmd', cmd: 'moveToNextChar' }] }, { tone: 'fn', cont: true, keywords: 'cube power three' }),
  k('powk', <Sup base="x" exp="n" />, 'Power (exponent)', { t: 'pow' }, { tone: 'fn', cont: true, keywords: 'power exponent superscript' }),
  k('subk', <Sub base="x" s="n" />, 'Subscript', { t: 'sub' }, { tone: 'fn', cont: true, keywords: 'subscript index' }),
  k('sqrt', '√', 'Square root', ins('\\sqrt{#?}'), { tone: 'fn', keywords: 'square root radical' }),
  k('cbrt', '∛', 'Cube root', ins('\\sqrt[3]{#?}'), { tone: 'fn', keywords: 'cube root' }),
  k('nroot', <span className="font-serif"><sup className="text-[0.6em]">n</sup>√</span>, 'Nth root', ins('\\sqrt[#?]{#?}'), { tone: 'fn', keywords: 'nth root radical' }),
  k('frac2', <Frac />, 'Fraction', ins('\\frac{#@}{#?}'), { tone: 'fn', cont: true, keywords: 'fraction divide numerator denominator' }),
  k('abs', '|x|', 'Absolute value', ins('\\left|#?\\right|'), { tone: 'fn', keywords: 'absolute modulus magnitude' }),
  k('fact', 'n!', 'Factorial', ins('!'), { tone: 'fn', cont: true, keywords: 'factorial' }),
  k('deg', '°', 'Degree', ins('\\degree'), { tone: 'fn', cont: true, keywords: 'degree angle' }),
  k('pct2', '%', 'Percent', ins('\\%'), { tone: 'op', cont: true }),
  k('lb', '[ ]', 'Square brackets', ins('\\left[#?\\right]'), { tone: 'op', keywords: 'bracket square' }),
  k('lbr', '{ }', 'Curly braces', ins('\\left\\lbrace #?\\right\\rbrace'), { tone: 'op', keywords: 'brace curly' }),
  k('lpar', '( )', 'Parentheses', ins('\\left(#?\\right)'), { tone: 'op', keywords: 'parenthesis bracket round' }),
  k('pi', 'π', 'Pi', ins('\\pi'), { tone: 'num', keywords: 'pi constant 3.14159' }),
  k('e', 'e', "Euler's number", ins('\\exponentialE'), { tone: 'num', keywords: 'euler exponential constant 2.718' }),
  k('i', 'i', 'Imaginary unit', ins('\\mathrm{i}'), { tone: 'num', keywords: 'imaginary complex' }),
  k('inf', '∞', 'Infinity', ins('\\infty'), { tone: 'num', keywords: 'infinity' }),
  sym('pm', '±', '\\pm', 'Plus or minus', 'plus minus', { tone: 'op', cont: true }),
  sym('mp', '∓', '\\mp', 'Minus or plus', 'minus plus', { tone: 'op', cont: true }),
  sym('eqs', '=', '=', 'Equals sign (equation)', 'equal equation', { tone: 'op', cont: true }),
  sym('ne', '≠', '\\neq', 'Not equal', 'not equal', { tone: 'op', cont: true }),
  sym('lt', '<', '<', 'Less than', 'less', { tone: 'op', cont: true }),
  sym('gt', '>', '>', 'Greater than', 'greater', { tone: 'op', cont: true }),
  sym('le', '≤', '\\le ', 'Less than or equal', 'less equal', { tone: 'op', cont: true }),
  sym('ge', '≥', '\\ge ', 'Greater than or equal', 'greater equal', { tone: 'op', cont: true }),
  sym('approx', '≈', '\\approx ', 'Approximately equal', 'approximately about', { tone: 'op', cont: true }),
  sym('propto', '∝', '\\propto ', 'Proportional to', 'proportional', { tone: 'op', cont: true }),
  sym('comma', ',', ',', 'Comma', 'separator', { tone: 'op', cont: true }),
  sym('mod', 'mod', '\\bmod ', 'Modulo', 'remainder modulo', { tone: 'op', cont: true }),
];

/* ---------------- tab: abc ---------------- */
const LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('');
export const KEYS_LOWER: KeyDef[] = LETTERS.map((c) => k(`l${c}`, c, c, ins(c), { tone: 'num', keywords: `letter variable ${c}` }));
export const KEYS_UPPER: KeyDef[] = LETTERS.map((c) => k(`u${c}`, c.toUpperCase(), c.toUpperCase(), ins(c.toUpperCase()), { tone: 'num', keywords: `letter variable capital ${c}` }));

/* ---------------- tab: greek ---------------- */
const GREEK_LOWER: Array<[string, string, string]> = [
  ['α', 'alpha', 'alpha'], ['β', 'beta', 'beta'], ['γ', 'gamma', 'gamma'], ['δ', 'delta', 'delta'], ['ε', 'epsilon', 'epsilon'], ['ζ', 'zeta', 'zeta'],
  ['η', 'eta', 'eta'], ['θ', 'theta', 'theta'], ['ι', 'iota', 'iota'], ['κ', 'kappa', 'kappa'], ['λ', 'lambda', 'lambda'], ['μ', 'mu', 'mu'],
  ['ν', 'nu', 'nu'], ['ξ', 'xi', 'xi'], ['π', 'pi', 'pi'], ['ρ', 'rho', 'rho'], ['σ', 'sigma', 'sigma'], ['τ', 'tau', 'tau'],
  ['υ', 'upsilon', 'upsilon'], ['φ', 'phi', 'phi'], ['χ', 'chi', 'chi'], ['ψ', 'psi', 'psi'], ['ω', 'omega', 'omega'],
];
const GREEK_UPPER: Array<[string, string, string]> = [
  ['Γ', 'Gamma', 'gamma'], ['Δ', 'Delta', 'delta'], ['Θ', 'Theta', 'theta'], ['Λ', 'Lambda', 'lambda'], ['Ξ', 'Xi', 'xi'], ['Π', 'Pi', 'pi'],
  ['Σ', 'Sigma', 'sigma'], ['Φ', 'Phi', 'phi'], ['Ψ', 'Psi', 'psi'], ['Ω', 'Omega', 'omega'],
];
export const KEYS_GREEK_LOWER: KeyDef[] = GREEK_LOWER.map(([g, l, n]) => k(`g${l}`, g, `${n} (greek)`, ins(`\\${l}`), { tone: 'num', keywords: `greek ${n}` }));
export const KEYS_GREEK_UPPER: KeyDef[] = GREEK_UPPER.map(([g, l, n]) => k(`G${l}`, g, `${n} capital (greek)`, ins(`\\${l}`), { tone: 'num', keywords: `greek capital ${n}` }));

/* ---------------- tab: more (calculus, sets, geometry, complex, matrices) ---------------- */
export const KEYS_MORE: KeyDef[] = [
  k('int', '∫', 'Definite integral', ins('\\int_{#?}^{#?}{#?}\\,dx'), { tone: 'fn', keywords: 'integral calculus integrate' }),
  sym('iint', '∬', '\\iint ', 'Double integral', 'integral double', { tone: 'fn' }),
  sym('iiint', '∭', '\\iiint ', 'Triple integral', 'integral triple', { tone: 'fn' }),
  sym('oint', '∮', '\\oint ', 'Contour integral', 'integral contour', { tone: 'fn' }),
  sym('partial', '∂', '\\partial ', 'Partial derivative', 'partial derivative', { tone: 'fn' }),
  sym('nabla', '∇', '\\nabla ', 'Nabla / gradient', 'nabla gradient del', { tone: 'fn' }),
  k('lim', 'lim', 'Limit', ins('\\lim_{x\\to #?}{#?}'), { tone: 'fn', keywords: 'limit calculus approaches' }),
  k('sum', 'Σ', 'Summation', ins('\\sum_{n=#?}^{#?}{#?}'), { tone: 'fn', keywords: 'sum sigma summation' }),
  k('prod', 'Π', 'Product', ins('\\prod_{n=#?}^{#?}{#?}'), { tone: 'fn', keywords: 'product pi' }),
  k('ddx', 'd/dx', 'Derivative', ins('\\frac{d}{dx}{#?}'), { tone: 'fn', keywords: 'derivative differentiate' }),
  sym('in', '∈', '\\in ', 'Element of', 'set element belongs'),
  sym('notin', '∉', '\\notin ', 'Not an element of', 'set not element'),
  sym('subset', '⊂', '\\subset ', 'Subset', 'set subset'),
  sym('subseteq', '⊆', '\\subseteq ', 'Subset or equal', 'set subset equal'),
  sym('cup', '∪', '\\cup ', 'Union', 'set union'),
  sym('cap', '∩', '\\cap ', 'Intersection', 'set intersection'),
  sym('empty', '∅', '\\emptyset ', 'Empty set', 'set empty null'),
  sym('forall', '∀', '\\forall ', 'For all', 'logic for all'),
  sym('exists', '∃', '\\exists ', 'There exists', 'logic exists'),
  sym('implies', '⇒', '\\Rightarrow ', 'Implies', 'logic implies arrow'),
  sym('iff', '⇔', '\\Leftrightarrow ', 'If and only if', 'logic iff equivalent'),
  sym('angle', '∠', '\\angle ', 'Angle', 'geometry angle'),
  sym('perp', '⊥', '\\perp ', 'Perpendicular', 'geometry perpendicular'),
  sym('parallel', '∥', '\\parallel ', 'Parallel', 'geometry parallel'),
  sym('triangle', '△', '\\triangle ', 'Triangle', 'geometry triangle'),
  sym('sim', '∼', '\\sim ', 'Similar to', 'geometry similar'),
  sym('cong', '≅', '\\cong ', 'Congruent', 'geometry congruent'),
  sym('equiv', '≡', '\\equiv ', 'Identical / congruent', 'identical equivalent'),
  sym('therefore', '∴', '\\therefore ', 'Therefore', 'logic therefore'),
  sym('because', '∵', '\\because ', 'Because', 'logic because'),
  k('re', 'Re', 'Real part', ins('\\operatorname{Re}\\left(#?\\right)'), { tone: 'fn', keywords: 'complex real part' }),
  k('im', 'Im', 'Imaginary part', ins('\\operatorname{Im}\\left(#?\\right)'), { tone: 'fn', keywords: 'complex imaginary part' }),
  k('modz', '|z|', 'Modulus of a complex number', ins('\\left|#?\\right|'), { tone: 'fn', keywords: 'complex modulus magnitude' }),
  k('conj', <span className="font-serif italic"><span className="border-t border-current">z</span></span>, 'Complex conjugate', ins('\\overline{#?}'), { tone: 'fn', keywords: 'complex conjugate bar' }),
  k('mat2', '[2×2]', '2×2 matrix', ins('\\begin{pmatrix}#?&#?\\\\#?&#?\\end{pmatrix}'), { tone: 'fn', keywords: 'matrix 2x2' }),
  k('mat3', '[3×3]', '3×3 matrix', ins('\\begin{pmatrix}#?&#?&#?\\\\#?&#?&#?\\\\#?&#?&#?\\end{pmatrix}'), { tone: 'fn', keywords: 'matrix 3x3' }),
  k('det', '|M|', 'Determinant', ins('\\left|\\begin{matrix}#?&#?\\\\#?&#?\\end{matrix}\\right|'), { tone: 'fn', keywords: 'determinant matrix' }),
  sym('tau', 'τ', '\\tau', 'Tau (2π)', 'tau constant two pi'),
];

/* ---------------- Functions panel ---------------- */
const fn = (id: string, label: ReactNode, title: string, latex: string, keywords = ''): KeyDef => k(id, label, title, ins(latex), { tone: 'fn', keywords });
const paren = (name: string) => `\\${name}\\left(#?\\right)`;

export interface FnGroup { name: string; keys: KeyDef[] }
export const FUNCTION_GROUPS: FnGroup[] = [
  {
    name: 'Trigonometry',
    keys: [
      fn('sin', 'sin', 'Sine', paren('sin')), fn('cos', 'cos', 'Cosine', paren('cos')), fn('tan', 'tan', 'Tangent', paren('tan')),
      fn('cot', 'cot', 'Cotangent', paren('cot')), fn('sec', 'sec', 'Secant', paren('sec')), fn('csc', 'csc', 'Cosecant', paren('csc'), 'cosec'),
      fn('asin', <span>sin<sup>−1</sup></span>, 'Inverse sine', '\\sin^{-1}\\left(#?\\right)', 'arcsin inverse'),
      fn('acos', <span>cos<sup>−1</sup></span>, 'Inverse cosine', '\\cos^{-1}\\left(#?\\right)', 'arccos inverse'),
      fn('atan', <span>tan<sup>−1</sup></span>, 'Inverse tangent', '\\tan^{-1}\\left(#?\\right)', 'arctan inverse'),
      fn('acot', <span>cot<sup>−1</sup></span>, 'Inverse cotangent', '\\cot^{-1}\\left(#?\\right)', 'arccot inverse'),
      fn('asec', <span>sec<sup>−1</sup></span>, 'Inverse secant', '\\sec^{-1}\\left(#?\\right)', 'arcsec inverse'),
      fn('acsc', <span>csc<sup>−1</sup></span>, 'Inverse cosecant', '\\csc^{-1}\\left(#?\\right)', 'arccsc arccosec inverse'),
    ],
  },
  {
    name: 'Hyperbolic',
    keys: [
      fn('sinh', 'sinh', 'Hyperbolic sine', paren('sinh')), fn('cosh', 'cosh', 'Hyperbolic cosine', paren('cosh')), fn('tanh', 'tanh', 'Hyperbolic tangent', paren('tanh')),
      fn('coth', 'coth', 'Hyperbolic cotangent', paren('coth')), fn('sech', 'sech', 'Hyperbolic secant', '\\operatorname{sech}\\left(#?\\right)'), fn('csch', 'csch', 'Hyperbolic cosecant', '\\operatorname{csch}\\left(#?\\right)'),
      fn('asinh', <span>sinh<sup>−1</sup></span>, 'Inverse hyperbolic sine', '\\sinh^{-1}\\left(#?\\right)', 'arsinh inverse'),
      fn('acosh', <span>cosh<sup>−1</sup></span>, 'Inverse hyperbolic cosine', '\\cosh^{-1}\\left(#?\\right)', 'arcosh inverse'),
      fn('atanh', <span>tanh<sup>−1</sup></span>, 'Inverse hyperbolic tangent', '\\tanh^{-1}\\left(#?\\right)', 'artanh inverse'),
    ],
  },
  {
    name: 'Logarithms & exponentials',
    keys: [
      fn('log', 'log', 'Logarithm base 10', paren('log'), 'log10 logarithm'),
      fn('ln', 'ln', 'Natural logarithm', paren('ln')),
      fn('log2', <span>log<sub>2</sub></span>, 'Logarithm base 2', '\\log_{2}\\left(#?\\right)', 'log2 binary'),
      fn('log10', <span>log<sub>10</sub></span>, 'Logarithm base 10', '\\log_{10}\\left(#?\\right)', 'log10'),
      fn('logb', <span>log<sub>a</sub></span>, 'Logarithm with any base', '\\log_{#?}\\left(#?\\right)', 'log base any'),
      fn('expe', <span>e<sup>x</sup></span>, 'e to the power x', 'e^{#?}', 'exponential exp'),
      fn('exp10', <span>10<sup>x</sup></span>, '10 to the power x', '10^{#?}', 'ten power'),
      fn('exp2', <span>2<sup>x</sup></span>, '2 to the power x', '2^{#?}', 'two power'),
    ],
  },
  {
    name: 'Algebra & number theory',
    keys: [
      fn('absf', '|x|', 'Absolute value', '\\left|#?\\right|', 'abs absolute'),
      fn('floor', '⌊x⌋', 'Floor', '\\left\\lfloor #?\\right\\rfloor', 'floor round down'),
      fn('ceil', '⌈x⌉', 'Ceiling', '\\left\\lceil #?\\right\\rceil', 'ceiling round up'),
      fn('modf', 'mod', 'Modulo', '#@\\bmod #?', 'modulo remainder'),
      fn('gcd', 'gcd', 'Greatest common divisor', '\\operatorname{gcd}\\left(#?,#?\\right)', 'greatest common divisor hcf'),
      fn('lcm', 'lcm', 'Least common multiple', '\\operatorname{lcm}\\left(#?,#?\\right)', 'least common multiple'),
      fn('max', 'max', 'Maximum', '\\max\\left(#?,#?\\right)'), fn('min', 'min', 'Minimum', '\\min\\left(#?,#?\\right)'),
      fn('binom', 'nCr', 'Combinations (n choose r)', '\\binom{#?}{#?}', 'combination binomial choose'),
      fn('gamma', 'Γ', 'Gamma function', '\\Gamma\\left(#?\\right)', 'gamma function'),
      fn('dfact', 'n!!', 'Double factorial', '!!', 'double factorial'),
      fn('sgn', 'sign', 'Sign function', '\\operatorname{sign}\\left(#?\\right)', 'sign signum'),
    ],
  },
  {
    name: 'Calculus & series',
    keys: [
      fn('c-int', '∫', 'Definite integral', '\\int_{#?}^{#?}{#?}\\,dx', 'integral'),
      fn('c-sum', 'Σ', 'Summation', '\\sum_{n=#?}^{#?}{#?}', 'sum series'),
      fn('c-prod', 'Π', 'Product', '\\prod_{n=#?}^{#?}{#?}', 'product'),
      fn('c-lim', 'lim', 'Limit', '\\lim_{x\\to #?}{#?}', 'limit'),
    ],
  },
  {
    name: 'Complex numbers',
    keys: [
      fn('z-re', 'Re', 'Real part', '\\operatorname{Re}\\left(#?\\right)'), fn('z-im', 'Im', 'Imaginary part', '\\operatorname{Im}\\left(#?\\right)'),
      fn('z-abs', '|z|', 'Modulus', '\\left|#?\\right|'), fn('z-conj', <span className="border-t border-current">z</span>, 'Conjugate', '\\overline{#?}'),
      fn('z-i', 'i', 'Imaginary unit', '\\mathrm{i}'),
    ],
  },
  {
    name: 'Matrices',
    keys: [
      fn('m2', '[2×2]', '2×2 matrix', '\\begin{pmatrix}#?&#?\\\\#?&#?\\end{pmatrix}'),
      fn('m3', '[3×3]', '3×3 matrix', '\\begin{pmatrix}#?&#?&#?\\\\#?&#?&#?\\\\#?&#?&#?\\end{pmatrix}'),
      fn('mdet', 'det', '2×2 determinant', '\\left|\\begin{matrix}#?&#?\\\\#?&#?\\end{matrix}\\right|', 'determinant'),
      fn('minv', <span>M<sup>−1</sup></span>, 'Inverse (type after a matrix)', '^{-1}', 'matrix inverse'),
    ],
  },
  {
    name: 'Memory',
    keys: [
      k('mc', 'MC', 'Memory clear', { t: 'special', id: 'mc' }, { tone: 'fn', keywords: 'memory clear' }),
      k('mr', 'MR', 'Memory recall (insert)', { t: 'special', id: 'mr' }, { tone: 'fn', keywords: 'memory recall' }),
      k('mplus', 'M+', 'Add result to memory', { t: 'special', id: 'mplus' }, { tone: 'fn', keywords: 'memory plus add' }),
      k('mminus', 'M−', 'Subtract result from memory', { t: 'special', id: 'mminus' }, { tone: 'fn', keywords: 'memory minus subtract' }),
      k('ms', 'MS', 'Store result in memory', { t: 'special', id: 'ms' }, { tone: 'fn', keywords: 'memory store' }),
    ],
  },
];

/** Every key, for the searchable palette (de-duplicated by title + label). */
export const ALL_SEARCHABLE: KeyDef[] = (() => {
  const seen = new Set<string>();
  const out: KeyDef[] = [];
  const all = [
    ...FUNCTION_GROUPS.flatMap((g) => g.keys),
    ...KEYS_SYMBOLS, ...KEYS_MORE, ...KEYS_GREEK_LOWER, ...KEYS_GREEK_UPPER,
  ];
  for (const key of all) {
    const sig = key.title + '|' + (key.action.t === 'ins' ? key.action.latex : key.id);
    if (seen.has(sig)) continue;
    seen.add(sig);
    out.push(key);
  }
  return out;
})();

export const CATEGORY_COLORS = [
  { name: 'Red', value: '#e11d48' }, { name: 'Orange', value: '#ea580c' }, { name: 'Amber', value: '#d97706' },
  { name: 'Green', value: '#16a34a' }, { name: 'Teal', value: '#0d9488' }, { name: 'Blue', value: '#2563eb' },
  { name: 'Violet', value: '#7c3aed' }, { name: 'Pink', value: '#db2777' },
];
