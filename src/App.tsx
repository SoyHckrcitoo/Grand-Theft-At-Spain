import React, { useEffect, useRef, useState } from 'react';
import { ShieldAlert, RotateCcw } from 'lucide-react';
import { MadridEngine } from './game/MadridEngine';
import { GameSettings, HudSnapshot } from './types/game';
import { detectMobilePhoneClient, shouldRequireLandscape } from './game/physics';
import { hasSavedGame, loadGameFromStorage, loadSettings, saveSettings } from './game/save';
import { TitleScreen } from './components/TitleScreen';
import { GameHUD } from './components/GameHUD';
import { PhoneModal } from './components/PhoneModal';
import { MapModal } from './components/MapModal';
import { DialogueBox } from './components/DialogueBox';
import { InteriorShopModal } from './components/InteriorShopModal';
import { PauseSettingsModal } from './components/PauseSettingsModal';
import { LandscapeGate } from './components/LandscapeGate';
import { CutsceneOverlay } from './components/CutsceneOverlay';

function readMobileViewport(): { w: number; h: number; isPhone: boolean } {
  if (typeof window === 'undefined') return { w: 1440, h: 900, isPhone: false };
  const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const isCoarsePointer =
    typeof window.matchMedia === 'function' &&
    (window.matchMedia('(pointer: coarse)').matches || window.matchMedia('(any-pointer: coarse)').matches);
  const vv = window.visualViewport;
  const w = Math.round(vv?.width || window.innerWidth || document.documentElement.clientWidth);
  const h = Math.round(vv?.height || window.innerHeight || document.documentElement.clientHeight);
  return {
    w,
    h,
    isPhone: detectMobilePhoneClient(w, h, hasTouch, navigator.userAgent, isCoarsePointer),
  };
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MadridEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [saveExists, setSaveExists] = useState<boolean>(() => hasSavedGame());
  const [muted, setMuted] = useState(false);
  const [titleSettingsOpen, setTitleSettingsOpen] = useState(false);
  const [, setDataRev] = useState(0);
  const [viewport, setViewport] = useState<{ w: number; h: number; isPhone: boolean }>(() =>
    readMobileViewport(),
  );

  const requiresLandscape = shouldRequireLandscape(viewport.w, viewport.h, viewport.isPhone);

  useEffect(() => {
    const updateViewport = () => {
      setViewport(readMobileViewport());
    };
    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', updateViewport);
    window.visualViewport?.addEventListener('resize', updateViewport);
    return () => {
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', updateViewport);
      window.visualViewport?.removeEventListener('resize', updateViewport);
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setOrientationBlocked(requiresLandscape);
  }, [requiresLandscape]);

  // Mount Three.js MadridEngine once cleanly inside isolated sibling container
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const initialSettings = loadSettings();
    const { w, h, isPhone } = readMobileViewport();
    if (isPhone && !initialSettings.showMobileControls) {
      initialSettings.showMobileControls = true;
      setSettings({ ...initialSettings });
    }

    const engine = new MadridEngine(
      mount,
      initialSettings,
      (snapshot) => setHud(snapshot),
      () => {
        setSaveExists(hasSavedGame());
        setDataRev((r) => r + 1);
      },
    );
    engineRef.current = engine;
    engine.setOrientationBlocked(shouldRequireLandscape(w, h, isPhone));

    // Support ?autostart=1 for instant gameplay boot
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startNewGame(false);
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleUpdateSettings = (next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.updateSettings(next);
  };

  const handleNewGame = () => {
    if (requiresLandscape) return;
    setTitleSettingsOpen(false);
    engineRef.current?.startNewGame();
  };

  const handleContinue = () => {
    if (requiresLandscape) return;
    const saved = loadGameFromStorage();
    if (saved) {
      engineRef.current?.continueGame(saved);
    } else {
      engineRef.current?.startNewGame();
    }
  };

  const engine = engineRef.current;
  const phase = hud?.phase ?? 'title';
  const extraData = engine && (phase === 'phone' || phase === 'map') ? engine.getSnapshotData() : null;
  const effectiveMobileControls = settings.showMobileControls || viewport.isPhone;

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="relative w-full h-full overflow-hidden bg-stone-950 select-none"
    >
      {/* Dedicated WebGL Mount Container */}
      <div
        ref={mountRef}
        data-testid="madrid-canvas-container"
        className="absolute inset-0 w-full h-full"
      />

      {/* TITLE SCREEN */}
      {phase === 'title' && !titleSettingsOpen && (
        <TitleScreen
          hasSave={saveExists}
          onNewGame={handleNewGame}
          onContinue={handleContinue}
          onOpenSettings={() => setTitleSettingsOpen(true)}
        />
      )}

      {/* SETTINGS OPENED FROM TITLE */}
      {phase === 'title' && titleSettingsOpen && (
        <PauseSettingsModal
          mode="settings_only"
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onResume={() => setTitleSettingsOpen(false)}
          onSaveGame={() => {}}
          onReturnTitle={() => setTitleSettingsOpen(false)}
        />
      )}

      {/* 3D STORY CUTSCENES */}
      {hud && phase === 'cutscene' && hud.cutscene && (
        <CutsceneOverlay
          cutscene={hud.cutscene}
          onSkip={() => engine?.skipCutscene()}
        />
      )}

      {/* ACTIVE GAMEPLAY HUD */}
      {hud && phase === 'playing' && (
        <GameHUD
          hud={hud}
          muted={muted}
          showMobileControls={effectiveMobileControls}
          hudScale={settings.hudScale}
          onOpenMap={() => engine?.setPhase('map')}
          onOpenPhone={() => engine?.setPhase('phone')}
          onToggleMute={() => {
            if (engine) setMuted(engine.toggleMute());
          }}
          onPause={() => engine?.setPhase('paused')}
          onCycleRadio={() => engine?.cycleRadioStation()}
          onCancelActivity={() => engine?.cancelActivity()}
          onStartTaxiJob={() => engine?.startTaxiJob()}
          onTouchInput={(p) => engine?.setTouchInput(p)}
          onTouchLookDelta={(dx, dy) => engine?.addTouchLookDelta(dx, dy)}
          onTouchAction={(a) => engine?.triggerTouchAction(a)}
        />
      )}

      {/* NPC DIALOGUE */}
      {hud && phase === 'dialogue' && hud.activeDialogue && (
        <DialogueBox
          speaker={hud.activeDialogue.speaker}
          role={hud.activeDialogue.role}
          lines={hud.activeDialogue.lines}
          missionToOffer={hud.activeDialogue.missionToOffer}
          onAcceptMission={(id) => engine?.acceptMission(id)}
          onClose={() => engine?.closeDialogue()}
        />
      )}

      {/* INTERIOR ESTABLISHMENT MENU */}
      {hud && phase === 'shop' && hud.insideInterior && (
        <InteriorShopModal
          portal={hud.insideInterior}
          money={hud.money}
          priceMultiplier={engine?.getReputationPriceMultiplier() ?? 1}
          onBuy={(item) => engine?.buyShopItem(item) ?? { ok: false, message: 'No disponible' }}
          onExitBuilding={() => engine?.exitCurrentInterior()}
          onCloseMenu={() => engine?.setPhase('playing')}
        />
      )}

      {/* IN-GAME SMARTPHONE */}
      {hud && phase === 'phone' && extraData && (
        <PhoneModal
          currentRegion={hud.currentRegion}
          save={extraData.save}
          messages={extraData.messages}
          missions={extraData.missions}
          missionProgress={extraData.missionProgress}
          inventory={extraData.inventory}
          onClose={() => engine?.setPhase('playing')}
          onAcceptMission={(id) => engine?.acceptMission(id)}
          onSetGps={(x, z, label) => engine?.setGpsTarget(x, z, label)}
          onUseItem={(id) => engine?.useInventoryItem(id)}
          onStartRace={(raceId) => engine?.startStreetRace(raceId)}
          onStartTaxiJob={() => engine?.startTaxiJob()}
          onSummonVehicle={(kind, color) => engine?.summonSavedVehicle(kind, color)}
          onSaveGame={() => {
            engine?.saveCurrentGame();
            setSaveExists(hasSavedGame());
          }}
          onSetWeather={(w) => engine?.setWeather(w)}
          onSetTime={(h) => engine?.setTimeOfDay(h)}
        />
      )}

      {/* FULL INTERACTIVE MAP OF MADRID & SPAIN */}
      {hud && phase === 'map' && extraData && (
        <MapModal
          currentRegion={hud.currentRegion}
          playerX={hud.playerX}
          playerZ={hud.playerZ}
          gpsTarget={hud.gpsTarget}
          discoveredDistricts={extraData.discoveredDistricts}
          collectedIds={extraData.collectedIds}
          onSetGps={(x, z, label) => engine?.setGpsTarget(x, z, label)}
          onClearGps={() => engine?.clearGpsTarget()}
          onTravelRegion={(r) => engine?.travelToRegion(r)}
          onClose={() => engine?.setPhase('playing')}
        />
      )}

      {/* PAUSE & SETTINGS */}
      {hud && phase === 'paused' && (
        <PauseSettingsModal
          mode="pause"
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onResume={() => engine?.setPhase('playing')}
          onSaveGame={() => {
            engine?.saveCurrentGame();
            setSaveExists(hasSavedGame());
          }}
          onReturnTitle={() => engine?.setPhase('title')}
        />
      )}

      {/* GAME OVER / DETENIDO */}
      {hud && phase === 'gameover' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/85 p-4 pointer-events-auto">
          <div className="w-full max-w-md rounded-2xl bg-stone-900 border-2 border-red-500/70 p-7 text-center space-y-5 shadow-2xl">
            <ShieldAlert className="w-12 h-12 text-red-400 mx-auto" />
            <div>
              <h2 className="font-display text-5xl font-extrabold text-stone-100">
                {hud.gameOverReason === 'detenido' ? 'DETENIDO' : 'SIN SALUD'}
              </h2>
              <p className="text-sm text-stone-300 mt-2">
                {hud.gameOverReason === 'detenido'
                  ? 'La Policía Nacional te ha interceptado en Madrid. Pagarás una fianza de 50 €.'
                  : 'Te han trasladado al centro médico. Coste de atención: 50 €.'}
              </p>
            </div>
            <button
              type="button"
              data-start="true"
              onClick={() => engine?.respawnAfterGameOver()}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-base cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Volver a la Calle
            </button>
          </div>
        </div>
      )}

      {/* MANDATORY HORIZONTAL ORIENTATION BLOCKER ON PHONES */}
      {requiresLandscape && <LandscapeGate width={viewport.w} height={viewport.h} />}
    </div>
  );
}
