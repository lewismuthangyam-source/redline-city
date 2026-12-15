import * as THREE from 'three';
import { TUNING } from './constants';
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
    const archFactor = Math.max(
      evalWheelArchCurve(dzF, spec.wheelArchRadius),
      evalWheelArchCurve(dzR, spec.wheelArchRadius),
    );

    // Gentle fender flare swelling smoothly around each axle
    const flareF = Math.exp(-Math.pow(dzF / (spec.wheelArchRadius * 1.35), 2));
    const flareR = Math.exp(-Math.pow(dzR / (spec.wheelArchRadius * 1.35), 2));
    const flare = spec.fenderFlare * Math.max(flareF, flareR);

    const midY = (sec.sillY + sec.shoulderY) * 0.50;
    const archTopY = Math.min(sec.shoulderY - 0.05, spec.rideHeight + spec.wheelArchHeight);
    const archLipY = sec.sillY + archFactor * Math.max(0, archTopY - sec.sillY);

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
  const rearCenterIdx = verts.length / 3;
  verts.push(0, (rearSec.sillY + rearSec.shoulderY) * 0.52, zMin - 0.004);
  uvs.push(0.5, 0.0);
  for (let r = 0; r < radial; r++) {
    const rNext = (r + 1) % radial;
    indices.push(rearCenterIdx, r, rNext);
  }

  const frontRingOffset = stations * radial;
  const frontCenterIdx = verts.length / 3;
  verts.push(0, (frontSec.sillY + frontSec.shoulderY) * 0.52, zMax + 0.004);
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

  const rearIdx = verts.length / 3;
  verts.push(0, (spec.canopy[0].baseY + spec.canopy[0].roofY) * 0.5, zMin - 0.002);
  uvs.push(0.5, 0.25);
  for (let r = 0; r < radial; r++) {
    indices.push(rearIdx, r, (r + 1) % radial);
  }

  const lastRow = stations * radial;
  const frontIdx = verts.length / 3;
  const lastSec = spec.canopy[spec.canopy.length - 1];
  verts.push(0, (lastSec.baseY + lastSec.roofY) * 0.5, zMax + 0.002);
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

export function getLoftedHull(
  sil: string,
  quality: QualityPreset = 'medium',
  tier: 'hero' | 'fleet' = 'hero',
): LoftedHullPack {
  const bodyType = normalizeBodyType(sil);
  const key = `${bodyType}:${tier}:${quality}`;
  const cached = HULL_PACK_CACHE.get(key);
  if (cached) return cached;

  const spec = BODY_TYPE_SPECS[bodyType] ?? BODY_TYPE_SPECS.coupe;
  const cfg = TUNING.hullLod[tier][quality];
  const hullGeo = buildLoftedBodyGeometry(spec, cfg.stations, cfg.radial);
  const canopyGeo = buildLoftedCanopyGeometry(spec, cfg.canopyStations, cfg.canopyRadial);
  const archLinerGeo = getArchLinerGeometry(tier === 'hero' ? (quality === 'high' ? 18 : 12) : 8);

  let roofY = 1.24;
  let sumZ = 0;
  for (const c of spec.canopy) {
    if (c.roofY > roofY) roofY = c.roofY;
    sumZ += c.z;
  }
  const cabinZ = sumZ / spec.canopy.length;

  const frontSec = sampleHullSectionAt(spec.sections, 0.475);
  const rearSec = sampleHullSectionAt(spec.sections, -0.475);
  const hullTris = hullGeo.index ? Math.round(hullGeo.index.count / 3) : 0;
  const canopyTris = canopyGeo.index ? Math.round(canopyGeo.index.count / 3) : 0;

  const pack: LoftedHullPack = {
    bodyType,
    hullGeo,
    canopyGeo,
    archLinerGeo,
    spec,
    roofY,
    cabinZ,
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
  HULL_PACK_CACHE.set(key, pack);
  return pack;
}

export function clearLoftedHullCache(): void {
  HULL_PACK_CACHE.clear();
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
