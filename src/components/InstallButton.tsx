import { useState } from 'react';
import { Download } from 'lucide-react';
import { useInstall } from '../lib/pwa';
import InstallDialog from './InstallDialog';

interface Props {
  /** 'nav' = compact icon+label for the top bar, 'wide' = full-width button (Settings). */
  variant?: 'nav' | 'wide';
}

export default function InstallButton({ variant = 'nav' }: Props) {
  const { installed, install } = useInstall();
  const [help, setHelp] = useState(false);
  if (installed) return null; // already running as an installed app

  const onClick = async () => {
    const r = await install();
    if (r === 'manual') setHelp(true);
  };

  return (
    <>
      {variant === 'nav' ? (
        <button
          onClick={onClick}
          title="Install app on your device"
          className="flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-xl text-[10px] sm:text-xs font-medium text-violet-600 dark:text-violet-400 hover:bg-violet-50 dark:hover:bg-slate-800 transition-colors"
        >
          <Download size={19} />
          <span>Install</span>
        </button>
      ) : (
        <button
          onClick={onClick}
          className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white text-sm font-semibold shadow-lg shadow-violet-600/30 hover:from-violet-500 hover:to-indigo-500"
        >
          <Download size={15} /> Install app on this device
        </button>
      )}
      <InstallDialog open={help} onClose={() => setHelp(false)} />
    </>
  );
}
