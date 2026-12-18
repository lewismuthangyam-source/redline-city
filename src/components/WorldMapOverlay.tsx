import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BOROUGHS,
  FINAL_TOWER_POS,
  HALF_WORLD,
  LANDMARKS,
  SKYWAY_NORTH_Z,
  SKYWAY_WEST_X,
  TUNNEL_SPEC,
  WORLD_PLACES,
} from '../game/constants';
import {
  MAP_WORLD_SPAN,
  type MapPoiCategory,
  type MapPoiItem,
  type MapViewportState,
  clampMapCenter,
  collectCityPois,
  computeRoadGpsRoute,
  mapScreenToWorld,
  snapWorldToNearestRoad,
  worldToMapScreen,
  zoomMapAtPoint,
} from '../game/mapData';
import {
  MAP_FILTER_ORDER,
  POI_CATEGORY_META,
  drawMapPoiIcon,
  drawPlayerHeadingArrow,
  getStaticCityMapCanvas,
  pickMapTileLod,
} from '../game/mapRenderer';
import { districtNameAt } from '../game/terrain';
import type { GpsTarget, HudSnapshot, WorldPlace } from '../game/types';

interface WorldMapOverlayProps {
  snap: HudSnapshot;
  onSetGps: (target: Omit<GpsTarget, 'dist'> | null, closeMap?: boolean) => void;
  onDriveToPlace: (place: WorldPlace) => void;
  onDriveToCoords: (x: number, z: number) => void;
  onStartNamedRoute: (routeId: string) => void;
  onStartBlacklistEvent?: () => void;
  onClose: () => void;
}

function formatDistM(meters: number): string {
  const m = Math.round(meters);
  return m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${m} m`;
}

/** Original crisp geometric SVG badges matching the Canvas 2D map icons */
const PoiVectorGlyph: React.FC<{ category: MapPoiCategory; size?: number; color?: string }> = ({
  category,
  size = 14,
  color,
}) => {
  const stroke = color ?? POI_CATEGORY_META[category].color;
  switch (category) {
    case 'race':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <polygon points="8,1.5 14.5,8 8,14.5 1.5,8" stroke={stroke} strokeWidth="1.5" />
          <polyline points="5.5,5.5 8,8 5.5,10.5" stroke={stroke} strokeWidth="1.5" />
          <polyline points="8.5,5.5 11,8 8.5,10.5" stroke={stroke} strokeWidth="1.5" />
        </svg>
      );
    case 'rival':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <polygon points="8,1.5 14.5,5.5 12,14 4,14 1.5,5.5" stroke={stroke} strokeWidth="1.5" />
          <polygon points="4.5,11 4.5,6.5 6.8,8.5 8,5.2 9.2,8.5 11.5,6.5 11.5,11" fill={stroke} />
        </svg>
      );
    case 'safehouse':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="8" cy="8" r="6.5" stroke={stroke} strokeWidth="1.4" />
          <polygon points="8,3.6 12,7.2 10.6,7.2 10.6,11.6 5.4,11.6 5.4,7.2 4,7.2" fill={stroke} />
        </svg>
      );
    case 'repair':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="8" cy="8" r="6.5" stroke={stroke} strokeWidth="1.4" />
          <line x1="4.8" y1="11.2" x2="10.8" y2="5.2" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
          <circle cx="11" cy="5" r="1.6" fill={stroke} />
        </svg>
      );
    case 'parts':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <polygon points="8,1.5 13.6,4.8 13.6,11.2 8,14.5 2.4,11.2 2.4,4.8" stroke={stroke} strokeWidth="1.4" />
          <circle cx="8" cy="8" r="2.7" stroke={stroke} strokeWidth="1.6" />
        </svg>
      );
    case 'dealership':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <polygon points="2.5,3 13.5,3 13.5,9.5 8,14 2.5,9.5" stroke={stroke} strokeWidth="1.4" />
          <rect x="4.8" y="5.6" width="6.4" height="1.8" fill={stroke} />
          <rect x="6" y="8.4" width="4" height="1.6" fill={stroke} />
        </svg>
      );
    case 'hiding':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="8" cy="8" r="6.5" stroke={stroke} strokeWidth="1.4" />
          <polyline points="4.5,9.2 8,5.2 11.5,9.2" stroke={stroke} strokeWidth="1.7" />
          <circle cx="8" cy="10.4" r="1.3" fill={stroke} />
        </svg>
      );
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="8" cy="8" r="6.5" stroke={stroke} strokeWidth="1.4" />
          <polygon points="8,3.6 11.2,8 8,12.4 4.8,8" fill={stroke} />
        </svg>
      );
  }
};

export const WorldMapOverlay: React.FC<WorldMapOverlayProps> = ({
  snap,
  onSetGps,
  onDriveToPlace,
  onDriveToCoords,
  onStartNamedRoute,
  onStartBlacklistEvent,
  onClose,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [canvasSize, setCanvasSize] = useState<{ w: number; h: number }>({ w: 840, h: 560 });
  const [view, setView] = useState<MapViewportState>(() => ({
    width: 840,
    height: 560,
    centerX: 0,
    centerZ: 160,
    zoom: 0.11,
  }));
  const didInitialFitRef = useRef(false);

  const [activeFilter, setActiveFilter] = useState<'all' | MapPoiCategory>('all');
  const [legendOpen, setLegendOpen] = useState(true);
  const [selectedPoi, setSelectedPoi] = useState<MapPoiItem | null>(null);
  const [hoveredPoi, setHoveredPoi] = useState<MapPoiItem | null>(null);
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);

  // Active pointer tracking for mouse drag pan & 2-finger pinch zoom
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragMovedRef = useRef(false);
  const lastDragPointRef = useRef<{ x: number; y: number } | null>(null);
  const lastPinchDistRef = useRef<number | null>(null);

  // Measure map viewport container dynamically
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.max(280, Math.round(rect.width));
      const h = Math.max(240, Math.round(rect.height));
      setCanvasSize({ w, h });
      setView((prev) => {
        if (!didInitialFitRef.current) {
          didInitialFitRef.current = true;
          const fitZoom = Math.min(w, h) / (MAP_WORLD_SPAN * 1.03);
          return { width: w, height: h, centerX: 0, centerZ: 0, zoom: fitZoom };
        }
        return { ...prev, width: w, height: h };
      });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Build deterministic POI catalog reflecting Open World / Career locks
  const allPois = useMemo(
    () => collectCityPois(snap.save, snap.unlockedBoroughs, snap.racerPos),
    [snap.save, snap.unlockedBoroughs, snap.racerPos],
  );

  // Filter POIs by category & LOD zoom importance so overview remains crisp and legible
  const visiblePois = useMemo(() => {
    return allPois.filter((poi) => {
      if (activeFilter !== 'all' && poi.category !== activeFilter) return false;
      if (activeFilter === 'all') {
        if (poi.importance === 3 && view.zoom < 0.24) return false;
        if (poi.importance === 2 && view.zoom < 0.12) return false;
      }
      return true;
    });
  }, [allPois, activeFilter, view.zoom]);

  const activeInspectPoi = hoveredPoi ?? selectedPoi;

  // Compute road-graph preview when inspecting a POI that isn't already the active GPS target
  const previewRoute = useMemo(() => {
    const target = selectedPoi
      ? { x: selectedPoi.x, z: selectedPoi.z, id: selectedPoi.id }
      : snap.gpsTarget
        ? { x: snap.gpsTarget.x, z: snap.gpsTarget.z, id: snap.gpsTarget.id }
        : null;
    if (!target) return null;
    if (
      snap.gpsTarget &&
      Math.hypot(snap.gpsTarget.x - target.x, snap.gpsTarget.z - target.z) < 6 &&
      snap.gpsRoutePoints &&
      snap.gpsRoutePoints.length >= 2
    ) {
      return {
        points: snap.gpsRoutePoints,
        distanceM: snap.gpsRouteDistM ?? snap.gpsTarget.dist,
        isLiveGps: true,
      };
    }
    const solved = computeRoadGpsRoute(snap.playerX, snap.playerZ, snap.roadLevel, target.x, target.z, 0);
    return {
      points: solved.points,
      distanceM: solved.distanceM,
      isLiveGps: false,
    };
  }, [selectedPoi, snap.gpsTarget, snap.gpsRoutePoints, snap.gpsRouteDistM, snap.playerX, snap.playerZ, snap.roadLevel]);

  const centerOnPlayer = useCallback(() => {
    setView((prev) => ({
      ...prev,
      centerX: snap.playerX,
      centerZ: snap.playerZ,
      zoom: Math.max(prev.zoom, 0.34),
    }));
  }, [snap.playerX, snap.playerZ]);

  const resetFullCityView = useCallback(() => {
    setView((prev) => ({
      ...prev,
      centerX: 0,
      centerZ: 0,
      zoom: Math.min(prev.width, prev.height) / (MAP_WORLD_SPAN * 1.03),
    }));
  }, []);

  const stepZoom = useCallback((factor: number) => {
    setView((prev) =>
      zoomMapAtPoint(prev, prev.width * 0.5, prev.height * 0.5, prev.zoom * factor),
    );
  }, []);

  // Pick nearest POI within hit radius or place custom road waypoint
  const handleMapTap = useCallback(
    (localX: number, localY: number) => {
      let bestPoi: MapPoiItem | null = null;
      let bestDistPx = 18;
      for (let i = visiblePois.length - 1; i >= 0; i--) {
        const poi = visiblePois[i];
        const sc = worldToMapScreen(poi.x, poi.z, view);
        const d = Math.hypot(sc.sx - localX, sc.sy - localY);
        if (d < bestDistPx) {
          bestDistPx = d;
          bestPoi = poi;
        }
      }

      if (bestPoi) {
        setSelectedPoi(bestPoi);
        if (!bestPoi.locked) {
          onSetGps(
            {
              id: bestPoi.id,
              name: bestPoi.name,
              kind:
                bestPoi.category === 'race'
                  ? 'event'
                  : bestPoi.category === 'landmark' && bestPoi.landmarkKind === 'tower'
                    ? 'finale'
                    : bestPoi.category,
              x: bestPoi.x,
              z: bestPoi.z,
            },
            false,
          );
        }
        return;
      }

      // Open city tap -> snap to nearest drivable road & set custom GPS Waypoint
      const worldPt = mapScreenToWorld(localX, localY, view);
      const snapped = snapWorldToNearestRoad(worldPt.x, worldPt.z, 0);
      setSelectedPoi(null);
      onSetGps(
        {
          id: `wp-${Math.round(snapped.x)}-${Math.round(snapped.z)}`,
          name: `${BOROUGHS[0] ? districtNameAt(snapped.x, snapped.z) : 'City'} Waypoint`,
          kind: 'waypoint',
          x: Math.round(snapped.x),
          z: Math.round(snapped.z),
        },
        false,
      );
    },
    [visiblePois, view, onSetGps],
  );

  // Pointer handlers: pan, 2-finger pinch-to-zoom, hover card, click/tap
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const lx = e.clientX - rect.left;
    const ly = e.clientY - rect.top;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: lx, y: ly });
    dragMovedRef.current = false;
    lastDragPointRef.current = { x: lx, y: ly };
    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      lastPinchDistRef.current = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const lx = e.clientX - rect.left;
    const ly = e.clientY - rect.top;

    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: lx, y: ly });
      if (pointersRef.current.size === 2) {
        const pts = Array.from(pointersRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const midX = (pts[0].x + pts[1].x) * 0.5;
        const midY = (pts[0].y + pts[1].y) * 0.5;
        if (lastPinchDistRef.current && lastPinchDistRef.current > 8 && dist > 8) {
          const factor = dist / lastPinchDistRef.current;
          setView((prev) => zoomMapAtPoint(prev, midX, midY, prev.zoom * factor));
          dragMovedRef.current = true;
        }
        lastPinchDistRef.current = dist;
        return;
      }

      if (lastDragPointRef.current) {
        const dx = lx - lastDragPointRef.current.x;
        const dy = ly - lastDragPointRef.current.y;
        if (Math.hypot(dx, dy) > 2.5) dragMovedRef.current = true;
        lastDragPointRef.current = { x: lx, y: ly };
        setView((prev) => {
          const clamped = clampMapCenter(
            prev.centerX - dx / prev.zoom,
            prev.centerZ + dy / prev.zoom,
          );
          return { ...prev, ...clamped };
        });
      }
      return;
    }

    // Hover hit test
    let found: MapPoiItem | null = null;
    let bestD = 16;
    for (let i = visiblePois.length - 1; i >= 0; i--) {
      const poi = visiblePois[i];
      const sc = worldToMapScreen(poi.x, poi.z, view);
      const d = Math.hypot(sc.sx - lx, sc.sy - ly);
      if (d < bestD) {
        bestD = d;
        found = poi;
      }
    }
    setHoveredPoi(found);
    setHoverPos(found ? { x: lx, y: ly } : null);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const lx = e.clientX - rect.left;
    const ly = e.clientY - rect.top;
    const wasSingle = pointersRef.current.size === 1;
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) lastPinchDistRef.current = null;
    if (wasSingle && !dragMovedRef.current) {
      handleMapTap(lx, ly);
    }
    lastDragPointRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const lx = e.clientX - rect.left;
    const ly = e.clientY - rect.top;
    const factor = Math.exp(-e.deltaY * 0.0014);
    setView((prev) => zoomMapAtPoint(prev, lx, ly, prev.zoom * factor));
  };

  // ==================== CANVAS RENDER PASS ====================
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.round(canvasSize.w * dpr);
    const targetH = Math.round(canvasSize.h * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#06090f';
    ctx.fillRect(0, 0, canvasSize.w, canvasSize.h);

    // 1. Pre-rendered Static City Layer (fast blit at matching zoom LOD)
    const lod = pickMapTileLod(view.zoom, dpr);
    const tile = getStaticCityMapCanvas(lod);
    const topLeft = worldToMapScreen(-HALF_WORLD, HALF_WORLD, view);
    const worldDrawSpan = MAP_WORLD_SPAN * view.zoom;
    ctx.drawImage(tile, topLeft.sx, topLeft.sy, worldDrawSpan, worldDrawSpan);

    // 2. Locked District Veils (STRICTLY suppressed when Open World is ON)
    if (!snap.save.openWorld && snap.unlockedBoroughs < 4) {
      const drawLockRegion = (
        x0: number,
        z0: number,
        x1: number,
        z1: number,
        label: string,
      ) => {
        const tl = worldToMapScreen(x0, z1, view);
        const br = worldToMapScreen(x1, z0, view);
        ctx.fillStyle = 'rgba(72, 12, 24, 0.42)';
        ctx.fillRect(tl.sx, tl.sy, br.sx - tl.sx, br.sy - tl.sy);
        ctx.strokeStyle = 'rgba(255, 77, 109, 0.52)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(tl.sx, tl.sy, br.sx - tl.sx, br.sy - tl.sy);
        ctx.fillStyle = 'rgba(255, 196, 208, 0.9)';
        ctx.font = '700 10px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, (tl.sx + br.sx) * 0.5, (tl.sy + br.sy) * 0.5 + 18);
      };
      if (snap.unlockedBoroughs < 2) {
        drawLockRegion(210, -630, HALF_WORLD, 1134, 'LOCKED · BEAT #12 SCRAP');
      }
      if (snap.unlockedBoroughs < 3) {
        drawLockRegion(-HALF_WORLD, 1134, HALF_WORLD, HALF_WORLD, 'LOCKED · BEAT #8 MIRAGE');
      }
      if (snap.unlockedBoroughs < 4) {
        drawLockRegion(-HALF_WORLD, -HALF_WORLD, HALF_WORLD, -630, 'LOCKED · BEAT #5 VALKYRIE');
      }
    }

    // 3. Borough & Infrastructure Labels (upright at every zoom)
    const boroughCenters: Array<{ label: string; x: number; z: number; color: string; sub: string }> = [
      { label: 'RUSTWATER DOCKS', x: -1350, z: 320, color: '#ff7a1a', sub: 'Act I' },
      { label: 'MID-TOWN GRID', x: 1450, z: 320, color: '#7fe6ff', sub: 'Act II' },
      { label: 'GLASSWALL FINANCIAL', x: 0, z: 2020, color: '#ffd08a', sub: 'Act III' },
      { label: 'CRESTLINE SUMMIT', x: 0, z: -1540, color: '#ff5ad1', sub: 'Act IV' },
    ];
    for (const bc of boroughCenters) {
      const p = worldToMapScreen(bc.x, bc.z, view);
      ctx.save();
      ctx.font = '800 12px "Barlow Condensed", "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(6, 9, 15, 0.72)';
      ctx.fillText(bc.label, p.sx + 1, p.sy + 1);
      ctx.fillStyle = bc.color;
      ctx.globalAlpha = 0.86;
      ctx.fillText(bc.label, p.sx, p.sy);
      ctx.restore();
    }

    // River / Skyway / Tunnel map annotations when moderately zoomed
    if (view.zoom >= 0.1) {
      const skyPt = worldToMapScreen((SKYWAY_WEST_X + 700) * 0.5, SKYWAY_NORTH_Z, view);
      ctx.fillStyle = 'rgba(127, 230, 255, 0.78)';
      ctx.font = '700 9px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('HALO EXPRESS SKYWAY (L2)', skyPt.sx, skyPt.sy - 8);

      const tunPt = worldToMapScreen(TUNNEL_SPEC.x, (TUNNEL_SPEC.zMin + TUNNEL_SPEC.zMax) * 0.5, view);
      ctx.fillStyle = 'rgba(255, 166, 77, 0.85)';
      ctx.fillText('HARBOR TUNNEL', tunPt.sx + 58, tunPt.sy);
    }

    // 4. Selected Route Preview Polyline (if inspecting a race event)
    const inspectRace = (hoveredPoi?.category === 'race' ? hoveredPoi : selectedPoi?.category === 'race' ? selectedPoi : null);
    if (inspectRace?.waypoints && inspectRace.waypoints.length >= 2) {
      ctx.save();
      ctx.setLineDash([7, 5]);
      ctx.strokeStyle = '#ffb020';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      inspectRace.waypoints.forEach((wp, idx) => {
        const sp = worldToMapScreen(wp[0], wp[1], view);
        if (idx === 0) ctx.moveTo(sp.sx, sp.sy);
        else ctx.lineTo(sp.sx, sp.sy);
      });
      ctx.stroke();
      ctx.restore();
    }

    // 5. Active Race Route & Checkpoints (when a race is currently running)
    if (snap.activeRaceMap && snap.activeRaceMap.waypoints.length > 0) {
      const wps = snap.activeRaceMap.waypoints;
      const curIdx = snap.activeRaceMap.currentIdx;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // Completed segments muted
      if (curIdx > 0) {
        ctx.beginPath();
        for (let i = 0; i <= Math.min(curIdx, wps.length - 1); i++) {
          const sp = worldToMapScreen(wps[i][0], wps[i][1], view);
          if (i === 0) ctx.moveTo(sp.sx, sp.sy);
          else ctx.lineTo(sp.sx, sp.sy);
        }
        ctx.strokeStyle = 'rgba(255, 208, 138, 0.35)';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      // Remaining race corridor glowing amber
      if (curIdx < wps.length) {
        ctx.beginPath();
        const pStart = worldToMapScreen(snap.playerX, snap.playerZ, view);
        ctx.moveTo(pStart.sx, pStart.sy);
        for (let i = curIdx; i < wps.length; i++) {
          const sp = worldToMapScreen(wps[i][0], wps[i][1], view);
          ctx.lineTo(sp.sx, sp.sy);
        }
        ctx.strokeStyle = 'rgba(255, 176, 32, 0.32)';
        ctx.lineWidth = 8;
        ctx.stroke();
        ctx.strokeStyle = '#ffd08a';
        ctx.lineWidth = 3.2;
        ctx.stroke();
      }

      // Checkpoint nodes
      for (let i = 0; i < wps.length; i++) {
        const sp = worldToMapScreen(wps[i][0], wps[i][1], view);
        const isNext = i === curIdx;
        const isDone = i < curIdx;
        const isLast = i === wps.length - 1;
        ctx.fillStyle = isNext ? '#ff7a1a' : isLast ? '#ffffff' : isDone ? '#334155' : '#ffd08a';
        ctx.strokeStyle = '#090b10';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(sp.sx, sp.sy, isNext ? 7 : isLast ? 6.5 : 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (isNext || isLast || view.zoom >= 0.2) {
          ctx.fillStyle = '#090b10';
          ctx.font = '700 8px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(isLast ? 'F' : String(i + 1), sp.sx, sp.sy + 0.5);
        }
      }
      ctx.restore();
    }

    // 6. Road-Graph GPS Route (active GPS or preview to selected POI)
    if (previewRoute && previewRoute.points.length >= 2) {
      const gpsCol = snap.gpsTarget?.kind === 'finale' ? '#d4af37' : '#7fe6ff';
      const gpsGlow =
        snap.gpsTarget?.kind === 'finale'
          ? 'rgba(212, 175, 55, 0.34)'
          : 'rgba(127, 230, 255, 0.32)';
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (!previewRoute.isLiveGps) ctx.setLineDash([6, 4]);
      ctx.beginPath();
      previewRoute.points.forEach((pt, idx) => {
        const sp = worldToMapScreen(pt[0], pt[1], view);
        if (idx === 0) ctx.moveTo(sp.sx, sp.sy);
        else ctx.lineTo(sp.sx, sp.sy);
      });
      ctx.strokeStyle = gpsGlow;
      ctx.lineWidth = 8.5;
      ctx.stroke();
      ctx.strokeStyle = gpsCol;
      ctx.lineWidth = 3.0;
      ctx.stroke();
      ctx.restore();
    }

    // 7. POI Icons (sorted by importance so landmarks & events stay above minor spots)
    const sortedPois = [...visiblePois].sort((a, b) => b.importance - a.importance);
    for (const poi of sortedPois) {
      const sc = worldToMapScreen(poi.x, poi.z, view);
      if (sc.sx < -24 || sc.sx > canvasSize.w + 24 || sc.sy < -24 || sc.sy > canvasSize.h + 24) {
        continue;
      }
      const radius = poi.importance === 1 ? 8.5 : poi.importance === 2 ? 6.5 : 5.5;
      drawMapPoiIcon(ctx, poi.category, sc.sx, sc.sy, radius, {
        selected: selectedPoi?.id === poi.id,
        hovered: hoveredPoi?.id === poi.id,
        locked: poi.locked,
        landmarkKind: poi.landmarkKind,
      });

      if (view.zoom >= 0.28 && poi.importance === 1) {
        ctx.fillStyle = poi.locked ? 'rgba(148,163,184,0.8)' : 'rgba(241,245,249,0.92)';
        ctx.font = '600 9.5px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(poi.name, sc.sx, sc.sy + radius + 11);
      }
    }

    // 8. Custom GPS Waypoint Pin (if target isn't one of the rendered POIs, or highlights active GPS)
    if (snap.gpsTarget) {
      const tp = worldToMapScreen(snap.gpsTarget.x, snap.gpsTarget.z, view);
      const col = snap.gpsTarget.kind === 'finale' ? '#d4af37' : '#7fe6ff';
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tp.sx, tp.sy, 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(tp.sx - 16, tp.sy);
      ctx.lineTo(tp.sx - 8, tp.sy);
      ctx.moveTo(tp.sx + 8, tp.sy);
      ctx.lineTo(tp.sx + 16, tp.sy);
      ctx.moveTo(tp.sx, tp.sy - 16);
      ctx.lineTo(tp.sx, tp.sy - 8);
      ctx.moveTo(tp.sx, tp.sy + 8);
      ctx.lineTo(tp.sx, tp.sy + 16);
      ctx.stroke();
      ctx.restore();
    }

    // 9. Player Heading Arrow
    const playerSc = worldToMapScreen(snap.playerX, snap.playerZ, view);
    drawPlayerHeadingArrow(ctx, playerSc.sx, playerSc.sy, snap.playerHeading, 10);
  }, [
    canvasSize,
    view,
    snap.save.openWorld,
    snap.unlockedBoroughs,
    snap.activeRaceMap,
    snap.playerX,
    snap.playerZ,
    snap.playerHeading,
    snap.gpsTarget,
    previewRoute,
    visiblePois,
    selectedPoi,
    hoveredPoi,
  ]);

  const gpsRoadDistM = snap.gpsRouteDistM ?? snap.gpsTarget?.dist ?? null;
  const activeInspectPlace = activeInspectPoi?.placeId
    ? WORLD_PLACES.find((w) => w.id === activeInspectPoi.placeId) ?? null
    : null;
  const activeInspectLandmark =
    activeInspectPoi?.category === 'landmark'
      ? LANDMARKS.find((l) => l.id === activeInspectPoi.id) ?? null
      : null;

  // Dynamic scale bar calculation (nice round meter value near ~80px)
  const rawMetersPer80Px = 80 / view.zoom;
  const scaleBarMeters =
    rawMetersPer80Px >= 1000
      ? 1000
      : rawMetersPer80Px >= 500
        ? 500
        : rawMetersPer80Px >= 250
          ? 250
          : 100;
  const scaleBarPx = Math.round(scaleBarMeters * view.zoom);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/78 p-2 sm:p-5">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Port Vance World Map"
        className="w-full max-w-7xl h-[93vh] acrylic-modal flex flex-col overflow-hidden"
      >
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-white/10 shrink-0">
          <div>
            <h2 className="font-display italic text-2xl sm:text-3xl font-black uppercase tracking-[0.08em] text-white leading-none">
              PORT VANCE <span className="text-[#7fe6ff]">WORLD MAP</span>
            </h2>
            <p className="text-[11px] uppercase tracking-[0.18em] text-slate-400 mt-1">
              {snap.boroughName} · {snap.unlockedBoroughs}/4 Boroughs Open
              {snap.save.openWorld ? ' · Open World' : ''} · {visiblePois.length} Markers
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {snap.gpsTarget && (
              <div className="flex items-center gap-2 px-3 py-1.5 bg-[#091c26]/90 border border-[#7fe6ff]/50 text-xs">
                <span className="text-[#7fe6ff] font-bold uppercase truncate max-w-[180px]">
                  GPS: {snap.gpsTarget.name}
                </span>
                {gpsRoadDistM !== null && (
                  <span className="font-mono-num text-[#ffd08a]">
                    {formatDistM(gpsRoadDistM)}
                  </span>
                )}
                {snap.gpsTarget.kind !== 'finale' && (
                  <button
                    type="button"
                    onClick={() => onSetGps(null, false)}
                    className="px-2 py-0.5 text-[10px] font-bold uppercase bg-rose-950/80 border border-rose-500/50 text-rose-200 hover:bg-rose-800/80 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setLegendOpen((v) => !v)}
              aria-expanded={legendOpen}
              className="px-3 py-2 text-xs uppercase font-bold border border-white/20 bg-white/5 hover:border-[#7fe6ff] text-slate-200 cursor-pointer"
            >
              Legend
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs uppercase font-bold bg-[#ff7a1a] hover:bg-[#ff9442] text-[#090b10] cursor-pointer"
            >
              Close [{snap.settings.keyBindings.worldMap === 'tab' ? 'Tab' : snap.settings.keyBindings.worldMap.toUpperCase()}]
            </button>
          </div>
        </div>

        {/* Category Filter Strip */}
        <div className="flex items-center gap-1.5 px-4 py-2 border-b border-white/10 bg-[#0b0f17] overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={() => setActiveFilter('all')}
            className={`px-2.5 py-1.5 text-[11px] font-bold uppercase border shrink-0 cursor-pointer ${
              activeFilter === 'all'
                ? 'bg-white text-[#090b10] border-white'
                : 'bg-white/5 text-slate-300 border-white/15 hover:border-white/40'
            }`}
          >
            All ({allPois.length})
          </button>
          {MAP_FILTER_ORDER.map((cat) => {
            const meta = POI_CATEGORY_META[cat];
            const active = activeFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveFilter(active ? 'all' : cat)}
                className={`px-2.5 py-1.5 text-[11px] font-bold uppercase border flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#162030] text-white border-[#7fe6ff]'
                    : 'bg-white/5 text-slate-300 border-white/15 hover:border-white/40'
                }`}
              >
                <PoiVectorGlyph category={cat} size={13} />
                <span>{meta.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Interactive Viewport + Inspector Sidebar */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row">
          {/* Interactive Map Canvas */}
          <div ref={containerRef} className="relative flex-1 min-h-[280px] bg-[#06090f] overflow-hidden">
            <canvas
              ref={canvasRef}
              data-testid="worldmap-canvas"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onPointerLeave={() => {
                setHoveredPoi(null);
                setHoverPos(null);
              }}
              onWheel={handleWheel}
              className="w-full h-full block cursor-crosshair touch-none"
              aria-label="Interactive city map canvas"
            />

            {/* Floating Hover Card (tracks hovered POI smoothly) */}
            {hoveredPoi && hoverPos && (
              <div
                className="pointer-events-none absolute z-20 acrylic-modal px-3 py-2 border border-white/25 max-w-[230px]"
                style={{
                  left: Math.min(canvasSize.w - 240, Math.max(10, hoverPos.x + 14)),
                  top: Math.min(canvasSize.h - 110, Math.max(10, hoverPos.y - 12)),
                }}
              >
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-300">
                  <PoiVectorGlyph category={hoveredPoi.category} size={12} />
                  <span>{hoveredPoi.typeLabel}</span>
                </div>
                <div className="font-display text-base font-bold uppercase text-white leading-tight mt-0.5">
                  {hoveredPoi.name}
                </div>
                <div className="font-mono-num text-[11px] text-[#7fe6ff] mt-0.5">
                  {formatDistM(Math.hypot(hoveredPoi.x - snap.playerX, hoveredPoi.z - snap.playerZ))} away
                </div>
                {hoveredPoi.locked && hoveredPoi.lockReason && (
                  <div className="text-[10px] text-rose-300 font-semibold mt-0.5">
                    {hoveredPoi.lockReason}
                  </div>
                )}
              </div>
            )}

            {/* Floating Legend Panel (top-left inside canvas) */}
            {legendOpen && (
              <div className="absolute top-3 left-3 z-10 acrylic-panel px-3 py-2.5 max-w-[230px] pointer-events-auto">
                <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-300 mb-1.5">
                  Map Legend
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10px] text-slate-200">
                  {MAP_FILTER_ORDER.map((cat) => (
                    <div key={cat} className="flex items-center gap-1.5">
                      <PoiVectorGlyph category={cat} size={12} />
                      <span className="truncate">{POI_CATEGORY_META[cat].shortLabel}</span>
                    </div>
                  ))}
                </div>
                <div className="border-t border-white/10 mt-2 pt-1.5 flex flex-col gap-1 text-[10px] text-slate-300">
                  <div className="flex items-center gap-2">
                    <span className="inline-block w-4 h-1 bg-[#6fe3ff]" />
                    <span>Halo Skyway (L2)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="inline-block w-4 h-1 bg-[#3b4a64]" />
                    <span>Main Arterials</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="inline-block w-4 h-1 bg-[#ff9438]" />
                    <span>Harbor Tunnel & Bridges</span>
                  </div>
                </div>
              </div>
            )}

            {/* Active Race Telemetry Pill */}
            {snap.activeRaceMap && (
              <div className="absolute top-3 right-3 z-10 acrylic-bar border-[#ffd08a]/60 px-3 py-1.5 text-[11px] font-mono-num text-[#ffd08a]">
                LIVE RACE · CP {snap.activeRaceMap.currentIdx + 1}/{snap.activeRaceMap.waypoints.length}
                {snap.activeRaceMap.totalLaps > 1
                  ? ` · LAP ${snap.activeRaceMap.lap}/${snap.activeRaceMap.totalLaps}`
                  : ''}
              </div>
            )}

            {/* Scale Bar & Controls Hint (Bottom-Left) */}
            <div className="absolute bottom-3 left-3 z-10 flex flex-col gap-1 pointer-events-none">
              <div className="acrylic-bar px-2.5 py-1 flex items-center gap-2 text-[10px] font-mono-num text-slate-200">
                <span
                  className="inline-block h-1.5 border-b-2 border-l border-r border-[#7fe6ff]"
                  style={{ width: `${Math.max(24, Math.min(140, scaleBarPx))}px` }}
                />
                <span>{scaleBarMeters >= 1000 ? '1 km' : `${scaleBarMeters} m`}</span>
              </div>
              <div className="acrylic-bar px-2.5 py-1 text-[10px] text-slate-300 hidden sm:block">
                Click road to set GPS · Drag to pan · Scroll / Pinch to zoom
              </div>
            </div>

            {/* Map Camera Controls (Bottom-Right) */}
            <div className="absolute bottom-3 right-3 z-10 flex items-center gap-1.5">
              <button
                type="button"
                onClick={centerOnPlayer}
                aria-label="Center on player"
                className="acrylic-bar px-3 h-10 text-xs font-bold uppercase text-[#7fe6ff] hover:border-[#7fe6ff] cursor-pointer"
              >
                ⌖ Center
              </button>
              <button
                type="button"
                onClick={resetFullCityView}
                aria-label="Fit entire city"
                className="acrylic-bar px-2.5 h-10 text-xs font-bold uppercase text-slate-200 hover:border-white/50 cursor-pointer"
              >
                City
              </button>
              <button
                type="button"
                onClick={() => stepZoom(1.32)}
                aria-label="Zoom in"
                className="acrylic-bar w-10 h-10 text-base font-bold text-white hover:border-[#7fe6ff] cursor-pointer"
              >
                +
              </button>
              <button
                type="button"
                onClick={() => stepZoom(1 / 1.32)}
                aria-label="Zoom out"
                className="acrylic-bar w-10 h-10 text-base font-bold text-white hover:border-[#7fe6ff] cursor-pointer"
              >
                -
              </button>
            </div>
          </div>

          {/* Right Inspector Card & Quick Directory */}
          <div className="md:w-80 lg:w-96 border-t md:border-t-0 md:border-l border-white/10 bg-[#0a0e16] p-4 flex flex-col justify-between gap-3 overflow-y-auto shrink-0">
            <div className="flex flex-col gap-3">
              {activeInspectPoi ? (
                <div className="p-3.5 acrylic-card flex flex-col gap-2">
                  <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-[#ffd08a]">
                    <PoiVectorGlyph category={activeInspectPoi.category} size={14} />
                    <span>{activeInspectPoi.typeLabel}</span>
                  </div>
                  <div className="font-display text-2xl font-bold uppercase text-white leading-tight">
                    {activeInspectPoi.name}
                  </div>
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    {BOROUGHS[activeInspectPoi.boroughIndex]?.name} · Direct{' '}
                    <span className="font-mono-num text-white">
                      {formatDistM(
                        Math.hypot(
                          activeInspectPoi.x - snap.playerX,
                          activeInspectPoi.z - snap.playerZ,
                        ),
                      )}
                    </span>
                    {previewRoute && (
                      <>
                        {' · '}GPS{' '}
                        <span className="font-mono-num text-[#7fe6ff]">
                          {formatDistM(previewRoute.distanceM)}
                        </span>
                      </>
                    )}
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{activeInspectPoi.desc}</p>

                  {activeInspectPoi.locked && activeInspectPoi.lockReason ? (
                    <div className="mt-1 px-3 py-2 bg-rose-950/60 border border-rose-500/45 text-xs text-rose-200 font-semibold">
                      Locked: {activeInspectPoi.lockReason}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2 mt-1">
                      <button
                        type="button"
                        onClick={() =>
                          onSetGps(
                            {
                              id: activeInspectPoi.id,
                              name: activeInspectPoi.name,
                              kind:
                                activeInspectPoi.category === 'race'
                                  ? 'event'
                                  : activeInspectPoi.category === 'landmark' &&
                                      activeInspectPoi.landmarkKind === 'tower'
                                    ? 'finale'
                                    : activeInspectPoi.category,
                              x: activeInspectPoi.x,
                              z: activeInspectPoi.z,
                            },
                            false,
                          )
                        }
                        className="px-3 py-2.5 bg-[#7fe6ff] hover:bg-[#a9efff] text-[#090b10] font-bold text-xs uppercase tracking-wider cursor-pointer"
                      >
                        Set GPS Route
                      </button>

                      {activeInspectPoi.routeId && (
                        <button
                          type="button"
                          onClick={() => onStartNamedRoute(activeInspectPoi.routeId!)}
                          className="px-3 py-2.5 bg-[#ff7a1a] hover:bg-[#ff9442] text-[#090b10] font-bold text-xs uppercase tracking-wider cursor-pointer"
                        >
                          Start Event ({activeInspectPoi.lengthKm} km)
                        </button>
                      )}

                      {activeInspectPoi.id.startsWith('rival-') && onStartBlacklistEvent && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onStartBlacklistEvent();
                          }}
                          className="px-3 py-2.5 bg-[#ff3b5c] hover:bg-[#ff5c78] text-white font-bold text-xs uppercase tracking-wider cursor-pointer"
                        >
                          Challenge Rival Now
                        </button>
                      )}

                      {activeInspectPlace && (
                        <button
                          type="button"
                          onClick={() => onDriveToPlace(activeInspectPlace)}
                          className="px-3 py-2.5 bg-[#ff7a1a] hover:bg-[#ff9442] text-[#090b10] font-bold text-xs uppercase tracking-wider cursor-pointer"
                        >
                          Enter {activeInspectPlace.kind}
                        </button>
                      )}

                      {activeInspectLandmark && (
                        <button
                          type="button"
                          onClick={() =>
                            onDriveToCoords(activeInspectLandmark.x, activeInspectLandmark.z)
                          }
                          className="px-3 py-2.5 bg-[#ff7a1a] hover:bg-[#ff9442] text-[#090b10] font-bold text-xs uppercase tracking-wider cursor-pointer"
                        >
                          Fast Travel Here
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-3.5 acrylic-card flex flex-col gap-2">
                  <div className="text-[10px] font-bold uppercase tracking-widest text-[#7fe6ff]">
                    Navigation & Waypoints
                  </div>
                  <div className="font-display text-xl font-bold uppercase text-white">
                    {snap.gpsTarget ? snap.gpsTarget.name : 'Tap Map to Set GPS'}
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {snap.gpsTarget
                      ? `Road-graph route active (${formatDistM(gpsRoadDistM ?? snap.gpsTarget.dist)}). Uses bridges, tunnels, and Skyway ramps automatically.`
                      : 'Click or tap any icon to inspect details, or tap any street to drop a road GPS waypoint.'}
                  </p>
                  {snap.gpsTarget && snap.gpsTarget.kind !== 'finale' && (
                    <div className="grid grid-cols-2 gap-2 mt-1">
                      <button
                        type="button"
                        onClick={() => onSetGps(null, false)}
                        className="px-3 py-2 bg-rose-950/70 border border-rose-500/45 text-rose-200 font-bold text-xs uppercase cursor-pointer"
                      >
                        Clear GPS
                      </button>
                      <button
                        type="button"
                        onClick={onClose}
                        className="px-3 py-2 bg-[#ff7a1a] text-[#090b10] font-bold text-xs uppercase cursor-pointer"
                      >
                        Drive [{snap.settings.keyBindings.worldMap === 'tab' ? 'Tab' : snap.settings.keyBindings.worldMap.toUpperCase()}]
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Filtered Directory Quick Pick List */}
              <div>
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400 mb-1.5">
                  <span>
                    {activeFilter === 'all'
                      ? 'Key Events, Shops & Landmarks'
                      : POI_CATEGORY_META[activeFilter].label}
                  </span>
                  <span className="font-mono-num">{visiblePois.length}</span>
                </div>
                <div className="max-h-56 overflow-y-auto flex flex-col gap-1 pr-1">
                  {visiblePois
                    .filter((p) => activeFilter !== 'all' || p.importance === 1)
                    .slice(0, 40)
                    .map((poi) => {
                      const d = Math.hypot(poi.x - snap.playerX, poi.z - snap.playerZ);
                      const isSel = selectedPoi?.id === poi.id;
                      return (
                        <button
                          key={poi.id}
                          type="button"
                          onClick={() => {
                            setSelectedPoi(poi);
                            setView((prev) => ({
                              ...prev,
                              centerX: poi.x,
                              centerZ: poi.z,
                              zoom: Math.max(prev.zoom, 0.24),
                            }));
                            if (!poi.locked) {
                              onSetGps(
                                {
                                  id: poi.id,
                                  name: poi.name,
                                  kind:
                                    poi.category === 'race'
                                      ? 'event'
                                      : poi.category === 'landmark' && poi.landmarkKind === 'tower'
                                        ? 'finale'
                                        : poi.category,
                                  x: poi.x,
                                  z: poi.z,
                                },
                                false,
                              );
                            }
                          }}
                          className={`px-2.5 py-2 text-left border flex items-center justify-between gap-2 text-xs cursor-pointer ${
                            isSel
                              ? 'bg-[#162235] border-[#7fe6ff] text-white'
                              : 'bg-white/5 border-white/10 text-slate-200 hover:border-white/30'
                          } ${poi.locked ? 'opacity-65' : ''}`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <PoiVectorGlyph category={poi.category} size={13} />
                            <span className="truncate font-semibold">{poi.name}</span>
                          </div>
                          <span className="font-mono-num text-[10px] text-[#ffd08a] shrink-0">
                            {poi.locked ? 'LOCK' : formatDistM(d)}
                          </span>
                        </button>
                      );
                    })}
                </div>
              </div>
            </div>

            {/* Footer Status Bar */}
            <div className="border-t border-white/10 pt-2.5 flex items-center justify-between gap-2 text-[10px] text-slate-400">
              <div className="truncate">
                <span className="uppercase tracking-wider">{snap.music.station}</span> ·{' '}
                <span className="text-[#ffd08a] font-semibold">{snap.music.title}</span>
              </div>
              <div className="font-mono-num shrink-0">
                ({snap.playerX}, {snap.playerZ})
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
