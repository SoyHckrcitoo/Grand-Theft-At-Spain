import React from 'react';
import { Play, RotateCcw, SlidersHorizontal } from 'lucide-react';

interface TitleScreenProps {
  hasSave: boolean;
  onNewGame: () => void;
  onContinue: () => void;
  onOpenSettings: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  hasSave,
  onNewGame,
  onContinue,
  onOpenSettings,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between pointer-events-auto bg-gradient-to-r from-stone-950/90 via-stone-950/55 to-transparent p-8 md:p-14">
      {/* Top subtle emblem header */}
      <div className="flex items-center gap-3">
        <svg
          width="36"
          height="36"
          viewBox="0 0 36 36"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <rect x="2" y="2" width="32" height="32" rx="6" fill="#1c1917" stroke="#f59e0b" strokeWidth="2" />
          <path d="M9 12H27V15H9V12Z" fill="#dc2626" />
          <path d="M9 15H27V21H9V15Z" fill="#f59e0b" />
          <path d="M9 21H27V24H9V21Z" fill="#dc2626" />
          <circle cx="18" cy="18" r="2.2" fill="#1c1917" />
        </svg>
        <span className="text-sm font-medium tracking-wider text-amber-400">
          MADRID CENTRO · KILÓMETRO CERO
        </span>
      </div>

      {/* Main Title Lockup & Menu Actions */}
      <div className="max-w-xl my-auto">
        <h1 className="font-display text-6xl sm:text-7xl md:text-8xl font-extrabold tracking-tight leading-[0.92] text-stone-50 hud-text-stroke">
          GRAND THEFT AUTO
          <span className="block text-amber-400 mt-1">ESPAÑA</span>
        </h1>

        <p className="mt-5 text-base sm:text-lg text-stone-200 max-w-md leading-relaxed">
          Mundo abierto 3D en tercera persona. Recorre la Puerta del Sol, Gran Vía y Atocha,
          conduce vehículos, entra en locales y forja tu historia.
        </p>

        <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onNewGame}
            className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-base transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
          >
            <Play className="w-5 h-5 fill-current" />
            Nueva Partida
          </button>

          {hasSave && (
            <button
              type="button"
              onClick={onContinue}
              className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-600 text-stone-100 font-semibold text-base transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
              Continuar
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-lg bg-stone-900/90 hover:bg-stone-800 border border-stone-700 text-stone-200 font-medium text-base transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-4 h-4" />
            Configuración
          </button>
        </div>
      </div>

      {/* Bottom single-line control hint */}
      <div className="text-xs sm:text-sm text-stone-300 tracking-wide">
        WASD Moverse · Ratón Cámara · Shift Correr · Espacio Saltar · E Vehículo / Interactuar · M Mapa · T Móvil · Esc Pausa
      </div>
    </div>
  );
};
