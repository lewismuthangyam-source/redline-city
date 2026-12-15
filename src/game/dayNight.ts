import { MOON_PHASE_NAMES, TUNING } from './constants';

export interface DayNightState {
  clockHour: number;
  clockLabel: string;
  nightFactor: number; // 0 = bright day, 1 = deep night
  sunsetBell: number; // 0..1 peaking at sunrise/sunset
  sunsetTintAlpha: number;
  skyTopHex: number;
  skyHorizonHex: number;
  fogHex: number;
  fogNear: number;
  fogFar: number;
  ambientSkyHex: number;
  ambientGroundHex: number;
  ambientIntensity: number;
  shadowLightHex: number;
  shadowLightIntensity: number;
  isMoonActive: boolean;
  sunDir: [number, number, number];
  moonDir: [number, number, number];
  sunElevation: number;
  starAlpha: number;
  windowGlow: number;
  streetLampGlow: number;
  vehicleLightsOn: boolean;
  envIntensity: number;
  exposure: number;
  moonPhaseIdx: number;
  moonPhaseName: string;
}

interface SkyKeyframe {
  hour: number;
  skyTop: [number, number, number];
  skyHorizon: [number, number, number];
  fog: [number, number, number];
  fogNear: number;
  fogFar: number;
  ambSky: [number, number, number];
  ambGround: [number, number, number];
  ambInt: number;
  sunCol: [number, number, number];
  sunInt: number;
  night: number;
  sunset: number;
  exposure: number;
}

const KEYFRAMES: readonly SkyKeyframe[] = [
  {
    hour: 0.0, // Midnight
    skyTop: [0.025, 0.035, 0.075],
    skyHorizon: [0.055, 0.07, 0.13],
    fog: [0.045, 0.055, 0.1],
    fogNear: 75,
    fogFar: 520,
    ambSky: [0.24, 0.31, 0.48],
    ambGround: [0.11, 0.12, 0.17],
    ambInt: 0.58,
    sunCol: [0.3, 0.4, 0.6],
    sunInt: 0.0,
    night: 1.0,
    sunset: 0.0,
    exposure: 0.94,
  },
  {
    hour: 4.75, // Pre-Dawn
    skyTop: [0.04, 0.055, 0.12],
    skyHorizon: [0.16, 0.14, 0.24],
    fog: [0.12, 0.11, 0.18],
    fogNear: 80,
    fogFar: 540,
    ambSky: [0.27, 0.31, 0.46],
    ambGround: [0.11, 0.11, 0.16],
    ambInt: 0.56,
    sunCol: [0.65, 0.45, 0.55],
    sunInt: 0.12,
    night: 0.88,
    sunset: 0.35,
    exposure: 0.93,
  },
  {
    hour: 6.25, // Sunrise
    skyTop: [0.18, 0.26, 0.46],
    skyHorizon: [0.92, 0.52, 0.31],
    fog: [0.74, 0.46, 0.34],
    fogNear: 95,
    fogFar: 600,
    ambSky: [0.68, 0.54, 0.58],
    ambGround: [0.24, 0.18, 0.14],
    ambInt: 0.58,
    sunCol: [1.0, 0.62, 0.38],
    sunInt: 0.78,
    night: 0.22,
    sunset: 0.88,
    exposure: 0.94,
  },
  {
    hour: 8.5, // Morning
    skyTop: [0.22, 0.46, 0.78],
    skyHorizon: [0.66, 0.78, 0.9],
    fog: [0.64, 0.73, 0.82],
    fogNear: 120,
    fogFar: 700,
    ambSky: [0.76, 0.84, 0.96],
    ambGround: [0.28, 0.25, 0.2],
    ambInt: 0.72,
    sunCol: [1.0, 0.93, 0.82],
    sunInt: 1.08,
    night: 0.0,
    sunset: 0.08,
    exposure: 0.98,
  },
  {
    hour: 12.5, // High Noon
    skyTop: [0.16, 0.45, 0.84],
    skyHorizon: [0.64, 0.8, 0.95],
    fog: [0.68, 0.78, 0.88],
    fogNear: 140,
    fogFar: 740,
    ambSky: [0.84, 0.9, 1.0],
    ambGround: [0.34, 0.3, 0.24],
    ambInt: 0.8,
    sunCol: [1.0, 0.97, 0.9],
    sunInt: 1.24,
    night: 0.0,
    sunset: 0.0,
    exposure: 1.0,
  },
  {
    hour: 15.5, // Afternoon (NFS MW amber warmth creeping in)
    skyTop: [0.19, 0.37, 0.62],
    skyHorizon: [0.78, 0.68, 0.54],
    fog: [0.74, 0.63, 0.48],
    fogNear: 115,
    fogFar: 670,
    ambSky: [0.76, 0.78, 0.86],
    ambGround: [0.3, 0.24, 0.18],
    ambInt: 0.68,
    sunCol: [1.0, 0.86, 0.64],
    sunInt: 1.1,
    night: 0.0,
    sunset: 0.3,
    exposure: 0.96,
  },
  {
    hour: 18.25, // Golden Sunset
    skyTop: [0.16, 0.21, 0.36],
    skyHorizon: [0.88, 0.49, 0.22],
    fog: [0.72, 0.46, 0.27],
    fogNear: 90,
    fogFar: 610,
    ambSky: [0.66, 0.54, 0.56],
    ambGround: [0.24, 0.17, 0.13],
    ambInt: 0.58,
    sunCol: [1.0, 0.62, 0.32],
    sunInt: 0.88,
    night: 0.32,
    sunset: 1.0,
    exposure: 0.94,
  },
  {
    hour: 19.5, // Deep Dusk
    skyTop: [0.06, 0.08, 0.18],
    skyHorizon: [0.34, 0.19, 0.26],
    fog: [0.19, 0.14, 0.2],
    fogNear: 82,
    fogFar: 550,
    ambSky: [0.32, 0.31, 0.48],
    ambGround: [0.12, 0.11, 0.15],
    ambInt: 0.56,
    sunCol: [0.85, 0.44, 0.36],
    sunInt: 0.22,
    night: 0.82,
    sunset: 0.45,
    exposure: 0.93,
  },
  {
    hour: 21.0, // Full Night
    skyTop: [0.025, 0.035, 0.075],
    skyHorizon: [0.055, 0.07, 0.13],
    fog: [0.045, 0.055, 0.1],
    fogNear: 75,
    fogFar: 520,
    ambSky: [0.24, 0.31, 0.48],
    ambGround: [0.11, 0.12, 0.17],
    ambInt: 0.58,
    sunCol: [0.3, 0.4, 0.6],
    sunInt: 0.0,
    night: 1.0,
    sunset: 0.0,
    exposure: 0.94,
  },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function rgbToHex(r: number, g: number, b: number): number {
  const ir = Math.max(0, Math.min(255, Math.round(r * 255)));
  const ig = Math.max(0, Math.min(255, Math.round(g * 255)));
  const ib = Math.max(0, Math.min(255, Math.round(b * 255)));
  return (ir << 16) | (ig << 8) | ib;
}

function lerpRgbHex(a: [number, number, number], b: [number, number, number], t: number): number {
  return rgbToHex(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));
}

export function normalizeClockHour(hour: number): number {
  if (!Number.isFinite(hour)) return TUNING.startHour;
  const mod = hour % 24;
  return mod < 0 ? mod + 24 : mod;
}

export function formatClockHour(hour: number): string {
  const hNorm = normalizeClockHour(hour);
  const wholeH = Math.floor(hNorm);
  const mins = Math.floor((hNorm - wholeH) * 60);
  const ampm = wholeH >= 12 ? 'PM' : 'AM';
  const h12 = wholeH % 12 === 0 ? 12 : wholeH % 12;
  return `${h12}:${String(mins).padStart(2, '0')} ${ampm}`;
}

export function getMoonIllumination(phaseIdx: number): number {
  // 0: New (0.05), 4: Full (1.0), 1..3 waxing, 5..7 waning
  const idx = ((Math.round(phaseIdx) % 8) + 8) % 8;
  return 0.1 + 0.9 * Math.sin((idx / 8) * Math.PI);
}

export function evaluateDayNightState(
  rawHour: number,
  sunsetTintStrength: number = TUNING.sunsetTintStrength,
  moonPhaseIdx = 4,
  moonBrightness = 1.0,
): DayNightState {
  const h = normalizeClockHour(rawHour);

  let k0 = KEYFRAMES[KEYFRAMES.length - 1];
  let k1 = KEYFRAMES[0];
  let span = 24 - k0.hour + k1.hour;
  let elapsed = h >= k0.hour ? h - k0.hour : h + (24 - k0.hour);

  for (let i = 0; i < KEYFRAMES.length - 1; i++) {
    if (h >= KEYFRAMES[i].hour && h < KEYFRAMES[i + 1].hour) {
      k0 = KEYFRAMES[i];
      k1 = KEYFRAMES[i + 1];
      span = k1.hour - k0.hour;
      elapsed = h - k0.hour;
      break;
    }
  }
  const t = Math.max(0, Math.min(1, elapsed / Math.max(0.001, span)));

  const nightFactor = lerp(k0.night, k1.night, t);
  const sunsetBell = lerp(k0.sunset, k1.sunset, t);
  const clampedTint = Math.max(0, Math.min(0.35, sunsetTintStrength));
  const sunsetTintAlpha = clampedTint * sunsetBell;

  // Sun orbital vector across East (+X) -> Overhead (+Y) -> West (-X), tilted South (+Z)
  const sunAngle = ((h - 6) / 12) * Math.PI; // 6am=0, 12pm=PI/2, 18pm=PI
  const sunElev = Math.sin(sunAngle);
  const sunX = Math.cos(sunAngle) * 0.92;
  const sunY = Math.max(-0.4, sunElev);
  const sunZ = 0.36;
  const sunLen = Math.hypot(sunX, sunY, sunZ) || 1;
  const sunDir: [number, number, number] = [sunX / sunLen, sunY / sunLen, sunZ / sunLen];

  // Moon rises opposite sun at dusk/night, slight phase offset
  const moonAngle = (((h + 12) % 24 - 6) / 12) * Math.PI;
  const moonElev = Math.max(0.18, Math.sin(moonAngle));
  const moonX = -Math.cos(moonAngle) * 0.85;
  const moonZ = -0.34;
  const moonLen = Math.hypot(moonX, moonElev, moonZ) || 1;
  const moonDir: [number, number, number] = [moonX / moonLen, moonElev / moonLen, moonZ / moonLen];

  const sunInt = lerp(k0.sunInt, k1.sunInt, t);
  const phaseSafe = ((Math.round(moonPhaseIdx) % 8) + 8) % 8;
  const moonIllum = getMoonIllumination(phaseSafe);
  const moonInt =
    Math.min(TUNING.moonMaxIntensity, 0.25) *
    nightFactor *
    moonIllum *
    Math.max(0.2, Math.min(2.0, moonBrightness));

  const isMoonActive = nightFactor > 0.55 || sunInt <= moonInt;
  const shadowLightHex = isMoonActive
    ? rgbToHex(0.62, 0.74, 0.95)
    : lerpRgbHex(k0.sunCol, k1.sunCol, t);
  const shadowLightIntensity = isMoonActive ? moonInt : sunInt;

  const starAlpha = Math.max(0, Math.min(1, (nightFactor - 0.35) / 0.55));
  const windowGlow = Math.max(0, Math.min(1, (nightFactor - 0.22) / 0.52));
  const streetLampGlow = Math.max(0, Math.min(1, (nightFactor - 0.24) / 0.38));

  return {
    clockHour: h,
    clockLabel: formatClockHour(h),
    nightFactor,
    sunsetBell,
    sunsetTintAlpha,
    skyTopHex: lerpRgbHex(k0.skyTop, k1.skyTop, t),
    skyHorizonHex: lerpRgbHex(k0.skyHorizon, k1.skyHorizon, t),
    fogHex: lerpRgbHex(k0.fog, k1.fog, t),
    fogNear: lerp(k0.fogNear, k1.fogNear, t),
    fogFar: lerp(k0.fogFar, k1.fogFar, t),
    ambientSkyHex: lerpRgbHex(k0.ambSky, k1.ambSky, t),
    ambientGroundHex: lerpRgbHex(k0.ambGround, k1.ambGround, t),
    ambientIntensity: lerp(k0.ambInt, k1.ambInt, t) + moonInt * 0.25,
    shadowLightHex,
    shadowLightIntensity,
    isMoonActive,
    sunDir,
    moonDir,
    sunElevation: sunElev,
    starAlpha,
    windowGlow,
    streetLampGlow,
    vehicleLightsOn: nightFactor > 0.32,
    envIntensity: lerp(0.42, 0.28, nightFactor),
    exposure: lerp(k0.exposure, k1.exposure, t),
    moonPhaseIdx: phaseSafe,
    moonPhaseName: MOON_PHASE_NAMES[phaseSafe] ?? 'Full',
  };
}
