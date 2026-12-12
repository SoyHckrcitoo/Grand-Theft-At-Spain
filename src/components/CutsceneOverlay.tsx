import React from 'react';
import { FastForward } from 'lucide-react';
import { CutsceneHudState } from '../types/game';

interface CutsceneOverlayProps {
  cutscene: CutsceneHudState;
  onSkip: () => void;
}

export const CutsceneOverlay: React.FC<CutsceneOverlayProps> = ({ cutscene, onSkip }) => {
  return (
    <div
      data-testid="cutscene-overlay"
      onContextMenu={(e) => e.preventDefault()}
      className="fixed inset-0 z-30 pointer-events-auto flex flex-col justify-between select-none"
    >
      {/* Top letterbox bar */}
      <div className="bg-black border-b border-stone-800/80 px-4 py-3 sm:px-8 sm:py-4 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold tracking-wider text-amber-400 uppercase truncate">
            {cutscene.title}
          </div>
          <div className="text-xs text-stone-400 font-mono-num">
            Escena {cutscene.shotIdx + 1}/{cutscene.totalShots}
          </div>
        </div>

        <button
          type="button"
          data-testid="skip-cutscene-btn"
          onClick={onSkip}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 border border-amber-500/60 text-amber-300 text-xs sm:text-sm font-semibold cursor-pointer shrink-0"
        >
          <FastForward className="w-4 h-4" />
          <span>Saltar cinemática [Espacio]</span>
        </button>
      </div>

      {/* Center clear viewport for 3D camera choreography */}
      <div className="flex-1 pointer-events-none" />

      {/* Bottom letterbox bar with speaker and subtitle */}
      <div className="bg-black border-t border-stone-800/80 px-4 py-4 sm:px-8 sm:py-6 flex justify-center">
        <div className="w-full max-w-3xl bg-stone-950/90 border border-stone-800 rounded-xl px-4 py-3 sm:px-6 sm:py-4 text-center space-y-1">
          <div className="text-xs font-bold tracking-wide text-amber-400 uppercase">
            {cutscene.speaker}
          </div>
          <p className="text-sm sm:text-base text-stone-100 leading-relaxed font-medium">
            {cutscene.subtitle}
          </p>
        </div>
      </div>
    </div>
  );
};
