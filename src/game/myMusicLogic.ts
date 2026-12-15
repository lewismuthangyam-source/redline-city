export const MUSIC_MAX_TRACKS = 500;
export const MUSIC_IDB_MAX_BYTES = 150 * 1024 * 1024; // 150 MB IndexedDB blob fallback cap
export const MUSIC_DUCK_GAIN = Math.pow(10, -9 / 20); // ~0.3548 (-9 dB)

export type MusicSourceMode = 'synth' | 'my_music' | 'off';
export type MusicPursuitBehavior = 'keep' | 'pursuit';
export type MusicStorageTier = 'fs-handle' | 'indexeddb' | 'session-only';

export interface ParsedAudioTags {
  title: string;
  artist: string;
  durationSec: number;
  usedFallback: boolean;
}

export interface MusicQueueState {
  total: number;
  shuffle: boolean;
  current: number;
  bag: number[];
  history: number[];
  playedCount: number;
}

export interface StorageTierDecision {
  tier: MusicStorageTier;
  warning: string | null;
}

const AUDIO_EXT_RE = /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|webm)$/i;

export function cleanTrackFromFileName(fileName: string): { title: string; artist: string } {
  const stripped = fileName.replace(AUDIO_EXT_RE, '').replace(/_/g, ' ').trim();
  const withoutTrackNum = stripped.replace(/^\d{1,3}\s*[-.)]\s*/, '').trim();
  const dashIdx = withoutTrackNum.indexOf(' - ');
  if (dashIdx > 0 && dashIdx < withoutTrackNum.length - 3) {
    const artist = withoutTrackNum.slice(0, dashIdx).trim();
    const title = withoutTrackNum.slice(dashIdx + 3).trim();
    if (artist && title) {
      return { artist, title };
    }
  }
  return {
    title: withoutTrackNum || stripped || 'Unknown Track',
    artist: 'Unknown Artist',
  };
}

function decodeTextSlice(bytes: Uint8Array, encodingByte: number): string {
  if (bytes.length === 0) return '';
  let str = '';
  try {
    if (encodingByte === 0) {
      // ISO-8859-1
      for (let i = 0; i < bytes.length; i++) {
        if (bytes[i] === 0) break;
        str += String.fromCharCode(bytes[i]);
      }
    } else if (encodingByte === 1 || encodingByte === 2) {
      // UTF-16 with BOM (1) or UTF-16BE (2)
      let start = 0;
      let littleEndian = false;
      if (encodingByte === 1 && bytes.length >= 2) {
        if (bytes[0] === 0xff && bytes[1] === 0xfe) {
          littleEndian = true;
          start = 2;
        } else if (bytes[0] === 0xfe && bytes[1] === 0xff) {
          littleEndian = false;
          start = 2;
        }
      }
      const view = new DataView(bytes.buffer, bytes.byteOffset + start, bytes.byteLength - start);
      const decoder = new TextDecoder(littleEndian ? 'utf-16le' : 'utf-16be');
      str = decoder.decode(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
    } else {
      // UTF-8 (encoding 3)
      str = new TextDecoder('utf-8').decode(bytes);
    }
  } catch {
    for (let i = 0; i < bytes.length; i++) {
      if (bytes[i] >= 32 && bytes[i] < 127) str += String.fromCharCode(bytes[i]);
    }
  }
  return str.replace(/\0+$/g, '').trim();
}

function readUInt32BE(b: Uint8Array, off: number): number {
  if (off + 4 > b.length) return 0;
  return ((b[off] << 24) | (b[off + 1] << 16) | (b[off + 2] << 8) | b[off + 3]) >>> 0;
}

function readSynchsafe32(b: Uint8Array, off: number): number {
  if (off + 4 > b.length) return 0;
  return (
    ((b[off] & 0x7f) << 21) |
    ((b[off + 1] & 0x7f) << 14) |
    ((b[off + 2] & 0x7f) << 7) |
    (b[off + 3] & 0x7f)
  );
}

function readAscii(b: Uint8Array, off: number, len: number): string {
  let out = '';
  const end = Math.min(b.length, off + len);
  for (let i = off; i < end; i++) {
    out += String.fromCharCode(b[i]);
  }
  return out;
}

function parseId3v2(head: Uint8Array): { title?: string; artist?: string; durationSec?: number } {
  if (head.length < 10 || head[0] !== 0x49 || head[1] !== 0x44 || head[2] !== 0x33) {
    return {};
  }
  const major = head[3];
  const flags = head[5];
  const tagSize = readSynchsafe32(head, 6);
  let pos = 10;
  // Skip extended header in v2.3/v2.4 if present
  if ((flags & 0x40) !== 0 && pos + 4 <= head.length) {
    const extSize = major === 4 ? readSynchsafe32(head, pos) : readUInt32BE(head, pos);
    pos += Math.max(4, major === 4 ? extSize : extSize + 4);
  }
  const limit = Math.min(head.length, 10 + tagSize);
  const out: { title?: string; artist?: string; durationSec?: number } = {};

  while (pos + (major === 2 ? 6 : 10) <= limit) {
    if (head[pos] === 0) break; // Padding
    if (major === 2) {
      const id = readAscii(head, pos, 3);
      const size = (head[pos + 3] << 16) | (head[pos + 4] << 8) | head[pos + 5];
      pos += 6;
      if (size <= 0 || pos + size > limit) break;
      const enc = head[pos];
      const text = decodeTextSlice(head.subarray(pos + 1, pos + size), enc);
      if (id === 'TT2' && text) out.title = text;
      else if (id === 'TP1' && text) out.artist = text;
      pos += size;
    } else {
      const id = readAscii(head, pos, 4);
      const size = major === 4 ? readSynchsafe32(head, pos + 4) : readUInt32BE(head, pos + 4);
      pos += 10;
      if (size <= 0 || pos + size > limit) break;
      if (id === 'TIT2' || id === 'TPE1' || id === 'TLEN') {
        const enc = head[pos];
        const text = decodeTextSlice(head.subarray(pos + 1, pos + size), enc);
        if (id === 'TIT2' && text) out.title = text;
        else if (id === 'TPE1' && text) out.artist = text;
        else if (id === 'TLEN' && text) {
          const ms = Number(text);
          if (Number.isFinite(ms) && ms > 0) out.durationSec = ms / 1000;
        }
      }
      pos += size;
    }
    if (out.title && out.artist && out.durationSec) break;
  }
  return out;
}

function parseId3v1(tail: Uint8Array): { title?: string; artist?: string } {
  if (tail.length < 128) return {};
  const start = tail.length - 128;
  if (tail[start] !== 0x54 || tail[start + 1] !== 0x41 || tail[start + 2] !== 0x47) {
    return {};
  }
  const title = decodeTextSlice(tail.subarray(start + 3, start + 33), 0);
  const artist = decodeTextSlice(tail.subarray(start + 33, start + 63), 0);
  return {
    title: title || undefined,
    artist: artist || undefined,
  };
}

function scanMp4Atoms(
  buf: Uint8Array,
  start: number,
  end: number,
  out: { title?: string; artist?: string; durationSec?: number },
  depth = 0,
): void {
  if (depth > 6) return;
  let pos = start;
  while (pos + 8 <= end) {
    const size = readUInt32BE(buf, pos);
    const type = readAscii(buf, pos + 4, 4);
    if (size < 8 || pos + size > end) {
      // Handle container boundaries clipped at slice edge by descending inside known containers
      if (type === 'moov' || type === 'udta' || type === 'meta' || type === 'ilst') {
        const inner = type === 'meta' ? pos + 12 : pos + 8;
        if (inner < end) scanMp4Atoms(buf, inner, end, out, depth + 1);
      }
      break;
    }
    if (type === 'moov' || type === 'udta' || type === 'ilst') {
      scanMp4Atoms(buf, pos + 8, pos + size, out, depth + 1);
    } else if (type === 'meta') {
      scanMp4Atoms(buf, pos + 12, pos + size, out, depth + 1);
    } else if (type === 'mvhd' && size >= 32) {
      const version = buf[pos + 8];
      if (version === 0 && pos + 28 <= pos + size) {
        const timescale = readUInt32BE(buf, pos + 20);
        const dur = readUInt32BE(buf, pos + 24);
        if (timescale > 0 && dur > 0) out.durationSec = dur / timescale;
      }
    } else if (type === '\xa9nam' || type === '\xa9ART') {
      // Look for nested 'data' atom inside iTunes metadata item
      let dp = pos + 8;
      while (dp + 16 <= pos + size) {
        const dSize = readUInt32BE(buf, dp);
        const dType = readAscii(buf, dp + 4, 4);
        if (dSize < 16 || dp + dSize > pos + size) break;
        if (dType === 'data') {
          const text = new TextDecoder('utf-8').decode(buf.subarray(dp + 16, dp + dSize)).trim();
          if (type === '\xa9nam' && text) out.title = text;
          if (type === '\xa9ART' && text) out.artist = text;
        }
        dp += dSize;
      }
    }
    pos += size;
  }
}

function parseMp4Tags(bytes: Uint8Array): { title?: string; artist?: string; durationSec?: number } {
  if (bytes.length < 12) return {};
  const isMp4Head = readAscii(bytes, 4, 4) === 'ftyp';
  const hasMoovOrIlst =
    isMp4Head ||
    readAscii(bytes, 4, 4) === 'moov' ||
    readAscii(bytes, 4, 4) === 'udta' ||
    readAscii(bytes, 4, 4) === 'ilst';
  if (!hasMoovOrIlst) return {};
  const out: { title?: string; artist?: string; durationSec?: number } = {};
  scanMp4Atoms(bytes, 0, bytes.length, out, 0);
  return out;
}

/**
 * Reads ID3v2 / ID3v1 / MP4 metadata from only the first and last few KB of a file,
 * falling back cleanly to filename parsing.
 */
export function parseAudioTagsFromSlices(
  headBytes: Uint8Array,
  tailBytes: Uint8Array,
  fileName: string,
): ParsedAudioTags {
  const v2 = parseId3v2(headBytes);
  const v1 = parseId3v1(tailBytes);
  const mp4Head = parseMp4Tags(headBytes);
  const mp4Tail = mp4Head.title && mp4Head.artist ? {} : parseMp4Tags(tailBytes);

  const fallback = cleanTrackFromFileName(fileName);
  const tagTitle = v2.title || mp4Head.title || mp4Tail.title || v1.title;
  const tagArtist = v2.artist || mp4Head.artist || mp4Tail.artist || v1.artist;
  const durationSec = v2.durationSec ?? mp4Head.durationSec ?? mp4Tail.durationSec ?? 0;

  return {
    title: tagTitle || fallback.title,
    artist: tagArtist || fallback.artist,
    durationSec,
    usedFallback: !tagTitle,
  };
}

// ==================== SHUFFLE-WITHOUT-REPEAT & HISTORY QUEUE ====================

function buildShuffledBag(total: number, excludeIndex: number, rand: () => number): number[] {
  const list: number[] = [];
  for (let i = 0; i < total; i++) {
    if (total > 1 && i === excludeIndex) continue;
    list.push(i);
  }
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  if (total > 1 && excludeIndex >= 0 && excludeIndex < total) {
    // Re-add excluded index near the back of the next cycle only on fresh cycle?
    // Wait: during the FIRST cycle (excludeIndex === -1), every track is in the bag.
    // On refill after all tracks played, append excludeIndex at a non-first slot if needed so it still plays once per cycle.
    const insertAt = Math.max(1, Math.min(list.length, Math.floor(1 + rand() * list.length)));
    list.splice(insertAt, 0, excludeIndex);
  }
  return list;
}

export function createMusicQueue(
  total: number,
  shuffle: boolean,
  rand: () => number = Math.random,
): MusicQueueState {
  if (total <= 0) {
    return { total: 0, shuffle, current: -1, bag: [], history: [], playedCount: 0 };
  }
  if (!shuffle) {
    return { total, shuffle: false, current: 0, bag: [], history: [], playedCount: 1 };
  }
  const bag = buildShuffledBag(total, -1, rand);
  const first = bag.shift() ?? 0;
  return { total, shuffle: true, current: first, bag, history: [], playedCount: 1 };
}

export function setQueueShuffle(
  state: MusicQueueState,
  shuffle: boolean,
  rand: () => number = Math.random,
): MusicQueueState {
  if (state.total <= 0) return { ...state, shuffle };
  if (state.shuffle === shuffle) return state;
  if (!shuffle) {
    return { ...state, shuffle: false, bag: [] };
  }
  const bag = buildShuffledBag(state.total, state.current, rand).filter((i) => i !== state.current);
  return { ...state, shuffle: true, bag };
}

export function peekNextTrackIndex(state: MusicQueueState): number {
  if (state.total <= 0) return -1;
  if (!state.shuffle) return (state.current + 1) % state.total;
  if (state.bag.length > 0) return state.bag[0];
  return state.total > 1 ? (state.current + 1) % state.total : 0;
}

export function advanceQueueNext(
  state: MusicQueueState,
  rand: () => number = Math.random,
): MusicQueueState {
  if (state.total <= 0) return state;
  const nextHistory = state.current >= 0 ? [...state.history.slice(-99), state.current] : state.history;
  if (!state.shuffle) {
    const next = (state.current + 1) % state.total;
    return {
      ...state,
      current: next,
      history: nextHistory,
      playedCount: state.playedCount + 1,
    };
  }
  let bag = [...state.bag];
  if (bag.length === 0) {
    bag = buildShuffledBag(state.total, state.current, rand);
  }
  const next = bag.shift() ?? 0;
  return {
    ...state,
    current: next,
    bag,
    history: nextHistory,
    playedCount: state.playedCount + 1,
  };
}

export function stepQueuePrevious(state: MusicQueueState): MusicQueueState {
  if (state.total <= 0) return state;
  if (state.history.length === 0) {
    if (!state.shuffle) {
      const prev = (state.current - 1 + state.total) % state.total;
      return { ...state, current: prev };
    }
    return state;
  }
  const nextHistory = state.history.slice(0, -1);
  const prev = state.history[state.history.length - 1];
  return {
    ...state,
    current: prev,
    history: nextHistory,
  };
}

// ==================== DUCKING STATE MACHINE (~ -9 dB) ====================

export interface DuckingState {
  gain: number;
  ducked: boolean;
}

export function evaluateDuckingTarget(params: {
  enabled: boolean;
  policeRadioActive: boolean;
  sirenAudible: boolean;
}): { targetGain: number; ducked: boolean } {
  const shouldDuck = params.enabled && (params.policeRadioActive || params.sirenAudible);
  return {
    targetGain: shouldDuck ? MUSIC_DUCK_GAIN : 1.0,
    ducked: shouldDuck,
  };
}

export function stepDuckingState(
  currentGain: number,
  params: { enabled: boolean; policeRadioActive: boolean; sirenAudible: boolean },
  dt: number,
): DuckingState {
  const { targetGain, ducked } = evaluateDuckingTarget(params);
  const rate = targetGain < currentGain ? 14 : 4.2; // fast duck attack, smooth release
  const nextGain = currentGain + (targetGain - currentGain) * Math.min(1, dt * rate);
  return { gain: nextGain, ducked };
}

// ==================== PERSISTENCE FALLBACK TIER ====================

export function determineMusicStorageTier(opts: {
  hasFsAccess: boolean;
  hasIndexedDb: boolean;
  totalBytes: number;
  maxIdbBytes?: number;
}): StorageTierDecision {
  const maxBytes = opts.maxIdbBytes ?? MUSIC_IDB_MAX_BYTES;
  if (opts.hasFsAccess) {
    return { tier: 'fs-handle', warning: null };
  }
  if (opts.hasIndexedDb) {
    if (opts.totalBytes <= maxBytes) {
      return { tier: 'indexeddb', warning: null };
    }
    const mb = Math.round(maxBytes / (1024 * 1024));
    return {
      tier: 'session-only',
      warning: `Library exceeds the ${mb} MB IndexedDB limit; tracks will stay loaded for this session only.`,
    };
  }
  return {
    tier: 'session-only',
    warning: 'Persistent storage unavailable in this browser; tracks must be re-selected next session.',
  };
}
