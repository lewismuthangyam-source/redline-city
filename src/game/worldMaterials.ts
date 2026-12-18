import * as THREE from 'three';
import type { QualityPreset } from './types';

export type WorldSurfaceId =
  | 'asphalt'
  | 'sidewalk'
  | 'curb'
  | 'grass'
  | 'facade_glass'
  | 'facade_brick'
  | 'facade_industrial'
  | 'facade_limestone';

export interface PbrTextureSlot {
  albedo?: string;
  normal?: string;
  roughness?: string;
  metalness?: string;
}

export interface WorldSurfaceDescriptor {
  id: WorldSurfaceId;
  tileMeters: number;
  normalScale: number;
  roughness: number;
  metalness: number;
  envMapIntensity: number;
  ktx2Slots: PbrTextureSlot;
}

export interface PbrTextureSet {
  id: WorldSurfaceId;
  source: 'procedural' | 'external';
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
  metalnessMap?: THREE.Texture;
  dispose: () => void;
}

export const WORLD_SURFACE_DESCRIPTORS: Record<WorldSurfaceId, WorldSurfaceDescriptor> = {
  asphalt: {
    id: 'asphalt',
    tileMeters: 7.78,
    normalScale: 0.42,
    roughness: 0.90,
    metalness: 0.06,
    envMapIntensity: 0.30,
    ktx2Slots: {
      albedo: 'textures/asphalt_albedo.ktx2',
      normal: 'textures/asphalt_normal.ktx2',
      roughness: 'textures/asphalt_roughness.ktx2',
    },
  },
  sidewalk: {
    id: 'sidewalk',
    tileMeters: 4.5,
    normalScale: 0.38,
    roughness: 0.88,
    metalness: 0.02,
    envMapIntensity: 0.24,
    ktx2Slots: {
      albedo: 'textures/sidewalk_albedo.ktx2',
      normal: 'textures/sidewalk_normal.ktx2',
      roughness: 'textures/sidewalk_roughness.ktx2',
    },
  },
  curb: {
    id: 'curb',
    tileMeters: 3.0,
    normalScale: 0.40,
    roughness: 0.86,
    metalness: 0.03,
    envMapIntensity: 0.24,
    ktx2Slots: {
      albedo: 'textures/curb_albedo.ktx2',
      normal: 'textures/curb_normal.ktx2',
      roughness: 'textures/curb_roughness.ktx2',
    },
  },
  grass: {
    id: 'grass',
    tileMeters: 10.0,
    normalScale: 0.48,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.18,
    ktx2Slots: {
      albedo: 'textures/grass_albedo.ktx2',
      normal: 'textures/grass_normal.ktx2',
      roughness: 'textures/grass_roughness.ktx2',
    },
  },
  facade_glass: {
    id: 'facade_glass',
    tileMeters: 12.0,
    normalScale: 0.55,
    roughness: 0.80, // multiplied by roughnessMap (glass ~0.16, mullions ~0.64)
    metalness: 0.24,
    envMapIntensity: 1.2,
    ktx2Slots: {
      albedo: 'textures/facade_glass_albedo.ktx2',
      normal: 'textures/facade_glass_normal.ktx2',
      roughness: 'textures/facade_glass_roughness.ktx2',
    },
  },
  facade_brick: {
    id: 'facade_brick',
    tileMeters: 11.0,
    normalScale: 0.65,
    roughness: 0.95, // multiplied by roughnessMap (brick ~0.90, glass ~0.20)
    metalness: 0.06,
    envMapIntensity: 0.42,
    ktx2Slots: {
      albedo: 'textures/facade_brick_albedo.ktx2',
      normal: 'textures/facade_brick_normal.ktx2',
      roughness: 'textures/facade_brick_roughness.ktx2',
    },
  },
  facade_industrial: {
    id: 'facade_industrial',
    tileMeters: 12.0,
    normalScale: 0.70,
    roughness: 0.86,
    metalness: 0.34,
    envMapIntensity: 0.55,
    ktx2Slots: {
      albedo: 'textures/facade_industrial_albedo.ktx2',
      normal: 'textures/facade_industrial_normal.ktx2',
      roughness: 'textures/facade_industrial_roughness.ktx2',
    },
  },
  facade_limestone: {
    id: 'facade_limestone',
    tileMeters: 10.5,
    normalScale: 0.58,
    roughness: 0.94,
    metalness: 0.04,
    envMapIntensity: 0.36,
    ktx2Slots: {
      albedo: 'textures/facade_limestone_albedo.ktx2',
      normal: 'textures/facade_limestone_normal.ktx2',
      roughness: 'textures/facade_limestone_roughness.ktx2',
    },
  },
};

export interface ShadowPresetConfig {
  mapSize: number;
  radius: number;
  frustum: number;
  bias: number;
  normalBias: number;
  castBuildings: boolean;
  softPcf: boolean;
}

export function getShadowPresetConfig(preset: QualityPreset): ShadowPresetConfig {
  switch (preset) {
    case 'low':
      return {
        mapSize: 0,
        radius: 1.0,
        frustum: 68,
        bias: -0.0005,
        normalBias: 0.02,
        castBuildings: false,
        softPcf: false,
      };
    case 'medium':
      return {
        mapSize: 1024,
        radius: 2.0,
        frustum: 64,
        bias: -0.0005,
        normalBias: 0.025,
        castBuildings: false,
        softPcf: false,
      };
    case 'high':
      return {
        mapSize: 2048,
        radius: 3.6,
        frustum: 58,
        bias: -0.00035,
        normalBias: 0.032,
        castBuildings: true,
        softPcf: true,
      };
    case 'ultra':
      return {
        mapSize: 4096,
        radius: 4.5,
        frustum: 74,
        bias: -0.00028,
        normalBias: 0.035,
        castBuildings: true,
        softPcf: true,
      };
  }
}

export function getSunGlareStrength(preset: QualityPreset): number {
  if (preset === 'ultra') return 0.56;
  if (preset === 'high') return 0.42;
  return 0;
}

export function getHorizonHazeStrength(preset: QualityPreset, sunsetBell: number, nightFactor: number): number {
  const base = preset === 'low' ? 0.42 : preset === 'medium' ? 0.65 : 0.85;
  const warmth = 0.25 + 0.55 * Math.max(0, Math.min(1, sunsetBell));
  const nightScale = 1 - Math.max(0, Math.min(1, nightFactor)) * 0.55;
  return Math.max(0, Math.min(1.25, base * warmth * nightScale));
}

export interface BuildingDetailBudget {
  showHvac: boolean;
  showAwnings: boolean;
  showBladeSigns: boolean;
}

export function getBuildingDetailBudget(preset: QualityPreset): BuildingDetailBudget {
  if (preset === 'low') {
    return { showHvac: false, showAwnings: false, showBladeSigns: false };
  }
  return { showHvac: true, showAwnings: true, showBladeSigns: true };
}

export function resolveExternalSurfaceUrls(basePath: string, id: WorldSurfaceId): PbrTextureSlot {
  const desc = WORLD_SURFACE_DESCRIPTORS[id];
  const base = basePath.endsWith('/') ? basePath : `${basePath}/`;
  return {
    albedo: desc.ktx2Slots.albedo ? `${base}${desc.ktx2Slots.albedo}` : undefined,
    normal: desc.ktx2Slots.normal ? `${base}${desc.ktx2Slots.normal}` : undefined,
    roughness: desc.ktx2Slots.roughness ? `${base}${desc.ktx2Slots.roughness}` : undefined,
    metalness: desc.ktx2Slots.metalness ? `${base}${desc.ktx2Slots.metalness}` : undefined,
  };
}

/**
 * Pure helper computing instantaneous screen-space sun glare intensity from
 * camera forward vector dot sun direction, elevation, and nightFactor.
 */
export function computeSunGlareFactor(
  camForwardDotSun: number,
  sunElevation: number,
  nightFactor: number,
  presetStrength: number,
): number {
  if (presetStrength <= 0 || nightFactor >= 0.92 || sunElevation <= -0.06) return 0;
  const aligned = Math.max(0, (camForwardDotSun - 0.35) / 0.65);
  const elevVis = Math.max(0, Math.min(1, (sunElevation + 0.06) / 0.24));
  // Low sun near horizon creates stronger golden glare than overhead noon sun
  const lowSunBoost = 0.65 + 0.55 * (1 - Math.max(0, Math.min(1, sunElevation)));
  const nightMask = 1 - Math.max(0, Math.min(1, (nightFactor - 0.25) / 0.67));
  return Math.max(0, Math.min(1, aligned * aligned * elevVis * lowSunBoost * nightMask * presetStrength));
}

/**
 * Drop-in swap hook: allows future KTX2 or image texture sets loaded via
 * AssetPipeline to replace procedural maps on any world material at runtime.
 */
export function applySurfaceTextureSet(
  mat: THREE.MeshStandardMaterial,
  set: PbrTextureSet,
  anisotropy: number,
): void {
  const safeAniso = Math.max(1, Math.floor(anisotropy || 1));
  const desc = WORLD_SURFACE_DESCRIPTORS[set.id];
  set.map.colorSpace = THREE.SRGBColorSpace;
  set.normalMap.colorSpace = THREE.NoColorSpace;
  set.roughnessMap.colorSpace = THREE.NoColorSpace;
  set.map.wrapS = set.map.wrapT = THREE.RepeatWrapping;
  set.normalMap.wrapS = set.normalMap.wrapT = THREE.RepeatWrapping;
  set.roughnessMap.wrapS = set.roughnessMap.wrapT = THREE.RepeatWrapping;
  set.map.anisotropy = safeAniso;
  set.normalMap.anisotropy = safeAniso;
  set.roughnessMap.anisotropy = safeAniso;
  mat.map = set.map;
  mat.normalMap = set.normalMap;
  mat.normalScale.set(desc.normalScale, desc.normalScale);
  mat.roughnessMap = set.roughnessMap;
  if (set.metalnessMap) {
    set.metalnessMap.colorSpace = THREE.NoColorSpace;
    set.metalnessMap.wrapS = set.metalnessMap.wrapT = THREE.RepeatWrapping;
    set.metalnessMap.anisotropy = safeAniso;
    mat.metalnessMap = set.metalnessMap;
  }
  mat.needsUpdate = true;
}

function detRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function buildNormalFromHeight(
  height: Float32Array,
  size: number,
  strength: number,
  aniso: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(size, size);
    const d = img.data;
    for (let y = 0; y < size; y++) {
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      for (let x = 0; x < size; x++) {
        const xm = (x - 1 + size) % size;
        const xp = (x + 1) % size;
        const dx = (height[y * size + xm] - height[y * size + xp]) * strength;
        const dy = (height[ym * size + x] - height[yp * size + x]) * strength;
        const inv = 1 / Math.hypot(dx, dy, 1);
        const i = (y * size + x) * 4;
        d[i] = Math.round((dx * inv * 0.5 + 0.5) * 255);
        d[i + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
        d[i + 2] = Math.round((inv * 0.5 + 0.5) * 255);
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = aniso;
  return tex;
}

function buildGrayscaleCanvasTex(
  values: Float32Array,
  size: number,
  aniso: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(size, size);
    const d = img.data;
    for (let i = 0; i < size * size; i++) {
      const b = Math.max(0, Math.min(255, Math.round(values[i] * 255)));
      const p = i * 4;
      d[p] = b;
      d[p + 1] = b;
      d[p + 2] = b;
      d[p + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = aniso;
  return tex;
}

function makeColorTex(
  canvas: HTMLCanvasElement,
  aniso: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = aniso;
  return tex;
}

export function createSidewalkPbrSet(maxAniso: number): PbrTextureSet {
  const size = 256;
  const aniso = Math.max(1, Math.floor(maxAniso || 1));
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  if (ctx) {
    // Base 2x2 slab grid with subtle per-slab tone variation
    const tones = ['#7d7a72', '#747169', '#78746c', '#6f6c64'];
    const half = size / 2;
    for (let sy = 0; sy < 2; sy++) {
      for (let sx = 0; sx < 2; sx++) {
        ctx.fillStyle = tones[(sy * 2 + sx) % 4];
        ctx.fillRect(sx * half, sy * half, half, half);
      }
    }
    // Fine concrete speckle & subtle grime patches near joints
    for (let i = 0; i < 2000; i++) {
      const px = Math.floor(detRand(i * 1.17) * size);
      const py = Math.floor(detRand(i * 2.31) * size);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,252,244,0.055)' : 'rgba(20,22,26,0.075)';
      ctx.fillRect(px, py, 2, 2);
    }
    // Hairline concrete crack across one slab
    ctx.strokeStyle = 'rgba(26,28,32,0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(22, 16);
    ctx.lineTo(44, 48);
    ctx.lineTo(68, 62);
    ctx.lineTo(94, 88);
    ctx.stroke();

    // Oil/dirt weathering bands near expansion joints
    for (const edge of [0, half]) {
      ctx.fillStyle = 'rgba(24,26,30,0.42)';
      ctx.fillRect(edge, 0, 3, size);
      ctx.fillRect(0, edge, size, 3);
      ctx.fillStyle = 'rgba(255,250,238,0.10)';
      ctx.fillRect(edge + 3, 0, 2, size);
      ctx.fillRect(0, edge + 3, size, 2);
      ctx.fillStyle = 'rgba(42,46,38,0.12)';
      ctx.fillRect(edge + 5, 0, 8, size);
    }
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const inJointX = x % 128 < 4;
      const inJointY = y % 128 < 4;
      const grain = (detRand(x * 0.71 + y * 1.93) - 0.5) * 0.25;
      height[idx] = (inJointX || inJointY ? 0.12 : 0.78) + grain;
      rough[idx] = inJointX || inJointY ? 0.96 : 0.80 + (detRand(x * 1.3 + y * 0.5) - 0.5) * 0.16;
    }
  }

  const map = makeColorTex(canvas, aniso);
  const normalMap = buildNormalFromHeight(height, size, 2.2, aniso);
  const roughnessMap = buildGrayscaleCanvasTex(rough, size, aniso);
  return {
    id: 'sidewalk',
    source: 'procedural',
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

export function createCurbPbrSet(maxAniso: number): PbrTextureSet {
  const size = 128;
  const aniso = Math.max(1, Math.floor(maxAniso || 1));
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  if (ctx) {
    ctx.fillStyle = '#928e84';
    ctx.fillRect(0, 0, size, size);
    // Darker tire-scuff / road-grime lower band
    const grime = ctx.createLinearGradient(0, size * 0.65, 0, size);
    grime.addColorStop(0, 'rgba(30,30,32,0)');
    grime.addColorStop(1, 'rgba(28,30,34,0.48)');
    ctx.fillStyle = grime;
    ctx.fillRect(0, size * 0.65, size, size * 0.35);
    // Chamfer lip highlight
    ctx.fillStyle = 'rgba(255,248,232,0.16)';
    ctx.fillRect(0, Math.round(size * 0.32), size, 5);
    // Aggregate grain
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(detRand(i * 3.1) * size, detRand(i * 5.7) * size, 2, 2);
    }
    // Expansion joints
    ctx.fillStyle = 'rgba(22,24,28,0.46)';
    ctx.fillRect(0, 0, 3, size);
    ctx.fillRect(size >> 1, 0, 3, size);
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const joint = x < 3 || (x >= 64 && x < 67);
      const chamfer = y >= 40 && y < 48 ? 0.14 : 0;
      height[idx] = (joint ? 0.18 : 0.78 + chamfer) + (detRand(x * 1.1 + y * 2.7) - 0.5) * 0.22;
      rough[idx] = joint ? 0.96 : 0.76 + (y > 88 ? 0.14 : 0) + (detRand(x * 0.9 + y * 1.4) - 0.5) * 0.14;
    }
  }

  const map = makeColorTex(canvas, aniso);
  const normalMap = buildNormalFromHeight(height, size, 2.0, aniso);
  const roughnessMap = buildGrayscaleCanvasTex(rough, size, aniso);
  return {
    id: 'curb',
    source: 'procedural',
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

export function createGrassPbrSet(maxAniso: number): PbrTextureSet {
  const size = 256;
  const aniso = Math.max(1, Math.floor(maxAniso || 1));
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  if (ctx) {
    ctx.fillStyle = '#475936';
    ctx.fillRect(0, 0, size, size);
    // Soft mowed park stripes
    for (let s = 0; s < size; s += 64) {
      ctx.fillStyle = 'rgba(130,152,82,0.08)';
      ctx.fillRect(s, 0, 32, size);
    }
    // Organic moss/soil patches
    for (let p = 0; p < 28; p++) {
      const px = detRand(p * 4.3) * size;
      const py = detRand(p * 7.9) * size;
      const pr = 10 + detRand(p * 2.1) * 24;
      ctx.fillStyle = p % 3 === 0 ? 'rgba(92,78,52,0.20)' : p % 2 === 0 ? 'rgba(62,84,42,0.24)' : 'rgba(116,128,58,0.16)';
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }
    // Grass blade strokes
    for (let i = 0; i < 3600; i++) {
      const bx = detRand(i * 1.37) * size;
      const by = detRand(i * 2.91) * size;
      const len = 3 + detRand(i * 0.77) * 5;
      const lean = (detRand(i * 3.51) - 0.5) * 3;
      const shade = detRand(i * 4.19);
      ctx.strokeStyle = shade > 0.65 ? '#6d8247' : shade > 0.3 ? '#4c6137' : '#384829';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + lean, by - len);
      ctx.stroke();
    }
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const blade = detRand(x * 3.17 + y * 1.73);
      const clump = 0.5 + 0.5 * Math.sin((x / size) * Math.PI * 6) * Math.cos((y / size) * Math.PI * 6);
      height[idx] = blade * 0.65 + clump * 0.35;
      rough[idx] = 0.84 + (1 - blade) * 0.14;
    }
  }

  const map = makeColorTex(canvas, aniso, 10, 10);
  const normalMap = buildNormalFromHeight(height, size, 1.9, aniso, 10, 10);
  const roughnessMap = buildGrayscaleCanvasTex(rough, size, aniso, 10, 10);
  return {
    id: 'grass',
    source: 'procedural',
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

export function createFacadePbrSet(
  kind: 'glass' | 'brick' | 'industrial' | 'limestone',
  maxAniso: number,
): PbrTextureSet {
  const size = 256;
  const aniso = Math.max(1, Math.floor(maxAniso || 1));
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  height.fill(0.75);
  rough.fill(0.85);

  if (ctx) {
    if (kind === 'glass') {
      // Curtain-wall financial tower: brushed aluminum mullions, spandrel bands, tinted glass panes
      ctx.fillStyle = '#44586c';
      ctx.fillRect(0, 0, size, size);
      for (let row = 0; row < 8; row++) {
        const y = row * 32;
        // Spandrel trim band
        ctx.fillStyle = '#6b7a8c';
        ctx.fillRect(0, y, size, 7);
        ctx.fillStyle = '#8a9aad';
        ctx.fillRect(0, y, size, 2);
        for (let col = 0; col < 8; col++) {
          const x = col * 32;
          const r = detRand(row * 17 + col * 31 + 3);
          // Glass pane gradient mimicking sky reflection
          const pg = ctx.createLinearGradient(x + 2, y + 7, x + 2, y + 30);
          if (r > 0.78) {
            pg.addColorStop(0, '#7ba4c7');
            pg.addColorStop(1, '#446584');
          } else if (r > 0.45) {
            pg.addColorStop(0, '#668cb0');
            pg.addColorStop(1, '#395470');
          } else {
            pg.addColorStop(0, '#557594');
            pg.addColorStop(1, '#2f455c');
          }
          ctx.fillStyle = pg;
          ctx.fillRect(x + 2, y + 7, 28, 23);
          // Subtle interior blinds / desk tint
          if (r < 0.25) {
            ctx.fillStyle = 'rgba(225,210,185,0.20)';
            ctx.fillRect(x + 3, y + 8, 26, 8);
          } else if (r > 0.86) {
            ctx.fillStyle = 'rgba(255,218,158,0.36)';
            ctx.fillRect(x + 4, y + 10, 24, 18);
          }
          // Vertical mullion
          ctx.fillStyle = '#596878';
          ctx.fillRect(x, y + 7, 2, 25);
          ctx.fillRect(x + 30, y + 7, 2, 25);

          for (let py = y + 7; py < y + 30; py++) {
            for (let px = x + 2; px < x + 30; px++) {
              const i = py * size + px;
              height[i] = 0.22; // recessed glass
              rough[i] = 0.14 + (r * 0.08);
            }
          }
          for (let py = y; py < y + 7; py++) {
            for (let px = x; px < x + 32; px++) {
              const i = py * size + px;
              height[i] = 0.90; // raised spandrel
              rough[i] = 0.54;
            }
          }
        }
      }
      // Subtle top cornice accent
      ctx.fillStyle = '#96a6b8';
      ctx.fillRect(0, 0, size, 3);
    } else if (kind === 'brick' || kind === 'limestone') {
      const isLimestone = kind === 'limestone';
      ctx.fillStyle = isLimestone ? '#b9ab97' : '#6c5244';
      ctx.fillRect(0, 0, size, size);

      // Running-bond courses / ashlar stone joints
      const courseH = isLimestone ? 16 : 8;
      const brickW = isLimestone ? 32 : 16;
      for (let y = 0; y < size; y += courseH) {
        const offset = ((y / courseH) % 2) * (brickW / 2);
        for (let x = -brickW; x < size + brickW; x += brickW) {
          const seed = detRand(x * 1.7 + y * 3.1 + (isLimestone ? 99 : 0));
          ctx.fillStyle = isLimestone
            ? seed > 0.5 ? '#c4b6a1' : '#a89983'
            : seed > 0.65 ? '#7c5d4c' : seed > 0.3 ? '#654b3d' : '#533e33';
          ctx.fillRect(x + offset + 1, y + 1, brickW - 2, courseH - 2);
        }
      }
      // Subtle mortar roughness & bump
      for (let y = 0; y < size; y++) {
        const isHJoint = y % courseH === 0;
        for (let x = 0; x < size; x++) {
          const offset = (Math.floor(y / courseH) % 2) * (brickW / 2);
          const isVJoint = (x + offset) % brickW === 0;
          const i = y * size + x;
          const g = (detRand(x * 0.8 + y * 1.6) - 0.5) * 0.14;
          height[i] = (isHJoint || isVJoint ? 0.35 : 0.78) + g;
          rough[i] = isHJoint || isVJoint ? 0.96 : 0.88 + g * 0.2;
        }
      }

      // Floor cornice / stone belt trim + recessed framed windows with sills
      for (let row = 0; row < 4; row++) {
        const y = row * 64;
        // Stone belt course trim
        ctx.fillStyle = isLimestone ? '#d4c9b8' : '#8d8274';
        ctx.fillRect(0, y, size, 6);
        ctx.fillStyle = 'rgba(20,18,16,0.28)';
        ctx.fillRect(0, y + 6, size, 2);
        for (let py = y; py < y + 6; py++) {
          for (let px = 0; px < size; px++) {
            height[py * size + px] = 0.96;
            rough[py * size + px] = 0.78;
          }
        }
        // Windows per bay
        for (let col = 0; col < 4; col++) {
          const wx = col * 64 + 14;
          const wy = y + 16;
          const ww = 36;
          const wh = 34;
          const r = detRand(row * 19 + col * 23 + (isLimestone ? 55 : 11));
          // Outer trim & stone sill
          ctx.fillStyle = isLimestone ? '#ddd2c1' : '#968b7c';
          ctx.fillRect(wx - 3, wy - 4, ww + 6, 5); // lintel
          ctx.fillRect(wx - 4, wy + wh, ww + 8, 5); // sill
          // Window glass
          ctx.fillStyle = '#1f2833';
          ctx.fillRect(wx, wy, ww, wh);
          ctx.fillStyle = r > 0.65 ? 'rgba(130,165,198,0.28)' : 'rgba(92,118,142,0.18)';
          ctx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
          if (r > 0.80) {
            ctx.fillStyle = 'rgba(255,208,136,0.38)';
            ctx.fillRect(wx + 3, wy + 4, ww - 6, wh - 8);
          }
          // Mullion cross
          ctx.fillStyle = isLimestone ? '#c6baa8' : '#70675c';
          ctx.fillRect(wx + ww / 2 - 1, wy, 2, wh);
          ctx.fillRect(wx, wy + wh * 0.45, ww, 2);
          for (let py = wy; py < wy + wh; py++) {
            for (let px = wx; px < wx + ww; px++) {
              const i = py * size + px;
              height[i] = 0.16; // recessed
              rough[i] = 0.18; // glossy glass
            }
          }
          for (let py = wy + wh; py < wy + wh + 5; py++) {
            for (let px = wx - 4; px < wx + ww + 4; px++) {
              if (px >= 0 && px < size && py >= 0 && py < size) {
                height[py * size + px] = 0.98; // projecting sill
              }
            }
          }
        }
      }
    } else {
      // Industrial corrugated steel warehouse siding with rust skirt & clerestory glazing
      ctx.fillStyle = '#4e545c';
      ctx.fillRect(0, 0, size, size);
      for (let x = 0; x < size; x += 8) {
        const rib = (x / 8) % 2 === 0;
        ctx.fillStyle = rib ? '#3f444b' : '#5e656f';
        ctx.fillRect(x, 0, 4, size);
      }
      // Horizontal steel seam girts
      for (let y = 0; y < size; y += 64) {
        ctx.fillStyle = '#31363c';
        ctx.fillRect(0, y, size, 4);
      }
      // Lower weathering / rust & safety stripe
      const rustGrad = ctx.createLinearGradient(0, size - 48, 0, size);
      rustGrad.addColorStop(0, 'rgba(92,58,36,0)');
      rustGrad.addColorStop(1, 'rgba(84,52,32,0.52)');
      ctx.fillStyle = rustGrad;
      ctx.fillRect(0, size - 48, size, 48);
      ctx.fillStyle = '#b48735';
      ctx.fillRect(0, size - 24, size, 6);
      // Clerestory industrial ribbon windows
      for (let wx = 12; wx < size; wx += 64) {
        ctx.fillStyle = '#1b222a';
        ctx.fillRect(wx, 24, 40, 22);
        ctx.fillStyle = 'rgba(130,158,180,0.22)';
        ctx.fillRect(wx + 2, 26, 36, 18);
        ctx.fillStyle = '#4a5058';
        ctx.fillRect(wx + 12, 24, 2, 22);
        ctx.fillRect(wx + 26, 24, 2, 22);
      }
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const i = y * size + x;
          const ribH = 0.5 + 0.35 * Math.sin((x / 8) * Math.PI * 2);
          const isClere = y >= 24 && y < 46 && (x % 64) >= 12 && (x % 64) < 52;
          height[i] = isClere ? 0.16 : ribH;
          rough[i] = isClere ? 0.24 : y > size - 42 ? 0.88 : 0.56 + (detRand(x * 0.5 + y * 1.1) - 0.5) * 0.16;
        }
      }
    }
  }

  const id: WorldSurfaceId =
    kind === 'glass'
      ? 'facade_glass'
      : kind === 'brick'
        ? 'facade_brick'
        : kind === 'industrial'
          ? 'facade_industrial'
          : 'facade_limestone';

  const map = makeColorTex(canvas, aniso);
  const normalMap = buildNormalFromHeight(height, size, 2.1, aniso);
  const roughnessMap = buildGrayscaleCanvasTex(rough, size, aniso);
  return {
    id,
    source: 'procedural',
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * 2x3 atlas of original fictional Port Vance storefront projecting signs.
 */
export function createStorefrontSignAtlas(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const signs: Array<{ bg: string; border: string; fg: string; label: string; sub: string }> = [
    { bg: '#162538', border: '#4cc3f7', fg: '#e8f7ff', label: 'GARAGE', sub: '24H SERVICE' },
    { bg: '#3e181a', border: '#ff8a4c', fg: '#fff1e0', label: 'DINER', sub: 'PORT VANCE' },
    { bg: '#1c2b22', border: '#8be08b', fg: '#f1fff0', label: 'COFFEE', sub: 'ROASTERY' },
    { bg: '#2d1c3d', border: '#f4a261', fg: '#ffeed9', label: 'MOTEL', sub: 'VACANCY' },
    { bg: '#1d222b', border: '#f5b700', fg: '#fff5d6', label: 'PARTS', sub: 'TURBO & TIRE' },
    { bg: '#0f2d38', border: '#ff5d73', fg: '#ffeaf0', label: 'OPEN', sub: 'NIGHT MARKET' },
  ];
  if (ctx) {
    const cw = w / 3;
    const ch = h / 2;
    signs.forEach((s, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const x = col * cw;
      const y = row * ch;
      ctx.fillStyle = s.bg;
      ctx.fillRect(x, y, cw, ch);
      ctx.strokeStyle = s.border;
      ctx.lineWidth = 6;
      ctx.strokeRect(x + 8, y + 8, cw - 16, ch - 16);
      ctx.fillStyle = s.fg;
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(s.label, x + cw / 2, y + ch * 0.44);
      ctx.fillStyle = s.border;
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(s.sub, x + cw / 2, y + ch * 0.72);
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.max(1, Math.floor(maxAniso || 1));
  return tex;
}
