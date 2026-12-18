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
  PAINT_FINISH_ORDER,
  PAINT_FINISH_SPECS,
  PAINT_SWATCHES,
  PHOTO_FILTER_PRESETS,
  RIM_SIZE_OPTIONS,
  SAFEHOUSE_TRACKS,
  SKYWAY_Y,
  UNDERGLOW_SWATCHES,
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
  SAVE_VERSION,
  DRAG_BLOWUP_LIMIT_SEC,
  DRAG_LANE_OFFSETS,
  applyPickedMarker,
  buildPhotoFilterCss,
  cloneCarBuild,
  computeAutoTransmission,
  computeCameraProfile,
  computeCarStats,
  computeClampedRimRadius,
  computeDragAccelFactor,
  computeDriftMedalTargets,
  computeDriftStep,
  computeManualTransmission,
  computeSpeedtrapPlace,
  computeSpikeStripLayout,
  createDefaultSave,
  evaluateDriftResult,
  evaluateGearShift,
  evaluateHeatEscalation,
  evaluateRivalGate,
  generateBlacklistMarkers,
  getCarBuild,
  getCarClassTier,
  getCarUnlockText,
  getEffectiveUnlockedBoroughs,
  getRhinoTier,
  getUnlockedBoroughCount,
  hexToHsv,
  hexToRgb,
  hsvToHex,
  isCarSelectable,
  isRivalChallengeReady,
  nextBlacklistChallenge,
  rankSpeedtrapEntrants,
  rgbToHex,
  normalizeSaveState,
  reduceHeatOnVisualChange,
  resolveBustedOutcome,
  stepDragRedlineTimer,
} from './rules';
import {
  CAMERA_VIEW_ORDER,
  DEFAULT_KEY_BINDINGS,
  GRAPHICS_PRESET_SPECS,
  KEY_ACTION_META,
  QUALITY_PRESET_ORDER,
  SETTINGS_STORAGE_KEY,
  applyGraphicsPresetToSettings,
  applyKeyRebind,
  clampExposure,
  clampRenderScale,
  computeMirrorViewport,
  computeSpeedRadialBlur,
  createDefaultSettings,
  cycleCameraView,
  isMirrorEnabledForPreset,
  resolveAaMode,
  resolveTextureAnisotropy,
  detectKeyConflict,
  formatKeyLabel,
  getEnvRefreshIntervalSec,
  normalizeKeyBindings,
  normalizeSettings,
} from './settings';
import {
  computeWeightedAssetProgress,
  normalizeAssetManifest,
  resolveAssetUrl,
} from './assets';
import {
  WORLD_SURFACE_DESCRIPTORS,
  computeSunGlareFactor,
  getBuildingDetailBudget,
  getHorizonHazeStrength,
  getShadowPresetConfig,
  getSunGlareStrength,
  resolveExternalSurfaceUrls,
} from './worldMaterials';
import {
  exportSaveToJson,
  formatDesktopSaveFilePath,
  getExportSaveFilename,
  validateAndMigrateImportedSave,
} from './save';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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

  const baseBuild = cloneCarBuild(getCarBuild(migrated));
  baseBuild.tuning = { rideHeight: 0, aero: 0, nitrousMix: 0 };
  const baseStats = computeCarStats({
    ...migrated,
    carBuilds: { ...migrated.carBuilds, [CARS[migrated.sel].id]: baseBuild },
  });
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
  pickNamedRouteForMode,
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
  validateLoftedHullPack,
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

  // 3. Fresh save defaults to openWorld=false & openGarage=false (Career default); toggling openGarage switches 38/38 <-> 6/38
  const fresh = createDefaultSave();
  assert.equal(fresh.version, SAVE_VERSION);
  assert.equal(fresh.openWorld, false);
  assert.equal(fresh.openGarage, false);
  assert.equal(fresh.modeChosen, false);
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

  // 5. Legacy 24-car save migration pads own/sk/ip/hs cleanly to 38 and preserves pre-V5 rc3 default open flags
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
  assert.equal(legacy24Save.modeChosen, true);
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

import * as THREE from 'three';
import {
  type CarMeshUserData,
  DistantVehicleInstancer,
  animateCarWheels,
  applyHullDamageDeform,
  createCarGroup,
  createSharedMaterials,
  disposeCarGroup,
  flashCopLights,
  selectNearestShadowCasterIndices,
  setCarCastShadow,
  updateCarLights,
  updateVehicleLod,
} from './meshes';

test('V9b: Merged vehicle LOD draw-call budgets, wheels/lights/badges/damage, shadow caps, and distant LOD2 instancing', () => {
  // Pure shadow selector check: caps to nearest 4 within 65m
  const chosen = selectNearestShadowCasterIndices(
    [80 * 80, 12 * 12, 40 * 40, 22 * 22, 5 * 5, 64 * 64, 15 * 15],
    4,
    65 * 65,
  );
  assert.deepEqual([...chosen].sort((a, b) => a - b), [1, 3, 4, 6]);
  assert.equal(selectNearestShadowCasterIndices([5 * 5, 10 * 10], 0, 65 * 65).size, 0);

  // Minimal canvas/document shim for headless Node Three.js car builder verification
  const gAny = globalThis as unknown as { document?: unknown };
  const prevDoc = gAny.document;
  const noop = () => {};
  const fakeCtx = new Proxy(
    {
      fillStyle: '#000',
      strokeStyle: '#000',
      lineWidth: 1,
      font: '',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      globalAlpha: 1,
      createLinearGradient: () => ({ addColorStop: noop }),
      createRadialGradient: () => ({ addColorStop: noop }),
      createPattern: () => null,
      measureText: () => ({ width: 10 }),
      getImageData: () => ({ data: new Uint8ClampedArray(16) }),
    },
    {
      get(target, prop) {
        if (prop in target) return (target as Record<string | symbol, unknown>)[prop];
        return noop;
      },
    },
  );
  if (!prevDoc) {
    gAny.document = {
      createElement: () => ({
        width: 256,
        height: 256,
        getContext: () => fakeCtx,
      }),
    };
  }

  try {
    const scene = new THREE.Scene();
    const mats = createSharedMaterials();

    // Test player hero car with full customization, traffic body variants, and cop car
    const specs = [
      {
        label: 'player-hero',
        kind: 'player' as const,
        color: 0xd93829,
        opts: {
          carId: 'valken-v10r',
          brandId: 'valken',
          silhouette: 'exotic' as const,
          bodyScale: [2.08, 0.6, 4.5] as [number, number, number],
          visuals: { bodyKit: 2, spoiler: 3, hood: 2, roofScoop: 1, vinyl: 2, decal: 2, rimColor: 1, tint: 1 },
          quality: 'high' as const,
        },
      },
      {
        label: 'traffic-coupe',
        kind: 'traffic' as const,
        color: 0x3a6ea5,
        opts: { silhouette: 'coupe' as const, quality: 'medium' as const },
      },
      {
        label: 'traffic-suv',
        kind: 'traffic' as const,
        color: 0x445566,
        opts: { silhouette: 'suv' as const, bodyScale: [2.1, 0.92, 4.7] as [number, number, number], quality: 'medium' as const },
      },
      {
        label: 'traffic-truck',
        kind: 'traffic' as const,
        color: 0xe6eaf0,
        opts: { silhouette: 'truck' as const, bodyScale: [2.35, 1.05, 6.2] as [number, number, number], hasCargoBox: true, quality: 'medium' as const },
      },
      {
        label: 'traffic-bus',
        kind: 'traffic' as const,
        color: 0xebb12c,
        opts: { silhouette: 'bus' as const, bodyScale: [2.42, 1.32, 8.2] as [number, number, number], isBus: true, quality: 'medium' as const },
      },
      {
        label: 'cop-civic',
        kind: 'cop' as const,
        color: 0x14171f,
        opts: { copVariant: 'civic' as const, silhouette: 'sedan' as const, quality: 'high' as const },
      },
    ];

    for (const entry of specs) {
      const car = createCarGroup(scene, mats, entry.color, entry.kind, entry.opts);
      const ud = car.userData as CarMeshUserData;
      assert.ok(ud.lodDrawCounts, `${entry.label}: missing lodDrawCounts`);
      assert.ok(ud.lodDrawCounts[0] <= 12, `${entry.label}: LOD0 draw calls ${ud.lodDrawCounts[0]} > 12`);
      assert.ok(ud.lodDrawCounts[1] <= 5, `${entry.label}: LOD1 draw calls ${ud.lodDrawCounts[1]} > 5`);
      assert.ok(ud.lodDrawCounts[2] <= 2, `${entry.label}: LOD2 draw calls ${ud.lodDrawCounts[2]} > 2`);
      assert.equal(ud.wheels.length, 4, `${entry.label}: expected 4 wheel meshes`);
      assert.equal(ud.frontKnuckles?.length ?? 0, 2, `${entry.label}: expected 2 front knuckles`);
      assert.equal(ud.headlightsForward, true, `${entry.label}: headlights must face +Z`);
      assert.equal(ud.hasSculptedHull, true, `${entry.label}: sculpted hull required`);

      if (entry.kind === 'player') {
        assert.equal(ud.badgeCount, 6, 'Hero car must preserve 6 brand emblems (front, rear, 4 wheel caps)');

        // Wheel spin & steer
        const prevRoll = ud.wheels[0].rotation.x;
        animateCarWheels(car, 0.35, 0.28);
        assert.ok(Math.abs(ud.wheels[0].rotation.x - (prevRoll + 0.35)) < 1e-6);
        assert.ok(Math.abs(ud.frontKnuckles![0].rotation.y - 0.28) < 1e-6);

        // Brake / reverse / turn-signal channel updates on merged lights DataTexture
        updateCarLights(car, true, false, true, true, true, false, false, 0.0, 0.85);
        assert.ok(ud.lightData, 'Expected merged light DataTexture buffer');
        assert.equal(ud.lightData[4], 0xff, 'Brake light channel red byte');
        assert.equal(ud.lightData[8], 0xf6, 'Reverse channel lit white-blue');
        assert.equal(ud.lightData[12], 0xff, 'Left indicator channel lit amber');
        assert.equal(ud.lightData[16], 0x3a, 'Right indicator channel dim');

        // Shadow casting toggle
        setCarCastShadow(car, true);
        assert.ok((ud.shadowCasters?.length ?? 0) > 0 && ud.shadowCasters!.every((m) => m.castShadow));
        setCarCastShadow(car, false);
        assert.ok(ud.shadowCasters!.every((m) => !m.castShadow));

        // Hull damage deformation preserves mutable vertex buffer
        assert.ok(ud.hullMesh && ud.baseHullGeo);
        applyHullDamageDeform(ud.hullMesh, ud.baseHullGeo, 35, 1);
        assert.ok(ud.hullMesh.geometry !== ud.baseHullGeo, 'Damage deformation should swap to deformed geometry');
      }

      if (entry.kind === 'cop') {
        flashCopLights(car, 0.125, 0); // ((0.125*8)|0)%2 === 1 -> red active
        assert.equal(ud.lightData?.[20], 0xff, 'Cop red strobe channel active');
        assert.equal(ud.lightData?.[24], 0x0a, 'Cop blue strobe channel dim during red phase');
      }

      // LOD transitions
      updateVehicleLod(car, 100 * 100, 'medium', false);
      assert.equal(ud.currentLod, 1);
      updateVehicleLod(car, 200 * 200, 'medium', false);
      assert.equal(ud.currentLod, 2);
      disposeCarGroup(scene, car, mats);
    }

    // Distant LOD2 Instancer: 30 cars across 5 body types -> ~6-7 draw calls total
    const instancer = new DistantVehicleInstancer(scene, mats.glowTex);
    const camQuat = new THREE.Quaternion();
    const silhouettes = ['coupe', 'sedan', 'suv', 'pickup', 'truck'] as const;
    instancer.beginFrame();
    for (let i = 0; i < 30; i++) {
      instancer.addCar(
        {
          x: i * 18,
          y: 0,
          z: 220,
          heading: (i % 4) * (Math.PI / 2),
          silhouette: silhouettes[i % silhouettes.length],
          bw: 2.0,
          bh: 0.72,
          bl: 4.4,
          colorHex: 0x3366aa,
          headlights: true,
          braking: i % 3 === 0,
          leftInd: i % 5 === 0,
        },
        camQuat,
        0.0,
        1.0,
      );
    }
    const committed = instancer.commit();
    const stats = instancer.getActiveStats();
    assert.equal(committed, 30);
    assert.equal(stats.cars, 30);
    assert.ok(stats.drawCalls <= silhouettes.length + 2, `Expected <= 7 instanced calls for 30 cars, got ${stats.drawCalls}`);
    instancer.dispose();
  } finally {
    if (!prevDoc) delete gAny.document;
  }
});

import { getLod2LoftedHull } from './hullLoft';
import {
  ALL_STREET_PROP_KINDS,
  SMALL_STREET_PROP_KINDS,
  STREET_PROP_MAX_DRAW_CALLS,
  STREET_PROP_MAX_TRIS_MEDIUM,
  buildStreetPropPlacements,
  getEffectiveVehicleCullDist,
  getLod2SilhouetteTriCount,
} from './meshes';

test('V9c Part A: LOD2 sits cleanly within 300-500 tris per silhouette and culls past fogFar', () => {
  const silhouettes = [
    'coupe',
    'sedan',
    'hatch',
    'muscle',
    'gt',
    'exotic',
    'suv',
    'pickup',
    'van',
    'truck',
    'bus',
  ] as const;

  for (const sil of silhouettes) {
    const pack = getLod2LoftedHull(sil);
    const totalLod2Tris = getLod2SilhouetteTriCount(sil);
    assert.ok(
      totalLod2Tris >= 300 && totalLod2Tris <= 500,
      `${sil} LOD2 tris ${totalLod2Tris} must be within 300-500`,
    );
    assert.ok(pack.hullTris >= 300 && pack.hullTris <= 450, `${sil} hull tris=${pack.hullTris}`);
  }

  // Distance culling respects fogFar (night fog=520m, garage fog=120m, base=300m)
  assert.equal(getEffectiveVehicleCullDist('medium', 520), 300);
  assert.equal(getEffectiveVehicleCullDist('medium', 180), 180);
  assert.ok(Math.abs(getEffectiveVehicleCullDist('low', 260) - 246) < 1e-6);
  assert.equal(getEffectiveVehicleCullDist('low', 180), 180);

  const gAny = globalThis as unknown as { document?: unknown };
  const prevDoc = gAny.document;
  const noop = () => {};
  const fakeCtx = new Proxy(
    { fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '', createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => null, measureText: () => ({ width: 10 }), getImageData: () => ({ data: new Uint8ClampedArray(16) }) },
    { get: (t, p) => (p in t ? (t as Record<string | symbol, unknown>)[p] : noop) },
  );
  if (!prevDoc) {
    gAny.document = { createElement: () => ({ width: 128, height: 128, getContext: () => fakeCtx }) };
  }
  try {
    const scene = new THREE.Scene();
    const mats = createSharedMaterials();
    const car = createCarGroup(scene, mats, 0x336699, 'traffic', { silhouette: 'sedan', quality: 'medium' });
    const ud = car.userData as CarMeshUserData;
    assert.ok(ud.lodTris && ud.lodTris[2] >= 300 && ud.lodTris[2] <= 500, `createCarGroup LOD2=${ud.lodTris?.[2]}`);

    // Inside fogFar (210 <= 240): visible LOD2; beyond fogFar (250 > 240): culled
    assert.ok(updateVehicleLod(car, 210 * 210, 'medium', false, 240) <= 500);
    assert.equal(car.visible, true);
    assert.equal(ud.currentLod, 2);

    assert.equal(updateVehicleLod(car, 250 * 250, 'medium', false, 240), 0);
    assert.equal(car.visible, false);
    assert.equal(ud.currentLod, -1);

    disposeCarGroup(scene, car, mats);
  } finally {
    if (!prevDoc) delete gAny.document;
  }
});

test('V9c Part B: Deterministic seeded street props track groundHeight on hills, avoid lanes/crosswalks, weight by district, and obey budgets', () => {
  assert.equal(STREET_PROP_MAX_DRAW_CALLS, 12);
  assert.equal(STREET_PROP_MAX_TRIS_MEDIUM, 20000);

  // 1. Deterministic placement & budgets across all districts on medium
  const sampleDistricts = [
    { name: 'Downtown', bi: 0, bj: 0 },
    { name: 'Midtown', bi: 4, bj: 0 },
    { name: 'Industrial', bi: 6, bj: 0 },
    { name: 'Suburbs', bi: -6, bj: 0 },
    { name: 'Park', bi: 7, bj: 5 },
    { name: 'Harbor', bi: 1, bj: 10 },
  ] as const;

  const builtByName: Record<string, ReturnType<typeof buildStreetPropPlacements>> = {};
  for (const d of sampleDistricts) {
    const first = buildStreetPropPlacements(d.bi, d.bj, 'medium', 2);
    const repeat = buildStreetPropPlacements(d.bi, d.bj, 'medium', 2);
    assert.deepEqual(first, repeat, `${d.name} placements must be deterministic`);
    assert.ok(first.drawCalls > 0 && first.drawCalls <= STREET_PROP_MAX_DRAW_CALLS, `${d.name} calls=${first.drawCalls}`);
    assert.ok(first.totalTris > 0 && first.totalTris <= STREET_PROP_MAX_TRIS_MEDIUM, `${d.name} tris=${first.totalTris}`);
    assert.ok(first.placements.length > 40, `${d.name} expected rich prop density`);
    builtByName[d.name] = first;

    // Never on driving lanes (offFromRoad >= 10.8m > 9.85m curb edge) or crosswalks/intersections
    for (const p of first.placements) {
      assert.ok(p.offFromRoad >= 10.8 && p.offFromRoad <= 14.5, `${d.name} ${p.kind} offFromRoad=${p.offFromRoad}`);
      assert.ok(p.edgeS >= 3.2 && p.edgeS <= 107.3, `${d.name} ${p.kind} edgeS=${p.edgeS} near corner/crosswalk`);
      const dxInt = Math.abs(p.x - Math.round(p.x / BLOCK_SIZE) * BLOCK_SIZE);
      const dzInt = Math.abs(p.z - Math.round(p.z / BLOCK_SIZE) * BLOCK_SIZE);
      assert.ok(
        !(dxInt < CURB_EDGE_MARGIN && dzInt < CURB_EDGE_MARGIN),
        `${d.name} prop (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) intrudes into intersection`,
      );
      const expectedY = groundHeight(p.x, p.z) + 0.15;
      assert.ok(Math.abs(p.y - expectedY) < 1e-5, `Prop Y ${p.y} must sit on sidewalk at groundHeight+0.15 (${expectedY})`);
    }
  }

  // 2. District weighting verification: Downtown rich in bollards+shelters, Industrial rich in poles+fences, Park clean of poles/fences
  const dt = builtByName.Downtown.countsByKind;
  const ind = builtByName.Industrial.countsByKind;
  const parkOnly = builtByName.Park.placements.filter((p) => p.district === 4);
  assert.ok(parkOnly.length > 0, 'Expected props placed inside Park blocks');
  assert.ok(
    dt.bollard + dt.shelter > ind.bollard + ind.shelter + 15,
    `Downtown bollards+shelters (${dt.bollard + dt.shelter}) should clearly exceed Industrial (${ind.bollard + ind.shelter})`,
  );
  assert.ok(
    ind.pole + ind.fence > dt.pole + dt.fence + 20,
    `Industrial poles+fences (${ind.pole + ind.fence}) should clearly exceed Downtown (${dt.pole + dt.fence})`,
  );
  assert.equal(
    parkOnly.filter((p) => p.kind === 'pole').length,
    0,
    'Park blocks should have 0 utility poles',
  );
  assert.equal(
    parkOnly.filter((p) => p.kind === 'fence').length,
    0,
    'Park blocks should have 0 industrial fences',
  );

  // 3. Hill terrain variation on Crestline Summit (-7, -7): elevation span > 8m
  const hills = buildStreetPropPlacements(-7, -7, 'medium', 2);
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of hills.placements) {
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  assert.ok(maxY - minY > 8, `Hillside props must follow groundHeight across > 8m relief, got ${(maxY - minY).toFixed(2)}m`);

  // 4. Low quality: skips small props (hydrant, bollard, bench, bin) and keeps ~30% of large props
  const medLargeCount = ALL_STREET_PROP_KINDS
    .filter((k) => !SMALL_STREET_PROP_KINDS.has(k))
    .reduce((acc, k) => acc + builtByName.Downtown.countsByKind[k], 0);
  const lowDt = buildStreetPropPlacements(0, 0, 'low', 2);
  for (const sk of SMALL_STREET_PROP_KINDS) {
    assert.equal(lowDt.countsByKind[sk], 0, `Low quality must skip small prop ${sk}`);
  }
  const lowLargeCount = ALL_STREET_PROP_KINDS
    .filter((k) => !SMALL_STREET_PROP_KINDS.has(k))
    .reduce((acc, k) => acc + lowDt.countsByKind[k], 0);
  const ratio = lowLargeCount / Math.max(1, medLargeCount);
  assert.ok(ratio >= 0.15 && ratio <= 0.45, `Low quality should keep ~30% large-prop density, got ${(ratio * 100).toFixed(1)}%`);
  assert.ok(lowDt.drawCalls <= 7 && lowDt.totalTris < builtByName.Downtown.totalTris);
});

import {
  BRIDGES,
  HALF_WORLD,
  SKYWAY_EAST_X,
  SKYWAY_SOUTH_Z,
} from './constants';
import {
  collectCityPois,
  computeMinimapNorthPos,
  computeMinimapViewRangeM,
  computeRoadGpsRoute,
  mapNormToWorld,
  mapScreenToWorld,
  pinToMinimapRim,
  worldToMapNorm,
  worldToMapScreen,
  worldToMinimapLocal,
  zoomMapAtPoint,
} from './mapData';

test('V10 Part A: World-to-map & circular minimap coordinate math is exact and cursor-stable under zoom', () => {
  // 1. Normalized round-trip across corners and center
  const samples: ReadonlyArray<readonly [number, number]> = [
    [0, 0],
    [-HALF_WORLD, -HALF_WORLD],
    [HALF_WORLD, HALF_WORLD],
    [-700, 1260],
    [1540, -280],
  ];
  for (const [wx, wz] of samples) {
    const n = worldToMapNorm(wx, wz);
    assert.ok(n.u >= 0 && n.u <= 1 && n.v >= 0 && n.v <= 1);
    const rt = mapNormToWorld(n.u, n.v);
    assert.ok(Math.abs(rt.x - wx) < 1e-6);
    assert.ok(Math.abs(rt.z - wz) < 1e-6);
  }
  // North (+Z) is top (smaller v), East (+X) is right (larger u)
  assert.ok(worldToMapNorm(0, 1000).v < worldToMapNorm(0, -1000).v);
  assert.ok(worldToMapNorm(1000, 0).u > worldToMapNorm(-1000, 0).u);

  // 2. Screen <-> World round-trip & zoomMapAtPoint keeps cursor world point stationary
  const view = { width: 1200, height: 800, centerX: 140, centerZ: -280, zoom: 0.28 };
  const scr = worldToMapScreen(-420, 840, view);
  const back = mapScreenToWorld(scr.sx, scr.sy, view);
  assert.ok(Math.abs(back.x - -420) < 1e-6);
  assert.ok(Math.abs(back.z - 840) < 1e-6);

  const anchorSx = 880;
  const anchorSy = 260;
  const worldBefore = mapScreenToWorld(anchorSx, anchorSy, view);
  const zoomed = zoomMapAtPoint(view, anchorSx, anchorSy, view.zoom * 1.8);
  const worldAfter = mapScreenToWorld(anchorSx, anchorSy, zoomed);
  assert.ok(Math.abs(worldAfter.x - worldBefore.x) < 1e-4, 'Zoom anchor X drift');
  assert.ok(Math.abs(worldAfter.z - worldBefore.z) < 1e-4, 'Zoom anchor Z drift');

  // 3. Minimap speed-reactive zoom range & 3D handedness alignment
  const slowRange = computeMinimapViewRangeM(0, 0);
  const fastRange = computeMinimapViewRangeM(270, 0);
  const pursuitRange = computeMinimapViewRangeM(180, 3);
  assert.ok(fastRange > slowRange + 150, `Expected fastRange (${fastRange}) >> slowRange (${slowRange})`);
  assert.ok(pursuitRange > computeMinimapViewRangeM(180, 0), 'Pursuit adds tactical range');

  // At h=0 (facing +Z North): right axis in 3D is -X, ahead is +Z
  const aheadNorth = worldToMinimapLocal(0, 100, 0, 0, 0, 1, 72, 72);
  assert.ok(Math.abs(aheadNorth.x - 72) < 1e-6 && aheadNorth.y < 0);
  const rightAtH0 = worldToMinimapLocal(-100, 0, 0, 0, 0, 1, 72, 72);
  assert.ok(rightAtH0.x > 72 && Math.abs(rightAtH0.y - 72) < 1e-6);

  // At h = +PI/2 (facing +X East): Forward × Up = (1,0,0) × (0,1,0) = (0,0,+1) (+Z True North is to the right)
  const northWhenFacingEast = computeMinimapNorthPos(Math.PI / 2, 72, 72, 60);
  assert.ok(northWhenFacingEast.x > 72 && Math.abs(northWhenFacingEast.y - 72) < 1e-6);

  // Rim pinning clamps distance to rimRadius along the bearing ray
  const pinned = pinToMinimapRim(272, 72, 72, 72, 60);
  assert.equal(pinned.clamped, true);
  assert.ok(Math.abs(pinned.x - 132) < 1e-6 && Math.abs(pinned.y - 72) < 1e-6);
  const inside = pinToMinimapRim(92, 72, 72, 72, 60);
  assert.equal(inside.clamped, false);
});

test('V10 Part B: Road-graph GPS respects river bridges, avoids Stadium bowl, climbs Skyway ramps, and respects Open World POIs', () => {
  // 1. Cross-river routing between mid-span non-bridge streets (x=280, z=980 -> z=1400)
  const cross = computeRoadGpsRoute(280, 980, 0, 280, 1400, 0);
  assert.equal(cross.usesBridgeOrTunnel, true, 'Cross-river route must take a bridge or tunnel');
  assert.ok(cross.distanceM > 420, `Detour over bridge (${cross.distanceM}m) must exceed straight-line 420m`);
  // Verify every cross-river transition step (z<=1120 <-> z>=1260) uses a valid bridge X
  for (let i = 1; i < cross.points.length; i++) {
    const [ax, az] = cross.points[i - 1];
    const [bx, bz] = cross.points[i];
    if ((az <= 1120 && bz >= 1260) || (az >= 1260 && bz <= 1120)) {
      const midX = (ax + bx) * 0.5;
      assert.ok(
        BRIDGES.some((br) => Math.abs(midX - br) <= 16),
        `River crossing segment x=${midX} is not on a bridge`,
      );
    }
  }

  // 2. Stadium bowl (1540, -280) is avoided by street routing around it
  const aroundStadium = computeRoadGpsRoute(1400, -280, 0, 1680, -280, 0);
  assert.ok(aroundStadium.distanceM > 280, 'Routing through blocked stadium bowl must detour around perimeter');
  for (const [px, pz] of aroundStadium.points) {
    assert.ok(Math.hypot(px - 1540, pz - -280) > 40, 'GPS vertex should not traverse Stadium inner collider');
  }

  // 3. Elevated Skyway route reaches Skyway level cleanly
  const skyRoute = computeRoadGpsRoute(0, 0, 0, SKYWAY_EAST_X, SKYWAY_SOUTH_Z + 280, 1);
  assert.equal(skyRoute.usesSkyway, true);
  assert.ok(skyRoute.points.length >= 3);

  // 4. POI lock state respects Open World toggle
  const careerSave = createDefaultSave();
  careerSave.openWorld = false;
  const gatedPois = collectCityPois(careerSave, 1);
  const crestSafehouseLocked = gatedPois.find((p) => p.boroughIndex === 3 && p.category === 'safehouse');
  assert.ok(crestSafehouseLocked && crestSafehouseLocked.locked && crestSafehouseLocked.lockReason);

  const openSave = createDefaultSave();
  openSave.openWorld = true;
  const openPois = collectCityPois(openSave, getEffectiveUnlockedBoroughs(openSave, false, true));
  const crestSafehouseOpen = openPois.find((p) => p.boroughIndex === 3 && p.category === 'safehouse');
  assert.ok(crestSafehouseOpen && !crestSafehouseOpen.locked && crestSafehouseOpen.lockReason === null);
});

import {
  CIVILIAN_CAR_SHAPES,
  COP_CAR_SHAPES,
  PLAYER_CAR_SHAPES,
  resolveCarShapeSpec,
} from './carDimensions';

test('V11a: All 66 cars have valid dimension tables, non-self-intersecting profiles, <=3% bounds error, arch-centered wheels, and preserved LOD0 budgets', () => {
  const gAny = globalThis as unknown as { document?: unknown };
  const prevDoc = gAny.document;
  const noop = () => {};
  const fakeCtx = new Proxy(
    {
      fillStyle: '#000',
      strokeStyle: '#000',
      lineWidth: 1,
      font: '',
      createLinearGradient: () => ({ addColorStop: noop }),
      createRadialGradient: () => ({ addColorStop: noop }),
      createPattern: () => null,
      measureText: () => ({ width: 10 }),
      getImageData: () => ({ data: new Uint8ClampedArray(16) }),
    },
    { get: (t, p) => (p in t ? (t as Record<string | symbol, unknown>)[p] : noop) },
  );
  if (!prevDoc) {
    gAny.document = { createElement: () => ({ width: 256, height: 256, getContext: () => fakeCtx }) };
  }

  try {
    const scene = new THREE.Scene();
    const mats = createSharedMaterials();

    // 1. Coverage check: all 38 player + 21 civilian + 7 police cars present in dimension tables
    assert.equal(CARS.length, 38);
    assert.equal(CIVILIAN_SPECS.length, 21);
    assert.equal(Object.keys(COP_VARIANT_SPECS).length, 7);
    for (const c of CARS) {
      assert.ok(PLAYER_CAR_SHAPES[c.id], `Missing PLAYER_CAR_SHAPES entry for ${c.id}`);
    }
    for (const civ of CIVILIAN_SPECS) {
      assert.ok(CIVILIAN_CAR_SHAPES[civ.id], `Missing CIVILIAN_CAR_SHAPES entry for ${civ.id}`);
    }
    for (const v of Object.keys(COP_VARIANT_SPECS) as (keyof typeof COP_VARIANT_SPECS)[]) {
      assert.ok(COP_CAR_SHAPES[v], `Missing COP_CAR_SHAPES entry for cop ${v}`);
    }

    interface TestCarDesc {
      label: string;
      kind: 'player' | 'traffic' | 'cop';
      color: number;
      opts: NonNullable<Parameters<typeof createCarGroup>[4]>;
      silhouette: string;
    }

    const allVehicles: TestCarDesc[] = [
      ...CARS.map((c) => ({
        label: `player:${c.id}`,
        kind: 'player' as const,
        color: c.color,
        silhouette: c.silhouette,
        opts: {
          carId: c.id,
          brandId: c.manufacturer,
          silhouette: c.silhouette,
          bodyScale: c.bodyScale,
          spoiler: c.spoiler ?? true,
          quality: 'medium' as const,
        },
      })),
      ...CIVILIAN_SPECS.map((c) => ({
        label: `civ:${c.id}`,
        kind: 'traffic' as const,
        color: c.colors[0],
        silhouette: c.silhouette,
        opts: {
          carId: c.id,
          silhouette: c.silhouette,
          bodyScale: c.bodyScale,
          hasRoofBeacon: c.hasRoofBeacon,
          hasCargoBox: c.hasCargoBox,
          isBus: c.isBus,
          quality: 'medium' as const,
        },
      })),
      ...(Object.keys(COP_VARIANT_SPECS) as (keyof typeof COP_VARIANT_SPECS)[]).map((v) => {
        const p = COP_VARIANT_SPECS[v];
        return {
          label: `cop:${v}`,
          kind: 'cop' as const,
          color: p.baseColor,
          silhouette: p.silhouette,
          opts: {
            copVariant: v,
            silhouette: p.silhouette,
            bodyScale: p.bodyScale,
            spoiler: p.spoiler,
            quality: 'medium' as const,
          },
        };
      }),
    ];

    assert.equal(allVehicles.length, 66);

    for (const entry of allVehicles) {
      const shape = resolveCarShapeSpec(entry.opts.carId, entry.silhouette, entry.opts.copVariant);
      const { dim } = shape;

      // Table self-consistency: length == frontOverhang + wheelbase + rearOverhang
      const sumLen = dim.frontOverhang + dim.wheelbase + dim.rearOverhang;
      assert.ok(
        Math.abs(sumLen - dim.length) < 0.02,
        `${entry.label}: length ${dim.length} !== frontOverhang+wb+rearOverhang (${sumLen.toFixed(3)})`,
      );
      assert.ok(dim.track < dim.width && dim.track >= dim.width * 0.72, `${entry.label}: track=${dim.track}, width=${dim.width}`);
      assert.ok(dim.rimRadius < dim.wheelRadius && dim.wheelRadius < dim.height * 0.6, `${entry.label}: invalid wheel/rim radii`);

      // Non-self-intersecting lofted profile check
      const tier = entry.kind === 'player' ? 'hero' : 'fleet';
      const pack = getLoftedHull(entry.silhouette as never, 'medium', tier, shape);
      const val = validateLoftedHullPack(pack, 'medium', tier);
      assert.equal(val.ok, true, `${entry.label}: hull self-intersection / validation failure: ${val.reason}`);

      // Build Three.js car group & measure bounds + wheels + draw calls
      const car = createCarGroup(scene, mats, entry.color, entry.kind, entry.opts);
      const ud = car.userData as CarMeshUserData;
      assert.ok(ud.measuredBounds, `${entry.label}: missing measuredBounds`);
      assert.ok(
        ud.measuredBounds.maxDeltaPct <= 3.0,
        `${entry.label}: bounds error ${ud.measuredBounds.maxDeltaPct.toFixed(2)}% > 3% (table=${dim.length.toFixed(2)}x${dim.width.toFixed(2)}x${dim.height.toFixed(2)}, meas=${ud.measuredBounds.length.toFixed(2)}x${ud.measuredBounds.width.toFixed(2)}x${ud.measuredBounds.height.toFixed(2)})`,
      );
      assert.ok(ud.lodDrawCounts && ud.lodDrawCounts[0] <= 12, `${entry.label}: LOD0 calls=${ud.lodDrawCounts?.[0]} > 12`);

      // Wheel longitudinal/lateral centering & arch clearance
      assert.equal(ud.wheels.length, 4);
      const expFrontZ = 0.5 * dim.length - dim.frontOverhang;
      const expRearZ = -0.5 * dim.length + dim.rearOverhang;
      const expHalfTrack = dim.track * 0.5;
      for (let wi = 0; wi < 4; wi++) {
        const wPos = new THREE.Vector3();
        ud.wheels[wi].getWorldPosition(wPos);
        const isFront = wi % 2 === 1;
        const isRight = wi >= 2;
        const targetZ = isFront ? expFrontZ : expRearZ;
        const targetX = (isRight ? 1 : -1) * expHalfTrack;
        assert.ok(Math.abs(wPos.y - dim.wheelRadius) < 0.008, `${entry.label} wheel[${wi}] y=${wPos.y} vs radius=${dim.wheelRadius}`);
        assert.ok(Math.abs(wPos.z - targetZ) < 0.025, `${entry.label} wheel[${wi}] z=${wPos.z} vs target=${targetZ}`);
        assert.ok(Math.abs(wPos.x - targetX) < 0.025, `${entry.label} wheel[${wi}] x=${wPos.x} vs target=${targetX}`);
        assert.ok(
          Math.abs(wPos.x) + dim.tireWidth * 0.5 <= ud.measuredBounds.width * 0.5 + 0.035,
          `${entry.label} wheel[${wi}] protrudes past fender envelope`,
        );
      }

      // Check wheel-arch upper crown clearance inside lofted spec
      const tireTopY = dim.wheelRadius * 2;
      if (pack.spec.wheelArchTopY) {
        assert.ok(
          pack.spec.wheelArchTopY > tireTopY + 0.015,
          `${entry.label}: archTop=${pack.spec.wheelArchTopY.toFixed(3)} clips tireTop=${tireTopY.toFixed(3)}`,
        );
      }

      disposeCarGroup(scene, car, mats);
    }

    // 2. Hero LOD0 triangle budget check across low / medium / high tiers
    const heroCar = CARS[0];
    const expectedTriBounds: Record<'low' | 'medium' | 'high', [number, number]> = {
      low: [5500, 10500],
      medium: [12000, 18500],
      high: [20000, 29000],
    };
    for (const q of ['low', 'medium', 'high'] as const) {
      const car = createCarGroup(scene, mats, heroCar.color, 'player', {
        carId: heroCar.id,
        brandId: heroCar.manufacturer,
        silhouette: heroCar.silhouette,
        bodyScale: heroCar.bodyScale,
        quality: q,
      });
      const ud = car.userData as CarMeshUserData;
      const tris0 = ud.lodTris?.[0] ?? 0;
      const [lo, hi] = expectedTriBounds[q];
      assert.ok(tris0 >= lo && tris0 <= hi, `Hero ${q} LOD0 tris ${tris0} out of [${lo}, ${hi}]`);
      assert.ok(ud.lodDrawCounts![0] <= 12, `Hero ${q} LOD0 calls=${ud.lodDrawCounts![0]}`);
      disposeCarGroup(scene, car, mats);
    }

    // 3. Per-car profile differentiation checks (not just shared body-type cloning)
    const b4Shape = PLAYER_CAR_SHAPES['borealis-b4'];
    const stradaShape = PLAYER_CAR_SHAPES['borealis-strada'];
    const keiShape = PLAYER_CAR_SHAPES['tarmac-keir'];
    const gt400Shape = PLAYER_CAR_SHAPES['veloce-gt400'];
    assert.ok(b4Shape && stradaShape && keiShape && gt400Shape);

    const notchB4 = getLoftedHull('sedan', 'medium', 'hero', b4Shape);
    const estateStrada = getLoftedHull('hatch', 'medium', 'hero', stradaShape);
    const keiHatch = getLoftedHull('compact', 'medium', 'hero', keiShape);
    const exoticGt400 = getLoftedHull('exotic', 'medium', 'hero', gt400Shape);

    assert.ok(
      estateStrada.spec.canopy[1].z < notchB4.spec.canopy[1].z - 0.08,
      `Estate rear roof edge (${estateStrada.spec.canopy[1].z}) should stretch much farther back than notchback (${notchB4.spec.canopy[1].z})`,
    );
    assert.ok(
      exoticGt400.spec.canopy[0].baseY < keiHatch.spec.canopy[0].baseY - 0.15,
      `Exotic cowling (${exoticGt400.spec.canopy[0].baseY.toFixed(3)}) must sit clearly lower in metres than upright kei hatch (${keiHatch.spec.canopy[0].baseY.toFixed(3)})`,
    );
    assert.ok(
      exoticGt400.spec.canopy[2].roofY < keiHatch.spec.canopy[2].roofY - 0.35,
      'Exotic roof peak must sit well below upright kei hatch roof',
    );
  } finally {
    if (!prevDoc) delete gAny.document;
  }
});

test('Phase 0 Task 1: per-car build isolation, unique upgrade marker scoping, and rc3 legacy migration', () => {
  const save = createDefaultSave();
  save.own[24] = 1;

  // Upgrade & paint car 0 (Valken RS-3)
  const build0 = cloneCarBuild(getCarBuild(save, 0));
  build0.up = [3, 2, 1, 4];
  build0.pc = 5;
  build0.wc = 2;
  build0.ug = 1;
  build0.tuning = { rideHeight: -2, aero: 1, nitrousMix: 2 };
  build0.visuals.bodyKit = 2;
  build0.visuals.spoiler = 1;
  save.carBuilds[CARS[0].id] = build0;

  // Switching to car 24 keeps it completely stock
  save.sel = 24;
  const build24 = getCarBuild(save);
  assert.deepEqual(build24.up, [0, 0, 0, 0]);
  assert.equal(build24.pc, -1);
  assert.equal(build24.wc, 0);
  assert.equal(build24.visuals.bodyKit, 0);
  assert.equal(computeCarStats(save).paintHex, CARS[24].color);

  // Unique performance marker applies only to the active car (24), leaving car 0 untouched
  const picker = generateBlacklistMarkers(0, save);
  const upgradeIdx = picker.cards.findIndex((c) => c.kind === 'upgrade');
  assert.ok(upgradeIdx >= 0);
  const afterMarker = applyPickedMarker(picker, upgradeIdx, save).updatedSave;
  assert.deepEqual(getCarBuild(afterMarker, 24).up, [1, 0, 0, 0]);
  assert.deepEqual(getCarBuild(afterMarker, 0).up, [3, 2, 1, 4]);

  // Legacy rc3 save migration copies global build onto selected car and preserves explicit flags & progress
  const legacyRc3 = normalizeSaveState({
    cash: 42500,
    own: [1, 1, 1],
    sel: 2,
    bl: [3, 1],
    up: [4, 3, 2, 1],
    pc: 6,
    wc: 4,
    ug: 2,
    tuning: { rideHeight: -1, aero: 2, nitrousMix: -1 },
    visuals: { bodyKit: 3, spoiler: 2, hood: 1, roofScoop: 1, rimColor: 3, tint: 2, vinyl: 1, decal: 2, gaugeStyle: 1 },
    openWorld: false,
    openGarage: false,
    prologueDone: true,
  });
  assert.equal(legacyRc3.version, SAVE_VERSION);
  assert.equal(legacyRc3.cash, 42500);
  assert.equal(legacyRc3.bl[0], 3);
  assert.equal(legacyRc3.bl[1], 1);
  assert.equal(legacyRc3.openWorld, false);
  assert.equal(legacyRc3.openGarage, false);
  assert.equal(legacyRc3.modeChosen, true);
  assert.deepEqual(getCarBuild(legacyRc3, 2).up, [4, 3, 2, 1]);
  assert.equal(getCarBuild(legacyRc3, 2).pc, 6);
  assert.equal(getCarBuild(legacyRc3, 2).wc, 4);
  assert.equal(getCarBuild(legacyRc3, 2).ug, 2);
  assert.deepEqual(getCarBuild(legacyRc3, 2).tuning, { rideHeight: -1, aero: 2, nitrousMix: -1 });
  assert.equal(getCarBuild(legacyRc3, 2).visuals.bodyKit, 3);
  // Other cars start stock
  assert.deepEqual(getCarBuild(legacyRc3, 0).up, [0, 0, 0, 0]);
  assert.equal(getCarBuild(legacyRc3, 0).pc, -1);
  assert.deepEqual(getCarBuild(legacyRc3, 1).up, [0, 0, 0, 0]);
});

test('Phase 0 Task 2: fresh Career defaults and Act I Rustwater route accessibility', () => {
  const fresh = createDefaultSave();
  assert.equal(fresh.sel, 0);
  assert.equal(CARS[fresh.sel].id, 'valken-rs3');
  assert.equal(fresh.cash, 0);
  assert.equal(getUnlockedBoroughCount(fresh), 1);
  assert.equal(isRivalChallengeReady(fresh, 0), true);
  assert.equal(fresh.openWorld, false);
  assert.equal(fresh.openGarage, false);
  assert.equal(fresh.modeChosen, false);

  // Act I Rustwater routes stay within Borough 0 bounds (z >= -630, z < 1134, x <= 210)
  for (const id of ['route-rustwater-steel', 'route-airport-runway', 'route-drag-strip-5km']) {
    const rt = NAMED_ROUTES.find((r) => r.id === id);
    assert.ok(rt, `Missing route ${id}`);
    for (const [wx, wz] of rt.waypoints) {
      assert.equal(boroughAt(wx, wz), 0, `${id} waypoint [${wx}, ${wz}] escapes Rustwater Docks`);
    }
  }

  assert.equal(pickNamedRouteForMode('circuit', 1).id, 'route-rustwater-steel');
  assert.equal(pickNamedRouteForMode('sprint', 1).id, 'route-airport-runway');
  assert.equal(pickNamedRouteForMode('drag', 1).id, 'route-drag-strip-5km');
  assert.equal(pickNamedRouteForMode('drift', 1).id, 'route-rustwater-drift');
});

test('Phase 0 Task 3: spike strip partial width leaves clear drivable gap on either side', () => {
  const gapPos = computeSpikeStripLayout(true);
  assert.ok(gapPos.stripWidth < 22);
  assert.ok(gapPos.gapWidth >= 8);
  assert.ok(gapPos.centerOffset < 0);
  // Steering to the open side (+7.5m lateral) clears halfHitSpan centered at centerOffset
  assert.ok(Math.abs(7.5 - gapPos.centerOffset) > gapPos.halfHitSpan);
  // Driving straight into the strip center hits it
  assert.ok(Math.abs(gapPos.centerOffset - gapPos.centerOffset) < gapPos.halfHitSpan);

  const gapNeg = computeSpikeStripLayout(false);
  assert.ok(gapNeg.centerOffset > 0);
  assert.ok(Math.abs(-7.5 - gapNeg.centerOffset) > gapNeg.halfHitSpan);
});

test('Phase 0 Task 4: speedtrap ranks entrants by cumulative trap speed across cameras', () => {
  const ranked = rankSpeedtrapEntrants([
    { id: 'player', name: 'Player', trapSpeedsKmh: [180, 195, 210], isPlayer: true }, // 585
    { id: 'r0', name: 'Vex', trapSpeedsKmh: [200, 205, 200] }, // 605
    { id: 'r1', name: 'Kira', trapSpeedsKmh: [170, 175, 180] }, // 525
    { id: 'r2', name: 'Dante', trapSpeedsKmh: [240, 240, 240], out: true },
  ]);
  assert.equal(ranked[0].name, 'Vex');
  assert.equal(ranked[0].pos, 1);
  assert.equal(ranked[1].isPlayer, true);
  assert.equal(ranked[1].pos, 2);
  assert.equal(Math.round(ranked[1].cumulativeKmh), 585);
  assert.equal(ranked[2].name, 'Kira');
  assert.equal(ranked[2].pos, 3);
  assert.equal(ranked[3].name, 'Dante');
  assert.equal(ranked[3].out, true);
  assert.equal(ranked[3].pos, 4);
});

test('Phase 0 Task 5: drift scoring formula, chain multiplier, drift section 2x, medals, and Rustwater drift route', () => {
  const noDrift = computeDriftStep({ fwdVel: 18, latVel: 2, dt: 0.1, chainSec: 0 });
  assert.equal(noDrift.isDrifting, false);
  assert.equal(noDrift.pointsDelta, 0);

  const step1 = computeDriftStep({ fwdVel: 36, latVel: 12, dt: 0.5, chainSec: 0, inDriftSection: false });
  assert.equal(step1.isDrifting, true);
  assert.equal(step1.chainMultiplier, 1);
  assert.ok(step1.slipAngleRad > 0.25);
  assert.ok(step1.pointsDelta > 0);

  // Holding chain longer increases multiplier; drift section doubles it
  const stepChainedZone = computeDriftStep({
    fwdVel: 36,
    latVel: 12,
    dt: 0.5,
    chainSec: 3.1,
    inDriftSection: true,
  });
  assert.equal(stepChainedZone.chainMultiplier, 6); // 3x chain * 2x section
  assert.ok(stepChainedZone.pointsDelta >= step1.pointsDelta * 5);

  // Medal evaluation
  const targets = computeDriftMedalTargets(6.0, 1.0, null);
  assert.ok(targets.gold > targets.silver && targets.silver > targets.bronze);
  assert.deepEqual(evaluateDriftResult(targets.gold, targets), { medal: 'Gold', place: 1, won: true });
  assert.deepEqual(evaluateDriftResult(targets.silver, targets), { medal: 'Silver', place: 2, won: false });
  assert.deepEqual(evaluateDriftResult(targets.bronze, targets), { medal: 'Bronze', place: 3, won: false });
  assert.deepEqual(evaluateDriftResult(targets.bronze - 1, targets), { medal: 'None', place: 4, won: false });

  // Drift challenge generator includes drift events and Rustwater drift route stays in borough 0
  assert.ok(CHALLENGES.some((c) => c.category === 'drift'));
  const rustDrift = NAMED_ROUTES.find((r) => r.id === 'route-rustwater-drift');
  assert.ok(rustDrift);
  for (const [wx, wz] of rustDrift.waypoints) {
    assert.equal(boroughAt(wx, wz), 0, `Rustwater drift waypoint [${wx}, ${wz}] escapes borough 0`);
  }
});

test('Phase 0 Task 6: per-car underglow resolves from UNDERGLOW_SWATCHES without bleeding to other cars', () => {
  const save = createDefaultSave();
  save.own[1] = 1;
  const carA = CARS[0].id;
  const carB = CARS[1].id;
  save.carBuilds[carA] = { ...cloneCarBuild(getCarBuild(save)), ug: 2 };
  save.sel = 0;
  assert.equal(computeCarStats(save).underglowHex, UNDERGLOW_SWATCHES[2]);
  save.sel = 1;
  assert.equal(computeCarStats(save).underglowHex, UNDERGLOW_SWATCHES[0]);
  assert.ok(save.carBuilds[carB]?.ug === undefined || save.carBuilds[carB].ug === 0);
});

test('Phase 0 Task 7: drag lane offsets stay symmetric and sustained redline blows the engine', () => {
  assert.equal(DRAG_LANE_OFFSETS.length, 2);
  assert.ok(DRAG_LANE_OFFSETS[0] < 0 && DRAG_LANE_OFFSETS[1] > 0);

  let timer = 0;
  let blown = false;
  for (let i = 0; i < 20; i++) {
    const step = stepDragRedlineTimer(true, timer, 0.1, DRAG_BLOWUP_LIMIT_SEC);
    timer = step.nextSec;
    blown = step.blown;
  }
  assert.equal(blown, false);
  // Stepping past limit blows engine
  const blowStep = stepDragRedlineTimer(true, timer, 0.5, DRAG_BLOWUP_LIMIT_SEC);
  assert.equal(blowStep.blown, true);
  assert.equal(blowStep.ratio, 1);

  // Lifting / shifting cools down timer
  const cool = stepDragRedlineTimer(false, 1.5, 0.5, DRAG_BLOWUP_LIMIT_SEC);
  assert.ok(cool.nextSec < 1.5);
  assert.equal(cool.blown, false);
});

test('Phase 1 Task 1: separate settings store, 5-camera cycle, look-back, body hiding, and scissor mirror viewport', () => {
  assert.equal(SETTINGS_STORAGE_KEY, 'rc_settings_v1');
  const def = createDefaultSettings();
  assert.deepEqual(def, {
    cameraView: 'near',
    transmission: 'auto',
    keyBindings: DEFAULT_KEY_BINDINGS,
    qualityPreset: 'medium',
    renderScale: 1,
    exposure: 1,
    aaMode: 'auto',
    postFx: { ...GRAPHICS_PRESET_SPECS.medium.postFx },
  });

  // Normalization rejects invalid values safely and keeps valid persisted preferences
  assert.deepEqual(normalizeSettings({ cameraView: 'invalid', transmission: 'manual' }), {
    ...def,
    cameraView: 'near',
    transmission: 'manual',
  });
  assert.deepEqual(normalizeSettings({ cameraView: 'cockpit', transmission: 'bad' }), {
    ...def,
    cameraView: 'cockpit',
    transmission: 'auto',
  });

  // Cycle order visits all 5 views and wraps back to 'near'
  let cur = def.cameraView;
  const visited: string[] = [cur];
  for (let i = 0; i < CAMERA_VIEW_ORDER.length - 1; i++) {
    cur = cycleCameraView(cur);
    visited.push(cur);
  }
  assert.deepEqual(visited, ['near', 'far', 'hood', 'bumper', 'cockpit']);
  assert.equal(cycleCameraView(cur), 'near');

  // View profiles hide blocking parts in hood/bumper/cockpit and expose cockpit rig only in cockpit
  const nearP = computeCameraProfile('near', false, 0.5, false);
  const farP = computeCameraProfile('far', false, 0.5, false);
  const hoodP = computeCameraProfile('hood', false, 0.5, false);
  const bumperP = computeCameraProfile('bumper', false, 0.5, false);
  const cockpitP = computeCameraProfile('cockpit', false, 0.5, false);
  assert.ok(farP.forwardOffset < nearP.forwardOffset);
  assert.equal(nearP.hideChassis, 'none');
  assert.equal(hoodP.hideChassis, 'canopy');
  assert.equal(bumperP.hideChassis, 'full');
  assert.equal(cockpitP.hideChassis, 'full');
  assert.equal(cockpitP.showCockpit, true);

  // Look-back flips lookForward behind car and disables cockpit rig overlay
  const backP = computeCameraProfile('cockpit', true, 0.5, false);
  assert.ok(backP.lookForward < 0);
  assert.equal(backP.showCockpit, false);
  assert.equal(backP.hideChassis, 'full');

  // Scissor mirror viewport computes centered top-edge coordinates (y=0 bottom GL convention) without allocation
  const scratch = { x: 0, y: 0, w: 0, h: 0 };
  const ret = computeMirrorViewport(1440, 900, scratch);
  assert.equal(ret, scratch);
  assert.ok(scratch.w >= 176 && scratch.w <= 340);
  assert.equal(scratch.x, Math.round((1440 - scratch.w) * 0.5));
  assert.ok(scratch.y + scratch.h < 900 && scratch.y > 700);
});

test('Phase 1 Task 2: manual transmission uses E/F shift gears with rev limiter, shift hints, and keeps saves untouched', () => {
  const low = computeManualTransmission(4, 1, true, false, 0);
  assert.equal(low.gear, 1);
  assert.equal(low.revLimiterActive, false);
  assert.equal(low.shiftHint, null);
  assert.ok(low.torqueMult > 0.7);

  // Gear 1 ceiling is 24 m/s -> 21.5 m/s triggers 'up' shift prompt in perfect shift band
  const sweet = computeManualTransmission(21.5, 1, true, false, 0);
  assert.equal(sweet.revLimiterActive, false);
  assert.equal(sweet.shiftHint, 'up');

  // Hitting ceiling engages rev limiter (cuts torque, prompts upshift)
  const limiter = computeManualTransmission(24.5, 1, true, false, 0);
  assert.equal(limiter.revLimiterActive, true);
  assert.equal(limiter.torqueMult, 0);
  assert.equal(limiter.shiftHint, 'up');

  // Bogging in high gear at low speed prompts downshift
  const bog = computeManualTransmission(12, 4, true, false, 0);
  assert.equal(bog.shiftHint, 'down');

  // Existing SaveState defaults contain no transmission/camera setting pollution
  const save = createDefaultSave() as unknown as Record<string, unknown>;
  assert.equal('transmission' in save, false);
  assert.equal('cameraView' in save, false);
});

test('Phase 1 Task 3: photo mode filter CSS formatting, preset clamps, and save isolation', () => {
  const natural = PHOTO_FILTER_PRESETS.none;
  assert.equal(
    buildPhotoFilterCss({
      saturation: natural.saturation,
      contrast: natural.contrast,
      warmth: natural.warmth,
    }),
    'saturate(1.00) contrast(1.00)',
  );

  const noirCss = buildPhotoFilterCss(PHOTO_FILTER_PRESETS.noir);
  assert.ok(noirCss.includes('saturate(0.10)'));
  assert.ok(noirCss.includes('contrast(1.32)'));

  const warmCss = buildPhotoFilterCss({ saturation: 1.25, contrast: 1.1, warmth: 0.6 });
  assert.ok(warmCss.includes('sepia('));
  assert.ok(warmCss.includes('saturate('));

  const coolCss = buildPhotoFilterCss({ saturation: 1.1, contrast: 1.05, warmth: -0.7 });
  assert.ok(coolCss.includes('hue-rotate('));

  const save = createDefaultSave() as unknown as Record<string, unknown>;
  assert.equal('photoMode' in save, false);
  assert.equal('photoFilter' in save, false);
});

test('Phase 1 Task 4: key rebinding defaults are conflict-free, support swap detection, normalize safely, and format labels', () => {
  // All default bindings must be unique across all actions
  const seen = new Set<string>();
  for (const meta of KEY_ACTION_META) {
    const key = DEFAULT_KEY_BINDINGS[meta.id];
    assert.ok(key && key.length > 0, `Missing default key for ${meta.id}`);
    assert.equal(seen.has(key), false, `Duplicate default key "${key}" for ${meta.id}`);
    seen.add(key);
  }
  assert.equal(seen.size, KEY_ACTION_META.length);

  // Conflict detection finds garage bound to 'g'
  assert.equal(detectKeyConflict(DEFAULT_KEY_BINDINGS, 'nitro', 'g'), 'garage');
  assert.equal(detectKeyConflict(DEFAULT_KEY_BINDINGS, 'nitro', 'z'), null);
  assert.equal(detectKeyConflict(DEFAULT_KEY_BINDINGS, 'nitro', ' '), null);

  // Rebind to unused key succeeds directly
  const free = applyKeyRebind(DEFAULT_KEY_BINDINGS, 'nitro', 'z', false);
  assert.equal(free.applied, true);
  assert.equal(free.conflictAction, null);
  assert.equal(free.bindings.nitro, 'z');

  // Rebind to occupied key warns without swap when swapOnConflict=false
  const warn = applyKeyRebind(DEFAULT_KEY_BINDINGS, 'nitro', 'g', false);
  assert.equal(warn.applied, false);
  assert.equal(warn.conflictAction, 'garage');
  assert.equal(warn.bindings.nitro, ' ');
  assert.equal(warn.bindings.garage, 'g');

  // Rebind with swapOnConflict=true exchanges both keys cleanly
  const swapped = applyKeyRebind(DEFAULT_KEY_BINDINGS, 'nitro', 'g', true);
  assert.equal(swapped.applied, true);
  assert.equal(swapped.conflictAction, 'garage');
  assert.equal(swapped.bindings.nitro, 'g');
  assert.equal(swapped.bindings.garage, ' ');

  // Partial custom bindings cannot collide with defaults after normalization
  const partial = normalizeKeyBindings({ nitro: 'g', invalid: 123, photoMode: 'Escape' });
  const partialValues = Object.values(partial);
  assert.equal(partial.nitro, 'g');
  assert.equal(new Set(partialValues).size, KEY_ACTION_META.length);

  // Label formatting
  assert.equal(formatKeyLabel(' '), 'Space');
  assert.equal(formatKeyLabel('tab'), 'Tab');
  assert.equal(formatKeyLabel('h'), 'H');
});

test('Phase 1 Task 5: HSV/RGB conversion, paint finish specs, clamped rim sizes, and per-car v3 migration', () => {
  // RGB <-> Hex <-> HSV round-trips
  assert.equal(rgbToHex(255, 122, 26), 0xff7a1a);
  assert.deepEqual(hexToRgb(0xff7a1a), { r: 255, g: 122, b: 26 });
  const hsv = hexToHsv(0xff7a1a);
  const roundTrip = hexToRgb(hsvToHex(hsv.h, hsv.s, hsv.v));
  assert.ok(Math.abs(roundTrip.r - 255) <= 2);
  assert.ok(Math.abs(roundTrip.g - 122) <= 2);
  assert.ok(Math.abs(roundTrip.b - 26) <= 2);

  // Paint finishes all define valid physical material parameters
  assert.deepEqual([...PAINT_FINISH_ORDER], ['gloss', 'matte', 'metallic', 'pearlescent', 'chrome']);
  for (const finish of PAINT_FINISH_ORDER) {
    const spec = PAINT_FINISH_SPECS[finish];
    assert.ok(spec.metalness >= 0 && spec.metalness <= 1);
    assert.ok(spec.roughness >= 0 && spec.roughness <= 1);
    assert.ok(spec.clearcoat >= 0 && spec.clearcoat <= 1);
    assert.ok(spec.iridescence >= 0 && spec.iridescence <= 1);
  }
  assert.ok(PAINT_FINISH_SPECS.chrome.metalness > PAINT_FINISH_SPECS.matte.metalness);
  assert.ok(PAINT_FINISH_SPECS.pearlescent.iridescence > 0.5);

  // Rim size clamps sensibly inside tire sidewall across compact & SUV wheels
  assert.deepEqual([...RIM_SIZE_OPTIONS], [17, 18, 19, 20]);
  const r17 = computeClampedRimRadius(0.32, 0.21, 17);
  const r18 = computeClampedRimRadius(0.32, 0.21, 18);
  const r19 = computeClampedRimRadius(0.32, 0.21, 19);
  const r20 = computeClampedRimRadius(0.32, 0.21, 20);
  assert.ok(r17 < r18 && r18 < r19 && r19 < r20);
  assert.ok(r20 <= 0.32 - 0.038 + 1e-9);
  const compactMax = computeClampedRimRadius(0.24, 0.2, 20);
  assert.ok(compactMax <= 0.24 - 0.038 + 1e-9);

  // v2 -> v3 save migration maps legacy pc swatch index to paintColor, defaults finish & rim size
  assert.equal(SAVE_VERSION, 3);
  const legacyV2 = createDefaultSave();
  const selCar = CARS[legacyV2.sel];
  legacyV2.version = 2;
  const legacyBuild = {
    ...legacyV2.carBuilds[selCar.id],
    pc: 3,
    paintFinish: undefined,
    visuals: {
      ...(legacyV2.carBuilds[selCar.id]?.visuals ?? {}),
      rimSizeIn: undefined,
    },
  } as Record<string, unknown>;
  delete legacyBuild.paintColor;
  (legacyV2.carBuilds as Record<string, unknown>)[selCar.id] = legacyBuild;
  const migrated = normalizeSaveState(legacyV2);
  const build = getCarBuild(migrated);
  assert.equal(migrated.version, 3);
  assert.equal(build.paintColor, PAINT_SWATCHES[3]);
  assert.equal(build.paintFinish, 'gloss');
  assert.equal(build.visuals.rimSizeIn, 18);

  // Per-car isolation holds for custom paint, finish & rim size
  build.paintColor = 0x11cc88;
  build.paintFinish = 'chrome';
  build.visuals.rimSizeIn = 20;
  const otherIdx = (legacyV2.sel + 1) % CARS.length;
  const otherBuild = getCarBuild(migrated, otherIdx);
  assert.equal(otherBuild.paintColor, null);
  assert.equal(otherBuild.paintFinish, 'gloss');
  assert.equal(otherBuild.visuals.rimSizeIn, 18);
});

test('Task V1 & V2: 4-tier graphics presets, render scale/exposure clamping, AA fallback, mirror gating, anisotropy & radial blur', () => {
  assert.deepEqual([...QUALITY_PRESET_ORDER], ['low', 'medium', 'high', 'ultra']);

  // Mirror is strictly off on Low AND Medium, on for High & Ultra (Task V2)
  assert.equal(isMirrorEnabledForPreset('low'), false);
  assert.equal(isMirrorEnabledForPreset('medium'), false);
  assert.equal(isMirrorEnabledForPreset('high'), true);
  assert.equal(isMirrorEnabledForPreset('ultra'), true);

  // Shadow map scaling across presets
  assert.equal(GRAPHICS_PRESET_SPECS.low.shadowMapSize, 0);
  assert.equal(GRAPHICS_PRESET_SPECS.medium.shadowMapSize, 1024);
  assert.equal(GRAPHICS_PRESET_SPECS.high.shadowMapSize, 2048);
  assert.equal(GRAPHICS_PRESET_SPECS.ultra.shadowMapSize, 4096);

  // Render scale (75%-150%) and exposure (0.6-1.6) clamping
  assert.equal(clampRenderScale(0.2), 0.75);
  assert.equal(clampRenderScale(2.5), 1.5);
  assert.equal(clampRenderScale(1.23), 1.25);
  assert.equal(clampRenderScale(NaN, 1.0), 1.0);
  assert.equal(clampExposure(0.1), 0.6);
  assert.equal(clampExposure(3.0), 1.6);
  assert.equal(clampExposure(1.12), 1.1);

  // AA resolution with MSAA fallback to SMAA when WebGL2 MSAA unavailable
  assert.equal(resolveAaMode('auto', 'low', true), 'none');
  assert.equal(resolveAaMode('auto', 'medium', true), 'smaa');
  assert.equal(resolveAaMode('auto', 'high', true), 'msaa4');
  assert.equal(resolveAaMode('auto', 'high', false), 'smaa');
  assert.equal(resolveAaMode('msaa4', 'medium', false), 'smaa');

  // Anisotropy uses hardware max on Medium/High/Ultra and caps at 4 on Low
  assert.equal(resolveTextureAnisotropy(16, 'low'), 4);
  assert.equal(resolveTextureAnisotropy(16, 'medium'), 16);
  assert.equal(resolveTextureAnisotropy(16, 'high'), 16);
  assert.equal(resolveTextureAnisotropy(16, 'ultra'), 16);

  // Radial speed blur is zero at low speed/rest or disabled, ramps with speed & nitrous
  assert.equal(computeSpeedRadialBlur(0, false, true), 0);
  assert.equal(computeSpeedRadialBlur(0.5, false, true), 0);
  assert.equal(computeSpeedRadialBlur(1.0, true, false), 0);
  const fastBlur = computeSpeedRadialBlur(1.0, false, true);
  const nitroBlur = computeSpeedRadialBlur(1.0, true, true);
  assert.ok(fastBlur > 0.1 && fastBlur < nitroBlur);
  assert.ok(nitroBlur <= 1.0);

  // Applying a preset updates settings store fields without touching key bindings / camera
  const base = createDefaultSettings();
  const customized = { ...base, cameraView: 'cockpit' as const, exposure: 1.25 };
  const ultra = applyGraphicsPresetToSettings(customized, 'ultra');
  assert.equal(ultra.qualityPreset, 'ultra');
  assert.equal(ultra.renderScale, 1.25);
  assert.equal(ultra.exposure, 1.25);
  assert.equal(ultra.cameraView, 'cockpit');
  assert.equal(ultra.postFx.enabled, true);
  assert.equal(ultra.postFx.bloom, true);
  assert.equal(ultra.postFx.filmGrain, true);

  const low = applyGraphicsPresetToSettings(ultra, 'low');
  assert.equal(low.qualityPreset, 'low');
  assert.equal(low.renderScale, 0.85);
  assert.equal(low.postFx.enabled, false);
  assert.equal(low.postFx.bloom, false);

  // Settings normalize cleanly from malformed storage
  const norm = normalizeSaveState(createDefaultSave());
  assert.equal(norm.qualityPreset, 'medium');
  assert.equal(SETTINGS_STORAGE_KEY, 'rc_settings_v1');
  const normUltraSave = normalizeSaveState({ ...createDefaultSave(), qualityPreset: 'ultra' });
  assert.equal(normUltraSave.qualityPreset, 'ultra');
});

test('Task V3 & V4: PMREM probe cadence, asset manifest normalization/progress, and valid test .glb', () => {
  // V3: PMREM sky probe refresh interval scales with preset
  assert.equal(getEnvRefreshIntervalSec('low'), 0);
  assert.equal(getEnvRefreshIntervalSec('medium'), 5.0);
  assert.equal(getEnvRefreshIntervalSec('high'), 3.5);
  assert.equal(getEnvRefreshIntervalSec('ultra'), 2.0);

  // V4: manifest normalization handles malformed input and preserves decoder config
  const emptyManifest = normalizeAssetManifest(null);
  assert.equal(emptyManifest.version, 1);
  assert.equal(emptyManifest.basePath, './assets/');
  assert.equal(emptyManifest.decoders.meshopt, true);
  assert.equal(emptyManifest.assets.length, 0);

  const rawManifest = JSON.parse(readFileSync(join(process.cwd(), 'public/assets/manifest.json'), 'utf8'));
  const manifest = normalizeAssetManifest(rawManifest);
  assert.equal(manifest.version, 1);
  assert.equal(manifest.basePath, './assets/');
  assert.ok(manifest.assets.length >= 1);
  const beacon = manifest.assets.find((a) => a.id === 'test_prop_beacon');
  assert.ok(beacon, 'Expected test_prop_beacon entry in manifest');
  assert.equal(beacon.kind, 'glb');

  // Relative URL resolution works both for browser HTTP and Electron file://
  assert.equal(resolveAssetUrl('./assets/', 'test-prop.glb'), './assets/test-prop.glb');
  assert.equal(resolveAssetUrl('./assets', './props/cone.glb'), './assets/props/cone.glb');
  assert.equal(resolveAssetUrl('./assets/', 'https://example.com/a.glb'), 'https://example.com/a.glb');

  // Weighted progress calculation clamps cleanly
  assert.equal(computeWeightedAssetProgress([], {}), 1);
  const weighted = [
    { id: 'a', url: 'a.glb', kind: 'glb' as const, compression: 'none' as const, weight: 1, optional: false },
    { id: 'b', url: 'b.glb', kind: 'glb' as const, compression: 'meshopt' as const, weight: 3, optional: false },
  ];
  assert.equal(computeWeightedAssetProgress(weighted, { a: 1, b: 0 }), 0.25);
  assert.equal(computeWeightedAssetProgress(weighted, { a: 1, b: 2 }), 1);
  assert.equal(computeWeightedAssetProgress(weighted, { a: -1, b: 0.5 }), 0.375);

  // Actual test-prop.glb file has valid glTF 2.0 binary header and matching byte length
  const glbPath = join(process.cwd(), 'public/assets', beacon.url);
  const glbBuf = readFileSync(glbPath);
  assert.equal(glbBuf.toString('ascii', 0, 4), 'glTF');
  assert.equal(glbBuf.readUInt32LE(4), 2);
  assert.equal(glbBuf.readUInt32LE(8), glbBuf.length);
  assert.ok(glbBuf.length > 200);
});

test('Task V5: world PBR descriptors, KTX2 swap URLs, shadow configs, horizon haze, sun glare & building detail budget', () => {
  const expectedIds = [
    'asphalt',
    'sidewalk',
    'curb',
    'grass',
    'facade_glass',
    'facade_brick',
    'facade_industrial',
    'facade_limestone',
  ] as const;

  for (const id of expectedIds) {
    const desc = WORLD_SURFACE_DESCRIPTORS[id];
    assert.ok(desc, `Missing descriptor for ${id}`);
    assert.ok(desc.tileMeters > 0);
    assert.ok(desc.normalScale > 0);
    assert.ok(desc.roughness >= 0 && desc.roughness <= 1);
    assert.ok(desc.metalness >= 0 && desc.metalness <= 1);
    const urls = resolveExternalSurfaceUrls('./assets', id);
    assert.match(urls.albedo ?? '', /\.ktx2$/);
    assert.match(urls.normal ?? '', /\.ktx2$/);
    assert.match(urls.roughness ?? '', /\.ktx2$/);
  }

  // Soft & higher-res shadows on High / Ultra with building shadow casting
  const shLow = getShadowPresetConfig('low');
  const shMed = getShadowPresetConfig('medium');
  const shHigh = getShadowPresetConfig('high');
  const shUltra = getShadowPresetConfig('ultra');
  assert.equal(shLow.mapSize, 0);
  assert.equal(shMed.mapSize, 1024);
  assert.equal(shMed.castBuildings, false);
  assert.equal(shHigh.mapSize, 2048);
  assert.equal(shHigh.softPcf, true);
  assert.equal(shHigh.castBuildings, true);
  assert.equal(shUltra.mapSize, 4096);
  assert.ok(shUltra.radius > shHigh.radius && shHigh.radius > shMed.radius);

  // Sun glare gated strictly to High / Ultra and responds to view angle, elevation & night
  assert.equal(getSunGlareStrength('low'), 0);
  assert.equal(getSunGlareStrength('medium'), 0);
  assert.ok(getSunGlareStrength('high') > 0);
  assert.ok(getSunGlareStrength('ultra') > getSunGlareStrength('high'));
  assert.equal(computeSunGlareFactor(-0.5, 0.25, 0, 0.42), 0); // facing away
  assert.equal(computeSunGlareFactor(0.95, 0.25, 0.98, 0.42), 0); // midnight
  assert.equal(computeSunGlareFactor(0.95, -0.2, 0.2, 0.42), 0); // sun below horizon
  const lowSunGlare = computeSunGlareFactor(0.98, 0.16, 0.1, 0.42);
  const noonGlare = computeSunGlareFactor(0.98, 0.92, 0.0, 0.42);
  assert.ok(lowSunGlare > 0.2);
  assert.ok(lowSunGlare > noonGlare * 0.8);

  // Horizon haze strengthens at sunset and scales up on higher presets
  assert.ok(
    getHorizonHazeStrength('high', 1.0, 0.2) > getHorizonHazeStrength('low', 1.0, 0.2),
  );
  assert.ok(
    getHorizonHazeStrength('medium', 1.0, 0.1) > getHorizonHazeStrength('medium', 0.0, 0.1),
  );
  assert.ok(
    getHorizonHazeStrength('high', 0.0, 1.0) < getHorizonHazeStrength('high', 0.5, 0.0),
  );

  // Architectural building details gated off on Low, on for Medium+
  assert.deepEqual(getBuildingDetailBudget('low'), {
    showHvac: false,
    showAwnings: false,
    showBladeSigns: false,
  });
  assert.deepEqual(getBuildingDetailBudget('high'), {
    showHvac: true,
    showAwnings: true,
    showBladeSigns: true,
  });
  // Keep glass curtain-wall metalness moderate so shaded daytime faces don't collapse to black
  assert.ok(WORLD_SURFACE_DESCRIPTORS.facade_glass.metalness < 0.35);
});

test('Task V6: save JSON export/import keeps format, validates inputs, migrates legacy saves, and formats Electron path', () => {
  const fresh = createDefaultSave();
  fresh.playerName = 'VanceRunner';
  fresh.cash = 42500;
  fresh.eventsWon = 9;
  fresh.own[1] = 1;
  fresh.bl[0] = 1;

  // Export preserves exact SaveState format with top-level version field
  const json = exportSaveToJson(fresh);
  const parsed = JSON.parse(json) as Record<string, unknown>;
  assert.equal(parsed.version, SAVE_VERSION);
  assert.equal(parsed.cash, 42500);
  assert.equal(parsed.playerName, 'VanceRunner');

  // Round-trip import succeeds without migration
  const roundTrip = validateAndMigrateImportedSave(json);
  assert.equal(roundTrip.ok, true);
  if (roundTrip.ok) {
    assert.equal(roundTrip.migrated, false);
    assert.equal(roundTrip.sourceVersion, SAVE_VERSION);
    assert.equal(roundTrip.summary.cash, 42500);
    assert.equal(roundTrip.summary.ownedCars, 2);
    assert.equal(roundTrip.summary.blacklistDefeated, 1);
    assert.equal(roundTrip.save.eventsWon, 9);
  }

  // Legacy v1 (rc3-style) import validates and runs existing migration onto selected car
  const legacyV1 = JSON.stringify({
    cash: 15000,
    own: [1, 1],
    sel: 0,
    bl: [1, 0],
    up: [2, 1, 0, 1, 2],
    pc: 3,
  });
  const legacyRes = validateAndMigrateImportedSave(legacyV1);
  assert.equal(legacyRes.ok, true);
  if (legacyRes.ok) {
    assert.equal(legacyRes.migrated, true);
    assert.equal(legacyRes.sourceVersion, 1);
    assert.equal(legacyRes.save.version, SAVE_VERSION);
    assert.equal(legacyRes.save.cash, 15000);
    assert.ok(legacyRes.save.carBuilds[CARS[0].id]);
    assert.equal(legacyRes.save.carBuilds[CARS[0].id].pc, 3);
    assert.equal(legacyRes.save.own.length, CARS.length);
  }

  // Invalid / unrelated / future version saves are rejected cleanly
  assert.equal(validateAndMigrateImportedSave('').ok, false);
  assert.equal(validateAndMigrateImportedSave('{not-json').ok, false);
  assert.equal(validateAndMigrateImportedSave('[]').ok, false);
  assert.equal(validateAndMigrateImportedSave('{"foo":"bar"}').ok, false);
  assert.equal(validateAndMigrateImportedSave('{"version":3}').ok, false);
  assert.equal(validateAndMigrateImportedSave('{"version":99,"cash":100}').ok, false);
  assert.equal(validateAndMigrateImportedSave('{"version":3,"cash":-50}').ok, false);
  assert.equal(validateAndMigrateImportedSave('{"version":3,"cash":10,"own":"bad"}').ok, false);
  assert.equal(validateAndMigrateImportedSave('{"version":3,"cash":10,"carBuilds":[]}').ok, false);

  // Export filename sanitization & Electron app-data save path formatting (Windows & POSIX)
  assert.equal(getExportSaveFilename('Ace Driver!'), 'redline-city-save-ace-driver.json');
  assert.equal(
    formatDesktopSaveFilePath('C:\\Users\\Alice\\AppData\\Roaming\\Redline City\\saves\\'),
    'C:\\Users\\Alice\\AppData\\Roaming\\Redline City\\saves\\rc4.json',
  );
  assert.equal(
    formatDesktopSaveFilePath('/home/alice/.config/Redline City/saves'),
    '/home/alice/.config/Redline City/saves/rc4.json',
  );
});
