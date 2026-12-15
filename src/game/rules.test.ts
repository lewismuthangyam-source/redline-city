import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLACKLIST,
  CARS,
  CHALLENGES,
  CIVILIAN_SPECS,
  COP_VARIANT_SPECS,
  DISTRICT_TRACKS,
  LANDMARKS,
  NAMED_ROUTES,
  SAFEHOUSE_TRACKS,
  SKYWAY_Y,
} from './constants';
import {
  boroughAt,
  clampToRoadWalls,
  copTarget,
  districtAt,
  groundHeight,
  isBridgeX,
  isUnderBridge,
} from './terrain';
import {
  applyPickedMarker,
  computeAutoTransmission,
  computeCarStats,
  computeDragAccelFactor,
  computeSpeedtrapPlace,
  createDefaultSave,
  evaluateGearShift,
  evaluateHeatEscalation,
  evaluateRivalGate,
  generateBlacklistMarkers,
  getCarClassTier,
  getCarUnlockText,
  getEffectiveUnlockedBoroughs,
  getRhinoTier,
  getUnlockedBoroughCount,
  isCarSelectable,
  isRivalChallengeReady,
  nextBlacklistChallenge,
  normalizeSaveState,
  reduceHeatOnVisualChange,
  resolveBustedOutcome,
} from './rules';
import {
  MUSIC_DUCK_GAIN,
  MUSIC_IDB_MAX_BYTES,
  advanceQueueNext,
  cleanTrackFromFileName,
  createMusicQueue,
  determineMusicStorageTier,
  evaluateDuckingTarget,
  parseAudioTagsFromSlices,
  peekNextTrackIndex,
  setQueueShuffle,
  stepDuckingState,
  stepQueuePrevious,
} from './myMusicLogic';

test('terrain river, bridges, and borough border gating behave accurately', () => {
  assert.equal(isBridgeX(0), true);
  assert.equal(isBridgeX(-700), true);
  assert.equal(isBridgeX(700), true);
  assert.equal(isBridgeX(350), false);
  assert.equal(isUnderBridge(0, 1190), true);
  assert.equal(isUnderBridge(350, 1190), false);
  assert.equal(isUnderBridge(0, 500), false);

  // River dips below 0 away from bridges, stays at 0 on bridge
  assert.ok(groundHeight(350, 1190) < -5);
  assert.equal(groundHeight(0, 1190), 0);

  // Clamping prevents driving into river off-bridge
  const pos = { x: 350, z: 1180 };
  const hit = clampToRoadWalls(pos);
  assert.equal(hit, 2);
  assert.equal(pos.z, 1134);

  // Locked Mid-Town border blocks x > 210 when unlockedBoroughs === 1
  const lockedPos = { x: 250, z: 0 };
  const lockedHit = clampToRoadWalls(lockedPos, 1);
  assert.equal(lockedHit, 3);
  assert.equal(lockedPos.x, 210);

  // District and Borough lookups
  assert.equal(districtAt(0, 0), 0); // Downtown
  assert.equal(districtAt(0, 8), 7); // Harbor Bridge
  assert.equal(districtAt(0, 10), 5); // Harbor
  assert.equal(boroughAt(0, 0), 0); // Rustwater Docks
  assert.equal(boroughAt(500, 0), 1); // Mid-Town Grid
  assert.equal(boroughAt(0, 1400), 2); // Glasswall Financial
  assert.equal(boroughAt(-700, -900), 3); // Crestline Summit
});

test('copTarget routes cops to nearest bridge across the river', () => {
  const [tx, tz] = copTarget(620, 1000, 620, 1350);
  assert.equal(tx, 700);
  assert.equal(tz, 1120);

  const [sameX, sameZ] = copTarget(100, 1300, 200, 1400);
  assert.equal(sameX, 200);
  assert.equal(sameZ, 1400);
});

test('Drag manual gearbox RPM and perfect shift window', () => {
  const low = computeDragAccelFactor(5, 1, 0);
  assert.equal(low.inRedline, false);

  // Gear 1 ceiling is 24 m/s -> 22 m/s is 0.916 ratio (perfect shift window)
  const mid = computeDragAccelFactor(22, 1, 0);
  assert.equal(mid.inPerfectWindow, true);
  assert.equal(mid.inRedline, false);

  const shiftUp = evaluateGearShift(22, 1, 1);
  assert.equal(shiftUp.nextGear, 2);
  assert.equal(shiftUp.perfectShift, true);

  const overRev = computeDragAccelFactor(28, 1, 0);
  assert.equal(overRev.inRedline, true);
  assert.ok(overRev.powerFactor < 0.2);

  const shiftDown = evaluateGearShift(22, 2, -1);
  assert.equal(shiftDown.nextGear, 1);
  assert.equal(shiftDown.perfectShift, false);
});

test('Heat escalation reaches Heat 6 after 180s and scales Rhinos', () => {
  assert.deepEqual(evaluateHeatEscalation(1, 60), { nextHeat: 2, leveledUp: true });
  assert.deepEqual(evaluateHeatEscalation(5, 120), { nextHeat: 5, leveledUp: false });
  assert.deepEqual(evaluateHeatEscalation(5, 180), { nextHeat: 6, leveledUp: true });

  assert.equal(getRhinoTier(3).tier, 1);
  assert.equal(getRhinoTier(5).tier, 2);
  assert.equal(getRhinoTier(6).tier, 3);
});

test('Busted markers, per-car strikes, impound, and visual heat reduction', () => {
  let save = createDefaultSave();
  save.cash = 10000;
  save.own[1] = 1; // owns a 2nd car
  save.sel = 1;
  save.hs[1] = 3;

  // Visual change lowers heat by 1 for $300
  const lowered = reduceHeatOnVisualChange(save);
  assert.equal(lowered.reduced, true);
  assert.equal(lowered.updatedSave.hs[1], 2);
  assert.equal(lowered.updatedSave.cash, 9700);
  save = lowered.updatedSave;

  // Strikes 1 and 2 consume Get Out of Jail Free markers
  const b1 = resolveBustedOutcome(save, 2000);
  assert.equal(b1.strikeCount, 1);
  assert.equal(b1.updatedSave.mk, 2);
  assert.equal(b1.updatedSave.timesBusted, 1);
  assert.equal(b1.impoundedCarIndex, null);

  const b2 = resolveBustedOutcome(b1.updatedSave, 2000);
  assert.equal(b2.strikeCount, 2);
  assert.equal(b2.updatedSave.mk, 1);

  // Strike 3 impounds car 1 and swaps player to car 0
  const b3 = resolveBustedOutcome(b2.updatedSave, 2000);
  assert.equal(b3.strikeCount, 3);
  assert.equal(b3.impoundedCarIndex, 1);
  assert.equal(b3.swappedToCarIndex, 0);
  assert.equal(b3.updatedSave.ip[1], 1);
  assert.equal(b3.updatedSave.sel, 0);
});

test('Save normalization, tuning tradeoffs, borough unlocks, and 15-rival gates', () => {
  const migrated = normalizeSaveState({
    cash: 5000,
    up: [2, 1, 0, 1],
    own: [1, 1],
    sel: 1,
    tuning: { rideHeight: -2, aero: 2, nitrousMix: 2 },
  });
  assert.equal(migrated.own.length, CARS.length);
  assert.equal(migrated.bl.length, BLACKLIST.length);
  assert.equal(migrated.challengesDone.length, CHALLENGES.length);
  assert.equal(migrated.mk, 3);

  const baseStats = computeCarStats({ ...migrated, tuning: { rideHeight: 0, aero: 0, nitrousMix: 0 } });
  const tunedStats = computeCarStats(migrated);
  assert.ok(tunedStats.hd > baseStats.hd);
  assert.ok(tunedStats.mv < baseStats.mv);
  assert.ok(tunedStats.nm > baseStats.nm);
  assert.ok(tunedStats.rideOffsetY < 0);

  // Rival #15 Latch (index 0) is ready immediately
  assert.equal(getUnlockedBoroughCount(migrated), 1);
  assert.equal(isRivalChallengeReady(migrated, 0), true);

  // Rival #14 Vex (index 1) requires previous rival beaten + milestone + bounty
  migrated.bl[0] = 3;
  assert.equal(evaluateRivalGate(migrated, 1).milestonesMet, false);
  assert.equal(isRivalChallengeReady(migrated, 1), false);
  migrated.ms = 1;
  migrated.bty = 6000;
  assert.equal(isRivalChallengeReady(migrated, 1), true);

  // Beating #12 Scrap (index 3) unlocks Borough 2 (Mid-Town Grid)
  migrated.bl[1] = 3;
  migrated.bl[2] = 3;
  migrated.bl[3] = 3;
  assert.equal(getUnlockedBoroughCount(migrated), 2);
  assert.equal(evaluateRivalGate(migrated, 4).boroughUnlocked, true);

  assert.equal(computeSpeedtrapPlace(220, [55, 58, 60]), 1);
  assert.equal(computeSpeedtrapPlace(200, [55, 58, 60]), 3);
  assert.equal(computeSpeedtrapPlace(195, [55, 58, 60]), 4);

  assert.deepEqual(nextBlacklistChallenge(createDefaultSave()), { rivalIndex: 0, eventIndex: 0 });
});

import { BRAND_LIST, resolveBrandId } from './brands';
import {
  evaluateDayNightState,
  formatClockHour,
  getMoonIllumination,
  normalizeClockHour,
} from './dayNight';
import {
  getTrafficSignalAt,
  isInsideLandmarkOpenPad,
  isInsideTunnel,
  isMajorSignalIntersection,
  nextRoadGraphTarget,
  resolveCarToCarCollision,
  resolveCircleBoxImpulse,
  stepVerticalSurface,
} from './roadGraph';

test('Fictional car brands, 0 real-brand leakage, 21 civilian specs, 7 cop variants, and 5-29 km named routes', () => {
  assert.equal(BRAND_LIST.length, 9);
  assert.equal(CARS.length, 38);
  assert.equal(CARS[0].manufacturer, 'Valken');
  assert.equal(CARS[0].id, 'valken-rs3');
  assert.equal(CARS[17].manufacturer, 'Valken');
  assert.equal(CARS[17].id, 'valken-gtr46');
  assert.equal(CARS[23].id, 'veloce-gt400');

  for (const car of CARS) {
    assert.equal(resolveBrandId(car.manufacturer), car.manufacturer.toLowerCase());
  }

  // Zero real car brand or licensed music strings across CARS, BLACKLIST, SAFEHOUSE_TRACKS, DISTRICT_TRACKS
  const forbidden = /\b(BMW|Porsche|Mercedes|Volkswagen|Ford|Mustang|Corvette|Lamborghini|McLaren|Audi|Subaru|Mitsubishi|Nissan|Toyota|Lexus|Lotus|Dodge|Pontiac|Run The Jewels|Static-X|Pendulum|Prodigy|Muse)\b/i;
  const corpus = [
    ...CARS.map((c) => `${c.manufacturer} ${c.name} ${c.id}`),
    ...BLACKLIST.map((b) => `${b.name} ${b.signatureCar} ${b.bio} ${b.quote}`),
    ...SAFEHOUSE_TRACKS.map((t) => `${t.artist} ${t.title}`),
    ...DISTRICT_TRACKS.flat().map((t) => `${t.artist} ${t.title}`),
  ];
  for (const line of corpus) {
    assert.equal(forbidden.test(line), false, `Forbidden real-brand/music token found in: ${line}`);
  }

  assert.equal(CIVILIAN_SPECS.length, 21);
  assert.equal(Object.keys(COP_VARIANT_SPECS).length, 7);
  assert.equal(SAFEHOUSE_TRACKS.length, 5);
  assert.equal(DISTRICT_TRACKS.length, 4);
  for (const bank of DISTRICT_TRACKS) assert.equal(bank.length, 5);

  assert.ok(NAMED_ROUTES.every((r) => r.lengthKm >= 5 && r.lengthKm <= 29));
  assert.ok(NAMED_ROUTES.some((r) => r.lengthKm >= 25));
  assert.ok(LANDMARKS.some((l) => l.kind === 'airport'));
  assert.ok(LANDMARKS.some((l) => l.kind === 'stadium'));
  assert.ok(LANDMARKS.some((l) => l.kind === 'college'));
});

test('Two-level Skyway elevation separation, ramp transitions, and tunnel checks', () => {
  // Level 1 entity driving along West Skyway (x=-700, z=1000) stays on upper deck
  const upper = stepVerticalSurface(-700, 1000, 0, 1, SKYWAY_Y, 0, 0, 40, 0.016);
  assert.equal(upper.level, 1);
  assert.ok(Math.abs(upper.y - SKYWAY_Y) < 0.5);

  // Level 1 guardrail keeps car inside ±10.5m of Skyway ribbon even off-grid
  const skyPos = { x: -735, z: 1000 };
  const skyHit = clampToRoadWalls(skyPos, 4, 1);
  assert.equal(skyHit, 1);
  assert.ok(Math.abs(skyPos.x - (-710.5)) < 0.1);

  // Harbor Tunnel exists only on Level 0
  assert.equal(isInsideTunnel(-1400, 1400, 0), true);
  assert.equal(isInsideTunnel(-1400, 1400, 1), false);

  // Open landmark pads allow wide free driving at Airport & Stadium
  assert.equal(isInsideLandmarkOpenPad(-1820, -420), true);
  assert.equal(clampToRoadWalls({ x: -1820, z: -420 }, 4, 0), 0);
});

test('Solid building/prop box collisions and car-to-car elastic impulse', () => {
  const pos = { x: 11.2, z: 0 };
  const vel = { vx: -30, vz: 0 };
  const imp = resolveCircleBoxImpulse(pos, vel, 1.8, { x: 0, z: 0, hx: 10, hz: 10 }, 0.4);
  assert.ok(imp > 25);
  assert.ok(pos.x >= 11.79); // pushed cleanly outside collider
  assert.ok(vel.vx > 0); // bounced back

  // Car-to-car collision separates overlapping vehicles & exchanges momentum
  const aPos = { x: 0, z: 0 };
  const aVel = { vx: 0, vz: 40 };
  const bPos = { x: 0, z: 2.0 };
  const bVel = { vx: 0, vz: 10 };
  const carImp = resolveCarToCarCollision(aPos, aVel, bPos, bVel, 3.4, 0.5);
  assert.ok(carImp > 20);
  assert.ok(bPos.z - aPos.z >= 3.39);
  assert.ok(bVel.vz > 10 && aVel.vz < 40);
});

test('Road graph navigation and traffic light cycle', () => {
  const [tx, tz] = nextRoadGraphTarget(0, 1000, 0, 100, 1400, 0);
  assert.equal(tx, 0);
  assert.equal(tz, 1120);

  const [rampX, rampZ] = nextRoadGraphTarget(-700, 1000, 1, 0, -200, 0);
  assert.ok(rampZ > 0 && Math.abs(rampX) >= 700);

  // Major intersections use 12s green / 3s yellow / 1.5s all-red clearance; minor junctions return 'none'
  assert.equal(isMajorSignalIntersection(0, 0), true);
  assert.equal(isMajorSignalIntersection(1, 1), false);
  assert.equal(getTrafficSignalAt(1, 1, 2, 0), 'none');

  const ns = getTrafficSignalAt(0, 0, 2, 0);
  const ew = getTrafficSignalAt(0, 0, 2, 1);
  assert.equal(ns, 'green');
  assert.equal(ew, 'red');
  // At t=13.0 NS is yellow, EW is red
  assert.equal(getTrafficSignalAt(0, 0, 13.0, 0), 'yellow');
  assert.equal(getTrafficSignalAt(0, 0, 13.0, 1), 'red');
  // At t=15.5 both axes are in the 1.5s all-red clearance phase
  assert.equal(getTrafficSignalAt(0, 0, 15.5, 0), 'red');
  assert.equal(getTrafficSignalAt(0, 0, 15.5, 1), 'red');
});

test('24-hour Day/Night evaluator computes sunset tint, moon phase illumination, and night lights', () => {
  assert.equal(normalizeClockHour(25.5), 1.5);
  assert.equal(formatClockHour(18.5), '6:30 PM');
  assert.ok(getMoonIllumination(4) > getMoonIllumination(0));

  const noon = evaluateDayNightState(12.5, 0.14, 4, 1.0);
  assert.equal(noon.nightFactor, 0);
  assert.equal(noon.vehicleLightsOn, false);
  assert.equal(noon.sunsetTintAlpha, 0);
  assert.equal(noon.isMoonActive, false);

  const sunset = evaluateDayNightState(18.25, 0.14, 4, 1.0);
  assert.ok(sunset.sunsetBell > 0.9);
  assert.ok(sunset.sunsetTintAlpha > 0.12);

  const midnight = evaluateDayNightState(0.0, 0.14, 4, 1.0);
  assert.equal(midnight.nightFactor, 1);
  assert.equal(midnight.vehicleLightsOn, true);
  assert.equal(midnight.isMoonActive, true);
  assert.ok(midnight.starAlpha > 0.8);
  assert.ok(midnight.windowGlow > 0.8);
  assert.ok(midnight.streetLampGlow > 0.8);
});

test('Automatic 6-speed transmission shifts through gears with realistic RPM and torque curves', () => {
  const mv = 80;
  const g1 = computeAutoTransmission(8, mv, true, false);
  const g2 = computeAutoTransmission(22, mv, true, false);
  const g4 = computeAutoTransmission(46, mv, true, false);
  const g6 = computeAutoTransmission(78, mv, true, true);
  assert.equal(g1.gear, 1);
  assert.equal(g2.gear, 2);
  assert.equal(g4.gear, 4);
  assert.equal(g6.gear, 6);
  assert.ok(g2.rpmRatio > 0.3 && g2.rpmRatio <= 1.04);
  assert.ok(g4.torqueMult > 1.0);
});

test('Blacklist 2-of-6 Marker Picker awards Pink Slip, Cash, Jail Markers, and respects 2-pick limit', () => {
  let save = createDefaultSave();
  const picker = generateBlacklistMarkers(0, save, false, () => 0.5);
  assert.equal(picker.cards.length, 6);
  assert.equal(picker.picksRemaining, 2);
  const pinkIdx = picker.cards.findIndex((c) => c.kind === 'pinkslip');
  const jailIdx = picker.cards.findIndex((c) => c.kind === 'jail');
  assert.ok(pinkIdx >= 0);
  assert.ok(jailIdx >= 0);

  const r1 = applyPickedMarker(picker, pinkIdx, save);
  assert.equal(r1.nextPicker.picksRemaining, 1);
  assert.equal(r1.updatedSave.own[BLACKLIST[0].carIndex], 1);

  const r2 = applyPickedMarker(r1.nextPicker, jailIdx, r1.updatedSave);
  assert.equal(r2.nextPicker.picksRemaining, 0);
  assert.equal(r2.updatedSave.mk, save.mk + 1);

  // 3rd pick is ignored
  const otherIdx = r2.nextPicker.cards.findIndex((c) => !c.revealed);
  const r3 = applyPickedMarker(r2.nextPicker, otherIdx, r2.updatedSave);
  assert.equal(r3.nextPicker.picksRemaining, 0);
  assert.equal(r3.message, '');
});

import {
  canTraverseGridEdge,
  computeIdmAcceleration,
  computeTurnIndicator,
  computeTurnIndicatorFromVectors,
  detectWrongWayOncoming,
  evaluateBezierTurnPoint,
  evaluateIntersectionStopGap,
  evaluateMobilLaneChange,
  evaluatePostOvertakeReturn,
  evaluateSirenYield,
  evaluateUTurnArcPoint,
  evaluateWrongWayReaction,
  getRightHandRoadCoord,
  getTimeTrafficMultiplier,
  isDrivableGridNode,
  pickRouteDestination,
  planIntersectionManeuver,
  shouldPreSignalForTurn,
  shouldStepTrafficAi,
  shouldTrafficUTurnForRoadblock,
} from './trafficAi';
import {
  HEAT_BASE_AGGRESSION,
  PursuitBeliefMap,
  ROADBLOCK_MIN_INTERVAL_SEC,
  canScheduleRoadblock,
  computeCopSightRange,
  computeCopTargetSpeed,
  getMaxTotalPoliceUnits,
  hasClearRoadblockSightline,
  planPredictiveRoadblock,
  rollUnitAggression,
  shouldReplanRoadblock,
} from './policeAi';
import {
  RACER_MAX_PACE_RATIO,
  RACER_MAX_ROUTE_M,
  RACER_MIN_PACE_RATIO,
  RACER_MIN_ROUTE_M,
  RACER_RUBBERBAND_CAP,
  RACER_SPEED_FLOOR_MS,
  acceptStreetRacerChallenge,
  buildStreetRacerRoute,
  computeRouteDistanceM,
  computeStreetRacerTargetSpeed,
  createStreetRacerState,
  evaluateStreetRacerDuelReward,
  evaluateStreetRacerLossPenalty,
  isRacerInPlayerSight,
  pickRivalCarIndexForPlayer,
  resolveLKeyAction,
  rollStreetRacerSpawn,
  shouldRollStreetRacerSpawn,
  stepStreetRacerState,
} from './racerAi';

test('Traffic AI IDM, MOBIL overtaking + lane return, right-hand lanes, Bezier/U-turn arcs, pre-turn signals, distance cadence, siren yield, and wrong-way swerve', () => {
  assert.ok(getTimeTrafficMultiplier(8.0) > getTimeTrafficMultiplier(3.0));
  // True 3D right-hand lanes: facing +Z -> right is -X; outer lane 1 is further from roadCenter than lane 0
  assert.ok(getRightHandRoadCoord(0, 0, 1, 1) < getRightHandRoadCoord(0, 0, 1, 0));
  assert.ok(Math.abs(getRightHandRoadCoord(0, 0, 1, 1)) > Math.abs(getRightHandRoadCoord(0, 0, 1, 0)));
  assert.ok(getRightHandRoadCoord(0, 1, 1, 1) > getRightHandRoadCoord(0, 1, 1, 0));

  const freeAcc = computeIdmAcceleration({ v: 10, v0: 22, gap: 120, deltaV: 0 });
  const brakeAcc = computeIdmAcceleration({ v: 22, v0: 22, gap: 4, deltaV: 15 });
  assert.ok(freeAcc > 0.5);
  assert.ok(brakeAcc < -3.0);

  const laneChange = evaluateMobilLaneChange({
    currentSpeed: 10,
    desiredSpeed: 22,
    leadGap: 18,
    leadSpeed: 9,
    adjFrontGap: 45,
    adjBackGap: 35,
    currentLane: 0,
  });
  assert.equal(laneChange.shouldChange, true);
  assert.equal(laneChange.targetLane, 1);

  const blockedAdj = evaluateMobilLaneChange({
    currentSpeed: 10,
    desiredSpeed: 22,
    leadGap: 18,
    leadSpeed: 9,
    adjFrontGap: 8,
    adjBackGap: 35,
    currentLane: 0,
  });
  assert.equal(blockedAdj.shouldChange, false);

  // Post-overtake lane return waits >= 2.8s & clear gap, signals back to original lane, and defers before turns
  const waitTooSoon = evaluatePostOvertakeReturn({
    currentLane: 1,
    preOvertakeLane: 0,
    postOvertakePending: true,
    overtakeElapsedSec: 1.5,
    adjFrontGap: 40,
    adjBackGap: 40,
    distToUpcoming: 90,
    plannedAction: 'straight',
  });
  assert.equal(waitTooSoon.shouldReturn, false);

  const returnNow = evaluatePostOvertakeReturn({
    currentLane: 1,
    preOvertakeLane: 0,
    postOvertakePending: true,
    overtakeElapsedSec: 3.1,
    adjFrontGap: 25,
    adjBackGap: 22,
    distToUpcoming: 90,
    plannedAction: 'straight',
  });
  assert.equal(returnNow.shouldReturn, true);
  assert.equal(returnNow.targetLane, 0);
  assert.equal(returnNow.turnInd, -1);

  // Route destination spans >=3 blocks onto drivable nodes
  const dest = pickRouteDestination(0, 0, 17);
  assert.equal(isDrivableGridNode(dest.goalGi, dest.goalGj), true);
  assert.ok(Math.abs(dest.goalGi) + Math.abs(dest.goalGj) >= 3);

  // Curved quadratic Bezier 90-deg intersection arc (0,-13) -> corner (0,0) -> (13,0)
  const midTurn = evaluateBezierTurnPoint(0, -13, 0, 0, 13, 0, 0.5, 0);
  assert.ok(Math.abs(midTurn.x - 3.25) < 0.01 && Math.abs(midTurn.z - -3.25) < 0.01);
  assert.ok(Math.abs(midTurn.h - Math.PI / 4) < 0.05);

  // Smooth 180-deg U-turn arc preserves radius and reverses heading by PI
  const uStart = evaluateUTurnArcPoint(0, 0, 6, 0, 0);
  const uEnd = evaluateUTurnArcPoint(0, 0, 6, 0, 1);
  assert.ok(Math.abs(uStart.x - -6) < 0.01 && Math.abs(uEnd.x - 6) < 0.01);
  assert.ok(Math.abs(uEnd.h - Math.PI) < 0.01);

  // Distance-based AI rate scaling: full rate <= 80m, staggered 5-10 Hz across 6 frame buckets beyond 80m
  assert.equal(shouldStepTrafficAi(40 * 40, 2, 1, 0.016), true);
  let steppedFarCount = 0;
  for (let u = 0; u < 12; u++) {
    if (shouldStepTrafficAi(120 * 120, u, 3, 0.1)) steppedFarCount++;
  }
  assert.equal(steppedFarCount, 2, 'Exactly 1/6 of far civilians step on a given frame at ~10 Hz');

  // Turn signal signs across all 4 headings via signed cross product: -1 left, +1 right, 0 straight, -1 U-turn
  assert.equal(computeTurnIndicator(0, 1, 1, 1), -1); // +Z -> +X is left
  assert.equal(computeTurnIndicator(0, 1, 1, -1), 1); // +Z -> -X is right
  assert.equal(computeTurnIndicator(0, -1, 1, 1), 1); // -Z -> +X is right
  assert.equal(computeTurnIndicator(0, -1, 1, -1), -1); // -Z -> -X is left
  assert.equal(computeTurnIndicator(1, 1, 0, 1), 1); // +X -> +Z is right
  assert.equal(computeTurnIndicator(1, 1, 0, -1), -1); // +X -> -Z is left
  assert.equal(computeTurnIndicator(1, -1, 0, 1), -1); // -X -> +Z is left
  assert.equal(computeTurnIndicator(1, -1, 0, -1), 1); // -X -> -Z is right
  assert.equal(computeTurnIndicator(0, 1, 0, -1), -1); // U-turn signals left
  assert.equal(computeTurnIndicatorFromVectors(0, 1, 1, 0), -1);
  assert.equal(computeTurnIndicatorFromVectors(1, 0, 0, 1), 1);
  assert.equal(shouldPreSignalForTurn(30, 'left'), true);
  assert.equal(shouldPreSignalForTurn(30, 'straight'), false);
  assert.equal(shouldPreSignalForTurn(60, 'right'), false);

  // Route planning respects river bridges & avoids water/dead-end/roadblock with U-turn fallback
  assert.equal(canTraverseGridEdge(0, 8, 0, 1), true); // center bridge crosses river
  assert.equal(canTraverseGridEdge(2, 8, 0, 1), false); // off-bridge river crossing blocked
  assert.equal(canTraverseGridEdge(11, -3, 0, 1), false); // Stadium inner bowl blocked
  const cornerTurn = planIntersectionManeuver(20, 20, 0, 1, 0, 0, 0.5, false);
  assert.equal(cornerTurn.action, 'right'); // +Z -> -X turns right back into city grid
  assert.equal(cornerTurn.turnInd, 1);
  const riverDeadEndUTurn = planIntersectionManeuver(2, 8, 0, 1, 2, 3, 0.5, false);
  assert.equal(riverDeadEndUTurn.action, 'uturn');
  assert.equal(riverDeadEndUTurn.turnInd, -1);
  assert.equal(shouldTrafficUTurnForRoadblock(40, 0), true);
  assert.equal(shouldTrafficUTurnForRoadblock(90, 0), false);

  const stopGap = evaluateIntersectionStopGap(-4, -28, 0, 1, 16);
  assert.ok(stopGap.stopGap < 36 || stopGap.signal === 'none');

  assert.equal(evaluateSirenYield(-4, 50, 0, 1, [{ x: -4, z: 10 }]), true);
  assert.equal(evaluateSirenYield(-4, 50, 0, 1, [{ x: -4, z: 250 }]), false);
  assert.equal(detectWrongWayOncoming(-4.1, 20, 0, 1, -4.5, 55, 0, -25, 16), true);
  assert.equal(detectWrongWayOncoming(-4.1, 20, 0, 1, -4.5, 55, 0, 25, 16), false);

  // TTC cutoff: at 85m ahead, slow closing speed (TTC > 2.6s) stays calm, fast oncoming speed (TTC < 2.5s) triggers evasion
  assert.equal(detectWrongWayOncoming(-4.1, 20, 0, 1, -4.1, 105, 0, -12, 16), false);
  assert.equal(detectWrongWayOncoming(-4.1, 20, 0, 1, -4.1, 105, 0, -55, 16), true);

  // Wrong-way directional swerve pushes away from player onto shoulder or inward lane (never crossing centerline <= 0 or leaving road > 10.6)
  const swerveRight = evaluateWrongWayReaction(-4.1, 20, 0, 1, 4.1, -3.5, 55, 0, -25, 16);
  assert.equal(swerveRight.triggered, true);
  assert.equal(swerveRight.swerveDir, 1);
  assert.equal(swerveRight.shouldHonk, true);
  assert.ok(swerveRight.swerveLateralOffset > 8.5 && swerveRight.swerveLateralOffset <= 10.5);

  const swerveLeft = evaluateWrongWayReaction(-7.9, 20, 0, 1, 7.9, -9.2, 55, 0, -25, 16);
  assert.equal(swerveLeft.triggered, true);
  assert.equal(swerveLeft.swerveDir, -1);
  assert.ok(swerveLeft.swerveLateralOffset >= 1.85 && swerveLeft.swerveLateralOffset < 4.0);

  // Panic scales up when closing faster / closer TTC
  const lowPanic = evaluateWrongWayReaction(-4.1, 20, 0, 1, 4.1, -4.1, 75, 0, -14, 16);
  const highPanic = evaluateWrongWayReaction(-4.1, 20, 0, 1, 4.1, -4.1, 42, 0, -58, 16);
  assert.ok(lowPanic.triggered && highPanic.triggered);
  assert.ok(highPanic.panic > lowPanic.panic);
});

test('V4a Police Scenarios: heat-scaled aggression (±15%), 105% speed cap, reachable-road belief map, branch diversity, search decay & expiry, and roadblock safety/replan/caps', () => {
  // 1. Aggression by heat (H1 ~0.2 -> H6 1.0) with ±15% variance
  for (let heat = 1; heat <= 6; heat++) {
    const base = HEAT_BASE_AGGRESSION[heat];
    const samples: number[] = [];
    for (let s = 1; s <= 12; s++) {
      const a = rollUnitAggression(s * 17.3, heat);
      assert.ok(a >= base * 0.85 - 1e-6 && a <= base * 1.15 + 1e-6, `H${heat} agg ${a} out of ±15%`);
      samples.push(a);
    }
    const minS = Math.min(...samples);
    const maxS = Math.max(...samples);
    assert.ok(maxS > minS, `H${heat} units must vary`);
  }
  assert.ok(rollUnitAggression(10, 6) > rollUnitAggression(10, 1) * 3);

  // 2. Cop top speed capped at ~105% of player's speed/top-speed
  const capped = computeCopTargetSpeed(92, 1.12, true, 74, 65);
  assert.ok(capped <= 74 * 1.05 + 1e-6, `Cop speed ${capped} exceeded 105% of 74`);
  const fastPlayerCap = computeCopTargetSpeed(98, 1.0, true, 80, 95);
  assert.ok(fastPlayerCap <= 95 * 1.05 + 1e-6);

  // 3. Sight range dark/night/headlight checks
  const daySight = computeCopSightRange(0, false);
  const darkNoLights = computeCopSightRange(1, false);
  const darkLights = computeCopSightRange(1, true);
  assert.ok(darkNoLights < daySight && darkLights > darkNoLights);

  // 4. Belief map spreads strictly along reachable roads (crosses bridge x=0, blocked by off-bridge river x=280)
  const bridgeMap = new PursuitBeliefMap();
  bridgeMap.recordSighting(0, 1120, 1.0); // gj=8, bridge at gi=0
  bridgeMap.stepDecay(0.5, 3, true);
  assert.ok(bridgeMap.sampleAt(0, 1260) > 0.1, 'Belief must cross Harbor River along bridge x=0');

  const riverMap = new PursuitBeliefMap();
  riverMap.recordSighting(280, 1120, 1.0); // gj=8, NO bridge at gi=1..3
  for (let t = 0; t < 2; t++) riverMap.stepDecay(0.5, 3, true);
  assert.ok(riverMap.sampleAt(420, 1120) > 0.1, 'Belief spreads laterally along dry south riverbank');
  assert.equal(riverMap.sampleAt(280, 1260), 0, 'Belief must NOT jump off-bridge water at x=280');
  assert.equal(riverMap.sampleAt(420, 1260), 0, 'Belief must NOT jump off-bridge water at x=420');

  // 5. Units get DIFFERENT high-probability branches after LOS loss & diffusion
  const branchMap = new PursuitBeliefMap();
  branchMap.recordSighting(0, 0, 1.0);
  for (let t = 0; t < 4; t++) branchMap.stepDecay(0.5, 4, true);
  const pickedTargets = new Set<string>();
  for (let u = 0; u < 4; u++) {
    const tgt = branchMap.pickSearchTarget(0, 0, u, 0, 0);
    pickedTargets.add(`${tgt.x},${tgt.z}`);
  }
  assert.ok(pickedTargets.size >= 3, `Expected distinct branch targets across 4 units, got ${pickedTargets.size}`);

  // 6. Cells decay where cops have searched
  const beforeLook = branchMap.sampleAt(140, 0);
  assert.ok(beforeLook > 0.1);
  branchMap.markSearched(140, 0, 95, 1.2);
  const afterLook = branchMap.sampleAt(140, 0);
  assert.ok(afterLook < beforeLook * 0.15, `Searched cell should decay strongly (${beforeLook} -> ${afterLook})`);

  // 7. Search ends after heat-based time (TUNING.searchSeconds[heat])
  const timerMap = new PursuitBeliefMap();
  timerMap.recordSighting(0, 0, 1.0);
  for (let sec = 0; sec < 11; sec++) timerMap.stepDecay(1.0, 1, true); // H1 searchSeconds = 12s
  assert.equal(timerMap.isSearchActive(), true, 'H1 search still active at 11s');
  timerMap.stepDecay(1.2, 1, true); // 12.2s >= 12s
  assert.equal(timerMap.isSearchActive(), false, 'H1 search ends at >= 12s');
  assert.equal(timerMap.getSummary().hotCells, 0);

  // 8. Roadblock planner: >= 120m ahead, >= 80m sightline, never on junction/ramp/tunnel/river/blind-crest
  const cleanPlan = planPredictiveRoadblock(0, 0, 0, 45, 0, 4, 4, () => 0);
  assert.ok(cleanPlan !== null);
  if (cleanPlan) {
    assert.ok(Math.hypot(cleanPlan.x, cleanPlan.z) >= 120, 'Roadblock must be >= 120m ahead');
    const dxJ = Math.abs(cleanPlan.x - Math.round(cleanPlan.x / 140) * 140);
    const dzJ = Math.abs(cleanPlan.z - Math.round(cleanPlan.z / 140) * 140);
    assert.ok(dxJ >= 24 || dzJ >= 24, `Roadblock (${cleanPlan.x},${cleanPlan.z}) must not sit on an intersection`);
    assert.equal(cleanPlan.includeSpikes, true);
    assert.equal(hasClearRoadblockSightline(cleanPlan.x, cleanPlan.z, cleanPlan.axis, 1, 80, () => 0), true);
  }

  // Blind crest injection rejects a crest-obstructed block (or shifts past it)
  assert.equal(
    hasClearRoadblockSightline(0, 238, 0, 1, 80, (_x, z) => (Math.abs(z - 198) < 25 ? 2.5 : 0)),
    false,
  );
  // Tunnel corridor roadblock inside Harbor tunnel (-1400, 1080..1720) must never place in tunnel
  const tunnelPlan = planPredictiveRoadblock(-1400, 1180, 0, 40, 0, 3, 4, () => 0);
  assert.ok(tunnelPlan === null || tunnelPlan.z > 1765, 'Must never place roadblock inside tunnel');

  // 9. Re-plan trigger after > 45 deg player heading deviation
  if (cleanPlan) {
    assert.equal(shouldReplanRoadblock(cleanPlan, 0, 10, 5, 40, 0.1), false); // ~7 deg
    assert.equal(shouldReplanRoadblock(cleanPlan, 0, 10, 40, 0, Math.PI / 2), true); // 90 deg deviation
  }

  // 10. Min 20s interval & total police unit cap respected
  assert.equal(canScheduleRoadblock(ROADBLOCK_MIN_INTERVAL_SEC - 1, 2, 0, 4, 3), false);
  assert.equal(canScheduleRoadblock(ROADBLOCK_MIN_INTERVAL_SEC, 2, 0, 4, 3), true);
  assert.equal(canScheduleRoadblock(25, getMaxTotalPoliceUnits(3) - 1, 0, 3, 3), false);
});

test('V4b Street Racers: 40% spawn roll (10,000 trials), free-roam/single-racer gating, 115-130% speed + 110 km/h floor + +-10% rubber-band, full duel state machine & despawn rules', () => {
  // Deterministic PRNG for reproducible Monte Carlo verification
  let seed = 0x5eed1234;
  const prng = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // 1. 40% spawn roll over 10,000 simulated rolls (expect 38-42%)
  let spawnedCount = 0;
  for (let i = 0; i < 10000; i++) {
    const res = rollStreetRacerSpawn(0, false, false, 65, 'playing', false, prng);
    assert.equal(res.eligible, true);
    if (res.spawned) spawnedCount++;
  }
  const hitRate = spawnedCount / 10000;
  assert.ok(
    hitRate >= 0.38 && hitRate <= 0.42,
    `Expected 10,000-roll spawn rate in 38-42%, got ${(hitRate * 100).toFixed(2)}%`,
  );

  // 2. One racer alive at a time & free-roam only gating (never in pursuits, events, cutscenes, finale, or garage)
  assert.equal(shouldRollStreetRacerSpawn(0, false, false, 65, 'playing', false), true);
  assert.equal(shouldRollStreetRacerSpawn(0, false, true, 65, 'playing', false), false); // 1 racer alive cap
  assert.equal(shouldRollStreetRacerSpawn(1, false, false, 65, 'playing', false), false); // pursuit
  assert.equal(shouldRollStreetRacerSpawn(0, true, false, 65, 'playing', false), false); // race/event
  assert.equal(shouldRollStreetRacerSpawn(0, false, false, 65, 'garage', false), false); // garage
  assert.equal(shouldRollStreetRacerSpawn(0, false, false, 65, 'cutscene', false), false); // cutscene
  assert.equal(shouldRollStreetRacerSpawn(0, false, false, 65, 'playing', true), false); // finale

  // 3. Racer speed: 115-130% of player's recent speed, 110 km/h floor, +-10% rubber-band cap
  const slowFloor = computeStreetRacerTargetSpeed(5, 1.22, 0, 0);
  assert.ok(
    Math.abs(slowFloor.baseSpeedMs - RACER_SPEED_FLOOR_MS) < 1e-4,
    'Slow player engages 110 km/h floor',
  );
  assert.ok(slowFloor.targetSpeedMs >= RACER_SPEED_FLOOR_MS - 1e-4);

  const highwayMin = computeStreetRacerTargetSpeed(60, 1.0, 0, 0); // clamped up to 115%
  const highwayMax = computeStreetRacerTargetSpeed(60, 1.5, 0, 0); // clamped down to 130%
  assert.ok(Math.abs(highwayMin.baseSpeedMs - 60 * RACER_MIN_PACE_RATIO) < 1e-4);
  assert.ok(Math.abs(highwayMax.baseSpeedMs - 60 * RACER_MAX_PACE_RATIO) < 1e-4);

  const farAheadRb = computeStreetRacerTargetSpeed(60, 1.22, 900, 0);
  const farBehindRb = computeStreetRacerTargetSpeed(60, 1.22, -900, 0);
  assert.ok(Math.abs(farAheadRb.rubberBandMult - (1 - RACER_RUBBERBAND_CAP)) < 1e-6);
  assert.ok(Math.abs(farBehindRb.rubberBandMult - (1 + RACER_RUBBERBAND_CAP)) < 1e-6);

  // 4. Route length strictly 2.0-3.5 km across varied unlocked positions/headings
  const save = createDefaultSave();
  for (let i = 0; i < 16; i++) {
    const sx = (i % 2 === 0 ? -420 : 0);
    const sz = -280 + i * 50;
    const wps = buildStreetRacerRoute(sx, sz, (i * Math.PI) / 4, save, prng);
    const lenM = computeRouteDistanceM(sx, sz, wps);
    assert.ok(
      lenM >= RACER_MIN_ROUTE_M && lenM <= RACER_MAX_ROUTE_M,
      `Route length ${lenM.toFixed(0)}m outside [2000, 3500]m`,
    );
  }

  // 5. Full duel state machine: L challenge -> 3-2-1 countdown -> finish win (cash + rep + 15% rare cosmetic)
  const rivalIdx = pickRivalCarIndexForPlayer(0, () => 0.5);
  assert.ok(rivalIdx >= 0 && rivalIdx < CARS.length);
  const duel = createStreetRacerState(rivalIdx, 'Kestrel', 0.5);
  assert.equal(duel.phase, 'cruising');

  // [L] out of range returns highbeams and refuses challenge
  assert.equal(resolveLKeyAction(true, duel.phase !== 'cruising', 95), 'highbeams');
  assert.equal(acceptStreetRacerChallenge(duel, 95, 0, 0, 0, save, 75, prng), false);
  assert.equal(duel.phase, 'cruising');

  // [L] in range starts 3-2-1 countdown & 2-3.5 km route
  assert.equal(resolveLKeyAction(true, duel.phase !== 'cruising', 40), 'duel');
  assert.equal(acceptStreetRacerChallenge(duel, 40, 0, 0, 0, save, 75, prng), true);
  assert.equal(duel.phase, 'countdown');
  assert.ok(duel.routeLengthM >= RACER_MIN_ROUTE_M && duel.routeLengthM <= RACER_MAX_ROUTE_M);
  // During countdown or racing, L toggles high beams
  assert.equal(resolveLKeyAction(true, duel.phase !== 'cruising', 25), 'highbeams');

  const tick2 = stepStreetRacerState(duel, { dt: 1.05, distToPlayer: 12, inSight: true, save });
  assert.equal(tick2.event, 'countdown_tick');
  assert.equal(tick2.countdownBeat, 2);
  const tick1 = stepStreetRacerState(duel, { dt: 1.0, distToPlayer: 12, inSight: true, save });
  assert.equal(tick1.event, 'countdown_tick');
  assert.equal(tick1.countdownBeat, 1);
  const goRes = stepStreetRacerState(duel, { dt: 1.0, distToPlayer: 12, inSight: true, save });
  assert.equal(goRes.event, 'go');
  assert.equal(duel.phase, 'racing');

  // Player finishes all waypoints -> duel won with cash + bounty + 15% cosmetic check
  duel.playerWpIdx = duel.wps.length;
  const winRes = stepStreetRacerState(duel, {
    dt: 0.016,
    distToPlayer: 45,
    inSight: true,
    save,
    rand: () => 0.05,
  });
  assert.equal(winRes.event, 'won');
  assert.equal(duel.phase, 'won');
  assert.ok(winRes.reward && winRes.reward.cash >= 1800 && winRes.reward.bounty >= 800);
  assert.ok(winRes.reward?.cosmeticUnlocked !== null);

  // Verify ~15% rare cosmetic drop rate across 2,000 win rolls
  let cosmeticHits = 0;
  for (let i = 0; i < 2000; i++) {
    const rw = evaluateStreetRacerDuelReward(5, save, prng);
    if (rw.cosmeticUnlocked) cosmeticHits++;
  }
  const cosRate = cosmeticHits / 2000;
  assert.ok(cosRate >= 0.12 && cosRate <= 0.18, `Expected ~15% cosmetic rate, got ${(cosRate * 100).toFixed(1)}%`);

  // 6. Duel loss triggers small rep hit (clamped >= 0)
  const lossSave = { ...save, bty: 2500 };
  const lossDuel = createStreetRacerState(rivalIdx, 'Tachyon', 0.8);
  acceptStreetRacerChallenge(lossDuel, 30, 0, 0, 0, lossSave, 75, prng);
  stepStreetRacerState(lossDuel, { dt: 3.1, distToPlayer: 15, inSight: true, save: lossSave });
  assert.equal(lossDuel.phase, 'racing');
  lossDuel.wpIdx = lossDuel.wps.length;
  const lossRes = stepStreetRacerState(lossDuel, { dt: 0.016, distToPlayer: 320, inSight: false, save: lossSave });
  assert.equal(lossRes.event, 'lost');
  assert.equal(lossDuel.phase, 'lost');
  assert.ok((lossRes.repLoss ?? 0) >= 150);
  assert.equal(evaluateStreetRacerLossPenalty(rivalIdx, 0), 0);

  // 7. Ignore despawn: 90s idle timeout OR >600m away AND out of sight
  const sightDuel = createStreetRacerState(rivalIdx, 'Banshee', 0.2);
  assert.equal(isRacerInPlayerSight(0, 650, 0, 0, 0), true); // straight ahead within view
  assert.equal(isRacerInPlayerSight(0, -650, 0, 0, 0), false); // behind player -> out of sight
  // >600m away but STILL in sight at 10s -> stays alive
  const keepAhead = stepStreetRacerState(sightDuel, { dt: 10, distToPlayer: 650, inSight: true, save });
  assert.equal(keepAhead.event, 'none');
  assert.equal(sightDuel.phase, 'cruising');
  // >600m away AND out of sight -> despawns immediately
  const dropFar = stepStreetRacerState(sightDuel, { dt: 0.5, distToPlayer: 650, inSight: false, save });
  assert.equal(dropFar.event, 'despawned');
  assert.equal(sightDuel.phase, 'despawned');

  // Timeout at ~90s even when staying close and in sight
  const timerDuel = createStreetRacerState(rivalIdx, 'Vipera', 0.5);
  assert.equal(stepStreetRacerState(timerDuel, { dt: 89.5, distToPlayer: 40, inSight: true, save }).event, 'none');
  assert.equal(stepStreetRacerState(timerDuel, { dt: 1.0, distToPlayer: 40, inSight: true, save }).event, 'despawned');
  assert.equal(timerDuel.phase, 'despawned');
});

import {
  BODY_TYPE_SPECS,
  clearLoftedHullCache,
  getLoftedHull,
  normalizeBodyType,
} from './hullLoft';

test('Data-driven lofted hulls cover all body types, carve real wheel-arch cutouts, cache lazily, and hit LOD0 tri targets', () => {
  clearLoftedHullCache();
  const bodyTypes = ['coupe', 'sedan', 'hatch', 'suv', 'pickup', 'van', 'truck', 'bus', 'muscle', 'gt', 'exotic'] as const;
  assert.equal(normalizeBodyType('compact'), 'hatch');
  assert.equal(normalizeBodyType('hyper'), 'exotic');

  for (const bt of bodyTypes) {
    const spec = BODY_TYPE_SPECS[bt];
    assert.ok(spec, `Missing BODY_TYPE_SPECS entry for ${bt}`);
    assert.ok(spec.sections.length >= 9 && spec.sections.length <= 13, `${bt} must have 9-13 sections`);

    const lowHero = getLoftedHull(bt, 'low', 'hero');
    const medHero = getLoftedHull(bt, 'medium', 'hero');
    const highHero = getLoftedHull(bt, 'high', 'hero');
    assert.equal(getLoftedHull(bt, 'medium', 'hero'), medHero, 'Lazy hull cache must return identical reference');

    const lowFleet = getLoftedHull(bt, 'low', 'fleet');
    const medFleet = getLoftedHull(bt, 'medium', 'fleet');
    const highFleet = getLoftedHull(bt, 'high', 'fleet');

    // Hero wheel (3,312 tris) + trim (~480 tris) vs Fleet wheel (1,136 tris) + trim (~380 tris)
    const heroEstLow = lowHero.hullTris + lowHero.canopyTris + 3790;
    const heroEstMed = medHero.hullTris + medHero.canopyTris + 3790;
    const heroEstHigh = highHero.hullTris + highHero.canopyTris + 3790;
    const fleetEstLow = lowFleet.hullTris + lowFleet.canopyTris + 1516;
    const fleetEstMed = medFleet.hullTris + medFleet.canopyTris + 1516;
    const fleetEstHigh = highFleet.hullTris + highFleet.canopyTris + 1516;

    assert.ok(heroEstLow >= 6800 && heroEstLow <= 9200, `${bt} Low hero est ${heroEstLow} outside ~8k`);
    assert.ok(heroEstMed >= 13500 && heroEstMed <= 16500, `${bt} Med hero est ${heroEstMed} outside ~15k`);
    assert.ok(heroEstHigh >= 22500 && heroEstHigh <= 27500, `${bt} High hero est ${heroEstHigh} outside ~25k`);

    const fleetRatioMed = fleetEstMed / heroEstMed;
    assert.ok(fleetRatioMed >= 0.24 && fleetRatioMed <= 0.38, `${bt} fleet/hero med ratio ${fleetRatioMed.toFixed(2)}`);
    assert.ok(fleetEstLow < fleetEstMed && fleetEstMed < fleetEstHigh);

    // Verify wheel-arch cutout lifts outer wheel-well vertices well above rocker sill height
    const pos = lowHero.hullGeo.attributes.position;
    let outerRockerY = 999;
    let outerWheelWellMinY = 999;
    for (let i = 0; i < pos.count; i++) {
      const x = Math.abs(pos.getX(i));
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (x > 0.30 && Math.abs(z) < 0.08) {
        if (y < outerRockerY) outerRockerY = y;
      }
      if (x > 0.32 && Math.abs(z - spec.wheelZFront) < 0.03) {
        if (y < outerWheelWellMinY) outerWheelWellMinY = y;
      }
    }
    assert.ok(
      outerWheelWellMinY > outerRockerY + 0.25,
      `${bt} front wheel arch cutout min outer Y (${outerWheelWellMinY.toFixed(3)}) must sit well above rocker Y (${outerRockerY.toFixed(3)})`,
    );
  }
});

test('V5: 38-car roster integrity, all 15 engine profiles, Open World / Open Garage gating, and 24-car save migration', () => {
  // 1. Original indices 0..23 remain untouched
  assert.equal(CARS.length, 38);
  assert.equal(CARS[0].id, 'valken-rs3');
  assert.equal(CARS[17].id, 'valken-gtr46');
  assert.equal(CARS[23].id, 'veloce-gt400');

  // 2. Every car has unique id, valid fictional brand, valid hullLoft body type, and realistic stats/price
  const ids = new Set<string>();
  const enginesUsed = new Set<string>();
  const excludedCommercial = new Set(['van', 'truck', 'bus']);
  for (let i = 0; i < CARS.length; i++) {
    const car = CARS[i];
    assert.equal(ids.has(car.id), false, `Duplicate car id ${car.id}`);
    ids.add(car.id);
    assert.equal(resolveBrandId(car.manufacturer), car.manufacturer.toLowerCase());
    assert.ok(BODY_TYPE_SPECS[normalizeBodyType(car.silhouette)], `Missing hull for ${car.silhouette}`);
    assert.equal(excludedCommercial.has(car.silhouette), false, `Excluded commercial silhouette ${car.silhouette} in ${car.id}`);
    assert.ok(car.mv >= 65 && car.mv <= 140);
    assert.ok(car.ac >= 0.9 && car.ac <= 1.6);
    assert.ok(car.hd >= 0.9 && car.hd <= 1.6);
    assert.ok(car.price >= 0 && car.price <= 200000);
    enginesUsed.add(car.engineType);
    assert.ok(['C', 'B', 'A', 'S', 'X'].includes(getCarClassTier(car)));
  }

  // All 15 engine profiles are represented across the 38-car roster
  const all15Profiles = [
    'i4', 'i4_turbo', 'flat4', 'v6', 'flat6', 'i6',
    'v8', 'v8_muscle', 'v8_super', 'v10', 'v12', 'rotary',
    'diesel_truck', 'city_bus', 'electric',
  ];
  for (const eng of all15Profiles) {
    assert.ok(enginesUsed.has(eng), `Engine profile ${eng} missing from CARS roster`);
  }

  // 3. Fresh save defaults to openWorld=true & openGarage=true; toggling openGarage switches 38/38 <-> 6/38
  const fresh = createDefaultSave();
  assert.equal(fresh.openWorld, true);
  assert.equal(fresh.openGarage, true);
  assert.equal(fresh.own.filter(Boolean).length, 1);

  const openSelectable = CARS.filter((_c, idx) => isCarSelectable(fresh, idx, true)).length;
  const closedSelectable = CARS.filter((_c, idx) => isCarSelectable(fresh, idx, false)).length;
  assert.equal(openSelectable, 38);
  assert.equal(closedSelectable, 6); // CARS[0] + 5 free cars at indices 24..28

  // 5 free new starters offer genuine trade-offs vs Valken RS-3 Hatch (74 / 1.04 / 1.06)
  const rs3 = CARS[0];
  for (let i = 24; i <= 28; i++) {
    assert.equal(CARS[i].price, 0);
    assert.equal(CARS[i].unlockRival, undefined);
    const beatsInSomething = CARS[i].mv > rs3.mv || CARS[i].ac > rs3.ac || CARS[i].hd > rs3.hd;
    assert.ok(beatsInSomething, `${CARS[i].name} must not be strictly worse than RS-3`);
  }

  // Locked car unlock text is populated clearly when career-gated
  assert.match(getCarUnlockText(fresh, 2), /Beat #15/);
  assert.match(getCarUnlockText(fresh, 29), /\$4,500/);

  // 4. Open World helper: returns 4 when openWorld or finaleActive, else career unlocked count (1..4)
  assert.equal(getUnlockedBoroughCount(fresh), 1);
  assert.equal(getEffectiveUnlockedBoroughs(fresh, false, true), 4);
  assert.equal(getEffectiveUnlockedBoroughs(fresh, true, false), 4);
  assert.equal(getEffectiveUnlockedBoroughs(fresh, false, false), 1);

  // 5. Legacy 24-car save migration pads own/sk/ip/hs cleanly to 38 and defaults openWorld/openGarage to true
  const legacy24Save = normalizeSaveState({
    cash: 12000,
    own: [1, 1, ...new Array(22).fill(0)],
    sk: new Array(24).fill(0),
    ip: new Array(24).fill(0),
    hs: new Array(24).fill(0),
    sel: 1,
  });
  assert.equal(legacy24Save.own.length, 38);
  assert.equal(legacy24Save.sk.length, 38);
  assert.equal(legacy24Save.ip.length, 38);
  assert.equal(legacy24Save.hs.length, 38);
  assert.equal(legacy24Save.own[1], 1);
  assert.equal(legacy24Save.own[24], 0);
  assert.equal(legacy24Save.openWorld, true);
  assert.equal(legacy24Save.openGarage, true);
});

test('V6: My Music shuffle-without-repeat queue, history, and sequential toggle', () => {
  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  let q = createMusicQueue(8, true, rand);
  assert.equal(q.total, 8);
  const cycle1 = [q.current];
  for (let i = 0; i < 7; i++) {
    q = advanceQueueNext(q, rand);
    cycle1.push(q.current);
  }
  assert.equal(new Set(cycle1).size, 8, 'Every track plays once in cycle 1 before any repeat');

  const lastOfCycle1 = q.current;
  const upcomingCycle2Start = peekNextTrackIndex(q);
  q = advanceQueueNext(q, rand);
  assert.notEqual(q.current, lastOfCycle1, 'Cycle refill must not immediately repeat the previous track');
  assert.ok(upcomingCycle2Start >= 0 && upcomingCycle2Start < 8);

  const cycle2 = [q.current];
  for (let i = 0; i < 7; i++) {
    q = advanceQueueNext(q, rand);
    cycle2.push(q.current);
  }
  assert.equal(new Set(cycle2).size, 8, 'Every track plays once in cycle 2 as well');

  // Previous steps cleanly back through history
  const expectedPrev1 = cycle2[cycle2.length - 2];
  q = stepQueuePrevious(q);
  assert.equal(q.current, expectedPrev1);
  const expectedPrev2 = cycle2[cycle2.length - 3];
  q = stepQueuePrevious(q);
  assert.equal(q.current, expectedPrev2);

  // Turning shuffle off steps sequentially modulo total
  q = setQueueShuffle(q, false, rand);
  const seqStart = q.current;
  q = advanceQueueNext(q, rand);
  assert.equal(q.current, (seqStart + 1) % 8);
  q = setQueueShuffle(q, true, rand);
  assert.equal(q.shuffle, true);
});

function buildId3v23Header(frames: Array<{ id: string; text: string }>): Uint8Array {
  const enc = new TextEncoder();
  const frameChunks: Uint8Array[] = [];
  let payloadLen = 0;
  for (const f of frames) {
    const textBytes = enc.encode(f.text);
    const size = 1 + textBytes.length;
    const chunk = new Uint8Array(10 + size);
    for (let i = 0; i < 4; i++) chunk[i] = f.id.charCodeAt(i);
    chunk[4] = (size >>> 24) & 0xff;
    chunk[5] = (size >>> 16) & 0xff;
    chunk[6] = (size >>> 8) & 0xff;
    chunk[7] = size & 0xff;
    chunk[10] = 3; // UTF-8
    chunk.set(textBytes, 11);
    frameChunks.push(chunk);
    payloadLen += chunk.length;
  }
  const out = new Uint8Array(10 + payloadLen);
  out[0] = 0x49; // I
  out[1] = 0x44; // D
  out[2] = 0x33; // 3
  out[3] = 3; // v2.3
  out[4] = 0;
  out[5] = 0;
  out[6] = (payloadLen >>> 21) & 0x7f;
  out[7] = (payloadLen >>> 14) & 0x7f;
  out[8] = (payloadLen >>> 7) & 0x7f;
  out[9] = payloadLen & 0x7f;
  let off = 10;
  for (const ch of frameChunks) {
    out.set(ch, off);
    off += ch.length;
  }
  return out;
}

function makeMp4Box(typeBytes: [number, number, number, number], payload: Uint8Array): Uint8Array {
  const size = 8 + payload.length;
  const out = new Uint8Array(size);
  out[0] = (size >>> 24) & 0xff;
  out[1] = (size >>> 16) & 0xff;
  out[2] = (size >>> 8) & 0xff;
  out[3] = size & 0xff;
  out[4] = typeBytes[0];
  out[5] = typeBytes[1];
  out[6] = typeBytes[2];
  out[7] = typeBytes[3];
  out.set(payload, 8);
  return out;
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((acc, p) => acc + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

test('V6: My Music ID3v2 / ID3v1 / MP4 tag parser and filename fallback', () => {
  // 1. ID3v2.3 TIT2 + TPE1 + TLEN
  const v2Head = buildId3v23Header([
    { id: 'TIT2', text: 'Harbor Run' },
    { id: 'TPE1', text: 'Vector Pulse' },
    { id: 'TLEN', text: '215000' },
  ]);
  const v2Parsed = parseAudioTagsFromSlices(v2Head, new Uint8Array(0), '01_unknown.mp3');
  assert.equal(v2Parsed.title, 'Harbor Run');
  assert.equal(v2Parsed.artist, 'Vector Pulse');
  assert.equal(v2Parsed.durationSec, 215);
  assert.equal(v2Parsed.usedFallback, false);

  // 2. ID3v1 tail ('TAG')
  const v1Tail = new Uint8Array(128);
  v1Tail[0] = 0x54;
  v1Tail[1] = 0x41;
  v1Tail[2] = 0x47;
  const enc = new TextEncoder();
  v1Tail.set(enc.encode('Midnight Viaduct'), 3);
  v1Tail.set(enc.encode('Synth Division'), 33);
  const v1Parsed = parseAudioTagsFromSlices(new Uint8Array(0), v1Tail, 'raw_file.mp3');
  assert.equal(v1Parsed.title, 'Midnight Viaduct');
  assert.equal(v1Parsed.artist, 'Synth Division');
  assert.equal(v1Parsed.usedFallback, false);

  // 3. MP4 ftyp + moov (mvhd + udta -> meta -> ilst -> ©nam / ©ART)
  const ftyp = makeMp4Box([0x66, 0x74, 0x79, 0x70], new Uint8Array(8));
  const mvhdPayload = new Uint8Array(24); // version=0, timescale @ +12 (box +20), dur @ +16 (box +24)
  mvhdPayload[12] = 0x00;
  mvhdPayload[13] = 0x00;
  mvhdPayload[14] = 0x03;
  mvhdPayload[15] = 0xe8; // timescale = 1000
  mvhdPayload[16] = 0x00;
  mvhdPayload[17] = 0x02;
  mvhdPayload[18] = 0xbf;
  mvhdPayload[19] = 0x20; // duration = 180000 -> 180s
  const mvhd = makeMp4Box([0x6d, 0x76, 0x68, 0x64], mvhdPayload);
  const mkItunesItem = (key: [number, number, number, number], value: string) => {
    const valBytes = enc.encode(value);
    const dataPayload = new Uint8Array(8 + valBytes.length);
    dataPayload.set(valBytes, 8);
    const dataBox = makeMp4Box([0x64, 0x61, 0x74, 0x61], dataPayload);
    return makeMp4Box(key, dataBox);
  };
  const ilst = makeMp4Box(
    [0x69, 0x6c, 0x73, 0x74],
    concatBytes([
      mkItunesItem([0xa9, 0x6e, 0x61, 0x6d], 'Skyway Drift'),
      mkItunesItem([0xa9, 0x41, 0x52, 0x54], 'Chrome Echo'),
    ]),
  );
  const meta = makeMp4Box([0x6d, 0x65, 0x74, 0x61], concatBytes([new Uint8Array(4), ilst]));
  const udta = makeMp4Box([0x75, 0x64, 0x74, 0x61], meta);
  const moov = makeMp4Box([0x6d, 0x6f, 0x6f, 0x76], concatBytes([mvhd, udta]));
  const mp4Bytes = concatBytes([ftyp, moov]);
  const mp4Parsed = parseAudioTagsFromSlices(mp4Bytes, new Uint8Array(0), 'fallback.m4a');
  assert.equal(mp4Parsed.title, 'Skyway Drift');
  assert.equal(mp4Parsed.artist, 'Chrome Echo');
  assert.equal(mp4Parsed.durationSec, 180);
  assert.equal(mp4Parsed.usedFallback, false);

  // 4. Clean filename fallback
  const fb = parseAudioTagsFromSlices(
    new Uint8Array([0, 1, 2, 3]),
    new Uint8Array([4, 5, 6, 7]),
    '04 - Midnight Runner - Neon Skyline.mp3',
  );
  assert.equal(fb.usedFallback, true);
  assert.equal(fb.artist, 'Midnight Runner');
  assert.equal(fb.title, 'Neon Skyline');

  const fbSingle = cleanTrackFromFileName('12. velvet_highway_mix.flac');
  assert.equal(fbSingle.artist, 'Unknown Artist');
  assert.equal(fbSingle.title, 'velvet highway mix');

  const fbNumeric = cleanTrackFromFileName('1999.mp3');
  assert.equal(fbNumeric.title, '1999');
});

test('V6: My Music -9 dB ducking state machine and storage persistence fallback order', () => {
  // Ducking targets and smooth attack/release
  const off = evaluateDuckingTarget({ enabled: false, policeRadioActive: true, sirenAudible: true });
  assert.equal(off.ducked, false);
  assert.equal(off.targetGain, 1.0);

  const radioDuck = evaluateDuckingTarget({ enabled: true, policeRadioActive: true, sirenAudible: false });
  assert.equal(radioDuck.ducked, true);
  assert.ok(Math.abs(radioDuck.targetGain - MUSIC_DUCK_GAIN) < 1e-6);

  const sirenDuck = evaluateDuckingTarget({ enabled: true, policeRadioActive: false, sirenAudible: true });
  assert.equal(sirenDuck.ducked, true);
  assert.ok(Math.abs(sirenDuck.targetGain - MUSIC_DUCK_GAIN) < 1e-6);

  let gain = 1.0;
  for (let i = 0; i < 20; i++) {
    gain = stepDuckingState(gain, { enabled: true, policeRadioActive: true, sirenAudible: false }, 0.05).gain;
  }
  assert.ok(Math.abs(gain - MUSIC_DUCK_GAIN) < 0.01, `Ducking should converge near -9 dB (${gain})`);

  for (let i = 0; i < 40; i++) {
    gain = stepDuckingState(gain, { enabled: true, policeRadioActive: false, sirenAudible: false }, 0.05).gain;
  }
  assert.ok(gain > 0.99, `Ducking should recover smoothly to 1.0 (${gain})`);

  // Persistence fallback tiers: fs-handle -> indexeddb (up to cap) -> session-only with warning
  const t1 = determineMusicStorageTier({ hasFsAccess: true, hasIndexedDb: true, totalBytes: 900 * 1024 * 1024 });
  assert.equal(t1.tier, 'fs-handle');
  assert.equal(t1.warning, null);

  const t2 = determineMusicStorageTier({ hasFsAccess: false, hasIndexedDb: true, totalBytes: 40 * 1024 * 1024 });
  assert.equal(t2.tier, 'indexeddb');
  assert.equal(t2.warning, null);

  const t3 = determineMusicStorageTier({
    hasFsAccess: false,
    hasIndexedDb: true,
    totalBytes: MUSIC_IDB_MAX_BYTES + 1024,
  });
  assert.equal(t3.tier, 'session-only');
  assert.ok(t3.warning && t3.warning.includes('MB'));

  const t4 = determineMusicStorageTier({ hasFsAccess: false, hasIndexedDb: false, totalBytes: 1024 });
  assert.equal(t4.tier, 'session-only');
  assert.ok(t4.warning && t4.warning.length > 0);
});

import {
  ASPHALT_TILE_REPEATS_PER_BLOCK,
  CURB_EDGE_MARGIN,
  CURB_SIDEWALK_MAX_DRAW_CALLS,
  allocateCurbSidewalkBuffers,
  buildCurbSidewalkRegionBuffers,
  getCurbSidewalkBudgetCalls,
  getTreeGeometryTriCount,
} from './meshes';
import { BLOCK_SIZE, RIVER_Z, SKYWAY_RAMPS, TUNNEL_SPEC } from './constants';

test('V8: Cut-tri tree geometry, phase-locked ~8m asphalt tile repeat, and night road ambient floor', () => {
  const treeTris = getTreeGeometryTriCount();
  assert.equal(treeTris.trunkTris, 10);
  assert.equal(treeTris.crownTris, 40);
  assert.equal(treeTris.totalTris, 50);
  assert.ok(treeTris.totalTris <= 60, `Expected sharp reduction from 188 tris, got ${treeTris.totalTris}`);

  assert.equal(ASPHALT_TILE_REPEATS_PER_BLOCK, 18);
  const tileSizeM = BLOCK_SIZE / ASPHALT_TILE_REPEATS_PER_BLOCK;
  assert.ok(tileSizeM >= 7.0 && tileSizeM <= 9.0, `Expected ~8m asphalt tile, got ${tileSizeM.toFixed(2)}m`);

  const midnight = evaluateDayNightState(0.0, 0.14, 4, 1.0);
  assert.ok(midnight.ambientIntensity >= 0.55, `Midnight ambient ${midnight.ambientIntensity} too dark`);
  assert.ok(midnight.envIntensity >= 0.25, `Midnight env ${midnight.envIntensity} too dark`);
});

test('V9a: Raised curbs and sidewalks follow groundHeight on hills, stay open at intersections/crossings, and meet <=6 draw call & quality tier budgets', () => {
  // 1. Quality tier & draw call budget (<= 6 draw calls; Low skips 3D geometry)
  assert.equal(CURB_SIDEWALK_MAX_DRAW_CALLS, 6);
  assert.equal(getCurbSidewalkBudgetCalls('low'), 0);
  assert.ok(getCurbSidewalkBudgetCalls('medium') > 0 && getCurbSidewalkBudgetCalls('medium') <= 6);
  assert.ok(getCurbSidewalkBudgetCalls('high') > 0 && getCurbSidewalkBudgetCalls('high') <= 6);

  // 2. Build on hilly Crestline district region (hill at [-910, -980, 26, 460] -> bi=-7, bj=-7)
  const bufs = allocateCurbSidewalkBuffers(220);
  const hillStats = buildCurbSidewalkRegionBuffers(-7, -7, bufs, 220, 2);
  assert.ok(hillStats.edgeCount > 20, `Expected edges around hilly Crestline, got ${hillStats.edgeCount}`);
  assert.ok(hillStats.curbIndexCount > 0 && hillStats.swIndexCount > 0);

  let minY = Infinity;
  let maxY = -Infinity;
  let maxGroundErr = 0;

  for (let v = 0; v < hillStats.curbVertexCount; v++) {
    const x = bufs.curbPos[v * 3];
    const y = bufs.curbPos[v * 3 + 1];
    const z = bufs.curbPos[v * 3 + 2];
    assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z), 'No NaN curb vertices');
    const gh = groundHeight(x, z);
    assert.ok(y >= gh - 0.36 && y <= gh + 0.17, `Curb y=${y.toFixed(3)} must track groundHeight=${gh.toFixed(3)}`);
    maxGroundErr = Math.max(maxGroundErr, Math.abs(y - gh));
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;

    // Must remain completely open inside every intersection + crosswalk corner box
    const dxInt = Math.abs(x - Math.round(x / BLOCK_SIZE) * BLOCK_SIZE);
    const dzInt = Math.abs(z - Math.round(z / BLOCK_SIZE) * BLOCK_SIZE);
    assert.ok(
      !(dxInt < CURB_EDGE_MARGIN - 0.05 && dzInt < CURB_EDGE_MARGIN - 0.05),
      `Curb vertex (${x.toFixed(1)}, ${z.toFixed(1)}) intrudes into intersection/crosswalk corner`,
    );
  }
  assert.ok(maxY - minY > 8, `Expected hill elevation span > 8m, got ${(maxY - minY).toFixed(2)}m`);
  assert.ok(maxGroundErr <= 0.36);

  for (let v = 0; v < hillStats.swVertexCount; v++) {
    const x = bufs.swPos[v * 3];
    const y = bufs.swPos[v * 3 + 1];
    const z = bufs.swPos[v * 3 + 2];
    const gh = groundHeight(x, z);
    assert.ok(y >= gh - 0.36 && y <= gh + 0.16, `Sidewalk y=${y.toFixed(3)} must track groundHeight=${gh.toFixed(3)}`);
    const dxInt = Math.abs(x - Math.round(x / BLOCK_SIZE) * BLOCK_SIZE);
    const dzInt = Math.abs(z - Math.round(z / BLOCK_SIZE) * BLOCK_SIZE);
    assert.ok(
      !(dxInt < CURB_EDGE_MARGIN - 0.05 && dzInt < CURB_EDGE_MARGIN - 0.05),
      `Sidewalk vertex (${x.toFixed(1)}, ${z.toFixed(1)}) intrudes into intersection/crosswalk corner`,
    );
  }

  // 3. Verify valid indices & unit normals
  for (let i = 0; i < hillStats.curbIndexCount; i++) {
    assert.ok(bufs.curbIdx[i] < hillStats.curbVertexCount);
  }
  for (let i = 0; i < hillStats.swIndexCount; i++) {
    assert.ok(bufs.swIdx[i] < hillStats.swVertexCount);
  }

  // 4. River (RIVER_Z = 1190, j=8), Harbor Tunnel, and Skyway Ramps stay open
  const riverRegion = buildCurbSidewalkRegionBuffers(0, 8, bufs, 220, 1);
  for (let v = 0; v < riverRegion.curbVertexCount; v++) {
    const z = bufs.curbPos[v * 3 + 2];
    assert.ok(z < 1120 || z > 1260, `Curb vertex z=${z.toFixed(1)} must not enter river corridor around ${RIVER_Z}`);
  }
  const tunnelRegion = buildCurbSidewalkRegionBuffers(Math.floor(TUNNEL_SPEC.x / BLOCK_SIZE), 10, bufs, 220, 1);
  for (let v = 0; v < tunnelRegion.curbVertexCount; v++) {
    const x = bufs.curbPos[v * 3];
    const z = bufs.curbPos[v * 3 + 2];
    assert.ok(
      !(Math.abs(x - TUNNEL_SPEC.x) < TUNNEL_SPEC.halfWidth && z >= TUNNEL_SPEC.zMin && z <= TUNNEL_SPEC.zMax),
      `Curb vertex (${x.toFixed(1)}, ${z.toFixed(1)}) must not block Harbor Tunnel`,
    );
  }
  const ramp = SKYWAY_RAMPS[0];
  const rampRegion = buildCurbSidewalkRegionBuffers(Math.floor(ramp.x / BLOCK_SIZE), Math.floor(ramp.z / BLOCK_SIZE), bufs, 220, 1);
  for (let v = 0; v < rampRegion.curbVertexCount; v++) {
    const x = bufs.curbPos[v * 3];
    const z = bufs.curbPos[v * 3 + 2];
    assert.ok(
      !(Math.abs(x - ramp.x) < 13 && z >= ramp.z && z <= ramp.z + ramp.length),
      `Curb vertex (${x.toFixed(1)}, ${z.toFixed(1)}) must not block Skyway ramp`,
    );
  }
});
