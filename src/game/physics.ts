import { AABB2D, PlayerReputation, ShopItem } from '../types/game';
import { WORLD_HALF_EXTENT } from './worldData';

export interface CircleResolveResult {
  x: number;
  z: number;
  collided: boolean;
}

export interface VehicleOBB {
  id: string;
  x: number;
  z: number;
  heading: number;
  length: number;
  width: number;
  speed?: number;
}

export interface VehicleCollisionResult {
  x: number;
  z: number;
  collided: boolean;
  hitVehicleId: string | null;
  hitSpeedAbs: number;
}

/**
 * Resolves a 2D circle (player or vehicle proxy radius) against static building AABBs
 * and world perimeter bounds so entities slide smoothly along walls and never clip inside.
 */
export function resolveCircleVsAABBs(
  x: number,
  z: number,
  radius: number,
  aabbs: readonly AABB2D[],
  worldLimit = WORLD_HALF_EXTENT - 4,
): CircleResolveResult {
  let rx = x;
  let rz = z;
  let collided = false;

  const maxCoord = worldLimit - radius;
  if (rx < -maxCoord) {
    rx = -maxCoord;
    collided = true;
  } else if (rx > maxCoord) {
    rx = maxCoord;
    collided = true;
  }
  if (rz < -maxCoord) {
    rz = -maxCoord;
    collided = true;
  } else if (rz > maxCoord) {
    rz = maxCoord;
    collided = true;
  }

  for (let i = 0; i < aabbs.length; i++) {
    const b = aabbs[i];
    const closestX = Math.max(b.minX, Math.min(rx, b.maxX));
    const closestZ = Math.max(b.minZ, Math.min(rz, b.maxZ));

    const dx = rx - closestX;
    const dz = rz - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      collided = true;
      if (distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        const overlap = radius - dist;
        rx += (dx / dist) * overlap;
        rz += (dz / dist) * overlap;
      } else {
        const penLeft = Math.abs(rx - b.minX);
        const penRight = Math.abs(b.maxX - rx);
        const penTop = Math.abs(rz - b.minZ);
        const penBottom = Math.abs(b.maxZ - rz);
        const minPen = Math.min(penLeft, penRight, penTop, penBottom);
        if (minPen === penLeft) rx = b.minX - radius;
        else if (minPen === penRight) rx = b.maxX + radius;
        else if (minPen === penTop) rz = b.minZ - radius;
        else rz = b.maxZ + radius;
      }
    }
  }

  return { x: rx, z: rz, collided };
}

/**
 * Resolves a 2D circle (pedestrian, NPC, or player on foot) against oriented vehicle boxes
 * so people NEVER walk or phase through parked or moving vehicles.
 */
export function resolveCircleVsVehicles(
  x: number,
  z: number,
  radius: number,
  vehicles: readonly VehicleOBB[],
  ignoreVehicleId?: string,
): VehicleCollisionResult {
  let rx = x;
  let rz = z;
  let collided = false;
  let hitVehicleId: string | null = null;
  let hitSpeedAbs = 0;

  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    if (ignoreVehicleId && v.id === ignoreVehicleId) continue;

    const hl = v.length * 0.5;
    const hw = v.width * 0.5;
    const dx = rx - v.x;
    const dz = rz - v.z;

    const maxR = Math.hypot(hl, hw) + radius + 0.05;
    if (dx * dx + dz * dz > maxR * maxR) continue;

    const fx = Math.sin(v.heading);
    const fz = Math.cos(v.heading);
    const ux = Math.cos(v.heading);
    const uz = -Math.sin(v.heading);

    const localX = dx * ux + dz * uz;
    const localZ = dx * fx + dz * fz;

    const clampedX = Math.max(-hw, Math.min(localX, hw));
    const clampedZ = Math.max(-hl, Math.min(localZ, hl));

    const ox = localX - clampedX;
    const oz = localZ - clampedZ;
    const distSq = ox * ox + oz * oz;

    if (distSq < radius * radius) {
      collided = true;
      hitVehicleId = v.id;
      hitSpeedAbs = Math.max(hitSpeedAbs, Math.abs(v.speed ?? 0));

      let pushLocalX = 0;
      let pushLocalZ = 0;

      if (distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        const overlap = radius - dist;
        pushLocalX = (ox / dist) * overlap;
        pushLocalZ = (oz / dist) * overlap;
      } else {
        const penX = hw - Math.abs(localX);
        const penZ = hl - Math.abs(localZ);
        if (penX < penZ) {
          pushLocalX = (localX >= 0 ? 1 : -1) * (penX + radius);
        } else {
          pushLocalZ = (localZ >= 0 ? 1 : -1) * (penZ + radius);
        }
      }

      rx += pushLocalX * ux + pushLocalZ * fx;
      rz += pushLocalX * uz + pushLocalZ * fz;
    }
  }

  return { x: rx, z: rz, collided, hitVehicleId, hitSpeedAbs };
}

export type ReputationEvent =
  | { type: 'bank_heist_clean' }
  | { type: 'bank_heist_spotted' }
  | { type: 'kill_citizen'; witnessed: boolean }
  | { type: 'kill_famous'; name: string; caughtOrWitnessed: boolean }
  | { type: 'good_deed'; label?: string }
  | { type: 'arrested' }
  | { type: 'disguise_outfit' };

/**
 * Updates Mateo's persistent public reputation, honor, notoriety, and city memory
 * based on player choices and whether witnesses/police identified him.
 */
export function applyReputationEvent(
  rep: PlayerReputation,
  event: ReputationEvent,
): PlayerReputation {
  const next: PlayerReputation = {
    ...rep,
    killedFamousPeople: [...rep.killedFamousPeople],
    newsHeadlines: [...rep.newsHeadlines],
  };
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

  switch (event.type) {
    case 'bank_heist_clean': {
      next.bankHeistOutcome = 'limpio';
      next.notoriety = clamp(next.notoriety + 22, 0, 100);
      next.honor = clamp(next.honor - 10, -100, 100);
      next.crimesCommitted += 1;
      next.newsHeadlines.unshift('ASALTO LIMPIO AL BANCO CENTRAL: Sin pistas firmes sobre el autor.');
      break;
    }
    case 'bank_heist_spotted': {
      next.bankHeistOutcome = 'buscado';
      next.notoriety = clamp(next.notoriety + 45, 0, 100);
      next.honor = clamp(next.honor - 25, -100, 100);
      next.recognisedByPublic = true;
      next.crimesCommitted += 1;
      next.newsHeadlines.unshift('ROBO EN SOL: Las cámaras graban a Mateo Reyes huyendo del Banco.');
      break;
    }
    case 'kill_citizen': {
      next.crimesCommitted += 1;
      next.honor = clamp(next.honor - 18, -100, 100);
      if (event.witnessed) {
        next.notoriety = clamp(next.notoriety + 18, 0, 100);
        next.recognisedByPublic = true;
        next.newsHeadlines.unshift('ALERTA VECINAL: Testigos denuncian agresión grave en vía pública.');
      }
      break;
    }
    case 'kill_famous': {
      next.crimesCommitted += 1;
      next.honor = clamp(next.honor - 45, -100, 100);
      if (event.caughtOrWitnessed) {
        if (!next.killedFamousPeople.includes(event.name)) {
          next.killedFamousPeople.push(event.name);
        }
        next.notoriety = clamp(next.notoriety + 55, 0, 100);
        next.recognisedByPublic = true;
        next.newsHeadlines.unshift(
          `ÚLTIMA HORA: Toda España busca a Mateo Reyes por el ataque a ${event.name}.`,
        );
      } else {
        next.notoriety = clamp(next.notoriety + 12, 0, 100);
      }
      break;
    }
    case 'good_deed': {
      next.goodDeeds += 1;
      next.honor = clamp(next.honor + 12, -100, 100);
      next.notoriety = clamp(next.notoriety - 6, 0, 100);
      if (event.label) {
        next.newsHeadlines.unshift(event.label);
      }
      break;
    }
    case 'arrested': {
      if (next.bankHeistOutcome === 'pendiente') {
        next.bankHeistOutcome = 'capturado';
      }
      next.notoriety = clamp(next.notoriety + 10, 0, 100);
      next.recognisedByPublic = true;
      break;
    }
    case 'disguise_outfit': {
      next.recognisedByPublic = false;
      next.notoriety = clamp(next.notoriety - 18, 0, 100);
      break;
    }
  }

  next.newsHeadlines = next.newsHeadlines.slice(0, 8);
  return next;
}

/**
 * Ray-vs-AABB distance check in 2D/3D horizontal plane for third-person camera wall pull-in.
 */
export function computeCameraPullIn(
  ox: number,
  oy: number,
  oz: number,
  cx: number,
  cy: number,
  cz: number,
  aabbs: readonly AABB2D[],
  margin = 0.6,
): number {
  let minT = 1;
  const dx = cx - ox;
  const dy = cy - oy;
  const dz = cz - oz;

  for (let i = 0; i < aabbs.length; i++) {
    const b = aabbs[i];
    const bMinX = b.minX - margin;
    const bMaxX = b.maxX + margin;
    const bMinZ = b.minZ - margin;
    const bMaxZ = b.maxZ + margin;

    let tmin = 0;
    let tmax = 1;

    if (Math.abs(dx) < 1e-6) {
      if (ox < bMinX || ox > bMaxX) continue;
    } else {
      const inv = 1 / dx;
      let t1 = (bMinX - ox) * inv;
      let t2 = (bMaxX - ox) * inv;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }

    if (Math.abs(dy) < 1e-6) {
      if (oy < 0 || oy > b.height) continue;
    } else {
      const inv = 1 / dy;
      let t1 = (0 - oy) * inv;
      let t2 = (b.height - oy) * inv;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }

    if (Math.abs(dz) < 1e-6) {
      if (oz < bMinZ || oz > bMaxZ) continue;
    } else {
      const inv = 1 / dz;
      let t1 = (bMinZ - oz) * inv;
      let t2 = (bMaxZ - oz) * inv;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }

    if (tmin > 0 && tmin < minT) {
      minT = tmin;
    }
  }

  return Math.max(0.22, minT);
}

export interface PurchaseResult {
  ok: boolean;
  newMoney: number;
  reason?: string;
}

export function validateAndApplyPurchase(currentMoney: number, item: ShopItem): PurchaseResult {
  if (item.price < 0 || !Number.isFinite(item.price)) {
    return { ok: false, newMoney: currentMoney, reason: 'Artículo no válido' };
  }
  if (currentMoney < item.price) {
    return { ok: false, newMoney: currentMoney, reason: 'Saldo insuficiente' };
  }
  return {
    ok: true,
    newMoney: Math.round(currentMoney - item.price),
  };
}

export function updateWantedTimer(
  wantedLevel: number,
  cooldown: number,
  playerSeenByPolice: boolean,
  dt: number,
): { wantedLevel: number; cooldown: number } {
  if (wantedLevel <= 0) {
    return { wantedLevel: 0, cooldown: 0 };
  }
  if (playerSeenByPolice) {
    return { wantedLevel, cooldown: 14 + wantedLevel * 3 };
  }
  const nextCooldown = cooldown - dt;
  if (nextCooldown <= 0) {
    return { wantedLevel: 0, cooldown: 0 };
  }
  return { wantedLevel, cooldown: nextCooldown };
}

export function formatTimeOfDay(hourFloat: number): string {
  const normalized = ((hourFloat % 24) + 24) % 24;
  const hh = Math.floor(normalized);
  const mm = Math.floor((normalized - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function getDayPhaseLabel(hourFloat: number): string {
  const h = ((hourFloat % 24) + 24) % 24;
  if (h >= 6 && h < 9) return 'Amanecer';
  if (h >= 9 && h < 18) return 'Día';
  if (h >= 18 && h < 21) return 'Atardecer';
  return 'Noche';
}

export type TrafficLightPhase = 'verde' | 'ambar' | 'rojo';

export function getTrafficLightPhase(elapsedSec: number, axis: 'ns' | 'ew'): TrafficLightPhase {
  const cycle = 14;
  const t = ((elapsedSec % cycle) + cycle) % cycle;
  const half = cycle / 2;

  if (axis === 'ns') {
    if (t < 5.2) return 'verde';
    if (t < 6.8) return 'ambar';
    return 'rojo';
  }
  if (t >= half && t < half + 5.2) return 'verde';
  if (t >= half + 5.2 && t < half + 6.8) return 'ambar';
  return 'rojo';
}

export function calculateRaceOutcome(
  elapsedSec: number,
  targetTimeSec: number,
  baseReward: number,
  previousBest?: number,
): { won: boolean; payout: number; isNewRecord: boolean } {
  const won = elapsedSec <= targetTimeSec;
  const payout = won ? baseReward : Math.round(baseReward * 0.25);
  const isNewRecord = previousBest === undefined || elapsedSec < previousBest;
  return { won, payout, isNewRecord };
}

/**
 * Determines whether the current client is a mobile phone / touch handheld.
 */
export function detectMobilePhoneClient(
  width: number,
  height: number,
  hasTouch: boolean,
  userAgent = '',
  isCoarsePointer = false,
): boolean {
  const mobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(userAgent);
  const shortestSide = Math.min(width, height);
  return mobileUa || isCoarsePointer || (hasTouch && shortestSide <= 1024) || shortestSide <= 600;
}

/**
 * Returns true when a phone/touch device is held in portrait (vertical) orientation
 * and must be rotated to horizontal (landscape) before gameplay is allowed.
 */
export function shouldRequireLandscape(
  width: number,
  height: number,
  isPhoneOrTouch: boolean,
): boolean {
  if (!isPhoneOrTouch) return false;
  return height > width;
}
