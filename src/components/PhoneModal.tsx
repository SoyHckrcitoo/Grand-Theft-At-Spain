import React, { useState } from 'react';
import {
  Car,
  CheckCircle2,
  Clock,
  Compass,
  Flag,
  Mail,
  Newspaper,
  Package,
  Save,
  Shield,
  Smartphone,
  X,
} from 'lucide-react';
import {
  InventoryItem,
  MissionDef,
  MissionProgress,
  PhoneMessage,
  PlayableRegionId,
  SaveData,
  VehicleKind,
  WeatherType,
} from '../types/game';
import { COLLECTIBLES_MADRID, REGION_LABELS, STREET_RACES } from '../game/worldData';
import { formatTimeOfDay } from '../game/physics';

interface PhoneModalProps {
  currentRegion: PlayableRegionId;
  save: SaveData;
  messages: PhoneMessage[];
  missions: MissionDef[];
  missionProgress: Record<string, MissionProgress>;
  inventory: InventoryItem[];
  onClose: () => void;
  onAcceptMission: (missionId: string) => void;
  onSetGps: (x: number, z: number, label: string) => void;
  onUseItem: (itemId: string) => void;
  onStartRace: (raceId: string) => void;
  onStartTaxiJob: () => void;
  onSummonVehicle: (kind: VehicleKind, color: string) => void;
  onSaveGame: () => void;
  onSetWeather: (w: WeatherType) => void;
  onSetTime: (hour: number) => void;
}

export const PhoneModal: React.FC<PhoneModalProps> = ({
  currentRegion,
  save,
  messages,
  missions,
  missionProgress,
  inventory,
  onClose,
  onAcceptMission,
  onSetGps,
  onUseItem,
  onStartRace,
  onStartTaxiJob,
  onSummonVehicle,
  onSaveGame,
  onSetWeather,
  onSetTime,
}) => {
  const [tab, setTab] = useState<'misiones' | 'actividades' | 'mensajes' | 'reputacion' | 'mochila' | 'entorno'>('misiones');

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-stone-950/70 p-4 pointer-events-auto">
      <div className="w-full max-w-lg rounded-2xl bg-stone-900 border-2 border-stone-700 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Phone Top Header */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-stone-950 border-b border-stone-800">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-amber-400" />
            <span className="font-display text-lg font-bold tracking-wide text-stone-100">
              iSol · Mateo Navarro
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono-num text-xs text-stone-400">
              {formatTimeOfDay(save.timeOfDay)}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar teléfono"
              className="p-1.5 rounded-lg hover:bg-stone-800 text-stone-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 p-2 bg-stone-950 border-b border-stone-800 text-[11px]">
          {[
            { id: 'misiones', label: 'Misiones', icon: Compass },
            { id: 'actividades', label: 'Carreras', icon: Flag },
            { id: 'mensajes', label: 'Mensajes', icon: Mail },
            { id: 'reputacion', label: 'Reputación', icon: Shield },
            { id: 'mochila', label: 'Mochila', icon: Package },
            { id: 'entorno', label: 'Ajustes', icon: Clock },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                data-testid={`phone-tab-${t.id}`}
                onClick={() => setTab(t.id as typeof tab)}
                className={`flex items-center justify-center gap-1 py-2 rounded-lg font-medium cursor-pointer transition-colors ${
                  active
                    ? 'bg-amber-500 text-stone-950 font-semibold'
                    : 'text-stone-300 hover:bg-stone-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {tab === 'misiones' &&
            missions.map((m) => {
              const prog = missionProgress[m.id];
              const status = prog?.status || 'locked';
              return (
                <div
                  key={m.id}
                  className="p-3.5 rounded-xl bg-stone-950/75 border border-stone-800 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs text-stone-400">
                        Capítulo {m.chapter} · {REGION_LABELS[m.region]} · {m.giverName}
                      </div>
                      <h3 className="font-semibold text-stone-100">{m.title}</h3>
                    </div>
                    <span className="font-mono-num text-xs font-bold text-emerald-400">
                      +{m.rewardMoney} €
                    </span>
                  </div>
                  <p className="text-xs text-stone-300 leading-relaxed">{m.summary}</p>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs text-stone-400">
                      {status === 'completed'
                        ? 'Completada'
                        : status === 'active'
                        ? 'En curso'
                        : status === 'available'
                        ? 'Disponible'
                        : 'Bloqueada'}
                    </span>
                    {status === 'available' && (
                      <button
                        type="button"
                        onClick={() => onAcceptMission(m.id)}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold cursor-pointer"
                      >
                        Iniciar Misión
                      </button>
                    )}
                    {status === 'active' && m.objectives[prog.currentObjectiveIndex]?.targetX !== undefined && (
                      <button
                        type="button"
                        onClick={() => {
                          const obj = m.objectives[prog.currentObjectiveIndex];
                          if (obj.targetX !== undefined && obj.targetZ !== undefined) {
                            onSetGps(obj.targetX, obj.targetZ, m.title);
                            onClose();
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-amber-300 text-xs font-semibold cursor-pointer"
                      >
                        Marcar GPS
                      </button>
                    )}
                    {status === 'completed' && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    )}
                  </div>
                </div>
              );
            })}

          {tab === 'actividades' && (
            <div className="space-y-4">
              {/* Taxi / Reparto */}
              <div className="p-3.5 rounded-xl bg-stone-950/75 border border-stone-800 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs text-amber-400 font-semibold">
                      {REGION_LABELS[currentRegion]}
                    </div>
                    <h3 className="font-semibold text-stone-100">Servicio Rápido de Taxi</h3>
                  </div>
                  <span className="font-mono-num text-xs font-bold text-emerald-400">+95 €</span>
                </div>
                <p className="text-xs text-stone-300">
                  Recoge pasajeros o paquetes en tu zona actual y llévalos al destino marcado.
                </p>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs text-stone-400">
                    Completados: {save.stats.taxiJobsCompleted}
                  </span>
                  <button
                    type="button"
                    data-testid="start-taxi-job"
                    onClick={onStartTaxiJob}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Iniciar Servicio
                  </button>
                </div>
              </div>

              {/* Street Races */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-stone-400">
                  Carreras Callejeras ({save.stats.racesWon} victorias)
                </div>
                {STREET_RACES.map((race) => {
                  const best = save.bestRaceTimes[race.id];
                  return (
                    <div
                      key={race.id}
                      className="p-3.5 rounded-xl bg-stone-950/75 border border-stone-800 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs text-stone-400">
                            {REGION_LABELS[race.region]} · Meta {race.targetTimeSec}s
                          </div>
                          <h4 className="font-semibold text-stone-100">{race.title}</h4>
                        </div>
                        <span className="font-mono-num text-xs font-bold text-emerald-400">
                          +{race.rewardMoney} €
                        </span>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <span className="font-mono-num text-xs text-stone-400">
                          {best ? `Récord: ${best.toFixed(1)}s` : 'Sin marca aún'}
                        </span>
                        <button
                          type="button"
                          data-testid={`start-race-${race.id}`}
                          onClick={() => onStartRace(race.id)}
                          className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold cursor-pointer"
                        >
                          {race.region === currentRegion ? 'Iniciar Carrera' : 'Viajar y Correr'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Mateo's Garage */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-stone-400 flex items-center gap-1.5">
                  <Car className="w-3.5 h-3.5" />
                  <span>Garaje de Mateo ({save.savedVehicles.length})</span>
                </div>
                {save.savedVehicles.length === 0 ? (
                  <div className="p-3 rounded-xl bg-stone-950/60 border border-stone-800 text-xs text-stone-400">
                    Compra vehículos en el Taller Hermanos García para entregarlos en tu ubicación actual.
                  </div>
                ) : (
                  save.savedVehicles.map((v, idx) => (
                    <div
                      key={`${v.kind}_${idx}`}
                      className="p-3 rounded-xl bg-stone-950/75 border border-stone-800 flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-white/40"
                          style={{ backgroundColor: v.color }}
                        />
                        <span className="text-xs font-semibold text-stone-100">{v.label}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSummonVehicle(v.kind, v.color)}
                        className="px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-amber-300 text-xs font-semibold cursor-pointer"
                      >
                        Entregar aquí
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'mensajes' &&
            messages.map((msg) => (
              <div
                key={msg.id}
                className="p-3.5 rounded-xl bg-stone-950/75 border border-stone-800 space-y-1"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-amber-400">{msg.sender}</span>
                  <span className="font-mono-num text-stone-400">{msg.time}</span>
                </div>
                <p className="text-xs text-stone-200 leading-relaxed">{msg.text}</p>
              </div>
            ))}

          {tab === 'reputacion' && (
            <div data-testid="phone-reputation-panel" className="space-y-3">
              <div className="p-3.5 rounded-xl bg-stone-950/80 border border-stone-800 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-stone-400">Estado en {REGION_LABELS[currentRegion]}</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                      save.reputation.recognisedByPublic
                        ? 'bg-red-950/80 border border-red-500/60 text-red-300'
                        : save.reputation.honor >= 30
                        ? 'bg-emerald-950/80 border border-emerald-500/60 text-emerald-300'
                        : 'bg-stone-800 text-stone-200'
                    }`}
                  >
                    {save.reputation.recognisedByPublic
                      ? 'Reconocido (+20% tiendas)'
                      : save.reputation.honor >= 30
                      ? 'Respetado (-15% tiendas)'
                      : 'Anónimo'}
                  </span>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-stone-300">Honor</span>
                    <span className="font-mono-num font-bold text-amber-400">{save.reputation.honor}</span>
                  </div>
                  <div className="h-2 rounded bg-stone-800 overflow-hidden">
                    <div
                      className="h-full bg-amber-400"
                      style={{ width: `${Math.max(0, Math.min(100, ((save.reputation.honor + 100) / 200) * 100))}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-stone-300">Notoriedad pública</span>
                    <span className="font-mono-num font-bold text-red-400">{save.reputation.notoriety}/100</span>
                  </div>
                  <div className="h-2 rounded bg-stone-800 overflow-hidden">
                    <div
                      className="h-full bg-red-500"
                      style={{ width: `${Math.max(0, Math.min(100, save.reputation.notoriety))}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1 text-center text-xs">
                  <div className="p-2 rounded-lg bg-stone-900 border border-stone-800">
                    <div className="text-stone-400 text-[10px]">Prólogo Banco</div>
                    <div className="font-semibold text-stone-100 capitalize mt-0.5">{save.reputation.bankHeistOutcome}</div>
                  </div>
                  <div className="p-2 rounded-lg bg-stone-900 border border-stone-800">
                    <div className="text-stone-400 text-[10px]">Delitos</div>
                    <div className="font-mono-num font-bold text-red-300 mt-0.5">{save.reputation.crimesCommitted}</div>
                  </div>
                  <div className="p-2 rounded-lg bg-stone-900 border border-stone-800">
                    <div className="text-stone-400 text-[10px]">Buenas obras</div>
                    <div className="font-mono-num font-bold text-emerald-300 mt-0.5">{save.reputation.goodDeeds}</div>
                  </div>
                </div>
              </div>

              {save.reputation.killedFamousPeople.length > 0 && (
                <div className="p-3.5 rounded-xl bg-red-950/35 border border-red-700/50 space-y-1.5">
                  <div className="text-xs font-bold text-red-300">Celebridades afectadas en tu historial</div>
                  <div className="flex flex-wrap gap-1.5">
                    {save.reputation.killedFamousPeople.map((person) => (
                      <span key={person} className="px-2 py-0.5 rounded bg-red-900/60 text-xs text-red-100">
                        {person}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="p-3.5 rounded-xl bg-stone-950/80 border border-stone-800 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                  <Newspaper className="w-3.5 h-3.5" />
                  <span>Diario de España · Titulares recientes</span>
                </div>
                {save.reputation.newsHeadlines.length === 0 ? (
                  <p className="text-xs text-stone-400">
                    Sin titulares sobre ti por ahora. Tus acciones en la calle escribirán la prensa.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {save.reputation.newsHeadlines.map((headline, idx) => (
                      <div key={idx} className="text-xs text-stone-200 border-l-2 border-amber-500/70 pl-2.5 py-0.5">
                        {headline}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'mochila' && (
            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-stone-950/75 border border-stone-800 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-stone-400">Atuendo actual</div>
                  <div className="font-semibold text-stone-100 mt-0.5">{save.player.outfitName}</div>
                </div>
                <div>
                  <div className="text-stone-400">Coleccionables</div>
                  <div className="font-mono-num font-semibold text-amber-400 mt-0.5">
                    {save.collectedIds.length} / {COLLECTIBLES_MADRID.length}
                  </div>
                </div>
                <div>
                  <div className="text-stone-400">Misiones completadas</div>
                  <div className="font-mono-num font-semibold text-stone-100 mt-0.5">
                    {save.stats.missionsCompleted}
                  </div>
                </div>
                <div>
                  <div className="text-stone-400">Distancia recorrida</div>
                  <div className="font-mono-num font-semibold text-stone-100 mt-0.5">
                    {Math.round(save.stats.distanceWalked + save.stats.distanceDriven)} m
                  </div>
                </div>
              </div>

              {inventory.length === 0 ? (
                <div className="text-xs text-stone-400 text-center py-4">
                  Tu mochila está vacía. Visita el Bar El Castizo o el Chiringuito para comprar comida.
                </div>
              ) : (
                inventory.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl bg-stone-950/75 border border-stone-800 flex items-center justify-between"
                  >
                    <div>
                      <div className="text-sm font-medium text-stone-100">
                        {item.name} ×{item.quantity}
                      </div>
                      {item.healthRestore && (
                        <div className="text-xs text-emerald-400">+{item.healthRestore} Salud</div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onUseItem(item.id)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                    >
                      Usar
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'entorno' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-stone-950/75 border border-stone-800 space-y-2">
                <div className="text-xs font-semibold text-stone-300">
                  Hora del día en {REGION_LABELS[currentRegion]}
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { label: 'Amanecer', h: 7.2 },
                    { label: 'Mediodía', h: 14.0 },
                    { label: 'Tarde', h: 19.2 },
                    { label: 'Noche', h: 22.5 },
                  ].map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => onSetTime(p.h)}
                      className="py-1.5 px-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-xs text-stone-100 cursor-pointer"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-stone-950/75 border border-stone-800 space-y-2">
                <div className="text-xs font-semibold text-stone-300">Meteorología</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['despejado', 'nublado', 'lluvia', 'niebla', 'tormenta'] as WeatherType[]).map(
                    (w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => onSetWeather(w)}
                        className={`py-1.5 px-2 rounded-lg text-xs capitalize cursor-pointer ${
                          save.weather === w
                            ? 'bg-amber-500 text-stone-950 font-semibold'
                            : 'bg-stone-800 hover:bg-stone-700 text-stone-100'
                        }`}
                      >
                        {w}
                      </button>
                    ),
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={onSaveGame}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                Guardar Partida Ahora
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
