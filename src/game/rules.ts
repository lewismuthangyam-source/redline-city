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
  PAINT_SWATCHES,
  RIM_COLORS,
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
  CarComputedStats,
  CarSpec,
  MarkerPickerState,
  QualityPreset,
  RivalGateStatus,
  SaveState,
} from './types';

function clampInt(val: unknown, min: number, max: number, fallback = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function createDefaultSave(): SaveState {
  return {
    cash: 0,
    up: [0, 0, 0, 0],
    own: [1, 0, 0, ...new Array(CARS.length - 3).fill(0)],
    sel: 0,
    bl: new Array(BLACKLIST.length).fill(0),
    pc: -1,
    ug: 0,
    wc: 0,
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
    tuning: { rideHeight: 0, aero: 0, nitrousMix: 0 },
    visuals: {
      bodyKit: 0,
      spoiler: 0,
      hood: 0,
      roofScoop: 0,
      rimColor: 0,
      tint: 0,
      vinyl: 0,
      decal: 0,
      gaugeStyle: 0,
    },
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
    openWorld: true,
    openGarage: true,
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
  const r = raw as Partial<SaveState>;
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

  const openWorld = typeof r.openWorld === 'boolean' ? r.openWorld : def.openWorld;
  const openGarage = typeof r.openGarage === 'boolean' ? r.openGarage : def.openGarage;
  const own = padNumArray(r.own, CARS.length, def.own);
  own[0] = 1;
  const ip = padNumArray(r.ip, CARS.length, def.ip);
  let sel = Number.isInteger(r.sel) ? (r.sel as number) : 0;
  if (sel < 0 || sel >= CARS.length || (!openGarage && !own[sel]) || ip[sel]) {
    const firstValid = own.findIndex((o, i) => o && !ip[i]);
    sel = firstValid >= 0 ? firstValid : 0;
    ip[sel] = 0;
  }

  const rawTuning = r.tuning && typeof r.tuning === 'object' ? r.tuning : def.tuning;
  const rawVisuals = r.visuals && typeof r.visuals === 'object' ? r.visuals : def.visuals;
  const rawQuality = r.qualityPreset;
  const qualityPreset: QualityPreset =
    rawQuality === 'low' || rawQuality === 'high' ? rawQuality : 'medium';

  const rawHour = Number(r.clockHour);
  const clockHour = Number.isFinite(rawHour)
    ? ((rawHour % 24) + 24) % 24
    : def.clockHour;

  return {
    cash: Number.isFinite(Number(r.cash)) ? Math.max(0, Number(r.cash)) : 0,
    up: [
      Math.max(0, Math.min(5, Number(r.up?.[0]) || 0)),
      Math.max(0, Math.min(5, Number(r.up?.[1]) || 0)),
      Math.max(0, Math.min(5, Number(r.up?.[2]) || 0)),
      Math.max(0, Math.min(5, Number(r.up?.[3]) || 0)),
    ],
    own,
    sel,
    bl: padNumArray(r.bl, BLACKLIST.length, def.bl),
    pc:
      Number.isInteger(r.pc) && (r.pc as number) >= 0 && (r.pc as number) < PAINT_SWATCHES.length
        ? (r.pc as number)
        : -1,
    ug:
      Number.isInteger(r.ug) && (r.ug as number) >= 0 && (r.ug as number) < UNDERGLOW_SWATCHES.length
        ? (r.ug as number)
        : 0,
    wc:
      Number.isInteger(r.wc) && (r.wc as number) >= 0 && (r.wc as number) < WHEEL_STYLES.length
        ? (r.wc as number)
        : 0,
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
      tint: clampInt(rawVisuals.tint, 0, WINDOW_TINTS.length - 1, 0),
      vinyl: clampInt(rawVisuals.vinyl, 0, VINYL_STYLES.length - 1, 0),
      decal: clampInt(rawVisuals.decal, 0, DECAL_STYLES.length - 1, 0),
      gaugeStyle: clampInt(rawVisuals.gaugeStyle, 0, GAUGE_STYLES.length - 1, 0),
    },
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
  const t = save.tuning ?? { rideHeight: 0, aero: 0, nitrousMix: 0 };
  const vis = save.visuals ?? createDefaultSave().visuals;

  // Aero trades top speed for cornering grip; lowered ride height sharpens cornering
  const mv = car.mv * (1 + 0.06 * save.up[0] - 0.025 * t.aero);
  const ac = car.ac * (1 + 0.08 * save.up[1] + 0.015 * t.nitrousMix);
  const hd = car.hd * (1 + 0.07 * save.up[2] + 0.035 * t.aero - 0.02 * t.rideHeight);
  const nm = (1 + 0.25 * save.up[3]) * (1 + 0.08 * t.nitrousMix);
  const paintHex = save.pc >= 0 && save.pc < PAINT_SWATCHES.length ? PAINT_SWATCHES[save.pc] : car.color;
  const underglowHex = UNDERGLOW_SWATCHES[save.ug] ?? 0;
  const wheelStyle = WHEEL_STYLES[save.wc] ?? WHEEL_STYLES[0];
  const rimColorHex = RIM_COLORS[vis.rimColor]?.hex ?? wheelStyle.color;
  const rideOffsetY = t.rideHeight * 0.045;

  return { mv, ac, hd, nm, paintHex, underglowHex, wheelStyle, rimColorHex, rideOffsetY };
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
    up: [...save.up] as [number, number, number, number],
    own: [...save.own],
    bl: [...save.bl],
    sk: [...save.sk],
    ip: [...save.ip],
    hs: [...save.hs],
    tuning: { ...save.tuning },
    visuals: { ...save.visuals },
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
    const alt = CARS.findIndex((_, i) => next.own[i] && !next.ip[i]);
    if (alt > -1) {
      impoundedCarIndex = next.sel;
      swappedToCarIndex = alt;
      next.sel = alt;
      message += ` | 3rd strike: ${CARS[impoundedCarIndex].name} impounded ($1,500 in Garage)`;
    } else {
      next.ip[next.sel] = 0;
      message += ' | 3rd strike (last owned car released with warning)';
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
    up: [...save.up] as [number, number, number, number],
    own: [...save.own],
    bl: [...save.bl],
    sk: [...save.sk],
    ip: [...save.ip],
    hs: [...save.hs],
    tuning: { ...save.tuning },
    visuals: { ...save.visuals },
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
    let lowestIdx = -1;
    let lowestVal = 5;
    for (let i = 0; i < 4; i++) {
      if (nextSave.up[i] < lowestVal) {
        lowestVal = nextSave.up[i];
        lowestIdx = i;
      }
    }
    if (lowestIdx >= 0) {
      nextSave.up[lowestIdx] = Math.min(5, nextSave.up[lowestIdx] + 1);
      message = `Unique Upgrade: ${UPGRADE_NAMES[lowestIdx]} Tier ${nextSave.up[lowestIdx]}!`;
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
