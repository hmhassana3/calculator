import { ChevronLeft, ChevronRight, Delete, ArrowBigUp } from 'lucide-react';
import {
  KEYS_NUMBERS, KEYS_SYMBOLS, KEYS_LOWER, KEYS_UPPER, KEYS_GREEK_LOWER, KEYS_GREEK_UPPER, KEYS_MORE,
  type KeyDef,
} from './mathKeys';

export type KbTab = 'num' | 'sym' | 'abc' | 'greek' | 'more';

const TABS: Array<{ id: KbTab; label: string; title: string }> = [
  { id: 'num', label: '123', title: 'Numbers' },
  { id: 'sym', label: '+−√', title: 'Mathematical symbols' },
  { id: 'abc', label: 'abc', title: 'Variables (letters)' },
  { id: 'greek', label: 'αβγ', title: 'Greek letters' },
  { id: 'more', label: '∫Σ…', title: 'Calculus, sets, geometry and more' },
];

const TONE: Record<string, string> = {
  num: 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200/70 dark:border-slate-700',
  op: 'bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 border border-violet-100 dark:border-violet-900/50',
  fn: 'bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 border border-transparent',
  accent: 'bg-gradient-to-br from-violet-600 to-indigo-600 text-white border border-transparent shadow shadow-violet-600/30',
};

// Keep focus (and the caret) in the math field when a key is pressed.
const keepFocus = (e: React.SyntheticEvent) => e.preventDefault();

export function Key({ def, onPress, compact }: { def: KeyDef; onPress: (k: KeyDef) => void; compact?: boolean }) {
  return (
    <button
      type="button"
      title={def.title}
      aria-label={def.title}
      onMouseDown={keepFocus}
      onClick={() => onPress(def)}
      className={`h-11 rounded-xl text-base sm:text-lg font-medium select-none touch-manipulation flex items-center justify-center transition active:scale-95 hover:brightness-95 dark:hover:brightness-110 ${compact ? 'text-sm' : ''} ${TONE[def.tone ?? 'fn']}`}
    >
      {def.label}
    </button>
  );
}

interface Props {
  tab: KbTab;
  setTab: (t: KbTab) => void;
  shift: boolean;
  setShift: (v: boolean) => void;
  onPress: (k: KeyDef) => void;
  onMove: (dir: 'left' | 'right') => void;
  onBackspace: () => void;
  onClear: () => void;
  onEquals: () => void;
  tall?: boolean;
}

export default function MathKeyboard({ tab, setTab, shift, setShift, onPress, onMove, onBackspace, onClear, onEquals, tall }: Props) {
  let keys: KeyDef[];
  let cols = 'grid-cols-5';
  switch (tab) {
    case 'num': keys = KEYS_NUMBERS; break;
    case 'sym': keys = KEYS_SYMBOLS; cols = 'grid-cols-6'; break;
    case 'abc': keys = shift ? KEYS_UPPER : KEYS_LOWER; cols = 'grid-cols-7'; break;
    case 'greek': keys = shift ? KEYS_GREEK_UPPER : KEYS_GREEK_LOWER; cols = 'grid-cols-6'; break;
    default: keys = KEYS_MORE; cols = 'grid-cols-6';
  }
  const hasShift = tab === 'abc' || tab === 'greek';

  const actionBtn = 'h-11 rounded-xl flex items-center justify-center text-base font-semibold select-none touch-manipulation transition active:scale-95';
  return (
    <div className="rounded-3xl bg-white dark:bg-slate-800/60 shadow-xl shadow-slate-200/50 dark:shadow-none border border-slate-100 dark:border-slate-700/50 p-2.5 sm:p-3" role="group" aria-label="Math keyboard">
      <div className="flex items-center gap-1.5 mb-2" role="tablist" aria-label="Keyboard categories">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            title={t.title}
            onMouseDown={keepFocus}
            onClick={() => setTab(t.id)}
            className={`flex-1 h-8 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${tab === t.id ? 'bg-violet-600 text-white shadow shadow-violet-600/30' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'}`}
          >
            {t.label}
          </button>
        ))}
        {hasShift && (
          <button
            type="button"
            title={shift ? 'Switch to lowercase' : 'Switch to uppercase'}
            aria-pressed={shift}
            onMouseDown={keepFocus}
            onClick={() => setShift(!shift)}
            className={`w-9 h-8 rounded-lg flex items-center justify-center transition-colors ${shift ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}
          >
            <ArrowBigUp size={16} />
          </button>
        )}
      </div>

      <div className={`grid ${cols} gap-1.5 overflow-y-auto overscroll-contain pr-0.5 ${tall ? 'max-h-[34vh]' : 'max-h-[204px]'}`} role="tabpanel">
        {keys.map((k) => <Key key={k.id} def={k} onPress={onPress} />)}
      </div>

      <div className="grid grid-cols-5 gap-1.5 mt-2">
        <button type="button" title="Move cursor left" aria-label="Move cursor left" onMouseDown={keepFocus} onClick={() => onMove('left')} className={`${actionBtn} bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200`}><ChevronLeft size={20} /></button>
        <button type="button" title="Move cursor right (leave exponent, fraction or root)" aria-label="Move cursor right" onMouseDown={keepFocus} onClick={() => onMove('right')} className={`${actionBtn} bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200`}><ChevronRight size={20} /></button>
        <button type="button" title="Backspace" aria-label="Backspace" onMouseDown={keepFocus} onClick={onBackspace} className={`${actionBtn} bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200`}><Delete size={19} /></button>
        <button type="button" title="Clear all" aria-label="Clear all" onMouseDown={keepFocus} onClick={onClear} className={`${actionBtn} bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300`}>AC</button>
        <button type="button" title="Calculate" aria-label="Equals" onMouseDown={keepFocus} onClick={onEquals} className={`${actionBtn} ${TONE.accent} text-xl`}>=</button>
      </div>
    </div>
  );
}
