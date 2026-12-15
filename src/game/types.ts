import type { MusicPursuitBehavior, MusicSourceMode, MusicStorageTier } from './myMusicLogic';

export type GameScreenState =
  | 'intro'
  | 'prologue'
  | 'cutscene'
  | 'menu'
  | 'garage'
  | 'worldmap'
  | 'career'
  | 'challenges'
  | 'rapsheet'
  | 'playing'
  | 'paused'
  | 'finale';

export type CopVariant =
  | 'civic'
  | 'interceptor'
  | 'state'
  | 'federal'
  | 'cross'
  | 'rhino'
  | 'swat';

export type CivilianCategory =
  | 'compact'
  | 'sedan'
  | 'coupe'
  | 'muscle'
  | 'suv'
  | 'pickup'
  | 'van'
  | 'truck'
  | 'bus'
  | 'taxi'
  | 'exotic';

export interface CivilianVehicleSpec {
  id: string;
  label: string;
  category: CivilianCategory;
  silhouette: CarSilhouette | 'suv' | 'van' | 'truck' | 'bus' | 'pickup';
  engineType: EngineSoundType;
  bodyScale: [number, number, number];
  mass: number;
  baseSpeed: number;
  colors: readonly number[];
  hasRoofBeacon?: boolean;
  hasCargoBox?: boolean;
  isBus?: boolean;
  dayWeight: number;
  nightWeight: number;
  industrialWeight: number;
  downtownWeight: number;
}

export type BonusMarkerKind = 'pinkslip' | 'cash' | 'upgrade' | 'jail' | 'clear_impound';

export interface BonusMarkerCard {
  id: number;
  kind: BonusMarkerKind;
  title: string;
  subtitle: string;
  cashAmount?: number;
  carIndex?: number;
  revealed: boolean;
}

export interface MarkerPickerState {
  rivalIndex: number;
  rivalName: string;
  rivalRank: number;
  carName: string;
  picksRemaining: number;
  cards: BonusMarkerCard[];
  triggerFinaleAfter: boolean;
}

export type ShopMode = 'safehouse' | 'dealership' | 'parts';

export type EventType =
  | 'sprint'
  | 'circuit'
  | 'speedtrap'
  | 'tollbooth'
  | 'knockout'
  | 'drag';

export type CarSilhouette =
  | 'compact'
  | 'hatch'
  | 'sedan'
  | 'coupe'
  | 'muscle'
  | 'exotic'
  | 'gt'
  | 'hyper'
  | 'suv'
  | 'pickup'
  | 'van'
  | 'truck'
  | 'bus';

export type EngineSoundType =
  | 'i4'
  | 'i4_turbo'
  | 'flat4'
  | 'v6'
  | 'flat6'
  | 'i6'
  | 'v8'
  | 'v8_muscle'
  | 'v8_super'
  | 'v10'
  | 'v12'
  | 'rotary'
  | 'diesel_truck'
  | 'city_bus'
  | 'electric';

export type TrafficDensity = 'low' | 'medium' | 'high';

export type QualityPreset = 'low' | 'medium' | 'high';

export type SignalColor = 'green' | 'yellow' | 'red' | 'none';

export type RoadLevel = 0 | 1;

export interface CarSpec {
  id: string;
  name: string;
  manufacturer: string;
  tierClass: string;
  silhouette: CarSilhouette;
  engineType: EngineSoundType;
  color: number;
  mv: number;
  ac: number;
  hd: number;
  price: number;
  unlockRival?: number;
  bodyScale?: [number, number, number];
  spoiler?: boolean;
}

export interface BlacklistRival {
  rank: number;
  name: string;
  alias: string;
  act: 1 | 2 | 3 | 4;
  borough: string;
  bio: string;
  quote: string;
  signatureCar: string;
  carIndex: number;
  color: string;
  baseSpeed: number;
  speedtrapTarget: number;
  requiredWins: number;
  requiredMilestones: number;
  requiredBounty: number;
  captainTheme?: { artist: string; title: string; style: string; bpm: number };
  events: EventType[];
}

export interface BoroughSpec {
  index: 0 | 1 | 2 | 3;
  name: string;
  subtitle: string;
  stationName: string;
  vibe: string;
  unlockRivalName: string | null;
  minWinsRivalIndex: number | null;
  accentHex: string;
}

export type PlaceKind = 'dealership' | 'parts' | 'safehouse';

export interface WorldPlace {
  id: string;
  name: string;
  kind: PlaceKind;
  boroughIndex: 0 | 1 | 2 | 3;
  x: number;
  z: number;
  desc: string;
}

export interface LandmarkSpec {
  id: string;
  name: string;
  kind: 'airport' | 'stadium' | 'college' | 'tower';
  boroughIndex: 0 | 1 | 2 | 3;
  x: number;
  z: number;
  radius: number;
  desc: string;
}

export interface NamedRouteSpec {
  id: string;
  name: string;
  category: EventType;
  lengthKm: number;
  laps: number;
  boroughLabel: string;
  desc: string;
  waypoints: ReadonlyArray<readonly [number, number, RoadLevel]>;
}

export interface ChallengeEvent {
  id: number;
  title: string;
  category: EventType;
  carIndex: number;
  laps: number;
  difficulty: number;
  targetHeat: number;
  rewardCash: number;
  rewardMarker: boolean;
  desc: string;
}

export interface PrologueScene {
  id: number;
  chapter: string;
  speaker: string;
  location: string;
  line: string;
  subtext: string;
  accentColor: string;
}

export interface CutsceneState {
  id: string;
  badge: string;
  title: string;
  speaker: string;
  quote: string;
  accentColor: string;
  focusX: number;
  focusZ: number;
  duration: number;
  elapsed: number;
}

export interface WheelStyle {
  name: string;
  color: number;
  scale: number;
}

export interface TuningConfig {
  rideHeight: number;
  aero: number;
  nitrousMix: number;
}

export interface CarVisualConfig {
  bodyKit: number;
  spoiler: number;
  hood: number;
  roofScoop: number;
  rimColor: number;
  tint: number;
  vinyl: number;
  decal: number;
  gaugeStyle: number;
}

export interface SaveState {
  cash: number;
  up: [number, number, number, number];
  own: number[];
  sel: number;
  bl: number[];
  pc: number;
  ug: number;
  wc: number;
  mk: number;
  sk: number[];
  ip: number[];
  hs: number[];
  bty: number;
  inf: number;
  tk: number;
  ms: number;
  prologueDone: boolean;
  finaleDone: boolean;
  tuning: TuningConfig;
  visuals: CarVisualConfig;
  challengesDone: number[];
  eventsWon: number;
  pursuitsEvaded: number;
  timesBusted: number;
  copsWrecked: number;
  topSpeedKmh: number;
  totalCostToState: number;
  trafficDensity: TrafficDensity;
  gamepadDeadzone: number;
  playerName: string;
  // Time, Atmosphere, Visual & UI settings (all backward-compatible defaults)
  clockHour: number;
  dayLengthMin: number;
  timeLocked: boolean;
  moonPhaseIdx: number;
  moonSeed: number;
  sunsetTintStrength: number;
  moonBrightness: number;
  hudOpacity: number;
  hudAutoFade: boolean;
  qualityPreset: QualityPreset;
  reduceFlashing: boolean;
  drivingAssist: boolean;
  audioMaster: number;
  audioEngineVol: number;
  audioMusicVol: number;
  audioPoliceVol: number;
  unlockedCosmetics: string[];
  openWorld: boolean;
  openGarage: boolean;
  musicSource: MusicSourceMode;
  musicCrossfadeSec: number;
  musicShuffle: boolean;
  musicDucking: boolean;
  musicPursuitBehavior: MusicPursuitBehavior;
}

export interface CarComputedStats {
  mv: number;
  ac: number;
  hd: number;
  nm: number;
  paintHex: number;
  underglowHex: number;
  wheelStyle: WheelStyle;
  rimColorHex: number;
  rideOffsetY: number;
}

export interface RivalGateStatus {
  unlocked: boolean;
  defeated: boolean;
  wins: number;
  requiredWins: number;
  milestonesMet: boolean;
  bountyMet: boolean;
  boroughUnlocked: boolean;
}

export interface MusicTrackSpec {
  artist: string;
  title: string;
  bpm: number;
  bassNotes: number[];
  leadNotes: number[];
  wave: OscillatorType;
  accentFilter: number;
}

export interface MusicStatus {
  artist: string;
  title: string;
  station: string;
  mode: string;
  bpm: number;
}

export interface GpsTarget {
  id: string;
  name: string;
  kind: PlaceKind | 'event' | 'finale' | 'landmark';
  x: number;
  z: number;
  dist: number;
}

export interface RaceResultSnapshot {
  title: string;
  subtitle: string;
  timeText: string;
  payoutText: string;
  isEliminated?: boolean;
}

export interface ArrestSnapshot {
  strike: number;
  detail: string;
}

export interface ToastMessage {
  text: string;
  color: string;
}

export interface GamepadStatus {
  connected: boolean;
  label: string;
  isWheel: boolean;
}

export interface StreetRacerHudState {
  active: boolean;
  name: string;
  carName: string;
  challengePending: boolean;
  countdownSec: number;
  raceActive: boolean;
  dist: number;
  timeLeft: number;
}

export interface DebugProofSnapshot {
  clockHour: number;
  nightFactor: number;
  moonPhaseName: string;
  moonLitFraction: number;
  sunsetTintStrength: number;
  sunsetTintAlpha: number;
  windowsLitPct: number;
  activeStreetLamps: number;
  activeLampPointLights: number;
  bridgeLampCount: number;
  parkLampCount: number;
  skywayLampCount: number;
  spotPitchSummary: string;
  activeDynamicLights: number;
  nearestSignal: string;
  aliveVehicleModels: string[];
  playerLod0Tris: number;
  headlightsForward: boolean;
  playerBadgeCount: number;
  hasSculptedHull: boolean;
  playerEngineProfile: EngineSoundType;
  playerRpm: number;
  civSignalling: number;
  civYielding: number;
  civEvading: number;
  civHonking: number;
  civOvertaking: number;
  civAiMsAvg: number;
  civAiMsMax: number;
  policeRoles: string[];
  policeAvgAggression: number;
  beliefHotCells: number;
  beliefMaxScore: number;
  lastRoadblockPos: string;
  racerSpawnRolls: Array<{ timeSec: number; roll: number; spawned: boolean }>;
  hudAlpha: number;
  pauseButtonCount: number;
  carsSelectable: number;
  totalCars: number;
  boroughsOpen: number;
  renderCalls: number;
  renderTris: number;
  worldRenderCalls: number;
  worldRenderTris: number;
  vehicleRenderCalls: number;
  vehicleRenderTris: number;
  curbSidewalkCalls: number;
  curbSidewalkTris: number;
  musicSummary: string;
}

export interface MyMusicSnapshot {
  tracksCount: number;
  totalSizeBytes: number;
  storageMode: MusicStorageTier;
  storageWarning: string | null;
  playing: boolean;
  paused: boolean;
  currentTitle: string | null;
  currentArtist: string | null;
  queueRemaining: number;
  failedCount: number;
  ducked: boolean;
}

export interface DebugTelemetryState {
  open: boolean;
  timeScaleClock: 1 | 10 | 60;
  showAiDebug: boolean;
  showLampAudit: boolean;
  lampGapCount: number;
  activeDynamicLights: number;
  activeTrafficCount: number;
  activeVehicleTris: number;
  selectedSoundTest: EngineSoundType;
  garagePreviewBody?: string | null;
  proof: DebugProofSnapshot;
}

export interface HudSnapshot {
  screen: GameScreenState;
  shopMode: ShopMode;
  introStage: number;
  introSubtitle: string;
  prologueIndex: number;
  cutscene: CutsceneState | null;
  cash: number;
  heat: number;
  carHeat: number;
  speedKmh: number;
  nitroRatio: number;
  hp: number;
  speedBreakerRatio: number;
  speedBreakerActive: boolean;
  bustRatio: number;
  cooldownActive: boolean;
  cooldownSec: number;
  cooldownRatio: number;
  isHidden: boolean;
  copsCount: number;
  nearestCopDist: number | null;
  nearestCopDir: string;
  bounty: number;
  costToState: number;
  backupSec: number | null;
  milestoneText: string | null;
  policeRadioText: string | null;
  checkpointDist: number | null;
  district: string;
  boroughIndex: 0 | 1 | 2 | 3;
  boroughName: string;
  unlockedBoroughs: number;
  roadLevel: RoadLevel;
  inTunnel: boolean;
  raceActive: boolean;
  raceType: EventType | null;
  activeRouteName: string | null;
  activeRouteLengthKm: number | null;
  activeChallengeId: number | null;
  finaleActive: boolean;
  finaleDist: number | null;
  raceStatusText: string;
  gear: number;
  rpmRatio: number;
  drafting: boolean;
  driftScore: number;
  dragGear: number;
  dragRpmRatio: number;
  dragShiftBoost: boolean;
  laps: number;
  difficulty: number;
  catchUp: boolean;
  muted: boolean;
  radioMuted: boolean;
  music: MusicStatus;
  myMusic: MyMusicSnapshot;
  gpsTarget: GpsTarget | null;
  nearbyPlace: WorldPlace | null;
  nearbyLandmark: LandmarkSpec | null;
  gaugeStyle: number;
  playerX: number;
  playerZ: number;
  gamepad: GamepadStatus;
  markerPicker: MarkerPickerState | null;
  toast: ToastMessage | null;
  feedText: ToastMessage | null;
  toastQueue: ToastMessage[];
  musicBarVisible: boolean;
  raceResult: RaceResultSnapshot | null;
  arrest: ArrestSnapshot | null;
  dustOpacity: number;
  flashOpacity: number;
  sirenAlpha: number;
  sirenPhase: number;
  clockHour: number;
  clockLabel: string;
  nightFactor: number;
  sunsetTintAlpha: number;
  moonPhaseName: string;
  headlightsOn: boolean;
  highBeamsOn: boolean;
  hudVisible: boolean;
  hudSecondaryFaded: boolean;
  racerEncounter: StreetRacerHudState | null;
  debug: DebugTelemetryState;
  save: SaveState;
}
