import * as THREE from 'three';
import { BRAND_LIST, type BrandId, drawBrandEmblem, resolveBrandId } from './brands';
import {
  BLOCK_SIZE,
  BRIDGES,
  FINAL_TOWER_POS,
  HALF_WORLD,
  LANDMARKS,
  PAINT_FINISH_SPECS,
  RIM_COLORS,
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
  WORLD_PLACES,
} from './constants';
import {
  applyHullDamageDeform,
  drawPanelSeamsOnContext,
  getLod2LoftedHull,
  getLoftedHull,
} from './hullLoft';
import { type CarShapeSpec, resolveCarShapeSpec } from './carDimensions';
import { getTrafficSignalAt, isInsideLandmarkOpenPad } from './roadGraph';
import { computeClampedRimRadius } from './rules';
import { buildingGroundHeight, districtAt, groundHeight, hash2d, isBridgeX } from './terrain';
import {
  WORLD_SURFACE_DESCRIPTORS,
  createCurbPbrSet,
  createFacadePbrSet,
  createGrassPbrSet,
  createSidewalkPbrSet,
  createStorefrontSignAtlas,
  getBuildingDetailBudget,
  type PbrTextureSet,
} from './worldMaterials';
import type {
  CarSilhouette,
  CarVisualConfig,
  CopVariant,
  PaintFinish,
  QualityPreset,
  RimSizeInches,
  SignalColor,
  WorldPlace,
} from './types';

export const ASPHALT_TILE_REPEATS_PER_BLOCK = 18; // 140m / 18 = 7.78m repeat (exact integer per block avoids terrain slide pop)
export const CURB_SIDEWALK_MAX_DRAW_CALLS = 6;

export function getCurbSidewalkBudgetCalls(quality: QualityPreset): number {
  return quality === 'low' ? 0 : 2;
}

let _vehPassCalls = 0;
let _vehPassTris = 0;
let _vehPreCalls = 0;
let _vehPreTris = 0;
const _vehLodCalls: [number, number, number] = [0, 0, 0];
const _vehLodTris: [number, number, number] = [0, 0, 0];
const _vehLodCarSets: [Set<object>, Set<object>, Set<object>] = [
  new Set<object>(),
  new Set<object>(),
  new Set<object>(),
];
let _vehInstancedLod2Cars = 0;

export function resetVehicleRenderCounters(): void {
  _vehPassCalls = 0;
  _vehPassTris = 0;
  _vehLodCalls[0] = 0;
  _vehLodCalls[1] = 0;
  _vehLodCalls[2] = 0;
  _vehLodTris[0] = 0;
  _vehLodTris[1] = 0;
  _vehLodTris[2] = 0;
  _vehLodCarSets[0].clear();
  _vehLodCarSets[1].clear();
  _vehLodCarSets[2].clear();
  _vehInstancedLod2Cars = 0;
}

export function setInstancedLod2RenderedCount(count: number): void {
  _vehInstancedLod2Cars = Math.max(0, count);
}

export function getVehicleRenderCounters(): {
  calls: number;
  tris: number;
  lod0Calls: number;
  lod0Cars: number;
  lod1Calls: number;
  lod1Cars: number;
  lod2Calls: number;
  lod2Cars: number;
} {
  return {
    calls: _vehPassCalls,
    tris: _vehPassTris,
    lod0Calls: _vehLodCalls[0],
    lod0Cars: _vehLodCarSets[0].size,
    lod1Calls: _vehLodCalls[1],
    lod1Cars: _vehLodCarSets[1].size,
    lod2Calls: _vehLodCalls[2],
    lod2Cars: _vehLodCarSets[2].size + _vehInstancedLod2Cars,
  };
}

function attachVehicleDrawHook(
  obj: THREE.Object3D,
  ownerRoot: THREE.Object3D | null = null,
  getLod?: () => 0 | 1 | 2,
): void {
  const prevBefore = obj.onBeforeRender;
  const prevAfter = obj.onAfterRender;
  const prevBeforeShadow = obj.onBeforeShadow;
  const prevAfterShadow = obj.onAfterShadow;
  obj.onBeforeRender = function (renderer, scene, camera, geometry, material, group) {
    if (prevBefore) prevBefore.call(this, renderer, scene, camera, geometry, material, group);
    _vehPreCalls = renderer.info.render.calls;
    _vehPreTris = renderer.info.render.triangles;
  };
  obj.onAfterRender = function (renderer, scene, camera, geometry, material, group) {
    const dc = renderer.info.render.calls - _vehPreCalls;
    const dt = renderer.info.render.triangles - _vehPreTris;
    _vehPassCalls += dc;
    _vehPassTris += dt;
    const lod = getLod ? getLod() : 0;
    _vehLodCalls[lod] += dc;
    _vehLodTris[lod] += dt;
    if (ownerRoot && dc > 0) {
      _vehLodCarSets[lod].add(ownerRoot);
    }
    if (prevAfter) prevAfter.call(this, renderer, scene, camera, geometry, material, group);
  };
  obj.onBeforeShadow = function (renderer, object, camera, shadowCamera, geometry, depthMaterial, group) {
    if (prevBeforeShadow) {
      prevBeforeShadow.call(this, renderer, object, camera, shadowCamera, geometry, depthMaterial, group);
    }
    _vehPreCalls = renderer.info.render.calls;
    _vehPreTris = renderer.info.render.triangles;
  };
  obj.onAfterShadow = function (renderer, object, camera, shadowCamera, geometry, depthMaterial, group) {
    const dc = renderer.info.render.calls - _vehPreCalls;
    const dt = renderer.info.render.triangles - _vehPreTris;
    _vehPassCalls += dc;
    _vehPassTris += dt;
    const lod = getLod ? getLod() : 0;
    _vehLodCalls[lod] += dc;
    _vehLodTris[lod] += dt;
    if (prevAfterShadow) {
      prevAfterShadow.call(this, renderer, object, camera, shadowCamera, geometry, depthMaterial, group);
    }
  };
}

function tagVehicleTree(root: THREE.Object3D): void {
  const getLod = (): 0 | 1 | 2 => {
    const ud = root.userData as CarMeshUserData | undefined;
    const cl = ud?.currentLod;
    return cl === 1 ? 1 : cl === 2 ? 2 : 0;
  };
  root.traverse((child) => {
    const anyChild = child as THREE.Mesh & THREE.Sprite & THREE.Line & THREE.Points;
    if (anyChild.isMesh || anyChild.isSprite || anyChild.isLine || anyChild.isPoints) {
      attachVehicleDrawHook(child, root, getLod);
    }
  });
}

export type AnyVehicleSilhouette = CarSilhouette | 'suv' | 'van' | 'truck' | 'bus' | 'pickup';

export type VehicleLightChannel = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
// 0=head, 1=tail, 2=rev, 3=leftInd, 4=rightInd, 5=copRed, 6=copBlue, 7=amberSign

export interface CarMeshUserData {
  bodyMat: THREE.MeshPhysicalMaterial;
  hullMesh?: THREE.Mesh;
  baseHullGeo?: THREE.BufferGeometry;
  isHero?: boolean;
  silhouette?: AnyVehicleSilhouette;
  baseColorHex?: number;
  bodyScale?: [number, number, number];
  hasCargoBox?: boolean;
  isBus?: boolean;
  copVariant?: CopVariant;
  redBar?: THREE.Mesh;
  blueBar?: THREE.Mesh;
  redMat?: THREE.MeshBasicMaterial;
  blueMat?: THREE.MeshBasicMaterial;
  redGlow?: THREE.Sprite;
  blueGlow?: THREE.Sprite;
  flames?: THREE.Sprite[];
  wheels: THREE.Object3D[];
  rimMat?: THREE.MeshStandardMaterial;
  frontKnuckles?: THREE.Group[];
  bodyRoot?: THREE.Group;
  vinylTex?: THREE.CanvasTexture | null;
  headMat?: THREE.MeshBasicMaterial;
  headGlows?: THREE.Sprite[];
  headBeamCone?: THREE.Mesh;
  tailMat?: THREE.MeshBasicMaterial;
  tailGlows?: THREE.Sprite[];
  revMat?: THREE.MeshBasicMaterial;
  leftIndMat?: THREE.MeshBasicMaterial;
  rightIndMat?: THREE.MeshBasicMaterial;
  leftIndGlows?: THREE.Sprite[];
  rightIndGlows?: THREE.Sprite[];
  lightTex?: THREE.DataTexture;
  lightData?: Uint8Array;
  lightMat?: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
  lightChannelHex?: number[];
  lod0Group?: THREE.Group;
  lod1Group?: THREE.Group;
  lod2Group?: THREE.Group;
  canopyMesh?: THREE.Mesh;
  lod0Wheels?: THREE.Group;
  lod1Wheels?: THREE.Group;
  lod1WheelMeshes?: THREE.Object3D[];
  contactShadowMesh?: THREE.Mesh;
  underglowMesh?: THREE.Mesh;
  underglowHex?: number;
  shadowCasters?: THREE.Object3D[];
  lodTris?: [number, number, number];
  lodDrawCounts?: [number, number, number];
  currentLod?: 0 | 1 | 2 | -1;
  badgeCount?: number;
  headlightsForward?: boolean;
  hasSculptedHull?: boolean;
  shapeSpec?: CarShapeSpec;
  measuredBounds?: {
    length: number;
    width: number;
    height: number;
    tableLength: number;
    tableWidth: number;
    tableHeight: number;
    maxDeltaPct: number;
  };
}

export type CarKind = 'traffic' | 'cop' | 'player' | 'remote';

export const SHARED_BOX_GEO = new THREE.BoxGeometry(1, 1, 1);
export const SHARED_SHADOW_GEO = new THREE.PlaneGeometry(2.6, 5.1).rotateX(-Math.PI / 2);
const SHARED_UNDERGLOW_GEO = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

// Sculpted wheel sub-geometries (default fallback + parametric per-car cache)
const WHEEL_TIRE_GEO = (() => {
  const pts = [
    new THREE.Vector2(0.24, -0.14),
    new THREE.Vector2(0.27, -0.145),
    new THREE.Vector2(0.365, -0.142),
    new THREE.Vector2(0.405, -0.11),
    new THREE.Vector2(0.418, -0.075),
    new THREE.Vector2(0.418, 0.075),
    new THREE.Vector2(0.405, 0.11),
    new THREE.Vector2(0.365, 0.142),
    new THREE.Vector2(0.27, 0.145),
    new THREE.Vector2(0.24, 0.14),
  ];
  const g = new THREE.LatheGeometry(pts, 20);
  g.rotateZ(Math.PI / 2);
  return g;
})();
const WHEEL_TIRE_SIMPLE_GEO = new THREE.CylinderGeometry(0.41, 0.41, 0.27, 10).rotateZ(Math.PI / 2);
const WHEEL_BARREL_GEO = new THREE.TorusGeometry(0.245, 0.025, 8, 20).rotateY(Math.PI / 2);
const WHEEL_SPOKE_GEO = new THREE.BoxGeometry(0.045, 0.22, 0.05);
const WHEEL_HUB_GEO = new THREE.CylinderGeometry(0.072, 0.072, 0.26, 12).rotateZ(Math.PI / 2);
const WHEEL_ROTOR_GEO = new THREE.CylinderGeometry(0.205, 0.205, 0.07, 16).rotateZ(Math.PI / 2);
const WHEEL_CALIPER_GEO = new THREE.BoxGeometry(0.09, 0.15, 0.1);
const WHEEL_TIRE_FLEET_GEO = (() => {
  const pts = [
    new THREE.Vector2(0.24, -0.14),
    new THREE.Vector2(0.36, -0.142),
    new THREE.Vector2(0.415, -0.08),
    new THREE.Vector2(0.415, 0.08),
    new THREE.Vector2(0.36, 0.142),
    new THREE.Vector2(0.24, 0.14),
  ];
  const g = new THREE.LatheGeometry(pts, 10);
  g.rotateZ(Math.PI / 2);
  return g;
})();
const WHEEL_BARREL_FLEET_GEO = new THREE.TorusGeometry(0.245, 0.025, 4, 10).rotateY(Math.PI / 2);
const WHEEL_HUB_FLEET_GEO = new THREE.CylinderGeometry(0.072, 0.072, 0.26, 6).rotateZ(Math.PI / 2);
const WHEEL_ROTOR_FLEET_GEO = new THREE.CylinderGeometry(0.205, 0.205, 0.07, 8).rotateZ(Math.PI / 2);
const EXHAUST_PIPE_GEO = new THREE.CylinderGeometry(0.062, 0.07, 0.28, 10).rotateX(Math.PI / 2);

interface ParametricWheelGeoPack {
  tireGeo: THREE.BufferGeometry;
  barrelGeo: THREE.BufferGeometry;
  hubGeo: THREE.BufferGeometry;
  rotorGeo: THREE.BufferGeometry;
  simpleTireGeo: THREE.BufferGeometry;
}

const PARAMETRIC_WHEEL_CACHE = new Map<string, ParametricWheelGeoPack>();

function getParametricWheelGeos(
  wheelRadius: number,
  rimRadius: number,
  tireWidth: number,
  isHero: boolean,
): ParametricWheelGeoPack {
  const rOuter = Math.max(0.22, wheelRadius);
  const rRim = Math.max(0.14, Math.min(rOuter - 0.026, rimRadius));
  const wTire = Math.max(0.14, tireWidth);
  const key = `${Math.round(rOuter * 1000)}:${Math.round(rRim * 1000)}:${Math.round(wTire * 1000)}:${isHero ? 1 : 0}`;
  const cached = PARAMETRIC_WHEEL_CACHE.get(key);
  if (cached) return cached;

  const hw = wTire * 0.5;
  const wall = rOuter - rRim;
  const pts = isHero
    ? [
        new THREE.Vector2(rRim - 0.004, -hw * 0.94),
        new THREE.Vector2(rRim + wall * 0.18, -hw),
        new THREE.Vector2(rRim + wall * 0.68, -hw * 0.96),
        new THREE.Vector2(rOuter - wall * 0.10, -hw * 0.72),
        new THREE.Vector2(rOuter, -hw * 0.48),
        new THREE.Vector2(rOuter, hw * 0.48),
        new THREE.Vector2(rOuter - wall * 0.10, hw * 0.72),
        new THREE.Vector2(rRim + wall * 0.68, hw * 0.96),
        new THREE.Vector2(rRim + wall * 0.18, hw),
        new THREE.Vector2(rRim - 0.004, hw * 0.94),
      ]
    : [
        new THREE.Vector2(rRim - 0.004, -hw * 0.94),
        new THREE.Vector2(rRim + wall * 0.62, -hw * 0.96),
        new THREE.Vector2(rOuter, -hw * 0.50),
        new THREE.Vector2(rOuter, hw * 0.50),
        new THREE.Vector2(rRim + wall * 0.62, hw * 0.96),
        new THREE.Vector2(rRim - 0.004, hw * 0.94),
      ];
  const tireGeo = new THREE.LatheGeometry(pts, isHero ? 20 : 10);
  tireGeo.rotateZ(Math.PI / 2);

  const tube = Math.max(0.014, rRim * 0.095);
  const barrelGeo = new THREE.TorusGeometry(rRim, tube, isHero ? 8 : 4, isHero ? 20 : 10).rotateY(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(rRim * 0.29, rRim * 0.29, wTire * 0.90, isHero ? 12 : 6).rotateZ(Math.PI / 2);
  const rotorGeo = new THREE.CylinderGeometry(rRim * 0.83, rRim * 0.83, Math.max(0.045, wTire * 0.24), isHero ? 16 : 8).rotateZ(Math.PI / 2);
  const simpleTireGeo = new THREE.CylinderGeometry(rOuter * 0.985, rOuter * 0.985, wTire * 0.95, 10).rotateZ(Math.PI / 2);

  const pack: ParametricWheelGeoPack = { tireGeo, barrelGeo, hubGeo, rotorGeo, simpleTireGeo };
  PARAMETRIC_WHEEL_CACHE.set(key, pack);
  return pack;
}

export const SHARED_WHEEL_GEO = WHEEL_TIRE_GEO;
export const SHARED_RIM_GEO = WHEEL_HUB_GEO;

function getGeometryTris(geo: THREE.BufferGeometry): number {
  if (geo.index) return Math.round(geo.index.count / 3);
  return Math.round(geo.attributes.position.count / 3);
}

function computeObjectTris(root: THREE.Object3D): number {
  let total = 0;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) {
      total += getGeometryTris(mesh.geometry);
    }
  });
  return total;
}

const BADGE_PLANE_GEO = new THREE.PlaneGeometry(0.18, 0.18);
const BADGE_CAP_GEO = new THREE.PlaneGeometry(0.11, 0.11);
const BADGE_MAT_CACHE = new Map<BrandId, THREE.MeshBasicMaterial>();
function getBrandBadgeMat(brandId: BrandId): THREE.MeshBasicMaterial {
  const existing = BADGE_MAT_CACHE.get(brandId);
  if (existing) return existing;
  const tex = makeCanvasTexture(64, 64, (ctx, w) => drawBrandEmblem(ctx, brandId, w), 2);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
  BADGE_MAT_CACHE.set(brandId, mat);
  return mat;
}

let PANEL_LINE_TEX: THREE.CanvasTexture | null = null;
function getPanelLineTexture(): THREE.CanvasTexture {
  if (PANEL_LINE_TEX) return PANEL_LINE_TEX;
  PANEL_LINE_TEX = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      drawPanelSeamsOnContext(ctx, w, h);
    },
    4,
  );
  return PANEL_LINE_TEX;
}

let ARCH_LINER_MAT: THREE.MeshStandardMaterial | null = null;
function getArchLinerMat(): THREE.MeshStandardMaterial {
  if (ARCH_LINER_MAT) return ARCH_LINER_MAT;
  ARCH_LINER_MAT = new THREE.MeshStandardMaterial({
    color: 0x08090d,
    metalness: 0.04,
    roughness: 0.94,
    side: THREE.DoubleSide,
  });
  return ARCH_LINER_MAT;
}

function pickFleetBrand(key: string): BrandId {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return BRAND_LIST[(hash >>> 0) % BRAND_LIST.length].id;
}

export function makeCanvasTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  maxAniso = 4,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createVinylTexture(
  baseColorHex: number,
  vinylIdx: number,
  decalIdx: number,
): THREE.CanvasTexture {
  const baseCss = '#' + baseColorHex.toString(16).padStart(6, '0');
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = baseCss;
    ctx.fillRect(0, 0, w, h);

    if (vinylIdx === 1) {
      // Twin Center Stripes
      ctx.fillStyle = '#f2f2f2';
      ctx.fillRect(w * 0.41, 0, w * 0.06, h);
      ctx.fillRect(w * 0.53, 0, w * 0.06, h);
    } else if (vinylIdx === 2) {
      // Valken Works Tri-Tone Racing Livery
      ctx.fillStyle = '#0d47d9';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.16);
      ctx.lineTo(w * 0.48, h * 0.54);
      ctx.lineTo(w * 0.34, h * 0.88);
      ctx.lineTo(0, h * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(w, h * 0.16);
      ctx.lineTo(w * 0.52, h * 0.54);
      ctx.lineTo(w * 0.66, h * 0.88);
      ctx.lineTo(w, h * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#7fe6ff';
      ctx.fillRect(0, h * 0.14, w, 6);
      ctx.fillStyle = '#d8322a';
      ctx.fillRect(w * 0.44, 0, w * 0.12, h * 0.24);
    } else if (vinylIdx === 3) {
      // Two-Tone Split
      ctx.fillStyle = '#15151d';
      ctx.fillRect(0, h * 0.48, w, h * 0.52);
      ctx.fillStyle = '#ff7a1a';
      ctx.fillRect(0, h * 0.46, w, 6);
    } else if (vinylIdx === 4) {
      // Carbon Aero Top
      ctx.fillStyle = '#14161e';
      ctx.fillRect(w * 0.2, 0, w * 0.6, h * 0.72);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      for (let y = 0; y < h * 0.72; y += 8) {
        ctx.fillRect(w * 0.2, y, w * 0.6, 2);
      }
    } else if (vinylIdx === 5) {
      // Apex Checkers
      const size = 24;
      for (let y = Math.floor(h * 0.5); y < h; y += size) {
        for (let x = 0; x < w; x += size) {
          if (((x / size + y / size) | 0) % 2 === 0) {
            ctx.fillStyle = 'rgba(255,255,255,0.82)';
            ctx.fillRect(x, y, size, size);
          }
        }
      }
    }

    if (decalIdx === 1) {
      // Sponsor Stack bars
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(14, h * 0.25, 36, 8);
      ctx.fillRect(14, h * 0.31, 36, 8);
      ctx.fillStyle = '#ff7a1a';
      ctx.fillRect(14, h * 0.37, 36, 8);
    } else if (decalIdx === 2) {
      // Number Plate #01
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(w * 0.36, h * 0.22, w * 0.28, 42);
      ctx.fillStyle = '#121218';
      ctx.font = 'bold 28px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('01', w * 0.5, h * 0.22 + 30);
    } else if (decalIdx === 3) {
      // Geometric Hex Crest (no circular roundels)
      ctx.strokeStyle = '#ffd08a';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.22);
      ctx.lineTo(w * 0.61, h * 0.29);
      ctx.lineTo(w * 0.61, h * 0.41);
      ctx.lineTo(w * 0.5, h * 0.48);
      ctx.lineTo(w * 0.39, h * 0.41);
      ctx.lineTo(w * 0.39, h * 0.29);
      ctx.closePath();
      ctx.stroke();
    }
    drawPanelSeamsOnContext(ctx, w, h);
  });
}

export function createGlowTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(64, 64, (x) => {
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.3, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
  });
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(64, 128, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h / 2, 6, w / 2, h / 2, w * 0.65);
    g.addColorStop(0, 'rgba(5, 4, 12, 0.72)');
    g.addColorStop(0.65, 'rgba(5, 4, 12, 0.28)');
    g.addColorStop(1, 'rgba(5, 4, 12, 0)');
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
  });
}

export function createUnderglowTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(64, 128, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    const cx = w * 0.5;
    const cy = h * 0.5;
    x.save();
    x.translate(cx, cy);
    x.scale(1, h / w);
    const g = x.createRadialGradient(0, 0, w * 0.14, 0, 0, w * 0.49);
    g.addColorStop(0, 'rgba(255,255,255,0.65)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.92)');
    g.addColorStop(0.76, 'rgba(255,255,255,0.42)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.beginPath();
    x.arc(0, 0, w * 0.5, 0, Math.PI * 2);
    x.fill();
    x.restore();
  });
}

export function makeGlowSprite(
  glowTex: THREE.Texture,
  color: number,
  size: number,
): THREE.Sprite {
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      fog: false,
    }),
  );
  sp.scale.set(size, size, 1);
  return sp;
}

export interface SharedSceneMaterials {
  glowTex: THREE.CanvasTexture;
  underglowTex: THREE.CanvasTexture;
  contactShadowMat: THREE.MeshBasicMaterial;
  glassMat: THREE.MeshStandardMaterial;
  tireMat: THREE.MeshStandardMaterial;
  stripeMat: THREE.MeshBasicMaterial;
  tailMat: THREE.MeshBasicMaterial;
  headMat: THREE.MeshBasicMaterial;
  darkTrimMat: THREE.MeshStandardMaterial;
}

export function createSharedMaterials(): SharedSceneMaterials {
  const glowTex = createGlowTexture();
  const underglowTex = createUnderglowTexture();
  const shadowTex = createContactShadowTexture();
  return {
    glowTex,
    underglowTex,
    contactShadowMat: new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.75,
    }),
    glassMat: new THREE.MeshPhysicalMaterial({
      color: 0x0b1220,
      metalness: 0.88,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.4,
    }),
    tireMat: new THREE.MeshStandardMaterial({
      color: 0x0b0b10,
      metalness: 0.1,
      roughness: 0.85,
    }),
    stripeMat: new THREE.MeshBasicMaterial({ color: 0xd4dcf0 }),
    tailMat: new THREE.MeshBasicMaterial({ color: 0xff2a3d }),
    headMat: new THREE.MeshBasicMaterial({ color: 0xfff2d0 }),
    darkTrimMat: new THREE.MeshStandardMaterial({
      color: 0x161822,
      metalness: 0.4,
      roughness: 0.65,
    }),
  };
}

function addPart(
  parent: THREE.Object3D,
  sx: number,
  sy: number,
  sz: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
): THREE.Mesh {
  const m = new THREE.Mesh(SHARED_BOX_GEO, mat);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

interface MergePart {
  geo: THREE.BufferGeometry;
  matrix: THREE.Matrix4;
  colorHex?: number;
  uvChannel?: number;
  uvRect?: readonly [number, number, number, number];
}

const _mPos = new THREE.Vector3();
const _mQuat = new THREE.Quaternion();
const _mScale = new THREE.Vector3();
const _mEuler = new THREE.Euler();
const _mNormMat = new THREE.Matrix3();
const _mVert = new THREE.Vector3();
const _mNorm = new THREE.Vector3();
const _mColor = new THREE.Color();

function makePartMatrix(
  x: number,
  y: number,
  z: number,
  sx = 1,
  sy = 1,
  sz = 1,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.Matrix4 {
  _mPos.set(x, y, z);
  _mEuler.set(rx, ry, rz);
  _mQuat.setFromEuler(_mEuler);
  _mScale.set(sx, sy, sz);
  return new THREE.Matrix4().compose(_mPos, _mQuat, _mScale);
}

function mergeGeometries(parts: readonly MergePart[], withVertexColors: boolean): THREE.BufferGeometry {
  if (parts.length === 0) {
    const empty = new THREE.BufferGeometry();
    empty.userData.perCarOwned = true;
    return empty;
  }

  let totalVerts = 0;
  let totalIndices = 0;
  for (let p = 0; p < parts.length; p++) {
    const g = parts[p].geo;
    const pos = g.attributes.position;
    if (!pos) continue;
    totalVerts += pos.count;
    totalIndices += g.index ? g.index.count : pos.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = withVertexColors ? new Float32Array(totalVerts * 3) : null;
  const indices = totalVerts > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;

  for (let p = 0; p < parts.length; p++) {
    const part = parts[p];
    const g = part.geo;
    const pos = g.attributes.position;
    if (!pos) continue;
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;
    _mNormMat.getNormalMatrix(part.matrix);

    let cr = 1;
    let cg = 1;
    let cb = 1;
    if (colors) {
      _mColor.setHex(part.colorHex ?? 0xffffff);
      cr = _mColor.r;
      cg = _mColor.g;
      cb = _mColor.b;
    }
    const chanU = part.uvChannel !== undefined ? (part.uvChannel + 0.5) / 8 : -1;

    for (let i = 0; i < pos.count; i++) {
      _mVert.fromBufferAttribute(pos, i).applyMatrix4(part.matrix);
      const v3 = (vOffset + i) * 3;
      positions[v3] = _mVert.x;
      positions[v3 + 1] = _mVert.y;
      positions[v3 + 2] = _mVert.z;

      if (norm) {
        _mNorm.fromBufferAttribute(norm, i).applyMatrix3(_mNormMat).normalize();
      } else {
        _mNorm.set(0, 1, 0);
      }
      normals[v3] = _mNorm.x;
      normals[v3 + 1] = _mNorm.y;
      normals[v3 + 2] = _mNorm.z;

      const v2 = (vOffset + i) * 2;
      if (chanU >= 0) {
        uvs[v2] = chanU;
        uvs[v2 + 1] = 0.5;
      } else if (uv) {
        const srcU = uv.getX(i);
        const srcV = uv.getY(i);
        if (part.uvRect) {
          const [u0, v0, u1, v1] = part.uvRect;
          uvs[v2] = u0 + srcU * (u1 - u0);
          uvs[v2 + 1] = v0 + srcV * (v1 - v0);
        } else {
          uvs[v2] = srcU;
          uvs[v2 + 1] = srcV;
        }
      }

      if (colors) {
        colors[v3] = cr;
        colors[v3 + 1] = cg;
        colors[v3 + 2] = cb;
      }
    }

    if (g.index) {
      const idx = g.index;
      for (let i = 0; i < idx.count; i++) {
        indices[iOffset + i] = idx.getX(i) + vOffset;
      }
      iOffset += idx.count;
    } else {
      for (let i = 0; i < pos.count; i++) {
        indices[iOffset + i] = vOffset + i;
      }
      iOffset += pos.count;
    }
    vOffset += pos.count;
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (colors) {
    out.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  out.setIndex(new THREE.BufferAttribute(indices, 1));
  out.computeBoundingSphere();
  out.userData.perCarOwned = true;
  return out;
}

let STATIC_TRIM_VERTEX_MAT: THREE.MeshStandardMaterial | null = null;
function getStaticTrimVertexMat(): THREE.MeshStandardMaterial {
  if (STATIC_TRIM_VERTEX_MAT) return STATIC_TRIM_VERTEX_MAT;
  STATIC_TRIM_VERTEX_MAT = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    metalness: 0.42,
    roughness: 0.48,
    side: THREE.DoubleSide,
  });
  return STATIC_TRIM_VERTEX_MAT;
}

let WHEEL_VERTEX_MAT: THREE.MeshPhysicalMaterial | null = null;
function getWheelVertexMat(): THREE.MeshPhysicalMaterial {
  if (WHEEL_VERTEX_MAT) return WHEEL_VERTEX_MAT;
  WHEEL_VERTEX_MAT = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    vertexColors: true,
    metalness: 0.62,
    roughness: 0.28,
    clearcoat: 0.62,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.25,
  });
  return WHEEL_VERTEX_MAT;
}

let LOD1_STATIC_VERTEX_MAT: THREE.MeshStandardMaterial | null = null;
function getLod1StaticVertexMat(): THREE.MeshStandardMaterial {
  if (LOD1_STATIC_VERTEX_MAT) return LOD1_STATIC_VERTEX_MAT;
  LOD1_STATIC_VERTEX_MAT = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    metalness: 0.32,
    roughness: 0.62,
  });
  return LOD1_STATIC_VERTEX_MAT;
}

let LOD2_PROXY_VERTEX_MAT: THREE.MeshStandardMaterial | null = null;
function getLod2ProxyVertexMat(): THREE.MeshStandardMaterial {
  if (LOD2_PROXY_VERTEX_MAT) return LOD2_PROXY_VERTEX_MAT;
  LOD2_PROXY_VERTEX_MAT = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    metalness: 0.3,
    roughness: 0.48,
  });
  return LOD2_PROXY_VERTEX_MAT;
}

const WHEEL_HERO_CAP_GEO = new THREE.CylinderGeometry(0.056, 0.056, 0.014, 6).rotateZ(Math.PI / 2);

function setLightChannelColor(ud: CarMeshUserData, channel: VehicleLightChannel, hex: number): void {
  if (!ud.lightData || !ud.lightTex || !ud.lightChannelHex) return;
  if (ud.lightChannelHex[channel] === hex) return;
  ud.lightChannelHex[channel] = hex;
  const off = channel * 4;
  ud.lightData[off] = (hex >> 16) & 0xff;
  ud.lightData[off + 1] = (hex >> 8) & 0xff;
  ud.lightData[off + 2] = hex & 0xff;
  ud.lightData[off + 3] = 0xff;
  ud.lightTex.needsUpdate = true;
}

export function setCarCastShadow(car: THREE.Group, cast: boolean): void {
  const ud = car.userData as CarMeshUserData | undefined;
  if (!ud?.shadowCasters) return;
  for (let i = 0; i < ud.shadowCasters.length; i++) {
    ud.shadowCasters[i].castShadow = cast;
  }
}

export function selectNearestShadowCasterIndices(
  distSqList: readonly number[],
  maxCount: number,
  maxDistSq: number,
): Set<number> {
  const chosen = new Set<number>();
  if (maxCount <= 0) return chosen;
  const candidates: Array<{ idx: number; d2: number }> = [];
  for (let i = 0; i < distSqList.length; i++) {
    const d2 = distSqList[i];
    if (d2 <= maxDistSq) candidates.push({ idx: i, d2 });
  }
  candidates.sort((a, b) => a.d2 - b.d2);
  const lim = Math.min(maxCount, candidates.length);
  for (let i = 0; i < lim; i++) {
    chosen.add(candidates[i].idx);
  }
  return chosen;
}

function countVisibleDrawCalls(root: THREE.Object3D): number {
  let count = 0;
  root.traverse((obj) => {
    if (!obj.visible) return;
    const anyObj = obj as THREE.Mesh & THREE.Sprite;
    if (anyObj.isMesh || anyObj.isSprite) count++;
  });
  return count;
}

export function applyPaintFinishToMaterial(
  mat: THREE.MeshPhysicalMaterial,
  finish: PaintFinish,
  isArmoredCop = false,
): void {
  if (isArmoredCop) {
    if (mat.iridescence > 0) mat.needsUpdate = true;
    mat.metalness = 0.18;
    mat.roughness = 0.62;
    mat.clearcoat = 0.1;
    mat.clearcoatRoughness = 0.35;
    mat.iridescence = 0;
    mat.envMapIntensity = 0.7;
    return;
  }
  const spec = PAINT_FINISH_SPECS[finish] ?? PAINT_FINISH_SPECS.metallic;
  const iriChanged = (mat.iridescence > 0) !== (spec.iridescence > 0);
  mat.metalness = spec.metalness;
  mat.roughness = spec.roughness;
  mat.clearcoat = spec.clearcoat;
  mat.clearcoatRoughness = spec.clearcoatRoughness;
  mat.iridescence = spec.iridescence;
  mat.iridescenceIOR = spec.iridescenceIOR;
  mat.iridescenceThicknessMinimum = spec.iridescenceThicknessRange[0];
  mat.iridescenceThicknessMaximum = spec.iridescenceThicknessRange[1];
  mat.envMapIntensity = spec.envMapIntensity;
  if (iriChanged) mat.needsUpdate = true;
}

export function createCarGroup(
  scene: THREE.Scene,
  mats: SharedSceneMaterials,
  color: number,
  kind: CarKind,
  opts?: {
    carId?: string;
    brandId?: string;
    copVariant?: CopVariant;
    bodyScale?: [number, number, number];
    spoiler?: boolean;
    silhouette?: AnyVehicleSilhouette;
    visuals?: Partial<CarVisualConfig>;
    paintFinish?: PaintFinish;
    rimSizeIn?: RimSizeInches;
    rideOffsetY?: number;
    hasRoofBeacon?: boolean;
    hasCargoBox?: boolean;
    isBus?: boolean;
    quality?: QualityPreset;
    isRival?: boolean;
    forceHero?: boolean;
    rimColorHex?: number;
    underglowHex?: number;
  },
): THREE.Group {
  const g = new THREE.Group();
  const [bw, bh, bl] = opts?.bodyScale ?? [2.0, 0.7, 4.4];
  const sil = opts?.silhouette ?? 'coupe';
  const vis = opts?.visuals ?? {};
  const quality: QualityPreset = opts?.quality ?? 'medium';
  const isHero = kind === 'player' || Boolean(opts?.isRival) || Boolean(opts?.forceHero);
  const copVariant: CopVariant | undefined =
    kind === 'cop' ? (opts?.copVariant ?? (bw > 2.25 ? 'rhino' : 'civic')) : undefined;
  const bodyKit = vis.bodyKit ?? 0;
  const spoilerStyle =
    copVariant === 'cross'
      ? 3
      : copVariant === 'state' || copVariant === 'federal' || copVariant === 'interceptor'
        ? 2
        : copVariant === 'civic' || copVariant === 'rhino' || copVariant === 'swat'
          ? 0
          : (vis.spoiler ?? (opts?.spoiler ? 2 : 0));
  const hoodStyle = vis.hood ?? 0;
  const roofScoop = vis.roofScoop ?? 0;
  const rimColorHex =
    opts?.rimColorHex ?? RIM_COLORS[vis.rimColor ?? 0]?.hex ?? (copVariant === 'cross' ? 0xd9dee8 : 0x9aa3b4);
  const rimSizeIn: RimSizeInches = opts?.rimSizeIn ?? vis.rimSizeIn ?? 18;
  const tintIdx = vis.tint ?? 0;
  const vinylIdx = vis.vinyl ?? 0;
  const decalIdx = vis.decal ?? 0;
  const rideOffsetY = opts?.rideOffsetY ?? 0;

  let baseColor = color;
  if (kind === 'cop') {
    if (copVariant === 'civic') baseColor = 0x14171f;
    else if (copVariant === 'interceptor') baseColor = 0x1a2639;
    else if (copVariant === 'state') baseColor = 0x262b38;
    else if (copVariant === 'federal') baseColor = 0xf2f4f8;
    else if (copVariant === 'cross') baseColor = 0x0b0d12;
    else if (copVariant === 'swat') baseColor = 0x11151e;
    else baseColor = color || 0x14161f;
  }

  const vinylTex =
    kind === 'player' && (vinylIdx > 0 || decalIdx > 0)
      ? createVinylTexture(baseColor, vinylIdx, decalIdx)
      : null;

  const isArmoredCop = copVariant === 'rhino' || copVariant === 'swat';
  const paintFinish: PaintFinish = opts?.paintFinish ?? 'metallic';
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: vinylTex ? 0xffffff : baseColor,
    map: vinylTex ?? getPanelLineTexture(),
  });
  applyPaintFinishToMaterial(bodyMat, paintFinish, isArmoredCop);

  const glassColor =
    tintIdx === 1 ? 0x090c16 : tintIdx === 2 ? 0x040508 : tintIdx === 3 ? 0x3b2f10 : 0x101828;
  const carGlassMat =
    kind === 'player' && tintIdx > 0
      ? new THREE.MeshPhysicalMaterial({
          color: glassColor,
          metalness: tintIdx === 3 ? 0.92 : 0.84,
          roughness: 0.06,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04,
          envMapIntensity: 1.45,
        })
      : mats.glassMat;

  // Ground contact shadow disc (shared on LOD0 & LOD1, hidden on LOD2)
  const sh = new THREE.Mesh(SHARED_SHADOW_GEO, mats.contactShadowMat);
  sh.position.set(0, 0.03, 0);
  sh.scale.set(bw / 2.0, 1, bl / 4.4);
  g.add(sh);

  const bodyRoot = new THREE.Group();
  bodyRoot.position.y = rideOffsetY;
  g.add(bodyRoot);

  const lod0Body = new THREE.Group();
  const lod1Body = new THREE.Group();
  const lod2Body = new THREE.Group();
  lod1Body.visible = false;
  lod2Body.visible = false;
  bodyRoot.add(lod0Body, lod1Body, lod2Body);

  const widthBoost = bodyKit >= 2 ? 0.18 : bodyKit === 1 ? 0.08 : 0;
  const effectiveSil: AnyVehicleSilhouette =
    copVariant === 'rhino' || (kind === 'cop' && bw > 2.25 && copVariant !== 'swat')
      ? 'suv'
      : copVariant === 'swat'
        ? 'van'
        : sil;
  const shapeSpec = resolveCarShapeSpec(opts?.carId, effectiveSil, copVariant, opts?.bodyScale);
  const dim = shapeSpec.dim;
  const prof = shapeSpec.profile;
  const dimW = dim.width;
  const dimH = dim.height;
  const dimL = dim.length;
  sh.scale.set(dimW / 2.0, 1, dimL / 4.4);

  const underglowHex = kind === 'player' ? (opts?.underglowHex ?? 0) : 0;
  let underglowMesh: THREE.Mesh | undefined;
  if (underglowHex > 0) {
    const ugMat = new THREE.MeshBasicMaterial({
      map: mats.underglowTex,
      color: underglowHex,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    underglowMesh = new THREE.Mesh(SHARED_UNDERGLOW_GEO, ugMat);
    underglowMesh.position.set(0, 0.055, 0);
    underglowMesh.scale.set(dimW * 1.65, 1, dimL * 1.28);
    underglowMesh.renderOrder = 2;
    g.add(underglowMesh);
  }

  const hullTier: 'hero' | 'fleet' = isHero ? 'hero' : 'fleet';
  const hullPack = getLoftedHull(effectiveSil, quality, hullTier, shapeSpec);
  const lod1Pack = getLoftedHull(effectiveSil, 'low', 'fleet', shapeSpec);
  const hSpec = hullPack.spec;

  const scaleX = (dimW + widthBoost * 0.45) / (hullPack.rawHalfWidth * 2);
  const scaleY = 1.0;
  const scaleZ = dimL / hullPack.rawLength;
  const canopyScaleX = (dimW + widthBoost * 0.12) / (hullPack.rawHalfWidth * 2);

  const shadowCasters: THREE.Object3D[] = [];

  // ==================== LOD0: Data-Driven Lofted Hull & Greenhouse ====================
  const hullMesh0 = new THREE.Mesh(hullPack.hullGeo, bodyMat);
  hullMesh0.scale.set(scaleX, scaleY, scaleZ);
  lod0Body.add(hullMesh0);
  shadowCasters.push(hullMesh0);

  const canopyMesh0 = new THREE.Mesh(hullPack.canopyGeo, carGlassMat);
  canopyMesh0.scale.set(canopyScaleX, scaleY, scaleZ);
  lod0Body.add(canopyMesh0);
  shadowCasters.push(canopyMesh0);

  const trimParts0: MergePart[] = [];
  const bodyTrimParts0: MergePart[] = [];
  const badgeParts0: MergePart[] = [];
  const lightParts0: MergePart[] = [];
  const lod1StaticParts: MergePart[] = [];
  const lightParts1: MergePart[] = [];
  const lod2ProxyParts: MergePart[] = [];
  const lightParts2: MergePart[] = [];

  const DARK_TRIM_HEX = 0x161822;
  const ARCH_LINER_HEX = 0x08090d;
  const CHROME_HEX = 0xcfd6e2;
  const STRIPE_HEX = 0xd4dcf0;

  const pushBox = (
    list: MergePart[],
    w: number,
    h: number,
    l: number,
    x: number,
    y: number,
    z: number,
    colorHex: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): void => {
    list.push({
      geo: SHARED_BOX_GEO,
      matrix: makePartMatrix(x, y, z, w, h, l, rx, ry, rz),
      colorHex,
    });
  };

  const pushBodyBox = (
    w: number,
    h: number,
    l: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): void => {
    const target = vinylTex || isHero ? bodyTrimParts0 : trimParts0;
    pushBox(target, w, h, l, x, y, z, baseColor, rx, ry, rz);
  };

  const pushLightBox = (
    list: MergePart[],
    w: number,
    h: number,
    l: number,
    x: number,
    y: number,
    z: number,
    channel: VehicleLightChannel,
    ry = 0,
  ): void => {
    list.push({
      geo: SHARED_BOX_GEO,
      matrix: makePartMatrix(x, y, z, w, h, l, 0, ry, 0),
      uvChannel: channel,
    });
  };

  // Dark inner wheel-arch liner drums sized from real tire + arch clearance
  const archGapM = prof.archGap ?? 0.05;
  const linerR = dim.wheelRadius + archGapM * 0.65;
  const linerSy = linerR / 0.46;
  const linerSz = (linerR * 1.04) / 0.46;
  for (const sx of [-1, 1]) {
    for (const wzNorm of [hSpec.wheelZRear, hSpec.wheelZFront]) {
      trimParts0.push({
        geo: hullPack.archLinerGeo,
        matrix: makePartMatrix(
          sx * (dim.track * 0.5 - dim.tireWidth * 0.1 + widthBoost * 0.1),
          dim.wheelRadius * 0.92,
          wzNorm * dimL,
          Math.max(0.55, dim.tireWidth / 0.28),
          linerSy,
          linerSz,
        ),
        colorHex: ARCH_LINER_HEX,
      });
    }
  }

  const roofH = hullPack.roofY * scaleY;
  const fa = hullPack.frontAnchor;
  const ra = hullPack.rearAnchor;
  const fHalfW = fa.halfWidth * scaleX;
  const fLowY = fa.sillY * scaleY;
  const fTopY = fa.shoulderY * scaleY;
  const fSpanY = Math.max(0.18, fTopY - fLowY);
  const rHalfW = ra.halfWidth * scaleX;
  const rLowY = ra.sillY * scaleY;
  const rTopY = ra.shoulderY * scaleY;
  const rSpanY = Math.max(0.22, rTopY - rLowY);

  // Per-car front splitter / skidplate, grille, rear diffuser & exhausts anchored cleanly to bumper contours
  if (prof.frontSplitter === 'aggressive') {
    pushBox(trimParts0, dimW * 0.74 + widthBoost * 0.55, 0.052, bodyKit >= 3 ? 0.28 : 0.20, 0, Math.max(0.095, fLowY), dimL * 0.422, DARK_TRIM_HEX);
  } else if (prof.frontSplitter === 'lip') {
    pushBox(trimParts0, dimW * 0.66 + widthBoost * 0.45, 0.045, bodyKit >= 3 ? 0.24 : 0.16, 0, Math.max(0.105, fLowY), dimL * 0.43, DARK_TRIM_HEX);
  } else if (prof.frontSplitter === 'subtle') {
    pushBox(trimParts0, dimW * 0.56 + widthBoost * 0.35, 0.036, 0.12, 0, Math.max(0.11, fLowY + 0.005), dimL * 0.44, DARK_TRIM_HEX);
  } else if (prof.frontSplitter === 'skidplate') {
    pushBox(trimParts0, dimW * 0.48, 0.055, 0.22, 0, Math.max(0.16, fLowY + 0.015), dimL * 0.445, CHROME_HEX, -0.32, 0, 0);
  }
  pushBox(trimParts0, dimW * 0.70 + widthBoost * 0.5, 0.078, bodyKit >= 3 ? 0.24 : 0.15, 0, Math.max(0.13, rLowY + 0.015), -dimL * 0.435, DARK_TRIM_HEX);

  const grilleY = Math.min(0.86, fLowY + fSpanY * 0.44);
  const isUtilityCab = effectiveSil === 'bus' || effectiveSil === 'truck' || effectiveSil === 'van';
  const isUtilityBody = isUtilityCab || effectiveSil === 'suv' || effectiveSil === 'pickup';
  const fasciaFrontZ = dimL * (isUtilityBody ? 0.496 : 0.486);
  const fasciaRearZ = -dimL * (isUtilityBody ? 0.496 : 0.488);
  pushBox(trimParts0, Math.min(dimW * 0.46, fHalfW * 0.84), Math.min(0.20, fSpanY * 0.34), 0.045, 0, grilleY, fasciaFrontZ, DARK_TRIM_HEX);
  pushBox(trimParts0, Math.min(dimW * 0.50, fHalfW * 0.92), 0.052, 0.045, 0, fLowY + fSpanY * 0.16, fasciaFrontZ, DARK_TRIM_HEX);
  pushBox(trimParts0, Math.min(dimW * 0.28, rHalfW * 0.64), 0.10, 0.045, 0, rLowY + rSpanY * 0.38, fasciaRearZ, DARK_TRIM_HEX);
  for (const dx of [-dimW * 0.15, 0, dimW * 0.15]) {
    pushBox(trimParts0, 0.04, 0.10, 0.10, dx, Math.max(0.14, rLowY + 0.02), -dimL * 0.468, DARK_TRIM_HEX);
  }
  for (const sx of [-1, 1]) {
    trimParts0.push({
      geo: EXHAUST_PIPE_GEO,
      matrix: makePartMatrix(sx * dimW * 0.24, Math.max(0.16, rLowY + 0.03), -dimL * 0.474),
      colorHex: CHROME_HEX,
    });
  }

  // Beltline, hood dome, trunk deck & flush A/C pillars anchored directly to canopy profile
  const hoodSec = hullPack.spec.sections[Math.min(hullPack.spec.sections.length - 1, 7)];
  const deckSec = hullPack.spec.sections[1];
  const hoodY = hoodSec.crownY * scaleY;
  const deckY = deckSec.crownY * scaleY;
  const midBeltY = hullPack.spec.sections[4].shoulderY * scaleY;
  const cabinSillY = hullPack.spec.sections[4].sillY * scaleY;

  const pushPillarStrut = (
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    thicknessX: number,
    thicknessZ: number,
  ): void => {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    if (len < 0.05) return;
    const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    const mat4 = new THREE.Matrix4().compose(mid, q, new THREE.Vector3(thicknessX, len * 0.84, thicknessZ));
    const target = vinylTex || isHero ? bodyTrimParts0 : trimParts0;
    target.push({ geo: SHARED_BOX_GEO, matrix: mat4, colorHex: baseColor });
  };

  if (!isUtilityCab) {
    const hoodSlope =
      effectiveSil === 'exotic' || effectiveSil === 'hyper' ? 0.20 : effectiveSil === 'muscle' ? 0.08 : 0.14;
    const hoodAnchorZ = Math.min(dimL * 0.36, Math.max(dimL * 0.22, (0.5 - prof.hoodLength * 0.45) * dimL));
    pushBodyBox(dimW * 0.42, 0.02, dimL * Math.max(0.12, prof.hoodLength * 0.56), 0, hoodY - 0.008, hoodAnchorZ, hoodSlope, 0, 0);
    if (prof.roofline !== 'hatch' && prof.roofline !== 'estate' && effectiveSil !== 'suv' && effectiveSil !== 'pickup') {
      pushBodyBox(dimW * 0.48, 0.018, dimL * 0.10, 0, deckY - 0.006, -dimL * 0.39, -0.04, 0, 0);
    }
    const cArr = hullPack.spec.canopy;
    const cFrontBase = cArr[cArr.length - 1];
    const cFrontTop = cArr[Math.max(0, cArr.length - 3)];
    const cRearBase = cArr[0];
    const cRearTop = cArr[Math.min(cArr.length - 1, 1)];
    for (const sx of [-1, 1]) {
      pushBox(trimParts0, 0.024, 0.032, 0.14, sx * (dimW * 0.445 + widthBoost * 0.18), midBeltY * 0.88, -dimL * 0.02, DARK_TRIM_HEX);
      if (isHero && roofH > midBeltY + 0.14) {
        pushBox(
          trimParts0,
          0.018,
          (roofH - midBeltY) * 0.78,
          0.04,
          sx * canopyScaleX * 0.305,
          midBeltY + (roofH - midBeltY) * 0.42,
          hullPack.cabinZ * dimL,
          DARK_TRIM_HEX,
        );
      }
      const aBot = new THREE.Vector3(
        sx * cFrontBase.halfWidth * canopyScaleX * 0.93,
        (cFrontBase.baseY + 0.02) * scaleY,
        cFrontBase.z * scaleZ,
      );
      const aTop = new THREE.Vector3(
        sx * cFrontTop.halfWidth * (1 - cFrontTop.tumblehome) * canopyScaleX * 0.91,
        (cFrontTop.roofY - 0.035) * scaleY,
        cFrontTop.z * scaleZ,
      );
      pushPillarStrut(aBot, aTop, 0.026, 0.032);

      const cBot = new THREE.Vector3(
        sx * cRearBase.halfWidth * canopyScaleX * 0.93,
        (cRearBase.baseY + 0.02) * scaleY,
        cRearBase.z * scaleZ,
      );
      const cTop = new THREE.Vector3(
        sx * cRearTop.halfWidth * (1 - cRearTop.tumblehome) * canopyScaleX * 0.91,
        (cRearTop.roofY - 0.035) * scaleY,
        cRearTop.z * scaleZ,
      );
      pushPillarStrut(cBot, cTop, 0.034, 0.048);
    }
  } else {
    if (effectiveSil === 'bus') {
      pushBodyBox(canopyScaleX * 0.88, 0.05, dimL * 0.92, 0, roofH + 0.01, -dimL * 0.01);
      const sillBusY = hullPack.spec.canopy[0]?.baseY ?? 1.4;
      for (const sx of [-1, 1]) {
        for (const mz of [-0.32, -0.11, 0.1, 0.31]) {
          pushBox(
            trimParts0,
            0.024,
            Math.max(0.45, roofH - sillBusY),
            0.055,
            sx * canopyScaleX * 0.445,
            (roofH + sillBusY) * 0.5,
            dimL * mz,
            DARK_TRIM_HEX,
          );
        }
      }
    } else if (effectiveSil === 'truck') {
      const cabBelt = hullPack.spec.canopy[0]?.baseY ?? 1.3;
      const cabTop = roofH - 0.14;
      for (const sx of [-1, 1]) {
        const pillarH = Math.max(0.32, cabTop - cabBelt);
        pushBodyBox(0.034, pillarH, 0.06, sx * canopyScaleX * 0.415, cabBelt + pillarH * 0.5, dimL * 0.432);
      }
    }
  }

  // 2-part aerodynamic side mirrors (stalk + housing) seated cleanly at window base
  const mirrorY = isUtilityCab ? Math.min(roofH - 0.35, midBeltY * 0.86) : midBeltY - 0.01;
  const mirrorZ =
    effectiveSil === 'bus' ? dimL * 0.42 : effectiveSil === 'van' || effectiveSil === 'truck' ? dimL * 0.34 : dimL * 0.14;
  for (const sx of [-1, 1]) {
    pushBox(trimParts0, 0.06, 0.024, 0.042, sx * (dimW * 0.44 + widthBoost * 0.16), mirrorY, mirrorZ, DARK_TRIM_HEX);
    pushBodyBox(0.095, 0.048, 0.08, sx * (dimW * 0.485 + widthBoost * 0.16), mirrorY + 0.016, mirrorZ - 0.01);
  }

  if (bodyKit >= 1) {
    for (const sx of [-1, 1]) {
      pushBox(trimParts0, 0.12, 0.09, dimL * 0.50, sx * (dimW * 0.49 + widthBoost * 0.22), Math.max(0.14, cabinSillY + 0.02), 0, DARK_TRIM_HEX);
    }
  }
  if (bodyKit >= 2) {
    for (const sx of [-1, 1]) {
      for (const wzNorm of [hSpec.wheelZRear, hSpec.wheelZFront]) {
        pushBodyBox(0.13, 0.26, 0.78, sx * (dimW * 0.49 + 0.065), dim.wheelRadius * 1.12, wzNorm * dimL);
      }
    }
  }
  if (bodyKit >= 3) {
    for (const sx of [-1, 1]) {
      pushBox(trimParts0, 0.14, 0.05, 0.28, sx * (dimW * 0.51), fLowY + 0.07, dimL * 0.44, DARK_TRIM_HEX);
    }
  }

  if (hoodStyle === 1) {
    pushBox(trimParts0, 0.28, 0.055, 0.46, -dimW * 0.14, hoodY + 0.012, dimL * 0.24, DARK_TRIM_HEX);
    pushBox(trimParts0, 0.28, 0.055, 0.46, dimW * 0.14, hoodY + 0.012, dimL * 0.24, DARK_TRIM_HEX);
  } else if (hoodStyle === 2) {
    pushBox(trimParts0, dimW * 0.48, 0.075, dimL * 0.26, 0, hoodY + 0.022, dimL * 0.24, DARK_TRIM_HEX);
  }

  if (roofScoop === 1) {
    pushBox(trimParts0, 0.34, 0.11, 0.54, 0, roofH + 0.045, hullPack.cabinZ * dimL, DARK_TRIM_HEX);
  } else if (roofScoop === 2) {
    pushBox(trimParts0, 0.20, 0.11, 0.58, -0.20, roofH + 0.045, hullPack.cabinZ * dimL, DARK_TRIM_HEX);
    pushBox(trimParts0, 0.20, 0.11, 0.58, 0.20, roofH + 0.045, hullPack.cabinZ * dimL, DARK_TRIM_HEX);
  }

  // Fictional brand emblems on grille & trunk (merged into 1 badges mesh)
  const resolvedBrandId: BrandId =
    opts?.brandId || opts?.carId
      ? resolveBrandId(opts?.brandId ?? opts?.carId?.split('-')[0] ?? 'valken')
      : pickFleetBrand(`${effectiveSil}:${copVariant ?? ''}:${color}:${dimW.toFixed(2)}`);
  let badgeCount = 0;
  {
    const badgeMat = getBrandBadgeMat(resolvedBrandId);
    const badgeZ = dimL * 0.501;
    badgeParts0.push({ geo: BADGE_PLANE_GEO, matrix: makePartMatrix(0, grilleY + 0.04, badgeZ) });
    badgeCount++;
    badgeParts0.push({
      geo: BADGE_PLANE_GEO,
      matrix: makePartMatrix(0, Math.min(rTopY - 0.06, rLowY + rSpanY * 0.72), -badgeZ, 1, 1, 1, 0, Math.PI, 0),
    });
    badgeCount++;
    const badgesGeo0 = mergeGeometries(badgeParts0, false);
    const badgesMesh0 = new THREE.Mesh(badgesGeo0, badgeMat);
    lod0Body.add(badgesMesh0);
  }

  let extraEnvelopeMaxY = 0;

  // Civilian role attachments (shared style across LOD0 & LOD1)
  if (opts?.hasRoofBeacon) {
    pushLightBox(lightParts0, 0.56, 0.16, 0.26, 0, roofH + 0.07, hullPack.cabinZ * dimL, 7);
    pushBox(trimParts0, 0.62, 0.035, 0.30, 0, roofH + 0.01, hullPack.cabinZ * dimL, DARK_TRIM_HEX);
    pushLightBox(lightParts1, 0.56, 0.16, 0.26, 0, roofH + 0.07, hullPack.cabinZ * dimL, 7);
  }
  if (opts?.hasCargoBox) {
    const frameTopY = deckY;
    const boxH = Math.max(1.0, dimH - frameTopY);
    const boxCenterY = frameTopY + boxH * 0.5;
    extraEnvelopeMaxY = Math.max(extraEnvelopeMaxY, frameTopY + boxH);
    pushBox(trimParts0, dimW * 0.94, boxH, dimL * 0.64, 0, boxCenterY, -dimL * 0.17, 0xe6eaf0);
    pushBox(trimParts0, dimW * 0.95, 0.06, dimL * 0.65, 0, boxCenterY + boxH * 0.48, -dimL * 0.17, DARK_TRIM_HEX);
    pushBox(trimParts0, dimW * 0.95, 0.06, dimL * 0.65, 0, boxCenterY - boxH * 0.46, -dimL * 0.17, DARK_TRIM_HEX);
    pushBox(lod1StaticParts, dimW * 0.94, boxH, dimL * 0.64, 0, boxCenterY, -dimL * 0.17, 0xe6eaf0);
  }
  if (opts?.isBus) {
    const acCenterY = roofH + 0.03;
    const acH = 0.06;
    extraEnvelopeMaxY = Math.max(extraEnvelopeMaxY, acCenterY + acH * 0.5);
    pushLightBox(lightParts0, dimW * 0.66, 0.15, 0.06, 0, roofH - 0.12, dimL * 0.465, 7);
    pushBox(trimParts0, dimW * 0.52, acH, 1.1, 0, acCenterY, -dimL * 0.12, DARK_TRIM_HEX);
    pushBox(trimParts0, dimW * 0.52, acH, 1.0, 0, acCenterY, dimL * 0.2, DARK_TRIM_HEX);
    pushLightBox(lightParts1, dimW * 0.66, 0.15, 0.06, 0, roofH - 0.12, dimL * 0.465, 7);
    pushBox(lod1StaticParts, dimW * 0.52, acH, 1.1, 0, acCenterY, -dimL * 0.12, DARK_TRIM_HEX);
  }

  // ==================== LOD1: Lightweight Curved Lofted Hull ====================
  const scaleX1 = (dimW + widthBoost * 0.35) / (lod1Pack.rawHalfWidth * 2);
  const scaleZ1 = dimL / lod1Pack.rawLength;
  const canopyScaleX1 = (dimW + widthBoost * 0.1) / (lod1Pack.rawHalfWidth * 2);
  const hullMesh1 = new THREE.Mesh(lod1Pack.hullGeo, bodyMat);
  hullMesh1.scale.set(scaleX1, scaleY, scaleZ1);
  const canopyMesh1 = new THREE.Mesh(lod1Pack.canopyGeo, carGlassMat);
  canopyMesh1.scale.set(canopyScaleX1, scaleY, scaleZ1);
  lod1Body.add(hullMesh1, canopyMesh1);
  shadowCasters.push(hullMesh1, canopyMesh1);

  // ==================== LOD2: 380-tri Lofted Hull + Canopy/Cargo Proxy ====================
  const lod2Pack = getLod2LoftedHull(effectiveSil, shapeSpec);
  const scaleX2 = (dimW + widthBoost * 0.35) / (lod2Pack.rawHalfWidth * 2);
  const scaleZ2 = dimL / lod2Pack.rawLength;
  lod2ProxyParts.push({
    geo: lod2Pack.hullGeo,
    matrix: makePartMatrix(0, 0, 0, scaleX2, scaleY, scaleZ2),
    colorHex: baseColor,
  });
  if (opts?.hasCargoBox) {
    const frameTopY = deckY;
    const boxH = Math.max(1.0, dimH - frameTopY);
    const boxCenterY = frameTopY + boxH * 0.5;
    pushBox(lod2ProxyParts, dimW * 0.94, boxH, dimL * 0.64, 0, boxCenterY, -dimL * 0.17, STRIPE_HEX);
  } else {
    const cb = lod2Pack.canopyBounds;
    const cbY = ((cb.baseY + cb.roofY) * 0.5) * scaleY;
    const cbH = Math.max(0.22, (cb.roofY - cb.baseY) * scaleY * 0.96);
    const cbW = ((dimW + widthBoost * 0.1) / (lod2Pack.rawHalfWidth * 2)) * cb.halfWidth * 1.85;
    const cbL = Math.max(0.75, (cb.maxZ - cb.minZ) * dimL * 0.92);
    const cbZ = ((cb.minZ + cb.maxZ) * 0.5) * dimL;
    pushBox(lod2ProxyParts, cbW, cbH, cbL, 0, cbY, cbZ, glassColor);
  }

  // ==================== Wheels (Sized from Dimension Table & Centered in Arches) ====================
  const wheels: THREE.Object3D[] = [];
  const frontKnuckles: THREE.Group[] = [];
  const wheelX = dim.track * 0.5 + widthBoost * 0.2;
  const wheelY = dim.wheelRadius;
  const effectiveRimRadius = computeClampedRimRadius(dim.wheelRadius, dim.rimRadius, rimSizeIn);
  const rimRatio = effectiveRimRadius / 0.245;
  const widthRatio = Math.max(0.68, dim.tireWidth / 0.26);
  const spokeOffset = effectiveRimRadius * 0.47;
  const faceX = dim.tireWidth * 0.43;

  const lod0Wheels = new THREE.Group();
  const lod1Wheels = new THREE.Group();
  lod1Wheels.visible = false;
  g.add(lod0Wheels, lod1Wheels);

  const caliperColorHex =
    kind === 'player' ? 0xd93025 : copVariant === 'cross' ? 0xff2a3d : 0x333742;
  const wheelGeoPack = getParametricWheelGeos(dim.wheelRadius, effectiveRimRadius, dim.tireWidth, isHero);
  const TIRE_HEX = 0x0b0b10;
  const heroHubHex = isHero ? 0xffa818 : rimColorHex;

  const wheelVertMat = getWheelVertexMat();

  for (const sx of [-1, 1]) {
    for (const wzNorm of [hSpec.wheelZRear, hSpec.wheelZFront]) {
      const wz = wzNorm * dimL;

      // Static brake caliper baked into staticTrimParts at wheel position (0 extra draw calls!)
      pushBox(
        trimParts0,
        0.075 * widthRatio,
        effectiveRimRadius * 0.56,
        effectiveRimRadius * 0.38,
        sx * wheelX - sx * (dim.tireWidth * 0.11),
        wheelY + effectiveRimRadius * 0.34,
        wz + (wz > 0 ? -1 : 1) * effectiveRimRadius * 0.36,
        caliperColorHex,
      );

      // LOD0 merged spinning wheel (tire + barrel + hub + 5 spokes + rotor (+ hero cap crest))
      const wheelParts: MergePart[] = [
        { geo: wheelGeoPack.tireGeo, matrix: makePartMatrix(0, 0, 0), colorHex: TIRE_HEX },
        { geo: wheelGeoPack.barrelGeo, matrix: makePartMatrix(sx * faceX, 0, 0), colorHex: rimColorHex },
        { geo: wheelGeoPack.hubGeo, matrix: makePartMatrix(0, 0, 0), colorHex: rimColorHex },
        { geo: wheelGeoPack.rotorGeo, matrix: makePartMatrix(0, 0, 0), colorHex: CHROME_HEX },
      ];
      for (let sp = 0; sp < 5; sp++) {
        const ang = (sp * Math.PI * 2) / 5;
        wheelParts.push({
          geo: WHEEL_SPOKE_GEO,
          matrix: makePartMatrix(
            sx * faceX,
            Math.cos(ang) * spokeOffset,
            Math.sin(ang) * spokeOffset,
            widthRatio * 0.9,
            rimRatio,
            Math.max(0.75, rimRatio * 0.92),
            ang,
            0,
            0,
          ),
          colorHex: rimColorHex,
        });
      }
      if (isHero) {
        wheelParts.push({
          geo: WHEEL_HERO_CAP_GEO,
          matrix: makePartMatrix(sx * (dim.tireWidth * 0.48), 0, 0, rimRatio, rimRatio, rimRatio),
          colorHex: heroHubHex,
        });
        badgeCount++;
      }

      const wheelGeo0 = mergeGeometries(wheelParts, true);
      const wheelMesh = new THREE.Mesh(wheelGeo0, wheelVertMat);
      shadowCasters.push(wheelMesh);

      const knuckle = new THREE.Group();
      knuckle.position.set(sx * wheelX, wheelY, wz);
      knuckle.add(wheelMesh);
      lod0Wheels.add(knuckle);
      if (wz > 0) frontKnuckles.push(knuckle);
      wheels.push(wheelMesh);

      // LOD1 simplified wheels merged into lod1StaticParts (all 4 wheels = 1 draw call!)
      lod1StaticParts.push({
        geo: wheelGeoPack.simpleTireGeo,
        matrix: makePartMatrix(sx * wheelX, wheelY, wz),
        colorHex: TIRE_HEX,
      });
      lod1StaticParts.push({
        geo: SHARED_BOX_GEO,
        matrix: makePartMatrix(
          sx * wheelX,
          wheelY,
          wz,
          dim.tireWidth * 0.98,
          effectiveRimRadius * 1.38,
          effectiveRimRadius * 1.38,
        ),
        colorHex: rimColorHex,
      });
    }
  }

  // ==================== Lights Anchored to Bumper Contours Across All LODs ====================
  const lightData = new Uint8Array(8 * 4);
  const lightChannelHex = [
    0xb8bfcc, // 0: head
    0x8a1019, // 1: tail
    0x262930, // 2: rev
    0x4b2f0b, // 3: leftInd
    0x4b2f0b, // 4: rightInd
    0x2a0a0e, // 5: copRed
    0x0a1633, // 6: copBlue
    0xffe066, // 7: amberSign (taxi / bus)
  ];
  for (let ch = 0; ch < 8; ch++) {
    const hx = lightChannelHex[ch];
    lightData[ch * 4] = (hx >> 16) & 0xff;
    lightData[ch * 4 + 1] = (hx >> 8) & 0xff;
    lightData[ch * 4 + 2] = hx & 0xff;
    lightData[ch * 4 + 3] = 0xff;
  }
  const lightTex = new THREE.DataTexture(lightData, 8, 1, THREE.RGBAFormat);
  lightTex.colorSpace = THREE.SRGBColorSpace;
  lightTex.magFilter = THREE.NearestFilter;
  lightTex.minFilter = THREE.NearestFilter;
  lightTex.generateMipmaps = false;
  lightTex.needsUpdate = true;

  const lightMat = new THREE.MeshStandardMaterial({
    color: 0x18191e,
    map: lightTex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: lightTex,
    emissiveIntensity: 1.25,
    roughness: 0.16,
    metalness: 0.1,
  });

  const headGlows: THREE.Sprite[] = [];
  const tailGlows: THREE.Sprite[] = [];
  const leftIndGlows: THREE.Sprite[] = [];
  const rightIndGlows: THREE.Sprite[] = [];

  const headY = isUtilityBody ? Math.min(1.06, fLowY + fSpanY * 0.62) : Math.min(0.86, fLowY + fSpanY * 0.62);
  const fogY = fLowY + fSpanY * (isUtilityBody ? 0.24 : 0.22);
  const tailY = isUtilityBody ? Math.min(1.12, rLowY + rSpanY * 0.7) : Math.min(1.06, rLowY + rSpanY * 0.7);
  const headX = isUtilityBody ? Math.min(dimW * 0.34, fHalfW * 0.7) : Math.min(dimW * 0.3, fHalfW * 0.62);
  const tailX = isUtilityBody ? Math.min(dimW * 0.35, rHalfW * 0.72) : Math.min(dimW * 0.31, rHalfW * 0.64);
  const headZ = dimL * (isUtilityBody ? 0.498 : 0.488);
  const tailZ = -dimL * (isUtilityBody ? 0.498 : 0.49);
  const headLensW = dimW * (isUtilityBody ? 0.165 : 0.125);
  const headLensH = isUtilityBody ? 0.105 : 0.064;
  const fogLensW = dimW * (isUtilityBody ? 0.092 : 0.068);
  const fogLensH = isUtilityBody ? 0.064 : 0.042;
  const tailLensW = dimW * (isUtilityBody ? 0.195 : 0.165);
  const tailLensH = isUtilityBody ? 0.102 : 0.064;
  const indW = dimW * (isUtilityBody ? 0.076 : 0.064);
  const indH = isUtilityBody ? 0.068 : 0.052;
  const indFrontX = Math.min(isUtilityBody ? headX + headLensW * 0.5 : headX + dimW * 0.078, fHalfW * 0.86);
  const indRearX = Math.min(isUtilityBody ? tailX + tailLensW * 0.48 : tailX + dimW * 0.084, rHalfW * 0.86);

  for (const sx of [-1, 1]) {
    const hYaw = isUtilityCab ? 0 : sx * (isUtilityBody ? 0.08 : 0.22);
    const tYaw = isUtilityCab ? 0 : -sx * (isUtilityBody ? 0.07 : 0.16);
    const indFYaw = isUtilityCab ? 0 : sx * (isUtilityBody ? 0.12 : 0.24);
    const indRYaw = isUtilityCab ? 0 : -sx * (isUtilityBody ? 0.1 : 0.18);

    pushBox(trimParts0, headLensW + dimW * 0.025, headLensH + 0.026, 0.055, sx * headX, headY, headZ - 0.016, DARK_TRIM_HEX, 0, hYaw, 0);
    pushLightBox(lightParts0, headLensW, headLensH, 0.052, sx * headX, headY, headZ + (isUtilityBody ? 0.006 : 0), 0, hYaw);
    pushLightBox(lightParts0, fogLensW, fogLensH, 0.048, sx * headX * 0.96, fogY, headZ + (isUtilityBody ? 0.01 : 0.004), 0, hYaw);

    const hg = makeGlowSprite(mats.glowTex, 0xfff3d4, 1.35);
    hg.position.set(sx * headX, headY, dimL * 0.525);
    hg.visible = false;
    bodyRoot.add(hg);
    headGlows.push(hg);

    pushBox(trimParts0, tailLensW + dimW * 0.026, tailLensH + 0.028, 0.055, sx * tailX, tailY, tailZ + 0.016, DARK_TRIM_HEX, 0, tYaw, 0);
    pushLightBox(lightParts0, tailLensW, tailLensH, 0.052, sx * tailX, tailY, tailZ - (isUtilityBody ? 0.006 : 0), 1, tYaw);
    pushLightBox(
      lightParts0,
      dimW * (isUtilityBody ? 0.074 : 0.054),
      isUtilityBody ? 0.048 : 0.034,
      0.05,
      sx * tailX * 0.7,
      tailY - 0.038,
      tailZ - (isUtilityBody ? 0.01 : 0.002),
      2,
      tYaw,
    );

    const indCh: VehicleLightChannel = sx < 0 ? 4 : 3;
    pushLightBox(lightParts0, indW, indH, 0.058, sx * indFrontX, headY + 0.005, headZ - (isUtilityBody ? 0.004 : 0.015), indCh, indFYaw);
    pushLightBox(lightParts0, indW + dimW * 0.006, indH + 0.004, 0.058, sx * indRearX, tailY + 0.005, tailZ + (isUtilityBody ? 0.004 : 0.008), indCh, indRYaw);

    // LOD1 simplified light bars & corner turn indicators
    pushLightBox(lightParts1, headLensW * 1.1, Math.max(0.074, headLensH * 0.85), 0.052, sx * headX, headY, dimL * (isUtilityBody ? 0.498 : 0.486), 0);
    pushLightBox(lightParts1, tailLensW * 1.05, Math.max(0.074, tailLensH * 0.85), 0.052, sx * tailX, tailY, -dimL * (isUtilityBody ? 0.498 : 0.486), 1);
    pushLightBox(lightParts1, indW * 1.1, indH * 1.1, 0.056, sx * indFrontX, headY, dimL * (isUtilityBody ? 0.496 : 0.482), indCh);
    pushLightBox(lightParts1, indW * 1.12, indH * 1.1, 0.056, sx * indRearX, tailY, -dimL * (isUtilityBody ? 0.496 : 0.482), indCh);

    // LOD2 corner blinker modules built into bumper ends
    pushLightBox(lightParts2, dimW * 0.14, 0.09, 0.068, sx * dimW * 0.42, headY, dimL * 0.50, indCh);
    pushLightBox(lightParts2, dimW * 0.14, 0.09, 0.068, sx * dimW * 0.42, tailY, -dimL * 0.50, indCh);

    // Night & distant-LOD amber turn-signal glow sprites
    const igF = makeGlowSprite(mats.glowTex, 0xffa818, 0.85);
    igF.position.set(sx * indFrontX, headY + 0.005, dimL * 0.522);
    igF.visible = false;
    bodyRoot.add(igF);

    const igR = makeGlowSprite(mats.glowTex, 0xffa818, 0.85);
    igR.position.set(sx * indRearX, tailY + 0.005, -dimL * 0.522);
    igR.visible = false;
    bodyRoot.add(igR);

    if (sx > 0) {
      leftIndGlows.push(igF, igR);
    } else {
      rightIndGlows.push(igF, igR);
    }

    const tg = makeGlowSprite(mats.glowTex, 0xd91818, 0.58);
    tg.position.set(sx * tailX, tailY, -dimL * 0.518);
    tg.visible = false;
    bodyRoot.add(tg);
    tailGlows.push(tg);
  }

  // LOD2 full-width light strips
  pushLightBox(lightParts2, dimW * 0.68, 0.09, 0.06, 0, headY, dimL * 0.498, 0);
  pushLightBox(lightParts2, dimW * 0.68, 0.09, 0.06, 0, tailY, -dimL * 0.498, 1);

  let headBeamCone: THREE.Mesh | undefined;
  let headlightsForward = true;
  if (kind === 'player' || kind === 'cop') {
    const beamGeo = new THREE.ConeGeometry(4.4, 24, 14, 1, true);
    beamGeo.translate(0, -12, 0);
    beamGeo.rotateX(-Math.PI / 2);
    beamGeo.userData.perCarOwned = true;
    headBeamCone = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({
        color: 0xfff2cc,
        transparent: true,
        opacity: 0.08,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    headBeamCone.position.set(0, headY + 0.04, dimL * 0.5);
    headBeamCone.rotation.x = 0.02;
    headBeamCone.scale.set(1, 0.32, 1);
    headBeamCone.visible = false;
    bodyRoot.add(headBeamCone);
    const posAttr = beamGeo.attributes.position;
    let maxZ = -999;
    for (let vi = 0; vi < posAttr.count; vi++) {
      if (posAttr.getZ(vi) > maxZ) maxZ = posAttr.getZ(vi);
    }
    headlightsForward = maxZ > 5;
  }

  const ud: CarMeshUserData = {
    bodyMat,
    hullMesh: hullMesh0,
    baseHullGeo: hullPack.hullGeo,
    isHero,
    silhouette: effectiveSil,
    baseColorHex: baseColor,
    bodyScale: [dimW, dimH, dimL],
    hasCargoBox: opts?.hasCargoBox,
    isBus: opts?.isBus,
    copVariant,
    wheels,
    frontKnuckles,
    bodyRoot,
    vinylTex,
    headGlows,
    headBeamCone,
    tailGlows,
    leftIndGlows,
    rightIndGlows,
    lightTex,
    lightData,
    lightMat,
    lightChannelHex,
    lod0Group: lod0Body,
    lod1Group: lod1Body,
    lod2Group: lod2Body,
    canopyMesh: canopyMesh0,
    lod0Wheels,
    lod1Wheels,
    contactShadowMesh: sh,
    underglowMesh,
    underglowHex,
    shadowCasters,
    currentLod: 0,
    badgeCount,
    headlightsForward,
    hasSculptedHull: true,
    shapeSpec,
  };

  if (kind === 'cop') {
    const WHITE_HEX = 0xf1f5f9;
    const SILVER_HEX = 0xd0d7e4;
    const NAVY_HEX = 0x163878;
    const barZ = hullPack.cabinZ * dimL;

    if (copVariant === 'civic') {
      pushBox(trimParts0, dimW * 0.94, 0.34, dimL * 0.32, 0, midBeltY * 0.65, 0, WHITE_HEX);
      pushBox(trimParts0, dimW * 0.54, 0.06, dimL * 0.2, 0, roofH + 0.025, barZ, WHITE_HEX);
      pushBox(trimParts0, dimW * 0.68, 0.32, 0.14, 0, grilleY + 0.05, dimL * 0.502, DARK_TRIM_HEX);
      for (const sx of [-0.28, 0.28]) {
        pushBox(trimParts0, 0.09, 0.4, 0.16, sx, grilleY + 0.08, dimL * 0.506, DARK_TRIM_HEX);
      }
      pushLightBox(lightParts0, 0.64, 0.13, 0.28, -0.4, roofH + 0.1, barZ, 5);
      pushLightBox(lightParts0, 0.64, 0.13, 0.28, 0.4, roofH + 0.1, barZ, 6);
      pushBox(lod1StaticParts, dimW * 0.94, 0.34, dimL * 0.32, 0, midBeltY * 0.65, 0, WHITE_HEX);
      ud.redGlow = makeGlowSprite(mats.glowTex, 0xff2a3d, 6.8);
      ud.blueGlow = makeGlowSprite(mats.glowTex, 0x2a6bff, 6.8);
      ud.redGlow.position.set(-0.42, roofH + 0.18, barZ);
      ud.blueGlow.position.set(0.42, roofH + 0.18, barZ);
    } else if (copVariant === 'interceptor') {
      pushBox(trimParts0, dimW * 0.94, 0.16, dimL * 0.46, 0, midBeltY * 0.66, 0, SILVER_HEX);
      pushBox(trimParts0, 0.14, 0.05, dimL * 0.54, -0.22, hoodY + 0.015, dimL * 0.04, SILVER_HEX);
      pushBox(trimParts0, 0.14, 0.05, dimL * 0.54, 0.22, hoodY + 0.015, dimL * 0.04, SILVER_HEX);
      pushLightBox(lightParts0, 0.56, 0.1, 0.22, -0.34, roofH + 0.08, barZ, 5);
      pushLightBox(lightParts0, 0.56, 0.1, 0.22, 0.34, roofH + 0.08, barZ, 6);
      ud.redGlow = makeGlowSprite(mats.glowTex, 0xff2a3d, 7.0);
      ud.blueGlow = makeGlowSprite(mats.glowTex, 0x2a6bff, 7.0);
      ud.redGlow.position.set(-0.36, roofH + 0.16, barZ);
      ud.blueGlow.position.set(0.36, roofH + 0.16, barZ);
    } else if (copVariant === 'state') {
      pushBox(trimParts0, dimW * 0.32, 0.06, 0.48, -0.26, hoodY + 0.015, dimL * 0.24, DARK_TRIM_HEX);
      pushBox(trimParts0, dimW * 0.32, 0.06, 0.48, 0.26, hoodY + 0.015, dimL * 0.24, DARK_TRIM_HEX);
      pushLightBox(lightParts0, 0.4, 0.08, 0.1, -0.32, grilleY + 0.08, dimL * 0.495, 5);
      pushLightBox(lightParts0, 0.4, 0.08, 0.1, 0.32, grilleY + 0.08, dimL * 0.495, 6);
      ud.redGlow = makeGlowSprite(mats.glowTex, 0xff2a3d, 6.2);
      ud.blueGlow = makeGlowSprite(mats.glowTex, 0x2a6bff, 6.2);
      ud.redGlow.position.set(-0.34, roofH - 0.08, dimL * 0.18);
      ud.blueGlow.position.set(0.34, roofH - 0.08, dimL * 0.18);
    } else if (copVariant === 'federal') {
      pushBox(trimParts0, dimW * 0.14, 0.055, dimL * 0.62, -0.22, hoodY + 0.01, dimL * 0.05, NAVY_HEX);
      pushBox(trimParts0, dimW * 0.14, 0.055, dimL * 0.62, 0.22, hoodY + 0.01, dimL * 0.05, NAVY_HEX);
      pushBox(trimParts0, dimW * 0.94, 0.18, dimL * 0.26, 0, midBeltY * 0.65, 0, NAVY_HEX);
      pushLightBox(lightParts0, 0.54, 0.09, 0.2, -0.32, roofH + 0.07, barZ, 5);
      pushLightBox(lightParts0, 0.54, 0.09, 0.2, 0.32, roofH + 0.07, barZ, 6);
      ud.redGlow = makeGlowSprite(mats.glowTex, 0xff2a3d, 7.2);
      ud.blueGlow = makeGlowSprite(mats.glowTex, 0x2a6bff, 7.2);
      ud.redGlow.position.set(-0.36, roofH + 0.14, barZ);
      ud.blueGlow.position.set(0.36, roofH + 0.14, barZ);
    } else if (copVariant === 'cross') {
      pushBox(trimParts0, 0.18, 0.05, dimL * 0.66, -0.2, hoodY + 0.01, dimL * 0.06, SILVER_HEX);
      pushBox(trimParts0, 0.18, 0.05, dimL * 0.66, 0.2, hoodY + 0.01, dimL * 0.06, SILVER_HEX);
      pushBox(trimParts0, 0.16, 0.05, dimL * 0.22, -0.2, roofH + 0.02, barZ, SILVER_HEX);
      pushBox(trimParts0, 0.16, 0.05, dimL * 0.22, 0.2, roofH + 0.02, barZ, SILVER_HEX);
      pushBox(trimParts0, dimW * 0.98, 0.12, 0.22, 0, midBeltY * 0.62, 0, SILVER_HEX);
      pushLightBox(lightParts0, 0.56, 0.1, 0.22, -0.34, roofH + 0.08, barZ, 5);
      pushLightBox(lightParts0, 0.56, 0.1, 0.22, 0.34, roofH + 0.08, barZ, 6);
      ud.redGlow = makeGlowSprite(mats.glowTex, 0xff2a3d, 8.2);
      ud.blueGlow = makeGlowSprite(mats.glowTex, 0x2a6bff, 8.2);
      ud.redGlow.position.set(-0.38, roofH + 0.16, barZ);
      ud.blueGlow.position.set(0.38, roofH + 0.16, barZ);
    } else if (copVariant === 'swat') {
      pushBox(trimParts0, dimW * 0.9, 0.58, 0.22, 0, grilleY + 0.14, dimL * 0.506, DARK_TRIM_HEX);
      pushBox(trimParts0, dimW * 0.96, 0.22, dimL * 0.54, 0, midBeltY * 0.72, -dimL * 0.08, DARK_TRIM_HEX);
      pushBox(trimParts0, dimW * 0.84, 0.15, 0.22, 0, headY + 0.22, dimL * 0.506, CHROME_HEX);
      pushLightBox(lightParts0, 0.72, 0.16, 0.3, -0.46, roofH + 0.1, dimL * 0.24, 5);
      pushLightBox(lightParts0, 0.72, 0.16, 0.3, 0.46, roofH + 0.1, dimL * 0.24, 6);
      ud.redGlow = makeGlowSprite(mats.glowTex, 0xff2a3d, 7.8);
      ud.blueGlow = makeGlowSprite(mats.glowTex, 0x2a6bff, 7.8);
      ud.redGlow.position.set(-0.48, roofH + 0.2, dimL * 0.24);
      ud.blueGlow.position.set(0.48, roofH + 0.2, dimL * 0.24);
    } else {
      pushBox(trimParts0, dimW * 0.86, 0.52, 0.22, 0, grilleY + 0.1, dimL * 0.506, DARK_TRIM_HEX);
      pushBox(trimParts0, dimW * 0.92, 0.15, 0.24, 0, headY + 0.16, dimL * 0.51, CHROME_HEX);
      for (const sx of [-0.44, 0, 0.44]) {
        pushBox(trimParts0, 0.11, 0.62, 0.2, sx, grilleY + 0.12, dimL * 0.51, DARK_TRIM_HEX);
      }
      pushLightBox(lightParts0, 0.72, 0.16, 0.32, -0.46, roofH + 0.1, barZ, 5);
      pushLightBox(lightParts0, 0.72, 0.16, 0.32, 0.46, roofH + 0.1, barZ, 6);
      ud.redGlow = makeGlowSprite(mats.glowTex, 0xff2a3d, 7.6);
      ud.blueGlow = makeGlowSprite(mats.glowTex, 0x2a6bff, 7.6);
      ud.redGlow.position.set(-0.48, roofH + 0.2, barZ);
      ud.blueGlow.position.set(0.48, roofH + 0.2, barZ);
    }

    pushLightBox(lightParts1, 0.56, 0.12, 0.24, -0.36, roofH + 0.08, barZ, 5);
    pushLightBox(lightParts1, 0.56, 0.12, 0.24, 0.36, roofH + 0.08, barZ, 6);
    pushLightBox(lightParts2, dimW * 0.36, 0.14, 0.26, -dimW * 0.2, roofH + 0.1, 0, 5);
    pushLightBox(lightParts2, dimW * 0.36, 0.14, 0.26, dimW * 0.2, roofH + 0.1, 0, 6);
    ud.redGlow.visible = false;
    ud.blueGlow.visible = false;
    bodyRoot.add(ud.redGlow, ud.blueGlow);
  }

  if (kind === 'player') {
    const flames: THREE.Sprite[] = [];
    for (const sx of [-1, 1]) {
      const outer = makeGlowSprite(mats.glowTex, 0xff8a2b, 3.8);
      outer.position.set(sx * dimW * 0.26, Math.max(0.20, rLowY + 0.03), -dimL * 0.56);
      outer.visible = false;
      const core = makeGlowSprite(mats.glowTex, 0x9ef6ff, 2.5);
      core.position.set(sx * dimW * 0.26, Math.max(0.20, rLowY + 0.03), -dimL * 0.54);
      core.visible = false;
      bodyRoot.add(outer, core);
      flames.push(outer, core);
    }
    ud.flames = flames;
  }

  // Per-fictional-model distinct exterior cues
  if (opts?.carId === 'valken-gtr46') {
    for (const sx of [-0.22, 0.22]) {
      pushBox(trimParts0, 0.28, 0.15, 0.08, sx, grilleY + 0.06, dimL * 0.494, DARK_TRIM_HEX);
    }
    pushBox(trimParts0, 0.86, 0.045, 0.5, 0, hoodY + 0.01, dimL * 0.24, DARK_TRIM_HEX);
  } else if (
    opts?.carId === 'ironbound-stallion' ||
    opts?.carId === 'ironbound-brute' ||
    opts?.carId === 'ironbound-gtx'
  ) {
    if (opts?.carId === 'ironbound-gtx') {
      for (const sx of [-0.24, 0.24]) {
        pushBox(trimParts0, 0.3, 0.13, 0.08, sx, grilleY + 0.02, dimL * 0.494, DARK_TRIM_HEX);
        pushBox(trimParts0, 0.22, 0.06, 0.42, sx, hoodY + 0.015, dimL * 0.22, DARK_TRIM_HEX);
      }
    } else {
      pushBox(trimParts0, 0.6, 0.1, 0.62, 0, hoodY + 0.02, dimL * 0.2, DARK_TRIM_HEX);
    }
  } else if (opts?.carId === 'veloce-gt400') {
    pushBox(trimParts0, 0.16, 0.035, dimL * 0.66, -0.18, hoodY + 0.015, dimL * 0.06, STRIPE_HEX);
    pushBox(trimParts0, 0.16, 0.035, dimL * 0.66, 0.18, hoodY + 0.015, dimL * 0.06, STRIPE_HEX);
    pushBox(trimParts0, dimW * 0.52, 0.06, 0.82, 0, roofH - 0.12, -dimL * 0.24, DARK_TRIM_HEX);
  } else if (opts?.carId === 'solstice-elara') {
    for (const sx of [-1, 1]) {
      pushBox(trimParts0, 0.1, 0.24, 0.66, sx * (dimW * 0.475), midBeltY * 0.62, -dimL * 0.08, DARK_TRIM_HEX);
    }
  } else if (
    opts?.carId === 'valken-tt32' ||
    opts?.carId === 'tarmac-is30' ||
    opts?.carId === 'stahlwerk-c50'
  ) {
    pushBox(trimParts0, dimW * 0.52, 0.14, 0.08, 0, grilleY + 0.02, dimL * 0.492, CHROME_HEX);
  } else if (
    opts?.carId === 'valken-v10r' ||
    opts?.carId === 'aegis-tempesta' ||
    opts?.carId === 'solstice-720x' ||
    opts?.carId === 'stahlwerk-gtz'
  ) {
    for (const sx of [-1, 1]) {
      pushBox(trimParts0, 0.08, 0.3, 0.82, sx * (dimW * 0.485), midBeltY * 0.64, -dimL * 0.1, DARK_TRIM_HEX);
    }
  } else if (
    opts?.carId === 'kurogane-kyu4' ||
    opts?.carId === 'tarmac-lance9' ||
    opts?.carId === 'borealis-b4'
  ) {
    pushBox(trimParts0, dimW * 0.54, 0.14, 0.09, 0, grilleY, dimL * 0.494, CHROME_HEX);
  }

  // Spoilers (0: clean deck, 1: ducktail lip, 2: street wing, 3: GT swan-neck)
  if (spoilerStyle === 1) {
    pushBodyBox(dimW * 0.86, 0.11, 0.24, 0, deckY + 0.03, -dimL * 0.45);
  } else if (spoilerStyle === 2) {
    pushBodyBox(dimW * 0.92, 0.065, 0.42, 0, deckY + 0.36, -dimL * 0.44);
    pushBox(trimParts0, 0.08, 0.32, 0.12, -dimW * 0.34, deckY + 0.17, -dimL * 0.44, DARK_TRIM_HEX);
    pushBox(trimParts0, 0.08, 0.32, 0.12, dimW * 0.34, deckY + 0.17, -dimL * 0.44, DARK_TRIM_HEX);
  } else if (spoilerStyle === 3) {
    pushBox(trimParts0, dimW * 1.06, 0.065, 0.5, 0, deckY + 0.52, -dimL * 0.46, DARK_TRIM_HEX);
    pushBox(trimParts0, 0.07, 0.46, 0.15, -dimW * 0.36, deckY + 0.27, -dimL * 0.44, DARK_TRIM_HEX);
    pushBox(trimParts0, 0.07, 0.46, 0.15, dimW * 0.36, deckY + 0.27, -dimL * 0.44, DARK_TRIM_HEX);
    for (const sx of [-1, 1]) {
      pushBodyBox(0.05, 0.2, 0.54, sx * dimW * 0.53, deckY + 0.52, -dimL * 0.46);
    }
  }

  // Finalize merged meshes across LOD0, LOD1, LOD2
  if (bodyTrimParts0.length > 0) {
    const bodyTrimGeo0 = mergeGeometries(bodyTrimParts0, false);
    const bodyTrimMesh0 = new THREE.Mesh(bodyTrimGeo0, bodyMat);
    lod0Body.add(bodyTrimMesh0);
    shadowCasters.push(bodyTrimMesh0);
  }
  if (trimParts0.length > 0) {
    const staticTrimGeo0 = mergeGeometries(trimParts0, true);
    const staticTrimMesh0 = new THREE.Mesh(staticTrimGeo0, getStaticTrimVertexMat());
    lod0Body.add(staticTrimMesh0);
    shadowCasters.push(staticTrimMesh0);
  }
  if (lightParts0.length > 0) {
    const lightsGeo0 = mergeGeometries(lightParts0, false);
    lod0Body.add(new THREE.Mesh(lightsGeo0, lightMat));
  }

  if (lod1StaticParts.length > 0) {
    const lod1StaticGeo = mergeGeometries(lod1StaticParts, true);
    lod1Wheels.add(new THREE.Mesh(lod1StaticGeo, getLod1StaticVertexMat()));
  }
  if (lightParts1.length > 0) {
    const lightsGeo1 = mergeGeometries(lightParts1, false);
    lod1Body.add(new THREE.Mesh(lightsGeo1, lightMat));
  }

  if (lod2ProxyParts.length > 0) {
    const lod2ProxyGeo = mergeGeometries(lod2ProxyParts, true);
    lod2Body.add(new THREE.Mesh(lod2ProxyGeo, getLod2ProxyVertexMat()));
  }
  if (lightParts2.length > 0) {
    const lightsGeo2 = mergeGeometries(lightParts2, false);
    lod2Body.add(new THREE.Mesh(lightsGeo2, lightMat));
  }

  if (kind === 'remote') {
    const marker = makeGlowSprite(mats.glowTex, 0x7fe6ff, 6);
    marker.position.set(0, 4, 0);
    g.add(marker);
  }

  // Measure physical stock bounds (hull + greenhouse + wheels + cargo/roof envelope) against dimension table
  g.updateMatrixWorld(true);
  const measBox = new THREE.Box3();
  measBox.expandByObject(hullMesh0);
  measBox.expandByObject(canopyMesh0);
  measBox.expandByObject(lod0Wheels);
  if (extraEnvelopeMaxY > measBox.max.y) {
    measBox.max.y = extraEnvelopeMaxY;
  }
  const measSize = new THREE.Vector3();
  measBox.getSize(measSize);
  const lenDeltaPct = (Math.abs(measSize.z - dimL) / Math.max(0.1, dimL)) * 100;
  const widDeltaPct = (Math.abs(measSize.x - dimW) / Math.max(0.1, dimW)) * 100;
  const hgtDeltaPct = (Math.abs(measSize.y - dimH) / Math.max(0.1, dimH)) * 100;
  ud.measuredBounds = {
    length: measSize.z,
    width: measSize.x,
    height: measSize.y,
    tableLength: dimL,
    tableWidth: dimW,
    tableHeight: dimH,
    maxDeltaPct: Math.max(lenDeltaPct, widDeltaPct, hgtDeltaPct),
  };

  ud.lodTris = [
    computeObjectTris(lod0Body) + computeObjectTris(lod0Wheels),
    computeObjectTris(lod1Body) + computeObjectTris(lod1Wheels),
    computeObjectTris(lod2Body),
  ];

  // Record exact baseline per-LOD draw calls (with static shadow mesh active on LOD0/LOD1)
  const lod0DrawCalls =
    countVisibleDrawCalls(lod0Body) + countVisibleDrawCalls(lod0Wheels) + 1; // +sh
  const lod1DrawCalls =
    (lod1Body.children.length) + (lod1Wheels.children.length) + 1; // +sh
  const lod2DrawCalls = lod2Body.children.length; // sh hidden on LOD2
  ud.lodDrawCounts = [lod0DrawCalls, lod1DrawCalls, lod2DrawCalls];

  g.userData = ud;
  tagVehicleTree(g);
  scene.add(g);
  return g;
}

export function getEffectiveVehicleCullDist(preset: QualityPreset, fogFar = 0): number {
  const baseCull = TUNING.lodDistances.cull * (preset === 'low' ? 0.82 : 1.0);
  return fogFar > 0 ? Math.min(baseCull, fogFar) : baseCull;
}

export function getLod2SilhouetteTriCount(sil: string): number {
  return getLod2LoftedHull(sil).hullTris + 12;
}

export function updateVehicleLod(
  car: THREE.Group,
  distSq: number,
  preset: QualityPreset,
  isPlayer = false,
  fogFar = 0,
): number {
  const ud = car.userData as CarMeshUserData | undefined;
  if (!ud || !ud.lodTris) return 0;

  if (isPlayer) {
    if (ud.currentLod !== 0) {
      ud.currentLod = 0;
      if (ud.lod0Group) ud.lod0Group.visible = true;
      if (ud.lod1Group) ud.lod1Group.visible = false;
      if (ud.lod2Group) ud.lod2Group.visible = false;
      if (ud.lod0Wheels) ud.lod0Wheels.visible = true;
      if (ud.lod1Wheels) ud.lod1Wheels.visible = false;
      if (ud.contactShadowMesh) ud.contactShadowMesh.visible = true;
    }
    car.visible = true;
    return ud.lodTris[0];
  }

  const mult = preset === 'low' ? 0.72 : preset === 'ultra' ? 1.35 : preset === 'high' ? 1.25 : 1.0;
  const d1 = TUNING.lodDistances.lod1 * mult;
  const d2 = TUNING.lodDistances.lod2 * mult;
  const dc = getEffectiveVehicleCullDist(preset, fogFar);

  if (distSq > dc * dc) {
    car.visible = false;
    ud.currentLod = -1;
    return 0;
  }

  car.visible = true;
  const targetLod: 0 | 1 | 2 = distSq < d1 * d1 ? 0 : distSq < d2 * d2 ? 1 : 2;
  if (ud.currentLod !== targetLod) {
    ud.currentLod = targetLod;
    if (ud.lod0Group) ud.lod0Group.visible = targetLod === 0;
    if (ud.lod1Group) ud.lod1Group.visible = targetLod === 1;
    if (ud.lod2Group) ud.lod2Group.visible = targetLod === 2;
    if (ud.lod0Wheels) ud.lod0Wheels.visible = targetLod === 0;
    if (ud.lod1Wheels) ud.lod1Wheels.visible = targetLod === 1;
    if (ud.contactShadowMesh) ud.contactShadowMesh.visible = targetLod <= 1;
    if (targetLod >= 1) {
      if (ud.headGlows) {
        for (let i = 0; i < ud.headGlows.length; i++) ud.headGlows[i].visible = false;
      }
      if (ud.tailGlows) {
        for (let i = 0; i < ud.tailGlows.length; i++) ud.tailGlows[i].visible = false;
      }
    }
    if (targetLod === 2) {
      if (ud.leftIndGlows) {
        for (let i = 0; i < ud.leftIndGlows.length; i++) ud.leftIndGlows[i].visible = false;
      }
      if (ud.rightIndGlows) {
        for (let i = 0; i < ud.rightIndGlows.length; i++) ud.rightIndGlows[i].visible = false;
      }
    }
  }
  return ud.lodTris[targetLod];
}

export function disposeCarGroup(
  scene: THREE.Scene,
  g: THREE.Group,
  sharedMats: SharedSceneMaterials,
): void {
  scene.remove(g);
  const ud = g.userData as CarMeshUserData | undefined;
  if (ud?.vinylTex) {
    ud.vinylTex.dispose();
    ud.vinylTex = null;
  }
  if (ud?.lightTex) {
    ud.lightTex.dispose();
    ud.lightTex = undefined;
  }
  const hullDamaged = ud?.hullMesh?.userData?.damagedGeo as THREE.BufferGeometry | undefined;
  if (hullDamaged) {
    hullDamaged.dispose();
    if (ud?.hullMesh) ud.hullMesh.userData.damagedGeo = undefined;
  }
  const sharedMatSet = new Set<THREE.Material>([
    sharedMats.contactShadowMat,
    sharedMats.glassMat,
    sharedMats.tireMat,
    sharedMats.stripeMat,
    sharedMats.tailMat,
    sharedMats.headMat,
    sharedMats.darkTrimMat,
    ...(ARCH_LINER_MAT ? [ARCH_LINER_MAT] : []),
    ...(STATIC_TRIM_VERTEX_MAT ? [STATIC_TRIM_VERTEX_MAT] : []),
    ...(WHEEL_VERTEX_MAT ? [WHEEL_VERTEX_MAT] : []),
    ...(LOD1_STATIC_VERTEX_MAT ? [LOD1_STATIC_VERTEX_MAT] : []),
    ...(LOD2_PROXY_VERTEX_MAT ? [LOD2_PROXY_VERTEX_MAT] : []),
    ...BADGE_MAT_CACHE.values(),
  ]);
  g.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && mesh.geometry.userData?.perCarOwned) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of list) {
        if (!sharedMatSet.has(m)) m.dispose();
      }
    }
    const sp = obj as THREE.Sprite;
    if (sp.isSprite && sp.material) {
      sp.material.dispose();
    }
  });
}

export { applyHullDamageDeform };

export function animateCarWheels(
  car: THREE.Group,
  rollDeltaRad: number,
  steerAngle: number,
): void {
  const ud = car.userData as CarMeshUserData | undefined;
  if (!ud) return;
  const lod = ud.currentLod ?? 0;
  if (lod === 0) {
    if (ud.wheels) {
      for (let i = 0; i < ud.wheels.length; i++) {
        ud.wheels[i].rotation.x += rollDeltaRad;
      }
    }
    if (ud.frontKnuckles) {
      for (let i = 0; i < ud.frontKnuckles.length; i++) {
        ud.frontKnuckles[i].rotation.y = steerAngle;
      }
    }
  }
}

export function flashCopLights(car: THREE.Group, time: number, phase: number): void {
  const ud = car.userData as CarMeshUserData;
  if (!ud.redGlow || !ud.blueGlow) return;
  const active = ((time * 8 + phase) | 0) % 2;
  setLightChannelColor(ud, 5, active ? 0xff2a3d : 0x2a0a0e);
  setLightChannelColor(ud, 6, active ? 0x0a1633 : 0x2a6bff);
  const showGlow = (ud.currentLod ?? 0) < 2 && car.visible;
  ud.redGlow.visible = showGlow && !!active;
  ud.blueGlow.visible = showGlow && !active;
}

export function setPatrolLightsOff(car: THREE.Group): void {
  const ud = car.userData as CarMeshUserData;
  if (ud.redGlow) ud.redGlow.visible = false;
  if (ud.blueGlow) ud.blueGlow.visible = false;
  setLightChannelColor(ud, 5, 0x2a0a0e);
  setLightChannelColor(ud, 6, 0x0a1633);
}

export function updateCarLights(
  car: THREE.Group,
  headlights: boolean,
  highBeams: boolean,
  braking: boolean,
  reversing: boolean,
  leftInd: boolean,
  rightInd: boolean,
  hazard: boolean,
  timeSec: number,
  nightFactor: number,
  isGarage = false,
): void {
  const ud = car.userData as CarMeshUserData | undefined;
  if (!ud) return;

  setLightChannelColor(ud, 0, highBeams ? 0xffffff : headlights ? 0xfff2cf : 0x727885);
  if (ud.lightMat instanceof THREE.MeshStandardMaterial) {
    ud.lightMat.emissiveIntensity = isGarage
      ? 1.25
      : highBeams
        ? 1.85
        : headlights || braking
          ? 1.15 + nightFactor * 0.5
          : 0.85 + nightFactor * 0.35;
  }
  const lod = ud.currentLod ?? 0;
  if (ud.headGlows) {
    const showGlow = (headlights || highBeams) && lod === 0;
    const sc = highBeams ? 2.4 : 1.45;
    for (let i = 0; i < ud.headGlows.length; i++) {
      const sp = ud.headGlows[i];
      sp.visible = showGlow;
      if (showGlow) {
        sp.scale.set(sc, sc, 1);
        sp.material.opacity = highBeams ? 0.92 : 0.45 + 0.35 * nightFactor;
      }
    }
  }
  if (ud.headBeamCone) {
    const showCone = (headlights || highBeams) && nightFactor > 0.2 && lod === 0;
    ud.headBeamCone.visible = showCone;
    if (showCone) {
      const m = ud.headBeamCone.material as THREE.MeshBasicMaterial;
      m.opacity = (highBeams ? 0.14 : 0.07) * Math.min(1, nightFactor * 1.25);
      ud.headBeamCone.scale.set(highBeams ? 1.25 : 0.95, 0.32, highBeams ? 1.55 : 1.0);
    }
  }
  setLightChannelColor(ud, 1, braking ? 0xff2838 : headlights ? 0xc41826 : 0x4f0b12);
  if (ud.tailGlows) {
    const showTail = (braking || (headlights && nightFactor > 0.12)) && lod === 0;
    const sc = braking ? 1.15 : headlights ? 0.65 : 0.35;
    for (let i = 0; i < ud.tailGlows.length; i++) {
      const sp = ud.tailGlows[i];
      sp.visible = showTail;
      if (showTail) {
        sp.scale.set(sc, sc, 1);
        sp.material.opacity = braking ? 0.9 : 0.48;
      }
    }
  }
  setLightChannelColor(ud, 2, reversing ? 0xf6f8ff : 0x262930);

  const blinkOn = Math.floor(timeSec * TUNING.signalHz * 2) % 2 === 0;
  const leftActive = (leftInd || hazard) && blinkOn;
  const rightActive = (rightInd || hazard) && blinkOn;
  setLightChannelColor(ud, 3, leftActive ? 0xffb01c : 0x3a2408);
  setLightChannelColor(ud, 4, rightActive ? 0xffb01c : 0x3a2408);

  const allowIndGlow = lod === 1 || (lod === 0 && nightFactor > 0.12);
  const indScale = lod >= 1 ? 1.15 : 0.78;
  const indOpacity = lod >= 1 ? 0.88 : 0.55 + 0.35 * nightFactor;
  if (ud.leftIndGlows) {
    const showLeft = leftActive && allowIndGlow && lod >= 0 && lod < 2;
    for (let i = 0; i < ud.leftIndGlows.length; i++) {
      const sp = ud.leftIndGlows[i];
      sp.visible = showLeft;
      if (showLeft) {
        sp.scale.set(indScale, indScale, 1);
        sp.material.opacity = indOpacity;
      }
    }
  }
  if (ud.rightIndGlows) {
    const showRight = rightActive && allowIndGlow && lod >= 0 && lod < 2;
    for (let i = 0; i < ud.rightIndGlows.length; i++) {
      const sp = ud.rightIndGlows[i];
      sp.visible = showRight;
      if (showRight) {
        sp.scale.set(indScale, indScale, 1);
        sp.material.opacity = indOpacity;
      }
    }
  }
  if (ud.underglowMesh) {
    const hasUg = (ud.underglowHex ?? 0) > 0 && lod === 0;
    ud.underglowMesh.visible = hasUg;
    if (hasUg) {
      const mat = ud.underglowMesh.material as THREE.MeshBasicMaterial;
      mat.opacity = isGarage ? 0.88 : Math.min(0.92, 0.08 + nightFactor * 0.84);
    }
  }
}

export interface DistantLod2CarEntry {
  x: number;
  y: number;
  z: number;
  heading: number;
  silhouette: AnyVehicleSilhouette;
  bw: number;
  bh: number;
  bl: number;
  colorHex: number;
  hasCargoBox?: boolean;
  headlights?: boolean;
  highBeams?: boolean;
  braking?: boolean;
  leftInd?: boolean;
  rightInd?: boolean;
  copFlashing?: boolean;
  copPhase?: number;
}

const MAX_DISTANT_PER_SILHOUETTE = 64;
const MAX_DISTANT_CABINS = 128;
const MAX_DISTANT_LIGHTS = 384;

export class DistantVehicleInstancer {
  private readonly group = new THREE.Group();
  private readonly bodyMeshes = new Map<AnyVehicleSilhouette, THREE.InstancedMesh>();
  private readonly bodyCounts = new Map<AnyVehicleSilhouette, number>();
  private readonly bodyMat: THREE.MeshPhysicalMaterial;
  private readonly cabinMat: THREE.MeshPhysicalMaterial;
  private readonly cabinMesh: THREE.InstancedMesh;
  private readonly shadowMesh: THREE.InstancedMesh | null;
  private readonly lightMat: THREE.MeshBasicMaterial;
  private readonly lightMesh: THREE.InstancedMesh;
  private cabinCount = 0;
  private shadowCount = 0;
  private lightCount = 0;
  private carCount = 0;

  private readonly tmpMat = new THREE.Matrix4();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpColor = new THREE.Color();

  constructor(
    scene: THREE.Scene,
    glowTex: THREE.Texture,
    contactShadowMat?: THREE.MeshBasicMaterial,
  ) {
    this.bodyMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.52,
      roughness: 0.28,
      clearcoat: 0.82,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.15,
    });
    this.cabinMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.86,
      roughness: 0.10,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.35,
    });
    this.cabinMesh = new THREE.InstancedMesh(SHARED_BOX_GEO, this.cabinMat, MAX_DISTANT_CABINS);
    this.cabinMesh.count = 0;
    this.cabinMesh.visible = false;
    this.cabinMesh.frustumCulled = false;
    attachVehicleDrawHook(this.cabinMesh, null, () => 2);

    this.shadowMesh = contactShadowMat
      ? new THREE.InstancedMesh(SHARED_SHADOW_GEO, contactShadowMat, MAX_DISTANT_CABINS)
      : null;
    if (this.shadowMesh) {
      this.shadowMesh.count = 0;
      this.shadowMesh.visible = false;
      this.shadowMesh.frustumCulled = false;
      this.group.add(this.shadowMesh);
    }

    this.lightMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xffffff,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      fog: false,
    });
    const quadGeo = new THREE.PlaneGeometry(1, 1);
    quadGeo.userData.perCarOwned = true;
    this.lightMesh = new THREE.InstancedMesh(quadGeo, this.lightMat, MAX_DISTANT_LIGHTS);
    this.lightMesh.count = 0;
    this.lightMesh.visible = false;
    this.lightMesh.frustumCulled = false;
    attachVehicleDrawHook(this.lightMesh, null, () => 2);

    this.group.add(this.cabinMesh, this.lightMesh);
    scene.add(this.group);
  }

  private getOrCreateBodyMesh(sil: AnyVehicleSilhouette): THREE.InstancedMesh {
    const existing = this.bodyMeshes.get(sil);
    if (existing) return existing;
    const pack = getLod2LoftedHull(sil);
    const im = new THREE.InstancedMesh(pack.hullGeo, this.bodyMat, MAX_DISTANT_PER_SILHOUETTE);
    im.count = 0;
    im.visible = false;
    im.frustumCulled = false;
    attachVehicleDrawHook(im, null, () => 2);
    this.bodyMeshes.set(sil, im);
    this.group.add(im);
    return im;
  }

  public beginFrame(): void {
    for (const [sil, im] of this.bodyMeshes) {
      im.count = 0;
      im.visible = false;
      this.bodyCounts.set(sil, 0);
    }
    this.cabinCount = 0;
    this.cabinMesh.count = 0;
    this.cabinMesh.visible = false;
    this.shadowCount = 0;
    if (this.shadowMesh) {
      this.shadowMesh.count = 0;
      this.shadowMesh.visible = false;
    }
    this.lightCount = 0;
    this.lightMesh.count = 0;
    this.lightMesh.visible = false;
    this.carCount = 0;
  }

  private pushLightSprite(
    wx: number,
    wy: number,
    wz: number,
    size: number,
    colorHex: number,
    camQuat: THREE.Quaternion,
  ): void {
    if (this.lightCount >= MAX_DISTANT_LIGHTS) return;
    this.tmpPos.set(wx, wy, wz);
    this.tmpScale.set(size, size, 1);
    this.tmpMat.compose(this.tmpPos, camQuat, this.tmpScale);
    this.lightMesh.setMatrixAt(this.lightCount, this.tmpMat);
    this.tmpColor.setHex(colorHex);
    this.lightMesh.setColorAt(this.lightCount, this.tmpColor);
    this.lightCount++;
  }

  public addCar(
    entry: DistantLod2CarEntry,
    camQuat: THREE.Quaternion,
    timeSec: number,
    nightFactor: number,
  ): void {
    const im = this.getOrCreateBodyMesh(entry.silhouette);
    const idx = this.bodyCounts.get(entry.silhouette) ?? 0;
    if (idx >= MAX_DISTANT_PER_SILHOUETTE) return;

    const pack = getLod2LoftedHull(entry.silhouette);
    const scaleY = Math.max(0.88, Math.min(1.14, entry.bh / pack.spec.naturalBh));

    this.tmpEuler.set(0, entry.heading, 0);
    this.tmpQuat.setFromEuler(this.tmpEuler);
    this.tmpPos.set(entry.x, entry.y, entry.z);
    this.tmpScale.set(entry.bw, scaleY, entry.bl);
    this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
    im.setMatrixAt(idx, this.tmpMat);
    this.tmpColor.setHex(entry.colorHex);
    im.setColorAt(idx, this.tmpColor);
    this.bodyCounts.set(entry.silhouette, idx + 1);
    this.carCount++;

    if (this.cabinCount < MAX_DISTANT_CABINS) {
      const sinH = Math.sin(entry.heading);
      const cosH = Math.cos(entry.heading);
      const cb = pack.canopyBounds;
      const localZ = entry.hasCargoBox ? -entry.bl * 0.17 : ((cb.minZ + cb.maxZ) * 0.5) * entry.bl;
      const boxH = entry.bh * 0.98;
      const localY = entry.hasCargoBox
        ? 0.89 * scaleY + boxH * 0.5
        : ((cb.baseY + cb.roofY) * 0.5) * scaleY;
      this.tmpPos.set(entry.x + sinH * localZ, entry.y + localY, entry.z + cosH * localZ);
      this.tmpScale.set(
        entry.hasCargoBox ? entry.bw * 0.92 : entry.bw * cb.halfWidth * 1.85,
        entry.hasCargoBox ? boxH : Math.max(0.24, (cb.roofY - cb.baseY) * scaleY * 0.96),
        entry.hasCargoBox ? entry.bl * 0.64 : Math.max(0.8, (cb.maxZ - cb.minZ) * entry.bl * 0.92),
      );
      this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.cabinMesh.setMatrixAt(this.cabinCount, this.tmpMat);
      this.tmpColor.setHex(entry.hasCargoBox ? 0xe6eaf0 : 0x101828);
      this.cabinMesh.setColorAt(this.cabinCount, this.tmpColor);
      this.cabinCount++;
    }
    if (this.shadowMesh && this.shadowCount < MAX_DISTANT_CABINS) {
      this.tmpPos.set(entry.x, entry.y + 0.03, entry.z);
      this.tmpScale.set(entry.bw / 2.0, 1, entry.bl / 4.4);
      this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.shadowMesh.setMatrixAt(this.shadowCount, this.tmpMat);
      this.shadowCount++;
    }

    // Night/braking/indicator/strobe light sprites for distant LOD2 cars
    const showHead = (entry.headlights || entry.highBeams) && nightFactor > 0.15;
    const showTail = entry.braking || (entry.headlights && nightFactor > 0.15);
    const blinkOn = Math.floor(timeSec * TUNING.signalHz * 2) % 2 === 0;
    const showLeft = Boolean(entry.leftInd && blinkOn && nightFactor > 0.12);
    const showRight = Boolean(entry.rightInd && blinkOn && nightFactor > 0.12);
    if (showHead || showTail || showLeft || showRight || entry.copFlashing) {
      const sinH = Math.sin(entry.heading);
      const cosH = Math.cos(entry.heading);
      const rx = cosH;
      const rz = -sinH;
      const fx = sinH;
      const fz = cosH;
      const hx = entry.bw * 0.3;
      const hy = entry.y + 0.65;
      const fzOff = entry.bl * 0.51;
      const rzOff = -entry.bl * 0.51;

      if (showHead) {
        const sc = entry.highBeams ? 2.1 : 1.35;
        for (const sx of [-1, 1]) {
          this.pushLightSprite(
            entry.x + rx * sx * hx + fx * fzOff,
            hy,
            entry.z + rz * sx * hx + fz * fzOff,
            sc,
            0xfff3d4,
            camQuat,
          );
        }
      }
      if (showTail) {
        const sc = entry.braking ? 1.3 : 0.85;
        for (const sx of [-1, 1]) {
          this.pushLightSprite(
            entry.x + rx * sx * hx + fx * rzOff,
            hy + 0.05,
            entry.z + rz * sx * hx + fz * rzOff,
            sc,
            entry.braking ? 0xff2838 : 0xd91818,
            camQuat,
          );
        }
      }
      if (showLeft || showRight) {
        const sx = showLeft ? 1 : -1;
        this.pushLightSprite(
          entry.x + rx * sx * entry.bw * 0.42 + fx * rzOff,
          hy + 0.05,
          entry.z + rz * sx * entry.bw * 0.42 + fz * rzOff,
          1.15,
          0xffa818,
          camQuat,
        );
      }
      if (entry.copFlashing) {
        const active = ((timeSec * 8 + (entry.copPhase ?? 0)) | 0) % 2;
        const sx = active ? -0.38 : 0.38;
        this.pushLightSprite(
          entry.x + rx * sx,
          entry.y + pack.roofY * scaleY + 0.18,
          entry.z + rz * sx,
          4.2,
          active ? 0xff2a3d : 0x2a6bff,
          camQuat,
        );
      }
    }
  }

  public commit(): number {
    for (const [sil, im] of this.bodyMeshes) {
      const cnt = this.bodyCounts.get(sil) ?? 0;
      im.count = cnt;
      im.visible = cnt > 0;
      if (cnt > 0) {
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
      }
    }
    this.cabinMesh.count = this.cabinCount;
    this.cabinMesh.visible = this.cabinCount > 0;
    if (this.cabinCount > 0) {
      this.cabinMesh.instanceMatrix.needsUpdate = true;
      if (this.cabinMesh.instanceColor) this.cabinMesh.instanceColor.needsUpdate = true;
    }
    if (this.shadowMesh) {
      this.shadowMesh.count = this.shadowCount;
      this.shadowMesh.visible = this.shadowCount > 0;
      if (this.shadowCount > 0) {
        this.shadowMesh.instanceMatrix.needsUpdate = true;
      }
    }
    this.lightMesh.count = this.lightCount;
    this.lightMesh.visible = this.lightCount > 0;
    if (this.lightCount > 0) {
      this.lightMesh.instanceMatrix.needsUpdate = true;
      if (this.lightMesh.instanceColor) this.lightMesh.instanceColor.needsUpdate = true;
    }
    setInstancedLod2RenderedCount(this.carCount);
    return this.carCount;
  }

  public setVisible(vis: boolean): void {
    this.group.visible = vis;
  }

  public getActiveStats(): { cars: number; drawCalls: number } {
    if (!this.group.visible) return { cars: 0, drawCalls: 0 };
    let drawCalls = 0;
    for (const im of this.bodyMeshes.values()) {
      if (im.visible && im.count > 0) drawCalls++;
    }
    if (this.cabinMesh.visible && this.cabinMesh.count > 0) drawCalls++;
    if (this.shadowMesh && this.shadowMesh.visible && this.shadowMesh.count > 0) drawCalls++;
    if (this.lightMesh.visible && this.lightMesh.count > 0) drawCalls++;
    return { cars: this.carCount, drawCalls };
  }

  public dispose(): void {
    this.group.parent?.remove(this.group);
    this.bodyMat.dispose();
    this.cabinMat.dispose();
    this.lightMat.dispose();
    this.lightMesh.geometry.dispose();
    for (const im of this.bodyMeshes.values()) im.dispose();
    this.cabinMesh.dispose();
    this.shadowMesh?.dispose();
    this.lightMesh.dispose();
    this.bodyMeshes.clear();
  }
}

export function createBridgesAndWater(
  scene: THREE.Scene,
  glowTex: THREE.Texture,
): { water: THREE.Mesh; bridges: THREE.Group[]; seaMeshes: THREE.Mesh[] } {
  const seaMat = new THREE.MeshBasicMaterial({ color: 0x1b3a5a });
  const seaMeshes: THREE.Mesh[] = [];
  for (const [a, b] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(a ? 8000 : 2 * HALF_WORLD + 28, a ? 16000 : 8000).rotateX(-Math.PI / 2),
      seaMat,
    );
    m.position.set(a * (HALF_WORLD + 4014), 0.06, b * (HALF_WORLD + 4014));
    scene.add(m);
    seaMeshes.push(m);
  }

  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(2 * HALF_WORLD + 160, 112).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x1f4a6e }),
  );
  water.position.set(0, -3, RIVER_Z);
  scene.add(water);

  const deckMat = new THREE.MeshBasicMaterial({ color: 0x25272f });
  const railMat = new THREE.MeshBasicMaterial({ color: 0x8a8f9c });
  const bridges: THREE.Group[] = [];

  for (const bx of BRIDGES) {
    const g = new THREE.Group();
    const deck = new THREE.Mesh(SHARED_BOX_GEO, deckMat);
    deck.scale.set(26, 0.5, 114);
    deck.position.y = -0.2;
    g.add(deck);
    for (const s of [-12.7, 12.7]) {
      const rail = new THREE.Mesh(SHARED_BOX_GEO, railMat);
      rail.scale.set(0.6, 1.3, 114);
      rail.position.set(s, 0.9, 0);
      g.add(rail);
      for (const lz of [-45, 0, 45]) {
        const gl = makeGlowSprite(glowTex, 0xffd08a, 8);
        gl.position.set(s, 5, lz);
        g.add(gl);
      }
      for (const pz of [-35, 0, 35]) {
        const pillar = new THREE.Mesh(SHARED_BOX_GEO, railMat);
        pillar.scale.set(3, 7.7, 3);
        pillar.position.set(s * 0.6, -4.35, pz);
        g.add(pillar);

        const col = new THREE.Mesh(SHARED_BOX_GEO, railMat);
        col.scale.set(0.9, 9.2, 1.2);
        col.position.set(s, 4.6, pz);
        g.add(col);
      }
    }
    for (const pz of [-35, 0, 35]) {
      const span = new THREE.Mesh(SHARED_BOX_GEO, railMat);
      span.scale.set(26.5, 1.1, 1.6);
      span.position.set(0, 9.1, pz);
      g.add(span);
    }
    // Rockport steel truss arch ribs spanning the river crossing
    for (const s of [-12.5, 12.5]) {
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(46, 0.95, 6, 16, Math.PI),
        new THREE.MeshStandardMaterial({ color: 0x5d6473, metalness: 0.65, roughness: 0.35 }),
      );
      arch.rotation.y = Math.PI / 2;
      arch.position.set(s, 0.2, 0);
      g.add(arch);
    }
    g.position.set(bx, 0, RIVER_Z);
    scene.add(g);
    bridges.push(g);
  }

  return { water, bridges, seaMeshes };
}

export function createRepairStationMesh(scene: THREE.Scene, glowTex: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const roofMat = new THREE.MeshBasicMaterial({ color: 0x2a2d3c });
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xcfe6ff });
  const poleGeo = new THREE.BoxGeometry(0.35, 9, 0.35);
  const poleMat = new THREE.MeshBasicMaterial({ color: 0x0a0a10 });

  const rf = new THREE.Mesh(SHARED_BOX_GEO, roofMat);
  rf.scale.set(22, 0.7, 13);
  rf.position.set(0, 5.6, -1.5);
  const ls = new THREE.Mesh(SHARED_BOX_GEO, lightMat);
  ls.scale.set(20, 0.15, 11);
  ls.position.set(0, 5.2, -1.5);
  g.add(rf, ls);

  for (const sx of [-9, 9]) {
    const p = new THREE.Mesh(poleGeo, poleMat);
    p.position.set(sx, 4.5, 5);
    g.add(p);
  }
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(3.2, 4, 28).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0x7fe6ff,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
    }),
  );
  ring.position.y = 0.06;
  const gl = makeGlowSprite(glowTex, 0x7fe6ff, 14);
  gl.position.set(0, 7.5, -1.5);
  g.add(ring, gl);
  g.visible = false;
  scene.add(g);
  return g;
}

export function createWorldPlaceMesh(
  scene: THREE.Scene,
  place: WorldPlace,
  glowTex: THREE.Texture,
): THREE.Group {
  const g = new THREE.Group();
  const accentHex =
    place.kind === 'safehouse' ? 0x7fe6ff : place.kind === 'dealership' ? 0xffd08a : 0xff7a1a;
  const accentCss =
    place.kind === 'safehouse' ? '#7fe6ff' : place.kind === 'dealership' ? '#ffd08a' : '#ff7a1a';
  const signTitle =
    place.kind === 'safehouse' ? 'SAFEHOUSE' : place.kind === 'dealership' ? 'CAR LOT' : 'ONE-STOP SHOP';

  // Paved drive-in apron & glowing floor chevron guide right at the entrance zone (0,0)
  const padMat = new THREE.MeshStandardMaterial({ color: 0x262932, roughness: 0.85 });
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), padMat);
  apron.position.set(0, 0.04, 0);
  g.add(apron);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(4.4, 5.2, 28).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    }),
  );
  ring.position.y = 0.08;
  g.add(ring);

  // Illuminated floor chevrons pointing toward the corner garage building
  const chevMat = new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.8 });
  for (const offset of [0, 3.2]) {
    const c1 = new THREE.Mesh(SHARED_BOX_GEO, chevMat);
    c1.scale.set(2.2, 0.04, 0.45);
    c1.position.set(offset, 0.09, -offset);
    c1.rotation.y = Math.PI * 0.25;
    g.add(c1);
  }

  // Physical 3D building anchored on the NE corner block pad (+25, 0, -25), facing SW toward road intersection
  const bldg = new THREE.Group();
  bldg.position.set(25, 0, -25);
  bldg.rotation.y = -Math.PI * 0.75;

  const signTex = makeCanvasTexture(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#0d1018';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = accentCss;
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = accentCss;
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(signTitle, w / 2, h / 2 + 1);
  });

  const signMat = new THREE.MeshBasicMaterial({ map: signTex });
  const concMat = new THREE.MeshStandardMaterial({ color: 0x383c47, roughness: 0.8 });
  const brickMat = new THREE.MeshStandardMaterial({ color: 0x5c4238, roughness: 0.88 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x222630, metalness: 0.6, roughness: 0.42 });
  const trimMat = new THREE.MeshBasicMaterial({ color: accentHex });
  const bayDarkMat = new THREE.MeshBasicMaterial({ color: 0x0b0d14 });
  const warmLampMat = new THREE.MeshBasicMaterial({ color: 0xffe4b5 });

  // Ground concrete slab under building
  addPart(bldg, 18, 0.25, 16, 0, 0.12, 0, concMat);

  if (place.kind === 'safehouse') {
    // Brick & steel residential hideout garage with open roll-up shutter bay + canopy
    addPart(bldg, 15, 6.2, 11, 0, 3.1, -1.5, brickMat);
    addPart(bldg, 15.8, 0.7, 12.2, 0, 6.45, -1.2, steelMat);
    addPart(bldg, 12, 0.45, 3.8, 0, 4.9, 5.2, steelMat);
    // Open garage bay interior recess & ribbed shutter header
    addPart(bldg, 7.6, 4.0, 0.4, 0, 2.0, 3.9, bayDarkMat);
    addPart(bldg, 7.6, 0.75, 0.5, 0, 3.8, 4.0, steelMat);
    addPart(bldg, 5.2, 0.22, 0.25, 0, 4.5, 5.6, warmLampMat);
  } else if (place.kind === 'parts') {
    // Double-bay One-Stop Shop with yellow/orange lift pillars & tool canopy
    addPart(bldg, 17, 6.8, 11.5, 0, 3.4, -1.5, steelMat);
    addPart(bldg, 17.6, 0.65, 12.4, 0, 7.0, -1.2, concMat);
    addPart(bldg, 17.2, 0.35, 0.35, 0, 6.65, 4.9, trimMat);
    for (const bx of [-4.2, 4.2]) {
      addPart(bldg, 5.6, 4.2, 0.4, bx, 2.1, 4.15, bayDarkMat);
      addPart(bldg, 0.35, 3.8, 0.35, bx - 2.3, 1.9, 5.1, trimMat);
      addPart(bldg, 0.35, 3.8, 0.35, bx + 2.3, 1.9, 5.1, trimMat);
    }
    addPart(bldg, 13, 0.2, 0.2, 0, 4.6, 5.2, warmLampMat);
  } else {
    // Modern Glass Car Lot Showroom Pavilion + raised display plinth
    const glassWallMat = new THREE.MeshStandardMaterial({
      color: 0x3b6078,
      metalness: 0.45,
      roughness: 0.15,
      transparent: true,
      opacity: 0.52,
    });
    addPart(bldg, 16.5, 0.6, 12, 0, 6.6, -1, steelMat);
    addPart(bldg, 16.2, 6.0, 10.6, 0, 3.0, -1.2, glassWallMat);
    for (const sx of [-7.8, 0, 7.8]) {
      addPart(bldg, 0.45, 6.4, 0.45, sx, 3.2, 4.1, steelMat);
    }
    addPart(bldg, 5.8, 0.45, 3.4, 0, 0.45, -1.2, concMat);
    addPart(bldg, 4.0, 0.9, 1.9, 0, 1.1, -1.2, trimMat);
    addPart(bldg, 15.6, 0.3, 0.35, 0, 6.2, 4.25, trimMat);
  }

  // Crisp illuminated fascia sign board above the bays
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(10.5, 2.0, 0.35), signMat);
  fascia.position.set(0, 7.75, 4.4);
  bldg.add(fascia);

  const glow = makeGlowSprite(glowTex, accentHex, 14);
  glow.position.set(0, 6.2, 4.8);
  bldg.add(glow);

  g.add(bldg);
  g.position.set(place.x, 0, place.z);
  scene.add(g);
  return g;
}

export function createBroadcastTowerMesh(
  scene: THREE.Scene,
  glowTex: THREE.Texture,
): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x262936, metalness: 0.6, roughness: 0.4 });
  const base = addPart(g, 18, 12, 18, 0, 6, 0, steelMat);
  base.castShadow = false;
  addPart(g, 8, 56, 8, 0, 40, 0, steelMat);
  addPart(g, 3, 42, 3, 0, 88, 0, steelMat);

  const beacon = makeGlowSprite(glowTex, 0xff2a3d, 26);
  beacon.position.set(0, 110, 0);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(11, 13, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0xd4af37,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    }),
  );
  ring.position.y = 0.2;
  g.add(beacon, ring);
  g.position.set(FINAL_TOWER_POS.x, 0, FINAL_TOWER_POS.z);
  scene.add(g);
  return g;
}

export function createGateMesh(
  scene: THREE.Scene,
  x: number,
  y: number,
  z: number,
  alongX: boolean,
  colorHex: number,
): THREE.Group {
  const g = new THREE.Group();
  const postMat = new THREE.MeshBasicMaterial({ color: 0x1a1c28 });
  const mat = new THREE.MeshBasicMaterial({ color: colorHex });
  for (const s of [-11, 11]) {
    const post = new THREE.Mesh(SHARED_BOX_GEO, postMat);
    post.scale.set(0.65, 10, 0.65);
    post.position.set(0, 5, s);
    g.add(post);
  }
  const bar = new THREE.Mesh(SHARED_BOX_GEO, mat);
  bar.scale.set(0.7, 0.9, 23);
  bar.position.y = 10;
  g.add(bar);
  g.position.set(x, y, z);
  g.rotation.y = alongX ? 0 : Math.PI / 2;
  scene.add(g);
  return g;
}

export function createHelicopterMesh(scene: THREE.Scene): {
  group: THREE.Group;
  rotor: THREE.Mesh;
} {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x1a1c26, metalness: 0.5, roughness: 0.4 });
  const body = new THREE.Mesh(SHARED_BOX_GEO, mat);
  body.scale.set(2.4, 1.8, 5.2);
  const tail = new THREE.Mesh(SHARED_BOX_GEO, mat);
  tail.scale.set(0.5, 0.5, 5);
  tail.position.set(0, 0.3, -4.5);
  const rotor = new THREE.Mesh(SHARED_BOX_GEO, mat);
  rotor.scale.set(15, 0.12, 0.6);
  rotor.position.y = 1.2;
  const cone = new THREE.Mesh(
    new THREE.CylinderGeometry(0.6, 9, 28, 20, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xfff2c0,
      transparent: true,
      opacity: 0.13,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  cone.position.y = -14;
  g.add(body, tail, rotor, cone);
  tagVehicleTree(g);
  scene.add(g);
  return { group: g, rotor };
}

export function createGarageShowroom(scene: THREE.Scene, glowTex: THREE.Texture): THREE.Group {
  const gR = new THREE.Group();
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(40, 40).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x0b0a16, roughness: 0.5, metalness: 0.15 }),
  );
  floor.position.y = -0.10;

  const tt = new THREE.Mesh(
    new THREE.CylinderGeometry(4.6, 4.8, 0.2, 40),
    new THREE.MeshStandardMaterial({ color: 0x1d1b2e, metalness: 0.45, roughness: 0.45 }),
  );
  tt.position.y = -0.095;

  const tr = new THREE.Mesh(
    new THREE.RingGeometry(4.85, 5.25, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xff7a1a }),
  );
  tr.position.y = 0.012;

  const wallTex = makeCanvasTexture(512, 64, (x, w, h) => {
    x.fillStyle = '#0c0a18';
    x.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 64) {
      x.fillStyle = i % 128 ? '#ff7a1a' : '#7fb4ff';
      x.fillRect(i + 26, 6, 12, 52);
    }
  });
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(32, 32, 16, 32, 1, true),
    new THREE.MeshBasicMaterial({ map: wallTex, side: THREE.BackSide }),
  );
  wall.position.y = 8;

  const cone = new THREE.Mesh(
    new THREE.CylinderGeometry(1.5, 5, 14, 24, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffd08a,
      transparent: true,
      opacity: 0.12,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  cone.position.y = 7;

  const spot = makeGlowSprite(glowTex, 0xffd08a, 26);
  spot.position.set(0, 12, 0);

  gR.add(floor, tt, tr, wall, cone, spot);
  gR.visible = false;
  scene.add(gR);
  return gR;
}

export function createGroundTexture(maxAniso: number): THREE.CanvasTexture {
  const tex = makeCanvasTexture(
    512,
    512,
    (x, w, h) => {
      // Weathered charcoal tarmac road surface (calibrated for lit MeshStandardMaterial)
      x.fillStyle = '#3b3e48';
      x.fillRect(0, 0, w, h);

      // Subtle mineral aggregate & tone variation
      for (let i = 0; i < 3600; i++) {
        const px = hash2d(i * 1.13 + 0.3) * w;
        const py = hash2d(i * 2.71 + 0.9) * h;
        const sz = i % 5 === 0 ? 3 : 2;
        x.fillStyle =
          i % 3 === 0
            ? 'rgba(255,252,244,0.05)'
            : i % 2 === 0
              ? 'rgba(18,20,24,0.09)'
              : 'rgba(105,102,94,0.05)';
        x.fillRect(px, py, sz, sz);
      }

      // Dark repaired asphalt patches along roads
      const patches: Array<[number, number, number, number, string]> = [
        [72, 6, 38, 16, 'rgba(30,32,38,0.62)'],
        [218, 22, 46, 13, 'rgba(34,36,42,0.52)'],
        [362, 480, 52, 22, 'rgba(28,30,36,0.58)'],
        [140, 486, 40, 14, 'rgba(33,35,41,0.54)'],
        [8, 152, 18, 48, 'rgba(30,32,38,0.56)'],
        [482, 268, 20, 44, 'rgba(29,31,37,0.58)'],
        [18, 336, 14, 34, 'rgba(36,38,44,0.48)'],
        [488, 102, 16, 38, 'rgba(31,33,39,0.52)'],
      ];
      for (const [px, py, pw, ph, col] of patches) {
        x.fillStyle = col;
        x.fillRect(px, py, pw, ph);
        x.strokeStyle = 'rgba(16,17,21,0.72)';
        x.lineWidth = 1.4;
        x.strokeRect(px + 0.5, py + 0.5, pw - 1, ph - 1);
      }

      // Tire wear ruts & subtle oil drip stains down the lane centers
      x.fillStyle = 'rgba(18,20,26,0.24)';
      x.fillRect(0, 13, w, 9);
      x.fillRect(0, h - 22, w, 9);
      x.fillRect(13, 0, 9, h);
      x.fillRect(w - 22, 0, 9, h);

      for (const [ox, oy, rx, ry] of [
        [118, 17, 16, 4],
        [312, 495, 22, 5],
        [17, 226, 4, 18],
        [494, 388, 5, 20],
        [268, 15, 11, 3],
      ] as const) {
        x.fillStyle = 'rgba(14,15,18,0.34)';
        x.beginPath();
        x.ellipse(ox, oy, rx, ry, 0, 0, Math.PI * 2);
        x.fill();
      }

      // Tar-sealed hairline cracks across road edges
      x.strokeStyle = 'rgba(14,15,19,0.76)';
      x.lineWidth = 1.25;
      const crackPaths: ReadonlyArray<ReadonlyArray<[number, number]>> = [
        [[86, 3], [98, 14], [112, 18], [126, 31]],
        [[296, 476], [308, 488], [302, 502], [318, 510]],
        [[4, 194], [18, 202], [24, 218]],
        [[478, 146], [492, 158], [486, 174], [504, 182]],
        [[184, 28], [198, 20], [216, 22]],
        [[418, 484], [430, 496], [448, 492]],
      ];
      for (const path of crackPaths) {
        x.beginPath();
        x.moveTo(path[0][0], path[0][1]);
        for (let k = 1; k < path.length; k++) {
          x.lineTo(path[k][0], path[k][1]);
        }
        x.stroke();
      }

      // Concrete curbs & textured stone sidewalks surrounding the city block
      x.fillStyle = '#87837a';
      x.fillRect(36, 36, 440, 440);
      x.fillStyle = '#706c64';
      x.fillRect(42, 42, 428, 428);
      x.strokeStyle = 'rgba(32,34,38,0.28)';
      x.lineWidth = 1;
      for (let g = 42; g <= 470; g += 24) {
        x.beginPath();
        x.moveTo(g, 36);
        x.lineTo(g, 56);
        x.moveTo(g, 456);
        x.lineTo(g, 476);
        x.moveTo(36, g);
        x.lineTo(56, g);
        x.moveTo(456, g);
        x.lineTo(476, g);
        x.stroke();
      }

      // Textured autumn grass & dirt inner lot ground
      x.fillStyle = '#475637';
      x.fillRect(54, 54, 404, 404);
      for (let i = 0; i < 1200; i++) {
        const gx = 56 + hash2d(i * 3.1 + 11) * 400;
        const gy = 56 + hash2d(i * 5.3 + 29) * 400;
        x.fillStyle =
          i % 4 === 0
            ? 'rgba(116,128,62,0.26)'
            : i % 3 === 0
              ? 'rgba(84,72,50,0.22)'
              : 'rgba(42,56,30,0.28)';
        x.fillRect(gx, gy, 5, 5);
      }

      // Crisp double amber centerlines stopping cleanly before intersections, with subtle chip wear
      x.fillStyle = '#d49a3a';
      x.fillRect(48, 0, w - 96, 1.5);
      x.fillRect(48, 510.5, w - 96, 1.5);
      x.fillRect(0, 48, 1.5, h - 96);
      x.fillRect(510.5, 48, 1.5, h - 96);
      // Wear scuffs breaking up fresh-paint flatness
      x.fillStyle = 'rgba(59,62,72,0.42)';
      for (let i = 60; i < w - 60; i += 29) {
        if (hash2d(i * 0.77) > 0.55) {
          x.fillRect(i, 0, 5, 2);
          x.fillRect(i + 8, 510, 4, 2);
          x.fillRect(0, i, 2, 5);
          x.fillRect(510, i + 6, 2, 4);
        }
      }

      // Slightly worn dashed white lane paint
      x.fillStyle = 'rgba(228,225,215,0.84)';
      for (let i = 48; i < w - 48; i += 44) {
        x.fillRect(i, 19, 20, 2);
        x.fillRect(i, 491, 20, 2);
        x.fillRect(19, i, 2, 20);
        x.fillRect(491, i, 2, 20);
        x.fillStyle = 'rgba(59,62,72,0.32)';
        x.fillRect(i + 6, 19, 3, 2);
        x.fillRect(i + 12, 491, 3, 2);
        x.fillRect(19, i + 8, 2, 3);
        x.fillRect(491, i + 4, 2, 3);
        x.fillStyle = 'rgba(228,225,215,0.84)';
      }

      // Painted crosswalk stripes near intersections with tire scuff wear
      x.fillStyle = 'rgba(224,220,210,0.52)';
      for (let c = 6; c < 34; c += 7) {
        x.fillRect(40, c, 7, 3);
        x.fillRect(465, c, 7, 3);
        x.fillRect(c, 40, 3, 7);
        x.fillRect(c, 465, 3, 7);
      }
      x.fillStyle = 'rgba(30,32,38,0.24)';
      x.fillRect(42, 12, 3, 18);
      x.fillRect(467, 12, 3, 18);
      x.fillRect(12, 42, 18, 3);
      x.fillRect(12, 467, 18, 3);
    },
    maxAniso,
  );
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(24, 24);
  return tex;
}

export interface AsphaltDetailTextures {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export function createAsphaltDetailTextures(maxAniso: number): AsphaltDetailTextures {
  const size = 512; // <= 1024px cap; tiles every ~7.78m (18x per 140m block)
  // Seamless tiled multi-frequency asphalt aggregate heightfield
  let height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const ny = (y / size) * Math.PI * 2;
    const coarseBand = Math.sin(ny * 4) * 0.08 + Math.cos(ny * 10) * 0.04;
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * Math.PI * 2;
      const idx = y * size + x;
      const g1 = hash2d(x * 0.73 + y * 1.91);
      const g2 = hash2d(((x >> 1) * 3.17) + ((y >> 1) * 5.43));
      const g3 = hash2d(((x >> 2) * 11.3) + ((y >> 2) * 7.7));
      const brush = Math.sin(nx * 6 + ny * 2) * 0.04;
      height[idx] = g1 * 0.35 + g2 * 0.40 + g3 * 0.25 + coarseBand + brush;
    }
  }

  // Two passes of seamless 5-tap blur so adjacent texels form smooth asphalt aggregate instead of pixel noise
  let scratch = new Float32Array(size * size);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < size; y++) {
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      const row = y * size;
      const rowM = ym * size;
      const rowP = yp * size;
      for (let x = 0; x < size; x++) {
        const xm = (x - 1 + size) % size;
        const xp = (x + 1) % size;
        scratch[row + x] =
          height[row + x] * 0.4 +
          (height[row + xm] + height[row + xp] + height[rowM + x] + height[rowP + x]) * 0.15;
      }
    }
    const tmp = height;
    height = scratch;
    scratch = tmp;
  }

  // Carve deterministic hairline tar-sealed cracks & smooth patch seams into asphalt heightfield
  for (let c = 0; c < 5; c++) {
    let cx = Math.floor(hash2d(c * 19.7 + 1) * size);
    let cy = Math.floor(hash2d(c * 31.3 + 5) * size);
    const steps = 110;
    for (let s = 0; s < steps; s++) {
      const ang = (hash2d(c * 7.1 + Math.floor(s / 14) * 3.7) - 0.5) * 2.4 + c * 1.1;
      cx = (cx + Math.round(Math.cos(ang)) + size) % size;
      cy = (cy + Math.round(Math.sin(ang)) + size) % size;
      const idx = cy * size + cx;
      height[idx] = Math.max(0.0, height[idx] - 0.55);
      height[cy * size + ((cx + 1) % size)] = Math.max(0.0, height[cy * size + ((cx + 1) % size)] - 0.30);
    }
  }

  // Normal map canvas
  const nCanvas = document.createElement('canvas');
  nCanvas.width = size;
  nCanvas.height = size;
  const nCtx = nCanvas.getContext('2d');
  // Roughness map canvas
  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d');

  if (nCtx && rCtx) {
    const nImg = nCtx.createImageData(size, size);
    const rImg = rCtx.createImageData(size, size);
    const nData = nImg.data;
    const rData = rImg.data;
    const bumpStrength = 1.25;

    for (let y = 0; y < size; y++) {
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      for (let x = 0; x < size; x++) {
        const xm = (x - 1 + size) % size;
        const xp = (x + 1) % size;
        const hL = height[y * size + xm];
        const hR = height[y * size + xp];
        const hU = height[ym * size + x];
        const hD = height[yp * size + x];
        const dx = (hL - hR) * bumpStrength;
        const dy = (hU - hD) * bumpStrength;
        const invLen = 1 / Math.hypot(dx, dy, 1);

        const p = (y * size + x) * 4;
        nData[p] = Math.round(((dx * invLen) * 0.5 + 0.5) * 255);
        nData[p + 1] = Math.round(((dy * invLen) * 0.5 + 0.5) * 255);
        nData[p + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
        nData[p + 3] = 255;

        // Roughness detail: smooth tar patch / damp oil stain variance vs coarse aggregate
        const hC = height[y * size + x];
        const patch = 0.5 + 0.5 * Math.sin((x / size) * Math.PI * 4) * Math.cos((y / size) * Math.PI * 2);
        const oilMask =
          x > 90 && x < 170 && y > 220 && y < 310 ? 0.25 : x > 310 && x < 395 && y > 60 && y < 130 ? 0.18 : 0;
        const roughByte = Math.max(
          110,
          Math.min(244, Math.round(226 - hC * 32 - patch * 24 - oilMask * 85)),
        );
        rData[p] = roughByte;
        rData[p + 1] = roughByte;
        rData[p + 2] = roughByte;
        rData[p + 3] = 255;
      }
    }
    nCtx.putImageData(nImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);
  }

  const tileRepeat = 24 * ASPHALT_TILE_REPEATS_PER_BLOCK; // 432 repeats across 3360m = 7.78m tile
  const normalMap = new THREE.CanvasTexture(nCanvas);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(tileRepeat, tileRepeat);
  normalMap.channel = 1;
  normalMap.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(tileRepeat, tileRepeat);
  roughnessMap.channel = 1;
  roughnessMap.anisotropy = maxAniso;

  return { normalMap, roughnessMap };
}

export interface GroundMaterialPack {
  standardMat: THREE.MeshStandardMaterial;
  lowMat: THREE.MeshStandardMaterial;
}

export function createGroundMaterials(
  groundTex: THREE.CanvasTexture,
  asphaltDetail: AsphaltDetailTextures,
): GroundMaterialPack {
  const standardMat = new THREE.MeshStandardMaterial({
    map: groundTex,
    normalMap: asphaltDetail.normalMap,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: asphaltDetail.roughnessMap,
    roughness: 0.90,
    metalness: 0.06,
    envMapIntensity: 0.28,
    vertexColors: true,
    color: 0xffffff,
    emissive: new THREE.Color(0x1e2538),
    emissiveIntensity: 0,
  });

  // Cheaper lit material for Low quality preset (no normal/roughness detail maps)
  const lowMat = new THREE.MeshStandardMaterial({
    map: groundTex,
    roughness: 0.86,
    metalness: 0.04,
    envMapIntensity: 0.16,
    vertexColors: true,
    color: 0xffffff,
    emissive: new THREE.Color(0x1e2538),
    emissiveIntensity: 0,
  });

  return { standardMat, lowMat };
}

export function createSkyGradientTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(8, 256, (x, w, h) => {
    // Iconic NFS Most Wanted Rockport golden-ochre late afternoon sky
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#2c3d52');
    g.addColorStop(0.24, '#6d7c8a');
    g.addColorStop(0.41, '#d1924e');
    g.addColorStop(0.5, '#b97e47');
    g.addColorStop(1, '#b97e47');
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
  });
}

export function createSkylineTexture(): THREE.CanvasTexture {
  const tex = makeCanvasTexture(2048, 256, (x, w, h) => {
    const layers: Array<[string, number, boolean]> = [
      ['#6a584c', 0.52, false],
      ['#3b393e', 0.95, true],
    ];
    for (const [col, scale, lit] of layers) {
      for (let i = 0; i < w; ) {
        const bw = 24 + Math.random() * 48;
        const bh = (36 + Math.random() * 105) * scale + (Math.random() < 0.08 ? 85 : 0);
        x.fillStyle = col;
        x.fillRect(i, h - bh, bw, bh);
        if (lit) {
          x.fillStyle = 'rgba(255,212,140,0.45)';
          for (let j = 0; j < 6; j++) {
            x.fillRect(i + 4 + Math.random() * Math.max(2, bw - 10), h - (6 + Math.random() * Math.max(4, bh - 10)), 2, 3);
          }
          if (bh > 165) {
            x.fillStyle = '#ff3b30';
            x.fillRect(i + bw / 2 - 1, h - bh - 5, 3, 3);
          }
        }
        i += bw + Math.random() * 14;
      }
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

export interface BuildingWindowUniforms {
  uNightFactor: { value: number };
  uTime: { value: number };
  uQuality: { value: number };
}

function attachBuildingWindowShader(
  mat: THREE.MeshStandardMaterial,
  uniforms: BuildingWindowUniforms,
  isGlassTower: boolean,
): void {
  mat.customProgramCacheKey = () => (isGlassTower ? 'redline-win-glass-v3' : 'redline-win-std-v2');
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNightFactor = uniforms.uNightFactor;
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uQuality = uniforms.uQuality;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldWinPos;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vec4 wpWin = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
wpWin = instanceMatrix * wpWin;
#endif
vWorldWinPos = (modelMatrix * wpWin).xyz;`,
      );
    const thresh = isGlassTower ? '0.42' : '0.48';
    const gain = isGlassTower ? '0.92' : '0.84';
    const dayShadeSnippet = isGlassTower
      ? `diffuseColor.rgb *= mix(1.0, 0.56, smoothstep(0.32, 0.88, uNightFactor));`
      : '';
    const daySkyBounceSnippet = isGlassTower
      ? `totalEmissiveRadiance += vec3(0.048, 0.072, 0.105) * (1.0 - smoothstep(0.28, 0.82, uNightFactor));`
      : '';
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vWorldWinPos;
uniform float uNightFactor;
uniform float uTime;
uniform float uQuality;
float winHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
${dayShadeSnippet}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
${daySkyBounceSnippet}
if (uNightFactor > 0.04 && vWorldWinPos.y > 2.2) {
  vec2 grid = vec2(floor((vWorldWinPos.x + vWorldWinPos.z) / 3.8), floor(vWorldWinPos.y / 3.2));
  vec2 cell = vec2(fract((vWorldWinPos.x + vWorldWinPos.z) / 3.8), fract(vWorldWinPos.y / 3.2));
  float frame = step(0.18, cell.x) * step(cell.x, 0.82) * step(0.22, cell.y) * step(cell.y, 0.80);
  vec2 bSeed = floor(vWorldWinPos.xz / 44.0);
  float hRoom = winHash(grid + bSeed * 19.3);
  float hColor = winHash(grid * 1.7 + bSeed * 7.1);
  float occ = step(${thresh}, hRoom);
  float stagger = smoothstep(0.10 + hColor * 0.44, 0.40 + hColor * 0.44, uNightFactor);
  float tvFlicker = (uQuality > 0.5 && hColor > 0.84) ? (0.76 + 0.24 * sin(uTime * 10.5 + hRoom * 41.0)) : 1.0;
  vec3 warmWin = vec3(1.0, 0.78, 0.42);
  vec3 coolWin = ${isGlassTower ? 'vec3(0.74, 0.89, 1.0)' : 'vec3(0.92, 0.86, 0.72)'};
  vec3 winCol = mix(warmWin, coolWin, step(0.60, hColor));
  totalEmissiveRadiance += winCol * frame * occ * stagger * tvFlicker * ${gain};
}`,
      );
  };
}

export function buildStylizedTreeTrunkGeo(): THREE.BufferGeometry {
  const trunk = new THREE.CylinderGeometry(0.28, 0.52, 4.4, 5, 1, true);
  trunk.translate(0, 2.2, 0);
  return trunk;
}

export function buildStylizedTreeCrownGeo(): THREE.BufferGeometry {
  // Merge two low-poly IcosahedronGeometry(detail=0) lobes (20 + 20 = 40 tris vs old 160-tri smooth spheres)
  const lobeA = new THREE.IcosahedronGeometry(2.45, 0);
  lobeA.scale(1.12, 0.88, 1.08);
  lobeA.translate(0, 5.1, 0);

  const lobeB = new THREE.IcosahedronGeometry(1.75, 0);
  lobeB.scale(0.95, 0.92, 0.95);
  lobeB.translate(0.65, 6.25, 0.45);

  const posA = lobeA.attributes.position as THREE.BufferAttribute;
  const normA = lobeA.attributes.normal as THREE.BufferAttribute;
  const posB = lobeB.attributes.position as THREE.BufferAttribute;
  const normB = lobeB.attributes.normal as THREE.BufferAttribute;

  const totalVerts = posA.count + posB.count;
  const posArr = new Float32Array(totalVerts * 3);
  const normArr = new Float32Array(totalVerts * 3);
  posArr.set(posA.array as Float32Array, 0);
  posArr.set(posB.array as Float32Array, posA.count * 3);
  normArr.set(normA.array as Float32Array, 0);
  normArr.set(normB.array as Float32Array, normA.count * 3);

  lobeA.dispose();
  lobeB.dispose();

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  return merged;
}

export function getTreeGeometryTriCount(): {
  trunkTris: number;
  crownTris: number;
  totalTris: number;
} {
  const trunk = buildStylizedTreeTrunkGeo();
  const crown = buildStylizedTreeCrownGeo();
  const trunkTris = getGeometryTris(trunk);
  const crownTris = getGeometryTris(crown);
  trunk.dispose();
  crown.dispose();
  return { trunkTris, crownTris, totalTris: trunkTris + crownTris };
}

export function createBuildingAssets(maxAniso: number): {
  heights: number[];
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  uniqueMaterials: THREE.Material[];
  materialToUniqueIdx: number[];
  facadeSets: PbrTextureSet[];
  windowUniforms: BuildingWindowUniforms;
  poleGeo: THREE.BoxGeometry;
  poleMat: THREE.MeshBasicMaterial;
  treeTrunkGeo: THREE.BufferGeometry;
  treeCrownGeo: THREE.BufferGeometry;
  treeTrunkMat: THREE.MeshStandardMaterial;
  treeCrownMat: THREE.MeshStandardMaterial;
  treeLeafColors: number[];
} {
  // Architectural PBR texture sets (structured for future KTX2 albedo/normal/roughness swaps)
  const glassSet = createFacadePbrSet('glass', maxAniso);
  const brickSet = createFacadePbrSet('brick', maxAniso);
  const indSet = createFacadePbrSet('industrial', maxAniso);
  const limeSet = createFacadePbrSet('limestone', maxAniso);
  const facadeSets: PbrTextureSet[] = [glassSet, brickSet, indSet, limeSet];

  const heights = [14, 24, 42, 70];
  const geometries: THREE.BufferGeometry[] = [
    (() => {
      const g = new THREE.BoxGeometry(46, 14, 40);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.2, uv.getY(i) * 1.1);
      return g;
    })(),
    (() => {
      const g = new THREE.BoxGeometry(42, 24, 42);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.2, uv.getY(i) * 1.8);
      return g;
    })(),
    (() => {
      const g = new THREE.BoxGeometry(36, 42, 38);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.2, uv.getY(i) * 3.0);
      return g;
    })(),
    (() => {
      const g = new THREE.BoxGeometry(34, 70, 34);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.2, uv.getY(i) * 4.8);
      return g;
    })(),
  ];

  const windowUniforms: BuildingWindowUniforms = {
    uNightFactor: { value: 0 },
    uTime: { value: 0 },
    uQuality: { value: 1 },
  };

  const dg = WORLD_SURFACE_DESCRIPTORS.facade_glass;
  const db = WORLD_SURFACE_DESCRIPTORS.facade_brick;
  const di = WORLD_SURFACE_DESCRIPTORS.facade_industrial;
  const dl = WORLD_SURFACE_DESCRIPTORS.facade_limestone;

  const glassM = new THREE.MeshStandardMaterial({
    map: glassSet.map,
    normalMap: glassSet.normalMap,
    normalScale: new THREE.Vector2(dg.normalScale, dg.normalScale),
    roughnessMap: glassSet.roughnessMap,
    roughness: dg.roughness,
    metalness: dg.metalness,
    envMapIntensity: dg.envMapIntensity,
  });
  const brickM = new THREE.MeshStandardMaterial({
    map: brickSet.map,
    normalMap: brickSet.normalMap,
    normalScale: new THREE.Vector2(db.normalScale, db.normalScale),
    roughnessMap: brickSet.roughnessMap,
    roughness: db.roughness,
    metalness: db.metalness,
    envMapIntensity: db.envMapIntensity,
  });
  const indM = new THREE.MeshStandardMaterial({
    map: indSet.map,
    normalMap: indSet.normalMap,
    normalScale: new THREE.Vector2(di.normalScale, di.normalScale),
    roughnessMap: indSet.roughnessMap,
    roughness: di.roughness,
    metalness: di.metalness,
    envMapIntensity: di.envMapIntensity,
  });
  const subM = new THREE.MeshStandardMaterial({
    map: limeSet.map,
    normalMap: limeSet.normalMap,
    normalScale: new THREE.Vector2(dl.normalScale, dl.normalScale),
    roughnessMap: limeSet.roughnessMap,
    roughness: dl.roughness,
    metalness: dl.metalness,
    envMapIntensity: dl.envMapIntensity,
  });

  attachBuildingWindowShader(glassM, windowUniforms, true);
  attachBuildingWindowShader(brickM, windowUniforms, false);
  attachBuildingWindowShader(indM, windowUniforms, false);
  attachBuildingWindowShader(subM, windowUniforms, false);

  const uniqueMaterials: THREE.Material[] = [glassM, brickM, indM, subM];
  const materialToUniqueIdx = [0, 1, 2, 3, 1, 2];
  const materials: THREE.Material[] = [
    glassM, // 0 Downtown glass
    brickM, // 1 Midtown brick
    indM,   // 2 Industrial steel
    subM,   // 3 Suburbs limestone
    brickM, // 4 Park
    indM,   // 5 Harbor
  ];
  const poleGeo = new THREE.BoxGeometry(0.32, 9, 0.32);
  const poleMat = new THREE.MeshBasicMaterial({ color: 0x262930 });
  const treeTrunkGeo = buildStylizedTreeTrunkGeo();
  const treeCrownGeo = buildStylizedTreeCrownGeo();
  const treeTrunkMat = new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 0.92, flatShading: true });
  const treeCrownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, flatShading: true });
  const treeLeafColors = [0xb86828, 0x8f4324, 0x5c6e38];

  return {
    heights,
    geometries,
    materials,
    uniqueMaterials,
    materialToUniqueIdx,
    facadeSets,
    windowUniforms,
    poleGeo,
    poleMat,
    treeTrunkGeo,
    treeCrownGeo,
    treeTrunkMat,
    treeCrownMat,
    treeLeafColors,
  };
}

export const CURB_EDGE_MARGIN = 14.75; // leaves intersections + crosswalks (10.94..12.85m) completely open
const CURB_OUTER_OFF = 9.85;
const CURB_TOP_OUTER_OFF = 9.91;
const CURB_INNER_OFF = 10.50;
const SW_INNER_OFF = 14.75;
const CURB_SKIRT_DEPTH = 0.35;
const SW_SKIRT_DEPTH = 0.35;
const CURB_RAISE_H = 0.16;
const SW_RAISE_H = 0.15;
const CURB_EDGE_MAX = 220;
const CURB_STATIONS = [0, 1.8, 18.4, 36.8, 55.25, 73.7, 92.1, 108.7, 110.5] as const;
const CURB_SEGMENTS = CURB_STATIONS.length - 1; // 8 segments per block edge

export function shouldEmitBlockEdgeCurb(
  i: number,
  j: number,
  midX: number,
  midZ: number,
): boolean {
  const dd = districtAt(i, j);
  if (dd >= 6) return false;
  const cx = (i + 0.5) * BLOCK_SIZE;
  const cz = (j + 0.5) * BLOCK_SIZE;
  if (LANDMARKS.some((lm) => Math.hypot(cx - lm.x, cz - lm.z) < lm.radius * 0.82)) return false;
  if (isInsideLandmarkOpenPad(midX, midZ)) return false;

  // Keep Harbor Tunnel portals/corridor open
  if (
    Math.abs(midX - TUNNEL_SPEC.x) <= 22 &&
    midZ >= TUNNEL_SPEC.zMin - 24 &&
    midZ <= TUNNEL_SPEC.zMax + 24
  ) {
    return false;
  }

  // Keep Skyway ramp corridors open
  for (const r of SKYWAY_RAMPS) {
    if (r.axis === 'z') {
      const minZ = r.dir === 1 ? r.z : r.z - r.length;
      const maxZ = r.dir === 1 ? r.z + r.length : r.z;
      if (Math.abs(midX - r.x) <= 20 && midZ >= minZ - 14 && midZ <= maxZ + 14) return false;
    } else {
      const minX = r.dir === 1 ? r.x : r.x - r.length;
      const maxX = r.dir === 1 ? r.x + r.length : r.x;
      if (Math.abs(midZ - r.z) <= 20 && midX >= minX - 14 && midX <= maxX + 14) return false;
    }
  }

  // Keep Stunt ramp approaches open
  for (const sr of STUNT_RAMPS) {
    if (Math.abs(midX - sr.x) <= 18 && Math.abs(midZ - sr.z) <= sr.length + 14) return false;
  }

  // Keep World Place (Safehouse / Car Lot / One-Stop Shop) drive-in edges open
  for (const wp of WORLD_PLACES) {
    if (Math.hypot(midX - (wp.x + 25), midZ - (wp.z - 25)) < 52) return false;
  }

  return true;
}

export interface CurbSidewalkBufferTargets {
  curbPos: Float32Array;
  curbNorm: Float32Array;
  curbUv: Float32Array;
  curbIdx: Uint16Array;
  swPos: Float32Array;
  swNorm: Float32Array;
  swUv: Float32Array;
  swIdx: Uint16Array;
}

export interface CurbSidewalkBuildStats {
  edgeCount: number;
  curbVertexCount: number;
  curbIndexCount: number;
  swVertexCount: number;
  swIndexCount: number;
}

export function allocateCurbSidewalkBuffers(maxEdges = CURB_EDGE_MAX): CurbSidewalkBufferTargets {
  const curbQuadsPerEdge = CURB_SEGMENTS * 3 + 2;
  const swQuadsPerEdge = CURB_SEGMENTS * 2 + 2;
  const curbVerts = maxEdges * curbQuadsPerEdge * 4;
  const swVerts = maxEdges * swQuadsPerEdge * 4;
  return {
    curbPos: new Float32Array(curbVerts * 3),
    curbNorm: new Float32Array(curbVerts * 3),
    curbUv: new Float32Array(curbVerts * 2),
    curbIdx: new Uint16Array(maxEdges * curbQuadsPerEdge * 6),
    swPos: new Float32Array(swVerts * 3),
    swNorm: new Float32Array(swVerts * 3),
    swUv: new Float32Array(swVerts * 2),
    swIdx: new Uint16Array(maxEdges * swQuadsPerEdge * 6),
  };
}

function pushMeshQuad(
  pos: Float32Array,
  norm: Float32Array,
  uv: Float32Array,
  idx: Uint16Array,
  vOff: number,
  iOff: number,
  p0x: number,
  p0y: number,
  p0z: number,
  p1x: number,
  p1y: number,
  p1z: number,
  p2x: number,
  p2y: number,
  p2z: number,
  p3x: number,
  p3y: number,
  p3z: number,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
): [number, number] {
  const e1x = p1x - p0x;
  const e1y = p1y - p0y;
  const e1z = p1z - p0z;
  const e2x = p3x - p0x;
  const e2y = p3y - p0y;
  const e2z = p3z - p0z;
  let nx = e1y * e2z - e1z * e2y;
  let ny = e1z * e2x - e1x * e2z;
  let nz = e1x * e2y - e1y * e2x;
  const nLen = Math.hypot(nx, ny, nz) || 1;
  nx /= nLen;
  ny /= nLen;
  nz /= nLen;

  const pBase = vOff * 3;
  pos[pBase] = p0x;
  pos[pBase + 1] = p0y;
  pos[pBase + 2] = p0z;
  pos[pBase + 3] = p1x;
  pos[pBase + 4] = p1y;
  pos[pBase + 5] = p1z;
  pos[pBase + 6] = p2x;
  pos[pBase + 7] = p2y;
  pos[pBase + 8] = p2z;
  pos[pBase + 9] = p3x;
  pos[pBase + 10] = p3y;
  pos[pBase + 11] = p3z;

  for (let k = 0; k < 4; k++) {
    const nBase = pBase + k * 3;
    norm[nBase] = nx;
    norm[nBase + 1] = ny;
    norm[nBase + 2] = nz;
  }

  const uvBase = vOff * 2;
  uv[uvBase] = u0;
  uv[uvBase + 1] = v0;
  uv[uvBase + 2] = u1;
  uv[uvBase + 3] = v0;
  uv[uvBase + 4] = u1;
  uv[uvBase + 5] = v1;
  uv[uvBase + 6] = u0;
  uv[uvBase + 7] = v1;

  idx[iOff] = vOff;
  idx[iOff + 1] = vOff + 1;
  idx[iOff + 2] = vOff + 2;
  idx[iOff + 3] = vOff;
  idx[iOff + 4] = vOff + 2;
  idx[iOff + 5] = vOff + 3;

  return [vOff + 4, iOff + 6];
}

// Precomputed station sample scratch arrays to avoid heap allocations during block sync
const _stRoadBaseY = new Float32Array(CURB_STATIONS.length);
const _stCurbBaseY = new Float32Array(CURB_STATIONS.length);
const _stRoadTopY = new Float32Array(CURB_STATIONS.length);
const _stCurbInY = new Float32Array(CURB_STATIONS.length);
const _stCurbSeamY = new Float32Array(CURB_STATIONS.length);
const _stSwOutY = new Float32Array(CURB_STATIONS.length);
const _stSwInY = new Float32Array(CURB_STATIONS.length);
const _stLotBaseY = new Float32Array(CURB_STATIONS.length);

export function buildCurbSidewalkRegionBuffers(
  bi: number,
  bj: number,
  targets: CurbSidewalkBufferTargets,
  maxEdges = CURB_EDGE_MAX,
  radiusBlocks = 3,
): CurbSidewalkBuildStats {
  let edgeCount = 0;
  let cv = 0;
  let ci = 0;
  let sv = 0;
  let si = 0;
  const edgeLen = CURB_STATIONS[CURB_STATIONS.length - 1];

  for (let a = -radiusBlocks; a <= radiusBlocks; a++) {
    for (let b = -radiusBlocks; b <= radiusBlocks; b++) {
      const i = bi + a;
      const j = bj + b;
      const x0 = i * BLOCK_SIZE;
      const x1 = (i + 1) * BLOCK_SIZE;
      const z0 = j * BLOCK_SIZE;
      const z1 = (j + 1) * BLOCK_SIZE;

      // 4 edges with T x Y = N (road outward normal) so quad winding is consistently CCW outward
      const edges: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
        // South edge (road along z0, outward N = (0,0,-1), T = (-1,0,0))
        [x1 - CURB_EDGE_MARGIN, z0, -1, 0, 0, -1],
        // North edge (road along z1, outward N = (0,0,1), T = (1,0,0))
        [x0 + CURB_EDGE_MARGIN, z1, 1, 0, 0, 1],
        // West edge (road along x0, outward N = (-1,0,0), T = (0,0,1))
        [x0, z0 + CURB_EDGE_MARGIN, 0, 1, -1, 0],
        // East edge (road along x1, outward N = (1,0,0), T = (0,0,-1))
        [x1, z1 - CURB_EDGE_MARGIN, 0, -1, 1, 0],
      ];

      for (let e = 0; e < edges.length; e++) {
        if (edgeCount >= maxEdges) break;
        const [sx, sz, tx, tz, nx, nz] = edges[e];
        const midS = edgeLen * 0.5;
        const midOff = (CURB_OUTER_OFF + SW_INNER_OFF) * 0.5;
        const midX = sx + tx * midS - nx * midOff;
        const midZ = sz + tz * midS - nz * midOff;

        if (!shouldEmitBlockEdgeCurb(i, j, midX, midZ)) continue;
        edgeCount++;

        for (let k = 0; k < CURB_STATIONS.length; k++) {
          const s = CURB_STATIONS[k];
          const ramp = k === 0 || k === CURB_STATIONS.length - 1 ? 0.14 : 1.0;
          const bx = sx + tx * s;
          const bz = sz + tz * s;
          const yRoad = groundHeight(bx - nx * CURB_OUTER_OFF, bz - nz * CURB_OUTER_OFF);
          const yCurbIn = groundHeight(bx - nx * CURB_INNER_OFF, bz - nz * CURB_INNER_OFF);
          const yLot = groundHeight(bx - nx * SW_INNER_OFF, bz - nz * SW_INNER_OFF);

          _stRoadBaseY[k] = yRoad - CURB_SKIRT_DEPTH;
          _stCurbBaseY[k] = yCurbIn - CURB_SKIRT_DEPTH;
          _stRoadTopY[k] = yRoad + CURB_RAISE_H * ramp;
          _stCurbInY[k] = yCurbIn + CURB_RAISE_H * ramp;
          _stCurbSeamY[k] = yCurbIn + Math.min(0.08, SW_RAISE_H * ramp - 0.03);
          _stSwOutY[k] = yCurbIn + SW_RAISE_H * ramp;
          _stSwInY[k] = yLot + SW_RAISE_H * ramp;
          _stLotBaseY[k] = yLot - SW_SKIRT_DEPTH;
        }

        // Start end-cap (-T) & End end-cap (+T) for Curb
        {
          const k0 = 0;
          const s0 = CURB_STATIONS[k0];
          const xOut0 = sx + tx * s0 - nx * CURB_OUTER_OFF;
          const zOut0 = sz + tz * s0 - nz * CURB_OUTER_OFF;
          const xTop0 = sx + tx * s0 - nx * CURB_TOP_OUTER_OFF;
          const zTop0 = sz + tz * s0 - nz * CURB_TOP_OUTER_OFF;
          const xIn0 = sx + tx * s0 - nx * CURB_INNER_OFF;
          const zIn0 = sz + tz * s0 - nz * CURB_INNER_OFF;
          [cv, ci] = pushMeshQuad(
            targets.curbPos,
            targets.curbNorm,
            targets.curbUv,
            targets.curbIdx,
            cv,
            ci,
            xOut0,
            _stRoadBaseY[k0],
            zOut0,
            xIn0,
            _stCurbBaseY[k0],
            zIn0,
            xIn0,
            _stCurbInY[k0],
            zIn0,
            xTop0,
            _stRoadTopY[k0],
            zTop0,
            0,
            0,
            0.3,
            0.3,
          );

          const k1 = CURB_STATIONS.length - 1;
          const s1 = CURB_STATIONS[k1];
          const xOut1 = sx + tx * s1 - nx * CURB_OUTER_OFF;
          const zOut1 = sz + tz * s1 - nz * CURB_OUTER_OFF;
          const xTop1 = sx + tx * s1 - nx * CURB_TOP_OUTER_OFF;
          const zTop1 = sz + tz * s1 - nz * CURB_TOP_OUTER_OFF;
          const xIn1 = sx + tx * s1 - nx * CURB_INNER_OFF;
          const zIn1 = sz + tz * s1 - nz * CURB_INNER_OFF;
          [cv, ci] = pushMeshQuad(
            targets.curbPos,
            targets.curbNorm,
            targets.curbUv,
            targets.curbIdx,
            cv,
            ci,
            xIn1,
            _stCurbBaseY[k1],
            zIn1,
            xOut1,
            _stRoadBaseY[k1],
            zOut1,
            xTop1,
            _stRoadTopY[k1],
            zTop1,
            xIn1,
            _stCurbInY[k1],
            zIn1,
            0,
            0,
            0.3,
            0.3,
          );
        }

        // Start & End caps for Sidewalk
        {
          const k0 = 0;
          const s0 = CURB_STATIONS[k0];
          const xOut0 = sx + tx * s0 - nx * CURB_INNER_OFF;
          const zOut0 = sz + tz * s0 - nz * CURB_INNER_OFF;
          const xIn0 = sx + tx * s0 - nx * SW_INNER_OFF;
          const zIn0 = sz + tz * s0 - nz * SW_INNER_OFF;
          [sv, si] = pushMeshQuad(
            targets.swPos,
            targets.swNorm,
            targets.swUv,
            targets.swIdx,
            sv,
            si,
            xOut0,
            _stCurbBaseY[k0],
            zOut0,
            xIn0,
            _stLotBaseY[k0],
            zIn0,
            xIn0,
            _stSwInY[k0],
            zIn0,
            xOut0,
            _stSwOutY[k0],
            zOut0,
            0,
            0,
            1,
            0.2,
          );

          const k1 = CURB_STATIONS.length - 1;
          const s1 = CURB_STATIONS[k1];
          const xOut1 = sx + tx * s1 - nx * CURB_INNER_OFF;
          const zOut1 = sz + tz * s1 - nz * CURB_INNER_OFF;
          const xIn1 = sx + tx * s1 - nx * SW_INNER_OFF;
          const zIn1 = sz + tz * s1 - nz * SW_INNER_OFF;
          [sv, si] = pushMeshQuad(
            targets.swPos,
            targets.swNorm,
            targets.swUv,
            targets.swIdx,
            sv,
            si,
            xIn1,
            _stLotBaseY[k1],
            zIn1,
            xOut1,
            _stCurbBaseY[k1],
            zOut1,
            xOut1,
            _stSwOutY[k1],
            zOut1,
            xIn1,
            _stSwInY[k1],
            zIn1,
            0,
            0,
            1,
            0.2,
          );
        }

        for (let k = 0; k < CURB_SEGMENTS; k++) {
          const s0 = CURB_STATIONS[k];
          const s1 = CURB_STATIONS[k + 1];
          const u0 = s0 / 2.2;
          const u1 = s1 / 2.2;

          // Coordinates at station k and k+1
          const xOut0 = sx + tx * s0 - nx * CURB_OUTER_OFF;
          const zOut0 = sz + tz * s0 - nz * CURB_OUTER_OFF;
          const xOut1 = sx + tx * s1 - nx * CURB_OUTER_OFF;
          const zOut1 = sz + tz * s1 - nz * CURB_OUTER_OFF;

          const xTopOut0 = sx + tx * s0 - nx * CURB_TOP_OUTER_OFF;
          const zTopOut0 = sz + tz * s0 - nz * CURB_TOP_OUTER_OFF;
          const xTopOut1 = sx + tx * s1 - nx * CURB_TOP_OUTER_OFF;
          const zTopOut1 = sz + tz * s1 - nz * CURB_TOP_OUTER_OFF;

          const xCurbIn0 = sx + tx * s0 - nx * CURB_INNER_OFF;
          const zCurbIn0 = sz + tz * s0 - nz * CURB_INNER_OFF;
          const xCurbIn1 = sx + tx * s1 - nx * CURB_INNER_OFF;
          const zCurbIn1 = sz + tz * s1 - nz * CURB_INNER_OFF;

          const xSwIn0 = sx + tx * s0 - nx * SW_INNER_OFF;
          const zSwIn0 = sz + tz * s0 - nz * SW_INNER_OFF;
          const xSwIn1 = sx + tx * s1 - nx * SW_INNER_OFF;
          const zSwIn1 = sz + tz * s1 - nz * SW_INNER_OFF;

          // Curb Quad 1: Road riser (normal N)
          [cv, ci] = pushMeshQuad(
            targets.curbPos,
            targets.curbNorm,
            targets.curbUv,
            targets.curbIdx,
            cv,
            ci,
            xOut0,
            _stRoadBaseY[k],
            zOut0,
            xOut1,
            _stRoadBaseY[k + 1],
            zOut1,
            xTopOut1,
            _stRoadTopY[k + 1],
            zTopOut1,
            xTopOut0,
            _stRoadTopY[k],
            zTopOut0,
            u0,
            0,
            u1,
            0.4,
          );
          // Curb Quad 2: Curb top (normal +Y)
          [cv, ci] = pushMeshQuad(
            targets.curbPos,
            targets.curbNorm,
            targets.curbUv,
            targets.curbIdx,
            cv,
            ci,
            xTopOut0,
            _stRoadTopY[k],
            zTopOut0,
            xTopOut1,
            _stRoadTopY[k + 1],
            zTopOut1,
            xCurbIn1,
            _stCurbInY[k + 1],
            zCurbIn1,
            xCurbIn0,
            _stCurbInY[k],
            zCurbIn0,
            u0,
            0.4,
            u1,
            1.0,
          );
          // Curb Quad 3: Inner step down into sidewalk seam (normal -N)
          [cv, ci] = pushMeshQuad(
            targets.curbPos,
            targets.curbNorm,
            targets.curbUv,
            targets.curbIdx,
            cv,
            ci,
            xCurbIn0,
            _stCurbInY[k],
            zCurbIn0,
            xCurbIn1,
            _stCurbInY[k + 1],
            zCurbIn1,
            xCurbIn1,
            _stCurbSeamY[k + 1],
            zCurbIn1,
            xCurbIn0,
            _stCurbSeamY[k],
            zCurbIn0,
            u0,
            0,
            u1,
            0.2,
          );

          // Sidewalk Quad 1: Top flagstone walk slab (normal +Y)
          [sv, si] = pushMeshQuad(
            targets.swPos,
            targets.swNorm,
            targets.swUv,
            targets.swIdx,
            sv,
            si,
            xCurbIn0,
            _stSwOutY[k],
            zCurbIn0,
            xCurbIn1,
            _stSwOutY[k + 1],
            zCurbIn1,
            xSwIn1,
            _stSwInY[k + 1],
            zSwIn1,
            xSwIn0,
            _stSwInY[k],
            zSwIn0,
            u0,
            0,
            u1,
            1,
          );
          // Sidewalk Quad 2: Inner lot skirt (normal -N)
          [sv, si] = pushMeshQuad(
            targets.swPos,
            targets.swNorm,
            targets.swUv,
            targets.swIdx,
            sv,
            si,
            xSwIn0,
            _stSwInY[k],
            zSwIn0,
            xSwIn1,
            _stSwInY[k + 1],
            zSwIn1,
            xSwIn1,
            _stLotBaseY[k + 1],
            zSwIn1,
            xSwIn0,
            _stLotBaseY[k],
            zSwIn0,
            u0,
            0,
            u1,
            0.25,
          );
        }
      }
    }
  }

  return {
    edgeCount,
    curbVertexCount: cv,
    curbIndexCount: ci,
    swVertexCount: sv,
    swIndexCount: si,
  };
}

function createCurbTexture(maxAniso: number): THREE.CanvasTexture {
  const tex = makeCanvasTexture(
    128,
    64,
    (x, w, h) => {
      x.fillStyle = '#8b877d';
      x.fillRect(0, 0, w, h);
      for (let i = 0; i < 220; i++) {
        x.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.06)';
        x.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      x.fillStyle = 'rgba(24,25,30,0.28)';
      x.fillRect(0, 0, 3, h);
      x.fillRect(w >> 1, 0, 2, h);
      x.fillStyle = 'rgba(255,250,235,0.07)';
      x.fillRect(0, Math.round(h * 0.36), w, 4);
    },
    maxAniso,
  );
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createSidewalkTexture(maxAniso: number): THREE.CanvasTexture {
  const tex = makeCanvasTexture(
    256,
    256,
    (x, w, h) => {
      x.fillStyle = '#737068';
      x.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) {
        x.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
        x.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      // Subtle concrete slab control joints along the walk & inner curb score line
      x.fillStyle = 'rgba(28,30,36,0.28)';
      x.fillRect(0, 0, 3, h);
      x.fillRect(Math.round(w * 0.5), 0, 2, h);
      x.fillRect(0, Math.round(h * 0.5), w, 2);
      x.fillStyle = 'rgba(255,255,255,0.05)';
      x.fillRect(3, 0, 2, h);
      x.fillRect(Math.round(w * 0.5) + 2, 0, 2, h);
    },
    maxAniso,
  );
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export const STREET_PROP_MAX_DRAW_CALLS = 12;
export const STREET_PROP_MAX_TRIS_MEDIUM = 20000;

export type StreetPropKind =
  | 'hydrant'
  | 'bollard'
  | 'bench'
  | 'bin'
  | 'shelter'
  | 'pole'
  | 'fence'
  | 'signSpeed'
  | 'signOneWay'
  | 'signStreet';

export const ALL_STREET_PROP_KINDS: readonly StreetPropKind[] = [
  'hydrant',
  'bollard',
  'bench',
  'bin',
  'shelter',
  'pole',
  'fence',
  'signSpeed',
  'signOneWay',
  'signStreet',
];

export const SMALL_STREET_PROP_KINDS: ReadonlySet<StreetPropKind> = new Set([
  'hydrant',
  'bollard',
  'bench',
  'bin',
]);

// Exact triangle counts per placed prop instance (shelter includes 24 tris for glass panes)
export const STREET_PROP_TRIS: Record<StreetPropKind, number> = {
  hydrant: 60,
  bollard: 36,
  bench: 72,
  bin: 48,
  shelter: 96,
  pole: 72,
  fence: 72,
  signSpeed: 24,
  signOneWay: 24,
  signStreet: 36,
};

export const STREET_PROP_TRI_LIMITS: Record<StreetPropKind, number> = {
  hydrant: 256,
  bollard: 256,
  bench: 256,
  bin: 256,
  shelter: 192,
  pole: 256,
  fence: 256,
  signSpeed: 192,
  signOneWay: 192,
  signStreet: 192,
};

export interface StreetPropPlacement {
  kind: StreetPropKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  edgeS: number;
  offFromRoad: number;
  district: number;
}

export interface StreetPropBuildResult {
  placements: StreetPropPlacement[];
  countsByKind: Record<StreetPropKind, number>;
  totalTris: number;
  drawCalls: number;
}

export function getStreetPropDistrictWeights(dd: number): Record<StreetPropKind, number> {
  switch (dd) {
    case 0: // Downtown: bollards, bus shelters, bins, benches, urban signage; zero wood poles/fences
      return {
        hydrant: 0.9,
        bollard: 2.8,
        bench: 1.5,
        bin: 1.8,
        shelter: 1.35,
        pole: 0.0,
        fence: 0.0,
        signSpeed: 0.65,
        signOneWay: 1.35,
        signStreet: 1.2,
      };
    case 1: // Midtown: mixed commercial avenues
      return {
        hydrant: 1.0,
        bollard: 1.15,
        bench: 1.2,
        bin: 1.2,
        shelter: 0.9,
        pole: 0.4,
        fence: 0.18,
        signSpeed: 0.75,
        signOneWay: 0.95,
        signStreet: 1.05,
      };
    case 2: // Industrial: utility poles, perimeter fences, hydrants, minimal pedestrian amenities
      return {
        hydrant: 1.0,
        bollard: 0.45,
        bench: 0.15,
        bin: 0.35,
        shelter: 0.18,
        pole: 2.7,
        fence: 2.8,
        signSpeed: 0.9,
        signOneWay: 0.45,
        signStreet: 0.55,
      };
    case 3: // Suburbs: residential poles, hydrants, benches, street signs
      return {
        hydrant: 0.95,
        bollard: 0.25,
        bench: 0.75,
        bin: 0.6,
        shelter: 0.38,
        pole: 1.45,
        fence: 0.35,
        signSpeed: 0.85,
        signOneWay: 0.2,
        signStreet: 1.1,
      };
    case 4: // Park: benches, bins, protective bollards, clean parkway without poles/fences
      return {
        hydrant: 0.4,
        bollard: 1.35,
        bench: 2.3,
        bin: 1.8,
        shelter: 0.42,
        pole: 0.0,
        fence: 0.0,
        signSpeed: 0.35,
        signOneWay: 0.2,
        signStreet: 0.7,
      };
    case 5: // Harbor: docks, utility poles, security fencing, bollards, hydrants
    default:
      return {
        hydrant: 0.9,
        bollard: 1.4,
        bench: 0.3,
        bin: 0.45,
        shelter: 0.25,
        pole: 2.1,
        fence: 2.2,
        signSpeed: 0.85,
        signOneWay: 0.45,
        signStreet: 0.55,
      };
  }
}

const PROP_MID_STATIONS = [17.5, 32.5, 47.0, 64.5, 79.0, 94.0] as const;
const PROP_CORNER_STATIONS = [3.5, 107.0] as const;

function pickWeightedKind(
  kinds: readonly StreetPropKind[],
  weights: Record<StreetPropKind, number>,
  r: number,
): StreetPropKind {
  let sum = 0;
  for (let i = 0; i < kinds.length; i++) sum += weights[kinds[i]];
  if (sum <= 0) return kinds[0];
  let acc = r * sum;
  for (let i = 0; i < kinds.length; i++) {
    const w = weights[kinds[i]];
    if (w <= 0) continue;
    acc -= w;
    if (acc <= 0) return kinds[i];
  }
  return kinds[kinds.length - 1];
}

function getPropOffsetFromRoad(kind: StreetPropKind): number {
  switch (kind) {
    case 'hydrant':
    case 'bollard':
    case 'bin':
    case 'signSpeed':
    case 'signOneWay':
    case 'signStreet':
      return 11.18;
    case 'pole':
      return 13.45;
    case 'shelter':
      return 13.68;
    case 'bench':
      return 13.92;
    case 'fence':
      return 14.42;
  }
}

export function buildStreetPropPlacements(
  bi: number,
  bj: number,
  quality: QualityPreset = 'medium',
  radiusBlocks = 2,
  maxTrisBudget = STREET_PROP_MAX_TRIS_MEDIUM,
): StreetPropBuildResult {
  const countsByKind: Record<StreetPropKind, number> = {
    hydrant: 0,
    bollard: 0,
    bench: 0,
    bin: 0,
    shelter: 0,
    pole: 0,
    fence: 0,
    signSpeed: 0,
    signOneWay: 0,
    signStreet: 0,
  };
  const placements: StreetPropPlacement[] = [];
  let totalTris = 0;

  const isLow = quality === 'low';
  const yPadOffset = isLow ? 0.02 : SW_RAISE_H;
  const edgeLen = CURB_STATIONS[CURB_STATIONS.length - 1]; // 110.5m
  const midKinds: readonly StreetPropKind[] = ['hydrant', 'bollard', 'bench', 'bin', 'shelter', 'pole', 'fence'];
  const signKinds: readonly StreetPropKind[] = ['signSpeed', 'signOneWay', 'signStreet'];

  const tryPush = (
    kind: StreetPropKind,
    sx: number,
    sz: number,
    tx: number,
    tz: number,
    nx: number,
    nz: number,
    edgeS: number,
    dd: number,
    slotSeed: number,
  ): boolean => {
    if (isLow && SMALL_STREET_PROP_KINDS.has(kind)) return false;
    if (isLow && hash2d(slotSeed + 991.7) >= 0.30) return false;
    if (countsByKind[kind] >= STREET_PROP_TRI_LIMITS[kind]) return false;
    const tris = STREET_PROP_TRIS[kind];
    if (totalTris + tris > maxTrisBudget) return false;

    const off = getPropOffsetFromRoad(kind);
    const px = sx + tx * edgeS - nx * off;
    const pz = sz + tz * edgeS - nz * off;
    const py = groundHeight(px, pz) + yPadOffset;
    const baseYaw = Math.atan2(nx, nz);
    const yaw =
      kind === 'signSpeed' || kind === 'signOneWay'
        ? baseYaw + (edgeS < edgeLen * 0.5 ? Math.PI * 0.5 : -Math.PI * 0.5)
        : kind === 'signStreet'
          ? baseYaw + Math.PI * 0.25
          : baseYaw;
    const scale =
      kind === 'pole'
        ? 0.96 + hash2d(slotSeed + 17.3) * 0.08
        : kind === 'hydrant' || kind === 'bin' || kind === 'bollard'
          ? 0.94 + hash2d(slotSeed + 23.1) * 0.12
          : 1.0;

    countsByKind[kind]++;
    totalTris += tris;
    placements.push({
      kind,
      x: px,
      y: py,
      z: pz,
      yaw,
      scale,
      edgeS,
      offFromRoad: off,
      district: dd,
    });
    return true;
  };

  const offsets: Array<[number, number]> = [];
  for (let a = -radiusBlocks; a <= radiusBlocks; a++) {
    for (let b = -radiusBlocks; b <= radiusBlocks; b++) {
      offsets.push([a, b]);
    }
  }
  offsets.sort((p, q) => p[0] * p[0] + p[1] * p[1] - (q[0] * q[0] + q[1] * q[1]));

  for (let oi = 0; oi < offsets.length; oi++) {
    const [a, b] = offsets[oi];
    const i = bi + a;
    const j = bj + b;
    const dd = districtAt(i, j);
    if (dd >= 6) continue;

    const weights = getStreetPropDistrictWeights(dd);
    const x0 = i * BLOCK_SIZE;
    const x1 = (i + 1) * BLOCK_SIZE;
    const z0 = j * BLOCK_SIZE;
    const z1 = (j + 1) * BLOCK_SIZE;

    const edges: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
      [x1 - CURB_EDGE_MARGIN, z0, -1, 0, 0, -1],
      [x0 + CURB_EDGE_MARGIN, z1, 1, 0, 0, 1],
      [x0, z0 + CURB_EDGE_MARGIN, 0, 1, -1, 0],
      [x1, z1 - CURB_EDGE_MARGIN, 0, -1, 1, 0],
    ];

    for (let e = 0; e < edges.length; e++) {
      if (totalTris >= maxTrisBudget) break;
      const [sx, sz, tx, tz, nx, nz] = edges[e];
      const midOff = (CURB_OUTER_OFF + SW_INNER_OFF) * 0.5;
      const midX = sx + tx * (edgeLen * 0.5) - nx * midOff;
      const midZ = sz + tz * (edgeLen * 0.5) - nz * midOff;
      if (!shouldEmitBlockEdgeCurb(i, j, midX, midZ)) continue;

      const edgeSeed = i * 131.7 + j * 277.3 + e * 37.9;

      // Corner signs (speed limit / one-way / street name) near intersections, clear of crosswalks
      for (let c = 0; c < PROP_CORNER_STATIONS.length; c++) {
        const sSeed = edgeSeed + c * 19.4 + 3.1;
        if (hash2d(sSeed) < 0.36) {
          const signKind =
            c === 0
              ? pickWeightedKind(signKinds, weights, hash2d(sSeed + 5.7))
              : hash2d(sSeed + 8.3) < 0.55
                ? 'signSpeed'
                : 'signOneWay';
          tryPush(signKind, sx, sz, tx, tz, nx, nz, PROP_CORNER_STATIONS[c], dd, sSeed);
        }
      }

      // Mid-edge street furniture & infrastructure
      let hadShelterOnEdge = false;
      for (let m = 0; m < PROP_MID_STATIONS.length; m++) {
        const sSeed = edgeSeed + m * 29.1 + 101.3;
        const densityGate = dd === 0 ? 0.44 : dd === 2 || dd === 5 ? 0.42 : dd === 4 ? 0.36 : 0.34;
        if (hash2d(sSeed) >= densityGate) continue;

        let kind = pickWeightedKind(midKinds, weights, hash2d(sSeed + 11.9));
        if (kind === 'shelter') {
          if (hadShelterOnEdge) {
            kind = dd === 0 || dd === 1 ? 'bench' : 'bollard';
          } else {
            hadShelterOnEdge = true;
          }
        }

        const edgeS = PROP_MID_STATIONS[m];
        const emitted = tryPush(kind, sx, sz, tx, tz, nx, nz, edgeS, dd, sSeed);
        if (emitted && kind === 'bollard' && (dd === 0 || dd === 4 || dd === 5)) {
          if (hash2d(sSeed + 41.2) < 0.65) {
            tryPush('bollard', sx, sz, tx, tz, nx, nz, edgeS + 1.6, dd, sSeed + 41.2);
          }
        }
      }
    }
  }

  let drawCalls = 0;
  for (let i = 0; i < ALL_STREET_PROP_KINDS.length; i++) {
    const k = ALL_STREET_PROP_KINDS[i];
    if (countsByKind[k] > 0) {
      drawCalls += k === 'shelter' ? 2 : 1; // shelter draws steel frame + glass panes
    }
  }

  return {
    placements,
    countsByKind,
    totalTris,
    drawCalls,
  };
}

function createRoadSignAtlasTexture(maxAniso: number): THREE.CanvasTexture {
  const tex = makeCanvasTexture(
    512,
    128,
    (ctx, w, h) => {
      const tileW = w >> 2;
      ctx.fillStyle = '#8b939e';
      ctx.fillRect(0, 0, w, h);

      // Tile 0: SPEED LIMIT 45 (US regulatory white plaque)
      ctx.fillStyle = '#f2f4f7';
      ctx.fillRect(4, 4, tileW - 8, h - 8);
      ctx.strokeStyle = '#181c22';
      ctx.lineWidth = 4;
      ctx.strokeRect(8, 8, tileW - 16, h - 16);
      ctx.fillStyle = '#11151b';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SPEED', tileW * 0.5, 34);
      ctx.fillText('LIMIT', tileW * 0.5, 56);
      ctx.font = 'bold 48px sans-serif';
      ctx.fillText('45', tileW * 0.5, 108);

      // Tile 1: ONE WAY arrow
      const x1 = tileW;
      ctx.fillStyle = '#181c24';
      ctx.fillRect(x1 + 4, 4, tileW - 8, h - 8);
      ctx.fillStyle = '#f4f6f9';
      ctx.fillRect(x1 + 16, 44, tileW - 44, 40);
      ctx.beginPath();
      ctx.moveTo(x1 + tileW - 36, 26);
      ctx.lineTo(x1 + tileW - 10, 64);
      ctx.lineTo(x1 + tileW - 36, 102);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#141820';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('ONE WAY', x1 + tileW * 0.44, 70);

      // Tile 2: Street Name green blade
      const x2 = tileW * 2;
      ctx.fillStyle = '#176642';
      ctx.fillRect(x2 + 2, 24, tileW - 4, h - 48);
      ctx.strokeStyle = '#e8f4ed';
      ctx.lineWidth = 3;
      ctx.strokeRect(x2 + 6, 28, tileW - 12, h - 56);
      ctx.fillStyle = '#f5faf7';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('VANCE ST', x2 + tileW * 0.5, 72);

      // Tile 3: Neutral metallic / concrete backing
      const x3 = tileW * 3;
      ctx.fillStyle = '#b8c0ca';
      ctx.fillRect(x3, 0, tileW, h);
    },
    maxAniso,
  );
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface StreetPropAssetPack {
  geometries: Record<StreetPropKind, THREE.BufferGeometry>;
  shelterGlassGeo: THREE.BufferGeometry;
  propMat: THREE.MeshStandardMaterial;
  signMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshStandardMaterial;
  signTex: THREE.CanvasTexture;
}

function buildStreetPropAssets(maxAniso: number): StreetPropAssetPack {
  const cyl6 = new THREE.CylinderGeometry(1, 1, 1, 6, 1, false);
  const cone6 = new THREE.ConeGeometry(1, 1, 6, 1, false);
  const box = SHARED_BOX_GEO;
  const steelRect: readonly [number, number, number, number] = [0.78, 0.1, 0.96, 0.9];

  // Hydrant: 60 tris
  const hydrantGeo = mergeGeometries(
    [
      { geo: cyl6, matrix: makePartMatrix(0, 0.25, 0, 0.125, 0.64, 0.125), colorHex: 0xc92222 },
      { geo: cone6, matrix: makePartMatrix(0, 0.63, 0, 0.13, 0.13, 0.13), colorHex: 0xd93030 },
      { geo: box, matrix: makePartMatrix(0, 0.44, 0, 0.31, 0.085, 0.09), colorHex: 0xd5dce6 },
      { geo: box, matrix: makePartMatrix(0, 0.70, 0, 0.075, 0.06, 0.075), colorHex: 0xd5dce6 },
    ],
    true,
  );

  // Bollard: 36 tris
  const bollardGeo = mergeGeometries(
    [
      { geo: cyl6, matrix: makePartMatrix(0, 0.39, 0, 0.105, 0.94, 0.105), colorHex: 0x262c36 },
      { geo: box, matrix: makePartMatrix(0, 0.70, 0, 0.215, 0.12, 0.215), colorHex: 0xf0b21a },
    ],
    true,
  );

  // Bench: 72 tris
  const benchGeo = mergeGeometries(
    [
      { geo: box, matrix: makePartMatrix(-0.68, 0.19, 0, 0.09, 0.50, 0.48), colorHex: 0x22262e },
      { geo: box, matrix: makePartMatrix(0.68, 0.19, 0, 0.09, 0.50, 0.48), colorHex: 0x22262e },
      { geo: box, matrix: makePartMatrix(0, 0.44, 0.03, 1.66, 0.07, 0.44), colorHex: 0x8f5d38 },
      { geo: box, matrix: makePartMatrix(0, 0.74, -0.19, 1.66, 0.32, 0.07, -0.14, 0, 0), colorHex: 0x9c673f },
      { geo: box, matrix: makePartMatrix(-0.78, 0.56, -0.02, 0.06, 0.14, 0.42), colorHex: 0x22262e },
      { geo: box, matrix: makePartMatrix(0.78, 0.56, -0.02, 0.06, 0.14, 0.42), colorHex: 0x22262e },
    ],
    true,
  );

  // Litter bin: 48 tris
  const binGeo = mergeGeometries(
    [
      { geo: cyl6, matrix: makePartMatrix(0, 0.36, 0, 0.23, 0.88, 0.23), colorHex: 0x28303b },
      { geo: cyl6, matrix: makePartMatrix(0, 0.82, 0, 0.255, 0.13, 0.255), colorHex: 0x7e8896 },
    ],
    true,
  );

  // Bus shelter frame & bench: 72 tris
  const shelterGeo = mergeGeometries(
    [
      { geo: box, matrix: makePartMatrix(-1.35, 1.15, -0.54, 0.11, 2.46, 0.11), colorHex: 0x2b323d },
      { geo: box, matrix: makePartMatrix(1.35, 1.15, -0.54, 0.11, 2.46, 0.11), colorHex: 0x2b323d },
      { geo: box, matrix: makePartMatrix(0, 2.42, 0.04, 3.16, 0.12, 1.46), colorHex: 0x3b4452 },
      { geo: box, matrix: makePartMatrix(0, 2.49, 0.72, 3.06, 0.14, 0.08), colorHex: 0x7fe6ff },
      { geo: box, matrix: makePartMatrix(0, 0.46, -0.30, 1.95, 0.07, 0.36), colorHex: 0x8a5a36 },
      { geo: box, matrix: makePartMatrix(0, 0.21, -0.30, 1.55, 0.46, 0.10), colorHex: 0x252b34 },
    ],
    true,
  );

  // Bus shelter glass panes: 24 tris
  const shelterGlassGeo = mergeGeometries(
    [
      { geo: box, matrix: makePartMatrix(0, 1.24, -0.55, 2.58, 2.02, 0.04), colorHex: 0xaad4eb },
      { geo: box, matrix: makePartMatrix(-1.38, 1.24, 0.02, 0.04, 2.02, 1.06), colorHex: 0xaad4eb },
    ],
    true,
  );

  // Utility pole: 72 tris
  const poleGeo = mergeGeometries(
    [
      { geo: cyl6, matrix: makePartMatrix(0, 4.65, 0, 0.17, 9.5, 0.17), colorHex: 0x564334 },
      { geo: box, matrix: makePartMatrix(0, 8.75, 0, 2.35, 0.14, 0.15), colorHex: 0x4b3a2d },
      { geo: box, matrix: makePartMatrix(-0.98, 8.92, 0, 0.10, 0.18, 0.10), colorHex: 0x67b6c9 },
      { geo: box, matrix: makePartMatrix(0, 8.92, 0, 0.10, 0.18, 0.10), colorHex: 0x67b6c9 },
      { geo: box, matrix: makePartMatrix(0.98, 8.92, 0, 0.10, 0.18, 0.10), colorHex: 0x67b6c9 },
    ],
    true,
  );

  // Perimeter industrial/harbor fence: 72 tris
  const fenceGeo = mergeGeometries(
    [
      { geo: box, matrix: makePartMatrix(-1.62, 0.90, 0, 0.09, 1.96, 0.09), colorHex: 0x76808e },
      { geo: box, matrix: makePartMatrix(1.62, 0.90, 0, 0.09, 1.96, 0.09), colorHex: 0x76808e },
      { geo: box, matrix: makePartMatrix(0, 1.76, 0, 3.30, 0.07, 0.06), colorHex: 0x8b95a3 },
      { geo: box, matrix: makePartMatrix(0, 0.34, 0, 3.30, 0.07, 0.06), colorHex: 0x8b95a3 },
      { geo: box, matrix: makePartMatrix(-0.54, 1.05, 0, 0.05, 1.44, 0.05), colorHex: 0x636c79 },
      { geo: box, matrix: makePartMatrix(0.54, 1.05, 0, 0.05, 1.44, 0.05), colorHex: 0x636c79 },
    ],
    true,
  );

  // Road signs sharing 1 512x128 4-tile atlas
  const signSpeedGeo = mergeGeometries(
    [
      { geo: box, matrix: makePartMatrix(0, 1.25, 0, 0.08, 2.66, 0.08), uvRect: steelRect },
      { geo: box, matrix: makePartMatrix(0, 2.38, 0, 0.64, 0.78, 0.04), uvRect: [0.01, 0.02, 0.24, 0.98] },
    ],
    false,
  );

  const signOneWayGeo = mergeGeometries(
    [
      { geo: box, matrix: makePartMatrix(0, 1.25, 0, 0.08, 2.66, 0.08), uvRect: steelRect },
      { geo: box, matrix: makePartMatrix(0, 2.36, 0, 0.86, 0.42, 0.04), uvRect: [0.26, 0.02, 0.49, 0.98] },
    ],
    false,
  );

  const signStreetGeo = mergeGeometries(
    [
      { geo: box, matrix: makePartMatrix(0, 1.45, 0, 0.085, 3.06, 0.085), uvRect: steelRect },
      { geo: box, matrix: makePartMatrix(0, 2.86, 0, 0.88, 0.26, 0.04), uvRect: [0.51, 0.02, 0.74, 0.98] },
      { geo: box, matrix: makePartMatrix(0, 2.62, 0, 0.04, 0.26, 0.88), uvRect: [0.51, 0.02, 0.74, 0.98] },
    ],
    false,
  );

  cyl6.dispose();
  cone6.dispose();

  const propMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.62,
    metalness: 0.26,
  });
  const signTex = createRoadSignAtlasTexture(maxAniso);
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    roughness: 0.48,
    metalness: 0.28,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x99d0ee,
    roughness: 0.14,
    metalness: 0.25,
    transparent: true,
    opacity: 0.36,
  });

  return {
    geometries: {
      hydrant: hydrantGeo,
      bollard: bollardGeo,
      bench: benchGeo,
      bin: binGeo,
      shelter: shelterGeo,
      pole: poleGeo,
      fence: fenceGeo,
      signSpeed: signSpeedGeo,
      signOneWay: signOneWayGeo,
      signStreet: signStreetGeo,
    },
    shelterGlassGeo,
    propMat,
    signMat,
    glassMat,
    signTex,
  };
}

const _cwDummy = new THREE.Object3D();
const _cwColor = new THREE.Color();

export class CityWorldSystem {
  private buildingBuckets: THREE.InstancedMesh[][]; // [geoIdx][uniqueMatIdx]
  private trunkMesh: THREE.InstancedMesh;
  private crownMesh: THREE.InstancedMesh;
  private hvacMesh: THREE.InstancedMesh;
  private awningMesh: THREE.InstancedMesh;
  private bladeSignMesh: THREE.InstancedMesh;
  private hvacGeo: THREE.BufferGeometry;
  private awningGeo: THREE.BufferGeometry;
  private bladeSignGeo: THREE.BufferGeometry;
  private hvacMat: THREE.MeshStandardMaterial;
  private awningMat: THREE.MeshStandardMaterial;
  private bladeSignMat: THREE.MeshStandardMaterial;
  private bladeSignTex: THREE.CanvasTexture;
  private parkPatches: THREE.Mesh[] = [];
  private parkMat: THREE.MeshStandardMaterial;
  private curbMat: THREE.MeshStandardMaterial;
  private swMat: THREE.MeshStandardMaterial;
  private curbSet: PbrTextureSet;
  private swSet: PbrTextureSet;
  private grassSet: PbrTextureSet;
  private curbGeo: THREE.BufferGeometry;
  private swGeo: THREE.BufferGeometry;
  private curbMesh: THREE.Mesh;
  private swMesh: THREE.Mesh;
  private curbBuffers: CurbSidewalkBufferTargets;
  private propAssets: StreetPropAssetPack;
  private propMeshes: Record<StreetPropKind, THREE.InstancedMesh>;
  private shelterGlassMesh: THREE.InstancedMesh;
  private activeStreetPropsCalls = 0;
  private activeStreetPropsTris = 0;
  private activeCurbTris = 0;
  private activeSwTris = 0;
  private lastQuality: QualityPreset = 'medium';
  private curbsDirty = true;
  private lastBi = NaN;
  private lastBj = NaN;
  private visible = true;
  private assets: ReturnType<typeof createBuildingAssets>;

  constructor(
    private scene: THREE.Scene,
    assets: ReturnType<typeof createBuildingAssets>,
    maxAniso = 4,
  ) {
    this.assets = assets;
    const maxBuildings = 49 * 4;
    this.buildingBuckets = assets.geometries.map((geo) =>
      assets.uniqueMaterials.map((mat) => {
        const im = new THREE.InstancedMesh(geo, mat, maxBuildings);
        im.frustumCulled = false;
        im.receiveShadow = true;
        im.castShadow = false;
        im.count = 0;
        scene.add(im);
        return im;
      }),
    );

    const maxTrees = 49 * 4;
    this.trunkMesh = new THREE.InstancedMesh(assets.treeTrunkGeo, assets.treeTrunkMat, maxTrees);
    this.trunkMesh.frustumCulled = false;
    this.trunkMesh.count = 0;
    this.crownMesh = new THREE.InstancedMesh(assets.treeCrownGeo, assets.treeCrownMat, maxTrees);
    this.crownMesh.frustumCulled = false;
    this.crownMesh.count = 0;
    scene.add(this.trunkMesh, this.crownMesh);

    const safeAniso = Math.max(1, Math.floor(maxAniso || 4));
    this.grassSet = createGrassPbrSet(safeAniso);
    const dGrass = WORLD_SURFACE_DESCRIPTORS.grass;
    this.parkMat = new THREE.MeshStandardMaterial({
      map: this.grassSet.map,
      normalMap: this.grassSet.normalMap,
      normalScale: new THREE.Vector2(dGrass.normalScale, dGrass.normalScale),
      roughnessMap: this.grassSet.roughnessMap,
      roughness: dGrass.roughness,
      metalness: dGrass.metalness,
      envMapIntensity: dGrass.envMapIntensity,
    });
    for (let i = 0; i < 16; i++) {
      const pk = new THREE.Mesh(new THREE.PlaneGeometry(110, 110, 8, 8).rotateX(-Math.PI / 2), this.parkMat);
      pk.receiveShadow = true;
      pk.visible = false;
      scene.add(pk);
      this.parkPatches.push(pk);
    }

    this.curbSet = createCurbPbrSet(safeAniso);
    this.swSet = createSidewalkPbrSet(safeAniso);
    const dCurb = WORLD_SURFACE_DESCRIPTORS.curb;
    const dSw = WORLD_SURFACE_DESCRIPTORS.sidewalk;
    this.curbMat = new THREE.MeshStandardMaterial({
      map: this.curbSet.map,
      normalMap: this.curbSet.normalMap,
      normalScale: new THREE.Vector2(dCurb.normalScale, dCurb.normalScale),
      roughnessMap: this.curbSet.roughnessMap,
      roughness: dCurb.roughness,
      metalness: dCurb.metalness,
      envMapIntensity: dCurb.envMapIntensity,
      emissive: new THREE.Color(0x161922),
      emissiveIntensity: 0,
    });
    this.swMat = new THREE.MeshStandardMaterial({
      map: this.swSet.map,
      normalMap: this.swSet.normalMap,
      normalScale: new THREE.Vector2(dSw.normalScale, dSw.normalScale),
      roughnessMap: this.swSet.roughnessMap,
      roughness: dSw.roughness,
      metalness: dSw.metalness,
      envMapIntensity: dSw.envMapIntensity,
      emissive: new THREE.Color(0x151822),
      emissiveIntensity: 0,
    });

    // Instanced architectural detail layers: rooftop AC units, storefront awnings, projecting blade signs
    this.hvacGeo = mergeGeometries(
      [
        { geo: SHARED_BOX_GEO, matrix: makePartMatrix(0, 0.14, 0, 3.8, 0.28, 2.6), colorHex: 0x454a52 },
        { geo: SHARED_BOX_GEO, matrix: makePartMatrix(0, 1.0, 0, 3.5, 1.55, 2.3), colorHex: 0x9aa2ab },
        { geo: SHARED_BOX_GEO, matrix: makePartMatrix(-0.7, 1.84, 0, 1.35, 0.18, 1.35), colorHex: 0x2c323b },
        { geo: SHARED_BOX_GEO, matrix: makePartMatrix(0.85, 1.84, 0, 1.35, 0.18, 1.35), colorHex: 0x2c323b },
        { geo: SHARED_BOX_GEO, matrix: makePartMatrix(2.05, 0.85, 0.2, 0.85, 0.72, 0.9), colorHex: 0x7a828c },
      ],
      true,
    );
    this.hvacMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.56,
      metalness: 0.52,
      envMapIntensity: 0.85,
    });
    this.hvacMesh = new THREE.InstancedMesh(this.hvacGeo, this.hvacMat, 420);
    this.hvacMesh.frustumCulled = false;
    this.hvacMesh.count = 0;
    this.hvacMesh.visible = false;

    this.awningGeo = mergeGeometries(
      [
        { geo: SHARED_BOX_GEO, matrix: makePartMatrix(0, 0.18, 1.1, 7.6, 0.14, 2.4, 0.24, 0, 0), colorHex: 0xffffff },
        { geo: SHARED_BOX_GEO, matrix: makePartMatrix(0, -0.26, 2.25, 7.6, 0.42, 0.10), colorHex: 0xf2ece1 },
        { geo: SHARED_BOX_GEO, matrix: makePartMatrix(-3.4, -0.55, 0.95, 0.14, 0.14, 2.1, -0.42, 0, 0), colorHex: 0x2b3038 },
        { geo: SHARED_BOX_GEO, matrix: makePartMatrix(3.4, -0.55, 0.95, 0.14, 0.14, 2.1, -0.42, 0, 0), colorHex: 0x2b3038 },
      ],
      true,
    );
    this.awningMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.82,
      metalness: 0.06,
    });
    this.awningMesh = new THREE.InstancedMesh(this.awningGeo, this.awningMat, 220);
    this.awningMesh.frustumCulled = false;
    this.awningMesh.count = 0;
    this.awningMesh.visible = false;

    this.bladeSignGeo = new THREE.BoxGeometry(0.32, 3.6, 2.2);
    this.bladeSignGeo.translate(0, 0, 1.25);
    this.bladeSignGeo.setAttribute(
      'aSignTile',
      new THREE.InstancedBufferAttribute(new Float32Array(220 * 2), 2),
    );
    this.bladeSignTex = createStorefrontSignAtlas(safeAniso);
    this.bladeSignMat = new THREE.MeshStandardMaterial({
      map: this.bladeSignTex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: this.bladeSignTex,
      emissiveIntensity: 0.12,
      roughness: 0.36,
      metalness: 0.32,
    });
    this.bladeSignMat.customProgramCacheKey = () => 'redline-blade-sign-v1';
    this.bladeSignMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aSignTile;')
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
#ifdef USE_MAP
vMapUv = vMapUv * vec2(0.333333, 0.5) + aSignTile;
#endif
#ifdef USE_EMISSIVEMAP
vEmissiveMapUv = vEmissiveMapUv * vec2(0.333333, 0.5) + aSignTile;
#endif`,
        );
    };
    this.bladeSignMesh = new THREE.InstancedMesh(this.bladeSignGeo, this.bladeSignMat, 220);
    this.bladeSignMesh.frustumCulled = false;
    this.bladeSignMesh.count = 0;
    this.bladeSignMesh.visible = false;
    scene.add(this.hvacMesh, this.awningMesh, this.bladeSignMesh);

    this.curbBuffers = allocateCurbSidewalkBuffers(CURB_EDGE_MAX);
    this.curbGeo = new THREE.BufferGeometry();
    this.curbGeo.setAttribute('position', new THREE.BufferAttribute(this.curbBuffers.curbPos, 3));
    this.curbGeo.setAttribute('normal', new THREE.BufferAttribute(this.curbBuffers.curbNorm, 3));
    this.curbGeo.setAttribute('uv', new THREE.BufferAttribute(this.curbBuffers.curbUv, 2));
    this.curbGeo.setIndex(new THREE.BufferAttribute(this.curbBuffers.curbIdx, 1));
    this.curbGeo.setDrawRange(0, 0);

    this.swGeo = new THREE.BufferGeometry();
    this.swGeo.setAttribute('position', new THREE.BufferAttribute(this.curbBuffers.swPos, 3));
    this.swGeo.setAttribute('normal', new THREE.BufferAttribute(this.curbBuffers.swNorm, 3));
    this.swGeo.setAttribute('uv', new THREE.BufferAttribute(this.curbBuffers.swUv, 2));
    this.swGeo.setIndex(new THREE.BufferAttribute(this.curbBuffers.swIdx, 1));
    this.swGeo.setDrawRange(0, 0);

    this.curbMesh = new THREE.Mesh(this.curbGeo, this.curbMat);
    this.curbMesh.frustumCulled = false;
    this.curbMesh.receiveShadow = true;
    this.swMesh = new THREE.Mesh(this.swGeo, this.swMat);
    this.swMesh.frustumCulled = false;
    this.swMesh.receiveShadow = true;
    scene.add(this.curbMesh, this.swMesh);

    this.propAssets = buildStreetPropAssets(safeAniso);
    const mkPropInst = (kind: StreetPropKind, mat: THREE.Material): THREE.InstancedMesh => {
      const im = new THREE.InstancedMesh(this.propAssets.geometries[kind], mat, STREET_PROP_TRI_LIMITS[kind]);
      im.frustumCulled = false;
      im.count = 0;
      im.visible = false;
      scene.add(im);
      return im;
    };
    this.propMeshes = {
      hydrant: mkPropInst('hydrant', this.propAssets.propMat),
      bollard: mkPropInst('bollard', this.propAssets.propMat),
      bench: mkPropInst('bench', this.propAssets.propMat),
      bin: mkPropInst('bin', this.propAssets.propMat),
      shelter: mkPropInst('shelter', this.propAssets.propMat),
      pole: mkPropInst('pole', this.propAssets.propMat),
      fence: mkPropInst('fence', this.propAssets.propMat),
      signSpeed: mkPropInst('signSpeed', this.propAssets.signMat),
      signOneWay: mkPropInst('signOneWay', this.propAssets.signMat),
      signStreet: mkPropInst('signStreet', this.propAssets.signMat),
    };
    this.shelterGlassMesh = new THREE.InstancedMesh(
      this.propAssets.shelterGlassGeo,
      this.propAssets.glassMat,
      STREET_PROP_TRI_LIMITS.shelter,
    );
    this.shelterGlassMesh.frustumCulled = false;
    this.shelterGlassMesh.count = 0;
    this.shelterGlassMesh.visible = false;
    scene.add(this.shelterGlassMesh);
  }

  public setBuildingCastShadows(enabled: boolean): void {
    for (const row of this.buildingBuckets) {
      for (const im of row) {
        im.castShadow = enabled;
      }
    }
    this.trunkMesh.castShadow = enabled;
    this.crownMesh.castShadow = enabled;
  }

  public setTextureAnisotropy(aniso: number): void {
    const safe = Math.max(1, Math.floor(aniso || 1));
    const apply = (tex: THREE.Texture | null | undefined) => {
      if (tex && tex.anisotropy !== safe) {
        tex.anisotropy = safe;
        tex.needsUpdate = true;
      }
    };
    apply(this.curbSet.map);
    apply(this.curbSet.normalMap);
    apply(this.curbSet.roughnessMap);
    apply(this.swSet.map);
    apply(this.swSet.normalMap);
    apply(this.swSet.roughnessMap);
    apply(this.grassSet.map);
    apply(this.grassSet.normalMap);
    apply(this.grassSet.roughnessMap);
    apply(this.bladeSignTex);
    apply(this.propAssets.signTex);
    for (const mat of this.assets.uniqueMaterials) {
      if (mat instanceof THREE.MeshStandardMaterial) {
        apply(mat.map);
        apply(mat.normalMap);
        apply(mat.roughnessMap);
      }
    }
  }

  public updateAtmosphere(nightFactor: number): void {
    const nf = Math.max(0, Math.min(1, nightFactor));
    this.curbMat.roughness = 0.86 - nf * 0.28;
    this.curbMat.emissiveIntensity = nf * 0.14;
    this.swMat.roughness = 0.90 - nf * 0.30;
    this.swMat.emissiveIntensity = nf * 0.14;
    this.bladeSignMat.emissiveIntensity = 0.12 + nf * 1.15;
  }

  public getCurbSidewalkStats(): { calls: number; tris: number } {
    if (!this.visible || this.lastQuality === 'low') {
      return { calls: 0, tris: 0 };
    }
    const calls = (this.activeCurbTris > 0 ? 1 : 0) + (this.activeSwTris > 0 ? 1 : 0);
    return { calls, tris: this.activeCurbTris + this.activeSwTris };
  }

  public getStreetPropsStats(): { calls: number; tris: number } {
    if (!this.visible) return { calls: 0, tris: 0 };
    return { calls: this.activeStreetPropsCalls, tris: this.activeStreetPropsTris };
  }

  public resetCache(): void {
    this.lastBi = NaN;
    this.lastBj = NaN;
    this.curbsDirty = true;
  }

  public setVisible(vis: boolean): void {
    if (this.visible === vis) return;
    this.visible = vis;
    for (const row of this.buildingBuckets) {
      for (const im of row) im.visible = vis;
    }
    this.trunkMesh.visible = vis;
    this.crownMesh.visible = vis;
    this.curbMesh.visible = vis && this.lastQuality !== 'low';
    this.swMesh.visible = vis && this.lastQuality !== 'low';
    const bd = getBuildingDetailBudget(this.lastQuality);
    this.hvacMesh.visible = vis && bd.showHvac && this.hvacMesh.count > 0;
    this.awningMesh.visible = vis && bd.showAwnings && this.awningMesh.count > 0;
    this.bladeSignMesh.visible = vis && bd.showBladeSigns && this.bladeSignMesh.count > 0;
    for (let i = 0; i < ALL_STREET_PROP_KINDS.length; i++) {
      const im = this.propMeshes[ALL_STREET_PROP_KINDS[i]];
      im.visible = vis && im.count > 0;
    }
    this.shelterGlassMesh.visible = vis && this.shelterGlassMesh.count > 0;
    if (!vis) {
      for (const pk of this.parkPatches) pk.visible = false;
    } else {
      this.resetCache();
    }
  }

  private syncStreetProps(bi: number, bj: number, quality: QualityPreset): void {
    const built = buildStreetPropPlacements(bi, bj, quality, 2, STREET_PROP_MAX_TRIS_MEDIUM);
    const writeCursors: Record<StreetPropKind, number> = {
      hydrant: 0,
      bollard: 0,
      bench: 0,
      bin: 0,
      shelter: 0,
      pole: 0,
      fence: 0,
      signSpeed: 0,
      signOneWay: 0,
      signStreet: 0,
    };

    for (let i = 0; i < built.placements.length; i++) {
      const p = built.placements[i];
      const idx = writeCursors[p.kind];
      const im = this.propMeshes[p.kind];
      if (idx >= STREET_PROP_TRI_LIMITS[p.kind]) continue;
      _cwDummy.position.set(p.x, p.y, p.z);
      _cwDummy.rotation.set(0, p.yaw, 0);
      _cwDummy.scale.set(p.scale, p.scale, p.scale);
      _cwDummy.updateMatrix();
      im.setMatrixAt(idx, _cwDummy.matrix);
      if (p.kind === 'shelter') {
        this.shelterGlassMesh.setMatrixAt(idx, _cwDummy.matrix);
      }
      writeCursors[p.kind] = idx + 1;
    }

    let calls = 0;
    let tris = 0;
    for (let i = 0; i < ALL_STREET_PROP_KINDS.length; i++) {
      const k = ALL_STREET_PROP_KINDS[i];
      const im = this.propMeshes[k];
      const cnt = writeCursors[k];
      im.count = cnt;
      im.visible = this.visible && cnt > 0;
      if (cnt > 0) {
        im.instanceMatrix.needsUpdate = true;
        const geoTris = im.geometry.index ? Math.round(im.geometry.index.count / 3) : 0;
        tris += cnt * geoTris;
        calls += 1;
      }
    }
    const shCnt = writeCursors.shelter;
    this.shelterGlassMesh.count = shCnt;
    this.shelterGlassMesh.visible = this.visible && shCnt > 0;
    if (shCnt > 0) {
      this.shelterGlassMesh.instanceMatrix.needsUpdate = true;
      const glassTris = this.shelterGlassMesh.geometry.index
        ? Math.round(this.shelterGlassMesh.geometry.index.count / 3)
        : 0;
      tris += shCnt * glassTris;
      calls += 1;
    }

    this.activeStreetPropsCalls = calls;
    this.activeStreetPropsTris = tris;
  }

  public sync(px: number, pz: number, visible: boolean, quality: QualityPreset = 'medium'): void {
    const qualityChanged = this.lastQuality !== quality;
    this.lastQuality = quality;
    this.setVisible(visible);
    if (!visible) return;

    const show3dCurbs = quality !== 'low';
    this.curbMesh.visible = show3dCurbs;
    this.swMesh.visible = show3dCurbs;

    const bi = Math.floor(px / BLOCK_SIZE);
    const bj = Math.floor(pz / BLOCK_SIZE);
    const cellChanged = bi !== this.lastBi || bj !== this.lastBj;
    if (!cellChanged && !qualityChanged && !(show3dCurbs && this.curbsDirty)) return;

    if (show3dCurbs && (cellChanged || this.curbsDirty)) {
      const stats = buildCurbSidewalkRegionBuffers(bi, bj, this.curbBuffers, CURB_EDGE_MAX, 3);
      (this.curbGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (this.curbGeo.attributes.normal as THREE.BufferAttribute).needsUpdate = true;
      (this.curbGeo.attributes.uv as THREE.BufferAttribute).needsUpdate = true;
      if (this.curbGeo.index) this.curbGeo.index.needsUpdate = true;
      this.curbGeo.setDrawRange(0, stats.curbIndexCount);

      (this.swGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (this.swGeo.attributes.normal as THREE.BufferAttribute).needsUpdate = true;
      (this.swGeo.attributes.uv as THREE.BufferAttribute).needsUpdate = true;
      if (this.swGeo.index) this.swGeo.index.needsUpdate = true;
      this.swGeo.setDrawRange(0, stats.swIndexCount);

      this.activeCurbTris = Math.floor(stats.curbIndexCount / 3);
      this.activeSwTris = Math.floor(stats.swIndexCount / 3);
      this.curbsDirty = false;
    }

    if (cellChanged || qualityChanged) {
      this.syncStreetProps(bi, bj, quality);
    }

    if (!cellChanged) return;
    this.lastBi = bi;
    this.lastBj = bj;

    const bucketCounts: number[][] = this.assets.geometries.map(() =>
      new Array(this.assets.uniqueMaterials.length).fill(0),
    );
    let treeCount = 0;
    let hvacCount = 0;
    let awningCount = 0;
    let signCount = 0;
    let parkUsed = 0;
    const awningPalette = [0x8c2f32, 0x1f524c, 0x2c4266, 0x996528, 0x5c364c, 0x3b4836];
    const signTileAttr = this.bladeSignGeo.attributes.aSignTile as THREE.InstancedBufferAttribute;
    const buildingDims: ReadonlyArray<[number, number]> = [
      [46, 40],
      [42, 42],
      [36, 38],
      [34, 34],
    ];
    const detailBudget = getBuildingDetailBudget(quality);

    for (let a = -3; a <= 3; a++) {
      for (let b = -3; b <= 3; b++) {
        const i = bi + a;
        const j = bj + b;
        const dd = districtAt(i, j);
        if (dd >= 6) continue;

        const cx = (i + 0.5) * BLOCK_SIZE;
        const cz = (j + 0.5) * BLOCK_SIZE;
        const gb = buildingGroundHeight(cx, cz);
        const nearLandmark = LANDMARKS.some((lm) => Math.hypot(cx - lm.x, cz - lm.z) < lm.radius * 0.82);

        // Trees (identical placement + landmark/WORLD_PLACES exclusions)
        if (!nearLandmark && dd !== 2 && dd !== 5 && !(i === 0 && j === 0)) {
          const corners: ReadonlyArray<[number, number]> = [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ];
          for (let idx = 0; idx < corners.length; idx++) {
            const [sx, sz] = corners[idx];
            const txWorld = cx + sx * 51;
            const tzWorld = cz + sz * 51;
            const treeNearPlace = WORLD_PLACES.some(
              (wp) => Math.hypot(txWorld - (wp.x + 25), tzWorld - (wp.z - 25)) < 26,
            );
            if (treeNearPlace || treeCount >= 196) continue;
            const ty = groundHeight(txWorld, tzWorld);
            const tScale = 0.90 + hash2d(i * 43 + j * 19 + idx * 11) * 0.22;
            const yaw = hash2d(i * 17 + j * 29 + idx * 5) * Math.PI * 2;

            _cwDummy.position.set(txWorld, ty, tzWorld);
            _cwDummy.rotation.set(0, yaw, 0);
            _cwDummy.scale.set(tScale, tScale, tScale);
            _cwDummy.updateMatrix();
            this.trunkMesh.setMatrixAt(treeCount, _cwDummy.matrix);
            this.crownMesh.setMatrixAt(treeCount, _cwDummy.matrix);

            const colHex =
              this.assets.treeLeafColors[((i * 7 + j * 13 + idx) % 3 + 3) % 3];
            _cwColor.setHex(colHex);
            this.crownMesh.setColorAt(treeCount, _cwColor);
            treeCount++;
          }
        }

        // Park grass patches
        if (dd === 4 && !nearLandmark && parkUsed < this.parkPatches.length) {
          const pk = this.parkPatches[parkUsed++];
          pk.position.set(cx, gb, cz);
          pk.visible = true;
          const pg = pk.geometry.attributes.position as THREE.BufferAttribute;
          for (let n = 0; n < pg.count; n++) {
            pg.setY(n, groundHeight(cx + pg.getX(n), cz + pg.getZ(n)) - gb + 0.2);
          }
          pg.needsUpdate = true;
          pk.geometry.computeVertexNormals();
        }

        // Buildings (identical lot placement, geometry, scale, material rules)
        if (dd === 4 || nearLandmark || (i === 0 && j === 0)) continue;
        for (let q = 0; q < 4; q++) {
          const r = hash2d(i * 31 + j * 17 + q * 7);
          const s = 0.8 + hash2d(i * 13 + j * 5 + q) * 0.22;
          let k = (r * 4) | 0;
          let sy = 1;
          let sx = s;
          let visibleLot = true;
          let matIdx = dd;

          if (dd === 0) {
            k = r < 0.28 ? 0 : r < 0.58 ? 1 : r < 0.85 ? 2 : 3;
            sy = 0.82 + hash2d(i + j * 3 + q) * 0.42;
            if (hash2d(i * 19 + j * 11 + q) < 0.3) visibleLot = false;
            matIdx = k >= 2 ? 0 : (i + j + q) % 2 === 0 ? 1 : 3;
          } else if (dd === 1) {
            k = r < 0.38 ? 0 : r < 0.84 ? 1 : 2;
            sy = 0.78 + hash2d(i * 7 + j * 13 + q) * 0.35;
            if (hash2d(i * 17 + j * 23 + q) < 0.24) visibleLot = false;
            matIdx = (i + q) % 3 === 0 ? 3 : 1;
          } else if (dd === 2) {
            k = 0;
            sy = 0.68 + r * 0.35;
            sx = 0.9;
            matIdx = 2;
          } else if (dd === 5) {
            k = 0;
            sy = 0.42 + r * 0.28;
            sx = 0.62;
            matIdx = 2;
          } else if (dd === 3) {
            k = 0;
            sy = 0.36;
            sx = 0.44;
            matIdx = 3;
          }

          if (!visibleLot) continue;
          if (dd === 3 && hash2d(i * 7 + j * 3 + q) <= 0.25) continue;

          const bxBase = cx + (q % 2 ? 30 : -30);
          const bzBase = cz + (q > 1 ? 30 : -30);
          const nearWorldPlace = WORLD_PLACES.some(
            (wp) => Math.hypot(bxBase - (wp.x + 25), bzBase - (wp.z - 25)) < 38,
          );
          if (nearWorldPlace) continue;

          const uMatIdx = this.assets.materialToUniqueIdx[matIdx] ?? 0;
          const im = this.buildingBuckets[k]?.[uMatIdx];
          if (!im) continue;
          const slot = bucketCounts[k][uMatIdx];
          if (slot >= 196) continue;

          const ox = bxBase + (dd === 3 ? (hash2d(q + i * 3) * 2 - 1) * 14 : 0);
          const oz = bzBase + (dd === 3 ? (hash2d(q + j * 3) * 2 - 1) * 14 : 0);
          const bH = this.assets.heights[k] * sy;
          const oy = gb + bH / 2;

          _cwDummy.position.set(ox, oy, oz);
          _cwDummy.rotation.set(0, 0, 0);
          _cwDummy.scale.set(sx, sy, sx);
          _cwDummy.updateMatrix();
          im.setMatrixAt(slot, _cwDummy.matrix);

          // Per-instance facade tint variation so neighboring buildings don't look identical
          const tintH = hash2d(i * 53 + j * 29 + q * 13);
          const tintV = 0.86 + tintH * 0.24;
          const warmShift = (hash2d(i * 17 + j * 41 + q * 3) - 0.5) * 0.08;
          _cwColor.setRGB(
            Math.min(1.12, tintV + warmShift),
            tintV,
            Math.min(1.12, tintV - warmShift),
          );
          im.setColorAt(slot, _cwColor);
          bucketCounts[k][uMatIdx] = slot + 1;

          // Architectural detail props (nearer ring <= 2 blocks keeps draw/tri footprint lean)
          if (Math.abs(a) <= 2 && Math.abs(b) <= 2) {
            const roofY = gb + bH;
            const bW = buildingDims[k][0] * sx;
            const bD = buildingDims[k][1] * sx;

            // Rooftop AC / HVAC units (1-2 per flat-roofed commercial/industrial building)
            if (detailBudget.showHvac && dd !== 3 && hvacCount < 418) {
              const units = k >= 2 ? 2 : 1;
              for (let u = 0; u < units; u++) {
                const ux = ox + (hash2d(i * 7 + j * 13 + q * 5 + u * 19) - 0.5) * bW * 0.52;
                const uz = oz + (hash2d(i * 11 + j * 19 + q * 7 + u * 23) - 0.5) * bD * 0.52;
                const uScale = 0.85 + hash2d(i * 3 + j * 17 + u * 11) * 0.65;
                _cwDummy.position.set(ux, roofY, uz);
                _cwDummy.rotation.set(0, u * Math.PI * 0.5 + (q % 2) * Math.PI * 0.5, 0);
                _cwDummy.scale.set(uScale, uScale, uScale);
                _cwDummy.updateMatrix();
                this.hvacMesh.setMatrixAt(hvacCount++, _cwDummy.matrix);
              }
            }

            // Road-facing awnings & projecting storefront blade signs (Downtown / Midtown)
            if ((dd === 0 || dd === 1) && bH >= 12) {
              const faceZ = q > 1 ? 1 : -1;
              const faceX = q % 2 ? 1 : -1;
              const useZ = hash2d(i * 23 + j * 11 + q * 31) > 0.45;
              const wallX = useZ ? ox : ox + faceX * (bW * 0.5);
              const wallZ = useZ ? oz + faceZ * (bD * 0.5) : oz;
              const yaw = useZ ? (faceZ > 0 ? 0 : Math.PI) : faceX > 0 ? Math.PI / 2 : -Math.PI / 2;

              if (detailBudget.showAwnings && awningCount < 220) {
                _cwDummy.position.set(wallX, gb + 4.4, wallZ);
                _cwDummy.rotation.set(0, yaw, 0);
                _cwDummy.scale.set(1.0, 1.0, 1.0);
                _cwDummy.updateMatrix();
                this.awningMesh.setMatrixAt(awningCount, _cwDummy.matrix);
                _cwColor.setHex(awningPalette[Math.abs(i * 5 + j * 3 + q) % awningPalette.length]);
                this.awningMesh.setColorAt(awningCount, _cwColor);
                awningCount++;
              }

              if (detailBudget.showBladeSigns && signCount < 220 && hash2d(i * 19 + j * 37 + q * 7) > 0.28) {
                const offAlong = (hash2d(i * 29 + j * 7 + q * 3) > 0.5 ? 1 : -1) * (useZ ? bW * 0.34 : bD * 0.34);
                _cwDummy.position.set(
                  useZ ? wallX + offAlong : wallX,
                  gb + 7.2 + (q % 2) * 1.4,
                  useZ ? wallZ : wallZ + offAlong,
                );
                _cwDummy.rotation.set(0, yaw, 0);
                _cwDummy.scale.set(1, 1, 1);
                _cwDummy.updateMatrix();
                this.bladeSignMesh.setMatrixAt(signCount, _cwDummy.matrix);
                const sIdx = Math.abs(i * 13 + j * 7 + q * 5) % 6;
                signTileAttr.setXY(signCount, (sIdx % 3) / 3, Math.floor(sIdx / 3) * 0.5);
                signCount++;
              }
            }
          }
        }
      }
    }

    for (let k = 0; k < this.buildingBuckets.length; k++) {
      for (let m = 0; m < this.buildingBuckets[k].length; m++) {
        const im = this.buildingBuckets[k][m];
        im.count = bucketCounts[k][m];
        if (im.count > 0) {
          im.instanceMatrix.needsUpdate = true;
          if (im.instanceColor) im.instanceColor.needsUpdate = true;
        }
      }
    }

    this.hvacMesh.count = detailBudget.showHvac ? hvacCount : 0;
    this.hvacMesh.visible = this.visible && this.hvacMesh.count > 0;
    if (this.hvacMesh.count > 0) this.hvacMesh.instanceMatrix.needsUpdate = true;

    this.awningMesh.count = detailBudget.showAwnings ? awningCount : 0;
    this.awningMesh.visible = this.visible && this.awningMesh.count > 0;
    if (this.awningMesh.count > 0) {
      this.awningMesh.instanceMatrix.needsUpdate = true;
      if (this.awningMesh.instanceColor) this.awningMesh.instanceColor.needsUpdate = true;
    }

    this.bladeSignMesh.count = detailBudget.showBladeSigns ? signCount : 0;
    this.bladeSignMesh.visible = this.visible && this.bladeSignMesh.count > 0;
    if (this.bladeSignMesh.count > 0) {
      this.bladeSignMesh.instanceMatrix.needsUpdate = true;
      signTileAttr.needsUpdate = true;
    }

    this.trunkMesh.count = treeCount;
    this.crownMesh.count = treeCount;
    if (treeCount > 0) {
      this.trunkMesh.instanceMatrix.needsUpdate = true;
      this.crownMesh.instanceMatrix.needsUpdate = true;
      if (this.crownMesh.instanceColor) this.crownMesh.instanceColor.needsUpdate = true;
    }

    for (let p = parkUsed; p < this.parkPatches.length; p++) {
      this.parkPatches[p].visible = false;
    }
  }

  public dispose(): void {
    for (const row of this.buildingBuckets) {
      for (const im of row) this.scene.remove(im);
    }
    this.scene.remove(this.trunkMesh, this.crownMesh);
    this.scene.remove(this.curbMesh, this.swMesh);
    this.scene.remove(this.hvacMesh, this.awningMesh, this.bladeSignMesh);
    this.hvacGeo.dispose();
    this.awningGeo.dispose();
    this.bladeSignGeo.dispose();
    this.hvacMat.dispose();
    this.awningMat.dispose();
    this.bladeSignMat.dispose();
    this.bladeSignTex.dispose();
    for (let i = 0; i < ALL_STREET_PROP_KINDS.length; i++) {
      const k = ALL_STREET_PROP_KINDS[i];
      this.scene.remove(this.propMeshes[k]);
      this.propAssets.geometries[k].dispose();
    }
    this.scene.remove(this.shelterGlassMesh);
    this.propAssets.shelterGlassGeo.dispose();
    this.propAssets.propMat.dispose();
    this.propAssets.signMat.dispose();
    this.propAssets.glassMat.dispose();
    this.propAssets.signTex.dispose();
    this.curbGeo.dispose();
    this.swGeo.dispose();
    this.curbSet.dispose();
    this.swSet.dispose();
    this.grassSet.dispose();
    for (const fs of this.assets.facadeSets) fs.dispose();
    this.curbMat.dispose();
    this.swMat.dispose();
    for (const pk of this.parkPatches) {
      this.scene.remove(pk);
      pk.geometry.dispose();
    }
    this.parkMat.dispose();
  }
}

export function createPursuitBreakerMesh(glowTex: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x3b404d, metalness: 0.6, roughness: 0.4 });
  const hazardMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const legMat = new THREE.MeshStandardMaterial({ color: 0x22252d, metalness: 0.5, roughness: 0.5 });

  // Twin steel gantry legs + illuminated Rockport water tower / fuel canopy sign
  for (const sx of [-4.5, 4.5]) {
    const leg = new THREE.Mesh(SHARED_BOX_GEO, legMat);
    leg.scale.set(0.65, 8.5, 0.65);
    leg.position.set(sx, 4.25, 0);
    g.add(leg);
  }
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 4.2, 14), steelMat);
  tank.position.set(0, 10.6, 0);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(3.32, 3.32, 1.1, 14), hazardMat);
  ring.position.set(0, 10.6, 0);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(3.5, 2.2, 14), steelMat);
  cone.position.set(0, 13.7, 0);
  const glow = makeGlowSprite(glowTex, 0xff9a3c, 12);
  glow.position.set(0, 9.5, 0);
  g.add(tank, ring, cone, glow);
  return g;
}

export function createHighwayGantries(scene: THREE.Scene): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x525866, metalness: 0.65, roughness: 0.4 });
  const signMat = new THREE.MeshBasicMaterial({ color: 0x165e3a });
  const borderMat = new THREE.MeshBasicMaterial({ color: 0xe6e4dc });
  const spots: Array<[number, number, boolean]> = [
    [0, 280, false],
    [0, -280, false],
    [280, 0, true],
    [-280, 0, true],
    [0, 840, false],
  ];
  for (const [x, z, rotY] of spots) {
    const gt = new THREE.Group();
    for (const s of [-13.5, 13.5]) {
      const post = new THREE.Mesh(SHARED_BOX_GEO, steelMat);
      post.scale.set(0.55, 8.8, 0.55);
      post.position.set(s, 4.4, 0);
      gt.add(post);
    }
    const truss = new THREE.Mesh(SHARED_BOX_GEO, steelMat);
    truss.scale.set(27.6, 0.6, 0.55);
    truss.position.set(0, 8.6, 0);
    const board = new THREE.Mesh(SHARED_BOX_GEO, signMat);
    board.scale.set(13, 2.8, 0.25);
    board.position.set(0, 8.6, 0);
    const trim = new THREE.Mesh(SHARED_BOX_GEO, borderMat);
    trim.scale.set(12.2, 0.24, 0.3);
    trim.position.set(0, 8.0, 0);
    gt.add(truss, board, trim);
    gt.position.set(x, 0, z);
    if (rotY) gt.rotation.y = Math.PI / 2;
    g.add(gt);
  }
  scene.add(g);
  return g;
}

export function createRaceBarrierPool(scene: THREE.Scene): THREE.Group[] {
  const barriers: THREE.Group[] = [];
  const barMat = new THREE.MeshBasicMaterial({
    color: 0xff8a1a,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });
  const postMat = new THREE.MeshBasicMaterial({ color: 0x22242c });
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group();
    const wall = new THREE.Mesh(SHARED_BOX_GEO, barMat);
    wall.scale.set(22, 2.6, 0.25);
    wall.position.y = 1.6;
    for (const sx of [-10.5, 10.5]) {
      const p = new THREE.Mesh(SHARED_BOX_GEO, postMat);
      p.scale.set(0.45, 3.2, 0.45);
      p.position.set(sx, 1.6, 0);
      g.add(p);
    }
    g.add(wall);
    g.visible = false;
    scene.add(g);
    barriers.push(g);
  }
  return barriers;
}

/**
 * Elevated Two-Level Skyway ("The Halo Express") deck, guardrails, support pylons & 6 ramps.
 */
export function createSkywayNetwork(scene: THREE.Scene, glowTex: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const deckMat = new THREE.MeshBasicMaterial({ color: 0x202330 });
  const railMat = new THREE.MeshBasicMaterial({ color: 0x7a8398 });
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0x9aa4b2 });
  const pillarMat = new THREE.MeshBasicMaterial({ color: 0x161822 });

  const spanX = SKYWAY_EAST_X - SKYWAY_WEST_X;
  const spanZ = SKYWAY_NORTH_Z - SKYWAY_SOUTH_Z;
  const deckW = 24;

  const addRibbon = (cx: number, cz: number, lenX: number, lenZ: number, alongX: boolean) => {
    addPart(g, lenX, 0.7, lenZ, cx, SKYWAY_Y - 0.35, cz, deckMat);
    addPart(g, alongX ? lenX : 0.4, 0.04, alongX ? 0.4 : lenZ, cx, SKYWAY_Y + 0.03, cz, stripeMat);
    for (const s of [-deckW / 2 + 0.35, deckW / 2 - 0.35]) {
      addPart(
        g,
        alongX ? lenX : 0.5,
        1.1,
        alongX ? 0.5 : lenZ,
        alongX ? cx : cx + s,
        SKYWAY_Y + 0.55,
        alongX ? cz + s : cz,
        railMat,
      );
    }
    const count = Math.floor((alongX ? lenX : lenZ) / 280);
    for (let i = 0; i <= count; i++) {
      const p = -((alongX ? lenX : lenZ) / 2) + i * 280;
      const px = alongX ? cx + p : cx;
      const pz = alongX ? cz : cz + p;
      // Offset support columns cleanly to the outer sidewalk shoulders so Level 0 traffic flows clear
      addPart(g, 1.8, SKYWAY_Y + 2, 1.8, px + (alongX ? 0 : 12.2), SKYWAY_Y / 2 - 1, pz + (alongX ? 12.2 : 0), pillarMat);
      addPart(g, 1.8, SKYWAY_Y + 2, 1.8, px - (alongX ? 0 : 12.2), SKYWAY_Y / 2 - 1, pz - (alongX ? 12.2 : 0), pillarMat);
      if (i % 2 === 0) {
        const gl = makeGlowSprite(glowTex, 0xffbe6b, 7.5);
        gl.position.set(px, SKYWAY_Y + 4.5, pz);
        g.add(gl);
      }
    }
  };

  addRibbon(SKYWAY_WEST_X, (SKYWAY_SOUTH_Z + SKYWAY_NORTH_Z) / 2, deckW, spanZ + deckW, false);
  addRibbon(SKYWAY_EAST_X, (SKYWAY_SOUTH_Z + SKYWAY_NORTH_Z) / 2, deckW, spanZ + deckW, false);
  addRibbon(0, SKYWAY_SOUTH_Z, spanX + deckW, deckW, true);
  addRibbon(0, SKYWAY_NORTH_Z, spanX + deckW, deckW, true);

  // 6 On/Off Ramps connecting Ground Level 0 smoothly to SKYWAY_Y Level 1
  for (const r of SKYWAY_RAMPS) {
    const midX = r.axis === 'x' ? r.x + r.dir * (r.length / 2) : r.x;
    const midZ = r.axis === 'z' ? r.z + r.dir * (r.length / 2) : r.z;
    const rampLen = Math.hypot(r.length, SKYWAY_Y);
    const pitch = Math.atan2(SKYWAY_Y, r.length);
    const rm = new THREE.Mesh(SHARED_BOX_GEO, deckMat);
    rm.scale.set(r.axis === 'z' ? deckW : rampLen, 0.55, r.axis === 'z' ? rampLen : deckW);
    rm.position.set(midX, SKYWAY_Y / 2 - 0.15, midZ);
    if (r.axis === 'z') rm.rotation.x = r.dir > 0 ? -pitch : pitch;
    else rm.rotation.z = r.dir > 0 ? pitch : -pitch;
    g.add(rm);
  }

  scene.add(g);
  return g;
}

/**
 * Harbor Expressway Tunnel along x = -1400, z = 1080..1720.
 */
export function createHarborTunnel(scene: THREE.Scene, glowTex: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const concMat = new THREE.MeshBasicMaterial({ color: 0x1a1d28 });
  const portalMat = new THREE.MeshBasicMaterial({ color: 0xff7a1a });
  const len = TUNNEL_SPEC.zMax - TUNNEL_SPEC.zMin;
  const midZ = (TUNNEL_SPEC.zMin + TUNNEL_SPEC.zMax) / 2;
  const hw = TUNNEL_SPEC.halfWidth;
  const h = TUNNEL_SPEC.height;

  // Tunnel walls & roof
  addPart(g, 1.6, h, len, TUNNEL_SPEC.x - hw - 0.8, h / 2 - 0.2, midZ, concMat);
  addPart(g, 1.6, h, len, TUNNEL_SPEC.x + hw + 0.8, h / 2 - 0.2, midZ, concMat);
  addPart(g, hw * 2 + 3.2, 1.2, len, TUNNEL_SPEC.x, h + 0.4, midZ, concMat);

  for (const pz of [TUNNEL_SPEC.zMin, TUNNEL_SPEC.zMax]) {
    addPart(g, hw * 2 + 4, 1.1, 1.5, TUNNEL_SPEC.x, h + 0.8, pz, portalMat);
  }

  for (let z = TUNNEL_SPEC.zMin + 40; z < TUNNEL_SPEC.zMax; z += 75) {
    const gl = makeGlowSprite(glowTex, 0xffd08a, 10);
    gl.position.set(TUNNEL_SPEC.x, h - 0.6, z);
    g.add(gl);
  }

  scene.add(g);
  return g;
}

/**
 * Stunt Jump Ramps & Vertical Stunt Loops across Port Vance.
 */
export function createStuntStructures(scene: THREE.Scene, glowTex: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const rampMat = new THREE.MeshBasicMaterial({ color: 0xff7a1a });
  const frameMat = new THREE.MeshBasicMaterial({ color: 0x1b1d28 });

  for (const r of STUNT_RAMPS) {
    const midX = r.axis === 'x' ? r.x + r.dir * (r.length / 2) : r.x;
    const midZ = r.axis === 'z' ? r.z + r.dir * (r.length / 2) : r.z;
    const pitch = Math.atan2(r.height, r.length);
    const len = Math.hypot(r.length, r.height);
    const deck = new THREE.Mesh(SHARED_BOX_GEO, rampMat);
    deck.scale.set(r.axis === 'z' ? 14 : len, 0.45, r.axis === 'z' ? len : 14);
    deck.position.set(midX, r.height / 2, midZ);
    if (r.axis === 'z') deck.rotation.x = r.dir > 0 ? -pitch : pitch;
    else deck.rotation.z = r.dir > 0 ? pitch : -pitch;
    g.add(deck);
    const endX = r.axis === 'x' ? r.x + r.dir * r.length : r.x;
    const endZ = r.axis === 'z' ? r.z + r.dir * r.length : r.z;
    addPart(g, 14, r.height, 2.2, endX, r.height / 2, endZ, frameMat);
    const gl = makeGlowSprite(glowTex, 0xffd08a, 11);
    gl.position.set(endX, r.height + 2.5, endZ);
    g.add(gl);
  }

  scene.add(g);
  return g;
}

/**
 * Port Vance Iconic Landmarks: Airport, Municipal Stadium, and University Campus.
 */
export function createLandmarks(scene: THREE.Scene, glowTex: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const tarmacMat = new THREE.MeshBasicMaterial({ color: 0x1e2029 });
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xe8e2d6 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x262936, metalness: 0.6, roughness: 0.4 });
  const brickMat = new THREE.MeshBasicMaterial({ color: 0x5c2b26 });
  const grassMat = new THREE.MeshBasicMaterial({ color: 0x2a6939 });

  // 1. Port Vance International Airport (-1820, -420)
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(500, 660).rotateX(-Math.PI / 2), tarmacMat);
  pad.position.set(-1780, 0.08, -420);
  g.add(pad);
  for (const rx of [-1840, -1720]) {
    for (let z = -700; z <= -140; z += 44) {
      addPart(g, 2.2, 0.04, 20, rx, 0.11, z, stripeMat);
    }
  }
  // ATC Control Tower (-1960, -600)
  addPart(g, 14, 34, 14, -1960, 17, -600, steelMat);
  addPart(g, 22, 6, 22, -1960, 36, -600, new THREE.MeshBasicMaterial({ color: 0x7fe6ff }));
  const atcGlow = makeGlowSprite(glowTex, 0xff2a3d, 16);
  atcGlow.position.set(-1960, 42, -600);
  g.add(atcGlow);
  // Main Hangar (-1620, -620)
  addPart(g, 68, 22, 42, -1620, 11, -620, steelMat);
  addPart(g, 69, 2, 43, -1620, 22.5, -620, new THREE.MeshBasicMaterial({ color: 0xff7a1a }));

  // 2. Redline Municipal Stadium (1540, -280)
  const bowl = new THREE.Mesh(
    new THREE.CylinderGeometry(96, 86, 36, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x2c3044, side: THREE.DoubleSide }),
  );
  bowl.position.set(1540, 18, -280);
  const rim = new THREE.Mesh(
    new THREE.RingGeometry(82, 102, 24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xff7a1a, side: THREE.DoubleSide }),
  );
  rim.position.set(1540, 36, -280);
  const turf = new THREE.Mesh(new THREE.CircleGeometry(78, 24).rotateX(-Math.PI / 2), grassMat);
  turf.position.set(1540, 0.2, -280);
  g.add(bowl, rim, turf);
  for (const [fx, fz] of [
    [-76, -76],
    [76, -76],
    [-76, 76],
    [76, 76],
  ] as const) {
    addPart(g, 3, 46, 3, 1540 + fx, 23, -280 + fz, steelMat);
    const fg = makeGlowSprite(glowTex, 0xfff2d0, 24);
    fg.position.set(1540 + fx, 48, -280 + fz);
    g.add(fg);
  }

  // 3. Port Vance University (-1540, -1680)
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(280, 280).rotateX(-Math.PI / 2), grassMat);
  quad.position.set(-1540, 0.12, -1680);
  g.add(quad);
  addPart(g, 64, 20, 44, -1540, 10, -1680, brickMat);
  addPart(g, 14, 48, 14, -1540, 32, -1680, brickMat);
  const clockGlow = makeGlowSprite(glowTex, 0xffd08a, 16);
  clockGlow.position.set(-1540, 50, -1680);
  g.add(clockGlow);

  scene.add(g);
  return g;
}

export interface TrafficSignalNode {
  group: THREE.Group;
  nsR: THREE.MeshBasicMaterial;
  nsY: THREE.MeshBasicMaterial;
  nsG: THREE.MeshBasicMaterial;
  ewR: THREE.MeshBasicMaterial;
  ewY: THREE.MeshBasicMaterial;
  ewG: THREE.MeshBasicMaterial;
  nsGlow: THREE.Sprite;
  ewGlow: THREE.Sprite;
}

export function createTrafficSignalPool(scene: THREE.Scene, glowTex: THREE.Texture): TrafficSignalNode[] {
  const nodes: TrafficSignalNode[] = [];
  const poleMat = new THREE.MeshBasicMaterial({ color: 0x161822 });
  const housingMat = new THREE.MeshBasicMaterial({ color: 0x1e2027 });
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group();
    addPart(g, 0.35, 6.4, 0.35, 13.5, 3.2, 13.5, poleMat);
    addPart(g, 5.8, 0.3, 0.3, 10.8, 6.0, 13.5, poleMat);
    addPart(g, 0.3, 0.3, 5.8, 13.5, 6.0, 10.8, poleMat);
    addPart(g, 0.85, 2.05, 0.65, 9.6, 5.3, 13.5, housingMat);
    addPart(g, 0.65, 2.05, 0.85, 13.5, 5.3, 9.6, housingMat);

    const nsR = new THREE.MeshBasicMaterial({ color: 0x26080b });
    const nsY = new THREE.MeshBasicMaterial({ color: 0x261e08 });
    const nsG = new THREE.MeshBasicMaterial({ color: 0x072613 });
    const ewR = new THREE.MeshBasicMaterial({ color: 0x26080b });
    const ewY = new THREE.MeshBasicMaterial({ color: 0x261e08 });
    const ewG = new THREE.MeshBasicMaterial({ color: 0x072613 });

    addPart(g, 0.44, 0.44, 0.72, 9.6, 5.88, 13.5, nsR);
    addPart(g, 0.44, 0.44, 0.72, 9.6, 5.3, 13.5, nsY);
    addPart(g, 0.44, 0.44, 0.72, 9.6, 4.72, 13.5, nsG);

    addPart(g, 0.72, 0.44, 0.44, 13.5, 5.88, 9.6, ewR);
    addPart(g, 0.72, 0.44, 0.44, 13.5, 5.3, 9.6, ewY);
    addPart(g, 0.72, 0.44, 0.44, 13.5, 4.72, 9.6, ewG);

    const nsGlow = makeGlowSprite(glowTex, 0x29d464, 2.8);
    nsGlow.position.set(9.6, 5.3, 13.5);
    const ewGlow = makeGlowSprite(glowTex, 0xff2a3d, 2.8);
    ewGlow.position.set(13.5, 5.3, 9.6);
    g.add(nsGlow, ewGlow);

    g.visible = false;
    scene.add(g);
    nodes.push({ group: g, nsR, nsY, nsG, ewR, ewY, ewG, nsGlow, ewGlow });
  }
  return nodes;
}

function applySignalHead(
  state: SignalColor,
  rMat: THREE.MeshBasicMaterial,
  yMat: THREE.MeshBasicMaterial,
  gMat: THREE.MeshBasicMaterial,
  glow: THREE.Sprite,
  yRed: number,
  yYellow: number,
  yGreen: number,
): void {
  rMat.color.setHex(state === 'red' ? 0xff2a3d : 0x26080b);
  yMat.color.setHex(state === 'yellow' ? 0xffd040 : 0x261e08);
  gMat.color.setHex(state === 'green' ? 0x29d464 : 0x072613);
  glow.position.y = state === 'red' ? yRed : state === 'yellow' ? yYellow : yGreen;
  glow.material.color.setHex(state === 'red' ? 0xff2a3d : state === 'yellow' ? 0xffd040 : 0x29d464);
}

export function updateTrafficSignalPool(
  nodes: TrafficSignalNode[],
  px: number,
  pz: number,
  timeSec: number,
  visible: boolean,
  getGroundY: (x: number, z: number) => number,
): void {
  const bi = Math.round(px / BLOCK_SIZE);
  const bj = Math.round(pz / BLOCK_SIZE);
  let idx = 0;
  for (let a = -1; a <= 1; a++) {
    for (let b = -1; b <= 1; b++) {
      const node = nodes[idx++];
      if (!node) continue;
      if (!visible) {
        node.group.visible = false;
        continue;
      }
      const gi = bi + a;
      const gj = bj + b;
      const ns = getTrafficSignalAt(gi, gj, timeSec, 0);
      const ew = getTrafficSignalAt(gi, gj, timeSec, 1);
      if (ns === 'none' || ew === 'none') {
        node.group.visible = false;
        continue;
      }
      const x = gi * BLOCK_SIZE;
      const z = gj * BLOCK_SIZE;
      node.group.visible = true;
      node.group.position.set(x, getGroundY(x, z), z);
      applySignalHead(ns, node.nsR, node.nsY, node.nsG, node.nsGlow, 5.88, 5.3, 4.72);
      applySignalHead(ew, node.ewR, node.ewY, node.ewG, node.ewGlow, 5.88, 5.3, 4.72);
    }
  }
}

export class SparkPool {
  private sprites: Array<{ s: THREE.Sprite; vx: number; vy: number; vz: number; life: number }> = [];

  constructor(scene: THREE.Scene, glowTex: THREE.Texture) {
    for (let i = 0; i < 36; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: i % 2 === 0 ? 0xffd08a : 0xff7a1a,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          transparent: true,
        }),
      );
      sp.scale.set(1.2, 1.2, 1);
      sp.visible = false;
      scene.add(sp);
      this.sprites.push({ s: sp, vx: 0, vy: 0, vz: 0, life: 0 });
    }
  }

  emit(x: number, y: number, z: number, count = 12): void {
    let emitted = 0;
    for (const p of this.sprites) {
      if (p.life <= 0) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 6 + Math.random() * 14;
        p.s.position.set(x, y + 0.6, z);
        p.vx = Math.cos(ang) * spd;
        p.vy = 3 + Math.random() * 8;
        p.vz = Math.sin(ang) * spd;
        p.life = 0.28 + Math.random() * 0.25;
        p.s.visible = true;
        emitted++;
        if (emitted >= count) break;
      }
    }
  }

  update(dt: number): void {
    for (const p of this.sprites) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.s.visible = false;
        continue;
      }
      p.vy -= 22 * dt;
      p.s.position.x += p.vx * dt;
      p.s.position.y += p.vy * dt;
      p.s.position.z += p.vz * dt;
    }
  }
}

export class SkidPool {
  private marks: THREE.Mesh[];
  private idx = 0;
  private geo = new THREE.PlaneGeometry(0.34, 1.45).rotateX(-Math.PI / 2);
  private mat = new THREE.MeshBasicMaterial({
    color: 0x050508,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  constructor(scene: THREE.Scene, maxMarks = 96) {
    this.marks = [];
    for (let i = 0; i < maxMarks; i++) {
      const m = new THREE.Mesh(this.geo, this.mat);
      m.visible = false;
      scene.add(m);
      this.marks.push(m);
    }
  }

  stamp(x: number, y: number, z: number, heading: number): void {
    const m = this.marks[this.idx];
    this.idx = (this.idx + 1) % this.marks.length;
    m.position.set(x, y + 0.04, z);
    m.rotation.set(0, heading, 0);
    m.visible = true;
  }

  setVisible(visible: boolean): void {
    if (!visible) {
      for (const m of this.marks) m.visible = false;
    }
  }
}

const _pDummy = new THREE.Object3D();
const _pColor = new THREE.Color();

interface ExhaustParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  r0: number;
  g0: number;
  b0: number;
  r1: number;
  g1: number;
  b1: number;
}

export class ExhaustNitroPool {
  private mesh: THREE.InstancedMesh;
  private particles: ExhaustParticle[] = [];
  private cursor = 0;
  private readonly count: number;

  constructor(scene: THREE.Scene, glowTex: THREE.Texture, count = 180) {
    this.count = count;
    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xffffff,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: true,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, count);
    this.mesh.frustumCulled = false;

    _pDummy.position.set(0, -999, 0);
    _pDummy.scale.setScalar(0.0001);
    _pDummy.updateMatrix();
    _pColor.setRGB(0, 0, 0);
    for (let i = 0; i < count; i++) {
      this.mesh.setMatrixAt(i, _pDummy.matrix);
      this.mesh.setColorAt(i, _pColor);
      this.particles.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        startScale: 0.4,
        endScale: 1.4,
        r0: 1,
        g0: 1,
        b0: 1,
        r1: 0,
        g1: 0,
        b1: 0,
      });
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    scene.add(this.mesh);
  }

  private spawn(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    maxLife: number,
    startScale: number,
    endScale: number,
    r0: number,
    g0: number,
    b0: number,
    r1: number,
    g1: number,
    b1: number,
  ): void {
    const p = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % this.count;
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.life = maxLife;
    p.maxLife = maxLife;
    p.startScale = startScale;
    p.endScale = endScale;
    p.r0 = r0;
    p.g0 = g0;
    p.b0 = b0;
    p.r1 = r1;
    p.g1 = g1;
    p.b1 = b1;
  }

  emitExhaust(x: number, y: number, z: number, vx: number, vy: number, vz: number): void {
    this.spawn(
      x,
      y,
      z,
      vx + (Math.random() - 0.5) * 1.4,
      vy + 0.5 + Math.random() * 0.7,
      vz + (Math.random() - 0.5) * 1.4,
      0.34,
      0.32,
      1.15,
      0.55,
      0.58,
      0.66,
      0.04,
      0.04,
      0.05,
    );
  }

  emitBackfire(x: number, y: number, z: number, vx: number, vy: number, vz: number): void {
    this.spawn(
      x,
      y,
      z,
      vx + (Math.random() - 0.5) * 2.5,
      vy + 0.4,
      vz + (Math.random() - 0.5) * 2.5,
      0.24,
      0.75,
      1.65,
      1.0,
      0.68,
      0.16,
      0.16,
      0.03,
      0.01,
    );
  }

  emitNitro(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    hotCore = false,
  ): void {
    if (hotCore) {
      this.spawn(
        x,
        y,
        z,
        vx + (Math.random() - 0.5) * 2.2,
        vy + (Math.random() - 0.5) * 1.0,
        vz + (Math.random() - 0.5) * 2.2,
        0.26,
        0.65,
        1.55,
        0.92,
        0.98,
        1.0,
        0.16,
        0.65,
        1.0,
      );
    } else {
      this.spawn(
        x,
        y,
        z,
        vx + (Math.random() - 0.5) * 3.0,
        vy + 0.6 + Math.random() * 1.2,
        vz + (Math.random() - 0.5) * 3.0,
        0.36,
        0.58,
        1.95,
        0.22,
        0.84,
        1.0,
        0.04,
        0.12,
        0.34,
      );
    }
  }

  update(dt: number, cameraQuat: THREE.Quaternion, visible = true): void {
    this.mesh.visible = visible;
    if (!visible) return;

    let anyDirty = false;
    for (let i = 0; i < this.count; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _pDummy.position.set(0, -999, 0);
        _pDummy.scale.setScalar(0.0001);
        _pDummy.updateMatrix();
        this.mesh.setMatrixAt(i, _pDummy.matrix);
        _pColor.setRGB(0, 0, 0);
        this.mesh.setColorAt(i, _pColor);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= Math.max(0, 1 - dt * 3.2);
      p.vz *= Math.max(0, 1 - dt * 3.2);

      const t = 1 - p.life / p.maxLife;
      const sc = p.startScale + (p.endScale - p.startScale) * t;
      const fade = 1 - t * t;
      _pDummy.position.set(p.x, p.y, p.z);
      _pDummy.quaternion.copy(cameraQuat);
      _pDummy.scale.setScalar(sc);
      _pDummy.updateMatrix();
      this.mesh.setMatrixAt(i, _pDummy.matrix);

      const r = (p.r0 + (p.r1 - p.r0) * t) * fade;
      const g = (p.g0 + (p.g1 - p.g0) * t) * fade;
      const b = (p.b0 + (p.b1 - p.b0) * t) * fade;
      _pColor.setRGB(r, g, b);
      this.mesh.setColorAt(i, _pColor);
    }
    if (anyDirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }
  }
}

export function createHidingBayMesh(glowTex: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x262b36, metalness: 0.55, roughness: 0.45 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x191d26, roughness: 0.75 });
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(4.6, 5.4, 24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    }),
  );
  ring.position.y = 0.08;
  g.add(ring);

  for (const sx of [-5.2, 5.2]) {
    for (const sz of [-5.8, 5.8]) {
      addPart(g, 0.45, 4.8, 0.45, sx, 2.4, sz, steelMat);
    }
  }
  addPart(g, 11.4, 0.42, 13.4, 0, 4.95, 0, roofMat);
  const gl = makeGlowSprite(glowTex, 0x38bdf8, 8.5);
  gl.position.set(0, 4.2, 0);
  g.add(gl);
  g.visible = false;
  return g;
}

// ---------- Stage A: Dynamic Sky Dome, Twinkling Stars, Procedural Moon & StreetLampSystem ----------

export interface SkyDomeRig {
  mesh: THREE.Mesh;
  uniforms: {
    uTopColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uFogColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uSunsetBell: { value: number };
    uNightFactor: { value: number };
    uHazeStrength: { value: number };
  };
}

export function createSkyDomeRig(scene: THREE.Scene): SkyDomeRig {
  const uniforms = {
    uTopColor: { value: new THREE.Color(0x2c3d52) },
    uHorizonColor: { value: new THREE.Color(0xd1924e) },
    uFogColor: { value: new THREE.Color(0xb97e47) },
    uSunDir: { value: new THREE.Vector3(-0.7, 0.3, 0.35).normalize() },
    uSunColor: { value: new THREE.Color(0xffcf88) },
    uSunsetBell: { value: 0.7 },
    uNightFactor: { value: 0.2 },
    uHazeStrength: { value: 0.65 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vLocalDir;
      void main() {
        vLocalDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uFogColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunsetBell;
      uniform float uNightFactor;
      uniform float uHazeStrength;
      varying vec3 vLocalDir;
      void main() {
        vec3 dir = normalize(vLocalDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 sky = mix(uHorizonColor, uTopColor, pow(h, 0.52));

        // Soft atmospheric horizon haze band blending skyline & distance fog seamlessly into sky
        float hazeBand = exp(-h * 7.5) * uHazeStrength;
        vec3 hazeCol = mix(uFogColor, uHorizonColor, 0.45);
        sky = mix(sky, hazeCol, clamp(hazeBand * 0.68, 0.0, 0.85));

        float sunDot = max(0.0, dot(dir, normalize(uSunDir)));
        float sunVis = smoothstep(-0.14, 0.06, uSunDir.y);
        // Mie forward-scattering veil near the sun along the horizon
        float mie = pow(sunDot, 4.0) * exp(-h * 3.8) * (0.20 + 0.38 * uSunsetBell) * sunVis;
        float halo = pow(sunDot, 12.0) * (0.30 + 0.45 * uSunsetBell) * sunVis;
        float disc = smoothstep(0.9968, 0.9992, sunDot) * 1.45 * sunVis;
        float horizonBand = pow(1.0 - h, 4.2) * (0.22 * uSunsetBell);
        vec3 col = sky + uSunColor * (mie + halo + disc + horizonBand);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(870, 24, 16), mat);
  mesh.renderOrder = -3;
  scene.add(mesh);
  return { mesh, uniforms };
}

export interface StarfieldRig {
  points: THREE.Points;
  uniforms: {
    uStarAlpha: { value: number };
    uTime: { value: number };
  };
}

export function createStarfieldPoints(scene: THREE.Scene, count = 760): StarfieldRig {
  const pos = new Float32Array(count * 3);
  const phase = new Float32Array(count);
  const size = new Float32Array(count);
  const tint = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const u = hash2d(i * 13.7 + 1.1);
    const v = hash2d(i * 29.3 + 2.7);
    const theta = u * Math.PI * 2;
    const phi = Math.acos(0.08 + 0.92 * v); // upper hemisphere above horizon
    const r = 825;
    pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    pos[i * 3 + 1] = r * Math.cos(phi);
    pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    phase[i] = hash2d(i * 41.9) * 6.283;
    size[i] = 1.6 + hash2d(i * 7.3) * 2.8;
    tint[i] = hash2d(i * 19.1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aTint', new THREE.BufferAttribute(tint, 1));

  const uniforms = {
    uStarAlpha: { value: 0 },
    uTime: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    vertexShader: `
      attribute float aPhase;
      attribute float aSize;
      attribute float aTint;
      varying float vPhase;
      varying float vTint;
      void main() {
        vPhase = aPhase;
        vTint = aTint;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize;
      }
    `,
    fragmentShader: `
      uniform float uStarAlpha;
      uniform float uTime;
      varying float vPhase;
      varying float vTint;
      void main() {
        vec2 c = gl_PointCoord - vec2(0.5);
        float d = dot(c, c);
        if (d > 0.25) discard;
        float core = smoothstep(0.25, 0.0, d);
        float twinkle = 0.62 + 0.38 * sin(uTime * 2.4 + vPhase * 5.0);
        vec3 col = mix(vec3(0.78, 0.88, 1.0), vec3(1.0, 0.92, 0.78), vTint);
        gl_FragColor = vec4(col, core * twinkle * uStarAlpha);
      }
    `,
  });
  const points = new THREE.Points(geo, mat);
  points.renderOrder = -2;
  points.frustumCulled = false;
  scene.add(points);
  return { points, uniforms };
}

export function createMoonTexture(phaseIdx: number, seed: number): THREE.CanvasTexture {
  const idx = ((Math.round(phaseIdx) % 8) + 8) % 8;
  return makeCanvasTexture(128, 128, (x, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const r = w * 0.42;
    x.clearRect(0, 0, w, h);

    // Base lunar disc gradient
    const g = x.createRadialGradient(cx - r * 0.25, cy - r * 0.25, r * 0.1, cx, cy, r);
    g.addColorStop(0, '#f4f6fb');
    g.addColorStop(0.75, '#d6dce8');
    g.addColorStop(1, '#9ca6ba');
    x.save();
    x.beginPath();
    x.arc(cx, cy, r, 0, Math.PI * 2);
    x.clip();
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);

    // Deterministic seeded craters / maria
    for (let i = 0; i < 18; i++) {
      const a = hash2d(seed * 17 + i * 31) * Math.PI * 2;
      const dist = Math.sqrt(hash2d(seed * 23 + i * 11)) * r * 0.78;
      const cr = 3 + hash2d(seed * 13 + i * 47) * 9;
      x.fillStyle = i % 3 === 0 ? 'rgba(92,102,126,0.28)' : 'rgba(130,140,164,0.22)';
      x.beginPath();
      x.arc(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, cr, 0, Math.PI * 2);
      x.fill();
    }

    // Shadow terminator mask matching moon phase (0=New, 4=Full)
    if (idx !== 4) {
      const phaseAngle = (idx / 8) * Math.PI * 2; // 0=new, PI=full
      const illumCos = Math.cos(phaseAngle);
      const rx = Math.abs(illumCos) * r;
      x.fillStyle = 'rgba(6, 9, 18, 0.92)';
      x.beginPath();
      if (idx < 4) {
        // Waxing: shadow covers left hemisphere then shrinks
        x.arc(cx, cy, r + 2, Math.PI / 2, -Math.PI / 2, false);
        x.ellipse(cx, cy, Math.max(1, rx), r + 2, 0, -Math.PI / 2, Math.PI / 2, illumCos < 0);
      } else {
        // Waning: shadow covers right hemisphere
        x.arc(cx, cy, r + 2, -Math.PI / 2, Math.PI / 2, false);
        x.ellipse(cx, cy, Math.max(1, rx), r + 2, 0, Math.PI / 2, -Math.PI / 2, illumCos < 0);
      }
      x.closePath();
      x.fill();
    }
    x.restore();
  });
}

export interface MoonRig {
  group: THREE.Group;
  moonSprite: THREE.Sprite;
  haloSprite: THREE.Sprite;
  phaseIdx: number;
  seed: number;
  setPhaseSeed: (phaseIdx: number, seed: number) => void;
  update: (px: number, pz: number, dir: [number, number, number], nightFactor: number, brightness: number) => void;
}

export function createMoonRig(scene: THREE.Scene, glowTex: THREE.Texture, phaseIdx = 4, seed = 42): MoonRig {
  const group = new THREE.Group();
  let moonTex = createMoonTexture(phaseIdx, seed);
  const moonSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: moonTex,
      transparent: true,
      depthWrite: false,
      fog: false,
      opacity: 0,
    }),
  );
  moonSprite.scale.set(56, 56, 1);
  const haloSprite = makeGlowSprite(glowTex, 0x9bb8e8, 128);
  haloSprite.material.opacity = 0;
  group.add(haloSprite, moonSprite);
  group.renderOrder = -2;
  scene.add(group);

  const rig: MoonRig = {
    group,
    moonSprite,
    haloSprite,
    phaseIdx,
    seed,
    setPhaseSeed(nextPhase: number, nextSeed: number) {
      const np = ((Math.round(nextPhase) % 8) + 8) % 8;
      const ns = Math.round(nextSeed);
      if (np === rig.phaseIdx && ns === rig.seed) return;
      rig.phaseIdx = np;
      rig.seed = ns;
      const old = moonTex;
      moonTex = createMoonTexture(np, ns);
      moonSprite.material.map = moonTex;
      moonSprite.material.needsUpdate = true;
      old.dispose();
    },
    update(px, pz, dir, nightFactor, brightness) {
      const vis = nightFactor > 0.16;
      group.visible = vis;
      if (!vis) return;
      const dist = 790;
      group.position.set(px + dir[0] * dist, dir[1] * dist, pz + dir[2] * dist);
      const a = Math.min(1, (nightFactor - 0.16) / 0.45) * Math.min(1.2, 0.55 + brightness * 0.45);
      moonSprite.material.opacity = Math.min(1, a);
      haloSprite.material.opacity = Math.min(0.42, a * 0.28);
    },
  };
  return rig;
}

const _slMat4 = new THREE.Matrix4();
const _slPos = new THREE.Vector3();
const _slQuat = new THREE.Quaternion();
const _slScale = new THREE.Vector3();
const _slEuler = new THREE.Euler();
const _slColor = new THREE.Color();

export class StreetLampSystem {
  private readonly maxInst = 384;
  private poles: THREE.InstancedMesh;
  private arms: THREE.InstancedMesh;
  private bulbs: THREE.InstancedMesh;
  private pools: THREE.InstancedMesh;
  private pointLights: THREE.PointLight[] = [];
  private lampCoords: Array<{ x: number; y: number; z: number; col: number; flickerSeed: number }> = Array.from(
    { length: 384 },
    () => ({ x: 0, y: 0, z: 0, col: 0, flickerSeed: 0 }),
  );
  private pickedIdx = new Int32Array(8);
  private pickedDist = new Float32Array(8);
  private warmupProgress = 0;
  private prevGlow = 0;
  public activeLampCount = 0;
  public activePointLightCount = 0;
  public bridgeLampCount = 0;
  public parkLampCount = 0;
  public skywayLampCount = 0;
  public gapAuditCount = 0;
  public gapMarkers: Array<[number, number]> = [];

  constructor(scene: THREE.Scene, glowTex: THREE.Texture) {
    const poleGeo = new THREE.CylinderGeometry(0.11, 0.16, 8.6, 6);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x262b34, metalness: 0.55, roughness: 0.5 });
    this.poles = new THREE.InstancedMesh(poleGeo, poleMat, this.maxInst);
    this.poles.frustumCulled = false;

    const armGeo = new THREE.BoxGeometry(2.3, 0.14, 0.16);
    this.arms = new THREE.InstancedMesh(armGeo, poleMat, this.maxInst);
    this.arms.frustumCulled = false;

    const bulbGeo = new THREE.BoxGeometry(0.65, 0.2, 0.34);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, this.maxInst);
    this.bulbs.frustumCulled = false;

    const poolGeo = new THREE.PlaneGeometry(16, 16).rotateX(-Math.PI / 2);
    const poolMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.pools = new THREE.InstancedMesh(poolGeo, poolMat, this.maxInst);
    this.pools.frustumCulled = false;

    scene.add(this.poles, this.arms, this.bulbs, this.pools);

    for (let i = 0; i < TUNING.maxRealLampPointLights; i++) {
      const pl = new THREE.PointLight(0xffb566, 0, 46, 1.55);
      pl.castShadow = false;
      scene.add(pl);
      this.pointLights.push(pl);
    }
  }

  public setVisible(visible: boolean): void {
    this.poles.visible = visible;
    this.arms.visible = visible;
    this.bulbs.visible = visible;
    this.pools.visible = visible;
    if (!visible) {
      for (const pl of this.pointLights) pl.intensity = 0;
    }
  }

  public update(
    px: number,
    pz: number,
    streetLampGlow: number,
    timeSec: number,
    dt: number,
    getGroundY: (x: number, z: number) => number,
    maxActivePointLights: number,
    runGapAudit: boolean,
  ): void {
    // 2s smooth dusk warm-up curve when streetlights engage
    if (streetLampGlow > 0.04) {
      if (this.prevGlow <= 0.04) this.warmupProgress = 0;
      this.warmupProgress = Math.min(1, this.warmupProgress + dt / TUNING.lampWarmupSec);
    } else {
      this.warmupProgress = 0;
    }
    this.prevGlow = streetLampGlow;

    const bi = Math.floor(px / BLOCK_SIZE);
    const bj = Math.floor(pz / BLOCK_SIZE);
    let n = 0;
    let bridgeCount = 0;
    let parkCount = 0;
    let skywayCount = 0;

    // Place staggered streetlamps along driven roadways every ~46m (0.17, 0.50, 0.83),
    // including park boulevards (dd===4), river bridges (dd===7 & isBridgeX), and Skyway deck (level 1).
    const fracs = [0.17, 0.5, 0.83];
    const addLamp = (
      lx: number,
      ly: number,
      lz: number,
      yaw: number,
      colHex: number,
      seed: number,
    ): boolean => {
      if (n >= this.maxInst) return false;
      this.pushLampInstance(n, lx, ly, lz, yaw, colHex, streetLampGlow, timeSec, seed);
      const rec = this.lampCoords[n];
      rec.x = lx;
      rec.y = ly;
      rec.z = lz;
      rec.col = colHex;
      rec.flickerSeed = seed;
      n++;
      return true;
    };

    for (let a = -2; a <= 2; a++) {
      for (let b = -2; b <= 2; b++) {
        const i = bi + a;
        const j = bj + b;
        const dd = districtAt(i, j);
        if (dd === 6) continue; // skip outside world boundary only

        const roadX = i * BLOCK_SIZE;
        const roadZ = j * BLOCK_SIZE;
        const isRiverRow = dd === 7;
        const isBridgeCol = isBridgeX(roadX);
        const isPark = dd === 4;
        const isLedDistrict = dd === 0 || dd === 1 || isRiverRow;
        const lampHex = isPark ? 0xffb066 : isLedDistrict ? 0xddeeff : 0xff9a44;

        // Horizontal street road edge (along X at z = j * BLOCK_SIZE)
        for (let k = 0; k < fracs.length; k++) {
          const side = k % 2 === 0 ? 1 : -1;
          const lx = (i + fracs[k]) * BLOCK_SIZE;
          const lz = roadZ + side * 13.4;
          const ly = getGroundY(lx, lz);
          if (addLamp(lx, ly, lz, side < 0 ? 0 : Math.PI, lampHex, i * 17 + k)) {
            if (isPark) parkCount++;
          }
        }

        // Vertical avenue or river bridge span (along Z at x = i * BLOCK_SIZE)
        if (!isRiverRow || isBridgeCol) {
          const edgeOffset = isRiverRow && isBridgeCol ? 12.2 : 13.4;
          for (let k = 0; k < fracs.length; k++) {
            const side = k % 2 === 0 ? 1 : -1;
            const lx = roadX + side * edgeOffset;
            const lz = (j + fracs[k]) * BLOCK_SIZE;
            const ly = isRiverRow && isBridgeCol ? 0 : getGroundY(lx, lz);
            if (addLamp(lx, ly, lz, side < 0 ? Math.PI / 2 : -Math.PI / 2, lampHex, j * 29 + k)) {
              if (isRiverRow && isBridgeCol) bridgeCount++;
              else if (isPark) parkCount++;
            }
          }
        }

        // Elevated Skyway Deck lamps (Level 1 at SKYWAY_Y = 9.2)
        if (
          (roadZ === SKYWAY_SOUTH_Z || roadZ === SKYWAY_NORTH_Z) &&
          roadX >= SKYWAY_WEST_X &&
          roadX < SKYWAY_EAST_X
        ) {
          for (let k = 0; k < fracs.length; k++) {
            const side = k % 2 === 0 ? 1 : -1;
            const lx = (i + fracs[k]) * BLOCK_SIZE;
            const lz = roadZ + side * 10.6;
            const ly = Math.max(0, getGroundY(lx, lz)) + SKYWAY_Y;
            if (addLamp(lx, ly, lz, side < 0 ? 0 : Math.PI, 0xddeeff, 900 + i * 19 + k)) {
              skywayCount++;
            }
          }
        }
        if (
          (roadX === SKYWAY_WEST_X || roadX === SKYWAY_EAST_X) &&
          roadZ >= SKYWAY_SOUTH_Z &&
          roadZ < SKYWAY_NORTH_Z
        ) {
          for (let k = 0; k < fracs.length; k++) {
            const side = k % 2 === 0 ? 1 : -1;
            const lx = roadX + side * 10.6;
            const lz = (j + fracs[k]) * BLOCK_SIZE;
            const ly = Math.max(0, getGroundY(lx, lz)) + SKYWAY_Y;
            if (addLamp(lx, ly, lz, side < 0 ? Math.PI / 2 : -Math.PI / 2, 0xddeeff, 1100 + j * 23 + k)) {
              skywayCount++;
            }
          }
        }
      }
    }

    this.activeLampCount = n;
    this.bridgeLampCount = bridgeCount;
    this.parkLampCount = parkCount;
    this.skywayLampCount = skywayCount;
    this.poles.count = n;
    this.arms.count = n;
    this.bulbs.count = n;
    this.pools.count = n;
    this.poles.instanceMatrix.needsUpdate = true;
    this.arms.instanceMatrix.needsUpdate = true;
    this.bulbs.instanceMatrix.needsUpdate = true;
    if (this.bulbs.instanceColor) this.bulbs.instanceColor.needsUpdate = true;
    this.pools.instanceMatrix.needsUpdate = true;
    if (this.pools.instanceColor) this.pools.instanceColor.needsUpdate = true;

    // Assign pooled PointLights to closest active lamps near camera/player (max 6 real lights)
    const lim = Math.min(this.pointLights.length, Math.max(0, maxActivePointLights));
    this.activePointLightCount = 0;
    if (streetLampGlow <= 0.04 || lim === 0 || n === 0) {
      for (let i = 0; i < this.pointLights.length; i++) this.pointLights[i].intensity = 0;
    } else {
      let pickedCount = 0;
      for (let i = 0; i < n; i++) {
        const l = this.lampCoords[i];
        const dx = l.x - px;
        const dz = l.z - pz;
        const d2 = dx * dx + dz * dz;
        if (d2 > 130 * 130) continue;
        if (pickedCount < lim) {
          this.pickedIdx[pickedCount] = i;
          this.pickedDist[pickedCount] = d2;
          pickedCount++;
        } else {
          let worstK = 0;
          for (let k = 1; k < pickedCount; k++) {
            if (this.pickedDist[k] > this.pickedDist[worstK]) worstK = k;
          }
          if (d2 < this.pickedDist[worstK]) {
            this.pickedIdx[worstK] = i;
            this.pickedDist[worstK] = d2;
          }
        }
      }
      const warm = this.warmupProgress;
      for (let i = 0; i < this.pointLights.length; i++) {
        const pl = this.pointLights[i];
        if (i < pickedCount) {
          const l = this.lampCoords[this.pickedIdx[i]];
          pl.position.set(l.x, l.y + 8.1, l.z);
          pl.color.setHex(l.col);
          pl.intensity = 18 * streetLampGlow * warm;
          this.activePointLightCount++;
        } else {
          pl.intensity = 0;
        }
      }
    }

    // F4 Audit: check consecutive lamp distances along nearby major corridors for >60m dark gaps
    this.gapMarkers.length = 0;
    if (runGapAudit) {
      for (let a = -2; a <= 2; a++) {
        const roadCoord = (bi + a) * BLOCK_SIZE;
        for (let b = -2; b <= 2; b++) {
          const j = bj + b;
          const dd = districtAt(bi + a, j);
          if (dd === 6 || (dd === 7 && !isBridgeX(roadCoord))) continue;
          const segStart = j * BLOCK_SIZE + fracs[2] * BLOCK_SIZE;
          const nextBlock = j + 1;
          const nextDd = districtAt(bi + a, nextBlock);
          if (nextDd === 6 || (nextDd === 7 && !isBridgeX(roadCoord))) {
            const gapSpan = BLOCK_SIZE * (1 - fracs[2] + fracs[0]);
            if (gapSpan > 60) {
              this.gapMarkers.push([roadCoord, (segStart + (nextBlock + fracs[0]) * BLOCK_SIZE) * 0.5]);
            }
          }
        }
      }
    }
    this.gapAuditCount = this.gapMarkers.length;
  }

  private pushLampInstance(
    index: number,
    x: number,
    y: number,
    z: number,
    yaw: number,
    colHex: number,
    glow: number,
    timeSec: number,
    seed: number,
  ): void {
    // Pole
    _slPos.set(x, y + 4.3, z);
    _slEuler.set(0, yaw, 0);
    _slQuat.setFromEuler(_slEuler);
    _slScale.set(1, 1, 1);
    _slMat4.compose(_slPos, _slQuat, _slScale);
    this.poles.setMatrixAt(index, _slMat4);

    // Arm extending over road (+Z in local frame rotated by yaw)
    const armSin = Math.sin(yaw);
    const armCos = Math.cos(yaw);
    _slPos.set(x + armCos * 0.9, y + 8.5, z - armSin * 0.9);
    _slMat4.compose(_slPos, _slQuat, _slScale);
    this.arms.setMatrixAt(index, _slMat4);

    // Bulb housing + ignition flicker during 2s warmup
    const bx = x + armCos * 1.9;
    const bz = z - armSin * 1.9;
    _slPos.set(bx, y + 8.35, bz);
    _slMat4.compose(_slPos, _slQuat, _slScale);
    this.bulbs.setMatrixAt(index, _slMat4);

    let effectiveGlow = glow * this.warmupProgress;
    if (this.warmupProgress > 0 && this.warmupProgress < 0.72) {
      const flicker = hash2d(Math.floor(timeSec * 14) + seed) > 0.32 ? 1.0 : 0.25;
      effectiveGlow *= flicker;
    }

    _slColor.setHex(colHex);
    if (effectiveGlow <= 0.02) {
      _slColor.setRGB(0.22, 0.24, 0.28);
    } else {
      _slColor.multiplyScalar(0.35 + effectiveGlow * 0.85);
    }
    this.bulbs.setColorAt(index, _slColor);

    // Road ground light pool disc
    _slPos.set(bx, y + 0.08, bz);
    _slQuat.identity();
    const poolScale = effectiveGlow > 0.03 ? 0.55 + effectiveGlow * 0.65 : 0.0001;
    _slScale.set(poolScale, 1, poolScale);
    _slMat4.compose(_slPos, _slQuat, _slScale);
    this.pools.setMatrixAt(index, _slMat4);
    if (effectiveGlow > 0.03) {
      _slColor.setHex(colHex).multiplyScalar(effectiveGlow * 0.7);
    } else {
      _slColor.setRGB(0, 0, 0);
    }
    this.pools.setColorAt(index, _slColor);
  }
}

export interface CockpitRig {
  group: THREE.Group;
  wheel: THREE.Group;
  dispose(): void;
}

export function createCockpitRig(): CockpitRig {
  const group = new THREE.Group();
  group.visible = false;

  const dashMat = new THREE.MeshStandardMaterial({
    color: 0x0b0d13,
    metalness: 0.14,
    roughness: 0.88,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x161a24,
    metalness: 0.22,
    roughness: 0.72,
  });
  const gaugeGlowMat = new THREE.MeshBasicMaterial({
    color: 0x7fe6ff,
  });
  const rimAccentMat = new THREE.MeshBasicMaterial({
    color: 0xff7a1a,
  });

  const geos: THREE.BufferGeometry[] = [];

  // Windshield A-pillars & roof header framing camera view (-Z forward, comfortably > near=0.5m)
  const pillarGeo = new THREE.BoxGeometry(0.08, 0.92, 0.16);
  const headerGeo = new THREE.BoxGeometry(2.1, 0.11, 0.18);
  const dashGeo = new THREE.BoxGeometry(2.0, 0.3, 0.62);
  const cowlGeo = new THREE.BoxGeometry(0.54, 0.15, 0.32);
  const clusterGeo = new THREE.BoxGeometry(0.36, 0.055, 0.02);
  const colGeo = new THREE.CylinderGeometry(0.044, 0.052, 0.3, 8);
  const wheelRimGeo = new THREE.TorusGeometry(0.185, 0.022, 8, 22);
  const wheelHubGeo = new THREE.CylinderGeometry(0.056, 0.056, 0.034, 12);
  const spokeHGeo = new THREE.BoxGeometry(0.33, 0.032, 0.02);
  const spokeVGeo = new THREE.BoxGeometry(0.034, 0.16, 0.02);
  const topBandGeo = new THREE.BoxGeometry(0.03, 0.048, 0.048);

  geos.push(
    pillarGeo,
    headerGeo,
    dashGeo,
    cowlGeo,
    clusterGeo,
    colGeo,
    wheelRimGeo,
    wheelHubGeo,
    spokeHGeo,
    spokeVGeo,
    topBandGeo,
  );

  const leftPillar = new THREE.Mesh(pillarGeo, dashMat);
  leftPillar.position.set(-0.92, 0.06, -0.96);
  leftPillar.rotation.set(0.34, 0, -0.22);

  const rightPillar = new THREE.Mesh(pillarGeo, dashMat);
  rightPillar.position.set(0.92, 0.06, -0.96);
  rightPillar.rotation.set(0.34, 0, 0.22);

  const header = new THREE.Mesh(headerGeo, dashMat);
  header.position.set(0, 0.56, -0.88);

  const dash = new THREE.Mesh(dashGeo, dashMat);
  dash.position.set(0, -0.49, -0.94);

  const cowl = new THREE.Mesh(cowlGeo, dashMat);
  cowl.position.set(0, -0.32, -0.92);

  const cluster = new THREE.Mesh(clusterGeo, gaugeGlowMat);
  cluster.position.set(0, -0.295, -0.745);

  const steeringCol = new THREE.Mesh(colGeo, trimMat);
  steeringCol.rotation.x = Math.PI * 0.44;
  steeringCol.position.set(0, -0.34, -0.78);

  const wheel = new THREE.Group();
  wheel.position.set(0, -0.32, -0.68);
  wheel.rotation.x = -0.16;

  const rim = new THREE.Mesh(wheelRimGeo, trimMat);
  const hub = new THREE.Mesh(wheelHubGeo, dashMat);
  hub.rotation.x = Math.PI * 0.5;
  const spokeH = new THREE.Mesh(spokeHGeo, trimMat);
  spokeH.position.set(0, -0.008, 0);
  const spokeV = new THREE.Mesh(spokeVGeo, trimMat);
  spokeV.position.set(0, -0.09, 0);
  const topMarker = new THREE.Mesh(topBandGeo, rimAccentMat);
  topMarker.position.set(0, 0.185, 0);

  wheel.add(rim, hub, spokeH, spokeV, topMarker);
  group.add(leftPillar, rightPillar, header, dash, cowl, cluster, steeringCol, wheel);

  return {
    group,
    wheel,
    dispose() {
      for (let i = 0; i < geos.length; i++) geos[i].dispose();
      dashMat.dispose();
      trimMat.dispose();
      gaugeGlowMat.dispose();
      rimAccentMat.dispose();
    },
  };
}

export { BLOCK_SIZE };
