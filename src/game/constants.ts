import type {
  BlacklistRival,
  BoroughSpec,
  CarSilhouette,
  CarSpec,
  ChallengeEvent,
  CivilianVehicleSpec,
  CopVariant,
  EngineSoundType,
  EventType,
  LandmarkSpec,
  MusicTrackSpec,
  NamedRouteSpec,
  PaintFinish,
  PhotoFilterPreset,
  PrologueScene,
  RimSizeInches,
  RoadLevel,
  WheelStyle,
  WorldPlace,
} from './types';

export const BLOCK_SIZE = 140;
export const HALF_BLOCKS = 20;
export const HALF_WORLD = HALF_BLOCKS * BLOCK_SIZE; // 2800m half-span -> 5.6 km x 5.6 km
export const RIVER_Z = 1190;
export const BRIDGES = [-1400, -700, 0, 700, 1400] as const;

export const FINAL_TOWER_POS = { x: 0, z: 2240 } as const;

export const MOON_PHASE_NAMES = [
  'New Moon',
  'Waxing Crescent',
  'First Quarter',
  'Waxing Gibbous',
  'Full Moon',
  'Waning Gibbous',
  'Last Quarter',
  'Waning Crescent',
] as const;

export const TUNING = {
  dayLengthMin: 24,
  startHour: 17.0,
  sunsetTintStrength: 0.14,
  moonMaxIntensity: 0.25,
  drivingSide: 'right' as const,
  signalHz: 1.5,
  signalCycle: {
    greenSec: 12.0,
    yellowSec: 3.0,
    allRedSec: 1.5,
  },
  searchSeconds: { 1: 12, 2: 18, 3: 24, 4: 30, 5: 38, 6: 45 } as Record<number, number>,
  racerSpawnChance: 0.4,
  racerRollIntervalSec: 60,
  racerChallengeWindowSec: 5,
  racerDespawnSec: 90,
  racerDespawnDist: 600,
  sightRanges: {
    day: 185,
    night: 105,
    headlightsMult: 1.45,
    // TODO(Phase 3): wire rainMult once weather system is implemented.
    rainMult: 0.78,
  },
  lampSpacingM: 70,
  lampWarmupSec: 2.0,
  maxRealLampPointLights: 6,
  maxTotalDynamicLights: 10,
  lodDistances: {
    lod1: 60,
    lod2: 150,
    cull: 300,
  },
  maxVehicleTris: 400000,
  trafficActiveBase: 40,
  envRefreshSec: 5.0,
  hullLod: {
    hero: {
      low: { stations: 48, radial: 28, canopyStations: 28, canopyRadial: 20 },
      medium: { stations: 56, radial: 68, canopyStations: 36, canopyRadial: 44 },
      high: { stations: 64, radial: 114, canopyStations: 44, canopyRadial: 72 },
      ultra: { stations: 64, radial: 114, canopyStations: 44, canopyRadial: 72 },
    },
    fleet: {
      low: { stations: 48, radial: 10, canopyStations: 20, canopyRadial: 6 },
      medium: { stations: 48, radial: 24, canopyStations: 28, canopyRadial: 16 },
      high: { stations: 56, radial: 38, canopyStations: 32, canopyRadial: 24 },
      ultra: { stations: 56, radial: 38, canopyStations: 32, canopyRadial: 24 },
    },
  },
} as const;

// Two-level Skyway ("The Halo Express") constants
export const SKYWAY_Y = 9.2;
export const SKYWAY_WEST_X = -700;
export const SKYWAY_EAST_X = 700;
export const SKYWAY_SOUTH_Z = 560;
export const SKYWAY_NORTH_Z = 1680;

export interface SkywayRampSpec {
  id: string;
  x: number;
  z: number;
  axis: 'x' | 'z';
  dir: 1 | -1; // direction going UP onto level 1
  length: number;
}

export const SKYWAY_RAMPS: SkywayRampSpec[] = [
  { id: 'ramp-sw', x: -700, z: 420, axis: 'z', dir: 1, length: 120 },
  { id: 'ramp-se', x: 700, z: 420, axis: 'z', dir: 1, length: 120 },
  { id: 'ramp-nw', x: -700, z: 1820, axis: 'z', dir: -1, length: 120 },
  { id: 'ramp-ne', x: 700, z: 1820, axis: 'z', dir: -1, length: 120 },
  { id: 'ramp-mid-w', x: -840, z: 560, axis: 'x', dir: 1, length: 120 },
  { id: 'ramp-mid-e', x: 840, z: 560, axis: 'x', dir: -1, length: 120 },
];

export const TUNNEL_SPEC = {
  x: -1400,
  zMin: 1080,
  zMax: 1720,
  halfWidth: 13,
  height: 7.5,
} as const;

export interface StuntRampSpec {
  id: string;
  x: number;
  z: number;
  axis: 'x' | 'z';
  dir: 1 | -1;
  length: number;
  height: number;
}

export const STUNT_RAMPS: StuntRampSpec[] = [
  { id: 'jump-airport-w', x: -1820, z: -280, axis: 'z', dir: 1, length: 34, height: 5.2 },
  { id: 'jump-airport-e', x: -1680, z: -560, axis: 'z', dir: -1, length: 34, height: 5.2 },
  { id: 'jump-harbor', x: 0, z: 1090, axis: 'z', dir: 1, length: 30, height: 4.8 },
  { id: 'jump-stadium', x: 1400, z: -140, axis: 'z', dir: 1, length: 30, height: 4.6 },
  { id: 'jump-crestline', x: -1260, z: -1400, axis: 'x', dir: 1, length: 32, height: 4.8 },
];

export const HILLS: ReadonlyArray<readonly [number, number, number, number]> = [
  [-910, -980, 26, 460],
  [1050, 770, 20, 400],
  [-1960, -1820, 34, 520],
  [1960, -1680, 30, 480],
  [1680, 1960, 24, 440],
];

export const DISTRICT_NAMES = [
  'Downtown',
  'Midtown',
  'Industrial',
  'Suburbs',
  'Park',
  'Harbor',
  'Open Water',
  'Harbor Bridge',
] as const;

export const BOROUGHS: BoroughSpec[] = [
  {
    index: 0,
    name: 'Rustwater Docks',
    subtitle: 'Act I · Industrial Waterfront & Airport',
    stationName: 'FM 89.5 Rustwater Riff',
    vibe: 'Industrial Rock & Nu-Metal',
    unlockRivalName: null,
    minWinsRivalIndex: null,
    accentHex: '#ff7a1a',
  },
  {
    index: 1,
    name: 'Mid-Town Grid',
    subtitle: 'Act II · Neon Avenues & Stadium',
    stationName: 'FM 94.1 Grid Underground',
    vibe: 'Underground Hip-Hop & Grime',
    unlockRivalName: '#12 Scrap',
    minWinsRivalIndex: 3,
    accentHex: '#7fe6ff',
  },
  {
    index: 2,
    name: 'Glasswall Financial',
    subtitle: 'Act III · Skyway Express & Tunnel',
    stationName: 'FM 102.7 Halo Breakbeat',
    vibe: '174 BPM Drum & Bass / Electro',
    unlockRivalName: '#8 Mirage',
    minWinsRivalIndex: 7,
    accentHex: '#ffd08a',
  },
  {
    index: 3,
    name: 'Crestline Summit',
    subtitle: 'Act IV · Alpine Switchbacks & College',
    stationName: 'FM 106.9 Nightcall Telemetry',
    vibe: 'Dark Synthwave & Phonk',
    unlockRivalName: '#5 Valkyrie',
    minWinsRivalIndex: 10,
    accentHex: '#ff5ad1',
  },
];

export const LANDMARKS: LandmarkSpec[] = [
  {
    id: 'lm-airport',
    name: 'Port Vance International Airport',
    kind: 'airport',
    boroughIndex: 0,
    x: -1820,
    z: -420,
    radius: 320,
    desc: 'Wide dual-runway tarmac, control tower, hangars & jump ramps.',
  },
  {
    id: 'lm-stadium',
    name: 'Redline Municipal Stadium',
    kind: 'stadium',
    boroughIndex: 1,
    x: 1540,
    z: -280,
    radius: 240,
    desc: 'Colossal East Mid-Town floodlit bowl with perimeter drift plaza & pursuit breakers.',
  },
  {
    id: 'lm-college',
    name: 'Port Vance University',
    kind: 'college',
    boroughIndex: 3,
    x: -1540,
    z: -1680,
    radius: 230,
    desc: 'Brick gothic quad, clocktower courtyard & Crestline foothills switchbacks.',
  },
  {
    id: 'lm-tower',
    name: 'Harbor Broadcast Tower',
    kind: 'tower',
    boroughIndex: 2,
    x: FINAL_TOWER_POS.x,
    z: FINAL_TOWER_POS.z,
    radius: 130,
    desc: 'North Glasswall signal spire & final extraction point under Heat 6.',
  },
];

// Original 24-car progression lineup across 9 fictional manufacturers (Valken RS-3 Hatch -> Stolen Valken M-46 GTR)
export const CARS: CarSpec[] = [
  { id: 'valken-rs3', name: 'Valken RS-3 Hatch', manufacturer: 'Valken', tierClass: 'Street', silhouette: 'compact', engineType: 'i4', color: 0x2c5bd6, mv: 74, ac: 1.04, hd: 1.06, price: 0, bodyScale: [1.96, 0.75, 4.18], spoiler: false },
  { id: 'borealis-b4', name: 'Borealis B4 Rally', manufacturer: 'Borealis', tierClass: 'Street', silhouette: 'coupe', engineType: 'flat4', color: 0x1b45d4, mv: 77, ac: 1.24, hd: 1.24, price: 6000, bodyScale: [1.98, 0.68, 4.35], spoiler: true },
  { id: 'kurogane-kr2', name: 'Kurogane KR-2 Type-S', manufacturer: 'Kurogane', tierClass: 'Street', silhouette: 'compact', engineType: 'i4_turbo', color: 0x1fa86b, mv: 80, ac: 1.20, hd: 1.28, price: 9500, unlockRival: 0, bodyScale: [1.94, 0.73, 4.16], spoiler: true },
  { id: 'ironbound-stallion', name: 'Ironbound Stallion 500', manufacturer: 'Ironbound', tierClass: 'Muscle', silhouette: 'muscle', engineType: 'v8_muscle', color: 0x222228, mv: 85, ac: 0.98, hd: 0.92, price: 15000, bodyScale: [2.14, 0.76, 4.72], spoiler: true },
  { id: 'tarmac-apex8', name: 'Tarmac Apex-8 Rotary', manufacturer: 'Tarmac', tierClass: 'Tuner', silhouette: 'coupe', engineType: 'rotary', color: 0xe8c441, mv: 84, ac: 1.18, hd: 1.25, price: 18000, unlockRival: 1, bodyScale: [2.00, 0.65, 4.40], spoiler: true },
  { id: 'kurogane-kyu4', name: 'Kurogane Kyu-4 Twin', manufacturer: 'Kurogane', tierClass: 'Tuner', silhouette: 'coupe', engineType: 'i6', color: 0xff7a1a, mv: 88, ac: 1.26, hd: 1.32, price: 22000, unlockRival: 2, bodyScale: [2.00, 0.64, 4.48], spoiler: true },
  { id: 'ironbound-brute', name: 'Ironbound Brute R/S', manufacturer: 'Ironbound', tierClass: 'Muscle', silhouette: 'muscle', engineType: 'v8_muscle', color: 0xa84b20, mv: 91, ac: 1.16, hd: 1.04, price: 26000, unlockRival: 3, bodyScale: [2.18, 0.78, 4.78], spoiler: true },
  { id: 'tarmac-lance9', name: 'Tarmac IX Rallyspec', manufacturer: 'Tarmac', tierClass: 'Sport', silhouette: 'coupe', engineType: 'i4_turbo', color: 0x7a2fd1, mv: 94, ac: 1.24, hd: 1.28, price: 32000, unlockRival: 4, bodyScale: [2.00, 0.67, 4.44], spoiler: true },
  { id: 'kurogane-suprano', name: 'Kurogane MK-4 Twin', manufacturer: 'Kurogane', tierClass: 'Sport', silhouette: 'coupe', engineType: 'i6', color: 0xff3b1f, mv: 98, ac: 1.25, hd: 1.22, price: 38000, unlockRival: 5, bodyScale: [2.04, 0.62, 4.48], spoiler: true },
  { id: 'ironbound-sting', name: 'Ironbound Sting C6', manufacturer: 'Ironbound', tierClass: 'Sport', silhouette: 'exotic', engineType: 'v8', color: 0x9aa3b8, mv: 103, ac: 1.24, hd: 1.26, price: 45000, unlockRival: 6, bodyScale: [2.06, 0.60, 4.50], spoiler: true },
  { id: 'stahlwerk-97t', name: 'Stahlwerk 97 Turbo', manufacturer: 'Stahlwerk', tierClass: 'Exotic', silhouette: 'exotic', engineType: 'flat6', color: 0xff5ad1, mv: 107, ac: 1.32, hd: 1.34, price: 54000, unlockRival: 7, bodyScale: [2.04, 0.59, 4.46], spoiler: true },
  { id: 'solstice-dbv', name: 'Solstice Sovereign V12', manufacturer: 'Solstice', tierClass: 'Exotic', silhouette: 'gt', engineType: 'v12', color: 0xf2f2f2, mv: 110, ac: 1.32, hd: 1.32, price: 64000, unlockRival: 8, bodyScale: [2.08, 0.61, 4.56], spoiler: true },
  { id: 'valken-v10r', name: 'Valken V10-R', manufacturer: 'Valken', tierClass: 'Super', silhouette: 'exotic', engineType: 'v10', color: 0x3a7bff, mv: 114, ac: 1.36, hd: 1.36, price: 75000, unlockRival: 9, bodyScale: [2.08, 0.59, 4.46], spoiler: true },
  { id: 'aegis-tempesta', name: 'Aegis Tempesta LP', manufacturer: 'Aegis', tierClass: 'Super', silhouette: 'hyper', engineType: 'v10', color: 0x2fd1c4, mv: 118, ac: 1.39, hd: 1.38, price: 88000, unlockRival: 10, bodyScale: [2.10, 0.56, 4.56], spoiler: true },
  { id: 'ironbound-fang', name: 'Ironbound Fang V10', manufacturer: 'Ironbound', tierClass: 'Super', silhouette: 'gt', engineType: 'v10', color: 0x16161d, mv: 121, ac: 1.38, hd: 1.34, price: 102000, unlockRival: 11, bodyScale: [2.12, 0.58, 4.58], spoiler: true },
  { id: 'solstice-720x', name: 'Solstice 720-X', manufacturer: 'Solstice', tierClass: 'Hyper', silhouette: 'hyper', engineType: 'v8_super', color: 0xb0192e, mv: 124, ac: 1.44, hd: 1.42, price: 118000, unlockRival: 12, bodyScale: [2.12, 0.56, 4.62], spoiler: true },
  { id: 'stahlwerk-gtz', name: 'Stahlwerk Apex GT-Z', manufacturer: 'Stahlwerk', tierClass: 'Hyper', silhouette: 'hyper', engineType: 'v10', color: 0x0e1118, mv: 127, ac: 1.46, hd: 1.44, price: 140000, unlockRival: 13, bodyScale: [2.14, 0.57, 4.64], spoiler: true },
  { id: 'valken-gtr46', name: 'Valken M-46 GTR', manufacturer: 'Valken', tierClass: 'Hyper', silhouette: 'gt', engineType: 'v8_super', color: 0xd9dde6, mv: 132, ac: 1.50, hd: 1.50, price: 185000, unlockRival: 14, bodyScale: [2.14, 0.62, 4.66], spoiler: true },
  { id: 'tarmac-is30', name: 'Tarmac IS-30', manufacturer: 'Tarmac', tierClass: 'Street', silhouette: 'sedan', engineType: 'i6', color: 0xb8bec9, mv: 81, ac: 1.15, hd: 1.20, price: 28000, unlockRival: 1, bodyScale: [2.00, 0.68, 4.44], spoiler: false },
  { id: 'valken-tt32', name: 'Valken TT-32 Quattro', manufacturer: 'Valken', tierClass: 'Tuner', silhouette: 'coupe', engineType: 'v6', color: 0x3b82f6, mv: 86, ac: 1.22, hd: 1.30, price: 34000, unlockRival: 2, bodyScale: [1.98, 0.64, 4.24], spoiler: true },
  { id: 'solstice-elara', name: 'Solstice Elara Track', manufacturer: 'Solstice', tierClass: 'Sport', silhouette: 'exotic', engineType: 'i4_turbo', color: 0xd8b42a, mv: 96, ac: 1.30, hd: 1.44, price: 48000, unlockRival: 4, bodyScale: [1.94, 0.54, 4.02], spoiler: true },
  { id: 'ironbound-gtx', name: 'Ironbound GTX-6', manufacturer: 'Ironbound', tierClass: 'Muscle', silhouette: 'muscle', engineType: 'v8_muscle', color: 0xa61c28, mv: 95, ac: 1.24, hd: 1.12, price: 42000, unlockRival: 5, bodyScale: [2.12, 0.72, 4.70], spoiler: true },
  { id: 'stahlwerk-c50', name: 'Stahlwerk C-500 Coupé', manufacturer: 'Stahlwerk', tierClass: 'Exotic', silhouette: 'gt', engineType: 'v8', color: 0x8d99ae, mv: 105, ac: 1.28, hd: 1.26, price: 58000, unlockRival: 7, bodyScale: [2.06, 0.63, 4.58], spoiler: true },
  { id: 'veloce-gt400', name: 'Veloce GT-400', manufacturer: 'Veloce', tierClass: 'Hyper', silhouette: 'hyper', engineType: 'v8_super', color: 0x1d4ed8, mv: 128, ac: 1.44, hd: 1.40, price: 155000, unlockRival: 13, bodyScale: [2.16, 0.54, 4.62], spoiler: false },
  // 14 additional player-drivable vehicles appended at indices 24..37 (5 free starters, 4 cash-only $4k-$14k, 5 mid/upper progression)
  { id: 'kurogane-khatch', name: 'Kurogane K-Hatch RS', manufacturer: 'Kurogane', tierClass: 'Street', silhouette: 'hatch', engineType: 'i4', color: 0xd83f3a, mv: 72, ac: 1.10, hd: 1.24, price: 0, bodyScale: [1.90, 0.72, 4.06], spoiler: false },
  { id: 'valken-volte', name: 'Valken Volt-E City', manufacturer: 'Valken', tierClass: 'Street', silhouette: 'compact', engineType: 'electric', color: 0x2fd1c4, mv: 71, ac: 1.30, hd: 1.12, price: 0, bodyScale: [1.90, 0.74, 4.18], spoiler: false },
  { id: 'borealis-strada', name: 'Borealis Strada Estate', manufacturer: 'Borealis', tierClass: 'Street', silhouette: 'hatch', engineType: 'flat4', color: 0x3f7d62, mv: 77, ac: 1.08, hd: 1.10, price: 0, bodyScale: [1.96, 0.75, 4.64], spoiler: false },
  { id: 'tarmac-keir', name: 'Tarmac Kei-R Pocket', manufacturer: 'Tarmac', tierClass: 'Street', silhouette: 'compact', engineType: 'i4_turbo', color: 0xd7b44a, mv: 70, ac: 1.18, hd: 1.28, price: 0, bodyScale: [1.78, 0.82, 3.72], spoiler: false },
  { id: 'ironbound-rancher', name: 'Ironbound Rancher 150D', manufacturer: 'Ironbound', tierClass: 'Street', silhouette: 'pickup', engineType: 'city_bus', color: 0x334155, mv: 75, ac: 1.16, hd: 0.96, price: 0, bodyScale: [2.08, 0.88, 4.86], spoiler: false },
  { id: 'borealis-nordic-suv', name: 'Borealis Nordkapp SUV', manufacturer: 'Borealis', tierClass: 'Street', silhouette: 'suv', engineType: 'i4_turbo', color: 0x64748b, mv: 79, ac: 1.16, hd: 1.08, price: 4500, bodyScale: [2.04, 0.86, 4.52], spoiler: false },
  { id: 'ironbound-kodiak', name: 'Ironbound Kodiak 4x4', manufacturer: 'Ironbound', tierClass: 'Muscle', silhouette: 'pickup', engineType: 'diesel_truck', color: 0x7f1d1d, mv: 83, ac: 1.22, hd: 0.98, price: 7500, bodyScale: [2.20, 0.96, 5.16], spoiler: false },
  { id: 'tarmac-fastback', name: 'Tarmac Sabre Fastback', manufacturer: 'Tarmac', tierClass: 'Tuner', silhouette: 'coupe', engineType: 'v6', color: 0xb91c1c, mv: 86, ac: 1.20, hd: 1.22, price: 10500, bodyScale: [1.98, 0.66, 4.42], spoiler: true },
  { id: 'kurogane-tuner', name: 'Kurogane Shiden GT', manufacturer: 'Kurogane', tierClass: 'Tuner', silhouette: 'coupe', engineType: 'rotary', color: 0x2563eb, mv: 89, ac: 1.25, hd: 1.30, price: 13500, bodyScale: [1.96, 0.65, 4.34], spoiler: true },
  { id: 'ironbound-renegade', name: 'Ironbound Renegade 440', manufacturer: 'Ironbound', tierClass: 'Muscle', silhouette: 'muscle', engineType: 'v8_muscle', color: 0xd97706, mv: 93, ac: 1.22, hd: 1.06, price: 24000, bodyScale: [2.12, 0.74, 4.68], spoiler: true },
  { id: 'stahlwerk-exec', name: 'Stahlwerk E-420', manufacturer: 'Stahlwerk', tierClass: 'Sport', silhouette: 'sedan', engineType: 'i6', color: 0x1c202a, mv: 97, ac: 1.25, hd: 1.22, price: 36000, bodyScale: [2.02, 0.73, 4.72], spoiler: false },
  { id: 'solstice-roadster', name: 'Solstice Aurelia Roadster', manufacturer: 'Solstice', tierClass: 'Exotic', silhouette: 'exotic', engineType: 'flat6', color: 0xe11d48, mv: 106, ac: 1.32, hd: 1.38, price: 52000, bodyScale: [1.98, 0.60, 4.28], spoiler: false },
  { id: 'aegis-sovereign-sedan', name: 'Aegis Imperial V12', manufacturer: 'Aegis', tierClass: 'Exotic', silhouette: 'sedan', engineType: 'v12', color: 0x12141a, mv: 113, ac: 1.34, hd: 1.24, price: 78000, unlockRival: 8, bodyScale: [2.08, 0.74, 4.92], spoiler: false },
  { id: 'veloce-notte', name: 'Veloce Mezzanotte V10', manufacturer: 'Veloce', tierClass: 'Hyper', silhouette: 'hyper', engineType: 'v10', color: 0xdc2626, mv: 126, ac: 1.45, hd: 1.42, price: 148000, unlockRival: 12, bodyScale: [2.08, 0.56, 4.52], spoiler: true },
];

// 21 Civilian traffic models with district & time-of-day spawn weighting
export const CIVILIAN_SPECS: CivilianVehicleSpec[] = [
  { id: 'compact_hatch', label: 'Compact Hatch', category: 'compact', silhouette: 'compact', engineType: 'i4', bodyScale: [1.88, 0.72, 4.05], mass: 1.0, baseSpeed: 16, colors: [0x8a8f9c, 0x3a6bc4, 0xd83f3a, 0xe2e4e9], dayWeight: 1.4, nightWeight: 1.0, industrialWeight: 1.0, downtownWeight: 1.4 },
  { id: 'kei_box', label: 'Kei Micro-Box', category: 'compact', silhouette: 'compact', engineType: 'i4', bodyScale: [1.74, 0.84, 3.65], mass: 0.85, baseSpeed: 14, colors: [0xf1f3f5, 0x94a3b8, 0x5ea385, 0xd7b44a], dayWeight: 1.3, nightWeight: 0.7, industrialWeight: 1.0, downtownWeight: 1.3 },
  { id: 'ev_commuter', label: 'EV City Commuter', category: 'compact', silhouette: 'compact', engineType: 'electric', bodyScale: [1.9, 0.74, 4.18], mass: 1.05, baseSpeed: 17, colors: [0x64b5f6, 0xe8ecf2, 0x2fd1c4, 0x3b4252], dayWeight: 1.2, nightWeight: 1.1, industrialWeight: 0.6, downtownWeight: 1.6 },
  { id: 'eco_sedan', label: 'Eco Sedan', category: 'sedan', silhouette: 'sedan', engineType: 'i4', bodyScale: [1.94, 0.74, 4.46], mass: 1.1, baseSpeed: 16, colors: [0x9aa3b4, 0x34495e, 0xc9c9c9, 0x7f3a3a], dayWeight: 1.6, nightWeight: 1.2, industrialWeight: 1.1, downtownWeight: 1.4 },
  { id: 'exec_sedan', label: 'Executive Sedan', category: 'sedan', silhouette: 'sedan', engineType: 'v6', bodyScale: [2.02, 0.73, 4.72], mass: 1.25, baseSpeed: 18, colors: [0x1c202a, 0x3d4452, 0xd1d6e0, 0x203554], dayWeight: 1.2, nightWeight: 1.3, industrialWeight: 0.5, downtownWeight: 1.7 },
  { id: 'luxury_saloon', label: 'Luxury Saloon', category: 'sedan', silhouette: 'sedan', engineType: 'v8', bodyScale: [2.08, 0.74, 4.92], mass: 1.35, baseSpeed: 19, colors: [0x12141a, 0x4b5563, 0xe5e7eb], dayWeight: 0.8, nightWeight: 1.2, industrialWeight: 0.3, downtownWeight: 1.6 },
  { id: 'wagon_tourer', label: 'Estate Tourer', category: 'sedan', silhouette: 'hatch', engineType: 'i4_turbo', bodyScale: [1.96, 0.76, 4.66], mass: 1.2, baseSpeed: 16, colors: [0x3f7d62, 0x475569, 0xa16207, 0xd4d4d8], dayWeight: 1.2, nightWeight: 0.8, industrialWeight: 0.9, downtownWeight: 1.0 },
  { id: 'fastback_coupe', label: 'Fastback Coupé', category: 'coupe', silhouette: 'coupe', engineType: 'v6', bodyScale: [1.98, 0.66, 4.42], mass: 1.05, baseSpeed: 20, colors: [0xb91c1c, 0x1d4ed8, 0xeab308, 0x27272a], dayWeight: 0.9, nightWeight: 1.3, industrialWeight: 0.6, downtownWeight: 1.2 },
  { id: 'street_tuner', label: 'Street Tuner Coupé', category: 'coupe', silhouette: 'coupe', engineType: 'i4_turbo', bodyScale: [1.96, 0.65, 4.34], mass: 1.0, baseSpeed: 21, colors: [0xff7a1a, 0x2563eb, 0x16a34a, 0xf8fafc], dayWeight: 0.6, nightWeight: 1.4, industrialWeight: 0.8, downtownWeight: 1.1 },
  { id: 'muscle_coupe', label: 'Classic Muscle Coupé', category: 'muscle', silhouette: 'muscle', engineType: 'v8_muscle', bodyScale: [2.12, 0.74, 4.68], mass: 1.3, baseSpeed: 19, colors: [0x991b1b, 0x18181b, 0xd97706, 0x1e3a8a], dayWeight: 0.7, nightWeight: 1.1, industrialWeight: 1.0, downtownWeight: 0.9 },
  { id: 'roadster_cab', label: 'Touring Roadster', category: 'coupe', silhouette: 'exotic', engineType: 'flat6', bodyScale: [1.96, 0.60, 4.28], mass: 0.95, baseSpeed: 20, colors: [0xe11d48, 0xf4f4f5, 0x0284c7], dayWeight: 0.7, nightWeight: 1.0, industrialWeight: 0.3, downtownWeight: 1.4 },
  { id: 'crossover_suv', label: 'Urban Crossover', category: 'suv', silhouette: 'suv', engineType: 'i4_turbo', bodyScale: [2.04, 0.86, 4.52], mass: 1.35, baseSpeed: 16, colors: [0x64748b, 0xe2e8f0, 0x1e293b, 0x7c2d12], dayWeight: 1.5, nightWeight: 1.0, industrialWeight: 0.9, downtownWeight: 1.3 },
  { id: 'family_suv', label: 'Full-Size SUV', category: 'suv', silhouette: 'suv', engineType: 'v8', bodyScale: [2.16, 0.96, 4.94], mass: 1.65, baseSpeed: 15, colors: [0x111827, 0x4b5563, 0xd1d5db, 0x14532d], dayWeight: 1.3, nightWeight: 1.0, industrialWeight: 0.8, downtownWeight: 1.2 },
  { id: 'pickup_light', label: 'Utility Pickup', category: 'pickup', silhouette: 'pickup', engineType: 'v6', bodyScale: [2.08, 0.88, 4.86], mass: 1.5, baseSpeed: 15, colors: [0x334155, 0xb91c1c, 0xd4d4d8, 0x92400e], dayWeight: 1.3, nightWeight: 0.6, industrialWeight: 1.7, downtownWeight: 0.6 },
  { id: 'pickup_4x4', label: 'Heavy Crew 4x4', category: 'pickup', silhouette: 'pickup', engineType: 'v8_muscle', bodyScale: [2.20, 0.98, 5.20], mass: 1.85, baseSpeed: 15, colors: [0x1f2937, 0x7f1d1d, 0x1e40af, 0xf3f4f6], dayWeight: 1.1, nightWeight: 0.7, industrialWeight: 1.6, downtownWeight: 0.5 },
  { id: 'city_taxi', label: 'City Yellow Cab', category: 'taxi', silhouette: 'sedan', engineType: 'i4', bodyScale: [1.96, 0.75, 4.50], mass: 1.15, baseSpeed: 17, colors: [0xf5b700, 0xfbbf24], hasRoofBeacon: true, dayWeight: 1.4, nightWeight: 1.8, industrialWeight: 0.5, downtownWeight: 2.2 },
  { id: 'sprinter_van', label: 'Courier Sprinter Van', category: 'van', silhouette: 'van', engineType: 'diesel_truck', bodyScale: [2.12, 1.18, 5.35], mass: 1.9, baseSpeed: 14, colors: [0xe5e7eb, 0x1d4ed8, 0x374151], dayWeight: 1.6, nightWeight: 0.5, industrialWeight: 2.0, downtownWeight: 1.0 },
  { id: 'box_truck', label: 'Box Freight Truck', category: 'truck', silhouette: 'truck', engineType: 'diesel_truck', bodyScale: [2.38, 1.48, 6.80], mass: 2.9, baseSpeed: 12, colors: [0xd4d8e0, 0xb45309, 0x475569], hasCargoBox: true, dayWeight: 1.5, nightWeight: 0.35, industrialWeight: 2.6, downtownWeight: 0.4 },
  { id: 'tanker_truck', label: 'Industrial Hauler', category: 'truck', silhouette: 'truck', engineType: 'diesel_truck', bodyScale: [2.42, 1.46, 7.10], mass: 3.1, baseSpeed: 11.5, colors: [0x94a3b8, 0x7c2d12, 0x334155], hasCargoBox: true, dayWeight: 1.1, nightWeight: 0.3, industrialWeight: 2.5, downtownWeight: 0.25 },
  { id: 'city_bus', label: 'Metro Transit Bus', category: 'bus', silhouette: 'bus', engineType: 'city_bus', bodyScale: [2.44, 1.52, 8.20], mass: 3.4, baseSpeed: 12.5, colors: [0x1e40af, 0x0f766e, 0xe2e8f0], isBus: true, dayWeight: 1.2, nightWeight: 0.55, industrialWeight: 0.8, downtownWeight: 1.8 },
  { id: 'super_exotic', label: 'Midnight Exotic Coupé', category: 'exotic', silhouette: 'hyper', engineType: 'v10', bodyScale: [2.08, 0.56, 4.52], mass: 1.05, baseSpeed: 23, colors: [0xdc2626, 0x2563eb, 0xfacc15, 0x18181b], dayWeight: 0.25, nightWeight: 0.9, industrialWeight: 0.1, downtownWeight: 1.2 },
];

export interface CopVariantSpec {
  variant: CopVariant;
  label: string;
  engineType: EngineSoundType;
  silhouette: CarSilhouette | 'suv' | 'van';
  bodyScale: [number, number, number];
  mass: number;
  baseHp: number;
  baseColor: number;
  spoiler: boolean;
}

export const COP_VARIANT_SPECS: Record<CopVariant, CopVariantSpec> = {
  civic: {
    variant: 'civic',
    label: 'PVPD Patrol Cruiser',
    engineType: 'v8',
    silhouette: 'sedan',
    bodyScale: [2.0, 0.68, 4.44],
    mass: 1.35,
    baseHp: 100,
    baseColor: 0x14171f,
    spoiler: false,
  },
  interceptor: {
    variant: 'interceptor',
    label: 'Highway Interceptor',
    engineType: 'v8_super',
    silhouette: 'gt',
    bodyScale: [2.04, 0.64, 4.5],
    mass: 1.4,
    baseHp: 140,
    baseColor: 0x1a2639,
    spoiler: true,
  },
  state: {
    variant: 'state',
    label: 'Undercover Muscle',
    engineType: 'v8_muscle',
    silhouette: 'muscle',
    bodyScale: [2.08, 0.7, 4.62],
    mass: 1.55,
    baseHp: 180,
    baseColor: 0x262b38,
    spoiler: true,
  },
  federal: {
    variant: 'federal',
    label: 'Federal Pursuit Exotic',
    engineType: 'v10',
    silhouette: 'exotic',
    bodyScale: [2.06, 0.6, 4.5],
    mass: 1.45,
    baseHp: 260,
    baseColor: 0xf2f4f8,
    spoiler: true,
  },
  cross: {
    variant: 'cross',
    label: 'Sgt. Cross SRU Widebody',
    engineType: 'v8_super',
    silhouette: 'exotic',
    bodyScale: [2.1, 0.59, 4.54],
    mass: 1.65,
    baseHp: 420,
    baseColor: 0x0b0d12,
    spoiler: true,
  },
  rhino: {
    variant: 'rhino',
    label: 'Heavy Rhino Ram SUV',
    engineType: 'diesel_truck',
    silhouette: 'suv',
    bodyScale: [2.36, 0.92, 4.9],
    mass: 2.6,
    baseHp: 310,
    baseColor: 0x161922,
    spoiler: false,
  },
  swat: {
    variant: 'swat',
    label: 'SRU Tactical Enforcer Van',
    engineType: 'diesel_truck',
    silhouette: 'van',
    bodyScale: [2.32, 1.24, 5.45],
    mass: 2.9,
    baseHp: 380,
    baseColor: 0x11151e,
    spoiler: false,
  },
};

export const PAINT_SWATCHES = [
  0xd8322a,
  0x2c5bd6,
  0xe8c441,
  0x1fa86b,
  0x7a2fd1,
  0xff7a1a,
  0xf2f2f2,
  0x151519,
  0xff5ad1,
  0x2fd1c4,
] as const;

export const QUICK_PAINT_SWATCHES: ReadonlyArray<{ name: string; hex: number }> = [
  { name: 'Crimson', hex: 0xd8322a },
  { name: 'Cobalt', hex: 0x2c5bd6 },
  { name: 'Valken Orange', hex: 0xff7a1a },
  { name: 'Emerald', hex: 0x1fa86b },
  { name: 'Pearl White', hex: 0xf2f4f8 },
  { name: 'Obsidian', hex: 0x15161c },
] as const;

export interface PaintFinishSpec {
  id: PaintFinish;
  label: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  iridescence: number;
  iridescenceIOR: number;
  iridescenceThicknessRange: [number, number];
  envMapIntensity: number;
}

export const PAINT_FINISH_SPECS: Record<PaintFinish, PaintFinishSpec> = {
  gloss: {
    id: 'gloss',
    label: 'Gloss',
    metalness: 0.24,
    roughness: 0.22,
    clearcoat: 0.92,
    clearcoatRoughness: 0.12,
    iridescence: 0.0,
    iridescenceIOR: 1.3,
    iridescenceThicknessRange: [100, 400],
    envMapIntensity: 1.0,
  },
  matte: {
    id: 'matte',
    label: 'Matte',
    metalness: 0.06,
    roughness: 0.84,
    clearcoat: 0.0,
    clearcoatRoughness: 0.9,
    iridescence: 0.0,
    iridescenceIOR: 1.3,
    iridescenceThicknessRange: [100, 400],
    envMapIntensity: 0.55,
  },
  metallic: {
    id: 'metallic',
    label: 'Metallic',
    metalness: 0.82,
    roughness: 0.28,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18,
    iridescence: 0.0,
    iridescenceIOR: 1.3,
    iridescenceThicknessRange: [100, 400],
    envMapIntensity: 1.25,
  },
  pearlescent: {
    id: 'pearlescent',
    label: 'Pearlescent',
    metalness: 0.45,
    roughness: 0.2,
    clearcoat: 0.95,
    clearcoatRoughness: 0.1,
    iridescence: 0.95,
    iridescenceIOR: 1.48,
    iridescenceThicknessRange: [180, 520],
    envMapIntensity: 1.25,
  },
  chrome: {
    id: 'chrome',
    label: 'Chrome',
    metalness: 0.98,
    roughness: 0.07,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    iridescence: 0.0,
    iridescenceIOR: 1.3,
    iridescenceThicknessRange: [100, 400],
    envMapIntensity: 1.6,
  },
};

export const PAINT_FINISH_ORDER: readonly PaintFinish[] = [
  'gloss',
  'matte',
  'metallic',
  'pearlescent',
  'chrome',
] as const;

export const RIM_SIZE_OPTIONS: readonly RimSizeInches[] = [17, 18, 19, 20] as const;

export interface PhotoFilterSpec {
  id: PhotoFilterPreset;
  label: string;
  saturation: number;
  contrast: number;
  warmth: number;
  vignette: number;
}

export const PHOTO_FILTER_PRESETS: Record<PhotoFilterPreset, PhotoFilterSpec> = {
  none: { id: 'none', label: 'Natural', saturation: 1.0, contrast: 1.0, warmth: 0, vignette: 0.2 },
  noir: { id: 'noir', label: 'Noir', saturation: 0.1, contrast: 1.32, warmth: -0.1, vignette: 0.55 },
  sunset: { id: 'sunset', label: 'Golden Hour', saturation: 1.24, contrast: 1.08, warmth: 0.45, vignette: 0.35 },
  cyber: { id: 'cyber', label: 'Cyber', saturation: 1.38, contrast: 1.2, warmth: -0.45, vignette: 0.4 },
  vintage: { id: 'vintage', label: '35mm Film', saturation: 0.85, contrast: 1.12, warmth: 0.3, vignette: 0.48 },
};

export const UNDERGLOW_SWATCHES = [
  0x000000,
  0x7fe6ff,
  0xff3b9a,
  0x7cff6b,
  0xffb347,
] as const;

export const WHEEL_STYLES: WheelStyle[] = [
  { name: 'Stealth 5-Spoke', color: 0x15151a, scale: 1.0 },
  { name: 'Mesh Alloy Pro', color: 0xc9ccd6, scale: 1.08 },
  { name: 'Deep-Lip Forged', color: 0xd4af37, scale: 1.15 },
  { name: 'Split-Track 6', color: 0xd8322a, scale: 1.12 },
  { name: 'Aero Turbine', color: 0xf2f2f2, scale: 1.18 },
  { name: 'Forged Monoblock', color: 0x3a7bff, scale: 1.16 },
];

export const RIM_COLORS = [
  { name: 'Obsidian', hex: 0x15151a },
  { name: 'Brushed Alloy', hex: 0xc9ccd6 },
  { name: 'Championship Gold', hex: 0xd4af37 },
  { name: 'Redline Anodized', hex: 0xd8322a },
  { name: 'Electric Blue', hex: 0x3a7bff },
  { name: 'Championship White', hex: 0xf2f2f2 },
] as const;

export const BODY_KITS = ['Stock Trim', 'Street Lip', 'Widebody Fender', 'GT Track Aero'] as const;
export const SPOILER_STYLES = ['Clean Deck', 'Ducktail Lip', 'Street Wing', 'GT Swan-Neck'] as const;
export const HOOD_STYLES = ['Standard Hood', 'Twin Scoop', 'Carbon Vented Cowl'] as const;
export const ROOF_SCOOPS = ['Clean Roof', 'Rally Intake', 'Twin GT Scoop'] as const;
export const WINDOW_TINTS = ['Clear Glass', 'Light Smoke', 'Midnight Black', 'Solar Gold'] as const;
export const VINYL_STYLES = ['Solid Finish', 'Twin Center Stripes', 'Valken Works Tri-Tone', 'Two-Tone Split', 'Carbon Aero Top', 'Apex Checkers'] as const;
export const DECAL_STYLES = ['Clean Doors', 'Sponsor Stack', 'Number Plate #01', 'Outlaw Crest'] as const;
export const GAUGE_STYLES = ['Analog Amber', 'Cyber Cyan', 'Carbon Track', 'Sovereign Gold'] as const;

export const UPGRADE_NAMES = ['Engine', 'Turbo', 'Tires', 'Nitro'] as const;
export const PART_TIER_NAMES = ['Stock', 'Street', 'Sport', 'Pro', 'Super', 'Ultimate'] as const;
export const UPGRADE_COSTS = [600, 1400, 2800, 5200, 8800] as const;

export const PROLOGUE_SCENES: PrologueScene[] = [
  {
    id: 0,
    chapter: 'PROLOGUE · SCENE 01',
    speaker: 'RADIO DISPATCH',
    location: 'Rustwater Docks · Pier 4',
    line: 'Five minutes before midnight, Port Vance belonged to your Valken M-46 GTR.',
    subtext: 'You put three car lengths on Sovereign in the rain — until the oil line blew across the finish gantry.',
    accentColor: '#ff7a1a',
  },
  {
    id: 1,
    chapter: 'PROLOGUE · SCENE 02',
    speaker: 'SOVEREIGN (#1)',
    location: 'Rustwater Overpass',
    line: '"Clean M-46. Shame about the sabotage — someone should have checked the braided oil line."',
    subtext: 'Sovereign pockets your pink slip while fourteen Blacklist crews block every exit ramp.',
    accentColor: '#d4af37',
  },
  {
    id: 2,
    chapter: 'PROLOGUE · SCENE 03',
    speaker: 'SGT. CROSS · PVPD SRU',
    location: 'Downtown Booking Lockup',
    line: '"No plate, no bond, three months in county. And when you walk out, my Street Racing Unit will be waiting."',
    subtext: 'Cross impounds your parts locker and flags every patrol cruiser in Port Vance on your plate.',
    accentColor: '#ff2a3d',
  },
  {
    id: 3,
    chapter: 'PROLOGUE · SCENE 04',
    speaker: 'MAYA · SAFEHOUSE MECHANIC',
    location: 'Rustwater Safehouse #1',
    line: '"Found a clean Valken RS-3 Hatch at auction and cleared your markers. It is not the M-46 GTR — yet."',
    subtext: 'Cross locked the outer bridges & skyways behind Blacklist checkpoints. Take back Port Vance one borough at a time.',
    accentColor: '#7fe6ff',
  },
  {
    id: 4,
    chapter: 'PROLOGUE · SCENE 05',
    speaker: 'STREET BRIEFING',
    location: 'Port Vance Underground',
    line: 'Win events, rack up pursuit bounty, hit milestones, and defeat all 15 Blacklist rivals.',
    subtext: 'Defeating Captains (#12 Scrap, #8 Mirage, #5 Valkyrie) unlocks Mid-Town, Glasswall, and Crestline.',
    accentColor: '#ffd08a',
  },
  {
    id: 5,
    chapter: 'PROLOGUE · SCENE 06',
    speaker: 'FINAL DIRECTIVE',
    location: 'Rustwater Ignition',
    line: 'When Sovereign falls, cross the Harbor Bridge under Heat 6 to reach the Broadcast Tower.',
    subtext: 'Keys in the ignition. Reclaim your Valken M-46 GTR.',
    accentColor: '#ff7a1a',
  },
];

// Original Synthesized Soundtrack (25 original procedural compositions across Safehouse & 4 Districts)
export const SAFEHOUSE_TRACKS: MusicTrackSpec[] = [
  { artist: 'Sub-Zero Unit', title: 'Low-End Ignition', bpm: 96, bassNotes: [55, 55, 0, 65.4, 55, 73.4, 0, 49], leadNotes: [220, 0, 261.6, 0, 293.7, 261.6, 220, 196], wave: 'triangle', accentFilter: 440 },
  { artist: 'Kilo & Static', title: 'Bay Four Torque', bpm: 102, bassNotes: [49, 0, 49, 65.4, 49, 0, 73.4, 65.4], leadNotes: [196, 246.9, 0, 293.7, 246.9, 0, 220, 196], wave: 'square', accentFilter: 520 },
  { artist: 'Nero Beats', title: 'Chrome Valve', bpm: 112, bassNotes: [55, 55, 55, 0, 73.4, 55, 65.4, 0], leadNotes: [220, 261.6, 220, 329.6, 293.7, 261.6, 220, 196], wave: 'sawtooth', accentFilter: 480 },
  { artist: 'Velvet Wrench', title: 'Midnight Ratchet', bpm: 124, bassNotes: [65.4, 0, 65.4, 77.8, 65.4, 98, 0, 77.8], leadNotes: [261.6, 311.1, 0, 392, 349.2, 311.1, 261.6, 0], wave: 'triangle', accentFilter: 580 },
  { artist: 'Camberline', title: 'Wet Concrete', bpm: 108, bassNotes: [58.3, 0, 69.3, 58.3, 87.3, 0, 77.8, 69.3], leadNotes: [233.1, 293.7, 349.2, 0, 311.1, 293.7, 233.1, 0], wave: 'triangle', accentFilter: 620 },
];

export const DISTRICT_TRACKS: MusicTrackSpec[][] = [
  // District 1: Rustwater Docks (Industrial Rock & Riff)
  [
    { artist: 'Weldline', title: 'Rustwater Pistons', bpm: 136, bassNotes: [55, 55, 65.4, 55, 73.4, 55, 82.4, 73.4], leadNotes: [110, 0, 130.8, 110, 146.8, 0, 164.8, 146.8], wave: 'sawtooth', accentFilter: 640 },
    { artist: 'Cold Foundry', title: 'Slag & Throttle', bpm: 140, bassNotes: [49, 49, 0, 58.3, 49, 73.4, 65.4, 49], leadNotes: [196, 233.1, 0, 293.7, 261.6, 233.1, 196, 174.6], wave: 'sawtooth', accentFilter: 700 },
    { artist: 'Rivet Circuit', title: 'Dockyard Riot', bpm: 144, bassNotes: [65.4, 65.4, 77.8, 65.4, 98, 87.3, 77.8, 65.4], leadNotes: [261.6, 293.7, 349.2, 0, 392, 349.2, 293.7, 261.6], wave: 'square', accentFilter: 660 },
    { artist: 'Iron Riot', title: 'Pier 4 Overdrive', bpm: 106, bassNotes: [55, 0, 73.4, 82.4, 55, 0, 65.4, 49], leadNotes: [220, 293.7, 329.6, 220, 0, 261.6, 246.9, 220], wave: 'sawtooth', accentFilter: 680 },
    { artist: 'Scrapyard Static', title: 'Steel Cordite', bpm: 138, bassNotes: [61.7, 61.7, 73.4, 61.7, 92.5, 61.7, 82.4, 73.4], leadNotes: [246.9, 311.1, 369.9, 0, 329.6, 311.1, 246.9, 220], wave: 'square', accentFilter: 720 },
  ],
  // District 2: Mid-Town Grid (Underground Hip-Hop & Grime)
  [
    { artist: 'Crosswalk Syndicate', title: 'Gridlock Protocol', bpm: 140, bassNotes: [49, 0, 49, 65.4, 55, 0, 73.4, 49], leadNotes: [293.7, 0, 261.6, 293.7, 329.6, 0, 293.7, 246.9], wave: 'square', accentFilter: 520 },
    { artist: 'Block 14', title: 'Neon Asphalt', bpm: 128, bassNotes: [55, 55, 0, 65.4, 55, 73.4, 0, 55], leadNotes: [220, 261.6, 0, 329.6, 293.7, 261.6, 0, 220], wave: 'triangle', accentFilter: 480 },
    { artist: 'Vance Grime', title: '151 Octane', bpm: 146, bassNotes: [58.3, 0, 58.3, 69.3, 58.3, 87.3, 77.8, 58.3], leadNotes: [349.2, 311.1, 293.7, 233.1, 349.2, 392, 349.2, 311.1], wave: 'square', accentFilter: 580 },
    { artist: 'Shadow Lane', title: 'Stadium Floodlight', bpm: 138, bassNotes: [49, 49, 0, 58.3, 49, 0, 65.4, 58.3], leadNotes: [196, 0, 233.1, 261.6, 293.7, 0, 261.6, 233.1], wave: 'square', accentFilter: 500 },
    { artist: 'Metric King', title: 'Bounty Counter', bpm: 94, bassNotes: [55, 0, 0, 65.4, 55, 0, 49, 0], leadNotes: [220, 0, 246.9, 0, 261.6, 220, 0, 196], wave: 'triangle', accentFilter: 420 },
  ],
  // District 3: Glasswall Financial (High-BPM Drum & Bass / Electro)
  [
    { artist: 'Vector Pulse', title: 'Skyway Velocity', bpm: 174, bassNotes: [65.4, 65.4, 77.8, 65.4, 98, 65.4, 87.3, 77.8], leadNotes: [261.6, 311.1, 392, 311.1, 466.2, 392, 349.2, 311.1], wave: 'sawtooth', accentFilter: 920 },
    { artist: 'Hyperframe', title: 'Halo Express', bpm: 172, bassNotes: [55, 55, 65.4, 55, 82.4, 55, 73.4, 65.4], leadNotes: [220, 261.6, 329.6, 261.6, 392, 329.6, 293.7, 261.6], wave: 'square', accentFilter: 880 },
    { artist: 'Glasswall Telemetry', title: 'Redline Bore', bpm: 142, bassNotes: [58.3, 58.3, 69.3, 58.3, 87.3, 58.3, 77.8, 69.3], leadNotes: [349.2, 392, 466.2, 392, 523.3, 466.2, 392, 349.2], wave: 'sawtooth', accentFilter: 850 },
    { artist: 'Ion Break', title: 'Terminal Slipstream', bpm: 174, bassNotes: [61.7, 61.7, 73.4, 61.7, 92.5, 61.7, 82.4, 73.4], leadNotes: [246.9, 293.7, 369.9, 440, 493.9, 440, 369.9, 293.7], wave: 'sawtooth', accentFilter: 960 },
    { artist: 'Monolith Freq', title: 'Bridge Interceptor', bpm: 120, bassNotes: [49, 49, 0, 49, 55, 49, 0, 58.3], leadNotes: [146.8, 0, 146.8, 174.6, 164.8, 0, 146.8, 130.8], wave: 'sawtooth', accentFilter: 760 },
  ],
  // District 4: Crestline Summit (Dark Synthwave & Phonk)
  [
    { artist: 'Switchback', title: 'Alpine Razor', bpm: 132, bassNotes: [58.3, 58.3, 69.3, 58.3, 87.3, 58.3, 77.8, 69.3], leadNotes: [466.2, 0, 349.2, 466.2, 523.3, 0, 466.2, 392], wave: 'sawtooth', accentFilter: 780 },
    { artist: 'Summit Phonk', title: 'Fogline Drift', bpm: 122, bassNotes: [55, 55, 0, 65.4, 55, 73.4, 65.4, 49], leadNotes: [329.6, 392, 329.6, 261.6, 329.6, 440, 392, 329.6], wave: 'triangle', accentFilter: 640 },
    { artist: 'Nocturne 86', title: 'Headlight Beam', bpm: 91, bassNotes: [55, 55, 65.4, 65.4, 49, 49, 43.6, 43.6], leadNotes: [220, 261.6, 329.6, 261.6, 246.9, 293.7, 220, 196], wave: 'triangle', accentFilter: 540 },
    { artist: 'Crestline Choir', title: 'Clocktower Signal', bpm: 128, bassNotes: [49, 49, 58.3, 49, 73.4, 49, 65.4, 58.3], leadNotes: [293.7, 349.2, 440, 349.2, 466.2, 440, 349.2, 293.7], wave: 'sawtooth', accentFilter: 740 },
    { artist: 'Zero Kelvin', title: 'Midnight Switchback', bpm: 96, bassNotes: [43.6, 0, 55, 43.6, 49, 0, 41.2, 43.6], leadNotes: [174.6, 220, 261.6, 0, 246.9, 220, 196, 174.6], wave: 'triangle', accentFilter: 460 },
  ],
];

export const BLACKLIST: BlacklistRival[] = [
  {
    rank: 15,
    name: 'Latch',
    alias: 'Dockside Courier',
    act: 1,
    borough: 'Rustwater Docks',
    bio: 'Runs midnight container sprints around Rustwater in a tuned front-wheel hot hatch.',
    quote: 'You beat my KR-2 Type-S, you earn a real seat at the docks.',
    signatureCar: 'Kurogane KR-2 Type-S',
    carIndex: 2,
    color: '#1fa86b',
    baseSpeed: 52,
    speedtrapTarget: 168,
    requiredWins: 3,
    requiredMilestones: 0,
    requiredBounty: 0,
    events: ['sprint', 'tollbooth', 'sprint'],
  },
  {
    rank: 14,
    name: 'Vex',
    alias: 'Redlight Punk',
    act: 1,
    borough: 'Rustwater Docks',
    bio: 'Ambushes rookies at airport perimeter junctions and farms low-heat radar traps.',
    quote: 'Keep your mirrors clean or stay off my strip.',
    signatureCar: 'Tarmac Apex-8 Rotary',
    carIndex: 4,
    color: '#e8c441',
    baseSpeed: 56,
    speedtrapTarget: 178,
    requiredWins: 3,
    requiredMilestones: 1,
    requiredBounty: 5000,
    events: ['speedtrap', 'circuit', 'sprint'],
  },
  {
    rank: 13,
    name: 'Kade',
    alias: 'Slide King',
    act: 1,
    borough: 'Rustwater Docks',
    bio: 'Drifts freight yards and Airport hangars sideways in an all-wheel twin-turbo coupé.',
    quote: 'Straight-line speed is cheap. Show me corner exit.',
    signatureCar: 'Kurogane Kyu-4 Twin',
    carIndex: 5,
    color: '#ff7a1a',
    baseSpeed: 60,
    speedtrapTarget: 188,
    requiredWins: 3,
    requiredMilestones: 2,
    requiredBounty: 18000,
    events: ['knockout', 'sprint', 'circuit'],
  },
  {
    rank: 12,
    name: 'Scrap',
    alias: 'Act I Captain',
    act: 1,
    borough: 'Rustwater Docks',
    bio: 'Controls the East Dockland blockade. Drives a twin-charged V8 iron muscle car built for ramming.',
    quote: 'Nobody crosses into Mid-Town without eating steel first.',
    signatureCar: 'Ironbound Brute R/S',
    carIndex: 6,
    color: '#a84b20',
    baseSpeed: 64,
    speedtrapTarget: 198,
    requiredWins: 3,
    requiredMilestones: 3,
    requiredBounty: 40000,
    captainTheme: { artist: 'Foundry Riot', title: 'Steel Blockade', style: 'Heavy Riff Showdown', bpm: 142 },
    events: ['circuit', 'knockout', 'sprint'],
  },
  {
    rank: 11,
    name: 'Mara Quill',
    alias: 'Neon Runner',
    act: 2,
    borough: 'Mid-Town Grid',
    bio: 'Maps every blind alley around Redline Stadium and clears tollbooths seconds before spikes drop.',
    quote: 'Welcome to Mid-Town. Watch the cross-traffic lights.',
    signatureCar: 'Tarmac IX Rallyspec',
    carIndex: 7,
    color: '#7a2fd1',
    baseSpeed: 68,
    speedtrapTarget: 208,
    requiredWins: 3,
    requiredMilestones: 4,
    requiredBounty: 75000,
    events: ['tollbooth', 'circuit', 'sprint'],
  },
  {
    rank: 10,
    name: 'Juno',
    alias: 'Quarter-Mile',
    act: 2,
    borough: 'Mid-Town Grid',
    bio: 'Shift-timing specialist on Mid-Town boulevards with a brutal 6-speed straight-six drag launch.',
    quote: 'Miss one upshift and you are reading my taillights.',
    signatureCar: 'Kurogane MK-4 Twin',
    carIndex: 8,
    color: '#ff3b1f',
    baseSpeed: 72,
    speedtrapTarget: 216,
    requiredWins: 3,
    requiredMilestones: 5,
    requiredBounty: 120000,
    events: ['drag', 'speedtrap', 'sprint'],
  },
  {
    rank: 9,
    name: 'Raze',
    alias: 'Spikebait',
    act: 2,
    borough: 'Mid-Town Grid',
    bio: 'Baits Heat 4 Rhino roadblocks straight into pursuing packs during Lap Knockouts.',
    quote: 'Cops are just moving chicanes.',
    signatureCar: 'Ironbound Sting C6',
    carIndex: 9,
    color: '#9aa3b8',
    baseSpeed: 75,
    speedtrapTarget: 224,
    requiredWins: 3,
    requiredMilestones: 6,
    requiredBounty: 185000,
    events: ['knockout', 'tollbooth', 'circuit'],
  },
  {
    rank: 8,
    name: 'Mirage',
    alias: 'Act II Captain',
    act: 2,
    borough: 'Mid-Town Grid',
    bio: 'Holds the Harbor Bridge toll gates and elevated Skyway ramps in a twin-turbo flat-six.',
    quote: 'Catch my silhouette on the upper deck — if you can keep up.',
    signatureCar: 'Stahlwerk 97 Turbo',
    carIndex: 10,
    color: '#ff5ad1',
    baseSpeed: 79,
    speedtrapTarget: 232,
    requiredWins: 3,
    requiredMilestones: 8,
    requiredBounty: 270000,
    captainTheme: { artist: 'Neon Vector', title: 'Upper Deck Mirage', style: 'Hyper-Electro Duel', bpm: 145 },
    events: ['sprint', 'drag', 'circuit'],
  },
  {
    rank: 7,
    name: 'Sable',
    alias: 'Halo Ghost',
    act: 3,
    borough: 'Glasswall Financial',
    bio: 'Rules the 200-mph Glasswall Skyway & Harbor Tunnel loops across the bridges.',
    quote: 'No brakes past the Halo interchange.',
    signatureCar: 'Solstice Sovereign V12',
    carIndex: 11,
    color: '#f2f2f2',
    baseSpeed: 82,
    speedtrapTarget: 240,
    requiredWins: 3,
    requiredMilestones: 10,
    requiredBounty: 390000,
    events: ['speedtrap', 'circuit', 'tollbooth'],
  },
  {
    rank: 6,
    name: 'Orin',
    alias: 'Blueline',
    act: 3,
    borough: 'Glasswall Financial',
    bio: 'Ex-telemetry engineer tuning boosted V10 launches across Glasswall towers.',
    quote: 'Telemetry does not lie. Your split is three tenths slow.',
    signatureCar: 'Valken V10-R',
    carIndex: 12,
    color: '#3a7bff',
    baseSpeed: 85,
    speedtrapTarget: 248,
    requiredWins: 3,
    requiredMilestones: 12,
    requiredBounty: 540000,
    events: ['drag', 'knockout', 'speedtrap'],
  },
  {
    rank: 5,
    name: 'Valkyrie',
    alias: 'Act III Captain',
    act: 3,
    borough: 'Glasswall Financial',
    bio: 'Gatekeeper to Crestline Summit. Untouchable in endurance knockouts and high-speed traps.',
    quote: 'Past me lies the mountain fog. Earn your headlights.',
    signatureCar: 'Aegis Tempesta LP',
    carIndex: 13,
    color: '#2fd1c4',
    baseSpeed: 88,
    speedtrapTarget: 256,
    requiredWins: 3,
    requiredMilestones: 14,
    requiredBounty: 720000,
    captainTheme: { artist: 'Halo Static', title: 'Apex Breakbeat', style: 'Acid Breakbeat Overdrive', bpm: 152 },
    events: ['circuit', 'speedtrap', 'knockout'],
  },
  {
    rank: 4,
    name: 'Tessa Vale',
    alias: 'Switchback',
    act: 4,
    borough: 'Crestline Summit',
    bio: 'Carves Port Vance University switchbacks under thick mist and chopper spotlights.',
    quote: 'One slip up here and you drop seventy feet off the ridge.',
    signatureCar: 'Ironbound Fang V10',
    carIndex: 14,
    color: '#7fe6ff',
    baseSpeed: 91,
    speedtrapTarget: 262,
    requiredWins: 3,
    requiredMilestones: 16,
    requiredBounty: 950000,
    events: ['tollbooth', 'sprint', 'knockout'],
  },
  {
    rank: 3,
    name: 'Dex Maro',
    alias: 'Crimson Zero',
    act: 4,
    borough: 'Crestline Summit',
    bio: 'Highest-paid street mercenary in Crestline. Never lost a high-stakes hypercar showdown.',
    quote: 'Two seats, twin turbos, zero mercy.',
    signatureCar: 'Solstice 720-X',
    carIndex: 15,
    color: '#b0192e',
    baseSpeed: 94,
    speedtrapTarget: 268,
    requiredWins: 3,
    requiredMilestones: 18,
    requiredBounty: 1250000,
    events: ['drag', 'circuit', 'sprint'],
  },
  {
    rank: 2,
    name: 'Warden',
    alias: 'Act IV Enforcer',
    act: 4,
    borough: 'Crestline Summit',
    bio: 'Corrupt SRU tactician driving an unmarked blacked-out carbon hypercar.',
    quote: 'Cross wrote the warrant. I collect the chassis.',
    signatureCar: 'Stahlwerk Apex GT-Z',
    carIndex: 16,
    color: '#ff2a3d',
    baseSpeed: 97,
    speedtrapTarget: 274,
    requiredWins: 3,
    requiredMilestones: 20,
    requiredBounty: 1600000,
    captainTheme: { artist: 'Summit Overdrive', title: 'Warrant Collected', style: 'Double-Kick Industrial', bpm: 148 },
    events: ['knockout', 'tollbooth', 'circuit'],
  },
  {
    rank: 1,
    name: 'Sovereign',
    alias: 'Final Boss · Crown Thief',
    act: 4,
    borough: 'Crestline Summit',
    bio: 'The kingpin driving your stolen Valken M-46 GTR. Defeating him sparks a city-wide Heat 6 escape over Harbor Bridge.',
    quote: 'Come take the keys back if you can survive Cross.',
    signatureCar: 'Valken M-46 GTR',
    carIndex: 17,
    color: '#d4af37',
    baseSpeed: 100,
    speedtrapTarget: 284,
    requiredWins: 3,
    requiredMilestones: 22,
    requiredBounty: 2000000,
    captainTheme: { artist: 'Redline Orchestra', title: 'Harbor Broadcast (Heat 6 Mix)', style: 'Broadcast Remix Finale', bpm: 164 },
    events: ['sprint', 'circuit', 'sprint'],
  },
];

export const WORLD_PLACES: WorldPlace[] = [
  { id: 'sh-rustwater', name: 'Rustwater Safehouse', kind: 'safehouse', boroughIndex: 0, x: -140, z: 0, desc: 'Drive-in Safehouse bay: switch owned cars, clear stored heat & view Rap Sheet.' },
  { id: 'dl-rustwater', name: 'Dockside & Street Car Lot', kind: 'dealership', boroughIndex: 0, x: -420, z: 280, desc: 'Car Lot showroom: purchase Street & Tuner rides near Rustwater Airport.' },
  { id: 'pt-rustwater', name: 'Foundry One-Stop Shop', kind: 'parts', boroughIndex: 0, x: -280, z: -280, desc: 'One-Stop Shop: performance tiers, ride height, aero tuning & visual bays.' },

  { id: 'sh-midtown', name: 'Mid-Town Safehouse', kind: 'safehouse', boroughIndex: 1, x: 560, z: 140, desc: 'Central grid drive-in Safehouse overlooking neon avenues and Stadium.' },
  { id: 'dl-midtown', name: 'Mid-Town Car Lot', kind: 'dealership', boroughIndex: 1, x: 840, z: -140, desc: 'Car Lot showroom: Kurogane, Tarmac & Ironbound Muscle gallery.' },
  { id: 'pt-midtown', name: 'Neon One-Stop Shop', kind: 'parts', boroughIndex: 1, x: 700, z: 560, desc: 'One-Stop Shop: body kits, widebodies, spoilers & gauge tuning.' },

  { id: 'sh-glasswall', name: 'Halo Pier Safehouse', kind: 'safehouse', boroughIndex: 2, x: 0, z: 1400, desc: 'Waterfront drive-in Safehouse beside the Skyway Express.' },
  { id: 'dl-glasswall', name: 'Glasswall Car Lot', kind: 'dealership', boroughIndex: 2, x: 560, z: 1540, desc: 'Car Lot showroom: Solstice, Stahlwerk, Valken & Aegis Supercars.' },
  { id: 'pt-glasswall', name: 'Apex One-Stop Shop', kind: 'parts', boroughIndex: 2, x: -560, z: 1400, desc: 'One-Stop Shop: Super & Ultimate race parts + nitrous tuning.' },

  { id: 'sh-crestline', name: 'Crestline Safehouse', kind: 'safehouse', boroughIndex: 3, x: -700, z: -980, desc: 'High-altitude drive-in Safehouse above Port Vance University.' },
  { id: 'dl-crestline', name: 'Monarch Car Lot', kind: 'dealership', boroughIndex: 3, x: 420, z: -1120, desc: 'Car Lot showroom: Veloce GT-400, Solstice 720-X & Valken M-46 GTR.' },
  { id: 'pt-crestline', name: 'Summit One-Stop Shop', kind: 'parts', boroughIndex: 3, x: -140, z: -980, desc: 'One-Stop Shop: Final-tier aero downforce & carbon body mods.' },
];

// Named long-distance routes spanning 5.8 km to 28.6 km across ground & elevated skyway
export const NAMED_ROUTES: NamedRouteSpec[] = [
  {
    id: 'route-rustwater-steel',
    name: 'Rustwater Steel Loop',
    category: 'circuit',
    lengthKm: 6.2,
    laps: 2,
    boroughLabel: 'Rustwater Docks',
    desc: 'Heavy industrial freight loop linking Dockside Pier, Foundry Works, and Harbor Ramp.',
    waypoints: [
      [0, 0, 0],
      [-980, 0, 0],
      [-980, -560, 0],
      [0, -560, 0],
      [0, 0, 0],
    ],
  },
  {
    id: 'route-airport-runway',
    name: 'Airport Tarmac Dash',
    category: 'sprint',
    lengthKm: 8.6,
    laps: 1,
    boroughLabel: 'Rustwater Airport',
    desc: 'High-speed terminal runway sprint ending at the South Skyway On-Ramp.',
    waypoints: [
      [-1820, -560, 0],
      [-1820, -280, 0],
      [-1400, 0, 0],
      [-700, 280, 0],
      [-700, 840, 1],
      [0, 560, 1],
    ],
  },
  {
    id: 'route-stadium-knockout',
    name: 'Stadium District Eliminator',
    category: 'knockout',
    lengthKm: 11.2,
    laps: 3,
    boroughLabel: 'Mid-Town Grid',
    desc: 'Floodlit Stadium perimeter knockout with tight downtown right-angle hairpins.',
    waypoints: [
      [840, -140, 0],
      [1540, -140, 0],
      [1540, -700, 0],
      [840, -700, 0],
      [840, -140, 0],
    ],
  },
  {
    id: 'route-halo-skyway',
    name: 'Halo Express Skyway Run',
    category: 'sprint',
    lengthKm: 16.5,
    laps: 1,
    boroughLabel: 'Glasswall Financial',
    desc: 'Two-level elevated expressway sprint climbing the South Ramp and diving through Harbor Tunnel.',
    waypoints: [
      [-700, 420, 0],
      [-700, 840, 1],
      [-700, 1680, 1],
      [700, 1680, 1],
      [700, 560, 1],
      [-700, 560, 1],
    ],
  },
  {
    id: 'route-college-switchback',
    name: 'Crestline Campus Switchback',
    category: 'circuit',
    lengthKm: 19.8,
    laps: 2,
    boroughLabel: 'Crestline Summit',
    desc: 'Technical alpine hillclimb circling Port Vance University quad and northern ridges.',
    waypoints: [
      [-700, -980, 0],
      [-1540, -980, 0],
      [-1540, -1680, 0],
      [-700, -1680, 0],
      [420, -1400, 0],
      [420, -980, 0],
      [-700, -980, 0],
    ],
  },
  {
    id: 'route-tunnel-radar',
    name: 'Harbor Tunnel Speedtrap',
    category: 'speedtrap',
    lengthKm: 13.4,
    laps: 1,
    boroughLabel: 'Glasswall & Harbor',
    desc: 'Full-throttle tunnel bore into waterfront straightaways clocked across 4 speed cameras.',
    waypoints: [
      [-1400, 840, 0],
      [-1400, 1400, 0],
      [-1400, 1960, 0],
      [0, 1960, 0],
      [1400, 1680, 0],
      [1400, 840, 0],
    ],
  },
  {
    id: 'route-airport-tower-28km',
    name: 'Port Vance Grand Tour (28.6 km)',
    category: 'sprint',
    lengthKm: 28.6,
    laps: 1,
    boroughLabel: 'All 4 Boroughs',
    desc: 'End-to-end 28.6 km endurance marathon from Airport Tarmac through Stadium, Campus, Skyway, to Broadcast Tower.',
    waypoints: [
      [-1820, -420, 0],
      [-980, -420, 0],
      [-1540, -1680, 0],
      [0, -1400, 0],
      [1540, -280, 0],
      [700, 420, 0],
      [700, 1120, 1],
      [700, 1680, 1],
      [-700, 1680, 1],
      [-1400, 1400, 0],
      [0, 2240, 0],
    ],
  },
  {
    id: 'route-drag-strip-5km',
    name: 'Foundry Quarter-Mile Blitz',
    category: 'drag',
    lengthKm: 5.8,
    laps: 1,
    boroughLabel: 'Rustwater Docks',
    desc: 'Long flat industrial boulevard built for manual 6-speed redline shifts.',
    waypoints: [
      [-140, -560, 0],
      [-140, 0, 0],
      [-140, 560, 0],
      [-140, 980, 0],
    ],
  },
  {
    id: 'route-rustwater-drift',
    name: 'Rustwater Dockside Drift',
    category: 'drift',
    lengthKm: 6.0,
    laps: 1,
    boroughLabel: 'Rustwater Docks',
    desc: 'Tight container-yard switchbacks with marked 2x drift sections along the piers.',
    waypoints: [
      [-140, -560, 0],
      [-560, -560, 0],
      [-560, 0, 0],
      [-1260, 0, 0],
      [-1260, -420, 0],
      [-1680, -420, 0],
      [-1680, 420, 0],
      [-980, 420, 0],
      [-980, 840, 0],
      [-280, 840, 0],
      [-280, 280, 0],
      [0, 280, 0],
    ],
  },
  {
    id: 'route-stadium-drift',
    name: 'Mid-Town Stadium Drift',
    category: 'drift',
    lengthKm: 7.4,
    laps: 1,
    boroughLabel: 'Mid-Town Grid',
    desc: 'Floodlit Stadium hairpins and sweeping S-bends built for high-angle drift chains.',
    waypoints: [
      [700, -140, 0],
      [1400, -140, 0],
      [1400, -560, 0],
      [980, -560, 0],
      [980, 140, 0],
      [1540, 140, 0],
      [1540, 700, 0],
      [840, 700, 0],
      [840, 280, 0],
      [420, 280, 0],
    ],
  },
];

export const POLICE_RADIO_LINES = [
  'PVPD Air One: Suspect vehicle clocked over 180 km/h northbound.',
  'Dispatch: All cruisers set rolling roadblock ahead of the bridge.',
  'SRU Command: Watch the Skyway ramps — suspect may take the upper deck!',
  'Unit 14: Heavy Rhino SUV inbound for head-on intercept.',
  'Dispatch: Suspect entered Harbor Tunnel — Air One lost thermal lock!',
  'Sgt. Cross: Box that driver in before they hit the waterfront!',
] as const;

const CHALLENGE_PREFIXES = [
  'Foundry',
  'Harbor',
  'Airport',
  'Halo',
  'Stadium',
  'Campus',
  'Skyway',
  'Switchback',
] as const;

const CHALLENGE_MODES: EventType[] = ['sprint', 'circuit', 'knockout', 'drag', 'speedtrap', 'tollbooth', 'drift'];

export const CHALLENGES: ChallengeEvent[] = Array.from({ length: 64 }, (_, idx) => {
  const num = idx + 1;
  const cat = CHALLENGE_MODES[idx % CHALLENGE_MODES.length];
  const tier = Math.floor(idx / 8);
  const carIndex = Math.min(CARS.length - 1, Math.floor((idx / 64) * CARS.length));
  const targetHeat = Math.min(6, Math.floor(idx / 11) + (idx % 3 === 2 ? 1 : 0));
  const laps = cat === 'circuit' ? 2 + (tier % 4) : cat === 'knockout' ? 3 : 1;
  const prefix = CHALLENGE_PREFIXES[idx % CHALLENGE_PREFIXES.length];
  const catTitle =
    cat === 'knockout'
      ? 'Knockout'
      : cat === 'speedtrap'
        ? 'Radar Run'
        : cat === 'tollbooth'
          ? 'Time Trial'
          : cat === 'drag'
            ? 'Strip Heat'
            : cat === 'drift'
              ? 'Drift Run'
              : cat === 'circuit'
                ? 'Loop'
                : 'Dash';
  return {
    id: num,
    title: `#${String(num).padStart(2, '0')} ${prefix} ${catTitle}`,
    category: cat,
    carIndex,
    laps,
    difficulty: Number((0.88 + tier * 0.045).toFixed(2)),
    targetHeat,
    rewardCash: 1000 + tier * 1200 + (num === 64 ? 15000 : 0),
    rewardMarker: num % 8 === 0,
    desc: `${CARS[carIndex].name} · ${cat.toUpperCase()} · ${targetHeat > 0 ? `Heat ${targetHeat} Pressure` : 'Clean Street Heat'}`,
  };
});

export const EVENT_LABELS: Record<EventType, string> = {
  sprint: 'Sprint',
  circuit: 'Circuit',
  knockout: 'Lap Knockout',
  drag: 'Drag',
  speedtrap: 'Speedtrap',
  tollbooth: 'Tollbooth',
  drift: 'Drift',
};

export const EVENT_DESCRIPTIONS: Record<EventType, string> = {
  sprint: 'Long-distance 5–29 km point-to-point race across avenues, tunnels & skyways.',
  circuit: 'Closed loop circuit with selectable lap count.',
  knockout: 'Last-place racer is eliminated at the end of every lap.',
  drag: 'Manual 6-speed strip race: E shifts up, F shifts down near redline.',
  speedtrap: 'Highest cumulative speed recorded across radar cameras against rivals wins.',
  tollbooth: 'Checkpoint-to-checkpoint race against rivals before the clock expires (+7s per gate).',
  drift: 'Chain slides through marked drift sections without hitting walls. Medal thresholds decide the win.',
};

export const GEAR_SPEEDS = [1, 24, 42, 60, 80, 102, 128] as const;
export const HEAT_BOUNTY_TICK = [0, 150, 600, 1500, 6000, 28000, 45000] as const;
export const COP_TIER_BOUNTY = [350, 3000, 22000] as const;

export const DEFAULT_SPAWN_LEVEL: RoadLevel = 0;
