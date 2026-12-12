import React, { useState } from 'react';
import { Compass, MapPin, Navigation, X } from 'lucide-react';
import {
  COLLECTIBLES_MADRID,
  DISTRICT_LABELS,
  INTERIOR_PORTALS,
  REGION_EXITS,
  REGION_LABELS,
  ROAD_X_CENTERS,
  ROAD_Z_CENTERS,
  SPAIN_REGIONS,
  WORLD_HALF_EXTENT,
  getBuildingsForRegion,
} from '../game/worldData';
import { DistrictId, PlayableRegionId, RegionId } from '../types/game';

interface MapModalProps {
  currentRegion: PlayableRegionId;
  playerX: number;
  playerZ: number;
  gpsTarget: { x: number; z: number; label: string } | null;
  discoveredDistricts: DistrictId[];
  collectedIds: string[];
  onSetGps: (x: number, z: number, label: string) => void;
  onClearGps: () => void;
  onTravelRegion: (region: PlayableRegionId) => void;
  onClose: () => void;
}

export const MapModal: React.FC<MapModalProps> = ({
  currentRegion,
  playerX,
  playerZ,
  gpsTarget,
  discoveredDistricts,
  collectedIds,
  onSetGps,
  onClearGps,
  onTravelRegion,
  onClose,
}) => {
  const [view, setView] = useState<'region' | 'espana'>('region');
  const [selectedRegion, setSelectedRegion] = useState<RegionId>(currentRegion);

  const handleRegionClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const nz = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    const wx = Math.round(nx * WORLD_HALF_EXTENT);
    const wz = Math.round(nz * WORLD_HALF_EXTENT);
    onSetGps(wx, wz, `Destino (${wx}, ${wz})`);
  };

  const activeRegion = SPAIN_REGIONS.find((r) => r.id === selectedRegion) || SPAIN_REGIONS[0];
  const buildings = getBuildingsForRegion(currentRegion);
  const portals = INTERIOR_PORTALS.filter((p) => p.region === currentRegion);
  const collectibles = COLLECTIBLES_MADRID.filter((c) => c.region === currentRegion);
  const exits = REGION_EXITS.filter((e) => e.fromRegion === currentRegion);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-stone-950/80 p-4 pointer-events-auto">
      <div className="w-full max-w-4xl rounded-2xl bg-stone-900 border border-stone-700 overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-stone-950 border-b border-stone-800">
          <div className="flex items-center gap-4">
            <h2 className="font-display text-2xl font-bold text-stone-100">
              Mapa y Navegación GPS
            </h2>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-stone-900 border border-stone-800">
              <button
                type="button"
                onClick={() => setView('region')}
                className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                  view === 'region' ? 'bg-amber-500 text-stone-950' : 'text-stone-300 hover:text-white'
                }`}
              >
                {REGION_LABELS[currentRegion]}
              </button>
              <button
                type="button"
                onClick={() => setView('espana')}
                className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                  view === 'espana' ? 'bg-amber-500 text-stone-950' : 'text-stone-300 hover:text-white'
                }`}
              >
                Regiones de España
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar mapa"
            className="p-2 rounded-lg hover:bg-stone-800 text-stone-300 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {view === 'region' ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-0 flex-1 overflow-hidden">
            {/* Interactive Regional SVG Map */}
            <div className="md:col-span-2 bg-stone-950 p-4 flex items-center justify-center">
              <svg
                viewBox={`${-WORLD_HALF_EXTENT} ${-WORLD_HALF_EXTENT} ${WORLD_HALF_EXTENT * 2} ${WORLD_HALF_EXTENT * 2}`}
                onClick={handleRegionClick}
                className="w-full max-w-[460px] aspect-square rounded-xl border border-stone-800 bg-stone-900 cursor-crosshair"
              >
                {currentRegion === 'guadarrama' && (
                  <rect
                    x={-WORLD_HALF_EXTENT}
                    y={-WORLD_HALF_EXTENT}
                    width={WORLD_HALF_EXTENT * 2}
                    height={WORLD_HALF_EXTENT * 2}
                    fill="#16261a"
                  />
                )}

                {currentRegion === 'sevilla' && (
                  <>
                    <rect
                      x={-WORLD_HALF_EXTENT}
                      y={-WORLD_HALF_EXTENT}
                      width={WORLD_HALF_EXTENT * 2}
                      height={WORLD_HALF_EXTENT * 2}
                      fill="#261f18"
                    />
                    <rect
                      x={-46}
                      y={-WORLD_HALF_EXTENT}
                      width={14}
                      height={WORLD_HALF_EXTENT * 2}
                      fill="#0e7490"
                    />
                    <path d="M 10,28 A 14,14 0 0,0 38,28 Z" fill="#0284c7" />
                  </>
                )}

                {currentRegion === 'valencia' && (
                  <>
                    <rect
                      x={-WORLD_HALF_EXTENT}
                      y={-12}
                      width={WORLD_HALF_EXTENT * 2}
                      height={16}
                      fill="#2e4f28"
                    />
                    <rect x={19} y={-6} width={46} height={36} fill="#0284c7" />
                    <rect
                      x={-WORLD_HALF_EXTENT}
                      y={37}
                      width={WORLD_HALF_EXTENT * 2}
                      height={15}
                      fill="#856d47"
                    />
                    <rect
                      x={-WORLD_HALF_EXTENT}
                      y={52}
                      width={WORLD_HALF_EXTENT * 2}
                      height={76}
                      fill="#0c4a6e"
                    />
                    <rect x={-7} y={49} width={14} height={22} fill="#78716c" />
                  </>
                )}

                {currentRegion === 'barcelona' && (
                  <>
                    <rect
                      x={-WORLD_HALF_EXTENT}
                      y={14}
                      width={WORLD_HALF_EXTENT * 2}
                      height={20}
                      fill="#856d47"
                    />
                    <rect
                      x={-WORLD_HALF_EXTENT}
                      y={34}
                      width={WORLD_HALF_EXTENT * 2}
                      height={94}
                      fill="#0c4a6e"
                    />
                    <rect x={10} y={32} width={16} height={36} fill="#78716c" />
                  </>
                )}

                {/* Roads */}
                {currentRegion === 'madrid' && (
                  <>
                    {ROAD_Z_CENTERS.map((rz) => (
                      <rect
                        key={`rz_${rz}`}
                        x={-WORLD_HALF_EXTENT}
                        y={rz - 6}
                        width={WORLD_HALF_EXTENT * 2}
                        height={12}
                        fill="#27272a"
                      />
                    ))}
                    {ROAD_X_CENTERS.map((rx) => (
                      <rect
                        key={`rx_${rx}`}
                        x={rx - 6}
                        y={-WORLD_HALF_EXTENT}
                        width={12}
                        height={WORLD_HALF_EXTENT * 2}
                        fill="#27272a"
                      />
                    ))}
                    <circle cx={0} cy={0} r={18} fill="#3f3f46" />
                  </>
                )}

                {currentRegion === 'barcelona' && (
                  <>
                    {[-48, -2].map((rz) => (
                      <rect
                        key={`bcn_rz_${rz}`}
                        x={-WORLD_HALF_EXTENT}
                        y={rz - 6}
                        width={WORLD_HALF_EXTENT * 2}
                        height={12}
                        fill="#27272a"
                      />
                    ))}
                    {[-85, 0, 85].map((rx) => (
                      <rect
                        key={`bcn_rx_${rx}`}
                        x={rx - 6}
                        y={-WORLD_HALF_EXTENT}
                        width={12}
                        height={142}
                        fill="#27272a"
                      />
                    ))}
                  </>
                )}

                {currentRegion === 'sevilla' && (
                  <>
                    {[-46, 0].map((rz) => (
                      <rect
                        key={`sev_rz_${rz}`}
                        x={-WORLD_HALF_EXTENT}
                        y={rz - 6}
                        width={WORLD_HALF_EXTENT * 2}
                        height={12}
                        fill="#27272a"
                      />
                    ))}
                    {[-72, 10, 55].map((rx) => (
                      <rect
                        key={`sev_rx_${rx}`}
                        x={rx - 6}
                        y={-WORLD_HALF_EXTENT}
                        width={12}
                        height={WORLD_HALF_EXTENT * 2}
                        fill="#27272a"
                      />
                    ))}
                  </>
                )}

                {currentRegion === 'valencia' && (
                  <>
                    {[-50, 34].map((rz) => (
                      <rect
                        key={`val_rz_${rz}`}
                        x={-WORLD_HALF_EXTENT}
                        y={rz - 6}
                        width={WORLD_HALF_EXTENT * 2}
                        height={12}
                        fill="#27272a"
                      />
                    ))}
                    {[-45, 0, 45].map((rx) => (
                      <rect
                        key={`val_rx_${rx}`}
                        x={rx - 6}
                        y={-WORLD_HALF_EXTENT}
                        width={12}
                        height={166}
                        fill="#27272a"
                      />
                    ))}
                  </>
                )}

                {currentRegion === 'guadarrama' && (
                  <>
                    {[-50, 0, 45].map((rz) => (
                      <rect
                        key={`gua_rz_${rz}`}
                        x={-WORLD_HALF_EXTENT}
                        y={rz - 5.5}
                        width={WORLD_HALF_EXTENT * 2}
                        height={11}
                        fill="#27272a"
                      />
                    ))}
                    {[-50, 0, 45].map((rx) => (
                      <rect
                        key={`gua_rx_${rx}`}
                        x={rx - 5.5}
                        y={-WORLD_HALF_EXTENT}
                        width={11}
                        height={WORLD_HALF_EXTENT * 2}
                        fill="#27272a"
                      />
                    ))}
                  </>
                )}

                {/* Buildings */}
                {buildings.map((b) => (
                  <rect
                    key={b.id}
                    x={b.x - b.width / 2}
                    y={b.z - b.depth / 2}
                    width={b.width}
                    height={b.depth}
                    fill={b.district === 'retiro' ? '#365314' : '#57534e'}
                    stroke="#78716c"
                    strokeWidth={0.8}
                  />
                ))}

                {/* Interiors */}
                {portals.map((p) => (
                  <circle
                    key={p.id}
                    cx={p.doorX}
                    cy={p.doorZ}
                    r={3.2}
                    fill="#f59e0b"
                  />
                ))}

                {/* Highway exits */}
                {exits.map((ex) => (
                  <rect
                    key={ex.id}
                    x={ex.x - 4}
                    y={ex.z - 4}
                    width={8}
                    height={8}
                    fill="#10b981"
                    stroke="#ecfdf5"
                    strokeWidth={1}
                  />
                ))}

                {/* Collectibles */}
                {collectibles.map((c) =>
                  collectedIds.includes(c.id) ? null : (
                    <circle key={c.id} cx={c.x} cy={c.z} r={2.2} fill="#38bdf8" />
                  ),
                )}

                {/* GPS Pin */}
                {gpsTarget && (
                  <g transform={`translate(${gpsTarget.x}, ${gpsTarget.z})`}>
                    <circle r={5.5} fill="#facc15" stroke="#1c1917" strokeWidth={1.5} />
                  </g>
                )}

                {/* Player Arrow */}
                <g transform={`translate(${playerX}, ${playerZ})`}>
                  <circle r={4.5} fill="#22c55e" stroke="#ffffff" strokeWidth={1.5} />
                </g>
              </svg>
            </div>

            {/* Sidebar: Districts & Quick GPS */}
            <div className="p-4 border-t md:border-t-0 md:border-l border-stone-800 overflow-y-auto space-y-4">
              <div>
                <div className="text-xs font-semibold text-stone-400">
                  Haz clic en el mapa para fijar ruta GPS
                </div>
                {gpsTarget && (
                  <div className="mt-2 p-2.5 rounded-lg bg-stone-950 border border-amber-500/50 flex items-center justify-between gap-2">
                    <div className="text-xs text-amber-300 truncate">{gpsTarget.label}</div>
                    <button
                      type="button"
                      onClick={onClearGps}
                      className="text-xs text-stone-400 hover:text-white cursor-pointer"
                    >
                      Quitar
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-stone-400">Establecimientos</div>
                {portals.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSetGps(p.doorX, p.doorZ, p.name)}
                    className="w-full text-left px-3 py-2 rounded-lg bg-stone-950 hover:bg-stone-800 border border-stone-800 flex items-center justify-between text-xs cursor-pointer"
                  >
                    <span className="text-stone-200 font-medium">{p.name}</span>
                    <Navigation className="w-3.5 h-3.5 text-amber-400" />
                  </button>
                ))}
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-stone-400">Conexiones por Carretera</div>
                {exits.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => onSetGps(ex.x, ex.z, ex.label)}
                    className="w-full text-left px-3 py-2 rounded-lg bg-stone-950 hover:bg-stone-800 border border-emerald-800/60 flex items-center justify-between text-xs cursor-pointer"
                  >
                    <span className="text-emerald-300 font-medium truncate pr-2">{ex.label}</span>
                    <Compass className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  </button>
                ))}
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-stone-400">
                  Zonas descubiertas ({discoveredDistricts.length}/{Object.keys(DISTRICT_LABELS).length})
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  {(Object.keys(DISTRICT_LABELS) as DistrictId[]).map((d) => {
                    const known = discoveredDistricts.includes(d);
                    return (
                      <div
                        key={d}
                        className={`px-2.5 py-1.5 rounded border ${
                          known
                            ? 'bg-stone-950 border-stone-700 text-stone-200'
                            : 'bg-stone-950/40 border-stone-800/60 text-stone-500'
                        }`}
                      >
                        {known ? DISTRICT_LABELS[d] : 'Sin explorar'}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-0 flex-1 overflow-hidden">
            {/* Stylized Iberian Peninsula Regional Map */}
            <div className="md:col-span-2 bg-stone-950 p-6 flex items-center justify-center relative">
              <div className="relative w-full max-w-[460px] aspect-[4/3] rounded-xl border border-stone-800 bg-sky-950/40 overflow-hidden">
                {/* Stylized Iberian landmass SVG */}
                <svg viewBox="0 0 100 100" className="w-full h-full">
                  <path
                    d="M14,22 L28,16 L54,18 L76,22 L88,30 L80,48 L74,64 L60,78 L42,88 L26,82 L18,64 L16,42 Z"
                    fill="#3a332b"
                    stroke="#78716c"
                    strokeWidth="1"
                  />
                  {/* Highway lines connecting Madrid to Spanish cities */}
                  {SPAIN_REGIONS.filter((r) => r.id !== 'madrid').map((r) => (
                    <line
                      key={`hw_${r.id}`}
                      x1={48}
                      y1={44}
                      x2={r.mapX}
                      y2={r.mapY}
                      stroke={r.status === 'jugable' ? '#f59e0b' : '#78716c'}
                      strokeWidth={r.status === 'jugable' ? '0.9' : '0.6'}
                      strokeDasharray={r.status === 'jugable' ? undefined : '1.5 1.5'}
                    />
                  ))}
                </svg>

                {SPAIN_REGIONS.map((region) => {
                  const active = region.id === selectedRegion;
                  const isHere = region.id === currentRegion;
                  return (
                    <button
                      key={region.id}
                      type="button"
                      data-testid={`region-pin-${region.id}`}
                      onClick={() => setSelectedRegion(region.id)}
                      style={{ left: `${region.mapX}%`, top: `${region.mapY}%` }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                        active
                          ? 'bg-amber-400 text-stone-950 ring-2 ring-white'
                          : isHere
                          ? 'bg-emerald-500 text-stone-950'
                          : region.status === 'jugable'
                          ? 'bg-amber-500 text-stone-950'
                          : 'bg-stone-900/90 border border-stone-600 text-stone-200'
                      }`}
                    >
                      <MapPin className="w-3 h-3" />
                      <span>{region.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Region Detail Panel */}
            <div className="p-5 border-t md:border-t-0 md:border-l border-stone-800 flex flex-col justify-between space-y-4 overflow-y-auto">
              <div className="space-y-4">
                <div>
                  <div className="text-xs font-semibold text-amber-400">
                    {activeRegion.status === 'jugable'
                      ? activeRegion.id === currentRegion
                        ? 'Ubicación actual · Jugable'
                        : 'Región activa jugable'
                      : 'Expansión planificada'}
                  </div>
                  <h3 className="font-display text-3xl font-bold text-stone-100 mt-1">
                    {activeRegion.name}
                  </h3>
                </div>
                <p className="text-sm text-stone-300 leading-relaxed">{activeRegion.summary}</p>
                <div>
                  <div className="text-xs font-semibold text-stone-400 mb-2">Puntos clave</div>
                  <ul className="space-y-1.5 text-sm text-stone-200">
                    {activeRegion.landmarks.map((l) => (
                      <li key={l} className="px-3 py-1.5 rounded-lg bg-stone-950 border border-stone-800">
                        {l}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {activeRegion.status === 'jugable' && (
                <button
                  type="button"
                  data-testid={`travel-${activeRegion.id}`}
                  disabled={activeRegion.id === currentRegion}
                  onClick={() => onTravelRegion(activeRegion.id as PlayableRegionId)}
                  className={`w-full py-2.5 rounded-xl font-bold text-sm cursor-pointer ${
                    activeRegion.id === currentRegion
                      ? 'bg-stone-800 text-stone-400 cursor-default'
                      : 'bg-amber-500 hover:bg-amber-400 text-stone-950'
                  }`}
                >
                  {activeRegion.id === currentRegion ? 'Ya estás en esta región' : 'Viajar a esta región'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
