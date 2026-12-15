import {
  BOROUGHS,
  DISTRICT_TRACKS,
  POLICE_RADIO_LINES,
  SAFEHOUSE_TRACKS,
} from './constants';
import { BrowserFileSource, type MusicSource, type MusicTrackMeta } from './myMusic';
import {
  type MusicPursuitBehavior,
  type MusicSourceMode,
  stepDuckingState,
} from './myMusicLogic';
import { MyMusicPlayer } from './myMusicPlayer';
import type {
  EngineSoundType,
  GameScreenState,
  MusicStatus,
  MyMusicSnapshot,
  MusicTrackSpec,
} from './types';

export interface AudioMusicContext {
  screen: GameScreenState;
  boroughIndex: 0 | 1 | 2 | 3;
  heat: number;
  inRace: boolean;
  finaleActive?: boolean;
  bossArtist?: string | null;
  bossThemeTitle?: string | null;
  bossBpm?: number | null;
}

export interface TrafficAudioInput {
  x: number;
  z: number;
  vx: number;
  vz: number;
  speed: number;
  engineType: EngineSoundType;
  distSq: number;
}

interface EngineToneProfile {
  wave1: OscillatorType;
  wave2: OscillatorType;
  ratio: number;
  baseHz: number;
  topHz: number;
  filterHz: number;
  harmonics: readonly number[];
  grit: number;
  whine: number;
}

const ENGINE_TONE_PROFILES: Record<EngineSoundType, EngineToneProfile> = {
  i4: { wave1: 'sawtooth', wave2: 'triangle', ratio: 2.0, baseHz: 56, topHz: 195, filterHz: 620, harmonics: [1.0, 0.55, 0.32, 0.16], grit: 0.25, whine: 0.05 },
  i4_turbo: { wave1: 'sawtooth', wave2: 'triangle', ratio: 2.0, baseHz: 60, topHz: 215, filterHz: 710, harmonics: [1.0, 0.6, 0.36, 0.22], grit: 0.3, whine: 0.24 },
  flat4: { wave1: 'sawtooth', wave2: 'square', ratio: 0.75, baseHz: 48, topHz: 170, filterHz: 520, harmonics: [1.0, 0.72, 0.24, 0.3], grit: 0.38, whine: 0.08 },
  v6: { wave1: 'sawtooth', wave2: 'sawtooth', ratio: 1.5, baseHz: 52, topHz: 175, filterHz: 540, harmonics: [1.0, 0.65, 0.45, 0.2], grit: 0.3, whine: 0.08 },
  flat6: { wave1: 'sawtooth', wave2: 'square', ratio: 1.33, baseHz: 58, topHz: 188, filterHz: 680, harmonics: [1.0, 0.62, 0.48, 0.28], grit: 0.34, whine: 0.12 },
  i6: { wave1: 'sawtooth', wave2: 'triangle', ratio: 1.5, baseHz: 54, topHz: 192, filterHz: 640, harmonics: [1.0, 0.58, 0.46, 0.26], grit: 0.26, whine: 0.1 },
  v8: { wave1: 'sawtooth', wave2: 'square', ratio: 0.5, baseHz: 42, topHz: 145, filterHz: 390, harmonics: [1.0, 0.75, 0.4, 0.22], grit: 0.42, whine: 0.04 },
  v8_muscle: { wave1: 'sawtooth', wave2: 'square', ratio: 0.5, baseHz: 38, topHz: 132, filterHz: 350, harmonics: [1.0, 0.85, 0.5, 0.26], grit: 0.55, whine: 0.03 },
  v8_super: { wave1: 'sawtooth', wave2: 'sawtooth', ratio: 1.25, baseHz: 46, topHz: 168, filterHz: 510, harmonics: [1.0, 0.72, 0.44, 0.28], grit: 0.45, whine: 0.3 },
  v10: { wave1: 'sawtooth', wave2: 'sawtooth', ratio: 1.66, baseHz: 62, topHz: 220, filterHz: 780, harmonics: [1.0, 0.66, 0.52, 0.36], grit: 0.32, whine: 0.16 },
  v12: { wave1: 'sawtooth', wave2: 'triangle', ratio: 2.0, baseHz: 68, topHz: 245, filterHz: 860, harmonics: [1.0, 0.64, 0.54, 0.4], grit: 0.28, whine: 0.18 },
  rotary: { wave1: 'sawtooth', wave2: 'sine', ratio: 3.0, baseHz: 74, topHz: 280, filterHz: 940, harmonics: [1.0, 0.48, 0.58, 0.32], grit: 0.35, whine: 0.22 },
  diesel_truck: { wave1: 'square', wave2: 'triangle', ratio: 0.5, baseHz: 30, topHz: 92, filterHz: 260, harmonics: [1.0, 0.8, 0.55, 0.35], grit: 0.65, whine: 0.14 },
  city_bus: { wave1: 'triangle', wave2: 'square', ratio: 0.5, baseHz: 32, topHz: 88, filterHz: 240, harmonics: [1.0, 0.7, 0.42, 0.2], grit: 0.48, whine: 0.1 },
  electric: { wave1: 'sine', wave2: 'triangle', ratio: 2.5, baseHz: 95, topHz: 380, filterHz: 1200, harmonics: [0.8, 0.22, 0.45, 0.12], grit: 0.05, whine: 0.75 },
};

interface TrafficVoiceSlot {
  osc: OscillatorNode;
  filter: BiquadFilterNode;
  panner: StereoPannerNode | null;
  gain: GainNode;
}

export class GameAudio {
  private ac: AudioContext | null = null;
  private comp: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private musicBusGain: GainNode | null = null;
  private myMusicBusGain: GainNode | null = null;
  private policeBusGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private wavetableSrc: AudioBufferSourceNode | null = null;
  private wavetableGain: GainNode | null = null;
  private engineBuffers = new Map<EngineSoundType, AudioBuffer>();
  private buffersRendering = false;
  private trafficVoices: TrafficVoiceSlot[] = [];
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private squealGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private seqTimer: number | null = null;
  private step = 0;
  private nextStepMs = 0;
  private isMuted = false;
  private isRadioMuted = false;
  private trackOffset = 0;
  private lastShakeTrig = false;
  private engineType: EngineSoundType = 'i4';
  private lastRadioChatterMs = 0;
  private activeRadioLine: string | null = null;
  private radioLineUntil = 0;
  private lastAutoGear = 1;
  private lastAutoPopMs = 0;
  private lastHornMs = 0;
  private mixMaster = 0.85;
  private mixEngine = 0.85;
  private mixMusic = 0.75;
  private mixPolice = 0.85;
  private garageRevRatio = 0.18;
  private musicAllowedCb: () => boolean = () => true;
  private musicSourceMode: MusicSourceMode = 'synth';
  private musicPursuitBehavior: MusicPursuitBehavior = 'keep';
  private musicDuckingEnabled = true;
  private duckGain = 1.0;
  private isDucked = false;
  private appPaused = false;
  private blurPaused = false;
  private lastUpdateAtMs = 0;
  private myMusicSource: MusicSource;
  private myMusicPlayer: MyMusicPlayer;
  private onMyMusicNotify?: (ev: { type: 'track' | 'error'; title: string; artist: string }) => void;
  private context: AudioMusicContext = {
    screen: 'intro',
    boroughIndex: 0,
    heat: 0,
    inRace: false,
    finaleActive: false,
    bossArtist: null,
    bossThemeTitle: null,
    bossBpm: null,
  };

  constructor(onMyMusicNotify?: (ev: { type: 'track' | 'error'; title: string; artist: string }) => void) {
    this.onMyMusicNotify = onMyMusicNotify;
    this.myMusicSource = new BrowserFileSource();
    this.myMusicPlayer = new MyMusicPlayer(this.myMusicSource, {
      onTrackChanged: (meta: MusicTrackMeta | null) => {
        if (meta) this.onMyMusicNotify?.({ type: 'track', title: meta.title, artist: meta.artist });
      },
      onTrackError: (meta: MusicTrackMeta) => {
        this.onMyMusicNotify?.({ type: 'error', title: meta.title, artist: meta.artist });
      },
    });
    void this.restoreMyMusic();
  }

  private async restoreMyMusic(): Promise<void> {
    try {
      await this.myMusicSource.restorePersisted();
      await this.myMusicPlayer.refreshFromSource();
      this.syncMyMusicSuppression();
    } catch {
      // ignore restore failure
    }
  }

  get muted(): boolean {
    return this.isMuted;
  }

  get radioMuted(): boolean {
    return this.isRadioMuted;
  }

  setEngineType(type: EngineSoundType): void {
    if (this.engineType === type) return;
    this.engineType = type;
    const p = ENGINE_TONE_PROFILES[type] ?? ENGINE_TONE_PROFILES.i4;
    if (this.engineOsc && this.engineSubOsc && this.engineFilter) {
      this.engineOsc.type = p.wave1;
      this.engineSubOsc.type = p.wave2;
      this.engineFilter.frequency.value = p.filterHz;
    }
    this.attachEngineWavetable(type);
  }

  setMixVolumes(mix: { master?: number; engine?: number; music?: number; police?: number }): void {
    if (mix.master !== undefined) this.mixMaster = Math.max(0, Math.min(1, mix.master));
    if (mix.engine !== undefined) this.mixEngine = Math.max(0, Math.min(1, mix.engine));
    if (mix.music !== undefined) this.mixMusic = Math.max(0, Math.min(1, mix.music));
    if (mix.police !== undefined) this.mixPolice = Math.max(0, Math.min(1, mix.police));
    if (this.masterGain) {
      this.masterGain.gain.value = this.isMuted ? 0 : this.mixMaster;
    }
    this.applyMusicBusGains();
  }

  private applyMusicBusGains(): void {
    const base = this.isRadioMuted || this.musicSourceMode === 'off' ? 0 : this.mixMusic * this.duckGain;
    if (this.musicBusGain) {
      this.musicBusGain.gain.value = base;
    }
    if (this.myMusicBusGain) {
      this.myMusicBusGain.gain.value = base;
    }
  }

  private isPursuitOverridingMyMusic(): boolean {
    const isMenu = this.context.screen !== 'playing' && this.context.screen !== 'paused';
    return (
      this.musicPursuitBehavior === 'pursuit' &&
      this.context.heat > 0 &&
      !isMenu
    );
  }

  private isMyMusicActive(): boolean {
    if (this.musicSourceMode !== 'my_music') return false;
    if (this.isPursuitOverridingMyMusic()) return false;
    return this.myMusicPlayer.getSnapshot().tracksCount > 0;
  }

  private syncMyMusicSuppression(): void {
    const suppressed =
      this.isMuted ||
      this.isRadioMuted ||
      this.musicSourceMode !== 'my_music' ||
      this.isPursuitOverridingMyMusic();
    this.myMusicPlayer.setConfig({
      appPaused: this.appPaused,
      blurPaused: this.blurPaused,
      sourceSuppressed: suppressed,
    });
  }

  setMusicSettings(opts: {
    source?: MusicSourceMode;
    crossfadeSec?: number;
    shuffle?: boolean;
    ducking?: boolean;
    pursuitBehavior?: MusicPursuitBehavior;
  }): void {
    if (opts.source !== undefined) this.musicSourceMode = opts.source;
    if (opts.ducking !== undefined) this.musicDuckingEnabled = opts.ducking;
    if (opts.pursuitBehavior !== undefined) this.musicPursuitBehavior = opts.pursuitBehavior;
    this.myMusicPlayer.setConfig({
      shuffle: opts.shuffle,
      crossfadeSec: opts.crossfadeSec,
    });
    this.syncMyMusicSuppression();
    this.applyMusicBusGains();
  }

  setPausedState(opts: { appPaused?: boolean; blurPaused?: boolean }): void {
    if (opts.appPaused !== undefined) this.appPaused = opts.appPaused;
    if (opts.blurPaused !== undefined) this.blurPaused = opts.blurPaused;
    this.syncMyMusicSuppression();
  }

  getMyMusicSource(): MusicSource {
    return this.myMusicSource;
  }

  async refreshMyMusicLibrary(): Promise<void> {
    await this.myMusicPlayer.refreshFromSource();
    this.syncMyMusicSuppression();
  }

  async clearMyMusicLibrary(): Promise<void> {
    await this.myMusicSource.clear();
    await this.myMusicPlayer.refreshFromSource();
    this.syncMyMusicSuppression();
  }

  toggleMyMusicPause(): boolean {
    return this.myMusicPlayer.toggleUserPaused();
  }

  prevTrack(): void {
    if (this.isMyMusicActive()) {
      void this.myMusicPlayer.prev();
      return;
    }
    this.trackOffset = (this.trackOffset + 19) % 20;
  }

  setGarageRev(revving: boolean, dt: number): number {
    const target = revving ? 1.0 : 0.16;
    const rate = revving ? 3.2 : 2.1;
    this.garageRevRatio += (target - this.garageRevRatio) * Math.min(1, dt * rate);
    return this.garageRevRatio;
  }

  setMuted(m: boolean): void {
    this.isMuted = m;
    if (this.masterGain) {
      this.masterGain.gain.value = m ? 0 : this.mixMaster;
    }
    if (m) {
      if (this.engineGain) this.engineGain.gain.value = 0;
      if (this.sirenGain) this.sirenGain.gain.value = 0;
      if (this.squealGain) this.squealGain.gain.value = 0;
      for (let i = 0; i < this.trafficVoices.length; i++) {
        this.trafficVoices[i].gain.gain.value = 0;
      }
    }
    this.syncMyMusicSuppression();
  }

  toggleMute(): boolean {
    this.setMuted(!this.isMuted);
    return this.isMuted;
  }

  toggleRadioMute(): boolean {
    this.isRadioMuted = !this.isRadioMuted;
    this.syncMyMusicSuppression();
    this.applyMusicBusGains();
    return this.isRadioMuted;
  }

  skipTrack(): void {
    if (this.isMyMusicActive()) {
      void this.myMusicPlayer.next(true);
      return;
    }
    this.trackOffset = (this.trackOffset + 1) % 20;
  }

  setMusicContext(ctx: AudioMusicContext): void {
    this.context = ctx;
    this.syncMyMusicSuppression();
  }

  getActiveRadioChatter(): string | null {
    if (performance.now() < this.radioLineUntil) return this.activeRadioLine;
    return null;
  }

  getMyMusicSnapshot(): MyMusicSnapshot {
    const snap = this.myMusicPlayer.getSnapshot();
    return {
      tracksCount: snap.tracksCount,
      totalSizeBytes: snap.totalSizeBytes,
      storageMode: this.myMusicSource.storageMode,
      storageWarning: this.myMusicSource.storageWarning,
      playing: snap.playing,
      paused: snap.paused,
      currentTitle: snap.currentTitle,
      currentArtist: snap.currentArtist,
      queueRemaining: snap.queueRemaining,
      failedCount: snap.failedCount,
      ducked: this.isDucked,
    };
  }

  private getCurrentTrackSpec(): MusicTrackSpec {
    const ctx = this.context;
    const isMenu = ctx.screen !== 'playing' && ctx.screen !== 'paused';
    if (isMenu) {
      return SAFEHOUSE_TRACKS[this.trackOffset % SAFEHOUSE_TRACKS.length];
    }
    const bank = DISTRICT_TRACKS[ctx.boroughIndex] ?? DISTRICT_TRACKS[0];
    return bank[this.trackOffset % bank.length];
  }

  getMusicStatus(): MusicStatus {
    if (this.musicSourceMode === 'off') {
      return {
        artist: 'Radio Off',
        title: 'Music Off',
        station: 'Off',
        mode: 'Muted',
        bpm: 0,
      };
    }

    if (this.isMyMusicActive()) {
      const cur = this.myMusicPlayer.getCurrentTrack();
      if (cur) {
        return {
          artist: cur.artist,
          title: `${cur.title} - ${cur.artist}`,
          station: 'My Music',
          mode: this.myMusicPlayer.getSnapshot().paused ? 'Paused' : 'User Library',
          bpm: 120,
        };
      }
    }

    const ctx = this.context;
    const isMenu = ctx.screen !== 'playing' && ctx.screen !== 'paused';

    if (ctx.finaleActive && !isMenu) {
      return {
        artist: 'Redline Orchestra',
        title: 'Harbor Broadcast (Heat 6 Mix)',
        station: 'Final Escape Broadcast',
        mode: 'Heat 6 Orchestral/Electronic',
        bpm: 164,
      };
    }

    if (ctx.bossThemeTitle && ctx.inRace && !isMenu) {
      return {
        artist: ctx.bossArtist || 'Boss Showdown',
        title: ctx.bossThemeTitle,
        station: 'Captain Needle-Drop',
        mode: 'Stage 3 Showdown',
        bpm: ctx.bossBpm ?? 148,
      };
    }

    if (ctx.heat > 0 && !isMenu) {
      if (ctx.heat >= 5) {
        return {
          artist: 'Adaptive Pursuit Score',
          title: 'Heat 5–6 Industrial Intercept',
          station: 'PVPD Tactical Score',
          mode: 'Metal Guitars + Choppers',
          bpm: 162,
        };
      }
      if (ctx.heat >= 3) {
        return {
          artist: 'Adaptive Pursuit Score',
          title: 'Heat 3–4 Heavy Lockdown',
          station: 'PVPD Tactical Score',
          mode: 'Breakbeats + Brass Stabs',
          bpm: 148,
        };
      }
      return {
        artist: 'Adaptive Pursuit Score',
        title: 'Heat 1–2 Unit Pulse',
        station: 'PVPD Tactical Score',
        mode: 'Pulsing Bass + Police Radio',
        bpm: 136,
      };
    }

    const spec = this.getCurrentTrackSpec();
    if (isMenu) {
      return {
        artist: spec.artist,
        title: `${spec.artist} – "${spec.title}"`,
        station: 'Safehouse Deck · FM 88.0',
        mode: 'Safehouse Groove',
        bpm: spec.bpm,
      };
    }

    return {
      artist: spec.artist,
      title: `${spec.artist} – "${spec.title}"`,
      station: BOROUGHS[ctx.boroughIndex]?.stationName ?? BOROUGHS[0].stationName,
      mode: ctx.inRace ? 'Race Telemetry Tempo' : BOROUGHS[ctx.boroughIndex]?.vibe ?? 'Free Roam',
      bpm: ctx.inRace ? Math.min(182, spec.bpm + 10) : spec.bpm,
    };
  }

  unlock(isActiveMusicAllowed: () => boolean): void {
    this.musicAllowedCb = isActiveMusicAllowed;
    if (this.ac) {
      if (this.ac.state === 'suspended') {
        this.ac.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ac = new AudioCtx();
      this.ac = ac;

      const comp = ac.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.ratio.value = 6;
      const mg = ac.createGain();
      mg.gain.value = this.isMuted ? 0 : this.mixMaster;
      comp.connect(mg);
      mg.connect(ac.destination);
      this.comp = comp;
      this.masterGain = mg;

      const musicBus = ac.createGain();
      musicBus.gain.value = this.isRadioMuted || this.musicSourceMode === 'off' ? 0 : this.mixMusic;
      musicBus.connect(comp);
      this.musicBusGain = musicBus;

      const myMusicBus = ac.createGain();
      myMusicBus.gain.value = this.isRadioMuted || this.musicSourceMode === 'off' ? 0 : this.mixMusic;
      myMusicBus.connect(comp);
      this.myMusicBusGain = myMusicBus;
      this.myMusicPlayer.attachAudioContext(ac, myMusicBus);

      const policeBus = ac.createGain();
      policeBus.gain.value = this.mixPolice;
      policeBus.connect(comp);
      this.policeBusGain = policeBus;

      // Dual-oscillator + OfflineAudioContext wavetable hybrid engine rig
      const prof = ENGINE_TONE_PROFILES[this.engineType];
      const osc = ac.createOscillator();
      osc.type = prof.wave1;
      const subOsc = ac.createOscillator();
      subOsc.type = prof.wave2;
      const engFilter = ac.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = prof.filterHz;
      const gn = ac.createGain();
      gn.gain.value = 0;
      const subGn = ac.createGain();
      subGn.gain.value = 0.55;
      const wtGain = ac.createGain();
      wtGain.gain.value = 0.7;

      osc.connect(engFilter);
      subOsc.connect(subGn);
      subGn.connect(engFilter);
      wtGain.connect(engFilter);
      engFilter.connect(gn);
      gn.connect(comp);
      osc.start();
      subOsc.start();
      this.engineOsc = osc;
      this.engineSubOsc = subOsc;
      this.engineFilter = engFilter;
      this.engineGain = gn;
      this.wavetableGain = wtGain;
      this.synthesizeEngineBuffers();

      // Two-tone siren routed through police bus
      const sirOsc = ac.createOscillator();
      sirOsc.type = 'square';
      const sirFilter = ac.createBiquadFilter();
      sirFilter.type = 'lowpass';
      sirFilter.frequency.value = 1200;
      const sirGn = ac.createGain();
      sirGn.gain.value = 0;
      sirOsc.connect(sirFilter);
      sirFilter.connect(sirGn);
      sirGn.connect(policeBus);
      sirOsc.start();
      this.sirenOsc = sirOsc;
      this.sirenGain = sirGn;

      // Preallocate 6 nearest-AI vehicle Doppler voice slots (zero per-frame allocations)
      for (let i = 0; i < 6; i++) {
        const vo = ac.createOscillator();
        vo.type = 'sawtooth';
        const vf = ac.createBiquadFilter();
        vf.type = 'lowpass';
        vf.frequency.value = 460;
        const vg = ac.createGain();
        vg.gain.value = 0;
        const vp = typeof ac.createStereoPanner === 'function' ? ac.createStereoPanner() : null;
        vo.connect(vf);
        vf.connect(vg);
        if (vp) {
          vg.connect(vp);
          vp.connect(comp);
        } else {
          vg.connect(comp);
        }
        vo.start();
        this.trafficVoices.push({ osc: vo, filter: vf, panner: vp, gain: vg });
      }

      // Noise buffer shared for tire squeal, hi-hats, snare, radio static, crashes
      const nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const data = nb.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = nb;

      const ns = ac.createBufferSource();
      ns.buffer = nb;
      ns.loop = true;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800;
      if (bp.Q) bp.Q.value = 4;
      const sq = ac.createGain();
      sq.gain.value = 0;
      ns.connect(bp);
      bp.connect(sq);
      sq.connect(comp);
      ns.start();
      this.squealGain = sq;

      this.nextStepMs = performance.now();
      this.seqTimer = window.setInterval(() => {
        if (
          this.isMuted ||
          this.isRadioMuted ||
          this.musicSourceMode === 'off' ||
          this.blurPaused ||
          this.appPaused ||
          this.isMyMusicActive() ||
          !this.ac ||
          !this.musicAllowedCb()
        ) {
          return;
        }
        const now = performance.now();
        if (now < this.nextStepMs) return;
        const status = this.getMusicStatus();
        const stepDurMs = 60000 / Math.max(80, status.bpm) / 2;
        this.nextStepMs = now + stepDurMs;
        this.triggerStemStep(status, this.musicBusGain ?? comp);
      }, 28);
    } catch {
      // AudioContext unavailable
    }
  }

  private synthesizeEngineBuffers(): void {
    if (this.buffersRendering || !this.ac) return;
    const OfflineCtx =
      typeof window !== 'undefined'
        ? window.OfflineAudioContext ||
          (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
            .webkitOfflineAudioContext
        : undefined;
    if (!OfflineCtx) return;
    this.buffersRendering = true;
    const sampleRate = 22050;
    const durationSec = 0.5;
    const length = Math.floor(sampleRate * durationSec);
    const entries = Object.entries(ENGINE_TONE_PROFILES) as Array<[EngineSoundType, EngineToneProfile]>;
    for (const [kind, prof] of entries) {
      try {
        const offline = new OfflineCtx(1, length, sampleRate);
        const baseFreq = prof.baseHz;
        const merge = offline.createGain();
        merge.gain.value = 0.28;
        for (let h = 0; h < prof.harmonics.length; h++) {
          const amp = prof.harmonics[h];
          const osc = offline.createOscillator();
          osc.type = h === 0 ? prof.wave1 : prof.wave2;
          // Integer harmonic cycles over 0.5s for click-free seamless looping
          const cycles = Math.max(4, Math.round(baseFreq * (h + 1) * durationSec));
          osc.frequency.value = cycles / durationSec;
          const hg = offline.createGain();
          hg.gain.value = amp;
          osc.connect(hg);
          hg.connect(merge);
          osc.start(0);
        }
        if (prof.whine > 0.1) {
          const wOsc = offline.createOscillator();
          wOsc.type = 'sine';
          const wCycles = Math.round(baseFreq * 6.5 * durationSec);
          wOsc.frequency.value = wCycles / durationSec;
          const wg = offline.createGain();
          wg.gain.value = prof.whine * 0.18;
          wOsc.connect(wg);
          wg.connect(merge);
          wOsc.start(0);
        }
        const shaper = offline.createWaveShaper();
        const curve = new Float32Array(256);
        const drive = 1 + prof.grit * 6;
        for (let i = 0; i < 256; i++) {
          const x = (i * 2) / 255 - 1;
          curve[i] = Math.tanh(x * drive);
        }
        shaper.curve = curve;
        merge.connect(shaper);
        shaper.connect(offline.destination);
        offline
          .startRendering()
          .then((buf) => {
            this.engineBuffers.set(kind, buf);
            if (kind === this.engineType) this.attachEngineWavetable(kind);
          })
          .catch(() => {});
      } catch {
        // Fallback to dual live oscillators silently
      }
    }
  }

  private attachEngineWavetable(kind: EngineSoundType): void {
    const ac = this.ac;
    const wtGain = this.wavetableGain;
    if (!ac || !wtGain) return;
    const buf = this.engineBuffers.get(kind);
    if (!buf) return;
    try {
      if (this.wavetableSrc) {
        this.wavetableSrc.stop();
        this.wavetableSrc.disconnect();
      }
      const src = ac.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.value = 1.0;
      src.connect(wtGain);
      src.start();
      this.wavetableSrc = src;
    } catch {
      // ignore
    }
  }

  private triggerPoliceRadioChirp(): void {
    const ac = this.ac;
    const dest = this.policeBusGain ?? this.masterGain;
    if (!ac || !dest || this.isMuted) return;
    const t0 = ac.currentTime;
    try {
      const q = ac.createOscillator();
      const qg = ac.createGain();
      q.type = 'sine';
      q.frequency.setValueAtTime(1640, t0);
      q.frequency.setValueAtTime(1180, t0 + 0.055);
      qg.gain.setValueAtTime(0.032, t0);
      qg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
      q.connect(qg);
      qg.connect(dest);
      q.start(t0);
      q.stop(t0 + 0.15);

      if (this.noiseBuf) {
        const n = ac.createBufferSource();
        n.buffer = this.noiseBuf;
        const bp = ac.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 2200;
        const ng = ac.createGain();
        ng.gain.setValueAtTime(0.02, t0 + 0.04);
        ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.42);
        n.connect(bp);
        bp.connect(ng);
        ng.connect(dest);
        n.start(t0 + 0.04);
        n.stop(t0 + 0.45);
      }
    } catch {
      // ignore
    }
  }

  private triggerStemStep(status: MusicStatus, dest: AudioNode): void {
    const ac = this.ac;
    if (!ac) return;
    const t0 = ac.currentTime;
    const s = this.step++ % 16;
    const ctx = this.context;
    const isMenu = ctx.screen !== 'playing' && ctx.screen !== 'paused';
    const isPursuit = ctx.heat > 0 && !isMenu;
    const track = this.getCurrentTrackSpec();

    // 1. Kick drum
    const kickHit = isPursuit
      ? ctx.heat >= 5
        ? s % 2 === 0
        : s % 4 === 0 || s === 10
      : s % 4 === 0 || (track.bpm > 150 && s === 10);
    if (kickHit) {
      const k = ac.createOscillator();
      const kg = ac.createGain();
      k.frequency.setValueAtTime(isPursuit ? 138 : 112, t0);
      k.frequency.exponentialRampToValueAtTime(36, t0 + 0.11);
      kg.gain.setValueAtTime(isPursuit ? 0.085 : 0.062, t0);
      kg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.12);
      k.connect(kg);
      kg.connect(dest);
      k.start(t0);
      k.stop(t0 + 0.13);
    }

    // 2. Snare / Breakbeat hi-hat
    if (this.noiseBuf && (s % 4 === 2 || (isPursuit && ctx.heat >= 3 && s % 2 === 1) || (track.bpm >= 170 && s % 2 === 1))) {
      const n = ac.createBufferSource();
      n.buffer = this.noiseBuf;
      const filt = ac.createBiquadFilter();
      filt.type = s % 4 === 2 ? 'bandpass' : 'highpass';
      filt.frequency.value = s % 4 === 2 ? 1750 : 5400;
      const ng = ac.createGain();
      ng.gain.setValueAtTime(s % 4 === 2 ? 0.042 : 0.018, t0);
      ng.gain.exponentialRampToValueAtTime(0.001, t0 + (s % 4 === 2 ? 0.11 : 0.045));
      n.connect(filt);
      filt.connect(ng);
      ng.connect(dest);
      n.start(t0);
      n.stop(t0 + 0.12);
    }

    // 3. Bassline stem
    const bassFreq = isPursuit
      ? [55, 55, 65.4, 55, 73.4, 55, 82.4, 73.4][s % 8]
      : track.bassNotes[s % 8];
    if (bassFreq > 0) {
      const b = ac.createOscillator();
      const bg = ac.createGain();
      const bf = ac.createBiquadFilter();
      b.type = isPursuit ? 'sawtooth' : track.wave;
      b.frequency.setValueAtTime(bassFreq, t0);
      bf.type = 'lowpass';
      bf.frequency.value = isPursuit ? 320 + ctx.heat * 90 : track.accentFilter;
      bg.gain.setValueAtTime(0.044, t0);
      bg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
      b.connect(bf);
      bf.connect(bg);
      bg.connect(dest);
      b.start(t0);
      b.stop(t0 + 0.2);
    }

    // 4. Adaptive Pursuit Stems OR Boss Needle-Drop / Curated Track Lead
    if (isPursuit && !ctx.bossThemeTitle) {
      if (ctx.heat >= 3 && (s === 0 || s === 6 || s === 12)) {
        const br = ac.createOscillator();
        const brg = ac.createGain();
        br.type = 'sawtooth';
        br.frequency.setValueAtTime(s === 6 ? 261.6 : 220, t0);
        brg.gain.setValueAtTime(0.026, t0);
        brg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
        br.connect(brg);
        brg.connect(dest);
        br.start(t0);
        br.stop(t0 + 0.24);
      }
      if (ctx.heat >= 5 && s % 2 === 0) {
        const ld = ac.createOscillator();
        const ldg = ac.createGain();
        ld.type = 'square';
        const riff = [330, 392, 330, 440, 330, 493.9, 440, 392];
        ld.frequency.setValueAtTime(riff[(s / 2) % 8], t0);
        ldg.gain.setValueAtTime(0.024, t0);
        ldg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.11);
        ld.connect(ldg);
        ldg.connect(dest);
        ld.start(t0);
        ld.stop(t0 + 0.12);
      }
    } else {
      const leadFreq = track.leadNotes[s % 8];
      const showLead = leadFreq > 0 && (ctx.bossThemeTitle || ctx.inRace || ctx.finaleActive || s % 2 === 0);
      if (showLead) {
        const ld = ac.createOscillator();
        const ldg = ac.createGain();
        ld.type = ctx.finaleActive || ctx.bossThemeTitle ? 'sawtooth' : 'triangle';
        ld.frequency.setValueAtTime(
          leadFreq * (ctx.finaleActive ? 1.12 : ctx.bossThemeTitle ? 1 : 0.78 + (status.bpm > 150 ? 0.22 : 0)),
          t0,
        );
        ldg.gain.setValueAtTime(ctx.bossThemeTitle || ctx.finaleActive ? 0.03 : 0.017, t0);
        ldg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16);
        ld.connect(ldg);
        ldg.connect(dest);
        ld.start(t0);
        ld.stop(t0 + 0.17);
      }
    }
  }

  playCrash(severity = 0.6): void {
    if (!this.ac || this.isMuted) return;
    try {
      const t0 = this.ac.currentTime;
      const dest = this.masterGain ?? this.ac.destination;
      const amp = Math.min(0.26, 0.08 + severity * 0.16);

      const o = this.ac.createOscillator();
      const g = this.ac.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(140, t0);
      o.frequency.exponentialRampToValueAtTime(34, t0 + 0.22);
      g.gain.setValueAtTime(amp, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.26);
      o.connect(g);
      g.connect(dest);
      o.start(t0);
      o.stop(t0 + 0.28);

      if (this.noiseBuf) {
        const n = this.ac.createBufferSource();
        n.buffer = this.noiseBuf;
        const bp = this.ac.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 950;
        const ng = this.ac.createGain();
        ng.gain.setValueAtTime(amp * 0.7, t0);
        ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.2);
        n.connect(bp);
        bp.connect(ng);
        ng.connect(dest);
        n.start(t0);
        n.stop(t0 + 0.22);
      }
    } catch {
      // ignore
    }
  }

  playRev(): void {
    if (!this.ac || this.isMuted) return;
    try {
      const o = this.ac.createOscillator();
      const g = this.ac.createGain();
      const t0 = this.ac.currentTime;
      const prof = ENGINE_TONE_PROFILES[this.engineType];
      o.type = prof.wave1;
      o.frequency.setValueAtTime(prof.baseHz * 1.2, t0);
      o.frequency.exponentialRampToValueAtTime(prof.topHz * 1.9, t0 + 0.9);
      o.frequency.exponentialRampToValueAtTime(prof.baseHz * 2.1, t0 + 1.8);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.1, t0 + 0.65);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 1.9);
      o.connect(g);
      g.connect(this.masterGain ?? this.ac.destination);
      o.start(t0);
      o.stop(t0 + 2.0);
    } catch {
      // ignore
    }
  }

  playShift(perfect: boolean): void {
    if (!this.ac || this.isMuted) return;
    try {
      const o = this.ac.createOscillator();
      const g = this.ac.createGain();
      const t0 = this.ac.currentTime;
      o.type = perfect ? 'sine' : 'triangle';
      o.frequency.setValueAtTime(perfect ? 520 : 280, t0);
      o.frequency.exponentialRampToValueAtTime(perfect ? 880 : 380, t0 + 0.12);
      g.gain.setValueAtTime(0.08, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
      o.connect(g);
      g.connect(this.masterGain ?? this.ac.destination);
      o.start(t0);
      o.stop(t0 + 0.15);
    } catch {
      // ignore
    }
  }

  private playUpshiftPop(): void {
    if (!this.ac || this.isMuted || !this.noiseBuf) return;
    try {
      const t0 = this.ac.currentTime;
      const n = this.ac.createBufferSource();
      n.buffer = this.noiseBuf;
      const bp = this.ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 340;
      const g = this.ac.createGain();
      g.gain.setValueAtTime(0.055, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.085);
      n.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain ?? this.ac.destination);
      n.start(t0);
      n.stop(t0 + 0.095);
    } catch {
      // ignore
    }
  }

  playTestEngineTone(type: EngineSoundType): void {
    if (!this.ac || this.isMuted) return;
    const prof = ENGINE_TONE_PROFILES[type] ?? ENGINE_TONE_PROFILES.i4;
    const buf = this.engineBuffers.get(type);
    const dest = this.comp ?? this.masterGain ?? this.ac.destination;
    const t0 = this.ac.currentTime;
    try {
      if (buf) {
        const src = this.ac.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        src.playbackRate.setValueAtTime(1.0, t0);
        src.playbackRate.exponentialRampToValueAtTime(2.8, t0 + 0.65);
        src.playbackRate.exponentialRampToValueAtTime(1.3, t0 + 1.3);
        const g = this.ac.createGain();
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.14 * this.mixEngine, t0 + 0.25);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 1.45);
        src.connect(g);
        g.connect(dest);
        src.start(t0);
        src.stop(t0 + 1.5);
      } else {
        const o = this.ac.createOscillator();
        const g = this.ac.createGain();
        o.type = prof.wave1;
        o.frequency.setValueAtTime(prof.baseHz, t0);
        o.frequency.exponentialRampToValueAtTime(prof.topHz * 1.5, t0 + 0.65);
        o.frequency.exponentialRampToValueAtTime(prof.baseHz * 1.4, t0 + 1.3);
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.08 * this.mixEngine, t0 + 0.25);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 1.45);
        o.connect(g);
        g.connect(dest);
        o.start(t0);
        o.stop(t0 + 1.5);
      }
    } catch {
      // ignore
    }
  }

  playCivilianHorn(dist: number, panic: number): void {
    const dest = this.masterGain ?? this.ac?.destination;
    if (!this.ac || !dest || this.isMuted) return;
    if (dist > 95) return;
    const nowMs = performance.now();
    if (nowMs - this.lastHornMs < 420) return;
    this.lastHornMs = nowMs;
    const atten = Math.max(0.08, 1 - dist / 95);
    const vol = (0.045 + panic * 0.04) * atten * this.mixEngine;
    if (vol < 0.004) return;
    const t0 = this.ac.currentTime;
    const dur = 0.24 + panic * 0.22;
    try {
      const bp = this.ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 920;
      bp.Q.value = 1.6;
      const g = this.ac.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.02);
      g.gain.setValueAtTime(vol * 0.9, t0 + dur * 0.72);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      bp.connect(g);
      g.connect(dest);

      const o1 = this.ac.createOscillator();
      o1.type = 'sawtooth';
      o1.frequency.setValueAtTime(392, t0);
      const o2 = this.ac.createOscillator();
      o2.type = 'triangle';
      o2.frequency.setValueAtTime(494, t0);
      o1.connect(bp);
      o2.connect(bp);
      o1.start(t0);
      o2.start(t0);
      o1.stop(t0 + dur + 0.03);
      o2.stop(t0 + dur + 0.03);
    } catch {
      // ignore
    }
  }

  updateTrafficAudio(
    playerX: number,
    playerZ: number,
    playerVx: number,
    playerVz: number,
    playerHeading: number,
    slots: readonly TrafficAudioInput[],
    count: number,
    active: boolean,
  ): void {
    if (this.trafficVoices.length === 0) return;
    if (!active || this.isMuted || this.mixEngine <= 0.01) {
      for (let i = 0; i < this.trafficVoices.length; i++) {
        this.trafficVoices[i].gain.gain.value = 0;
      }
      return;
    }
    const rightX = Math.cos(playerHeading);
    const rightZ = -Math.sin(playerHeading);
    const used = Math.min(count, this.trafficVoices.length);
    for (let i = 0; i < this.trafficVoices.length; i++) {
      const voice = this.trafficVoices[i];
      if (i >= used) {
        voice.gain.gain.value = 0;
        continue;
      }
      const item = slots[i];
      const dist = Math.max(3, Math.sqrt(item.distSq));
      if (dist > 95) {
        voice.gain.gain.value = 0;
        continue;
      }
      const nx = (item.x - playerX) / dist;
      const nz = (item.z - playerZ) / dist;
      // Radial relative velocity along line of sight (+ = moving away, - = approaching)
      const relVx = item.vx - playerVx;
      const relVz = item.vz - playerVz;
      const vRel = relVx * nx + relVz * nz;
      const doppler = Math.max(0.72, Math.min(1.38, 1 / (1 + vRel / 340)));

      const prof = ENGINE_TONE_PROFILES[item.engineType] ?? ENGINE_TONE_PROFILES.i4;
      const spdNorm = Math.min(1, item.speed / 35);
      const baseFreq = prof.baseHz + spdNorm * (prof.topHz - prof.baseHz) * 0.58;
      voice.osc.type = prof.wave1;
      voice.osc.frequency.value = baseFreq * doppler;
      voice.filter.frequency.value = prof.filterHz * (0.7 + spdNorm * 0.5);

      const atten = Math.max(0, 1 - dist / 95);
      voice.gain.gain.value = atten * atten * 0.022 * this.mixEngine;
      if (voice.panner) {
        voice.panner.pan.value = Math.max(-0.9, Math.min(0.9, nx * rightX + nz * rightZ));
      }
    }
  }

  update(params: {
    playing: boolean;
    garageRevving?: boolean;
    speedRatio: number;
    rpmRatio?: number;
    gear?: number;
    throttle?: boolean;
    boost: boolean;
    drifting: boolean;
    slipIntensity?: number;
    nearestCopDist: number;
    shake: number;
    time: number;
    dragRpmRatio: number | null;
    heat: number;
    inTunnel: boolean;
    useWavetable?: boolean;
  }): void {
    const active = (params.playing || !!params.garageRevving) && !this.isMuted;
    const prof = ENGINE_TONE_PROFILES[this.engineType];

    if (this.engineOsc && this.engineSubOsc && this.engineGain) {
      const throttleOpen = Boolean(params.throttle || params.boost || params.garageRevving);
      const baseVol = (throttleOpen ? 0.032 : 0.017) * this.mixEngine;
      this.engineGain.gain.value = active ? baseVol * (params.inTunnel ? 1.4 : 1.0) : 0;

      const ratioVal = params.garageRevving
        ? this.garageRevRatio
        : params.dragRpmRatio != null
          ? Math.min(1.25, params.dragRpmRatio)
          : params.rpmRatio != null
            ? Math.min(1.18, params.rpmRatio)
            : Math.min(1.35, params.speedRatio);

      const pitchBase =
        prof.baseHz + ratioVal * (prof.topHz - prof.baseHz) * 1.15 + (params.boost ? 28 : 0);
      this.engineOsc.frequency.value = pitchBase;
      this.engineSubOsc.frequency.value = pitchBase * prof.ratio;
      if (this.wavetableSrc && this.wavetableGain) {
        const useWt = params.useWavetable !== false && this.engineBuffers.has(this.engineType);
        this.wavetableGain.gain.value = useWt ? 0.72 : 0;
        this.wavetableSrc.playbackRate.value = Math.max(0.55, Math.min(3.8, pitchBase / prof.baseHz));
      }
      if (this.engineFilter) {
        const targetFilter =
          prof.filterHz * (throttleOpen ? 1.45 : 0.72) * (params.boost ? 1.25 : 1) +
          ratioVal * 320;
        this.engineFilter.frequency.value = targetFilter;
      }

      if (params.playing && !this.isMuted && params.gear != null) {
        if (params.gear > this.lastAutoGear && params.speedRatio > 0.14) {
          const now = performance.now();
          if (now - this.lastAutoPopMs > 250) {
            this.lastAutoPopMs = now;
            this.playUpshiftPop();
          }
        }
        this.lastAutoGear = params.gear;
      }
    }

    if (this.sirenOsc && this.sirenGain) {
      this.sirenGain.gain.value = params.playing && !this.isMuted && params.nearestCopDist < 140 ? 0.012 : 0;
      this.sirenOsc.frequency.value = (params.time * 2.2) % 1 < 0.5 ? 720 : 960;
    }

    if (this.squealGain) {
      const slip = params.slipIntensity ?? (params.drifting ? 0.85 : 0);
      this.squealGain.gain.value = params.playing && !this.isMuted ? Math.min(0.048, slip * 0.048) : 0;
    }

    // Periodic Police Radio Chatter during pursuits
    if (params.playing && params.heat > 0) {
      const now = performance.now();
      const interval = Math.max(7000, 14000 - params.heat * 1200);
      if (now - this.lastRadioChatterMs > interval) {
        this.lastRadioChatterMs = now;
        const line =
          params.inTunnel
            ? POLICE_RADIO_LINES[4]
            : POLICE_RADIO_LINES[Math.floor(Math.random() * POLICE_RADIO_LINES.length)];
        this.activeRadioLine = line;
        this.radioLineUntil = now + 4500;
        this.triggerPoliceRadioChirp();
      }
    }

    const nowMs = performance.now();
    const audioDt = this.lastUpdateAtMs > 0 ? Math.min(0.1, Math.max(0.001, (nowMs - this.lastUpdateAtMs) / 1000)) : 0.016;
    this.lastUpdateAtMs = nowMs;

    this.myMusicPlayer.update(audioDt);
    const sirenAudible = params.playing && !this.isMuted && params.nearestCopDist < 140;
    const radioActive = nowMs < this.radioLineUntil;
    const duck = stepDuckingState(
      this.duckGain,
      {
        enabled: this.musicDuckingEnabled,
        policeRadioActive: radioActive,
        sirenAudible,
      },
      audioDt,
    );
    this.duckGain = duck.gain;
    this.isDucked = duck.ducked;
    this.applyMusicBusGains();

    const heavyHit = params.shake > 0.42;
    if (heavyHit && !this.lastShakeTrig && !this.isMuted) {
      this.playCrash(params.shake);
    }
    this.lastShakeTrig = heavyHit;
  }

  dispose(): void {
    if (this.seqTimer !== null) {
      clearInterval(this.seqTimer);
      this.seqTimer = null;
    }
    this.myMusicPlayer.dispose();
    try {
      this.engineOsc?.stop();
      this.engineSubOsc?.stop();
      this.wavetableSrc?.stop();
      this.sirenOsc?.stop();
      for (const v of this.trafficVoices) v.osc.stop();
      this.ac?.close();
    } catch {
      // ignore
    }
    this.ac = null;
    this.comp = null;
    this.masterGain = null;
    this.musicBusGain = null;
    this.myMusicBusGain = null;
    this.policeBusGain = null;
    this.engineOsc = null;
    this.engineSubOsc = null;
    this.wavetableSrc = null;
    this.wavetableGain = null;
    this.engineFilter = null;
    this.engineGain = null;
    this.trafficVoices = [];
    this.sirenOsc = null;
    this.sirenGain = null;
    this.squealGain = null;
    this.noiseBuf = null;
  }
}
