import React, { useState } from 'react';
import { Play, Save, SlidersHorizontal, X } from 'lucide-react';
import { GameSettings, GraphicsQuality } from '../types/game';

interface PauseSettingsModalProps {
  mode: 'pause' | 'settings_only';
  settings: GameSettings;
  onUpdateSettings: (next: GameSettings) => void;
  onResume: () => void;
  onSaveGame: () => void;
  onReturnTitle: () => void;
}

export const PauseSettingsModal: React.FC<PauseSettingsModalProps> = ({
  mode,
  settings,
  onUpdateSettings,
  onResume,
  onSaveGame,
  onReturnTitle,
}) => {
  const [savedFlag, setSavedFlag] = useState(false);

  const handleSave = () => {
    onSaveGame();
    setSavedFlag(true);
    setTimeout(() => setSavedFlag(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/80 p-4 pointer-events-auto">
      <div className="w-full max-w-lg rounded-2xl bg-stone-900 border border-stone-700 overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 bg-stone-950 border-b border-stone-800">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-5 h-5 text-amber-400" />
            <h2 className="font-display text-2xl font-bold text-stone-100">
              {mode === 'pause' ? 'Pausa y Configuración' : 'Configuración del Juego'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onResume}
            aria-label="Cerrar pausa"
            className="p-1.5 rounded-lg hover:bg-stone-800 text-stone-300 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[65vh] overflow-y-auto text-sm">
          {/* Graphics Quality */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-stone-300">Calidad gráfica</label>
            <div className="grid grid-cols-4 gap-2">
              {(['bajo', 'medio', 'alto', 'ultra'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, quality: q })}
                  className={`py-2 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                    settings.quality === q
                      ? 'bg-amber-500 text-stone-950'
                      : 'bg-stone-950 border border-stone-700 text-stone-300 hover:bg-stone-800'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {/* Camera Sensitivity */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-stone-300">
              <span>Sensibilidad de cámara</span>
              <span className="font-mono-num">{settings.mouseSensitivity.toFixed(1)}×</span>
            </div>
            <input
              type="range"
              min="0.4"
              max="2.2"
              step="0.1"
              value={settings.mouseSensitivity}
              onChange={(e) =>
                onUpdateSettings({ ...settings, mouseSensitivity: parseFloat(e.target.value) })
              }
              className="w-full accent-amber-500"
            />
          </div>

          {/* Camera Distance */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-stone-300">
              <span>Distancia de cámara</span>
              <span className="font-mono-num">{settings.cameraDistance.toFixed(1)} m</span>
            </div>
            <input
              type="range"
              min="5"
              max="12"
              step="0.5"
              value={settings.cameraDistance}
              onChange={(e) =>
                onUpdateSettings({ ...settings, cameraDistance: parseFloat(e.target.value) })
              }
              className="w-full accent-amber-500"
            />
          </div>

          {/* Volumes */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-stone-300">
                <span>Volumen general</span>
                <span className="font-mono-num">{Math.round(settings.masterVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={settings.masterVolume}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, masterVolume: parseFloat(e.target.value) })
                }
                className="w-full accent-amber-500"
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-stone-300">
                <span>Volumen de radio</span>
                <span className="font-mono-num">{Math.round(settings.radioVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={settings.radioVolume}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, radioVolume: parseFloat(e.target.value) })
                }
                className="w-full accent-amber-500"
              />
            </div>
          </div>

          {/* Toggles */}
          <div className="space-y-2.5 pt-2 border-t border-stone-800">
            <label className="flex items-center justify-between text-xs text-stone-200 cursor-pointer">
              <span>Mostrar controles táctiles (móvil / tablet)</span>
              <input
                type="checkbox"
                checked={settings.showMobileControls}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, showMobileControls: e.target.checked })
                }
                className="w-4 h-4 accent-amber-500"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-stone-200 cursor-pointer">
              <span>Invertir eje vertical de cámara</span>
              <input
                type="checkbox"
                checked={settings.invertY}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, invertY: e.target.checked })
                }
                className="w-4 h-4 accent-amber-500"
              />
            </label>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-stone-950 border-t border-stone-800 flex flex-wrap items-center justify-between gap-2.5">
          {mode === 'pause' ? (
            <>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSave}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savedFlag ? '¡Guardado!' : 'Guardar'}
                </button>
                <button
                  type="button"
                  onClick={onReturnTitle}
                  className="px-4 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-medium cursor-pointer"
                >
                  Volver al Título
                </button>
              </div>
              <button
                type="button"
                onClick={onResume}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Reanudar
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onResume}
              className="ml-auto px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold cursor-pointer"
            >
              Guardar y Cerrar
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
