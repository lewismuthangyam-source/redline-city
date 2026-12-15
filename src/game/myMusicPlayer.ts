import { type MusicSource, type MusicTrackMeta } from './myMusic';
import {
  type MusicQueueState,
  advanceQueueNext,
  createMusicQueue,
  peekNextTrackIndex,
  setQueueShuffle,
  stepQueuePrevious,
} from './myMusicLogic';

export interface MyMusicRuntimeState {
  tracksCount: number;
  totalSizeBytes: number;
  playing: boolean;
  paused: boolean;
  currentTitle: string | null;
  currentArtist: string | null;
  queueRemaining: number;
  failedCount: number;
}

interface DeckSlot {
  audio: HTMLAudioElement;
  sourceNode: MediaElementAudioSourceNode | null;
  gainNode: GainNode | null;
  trackId: string | null;
  objectUrl: string | null;
}

/**
 * Streams tracks via at most TWO HTMLAudioElements routed through MediaElementAudioSourceNodes
 * into the "my music" GainNode bus. Never decodes whole tracks into memory.
 */
export class MyMusicPlayer {
  private source: MusicSource;
  private tracks: MusicTrackMeta[] = [];
  private queue: MusicQueueState = createMusicQueue(0, true);
  private decks: [DeckSlot, DeckSlot] | null = null;
  private activeDeckIdx: 0 | 1 = 0;
  private preloadedTrackId: string | null = null;
  private preloadedDeckIdx: 0 | 1 | null = null;

  private ac: AudioContext | null = null;
  private busGain: GainNode | null = null;
  private userGestured = false;
  private shuffle = true;
  private crossfadeSec = 2.0;
  private userPaused = false;
  private appPaused = false;
  private blurPaused = false;
  private sourceSuppressed = false; // e.g., source !== 'my_music' or pursuit override

  private crossfadeActive = false;
  private crossfadeFromIdx: 0 | 1 = 0;
  private crossfadeToIdx: 0 | 1 = 1;
  private crossfadeElapsed = 0;

  private failedCount = 0;
  private failedIds = new Set<string>();
  private consecutiveFailures = 0;
  private isAdvancing = false;
  private onTrackChanged?: (meta: MusicTrackMeta | null) => void;
  private onTrackError?: (meta: MusicTrackMeta) => void;

  constructor(
    source: MusicSource,
    callbacks?: {
      onTrackChanged?: (meta: MusicTrackMeta | null) => void;
      onTrackError?: (meta: MusicTrackMeta) => void;
    },
  ) {
    this.source = source;
    this.onTrackChanged = callbacks?.onTrackChanged;
    this.onTrackError = callbacks?.onTrackError;
  }

  getSource(): MusicSource {
    return this.source;
  }

  attachAudioContext(ac: AudioContext, myMusicBus: GainNode): void {
    this.ac = ac;
    this.busGain = myMusicBus;
    this.userGestured = true;
    this.ensureDecks();
    if (this.shouldBePlaying()) {
      void this.ensureStarted();
    }
  }

  private ensureDecks(): void {
    if (this.decks || typeof document === 'undefined' || typeof Audio === 'undefined') return;
    const makeDeck = (idx: 0 | 1): DeckSlot => {
      const audio = new Audio();
      audio.preload = 'auto';
      audio.crossOrigin = 'anonymous';
      let sourceNode: MediaElementAudioSourceNode | null = null;
      let gainNode: GainNode | null = null;
      if (this.ac && this.busGain) {
        try {
          sourceNode = this.ac.createMediaElementSource(audio);
          gainNode = this.ac.createGain();
          gainNode.gain.value = idx === this.activeDeckIdx ? 1 : 0;
          sourceNode.connect(gainNode);
          gainNode.connect(this.busGain);
        } catch {
          // Fallback silently if MediaElementSource cannot attach
        }
      }
      const slot: DeckSlot = { audio, sourceNode, gainNode, trackId: null, objectUrl: null };
      audio.addEventListener('ended', () => {
        if (this.activeDeckIdx === idx && !this.crossfadeActive) {
          void this.next(false);
        }
      });
      audio.addEventListener('error', () => {
        if (this.activeDeckIdx === idx && slot.trackId) {
          this.handleDeckFailure(idx);
        }
      });
      return slot;
    };
    this.decks = [makeDeck(0), makeDeck(1)];
  }

  async refreshFromSource(): Promise<void> {
    this.tracks = await this.source.listTracks();
    this.failedIds.clear();
    this.consecutiveFailures = 0;
    this.queue = createMusicQueue(this.tracks.length, this.shuffle);
    this.clearStandbyPreload();
    if (this.shouldBePlaying()) {
      await this.playCurrentIndex();
    } else if (this.tracks.length === 0) {
      this.stopAll();
      this.onTrackChanged?.(null);
    }
  }

  setConfig(opts: {
    shuffle?: boolean;
    crossfadeSec?: number;
    appPaused?: boolean;
    blurPaused?: boolean;
    sourceSuppressed?: boolean;
  }): void {
    if (opts.shuffle !== undefined && opts.shuffle !== this.shuffle) {
      this.shuffle = opts.shuffle;
      this.queue = setQueueShuffle(this.queue, this.shuffle);
      this.clearStandbyPreload();
    }
    if (opts.crossfadeSec !== undefined) {
      this.crossfadeSec = Math.max(0, Math.min(5, opts.crossfadeSec));
    }
    const prevShould = this.shouldBePlaying();
    if (opts.appPaused !== undefined) this.appPaused = opts.appPaused;
    if (opts.blurPaused !== undefined) this.blurPaused = opts.blurPaused;
    if (opts.sourceSuppressed !== undefined) this.sourceSuppressed = opts.sourceSuppressed;
    const nextShould = this.shouldBePlaying();

    if (prevShould && !nextShould) {
      this.pauseDecks();
    } else if (!prevShould && nextShould) {
      void this.ensureStarted();
    }
  }

  toggleUserPaused(): boolean {
    this.userPaused = !this.userPaused;
    if (this.userPaused) {
      this.pauseDecks();
    } else {
      // Allow manual Play button in Pause Menu to resume playback
      this.appPaused = false;
      void this.ensureStarted();
    }
    return this.userPaused;
  }

  private shouldBePlaying(): boolean {
    return (
      this.userGestured &&
      !this.userPaused &&
      !this.appPaused &&
      !this.blurPaused &&
      !this.sourceSuppressed &&
      this.tracks.length > 0
    );
  }

  private pauseDecks(): void {
    if (!this.decks) return;
    for (const d of this.decks) {
      try {
        if (!d.audio.paused) d.audio.pause();
      } catch {
        // ignore
      }
    }
  }

  stopAll(): void {
    this.crossfadeActive = false;
    if (!this.decks) return;
    for (const d of this.decks) {
      try {
        d.audio.pause();
        d.audio.removeAttribute('src');
        d.audio.load();
      } catch {
        // ignore
      }
      if (d.objectUrl && d.trackId) {
        this.source.releaseUrl(d.trackId, d.objectUrl);
      }
      d.objectUrl = null;
      d.trackId = null;
      if (d.gainNode) d.gainNode.gain.value = 0;
    }
    this.preloadedTrackId = null;
    this.preloadedDeckIdx = null;
  }

  private clearStandbyPreload(): void {
    if (!this.decks || this.preloadedDeckIdx === null) return;
    const standby = this.decks[this.preloadedDeckIdx];
    if (standby && this.preloadedDeckIdx !== this.activeDeckIdx) {
      try {
        standby.audio.pause();
        standby.audio.removeAttribute('src');
      } catch {
        // ignore
      }
      if (standby.objectUrl && standby.trackId) {
        this.source.releaseUrl(standby.trackId, standby.objectUrl);
      }
      standby.objectUrl = null;
      standby.trackId = null;
    }
    this.preloadedTrackId = null;
    this.preloadedDeckIdx = null;
  }

  private async ensureStarted(): Promise<void> {
    if (!this.shouldBePlaying()) return;
    this.ensureDecks();
    if (!this.decks) return;
    const active = this.decks[this.activeDeckIdx];
    const currentMeta = this.getCurrentTrack();
    if (active.trackId && currentMeta && active.trackId === currentMeta.id && active.audio.src) {
      try {
        await active.audio.play();
        if (active.gainNode) active.gainNode.gain.value = 1;
        this.voidPreloadNext();
      } catch {
        this.handleDeckFailure(this.activeDeckIdx);
      }
      return;
    }
    await this.playCurrentIndex();
  }

  private async playCurrentIndex(): Promise<void> {
    if (this.isAdvancing || this.tracks.length === 0 || !this.userGestured) return;
    const meta = this.getCurrentTrack();
    if (!meta) return;
    this.isAdvancing = true;
    try {
      this.ensureDecks();
      if (!this.decks) return;

      // Check if next track was already preloaded onto the standby deck!
      const canCrossfade =
        this.crossfadeSec > 0.1 &&
        this.decks[this.activeDeckIdx].trackId !== null &&
        !this.decks[this.activeDeckIdx].audio.paused;

      const targetDeckIdx: 0 | 1 = canCrossfade ? ((this.activeDeckIdx ^ 1) as 0 | 1) : this.activeDeckIdx;
      const target = this.decks[targetDeckIdx];

      if (this.preloadedDeckIdx === targetDeckIdx && this.preloadedTrackId === meta.id && target.objectUrl) {
        this.preloadedDeckIdx = null;
        this.preloadedTrackId = null;
      } else {
        const url = await this.source.getPlayableUrl(meta.id);
        if (!url) {
          this.markFailedAndSkip(meta);
          return;
        }
        if (target.objectUrl && target.trackId) {
          this.source.releaseUrl(target.trackId, target.objectUrl);
        }
        target.trackId = meta.id;
        target.objectUrl = url;
        target.audio.src = url;
        target.audio.currentTime = 0;
      }

      if (canCrossfade) {
        this.crossfadeFromIdx = this.activeDeckIdx;
        this.crossfadeToIdx = targetDeckIdx;
        this.crossfadeElapsed = 0;
        this.crossfadeActive = true;
        if (target.gainNode) target.gainNode.gain.value = 0;
      } else {
        const other = this.decks[(targetDeckIdx ^ 1) as 0 | 1];
        try {
          other.audio.pause();
        } catch {
          // ignore
        }
        if (other.gainNode) other.gainNode.gain.value = 0;
        if (target.gainNode) target.gainNode.gain.value = 1;
        this.crossfadeActive = false;
      }

      this.activeDeckIdx = targetDeckIdx;
      if (this.shouldBePlaying()) {
        await target.audio.play();
        this.consecutiveFailures = 0;
        this.onTrackChanged?.(meta);
        this.voidPreloadNext();
      } else {
        this.onTrackChanged?.(meta);
      }
    } catch {
      this.markFailedAndSkip(meta);
    } finally {
      this.isAdvancing = false;
    }
  }

  private voidPreloadNext(): void {
    if (!this.decks || this.tracks.length <= 1) return;
    const nextIdx = peekNextTrackIndex(this.queue);
    const nextMeta = nextIdx >= 0 ? this.tracks[nextIdx] : null;
    if (!nextMeta || this.failedIds.has(nextMeta.id)) return;
    const standbyIdx: 0 | 1 = (this.activeDeckIdx ^ 1) as 0 | 1;
    if (this.preloadedDeckIdx === standbyIdx && this.preloadedTrackId === nextMeta.id) return;

    void (async () => {
      const url = await this.source.getPlayableUrl(nextMeta.id);
      if (!url || !this.decks) return;
      if (this.activeDeckIdx === standbyIdx) {
        this.source.releaseUrl(nextMeta.id, url);
        return;
      }
      const standby = this.decks[standbyIdx];
      if (standby.objectUrl && standby.trackId) {
        this.source.releaseUrl(standby.trackId, standby.objectUrl);
      }
      standby.trackId = nextMeta.id;
      standby.objectUrl = url;
      standby.audio.src = url;
      standby.audio.load();
      this.preloadedTrackId = nextMeta.id;
      this.preloadedDeckIdx = standbyIdx;
    })();
  }

  private handleDeckFailure(deckIdx: 0 | 1): void {
    if (!this.decks) return;
    const slot = this.decks[deckIdx];
    const meta = this.tracks.find((t) => t.id === slot.trackId) ?? this.getCurrentTrack();
    if (meta) this.markFailedAndSkip(meta);
  }

  private markFailedAndSkip(meta: MusicTrackMeta): void {
    if (!this.failedIds.has(meta.id)) {
      this.failedIds.add(meta.id);
      this.failedCount++;
    }
    this.consecutiveFailures++;
    this.onTrackError?.(meta);
    if (this.consecutiveFailures >= this.tracks.length) {
      // All tracks failed to play — stop cleanly rather than spinning endlessly
      this.stopAll();
      return;
    }
    this.isAdvancing = false;
    this.queue = advanceQueueNext(this.queue);
    if (this.shouldBePlaying()) {
      void this.playCurrentIndex();
    }
  }

  async next(userInitiated = true): Promise<void> {
    if (this.tracks.length === 0) return;
    if (userInitiated) {
      this.userPaused = false;
      this.consecutiveFailures = 0;
    }
    this.queue = advanceQueueNext(this.queue);
    await this.playCurrentIndex();
  }

  async prev(): Promise<void> {
    if (this.tracks.length === 0) return;
    this.userPaused = false;
    this.consecutiveFailures = 0;
    this.queue = stepQueuePrevious(this.queue);
    await this.playCurrentIndex();
  }

  update(dt: number): void {
    if (!this.decks || !this.shouldBePlaying()) return;
    const active = this.decks[this.activeDeckIdx];

    if (this.crossfadeActive) {
      this.crossfadeElapsed += dt;
      const t = this.crossfadeSec > 0.05 ? Math.min(1, this.crossfadeElapsed / this.crossfadeSec) : 1;
      const fromSlot = this.decks[this.crossfadeFromIdx];
      const toSlot = this.decks[this.crossfadeToIdx];
      if (fromSlot.gainNode) fromSlot.gainNode.gain.value = 1 - t;
      if (toSlot.gainNode) toSlot.gainNode.gain.value = t;
      if (t >= 1) {
        this.crossfadeActive = false;
        try {
          fromSlot.audio.pause();
        } catch {
          // ignore
        }
        if (fromSlot.objectUrl && fromSlot.trackId) {
          this.source.releaseUrl(fromSlot.trackId, fromSlot.objectUrl);
        }
        fromSlot.objectUrl = null;
        fromSlot.trackId = null;
        this.voidPreloadNext();
      }
      return;
    }

    // Trigger crossfade smoothly before track ends
    if (
      this.crossfadeSec > 0.1 &&
      !this.isAdvancing &&
      this.tracks.length > 1 &&
      Number.isFinite(active.audio.duration) &&
      active.audio.duration > this.crossfadeSec + 1.0 &&
      !active.audio.paused
    ) {
      const remaining = active.audio.duration - active.audio.currentTime;
      if (remaining > 0 && remaining <= this.crossfadeSec) {
        void this.next(false);
      }
    }
  }

  getCurrentTrack(): MusicTrackMeta | null {
    if (this.queue.current < 0 || this.queue.current >= this.tracks.length) return null;
    return this.tracks[this.queue.current] ?? null;
  }

  getSnapshot(): MyMusicRuntimeState {
    const cur = this.getCurrentTrack();
    let totalBytes = 0;
    for (const t of this.tracks) totalBytes += t.sizeBytes;
    const playing =
      Boolean(this.decks && !this.decks[this.activeDeckIdx].audio.paused) &&
      this.shouldBePlaying();
    return {
      tracksCount: this.tracks.length,
      totalSizeBytes: totalBytes,
      playing,
      paused: this.userPaused || this.appPaused || this.blurPaused,
      currentTitle: cur?.title ?? null,
      currentArtist: cur?.artist ?? null,
      queueRemaining: this.shuffle
        ? this.queue.bag.length
        : Math.max(0, this.tracks.length - 1 - Math.max(0, this.queue.current)),
      failedCount: this.failedCount,
    };
  }

  dispose(): void {
    this.stopAll();
    if (this.decks) {
      for (const d of this.decks) {
        try {
          d.sourceNode?.disconnect();
          d.gainNode?.disconnect();
        } catch {
          // ignore
        }
      }
      this.decks = null;
    }
  }
}
