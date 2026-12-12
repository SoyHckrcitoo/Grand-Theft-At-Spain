import React, { useState } from 'react';
import { Maximize2, RotateCw, Smartphone } from 'lucide-react';

interface LandscapeGateProps {
  width: number;
  height: number;
}

export const LandscapeGate: React.FC<LandscapeGateProps> = ({ width, height }) => {
  const [lockNotice, setLockNotice] = useState<string | null>(null);

  const handleRequestLandscape = async () => {
    try {
      const root = document.documentElement;
      if (root.requestFullscreen && !document.fullscreenElement) {
        await root.requestFullscreen();
      }
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (type: string) => Promise<void>;
      };
      if (orientation && typeof orientation.lock === 'function') {
        await orientation.lock('landscape');
      }
    } catch {
      setLockNotice('Gira físicamente tu teléfono 90° en horizontal para desbloquear el juego.');
    }
  };

  return (
    <div
      data-testid="rotate-landscape-blocker"
      role="dialog"
      aria-modal="true"
      aria-labelledby="landscape-gate-title"
      onContextMenu={(e) => e.preventDefault()}
      className="fixed inset-0 z-[100] bg-stone-950 text-stone-100 flex flex-col items-center justify-center p-6 text-center select-none pointer-events-auto"
    >
      <div className="max-w-sm w-full rounded-2xl border border-amber-500/40 bg-stone-900/95 p-7 shadow-2xl space-y-5">
        <div className="relative mx-auto w-24 h-24 rounded-2xl bg-stone-950 border border-stone-700 flex items-center justify-center">
          <Smartphone className="w-12 h-12 text-amber-400 -rotate-90 transition-transform duration-700" />
          <RotateCw className="w-6 h-6 text-amber-300 absolute -top-2 -right-2 bg-stone-900 rounded-full p-1 border border-amber-500/50" />
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold tracking-wider text-amber-400 uppercase">
            Modo vertical detectado ({width} × {height})
          </div>
          <h2 id="landscape-gate-title" className="font-display text-3xl font-extrabold text-stone-50 leading-tight">
            Gira tu teléfono en horizontal
          </h2>
          <p className="text-sm text-stone-300 leading-relaxed">
            Para jugar a <strong className="text-stone-100">Grand Theft Auto — España</strong> en teléfono es obligatorio colocar la pantalla en formato horizontal. Si no lo giras, no podrás jugar.
          </p>
        </div>

        <div className="rounded-xl bg-stone-950 border border-stone-800 px-4 py-3 text-xs text-stone-300">
          El juego está pausado y se desbloqueará automáticamente en cuanto gires el móvil.
        </div>

        <button
          type="button"
          onClick={handleRequestLandscape}
          className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-sm cursor-pointer"
        >
          <Maximize2 className="w-4 h-4" />
          Intentar pantalla horizontal
        </button>

        {lockNotice && (
          <p className="text-xs text-amber-300 leading-snug">{lockNotice}</p>
        )}
      </div>
    </div>
  );
};
