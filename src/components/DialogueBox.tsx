import React from 'react';
import { MissionDef } from '../types/game';

interface DialogueBoxProps {
  speaker: string;
  role: string;
  lines: string[];
  missionToOffer?: MissionDef;
  onAcceptMission: (missionId: string) => void;
  onClose: () => void;
}

export const DialogueBox: React.FC<DialogueBoxProps> = ({
  speaker,
  role,
  lines,
  missionToOffer,
  onAcceptMission,
  onClose,
}) => {
  return (
    <div className="fixed inset-x-0 bottom-8 z-40 flex justify-center px-4 pointer-events-none">
      <div className="pointer-events-auto w-full max-w-2xl rounded-2xl bg-stone-950/95 border border-amber-500/60 p-5 shadow-2xl space-y-3">
        <div>
          <div className="text-xs font-semibold text-amber-400">{role}</div>
          <h3 className="font-display text-2xl font-bold text-stone-100">{speaker}</h3>
        </div>

        <div className="space-y-1.5 text-sm text-stone-200 leading-relaxed">
          {lines.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>

        {missionToOffer && (
          <div className="p-3 rounded-xl bg-stone-900 border border-stone-700 space-y-1">
            <div className="flex items-center justify-between gap-3">
              <span className="font-semibold text-sm text-amber-300">{missionToOffer.title}</span>
              <span className="font-mono-num text-xs font-bold text-emerald-400">
                Recompensa: {missionToOffer.rewardMoney} €
              </span>
            </div>
            <p className="text-xs text-stone-300">{missionToOffer.summary}</p>
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-1">
          {missionToOffer && (
            <button
              type="button"
              onClick={() => onAcceptMission(missionToOffer.id)}
              className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-sm cursor-pointer"
            >
              Aceptar Misión
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 font-medium text-sm cursor-pointer"
          >
            {missionToOffer ? 'Ahora no' : 'Cerrar'}
          </button>
        </div>
      </div>
    </div>
  );
};
