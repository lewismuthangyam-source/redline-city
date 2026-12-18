import {
  BLOCK_SIZE,
  BRIDGES,
  HALF_BLOCKS,
  HALF_WORLD,
  HILLS,
  LANDMARKS,
  RIVER_Z,
  SKYWAY_EAST_X,
  SKYWAY_NORTH_Z,
  SKYWAY_RAMPS,
  SKYWAY_SOUTH_Z,
  SKYWAY_WEST_X,
  TUNNEL_SPEC,
} from './constants';
import { MAP_WORLD_SPAN, type MapPoiCategory } from './mapData';
import { districtAt } from './terrain';

export type MapTileLod = 0 | 1 | 2;

const TILE_SIZES: Record<MapTileLod, number> = {
  0: 1024,
  1: 2048,
  2: 4096,
};

const tileCache: Partial<Record<MapTileLod, HTMLCanvasElement>> = {};

export interface PoiCategoryMeta {
  id: MapPoiCategory;
  label: string;
  shortLabel: string;
  color: string;
  bg: string;
}

export const POI_CATEGORY_META: Record<MapPoiCategory, PoiCategoryMeta> = {
  race: { id: 'race', label: 'Events & Races', shortLabel: 'Races', color: '#ffb020', bg: '#261b08' },
  rival: { id: 'rival', label: 'Blacklist & Rivals', shortLabel: 'Rivals', color: '#ff3b5c', bg: '#2b0b13' },
  safehouse: { id: 'safehouse', label: 'Safehouses', shortLabel: 'Safehouse', color: '#7fe6ff', bg: '#0b222c' },
  repair: { id: 'repair', label: 'Repair & Nitro', shortLabel: 'Repair', color: '#3ee6b8', bg: '#0a261f' },
  parts: { id: 'parts', label: 'One-Stop Parts', shortLabel: 'Parts', color: '#ff7a1a', bg: '#2a1407' },
  dealership: { id: 'dealership', label: 'Car Lots', shortLabel: 'Dealers', color: '#ffd08a', bg: '#29200e' },
  hiding: { id: 'hiding', label: 'Hiding Spots', shortLabel: 'Hiding', color: '#6fd16f', bg: '#0c2410' },
  landmark: { id: 'landmark', label: 'Landmarks', shortLabel: 'Landmarks', color: '#c4b5fd', bg: '#1b1530' },
};

export const MAP_FILTER_ORDER: readonly MapPoiCategory[] = [
  'race',
  'rival',
  'safehouse',
  'repair',
  'parts',
  'dealership',
  'hiding',
  'landmark',
];

export function pickMapTileLod(zoomPxPerM: number, dpr = 1): MapTileLod {
  const effectiveWidthPx = MAP_WORLD_SPAN * zoomPxPerM * dpr;
  if (effectiveWidthPx <= 1150) return 0;
  if (effectiveWidthPx <= 2400) return 1;
  return 2;
}

/**
 * Pre-renders the static dark stylized city map once per LOD directly from terrain,
 * district, river, bridge, tunnel, hill, landmark, and Skyway constants.
 * No text labels are baked here so the circular minimap can rotate & mirror-align cleanly.
 */
export function getStaticCityMapCanvas(lod: MapTileLod): HTMLCanvasElement {
  const cached = tileCache[lod];
  if (cached) return cached;

  const size = TILE_SIZES[lod];
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    tileCache[lod] = canvas;
    return canvas;
  }

  const scale = size / MAP_WORLD_SPAN; // px per meter in baked tile
  const wxToPx = (wx: number) => (wx + HALF_WORLD) * scale;
  const wzToPy = (wz: number) => (HALF_WORLD - wz) * scale;

  // 1. Deep nocturnal slate base
  ctx.fillStyle = '#070a11';
  ctx.fillRect(0, 0, size, size);

  // Subtle city landmass boundary
  ctx.fillStyle = '#0d121c';
  ctx.fillRect(0, 0, size, size);

  // 2. Borough base land tints
  const xSplit = wxToPx(210);
  const zRiverSouth = wzToPy(1134);
  const zCrestSplit = wzToPy(-630);

  // Glasswall Financial (North: z >= 1134)
  ctx.fillStyle = '#0f1624';
  ctx.fillRect(0, 0, size, zRiverSouth);

  // Rustwater Docks (West mid: x <= 210, -630 <= z < 1134)
  ctx.fillStyle = '#12151e';
  ctx.fillRect(0, zRiverSouth, xSplit, zCrestSplit - zRiverSouth);

  // Mid-Town Grid (East mid: x > 210, -630 <= z < 1134)
  ctx.fillStyle = '#0f1622';
  ctx.fillRect(xSplit, zRiverSouth, size - xSplit, zCrestSplit - zRiverSouth);

  // Crestline Summit (South: z < -630)
  ctx.fillStyle = '#111520';
  ctx.fillRect(0, zCrestSplit, size, size - zCrestSplit);

  // 3. Block terrain fills: Parks, Downtown density footprint, Airport, Stadium, Campus
  const blockPx = BLOCK_SIZE * scale;
  for (let i = -HALF_BLOCKS; i < HALF_BLOCKS; i++) {
    for (let j = -HALF_BLOCKS; j < HALF_BLOCKS; j++) {
      const dd = districtAt(i, j);
      const bx = wxToPx(i * BLOCK_SIZE);
      const bzTop = wzToPy((j + 1) * BLOCK_SIZE);
      if (dd === 4) {
        ctx.fillStyle = '#112a21';
        ctx.fillRect(bx, bzTop, blockPx, blockPx);
        ctx.strokeStyle = 'rgba(72, 187, 132, 0.28)';
        ctx.lineWidth = Math.max(1, 3 * scale);
        ctx.strokeRect(bx + 4 * scale, bzTop + 4 * scale, blockPx - 8 * scale, blockPx - 8 * scale);
      } else if (dd === 0) {
        ctx.fillStyle = 'rgba(28, 38, 56, 0.42)';
        ctx.fillRect(bx + 12 * scale, bzTop + 12 * scale, blockPx - 24 * scale, blockPx - 24 * scale);
      } else if (dd === 2) {
        ctx.fillStyle = 'rgba(34, 28, 22, 0.34)';
        ctx.fillRect(bx + 14 * scale, bzTop + 14 * scale, blockPx - 28 * scale, blockPx - 28 * scale);
      } else if (dd === 5) {
        ctx.fillStyle = 'rgba(20, 34, 48, 0.34)';
        ctx.fillRect(bx + 14 * scale, bzTop + 14 * scale, blockPx - 28 * scale, blockPx - 28 * scale);
      }
    }
  }

  // 4. Hill topography contour lines (directly from HILLS constant)
  ctx.strokeStyle = 'rgba(180, 200, 230, 0.08)';
  ctx.lineWidth = Math.max(0.8, 2.2 * scale);
  for (const [hx, hz, amp, rad] of HILLS) {
    const cx = wxToPx(hx);
    const cy = wzToPy(hz);
    const rings = amp > 28 ? 4 : 3;
    for (let r = 1; r <= rings; r++) {
      const radiusPx = ((rad * r) / (rings + 0.5)) * scale;
      ctx.beginPath();
      ctx.arc(cx, cy, radiusPx, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // 5. Landmark architectural zones (Airport apron/runways, Stadium ring, Campus quad)
  // Airport pad: [-2020..-1540] x [-740..-100]
  {
    const ax0 = wxToPx(-2020);
    const ay0 = wzToPy(-100);
    const aw = (-1540 - -2020) * scale;
    const ah = (-100 - -740) * scale;
    ctx.fillStyle = '#18212f';
    ctx.fillRect(ax0, ay0, aw, ah);
    ctx.strokeStyle = 'rgba(127, 230, 255, 0.25)';
    ctx.lineWidth = Math.max(1, 3 * scale);
    ctx.strokeRect(ax0, ay0, aw, ah);
    // Dual runways
    ctx.fillStyle = '#2c394d';
    ctx.fillRect(wxToPx(-1850), wzToPy(-130), 34 * scale, 580 * scale);
    ctx.fillRect(wxToPx(-1705), wzToPy(-130), 34 * scale, 580 * scale);
  }

  // Redline Stadium (1540, -280)
  {
    const sx = wxToPx(1540);
    const sy = wzToPy(-280);
    ctx.fillStyle = '#1a2335';
    ctx.beginPath();
    ctx.arc(sx, sy, 185 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 208, 138, 0.38)';
    ctx.lineWidth = Math.max(1.2, 6 * scale);
    ctx.beginPath();
    ctx.arc(sx, sy, 136 * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#0e1420';
    ctx.beginPath();
    ctx.arc(sx, sy, 92 * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  // Port Vance University quad [-1680..-1400] x [-1820..-1540]
  {
    const ux0 = wxToPx(-1680);
    const uy0 = wzToPy(-1540);
    const us = 280 * scale;
    ctx.fillStyle = '#16252a';
    ctx.fillRect(ux0, uy0, us, us);
    ctx.strokeStyle = 'rgba(255, 90, 209, 0.25)';
    ctx.lineWidth = Math.max(1, 3 * scale);
    ctx.strokeRect(ux0, uy0, us, us);
  }

  // 6. Harbor River channel (drawn before bridges so bridges cross cleanly over water)
  const riverTop = wzToPy(1246);
  const riverBot = wzToPy(1134);
  const riverH = riverBot - riverTop;
  const riverGrad = ctx.createLinearGradient(0, riverTop, 0, riverBot);
  riverGrad.addColorStop(0, '#0a2038');
  riverGrad.addColorStop(0.5, '#123659');
  riverGrad.addColorStop(1, '#0a2038');
  ctx.fillStyle = riverGrad;
  ctx.fillRect(0, riverTop, size, riverH);

  // Waterfront seawall borders
  ctx.strokeStyle = '#2d6294';
  ctx.lineWidth = Math.max(1, 5 * scale);
  ctx.beginPath();
  ctx.moveTo(0, riverTop);
  ctx.lineTo(size, riverTop);
  ctx.moveTo(0, riverBot);
  ctx.lineTo(size, riverBot);
  ctx.stroke();

  // 7. Ground road network — drawn by importance (Minor streets -> Major arterials)
  const isArterialIndex = (idx: number) => idx === 0 || Math.abs(idx) % 2 === 0;
  const minorWidth = Math.max(1.2, 13 * scale);
  const majorWidth = Math.max(2.2, 23 * scale);

  // Minor North-South streets (skipping river band unless bridge!)
  ctx.strokeStyle = '#222b3b';
  ctx.lineWidth = minorWidth;
  ctx.lineCap = 'butt';
  for (let gi = -HALF_BLOCKS; gi <= HALF_BLOCKS; gi++) {
    if (isArterialIndex(gi)) continue;
    const xPx = wxToPx(gi * BLOCK_SIZE);
    const hasBridge = BRIDGES.some((b) => Math.abs(b - gi * BLOCK_SIZE) <= 14);
    ctx.beginPath();
    if (hasBridge) {
      ctx.moveTo(xPx, 0);
      ctx.lineTo(xPx, size);
    } else {
      ctx.moveTo(xPx, 0);
      ctx.lineTo(xPx, riverTop);
      ctx.moveTo(xPx, riverBot);
      ctx.lineTo(xPx, size);
    }
    ctx.stroke();
  }

  // Minor East-West streets
  for (let gj = -HALF_BLOCKS; gj <= HALF_BLOCKS; gj++) {
    if (isArterialIndex(gj)) continue;
    const yPx = wzToPy(gj * BLOCK_SIZE);
    ctx.beginPath();
    ctx.moveTo(0, yPx);
    ctx.lineTo(size, yPx);
    ctx.stroke();
  }

  // Major Arterial Roads (even + central 0 avenues)
  ctx.strokeStyle = '#3b4a64';
  ctx.lineWidth = majorWidth;
  for (let gi = -HALF_BLOCKS; gi <= HALF_BLOCKS; gi++) {
    if (!isArterialIndex(gi)) continue;
    const xPx = wxToPx(gi * BLOCK_SIZE);
    const hasBridge = BRIDGES.some((b) => Math.abs(b - gi * BLOCK_SIZE) <= 14);
    ctx.beginPath();
    if (hasBridge) {
      ctx.moveTo(xPx, 0);
      ctx.lineTo(xPx, size);
    } else {
      ctx.moveTo(xPx, 0);
      ctx.lineTo(xPx, riverTop);
      ctx.moveTo(xPx, riverBot);
      ctx.lineTo(xPx, size);
    }
    ctx.stroke();
  }
  for (let gj = -HALF_BLOCKS; gj <= HALF_BLOCKS; gj++) {
    if (!isArterialIndex(gj)) continue;
    const yPx = wzToPy(gj * BLOCK_SIZE);
    ctx.beginPath();
    ctx.moveTo(0, yPx);
    ctx.lineTo(size, yPx);
    ctx.stroke();
  }

  // Arterial center median hairlines on LOD 1+ for extra urban definition
  if (lod >= 1) {
    ctx.strokeStyle = 'rgba(130, 155, 192, 0.25)';
    ctx.lineWidth = Math.max(0.8, 2.2 * scale);
    for (let gi = -HALF_BLOCKS; gi <= HALF_BLOCKS; gi++) {
      if (!isArterialIndex(gi)) continue;
      const xPx = wxToPx(gi * BLOCK_SIZE);
      const hasBridge = BRIDGES.some((b) => Math.abs(b - gi * BLOCK_SIZE) <= 14);
      ctx.beginPath();
      if (hasBridge) {
        ctx.moveTo(xPx, 0);
        ctx.lineTo(xPx, size);
      } else {
        ctx.moveTo(xPx, 0);
        ctx.lineTo(xPx, riverTop);
        ctx.moveTo(xPx, riverBot);
        ctx.lineTo(xPx, size);
      }
      ctx.stroke();
    }
    for (let gj = -HALF_BLOCKS; gj <= HALF_BLOCKS; gj++) {
      if (!isArterialIndex(gj)) continue;
      const yPx = wzToPy(gj * BLOCK_SIZE);
      ctx.beginPath();
      ctx.moveTo(0, yPx);
      ctx.lineTo(size, yPx);
      ctx.stroke();
    }
  }

  // Mask Stadium Inner Bowl circle cleanly so streets don't cut inside the arena stands
  {
    const sx = wxToPx(1540);
    const sy = wzToPy(-280);
    ctx.fillStyle = '#151c2c';
    ctx.beginPath();
    ctx.arc(sx, sy, 92 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffb020';
    ctx.lineWidth = Math.max(1.2, 4 * scale);
    ctx.stroke();
  }

  // 8. Harbor Bridges (elevated golden-trimmed spans over Harbor River)
  for (const bx of BRIDGES) {
    const px = wxToPx(bx);
    const spanTop = wzToPy(1274);
    const spanBot = wzToPy(1106);
    const w = Math.max(4, 28 * scale);
    ctx.fillStyle = '#536580';
    ctx.fillRect(px - w * 0.5, spanTop, w, spanBot - spanTop);
    ctx.strokeStyle = '#dca454';
    ctx.lineWidth = Math.max(1, 3.2 * scale);
    ctx.beginPath();
    ctx.moveTo(px - w * 0.5, spanTop);
    ctx.lineTo(px - w * 0.5, spanBot);
    ctx.moveTo(px + w * 0.5, spanTop);
    ctx.lineTo(px + w * 0.5, spanBot);
    ctx.stroke();
  }

  // 9. Harbor Tunnel bore corridor (x = -1400, z = 1080..1720)
  {
    const tx = wxToPx(TUNNEL_SPEC.x);
    const tTop = wzToPy(TUNNEL_SPEC.zMax);
    const tBot = wzToPy(TUNNEL_SPEC.zMin);
    ctx.save();
    ctx.strokeStyle = '#ff9438';
    ctx.lineWidth = Math.max(2.5, 16 * scale);
    ctx.setLineDash([Math.max(4, 26 * scale), Math.max(3, 14 * scale)]);
    ctx.beginPath();
    ctx.moveTo(tx, tBot);
    ctx.lineTo(tx, tTop);
    ctx.stroke();
    ctx.restore();
    // Portal markers
    ctx.fillStyle = '#ff9438';
    const pw = Math.max(5, 22 * scale);
    const ph = Math.max(2.5, 8 * scale);
    ctx.fillRect(tx - pw * 0.5, tBot - ph * 0.5, pw, ph);
    ctx.fillRect(tx - pw * 0.5, tTop - ph * 0.5, pw, ph);
  }

  // 10. Elevated Halo Express Skyway Loop + Ramps (Level 1 — highest prominence)
  {
    const sLeft = wxToPx(SKYWAY_WEST_X);
    const sRight = wxToPx(SKYWAY_EAST_X);
    const sTop = wzToPy(SKYWAY_NORTH_Z);
    const sBot = wzToPy(SKYWAY_SOUTH_Z);

    // Ramps first
    ctx.strokeStyle = '#25708a';
    ctx.lineWidth = Math.max(2.5, 18 * scale);
    for (const r of SKYWAY_RAMPS) {
      const rx0 = wxToPx(r.x);
      const ry0 = wzToPy(r.z);
      const rx1 = wxToPx(r.axis === 'x' ? r.x + r.dir * r.length : r.x);
      const ry1 = wzToPy(r.axis === 'z' ? r.z + r.dir * r.length : r.z);
      ctx.beginPath();
      ctx.moveTo(rx0, ry0);
      ctx.lineTo(rx1, ry1);
      ctx.stroke();
    }

    // Outer casing
    ctx.strokeStyle = '#071b26';
    ctx.lineWidth = Math.max(5, 36 * scale);
    ctx.strokeRect(sLeft, sTop, sRight - sLeft, sBot - sTop);

    // Carbon viaduct deck
    ctx.strokeStyle = '#1b475d';
    ctx.lineWidth = Math.max(3.5, 25 * scale);
    ctx.strokeRect(sLeft, sTop, sRight - sLeft, sBot - sTop);

    // Glowing cyan expressway rails
    ctx.strokeStyle = '#6fe3ff';
    ctx.lineWidth = Math.max(1.4, 5 * scale);
    ctx.strokeRect(sLeft, sTop, sRight - sLeft, sBot - sTop);
  }

  // 11. Broadcast Tower spire base ring
  for (const lm of LANDMARKS) {
    if (lm.kind === 'tower') {
      const lx = wxToPx(lm.x);
      const ly = wzToPy(lm.z);
      ctx.strokeStyle = 'rgba(212, 175, 55, 0.45)';
      ctx.lineWidth = Math.max(1, 3 * scale);
      ctx.beginPath();
      ctx.arc(lx, ly, 45 * scale, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // 12. Borough border dashed lines
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = Math.max(1, 4 * scale);
  ctx.setLineDash([Math.max(5, 28 * scale), Math.max(4, 18 * scale)]);
  ctx.beginPath();
  // North boundary (Glasswall vs Mid-town / Rustwater)
  ctx.moveTo(0, zRiverSouth);
  ctx.lineTo(size, zRiverSouth);
  // South boundary (Crestline)
  ctx.moveTo(0, zCrestSplit);
  ctx.lineTo(size, zCrestSplit);
  // East/West boundary (Rustwater vs Mid-Town)
  ctx.moveTo(xSplit, zRiverSouth);
  ctx.lineTo(xSplit, zCrestSplit);
  ctx.stroke();
  ctx.restore();

  tileCache[lod] = canvas;
  return canvas;
}

// ==================== ORIGINAL VECTOR MAP ICON PAINTERS ====================

export function drawMapPoiIcon(
  ctx: CanvasRenderingContext2D,
  category: MapPoiCategory,
  sx: number,
  sy: number,
  radius: number,
  options?: {
    selected?: boolean;
    hovered?: boolean;
    locked?: boolean;
    landmarkKind?: 'airport' | 'stadium' | 'college' | 'tower';
  },
): void {
  const meta = POI_CATEGORY_META[category];
  const color =
    options?.locked
      ? '#64748b'
      : category === 'landmark' && options?.landmarkKind === 'tower'
        ? '#d4af37'
        : meta.color;
  const bg = options?.locked ? '#111622' : meta.bg;
  const r = options?.selected ? radius * 1.24 : options?.hovered ? radius * 1.14 : radius;

  ctx.save();
  ctx.translate(sx, sy);

  if (options?.selected || options?.hovered) {
    ctx.strokeStyle = options.selected ? '#ffffff' : color;
    ctx.lineWidth = options.selected ? 2 : 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, r + 4.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Backing plate
  ctx.fillStyle = bg;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;

  if (category === 'race') {
    // Angled racing diamond shield
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.12);
    ctx.lineTo(r * 1.05, 0);
    ctx.lineTo(0, r * 1.12);
    ctx.lineTo(-r * 1.05, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Double forward speed chevrons inside
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.4, r * 0.22);
    ctx.beginPath();
    ctx.moveTo(-r * 0.28, -r * 0.36);
    ctx.lineTo(r * 0.14, 0);
    ctx.lineTo(-r * 0.28, r * 0.36);
    ctx.moveTo(r * 0.06, -r * 0.36);
    ctx.lineTo(r * 0.44, 0);
    ctx.lineTo(r * 0.06, r * 0.36);
    ctx.stroke();
  } else if (category === 'rival') {
    // Blacklist crown / angular crest
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.15);
    ctx.lineTo(r * 0.96, -r * 0.35);
    ctx.lineTo(r * 0.65, r * 0.95);
    ctx.lineTo(-r * 0.65, r * 0.95);
    ctx.lineTo(-r * 0.96, -r * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Crown triad inside
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-r * 0.46, r * 0.35);
    ctx.lineTo(-r * 0.46, -r * 0.28);
    ctx.lineTo(-r * 0.18, r * 0.02);
    ctx.lineTo(0, -r * 0.44);
    ctx.lineTo(r * 0.18, r * 0.02);
    ctx.lineTo(r * 0.46, -r * 0.28);
    ctx.lineTo(r * 0.46, r * 0.35);
    ctx.closePath();
    ctx.fill();
  } else if (category === 'safehouse') {
    // Geometric angled garage house shield
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.56);
    ctx.lineTo(r * 0.54, -r * 0.06);
    ctx.lineTo(r * 0.38, -r * 0.06);
    ctx.lineTo(r * 0.38, r * 0.48);
    ctx.lineTo(-r * 0.38, r * 0.48);
    ctx.lineTo(-r * 0.38, -r * 0.06);
    ctx.lineTo(-r * 0.54, -r * 0.06);
    ctx.closePath();
    ctx.fill();
  } else if (category === 'repair') {
    // Circular service badge with crisp wrench cross
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.8, r * 0.28);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, r * 0.42);
    ctx.lineTo(r * 0.36, -r * 0.36);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(r * 0.34, -r * 0.34, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(r * 0.43, -r * 0.43, r * 0.13, 0, Math.PI * 2);
    ctx.fill();
  } else if (category === 'parts') {
    // Hexagonal tuning bay with gear ring
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3 - Math.PI / 6;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.5, r * 0.24);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.38, 0, Math.PI * 2);
    ctx.stroke();
  } else if (category === 'dealership') {
    // Showroom crest pentagon with key bar
    ctx.beginPath();
    ctx.moveTo(-r * 0.9, -r * 0.72);
    ctx.lineTo(r * 0.9, -r * 0.72);
    ctx.lineTo(r * 0.9, r * 0.22);
    ctx.lineTo(0, r * 1.02);
    ctx.lineTo(-r * 0.9, r * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillRect(-r * 0.42, -r * 0.26, r * 0.84, r * 0.24);
    ctx.fillRect(-r * 0.24, r * 0.08, r * 0.48, r * 0.22);
  } else if (category === 'hiding') {
    // Covert awning / radar-shield dome
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.5, r * 0.24);
    ctx.beginPath();
    ctx.moveTo(-r * 0.48, r * 0.16);
    ctx.lineTo(0, -r * 0.42);
    ctx.lineTo(r * 0.48, r * 0.16);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, r * 0.24, r * 0.18, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Landmark star-beacon
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.56);
    ctx.lineTo(r * 0.44, 0);
    ctx.lineTo(0, r * 0.56);
    ctx.lineTo(-r * 0.44, 0);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle lock crossbar if district/rival locked
  if (options?.locked) {
    ctx.strokeStyle = '#ff4d6d';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-r * 0.55, r * 0.55);
    ctx.lineTo(r * 0.55, -r * 0.55);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawPlayerHeadingArrow(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  canvasRotationRad: number,
  sizePx = 11,
): void {
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(canvasRotationRad);

  // Forward telemetry FOV cone
  const fovGrad = ctx.createLinearGradient(0, 0, 0, -sizePx * 3.1);
  fovGrad.addColorStop(0, 'rgba(127, 230, 255, 0.34)');
  fovGrad.addColorStop(1, 'rgba(127, 230, 255, 0)');
  ctx.fillStyle = fovGrad;
  ctx.beginPath();
  ctx.moveTo(0, -sizePx * 0.2);
  ctx.lineTo(-sizePx * 1.45, -sizePx * 3.0);
  ctx.lineTo(sizePx * 1.45, -sizePx * 3.0);
  ctx.closePath();
  ctx.fill();

  // Sharp delta arrow
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#090b10';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -sizePx * 1.05);
  ctx.lineTo(sizePx * 0.78, sizePx * 0.78);
  ctx.lineTo(0, sizePx * 0.34);
  ctx.lineTo(-sizePx * 0.78, sizePx * 0.78);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}
