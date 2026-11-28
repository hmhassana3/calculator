import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { FUNCTION_GROUPS, ALL_SEARCHABLE, type KeyDef } from './mathKeys';
import { Key } from './MathKeyboard';

interface Props { onPress: (k: KeyDef) => void; onClose: () => void }

export default function FunctionsPanel({ onPress, onClose }: Props) {
  const [q, setQ] = useState('');
  const matches = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return null;
    return ALL_SEARCHABLE.filter((k) => {
      const hay = `${k.title} ${k.keywords ?? ''} ${typeof k.label === 'string' ? k.label : ''}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }, [q]);

  return (
    <div className="absolute left-2 right-2 top-14 z-30 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-3 max-h-[58vh] overflow-y-auto overscroll-contain" role="dialog" aria-label="Functions and symbols">
      <div className="flex items-center gap-2 mb-3 sticky top-0 bg-white dark:bg-slate-900 pb-2 z-10">
        <div className="flex-1 flex items-center gap-2 px-3 h-9 rounded-xl bg-slate-100 dark:bg-slate-800">
          <Search size={15} className="text-slate-400 shrink-0" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search functions and symbols (e.g. sin, integral, theta)"
            className="flex-1 bg-transparent outline-none text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 min-w-0"
            aria-label="Search functions and symbols"
          />
          {q && <button type="button" onClick={() => setQ('')} aria-label="Clear search" className="text-slate-400"><X size={14} /></button>}
        </div>
        <button type="button" onClick={onClose} aria-label="Close functions" className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={17} /></button>
      </div>

      {matches ? (
        matches.length ? (
          <div className="grid grid-cols-5 sm:grid-cols-6 gap-1.5">
            {matches.map((k) => <Key key={k.id + k.title} def={k} onPress={onPress} compact />)}
          </div>
        ) : <p className="text-sm text-slate-400 py-6 text-center">No match for “{q}”.</p>
      ) : (
        FUNCTION_GROUPS.map((g) => (
          <section key={g.name} className="mb-3 last:mb-0">
            <h4 className="text-[11px] font-bold uppercase tracking-wide text-slate-400 mb-1.5">{g.name}</h4>
            <div className="grid grid-cols-5 sm:grid-cols-6 gap-1.5">
              {g.keys.map((k) => <Key key={k.id} def={k} onPress={onPress} compact />)}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
