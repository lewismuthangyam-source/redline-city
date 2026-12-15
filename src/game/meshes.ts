import * as THREE from 'three';
import { BRAND_LIST, type BrandId, drawBrandEmblem, resolveBrandId } from './brands';
import {
  BLOCK_SIZE,
  BRIDGES,
  FINAL_TOWER_POS,
  HALF_WORLD,
  LANDMARKS,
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
  getLoftedHull,
} from './hullLoft';
import { getTrafficSignalAt, isInsideLandmarkOpenPad } from './roadGraph';
import { buildingGroundHeight, districtAt, groundHeight, hash2d, isBridgeX } from './terrain';
import type { CarSilhouette, CarVisualConfig, CopVariant, QualityPreset, SignalColor, WorldPlace } from './types';

export const ASPHALT_TILE_REPEATS_PER_BLOCK = 18; // 140m / 18 = 7.78m repeat (exact integer per block avoids terrain slide pop)
export const CURB_SIDEWALK_MAX_DRAW_CALLS = 6;

export function getCurbSidewalkBudgetCalls(quality: QualityPreset): number {
  return quality === 'low' ? 0 : 2;
}

let _vehPassCalls = 0;
let _vehPassTris = 0;
let _vehPreCalls = 0;
let _vehPreTris = 0;

export function resetVehicleRenderCounters(): void {
  _vehPassCalls = 0;
  _vehPassTris = 0;
}

export function getVehicleRenderCounters(): { calls: number; tris: number } {
  return { calls: _vehPassCalls, tris: _vehPassTris };
}

function attachVehicleDrawHook(obj: THREE.Object3D): void {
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
    _vehPassCalls += renderer.info.render.calls - _vehPreCalls;
    _vehPassTris += renderer.info.render.triangles - _vehPreTris;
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
    _vehPassCalls += renderer.info.render.calls - _vehPreCalls;
    _vehPassTris += renderer.info.render.triangles - _vehPreTris;
    if (prevAfterShadow) {
      prevAfterShadow.call(this, renderer, object, camera, shadowCamera, geometry, depthMaterial, group);
    }
  };
}

function tagVehicleTree(root: THREE.Object3D): void {
  root.traverse((child) => {
    const anyChild = child as THREE.Mesh & THREE.Sprite & THREE.Line & THREE.Points;
    if (anyChild.isMesh || anyChild.isSprite || anyChild.isLine || anyChild.isPoints) {
      attachVehicleDrawHook(child);
    }
  });
}

export type AnyVehicleSilhouette = CarSilhouette | 'suv' | 'van' | 'truck' | 'bus' | 'pickup';

export interface CarMeshUserData {
  bodyMat: THREE.MeshStandardMaterial;
  hullMesh?: THREE.Mesh;
  baseHullGeo?: THREE.BufferGeometry;
  isHero?: boolean;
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
  lod0Group?: THREE.Group;
  lod1Group?: THREE.Group;
  lod2Group?: THREE.Group;
  lod0Wheels?: THREE.Group;
  lod1Wheels?: THREE.Group;
  lod1WheelMeshes?: THREE.Object3D[];
  lodTris?: [number, number, number];
  currentLod?: 0 | 1 | 2 | -1;
  badgeCount?: number;
  headlightsForward?: boolean;
  hasSculptedHull?: boolean;
}

export type CarKind = 'traffic' | 'cop' | 'player' | 'remote';

export const SHARED_BOX_GEO = new THREE.BoxGeometry(1, 1, 1);
export const SHARED_SHADOW_GEO = new THREE.PlaneGeometry(2.6, 5.1).rotateX(-Math.PI / 2);

// Sculpted wheel sub-geometries (tire tread + stepped sidewall + rim lip, metallic rim barrel, 5 spokes, hub, caliper)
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
  const shadowTex = createContactShadowTexture();
  return {
    glowTex,
    contactShadowMat: new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.75,
    }),
    glassMat: new THREE.MeshStandardMaterial({
      color: 0x0b0f1c,
      metalness: 0.85,
      roughness: 0.12,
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
  w: number,
  h: number,
  l: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
): THREE.Mesh {
  const m = new THREE.Mesh(SHARED_BOX_GEO, mat);
  m.scale.set(w, h, l);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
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
    rideOffsetY?: number;
    hasRoofBeacon?: boolean;
    hasCargoBox?: boolean;
    isBus?: boolean;
    quality?: QualityPreset;
    isRival?: boolean;
    forceHero?: boolean;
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
  const rimColorHex = RIM_COLORS[vis.rimColor ?? 0]?.hex ?? 0x15151a;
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
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: vinylTex ? 0xffffff : baseColor,
    map: vinylTex ?? getPanelLineTexture(),
    metalness: isArmoredCop ? 0.18 : 0.36,
    roughness: isArmoredCop ? 0.62 : 0.34,
    clearcoat: isArmoredCop ? 0.1 : 0.48,
    clearcoatRoughness: 0.26,
  });

  const glassColor =
    tintIdx === 1 ? 0x090c16 : tintIdx === 2 ? 0x040508 : tintIdx === 3 ? 0x3b2f10 : 0x101828;
  const carGlassMat =
    kind === 'player' && tintIdx > 0
      ? new THREE.MeshPhysicalMaterial({
          color: glassColor,
          metalness: tintIdx === 3 ? 0.9 : 0.78,
          roughness: 0.08,
          clearcoat: 1.0,
        })
      : mats.glassMat;

  // Ground contact shadow disc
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
  const hullTier: 'hero' | 'fleet' = isHero ? 'hero' : 'fleet';
  const hullPack = getLoftedHull(effectiveSil, quality, hullTier);
  const lod1Pack = getLoftedHull(effectiveSil, 'low', 'fleet');
  const hSpec = hullPack.spec;

  const scaleX = bw + widthBoost * 0.45;
  const scaleY = Math.max(0.88, Math.min(1.14, bh / hSpec.naturalBh));
  const scaleZ = bl;
  const canopyScaleX = bw + widthBoost * 0.12;

  // ==================== LOD0: Data-Driven Lofted Hull & Greenhouse ====================
  const hullMesh0 = new THREE.Mesh(hullPack.hullGeo, bodyMat);
  hullMesh0.scale.set(scaleX, scaleY, scaleZ);
  lod0Body.add(hullMesh0);

  // Dark inner wheel-arch liner drums seated inside raised wheel-arch cutouts
  const archLinerMat = getArchLinerMat();
  const linerSy = (hSpec.wheelArchHeight * scaleY * 0.86) / 0.46;
  const linerSz = (hSpec.wheelArchRadius * bl * 0.90) / 0.46;
  for (const sx of [-1, 1]) {
    for (const wzNorm of [hSpec.wheelZRear, hSpec.wheelZFront]) {
      const liner = new THREE.Mesh(hullPack.archLinerGeo, archLinerMat);
      liner.position.set(sx * (bw * 0.30 + widthBoost * 0.14), hSpec.rideHeight * scaleY, wzNorm * bl);
      liner.scale.set(0.68, linerSy, linerSz);
      lod0Body.add(liner);
    }
  }

  const canopyMesh0 = new THREE.Mesh(hullPack.canopyGeo, carGlassMat);
  canopyMesh0.scale.set(canopyScaleX, scaleY, scaleZ);
  lod0Body.add(canopyMesh0);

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

  // Splitter, front intake grille, rear diffuser & exhaust pipes anchored cleanly to bumper contours
  addPart(lod0Body, bw * 0.64 + widthBoost * 0.55, 0.055, bodyKit >= 3 ? 0.28 : 0.18, 0, Math.max(0.14, fLowY + 0.005), bl * 0.418, mats.darkTrimMat);
  addPart(lod0Body, bw * 0.72 + widthBoost * 0.6, 0.085, bodyKit >= 3 ? 0.26 : 0.16, 0, Math.max(0.16, rLowY + 0.02), -bl * 0.435, mats.darkTrimMat);
  const grilleY = Math.min(0.76, fLowY + fSpanY * 0.44);
  const isUtilityCab = effectiveSil === 'bus' || effectiveSil === 'truck' || effectiveSil === 'van';
  const isUtilityBody = isUtilityCab || effectiveSil === 'suv' || effectiveSil === 'pickup';
  const fasciaFrontZ = bl * (isUtilityBody ? 0.501 : 0.488);
  const fasciaRearZ = -bl * (isUtilityBody ? 0.501 : 0.49);
  addPart(lod0Body, Math.min(bw * 0.46, fHalfW * 0.86), Math.min(0.19, fSpanY * 0.34), 0.045, 0, grilleY, fasciaFrontZ, mats.darkTrimMat);
  addPart(lod0Body, Math.min(bw * 0.50, fHalfW * 0.94), 0.055, 0.045, 0, fLowY + fSpanY * 0.16, fasciaFrontZ, mats.darkTrimMat);
  addPart(lod0Body, Math.min(bw * 0.28, rHalfW * 0.64), 0.11, 0.045, 0, rLowY + rSpanY * 0.38, fasciaRearZ, mats.darkTrimMat);
  for (const dx of [-0.30, 0, 0.30]) {
    addPart(lod0Body, 0.042, 0.11, 0.11, dx, Math.max(0.16, rLowY + 0.02), -bl * 0.472, mats.darkTrimMat);
  }

  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcfd6e2, metalness: 0.92, roughness: 0.18 });
  for (const sx of [-1, 1]) {
    const pipe = new THREE.Mesh(EXHAUST_PIPE_GEO, chromeMat);
    pipe.position.set(sx * bw * 0.24, Math.max(0.18, rLowY + 0.03), -bl * 0.478);
    lod0Body.add(pipe);
  }

  // Beltline, hood dome, trunk deck & flush A/C pillars anchored directly to canopy profile
  const hoodSec = hullPack.spec.sections[Math.min(hullPack.spec.sections.length - 1, 7)];
  const deckSec = hullPack.spec.sections[1];
  const hoodY = hoodSec.crownY * scaleY;
  const deckY = deckSec.crownY * scaleY;
  const midBeltY = hullPack.spec.sections[4].shoulderY * scaleY;
  const cabinSillY = hullPack.spec.sections[4].sillY * scaleY;

  const placePillarStrut = (
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    thicknessX: number,
    thicknessZ: number,
    mat: THREE.Material,
  ): void => {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    if (len < 0.05) return;
    const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
    const mesh = new THREE.Mesh(SHARED_BOX_GEO, mat);
    mesh.scale.set(thicknessX, len * 0.84, thicknessZ);
    mesh.position.copy(mid);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    lod0Body.add(mesh);
  };

  if (!isUtilityCab) {
    const hoodSlope = effectiveSil === 'exotic' || effectiveSil === 'hyper' ? 0.24 : effectiveSil === 'muscle' ? 0.08 : 0.16;
    const hoodDome = addPart(
      lod0Body,
      bw * 0.42,
      0.022,
      bl * 0.18,
      0,
      hoodY - 0.008,
      bl * 0.29,
      bodyMat,
    );
    hoodDome.rotation.x = hoodSlope;
    if (effectiveSil !== 'hatch' && effectiveSil !== 'suv' && effectiveSil !== 'pickup') {
      const deckLid = addPart(lod0Body, bw * 0.48, 0.018, bl * 0.11, 0, deckY - 0.006, -bl * 0.39, bodyMat);
      deckLid.rotation.x = -0.04;
    }
    const cArr = hullPack.spec.canopy;
    const cFrontBase = cArr[cArr.length - 1];
    const cFrontTop = cArr[Math.max(0, cArr.length - 3)];
    const cRearBase = cArr[0];
    const cRearTop = cArr[Math.min(cArr.length - 1, 1)];
    for (const sx of [-1, 1]) {
      // Flush handle bar on shoulder contour
      addPart(lod0Body, 0.024, 0.032, 0.14, sx * (bw * 0.445 + widthBoost * 0.18), midBeltY * 0.88, -bl * 0.02, mats.darkTrimMat);
      if (isHero && roofH > midBeltY + 0.16) {
        // B-pillar mullion on greenhouse side window (not down across painted door)
        addPart(
          lod0Body,
          0.018,
          (roofH - midBeltY) * 0.82,
          0.04,
          sx * canopyScaleX * 0.305,
          midBeltY + (roofH - midBeltY) * 0.44,
          hullPack.cabinZ * bl,
          mats.darkTrimMat,
        );
      }
      const aBot = new THREE.Vector3(
        sx * cFrontBase.halfWidth * canopyScaleX * 0.93,
        (cFrontBase.baseY + 0.025) * scaleY,
        cFrontBase.z * scaleZ,
      );
      const aTop = new THREE.Vector3(
        sx * cFrontTop.halfWidth * (1 - cFrontTop.tumblehome) * canopyScaleX * 0.91,
        (cFrontTop.roofY - 0.045) * scaleY,
        cFrontTop.z * scaleZ,
      );
      placePillarStrut(aBot, aTop, 0.028, 0.034, bodyMat);

      const cBot = new THREE.Vector3(
        sx * cRearBase.halfWidth * canopyScaleX * 0.93,
        (cRearBase.baseY + 0.025) * scaleY,
        cRearBase.z * scaleZ,
      );
      const cTop = new THREE.Vector3(
        sx * cRearTop.halfWidth * (1 - cRearTop.tumblehome) * canopyScaleX * 0.91,
        (cRearTop.roofY - 0.045) * scaleY,
        cRearTop.z * scaleZ,
      );
      placePillarStrut(cBot, cTop, 0.036, 0.050, bodyMat);
    }
  } else {
    // Painted roof cap & window mullions so bus/truck cabins read clearly above glass beltline
    if (effectiveSil === 'bus') {
      addPart(lod0Body, canopyScaleX * 0.88, 0.09, bl * 0.94, 0, roofH + 0.01, -bl * 0.01, bodyMat);
      for (const sx of [-1, 1]) {
        for (const mz of [-0.32, -0.11, 0.10, 0.31]) {
          addPart(lod0Body, 0.024, Math.max(0.45, roofH - 1.22 * scaleY), 0.055, sx * canopyScaleX * 0.445, (roofH + 1.22 * scaleY) * 0.5, bl * mz, mats.darkTrimMat);
        }
      }
    } else if (effectiveSil === 'truck') {
      for (const sx of [-1, 1]) {
        const pillarH = Math.max(0.36, (1.74 - 1.24) * scaleY);
        addPart(lod0Body, 0.034, pillarH, 0.06, sx * canopyScaleX * 0.415, 1.24 * scaleY + pillarH * 0.5, bl * 0.432, bodyMat);
      }
    }
  }

  // 2-part aerodynamic side mirrors (stalk + housing) seated cleanly at window base
  const mirrorY = isUtilityCab ? Math.min(roofH - 0.35, midBeltY * 0.86) : midBeltY - 0.01;
  const mirrorZ = effectiveSil === 'bus' ? bl * 0.42 : effectiveSil === 'van' || effectiveSil === 'truck' ? bl * 0.34 : bl * 0.14;
  for (const sx of [-1, 1]) {
    addPart(lod0Body, 0.065, 0.026, 0.044, sx * (bw * 0.395 + widthBoost * 0.16), mirrorY, mirrorZ, mats.darkTrimMat);
    addPart(lod0Body, 0.105, 0.052, 0.085, sx * (bw * 0.435 + widthBoost * 0.16), mirrorY + 0.018, mirrorZ - 0.01, bodyMat);
  }

  if (bodyKit >= 1) {
    for (const sx of [-1, 1]) {
      addPart(lod0Body, 0.13, 0.1, bl * 0.52, sx * (bw * 0.49 + widthBoost * 0.22), Math.max(0.17, cabinSillY + 0.02), 0, mats.darkTrimMat);
    }
  }
  if (bodyKit >= 2) {
    for (const sx of [-1, 1]) {
      for (const wzNorm of [hSpec.wheelZRear, hSpec.wheelZFront]) {
        addPart(lod0Body, 0.14, 0.28, 0.82, sx * (bw * 0.49 + 0.07), (hSpec.rideHeight + 0.22) * scaleY, wzNorm * bl, bodyMat);
      }
    }
  }
  if (bodyKit >= 3) {
    for (const sx of [-1, 1]) {
      addPart(lod0Body, 0.15, 0.055, 0.3, sx * (bw * 0.52), fLowY + 0.08, bl * 0.44, mats.darkTrimMat);
    }
  }

  if (hoodStyle === 1) {
    addPart(lod0Body, 0.32, 0.06, 0.5, -0.26, hoodY + 0.015, bl * 0.24, mats.darkTrimMat);
    addPart(lod0Body, 0.32, 0.06, 0.5, 0.26, hoodY + 0.015, bl * 0.24, mats.darkTrimMat);
  } else if (hoodStyle === 2) {
    addPart(lod0Body, bw * 0.52, 0.08, bl * 0.28, 0, hoodY + 0.025, bl * 0.24, mats.darkTrimMat);
  }

  if (roofScoop === 1) {
    addPart(lod0Body, 0.36, 0.12, 0.58, 0, roofH + 0.05, hullPack.cabinZ * bl, mats.darkTrimMat);
  } else if (roofScoop === 2) {
    addPart(lod0Body, 0.22, 0.12, 0.64, -0.22, roofH + 0.05, hullPack.cabinZ * bl, mats.darkTrimMat);
    addPart(lod0Body, 0.22, 0.12, 0.64, 0.22, roofH + 0.05, hullPack.cabinZ * bl, mats.darkTrimMat);
  }

  // Fictional brand emblems on grille & trunk (ALL cars including police/civilians at LOD0)
  const resolvedBrandId: BrandId =
    opts?.brandId || opts?.carId
      ? resolveBrandId(opts?.brandId ?? opts?.carId?.split('-')[0] ?? 'valken')
      : pickFleetBrand(`${effectiveSil}:${copVariant ?? ''}:${color}:${bw.toFixed(2)}`);
  let badgeCount = 0;
  {
    const badgeMat = getBrandBadgeMat(resolvedBrandId);
    const badgeZ = bl * (isUtilityBody ? 0.514 : 0.506);
    const grilleBadge = new THREE.Mesh(BADGE_PLANE_GEO, badgeMat);
    grilleBadge.position.set(0, grilleY + 0.04, badgeZ);
    lod0Body.add(grilleBadge);
    badgeCount++;

    const trunkBadge = new THREE.Mesh(BADGE_PLANE_GEO, badgeMat);
    trunkBadge.position.set(0, Math.min(rTopY - 0.06, rLowY + rSpanY * 0.72), -badgeZ);
    trunkBadge.rotation.y = Math.PI;
    lod0Body.add(trunkBadge);
    badgeCount++;
  }

  // Civilian role attachments (shared style across LOD0 & LOD1)
  const addCivilianExtras = (parent: THREE.Group, detailed: boolean): void => {
    if (opts?.hasRoofBeacon) {
      const taxiMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
      addPart(parent, 0.58, 0.18, 0.28, 0, roofH + 0.08, hullPack.cabinZ * bl, taxiMat);
      if (detailed) {
        addPart(parent, 0.64, 0.04, 0.32, 0, roofH + 0.01, hullPack.cabinZ * bl, mats.darkTrimMat);
      }
    }
    if (opts?.hasCargoBox) {
      const cargoMat = new THREE.MeshStandardMaterial({ color: 0xe6eaf0, metalness: 0.15, roughness: 0.55 });
      const boxH = bh * 0.98;
      const boxCenterY = 0.89 * scaleY + boxH * 0.5;
      addPart(parent, bw * 0.92, boxH, bl * 0.64, 0, boxCenterY, -bl * 0.17, cargoMat);
      if (detailed) {
        addPart(parent, bw * 0.94, 0.07, bl * 0.65, 0, boxCenterY + boxH * 0.48, -bl * 0.17, mats.darkTrimMat);
        addPart(parent, bw * 0.94, 0.07, bl * 0.65, 0, boxCenterY - boxH * 0.46, -bl * 0.17, mats.darkTrimMat);
      }
    }
    if (opts?.isBus) {
      const signMat = new THREE.MeshBasicMaterial({ color: 0xffc857 });
      addPart(parent, bw * 0.68, 0.16, 0.06, 0, roofH - 0.12, bl * 0.465, signMat);
      addPart(parent, bw * 0.54, 0.12, 1.1, 0, roofH + 0.11, -bl * 0.12, mats.darkTrimMat);
      if (detailed) {
        addPart(parent, bw * 0.54, 0.12, 1.0, 0, roofH + 0.11, bl * 0.2, mats.darkTrimMat);
      }
    }
  };
  addCivilianExtras(lod0Body, true);

  // ==================== LOD1: Lightweight Curved Lofted Hull ====================
  const hullMesh1 = new THREE.Mesh(lod1Pack.hullGeo, bodyMat);
  hullMesh1.scale.set(bw + widthBoost * 0.35, scaleY, scaleZ);
  const canopyMesh1 = new THREE.Mesh(lod1Pack.canopyGeo, carGlassMat);
  canopyMesh1.scale.set(bw + widthBoost * 0.1, scaleY, scaleZ);
  lod1Body.add(hullMesh1, canopyMesh1);
  addCivilianExtras(lod1Body, false);

  // ==================== LOD2: 3-5 Box Proxy Silhouette ====================
  addPart(lod2Body, bw, bh * 0.85, bl, 0, bh * 0.55, 0, bodyMat);
  if (opts?.hasCargoBox) {
    addPart(lod2Body, bw * 0.95, bh * 1.15, bl * 0.64, 0, bh * 1.05, -bl * 0.16, mats.stripeMat);
  } else {
    addPart(lod2Body, bw * 0.78, bh * 0.58, bl * 0.52, 0, roofH * 0.88, hullPack.cabinZ * bl, carGlassMat);
  }

  // ==================== Wheels (Hero Detailed 5-Spoke + Fleet Lightweight 5-Spoke + LOD1 Simple) ====================
  const wheels: THREE.Mesh[] = [];
  const lod1WheelMeshes: THREE.Object3D[] = [];
  const frontKnuckles: THREE.Group[] = [];
  const wheelX = bw * 0.415 + widthBoost * 0.24;
  const wheelScale = hSpec.tireScale * Math.sqrt(scaleY);

  const lod0Wheels = new THREE.Group();
  const lod1Wheels = new THREE.Group();
  lod1Wheels.visible = false;
  g.add(lod0Wheels, lod1Wheels);

  const rimMat = new THREE.MeshStandardMaterial({
    color: kind === 'player' ? rimColorHex : copVariant === 'cross' ? 0xd9dee8 : 0x9aa3b4,
    metalness: 0.85,
    roughness: 0.2,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: kind === 'player' ? 0xd93025 : copVariant === 'cross' ? 0xff2a3d : 0x333742,
    metalness: 0.35,
    roughness: 0.4,
  });

  const tireGeo0 = isHero ? WHEEL_TIRE_GEO : WHEEL_TIRE_FLEET_GEO;
  const barrelGeo0 = isHero ? WHEEL_BARREL_GEO : WHEEL_BARREL_FLEET_GEO;
  const hubGeo0 = isHero ? WHEEL_HUB_GEO : WHEEL_HUB_FLEET_GEO;
  const rotorGeo0 = isHero ? WHEEL_ROTOR_GEO : WHEEL_ROTOR_FLEET_GEO;

  for (const sx of [-1, 1]) {
    for (const wzNorm of [hSpec.wheelZRear, hSpec.wheelZFront]) {
      const wz = wzNorm * bl;
      // LOD0 wheel assembly
      const knuckle = new THREE.Group();
      knuckle.position.set(sx * wheelX, 0.418 * wheelScale, wz);
      knuckle.scale.setScalar(wheelScale);

      const caliper = new THREE.Mesh(WHEEL_CALIPER_GEO, caliperMat);
      caliper.position.set(-sx * 0.03, 0.09, wz > 0 ? -0.09 : 0.09);
      knuckle.add(caliper);

      const spinGroup = new THREE.Group();
      const tire = new THREE.Mesh(tireGeo0, mats.tireMat);
      const barrel = new THREE.Mesh(barrelGeo0, rimMat);
      barrel.position.x = sx * 0.12;
      const hub = new THREE.Mesh(hubGeo0, rimMat);
      const rotor = new THREE.Mesh(rotorGeo0, chromeMat);
      spinGroup.add(tire, barrel, hub, rotor);

      for (let sp = 0; sp < 5; sp++) {
        const spoke = new THREE.Mesh(WHEEL_SPOKE_GEO, rimMat);
        const ang = (sp * Math.PI * 2) / 5;
        spoke.position.set(sx * 0.12, Math.cos(ang) * 0.115, Math.sin(ang) * 0.115);
        spoke.rotation.x = ang;
        spinGroup.add(spoke);
      }
      // Wheel center-cap emblems strictly on Hero cars (player + nearest rivals/racers)
      if (isHero) {
        const capBadge = new THREE.Mesh(BADGE_CAP_GEO, getBrandBadgeMat(resolvedBrandId));
        capBadge.position.set(sx * 0.145, 0, 0);
        capBadge.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
        spinGroup.add(capBadge);
        badgeCount++;
      }

      knuckle.add(spinGroup);
      lod0Wheels.add(knuckle);
      if (wz > 0) frontKnuckles.push(knuckle);
      wheels.push(spinGroup as unknown as THREE.Mesh);

      // LOD1 simple 10-seg cylindrical wheel
      const simpleGroup = new THREE.Group();
      simpleGroup.position.set(sx * wheelX, 0.41 * wheelScale, wz);
      simpleGroup.scale.setScalar(wheelScale);
      const simpleTire = new THREE.Mesh(WHEEL_TIRE_SIMPLE_GEO, mats.tireMat);
      const simpleCap = new THREE.Mesh(SHARED_BOX_GEO, rimMat);
      simpleCap.scale.set(0.29, 0.34, 0.34);
      simpleGroup.add(simpleTire, simpleCap);
      lod1Wheels.add(simpleGroup);
      lod1WheelMeshes.push(simpleGroup);
    }
  }

  // ==================== Lights Anchored to Bumper Contours Across All LODs ====================
  const carHeadMat = new THREE.MeshBasicMaterial({ color: 0xb8bfcc });
  const carTailMat = new THREE.MeshBasicMaterial({ color: 0x8a1019 });
  const carRevMat = new THREE.MeshBasicMaterial({ color: 0x262930 });
  const leftIndMat = new THREE.MeshBasicMaterial({ color: 0x4b2f0b });
  const rightIndMat = new THREE.MeshBasicMaterial({ color: 0x4b2f0b });
  const headGlows: THREE.Sprite[] = [];
  const tailGlows: THREE.Sprite[] = [];
  const leftIndGlows: THREE.Sprite[] = [];
  const rightIndGlows: THREE.Sprite[] = [];

  const headY = isUtilityBody ? Math.min(1.02, fLowY + fSpanY * 0.62) : Math.min(0.86, fLowY + fSpanY * 0.62);
  const fogY = fLowY + fSpanY * (isUtilityBody ? 0.24 : 0.22);
  const tailY = isUtilityBody ? Math.min(1.08, rLowY + rSpanY * 0.70) : Math.min(1.06, rLowY + rSpanY * 0.70);
  const headX = isUtilityBody ? Math.min(bw * 0.34, fHalfW * 0.70) : Math.min(bw * 0.30, fHalfW * 0.62);
  const tailX = isUtilityBody ? Math.min(bw * 0.35, rHalfW * 0.72) : Math.min(bw * 0.31, rHalfW * 0.64);
  const headZ = bl * (isUtilityBody ? 0.504 : 0.492);
  const tailZ = -bl * (isUtilityBody ? 0.504 : 0.494);
  const headLensW = bw * (isUtilityBody ? 0.165 : 0.125);
  const headLensH = isUtilityBody ? 0.105 : 0.064;
  const fogLensW = bw * (isUtilityBody ? 0.092 : 0.068);
  const fogLensH = isUtilityBody ? 0.064 : 0.042;
  const tailLensW = bw * (isUtilityBody ? 0.195 : 0.165);
  const tailLensH = isUtilityBody ? 0.102 : 0.064;
  const indW = bw * (isUtilityBody ? 0.076 : 0.064);
  const indH = isUtilityBody ? 0.068 : 0.052;
  const indFrontX = Math.min(isUtilityBody ? headX + headLensW * 0.50 : headX + bw * 0.078, fHalfW * 0.86);
  const indRearX = Math.min(isUtilityBody ? tailX + tailLensW * 0.48 : tailX + bw * 0.084, rHalfW * 0.86);

  for (const sx of [-1, 1]) {
    const hBezel = addPart(lod0Body, headLensW + bw * 0.025, headLensH + 0.026, 0.055, sx * headX, headY, headZ - 0.016, mats.darkTrimMat);
    const hLens = addPart(lod0Body, headLensW, headLensH, 0.052, sx * headX, headY, headZ + (isUtilityBody ? 0.008 : 0), carHeadMat);
    const fLens = addPart(lod0Body, fogLensW, fogLensH, 0.048, sx * headX * 0.96, fogY, headZ + (isUtilityBody ? 0.012 : 0.004), carHeadMat);
    if (!isUtilityCab) {
      const yaw = isUtilityBody ? 0.08 : 0.22;
      hBezel.rotation.y = sx * yaw;
      hLens.rotation.y = sx * yaw;
      fLens.rotation.y = sx * yaw;
    }
    const hg = makeGlowSprite(mats.glowTex, 0xfff3d4, 1.35);
    hg.position.set(sx * headX, headY, bl * 0.525);
    hg.visible = false;
    bodyRoot.add(hg);
    headGlows.push(hg);

    const tBezel = addPart(lod0Body, tailLensW + bw * 0.026, tailLensH + 0.028, 0.055, sx * tailX, tailY, tailZ + 0.016, mats.darkTrimMat);
    const tLens = addPart(lod0Body, tailLensW, tailLensH, 0.052, sx * tailX, tailY, tailZ - (isUtilityBody ? 0.008 : 0), carTailMat);
    const rLens = addPart(lod0Body, bw * (isUtilityBody ? 0.074 : 0.054), isUtilityBody ? 0.048 : 0.034, 0.05, sx * tailX * 0.70, tailY - 0.038, tailZ - (isUtilityBody ? 0.012 : 0.002), carRevMat);
    const indMat = sx < 0 ? rightIndMat : leftIndMat; // model +X is left in heading=+Z frame
    const indF = addPart(lod0Body, indW, indH, 0.058, sx * indFrontX, headY + 0.005, headZ - (isUtilityBody ? 0.004 : 0.015), indMat);
    const indR = addPart(lod0Body, indW + bw * 0.006, indH + 0.004, 0.058, sx * indRearX, tailY + 0.005, tailZ + (isUtilityBody ? 0.004 : 0.008), indMat);
    if (!isUtilityCab) {
      const tYaw = isUtilityBody ? 0.07 : 0.16;
      tBezel.rotation.y = -sx * tYaw;
      tLens.rotation.y = -sx * tYaw;
      rLens.rotation.y = -sx * tYaw;
      indF.rotation.y = sx * (isUtilityBody ? 0.12 : 0.24);
      indR.rotation.y = -sx * (isUtilityBody ? 0.10 : 0.18);
    }

    // LOD1 simplified light bars & corner turn indicators
    addPart(lod1Body, headLensW * 1.1, Math.max(0.074, headLensH * 0.85), 0.052, sx * headX, headY, bl * (isUtilityBody ? 0.503 : 0.49), carHeadMat);
    addPart(lod1Body, tailLensW * 1.05, Math.max(0.074, tailLensH * 0.85), 0.052, sx * tailX, tailY, -bl * (isUtilityBody ? 0.503 : 0.49), carTailMat);
    addPart(lod1Body, indW * 1.1, indH * 1.1, 0.056, sx * indFrontX, headY, bl * (isUtilityBody ? 0.501 : 0.486), indMat);
    addPart(lod1Body, indW * 1.12, indH * 1.1, 0.056, sx * indRearX, tailY, -bl * (isUtilityBody ? 0.501 : 0.486), indMat);

    // LOD2 corner blinker modules built into bumper ends
    addPart(lod2Body, bw * 0.14, 0.09, 0.068, sx * bw * 0.42, headY, bl * 0.505, indMat);
    addPart(lod2Body, bw * 0.14, 0.09, 0.068, sx * bw * 0.42, tailY, -bl * 0.505, indMat);

    // Night & distant-LOD amber turn-signal glow sprites
    const igF = makeGlowSprite(mats.glowTex, 0xffa818, 0.85);
    igF.position.set(sx * indFrontX, headY + 0.005, bl * 0.522);
    igF.visible = false;
    bodyRoot.add(igF);

    const igR = makeGlowSprite(mats.glowTex, 0xffa818, 0.85);
    igR.position.set(sx * indRearX, tailY + 0.005, -bl * 0.522);
    igR.visible = false;
    bodyRoot.add(igR);

    if (sx > 0) {
      leftIndGlows.push(igF, igR);
    } else {
      rightIndGlows.push(igF, igR);
    }

    const tg = makeGlowSprite(mats.glowTex, 0xd91818, 0.58);
    tg.position.set(sx * tailX, tailY, -bl * 0.518);
    bodyRoot.add(tg);
    tailGlows.push(tg);
  }

  // LOD2 full-width light strips (2 boxes)
  addPart(lod2Body, bw * 0.68, 0.09, 0.06, 0, headY, bl * 0.502, carHeadMat);
  addPart(lod2Body, bw * 0.68, 0.09, 0.06, 0, tailY, -bl * 0.502, carTailMat);

  let headBeamCone: THREE.Mesh | undefined;
  let headlightsForward = true;
  if (kind === 'player' || kind === 'cop') {
    const beamGeo = new THREE.ConeGeometry(4.4, 24, 14, 1, true);
    beamGeo.translate(0, -12, 0);
    // Rotate -PI/2 around X so base (-Y) projects forward (+Z) ahead of vehicle
    beamGeo.rotateX(-Math.PI / 2);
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
    headBeamCone.position.set(0, headY + 0.04, bl * 0.5);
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
    wheels,
    rimMat,
    frontKnuckles,
    bodyRoot,
    vinylTex,
    headMat: carHeadMat,
    headGlows,
    headBeamCone,
    tailMat: carTailMat,
    tailGlows,
    revMat: carRevMat,
    leftIndMat,
    rightIndMat,
    leftIndGlows,
    rightIndGlows,
    lod0Group: lod0Body,
    lod1Group: lod1Body,
    lod2Group: lod2Body,
    lod0Wheels,
    lod1Wheels,
    lod1WheelMeshes,
    currentLod: 0,
    badgeCount,
    headlightsForward,
    hasSculptedHull: true,
  };

  if (kind === 'cop') {
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.2, roughness: 0.4 });
    const silverMat = new THREE.MeshStandardMaterial({ color: 0xd0d7e4, metalness: 0.75, roughness: 0.22 });
    const navyMat = new THREE.MeshStandardMaterial({ color: 0x163878, metalness: 0.45, roughness: 0.35 });
    const rbMat = new THREE.MeshBasicMaterial({ color: 0xff2a3d });
    const bbMat = new THREE.MeshBasicMaterial({ color: 0x2a6bff });
    ud.redMat = rbMat;
    ud.blueMat = bbMat;

    const barZ = hullPack.cabinZ * bl;
    if (copVariant === 'civic') {
      // PVPD Patrol Cruiser: black & white livery + pushbar + roof lightbar
      addPart(lod0Body, bw * 0.94, 0.34, bl * 0.32, 0, midBeltY * 0.65, 0, whiteMat);
      addPart(lod0Body, bw * 0.54, 0.06, bl * 0.2, 0, roofH + 0.025, barZ, whiteMat);
      addPart(lod0Body, bw * 0.68, 0.32, 0.14, 0, grilleY + 0.05, bl * 0.505, mats.darkTrimMat);
      for (const sx of [-0.28, 0.28]) {
        addPart(lod0Body, 0.09, 0.40, 0.16, sx, grilleY + 0.08, bl * 0.51, mats.darkTrimMat);
      }
      ud.redBar = addPart(lod0Body, 0.64, 0.13, 0.28, -0.4, roofH + 0.1, barZ, rbMat);
      ud.blueBar = addPart(lod0Body, 0.64, 0.13, 0.28, 0.4, roofH + 0.1, barZ, bbMat);
      ud.redGlow = makeGlowSprite(mats.glowTex, 0xff2a3d, 6.8);
      ud.blueGlow = makeGlowSprite(mats.glowTex, 0x2a6bff, 6.8);
      ud.redGlow.position.set(-0.42, roofH + 0.18, barZ);
      ud.blueGlow.position.set(0.42, roofH + 0.18, barZ);
    } else if (copVariant === 'interceptor') {
      addPart(lod0Body, bw * 0.94, 0.16, bl * 0.46, 0, midBeltY * 0.66, 0, silverMat);
      addPart(lod0Body, 0.14, 0.05, bl * 0.54, -0.22, hoodY + 0.015, bl * 0.04, silverMat);
      addPart(lod0Body, 0.14, 0.05, bl * 0.54, 0.22, hoodY + 0.015, bl * 0.04, silverMat);
      ud.redBar = addPart(lod0Body, 0.56, 0.1, 0.22, -0.34, roofH + 0.08, barZ, rbMat);
      ud.blueBar = addPart(lod0Body, 0.56, 0.1, 0.22, 0.34, roofH + 0.08, barZ, bbMat);
      ud.redGlow = makeGlowSprite(mats.glowTex, 0xff2a3d, 7.0);
      ud.blueGlow = makeGlowSprite(mats.glowTex, 0x2a6bff, 7.0);
      ud.redGlow.position.set(-0.36, roofH + 0.16, barZ);
      ud.blueGlow.position.set(0.36, roofH + 0.16, barZ);
    } else if (copVariant === 'state') {
      addPart(lod0Body, bw * 0.32, 0.06, 0.48, -0.26, hoodY + 0.015, bl * 0.24, mats.darkTrimMat);
      addPart(lod0Body, bw * 0.32, 0.06, 0.48, 0.26, hoodY + 0.015, bl * 0.24, mats.darkTrimMat);
      ud.redBar = addPart(lod0Body, 0.4, 0.08, 0.1, -0.32, grilleY + 0.08, bl * 0.495, rbMat);
      ud.blueBar = addPart(lod0Body, 0.4, 0.08, 0.1, 0.32, grilleY + 0.08, bl * 0.495, bbMat);
      ud.redGlow = makeGlowSprite(mats.glowTex, 0xff2a3d, 6.2);
      ud.blueGlow = makeGlowSprite(mats.glowTex, 0x2a6bff, 6.2);
      ud.redGlow.position.set(-0.34, roofH - 0.08, bl * 0.18);
      ud.blueGlow.position.set(0.34, roofH - 0.08, bl * 0.18);
    } else if (copVariant === 'federal') {
      addPart(lod0Body, bw * 0.14, 0.055, bl * 0.62, -0.22, hoodY + 0.01, bl * 0.05, navyMat);
      addPart(lod0Body, bw * 0.14, 0.055, bl * 0.62, 0.22, hoodY + 0.01, bl * 0.05, navyMat);
      addPart(lod0Body, bw * 0.94, 0.18, bl * 0.26, 0, midBeltY * 0.65, 0, navyMat);
      ud.redBar = addPart(lod0Body, 0.54, 0.09, 0.2, -0.32, roofH + 0.07, barZ, rbMat);
      ud.blueBar = addPart(lod0Body, 0.54, 0.09, 0.2, 0.32, roofH + 0.07, barZ, bbMat);
      ud.redGlow = makeGlowSprite(mats.glowTex, 0xff2a3d, 7.2);
      ud.blueGlow = makeGlowSprite(mats.glowTex, 0x2a6bff, 7.2);
      ud.redGlow.position.set(-0.36, roofH + 0.14, barZ);
      ud.blueGlow.position.set(0.36, roofH + 0.14, barZ);
    } else if (copVariant === 'cross') {
      addPart(lod0Body, 0.18, 0.05, bl * 0.66, -0.2, hoodY + 0.01, bl * 0.06, silverMat);
      addPart(lod0Body, 0.18, 0.05, bl * 0.66, 0.2, hoodY + 0.01, bl * 0.06, silverMat);
      addPart(lod0Body, 0.16, 0.05, bl * 0.22, -0.2, roofH + 0.02, barZ, silverMat);
      addPart(lod0Body, 0.16, 0.05, bl * 0.22, 0.2, roofH + 0.02, barZ, silverMat);
      addPart(lod0Body, bw * 0.98, 0.12, 0.22, 0, midBeltY * 0.62, 0, silverMat);
      ud.redBar = addPart(lod0Body, 0.56, 0.1, 0.22, -0.34, roofH + 0.08, barZ, rbMat);
      ud.blueBar = addPart(lod0Body, 0.56, 0.1, 0.22, 0.34, roofH + 0.08, barZ, bbMat);
      ud.redGlow = makeGlowSprite(mats.glowTex, 0xff2a3d, 8.2);
      ud.blueGlow = makeGlowSprite(mats.glowTex, 0x2a6bff, 8.2);
      ud.redGlow.position.set(-0.38, roofH + 0.16, barZ);
      ud.blueGlow.position.set(0.38, roofH + 0.16, barZ);
    } else if (copVariant === 'swat') {
      addPart(lod0Body, bw * 0.9, 0.58, 0.22, 0, grilleY + 0.14, bl * 0.51, mats.darkTrimMat);
      addPart(lod0Body, bw * 0.96, 0.22, bl * 0.54, 0, midBeltY * 0.72, -bl * 0.08, mats.darkTrimMat);
      addPart(lod0Body, bw * 0.84, 0.15, 0.22, 0, headY + 0.22, bl * 0.51, chromeMat);
      ud.redBar = addPart(lod0Body, 0.72, 0.16, 0.3, -0.46, roofH + 0.1, bl * 0.24, rbMat);
      ud.blueBar = addPart(lod0Body, 0.72, 0.16, 0.3, 0.46, roofH + 0.1, bl * 0.24, bbMat);
      ud.redGlow = makeGlowSprite(mats.glowTex, 0xff2a3d, 7.8);
      ud.blueGlow = makeGlowSprite(mats.glowTex, 0x2a6bff, 7.8);
      ud.redGlow.position.set(-0.48, roofH + 0.2, bl * 0.24);
      ud.blueGlow.position.set(0.48, roofH + 0.2, bl * 0.24);
    } else {
      addPart(lod0Body, bw * 0.86, 0.52, 0.22, 0, grilleY + 0.1, bl * 0.51, mats.darkTrimMat);
      addPart(lod0Body, bw * 0.92, 0.15, 0.24, 0, headY + 0.16, bl * 0.52, chromeMat);
      for (const sx of [-0.44, 0, 0.44]) {
        addPart(lod0Body, 0.11, 0.62, 0.2, sx, grilleY + 0.12, bl * 0.52, mats.darkTrimMat);
      }
      ud.redBar = addPart(lod0Body, 0.72, 0.16, 0.32, -0.46, roofH + 0.1, barZ, rbMat);
      ud.blueBar = addPart(lod0Body, 0.72, 0.16, 0.32, 0.46, roofH + 0.1, barZ, bbMat);
      ud.redGlow = makeGlowSprite(mats.glowTex, 0xff2a3d, 7.6);
      ud.blueGlow = makeGlowSprite(mats.glowTex, 0x2a6bff, 7.6);
      ud.redGlow.position.set(-0.48, roofH + 0.2, barZ);
      ud.blueGlow.position.set(0.48, roofH + 0.2, barZ);
    }
    // Cop roof strobes visible on LOD1 and LOD2 too
    addPart(lod1Body, 0.56, 0.12, 0.24, -0.36, roofH + 0.08, barZ, rbMat);
    addPart(lod1Body, 0.56, 0.12, 0.24, 0.36, roofH + 0.08, barZ, bbMat);
    addPart(lod2Body, bw * 0.36, 0.14, 0.26, -bw * 0.2, roofH + 0.1, 0, rbMat);
    addPart(lod2Body, bw * 0.36, 0.14, 0.26, bw * 0.2, roofH + 0.1, 0, bbMat);
    bodyRoot.add(ud.redGlow, ud.blueGlow);
  }

  if (kind === 'player') {
    const flames: THREE.Sprite[] = [];
    for (const sx of [-1, 1]) {
      const outer = makeGlowSprite(mats.glowTex, 0xff8a2b, 3.8);
      outer.position.set(sx * bw * 0.26, Math.max(0.22, rLowY + 0.03), -bl * 0.56);
      outer.visible = false;
      const core = makeGlowSprite(mats.glowTex, 0x9ef6ff, 2.5);
      core.position.set(sx * bw * 0.26, Math.max(0.22, rLowY + 0.03), -bl * 0.54);
      core.visible = false;
      bodyRoot.add(outer, core);
      flames.push(outer, core);
    }
    ud.flames = flames;
  }

  // Per-fictional-model distinct exterior cues (zero real brand names)
  if (opts?.carId === 'valken-gtr46') {
    for (const sx of [-0.22, 0.22]) {
      addPart(lod0Body, 0.28, 0.15, 0.08, sx, grilleY + 0.06, bl * 0.498, mats.darkTrimMat);
    }
    addPart(lod0Body, 0.86, 0.045, 0.5, 0, hoodY + 0.01, bl * 0.24, mats.darkTrimMat);
  } else if (
    opts?.carId === 'ironbound-stallion' ||
    opts?.carId === 'ironbound-brute' ||
    opts?.carId === 'ironbound-gtx'
  ) {
    if (opts?.carId === 'ironbound-gtx') {
      for (const sx of [-0.24, 0.24]) {
        addPart(lod0Body, 0.3, 0.13, 0.08, sx, grilleY + 0.02, bl * 0.498, mats.darkTrimMat);
        addPart(lod0Body, 0.22, 0.06, 0.42, sx, hoodY + 0.015, bl * 0.22, mats.darkTrimMat);
      }
    } else {
      addPart(lod0Body, 0.6, 0.1, 0.62, 0, hoodY + 0.02, bl * 0.2, mats.darkTrimMat);
    }
  } else if (opts?.carId === 'veloce-gt400') {
    addPart(lod0Body, 0.16, 0.035, bl * 0.68, -0.18, hoodY + 0.015, bl * 0.06, mats.stripeMat);
    addPart(lod0Body, 0.16, 0.035, bl * 0.68, 0.18, hoodY + 0.015, bl * 0.06, mats.stripeMat);
    addPart(lod0Body, bw * 0.52, 0.06, 0.82, 0, roofH - 0.12, -bl * 0.24, mats.darkTrimMat);
  } else if (opts?.carId === 'solstice-elara') {
    for (const sx of [-1, 1]) {
      addPart(lod0Body, 0.1, 0.24, 0.66, sx * (bw * 0.48), midBeltY * 0.62, -bl * 0.08, mats.darkTrimMat);
    }
  } else if (
    opts?.carId === 'valken-tt32' ||
    opts?.carId === 'tarmac-is30' ||
    opts?.carId === 'stahlwerk-c50'
  ) {
    addPart(lod0Body, bw * 0.52, 0.14, 0.08, 0, grilleY + 0.02, bl * 0.495, chromeMat);
  } else if (
    opts?.carId === 'valken-v10r' ||
    opts?.carId === 'aegis-tempesta' ||
    opts?.carId === 'solstice-720x' ||
    opts?.carId === 'stahlwerk-gtz'
  ) {
    for (const sx of [-1, 1]) {
      addPart(lod0Body, 0.08, 0.3, 0.82, sx * (bw * 0.49), midBeltY * 0.64, -bl * 0.1, mats.darkTrimMat);
    }
  } else if (
    opts?.carId === 'kurogane-kyu4' ||
    opts?.carId === 'tarmac-lance9' ||
    opts?.carId === 'borealis-b4'
  ) {
    addPart(lod0Body, bw * 0.54, 0.14, 0.09, 0, grilleY, bl * 0.498, chromeMat);
  }

  // Spoilers (0: clean deck, 1: ducktail lip, 2: street wing, 3: GT swan-neck)
  if (spoilerStyle === 1) {
    addPart(lod0Body, bw * 0.86, 0.11, 0.24, 0, deckY + 0.03, -bl * 0.45, bodyMat);
  } else if (spoilerStyle === 2) {
    addPart(lod0Body, bw * 0.92, 0.065, 0.42, 0, deckY + 0.38, -bl * 0.44, bodyMat);
    addPart(lod0Body, 0.08, 0.34, 0.12, -bw * 0.34, deckY + 0.18, -bl * 0.44, mats.darkTrimMat);
    addPart(lod0Body, 0.08, 0.34, 0.12, bw * 0.34, deckY + 0.18, -bl * 0.44, mats.darkTrimMat);
  } else if (spoilerStyle === 3) {
    addPart(lod0Body, bw * 1.08, 0.065, 0.5, 0, deckY + 0.54, -bl * 0.46, mats.darkTrimMat);
    addPart(lod0Body, 0.07, 0.48, 0.15, -bw * 0.36, deckY + 0.28, -bl * 0.44, mats.darkTrimMat);
    addPart(lod0Body, 0.07, 0.48, 0.15, bw * 0.36, deckY + 0.28, -bl * 0.44, mats.darkTrimMat);
    for (const sx of [-1, 1]) {
      addPart(lod0Body, 0.05, 0.2, 0.54, sx * bw * 0.54, deckY + 0.54, -bl * 0.46, bodyMat);
    }
  }

  if (kind === 'remote') {
    const marker = makeGlowSprite(mats.glowTex, 0x7fe6ff, 6);
    marker.position.set(0, 4, 0);
    g.add(marker);
  }

  ud.lodTris = [
    computeObjectTris(lod0Body) + computeObjectTris(lod0Wheels),
    computeObjectTris(lod1Body) + computeObjectTris(lod1Wheels),
    computeObjectTris(lod2Body),
  ];

  g.userData = ud;
  tagVehicleTree(g);
  scene.add(g);
  return g;
}

export function updateVehicleLod(
  car: THREE.Group,
  distSq: number,
  preset: QualityPreset,
  isPlayer = false,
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
    }
    car.visible = true;
    return ud.lodTris[0];
  }

  const mult = preset === 'low' ? 0.72 : preset === 'high' ? 1.25 : 1.0;
  const d1 = TUNING.lodDistances.lod1 * mult;
  const d2 = TUNING.lodDistances.lod2 * mult;
  const dc = TUNING.lodDistances.cull * (preset === 'low' ? 0.82 : 1.0);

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
    if (ud.headGlows) {
      for (let i = 0; i < ud.headGlows.length; i++) {
        if (targetLod === 2) ud.headGlows[i].visible = false;
      }
    }
    if (ud.tailGlows) {
      for (let i = 0; i < ud.tailGlows.length; i++) {
        if (targetLod === 2) ud.tailGlows[i].visible = false;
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
    ...BADGE_MAT_CACHE.values(),
  ]);
  g.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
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
  } else if (lod === 1 && ud.lod1WheelMeshes) {
    for (let i = 0; i < ud.lod1WheelMeshes.length; i++) {
      ud.lod1WheelMeshes[i].rotation.x += rollDeltaRad;
    }
  }
}

export function flashCopLights(car: THREE.Group, time: number, phase: number): void {
  const ud = car.userData as CarMeshUserData;
  if (!ud.redMat || !ud.blueMat || !ud.redGlow || !ud.blueGlow) return;
  const active = ((time * 8 + phase) | 0) % 2;
  ud.redMat.color.setHex(active ? 0xff2a3d : 0x2a0a0e);
  ud.blueMat.color.setHex(active ? 0x0a1633 : 0x2a6bff);
  ud.redGlow.visible = !!active;
  ud.blueGlow.visible = !active;
}

export function setPatrolLightsOff(car: THREE.Group): void {
  const ud = car.userData as CarMeshUserData;
  if (ud.redGlow) ud.redGlow.visible = false;
  if (ud.blueGlow) ud.blueGlow.visible = false;
  if (ud.redMat) ud.redMat.color.setHex(0x2a0a0e);
  if (ud.blueMat) ud.blueMat.color.setHex(0x0a1633);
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
): void {
  const ud = car.userData as CarMeshUserData | undefined;
  if (!ud) return;

  if (ud.headMat) {
    ud.headMat.color.setHex(highBeams ? 0xffffff : headlights ? 0xfff2cf : 0x727885);
  }
  const lod = ud.currentLod ?? 0;
  if (ud.headGlows) {
    const showGlow = (headlights || highBeams) && lod >= 0 && lod < 2;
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
  if (ud.tailMat) {
    ud.tailMat.color.setHex(braking ? 0xff2838 : headlights ? 0xc41826 : 0x4f0b12);
  }
  if (ud.tailGlows) {
    const showTail = (braking || headlights) && lod >= 0 && lod < 2;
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
  if (ud.revMat) {
    ud.revMat.color.setHex(reversing ? 0xf6f8ff : 0x262930);
  }
  const blinkOn = Math.floor(timeSec * TUNING.signalHz * 2) % 2 === 0;
  const leftActive = (leftInd || hazard) && blinkOn;
  const rightActive = (rightInd || hazard) && blinkOn;
  if (ud.leftIndMat) {
    ud.leftIndMat.color.setHex(leftActive ? 0xffb01c : 0x3a2408);
  }
  if (ud.rightIndMat) {
    ud.rightIndMat.color.setHex(rightActive ? 0xffb01c : 0x3a2408);
  }
  const allowIndGlow = lod >= 1 || nightFactor > 0.12;
  const indScale = lod >= 1 ? 1.15 : 0.78;
  const indOpacity = lod >= 1 ? 0.88 : 0.55 + 0.35 * nightFactor;
  if (ud.leftIndGlows) {
    const showLeft = leftActive && allowIndGlow && lod >= 0;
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
    const showRight = rightActive && allowIndGlow && lod >= 0;
    for (let i = 0; i < ud.rightIndGlows.length; i++) {
      const sp = ud.rightIndGlows[i];
      sp.visible = showRight;
      if (showRight) {
        sp.scale.set(indScale, indScale, 1);
        sp.material.opacity = indOpacity;
      }
    }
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
      // Weathered Rockport charcoal tarmac road surface (calibrated for lit MeshStandardMaterial)
      x.fillStyle = '#3c3f49';
      x.fillRect(0, 0, w, h);
      for (let i = 0; i < 1600; i++) {
        x.fillStyle = i % 2 === 0 ? `rgba(255,255,255,${Math.random() * 0.055})` : `rgba(0,0,0,${Math.random() * 0.08})`;
        x.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      // Subtle tire wear ruts along lanes
      x.fillStyle = 'rgba(20,22,28,0.18)';
      x.fillRect(0, 14, w, 10);
      x.fillRect(0, h - 24, w, 10);
      x.fillRect(14, 0, 10, h);
      x.fillRect(w - 24, 0, 10, h);

      // Concrete curbs & warm stone sidewalks surrounding the city block
      x.fillStyle = '#7b7870';
      x.fillRect(36, 36, 440, 440);
      x.fillStyle = '#65635d';
      x.fillRect(42, 42, 428, 428);
      // Warm autumn grass/dirt inner lot ground instead of flat purple
      x.fillStyle = '#47503b';
      x.fillRect(54, 54, 404, 404);

      // Crisp double amber centerlines stopping cleanly before intersections
      x.fillStyle = '#cf9438';
      x.fillRect(48, 0, w - 96, 1);
      x.fillRect(48, 511, w - 96, 1);
      x.fillRect(0, 48, 1, h - 96);
      x.fillRect(511, 48, 1, h - 96);

      x.fillStyle = '#e4e2da';
      for (let i = 48; i < w - 48; i += 44) {
        x.fillRect(i, 19, 20, 2);
        x.fillRect(i, 491, 20, 2);
        x.fillRect(19, i, 2, 20);
        x.fillRect(491, i, 2, 20);
      }
      // Painted crosswalk stripes near intersections
      x.fillStyle = 'rgba(228,225,215,0.56)';
      for (let c = 6; c < 34; c += 7) {
        x.fillRect(40, c, 7, 3);
        x.fillRect(465, c, 7, 3);
        x.fillRect(c, 40, 3, 7);
        x.fillRect(c, 465, 3, 7);
      }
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
    const bumpStrength = 0.95;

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

        // Roughness detail: subtle tire-wear smoothness + smooth damp asphalt sheen variation
        const hC = height[y * size + x];
        const patch = 0.5 + 0.5 * Math.sin((x / size) * Math.PI * 4) * Math.cos((y / size) * Math.PI * 2);
        const roughByte = Math.max(162, Math.min(242, Math.round(224 - hC * 32 - patch * 22)));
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
  mat.customProgramCacheKey = () => (isGlassTower ? 'redline-win-glass-v2' : 'redline-win-std-v2');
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
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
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
  windowUniforms: BuildingWindowUniforms;
  poleGeo: THREE.BoxGeometry;
  poleMat: THREE.MeshBasicMaterial;
  treeTrunkGeo: THREE.BufferGeometry;
  treeCrownGeo: THREE.BufferGeometry;
  treeTrunkMat: THREE.MeshStandardMaterial;
  treeCrownMat: THREE.MeshStandardMaterial;
  treeLeafColors: number[];
} {
  // 0: Sleek Glass Curtain Financial Tower
  const glassTex = makeCanvasTexture(
    128,
    128,
    (x, w, h) => {
      x.fillStyle = '#243140';
      x.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 16) {
        x.fillStyle = '#47505c';
        x.fillRect(0, y, w, 3);
        for (let i = 0; i < w; i += 16) {
          x.fillStyle = (i + y) % 32 === 0 ? '#314559' : '#2a3a4c';
          x.fillRect(i + 1, y + 3, 14, 12);
          if (Math.random() < 0.14) {
            x.fillStyle = 'rgba(255,216,155,0.42)';
            x.fillRect(i + 2, y + 5, 11, 8);
          }
        }
      }
    },
    maxAniso,
  );
  glassTex.wrapS = glassTex.wrapT = THREE.RepeatWrapping;

  // 1: Urban Brick & Limestone Mid-Rise
  const brickTex = makeCanvasTexture(
    128,
    128,
    (x, w, h) => {
      x.fillStyle = '#5c4b41';
      x.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 16) {
        x.fillStyle = '#706558';
        x.fillRect(0, y, w, 2);
        for (let i = 6; i < w; i += 20) {
          x.fillStyle = '#242930';
          x.fillRect(i, y + 4, 10, 9);
          if (Math.random() < 0.22) {
            x.fillStyle = 'rgba(255,204,132,0.5)';
            x.fillRect(i + 1, y + 5, 8, 7);
          }
        }
      }
    },
    maxAniso,
  );
  brickTex.wrapS = brickTex.wrapT = THREE.RepeatWrapping;

  // 2: Industrial Steel & Warehouse Corrugated Panels
  const indTex = makeCanvasTexture(
    128,
    128,
    (x, w, h) => {
      x.fillStyle = '#464a4f';
      x.fillRect(0, 0, w, h);
      for (let i = 0; i < w; i += 8) {
        x.fillStyle = i % 16 === 0 ? '#3b3e42' : '#53585e';
        x.fillRect(i, 0, 4, h);
      }
      x.fillStyle = '#8b6e44';
      x.fillRect(0, h - 18, w, 6);
      for (let i = 10; i < w; i += 28) {
        x.fillStyle = '#20242a';
        x.fillRect(i, 22, 16, 10);
      }
    },
    maxAniso,
  );
  indTex.wrapS = indTex.wrapT = THREE.RepeatWrapping;

  const heights = [14, 24, 42, 70];
  const geometries: THREE.BufferGeometry[] = [
    (() => {
      const g = new THREE.BoxGeometry(46, 14, 40);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 1.4);
      return g;
    })(),
    (() => {
      const g = new THREE.BoxGeometry(42, 24, 42);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 2.2);
      return g;
    })(),
    (() => {
      const g = new THREE.BoxGeometry(36, 42, 38);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 3.8);
      return g;
    })(),
    (() => {
      const g = new THREE.BoxGeometry(34, 70, 34);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 6);
      return g;
    })(),
  ];

  const windowUniforms: BuildingWindowUniforms = {
    uNightFactor: { value: 0 },
    uTime: { value: 0 },
    uQuality: { value: 1 },
  };

  const glassM = new THREE.MeshStandardMaterial({ map: glassTex, metalness: 0.25, roughness: 0.45 });
  const brickM = new THREE.MeshStandardMaterial({ map: brickTex, metalness: 0.0, roughness: 0.92 });
  const indM = new THREE.MeshStandardMaterial({ map: indTex, metalness: 0.15, roughness: 0.78 });
  const subM = new THREE.MeshStandardMaterial({ map: brickTex, color: 0xb8a894, metalness: 0.0, roughness: 0.92 });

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

const _cwDummy = new THREE.Object3D();
const _cwColor = new THREE.Color();

export class CityWorldSystem {
  private buildingBuckets: THREE.InstancedMesh[][]; // [geoIdx][uniqueMatIdx]
  private trunkMesh: THREE.InstancedMesh;
  private crownMesh: THREE.InstancedMesh;
  private parkPatches: THREE.Mesh[] = [];
  private parkMat: THREE.MeshStandardMaterial;
  private curbMat: THREE.MeshStandardMaterial;
  private swMat: THREE.MeshStandardMaterial;
  private curbTex: THREE.CanvasTexture;
  private swTex: THREE.CanvasTexture;
  private curbGeo: THREE.BufferGeometry;
  private swGeo: THREE.BufferGeometry;
  private curbMesh: THREE.Mesh;
  private swMesh: THREE.Mesh;
  private curbBuffers: CurbSidewalkBufferTargets;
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
  ) {
    this.assets = assets;
    const maxBuildings = 49 * 4;
    this.buildingBuckets = assets.geometries.map((geo) =>
      assets.uniqueMaterials.map((mat) => {
        const im = new THREE.InstancedMesh(geo, mat, maxBuildings);
        im.frustumCulled = false;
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

    this.parkMat = new THREE.MeshStandardMaterial({ color: 0x455436, roughness: 0.92, metalness: 0.0 });
    for (let i = 0; i < 16; i++) {
      const pk = new THREE.Mesh(new THREE.PlaneGeometry(110, 110, 8, 8).rotateX(-Math.PI / 2), this.parkMat);
      pk.visible = false;
      scene.add(pk);
      this.parkPatches.push(pk);
    }

    const maxAniso = 4;
    this.curbTex = createCurbTexture(maxAniso);
    this.swTex = createSidewalkTexture(maxAniso);
    this.curbMat = new THREE.MeshStandardMaterial({
      map: this.curbTex,
      roughness: 0.86,
      metalness: 0.03,
      emissive: new THREE.Color(0x161922),
      emissiveIntensity: 0,
    });
    this.swMat = new THREE.MeshStandardMaterial({
      map: this.swTex,
      roughness: 0.90,
      metalness: 0.02,
      emissive: new THREE.Color(0x151822),
      emissiveIntensity: 0,
    });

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
  }

  public updateAtmosphere(nightFactor: number): void {
    const nf = Math.max(0, Math.min(1, nightFactor));
    this.curbMat.roughness = 0.86 - nf * 0.28;
    this.curbMat.emissiveIntensity = nf * 0.14;
    this.swMat.roughness = 0.90 - nf * 0.30;
    this.swMat.emissiveIntensity = nf * 0.14;
  }

  public getCurbSidewalkStats(): { calls: number; tris: number } {
    if (!this.visible || this.lastQuality === 'low') {
      return { calls: 0, tris: 0 };
    }
    const calls = (this.activeCurbTris > 0 ? 1 : 0) + (this.activeSwTris > 0 ? 1 : 0);
    return { calls, tris: this.activeCurbTris + this.activeSwTris };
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
    if (!vis) {
      for (const pk of this.parkPatches) pk.visible = false;
    } else {
      this.resetCache();
    }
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

    if (!cellChanged) return;
    this.lastBi = bi;
    this.lastBj = bj;

    const bucketCounts: number[][] = this.assets.geometries.map(() =>
      new Array(this.assets.uniqueMaterials.length).fill(0),
    );
    let treeCount = 0;
    let parkUsed = 0;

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
          const oy = gb + (this.assets.heights[k] * sy) / 2;

          _cwDummy.position.set(ox, oy, oz);
          _cwDummy.rotation.set(0, 0, 0);
          _cwDummy.scale.set(sx, sy, sx);
          _cwDummy.updateMatrix();
          im.setMatrixAt(slot, _cwDummy.matrix);
          bucketCounts[k][uMatIdx] = slot + 1;
        }
      }
    }

    for (let k = 0; k < this.buildingBuckets.length; k++) {
      for (let m = 0; m < this.buildingBuckets[k].length; m++) {
        const im = this.buildingBuckets[k][m];
        im.count = bucketCounts[k][m];
        if (im.count > 0) im.instanceMatrix.needsUpdate = true;
      }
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
    this.curbGeo.dispose();
    this.swGeo.dispose();
    this.curbTex.dispose();
    this.swTex.dispose();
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
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uSunsetBell: { value: number };
    uNightFactor: { value: number };
  };
}

export function createSkyDomeRig(scene: THREE.Scene): SkyDomeRig {
  const uniforms = {
    uTopColor: { value: new THREE.Color(0x2c3d52) },
    uHorizonColor: { value: new THREE.Color(0xd1924e) },
    uSunDir: { value: new THREE.Vector3(-0.7, 0.3, 0.35).normalize() },
    uSunColor: { value: new THREE.Color(0xffcf88) },
    uSunsetBell: { value: 0.7 },
    uNightFactor: { value: 0.2 },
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
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunsetBell;
      uniform float uNightFactor;
      varying vec3 vLocalDir;
      void main() {
        vec3 dir = normalize(vLocalDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 sky = mix(uHorizonColor, uTopColor, pow(h, 0.52));
        float sunDot = max(0.0, dot(dir, normalize(uSunDir)));
        float sunVis = smoothstep(-0.14, 0.06, uSunDir.y);
        float halo = pow(sunDot, 10.0) * (0.28 + 0.42 * uSunsetBell) * sunVis;
        float disc = smoothstep(0.9968, 0.9992, sunDot) * 1.45 * sunVis;
        float horizonBand = pow(1.0 - h, 4.0) * (0.18 * uSunsetBell);
        vec3 col = sky + uSunColor * (halo + disc + horizonBand);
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

export { BLOCK_SIZE };
