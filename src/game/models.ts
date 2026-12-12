import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BuildingDef, InteriorPortal, VehicleKind } from '../types/game';
import { createSignCanvasTexture, MadridTexturePack } from './textures';

export interface ArticulatedCharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  head: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  jacketMat: THREE.MeshStandardMaterial;
}

export interface VehicleRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Group[];
  frontPivots: THREE.Group[];
  bodyPaintMat: THREE.MeshPhysicalMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  taillightMat: THREE.MeshStandardMaterial;
  sirenRedMat?: THREE.MeshStandardMaterial;
  sirenBlueMat?: THREE.MeshStandardMaterial;
}

export interface TrafficLightRig {
  group: THREE.Group;
  redMat: THREE.MeshStandardMaterial;
  amberMat: THREE.MeshStandardMaterial;
  greenMat: THREE.MeshStandardMaterial;
  axis: 'ns' | 'ew';
}

// ---- SHARED SCULPTED GEOMETRY CACHE (keeps spawning & software WebGL fast) ----

let _charGeos: {
  torso: THREE.BufferGeometry;
  belt: THREE.BufferGeometry;
  collar: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  hairDome: THREE.BufferGeometry;
  hairSweep: THREE.BufferGeometry;
  capCrown: THREE.BufferGeometry;
  capBand: THREE.BufferGeometry;
  capVisor: THREE.BufferGeometry;
  sleeve: THREE.BufferGeometry;
  hand: THREE.BufferGeometry;
  trouser: THREE.BufferGeometry;
  shoe: THREE.BufferGeometry;
  sole: THREE.BufferGeometry;
} | null = null;

function getCharGeos() {
  if (_charGeos) return _charGeos;

  const torsoProfile = [
    new THREE.Vector2(0.001, 0.78),
    new THREE.Vector2(0.205, 0.8),
    new THREE.Vector2(0.188, 0.96),
    new THREE.Vector2(0.242, 1.24),
    new THREE.Vector2(0.262, 1.34),
    new THREE.Vector2(0.13, 1.43),
    new THREE.Vector2(0.001, 1.44),
  ];
  const torso = new THREE.LatheGeometry(torsoProfile, 16);
  torso.scale(1.14, 1, 0.68);

  const belt = new THREE.CylinderGeometry(0.198, 0.204, 0.065, 16);
  belt.scale(1.15, 1, 0.7);

  const collar = new THREE.TorusGeometry(0.115, 0.03, 8, 16, Math.PI * 1.42);
  collar.rotateX(Math.PI / 2);
  collar.rotateY(-Math.PI * 0.21);

  const head = new THREE.SphereGeometry(0.155, 16, 12);
  head.scale(0.92, 1.12, 1.0);

  const hairDome = new THREE.SphereGeometry(0.154, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6);
  hairDome.scale(0.95, 1.08, 1.02);

  const hairSweep = new THREE.CapsuleGeometry(0.05, 0.11, 6, 8);
  hairSweep.rotateZ(Math.PI / 2);
  hairSweep.scale(1, 0.65, 0.88);

  const capCrown = new THREE.SphereGeometry(0.152, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54);
  capCrown.scale(0.96, 0.9, 1.02);

  const capBand = new THREE.CylinderGeometry(0.151, 0.145, 0.045, 16);
  capBand.scale(0.96, 1, 1.02);

  const capVisor = new THREE.CylinderGeometry(0.168, 0.175, 0.02, 14, 1, false, -0.78, 1.56);

  const sleeveProfile = [
    new THREE.Vector2(0.001, -0.43),
    new THREE.Vector2(0.052, -0.42),
    new THREE.Vector2(0.064, -0.22),
    new THREE.Vector2(0.076, -0.02),
    new THREE.Vector2(0.001, 0.0),
  ];
  const sleeve = new THREE.LatheGeometry(sleeveProfile, 12);

  const hand = new THREE.CapsuleGeometry(0.045, 0.052, 6, 8);
  hand.scale(0.84, 1, 0.92);

  const trouserProfile = [
    new THREE.Vector2(0.001, -0.63),
    new THREE.Vector2(0.066, -0.62),
    new THREE.Vector2(0.078, -0.34),
    new THREE.Vector2(0.095, -0.04),
    new THREE.Vector2(0.001, 0.02),
  ];
  const trouser = new THREE.LatheGeometry(trouserProfile, 12);
  trouser.scale(0.96, 1, 1.04);

  const shoe = new THREE.CapsuleGeometry(0.068, 0.13, 6, 10);
  shoe.rotateX(Math.PI / 2);
  shoe.scale(0.96, 0.82, 1);

  const sole = new THREE.CylinderGeometry(0.072, 0.078, 0.036, 12);
  sole.scale(0.96, 1, 1.62);

  _charGeos = {
    torso,
    belt,
    collar,
    head,
    hairDome,
    hairSweep,
    capCrown,
    capBand,
    capVisor,
    sleeve,
    hand,
    trouser,
    shoe,
    sole,
  };
  return _charGeos;
}

function mergeNormalized(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const prepped = parts.map((g) => {
    const ng = g.index ? g.toNonIndexed() : g.clone();
    if (!ng.getAttribute('uv')) {
      const count = ng.getAttribute('position').count;
      ng.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    return ng;
  });
  return mergeGeometries(prepped, false);
}

function buildSideExtruded(
  shape: THREE.Shape,
  totalWidth: number,
  bevelThickness = 0.12,
  bevelSize = 0.06,
  curveSegments = 10,
): THREE.BufferGeometry {
  const depth = Math.max(0.04, totalWidth - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments: 2,
    curveSegments,
  });
  // Center Z depth around 0, then rotate -PI/2 around Y so +shapeX -> +Z (front)
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

let _wheelCache: Map<string, { tire: THREE.BufferGeometry; rim: THREE.BufferGeometry }> | null = null;

function getWheelGeos(radius: number, width: number) {
  if (!_wheelCache) _wheelCache = new Map();
  const key = `${radius.toFixed(2)}_${width.toFixed(2)}`;
  const cached = _wheelCache.get(key);
  if (cached) return cached;

  const tube = radius * 0.27;
  const major = radius - tube;
  const tire = new THREE.TorusGeometry(major, tube, 10, 18);
  tire.scale(1, 1, width / (tube * 2));
  tire.rotateY(Math.PI / 2);

  // Inner barrel + 5 sculpted alloy spokes + center cap
  const barrel = new THREE.CylinderGeometry(major * 0.88, major * 0.88, width * 0.72, 14);
  barrel.rotateZ(Math.PI / 2);
  const parts: THREE.BufferGeometry[] = [barrel];
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const spokeGeo = new THREE.CapsuleGeometry(radius * 0.045, major * 0.68, 3, 6);
    spokeGeo.scale((width * 0.34) / (radius * 0.045), 1, 1);
    spokeGeo.translate(0, major * 0.42, 0);
    spokeGeo.rotateX(angle);
    parts.push(spokeGeo);
  }
  const hub = new THREE.SphereGeometry(radius * 0.18, 10, 8);
  hub.scale(0.55, 1, 1);
  hub.translate(width * 0.34, 0, 0);
  const hubMirror = hub.clone();
  hubMirror.translate(-width * 0.68, 0, 0);
  parts.push(hub, hubMirror);

  const rim = mergeNormalized(parts);
  const entry = { tire, rim };
  _wheelCache.set(key, entry);
  return entry;
}

const _vehicleGeoCache = new Map<string, Record<string, THREE.BufferGeometry>>();

function get4WheelCarGeos(kind: 'taxi' | 'iberia_sol' | 'furgon' | 'policia') {
  const cached = _vehicleGeoCache.get(kind);
  if (cached) return cached;

  const isVan = kind === 'furgon';
  const isSport = kind === 'iberia_sol';
  const length = isVan ? 4.7 : 4.2;
  const width = isVan ? 1.95 : 1.82;
  const wheelZ = length * 0.33;
  const archR = 0.47;
  const wheelY = 0.36;

  // Body side silhouette (+X = front, -X = rear, +Y = up)
  const body = new THREE.Shape();
  if (isVan) {
    body.moveTo(-2.22, 0.38);
    body.lineTo(-wheelZ - archR, 0.34);
    body.absarc(-wheelZ, wheelY, archR, Math.PI, 0, true);
    body.lineTo(wheelZ - archR, 0.31);
    body.absarc(wheelZ, wheelY, archR, Math.PI, 0, true);
    body.lineTo(2.18, 0.38);
    body.quadraticCurveTo(2.34, 0.62, 2.26, 1.02);
    body.quadraticCurveTo(1.88, 1.65, 1.38, 1.94);
    body.quadraticCurveTo(0.2, 2.04, -2.06, 1.94);
    body.quadraticCurveTo(-2.32, 1.92, -2.3, 1.15);
    body.closePath();
  } else if (isSport) {
    body.moveTo(-2.02, 0.38);
    body.lineTo(-wheelZ - archR, 0.31);
    body.absarc(-wheelZ, wheelY, archR, Math.PI, 0, true);
    body.lineTo(wheelZ - archR, 0.27);
    body.absarc(wheelZ, wheelY, archR, Math.PI, 0, true);
    body.lineTo(1.98, 0.34);
    body.quadraticCurveTo(2.14, 0.56, 1.94, 0.78);
    body.quadraticCurveTo(1.36, 0.89, 0.82, 0.94);
    body.lineTo(0.18, 1.32);
    body.quadraticCurveTo(-0.35, 1.38, -0.82, 1.28);
    body.quadraticCurveTo(-1.52, 1.04, -2.02, 0.94);
    body.quadraticCurveTo(-2.12, 0.65, -2.02, 0.38);
    body.closePath();
  } else {
    // Taxi & Policía modern European sedan / patrol crossover
    const roofY = kind === 'policia' ? 1.5 : 1.44;
    body.moveTo(-2.02, 0.38);
    body.lineTo(-wheelZ - archR, 0.32);
    body.absarc(-wheelZ, wheelY, archR, Math.PI, 0, true);
    body.lineTo(wheelZ - archR, 0.3);
    body.absarc(wheelZ, wheelY, archR, Math.PI, 0, true);
    body.lineTo(1.98, 0.36);
    body.quadraticCurveTo(2.14, 0.6, 1.98, 0.84);
    body.quadraticCurveTo(1.42, 0.93, 0.95, 0.98);
    body.lineTo(0.42, roofY);
    body.quadraticCurveTo(-0.18, roofY + 0.05, -0.86, roofY - 0.02);
    body.lineTo(-1.58, 1.0);
    body.quadraticCurveTo(-1.98, 0.98, -2.06, 0.84);
    body.closePath();
  }

  const shell = buildSideExtruded(body, width - 0.14, 0.14, 0.06, 12);

  // Inner dark floorpan / wheel-well liner so arches aren't see-through
  const underShape = new THREE.Shape();
  underShape.moveTo(-length * 0.44, 0.3);
  underShape.lineTo(length * 0.44, 0.3);
  underShape.lineTo(length * 0.42, 0.86);
  underShape.lineTo(-length * 0.42, 0.86);
  underShape.closePath();
  const underbody = buildSideExtruded(underShape, width - 0.56, 0.04, 0.02, 4);

  // Wraparound greenhouse glass silhouette matching cabin curvature
  const glassShape = new THREE.Shape();
  if (isVan) {
    glassShape.moveTo(1.12, 1.12);
    glassShape.lineTo(2.12, 1.08);
    glassShape.quadraticCurveTo(1.8, 1.62, 1.4, 1.84);
    glassShape.lineTo(1.06, 1.84);
    glassShape.closePath();
  } else if (isSport) {
    glassShape.moveTo(-1.42, 0.96);
    glassShape.lineTo(0.76, 0.94);
    glassShape.lineTo(0.16, 1.27);
    glassShape.quadraticCurveTo(-0.34, 1.32, -0.8, 1.24);
    glassShape.closePath();
  } else {
    const gTop = kind === 'policia' ? 1.43 : 1.37;
    glassShape.moveTo(-1.48, 0.98);
    glassShape.lineTo(0.88, 0.98);
    glassShape.lineTo(0.42, gTop);
    glassShape.quadraticCurveTo(-0.2, gTop + 0.04, -0.84, gTop - 0.02);
    glassShape.closePath();
  }
  const glass = buildSideExtruded(glassShape, width - 0.24, 0.06, 0.02, 8);

  // Curved bumper capsules
  const bumper = new THREE.CapsuleGeometry(0.1, width - 0.22, 6, 10);
  bumper.rotateZ(Math.PI / 2);
  bumper.scale(1, 0.9, 1.25);

  const geos = { shell, underbody, glass, bumper };
  _vehicleGeoCache.set(kind, geos);
  return geos;
}

function getMotoBodyGeo() {
  const cached = _vehicleGeoCache.get('moto');
  if (cached) return cached;

  // Classic European Vespa / Café Scooter sculpted profile (+X = front, -X = rear)
  const s = new THREE.Shape();
  s.moveTo(-0.84, 0.66);
  s.quadraticCurveTo(-0.88, 0.44, -0.58, 0.36);
  s.lineTo(0.05, 0.26);
  s.quadraticCurveTo(0.32, 0.24, 0.48, 0.38);
  s.quadraticCurveTo(0.66, 0.62, 0.56, 0.96);
  s.quadraticCurveTo(0.46, 1.04, 0.38, 0.92);
  s.quadraticCurveTo(0.36, 0.56, 0.22, 0.38);
  s.lineTo(-0.14, 0.38);
  s.quadraticCurveTo(-0.26, 0.54, -0.3, 0.66);
  s.quadraticCurveTo(-0.6, 0.72, -0.84, 0.66);
  s.closePath();
  const fairing = buildSideExtruded(s, 0.44, 0.09, 0.04, 12);

  const mudguard = new THREE.TorusGeometry(0.31, 0.065, 8, 12, Math.PI * 0.78);
  mudguard.rotateY(Math.PI / 2);
  mudguard.rotateX(-Math.PI * 0.14);

  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.34, 0.02, -0.04),
    new THREE.Vector3(-0.22, 0.05, 0.03),
    new THREE.Vector3(0, 0.02, 0.04),
    new THREE.Vector3(0.22, 0.05, 0.03),
    new THREE.Vector3(0.34, 0.02, -0.04),
  ]);
  const handlebar = new THREE.TubeGeometry(handleCurve, 14, 0.024, 8, false);

  const exhaustProfile = [
    new THREE.Vector2(0.001, -0.35),
    new THREE.Vector2(0.038, -0.34),
    new THREE.Vector2(0.058, -0.05),
    new THREE.Vector2(0.045, 0.28),
    new THREE.Vector2(0.026, 0.35),
  ];
  const exhaust = new THREE.LatheGeometry(exhaustProfile, 10);
  exhaust.rotateX(Math.PI / 2);

  const geos = { fairing, mudguard, handlebar, exhaust };
  _vehicleGeoCache.set('moto', geos);
  return geos;
}

function getBoatHullGeos() {
  const cached = _vehicleGeoCache.get('lancha');
  if (cached) return cached;

  // Pointed parabolic Mediterranean speedboat hull planform (-Y in shape maps to +Z bow after rotateX(-PI/2))
  const plan = new THREE.Shape();
  plan.moveTo(0, -2.85); // Bow tip
  plan.quadraticCurveTo(0.95, -1.65, 0.98, 0.2);
  plan.quadraticCurveTo(0.96, 1.55, 0.84, 2.25);
  plan.quadraticCurveTo(0, 2.42, -0.84, 2.25);
  plan.quadraticCurveTo(-0.96, 1.55, -0.98, 0.2);
  plan.quadraticCurveTo(-0.95, -1.65, 0, -2.85);
  plan.closePath();

  const hull = new THREE.ExtrudeGeometry(plan, {
    depth: 0.42,
    bevelEnabled: true,
    bevelThickness: 0.24,
    bevelSize: 0.22,
    bevelSegments: 3,
    curveSegments: 14,
  });
  hull.translate(0, 0, 0.05);
  hull.rotateX(-Math.PI / 2);
  hull.computeVertexNormals();

  // Inner open cockpit teak deck
  const deckPlan = new THREE.Shape();
  deckPlan.moveTo(0, -1.8);
  deckPlan.quadraticCurveTo(0.78, -0.95, 0.8, 0.3);
  deckPlan.lineTo(0.72, 1.95);
  deckPlan.lineTo(-0.72, 1.95);
  deckPlan.lineTo(-0.8, 0.3);
  deckPlan.quadraticCurveTo(-0.78, -0.95, 0, -1.8);
  deckPlan.closePath();

  const deck = new THREE.ExtrudeGeometry(deckPlan, {
    depth: 0.08,
    bevelEnabled: false,
    curveSegments: 10,
  });
  deck.rotateX(-Math.PI / 2);
  deck.computeVertexNormals();

  // Stainless steel bow grab rail
  const railCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.72, 0.72, 0.95),
    new THREE.Vector3(-0.52, 0.8, 2.05),
    new THREE.Vector3(0, 0.84, 2.72),
    new THREE.Vector3(0.52, 0.8, 2.05),
    new THREE.Vector3(0.72, 0.72, 0.95),
  ]);
  const bowRail = new THREE.TubeGeometry(railCurve, 18, 0.025, 8, false);

  const geos = { hull, deck, bowRail };
  _vehicleGeoCache.set('lancha', geos);
  return geos;
}

// ---- CHARACTER BUILDER ----

export function createArticulatedCharacter(
  jacketColor: string,
  pantsColor: string,
  contactShadowTex: THREE.Texture,
  isPolice = false,
): ArticulatedCharacterRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const geos = getCharGeos();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe3b18c, roughness: 0.72, metalness: 0.02 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: jacketColor, roughness: 0.62, metalness: 0.08 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.82, metalness: 0.02 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1a1917, roughness: 0.4, metalness: 0.12 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.75 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x211915, roughness: 0.78, metalness: 0.06 });

  // Contact shadow disc grounded at y=0.015
  const shadowPlane = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 16),
    new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, opacity: 0.65, depthWrite: false }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.015;
  root.add(shadowPlane);

  // Sculpted tapered torso
  const torso = new THREE.Mesh(geos.torso, jacketMat);
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Neck + rounded collar + V-shirt chest insert
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.14, 12), skinMat);
  neck.position.y = 1.46;
  bodyGroup.add(neck);

  const collar = new THREE.Mesh(geos.collar, jacketMat);
  collar.position.set(0, 1.4, 0.01);
  bodyGroup.add(collar);

  const shirtInsert = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 10, 8),
    new THREE.MeshStandardMaterial({ color: isPolice ? 0x60a5fa : 0xf5f5f4, roughness: 0.6 }),
  );
  shirtInsert.scale.set(0.85, 1.15, 0.58);
  shirtInsert.position.set(0, 1.31, 0.1);
  bodyGroup.add(shirtInsert);

  // Contoured waist belt + rounded metallic buckle
  const belt = new THREE.Mesh(
    geos.belt,
    new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.35, metalness: 0.4 }),
  );
  belt.position.y = 0.82;
  const buckle = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.022, 0.026, 4, 8),
    new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.25, metalness: 0.85 }),
  );
  buckle.rotation.z = Math.PI / 2;
  buckle.position.set(0, 0.82, 0.142);
  bodyGroup.add(belt, buckle);

  // Sculpted oval head + facial anatomy attached directly to head
  const head = new THREE.Mesh(geos.head, skinMat);
  head.position.y = 1.64;
  head.castShadow = true;
  bodyGroup.add(head);

  const nose = new THREE.Mesh(new THREE.CapsuleGeometry(0.017, 0.024, 4, 8), skinMat);
  nose.position.set(0, -0.015, 0.148);
  nose.rotation.x = -0.25;
  head.add(nose);

  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), skinMat);
    ear.scale.set(0.55, 1.15, 0.82);
    ear.position.set(sx * 0.138, -0.01, -0.005);
    head.add(ear);
  }

  if (isPolice) {
    const capCrown = new THREE.Mesh(
      geos.capCrown,
      new THREE.MeshStandardMaterial({ color: 0x172554, roughness: 0.48 }),
    );
    capCrown.position.set(0, 0.075, -0.008);
    const capBand = new THREE.Mesh(
      geos.capBand,
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.25 }),
    );
    capBand.position.set(0, 0.085, -0.005);
    const capBadge = new THREE.Mesh(
      new THREE.SphereGeometry(0.022, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.22, metalness: 0.85 }),
    );
    capBadge.scale.set(1, 1.2, 0.5);
    capBadge.position.set(0, 0.115, 0.142);
    const visor = new THREE.Mesh(
      geos.capVisor,
      new THREE.MeshStandardMaterial({ color: 0x0a0f1e, roughness: 0.18, metalness: 0.3 }),
    );
    visor.position.set(0, 0.068, 0.045);
    visor.rotation.x = 0.22;
    head.add(capCrown, capBand, capBadge, visor);
  } else {
    const hair = new THREE.Mesh(geos.hairDome, hairMat);
    hair.position.set(0, 0.035, -0.018);
    hair.rotation.x = -0.24;
    const sweep = new THREE.Mesh(geos.hairSweep, hairMat);
    sweep.position.set(0, 0.145, 0.072);
    head.add(hair, sweep);

    const lensMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.12, metalness: 0.78 });
    for (const sx of [-1, 1]) {
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), lensMat);
      lens.scale.set(1.18, 0.82, 0.42);
      lens.position.set(sx * 0.052, 0.02, 0.144);
      head.add(lens);
    }
    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.04, 6), lensMat);
    bridge.rotation.z = Math.PI / 2;
    bridge.position.set(0, 0.03, 0.156);
    head.add(bridge);
  }

  // Sculpted articulated arms
  const makeArm = (side: number): THREE.Group => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.252, 1.32, 0);
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), jacketMat);
    shoulder.castShadow = true;
    const sleeve = new THREE.Mesh(geos.sleeve, jacketMat);
    sleeve.castShadow = true;
    const hand = new THREE.Mesh(geos.hand, skinMat);
    hand.position.set(0, -0.47, 0.01);
    armPivot.add(shoulder, sleeve, hand);
    return armPivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  bodyGroup.add(leftArm, rightArm);

  // Sculpted articulated legs + curved sneakers
  const makeLeg = (side: number): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.135, 0.78, 0);
    const hip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), pantsMat);
    const legMesh = new THREE.Mesh(geos.trouser, pantsMat);
    legMesh.castShadow = true;
    const shoe = new THREE.Mesh(geos.shoe, shoeMat);
    shoe.position.set(0, -0.695, 0.045);
    shoe.castShadow = true;
    const sole = new THREE.Mesh(geos.sole, soleMat);
    sole.position.set(0, -0.745, 0.045);
    legPivot.add(hip, legMesh, shoe, sole);
    return legPivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  bodyGroup.add(leftLeg, rightLeg);

  return { root, bodyGroup, head, leftArm, rightArm, leftLeg, rightLeg, jacketMat };
}

// ---- VEHICLE BUILDER ----

export function createVehicleModel(
  kind: VehicleKind,
  colorOverride: string,
  contactShadowTex: THREE.Texture,
  isSoftwareGl: boolean,
): VehicleRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const bodyPaintMat = new THREE.MeshPhysicalMaterial({
    color: colorOverride,
    roughness: 0.24,
    metalness: 0.45,
    clearcoat: isSoftwareGl ? 0 : 0.85,
    clearcoatRoughness: 0.12,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1f2428, roughness: 0.55, metalness: 0.25 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe4e4e7, roughness: 0.18, metalness: 0.88 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1c2836,
    roughness: 0.1,
    metalness: 0.1,
    transparent: true,
    opacity: isSoftwareGl ? 0.72 : 0.65,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.88, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.22, metalness: 0.85 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xfef08a,
    emissiveIntensity: 0.65,
    roughness: 0.15,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.55,
    roughness: 0.2,
  });

  const wheels: THREE.Group[] = [];
  const frontPivots: THREE.Group[] = [];

  const makeWheel = (radius: number, width: number): THREE.Group => {
    const wg = new THREE.Group();
    const { tire: tireGeo, rim: rimGeo } = getWheelGeos(radius, width);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    wg.add(tire, rim);
    return wg;
  };

  if (kind === 'moto') {
    const geos = getMotoBodyGeo();
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.95, 16),
      new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, opacity: 0.55, depthWrite: false }),
    );
    shadow.scale.set(0.75, 1.4, 1);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.018;
    root.add(shadow);

    const fairing = new THREE.Mesh(geos.fairing, bodyPaintMat);
    fairing.castShadow = true;
    bodyGroup.add(fairing);

    const mudguard = new THREE.Mesh(geos.mudguard, bodyPaintMat);
    mudguard.position.set(0, 0.32, 0.66);
    bodyGroup.add(mudguard);

    // Twin chrome front fork tubes
    for (const sx of [-0.11, 0.11]) {
      const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.022, 0.72, 8), chromeMat);
      fork.position.set(sx, 0.62, 0.58);
      fork.rotation.x = -0.3;
      bodyGroup.add(fork);
    }

    // Curved flyscreen
    const windscreen = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.26, 0.32, 12, 1, true, -Math.PI * 0.36, Math.PI * 0.72),
      glassMat,
    );
    windscreen.material.side = THREE.DoubleSide;
    windscreen.position.set(0, 1.12, 0.38);
    windscreen.rotation.x = -0.32;
    bodyGroup.add(windscreen);

    // Swept handlebar + rubber grips + round mirrors
    const handlebar = new THREE.Mesh(geos.handlebar, chromeMat);
    handlebar.position.set(0, 0.99, 0.45);
    bodyGroup.add(handlebar);

    for (const sx of [-1, 1]) {
      const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.09, 4, 8), trimMat);
      grip.rotation.z = Math.PI / 2;
      grip.position.set(sx * 0.32, 1.01, 0.41);
      const mirrorStem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.15, 6), chromeMat);
      mirrorStem.position.set(sx * 0.26, 1.1, 0.44);
      mirrorStem.rotation.z = -sx * 0.25;
      const mirrorHead = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), chromeMat);
      mirrorHead.scale.set(1.2, 0.85, 0.45);
      mirrorHead.position.set(sx * 0.29, 1.17, 0.43);
      bodyGroup.add(grip, mirrorStem, mirrorHead);
    }

    // Contoured leather saddle
    const seat = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.16, 0.42, 6, 10),
      new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.72 }),
    );
    seat.rotation.x = Math.PI / 2;
    seat.scale.set(1.15, 1, 0.52);
    seat.position.set(0, 0.72, -0.25);
    bodyGroup.add(seat);

    // Round chrome headlight nacelle + glowing lens dome
    const hlShell = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), chromeMat);
    hlShell.scale.set(1, 1, 0.78);
    hlShell.position.set(0, 0.86, 0.62);
    const hlLens = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 8), headlightMat);
    hlLens.scale.set(1, 1, 0.45);
    hlLens.position.set(0, 0.86, 0.68);
    bodyGroup.add(hlShell, hlLens);

    const tl = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.09, 4, 8), taillightMat);
    tl.rotation.z = Math.PI / 2;
    tl.position.set(0, 0.63, -0.87);
    bodyGroup.add(tl);

    const exhaust = new THREE.Mesh(geos.exhaust, chromeMat);
    exhaust.position.set(0.24, 0.34, -0.45);
    exhaust.rotation.x = -0.1;
    bodyGroup.add(exhaust);

    const fwPivot = new THREE.Group();
    fwPivot.position.set(0, 0.28, 0.72);
    const fw = makeWheel(0.28, 0.14);
    fwPivot.add(fw);
    wheels.push(fw);
    frontPivots.push(fwPivot);

    const rw = makeWheel(0.28, 0.16);
    rw.position.set(0, 0.28, -0.68);
    wheels.push(rw);
    root.add(fwPivot, rw);

    return { root, bodyGroup, wheels, frontPivots, bodyPaintMat, headlightMat, taillightMat };
  }

  if (kind === 'lancha') {
    const geos = getBoatHullGeos();
    const hull = new THREE.Mesh(geos.hull, bodyPaintMat);
    hull.castShadow = true;
    hull.receiveShadow = true;
    bodyGroup.add(hull);

    // Contrasting Mediterranean navy/cyan accent sheer trim
    const accent = new THREE.Mesh(
      geos.hull,
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3 }),
    );
    accent.scale.set(1.015, 0.22, 0.99);
    accent.position.y = 0.5;
    bodyGroup.add(accent);

    // Teak cockpit deck
    const deck = new THREE.Mesh(
      geos.deck,
      new THREE.MeshStandardMaterial({ color: 0xb47b48, roughness: 0.78 }),
    );
    deck.position.y = 0.66;
    bodyGroup.add(deck);

    // Stainless bow rail
    const bowRail = new THREE.Mesh(geos.bowRail, chromeMat);
    bodyGroup.add(bowRail);

    // Wraparound curved tinted windshield
    const screen = new THREE.Mesh(
      new THREE.CylinderGeometry(0.84, 0.92, 0.44, 16, 1, true, -Math.PI * 0.42, Math.PI * 0.84),
      glassMat,
    );
    screen.material.side = THREE.DoubleSide;
    screen.position.set(0, 0.92, 0.45);
    screen.rotation.x = -0.28;
    bodyGroup.add(screen);

    // Sculpted helm console + tilted steering wheel
    const helm = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.36, 6, 10), trimMat);
    helm.rotation.z = Math.PI / 2;
    helm.scale.set(1, 1, 0.78);
    helm.position.set(0, 0.86, 0.46);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 8, 16), chromeMat);
    wheel.position.set(0.2, 0.98, 0.16);
    wheel.rotation.x = -0.55;
    bodyGroup.add(helm, wheel);

    // Padded cream U-lounge seating
    const cushionMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.72 });
    const bench = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.15, 6, 10), cushionMat);
    bench.rotation.z = Math.PI / 2;
    bench.position.set(0, 0.82, -1.52);
    const backrest = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 1.18, 6, 10), cushionMat);
    backrest.rotation.z = Math.PI / 2;
    backrest.position.set(0, 1.02, -1.85);
    bodyGroup.add(bench, backrest);

    // Twin streamlined outboard engines
    for (const sx of [-0.3, 0.3]) {
      const cowl = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.26, 6, 10), trimMat);
      cowl.position.set(sx, 0.78, -2.55);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.05, 0.56, 8), trimMat);
      leg.position.set(sx, 0.38, -2.58);
      const propHub = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 8), chromeMat);
      propHub.rotation.x = -Math.PI / 2;
      propHub.position.set(sx, 0.18, -2.68);
      bodyGroup.add(cowl, leg, propHub);
    }

    return { root, bodyGroup, wheels, frontPivots, bodyPaintMat, headlightMat, taillightMat };
  }

  // 4-wheel aerodynamic vehicles
  const isVan = kind === 'furgon';
  const length = isVan ? 4.7 : 4.2;
  const width = isVan ? 1.95 : 1.82;
  const wheelZ = length * 0.33;
  const wheelX = width * 0.5 - 0.05;
  const wheelY = 0.36;

  const geos = get4WheelCarGeos(kind);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(length * 0.62, 18),
    new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, opacity: 0.62, depthWrite: false }),
  );
  shadow.scale.set((width + 0.55) / (length * 1.24), 1, 1);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.018;
  root.add(shadow);

  const shell = new THREE.Mesh(geos.shell, bodyPaintMat);
  shell.castShadow = true;
  shell.receiveShadow = true;
  bodyGroup.add(shell);

  const underbody = new THREE.Mesh(geos.underbody, trimMat);
  bodyGroup.add(underbody);

  const glass = new THREE.Mesh(geos.glass, glassMat);
  bodyGroup.add(glass);

  // Curved front and rear bumpers
  const frontBumper = new THREE.Mesh(geos.bumper, trimMat);
  frontBumper.position.set(0, 0.36, length / 2 - 0.04);
  const rearBumper = new THREE.Mesh(geos.bumper, trimMat);
  rearBumper.position.set(0, 0.36, -length / 2 + 0.04);
  bodyGroup.add(frontBumper, rearBumper);

  // Flared wheel-arch trim + teardrop side mirrors + sculpted headlights/taillights
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const flare = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 6, 12, Math.PI), trimMat);
      flare.rotation.y = Math.PI / 2;
      flare.position.set(sx * (width * 0.45), wheelY, sz * wheelZ);
      bodyGroup.add(flare);
    }

    // Teardrop side mirror
    const mirror = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), bodyPaintMat);
    mirror.scale.set(1.25, 0.72, 0.88);
    mirror.position.set(sx * (width * 0.53), isVan ? 1.38 : 1.04, isVan ? 1.55 : 0.65);
    bodyGroup.add(mirror);

    // Swept sculpted headlights
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), headlightMat);
    hl.scale.set(1.35, 0.62, 0.45);
    hl.position.set(sx * (width * 0.33), isVan ? 0.74 : 0.67, length / 2 - 0.03);
    hl.rotation.y = sx * 0.25;

    // Sculpted LED capsule taillights
    const tl = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.2, 4, 8), taillightMat);
    tl.rotation.z = Math.PI / 2;
    tl.position.set(sx * (width * 0.33), isVan ? 0.82 : 0.74, -length / 2 + 0.02);
    bodyGroup.add(hl, tl);
  }

  // Front grille accent
  const grille = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, width * 0.34, 4, 8), trimMat);
  grille.rotation.z = Math.PI / 2;
  grille.position.set(0, isVan ? 0.62 : 0.56, length / 2 + 0.01);
  bodyGroup.add(grille);

  let sirenRedMat: THREE.MeshStandardMaterial | undefined;
  let sirenBlueMat: THREE.MeshStandardMaterial | undefined;

  if (kind === 'taxi') {
    // Classic Madrid Taxi diagonal red stripe along curved doors + rounded TAXI pod
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3 });
    for (const sx of [-1, 1]) {
      const stripe = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 1.32, 4, 8), stripeMat);
      stripe.rotation.x = Math.PI / 2 - 0.16;
      stripe.scale.set(0.4, 1, 2.2);
      stripe.position.set(sx * (width * 0.475), 0.72, 0.04);
      bodyGroup.add(stripe);
    }
    const taxiPod = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.095, 0.34, 6, 10),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfacc15,
        emissiveIntensity: 0.6,
        roughness: 0.2,
      }),
    );
    taxiPod.rotation.z = Math.PI / 2;
    taxiPod.scale.set(1, 0.85, 1.15);
    taxiPod.position.set(0, 1.54, 0.02);
    bodyGroup.add(taxiPod);
  } else if (kind === 'iberia_sol') {
    // Aerodynamic curved GT rear spoiler + twin chrome round exhausts
    const wing = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, width - 0.34, 6, 10), trimMat);
    wing.rotation.z = Math.PI / 2;
    wing.scale.set(1, 0.65, 2.1);
    wing.position.set(0, 1.13, -length / 2 + 0.24);
    bodyGroup.add(wing);

    for (const sx of [-0.54, 0.54]) {
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.18, 8), trimMat);
      pylon.position.set(sx, 1.03, -length / 2 + 0.24);
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.16, 10), chromeMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(sx * 0.82, 0.34, -length / 2 - 0.01);
      bodyGroup.add(pylon, pipe);
    }
  } else if (kind === 'furgon') {
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45 });
    for (const sx of [-1, 1]) {
      const stripe = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 3.3, 4, 8), stripeMat);
      stripe.rotation.x = Math.PI / 2;
      stripe.scale.set(0.35, 1, 1.6);
      stripe.position.set(sx * (width * 0.465), 0.92, -0.2);
      bodyGroup.add(stripe);
    }
  } else if (kind === 'policia') {
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
    for (const sx of [-1, 1]) {
      const whiteDoor = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 1.15, 6, 10), whiteMat);
      whiteDoor.rotation.x = Math.PI / 2;
      whiteDoor.scale.set(0.16, 1, 1.18);
      whiteDoor.position.set(sx * (width * 0.46), 0.72, -0.04);
      bodyGroup.add(whiteDoor);
    }

    // Tubular front push bar
    const pushCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.36, 0.38, length / 2 + 0.02),
      new THREE.Vector3(-0.32, 0.68, length / 2 + 0.08),
      new THREE.Vector3(0, 0.72, length / 2 + 0.1),
      new THREE.Vector3(0.32, 0.68, length / 2 + 0.08),
      new THREE.Vector3(0.36, 0.38, length / 2 + 0.02),
    ]);
    const pushBar = new THREE.Mesh(new THREE.TubeGeometry(pushCurve, 12, 0.032, 6, false), trimMat);
    bodyGroup.add(pushBar);

    sirenRedMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 0.3,
      roughness: 0.2,
    });
    sirenBlueMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x2563eb,
      emissiveIntensity: 0.3,
      roughness: 0.2,
    });
    const barY = 1.56;
    const barBridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.38, 4, 8), trimMat);
    barBridge.rotation.z = Math.PI / 2;
    barBridge.position.set(0, barY - 0.02, -0.15);
    const barBlue = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.28, 6, 10), sirenBlueMat);
    barBlue.rotation.z = Math.PI / 2;
    barBlue.position.set(-0.34, barY + 0.02, -0.15);
    const barRed = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.28, 6, 10), sirenRedMat);
    barRed.rotation.z = Math.PI / 2;
    barRed.position.set(0.34, barY + 0.02, -0.15);
    bodyGroup.add(barBridge, barBlue, barRed);
  }

  for (const sx of [-1, 1]) {
    const fwPivot = new THREE.Group();
    fwPivot.position.set(sx * wheelX, wheelY, wheelZ);
    const fw = makeWheel(0.36, 0.24);
    fwPivot.add(fw);
    wheels.push(fw);
    frontPivots.push(fwPivot);
    root.add(fwPivot);

    const rw = makeWheel(0.36, 0.24);
    rw.position.set(sx * wheelX, wheelY, -wheelZ);
    wheels.push(rw);
    root.add(rw);
  }

  return {
    root,
    bodyGroup,
    wheels,
    frontPivots,
    bodyPaintMat,
    headlightMat,
    taillightMat,
    sirenRedMat,
    sirenBlueMat,
  };
}

// ---- BUILDINGS & LANDMARKS ----

export function createMadridBuilding(def: BuildingDef, textures: MadridTexturePack): THREE.Group {
  const group = new THREE.Group();
  group.position.set(def.x, 0, def.z);

  const isBrick = def.style === 'residencial_ladrillo' || def.style === 'casa_correos';
  const isIndustrial = def.style === 'industrial_nave';
  const baseTex = isIndustrial
    ? textures.facadeIndustrial
    : isBrick
    ? textures.facadeBrick
    : textures.facadeWarm;

  const facadeMat = new THREE.MeshStandardMaterial({
    color: def.facadeColor,
    map: baseTex,
    roughness: isIndustrial ? 0.55 : 0.78,
    metalness: isIndustrial ? 0.35 : 0.05,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: def.trimColor,
    roughness: 0.68,
    metalness: 0.08,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: def.roofColor,
    roughness: 0.65,
    metalness: 0.15,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x1e2226,
    roughness: 0.42,
    metalness: 0.72,
  });

  // 1. Stone ground-floor plinth
  const plinthH = 3.2;
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(def.width + 0.3, plinthH, def.depth + 0.3),
    trimMat,
  );
  plinth.position.y = plinthH / 2;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // 2. Main upper facade volume
  const upperH = def.height - plinthH;
  const body = new THREE.Mesh(new THREE.BoxGeometry(def.width, upperH, def.depth), facadeMat);
  body.position.y = plinthH + upperH / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // 3. Molded cornice ledge
  const cornice = new THREE.Mesh(
    new THREE.BoxGeometry(def.width + 0.8, 0.7, def.depth + 0.8),
    trimMat,
  );
  cornice.position.y = def.height + 0.25;
  group.add(cornice);

  // 4. Mansard, Modernist dome, Alpine/Andalusian gable or Valencian arched ribs
  if (def.style === 'gran_via_monumental' || def.style === 'casa_correos') {
    const mansard = new THREE.Mesh(
      new THREE.CylinderGeometry(
        Math.min(def.width, def.depth) * 0.44,
        Math.min(def.width, def.depth) * 0.64,
        2.8,
        4,
      ),
      roofMat,
    );
    mansard.rotation.y = Math.PI / 4;
    mansard.position.y = def.height + 1.9;
    mansard.scale.set(def.width / Math.min(def.width, def.depth), 1, def.depth / Math.min(def.width, def.depth));
    group.add(mansard);
    // Ornamental rotunda cupola on monumental buildings
    const dome = new THREE.Mesh(new THREE.SphereGeometry(Math.min(def.width, def.depth) * 0.24, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), roofMat);
    dome.position.y = def.height + 3.2;
    group.add(dome);
  } else if (def.style === 'modernista_bcn') {
    // Organic Catalan Modernista curved vault + corner turrets
    const vault = new THREE.Mesh(
      new THREE.CylinderGeometry(Math.min(def.width, def.depth) * 0.46, Math.min(def.width, def.depth) * 0.48, def.width * 0.78, 14, 1, false, 0, Math.PI),
      roofMat,
    );
    vault.rotation.z = Math.PI / 2;
    vault.position.y = def.height + 0.45;
    group.add(vault);
  } else if (def.style === 'sierra_piedra' || def.style === 'sevilla_andaluz') {
    const gable = new THREE.Mesh(new THREE.ConeGeometry(Math.max(def.width, def.depth) * 0.65, 3.2, 4), roofMat);
    gable.rotation.y = Math.PI / 4;
    gable.position.y = def.height + 2.0;
    group.add(gable);
  } else if (def.style === 'valencia_moderno') {
    for (let i = -1; i <= 1; i++) {
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry(Math.min(def.width, def.depth) * 0.42, 0.48, 8, 18, Math.PI),
        roofMat,
      );
      rib.position.set(i * (def.width * 0.24), def.height + 0.5, 0);
      rib.rotation.y = Math.PI / 2;
      group.add(rib);
    }
  } else {
    const roofCap = new THREE.Mesh(
      new THREE.BoxGeometry(def.width - 0.6, 0.9, def.depth - 0.6),
      roofMat,
    );
    roofCap.position.y = def.height + 0.9;
    group.add(roofCap);
  }

  // 5. Open wrought-iron Juliet balconies with curved railings (no solid black cubes!)
  if (!isIndustrial && def.style !== 'estacion_cristal' && def.style !== 'valencia_moderno') {
    const balconyCount = Math.max(2, Math.floor(def.width / 6));
    const spacing = (def.width - 4) / Math.max(1, balconyCount - 1);
    const slabGeo = new THREE.CylinderGeometry(0.95, 0.95, 0.12, 12, 1, false, -Math.PI * 0.5, Math.PI);
    slabGeo.scale(1, 1, 0.45);
    const railGeo = new THREE.TorusGeometry(0.92, 0.045, 6, 12, Math.PI);
    railGeo.rotateX(Math.PI / 2);
    railGeo.scale(1, 1, 0.45);

    for (let floor = 1; floor <= 2; floor++) {
      const by = plinthH + floor * 3.8;
      if (by >= def.height - 1.5) break;
      for (let i = 0; i < balconyCount; i++) {
        const bx = -def.width / 2 + 2 + i * spacing;
        for (const sz of [-1, 1]) {
          const balc = new THREE.Group();
          balc.position.set(bx, by - 0.35, sz * (def.depth / 2 + 0.02));
          if (sz < 0) balc.rotation.y = Math.PI;

          const slab = new THREE.Mesh(slabGeo, trimMat);
          const topRail = new THREE.Mesh(railGeo, ironMat);
          topRail.position.y = 0.72;
          balc.add(slab, topRail);

          for (const a of [-0.95, -0.45, 0, 0.45, 0.95]) {
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.72, 6), ironMat);
            post.position.set(Math.sin(a) * 0.88, 0.36, Math.cos(a) * 0.38);
            balc.add(post);
          }
          group.add(balc);
        }
      }
    }
  }

  // 6. Iconic Puerta del Sol clock tower (Casa del Reloj) with octagonal cupola & dome
  if (def.hasClockTower) {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.0, 7.2, 8), trimMat);
    tower.position.set(0, def.height + 5.1, -def.depth * 0.15);
    tower.castShadow = true;
    group.add(tower);

    const spire = new THREE.Mesh(new THREE.ConeGeometry(2.5, 4.4, 8), ironMat);
    spire.position.set(0, def.height + 10.9, -def.depth * 0.15);
    group.add(spire);

    const clockFace = new THREE.Mesh(
      new THREE.CylinderGeometry(1.3, 1.3, 0.25, 20),
      new THREE.MeshStandardMaterial({
        color: 0xfffbeb,
        emissive: 0xfde68a,
        emissiveIntensity: 0.45,
        roughness: 0.3,
      }),
    );
    clockFace.rotation.x = Math.PI / 2;
    clockFace.position.set(0, def.height + 6.4, -def.depth * 0.15 - 2.75);
    group.add(clockFace);
  }

  // 7. Storefront sign plaque + curved fabric awning
  if (def.signText) {
    const faceNorth = def.z > 0;
    const signTex = createSignCanvasTexture(def.signText, '#1c1917', '#fbbf24');
    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.min(def.width * 0.72, 9.5), 1.7),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 }),
    );
    signMesh.position.set(0, 3.7, faceNorth ? -def.depth / 2 - 0.22 : def.depth / 2 + 0.22);
    if (faceNorth) signMesh.rotation.y = Math.PI;
    group.add(signMesh);

    if (!isIndustrial) {
      const awning = new THREE.Mesh(
        new THREE.CylinderGeometry(0.72, 0.72, Math.min(def.width * 0.65, 7.5), 10, 1, false, 0, Math.PI * 0.5),
        new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.78 }),
      );
      awning.rotation.z = Math.PI / 2;
      awning.position.set(0, 2.52, faceNorth ? -def.depth / 2 - 0.14 : def.depth / 2 + 0.14);
      if (faceNorth) awning.rotation.y = Math.PI;
      group.add(awning);
    }
  }

  return group;
}

export function createSolPlazaMonument(): THREE.Group {
  const group = new THREE.Group();
  group.position.set(6, 0, -4);

  const graniteMat = new THREE.MeshStandardMaterial({ color: 0x9c958b, roughness: 0.78 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x453528, roughness: 0.32, metalness: 0.74 });
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.12,
    metalness: 0.3,
    transparent: true,
    opacity: 0.85,
  });

  // Pedestal steps + turned stone basin rim
  const step1 = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.5, 0.4, 20), graniteMat);
  step1.position.y = 0.2;
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.7, 0.55, 20), graniteMat);
  basin.position.y = 0.65;
  const water = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.35, 0.1, 20), waterMat);
  water.position.y = 0.92;

  const plinthProfile = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.92, 0),
    new THREE.Vector2(0.76, 0.45),
    new THREE.Vector2(0.68, 1.85),
    new THREE.Vector2(0.86, 2.15),
    new THREE.Vector2(0.01, 2.2),
  ];
  const plinth = new THREE.Mesh(new THREE.LatheGeometry(plinthProfile, 16), graniteMat);
  plinth.position.y = 0.85;
  plinth.castShadow = true;

  // Sculpted Oso y Madroño bronze statue
  const bearBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.56, 8, 12), bronzeMat);
  bearBody.position.set(-0.34, 3.68, 0);
  bearBody.rotation.z = -0.28;
  const bearHips = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), bronzeMat);
  bearHips.position.set(-0.46, 3.36, 0);
  const bearHead = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), bronzeMat);
  bearHead.position.set(-0.14, 4.24, 0);
  const bearSnout = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.11, 4, 8), bronzeMat);
  bearSnout.rotation.z = -Math.PI / 3;
  bearSnout.position.set(0.03, 4.28, 0);
  for (const sz of [-0.12, 0.12]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), bronzeMat);
    ear.position.set(-0.18, 4.41, sz);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.4, 4, 8), bronzeMat);
    arm.rotation.z = -0.82;
    arm.position.set(0.06, 4.02, sz * 1.4);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.34, 4, 8), bronzeMat);
    leg.position.set(-0.48, 3.18, sz * 1.5);
    group.add(ear, arm, leg);
  }

  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.32, 3.0, 0),
    new THREE.Vector3(0.38, 3.7, 0.04),
    new THREE.Vector3(0.34, 4.45, -0.02),
    new THREE.Vector3(0.36, 4.95, 0),
  ]);
  const treeTrunk = new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 10, 0.13, 8, false), bronzeMat);
  const canopyOffsets: [number, number, number, number][] = [
    [0.35, 5.08, 0, 0.54],
    [0.02, 4.92, 0.26, 0.4],
    [0.62, 4.96, -0.22, 0.4],
    [0.34, 5.44, 0.12, 0.38],
  ];
  for (const [cx, cy, cz, r] of canopyOffsets) {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), bronzeMat);
    puff.position.set(cx, cy, cz);
    group.add(puff);
  }

  group.add(step1, basin, water, plinth, bearBody, bearHips, bearHead, bearSnout, treeTrunk);
  return group;
}

export function createStreetLamp(): { group: THREE.Group; bulbMat: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x222629, roughness: 0.42, metalness: 0.72 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.15,
    roughness: 0.2,
  });

  const baseProfile = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.3, 0),
    new THREE.Vector2(0.28, 0.2),
    new THREE.Vector2(0.18, 0.55),
    new THREE.Vector2(0.2, 0.78),
    new THREE.Vector2(0.12, 0.92),
  ];
  const base = new THREE.Mesh(new THREE.LatheGeometry(baseProfile, 12), poleMat);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.12, 4.1, 10), poleMat);
  pole.position.y = 2.95;

  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 4.95, 0),
    new THREE.Vector3(0, 5.42, 0.12),
    new THREE.Vector3(0, 5.55, 0.48),
    new THREE.Vector3(0, 5.32, 0.74),
  ]);
  const swanNeck = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 12, 0.045, 8, false), poleMat);

  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), bulbMat);
  lantern.position.set(0, 5.1, 0.74);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.2, 10), poleMat);
  cap.position.set(0, 5.34, 0.74);

  group.add(base, pole, swanNeck, lantern, cap);
  return { group, bulbMat };
}

export function createInteriorSceneRoom(portal: InteriorPortal): THREE.Group {
  const room = new THREE.Group();
  const { x, y, z } = portal.interiorCenter;
  room.position.set(x, y, z);

  const floorColors: Record<InteriorPortal['type'], number> = {
    cafeteria: 0x7c4a2d,
    tienda_ropa: 0xd6d3d1,
    taller: 0x4b5563,
    piso_franco: 0x9a714d,
  };
  const wallColors: Record<InteriorPortal['type'], number> = {
    cafeteria: 0xf4e4cc,
    tienda_ropa: 0xf5f5f4,
    taller: 0x6b7280,
    piso_franco: 0xe7dfd3,
  };

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 16),
    new THREE.MeshStandardMaterial({ color: floorColors[portal.type], roughness: 0.55 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  room.add(floor);

  const wallMat = new THREE.MeshStandardMaterial({ color: wallColors[portal.type], roughness: 0.82 });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(16, 4.5, 0.4), wallMat);
  backWall.position.set(0, 2.25, -8);
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.5, 16), wallMat);
  leftWall.position.set(-8, 2.25, 0);
  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.5, 16), wallMat);
  rightWall.position.set(8, 2.25, 0);
  const frontWall = new THREE.Mesh(new THREE.BoxGeometry(16, 4.5, 0.4), wallMat);
  frontWall.position.set(0, 2.25, 8);
  room.add(backWall, leftWall, rightWall, frontWall);

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 16),
    new THREE.MeshStandardMaterial({ color: 0xfafaf9, roughness: 0.9 }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 4.5;
  room.add(ceiling);

  const roomLight = new THREE.PointLight(0xfff1d6, 2.2, 22, 1.2);
  roomLight.position.set(0, 3.8, 0);
  room.add(roomLight);

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.55 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.3, metalness: 0.8 });

  if (portal.type === 'cafeteria') {
    const counter = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 6.4, 6, 10), woodMat);
    counter.rotation.z = Math.PI / 2;
    counter.scale.set(1, 1, 1.08);
    counter.position.set(0, 0.55, -4.5);
    const counterTop = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, 6.6, 6, 10), new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.25 }));
    counterTop.rotation.z = Math.PI / 2;
    counterTop.scale.set(0.18, 1, 1.12);
    counterTop.position.set(0, 1.1, -4.5);
    room.add(counter, counterTop);

    const cushionMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.72 });
    for (let i = -2; i <= 2; i++) {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.22, 0.65, 10), metalMat);
      stem.position.set(i * 1.3, 0.32, -3.1);
      const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.1, 12), cushionMat);
      cushion.position.set(i * 1.3, 0.7, -3.1);
      room.add(stem, cushion);
    }
    const signTex = createSignCanvasTexture('BAR EL CASTIZO · TAPAS', '#29170b', '#fbbf24');
    const menuBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(5, 1.4),
      new THREE.MeshStandardMaterial({ map: signTex }),
    );
    menuBoard.position.set(0, 2.8, -7.75);
    room.add(menuBoard);
  } else if (portal.type === 'tienda_ropa') {
    const counter = new THREE.Mesh(new THREE.CapsuleGeometry(0.52, 3.6, 6, 10), woodMat);
    counter.rotation.z = Math.PI / 2;
    counter.position.set(0, 0.5, -5.2);
    room.add(counter);

    const rackColors = [0xb91c1c, 0x1d4ed8, 0x3f6212, 0x1f2937];
    for (let i = 0; i < 4; i++) {
      const rx = -4.5 + i * 3;
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.7, 8), metalMat);
      bar.rotation.z = Math.PI / 2;
      bar.position.set(rx, 1.55, -1.5);
      for (const sx of [-0.8, 0.8]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.55, 8), metalMat);
        leg.position.set(rx + sx, 0.78, -1.5);
        room.add(leg);
      }
      const shirtMat = new THREE.MeshStandardMaterial({ color: rackColors[i], roughness: 0.72 });
      for (let g = -2; g <= 2; g++) {
        const garment = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.62, 4, 8), shirtMat);
        garment.scale.set(0.42, 1, 1.5);
        garment.position.set(rx + g * 0.28, 1.1, -1.5);
        room.add(garment);
      }
      room.add(bar);
    }
  } else if (portal.type === 'taller') {
    const bench = new THREE.Mesh(new THREE.CapsuleGeometry(0.52, 5.2, 6, 10), metalMat);
    bench.rotation.z = Math.PI / 2;
    bench.position.set(0, 0.5, -6);
    room.add(bench);
    const liftMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.45 });
    for (const sx of [-2.6, 2.6]) {
      const liftPost = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 3.2, 12), liftMat);
      liftPost.position.set(sx, 1.6, -1.2);
      const liftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 1.2, 4, 8), liftMat);
      liftArm.rotation.z = Math.PI / 2;
      liftArm.position.set(sx * 0.65, 0.6, -1.2);
      room.add(liftPost, liftArm);
    }
  } else if (portal.type === 'piso_franco') {
    const bed = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.95, 1.2, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.8 }),
    );
    bed.rotation.x = Math.PI / 2;
    bed.scale.set(1.15, 1, 0.45);
    bed.position.set(-4.8, 0.36, -5);
    const pillow = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.24, 0.9, 6, 8),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 }),
    );
    pillow.rotation.z = Math.PI / 2;
    pillow.scale.set(1, 1, 0.55);
    pillow.position.set(-4.8, 0.68, -6.1);

    const sofaMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.75 });
    const sofa = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 2.4, 6, 10), sofaMat);
    sofa.rotation.z = Math.PI / 2;
    sofa.position.set(3.2, 0.42, -4.5);
    const sofaBack = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 2.5, 6, 10), sofaMat);
    sofaBack.rotation.z = Math.PI / 2;
    sofaBack.position.set(3.2, 0.76, -4.95);

    const wardrobe = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 2.4, 16), woodMat);
    wardrobe.scale.set(1, 1, 0.6);
    wardrobe.position.set(5.5, 1.2, 1);
    room.add(bed, pillow, sofa, sofaBack, wardrobe);
  }

  const exitMat = new THREE.Mesh(
    new THREE.RingGeometry(0.7, 1.1, 20),
    new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide, transparent: true, opacity: 0.65 }),
  );
  exitMat.rotation.x = -Math.PI / 2;
  exitMat.position.set(0, 0.02, 6.2);
  room.add(exitMat);

  return room;
}

export function createTrafficLight(axis: 'ns' | 'ew'): TrafficLightRig {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.4, metalness: 0.72 });

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.12, 4.5, 10), metalMat);
  post.position.y = 2.25;
  const housing = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.82, 6, 12), metalMat);
  housing.scale.set(1, 1, 0.82);
  housing.position.set(0, 4.4, 0);

  const redMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, emissive: 0xef4444, emissiveIntensity: 0.2 });
  const amberMat = new THREE.MeshStandardMaterial({ color: 0x78350f, emissive: 0xf59e0b, emissiveIntensity: 0.2 });
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x14532d, emissive: 0x22c55e, emissiveIntensity: 0.2 });

  const lensGeo = new THREE.SphereGeometry(0.11, 10, 10);
  const hoodGeo = new THREE.CylinderGeometry(0.135, 0.135, 0.14, 10, 1, true, -Math.PI * 0.55, Math.PI * 1.1);
  hoodGeo.rotateX(Math.PI / 2);

  for (const [ly, mat] of [
    [4.78, redMat],
    [4.4, amberMat],
    [4.02, greenMat],
  ] as [number, THREE.MeshStandardMaterial][]) {
    const lens = new THREE.Mesh(lensGeo, mat);
    lens.position.set(0, ly, 0.15);
    const hood = new THREE.Mesh(hoodGeo, metalMat);
    hood.material.side = THREE.DoubleSide;
    hood.position.set(0, ly + 0.02, 0.2);
    group.add(lens, hood);
  }

  group.add(post, housing);
  if (axis === 'ew') group.rotation.y = Math.PI / 2;

  return { group, redMat, amberMat, greenMat, axis };
}

export function createTerraceProp(umbrellaColor: number): THREE.Group {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.4, metalness: 0.65 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.65 });
  const clothMat = new THREE.MeshStandardMaterial({ color: umbrellaColor, roughness: 0.8 });

  const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.56, 0.06, 16), woodMat);
  tableTop.position.y = 0.76;
  const tableBaseProfile = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.28, 0),
    new THREE.Vector2(0.08, 0.14),
    new THREE.Vector2(0.045, 0.74),
  ];
  const tableLeg = new THREE.Mesh(new THREE.LatheGeometry(tableBaseProfile, 12), metalMat);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 8), metalMat);
  pole.position.y = 1.4;
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.28, 0.5, 10), clothMat);
  canopy.position.y = 2.42;
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), woodMat);
  finial.position.y = 2.68;

  // Curved bistro chairs with circular seats and curved backrests
  for (const sx of [-0.78, 0.78]) {
    const chair = new THREE.Group();
    chair.position.set(sx, 0, 0);
    if (sx > 0) chair.rotation.y = Math.PI;

    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.2, 0.05, 12), woodMat);
    seat.position.y = 0.44;
    const backArcGeo = new THREE.TorusGeometry(0.17, 0.024, 6, 12, Math.PI);
    backArcGeo.rotateX(Math.PI / 2);
    backArcGeo.rotateY(-Math.PI / 2);
    const backArc = new THREE.Mesh(backArcGeo, metalMat);
    backArc.position.set(0, 0.78, 0);
    chair.add(seat, backArc);

    for (const [lx, lz] of [
      [-0.14, -0.14],
      [-0.14, 0.14],
      [0.14, -0.14],
      [0.14, 0.14],
    ] as [number, number][]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.015, 0.44, 6), metalMat);
      leg.position.set(lx, 0.22, lz);
      chair.add(leg);
    }
    for (const lz of [-0.15, 0.15]) {
      const upright = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.36, 6), metalMat);
      upright.position.set(-0.17, 0.62, lz);
      chair.add(upright);
    }
    group.add(chair);
  }
  group.add(tableTop, tableLeg, pole, canopy, finial);
  return group;
}

export function createObservatoryDish(): THREE.Group {
  const group = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.45, metalness: 0.65 });
  const baseProfile = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(2.1, 0),
    new THREE.Vector2(1.5, 2.0),
    new THREE.Vector2(1.3, 4.0),
    new THREE.Vector2(0.01, 4.1),
  ];
  const base = new THREE.Mesh(new THREE.LatheGeometry(baseProfile, 14), steelMat);
  const dishProfile = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(1.4, 0.28),
    new THREE.Vector2(2.6, 0.88),
    new THREE.Vector2(3.3, 1.52),
  ];
  const dish = new THREE.Mesh(
    new THREE.LatheGeometry(dishProfile, 20),
    new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.35, metalness: 0.5, side: THREE.DoubleSide }),
  );
  dish.position.set(0, 4.7, 0.4);
  dish.rotation.x = Math.PI * 0.35;
  const receiver = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.08, 1.6, 8), steelMat);
  receiver.position.set(0, 5.5, 1.3);
  receiver.rotation.x = Math.PI * 0.35;
  group.add(base, dish, receiver);
  return group;
}

export function createSevillaPlazaLandmark(): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xebd7b8, roughness: 0.78 });
  const tileMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45 });
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    roughness: 0.16,
    metalness: 0.25,
    transparent: true,
    opacity: 0.85,
  });

  const basin = new THREE.Mesh(new THREE.RingGeometry(9, 15, 24, 1, 0, Math.PI), waterMat);
  basin.rotation.x = -Math.PI / 2;
  basin.rotation.z = Math.PI;
  basin.position.y = 0.08;
  group.add(basin);

  // Curved arched ornamental tiled bridge
  const archShape = new THREE.Shape();
  archShape.moveTo(-3.6, 0.15);
  archShape.quadraticCurveTo(0, 1.35, 3.6, 0.15);
  archShape.lineTo(3.6, 0.55);
  archShape.quadraticCurveTo(0, 1.75, -3.6, 0.55);
  archShape.closePath();
  const bridge = new THREE.Mesh(buildSideExtruded(archShape, 4.2, 0.08, 0.04, 14), stoneMat);
  bridge.position.set(0, 0, -12);
  group.add(bridge);

  for (const sx of [-1.95, 1.95]) {
    for (let p = -3; p <= 3; p++) {
      const bz = -12 + p * 1.05;
      const archLift = Math.max(0, 1 - (p * p) / 11) * 0.82;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.78, 8), tileMat);
      post.position.set(sx, 0.78 + archLift, bz);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), tileMat);
      finial.position.set(sx, 1.24 + archLift, bz);
      group.add(post, finial);
    }
  }

  // Turned central fountain spire
  const fBase = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.2, 0.45, 16), stoneMat);
  fBase.position.set(0, 0.22, -2);
  const spireProfile = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.9, 0),
    new THREE.Vector2(0.42, 0.9),
    new THREE.Vector2(1.15, 1.2),
    new THREE.Vector2(0.32, 1.55),
    new THREE.Vector2(0.55, 2.3),
    new THREE.Vector2(0.01, 2.85),
  ];
  const fSpire = new THREE.Mesh(new THREE.LatheGeometry(spireProfile, 16), stoneMat);
  fSpire.position.set(0, 0.35, -2);
  group.add(fBase, fSpire);

  return group;
}

export function createValenciaArtsLandmark(): THREE.Group {
  const group = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.1 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.45 });

  const sphere = new THREE.Mesh(new THREE.SphereGeometry(4.4, 18, 12), glassMat);
  sphere.position.set(0, 1.4, 0);
  const shell = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.65, 10, 24, Math.PI), whiteMat);
  shell.position.set(0, 0.5, 0);
  const shell2 = shell.clone();
  shell2.rotation.y = Math.PI * 0.35;
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 6.8, 0.35, 24), whiteMat);
  plinth.position.set(0, 0.18, 0);
  group.add(sphere, shell, shell2, plinth);

  return group;
}

export function createHarborSailboat(sailColor: number): THREE.Group {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45 });
  const mastMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.3, metalness: 0.7 });
  const sailMat = new THREE.MeshStandardMaterial({ color: sailColor, roughness: 0.65, side: THREE.DoubleSide });

  const plan = new THREE.Shape();
  plan.moveTo(0, -2.8);
  plan.quadraticCurveTo(1.15, -1.2, 1.05, 2.2);
  plan.lineTo(-1.05, 2.2);
  plan.quadraticCurveTo(-1.15, -1.2, 0, -2.8);
  plan.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(plan, {
    depth: 0.46,
    bevelEnabled: true,
    bevelThickness: 0.25,
    bevelSize: 0.22,
    bevelSegments: 2,
    curveSegments: 10,
  });
  hullGeo.rotateX(-Math.PI / 2);
  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.position.y = 0.12;

  const cabin = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 1.3, 6, 10), trimMat);
  cabin.rotation.x = Math.PI / 2;
  cabin.scale.set(1.2, 1, 0.55);
  cabin.position.set(0, 0.72, -0.35);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 5.2, 8), mastMat);
  mast.position.set(0, 3.1, 0.2);

  const sailShape = new THREE.Shape();
  sailShape.moveTo(0, 0);
  sailShape.lineTo(0, 4.4);
  sailShape.quadraticCurveTo(-0.9, 2.2, -2.1, 0.15);
  sailShape.closePath();
  const sailGeo = new THREE.ShapeGeometry(sailShape, 8);
  sailGeo.rotateY(-Math.PI / 2);
  const sail = new THREE.Mesh(sailGeo, sailMat);
  sail.position.set(0, 1.15, 0.15);

  group.add(hull, cabin, mast, sail);
  return group;
}

export function createMedallionCollectibleGeo(): THREE.BufferGeometry {
  const outer = new THREE.TorusGeometry(0.42, 0.085, 8, 18);
  const inner = new THREE.OctahedronGeometry(0.26, 0);
  inner.scale(0.85, 1.15, 0.55);
  return mergeNormalized([outer, inner]);
}
