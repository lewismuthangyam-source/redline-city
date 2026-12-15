import {
  BLOCK_SIZE,
  BRIDGES,
  HALF_BLOCKS,
  LANDMARKS,
  NAMED_ROUTES,
  RIVER_Z,
  SKYWAY_EAST_X,
  SKYWAY_NORTH_Z,
  SKYWAY_RAMPS,
  SKYWAY_SOUTH_Z,
  SKYWAY_WEST_X,
  SKYWAY_Y,
  STUNT_RAMPS,
  TUNING,
  TUNNEL_SPEC,
} from './constants';
import type { EventType, NamedRouteSpec, RoadLevel, SignalColor } from './types';

export interface SolidBoxCollider {
  x: number;
  z: number;
  hx: number;
  hz: number;
  level?: RoadLevel;
}

export function isOnSkywayCorridor(x: number, z: number, margin = 12): boolean {
  const onWest = Math.abs(x - SKYWAY_WEST_X) <= margin && z >= SKYWAY_SOUTH_Z - margin && z <= SKYWAY_NORTH_Z + margin;
  const onEast = Math.abs(x - SKYWAY_EAST_X) <= margin && z >= SKYWAY_SOUTH_Z - margin && z <= SKYWAY_NORTH_Z + margin;
  const onSouth = Math.abs(z - SKYWAY_SOUTH_Z) <= margin && x >= SKYWAY_WEST_X - margin && x <= SKYWAY_EAST_X + margin;
  const onNorth = Math.abs(z - SKYWAY_NORTH_Z) <= margin && x >= SKYWAY_WEST_X - margin && x <= SKYWAY_EAST_X + margin;
  return onWest || onEast || onSouth || onNorth;
}

export function getSkywayRampInfo(x: number, z: number): {
  onRamp: boolean;
  t: number; // 0 (ground) .. 1 (skyway)
  heightOffset: number;
} {
  for (const r of SKYWAY_RAMPS) {
    if (r.axis === 'z') {
      if (Math.abs(x - r.x) <= 13) {
        const minZ = r.dir === 1 ? r.z : r.z - r.length;
        const maxZ = r.dir === 1 ? r.z + r.length : r.z;
        if (z >= minZ && z <= maxZ) {
          const t = r.dir === 1 ? (z - minZ) / r.length : (maxZ - z) / r.length;
          return { onRamp: true, t, heightOffset: t * SKYWAY_Y };
        }
      }
    } else {
      if (Math.abs(z - r.z) <= 13) {
        const minX = r.dir === 1 ? r.x : r.x - r.length;
        const maxX = r.dir === 1 ? r.x + r.length : r.x;
        if (x >= minX && x <= maxX) {
          const t = r.dir === 1 ? (x - minX) / r.length : (maxX - x) / r.length;
          return { onRamp: true, t, heightOffset: t * SKYWAY_Y };
        }
      }
    }
  }
  return { onRamp: false, t: 0, heightOffset: 0 };
}

export function isInsideTunnel(x: number, z: number, level: RoadLevel = 0): boolean {
  if (level !== 0) return false;
  return (
    Math.abs(x - TUNNEL_SPEC.x) <= TUNNEL_SPEC.halfWidth &&
    z >= TUNNEL_SPEC.zMin &&
    z <= TUNNEL_SPEC.zMax
  );
}

export function getStuntRampLift(
  x: number,
  z: number,
  heading: number,
  speed: number,
): { onRamp: boolean; surfaceLift: number; launchVy: number } {
  for (const r of STUNT_RAMPS) {
    const along = r.axis === 'z' ? (z - r.z) * r.dir : (x - r.x) * r.dir;
    const cross = r.axis === 'z' ? Math.abs(x - r.x) : Math.abs(z - r.z);
    if (cross <= 8.5 && along >= 0 && along <= r.length) {
      const t = along / r.length;
      const surfaceLift = t * r.height;
      const rampAngle = r.axis === 'z' ? (r.dir > 0 ? 0 : Math.PI) : r.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      const aligned = Math.cos(heading - rampAngle) > 0.35;
      const launchVy = aligned && along > r.length - 4 && speed > 20 ? Math.min(18, speed * 0.28) : 0;
      return { onRamp: true, surfaceLift, launchVy };
    }
  }
  return { onRamp: false, surfaceLift: 0, launchVy: 0 };
}

export function isInsideLandmarkOpenPad(x: number, z: number): boolean {
  // Airport runway & tarmac open driving pad
  if (x >= -2020 && x <= -1540 && z >= -740 && z <= -100) return true;
  // Redline Stadium outer plaza ring
  const ds = Math.hypot(x - 1540, z + 280);
  if (ds >= 108 && ds <= 175) return true;
  // Port Vance University open quad perimeter
  if (x >= -1680 && x <= -1400 && z >= -1820 && z <= -1540) {
    return Math.hypot(x + 1540, z + 1680) > 48;
  }
  return false;
}

export const LANDMARK_COLLIDERS: SolidBoxCollider[] = [
  // Stadium inner bowl wall (solid structure — bounce if you hit the arena bowl!)
  { x: 1540, z: -280, hx: 98, hz: 98, level: 0 },
  // Airport Control Tower & Main Hangar
  { x: -1960, z: -600, hx: 22, hz: 22, level: 0 },
  { x: -1620, z: -620, hx: 36, hz: 22, level: 0 },
  // University Clocktower & Hall
  { x: -1540, z: -1680, hx: 34, hz: 34, level: 0 },
  // Broadcast Tower base pylon
  { x: 0, z: 2240, hx: 10, hz: 10, level: 0 },
];

export function stepVerticalSurface(
  x: number,
  z: number,
  baseGroundY: number,
  level: RoadLevel,
  y: number,
  vy: number,
  heading: number,
  speed: number,
  dt: number,
): {
  level: RoadLevel;
  y: number;
  vy: number;
  pitch: number;
  airborne: boolean;
  landedImpact: number;
} {
  const ramp = getSkywayRampInfo(x, z);
  const onDeck = isOnSkywayCorridor(x, z, ramp.onRamp ? 13.5 : 12.8);
  const stunt = getStuntRampLift(x, z, heading, speed);

  let nextLevel: RoadLevel = level;
  if (ramp.onRamp) {
    if (ramp.t > 0.62) nextLevel = 1;
    else if (ramp.t < 0.38) nextLevel = 0;
  } else if (nextLevel === 1 && !onDeck && y <= baseGroundY + 1.4) {
    nextLevel = 0;
  } else if (nextLevel === 0 && onDeck && y >= baseGroundY + SKYWAY_Y - 1.2) {
    nextLevel = 1;
  }

  let targetSurface = baseGroundY;
  if (ramp.onRamp) {
    targetSurface = baseGroundY + ramp.heightOffset;
  }
  if (nextLevel === 1 && onDeck) {
    targetSurface = Math.max(targetSurface, baseGroundY + SKYWAY_Y);
  } else if (stunt.onRamp) {
    targetSurface = Math.max(targetSurface, baseGroundY + stunt.surfaceLift);
  }

  let nextVy = vy;
  if (stunt.launchVy > 0 && vy < stunt.launchVy) {
    nextVy = stunt.launchVy;
  }

  let nextY = y;
  let airborne = false;
  let landedImpact = 0;

  if (nextY > targetSurface + 0.14 || nextVy > 0.5) {
    nextVy -= 28 * dt;
    nextY += nextVy * dt;
    if (nextY <= targetSurface) {
      landedImpact = Math.max(0, -nextVy);
      nextY = targetSurface;
      nextVy = 0;
    } else {
      airborne = true;
    }
  } else {
    nextY += (targetSurface - nextY) * Math.min(1, dt * 22);
    nextVy = 0;
  }

  const pitch = ramp.onRamp
    ? 0.085
    : stunt.onRamp
      ? 0.17
      : Math.max(-0.24, Math.min(0.24, nextVy * 0.015));

  return { level: nextLevel, y: nextY, vy: nextVy, pitch, airborne, landedImpact };
}

export function resolveCircleBoxImpulse(
  pos: { x: number; z: number },
  vel: { vx: number; vz: number },
  radius: number,
  box: SolidBoxCollider,
  restitution = 0.35,
): number {
  const cx = Math.max(box.x - box.hx, Math.min(box.x + box.hx, pos.x));
  const cz = Math.max(box.z - box.hz, Math.min(box.z + box.hz, pos.z));
  const dx = pos.x - cx;
  const dz = pos.z - cz;
  const distSq = dx * dx + dz * dz;
  if (distSq >= radius * radius) return 0;

  let nx = 0;
  let nz = 0;
  let overlap = 0;
  if (distSq > 1e-6) {
    const dist = Math.sqrt(distSq);
    nx = dx / dist;
    nz = dz / dist;
    overlap = radius - dist;
  } else {
    // Deep inside box — push out shortest axis
    const ox = box.hx + radius - Math.abs(pos.x - box.x);
    const oz = box.hz + radius - Math.abs(pos.z - box.z);
    if (ox < oz) {
      nx = pos.x >= box.x ? 1 : -1;
      overlap = ox;
    } else {
      nz = pos.z >= box.z ? 1 : -1;
      overlap = oz;
    }
  }

  pos.x += nx * overlap;
  pos.z += nz * overlap;

  const vn = vel.vx * nx + vel.vz * nz;
  if (vn < 0) {
    const imp = -vn;
    vel.vx -= (1 + restitution) * vn * nx;
    vel.vz -= (1 + restitution) * vn * nz;
    // Slight surface friction scrub
    vel.vx *= 0.92;
    vel.vz *= 0.92;
    return imp;
  }
  return 0.5;
}

export function resolveCarToCarCollision(
  aPos: { x: number; z: number },
  aVel: { vx: number; vz: number },
  bPos: { x: number; z: number },
  bVel: { vx: number; vz: number },
  minDist = 3.4,
  massRatio = 0.5,
): number {
  const dx = aPos.x - bPos.x;
  const dz = aPos.z - bPos.z;
  const d2 = dx * dx + dz * dz;
  if (d2 >= minDist * minDist || d2 < 1e-5) return 0;

  const d = Math.sqrt(d2);
  const nx = dx / d;
  const nz = dz / d;
  const pen = minDist - d;

  aPos.x += nx * pen * (1 - massRatio);
  aPos.z += nz * pen * (1 - massRatio);
  bPos.x -= nx * pen * massRatio;
  bPos.z -= nz * pen * massRatio;

  const rvx = aVel.vx - bVel.vx;
  const rvz = aVel.vz - bVel.vz;
  const relN = rvx * nx + rvz * nz;
  if (relN < 0) {
    const j = -(1 + 0.45) * relN;
    aVel.vx += nx * j * (1 - massRatio);
    aVel.vz += nz * j * (1 - massRatio);
    bVel.vx -= nx * j * massRatio;
    bVel.vz -= nz * j * massRatio;
    return -relN;
  }
  return 0;
}

/**
 * Road-Graph steering helper replacing brittle grid assumptions.
 * Routes AI across bridges, Skyway ramps, and grid intersections cleanly.
 */
export function nextRoadGraphTarget(
  fromX: number,
  fromZ: number,
  fromLevel: RoadLevel,
  toX: number,
  toZ: number,
  toLevel: RoadLevel,
): [number, number] {
  // If crossing Harbor River from ground level, pick nearest bridge
  if (fromLevel === 0 && (fromZ >= RIVER_Z) !== (toZ >= RIVER_Z)) {
    const bridgeX = BRIDGES.reduce((a, b) => (Math.abs(b - fromX) < Math.abs(a - fromX) ? b : a));
    if (Math.abs(fromX - bridgeX) > 13) {
      return [bridgeX, fromZ < RIVER_Z ? 1120 : 1260];
    }
  }

  // If elevated on Skyway and target is on ground far away, aim for nearest ramp
  if (fromLevel === 1 && toLevel === 0 && Math.hypot(toX - fromX, toZ - fromZ) > 220) {
    let bestRamp = SKYWAY_RAMPS[0];
    let bestD = 1e9;
    for (const r of SKYWAY_RAMPS) {
      const d = Math.hypot(r.x - fromX, r.z - fromZ);
      if (d < bestD) {
        bestD = d;
        bestRamp = r;
      }
    }
    return [bestRamp.x, bestRamp.z];
  }

  // Grid road graph node alignment
  const gx = Math.round(fromX / BLOCK_SIZE) * BLOCK_SIZE;
  const gz = Math.round(fromZ / BLOCK_SIZE) * BLOCK_SIZE;
  const dist = Math.hypot(toX - fromX, toZ - fromZ);
  const ex = Math.abs(fromX - gx) <= 12;
  const ez = Math.abs(fromZ - gz) <= 12;

  if (dist < 28 || (ex && Math.abs(toX - gx) <= 12) || (ez && Math.abs(toZ - gz) <= 12)) {
    return [toX, toZ];
  }
  if (ex && ez) {
    return Math.abs(toX - fromX) > Math.abs(toZ - fromZ)
      ? [gx + Math.sign(toX - fromX) * BLOCK_SIZE, gz]
      : [gx, gz + Math.sign(toZ - fromZ) * BLOCK_SIZE];
  }
  if (ex) {
    return [gx, toZ > fromZ ? Math.ceil(fromZ / BLOCK_SIZE) * BLOCK_SIZE : Math.floor(fromZ / BLOCK_SIZE) * BLOCK_SIZE];
  }
  return [toX > fromX ? Math.ceil(fromX / BLOCK_SIZE) * BLOCK_SIZE : Math.floor(fromX / BLOCK_SIZE) * BLOCK_SIZE, gz];
}

/**
 * Returns true for major avenue / arterial intersections that carry traffic signals.
 * Minor suburban / park / open-water nodes return false ('none' signal).
 */
export function isMajorSignalIntersection(gi: number, gj: number): boolean {
  if (Math.abs(gi) >= HALF_BLOCKS || Math.abs(gj) >= HALF_BLOCKS) return false;
  if (gj === 8 || gj === 9) return false; // Harbor river channel / bridge approach
  if ((gi >= -8 && gi <= -6 && gj >= -9 && gj <= -6) || (gi >= 6 && gi <= 8 && gj >= 4 && gj <= 6)) {
    return false;
  }
  return gi === 0 || gj === 0 || (Math.abs(gi) % 2 === 0 && Math.abs(gj) % 2 === 0);
}

/**
 * Deterministic Traffic Light cycle at major intersections:
 * 12s green -> 3s yellow -> 1.5s all-red per axis (33s full cycle).
 * Returns 'none' on minor junctions.
 */
export function getTrafficSignalAt(
  gi: number,
  gj: number,
  timeSec: number,
  axis: 0 | 1,
): SignalColor {
  if (!isMajorSignalIntersection(gi, gj)) return 'none';
  const { greenSec, yellowSec, allRedSec } = TUNING.signalCycle;
  const halfCycle = greenSec + yellowSec + allRedSec; // 16.5s
  const fullCycle = halfCycle * 2; // 33.0s
  const phaseOffset = ((Math.abs(gi * 7 + gj * 13) % 8) * 2.75);
  const tRaw = (timeSec + phaseOffset) % fullCycle;
  const cycle = tRaw < 0 ? tRaw + fullCycle : tRaw;
  if (axis === 0) {
    if (cycle < greenSec) return 'green';
    if (cycle < greenSec + yellowSec) return 'yellow';
    return 'red';
  }
  if (cycle >= halfCycle && cycle < halfCycle + greenSec) return 'green';
  if (cycle >= halfCycle + greenSec && cycle < halfCycle + greenSec + yellowSec) return 'yellow';
  return 'red';
}

export function pickNamedRouteForMode(
  category: EventType,
  unlockedBoroughs: number,
  preferIndex = 0,
): NamedRouteSpec {
  const accessible = NAMED_ROUTES.filter((r) => {
    if (unlockedBoroughs >= 4) return true;
    const maxW = Math.max(...r.waypoints.map((w) => w[1]));
    const minW = Math.min(...r.waypoints.map((w) => w[1]));
    const maxX = Math.max(...r.waypoints.map((w) => w[0]));
    if (unlockedBoroughs < 4 && minW < -630) return false;
    if (unlockedBoroughs < 3 && maxW > 1134) return false;
    if (unlockedBoroughs < 2 && maxX > 210) return false;
    return true;
  });

  const matching = accessible.filter((r) => r.category === category);
  const pool = matching.length > 0 ? matching : accessible.length > 0 ? accessible : NAMED_ROUTES;
  return pool[Math.abs(preferIndex) % pool.length];
}

export function getLandmarkAt(x: number, z: number) {
  for (const lm of LANDMARKS) {
    if (Math.hypot(x - lm.x, z - lm.z) < lm.radius) return lm;
  }
  return null;
}
