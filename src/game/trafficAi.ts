import { BLOCK_SIZE, HALF_BLOCKS, TUNING } from './constants';
import { getTrafficSignalAt } from './roadGraph';
import { isBridgeX } from './terrain';
import type { SignalColor } from './types';

export type TrafficManeuver = 'straight' | 'left' | 'right' | 'uturn';

export interface IdmParams {
  v: number;
  v0: number;
  gap: number;
  deltaV: number;
  aMax?: number;
  bComf?: number;
  s0?: number;
  headwaySec?: number;
}

export interface MobilInput {
  currentSpeed: number;
  desiredSpeed: number;
  leadGap: number;
  leadSpeed: number;
  adjFrontGap: number;
  adjBackGap: number;
  currentLane: 0 | 1;
}

export interface WrongWayReaction {
  triggered: boolean;
  swerveLateralOffset: number;
  swerveDir: -1 | 1;
  panic: number;
  ttc: number;
  shouldHonk: boolean;
}

export function getTimeTrafficMultiplier(clockHour: number): number {
  const h = ((clockHour % 24) + 24) % 24;
  if (h >= 2.0 && h < 4.5) return 0.55; // Quiet midnight/pre-dawn
  if ((h >= 7.0 && h < 9.5) || (h >= 16.8 && h < 19.5)) return 1.28; // Rush hour peak
  if (h >= 22.0 || h < 5.5) return 0.78;
  return 1.0;
}

export function getLaneOffset(laneIdx: 0 | 1): number {
  return laneIdx === 0 ? 4.1 : 7.9;
}

export function getHeadingVectors(ax: 0 | 1, dir: 1 | -1): {
  fx: number;
  fz: number;
  rx: number;
  rz: number;
  headingRad: number;
} {
  const fx = ax === 1 ? dir : 0;
  const fz = ax === 0 ? dir : 0;
  // Consistent with player world heading (fx = sin(h), fz = cos(h), rx = -fz, rz = fx)
  const rx = -fz;
  const rz = fx;
  const headingRad = ax === 0 ? (dir > 0 ? 0 : Math.PI) : dir > 0 ? Math.PI / 2 : -Math.PI / 2;
  return { fx, fz, rx, rz, headingRad };
}

export function getLateralRoadCoord(
  roadCenter: number,
  ax: 0 | 1,
  dir: 1 | -1,
  lateralRightOffset: number,
): number {
  const sign = TUNING.drivingSide === 'right' ? 1 : -1;
  // Facing +Z (ax=0, dir=1) -> right is -X; Facing +X (ax=1, dir=1) -> right is +Z
  return ax === 0
    ? roadCenter - dir * lateralRightOffset * sign
    : roadCenter + dir * lateralRightOffset * sign;
}

export function getRightHandRoadCoord(
  roadCenter: number,
  ax: 0 | 1,
  dir: 1 | -1,
  laneIdx: 0 | 1,
): number {
  return getLateralRoadCoord(roadCenter, ax, dir, getLaneOffset(laneIdx));
}

export function computeTurnIndicatorFromVectors(
  fx: number,
  fz: number,
  nfx: number,
  nfz: number,
): -1 | 0 | 1 {
  const dot = fx * nfx + fz * nfz;
  if (dot > 0.7) return 0; // Straight
  if (dot < -0.7) return -1; // U-turn signals left across centerline
  // Signed 3D Y-cross product: +1 when turning right, -1 when turning left (fx=sin(h), fz=cos(h))
  const signedCrossY = fx * nfz - fz * nfx;
  return signedCrossY > 0.25 ? 1 : signedCrossY < -0.25 ? -1 : 0;
}

export function computeTurnIndicator(
  ax: 0 | 1,
  dir: 1 | -1,
  nextAx: 0 | 1,
  nextDir: 1 | -1,
): -1 | 0 | 1 {
  if (ax === nextAx && dir === nextDir) return 0;
  if (ax === nextAx && dir === -nextDir) return -1; // U-turn signals left across centerline
  const fx = ax === 1 ? dir : 0;
  const fz = ax === 0 ? dir : 0;
  const nfx = nextAx === 1 ? nextDir : 0;
  const nfz = nextAx === 0 ? nextDir : 0;
  return computeTurnIndicatorFromVectors(fx, fz, nfx, nfz);
}

export function isDrivableGridNode(gi: number, gj: number): boolean {
  if (Math.abs(gi) > HALF_BLOCKS || Math.abs(gj) > HALF_BLOCKS) return false;
  // Redline Stadium inner bowl sits directly over (11, -2)
  if (gi === 11 && gj === -2) return false;
  return true;
}

export function canTraverseGridEdge(
  fromGi: number,
  fromGj: number,
  ax: 0 | 1,
  dir: 1 | -1,
): boolean {
  const nextGi = fromGi + (ax === 1 ? dir : 0);
  const nextGj = fromGj + (ax === 0 ? dir : 0);
  if (!isDrivableGridNode(nextGi, nextGj)) return false;
  // Crossing Harbor River (between gj=8 at z=1120 and gj=9 at z=1260) requires a bridge
  if (ax === 0 && ((fromGj === 8 && nextGj === 9) || (fromGj === 9 && nextGj === 8))) {
    return isBridgeX(fromGi * BLOCK_SIZE);
  }
  return true;
}

export function pickRouteDestination(
  fromGi: number,
  fromGj: number,
  seed: number,
): { goalGi: number; goalGj: number } {
  const spanMin = 3;
  const spanMax = 7;
  for (let attempt = 0; attempt < 8; attempt++) {
    const s1 = Math.abs(Math.sin((seed + attempt * 19.3) * 12.9898) * 43758.5453);
    const s2 = Math.abs(Math.sin((seed + attempt * 41.7) * 78.233) * 19341.123);
    const f1 = s1 - Math.floor(s1);
    const f2 = s2 - Math.floor(s2);
    const dGi = (f1 < 0.5 ? -1 : 1) * (spanMin + Math.floor(((f1 * 2) % 1) * (spanMax - spanMin + 1)));
    const dGj = (f2 < 0.5 ? -1 : 1) * (spanMin + Math.floor(((f2 * 2) % 1) * (spanMax - spanMin + 1)));
    const goalGi = Math.max(-(HALF_BLOCKS - 1), Math.min(HALF_BLOCKS - 1, fromGi + dGi));
    const goalGj = Math.max(-(HALF_BLOCKS - 1), Math.min(HALF_BLOCKS - 1, fromGj + dGj));
    if (isDrivableGridNode(goalGi, goalGj) && (goalGi !== fromGi || goalGj !== fromGj)) {
      return { goalGi, goalGj };
    }
  }
  return { goalGi: 0, goalGj: 0 };
}

export function planIntersectionManeuver(
  gi: number,
  gj: number,
  ax: 0 | 1,
  dir: 1 | -1,
  goalGi: number,
  goalGj: number,
  preferTurnBias = 0.5,
  forceDeadEndAvoidance = false,
): {
  action: TrafficManeuver;
  nextAx: 0 | 1;
  nextDir: 1 | -1;
  turnInd: -1 | 0 | 1;
} {
  const fx = ax === 1 ? dir : 0;
  const fz = ax === 0 ? dir : 0;
  // Right vector = (-fz, fx); Left vector = (fz, -fx)
  const rightAx: 0 | 1 = ax === 0 ? 1 : 0;
  const rightDir: 1 | -1 = (ax === 0 ? -fz : fx) >= 0 ? 1 : -1;
  const leftDir: 1 | -1 = (rightDir === 1 ? -1 : 1) as 1 | -1;

  const candidates: Array<{
    action: TrafficManeuver;
    nextAx: 0 | 1;
    nextDir: 1 | -1;
    turnInd: -1 | 0 | 1;
    score: number;
  }> = [];

  const evalCandidate = (
    action: TrafficManeuver,
    cAx: 0 | 1,
    cDir: 1 | -1,
    turnInd: -1 | 0 | 1,
  ) => {
    if (!canTraverseGridEdge(gi, gj, cAx, cDir)) return;
    const nGi = gi + (cAx === 1 ? cDir : 0);
    const nGj = gj + (cAx === 0 ? cDir : 0);
    const manhattan = Math.abs(goalGi - nGi) + Math.abs(goalGj - nGj);
    // Gentle bias to keep straight unless route needs turn or variety roll favors turn
    const turnPenalty = action === 'straight' ? (preferTurnBias > 0.72 ? 1.1 : -0.35) : 0;
    candidates.push({
      action,
      nextAx: cAx,
      nextDir: cDir,
      turnInd,
      score: manhattan + turnPenalty,
    });
  };

  if (!forceDeadEndAvoidance) {
    evalCandidate('straight', ax, dir, 0);
  }
  evalCandidate('left', rightAx, leftDir, -1);
  evalCandidate('right', rightAx, rightDir, 1);

  const straightBlocked = forceDeadEndAvoidance || !canTraverseGridEdge(gi, gj, ax, dir);
  if (straightBlocked) {
    const revDir = (dir === 1 ? -1 : 1) as 1 | -1;
    if (canTraverseGridEdge(gi, gj, ax, revDir)) {
      const nGi = gi + (ax === 1 ? revDir : 0);
      const nGj = gj + (ax === 0 ? revDir : 0);
      const manhattan = Math.abs(goalGi - nGi) + Math.abs(goalGj - nGj);
      candidates.push({
        action: 'uturn',
        nextAx: ax,
        nextDir: revDir,
        turnInd: -1,
        score: manhattan + 0.25,
      });
    }
  }

  if (candidates.length === 0) {
    // Dead end or blocked corridor: execute U-turn onto opposite carriageway
    return {
      action: 'uturn',
      nextAx: ax,
      nextDir: (dir === 1 ? -1 : 1) as 1 | -1,
      turnInd: -1,
    };
  }

  candidates.sort((a, b) => a.score - b.score);
  const chosen = candidates[0];
  return {
    action: chosen.action,
    nextAx: chosen.nextAx,
    nextDir: chosen.nextDir,
    turnInd: chosen.turnInd,
  };
}

export function shouldPreSignalForTurn(
  distToIntersectionCenter: number,
  plannedAction: TrafficManeuver,
): boolean {
  if (plannedAction === 'straight') return false;
  return distToIntersectionCenter >= 4 && distToIntersectionCenter <= 34;
}

export function computeIdmAcceleration(p: IdmParams): number {
  const aMax = p.aMax ?? 4.2;
  const bComf = p.bComf ?? 5.0;
  const s0 = p.s0 ?? 3.2;
  const T = p.headwaySec ?? 1.25;
  const v = Math.max(0, p.v);
  const v0 = Math.max(2, p.v0);
  const sStar = s0 + Math.max(0, v * T + (v * p.deltaV) / (2 * Math.sqrt(aMax * bComf)));
  const freeTerm = Math.pow(v / v0, 4);
  const gapEff = Math.max(0.5, p.gap);
  const intTerm = Math.pow(sStar / gapEff, 2);
  return Math.max(-bComf * 2.2, Math.min(aMax, aMax * (1 - freeTerm - intTerm)));
}

export function evaluateMobilLaneChange(inp: MobilInput): {
  shouldChange: boolean;
  targetLane: 0 | 1;
} {
  const targetLane: 0 | 1 = inp.currentLane === 0 ? 1 : 0;
  // Incentive: stuck behind slower traffic within 38m
  const blocked = inp.leadGap < 38 && inp.desiredSpeed - inp.leadSpeed > 2.2;
  if (!blocked) return { shouldChange: false, targetLane: inp.currentLane };
  // Safety criterion: sufficient front and rear gap in adjacent lane
  const safe = inp.adjFrontGap > 18 && inp.adjBackGap > 14;
  return {
    shouldChange: safe,
    targetLane: safe ? targetLane : inp.currentLane,
  };
}

export function evaluateIntersectionStopGap(
  x: number,
  z: number,
  ax: 0 | 1,
  dir: 1 | -1,
  timeSec: number,
): { stopGap: number; signal: SignalColor; distToCenter: number; gi: number; gj: number } {
  const gi = Math.round(x / BLOCK_SIZE);
  const gj = Math.round(z / BLOCK_SIZE);
  const interCoord = ax === 0 ? gj * BLOCK_SIZE : gi * BLOCK_SIZE;
  const posCoord = ax === 0 ? z : x;
  const distToCenter = (interCoord - posCoord) * dir;
  const stopLineDist = distToCenter - 13.5; // Stop bar sits 13.5m before intersection center
  const signal = getTrafficSignalAt(gi, gj, timeSec, ax);
  if (stopLineDist > 0 && stopLineDist < 36 && (signal === 'red' || signal === 'yellow')) {
    return { stopGap: stopLineDist, signal, distToCenter, gi, gj };
  }
  return { stopGap: 999, signal, distToCenter, gi, gj };
}

export function evaluateSirenYield(
  tx: number,
  tz: number,
  tax: 0 | 1,
  tdir: 1 | -1,
  sirenSources: ReadonlyArray<{ x: number; z: number }>,
): boolean {
  for (let i = 0; i < sirenSources.length; i++) {
    const s = sirenSources[i];
    const dx = s.x - tx;
    const dz = s.z - tz;
    const d2 = dx * dx + dz * dz;
    if (d2 > 6400) continue; // > 80m
    const lateral = tax === 0 ? Math.abs(dx) : Math.abs(dz);
    const along = tax === 0 ? dz * tdir : dx * tdir;
    // Siren approaching on same corridor within 80m (behind or close beside)
    if (lateral < 14 && along < 25 && along > -80) {
      return true;
    }
  }
  return false;
}

export function detectWrongWayOncoming(
  tx: number,
  tz: number,
  tax: 0 | 1,
  tdir: 1 | -1,
  px: number,
  pz: number,
  pvx: number,
  pvz: number,
  civSpeed = 16,
): boolean {
  const dx = px - tx;
  const dz = pz - tz;
  const ahead = tax === 0 ? dz * tdir : dx * tdir;
  const lateral = tax === 0 ? Math.abs(dx) : Math.abs(dz);
  if (ahead < 4 || ahead > 115 || lateral > 6.8) return false;
  // Player heading toward the traffic vehicle
  const playerProj = tax === 0 ? pvz * tdir : pvx * tdir;
  if (playerProj >= -6) return false;
  const closingSpeed = Math.max(1, civSpeed - playerProj);
  const ttc = ahead / closingSpeed;
  return ttc <= 2.55;
}

export function evaluateWrongWayReaction(
  tx: number,
  tz: number,
  tax: 0 | 1,
  tdir: 1 | -1,
  currentLateralRightOffset: number,
  px: number,
  pz: number,
  pvx: number,
  pvz: number,
  civSpeed = 16,
): WrongWayReaction {
  const dx = px - tx;
  const dz = pz - tz;
  const ahead = tax === 0 ? dz * tdir : dx * tdir;
  const lateral = tax === 0 ? Math.abs(dx) : Math.abs(dz);
  const playerProj = tax === 0 ? pvz * tdir : pvx * tdir;
  const closingSpeed = Math.max(1, civSpeed - playerProj);
  const ttc = ahead > 0 ? ahead / closingSpeed : 99;

  if (!detectWrongWayOncoming(tx, tz, tax, tdir, px, pz, pvx, pvz, civSpeed)) {
    return {
      triggered: false,
      swerveLateralOffset: currentLateralRightOffset,
      swerveDir: 1,
      panic: 0,
      ttc,
      shouldHonk: false,
    };
  }

  const ttcUrgency = Math.max(0, Math.min(1, 1 - ttc / 2.55));
  const speedUrgency = Math.max(0, Math.min(1, (closingSpeed - 20) / 55));
  const latOverlap = Math.max(0, Math.min(1, 1 - lateral / 6.8));
  const panic = Math.max(0.2, Math.min(1.0, 0.45 * ttcUrgency + 0.30 * speedUrgency + 0.25 * latOverlap));

  const { rx, rz } = getHeadingVectors(tax, tdir);
  // Positive if player is to the right of civilian, negative if to the left
  const playerRightRelative = dx * rx + dz * rz;
  // Swerve onto right shoulder (9.4..10.5m) if player is to the left/dead-ahead,
  // or swerve inward left (1.85..3.0m) if player is already hugging the outer right shoulder.
  // Strictly clamped inside [1.85, 10.5] so civilians stay on their carriageway and never enter oncoming traffic.
  const swerveDir: -1 | 1 = playerRightRelative >= 0.9 ? -1 : 1;
  const rawOffset =
    swerveDir === 1
      ? Math.max(9.2, currentLateralRightOffset + 2.4 + panic * 1.1)
      : Math.min(3.0, currentLateralRightOffset - (3.1 + panic * 0.9));
  const swerveLateralOffset = Math.max(1.85, Math.min(10.5, rawOffset));
  const shouldHonk = panic >= 0.28 || ttc <= 2.1;

  return {
    triggered: true,
    swerveLateralOffset,
    swerveDir,
    panic,
    ttc,
    shouldHonk,
  };
}

export interface PostOvertakeReturnInput {
  currentLane: 0 | 1;
  preOvertakeLane: 0 | 1;
  postOvertakePending: boolean;
  overtakeElapsedSec: number;
  adjFrontGap: number;
  adjBackGap: number;
  distToUpcoming: number;
  plannedAction: TrafficManeuver;
}

export function evaluatePostOvertakeReturn(inp: PostOvertakeReturnInput): {
  shouldReturn: boolean;
  targetLane: 0 | 1;
  turnInd: -1 | 0 | 1;
} {
  if (!inp.postOvertakePending || inp.currentLane === inp.preOvertakeLane) {
    return { shouldReturn: false, targetLane: inp.currentLane, turnInd: 0 };
  }
  if (inp.overtakeElapsedSec < 2.8) {
    return { shouldReturn: false, targetLane: inp.currentLane, turnInd: 0 };
  }
  if (inp.plannedAction !== 'straight' && inp.distToUpcoming <= 48) {
    return { shouldReturn: false, targetLane: inp.currentLane, turnInd: 0 };
  }
  const safe = inp.adjFrontGap > 18 && inp.adjBackGap > 15;
  if (!safe) {
    return { shouldReturn: false, targetLane: inp.currentLane, turnInd: 0 };
  }
  return {
    shouldReturn: true,
    targetLane: inp.preOvertakeLane,
    turnInd: inp.preOvertakeLane === 1 ? 1 : -1,
  };
}

export function evaluateBezierTurnPoint(
  p0X: number,
  p0Z: number,
  p1X: number,
  p1Z: number,
  p2X: number,
  p2Z: number,
  t: number,
  fallbackHeading = 0,
): { x: number; z: number; h: number } {
  const ct = Math.max(0, Math.min(1, t));
  const u = 1 - ct;
  const x = u * u * p0X + 2 * u * ct * p1X + ct * ct * p2X;
  const z = u * u * p0Z + 2 * u * ct * p1Z + ct * ct * p2Z;
  const tx = 2 * u * (p1X - p0X) + 2 * ct * (p2X - p1X);
  const tz = 2 * u * (p1Z - p0Z) + 2 * ct * (p2Z - p1Z);
  const h = tx * tx + tz * tz > 1e-4 ? Math.atan2(tx, tz) : fallbackHeading;
  return { x, z, h };
}

export function evaluateUTurnArcPoint(
  centerX: number,
  centerZ: number,
  radius: number,
  startH: number,
  t: number,
): { x: number; z: number; h: number } {
  const ct = Math.max(0, Math.min(1, t));
  const a = startH + ct * Math.PI;
  return {
    x: centerX - Math.cos(a) * radius,
    z: centerZ + Math.sin(a) * radius,
    h: a,
  };
}

export function shouldTrafficUTurnForRoadblock(roadblockGap: number, evadeT: number): boolean {
  return roadblockGap < 55 && evadeT <= 0;
}

export const FAR_TRAFFIC_DIST_SQ = 80 * 80; // 6400 m^2 (~80 m)

export function shouldStepTrafficAi(
  distSq: number,
  unitIndex: number,
  frameIndex: number,
  accumDt: number,
  forceFullRate = false,
): boolean {
  if (forceFullRate || distSq <= FAR_TRAFFIC_DIST_SQ) return true;
  if (accumDt >= 0.18) return true;
  return unitIndex % 6 === frameIndex % 6 && accumDt >= 0.085;
}

