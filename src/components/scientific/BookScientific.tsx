import { createElement, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Undo2, Redo2, Copy, ClipboardPaste, Maximize2, Minimize2, Keyboard, Check, Share2, Scissors, Trash2,
  Palette, Wrench, ChevronDown, ChevronUp, Sigma, X,
} from 'lucide-react';
import { addHistoryEntry } from '../../lib/db';
import { saveDraft, loadDraft, clearDraft, applyThousandsSeparator } from '../../lib/settings';
import { useSettings } from '../../contexts/SettingsContext';
import type { AngleMode } from '../../lib/mathEngine';
import AdvancedTools from './AdvancedTools';
import MathKeyboard, { type KbTab } from './MathKeyboard';
import FunctionsPanel from './FunctionsPanel';
import { CATEGORY_COLORS, type KeyAction, type KeyDef } from './mathKeys';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Engine = typeof import('../../lib/mathAst');
type MF = any; // MathfieldElement (loaded on demand)

const DRAFT_KEY = 'scientific_book';

// Extra styles injected into the field's shadow DOM: a thick caret that scales with the element it
// sits in, and quiet (non-boxy) empty slots so you can start typing straight away.
const SHADOW_CSS = `
.ML__caret::after { --_caret-width: clamp(3px, 0.12em, 9px); height: 0.9em; bottom: -0.1em; }
.ML__placeholder { color: transparent !important; background: transparent; opacity: 1;
  border-bottom: 0.09em dotted var(--ml-slot, #94a3b8); border-radius: 0; padding: 0 0.28em; }
.ML__focused .ML__selected .ML__placeholder { border-bottom-color: currentColor; }
`;

const OPERATOR_KEYS = /^[+\-*/^=<>!%]$/;

export default function BookScientific() {
  const { settings, vibrate } = useSettings();
  const [engine, setEngine] = useState<Engine | null>(null);
  const [loadError, setLoadError] = useState(false);
  const mfRef = useRef<MF | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const fieldWrapRef = useRef<HTMLDivElement | null>(null);

  const [plain, setPlain] = useState<string>('');
  const [angleMode, setAngleMode] = useState<AngleMode>(() => (localStorage.getItem('calc_angle_mode') as AngleMode) || 'deg');
  const [memory, setMemory] = useState<number>(() => parseFloat(localStorage.getItem('calc_memory') || '0') || 0);
  const [full, setFull] = useState(false);
  const [kbVisible, setKbVisible] = useState(true);
  const [tab, setTab] = useState<KbTab>('num');
  const [shift, setShift] = useState(false);
  const [fnOpen, setFnOpen] = useState(false);
  const [showTools, setShowTools] = useState(false);
  const [status, setStatus] = useState<{ kind: 'error' | 'final'; text: string } | null>(null);
  const [note, setNote] = useState('');
  const [copied, setCopied] = useState(false);
  const [selBox, setSelBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [colorOpen, setColorOpen] = useState(false);
  const justEval = useRef(false);
  const clipMap = useRef<{ text: string; latex: string } | null>(null);
  const noteTimer = useRef<number | undefined>(undefined);

  useEffect(() => { localStorage.setItem('calc_angle_mode', angleMode); }, [angleMode]);
  useEffect(() => { localStorage.setItem('calc_memory', String(memory)); }, [memory]);

  const flash = useCallback((text: string) => {
    setNote(text);
    window.clearTimeout(noteTimer.current);
    noteTimer.current = window.setTimeout(() => setNote(''), 2200);
  }, []);

  /* ---- load MathLive + the engine on demand ---- */
  useEffect(() => {
    let cancelled = false;
    Promise.all([import('../../lib/mathfieldSetup'), import('../../lib/mathAst')])
      .then(([, eng]) => { if (!cancelled) setEngine(eng); })
      .catch(() => { if (!cancelled) setLoadError(true); });
    return () => { cancelled = true; };
  }, []);

  /* ---- read the field, persist the draft ---- */
  const sync = useCallback(() => {
    const mf = mfRef.current;
    if (!mf) return;
    setPlain(mf.getValue('latex-unstyled'));
    const styled = mf.getValue('latex');
    if (styled) saveDraft(DRAFT_KEY, styled); else clearDraft(DRAFT_KEY);
    setStatus(null);
  }, []);

  /* ---- live result ---- */
  const res = useMemo(
    () => (engine && plain.trim() ? engine.evaluateLatex(plain, { angleMode, precision: settings.decimalPrecision }) : null),
    [engine, plain, angleMode, settings.decimalPrecision],
  );

  /* ---- selection toolbar position ---- */
  const updateSel = useCallback(() => {
    const mf = mfRef.current;
    const card = fieldWrapRef.current;
    if (!mf || !card) return;
    const r = mf.selection?.ranges?.[0];
    if (!r || r[0] === r[1]) { setSelBox(null); setColorOpen(false); return; }
    let box: DOMRect | null = null;
    mf.shadowRoot?.querySelectorAll('.ML__selected').forEach((el: Element) => {
      const b = el.getBoundingClientRect();
      if (b.width === 0 && b.height === 0) return;
      if (!box) { box = b; return; }
      const left = Math.min(box.left, b.left), top = Math.min(box.top, b.top);
      const right = Math.max(box.right, b.right), bottom = Math.max(box.bottom, b.bottom);
      box = new DOMRect(left, top, right - left, bottom - top);
    });
    if (!box) { setSelBox(null); return; }
    const c = card.getBoundingClientRect();
    const b = box as DOMRect;
    setSelBox({ x: b.left - c.left, y: b.top - c.top, w: b.width, h: b.height });
  }, []);

  /* ---- commit (=) ---- */
  const commit = useCallback(async () => {
    const mf = mfRef.current;
    if (!engine || !mf) return;
    const p: string = mf.getValue('latex-unstyled');
    if (!p.trim()) return;
    const styled: string = mf.getValue('latex');
    const r = engine.evaluateLatex(p, { angleMode, precision: settings.decimalPrecision });
    if (!r.ok) {
      setStatus({ kind: 'error', text: r.code === 'incomplete' ? 'incomplete expression' : r.message });
      vibrate(30);
      return;
    }
    const answer = r.kind === 'number' || r.kind === 'complex' ? applyThousandsSeparator(r.text, settings.thousandsSeparator) : r.text;
    try {
      await addHistoryEntry({ expression: engine.latexToText(p), answer, category: 'Scientific', timestamp: Date.now(), latex: styled });
    } catch { /* history is best effort */ }
    if (r.latex) {
      mf.setValue(r.latex);
      mf.executeCommand('moveToMathfieldEnd');
      justEval.current = true;
      sync();
    } else {
      justEval.current = false;
      setStatus({ kind: 'final', text: answer });
    }
  }, [engine, angleMode, settings.decimalPrecision, settings.thousandsSeparator, sync, vibrate]);

  /* ---- mount the field ---- */
  const commitRef = useRef(commit);
  useEffect(() => { commitRef.current = commit; }, [commit]);

  useEffect(() => {
    if (!engine) return;
    const mf: MF = mfRef.current;
    if (!mf) return;
    mf.mathVirtualKeyboardPolicy = 'manual'; // the app has its own keyboard
    mf.inputMode = 'none';                   // do not pop up the phone's keyboard
    mf.popoverPolicy = 'off';
    mf.menuItems = [];
    mf.setAttribute('aria-label', 'Mathematical expression editor');
    mf.value = loadDraft(DRAFT_KEY);
    if (mf.shadowRoot && 'adoptedStyleSheets' in mf.shadowRoot) {
      try {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(SHADOW_CSS);
        mf.shadowRoot.adoptedStyleSheets = [...mf.shadowRoot.adoptedStyleSheets, sheet];
      } catch { /* older engines: default caret/placeholder */ }
    }
    setPlain(mf.getValue('latex-unstyled'));

    // MathLive paints .ML__selected a frame after the selection changes
    const deferSel = () => { updateSel(); requestAnimationFrame(() => requestAnimationFrame(updateSel)); };
    const onInput = () => { justEval.current = false; sync(); deferSel(); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); commitRef.current(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (justEval.current && e.key.length === 1) {
        if (!OPERATOR_KEYS.test(e.key)) mf.setValue('');
        justEval.current = false;
      }
    };
    // Tap on a number selects that number; tap again inside it to place the caret between digits.
    let down: { x: number; y: number; t: number; prev: [number, number] | null } | null = null;
    const onDown = (e: PointerEvent) => {
      const r = mf.selection?.ranges?.[0];
      down = { x: e.clientX, y: e.clientY, t: Date.now(), prev: r && r[0] !== r[1] ? [r[0], r[1]] : null };
    };
    const isDigit = (n: Element | null) => !!n && n.hasAttribute('data-atom-id') && /^[0-9.]$/.test((n.textContent || '').trim()) && n.children.length === 0;
    const onUp = (e: PointerEvent) => {
      const d = down; down = null;
      if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6 || Date.now() - d.t > 600) { setTimeout(updateSel, 0); return; }
      setTimeout(() => {
        // the event target is the whole content box, so find the glyph under the finger by position
        const hit = (mf.shadowRoot as ShadowRoot | null)?.elementsFromPoint(d.x, d.y).find(isDigit) ?? null;
        if (!hit) { updateSel(); return; }
        const pos: number = mf.position;
        if (d.prev && pos >= d.prev[0] && pos <= d.prev[1]) { updateSel(); return; } // second tap: keep the caret
        // extend over neighbouring digits (empty marker spans between atoms are skipped)
        const scan = (start: Element, dir: 'previousElementSibling' | 'nextElementSibling'): Element => {
          let cur = start;
          for (let n = start[dir]; n; n = n[dir]) {
            if (isDigit(n)) cur = n;
            else if ((n.textContent || '') === '') continue;
            else break;
          }
          return cur;
        };
        const first = scan(hit, 'previousElementSibling'), last = scan(hit, 'nextElementSibling');
        if (first === last) { updateSel(); return; } // single digit: just place the caret
        const a = first.getBoundingClientRect(), b = last.getBoundingClientRect();
        const y = (a.top + a.bottom) / 2;
        const from = mf.getOffsetFromPoint(a.left + 1, y, { bias: 0 });
        const to = mf.getOffsetFromPoint(b.right - 1, y, { bias: 0 });
        if (typeof from === 'number' && typeof to === 'number' && from !== to) {
          const lo = Math.min(from, to), hi = Math.max(from, to);
          // only accept if the range really is a plain number
          const txt = String(mf.getValue(lo, hi, 'latex') ?? '').replace(/[\s{}]/g, '');
          if (/^[0-9.]+$/.test(txt)) mf.selection = { ranges: [[lo, hi]], direction: 'forward' };
        }
        deferSel();
      }, 0);
    };
    mf.addEventListener('input', onInput);
    mf.addEventListener('selection-change', deferSel);
    mf.addEventListener('keydown', onKey, true);
    mf.addEventListener('pointerdown', onDown, true);
    mf.addEventListener('pointerup', onUp, true);
    return () => {
      mf.removeEventListener('input', onInput);
      mf.removeEventListener('selection-change', deferSel);
      mf.removeEventListener('keydown', onKey, true);
      mf.removeEventListener('pointerdown', onDown, true);
      mf.removeEventListener('pointerup', onUp, true);
    };
  }, [engine, sync, updateSel]);

  /* ---- full screen: lock page scroll, Esc to leave ---- */
  useEffect(() => {
    if (!full) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (fnOpen) setFnOpen(false); else setFull(false); } };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [full, fnOpen]);
  useEffect(() => { requestAnimationFrame(updateSel); }, [full, kbVisible, updateSel]);

  /* ---- actions ---- */
  const power = (kind: 'sup' | 'sub') => {
    const mf = mfRef.current;
    const pos: number = mf.position;
    const before: string = pos > 0 ? mf.getValue(0, pos, 'latex') : '';
    const noBase = !before || /(\+|-|\\times|\\cdot|\\div|=|<|>|,|\(|\\left\(|\\le|\\ge|\\neq|\\bmod)\s*$/.test(before);
    if (noBase) mf.insert(kind === 'sup' ? '{#?}^{#?}' : '{#?}_{#?}', { format: 'latex' });
    else mf.executeCommand(kind === 'sup' ? 'moveToSuperscript' : 'moveToSubscript');
  };

  const currentNumber = (): number | null => (res && res.ok && res.kind === 'number' && typeof res.value === 'number' ? res.value : null);

  const exec = (a: KeyAction) => {
    const mf = mfRef.current;
    if (!mf || !engine) return;
    switch (a.t) {
      case 'ins': mf.insert(a.latex, { format: 'latex' }); break;
      case 'cmd': mf.executeCommand(a.cmd); break;
      case 'pow': power('sup'); break;
      case 'sub': power('sub'); break;
      case 'seq': a.steps.forEach(exec); break;
      case 'special':
        switch (a.id) {
          case 'mc': setMemory(0); flash('Memory cleared'); break;
          case 'mr': mf.insert(engine.numberToLatex(memory, settings.decimalPrecision) || '0', { format: 'latex' }); break;
          case 'mplus': case 'mminus': case 'ms': {
            const v = currentNumber();
            if (v === null) { flash('Enter a valid number expression first'); break; }
            setMemory((m) => (a.id === 'mplus' ? m + v : a.id === 'mminus' ? m - v : v));
            flash(a.id === 'ms' ? 'Stored in memory' : a.id === 'mplus' ? 'Added to memory' : 'Subtracted from memory');
            break;
          }
          default: break;
        }
        break;
      default: break;
    }
  };

  const press = (key: KeyDef) => {
    const mf = mfRef.current;
    if (!mf) return;
    vibrate();
    if (justEval.current && !key.cont && key.action.t !== 'special') mf.setValue('');
    justEval.current = false;
    exec(key.action);
    mf.focus({ preventScroll: true });
    sync();
    updateSel();
    if (fnOpen) setFnOpen(false);
  };

  const clearAll = () => {
    const mf = mfRef.current;
    if (!mf) return;
    vibrate();
    mf.setValue('');
    justEval.current = false;
    clearDraft(DRAFT_KEY);
    sync();
    setSelBox(null);
    mf.focus({ preventScroll: true });
  };
  const backspace = () => { const mf = mfRef.current; if (!mf) return; vibrate(); mf.executeCommand('deleteBackward'); mf.focus({ preventScroll: true }); sync(); };
  const move = (dir: 'left' | 'right') => { const mf = mfRef.current; if (!mf) return; vibrate(); mf.executeCommand(dir === 'left' ? 'moveToPreviousChar' : 'moveToNextChar'); mf.focus({ preventScroll: true }); updateSel(); };
  const undo = () => { const mf = mfRef.current; if (!mf) return; mf.executeCommand('undo'); mf.focus({ preventScroll: true }); sync(); };
  const redo = () => { const mf = mfRef.current; if (!mf) return; mf.executeCommand('redo'); mf.focus({ preventScroll: true }); sync(); };

  const selectedLatex = (): string => {
    const mf = mfRef.current;
    const r = mf.selection?.ranges?.[0];
    return r && r[0] !== r[1] ? mf.getValue(mf.selection, 'latex-unstyled') : mf.getValue('latex-unstyled');
  };
  const writeClipboard = async (text: string) => {
    try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
  };
  const doCopy = async () => {
    const mf = mfRef.current;
    if (!mf || !engine) return;
    const latex = selectedLatex();
    if (!latex) return;
    const text = engine.latexToText(latex);
    clipMap.current = { text, latex };
    flash((await writeClipboard(text)) ? 'Copied' : 'Copy blocked by the browser');
  };
  const doCut = async () => {
    const mf = mfRef.current;
    if (!mf || !engine) return;
    const r = mf.selection?.ranges?.[0];
    if (!r || r[0] === r[1]) return;
    await doCopy();
    mf.executeCommand('deleteBackward');
    mf.focus({ preventScroll: true });
    sync(); updateSel();
  };
  const doPaste = async () => {
    const mf = mfRef.current;
    if (!mf) return;
    try {
      const t = await navigator.clipboard.readText();
      if (!t) return;
      if (justEval.current) { mf.setValue(''); justEval.current = false; }
      const m = clipMap.current;
      if (m && m.text === t) mf.insert(m.latex, { format: 'latex' });
      else mf.insert(t, { format: 'auto' });
      mf.focus({ preventScroll: true });
      sync(); updateSel();
    } catch { flash('Paste was blocked by the browser. Use Ctrl+V.'); }
  };
  const doDelete = () => { const mf = mfRef.current; if (!mf) return; mf.executeCommand('deleteBackward'); mf.focus({ preventScroll: true }); sync(); updateSel(); };
  const doColor = (value: string | null) => {
    const mf = mfRef.current;
    if (!mf) return;
    mf.applyStyle({ color: value ?? 'none' }, { operation: 'set' });
    mf.focus({ preventScroll: true });
    sync(); updateSel(); setColorOpen(false);
  };

  const trivial = /^-?\d*\.?\d+$/.test(plain.trim());
  let previewText: string | null = null;
  let previewError = false;
  if (status?.kind === 'error') { previewText = `Math Error: ${status.text}`; previewError = true; }
  else if (status?.kind === 'final') previewText = `= ${status.text}`;
  else if (res) {
    if (res.ok) {
      if (!trivial) previewText = `= ${res.kind === 'number' || res.kind === 'complex' ? applyThousandsSeparator(res.text, settings.thousandsSeparator) : res.text}`;
    } else if (res.code === 'error') { previewText = `Math Error: ${res.message}`; previewError = true; }
  }
  const answerText = status?.kind === 'final' ? status.text : res && res.ok ? res.text : '';

  const copyAnswer = async () => {
    if (!answerText) return;
    if (await writeClipboard(answerText)) { setCopied(true); setTimeout(() => setCopied(false), 1500); }
  };
  const shareCalc = async () => {
    if (!engine || !answerText) return;
    const text = `${engine.latexToText(plain)} = ${answerText}`;
    if (navigator.share) { try { await navigator.share({ text }); } catch { /* cancelled */ } }
    else if (await writeClipboard(text)) { setCopied(true); setTimeout(() => setCopied(false), 1500); }
  };

  const iconBtn = 'w-8 h-8 shrink-0 rounded-lg flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-violet-600 hover:bg-violet-50 dark:hover:bg-slate-700 transition-colors disabled:opacity-40';
  const keep = (e: React.SyntheticEvent) => e.preventDefault();

  // selection toolbar placement (above the selection, or below it when there is no room)
  const cardW = fieldWrapRef.current?.clientWidth ?? 320;
  const tbLeft = selBox ? Math.min(Math.max(selBox.x + selBox.w / 2, 120), Math.max(120, cardW - 120)) : 0;
  const tbAbove = selBox ? selBox.y > 50 : true;

  return (
    <div className={full ? 'fixed inset-0 z-[60] flex flex-col gap-2 bg-slate-50 dark:bg-slate-900 p-2 sm:p-4' : 'flex flex-col gap-4'}>
      <div
        ref={cardRef}
        className={`relative rounded-3xl bg-white dark:bg-slate-800/60 shadow-xl shadow-slate-200/50 dark:shadow-none border border-slate-100 dark:border-slate-700/50 p-2.5 sm:p-4 flex flex-col ${full ? 'flex-1 min-h-0' : ''}`}
      >
        {/* toolbar */}
        <div className="flex items-center gap-0.5 mb-1.5" role="toolbar" aria-label="Editor tools">
          <button type="button" onMouseDown={keep} onClick={() => setFnOpen((v) => !v)} aria-expanded={fnOpen} title="Functions and symbols"
            className={`h-8 px-2.5 mr-1 shrink-0 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors ${fnOpen ? 'bg-violet-600 text-white' : 'bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-900/50'}`}>
            <Sigma size={14} /> Functions
          </button>
          <button type="button" onMouseDown={keep} onClick={undo} className={iconBtn} title="Undo" aria-label="Undo"><Undo2 size={16} /></button>
          <button type="button" onMouseDown={keep} onClick={redo} className={iconBtn} title="Redo" aria-label="Redo"><Redo2 size={16} /></button>
          <button type="button" onMouseDown={keep} onClick={doCopy} className={iconBtn} title="Copy selection (or whole expression)" aria-label="Copy"><Copy size={16} /></button>
          <button type="button" onMouseDown={keep} onClick={doPaste} className={iconBtn} title="Paste" aria-label="Paste"><ClipboardPaste size={16} /></button>
          <span className="flex-1" />
          <button type="button" onMouseDown={keep} onClick={() => setAngleMode((m) => (m === 'deg' ? 'rad' : 'deg'))} title="Switch between degrees and radians"
            className="h-8 px-2.5 shrink-0 rounded-lg text-[11px] font-bold bg-violet-100 dark:bg-violet-900/40 text-violet-600 dark:text-violet-300">
            {angleMode.toUpperCase()}
          </button>
          {memory !== 0 && <span className="ml-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-300" title="Memory has a value">M</span>}
          {full && (
            <button type="button" onMouseDown={keep} onClick={() => setKbVisible((v) => !v)} className={iconBtn} aria-pressed={kbVisible} title={kbVisible ? 'Hide keyboard' : 'Show keyboard'} aria-label={kbVisible ? 'Hide keyboard' : 'Show keyboard'}>
              <Keyboard size={17} />
            </button>
          )}
          <button type="button" onMouseDown={keep} onClick={() => { setFull((v) => !v); setFnOpen(false); setKbVisible(true); }} className={iconBtn}
            title={full ? 'Back to the calculator' : 'Full-screen editor'} aria-label={full ? 'Exit full screen' : 'Full screen'}>
            {full ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
          </button>
        </div>

        {/* editor */}
        <div ref={fieldWrapRef} className={`relative ${full ? 'flex-1 min-h-0 overflow-auto' : ''}`} onScroll={updateSel}>
          {engine ? createElement('math-field', { ref: mfRef, class: `ml-field ${full ? 'ml-field-full' : ''}` })
            : <div className="min-h-[96px] flex items-center justify-center text-sm text-slate-400">{loadError ? 'The math editor could not be loaded. Switch to Linear input.' : 'Loading math editor…'}</div>}

          {engine && !plain && (
            <div className="pointer-events-none absolute left-3 top-5 text-lg text-slate-300 dark:text-slate-600 select-none">Tap here and write your math…</div>
          )}

          {selBox && (
            <div
              role="toolbar"
              aria-label="Selection tools"
              className="absolute z-20 flex items-center gap-0.5 rounded-xl bg-slate-900 dark:bg-slate-700 text-white shadow-xl p-1"
              style={{ left: tbLeft, top: tbAbove ? selBox.y - 8 : selBox.y + selBox.h + 8, transform: `translate(-50%, ${tbAbove ? '-100%' : '0'})` }}
              onMouseDown={keep}
            >
              <button type="button" onClick={doCut} title="Cut" aria-label="Cut" className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/15"><Scissors size={15} /></button>
              <button type="button" onClick={doCopy} title="Copy" aria-label="Copy selection" className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/15"><Copy size={15} /></button>
              <button type="button" onClick={doPaste} title="Paste (replaces the selection)" aria-label="Paste" className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/15"><ClipboardPaste size={15} /></button>
              <button type="button" onClick={doDelete} title="Delete" aria-label="Delete selection" className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/15"><Trash2 size={15} /></button>
              <button type="button" onClick={() => setColorOpen((v) => !v)} title="Change color" aria-label="Change color" aria-expanded={colorOpen} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/15"><Palette size={15} /></button>
              {colorOpen && (
                <div className="flex items-center gap-1 pl-1 ml-0.5 border-l border-white/20">
                  <button type="button" onClick={() => doColor(null)} title="Automatic (follows the theme)" aria-label="Automatic color" className="w-6 h-6 rounded-full border border-white/50 flex items-center justify-center bg-gradient-to-br from-white to-slate-900"><X size={11} className="text-slate-500" /></button>
                  {CATEGORY_COLORS.map((c) => (
                    <button key={c.value} type="button" onClick={() => doColor(c.value)} title={c.name} aria-label={`${c.name} text`} className="w-6 h-6 rounded-full border-2 border-white/70" style={{ background: c.value }} />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* result */}
        <div className="flex items-center justify-between gap-2 mt-1.5 min-h-[34px]">
          <div className="text-xs text-slate-400 truncate" aria-live="polite">{note}</div>
          <div className="flex items-center gap-1 min-w-0">
            <span
              className={`font-mono-num text-base sm:text-xl font-light truncate ${previewError ? 'text-rose-500 dark:text-rose-400 !text-sm sm:!text-base' : 'text-slate-500 dark:text-slate-400'}`}
              aria-live="polite"
              title={previewText ?? ''}
            >
              {previewText ?? ' '}
            </span>
            <button type="button" onClick={copyAnswer} disabled={!answerText} className={iconBtn} title="Copy answer" aria-label="Copy answer">{copied ? <Check size={15} /> : <Copy size={15} />}</button>
            <button type="button" onClick={shareCalc} disabled={!answerText} className={iconBtn} title="Share calculation" aria-label="Share calculation"><Share2 size={15} /></button>
          </div>
        </div>

        {fnOpen && <FunctionsPanel onPress={press} onClose={() => setFnOpen(false)} />}
      </div>

      {(!full || kbVisible) && (
        <MathKeyboard
          tab={tab} setTab={setTab} shift={shift} setShift={setShift}
          onPress={press} onMove={move} onBackspace={backspace} onClear={clearAll} onEquals={() => { vibrate(); commit(); }}
          tall={full}
        />
      )}

      {!full && (
        <>
          <button
            onClick={() => setShowTools((v) => !v)}
            className="flex items-center justify-center gap-2 w-full py-2.5 rounded-2xl bg-gradient-to-r from-indigo-50 to-violet-50 dark:from-slate-800 dark:to-slate-800 text-indigo-700 dark:text-indigo-300 text-sm font-semibold border border-indigo-100 dark:border-slate-700"
          >
            <Wrench size={15} /> Advanced Math Tools {showTools ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>
          {showTools && <AdvancedTools />}
        </>
      )}
    </div>
  );
}
