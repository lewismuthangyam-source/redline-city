import * as THREE from 'three';
import { TUNING } from './constants';
import type { CarProfileOverride, CarShapeSpec } from './carDimensions';
import type { CarSilhouette, QualityPreset } from './types';

export type BodyTypeId =
  | CarSilhouette
  | 'suv'
  | 'pickup'
  | 'van'
  | 'truck'
  | 'bus';

export interface HullCrossSection {
  z: number; // -0.50 (rear) .. +0.50 (front)
  halfWidth: number;
  sillY: number;
  shoulderY: number;
  crownY: number;
  roundness: number; // 0.1 boxy .. 0.85 curvy
  tumblehome: number; // inward slope 0..0.28
}

export interface CanopySection {
  z: number;
  halfWidth: number;
  baseY: number;
  roofY: number;
  roundness: number;
  tumblehome: number;
}

export interface BodyTypeParamSpec {
  id: string;
  naturalBh: number;
  tireScale: number;
  rideHeight: number;
  hoodLength: number; // fraction of length
  fenderFlare: number;
  wheelZFront: number;
  wheelZRear: number;
  wheelArchRadius: number;
  wheelArchHeight: number;
  wheelCenterY?: number;
  wheelArchTopY?: number;
  unitLength?: number;
  isMetricY?: boolean;
  profile?: CarProfileOverride;
  hasCargoStep?: boolean;
  sections: readonly HullCrossSection[]; // 9-13 longitudinal keyframes
  canopy: readonly CanopySection[]; // greenhouse cross-sections
}

export interface LoftedHullPack {
  bodyType: string;
  hullGeo: THREE.BufferGeometry;
  canopyGeo: THREE.BufferGeometry;
  archLinerGeo: THREE.BufferGeometry;
  spec: BodyTypeParamSpec;
  roofY: number;
  cabinZ: number;
  rawHalfWidth: number;
  rawLength: number;
  rawMinY: number;
  rawMaxY: number;
  canopyBounds: { minZ: number; maxZ: number; baseY: number; roofY: number; halfWidth: number };
  frontAnchor: { halfWidth: number; sillY: number; shoulderY: number; z: number };
  rearAnchor: { halfWidth: number; sillY: number; shoulderY: number; z: number };
  hullTris: number;
  canopyTris: number;
}

export const BODY_TYPE_SPECS: Record<string, BodyTypeParamSpec> = {
  coupe: {
    id: 'coupe',
    naturalBh: 0.66,
    tireScale: 0.86,
    rideHeight: 0.16,
    hoodLength: 0.30,
    fenderFlare: 0.068,
    wheelZFront: 0.32,
    wheelZRear: -0.32,
    wheelArchRadius: 0.118,
    wheelArchHeight: 0.59,
    sections: [
      { z: -0.50, halfWidth: 0.38, sillY: 0.24, shoulderY: 0.80, crownY: 0.82, roundness: 0.56, tumblehome: 0.14 },
      { z: -0.45, halfWidth: 0.43, sillY: 0.18, shoulderY: 0.85, crownY: 0.87, roundness: 0.52, tumblehome: 0.12 },
      { z: -0.32, halfWidth: 0.46, sillY: 0.17, shoulderY: 0.86, crownY: 0.88, roundness: 0.48, tumblehome: 0.10 },
      { z: -0.20, halfWidth: 0.44, sillY: 0.17, shoulderY: 0.85, crownY: 0.87, roundness: 0.44, tumblehome: 0.08 },
      { z: -0.06, halfWidth: 0.435, sillY: 0.16, shoulderY: 0.84, crownY: 0.86, roundness: 0.42, tumblehome: 0.08 },
      { z: 0.08, halfWidth: 0.435, sillY: 0.16, shoulderY: 0.83, crownY: 0.85, roundness: 0.44, tumblehome: 0.09 },
      { z: 0.20, halfWidth: 0.44, sillY: 0.16, shoulderY: 0.82, crownY: 0.85, roundness: 0.48, tumblehome: 0.11 },
      { z: 0.32, halfWidth: 0.455, sillY: 0.16, shoulderY: 0.79, crownY: 0.81, roundness: 0.54, tumblehome: 0.13 },
      { z: 0.42, halfWidth: 0.42, sillY: 0.17, shoulderY: 0.67, crownY: 0.70, roundness: 0.60, tumblehome: 0.15 },
      { z: 0.48, halfWidth: 0.37, sillY: 0.19, shoulderY: 0.54, crownY: 0.56, roundness: 0.66, tumblehome: 0.16 },
      { z: 0.50, halfWidth: 0.32, sillY: 0.22, shoulderY: 0.45, crownY: 0.47, roundness: 0.72, tumblehome: 0.18 },
    ],
    canopy: [
      { z: -0.37, halfWidth: 0.30, baseY: 0.78, roofY: 0.88, roundness: 0.65, tumblehome: 0.16 },
      { z: -0.25, halfWidth: 0.33, baseY: 0.80, roofY: 1.12, roundness: 0.58, tumblehome: 0.22 },
      { z: -0.10, halfWidth: 0.34, baseY: 0.80, roofY: 1.27, roundness: 0.54, tumblehome: 0.24 },
      { z: 0.05, halfWidth: 0.335, baseY: 0.79, roofY: 1.26, roundness: 0.54, tumblehome: 0.24 },
      { z: 0.17, halfWidth: 0.32, baseY: 0.77, roofY: 1.07, roundness: 0.60, tumblehome: 0.22 },
      { z: 0.26, halfWidth: 0.30, baseY: 0.75, roofY: 0.86, roundness: 0.66, tumblehome: 0.18 },
    ],
  },
  sedan: {
    id: 'sedan',
    naturalBh: 0.72,
    tireScale: 0.86,
    rideHeight: 0.18,
    hoodLength: 0.27,
    fenderFlare: 0.048,
    wheelZFront: 0.32,
    wheelZRear: -0.32,
    wheelArchRadius: 0.115,
    wheelArchHeight: 0.58,
    sections: [
      { z: -0.50, halfWidth: 0.39, sillY: 0.25, shoulderY: 0.82, crownY: 0.84, roundness: 0.48, tumblehome: 0.10 },
      { z: -0.45, halfWidth: 0.435, sillY: 0.20, shoulderY: 0.86, crownY: 0.88, roundness: 0.44, tumblehome: 0.09 },
      { z: -0.32, halfWidth: 0.45, sillY: 0.18, shoulderY: 0.88, crownY: 0.90, roundness: 0.40, tumblehome: 0.08 },
      { z: -0.20, halfWidth: 0.44, sillY: 0.18, shoulderY: 0.88, crownY: 0.90, roundness: 0.36, tumblehome: 0.07 },
      { z: -0.06, halfWidth: 0.44, sillY: 0.18, shoulderY: 0.87, crownY: 0.89, roundness: 0.36, tumblehome: 0.07 },
      { z: 0.08, halfWidth: 0.44, sillY: 0.18, shoulderY: 0.86, crownY: 0.88, roundness: 0.38, tumblehome: 0.08 },
      { z: 0.20, halfWidth: 0.44, sillY: 0.18, shoulderY: 0.85, crownY: 0.87, roundness: 0.42, tumblehome: 0.09 },
      { z: 0.32, halfWidth: 0.445, sillY: 0.18, shoulderY: 0.82, crownY: 0.84, roundness: 0.46, tumblehome: 0.11 },
      { z: 0.42, halfWidth: 0.415, sillY: 0.19, shoulderY: 0.72, crownY: 0.75, roundness: 0.52, tumblehome: 0.13 },
      { z: 0.48, halfWidth: 0.375, sillY: 0.21, shoulderY: 0.59, crownY: 0.61, roundness: 0.58, tumblehome: 0.14 },
      { z: 0.50, halfWidth: 0.33, sillY: 0.24, shoulderY: 0.51, crownY: 0.52, roundness: 0.62, tumblehome: 0.16 },
    ],
    canopy: [
      { z: -0.35, halfWidth: 0.32, baseY: 0.82, roofY: 0.92, roundness: 0.56, tumblehome: 0.15 },
      { z: -0.23, halfWidth: 0.345, baseY: 0.83, roofY: 1.29, roundness: 0.46, tumblehome: 0.19 },
      { z: -0.06, halfWidth: 0.35, baseY: 0.83, roofY: 1.35, roundness: 0.44, tumblehome: 0.20 },
      { z: 0.08, halfWidth: 0.345, baseY: 0.82, roofY: 1.33, roundness: 0.46, tumblehome: 0.20 },
      { z: 0.20, halfWidth: 0.33, baseY: 0.80, roofY: 1.09, roundness: 0.52, tumblehome: 0.18 },
      { z: 0.27, halfWidth: 0.31, baseY: 0.78, roofY: 0.88, roundness: 0.58, tumblehome: 0.16 },
    ],
  },
  hatch: {
    id: 'hatch',
    naturalBh: 0.74,
    tireScale: 0.84,
    rideHeight: 0.18,
    hoodLength: 0.24,
    fenderFlare: 0.055,
    wheelZFront: 0.32,
    wheelZRear: -0.32,
    wheelArchRadius: 0.118,
    wheelArchHeight: 0.57,
    sections: [
      { z: -0.50, halfWidth: 0.38, sillY: 0.25, shoulderY: 0.81, crownY: 0.83, roundness: 0.52, tumblehome: 0.11 },
      { z: -0.45, halfWidth: 0.43, sillY: 0.19, shoulderY: 0.86, crownY: 0.88, roundness: 0.48, tumblehome: 0.09 },
      { z: -0.32, halfWidth: 0.45, sillY: 0.18, shoulderY: 0.87, crownY: 0.89, roundness: 0.42, tumblehome: 0.08 },
      { z: -0.18, halfWidth: 0.44, sillY: 0.18, shoulderY: 0.87, crownY: 0.89, roundness: 0.38, tumblehome: 0.07 },
      { z: -0.02, halfWidth: 0.44, sillY: 0.18, shoulderY: 0.86, crownY: 0.88, roundness: 0.38, tumblehome: 0.07 },
      { z: 0.11, halfWidth: 0.44, sillY: 0.18, shoulderY: 0.85, crownY: 0.87, roundness: 0.40, tumblehome: 0.08 },
      { z: 0.22, halfWidth: 0.44, sillY: 0.18, shoulderY: 0.83, crownY: 0.85, roundness: 0.44, tumblehome: 0.10 },
      { z: 0.32, halfWidth: 0.445, sillY: 0.18, shoulderY: 0.79, crownY: 0.81, roundness: 0.48, tumblehome: 0.12 },
      { z: 0.42, halfWidth: 0.41, sillY: 0.19, shoulderY: 0.68, crownY: 0.71, roundness: 0.56, tumblehome: 0.14 },
      { z: 0.48, halfWidth: 0.365, sillY: 0.21, shoulderY: 0.56, crownY: 0.58, roundness: 0.62, tumblehome: 0.16 },
      { z: 0.50, halfWidth: 0.32, sillY: 0.24, shoulderY: 0.49, crownY: 0.50, roundness: 0.66, tumblehome: 0.18 },
    ],
    canopy: [
      { z: -0.44, halfWidth: 0.32, baseY: 0.81, roofY: 0.96, roundness: 0.52, tumblehome: 0.14 },
      { z: -0.36, halfWidth: 0.34, baseY: 0.82, roofY: 1.31, roundness: 0.46, tumblehome: 0.18 },
      { z: -0.18, halfWidth: 0.35, baseY: 0.82, roofY: 1.37, roundness: 0.44, tumblehome: 0.20 },
      { z: 0.05, halfWidth: 0.345, baseY: 0.81, roofY: 1.35, roundness: 0.46, tumblehome: 0.20 },
      { z: 0.18, halfWidth: 0.325, baseY: 0.79, roofY: 1.11, roundness: 0.54, tumblehome: 0.18 },
      { z: 0.26, halfWidth: 0.305, baseY: 0.77, roofY: 0.88, roundness: 0.60, tumblehome: 0.16 },
    ],
  },
  muscle: {
    id: 'muscle',
    naturalBh: 0.75,
    tireScale: 0.88,
    rideHeight: 0.18,
    hoodLength: 0.34,
    fenderFlare: 0.082,
    wheelZFront: 0.32,
    wheelZRear: -0.32,
    wheelArchRadius: 0.118,
    wheelArchHeight: 0.60,
    sections: [
      { z: -0.50, halfWidth: 0.40, sillY: 0.25, shoulderY: 0.85, crownY: 0.86, roundness: 0.38, tumblehome: 0.08 },
      { z: -0.45, halfWidth: 0.445, sillY: 0.20, shoulderY: 0.89, crownY: 0.91, roundness: 0.34, tumblehome: 0.07 },
      { z: -0.32, halfWidth: 0.47, sillY: 0.18, shoulderY: 0.91, crownY: 0.93, roundness: 0.32, tumblehome: 0.06 },
      { z: -0.18, halfWidth: 0.45, sillY: 0.18, shoulderY: 0.90, crownY: 0.92, roundness: 0.30, tumblehome: 0.06 },
      { z: -0.04, halfWidth: 0.445, sillY: 0.18, shoulderY: 0.89, crownY: 0.91, roundness: 0.30, tumblehome: 0.06 },
      { z: 0.10, halfWidth: 0.45, sillY: 0.18, shoulderY: 0.88, crownY: 0.92, roundness: 0.32, tumblehome: 0.07 },
      { z: 0.22, halfWidth: 0.455, sillY: 0.18, shoulderY: 0.88, crownY: 0.92, roundness: 0.34, tumblehome: 0.07 },
      { z: 0.32, halfWidth: 0.465, sillY: 0.18, shoulderY: 0.85, crownY: 0.89, roundness: 0.36, tumblehome: 0.08 },
      { z: 0.43, halfWidth: 0.435, sillY: 0.19, shoulderY: 0.78, crownY: 0.80, roundness: 0.40, tumblehome: 0.09 },
      { z: 0.48, halfWidth: 0.40, sillY: 0.21, shoulderY: 0.67, crownY: 0.69, roundness: 0.42, tumblehome: 0.10 },
      { z: 0.50, halfWidth: 0.36, sillY: 0.24, shoulderY: 0.58, crownY: 0.59, roundness: 0.45, tumblehome: 0.11 },
    ],
    canopy: [
      { z: -0.36, halfWidth: 0.31, baseY: 0.84, roofY: 0.94, roundness: 0.46, tumblehome: 0.14 },
      { z: -0.24, halfWidth: 0.34, baseY: 0.85, roofY: 1.18, roundness: 0.42, tumblehome: 0.18 },
      { z: -0.09, halfWidth: 0.345, baseY: 0.85, roofY: 1.32, roundness: 0.38, tumblehome: 0.20 },
      { z: 0.05, halfWidth: 0.34, baseY: 0.84, roofY: 1.31, roundness: 0.38, tumblehome: 0.20 },
      { z: 0.15, halfWidth: 0.325, baseY: 0.83, roofY: 1.11, roundness: 0.42, tumblehome: 0.18 },
      { z: 0.23, halfWidth: 0.305, baseY: 0.81, roofY: 0.90, roundness: 0.48, tumblehome: 0.14 },
    ],
  },
  gt: {
    id: 'gt',
    naturalBh: 0.62,
    tireScale: 0.86,
    rideHeight: 0.15,
    hoodLength: 0.34,
    fenderFlare: 0.088,
    wheelZFront: 0.32,
    wheelZRear: -0.32,
    wheelArchRadius: 0.118,
    wheelArchHeight: 0.60,
    sections: [
      { z: -0.50, halfWidth: 0.385, sillY: 0.22, shoulderY: 0.79, crownY: 0.81, roundness: 0.62, tumblehome: 0.15 },
      { z: -0.44, halfWidth: 0.44, sillY: 0.16, shoulderY: 0.84, crownY: 0.86, roundness: 0.56, tumblehome: 0.13 },
      { z: -0.32, halfWidth: 0.475, sillY: 0.15, shoulderY: 0.86, crownY: 0.88, roundness: 0.52, tumblehome: 0.11 },
      { z: -0.20, halfWidth: 0.45, sillY: 0.15, shoulderY: 0.85, crownY: 0.87, roundness: 0.48, tumblehome: 0.10 },
      { z: -0.05, halfWidth: 0.445, sillY: 0.15, shoulderY: 0.83, crownY: 0.85, roundness: 0.48, tumblehome: 0.10 },
      { z: 0.09, halfWidth: 0.45, sillY: 0.15, shoulderY: 0.82, crownY: 0.84, roundness: 0.50, tumblehome: 0.11 },
      { z: 0.21, halfWidth: 0.455, sillY: 0.15, shoulderY: 0.80, crownY: 0.82, roundness: 0.54, tumblehome: 0.12 },
      { z: 0.32, halfWidth: 0.47, sillY: 0.15, shoulderY: 0.78, crownY: 0.78, roundness: 0.58, tumblehome: 0.14 },
      { z: 0.42, halfWidth: 0.42, sillY: 0.16, shoulderY: 0.66, crownY: 0.68, roundness: 0.66, tumblehome: 0.16 },
      { z: 0.48, halfWidth: 0.37, sillY: 0.18, shoulderY: 0.53, crownY: 0.55, roundness: 0.72, tumblehome: 0.18 },
      { z: 0.50, halfWidth: 0.315, sillY: 0.20, shoulderY: 0.44, crownY: 0.45, roundness: 0.76, tumblehome: 0.20 },
    ],
    canopy: [
      { z: -0.37, halfWidth: 0.295, baseY: 0.77, roofY: 0.87, roundness: 0.64, tumblehome: 0.16 },
      { z: -0.24, halfWidth: 0.325, baseY: 0.79, roofY: 1.11, roundness: 0.58, tumblehome: 0.22 },
      { z: -0.09, halfWidth: 0.33, baseY: 0.79, roofY: 1.23, roundness: 0.54, tumblehome: 0.25 },
      { z: 0.05, halfWidth: 0.325, baseY: 0.78, roofY: 1.22, roundness: 0.56, tumblehome: 0.24 },
      { z: 0.16, halfWidth: 0.31, baseY: 0.76, roofY: 1.02, roundness: 0.62, tumblehome: 0.22 },
      { z: 0.25, halfWidth: 0.29, baseY: 0.74, roofY: 0.83, roundness: 0.68, tumblehome: 0.18 },
    ],
  },
  exotic: {
    id: 'exotic',
    naturalBh: 0.58,
    tireScale: 0.85,
    rideHeight: 0.14,
    hoodLength: 0.28,
    fenderFlare: 0.095,
    wheelZFront: 0.32,
    wheelZRear: -0.32,
    wheelArchRadius: 0.12,
    wheelArchHeight: 0.60,
    sections: [
      { z: -0.50, halfWidth: 0.395, sillY: 0.20, shoulderY: 0.78, crownY: 0.79, roundness: 0.66, tumblehome: 0.18 },
      { z: -0.44, halfWidth: 0.445, sillY: 0.15, shoulderY: 0.82, crownY: 0.83, roundness: 0.62, tumblehome: 0.16 },
      { z: -0.32, halfWidth: 0.48, sillY: 0.14, shoulderY: 0.84, crownY: 0.85, roundness: 0.58, tumblehome: 0.14 },
      { z: -0.18, halfWidth: 0.46, sillY: 0.14, shoulderY: 0.83, crownY: 0.84, roundness: 0.56, tumblehome: 0.13 },
      { z: -0.04, halfWidth: 0.445, sillY: 0.14, shoulderY: 0.81, crownY: 0.82, roundness: 0.58, tumblehome: 0.14 },
      { z: 0.10, halfWidth: 0.45, sillY: 0.14, shoulderY: 0.79, crownY: 0.79, roundness: 0.60, tumblehome: 0.15 },
      { z: 0.22, halfWidth: 0.46, sillY: 0.14, shoulderY: 0.78, crownY: 0.76, roundness: 0.64, tumblehome: 0.16 },
      { z: 0.32, halfWidth: 0.47, sillY: 0.14, shoulderY: 0.77, crownY: 0.73, roundness: 0.68, tumblehome: 0.18 },
      { z: 0.42, halfWidth: 0.42, sillY: 0.15, shoulderY: 0.60, crownY: 0.59, roundness: 0.74, tumblehome: 0.20 },
      { z: 0.48, halfWidth: 0.36, sillY: 0.17, shoulderY: 0.46, crownY: 0.47, roundness: 0.80, tumblehome: 0.22 },
      { z: 0.50, halfWidth: 0.295, sillY: 0.19, shoulderY: 0.39, crownY: 0.40, roundness: 0.84, tumblehome: 0.24 },
    ],
    canopy: [
      { z: -0.29, halfWidth: 0.29, baseY: 0.76, roofY: 0.86, roundness: 0.72, tumblehome: 0.18 },
      { z: -0.15, halfWidth: 0.32, baseY: 0.77, roofY: 1.07, roundness: 0.66, tumblehome: 0.24 },
      { z: 0.0, halfWidth: 0.325, baseY: 0.77, roofY: 1.15, roundness: 0.62, tumblehome: 0.26 },
      { z: 0.12, halfWidth: 0.315, baseY: 0.75, roofY: 1.08, roundness: 0.64, tumblehome: 0.25 },
      { z: 0.23, halfWidth: 0.295, baseY: 0.72, roofY: 0.89, roundness: 0.70, tumblehome: 0.22 },
      { z: 0.30, halfWidth: 0.27, baseY: 0.68, roofY: 0.74, roundness: 0.74, tumblehome: 0.18 },
    ],
  },
  suv: {
    id: 'suv',
    naturalBh: 0.92,
    tireScale: 0.98,
    rideHeight: 0.25,
    hoodLength: 0.26,
    fenderFlare: 0.06,
    wheelZFront: 0.32,
    wheelZRear: -0.32,
    wheelArchRadius: 0.124,
    wheelArchHeight: 0.63,
    sections: [
      { z: -0.50, halfWidth: 0.415, sillY: 0.31, shoulderY: 1.04, crownY: 1.06, roundness: 0.34, tumblehome: 0.07 },
      { z: -0.45, halfWidth: 0.455, sillY: 0.26, shoulderY: 1.08, crownY: 1.10, roundness: 0.30, tumblehome: 0.06 },
      { z: -0.32, halfWidth: 0.47, sillY: 0.25, shoulderY: 1.10, crownY: 1.12, roundness: 0.28, tumblehome: 0.05 },
      { z: -0.18, halfWidth: 0.455, sillY: 0.25, shoulderY: 1.10, crownY: 1.12, roundness: 0.26, tumblehome: 0.05 },
      { z: -0.02, halfWidth: 0.455, sillY: 0.25, shoulderY: 1.09, crownY: 1.11, roundness: 0.26, tumblehome: 0.05 },
      { z: 0.12, halfWidth: 0.455, sillY: 0.25, shoulderY: 1.08, crownY: 1.10, roundness: 0.28, tumblehome: 0.06 },
      { z: 0.23, halfWidth: 0.455, sillY: 0.25, shoulderY: 1.07, crownY: 1.09, roundness: 0.30, tumblehome: 0.07 },
      { z: 0.32, halfWidth: 0.465, sillY: 0.25, shoulderY: 1.04, crownY: 1.07, roundness: 0.32, tumblehome: 0.08 },
      { z: 0.43, halfWidth: 0.435, sillY: 0.26, shoulderY: 0.96, crownY: 0.98, roundness: 0.36, tumblehome: 0.09 },
      { z: 0.48, halfWidth: 0.40, sillY: 0.28, shoulderY: 0.84, crownY: 0.86, roundness: 0.40, tumblehome: 0.10 },
      { z: 0.50, halfWidth: 0.36, sillY: 0.31, shoulderY: 0.72, crownY: 0.74, roundness: 0.44, tumblehome: 0.11 },
    ],
    canopy: [
      { z: -0.45, halfWidth: 0.345, baseY: 1.02, roofY: 1.28, roundness: 0.38, tumblehome: 0.14 },
      { z: -0.37, halfWidth: 0.365, baseY: 1.04, roofY: 1.62, roundness: 0.34, tumblehome: 0.16 },
      { z: -0.14, halfWidth: 0.37, baseY: 1.04, roofY: 1.64, roundness: 0.32, tumblehome: 0.16 },
      { z: 0.09, halfWidth: 0.365, baseY: 1.03, roofY: 1.62, roundness: 0.34, tumblehome: 0.16 },
      { z: 0.20, halfWidth: 0.35, baseY: 1.02, roofY: 1.32, roundness: 0.38, tumblehome: 0.14 },
      { z: 0.27, halfWidth: 0.335, baseY: 0.98, roofY: 1.08, roundness: 0.42, tumblehome: 0.12 },
    ],
  },
  pickup: {
    id: 'pickup',
    naturalBh: 0.92,
    tireScale: 0.98,
    rideHeight: 0.26,
    hoodLength: 0.27,
    fenderFlare: 0.055,
    wheelZFront: 0.32,
    wheelZRear: -0.32,
    wheelArchRadius: 0.122,
    wheelArchHeight: 0.62,
    hasCargoStep: true,
    sections: [
      { z: -0.50, halfWidth: 0.43, sillY: 0.32, shoulderY: 0.96, crownY: 0.92, roundness: 0.24, tumblehome: 0.04 },
      { z: -0.44, halfWidth: 0.46, sillY: 0.27, shoulderY: 0.98, crownY: 0.92, roundness: 0.24, tumblehome: 0.04 },
      { z: -0.32, halfWidth: 0.47, sillY: 0.26, shoulderY: 0.98, crownY: 0.92, roundness: 0.24, tumblehome: 0.04 },
      { z: -0.10, halfWidth: 0.46, sillY: 0.26, shoulderY: 0.98, crownY: 0.92, roundness: 0.24, tumblehome: 0.04 },
      { z: -0.02, halfWidth: 0.46, sillY: 0.26, shoulderY: 1.07, crownY: 1.08, roundness: 0.26, tumblehome: 0.05 },
      { z: 0.12, halfWidth: 0.46, sillY: 0.26, shoulderY: 1.09, crownY: 1.11, roundness: 0.26, tumblehome: 0.05 },
      { z: 0.24, halfWidth: 0.46, sillY: 0.26, shoulderY: 1.08, crownY: 1.10, roundness: 0.28, tumblehome: 0.06 },
      { z: 0.32, halfWidth: 0.47, sillY: 0.26, shoulderY: 1.05, crownY: 1.08, roundness: 0.30, tumblehome: 0.07 },
      { z: 0.43, halfWidth: 0.44, sillY: 0.27, shoulderY: 0.98, crownY: 1.00, roundness: 0.34, tumblehome: 0.08 },
      { z: 0.48, halfWidth: 0.41, sillY: 0.29, shoulderY: 0.85, crownY: 0.87, roundness: 0.36, tumblehome: 0.09 },
      { z: 0.50, halfWidth: 0.38, sillY: 0.32, shoulderY: 0.72, crownY: 0.74, roundness: 0.40, tumblehome: 0.10 },
    ],
    canopy: [
      { z: -0.04, halfWidth: 0.38, baseY: 1.03, roofY: 1.28, roundness: 0.32, tumblehome: 0.10 },
      { z: 0.01, halfWidth: 0.40, baseY: 1.04, roofY: 1.63, roundness: 0.30, tumblehome: 0.12 },
      { z: 0.14, halfWidth: 0.40, baseY: 1.04, roofY: 1.63, roundness: 0.30, tumblehome: 0.12 },
      { z: 0.22, halfWidth: 0.385, baseY: 1.03, roofY: 1.48, roundness: 0.34, tumblehome: 0.12 },
      { z: 0.28, halfWidth: 0.365, baseY: 1.01, roofY: 1.22, roundness: 0.38, tumblehome: 0.11 },
      { z: 0.32, halfWidth: 0.345, baseY: 0.98, roofY: 1.06, roundness: 0.42, tumblehome: 0.10 },
    ],
  },
  van: {
    id: 'van',
    naturalBh: 1.20,
    tireScale: 0.96,
    rideHeight: 0.22,
    hoodLength: 0.12,
    fenderFlare: 0.03,
    wheelZFront: 0.32,
    wheelZRear: -0.32,
    wheelArchRadius: 0.118,
    wheelArchHeight: 0.60,
    sections: [
      { z: -0.50, halfWidth: 0.44, sillY: 0.27, shoulderY: 1.68, crownY: 1.72, roundness: 0.20, tumblehome: 0.06 },
      { z: -0.45, halfWidth: 0.465, sillY: 0.23, shoulderY: 1.72, crownY: 1.76, roundness: 0.20, tumblehome: 0.06 },
      { z: -0.32, halfWidth: 0.475, sillY: 0.22, shoulderY: 1.73, crownY: 1.77, roundness: 0.20, tumblehome: 0.06 },
      { z: -0.12, halfWidth: 0.47, sillY: 0.22, shoulderY: 1.73, crownY: 1.77, roundness: 0.20, tumblehome: 0.06 },
      { z: 0.08, halfWidth: 0.47, sillY: 0.22, shoulderY: 1.72, crownY: 1.76, roundness: 0.20, tumblehome: 0.06 },
      { z: 0.16, halfWidth: 0.47, sillY: 0.22, shoulderY: 1.16, crownY: 1.18, roundness: 0.24, tumblehome: 0.08 },
      { z: 0.28, halfWidth: 0.47, sillY: 0.22, shoulderY: 1.10, crownY: 1.12, roundness: 0.26, tumblehome: 0.09 },
      { z: 0.38, halfWidth: 0.455, sillY: 0.23, shoulderY: 1.04, crownY: 1.07, roundness: 0.30, tumblehome: 0.11 },
      { z: 0.445, halfWidth: 0.435, sillY: 0.24, shoulderY: 0.94, crownY: 0.97, roundness: 0.34, tumblehome: 0.12 },
      { z: 0.485, halfWidth: 0.405, sillY: 0.25, shoulderY: 0.80, crownY: 0.82, roundness: 0.38, tumblehome: 0.13 },
      { z: 0.50, halfWidth: 0.37, sillY: 0.28, shoulderY: 0.70, crownY: 0.72, roundness: 0.42, tumblehome: 0.14 },
    ],
    canopy: [
      { z: 0.09, halfWidth: 0.445, baseY: 1.06, roofY: 1.72, roundness: 0.22, tumblehome: 0.06 },
      { z: 0.26, halfWidth: 0.445, baseY: 1.04, roofY: 1.70, roundness: 0.24, tumblehome: 0.07 },
      { z: 0.35, halfWidth: 0.43, baseY: 1.02, roofY: 1.48, roundness: 0.28, tumblehome: 0.09 },
      { z: 0.41, halfWidth: 0.41, baseY: 0.98, roofY: 1.24, roundness: 0.32, tumblehome: 0.10 },
      { z: 0.445, halfWidth: 0.385, baseY: 0.92, roofY: 1.04, roundness: 0.36, tumblehome: 0.10 },
    ],
  },
  truck: {
    id: 'truck',
    naturalBh: 1.48,
    tireScale: 1.08,
    rideHeight: 0.26,
    hoodLength: 0.11,
    fenderFlare: 0.028,
    wheelZFront: 0.33,
    wheelZRear: -0.32,
    wheelArchRadius: 0.115,
    wheelArchHeight: 0.64,
    sections: [
      { z: -0.50, halfWidth: 0.44, sillY: 0.32, shoulderY: 0.90, crownY: 0.91, roundness: 0.16, tumblehome: 0.02 },
      { z: -0.42, halfWidth: 0.46, sillY: 0.28, shoulderY: 0.91, crownY: 0.92, roundness: 0.16, tumblehome: 0.02 },
      { z: -0.32, halfWidth: 0.465, sillY: 0.28, shoulderY: 0.91, crownY: 0.92, roundness: 0.16, tumblehome: 0.02 },
      { z: -0.10, halfWidth: 0.46, sillY: 0.28, shoulderY: 0.91, crownY: 0.92, roundness: 0.16, tumblehome: 0.02 },
      { z: 0.15, halfWidth: 0.46, sillY: 0.28, shoulderY: 0.91, crownY: 0.92, roundness: 0.18, tumblehome: 0.03 },
      { z: 0.20, halfWidth: 0.465, sillY: 0.26, shoulderY: 1.24, crownY: 1.25, roundness: 0.18, tumblehome: 0.04 },
      { z: 0.33, halfWidth: 0.47, sillY: 0.26, shoulderY: 1.26, crownY: 1.27, roundness: 0.20, tumblehome: 0.05 },
      { z: 0.43, halfWidth: 0.46, sillY: 0.26, shoulderY: 1.24, crownY: 1.25, roundness: 0.24, tumblehome: 0.06 },
      { z: 0.465, halfWidth: 0.45, sillY: 0.28, shoulderY: 1.16, crownY: 1.18, roundness: 0.26, tumblehome: 0.07 },
      { z: 0.49, halfWidth: 0.43, sillY: 0.30, shoulderY: 0.98, crownY: 1.00, roundness: 0.28, tumblehome: 0.07 },
      { z: 0.50, halfWidth: 0.40, sillY: 0.32, shoulderY: 0.86, crownY: 0.88, roundness: 0.30, tumblehome: 0.08 },
    ],
    canopy: [
      { z: 0.20, halfWidth: 0.445, baseY: 1.18, roofY: 1.88, roundness: 0.20, tumblehome: 0.05 },
      { z: 0.35, halfWidth: 0.445, baseY: 1.18, roofY: 1.88, roundness: 0.20, tumblehome: 0.05 },
      { z: 0.44, halfWidth: 0.435, baseY: 1.16, roofY: 1.80, roundness: 0.24, tumblehome: 0.06 },
      { z: 0.475, halfWidth: 0.415, baseY: 1.12, roofY: 1.38, roundness: 0.28, tumblehome: 0.07 },
    ],
  },
  bus: {
    id: 'bus',
    naturalBh: 1.52,
    tireScale: 1.08,
    rideHeight: 0.24,
    hoodLength: 0.06,
    fenderFlare: 0.022,
    wheelZFront: 0.32,
    wheelZRear: -0.32,
    wheelArchRadius: 0.105,
    wheelArchHeight: 0.64,
    sections: [
      { z: -0.50, halfWidth: 0.445, sillY: 0.28, shoulderY: 1.24, crownY: 1.25, roundness: 0.16, tumblehome: 0.03 },
      { z: -0.45, halfWidth: 0.465, sillY: 0.24, shoulderY: 1.25, crownY: 1.26, roundness: 0.16, tumblehome: 0.03 },
      { z: -0.32, halfWidth: 0.47, sillY: 0.24, shoulderY: 1.25, crownY: 1.26, roundness: 0.16, tumblehome: 0.03 },
      { z: -0.14, halfWidth: 0.47, sillY: 0.24, shoulderY: 1.25, crownY: 1.26, roundness: 0.16, tumblehome: 0.03 },
      { z: 0.04, halfWidth: 0.47, sillY: 0.24, shoulderY: 1.25, crownY: 1.26, roundness: 0.16, tumblehome: 0.03 },
      { z: 0.20, halfWidth: 0.47, sillY: 0.24, shoulderY: 1.25, crownY: 1.26, roundness: 0.16, tumblehome: 0.03 },
      { z: 0.32, halfWidth: 0.47, sillY: 0.24, shoulderY: 1.25, crownY: 1.26, roundness: 0.18, tumblehome: 0.03 },
      { z: 0.42, halfWidth: 0.465, sillY: 0.24, shoulderY: 1.24, crownY: 1.25, roundness: 0.20, tumblehome: 0.04 },
      { z: 0.465, halfWidth: 0.455, sillY: 0.25, shoulderY: 1.18, crownY: 1.20, roundness: 0.24, tumblehome: 0.05 },
      { z: 0.49, halfWidth: 0.435, sillY: 0.26, shoulderY: 1.04, crownY: 1.06, roundness: 0.28, tumblehome: 0.06 },
      { z: 0.50, halfWidth: 0.41, sillY: 0.28, shoulderY: 0.88, crownY: 0.90, roundness: 0.32, tumblehome: 0.07 },
    ],
    canopy: [
      { z: -0.48, halfWidth: 0.452, baseY: 1.20, roofY: 2.02, roundness: 0.18, tumblehome: 0.04 },
      { z: -0.15, halfWidth: 0.458, baseY: 1.20, roofY: 2.04, roundness: 0.18, tumblehome: 0.04 },
      { z: 0.15, halfWidth: 0.458, baseY: 1.20, roofY: 2.04, roundness: 0.18, tumblehome: 0.04 },
      { z: 0.43, halfWidth: 0.452, baseY: 1.18, roofY: 2.00, roundness: 0.22, tumblehome: 0.05 },
      { z: 0.475, halfWidth: 0.43, baseY: 1.12, roofY: 1.72, roundness: 0.26, tumblehome: 0.06 },
    ],
  },
};

export function normalizeBodyType(sil: string): string {
  if (sil === 'compact' || sil === 'hatch') return 'hatch';
  if (sil === 'hyper') return 'exotic';
  if (BODY_TYPE_SPECS[sil]) return sil;
  return 'coupe';
}

function sampleMonotonicField(
  sections: readonly HullCrossSection[],
  idx: number,
  t: number,
  getter: (s: HullCrossSection) => number,
): number {
  const last = sections.length - 1;
  const s1 = sections[idx];
  const s2 = sections[idx + 1];
  const v1 = getter(s1);
  const v2 = getter(s2);
  const h1 = Math.max(1e-5, s2.z - s1.z);
  const d1 = (v2 - v1) / h1;

  let m1 = d1;
  if (idx > 0) {
    const s0 = sections[idx - 1];
    const d0 = (v1 - getter(s0)) / Math.max(1e-5, s1.z - s0.z);
    if (d0 * d1 <= 0) m1 = 0;
    else m1 = (2 * d0 * d1) / (d0 + d1);
  }

  let m2 = d1;
  if (idx + 2 <= last) {
    const s3 = sections[idx + 2];
    const d2 = (getter(s3) - v2) / Math.max(1e-5, s3.z - s2.z);
    if (d1 * d2 <= 0) m2 = 0;
    else m2 = (2 * d1 * d2) / (d1 + d2);
  }

  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;
  return h00 * v1 + h10 * h1 * m1 + h01 * v2 + h11 * h1 * m2;
}

export function sampleHullSectionAt(
  sections: readonly HullCrossSection[],
  z: number,
): HullCrossSection {
  if (z <= sections[0].z) return sections[0];
  const last = sections.length - 1;
  if (z >= sections[last].z) return sections[last];

  let idx = 0;
  for (let i = 0; i < last; i++) {
    if (z >= sections[i].z && z <= sections[i + 1].z) {
      idx = i;
      break;
    }
  }
  const s1 = sections[idx];
  const s2 = sections[idx + 1];
  const span = Math.max(1e-5, s2.z - s1.z);
  const t = (z - s1.z) / span;

  return {
    z,
    halfWidth: sampleMonotonicField(sections, idx, t, (s) => s.halfWidth),
    sillY: sampleMonotonicField(sections, idx, t, (s) => s.sillY),
    shoulderY: sampleMonotonicField(sections, idx, t, (s) => s.shoulderY),
    crownY: sampleMonotonicField(sections, idx, t, (s) => s.crownY),
    roundness: Math.max(0.1, Math.min(0.9, sampleMonotonicField(sections, idx, t, (s) => s.roundness))),
    tumblehome: Math.max(0, Math.min(0.32, sampleMonotonicField(sections, idx, t, (s) => s.tumblehome))),
  };
}

function sampleCanopyAt(
  sections: readonly CanopySection[],
  z: number,
): CanopySection {
  if (z <= sections[0].z) return sections[0];
  const last = sections.length - 1;
  if (z >= sections[last].z) return sections[last];
  let idx = 0;
  for (let i = 0; i < last; i++) {
    if (z >= sections[i].z && z <= sections[i + 1].z) {
      idx = i;
      break;
    }
  }
  const s1 = sections[idx];
  const s2 = sections[idx + 1];
  const t = (z - s1.z) / Math.max(1e-5, s2.z - s1.z);
  const smooth = t * t * (3 - 2 * t);
  return {
    z,
    halfWidth: s1.halfWidth + (s2.halfWidth - s1.halfWidth) * smooth,
    baseY: s1.baseY + (s2.baseY - s1.baseY) * smooth,
    roofY: s1.roofY + (s2.roofY - s1.roofY) * smooth,
    roundness: s1.roundness + (s2.roundness - s1.roundness) * smooth,
    tumblehome: s1.tumblehome + (s2.tumblehome - s1.tumblehome) * smooth,
  };
}

function evalWheelArchCurve(dz: number, radius: number): number {
  const u = dz / Math.max(1e-4, radius);
  if (u >= 1.06) return 0;
  const uCirc = Math.min(1, u / 1.02);
  const circ = u < 1.02 ? Math.sqrt(Math.max(0, 1 - uCirc * uCirc)) : 0;
  let edgeFade = 1;
  if (u > 0.85) {
    const et = Math.min(1, (u - 0.85) / 0.21);
    edgeFade = 1 - et * et * (3 - 2 * et);
  }
  return circ * (0.28 + 0.72 * edgeFade);
}

function evalMetricArchLipY(
  dzNorm: number,
  archRadiusNorm: number,
  unitLength: number,
  wheelCenterY: number,
  archTopY: number,
  sillY: number,
): { factor: number; lipY: number } {
  const rArchM = Math.max(0.05, archTopY - wheelCenterY);
  const dzM = dzNorm * unitLength;
  const maxReachM = Math.max(rArchM * 1.08, archRadiusNorm * unitLength * 1.06);
  if (dzM >= maxReachM) return { factor: 0, lipY: sillY };
  const u = dzM / rArchM;
  if (u <= 0.96) {
    const circY = wheelCenterY + Math.sqrt(Math.max(0, rArchM * rArchM - dzM * dzM));
    const lipY = Math.max(sillY, Math.min(archTopY, circY));
    const span = Math.max(1e-4, archTopY - sillY);
    return { factor: Math.max(0, Math.min(1, (lipY - sillY) / span)), lipY };
  }
  const edgeT = Math.min(1, Math.max(0, (dzM - rArchM * 0.96) / Math.max(1e-4, maxReachM - rArchM * 0.96)));
  const fade = 1 - edgeT * edgeT * (3 - 2 * edgeT);
  const rimAt96 = wheelCenterY + rArchM * Math.sqrt(Math.max(0, 1 - 0.96 * 0.96));
  const lipY = sillY + Math.max(0, rimAt96 - sillY) * fade;
  const span = Math.max(1e-4, archTopY - sillY);
  return { factor: Math.max(0, Math.min(1, (lipY - sillY) / span)), lipY };
}

function buildLoftedBodyGeometry(
  spec: BodyTypeParamSpec,
  stations: number,
  radial: number,
): THREE.BufferGeometry {
  const zMin = spec.sections[0].z;
  const zMax = spec.sections[spec.sections.length - 1].z;

  const verts: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let s = 0; s <= stations; s++) {
    const u = s / stations;
    const z = zMin + (zMax - zMin) * u;
    const sec = sampleHullSectionAt(spec.sections, z);

    const dzF = Math.abs(z - spec.wheelZFront);
    const dzR = Math.abs(z - spec.wheelZRear);
    const midY = (sec.sillY + sec.shoulderY) * 0.50;
    const rawArchTopY = spec.wheelArchTopY ?? (spec.rideHeight + spec.wheelArchHeight);
    const archTopY = Math.min(sec.shoulderY - 0.032, rawArchTopY);

    let archFactor: number;
    let archLipY: number;
    if (spec.wheelCenterY !== undefined && spec.unitLength) {
      const fArch = evalMetricArchLipY(
        dzF,
        spec.wheelArchRadius,
        spec.unitLength,
        spec.wheelCenterY,
        archTopY,
        sec.sillY,
      );
      const rArch = evalMetricArchLipY(
        dzR,
        spec.wheelArchRadius,
        spec.unitLength,
        spec.wheelCenterY,
        archTopY,
        sec.sillY,
      );
      if (fArch.lipY >= rArch.lipY) {
        archFactor = fArch.factor;
        archLipY = fArch.lipY;
      } else {
        archFactor = rArch.factor;
        archLipY = rArch.lipY;
      }
    } else {
      archFactor = Math.max(
        evalWheelArchCurve(dzF, spec.wheelArchRadius),
        evalWheelArchCurve(dzR, spec.wheelArchRadius),
      );
      archLipY = sec.sillY + archFactor * Math.max(0, archTopY - sec.sillY);
    }

    // Gentle fender flare swelling smoothly around each axle
    const flareF = Math.exp(-Math.pow(dzF / (spec.wheelArchRadius * 1.35), 2));
    const flareR = Math.exp(-Math.pow(dzR / (spec.wheelArchRadius * 1.35), 2));
    const flare = spec.fenderFlare * Math.max(flareF, flareR);

    const exp = 2.0 + (1 - sec.roundness) * 3.6;
    const invExp = 2.0 / exp;

    for (let r = 0; r < radial; r++) {
      const theta = (r / radial) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      const ux = Math.sign(sinT) * Math.pow(Math.abs(sinT), invExp);
      const uy = Math.sign(cosT) * Math.pow(Math.abs(cosT), invExp);

      // Undistorted smooth hull cross-section
      let yBase: number;
      let xScale = 1.0;
      if (uy >= 0) {
        const crownMix = Math.pow(uy, 1.55);
        yBase = midY + uy * (sec.shoulderY - midY) + crownMix * (sec.crownY - sec.shoulderY);
        xScale = 1.0 - uy * sec.tumblehome;
      } else {
        yBase = midY + uy * (midY - sec.sillY);
        xScale = 1.0 - Math.max(0, -uy - 0.55) * 0.14;
      }

      // Flare only on upper outer fender belt; never pinch doors or hood
      const sideBand = Math.max(0, Math.min(1, (Math.abs(sinT) - 0.55) / 0.35)) * (cosT < 0.65 ? 1 : 0);
      const halfW = sec.halfWidth + flare * (0.28 + 0.32 * sideBand);

      let y = yBase;
      if (archFactor > 0.005 && cosT < 0.52) {
        const sinAbs = Math.abs(sinT);
        const outerLipMask =
          sinAbs <= 0.34
            ? 0
            : sinAbs >= 0.62
              ? 1
              : (() => {
                  const t = (sinAbs - 0.34) / 0.28;
                  return t * t * (3 - 2 * t);
                })();
        const topFade =
          cosT <= 0.22
            ? 1
            : (() => {
                const t = (0.52 - cosT) / 0.30;
                return t * t * (3 - 2 * t);
              })();
        const liftBlend = outerLipMask * topFade;
        if (liftBlend > 0.001 && y < archLipY) {
          y = y + (archLipY - y) * liftBlend;
        }
        // Tuck inner wheelhouse tub inward beneath the lifted arch opening
        if (yBase < archLipY && cosT < 0.25) {
          const recessMask = (1 - outerLipMask) * Math.min(1, (archLipY - yBase) / 0.16);
          xScale = xScale * (1 - recessMask * 0.48);
        }
      }

      const x = ux * halfW * xScale;
      verts.push(x, y, z);
      uvs.push(Math.max(0, Math.min(1, x + 0.5)), Math.max(0, Math.min(1, z + 0.5)));
    }
  }

  for (let s = 0; s < stations; s++) {
    const rowA = s * radial;
    const rowB = (s + 1) * radial;
    for (let r = 0; r < radial; r++) {
      const rNext = (r + 1) % radial;
      const a0 = rowA + r;
      const a1 = rowA + rNext;
      const b0 = rowB + r;
      const b1 = rowB + rNext;
      indices.push(a0, b0, b1);
      indices.push(a0, b1, a1);
    }
  }

  // Rear & Front center cap vertices (chamfered closed shell, outward normals)
  const rearSec = spec.sections[0];
  const frontSec = spec.sections[spec.sections.length - 1];
  const capOffset = spec.isMetricY ? 0.0005 : 0.004;
  const rearCenterIdx = verts.length / 3;
  verts.push(0, (rearSec.sillY + rearSec.shoulderY) * 0.52, zMin - capOffset);
  uvs.push(0.5, 0.0);
  for (let r = 0; r < radial; r++) {
    const rNext = (r + 1) % radial;
    indices.push(rearCenterIdx, r, rNext);
  }

  const frontRingOffset = stations * radial;
  const frontCenterIdx = verts.length / 3;
  verts.push(0, (frontSec.sillY + frontSec.shoulderY) * 0.52, zMax + capOffset);
  uvs.push(0.5, 1.0);
  for (let r = 0; r < radial; r++) {
    const rNext = (r + 1) % radial;
    indices.push(frontCenterIdx, frontRingOffset + rNext, frontRingOffset + r);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function clampNum(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothStep(edge0: number, edge1: number, x: number): number {
  const t = clampNum((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Builds a per-car BodyTypeParamSpec combining real-world inspired metric
 * dimensions with bespoke hood, greenhouse roofline, fender, splitter and
 * bumper profile overrides on top of the base body-type template.
 */
export function buildCarHullSpec(bodyTypeRaw: string, shape: CarShapeSpec): BodyTypeParamSpec {
  const bodyType = normalizeBodyType(bodyTypeRaw);
  const base = BODY_TYPE_SPECS[bodyType] ?? BODY_TYPE_SPECS.coupe;
  const { dim, profile } = shape;

  const isBus = bodyType === 'bus';
  const isTruck = bodyType === 'truck';
  const isVan = bodyType === 'van';
  const isPickup = bodyType === 'pickup';
  const isUtilityCab = isBus || isTruck || isVan;

  let baseMaxY = base.rideHeight + 0.8;
  for (const s of base.sections) {
    if (s.crownY > baseMaxY) baseMaxY = s.crownY;
  }
  for (const c of base.canopy) {
    if (c.roofY > baseMaxY) baseMaxY = c.roofY;
  }

  const targetTopY = isBus ? dim.height - 0.06 : isTruck ? dim.height * 0.92 : dim.height;
  const yScale = (targetTopY - dim.rideHeight) / Math.max(0.3, baseMaxY - base.rideHeight);
  const mapY = (y: number): number => dim.rideHeight + (y - base.rideHeight) * yScale;

  const archGap = profile.archGap ?? 0.05;
  const wheelCenterY = dim.wheelRadius;
  const wheelArchTopY = 2 * dim.wheelRadius + archGap;
  const wheelZFront = clampNum(0.5 - dim.frontOverhang / Math.max(0.5, dim.length), 0.14, 0.43);
  const wheelZRear = clampNum(-0.5 + dim.rearOverhang / Math.max(0.5, dim.length), -0.43, -0.14);
  const wheelArchRadius = clampNum((dim.wheelRadius + archGap) / Math.max(0.5, dim.length), 0.055, 0.165);

  const cowlZ = isUtilityCab
    ? clampNum(0.5 - profile.hoodLength * 0.72, 0.20, 0.46)
    : clampNum(0.5 - profile.hoodLength * 0.78, 0.16, 0.41);

  const sections: HullCrossSection[] = base.sections.map((src) => {
    const z = src.z;
    let sillY = mapY(src.sillY);
    if (Math.abs(z) <= 0.34) {
      sillY = Math.max(dim.rideHeight, sillY);
    }

    let shoulderY = mapY(src.shoulderY);
    let crownY = mapY(src.crownY);
    let halfWidth = src.halfWidth;
    let roundness = src.roundness;
    let tumblehome = src.tumblehome;

    // Shoulder beltline offset (strongest along cabin flanks, softens at extreme tips)
    const tipFade = 1 - 0.55 * smoothStep(0.42, 0.5, Math.abs(z));
    shoulderY += profile.shoulderHeight * tipFade;
    crownY += profile.shoulderHeight * tipFade;

    // Hood height & longitudinal hood length taper
    if (!isUtilityCab && z >= cowlZ - 0.08) {
      const hoodBlend = smoothStep(cowlZ - 0.08, cowlZ + 0.04, z) * (1 - 0.45 * smoothStep(0.44, 0.5, z));
      shoulderY += profile.hoodHeight * hoodBlend;
      crownY += profile.hoodHeight * 1.15 * hoodBlend;
      // Shorter hoodLength drops hood earlier; longer hood carries beltline farther forward
      const noseDropStart = Math.max(cowlZ + 0.04, 0.38 - (0.30 - profile.hoodLength) * 0.38);
      if (z > noseDropStart) {
        const dropW = smoothStep(noseDropStart, 0.5, z);
        const noseDrop = profile.bumperShape === 'wedge' ? 0.065 : profile.bumperShape === 'blunt' ? 0.01 : 0.032;
        shoulderY -= noseDrop * dropW;
        crownY -= noseDrop * 0.9 * dropW;
      }
    }

    // Rear deck tail kick / integrated ducktail spoiler
    if (!isUtilityCab && !isPickup && profile.roofline !== 'hatch' && profile.roofline !== 'estate' && z <= -0.30) {
      const tailW = smoothStep(-0.28, -0.46, z) * (1 - 0.25 * smoothStep(-0.485, -0.5, z));
      shoulderY += profile.tailKick * 0.72 * tailW;
      crownY += profile.tailKick * tailW;
    }

    // Bumper shape sculpting at front (z >= 0.38) & rear (z <= -0.40)
    const frontW = smoothStep(0.36, 0.5, z);
    const rearW = smoothStep(-0.38, -0.5, z);
    if (profile.bumperShape === 'wedge') {
      halfWidth *= 1 - 0.10 * frontW;
      roundness += 0.10 * frontW + 0.05 * rearW;
      shoulderY -= 0.055 * frontW;
      crownY -= 0.05 * frontW;
      tumblehome += 0.04 * frontW;
    } else if (profile.bumperShape === 'blunt') {
      halfWidth *= 1 + 0.055 * Math.max(frontW, rearW);
      roundness -= 0.12 * Math.max(frontW, rearW);
      shoulderY += 0.045 * frontW;
      crownY += 0.04 * frontW;
    } else if (profile.bumperShape === 'chiseled') {
      roundness -= 0.07 * Math.max(frontW, rearW);
      halfWidth *= 1 - 0.035 * frontW;
    } else if (profile.bumperShape === 'tucked') {
      halfWidth *= 1 - 0.06 * Math.max(frontW, rearW);
      sillY += 0.032 * Math.max(frontW, rearW);
      roundness += 0.06 * Math.max(frontW, rearW);
    } else {
      // rounded
      roundness += 0.06 * Math.max(frontW, rearW);
    }

    // Front splitter / skidplate approach sculpt
    if (z >= 0.42) {
      const splitW = smoothStep(0.42, 0.5, z);
      if (profile.frontSplitter === 'aggressive') {
        sillY -= 0.025 * splitW;
      } else if (profile.frontSplitter === 'skidplate') {
        sillY += 0.042 * splitW;
      } else if (profile.frontSplitter === 'lip') {
        sillY -= 0.012 * splitW;
      }
    }

    // Ensure enough fender sheet-metal above both wheel arches
    const nearFrontAxle = Math.abs(z - wheelZFront) < wheelArchRadius * 1.32;
    const nearRearAxle = Math.abs(z - wheelZRear) < wheelArchRadius * 1.32;
    if (nearFrontAxle || nearRearAxle) {
      const minFenderShoulder = wheelArchTopY + 0.042;
      if (shoulderY < minFenderShoulder) {
        const delta = minFenderShoulder - shoulderY;
        shoulderY = minFenderShoulder;
        crownY = Math.max(crownY + delta * 0.85, shoulderY + 0.012);
      }
    }

    // Invariant safety clamps (never invert sill/shoulder/crown)
    sillY = Math.max(0.06, sillY);
    shoulderY = Math.max(sillY + 0.16, shoulderY);
    crownY = Math.max(shoulderY + 0.008, crownY);
    halfWidth = clampNum(halfWidth, 0.24, 0.50);
    roundness = clampNum(roundness, 0.14, 0.88);
    tumblehome = clampNum(tumblehome, 0.02, 0.28);

    return { z, halfWidth, sillY, shoulderY, crownY, roundness, tumblehome };
  });

  // Build non-self-intersecting canopy stations with profile overrides
  let canopy: CanopySection[];
  if (isUtilityCab || isPickup) {
    const rawCanopy = base.canopy.map((c) => ({
      z: c.z,
      halfWidth: c.halfWidth,
      baseY: mapY(c.baseY),
      roofY: mapY(c.roofY),
      roundness: c.roundness,
      tumblehome: c.tumblehome,
    }));
    // Apply windshield rake shift on front two stations
    const lastIdx = rawCanopy.length - 1;
    if (lastIdx >= 2) {
      const rakeDelta = clampNum((profile.windshieldRake - 0.07) * 0.45, -0.05, 0.05);
      rawCanopy[lastIdx].z = clampNum(rawCanopy[lastIdx].z + rakeDelta * 0.5, rawCanopy[lastIdx - 2].z + 0.05, 0.485);
      rawCanopy[lastIdx - 1].z = clampNum(
        rawCanopy[lastIdx - 1].z - rakeDelta * 0.5,
        rawCanopy[lastIdx - 2].z + 0.025,
        rawCanopy[lastIdx].z - 0.022,
      );
    }
    // Enforce roof peak matches targetTopY and tuck baseY inside hull shoulder
    let maxRoof = -Infinity;
    for (const c of rawCanopy) if (c.roofY > maxRoof) maxRoof = c.roofY;
    const roofFix = targetTopY - maxRoof;
    canopy = rawCanopy.map((c, idx) => {
      const hullAtZ = sampleHullSectionAt(sections, c.z);
      const baseY = Math.min(c.baseY, hullAtZ.shoulderY - 0.02);
      const peakWeight = idx <= lastIdx - 1 ? 1.0 : 0.35;
      const roofY = Math.max(baseY + 0.06, c.roofY + roofFix * peakWeight);
      return { ...c, baseY, roofY };
    });
  } else {
    const z5 = clampNum(cowlZ, 0.14, 0.40);
    const rake = clampNum(profile.windshieldRake, 0.05, 0.175);
    const z3 = clampNum(z5 - rake, -0.04, z5 - 0.05);
    const z4 = (z3 + z5) * 0.52;

    let z1: number;
    let z0: number;
    if (profile.roofline === 'estate') {
      z1 = clampNum(Math.min(z3 - 0.46, -0.32), -0.39, z3 - 0.18);
      z0 = clampNum(z1 - clampNum(profile.cPillarAngle, 0.04, 0.12), -0.475, z1 - 0.035);
    } else if (profile.roofline === 'hatch') {
      z1 = clampNum(Math.min(z3 - 0.36, -0.22), -0.37, z3 - 0.14);
      z0 = clampNum(z1 - clampNum(profile.cPillarAngle, 0.04, 0.13), -0.46, z1 - 0.035);
    } else if (profile.roofline === 'fastback') {
      z1 = clampNum(profile.roofPeakPos - 0.09, -0.25, z3 - 0.06);
      z0 = clampNum(z1 - clampNum(profile.cPillarAngle, 0.10, 0.25), -0.435, z1 - 0.055);
    } else {
      z1 = clampNum(profile.roofPeakPos - 0.10, -0.27, z3 - 0.07);
      z0 = clampNum(z1 - clampNum(profile.cPillarAngle, 0.06, 0.17), -0.40, z1 - 0.045);
    }
    const z2 = clampNum(profile.roofPeakPos, z1 + 0.025, z3 - 0.025);

    const zArr = [z0, z1, z2, z3, z4, z5];
    for (let i = 1; i < zArr.length; i++) {
      if (zArr[i] < zArr[i - 1] + 0.022) zArr[i] = zArr[i - 1] + 0.022;
    }

    const baseRoofW = base.canopy[Math.min(2, base.canopy.length - 1)]?.halfWidth ?? 0.34;
    const baseRound = base.canopy[Math.min(2, base.canopy.length - 1)]?.roundness ?? 0.50;
    const baseTumble = base.canopy[Math.min(2, base.canopy.length - 1)]?.tumblehome ?? 0.21;
    const widthWeights = [0.89, 0.985, 1.0, 0.985, 0.94, 0.88];

    const hAt = (idx: number): number => sampleHullSectionAt(sections, zArr[idx]).shoulderY;
    const bAt = (idx: number): number => Math.min(hAt(idx) - 0.035, targetTopY - 0.09);

    const rPeak = Math.max(bAt(2) + 0.08, targetTopY);
    const isLongRoof = profile.roofline === 'estate' || profile.roofline === 'hatch';
    const isFastback = profile.roofline === 'fastback';

    const roofTargets = [
      // z0 rear base
      isLongRoof
        ? bAt(0) + (rPeak - bAt(0)) * 0.34
        : bAt(0) + Math.min(0.11, (rPeak - bAt(0)) * 0.22),
      // z1 rear roof edge
      isLongRoof ? rPeak - 0.015 : isFastback ? rPeak - 0.082 : rPeak - 0.042,
      // z2 roof apex
      rPeak,
      // z3 front roof header
      rPeak - (isLongRoof ? 0.018 : 0.030),
      // z4 mid windshield
      bAt(4) + (rPeak - bAt(4)) * 0.56,
      // z5 cowl base
      bAt(5) + Math.min(0.09, (rPeak - bAt(5)) * 0.22),
    ];

    canopy = zArr.map((z, idx) => {
      const baseY = Math.max(dim.rideHeight + 0.14, bAt(idx));
      const roofY = Math.max(baseY + 0.055, roofTargets[idx]);
      const roundness = clampNum(baseRound + (idx === 0 || idx === 5 ? 0.08 : 0), 0.28, 0.78);
      const tumblehome = clampNum(
        baseTumble * (idx === 0 || idx === 5 ? 0.78 : 1.0) * (isLongRoof ? 0.88 : 1.0),
        0.10,
        0.28,
      );
      return {
        z,
        halfWidth: baseRoofW * widthWeights[idx],
        baseY,
        roofY,
        roundness,
        tumblehome,
      };
    });
  }

  return {
    id: `${bodyType}:${dim.id}`,
    naturalBh: base.naturalBh,
    tireScale: base.tireScale,
    rideHeight: dim.rideHeight,
    hoodLength: profile.hoodLength,
    fenderFlare: profile.fenderFlare,
    wheelZFront,
    wheelZRear,
    wheelArchRadius,
    wheelArchHeight: dim.wheelRadius + archGap,
    wheelCenterY,
    wheelArchTopY,
    unitLength: dim.length,
    isMetricY: true,
    profile,
    hasCargoStep: base.hasCargoStep,
    sections,
    canopy,
  };
}

function buildLoftedCanopyGeometry(
  spec: BodyTypeParamSpec,
  stations: number,
  radial: number,
): THREE.BufferGeometry {
  const zMin = spec.canopy[0].z;
  const zMax = spec.canopy[spec.canopy.length - 1].z;

  const verts: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let s = 0; s <= stations; s++) {
    const u = s / stations;
    const z = zMin + (zMax - zMin) * u;
    const sec = sampleCanopyAt(spec.canopy, z);
    const midY = (sec.baseY + sec.roofY) * 0.5;
    const exp = 2.0 + (1 - sec.roundness) * 3.0;
    const invExp = 2.0 / exp;

    for (let r = 0; r < radial; r++) {
      const theta = (r / radial) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      const ux = Math.sign(sinT) * Math.pow(Math.abs(sinT), invExp);
      const uy = Math.sign(cosT) * Math.pow(Math.abs(cosT), invExp);
      const xScale = uy >= 0 ? 1 - uy * sec.tumblehome : 1.0;
      const x = ux * sec.halfWidth * xScale;
      const y = uy >= 0 ? midY + uy * (sec.roofY - midY) : midY + uy * (midY - sec.baseY);
      verts.push(x, y, z);
      uvs.push(Math.max(0, Math.min(1, x + 0.5)), Math.max(0, Math.min(1, z + 0.5)));
    }
  }

  for (let s = 0; s < stations; s++) {
    const rowA = s * radial;
    const rowB = (s + 1) * radial;
    for (let r = 0; r < radial; r++) {
      const rNext = (r + 1) % radial;
      indices.push(rowA + r, rowB + r, rowB + rNext);
      indices.push(rowA + r, rowB + rNext, rowA + rNext);
    }
  }

  const capOffset = spec.isMetricY ? 0.0005 : 0.002;
  const rearIdx = verts.length / 3;
  verts.push(0, (spec.canopy[0].baseY + spec.canopy[0].roofY) * 0.5, zMin - capOffset);
  uvs.push(0.5, 0.25);
  for (let r = 0; r < radial; r++) {
    indices.push(rearIdx, r, (r + 1) % radial);
  }

  const lastRow = stations * radial;
  const frontIdx = verts.length / 3;
  const lastSec = spec.canopy[spec.canopy.length - 1];
  verts.push(0, (lastSec.baseY + lastSec.roofY) * 0.5, zMax + capOffset);
  uvs.push(0.5, 0.75);
  for (let r = 0; r < radial; r++) {
    indices.push(frontIdx, lastRow + ((r + 1) % radial), lastRow + r);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

const ARCH_LINER_CACHE = new Map<number, THREE.BufferGeometry>();
function getArchLinerGeometry(segments: number): THREE.BufferGeometry {
  const existing = ARCH_LINER_CACHE.get(segments);
  if (existing) return existing;
  // Open-ended arch drum along X-axis curving over +Y (y >= 0, z in [-r, +r])
  const geo = new THREE.CylinderGeometry(0.46, 0.46, 0.36, segments, 1, true, 0, Math.PI);
  geo.rotateZ(Math.PI / 2);
  ARCH_LINER_CACHE.set(segments, geo);
  return geo;
}

const HULL_PACK_CACHE = new Map<string, LoftedHullPack>();
const LOD2_HULL_CACHE = new Map<string, LoftedHullPack>();

function measureGeometryBounds(
  hullGeo: THREE.BufferGeometry,
  canopyGeo: THREE.BufferGeometry,
): { rawHalfWidth: number; rawLength: number; rawMinY: number; rawMaxY: number } {
  const hullPos = hullGeo.attributes.position as THREE.BufferAttribute;
  let maxAbsX = 0;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < hullPos.count; i++) {
    const ax = Math.abs(hullPos.getX(i));
    const y = hullPos.getY(i);
    const z = hullPos.getZ(i);
    if (ax > maxAbsX) maxAbsX = ax;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const canPos = canopyGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < canPos.count; i++) {
    const y = canPos.getY(i);
    if (y > maxY) maxY = y;
  }
  return {
    rawHalfWidth: Math.max(0.1, maxAbsX),
    rawLength: Math.max(0.1, maxZ - minZ),
    rawMinY: minY,
    rawMaxY: maxY,
  };
}

function computePackMeta(
  bodyType: string,
  spec: BodyTypeParamSpec,
  hullGeo: THREE.BufferGeometry,
  canopyGeo: THREE.BufferGeometry,
  archLinerGeo: THREE.BufferGeometry,
): LoftedHullPack {
  let roofY = 0;
  let sumZ = 0;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let baseY = Infinity;
  let maxW = 0;
  for (const c of spec.canopy) {
    if (c.roofY > roofY) roofY = c.roofY;
    if (c.z < minZ) minZ = c.z;
    if (c.z > maxZ) maxZ = c.z;
    if (c.baseY < baseY) baseY = c.baseY;
    if (c.halfWidth > maxW) maxW = c.halfWidth;
    sumZ += c.z;
  }
  const cabinZ = sumZ / spec.canopy.length;

  const frontSec = sampleHullSectionAt(spec.sections, 0.475);
  const rearSec = sampleHullSectionAt(spec.sections, -0.475);
  const hullTris = hullGeo.index ? Math.round(hullGeo.index.count / 3) : 0;
  const canopyTris = canopyGeo.index ? Math.round(canopyGeo.index.count / 3) : 0;
  const rawBounds = measureGeometryBounds(hullGeo, canopyGeo);

  return {
    bodyType,
    hullGeo,
    canopyGeo,
    archLinerGeo,
    spec,
    roofY: Math.max(roofY, rawBounds.rawMaxY),
    cabinZ,
    rawHalfWidth: rawBounds.rawHalfWidth,
    rawLength: rawBounds.rawLength,
    rawMinY: rawBounds.rawMinY,
    rawMaxY: rawBounds.rawMaxY,
    canopyBounds: { minZ, maxZ, baseY, roofY, halfWidth: maxW },
    frontAnchor: {
      halfWidth: frontSec.halfWidth,
      sillY: frontSec.sillY,
      shoulderY: frontSec.shoulderY,
      z: frontSec.z,
    },
    rearAnchor: {
      halfWidth: rearSec.halfWidth,
      sillY: rearSec.sillY,
      shoulderY: rearSec.shoulderY,
      z: rearSec.z,
    },
    hullTris,
    canopyTris,
  };
}

export function getLoftedHull(
  sil: string,
  quality: QualityPreset = 'medium',
  tier: 'hero' | 'fleet' = 'hero',
  shapeSpec?: CarShapeSpec,
): LoftedHullPack {
  const bodyType = normalizeBodyType(sil);
  const specId = shapeSpec ? shapeSpec.dim.id : bodyType;
  const key = `${specId}:${bodyType}:${tier}:${quality}`;
  const cached = HULL_PACK_CACHE.get(key);
  if (cached) return cached;

  const spec = shapeSpec
    ? buildCarHullSpec(bodyType, shapeSpec)
    : (BODY_TYPE_SPECS[bodyType] ?? BODY_TYPE_SPECS.coupe);
  const cfg = TUNING.hullLod[tier][quality];
  const hullGeo = buildLoftedBodyGeometry(spec, cfg.stations, cfg.radial);
  const canopyGeo = buildLoftedCanopyGeometry(spec, cfg.canopyStations, cfg.canopyRadial);
  const archLinerGeo = getArchLinerGeometry(
    tier === 'hero' ? (quality === 'high' || quality === 'ultra' ? 18 : 12) : 8,
  );
  const pack = computePackMeta(bodyType, spec, hullGeo, canopyGeo, archLinerGeo);
  HULL_PACK_CACHE.set(key, pack);
  return pack;
}

export function getLod2LoftedHull(sil: string, shapeSpec?: CarShapeSpec): LoftedHullPack {
  const bodyType = normalizeBodyType(sil);
  const key = shapeSpec ? `${shapeSpec.dim.id}:${bodyType}` : bodyType;
  const cached = LOD2_HULL_CACHE.get(key);
  if (cached) return cached;

  const spec = shapeSpec
    ? buildCarHullSpec(bodyType, shapeSpec)
    : (BODY_TYPE_SPECS[bodyType] ?? BODY_TYPE_SPECS.coupe);
  // 18x10 lofted hull = 380 tris, matching LOD1 silhouette contours cleanly at ~300-500 tris
  const hullGeo = buildLoftedBodyGeometry(spec, 18, 10);
  const canopyGeo = buildLoftedCanopyGeometry(spec, 6, 8);
  const archLinerGeo = getArchLinerGeometry(6);
  const pack = computePackMeta(bodyType, spec, hullGeo, canopyGeo, archLinerGeo);
  LOD2_HULL_CACHE.set(key, pack);
  return pack;
}

export function clearLoftedHullCache(): void {
  HULL_PACK_CACHE.clear();
  LOD2_HULL_CACHE.clear();
}

export interface HullValidationResult {
  ok: boolean;
  minSectionZStep: number;
  minCanopyZStep: number;
  minRingArea: number;
  reason?: string;
}

function checkLoftRingConsistency(
  geo: THREE.BufferGeometry,
  stations: number,
  radial: number,
): { ok: boolean; minArea: number; reason?: string } {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  let minArea = Infinity;
  let prevZ = -Infinity;
  for (let s = 0; s <= stations; s++) {
    const base = s * radial;
    const z = pos.getZ(base);
    if (s > 0 && z <= prevZ + 1e-5) {
      return { ok: false, minArea: 0, reason: `Non-increasing ring z at station ${s}: ${z} <= ${prevZ}` };
    }
    prevZ = z;
    // Signed shoelace area in XY plane verifies non-self-intersecting loop
    let area2 = 0;
    for (let r = 0; r < radial; r++) {
      const i0 = base + r;
      const i1 = base + ((r + 1) % radial);
      area2 += pos.getX(i0) * pos.getY(i1) - pos.getX(i1) * pos.getY(i0);
    }
    const absArea = Math.abs(area2) * 0.5;
    if (absArea < minArea) minArea = absArea;
    if (area2 >= -1e-4 && area2 <= 1e-4) {
      return { ok: false, minArea: absArea, reason: `Degenerate ring area at station ${s}: ${absArea}` };
    }
  }
  return { ok: true, minArea };
}

export function validateLoftedHullPack(
  pack: LoftedHullPack,
  quality: QualityPreset = 'medium',
  tier: 'hero' | 'fleet' = 'hero',
): HullValidationResult {
  const { spec } = pack;
  let minSectionZStep = Infinity;
  for (let i = 1; i < spec.sections.length; i++) {
    const dz = spec.sections[i].z - spec.sections[i - 1].z;
    if (dz < minSectionZStep) minSectionZStep = dz;
    if (dz <= 0) {
      return {
        ok: false,
        minSectionZStep,
        minCanopyZStep: 0,
        minRingArea: 0,
        reason: `Section z not strictly increasing at ${i}: ${spec.sections[i].z} <= ${spec.sections[i - 1].z}`,
      };
    }
  }
  for (const s of spec.sections) {
    if (s.sillY >= s.shoulderY || s.crownY < s.shoulderY - 0.05 || s.halfWidth <= 0.05) {
      return {
        ok: false,
        minSectionZStep,
        minCanopyZStep: 0,
        minRingArea: 0,
        reason: `Inverted section at z=${s.z}`,
      };
    }
  }
  let minCanopyZStep = Infinity;
  for (let i = 1; i < spec.canopy.length; i++) {
    const dz = spec.canopy[i].z - spec.canopy[i - 1].z;
    if (dz < minCanopyZStep) minCanopyZStep = dz;
    if (dz <= 0) {
      return {
        ok: false,
        minSectionZStep,
        minCanopyZStep,
        minRingArea: 0,
        reason: `Canopy z not strictly increasing at ${i}`,
      };
    }
  }
  for (const c of spec.canopy) {
    if (c.baseY >= c.roofY || c.halfWidth <= 0.05) {
      return {
        ok: false,
        minSectionZStep,
        minCanopyZStep,
        minRingArea: 0,
        reason: `Inverted canopy at z=${c.z}`,
      };
    }
  }

  const cfg = TUNING.hullLod[tier][quality];
  const hullCheck = checkLoftRingConsistency(pack.hullGeo, cfg.stations, cfg.radial);
  if (!hullCheck.ok) {
    return {
      ok: false,
      minSectionZStep,
      minCanopyZStep,
      minRingArea: hullCheck.minArea,
      reason: `Hull: ${hullCheck.reason}`,
    };
  }
  const canCheck = checkLoftRingConsistency(pack.canopyGeo, cfg.canopyStations, cfg.canopyRadial);
  if (!canCheck.ok) {
    return {
      ok: false,
      minSectionZStep,
      minCanopyZStep,
      minRingArea: canCheck.minArea,
      reason: `Canopy: ${canCheck.reason}`,
    };
  }

  return {
    ok: true,
    minSectionZStep,
    minCanopyZStep,
    minRingArea: Math.min(hullCheck.minArea, canCheck.minArea),
  };
}

export function drawPanelSeamsOnContext(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(12, 14, 20, 0.28)';
  ctx.lineWidth = Math.max(1, w * 0.0045);

  // Hood shutline (CanvasTexture flipY=true: top canvas y=0..0.32 -> v=0.68..1.0 -> front z=+0.18..+0.50)
  ctx.beginPath();
  ctx.moveTo(w * 0.25, h * 0.06);
  ctx.lineTo(w * 0.26, h * 0.28);
  ctx.lineTo(w * 0.74, h * 0.28);
  ctx.lineTo(w * 0.75, h * 0.06);
  ctx.stroke();

  // Crisp constant-z door shutlines on outer flank edges
  ctx.beginPath();
  ctx.moveTo(w * 0.02, h * 0.37);
  ctx.lineTo(w * 0.09, h * 0.37);
  ctx.moveTo(w * 0.91, h * 0.37);
  ctx.lineTo(w * 0.98, h * 0.37);
  ctx.moveTo(w * 0.02, h * 0.64);
  ctx.lineTo(w * 0.09, h * 0.64);
  ctx.moveTo(w * 0.91, h * 0.64);
  ctx.lineTo(w * 0.98, h * 0.64);
  ctx.stroke();

  // Rear decklid shutline (bottom canvas y=0.73..0.93 -> v=0.07..0.27 -> rear z=-0.43..-0.23)
  ctx.beginPath();
  ctx.moveTo(w * 0.26, h * 0.92);
  ctx.lineTo(w * 0.27, h * 0.74);
  ctx.lineTo(w * 0.73, h * 0.74);
  ctx.lineTo(w * 0.74, h * 0.92);
  ctx.stroke();
  ctx.restore();
}

export function applyHullDamageDeform(
  hullMesh: THREE.Mesh,
  baseGeo: THREE.BufferGeometry,
  hp: number,
  seed = 1,
): void {
  const ud = hullMesh.userData as {
    baseGeo?: THREE.BufferGeometry;
    damagedGeo?: THREE.BufferGeometry;
    lastDeformBucket?: number;
  };
  ud.baseGeo = baseGeo;
  const bucket = hp >= 95 ? 0 : Math.min(4, Math.ceil((100 - hp) / 22));
  if (ud.lastDeformBucket === bucket) return;
  ud.lastDeformBucket = bucket;

  if (bucket === 0) {
    if (ud.damagedGeo) {
      hullMesh.geometry = baseGeo;
      ud.damagedGeo.dispose();
      ud.damagedGeo = undefined;
    }
    return;
  }

  const dmgGeo = ud.damagedGeo ?? baseGeo.clone();
  ud.damagedGeo = dmgGeo;
  const basePos = baseGeo.attributes.position as THREE.BufferAttribute;
  const dstPos = dmgGeo.attributes.position as THREE.BufferAttribute;
  const dentAmt = bucket * 0.014;
  for (let i = 0; i < basePos.count; i++) {
    const x = basePos.getX(i);
    const y = basePos.getY(i);
    const z = basePos.getZ(i);
    if (Math.abs(z) > 0.36 || Math.abs(x) > 0.38) {
      const ripple = Math.sin(z * 29 + x * 23 + seed * 7.1) * 0.5 + 0.5;
      const push = ripple * dentAmt;
      dstPos.setXYZ(
        i,
        x - Math.sign(x || 1) * push * 0.85,
        y - ripple * dentAmt * 0.35,
        z - Math.sign(z || 1) * push * 0.6,
      );
    } else {
      dstPos.setXYZ(i, x, y, z);
    }
  }
  dstPos.needsUpdate = true;
  dmgGeo.computeVertexNormals();
  hullMesh.geometry = dmgGeo;
}
