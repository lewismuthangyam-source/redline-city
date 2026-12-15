export type BrandId =
  | 'valken'
  | 'kurogane'
  | 'ironbound'
  | 'aegis'
  | 'solstice'
  | 'veloce'
  | 'stahlwerk'
  | 'borealis'
  | 'tarmac';

export interface FictionalBrandSpec {
  id: BrandId;
  name: string;
  country: string;
  tagline: string;
  accentHex: string;
}

export const BRANDS: Record<BrandId, FictionalBrandSpec> = {
  valken: {
    id: 'valken',
    name: 'Valken',
    country: 'Germany',
    tagline: 'Precision Torque & Autobahn Aero',
    accentHex: '#3a7bff',
  },
  kurogane: {
    id: 'kurogane',
    name: 'Kurogane',
    country: 'Japan',
    tagline: 'Forged Boost & Apex Balance',
    accentHex: '#ff7a1a',
  },
  ironbound: {
    id: 'ironbound',
    name: 'Ironbound',
    country: 'USA',
    tagline: 'Supercharged Big-Block Steel',
    accentHex: '#d8322a',
  },
  aegis: {
    id: 'aegis',
    name: 'Aegis',
    country: 'Italy',
    tagline: 'Carbon Wedge & High-Rev Fury',
    accentHex: '#e8c441',
  },
  solstice: {
    id: 'solstice',
    name: 'Solstice',
    country: 'UK',
    tagline: 'Featherweight Track Craft',
    accentHex: '#1fa86b',
  },
  veloce: {
    id: 'veloce',
    name: 'Veloce',
    country: 'Italy',
    tagline: 'Grand Touring Velocity',
    accentHex: '#ffd08a',
  },
  stahlwerk: {
    id: 'stahlwerk',
    name: 'Stahlwerk',
    country: 'Germany',
    tagline: 'Boxer & Rear-Engine Dynamics',
    accentHex: '#ff5ad1',
  },
  borealis: {
    id: 'borealis',
    name: 'Borealis',
    country: 'Sweden',
    tagline: 'All-Weather Rally Engineering',
    accentHex: '#7fe6ff',
  },
  tarmac: {
    id: 'tarmac',
    name: 'Tarmac',
    country: 'Japan',
    tagline: 'Rotary & Street Circuit DNA',
    accentHex: '#2fd1c4',
  },
};

export const BRAND_LIST: FictionalBrandSpec[] = Object.values(BRANDS);

/**
 * Draws pure geometric emblems (polygons & bars only — strictly NO animals, rings, ovals, stars, or roundels).
 */
export function drawBrandEmblem(
  ctx: CanvasRenderingContext2D,
  brandId: BrandId,
  size: number,
): void {
  const spec = BRANDS[brandId] ?? BRANDS.valken;
  const s = size;
  const c = s / 2;
  ctx.save();
  ctx.clearRect(0, 0, s, s);

  // Dark brushed metal backing shield (chamfered octagon)
  ctx.fillStyle = '#0e1118';
  ctx.beginPath();
  ctx.moveTo(s * 0.18, s * 0.06);
  ctx.lineTo(s * 0.82, s * 0.06);
  ctx.lineTo(s * 0.94, s * 0.18);
  ctx.lineTo(s * 0.94, s * 0.72);
  ctx.lineTo(s * 0.5, s * 0.94);
  ctx.lineTo(s * 0.06, s * 0.72);
  ctx.lineTo(s * 0.06, s * 0.18);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = spec.accentHex;
  ctx.lineWidth = Math.max(1.5, s * 0.05);
  ctx.stroke();

  ctx.fillStyle = spec.accentHex;

  switch (brandId) {
    case 'valken': {
      // Split angular V-chevron blades
      ctx.beginPath();
      ctx.moveTo(s * 0.22, s * 0.26);
      ctx.lineTo(s * 0.38, s * 0.26);
      ctx.lineTo(c, s * 0.62);
      ctx.lineTo(s * 0.62, s * 0.26);
      ctx.lineTo(s * 0.78, s * 0.26);
      ctx.lineTo(c, s * 0.78);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e8ecf6';
      ctx.fillRect(s * 0.44, s * 0.24, s * 0.12, s * 0.14);
      break;
    }
    case 'kurogane': {
      // Twin slanted katana bars intersecting diamond core
      ctx.beginPath();
      ctx.moveTo(s * 0.22, s * 0.72);
      ctx.lineTo(s * 0.58, s * 0.22);
      ctx.lineTo(s * 0.72, s * 0.22);
      ctx.lineTo(s * 0.36, s * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f2f4f8';
      ctx.beginPath();
      ctx.moveTo(s * 0.42, s * 0.72);
      ctx.lineTo(s * 0.64, s * 0.42);
      ctx.lineTo(s * 0.78, s * 0.42);
      ctx.lineTo(s * 0.56, s * 0.72);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'ironbound': {
      // Heavy geometric anvil H-beam
      ctx.fillRect(s * 0.22, s * 0.24, s * 0.16, s * 0.5);
      ctx.fillRect(s * 0.62, s * 0.24, s * 0.16, s * 0.5);
      ctx.fillStyle = '#f2f4f8';
      ctx.fillRect(s * 0.22, s * 0.43, s * 0.56, s * 0.14);
      break;
    }
    case 'aegis': {
      // Sharp upward delta wedge
      ctx.beginPath();
      ctx.moveTo(c, s * 0.18);
      ctx.lineTo(s * 0.78, s * 0.74);
      ctx.lineTo(s * 0.6, s * 0.74);
      ctx.lineTo(c, s * 0.42);
      ctx.lineTo(s * 0.4, s * 0.74);
      ctx.lineTo(s * 0.22, s * 0.74);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'solstice': {
      // Twin stepped aero fins
      ctx.fillRect(s * 0.2, s * 0.28, s * 0.6, s * 0.12);
      ctx.fillStyle = '#f2f4f8';
      ctx.fillRect(s * 0.28, s * 0.46, s * 0.44, s * 0.12);
      ctx.fillStyle = spec.accentHex;
      ctx.fillRect(s * 0.36, s * 0.64, s * 0.28, s * 0.11);
      break;
    }
    case 'veloce': {
      // Forward triple speed arrow
      ctx.beginPath();
      ctx.moveTo(s * 0.22, s * 0.26);
      ctx.lineTo(s * 0.52, s * 0.26);
      ctx.lineTo(s * 0.78, c);
      ctx.lineTo(s * 0.52, s * 0.74);
      ctx.lineTo(s * 0.22, s * 0.74);
      ctx.lineTo(s * 0.46, c);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'stahlwerk': {
      // Asymmetric Bauhaus geometric grid block
      ctx.fillRect(s * 0.24, s * 0.24, s * 0.22, s * 0.22);
      ctx.fillRect(s * 0.54, s * 0.52, s * 0.22, s * 0.22);
      ctx.fillStyle = '#f2f4f8';
      ctx.fillRect(s * 0.54, s * 0.24, s * 0.22, s * 0.22);
      ctx.fillRect(s * 0.24, s * 0.52, s * 0.22, s * 0.22);
      break;
    }
    case 'borealis': {
      // Tall Nordic prism spire
      ctx.beginPath();
      ctx.moveTo(c, s * 0.16);
      ctx.lineTo(s * 0.74, c);
      ctx.lineTo(c, s * 0.82);
      ctx.lineTo(s * 0.26, c);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0e1118';
      ctx.fillRect(s * 0.45, s * 0.28, s * 0.1, s * 0.42);
      break;
    }
    case 'tarmac': {
      // Chamfered triangular apex rotor
      ctx.beginPath();
      ctx.moveTo(c, s * 0.2);
      ctx.lineTo(s * 0.78, s * 0.68);
      ctx.lineTo(s * 0.22, s * 0.68);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0e1118';
      ctx.beginPath();
      ctx.moveTo(c, s * 0.38);
      ctx.lineTo(s * 0.6, s * 0.58);
      ctx.lineTo(s * 0.4, s * 0.58);
      ctx.closePath();
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}

const BADGE_URL_CACHE = new Map<string, string>();

export function getBrandBadgeDataUrl(brandId: BrandId, size = 48): string {
  const key = `${brandId}:${size}`;
  const cached = BADGE_URL_CACHE.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) drawBrandEmblem(ctx, brandId, size);
  const url = c.toDataURL('image/png');
  BADGE_URL_CACHE.set(key, url);
  return url;
}

export function resolveBrandId(manufacturer: string): BrandId {
  const key = manufacturer.toLowerCase() as BrandId;
  return key in BRANDS ? key : 'valken';
}
