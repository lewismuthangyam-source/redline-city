import {
  MUSIC_IDB_MAX_BYTES,
  MUSIC_MAX_TRACKS,
  type MusicStorageTier,
  determineMusicStorageTier,
  parseAudioTagsFromSlices,
} from './myMusicLogic';

export interface MusicTrackMeta {
  id: string;
  title: string;
  artist: string;
  durationSec: number;
  sizeBytes: number;
  fileName: string;
}

export interface MusicAddResult {
  added: number;
  skippedCap: number;
  warning: string | null;
}

/**
 * Abstract audio source interface for player-supplied music.
 * Web implements BrowserFileSource; future Android/native targets can provide their own MusicSource.
 */
export interface MusicSource {
  readonly storageMode: MusicStorageTier;
  readonly storageWarning: string | null;
  listTracks(): Promise<MusicTrackMeta[]>;
  getPlayableUrl(trackId: string): Promise<string | null>;
  releaseUrl(trackId: string, url: string): void;
  pickFiles(): Promise<MusicAddResult>;
  pickFolder(): Promise<MusicAddResult>;
  addFiles(files: File[] | FileList): Promise<MusicAddResult>;
  restorePersisted(): Promise<{ tracks: MusicTrackMeta[]; warning: string | null }>;
  clear(): Promise<void>;
}

const DB_NAME = 'redline-my-music-v1';
const DB_VERSION = 1;
const STORE_META = 'meta';
const STORE_PAYLOAD = 'payload';
const AUDIO_FILE_RE = /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|webm)$/i;
const HEAD_SLICE_BYTES = 64 * 1024;
const TAIL_SLICE_BYTES = 16 * 1024;
const SCAN_CHUNK_SIZE = 12;

interface StoredLibraryMeta {
  tracks: MusicTrackMeta[];
  tier: MusicStorageTier;
}

interface StoredPayloadRecord {
  id: string;
  handle?: FileSystemFileHandle;
  blob?: Blob;
}

interface FsWindow extends Window {
  showOpenFilePicker?: (opts?: {
    multiple?: boolean;
    types?: Array<{ description?: string; accept: Record<string, string[]> }>;
  }) => Promise<FileSystemFileHandle[]>;
  showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
}

function isAudioFileCandidate(file: File): boolean {
  if (file.type && file.type.startsWith('audio/')) return true;
  return AUDIO_FILE_RE.test(file.name);
}

function yieldChunk(): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

function openLibraryDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_META)) db.createObjectStore(STORE_META);
        if (!db.objectStoreNames.contains(STORE_PAYLOAD)) db.createObjectStore(STORE_PAYLOAD, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGetMeta(db: IDBDatabase): Promise<StoredLibraryMeta | null> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get('library');
      req.onsuccess = () => resolve((req.result as StoredLibraryMeta | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPutLibrary(
  db: IDBDatabase,
  meta: StoredLibraryMeta,
  payloads: StoredPayloadRecord[],
): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_META, STORE_PAYLOAD], 'readwrite');
      tx.objectStore(STORE_META).put(meta, 'library');
      const pStore = tx.objectStore(STORE_PAYLOAD);
      for (const rec of payloads) {
        pStore.put(rec);
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function idbGetPayload(db: IDBDatabase, id: string): Promise<StoredPayloadRecord | null> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PAYLOAD, 'readonly');
      const req = tx.objectStore(STORE_PAYLOAD).get(id);
      req.onsuccess = () => resolve((req.result as StoredPayloadRecord | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbClearAll(db: IDBDatabase): Promise<void> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_META, STORE_PAYLOAD], 'readwrite');
      tx.objectStore(STORE_META).clear();
      tx.objectStore(STORE_PAYLOAD).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export class BrowserFileSource implements MusicSource {
  private tracks: MusicTrackMeta[] = [];
  private memoryFiles = new Map<string, File>();
  private handles = new Map<string, FileSystemFileHandle>();
  private mode: MusicStorageTier = 'session-only';
  private warning: string | null = null;

  get storageMode(): MusicStorageTier {
    return this.mode;
  }

  get storageWarning(): string | null {
    return this.warning;
  }

  async listTracks(): Promise<MusicTrackMeta[]> {
    return [...this.tracks];
  }

  async restorePersisted(): Promise<{ tracks: MusicTrackMeta[]; warning: string | null }> {
    const db = await openLibraryDb();
    if (!db) {
      this.mode = 'session-only';
      return { tracks: [...this.tracks], warning: this.warning };
    }
    const meta = await idbGetMeta(db);
    if (!meta || !Array.isArray(meta.tracks) || meta.tracks.length === 0) {
      this.mode = meta?.tier ?? 'session-only';
      return { tracks: [], warning: null };
    }

    const restoredTracks: MusicTrackMeta[] = [];
    for (const t of meta.tracks.slice(0, MUSIC_MAX_TRACKS)) {
      const rec = await idbGetPayload(db, t.id);
      if (!rec) continue;
      if (rec.handle) {
        this.handles.set(t.id, rec.handle);
        restoredTracks.push(t);
      } else if (rec.blob) {
        this.memoryFiles.set(t.id, new File([rec.blob], t.fileName, { type: rec.blob.type }));
        restoredTracks.push(t);
      }
    }
    this.tracks = restoredTracks;
    this.mode = meta.tier;
    if (restoredTracks.length === 0 && meta.tracks.length > 0) {
      this.warning = 'Previous tracks could not be restored; please re-select your music.';
    }
    return { tracks: [...this.tracks], warning: this.warning };
  }

  async pickFiles(): Promise<MusicAddResult> {
    const w = window as FsWindow;
    if (typeof w.showOpenFilePicker === 'function') {
      try {
        const picked = await w.showOpenFilePicker({
          multiple: true,
          types: [
            {
              description: 'Audio files',
              accept: {
                'audio/*': ['.mp3', '.m4a', '.aac', '.ogg', '.opus', '.wav', '.flac', '.webm'],
              },
            },
          ],
        });
        return this.ingestFileHandles(picked);
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') {
          return { added: 0, skippedCap: 0, warning: this.warning };
        }
        // Fallback cleanly to <input type="file"> if picker blocked by iframe/CSP
      }
    }

    const files = await this.openHiddenInput(false);
    if (files.length === 0) return { added: 0, skippedCap: 0, warning: this.warning };
    return this.addFiles(files);
  }

  async pickFolder(): Promise<MusicAddResult> {
    const w = window as FsWindow;
    if (typeof w.showDirectoryPicker === 'function') {
      try {
        const dir = await w.showDirectoryPicker({ mode: 'read' });
        const collected: FileSystemFileHandle[] = [];
        const walk = async (handle: FileSystemDirectoryHandle, depth = 0): Promise<void> => {
          if (depth > 4 || this.tracks.length + collected.length >= MUSIC_MAX_TRACKS) return;
          const iter = (
            handle as FileSystemDirectoryHandle & {
              values(): AsyncIterableIterator<FileSystemFileHandle | FileSystemDirectoryHandle>;
            }
          ).values();
          for await (const entry of iter) {
            if (this.tracks.length + collected.length >= MUSIC_MAX_TRACKS) break;
            if (entry.kind === 'file') {
              if (AUDIO_FILE_RE.test(entry.name)) {
                collected.push(entry);
              }
            } else if (entry.kind === 'directory') {
              await walk(entry, depth + 1);
            }
          }
        };
        await walk(dir, 0);
        return this.ingestFileHandles(collected);
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') {
          return { added: 0, skippedCap: 0, warning: this.warning };
        }
      }
    }

    const files = await this.openHiddenInput(true);
    if (files.length === 0) return { added: 0, skippedCap: 0, warning: this.warning };
    return this.addFiles(files);
  }

  private openHiddenInput(directory: boolean): Promise<File[]> {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.multiple = true;
      input.accept = 'audio/*,.mp3,.m4a,.aac,.ogg,.opus,.wav,.flac,.webm';
      if (directory) {
        (input as HTMLInputElement & { webkitdirectory?: boolean }).webkitdirectory = true;
      }
      input.style.display = 'none';
      document.body.appendChild(input);

      let settled = false;
      const done = (files: File[]) => {
        if (settled) return;
        settled = true;
        input.remove();
        resolve(files);
      };

      input.addEventListener('change', () => {
        const list = input.files ? Array.from(input.files) : [];
        done(list);
      });
      input.addEventListener('cancel', () => done([]));
      // Safety fallback when cancel event isn't fired
      const onFocus = () => {
        window.setTimeout(() => {
          if (!settled) {
            const list = input.files ? Array.from(input.files) : [];
            done(list);
          }
        }, 400);
        window.removeEventListener('focus', onFocus);
      };
      window.addEventListener('focus', onFocus, { once: true });
      input.click();
    });
  }

  private async ingestFileHandles(handles: FileSystemFileHandle[]): Promise<MusicAddResult> {
    const newEntries: Array<{ meta: MusicTrackMeta; handle: FileSystemFileHandle; file: File }> = [];
    const remainingSlots = Math.max(0, MUSIC_MAX_TRACKS - this.tracks.length);
    let skippedCap = 0;

    for (let i = 0; i < handles.length; i++) {
      if (newEntries.length >= remainingSlots) {
        skippedCap += handles.length - i;
        break;
      }
      const handle = handles[i];
      try {
        const file = await handle.getFile();
        if (!isAudioFileCandidate(file)) continue;
        const meta = await this.scanSingleFileMeta(file);
        newEntries.push({ meta, handle, file });
      } catch {
        // skip unreadable entry
      }
      if ((i + 1) % SCAN_CHUNK_SIZE === 0) {
        await yieldChunk();
      }
    }

    for (const item of newEntries) {
      this.tracks.push(item.meta);
      this.handles.set(item.meta.id, item.handle);
      this.memoryFiles.set(item.meta.id, item.file);
    }

    const db = await openLibraryDb();
    const decision = determineMusicStorageTier({
      hasFsAccess: true,
      hasIndexedDb: Boolean(db),
      totalBytes: this.getTotalBytes(),
    });
    this.mode = decision.tier;
    this.warning = skippedCap > 0 ? `500-track library cap reached (${skippedCap} skipped).` : decision.warning;

    if (db && newEntries.length > 0) {
      const ok = await idbPutLibrary(
        db,
        { tracks: this.tracks, tier: 'fs-handle' },
        newEntries.map((e) => ({ id: e.meta.id, handle: e.handle })),
      );
      if (!ok) {
        this.mode = 'session-only';
        this.warning = 'Could not save file handles; library is active for this session only.';
      }
    }
    return { added: newEntries.length, skippedCap, warning: this.warning };
  }

  async addFiles(filesInput: File[] | FileList): Promise<MusicAddResult> {
    const all = Array.from(filesInput).filter(isAudioFileCandidate);
    const remainingSlots = Math.max(0, MUSIC_MAX_TRACKS - this.tracks.length);
    const slice = all.slice(0, remainingSlots);
    const skippedCap = Math.max(0, all.length - slice.length);

    const addedEntries: Array<{ meta: MusicTrackMeta; file: File }> = [];
    for (let i = 0; i < slice.length; i++) {
      const file = slice[i];
      const meta = await this.scanSingleFileMeta(file);
      addedEntries.push({ meta, file });
      if ((i + 1) % SCAN_CHUNK_SIZE === 0) {
        await yieldChunk();
      }
    }

    for (const entry of addedEntries) {
      this.tracks.push(entry.meta);
      this.memoryFiles.set(entry.meta.id, entry.file);
    }

    const totalBytes = this.getTotalBytes();
    const db = await openLibraryDb();
    const decision = determineMusicStorageTier({
      hasFsAccess: false,
      hasIndexedDb: Boolean(db),
      totalBytes,
      maxIdbBytes: MUSIC_IDB_MAX_BYTES,
    });

    this.mode = decision.tier;
    this.warning =
      skippedCap > 0
        ? `${decision.warning ? `${decision.warning} ` : ''}500-track cap reached (${skippedCap} skipped).`
        : decision.warning;

    if (db && decision.tier === 'indexeddb' && addedEntries.length > 0) {
      const ok = await idbPutLibrary(
        db,
        { tracks: this.tracks, tier: 'indexeddb' },
        addedEntries.map((e) => ({ id: e.meta.id, blob: e.file })),
      );
      if (!ok) {
        this.mode = 'session-only';
        this.warning = 'IndexedDB write quota reached; tracks will stay active for this session only.';
      }
    }

    return { added: addedEntries.length, skippedCap, warning: this.warning };
  }

  private async scanSingleFileMeta(file: File): Promise<MusicTrackMeta> {
    const headLen = Math.min(file.size, HEAD_SLICE_BYTES);
    const tailStart = Math.max(0, file.size - TAIL_SLICE_BYTES);
    const [headBuf, tailBuf] = await Promise.all([
      file.slice(0, headLen).arrayBuffer(),
      file.size > TAIL_SLICE_BYTES ? file.slice(tailStart, file.size).arrayBuffer() : Promise.resolve(new ArrayBuffer(0)),
    ]);
    const head = new Uint8Array(headBuf);
    const tail = tailBuf.byteLength > 0 ? new Uint8Array(tailBuf) : head;
    const parsed = parseAudioTagsFromSlices(head, tail, file.name);
    const id = `trk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    return {
      id,
      title: parsed.title,
      artist: parsed.artist,
      durationSec: parsed.durationSec,
      sizeBytes: file.size,
      fileName: file.name,
    };
  }

  private getTotalBytes(): number {
    let sum = 0;
    for (const t of this.tracks) sum += t.sizeBytes;
    return sum;
  }

  async getPlayableUrl(trackId: string): Promise<string | null> {
    let file = this.memoryFiles.get(trackId) ?? null;
    if (!file) {
      const handle = this.handles.get(trackId);
      if (handle) {
        try {
          const permApi = handle as FileSystemFileHandle & {
            queryPermission?: (desc: { mode: 'read' }) => Promise<PermissionState>;
            requestPermission?: (desc: { mode: 'read' }) => Promise<PermissionState>;
          };
          if (typeof permApi.queryPermission === 'function') {
            let state = await permApi.queryPermission({ mode: 'read' });
            if (state !== 'granted' && typeof permApi.requestPermission === 'function') {
              state = await permApi.requestPermission({ mode: 'read' });
            }
            if (state !== 'granted') return null;
          }
          file = await handle.getFile();
          this.memoryFiles.set(trackId, file);
        } catch {
          return null;
        }
      }
    }
    if (!file) return null;
    return URL.createObjectURL(file);
  }

  releaseUrl(_trackId: string, url: string): void {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  }

  async clear(): Promise<void> {
    this.tracks = [];
    this.memoryFiles.clear();
    this.handles.clear();
    this.warning = null;
    const db = await openLibraryDb();
    if (db) await idbClearAll(db);
  }
}
