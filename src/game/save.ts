import { CARS } from './constants';
import { SAVE_VERSION, createDefaultSave, normalizeSaveState } from './rules';
import type { SaveState } from './types';

const STORAGE_KEY = 'rc4';
const LEGACY_STORAGE_KEY = 'rc3';

const CORE_SAVE_KEYS = [
  'cash',
  'own',
  'sel',
  'bl',
  'carBuilds',
  'up',
  'pc',
  'eventsWon',
  'bty',
] as const;

export interface SaveSummary {
  playerName: string;
  version: number;
  cash: number;
  ownedCars: number;
  blacklistDefeated: number;
  eventsWon: number;
  selectedCarName: string;
}

export interface SaveImportValidationSuccess {
  ok: true;
  save: SaveState;
  sourceVersion: number;
  migrated: boolean;
  summary: SaveSummary;
}

export interface SaveImportValidationFailure {
  ok: false;
  error: string;
}

export type SaveImportValidationResult =
  | SaveImportValidationSuccess
  | SaveImportValidationFailure;

function getDesktopBridge() {
  return typeof window !== 'undefined' && window.redlineDesktop?.isDesktop
    ? window.redlineDesktop
    : null;
}

export function loadSave(): SaveState {
  const desktop = getDesktopBridge();
  try {
    // 1. In Electron, prefer app-data save file first
    if (desktop) {
      const diskRaw = desktop.readSaveSync(STORAGE_KEY);
      if (diskRaw) {
        return normalizeSaveState(JSON.parse(diskRaw));
      }
      // Import existing localStorage save into app-data on first desktop launch
      const localRaw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
      if (localRaw) {
        const migrated = normalizeSaveState(JSON.parse(localRaw));
        persistSave(migrated);
        return migrated;
      }
      const legacyDiskRaw = desktop.readSaveSync(LEGACY_STORAGE_KEY);
      if (legacyDiskRaw) {
        const migrated = normalizeSaveState(JSON.parse(legacyDiskRaw));
        persistSave(migrated);
        return migrated;
      }
      return createDefaultSave();
    }

    // 2. Browser path (unchanged)
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return normalizeSaveState(JSON.parse(raw));
    }
    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!legacyRaw) return createDefaultSave();
    const migrated = normalizeSaveState(JSON.parse(legacyRaw));
    persistSave(migrated);
    return migrated;
  } catch {
    return createDefaultSave();
  }
}

export function persistSave(save: SaveState): void {
  const serialized = JSON.stringify(save);
  const desktop = getDesktopBridge();
  if (desktop) {
    void desktop.writeSave(STORAGE_KEY, serialized);
  }
  try {
    localStorage.setItem(STORAGE_KEY, serialized);
  } catch {
    // ignore storage quota errors
  }
}

export function formatDesktopSaveFilePath(savesDir: string): string {
  const trimmed = savesDir.trim().replace(/[\\/]+$/, '');
  const sep = trimmed.includes('\\') && !trimmed.includes('/') ? '\\' : '/';
  return `${trimmed}${sep}${STORAGE_KEY}.json`;
}

export async function getDesktopSaveFilePath(): Promise<string | null> {
  const desktop = getDesktopBridge();
  if (!desktop) return null;
  try {
    const dir = await desktop.getUserDataPath();
    if (typeof dir !== 'string' || !dir.trim()) return null;
    return formatDesktopSaveFilePath(dir);
  } catch {
    return null;
  }
}

export function summarizeSave(save: SaveState): SaveSummary {
  const ownedCars = save.own.reduce((acc, v) => acc + (v ? 1 : 0), 0);
  const blacklistDefeated = save.bl.reduce((acc, v) => acc + (v ? 1 : 0), 0);
  const selectedCarName = CARS[save.sel]?.name ?? CARS[0].name;
  return {
    playerName: save.playerName,
    version: save.version,
    cash: save.cash,
    ownedCars,
    blacklistDefeated,
    eventsWon: save.eventsWon,
    selectedCarName,
  };
}

export function getExportSaveFilename(playerName?: string): string {
  const slug = (playerName ?? 'driver')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  return `redline-city-save-${slug || 'driver'}.json`;
}

/**
 * Serializes the full save in its exact existing format (with top-level `version` field).
 */
export function exportSaveToJson(save: SaveState): string {
  return JSON.stringify(normalizeSaveState(save), null, 2);
}

/**
 * Validates an imported save JSON string, rejects corrupted or unsupported future versions,
 * and runs the existing `normalizeSaveState` migration pipeline.
 */
export function validateAndMigrateImportedSave(rawJson: string): SaveImportValidationResult {
  if (typeof rawJson !== 'string' || rawJson.trim().length === 0) {
    return { ok: false, error: 'The selected file is empty.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Invalid JSON file. Please select a valid Redline City save export.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Save file must contain a JSON object.' };
  }

  const record = parsed as Record<string, unknown>;
  const hasVersion = record.version !== undefined;
  let sourceVersion = 1;

  if (hasVersion) {
    const numVer = Number(record.version);
    if (!Number.isInteger(numVer) || numVer < 1) {
      return { ok: false, error: 'Invalid save version field.' };
    }
    if (numVer > SAVE_VERSION) {
      return {
        ok: false,
        error: `Unsupported save version (v${numVer}). This build supports up to v${SAVE_VERSION}.`,
      };
    }
    sourceVersion = numVer;
  }

  const recognizedCoreCount = CORE_SAVE_KEYS.filter((k) => record[k] !== undefined).length;
  if ((hasVersion && recognizedCoreCount < 1) || (!hasVersion && recognizedCoreCount < 2)) {
    return {
      ok: false,
      error: 'This JSON file does not appear to be a Redline City save.',
    };
  }

  if (record.cash !== undefined && (!Number.isFinite(Number(record.cash)) || Number(record.cash) < 0)) {
    return { ok: false, error: 'Invalid cash value in save file.' };
  }
  if (record.own !== undefined && !Array.isArray(record.own)) {
    return { ok: false, error: 'Invalid garage ownership array in save file.' };
  }
  if (record.bl !== undefined && !Array.isArray(record.bl)) {
    return { ok: false, error: 'Invalid Blacklist progress array in save file.' };
  }
  if (
    record.carBuilds !== undefined &&
    (record.carBuilds === null || typeof record.carBuilds !== 'object' || Array.isArray(record.carBuilds))
  ) {
    return { ok: false, error: 'Invalid carBuilds object in save file.' };
  }

  const migratedSave = normalizeSaveState(record);
  return {
    ok: true,
    save: migratedSave,
    sourceVersion,
    migrated: sourceVersion < SAVE_VERSION,
    summary: summarizeSave(migratedSave),
  };
}

export function downloadSaveJson(save: SaveState): string {
  const filename = getExportSaveFilename(save.playerName);
  const json = exportSaveToJson(save);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

