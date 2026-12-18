import * as THREE from 'three';
import { GameAudio, type TrafficAudioInput } from './audio';
import type { MusicAddResult } from './myMusic';
import type { MusicPursuitBehavior, MusicSourceMode } from './myMusicLogic';
import {
  BLACKLIST,
  BLOCK_SIZE,
  BOROUGHS,
  CARS,
  CHALLENGES,
  CIVILIAN_SPECS,
  COP_TIER_BOUNTY,
  COP_VARIANT_SPECS,
  EVENT_LABELS,
  FINAL_TOWER_POS,
  HALF_BLOCKS,
  HALF_WORLD,
  HEAT_BOUNTY_TICK,
  LANDMARKS,
  NAMED_ROUTES,
  PAINT_FINISH_ORDER,
  PAINT_SWATCHES,
  PHOTO_FILTER_PRESETS,
  PROLOGUE_SCENES,
  RIM_SIZE_OPTIONS,
  RIVER_Z,
  TUNING,
  UNDERGLOW_SWATCHES,
  UPGRADE_COSTS,
  WHEEL_STYLES,
  WORLD_PLACES,
} from './constants';
import { resolveCarShapeSpec } from './carDimensions';
import { type DayNightState, evaluateDayNightState, getMoonIllumination, normalizeClockHour } from './dayNight';
import {
  type AnyVehicleSilhouette,
  type CarMeshUserData,
  type CockpitRig,
  type GroundMaterialPack,
  type MoonRig,
  type SharedSceneMaterials,
  type SkyDomeRig,
  type StarfieldRig,
  type TrafficSignalNode,
  CityWorldSystem,
  DistantVehicleInstancer,
  ExhaustNitroPool,
  SHARED_BOX_GEO,
  SkidPool,
  SparkPool,
  StreetLampSystem,
  animateCarWheels,
  applyHullDamageDeform,
  applyPaintFinishToMaterial,
  createAsphaltDetailTextures,
  createBridgesAndWater,
  createBroadcastTowerMesh,
  createBuildingAssets,
  createCarGroup,
  createCockpitRig,
  createGarageShowroom,
  createGateMesh,
  createGroundMaterials,
  createGroundTexture,
  createHarborTunnel,
  createHelicopterMesh,
  createHidingBayMesh,
  createHighwayGantries,
  createLandmarks,
  createMoonRig,
  createPursuitBreakerMesh,
  createRaceBarrierPool,
  createRepairStationMesh,
  createSharedMaterials,
  createSkyDomeRig,
  createSkylineTexture,
  createSkywayNetwork,
  createStarfieldPoints,
  createStuntStructures,
  createTrafficSignalPool,
  createWorldPlaceMesh,
  disposeCarGroup,
  flashCopLights,
  getVehicleRenderCounters,
  resetVehicleRenderCounters,
  selectNearestShadowCasterIndices,
  setCarCastShadow,
  setPatrolLightsOff,
  updateCarLights,
  updateTrafficSignalPool,
  updateVehicleLod,
} from './meshes';
import {
  LANDMARK_COLLIDERS,
  getLandmarkAt,
  getSkywayRampInfo,
  getTrafficSignalAt,
  isInsideLandmarkOpenPad,
  isInsideTunnel,
  isOnSkywayCorridor,
  nextRoadGraphTarget,
  pickNamedRouteForMode,
  resolveCarToCarCollision,
  resolveCircleBoxImpulse,
  stepVerticalSurface,
} from './roadGraph';
import {
  DRAG_BLOWUP_LIMIT_SEC,
  DRAG_LANE_OFFSETS,
  applyPickedMarker,
  buildPhotoFilterCss,
  cloneCarBuild,
  computeAutoTransmission,
  computeCameraProfile,
  computeCarStats,
  computeDragAccelFactor,
  computeDriftMedalTargets,
  computeDriftStep,
  computeManualTransmission,
  computeSpikeStripLayout,
  evaluateDriftResult,
  evaluateGearShift,
  evaluateHeatEscalation,
  evaluateRivalGate,
  generateBlacklistMarkers,
  getCarBuild,
  getEffectiveUnlockedBoroughs,
  getRhinoTier,
  getUnlockedBoroughCount,
  isCarSelectable,
  nextBlacklistChallenge,
  normalizeSaveState,
  rankSpeedtrapEntrants,
  reduceHeatOnVisualChange,
  resolveBustedOutcome,
  stepDragRedlineTimer,
} from './rules';
import { loadSave, persistSave } from './save';
import { AssetPipeline, type AssetLoadProgress } from './assets';
import { PostProcessingPipeline } from './postProcessing';
import {
  CAMERA_VIEW_LABELS,
  DEFAULT_KEY_BINDINGS,
  GRAPHICS_PRESET_SPECS,
  KEY_ACTION_META,
  applyGraphicsPresetToSettings,
  applyKeyRebind,
  clampExposure,
  clampRenderScale,
  computeMirrorViewport,
  cycleCameraView,
  formatKeyLabel,
  getEnvRefreshIntervalSec,
  isMirrorEnabledForPreset,
  loadSettings,
  normalizeKeyInput,
  persistSettings,
  resolveTextureAnisotropy,
} from './settings';
import {
  computeSunGlareFactor,
  getHorizonHazeStrength,
  getShadowPresetConfig,
  getSunGlareStrength,
} from './worldMaterials';
import {
  STREET_RACER_HANDLES,
  type StreetRacerState,
  acceptStreetRacerChallenge,
  computeRemainingRouteDistanceM,
  computeStreetRacerTargetSpeed,
  createStreetRacerState,
  isRacerInPlayerSight,
  pickRivalCarIndexForPlayer,
  resolveLKeyAction,
  rollStreetRacerSpawn,
  stepStreetRacerState,
} from './racerAi';
import {
  type BeliefNode,
  type PredictiveRoadblockPlan,
  PursuitBeliefMap,
  canScheduleRoadblock,
  computeCopSightRange,
  computeCopTargetSpeed,
  getMaxTotalPoliceUnits,
  planPredictiveRoadblock,
  rollUnitAggression,
  shouldReplanRoadblock,
} from './policeAi';
import {
  type TrafficManeuver,
  canTraverseGridEdge,
  computeIdmAcceleration,
  computeTurnIndicator,
  evaluateBezierTurnPoint,
  evaluateIntersectionStopGap,
  evaluateMobilLaneChange,
  evaluatePostOvertakeReturn,
  evaluateSirenYield,
  evaluateUTurnArcPoint,
  evaluateWrongWayReaction,
  getHeadingVectors,
  getLaneOffset,
  getLateralRoadCoord,
  getRightHandRoadCoord,
  getTimeTrafficMultiplier,
  pickRouteDestination,
  planIntersectionManeuver,
  shouldPreSignalForTurn,
  shouldStepTrafficAi,
  shouldTrafficUTurnForRoadblock,
} from './trafficAi';
import {
  angleDiff,
  boroughAt,
  buildingGroundHeight,
  clampToRoadWalls,
  districtAt,
  districtNameAt,
  groundHeight,
  hash2d,
  isBridgeX,
  isHidingSpot,
  isPursuitBreakerCell,
  isSpeedCameraCell,
  isUnderBridge,
  randRange,
} from './terrain';
import {
  MAP_WORLD_SPAN,
  computeMinimapNorthPos,
  computeMinimapViewRangeM,
  computeRoadGpsRoute,
  getDeterministicHidingSpots,
  getDeterministicRepairBays,
  pinToMinimapRim,
  worldToMinimapLocal,
} from './mapData';
import {
  drawMapPoiIcon,
  drawPlayerHeadingArrow,
  getStaticCityMapCanvas,
} from './mapRenderer';
import type {
  ArrestSnapshot,
  CameraViewMode,
  CarSheetCameraPreset,
  CarSheetDebugState,
  CarVisualConfig,
  ChallengeEvent,
  CopVariant,
  CutsceneState,
  EngineSoundType,
  EventType,
  GameScreenState,
  GameSettings,
  GamepadStatus,
  GpsTarget,
  HudSnapshot,
  KeyActionId,
  MarkerPickerState,
  MirrorViewportRect,
  PaintFinish,
  PhotoFilterPreset,
  PhotoModeSnapshot,
  QualityPreset,
  RaceResultSnapshot,
  RaceStandingEntry,
  RimSizeInches,
  RoadLevel,
  SaveState,
  ShopMode,
  ToastMessage,
  TrafficDensity,
  AntiAliasMode,
  PostFxSettings,
  TransmissionMode,
  TuningConfig,
  WorldPlace,
} from './types';

interface TrafficUnit {
  x: number;
  z: number;
  h: number;
  ax: 0 | 1;
  dir: 1 | -1;
  lane: 0 | 1;
  latCoord: number;
  v: number;
  baseV: number;
  hit: number;
  nm: number;
  wrongWayCd: number;
  highBeamT: number;
  hazardT: number;
  evadeT: number;
  evadeOff: number;
  evadePanic: number;
  honkT: number;
  honkCd: number;
  laneChangeT: number;
  turnedCellId: number;
  plannedCellId: number;
  plannedAction: TrafficManeuver;
  plannedNextAx: 0 | 1;
  plannedNextDir: 1 | -1;
  routeGoalGi: number;
  routeGoalGj: number;
  turnActive: boolean;
  turnT: number;
  turnDuration: number;
  turnP0X: number;
  turnP0Z: number;
  turnP1X: number;
  turnP1Z: number;
  turnP2X: number;
  turnP2Z: number;
  uturnActive: boolean;
  uturnT: number;
  uturnCenterX: number;
  uturnCenterZ: number;
  uturnRadius: number;
  uturnStartH: number;
  uturnTargetDir: 1 | -1;
  civIdx: number;
  engineType: EngineSoundType;
  mass: number;
  turnInd: -1 | 0 | 1;
  isYielding: boolean;
  overtakeT: number;
  preOvertakeLane: 0 | 1;
  postOvertakePending: boolean;
  overtakeElapsed: number;
  aiAccumDt: number;
  m: THREE.Group;
}

interface CopUnit {
  x: number;
  z: number;
  h: number;
  v: number;
  level: RoadLevel;
  hit: number;
  tr: 0 | 1 | 2;
  variant: CopVariant;
  engineType: EngineSoundType;
  mass: number;
  aggression: number;
  inSight: boolean;
  searchTargetX: number;
  searchTargetZ: number;
  cx: boolean;
  rh: boolean;
  rv: number;
  hp: number;
  pc: number;
  m: THREE.Group;
}

interface StreetRacerEntity {
  x: number;
  z: number;
  h: number;
  v: number;
  carIdx: number;
  name: string;
  carName: string;
  highBeamT: number;
  challengeWindow: number;
  duel: StreetRacerState;
  m: THREE.Group;
}

interface RivalUnit {
  x: number;
  y: number;
  z: number;
  h: number;
  v: number;
  i: number;
  f: boolean;
  out: boolean;
  b: number;
  hp: number;
  bc: number;
  level: RoadLevel;
  name: string;
  sp: number[];
  finTime: number;
  m: THREE.Group;
}

interface RaceRuntime {
  W: Array<[number, number, RoadLevel]>;
  L: number[];
  R: RivalUnit[];
  G: THREE.Group[];
  ty: EventType;
  routeName: string | null;
  routeLengthKm: number | null;
  cp: { ri: number; k: number } | null;
  ch: ChallengeEvent | null;
  laps: number;
  diff: number;
  sp: number[];
  driftSections: boolean[];
  driftBankedScore: number;
  driftTargets: { gold: number; silver: number; bronze: number };
  tl: number;
  i: number;
  s: 'cd' | 'go' | 'done';
  cd: number;
  n: number;
  t: number;
  fin: number;
  pos: number;
  place: number;
  d: number;
  ko: number;
}

interface Obstacle {
  x: number;
  z: number;
  r: number;
  m: THREE.Group;
  k: 'r' | 'c' | 's';
  hit: number;
  dx: number;
  dz: number;
  halfSpan?: number;
}

interface PursuitBreaker {
  x: number;
  z: number;
  m: THREE.Group;
  dn: boolean;
  rt: number;
}

const INTRO_STORIES = [
  'Fifteen crews. Four locked boroughs. One stolen Valken M-46 GTR.',
  'Cross impounded your locker. Sovereign took your keys.',
  'Take Port Vance back.',
];

const MILESTONES: Array<{ label: string; check: (e: RedlineEngine) => boolean }> = [
  { label: 'Wreck 3 cops', check: (e) => e.kills >= 3 },
  { label: 'Cost to state $25,000', check: (e) => e.costToState >= 25000 },
  { label: 'Survive 90 s', check: (e) => e.pursuitTime >= 90 },
  { label: 'Dodge 2 Roadblocks', check: (e) => e.roadblocksDodged >= 2 },
  { label: 'Trip a Pursuit Breaker', check: (e) => e.breakersTrippedInPursuit >= 1 },
  { label: 'Clock 2 Speed Cameras', check: (e) => e.speedCamsHitInPursuit >= 2 },
];

const _camTarget = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _mirrorLookTarget = new THREE.Vector3();
const _photoTarget = new THREE.Vector3();
const _photoForward = new THREE.Vector3();
const _photoRight = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

interface CarSheetEntry {
  carId: string;
  label: string;
  category: 'player' | 'civilian' | 'police';
  silhouette: AnyVehicleSilhouette;
  colorHex: number;
  bodyScale?: [number, number, number];
  kind: 'player' | 'traffic' | 'cop';
  manufacturer?: (typeof CARS)[number]['manufacturer'];
  spoiler?: boolean;
  copVariant?: CopVariant;
  hasRoofBeacon?: boolean;
  hasCargoBox?: boolean;
  isBus?: boolean;
}

const CAR_SHEET_ENTRIES: CarSheetEntry[] = [
  ...CARS.map((c) => ({
    carId: c.id,
    label: `${c.manufacturer} ${c.name}`,
    category: 'player' as const,
    silhouette: c.silhouette,
    colorHex: c.color,
    bodyScale: c.bodyScale,
    kind: 'player' as const,
    manufacturer: c.manufacturer,
    spoiler: c.spoiler ?? true,
  })),
  ...CIVILIAN_SPECS.map((c) => ({
    carId: c.id,
    label: c.label,
    category: 'civilian' as const,
    silhouette: c.silhouette,
    colorHex: c.colors[0],
    bodyScale: c.bodyScale,
    kind: 'traffic' as const,
    hasRoofBeacon: c.hasRoofBeacon,
    hasCargoBox: c.hasCargoBox,
    isBus: c.isBus,
  })),
  ...(Object.keys(COP_VARIANT_SPECS) as CopVariant[]).map((v) => {
    const p = COP_VARIANT_SPECS[v];
    return {
      carId: `cop-${p.variant}`,
      label: p.label,
      category: 'police' as const,
      silhouette: p.silhouette,
      colorHex: p.baseColor,
      bodyScale: p.bodyScale,
      kind: 'cop' as const,
      copVariant: p.variant,
      spoiler: p.spoiler,
    };
  }),
];

const CAR_SHEET_CAM_PRESETS: CarSheetCameraPreset[] = ['orbit', 'side', 'front', 'rear'];

export class RedlineEngine {
  private container: HTMLElement;
  private onSnapshot: (snap: HudSnapshot) => void;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private mats: SharedSceneMaterials;
  private audio: GameAudio;

  private ground: THREE.Mesh;
  private groundMats: GroundMaterialPack;
  private sky: THREE.Mesh;
  private skyDome: SkyDomeRig;
  private starfield: StarfieldRig;
  private moonRig: MoonRig;
  private streetLamps: StreetLampSystem;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private playerSpotLight: THREE.SpotLight;
  private playerSpotTarget: THREE.Object3D;
  private policeStrobeLight: THREE.PointLight;
  private pmrem: THREE.PMREMGenerator;
  private envSkyScene: THREE.Scene;
  private envSkyMat: THREE.MeshBasicMaterial;
  private envTopSphereMat: THREE.MeshBasicMaterial;
  private envGroundMat: THREE.MeshBasicMaterial;
  private envSunDisc: THREE.Mesh;
  private envSunDiscMat: THREE.MeshBasicMaterial;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private lastEnvRefreshMs = -99999;
  private lastEnvClockHour = NaN;
  private assetPipeline!: AssetPipeline;
  private loadedAssetIds: string[] = [];
  private failedAssetIds: string[] = [];
  private testGlbProp: THREE.Object3D | null = null;
  private _sunGlareDir = new THREE.Vector3();
  private _sunGlareWorld = new THREE.Vector3();
  private _camFwd = new THREE.Vector3();
  private dayNight: DayNightState;
  private highBeamsOn = false;
  private hudVisible = true;
  private lastHudInputSec = 0;
  private debugOpen = false;
  private debugTimeScaleClock: 1 | 10 | 60 = 1;
  private debugShowAi = false;
  private debugShowLampAudit = false;
  private debugSoundTest: EngineSoundType = 'v8';
  private skylineTex: THREE.CanvasTexture;
  private beam: THREE.Mesh;
  private water: THREE.Mesh;
  private bridges: THREE.Group[];
  private seaMeshes: THREE.Mesh[];
  private skywayGroup: THREE.Group;
  private tunnelGroup: THREE.Group;
  private stuntsGroup: THREE.Group;
  private landmarksGroup: THREE.Group;
  private highwayGantries: THREE.Group;
  private raceBarriers: THREE.Group[];
  private trafficSignals: TrafficSignalNode[];
  private sparks: SparkPool;
  private skids: SkidPool;
  private exhaustParticles: ExhaustNitroPool;
  private hidingBays: THREE.Group[] = [];
  private cityWorld: CityWorldSystem;
  private stations: THREE.Group[];
  private placeMeshes: THREE.Group[];
  private broadcastTower: THREE.Group;
  private lockdownGates: Array<{ boroughReq: number; mesh: THREE.Group }>;
  private buildingAssets: ReturnType<typeof createBuildingAssets>;
  private garageRoom: THREE.Group;
  private bgDefaultColor = new THREE.Color(0x090b10);
  private fogDefaultColor = new THREE.Color(0xb97e47);

  private playerMesh: THREE.Group;
  private lastVisualSignature = '';
  private menuCops: THREE.Group[] = [];
  private patrolCops: Array<{ x: number; z: number; ax: 0 | 1; dir: 1 | -1; v: number; hit: number; m: THREE.Group }> = [];
  private traffic: TrafficUnit[] = [];
  private cops: CopUnit[] = [];
  private beliefMap = new PursuitBeliefMap();
  private beliefDebugNodes: BeliefNode[] = Array.from({ length: 48 }, () => ({ x: 0, z: 0, score: 0 }));
  private beliefDebugNodeCount = 0;
  private pendingRoadblock: { plan: PredictiveRoadblockPlan; timer: number } | null = null;
  private lastRoadblockPos = 'none';
  private lastRoadblockAt = -999;
  private trafficFrameCounter = 0;
  private civAiMsAvg = 0;
  private civAiMsMax = 0;
  private sirenSourcesPool: Array<{ x: number; z: number }> = Array.from({ length: 8 }, () => ({ x: 0, z: 0 }));
  private activeSirenSources: Array<{ x: number; z: number }> = [];
  private streetRacer: StreetRacerEntity | null = null;
  private racerRollTimer = 0;
  private racerSpawnRolls: Array<{ timeSec: number; roll: number; spawned: boolean }> = [];
  private playerRecentSpeedMs = 0;
  private activeVehicleTris = 0;
  private lastRenderCalls = 0;
  private lastRenderTris = 0;
  private lastVehicleRenderCalls = 0;
  private lastVehicleRenderTris = 0;
  private lastVehLod0Avg = 0;
  private lastVehLod1Avg = 0;
  private lastVehLod2Avg = 0;
  private lastVehLod0Count = 0;
  private lastVehLod1Count = 0;
  private lastVehLod2Count = 0;
  private distantVehicles!: DistantVehicleInstancer;
  private shadowCandMeshes: THREE.Group[] = [];
  private shadowCandDistSq: number[] = [];
  private trafficAudioScratch: TrafficAudioInput[] = Array.from({ length: 6 }, () => ({
    x: 0,
    z: 0,
    vx: 0,
    vz: 0,
    speed: 0,
    engineType: 'i4',
    distSq: 1e9,
  }));
  private obstacles: Obstacle[] = [];
  private breakers = new Map<string, PursuitBreaker>();
  private heli: { x: number; z: number; y: number; sw: number; rm: boolean; hd: number; m: THREE.Group; rotor: THREE.Mesh } | null = null;

  private spikeMat = new THREE.MeshBasicMaterial({ color: 0x24242c });
  private coneGeo = new THREE.ConeGeometry(0.32, 0.85, 8);

  // Screen, Story & Cutscene state
  public save: SaveState;
  public settings: GameSettings;
  private mirrorCamera: THREE.PerspectiveCamera;
  private mirrorAspect = 3.2;
  private mirrorRect: MirrorViewportRect = { x: 0, y: 0, w: 260, h: 78 };
  private mirrorVisible = false;
  private cockpitRig: CockpitRig;
  private lookBackHeld = false;
  private manualGear = 1;
  private revLimiterActive = false;
  private shiftHint: 'up' | 'down' | null = null;
  private photoOrbitYaw = 0.72;
  private photoOrbitPitch = 0.24;
  private photoOrbitDist = 7.4;
  private photoPanX = 0;
  private photoPanY = 0.9;
  private photoPanZ = 0;
  private photoFov = 58;
  private photoClockHour = 17.0;
  private photoFilterPreset: PhotoFilterPreset = 'none';
  private photoVignette = 0.2;
  private photoSaturation = 1.0;
  private photoContrast = 1.0;
  private photoWarmth = 0.0;
  private photoLastSaved: string | null = null;
  private photoPrevTimeScale = 1;
  private photoPrevClockHour = 17.0;
  private photoPrevTimeLocked = false;
  private photoPrevFov = 65;
  private photoPrevHudVisible = true;
  private fpsFrames = 0;
  private fpsWindowStartMs = 0;
  private measuredFps = 0;
  private measuredFrameTimeMs = 0;
  private measuredRenderTimeMs = 0;
  private hardwareMaxAniso = 1;
  private activeShadowMapSize = 0;
  private postFx!: PostProcessingPipeline;
  public screen: GameScreenState = 'intro';
  private shopMode: ShopMode = 'safehouse';
  private overlayReturnTarget: 'menu' | 'playing' | 'paused' = 'menu';
  private introStage = 0;
  private introSubtitle = '';
  private introTimers: number[] = [];
  private prologueIndex = 0;
  private prologueStartPlayOnDone = false;
  private cutscene: CutsceneState | null = null;
  private cutsceneOnComplete: (() => void) | null = null;

  // Player 1 Physics & vehicle state
  private px = 0;
  private pz = 0;
  private py = 0;
  private pvy = 0;
  private pPitch = 0;
  private pLevel: RoadLevel = 0;
  private h = 0;
  private vx = 0;
  private vz = 0;
  private MV = 74;
  private AC = 1.04;
  private HD = 1.06;
  private NM = 1;
  private nit = 0.5;
  private hp = 100;
  private steer = 0;
  private bo = false;
  private dr = false;
  private drT = 0;
  private ch = 0;
  private fov = 65;
  private camInit = true;
  private shake = 0;
  private time = 0;
  private challengeCarOverride: number | null = null;
  private crashSfxCd = 0;
  private gasHeld = false;
  private currentGear = 1;
  private currentRpmRatio = 0.16;
  private drafting = false;
  private driftScore = 0;
  private driftChain = 1;
  private driftClearTimer = 0;
  private skidTimer = 0;
  private bodyRoll = 0;
  private bodyPitchDyn = 0;
  private suspBounce = 0;
  private slipIntensity = 0;
  private launchRpm = 0;
  private lastMinimapMs = 0;
  private exhaustParticleCd = 0;
  private nitroParticleCd = 0;
  private debugGarageBody: AnyVehicleSilhouette | null = null;
  private carSheetActive = false;
  private carSheetIndex = 0;
  private carSheetCamPreset: CarSheetCameraPreset = 'orbit';

  // Gamepad input state
  private gpStatus: GamepadStatus = { connected: false, label: '', isWheel: false };
  private gpSteer = 0;
  private gpGas = false;
  private gpBrake = false;
  private gpNitro = false;
  private gpDrift = false;
  private gpBreaker = false;
  private gpPrevUp = false;
  private gpPrevDown = false;
  private gpPrevPause = false;

  // Drag manual gearbox & lane-snapping
  private dragGear = 1;
  private shiftBoost = 0;
  private dragLane: 0 | 1 = 1;
  private dragBaseX = 0;
  private dragBaseZ = 0;
  private dragStripHeading = 0;
  private dragSteerPrev: -1 | 0 | 1 = 0;
  private dragRedlineTime = 0;
  private dragEngineBlown = false;

  // Pursuit state
  public heat = 0;
  private heatCd = 0;
  private bust = 0;
  private esc = 0;
  private timeScale = 1;
  private sbMeter = 0.5;
  private sbActive = false;
  private pursuitBreakerSlowmo = 0;
  private bounty = 0;
  private bountyTick = 0;
  public pursuitTime = 0;
  public costToState = 0;
  public kills = 0;
  public roadblocksDodged = 0;
  public speedCamsHitInPursuit = 0;
  public breakersTrippedInPursuit = 0;
  private roadblockAvoidCd = 0;
  private completedMilestonesInPursuit = new Set<number>();
  private activeMilestoneIdx = 0;
  private milestone: { label: string; check: (e: RedlineEngine) => boolean; done: boolean } | null = null;
  private cdActive = false;
  private cdTimer = 0;
  private cdTotal = 1;
  private backupCheck = 0;
  private backupWaveTimer = 0;
  private waveCount = 0;
  private rhinoTimer = 14;
  private obTimer = 20;
  private rrTimer = 30;
  private copHold = 0;
  private tireBlown = false;
  private heliLocked = false;
  private swoopTimer = 10;
  private dust = 0;
  private camFlash = 0;
  private camKey = '';
  private speedOffenceTimer = 0;
  private crossSpawned = false;
  private pinNotified = false;
  private lockToastCd = 0;

  // Race, GPS, Garages, Marker Picker & Finale state
  private race: RaceRuntime | null = null;
  private finaleActive = false;
  private goal: { x: number; z: number } | null = null;
  private gpsTarget: Omit<GpsTarget, 'dist'> | null = null;
  private gpsRoutePoints: Array<[number, number]> | null = null;
  private gpsRouteDistM: number | null = null;
  private gpsRouteKey = '';
  private gpsRouteLastX = NaN;
  private gpsRouteLastZ = NaN;
  private nearbyPlace: WorldPlace | null = null;
  private garageExitCooldown = 0;
  private markerPicker: MarkerPickerState | null = null;
  private stationList: Array<[number, number]> = [];
  private serviceTimer = 0;
  private gx0 = NaN;
  private gz0 = NaN;
  private garageVisPrev: boolean | null = null;

  public laps = 3;
  public difficulty = 1;
  public catchUp = true;

  // Transient UI overlays
  private toast: (ToastMessage & { ttl: number }) | null = null;
  private feedText: (ToastMessage & { ttl: number }) | null = null;
  private toastQueue: Array<ToastMessage & { ttl: number }> = [];
  private lastMusicKey = '';
  private musicToastT = 3.5;
  private raceResult: (RaceResultSnapshot & { ttl: number }) | null = null;
  private arrestSnap: (ArrestSnapshot & { ttl: number }) | null = null;

  // Inputs
  private keys: Record<string, boolean> = {};
  public touchLeft = false;
  public touchRight = false;
  public touchGas = false;
  public touchBrake = false;
  public touchNitro = false;
  public touchDrift = false;
  public touchBreaker = false;

  // Loop management
  private frameId = 0;
  private lastTs = 0;
  private acc = 0;
  private lastHudEmit = 0;
  private disposed = false;

  constructor(container: HTMLElement, onSnapshot: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.save = loadSave();
    this.settings = loadSettings();
    this.save.qualityPreset = this.settings.qualityPreset;
    this.audio = new GameAudio((ev) => {
      if (ev.type === 'track') {
        this.musicToastT = 4.0;
        this.emitSnapshot(true);
      } else if (ev.type === 'error') {
        this.notifyFeed(`Skipped unplayable track: ${ev.title}`, '#ff7a1a', 2.4);
      }
    });
    this.isSoftwareGl = detectSoftwareWebGL();

    const initW = container.clientWidth || window.innerWidth;
    const initH = container.clientHeight || window.innerHeight;
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    const initPr = this.getEffectivePixelRatio();
    this.renderer.setPixelRatio(initPr);
    this.renderer.setSize(initW, initH);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94 * this.settings.exposure;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.settings.qualityPreset !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
    this.renderer.domElement.dataset.testid = 'game-canvas';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const aspect = initW / Math.max(1, initH);
    this.camera = new THREE.PerspectiveCamera(65, aspect, 0.5, 950);
    computeMirrorViewport(initW, initH, this.mirrorRect);
    this.mirrorAspect = this.mirrorRect.w / Math.max(1, this.mirrorRect.h);
    this.mirrorCamera = new THREE.PerspectiveCamera(58, this.mirrorAspect, 0.5, 420);
    this.cockpitRig = createCockpitRig();
    this.camera.add(this.cockpitRig.group);
    this.scene.add(this.camera);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envSkyScene = new THREE.Scene();
    this.envSkyMat = new THREE.MeshBasicMaterial({ color: 0xb97e47, side: THREE.BackSide });
    this.envTopSphereMat = new THREE.MeshBasicMaterial({ color: 0x2c3d52, side: THREE.BackSide });
    this.envGroundMat = new THREE.MeshBasicMaterial({ color: 0x1b1d24, side: THREE.BackSide });
    this.envSunDiscMat = new THREE.MeshBasicMaterial({ color: 0xffd2a0 });
    const envHorizon = new THREE.Mesh(new THREE.SphereGeometry(20, 16, 10), this.envSkyMat);
    const envUpper = new THREE.Mesh(new THREE.SphereGeometry(19, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), this.envTopSphereMat);
    const envGround = new THREE.Mesh(
      new THREE.SphereGeometry(18.5, 16, 6, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
      this.envGroundMat,
    );
    this.envSunDisc = new THREE.Mesh(new THREE.CircleGeometry(3.2, 20), this.envSunDiscMat);
    this.envSunDisc.position.set(-6, 8, 12);
    this.envSunDisc.lookAt(0, 0, 0);
    this.envSkyScene.add(envHorizon, envUpper, envGround, this.envSunDisc);

    this.hardwareMaxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const maxAniso = resolveTextureAnisotropy(this.hardwareMaxAniso, this.settings.qualityPreset);
    this.dayNight = evaluateDayNightState(
      this.save.clockHour,
      this.save.sunsetTintStrength,
      this.save.moonPhaseIdx,
      this.save.moonBrightness,
    );
    // Initial sky reflection probe baked immediately from live time-of-day sky
    this.refreshEnvProbe(this.dayNight, true);
    this.scene.environmentIntensity = 0.45;
    this.scene.background = new THREE.Color(this.dayNight.skyHorizonHex);
    this.scene.fog = new THREE.Fog(this.dayNight.fogHex, this.dayNight.fogNear, this.dayNight.fogFar);

    this.hemiLight = new THREE.HemisphereLight(
      this.dayNight.ambientSkyHex,
      this.dayNight.ambientGroundHex,
      this.dayNight.ambientIntensity,
    );
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(this.dayNight.shadowLightHex, this.dayNight.shadowLightIntensity);
    this.sunLight.position.set(-45, 55, 65);
    this.applyShadowPreset(this.settings.qualityPreset);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 220;
    this.sunLight.shadow.camera.left = -68;
    this.sunLight.shadow.camera.right = 68;
    this.sunLight.shadow.camera.top = 68;
    this.sunLight.shadow.camera.bottom = -68;
    this.scene.add(this.sunLight, this.sunLight.target);

    this.playerSpotLight = new THREE.SpotLight(0xfff4d6, 0, 88, Math.PI / 4.2, 0.52, 1.4);
    this.playerSpotLight.castShadow = false;
    this.playerSpotTarget = new THREE.Object3D();
    this.scene.add(this.playerSpotLight, this.playerSpotTarget);
    this.playerSpotLight.target = this.playerSpotTarget;

    // 1 pooled police strobe PointLight (total dynamic lights <= 2 + 6 + 1 + 1 = 10)
    this.policeStrobeLight = new THREE.PointLight(0xff2a3d, 0, 52, 1.45);
    this.policeStrobeLight.castShadow = false;
    this.scene.add(this.policeStrobeLight);

    this.mats = createSharedMaterials();
    this.distantVehicles = new DistantVehicleInstancer(
      this.scene,
      this.mats.glowTex,
      this.mats.contactShadowMat,
    );
    this.assetPipeline = new AssetPipeline(this.renderer);

    this.skyDome = createSkyDomeRig(this.scene);
    this.starfield = createStarfieldPoints(this.scene, this.isSoftwareGl ? 320 : 760);
    this.moonRig = createMoonRig(this.scene, this.mats.glowTex, this.save.moonPhaseIdx, this.save.moonSeed);
    this.streetLamps = new StreetLampSystem(this.scene, this.mats.glowTex);

    const groundTex = createGroundTexture(maxAniso);
    const asphaltDetail = createAsphaltDetailTextures(maxAniso);
    this.groundMats = createGroundMaterials(groundTex, asphaltDetail);
    const groundGeo = new THREE.PlaneGeometry(BLOCK_SIZE * 24, BLOCK_SIZE * 24, 80, 80).rotateX(-Math.PI / 2);
    groundGeo.setAttribute('uv1', groundGeo.attributes.uv.clone());
    groundGeo.setAttribute(
      'color',
      new THREE.BufferAttribute(new Float32Array(groundGeo.attributes.position.count * 3), 3),
    );
    this.ground = new THREE.Mesh(
      groundGeo,
      this.settings.qualityPreset === 'low' ? this.groundMats.lowMat : this.groundMats.standardMat,
    );
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);

    this.skylineTex = createSkylineTexture();
    this.sky = new THREE.Mesh(
      new THREE.PlaneGeometry(1600, 200),
      new THREE.MeshBasicMaterial({
        map: this.skylineTex,
        transparent: true,
        fog: false,
        depthWrite: false,
      }),
    );
    this.sky.renderOrder = -1;
    this.scene.add(this.sky);

    this.beam = new THREE.Mesh(
      new THREE.CylinderGeometry(3, 3, 140, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffd08a,
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
        side: THREE.DoubleSide,
      }),
    );
    this.scene.add(this.beam);

    const bw = createBridgesAndWater(this.scene, this.mats.glowTex);
    this.water = bw.water;
    this.bridges = bw.bridges;
    this.seaMeshes = bw.seaMeshes;

    this.skywayGroup = createSkywayNetwork(this.scene, this.mats.glowTex);
    this.tunnelGroup = createHarborTunnel(this.scene, this.mats.glowTex);
    this.stuntsGroup = createStuntStructures(this.scene, this.mats.glowTex);
    this.landmarksGroup = createLandmarks(this.scene, this.mats.glowTex);
    this.highwayGantries = createHighwayGantries(this.scene);
    this.raceBarriers = createRaceBarrierPool(this.scene);
    this.trafficSignals = createTrafficSignalPool(this.scene, this.mats.glowTex);
    this.sparks = new SparkPool(this.scene, this.mats.glowTex);
    this.skids = new SkidPool(this.scene);
    this.exhaustParticles = new ExhaustNitroPool(this.scene, this.mats.glowTex);
    this.hidingBays = Array.from({ length: 10 }, () => {
      const b = createHidingBayMesh(this.mats.glowTex);
      this.scene.add(b);
      return b;
    });

    this.buildingAssets = createBuildingAssets(maxAniso);
    this.cityWorld = new CityWorldSystem(this.scene, this.buildingAssets, maxAniso);
    this.cityWorld.setBuildingCastShadows(
      !this.isSoftwareGl && getShadowPresetConfig(this.settings.qualityPreset).castBuildings,
    );
    this.postFx = new PostProcessingPipeline(
      this.renderer,
      this.scene,
      this.camera,
      this.isSoftwareGl,
    );
    this.postFx.setSize(initW, initH, initPr);
    this.postFx.applySettings(this.settings, this.settings.qualityPreset);
    this.stations = [0, 1, 2].map(() => createRepairStationMesh(this.scene, this.mats.glowTex));
    this.placeMeshes = WORLD_PLACES.map((p) => createWorldPlaceMesh(this.scene, p, this.mats.glowTex));
    this.broadcastTower = createBroadcastTowerMesh(this.scene, this.mats.glowTex);
    this.lockdownGates = [
      { boroughReq: 2, mesh: createGateMesh(this.scene, 210, 0, 0, false, 0xff2a3d) },
      { boroughReq: 3, mesh: createGateMesh(this.scene, 0, 0, 1134, true, 0xff2a3d) },
      { boroughReq: 4, mesh: createGateMesh(this.scene, -280, 0, -630, true, 0xff2a3d) },
    ];
    this.garageRoom = createGarageShowroom(this.scene, this.mats.glowTex);

    // Initial player car
    this.playerMesh = createCarGroup(this.scene, this.mats, CARS[0].color, 'player', {
      carId: CARS[0].id,
      brandId: CARS[0].manufacturer,
      bodyScale: CARS[0].bodyScale,
      silhouette: CARS[0].silhouette,
      spoiler: CARS[0].spoiler,
      quality: this.save.qualityPreset,
    });

    this.menuCops = [
      createCarGroup(this.scene, this.mats, 0xe9ecf2, 'cop', { copVariant: 'civic', quality: this.save.qualityPreset }),
      createCarGroup(this.scene, this.mats, 0x0b0d12, 'cop', { copVariant: 'cross', silhouette: 'exotic', bodyScale: [2.1, 0.59, 4.54], spoiler: true, quality: this.save.qualityPreset }),
    ];
    this.menuCops.forEach((m) => (m.visible = false));

    for (let i = 0; i < 12; i++) {
      const m = createCarGroup(this.scene, this.mats, 0xe9ecf2, 'cop', { copVariant: 'civic', quality: this.save.qualityPreset });
      setPatrolLightsOff(m);
      const pc = { x: 0, z: 0, ax: 0 as 0 | 1, dir: 1 as 1 | -1, v: 15, hit: 0, m };
      this.respawnTraffic(pc);
      this.patrolCops.push(pc);
    }

    for (let i = 0; i < 48; i++) {
      const civIdx = i % CIVILIAN_SPECS.length;
      const spec = CIVILIAN_SPECS[civIdx];
      const colorHex = spec.colors[i % spec.colors.length];
      const m = createCarGroup(this.scene, this.mats, colorHex, 'traffic', {
        carId: spec.id,
        silhouette: spec.silhouette,
        bodyScale: spec.bodyScale,
        hasRoofBeacon: spec.hasRoofBeacon,
        hasCargoBox: spec.hasCargoBox,
        isBus: spec.isBus,
        quality: this.save.qualityPreset,
      });
      const tc: TrafficUnit = {
        x: 0,
        z: 0,
        h: 0,
        ax: 0,
        dir: 1,
        lane: (i % 2) as 0 | 1,
        latCoord: 0,
        v: spec.baseSpeed,
        baseV: spec.baseSpeed,
        hit: 0,
        nm: 0,
        wrongWayCd: 0,
        highBeamT: 0,
        hazardT: 0,
        evadeT: 0,
        evadeOff: getLaneOffset((i % 2) as 0 | 1),
        evadePanic: 0,
        honkT: 0,
        honkCd: 0,
        laneChangeT: 0,
        turnedCellId: 999999,
        plannedCellId: 999999,
        plannedAction: 'straight',
        plannedNextAx: 0,
        plannedNextDir: 1,
        routeGoalGi: 0,
        routeGoalGj: 0,
        turnActive: false,
        turnT: 0,
        turnDuration: 20,
        turnP0X: 0,
        turnP0Z: 0,
        turnP1X: 0,
        turnP1Z: 0,
        turnP2X: 0,
        turnP2Z: 0,
        uturnActive: false,
        uturnT: 0,
        uturnCenterX: 0,
        uturnCenterZ: 0,
        uturnRadius: 6,
        uturnStartH: 0,
        uturnTargetDir: -1,
        civIdx,
        engineType: spec.engineType,
        mass: spec.mass,
        turnInd: 0,
        isYielding: false,
        overtakeT: 0,
        preOvertakeLane: 0,
        postOvertakePending: false,
        overtakeElapsed: 0,
        aiAccumDt: 0,
        m,
      };
      this.respawnTraffic(tc);
      this.traffic.push(tc);
    }

    this.audio.setMixVolumes({
      master: this.save.audioMaster,
      engine: this.save.audioEngineVol,
      music: this.save.audioMusicVol,
      police: this.save.audioPoliceVol,
    });
    this.audio.setMusicSettings({
      source: this.save.musicSource,
      crossfadeSec: this.save.musicCrossfadeSec,
      shuffle: this.save.musicShuffle,
      ducking: this.save.musicDucking,
      pursuitBehavior: this.save.musicPursuitBehavior,
    });
    this.syncLockdownGates(false);
    this.newGoal();
    this.applyCarVisuals();

    const params = new URLSearchParams(window.location.search);
    const previewParam = params.get('garagePreview') as AnyVehicleSilhouette | null;
    if (previewParam) {
      this.debugGarageBody = previewParam;
    }
    if (params.get('debug') === '1') {
      this.debugOpen = true;
    }
    const autoStart = params.get('autostart');
    const hourParam = params.get('hour');
    if (hourParam !== null && Number.isFinite(Number(hourParam))) {
      this.save.clockHour = normalizeClockHour(Number(hourParam));
      this.save.timeLocked = true;
    }
    if (autoStart === '1') {
      this.screen = 'playing';
      const posParam = params.get('pos');
      if (posParam) {
        const [sx, sz] = posParam.split(',').map(Number);
        this.px = Number.isFinite(sx) ? sx : 0;
        this.pz = Number.isFinite(sz) ? sz : 0;
      } else {
        this.px = 0;
        this.pz = 0;
      }
      this.py = groundHeight(this.px, this.pz);
      this.introStage = 3;
      this.save.modeChosen = true;
      this.save.prologueDone = true;
      this.cityWorld.resetCache();
      this.syncCityBlocks();
      this.updateTerrainMesh();
      for (const tc of this.traffic) this.respawnTraffic(tc);
      for (const pc of this.patrolCops) this.respawnTraffic(pc);
      this.syncBodyDataset();
    } else if (autoStart === 'garage') {
      this.px = 0;
      this.pz = 0;
      this.introStage = 3;
      this.save.modeChosen = true;
      this.save.prologueDone = true;
      this.ch = 0.68;
      this.screen = 'garage';
      if (params.get('carsheet') === '1') {
        this.carSheetActive = true;
      }
      this.lastVisualSignature = '';
      this.applyCarVisuals();
      this.syncBodyDataset();
    } else {
      this.px = 0;
      this.pz = -900;
      this.startIntroSequence();
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitSnapshot(true);
    this.scheduleNextFrame();
  }

  public setMinimapCanvas(canvas: HTMLCanvasElement | null): void {
    this.minimapCanvas = canvas;
  }

  private syncBodyDataset(): void {
    document.body.dataset.state = this.screen;
  }

  private say(text: string, color = '#ffffff', ttl = 1.5): void {
    this.toast = { text, color, ttl };
    this.toastQueue.unshift({ text, color, ttl });
    if (this.toastQueue.length > 3) this.toastQueue.length = 3;
  }

  private notifyFeed(text: string, color = '#ffd08a', ttl = 2.1): void {
    this.feedText = { text, color, ttl };
    this.toastQueue.unshift({ text, color, ttl });
    if (this.toastQueue.length > 3) this.toastQueue.length = 3;
  }

  private getActiveTrafficLimit(): number {
    const base =
      this.save.trafficDensity === 'low'
        ? 14
        : this.save.trafficDensity === 'high'
          ? 44
          : 28;
    const mult = getTimeTrafficMultiplier(this.dayNight.clockHour);
    return Math.max(8, Math.min(this.traffic.length, Math.round(base * mult)));
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    window.addEventListener('focus', this.handleFocus);
    document.addEventListener('visibilitychange', this.handleVisibility);
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('focus', this.handleFocus);
    document.removeEventListener('visibilitychange', this.handleVisibility);
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const pr = this.getEffectivePixelRatio();
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h);
    this.postFx.setSize(w, h, pr);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    computeMirrorViewport(w, h, this.mirrorRect);
  };

  private handleBlur = (): void => {
    this.clearHeldInputs();
    this.audio.setPausedState({ blurPaused: true });
  };

  private handleFocus = (): void => {
    if (!document.hidden) {
      this.audio.setPausedState({ blurPaused: false });
    }
  };

  private handleVisibility = (): void => {
    if (document.hidden) {
      this.clearHeldInputs();
      this.audio.setPausedState({ blurPaused: true });
    } else {
      this.audio.setPausedState({ blurPaused: false });
    }
  };

  private clearHeldInputs(): void {
    this.keys = {};
    this.lookBackHeld = false;
    this.touchLeft = false;
    this.touchRight = false;
    this.touchGas = false;
    this.touchBrake = false;
    this.touchNitro = false;
    this.touchDrift = false;
    this.touchBreaker = false;
  }

  private matchesAction(action: KeyActionId, normalizedKey: string): boolean {
    const bound = this.settings.keyBindings[action] ?? DEFAULT_KEY_BINDINGS[action];
    return bound === normalizedKey;
  }

  private isArrowBoundToAnotherAction(arrowKey: string, ownAction: KeyActionId): boolean {
    for (let i = 0; i < KEY_ACTION_META.length; i++) {
      const id = KEY_ACTION_META[i].id;
      if (id !== ownAction && this.settings.keyBindings[id] === arrowKey) return true;
    }
    return false;
  }

  private isActionHeld(action: KeyActionId): boolean {
    const bound = this.settings.keyBindings[action] ?? DEFAULT_KEY_BINDINGS[action];
    if (this.keys[bound]) return true;
    if (action === 'throttle' && !this.isArrowBoundToAnotherAction('arrowup', action) && this.keys.arrowup) {
      return true;
    }
    if (action === 'brake' && !this.isArrowBoundToAnotherAction('arrowdown', action) && this.keys.arrowdown) {
      return true;
    }
    if (action === 'steerLeft' && !this.isArrowBoundToAnotherAction('arrowleft', action) && this.keys.arrowleft) {
      return true;
    }
    if (action === 'steerRight' && !this.isArrowBoundToAnotherAction('arrowright', action) && this.keys.arrowright) {
      return true;
    }
    if (action === 'handbrake' && bound === 'shift' && this.keys.x) {
      return true;
    }
    return false;
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    // Allow typing inside online chat / racer name inputs cleanly
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const k = e.key === 'Spacebar' ? ' ' : e.key.toLowerCase();
    this.keys[k] = true;
    if (k.startsWith('arrow') || k === ' ' || k === 'tab') {
      if (this.screen !== 'menu' || k !== 'tab') e.preventDefault();
    }

    if (this.screen === 'intro') {
      if (this.introStage >= 2 && !this.save.modeChosen) return;
      this.advanceIntro();
      return;
    }

    if (this.screen === 'prologue') {
      if (k === 'enter' || k === ' ') this.advancePrologue();
      else if (k === 'escape') this.skipPrologue();
      return;
    }

    if (this.screen === 'cutscene') {
      if (k === 'enter' || k === ' ' || k === 'escape') this.skipCutscene();
      return;
    }

    this.lastHudInputSec = this.time;

    if (e.key === 'F4') {
      e.preventDefault();
      this.debugOpen = !this.debugOpen;
      this.emitSnapshot(true);
      return;
    }

    if (this.screen === 'photomode') {
      if (k === 'escape' || this.matchesAction('photoMode', k)) {
        e.preventDefault();
        this.exitPhotoMode();
      }
      return;
    }

    if (k === 'm' && this.screen === 'menu') {
      this.toggleMute();
      return;
    }

    if (
      this.matchesAction('nextTrack', k) &&
      (this.screen === 'playing' || this.screen === 'paused' || this.screen === 'garage')
    ) {
      this.skipRadioTrack();
      return;
    }

    if (this.screen === 'playing') {
      if (this.arrestSnap) {
        if ((k === 'enter' || k === ' ') && this.arrestSnap.ttl < 3.0) {
          this.dismissArrest();
        }
        return;
      }
      if (k === 'escape' || this.matchesAction('pause', k)) {
        this.pauseGame();
        return;
      }
      if (this.matchesAction('garage', k)) {
        this.openGarage(false, 'safehouse');
        return;
      }
      if (this.matchesAction('headlightsDuel', k)) {
        const srDist = this.streetRacer
          ? Math.hypot(this.streetRacer.x - this.px, this.streetRacer.z - this.pz)
          : 9999;
        const srBusy = Boolean(this.streetRacer && this.streetRacer.duel.phase !== 'cruising');
        if (resolveLKeyAction(Boolean(this.streetRacer), srBusy, srDist) === 'duel') {
          this.acceptStreetRacerDuel();
        } else {
          this.toggleHighBeams();
        }
        return;
      }
      if (this.matchesAction('cycleCamera', k)) {
        this.cycleCameraView();
        return;
      }
      if (this.matchesAction('lookBack', k)) {
        if (!this.lookBackHeld) {
          this.lookBackHeld = true;
          this.camInit = true;
          this.emitSnapshot(true);
        }
        return;
      }
      if (this.matchesAction('photoMode', k)) {
        this.enterPhotoMode();
        return;
      }
      if (this.matchesAction('enterShop', k) && this.nearbyPlace && this.heat === 0 && !this.race) {
        this.enterNearbyPlace();
        return;
      }
      if (this.matchesAction('worldMap', k) || (k === 'm' && !this.isArrowBoundToAnotherAction('m', 'worldMap'))) {
        e.preventDefault();
        this.refreshGpsRoute(true);
        this.openScreen('worldmap', 'playing');
        return;
      }
      if (this.race?.ty === 'drag' && this.race.s === 'go') {
        if (this.matchesAction('shiftUp', k)) this.shiftDragGear(1);
        else if (this.matchesAction('shiftDown', k)) this.shiftDragGear(-1);
        return;
      }
      if (this.settings.transmission === 'manual' && (!this.race || this.race.ty !== 'drag')) {
        if (this.matchesAction('shiftUp', k)) {
          this.shiftManualGear(1);
          return;
        }
        if (this.matchesAction('shiftDown', k)) {
          this.shiftManualGear(-1);
          return;
        }
      }
      if (!this.race) {
        if (this.matchesAction('lapsDown', k)) {
          this.adjustLaps(-1);
        } else if (this.matchesAction('lapsUp', k)) {
          this.adjustLaps(1);
        } else if (k === '-' || k === '=') {
          this.adjustDifficulty(k === '=' ? 0.05 : -0.05);
        } else if (this.matchesAction('catchUp', k)) {
          this.toggleCatchUp();
        }
      }
      return;
    }

    if (this.screen === 'paused') {
      if (k === 'escape' || this.matchesAction('pause', k)) {
        this.resumeGame();
      } else if (this.matchesAction('worldMap', k) || k === 'm') {
        e.preventDefault();
        this.refreshGpsRoute(true);
        this.openScreen('worldmap', 'paused');
      }
      return;
    }

    if (
      this.screen === 'garage' ||
      this.screen === 'worldmap' ||
      this.screen === 'career' ||
      this.screen === 'challenges' ||
      this.screen === 'rapsheet'
    ) {
      if (this.screen === 'garage') {
        if (k === 'c') {
          e.preventDefault();
          this.cycleCarSheet(e.shiftKey ? -1 : 1);
          return;
        }
        if (k === 'v' && this.carSheetActive) {
          e.preventDefault();
          this.cycleCarSheetCamPreset();
          return;
        }
        if ((k === '[' || k === ']') && this.carSheetActive) {
          e.preventDefault();
          this.cycleCarSheet(k === '[' ? -1 : 1);
          return;
        }
      }
      if (
        k === 'escape' ||
        (this.screen === 'garage' && this.matchesAction('garage', k)) ||
        (this.screen === 'worldmap' && (this.matchesAction('worldMap', k) || k === 'm'))
      ) {
        if (k === 'tab') e.preventDefault();
        this.closeOverlay();
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    const k = e.key === 'Spacebar' ? ' ' : e.key.toLowerCase();
    this.keys[k] = false;
    if (this.matchesAction('lookBack', k) && this.lookBackHeld) {
      this.lookBackHeld = false;
      this.camInit = true;
      this.emitSnapshot(true);
    }
  };

  private pollGamepad(): void {
    try {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      let gp: Gamepad | null = null;
      for (let i = 0; i < pads.length; i++) {
        if (pads[i] && pads[i]!.connected) {
          gp = pads[i];
          break;
        }
      }
      if (!gp) {
        if (this.gpStatus.connected) {
          this.gpStatus = { connected: false, label: '', isWheel: false };
          this.gpSteer = 0;
          this.gpGas = false;
          this.gpBrake = false;
          this.gpNitro = false;
          this.gpDrift = false;
          this.gpBreaker = false;
        }
        return;
      }
      const isWheel = /wheel|g29|g920|g923|thrustmaster|fanatec|moza|logitech/i.test(gp.id);
      this.gpStatus = { connected: true, label: gp.id.slice(0, 28), isWheel };

      const dz = this.save.gamepadDeadzone ?? 0.12;
      const rawSteer = gp.axes[0] ?? 0;
      this.gpSteer = Math.abs(rawSteer) < dz ? 0 : Math.max(-1, Math.min(1, rawSteer));

      const rtVal = gp.buttons[7]?.value ?? 0;
      const ltVal = gp.buttons[6]?.value ?? 0;
      const pedalAxis = isWheel && gp.axes.length >= 3 ? Math.max(0, -(gp.axes[2] ?? 0)) : 0;
      this.gpGas = rtVal > 0.15 || !!gp.buttons[0]?.pressed || pedalAxis > 0.15;
      this.gpBrake = ltVal > 0.15 || !!gp.buttons[2]?.pressed;
      this.gpNitro = !!gp.buttons[1]?.pressed || !!gp.buttons[3]?.pressed;
      this.gpDrift = !!gp.buttons[4]?.pressed;
      this.gpBreaker = !!gp.buttons[5]?.pressed;

      const pauseBtn = !!gp.buttons[9]?.pressed;
      if (pauseBtn && !this.gpPrevPause) {
        if (this.screen === 'playing') this.pauseGame();
        else if (this.screen === 'paused') this.resumeGame();
      }
      this.gpPrevPause = pauseBtn;

      if (this.race?.ty === 'drag' && this.race.s === 'go') {
        const up = !!gp.buttons[12]?.pressed || !!gp.buttons[5]?.pressed;
        const dn = !!gp.buttons[13]?.pressed || !!gp.buttons[4]?.pressed;
        if (up && !this.gpPrevUp) this.shiftDragGear(1);
        if (dn && !this.gpPrevDown) this.shiftDragGear(-1);
        this.gpPrevUp = up;
        this.gpPrevDown = dn;
      } else if (this.settings.transmission === 'manual' && this.screen === 'playing') {
        const up = !!gp.buttons[12]?.pressed;
        const dn = !!gp.buttons[13]?.pressed;
        if (up && !this.gpPrevUp) this.shiftManualGear(1);
        if (dn && !this.gpPrevDown) this.shiftManualGear(-1);
        this.gpPrevUp = up;
        this.gpPrevDown = dn;
      }
    } catch {
      // ignore insecure gamepad access
    }
  }

  // ==================== INTRO, PROLOGUE, CUTSCENES & MENU NAVIGATION ====================

  private startIntroSequence(): void {
    this.screen = 'intro';
    this.introStage = 0;
    this.introSubtitle = '';
    this.syncBodyDataset();
    this.clearIntroTimers();
    this.introTimers.push(window.setTimeout(() => this.setIntroStage(1), 2600));
  }

  private clearIntroTimers(): void {
    for (const id of this.introTimers) clearTimeout(id);
    this.introTimers = [];
  }

  private setIntroStage(stage: number): void {
    this.clearIntroTimers();
    this.introStage = stage;
    if (stage === 1) {
      this.introSubtitle = INTRO_STORIES[0];
      this.introTimers.push(
        window.setTimeout(() => {
          this.introSubtitle = INTRO_STORIES[1];
          this.emitSnapshot(true);
        }, 2600),
        window.setTimeout(() => {
          this.introSubtitle = INTRO_STORIES[2];
          this.emitSnapshot(true);
        }, 5200),
        window.setTimeout(() => this.setIntroStage(2), 7400),
      );
    } else if (stage === 2) {
      this.introSubtitle = '';
    }
    this.emitSnapshot(true);
  }

  private unlockAudio(): void {
    this.audio.unlock(
      () =>
        this.screen === 'playing' ||
        this.screen === 'menu' ||
        this.screen === 'garage' ||
        this.screen === 'career' ||
        this.screen === 'worldmap' ||
        this.screen === 'challenges' ||
        this.screen === 'rapsheet' ||
        this.screen === 'cutscene' ||
        this.screen === 'prologue',
    );
  }

  public advanceIntro(): void {
    if (this.screen !== 'intro') return;
    if (this.introStage < 2) {
      this.setIntroStage(2);
      return;
    }
    if (!this.save.modeChosen) return;
    this.clearIntroTimers();
    this.introStage = 3;
    this.unlockAudio();
    this.audio.playRev();
    this.camFlash = 0.7;
    if (!this.save.prologueDone) {
      this.prologueIndex = 0;
      this.prologueStartPlayOnDone = false;
      this.screen = 'prologue';
    } else {
      this.screen = 'menu';
    }
    this.syncBodyDataset();
    this.emitSnapshot(true);
  }

  public chooseGameMode(mode: 'career' | 'sandbox'): void {
    if (this.screen !== 'intro') return;
    const sandbox = mode === 'sandbox';
    this.save.modeChosen = true;
    this.save.openWorld = sandbox;
    this.save.openGarage = sandbox;
    if (sandbox) {
      this.save.prologueDone = true;
    }
    this.syncLockdownGates(false);
    persistSave(this.save);
    this.clearIntroTimers();
    this.introStage = 3;
    this.unlockAudio();
    this.audio.playRev();
    this.camFlash = 0.7;
    if (!this.save.prologueDone) {
      this.prologueIndex = 0;
      this.prologueStartPlayOnDone = false;
      this.screen = 'prologue';
    } else {
      this.screen = 'menu';
    }
    this.syncBodyDataset();
    this.emitSnapshot(true);
  }

  public openPrologue(startPlayingAfter = false): void {
    this.unlockAudio();
    this.prologueIndex = 0;
    this.prologueStartPlayOnDone = startPlayingAfter;
    this.screen = 'prologue';
    this.syncBodyDataset();
    this.emitSnapshot(true);
  }

  public advancePrologue(): void {
    if (this.screen !== 'prologue') return;
    if (this.prologueIndex < PROLOGUE_SCENES.length - 1) {
      this.prologueIndex += 1;
      this.emitSnapshot(true);
      return;
    }
    this.finishPrologue();
  }

  public skipPrologue(): void {
    if (this.screen !== 'prologue') return;
    this.finishPrologue();
  }

  private finishPrologue(): void {
    this.save.prologueDone = true;
    persistSave(this.save);
    if (this.prologueStartPlayOnDone) {
      this.startFreeRoam();
    } else {
      this.screen = 'menu';
      this.syncBodyDataset();
      this.emitSnapshot(true);
    }
  }

  public startCutscene(
    opts: Omit<CutsceneState, 'elapsed'>,
    onComplete: () => void,
  ): void {
    this.unlockAudio();
    this.clearHeldInputs();
    this.cutscene = { ...opts, elapsed: 0 };
    this.cutsceneOnComplete = onComplete;
    this.screen = 'cutscene';
    this.syncBodyDataset();
    this.emitSnapshot(true);
  }

  public skipCutscene(): void {
    if (this.screen !== 'cutscene') return;
    const cb = this.cutsceneOnComplete;
    this.cutscene = null;
    this.cutsceneOnComplete = null;
    if (cb) cb();
    else {
      this.screen = 'playing';
      this.syncBodyDataset();
      this.emitSnapshot(true);
    }
  }

  public openScreen(
    next: 'worldmap' | 'career' | 'challenges' | 'rapsheet' | 'menu',
    returnTo?: 'menu' | 'playing' | 'paused',
  ): void {
    this.unlockAudio();
    this.clearHeldInputs();
    if (returnTo) {
      this.overlayReturnTarget = returnTo;
    } else if (this.screen === 'menu' || this.screen === 'playing' || this.screen === 'paused') {
      this.overlayReturnTarget = this.screen;
    }
    this.screen = next;
    this.syncBodyDataset();
    this.emitSnapshot(true);
  }

  public closeOverlay(): void {
    if (this.screen === 'garage') {
      this.exitGarage();
      return;
    }
    const target = this.overlayReturnTarget;
    this.screen = target;
    if (target === 'playing') this.camInit = true;
    this.syncBodyDataset();
    this.emitSnapshot(true);
  }

  public startFreeRoam(spawnPos?: { x: number; z: number }): void {
    this.unlockAudio();
    this.clearHeldInputs();
    this.px = spawnPos?.x ?? 0;
    this.pz = spawnPos?.z ?? 0;
    this.pLevel = 0;
    this.py = groundHeight(this.px, this.pz);
    this.pvy = 0;
    this.pPitch = 0;
    this.h = 0;
    this.ch = 0;
    this.vx = 0;
    this.vz = 0;
    this.camInit = true;
    this.screen = 'playing';
    this.syncBodyDataset();
    this.applyCarVisuals();
    this.emitSnapshot(true);
  }

  public startEventFromMenu(type: EventType | 'blacklist'): void {
    this.startFreeRoam();
    if (type === 'blacklist') {
      this.startBlacklistEvent();
    } else {
      this.startRace(type, null);
    }
  }

  public openGarage(fromMenu: boolean, mode: ShopMode = 'safehouse'): void {
    this.unlockAudio();
    this.shopMode = mode;
    this.overlayReturnTarget = fromMenu ? 'menu' : 'playing';
    this.clearHeldInputs();
    if (mode === 'safehouse' && this.tireBlown) {
      this.tireBlown = false;
      this.notifyFeed('Safehouse bay: tires repaired', '#7fe6ff', 1.8);
    }
    this.ch = 0.65;
    this.screen = 'garage';
    this.syncBodyDataset();
    this.emitSnapshot(true);
  }

  public enterNearbyPlace(): void {
    if (!this.nearbyPlace) return;
    if (this.nearbyPlace.kind === 'safehouse' && this.heat === 0) {
      this.save.hs[this.save.sel] = 0;
      this.tireBlown = false;
      persistSave(this.save);
    }
    this.openGarage(false, this.nearbyPlace.kind);
  }

  public exitGarage(): void {
    if (this.debugGarageBody !== null || this.carSheetActive) {
      this.debugGarageBody = null;
      this.carSheetActive = false;
      this.lastVisualSignature = '';
      this.applyCarVisuals();
    }
    if (this.overlayReturnTarget === 'menu') {
      this.screen = 'menu';
    } else {
      this.garageExitCooldown = 3.5;
      this.vx = 0;
      this.vz = 0;
      this.screen = 'playing';
      this.camInit = true;
    }
    this.syncBodyDataset();
    this.emitSnapshot(true);
  }

  public setDebugGarageBody(sil: AnyVehicleSilhouette | null): void {
    this.debugGarageBody = sil;
    this.carSheetActive = false;
    this.lastVisualSignature = '';
    this.applyCarVisuals();
    this.emitSnapshot(true);
  }

  public setCarSheetActive(active: boolean): void {
    this.carSheetActive = active;
    if (active) {
      this.debugGarageBody = null;
      if (!this.debugOpen) this.debugOpen = true;
    }
    this.lastVisualSignature = '';
    this.applyCarVisuals();
    this.emitSnapshot(true);
  }

  public cycleCarSheet(delta = 1): void {
    const total = CAR_SHEET_ENTRIES.length;
    if (!this.carSheetActive) {
      this.carSheetActive = true;
      this.debugGarageBody = null;
      this.carSheetIndex = ((this.save.sel + delta) % total + total) % total;
      if (!this.debugOpen) this.debugOpen = true;
    } else {
      this.carSheetIndex = ((this.carSheetIndex + delta) % total + total) % total;
    }
    this.lastVisualSignature = '';
    this.applyCarVisuals();
    this.emitSnapshot(true);
  }

  public setCarSheetCamPreset(preset: CarSheetCameraPreset): void {
    this.carSheetCamPreset = preset;
    this.emitSnapshot(true);
  }

  public cycleCarSheetCamPreset(): void {
    const idx = CAR_SHEET_CAM_PRESETS.indexOf(this.carSheetCamPreset);
    this.carSheetCamPreset = CAR_SHEET_CAM_PRESETS[(idx + 1) % CAR_SHEET_CAM_PRESETS.length];
    this.emitSnapshot(true);
  }

  public pauseGame(): void {
    if (this.screen !== 'playing') return;
    this.clearHeldInputs();
    this.screen = 'paused';
    this.audio.setPausedState({ appPaused: true });
    this.syncBodyDataset();
    this.emitSnapshot(true);
  }

  public resumeGame(): void {
    if (this.screen !== 'paused') return;
    this.clearHeldInputs();
    this.screen = 'playing';
    this.audio.setPausedState({ appPaused: false });
    this.syncBodyDataset();
    this.emitSnapshot(true);
  }

  public returnToMainMenu(): void {
    if (this.race) this.endRace();
    this.finaleActive = false;
    this.markerPicker = null;
    this.challengeCarOverride = null;
    this.applyCarVisuals();
    this.clearCops();
    this.heat = 0;
    this.cdActive = false;
    this.px = 0;
    this.pz = -900;
    this.pLevel = 0;
    this.vx = 0;
    this.vz = 0;
    this.screen = 'menu';
    this.syncBodyDataset();
    this.emitSnapshot(true);
  }

  public abandonActiveRace(): void {
    if (this.race) {
      this.endRace();
      this.notifyFeed('Event abandoned', '#ff7a1a');
    }
    if (this.finaleActive) {
      this.finaleActive = false;
      this.gpsTarget = null;
      this.clearCops();
      this.heat = 0;
    }
    this.resumeGame();
  }

  public restartActiveRace(): void {
    if (this.finaleActive) {
      this.resumeGame();
      this.startSovereignFinale();
      return;
    }
    if (!this.race) return;
    const { ty, cp, ch, routeName } = this.race;
    const matchedRoute = routeName ? NAMED_ROUTES.find((r) => r.name === routeName) ?? null : null;
    this.endRace();
    this.resumeGame();
    this.startRace(ty, cp, ch, matchedRoute);
  }

  public toggleMute(): void {
    this.audio.toggleMute();
    this.emitSnapshot(true);
  }

  public toggleRadioMute(): void {
    this.audio.toggleRadioMute();
    this.emitSnapshot(true);
  }

  public skipRadioTrack(): void {
    this.audio.skipTrack();
    this.musicToastT = 4.0;
    this.emitSnapshot(true);
  }

  public prevRadioTrack(): void {
    this.audio.prevTrack();
    this.musicToastT = 4.0;
    this.emitSnapshot(true);
  }

  public toggleMyMusicPause(): void {
    this.audio.toggleMyMusicPause();
    this.emitSnapshot(true);
  }

  public setMusicConfig(patch: {
    source?: MusicSourceMode;
    crossfadeSec?: number;
    shuffle?: boolean;
    ducking?: boolean;
    pursuitBehavior?: MusicPursuitBehavior;
  }): void {
    if (patch.source !== undefined) this.save.musicSource = patch.source;
    if (patch.crossfadeSec !== undefined) {
      this.save.musicCrossfadeSec = Math.max(0, Math.min(5, +patch.crossfadeSec.toFixed(1)));
    }
    if (patch.shuffle !== undefined) this.save.musicShuffle = patch.shuffle;
    if (patch.ducking !== undefined) this.save.musicDucking = patch.ducking;
    if (patch.pursuitBehavior !== undefined) this.save.musicPursuitBehavior = patch.pursuitBehavior;
    this.audio.setMusicSettings({
      source: this.save.musicSource,
      crossfadeSec: this.save.musicCrossfadeSec,
      shuffle: this.save.musicShuffle,
      ducking: this.save.musicDucking,
      pursuitBehavior: this.save.musicPursuitBehavior,
    });
    this.musicToastT = 4.0;
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public async pickMusicFiles(): Promise<MusicAddResult> {
    this.unlockAudio();
    const res = await this.audio.getMyMusicSource().pickFiles();
    await this.audio.refreshMyMusicLibrary();
    if (res.added > 0 && this.save.musicSource !== 'my_music') {
      this.save.musicSource = 'my_music';
      this.audio.setMusicSettings({ source: 'my_music' });
      persistSave(this.save);
    }
    this.musicToastT = 4.0;
    this.emitSnapshot(true);
    return res;
  }

  public async pickMusicFolder(): Promise<MusicAddResult> {
    this.unlockAudio();
    const res = await this.audio.getMyMusicSource().pickFolder();
    await this.audio.refreshMyMusicLibrary();
    if (res.added > 0 && this.save.musicSource !== 'my_music') {
      this.save.musicSource = 'my_music';
      this.audio.setMusicSettings({ source: 'my_music' });
      persistSave(this.save);
    }
    this.musicToastT = 4.0;
    this.emitSnapshot(true);
    return res;
  }

  public async clearMusicLibrary(): Promise<void> {
    await this.audio.clearMyMusicLibrary();
    this.emitSnapshot(true);
  }

  public setTrafficDensity(density: TrafficDensity): void {
    this.save.trafficDensity = density;
    persistSave(this.save);
    this.notifyFeed(`Traffic density: ${density.toUpperCase()}`, '#ffd08a');
    this.emitSnapshot(true);
  }

  public setGamepadDeadzone(dz: number): void {
    this.save.gamepadDeadzone = Math.max(0.02, Math.min(0.4, +dz.toFixed(2)));
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public setPlayerName(name: string): void {
    const clean = name.trim().slice(0, 18) || 'MostWanted';
    this.save.playerName = clean;
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public toggleHighBeams(): void {
    this.highBeamsOn = !this.highBeamsOn;
    this.notifyFeed(this.highBeamsOn ? 'High Beams ON' : 'High Beams OFF', '#fff2d0', 1.1);
    this.emitSnapshot(true);
  }

  public toggleHudVisible(): void {
    this.hudVisible = !this.hudVisible;
    this.emitSnapshot(true);
  }

  private getEffectivePixelRatio(): number {
    const base = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    return Math.max(0.75, Math.min(2.5, base * this.settings.renderScale));
  }

  private applyShadowPreset(preset: QualityPreset): void {
    const cfg = getShadowPresetConfig(preset);
    const maxTex = this.renderer.capabilities.maxTextureSize || 2048;
    const targetRes = cfg.mapSize > 0 ? Math.min(cfg.mapSize, maxTex) : 0;
    const enabled = !this.isSoftwareGl && targetRes > 0;
    this.renderer.shadowMap.enabled = enabled;
    this.renderer.shadowMap.type = cfg.softPcf ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.sunLight.castShadow = enabled;
    this.activeShadowMapSize = enabled ? targetRes : 0;
    if (enabled) {
      this.sunLight.shadow.radius = cfg.radius;
      this.sunLight.shadow.bias = cfg.bias;
      this.sunLight.shadow.normalBias = cfg.normalBias;
      const sc = this.sunLight.shadow.camera;
      sc.left = -cfg.frustum;
      sc.right = cfg.frustum;
      sc.top = cfg.frustum;
      sc.bottom = -cfg.frustum;
      sc.near = 10;
      sc.far = 260;
      sc.updateProjectionMatrix();
      if (this.sunLight.shadow.mapSize.x !== targetRes || this.sunLight.shadow.mapSize.y !== targetRes) {
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
        this.sunLight.shadow.mapSize.set(targetRes, targetRes);
      }
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.cityWorld?.setBuildingCastShadows(enabled && cfg.castBuildings);
  }

  private applyTextureAnisotropy(preset: QualityPreset): void {
    const aniso = resolveTextureAnisotropy(this.hardwareMaxAniso, preset);
    const apply = (tex: THREE.Texture | null | undefined) => {
      if (tex && tex.anisotropy !== aniso) {
        tex.anisotropy = aniso;
        tex.needsUpdate = true;
      }
    };
    apply(this.groundMats.standardMat.map);
    apply(this.groundMats.standardMat.normalMap);
    apply(this.groundMats.standardMat.roughnessMap);
    apply(this.groundMats.lowMat.map);
    this.cityWorld.setTextureAnisotropy(aniso);
  }

  private syncRenderScale(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const pr = this.getEffectivePixelRatio();
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h);
    this.postFx.setSize(w, h, pr);
  }

  public setRenderScale(scale: number): void {
    const next = clampRenderScale(scale, this.settings.renderScale);
    if (Math.abs(next - this.settings.renderScale) < 0.001) return;
    this.settings = { ...this.settings, renderScale: next };
    persistSettings(this.settings);
    this.syncRenderScale();
    this.emitSnapshot(true);
  }

  public setExposure(exposure: number): void {
    const next = clampExposure(exposure, this.settings.exposure);
    if (Math.abs(next - this.settings.exposure) < 0.001) return;
    this.settings = { ...this.settings, exposure: next };
    persistSettings(this.settings);
    this.emitSnapshot(true);
  }

  public setAaMode(aaMode: AntiAliasMode): void {
    if (this.settings.aaMode === aaMode) return;
    this.settings = { ...this.settings, aaMode };
    persistSettings(this.settings);
    this.postFx.applySettings(this.settings, this.settings.qualityPreset);
    this.emitSnapshot(true);
  }

  public setPostFxOption(partial: Partial<PostFxSettings>): void {
    this.settings = {
      ...this.settings,
      postFx: {
        ...this.settings.postFx,
        ...partial,
      },
    };
    persistSettings(this.settings);
    this.postFx.applySettings(this.settings, this.settings.qualityPreset);
    this.emitSnapshot(true);
  }

  public setQualityPreset(preset: QualityPreset): void {
    const changed = this.settings.qualityPreset !== preset;
    this.settings = applyGraphicsPresetToSettings(this.settings, preset);
    persistSettings(this.settings);
    this.save.qualityPreset = preset;
    persistSave(this.save);
    this.applyShadowPreset(preset);
    this.applyTextureAnisotropy(preset);
    this.ground.material = preset === 'low' ? this.groundMats.lowMat : this.groundMats.standardMat;
    this.syncRenderScale();
    this.postFx.applySettings(this.settings, preset);
    this.refreshEnvProbe(this.dayNight, true);
    if (changed) {
      this.lastVisualSignature = '';
      this.applyCarVisuals();
      for (const tc of this.traffic) {
        const spec = CIVILIAN_SPECS[tc.civIdx];
        if (!spec) continue;
        const ud = tc.m.userData as CarMeshUserData | undefined;
        const oldColor = ud?.baseColorHex ?? ud?.bodyMat?.color?.getHex() ?? spec.colors[0];
        disposeCarGroup(this.scene, tc.m, this.mats);
        tc.m = createCarGroup(this.scene, this.mats, oldColor, 'traffic', {
          carId: spec.id,
          silhouette: spec.silhouette,
          bodyScale: spec.bodyScale,
          hasRoofBeacon: spec.hasRoofBeacon,
          hasCargoBox: spec.hasCargoBox,
          isBus: spec.isBus,
          quality: preset,
        });
      }
      for (const pc of this.patrolCops) {
        disposeCarGroup(this.scene, pc.m, this.mats);
        pc.m = createCarGroup(this.scene, this.mats, 0xe9ecf2, 'cop', {
          copVariant: 'civic',
          quality: preset,
        });
        setPatrolLightsOff(pc.m);
      }
      this.syncCityBlocks();
    }
    this.emitSnapshot(true);
  }

  public setClockHour(hour: number): void {
    this.save.clockHour = normalizeClockHour(hour);
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public adjustClockHour(delta: number): void {
    this.setClockHour(this.save.clockHour + delta);
  }

  public setDayLengthMin(minutes: number): void {
    this.save.dayLengthMin = Math.max(4, Math.min(60, Math.round(minutes)));
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public setTimeLocked(locked: boolean): void {
    this.save.timeLocked = locked;
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public setMoonPhase(phaseIdx: number): void {
    this.save.moonPhaseIdx = ((Math.round(phaseIdx) % 8) + 8) % 8;
    this.moonRig.setPhaseSeed(this.save.moonPhaseIdx, this.save.moonSeed);
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public setSunsetTintStrength(strength: number): void {
    this.save.sunsetTintStrength = Math.max(0, Math.min(0.35, +strength.toFixed(2)));
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public setHudOpacity(opacity: number): void {
    this.save.hudOpacity = Math.max(0.3, Math.min(1.0, +opacity.toFixed(2)));
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public setHudAutoFade(autoFade: boolean): void {
    this.save.hudAutoFade = autoFade;
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public setDebugTimeScaleClock(scale: 1 | 10 | 60): void {
    this.debugTimeScaleClock = scale;
    this.emitSnapshot(true);
  }

  public setDebugShowAi(show: boolean): void {
    this.debugShowAi = show;
    this.emitSnapshot(true);
  }

  public setDebugShowLampAudit(show: boolean): void {
    this.debugShowLampAudit = show;
    this.emitSnapshot(true);
  }

  public setMoonBrightness(brightness: number): void {
    this.save.moonBrightness = Math.max(0.4, Math.min(1.6, +brightness.toFixed(2)));
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public setReduceFlashing(val: boolean): void {
    this.save.reduceFlashing = val;
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public setDrivingAssist(val: boolean): void {
    this.save.drivingAssist = val;
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public setOpenWorld(val: boolean): void {
    this.save.openWorld = val;
    this.syncLockdownGates(this.screen === 'garage');
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public setOpenGarage(val: boolean): void {
    this.save.openGarage = val;
    if (!val && !isCarSelectable(this.save, this.save.sel, false)) {
      const firstValid = this.save.own.findIndex((o, idx) => o && !this.save.ip[idx]);
      this.save.sel = firstValid >= 0 ? firstValid : 0;
      this.applyCarVisuals();
    }
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public setAudioMix(patch: {
    master?: number;
    engine?: number;
    music?: number;
    police?: number;
  }): void {
    if (patch.master !== undefined) {
      this.save.audioMaster = Math.max(0, Math.min(1, +patch.master.toFixed(2)));
    }
    if (patch.engine !== undefined) {
      this.save.audioEngineVol = Math.max(0, Math.min(1, +patch.engine.toFixed(2)));
    }
    if (patch.music !== undefined) {
      this.save.audioMusicVol = Math.max(0, Math.min(1, +patch.music.toFixed(2)));
    }
    if (patch.police !== undefined) {
      this.save.audioPoliceVol = Math.max(0, Math.min(1, +patch.police.toFixed(2)));
    }
    this.audio.setMixVolumes({
      master: this.save.audioMaster,
      engine: this.save.audioEngineVol,
      music: this.save.audioMusicVol,
      police: this.save.audioPoliceVol,
    });
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public importSaveState(imported: SaveState): void {
    this.save = normalizeSaveState(imported);
    persistSave(this.save);
    this.audio.setMixVolumes({
      master: this.save.audioMaster,
      engine: this.save.audioEngineVol,
      music: this.save.audioMusicVol,
      police: this.save.audioPoliceVol,
    });
    this.syncLockdownGates(this.screen === 'garage');
    this.lastVisualSignature = '';
    this.applyCarVisuals();
    this.updateDayNightAtmosphere(0, this.screen === 'garage');
    this.emitSnapshot(true);
  }

  public closeDebugPanel(): void {
    this.debugOpen = false;
    this.emitSnapshot(true);
  }

  public debugWarpTo(x: number, z: number): void {
    this.px = x;
    this.pz = z;
    this.pLevel = 0;
    this.py = groundHeight(x, z);
    this.vx = 0;
    this.vz = 0;
    this.h = 0;
    this.ch = 0;
    this.gx0 = NaN;
    this.gz0 = NaN;
    this.cityWorld.resetCache();
    this.syncCityBlocks();
    this.updateTerrainMesh();
    for (const tc of this.traffic) this.respawnTraffic(tc);
    for (const pc of this.patrolCops) this.respawnTraffic(pc);
    this.emitSnapshot(true);
  }

  public setDebugSoundTest(engineType: EngineSoundType): void {
    this.debugSoundTest = engineType;
    this.emitSnapshot(true);
  }

  public playDebugSoundTest(engineType?: EngineSoundType): void {
    const target = engineType ?? this.debugSoundTest;
    this.debugSoundTest = target;
    this.unlockAudio();
    this.audio.playTestEngineTone(target);
    this.notifyFeed(`Engine test: ${target}`, '#7fe6ff', 1.4);
    this.emitSnapshot(true);
  }

  public debugSpawnStreetRacer(): void {
    if (this.screen !== 'playing' && this.screen !== 'paused') return;
    if (this.heat > 0) {
      this.clearCops();
      this.heat = 0;
    }
    if (this.streetRacer) this.despawnStreetRacer();
    this.spawnStreetRacerEntity();
    this.notifyFeed('Debug: Spawned Street Racer ahead', '#7fe6ff', 2.0);
    this.emitSnapshot(true);
  }

  public debugTriggerHeat(heatLevel: number): void {
    const target = Math.max(0, Math.min(6, Math.round(heatLevel)));
    if (target === 0) {
      this.heat = 0;
      this.tireBlown = false;
      this.cdActive = false;
      this.clearCops();
      this.beliefMap.clear();
      this.notifyFeed('Debug: Pursuit cleared', '#7fe6ff', 1.6);
      this.emitSnapshot(true);
      return;
    }
    this.despawnStreetRacer();
    if (this.heat === 0) {
      this.startWanted(target);
    }
    this.heat = target;
    this.cdActive = false;
    this.beliefMap.recordSighting(this.px, this.pz, 1.0);
    if (this.cops.length === 0) this.spawnCop();
    if (target >= 3 && !this.cops.some((c) => c.rh)) this.spawnRhino();
    this.notifyFeed(`Debug: Heat ${target}★ active`, '#ff7a1a', 1.8);
    this.emitSnapshot(true);
  }

  public debugRespawnTraffic(): void {
    for (const c of this.traffic) this.respawnTraffic(c);
    for (const pc of this.patrolCops) this.respawnTraffic(pc);
    this.notifyFeed('Debug: Traffic respawned', '#ffd08a', 1.6);
    this.emitSnapshot(true);
  }

  public adjustLaps(delta: number): void {
    this.laps = Math.max(1, Math.min(8, this.laps + delta));
    this.notifyFeed(`Circuit laps: ${this.laps}`, '#ffd08a');
    this.emitSnapshot(true);
  }

  public adjustDifficulty(delta: number): void {
    this.difficulty = Math.max(0.85, Math.min(1.2, +(this.difficulty + delta).toFixed(2)));
    this.notifyFeed(`Rival speed x${this.difficulty}`, '#ffd08a');
    this.emitSnapshot(true);
  }

  public toggleCatchUp(): void {
    this.catchUp = !this.catchUp;
    this.notifyFeed(`Catch-up ${this.catchUp ? 'on' : 'off'}`, '#ffd08a');
    this.emitSnapshot(true);
  }

  private refreshGpsRoute(force = false): void {
    if (!this.gpsTarget) {
      this.gpsRoutePoints = null;
      this.gpsRouteDistM = null;
      this.gpsRouteKey = '';
      this.gpsRouteLastX = NaN;
      this.gpsRouteLastZ = NaN;
      return;
    }
    const key = `${this.gpsTarget.id}:${this.gpsTarget.x}:${this.gpsTarget.z}`;
    const moved =
      Number.isFinite(this.gpsRouteLastX) && Number.isFinite(this.gpsRouteLastZ)
        ? Math.hypot(this.px - this.gpsRouteLastX, this.pz - this.gpsRouteLastZ)
        : 1e9;
    if (!force && key === this.gpsRouteKey && moved < 32) {
      return;
    }
    const solved = computeRoadGpsRoute(
      this.px,
      this.pz,
      this.pLevel,
      this.gpsTarget.x,
      this.gpsTarget.z,
      0,
    );
    this.gpsRoutePoints = solved.points;
    this.gpsRouteDistM = solved.distanceM;
    this.gpsRouteKey = key;
    this.gpsRouteLastX = this.px;
    this.gpsRouteLastZ = this.pz;
  }

  public setGpsTarget(target: Omit<GpsTarget, 'dist'> | null, closeMap = false): void {
    this.gpsTarget = target;
    this.refreshGpsRoute(true);
    if (target) {
      this.notifyFeed(`GPS set: ${target.name}`, '#7fe6ff', 1.8);
      if (closeMap) {
        if (this.overlayReturnTarget === 'menu') {
          this.startFreeRoam();
          return;
        }
        this.screen = 'playing';
        this.camInit = true;
        this.syncBodyDataset();
      }
    } else {
      this.notifyFeed('GPS route cleared', '#ffd08a', 1.4);
    }
    this.emitSnapshot(true);
  }

  public shiftDragGear(delta: 1 | -1): void {
    if (!this.race || this.race.ty !== 'drag' || this.race.s !== 'go') return;
    const fx = Math.sin(this.h);
    const fz = Math.cos(this.h);
    const vf = this.vx * fx + this.vz * fz;
    const res = evaluateGearShift(vf, this.dragGear, delta);
    if (res.nextGear !== this.dragGear) {
      this.dragGear = res.nextGear;
      this.audio.playShift(res.perfectShift);
      if (res.perfectShift) {
        this.shiftBoost = 0.85;
        this.say('Perfect shift!', '#7fe6ff', 1.0);
      }
      this.emitSnapshot(true);
    }
  }

  public setCameraView(view: CameraViewMode): void {
    this.settings.cameraView = view;
    this.camInit = true;
    persistSettings(this.settings);
    this.notifyFeed(`Camera: ${CAMERA_VIEW_LABELS[view]}`, '#7fe6ff', 1.4);
    this.emitSnapshot(true);
  }

  public cycleCameraView(): void {
    this.setCameraView(cycleCameraView(this.settings.cameraView));
  }

  public setTransmission(mode: TransmissionMode): void {
    if (this.settings.transmission === mode) return;
    this.settings.transmission = mode;
    if (mode === 'manual') {
      this.manualGear = Math.max(1, Math.min(6, this.currentGear));
    } else {
      this.revLimiterActive = false;
      this.shiftHint = null;
    }
    persistSettings(this.settings);
    const upL = formatKeyLabel(this.settings.keyBindings.shiftUp);
    const dnL = formatKeyLabel(this.settings.keyBindings.shiftDown);
    this.notifyFeed(
      `Transmission: ${mode === 'manual' ? `Manual (${upL}/${dnL})` : 'Automatic'}`,
      '#7fe6ff',
      1.6,
    );
    this.emitSnapshot(true);
  }

  public shiftManualGear(delta: 1 | -1): void {
    if (this.screen !== 'playing' || this.settings.transmission !== 'manual') return;
    if (this.race?.ty === 'drag') return;
    const fx = Math.sin(this.h);
    const fz = Math.cos(this.h);
    const vf = this.vx * fx + this.vz * fz;
    const res = evaluateGearShift(vf, this.manualGear, delta);
    if (res.nextGear !== this.manualGear) {
      this.manualGear = res.nextGear;
      this.audio.playShift(res.perfectShift);
      if (res.perfectShift) {
        this.shiftBoost = 0.7;
        this.say('Perfect shift!', '#7fe6ff', 1.0);
      }
      this.emitSnapshot(true);
    }
  }

  public setKeyBinding(
    action: KeyActionId,
    rawKey: string,
    swapOnConflict = false,
  ): { applied: boolean; conflictAction: KeyActionId | null } {
    const normalized = normalizeKeyInput(rawKey);
    if (!normalized) return { applied: false, conflictAction: null };
    const res = applyKeyRebind(this.settings.keyBindings, action, normalized, swapOnConflict);
    if (res.applied) {
      this.settings = { ...this.settings, keyBindings: res.bindings };
      persistSettings(this.settings);
      this.emitSnapshot(true);
    }
    return { applied: res.applied, conflictAction: res.conflictAction };
  }

  public resetKeyBindings(): void {
    this.settings = { ...this.settings, keyBindings: { ...DEFAULT_KEY_BINDINGS } };
    persistSettings(this.settings);
    this.notifyFeed('Controls reset to defaults', '#7fe6ff', 1.6);
    this.emitSnapshot(true);
  }

  public enterPhotoMode(): void {
    if (this.screen !== 'playing') return;
    this.photoPrevTimeScale = this.timeScale;
    this.photoPrevClockHour = this.save.clockHour;
    this.photoPrevTimeLocked = this.save.timeLocked;
    this.photoPrevFov = this.fov;
    this.photoPrevHudVisible = this.hudVisible;

    this.timeScale = 0;
    this.photoClockHour = this.save.clockHour;
    this.photoFov = Math.max(25, Math.min(105, Math.round(this.fov)));
    this.photoOrbitYaw = this.h + Math.PI * 0.78;
    this.photoOrbitPitch = 0.22;
    this.photoOrbitDist = 7.6;
    this.photoPanX = 0;
    this.photoPanY = 0.85;
    this.photoPanZ = 0;
    this.photoLastSaved = null;

    this.clearHeldInputs();
    this.hudVisible = false;
    this.screen = 'photomode';
    this.audio.setPausedState({ appPaused: true });
    this.syncBodyDataset();
    this.emitSnapshot(true);
  }

  public exitPhotoMode(): void {
    if (this.screen !== 'photomode') return;
    this.timeScale = this.photoPrevTimeScale;
    this.save.clockHour = this.photoPrevClockHour;
    this.save.timeLocked = this.photoPrevTimeLocked;
    this.fov = this.photoPrevFov;
    this.hudVisible = this.photoPrevHudVisible;

    this.clearHeldInputs();
    this.screen = 'playing';
    this.camInit = true;
    this.audio.setPausedState({ appPaused: false });
    this.dayNight = evaluateDayNightState(
      this.save.clockHour,
      this.save.sunsetTintStrength,
      this.save.moonPhaseIdx,
      this.save.moonBrightness,
    );
    this.syncBodyDataset();
    this.emitSnapshot(true);
  }

  public setPhotoModeParam(
    patch: Partial<
      Pick<
        PhotoModeSnapshot,
        'fov' | 'clockHour' | 'filterPreset' | 'vignette' | 'saturation' | 'contrast' | 'warmth'
      >
    >,
  ): void {
    if (this.screen !== 'photomode') return;
    if (patch.fov !== undefined) {
      this.photoFov = Math.max(25, Math.min(105, Number(patch.fov)));
    }
    if (patch.clockHour !== undefined) {
      this.photoClockHour = normalizeClockHour(Number(patch.clockHour));
    }
    if (patch.filterPreset !== undefined && PHOTO_FILTER_PRESETS[patch.filterPreset]) {
      const preset = PHOTO_FILTER_PRESETS[patch.filterPreset];
      this.photoFilterPreset = preset.id;
      this.photoSaturation = preset.saturation;
      this.photoContrast = preset.contrast;
      this.photoWarmth = preset.warmth;
      this.photoVignette = preset.vignette;
    }
    if (patch.vignette !== undefined) {
      this.photoVignette = Math.max(0, Math.min(1, Number(patch.vignette)));
    }
    if (patch.saturation !== undefined) {
      this.photoSaturation = Math.max(0, Math.min(2, Number(patch.saturation)));
    }
    if (patch.contrast !== undefined) {
      this.photoContrast = Math.max(0.5, Math.min(2, Number(patch.contrast)));
    }
    if (patch.warmth !== undefined) {
      this.photoWarmth = Math.max(-1, Math.min(1, Number(patch.warmth)));
    }
    this.emitSnapshot(true);
  }

  public orbitPhotoCamera(dxPx: number, dyPx: number): void {
    if (this.screen !== 'photomode') return;
    this.photoOrbitYaw -= dxPx * 0.0065;
    this.photoOrbitPitch = Math.max(-0.18, Math.min(1.22, this.photoOrbitPitch + dyPx * 0.0055));
  }

  public panPhotoCamera(dxPx: number, dyPx: number): void {
    if (this.screen !== 'photomode') return;
    const scale = this.photoOrbitDist * 0.0022;
    const rightX = Math.cos(this.photoOrbitYaw);
    const rightZ = -Math.sin(this.photoOrbitYaw);
    this.photoPanX -= rightX * dxPx * scale;
    this.photoPanZ -= rightZ * dxPx * scale;
    this.photoPanY += dyPx * scale;
    this.clampPhotoPan();
  }

  public zoomPhotoCamera(deltaY: number): void {
    if (this.screen !== 'photomode') return;
    this.photoOrbitDist = Math.max(2.6, Math.min(40, this.photoOrbitDist + deltaY * 0.012));
  }

  private clampPhotoPan(): void {
    const dist = Math.hypot(this.photoPanX, this.photoPanY - 0.9, this.photoPanZ);
    if (dist > 45) {
      const k = 45 / dist;
      this.photoPanX *= k;
      this.photoPanY = 0.9 + (this.photoPanY - 0.9) * k;
      this.photoPanZ *= k;
    }
    this.photoPanY = Math.max(-0.4, Math.min(22, this.photoPanY));
  }

  public capturePhotoScreenshot(): string {
    const glCanvas = this.renderer.domElement;
    // Render synchronously immediately before reading the WebGL drawing buffer (preserving post-FX)
    this.postFx.render();
    const w = Math.max(1, glCanvas.width);
    const h = Math.max(1, glCanvas.height);
    const outCanvas = document.createElement('canvas');
    outCanvas.width = w;
    outCanvas.height = h;
    const ctx = outCanvas.getContext('2d');
    if (ctx) {
      ctx.filter = buildPhotoFilterCss({
        saturation: this.photoSaturation,
        contrast: this.photoContrast,
        warmth: this.photoWarmth,
      });
      ctx.drawImage(glCanvas, 0, 0, w, h);
      ctx.filter = 'none';
      if (this.photoVignette > 0.01) {
        const grad = ctx.createRadialGradient(
          w * 0.5,
          h * 0.5,
          Math.min(w, h) * 0.25,
          w * 0.5,
          h * 0.5,
          Math.hypot(w, h) * 0.54,
        );
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, `rgba(0,0,0,${(this.photoVignette * 0.88).toFixed(3)})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }
    }
    const dataUrl = outCanvas.toDataURL('image/png');
    const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const filename = `redline-photo-${ts}.png`;
    try {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {
      // ignore synthetic click restrictions
    }
    this.photoLastSaved = filename;
    this.emitSnapshot(true);
    return dataUrl;
  }

  // ==================== BLACKLIST MARKER PICKER ====================

  public pickBlacklistMarker(cardIndex: number): void {
    if (!this.markerPicker) return;
    const res = applyPickedMarker(this.markerPicker, cardIndex, this.save);
    if (!res.message) return;
    this.save = res.updatedSave;
    this.markerPicker = res.nextPicker;
    persistSave(this.save);
    this.applyCarVisuals();
    this.say(res.message, '#7fe6ff', 2.4);
    this.emitSnapshot(true);
  }

  public closeMarkerPicker(): void {
    if (!this.markerPicker) return;
    const triggerFinale = this.markerPicker.triggerFinaleAfter;
    this.markerPicker = null;
    this.emitSnapshot(true);
    if (triggerFinale && !this.disposed) {
      this.startSovereignFinale();
    }
  }

  // ==================== GARAGE, TUNING & VISUAL CUSTOMIZATION ====================

  public selectOrBuyCar(index: number): void {
    if (this.heat > 0 || this.race) return;
    const car = CARS[index];
    if (!car) return;
    if (this.save.ip[index]) {
      this.releaseImpoundedCar(index);
      return;
    }
    if (!this.save.openGarage && !this.save.own[index]) {
      const rivalLocked = car.unlockRival !== undefined && (this.save.bl[car.unlockRival] | 0) < 3;
      if (rivalLocked || this.save.cash < car.price) return;
      if (car.price > 0) this.save.cash -= car.price;
      this.save.own[index] = 1;
    }
    this.save.sel = index;
    this.applyCarVisuals();
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public releaseImpoundedCar(index: number): void {
    if (!this.save.ip[index] || this.save.cash < 1500) return;
    this.save.cash -= 1500;
    this.save.ip[index] = 0;
    this.save.sel = index;
    this.applyCarVisuals();
    persistSave(this.save);
    this.say(`${CARS[index].name} released from impound`, '#7fe6ff');
    this.emitSnapshot(true);
  }

  public buyUpgrade(slot: 0 | 1 | 2 | 3): void {
    if (this.heat > 0 || this.race) return;
    const car = CARS[this.save.sel] ?? CARS[0];
    const build = cloneCarBuild(getCarBuild(this.save));
    const lv = build.up[slot];
    if (lv >= 5) return;
    const cost = UPGRADE_COSTS[lv];
    if (this.save.cash < cost) return;
    this.save.cash -= cost;
    build.up[slot] = lv + 1;
    this.save.carBuilds = { ...this.save.carBuilds, [car.id]: build };
    this.applyCarVisuals();
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public setTuning(key: keyof TuningConfig, value: number): void {
    const clamped = Math.max(-2, Math.min(2, Math.round(value)));
    const car = CARS[this.save.sel] ?? CARS[0];
    const build = cloneCarBuild(getCarBuild(this.save));
    build.tuning = { ...build.tuning, [key]: clamped };
    this.save.carBuilds = { ...this.save.carBuilds, [car.id]: build };
    this.applyCarVisuals();
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public setVisualPart(key: keyof CarVisualConfig, value: number): void {
    const car = CARS[this.save.sel] ?? CARS[0];
    const build = cloneCarBuild(getCarBuild(this.save));
    build.visuals = { ...build.visuals, [key]: value };
    this.save.carBuilds = { ...this.save.carBuilds, [car.id]: build };
    if (key !== 'gaugeStyle') {
      this.applyHeatReductionFromLookChange();
    }
    this.applyCarVisuals();
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public setPaint(index: number): void {
    if (index < 0 || index >= PAINT_SWATCHES.length) return;
    const car = CARS[this.save.sel] ?? CARS[0];
    const build = cloneCarBuild(getCarBuild(this.save));
    build.pc = index;
    build.paintColor = PAINT_SWATCHES[index];
    this.save.carBuilds = { ...this.save.carBuilds, [car.id]: build };
    this.applyHeatReductionFromLookChange();
    this.applyCarVisuals();
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public setPaintColor(hex: number | null, reduceHeat = true): void {
    const car = CARS[this.save.sel] ?? CARS[0];
    const build = cloneCarBuild(getCarBuild(this.save));
    if (hex === null) {
      build.pc = -1;
      build.paintColor = null;
    } else {
      build.pc = -1;
      build.paintColor = Math.max(0, Math.min(0xffffff, Math.round(hex)));
    }
    this.save.carBuilds = { ...this.save.carBuilds, [car.id]: build };
    if (reduceHeat) this.applyHeatReductionFromLookChange();
    this.applyCarVisuals();
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public setPaintFinish(finish: PaintFinish): void {
    if (!PAINT_FINISH_ORDER.includes(finish)) return;
    const car = CARS[this.save.sel] ?? CARS[0];
    const build = cloneCarBuild(getCarBuild(this.save));
    build.paintFinish = finish;
    this.save.carBuilds = { ...this.save.carBuilds, [car.id]: build };
    this.applyHeatReductionFromLookChange();
    this.applyCarVisuals();
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public setRimSize(rimSizeIn: RimSizeInches): void {
    if (!RIM_SIZE_OPTIONS.includes(rimSizeIn)) return;
    const car = CARS[this.save.sel] ?? CARS[0];
    const build = cloneCarBuild(getCarBuild(this.save));
    build.visuals = { ...build.visuals, rimSizeIn };
    this.save.carBuilds = { ...this.save.carBuilds, [car.id]: build };
    this.applyHeatReductionFromLookChange();
    this.applyCarVisuals();
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public setWheelStyle(index: number): void {
    if (index < 0 || index >= WHEEL_STYLES.length) return;
    const car = CARS[this.save.sel] ?? CARS[0];
    const build = cloneCarBuild(getCarBuild(this.save));
    build.wc = index;
    this.save.carBuilds = { ...this.save.carBuilds, [car.id]: build };
    this.applyHeatReductionFromLookChange();
    this.applyCarVisuals();
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  public setUnderglow(index: number): void {
    if (index < 0 || index >= UNDERGLOW_SWATCHES.length) return;
    const car = CARS[this.save.sel] ?? CARS[0];
    const build = cloneCarBuild(getCarBuild(this.save));
    build.ug = index;
    this.save.carBuilds = { ...this.save.carBuilds, [car.id]: build };
    this.applyHeatReductionFromLookChange();
    this.applyCarVisuals();
    persistSave(this.save);
    this.emitSnapshot(true);
  }

  private applyHeatReductionFromLookChange(): void {
    const res = reduceHeatOnVisualChange(this.save);
    if (res.reduced) {
      this.save = res.updatedSave;
      this.say('Look changed: car heat lowered (-$300)', '#7fe6ff');
    }
  }

  private applyCarVisuals(): void {
    const effectiveSave: SaveState =
      this.challengeCarOverride !== null
        ? { ...this.save, sel: this.challengeCarOverride }
        : this.save;
    const stats = computeCarStats(effectiveSave);
    this.MV = stats.mv;
    this.AC = stats.ac;
    this.HD = stats.hd;
    this.NM = stats.nm;
    this.nit = Math.min(this.nit, this.NM);

    const spec = CARS[effectiveSave.sel] ?? CARS[0];
    this.audio.setEngineType(spec.engineType);

    const build = getCarBuild(effectiveSave);
    const vis = build.visuals;
    const sheetEntry =
      this.screen === 'garage' && this.carSheetActive
        ? CAR_SHEET_ENTRIES[this.carSheetIndex] ?? CAR_SHEET_ENTRIES[0]
        : null;
    const previewBody = !sheetEntry && this.screen === 'garage' ? this.debugGarageBody : null;
    const resolvedRimHex = vis.rimColor > 0 ? stats.rimColorHex : stats.wheelStyle.color;
    const hasVinyl = vis.vinyl > 0 || vis.decal > 0;
    // Omit solid paintHex from sig so HSV/RGB dragging updates bodyMat color in-place with 0 mesh rebuilds
    const sigPaintKey = hasVinyl ? stats.paintHex : 'solid';
    const sig = `${effectiveSave.sel}:${build.wc}:${build.ug}:${sigPaintKey}:${vis.bodyKit}:${vis.spoiler}:${vis.hood}:${vis.roofScoop}:${vis.rimColor}:${stats.rimSizeIn}:${vis.tint}:${vis.vinyl}:${vis.decal}:${stats.rideOffsetY.toFixed(3)}:${this.save.qualityPreset}:${previewBody ?? ''}:cs:${sheetEntry ? this.carSheetIndex : -1}`;

    if (this.lastVisualSignature !== sig) {
      disposeCarGroup(this.scene, this.playerMesh, this.mats);
      this.lastVisualSignature = sig;
      if (sheetEntry) {
        if (sheetEntry.kind === 'cop') {
          this.playerMesh = createCarGroup(this.scene, this.mats, sheetEntry.colorHex, 'cop', {
            copVariant: sheetEntry.copVariant,
            silhouette: sheetEntry.silhouette,
            bodyScale: sheetEntry.bodyScale,
            spoiler: sheetEntry.spoiler,
            quality: this.save.qualityPreset,
            forceHero: true,
          });
        } else if (sheetEntry.kind === 'traffic') {
          this.playerMesh = createCarGroup(this.scene, this.mats, sheetEntry.colorHex, 'traffic', {
            carId: sheetEntry.carId,
            silhouette: sheetEntry.silhouette,
            bodyScale: sheetEntry.bodyScale,
            hasRoofBeacon: sheetEntry.hasRoofBeacon,
            hasCargoBox: sheetEntry.hasCargoBox,
            isBus: sheetEntry.isBus,
            quality: this.save.qualityPreset,
            forceHero: true,
          });
        } else {
          this.playerMesh = createCarGroup(this.scene, this.mats, sheetEntry.colorHex, 'player', {
            carId: sheetEntry.carId,
            brandId: sheetEntry.manufacturer,
            bodyScale: sheetEntry.bodyScale,
            spoiler: sheetEntry.spoiler,
            silhouette: sheetEntry.silhouette,
            quality: this.save.qualityPreset,
            forceHero: true,
          });
        }
      } else if (previewBody) {
        const civMatch =
          CIVILIAN_SPECS.find((c) => c.silhouette === previewBody) ??
          (previewBody === 'hatch'
            ? CIVILIAN_SPECS.find((c) => c.id === 'compact_hatch')
            : null);
        const carMatch =
          CARS.find((c) => c.silhouette === previewBody) ??
          (previewBody === 'hatch' ? CARS[0] : null);
        if (previewBody === 'suv' || previewBody === 'pickup' || previewBody === 'van' || previewBody === 'truck' || previewBody === 'bus') {
          const cSpec = civMatch ?? CIVILIAN_SPECS[0];
          this.playerMesh = createCarGroup(this.scene, this.mats, cSpec.colors[0], 'traffic', {
            carId: cSpec.id,
            silhouette: previewBody,
            bodyScale: cSpec.bodyScale,
            hasRoofBeacon: cSpec.hasRoofBeacon,
            hasCargoBox: cSpec.hasCargoBox,
            isBus: cSpec.isBus,
            quality: this.save.qualityPreset,
            forceHero: true,
          });
        } else {
          const heroSpec = carMatch ?? spec;
          this.playerMesh = createCarGroup(this.scene, this.mats, heroSpec.color, 'player', {
            carId: heroSpec.id,
            brandId: heroSpec.manufacturer,
            bodyScale: heroSpec.bodyScale,
            spoiler: heroSpec.spoiler ?? true,
            silhouette: previewBody,
            visuals: vis,
            paintFinish: stats.paintFinish,
            rimSizeIn: stats.rimSizeIn,
            rideOffsetY: stats.rideOffsetY,
            quality: this.save.qualityPreset,
            rimColorHex: resolvedRimHex,
            underglowHex: stats.underglowHex,
          });
        }
      } else {
        this.playerMesh = createCarGroup(this.scene, this.mats, stats.paintHex, 'player', {
          carId: spec.id,
          brandId: spec.manufacturer,
          bodyScale: spec.bodyScale,
          spoiler: spec.spoiler ?? true,
          silhouette: spec.silhouette,
          visuals: vis,
          paintFinish: stats.paintFinish,
          rimSizeIn: stats.rimSizeIn,
          rideOffsetY: stats.rideOffsetY,
          quality: this.save.qualityPreset,
          rimColorHex: resolvedRimHex,
          underglowHex: stats.underglowHex,
        });
      }
    }

    const ud = this.playerMesh.userData as CarMeshUserData;
    if (!sheetEntry && !previewBody) {
      if (!hasVinyl) {
        ud.bodyMat.color.setHex(stats.paintHex);
      }
      ud.baseColorHex = stats.paintHex;
      applyPaintFinishToMaterial(ud.bodyMat, stats.paintFinish, false);
    }
    const wScale = !sheetEntry && !previewBody ? stats.wheelStyle.scale : 1;
    for (let i = 0; i < ud.wheels.length; i++) {
      ud.wheels[i].scale.set(1, wScale, wScale);
    }
  }

  // ==================== RACE, NAMED ROUTES, BLACKLIST, CHALLENGES & FINALE ====================

  public startNamedRoute(routeId: string): void {
    const route = NAMED_ROUTES.find((r) => r.id === routeId) ?? NAMED_ROUTES[0];
    const unlockedBoroughs = getEffectiveUnlockedBoroughs(
      this.save,
      this.finaleActive,
      this.save.openWorld,
    );
    const crossesLocked =
      !this.save.openWorld &&
      route.waypoints.some((w) => boroughAt(w[0], w[1]) >= unlockedBoroughs);
    if (crossesLocked) {
      this.say('Route enters a locked borough', '#ff7a1a');
      return;
    }
    if (this.screen !== 'playing') {
      const first = route.waypoints[0];
      this.startFreeRoam({ x: first[0], z: first[1] });
    }
    this.startRace(route.category, null, null, route);
  }

  public startBlacklistEvent(): void {
    const next = nextBlacklistChallenge(this.save);
    if (!next) {
      this.say('All 15 Blacklist rivals defeated!', '#ffd08a');
      return;
    }
    this.startRivalChallenge(next.rivalIndex);
  }

  public startRivalChallenge(rivalIndex: number): void {
    const rival = BLACKLIST[rivalIndex];
    if (!rival) return;
    const gate = evaluateRivalGate(this.save, rivalIndex);
    if (!gate.unlocked) {
      this.say('Defeat previous rival & unlock borough first', '#ff7a1a');
      return;
    }
    if (gate.defeated) {
      this.say(`${rival.name} is already defeated`, '#ffd08a');
      return;
    }
    if (!gate.milestonesMet || !gate.bountyMet) {
      this.say(
        `Need ${rival.requiredMilestones} milestones & $${rival.requiredBounty.toLocaleString()} bounty`,
        '#ff7a1a',
      );
      return;
    }

    const bIdx = BOROUGHS.findIndex((b) => b.name === rival.borough);
    const spawnPlace = WORLD_PLACES.find((p) => p.boroughIndex === (bIdx >= 0 ? bIdx : 0));
    const launchRace = () => {
      if (this.screen !== 'playing') {
        this.startFreeRoam(spawnPlace ? { x: spawnPlace.x, z: spawnPlace.z } : { x: 0, z: 0 });
      }
      if (this.heat > 0) {
        this.clearCops();
        this.heat = 0;
        this.cdActive = false;
      }
      this.startRace(rival.events[gate.wins] ?? 'sprint', {
        ri: rivalIndex,
        k: gate.wins,
      });
    };

    // Captain Showdown Cutscene on final stage 3/3
    if (rival.captainTheme && gate.wins >= 2) {
      this.startCutscene(
        {
          id: `captain-${rival.rank}`,
          badge: `BLACKLIST #${rival.rank} CAPTAIN SHOWDOWN`,
          title: `${rival.name} · ${rival.signatureCar}`,
          speaker: `${rival.name.toUpperCase()} (${rival.alias})`,
          quote: rival.quote,
          accentColor: rival.color,
          focusX: spawnPlace?.x ?? 0,
          focusZ: spawnPlace?.z ?? 0,
          duration: 5.5,
        },
        launchRace,
      );
      return;
    }

    launchRace();
  }

  public startChallenge(challengeId: number): void {
    const ch = CHALLENGES.find((c) => c.id === challengeId);
    if (!ch) return;
    this.challengeCarOverride = ch.carIndex;
    this.clearCops();
    this.heat = 0;
    this.cdActive = false;
    this.startFreeRoam({ x: 0, z: 0 });
    this.startRace(ch.category, null, ch);
  }

  public startSovereignFinale(): void {
    const launch = () => {
      if (this.race) this.endRace();
      this.finaleActive = true;
      this.clearCops();
      this.heat = 6;
      this.bounty = 50000;
      this.pursuitTime = 180;
      this.costToState = 0;
      this.kills = 0;
      this.crossSpawned = false;
      this.cdActive = false;
      this.px = 0;
      this.pz = -140;
      this.pLevel = 0;
      this.py = groundHeight(this.px, this.pz);
      this.h = 0;
      this.ch = 0;
      this.vx = 0;
      this.vz = 0;
      this.hp = 100;
      this.nit = this.NM;
      this.camInit = true;
      this.screen = 'playing';
      this.gpsTarget = {
        id: 'broadcast-tower',
        name: 'Broadcast Tower Escape',
        kind: 'finale',
        x: FINAL_TOWER_POS.x,
        z: FINAL_TOWER_POS.z,
      };
      this.refreshGpsRoute(true);
      this.spawnCop();
      this.spawnCop();
      this.spawnRhino();
      this.syncBodyDataset();
      this.emitSnapshot(true);
      this.say('FINAL ESCAPE: Cross Harbor Bridge to Broadcast Tower!', '#d4af37', 4.0);
    };

    this.startCutscene(
      {
        id: 'finale-intro',
        badge: 'ACT IV FINALE · HEAT CONDITION 6',
        title: 'BROADCAST TOWER EXTRACTION',
        speaker: 'SGT. CROSS · ALL-POINTS BULLETIN',
        quote: '"Every cruiser, Rhino, and chopper in Port Vance is converging on your Valken M-46 GTR. Reach the Broadcast Tower alive."',
        accentColor: '#d4af37',
        focusX: FINAL_TOWER_POS.x,
        focusZ: FINAL_TOWER_POS.z,
        duration: 6.0,
      },
      launch,
    );
  }

  private completeSovereignFinale(): void {
    this.finaleActive = false;
    this.gpsTarget = null;
    this.clearCops();
    this.heat = 0;
    this.bounty = 0;
    this.cdActive = false;
    this.save.finaleDone = true;
    this.save.cash += 250000;
    this.save.own[17] = 1; // Valken M-46 GTR reclaimed
    this.save.sel = 17;
    this.save.pursuitsEvaded = (this.save.pursuitsEvaded | 0) + 1;
    persistSave(this.save);
    this.applyCarVisuals();
    this.screen = 'finale';
    this.syncBodyDataset();
    this.emitSnapshot(true);
  }

  public startRace(
    ty: EventType,
    cp: { ri: number; k: number } | null,
    ch: ChallengeEvent | null = null,
    namedRoute: (typeof NAMED_ROUTES)[number] | null = null,
  ): void {
    if (this.screen !== 'playing' || this.race) return;
    if (this.heat > 0 || this.cops.length > 0) {
      this.say('Lose the cops first!', '#ff7a1a');
      return;
    }
    if (this.streetRacer) this.despawnStreetRacer();

    const activeLaps = namedRoute ? namedRoute.laps : ch ? ch.laps : this.laps;
    const activeDiff = ch ? ch.difficulty : this.difficulty;
    const unlockedBoroughs = getEffectiveUnlockedBoroughs(
      this.save,
      this.finaleActive,
      this.save.openWorld,
    );

    const chosenRoute =
      namedRoute ?? (cp || ch ? null : pickNamedRouteForMode(ty, unlockedBoroughs, Math.floor(this.time)));

    let sx = Math.round(this.px / BLOCK_SIZE);
    let sz = Math.round(this.pz / BLOCK_SIZE);
    const W: Array<[number, number, RoadLevel]> = [];
    const L: number[] = [];

    if (chosenRoute && chosenRoute.waypoints.length >= 2) {
      const startWp = chosenRoute.waypoints[0];
      sx = Math.round(startWp[0] / BLOCK_SIZE);
      sz = Math.round(startWp[1] / BLOCK_SIZE);
      const repeat = chosenRoute.category === 'circuit' ? activeLaps : 1;
      for (let rep = 0; rep < repeat; rep++) {
        for (let k = rep === 0 ? 1 : 0; k < chosenRoute.waypoints.length; k++) {
          const wp = chosenRoute.waypoints[k];
          W.push([wp[0], wp[1], wp[2]]);
        }
      }
      this.px = startWp[0];
      this.pz = startWp[1];
      this.pLevel = startWp[2];
    } else {
      let gx = sx;
      let gz = sz;
      let ax: 0 | 1 = Math.random() < 0.5 ? 0 : 1;
      if (ty === 'drag') {
        const minGz = unlockedBoroughs >= 4 ? -HALF_BLOCKS + 2 : -4;
        const maxGz = unlockedBoroughs >= 3 ? HALF_BLOCKS - 2 : 8;
        const southDist = Math.abs(maxGz - sz);
        const northDist = Math.abs(sz - minGz);
        const targetGz =
          southDist >= northDist
            ? Math.min(maxGz, sz + 8)
            : Math.max(minGz, sz - 8);
        W.push([sx * BLOCK_SIZE, targetGz * BLOCK_SIZE, 0]);
      } else if (ty === 'circuit' || ty === 'knockout') {
        let a1 = (Math.random() < 0.5 ? 1 : -1) * (2 + ((Math.random() * 2) | 0));
        let b1 = (Math.random() < 0.5 ? 1 : -1) * (2 + ((Math.random() * 2) | 0));
        if (Math.abs(sx + a1) > HALF_BLOCKS - 2) a1 = -a1;
        if (Math.abs(sz + b1) > HALF_BLOCKS - 2) b1 = -b1;
        if ((sz + b1 >= 9) !== (sz >= 9)) b1 = -b1;
        if (unlockedBoroughs < 2 && (sx + a1) * BLOCK_SIZE > 210) a1 = -Math.abs(a1);
        if (unlockedBoroughs < 4 && (sz + b1) * BLOCK_SIZE < -630) b1 = Math.abs(b1);
        const lapCount = ty === 'knockout' ? 3 : activeLaps;
        for (let l = 0; l < lapCount; l++) {
          W.push(
            [(sx + a1) * BLOCK_SIZE, sz * BLOCK_SIZE, 0],
            [(sx + a1) * BLOCK_SIZE, (sz + b1) * BLOCK_SIZE, 0],
            [sx * BLOCK_SIZE, (sz + b1) * BLOCK_SIZE, 0],
            [sx * BLOCK_SIZE, sz * BLOCK_SIZE, 0],
          );
        }
      } else {
        const legCount = ty === 'sprint' ? 6 : ty === 'speedtrap' ? 4 : 6;
        for (let q = 0; q < legCount; q++) {
          const n = 2 + ((Math.random() * 3) | 0);
          const s0 = Math.random() < 0.5 ? 1 : -1;
          let sg =
            Math.abs((ax ? gx : gz) + s0 * n) > HALF_BLOCKS - 2 ||
            (!ax && (gz + s0 * n >= 9) !== (gz >= 9))
              ? -s0
              : s0;
          if (ax && unlockedBoroughs < 2 && (gx + sg * n) * BLOCK_SIZE > 210) sg = -1;
          if (!ax && unlockedBoroughs < 4 && (gz + sg * n) * BLOCK_SIZE < -630) sg = 1;
          if (ax) gx += sg * n;
          else gz += sg * n;
          W.push([gx * BLOCK_SIZE, gz * BLOCK_SIZE, 0]);
          ax ^= 1;
        }
      }
      this.px = sx * BLOCK_SIZE;
      this.pz = sz * BLOCK_SIZE;
      this.pLevel = 0;
    }

    let accum = 0;
    for (let i = W.length - 1; i >= 0; i--) {
      L[i] = accum;
      if (i > 0) accum += Math.hypot(W[i][0] - W[i - 1][0], W[i][1] - W[i - 1][1]);
    }
    const approxKm = chosenRoute ? chosenRoute.lengthKm : Number((accum / 1000).toFixed(1));

    this.h = Math.atan2(W[0][0] - this.px, W[0][1] - this.pz);
    this.ch = this.h;
    this.camInit = true;
    this.py = groundHeight(this.px, this.pz) + (this.pLevel === 1 ? 9.2 : 0);
    this.pvy = 0;
    this.vx = 0;
    this.vz = 0;
    this.dragGear = 1;
    this.manualGear = 1;
    this.revLimiterActive = false;
    this.shiftHint = null;
    this.shiftBoost = 0;
    this.dragLane = 1;
    this.dragBaseX = this.px;
    this.dragBaseZ = this.pz;
    this.dragStripHeading = this.h;
    this.dragSteerPrev = 0;
    this.dragRedlineTime = 0;
    this.dragEngineBlown = false;

    const rx = -Math.cos(this.h);
    const rz = Math.sin(this.h);
    if (ty === 'drag') {
      this.px = this.dragBaseX + rx * DRAG_LANE_OFFSETS[1];
      this.pz = this.dragBaseZ + rz * DRAG_LANE_OFFSETS[1];
      this.py = groundHeight(this.px, this.pz) + (this.pLevel === 1 ? 9.2 : 0);
    }
    const RIVAL_NAMES = ['Vex', 'Kira', 'Dante'];
    const rivalDefs: Array<[number, number]> =
      ty === 'drift'
        ? []
        : ty === 'drag'
          ? [[DRAG_LANE_OFFSETS[0], 0xc04bd1]]
          : [
              [-7, cp ? parseInt(BLACKLIST[cp.ri].color.slice(1), 16) : 0xe8c441],
              [-3.5, 0x2fb7a0],
              [3.5, 0xc04bd1],
            ];

    const R: RivalUnit[] = rivalDefs.map(([offset, colorHex], j) => {
      const rivalCarSpec = cp && j === 0 ? CARS[BLACKLIST[cp.ri].carIndex] : undefined;
      const rX = this.dragBaseX + rx * offset;
      const rZ = this.dragBaseZ + rz * offset;
      return {
        x: rX,
        y: groundHeight(rX, rZ) + (this.pLevel === 1 ? 9.2 : 0),
        z: rZ,
        h: this.h,
        v: 0,
        i: 0,
        f: false,
        out: false,
        b:
          cp && j === 0
            ? BLACKLIST[cp.ri].baseSpeed + (cp.k > 1 ? 5 : 0)
            : randRange(56, 68) * activeDiff,
        hp: 100,
        bc: 0,
        level: this.pLevel,
        name: cp && j === 0 ? BLACKLIST[cp.ri].name : (RIVAL_NAMES[j] ?? `Rival ${j + 1}`),
        sp: [],
        finTime: 0,
        m: createCarGroup(this.scene, this.mats, colorHex, 'traffic', {
          carId: rivalCarSpec?.id,
          brandId: rivalCarSpec?.manufacturer,
          spoiler: true,
          bodyScale: rivalCarSpec?.bodyScale,
          silhouette: rivalCarSpec?.silhouette,
          quality: this.save.qualityPreset,
          isRival: true,
        }),
      };
    });

    for (const c of this.traffic) {
      if (Math.hypot(c.x - this.px, c.z - this.pz) < 90) this.respawnTraffic(c);
    }

    const lp = W.length > 1 ? W[W.length - 2] : ([this.px, this.pz, 0] as [number, number, RoadLevel]);
    const ex = W[W.length - 1];
    const G = [
      createGateMesh(
        this.scene,
        this.px,
        groundHeight(this.px, this.pz) + (this.pLevel === 1 ? 9.2 : 0),
        this.pz,
        Math.abs(W[0][0] - this.px) > Math.abs(W[0][1] - this.pz),
        0x7fe6ff,
      ),
      createGateMesh(
        this.scene,
        ex[0],
        groundHeight(ex[0], ex[1]) + (ex[2] === 1 ? 9.2 : 0),
        ex[1],
        Math.abs(ex[0] - lp[0]) > Math.abs(ex[1] - lp[1]),
        0xffd08a,
      ),
    ];

    const driftSections = W.map((_, idx) => ty === 'drift' && (idx % 2 === 0 || idx === W.length - 1));
    const driftTargets = computeDriftMedalTargets(approxKm, activeDiff, cp?.ri);
    if (ty === 'drift') {
      this.driftScore = 0;
      this.driftChain = driftSections[0] ? 2 : 1;
      this.drT = 0;
      this.driftClearTimer = 0;
    }

    this.race = {
      W,
      L,
      R,
      G,
      ty,
      routeName: chosenRoute?.name ?? null,
      routeLengthKm: approxKm,
      cp,
      ch,
      laps: activeLaps,
      diff: activeDiff,
      sp: [],
      driftSections,
      driftBankedScore: 0,
      driftTargets,
      tl: 36,
      i: 0,
      s: 'cd',
      cd: 3.99,
      n: 0,
      t: 0,
      fin: 0,
      pos: 1,
      place: 0,
      d: 0,
      ko: 0,
    };
    this.emitSnapshot(true);
  }

  private endRace(): void {
    if (!this.race) return;
    this.race.G.forEach((g) => this.scene.remove(g));
    this.race.R.forEach((v) => disposeCarGroup(this.scene, v.m, this.mats));
    const wasChallenge = this.race.ch !== null;
    this.race = null;
    if (wasChallenge) {
      this.challengeCarOverride = null;
      this.applyCarVisuals();
    }
    this.emitSnapshot(true);
  }

  private completeCampaignEvent(r: RaceRuntime, avgSpeedKmh: number): void {
    if (!r.cp) return;
    const { ri, k } = r.cp;
    const rival = BLACKLIST[ri];
    const won =
      r.ty === 'speedtrap'
        ? r.R.length > 0
          ? r.place === 1
          : avgSpeedKmh >= rival.speedtrapTarget
        : r.place === 1;

    if (won) {
      const prevBoroughs = getUnlockedBoroughCount(this.save);
      this.save.bl[ri] = (this.save.bl[ri] | 0) + 1;
      const bonus = 800 * (k + 1) + ri * 300;
      this.save.cash += bonus;
      let msg = `${rival.name} ${this.save.bl[ri]}/3 +$${bonus.toLocaleString()}`;
      let defeatedNow = false;
      let triggerFinale = false;

      if (this.save.bl[ri] >= 3) {
        defeatedNow = true;
        msg = `${rival.name} defeated! Pick 2 Bonus Markers`;
        const nextBoroughs = getUnlockedBoroughCount(this.save);
        if (!this.save.openWorld && nextBoroughs > prevBoroughs) {
          const unlockedB = BOROUGHS[nextBoroughs - 1];
          msg = `${rival.name} defeated! ${unlockedB.name} Unlocked!`;
        }
        if (ri === BLACKLIST.length - 1) {
          triggerFinale = true;
        }
      }
      persistSave(this.save);
      if (defeatedNow) {
        window.setTimeout(() => {
          if (this.disposed) return;
          this.markerPicker = generateBlacklistMarkers(ri, this.save, triggerFinale);
          this.say(msg, '#ffd08a', 2.8);
          this.emitSnapshot(true);
        }, 1200);
      } else {
        window.setTimeout(() => this.say(msg, '#ffd08a', 2.8), 1500);
      }
    } else {
      window.setTimeout(() => this.say('Rival challenge failed — retry anytime', '#ff7a1a', 2.4), 1500);
    }
  }

  private completeChallengeEvent(r: RaceRuntime): void {
    const ch = r.ch;
    if (!ch) return;
    const won = r.place === 1;
    if (won) {
      const firstClear = !this.save.challengesDone[ch.id - 1];
      this.save.challengesDone[ch.id - 1] = 1;
      const bonus = firstClear ? ch.rewardCash : Math.round(ch.rewardCash * 0.4);
      this.save.cash += bonus;
      if (firstClear && ch.rewardMarker) {
        this.save.mk += 1;
      }
      persistSave(this.save);
      const extra = firstClear && ch.rewardMarker ? ' +1 Jail Marker' : '';
      window.setTimeout(
        () => this.say(`Challenge #${ch.id} Cleared +$${bonus.toLocaleString()}${extra}`, '#7fe6ff', 2.6),
        1400,
      );
    } else {
      window.setTimeout(() => this.say(`Challenge #${ch.id} incomplete — retry anytime`, '#ff7a1a', 2.2), 1400);
    }
  }

  private updateRace(dt: number): void {
    const r = this.race;
    if (!r) return;

    if (r.s === 'cd') {
      this.dragGear = 1;
      this.manualGear = 1;
      this.revLimiterActive = false;
      this.shiftHint = null;
      this.shiftBoost = 0;
      this.dragRedlineTime = 0;
      this.dragEngineBlown = false;
      this.vx = 0;
      this.vz = 0;
      const cdGas = !!(this.isActionHeld('throttle') || this.touchGas || this.gpGas);
      this.gasHeld = cdGas;
      this.launchRpm += ((cdGas ? 0.94 : 0.16) - this.launchRpm) * Math.min(1, dt * (cdGas ? 3.5 : 4.2));
      this.currentRpmRatio = this.launchRpm;
      this.currentGear = 1;
      r.cd -= dt;
      const n = Math.ceil(r.cd);
      if (n !== r.n && n > 0 && n < 4) {
        r.n = n;
        this.say(`${n}`, '#ffffff', 0.9);
      }
      if (r.cd <= 0) {
        r.s = 'go';
        if (this.launchRpm >= 0.64 && this.launchRpm <= 0.96) {
          this.vx = Math.sin(this.h) * 14;
          this.vz = Math.cos(this.h) * 14;
          this.shiftBoost = 0.7;
          this.suspBounce = -0.08;
          this.say('PERFECT LAUNCH!', '#7fe6ff', 1.3);
        } else {
          this.say('GO!', '#7fe6ff', 1.1);
        }
        this.launchRpm = 0;
        if (r.ch && r.ch.targetHeat > 0) {
          this.heat = r.ch.targetHeat;
          this.spawnCop();
        }
      }
      return;
    }

    if (r.s === 'go') r.t += dt;

    const remDist = (idx: number, x: number, z: number) =>
      idx < r.W.length ? Math.hypot(r.W[idx][0] - x, r.W[idx][1] - z) + r.L[idx] : 0;
    const playerRem = remDist(r.i, this.px, this.pz);
    const unlockedBoroughs = getEffectiveUnlockedBoroughs(
      this.save,
      this.finaleActive,
      this.save.openWorld,
    );

    for (let ri = 0; ri < r.R.length; ri++) {
      const v = r.R[ri];
      if (v.f) continue;

      if (r.s === 'go') {
        v.bc = Math.max(0, v.bc - dt);
        if (v.level === this.pLevel) {
          const pPos = { x: this.px, z: this.pz };
          const pVel = { vx: this.vx, vz: this.vz };
          const vPos = { x: v.x, z: v.z };
          const vVel = { vx: Math.sin(v.h) * v.v, vz: Math.cos(v.h) * v.v };
          const imp = resolveCarToCarCollision(pPos, pVel, vPos, vVel, 3.6, 0.5);
          if (imp > 0) {
            this.px = pPos.x;
            this.pz = pPos.z;
            this.vx = pVel.vx;
            this.vz = pVel.vz;
            v.x = vPos.x;
            v.z = vPos.z;
            if (v.bc <= 0) {
              v.bc = 0.5;
              v.hp -= imp * 1.4;
              v.v *= 0.72;
              this.shake = Math.max(this.shake, Math.min(0.6, imp / 30));
              this.sparks.emit((this.px + v.x) / 2, this.py, (this.pz + v.z) / 2, 10);
              this.triggerCrashSfx(imp / 35);
              if (v.hp <= 0) {
                v.f = true;
                v.out = true;
                v.m.visible = false;
                this.say('Rival wrecked!', '#7fe6ff');
                continue;
              }
            }
          }
        }
        // Rival-to-rival pack collisions so rivals don't overlap each other
        for (let rj = ri + 1; rj < r.R.length; rj++) {
          const v2 = r.R[rj];
          if (v2.f || v2.level !== v.level) continue;
          const aP = { x: v.x, z: v.z };
          const aV = { vx: Math.sin(v.h) * v.v, vz: Math.cos(v.h) * v.v };
          const bP = { x: v2.x, z: v2.z };
          const bV = { vx: Math.sin(v2.h) * v2.v, vz: Math.cos(v2.h) * v2.v };
          if (resolveCarToCarCollision(aP, aV, bP, bV, 3.3, 0.5) > 0) {
            v.x = aP.x;
            v.z = aP.z;
            v2.x = bP.x;
            v2.z = bP.z;
          }
        }
      }

      const w = r.W[v.i];
      const [aimX, aimZ] = nextRoadGraphTarget(v.x, v.z, v.level, w[0], w[1], w[2]);
      const err = angleDiff(Math.atan2(aimX - v.x, aimZ - v.z), v.h);
      const k = this.catchUp ? Math.max(-0.1, Math.min(0.14, (remDist(v.i, v.x, v.z) - playerRem) / 700)) : 0;
      v.h += Math.max(-2.6 * dt, Math.min(2.6 * dt, err));
      v.v += (v.b * (1 + k) * (1 - 0.38 * Math.min(1, Math.abs(err))) - v.v) * Math.min(1, dt * 1.5);
      v.x += Math.sin(v.h) * v.v * dt;
      v.z += Math.cos(v.h) * v.v * dt;
      const rRamp = getSkywayRampInfo(v.x, v.z);
      if (rRamp.onRamp) {
        if (rRamp.t > 0.6) v.level = 1;
        else if (rRamp.t < 0.4) v.level = 0;
      } else if (isOnSkywayCorridor(v.x, v.z, 12) && w[2] === 1) {
        v.level = 1;
      } else if (w[2] === 0 && !isOnSkywayCorridor(v.x, v.z, 12)) {
        v.level = 0;
      }
      const targetVy = groundHeight(v.x, v.z) + (rRamp.onRamp ? rRamp.heightOffset : v.level === 1 ? 9.2 : 0);
      v.y += (targetVy - v.y) * Math.min(1, dt * 14);
      clampToRoadWalls(v, unlockedBoroughs, v.level);
      if (Math.hypot(w[0] - v.x, w[1] - v.z) < 16) {
        if (r.ty === 'speedtrap') {
          v.sp.push(Math.round(v.v * 3.6 * 10) / 10);
        }
        if (++v.i >= r.W.length) {
          v.f = true;
          v.finTime = r.t;
          r.fin++;
        }
      }
    }

    if (r.s === 'go') {
      if (r.ty === 'speedtrap') {
        const playerName = this.save.playerName?.trim() || 'Player';
        const ranked = rankSpeedtrapEntrants([
          { id: 'player', name: playerName, trapSpeedsKmh: r.sp, isPlayer: true },
          ...r.R.map((v, idx) => ({
            id: `rival-${idx}`,
            name: v.name,
            trapSpeedsKmh: v.sp,
            out: v.out,
          })),
        ]);
        r.pos = ranked.find((e) => e.isPlayer)?.pos ?? 1;
      } else {
        r.pos = 1 + r.R.filter((v) => !v.out && (v.f || remDist(v.i, v.x, v.z) < playerRem)).length;
      }

      if (r.ty === 'knockout' && r.i > 0 && r.i % 4 === 0 && r.i > r.ko) {
        r.ko = r.i;
        let worst: RivalUnit | null = null;
        let worstDist = playerRem;
        for (const v of r.R) {
          if (!v.f) {
            const d = remDist(v.i, v.x, v.z);
            if (d > worstDist) {
              worstDist = d;
              worst = v;
            }
          }
        }
        if (worst) {
          worst.f = true;
          worst.out = true;
          worst.m.visible = false;
          this.say('Knocked out! Last place eliminated', '#7fe6ff');
        } else {
          r.s = 'done';
          r.place = 4;
          const standings = this.buildRaceStandings(r, playerRem);
          this.raceResult = {
            title: 'Eliminated',
            subtitle: `Lap Knockout${r.cp ? ` · ${BLACKLIST[r.cp.ri].name}` : r.ch ? ` · ${r.ch.title}` : ''}`,
            timeText: `Time ${r.t.toFixed(1)}s`,
            payoutText: 'Payout $0',
            isEliminated: true,
            standings,
            ttl: 3.8,
          };
          this.say('Eliminated in Lap Knockout!', '#ff2a3d');
          r.d = 4.0;
          if (r.cp) this.completeCampaignEvent(r, 0);
          if (r.ch) this.completeChallengeEvent(r);
          return;
        }
      }

      if (r.ty === 'tollbooth') r.tl -= dt;
      const wp = r.W[r.i];
      if (Math.hypot(wp[0] - this.px, wp[1] - this.pz) < 20) {
        if (r.ty === 'speedtrap') r.sp.push(Math.round(Math.hypot(this.vx, this.vz) * 3.6 * 10) / 10);
        if (r.ty === 'tollbooth') {
          r.tl += 7;
          this.notifyFeed('+7s checkpoint bonus', '#7fe6ff');
        }
        if (++r.i >= r.W.length) {
          r.s = 'done';
          let avgKmh = 0;
          let cumKmh = 0;
          let standings: RaceStandingEntry[] = [];
          let placeLabel = '';
          let timeText = `Time ${r.t.toFixed(1)}s`;

          if (r.ty === 'speedtrap') {
            cumKmh = r.sp.reduce((a, b) => a + b, 0);
            avgKmh = cumKmh / Math.max(1, r.sp.length);
            const playerName = this.save.playerName?.trim() || 'Player';
            const ranked = rankSpeedtrapEntrants([
              { id: 'player', name: playerName, trapSpeedsKmh: r.sp, isPlayer: true },
              ...r.R.map((v, idx) => ({
                id: `rival-${idx}`,
                name: v.name,
                trapSpeedsKmh: v.sp,
                out: v.out,
              })),
            ]);
            r.place = ranked.find((e) => e.isPlayer)?.pos ?? 1;
            standings = ranked.map((e) => ({
              pos: e.pos,
              name: e.name,
              stat: e.out
                ? 'Wrecked'
                : `${Math.round(e.cumulativeKmh)} km/h (${e.trapsPassed}/${r.W.length})`,
              isPlayer: e.isPlayer,
              out: e.out,
            }));
            placeLabel = ['1st', '2nd', '3rd', '4th'][r.place - 1] ?? '4th';
            timeText = `Time ${r.t.toFixed(1)}s · Total ${Math.round(cumKmh)} km/h`;
          } else if (r.ty === 'drift') {
            if (this.driftScore > 0) {
              r.driftBankedScore += this.driftScore;
              this.driftScore = 0;
            }
            this.drT = 0;
            this.driftChain = 1;
            const totalDrift = r.driftBankedScore;
            const evalDrift = evaluateDriftResult(totalDrift, r.driftTargets);
            r.place = evalDrift.place;
            placeLabel = evalDrift.medal === 'None' ? 'No Medal' : `${evalDrift.medal} Medal`;
            timeText = `Score ${totalDrift.toLocaleString()} pts · Time ${r.t.toFixed(1)}s`;
            const playerName = this.save.playerName?.trim() || 'Player';
            const rows = [
              { name: 'Gold Medal Target', score: r.driftTargets.gold, isPlayer: false },
              { name: 'Silver Medal Target', score: r.driftTargets.silver, isPlayer: false },
              { name: 'Bronze Medal Target', score: r.driftTargets.bronze, isPlayer: false },
              { name: playerName, score: totalDrift, isPlayer: true },
            ];
            rows.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.isPlayer ? -1 : 1));
            standings = rows.map((row, idx) => ({
              pos: idx + 1,
              name: row.name,
              stat: `${row.score.toLocaleString()} pts`,
              isPlayer: row.isPlayer,
            }));
          } else {
            r.place = r.fin + 1;
            placeLabel = ['1st', '2nd', '3rd', '4th'][r.place - 1] ?? '4th';
            standings = this.buildRaceStandings(r, 0, r.t);
          }

          const payoutTable =
            r.ty === 'tollbooth'
              ? [0, 800, 450, 200, 80]
              : r.ty === 'drag'
                ? [0, 900, 400, 150]
                : r.ty === 'drift'
                  ? [0, 850, 450, 200, 75]
                  : [0, 750, 350, 150, 60];
          const payout = payoutTable[r.place] ?? 60;
          this.save.cash += payout;
          if (r.place === 1) {
            this.save.eventsWon = (this.save.eventsWon | 0) + 1;
          }
          persistSave(this.save);

          this.raceResult = {
            title: placeLabel,
            subtitle: `${r.routeName ?? EVENT_LABELS[r.ty]}${r.cp ? ` · ${BLACKLIST[r.cp.ri].name}` : r.ch ? ` · ${r.ch.title}` : ''}`,
            timeText,
            payoutText: `Payout +$${payout.toLocaleString()}`,
            isEliminated: r.ty === 'drift' && r.place === 4,
            standings,
            ttl: 4.6,
          };
          this.say(`${placeLabel} +$${payout.toLocaleString()}`, '#ffd08a');
          r.d = 4.6;
          if (r.cp) this.completeCampaignEvent(r, avgKmh);
          if (r.ch) this.completeChallengeEvent(r);
        } else if (r.ty === 'speedtrap') {
          this.say(`${Math.round(r.sp[r.sp.length - 1])} km/h`, '#7fe6ff');
        } else if (r.ty === 'drift' && r.driftSections[r.i]) {
          this.notifyFeed('Marked Drift Section · 2x Multiplier!', '#7fe6ff', 1.6);
        }
      } else if (r.ty === 'tollbooth' && r.tl <= 0) {
        r.s = 'done';
        r.place = 4;
        const standings = this.buildRaceStandings(r, playerRem);
        this.raceResult = {
          title: 'Time Up',
          subtitle: `${r.routeName ?? EVENT_LABELS[r.ty]}${r.cp ? ` · ${BLACKLIST[r.cp.ri].name}` : r.ch ? ` · ${r.ch.title}` : ''}`,
          timeText: `Time ${r.t.toFixed(1)}s`,
          payoutText: 'Payout $0',
          isEliminated: true,
          standings,
          ttl: 3.8,
        };
        this.say('Out of time', '#ff7a1a');
        r.d = 3.8;
        if (r.cp) this.completeCampaignEvent(r, 0);
        if (r.ch) this.completeChallengeEvent(r);
      } else if (r.t > 420) {
        this.say('Race abandoned', '#ff7a1a');
        this.endRace();
      }
    } else if ((r.d -= dt) <= 0) {
      this.endRace();
    }
  }

  private buildRaceStandings(
    r: RaceRuntime,
    playerRem: number,
    playerFinishedTime?: number,
  ): RaceStandingEntry[] {
    const playerName = this.save.playerName?.trim() || 'Player';
    const remDist = (idx: number, x: number, z: number) =>
      idx < r.W.length ? Math.hypot(r.W[idx][0] - x, r.W[idx][1] - z) + r.L[idx] : 0;
    const isPlayerOut =
      r.place >= 4 && (r.ty === 'knockout' || (r.ty === 'tollbooth' && r.tl <= 0)) ||
      (r.ty === 'drag' && this.dragEngineBlown);
    const entries = [
      {
        name: playerName,
        isPlayer: true,
        out: isPlayerOut,
        finished: playerFinishedTime !== undefined && !isPlayerOut,
        finTime: playerFinishedTime ?? r.t,
        rem: playerRem,
      },
      ...r.R.map((v) => ({
        name: v.name,
        isPlayer: false,
        out: v.out,
        finished: v.f && !v.out,
        finTime: v.finTime || r.t,
        rem: remDist(v.i, v.x, v.z),
      })),
    ];
    entries.sort((a, b) => {
      if (a.out !== b.out) return a.out ? 1 : -1;
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && b.finished) return a.finTime - b.finTime;
      return a.rem - b.rem;
    });
    return entries.map((e, idx) => ({
      pos: idx + 1,
      name: e.name,
      stat: e.out
        ? r.ty === 'drag' && e.isPlayer && this.dragEngineBlown
          ? 'Blown Engine'
          : r.ty === 'knockout'
            ? 'Eliminated'
            : r.ty === 'tollbooth' && e.isPlayer
              ? 'Time Up'
              : 'Wrecked'
        : e.finished
          ? `${e.finTime.toFixed(1)}s`
          : `+${Math.round(e.rem)}m`,
      isPlayer: e.isPlayer,
      out: e.out,
    }));
  }

  private formatRaceStatus(): string {
    const r = this.race;
    if (!r) return '';
    const prefix = r.cp
      ? `${BLACKLIST[r.cp.ri].name} ${r.cp.k + 1}/3 · `
      : r.ch
        ? `${r.ch.title} · `
        : r.routeName
          ? `${r.routeName} · `
          : '';
    if (r.s === 'cd') return `${prefix}${EVENT_LABELS[r.ty]} — Get Ready`;
    if (r.s === 'done') {
      if (r.ty === 'drift') return `${prefix}Drift Finished · ${r.driftBankedScore.toLocaleString()} pts`;
      return `${prefix}Finished P${r.place}`;
    }
    let detail = `P${r.pos}/${r.R.length + 1}`;
    if (r.ty === 'circuit' || r.ty === 'knockout') {
      const totalLaps = r.ty === 'knockout' ? 3 : r.laps;
      detail = `Lap ${1 + ((Math.min(r.i, r.W.length - 1) / 4) | 0)}/${totalLaps} · P${r.pos}/${r.R.length + 1}`;
    } else if (r.ty === 'tollbooth') {
      detail = `Gate ${Math.min(r.i + 1, r.W.length)}/${r.W.length} · P${r.pos}/${r.R.length + 1} · ${Math.max(0, r.tl).toFixed(0)}s`;
    } else if (r.ty === 'speedtrap') {
      const cumKmh = Math.round(r.sp.reduce((a, b) => a + b, 0));
      detail = `Trap ${Math.min(r.i + 1, r.W.length)}/${r.W.length} · ${cumKmh} km/h · P${r.pos}/${r.R.length + 1}`;
    } else if (r.ty === 'drift') {
      const total = r.driftBankedScore + this.driftScore;
      const inSec = r.driftSections[r.i] ? ' · 2x ZONE' : '';
      detail = `Drift ${total.toLocaleString()} / ${r.driftTargets.gold.toLocaleString()} · ${this.driftChain}x${inSec}`;
    } else if (r.ty === 'drag') {
      detail = `P${r.pos}/${r.R.length + 1} · Gear ${this.dragGear}`;
    }
    return `${prefix}${detail} · ${r.t.toFixed(1)}s`;
  }

  // ==================== PURSUIT & POLICE ====================

  private triggerCrashSfx(severity: number): void {
    if (this.crashSfxCd > 0) return;
    this.crashSfxCd = 0.16;
    this.audio.playCrash(Math.max(0.25, Math.min(1, severity)));
  }

  private triggerOffence(label: string, weight: number, cost: number): void {
    this.save.inf = (this.save.inf | 0) + 1;
    if (this.heat > 0) {
      this.costToState += cost;
      this.save.totalCostToState = (this.save.totalCostToState | 0) + cost;
      this.bounty += weight * 100;
      return;
    }
    const storedHeat = this.save.hs[this.save.sel] | 0;
    const sightRange = storedHeat > 0 ? 185 : 130;
    if (this.patrolCops.some((c) => Math.hypot(c.x - this.px, c.z - this.pz) < sightRange)) {
      this.startWanted(storedHeat);
      this.say(`${label} spotted by patrol!`, '#ff7a1a');
    }
  }

  private startWanted(storedHeat: number): void {
    if (this.heatCd > 0 || this.race) return;
    if (this.heat === 0) {
      this.beliefMap.clear();
      this.pendingRoadblock = null;
      this.despawnStreetRacer();
      this.backupWaveTimer = 0;
      this.waveCount = 0;
      this.bounty = 0;
      this.bountyTick = 0;
      this.pursuitTime = 0;
      this.costToState = 0;
      this.kills = 0;
      this.roadblocksDodged = 0;
      this.speedCamsHitInPursuit = 0;
      this.breakersTrippedInPursuit = 0;
      this.completedMilestonesInPursuit.clear();
      this.crossSpawned = false;
      this.activeMilestoneIdx = (Math.random() * MILESTONES.length) | 0;
      this.milestone = { ...MILESTONES[this.activeMilestoneIdx], done: false };
      this.heat = Math.max(1, storedHeat > 0 ? storedHeat : 1);
    } else {
      this.heat = Math.min(6, this.heat + 1);
    }
    this.beliefMap.recordSighting(this.px, this.pz, 1.0);
    this.cdActive = false;
    this.heatCd = 6;
    this.say(`Wanted ${'★'.repeat(this.heat)}`, '#ff7a1a');
  }

  private spawnCop(): void {
    const activeRoadblockCars = this.obstacles.filter((o) => o.k === 'c' || o.k === 'r').length;
    if (this.cops.length + activeRoadblockCars >= getMaxTotalPoliceUnits(this.heat || 1)) return;
    const isCross = this.heat >= 5 && !this.crossSpawned;
    if (isCross) {
      this.crossSpawned = true;
      this.say('Sergeant Cross joins the pursuit!', '#ff2a3d');
    }
    const r = Math.random();
    const copVariant: CopVariant = isCross
      ? 'cross'
      : this.heat <= 1
        ? 'civic'
        : this.heat === 2
          ? r < 0.5
            ? 'interceptor'
            : 'civic'
          : this.heat === 3
            ? r < 0.55
              ? 'interceptor'
              : 'state'
            : this.heat === 4
              ? r < 0.25
                ? 'federal'
                : r < 0.7
                  ? 'state'
                  : 'interceptor'
              : r < 0.6
                ? 'federal'
                : r < 0.85
                  ? 'state'
                  : 'interceptor';
    const tr: 0 | 1 | 2 =
      isCross || copVariant === 'federal' ? 2 : copVariant === 'state' || copVariant === 'interceptor' ? 1 : 0;
    const spec = COP_VARIANT_SPECS[copVariant];
    const m = createCarGroup(this.scene, this.mats, spec.baseColor, 'cop', {
      copVariant,
      silhouette: spec.silhouette,
      bodyScale: spec.bodyScale,
      spoiler: spec.spoiler,
      quality: this.save.qualityPreset,
    });
    const c: CopUnit = {
      x: 0,
      z: 0,
      h: 0,
      v: 25,
      level: this.pLevel,
      hit: 0,
      tr,
      variant: copVariant,
      engineType: spec.engineType,
      mass: spec.mass,
      aggression: rollUnitAggression(this.time * 97 + this.cops.length * 31 + 3, this.heat || 1),
      inSight: true,
      searchTargetX: this.px,
      searchTargetZ: this.pz,
      cx: isCross,
      rh: false,
      rv: 0,
      hp: spec.baseHp,
      pc: 0,
      m,
    };
    this.spawnBehindPlayer(c);
    c.h = Math.atan2(this.px - c.x, this.pz - c.z);
    this.cops.push(c);
  }

  private spawnRhino(forceSwat = false): void {
    const activeRoadblockCars = this.obstacles.filter((o) => o.k === 'c' || o.k === 'r').length;
    if (this.cops.length + activeRoadblockCars >= getMaxTotalPoliceUnits(this.heat || 1)) return;
    const tier = getRhinoTier(this.heat);
    const useSwat = forceSwat || (this.heat >= 4 && Math.random() < 0.35);
    const variant: CopVariant = useSwat ? 'swat' : 'rhino';
    const spec = COP_VARIANT_SPECS[variant];
    const m = createCarGroup(this.scene, this.mats, useSwat ? spec.baseColor : tier.colorHex, 'cop', {
      copVariant: variant,
      silhouette: spec.silhouette,
      bodyScale: spec.bodyScale,
      spoiler: false,
      quality: this.save.qualityPreset,
    });
    m.scale.set(1 + tier.tier * 0.04, 1 + tier.tier * 0.03, 1.02);
    const c: CopUnit = {
      x: 0,
      z: 0,
      h: 0,
      v: 30,
      level: this.pLevel,
      hit: 0,
      tr: 1,
      variant,
      engineType: spec.engineType,
      mass: spec.mass,
      aggression: rollUnitAggression(this.time * 113 + this.cops.length * 19 + 7, this.heat || 1),
      inSight: true,
      searchTargetX: this.px,
      searchTargetZ: this.pz,
      cx: false,
      rh: true,
      rv: tier.tier,
      hp: useSwat ? spec.baseHp : tier.hp,
      pc: 0,
      m,
    };
    this.spawnAheadOfPlayer(c);
    c.h = Math.atan2(this.px - c.x, this.pz - c.z);
    this.cops.push(c);
    this.say(`${useSwat ? 'SRU Tactical Enforcer' : tier.label} ahead — dodge!`, '#ff7a1a');
  }

  private spawnBehindPlayer(c: { x: number; z: number }): void {
    const fx = Math.sin(this.h);
    const fz = Math.cos(this.h);
    const d = randRange(130, 170);
    let x = this.px - fx * d;
    let z = this.pz - fz * d;
    if (Math.abs(fx) > Math.abs(fz)) z = Math.round(z / BLOCK_SIZE) * BLOCK_SIZE;
    else x = Math.round(x / BLOCK_SIZE) * BLOCK_SIZE;
    if ((z >= RIVER_Z) !== (this.pz >= RIVER_Z)) z = this.pz >= RIVER_Z ? 1260 : 1120;
    c.x = Math.max(-HALF_WORLD, Math.min(HALF_WORLD, x));
    c.z = Math.max(-HALF_WORLD, Math.min(HALF_WORLD, z));
  }

  private spawnAheadOfPlayer(c: { x: number; z: number }): void {
    const fx = Math.sin(this.h);
    const fz = Math.cos(this.h);
    const d = randRange(200, 260);
    let x = this.px + fx * d;
    let z = this.pz + fz * d;
    if (Math.abs(fx) > Math.abs(fz)) z = Math.round(z / BLOCK_SIZE) * BLOCK_SIZE;
    else x = Math.round(x / BLOCK_SIZE) * BLOCK_SIZE;
    if ((z >= RIVER_Z) !== (this.pz >= RIVER_Z)) z = this.pz >= RIVER_Z ? 1260 : 1120;
    c.x = Math.max(-HALF_WORLD, Math.min(HALF_WORLD, x));
    c.z = Math.max(-HALF_WORLD, Math.min(HALF_WORLD, z));
  }

  private startCooldown(): void {
    if (this.finaleActive) return;
    this.cdActive = true;
    const searchSec = TUNING.searchSeconds[this.heat] ?? 10 + 4 * this.heat;
    this.cdTotal = this.cdTimer = searchSec;
    this.backupCheck = 6;
    this.clearCops();
    this.say('Cooldown: stay hidden (green dots or tunnel 3x)', '#7fe6ff');
  }

  private updateCooldown(dt: number): void {
    const hid =
      isHidingSpot(this.px, this.pz) ||
      isUnderBridge(this.px, this.pz) ||
      isInsideTunnel(this.px, this.pz, this.pLevel);
    if (!this.heliLocked || hid) {
      this.cdTimer -= dt * (hid ? 3 : 1);
    }
    if ((this.backupCheck -= dt) <= 0) {
      this.backupCheck = randRange(8, 11);
      if (this.cops.length === 0) this.spawnCop();
    }
    let nearest = 1e9;
    for (const c of this.cops) {
      nearest = Math.min(nearest, Math.hypot(c.x - this.px, c.z - this.pz));
    }
    const sightRange = computeCopSightRange(
      this.dayNight.nightFactor,
      this.dayNight.vehicleLightsOn || this.highBeamsOn,
    );
    const spotDist = Math.max(75, Math.min(130, sightRange * 0.7));
    if (nearest < spotDist && !hid) {
      this.cdActive = false;
      this.esc = 0;
      this.beliefMap.recordSighting(this.px, this.pz, 1.0);
      this.say('Spotted! Pursuit resumes', '#ff2a3d');
      return;
    }
    if (this.cdTimer <= 0) {
      const bonus = 150 * this.heat + Math.round(this.bounty / 20);
      this.save.cash += bonus;
      this.save.bty = (this.save.bty | 0) + this.bounty;
      this.save.hs[this.save.sel] = this.heat;
      this.save.pursuitsEvaded = (this.save.pursuitsEvaded | 0) + 1;
      persistSave(this.save);
      this.say(`Escaped +$${bonus.toLocaleString()} (Bounty ${this.bounty.toLocaleString()})`, '#7fe6ff');
      this.heat = 0;
      this.tireBlown = false;
      this.bounty = 0;
      this.cdActive = false;
      this.clearCops();
      this.beliefMap.clear();
    }
  }

  private clearCops(): void {
    this.cops.forEach((c) => disposeCarGroup(this.scene, c.m, this.mats));
    this.cops = [];
    this.esc = 0;
    this.bust = 0;
    this.pendingRoadblock = null;
  }

  public dismissArrest(): void {
    if (!this.arrestSnap) return;
    this.arrestSnap = null;
    this.px = Math.round(this.px / BLOCK_SIZE) * BLOCK_SIZE;
    this.pz = Math.round(this.pz / BLOCK_SIZE) * BLOCK_SIZE;
    this.pLevel = 0;
    this.py = groundHeight(this.px, this.pz);
    this.vx = 0;
    this.vz = 0;
    this.camInit = true;
    this.emitSnapshot(true);
  }

  private triggerDragEngineBlown(): void {
    const r = this.race;
    if (!r || r.ty !== 'drag' || r.s !== 'go') return;
    this.dragEngineBlown = true;
    this.clearHeldInputs();
    this.vx = 0;
    this.vz = 0;
    this.hp = Math.max(5, this.hp - 20);
    this.shake = 0.85;
    this.sparks.emit(this.px, this.py + 0.6, this.pz, 22);
    this.triggerCrashSfx(0.95);
    const remDist = (idx: number, x: number, z: number) =>
      idx < r.W.length ? Math.hypot(r.W[idx][0] - x, r.W[idx][1] - z) + r.L[idx] : 0;
    const playerRem = remDist(r.i, this.px, this.pz);
    r.s = 'done';
    r.place = r.R.length + 1;
    r.d = 4.4;
    const standings = this.buildRaceStandings(r, playerRem);
    this.raceResult = {
      title: 'Engine Blown',
      subtitle: `${r.routeName ?? EVENT_LABELS[r.ty]}${r.cp ? ` · ${BLACKLIST[r.cp.ri].name}` : r.ch ? ` · ${r.ch.title}` : ''}`,
      timeText: `DNF · Redline Overrev (${r.t.toFixed(1)}s)`,
      payoutText: 'Payout $0',
      isEliminated: true,
      standings,
      ttl: 4.4,
    };
    this.say('ENGINE BLOWN! Redline overrev — DNF', '#ff2a3d', 2.8);
    if (r.cp) this.completeCampaignEvent(r, 0);
    if (r.ch) this.completeChallengeEvent(r);
    this.emitSnapshot(true);
  }

  private handleBusted(): void {
    const res = resolveBustedOutcome(this.save, this.costToState);
    this.save = res.updatedSave;
    persistSave(this.save);
    if (res.swappedToCarIndex !== null) {
      this.applyCarVisuals();
    }
    this.arrestSnap = {
      strike: res.strikeCount,
      detail: res.message,
      ttl: 3.6,
    };
    this.clearHeldInputs();
    this.heat = 0;
    this.tireBlown = false;
    this.bounty = 0;
    this.cdActive = false;
    this.finaleActive = false;
    this.clearCops();
    this.vx = 0;
    this.vz = 0;
  }

  private tripBreaker(b: PursuitBreaker, by: 'player' | 'heli'): void {
    b.dn = true;
    b.rt = 120;
    b.m.rotation.z = 1.4;
    if (by === 'heli') {
      this.say('Helicopter knocked down a pursuit breaker!', '#ff7a1a');
      return;
    }
    let wrecked = 0;
    this.cops = this.cops.filter((c) => {
      if (Math.hypot(c.x - b.x, c.z - b.z) < 90) {
        disposeCarGroup(this.scene, c.m, this.mats);
        wrecked++;
        this.bounty += c.rh ? 15000 : COP_TIER_BOUNTY[c.tr];
        return false;
      }
      return true;
    });
    this.sparks.emit(b.x, groundHeight(b.x, b.z) + 1.5, b.z, 18);
    this.triggerCrashSfx(0.95);
    this.kills += wrecked;
    this.breakersTrippedInPursuit += 1;
    if (wrecked > 0) {
      this.pursuitBreakerSlowmo = 1.1;
    }
    this.save.copsWrecked = (this.save.copsWrecked | 0) + wrecked;
    this.costToState += wrecked * 5000;
    this.save.totalCostToState = (this.save.totalCostToState | 0) + wrecked * 5000;
    this.copHold = 6;
    this.sbMeter = Math.min(1, this.sbMeter + 0.25 * wrecked);
    this.save.cash += 300;
    this.say(`Pursuit breaker! ${wrecked} cops wrecked +$300`, '#7fe6ff');
  }

  private syncBreakers(dt: number): void {
    const bi = Math.round(this.px / BLOCK_SIZE);
    const bj = Math.round(this.pz / BLOCK_SIZE);
    for (let a = -3; a <= 3; a++) {
      for (let b = -3; b <= 3; b++) {
        const gi = bi + a;
        const gj = bj + b;
        const key = `${gi},${gj}`;
        if (isPursuitBreakerCell(gi, gj) && !this.breakers.has(key)) {
          const g = createPursuitBreakerMesh(this.mats.glowTex);
          const x = gi * BLOCK_SIZE + 30;
          const z = gj * BLOCK_SIZE + 7.5;
          g.position.set(x, groundHeight(x, z), z);
          this.scene.add(g);
          this.breakers.set(key, { x, z, m: g, dn: false, rt: 0 });
        }
      }
    }

    for (const [k, b] of this.breakers) {
      const d = Math.hypot(b.x - this.px, b.z - this.pz);
      if (d > 480) {
        this.scene.remove(b.m);
        this.breakers.delete(k);
        continue;
      }
      if (b.dn) {
        if ((b.rt -= dt) <= 0) {
          b.dn = false;
          b.m.rotation.z = 0;
        }
        continue;
      }
      if (d < 7.5 && this.pLevel === 0 && Math.hypot(this.vx, this.vz) > 15) {
        this.tripBreaker(b, 'player');
      } else if (this.heli && Math.hypot(this.heli.x - b.x, this.heli.z - b.z) < 22) {
        this.tripBreaker(b, 'heli');
      }
    }
  }

  private spawnPlannedRoadblock(plan: PredictiveRoadblockPlan): void {
    const { x: x0, z: z0, axis, gapRight, includeSpikes } = plan;
    const ax = axis === 1;

    if (includeSpikes && Math.random() < 0.45) {
      const gapOnPositiveSide = Math.random() < 0.5;
      const layout = computeSpikeStripLayout(gapOnPositiveSide);
      const halfConeZ = layout.stripWidth * 0.5 - 0.25;
      const g = new THREE.Group();
      const b = new THREE.Mesh(SHARED_BOX_GEO, this.spikeMat);
      b.scale.set(1.2, 0.1, layout.stripWidth);
      b.position.y = 0.06;
      const coneMat = new THREE.MeshBasicMaterial({ color: 0xff6b1a });
      for (const cz of [-halfConeZ, halfConeZ]) {
        const cone = new THREE.Mesh(this.coneGeo, coneMat);
        cone.position.set(0, 0.42, cz);
        g.add(cone);
      }
      g.add(b);
      this.scene.add(g);
      const stripX = ax ? x0 : x0 + layout.centerOffset;
      const stripZ = ax ? z0 + layout.centerOffset : z0;
      this.obstacles.push({
        x: stripX,
        z: stripZ,
        r: ax ? 0 : Math.PI / 2,
        m: g,
        k: 's',
        hit: 0,
        dx: 0,
        dz: 0,
        halfSpan: layout.halfHitSpan,
      });
      this.lastRoadblockPos = `(${Math.round(stripX)}, ${Math.round(stripZ)}) spike`;
      this.notifyFeed('Spike strip deployed — steer to open side!', '#ff7a1a');
      return;
    }

    const coneMat = new THREE.MeshBasicMaterial({ color: 0xff6b1a });
    const lanes = gapRight ? [-9.5, -5.5, -1.5] : [-1.5, 5.5, 9.5];
    const copVariant: CopVariant = this.heat >= 4 ? 'state' : 'civic';
    for (let idx = 0; idx < lanes.length; idx++) {
      const lane = lanes[idx];
      const m = createCarGroup(this.scene, this.mats, 0xe9ecf2, 'cop', { copVariant, quality: this.save.qualityPreset });
      if (idx === 0 || idx === lanes.length - 1) {
        const cone = new THREE.Mesh(this.coneGeo, coneMat);
        cone.position.set(0, 0.42, idx === 0 ? -3.2 : 3.2);
        m.add(cone);
      }
      this.obstacles.push({
        x: ax ? x0 : x0 + lane,
        z: ax ? z0 + lane : z0,
        r: ax ? 0 : Math.PI / 2,
        m,
        k: 'c',
        hit: 0,
        dx: 0,
        dz: 0,
      });
    }
    this.lastRoadblockPos = `(${Math.round(x0)}, ${Math.round(z0)}) static`;
    this.notifyFeed('Roadblock deployed — take the open shoulder', '#ff7a1a');
  }

  private spawnRollingRoadblock(): void {
    const rax = Math.abs(Math.sin(this.h)) > Math.abs(Math.cos(this.h));
    const sg = rax ? Math.sign(Math.sin(this.h)) : Math.sign(Math.cos(this.h));
    const d0 = randRange(160, 220);
    let x0 = rax ? this.px + sg * d0 : Math.round(this.px / BLOCK_SIZE) * BLOCK_SIZE;
    let z0 = rax ? Math.round(this.pz / BLOCK_SIZE) * BLOCK_SIZE : this.pz + sg * d0;
    x0 = Math.max(-HALF_WORLD, Math.min(HALF_WORLD, x0));
    z0 = Math.max(-HALF_WORLD, Math.min(HALF_WORLD, z0));
    const copVariant: CopVariant = this.heat >= 4 ? 'state' : 'civic';
    for (const lane of [-3.5, 3.5]) {
      const m = createCarGroup(this.scene, this.mats, 0xe9ecf2, 'cop', { copVariant, quality: this.save.qualityPreset });
      this.obstacles.push({
        x: rax ? x0 : x0 + lane,
        z: rax ? z0 + lane : z0,
        r: rax ? (sg > 0 ? Math.PI / 2 : -Math.PI / 2) : sg > 0 ? 0 : Math.PI,
        m,
        k: 'r',
        hit: 0,
        dx: rax ? sg : 0,
        dz: rax ? 0 : sg,
      });
    }
    this.lastRoadblockPos = `(${Math.round(x0)}, ${Math.round(z0)}) rolling`;
    this.notifyFeed('Rolling roadblock ahead!', '#ff7a1a');
  }

  private updateObstaclesAndHeli(dt: number): void {
    this.copHold = Math.max(0, this.copHold - dt);

    if (this.heli && this.heat < 4) {
      this.scene.remove(this.heli.m);
      this.heli = null;
      this.heliLocked = false;
    }
    if (!this.heli && this.heat >= 4 && !this.race) {
      const hm = createHelicopterMesh(this.scene);
      this.heli = {
        x: this.px - Math.sin(this.h) * 150,
        z: this.pz - Math.cos(this.h) * 150,
        y: 28,
        sw: 0,
        rm: false,
        hd: 0,
        m: hm.group,
        rotor: hm.rotor,
      };
    }

    if (this.heli) {
      const hc = this.heli;
      const inTun = isInsideTunnel(this.px, this.pz, this.pLevel);
      const underBr = isUnderBridge(this.px, this.pz);
      const hid = isHidingSpot(this.px, this.pz) || underBr || inTun;
      if ((underBr || inTun) && this.heliLocked) {
        this.notifyFeed(inTun ? 'Chopper lost thermal in Harbor Tunnel!' : 'Helicopter lost sight under bridge!', '#7fe6ff');
      }
      hc.hd = hid ? hc.hd + dt : 0;
      if (this.heat >= 5 && !hid && (this.swoopTimer -= dt) <= 0) {
        this.swoopTimer = randRange(10, 14);
        hc.sw = 2.4;
      }
      const sw = hc.sw > 0;
      if (sw) hc.sw -= dt;
      const dx = this.px + (sw ? 0 : Math.sin(this.h) * 20) - hc.x;
      const dz = this.pz + (sw ? 0 : Math.cos(this.h) * 20) - hc.z;
      const d = Math.hypot(dx, dz) || 1;
      const spd = hid && hc.hd > 1.5 ? 5 : Math.min(sw ? 72 : 62, d * 1.3);
      hc.x += (dx / d) * spd * dt;
      hc.z += (dz / d) * spd * dt;
      hc.y += ((sw ? 7 : 28) - hc.y) * Math.min(1, dt * 3);
      hc.m.position.set(hc.x, hc.y + groundHeight(hc.x, hc.z), hc.z);
      hc.m.rotation.y = Math.atan2(dx, dz);
      hc.rotor.rotation.y += dt * 30;
      const dd = Math.hypot(hc.x - this.px, hc.z - this.pz);
      if (sw && dd < 25) this.dust = Math.max(this.dust, 1.2);
      if (sw && dd < 9 && !hc.rm) {
        hc.rm = true;
        this.hp = Math.max(5, this.hp - 14);
        this.vx *= 0.6;
        this.vz *= 0.6;
        this.shake = 0.7;
        this.dust = 2;
        this.sparks.emit(this.px, this.py, this.pz, 14);
        this.triggerCrashSfx(0.8);
        this.say('Helicopter ram!', '#ff2a3d');
      }
      if (!sw) hc.rm = false;
      const locked = !hid && dd < 20;
      if (locked && !this.heliLocked) this.notifyFeed('Helicopter spotlight locked!', '#ff7a1a');
      this.heliLocked = locked;
    }

    if (this.heat === 0) {
      if (this.tireBlown) {
        this.tireBlown = false;
        this.notifyFeed('Pursuit ended — tires repaired', '#7fe6ff', 1.8);
      }
      this.obstacles.forEach((o) => disposeCarGroup(this.scene, o.m, this.mats));
      this.obstacles = [];
      this.pendingRoadblock = null;
      return;
    }

    if (this.pendingRoadblock) {
      if (shouldReplanRoadblock(this.pendingRoadblock.plan, this.px, this.pz, this.vx, this.vz, this.h)) {
        const unlocked = getEffectiveUnlockedBoroughs(this.save, this.finaleActive, this.save.openWorld);
        const activeRoadblockCars = this.obstacles.filter((o) => o.k === 'c' || o.k === 'r').length;
        const replan =
          canScheduleRoadblock(this.time - this.lastRoadblockAt, this.cops.length, activeRoadblockCars, this.heat, 3)
            ? planPredictiveRoadblock(this.px, this.pz, this.vx, this.vz, this.h, this.heat, unlocked)
            : null;
        if (replan) {
          this.pendingRoadblock = { plan: replan, timer: Math.min(this.pendingRoadblock.timer, replan.leadTimeSec) };
          this.notifyFeed('Roadblock re-routing ahead!', '#ff7a1a', 1.8);
        } else {
          this.pendingRoadblock = null;
        }
      } else {
        this.pendingRoadblock.timer -= dt;
        if (this.pendingRoadblock.timer <= 0) {
          const plan = this.pendingRoadblock.plan;
          this.pendingRoadblock = null;
          if (!this.cdActive && !this.race) {
            this.lastRoadblockAt = this.time;
            this.spawnPlannedRoadblock(plan);
          }
        }
      }
    } else if (
      (this.obTimer -= dt) <= 0 &&
      !this.cdActive &&
      !this.race &&
      this.obstacles.length < 5
    ) {
      const activeRoadblockCars = this.obstacles.filter((o) => o.k === 'c' || o.k === 'r').length;
      if (canScheduleRoadblock(this.time - this.lastRoadblockAt, this.cops.length, activeRoadblockCars, this.heat, 3)) {
        this.obTimer = randRange(20, 28);
        const unlocked = getEffectiveUnlockedBoroughs(this.save, this.finaleActive, this.save.openWorld);
        const plan = planPredictiveRoadblock(this.px, this.pz, this.vx, this.vz, this.h, this.heat, unlocked);
        if (plan) {
          this.lastRoadblockAt = this.time;
          this.pendingRoadblock = { plan, timer: plan.leadTimeSec };
          this.notifyFeed(
            `${plan.includeSpikes ? 'Spike roadblock' : 'Roadblock'} forming ahead (${Math.ceil(plan.leadTimeSec)}s)!`,
            '#ff7a1a',
            2.2,
          );
        }
      } else {
        this.obTimer = 2.0;
      }
    }
    if (this.heat >= 3 && !this.cdActive && !this.race && (this.rrTimer -= dt) <= 0) {
      this.rrTimer = randRange(35, 50);
      const activeRoadblockCars = this.obstacles.filter((o) => o.k === 'c' || o.k === 'r').length;
      if (this.cops.length + activeRoadblockCars + 2 <= getMaxTotalPoliceUnits(this.heat)) {
        this.spawnRollingRoadblock();
      }
    }

    this.syncBreakers(dt);

    this.obstacles = this.obstacles.filter((o) => {
      if (Math.hypot(o.x - this.px, o.z - this.pz) > 350) {
        disposeCarGroup(this.scene, o.m, this.mats);
        return false;
      }
      return true;
    });

    for (const o of this.obstacles) {
      if (this.pLevel === 1) continue; // Level 1 Skyway skips ground roadblocks cleanly
      if (o.k === 'r') {
        o.x += o.dx * 24 * dt;
        o.z += o.dz * 24 * dt;
        if (o.hit > 0) o.hit -= dt;
        else if (Math.hypot(o.x - this.px, o.z - this.pz) < 3.6) {
          o.hit = 2;
          const posObj = { x: this.px, z: this.pz };
          const velObj = { vx: this.vx, vz: this.vz };
          const oPos = { x: o.x, z: o.z };
          const oVel = { vx: o.dx * 24, vz: o.dz * 24 };
          resolveCarToCarCollision(posObj, velObj, oPos, oVel, 3.8, 0.55);
          this.px = posObj.x;
          this.pz = posObj.z;
          this.vx = velObj.vx;
          this.vz = velObj.vz;
          this.hp = Math.max(5, this.hp - 10);
          this.shake = 0.6;
          this.bust += 0.1;
          this.sparks.emit(this.px, this.py, this.pz, 12);
          this.triggerCrashSfx(0.7);
          this.say('Boxed in by rolling roadblock!', '#ff2a3d');
        }
        continue;
      }
      if (o.hit > 0) {
        o.hit -= dt;
        continue;
      }
      if (o.k === 'c') {
        const posObj = { x: this.px, z: this.pz };
        const velObj = { vx: this.vx, vz: this.vz };
        const imp = resolveCircleBoxImpulse(posObj, velObj, 1.65, {
          x: o.x,
          z: o.z,
          hx: o.r === 0 ? 1.15 : 2.3,
          hz: o.r === 0 ? 2.3 : 1.15,
        });
        if (imp > 0) {
          o.hit = 1.6;
          this.px = posObj.x;
          this.pz = posObj.z;
          this.vx = velObj.vx;
          this.vz = velObj.vz;
          this.hp = Math.max(5, this.hp - 14);
          this.shake = 0.7;
          this.sparks.emit(this.px, this.py, this.pz, 14);
          this.triggerCrashSfx(0.85);
          this.say('Roadblock impact!', '#ff2a3d');
        } else if (
          this.roadblockAvoidCd <= 0 &&
          Math.hypot(o.x - this.px, o.z - this.pz) < 18 &&
          Math.hypot(this.vx, this.vz) > 18
        ) {
          this.roadblocksDodged += 1;
          this.roadblockAvoidCd = 3.0;
          this.costToState += 1200;
          this.bounty += 800;
          this.notifyFeed('Roadblock evaded +800 bounty', '#7fe6ff', 1.4);
        }
      } else {
        const al = Math.abs(o.r ? this.pz - o.z : this.px - o.x);
        const la = Math.abs(o.r ? this.px - o.x : this.pz - o.z);
        if (al < 1.5 && la < (o.halfSpan ?? 7.6)) {
          o.hit = 1e9;
          this.tireBlown = true;
          this.say('Spike strip! Tires shredded', '#ff2a3d');
        }
      }
    }
  }

  // ==================== SOLID OBSTACLE COLLISIONS ====================

  private applySolidCollisions(
    pos: { x: number; z: number },
    vel: { vx: number; vz: number },
    level: RoadLevel,
  ): number {
    let maxImp = 0;

    // 1. Landmark solid structure colliders (Stadium inner bowl, Airport ATC & Hangar, University Hall, Broadcast Tower)
    if (level === 0) {
      for (const box of LANDMARK_COLLIDERS) {
        const imp = resolveCircleBoxImpulse(pos, vel, 1.75, box, 0.42);
        if (imp > maxImp) maxImp = imp;
      }
    }

    // 2. Physical WorldPlace garage buildings (corner buildings keep bay forecourt open)
    if (level === 0) {
      const unlockedBoroughs = getEffectiveUnlockedBoroughs(
        this.save,
        this.finaleActive,
        this.save.openWorld,
      );
      for (const wp of WORLD_PLACES) {
        if (wp.boroughIndex >= unlockedBoroughs) continue;
        const imp = resolveCircleBoxImpulse(pos, vel, 1.75, {
          x: wp.x + 25,
          z: wp.z - 25,
          hx: 9.5,
          hz: 8.5,
        }, 0.35);
        if (imp > maxImp) maxImp = imp;
      }
    }

    // 3. Solid city building blocks outside road avenues, open landmark pads & WorldPlace lots
    if (level === 0 && !isInsideLandmarkOpenPad(pos.x, pos.z)) {
      const bi = Math.floor(pos.x / BLOCK_SIZE);
      const bj = Math.floor(pos.z / BLOCK_SIZE);
      const dd = districtAt(bi, bj);
      if (dd !== 4 && dd < 6 && !(bi === 0 && bj === 0)) {
        const cx = (bi + 0.5) * BLOCK_SIZE;
        const cz = (bj + 0.5) * BLOCK_SIZE;
        const skipForLandmark = LANDMARKS.some((lm) => Math.hypot(cx - lm.x, cz - lm.z) < lm.radius * 0.82);
        if (!skipForLandmark) {
          for (let q = 0; q < 4; q++) {
            const bx = cx + (q % 2 ? 30 : -30);
            const bz = cz + (q > 1 ? 30 : -30);
            const nearPlace = WORLD_PLACES.some(
              (wp) => Math.hypot(bx - (wp.x + 25), bz - (wp.z - 25)) < 38,
            );
            if (nearPlace) continue;
            const imp = resolveCircleBoxImpulse(pos, vel, 1.75, { x: bx, z: bz, hx: 23, hz: 23 }, 0.35);
            if (imp > maxImp) maxImp = imp;
          }
        }
      }
    }

    return maxImp;
  }

  // ==================== MAIN PHYSICS & RENDER LOOP ====================

  private respawnTraffic(c: {
    x: number;
    z: number;
    h?: number;
    ax: 0 | 1;
    dir: 1 | -1;
    lane?: 0 | 1;
    latCoord?: number;
    v: number;
    baseV?: number;
    hit: number;
    nm?: number;
    wrongWayCd?: number;
    highBeamT?: number;
    hazardT?: number;
    evadeT?: number;
    evadeOff?: number;
    evadePanic?: number;
    honkT?: number;
    honkCd?: number;
    laneChangeT?: number;
    turnedCellId?: number;
    plannedCellId?: number;
    plannedAction?: TrafficManeuver;
    plannedNextAx?: 0 | 1;
    plannedNextDir?: 1 | -1;
    routeGoalGi?: number;
    routeGoalGj?: number;
    turnActive?: boolean;
    uturnActive?: boolean;
    civIdx?: number;
    turnInd?: -1 | 0 | 1;
    preOvertakeLane?: 0 | 1;
    postOvertakePending?: boolean;
    overtakeElapsed?: number;
    aiAccumDt?: number;
  }): void {
    const ax: 0 | 1 = Math.random() < 0.5 ? 0 : 1;
    const kOffset = Math.random() < 0.72 ? ((Math.random() * 3) | 0) - 1 : ((Math.random() * 5) | 0) - 2;
    const k = Math.max(
      -(HALF_BLOCKS - 1),
      Math.min(HALF_BLOCKS - 1, Math.round((ax ? this.pz : this.px) / BLOCK_SIZE) + kOffset),
    );
    const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
    const lane: 0 | 1 = Math.random() < 0.5 ? 0 : 1;
    const off = randRange(75, 250) * (Math.random() < 0.5 ? 1 : -1);
    c.ax = ax;
    c.dir = dir;
    if (c.h !== undefined) c.h = getHeadingVectors(ax, dir).headingRad;
    if (c.lane !== undefined) c.lane = lane;
    const spec = c.civIdx !== undefined ? CIVILIAN_SPECS[c.civIdx % CIVILIAN_SPECS.length] : null;
    const spd = spec
      ? spec.baseSpeed * (Math.abs(k) >= HALF_BLOCKS - 1 ? 1.45 : 1.0) * randRange(0.9, 1.15)
      : Math.abs(k) >= HALF_BLOCKS - 1
        ? randRange(24, 34)
        : randRange(12, 21);
    c.v = spd;
    if (c.baseV !== undefined) c.baseV = spd;
    c.hit = 0;
    if (c.nm !== undefined) c.nm = 0;
    if (c.wrongWayCd !== undefined) c.wrongWayCd = 0;
    if (c.highBeamT !== undefined) c.highBeamT = 0;
    if (c.hazardT !== undefined) c.hazardT = 0;
    if (c.evadeT !== undefined) c.evadeT = 0;
    if (c.evadeOff !== undefined) c.evadeOff = getLaneOffset(lane);
    if (c.evadePanic !== undefined) c.evadePanic = 0;
    if (c.honkT !== undefined) c.honkT = 0;
    if (c.honkCd !== undefined) c.honkCd = 0;
    if (c.laneChangeT !== undefined) c.laneChangeT = 0;
    if (c.turnedCellId !== undefined) c.turnedCellId = 999999;
    if (c.plannedCellId !== undefined) c.plannedCellId = 999999;
    if (c.plannedAction !== undefined) c.plannedAction = 'straight';
    if (c.plannedNextAx !== undefined) c.plannedNextAx = ax;
    if (c.plannedNextDir !== undefined) c.plannedNextDir = dir;
    if (c.turnActive !== undefined) c.turnActive = false;
    if (c.uturnActive !== undefined) c.uturnActive = false;
    if (c.turnInd !== undefined) c.turnInd = 0;
    if (c.preOvertakeLane !== undefined) c.preOvertakeLane = lane;
    if (c.postOvertakePending !== undefined) c.postOvertakePending = false;
    if (c.overtakeElapsed !== undefined) c.overtakeElapsed = 0;
    if (c.aiAccumDt !== undefined) c.aiAccumDt = 0;
    const lat = getRightHandRoadCoord(k * BLOCK_SIZE, ax, dir, lane);
    if (c.latCoord !== undefined) c.latCoord = lat;
    if (ax === 0) {
      c.x = lat;
      c.z = Math.max(-(HALF_WORLD - 60), Math.min(HALF_WORLD - 60, this.pz + off));
      if (c.z > 1126 && c.z < 1254 && !isBridgeX(c.x)) {
        c.z = c.z < 1190 ? 1090 : 1290;
      }
    } else {
      c.z = lat;
      c.x = Math.max(-(HALF_WORLD - 60), Math.min(HALF_WORLD - 60, this.px + off));
    }
    if (c.routeGoalGi !== undefined && c.routeGoalGj !== undefined) {
      const startGi = Math.round(c.x / BLOCK_SIZE);
      const startGj = Math.round(c.z / BLOCK_SIZE);
      const dest = pickRouteDestination(startGi, startGj, (c.civIdx ?? 0) * 13 + this.time * 0.37 + Math.random() * 50);
      c.routeGoalGi = dest.goalGi;
      c.routeGoalGj = dest.goalGj;
    }
  }

  private newGoal(): void {
    const unlockedBoroughs = getEffectiveUnlockedBoroughs(
      this.save,
      this.finaleActive,
      this.save.openWorld,
    );
    const maxX = unlockedBoroughs >= 2 ? HALF_WORLD : 140;
    const minZ = unlockedBoroughs >= 4 ? -HALF_WORLD : -560;
    const maxZ = unlockedBoroughs >= 3 ? HALF_WORLD : 980;
    const a = randRange(0, 6.28);
    const d = randRange(300, 560);
    this.goal = {
      x: Math.max(-HALF_WORLD, Math.min(maxX, Math.round((this.px + Math.sin(a) * d) / BLOCK_SIZE) * BLOCK_SIZE)),
      z: Math.max(minZ, Math.min(maxZ, Math.round((this.pz + Math.cos(a) * d) / BLOCK_SIZE) * BLOCK_SIZE)),
    };
  }

  private stepPhysics(dt: number): void {
    this.time += dt;
    if (this.crashSfxCd > 0) this.crashSfxCd -= dt;
    this.sparks.update(dt);

    if (this.screen === 'cutscene' && this.cutscene) {
      this.cutscene.elapsed += dt;
      if (this.cutscene.elapsed >= this.cutscene.duration) {
        this.skipCutscene();
      }
      return;
    }

    if (this.screen !== 'playing') return;
    if (this.arrestSnap) {
      this.vx = 0;
      this.vz = 0;
      if ((this.arrestSnap.ttl -= dt) <= 0) {
        this.dismissArrest();
      }
      return;
    }
    if (this.race && this.race.s === 'cd') {
      this.updateRace(dt);
      return;
    }

    this.pollGamepad();
    if (this.markerPicker) {
      this.vx = 0;
      this.vz = 0;
      return;
    }

    const kbLeft = !!(this.isActionHeld('steerLeft') || this.touchLeft);
    const kbRight = !!(this.isActionHeld('steerRight') || this.touchRight);
    const gas = !!(this.isActionHeld('throttle') || this.touchGas || this.gpGas);
    const br = !!(this.isActionHeld('brake') || this.touchBrake || this.gpBrake);
    const hb = !!(this.isActionHeld('handbrake') || this.touchDrift || this.gpDrift);
    this.gasHeld = gas;

    const sT = Math.abs(this.gpSteer) > 0.01 ? this.gpSteer : (kbRight ? 1 : 0) - (kbLeft ? 1 : 0);
    this.steer += (sT - this.steer) * Math.min(1, dt * (sT ? 9.5 : 14));

    let fx = Math.sin(this.h);
    let fz = Math.cos(this.h);
    const rxPre = -fz;
    const rzPre = fx;
    const vf0 = this.vx * fx + this.vz * fz;
    this.bo = !!((this.isActionHeld('nitro') || this.touchNitro || this.gpNitro) && this.nit > 0 && vf0 > 10);

    // Slipstream / Drafting check behind rivals & active traffic ahead
    let inSlipstream = false;
    if (vf0 > 26 && (gas || this.bo)) {
      if (this.race) {
        for (const v of this.race.R) {
          if (v.f || v.level !== this.pLevel) continue;
          const dx = v.x - this.px;
          const dz = v.z - this.pz;
          const ahead = dx * fx + dz * fz;
          const lat = Math.abs(dx * rxPre + dz * rzPre);
          if (ahead > 5 && ahead < 44 && lat < 3.4) {
            inSlipstream = true;
            break;
          }
        }
      }
      if (!inSlipstream && this.pLevel === 0) {
        const activeLim = this.getActiveTrafficLimit();
        for (let i = 0; i < activeLim; i++) {
          const tc = this.traffic[i];
          const dx = tc.x - this.px;
          const dz = tc.z - this.pz;
          const ahead = dx * fx + dz * fz;
          const lat = Math.abs(dx * rxPre + dz * rzPre);
          if (ahead > 5 && ahead < 38 && lat < 3.2) {
            inSlipstream = true;
            break;
          }
        }
      }
    }
    this.drafting = inSlipstream;

    const mxv =
      this.MV *
      (0.65 + (0.35 * this.hp) / 100) *
      (this.tireBlown ? 0.5 : 1) *
      (this.bo ? 1.35 : 1) *
      (this.drafting ? 1.11 : 1) *
      (this.shiftBoost > 0 ? 1.08 : 1);

    const activeSpec = CARS[this.challengeCarOverride ?? this.save.sel] ?? CARS[0];
    const isUtilityChassis = activeSpec.silhouette === 'suv' || activeSpec.silhouette === 'pickup';
    const sbHandling = this.sbActive ? 1.55 : 1;
    const assistMult = this.save.drivingAssist ? 1.08 : 1.0;
    const utilityTurnScale = isUtilityChassis ? 0.91 : 1.0;
    const rate =
      2.38 *
      this.HD *
      sbHandling *
      assistMult *
      utilityTurnScale *
      Math.min(1, Math.abs(vf0) / 14) *
      (1 - 0.32 * Math.min(1, Math.abs(vf0) / this.MV)) *
      (vf0 < 0 ? -1 : 1);
    const isDrag = this.race?.ty === 'drag' && this.race.s === 'go';
    if (isDrag) {
      const steerInputDir: -1 | 0 | 1 = sT < -0.35 ? -1 : sT > 0.35 ? 1 : 0;
      if (steerInputDir !== 0 && steerInputDir !== this.dragSteerPrev) {
        const nextLane: 0 | 1 = steerInputDir < 0 ? 0 : 1;
        if (nextLane !== this.dragLane) {
          this.dragLane = nextLane;
          this.bodyRoll = steerInputDir * 0.055;
          this.emitSnapshot(true);
        }
      }
      this.dragSteerPrev = steerInputDir;
      this.h += angleDiff(this.dragStripHeading, this.h) * Math.min(1, dt * 16);
    } else {
      const steerMult = hb && Math.abs(this.steer) > 0.08 ? 1.38 : 1;
      this.h -= this.steer * rate * dt * steerMult;
    }

    fx = Math.sin(this.h);
    fz = Math.cos(this.h);
    const rx = -fz;
    const rz = fx;
    let vf = this.vx * fx + this.vz * fz;
    let vl = this.vx * rx + this.vz * rz;

    // 6-Speed Automatic Transmission (or Manual outside Drag / Drag mode)
    const prevGear = this.currentGear;
    if (isDrag) {
      const dragSpec = computeDragAccelFactor(vf, this.dragGear, this.shiftBoost);
      this.currentGear = this.dragGear;
      this.currentRpmRatio = dragSpec.rpmRatio;
      this.revLimiterActive = dragSpec.inRedline;
      this.shiftHint = null;
      const rl = stepDragRedlineTimer(
        dragSpec.inRedline && (gas || this.bo),
        this.dragRedlineTime,
        dt,
        DRAG_BLOWUP_LIMIT_SEC,
      );
      this.dragRedlineTime = rl.nextSec;
      if (rl.blown && !this.dragEngineBlown) {
        this.triggerDragEngineBlown();
        return;
      }
      if (gas || this.bo) {
        vf += 34 * this.AC * (this.bo ? 1.5 : 1.7) * dragSpec.powerFactor * dt;
      } else {
        vf *= 1 - 0.32 * dt;
      }
      const sFx = Math.sin(this.dragStripHeading);
      const sFz = Math.cos(this.dragStripHeading);
      const sRx = -sFz;
      const sRz = sFx;
      const curLat = (this.px - this.dragBaseX) * sRx + (this.pz - this.dragBaseZ) * sRz;
      const latErr = DRAG_LANE_OFFSETS[this.dragLane] - curLat;
      const desiredVl = Math.max(-14, Math.min(14, latErr * 9.0));
      vl += (desiredVl - vl) * Math.min(1, dt * 14);
    } else if (this.settings.transmission === 'manual') {
      const manTrans = computeManualTransmission(vf, this.manualGear, gas, this.bo, this.shiftBoost);
      this.currentGear = manTrans.gear;
      this.currentRpmRatio = manTrans.rpmRatio;
      this.revLimiterActive = manTrans.revLimiterActive;
      this.shiftHint = manTrans.shiftHint;
      if (gas || this.bo) {
        const draftPull = this.drafting ? 1.15 : 1;
        const boostPull = this.bo ? 1.82 : 1;
        if (!manTrans.revLimiterActive) {
          vf +=
            34 *
            this.AC *
            manTrans.torqueMult *
            boostPull *
            draftPull *
            Math.max(0, 1 - vf / mxv) *
            dt;
        }
      } else {
        vf *= 1 - 0.36 * dt;
      }
      // Rev limiter speed ceiling holds current gear speed smoothly without engine blowup
      if (vf > manTrans.ceilingMs) {
        vf -= Math.min(vf - manTrans.ceilingMs, 22 * dt);
        this.revLimiterActive = true;
      }
    } else {
      const autoTrans = computeAutoTransmission(vf, mxv, gas, this.bo);
      this.currentGear = autoTrans.gear;
      this.currentRpmRatio = autoTrans.rpmRatio;
      this.revLimiterActive = false;
      this.shiftHint = null;
      if (gas || this.bo) {
        const draftPull = this.drafting ? 1.15 : 1;
        const boostPull = this.bo ? 1.82 : 1;
        vf +=
          34 *
          this.AC *
          autoTrans.torqueMult *
          boostPull *
          draftPull *
          Math.max(0, 1 - vf / mxv) *
          dt;
      } else {
        // Engine braking when off throttle
        vf *= 1 - 0.36 * dt;
      }
    }

    // Pooled 3D exhaust puffs, gear-shift backfire flames & twin nitro streams
    const tipBaseX = this.px - fx * 2.15;
    const tipBaseY = this.py + 0.38;
    const tipBaseZ = this.pz - fz * 2.15;
    const jetVx = this.vx * 0.28 - fx * 11;
    const jetVz = this.vz * 0.28 - fz * 11;
    if (this.currentGear > prevGear && (gas || this.bo) && vf > 12) {
      for (const side of [-0.52, 0.52]) {
        this.exhaustParticles.emitBackfire(
          tipBaseX + rx * side,
          tipBaseY,
          tipBaseZ + rz * side,
          jetVx,
          0.3,
          jetVz,
        );
      }
    }
    if ((this.bo || this.shiftBoost > 0) && (this.nitroParticleCd -= dt) <= 0) {
      this.nitroParticleCd = 0.022;
      for (const side of [-0.52, 0.52]) {
        this.exhaustParticles.emitNitro(
          tipBaseX + rx * side,
          tipBaseY,
          tipBaseZ + rz * side,
          jetVx * 1.4,
          0.2,
          jetVz * 1.4,
          true,
        );
        this.exhaustParticles.emitNitro(
          tipBaseX + rx * side,
          tipBaseY + 0.05,
          tipBaseZ + rz * side,
          jetVx,
          0.5,
          jetVz,
          false,
        );
      }
    } else if (gas && (this.exhaustParticleCd -= dt) <= 0) {
      this.exhaustParticleCd = 0.065;
      this.exhaustParticles.emitExhaust(
        tipBaseX + rx * 0.52,
        tipBaseY,
        tipBaseZ + rz * 0.52,
        this.vx * 0.35 - fx * 4,
        0.4,
        this.vz * 0.35 - fz * 4,
      );
    }

    if (vf > mxv) vf -= 24 * dt;
    if (br) {
      vf -= (vf > 1 ? 64 : 26) * dt;
      if (vf < -18) vf = -18;
    }

    // Controlled arcade drift grip curve + subtle counter-steer exit snap
    const speedRatio = Math.min(1, Math.max(0, vf) / this.MV);
    const lateralGrip =
      (hb
        ? 1.45
        : (7.8 - 3.6 * speedRatio * speedRatio) * (Math.abs(this.steer) < 0.15 ? 1.25 : 1)) *
      (isUtilityChassis ? 0.9 : 1.0);
    if (!isDrag) {
      vl *= Math.exp(-lateralGrip * dt);
    }
    if (hb && vf > 20 && Math.abs(this.steer) > 0.1) {
      // Gentle forward drive transfer so drifting carries corner exit speed
      vf = Math.max(vf, vf - 4 * dt);
    }

    this.slipIntensity = Math.min(1, Math.max(0, (Math.abs(vl) - 2.2) / 12));
    const inDriftEvent = this.race?.ty === 'drift' && this.race.s === 'go';
    const inDriftSection = inDriftEvent && Boolean(this.race?.driftSections[this.race.i]);
    const driftStep = computeDriftStep({
      fwdVel: vf,
      latVel: vl,
      dt,
      chainSec: this.drT,
      inDriftSection,
    });
    this.dr = driftStep.isDrifting;

    if (this.bo) this.nit = Math.max(0, this.nit - 0.29 * dt);
    else this.nit = Math.min(this.NM, this.nit + (this.drafting ? 0.08 : 0.032) * dt);

    if (driftStep.isDrifting) {
      this.drT = driftStep.nextChainSec;
      this.driftChain = driftStep.chainMultiplier;
      this.driftClearTimer = 1.1;
      this.driftScore += driftStep.pointsDelta;
      this.nit = Math.min(this.NM, this.nit + 0.13 * dt);
      if ((this.skidTimer -= dt) <= 0 && this.pvy === 0) {
        this.skidTimer = 0.035;
        this.skids.stamp(this.px - fx * 1.35 + rx * 0.85, this.py, this.pz - fz * 1.35 + rz * 0.85, this.h);
        this.skids.stamp(this.px - fx * 1.35 - rx * 0.85, this.py, this.pz - fz * 1.35 - rz * 0.85, this.h);
      }
    } else {
      if (this.driftScore > 0) {
        if ((this.driftClearTimer -= dt) <= 0) {
          if (inDriftEvent && this.race) {
            this.race.driftBankedScore += this.driftScore;
            this.notifyFeed(`Drift banked +${this.driftScore.toLocaleString()} pts`, '#7fe6ff', 1.4);
          } else if (this.driftScore >= 120) {
            const cashBonus = Math.min(1200, Math.round(this.driftScore * 0.18));
            this.save.cash += cashBonus;
            this.notifyFeed(`Drift ${this.driftScore.toLocaleString()} pts · +$${cashBonus}`, '#ffd08a', 1.8);
          }
          this.driftScore = 0;
          this.driftChain = inDriftSection ? 2 : 1;
          this.drT = 0;
        }
      } else {
        this.driftChain = inDriftSection ? 2 : 1;
        this.drT = 0;
      }
    }

    // Suspension roll, throttle squat, brake dive & rebound smoothing
    const rollMult = isUtilityChassis ? 1.48 : 1.0;
    const rollCap = isUtilityChassis ? 0.108 : 0.075;
    const targetRoll = Math.max(
      -rollCap,
      Math.min(rollCap, (this.steer * speedRatio * 0.055 + (vl / 30) * 0.04) * rollMult),
    );
    const targetPitchDyn =
      (this.bo ? -0.042 : gas ? -0.024 : br ? 0.045 : 0) + this.suspBounce;
    this.bodyRoll += (targetRoll - this.bodyRoll) * Math.min(1, dt * 11);
    this.bodyPitchDyn += (targetPitchDyn - this.bodyPitchDyn) * Math.min(1, dt * 12);
    this.suspBounce *= Math.exp(-9 * dt);

    this.vx = fx * vf + rx * vl;
    this.vz = fz * vf + rz * vl;
    this.px += this.vx * dt;
    this.pz += this.vz * dt;

    // Two-level Skyway, Ramps & Stunt Jumps vertical integration
    const spPre = Math.hypot(this.vx, this.vz);
    const baseG = groundHeight(this.px, this.pz);
    const vert = stepVerticalSurface(
      this.px,
      this.pz,
      baseG,
      this.pLevel,
      this.py,
      this.pvy,
      this.h,
      spPre,
      dt,
    );
    this.pLevel = vert.level;
    this.py = vert.y;
    this.pvy = vert.vy;
    this.pPitch = vert.pitch;
    if (vert.landedImpact > 5) {
      this.suspBounce = Math.min(0.11, vert.landedImpact * 0.008);
    }
    if (vert.landedImpact > 9) {
      this.shake = Math.max(this.shake, Math.min(0.55, vert.landedImpact / 28));
      this.sparks.emit(this.px, this.py, this.pz, 10);
      this.triggerCrashSfx(vert.landedImpact / 24);
    }

    const unlockedBoroughs = getEffectiveUnlockedBoroughs(
      this.save,
      this.finaleActive,
      this.save.openWorld,
    );
    const posObj = { x: this.px, z: this.pz };
    const velObj = { vx: this.vx, vz: this.vz };

    // Exempt mid-air stunt jumps over ground sidewalks/low blocks while still enforcing tall landmarks & world edges
    const isHighAirborneOnGround = vert.airborne && this.pLevel === 0 && this.py > baseG + 2.8;

    // Solid landmark & building colliders
    const solidImp = isHighAirborneOnGround ? 0 : this.applySolidCollisions(posObj, velObj, this.pLevel);
    if (solidImp > 0) {
      this.px = posObj.x;
      this.pz = posObj.z;
      this.vx = velObj.vx;
      this.vz = velObj.vz;
      if (this.driftScore > 0 && inDriftEvent) {
        this.notifyFeed('Wall hit — drift chain reset!', '#ff2a3d', 1.4);
      }
      this.driftScore = 0;
      this.driftChain = inDriftSection ? 2 : 1;
      this.drT = 0;
      this.driftClearTimer = 0;
      if (solidImp > 6) {
        this.shake = Math.max(this.shake, Math.min(0.65, solidImp / 36));
        this.hp = Math.max(5, this.hp - solidImp * 0.22);
        this.sparks.emit(this.px, this.py, this.pz, 12);
        this.triggerCrashSfx(solidImp / 32);
      }
    }

    // Road curb / skyway guardrail / locked district clamp with smooth tangential wall-scraping
    const wallHit = isHighAirborneOnGround
      ? 0
      : clampToRoadWalls(posObj, unlockedBoroughs, this.pLevel);
    if (wallHit) {
      const imp = Math.abs(wallHit === 1 || wallHit === 3 ? this.vx : this.vz);
      this.px = posObj.x;
      this.pz = posObj.z;
      if (wallHit === 1) {
        this.vx *= -0.18;
        this.vz *= 0.985;
      } else if (wallHit === 2) {
        this.vz *= -0.18;
        this.vx *= 0.985;
      } else {
        this.vx *= -0.25;
        this.vz *= -0.25;
      }
      if (this.driftScore > 0 || this.drT > 0) {
        if (inDriftEvent && this.driftScore > 0) {
          this.notifyFeed('Wall hit — drift chain reset!', '#ff2a3d', 1.4);
        }
        this.driftScore = 0;
        this.driftChain = inDriftSection ? 2 : 1;
        this.drT = 0;
        this.driftClearTimer = 0;
      }
      if (wallHit === 3 && this.lockToastCd <= 0) {
        this.lockToastCd = 2.5;
        const nextB = BOROUGHS[unlockedBoroughs];
        this.say(
          nextB ? `${nextB.name} locked — Beat ${nextB.unlockRivalName}` : 'Borough blockade ahead!',
          '#ff2a3d',
          2.4,
        );
      } else if (imp > 14) {
        this.shake = Math.max(this.shake, Math.min(0.45, imp / 48));
        this.hp = Math.max(5, this.hp - imp * 0.12);
        this.sparks.emit(this.px, this.py, this.pz, 7);
        this.triggerCrashSfx(imp / 44);
      }
    }

    if (this.garageExitCooldown > 0) this.garageExitCooldown = Math.max(0, this.garageExitCooldown - dt);
    if (this.roadblockAvoidCd > 0) this.roadblockAvoidCd = Math.max(0, this.roadblockAvoidCd - dt);
    if (this.lockToastCd > 0) this.lockToastCd -= dt;
    if (this.heatCd > 0) this.heatCd -= dt;
    if (this.shake > 0) this.shake -= dt;
    if (this.shiftBoost > 0) this.shiftBoost -= dt;
    if (this.dust > 0) this.dust -= dt;
    if (this.camFlash > 0) this.camFlash -= dt * 2;
    if (this.toast && (this.toast.ttl -= dt) <= 0) this.toast = null;
    if (this.feedText && (this.feedText.ttl -= dt) <= 0) this.feedText = null;
    for (let qi = this.toastQueue.length - 1; qi >= 0; qi--) {
      if ((this.toastQueue[qi].ttl -= dt) <= 0) {
        this.toastQueue.splice(qi, 1);
      }
    }
    if (this.raceResult && (this.raceResult.ttl -= dt) <= 0) this.raceResult = null;

    const sp = Math.hypot(this.vx, this.vz);
    this.playerRecentSpeedMs += (sp - this.playerRecentSpeedMs) * Math.min(1, dt * 0.45);
    const kmh = Math.round(sp * 3.6);
    if (kmh > (this.save.topSpeedKmh | 0)) {
      this.save.topSpeedKmh = kmh;
    }

    // Physical World Place proximity check & drive-in bay auto-entry
    let nearestPlace: WorldPlace | null = null;
    let bestPlaceDist = 20;
    for (const wp of WORLD_PLACES) {
      if (wp.boroughIndex >= unlockedBoroughs) continue;
      const pd = Math.hypot(wp.x - this.px, wp.z - this.pz);
      if (pd < bestPlaceDist) {
        bestPlaceDist = pd;
        nearestPlace = wp;
      }
    }
    this.nearbyPlace = nearestPlace;
    if (
      nearestPlace &&
      bestPlaceDist < 9.5 &&
      sp < 18 &&
      this.garageExitCooldown <= 0 &&
      this.heat === 0 &&
      !this.race &&
      !this.finaleActive
    ) {
      this.enterNearbyPlace();
      return;
    }

    // GPS arrival auto-clear & road-graph route updates
    if (this.gpsTarget) {
      if (
        this.gpsTarget.kind !== 'finale' &&
        Math.hypot(this.gpsTarget.x - this.px, this.gpsTarget.z - this.pz) < 24
      ) {
        this.say(`Arrived: ${this.gpsTarget.name}`, '#7fe6ff', 2.2);
        this.gpsTarget = null;
        this.refreshGpsRoute(true);
      } else {
        this.refreshGpsRoute(false);
      }
    }

    // Finale Escape arrival at Broadcast Tower
    if (this.finaleActive) {
      if (Math.hypot(FINAL_TOWER_POS.x - this.px, FINAL_TOWER_POS.z - this.pz) < 32) {
        this.completeSovereignFinale();
        return;
      }
    }

    // IDM + MOBIL Two-Lane Traffic AI + Post-Overtake Return + Distance Rate Scaling + Wrong-Way Evasion
    const activeTrafficLim = this.getActiveTrafficLimit();
    this.activeSirenSources.length = 0;
    if (this.heat > 0) {
      const nSirens = Math.min(8, this.cops.length);
      for (let sIdx = 0; sIdx < nSirens; sIdx++) {
        const slot = this.sirenSourcesPool[sIdx];
        slot.x = this.cops[sIdx].x;
        slot.z = this.cops[sIdx].z;
        this.activeSirenSources.push(slot);
      }
    }

    this.trafficFrameCounter++;
    const civAiStartMs = performance.now();

    for (let ti = 0; ti < activeTrafficLim; ti++) {
      const c = this.traffic[ti];
      const dxPre = c.x - this.px;
      const dzPre = c.z - this.pz;
      const d2Pre = dxPre * dxPre + dzPre * dzPre;
      const forceFullAi =
        c.turnActive || c.uturnActive || c.evadeT > 0 || c.laneChangeT > 0 || this.heat > 0 && this.obstacles.length > 0;

      if (!shouldStepTrafficAi(d2Pre, ti, this.trafficFrameCounter, c.aiAccumDt, forceFullAi)) {
        c.aiAccumDt += dt;
        c.x += Math.sin(c.h) * c.v * dt;
        c.z += Math.cos(c.h) * c.v * dt;
      } else {
        const aiDt = Math.min(0.25, dt + c.aiAccumDt);
        c.aiAccumDt = 0;

        if (c.hit > 0) c.hit = Math.max(0, c.hit - aiDt);
        if (c.nm > 0) c.nm = Math.max(0, c.nm - aiDt);
        if (c.wrongWayCd > 0) c.wrongWayCd = Math.max(0, c.wrongWayCd - aiDt);
        if (c.highBeamT > 0) c.highBeamT = Math.max(0, c.highBeamT - aiDt);
        if (c.hazardT > 0) c.hazardT = Math.max(0, c.hazardT - aiDt);
        if (c.evadeT > 0) c.evadeT = Math.max(0, c.evadeT - aiDt);
        if (c.honkT > 0) c.honkT = Math.max(0, c.honkT - aiDt);
        if (c.honkCd > 0) c.honkCd = Math.max(0, c.honkCd - aiDt);
        if (c.laneChangeT > 0) c.laneChangeT = Math.max(0, c.laneChangeT - aiDt);
        if (c.overtakeT > 0) c.overtakeT = Math.max(0, c.overtakeT - aiDt);
        if (c.postOvertakePending) c.overtakeElapsed += aiDt;

        const yielding =
          this.activeSirenSources.length > 0 &&
          evaluateSirenYield(c.x, c.z, c.ax, c.dir, this.activeSirenSources);
        c.isYielding = yielding;

        // Smooth 180-deg U-turn arc execution
        if (c.uturnActive) {
          c.turnInd = -1;
          const cornerSpeed = yielding ? Math.min(c.baseV * 0.25, 4.0) : Math.max(5.5, Math.min(9.5, c.baseV * 0.52));
          c.v += (cornerSpeed - c.v) * Math.min(1, aiDt * 4.5);
          c.uturnT += (Math.max(4.5, c.v) / (Math.PI * Math.max(4.2, c.uturnRadius))) * dt;
          const t = Math.min(1, c.uturnT);
          const pt = evaluateUTurnArcPoint(c.uturnCenterX, c.uturnCenterZ, c.uturnRadius, c.uturnStartH, t);
          c.x = pt.x;
          c.z = pt.z;
          c.h = pt.h;
          if (t >= 1) {
            c.uturnActive = false;
            c.dir = c.uturnTargetDir;
            c.h = getHeadingVectors(c.ax, c.dir).headingRad;
            c.lane = 1;
            c.latCoord = c.ax === 0 ? c.x : c.z;
            c.turnInd = 0;
            c.plannedAction = 'straight';
            c.plannedCellId = 999999;
            c.postOvertakePending = false;
          }
        } else if (c.turnActive) {
          // Smooth quadratic Bezier 90-deg intersection turn
          const cornerSpeed = yielding ? Math.min(c.baseV * 0.28, 4.5) : Math.max(7.5, Math.min(13.5, c.baseV * 0.72));
          c.v += (cornerSpeed - c.v) * Math.min(1, aiDt * 4.2);
          c.turnT += (Math.max(5.5, c.v) / Math.max(10, c.turnDuration)) * dt;
          const t = Math.min(1, c.turnT);
          const pt = evaluateBezierTurnPoint(
            c.turnP0X,
            c.turnP0Z,
            c.turnP1X,
            c.turnP1Z,
            c.turnP2X,
            c.turnP2Z,
            t,
            c.h,
          );
          c.x = pt.x;
          c.z = pt.z;
          c.h = pt.h;
          if (t >= 1) {
            c.turnActive = false;
            c.ax = c.plannedNextAx;
            c.dir = c.plannedNextDir;
            c.h = getHeadingVectors(c.ax, c.dir).headingRad;
            c.latCoord = c.ax === 0 ? c.x : c.z;
            c.turnInd = 0;
            c.plannedAction = 'straight';
            c.plannedCellId = 999999;
            c.postOvertakePending = false;
          }
        } else {
          const roadCenterCoord = c.ax === 0 ? c.x : c.z;
          const roadIdx = Math.round(roadCenterCoord / BLOCK_SIZE);
          const roadCenter = roadIdx * BLOCK_SIZE;

          let leadGap = 999;
          let leadV = c.baseV;
          let adjFrontGap = 999;
          let adjBackGap = 999;
          for (let oi = 0; oi < activeTrafficLim; oi++) {
            if (oi === ti) continue;
            const o = this.traffic[oi];
            if (o.ax !== c.ax || o.dir !== c.dir || o.turnActive || o.uturnActive) continue;
            const oRoad = Math.round((o.ax === 0 ? o.x : o.z) / BLOCK_SIZE);
            if (oRoad !== roadIdx) continue;
            const ahead = (c.ax === 0 ? o.z - c.z : o.x - c.x) * c.dir;
            if (o.lane === c.lane) {
              if (ahead > 0 && ahead - 4.8 < leadGap) {
                leadGap = Math.max(0.5, ahead - 4.8);
                leadV = o.v;
              }
            } else {
              if (ahead >= 0 && ahead - 4.5 < adjFrontGap) adjFrontGap = Math.max(0.5, ahead - 4.5);
              if (ahead < 0 && -ahead - 4.5 < adjBackGap) adjBackGap = Math.max(0.5, -ahead - 4.5);
            }
          }

          // Check active police roadblock/spikes ahead on same road
          let roadblockGap = 999;
          if (this.heat > 0 && this.obstacles.length > 0) {
            for (let oi = 0; oi < this.obstacles.length; oi++) {
              const obs = this.obstacles[oi];
              if (obs.k === 'r') continue;
              const obsLat = Math.abs((c.ax === 0 ? obs.x : obs.z) - roadCenter);
              if (obsLat > 13.5) continue;
              const obsAhead = (c.ax === 0 ? obs.z - c.z : obs.x - c.x) * c.dir;
              if (obsAhead > 6 && obsAhead < 68 && obsAhead < roadblockGap) {
                roadblockGap = obsAhead;
              }
            }
          }

          const stopInfo = evaluateIntersectionStopGap(c.x, c.z, c.ax, c.dir, this.time);

          // Identify upcoming intersection ahead along current heading
          const posAlong = c.ax === 0 ? c.z : c.x;
          const aheadInterIdx =
            c.dir > 0 ? Math.ceil((posAlong - 6) / BLOCK_SIZE) : Math.floor((posAlong + 6) / BLOCK_SIZE);
          const upcomingGi = c.ax === 1 ? aheadInterIdx : roadIdx;
          const upcomingGj = c.ax === 0 ? aheadInterIdx : roadIdx;
          const upcomingInterCoord = aheadInterIdx * BLOCK_SIZE;
          const distToUpcoming = (upcomingInterCoord - posAlong) * c.dir;
          const upcomingCellId = (upcomingGi + 50) * 100 + (upcomingGj + 50);

          // Route planning: lock in upcoming intersection action when within 52m
          if (distToUpcoming <= 52 && distToUpcoming >= 4 && c.plannedCellId !== upcomingCellId) {
            c.plannedCellId = upcomingCellId;
            if (Math.abs(upcomingGi - c.routeGoalGi) + Math.abs(upcomingGj - c.routeGoalGj) <= 1) {
              const nextDest = pickRouteDestination(
                upcomingGi,
                upcomingGj,
                c.civIdx * 31 + ti * 17 + this.time * 0.5,
              );
              c.routeGoalGi = nextDest.goalGi;
              c.routeGoalGj = nextDest.goalGj;
            }
            const plan = planIntersectionManeuver(
              upcomingGi,
              upcomingGj,
              c.ax,
              c.dir,
              c.routeGoalGi,
              c.routeGoalGj,
              Math.random(),
              roadblockGap < 80,
            );
            c.plannedAction = plan.action;
            c.plannedNextAx = plan.nextAx;
            c.plannedNextDir = plan.nextDir;
          }

          const startUTurn = (targetDir: 1 | -1) => {
            const curLatOff = getLaneOffset(c.lane);
            const uRadius = (curLatOff + 7.9) * 0.5;
            const startH = getHeadingVectors(c.ax, c.dir).headingRad;
            c.uturnActive = true;
            c.uturnT = 0;
            c.uturnRadius = uRadius;
            c.uturnStartH = startH;
            c.uturnTargetDir = targetDir;
            c.uturnCenterX = c.x + Math.cos(startH) * uRadius;
            c.uturnCenterZ = c.z - Math.sin(startH) * uRadius;
            c.turnInd = -1;
            c.turnedCellId = upcomingCellId;
            c.postOvertakePending = false;
            c.overtakeElapsed = 0;
          };

          // Trigger emergency/planned U-turn for mid-block roadblock or uncrossable dead end
          const forwardBlockedNow = !canTraverseGridEdge(
            Math.round(c.x / BLOCK_SIZE),
            Math.round(c.z / BLOCK_SIZE),
            c.ax,
            c.dir,
          );
          if (shouldTrafficUTurnForRoadblock(roadblockGap, c.evadeT)) {
            startUTurn((c.dir === 1 ? -1 : 1) as 1 | -1);
          } else if (
            c.plannedAction === 'uturn' &&
            distToUpcoming <= (forwardBlockedNow ? 26 : 16) &&
            distToUpcoming >= 4 &&
            c.turnedCellId !== upcomingCellId
          ) {
            startUTurn(c.plannedNextDir);
          } else if (
            (c.plannedAction === 'left' || c.plannedAction === 'right') &&
            distToUpcoming <= 13.0 &&
            distToUpcoming >= 2.0 &&
            stopInfo.stopGap > 18 &&
            c.turnedCellId !== upcomingCellId
          ) {
            // Begin smooth 90-deg quadratic Bezier turn onto target corridor
            c.turnedCellId = upcomingCellId;
            c.turnActive = true;
            c.turnT = 0;
            c.postOvertakePending = false;
            c.overtakeElapsed = 0;
            const exitLane: 0 | 1 = c.plannedAction === 'left' ? 0 : 1;
            c.lane = exitLane;
            const nextRoadCenter = c.plannedNextAx === 0 ? upcomingGi * BLOCK_SIZE : upcomingGj * BLOCK_SIZE;
            const exitLat = getRightHandRoadCoord(nextRoadCenter, c.plannedNextAx, c.plannedNextDir, exitLane);
            const exitAlong = (c.plannedNextAx === 0 ? upcomingGj : upcomingGi) * BLOCK_SIZE + c.plannedNextDir * 13.0;
            c.turnP0X = c.x;
            c.turnP0Z = c.z;
            c.turnP2X = c.plannedNextAx === 0 ? exitLat : exitAlong;
            c.turnP2Z = c.plannedNextAx === 0 ? exitAlong : exitLat;
            c.turnP1X = c.ax === 0 ? c.turnP0X : c.turnP2X;
            c.turnP1Z = c.ax === 0 ? c.turnP2Z : c.turnP0Z;
            const chord = Math.hypot(c.turnP2X - c.turnP0X, c.turnP2Z - c.turnP0Z);
            c.turnDuration = Math.max(14, chord * 1.18);
            c.turnInd = computeTurnIndicator(c.ax, c.dir, c.plannedNextAx, c.plannedNextDir);
          } else {
            // Normal straight-lane AI: wrong-way reaction, siren yield, pre-turn lane prep, MOBIL overtake & lane return, 25-35m turn signal
            const curLaneOff = getLaneOffset(c.lane);

            if (c.wrongWayCd <= 0 && this.pLevel === 0) {
              const ww = evaluateWrongWayReaction(
                c.x,
                c.z,
                c.ax,
                c.dir,
                curLaneOff,
                this.px,
                this.pz,
                this.vx,
                this.vz,
                c.v,
              );
              if (ww.triggered) {
                c.highBeamT = 0.7 + ww.panic * 0.6;
                if (ww.panic >= 0.65) c.hazardT = Math.max(c.hazardT, 1.8);
                c.evadeT = 1.45 + ww.panic * 0.55;
                c.evadePanic = ww.panic;
                c.wrongWayCd = 2.8;
                c.evadeOff = ww.swerveLateralOffset;
                c.turnInd = ww.swerveDir;
                if (ww.shouldHonk) {
                  c.honkT = Math.max(c.honkT, 0.55 + ww.panic * 0.55);
                  if (c.honkCd <= 0) {
                    c.honkCd = 2.4;
                    const distToPlayer = Math.hypot(c.x - this.px, c.z - this.pz);
                    this.audio.playCivilianHorn(distToPlayer, ww.panic);
                  }
                }
              }
            }

            if (yielding) {
              if (c.lane !== 1) {
                c.lane = 1;
                c.laneChangeT = 1.15;
              }
              c.turnInd = 1;
              c.postOvertakePending = false;
              c.overtakeElapsed = 0;
            } else if (c.evadeT <= 0) {
              // Pre-turn lane positioning (34-48m ahead of turn)
              if (
                c.laneChangeT <= 0 &&
                distToUpcoming > 33 &&
                distToUpcoming <= 48 &&
                c.plannedAction !== 'straight'
              ) {
                const desiredLane: 0 | 1 = c.plannedAction === 'right' ? 1 : 0;
                if (c.lane !== desiredLane && adjFrontGap > 15 && adjBackGap > 12) {
                  c.lane = desiredLane;
                  c.laneChangeT = 1.1;
                  c.turnInd = desiredLane === 1 ? 1 : -1;
                  c.postOvertakePending = false;
                }
              } else if (c.laneChangeT <= 0 && stopInfo.stopGap > 45 && distToUpcoming > 40) {
                const postRet = evaluatePostOvertakeReturn({
                  currentLane: c.lane,
                  preOvertakeLane: c.preOvertakeLane,
                  postOvertakePending: c.postOvertakePending,
                  overtakeElapsedSec: c.overtakeElapsed,
                  adjFrontGap,
                  adjBackGap,
                  distToUpcoming,
                  plannedAction: c.plannedAction,
                });
                if (postRet.shouldReturn) {
                  c.lane = postRet.targetLane;
                  c.laneChangeT = 1.15;
                  c.turnInd = postRet.turnInd;
                  c.postOvertakePending = false;
                  c.overtakeElapsed = 0;
                } else {
                  const mobil = evaluateMobilLaneChange({
                    currentSpeed: c.v,
                    desiredSpeed: c.baseV,
                    leadGap,
                    leadSpeed: leadV,
                    adjFrontGap,
                    adjBackGap,
                    currentLane: c.lane,
                  });
                  if (mobil.shouldChange) {
                    c.preOvertakeLane = c.lane;
                    c.postOvertakePending = true;
                    c.overtakeElapsed = 0;
                    c.lane = mobil.targetLane;
                    c.laneChangeT = 1.25;
                    c.turnInd = mobil.targetLane === 1 ? 1 : -1;
                    c.overtakeT = 2.8;
                  }
                }
              }
            }

            // Pre-turn indicator (25-35m window before intersection)
            const preSig =
              !yielding &&
              c.evadeT <= 0 &&
              shouldPreSignalForTurn(distToUpcoming, c.plannedAction);

            if (preSig) {
              c.turnInd = computeTurnIndicator(c.ax, c.dir, c.plannedNextAx, c.plannedNextDir);
            }

            const targetLatOffset =
              c.evadeT > 0
                ? c.evadeOff
                : yielding
                  ? 9.3
                  : getLaneOffset(c.lane);

            const targetLat = getLateralRoadCoord(roadCenter, c.ax, c.dir, targetLatOffset);
            const latDelta = targetLat - c.latCoord;
            const latRate = c.evadeT > 0 ? 7.8 : yielding ? 5.6 : 4.6;
            c.latCoord += latDelta * Math.min(1, aiDt * latRate);

            // Settle turn signal once lane change completes and no pre-turn / yield signal is active
            if (
              !preSig &&
              !yielding &&
              c.laneChangeT <= 0 &&
              c.evadeT <= 0 &&
              Math.abs(latDelta) < 0.3 &&
              c.highBeamT <= 0 &&
              c.v > 4
            ) {
              c.turnInd = 0;
            }

            const desiredV0 =
              c.evadeT > 0
                ? c.baseV * Math.max(0.32, 0.76 - c.evadePanic * 0.44)
                : yielding
                  ? Math.min(c.baseV * 0.24, 4.5)
                  : preSig
                    ? Math.min(c.baseV, 14.5)
                    : c.baseV;
            const effGap = Math.min(leadGap, stopInfo.stopGap, roadblockGap < 999 ? Math.max(1, roadblockGap - 10) : 999);
            const effLeadV = effGap === leadGap ? leadV : 0;
            const idmAcc = computeIdmAcceleration({
              v: c.v,
              v0: desiredV0,
              gap: effGap,
              deltaV: c.v - effLeadV,
            });
            c.v = Math.max(0, c.v + idmAcc * aiDt);

            const d = c.dir * c.v * dt;
            if (c.ax === 0) {
              c.z += d;
              c.x = c.latCoord;
            } else {
              c.x += d;
              c.z = c.latCoord;
            }

            // Natural steering yaw tilt during lane changes / shoulder pull-overs / wrong-way swerves
            const baseH = getHeadingVectors(c.ax, c.dir).headingRad;
            const { rx, rz } = getHeadingVectors(c.ax, c.dir);
            const signedLatDelta = c.ax === 0 ? latDelta * rx : latDelta * rz;
            const steerTilt =
              c.v > 1.5
                ? Math.max(-0.26, Math.min(0.26, -(signedLatDelta / Math.max(4, c.v)) * 1.4))
                : 0;
            c.h = baseH + steerTilt;
          }
        }
      }

      const dx = c.x - this.px;
      const dz = c.z - this.pz;
      const d2 = dx * dx + dz * dz;
      if (
        d2 > 130000 ||
        Math.abs(c.x) > HALF_WORLD + 20 ||
        Math.abs(c.z) > HALF_WORLD + 20 ||
        (c.z > 1134 && c.z < 1246 && !isBridgeX(c.x))
      ) {
        this.respawnTraffic(c);
      } else if (this.pLevel === 0 && d2 < 24) {
        const pPos = { x: this.px, z: this.pz };
        const pVel = { vx: this.vx, vz: this.vz };
        const cPos = { x: c.x, z: c.z };
        const cVel = { vx: Math.sin(c.h) * c.v, vz: Math.cos(c.h) * c.v };
        const imp = resolveCarToCarCollision(pPos, pVel, cPos, cVel, 3.3, 0.45);
        if (imp > 0 && c.hit <= 0) {
          c.hit = 1.4;
          c.hazardT = 4.5;
          this.px = pPos.x;
          this.pz = pPos.z;
          this.vx = pVel.vx;
          this.vz = pVel.vz;
          c.x = cPos.x;
          c.z = cPos.z;
          c.v *= 0.35;
          this.shake = Math.max(this.shake, Math.min(0.6, imp / 28));
          this.sparks.emit((this.px + c.x) / 2, this.py, (this.pz + c.z) / 2, 12);
          this.triggerCrashSfx(imp / 30);
          this.notifyFeed('Collision impact', '#ff6b6b', 1.3);
          this.hp = Math.max(5, this.hp - (5 + imp * 0.22));
          if (sp > 20) this.triggerOffence('Hit and run', 2, 800);
        } else if (d2 < 34 && c.hit <= 0 && c.nm <= 0 && sp > 25) {
          c.nm = 4;
          const bonus = 40 * (1 + this.heat);
          this.save.cash += bonus;
          this.nit = Math.min(this.NM, this.nit + 0.1);
          this.notifyFeed(`Near miss +$${bonus}`, '#ffd08a', 1.6);
        }
      }
    }

    const civAiElapsedMs = performance.now() - civAiStartMs;
    this.civAiMsAvg =
      this.trafficFrameCounter <= 2
        ? civAiElapsedMs
        : this.civAiMsAvg * 0.92 + civAiElapsedMs * 0.08;
    if (this.trafficFrameCounter > 5 && civAiElapsedMs > this.civAiMsMax) {
      this.civAiMsMax = civAiElapsedMs;
    }

    // Patrol cops & offences
    for (const pc of this.patrolCops) {
      const d = pc.dir * pc.v * dt;
      if (pc.ax === 0) pc.z += d;
      else pc.x += d;
      const dx = pc.x - this.px;
      const dz = pc.z - this.pz;
      const d2 = dx * dx + dz * dz;
      if (
        d2 > 130000 ||
        Math.abs(pc.x) > HALF_WORLD + 20 ||
        Math.abs(pc.z) > HALF_WORLD + 20 ||
        (pc.ax === 0 && pc.z > 1134 && pc.z < 1246 && !isBridgeX(pc.x))
      ) {
        this.respawnTraffic(pc);
      } else if (this.pLevel === 0 && d2 < 24 && pc.hit <= 0) {
        const pPos = { x: this.px, z: this.pz };
        const pVel = { vx: this.vx, vz: this.vz };
        const cPos = { x: pc.x, z: pc.z };
        const cVel = { vx: pc.ax === 1 ? pc.dir * pc.v : 0, vz: pc.ax === 0 ? pc.dir * pc.v : 0 };
        const imp = resolveCarToCarCollision(pPos, pVel, cPos, cVel, 3.4, 0.5);
        if (imp > 0) {
          pc.hit = 2.5;
          this.px = pPos.x;
          this.pz = pPos.z;
          this.vx = pVel.vx;
          this.vz = pVel.vz;
          this.shake = 0.55;
          this.hp = Math.max(5, this.hp - 8);
          this.sparks.emit(this.px, this.py, this.pz, 12);
          this.triggerCrashSfx(0.75);
          this.triggerOffence('Ramming police', 3, 3000);
        }
      }
      if (pc.hit > 0) pc.hit -= dt;
    }

    if (this.heat === 0 && !this.race && sp > 66 && (this.speedOffenceTimer -= dt) <= 0) {
      this.speedOffenceTimer = 2;
      this.triggerOffence('Speeding', 1, 0);
    }

    // Speed cameras
    if (sp > 55 && !this.race && this.pLevel === 0) {
      const gi = Math.round(this.px / BLOCK_SIZE);
      const gj = Math.round(this.pz / BLOCK_SIZE);
      const k = `${gi},${gj}`;
      if (
        this.camKey !== k &&
        isSpeedCameraCell(gi, gj) &&
        Math.hypot(this.px - gi * BLOCK_SIZE, this.pz - gj * BLOCK_SIZE) < 18
      ) {
        this.camKey = k;
        this.camFlash = 0.45;
        this.save.cash = Math.max(0, this.save.cash - 300);
        this.save.tk = (this.save.tk | 0) + 1;
        if (this.heat > 0) {
          this.speedCamsHitInPursuit += 1;
          this.costToState += 300;
          this.save.totalCostToState = (this.save.totalCostToState | 0) + 300;
        }
        this.notifyFeed('Speed camera ticket -$300', '#ffb347');
      }
    }

    // Milestone check & cycling to next pursuit milestone
    if (this.heat > 0 && this.milestone && !this.milestone.done && this.milestone.check(this)) {
      this.milestone.done = true;
      this.completedMilestonesInPursuit.add(this.activeMilestoneIdx);
      this.bounty += 5000;
      this.save.ms = (this.save.ms | 0) + 1;
      this.say(`Milestone: ${this.milestone.label} +5,000 bounty`, '#ffd08a');

      const remaining = MILESTONES.map((_, i) => i).filter(
        (i) => !this.completedMilestonesInPursuit.has(i),
      );
      if (remaining.length > 0) {
        this.activeMilestoneIdx = remaining[0];
        this.milestone = { ...MILESTONES[this.activeMilestoneIdx], done: false };
      }
    }

    // Backup waves & Rhinos
    const nonRhinos = this.cops.filter((c) => !c.rh).length;
    if (this.heat > 0 && !this.cdActive && !this.race && this.copHold <= 0 && nonRhinos <= 1) {
      if ((this.backupWaveTimer -= dt) <= 0) {
        const targetCount = Math.min(5, this.heat + 1);
        for (let i = targetCount - nonRhinos; i > 0; i--) this.spawnCop();
        this.backupWaveTimer = Math.max(10, 26 - 3 * this.heat);
        if (this.waveCount++ > 0) this.notifyFeed('Backup arriving!', '#ff7a1a');
      }
    }

    if (this.heat >= 3 && !this.cdActive && !this.race && (this.rhinoTimer -= dt) <= 0) {
      this.rhinoTimer = randRange(22, 32);
      if (this.cops.filter((c) => c.rh).length < (this.heat > 4 ? 2 : 1)) {
        this.spawnRhino();
      }
    }

    // Active cop AI (Belief Map + Dynamic Sight + Road Graph + Two-Level tracking + Bumper Physics)
    const copSightRange = computeCopSightRange(
      this.dayNight.nightFactor,
      this.dayNight.vehicleLightsOn || this.highBeamsOn,
    );
    const playerHiddenFromSight =
      isHidingSpot(this.px, this.pz) ||
      isUnderBridge(this.px, this.pz) ||
      isInsideTunnel(this.px, this.pz, this.pLevel);

    if (this.heat > 0) {
      if (this.heli && this.heliLocked) {
        this.beliefMap.boostHeliSpotlight(this.heli.x, this.heli.z);
      }
      this.beliefMap.stepDecay(dt, this.heat, this.cdActive);
      if (this.debugOpen && this.debugShowAi) {
        this.beliefDebugNodeCount = this.beliefMap.fillDebugNodes(this.beliefDebugNodes, 48);
      } else {
        this.beliefDebugNodeCount = 0;
      }
    } else {
      this.beliefDebugNodeCount = 0;
    }

    let near = 1e9;
    let pinLeft = false;
    let pinRight = false;
    for (let cIdx = 0; cIdx < this.cops.length; cIdx++) {
      const c = this.cops[cIdx];
      const dx = this.px - c.x;
      const dz = this.pz - c.z;
      const d = Math.hypot(dx, dz);
      near = Math.min(near, d);

      c.inSight = !playerHiddenFromSight && !this.cdActive && d <= copSightRange && c.level === this.pLevel;
      if (c.inSight) {
        this.beliefMap.recordSighting(this.px, this.pz, 1.0);
        c.searchTargetX = this.px;
        c.searchTargetZ = this.pz;
      } else {
        this.beliefMap.markSearched(c.x, c.z, 95, dt);
        const searchPick = this.beliefMap.pickSearchTarget(c.x, c.z, cIdx, this.px, this.pz);
        c.searchTargetX = searchPick.x;
        c.searchTargetZ = searchPick.z;
      }

      const tgtX = c.inSight ? this.px : c.searchTargetX;
      const tgtZ = c.inSight ? this.pz : c.searchTargetZ;
      const tgtLevel: RoadLevel = c.inSight ? this.pLevel : 0;
      const aim = nextRoadGraphTarget(c.x, c.z, c.level, tgtX, tgtZ, tgtLevel);
      const err = angleDiff(Math.atan2(aim[0] - c.x, aim[1] - c.z), c.h);
      const turnRate = (c.rh ? 1.7 : 2.6) * (0.9 + c.aggression * 0.15);
      c.h += Math.max(-turnRate * dt, Math.min(turnRate * dt, err));
      const basePursuitSpd =
        46 +
        this.heat * 5 +
        c.tr * 3 +
        (c.rh ? 2 + c.rv * 2 : 0) +
        (c.cx ? 6 : 0);
      const targetSpd = computeCopTargetSpeed(basePursuitSpd, c.aggression, c.inSight, this.MV, sp);
      c.v += (targetSpd * (1 - 0.4 * Math.min(1, Math.abs(err))) - c.v) * Math.min(1, dt * 1.2);
      c.x += Math.sin(c.h) * c.v * dt;
      c.z += Math.cos(c.h) * c.v * dt;
      if (isOnSkywayCorridor(c.x, c.z, 12) && this.pLevel === 1) c.level = 1;
      else if (this.pLevel === 0 && !isOnSkywayCorridor(c.x, c.z, 12)) c.level = 0;

      if (clampToRoadWalls({ x: c.x, z: c.z }, unlockedBoroughs, c.level)) c.v *= Math.exp(-2 * dt);
      if (c.hit > 0) c.hit -= dt;

      if (c.level === this.pLevel) {
        const lf = (c.x - this.px) * fx + (c.z - this.pz) * fz;
        const la = (c.x - this.px) * rx + (c.z - this.pz) * rz;
        c.pc = Math.max(0, c.pc - dt);
        if (Math.abs(lf) < 6) {
          if (la < -1.2 && la > -5.5) pinLeft = true;
          if (la > 1.2 && la < 5.5) pinRight = true;
        }
        if (
          this.heat >= 3 &&
          !c.rh &&
          c.pc <= 0 &&
          Math.abs(lf) < 3.5 &&
          Math.abs(la) > 1.2 &&
          Math.abs(la) < 4.6 &&
          sp > 22
        ) {
          c.pc = 7;
          const sg = Math.sign(la);
          this.vx -= rx * sg * 9;
          this.vz -= rz * sg * 9;
          this.h -= sg * 0.5;
          this.hp = Math.max(5, this.hp - 5);
          this.bust += 0.08;
          this.shake = 0.5;
          this.say('PIT maneuver!', '#ff2a3d');
        }

        if (d < 4.4) {
          const pPos = { x: this.px, z: this.pz };
          const pVel = { vx: this.vx, vz: this.vz };
          const cPos = { x: c.x, z: c.z };
          const cVel = { vx: Math.sin(c.h) * c.v, vz: Math.cos(c.h) * c.v };
          const imp = resolveCarToCarCollision(pPos, pVel, cPos, cVel, 3.6, c.rh ? 0.65 : 0.45);
          if (imp > 0 && c.hit <= 0) {
            c.hit = 0.9;
            this.px = pPos.x;
            this.pz = pPos.z;
            this.vx = pVel.vx;
            this.vz = pVel.vz;
            c.x = cPos.x;
            c.z = cPos.z;
            const ramMult = this.sbActive ? 2.4 : 1.5;
            c.hp -= sp * ramMult;
            c.v *= 0.5;
            this.shake = c.rh ? 0.8 : 0.55;
            this.bust += c.rh ? 0.15 : 0.08;
            this.hp = Math.max(5, this.hp - (c.rh ? 15 : 5));
            this.sparks.emit((this.px + c.x) / 2, this.py, (this.pz + c.z) / 2, 14);
            this.triggerCrashSfx(c.rh ? 0.9 : 0.65);
            if (c.rh) this.say('Rhino impact!', '#ff2a3d');
            else this.notifyFeed('Cop rammed', '#ff7a1a', 1.4);
          }
        }
      }

      if (d > 620) {
        this.spawnBehindPlayer(c);
        c.v = 25;
      }
    }

    if (pinLeft && pinRight) {
      this.vx *= Math.exp(-1.6 * dt);
      this.vz *= Math.exp(-1.6 * dt);
      this.bust += dt * 0.15;
      if (!this.pinNotified) {
        this.pinNotified = true;
        this.say('Pinned! Ram your way out!', '#ff2a3d');
      }
    } else {
      this.pinNotified = false;
    }

    // Wrecked cops
    if (this.cops.some((c) => c.hp <= 0)) {
      this.cops = this.cops.filter((c) => {
        if (c.hp > 0) return true;
        disposeCarGroup(this.scene, c.m, this.mats);
        const b0 = c.cx ? 100000 : c.rh ? 15000 : COP_TIER_BOUNTY[c.tr];
        this.bounty += b0;
        this.kills++;
        this.save.copsWrecked = (this.save.copsWrecked | 0) + 1;
        this.costToState += b0;
        this.save.totalCostToState = (this.save.totalCostToState | 0) + b0;
        this.sbMeter = Math.min(1, this.sbMeter + 0.25);
        this.say(`Cop wrecked +${b0.toLocaleString()} bounty`, '#7fe6ff');
        return false;
      });
    }

    // Busted / Escape / Cooldown
    if (this.cops.length > 0) {
      this.bust =
        near < 7
          ? this.bust + dt * (sp < 22 ? 0.2 : 0.06)
          : Math.max(0, this.bust - dt * 0.7);
      this.esc = near > 200 && !this.heliLocked ? this.esc + dt : 0;
      if (this.bust >= 1) {
        this.handleBusted();
      } else if (this.esc > 6 && !this.cdActive) {
        this.startCooldown();
      }
    } else if (this.heat > 0 && !this.cdActive && this.waveCount > 0 && !this.race && (this.esc += dt) > 6) {
      this.startCooldown();
    }

    if (this.cdActive) this.updateCooldown(dt);

    // Bounty & Heat Escalation every 10s
    if (this.heat > 0 && !this.cdActive && this.cops.length > 0 && (this.bountyTick += dt) >= 10) {
      this.bountyTick -= 10;
      this.pursuitTime += 10;
      this.bounty += HEAT_BOUNTY_TICK[this.heat] ?? 25000;
      const esc = evaluateHeatEscalation(this.heat, this.pursuitTime);
      if (esc.leveledUp) {
        this.heat = esc.nextHeat;
        this.say(`Heat Condition ${this.heat}!`, '#ff7a1a');
      }
    }

    // Free-roam checkpoint
    if (this.goal && !this.race && !this.finaleActive && Math.hypot(this.goal.x - this.px, this.goal.z - this.pz) < 16) {
      const b = 250 + this.heat * 100;
      this.save.cash += b;
      persistSave(this.save);
      this.notifyFeed(`Checkpoint +$${b}`, '#ffd08a', 1.8);
      this.newGoal();
    }

    if (((this.time * 0.5) | 0) !== (((this.time - dt) * 0.5) | 0)) {
      persistSave(this.save);
    }

    if (this.race) this.updateRace(dt);
    this.updateObstaclesAndHeli(dt);
    this.updateStreetRacer(dt, unlockedBoroughs);

    // Repair petrol station service
    const nearestStation = this.stationList[0];
    if (
      nearestStation &&
      this.pLevel === 0 &&
      Math.hypot(nearestStation[0] - this.px, nearestStation[1] - this.pz) < 7 &&
      sp < 9 &&
      (this.hp < 99 || this.nit < this.NM - 0.02)
    ) {
      if ((this.serviceTimer += dt) > 1.5) {
        const need = Math.ceil((100 - this.hp) * 6);
        const pay = Math.min(need, Math.floor(this.save.cash));
        this.hp = Math.min(100, this.hp + pay / 6);
        this.save.cash -= pay;
        this.nit = this.NM;
        this.serviceTimer = -4;
        persistSave(this.save);
        this.say(need && !pay ? 'Not enough cash to repair' : `Serviced -$${pay}`, '#7fe6ff');
      }
    } else if (this.serviceTimer > 0) {
      this.serviceTimer = 0;
    }
  }

  private despawnStreetRacer(): void {
    if (!this.streetRacer) return;
    disposeCarGroup(this.scene, this.streetRacer.m, this.mats);
    this.streetRacer = null;
  }

  private spawnStreetRacerEntity(): void {
    if (this.streetRacer) return;
    const carIdx = pickRivalCarIndexForPlayer(this.save.sel);
    const car = CARS[carIdx] ?? CARS[0];
    const name = STREET_RACER_HANDLES[(Math.random() * STREET_RACER_HANDLES.length) | 0];
    const m = createCarGroup(this.scene, this.mats, car.color, 'traffic', {
      carId: car.id,
      brandId: car.manufacturer,
      silhouette: car.silhouette,
      bodyScale: car.bodyScale,
      spoiler: car.spoiler,
      quality: this.save.qualityPreset,
      isRival: true,
    });
    const fx = Math.sin(this.h);
    const fz = Math.cos(this.h);
    const sx = Math.round((this.px + fx * 135) / BLOCK_SIZE) * BLOCK_SIZE;
    const sz = Math.round((this.pz + fz * 135) / BLOCK_SIZE) * BLOCK_SIZE;
    this.streetRacer = {
      x: Math.max(-HALF_WORLD + 80, Math.min(HALF_WORLD - 80, sx)),
      z: Math.max(-HALF_WORLD + 80, Math.min(HALF_WORLD - 80, sz)),
      h: this.h,
      v: 24,
      carIdx,
      name,
      carName: `${car.manufacturer} ${car.name}`,
      highBeamT: 0.9,
      challengeWindow: 0,
      duel: createStreetRacerState(carIdx, name, Math.random()),
      m,
    };
  }

  public acceptStreetRacerDuel(): void {
    const sr = this.streetRacer;
    if (!sr || sr.duel.phase !== 'cruising') return;
    const dToPlayer = Math.hypot(sr.x - this.px, sr.z - this.pz);
    if (
      !acceptStreetRacerChallenge(
        sr.duel,
        dToPlayer,
        this.px,
        this.pz,
        this.h,
        this.save,
      )
    ) {
      return;
    }
    sr.highBeamT = 1.0;
    this.audio.playShift(false);
    this.say(
      `Outrun Duel vs ${sr.name} (${(sr.duel.routeLengthM / 1000).toFixed(1)} km) — 3...`,
      '#7fe6ff',
      1.2,
    );
    this.emitSnapshot(true);
  }

  private updateStreetRacer(dt: number, unlockedBoroughs: number): void {
    if (this.screen !== 'playing' || this.heat > 0 || this.race || this.finaleActive) {
      if (this.streetRacer) this.despawnStreetRacer();
      return;
    }

    if (!this.streetRacer) {
      this.racerRollTimer += dt;
      const rollRes = rollStreetRacerSpawn(
        this.heat,
        Boolean(this.race),
        false,
        this.racerRollTimer,
        this.screen,
        this.finaleActive,
      );
      if (rollRes.eligible) {
        this.racerRollTimer = 0;
        this.racerSpawnRolls.unshift({
          timeSec: Math.round(this.time),
          roll: Math.round(rollRes.roll * 1000) / 1000,
          spawned: rollRes.spawned,
        });
        if (this.racerSpawnRolls.length > 10) this.racerSpawnRolls.length = 10;
        if (rollRes.spawned) {
          this.spawnStreetRacerEntity();
        }
      }
      return;
    }

    const sr = this.streetRacer;
    sr.highBeamT = Math.max(0, sr.highBeamT - dt);
    const dToPlayer = Math.hypot(sr.x - this.px, sr.z - this.pz);
    const inSight = isRacerInPlayerSight(sr.x, sr.z, this.px, this.pz, this.h);

    if (sr.duel.phase === 'cruising') {
      if (dToPlayer < 45 && sr.challengeWindow <= 0) {
        sr.challengeWindow = 7.0;
        sr.highBeamT = 1.1;
        this.notifyFeed(
          `${sr.name} flashed high-beams! Press [${formatKeyLabel(this.settings.keyBindings.headlightsDuel)}] to duel`,
          '#7fe6ff',
          2.8,
        );
      } else if (sr.challengeWindow > 0) {
        sr.challengeWindow = Math.max(0, sr.challengeWindow - dt);
      }
      // Cruise along roads ahead of player
      const cruiseTgtX = this.px + Math.sin(this.h) * 85;
      const cruiseTgtZ = this.pz + Math.cos(this.h) * 85;
      const [ax, az] = nextRoadGraphTarget(sr.x, sr.z, 0, cruiseTgtX, cruiseTgtZ, 0);
      const err = angleDiff(Math.atan2(ax - sr.x, az - sr.z), sr.h);
      sr.h += Math.max(-2.4 * dt, Math.min(2.4 * dt, err));
      const targetCruise = dToPlayer > 160 ? 18 : 26;
      sr.v += (targetCruise - sr.v) * Math.min(1, dt * 1.8);
    } else if (sr.duel.phase === 'countdown') {
      // Align with first duel waypoint and match low rolling start pace during 3-2-1
      const firstWp = sr.duel.wps[0];
      if (firstWp) {
        const [ax, az] = nextRoadGraphTarget(sr.x, sr.z, 0, firstWp[0], firstWp[1], 0);
        const err = angleDiff(Math.atan2(ax - sr.x, az - sr.z), sr.h);
        sr.h += Math.max(-2.6 * dt, Math.min(2.6 * dt, err));
      }
      const holdSpeed = Math.min(18, Math.max(8, Math.hypot(this.vx, this.vz) * 0.75));
      sr.v += (holdSpeed - sr.v) * Math.min(1, dt * 2.5);
    } else if (sr.duel.phase === 'racing') {
      const wp = sr.duel.wps[sr.duel.wpIdx];
      let err = 0;
      if (wp) {
        const [ax, az] = nextRoadGraphTarget(sr.x, sr.z, 0, wp[0], wp[1], 0);
        err = angleDiff(Math.atan2(ax - sr.x, az - sr.z), sr.h);
        sr.h += Math.max(-2.8 * dt, Math.min(2.8 * dt, err));
        if (Math.hypot(wp[0] - sr.x, wp[1] - sr.z) < 22) {
          sr.duel.wpIdx++;
        }
      }
      const pWp = sr.duel.wps[sr.duel.playerWpIdx];
      if (pWp && Math.hypot(pWp[0] - this.px, pWp[1] - this.pz) < 26) {
        sr.duel.playerWpIdx++;
      }

      const playerRem = computeRemainingRouteDistanceM(
        this.px,
        this.pz,
        sr.duel.playerWpIdx,
        sr.duel.wps,
      );
      const racerRem = computeRemainingRouteDistanceM(
        sr.x,
        sr.z,
        sr.duel.wpIdx,
        sr.duel.wps,
      );
      const speedCmd = computeStreetRacerTargetSpeed(
        this.playerRecentSpeedMs,
        sr.duel.paceFactor,
        playerRem - racerRem,
        err,
      );
      sr.v += (speedCmd.targetSpeedMs - sr.v) * Math.min(1, dt * 1.8);
    }

    const stepRes = stepStreetRacerState(sr.duel, {
      dt,
      distToPlayer: dToPlayer,
      inSight,
      save: this.save,
    });
    if (stepRes.event === 'despawned') {
      this.despawnStreetRacer();
      return;
    }
    if (stepRes.event === 'countdown_tick' && stepRes.countdownBeat) {
      this.audio.playShift(false);
      this.say(`Outrun Duel vs ${sr.name} — ${stepRes.countdownBeat}...`, '#7fe6ff', 1.0);
    } else if (stepRes.event === 'go') {
      this.audio.playShift(true);
      this.say(`Outrun Duel vs ${sr.name} (${sr.carName}) — GO!`, '#7fe6ff', 2.0);
    } else if (stepRes.event === 'won' && stepRes.reward) {
      const reward = stepRes.reward;
      this.save.cash += reward.cash;
      this.save.bty = (this.save.bty | 0) + reward.bounty;
      this.save.eventsWon = (this.save.eventsWon | 0) + 1;
      if (
        reward.cosmeticUnlocked &&
        !this.save.unlockedCosmetics.includes(reward.cosmeticUnlocked)
      ) {
        this.save.unlockedCosmetics = [...this.save.unlockedCosmetics, reward.cosmeticUnlocked];
      }
      persistSave(this.save);
      const cosMsg = reward.cosmeticUnlocked ? ` · Unlocked ${reward.cosmeticUnlocked}` : '';
      this.raceResult = {
        title: 'Duel Won',
        subtitle: `Beat ${sr.name} (${sr.carName})`,
        timeText: `Time ${sr.duel.raceElapsed.toFixed(1)}s`,
        payoutText: `+$${reward.cash.toLocaleString()} · +${reward.bounty.toLocaleString()} bounty${cosMsg}`,
        ttl: 4.2,
      };
      this.say(`Outrun victory! +$${reward.cash.toLocaleString()}${cosMsg}`, '#7fe6ff', 3.0);
      this.despawnStreetRacer();
      return;
    } else if (stepRes.event === 'lost') {
      const loss = stepRes.repLoss ?? 0;
      this.save.bty = Math.max(0, (this.save.bty | 0) - loss);
      persistSave(this.save);
      this.say(
        loss > 0
          ? `${sr.name} won the street duel (-${loss} rep)`
          : `${sr.name} won the street duel`,
        '#ff7a1a',
        2.6,
      );
      this.despawnStreetRacer();
      return;
    }

    sr.x += Math.sin(sr.h) * sr.v * dt;
    sr.z += Math.cos(sr.h) * sr.v * dt;
    clampToRoadWalls(sr, unlockedBoroughs, 0);

    if (this.pLevel === 0 && dToPlayer < 4.2) {
      const pPos = { x: this.px, z: this.pz };
      const pVel = { vx: this.vx, vz: this.vz };
      const rPos = { x: sr.x, z: sr.z };
      const rVel = { vx: Math.sin(sr.h) * sr.v, vz: Math.cos(sr.h) * sr.v };
      const imp = resolveCarToCarCollision(pPos, pVel, rPos, rVel, 3.5, 0.5);
      if (imp > 0) {
        this.px = pPos.x;
        this.pz = pPos.z;
        this.vx = pVel.vx;
        this.vz = pVel.vz;
        sr.x = rPos.x;
        sr.z = rPos.z;
        this.sparks.emit((this.px + sr.x) / 2, this.py, (this.pz + sr.z) / 2, 8);
        this.triggerCrashSfx(imp / 34);
      }
    }
  }

  private updateSpeedBreaker(dt: number): void {
    this.pursuitBreakerSlowmo = Math.max(0, this.pursuitBreakerSlowmo - dt);
    const active = !!(
      (this.isActionHeld('speedBreaker') || this.touchBreaker || this.gpBreaker) &&
      this.sbMeter > 0.02 &&
      this.screen === 'playing'
    );
    this.sbActive = active;
    const targetScale = active ? 0.4 : this.pursuitBreakerSlowmo > 0 ? 0.38 : 1;
    this.timeScale += (targetScale - this.timeScale) * Math.min(1, dt * 8);
    this.sbMeter = active ? Math.max(0, this.sbMeter - dt * 0.3) : Math.min(1, this.sbMeter + dt * 0.03);
  }

  private updateTerrainMesh(): void {
    const g = this.ground.geometry;
    const pos = g.attributes.position as THREE.BufferAttribute;
    const norm = g.attributes.normal as THREE.BufferAttribute;
    const col = g.attributes.color as THREE.BufferAttribute;
    const ox = this.gx0 * BLOCK_SIZE;
    const oz = this.gz0 * BLOCK_SIZE;
    for (let i = 0; i < pos.count; i++) {
      const x = ox + pos.getX(i);
      const z = oz + pos.getZ(i);
      const y = groundHeight(x, z);
      const dhdx = (groundHeight(x + 6, z) - groundHeight(x - 6, z)) / 12;
      const dhdz = (groundHeight(x, z + 6) - groundHeight(x, z - 6)) / 12;
      const invL = 1 / Math.hypot(-dhdx, 1, -dhdz);
      norm.setXYZ(i, -dhdx * invL, invL, -dhdz * invL);
      const k = Math.max(0.88, Math.min(1.06, 0.96 + y * 0.0025));
      pos.setY(i, y);
      col.setXYZ(i, k * 1.01, k * 0.99, k * 0.97);
    }
    pos.needsUpdate = true;
    norm.needsUpdate = true;
    col.needsUpdate = true;
  }

  private syncCityBlocks(): void {
    this.cityWorld.sync(this.px, this.pz, this.screen !== 'garage', this.save.qualityPreset);

    const bi = Math.floor(this.px / BLOCK_SIZE);
    const bj = Math.floor(this.pz / BLOCK_SIZE);
    const sts: Array<[number, number]> = [];
    for (let a = -3; a <= 3; a++) {
      for (let b = -3; b <= 3; b++) {
        const i = bi + a;
        const j = bj + b;
        if (districtAt(i, j) < 6 && hash2d(i * 53 + j * 29 + 3) < 0.2) {
          sts.push([(i + 0.5) * BLOCK_SIZE + 10, j * BLOCK_SIZE + 7]);
        }
      }
    }
    sts.sort((u, v) => Math.hypot(u[0] - this.px, u[1] - this.pz) - Math.hypot(v[0] - this.px, v[1] - this.pz));
    this.stationList = sts;
    this.stations.forEach((g, idx) => {
      const s = sts[idx];
      g.visible = !!s && this.screen === 'playing';
      if (s) g.position.set(s[0], groundHeight(s[0], s[1]), s[1]);
    });
  }

  private syncHidingBays(visible: boolean): void {
    if (!visible || (this.heat === 0 && !this.cdActive)) {
      for (const b of this.hidingBays) b.visible = false;
      return;
    }
    const bi = Math.round(this.px / BLOCK_SIZE);
    const bj = Math.round(this.pz / BLOCK_SIZE);
    const spots: Array<[number, number, number]> = [];
    for (let a = -4; a <= 4; a++) {
      for (let b = -4; b <= 4; b++) {
        const gi = bi + a;
        const gj = bj + b;
        if (hash2d(gi * 41 + gj * 19 + 7) < 0.14) {
          const sx = gi * BLOCK_SIZE;
          const sz = gj * BLOCK_SIZE;
          spots.push([sx, sz, Math.hypot(sx - this.px, sz - this.pz)]);
        }
      }
    }
    spots.sort((u, v) => u[2] - v[2]);
    for (let i = 0; i < this.hidingBays.length; i++) {
      const bay = this.hidingBays[i];
      const spot = spots[i];
      if (spot) {
        bay.visible = true;
        bay.position.set(spot[0], groundHeight(spot[0], spot[1]), spot[1]);
      } else {
        bay.visible = false;
      }
    }
  }

  private syncLockdownGates(garageMode: boolean): void {
    const unlockedBoroughs = getEffectiveUnlockedBoroughs(
      this.save,
      this.finaleActive,
      this.save.openWorld,
    );
    this.lockdownGates.forEach((lg) => {
      const locked = unlockedBoroughs < lg.boroughReq;
      if (!locked) {
        if (lg.mesh.parent) this.scene.remove(lg.mesh);
        lg.mesh.visible = false;
      } else {
        if (!lg.mesh.parent) this.scene.add(lg.mesh);
        lg.mesh.visible = !garageMode;
      }
    });
  }

  private setSceneVisibility(garageMode: boolean, hideTraffic: boolean): void {
    const unlockedBoroughs = getEffectiveUnlockedBoroughs(
      this.save,
      this.finaleActive,
      this.save.openWorld,
    );
    this.garageRoom.visible = garageMode;
    this.ground.visible = this.sky.visible = !garageMode;
    this.seaMeshes.forEach((m) => (m.visible = !garageMode));
    this.water.visible = !garageMode;
    this.bridges.forEach((b) => (b.visible = !garageMode));
    this.skywayGroup.visible = !garageMode;
    this.tunnelGroup.visible = !garageMode;
    this.stuntsGroup.visible = !garageMode;
    this.landmarksGroup.visible = !garageMode;
    this.highwayGantries.visible = !garageMode;
    this.cityWorld.setVisible(!garageMode);
    this.broadcastTower.visible = !garageMode;
    this.placeMeshes.forEach((pm, i) => {
      pm.visible = !garageMode && WORLD_PLACES[i].boroughIndex < unlockedBoroughs;
    });
    this.syncLockdownGates(garageMode);
    this.cops.forEach((c) => (c.m.visible = !garageMode));
    if (this.streetRacer) this.streetRacer.m.visible = !garageMode && !hideTraffic;
    if (this.race) this.race.R.forEach((v) => (v.m.visible = !garageMode));
    if (garageMode || hideTraffic || !this.race) {
      this.raceBarriers.forEach((b) => (b.visible = false));
    }
    this.skyDome.mesh.visible = !garageMode;
    this.starfield.points.visible = !garageMode && this.dayNight.starAlpha > 0.02;
    this.moonRig.group.visible = !garageMode && this.dayNight.nightFactor > 0.16;
    this.streetLamps.setVisible(!garageMode);
    if (garageMode) {
      this.scene.background = this.bgDefaultColor;
      if (this.scene.fog instanceof THREE.Fog) {
        this.scene.fog.color.copy(this.bgDefaultColor);
        this.scene.fog.near = 25;
        this.scene.fog.far = 120;
      }
      this.playerSpotLight.intensity = 0;
      this.policeStrobeLight.intensity = 0;
    } else {
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.setHex(this.dayNight.skyHorizonHex);
      }
      if (this.scene.fog instanceof THREE.Fog) {
        this.scene.fog.color.setHex(this.dayNight.fogHex);
        this.scene.fog.near = this.dayNight.fogNear;
        this.scene.fog.far = this.dayNight.fogFar;
      }
    }
    const activeLim = this.getActiveTrafficLimit();
    for (let i = 0; i < this.traffic.length; i++) {
      this.traffic[i].m.visible = !garageMode && !hideTraffic && i < activeLim;
    }
    for (const p of this.patrolCops) p.m.visible = !garageMode && !hideTraffic;
  }

  private updateDayNightAtmosphere(dt: number, garageMode: boolean): void {
    const isPhoto = this.screen === 'photomode';
    if (!isPhoto && !this.save.timeLocked && this.screen === 'playing') {
      const hoursPerSec = 24 / (Math.max(4, this.save.dayLengthMin) * 60);
      this.save.clockHour = normalizeClockHour(
        this.save.clockHour + hoursPerSec * dt * this.debugTimeScaleClock,
      );
    }
    const activeHour = isPhoto ? this.photoClockHour : this.save.clockHour;
    this.dayNight = evaluateDayNightState(
      activeHour,
      this.save.sunsetTintStrength,
      this.save.moonPhaseIdx,
      this.save.moonBrightness,
    );

    if (garageMode) {
      this.hemiLight.color.setHex(0xc8d8ee);
      this.hemiLight.groundColor.setHex(0x282832);
      this.hemiLight.intensity = 0.85;
      this.sunLight.color.setHex(0xfff8f0);
      this.sunLight.intensity = 1.25;
      this.sunLight.position.set(this.px - 10, this.py + 18, this.pz + 14);
      this.sunLight.target.position.set(this.px, this.py, this.pz);
      this.sunLight.target.updateMatrixWorld();
      this.scene.environmentIntensity = 0.85;
      this.buildingAssets.windowUniforms.uNightFactor.value = 0;
      this.policeStrobeLight.intensity = 0;
      this.renderer.toneMappingExposure = 1.0 * this.settings.exposure;
      return;
    }

    const dn = this.dayNight;
    // Wet-looking night road sheen + soft skylight fill so roads away from streetlamps stay legible
    const nf = dn.nightFactor;
    this.groundMats.standardMat.roughness = 0.90 - nf * 0.48;
    this.groundMats.standardMat.envMapIntensity = 0.28 + nf * 0.57;
    this.groundMats.standardMat.emissiveIntensity = nf * 0.22;
    this.groundMats.lowMat.roughness = 0.86 - nf * 0.28;
    this.groundMats.lowMat.envMapIntensity = 0.16 + nf * 0.26;
    this.groundMats.lowMat.emissiveIntensity = nf * 0.22;
    this.cityWorld.updateAtmosphere(nf);

    this.skyDome.mesh.position.set(this.px, 0, this.pz);
    this.skyDome.uniforms.uTopColor.value.setHex(dn.skyTopHex);
    this.skyDome.uniforms.uHorizonColor.value.setHex(dn.skyHorizonHex);
    this.skyDome.uniforms.uFogColor.value.setHex(dn.fogHex);
    this.skyDome.uniforms.uSunDir.value.set(dn.sunDir[0], dn.sunDir[1], dn.sunDir[2]).normalize();
    this.skyDome.uniforms.uSunColor.value.setHex(dn.shadowLightHex);
    this.skyDome.uniforms.uSunsetBell.value = dn.sunsetBell;
    this.skyDome.uniforms.uNightFactor.value = dn.nightFactor;
    this.skyDome.uniforms.uHazeStrength.value = getHorizonHazeStrength(
      this.settings.qualityPreset,
      dn.sunsetBell,
      dn.nightFactor,
    );

    this.starfield.points.position.set(this.px, 0, this.pz);
    this.starfield.uniforms.uStarAlpha.value = dn.starAlpha;
    this.starfield.uniforms.uTime.value = this.time;

    this.moonRig.setPhaseSeed(this.save.moonPhaseIdx, this.save.moonSeed);
    this.moonRig.update(this.px, this.pz, dn.moonDir, dn.nightFactor, this.save.moonBrightness);

    this.hemiLight.color.setHex(dn.ambientSkyHex);
    this.hemiLight.groundColor.setHex(dn.ambientGroundHex);
    this.hemiLight.intensity = dn.ambientIntensity;

    const dir = dn.isMoonActive ? dn.moonDir : dn.sunDir;
    this.sunLight.color.setHex(dn.shadowLightHex);
    this.sunLight.intensity = dn.shadowLightIntensity;
    // Texel-snap shadow target so high-res sun shadows stay rock-steady while driving
    let tx = this.px;
    let tz = this.pz;
    if (this.activeShadowMapSize > 0) {
      const cfg = getShadowPresetConfig(this.settings.qualityPreset);
      const texelWorld = (cfg.frustum * 2) / this.activeShadowMapSize;
      if (texelWorld > 0.001) {
        tx = Math.round(this.px / texelWorld) * texelWorld;
        tz = Math.round(this.pz / texelWorld) * texelWorld;
      }
    }
    this.sunLight.position.set(tx + dir[0] * 92, this.py + Math.max(18, dir[1] * 92), tz + dir[2] * 92);
    this.sunLight.target.position.set(tx, this.py, tz);
    this.sunLight.target.updateMatrixWorld();

    this.renderer.toneMappingExposure = dn.exposure * this.settings.exposure;
    this.scene.environmentIntensity = dn.envIntensity;

    // Building windows night shader
    this.buildingAssets.windowUniforms.uNightFactor.value = dn.windowGlow;
    this.buildingAssets.windowUniforms.uTime.value = this.time;
    this.buildingAssets.windowUniforms.uQuality.value = this.settings.qualityPreset === 'low' ? 0 : 1;

    // Instanced streetlights + pooled 6 PointLights
    const maxLampLights = this.isSoftwareGl
      ? 0
      : this.settings.qualityPreset === 'low'
        ? 2
        : TUNING.maxRealLampPointLights;
    this.streetLamps.update(
      this.px,
      this.pz,
      dn.streetLampGlow,
      this.time,
      dt,
      groundHeight,
      maxLampLights,
      this.debugOpen && this.debugShowLampAudit,
    );

    // Player real headlight SpotLight cone (no shadow, capped to 1 light)
    const inTun = isInsideTunnel(this.px, this.pz, this.pLevel);
    const headlightsOn = dn.vehicleLightsOn || inTun || this.highBeamsOn;
    const fx = Math.sin(this.h);
    const fz = Math.cos(this.h);
    if (headlightsOn && !this.isSoftwareGl) {
      this.playerSpotLight.position.set(this.px + fx * 2.1, this.py + 0.85, this.pz + fz * 2.1);
      const reach = this.highBeamsOn ? 55 : 34;
      const pitchLift = Math.sin(this.pPitch) * reach;
      const targetY = this.py + (this.highBeamsOn ? 0.35 : 0.12) + pitchLift;
      this.playerSpotTarget.position.set(this.px + fx * reach, targetY, this.pz + fz * reach);
      this.playerSpotTarget.updateMatrixWorld();
      this.playerSpotLight.intensity = this.highBeamsOn ? 24 : 13;
      this.playerSpotLight.distance = this.highBeamsOn ? 105 : 74;
      this.playerSpotLight.angle = this.highBeamsOn ? Math.PI / 5.0 : Math.PI / 6.2;
      this.playerSpotLight.penumbra = 0.45;
    } else {
      this.playerSpotLight.intensity = 0;
    }

    // Pooled police siren strobe PointLight (1 light, max 10 dynamic lights total)
    if (!this.isSoftwareGl && this.cops.length > 0) {
      let bestCop = this.cops[0];
      let bestD2 = 95 * 95;
      let found = false;
      for (let i = 0; i < this.cops.length; i++) {
        const c = this.cops[i];
        const d2 = (c.x - this.px) * (c.x - this.px) + (c.z - this.pz) * (c.z - this.pz);
        if (d2 < bestD2) {
          bestD2 = d2;
          bestCop = c;
          found = true;
        }
      }
      if (found) {
        const cy = groundHeight(bestCop.x, bestCop.z) + (bestCop.level === 1 ? 9.2 : 0) + 1.85;
        this.policeStrobeLight.position.set(bestCop.x, cy, bestCop.z);
        if (this.save.reduceFlashing) {
          this.policeStrobeLight.color.setHex(0x6b8cff);
          this.policeStrobeLight.intensity = 6.5;
        } else {
          const redPhase = ((this.time * 7) | 0) % 2 === 0;
          this.policeStrobeLight.color.setHex(redPhase ? 0xff2a3d : 0x2a7bff);
          this.policeStrobeLight.intensity = 15;
        }
      } else {
        this.policeStrobeLight.intensity = 0;
      }
    } else {
      this.policeStrobeLight.intensity = 0;
    }

    // Throttled sky reflection probe refresh driven by preset schedule (or large clock jump)
    const nowMs = performance.now();
    const refreshSec = getEnvRefreshIntervalSec(this.settings.qualityPreset);
    const hourJump = !Number.isFinite(this.lastEnvClockHour) || Math.abs(dn.clockHour - this.lastEnvClockHour) > 0.35;
    if (
      !this.isSoftwareGl &&
      refreshSec > 0 &&
      (nowMs - this.lastEnvRefreshMs >= refreshSec * 1000 || hourJump)
    ) {
      this.refreshEnvProbe(dn, false);
    }
  }

  private refreshEnvProbe(dn: DayNightState, force: boolean): void {
    if (!this.pmrem || !this.envSkyScene) return;
    if (!force && this.isSoftwareGl) return;
    this.lastEnvRefreshMs = performance.now();
    this.lastEnvClockHour = dn.clockHour;
    this.envSkyMat.color.setHex(dn.skyHorizonHex);
    this.envTopSphereMat.color.setHex(dn.skyTopHex);
    this.envGroundMat.color.setHex(dn.ambientGroundHex);
    const dir = dn.isMoonActive ? dn.moonDir : dn.sunDir;
    this.envSunDisc.position.set(dir[0] * 16, Math.max(1.5, dir[1] * 16), dir[2] * 16);
    this.envSunDisc.lookAt(0, 0, 0);
    this.envSunDiscMat.color.setHex(dn.shadowLightHex);
    this.envSunDisc.visible = true;
    const nextEnv = this.pmrem.fromScene(this.envSkyScene, 0.03);
    const prevEnv = this.envRenderTarget;
    this.envRenderTarget = nextEnv;
    this.scene.environment = nextEnv.texture;
    if (prevEnv) prevEnv.dispose();
  }

  public async loadAssets(onProgress: (p: AssetLoadProgress) => void): Promise<AssetLoadProgress> {
    const res = await this.assetPipeline.loadManifest('./assets/manifest.json', onProgress);
    this.loadedAssetIds = [...res.loadedIds];
    this.failedAssetIds = [...res.failedIds];
    const testGltf = this.assetPipeline.getGlb('test_prop_beacon');
    if (testGltf && !this.disposed && !this.testGlbProp) {
      const prop = testGltf.scene;
      const gx = 13.5;
      const gz = 18;
      prop.position.set(gx, groundHeight(gx, gz), gz);
      this.scene.add(prop);
      this.testGlbProp = prop;
    }
    this.emitSnapshot(true);
    return res;
  }

  private placeOnGround(m: THREE.Object3D, x: number, z: number, rotY: number, level: RoadLevel = 0): void {
    m.position.set(x, groundHeight(x, z) + (level === 1 ? 9.2 : 0), z);
    m.rotation.set(0, rotY, 0);
  }

  private updateCineCamera(dt: number): void {
    this.pz += 32 * dt;
    if (this.pz > 900) this.pz = -900;
    this.px = 0;
    this.pLevel = 0;
    this.py = groundHeight(this.px, this.pz);
    this.h = 0;
    this.vx = 0;
    this.vz = 32;
    this.ch = 0;
    this.bo = ((this.time * 0.4) | 0) % 3 === 2;

    const py = this.py;
    const k = ((this.time / 5.5) | 0) % 4;
    const u = (this.time % 5.5) / 5.5;
    const shots: ReadonlyArray<[number, number, number, number, number, number]> = [
      [-5, 1.4, -12, -2, 1.9, -9],
      [4, 1.2, 16, 6, 1.7, 10],
      [-11, 2, 3, -10, 2.6, -5],
      [0, 17, -32, 0, 11, -20],
    ];
    const q = shots[k];
    this.camera.position.set(
      this.px + q[0] + (q[3] - q[0]) * u,
      py + q[1] + (q[4] - q[1]) * u,
      this.pz + q[2] + (q[5] - q[2]) * u,
    );
    this.camera.lookAt(this.px, py + 1, this.pz + 3);
    this.menuCops.forEach((m, i) => {
      m.visible = true;
      this.placeOnGround(m, this.px + (i ? 2.6 : -2.6), this.pz - 20 - i * 9, 0);
      flashCopLights(m, this.time, i * 3);
    });
  }

  private renderScene(dt: number): void {
    const garageMode = this.screen === 'garage';
    const cutsceneMode = this.screen === 'cutscene' && !!this.cutscene;
    const attractMode =
      this.screen !== 'playing' &&
      this.screen !== 'garage' &&
      this.screen !== 'paused' &&
      this.screen !== 'photomode' &&
      !cutsceneMode;
    if (garageMode !== this.garageVisPrev) {
      this.garageVisPrev = garageMode;
    }
    this.setSceneVisibility(garageMode, attractMode);
    this.updateDayNightAtmosphere(dt, garageMode);
    this.skids.setVisible(!garageMode && !attractMode);
    this.syncHidingBays(!garageMode && !attractMode && !cutsceneMode);

    if (garageMode) {
      if (!this.carSheetActive || this.carSheetCamPreset === 'orbit') {
        this.ch += dt * 0.3;
      }
    } else if (this.screen === 'playing') {
      this.ch += angleDiff(this.h, this.ch) * Math.min(1, dt * 4.8);
    }

    this.syncCityBlocks();
    updateTrafficSignalPool(
      this.trafficSignals,
      this.px,
      this.pz,
      this.time,
      !garageMode && !attractMode,
      groundHeight,
    );

    const inTun = isInsideTunnel(this.px, this.pz, this.pLevel);
    const lightsOn = this.dayNight.vehicleLightsOn || inTun;
    const pSpd = Math.hypot(this.vx, this.vz);
    const fxP = Math.sin(this.h);
    const fzP = Math.cos(this.h);
    const vfP = this.vx * fxP + this.vz * fzP;
    const playerBraking = !!(this.isActionHeld('brake') || this.touchBrake || this.gpBrake);
    const playerReversing = vfP < -1.2;

    this.playerMesh.position.set(this.px, this.py, this.pz);
    this.playerMesh.rotation.set(-this.pPitch, this.h, 0);
    updateCarLights(
      this.playerMesh,
      lightsOn || this.highBeamsOn,
      this.highBeamsOn,
      playerBraking,
      playerReversing,
      false,
      false,
      this.hp < 25,
      this.time,
      this.dayNight.nightFactor,
      garageMode,
    );
    const playerUd = this.playerMesh.userData as CarMeshUserData;
    const flamesOn = this.bo || this.shiftBoost > 0;
    if (playerUd.flames) {
      for (let i = 0; i < playerUd.flames.length; i++) {
        const f = playerUd.flames[i];
        f.visible = flamesOn;
        if (flamesOn) {
          const isCore = i % 2 === 1;
          const pulse = 0.85 + 0.35 * Math.sin(this.time * 48 + i * 1.7);
          f.scale.set(isCore ? 0.55 * pulse : 1.05 * pulse, isCore ? 0.55 * pulse : 1.15 * pulse, 1);
          f.material.opacity = isCore ? 0.96 : 0.72 + 0.2 * Math.sin(this.time * 36 + i);
        }
      }
    }
    if (playerUd.hullMesh && playerUd.baseHullGeo) {
      applyHullDamageDeform(playerUd.hullMesh, playerUd.baseHullGeo, garageMode ? 100 : this.hp, this.save.sel + 1);
    }
    if (playerUd.bodyRoot) {
      playerUd.bodyRoot.rotation.set(this.bodyPitchDyn, 0, this.bodyRoll);
    }
    animateCarWheels(this.playerMesh, pSpd * dt * 2.1, -this.steer * 0.42);

    const preset = this.settings.qualityPreset;
    const fogFar = this.scene.fog instanceof THREE.Fog ? this.scene.fog.far : this.dayNight.fogFar;
    const fogFarSq = fogFar > 0 ? fogFar * fogFar : Infinity;
    let totalVehicleTris = 0;
    totalVehicleTris += updateVehicleLod(this.playerMesh, 0, preset, true, fogFar);
    setCarCastShadow(this.playerMesh, preset !== 'low');

    this.distantVehicles.beginFrame();
    const useDistantInstancing = !garageMode && !attractMode;
    this.distantVehicles.setVisible(useDistantInstancing);
    this.shadowCandMeshes.length = 0;
    this.shadowCandDistSq.length = 0;

    const pushDistantOrCandidate = (
      m: THREE.Group,
      d2: number,
      x: number,
      y: number,
      z: number,
      heading: number,
      headlights: boolean,
      highBeams: boolean,
      braking: boolean,
      leftInd: boolean,
      rightInd: boolean,
      copFlashing = false,
      copPhase = 0,
    ): void => {
      if (d2 > fogFarSq) {
        m.visible = false;
        setCarCastShadow(m, false);
        return;
      }
      const ud = m.userData as CarMeshUserData;
      const lod = ud.currentLod ?? -1;
      if (lod === 2 && useDistantInstancing) {
        m.visible = false;
        setCarCastShadow(m, false);
        const bs = ud.bodyScale ?? [2.0, 0.7, 4.4];
        this.distantVehicles.addCar(
          {
            x,
            y,
            z,
            heading,
            silhouette: ud.silhouette ?? 'coupe',
            bw: bs[0],
            bh: bs[1],
            bl: bs[2],
            colorHex: ud.baseColorHex ?? 0x8899aa,
            hasCargoBox: ud.hasCargoBox,
            headlights,
            highBeams,
            braking,
            leftInd,
            rightInd,
            copFlashing,
            copPhase,
          },
          this.camera.quaternion,
          this.time,
          this.dayNight.nightFactor,
        );
      } else if (m.visible && (lod === 0 || lod === 1)) {
        this.shadowCandMeshes.push(m);
        this.shadowCandDistSq.push(d2);
      } else {
        setCarCastShadow(m, false);
      }
    };

    const activeTrafficLim = this.getActiveTrafficLimit();
    if (!garageMode && !attractMode) {
      for (let i = 0; i < activeTrafficLim; i++) {
        const c = this.traffic[i];
        const dx = c.x - this.px;
        const dz = c.z - this.pz;
        const d2 = dx * dx + dz * dz;
        if (totalVehicleTris < TUNING.maxVehicleTris) {
          totalVehicleTris += updateVehicleLod(c.m, d2, preset, false, fogFar);
        } else {
          c.m.visible = false;
          (c.m.userData as CarMeshUserData).currentLod = -1;
        }
        const ud = c.m.userData as CarMeshUserData;
        const isHead = lightsOn || c.highBeamT > 0;
        const isHigh = c.highBeamT > 0;
        const isBrk = c.v < 4 || c.evadeT > 0 || c.isYielding;
        const isHazard = c.hit > 0 || c.hazardT > 0;
        const isLeft = c.turnInd === -1 || isHazard;
        const isRight = c.turnInd === 1 || isHazard;
        if (ud.currentLod === 2) {
          pushDistantOrCandidate(c.m, d2, c.x, groundHeight(c.x, c.z), c.z, c.h, isHead, isHigh, isBrk, isLeft, isRight);
        } else if (c.m.visible) {
          this.placeOnGround(c.m, c.x, c.z, c.h);
          animateCarWheels(c.m, c.v * dt * 1.8, 0);
          updateCarLights(
            c.m,
            isHead,
            isHigh,
            isBrk,
            false,
            c.turnInd === -1,
            c.turnInd === 1,
            isHazard,
            this.time,
            this.dayNight.nightFactor,
          );
          pushDistantOrCandidate(c.m, d2, c.x, c.m.position.y, c.z, c.h, isHead, isHigh, isBrk, isLeft, isRight);
        } else {
          setCarCastShadow(c.m, false);
        }
      }
      for (const pc of this.patrolCops) {
        const dx = pc.x - this.px;
        const dz = pc.z - this.pz;
        const d2 = dx * dx + dz * dz;
        totalVehicleTris += updateVehicleLod(pc.m, d2, preset, false, fogFar);
        const h = pc.ax === 0 ? (pc.dir > 0 ? 0 : Math.PI) : pc.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        const ud = pc.m.userData as CarMeshUserData;
        if (ud.currentLod === 2) {
          pushDistantOrCandidate(pc.m, d2, pc.x, groundHeight(pc.x, pc.z), pc.z, h, lightsOn, false, false, false, false);
        } else if (pc.m.visible) {
          this.placeOnGround(pc.m, pc.x, pc.z, h);
          updateCarLights(pc.m, lightsOn, false, false, false, false, false, false, this.time, this.dayNight.nightFactor);
          pushDistantOrCandidate(pc.m, d2, pc.x, pc.m.position.y, pc.z, h, lightsOn, false, false, false, false);
        } else {
          setCarCastShadow(pc.m, false);
        }
      }
      if (this.streetRacer) {
        const sr = this.streetRacer;
        const dx = sr.x - this.px;
        const dz = sr.z - this.pz;
        const d2 = dx * dx + dz * dz;
        totalVehicleTris += updateVehicleLod(sr.m, d2, preset, false, fogFar);
        const ud = sr.m.userData as CarMeshUserData;
        if (ud.currentLod === 2) {
          pushDistantOrCandidate(sr.m, d2, sr.x, groundHeight(sr.x, sr.z), sr.z, sr.h, lightsOn || sr.highBeamT > 0, sr.highBeamT > 0, sr.v < 4, false, false);
        } else if (sr.m.visible) {
          this.placeOnGround(sr.m, sr.x, sr.z, sr.h, 0);
          updateCarLights(
            sr.m,
            lightsOn || sr.highBeamT > 0,
            sr.highBeamT > 0,
            sr.v < 4,
            false,
            false,
            false,
            false,
            this.time,
            this.dayNight.nightFactor,
          );
          animateCarWheels(sr.m, sr.v * dt * 2.0, 0);
          pushDistantOrCandidate(sr.m, d2, sr.x, sr.m.position.y, sr.z, sr.h, lightsOn || sr.highBeamT > 0, sr.highBeamT > 0, sr.v < 4, false, false);
        } else {
          setCarCastShadow(sr.m, false);
        }
      }
    }
    if (!garageMode) {
      for (const c of this.cops) {
        const dx = c.x - this.px;
        const dz = c.z - this.pz;
        const d2 = dx * dx + dz * dz;
        totalVehicleTris += updateVehicleLod(c.m, d2, preset, false, fogFar);
        const ud = c.m.userData as CarMeshUserData;
        if (ud.currentLod === 2 && useDistantInstancing) {
          const wy = groundHeight(c.x, c.z) + (c.level === 1 ? 9.2 : 0);
          pushDistantOrCandidate(c.m, d2, c.x, wy, c.z, c.h, true, true, c.v < 6, false, false, true, c.x >> 3);
        } else if (c.m.visible) {
          this.placeOnGround(c.m, c.x, c.z, c.h, c.level);
          flashCopLights(c.m, this.time, c.x >> 3);
          updateCarLights(c.m, true, true, c.v < 6, false, false, false, false, this.time, this.dayNight.nightFactor);
          animateCarWheels(c.m, c.v * dt * 2.0, 0);
          pushDistantOrCandidate(c.m, d2, c.x, c.m.position.y, c.z, c.h, true, true, c.v < 6, false, false, true, c.x >> 3);
        } else {
          setCarCastShadow(c.m, false);
        }
      }
      if (this.race) {
        for (const v of this.race.R) {
          const dx = v.x - this.px;
          const dz = v.z - this.pz;
          const d2 = dx * dx + dz * dz;
          totalVehicleTris += updateVehicleLod(v.m, d2, preset, false, fogFar);
          const ud = v.m.userData as CarMeshUserData;
          if (ud.currentLod === 2 && useDistantInstancing) {
            pushDistantOrCandidate(v.m, d2, v.x, v.y, v.z, v.h, lightsOn, false, false, false, false);
          } else if (v.m.visible) {
            v.m.position.set(v.x, v.y, v.z);
            v.m.rotation.set(0, v.h, 0);
            updateCarLights(v.m, lightsOn, false, false, false, false, false, false, this.time, this.dayNight.nightFactor);
            animateCarWheels(v.m, v.v * dt * 2.0, 0);
            pushDistantOrCandidate(v.m, d2, v.x, v.y, v.z, v.h, lightsOn, false, false, false, false);
          } else {
            setCarCastShadow(v.m, false);
          }
        }
      }
    }
    this.distantVehicles.commit();
    const shadowSet = selectNearestShadowCasterIndices(
      this.shadowCandDistSq,
      preset === 'low' ? 0 : 4,
      65 * 65,
    );
    for (let i = 0; i < this.shadowCandMeshes.length; i++) {
      setCarCastShadow(this.shadowCandMeshes[i], shadowSet.has(i));
    }
    this.activeVehicleTris = totalVehicleTris;
    for (const o of this.obstacles) {
      this.placeOnGround(o.m, o.x, o.z, o.r);
    }

    this.ground.position.set(Math.round(this.px / BLOCK_SIZE) * BLOCK_SIZE, -0.02, Math.round(this.pz / BLOCK_SIZE) * BLOCK_SIZE);
    if (Math.round(this.px / BLOCK_SIZE) !== this.gx0 || Math.round(this.pz / BLOCK_SIZE) !== this.gz0) {
      this.gx0 = Math.round(this.px / BLOCK_SIZE);
      this.gz0 = Math.round(this.pz / BLOCK_SIZE);
      this.updateTerrainMesh();
    }

    const fx = Math.sin(this.ch);
    const fz = Math.cos(this.ch);
    this.sky.position.set(this.px + fx * 620, 88, this.pz + fz * 620);
    this.sky.rotation.y = this.ch + Math.PI;
    this.skylineTex.offset.x = -this.ch * 0.46;

    const duelWp =
      this.streetRacer &&
      (this.streetRacer.duel.phase === 'countdown' || this.streetRacer.duel.phase === 'racing') &&
      this.streetRacer.duel.wps[this.streetRacer.duel.playerWpIdx]
        ? this.streetRacer.duel.wps[this.streetRacer.duel.playerWpIdx]
        : null;
    const activeGoal = this.race
      ? this.race.i < this.race.W.length
        ? { x: this.race.W[this.race.i][0], z: this.race.W[this.race.i][1] }
        : null
      : duelWp
        ? { x: duelWp[0], z: duelWp[1] }
        : this.gpsTarget
          ? { x: this.gpsTarget.x, z: this.gpsTarget.z }
          : this.goal;
    this.beam.visible = !!activeGoal && !garageMode && !attractMode && !cutsceneMode;
    if (activeGoal) {
      this.beam.position.set(activeGoal.x, 70, activeGoal.z);
      (this.beam.material as THREE.MeshBasicMaterial).color.setHex(
        this.finaleActive ? 0xd4af37 : duelWp || this.gpsTarget ? 0x7fe6ff : 0xffd08a,
      );
    }

    // Glowing NFS Most Wanted style amber race turn barriers at active intersection
    let bUsed = 0;
    if (
      !garageMode &&
      !attractMode &&
      !cutsceneMode &&
      this.race &&
      this.race.i < this.race.W.length &&
      (this.race.ty === 'sprint' || this.race.ty === 'circuit' || this.race.ty === 'knockout' || this.race.ty === 'drift')
    ) {
      const wp = this.race.W[this.race.i];
      const prev = this.race.i > 0 ? this.race.W[this.race.i - 1] : [this.px, this.pz, this.pLevel];
      const next = this.race.i + 1 < this.race.W.length ? this.race.W[this.race.i + 1] : null;
      const toCard = (dx: number, dz: number): [number, number] =>
        Math.abs(dx) >= Math.abs(dz) ? [dx >= 0 ? 1 : -1, 0] : [0, dz >= 0 ? 1 : -1];
      const inDir = toCard(wp[0] - prev[0], wp[1] - prev[1]);
      const outDir = next ? toCard(next[0] - wp[0], next[1] - wp[1]) : inDir;
      const dirs: ReadonlyArray<[number, number]> = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      for (const [dx, dz] of dirs) {
        if ((dx === -inDir[0] && dz === -inDir[1]) || (dx === outDir[0] && dz === outDir[1])) continue;
        const bar = this.raceBarriers[bUsed++];
        if (!bar) break;
        const bx = wp[0] + dx * 15;
        const bz = wp[1] + dz * 15;
        bar.visible = true;
        bar.position.set(bx, groundHeight(bx, bz) + (wp[2] === 1 ? 9.2 : 0), bz);
        bar.rotation.set(0, dx !== 0 ? Math.PI / 2 : 0, 0);
      }
    }
    for (let bi = bUsed; bi < this.raceBarriers.length; bi++) {
      this.raceBarriers[bi].visible = false;
    }

    if (playerUd.lod0Group) playerUd.lod0Group.visible = true;
    if (playerUd.lod0Wheels) playerUd.lod0Wheels.visible = true;
    if (playerUd.canopyMesh) playerUd.canopyMesh.visible = true;
    this.cockpitRig.group.visible = false;
    let targetFov = 62 + Math.min(1.15, pSpd / this.MV) * 16 + (this.bo ? 11.5 : 0);

    if (cutsceneMode && this.cutscene) {
      this.menuCops.forEach((m) => (m.visible = false));
      const ang = this.time * 0.55;
      const fxC = this.cutscene.focusX;
      const fzC = this.cutscene.focusZ;
      const fyC = groundHeight(fxC, fzC);
      this.camera.position.set(fxC + Math.sin(ang) * 44, fyC + 18, fzC + Math.cos(ang) * 44);
      this.camera.lookAt(fxC, fyC + 6, fzC);
    } else if (attractMode) {
      this.time += dt;
      this.updateCineCamera(dt);
    } else {
      this.menuCops.forEach((m) => (m.visible = false));
      if (garageMode) {
        const gUd = this.playerMesh.userData as CarMeshUserData;
        const gLen = gUd.measuredBounds?.tableLength ?? gUd.bodyScale?.[2] ?? 4.5;
        const gHgt = gUd.measuredBounds?.tableHeight ?? gUd.bodyScale?.[1] ?? 1.4;
        const preset = this.carSheetActive ? this.carSheetCamPreset : 'orbit';
        this.garageRoom.position.set(this.px, this.py, this.pz);
        if (preset === 'side') {
          const ang = this.h + Math.PI * 0.5;
          const dist = Math.max(5.8, gLen * 1.32);
          this.camera.position.set(
            this.px + Math.sin(ang) * dist,
            this.py + Math.max(0.95, gHgt * 0.54),
            this.pz + Math.cos(ang) * dist,
          );
          this.camera.lookAt(this.px, this.py + gHgt * 0.48, this.pz);
        } else if (preset === 'front') {
          const ang = this.h;
          const dist = Math.max(4.6, gLen * 1.1);
          this.camera.position.set(
            this.px + Math.sin(ang) * dist,
            this.py + Math.max(0.9, gHgt * 0.52),
            this.pz + Math.cos(ang) * dist,
          );
          this.camera.lookAt(this.px, this.py + gHgt * 0.46, this.pz);
        } else if (preset === 'rear') {
          const ang = this.h + Math.PI;
          const dist = Math.max(4.6, gLen * 1.1);
          this.camera.position.set(
            this.px + Math.sin(ang) * dist,
            this.py + Math.max(0.9, gHgt * 0.52),
            this.pz + Math.cos(ang) * dist,
          );
          this.camera.lookAt(this.px, this.py + gHgt * 0.46, this.pz);
        } else {
          const gDist =
            this.debugGarageBody === 'bus' || gLen > 7.5
              ? 12.2
              : this.debugGarageBody === 'truck' || this.debugGarageBody === 'van' || gLen > 5.8
                ? 10.6
                : Math.max(8.4, gLen * 1.65);
          this.camera.position.set(
            this.px + Math.sin(this.ch) * gDist,
            Math.max(2.1, gHgt * 1.38) + this.py,
            this.pz + Math.cos(this.ch) * gDist,
          );
          this.camera.lookAt(this.px, Math.max(0.85, gHgt * 0.52) + this.py, this.pz);
        }
      } else if (this.screen === 'photomode') {
        const flySpeed = 14 * dt;
        const fFwd = (this.keys.w || this.keys.arrowup ? 1 : 0) - (this.keys.s || this.keys.arrowdown ? 1 : 0);
        const fSide = (this.keys.d || this.keys.arrowright ? 1 : 0) - (this.keys.a || this.keys.arrowleft ? 1 : 0);
        const fUp = (this.keys.e ? 1 : 0) - (this.keys.q ? 1 : 0);
        if (fFwd !== 0 || fSide !== 0 || fUp !== 0) {
          _photoForward.set(-Math.sin(this.photoOrbitYaw), 0, -Math.cos(this.photoOrbitYaw));
          _photoRight.set(Math.cos(this.photoOrbitYaw), 0, -Math.sin(this.photoOrbitYaw));
          this.photoPanX += (_photoForward.x * fFwd + _photoRight.x * fSide) * flySpeed;
          this.photoPanZ += (_photoForward.z * fFwd + _photoRight.z * fSide) * flySpeed;
          this.photoPanY += fUp * flySpeed;
          this.clampPhotoPan();
        }
        _photoTarget.set(
          this.px + this.photoPanX,
          this.py + this.photoPanY,
          this.pz + this.photoPanZ,
        );
        const cosP = Math.cos(this.photoOrbitPitch);
        const ox = Math.sin(this.photoOrbitYaw) * cosP * this.photoOrbitDist;
        const oy = Math.sin(this.photoOrbitPitch) * this.photoOrbitDist;
        const oz = Math.cos(this.photoOrbitYaw) * cosP * this.photoOrbitDist;
        const cx = _photoTarget.x + ox;
        const cz = _photoTarget.z + oz;
        const cy = Math.max(groundHeight(cx, cz) + 0.45, _photoTarget.y + oy);
        this.camera.position.set(cx, cy, cz);
        this.camera.lookAt(_photoTarget);
        targetFov = this.photoFov;
        this.fov = this.photoFov;
      } else if (this.arrestSnap) {
        const ang = this.time * 0.75;
        this.camera.position.set(
          this.px + Math.sin(ang) * 8.5,
          this.py + 2.6,
          this.pz + Math.cos(ang) * 8.5,
        );
        this.camera.lookAt(this.px, this.py + 0.9, this.pz);
      } else {
        const spNorm = Math.min(1.2, pSpd / this.MV);
        const profile = computeCameraProfile(
          this.settings.cameraView,
          this.lookBackHeld,
          spNorm,
          this.bo,
          playerUd.bodyScale,
        );
        const rxCam = -fz;
        const rzCam = fx;
        const latVel = this.vx * rxCam + this.vz * rzCam;
        const driftSwing =
          profile.driftSwingScale > 0
            ? Math.max(-1.8, Math.min(1.8, latVel * profile.driftSwingScale))
            : 0;
        const tx = this.px + fx * profile.forwardOffset - rxCam * driftSwing;
        const tz = this.pz + fz * profile.forwardOffset - rzCam * driftSwing;
        const highSpdHum =
          spNorm > 0.72 ? Math.sin(this.time * 42) * 0.025 * spNorm * profile.shakeScale : 0;
        const minClear = profile.hideChassis === 'none' ? 2.0 : 0.35;
        const ty = Math.max(groundHeight(tx, tz) + minClear, this.py + profile.height + highSpdHum);
        _camTarget.set(tx, ty, tz);
        if (this.camInit || profile.lerpRate <= 0) {
          this.camera.position.copy(_camTarget);
          this.camInit = false;
        } else {
          this.camera.position.lerp(_camTarget, 1 - Math.exp(-dt * profile.lerpRate));
        }
        const nitroShake = this.bo ? Math.min(0.11, 0.045 + (pSpd / this.MV) * 0.055) : 0;
        const totalShake = Math.max(this.shake, nitroShake) * profile.shakeScale;
        if (totalShake > 0) {
          this.camera.position.x += (Math.random() - 0.5) * totalShake;
          this.camera.position.y += (Math.random() - 0.5) * totalShake * 0.65;
          this.camera.position.z += (Math.random() - 0.5) * totalShake;
        }
        _lookTarget.set(
          this.px + fx * profile.lookForward - rxCam * (this.steer * profile.steerLookScale),
          this.py + (profile.hideChassis === 'none' ? 1.32 : profile.height * 0.92),
          this.pz + fz * profile.lookForward - rzCam * (this.steer * profile.steerLookScale),
        );
        this.camera.lookAt(_lookTarget);
        if (profile.rollTilt > 0) {
          this.camera.rotateZ(-this.steer * (this.dr ? profile.rollTilt * 2.1 : profile.rollTilt));
        }

        if (profile.hideChassis === 'full') {
          if (playerUd.lod0Group) playerUd.lod0Group.visible = false;
          if (playerUd.lod0Wheels) playerUd.lod0Wheels.visible = false;
          if (playerUd.flames) {
            for (let i = 0; i < playerUd.flames.length; i++) playerUd.flames[i].visible = false;
          }
        } else if (profile.hideChassis === 'canopy') {
          if (playerUd.canopyMesh) playerUd.canopyMesh.visible = false;
        }

        this.cockpitRig.group.visible = profile.showCockpit;
        if (profile.showCockpit) {
          this.cockpitRig.wheel.rotation.z = this.steer * 0.85;
        }
        const allowBoostFov =
          this.bo && this.settings.postFx.enabled && this.settings.postFx.fovKick;
        targetFov =
          profile.baseFov +
          Math.min(1.15, pSpd / this.MV) * profile.speedFov +
          (allowBoostFov ? profile.boostFov : 0);
      }
    }

    this.fov += (targetFov - this.fov) * Math.min(1, dt * 4.5);
    this.camera.fov = this.fov;
    this.camera.updateProjectionMatrix();

    this.exhaustParticles.update(dt, this.camera.quaternion, !garageMode && !cutsceneMode);
    const fullW = this.container.clientWidth || window.innerWidth;
    const fullH = this.container.clientHeight || window.innerHeight;
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, fullW, fullH);
    resetVehicleRenderCounters();
    this.postFx.updateUniforms(
      pSpd / Math.max(1, this.MV),
      this.bo,
      this.time,
      this.screen === 'photomode',
    );
    const glarePreset = getSunGlareStrength(this.settings.qualityPreset);
    if (glarePreset > 0 && !garageMode) {
      this._sunGlareDir.set(
        this.dayNight.sunDir[0],
        this.dayNight.sunDir[1],
        this.dayNight.sunDir[2],
      ).normalize();
      this.camera.getWorldDirection(this._camFwd);
      const dotSun = this._camFwd.dot(this._sunGlareDir);
      const glareAmt = computeSunGlareFactor(
        dotSun,
        this.dayNight.sunElevation,
        this.dayNight.nightFactor,
        glarePreset,
      );
      if (glareAmt > 0.004) {
        this._sunGlareWorld.copy(this.camera.position).addScaledVector(this._sunGlareDir, 600).project(this.camera);
        this.postFx.updateSunGlare(
          glareAmt,
          this._sunGlareWorld.x * 0.5 + 0.5,
          this._sunGlareWorld.y * 0.5 + 0.5,
          this.dayNight.shadowLightHex,
        );
      } else {
        this.postFx.updateSunGlare(0, 0.5, 0.5, this.dayNight.shadowLightHex);
      }
    } else {
      this.postFx.updateSunGlare(0, 0.5, 0.5, 0xffffff);
    }
    const renderT0 = performance.now();
    const frameStats = this.postFx.render();
    this.lastRenderCalls = frameStats.calls;
    this.lastRenderTris = frameStats.tris;
    const vehRender = getVehicleRenderCounters();
    const instStats = this.distantVehicles.getActiveStats();
    const lod0Cars = vehRender.lod0Cars;
    const lod1Cars = vehRender.lod1Cars;
    const lod2Cars = vehRender.lod2Cars + instStats.cars;
    this.lastVehLod0Count = lod0Cars;
    this.lastVehLod1Count = lod1Cars;
    this.lastVehLod2Count = lod2Cars;
    this.lastVehLod0Avg = lod0Cars > 0 ? vehRender.lod0Calls / lod0Cars : 0;
    this.lastVehLod1Avg = lod1Cars > 0 ? vehRender.lod1Calls / lod1Cars : 0;
    this.lastVehLod2Avg = lod2Cars > 0 ? vehRender.lod2Calls / lod2Cars : 0;
    this.lastVehicleRenderCalls = Math.min(this.lastRenderCalls, vehRender.calls);
    this.lastVehicleRenderTris = Math.min(this.lastRenderTris, vehRender.tris);

    // Secondary Rearview Mirror pass (Hood/Bumper/Cockpit only, High/Ultra only — skipped on Low & Medium)
    const showMirror =
      this.screen === 'playing' &&
      !this.arrestSnap &&
      !this.lookBackHeld &&
      (this.settings.cameraView === 'hood' ||
        this.settings.cameraView === 'bumper' ||
        this.settings.cameraView === 'cockpit') &&
      isMirrorEnabledForPreset(preset);
    this.mirrorVisible = showMirror;
    if (showMirror) {
      const mx = this.mirrorRect.x;
      const my = this.mirrorRect.y;
      const mw = this.mirrorRect.w;
      const mh = this.mirrorRect.h;
      const mAspect = mw / Math.max(1, mh);
      if (Math.abs(this.mirrorAspect - mAspect) > 0.002) {
        this.mirrorAspect = mAspect;
        this.mirrorCamera.aspect = mAspect;
        this.mirrorCamera.updateProjectionMatrix();
      }
      const bhMir = playerUd.bodyScale?.[1] ?? 1.4;
      this.mirrorCamera.position.set(
        this.px - fxP * 0.4,
        this.py + Math.max(1.25, bhMir * 0.92),
        this.pz - fzP * 0.4,
      );
      _mirrorLookTarget.set(this.px - fxP * 28, this.py + 0.95, this.pz - fzP * 28);
      this.mirrorCamera.lookAt(_mirrorLookTarget);
      const prevPlayerVis = this.playerMesh.visible;
      const prevCockpitVis = this.cockpitRig.group.visible;
      this.playerMesh.visible = false;
      this.cockpitRig.group.visible = false;
      this.renderer.setScissorTest(true);
      this.renderer.setScissor(mx, my, mw, mh);
      this.renderer.setViewport(mx, my, mw, mh);
      this.renderer.render(this.scene, this.mirrorCamera);
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, fullW, fullH);
      this.playerMesh.visible = prevPlayerVis;
      this.cockpitRig.group.visible = prevCockpitVis;
    }

    const renderElapsedMs = performance.now() - renderT0;
    this.measuredRenderTimeMs =
      this.measuredRenderTimeMs === 0
        ? renderElapsedMs
        : this.measuredRenderTimeMs * 0.85 + renderElapsedMs * 0.15;

    const nowMs = performance.now();
    if (nowMs - this.lastMinimapMs >= 33) {
      this.lastMinimapMs = nowMs;
      this.drawMinimap();
    }
  }

  private drawMinimap(): void {
    const mm = this.minimapCanvas;
    if (!mm || this.screen !== 'playing') return;
    const ctx = mm.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = mm.getBoundingClientRect();
    const size = rect.width > 8 ? rect.width : 136;
    const backingPx = Math.round(size * dpr);
    if (mm.width !== backingPx || mm.height !== backingPx) {
      mm.width = backingPx;
      mm.height = backingPx;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    const cx = size * 0.5;
    const cy = size * 0.5;
    const radius = size * 0.5 - 2;
    const rimPinR = radius - 8;
    const speedKmh = Math.hypot(this.vx, this.vz) * 3.6;
    const viewRangeM = computeMinimapViewRangeM(speedKmh, this.heat);
    const pxPerM = radius / viewRangeM;

    const toLocal = (wx: number, wz: number) =>
      worldToMinimapLocal(wx, wz, this.px, this.pz, this.h, pxPerM, cx, cy);

    const drawPinIcon = (
      wx: number,
      wz: number,
      pinWhenOut: boolean,
      drawFn: (sx: number, sy: number, clamped: boolean, angleRad: number) => void,
    ) => {
      const p = toLocal(wx, wz);
      if (p.distPx <= rimPinR) {
        drawFn(p.x, p.y, false, 0);
      } else if (pinWhenOut) {
        const pinned = pinToMinimapRim(p.x, p.y, cx, cy, rimPinR);
        drawFn(pinned.x, pinned.y, true, pinned.angleRad);
      }
    };

    // 1. Circular Clip & Pre-rendered Static City Layer (rotated & aligned to 3D heading)
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = '#070a11';
    ctx.fillRect(0, 0, size, size);

    const staticTile = getStaticCityMapCanvas(1);
    const drawSpanPx = MAP_WORLD_SPAN * pxPerM;
    const playerU = (this.px + HALF_WORLD) / MAP_WORLD_SPAN;
    const playerV = (HALF_WORLD - this.pz) / MAP_WORLD_SPAN;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.h);
    ctx.scale(-1, 1);
    ctx.drawImage(
      staticTile,
      -playerU * drawSpanPx,
      -playerV * drawSpanPx,
      drawSpanPx,
      drawSpanPx,
    );
    ctx.restore();

    // Subtle dark vignette at radar outer edge for legibility over bright day sky/road scenes
    const vig = ctx.createRadialGradient(cx, cy, radius * 0.52, cx, cy, radius);
    vig.addColorStop(0, 'rgba(6, 9, 15, 0)');
    vig.addColorStop(1, 'rgba(6, 9, 15, 0.52)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, size, size);

    // 2. Active Race Route & Checkpoints
    if (this.race) {
      const wps = this.race.W;
      const startIdx = Math.max(0, this.race.i);
      if (startIdx < wps.length) {
        if (this.race.ty === 'drift') {
          let prevLp = { x: cx, y: cy };
          for (let q = startIdx; q < wps.length; q++) {
            const lp = toLocal(wps[q][0], wps[q][1]);
            const isZone = Boolean(this.race.driftSections[q]);
            ctx.save();
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(prevLp.x, prevLp.y);
            ctx.lineTo(lp.x, lp.y);
            ctx.strokeStyle = isZone ? 'rgba(56, 189, 248, 0.35)' : 'rgba(255, 192, 92, 0.28)';
            ctx.lineWidth = isZone ? 6.5 : 5.0;
            ctx.stroke();
            ctx.strokeStyle = isZone ? '#38bdf8' : '#ffd08a';
            ctx.lineWidth = isZone ? 2.8 : 2.0;
            ctx.stroke();
            ctx.restore();
            prevLp = lp;
          }
        } else {
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          for (let q = startIdx; q < wps.length; q++) {
            const lp = toLocal(wps[q][0], wps[q][1]);
            ctx.lineTo(lp.x, lp.y);
          }
          ctx.strokeStyle = 'rgba(255, 192, 92, 0.28)';
          ctx.lineWidth = 5.5;
          ctx.stroke();
          ctx.strokeStyle = '#ffd08a';
          ctx.lineWidth = 2.2;
          ctx.stroke();
          ctx.restore();
        }

        // Next checkpoint (rim-pinned if outside range)
        const nextWp = wps[startIdx];
        drawPinIcon(nextWp[0], nextWp[1], true, (sx, sy, clamped) => {
          ctx.fillStyle = '#ffb020';
          ctx.strokeStyle = '#090b10';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(sx, sy, clamped ? 4.2 : 4.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });
      }
      for (const v of this.race.R) {
        if (v.out) continue;
        drawPinIcon(v.x, v.z, false, (sx, sy) => {
          ctx.fillStyle = '#ff5ad1';
          ctx.beginPath();
          ctx.arc(sx, sy, 3.0, 0, Math.PI * 2);
          ctx.fill();
        });
      }
    }

    // 3. Glowing Road-Graph GPS Route (drawn in free-roam/finale or when target active)
    if (!this.race && this.gpsTarget) {
      const gpsColor = this.gpsTarget.kind === 'finale' ? '#d4af37' : '#7fe6ff';
      const gpsGlow =
        this.gpsTarget.kind === 'finale'
          ? 'rgba(212, 175, 55, 0.34)'
          : 'rgba(127, 230, 255, 0.34)';
      const pts =
        this.gpsRoutePoints && this.gpsRoutePoints.length >= 2
          ? this.gpsRoutePoints
          : ([
              [this.px, this.pz],
              [this.gpsTarget.x, this.gpsTarget.z],
            ] as Array<[number, number]>);

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      const p0 = toLocal(pts[0][0], pts[0][1]);
      ctx.moveTo(p0.x, p0.y);
      for (let k = 1; k < pts.length; k++) {
        const pk = toLocal(pts[k][0], pts[k][1]);
        ctx.lineTo(pk.x, pk.y);
      }
      ctx.strokeStyle = gpsGlow;
      ctx.lineWidth = 5.5;
      ctx.stroke();
      ctx.strokeStyle = gpsColor;
      ctx.lineWidth = 2.3;
      ctx.stroke();
      ctx.restore();

      drawPinIcon(this.gpsTarget.x, this.gpsTarget.z, true, (sx, sy, clamped) => {
        ctx.fillStyle = gpsColor;
        ctx.strokeStyle = '#090b10';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        if (clamped) {
          ctx.arc(sx, sy, 4.3, 0, Math.PI * 2);
        } else {
          ctx.moveTo(sx, sy - 5.5);
          ctx.lineTo(sx + 5, sy);
          ctx.lineTo(sx, sy + 5.5);
          ctx.lineTo(sx - 5, sy);
          ctx.closePath();
        }
        ctx.fill();
        ctx.stroke();
      });
    } else if (this.goal && !this.race && !this.gpsTarget) {
      drawPinIcon(this.goal.x, this.goal.z, true, (sx, sy) => {
        ctx.fillStyle = '#ffd08a';
        ctx.beginPath();
        ctx.arc(sx, sy, 3.8, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // 4. Nearby World Places (Safehouse, Dealership, Parts) + rim-pin nearest Safehouse during Cooldown
    const unlockedBoroughs = getEffectiveUnlockedBoroughs(
      this.save,
      this.finaleActive,
      this.save.openWorld,
    );
    let nearestSafehouse: WorldPlace | null = null;
    let nearestSafeDist = 1e9;
    for (const wp of WORLD_PLACES) {
      if (wp.boroughIndex >= unlockedBoroughs) continue;
      const d = Math.hypot(wp.x - this.px, wp.z - this.pz);
      if (wp.kind === 'safehouse' && d < nearestSafeDist) {
        nearestSafeDist = d;
        nearestSafehouse = wp;
      }
      if (d <= viewRangeM + 40) {
        const lp = toLocal(wp.x, wp.z);
        drawMapPoiIcon(ctx, wp.kind, lp.x, lp.y, 4.8);
      }
    }
    if (this.heat > 0 && this.cdActive && nearestSafehouse && nearestSafeDist > viewRangeM) {
      drawPinIcon(nearestSafehouse.x, nearestSafehouse.z, true, (sx, sy) => {
        drawMapPoiIcon(ctx, 'safehouse', sx, sy, 4.5);
      });
    }

    // 5. Repair stations within radar (plus rim-pin nearest if car integrity < 55%)
    let nearestRepair: { x: number; z: number } | null = null;
    let nearestRepDist = 1e9;
    for (const bay of getDeterministicRepairBays()) {
      const d = Math.hypot(bay.x - this.px, bay.z - this.pz);
      if (d < nearestRepDist) {
        nearestRepDist = d;
        nearestRepair = bay;
      }
      if (d <= viewRangeM + 20) {
        const lp = toLocal(bay.x, bay.z);
        drawMapPoiIcon(ctx, 'repair', lp.x, lp.y, 3.6);
      }
    }
    if (this.hp < 55 && nearestRepair && nearestRepDist > viewRangeM && !this.race) {
      drawPinIcon(nearestRepair.x, nearestRepair.z, true, (sx, sy) => {
        drawMapPoiIcon(ctx, 'repair', sx, sy, 3.8);
      });
    }

    // 6. Pursuit Features: Hiding Spots, Breakers, Roadblocks, Flashing Cops w/ Facing
    if (this.heat > 0 || this.cdActive) {
      let nearestHide: { x: number; z: number } | null = null;
      let nearestHideDist = 1e9;
      for (const hs of getDeterministicHidingSpots()) {
        const d = Math.hypot(hs.x - this.px, hs.z - this.pz);
        if (d < nearestHideDist) {
          nearestHideDist = d;
          nearestHide = hs;
        }
        if (d <= viewRangeM + 30) {
          const lp = toLocal(hs.x, hs.z);
          drawMapPoiIcon(ctx, 'hiding', lp.x, lp.y, 4.0);
        }
      }
      if (this.cdActive && nearestHide && nearestHideDist > viewRangeM) {
        drawPinIcon(nearestHide.x, nearestHide.z, true, (sx, sy) => {
          drawMapPoiIcon(ctx, 'hiding', sx, sy, 4.0);
        });
      }

      for (const brk of this.breakers.values()) {
        if (brk.dn) continue;
        drawPinIcon(brk.x, brk.z, false, (sx, sy) => {
          ctx.fillStyle = '#ff9a3c';
          ctx.beginPath();
          ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      // Active Roadblock Barricades
      for (const o of this.obstacles) {
        const lp = toLocal(o.x, o.z);
        if (lp.distPx > radius + 10) continue;
        ctx.save();
        ctx.translate(lp.x, lp.y);
        const obsAng = o.r === 0 ? 0 : Math.PI * 0.5;
        ctx.rotate(this.h - obsAng);
        ctx.fillStyle = o.k === 'r' ? '#3882ff' : '#ff2a3d';
        ctx.strokeStyle = '#ffd08a';
        ctx.lineWidth = 1;
        ctx.fillRect(-4, -2, 8, 4);
        ctx.strokeRect(-4, -2, 8, 4);
        ctx.restore();
      }
      if (this.pendingRoadblock) {
        drawPinIcon(
          this.pendingRoadblock.plan.x,
          this.pendingRoadblock.plan.z,
          true,
          (sx, sy) => {
            ctx.strokeStyle = '#ff9d3b';
            ctx.lineWidth = 1.6;
            ctx.strokeRect(sx - 4, sy - 4, 8, 8);
          },
        );
      }
    }

    // 7. Street Racer Duel / Encounter
    if (this.streetRacer) {
      const sr = this.streetRacer;
      if (
        (sr.duel.phase === 'countdown' || sr.duel.phase === 'racing') &&
        sr.duel.wps.length > 0
      ) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        for (let q = sr.duel.playerWpIdx; q < sr.duel.wps.length; q++) {
          const lp = toLocal(sr.duel.wps[q][0], sr.duel.wps[q][1]);
          ctx.lineTo(lp.x, lp.y);
        }
        ctx.strokeStyle = '#7fe6ff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      drawPinIcon(sr.x, sr.z, true, (sx, sy) => {
        drawMapPoiIcon(ctx, 'rival', sx, sy, 4.6);
      });
    }

    // 8. Debug AI overlay (if F4 Show AI Minimap enabled)
    if (this.debugOpen && this.debugShowAi) {
      for (let i = 0; i < this.beliefDebugNodeCount; i++) {
        const bn = this.beliefDebugNodes[i];
        const lp = toLocal(bn.x, bn.z);
        if (lp.distPx > radius + 12) continue;
        ctx.fillStyle = `rgba(255, 86, 40, ${(bn.score * 0.5).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(lp.x, lp.y, Math.max(3, 10 * bn.score), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 9. Police Units — Flashing Blips with Facing Direction Chevrons (pinned on rim if approaching from afar)
    const flashIdx = ((this.time * 7) | 0) % 2;
    for (const c of this.cops) {
      const copColor = this.save.reduceFlashing
        ? '#ff3b5c'
        : flashIdx === 0
          ? '#ff2a3d'
          : '#3882ff';
      const lp = toLocal(c.x, c.z);
      const pinned = lp.distPx > rimPinR ? pinToMinimapRim(lp.x, lp.y, cx, cy, rimPinR) : null;
      const px = pinned ? pinned.x : lp.x;
      const py = pinned ? pinned.y : lp.y;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(this.h - c.h);
      ctx.fillStyle = copColor;
      ctx.strokeStyle = '#090b10';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -5.2);
      ctx.lineTo(4.0, 4.2);
      ctx.lineTo(0, 2.0);
      ctx.lineTo(-4.0, 4.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore(); // end circular map clip

    // 10. Outer Crisp Circular Radar Bezel + Pursuit Cooldown/Search Arc
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    if (this.heat > 0) {
      if (this.cdActive) {
        const ratio = Math.max(0.03, Math.min(1, 1 - this.cdTimer / Math.max(1, this.cdTotal)));
        const hiddenNow = isHidingSpot(this.px, this.pz) || isInsideTunnel(this.px, this.pz, this.pLevel);
        ctx.strokeStyle = hiddenNow ? '#6fd16f' : '#7fe6ff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
        ctx.stroke();
      } else {
        const pursuitCol = this.save.reduceFlashing
          ? '#ff4d6d'
          : flashIdx === 0
            ? '#ff2a3d'
            : '#3882ff';
        ctx.strokeStyle = pursuitCol;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // 11. North ("N") Indicator orbiting smoothly on rim
    const nPos = computeMinimapNorthPos(this.h, cx, cy, radius - 4);
    ctx.save();
    ctx.fillStyle = '#090b10';
    ctx.strokeStyle = '#ff7a1a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(nPos.x, nPos.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 8.5px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', nPos.x, nPos.y + 0.5);
    ctx.restore();

    // 12. Player Center Heading Arrow (always forward-up in Heading-Up mode)
    drawPlayerHeadingArrow(ctx, cx, cy, 0, 7.2);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        if (!this.disposed) this.frameId = requestAnimationFrame(this.tick);
      });
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void): void {
    try {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (this.disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            this.frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            this.frameId = window.setTimeout(cb, 80);
          }
        };
        this.frameId = window.setTimeout(poll, 5);
        return;
      }
    } catch {
      // fallback
    }
    this.frameId = window.setTimeout(cb, 80);
  }

  private tick = (ts: number): void => {
    if (this.disposed) return;
    this.fpsFrames++;
    if (this.fpsWindowStartMs === 0) {
      this.fpsWindowStartMs = ts;
    } else {
      const elapsedMs = ts - this.fpsWindowStartMs;
      if (elapsedMs >= 500) {
        this.measuredFps = Math.round(((this.fpsFrames * 1000) / elapsedMs) * 10) / 10;
        this.fpsFrames = 0;
        this.fpsWindowStartMs = ts;
      }
    }
    const rawFrameMs = this.lastTs > 0 ? Math.min(5000, Math.max(0.1, ts - this.lastTs)) : 16.7;
    this.measuredFrameTimeMs =
      this.measuredFrameTimeMs === 0
        ? rawFrameMs
        : this.measuredFrameTimeMs * 0.85 + rawFrameMs * 0.15;
    const rawDt = Math.min(0.05, Math.max(0, (ts - (this.lastTs || ts)) / 1000));
    this.lastTs = ts;

    if (this.screen === 'playing') {
      this.updateSpeedBreaker(rawDt);
      this.acc += rawDt * this.timeScale;
      let steps = 0;
      while (this.acc >= 1 / 120 && steps < 12) {
        this.stepPhysics(1 / 120);
        this.acc -= 1 / 120;
        steps++;
      }
      if (steps >= 12) this.acc = 0;
    } else if (this.screen === 'cutscene') {
      this.stepPhysics(rawDt);
    } else if (
      this.screen === 'intro' ||
      this.screen === 'menu' ||
      this.screen === 'prologue' ||
      this.screen === 'career' ||
      this.screen === 'worldmap' ||
      this.screen === 'challenges' ||
      this.screen === 'rapsheet'
    ) {
      if (this.camFlash > 0) this.camFlash = Math.max(0, this.camFlash - rawDt * 2);
    }

    this.renderScene(rawDt);

    const bIdx = boroughAt(this.px, this.pz);
    const activeBossTheme = this.finaleActive
      ? BLACKLIST[14].captainTheme
      : this.race?.cp && this.race.cp.k >= 2
        ? BLACKLIST[this.race.cp.ri].captainTheme
        : undefined;
    this.audio.setMusicContext({
      screen: this.screen,
      boroughIndex: bIdx,
      heat: this.heat,
      inRace: !!this.race,
      finaleActive: this.finaleActive,
      bossArtist: activeBossTheme?.artist ?? null,
      bossThemeTitle: activeBossTheme?.title ?? null,
      bossBpm: activeBossTheme?.bpm ?? null,
    });
    const mStatus = this.audio.getMusicStatus();
    const mKey = `${mStatus.station}:${mStatus.title}`;
    if (mKey !== this.lastMusicKey) {
      this.lastMusicKey = mKey;
      this.musicToastT = 4.0;
    } else if (this.musicToastT > 0) {
      this.musicToastT = Math.max(0, this.musicToastT - rawDt);
    }

    const nearestCopDist = this.cops.length
      ? Math.min(...this.cops.map((c) => Math.hypot(c.x - this.px, c.z - this.pz)))
      : 1e9;
    const sp = Math.hypot(this.vx, this.vz);
    const fx = Math.sin(this.h);
    const fz = Math.cos(this.h);
    const dragRpm =
      this.race && this.race.ty === 'drag' && this.race.s === 'go'
        ? computeDragAccelFactor(this.vx * fx + this.vz * fz, this.dragGear, this.shiftBoost).rpmRatio
        : null;

    const inTun = isInsideTunnel(this.px, this.pz, this.pLevel);
    const garageRevHeld =
      this.screen === 'garage' && !!(this.isActionHeld('throttle') || this.touchGas);
    if (this.screen === 'garage') {
      this.audio.setGarageRev(garageRevHeld, rawDt);
    }
    this.audio.update({
      playing: this.screen === 'playing',
      garageRevving: garageRevHeld,
      speedRatio: sp / this.MV,
      rpmRatio: this.currentRpmRatio,
      gear: this.currentGear,
      throttle: this.gasHeld,
      boost: this.bo,
      drifting: this.dr,
      slipIntensity: this.slipIntensity,
      nearestCopDist,
      shake: this.shake,
      time: this.time,
      dragRpmRatio: dragRpm,
      heat: this.heat,
      inTunnel: inTun,
      useWavetable: this.save.qualityPreset !== 'low',
    });

    // Nearest-6 AI spatial Doppler voices (zero per-frame heap allocations)
    if (this.screen === 'playing') {
      let slotCount = 0;
      const insertSlot = (
        x: number,
        z: number,
        vx: number,
        vz: number,
        speed: number,
        engineType: EngineSoundType,
      ): void => {
        const dx = x - this.px;
        const dz = z - this.pz;
        const distSq = dx * dx + dz * dz;
        if (distSq > 9025) return; // >95m cull
        let pos = slotCount < 6 ? slotCount : -1;
        if (pos === -1) {
          if (distSq >= this.trafficAudioScratch[5].distSq) return;
          pos = 5;
        } else {
          slotCount++;
        }
        while (pos > 0 && distSq < this.trafficAudioScratch[pos - 1].distSq) {
          const cur = this.trafficAudioScratch[pos];
          const prev = this.trafficAudioScratch[pos - 1];
          cur.x = prev.x;
          cur.z = prev.z;
          cur.vx = prev.vx;
          cur.vz = prev.vz;
          cur.speed = prev.speed;
          cur.engineType = prev.engineType;
          cur.distSq = prev.distSq;
          pos--;
        }
        const dst = this.trafficAudioScratch[pos];
        dst.x = x;
        dst.z = z;
        dst.vx = vx;
        dst.vz = vz;
        dst.speed = speed;
        dst.engineType = engineType;
        dst.distSq = distSq;
      };

      const activeLim = this.getActiveTrafficLimit();
      for (let i = 0; i < activeLim; i++) {
        const c = this.traffic[i];
        insertSlot(
          c.x,
          c.z,
          c.ax === 1 ? c.dir * c.v : 0,
          c.ax === 0 ? c.dir * c.v : 0,
          c.v,
          c.engineType,
        );
      }
      for (let i = 0; i < this.cops.length; i++) {
        const c = this.cops[i];
        insertSlot(c.x, c.z, Math.sin(c.h) * c.v, Math.cos(c.h) * c.v, c.v, c.engineType);
      }
      this.audio.updateTrafficAudio(
        this.px,
        this.pz,
        this.vx,
        this.vz,
        this.h,
        this.trafficAudioScratch,
        slotCount,
        true,
      );
    } else {
      this.audio.updateTrafficAudio(
        this.px,
        this.pz,
        0,
        0,
        this.h,
        this.trafficAudioScratch,
        0,
        false,
      );
    }

    if (ts - this.lastHudEmit >= 66) {
      this.lastHudEmit = ts;
      this.emitSnapshot(false);
    }

    this.scheduleNextFrame();
  };

  private emitSnapshot(force: boolean): void {
    if (!force && this.disposed) return;
    const sp = Math.hypot(this.vx, this.vz);
    const fx = Math.sin(this.h);
    const fz = Math.cos(this.h);
    const vf = this.vx * fx + this.vz * fz;

    let nearestDist: number | null = null;
    let nearestDir = '';
    if (this.cops.length > 0) {
      let bestD = 1e9;
      let bestCop: CopUnit | null = null;
      for (const c of this.cops) {
        const d = Math.hypot(c.x - this.px, c.z - this.pz);
        if (d < bestD) {
          bestD = d;
          bestCop = c;
        }
      }
      if (bestCop) {
        nearestDist = Math.round(bestD);
        const ang = angleDiff(Math.atan2(bestCop.x - this.px, bestCop.z - this.pz), this.h);
        nearestDir = Math.abs(ang) < 0.8 ? 'ahead' : Math.abs(ang) > 2.3 ? 'behind' : ang > 0 ? 'left' : 'right';
      }
    }

    const nonRhinoCount = this.cops.filter((c) => !c.rh).length;
    const dragRpmRatio =
      this.race && this.race.ty === 'drag'
        ? computeDragAccelFactor(vf, this.dragGear, this.shiftBoost).rpmRatio
        : 0;
    const bIdx = boroughAt(this.px, this.pz);
    const unlockedBoroughs = getEffectiveUnlockedBoroughs(
      this.save,
      this.finaleActive,
      this.save.openWorld,
    );
    const gpsSnap: GpsTarget | null = this.gpsTarget
      ? {
          ...this.gpsTarget,
          dist: Math.round(Math.hypot(this.gpsTarget.x - this.px, this.gpsTarget.z - this.pz)),
        }
      : null;

    this.onSnapshot({
      screen: this.screen,
      shopMode: this.shopMode,
      introStage: this.introStage,
      introSubtitle: this.introSubtitle,
      prologueIndex: this.prologueIndex,
      cutscene: this.cutscene ? { ...this.cutscene } : null,
      cash: Math.floor(this.save.cash),
      heat: this.heat,
      carHeat: this.save.hs[this.save.sel] | 0,
      speedKmh: Math.round(sp * 3.6),
      nitroRatio: this.nit / this.NM,
      hp: this.hp,
      speedBreakerRatio: this.sbMeter,
      speedBreakerActive: this.sbActive,
      bustRatio: Math.min(1, this.bust),
      cooldownActive: this.cdActive,
      cooldownSec: Math.max(0, Math.ceil(this.cdTimer)),
      cooldownRatio: Math.max(0, Math.min(1, 1 - this.cdTimer / Math.max(1, this.cdTotal))),
      isHidden: isHidingSpot(this.px, this.pz) || isInsideTunnel(this.px, this.pz, this.pLevel),
      copsCount: this.cops.length,
      nearestCopDist: nearestDist,
      nearestCopDir: nearestDir,
      bounty: this.bounty,
      costToState: this.costToState,
      backupSec: this.backupWaveTimer > 0 && nonRhinoCount <= 1 ? Math.ceil(this.backupWaveTimer) : null,
      milestoneText: this.milestone && !this.milestone.done ? this.milestone.label : null,
      policeRadioText: this.audio.getActiveRadioChatter(),
      checkpointDist:
        this.goal && !this.race && !this.gpsTarget
          ? Math.round(Math.hypot(this.goal.x - this.px, this.goal.z - this.pz))
          : null,
      district: districtNameAt(this.px, this.pz),
      boroughIndex: bIdx,
      boroughName: BOROUGHS[bIdx].name,
      unlockedBoroughs,
      roadLevel: this.pLevel,
      inTunnel: isInsideTunnel(this.px, this.pz, this.pLevel),
      raceActive: !!this.race,
      raceType: this.race?.ty ?? null,
      activeRouteName: this.race?.routeName ?? null,
      activeRouteLengthKm: this.race?.routeLengthKm ?? null,
      activeChallengeId: this.race?.ch?.id ?? null,
      finaleActive: this.finaleActive,
      finaleDist: this.finaleActive
        ? Math.round(Math.hypot(FINAL_TOWER_POS.x - this.px, FINAL_TOWER_POS.z - this.pz))
        : null,
      raceStatusText: this.formatRaceStatus(),
      gear: this.currentGear,
      rpmRatio: this.currentRpmRatio,
      drafting: this.drafting,
      driftScore: this.driftScore,
      driftChain: this.driftChain,
      driftEventScore: this.race?.ty === 'drift' ? this.race.driftBankedScore + this.driftScore : 0,
      driftInSection: this.race?.ty === 'drift' ? Boolean(this.race.driftSections[this.race.i]) : false,
      driftGoldTarget: this.race?.ty === 'drift' ? this.race.driftTargets.gold : 0,
      driftSilverTarget: this.race?.ty === 'drift' ? this.race.driftTargets.silver : 0,
      driftBronzeTarget: this.race?.ty === 'drift' ? this.race.driftTargets.bronze : 0,
      tireBlown: this.tireBlown,
      dragGear: this.dragGear,
      dragRpmRatio,
      dragShiftBoost: this.shiftBoost > 0,
      dragLane: this.dragLane,
      dragRedlineRatio:
        this.race?.ty === 'drag'
          ? Math.min(1, this.dragRedlineTime / DRAG_BLOWUP_LIMIT_SEC)
          : 0,
      laps: this.laps,
      difficulty: this.difficulty,
      catchUp: this.catchUp,
      muted: this.audio.muted,
      radioMuted: this.audio.radioMuted,
      music: this.audio.getMusicStatus(),
      myMusic: this.audio.getMyMusicSnapshot(),
      gpsTarget: gpsSnap,
      gpsRoutePoints: this.gpsRoutePoints,
      gpsRouteDistM: this.gpsRouteDistM,
      activeRaceMap: this.race
        ? {
            waypoints: this.race.W,
            currentIdx: this.race.i,
            lap: this.race.n + 1,
            totalLaps: this.race.laps,
          }
        : null,
      racerPos: this.streetRacer
        ? { x: Math.round(this.streetRacer.x), z: Math.round(this.streetRacer.z), name: this.streetRacer.name }
        : null,
      nearbyPlace: this.nearbyPlace,
      nearbyLandmark: getLandmarkAt(this.px, this.pz),
      gaugeStyle: getCarBuild(this.save).visuals.gaugeStyle,
      playerX: Math.round(this.px),
      playerZ: Math.round(this.pz),
      playerHeading: this.h,
      gamepad: this.gpStatus,
      markerPicker: this.markerPicker
        ? {
            ...this.markerPicker,
            cards: this.markerPicker.cards.map((c) => ({ ...c })),
          }
        : null,
      toast: this.toast ? { text: this.toast.text, color: this.toast.color } : null,
      feedText: this.feedText ? { text: this.feedText.text, color: this.feedText.color } : null,
      toastQueue: this.toastQueue.map((t) => ({ text: t.text, color: t.color })),
      musicBarVisible: this.musicToastT > 0 || this.heat > 0,
      raceResult: this.raceResult ? { ...this.raceResult } : null,
      arrest: this.arrestSnap ? { ...this.arrestSnap } : null,
      dustOpacity: Math.min(0.75, this.dust * 0.5),
      flashOpacity: this.save.reduceFlashing ? 0 : Math.max(0, this.camFlash),
      sirenAlpha: this.save.reduceFlashing
        ? 0
        : this.arrestSnap
          ? 0.45
          : this.cops.length > 0
            ? Math.max(0, this.bust - 0.2) * 0.6
            : 0,
      sirenPhase: ((this.time * 6) | 0) % 2,
      clockHour: this.dayNight.clockHour,
      clockLabel: this.dayNight.clockLabel,
      nightFactor: this.dayNight.nightFactor,
      sunsetTintAlpha: this.dayNight.sunsetTintAlpha,
      moonPhaseName: this.dayNight.moonPhaseName,
      headlightsOn: this.dayNight.vehicleLightsOn || isInsideTunnel(this.px, this.pz, this.pLevel) || this.highBeamsOn,
      highBeamsOn: this.highBeamsOn,
      hudVisible: this.hudVisible,
      hudSecondaryFaded:
        this.save.hudAutoFade &&
        this.screen === 'playing' &&
        !this.race &&
        this.heat === 0 &&
        this.time - this.lastHudInputSec > 3.0,
      cameraView: this.settings.cameraView,
      cameraLabel: CAMERA_VIEW_LABELS[this.settings.cameraView],
      lookingBack: this.lookBackHeld,
      mirrorVisible: this.mirrorVisible,
      mirrorRect: this.mirrorVisible ? { ...this.mirrorRect } : null,
      transmission: this.settings.transmission,
      shiftHint: this.shiftHint,
      revLimiterActive: this.revLimiterActive,
      photoMode:
        this.screen === 'photomode'
          ? {
              fov: Math.round(this.photoFov),
              clockHour: this.photoClockHour,
              clockLabel: this.dayNight.clockLabel,
              filterPreset: this.photoFilterPreset,
              vignette: this.photoVignette,
              saturation: this.photoSaturation,
              contrast: this.photoContrast,
              warmth: this.photoWarmth,
              lastSavedFilename: this.photoLastSaved,
            }
          : null,
      racerEncounter: this.streetRacer
        ? {
            active: true,
            name: this.streetRacer.name,
            carName: this.streetRacer.carName,
            challengePending:
              this.streetRacer.duel.phase === 'cruising' &&
              (this.streetRacer.challengeWindow > 0 ||
                Math.hypot(this.streetRacer.x - this.px, this.streetRacer.z - this.pz) <= 75),
            countdownSec:
              this.streetRacer.duel.phase === 'countdown'
                ? Math.max(1, Math.ceil(this.streetRacer.duel.countdownSec))
                : 0,
            raceActive: this.streetRacer.duel.phase === 'racing',
            dist: Math.round(Math.hypot(this.streetRacer.x - this.px, this.streetRacer.z - this.pz)),
            timeLeft: Math.ceil(
              this.streetRacer.duel.phase === 'racing'
                ? Math.max(0, 180 - this.streetRacer.duel.raceElapsed)
                : this.streetRacer.duel.phase === 'countdown'
                  ? this.streetRacer.duel.countdownSec
                  : this.streetRacer.challengeWindow,
            ),
          }
        : null,
      debug: this.buildDebugTelemetry(),
      settings: { ...this.settings },
      save: this.save,
    });
  }

  private buildDebugTelemetry() {
    const activeDynamicLights =
      2 +
      this.streetLamps.activePointLightCount +
      (this.playerSpotLight.intensity > 0 ? 1 : 0) +
      (this.policeStrobeLight.intensity > 0 ? 1 : 0);
    const activeTrafficLimit = this.getActiveTrafficLimit();
    const playerCar = CARS[this.save.sel] ?? CARS[0];
    const playerUd = this.playerMesh.userData as CarMeshUserData;
    const playerLod0Tris = playerUd.lodTris?.[0] ?? 0;

    let windowsLitPct = 0;
    const uNightWin = this.buildingAssets.windowUniforms.uNightFactor.value;
    if (uNightWin > 0.04) {
      const avgStagger = Math.max(0, Math.min(1, (uNightWin - 0.18) / 0.56));
      windowsLitPct = Math.round(55 * avgStagger);
    }

    let nearestSignal = 'none';
    if (this.debugOpen) {
      const bi = Math.round(this.px / BLOCK_SIZE);
      const bj = Math.round(this.pz / BLOCK_SIZE);
      let bestDist = 1e9;
      for (let a = -2; a <= 2; a++) {
        for (let b = -2; b <= 2; b++) {
          const gi = bi + a;
          const gj = bj + b;
          const ns = getTrafficSignalAt(gi, gj, this.time, 0);
          if (ns === 'none') continue;
          const ew = getTrafficSignalAt(gi, gj, this.time, 1);
          const d = Math.hypot(gi * BLOCK_SIZE - this.px, gj * BLOCK_SIZE - this.pz);
          if (d < bestDist) {
            bestDist = d;
            nearestSignal = `(${gi},${gj}) NS:${ns} EW:${ew} (${Math.round(d)}m)`;
          }
        }
      }
    }

    const aliveModelSet = new Set<string>();
    aliveModelSet.add(playerCar.name);
    let civSignalling = 0;
    let civYielding = 0;
    let civEvading = 0;
    let civHonking = 0;
    let civOvertaking = 0;
    const policeRoles: string[] = [];
    let policeAggSum = 0;

    if (this.debugOpen) {
      for (let i = 0; i < activeTrafficLimit; i++) {
        const c = this.traffic[i];
        const ud = c.m.userData as CarMeshUserData;
        if (c.m.visible || (ud.currentLod !== undefined && ud.currentLod >= 0)) {
          const spec = CIVILIAN_SPECS[c.civIdx];
          if (spec) aliveModelSet.add(spec.label);
        }
        if (c.turnInd !== 0 || c.turnActive || c.uturnActive) civSignalling++;
        if (c.isYielding) civYielding++;
        if (c.evadeT > 0 || c.wrongWayCd > 0) civEvading++;
        if (c.honkT > 0) civHonking++;
        if (c.overtakeT > 0) civOvertaking++;
      }
      if (this.patrolCops.some((pc) => pc.m.visible || (pc.m.userData as CarMeshUserData).currentLod === 2)) {
        aliveModelSet.add(COP_VARIANT_SPECS.civic.label);
      }
      if (this.streetRacer) aliveModelSet.add(this.streetRacer.carName);
      for (const c of this.cops) {
        aliveModelSet.add(COP_VARIANT_SPECS[c.variant]?.label ?? c.variant);
        policeRoles.push(c.variant);
        policeAggSum += c.aggression;
      }
    }

    const beliefSummary = this.debugOpen ? this.beliefMap.getSummary() : { hotCells: 0, maxScore: 0 };
    const rpmRatio =
      this.race?.ty === 'drag' && this.race.s === 'go'
        ? computeDragAccelFactor(Math.hypot(this.vx, this.vz), this.dragGear, this.shiftBoost).rpmRatio
        : this.currentRpmRatio;

    return {
      open: this.debugOpen,
      fps: this.measuredFps,
      frameTimeMs: Math.round(this.measuredFrameTimeMs * 100) / 100,
      renderTimeMs: Math.round(this.measuredRenderTimeMs * 100) / 100,
      postFxEnabled: this.postFx ? this.postFx.isActive() : false,
      activeAaMode: this.postFx ? this.postFx.getResolvedAaMode() : 'none',
      renderScale: this.settings.renderScale,
      shadowMapSize: this.activeShadowMapSize,
      exposure: this.settings.exposure,
      assetsLoaded: this.loadedAssetIds,
      assetsFailed: this.failedAssetIds,
      timeScaleClock: this.debugTimeScaleClock,
      showAiDebug: this.debugShowAi,
      showLampAudit: this.debugShowLampAudit,
      lampGapCount: this.streetLamps.gapAuditCount,
      activeDynamicLights,
      activeTrafficCount: activeTrafficLimit,
      activeVehicleTris: this.activeVehicleTris,
      selectedSoundTest: this.debugSoundTest,
      garagePreviewBody: this.debugGarageBody,
      carSheet:
        this.screen === 'garage'
          ? ((): CarSheetDebugState => {
              const entry = this.carSheetActive
                ? (CAR_SHEET_ENTRIES[this.carSheetIndex] ?? CAR_SHEET_ENTRIES[0])
                : (CAR_SHEET_ENTRIES[this.save.sel] ?? CAR_SHEET_ENTRIES[0]);
              const spec =
                playerUd.shapeSpec ??
                resolveCarShapeSpec(entry.carId, entry.silhouette, entry.copVariant, entry.bodyScale);
              const mb = playerUd.measuredBounds;
              return {
                active: this.carSheetActive,
                index: this.carSheetActive ? this.carSheetIndex : this.save.sel,
                total: CAR_SHEET_ENTRIES.length,
                carId: entry.carId,
                label: entry.label,
                category: entry.category,
                silhouette: entry.silhouette,
                camPreset: this.carSheetCamPreset,
                table: {
                  length: spec.dim.length,
                  width: spec.dim.width,
                  height: spec.dim.height,
                  wheelbase: spec.dim.wheelbase,
                  frontOverhang: spec.dim.frontOverhang,
                  rearOverhang: spec.dim.rearOverhang,
                  track: spec.dim.track,
                  rideHeight: spec.dim.rideHeight,
                  wheelRadius: spec.dim.wheelRadius,
                  rimRadius: spec.dim.rimRadius,
                  tireWidth: spec.dim.tireWidth,
                  tireProfilePct: spec.dim.tireProfilePct,
                },
                measured: mb
                  ? {
                      length: mb.length,
                      width: mb.width,
                      height: mb.height,
                      lengthDeltaPct:
                        (Math.abs(mb.length - spec.dim.length) / Math.max(0.1, spec.dim.length)) * 100,
                      widthDeltaPct:
                        (Math.abs(mb.width - spec.dim.width) / Math.max(0.1, spec.dim.width)) * 100,
                      heightDeltaPct:
                        (Math.abs(mb.height - spec.dim.height) / Math.max(0.1, spec.dim.height)) * 100,
                      maxDeltaPct: mb.maxDeltaPct,
                    }
                  : null,
              };
            })()
          : null,
      proof: {
        clockHour: Math.round(this.dayNight.clockHour * 100) / 100,
        nightFactor: Math.round(this.dayNight.nightFactor * 100) / 100,
        moonPhaseName: this.dayNight.moonPhaseName,
        moonLitFraction: Math.round(getMoonIllumination(this.save.moonPhaseIdx) * 100) / 100,
        sunsetTintStrength: this.save.sunsetTintStrength,
        sunsetTintAlpha: Math.round(this.dayNight.sunsetTintAlpha * 1000) / 1000,
        windowsLitPct,
        activeStreetLamps: this.streetLamps.activeLampCount,
        activeLampPointLights: this.streetLamps.activePointLightCount,
        bridgeLampCount: this.streetLamps.bridgeLampCount,
        parkLampCount: this.streetLamps.parkLampCount,
        skywayLampCount: this.streetLamps.skywayLampCount,
        spotPitchSummary: `${this.highBeamsOn ? 'HI 55m/-0.5°' : 'LO 34m/-1.2°'} (car ${(this.pPitch * 57.3).toFixed(1)}°)`,
        activeDynamicLights,
        nearestSignal,
        aliveVehicleModels: Array.from(aliveModelSet),
        playerLod0Tris,
        headlightsForward: playerUd.headlightsForward !== false,
        playerBadgeCount: playerUd.badgeCount ?? 0,
        hasSculptedHull: Boolean(playerUd.hasSculptedHull),
        playerEngineProfile: playerCar.engineType,
        playerRpm: Math.round(900 + rpmRatio * 7100),
        civSignalling,
        civYielding,
        civEvading,
        civHonking,
        civOvertaking,
        civAiMsAvg: Math.round(this.civAiMsAvg * 100) / 100,
        civAiMsMax: Math.round(this.civAiMsMax * 100) / 100,
        policeRoles,
        policeAvgAggression:
          this.cops.length > 0 ? Math.round((policeAggSum / this.cops.length) * 100) / 100 : 0,
        beliefHotCells: beliefSummary.hotCells,
        beliefMaxScore: Math.round(beliefSummary.maxScore * 100) / 100,
        lastRoadblockPos: this.lastRoadblockPos,
        racerSpawnRolls: [...this.racerSpawnRolls],
        hudAlpha: this.save.hudOpacity,
        pauseButtonCount: 6,
        carsSelectable: CARS.reduce(
          (acc, _c, idx) => acc + (isCarSelectable(this.save, idx, this.save.openGarage) ? 1 : 0),
          0,
        ),
        totalCars: CARS.length,
        boroughsOpen: getEffectiveUnlockedBoroughs(this.save, this.finaleActive, this.save.openWorld),
        renderCalls: this.lastRenderCalls,
        renderTris: this.lastRenderTris,
        worldRenderCalls: Math.max(0, this.lastRenderCalls - this.lastVehicleRenderCalls),
        worldRenderTris: Math.max(0, this.lastRenderTris - this.lastVehicleRenderTris),
        vehicleRenderCalls: this.lastVehicleRenderCalls,
        vehicleRenderTris: this.lastVehicleRenderTris,
        vehLod0AvgCalls: Math.round(this.lastVehLod0Avg * 10) / 10,
        vehLod1AvgCalls: Math.round(this.lastVehLod1Avg * 10) / 10,
        vehLod2AvgCalls: Math.round(this.lastVehLod2Avg * 100) / 100,
        vehLod0Count: this.lastVehLod0Count,
        vehLod1Count: this.lastVehLod1Count,
        vehLod2Count: this.lastVehLod2Count,
        curbSidewalkCalls: this.cityWorld.getCurbSidewalkStats().calls,
        curbSidewalkTris: this.cityWorld.getCurbSidewalkStats().tris,
        streetPropsCalls: this.cityWorld.getStreetPropsStats().calls,
        streetPropsTris: this.cityWorld.getStreetPropsStats().tris,
        musicSummary: (() => {
          const mm = this.audio.getMyMusicSnapshot();
          const m = this.audio.getMusicStatus();
          const srcLabel =
            this.save.musicSource === 'off'
              ? 'off'
              : this.save.musicSource === 'my_music'
                ? `my_music(${mm.storageMode})`
                : 'synth';
          const trackLabel = mm.currentTitle && this.save.musicSource === 'my_music'
            ? `${mm.currentTitle} - ${mm.currentArtist ?? 'Unknown'}`
            : m.title;
          return `${srcLabel}, ${trackLabel}, queue ${mm.queueRemaining}, failed ${mm.failedCount}`;
        })(),
      },
    };
  }

  public dispose(): void {
    this.disposed = true;
    this.clearIntroTimers();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.unbindEvents();
    this.distantVehicles.dispose();
    this.cityWorld.dispose();
    this.ground.geometry.dispose();
    this.groundMats.standardMat.map?.dispose();
    this.groundMats.standardMat.normalMap?.dispose();
    this.groundMats.standardMat.roughnessMap?.dispose();
    this.groundMats.standardMat.dispose();
    this.groundMats.lowMat.dispose();
    this.audio.dispose();
    this.cockpitRig.dispose();
    this.postFx.dispose();
    this.assetPipeline.dispose();
    if (this.envRenderTarget) this.envRenderTarget.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
