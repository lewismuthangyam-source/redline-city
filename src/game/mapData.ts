import {
  BLACKLIST,
  BLOCK_SIZE,
  BOROUGHS,
  BRIDGES,
  HALF_BLOCKS,
  HALF_WORLD,
  LANDMARKS,
  NAMED_ROUTES,
  RIVER_Z,
  SKYWAY_EAST_X,
  SKYWAY_NORTH_Z,
  SKYWAY_RAMPS,
  SKYWAY_SOUTH_Z,
  SKYWAY_WEST_X,
  TUNNEL_SPEC,
  WORLD_PLACES,
} from './constants';
import { isRivalChallengeReady, nextBlacklistChallenge } from './rules';
import { boroughAt, districtAt, hash2d, isBridgeX } from './terrain';
import type { RoadLevel, SaveState } from './types';

export const MAP_WORLD_SPAN = HALF_WORLD * 2; // 5600m (-2800 .. +2800)

export interface MapViewportState {
  width: number;
  height: number;
  centerX: number; // world X at viewport center
  centerZ: number; // world Z at viewport center
  zoom: number; // CSS pixels per world meter
}

export type MapPoiCategory =
  | 'race'
  | 'rival'
  | 'safehouse'
  | 'repair'
  | 'parts'
  | 'dealership'
  | 'hiding'
  | 'landmark';

export interface MapPoiItem {
  id: string;
  name: string;
  category: MapPoiCategory;
  typeLabel: string;
  x: number;
  z: number;
  boroughIndex: 0 | 1 | 2 | 3;
  desc: string;
  locked: boolean;
  lockReason: string | null;
  routeId?: string;
  placeId?: string;
  landmarkKind?: 'airport' | 'stadium' | 'college' | 'tower';
  waypoints?: ReadonlyArray<readonly [number, number, RoadLevel]>;
  lengthKm?: number;
  laps?: number;
  importance: 1 | 2 | 3; // 1 = always prominent, 2 = medium zoom+, 3 = close zoom/filtered
}

export interface RoadGpsRouteResult {
  points: Array<[number, number]>;
  distanceM: number;
  usesBridgeOrTunnel: boolean;
  usesSkyway: boolean;
}

/**
 * Normalized map coordinates u, v in [0, 1].
 * World +X (East) maps left->right (u: 0->1).
 * World +Z (North) maps bottom->top (v: 1->0 so screen top is North +Z).
 */
export function worldToMapNorm(wx: number, wz: number): { u: number; v: number } {
  return {
    u: (wx + HALF_WORLD) / MAP_WORLD_SPAN,
    v: (HALF_WORLD - wz) / MAP_WORLD_SPAN,
  };
}

export function mapNormToWorld(u: number, v: number): { x: number; z: number } {
  return {
    x: u * MAP_WORLD_SPAN - HALF_WORLD,
    z: HALF_WORLD - v * MAP_WORLD_SPAN,
  };
}

export function worldToMapScreen(
  wx: number,
  wz: number,
  view: MapViewportState,
): { sx: number; sy: number } {
  return {
    sx: view.width * 0.5 + (wx - view.centerX) * view.zoom,
    sy: view.height * 0.5 - (wz - view.centerZ) * view.zoom,
  };
}

export function mapScreenToWorld(
  sx: number,
  sy: number,
  view: MapViewportState,
): { x: number; z: number } {
  return {
    x: view.centerX + (sx - view.width * 0.5) / view.zoom,
    z: view.centerZ - (sy - view.height * 0.5) / view.zoom,
  };
}

export function clampMapCenter(
  centerX: number,
  centerZ: number,
): { centerX: number; centerZ: number } {
  const pad = 220;
  return {
    centerX: Math.max(-HALF_WORLD - pad, Math.min(HALF_WORLD + pad, centerX)),
    centerZ: Math.max(-HALF_WORLD - pad, Math.min(HALF_WORLD + pad, centerZ)),
  };
}

export function zoomMapAtPoint(
  view: MapViewportState,
  anchorSx: number,
  anchorSy: number,
  nextZoom: number,
  minZoom = 0.08,
  maxZoom = 1.6,
): MapViewportState {
  const clampedZoom = Math.max(minZoom, Math.min(maxZoom, nextZoom));
  const worldBefore = mapScreenToWorld(anchorSx, anchorSy, view);
  const dx = (anchorSx - view.width * 0.5) / clampedZoom;
  const dz = (anchorSy - view.height * 0.5) / clampedZoom;
  const clamped = clampMapCenter(worldBefore.x - dx, worldBefore.z + dz);
  return {
    ...view,
    zoom: clampedZoom,
    centerX: clamped.centerX,
    centerZ: clamped.centerZ,
  };
}

/**
 * Minimap visible radius scales outward cleanly with speed (210m standstill -> 420m at 280+ km/h).
 */
export function computeMinimapViewRangeM(speedKmh: number, heat = 0): number {
  const t = Math.max(0, Math.min(1, speedKmh / 270));
  const eased = 1 - (1 - t) * (1 - t);
  const heatExtra = heat > 0 ? 28 : 0;
  return 210 + eased * 205 + heatExtra;
}

/**
 * Projects world coordinates into Heading-Up circular minimap pixels.
 * Uses the exact 3D camera forward F=(sin h, cos h) and right R=(-cos h, sin h) axes
 * so objects seen to the right in 3D appear on the right of the circular minimap.
 */
export function worldToMinimapLocal(
  wx: number,
  wz: number,
  px: number,
  pz: number,
  headingRad: number,
  pxPerMeter: number,
  centerX: number,
  centerY: number,
): { x: number; y: number; distPx: number } {
  const dx = wx - px;
  const dz = wz - pz;
  const cosH = Math.cos(headingRad);
  const sinH = Math.sin(headingRad);
  const rightM = -dx * cosH + dz * sinH;
  const aheadM = dx * sinH + dz * cosH;
  const lx = rightM * pxPerMeter;
  const ly = -aheadM * pxPerMeter;
  return {
    x: centerX + lx,
    y: centerY + ly,
    distPx: Math.hypot(lx, ly),
  };
}

export function pinToMinimapRim(
  sx: number,
  sy: number,
  centerX: number,
  centerY: number,
  rimRadius: number,
): { x: number; y: number; angleRad: number; clamped: boolean } {
  const lx = sx - centerX;
  const ly = sy - centerY;
  const dist = Math.hypot(lx, ly);
  const angleRad = Math.atan2(ly, lx);
  if (dist <= rimRadius || dist < 1e-5) {
    return { x: sx, y: sy, angleRad, clamped: false };
  }
  return {
    x: centerX + (lx / dist) * rimRadius,
    y: centerY + (ly / dist) * rimRadius,
    angleRad,
    clamped: true,
  };
}

export function computeMinimapNorthPos(
  headingRad: number,
  centerX: number,
  centerY: number,
  rimRadius: number,
): { x: number; y: number } {
  // True North is world +Z unit vector (dx = 0, dz = 1)
  const right = Math.sin(headingRad);
  const ahead = Math.cos(headingRad);
  return {
    x: centerX + right * rimRadius,
    y: centerY - ahead * rimRadius,
  };
}

// ==================== GRID & ROAD-GRAPH GPS PATHFINDER ====================

const GRID_DIM = HALF_BLOCKS * 2 + 1; // 41
const GROUND_COUNT = GRID_DIM * GRID_DIM; // 1681

const SKY_MIN_I = Math.round(SKYWAY_WEST_X / BLOCK_SIZE); // -5
const SKY_MAX_I = Math.round(SKYWAY_EAST_X / BLOCK_SIZE); // 5
const SKY_MIN_J = Math.round(SKYWAY_SOUTH_Z / BLOCK_SIZE); // 4
const SKY_MAX_J = Math.round(SKYWAY_NORTH_Z / BLOCK_SIZE); // 12

function isGridRoadNodeValid(gi: number, gj: number): boolean {
  if (gi < -HALF_BLOCKS || gi > HALF_BLOCKS || gj < -HALF_BLOCKS || gj > HALF_BLOCKS) return false;
  // Stadium inner bowl collider at (1540, -280) = (11, -2)
  if (gi === 11 && gj === -2) return false;
  return true;
}

function isBridgeGridColumn(gi: number): boolean {
  const x = gi * BLOCK_SIZE;
  return BRIDGES.some((b) => Math.abs(b - x) <= 14);
}

function isSkywayGridCoord(gi: number, gj: number): boolean {
  const onVert = (gi === SKY_MIN_I || gi === SKY_MAX_I) && gj >= SKY_MIN_J && gj <= SKY_MAX_J;
  const onHoriz = (gj === SKY_MIN_J || gj === SKY_MAX_J) && gi >= SKY_MIN_I && gi <= SKY_MAX_I;
  return onVert || onHoriz;
}

export function snapWorldToNearestRoad(
  wx: number,
  wz: number,
  level: RoadLevel = 0,
): { x: number; z: number; gi: number; gj: number; level: RoadLevel } {
  const clampedX = Math.max(-HALF_WORLD, Math.min(HALF_WORLD, wx));
  const clampedZ = Math.max(-HALF_WORLD, Math.min(HALF_WORLD, wz));

  if (level === 1) {
    const dWest = Math.abs(clampedX - SKYWAY_WEST_X);
    const dEast = Math.abs(clampedX - SKYWAY_EAST_X);
    const dSouth = Math.abs(clampedZ - SKYWAY_SOUTH_Z);
    const dNorth = Math.abs(clampedZ - SKYWAY_NORTH_Z);
    const minD = Math.min(dWest, dEast, dSouth, dNorth);
    let sx = clampedX;
    let sz = clampedZ;
    if (minD === dWest || minD === dEast) {
      sx = dWest < dEast ? SKYWAY_WEST_X : SKYWAY_EAST_X;
      sz = Math.max(SKYWAY_SOUTH_Z, Math.min(SKYWAY_NORTH_Z, clampedZ));
    } else {
      sz = dSouth < dNorth ? SKYWAY_SOUTH_Z : SKYWAY_NORTH_Z;
      sx = Math.max(SKYWAY_WEST_X, Math.min(SKYWAY_EAST_X, clampedX));
    }
    const gi = Math.round(sx / BLOCK_SIZE);
    const gj = Math.round(sz / BLOCK_SIZE);
    return { x: gi * BLOCK_SIZE, z: gj * BLOCK_SIZE, gi, gj, level: 1 };
  }

  let bestGi = Math.max(-HALF_BLOCKS, Math.min(HALF_BLOCKS, Math.round(clampedX / BLOCK_SIZE)));
  let bestGj = Math.max(-HALF_BLOCKS, Math.min(HALF_BLOCKS, Math.round(clampedZ / BLOCK_SIZE)));

  // If clicked in Harbor River channel between j=8 (1120) and j=9 (1260) away from a bridge,
  // snap cleanly onto the nearer riverbank street.
  if (clampedZ > 1134 && clampedZ < 1246 && !isBridgeX(clampedX)) {
    bestGj = clampedZ < RIVER_Z ? 8 : 9;
  }

  if (!isGridRoadNodeValid(bestGi, bestGj)) {
    bestGj = bestGj - 1;
  }

  // Snap to nearest street line (either vertical avenue gi*BLOCK_SIZE or horizontal street gj*BLOCK_SIZE)
  const gx = bestGi * BLOCK_SIZE;
  const gz = bestGj * BLOCK_SIZE;
  const onRiverStrip = clampedZ > 1134 && clampedZ < 1246 && !isBridgeX(clampedX);
  if (onRiverStrip) {
    return { x: clampedX, z: bestGj * BLOCK_SIZE, gi: bestGi, gj: bestGj, level: 0 };
  }
  if (Math.abs(clampedX - gx) <= Math.abs(clampedZ - gz)) {
    return { x: gx, z: clampedZ, gi: bestGi, gj: bestGj, level: 0 };
  }
  return { x: clampedX, z: gz, gi: bestGi, gj: bestGj, level: 0 };
}

function encodeNode(gi: number, gj: number, level: RoadLevel): number {
  const idx = (gi + HALF_BLOCKS) * GRID_DIM + (gj + HALF_BLOCKS);
  return level === 0 ? idx : GROUND_COUNT + idx;
}

function decodeNode(id: number): { gi: number; gj: number; level: RoadLevel } {
  const level: RoadLevel = id >= GROUND_COUNT ? 1 : 0;
  const local = id >= GROUND_COUNT ? id - GROUND_COUNT : id;
  const i = Math.floor(local / GRID_DIM);
  const j = local % GRID_DIM;
  return { gi: i - HALF_BLOCKS, gj: j - HALF_BLOCKS, level };
}

function isMajorArterialCell(gi: number, gj: number): boolean {
  return gi === 0 || gj === 0 || (Math.abs(gi) % 2 === 0 && Math.abs(gj) % 2 === 0);
}

export function computePolylineLengthM(points: ReadonlyArray<readonly [number, number]>): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  }
  return total;
}

/**
 * A* road-graph GPS route solver (read-only navigation path, does not alter simulation physics).
 * Respects Harbor River water barrier (bridges + Harbor Tunnel only), Stadium inner bowl,
 * and elevated Skyway ramps.
 */
export function computeRoadGpsRoute(
  fromX: number,
  fromZ: number,
  fromLevel: RoadLevel,
  toX: number,
  toZ: number,
  toLevel: RoadLevel = 0,
): RoadGpsRouteResult {
  const startSnap = snapWorldToNearestRoad(fromX, fromZ, fromLevel);
  const goalSnap = snapWorldToNearestRoad(toX, toZ, toLevel);

  const startNode = encodeNode(startSnap.gi, startSnap.gj, startSnap.level);
  const goalNode = encodeNode(goalSnap.gi, goalSnap.gj, goalSnap.level);

  const goalWx = goalSnap.gi * BLOCK_SIZE;
  const goalWz = goalSnap.gj * BLOCK_SIZE;

  const totalNodes = GROUND_COUNT * 2;
  const gScore = new Float32Array(totalNodes);
  gScore.fill(1e12);
  const parent = new Int32Array(totalNodes);
  parent.fill(-1);
  const closed = new Uint8Array(totalNodes);

  // Binary min-heap for fast < 0.5ms A* queries
  const heapNodes: number[] = [];
  const heapF: number[] = [];
  const pushHeap = (node: number, f: number) => {
    let idx = heapNodes.length;
    heapNodes.push(node);
    heapF.push(f);
    while (idx > 0) {
      const p = (idx - 1) >> 1;
      if (heapF[p] <= heapF[idx]) break;
      [heapNodes[p], heapNodes[idx]] = [heapNodes[idx], heapNodes[p]];
      [heapF[p], heapF[idx]] = [heapF[idx], heapF[p]];
      idx = p;
    }
  };
  const popHeap = (): number => {
    const top = heapNodes[0];
    const lastN = heapNodes.pop()!;
    const lastF = heapF.pop()!;
    if (heapNodes.length > 0) {
      heapNodes[0] = lastN;
      heapF[0] = lastF;
      let idx = 0;
      const len = heapNodes.length;
      while (true) {
        const l = idx * 2 + 1;
        const r = l + 1;
        let sm = idx;
        if (l < len && heapF[l] < heapF[sm]) sm = l;
        if (r < len && heapF[r] < heapF[sm]) sm = r;
        if (sm === idx) break;
        [heapNodes[idx], heapNodes[sm]] = [heapNodes[sm], heapNodes[idx]];
        [heapF[idx], heapF[sm]] = [heapF[sm], heapF[idx]];
        idx = sm;
      }
    }
    return top;
  };

  gScore[startNode] = 0;
  const h0 = Math.hypot(goalWx - startSnap.gi * BLOCK_SIZE, goalWz - startSnap.gj * BLOCK_SIZE) * 0.78;
  pushHeap(startNode, h0);

  let found = false;
  let expanded = 0;

  while (heapNodes.length > 0 && expanded < 4500) {
    const cur = popHeap();
    if (closed[cur]) continue;
    closed[cur] = 1;
    expanded++;
    if (cur === goalNode) {
      found = true;
      break;
    }

    const { gi, gj, level } = decodeNode(cur);
    const curG = gScore[cur];

    const tryNeighbor = (ni: number, nj: number, nLevel: RoadLevel, costMult: number) => {
      if (nLevel === 0 && !isGridRoadNodeValid(ni, nj)) return;
      if (nLevel === 1 && !isSkywayGridCoord(ni, nj)) return;
      const nb = encodeNode(ni, nj, nLevel);
      if (closed[nb]) return;

      const stepDist =
        level !== nLevel
          ? BLOCK_SIZE * 1.02
          : (Math.abs(ni - gi) + Math.abs(nj - gj)) * BLOCK_SIZE;
      const candG = curG + stepDist * costMult;
      if (candG < gScore[nb]) {
        gScore[nb] = candG;
        parent[nb] = cur;
        const nx = ni * BLOCK_SIZE;
        const nz = nj * BLOCK_SIZE;
        const heur = Math.hypot(goalWx - nx, goalWz - nz) * 0.78;
        pushHeap(nb, candG + heur);
      }
    };

    if (level === 0) {
      // Cardinal ground street neighbors
      const dirs: ReadonlyArray<readonly [number, number]> = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      for (const [di, dj] of dirs) {
        const ni = gi + di;
        const nj = gj + dj;
        if (!isGridRoadNodeValid(ni, nj)) continue;
        // River crossing barrier between gj=8 (z=1120) and gj=9 (z=1260): bridges/tunnel only!
        if ((gj === 8 && nj === 9) || (gj === 9 && nj === 8)) {
          if (!isBridgeGridColumn(gi)) continue;
        }
        const arterialBias =
          isMajorArterialCell(gi, gj) && isMajorArterialCell(ni, nj) ? 0.86 : 1.0;
        tryNeighbor(ni, nj, 0, arterialBias);
      }

      // Skyway on-ramps Ground -> Level 1
      for (const r of SKYWAY_RAMPS) {
        const rxI = Math.round(r.x / BLOCK_SIZE);
        const rzJ = Math.round(r.z / BLOCK_SIZE);
        if (gi === rxI && gj === rzJ) {
          const onSkyI = r.axis === 'x' ? rxI + r.dir : rxI;
          const onSkyJ = r.axis === 'z' ? rzJ + r.dir : rzJ;
          tryNeighbor(onSkyI, onSkyJ, 1, 0.92);
        }
      }
    } else {
      // Skyway perimeter neighbors (Level 1 elevated expressway)
      if (gi === SKY_MIN_I || gi === SKY_MAX_I) {
        if (gj + 1 <= SKY_MAX_J) tryNeighbor(gi, gj + 1, 1, 0.78);
        if (gj - 1 >= SKY_MIN_J) tryNeighbor(gi, gj - 1, 1, 0.78);
      }
      if (gj === SKY_MIN_J || gj === SKY_MAX_J) {
        if (gi + 1 <= SKY_MAX_I) tryNeighbor(gi + 1, gj, 1, 0.78);
        if (gi - 1 >= SKY_MIN_I) tryNeighbor(gi - 1, gj, 1, 0.78);
      }
      // Skyway off-ramps Level 1 -> Ground
      for (const r of SKYWAY_RAMPS) {
        const rxI = Math.round(r.x / BLOCK_SIZE);
        const rzJ = Math.round(r.z / BLOCK_SIZE);
        const onSkyI = r.axis === 'x' ? rxI + r.dir : rxI;
        const onSkyJ = r.axis === 'z' ? rzJ + r.dir : rzJ;
        if (gi === onSkyI && gj === onSkyJ) {
          tryNeighbor(rxI, rzJ, 0, 0.94);
        }
      }
    }
  }

  const rawPoints: Array<[number, number]> = [];
  let usesSkyway = fromLevel === 1 || toLevel === 1;
  let usesBridgeOrTunnel = false;

  if (found) {
    const chain: Array<{ gi: number; gj: number; level: RoadLevel }> = [];
    let cur = goalNode;
    while (cur !== -1) {
      const dec = decodeNode(cur);
      chain.push(dec);
      if (dec.level === 1) usesSkyway = true;
      cur = parent[cur];
    }
    chain.reverse();

    rawPoints.push([fromX, fromZ]);
    if (
      Math.hypot(startSnap.x - fromX, startSnap.z - fromZ) > 2 &&
      Math.hypot(startSnap.x - chain[0].gi * BLOCK_SIZE, startSnap.z - chain[0].gj * BLOCK_SIZE) > 2
    ) {
      rawPoints.push([startSnap.x, startSnap.z]);
    }
    for (let k = 0; k < chain.length; k++) {
      const node = chain[k];
      const nx = node.gi * BLOCK_SIZE;
      const nz = node.gj * BLOCK_SIZE;
      if (k > 0) {
        const prev = chain[k - 1];
        if (
          (prev.gj === 8 && node.gj === 9) ||
          (prev.gj === 9 && node.gj === 8) ||
          (Math.abs(nx - TUNNEL_SPEC.x) < 16 && nz >= TUNNEL_SPEC.zMin && nz <= TUNNEL_SPEC.zMax)
        ) {
          usesBridgeOrTunnel = true;
        }
      }
      rawPoints.push([nx, nz]);
    }
    if (Math.hypot(goalSnap.x - toX, goalSnap.z - toZ) > 2) {
      rawPoints.push([goalSnap.x, goalSnap.z]);
    }
    rawPoints.push([toX, toZ]);
  } else {
    rawPoints.push([fromX, fromZ], [toX, toZ]);
  }

  // Simplify near-duplicate & strictly collinear intermediate vertices
  const points: Array<[number, number]> = [];
  for (const pt of rawPoints) {
    const last = points[points.length - 1];
    if (last && Math.hypot(pt[0] - last[0], pt[1] - last[1]) < 3) continue;
    points.push(pt);
    while (points.length >= 3) {
      const a = points[points.length - 3];
      const b = points[points.length - 2];
      const c = points[points.length - 1];
      const cross = Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]));
      const dot = (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]);
      if (cross < 1e-2 && dot >= 0) {
        points.splice(points.length - 2, 1);
      } else {
        break;
      }
    }
  }

  if (points.length === 0) points.push([fromX, fromZ], [toX, toZ]);
  if (points.length === 1) points.push([toX, toZ]);

  return {
    points,
    distanceM: Math.round(computePolylineLengthM(points)),
    usesBridgeOrTunnel,
    usesSkyway,
  };
}

// ==================== CITY POI & DETERMINISTIC SPOTS CATALOG ====================

const HIDING_SPOT_COORDS: Array<{ x: number; z: number; gi: number; gj: number; boroughIndex: 0 | 1 | 2 | 3 }> = [];
const REPAIR_BAY_COORDS: Array<{ x: number; z: number; gi: number; gj: number; boroughIndex: 0 | 1 | 2 | 3 }> = [];

for (let i = -HALF_BLOCKS + 1; i <= HALF_BLOCKS - 1; i++) {
  for (let j = -HALF_BLOCKS + 1; j <= HALF_BLOCKS - 1; j++) {
    if (j === 8) continue;
    const x = i * BLOCK_SIZE;
    const z = j * BLOCK_SIZE;
    if (hash2d(i * 41 + j * 19 + 7) < 0.14) {
      HIDING_SPOT_COORDS.push({ x, z, gi: i, gj: j, boroughIndex: boroughAt(x, z) });
    }
    if (districtAt(i, j) < 6 && hash2d(i * 53 + j * 29 + 3) < 0.2) {
      const sx = (i + 0.5) * BLOCK_SIZE + 10;
      const sz = j * BLOCK_SIZE + 7;
      REPAIR_BAY_COORDS.push({ x: sx, z: sz, gi: i, gj: j, boroughIndex: boroughAt(sx, sz) });
    }
  }
}

// Park cooldown centers
HIDING_SPOT_COORDS.push(
  { x: -7 * BLOCK_SIZE, z: -7 * BLOCK_SIZE, gi: -7, gj: -7, boroughIndex: 3 },
  { x: 7 * BLOCK_SIZE, z: 5 * BLOCK_SIZE, gi: 7, gj: 5, boroughIndex: 1 },
);

export function getDeterministicHidingSpots() {
  return HIDING_SPOT_COORDS;
}

export function getDeterministicRepairBays() {
  return REPAIR_BAY_COORDS;
}

// Curated prominent service bays (2 per borough) plus detailed bays at closer zoom
const RIVAL_MAP_ANCHORS: ReadonlyArray<readonly [number, number]> = [
  [-280, 140],   // #15 Latch (Rustwater)
  [-1120, -280], // #14 Vex (Airport approach)
  [-560, -420],  // #13 Kade (Rustwater industrial)
  [140, 280],    // #12 Scrap (Border Captain)
  [1120, -140],  // #11 Mara Quill (Stadium)
  [560, 700],    // #10 Juno (Midtown)
  [980, 420],    // #9 Raze (Midtown)
  [700, 980],    // #8 Mirage (Skyway Captain)
  [-420, 1540],  // #7 Sable (Glasswall)
  [280, 1680],   // #6 Orin (Glasswall)
  [0, 1820],     // #5 Valkyrie (Crestline gate Captain)
  [-980, -1260], // #4 Tessa Vale (University switchbacks)
  [-280, -1400], // #3 Dex Maro (Crestline)
  [700, -1120],  // #2 Warden (Crestline)
  [0, -1680],    // #1 Sovereign (Crestline summit)
];

function boroughLockText(boroughIndex: 0 | 1 | 2 | 3): string {
  const b = BOROUGHS[boroughIndex];
  return b.unlockRivalName ? `Defeat ${b.unlockRivalName} to unlock ${b.name}` : `${b.name} Locked`;
}

export function collectCityPois(
  save: SaveState,
  unlockedBoroughs: number,
  activeStreetRacer?: { x: number; z: number; name: string } | null,
): MapPoiItem[] {
  const items: MapPoiItem[] = [];
  const openWorld = save.openWorld;

  // 1. Named Events / Races (8 routes)
  for (const r of NAMED_ROUTES) {
    const start = r.waypoints[0];
    const bIdx = boroughAt(start[0], start[1]);
    const crossesLocked =
      !openWorld &&
      r.waypoints.some((w) => boroughAt(w[0], w[1]) >= unlockedBoroughs);
    const lockBorough = r.waypoints
      .map((w) => boroughAt(w[0], w[1]))
      .find((b) => b >= unlockedBoroughs);
    items.push({
      id: r.id,
      name: r.name,
      category: 'race',
      typeLabel: `${r.category.toUpperCase()} · ${r.lengthKm} km`,
      x: start[0],
      z: start[1],
      boroughIndex: bIdx,
      desc: r.desc,
      locked: crossesLocked,
      lockReason: crossesLocked && lockBorough !== undefined ? boroughLockText(lockBorough) : null,
      routeId: r.id,
      waypoints: r.waypoints,
      lengthKm: r.lengthKm,
      laps: r.laps,
      importance: 1,
    });
  }

  // 2. Active Next Blacklist Rival + Live Street Racer
  const nextBl = nextBlacklistChallenge(save);
  if (nextBl) {
    const rival = BLACKLIST[nextBl.rivalIndex];
    const anchor = RIVAL_MAP_ANCHORS[nextBl.rivalIndex] ?? [0, 0];
    const bIdx = boroughAt(anchor[0], anchor[1]);
    const ready = isRivalChallengeReady(save, nextBl.rivalIndex);
    const boroughLocked = !openWorld && bIdx >= unlockedBoroughs;
    let lockReason: string | null = null;
    if (boroughLocked) {
      lockReason = boroughLockText(bIdx);
    } else if (!ready) {
      const missing: string[] = [];
      if ((save.ms | 0) < rival.requiredMilestones) {
        missing.push(`${rival.requiredMilestones} Milestones`);
      }
      if ((save.bty | 0) < rival.requiredBounty) {
        missing.push(`$${rival.requiredBounty.toLocaleString()} Bounty`);
      }
      if (nextBl.rivalIndex > 0 && (save.bl[nextBl.rivalIndex - 1] | 0) < 3) {
        missing.push(`Beat #${BLACKLIST[nextBl.rivalIndex - 1].rank} ${BLACKLIST[nextBl.rivalIndex - 1].name}`);
      }
      lockReason = missing.length > 0 ? `Requires ${missing.join(' · ')}` : null;
    }
    items.push({
      id: `rival-${rival.rank}`,
      name: `Blacklist #${rival.rank} ${rival.name}`,
      category: 'rival',
      typeLabel: `${rival.alias} · ${rival.signatureCar}`,
      x: anchor[0],
      z: anchor[1],
      boroughIndex: bIdx,
      desc: `Event ${nextBl.eventIndex + 1}/3 · ${rival.quote}`,
      locked: boroughLocked || !ready,
      lockReason,
      importance: 1,
    });
  }

  if (activeStreetRacer) {
    const bIdx = boroughAt(activeStreetRacer.x, activeStreetRacer.z);
    items.push({
      id: 'live-street-racer',
      name: `Outrun: ${activeStreetRacer.name}`,
      category: 'rival',
      typeLabel: 'Roaming Street Rival',
      x: activeStreetRacer.x,
      z: activeStreetRacer.z,
      boroughIndex: bIdx,
      desc: 'Flash headlights [L] nearby for a $1,800+ Outrun Duel.',
      locked: false,
      lockReason: null,
      importance: 1,
    });
  }

  // 3. World Places: Safehouses, Dealerships, Parts (One-Stop Shops)
  for (const wp of WORLD_PLACES) {
    const locked = !openWorld && wp.boroughIndex >= unlockedBoroughs;
    items.push({
      id: wp.id,
      name: wp.name,
      category: wp.kind,
      typeLabel:
        wp.kind === 'safehouse'
          ? 'Safehouse · Swap & Heat Clear'
          : wp.kind === 'dealership'
            ? 'Car Lot Dealership'
            : 'One-Stop Parts & Tuning',
      x: wp.x,
      z: wp.z,
      boroughIndex: wp.boroughIndex,
      desc: wp.desc,
      locked,
      lockReason: locked ? boroughLockText(wp.boroughIndex) : null,
      placeId: wp.id,
      importance: 1,
    });
  }

  // 4. Landmarks (Airport, Stadium, University, Broadcast Tower)
  for (const lm of LANDMARKS) {
    const locked = !openWorld && lm.boroughIndex >= unlockedBoroughs;
    items.push({
      id: lm.id,
      name: lm.name,
      category: 'landmark',
      typeLabel: `${BOROUGHS[lm.boroughIndex].name} Landmark`,
      x: lm.x,
      z: lm.z,
      boroughIndex: lm.boroughIndex,
      desc: lm.desc,
      locked,
      lockReason: locked ? boroughLockText(lm.boroughIndex) : null,
      landmarkKind: lm.kind,
      importance: 1,
    });
  }

  // 5. Repair / Petrol Service Stations (deterministic, stride-prioritized so overview stays readable)
  for (let idx = 0; idx < REPAIR_BAY_COORDS.length; idx++) {
    const st = REPAIR_BAY_COORDS[idx];
    const locked = !openWorld && st.boroughIndex >= unlockedBoroughs;
    const prominent = Math.abs(st.gi) % 3 === 0 && Math.abs(st.gj) % 3 === 0;
    items.push({
      id: `repair-${st.gi}-${st.gj}`,
      name: `${BOROUGHS[st.boroughIndex].name} Service & Repair`,
      category: 'repair',
      typeLabel: 'Quick-Repair & Nitro Refill Bay',
      x: st.x,
      z: st.z,
      boroughIndex: st.boroughIndex,
      desc: 'Slow down under the canopy to repair hull damage and refill Nitrous.',
      locked,
      lockReason: locked ? boroughLockText(st.boroughIndex) : null,
      importance: prominent ? 2 : 3,
    });
  }

  // 6. Hiding Spots (deterministic cooldown shelters & parks)
  for (let idx = 0; idx < HIDING_SPOT_COORDS.length; idx++) {
    const hs = HIDING_SPOT_COORDS[idx];
    const locked = !openWorld && hs.boroughIndex >= unlockedBoroughs;
    const prominent = (Math.abs(hs.gi) === 7 && Math.abs(hs.gj) >= 5) || idx % 4 === 0;
    items.push({
      id: `hiding-${hs.gi}-${hs.gj}`,
      name:
        districtAt(Math.floor(hs.x / BLOCK_SIZE), Math.floor(hs.z / BLOCK_SIZE)) === 4
          ? `${BOROUGHS[hs.boroughIndex].name} Park Shelter`
          : `${BOROUGHS[hs.boroughIndex].name} Cooldown Bay`,
      category: 'hiding',
      typeLabel: 'Pursuit Hiding Spot (3x Evade)',
      x: hs.x,
      z: hs.z,
      boroughIndex: hs.boroughIndex,
      desc: 'Park here out of cop sight during Cooldown to clear Heat 3x faster.',
      locked,
      lockReason: locked ? boroughLockText(hs.boroughIndex) : null,
      importance: prominent ? 2 : 3,
    });
  }

  return items;
}
