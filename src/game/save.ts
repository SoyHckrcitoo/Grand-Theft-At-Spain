import { GameSettings, MissionProgress, PlayerReputation, SaveData } from '../types/game';
import { STORY_MISSIONS } from './worldData';

const SAVE_KEY = 'gta_espana_save_v1';
const SETTINGS_KEY = 'gta_espana_settings_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  quality: 'alto',
  mouseSensitivity: 1.0,
  cameraDistance: 7.5,
  masterVolume: 0.65,
  radioVolume: 0.45,
  sfxVolume: 0.75,
  subtitles: true,
  hudScale: 1.0,
  showMobileControls: false,
  invertY: false,
};

export function createDefaultReputation(): PlayerReputation {
  return {
    honor: 0,
    notoriety: 10,
    recognisedByPublic: false,
    killedFamousPeople: [],
    newsHeadlines: [
      'MADRID HOY: Seguridad reforzada en el Banco Central de Alcalá.',
    ],
    crimesCommitted: 0,
    goodDeeds: 0,
    bankHeistOutcome: 'pendiente',
  };
}

export function createInitialMissionMap(): Record<string, MissionProgress> {
  const map: Record<string, MissionProgress> = {};
  for (const m of STORY_MISSIONS) {
    map[m.id] = {
      missionId: m.id,
      status: m.id === 'm0_atraco_banco' ? 'active' : m.prerequisiteMissionId ? 'locked' : 'available',
      currentObjectiveIndex: 0,
      completedObjectiveIds: [],
    };
  }
  return map;
}

export function createDefaultSaveData(): SaveData {
  return {
    version: 3,
    timestamp: new Date().toISOString(),
    currentRegion: 'madrid',
    prologueCompleted: false,
    player: {
      x: 0,
      z: -6,
      heading: 0,
      health: 100,
      stamina: 100,
      money: 250,
      outfitColor: '#d97706',
      outfitName: 'Sudadera Arena',
    },
    reputation: createDefaultReputation(),
    timeOfDay: 15.2,
    weather: 'despejado',
    discoveredDistricts: ['puerta_del_sol'],
    collectedIds: [],
    missions: createInitialMissionMap(),
    activeMissionId: 'm0_atraco_banco',
    inventory: [
      { id: 'item_cafe', name: 'Café con Leche', quantity: 1, healthRestore: 25 },
    ],
    savedVehicles: [
      { kind: 'iberia_sol', color: '#c92a2a', label: 'Iberia Sol GT' },
      { kind: 'taxi', color: '#f5f5f4', label: 'Taxi de Madrid' },
    ],
    bestRaceTimes: {},
    stats: {
      distanceWalked: 0,
      distanceDriven: 0,
      missionsCompleted: 0,
      timesArrested: 0,
      racesWon: 0,
      taxiJobsCompleted: 0,
    },
  };
}

export function hasSavedGame(): boolean {
  try {
    return localStorage.getItem(SAVE_KEY) !== null;
  } catch {
    return false;
  }
}

export function saveGameToStorage(data: SaveData): boolean {
  try {
    const payload: SaveData = {
      ...data,
      timestamp: new Date().toISOString(),
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadGameFromStorage(): SaveData | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SaveData;
    if (!parsed || typeof parsed !== 'object' || !parsed.player) return null;
    const baseMissions = createInitialMissionMap();
    const mergedMissions = { ...baseMissions, ...parsed.missions };
    const defaults = createDefaultSaveData();
    return {
      ...defaults,
      ...parsed,
      reputation: { ...createDefaultReputation(), ...(parsed.reputation || {}) },
      missions: mergedMissions,
    };
  } catch {
    return null;
  }
}

export function clearSavedGame(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // ignore storage quota/privacy mode errors
  }
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<GameSettings>) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}
