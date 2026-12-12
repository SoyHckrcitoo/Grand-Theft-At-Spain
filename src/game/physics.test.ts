import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveCircleVsAABBs,
  resolveCircleVsVehicles,
  applyReputationEvent,
  computeCameraPullIn,
  validateAndApplyPurchase,
  updateWantedTimer,
  formatTimeOfDay,
  getDayPhaseLabel,
  getTrafficLightPhase,
  calculateRaceOutcome,
  detectMobilePhoneClient,
  shouldRequireLandscape,
} from './physics';
import { createDefaultReputation } from './save';
import {
  BUILDING_COLLIDERS,
  getCollidersForRegion,
  getDistrictAt,
  isOnRoad,
  SHOP_CATALOG,
  SPAIN_REGIONS,
  STORY_MISSIONS,
  STREET_RACES,
} from './worldData';

test('resolveCircleVsAABBs pushes actor cleanly outside building and slides along wall', () => {
  const box = [{ id: 'test', minX: -5, maxX: 5, minZ: -5, maxZ: 5, height: 10 }];
  const res = resolveCircleVsAABBs(4.7, 0, 0.6, box);
  assert.equal(res.collided, true);
  assert.ok(res.x >= 5.59, `Expected x >= 5.6, got ${res.x}`);
  assert.equal(res.z, 0);
});

test('resolveCircleVsAABBs clamps player within Madrid world perimeter', () => {
  const res = resolveCircleVsAABBs(200, -200, 1, [], 120);
  assert.equal(res.collided, true);
  assert.equal(res.x, 119);
  assert.equal(res.z, -119);
});

test('resolveCircleVsVehicles keeps pedestrians and player from walking through rotated cars', () => {
  const cars = [{ id: 'car1', x: 0, z: 0, heading: Math.PI / 4, length: 4.2, width: 1.85, speed: 0 }];
  const inside = resolveCircleVsVehicles(0.1, 0.1, 0.48, cars);
  assert.equal(inside.collided, true);
  assert.equal(inside.hitVehicleId, 'car1');
  // Re-checking resolved point should be outside car OBB
  const after = resolveCircleVsVehicles(inside.x, inside.z, 0.45, cars);
  assert.equal(after.collided, false);
});

test('applyReputationEvent remembers killed famous people when caught or witnessed', () => {
  const base = createDefaultReputation();
  const afterKill = applyReputationEvent(base, {
    type: 'kill_famous',
    name: 'Alejandro Rey',
    caughtOrWitnessed: true,
  });
  assert.equal(afterKill.recognisedByPublic, true);
  assert.ok(afterKill.killedFamousPeople.includes('Alejandro Rey'));
  assert.ok(afterKill.notoriety >= 60);
  assert.ok(afterKill.newsHeadlines[0].includes('Alejandro Rey'));

  const disguised = applyReputationEvent(afterKill, { type: 'disguise_outfit' });
  assert.equal(disguised.recognisedByPublic, false);
});

test('computeCameraPullIn shortens camera distance when building blocks line of sight', () => {
  const box = [{ id: 'wall', minX: -4, maxX: 4, minZ: 2, maxZ: 6, height: 12 }];
  const t = computeCameraPullIn(0, 1.8, 0, 0, 3, 10, box, 0.5);
  assert.ok(t < 0.5, `Expected camera pull-in t < 0.5, got ${t}`);
  assert.ok(t >= 0.22);
});

test('validateAndApplyPurchase enforces balance before purchase', () => {
  const expensive = SHOP_CATALOG.tienda_ropa[3]; // 150 €
  const fail = validateAndApplyPurchase(80, expensive);
  assert.equal(fail.ok, false);
  assert.equal(fail.newMoney, 80);

  const ok = validateAndApplyPurchase(200, expensive);
  assert.equal(ok.ok, true);
  assert.equal(ok.newMoney, 50);
});

test('updateWantedTimer resets wanted level after escaping sight', () => {
  const seen = updateWantedTimer(2, 5, true, 1);
  assert.equal(seen.wantedLevel, 2);
  assert.ok(seen.cooldown >= 18);

  const escaped = updateWantedTimer(2, 0.5, false, 1);
  assert.equal(escaped.wantedLevel, 0);
  assert.equal(escaped.cooldown, 0);
});

test('worldData districts, roads, colliders and playable Spain regions are consistent', () => {
  assert.equal(getDistrictAt(0, 0, 'madrid'), 'puerta_del_sol');
  assert.equal(getDistrictAt(25, -45, 'madrid'), 'gran_via');
  assert.equal(getDistrictAt(70, 0, 'madrid'), 'retiro');
  assert.equal(getDistrictAt(0, 45, 'barcelona'), 'port_vell');
  assert.equal(getDistrictAt(55, -45, 'guadarrama'), 'observatorio');
  assert.equal(getDistrictAt(-60, 0, 'sevilla'), 'triana');
  assert.equal(getDistrictAt(24, 28, 'sevilla'), 'plaza_espana_sevilla');
  assert.equal(getDistrictAt(35, 10, 'valencia'), 'ciudad_artes');
  assert.equal(getDistrictAt(0, 42, 'valencia'), 'malvarrosa');
  assert.equal(isOnRoad(0, -50), true);
  assert.equal(isOnRoad(25, 25), false);
  assert.ok(BUILDING_COLLIDERS.length >= 15);
  assert.ok(getCollidersForRegion('barcelona').length >= 6);
  assert.ok(getCollidersForRegion('guadarrama').length >= 4);
  assert.ok(getCollidersForRegion('sevilla').length >= 6);
  assert.ok(getCollidersForRegion('valencia').length >= 6);
  assert.equal(SPAIN_REGIONS.length, 8);
  assert.equal(SPAIN_REGIONS.filter((r) => r.status === 'jugable').length, 5);
  assert.ok(STORY_MISSIONS.length >= 9);
  assert.equal(STREET_RACES.length, 5);
});

test('time formatting and day phase labels', () => {
  assert.equal(formatTimeOfDay(14.5), '14:30');
  assert.equal(getDayPhaseLabel(7), 'Amanecer');
  assert.equal(getDayPhaseLabel(14), 'Día');
  assert.equal(getDayPhaseLabel(19.5), 'Atardecer');
  assert.equal(getDayPhaseLabel(23), 'Noche');
});

test('traffic lights alternate cleanly between NS and EW axes', () => {
  assert.equal(getTrafficLightPhase(2, 'ns'), 'verde');
  assert.equal(getTrafficLightPhase(2, 'ew'), 'rojo');
  assert.equal(getTrafficLightPhase(6, 'ns'), 'ambar');
  assert.equal(getTrafficLightPhase(9, 'ns'), 'rojo');
  assert.equal(getTrafficLightPhase(9, 'ew'), 'verde');
});

test('calculateRaceOutcome rewards victory and sets records', () => {
  const win = calculateRaceOutcome(35.2, 40, 300, 38.0);
  assert.equal(win.won, true);
  assert.equal(win.payout, 300);
  assert.equal(win.isNewRecord, true);

  const slow = calculateRaceOutcome(52.0, 40, 300, 35.2);
  assert.equal(slow.won, false);
  assert.equal(slow.payout, 75);
  assert.equal(slow.isNewRecord, false);
});

test('detectMobilePhoneClient and shouldRequireLandscape enforce horizontal play on phones', () => {
  assert.equal(detectMobilePhoneClient(1440, 900, false, 'Mozilla/5.0'), false);
  assert.equal(detectMobilePhoneClient(390, 844, true, 'Mozilla/5.0 iPhone'), true);
  assert.equal(detectMobilePhoneClient(390, 844, false, 'Mozilla/5.0'), true);
  assert.equal(detectMobilePhoneClient(800, 1280, false, 'Mozilla/5.0', true), true);
  assert.equal(shouldRequireLandscape(390, 844, true), true);
  assert.equal(shouldRequireLandscape(844, 390, true), false);
  assert.equal(shouldRequireLandscape(900, 1440, false), false);
});

