import type {
  AntiAliasMode,
  CameraViewMode,
  GameSettings,
  GraphicsPresetSpec,
  KeyActionId,
  KeyBindingMap,
  MirrorViewportRect,
  PostFxSettings,
  QualityPreset,
  ResolvedAntiAliasMode,
  TransmissionMode,
} from './types';

export const QUALITY_PRESET_ORDER: readonly QualityPreset[] = [
  'low',
  'medium',
  'high',
  'ultra',
] as const;

export const RENDER_SCALE_MIN = 0.75;
export const RENDER_SCALE_MAX = 1.5;
export const EXPOSURE_MIN = 0.6;
export const EXPOSURE_MAX = 1.6;

export const GRAPHICS_PRESET_SPECS: Record<QualityPreset, GraphicsPresetSpec> = {
  low: {
    renderScale: 0.85,
    shadowMapSize: 0,
    aaMode: 'none',
    mirrorEnabled: false,
    anisotropyCap: 4,
    bloomStrength: 0,
    bloomThreshold: 0.92,
    bloomRadius: 0.35,
    postFx: {
      enabled: false,
      bloom: false,
      colorGrade: false,
      vignette: false,
      filmGrain: false,
      speedBlur: false,
      fovKick: false,
    },
  },
  medium: {
    renderScale: 1.0,
    shadowMapSize: 1024,
    aaMode: 'smaa',
    mirrorEnabled: false,
    anisotropyCap: 0,
    bloomStrength: 0.22,
    bloomThreshold: 1.08,
    bloomRadius: 0.34,
    postFx: {
      enabled: true,
      bloom: true,
      colorGrade: true,
      vignette: true,
      filmGrain: false,
      speedBlur: true,
      fovKick: true,
    },
  },
  high: {
    renderScale: 1.0,
    shadowMapSize: 2048,
    aaMode: 'msaa4',
    mirrorEnabled: true,
    anisotropyCap: 0,
    bloomStrength: 0.28,
    bloomThreshold: 1.05,
    bloomRadius: 0.38,
    postFx: {
      enabled: true,
      bloom: true,
      colorGrade: true,
      vignette: true,
      filmGrain: true,
      speedBlur: true,
      fovKick: true,
    },
  },
  ultra: {
    renderScale: 1.25,
    shadowMapSize: 4096,
    aaMode: 'msaa4',
    mirrorEnabled: true,
    anisotropyCap: 0,
    bloomStrength: 0.32,
    bloomThreshold: 1.02,
    bloomRadius: 0.42,
    postFx: {
      enabled: true,
      bloom: true,
      colorGrade: true,
      vignette: true,
      filmGrain: true,
      speedBlur: true,
      fovKick: true,
    },
  },
};

export function isQualityPreset(val: unknown): val is QualityPreset {
  return typeof val === 'string' && (QUALITY_PRESET_ORDER as readonly string[]).includes(val);
}

export function clampRenderScale(val: unknown, fallback = 1.0): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.max(RENDER_SCALE_MIN, Math.min(RENDER_SCALE_MAX, n));
  return Math.round(clamped * 20) / 20;
}

export function clampExposure(val: unknown, fallback = 1.0): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.max(EXPOSURE_MIN, Math.min(EXPOSURE_MAX, n));
  return Math.round(clamped * 20) / 20;
}

export function resolveAaMode(
  aaMode: AntiAliasMode,
  preset: QualityPreset,
  supportsMsaa: boolean,
): ResolvedAntiAliasMode {
  const raw: ResolvedAntiAliasMode =
    aaMode === 'auto' ? GRAPHICS_PRESET_SPECS[preset].aaMode : aaMode;
  if (raw === 'msaa4' && !supportsMsaa) return 'smaa';
  return raw;
}

export function isMirrorEnabledForPreset(preset: QualityPreset): boolean {
  return GRAPHICS_PRESET_SPECS[preset].mirrorEnabled;
}

export function resolveTextureAnisotropy(
  hardwareMax: number,
  preset: QualityPreset,
): number {
  const hw = Math.max(1, Math.floor(hardwareMax || 1));
  const cap = GRAPHICS_PRESET_SPECS[preset].anisotropyCap;
  return cap > 0 ? Math.min(hw, cap) : hw;
}

export function getEnvRefreshIntervalSec(preset: QualityPreset): number {
  if (preset === 'ultra') return 2.0;
  if (preset === 'high') return 3.5;
  if (preset === 'medium') return 5.0;
  return 0;
}

export function computeSpeedRadialBlur(
  speedRatio: number,
  boostActive: boolean,
  enabled: boolean,
): number {
  if (!enabled) return 0;
  const sr = Math.max(0, Math.min(1.4, Number.isFinite(speedRatio) ? speedRatio : 0));
  const speedPart = Math.max(0, (sr - 0.62) / 0.58) * 0.42;
  const boostPart = boostActive ? 0.58 : 0;
  return Math.min(1.0, speedPart + boostPart);
}

export function clonePostFxForPreset(preset: QualityPreset): PostFxSettings {
  return { ...GRAPHICS_PRESET_SPECS[preset].postFx };
}

export function applyGraphicsPresetToSettings(
  current: GameSettings,
  preset: QualityPreset,
): GameSettings {
  const spec = GRAPHICS_PRESET_SPECS[preset];
  return {
    ...current,
    qualityPreset: preset,
    renderScale: spec.renderScale,
    aaMode: 'auto',
    postFx: { ...spec.postFx },
  };
}

export const SETTINGS_STORAGE_KEY = 'rc_settings_v1';

export const CAMERA_VIEW_ORDER: readonly CameraViewMode[] = [
  'near',
  'far',
  'hood',
  'bumper',
  'cockpit',
] as const;

export const CAMERA_VIEW_LABELS: Record<CameraViewMode, string> = {
  near: 'Near Chase',
  far: 'Far Chase',
  hood: 'Hood',
  bumper: 'Bumper',
  cockpit: 'Cockpit',
};

export interface KeyActionMetadata {
  id: KeyActionId;
  label: string;
  category: 'Driving' | 'Camera & Shifting' | 'World & Menus';
  defaultKey: string;
}

export const KEY_ACTION_META: readonly KeyActionMetadata[] = [
  { id: 'throttle', label: 'Throttle / Garage Rev', category: 'Driving', defaultKey: 'w' },
  { id: 'brake', label: 'Brake / Reverse', category: 'Driving', defaultKey: 's' },
  { id: 'steerLeft', label: 'Steer Left / Drag Lane', category: 'Driving', defaultKey: 'a' },
  { id: 'steerRight', label: 'Steer Right / Drag Lane', category: 'Driving', defaultKey: 'd' },
  { id: 'nitro', label: 'Nitrous Boost', category: 'Driving', defaultKey: ' ' },
  { id: 'handbrake', label: 'Handbrake Drift', category: 'Driving', defaultKey: 'shift' },
  { id: 'speedBreaker', label: 'Speed Breaker', category: 'Driving', defaultKey: 'q' },
  { id: 'shiftUp', label: 'Upshift (Manual & Drag)', category: 'Camera & Shifting', defaultKey: 'e' },
  { id: 'shiftDown', label: 'Downshift (Manual & Drag)', category: 'Camera & Shifting', defaultKey: 'f' },
  { id: 'cycleCamera', label: 'Cycle Camera View', category: 'Camera & Shifting', defaultKey: 'v' },
  { id: 'lookBack', label: 'Look Back (Hold)', category: 'Camera & Shifting', defaultKey: 'c' },
  { id: 'photoMode', label: 'Photo Mode', category: 'Camera & Shifting', defaultKey: 'h' },
  { id: 'headlightsDuel', label: 'High Beams / Street Duel', category: 'World & Menus', defaultKey: 'l' },
  { id: 'enterShop', label: 'Enter Nearby Shop', category: 'World & Menus', defaultKey: 'b' },
  { id: 'garage', label: 'Open Garage', category: 'World & Menus', defaultKey: 'g' },
  { id: 'worldMap', label: 'World Map', category: 'World & Menus', defaultKey: 'tab' },
  { id: 'events', label: 'Events Drawer', category: 'World & Menus', defaultKey: 'r' },
  { id: 'nextTrack', label: 'Skip Music Track', category: 'World & Menus', defaultKey: 'n' },
  { id: 'pause', label: 'Pause Menu', category: 'World & Menus', defaultKey: 'p' },
  { id: 'lapsDown', label: 'Circuit Laps -', category: 'World & Menus', defaultKey: '[' },
  { id: 'lapsUp', label: 'Circuit Laps +', category: 'World & Menus', defaultKey: ']' },
  { id: 'catchUp', label: 'Toggle Catch-Up', category: 'World & Menus', defaultKey: 'k' },
] as const;

export const DEFAULT_KEY_BINDINGS: KeyBindingMap = KEY_ACTION_META.reduce((acc, item) => {
  acc[item.id] = item.defaultKey;
  return acc;
}, {} as KeyBindingMap);

const RESERVED_KEYS = new Set([
  'escape',
  'enter',
  'f4',
  'meta',
  'os',
  'capslock',
  'numlock',
  'scrolllock',
  'contextmenu',
]);

export function normalizeKeyInput(rawKey: string): string | null {
  if (typeof rawKey !== 'string' || rawKey.length === 0) return null;
  if (rawKey === ' ' || rawKey === 'Spacebar') return ' ';
  const lower = rawKey.toLowerCase();
  if (RESERVED_KEYS.has(lower)) return null;
  if (lower.length > 24) return null;
  return lower;
}

export function formatKeyLabel(key: string): string {
  if (key === ' ') return 'Space';
  if (key === 'shift') return 'Shift';
  if (key === 'control') return 'Ctrl';
  if (key === 'alt') return 'Alt';
  if (key === 'tab') return 'Tab';
  if (key === 'arrowup') return 'Up';
  if (key === 'arrowdown') return 'Down';
  if (key === 'arrowleft') return 'Left';
  if (key === 'arrowright') return 'Right';
  if (key === 'backspace') return 'Bksp';
  return key.length === 1 ? key.toUpperCase() : key.charAt(0).toUpperCase() + key.slice(1);
}

export function normalizeKeyBindings(raw: unknown): KeyBindingMap {
  const out = {} as KeyBindingMap;
  const used = new Set<string>();
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;

  // Pass 1: honor valid, unique explicit bindings first
  if (r) {
    for (const meta of KEY_ACTION_META) {
      const candidate = normalizeKeyInput(String(r[meta.id] ?? ''));
      if (candidate && !used.has(candidate)) {
        out[meta.id] = candidate;
        used.add(candidate);
      }
    }
  }

  // Pass 2: fill any missing/duplicate actions with their default if free, otherwise first free default
  for (const meta of KEY_ACTION_META) {
    if (out[meta.id]) continue;
    if (!used.has(meta.defaultKey)) {
      out[meta.id] = meta.defaultKey;
      used.add(meta.defaultKey);
    } else {
      const freeFallback = KEY_ACTION_META.map((m) => m.defaultKey).find((k) => !used.has(k));
      out[meta.id] = freeFallback ?? meta.defaultKey;
      used.add(out[meta.id]);
    }
  }
  return out;
}

export function detectKeyConflict(
  bindings: KeyBindingMap,
  targetAction: KeyActionId,
  candidateKey: string,
): KeyActionId | null {
  const normalized = normalizeKeyInput(candidateKey);
  if (!normalized) return null;
  for (const meta of KEY_ACTION_META) {
    if (meta.id !== targetAction && bindings[meta.id] === normalized) {
      return meta.id;
    }
  }
  return null;
}

export function applyKeyRebind(
  bindings: KeyBindingMap,
  targetAction: KeyActionId,
  candidateKey: string,
  swapOnConflict = false,
): {
  bindings: KeyBindingMap;
  conflictAction: KeyActionId | null;
  applied: boolean;
} {
  const normalized = normalizeKeyInput(candidateKey);
  if (!normalized) {
    return { bindings, conflictAction: null, applied: false };
  }
  const conflictAction = detectKeyConflict(bindings, targetAction, normalized);
  if (conflictAction && !swapOnConflict) {
    return { bindings, conflictAction, applied: false };
  }
  const next: KeyBindingMap = { ...bindings };
  const prevKey = next[targetAction];
  next[targetAction] = normalized;
  if (conflictAction && swapOnConflict) {
    next[conflictAction] = prevKey;
  }
  return { bindings: next, conflictAction, applied: true };
}

export function createDefaultSettings(): GameSettings {
  const preset: QualityPreset = 'medium';
  const spec = GRAPHICS_PRESET_SPECS[preset];
  return {
    cameraView: 'near',
    transmission: 'auto',
    keyBindings: { ...DEFAULT_KEY_BINDINGS },
    qualityPreset: preset,
    renderScale: spec.renderScale,
    exposure: 1.0,
    aaMode: 'auto',
    postFx: { ...spec.postFx },
  };
}

function normalizePostFx(raw: unknown, fallback: PostFxSettings): PostFxSettings {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const r = raw as Record<string, unknown>;
  return {
    enabled: typeof r.enabled === 'boolean' ? r.enabled : fallback.enabled,
    bloom: typeof r.bloom === 'boolean' ? r.bloom : fallback.bloom,
    colorGrade: typeof r.colorGrade === 'boolean' ? r.colorGrade : fallback.colorGrade,
    vignette: typeof r.vignette === 'boolean' ? r.vignette : fallback.vignette,
    filmGrain: typeof r.filmGrain === 'boolean' ? r.filmGrain : fallback.filmGrain,
    speedBlur: typeof r.speedBlur === 'boolean' ? r.speedBlur : fallback.speedBlur,
    fovKick: typeof r.fovKick === 'boolean' ? r.fovKick : fallback.fovKick,
  };
}

export function normalizeSettings(raw: unknown): GameSettings {
  const def = createDefaultSettings();
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Record<string, unknown>;
  const cameraView: CameraViewMode =
    typeof r.cameraView === 'string' &&
    (CAMERA_VIEW_ORDER as readonly string[]).includes(r.cameraView)
      ? (r.cameraView as CameraViewMode)
      : def.cameraView;
  const transmission: TransmissionMode =
    r.transmission === 'manual' || r.transmission === 'auto'
      ? r.transmission
      : def.transmission;
  const qualityPreset: QualityPreset = isQualityPreset(r.qualityPreset)
    ? r.qualityPreset
    : def.qualityPreset;
  const presetSpec = GRAPHICS_PRESET_SPECS[qualityPreset];
  const aaMode: AntiAliasMode =
    r.aaMode === 'auto' ||
    r.aaMode === 'none' ||
    r.aaMode === 'smaa' ||
    r.aaMode === 'msaa4'
      ? r.aaMode
      : 'auto';
  return {
    cameraView,
    transmission,
    keyBindings: normalizeKeyBindings(r.keyBindings),
    qualityPreset,
    renderScale: clampRenderScale(r.renderScale, presetSpec.renderScale),
    exposure: clampExposure(r.exposure, 1.0),
    aaMode,
    postFx: normalizePostFx(r.postFx, presetSpec.postFx),
  };
}

function getDesktopBridge() {
  return typeof window !== 'undefined' && window.redlineDesktop?.isDesktop
    ? window.redlineDesktop
    : null;
}

export function loadSettings(): GameSettings {
  const desktop = getDesktopBridge();
  try {
    if (desktop) {
      const diskRaw = desktop.readSaveSync(SETTINGS_STORAGE_KEY);
      if (diskRaw) return normalizeSettings(JSON.parse(diskRaw));
      const localRaw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (localRaw) {
        const migrated = normalizeSettings(JSON.parse(localRaw));
        persistSettings(migrated);
        return migrated;
      }
      return createDefaultSettings();
    }
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return createDefaultSettings();
    return normalizeSettings(JSON.parse(raw));
  } catch {
    return createDefaultSettings();
  }
}

export function persistSettings(settings: GameSettings): void {
  const serialized = JSON.stringify(settings);
  const desktop = getDesktopBridge();
  if (desktop) {
    void desktop.writeSave(SETTINGS_STORAGE_KEY, serialized);
  }
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, serialized);
  } catch {
    // ignore storage quota errors
  }
}

export function cycleCameraView(current: CameraViewMode): CameraViewMode {
  const idx = CAMERA_VIEW_ORDER.indexOf(current);
  return CAMERA_VIEW_ORDER[(idx + 1) % CAMERA_VIEW_ORDER.length];
}

export function computeMirrorViewport(
  viewW: number,
  viewH: number,
  out?: MirrorViewportRect,
): MirrorViewportRect {
  const safeW = Math.max(320, Math.round(viewW));
  const safeH = Math.max(200, Math.round(viewH));
  const w = Math.round(Math.min(340, Math.max(176, safeW * 0.24)));
  const h = Math.round(w * 0.30);
  const x = Math.round((safeW - w) * 0.5);
  const y = Math.max(8, safeH - h - 12);
  if (out) {
    out.x = x;
    out.y = y;
    out.w = w;
    out.h = h;
    return out;
  }
  return { x, y, w, h };
}
