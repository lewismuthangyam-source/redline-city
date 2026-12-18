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
  | 'photomode'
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
  | 'drag'
  | 'drift';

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

export type QualityPreset = 'low' | 'medium' | 'high' | 'ultra';

export type AntiAliasMode = 'auto' | 'none' | 'smaa' | 'msaa4';
export type ResolvedAntiAliasMode = 'none' | 'smaa' | 'msaa4';

export interface PostFxSettings {
  enabled: boolean;
  bloom: boolean;
  colorGrade: boolean;
  vignette: boolean;
  filmGrain: boolean;
  speedBlur: boolean;
  fovKick: boolean;
}

export interface GraphicsPresetSpec {
  renderScale: number;
  shadowMapSize: number;
  aaMode: ResolvedAntiAliasMode;
  mirrorEnabled: boolean;
  anisotropyCap: number;
  bloomStrength: number;
  bloomThreshold: number;
  bloomRadius: number;
  postFx: PostFxSettings;
}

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

export type PaintFinish = 'gloss' | 'matte' | 'metallic' | 'pearlescent' | 'chrome';
export type RimSizeInches = 17 | 18 | 19 | 20;

export interface CarVisualConfig {
  bodyKit: number;
  spoiler: number;
  hood: number;
  roofScoop: number;
  rimColor: number;
  rimSizeIn: RimSizeInches;
  tint: number;
  vinyl: number;
  decal: number;
  gaugeStyle: number;
}

export interface CarBuildConfig {
  up: [number, number, number, number];
  pc: number;
  paintColor: number | null;
  paintFinish: PaintFinish;
  ug: number;
  wc: number;
  tuning: TuningConfig;
  visuals: CarVisualConfig;
}

export interface SaveState {
  version: number;
  cash: number;
  own: number[];
  sel: number;
  bl: number[];
  carBuilds: Record<string, CarBuildConfig>;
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
  modeChosen: boolean;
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
  paintFinish: PaintFinish;
  underglowHex: number;
  wheelStyle: WheelStyle;
  rimColorHex: number;
  rimSizeIn: RimSizeInches;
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
  kind: PlaceKind | 'event' | 'finale' | 'landmark' | 'waypoint' | 'repair' | 'hiding' | 'rival';
  x: number;
  z: number;
  dist: number;
}

export interface RaceStandingEntry {
  pos: number;
  name: string;
  stat: string;
  isPlayer?: boolean;
  out?: boolean;
}

export interface RaceResultSnapshot {
  title: string;
  subtitle: string;
  timeText: string;
  payoutText: string;
  isEliminated?: boolean;
  standings?: RaceStandingEntry[];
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
  vehLod0AvgCalls: number;
  vehLod1AvgCalls: number;
  vehLod2AvgCalls: number;
  vehLod0Count: number;
  vehLod1Count: number;
  vehLod2Count: number;
  curbSidewalkCalls: number;
  curbSidewalkTris: number;
  streetPropsCalls: number;
  streetPropsTris: number;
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

export type CarSheetCameraPreset = 'orbit' | 'side' | 'front' | 'rear';

export interface CarSheetDebugState {
  active: boolean;
  index: number;
  total: number;
  carId: string;
  label: string;
  category: 'player' | 'civilian' | 'police';
  silhouette: string;
  camPreset: CarSheetCameraPreset;
  table: {
    length: number;
    width: number;
    height: number;
    wheelbase: number;
    frontOverhang: number;
    rearOverhang: number;
    track: number;
    rideHeight: number;
    wheelRadius: number;
    rimRadius: number;
    tireWidth: number;
    tireProfilePct: number;
  };
  measured: {
    length: number;
    width: number;
    height: number;
    lengthDeltaPct: number;
    widthDeltaPct: number;
    heightDeltaPct: number;
    maxDeltaPct: number;
  } | null;
}

export type CameraViewMode = 'near' | 'far' | 'hood' | 'bumper' | 'cockpit';
export type TransmissionMode = 'auto' | 'manual';

export type KeyActionId =
  | 'throttle'
  | 'brake'
  | 'steerLeft'
  | 'steerRight'
  | 'nitro'
  | 'handbrake'
  | 'speedBreaker'
  | 'shiftUp'
  | 'shiftDown'
  | 'cycleCamera'
  | 'lookBack'
  | 'photoMode'
  | 'headlightsDuel'
  | 'enterShop'
  | 'garage'
  | 'worldMap'
  | 'events'
  | 'nextTrack'
  | 'pause'
  | 'lapsDown'
  | 'lapsUp'
  | 'catchUp';

export type KeyBindingMap = Record<KeyActionId, string>;

export type PhotoFilterPreset = 'none' | 'noir' | 'sunset' | 'cyber' | 'vintage';

export interface PhotoModeSnapshot {
  fov: number;
  clockHour: number;
  clockLabel: string;
  filterPreset: PhotoFilterPreset;
  vignette: number;
  saturation: number;
  contrast: number;
  warmth: number;
  lastSavedFilename: string | null;
}

export interface GameSettings {
  cameraView: CameraViewMode;
  transmission: TransmissionMode;
  keyBindings: KeyBindingMap;
  qualityPreset: QualityPreset;
  renderScale: number;
  exposure: number;
  aaMode: AntiAliasMode;
  postFx: PostFxSettings;
}

export interface MirrorViewportRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DebugTelemetryState {
  open: boolean;
  fps: number;
  frameTimeMs: number;
  renderTimeMs: number;
  postFxEnabled: boolean;
  activeAaMode: ResolvedAntiAliasMode;
  renderScale: number;
  shadowMapSize: number;
  exposure: number;
  assetsLoaded: string[];
  assetsFailed: string[];
  timeScaleClock: 1 | 10 | 60;
  showAiDebug: boolean;
  showLampAudit: boolean;
  lampGapCount: number;
  activeDynamicLights: number;
  activeTrafficCount: number;
  activeVehicleTris: number;
  selectedSoundTest: EngineSoundType;
  garagePreviewBody?: string | null;
  carSheet?: CarSheetDebugState | null;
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
  driftChain: number;
  driftEventScore: number;
  driftInSection: boolean;
  driftGoldTarget: number;
  driftSilverTarget: number;
  driftBronzeTarget: number;
  tireBlown: boolean;
  dragGear: number;
  dragRpmRatio: number;
  dragShiftBoost: boolean;
  dragLane: 0 | 1;
  dragRedlineRatio: number;
  laps: number;
  difficulty: number;
  catchUp: boolean;
  muted: boolean;
  radioMuted: boolean;
  music: MusicStatus;
  myMusic: MyMusicSnapshot;
  gpsTarget: GpsTarget | null;
  gpsRoutePoints: Array<[number, number]> | null;
  gpsRouteDistM: number | null;
  activeRaceMap: {
    waypoints: Array<[number, number, RoadLevel]>;
    currentIdx: number;
    lap: number;
    totalLaps: number;
  } | null;
  racerPos: { x: number; z: number; name: string } | null;
  nearbyPlace: WorldPlace | null;
  nearbyLandmark: LandmarkSpec | null;
  gaugeStyle: number;
  playerX: number;
  playerZ: number;
  playerHeading: number;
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
  cameraView: CameraViewMode;
  cameraLabel: string;
  lookingBack: boolean;
  mirrorVisible: boolean;
  mirrorRect: MirrorViewportRect | null;
  transmission: TransmissionMode;
  shiftHint: 'up' | 'down' | null;
  revLimiterActive: boolean;
  photoMode: PhotoModeSnapshot | null;
  racerEncounter: StreetRacerHudState | null;
  debug: DebugTelemetryState;
  settings: GameSettings;
  save: SaveState;
}

export interface RedlineDesktopBridge {
  isDesktop: true;
  readSaveSync: (key: string) => string | null;
  writeSave: (key: string, value: string) => Promise<boolean>;
  toggleFullscreen: () => Promise<boolean>;
  isFullscreen: () => Promise<boolean>;
  getUserDataPath: () => Promise<string>;
}

declare global {
  interface Window {
    redlineDesktop?: RedlineDesktopBridge;
  }
}
