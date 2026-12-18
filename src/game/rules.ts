import {
  BLACKLIST,
  BODY_KITS,
  BOROUGHS,
  CARS,
  CHALLENGES,
  DECAL_STYLES,
  GAUGE_STYLES,
  GEAR_SPEEDS,
  HOOD_STYLES,
  PAINT_FINISH_ORDER,
  PAINT_SWATCHES,
  RIM_COLORS,
  RIM_SIZE_OPTIONS,
  ROOF_SCOOPS,
  SPOILER_STYLES,
  TUNING,
  UPGRADE_NAMES,
  UNDERGLOW_SWATCHES,
  VINYL_STYLES,
  WHEEL_STYLES,
  WINDOW_TINTS,
} from './constants';
import type {
  BonusMarkerCard,
  CarBuildConfig,
  CarComputedStats,
  CarSpec,
  MarkerPickerState,
  PaintFinish,
  PhotoModeSnapshot,
  QualityPreset,
  RimSizeInches,
  RivalGateStatus,
  SaveState,
} from './types';

export const SAVE_VERSION = 3;

function clampInt(val: unknown, min: number, max: number, fallback = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function createDefaultCarBuild(): CarBuildConfig {
  return {
    up: [0, 0, 0, 0],
    pc: -1,
    paintColor: null,
    paintFinish: 'gloss',
    ug: 0,
    wc: 0,
    tuning: { rideHeight: 0, aero: 0, nitrousMix: 0 },
    visuals: {
      bodyKit: 0,
      spoiler: 0,
      hood: 0,
      roofScoop: 0,
      rimColor: 0,
      rimSizeIn: 18,
      tint: 0,
      vinyl: 0,
      decal: 0,
      gaugeStyle: 0,
    },
  };
}

export function cloneCarBuild(b: CarBuildConfig): CarBuildConfig {
  return {
    up: [...b.up] as [number, number, number, number],
    pc: b.pc,
    paintColor: b.paintColor,
    paintFinish: b.paintFinish,
    ug: b.ug,
    wc: b.wc,
    tuning: { ...b.tuning },
    visuals: { ...b.visuals },
  };
}

export function cloneCarBuilds(builds: Record<string, CarBuildConfig> | undefined): Record<string, CarBuildConfig> {
  const out: Record<string, CarBuildConfig> = {};
  if (!builds) return out;
  for (const [id, b] of Object.entries(builds)) {
    if (b) out[id] = cloneCarBuild(b);
  }
  return out;
}

export function getCarBuild(save: SaveState, carIndex = save.sel): CarBuildConfig {
  const car = CARS[carIndex] ?? CARS[0];
  const existing = save.carBuilds?.[car.id];
  return existing ? existing : createDefaultCarBuild();
}

function normalizeCarBuild(raw: unknown): CarBuildConfig {
  const def = createDefaultCarBuild();
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Partial<CarBuildConfig>;
  const rawTuning = r.tuning && typeof r.tuning === 'object' ? r.tuning : def.tuning;
  const rawVisuals = r.visuals && typeof r.visuals === 'object' ? r.visuals : def.visuals;
  const pc =
    Number.isInteger(r.pc) && (r.pc as number) >= 0 && (r.pc as number) < PAINT_SWATCHES.length
      ? (r.pc as number)
      : -1;
  const paintColor =
    r.paintColor === null
      ? null
      : typeof r.paintColor === 'number' && Number.isFinite(r.paintColor) && r.paintColor >= 0 && r.paintColor <= 0xffffff
        ? Math.round(r.paintColor)
        : pc >= 0
          ? PAINT_SWATCHES[pc]
          : null;
  const paintFinish: PaintFinish =
    typeof r.paintFinish === 'string' && (PAINT_FINISH_ORDER as readonly string[]).includes(r.paintFinish)
      ? (r.paintFinish as PaintFinish)
      : def.paintFinish;
  const rawRim = Number(rawVisuals.rimSizeIn);
  const rimSizeIn: RimSizeInches = (RIM_SIZE_OPTIONS as readonly number[]).includes(rawRim)
    ? (rawRim as RimSizeInches)
    : def.visuals.rimSizeIn;
  return {
    up: [
      Math.max(0, Math.min(5, Math.floor(Number(r.up?.[0]) || 0))),
      Math.max(0, Math.min(5, Math.floor(Number(r.up?.[1]) || 0))),
      Math.max(0, Math.min(5, Math.floor(Number(r.up?.[2]) || 0))),
      Math.max(0, Math.min(5, Math.floor(Number(r.up?.[3]) || 0))),
    ],
    pc,
    paintColor,
    paintFinish,
    ug:
      Number.isInteger(r.ug) && (r.ug as number) >= 0 && (r.ug as number) < UNDERGLOW_SWATCHES.length
        ? (r.ug as number)
        : 0,
    wc:
      Number.isInteger(r.wc) && (r.wc as number) >= 0 && (r.wc as number) < WHEEL_STYLES.length
        ? (r.wc as number)
        : 0,
    tuning: {
      rideHeight: clampInt(rawTuning.rideHeight, -2, 2, 0),
      aero: clampInt(rawTuning.aero, -2, 2, 0),
      nitrousMix: clampInt(rawTuning.nitrousMix, -2, 2, 0),
    },
    visuals: {
      bodyKit: clampInt(rawVisuals.bodyKit, 0, BODY_KITS.length - 1, 0),
      spoiler: clampInt(rawVisuals.spoiler, 0, SPOILER_STYLES.length - 1, 0),
      hood: clampInt(rawVisuals.hood, 0, HOOD_STYLES.length - 1, 0),
      roofScoop: clampInt(rawVisuals.roofScoop, 0, ROOF_SCOOPS.length - 1, 0),
      rimColor: clampInt(rawVisuals.rimColor, 0, RIM_COLORS.length - 1, 0),
      rimSizeIn,
      tint: clampInt(rawVisuals.tint, 0, WINDOW_TINTS.length - 1, 0),
      vinyl: clampInt(rawVisuals.vinyl, 0, VINYL_STYLES.length - 1, 0),
      decal: clampInt(rawVisuals.decal, 0, DECAL_STYLES.length - 1, 0),
      gaugeStyle: clampInt(rawVisuals.gaugeStyle, 0, GAUGE_STYLES.length - 1, 0),
    },
  };
}

export function createDefaultSave(): SaveState {
  return {
    version: SAVE_VERSION,
    cash: 0,
    own: [1, 0, 0, ...new Array(CARS.length - 3).fill(0)],
    sel: 0,
    bl: new Array(BLACKLIST.length).fill(0),
    carBuilds: {},
    mk: 3,
    sk: new Array(CARS.length).fill(0),
    ip: new Array(CARS.length).fill(0),
    hs: new Array(CARS.length).fill(0),
    bty: 0,
    inf: 0,
    tk: 0,
    ms: 0,
    prologueDone: false,
    finaleDone: false,
    modeChosen: false,
    challengesDone: new Array(CHALLENGES.length).fill(0),
    eventsWon: 0,
    pursuitsEvaded: 0,
    timesBusted: 0,
    copsWrecked: 0,
    topSpeedKmh: 0,
    totalCostToState: 0,
    trafficDensity: 'medium',
    gamepadDeadzone: 0.12,
    playerName: 'MostWanted',
    clockHour: TUNING.startHour,
    dayLengthMin: TUNING.dayLengthMin,
    timeLocked: false,
    moonPhaseIdx: 4,
    moonSeed: 42,
    sunsetTintStrength: TUNING.sunsetTintStrength,
    moonBrightness: 1.0,
    hudOpacity: 0.65,
    hudAutoFade: true,
    qualityPreset: 'medium',
    reduceFlashing: false,
    drivingAssist: false,
    audioMaster: 1.0,
    audioEngineVol: 1.0,
    audioMusicVol: 1.0,
    audioPoliceVol: 1.0,
    unlockedCosmetics: [],
    openWorld: false,
    openGarage: false,
    musicSource: 'synth',
    musicCrossfadeSec: 2.0,
    musicShuffle: true,
    musicDucking: true,
    musicPursuitBehavior: 'keep',
  };
}

function clampFloat(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function normalizeSaveState(raw: unknown): SaveState {
  const def = createDefaultSave();
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Partial<SaveState> & {
    up?: unknown;
    pc?: unknown;
    ug?: unknown;
    wc?: unknown;
    tuning?: unknown;
    visuals?: unknown;
  };
  const padNumArray = (arr: unknown, len: number, fallback: number[]) => {
    const out = fallback.slice(0, len);
    while (out.length < len) out.push(0);
    if (Array.isArray(arr)) {
      for (let i = 0; i < Math.min(arr.length, len); i++) {
        const v = Number(arr[i]);
        if (Number.isFinite(v)) out[i] = v;
      }
    }
    return out;
  };

  const isLegacyV1 =
    !Number.isFinite(Number(r.version)) ||
    Number(r.version) < 2 ||
    !r.carBuilds ||
    typeof r.carBuilds !== 'object';

  // Preserve flags on existing saves (and pre-V5 rc3 saves that omitted them defaulted to true)
  const legacyDefaultFlag = isLegacyV1 ? true : def.openWorld;
  const openWorld = typeof r.openWorld === 'boolean' ? r.openWorld : legacyDefaultFlag;
  const openGarage = typeof r.openGarage === 'boolean' ? r.openGarage : legacyDefaultFlag;
  const own = padNumArray(r.own, CARS.length, def.own);
  own[0] = 1;
  const ip = padNumArray(r.ip, CARS.length, def.ip);
  let sel = Number.isInteger(r.sel) ? (r.sel as number) : 0;
  if (sel < 0 || sel >= CARS.length || (!openGarage && !own[sel]) || ip[sel]) {
    const firstValid = own.findIndex((o, i) => o && !ip[i]);
    sel = firstValid >= 0 ? firstValid : 0;
    ip[sel] = 0;
  }

  const carBuilds: Record<string, CarBuildConfig> = {};
  if (isLegacyV1) {
    // Migrate old global build onto the currently selected car; all other cars start stock
    const selectedCar = CARS[sel] ?? CARS[0];
    carBuilds[selectedCar.id] = normalizeCarBuild({
      up: r.up,
      pc: r.pc,
      ug: r.ug,
      wc: r.wc,
      tuning: r.tuning,
      visuals: r.visuals,
    });
  } else if (r.carBuilds && typeof r.carBuilds === 'object') {
    const validIds = new Set(CARS.map((c) => c.id));
    for (const [carId, b] of Object.entries(r.carBuilds)) {
      if (validIds.has(carId)) {
        carBuilds[carId] = normalizeCarBuild(b);
      }
    }
  }

  const rawQuality = r.qualityPreset;
  const qualityPreset: QualityPreset =
    rawQuality === 'low' || rawQuality === 'high' || rawQuality === 'ultra'
      ? rawQuality
      : 'medium';

  const rawHour = Number(r.clockHour);
  const clockHour = Number.isFinite(rawHour)
    ? ((rawHour % 24) + 24) % 24
    : def.clockHour;

  return {
    version: SAVE_VERSION,
    cash: Number.isFinite(Number(r.cash)) ? Math.max(0, Number(r.cash)) : 0,
    own,
    sel,
    bl: padNumArray(r.bl, BLACKLIST.length, def.bl),
    carBuilds,
    mk: r.mk == null ? 3 : Math.max(0, Math.floor(Number(r.mk) || 0)),
    sk: padNumArray(r.sk, CARS.length, def.sk),
    ip,
    hs: padNumArray(r.hs, CARS.length, def.hs),
    bty: Math.max(0, Number(r.bty) || 0),
    inf: Math.max(0, Number(r.inf) || 0),
    tk: Math.max(0, Number(r.tk) || 0),
    ms: Math.max(0, Number(r.ms) || 0),
    prologueDone: Boolean(r.prologueDone),
    finaleDone: Boolean(r.finaleDone),
    modeChosen:
      typeof r.modeChosen === 'boolean'
        ? r.modeChosen
        : isLegacyV1
          ? true
          : Boolean(r.prologueDone),
    challengesDone: padNumArray(r.challengesDone, CHALLENGES.length, def.challengesDone),
    eventsWon: Math.max(0, Math.floor(Number(r.eventsWon) || 0)),
    pursuitsEvaded: Math.max(0, Math.floor(Number(r.pursuitsEvaded) || 0)),
    timesBusted: Math.max(0, Math.floor(Number(r.timesBusted) || 0)),
    copsWrecked: Math.max(0, Math.floor(Number(r.copsWrecked) || 0)),
    topSpeedKmh: Math.max(0, Math.floor(Number(r.topSpeedKmh) || 0)),
    totalCostToState: Math.max(0, Math.floor(Number(r.totalCostToState) || 0)),
    trafficDensity:
      r.trafficDensity === 'low' || r.trafficDensity === 'high' ? r.trafficDensity : 'medium',
    gamepadDeadzone: Number.isFinite(Number(r.gamepadDeadzone))
      ? Math.max(0.02, Math.min(0.35, Number(r.gamepadDeadzone)))
      : 0.12,
    playerName:
      typeof r.playerName === 'string' && r.playerName.trim().length > 0
        ? r.playerName.trim().slice(0, 18)
        : 'MostWanted',
    clockHour,
    dayLengthMin: clampFloat(r.dayLengthMin, 4, 60, def.dayLengthMin),
    timeLocked: typeof r.timeLocked === 'boolean' ? r.timeLocked : def.timeLocked,
    moonPhaseIdx: clampInt(r.moonPhaseIdx, 0, 7, def.moonPhaseIdx),
    moonSeed: clampInt(r.moonSeed, 1, 9999, def.moonSeed),
    sunsetTintStrength: clampFloat(r.sunsetTintStrength, 0, 0.35, def.sunsetTintStrength),
    moonBrightness: clampFloat(r.moonBrightness, 0.2, 2.0, def.moonBrightness),
    hudOpacity: clampFloat(r.hudOpacity, 0.3, 1.0, def.hudOpacity),
    hudAutoFade: typeof r.hudAutoFade === 'boolean' ? r.hudAutoFade : def.hudAutoFade,
    qualityPreset,
    reduceFlashing: typeof r.reduceFlashing === 'boolean' ? r.reduceFlashing : def.reduceFlashing,
    drivingAssist: typeof r.drivingAssist === 'boolean' ? r.drivingAssist : def.drivingAssist,
    audioMaster: clampFloat(r.audioMaster, 0, 1, def.audioMaster),
    audioEngineVol: clampFloat(r.audioEngineVol, 0, 1, def.audioEngineVol),
    audioMusicVol: clampFloat(r.audioMusicVol, 0, 1, def.audioMusicVol),
    audioPoliceVol: clampFloat(r.audioPoliceVol, 0, 1, def.audioPoliceVol),
    unlockedCosmetics: Array.isArray(r.unlockedCosmetics)
      ? r.unlockedCosmetics.filter((s): s is string => typeof s === 'string').slice(0, 48)
      : [],
    openWorld,
    openGarage,
    musicSource:
      r.musicSource === 'my_music' || r.musicSource === 'off' ? r.musicSource : 'synth',
    musicCrossfadeSec: clampFloat(r.musicCrossfadeSec, 0, 5, def.musicCrossfadeSec),
    musicShuffle: typeof r.musicShuffle === 'boolean' ? r.musicShuffle : def.musicShuffle,
    musicDucking: typeof r.musicDucking === 'boolean' ? r.musicDucking : def.musicDucking,
    musicPursuitBehavior:
      r.musicPursuitBehavior === 'pursuit' ? 'pursuit' : 'keep',
  };
}

export function computeCarStats(save: SaveState): CarComputedStats {
  const car = CARS[save.sel] ?? CARS[0];
  const build = getCarBuild(save);
  const t = build.tuning;
  const vis = build.visuals;

  // Aero trades top speed for cornering grip; lowered ride height sharpens cornering
  const mv = car.mv * (1 + 0.06 * build.up[0] - 0.025 * t.aero);
  const ac = car.ac * (1 + 0.08 * build.up[1] + 0.015 * t.nitrousMix);
  const hd = car.hd * (1 + 0.07 * build.up[2] + 0.035 * t.aero - 0.02 * t.rideHeight);
  const nm = (1 + 0.25 * build.up[3]) * (1 + 0.08 * t.nitrousMix);
  const paintHex =
    build.paintColor !== null
      ? build.paintColor
      : build.pc >= 0 && build.pc < PAINT_SWATCHES.length
        ? PAINT_SWATCHES[build.pc]
        : car.color;
  const paintFinish = build.paintFinish ?? 'gloss';
  const underglowHex = UNDERGLOW_SWATCHES[build.ug] ?? 0;
  const wheelStyle = WHEEL_STYLES[build.wc] ?? WHEEL_STYLES[0];
  const rimColorHex = RIM_COLORS[vis.rimColor]?.hex ?? wheelStyle.color;
  const rimSizeIn = vis.rimSizeIn ?? 18;
  const rideOffsetY = t.rideHeight * 0.045;

  return {
    mv,
    ac,
    hd,
    nm,
    paintHex,
    paintFinish,
    underglowHex,
    wheelStyle,
    rimColorHex,
    rimSizeIn,
    rideOffsetY,
  };
}

export function getUnlockedBoroughCount(save: SaveState): number {
  let count = 1;
  for (let i = 1; i < BOROUGHS.length; i++) {
    const reqIdx = BOROUGHS[i].minWinsRivalIndex;
    if (reqIdx != null && (save.bl[reqIdx] | 0) >= 3) {
      count = i + 1;
    } else {
      break;
    }
  }
  return count;
}

export function getEffectiveUnlockedBoroughs(
  save: SaveState,
  finaleActive = false,
  openWorld = save.openWorld,
): number {
  if (finaleActive || openWorld) return 4;
  return getUnlockedBoroughCount(save);
}

export function isCarSelectable(
  save: SaveState,
  carOrIndex: number | CarSpec,
  openGarage = save.openGarage,
): boolean {
  const idx =
    typeof carOrIndex === 'number'
      ? carOrIndex
      : CARS.findIndex((c) => c.id === carOrIndex.id);
  const car = typeof carOrIndex === 'number' ? CARS[carOrIndex] : carOrIndex;
  if (!car || idx < 0) return false;
  if (save.ip[idx]) return false;
  if (openGarage || save.own[idx]) return true;
  const rivalMet = car.unlockRival === undefined || (save.bl[car.unlockRival] | 0) >= 3;
  return rivalMet && save.cash >= car.price;
}

export function getCarUnlockText(save: SaveState, carIndex: number): string {
  const car = CARS[carIndex];
  if (!car) return '';
  if (save.ip[carIndex]) return 'Impounded · $1,500 release';
  if (save.own[carIndex]) return 'Owned';
  const rivalGate = car.unlockRival !== undefined && (save.bl[car.unlockRival] | 0) < 3;
  if (rivalGate && car.unlockRival !== undefined) {
    const rival = BLACKLIST[car.unlockRival];
    const label = rival ? `#${rival.rank} ${rival.name}` : `Rival ${car.unlockRival}`;
    return car.price > 0
      ? `Unlock: Beat ${label} & $${car.price.toLocaleString()}`
      : `Unlock: Beat ${label}`;
  }
  if (car.price > 0) return `Unlock: $${car.price.toLocaleString()}`;
  return 'Free starter';
}

export type CarPerformanceClass = 'C' | 'B' | 'A' | 'S' | 'X';

export function getCarClassTier(car: CarSpec): CarPerformanceClass {
  if (car.mv >= 124) return 'X';
  if (car.mv >= 112) return 'S';
  if (car.mv >= 96) return 'A';
  if (car.mv >= 82) return 'B';
  return 'C';
}

export function evaluateRivalGate(save: SaveState, rivalIndex: number): RivalGateStatus {
  const rival = BLACKLIST[rivalIndex];
  if (!rival) {
    return {
      unlocked: false,
      defeated: false,
      wins: 0,
      requiredWins: 3,
      milestonesMet: false,
      bountyMet: false,
      boroughUnlocked: false,
    };
  }
  const wins = save.bl[rivalIndex] | 0;
  const defeated = wins >= rival.requiredWins;
  const prevBeaten = rivalIndex === 0 || (save.bl[rivalIndex - 1] | 0) >= 3;
  const unlockedBoroughs = getUnlockedBoroughCount(save);
  const boroughIdx = BOROUGHS.findIndex((b) => b.name === rival.borough);
  const boroughUnlocked = boroughIdx < 0 ? true : unlockedBoroughs > boroughIdx;
  const milestonesMet = save.ms >= rival.requiredMilestones;
  const bountyMet = save.bty >= rival.requiredBounty;
  return {
    unlocked: prevBeaten && boroughUnlocked,
    defeated,
    wins,
    requiredWins: rival.requiredWins,
    milestonesMet,
    bountyMet,
    boroughUnlocked,
  };
}

export function isRivalChallengeReady(save: SaveState, rivalIndex: number): boolean {
  const g = evaluateRivalGate(save, rivalIndex);
  return g.unlocked && !g.defeated && g.milestonesMet && g.bountyMet;
}

export function computeDragAccelFactor(
  vf: number,
  gear: number,
  shiftBoost: number,
): { rpmRatio: number; powerFactor: number; inRedline: boolean; inPerfectWindow: boolean } {
  const g = Math.max(1, Math.min(6, gear));
  const ceiling = GEAR_SPEEDS[g] ?? 128;
  const rpmRatio = Math.max(0, vf) / ceiling;
  const powerFactor =
    rpmRatio > 1.02
      ? 0.12
      : rpmRatio < 0.3
        ? 0.45 + rpmRatio
        : (1.3 - Math.max(0, rpmRatio - 0.85) * 3) * (shiftBoost > 0 ? 1.3 : 1);
  return {
    rpmRatio,
    powerFactor,
    inRedline: rpmRatio > 1.02,
    inPerfectWindow: rpmRatio >= 0.86 && rpmRatio <= 1.02,
  };
}

export const DRAG_LANE_OFFSETS = [-2.2, 2.2] as const;
export const DRAG_BLOWUP_LIMIT_SEC = 2.4;

export function stepDragRedlineTimer(
  inRedline: boolean,
  currentSec: number,
  dt: number,
  limitSec = DRAG_BLOWUP_LIMIT_SEC,
): { nextSec: number; blown: boolean; ratio: number } {
  const nextSec = inRedline
    ? currentSec + Math.max(0, dt)
    : Math.max(0, currentSec - Math.max(0, dt) * 1.5);
  const ratio = Math.min(1, nextSec / Math.max(0.1, limitSec));
  return {
    nextSec,
    blown: nextSec >= limitSec,
    ratio,
  };
}

const AUTO_GEAR_SPLITS = [0, 0.22, 0.37, 0.53, 0.70, 0.86, 1.06] as const;

export function computeAutoTransmission(
  forwardSpeedMs: number,
  maxSpeedMs: number,
  gas: boolean,
  nitro: boolean,
): { gear: number; rpmRatio: number; torqueMult: number } {
  const spd = Math.max(0, forwardSpeedMs);
  const mv = Math.max(40, maxSpeedMs);
  const norm = spd / mv;

  let gear = 1;
  for (let g = 1; g <= 6; g++) {
    if (norm >= AUTO_GEAR_SPLITS[g] && g < 6) {
      gear = g + 1;
    } else {
      break;
    }
  }

  const lowBound = gear === 1 ? 0 : AUTO_GEAR_SPLITS[gear - 1] * 0.72;
  const highBound = AUTO_GEAR_SPLITS[gear];
  const span = Math.max(0.05, highBound - lowBound);
  const rawRpm = 0.16 + ((norm - lowBound) / span) * 0.84;
  const loadLift = gas ? 0.05 : -0.06;
  const nitroLift = nitro ? 0.06 : 0;
  const rpmRatio = Math.max(0.14, Math.min(1.04, rawRpm + loadLift + nitroLift));

  // Peak torque in the 0.45..0.92 powerband for crisp launch & mid-gear pull
  const torqueMult =
    rpmRatio < 0.35
      ? 0.92 + rpmRatio * 0.65
      : rpmRatio <= 0.92
        ? 1.14 + Math.sin(((rpmRatio - 0.35) / 0.57) * Math.PI) * 0.18
        : 0.96;

  return { gear, rpmRatio, torqueMult };
}

export function evaluateGearShift(
  vf: number,
  currentGear: number,
  delta: 1 | -1,
): { nextGear: number; perfectShift: boolean } {
  if (delta === 1 && currentGear < 6) {
    const ceiling = GEAR_SPEEDS[currentGear] ?? 128;
    const rpmRatio = Math.max(0, vf) / ceiling;
    return {
      nextGear: currentGear + 1,
      perfectShift: rpmRatio >= 0.86 && rpmRatio <= 1.03,
    };
  }
  if (delta === -1 && currentGear > 1) {
    return {
      nextGear: currentGear - 1,
      perfectShift: false,
    };
  }
  return { nextGear: currentGear, perfectShift: false };
}

export interface ManualTransmissionResult {
  gear: number;
  rpmRatio: number;
  ceilingMs: number;
  torqueMult: number;
  revLimiterActive: boolean;
  shiftHint: 'up' | 'down' | null;
}

export function computeManualTransmission(
  forwardSpeedMs: number,
  gear: number,
  gas: boolean,
  nitro: boolean,
  shiftBoostSec: number,
): ManualTransmissionResult {
  const g = Math.max(1, Math.min(6, Math.round(gear)));
  const ceilingMs = GEAR_SPEEDS[g] ?? 128;
  const spd = Math.max(0, forwardSpeedMs);
  const rawRatio = spd / ceilingMs;
  const loadLift = (gas ? 0.03 : -0.04) + (nitro ? 0.03 : 0);
  const revLimiterActive = rawRatio >= 0.995;
  const rpmRatio = revLimiterActive
    ? 1.0
    : Math.max(0.14, Math.min(0.995, rawRatio + loadLift));

  const torqueMult = revLimiterActive
    ? 0
    : (rawRatio < 0.28 ? 0.72 + rawRatio * 1.15 : 1.18 - Math.max(0, rawRatio - 0.88) * 1.6) *
      (shiftBoostSec > 0 ? 1.16 : 1.0);

  let shiftHint: 'up' | 'down' | null = null;
  if (g < 6 && rawRatio >= 0.86) {
    shiftHint = 'up';
  } else if (g > 1 && spd > 2 && rawRatio < 0.34) {
    shiftHint = 'down';
  }

  return {
    gear: g,
    rpmRatio,
    ceilingMs,
    torqueMult,
    revLimiterActive,
    shiftHint,
  };
}

export interface CameraViewProfile {
  forwardOffset: number;
  height: number;
  lookForward: number;
  baseFov: number;
  speedFov: number;
  boostFov: number;
  shakeScale: number;
  lerpRate: number;
  driftSwingScale: number;
  steerLookScale: number;
  rollTilt: number;
  hideChassis: 'none' | 'canopy' | 'full';
  showCockpit: boolean;
}

export function computeCameraProfile(
  view: 'near' | 'far' | 'hood' | 'bumper' | 'cockpit',
  lookBack: boolean,
  speedNorm: number,
  boost: boolean,
  bodyScale?: readonly [number, number, number],
): CameraViewProfile {
  const bh = bodyScale?.[1] ?? 1.4;
  const bl = bodyScale?.[2] ?? 4.4;
  const sn = Math.max(0, Math.min(1.2, speedNorm));

  if (lookBack) {
    const isInterior = view === 'hood' || view === 'bumper' || view === 'cockpit';
    return {
      forwardOffset: isInterior ? -bl * 0.34 : bl * 0.75 + 2.8,
      height: isInterior ? Math.max(1.28, bh * 0.94) : Math.max(1.85, bh * 1.32),
      lookForward: -26,
      baseFov: isInterior ? 70 : 66,
      speedFov: 12,
      boostFov: 7,
      shakeScale: 0.65,
      lerpRate: 0,
      driftSwingScale: 0,
      steerLookScale: 0,
      rollTilt: 0,
      hideChassis: isInterior ? 'full' : 'none',
      showCockpit: false,
    };
  }

  switch (view) {
    case 'far':
      return {
        forwardOffset: -(11.2 + sn * 1.65 + (boost ? 1.25 : 0)),
        height: Math.max(3.85, bh * 2.55 + 0.45),
        lookForward: 18,
        baseFov: 66,
        speedFov: 16,
        boostFov: 11,
        shakeScale: 0.9,
        lerpRate: 11,
        driftSwingScale: 0.105,
        steerLookScale: 2.0,
        rollTilt: 0.028,
        hideChassis: 'none',
        showCockpit: false,
      };
    case 'hood':
      return {
        forwardOffset: bl * 0.25,
        height: bh * 0.72 + 0.16,
        lookForward: 24,
        baseFov: 68,
        speedFov: 14,
        boostFov: 9,
        shakeScale: 0.65,
        lerpRate: 0,
        driftSwingScale: 0,
        steerLookScale: 0.45,
        rollTilt: 0.014,
        hideChassis: 'canopy',
        showCockpit: false,
      };
    case 'bumper':
      return {
        forwardOffset: bl * 0.5 + 0.18,
        height: Math.max(0.48, bh * 0.36),
        lookForward: 26,
        baseFov: 74,
        speedFov: 14,
        boostFov: 9,
        shakeScale: 0.85,
        lerpRate: 0,
        driftSwingScale: 0,
        steerLookScale: 0.25,
        rollTilt: 0.01,
        hideChassis: 'full',
        showCockpit: false,
      };
    case 'cockpit':
      return {
        forwardOffset: -bl * 0.05,
        height: bh * 0.74 + 0.16,
        lookForward: 24,
        baseFov: 72,
        speedFov: 12,
        boostFov: 7,
        shakeScale: 0.55,
        lerpRate: 0,
        driftSwingScale: 0,
        steerLookScale: 0.35,
        rollTilt: 0.018,
        hideChassis: 'full',
        showCockpit: true,
      };
    case 'near':
    default:
      return {
        forwardOffset: -(7.8 + sn * 1.15 + (boost ? 0.9 : 0)),
        height: Math.max(2.75, bh * 1.85 + 0.32),
        lookForward: 15,
        baseFov: 62,
        speedFov: 15,
        boostFov: 10,
        shakeScale: 1.0,
        lerpRate: 14,
        driftSwingScale: 0.078,
        steerLookScale: 1.7,
        rollTilt: 0.032,
        hideChassis: 'none',
        showCockpit: false,
      };
  }
}

export function evaluateHeatEscalation(
  currentHeat: number,
  pursuitSeconds: number,
): { nextHeat: number; leveledUp: boolean } {
  if (currentHeat <= 0) return { nextHeat: 0, leveledUp: false };
  const cap = pursuitSeconds >= 180 ? 6 : 5;
  if (pursuitSeconds > 0 && pursuitSeconds % 60 === 0 && currentHeat < cap) {
    return { nextHeat: currentHeat + 1, leveledUp: true };
  }
  return { nextHeat: currentHeat, leveledUp: false };
}

export interface RhinoTierInfo {
  tier: 1 | 2 | 3;
  label: string;
  hp: number;
  scale: [number, number, number];
  colorHex: number;
  speedBonus: number;
}

export function getRhinoTier(heat: number): RhinoTierInfo {
  const tier: 1 | 2 | 3 = heat >= 6 ? 3 : heat >= 4 ? 2 : 1;
  const labels: Record<1 | 2 | 3, string> = {
    1: 'Light Rhino SUV',
    2: 'Heavy Rhino SUV',
    3: 'Supercharged Rhino SUV',
  };
  const hps: Record<1 | 2 | 3, number> = { 1: 220, 2: 320, 3: 460 };
  const colors: Record<1 | 2 | 3, number> = { 1: 0x181c28, 2: 0x14161f, 3: 0x2e0b14 };
  return {
    tier,
    label: labels[tier],
    hp: hps[tier],
    scale: [1.1 + tier * 0.04, 1.3 + tier * 0.05, 1.1],
    colorHex: colors[tier],
    speedBonus: 2 + tier * 2,
  };
}

export function resolveBustedOutcome(
  save: SaveState,
  costToState: number,
): {
  updatedSave: SaveState;
  message: string;
  strikeCount: number;
  impoundedCarIndex: number | null;
  swappedToCarIndex: number | null;
} {
  const next: SaveState = {
    ...save,
    own: [...save.own],
    bl: [...save.bl],
    carBuilds: cloneCarBuilds(save.carBuilds),
    sk: [...save.sk],
    ip: [...save.ip],
    hs: [...save.hs],
    challengesDone: [...save.challengesDone],
    unlockedCosmetics: [...(save.unlockedCosmetics ?? [])],
    timesBusted: (save.timesBusted || 0) + 1,
  };

  next.sk[next.sel] = (next.sk[next.sel] | 0) + 1;
  const strikeCount = next.sk[next.sel];
  const fine = Math.floor(next.cash * 0.15) + Math.round(costToState / 10);
  next.hs[next.sel] = 0;

  let message: string;
  if (next.mk > 0 && fine > 0) {
    next.mk -= 1;
    message = `Get Out of Jail Free marker used (${next.mk} left)`;
  } else {
    next.cash = Math.max(0, next.cash - fine);
    message = `Fine -$${fine.toLocaleString()}`;
  }

  let impoundedCarIndex: number | null = null;
  let swappedToCarIndex: number | null = null;

  if (strikeCount >= 3) {
    next.sk[next.sel] = 0;
    next.ip[next.sel] = 1;
    impoundedCarIndex = next.sel;
    const alt = CARS.findIndex((_, i) => next.own[i] && !next.ip[i]);
    if (alt > -1) {
      swappedToCarIndex = alt;
      next.sel = alt;
      message += ` | 3rd strike: ${CARS[impoundedCarIndex].name} impounded ($1,500 in Garage)`;
    } else {
      next.ip[impoundedCarIndex] = 0;
      next.sel = impoundedCarIndex;
      message += ` | 3rd strike warning: ${CARS[impoundedCarIndex].name} released (last ride)`;
    }
  }

  return {
    updatedSave: next,
    message,
    strikeCount,
    impoundedCarIndex,
    swappedToCarIndex,
  };
}

export function reduceHeatOnVisualChange(save: SaveState): {
  updatedSave: SaveState;
  reduced: boolean;
} {
  const curHeat = save.hs[save.sel] | 0;
  if (curHeat <= 0 || save.cash < 300) {
    return { updatedSave: save, reduced: false };
  }
  const hs = [...save.hs];
  hs[save.sel] = curHeat - 1;
  return {
    updatedSave: {
      ...save,
      cash: save.cash - 300,
      hs,
    },
    reduced: true,
  };
}

export function computeSpeedtrapPlace(
  playerAvgKmh: number,
  rivalBaseSpeedsMs: number[],
): number {
  const beats = rivalBaseSpeedsMs.filter((v) => v * 3.6 > playerAvgKmh).length;
  return 1 + beats;
}

export function nextBlacklistChallenge(save: SaveState): { rivalIndex: number; eventIndex: number } | null {
  for (let i = 0; i < BLACKLIST.length; i++) {
    if ((save.bl[i] | 0) < 3) {
      return { rivalIndex: i, eventIndex: save.bl[i] | 0 };
    }
  }
  return null;
}

export function generateBlacklistMarkers(
  rivalIndex: number,
  save: SaveState,
  triggerFinaleAfter = false,
  rng: () => number = Math.random,
): MarkerPickerState {
  const rival = BLACKLIST[rivalIndex] ?? BLACKLIST[0];
  const rivalCar = CARS[rival.carIndex] ?? CARS[0];
  const tierBonus = Math.max(1, 16 - rival.rank);

  const cards: BonusMarkerCard[] = [
    save.own[rival.carIndex]
      ? {
          id: 0,
          kind: 'cash',
          title: 'Pink Slip Buyout',
          subtitle: `$${(18000 + tierBonus * 2500).toLocaleString()} Bonus Cash`,
          cashAmount: 18000 + tierBonus * 2500,
          revealed: false,
        }
      : {
          id: 0,
          kind: 'pinkslip',
          title: `${rivalCar.name}`,
          subtitle: `${rival.name}'s Pink Slip (Free Car)`,
          carIndex: rival.carIndex,
          revealed: false,
        },
    {
      id: 1,
      kind: 'cash',
      title: 'Street Cash Bonus',
      subtitle: `+$${(10000 + tierBonus * 2200).toLocaleString()} Cash`,
      cashAmount: 10000 + tierBonus * 2200,
      revealed: false,
    },
    {
      id: 2,
      kind: 'upgrade',
      title: 'Unique Performance Part',
      subtitle: 'Free +1 Part Tier Upgrade',
      revealed: false,
    },
    {
      id: 3,
      kind: 'jail',
      title: 'Get Out of Jail Free',
      subtitle: '+1 Jail Free Marker',
      revealed: false,
    },
    save.ip.some(Boolean) || (save.sk[save.sel] | 0) > 0
      ? {
          id: 4,
          kind: 'clear_impound',
          title: 'Impound & Strike Release',
          subtitle: 'Clears 1 strike & releases impound',
          revealed: false,
        }
      : {
          id: 4,
          kind: 'cash',
          title: 'High Stakes Purse',
          subtitle: `+$${(14000 + tierBonus * 2000).toLocaleString()} Cash`,
          cashAmount: 14000 + tierBonus * 2000,
          revealed: false,
        },
    {
      id: 5,
      kind: 'cash',
      title: 'Underground Syndicate Cut',
      subtitle: `+$${(8000 + tierBonus * 1800).toLocaleString()} Cash`,
      cashAmount: 8000 + tierBonus * 1800,
      revealed: false,
    },
  ];

  // Shuffle cards cleanly with injected RNG
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = cards[i];
    cards[i] = cards[j];
    cards[j] = tmp;
  }
  cards.forEach((c, idx) => {
    c.id = idx;
  });

  return {
    rivalIndex,
    rivalName: rival.name,
    rivalRank: rival.rank,
    carName: rivalCar.name,
    picksRemaining: 2,
    cards,
    triggerFinaleAfter,
  };
}

export function applyPickedMarker(
  picker: MarkerPickerState,
  cardIndex: number,
  save: SaveState,
): { nextPicker: MarkerPickerState; updatedSave: SaveState; message: string } {
  const target = picker.cards[cardIndex];
  if (picker.picksRemaining <= 0 || !target || target.revealed) {
    return { nextPicker: picker, updatedSave: save, message: '' };
  }

  const nextSave: SaveState = {
    ...save,
    own: [...save.own],
    bl: [...save.bl],
    carBuilds: cloneCarBuilds(save.carBuilds),
    sk: [...save.sk],
    ip: [...save.ip],
    hs: [...save.hs],
    challengesDone: [...save.challengesDone],
    unlockedCosmetics: [...(save.unlockedCosmetics ?? [])],
  };

  let message = target.title;
  if (target.kind === 'pinkslip' && target.carIndex != null) {
    nextSave.own[target.carIndex] = 1;
    nextSave.ip[target.carIndex] = 0;
    message = `Pink Slip Won: ${CARS[target.carIndex]?.name ?? target.title}!`;
  } else if (target.kind === 'cash') {
    const amt = target.cashAmount ?? 12000;
    nextSave.cash += amt;
    message = `Bonus Marker: +$${amt.toLocaleString()} Cash!`;
  } else if (target.kind === 'upgrade') {
    const activeCar = CARS[nextSave.sel] ?? CARS[0];
    const activeBuild = cloneCarBuild(getCarBuild(nextSave, nextSave.sel));
    let lowestIdx = -1;
    let lowestVal = 5;
    for (let i = 0; i < 4; i++) {
      if (activeBuild.up[i] < lowestVal) {
        lowestVal = activeBuild.up[i];
        lowestIdx = i;
      }
    }
    if (lowestIdx >= 0) {
      activeBuild.up[lowestIdx] = Math.min(5, activeBuild.up[lowestIdx] + 1);
      nextSave.carBuilds[activeCar.id] = activeBuild;
      message = `Unique Upgrade: ${UPGRADE_NAMES[lowestIdx]} Tier ${activeBuild.up[lowestIdx]}!`;
    } else {
      nextSave.cash += 10000;
      message = 'Parts Maxed — +$10,000 Cash!';
    }
  } else if (target.kind === 'jail') {
    nextSave.mk += 1;
    message = 'Added +1 Get Out of Jail Free Marker!';
  } else if (target.kind === 'clear_impound') {
    const impIdx = nextSave.ip.findIndex(Boolean);
    if (impIdx >= 0) {
      nextSave.ip[impIdx] = 0;
      nextSave.sk[impIdx] = 0;
      message = `Impound Cleared: ${CARS[impIdx]?.name ?? 'Vehicle'} released!`;
    } else if (nextSave.sk[nextSave.sel] > 0) {
      nextSave.sk[nextSave.sel] = Math.max(0, nextSave.sk[nextSave.sel] - 1);
      message = 'Police File Cleared: -1 Impound Strike!';
    } else {
      nextSave.cash += 10000;
      message = 'Clean Record — +$10,000 Cash!';
    }
  }

  const nextCards = picker.cards.map((c, idx) => (idx === cardIndex ? { ...c, revealed: true } : c));
  const nextPicker: MarkerPickerState = {
    ...picker,
    picksRemaining: picker.picksRemaining - 1,
    cards: nextCards,
  };

  return { nextPicker, updatedSave: nextSave, message };
}

export interface SpikeStripLayout {
  stripWidth: number;
  gapWidth: number;
  centerOffset: number;
  halfHitSpan: number;
}

export function computeSpikeStripLayout(
  gapOnPositiveSide: boolean,
  roadWidth = 22,
  carWidth = 2.2,
  margin = 5.8,
): SpikeStripLayout {
  const gapWidth = Math.min(roadWidth - 4, Math.max(carWidth + margin, 8));
  const stripWidth = Math.max(4, roadWidth - gapWidth);
  const halfRoad = roadWidth * 0.5;
  const centerOffset = gapOnPositiveSide
    ? -(halfRoad - stripWidth * 0.5)
    : halfRoad - stripWidth * 0.5;
  return {
    stripWidth,
    gapWidth,
    centerOffset,
    halfHitSpan: stripWidth * 0.5 + 0.6,
  };
}

export interface SpeedtrapEntrantInput {
  id: string;
  name: string;
  trapSpeedsKmh: number[];
  isPlayer?: boolean;
  out?: boolean;
}

export interface SpeedtrapRankedEntry {
  id: string;
  pos: number;
  name: string;
  cumulativeKmh: number;
  avgKmh: number;
  trapsPassed: number;
  isPlayer: boolean;
  out: boolean;
}

export function rankSpeedtrapEntrants(entrants: SpeedtrapEntrantInput[]): SpeedtrapRankedEntry[] {
  const scored = entrants.map((e) => {
    const trapsPassed = e.trapSpeedsKmh.length;
    const cumulativeKmh = e.trapSpeedsKmh.reduce((sum, s) => sum + s, 0);
    const avgKmh = trapsPassed > 0 ? cumulativeKmh / trapsPassed : 0;
    return {
      id: e.id,
      pos: 1,
      name: e.name,
      cumulativeKmh,
      avgKmh,
      trapsPassed,
      isPlayer: Boolean(e.isPlayer),
      out: Boolean(e.out),
    };
  });

  scored.sort((a, b) => {
    if (a.out !== b.out) return a.out ? 1 : -1;
    if (Math.abs(b.cumulativeKmh - a.cumulativeKmh) > 0.05) {
      return b.cumulativeKmh - a.cumulativeKmh;
    }
    if (b.trapsPassed !== a.trapsPassed) {
      return b.trapsPassed - a.trapsPassed;
    }
    return a.isPlayer === b.isPlayer ? 0 : a.isPlayer ? -1 : 1;
  });

  scored.forEach((entry, idx) => {
    entry.pos = idx + 1;
  });

  return scored;
}

export interface DriftStepInput {
  fwdVel: number;
  latVel: number;
  dt: number;
  chainSec: number;
  inDriftSection?: boolean;
}

export interface DriftStepResult {
  isDrifting: boolean;
  slipAngleRad: number;
  speedMs: number;
  chainMultiplier: number;
  nextChainSec: number;
  pointsDelta: number;
}

export function computeDriftStep(input: DriftStepInput): DriftStepResult {
  const absLat = Math.abs(input.latVel);
  const absFwd = Math.abs(input.fwdVel);
  const speedMs = Math.hypot(input.fwdVel, input.latVel);
  const isDrifting = absLat > 4.2 && input.fwdVel > 20;
  const slipAngleRad = isDrifting
    ? Math.atan2(absLat, Math.max(1, absFwd))
    : 0;
  if (!isDrifting) {
    const baseMult = 1 + Math.min(4, Math.floor(Math.max(0, input.chainSec) / 1.5));
    return {
      isDrifting: false,
      slipAngleRad: 0,
      speedMs,
      chainMultiplier: baseMult * (input.inDriftSection ? 2 : 1),
      nextChainSec: Math.max(0, input.chainSec),
      pointsDelta: 0,
    };
  }
  const nextChainSec = Math.max(0, input.chainSec) + Math.max(0, input.dt);
  const baseMultiplier = 1 + Math.min(4, Math.floor(nextChainSec / 1.5));
  const chainMultiplier = baseMultiplier * (input.inDriftSection ? 2 : 1);
  // score = slip angle (rad) x speed (m/s) x chain multiplier
  const pointsDelta = Math.round(slipAngleRad * speedMs * chainMultiplier * Math.max(0, input.dt) * 24);
  return {
    isDrifting: true,
    slipAngleRad,
    speedMs,
    chainMultiplier,
    nextChainSec,
    pointsDelta,
  };
}

export interface DriftMedalTargets {
  gold: number;
  silver: number;
  bronze: number;
}

export function computeDriftMedalTargets(
  routeLengthKm: number,
  difficulty = 1,
  rivalIndex?: number | null,
): DriftMedalTargets {
  const km = Math.max(2.5, routeLengthKm || 5);
  const tierFactor = rivalIndex != null ? 1 + rivalIndex * 0.08 : 1;
  const gold = Math.max(4500, Math.round(km * 1350 * difficulty * tierFactor / 100) * 100);
  const silver = Math.round((gold * 0.68) / 100) * 100;
  const bronze = Math.round((gold * 0.42) / 100) * 100;
  return { gold, silver, bronze };
}

export function evaluateDriftResult(
  score: number,
  targets: DriftMedalTargets,
): { medal: 'Gold' | 'Silver' | 'Bronze' | 'None'; place: 1 | 2 | 3 | 4; won: boolean } {
  if (score >= targets.gold) return { medal: 'Gold', place: 1, won: true };
  if (score >= targets.silver) return { medal: 'Silver', place: 2, won: false };
  if (score >= targets.bronze) return { medal: 'Bronze', place: 3, won: false };
  return { medal: 'None', place: 4, won: false };
}

export function rgbToHex(r: number, g: number, b: number): number {
  const cr = Math.max(0, Math.min(255, Math.round(r)));
  const cg = Math.max(0, Math.min(255, Math.round(g)));
  const cb = Math.max(0, Math.min(255, Math.round(b)));
  return (cr << 16) | (cg << 8) | cb;
}

export function hexToRgb(hex: number): { r: number; g: number; b: number } {
  const h = Math.max(0, Math.min(0xffffff, Math.round(hex)));
  return {
    r: (h >> 16) & 0xff,
    g: (h >> 8) & 0xff,
    b: h & 0xff,
  };
}

export function hsvToRgb(h: number, s: number, v: number): { r: number; g: number; b: number } {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s));
  const val = Math.max(0, Math.min(1, v));
  const c = val * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = val - c;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hue < 60) [r1, g1, b1] = [c, x, 0];
  else if (hue < 120) [r1, g1, b1] = [x, c, 0];
  else if (hue < 180) [r1, g1, b1] = [0, c, x];
  else if (hue < 240) [r1, g1, b1] = [0, x, c];
  else if (hue < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

export function rgbToHsv(r: number, g: number, b: number): { h: number; s: number; v: number } {
  const rn = Math.max(0, Math.min(255, r)) / 255;
  const gn = Math.max(0, Math.min(255, g)) / 255;
  const bn = Math.max(0, Math.min(255, b)) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d > 1e-6) {
    if (max === rn) h = 60 * (((gn - bn) / d) % 6);
    else if (max === gn) h = 60 * ((bn - rn) / d + 2);
    else h = 60 * ((rn - gn) / d + 4);
    if (h < 0) h += 360;
  }
  const s = max <= 1e-6 ? 0 : d / max;
  return { h: Math.round(h), s, v: max };
}

export function hsvToHex(h: number, s: number, v: number): number {
  const rgb = hsvToRgb(h, s, v);
  return rgbToHex(rgb.r, rgb.g, rgb.b);
}

export function hexToHsv(hex: number): { h: number; s: number; v: number } {
  const rgb = hexToRgb(hex);
  return rgbToHsv(rgb.r, rgb.g, rgb.b);
}

export function computeClampedRimRadius(
  wheelRadius: number,
  baseRimRadius: number,
  rimSizeIn: RimSizeInches,
): number {
  const factor = rimSizeIn / 18;
  const scaled = baseRimRadius * factor;
  const minRim = Math.max(0.14, wheelRadius * 0.45);
  const maxRim = Math.max(minRim, wheelRadius - 0.038);
  return Math.max(minRim, Math.min(maxRim, scaled));
}

export function buildPhotoFilterCss(
  photo: Pick<PhotoModeSnapshot, 'saturation' | 'contrast' | 'warmth'>,
): string {
  const sat = Math.max(0, Math.min(2, photo.saturation));
  const con = Math.max(0.5, Math.min(2, photo.contrast));
  const warm = Math.max(-1, Math.min(1, photo.warmth));
  const parts = [`saturate(${sat.toFixed(2)})`, `contrast(${con.toFixed(2)})`];
  if (warm > 0.01) {
    parts.push(`sepia(${(warm * 0.42).toFixed(2)})`);
  } else if (warm < -0.01) {
    parts.push(`hue-rotate(${Math.round(warm * 22)}deg)`);
  }
  return parts.join(' ');
}


