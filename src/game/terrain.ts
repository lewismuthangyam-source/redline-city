import {
  BLOCK_SIZE,
  BRIDGES,
  DISTRICT_NAMES,
  HALF_BLOCKS,
  HALF_WORLD,
  HILLS,
  RIVER_Z,
  SKYWAY_EAST_X,
  SKYWAY_NORTH_Z,
  SKYWAY_SOUTH_Z,
  SKYWAY_WEST_X,
} from './constants';
import { isInsideLandmarkOpenPad, isOnSkywayCorridor } from './roadGraph';
import type { RoadLevel } from './types';

export function randRange(a: number, b: number): number {
  return a + Math.random() * (b - a);
}

export function hash2d(n: number): number {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

export function angleDiff(a: number, b: number): number {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

export function isBridgeX(x: number): boolean {
  return BRIDGES.some((b) => Math.abs(x - b) <= 14);
}

export function groundHeight(x: number, z: number): number {
  let y = 0;
  for (let i = 0; i < HILLS.length; i++) {
    const hill = HILLS[i];
    const dx = x - hill[0];
    const dz = z - hill[1];
    const rad = hill[3];
    const d2 = dx * dx + dz * dz;
    if (d2 < rad * rad) {
      const d = Math.sqrt(d2);
      const c = Math.cos((Math.PI * d) / (2 * rad));
      y += hill[2] * c * c;
    }
  }
  if (z > 1134 && z < 1246 && !isBridgeX(x)) {
    y -= 7 * Math.min(1, Math.min(z - 1134, 1246 - z) / 10);
  }
  return y;
}

export function buildingGroundHeight(x: number, z: number): number {
  return (
    groundHeight(x, z) -
    Math.min(
      3.5,
      0.6 *
        Math.hypot(
          groundHeight(x + 26, z) - groundHeight(x - 26, z),
          groundHeight(x, z + 26) - groundHeight(x, z - 26),
        ),
    )
  );
}

export function districtAt(i: number, j: number): number {
  if (i < -HALF_BLOCKS || i >= HALF_BLOCKS || j < -HALF_BLOCKS || j >= HALF_BLOCKS) return 6;
  if (j === 8) return 7;
  if (j >= 9) return 5;
  if ((i >= -8 && i <= -6 && j >= -9 && j <= -6) || (i >= 6 && i <= 8 && j >= 4 && j <= 6)) return 4;
  if (i >= -4 && i <= 3 && j >= -4 && j <= 3) return 0;
  if (i >= 5 && j <= 3) return 2;
  if (i <= -5 || j <= -8) return 3;
  return 1;
}

export function districtNameAt(x: number, z: number): string {
  const idx = districtAt(Math.floor(x / BLOCK_SIZE), Math.floor(z / BLOCK_SIZE));
  return DISTRICT_NAMES[idx] ?? 'Midtown';
}

export function boroughAt(x: number, z: number): 0 | 1 | 2 | 3 {
  if (z >= 1134) return 2;
  if (z < -630) return 3;
  if (x > 210) return 1;
  return 0;
}

export function isHidingSpot(x: number, z: number): boolean {
  const gi = Math.round(x / BLOCK_SIZE);
  const gj = Math.round(z / BLOCK_SIZE);
  return (
    (hash2d(gi * 41 + gj * 19 + 7) < 0.14 &&
      Math.hypot(x - gi * BLOCK_SIZE, z - gj * BLOCK_SIZE) < 40) ||
    districtAt(Math.floor(x / BLOCK_SIZE), Math.floor(z / BLOCK_SIZE)) === 4
  );
}

export function isUnderBridge(x: number, z: number): boolean {
  return z > 1134 && z < 1246 && isBridgeX(x);
}

export function isSpeedCameraCell(gi: number, gj: number): boolean {
  return Math.abs(gi) <= HALF_BLOCKS - 1 && hash2d(gi * 17 + gj * 31 + 2) < 0.06;
}

export function isPursuitBreakerCell(gi: number, gj: number): boolean {
  return Math.abs(gi) <= HALF_BLOCKS - 1 && Math.abs(gj) <= HALF_BLOCKS - 1 && gj !== 8 && hash2d(gi * 29 + gj * 13 + 11) < 0.07;
}

/**
 * Clamps an entity position to level-specific road corridors (Level 0 streets vs Level 1 Skyway guardrails),
 * landmark open pads (Airport / Stadium / Campus), riverbanks, and locked borough borders.
 * Returns 0 if clear, 1 if clamped on X, 2 if clamped on Z, 3 if blocked by locked borough border.
 */
export function clampToRoadWalls(
  pos: { x: number; z: number },
  unlockedBoroughs = 4,
  level: RoadLevel = 0,
): 0 | 1 | 2 | 3 {
  const M = HALF_WORLD + 11;
  let e: 0 | 1 | 2 = 0;
  if (pos.x > M) {
    pos.x = M;
    e = 1;
  } else if (pos.x < -M) {
    pos.x = -M;
    e = 1;
  }
  if (pos.z > M) {
    pos.z = M;
    e = 2;
  } else if (pos.z < -M) {
    pos.z = -M;
    e = 2;
  }
  if (e) return e;

  // Enforce locked story borough boundaries for player exploration
  if (unlockedBoroughs < 4 && pos.z < -630) {
    pos.z = -630;
    return 3;
  }
  if (unlockedBoroughs < 3 && pos.z > 1134) {
    pos.z = 1134;
    return 3;
  }
  if (unlockedBoroughs < 2 && pos.x > 210) {
    pos.x = 210;
    return 3;
  }

  // Level 1: Elevated Skyway Deck has its own upper steel guardrails (completely independent of ground blocks!)
  if (level === 1) {
    if (isOnSkywayCorridor(pos.x, pos.z, 10.5)) return 0;
    // Clamp gently onto nearest Skyway ribbon guardrail
    const dWest = Math.abs(pos.x - SKYWAY_WEST_X);
    const dEast = Math.abs(pos.x - SKYWAY_EAST_X);
    const dSouth = Math.abs(pos.z - SKYWAY_SOUTH_Z);
    const dNorth = Math.abs(pos.z - SKYWAY_NORTH_Z);
    const minD = Math.min(dWest, dEast, dSouth, dNorth);
    if (minD === dWest || minD === dEast) {
      const targetX = dWest < dEast ? SKYWAY_WEST_X : SKYWAY_EAST_X;
      pos.x = targetX + Math.sign(pos.x - targetX || 1) * 10.5;
      if (pos.z < SKYWAY_SOUTH_Z - 10.5) pos.z = SKYWAY_SOUTH_Z - 10.5;
      if (pos.z > SKYWAY_NORTH_Z + 10.5) pos.z = SKYWAY_NORTH_Z + 10.5;
      return 1;
    }
    const targetZ = dSouth < dNorth ? SKYWAY_SOUTH_Z : SKYWAY_NORTH_Z;
    pos.z = targetZ + Math.sign(pos.z - targetZ || 1) * 10.5;
    if (pos.x < SKYWAY_WEST_X - 10.5) pos.x = SKYWAY_WEST_X - 10.5;
    if (pos.x > SKYWAY_EAST_X + 10.5) pos.x = SKYWAY_EAST_X + 10.5;
    return 2;
  }

  // Level 0 River check
  if (pos.z > 1134 && pos.z < 1246 && !isBridgeX(pos.x)) {
    pos.z = pos.z < RIVER_Z ? 1134 : 1246;
    return 2;
  }

  // Level 0 Open Landmark pads (Airport runways, Stadium ring plaza, University quad)
  if (isInsideLandmarkOpenPad(pos.x, pos.z)) return 0;

  const cx = Math.round(pos.x / BLOCK_SIZE) * BLOCK_SIZE;
  const cz = Math.round(pos.z / BLOCK_SIZE) * BLOCK_SIZE;
  const dx = pos.x - cx;
  const dz = pos.z - cz;
  const ax = Math.abs(dx);
  const az = Math.abs(dz);
  if (ax <= 12 || az <= 12) return 0;
  if (ax < az) {
    pos.x = cx + Math.sign(dx) * 12;
    return 1;
  }
  pos.z = cz + Math.sign(dz) * 12;
  return 2;
}

export function copTarget(
  copX: number,
  copZ: number,
  playerX: number,
  playerZ: number,
): [number, number] {
  if ((copZ >= RIVER_Z) === (playerZ >= RIVER_Z)) return [playerX, playerZ];
  const bridgeX = BRIDGES.reduce((a, v) => (Math.abs(v - copX) < Math.abs(a - copX) ? v : a));
  if (Math.abs(copX - bridgeX) <= 12) return [playerX, playerZ];
  return [bridgeX, copZ < RIVER_Z ? 1120 : 1260];
}

export function copAim(
  copX: number,
  copZ: number,
  playerX: number,
  playerZ: number,
  dist: number,
): [number, number] {
  const [tx, tz] = copTarget(copX, copZ, playerX, playerZ);
  const gx = Math.round(copX / BLOCK_SIZE) * BLOCK_SIZE;
  const gz = Math.round(copZ / BLOCK_SIZE) * BLOCK_SIZE;
  const ex = Math.abs(copX - gx) <= 12;
  const ez = Math.abs(copZ - gz) <= 12;
  if (dist < 20 || (ex && Math.abs(tx - gx) <= 12) || (ez && Math.abs(tz - gz) <= 12)) {
    return [tx, tz];
  }
  if (ex && ez) {
    return Math.abs(tx - copX) > Math.abs(tz - copZ)
      ? [gx + Math.sign(tx - copX) * BLOCK_SIZE, gz]
      : [gx, gz + Math.sign(tz - copZ) * BLOCK_SIZE];
  }
  if (ex) {
    return [gx, tz > copZ ? Math.ceil(copZ / BLOCK_SIZE) * BLOCK_SIZE : Math.floor(copZ / BLOCK_SIZE) * BLOCK_SIZE];
  }
  return [tx > copX ? Math.ceil(copX / BLOCK_SIZE) * BLOCK_SIZE : Math.floor(copX / BLOCK_SIZE) * BLOCK_SIZE, gz];
}
