import { Smartphone, X, Share, MoreVertical, PlusSquare } from 'lucide-react';
import { isIOS } from '../lib/pwa';

interface Props { open: boolean; onClose: () => void }

export default function InstallDialog({ open, onClose }: Props) {
  if (!open) return null;
  const ios = isIOS();
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-4" onClick={onClose}>
      <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl shadow-2xl p-5" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Install Calc+">
        <div className="flex items-center gap-3 mb-3">
          <span className="w-10 h-10 rounded-full bg-violet-100 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0"><Smartphone size={18} /></span>
          <h3 className="font-bold text-slate-800 dark:text-slate-100 flex-1">Install Calc+ on your phone</h3>
          <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={16} /></button>
        </div>
        {ios ? (
          <ol className="text-sm text-slate-600 dark:text-slate-300 space-y-2.5 list-decimal pl-5">
            <li>Open this page in <b>Safari</b>.</li>
            <li>Tap the <Share size={14} className="inline -mt-0.5" /> <b>Share</b> button.</li>
            <li>Choose <PlusSquare size={14} className="inline -mt-0.5" /> <b>Add to Home Screen</b>, then tap <b>Add</b>.</li>
          </ol>
        ) : (
          <ol className="text-sm text-slate-600 dark:text-slate-300 space-y-2.5 list-decimal pl-5">
            <li>Open the browser menu <MoreVertical size={14} className="inline -mt-0.5" /> (top right).</li>
            <li>Tap <b>Install app</b> or <b>Add to Home screen</b>.</li>
            <li>Confirm. Calc+ then opens like a normal app and works offline.</li>
          </ol>
        )}
        <p className="text-xs text-slate-400 mt-4">Your browser did not offer the one-tap install prompt, so the steps above are needed. If you do not see the option, open this site in Chrome (Android) or Safari (iPhone).</p>
        <button onClick={onClose} className="mt-4 w-full py-2.5 rounded-xl bg-violet-600 text-white text-sm font-semibold hover:bg-violet-500">Got it</button>
      </div>
    </div>
  );
}
