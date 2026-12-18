import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';

export type AssetKind = 'glb' | 'ktx2';
export type AssetCompression = 'none' | 'meshopt' | 'draco';

export interface AssetManifestEntry {
  id: string;
  url: string;
  kind: AssetKind;
  compression: AssetCompression;
  weight: number;
  optional: boolean;
  description?: string;
}

export interface AssetManifestDecoders {
  meshopt: boolean;
  dracoPath: string;
  ktx2TranscoderPath: string;
}

export interface AssetManifest {
  version: number;
  basePath: string;
  decoders: AssetManifestDecoders;
  assets: AssetManifestEntry[];
}

export interface AssetLoadProgress {
  done: boolean;
  ratio: number;
  loadedCount: number;
  totalCount: number;
  currentLabel: string;
  loadedIds: string[];
  failedIds: string[];
  meshoptReady: boolean;
  dracoConfigured: boolean;
  ktx2Configured: boolean;
}

export function normalizeAssetManifest(raw: unknown): AssetManifest {
  const defDecoders: AssetManifestDecoders = {
    meshopt: true,
    dracoPath: './decoders/draco/',
    ktx2TranscoderPath: './decoders/basis/',
  };
  if (!raw || typeof raw !== 'object') {
    return { version: 1, basePath: './assets/', decoders: defDecoders, assets: [] };
  }
  const r = raw as Record<string, unknown>;
  const decRaw = (r.decoders && typeof r.decoders === 'object'
    ? r.decoders
    : {}) as Record<string, unknown>;
  const rawAssets = Array.isArray(r.assets) ? r.assets : [];
  const assets: AssetManifestEntry[] = [];
  for (const item of rawAssets) {
    if (!item || typeof item !== 'object') continue;
    const e = item as Record<string, unknown>;
    const id = typeof e.id === 'string' ? e.id.trim() : '';
    const url = typeof e.url === 'string' ? e.url.trim() : '';
    if (!id || !url) continue;
    const kind: AssetKind = e.kind === 'ktx2' ? 'ktx2' : 'glb';
    const compression: AssetCompression =
      e.compression === 'meshopt' || e.compression === 'draco' ? e.compression : 'none';
    const weight = Number.isFinite(Number(e.weight)) ? Math.max(0.1, Number(e.weight)) : 1;
    assets.push({
      id,
      url,
      kind,
      compression,
      weight,
      optional: Boolean(e.optional),
      description: typeof e.description === 'string' ? e.description : undefined,
    });
  }
  return {
    version: Math.max(1, Math.floor(Number(r.version) || 1)),
    basePath: typeof r.basePath === 'string' && r.basePath.length > 0 ? r.basePath : './assets/',
    decoders: {
      meshopt: typeof decRaw.meshopt === 'boolean' ? decRaw.meshopt : true,
      dracoPath:
        typeof decRaw.dracoPath === 'string' && decRaw.dracoPath.length > 0
          ? decRaw.dracoPath
          : defDecoders.dracoPath,
      ktx2TranscoderPath:
        typeof decRaw.ktx2TranscoderPath === 'string' && decRaw.ktx2TranscoderPath.length > 0
          ? decRaw.ktx2TranscoderPath
          : defDecoders.ktx2TranscoderPath,
    },
    assets,
  };
}

export function resolveAssetUrl(basePath: string, entryUrl: string): string {
  if (/^(https?:|file:|data:|blob:|\/)/i.test(entryUrl)) return entryUrl;
  const normalizedBase = basePath.endsWith('/') ? basePath : `${basePath}/`;
  return `${normalizedBase}${entryUrl.replace(/^\.?\//, '')}`;
}

export function computeWeightedAssetProgress(
  entries: readonly AssetManifestEntry[],
  itemRatios: Readonly<Record<string, number>>,
): number {
  if (entries.length === 0) return 1;
  let totalWeight = 0;
  let weightedSum = 0;
  for (const e of entries) {
    const w = Math.max(0.1, e.weight);
    const r = Math.max(0, Math.min(1, itemRatios[e.id] ?? 0));
    totalWeight += w;
    weightedSum += w * r;
  }
  if (totalWeight <= 0) return 1;
  return Math.max(0, Math.min(1, weightedSum / totalWeight));
}

export class AssetPipeline {
  private gltfLoader: GLTFLoader;
  private dracoLoader: DRACOLoader | null = null;
  private ktx2Loader: KTX2Loader | null = null;
  private loadedGlb = new Map<string, GLTF>();
  private loadedTextures = new Map<string, THREE.Texture>();
  private meshoptReady = false;
  private dracoConfigured = false;
  private ktx2Configured = false;
  private disposed = false;

  constructor(private renderer: THREE.WebGLRenderer) {
    this.gltfLoader = new GLTFLoader();
    try {
      this.gltfLoader.setMeshoptDecoder(MeshoptDecoder);
      this.meshoptReady = true;
    } catch {
      this.meshoptReady = false;
    }
  }

  private configureDecoders(decoders: AssetManifestDecoders): void {
    if (!this.dracoConfigured) {
      try {
        this.dracoLoader = new DRACOLoader();
        this.dracoLoader.setDecoderPath(decoders.dracoPath);
        this.gltfLoader.setDRACOLoader(this.dracoLoader);
        this.dracoConfigured = true;
      } catch {
        this.dracoConfigured = false;
      }
    }
    if (!this.ktx2Configured) {
      try {
        this.ktx2Loader = new KTX2Loader();
        this.ktx2Loader.setTranscoderPath(decoders.ktx2TranscoderPath);
        this.ktx2Loader.detectSupport(this.renderer);
        this.gltfLoader.setKTX2Loader(this.ktx2Loader);
        this.ktx2Configured = true;
      } catch {
        this.ktx2Configured = false;
      }
    }
  }

  public getGlb(id: string): GLTF | null {
    return this.loadedGlb.get(id) ?? null;
  }

  public getTexture(id: string): THREE.Texture | null {
    return this.loadedTextures.get(id) ?? null;
  }

  public async loadManifest(
    manifestUrl: string,
    onProgress: (p: AssetLoadProgress) => void,
  ): Promise<AssetLoadProgress> {
    const emit = (partial: Partial<AssetLoadProgress> & Pick<AssetLoadProgress, 'done' | 'ratio' | 'currentLabel'>): AssetLoadProgress => {
      const state: AssetLoadProgress = {
        done: partial.done,
        ratio: partial.ratio,
        loadedCount: partial.loadedCount ?? 0,
        totalCount: partial.totalCount ?? 0,
        currentLabel: partial.currentLabel,
        loadedIds: partial.loadedIds ?? [],
        failedIds: partial.failedIds ?? [],
        meshoptReady: this.meshoptReady,
        dracoConfigured: this.dracoConfigured,
        ktx2Configured: this.ktx2Configured,
      };
      if (!this.disposed) onProgress(state);
      return state;
    };

    emit({ done: false, ratio: 0.04, currentLabel: 'Reading asset manifest...' });
    let manifest: AssetManifest;
    try {
      const resp = await fetch(manifestUrl);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      manifest = normalizeAssetManifest(await resp.json());
    } catch {
      return emit({
        done: true,
        ratio: 1,
        loadedCount: 0,
        totalCount: 0,
        currentLabel: 'Asset manifest unavailable',
        failedIds: ['manifest'],
      });
    }

    this.configureDecoders(manifest.decoders);

    const entries = manifest.assets;
    const itemRatios: Record<string, number> = {};
    const loadedIds: string[] = [];
    const failedIds: string[] = [];

    if (entries.length === 0) {
      return emit({
        done: true,
        ratio: 1,
        loadedCount: 0,
        totalCount: 0,
        currentLabel: 'Ready',
      });
    }

    for (const entry of entries) {
      if (this.disposed) break;
      const url = resolveAssetUrl(manifest.basePath, entry.url);
      itemRatios[entry.id] = 0;
      emit({
        done: false,
        ratio: computeWeightedAssetProgress(entries, itemRatios),
        loadedCount: loadedIds.length,
        totalCount: entries.length,
        currentLabel: `Loading ${entry.description ?? entry.id}...`,
        loadedIds: [...loadedIds],
        failedIds: [...failedIds],
      });
      try {
        if (entry.kind === 'ktx2') {
          if (!this.ktx2Loader) throw new Error('KTX2 loader unavailable');
          const tex = await this.ktx2Loader.loadAsync(url, (ev) => {
            if (ev.total > 0) {
              itemRatios[entry.id] = Math.min(0.99, ev.loaded / ev.total);
              emit({
                done: false,
                ratio: computeWeightedAssetProgress(entries, itemRatios),
                loadedCount: loadedIds.length,
                totalCount: entries.length,
                currentLabel: `Loading ${entry.description ?? entry.id}...`,
                loadedIds: [...loadedIds],
                failedIds: [...failedIds],
              });
            }
          });
          if (this.disposed) {
            tex.dispose();
          } else {
            this.loadedTextures.set(entry.id, tex);
          }
        } else {
          const gltf = await this.gltfLoader.loadAsync(url, (ev) => {
            if (ev.total > 0) {
              itemRatios[entry.id] = Math.min(0.99, ev.loaded / ev.total);
              emit({
                done: false,
                ratio: computeWeightedAssetProgress(entries, itemRatios),
                loadedCount: loadedIds.length,
                totalCount: entries.length,
                currentLabel: `Loading ${entry.description ?? entry.id}...`,
                loadedIds: [...loadedIds],
                failedIds: [...failedIds],
              });
            }
          });
          if (!this.disposed) {
            this.loadedGlb.set(entry.id, gltf);
          }
        }
        itemRatios[entry.id] = 1;
        loadedIds.push(entry.id);
      } catch {
        itemRatios[entry.id] = 1;
        failedIds.push(entry.id);
      }
    }

    return emit({
      done: true,
      ratio: 1,
      loadedCount: loadedIds.length,
      totalCount: entries.length,
      currentLabel: failedIds.length > 0 ? 'Loaded with optional warnings' : 'Assets ready',
      loadedIds: [...loadedIds],
      failedIds: [...failedIds],
    });
  }

  public dispose(): void {
    this.disposed = true;
    for (const tex of this.loadedTextures.values()) tex.dispose();
    this.loadedTextures.clear();
    for (const gltf of this.loadedGlb.values()) {
      gltf.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mat of mats) mat?.dispose();
        }
      });
    }
    this.loadedGlb.clear();
    this.dracoLoader?.dispose();
    this.ktx2Loader?.dispose();
  }
}
