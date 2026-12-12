import React, { useEffect, useRef } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CarFront,
  Footprints,
  Map as MapIcon,
  Pause,
  Radio,
  Smartphone,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { HudSnapshot } from '../types/game';
import { formatTimeOfDay, getDayPhaseLabel } from '../game/physics';
import {
  COLLECTIBLES_MADRID,
  INTERIOR_PORTALS,
  REGION_EXITS,
  ROAD_X_CENTERS,
  ROAD_Z_CENTERS,
  WORLD_HALF_EXTENT,
  getBuildingsForRegion,
} from '../game/worldData';
import { TouchInputState } from '../game/MadridEngine';

interface GameHUDProps {
  hud: HudSnapshot;
  muted: boolean;
  showMobileControls: boolean;
  hudScale: number;
  onOpenMap: () => void;
  onOpenPhone: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onCycleRadio: () => void;
  onCancelActivity: () => void;
  onStartTaxiJob: () => void;
  onTouchInput: (partial: Partial<TouchInputState>) => void;
  onTouchLookDelta: (dx: number, dy: number) => void;
  onTouchAction: (action: 'jump' | 'interact' | 'radio' | 'horn' | 'taxi' | 'attack') => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  muted,
  showMobileControls,
  hudScale,
  onOpenMap,
  onOpenPhone,
  onToggleMute,
  onPause,
  onCycleRadio,
  onCancelActivity,
  onStartTaxiJob,
  onTouchInput,
  onTouchLookDelta,
  onTouchAction,
}) => {
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const joyRef = useRef<HTMLDivElement | null>(null);
  const joyPointerIdRef = useRef<number | null>(null);
  const lookPointerIdRef = useRef<number | null>(null);
  const lookLastRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [joyKnob, setJoyKnob] = React.useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const [sprintHeld, setSprintHeld] = React.useState(false);

  // Render real-time region-aware minimap
  useEffect(() => {
    const canvas = minimapRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = canvas.width;
    const half = size / 2;
    const scale = size / 140; // ~140m visible diameter around player

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle =
      hud.currentRegion === 'guadarrama'
        ? '#17251a'
        : hud.currentRegion === 'sevilla'
        ? '#261f18'
        : '#18181b';
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(half, half);

    const toMini = (wx: number, wz: number) => ({
      x: (wx - hud.playerX) * scale,
      y: (wz - hud.playerZ) * scale,
    });

    if (hud.currentRegion === 'madrid') {
      ctx.fillStyle = '#3f3f46';
      for (const rz of ROAD_Z_CENTERS) {
        const p = toMini(0, rz);
        ctx.fillRect(-WORLD_HALF_EXTENT * scale, p.y - 6 * scale, WORLD_HALF_EXTENT * 2 * scale, 12 * scale);
      }
      for (const rx of ROAD_X_CENTERS) {
        const p = toMini(rx, 0);
        ctx.fillRect(p.x - 6 * scale, -WORLD_HALF_EXTENT * scale, 12 * scale, WORLD_HALF_EXTENT * 2 * scale);
      }
      const sol = toMini(0, 0);
      ctx.beginPath();
      ctx.arc(sol.x, sol.y, 18 * scale, 0, Math.PI * 2);
      ctx.fillStyle = '#52525b';
      ctx.fill();
    } else if (hud.currentRegion === 'barcelona') {
      const sandTop = toMini(0, 14).y;
      const seaTop = toMini(0, 34).y;
      ctx.fillStyle = '#856d47';
      ctx.fillRect(-WORLD_HALF_EXTENT * scale, sandTop, WORLD_HALF_EXTENT * 2 * scale, seaTop - sandTop);
      ctx.fillStyle = '#0c4a6e';
      ctx.fillRect(-WORLD_HALF_EXTENT * scale, seaTop, WORLD_HALF_EXTENT * 2 * scale, WORLD_HALF_EXTENT * 2 * scale);

      ctx.fillStyle = '#3f3f46';
      for (const rz of [-48, -2]) {
        const p = toMini(0, rz);
        ctx.fillRect(-WORLD_HALF_EXTENT * scale, p.y - 6 * scale, WORLD_HALF_EXTENT * 2 * scale, 12 * scale);
      }
      for (const rx of [-85, 0, 85]) {
        const p = toMini(rx, 0);
        ctx.fillRect(p.x - 6 * scale, -WORLD_HALF_EXTENT * scale, 12 * scale, 142 * scale);
      }
      const pier = toMini(10, 32);
      ctx.fillStyle = '#78716c';
      ctx.fillRect(pier.x, pier.y, 16 * scale, 36 * scale);
    } else if (hud.currentRegion === 'sevilla') {
      // Río Guadalquivir
      const riverLeft = toMini(-46, 0).x;
      ctx.fillStyle = '#0e7490';
      ctx.fillRect(riverLeft, -WORLD_HALF_EXTENT * scale, 14 * scale, WORLD_HALF_EXTENT * 2 * scale);

      // Plaza de España semicircular pond
      const plaza = toMini(24, 28);
      ctx.beginPath();
      ctx.arc(plaza.x, plaza.y, 14 * scale, 0, Math.PI);
      ctx.fillStyle = '#0284c7';
      ctx.fill();

      // Roads + Puente de Triana
      ctx.fillStyle = '#3f3f46';
      for (const rz of [-46, 0]) {
        const p = toMini(0, rz);
        ctx.fillRect(-WORLD_HALF_EXTENT * scale, p.y - 6 * scale, WORLD_HALF_EXTENT * 2 * scale, 12 * scale);
      }
      for (const rx of [-72, 10, 55]) {
        const p = toMini(rx, 0);
        ctx.fillRect(p.x - 6 * scale, -WORLD_HALF_EXTENT * scale, 12 * scale, WORLD_HALF_EXTENT * 2 * scale);
      }
    } else if (hud.currentRegion === 'valencia') {
      // Jardines del Turia green belt
      const turiaTop = toMini(0, -12).y;
      ctx.fillStyle = '#2e4f28';
      ctx.fillRect(-WORLD_HALF_EXTENT * scale, turiaTop, WORLD_HALF_EXTENT * 2 * scale, 16 * scale);

      // Ciutat de les Arts pool
      const pool = toMini(19, -6);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(pool.x, pool.y, 46 * scale, 36 * scale);

      // Malvarrosa beach & sea
      const sandTop = toMini(0, 37).y;
      const seaTop = toMini(0, 52).y;
      ctx.fillStyle = '#856d47';
      ctx.fillRect(-WORLD_HALF_EXTENT * scale, sandTop, WORLD_HALF_EXTENT * 2 * scale, seaTop - sandTop);
      ctx.fillStyle = '#0c4a6e';
      ctx.fillRect(-WORLD_HALF_EXTENT * scale, seaTop, WORLD_HALF_EXTENT * 2 * scale, WORLD_HALF_EXTENT * 2 * scale);

      const pier = toMini(-7, 49);
      ctx.fillStyle = '#78716c';
      ctx.fillRect(pier.x, pier.y, 14 * scale, 22 * scale);

      // Roads & bridges over Turia
      ctx.fillStyle = '#3f3f46';
      for (const rz of [-50, 34]) {
        const p = toMini(0, rz);
        ctx.fillRect(-WORLD_HALF_EXTENT * scale, p.y - 6 * scale, WORLD_HALF_EXTENT * 2 * scale, 12 * scale);
      }
      for (const rx of [-45, 0, 45]) {
        const p = toMini(rx, -WORLD_HALF_EXTENT);
        ctx.fillRect(p.x - 6 * scale, p.y, 12 * scale, 166 * scale);
      }
    } else {
      ctx.fillStyle = '#3f3f46';
      for (const rz of [-50, 0, 45]) {
        const p = toMini(0, rz);
        ctx.fillRect(-WORLD_HALF_EXTENT * scale, p.y - 5.5 * scale, WORLD_HALF_EXTENT * 2 * scale, 11 * scale);
      }
      for (const rx of [-50, 0, 45]) {
        const p = toMini(rx, 0);
        ctx.fillRect(p.x - 5.5 * scale, -WORLD_HALF_EXTENT * scale, 11 * scale, WORLD_HALF_EXTENT * 2 * scale);
      }
    }

    // Buildings
    const buildings = getBuildingsForRegion(hud.currentRegion);
    ctx.fillStyle = '#78716c';
    for (const b of buildings) {
      const bp = toMini(b.x, b.z);
      ctx.fillRect(
        bp.x - (b.width / 2) * scale,
        bp.y - (b.depth / 2) * scale,
        b.width * scale,
        b.depth * scale,
      );
    }

    // Interior doors (amber squares)
    ctx.fillStyle = '#f59e0b';
    for (const p of INTERIOR_PORTALS.filter((item) => item.region === hud.currentRegion)) {
      const mp = toMini(p.doorX, p.doorZ);
      ctx.fillRect(mp.x - 3, mp.y - 3, 6, 6);
    }

    // Regional highway exits (emerald squares)
    ctx.fillStyle = '#10b981';
    for (const ex of REGION_EXITS.filter((item) => item.fromRegion === hud.currentRegion)) {
      const ep = toMini(ex.x, ex.z);
      ctx.fillRect(ep.x - 3.5, ep.y - 3.5, 7, 7);
    }

    // Collectibles
    ctx.fillStyle = '#38bdf8';
    for (const c of COLLECTIBLES_MADRID.filter((item) => item.region === hud.currentRegion)) {
      const cp = toMini(c.x, c.z);
      ctx.beginPath();
      ctx.arc(cp.x, cp.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // GPS / Mission Target
    if (hud.gpsTarget) {
      const gp = toMini(hud.gpsTarget.x, hud.gpsTarget.z);
      const dist = Math.hypot(gp.x, gp.y);
      const clampedDist = Math.min(dist, half - 10);
      const ang = Math.atan2(gp.y, gp.x);
      const gx = Math.cos(ang) * clampedDist;
      const gy = Math.sin(ang) * clampedDist;

      ctx.beginPath();
      ctx.arc(gx, gy, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = '#facc15';
      ctx.fill();
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Player arrow at center
    ctx.save();
    ctx.rotate(-hud.playerHeading + Math.PI);
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fillStyle = '#22c55e';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }, [hud.playerX, hud.playerZ, hud.playerHeading, hud.gpsTarget, hud.currentRegion, showMobileControls]);

  // Multi-touch virtual joystick handlers
  const updateJoystickFromEvent = (clientX: number, clientY: number) => {
    const rect = joyRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = (clientX - cx) / (rect.width / 2);
    const dy = -(clientY - cy) / (rect.height / 2);
    const mag = Math.hypot(dx, dy);
    const clampedX = mag > 1 ? dx / mag : dx;
    const clampedY = mag > 1 ? dy / mag : dy;
    setJoyKnob({ x: clampedX * 32, y: -clampedY * 32, active: true });
    onTouchInput({ moveX: clampedX, moveY: clampedY, sprint: sprintHeld || mag > 0.84 });
  };

  const handleJoystickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    joyPointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    updateJoystickFromEvent(e.clientX, e.clientY);
  };

  const handleJoystickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoystickFromEvent(e.clientX, e.clientY);
  };

  const resetJoystick = (e?: React.PointerEvent<HTMLDivElement>) => {
    if (e && joyPointerIdRef.current !== null && joyPointerIdRef.current !== e.pointerId) return;
    joyPointerIdRef.current = null;
    setJoyKnob({ x: 0, y: 0, active: false });
    onTouchInput({ moveX: 0, moveY: 0, sprint: sprintHeld });
  };

  // Multi-touch camera look drag surface (when mobile controls are visible)
  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    lookPointerIdRef.current = e.pointerId;
    lookLastRef.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerIdRef.current !== e.pointerId) return;
    const dx = e.clientX - lookLastRef.current.x;
    const dy = e.clientY - lookLastRef.current.y;
    lookLastRef.current = { x: e.clientX, y: e.clientY };
    if (dx !== 0 || dy !== 0) {
      onTouchLookDelta(dx, dy);
    }
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerIdRef.current !== e.pointerId) return;
    lookPointerIdRef.current = null;
  };

  const interactShortLabel = hud.inVehicle
    ? 'Salir'
    : hud.promptText?.includes('Subir')
    ? 'Subir'
    : hud.promptText?.includes('Entrar')
    ? 'Entrar'
    : hud.promptText?.includes('Hablar')
    ? 'Hablar'
    : hud.promptText?.includes('Viajar')
    ? 'Viajar'
    : 'Usar';

  const minimapElement = (
    <div className="relative shrink-0">
      <div
        className={`rounded-xl overflow-hidden border-2 border-stone-700 bg-stone-950 shadow-lg ${
          showMobileControls
            ? 'w-[72px] h-[72px] sm:w-[96px] sm:h-[96px]'
            : 'w-[144px] h-[144px] sm:w-[164px] sm:h-[164px]'
        }`}
      >
        <canvas
          ref={minimapRef}
          width={164}
          height={164}
          className="w-full h-full block"
        />
      </div>
      {!showMobileControls && (
        <div className="mt-1 inline-block rounded px-1.5 py-0.5 bg-stone-950/80 text-[11px] font-mono-num text-stone-200">
          X:{Math.round(hud.playerX)} Z:{Math.round(hud.playerZ)}
        </div>
      )}
    </div>
  );

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className={`fixed inset-0 z-20 pointer-events-none select-none flex flex-col justify-between ${
        showMobileControls ? 'p-2 sm:p-3.5' : 'p-4 sm:p-5'
      }`}
      style={{ fontSize: `${hudScale}rem` }}
    >
      {/* FULL-SCREEN TOUCH CAMERA DRAG SURFACE (underneath HUD buttons) */}
      {showMobileControls && (
        <div
          data-testid="mobile-look-pad"
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={handleLookDown}
          onPointerMove={handleLookMove}
          onPointerUp={handleLookUp}
          onPointerCancel={handleLookUp}
          className="fixed inset-0 z-0 pointer-events-auto touch-none select-none"
          aria-hidden="true"
        />
      )}

      {/* TOP BAR ROW: Left Minimap (in phone mode) + Mission/District + Right Status & Utility Icons */}
      <div className="relative z-10 flex items-start justify-between gap-2 sm:gap-3">
        {/* Top-Left: Compact Minimap on mobile + Active Mission / Activity / District */}
        <div className="flex items-start gap-2 min-w-0 flex-1">
          {showMobileControls && minimapElement}
          <div
            className={`min-w-0 flex-1 space-y-1 ${
              showMobileControls ? 'max-w-[205px]' : 'max-w-[230px] sm:max-w-xs space-y-1.5'
            }`}
          >
            <div className="bg-stone-950/85 border border-stone-700/80 rounded-lg px-3 py-1.5 sm:px-3.5 sm:py-2">
              <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-stone-400">
                <span>{formatTimeOfDay(hud.timeOfDay)}</span>
                <span aria-hidden="true">·</span>
                <span>{getDayPhaseLabel(hud.timeOfDay)}</span>
                <span aria-hidden="true">·</span>
                <span className="capitalize">{hud.weather}</span>
              </div>
              <div className="font-display text-sm sm:text-lg font-bold tracking-wide text-stone-100 leading-tight mt-0.5 truncate">
                {hud.districtName}
              </div>
            </div>

            {hud.activeMissionTitle && (
              <div className="bg-stone-950/85 border border-amber-500/60 rounded-lg px-3 py-1.5">
                <div className="text-[11px] font-semibold text-amber-400 truncate">
                  {hud.activeMissionTitle}
                </div>
                <div className="text-[11px] sm:text-xs text-stone-100 mt-0.5 leading-snug line-clamp-2">
                  {hud.activeObjectiveText}
                </div>
              </div>
            )}

            {hud.activeActivity && (
              <div
                data-testid="active-activity-card"
                className="bg-stone-950/90 border border-emerald-500/70 rounded-lg px-3 py-1.5 pointer-events-auto"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] font-semibold text-emerald-400">
                    {hud.activeActivity.type === 'carrera' ? 'CARRERA CALLEJERA' : 'SERVICIO TAXI'}
                  </span>
                  <span className="font-mono-num text-xs font-bold text-stone-100">
                    {hud.activeActivity.elapsedSec.toFixed(1)}s
                  </span>
                </div>
                <div className="text-xs text-stone-100 mt-0.5 font-medium truncate">
                  {hud.activeActivity.title}
                </div>
                <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-stone-300">
                  <span>
                    {hud.activeActivity.type === 'carrera'
                      ? `Control ${hud.activeActivity.checkpointIdx + 1}/${hud.activeActivity.totalCheckpoints}`
                      : `Premio +${hud.activeActivity.rewardMoney} €`}
                  </span>
                  <button
                    type="button"
                    onClick={onCancelActivity}
                    className="px-2 py-0.5 rounded bg-stone-800 hover:bg-stone-700 text-stone-200 cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Top-Right: Money, Wanted Stars, Health/Stamina & Utility Actions */}
        <div className="flex flex-col items-end gap-1.5 sm:gap-2 shrink-0">
          <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
            <button
              type="button"
              onClick={onOpenMap}
              title="Mapa de Madrid y España [M]"
              aria-label="Abrir Mapa"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-stone-950/85 hover:bg-stone-800 border border-stone-700 flex items-center justify-center text-stone-100 cursor-pointer"
            >
              <MapIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenPhone}
              title="Teléfono Móvil [T]"
              aria-label="Abrir Teléfono"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-stone-950/85 hover:bg-stone-800 border border-stone-700 flex items-center justify-center text-stone-100 cursor-pointer"
            >
              <Smartphone className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              title="Silenciar audio [N]"
              aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-stone-950/85 hover:bg-stone-800 border border-stone-700 flex items-center justify-center text-stone-100 cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onPause}
              title="Pausa [Esc]"
              aria-label="Pausar juego"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-stone-950/85 hover:bg-stone-800 border border-stone-700 flex items-center justify-center text-stone-100 cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          <div
            className={`bg-stone-950/85 border border-stone-700/80 rounded-lg ${
              showMobileControls ? 'px-2.5 py-1.5 min-w-[136px] sm:min-w-[164px]' : 'px-4 py-2.5 min-w-[196px]'
            }`}
          >
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[10px] sm:text-[11px] font-medium text-stone-400">SALDO</span>
              <span
                data-testid="hud-money"
                className="font-mono-num text-base sm:text-xl font-bold text-emerald-400"
              >
                {hud.money} €
              </span>
            </div>

            {/* Health & Stamina */}
            <div className="mt-1.5 space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono-num text-stone-400 w-7">SAL</span>
                <div className="flex-1 h-1.5 sm:h-2 bg-stone-800 rounded-sm overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-150"
                    style={{ width: `${Math.max(0, Math.min(100, hud.health))}%` }}
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono-num text-stone-400 w-7">RES</span>
                <div className="flex-1 h-1.5 bg-stone-800 rounded-sm overflow-hidden">
                  <div
                    className="h-full bg-amber-400 transition-all duration-150"
                    style={{ width: `${Math.max(0, Math.min(100, hud.stamina))}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Police Wanted Stars */}
            {hud.wantedLevel > 0 && (
              <div className="mt-1.5 pt-1 border-t border-stone-800 flex items-center justify-between">
                <span className="text-[10px] sm:text-[11px] font-semibold text-blue-400">BÚSQUEDA</span>
                <div className="flex items-center gap-1" aria-label={`Nivel de búsqueda ${hud.wantedLevel}`}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <svg
                      key={star}
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill={star <= hud.wantedLevel ? '#ef4444' : '#3f3f46'}
                    >
                      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                    </svg>
                  ))}
                </div>
              </div>
            )}

            {hud.heistAlarmActive && (
              <div
                data-testid="heist-alarm-banner"
                className="mt-1.5 pt-1 border-t border-red-800/70 text-[10px] font-bold tracking-wider text-red-400 text-right uppercase"
              >
                ALARMA BANCO ACTIVA
              </div>
            )}
          </div>
        </div>
      </div>

      {/* TOP-CENTER NOTIFICATION BANNER ON DESKTOP */}
      {!showMobileControls && hud.notification && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-20 bg-stone-950/90 border border-amber-500/70 rounded-lg px-3.5 py-1 text-xs sm:text-sm font-medium text-amber-200 whitespace-nowrap max-w-[82vw] truncate">
          {hud.notification}
        </div>
      )}

      {/* BOTTOM ROW: Desktop Minimap (Left), Contextual Prompt / Vehicle Info (Center), Touch Controls (Mobile) */}
      <div className="relative z-10 flex items-end justify-between gap-3">
        {/* Bottom-Left: Desktop Minimap OR Mobile Virtual Analog Joystick */}
        {showMobileControls ? (
          <div className="flex flex-col items-start gap-1.5 pointer-events-auto">
            <div
              ref={joyRef}
              data-testid="mobile-joystick"
              role="application"
              aria-label="Joystick de movimiento"
              onPointerDown={handleJoystickDown}
              onPointerMove={handleJoystickMove}
              onPointerUp={resetJoystick}
              onPointerCancel={resetJoystick}
              className="relative w-28 h-28 rounded-full bg-stone-950/75 border-2 border-stone-500/80 flex items-center justify-center touch-none select-none shadow-lg"
            >
              <div
                className={`w-11 h-11 rounded-full border-2 border-stone-950 transition-transform duration-75 ${
                  joyKnob.active ? 'bg-amber-400' : 'bg-amber-500/85'
                }`}
                style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
              />
            </div>
            <span className="text-[10px] text-stone-300 bg-stone-950/70 px-2 py-0.5 rounded">
              {hud.inVehicle ? 'Dirección' : 'Mover'}
            </span>
          </div>
        ) : (
          minimapElement
        )}

        {/* Bottom-Center: Mobile Notification, Nearby NPC Reaction Bubble, Prompt, or Vehicle Speedometer & Radio */}
        <div className="flex flex-col items-center gap-1.5 mb-0.5 max-w-[44vw] sm:max-w-md">
          {showMobileControls && hud.notification && (
            <div className="bg-stone-950/90 border border-amber-500/70 rounded-lg px-2.5 py-1 text-[11px] font-medium text-amber-200 text-center max-w-full truncate">
              {hud.notification}
            </div>
          )}
          {hud.nearbyNpcBubble && (
            <div
              data-testid="npc-speech-bubble"
              className="bg-stone-950/90 border border-stone-700 rounded-xl px-3 py-1.5 text-center shadow-lg"
            >
              <div className="flex items-center justify-center gap-1.5 text-[10px] sm:text-[11px]">
                <span className="font-bold text-amber-300">{hud.nearbyNpcBubble.name}</span>
                <span className="text-stone-400">· {hud.nearbyNpcBubble.occupation}</span>
                {hud.nearbyNpcBubble.isFamous && (
                  <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 font-semibold">
                    Famoso
                  </span>
                )}
                <span className="px-1.5 py-0.2 rounded bg-stone-800 text-stone-300 capitalize">
                  {hud.nearbyNpcBubble.emotion}
                </span>
              </div>
              <div className="text-xs text-stone-100 mt-0.5 leading-snug">
                “{hud.nearbyNpcBubble.text}”
              </div>
            </div>
          )}

          {hud.promptText && (
            <button
              type="button"
              onClick={() => onTouchAction('interact')}
              className="pointer-events-auto px-3.5 py-1.5 rounded-lg bg-stone-950/90 border border-amber-400 text-stone-100 text-xs sm:text-sm font-semibold cursor-pointer"
            >
              {hud.promptText}
            </button>
          )}

          {!showMobileControls && hud.canStartTaxiJob && (
            <button
              type="button"
              onClick={onStartTaxiJob}
              className="pointer-events-auto px-3.5 py-1.5 rounded-lg bg-stone-950/90 hover:bg-stone-800 border border-emerald-500/70 text-emerald-300 text-xs font-semibold cursor-pointer"
            >
              [F] Servicio de Taxi (+95 €)
            </button>
          )}

          {hud.inVehicle && (
            <div className="bg-stone-950/85 border border-stone-700 rounded-lg px-3.5 py-1.5 flex items-center gap-4 pointer-events-auto">
              <div>
                <div className="text-[10px] sm:text-[11px] text-stone-400">{hud.vehicleLabel}</div>
                <div className="font-mono-num text-lg sm:text-2xl font-bold text-stone-50">
                  {hud.vehicleSpeedKmh} <span className="text-xs font-normal text-stone-400">km/h</span>
                </div>
              </div>
              <div className="h-7 w-px bg-stone-800" />
              <button
                type="button"
                onClick={onCycleRadio}
                className="flex items-center gap-2 text-left hover:text-amber-300 transition-colors cursor-pointer"
              >
                <Radio className="w-4 h-4 text-amber-400 shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-stone-100">{hud.radioStationName}</div>
                  <div className="text-[10px] sm:text-[11px] text-stone-400">{hud.radioGenre}</div>
                </div>
              </button>
            </div>
          )}
        </div>

        {/* Bottom-Right: Mobile Context Action Cluster OR Desktop Hint */}
        {showMobileControls ? (
          <div
            data-testid="mobile-action-cluster"
            className="pointer-events-auto flex flex-col items-end gap-2 touch-none select-none"
          >
            {hud.inVehicle ? (
              <>
                <div className="flex items-center gap-2">
                  {hud.canStartTaxiJob && (
                    <button
                      type="button"
                      data-testid="mobile-taxi-btn"
                      onClick={() => onTouchAction('taxi')}
                      className="h-10 px-3 rounded-lg bg-emerald-600/90 active:bg-emerald-500 border border-emerald-400/70 text-white font-bold text-xs shadow cursor-pointer"
                    >
                      Taxi
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="mobile-horn-btn"
                    onClick={() => onTouchAction('horn')}
                    className="h-10 px-3 rounded-lg bg-stone-900/90 active:bg-stone-700 border border-stone-600 text-stone-100 font-semibold text-xs shadow cursor-pointer"
                  >
                    Claxon
                  </button>
                  <button
                    type="button"
                    data-testid="mobile-radio-btn"
                    onClick={() => onTouchAction('radio')}
                    className="h-10 px-3 rounded-lg bg-stone-900/90 active:bg-stone-700 border border-stone-600 text-stone-100 font-semibold text-xs shadow cursor-pointer"
                  >
                    Radio
                  </button>
                  <button
                    type="button"
                    data-testid="mobile-exit-btn"
                    onClick={() => onTouchAction('interact')}
                    className="h-10 px-3 rounded-lg bg-amber-500 active:bg-amber-400 text-stone-950 font-bold text-xs shadow inline-flex items-center gap-1 cursor-pointer"
                  >
                    <CarFront className="w-3.5 h-3.5" />
                    Salir
                  </button>
                </div>

                <div className="flex items-end gap-2.5">
                  <button
                    type="button"
                    data-testid="mobile-handbrake-btn"
                    onPointerDown={() => onTouchInput({ handbrake: true })}
                    onPointerUp={() => onTouchInput({ handbrake: false })}
                    onPointerCancel={() => onTouchInput({ handbrake: false })}
                    onPointerLeave={() => onTouchInput({ handbrake: false })}
                    className="w-12 h-12 rounded-full bg-stone-900/90 active:bg-stone-700 border border-stone-500 text-stone-100 font-bold text-[11px] shadow cursor-pointer"
                  >
                    Mano
                  </button>
                  <button
                    type="button"
                    data-testid="mobile-brake-btn"
                    aria-label="Freno o marcha atrás"
                    onPointerDown={() => onTouchInput({ brake: 1 })}
                    onPointerUp={() => onTouchInput({ brake: 0 })}
                    onPointerCancel={() => onTouchInput({ brake: 0 })}
                    onPointerLeave={() => onTouchInput({ brake: 0 })}
                    className="w-14 h-14 rounded-xl bg-red-600/90 active:bg-red-500 border border-red-400 text-white font-bold text-xs shadow flex flex-col items-center justify-center cursor-pointer"
                  >
                    <ArrowDown className="w-4 h-4" />
                    <span>Freno</span>
                  </button>
                  <button
                    type="button"
                    data-testid="mobile-gas-btn"
                    aria-label="Acelerar"
                    onPointerDown={() => onTouchInput({ gas: 1 })}
                    onPointerUp={() => onTouchInput({ gas: 0 })}
                    onPointerCancel={() => onTouchInput({ gas: 0 })}
                    onPointerLeave={() => onTouchInput({ gas: 0 })}
                    className="w-16 h-16 rounded-xl bg-emerald-600/90 active:bg-emerald-500 border border-emerald-400 text-white font-bold text-xs shadow flex flex-col items-center justify-center cursor-pointer"
                  >
                    <ArrowUp className="w-5 h-5" />
                    <span>Gas</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="flex items-end gap-2">
                <button
                  type="button"
                  data-testid="mobile-attack-btn"
                  aria-label="Golpear o acción"
                  onClick={() => onTouchAction('attack')}
                  className="w-12 h-12 rounded-full bg-red-600/90 active:bg-red-500 border border-red-300/70 text-white font-bold text-[11px] shadow cursor-pointer"
                >
                  Golpe
                </button>
                <button
                  type="button"
                  data-testid="mobile-sprint-btn"
                  aria-label="Correr"
                  onPointerDown={() => {
                    setSprintHeld(true);
                    onTouchInput({ sprint: true });
                  }}
                  onPointerUp={() => {
                    setSprintHeld(false);
                    onTouchInput({ sprint: false });
                  }}
                  onPointerCancel={() => {
                    setSprintHeld(false);
                    onTouchInput({ sprint: false });
                  }}
                  onPointerLeave={() => {
                    setSprintHeld(false);
                    onTouchInput({ sprint: false });
                  }}
                  className={`w-12 h-12 rounded-full border font-bold text-[11px] shadow flex flex-col items-center justify-center cursor-pointer ${
                    sprintHeld
                      ? 'bg-amber-400 border-white text-stone-950'
                      : 'bg-stone-900/90 border-stone-500 text-stone-100'
                  }`}
                >
                  <Footprints className="w-4 h-4" />
                  <span>Correr</span>
                </button>
                <button
                  type="button"
                  data-testid="mobile-jump-btn"
                  aria-label="Saltar"
                  onClick={() => onTouchAction('jump')}
                  className="w-13 h-13 rounded-full bg-stone-900/90 active:bg-stone-700 border border-stone-500 text-stone-100 font-bold text-xs shadow cursor-pointer"
                >
                  Saltar
                </button>
                <button
                  type="button"
                  data-testid="mobile-interact-btn"
                  aria-label={interactShortLabel}
                  onClick={() => onTouchAction('interact')}
                  className="w-15 h-15 rounded-full bg-amber-500 active:bg-amber-400 border-2 border-amber-200/80 text-stone-950 font-extrabold text-xs shadow cursor-pointer"
                >
                  {interactShortLabel}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="hidden sm:block text-right text-xs text-stone-200 bg-stone-950/75 px-2.5 py-1 rounded">
            {hud.gamepadConnected ? 'Mando conectado' : '[Q] Acción · [E] Interactuar · [T] Móvil'}
          </div>
        )}
      </div>
    </div>
  );
};

