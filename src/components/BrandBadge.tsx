import React, { useMemo } from 'react';
import { getBrandBadgeDataUrl, resolveBrandId } from '../game/brands';

interface BrandBadgeProps {
  manufacturer: string;
  size?: number;
  className?: string;
}

export const BrandBadge: React.FC<BrandBadgeProps> = ({
  manufacturer,
  size = 22,
  className = '',
}) => {
  const brandId = resolveBrandId(manufacturer);
  const src = useMemo(() => getBrandBadgeDataUrl(brandId, size * 2), [brandId, size]);

  if (!src) return null;
  return (
    <img
      src={src}
      alt={`${manufacturer} emblem`}
      width={size}
      height={size}
      className={`inline-block shrink-0 select-none ${className}`}
    />
  );
};
