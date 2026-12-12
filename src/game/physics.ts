import { AABB2D, ShopItem } from '../types/game';
import { WORLD_HALF_EXTENT } from './worldData';

export interface CircleResolveResult {
  x: number;
  z: number;
  collided: boolean;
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

  // World perimeter clamp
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
        // Center is inside AABB: push out along shallowest axis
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
 * Ray-vs-AABB distance check in 2D/3D horizontal plane for third-person camera wall pull-in.
 * Returns normalized t in [0, 1] along segment from origin to desired camera position.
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

    // X slab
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

    // Y slab (0 to building height)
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

    // Z slab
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

/**
 * Deterministic 14-second traffic light cycle for intersections.
 * axis: 'ns' (North-South) or 'ew' (East-West) so opposing roads alternate cleanly.
 */
export function getTrafficLightPhase(elapsedSec: number, axis: 'ns' | 'ew'): TrafficLightPhase {
  const cycle = 14;
  const t = ((elapsedSec % cycle) + cycle) % cycle;
  const half = cycle / 2; // 7s per direction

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
): boolean {
  const mobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(userAgent);
  const shortestSide = Math.min(width, height);
  return mobileUa || (hasTouch && shortestSide <= 900) || shortestSide <= 560;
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
