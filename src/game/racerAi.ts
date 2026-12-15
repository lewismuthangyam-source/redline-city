import { CARS, TUNING } from './constants';
import { getEffectiveUnlockedBoroughs } from './rules';
import type { GameScreenState, SaveState, StreetRacerHudState } from './types';

export const STREET_RACER_HANDLES = [
  'Kestrel',
  'Tachyon',
  'Zero-G',
  'Banshee',
  'Apex',
  'Mantis',
  'Vipera',
  'Kuro',
  'Rift',
  'Vortex',
] as const;

export const RARE_COSMETIC_REWARDS = [
  'carbon-weave-wrap',
  'gold-anodized-rims',
  'apex-twin-wing',
  'solar-iridescent-tint',
  'sru-stealth-plate',
  'forge-split-6',
] as const;

export const RACER_SPEED_FLOOR_MS = 110 / 3.6; // 110 km/h (~30.556 m/s)
export const RACER_MIN_PACE_RATIO = 1.15;
export const RACER_MAX_PACE_RATIO = 1.3;
export const RACER_RUBBERBAND_CAP = 0.1; // ±10%
export const RACER_MAX_ACCEPT_DIST_M = 75;
export const RACER_MIN_ROUTE_M = 2000;
export const RACER_MAX_ROUTE_M = 3500;

export type StreetRacerPhase =
  | 'cruising'
  | 'countdown'
  | 'racing'
  | 'won'
  | 'lost'
  | 'despawned';

export interface StreetRacerState {
  carIndex: number;
  name: string;
  phase: StreetRacerPhase;
  paceFactor: number;
  idleTimer: number;
  countdownSec: number;
  raceElapsed: number;
  wps: Array<[number, number, 0]>;
  routeLengthM: number;
  wpIdx: number;
  playerWpIdx: number;
}

export interface StreetRacerReward {
  cash: number;
  bounty: number;
  cosmeticUnlocked: string | null;
}

export interface StreetRacerStepResult {
  event:
    | 'none'
    | 'countdown_tick'
    | 'go'
    | 'won'
    | 'lost'
    | 'despawned';
  countdownBeat?: number;
  reward?: StreetRacerReward;
  repLoss?: number;
}

export function pickRivalCarIndexForPlayer(playerCarIndex: number, rand = Math.random): number {
  const playerCar = CARS[playerCarIndex] ?? CARS[0];
  const minMv = playerCar.mv * 0.88;
  const maxMv = playerCar.mv * 1.15;
  const candidates: number[] = [];
  for (let i = 0; i < CARS.length; i++) {
    if (CARS[i].mv >= minMv && CARS[i].mv <= maxMv) {
      candidates.push(i);
    }
  }
  if (candidates.length === 0) return Math.min(CARS.length - 1, playerCarIndex + 1);
  return candidates[Math.floor(rand() * candidates.length)];
}

export function shouldRollStreetRacerSpawn(
  heat: number,
  raceActive: boolean,
  hasActiveRacer: boolean,
  rollTimerSec: number,
  screen: GameScreenState = 'playing',
  finaleActive = false,
): boolean {
  return (
    screen === 'playing' &&
    !finaleActive &&
    heat === 0 &&
    !raceActive &&
    !hasActiveRacer &&
    rollTimerSec >= TUNING.racerRollIntervalSec
  );
}

export function rollStreetRacerSpawn(
  heat: number,
  raceActive: boolean,
  hasActiveRacer: boolean,
  rollTimerSec: number,
  screen: GameScreenState = 'playing',
  finaleActive = false,
  rand = Math.random,
): { eligible: boolean; roll: number; spawned: boolean } {
  const eligible = shouldRollStreetRacerSpawn(
    heat,
    raceActive,
    hasActiveRacer,
    rollTimerSec,
    screen,
    finaleActive,
  );
  if (!eligible) {
    return { eligible: false, roll: 1, spawned: false };
  }
  const roll = rand();
  return { eligible: true, roll, spawned: roll < TUNING.racerSpawnChance };
}

export function computeRouteDistanceM(
  startX: number,
  startZ: number,
  wps: ReadonlyArray<readonly [number, number, number]>,
): number {
  let total = 0;
  let px = startX;
  let pz = startZ;
  for (let i = 0; i < wps.length; i++) {
    const wx = wps[i][0];
    const wz = wps[i][1];
    total += Math.hypot(wx - px, wz - pz);
    px = wx;
    pz = wz;
  }
  return total;
}

export function computeRemainingRouteDistanceM(
  x: number,
  z: number,
  wpIdx: number,
  wps: ReadonlyArray<readonly [number, number, number]>,
): number {
  if (wpIdx >= wps.length) return 0;
  let total = Math.hypot(wps[wpIdx][0] - x, wps[wpIdx][1] - z);
  for (let i = wpIdx; i < wps.length - 1; i++) {
    total += Math.hypot(wps[i + 1][0] - wps[i][0], wps[i + 1][1] - wps[i][1]);
  }
  return total;
}

export function buildStreetRacerRoute(
  startX: number,
  startZ: number,
  heading: number,
  save: SaveState,
  rand = Math.random,
): Array<[number, number, 0]> {
  const unlocked = getEffectiveUnlockedBoroughs(save);
  const minX = -2520;
  const maxX = unlocked >= 2 ? 2520 : 140;
  const minZ = unlocked >= 4 ? -2520 : -560;
  const maxZ = unlocked >= 3 ? 2520 : 980;
  const snap = (v: number) => Math.round(v / 140) * 140;
  const startGridX = Math.max(minX, Math.min(maxX, snap(startX)));
  const startGridZ = Math.max(minZ, Math.min(maxZ, snap(startZ)));

  // Pick a road-grid route whose true polyline length sits cleanly inside 2.0 - 3.5 km
  const targetTotal = 2150 + rand() * 1200;
  const baseHeading =
    Math.abs(Math.sin(heading)) >= Math.abs(Math.cos(heading))
      ? Math.sin(heading) >= 0
        ? Math.PI / 2
        : -Math.PI / 2
      : Math.cos(heading) >= 0
        ? 0
        : Math.PI;

  for (let attempt = 0; attempt < 16; attempt++) {
    const wps: Array<[number, number, 0]> = [];
    let cx = startGridX;
    let cz = startGridZ;
    let ang = baseHeading + (attempt >= 8 ? Math.PI : 0);
    const segCount = 3;
    const segDist = targetTotal / segCount;

    for (let i = 0; i < segCount; i++) {
      // Gently bend or stay aligned with unlocked grid interior so segments never fold back
      const jitter = (rand() - 0.5) * 0.85;
      let candAng = ang + jitter;
      let nx = snap(cx + Math.sin(candAng) * segDist);
      let nz = snap(cz + Math.cos(candAng) * segDist);

      // Reflect inward before hitting locked borough border
      if (nx < minX || nx > maxX) {
        candAng = Math.atan2(-Math.sin(candAng), Math.cos(candAng));
        nx = snap(cx + Math.sin(candAng) * segDist);
      }
      if (nz < minZ || nz > maxZ) {
        candAng = Math.atan2(Math.sin(candAng), -Math.cos(candAng));
        nz = snap(cz + Math.cos(candAng) * segDist);
      }

      nx = Math.max(minX, Math.min(maxX, nx));
      nz = Math.max(minZ, Math.min(maxZ, nz));
      ang = Math.atan2(nx - cx, nz - cz);
      cx = nx;
      cz = nz;
      wps.push([cx, cz, 0]);
    }

    const totalLen = computeRouteDistanceM(startX, startZ, wps);
    if (totalLen >= RACER_MIN_ROUTE_M && totalLen <= RACER_MAX_ROUTE_M) {
      return wps;
    }
  }

  // Deterministic interior Manhattan-grid fallback guaranteed to sit in [2100m, 3360m]
  const dirX = startGridX > (minX + maxX) * 0.5 ? -1 : 1;
  const dirZ = startGridZ > (minZ + maxZ) * 0.5 ? -1 : 1;
  const spanX = Math.min(980, Math.abs((dirX > 0 ? maxX : minX) - startGridX));
  const spanZ = Math.min(1120, Math.abs((dirZ > 0 ? maxZ : minZ) - startGridZ));
  const wp1: [number, number, 0] = [startGridX + dirX * Math.max(560, spanX), startGridZ, 0];
  const wp2: [number, number, 0] = [wp1[0], Math.max(minZ, Math.min(maxZ, wp1[1] + dirZ * Math.max(700, spanZ))), 0];
  const remNeeded = Math.max(560, 2400 - computeRouteDistanceM(startX, startZ, [wp1, wp2]));
  const step3 = Math.round(Math.min(980, remNeeded) / 140) * 140;
  const wp3X = Math.max(minX, Math.min(maxX, wp2[0] - dirX * step3));
  const wp3: [number, number, 0] = [wp3X, wp2[1], 0];
  return [wp1, wp2, wp3];
}

export function computeStreetRacerTargetSpeed(
  playerRecentSpeedMs: number,
  paceRatio = 1.22,
  racerAheadM = 0,
  cornerErrRad = 0,
): {
  baseSpeedMs: number;
  rubberBandMult: number;
  targetSpeedMs: number;
} {
  const clampedPace = Math.max(
    RACER_MIN_PACE_RATIO,
    Math.min(RACER_MAX_PACE_RATIO, paceRatio),
  );
  const baseSpeedMs = Math.max(
    RACER_SPEED_FLOOR_MS,
    Math.max(0, playerRecentSpeedMs) * clampedPace,
  );
  // Rubber-band capped strictly to ±10% ([0.90, 1.10])
  const rubberBandMult = Math.max(
    1 - RACER_RUBBERBAND_CAP,
    Math.min(1 + RACER_RUBBERBAND_CAP, 1.0 - racerAheadM * 0.001),
  );
  const cornerFactor = 1 - 0.32 * Math.min(1, Math.abs(cornerErrRad));
  const straightSpeedMs = Math.max(RACER_SPEED_FLOOR_MS, baseSpeedMs * rubberBandMult);
  const targetSpeedMs = straightSpeedMs * cornerFactor;
  return { baseSpeedMs, rubberBandMult, targetSpeedMs };
}

export function isRacerInPlayerSight(
  racerX: number,
  racerZ: number,
  playerX: number,
  playerZ: number,
  playerHeading: number,
  minForwardDot = 0.25,
  maxSightDist = 800,
): boolean {
  const dx = racerX - playerX;
  const dz = racerZ - playerZ;
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-3) return true;
  if (dist > maxSightDist) return false;
  const dot = (Math.sin(playerHeading) * dx + Math.cos(playerHeading) * dz) / dist;
  return dot >= minForwardDot;
}

export function evaluateStreetRacerDuelReward(
  carIndex: number,
  save: SaveState,
  rand = Math.random,
): StreetRacerReward {
  const car = CARS[carIndex] ?? CARS[0];
  const tierCash = Math.round(1800 + Math.max(0, car.mv - 70) * 85);
  const bounty = Math.round(800 + Math.max(0, car.mv - 70) * 35);
  let cosmeticUnlocked: string | null = null;
  if (rand() < 0.15) {
    const locked = RARE_COSMETIC_REWARDS.filter((id) => !save.unlockedCosmetics.includes(id));
    if (locked.length > 0) {
      cosmeticUnlocked = locked[Math.floor(rand() * locked.length)];
    }
  }
  return { cash: tierCash, bounty, cosmeticUnlocked };
}

export function evaluateStreetRacerLossPenalty(carIndex: number, currentBounty: number): number {
  const car = CARS[carIndex] ?? CARS[0];
  const baseBounty = Math.round(800 + Math.max(0, car.mv - 70) * 35);
  const rawPenalty = Math.max(150, Math.round(baseBounty * 0.35));
  return Math.min(Math.max(0, currentBounty | 0), rawPenalty);
}

export function createStreetRacerState(
  carIndex: number,
  name: string,
  paceRoll = 0.5,
): StreetRacerState {
  const clampedRoll = Math.max(0, Math.min(1, paceRoll));
  return {
    carIndex,
    name,
    phase: 'cruising',
    paceFactor:
      RACER_MIN_PACE_RATIO +
      clampedRoll * (RACER_MAX_PACE_RATIO - RACER_MIN_PACE_RATIO),
    idleTimer: 0,
    countdownSec: 0,
    raceElapsed: 0,
    wps: [],
    routeLengthM: 0,
    wpIdx: 0,
    playerWpIdx: 0,
  };
}

export function acceptStreetRacerChallenge(
  state: StreetRacerState,
  distToPlayer: number,
  startX: number,
  startZ: number,
  heading: number,
  save: SaveState,
  maxAcceptDist = RACER_MAX_ACCEPT_DIST_M,
  rand = Math.random,
): boolean {
  if (state.phase !== 'cruising' || distToPlayer > maxAcceptDist) {
    return false;
  }
  state.wps = buildStreetRacerRoute(startX, startZ, heading, save, rand);
  state.routeLengthM = computeRouteDistanceM(startX, startZ, state.wps);
  state.wpIdx = 0;
  state.playerWpIdx = 0;
  state.countdownSec = 3.0;
  state.raceElapsed = 0;
  state.phase = 'countdown';
  return true;
}

export function stepStreetRacerState(
  state: StreetRacerState,
  inputs: {
    dt: number;
    distToPlayer: number;
    inSight: boolean;
    save: SaveState;
    rand?: () => number;
  },
): StreetRacerStepResult {
  const { dt, distToPlayer, inSight, save, rand = Math.random } = inputs;
  if (state.phase === 'cruising') {
    state.idleTimer += dt;
    if (
      state.idleTimer >= TUNING.racerDespawnSec ||
      (distToPlayer > TUNING.racerDespawnDist && !inSight)
    ) {
      state.phase = 'despawned';
      return { event: 'despawned' };
    }
    return { event: 'none' };
  }

  if (state.phase === 'countdown') {
    const prevBeat = Math.ceil(state.countdownSec);
    state.countdownSec = Math.max(0, state.countdownSec - dt);
    if (state.countdownSec <= 0) {
      state.phase = 'racing';
      return { event: 'go' };
    }
    const nextBeat = Math.ceil(state.countdownSec);
    if (nextBeat < prevBeat) {
      return { event: 'countdown_tick', countdownBeat: nextBeat };
    }
    return { event: 'none' };
  }

  if (state.phase === 'racing') {
    state.raceElapsed += dt;
    if (state.wps.length > 0 && state.playerWpIdx >= state.wps.length) {
      state.phase = 'won';
      const reward = evaluateStreetRacerDuelReward(state.carIndex, save, rand);
      return { event: 'won', reward };
    }
    if ((state.wps.length > 0 && state.wpIdx >= state.wps.length) || state.raceElapsed >= 180) {
      state.phase = 'lost';
      const repLoss = evaluateStreetRacerLossPenalty(state.carIndex, save.bty);
      return { event: 'lost', repLoss };
    }
  }

  return { event: 'none' };
}

export function emptyStreetRacerHud(): StreetRacerHudState {
  return {
    active: false,
    name: '',
    carName: '',
    challengePending: false,
    countdownSec: 0,
    raceActive: false,
    dist: 0,
    timeLeft: 0,
  };
}

export function resolveLKeyAction(
  hasRacer: boolean,
  racerBusy: boolean,
  racerDist: number,
  maxAcceptDist = RACER_MAX_ACCEPT_DIST_M,
): 'duel' | 'highbeams' {
  if (hasRacer && !racerBusy && racerDist <= maxAcceptDist) {
    return 'duel';
  }
  return 'highbeams';
}
