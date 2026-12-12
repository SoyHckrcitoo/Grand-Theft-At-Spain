export type GamePhase =
  | 'title'
  | 'cutscene'
  | 'playing'
  | 'paused'
  | 'phone'
  | 'map'
  | 'shop'
  | 'dialogue'
  | 'gameover';

export type GraphicsQuality = 'bajo' | 'medio' | 'alto' | 'ultra';

export type WeatherType = 'despejado' | 'nublado' | 'lluvia' | 'niebla' | 'tormenta';

export type FacialEmotion =
  | 'neutro'
  | 'feliz'
  | 'enfadado'
  | 'asustado'
  | 'sorpresa'
  | 'decidido';

export type RegionId =
  | 'madrid'
  | 'barcelona'
  | 'valencia'
  | 'sevilla'
  | 'malaga'
  | 'toledo'
  | 'guadarrama'
  | 'costa_mediterranea';

export type PlayableRegionId = 'madrid' | 'barcelona' | 'guadarrama' | 'sevilla' | 'valencia';

export type DistrictId =
  | 'puerta_del_sol'
  | 'gran_via'
  | 'callao'
  | 'plaza_mayor'
  | 'retiro'
  | 'atocha'
  | 'salamanca'
  | 'poligono_sur'
  | 'barceloneta'
  | 'port_vell'
  | 'eixample'
  | 'navacerrada'
  | 'bosque_pinos'
  | 'observatorio'
  | 'plaza_espana_sevilla'
  | 'triana'
  | 'casco_sevilla'
  | 'ciudad_artes'
  | 'jardin_turia'
  | 'malvarrosa';

export type BuildingStyle =
  | 'gran_via_monumental'
  | 'castizo_balcones'
  | 'residencial_ladrillo'
  | 'industrial_nave'
  | 'estacion_cristal'
  | 'casa_correos'
  | 'banco_neoclasico'
  | 'modernista_bcn'
  | 'sierra_piedra'
  | 'sevilla_andaluz'
  | 'valencia_moderno';

export interface BuildingDef {
  id: string;
  name?: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  style: BuildingStyle;
  district: DistrictId;
  facadeColor: string;
  trimColor: string;
  roofColor: string;
  hasArcade?: boolean;
  hasClockTower?: boolean;
  signText?: string;
}

export interface AABB2D {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

export type VehicleKind = 'taxi' | 'iberia_sol' | 'furgon' | 'policia' | 'moto' | 'lancha';

export interface VehicleSpec {
  kind: VehicleKind;
  label: string;
  maxSpeed: number;
  accel: number;
  brake: number;
  turnSpeed: number;
  length: number;
  width: number;
  primaryColor: string;
  accentColor: string;
  isBoat?: boolean;
}

export interface VehicleRuntime {
  id: string;
  kind: VehicleKind;
  label: string;
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  steerAngle: number;
  rollAngle: number;
  pitchAngle: number;
  wheelSpin: number;
  health: number;
  maxHealth: number;
  color: string;
  isTraffic: boolean;
  isPolice: boolean;
  isBoat: boolean;
  sirenActive: boolean;
  trafficWaypointIdx: number;
  trafficLaneOffset: number;
  stoppedTimer: number;
}

export type InteriorType = 'cafeteria' | 'tienda_ropa' | 'taller' | 'piso_franco' | 'banco';

export interface InteriorPortal {
  id: string;
  name: string;
  type: InteriorType;
  region: PlayableRegionId;
  district: DistrictId;
  doorX: number;
  doorZ: number;
  entryHeading: number;
  description: string;
  interiorCenter: { x: number; y: number; z: number };
}

export interface ShopItem {
  id: string;
  name: string;
  category: 'comida' | 'ropa' | 'taller' | 'vehiculo';
  price: number;
  description: string;
  healthRestore?: number;
  outfitColor?: string;
  outfitName?: string;
  vehicleColor?: string;
  repairAll?: boolean;
  spawnKind?: VehicleKind;
}

export type MissionObjectiveType =
  | 'reach'
  | 'talk'
  | 'drive_to'
  | 'collect'
  | 'steal_vault'
  | 'escape_police'
  | 'enter_interior';

export interface MissionObjective {
  id: string;
  type: MissionObjectiveType;
  description: string;
  region?: PlayableRegionId;
  targetX?: number;
  targetZ?: number;
  radius?: number;
  npcId?: string;
  interiorId?: string;
  collectibleId?: string;
  completed: boolean;
}

export interface MissionDef {
  id: string;
  chapter: number;
  title: string;
  giverName: string;
  giverNpcId: string;
  region: PlayableRegionId;
  district: DistrictId;
  summary: string;
  rewardMoney: number;
  rewardMessage: string;
  objectives: MissionObjective[];
  prerequisiteMissionId?: string;
}

export interface MissionProgress {
  missionId: string;
  status: 'locked' | 'available' | 'active' | 'completed';
  currentObjectiveIndex: number;
  completedObjectiveIds: string[];
}

export interface NPCRuntime {
  id: string;
  name: string;
  occupation: string;
  role: 'peaton' | 'comerciante' | 'mision' | 'policia' | 'famoso' | 'complice';
  x: number;
  z: number;
  heading: number;
  speed: number;
  state: 'reposo' | 'caminar' | 'trabajar' | 'hablar' | 'huir' | 'perseguir' | 'investigar' | 'asustado';
  shirtColor: string;
  pantsColor: string;
  walkPhase: number;
  targetX: number;
  targetZ: number;
  homeX: number;
  homeZ: number;
  workX: number;
  workZ: number;
  activityLabel: string;
  emotion: FacialEmotion;
  health: number;
  alive: boolean;
  waitTimer: number;
  routineTimer: number;
  appearanceSeed: number;
  isFamous?: boolean;
  fameTitle?: string;
  speechBubble?: string;
  speechTimer?: number;
  witnessReported?: boolean;
  dialogueLines?: string[];
  missionId?: string;
}

export interface CollectibleDef {
  id: string;
  title: string;
  region: PlayableRegionId;
  district: DistrictId;
  x: number;
  z: number;
  hint: string;
  rewardMoney: number;
}

export interface RaceDef {
  id: string;
  title: string;
  region: PlayableRegionId;
  rewardMoney: number;
  targetTimeSec: number;
  checkpoints: { x: number; z: number }[];
}

export interface ActiveActivity {
  type: 'carrera' | 'taxi';
  id: string;
  title: string;
  elapsedSec: number;
  checkpointIdx: number;
  totalCheckpoints: number;
  targetX: number;
  targetZ: number;
  rewardMoney: number;
}

export interface PhoneMessage {
  id: string;
  sender: string;
  time: string;
  text: string;
  read: boolean;
}

export interface RegionInfo {
  id: RegionId;
  name: string;
  status: 'jugable' | 'en_desarrollo';
  summary: string;
  landmarks: string[];
  mapX: number;
  mapY: number;
}

export interface RadioStation {
  id: string;
  name: string;
  genre: string;
  bpm: number;
  rootHz: number;
}

export interface GameSettings {
  quality: GraphicsQuality;
  mouseSensitivity: number;
  cameraDistance: number;
  masterVolume: number;
  radioVolume: number;
  sfxVolume: number;
  subtitles: boolean;
  hudScale: number;
  showMobileControls: boolean;
  invertY: boolean;
}

export interface InventoryItem {
  id: string;
  name: string;
  quantity: number;
  healthRestore?: number;
}

export interface PlayerReputation {
  honor: number; // -100 to +100
  notoriety: number; // 0 to 100
  recognisedByPublic: boolean;
  killedFamousPeople: string[];
  newsHeadlines: string[];
  crimesCommitted: number;
  goodDeeds: number;
  bankHeistOutcome: 'pendiente' | 'limpio' | 'buscado' | 'capturado';
}

export interface CutsceneShot {
  durationSec: number;
  camFrom: { x: number; y: number; z: number };
  camTo: { x: number; y: number; z: number };
  lookAt: { x: number; y: number; z: number };
  speaker: string;
  subtitle: string;
  emotion?: FacialEmotion;
}

export interface CutsceneHudState {
  title: string;
  speaker: string;
  subtitle: string;
  shotIdx: number;
  totalShots: number;
}

export interface SaveData {
  version: number;
  timestamp: string;
  currentRegion: PlayableRegionId;
  prologueCompleted: boolean;
  player: {
    x: number;
    z: number;
    heading: number;
    health: number;
    stamina: number;
    money: number;
    outfitColor: string;
    outfitName: string;
  };
  reputation: PlayerReputation;
  timeOfDay: number;
  weather: WeatherType;
  discoveredDistricts: DistrictId[];
  collectedIds: string[];
  missions: Record<string, MissionProgress>;
  activeMissionId: string | null;
  inventory: InventoryItem[];
  savedVehicles: { kind: VehicleKind; color: string; label: string }[];
  bestRaceTimes: Record<string, number>;
  stats: {
    distanceWalked: number;
    distanceDriven: number;
    missionsCompleted: number;
    timesArrested: number;
    racesWon: number;
    taxiJobsCompleted: number;
  };
}

export interface HudSnapshot {
  phase: GamePhase;
  currentRegion: PlayableRegionId;
  health: number;
  maxHealth: number;
  stamina: number;
  money: number;
  wantedLevel: number;
  wantedCooldown: number;
  districtId: DistrictId;
  districtName: string;
  timeOfDay: number;
  weather: WeatherType;
  inVehicle: boolean;
  vehicleLabel: string;
  vehicleSpeedKmh: number;
  vehicleHealth: number;
  canStartTaxiJob: boolean;
  radioStationName: string;
  radioGenre: string;
  promptText: string | null;
  activeMissionTitle: string | null;
  activeObjectiveText: string | null;
  activeActivity: ActiveActivity | null;
  playerX: number;
  playerZ: number;
  playerHeading: number;
  playerEmotion: FacialEmotion;
  reputation: PlayerReputation;
  cutscene: CutsceneHudState | null;
  nearbyNpcBubble: {
    name: string;
    occupation: string;
    text: string;
    isFamous?: boolean;
    emotion: FacialEmotion;
  } | null;
  heistAlarmActive: boolean;
  gpsTarget: { x: number; z: number; label: string } | null;
  insideInterior: InteriorPortal | null;
  activeDialogue: {
    npcId: string;
    speaker: string;
    role: string;
    lines: string[];
    missionToOffer?: MissionDef;
  } | null;
  gamepadConnected: boolean;
  notification: string | null;
  gameOverReason: 'detenido' | 'salud' | null;
}
