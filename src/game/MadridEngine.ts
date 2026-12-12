import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  AABB2D,
  ActiveActivity,
  CutsceneShot,
  DistrictId,
  FacialEmotion,
  GamePhase,
  GameSettings,
  HudSnapshot,
  InteriorPortal,
  InventoryItem,
  MissionDef,
  MissionProgress,
  NPCRuntime,
  PhoneMessage,
  PlayableRegionId,
  PlayerReputation,
  SaveData,
  ShopItem,
  VehicleKind,
  VehicleRuntime,
  WeatherType,
} from '../types/game';
import {
  CITIZEN_LIFE_PROFILES,
  COLLECTIBLES_MADRID,
  DISTRICT_LABELS,
  getBuildingsForRegion,
  getCollidersForRegion,
  getDistrictAt,
  INITIAL_MESSAGES,
  INTERIOR_PORTALS,
  REGION_EXITS,
  REGION_LABELS,
  REGION_SPAWN_POINTS,
  ROAD_X_CENTERS,
  ROAD_Z_CENTERS,
  STORY_MISSIONS,
  STREET_RACES,
  TRAFFIC_LOOP_BARCELONA,
  TRAFFIC_LOOP_GUADARRAMA,
  TRAFFIC_LOOP_MAIN,
  TRAFFIC_LOOP_OUTER,
  TRAFFIC_LOOP_SEVILLA,
  TRAFFIC_LOOP_VALENCIA,
  VEHICLE_SPECS,
  WORLD_HALF_EXTENT,
} from './worldData';
import {
  applyReputationEvent,
  calculateRaceOutcome,
  computeCameraPullIn,
  getTrafficLightPhase,
  resolveCircleVsAABBs,
  resolveCircleVsVehicles,
  updateWantedTimer,
  validateAndApplyPurchase,
  VehicleOBB,
} from './physics';
import { createMadridTextures, MadridTexturePack } from './textures';
import {
  ArticulatedCharacterRig,
  createArticulatedCharacter,
  createHarborSailboat,
  createInteriorSceneRoom,
  createMadridBuilding,
  createMedallionCollectibleGeo,
  createObservatoryDish,
  createSevillaPlazaLandmark,
  createSolPlazaMonument,
  createStreetBench,
  createStreetLamp,
  createTerraceProp,
  createTrafficLight,
  createValenciaArtsLandmark,
  createVehicleModel,
  setCharacterEmotion,
  TrafficLightRig,
  VehicleRig,
} from './models';
import { ProceduralAudioEngine } from './audio';
import { createDefaultReputation, createDefaultSaveData, saveGameToStorage } from './save';

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _dummy = new THREE.Object3D();

export interface TouchInputState {
  moveX: number;
  moveY: number;
  sprint: boolean;
  lookDeltaX: number;
  lookDeltaY: number;
  gas: number;
  brake: number;
  handbrake: boolean;
}

export class MadridEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onDataChange?: () => void;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: MadridTexturePack;
  private audio = new ProceduralAudioEngine();
  private isSoftwareGl = false;

  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private skyBgColor = new THREE.Color(0x7cb9f0);
  private fog!: THREE.Fog;

  // Dynamic per-region container
  private regionGroup = new THREE.Group();
  private actorsGroup = new THREE.Group();
  private currentRegion: PlayableRegionId = 'madrid';
  private activeColliders: AABB2D[] = [];
  private lampBulbs: THREE.MeshStandardMaterial[] = [];
  private trafficLights: TrafficLightRig[] = [];
  private observatoryDish: THREE.Group | null = null;
  private seaMesh: THREE.Mesh | null = null;
  private asphaltMat!: THREE.MeshStandardMaterial;

  // Player
  private playerRig!: ArticulatedCharacterRig;
  private playerX = 0;
  private playerY = 0;
  private playerZ = -6;
  private playerVy = 0;
  private playerHeading = 0;
  private playerSpeed = 0;
  private playerWalkPhase = 0;
  private playerGrounded = true;
  private playerHealth = 100;
  private playerMaxHealth = 100;
  private playerStamina = 100;
  private playerMoney = 250;
  private outfitColor = '#d97706';
  private outfitName = 'Sudadera Arena';

  // Camera
  private camYaw = 0;
  private camPitch = 0.16;
  private camPos = new THREE.Vector3(0, 3.2, -13.5);
  private camTarget = new THREE.Vector3(0, 1.85, -6);
  private camTrauma = 0;

  // Game State
  private phase: GamePhase = 'title';
  private settings: GameSettings;
  private timeOfDay = 15.2;
  private weather: WeatherType = 'despejado';
  private wantedLevel = 0;
  private wantedCooldown = 0;
  private arrestTimer = 0;
  private gameOverReason: 'detenido' | 'salud' | null = null;
  private discoveredDistricts = new Set<DistrictId>(['puerta_del_sol']);
  private collectedIds = new Set<string>();
  private inventory: InventoryItem[] = [];
  private savedVehicles: { kind: VehicleKind; color: string; label: string }[] = [];
  private bestRaceTimes: Record<string, number> = {};
  private messages: PhoneMessage[] = [...INITIAL_MESSAGES];
  private missions: Record<string, MissionProgress> = {};
  private activeMissionId: string | null = null;
  private activeActivity: ActiveActivity | null = null;
  private gpsTarget: { x: number; z: number; label: string } | null = null;
  private reputation: PlayerReputation = createDefaultReputation();
  private prologueCompleted = false;
  private heistAlarmActive = false;
  private heistSpotted = false;
  private playerEmotion: FacialEmotion = 'neutro';
  private punchAnimTimer = 0;
  private happyTimer = 0;
  private activeCutscene: {
    title: string;
    shots: CutsceneShot[];
    shotIdx: number;
    shotTimer: number;
    onComplete?: () => void;
  } | null = null;
  private stats = {
    distanceWalked: 0,
    distanceDriven: 0,
    missionsCompleted: 0,
    timesArrested: 0,
    racesWon: 0,
    taxiJobsCompleted: 0,
  };

  // Interiors
  private insideInterior: InteriorPortal | null = null;
  private returnExteriorPos = { x: 0, z: 0, heading: 0 };

  // Vehicles & NPCs
  private vehicles: { state: VehicleRuntime; rig: VehicleRig }[] = [];
  private activeVehicleIdx: number | null = null;
  private lastVehicleIdx: number | null = null;
  private npcs: { state: NPCRuntime; rig: ArticulatedCharacterRig }[] = [];

  // Collectibles & Beacon
  private collectibleMeshes = new Map<string, THREE.Mesh>();
  private beaconGroup!: THREE.Group;
  private beaconRing!: THREE.Mesh;
  private beaconBeam!: THREE.Mesh;

  // Rain
  private rainPoints!: THREE.Points;
  private rainPositions!: Float32Array;

  // Input
  private keys = new Set<string>();
  private justPressed = new Set<string>();
  private isPointerDown = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private touchInput: TouchInputState = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    lookDeltaX: 0,
    lookDeltaY: 0,
    gas: 0,
    brake: 0,
    handbrake: false,
  };
  private orientationBlocked = false;
  private gamepadConnected = false;

  // Notifications & Dialogue
  private notificationText: string | null = null;
  private notificationTimer = 0;
  private activeDialogue: HudSnapshot['activeDialogue'] = null;

  // Loop
  private frameId = 0;
  private disposed = false;
  private lastFrameMs = 0;
  private elapsed = 0;
  private hudEmitAccum = 0;
  private flyoverAngle = 0;

  constructor(
    container: HTMLElement,
    initialSettings: GameSettings,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onDataChange?: () => void,
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.onHudUpdate = onHudUpdate;
    this.onDataChange = onDataChange;

    this.initRendererAndScene();
    this.initPersistentProps();
    this.loadSaveData(createDefaultSaveData());
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.audio.applySettings(this.settings);
    this.lastFrameMs = performance.now();
    this.updateTitleFlyover(0);
    this.updateAtmosphere(0);
    this.renderer.render(this.scene, this.camera);
    this.emitHud();
    this.scheduleNextFrame();
  }

  private detectSoftwareWebGL(): boolean {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) || '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private initRendererAndScene(): void {
    this.isSoftwareGl = this.detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.setSize(
      this.container.clientWidth || window.innerWidth,
      this.container.clientHeight || window.innerHeight,
    );
    this.applyQualitySettings();

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = this.skyBgColor;
    this.fog = new THREE.Fog(this.skyBgColor.getHex(), 75, 235);
    this.scene.fog = this.fog;

    const aspect =
      (this.container.clientWidth || window.innerWidth) /
      Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(58, aspect, 0.25, 380);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.hemiLight = new THREE.HemisphereLight(0x9bd2ff, 0x5c4f41, 0.65);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.45);
    this.sunLight.position.set(55, 85, 45);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    const d = 95;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 210;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight, this.sunLight.target);

    this.textures = createMadridTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.asphaltMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.asphalt,
      bumpMap: this.textures.asphaltBump,
      bumpScale: 0.035,
      roughness: 0.85,
      metalness: 0.05,
    });

    this.scene.add(this.regionGroup);
    this.scene.add(this.actorsGroup);
  }

  private initPersistentProps(): void {
    // Target beacon (shared across regions)
    this.beaconGroup = new THREE.Group();
    this.beaconRing = new THREE.Mesh(
      new THREE.RingGeometry(1.8, 2.3, 28),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.88 }),
    );
    this.beaconRing.rotation.x = -Math.PI / 2;
    this.beaconRing.position.y = 0.24;
    this.beaconBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 1.4, 24, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.beaconBeam.position.y = 12;
    this.beaconGroup.add(this.beaconRing, this.beaconBeam);
    this.beaconGroup.visible = false;
    this.scene.add(this.beaconGroup);

    // Rain particle system
    const rainCount = 900;
    this.rainPositions = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      this.rainPositions[i * 3] = (Math.random() - 0.5) * 90;
      this.rainPositions[i * 3 + 1] = Math.random() * 28;
      this.rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rainMat = new THREE.PointsMaterial({ color: 0xcbd5e1, size: 0.24, transparent: true, opacity: 0.65 });
    this.rainPoints = new THREE.Points(rainGeo, rainMat);
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);

    // Player Character Rig
    this.playerRig = createArticulatedCharacter(this.outfitColor, '#1e293b', this.textures.contactShadow);
    this.scene.add(this.playerRig.root);
  }

  private clearGroup(group: THREE.Group): void {
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }
  }

  private buildRegionWorld(region: PlayableRegionId): void {
    this.currentRegion = region;
    this.activeColliders = getCollidersForRegion(region);
    this.clearGroup(this.regionGroup);
    this.clearGroup(this.actorsGroup);
    this.vehicles = [];
    this.npcs = [];
    this.activeVehicleIdx = null;
    this.lastVehicleIdx = null;
    this.lampBulbs = [];
    this.trafficLights = [];
    this.collectibleMeshes.clear();
    this.observatoryDish = null;
    this.seaMesh = null;

    // 1. Extended Terrain beyond playable perimeter
    const outerColor =
      region === 'guadarrama'
        ? 0x4b5e3c
        : region === 'barcelona' || region === 'valencia'
        ? 0xc2b280
        : region === 'sevilla'
        ? 0xc8a472
        : 0x9b8667;
    const outerTerrain = new THREE.Mesh(
      new THREE.PlaneGeometry(760, 760),
      new THREE.MeshStandardMaterial({ color: outerColor, roughness: 0.95 }),
    );
    outerTerrain.rotation.x = -Math.PI / 2;
    outerTerrain.position.y = -0.08;
    outerTerrain.receiveShadow = true;
    this.regionGroup.add(outerTerrain);

    // Horizon ridge mountains
    const ridgeColor = region === 'guadarrama' ? 0x4b5563 : 0x62707e;
    const ridgeMat = new THREE.MeshStandardMaterial({ color: ridgeColor, roughness: 0.92 });
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2;
      if ((region === 'barcelona' || region === 'valencia') && Math.sin(ang) > 0.25) continue; // Open sea horizon south
      const dist = region === 'guadarrama' ? 195 + (i % 3) * 20 : 250 + (i % 3) * 24;
      const peak = new THREE.Mesh(
        new THREE.ConeGeometry(42 + (i % 4) * 14, (region === 'guadarrama' ? 54 : 34) + (i % 3) * 16, 5),
        ridgeMat,
      );
      peak.position.set(Math.cos(ang) * dist, region === 'guadarrama' ? 22 : 14, Math.sin(ang) * dist);
      peak.rotation.y = ang;
      this.regionGroup.add(peak);
    }

    if (region === 'madrid') {
      this.buildMadridLayout();
    } else if (region === 'barcelona') {
      this.buildBarcelonaLayout();
    } else if (region === 'guadarrama') {
      this.buildGuadarramaLayout();
    } else if (region === 'sevilla') {
      this.buildSevillaLayout();
    } else {
      this.buildValenciaLayout();
    }

    // Buildings for current region
    for (const b of getBuildingsForRegion(region)) {
      this.regionGroup.add(createMadridBuilding(b, this.textures));
    }

    // Interior Portals & 3D rooms for current region
    for (const portal of INTERIOR_PORTALS.filter((p) => p.region === region)) {
      this.regionGroup.add(createInteriorSceneRoom(portal));
      const marker = new THREE.Mesh(
        new THREE.RingGeometry(0.75, 1.05, 20),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
      );
      marker.rotation.x = -Math.PI / 2;
      marker.position.set(portal.doorX, 0.17, portal.doorZ);
      this.regionGroup.add(marker);
    }

    // Highway / Regional Exits
    for (const ex of REGION_EXITS.filter((e) => e.fromRegion === region)) {
      const portalRing = new THREE.Mesh(
        new THREE.RingGeometry(2.0, 2.6, 24),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
      );
      portalRing.rotation.x = -Math.PI / 2;
      portalRing.position.set(ex.x, 0.16, ex.z);
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 6, 8),
        new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x0ea5e9, emissiveIntensity: 0.45 }),
      );
      pillar.position.set(ex.x, 3, ex.z);
      this.regionGroup.add(portalRing, pillar);
    }

    // Collectibles for current region (gleaming Spanish golden medallions)
    const azGeo = createMedallionCollectibleGeo();
    const azMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.55,
      metalness: 0.85,
      roughness: 0.18,
    });
    for (const c of COLLECTIBLES_MADRID.filter((col) => col.region === region)) {
      const m = new THREE.Mesh(azGeo, azMat);
      m.position.set(c.x, 1.25, c.z);
      m.visible = !this.collectedIds.has(c.id);
      this.regionGroup.add(m);
      this.collectibleMeshes.set(c.id, m);
    }

    this.spawnRegionActorsAndVehicles(region);
  }

  private buildMadridLayout(): void {
    const roadBase = new THREE.Mesh(
      new THREE.PlaneGeometry(WORLD_HALF_EXTENT * 2 + 12, WORLD_HALF_EXTENT * 2 + 12),
      this.asphaltMat,
    );
    roadBase.rotation.x = -Math.PI / 2;
    roadBase.receiveShadow = true;
    this.regionGroup.add(roadBase);

    const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: this.textures.sidewalk, roughness: 0.82 });
    const blockCenters = [-72.5, -25, 25, 72.5];
    for (const bx of blockCenters) {
      for (const bz of blockCenters) {
        const isRetiro = bx > 45 && bz > 0 && bz < 48;
        const pad = new THREE.Mesh(
          new THREE.BoxGeometry(36, 0.14, 36),
          isRetiro
            ? new THREE.MeshStandardMaterial({ color: 0xffffff, map: this.textures.grass, roughness: 0.92 })
            : sidewalkMat,
        );
        pad.position.set(bx, 0.07, bz);
        pad.receiveShadow = true;
        this.regionGroup.add(pad);
      }
    }

    // Puerta del Sol stone plaza
    const solPlaza = new THREE.Mesh(
      new THREE.CylinderGeometry(18.5, 19.0, 0.06, 24),
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: this.textures.plazaGranite, roughness: 0.76 }),
    );
    solPlaza.position.set(0, 0.03, 0);
    solPlaza.receiveShadow = true;
    this.regionGroup.add(solPlaza);

    const km0 = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 0.02, 16),
      new THREE.MeshStandardMaterial({ color: 0xb4821f, roughness: 0.62, metalness: 0.5 }),
    );
    km0.position.set(0, 0.065, 4);
    this.regionGroup.add(km0, createSolPlazaMonument());

    this.addRoadStripes(ROAD_X_CENTERS, ROAD_Z_CENTERS, true);

    // Sidewalk café terraces outside Bar El Castizo & Plaza Mayor
    const terraceCoords: [number, number, number][] = [
      [-14, 14, 0xdc2626],
      [-14, 10, 0xf59e0b],
      [-55, -10, 0x0284c7],
      [14, -36, 0x16a34a],
    ];
    for (const [tx, tz, col] of terraceCoords) {
      const t = createTerraceProp(col);
      t.position.set(tx, 0.14, tz);
      this.regionGroup.add(t);
    }

    // Live Traffic Lights at Gran Vía / Sol intersections
    const lightSpots: [number, number, 'ns' | 'ew'][] = [
      [-8, -42, 'ns'],
      [8, -58, 'ns'],
      [-42, -58, 'ew'],
      [42, -42, 'ew'],
      [-8, 42, 'ns'],
      [42, 42, 'ew'],
    ];
    for (const [lx, lz, axis] of lightSpots) {
      const tl = createTrafficLight(axis);
      tl.group.position.set(lx, 0.14, lz);
      this.regionGroup.add(tl.group);
      this.trafficLights.push(tl);
    }

    // Mediterranean Trees
    this.addInstancedTrees([
      [58, 12], [65, 16], [85, 14], [88, 34], [60, 36], [70, 38],
      [-34, -40], [34, -40], [-34, 40], [34, 40],
      [-60, -40], [60, -40], [-14, -12], [14, -12],
      [60, -14], [84, -12], [-84, -40], [-84, 40],
    ]);

    // Streetlamps & Madrid urban benches
    const lampSpots: [number, number][] = [
      [-15, -15], [15, -15], [-15, 15], [15, 15],
      [-40, -42], [40, -42], [-40, 42], [40, 42],
      [-40, -8], [40, -8], [-8.5, -42], [8.5, 42],
    ];
    for (const [lx, lz] of lampSpots) {
      const { group, bulbMat } = createStreetLamp();
      group.position.set(lx, 0.14, lz);
      this.regionGroup.add(group);
      this.lampBulbs.push(bulbMat);
    }

    // Zebra crosswalks along Madrid avenues
    const crosswalkMat = new THREE.MeshStandardMaterial({
      map: this.textures.crosswalk,
      transparent: true,
      roughness: 0.78,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const cwGeo = new THREE.PlaneGeometry(5.6, 11.4);
    for (const [cx, cz, rotY] of [
      [-10, -50, 0],
      [10, -50, 0],
      [0, -40, Math.PI / 2],
      [40, 0, 0],
      [60, 0, 0],
      [0, 40, Math.PI / 2],
      [-40, 0, 0],
    ] as [number, number, number][]) {
      const cw = new THREE.Mesh(cwGeo, crosswalkMat);
      cw.rotation.x = -Math.PI / 2;
      cw.rotation.z = rotY;
      cw.position.set(cx, 0.03, cz);
      this.regionGroup.add(cw);
    }

    // Street benches
    for (const [bx, bz, rotY] of [
      [-11, -13, Math.PI / 4],
      [11, -13, -Math.PI / 4],
      [64, 16, Math.PI / 2],
      [64, -13, 0],
      [-42, -38, 0],
    ] as [number, number, number][]) {
      const bench = createStreetBench();
      bench.position.set(bx, 0.14, bz);
      bench.rotation.y = rotY;
      this.regionGroup.add(bench);
    }
  }

  private buildBarcelonaLayout(): void {
    // North Urban zone (z = -130..22)
    const urbanAsphalt = new THREE.Mesh(new THREE.PlaneGeometry(270, 154), this.asphaltMat);
    urbanAsphalt.rotation.x = -Math.PI / 2;
    urbanAsphalt.position.set(0, 0, -53);
    urbanAsphalt.receiveShadow = true;
    this.regionGroup.add(urbanAsphalt);

    // Sidewalks & Passeig Marítim
    const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: this.textures.sidewalk, roughness: 0.78 });
    const promenade = new THREE.Mesh(new THREE.BoxGeometry(256, 0.16, 20), sidewalkMat);
    promenade.position.set(0, 0.08, 14);
    promenade.receiveShadow = true;
    this.regionGroup.add(promenade);

    for (const bx of [-72, -28, 0, 28, 72]) {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(32, 0.14, 30), sidewalkMat);
      pad.position.set(bx, 0.07, -28);
      this.regionGroup.add(pad);
    }

    // Golden Beach Sand strip (z = 22..36)
    const sand = new THREE.Mesh(
      new THREE.PlaneGeometry(270, 16),
      new THREE.MeshStandardMaterial({ color: 0xe2c38d, roughness: 0.92 }),
    );
    sand.rotation.x = -Math.PI / 2;
    sand.position.set(0, 0.02, 29);
    sand.receiveShadow = true;
    this.regionGroup.add(sand);

    // Port Vell Wooden Harbor Pier
    const pier = new THREE.Mesh(
      new THREE.BoxGeometry(20, 0.35, 24),
      new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.8 }),
    );
    pier.position.set(22, 0.17, 46);
    pier.receiveShadow = true;
    this.regionGroup.add(pier);

    // Mediterranean Sea (z = 35..380)
    this.seaMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(760, 345),
      new THREE.MeshPhysicalMaterial({
        color: 0x0369a1,
        roughness: 0.22,
        metalness: 0.1,
        clearcoat: this.isSoftwareGl ? 0 : 0.7,
      }),
    );
    this.seaMesh.rotation.x = -Math.PI / 2;
    this.seaMesh.position.set(0, -0.02, 207);
    this.regionGroup.add(this.seaMesh);

    // Harbor sailboats in the Mediterranean distance
    for (const [bx, bz, col, rot] of [
      [-26, 62, 0xdc2626, 0.3],
      [36, 74, 0xf59e0b, -0.4],
      [-6, 86, 0xf8fafc, 0.15],
    ] as [number, number, number, number][]) {
      const boat = createHarborSailboat(col);
      boat.position.set(bx, 0, bz);
      boat.rotation.y = rot;
      this.regionGroup.add(boat);
    }

    this.addRoadStripes([-85, 0, 85], [-50, -2], false);
    this.addInstancedTrees([
      [-70, 8], [-42, 8], [-16, 8], [16, 8], [48, 8], [76, 8],
      [-60, -14], [60, -14],
    ]);

    for (const [lx, lz] of [[-20, 6], [20, 6], [-50, -40], [50, -40]]) {
      const { group, bulbMat } = createStreetLamp();
      group.position.set(lx, 0.14, lz);
      this.regionGroup.add(group);
      this.lampBulbs.push(bulbMat);
    }
  }

  private buildGuadarramaLayout(): void {
    // Alpine pine meadow terrain
    const meadow = new THREE.Mesh(
      new THREE.PlaneGeometry(270, 270),
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: this.textures.grass, roughness: 0.94 }),
    );
    meadow.rotation.x = -Math.PI / 2;
    meadow.receiveShadow = true;
    this.regionGroup.add(meadow);

    // Mountain loop roads
    const roadW = 12;
    const hRoadN = new THREE.Mesh(new THREE.PlaneGeometry(130, roadW), this.asphaltMat);
    hRoadN.rotation.x = -Math.PI / 2;
    hRoadN.position.set(0, 0.03, -45);
    const hRoadS = hRoadN.clone();
    hRoadS.position.set(0, 0.03, 45);
    const vRoadW = new THREE.Mesh(new THREE.PlaneGeometry(roadW, 102), this.asphaltMat);
    vRoadW.rotation.x = -Math.PI / 2;
    vRoadW.position.set(-45, 0.03, 0);
    const vRoadE = vRoadW.clone();
    vRoadE.position.set(45, 0.03, 0);
    const exitRoad = new THREE.Mesh(new THREE.PlaneGeometry(12, 80), this.asphaltMat);
    exitRoad.rotation.x = -Math.PI / 2;
    exitRoad.position.set(0, 0.03, 80);
    this.regionGroup.add(hRoadN, hRoadS, vRoadW, vRoadE, exitRoad);

    // Navacerrada Stone Plaza (flush low curb so vehicle wheels never clip)
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(16, 16.5, 0.04, 24),
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: this.textures.plazaGranite, roughness: 0.85 }),
    );
    plaza.position.set(0, 0.02, 0);
    this.regionGroup.add(plaza);

    // Distant Sierra de Guadarrama Mountain Peaks
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.92 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85 });
    for (const [mx, mz, mr, mh] of [
      [-95, -138, 62, 34],
      [0, -148, 76, 40],
      [105, -135, 64, 36],
      [-138, 10, 56, 30],
      [138, 25, 58, 32],
    ] as [number, number, number, number][]) {
      const peak = new THREE.Mesh(new THREE.ConeGeometry(mr, mh, 7), rockMat);
      peak.position.set(mx, mh / 2 - 1, mz);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(mr * 0.34, mh * 0.32, 7), snowMat);
      cap.position.set(mx, mh * 0.83, mz);
      this.regionGroup.add(peak, cap);
    }

    // Secret Abandoned Observatory Dish
    this.observatoryDish = createObservatoryDish();
    this.observatoryDish.position.set(56, 0, -52);
    this.regionGroup.add(this.observatoryDish);

    // Dense Sierra Pine Trees
    this.addInstancedTrees([
      [-32, -28], [-20, -32], [22, -30], [34, -22],
      [-72, -18], [-82, 12], [-70, 32], [-58, 68],
      [68, 12], [78, 34], [72, 65], [32, 68],
      [-28, 65], [26, -68], [-24, -72], [82, -25],
    ]);

    for (const [lx, lz] of [[-12, -12], [12, -12], [-12, 12], [12, 12]]) {
      const { group, bulbMat } = createStreetLamp();
      group.position.set(lx, 0.14, lz);
      this.regionGroup.add(group);
      this.lampBulbs.push(bulbMat);
    }
  }

  private buildSevillaLayout(): void {
    const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: this.textures.sidewalk, roughness: 0.8 });
    const plazaMat = new THREE.MeshStandardMaterial({ color: 0xf7ecd7, map: this.textures.plazaGranite, roughness: 0.78 });

    // Ground blocks East & West of Río Guadalquivir
    const eastGround = new THREE.Mesh(new THREE.PlaneGeometry(164, 260), plazaMat);
    eastGround.rotation.x = -Math.PI / 2;
    eastGround.position.set(50, 0, 0);
    eastGround.receiveShadow = true;
    const westTriana = new THREE.Mesh(new THREE.PlaneGeometry(88, 260), plazaMat);
    westTriana.rotation.x = -Math.PI / 2;
    westTriana.position.set(-90, 0, 0);
    westTriana.receiveShadow = true;
    this.regionGroup.add(eastGround, westTriana);

    // Río Guadalquivir (x = -46..-32)
    const river = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 360),
      new THREE.MeshPhysicalMaterial({
        color: 0x0e7490,
        roughness: 0.22,
        metalness: 0.1,
        clearcoat: this.isSoftwareGl ? 0 : 0.65,
      }),
    );
    river.rotation.x = -Math.PI / 2;
    river.position.set(-39, -0.04, 0);
    this.regionGroup.add(river);

    // River stone embankments
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xb69c77, roughness: 0.85 });
    const bankW = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.4, 260), wallMat);
    bankW.position.set(-46.5, 0.12, 0);
    const bankE = bankW.clone();
    bankE.position.set(-31.5, 0.12, 0);
    this.regionGroup.add(bankW, bankE);

    // Streets East & West + Puente de Triana (z = 0)
    const hAve = new THREE.Mesh(new THREE.PlaneGeometry(240, 12), this.asphaltMat);
    hAve.rotation.x = -Math.PI / 2;
    hAve.position.set(0, 0.03, 0);
    const hNorth = hAve.clone();
    hNorth.position.set(0, 0.03, -46);
    const vCenter = new THREE.Mesh(new THREE.PlaneGeometry(12, 220), this.asphaltMat);
    vCenter.rotation.x = -Math.PI / 2;
    vCenter.position.set(10, 0.03, 0);
    const vEast = vCenter.clone();
    vEast.position.set(55, 0.03, 0);
    const vTriana = vCenter.clone();
    vTriana.position.set(-72, 0.03, 0);
    this.regionGroup.add(hAve, hNorth, vCenter, vEast, vTriana);

    // Puente de Triana deck & iron arches
    const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(20, 0.24, 14), this.asphaltMat);
    bridgeDeck.position.set(-39, 0.12, 0);
    const archMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.6 });
    const archN = new THREE.Mesh(new THREE.TorusGeometry(8.2, 0.35, 8, 18, Math.PI), archMat);
    archN.position.set(-39, 0.2, -6.8);
    const archS = archN.clone();
    archS.position.set(-39, 0.2, 6.8);
    this.regionGroup.add(bridgeDeck, archN, archS);

    // Plaza de España semicircular canal & bridge
    const plazaLandmark = createSevillaPlazaLandmark();
    plazaLandmark.position.set(24, 0, 28);
    this.regionGroup.add(plazaLandmark);

    // Triana wooden river dock for boat
    const dock = new THREE.Mesh(
      new THREE.BoxGeometry(6, 0.3, 12),
      new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.8 }),
    );
    dock.position.set(-33, 0.15, 22);
    this.regionGroup.add(dock);

    // Sidewalk café terraces
    for (const [tx, tz, col] of [[-58, -14, 0xdc2626], [24, -14, 0xf59e0b]] as [number, number, number][]) {
      const t = createTerraceProp(col);
      t.position.set(tx, 0.04, tz);
      this.regionGroup.add(t);
    }

    // Orange & palm trees
    this.addInstancedTrees([
      [-16, -12], [-16, 12], [4, -18], [4, 14], [42, 12], [42, -14],
      [-56, -24], [-56, 16], [12, 52], [-12, -32],
    ]);

    for (const [lx, lz] of [[-28, -7], [-28, 7], [-50, -7], [4, -10], [16, -10], [24, 14]]) {
      const { group, bulbMat } = createStreetLamp();
      group.position.set(lx, 0.08, lz);
      this.regionGroup.add(group);
      this.lampBulbs.push(bulbMat);
    }
    void sidewalkMat;
  }

  private buildValenciaLayout(): void {
    const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: this.textures.sidewalk, roughness: 0.78 });

    // Urban ground North of Malvarrosa coast (z = -130..40)
    const urbanBase = new THREE.Mesh(new THREE.PlaneGeometry(270, 170), this.asphaltMat);
    urbanBase.rotation.x = -Math.PI / 2;
    urbanBase.position.set(0, 0, -45);
    urbanBase.receiveShadow = true;
    this.regionGroup.add(urbanBase);

    for (const bx of [-68, -24, 0, 46]) {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(34, 0.12, 32), sidewalkMat);
      pad.position.set(bx, 0.06, -32);
      this.regionGroup.add(pad);
    }

    // Jardines del Turia green park belt (z = -12..4)
    const turiaBelt = new THREE.Mesh(
      new THREE.BoxGeometry(240, 0.08, 16),
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: this.textures.grass, roughness: 0.92 }),
    );
    turiaBelt.position.set(0, 0.04, -4);
    turiaBelt.receiveShadow = true;
    this.regionGroup.add(turiaBelt);

    // Road bridges crossing Jardines del Turia
    for (const rx of [-45, 0, 45]) {
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(12, 0.12, 18), this.asphaltMat);
      bridge.position.set(rx, 0.07, -4);
      this.regionGroup.add(bridge);
    }

    // Ciutat de les Arts reflective turquoise pool & sculptural Hemisfèric
    const artsPool = new THREE.Mesh(
      new THREE.PlaneGeometry(46, 36),
      new THREE.MeshPhysicalMaterial({ color: 0x0ea5e9, roughness: 0.14, metalness: 0.15 }),
    );
    artsPool.rotation.x = -Math.PI / 2;
    artsPool.position.set(42, 0.03, 12);
    this.regionGroup.add(artsPool);

    const artsLandmark = createValenciaArtsLandmark();
    artsLandmark.position.set(22, 0.04, 12);
    this.regionGroup.add(artsLandmark);

    // Playa de la Malvarrosa sand (z = 38..53)
    const sand = new THREE.Mesh(
      new THREE.PlaneGeometry(270, 18),
      new THREE.MeshStandardMaterial({ color: 0xe7cc97, roughness: 0.92 }),
    );
    sand.rotation.x = -Math.PI / 2;
    sand.position.set(0, 0.02, 46);
    this.regionGroup.add(sand);

    // Wooden pier into Malvarrosa sea
    const pier = new THREE.Mesh(
      new THREE.BoxGeometry(14, 0.35, 22),
      new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.8 }),
    );
    pier.position.set(0, 0.17, 60);
    this.regionGroup.add(pier);

    // Mediterranean Sea (z = 52..380)
    this.seaMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(760, 330),
      new THREE.MeshPhysicalMaterial({
        color: 0x0369a1,
        roughness: 0.2,
        metalness: 0.1,
        clearcoat: this.isSoftwareGl ? 0 : 0.7,
      }),
    );
    this.seaMesh.rotation.x = -Math.PI / 2;
    this.seaMesh.position.set(0, -0.02, 217);
    this.regionGroup.add(this.seaMesh);

    this.addRoadStripes([-45, 0, 45], [-50, 34], false);
    this.addInstancedTrees([
      [-65, -4], [-30, -4], [-15, -4], [14, -4], [-65, 28], [66, 28], [-16, 36], [18, 36],
    ]);

    for (const [lx, lz] of [[-12, -16], [12, -16], [-12, 28], [12, 28], [-45, -38], [45, -38]]) {
      const { group, bulbMat } = createStreetLamp();
      group.position.set(lx, 0.08, lz);
      this.regionGroup.add(group);
      this.lampBulbs.push(bulbMat);
    }
  }

  private addRoadStripes(xAxes: number[], zAxes: number[], skipSolCenter: boolean): void {
    const stripeGeo = new THREE.PlaneGeometry(2.6, 0.24);
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0xf5f5f4,
      roughness: 0.75,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const positions: { x: number; z: number; rotY: number }[] = [];
    for (const rz of zAxes) {
      for (let x = -112; x <= 112; x += 8) {
        if (skipSolCenter && Math.abs(x) < 20 && Math.abs(rz) < 20) continue;
        positions.push({ x, z: rz, rotY: 0 });
      }
    }
    for (const rx of xAxes) {
      for (let z = -112; z <= 112; z += 8) {
        if (skipSolCenter && Math.abs(rx) < 20 && Math.abs(z) < 20) continue;
        positions.push({ x: rx, z, rotY: Math.PI / 2 });
      }
    }
    const mesh = new THREE.InstancedMesh(stripeGeo, stripeMat, positions.length);
    positions.forEach((p, idx) => {
      _dummy.position.set(p.x, 0.025, p.z);
      _dummy.rotation.set(-Math.PI / 2, 0, p.rotY);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      mesh.setMatrixAt(idx, _dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    this.regionGroup.add(mesh);
  }

  private addInstancedTrees(treeCoords: [number, number][]): void {
    if (treeCoords.length === 0) return;

    const trunkProfile = [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(0.38, 0),
      new THREE.Vector2(0.26, 0.65),
      new THREE.Vector2(0.21, 2.1),
      new THREE.Vector2(0.16, 2.9),
      new THREE.Vector2(0.01, 2.95),
    ];
    const trunkGeo = new THREE.LatheGeometry(trunkProfile, 9);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.9 });

    const isSierra = this.currentRegion === 'guadarrama';
    let crownGeo: THREE.BufferGeometry;
    if (isSierra) {
      // Multi-tiered alpine Sierra pine silhouette
      const tier1 = new THREE.ConeGeometry(1.65, 2.1, 10);
      tier1.translate(0, 2.7, 0);
      const tier2 = new THREE.ConeGeometry(1.3, 1.9, 10);
      tier2.translate(0, 3.85, 0);
      const tier3 = new THREE.ConeGeometry(0.85, 1.6, 10);
      tier3.translate(0, 4.9, 0);
      crownGeo = mergeGeometries([tier1, tier2, tier3], false);
    } else {
      // Organic 4-cluster Mediterranean broadleaf crown
      const puffs: THREE.BufferGeometry[] = [];
      const specs: [number, number, number, number][] = [
        [0, 3.65, 0, 1.18],
        [0.82, 3.15, 0.42, 0.88],
        [-0.78, 3.2, 0.35, 0.86],
        [0.05, 3.25, -0.78, 0.9],
      ];
      for (const [px, py, pz, r] of specs) {
        const g = new THREE.IcosahedronGeometry(r, 1);
        g.scale(1.1, 0.92, 1.1);
        g.translate(px, py, pz);
        puffs.push(g);
      }
      crownGeo = mergeGeometries(puffs, false);
    }

    const crownMat = new THREE.MeshStandardMaterial({
      color: isSierra ? 0x2d5a34 : 0x3b6e35,
      roughness: 0.85,
    });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCoords.length);
    const tint = new THREE.Color();
    treeCoords.forEach(([tx, tz], i) => {
      const scale = 0.88 + (i % 4) * 0.1;
      _dummy.position.set(tx, 0, tz);
      _dummy.rotation.set(0, i * 1.1, 0);
      _dummy.scale.set(scale, scale, scale);
      _dummy.updateMatrix();
      trunks.setMatrixAt(i, _dummy.matrix);
      crowns.setMatrixAt(i, _dummy.matrix);
      tint.setHSL((isSierra ? 0.33 : 0.28) + (i % 3) * 0.018, 0.42, 0.33 + (i % 2) * 0.05);
      crowns.setColorAt(i, tint);
    });
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    this.regionGroup.add(trunks, crowns);
  }

  private spawnRegionActorsAndVehicles(region: PlayableRegionId): void {
    if (region === 'madrid') {
      // Getaway sports car parked outside Banco Central in Alcalá + city vehicles
      this.spawnVehicle('iberia_sol', 72, -10, -Math.PI * 0.5, false, 0, 0, '#c92a2a');
      this.spawnVehicle('iberia_sol', -7, -9, Math.PI * 0.25, false);
      this.spawnVehicle('taxi', 13, -10, -Math.PI * 0.5, false);
      this.spawnVehicle('moto', -14, 9, Math.PI * 0.85, false);
      this.spawnVehicle('furgon', -38, 44, Math.PI * 0.5, false);

      const trafficSpecs: { kind: VehicleKind; idx: number; outer: boolean }[] = [
        { kind: 'taxi', idx: 0, outer: false },
        { kind: 'iberia_sol', idx: 1, outer: false },
        { kind: 'furgon', idx: 2, outer: false },
        { kind: 'taxi', idx: 3, outer: false },
        { kind: 'policia', idx: 0, outer: true },
        { kind: 'policia', idx: 2, outer: true },
      ];
      for (const t of trafficSpecs) {
        const loop = t.outer ? TRAFFIC_LOOP_OUTER : TRAFFIC_LOOP_MAIN;
        const wp = loop[t.idx % loop.length];
        this.spawnVehicle(t.kind, wp.x, wp.z, 0, true, (t.idx + 1) % loop.length, t.outer ? 1 : 0);
      }

      // Bank interior characters (Diego accomplice + frightened director & clients at (-320, 180))
      this.spawnNpc({
        id: 'npc_diego',
        name: 'Diego "El Chino"',
        occupation: 'Socio del Golpe',
        role: 'complice',
        x: -317.8,
        z: 174.5,
        heading: Math.PI * 0.15,
        speed: 0,
        state: 'trabajar',
        shirtColor: '#18181b',
        pantsColor: '#27272a',
        walkPhase: 0,
        targetX: -317.8,
        targetZ: 174.5,
        homeX: -317.8,
        homeZ: 174.5,
        workX: -317.8,
        workZ: 174.5,
        activityLabel: 'Cubriendo la cámara acorazada',
        emotion: 'decidido',
        health: 100,
        alive: true,
        waitTimer: 0,
        routineTimer: 99,
        appearanceSeed: 2,
        dialogueLines: [
          '¡La bóveda ya está abierta, Mateo! Coge la bolsa del fondo y salimos directos al Iberia rojo en Alcalá.',
        ],
      });
      this.spawnNpc({
        id: 'npc_bank_director',
        name: 'D. Ernesto Salgado',
        occupation: 'Director del Banco',
        role: 'peaton',
        x: -324.2,
        z: 179.0,
        heading: -0.6,
        speed: 0,
        state: 'asustado',
        shirtColor: '#1e293b',
        pantsColor: '#0f172a',
        walkPhase: 1,
        targetX: -324.2,
        targetZ: 179.0,
        homeX: -324.2,
        homeZ: 179.0,
        workX: -324.2,
        workZ: 179.0,
        activityLabel: 'Manos arriba junto al mostrador',
        emotion: 'asustado',
        health: 100,
        alive: true,
        waitTimer: 0,
        routineTimer: 99,
        appearanceSeed: 4,
        dialogueLines: ['¡Por favor, no disparéis! El dinero está en la cámara del fondo.'],
      });
      this.spawnNpc({
        id: 'npc_bank_client_1',
        name: 'Lucía clienta',
        occupation: 'Cliente del Banco',
        role: 'peaton',
        x: -315.8,
        z: 181.2,
        heading: 0.7,
        speed: 0,
        state: 'asustado',
        shirtColor: '#be185d',
        pantsColor: '#1f2937',
        walkPhase: 2,
        targetX: -315.8,
        targetZ: 181.2,
        homeX: -315.8,
        homeZ: 181.2,
        workX: -315.8,
        workZ: 181.2,
        activityLabel: 'Esperando asustada en el vestíbulo',
        emotion: 'asustado',
        health: 100,
        alive: true,
        waitTimer: 0,
        routineTimer: 99,
        appearanceSeed: 7,
        dialogueLines: ['¡No me hagáis nada, por favor!'],
      });

      this.spawnNpc({
        id: 'npc_carmen',
        name: 'Carmen Vega',
        occupation: 'Coordinadora de Sol',
        role: 'mision',
        x: 6,
        z: 10,
        heading: Math.PI,
        speed: 0,
        state: 'reposo',
        shirtColor: '#be123c',
        pantsColor: '#1f2937',
        walkPhase: 0,
        targetX: 6,
        targetZ: 10,
        homeX: 6,
        homeZ: 10,
        workX: 6,
        workZ: 10,
        activityLabel: 'Esperando contactos en Puerta del Sol',
        emotion: 'feliz',
        health: 100,
        alive: true,
        waitTimer: 0,
        routineTimer: 20,
        appearanceSeed: 1,
        missionId: 'm1_encargo_sol',
        dialogueLines: [
          '¡Hola Mateo! Qué alegría verte por la Puerta del Sol.',
          'Si quieres ganarte la vida en Madrid, empieza por demostrar que sabes moverte sin levantar sospechas.',
        ],
      });
      this.spawnNpc({
        id: 'npc_lucia',
        name: 'Lucía Serrano',
        occupation: 'Mensajera Ejecutiva',
        role: 'mision',
        x: 18,
        z: -38,
        heading: 0,
        speed: 0,
        state: 'reposo',
        shirtColor: '#0369a1',
        pantsColor: '#1e293b',
        walkPhase: 0,
        targetX: 18,
        targetZ: -38,
        homeX: 18,
        homeZ: -38,
        workX: 18,
        workZ: -38,
        activityLabel: 'Gestionando envíos en Gran Vía',
        emotion: 'decidido',
        health: 100,
        alive: true,
        waitTimer: 0,
        routineTimer: 20,
        appearanceSeed: 3,
        missionId: 'm2_entrega_gv',
        dialogueLines: [
          'Gran Vía nunca duerme, pero la discreción vale oro aquí.',
          'Tengo un envío urgente hasta Atocha. ¿Te encargas?',
        ],
      });
      this.spawnNpc({
        id: 'npc_marcos',
        name: 'Marcos García',
        occupation: 'Mecánico Jefe',
        role: 'mision',
        x: -22,
        z: 56,
        heading: 0,
        speed: 0,
        state: 'trabajar',
        shirtColor: '#ea580c',
        pantsColor: '#334155',
        walkPhase: 0,
        targetX: -22,
        targetZ: 56,
        homeX: -22,
        homeZ: 56,
        workX: -22,
        workZ: 56,
        activityLabel: 'Revisando motores en el Taller',
        emotion: 'neutro',
        health: 100,
        alive: true,
        waitTimer: 0,
        routineTimer: 20,
        appearanceSeed: 5,
        missionId: 'm3_taller_sur',
        dialogueLines: [
          '¡Qué pasa, Mateo! El taller está a tope hoy.',
          'Nos retuvieron una caja de repuestos cerca del Retiro. Tráemela y te arreglo el coche gratis.',
        ],
      });

      this.spawnLivingCitizens([
        [-4, 5, 10, -8],
        [10, 2, 18, -32],
        [-12, -4, -36, -34],
        [8, -14, 38, -36],
        [-38, -36, -18, -38],
        [38, -36, 56, -12],
        [-38, 36, -16, 40],
        [38, 36, 56, 20],
        [56, 20, 62, 34],
        [-56, 10, -40, 14],
      ], 0);
    } else if (region === 'barcelona') {
      this.spawnVehicle('iberia_sol', -8, -12, 0, false);
      this.spawnVehicle('taxi', 12, -10, -Math.PI * 0.5, false);
      this.spawnVehicle('moto', -24, 6, Math.PI * 0.5, false);
      this.spawnVehicle('lancha', 16, 54, 0, false);

      for (let i = 0; i < 3; i++) {
        const wp = TRAFFIC_LOOP_BARCELONA[i % TRAFFIC_LOOP_BARCELONA.length];
        this.spawnVehicle(i === 2 ? 'policia' : 'taxi', wp.x, wp.z, 0, true, (i + 1) % 4, 2);
      }

      this.spawnNpc({
        id: 'npc_marta',
        name: 'Marta Puig',
        occupation: 'Patrona de Port Vell',
        role: 'mision',
        x: 22,
        z: 36,
        heading: Math.PI,
        speed: 0,
        state: 'reposo',
        shirtColor: '#0284c7',
        pantsColor: '#f8fafc',
        walkPhase: 0,
        targetX: 22,
        targetZ: 36,
        homeX: 22,
        homeZ: 36,
        workX: 22,
        workZ: 36,
        activityLabel: 'Preparando amarres en Port Vell',
        emotion: 'feliz',
        health: 100,
        alive: true,
        waitTimer: 0,
        routineTimer: 20,
        appearanceSeed: 2,
        missionId: 'm6_barcelona_puerto',
        dialogueLines: [
          'Bienvenido a Barcelona, Mateo. El Mediterráneo está en calma.',
          'Ahí en el espigón tienes la lancha lista para salir a por la carga.',
        ],
      });
      this.spawnLivingCitizens([
        [-14, 14, -2, 16],
        [6, 16, 28, 14],
        [-42, 26, -16, 26],
        [42, -12, 20, -14],
      ], 3);
    } else if (region === 'guadarrama') {
      this.spawnVehicle('iberia_sol', 19, -8, -Math.PI * 0.35, false);
      this.spawnVehicle('furgon', -19, -8, Math.PI * 0.35, false);
      this.spawnVehicle('moto', -10, 12, 0, false);

      for (let i = 0; i < 2; i++) {
        const wp = TRAFFIC_LOOP_GUADARRAMA[i];
        this.spawnVehicle(i === 1 ? 'policia' : 'furgon', wp.x, wp.z, 0, true, (i + 1) % 4, 3);
      }

      this.spawnNpc({
        id: 'npc_sierra',
        name: 'Guía Montaña',
        occupation: 'Guarda Forestal',
        role: 'mision',
        x: -12,
        z: 8,
        heading: 0,
        speed: 0,
        state: 'reposo',
        shirtColor: '#3f6212',
        pantsColor: '#292524',
        walkPhase: 0,
        targetX: -12,
        targetZ: 8,
        homeX: -12,
        homeZ: 8,
        workX: -12,
        workZ: 8,
        activityLabel: 'Vigilando rutas de Navacerrada',
        emotion: 'neutro',
        health: 100,
        alive: true,
        waitTimer: 0,
        routineTimer: 20,
        appearanceSeed: 4,
        missionId: 'm5_sierra_secreto',
        dialogueLines: [
          'Hace fresco en Navacerrada, Mateo.',
          'Si subes al noreste verás la vieja antena del Observatorio de 1978. Ten cuidado ahí arriba.',
        ],
      });
      this.spawnLivingCitizens([
        [8, 6, 18, -6],
        [-6, -24, 10, -20],
        [20, 10, 4, 14],
      ], 5);
    } else if (region === 'sevilla') {
      this.spawnVehicle('iberia_sol', -4, -10, 0, false);
      this.spawnVehicle('taxi', 22, -6, -Math.PI * 0.5, false);
      this.spawnVehicle('moto', -14, -12, Math.PI * 0.3, false);
      this.spawnVehicle('lancha', -38, 22, Math.PI, false);

      for (let i = 0; i < 3; i++) {
        const wp = TRAFFIC_LOOP_SEVILLA[i % TRAFFIC_LOOP_SEVILLA.length];
        this.spawnVehicle(i === 2 ? 'policia' : 'taxi', wp.x, wp.z, 0, true, (i + 1) % 4, 4);
      }

      this.spawnNpc({
        id: 'npc_rafael',
        name: 'Rafael Morales',
        occupation: 'Enlace del Guadalquivir',
        role: 'mision',
        x: 16,
        z: 4,
        heading: Math.PI,
        speed: 0,
        state: 'reposo',
        shirtColor: '#b45309',
        pantsColor: '#1c1917',
        walkPhase: 0,
        targetX: 16,
        targetZ: 4,
        homeX: 16,
        homeZ: 4,
        workX: 16,
        workZ: 4,
        activityLabel: 'Negociando junto a Plaza de España',
        emotion: 'feliz',
        health: 100,
        alive: true,
        waitTimer: 0,
        routineTimer: 20,
        appearanceSeed: 6,
        missionId: 'm7_sevilla_triana',
        dialogueLines: [
          '¡Bienvenido a Sevilla, Mateo! Aquí el calor aprieta, pero los negocios fluyen.',
          'Cruza el Puente de Triana hasta la taberna y llévame los papeles a Plaza de España.',
        ],
      });
      this.spawnLivingCitizens([
        [2, 6, 20, 12],
        [26, 12, 34, -8],
        [-56, -4, -68, 8],
        [44, -14, 24, -14],
      ], 2);
    } else {
      this.spawnVehicle('iberia_sol', -8, -18, 0, false);
      this.spawnVehicle('taxi', 10, -18, -Math.PI * 0.5, false);
      this.spawnVehicle('moto', 10, 26, Math.PI * 0.5, false);
      this.spawnVehicle('lancha', 10, 68, 0, false);

      for (let i = 0; i < 3; i++) {
        const wp = TRAFFIC_LOOP_VALENCIA[i % TRAFFIC_LOOP_VALENCIA.length];
        this.spawnVehicle(i === 2 ? 'policia' : 'iberia_sol', wp.x, wp.z, 0, true, (i + 1) % 4, 5);
      }

      this.spawnNpc({
        id: 'npc_elena',
        name: 'Elena Ferrer',
        occupation: 'Coordinadora Levante',
        role: 'mision',
        x: 8,
        z: -8,
        heading: Math.PI,
        speed: 0,
        state: 'reposo',
        shirtColor: '#0284c7',
        pantsColor: '#f8fafc',
        walkPhase: 0,
        targetX: 8,
        targetZ: -8,
        homeX: 8,
        homeZ: -8,
        workX: 8,
        workZ: -8,
        activityLabel: 'Observando el Turia',
        emotion: 'decidido',
        health: 100,
        alive: true,
        waitTimer: 0,
        routineTimer: 20,
        appearanceSeed: 8,
        missionId: 'm8_valencia_turia',
        dialogueLines: [
          '¡Hola Mateo! Desde los Jardines del Turia dominamos toda la costa levantina.',
          'Acércate a la Ciutat de les Arts y asegura la última carga en la Malvarrosa.',
        ],
      });
      this.spawnLivingCitizens([
        [-18, -6, -4, -6],
        [18, 28, 4, 28],
        [-36, 36, -16, 32],
        [12, -38, -8, -36],
      ], 4);
    }
  }

  private spawnLivingCitizens(spots: [number, number, number, number][], profileOffset: number): void {
    spots.forEach(([hx, hz, wx, wz], idx) => {
      const tpl = CITIZEN_LIFE_PROFILES[(idx + profileOffset) % CITIZEN_LIFE_PROFILES.length];
      this.spawnNpc({
        id: `cit_${this.currentRegion}_${idx}`,
        name: tpl.name,
        occupation: tpl.occupation,
        role: tpl.isFamous ? 'famoso' : 'peaton',
        x: hx,
        z: hz,
        heading: idx * 0.9,
        speed: 1.55,
        state: 'caminar',
        shirtColor: tpl.shirtColor,
        pantsColor: tpl.pantsColor,
        walkPhase: idx,
        targetX: wx,
        targetZ: wz,
        homeX: hx,
        homeZ: hz,
        workX: wx,
        workZ: wz,
        activityLabel: tpl.activityLabel,
        emotion: tpl.isFamous ? 'feliz' : 'neutro',
        health: 100,
        alive: true,
        waitTimer: (idx % 3) * 0.6,
        routineTimer: 8 + (idx % 4) * 3,
        appearanceSeed: idx + profileOffset,
        isFamous: tpl.isFamous,
        fameTitle: tpl.fameTitle,
        dialogueLines: tpl.phrases,
      });
    });
  }

  private spawnVehicle(
    kind: VehicleKind,
    x: number,
    z: number,
    heading: number,
    isTraffic: boolean,
    waypointIdx = 0,
    laneOffset = 0,
    colorOverride?: string,
  ): number {
    const spec = VEHICLE_SPECS[kind];
    const color = colorOverride || spec.primaryColor;
    const rig = createVehicleModel(kind, color, this.textures.contactShadow, this.isSoftwareGl);
    rig.root.position.set(x, 0, z);
    rig.root.rotation.y = heading;
    this.actorsGroup.add(rig.root);

    const state: VehicleRuntime = {
      id: `veh_${this.vehicles.length}`,
      kind,
      label: spec.label,
      x,
      y: 0,
      z,
      heading,
      speed: isTraffic ? spec.maxSpeed * 0.42 : 0,
      steerAngle: 0,
      rollAngle: 0,
      pitchAngle: 0,
      wheelSpin: 0,
      health: 100,
      maxHealth: 100,
      color,
      isTraffic,
      isPolice: kind === 'policia',
      isBoat: !!spec.isBoat,
      sirenActive: false,
      trafficWaypointIdx: waypointIdx,
      trafficLaneOffset: laneOffset,
      stoppedTimer: 0,
    };
    this.vehicles.push({ state, rig });
    return this.vehicles.length - 1;
  }

  private spawnNpc(npc: NPCRuntime): void {
    const rig = createArticulatedCharacter(npc.shirtColor, npc.pantsColor, this.textures.contactShadow, {
      isPolice: npc.role === 'policia',
      role: npc.role,
      appearanceSeed: npc.appearanceSeed,
      isFamous: npc.isFamous,
    });
    setCharacterEmotion(rig, npc.emotion, 0);
    rig.root.position.set(npc.x, Math.abs(npc.x) > 250 ? 0 : 0.14, npc.z);
    rig.root.rotation.y = npc.heading;
    this.actorsGroup.add(rig.root);
    this.npcs.push({ state: npc, rig });
  }

  // ---- CUTSCENE DIRECTOR ----

  public playCutscene(title: string, shots: CutsceneShot[], onComplete?: () => void): void {
    if (shots.length === 0) {
      onComplete?.();
      return;
    }
    this.activeCutscene = {
      title,
      shots,
      shotIdx: 0,
      shotTimer: 0,
      onComplete,
    };
    this.audio.playCutsceneSting();
    if (shots[0].emotion) this.playerEmotion = shots[0].emotion;
    this.camera.position.set(shots[0].camFrom.x, shots[0].camFrom.y, shots[0].camFrom.z);
    this.camera.lookAt(shots[0].lookAt.x, shots[0].lookAt.y, shots[0].lookAt.z);
    this.setPhase('cutscene');
  }

  public skipCutscene(): void {
    if (!this.activeCutscene) return;
    const cb = this.activeCutscene.onComplete;
    this.activeCutscene = null;
    this.audio.playUiClick();
    this.setPhase('playing');
    this.syncPlayerAndCameraImmediate();
    cb?.();
    this.emitHud();
  }

  private updateCutscene(dt: number): void {
    if (!this.activeCutscene) return;
    const cs = this.activeCutscene;
    const shot = cs.shots[cs.shotIdx];
    if (!shot) {
      this.skipCutscene();
      return;
    }

    cs.shotTimer += dt;
    const t = Math.min(1, cs.shotTimer / Math.max(0.2, shot.durationSec));
    const smoothT = t * t * (3 - 2 * t);
    this.camera.position.set(
      THREE.MathUtils.lerp(shot.camFrom.x, shot.camTo.x, smoothT),
      THREE.MathUtils.lerp(shot.camFrom.y, shot.camTo.y, smoothT),
      THREE.MathUtils.lerp(shot.camFrom.z, shot.camTo.z, smoothT),
    );
    this.camera.lookAt(shot.lookAt.x, shot.lookAt.y, shot.lookAt.z);
    if (shot.emotion) this.playerEmotion = shot.emotion;
    setCharacterEmotion(this.playerRig, this.playerEmotion, (this.elapsed * 0.37) % 1);
    for (const { state, rig } of this.npcs) {
      setCharacterEmotion(rig, state.emotion, (this.elapsed * 0.35 + state.appearanceSeed * 0.17) % 1);
    }

    if (cs.shotTimer >= shot.durationSec) {
      cs.shotIdx += 1;
      cs.shotTimer = 0;
      if (cs.shotIdx >= cs.shots.length) {
        const cb = cs.onComplete;
        this.activeCutscene = null;
        this.setPhase('playing');
        this.syncPlayerAndCameraImmediate();
        cb?.();
        this.emitHud();
        return;
      }
      this.emitHud();
    }
  }

  // ---- PUBLIC API FOR REACT SHELL ----

  public startNewGame(fromUserGesture = true): void {
    if (fromUserGesture) {
      this.audio.unlock();
      this.audio.playUiClick();
    }
    this.loadSaveData(createDefaultSaveData());

    // Start directly inside Banco Central de España for the GTA-style Bank Heist Prologue!
    const bankPortal = INTERIOR_PORTALS.find((p) => p.id === 'int_banco_central');
    if (bankPortal) {
      this.insideInterior = bankPortal;
      this.returnExteriorPos = { x: 72, z: -10, heading: Math.PI };
      this.playerX = bankPortal.interiorCenter.x;
      this.playerY = 0;
      this.playerZ = bankPortal.interiorCenter.z + 2.8;
      this.playerHeading = Math.PI;
      this.camYaw = Math.PI;
      this.playerEmotion = 'decidido';
      this.gpsTarget = { x: -320, z: 173, label: 'Cámara Acorazada · Banco Central' };
    }
    this.syncPlayerAndCameraImmediate();

    this.playCutscene(
      'PRÓLOGO: GOLPE AL BANCO CENTRAL',
      [
        {
          durationSec: 2.8,
          camFrom: { x: 86, y: 7.5, z: -3 },
          camTo: { x: 72, y: 5.5, z: -8 },
          lookAt: { x: 72, y: 6.5, z: -24 },
          speaker: 'Diego "El Chino"',
          subtitle: 'Madrid, 15:12. Banco Central de España. Cinco minutos dentro y directos a Alcalá.',
          emotion: 'decidido',
        },
        {
          durationSec: 2.8,
          camFrom: { x: -315.4, y: 2.8, z: 185.6 },
          camTo: { x: -317.8, y: 2.1, z: 179.5 },
          lookAt: { x: -320, y: 1.4, z: 173 },
          speaker: 'Cámara Acorazada',
          subtitle: 'La puerta de acero ya está abierta. Acércate al fondo y recoge la bolsa del botín.',
          emotion: 'decidido',
        },
        {
          durationSec: 2.5,
          camFrom: { x: -322.2, y: 2.0, z: 181.2 },
          camTo: { x: -320.2, y: 1.85, z: 181.5 },
          lookAt: { x: -319.3, y: 1.65, z: 183.8 },
          speaker: 'Mateo Reyes',
          subtitle: 'Nadie sale herido si todo el mundo coopera. ¡Vamos a por el dinero!',
          emotion: 'decidido',
        },
      ],
      () => {
        this.notify('Prólogo activo: ve hacia el fondo de la cámara acorazada para recoger el botín');
      },
    );
  }

  public continueGame(saved: SaveData): void {
    this.audio.unlock();
    this.audio.playUiClick();
    this.loadSaveData(saved);
    this.setPhase('playing');
    this.syncPlayerAndCameraImmediate();
    this.notify(`Partida cargada · ${REGION_LABELS[this.currentRegion]}`);
    this.emitHud();
  }

  public travelToRegion(targetRegion: PlayableRegionId): void {
    this.audio.unlock();
    if (targetRegion === this.currentRegion) {
      this.setPhase('playing');
      return;
    }
    this.insideInterior = null;
    this.activeActivity = null;
    this.wantedLevel = 0;
    this.wantedCooldown = 0;
    this.playerRig.root.visible = true;

    const sp = REGION_SPAWN_POINTS[targetRegion];
    this.playerX = sp.x;
    this.playerZ = sp.z;
    this.playerHeading = sp.heading;
    this.camYaw = sp.heading;
    this.camPos.set(sp.x, 3.2, sp.z - 7.5);
    this.camTarget.set(sp.x, 1.85, sp.z);

    this.buildRegionWorld(targetRegion);
    const dist = getDistrictAt(this.playerX, this.playerZ, targetRegion);
    this.discoveredDistricts.add(dist);
    this.audio.playDoor();
    this.saveCurrentGame();
    this.notify(`Has llegado a ${REGION_LABELS[targetRegion]}`);
    this.setPhase('playing');
    this.syncPlayerAndCameraImmediate();
    this.onDataChange?.();
  }

  public startStreetRace(raceId: string): void {
    const race = STREET_RACES.find((r) => r.id === raceId);
    if (!race) return;
    this.audio.unlock();
    if (race.region !== this.currentRegion) {
      this.travelToRegion(race.region);
    }
    const first = race.checkpoints[0];
    this.activeActivity = {
      type: 'carrera',
      id: race.id,
      title: race.title,
      elapsedSec: 0,
      checkpointIdx: 0,
      totalCheckpoints: race.checkpoints.length,
      targetX: first.x,
      targetZ: first.z,
      rewardMoney: race.rewardMoney,
    };
    this.gpsTarget = { x: first.x, z: first.z, label: race.title };
    this.setPhase('playing');
    this.notify(`¡Carrera iniciada: ${race.title}! Meta: ${race.targetTimeSec}s`);
  }

  public startTaxiJob(): void {
    this.audio.unlock();
    const spots =
      this.currentRegion === 'barcelona'
        ? [
            { x: -32, z: 24, name: 'Chiringuito Barceloneta' },
            { x: 34, z: 10, name: 'Club Náutico' },
            { x: -72, z: -48, name: 'Eixample Oeste' },
          ]
        : this.currentRegion === 'guadarrama'
        ? [
            { x: -22, z: 9, name: 'Mesón de Navacerrada' },
            { x: 45, z: -45, name: 'Cruce del Observatorio' },
          ]
        : this.currentRegion === 'sevilla'
        ? [
            { x: 24, z: 18, name: 'Plaza de España' },
            { x: -70, z: -12, name: 'Taberna de Triana' },
            { x: 34, z: -17, name: 'Sastrería del Arenal' },
          ]
        : this.currentRegion === 'valencia'
        ? [
            { x: 24, z: 10, name: 'Ciutat de les Arts' },
            { x: -24, z: -22, name: 'Horchatería del Turia' },
            { x: 0, z: 36, name: 'Paseo de la Malvarrosa' },
          ]
        : [
            { x: 25, z: 54, name: 'Estación de Atocha' },
            { x: -45, z: -48, name: 'Callao / Gran Vía' },
            { x: 60, z: 25, name: 'Parque del Retiro' },
            { x: -25, z: 55, name: 'Polígono Sur' },
          ];
    const pick = spots[Math.floor(Math.random() * spots.length)];
    this.activeActivity = {
      type: 'taxi',
      id: `taxi_${Date.now()}`,
      title: `Carrera de Taxi → ${pick.name}`,
      elapsedSec: 0,
      checkpointIdx: 0,
      totalCheckpoints: 1,
      targetX: pick.x,
      targetZ: pick.z,
      rewardMoney: 95,
    };
    this.gpsTarget = { x: pick.x, z: pick.z, label: pick.name };
    this.setPhase('playing');
    this.notify(`Pasajero a bordo · Destino: ${pick.name}`);
  }

  public cancelActivity(): void {
    this.activeActivity = null;
    this.notify('Actividad cancelada');
    this.emitHud();
  }

  public summonSavedVehicle(kind: VehicleKind, color: string): void {
    if (this.insideInterior) return;
    this.audio.unlock();
    const sx = this.playerX + Math.cos(this.playerHeading) * 3.5;
    const sz = this.playerZ - Math.sin(this.playerHeading) * 3.5;
    const safe = resolveCircleVsAABBs(sx, sz, 1.4, this.activeColliders);
    this.spawnVehicle(kind, safe.x, safe.z, this.playerHeading, false, 0, 0, color);
    this.audio.playPickup();
    this.setPhase('playing');
    this.notify(`${VEHICLE_SPECS[kind].label} entregado junto a ti`);
  }

  public setPhase(next: GamePhase): void {
    this.phase = next;
    document.body.dataset.state =
      next === 'playing'
        ? 'playing'
        : next === 'cutscene'
        ? 'cutscene'
        : next === 'title'
        ? 'title'
        : next === 'gameover'
        ? 'gameover'
        : 'paused';
    if (next !== 'playing') {
      this.keys.clear();
      this.isPointerDown = false;
      if (next !== 'cutscene') {
        this.audio.silenceLoops();
      }
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    } else if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.emitHud();
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  public updateSettings(next: GameSettings): void {
    this.settings = { ...next };
    this.audio.applySettings(this.settings);
    this.applyQualitySettings();
    this.emitHud();
  }

  private applyQualitySettings(): void {
    if (!this.renderer) return;
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      return;
    }
    const q = this.settings.quality;
    const dpr = q === 'bajo' ? 1 : q === 'medio' ? 1.25 : Math.min(window.devicePixelRatio, q === 'ultra' ? 2 : 1.5);
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = q !== 'bajo';
    if (this.sunLight) this.sunLight.castShadow = q !== 'bajo';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  public setWeather(w: WeatherType, silent = false): void {
    this.weather = w;
    this.rainPoints.visible = w === 'lluvia' || w === 'tormenta';
    this.asphaltMat.roughness = w === 'lluvia' || w === 'tormenta' ? 0.25 : 0.85;
    if (!silent) this.notify(`Meteorología: ${w.toUpperCase()}`);
    this.emitHud();
  }

  public setTimeOfDay(hour: number): void {
    this.timeOfDay = ((hour % 24) + 24) % 24;
    this.emitHud();
  }

  public setGpsTarget(x: number, z: number, label: string): void {
    this.gpsTarget = { x, z, label };
    this.audio.playUiClick();
    this.notify(`Ruta GPS fijada: ${label}`);
    this.emitHud();
  }

  public clearGpsTarget(): void {
    this.gpsTarget = null;
    this.emitHud();
  }

  public toggleMute(): boolean {
    this.audio.unlock();
    const next = !this.audio.isMuted();
    this.audio.setMuted(next);
    return next;
  }

  public cycleRadioStation(): void {
    this.audio.unlock();
    const st = this.audio.cycleRadio();
    this.notify(`Emisora: ${st.name} (${st.genre})`);
    this.emitHud();
  }

  public acceptMission(missionId: string): void {
    const def = STORY_MISSIONS.find((m) => m.id === missionId);
    const prog = this.missions[missionId];
    if (!def || !prog) return;
    prog.status = 'active';
    this.activeMissionId = missionId;
    this.activeDialogue = null;

    if (missionId === 'm4_sirenas_madrid') {
      this.raiseWanted(2);
    }
    if (def.region !== this.currentRegion) {
      this.travelToRegion(def.region);
    }

    const firstObj = def.objectives[0];
    if (firstObj?.targetX !== undefined && firstObj?.targetZ !== undefined) {
      this.gpsTarget = { x: firstObj.targetX, z: firstObj.targetZ, label: def.title };
    }
    this.audio.playUiClick();
    this.setPhase('playing');
    this.notify(`Misión iniciada: ${def.title}`);
    this.onDataChange?.();
  }

  public closeDialogue(): void {
    this.activeDialogue = null;
    this.setPhase('playing');
  }

  public getReputationPriceMultiplier(): number {
    if (this.reputation.recognisedByPublic) return 1.2;
    if (this.reputation.honor >= 30) return 0.85;
    return 1.0;
  }

  public buyShopItem(item: ShopItem): { ok: boolean; message: string } {
    this.audio.unlock();
    const mult = this.getReputationPriceMultiplier();
    const effectivePrice = item.price > 0 ? Math.round(item.price * mult) : 0;
    const adjustedItem: ShopItem = { ...item, price: effectivePrice };
    const check = validateAndApplyPurchase(this.playerMoney, adjustedItem);
    if (!check.ok) {
      return { ok: false, message: check.reason || 'Dinero insuficiente' };
    }
    this.playerMoney = check.newMoney;

    if (item.healthRestore) {
      this.playerHealth = Math.min(this.playerMaxHealth, this.playerHealth + item.healthRestore);
      if (item.id === 'piso_descanso') this.timeOfDay = (this.timeOfDay + 4) % 24;
    }
    if (item.outfitColor && item.outfitName) {
      this.outfitColor = item.outfitColor;
      this.outfitName = item.outfitName;
      this.playerRig.jacketMat.color.set(item.outfitColor);
      this.reputation = applyReputationEvent(this.reputation, { type: 'disguise_outfit' });
    }
    if (item.repairAll && this.lastVehicleIdx !== null && this.vehicles[this.lastVehicleIdx]) {
      this.vehicles[this.lastVehicleIdx].state.health = 100;
    }
    if (item.vehicleColor && this.lastVehicleIdx !== null && this.vehicles[this.lastVehicleIdx]) {
      const veh = this.vehicles[this.lastVehicleIdx];
      veh.state.color = item.vehicleColor;
      veh.rig.bodyPaintMat.color.set(item.vehicleColor);
    }
    if (item.spawnKind) {
      const portal = this.insideInterior;
      const sx = portal ? portal.doorX : this.returnExteriorPos.x;
      const sz = portal ? portal.doorZ - 5 : this.returnExteriorPos.z - 5;
      const idx = this.spawnVehicle(item.spawnKind, sx, sz, 0, false);
      this.lastVehicleIdx = idx;
      this.savedVehicles.push({
        kind: item.spawnKind,
        color: VEHICLE_SPECS[item.spawnKind].primaryColor,
        label: VEHICLE_SPECS[item.spawnKind].label,
      });
    }
    if (item.category === 'comida' && item.price > 0) {
      const existing = this.inventory.find((i) => i.id === item.id);
      if (existing) existing.quantity += 1;
      else this.inventory.push({ id: item.id, name: item.name, quantity: 1, healthRestore: item.healthRestore });
    }

    this.audio.playPickup();
    this.saveCurrentGame();
    this.onDataChange?.();
    this.emitHud();
    return {
      ok: true,
      message: item.outfitColor
        ? `Atuendo equipado: ${item.outfitName}. Ya no te reconocen en la calle.`
        : `Comprado: ${item.name} (${effectivePrice} €)`,
    };
  }

  public useInventoryItem(itemId: string): boolean {
    const idx = this.inventory.findIndex((i) => i.id === itemId);
    if (idx < 0 || this.inventory[idx].quantity <= 0) return false;
    const item = this.inventory[idx];
    if (item.healthRestore) {
      this.playerHealth = Math.min(this.playerMaxHealth, this.playerHealth + item.healthRestore);
    }
    item.quantity -= 1;
    if (item.quantity <= 0) this.inventory.splice(idx, 1);
    this.audio.playPickup();
    this.emitHud();
    this.onDataChange?.();
    return true;
  }

  public exitCurrentInterior(): void {
    if (!this.insideInterior) return;
    this.playerX = this.returnExteriorPos.x;
    this.playerZ = this.returnExteriorPos.z;
    this.playerHeading = this.returnExteriorPos.heading;
    this.insideInterior = null;
    this.audio.playDoor();
    if (this.phase === 'shop') this.setPhase('playing');
    else this.emitHud();
  }

  public respawnAfterGameOver(): void {
    const wasArrested = this.gameOverReason === 'detenido';
    if (wasArrested) {
      this.reputation = applyReputationEvent(this.reputation, { type: 'arrested' });
    }
    this.playerHealth = 100;
    this.playerStamina = 100;
    this.wantedLevel = 0;
    this.wantedCooldown = 0;
    this.arrestTimer = 0;
    this.heistAlarmActive = false;
    this.playerRig.lootBag.visible = false;
    this.gameOverReason = null;
    this.activeVehicleIdx = null;
    this.insideInterior = null;
    this.activeActivity = null;
    this.playerRig.root.visible = true;
    const sp = REGION_SPAWN_POINTS[this.currentRegion];
    this.playerX = sp.x;
    this.playerZ = sp.z;
    this.playerMoney = Math.max(0, this.playerMoney - 50);
    this.setPhase('playing');
    this.notify(
      wasArrested
        ? 'Has pagado fianza en comisaría (-50 €). La prensa recuerda tu historial.'
        : 'Has salido del centro médico (-50 €)',
    );
    this.saveCurrentGame();
    this.onDataChange?.();
  }

  public getSnapshotData(): {
    save: SaveData;
    messages: PhoneMessage[];
    missions: MissionDef[];
    missionProgress: Record<string, MissionProgress>;
    discoveredDistricts: DistrictId[];
    collectedIds: string[];
    inventory: InventoryItem[];
  } {
    return {
      save: this.buildSaveData(),
      messages: this.messages,
      missions: STORY_MISSIONS,
      missionProgress: this.missions,
      discoveredDistricts: Array.from(this.discoveredDistricts),
      collectedIds: Array.from(this.collectedIds),
      inventory: this.inventory,
    };
  }

  public saveCurrentGame(): boolean {
    const ok = saveGameToStorage(this.buildSaveData());
    if (ok) this.notify('Partida guardada en este dispositivo');
    return ok;
  }

  private buildSaveData(): SaveData {
    return {
      version: 3,
      timestamp: new Date().toISOString(),
      currentRegion: this.currentRegion,
      prologueCompleted: this.prologueCompleted,
      player: {
        x: this.insideInterior ? this.returnExteriorPos.x : this.playerX,
        z: this.insideInterior ? this.returnExteriorPos.z : this.playerZ,
        heading: this.playerHeading,
        health: Math.round(this.playerHealth),
        stamina: Math.round(this.playerStamina),
        money: Math.round(this.playerMoney),
        outfitColor: this.outfitColor,
        outfitName: this.outfitName,
      },
      reputation: {
        ...this.reputation,
        killedFamousPeople: [...this.reputation.killedFamousPeople],
        newsHeadlines: [...this.reputation.newsHeadlines],
      },
      timeOfDay: this.timeOfDay,
      weather: this.weather,
      discoveredDistricts: Array.from(this.discoveredDistricts),
      collectedIds: Array.from(this.collectedIds),
      missions: JSON.parse(JSON.stringify(this.missions)) as Record<string, MissionProgress>,
      activeMissionId: this.activeMissionId,
      inventory: [...this.inventory],
      savedVehicles: [...this.savedVehicles],
      bestRaceTimes: { ...this.bestRaceTimes },
      stats: { ...this.stats },
    };
  }

  private loadSaveData(data: SaveData): void {
    this.collectedIds = new Set(data.collectedIds);
    this.buildRegionWorld(data.currentRegion || 'madrid');

    this.prologueCompleted = !!data.prologueCompleted;
    this.reputation = {
      ...createDefaultReputation(),
      ...(data.reputation || {}),
      killedFamousPeople: [...(data.reputation?.killedFamousPeople || [])],
      newsHeadlines: [...(data.reputation?.newsHeadlines || createDefaultReputation().newsHeadlines)],
    };
    this.heistAlarmActive = false;
    this.heistSpotted = false;
    this.activeCutscene = null;
    this.playerEmotion = 'neutro';

    this.playerX = data.player.x;
    this.playerZ = data.player.z;
    this.playerY = 0;
    this.playerHeading = data.player.heading;
    this.playerHealth = data.player.health;
    this.playerStamina = data.player.stamina;
    this.playerMoney = data.player.money;
    this.outfitColor = data.player.outfitColor;
    this.outfitName = data.player.outfitName;
    this.playerRig.jacketMat.color.set(this.outfitColor);
    this.playerRig.lootBag.visible = false;
    this.playerRig.root.visible = true;
    this.activeVehicleIdx = null;
    this.insideInterior = null;
    this.activeActivity = null;
    this.wantedLevel = 0;
    this.wantedCooldown = 0;
    this.gameOverReason = null;

    this.timeOfDay = data.timeOfDay;
    this.setWeather(data.weather, true);
    this.discoveredDistricts = new Set(data.discoveredDistricts);
    this.missions = JSON.parse(JSON.stringify(data.missions)) as Record<string, MissionProgress>;
    this.activeMissionId = data.activeMissionId;
    this.inventory = [...data.inventory];
    this.savedVehicles = [...data.savedVehicles];
    this.bestRaceTimes = { ...(data.bestRaceTimes || {}) };
    this.stats = { ...data.stats };

    this.camYaw = this.playerHeading;
    this.camPitch = 0.16;
    this.syncPlayerAndCameraImmediate();
    this.emitHud();
  }

  private syncPlayerAndCameraImmediate(): void {
    const groundY = this.insideInterior ? 0 : 0.14;
    this.playerRig.root.position.set(this.playerX, groundY, this.playerZ);
    this.playerRig.root.rotation.y = this.playerHeading;
    const dist = this.insideInterior ? 4.1 : this.settings.cameraDistance;
    let cx = this.playerX - Math.sin(this.camYaw) * Math.cos(this.camPitch) * dist;
    let cy = 1.82 + Math.sin(this.camPitch) * dist + 0.35;
    let cz = this.playerZ - Math.cos(this.camYaw) * Math.cos(this.camPitch) * dist;
    if (this.insideInterior) {
      const ic = this.insideInterior.interiorCenter;
      cx = THREE.MathUtils.clamp(cx, ic.x - 7.1, ic.x + 7.1);
      cy = THREE.MathUtils.clamp(cy, 1.0, 4.1);
      cz = THREE.MathUtils.clamp(cz, ic.z - 7.1, ic.z + 7.1);
    }
    this.camPos.set(cx, cy, cz);
    this.camTarget.set(this.playerX, 1.82, this.playerZ);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);
    if (this.phase === 'playing') {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public setTouchInput(partial: Partial<TouchInputState>): void {
    Object.assign(this.touchInput, partial);
  }

  public addTouchLookDelta(dx: number, dy: number): void {
    this.touchInput.lookDeltaX += dx;
    this.touchInput.lookDeltaY += dy;
  }

  public triggerTouchAction(action: 'jump' | 'interact' | 'radio' | 'horn' | 'taxi' | 'attack'): void {
    if (action === 'jump') this.justPressed.add('Space');
    if (action === 'interact') this.justPressed.add('KeyE');
    if (action === 'radio') this.justPressed.add('KeyR');
    if (action === 'horn') this.justPressed.add('KeyH');
    if (action === 'taxi') this.justPressed.add('KeyF');
    if (action === 'attack') this.justPressed.add('KeyQ');
  }

  public setOrientationBlocked(blocked: boolean): void {
    this.orientationBlocked = blocked;
    if (blocked) {
      this.keys.clear();
      this.isPointerDown = false;
      this.touchInput.moveX = 0;
      this.touchInput.moveY = 0;
      this.touchInput.sprint = false;
      this.touchInput.gas = 0;
      this.touchInput.brake = 0;
      this.touchInput.handbrake = false;
      this.audio.silenceLoops();
    }
  }

  // ---- EVENTS & LOOP ----

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (this.orientationBlocked) return;
    this.audio.unlock();
    if (!this.keys.has(e.code)) {
      this.justPressed.add(e.code);
    }
    this.keys.add(e.code);

    if (this.phase === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
      e.preventDefault();
      this.startNewGame();
      return;
    }

    if (this.phase === 'cutscene' && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape')) {
      e.preventDefault();
      this.skipCutscene();
      return;
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.phase === 'playing') this.setPhase('paused');
      else if (this.phase === 'paused' || this.phase === 'phone' || this.phase === 'map' || this.phase === 'shop') {
        this.setPhase('playing');
      } else if (this.phase === 'dialogue') this.closeDialogue();
      return;
    }

    if (this.phase === 'playing') {
      if (e.code === 'KeyM') this.setPhase('map');
      if (e.code === 'KeyT') this.setPhase('phone');
      if (e.code === 'KeyN') this.toggleMute();
    } else if (this.phase === 'map' && e.code === 'KeyM') {
      this.setPhase('playing');
    } else if (this.phase === 'phone' && e.code === 'KeyT') {
      this.setPhase('playing');
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.isPointerDown = false;
  };

  private handleMouseDown = (e: MouseEvent): void => {
    this.audio.unlock();
    if (this.phase !== 'playing') return;
    if (e.target !== this.renderer.domElement) return;
    this.isPointerDown = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (this.phase !== 'playing') return;
    let dx = 0;
    let dy = 0;
    if (document.pointerLockElement === this.renderer.domElement) {
      dx = e.movementX;
      dy = e.movementY;
    } else if (this.isPointerDown) {
      dx = e.clientX - this.lastPointerX;
      dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
    if (dx !== 0 || dy !== 0) {
      const sens = 0.0042 * this.settings.mouseSensitivity;
      this.camYaw -= dx * sens;
      const ySign = this.settings.invertY ? -1 : 1;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * sens * ySign, -0.18, 1.05);
    }
  };

  private handleMouseUp = (): void => {
    this.isPointerDown = false;
  };

  private handleWheel = (e: WheelEvent): void => {
    if (this.phase !== 'playing') return;
    this.settings.cameraDistance = THREE.MathUtils.clamp(
      this.settings.cameraDistance + Math.sign(e.deltaY) * 0.7,
      4.5,
      14,
    );
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mouseup', this.handleMouseUp);
    this.renderer.domElement.addEventListener('wheel', this.handleWheel, { passive: true });
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min((now - this.lastFrameMs) / 1000, 0.05);
    this.lastFrameMs = now;
    this.elapsed += dt;

    if (this.orientationBlocked) {
      // Freeze gameplay and title interaction while phone is held vertically
    } else if (this.phase === 'title') {
      this.updateTitleFlyover(dt);
      this.updateTrafficAndPeds(dt, false);
    } else if (this.phase === 'cutscene') {
      this.updateCutscene(dt);
    } else if (this.phase === 'playing') {
      this.updateGameplay(dt);
    }

    this.updateTrafficLightsAndProps(dt);
    this.updateAtmosphere(dt);
    this.renderer.render(this.scene, this.camera);

    this.justPressed.clear();
    this.touchInput.lookDeltaX = 0;
    this.touchInput.lookDeltaY = 0;

    this.scheduleNextFrame();
  }

  private updateTitleFlyover(dt: number): void {
    this.flyoverAngle += dt * 0.14;
    const radius = 36;
    this.camera.position.set(
      Math.cos(this.flyoverAngle) * radius,
      14.5 + Math.sin(this.flyoverAngle * 2) * 1.8,
      Math.sin(this.flyoverAngle) * radius,
    );
    this.camera.lookAt(0, 4.5, 6);
  }

  private updateTrafficLightsAndProps(dt: number): void {
    for (const tl of this.trafficLights) {
      const phase = getTrafficLightPhase(this.elapsed, tl.axis);
      tl.redMat.emissiveIntensity = phase === 'rojo' ? 2.2 : 0.15;
      tl.amberMat.emissiveIntensity = phase === 'ambar' ? 2.2 : 0.15;
      tl.greenMat.emissiveIntensity = phase === 'verde' ? 2.2 : 0.15;
    }
    if (this.observatoryDish) {
      this.observatoryDish.rotation.y += dt * 0.25;
    }
  }

  private updateGameplay(dt: number): void {
    this.timeOfDay = (this.timeOfDay + dt * (1 / 60)) % 24;
    if (this.punchAnimTimer > 0) this.punchAnimTimer = Math.max(0, this.punchAnimTimer - dt);
    if (this.happyTimer > 0) this.happyTimer = Math.max(0, this.happyTimer - dt);

    if (this.notificationTimer > 0) {
      this.notificationTimer -= dt;
      if (this.notificationTimer <= 0) this.notificationText = null;
    }

    const gp = this.pollGamepad(dt);

    if (this.touchInput.lookDeltaX !== 0 || this.touchInput.lookDeltaY !== 0) {
      this.camYaw -= this.touchInput.lookDeltaX * 0.005 * this.settings.mouseSensitivity;
      const ySign = this.settings.invertY ? -1 : 1;
      this.camPitch = THREE.MathUtils.clamp(
        this.camPitch + this.touchInput.lookDeltaY * 0.005 * this.settings.mouseSensitivity * ySign,
        -0.18,
        1.05,
      );
    }

    if (this.justPressed.has('KeyE') || gp.interactPressed) {
      this.handleInteractAction();
    }

    if (this.justPressed.has('KeyQ') && this.activeVehicleIdx === null) {
      this.handleAttackAction();
    }

    if (this.justPressed.has('KeyR') && this.activeVehicleIdx !== null) {
      this.cycleRadioStation();
    }

    // Taxi quick job [F] when inside a Taxi or Furgón
    if (this.justPressed.has('KeyF') && this.activeVehicleIdx !== null) {
      const v = this.vehicles[this.activeVehicleIdx]?.state;
      if (v && (v.kind === 'taxi' || v.kind === 'furgon') && !this.activeActivity) {
        this.startTaxiJob();
      }
    }

    // Car horn [H]
    if (this.justPressed.has('KeyH') && this.activeVehicleIdx !== null) {
      this.audio.playHorn();
      for (const { state: npc } of this.npcs) {
        if (npc.alive && (npc.role === 'peaton' || npc.role === 'famoso') && Math.hypot(npc.x - this.playerX, npc.z - this.playerZ) < 10) {
          npc.state = 'huir';
          npc.emotion = 'asustado';
          npc.targetX = npc.x + (npc.x - this.playerX) * 1.8;
          npc.targetZ = npc.z + (npc.z - this.playerZ) * 1.8;
        }
      }
    }

    if (this.activeVehicleIdx !== null) {
      this.updateDriving(dt, gp);
    } else {
      this.updateOnFoot(dt, gp);
    }

    if (!this.insideInterior) {
      this.updateTrafficAndPeds(dt, true);
      this.updatePoliceSystem(dt);
      this.updateActiveActivity(dt);
    } else {
      // Animate bank/interior NPCs' subtle reactions & facial blinking
      for (const { state: npc, rig } of this.npcs) {
        if (Math.abs(npc.x) > 250 && npc.alive) {
          setCharacterEmotion(rig, npc.emotion, (this.elapsed * 0.35 + npc.appearanceSeed * 0.17) % 1);
          rig.bodyGroup.position.y = Math.sin(this.elapsed * 3.5 + npc.appearanceSeed) * 0.015;
        }
      }
    }

    // Always evaluate active mission objectives (supports interior vault loot!)
    this.updateCollectiblesAndMissions(dt);
    this.updateThirdPersonCamera(dt);

    // Player live facial emotion
    if (this.punchAnimTimer > 0) this.playerEmotion = 'enfadado';
    else if (this.heistAlarmActive || this.wantedLevel > 0 || this.activeActivity) this.playerEmotion = 'decidido';
    else if (this.happyTimer > 0) this.playerEmotion = 'feliz';
    else this.playerEmotion = 'neutro';
    setCharacterEmotion(this.playerRig, this.playerEmotion, (this.elapsed * 0.37) % 1);

    const activeVeh = this.activeVehicleIdx !== null ? this.vehicles[this.activeVehicleIdx]?.state : null;
    const anySiren = this.wantedLevel > 0 && !this.insideInterior;
    const heistOrChaseActive = this.heistAlarmActive || this.wantedLevel > 0 || this.activeMissionId === 'm0_atraco_banco';
    this.audio.updateLoops(
      dt,
      !!activeVeh,
      activeVeh ? Math.abs(activeVeh.speed) : 0,
      anySiren,
      activeVeh ? 0 : this.playerSpeed,
      this.elapsed,
      heistOrChaseActive,
    );

    if (!this.insideInterior) {
      const dist = getDistrictAt(this.playerX, this.playerZ, this.currentRegion);
      if (!this.discoveredDistricts.has(dist)) {
        this.discoveredDistricts.add(dist);
        this.notify(`Zona descubierta: ${DISTRICT_LABELS[dist]}`);
      }
    }

    for (const m of this.collectibleMeshes.values()) {
      if (m.visible) {
        m.rotation.y += dt * 1.8;
        m.position.y = 1.2 + Math.sin(this.elapsed * 3) * 0.14;
      }
    }
    this.updateMissionBeacon(dt);

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.1) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private pollGamepad(dt: number): {
    moveX: number;
    moveY: number;
    sprint: boolean;
    jumpPressed: boolean;
    interactPressed: boolean;
  } {
    const res = { moveX: 0, moveY: 0, sprint: false, jumpPressed: false, interactPressed: false };
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads?.[0];
    if (!pad) {
      this.gamepadConnected = false;
      return res;
    }
    this.gamepadConnected = true;
    const dz = 0.16;
    res.moveX = Math.abs(pad.axes[0] || 0) > dz ? pad.axes[0] : 0;
    res.moveY = Math.abs(pad.axes[1] || 0) > dz ? -pad.axes[1] : 0;
    const rx = Math.abs(pad.axes[2] || 0) > dz ? pad.axes[2] : 0;
    const ry = Math.abs(pad.axes[3] || 0) > dz ? pad.axes[3] : 0;
    res.sprint = !!pad.buttons[2]?.pressed || !!pad.buttons[10]?.pressed;

    this.camYaw -= rx * 2.2 * dt * this.settings.mouseSensitivity;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + ry * 1.6 * dt, -0.18, 1.05);
    return res;
  }

  private updateOnFoot(
    dt: number,
    gp: { moveX: number; moveY: number; sprint: boolean; jumpPressed: boolean },
  ): void {
    let inX = gp.moveX + this.touchInput.moveX;
    let inZ = gp.moveY + this.touchInput.moveY;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inZ += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inZ -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inX += 1;

    const mag = Math.hypot(inX, inZ);
    if (mag > 1) {
      inX /= mag;
      inZ /= mag;
    }

    const wantsSprint =
      this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || gp.sprint || this.touchInput.sprint;
    const canSprint = wantsSprint && this.playerStamina > 4 && mag > 0.1;
    if (canSprint) this.playerStamina = Math.max(0, this.playerStamina - 22 * dt);
    else this.playerStamina = Math.min(100, this.playerStamina + 16 * dt);

    const targetSpeed = mag > 0.1 ? (canSprint ? 8.6 : 4.7) * mag : 0;
    this.playerSpeed = THREE.MathUtils.damp(this.playerSpeed, targetSpeed, 12, dt);

    if (mag > 0.1) {
      const forwardX = Math.sin(this.camYaw);
      const forwardZ = Math.cos(this.camYaw);
      const rightX = -Math.cos(this.camYaw);
      const rightZ = Math.sin(this.camYaw);

      const moveDirX = forwardX * inZ + rightX * inX;
      const moveDirZ = forwardZ * inZ + rightZ * inX;
      const targetHeading = Math.atan2(moveDirX, moveDirZ);

      let diff = targetHeading - this.playerHeading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerHeading += diff * (1 - Math.exp(-14 * dt));

      const nextX = this.playerX + Math.sin(this.playerHeading) * this.playerSpeed * dt;
      let nextZ = this.playerZ + Math.cos(this.playerHeading) * this.playerSpeed * dt;
      this.stats.distanceWalked += this.playerSpeed * dt;

      if (this.insideInterior) {
        const ic = this.insideInterior.interiorCenter;
        this.playerX = THREE.MathUtils.clamp(nextX, ic.x - 7.1, ic.x + 7.1);
        this.playerZ = THREE.MathUtils.clamp(nextZ, ic.z - 7.1, ic.z + 7.1);
        if (this.playerZ > ic.z + 5.7 && Math.abs(this.playerX - ic.x) < 1.3) {
          this.exitCurrentInterior();
          return;
        }
      } else {
        // Keep pedestrians out of deep sea / river unless on bridge or pier
        if (this.currentRegion === 'barcelona' && nextZ > 39 && Math.abs(nextX - 22) > 10) {
          nextZ = 39;
        } else if (this.currentRegion === 'valencia' && nextZ > 52 && Math.abs(nextX) > 7) {
          nextZ = 52;
        } else if (
          this.currentRegion === 'sevilla' &&
          nextX > -46.2 &&
          nextX < -31.8 &&
          Math.abs(nextZ) > 6.5
        ) {
          const pushX = nextX < -39 ? -46.3 : -31.7;
          this.playerX = pushX;
          this.playerZ = nextZ;
          return;
        }
        const resolved = resolveCircleVsAABBs(nextX, nextZ, 0.52, this.activeColliders);
        const vehRes = resolveCircleVsVehicles(resolved.x, resolved.z, 0.52, this.getVehicleOBBs());
        const finalRes = vehRes.collided
          ? resolveCircleVsAABBs(vehRes.x, vehRes.z, 0.52, this.activeColliders)
          : vehRes;
        this.playerX = finalRes.x;
        this.playerZ = finalRes.z;
      }
    } else if (!this.insideInterior) {
      // Even if player stands still, moving cars push player aside solidly
      const vehRes = resolveCircleVsVehicles(this.playerX, this.playerZ, 0.52, this.getVehicleOBBs());
      if (vehRes.collided) {
        const safe = resolveCircleVsAABBs(vehRes.x, vehRes.z, 0.52, this.activeColliders);
        this.playerX = safe.x;
        this.playerZ = safe.z;
      }
    }

    if ((this.justPressed.has('Space') || gp.jumpPressed) && this.playerGrounded) {
      this.playerVy = 6.6;
      this.playerGrounded = false;
      this.audio.playJump();
      this.playerRig.bodyGroup.scale.set(0.86, 1.16, 0.86);
    }
    const groundY = this.insideInterior ? 0 : 0.14;
    if (!this.playerGrounded) {
      this.playerVy -= 18.5 * dt;
      this.playerY += this.playerVy * dt;
      if (this.playerY <= groundY) {
        this.playerY = groundY;
        this.playerVy = 0;
        this.playerGrounded = true;
        this.playerRig.bodyGroup.scale.set(1.18, 0.82, 1.18);
      }
    } else {
      this.playerY = groundY;
    }

    this.playerRig.bodyGroup.scale.x = THREE.MathUtils.damp(this.playerRig.bodyGroup.scale.x, 1, 14, dt);
    this.playerRig.bodyGroup.scale.y = THREE.MathUtils.damp(this.playerRig.bodyGroup.scale.y, 1, 14, dt);
    this.playerRig.bodyGroup.scale.z = THREE.MathUtils.damp(this.playerRig.bodyGroup.scale.z, 1, 14, dt);

    if (this.punchAnimTimer > 0) {
      this.playerRig.rightArm.rotation.x = -1.75;
      this.playerRig.leftArm.rotation.x = 0.35;
    } else if (this.playerSpeed > 0.25 && this.playerGrounded) {
      this.playerWalkPhase += this.playerSpeed * dt * 2.1;
      const swing = Math.sin(this.playerWalkPhase) * Math.min(0.85, this.playerSpeed * 0.11);
      this.playerRig.leftLeg.rotation.x = swing;
      this.playerRig.rightLeg.rotation.x = -swing;
      this.playerRig.leftArm.rotation.x = -swing * 0.75;
      this.playerRig.rightArm.rotation.x = swing * 0.75;
    } else {
      this.playerRig.leftLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.leftLeg.rotation.x, 0, 10, dt);
      this.playerRig.rightLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.rightLeg.rotation.x, 0, 10, dt);
      this.playerRig.leftArm.rotation.x = THREE.MathUtils.damp(this.playerRig.leftArm.rotation.x, 0, 10, dt);
      this.playerRig.rightArm.rotation.x = THREE.MathUtils.damp(this.playerRig.rightArm.rotation.x, 0, 10, dt);
    }

    this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.root.rotation.y = this.playerHeading;
  }

  private updateDriving(dt: number, gp: { moveX: number; moveY: number }): void {
    const item = this.vehicles[this.activeVehicleIdx!];
    if (!item) return;
    const v = item.state;
    const spec = VEHICLE_SPECS[v.kind];

    let throttle = gp.moveY + this.touchInput.moveY + this.touchInput.gas - this.touchInput.brake;
    let steer = -(gp.moveX + this.touchInput.moveX);
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) throttle -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer -= 1;
    const handbrake = this.keys.has('Space') || this.touchInput.handbrake;

    throttle = THREE.MathUtils.clamp(throttle, -1, 1);
    steer = THREE.MathUtils.clamp(steer, -1, 1);

    if (handbrake) {
      v.speed = THREE.MathUtils.damp(v.speed, 0, 8, dt);
    } else if (throttle > 0.05) {
      v.speed = Math.min(spec.maxSpeed, v.speed + spec.accel * throttle * dt);
    } else if (throttle < -0.05) {
      if (v.speed > 0.8) v.speed = Math.max(0, v.speed + spec.brake * throttle * dt);
      else v.speed = Math.max(-spec.maxSpeed * 0.42, v.speed + spec.accel * 0.65 * throttle * dt);
    } else {
      v.speed = THREE.MathUtils.damp(v.speed, 0, 1.8, dt);
    }

    const steerFactor = Math.min(1, Math.abs(v.speed) / 5.5) * (v.speed >= 0 ? 1 : -1);
    v.heading += steer * spec.turnSpeed * steerFactor * dt;
    v.steerAngle = THREE.MathUtils.damp(v.steerAngle, steer * 0.42, 12, dt);

    const prevX = v.x;
    const prevZ = v.z;
    let nextX = v.x + Math.sin(v.heading) * v.speed * dt;
    let nextZ = v.z + Math.cos(v.heading) * v.speed * dt;

    if (v.isBoat) {
      if (this.currentRegion === 'sevilla') {
        nextX = THREE.MathUtils.clamp(nextX, -44.5, -33.5);
        nextZ = THREE.MathUtils.clamp(nextZ, -115, 115);
      } else if (this.currentRegion === 'valencia') {
        nextZ = Math.max(54, nextZ);
      } else {
        nextZ = Math.max(41, nextZ);
      }
      v.y = Math.sin(this.elapsed * 2.5) * 0.08;
    } else if (this.currentRegion === 'barcelona' && nextZ > 36) {
      nextZ = 36;
    } else if (this.currentRegion === 'valencia' && nextZ > 50) {
      nextZ = 50;
    } else if (
      this.currentRegion === 'sevilla' &&
      nextX > -46 &&
      nextX < -32 &&
      Math.abs(nextZ) > 6.5
    ) {
      nextX = v.x;
    }

    const resolved = resolveCircleVsAABBs(nextX, nextZ, spec.width * 0.62, this.activeColliders);
    if (resolved.collided && Math.abs(v.speed) > 4.5) {
      const impact = Math.abs(v.speed) / spec.maxSpeed;
      this.audio.playImpact(impact);
      this.camTrauma = Math.min(1, this.camTrauma + impact * 0.45);
      v.health = Math.max(15, v.health - impact * 9);
      v.speed *= -0.28;
    }
    v.x = resolved.x;
    v.z = resolved.z;

    this.stats.distanceDriven += Math.hypot(v.x - prevX, v.z - prevZ);
    this.playerX = v.x;
    this.playerZ = v.z;
    this.playerHeading = v.heading;

    v.wheelSpin += v.speed * dt * 2.4;
    const targetRoll =
      v.kind === 'moto'
        ? -steer * Math.min(0.32, Math.abs(v.speed) * 0.015)
        : steer * Math.min(0.09, Math.abs(v.speed) * 0.003);
    const targetPitch = -throttle * (v.kind === 'lancha' ? 0.08 : 0.035);
    v.rollAngle = THREE.MathUtils.damp(v.rollAngle, targetRoll, 9, dt);
    v.pitchAngle = THREE.MathUtils.damp(v.pitchAngle, targetPitch, 9, dt);

    this.syncVehicleRig(item.rig, v);

    if (!this.isPointerDown && Math.abs(v.speed) > 2.5) {
      let yawDiff = v.heading - this.camYaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      this.camYaw += yawDiff * (1 - Math.exp(-2.4 * dt));
    }
  }

  private syncVehicleRig(rig: VehicleRig, v: VehicleRuntime): void {
    rig.root.position.set(v.x, v.y, v.z);
    rig.root.rotation.y = v.heading;
    rig.bodyGroup.rotation.z = v.rollAngle;
    rig.bodyGroup.rotation.x = v.pitchAngle;
    for (const p of rig.frontPivots) p.rotation.y = v.steerAngle;
    for (const w of rig.wheels) w.rotation.x = v.wheelSpin;
    if (rig.sirenRedMat && rig.sirenBlueMat) {
      if (v.sirenActive) {
        const flash = Math.sin(this.elapsed * 16) > 0;
        rig.sirenRedMat.emissiveIntensity = flash ? 2.4 : 0.2;
        rig.sirenBlueMat.emissiveIntensity = flash ? 0.2 : 2.4;
      } else {
        rig.sirenRedMat.emissiveIntensity = 0.25;
        rig.sirenBlueMat.emissiveIntensity = 0.25;
      }
    }
  }

  private getVehicleOBBs(): VehicleOBB[] {
    return this.vehicles.map(({ state }) => {
      const spec = VEHICLE_SPECS[state.kind];
      return {
        id: state.id,
        x: state.x,
        z: state.z,
        heading: state.heading,
        length: spec.length,
        width: spec.width,
        speed: state.speed,
      };
    });
  }

  private handleAttackAction(): void {
    this.punchAnimTimer = 0.28;
    this.audio.playPunch();
    let bestNpc: NPCRuntime | null = null;
    let bestDist = 2.4;
    for (const { state } of this.npcs) {
      if (!state.alive || state.role === 'complice' || state.role === 'mision') continue;
      const d = Math.hypot(state.x - this.playerX, state.z - this.playerZ);
      if (d < bestDist) {
        bestDist = d;
        bestNpc = state;
      }
    }
    if (!bestNpc) return;
    this.damageNpc(bestNpc, 50, 'golpe');
  }

  private damageNpc(npc: NPCRuntime, dmg: number, source: 'golpe' | 'vehiculo'): void {
    if (!npc.alive) return;
    npc.health = Math.max(0, npc.health - dmg);
    npc.emotion = 'asustado';
    npc.state = 'huir';
    npc.speechBubble = source === 'vehiculo' ? '¡Cuidado con el coche!' : '¡Oye! ¡Qué haces!';
    npc.speechTimer = 3.0;
    this.audio.playImpact(0.7);

    // Witness check: another living citizen within 24m OR police within 36m
    let witnessed = false;
    for (const { state: other } of this.npcs) {
      if (!other.alive || other.id === npc.id) continue;
      const d = Math.hypot(other.x - npc.x, other.z - npc.z);
      if (d < 24) {
        witnessed = true;
        other.emotion = 'sorpresa';
        other.speechBubble = npc.isFamous ? `¡Ha atacado a ${npc.name}!` : '¡Policía! ¡Ayuda!';
        other.speechTimer = 3.8;
      }
    }
    for (const { state: v } of this.vehicles) {
      if (v.isPolice && Math.hypot(v.x - npc.x, v.z - npc.z) < 36) {
        witnessed = true;
      }
    }

    if (npc.health > 0) {
      if (witnessed) this.raiseWanted(1);
      return;
    }

    // NPC knocked out / killed
    npc.alive = false;
    npc.speed = 0;
    if (npc.isFamous) {
      this.reputation = applyReputationEvent(this.reputation, {
        type: 'kill_famous',
        name: npc.name,
        caughtOrWitnessed: witnessed,
      });
      if (witnessed) {
        this.wantedLevel = Math.max(this.wantedLevel, 4);
        this.wantedCooldown = 28;
        this.notify(`¡ESCÁNDALO NACIONAL! Testigos vieron el ataque a ${npc.name}. Te recordarán en toda España.`);
      } else {
        this.notify(`Has eliminado a ${npc.name} sin testigos directos.`);
      }
    } else {
      this.reputation = applyReputationEvent(this.reputation, {
        type: 'kill_citizen',
        witnessed,
      });
      if (witnessed) {
        this.raiseWanted(2);
        this.notify('Testigos han dado tu descripción a la Policía Nacional.');
      } else {
        this.notify('Incidente sin testigos cercanos.');
      }
    }
    this.saveCurrentGame();
    this.onDataChange?.();
  }

  private handleInteractAction(): void {
    if (this.activeVehicleIdx !== null) {
      const veh = this.vehicles[this.activeVehicleIdx].state;
      veh.speed = 0;
      if (veh.isBoat) {
        this.playerX = 22;
        this.playerZ = 52;
      } else {
        const sideX = veh.x + Math.cos(veh.heading) * 2.1;
        const sideZ = veh.z - Math.sin(veh.heading) * 2.1;
        const safe = resolveCircleVsAABBs(sideX, sideZ, 0.55, this.activeColliders);
        this.playerX = safe.x;
        this.playerZ = safe.z;
      }
      this.playerRig.root.visible = true;
      this.activeVehicleIdx = null;
      this.audio.playDoor();
      this.emitHud();
      return;
    }

    if (this.insideInterior) {
      const ic = this.insideInterior.interiorCenter;
      if (this.playerZ > ic.z + 4.5) {
        this.exitCurrentInterior();
        return;
      }
      if (this.insideInterior.type === 'banco') {
        const nearVault = Math.hypot(this.playerX - ic.x, this.playerZ - (ic.z - 7)) < 4.2;
        if (nearVault) {
          this.completeVaultLootObjective();
          return;
        }
        const diego = this.npcs.find((n) => n.state.id === 'npc_diego');
        if (diego && Math.hypot(this.playerX - diego.state.x, this.playerZ - diego.state.z) < 3.5) {
          this.activeDialogue = {
            npcId: diego.state.id,
            speaker: diego.state.name,
            role: diego.state.occupation,
            lines: diego.state.dialogueLines || ['¡Agarra el botín del fondo y sal por Alcalá!'],
          };
          this.setPhase('dialogue');
          return;
        }
        this.notify('Acércate a la cámara acorazada del fondo o sal por la puerta verde');
        return;
      }
      this.setPhase('shop');
      return;
    }

    // Highway / Regional Travel Exits
    for (const ex of REGION_EXITS.filter((e) => e.fromRegion === this.currentRegion)) {
      if (Math.hypot(this.playerX - ex.x, this.playerZ - ex.z) < 5.5) {
        this.travelToRegion(ex.toRegion);
        return;
      }
    }

    // Story NPCs
    for (const { state } of this.npcs) {
      if (!state.alive || state.role !== 'mision') continue;
      if (Math.hypot(this.playerX - state.x, this.playerZ - state.z) < 3.8) {
        const missionDef = this.findAvailableMissionForNpc(state.id);
        this.activeDialogue = {
          npcId: state.id,
          speaker: state.name,
          role: `${state.occupation} · ${REGION_LABELS[this.currentRegion]}`,
          lines: state.dialogueLines || ['¡Qué pasa, Mateo!'],
          missionToOffer: missionDef,
        };
        this.audio.playUiClick();
        this.setPhase('dialogue');
        return;
      }
    }

    // Interior doors
    for (const portal of INTERIOR_PORTALS.filter((p) => p.region === this.currentRegion)) {
      if (Math.hypot(this.playerX - portal.doorX, this.playerZ - portal.doorZ) < 3.4) {
        this.returnExteriorPos = {
          x: portal.doorX,
          z: portal.doorZ + (portal.doorZ > 0 ? -2.2 : 2.2),
          heading: this.playerHeading,
        };
        this.insideInterior = portal;
        this.playerX = portal.interiorCenter.x;
        this.playerZ = portal.interiorCenter.z + 2.8;
        this.playerHeading = Math.PI;
        this.camYaw = Math.PI;
        this.syncPlayerAndCameraImmediate();
        this.audio.playDoor();
        this.notify(`Has entrado en ${portal.name}`);
        this.emitHud();
        return;
      }
    }

    // Nearby Vehicles (including moored Speedboat)
    let bestIdx = -1;
    let bestDist = 4.8;
    this.vehicles.forEach(({ state }, idx) => {
      const d = Math.hypot(this.playerX - state.x, this.playerZ - state.z);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = idx;
      }
    });
    if (bestIdx >= 0) {
      const target = this.vehicles[bestIdx].state;
      target.isTraffic = false;
      this.activeVehicleIdx = bestIdx;
      this.lastVehicleIdx = bestIdx;
      this.playerRig.root.visible = false;
      this.audio.playDoor();
      if (target.isPolice) {
        this.raiseWanted(1);
        this.notify('¡Has tomado una patrulla policial!');
      } else if (target.isBoat) {
        this.notify('Navegando en Lancha Mediterránea');
      } else {
        this.notify(`Conduciendo: ${target.label} · R Radio · H Claxon`);
      }
      this.emitHud();
      return;
    }

    // Converse with any living citizen or famous VIP in the street
    for (const { state } of this.npcs) {
      if (!state.alive || Math.abs(state.x) > 250) continue;
      if (Math.hypot(this.playerX - state.x, this.playerZ - state.z) < 3.5) {
        const extraLines = [...(state.dialogueLines || [`Estoy ${state.activityLabel.toLowerCase()}.`])];
        if (this.reputation.recognisedByPublic) {
          extraLines.unshift(
            this.reputation.killedFamousPeople.length > 0
              ? '¡Eres Mateo Reyes! Te he visto en todos los telediarios... ¡no me hagas nada!'
              : 'Te he reconocido por las calles, Mateo. Deberías cambiar de chaqueta en la Boutique.',
          );
        } else if (this.reputation.honor >= 25) {
          extraLines.unshift('¡Mateo! Por aquí la gente habla bien de tu trabajo y te respeta.');
        }
        this.activeDialogue = {
          npcId: state.id,
          speaker: state.name,
          role: state.fameTitle ? `${state.fameTitle} · ${state.activityLabel}` : `${state.occupation} · ${state.activityLabel}`,
          lines: extraLines,
        };
        this.audio.playUiClick();
        this.setPhase('dialogue');
        return;
      }
    }
  }

  private findAvailableMissionForNpc(npcId: string): MissionDef | undefined {
    return STORY_MISSIONS.find(
      (m) => m.giverNpcId === npcId && this.missions[m.id]?.status === 'available',
    );
  }

  private getActiveTrafficLoop(laneOffset: number): { x: number; z: number }[] {
    if (this.currentRegion === 'barcelona') return TRAFFIC_LOOP_BARCELONA;
    if (this.currentRegion === 'guadarrama') return TRAFFIC_LOOP_GUADARRAMA;
    if (this.currentRegion === 'sevilla') return TRAFFIC_LOOP_SEVILLA;
    if (this.currentRegion === 'valencia') return TRAFFIC_LOOP_VALENCIA;
    return laneOffset > 0 ? TRAFFIC_LOOP_OUTER : TRAFFIC_LOOP_MAIN;
  }

  private updateTrafficAndPeds(dt: number, checkImpacts: boolean): void {
    for (let i = 0; i < this.vehicles.length; i++) {
      if (i === this.activeVehicleIdx) continue;
      const { state: v, rig } = this.vehicles[i];

      if (v.isBoat) {
        v.y = Math.sin(this.elapsed * 2.5 + i) * 0.08;
        this.syncVehicleRig(rig, v);
        continue;
      }

      if (v.isPolice && this.wantedLevel > 0) {
        v.sirenActive = true;
        const dx = this.playerX - v.x;
        const dz = this.playerZ - v.z;
        const distToPlayer = Math.hypot(dx, dz);
        const targetH = Math.atan2(dx, dz);
        let diff = targetH - v.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        v.heading += Math.sign(diff) * Math.min(Math.abs(diff), 2.4 * dt);
        v.speed = distToPlayer > 5.5 ? 16 + this.wantedLevel * 2.2 : 0;

        const nx = v.x + Math.sin(v.heading) * v.speed * dt;
        const nz = v.z + Math.cos(v.heading) * v.speed * dt;
        const res = resolveCircleVsAABBs(nx, nz, 1.3, this.activeColliders);
        if (res.collided) v.heading += 0.9 * dt * 4;
        v.x = res.x;
        v.z = res.z;
        v.wheelSpin += v.speed * dt * 2;
        this.syncVehicleRig(rig, v);
        continue;
      } else {
        v.sirenActive = false;
      }

      if (!v.isTraffic) {
        if (Math.abs(v.speed) > 0.05) {
          v.speed = THREE.MathUtils.damp(v.speed, 0, 4, dt);
          v.x += Math.sin(v.heading) * v.speed * dt;
          v.z += Math.cos(v.heading) * v.speed * dt;
          this.syncVehicleRig(rig, v);
        }
        continue;
      }

      const loop = this.getActiveTrafficLoop(v.trafficLaneOffset);
      const wp = loop[v.trafficWaypointIdx % loop.length];
      const dx = wp.x - v.x;
      const dz = wp.z - v.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 4.5) v.trafficWaypointIdx = (v.trafficWaypointIdx + 1) % loop.length;

      const desiredHeading = Math.atan2(dx, dz);
      let diff = desiredHeading - v.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      v.heading += Math.sign(diff) * Math.min(Math.abs(diff), 3.0 * dt);

      let stopForSignal = false;
      if (this.currentRegion === 'madrid' && this.trafficLights.length > 0) {
        const movingNS = Math.abs(Math.cos(v.heading)) > Math.abs(Math.sin(v.heading));
        const signal = getTrafficLightPhase(this.elapsed, movingNS ? 'ns' : 'ew');
        if (signal === 'rojo') {
          for (const inter of [-50, 0, 50]) {
            if (Math.abs(v.x - inter) < 12 && Math.abs(v.z - inter) < 12) {
              stopForSignal = true;
              break;
            }
          }
        }
      }

      // Yield to player AND nearby vehicles ahead
      let tooCloseToOtherCar = false;
      for (let j = 0; j < this.vehicles.length; j++) {
        if (j === i) continue;
        const other = this.vehicles[j].state;
        if (Math.hypot(other.x - v.x, other.z - v.z) < 5.5) {
          const dot =
            Math.sin(v.heading) * (other.x - v.x) + Math.cos(v.heading) * (other.z - v.z);
          if (dot > 0) {
            tooCloseToOtherCar = true;
            break;
          }
        }
      }

      const distToPlayer = Math.hypot(this.playerX - v.x, this.playerZ - v.z);
      const targetSpd = distToPlayer < 7.5 || stopForSignal || tooCloseToOtherCar ? 0 : 10.5;
      v.speed = THREE.MathUtils.damp(v.speed, targetSpd, 4, dt);

      const nx = v.x + Math.sin(v.heading) * v.speed * dt;
      const nz = v.z + Math.cos(v.heading) * v.speed * dt;
      const res = resolveCircleVsAABBs(nx, nz, 1.1, this.activeColliders);
      v.x = res.x;
      v.z = res.z;
      v.wheelSpin += v.speed * dt * 2;
      this.syncVehicleRig(rig, v);

      if (checkImpacts && this.activeVehicleIdx !== null) {
        const pv = this.vehicles[this.activeVehicleIdx].state;
        const dVeh = Math.hypot(pv.x - v.x, pv.z - v.z);
        if (dVeh < 2.6 && Math.abs(pv.speed) > 6) {
          this.audio.playImpact(0.7);
          pv.speed *= -0.3;
          if (v.isPolice) this.raiseWanted(1);
        }
      }
    }

    const vehicleOBBs = this.getVehicleOBBs();
    const activeVeh = this.activeVehicleIdx !== null ? this.vehicles[this.activeVehicleIdx].state : null;

    for (const { state: npc, rig } of this.npcs) {
      // Interior NPCs are updated separately while inside
      if (Math.abs(npc.x) > 250) continue;

      if (!npc.alive) {
        rig.root.rotation.x = Math.PI / 2;
        rig.root.position.set(npc.x, 0.24, npc.z);
        continue;
      }

      if (npc.speechTimer && npc.speechTimer > 0) {
        npc.speechTimer = Math.max(0, npc.speechTimer - dt);
        if (npc.speechTimer <= 0) npc.speechBubble = undefined;
      }

      const dToPlayer = Math.hypot(this.playerX - npc.x, this.playerZ - npc.z);

      // Public Memory reaction when Mateo is recognised in public!
      if (
        checkImpacts &&
        this.reputation.recognisedByPublic &&
        npc.role !== 'mision' &&
        npc.role !== 'policia' &&
        npc.role !== 'complice' &&
        dToPlayer < 10.5
      ) {
        if (npc.state !== 'huir') {
          npc.state = 'huir';
          npc.emotion = 'asustado';
          npc.speechBubble = this.reputation.killedFamousPeople.length > 0
            ? '¡Es Mateo Reyes! ¡Apartaos!'
            : '¡Ese es el sospechoso de las noticias!';
          npc.speechTimer = 3.2;
          npc.targetX = THREE.MathUtils.clamp(npc.x + (npc.x - this.playerX) * 2.2, -105, 105);
          npc.targetZ = THREE.MathUtils.clamp(npc.z + (npc.z - this.playerZ) * 2.2, -105, 105);
        }
      }

      if (npc.role === 'mision') {
        if (dToPlayer < 8) npc.heading = Math.atan2(this.playerX - npc.x, this.playerZ - npc.z);
        const vehRes = resolveCircleVsVehicles(npc.x, npc.z, 0.5, vehicleOBBs);
        npc.x = vehRes.x;
        npc.z = vehRes.z;
        rig.root.position.set(npc.x, 0.14, npc.z);
        rig.root.rotation.y = npc.heading;
        setCharacterEmotion(rig, npc.emotion, (this.elapsed * 0.35 + npc.appearanceSeed * 0.17) % 1);
        continue;
      }

      if (activeVeh && Math.abs(activeVeh.speed) > 8.5) {
        const dCar = Math.hypot(activeVeh.x - npc.x, activeVeh.z - npc.z);
        if (dCar < 6.8) {
          npc.state = 'huir';
          npc.emotion = 'asustado';
          npc.targetX = npc.x + (npc.x - activeVeh.x) * 2.5;
          npc.targetZ = npc.z + (npc.z - activeVeh.z) * 2.5;
        }
      }

      // Citizen autonomous daily life routine timer
      npc.routineTimer -= dt;
      if (npc.routineTimer <= 0 && npc.state !== 'huir') {
        npc.routineTimer = 10 + (npc.appearanceSeed % 4) * 3;
        const goingToWork = Math.hypot(npc.x - npc.workX, npc.z - npc.workZ) > 4;
        npc.targetX = goingToWork ? npc.workX : npc.homeX;
        npc.targetZ = goingToWork ? npc.workZ : npc.homeZ;
        npc.state = 'caminar';
        npc.emotion = npc.isFamous ? 'feliz' : 'neutro';
      }

      if (npc.waitTimer > 0 && npc.state !== 'huir') {
        npc.waitTimer -= dt;
        rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 8, dt);
        rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 8, dt);
      } else {
        const dx = npc.targetX - npc.x;
        const dz = npc.targetZ - npc.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 1.2) {
          npc.state = npc.isFamous ? 'reposo' : 'trabajar';
          npc.waitTimer = 2.0 + (npc.appearanceSeed % 3);
          npc.emotion = npc.isFamous ? 'feliz' : 'neutro';
        } else {
          const spd = npc.state === 'huir' ? 4.4 : npc.speed;
          npc.heading = Math.atan2(dx, dz);
          const nx = npc.x + Math.sin(npc.heading) * spd * dt;
          const nz = npc.z + Math.cos(npc.heading) * spd * dt;
          const res = resolveCircleVsAABBs(nx, nz, 0.5, this.activeColliders);
          if (res.collided) {
            npc.targetX = npc.homeX;
            npc.targetZ = npc.homeZ;
          }
          npc.x = res.x;
          npc.z = res.z;
          npc.walkPhase += spd * dt * 2.2;
          const sw = Math.sin(npc.walkPhase) * 0.55;
          rig.leftLeg.rotation.x = sw;
          rig.rightLeg.rotation.x = -sw;
          rig.leftArm.rotation.x = -sw * 0.6;
          rig.rightArm.rotation.x = sw * 0.6;
        }
      }

      // Solid vehicle-pedestrian collision (never walk or phase through ANY car!)
      const vehRes = resolveCircleVsVehicles(npc.x, npc.z, 0.5, vehicleOBBs);
      if (vehRes.collided) {
        const safe = resolveCircleVsAABBs(vehRes.x, vehRes.z, 0.5, this.activeColliders);
        npc.x = safe.x;
        npc.z = safe.z;
        if (checkImpacts && vehRes.hitSpeedAbs > 10.5 && activeVeh && vehRes.hitVehicleId === activeVeh.id) {
          this.damageNpc(npc, 60, 'vehiculo');
        } else if (npc.state !== 'huir') {
          // Steer cleanly around parked vehicle
          npc.targetX += Math.cos(npc.heading) * 3.2;
          npc.targetZ -= Math.sin(npc.heading) * 3.2;
        }
      }

      rig.root.position.set(npc.x, 0.14, npc.z);
      rig.root.rotation.y = npc.heading;
      setCharacterEmotion(rig, npc.emotion, (this.elapsed * 0.35 + npc.appearanceSeed * 0.17) % 1);
    }
  }

  private raiseWanted(levels: number): void {
    const prev = this.wantedLevel;
    this.wantedLevel = Math.min(5, Math.max(this.wantedLevel + levels, 1));
    this.wantedCooldown = 16 + this.wantedLevel * 3;
    if (this.wantedLevel > prev) {
      this.notify(`Nivel de búsqueda: ${this.wantedLevel} estrella${this.wantedLevel > 1 ? 's' : ''}`);
    }
  }

  private updatePoliceSystem(dt: number): void {
    if (this.wantedLevel <= 0) {
      this.arrestTimer = 0;
      return;
    }

    let nearestPoliceDist = Infinity;
    for (const { state } of this.vehicles) {
      if (!state.isPolice) continue;
      const d = Math.hypot(state.x - this.playerX, state.z - this.playerZ);
      if (d < nearestPoliceDist) nearestPoliceDist = d;
    }

    if (this.activeMissionId === 'm0_atraco_banco' && nearestPoliceDist < 17) {
      this.heistSpotted = true;
    }

    const playerSeen = nearestPoliceDist < 34;
    const updated = updateWantedTimer(this.wantedLevel, this.wantedCooldown, playerSeen, dt);
    if (this.wantedLevel > 0 && updated.wantedLevel === 0) {
      this.notify('¡Has despistado a la policía!');
    }
    this.wantedLevel = updated.wantedLevel;
    this.wantedCooldown = updated.cooldown;

    const playerSpeedAbs =
      this.activeVehicleIdx !== null ? Math.abs(this.vehicles[this.activeVehicleIdx].state.speed) : this.playerSpeed;
    if (nearestPoliceDist < 6.2 && playerSpeedAbs < 2.2) {
      this.arrestTimer += dt;
      if (this.arrestTimer >= 2.8) {
        this.stats.timesArrested += 1;
        this.gameOverReason = 'detenido';
        this.setPhase('gameover');
      }
    } else {
      this.arrestTimer = Math.max(0, this.arrestTimer - dt);
    }
  }

  private updateActiveActivity(dt: number): void {
    if (!this.activeActivity) return;
    this.activeActivity.elapsedSec += dt;
    const d = Math.hypot(this.playerX - this.activeActivity.targetX, this.playerZ - this.activeActivity.targetZ);

    if (this.activeActivity.type === 'carrera') {
      if (d < 8.5) {
        const race = STREET_RACES.find((r) => r.id === this.activeActivity!.id);
        if (!race) return;
        this.activeActivity.checkpointIdx += 1;
        if (this.activeActivity.checkpointIdx >= race.checkpoints.length) {
          const outcome = calculateRaceOutcome(
            this.activeActivity.elapsedSec,
            race.targetTimeSec,
            race.rewardMoney,
            this.bestRaceTimes[race.id],
          );
          if (outcome.isNewRecord) {
            this.bestRaceTimes[race.id] = Number(this.activeActivity.elapsedSec.toFixed(1));
          }
          if (outcome.won) {
            this.stats.racesWon += 1;
            this.happyTimer = 5.0;
          }
          this.playerMoney += outcome.payout;
          this.audio.playMissionComplete();
          this.notify(
            outcome.won
              ? `¡Carrera ganada en ${this.activeActivity.elapsedSec.toFixed(1)}s! (+${outcome.payout} €)`
              : `Carrera finalizada (${this.activeActivity.elapsedSec.toFixed(1)}s). Premio: +${outcome.payout} €`,
          );
          this.activeActivity = null;
          this.gpsTarget = null;
          this.saveCurrentGame();
          this.onDataChange?.();
          this.emitHud();
        } else {
          const nextCp = race.checkpoints[this.activeActivity.checkpointIdx];
          this.activeActivity.targetX = nextCp.x;
          this.activeActivity.targetZ = nextCp.z;
          this.gpsTarget = { x: nextCp.x, z: nextCp.z, label: race.title };
          this.audio.playPickup();
        }
      }
    } else if (this.activeActivity.type === 'taxi') {
      if (d < 7.5) {
        this.playerMoney += this.activeActivity.rewardMoney;
        this.stats.taxiJobsCompleted += 1;
        this.happyTimer = 4.0;
        this.reputation = applyReputationEvent(this.reputation, {
          type: 'good_deed',
          label: 'SERVICIO EJEMPLAR: Pasajero entregado a tiempo en taxi.',
        });
        this.audio.playMissionComplete();
        this.notify(`Pasajero entregado (+${this.activeActivity.rewardMoney} € · +Honor)`);
        this.activeActivity = null;
        this.gpsTarget = null;
        this.saveCurrentGame();
        this.onDataChange?.();
        this.emitHud();
      }
    }
  }

  private completeVaultLootObjective(): void {
    const def = STORY_MISSIONS.find((m) => m.id === 'm0_atraco_banco');
    const prog = this.missions['m0_atraco_banco'];
    if (!def || !prog || prog.status !== 'active' || prog.currentObjectiveIndex !== 0) return;

    const obj = def.objectives[0];
    prog.completedObjectiveIds.push(obj.id);
    prog.currentObjectiveIndex = 1;
    this.playerMoney += 2500;
    this.playerRig.lootBag.visible = true;
    this.heistAlarmActive = true;
    this.wantedLevel = 2;
    this.wantedCooldown = 26;
    this.gpsTarget = { x: 72, z: -10, label: 'Coche de huida en Alcalá' };

    // Spawn two active police patrol cars outside Banco Central
    this.spawnVehicle('policia', 52, -3, Math.PI * 0.5, false);
    this.spawnVehicle('policia', 90, -3, -Math.PI * 0.5, false);

    this.audio.playCashGrab();
    this.audio.playBankAlarm();

    this.playCutscene(
      'ALARMA EN EL BANCO CENTRAL',
      [
        {
          durationSec: 2.3,
          camFrom: { x: -317, y: 2.1, z: 176.5 },
          camTo: { x: -319, y: 1.9, z: 174.5 },
          lookAt: { x: -320, y: 1.6, z: 173 },
          speaker: 'Diego "El Chino"',
          subtitle: '¡Botín asegurado (+2.500 €)! ¡Ha saltado la alarma, corre a la puerta verde!',
          emotion: 'sorpresa',
        },
        {
          durationSec: 2.5,
          camFrom: { x: 54, y: 4.4, z: 3 },
          camTo: { x: 69, y: 3.4, z: -2 },
          lookAt: { x: 72, y: 1.4, z: -11 },
          speaker: 'Policía Nacional',
          subtitle: '¡Unidades rodeando Banco Central en Alcalá! El Iberia Sol rojo espera en la salida.',
          emotion: 'decidido',
        },
      ],
      () => {
        this.notify('¡+2.500 € en la bolsa! Sal a Alcalá, coge el coche rojo y despista a la policía');
      },
    );
  }

  private updateCollectiblesAndMissions(_dt: number): void {
    if (!this.insideInterior) {
      for (const c of COLLECTIBLES_MADRID.filter((col) => col.region === this.currentRegion)) {
        if (this.collectedIds.has(c.id)) continue;
        if (Math.hypot(this.playerX - c.x, this.playerZ - c.z) < 2.6) {
          this.collectedIds.add(c.id);
          const mesh = this.collectibleMeshes.get(c.id);
          if (mesh) mesh.visible = false;
          this.playerMoney += c.rewardMoney;
          this.audio.playPickup();
          this.notify(`¡${c.title} encontrado! (+${c.rewardMoney} €)`);
          this.saveCurrentGame();
          this.onDataChange?.();
        }
      }
    }

    if (!this.activeMissionId) return;
    const def = STORY_MISSIONS.find((m) => m.id === this.activeMissionId);
    const prog = this.missions[this.activeMissionId];
    if (!def || !prog || prog.status !== 'active') return;

    const obj = def.objectives[prog.currentObjectiveIndex];
    if (!obj) return;
    if (obj.region && obj.region !== this.currentRegion) return;

    if (obj.type === 'steal_vault') {
      if (
        this.insideInterior?.type === 'banco' &&
        obj.targetX !== undefined &&
        obj.targetZ !== undefined &&
        Math.hypot(this.playerX - obj.targetX, this.playerZ - obj.targetZ) < (obj.radius ?? 3.4)
      ) {
        this.completeVaultLootObjective();
      }
      return;
    }

    if (this.insideInterior) return;

    let completedNow = false;
    const radius = obj.radius ?? 4.5;
    const nearTarget =
      obj.targetX !== undefined &&
      obj.targetZ !== undefined &&
      Math.hypot(this.playerX - obj.targetX, this.playerZ - obj.targetZ) < radius;

    if (obj.type === 'reach' && nearTarget) completedNow = true;
    else if (obj.type === 'drive_to' && nearTarget && this.activeVehicleIdx !== null) completedNow = true;
    else if (obj.type === 'enter_interior' && nearTarget) completedNow = true;
    else if (obj.type === 'talk' && nearTarget) completedNow = true;
    else if (obj.type === 'escape_police' && this.wantedLevel === 0 && nearTarget) completedNow = true;

    if (completedNow) {
      prog.completedObjectiveIds.push(obj.id);
      prog.currentObjectiveIndex += 1;
      if (prog.currentObjectiveIndex >= def.objectives.length) {
        prog.status = 'completed';
        this.activeMissionId = null;
        this.gpsTarget = null;
        this.stats.missionsCompleted += 1;
        this.happyTimer = 6.0;

        if (def.id === 'm0_atraco_banco') {
          // Vault already awarded +2.500 €; finish bank heist prologue with reputation consequence + finale cutscene!
          this.heistAlarmActive = false;
          this.playerRig.lootBag.visible = false;
          this.prologueCompleted = true;
          this.reputation = applyReputationEvent(this.reputation, {
            type: this.heistSpotted ? 'bank_heist_spotted' : 'bank_heist_clean',
          });
          this.gpsTarget = { x: 6, z: 10, label: 'Carmen Vega · Puerta del Sol' };
          this.audio.playMissionComplete();

          const subtitle = this.heistSpotted
            ? 'Te vieron cerca de Alcalá, pero el dinero está a salvo. Cambia de ropa si te reconocen.'
            : 'Golpe limpio sin testigos firmes. Madrid es tuyo, Mateo. Carmen te espera en Sol.';
          this.playCutscene(
            'PRÓLOGO COMPLETADO',
            [
              {
                durationSec: 2.8,
                camFrom: { x: 15, y: 4.0, z: 10 },
                camTo: { x: 22, y: 2.6, z: 15 },
                lookAt: { x: 25, y: 1.6, z: 17 },
                speaker: 'Mateo Reyes',
                subtitle,
                emotion: 'feliz',
              },
            ],
            () => {
              this.notify('Prólogo completado · Habla con Carmen Vega en la Puerta del Sol');
            },
          );
        } else {
          this.playerMoney += def.rewardMoney;
          this.reputation = applyReputationEvent(this.reputation, { type: 'good_deed' });
          this.audio.playMissionComplete();
          this.notify(`Misión completada: ${def.title} (+${def.rewardMoney} €)`);
        }

        for (const candidate of STORY_MISSIONS) {
          if (candidate.prerequisiteMissionId === def.id && this.missions[candidate.id]?.status === 'locked') {
            this.missions[candidate.id].status = 'available';
          }
        }
        this.messages.unshift({
          id: `msg_${def.id}`,
          sender: def.giverName,
          time: 'Ahora',
          text: def.rewardMessage,
          read: false,
        });
        this.saveCurrentGame();
        this.onDataChange?.();
      } else {
        const nextObj = def.objectives[prog.currentObjectiveIndex];
        if (nextObj?.targetX !== undefined && nextObj?.targetZ !== undefined) {
          this.gpsTarget = { x: nextObj.targetX, z: nextObj.targetZ, label: nextObj.description };
        }
        this.audio.playPickup();
        this.notify(`Objetivo actualizado: ${nextObj.description}`);
      }
      this.emitHud();
    }
  }

  private updateMissionBeacon(dt: number): void {
    let bx: number | null = null;
    let bz: number | null = null;
    let showInsideBank = false;
    if (this.activeActivity) {
      bx = this.activeActivity.targetX;
      bz = this.activeActivity.targetZ;
    } else if (this.activeMissionId) {
      const def = STORY_MISSIONS.find((m) => m.id === this.activeMissionId);
      const prog = this.missions[this.activeMissionId];
      const obj = def?.objectives[prog?.currentObjectiveIndex ?? 0];
      if (obj && (!obj.region || obj.region === this.currentRegion) && obj.targetX !== undefined && obj.targetZ !== undefined) {
        bx = obj.targetX;
        bz = obj.targetZ;
        if (obj.type === 'steal_vault') showInsideBank = true;
      }
    } else if (this.gpsTarget) {
      bx = this.gpsTarget.x;
      bz = this.gpsTarget.z;
    }

    if (bx !== null && bz !== null && (!this.insideInterior || showInsideBank)) {
      this.beaconGroup.visible = true;
      this.beaconGroup.position.set(bx, 0, bz);
      this.beaconRing.rotation.z += dt * 1.4;
      const pulse = 1 + Math.sin(this.elapsed * 4) * 0.12;
      this.beaconRing.scale.set(pulse, pulse, 1);
    } else {
      this.beaconGroup.visible = false;
    }
  }

  private updateThirdPersonCamera(dt: number): void {
    const dist = this.insideInterior
      ? 4.1
      : this.activeVehicleIdx !== null
      ? this.settings.cameraDistance + 1.8
      : this.settings.cameraDistance;

    const anchorY = this.playerY + (this.activeVehicleIdx !== null ? 1.5 : 1.82);
    const desiredX = this.playerX - Math.sin(this.camYaw) * Math.cos(this.camPitch) * dist;
    const desiredY = anchorY + Math.sin(this.camPitch) * dist + 0.35;
    const desiredZ = this.playerZ - Math.cos(this.camYaw) * Math.cos(this.camPitch) * dist;

    let finalX = desiredX;
    let finalY = Math.max(0.8, desiredY);
    let finalZ = desiredZ;

    if (!this.insideInterior) {
      const t = computeCameraPullIn(
        this.playerX,
        anchorY,
        this.playerZ,
        desiredX,
        finalY,
        desiredZ,
        this.activeColliders,
      );
      finalX = this.playerX + (desiredX - this.playerX) * t;
      finalY = anchorY + (finalY - anchorY) * t;
      finalZ = this.playerZ + (desiredZ - this.playerZ) * t;
    } else {
      const ic = this.insideInterior.interiorCenter;
      finalX = THREE.MathUtils.clamp(finalX, ic.x - 7.1, ic.x + 7.1);
      finalY = THREE.MathUtils.clamp(finalY, 1.0, 4.1);
      finalZ = THREE.MathUtils.clamp(finalZ, ic.z - 7.1, ic.z + 7.1);
    }

    const k = 1 - Math.exp(-12 * dt);
    _vec3A.set(finalX, finalY, finalZ);
    this.camPos.lerp(_vec3A, k);
    _vec3B.set(this.playerX, anchorY, this.playerZ);
    this.camTarget.lerp(_vec3B, k);

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);

    if (this.camTrauma > 0) {
      const shake = this.camTrauma * this.camTrauma * 0.08;
      this.camera.rotation.z += (Math.random() - 0.5) * shake;
      this.camTrauma = Math.max(0, this.camTrauma - dt * 2.2);
    }

    const activeVeh = this.activeVehicleIdx !== null ? this.vehicles[this.activeVehicleIdx].state : null;
    const targetFov = activeVeh ? 58 + Math.min(14, Math.abs(activeVeh.speed) * 0.35) : 58;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  private updateAtmosphere(dt: number): void {
    const h = this.timeOfDay;
    const isNight = h < 6 || h >= 20.5;
    const isSunset = (h >= 17.8 && h < 20.5) || (h >= 5.5 && h < 8);

    if (this.weather === 'tormenta' || this.weather === 'lluvia') {
      this.skyBgColor.setHex(isNight ? 0x0f172a : 0x52606d);
      this.sunLight.intensity = isNight ? 0.3 : 0.75;
      this.hemiLight.intensity = 0.55;
      this.fog.near = 35;
      this.fog.far = 145;
    } else if (this.weather === 'niebla') {
      this.skyBgColor.setHex(isNight ? 0x1e293b : 0x9ca3af);
      this.sunLight.intensity = 0.7;
      this.fog.near = 18;
      this.fog.far = 95;
    } else if (isNight) {
      this.skyBgColor.setHex(0x0b1324);
      this.sunLight.intensity = 0.28;
      this.sunLight.color.setHex(0x93c5fd);
      this.hemiLight.intensity = 0.38;
      this.fog.near = 55;
      this.fog.far = 190;
    } else if (isSunset) {
      this.skyBgColor.setHex(0xe08d58);
      this.sunLight.intensity = 1.35;
      this.sunLight.color.setHex(0xffb673);
      this.hemiLight.intensity = 0.65;
      this.fog.near = 60;
      this.fog.far = 215;
    } else {
      this.skyBgColor.setHex(this.weather === 'nublado' ? 0x94a3b8 : 0x7cb9f0);
      this.sunLight.intensity = this.weather === 'nublado' ? 1.05 : 1.45;
      this.sunLight.color.setHex(0xfff1d6);
      this.hemiLight.intensity = 0.65;
      this.fog.near = 100;
      this.fog.far = 275;
    }

    this.fog.color.copy(this.skyBgColor);

    const lightsOn = isNight || isSunset || this.weather === 'tormenta';
    const bulbEmissive = lightsOn ? 1.8 : 0.15;
    for (const mat of this.lampBulbs) mat.emissiveIntensity = bulbEmissive;

    if (this.rainPoints.visible) {
      this.rainPoints.position.set(this.playerX, 0, this.playerZ);
      const pos = this.rainPositions;
      for (let i = 0; i < pos.length; i += 3) {
        pos[i + 1] -= 26 * dt;
        if (pos[i + 1] < 0) pos[i + 1] = 26;
      }
      this.rainPoints.geometry.attributes.position.needsUpdate = true;
    }
  }

  private computeContextualPrompt(): string | null {
    if (this.phase !== 'playing') return null;
    if (this.activeVehicleIdx !== null) {
      for (const ex of REGION_EXITS.filter((e) => e.fromRegion === this.currentRegion)) {
        if (Math.hypot(this.playerX - ex.x, this.playerZ - ex.z) < 5.5) {
          return `[E] ${ex.label}`;
        }
      }
      return null;
    }

    if (this.insideInterior) {
      const ic = this.insideInterior.interiorCenter;
      if (this.playerZ > ic.z + 4.5) return '[E] Salir a la calle';
      if (this.insideInterior.type === 'banco') {
        if (Math.hypot(this.playerX - ic.x, this.playerZ - (ic.z - 7)) < 4.2) {
          return '[E] Recoger bolsa del botín';
        }
        const diego = this.npcs.find((n) => n.state.id === 'npc_diego');
        if (diego && Math.hypot(this.playerX - diego.state.x, this.playerZ - diego.state.z) < 3.4) {
          return '[E] Hablar con Diego';
        }
        return null;
      }
      return `[E] Usar servicios de ${this.insideInterior.name}`;
    }

    for (const ex of REGION_EXITS.filter((e) => e.fromRegion === this.currentRegion)) {
      if (Math.hypot(this.playerX - ex.x, this.playerZ - ex.z) < 5.5) {
        return `[E] ${ex.label}`;
      }
    }

    for (const { state } of this.npcs) {
      if (state.alive && state.role === 'mision' && Math.hypot(this.playerX - state.x, this.playerZ - state.z) < 3.8) {
        return `[E] Hablar con ${state.name}`;
      }
    }

    for (const portal of INTERIOR_PORTALS.filter((p) => p.region === this.currentRegion)) {
      if (Math.hypot(this.playerX - portal.doorX, this.playerZ - portal.doorZ) < 3.4) {
        return `[E] Entrar en ${portal.name}`;
      }
    }

    for (const { state } of this.vehicles) {
      if (Math.hypot(this.playerX - state.x, this.playerZ - state.z) < 4.4) {
        return `[E] Subir a ${state.label}`;
      }
    }

    for (const { state } of this.npcs) {
      if (!state.alive || Math.abs(state.x) > 250) continue;
      if (Math.hypot(this.playerX - state.x, this.playerZ - state.z) < 3.5) {
        return `[E] Hablar con ${state.name} (${state.occupation})`;
      }
    }
    return null;
  }

  private notify(msg: string): void {
    this.notificationText = msg;
    this.notificationTimer = 4.2;
  }

  private emitHud(): void {
    const activeVeh = this.activeVehicleIdx !== null ? this.vehicles[this.activeVehicleIdx].state : null;
    const distId = getDistrictAt(this.playerX, this.playerZ, this.currentRegion);
    const activeDef = this.activeMissionId ? STORY_MISSIONS.find((m) => m.id === this.activeMissionId) : null;
    const activeProg = this.activeMissionId ? this.missions[this.activeMissionId] : null;
    const activeObj = activeDef && activeProg ? activeDef.objectives[activeProg.currentObjectiveIndex] : null;
    const station = this.audio.getCurrentStation();

    const canStartTaxiJob =
      !!activeVeh && (activeVeh.kind === 'taxi' || activeVeh.kind === 'furgon') && !this.activeActivity;

    let nearbyNpcBubble: HudSnapshot['nearbyNpcBubble'] = null;
    if (this.phase === 'playing' && this.activeVehicleIdx === null) {
      let bestDist = 7.5;
      for (const { state } of this.npcs) {
        if (!state.alive) continue;
        const d = Math.hypot(state.x - this.playerX, state.z - this.playerZ);
        if (d < bestDist && (state.speechBubble || d < 4.8)) {
          bestDist = d;
          nearbyNpcBubble = {
            name: state.name,
            occupation: state.fameTitle || state.occupation,
            text: state.speechBubble || state.activityLabel,
            isFamous: state.isFamous,
            emotion: state.emotion,
          };
        }
      }
    }

    const activeCutsceneShot = this.activeCutscene
      ? this.activeCutscene.shots[this.activeCutscene.shotIdx]
      : null;

    this.onHudUpdate({
      phase: this.phase,
      currentRegion: this.currentRegion,
      health: Math.round(this.playerHealth),
      maxHealth: this.playerMaxHealth,
      stamina: Math.round(this.playerStamina),
      money: Math.round(this.playerMoney),
      wantedLevel: this.wantedLevel,
      wantedCooldown: Math.ceil(this.wantedCooldown),
      districtId: distId,
      districtName: this.insideInterior
        ? this.insideInterior.name
        : `${REGION_LABELS[this.currentRegion]} · ${DISTRICT_LABELS[distId]}`,
      timeOfDay: this.timeOfDay,
      weather: this.weather,
      inVehicle: !!activeVeh,
      vehicleLabel: activeVeh ? activeVeh.label : '',
      vehicleSpeedKmh: activeVeh ? Math.round(Math.abs(activeVeh.speed) * 3.6) : 0,
      vehicleHealth: activeVeh ? Math.round(activeVeh.health) : 100,
      canStartTaxiJob,
      radioStationName: station.name,
      radioGenre: station.genre,
      promptText: this.computeContextualPrompt(),
      activeMissionTitle: activeDef ? activeDef.title : null,
      activeObjectiveText: activeObj ? activeObj.description : null,
      activeActivity: this.activeActivity ? { ...this.activeActivity } : null,
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerHeading: this.playerHeading,
      playerEmotion: this.playerEmotion,
      reputation: {
        ...this.reputation,
        killedFamousPeople: [...this.reputation.killedFamousPeople],
        newsHeadlines: [...this.reputation.newsHeadlines],
      },
      cutscene:
        this.activeCutscene && activeCutsceneShot
          ? {
              title: this.activeCutscene.title,
              speaker: activeCutsceneShot.speaker,
              subtitle: activeCutsceneShot.subtitle,
              shotIdx: this.activeCutscene.shotIdx,
              totalShots: this.activeCutscene.shots.length,
            }
          : null,
      nearbyNpcBubble,
      heistAlarmActive: this.heistAlarmActive,
      gpsTarget: this.gpsTarget,
      insideInterior: this.insideInterior,
      activeDialogue: this.activeDialogue,
      gamepadConnected: this.gamepadConnected,
      notification: this.notificationText,
      gameOverReason: this.gameOverReason,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mouseup', this.handleMouseUp);
    this.renderer.domElement.removeEventListener('wheel', this.handleWheel);

    this.audio.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
