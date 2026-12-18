import {
  BLOCK_SIZE,
  HALF_BLOCKS,
  HALF_WORLD,
  RIVER_Z,
  SKYWAY_RAMPS,
  STUNT_RAMPS,
  TUNING,
  TUNNEL_SPEC,
} from './constants';
import { groundHeight, isBridgeX } from './terrain';
import { canTraverseGridEdge, isDrivableGridNode } from './trafficAi';

const GRID_SPAN = HALF_BLOCKS * 2 + 1; // 41x41 intersections

export const HEAT_BASE_AGGRESSION: Record<number, number> = {
  1: 0.2,
  2: 0.35,
  3: 0.52,
  4: 0.7,
  5: 0.86,
  6: 1.0,
};

export const ROADBLOCK_MIN_INTERVAL_SEC = 20;

export function rollUnitAggression(seed: number, heat = 3): number {
  const clampedHeat = Math.max(1, Math.min(6, Math.round(heat)));
  const base = HEAT_BASE_AGGRESSION[clampedHeat] ?? 0.52;
  const raw = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  const frac = raw - Math.floor(raw); // 0..1
  return base * (0.85 + frac * 0.3); // ±15% around heat table base
}

export function computeCopTargetSpeed(
  basePursuitSpeed: number,
  aggression: number,
  inSight: boolean,
  playerTopSpeed: number,
  playerCurrentSpeed: number,
): number {
  const aggFactor = 0.82 + 0.22 * Math.max(0.1, aggression);
  const raw = basePursuitSpeed * aggFactor * (inSight ? 1.0 : 0.88);
  const speedCap = Math.max(24, playerTopSpeed, playerCurrentSpeed) * 1.05;
  return Math.min(speedCap, raw);
}

export function getMaxTotalPoliceUnits(heat: number): number {
  const clampedHeat = Math.max(1, Math.min(6, Math.round(heat)));
  return Math.min(10, Math.max(2, clampedHeat + 4));
}

export function canScheduleRoadblock(
  secSinceLastRoadblock: number,
  activePursuitCops: number,
  activeRoadblockCars: number,
  heat: number,
  plannedCostCars = 3,
): boolean {
  if (heat < 2) return false;
  if (secSinceLastRoadblock < ROADBLOCK_MIN_INTERVAL_SEC) return false;
  return activePursuitCops + activeRoadblockCars + plannedCostCars <= getMaxTotalPoliceUnits(heat);
}

export function computeCopSightRange(
  nightFactor: number,
  headlightsOn: boolean,
  // TODO(Phase 3): wire inRain once weather system is implemented.
  inRain = false,
): number {
  const nf = Math.max(0, Math.min(1, nightFactor));
  const base =
    TUNING.sightRanges.day + (TUNING.sightRanges.night - TUNING.sightRanges.day) * nf;
  const lightMult = nf > 0.25 && headlightsOn ? TUNING.sightRanges.headlightsMult : 1.0;
  const weatherMult = inRain ? TUNING.sightRanges.rainMult : 1.0;
  return Math.round(base * lightMult * weatherMult);
}

export interface BeliefNode {
  x: number;
  z: number;
  score: number;
}

export class PursuitBeliefMap {
  private readonly grid = new Float32Array(GRID_SPAN * GRID_SPAN);
  private readonly scratchNext = new Float32Array(GRID_SPAN * GRID_SPAN);
  private diffuseAccum = 0;
  private lastSightGi = 0;
  private lastSightGj = 0;
  private searchElapsedSec = 0;
  private searchExpired = false;

  private idx(gi: number, gj: number): number {
    const ci = Math.max(-HALF_BLOCKS, Math.min(HALF_BLOCKS, gi)) + HALF_BLOCKS;
    const cj = Math.max(-HALF_BLOCKS, Math.min(HALF_BLOCKS, gj)) + HALF_BLOCKS;
    return cj * GRID_SPAN + ci;
  }

  clear(): void {
    this.grid.fill(0);
    this.diffuseAccum = 0;
    this.searchElapsedSec = 0;
    this.searchExpired = false;
  }

  isSearchActive(): boolean {
    if (this.searchExpired) return false;
    for (let i = 0; i < this.grid.length; i++) {
      if (this.grid[i] >= 0.04) return true;
    }
    return false;
  }

  getSearchElapsedSec(): number {
    return this.searchElapsedSec;
  }

  recordSighting(x: number, z: number, weight = 1.0): void {
    const gi = Math.round(x / BLOCK_SIZE);
    const gj = Math.round(z / BLOCK_SIZE);
    this.lastSightGi = Math.max(-HALF_BLOCKS, Math.min(HALF_BLOCKS, gi));
    this.lastSightGj = Math.max(-HALF_BLOCKS, Math.min(HALF_BLOCKS, gj));
    this.searchElapsedSec = 0;
    this.searchExpired = false;
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        const ngi = gi + di;
        const ngj = gj + dj;
        if (!isDrivableGridNode(ngi, ngj)) continue;
        if (di !== 0 && !canTraverseGridEdge(gi, gj, 1, di > 0 ? 1 : -1)) continue;
        if (dj !== 0 && !canTraverseGridEdge(gi, gj, 0, dj > 0 ? 1 : -1)) continue;
        const falloff = di === 0 && dj === 0 ? 1.0 : Math.abs(di) + Math.abs(dj) === 1 ? 0.55 : 0.25;
        const k = this.idx(ngi, ngj);
        this.grid[k] = Math.min(1.0, Math.max(this.grid[k], weight * falloff));
      }
    }
  }

  boostHeliSpotlight(x: number, z: number, boost = 0.65): void {
    const gi = Math.round(x / BLOCK_SIZE);
    const gj = Math.round(z / BLOCK_SIZE);
    this.lastSightGi = Math.max(-HALF_BLOCKS, Math.min(HALF_BLOCKS, gi));
    this.lastSightGj = Math.max(-HALF_BLOCKS, Math.min(HALF_BLOCKS, gj));
    this.searchElapsedSec = 0;
    this.searchExpired = false;
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        const ngi = gi + di;
        const ngj = gj + dj;
        if (!isDrivableGridNode(ngi, ngj)) continue;
        const k = this.idx(ngi, ngj);
        this.grid[k] = Math.min(1.0, this.grid[k] + boost * (di === 0 && dj === 0 ? 1 : 0.45));
      }
    }
  }

  markSearched(x: number, z: number, radiusM = 95, dt = 1.0): void {
    const rBlocks = Math.ceil(radiusM / BLOCK_SIZE);
    const cgi = Math.round(x / BLOCK_SIZE);
    const cgj = Math.round(z / BLOCK_SIZE);
    const rSq = radiusM * radiusM;
    const clearDecay = Math.exp(-3.4 * Math.max(0.016, dt));
    for (let dj = -rBlocks; dj <= rBlocks; dj++) {
      const gj = cgj + dj;
      if (gj < -HALF_BLOCKS || gj > HALF_BLOCKS) continue;
      for (let di = -rBlocks; di <= rBlocks; di++) {
        const gi = cgi + di;
        if (gi < -HALF_BLOCKS || gi > HALF_BLOCKS) continue;
        const dx = gi * BLOCK_SIZE - x;
        const dz = gj * BLOCK_SIZE - z;
        const dSq = dx * dx + dz * dz;
        if (dSq > rSq) continue;
        const falloff = 1 - Math.sqrt(dSq) / radiusM;
        const effFactor = clearDecay + (1 - clearDecay) * (1 - falloff) * 0.45;
        const k = this.idx(gi, gj);
        const nextVal = this.grid[k] * effFactor;
        this.grid[k] = nextVal < 0.02 ? 0 : nextVal;
      }
    }
  }

  stepDecay(dt: number, heat: number, isCooldown: boolean): void {
    const clampedHeat = Math.max(1, Math.min(6, Math.round(heat)));
    const searchSec = TUNING.searchSeconds[clampedHeat] ?? 18;
    if (isCooldown) {
      this.searchElapsedSec += dt;
      if (this.searchElapsedSec >= searchSec) {
        this.grid.fill(0);
        this.searchExpired = true;
        return;
      }
    } else {
      this.searchElapsedSec = 0;
      this.searchExpired = false;
    }

    const decayRate = isCooldown ? Math.log(30) / searchSec : 0.35 / searchSec;
    const decayFactor = Math.exp(-decayRate * dt);
    for (let i = 0; i < this.grid.length; i++) {
      const v = this.grid[i] * decayFactor;
      this.grid[i] = v < 0.01 ? 0 : v;
    }

    // Diffuse probability strictly along traversable road edges every 0.5s
    this.diffuseAccum += dt;
    if (this.diffuseAccum >= 0.5) {
      this.diffuseAccum = 0;
      this.scratchNext.set(this.grid);
      for (let cj = 0; cj < GRID_SPAN; cj++) {
        const gj = cj - HALF_BLOCKS;
        const row = cj * GRID_SPAN;
        for (let ci = 0; ci < GRID_SPAN; ci++) {
          const cur = this.grid[row + ci];
          if (cur < 0.14) continue;
          const gi = ci - HALF_BLOCKS;
          const spill = cur * 0.24;
          if (canTraverseGridEdge(gi, gj, 1, -1)) {
            const nk = row + ci - 1;
            this.scratchNext[nk] = Math.min(1, Math.max(this.scratchNext[nk], spill));
          }
          if (canTraverseGridEdge(gi, gj, 1, 1)) {
            const nk = row + ci + 1;
            this.scratchNext[nk] = Math.min(1, Math.max(this.scratchNext[nk], spill));
          }
          if (canTraverseGridEdge(gi, gj, 0, -1)) {
            const nk = row - GRID_SPAN + ci;
            this.scratchNext[nk] = Math.min(1, Math.max(this.scratchNext[nk], spill));
          }
          if (canTraverseGridEdge(gi, gj, 0, 1)) {
            const nk = row + GRID_SPAN + ci;
            this.scratchNext[nk] = Math.min(1, Math.max(this.scratchNext[nk], spill));
          }
        }
      }
      this.grid.set(this.scratchNext);
    }
  }

  sampleAt(x: number, z: number): number {
    const gi = Math.round(x / BLOCK_SIZE);
    const gj = Math.round(z / BLOCK_SIZE);
    return this.grid[this.idx(gi, gj)];
  }

  pickSearchTarget(
    copX: number,
    copZ: number,
    unitIndex: number,
    fallbackX: number,
    fallbackZ: number,
  ): { x: number; z: number; confidence: number } {
    let bestScore = 0;
    let bestX = fallbackX;
    let bestZ = fallbackZ;
    // Fan units along distinct compass branches radiating out from last known sighting
    const branchAngle = (unitIndex % 4) * (Math.PI * 0.5) + Math.floor(unitIndex / 4) * (Math.PI * 0.25);
    const bx = Math.cos(branchAngle);
    const bz = Math.sin(branchAngle);

    for (let cj = 0; cj < GRID_SPAN; cj++) {
      const gj = cj - HALF_BLOCKS;
      const wz = gj * BLOCK_SIZE;
      const row = cj * GRID_SPAN;
      for (let ci = 0; ci < GRID_SPAN; ci++) {
        const b = this.grid[row + ci];
        if (b <= 0.04) continue;
        const gi = ci - HALF_BLOCKS;
        const wx = gi * BLOCK_SIZE;
        const d = Math.hypot(wx - copX, wz - copZ);
        const relI = gi - this.lastSightGi;
        const relJ = gj - this.lastSightGj;
        const relMag = Math.hypot(relI, relJ);
        let branchFactor = unitIndex === 0 ? 1.0 : 0.42;
        if (relMag >= 0.75) {
          const align = (relI * bx + relJ * bz) / relMag; // -1 .. +1
          branchFactor = 0.52 + 0.73 * ((align + 1) * 0.5); // 0.52 .. 1.25
        }
        const utility = (b * branchFactor) / (1 + d / 560);
        if (utility > bestScore) {
          bestScore = utility;
          bestX = wx;
          bestZ = wz;
        }
      }
    }
    return { x: bestX, z: bestZ, confidence: bestScore };
  }

  fillDebugNodes(out: BeliefNode[], maxCount: number): number {
    let count = 0;
    for (let cj = 0; cj < GRID_SPAN; cj++) {
      const wz = (cj - HALF_BLOCKS) * BLOCK_SIZE;
      const row = cj * GRID_SPAN;
      for (let ci = 0; ci < GRID_SPAN; ci++) {
        const b = this.grid[row + ci];
        if (b < 0.08) continue;
        const wx = (ci - HALF_BLOCKS) * BLOCK_SIZE;
        if (count < maxCount) {
          out[count].x = wx;
          out[count].z = wz;
          out[count].score = b;
          count++;
        } else {
          let minIdx = 0;
          for (let k = 1; k < maxCount; k++) {
            if (out[k].score < out[minIdx].score) minIdx = k;
          }
          if (b > out[minIdx].score) {
            out[minIdx].x = wx;
            out[minIdx].z = wz;
            out[minIdx].score = b;
          }
        }
      }
    }
    return count;
  }

  getSummary(): { hotCells: number; maxScore: number } {
    let hotCells = 0;
    let maxScore = 0;
    for (let i = 0; i < this.grid.length; i++) {
      const b = this.grid[i];
      if (b >= 0.04) {
        hotCells++;
        if (b > maxScore) maxScore = b;
      }
    }
    return { hotCells, maxScore };
  }
}

export interface PredictiveRoadblockPlan {
  x: number;
  z: number;
  axis: 0 | 1; // 0 = road runs along Z (block horizontal X), 1 = road runs along X
  gapRight: boolean;
  includeSpikes: boolean;
  leadTimeSec: number;
}

function pointNearRoadHazard(x: number, z: number): boolean {
  // Never on intersections (both coordinates close to BLOCK_SIZE grid crossings)
  const dxGrid = Math.abs(x - Math.round(x / BLOCK_SIZE) * BLOCK_SIZE);
  const dzGrid = Math.abs(z - Math.round(z / BLOCK_SIZE) * BLOCK_SIZE);
  if (dxGrid < 24 && dzGrid < 24) return true;

  // Never in riverbanks or on narrow bridge decks
  if (Math.abs(z - RIVER_Z) < 68) return true;
  if (z > 1134 && z < 1246 && !isBridgeX(x)) return true;

  // Never inside or close to the Harbor tunnel
  if (
    Math.abs(x - TUNNEL_SPEC.x) < TUNNEL_SPEC.halfWidth + 16 &&
    z >= TUNNEL_SPEC.zMin - 45 &&
    z <= TUNNEL_SPEC.zMax + 45
  ) {
    return true;
  }

  // Never on or near Skyway ramps or Stunt ramps
  for (let i = 0; i < SKYWAY_RAMPS.length; i++) {
    const r = SKYWAY_RAMPS[i];
    if (Math.hypot(x - r.x, z - r.z) < r.length * 0.5 + 35) return true;
  }
  for (let i = 0; i < STUNT_RAMPS.length; i++) {
    const r = STUNT_RAMPS[i];
    if (Math.hypot(x - r.x, z - r.z) < r.length * 0.5 + 32) return true;
  }

  // Never inside Stadium bowl or Airport open tarmac
  if (Math.hypot(x - 1540, z - -280) < 220) return true;
  if (Math.hypot(x - -1820, z - -420) < 260) return true;

  return false;
}

export function hasClearRoadblockSightline(
  x: number,
  z: number,
  axis: 0 | 1,
  dirSign: number,
  minSightM = 80,
  heightFn: (hx: number, hz: number) => number = groundHeight,
): boolean {
  const s = dirSign >= 0 ? 1 : -1;
  const startX = x - (axis === 1 ? s * minSightM : 0);
  const startZ = z - (axis === 0 ? s * minSightM : 0);
  const h0 = heightFn(startX, startZ);
  const h1 = heightFn(x, z);

  // Sample every 16m along the 80m straight approach before the roadblock
  for (let d = 0; d <= minSightM; d += 16) {
    const sx = x - (axis === 1 ? s * d : 0);
    const sz = z - (axis === 0 ? s * d : 0);
    // Approach corridor must stay clear of tunnel/ramps/river
    if (
      Math.abs(sx - TUNNEL_SPEC.x) < TUNNEL_SPEC.halfWidth + 10 &&
      sz >= TUNNEL_SPEC.zMin - 20 &&
      sz <= TUNNEL_SPEC.zMax + 20
    ) {
      return false;
    }
    if (Math.abs(sz - RIVER_Z) < 62 && !isBridgeX(sx)) return false;
    for (let i = 0; i < SKYWAY_RAMPS.length; i++) {
      const r = SKYWAY_RAMPS[i];
      if (Math.hypot(sx - r.x, sz - r.z) < r.length * 0.5 + 12) return false;
    }
    if (d > 0 && d < minSightM) {
      const frac = 1 - d / minSightM; // 0 at start, 1 at roadblock
      const chordY = h0 + (h1 - h0) * frac;
      const actualY = heightFn(sx, sz);
      // Reject blind crests where the road humps up >= 0.85m above line of sight
      if (actualY - chordY >= 0.85) return false;
    }
  }
  return true;
}

export function planPredictiveRoadblock(
  px: number,
  pz: number,
  vx: number,
  vz: number,
  heading: number,
  heat: number,
  unlockedBoroughs: number,
  heightFn: (hx: number, hz: number) => number = groundHeight,
): PredictiveRoadblockPlan | null {
  if (heat < 2) return null;
  const speed = Math.hypot(vx, vz);
  const dirX = speed > 6 ? vx / speed : Math.sin(heading);
  const dirZ = speed > 6 ? vz / speed : Math.cos(heading);
  const axis: 0 | 1 = Math.abs(dirZ) >= Math.abs(dirX) ? 0 : 1;
  const sign = (axis === 0 ? Math.sign(dirZ || 1) : Math.sign(dirX || 1)) as 1 | -1;

  // 8-15s predictive lead distance, strictly >= 120m ahead
  const leadSec = Math.min(15, Math.max(8, 13 - heat * 0.6));
  const rawDist = Math.max(128, Math.min(340, Math.max(22, speed) * leadSec));

  const maxX = unlockedBoroughs >= 2 ? HALF_WORLD - 140 : 140;
  const minZ = unlockedBoroughs >= 4 ? -HALF_WORLD + 140 : -560;
  const maxZ = unlockedBoroughs >= 3 ? HALF_WORLD - 140 : 980;

  const fixedCoord = Math.round((axis === 0 ? px : pz) / BLOCK_SIZE) * BLOCK_SIZE;
  const baseAlong = axis === 0 ? pz : px;
  const startBlock =
    sign > 0
      ? Math.floor((baseAlong + rawDist) / BLOCK_SIZE)
      : Math.ceil((baseAlong + sign * rawDist) / BLOCK_SIZE);

  // Check up to 4 consecutive mid-block segments ahead for a clean >=80m sightline site
  for (let step = 0; step < 4; step++) {
    const blockIdx = startBlock + sign * step;
    // Place at 98m past upstream junction (~42m before next junction):
    // full [18m .. 98m] 80m straight approach stays clean of both intersections
    const candAlong = blockIdx * BLOCK_SIZE + sign * 98;
    const x0 = axis === 0 ? fixedCoord : candAlong;
    const z0 = axis === 0 ? candAlong : fixedCoord;

    if (x0 < -HALF_WORLD + 140 || x0 > maxX || z0 < minZ || z0 > maxZ) continue;
    const dist = Math.hypot(x0 - px, z0 - pz);
    if (dist < 120) continue;
    if (pointNearRoadHazard(x0, z0)) continue;
    if (!hasClearRoadblockSightline(x0, z0, axis, sign, 80, heightFn)) continue;

    return {
      x: x0,
      z: z0,
      axis,
      gapRight: ((Math.round(x0 + z0) >> 2) & 1) === 0,
      includeSpikes: heat >= 4,
      leadTimeSec: Math.max(4, Math.min(6, dist / Math.max(26, speed))),
    };
  }

  return null;
}

export function shouldReplanRoadblock(
  plan: PredictiveRoadblockPlan,
  px: number,
  pz: number,
  vx: number,
  vz: number,
  heading: number,
): boolean {
  const dx = plan.x - px;
  const dz = plan.z - pz;
  const dist = Math.hypot(dx, dz);
  if (dist < 18) return false;
  const speed = Math.hypot(vx, vz);
  const dirX = speed > 4 ? vx / speed : Math.sin(heading);
  const dirZ = speed > 4 ? vz / speed : Math.cos(heading);
  const cosAngle = (dirX * dx + dirZ * dz) / dist;
  return cosAngle < Math.cos(Math.PI / 4); // deviated > 45 deg
}

