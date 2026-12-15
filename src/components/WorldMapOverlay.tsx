import React, { useState } from 'react';
import {
  BOROUGHS,
  BRIDGES,
  FINAL_TOWER_POS,
  HALF_WORLD,
  LANDMARKS,
  NAMED_ROUTES,
  RIVER_Z,
  SKYWAY_EAST_X,
  SKYWAY_NORTH_Z,
  SKYWAY_SOUTH_Z,
  SKYWAY_WEST_X,
  TUNNEL_SPEC,
  WORLD_PLACES,
} from '../game/constants';
import type {
  GpsTarget,
  HudSnapshot,
  LandmarkSpec,
  NamedRouteSpec,
  WorldPlace,
} from '../game/types';

interface WorldMapOverlayProps {
  snap: HudSnapshot;
  onSetGps: (target: Omit<GpsTarget, 'dist'> | null) => void;
  onDriveToPlace: (place: WorldPlace) => void;
  onDriveToCoords: (x: number, z: number) => void;
  onStartNamedRoute: (routeId: string) => void;
  onClose: () => void;
}

function toPct(v: number, invert = false): number {
  const n = (v + HALF_WORLD) / (2 * HALF_WORLD);
  return Math.max(3, Math.min(97, (invert ? 1 - n : n) * 100));
}

export const WorldMapOverlay: React.FC<WorldMapOverlayProps> = ({
  snap,
  onSetGps,
  onDriveToPlace,
  onDriveToCoords,
  onStartNamedRoute,
  onClose,
}) => {
  const [rightTab, setRightTab] = useState<'places' | 'landmarks' | 'routes'>('places');
  const [selectedPlace, setSelectedPlace] = useState<WorldPlace | null>(WORLD_PLACES[0]);
  const [selectedLandmark, setSelectedLandmark] = useState<LandmarkSpec>(LANDMARKS[0]);
  const [selectedRoute, setSelectedRoute] = useState<NamedRouteSpec>(NAMED_ROUTES[0]);

  const playerPctX = toPct(snap.playerX);
  const playerPctY = toPct(snap.playerZ, true);
  const riverTopPct = toPct(RIVER_Z, true);

  const skyLeft = toPct(SKYWAY_WEST_X);
  const skyWidth = toPct(SKYWAY_EAST_X) - skyLeft;
  const skyTop = toPct(SKYWAY_NORTH_Z, true);
  const skyHeight = toPct(SKYWAY_SOUTH_Z, true) - skyTop;

  const tunLeft = toPct(TUNNEL_SPEC.x);
  const tunTop = toPct(TUNNEL_SPEC.zMax, true);
  const tunHeight = toPct(TUNNEL_SPEC.zMin, true) - tunTop;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-3 sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Port Vance World Map"
        className="w-full max-w-5xl max-h-[92vh] acrylic-modal flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-white/10">
          <div>
            <h2 className="font-display italic text-3xl font-black uppercase tracking-[0.08em] text-white leading-none">
              PORT VANCE <span className="text-[#7fe6ff]">XL WORLD MAP</span>
            </h2>
            <p className="text-xs uppercase tracking-[0.2em] text-slate-400 mt-1">
              5.6 km Grid · Elevated Halo Skyway · Harbor Tunnel · {snap.unlockedBoroughs}/4 Boroughs Open
            </p>
          </div>
          <div className="flex items-center gap-2">
            {snap.gpsTarget && (
              <button
                type="button"
                onClick={() => onSetGps(null)}
                className="px-3 py-1.5 text-xs uppercase font-bold bg-rose-950/60 border border-rose-500/40 text-rose-200 cursor-pointer"
              >
                Clear GPS
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-xs uppercase font-bold bg-[#ff7a1a] hover:bg-[#ff9442] text-[#090b10] cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12">
          {/* Interactive 2D City Map */}
          <div className="md:col-span-7 p-4 flex items-center justify-center bg-black/40">
            <div className="relative w-full max-w-[520px] aspect-square border border-white/20 bg-[#0b0e15] overflow-hidden">
              {/* Borough 2: Glasswall Financial */}
              <div
                className={`absolute left-0 right-0 top-0 border-b border-white/15 p-2 ${
                  snap.unlockedBoroughs >= 3 ? 'bg-[#ffd08a]/8' : 'bg-rose-950/35'
                }`}
                style={{ height: `${toPct(1134, true)}%` }}
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#ffd08a]">
                  Glasswall Financial {snap.unlockedBoroughs < 3 ? '· Beat #8 Mirage' : ''}
                </span>
              </div>

              {/* Harbor River Bar & Bridges */}
              <div
                className="absolute left-0 right-0 h-3 bg-[#1f4a6e]/90"
                style={{ top: `${riverTopPct - 0.8}%` }}
              >
                {BRIDGES.map((bx) => (
                  <div
                    key={bx}
                    className="absolute top-0 bottom-0 w-2 bg-[#ffd08a]"
                    style={{ left: `${toPct(bx)}%` }}
                  />
                ))}
              </div>

              {/* Borough 0: Rustwater Docks */}
              <div
                className="absolute left-0 bg-[#ff7a1a]/10 border-r border-white/15 p-2"
                style={{
                  top: `${toPct(1134, true)}%`,
                  width: `${toPct(210)}%`,
                  height: `${toPct(-630, true) - toPct(1134, true)}%`,
                }}
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#ff7a1a]">
                  Rustwater Docks
                </span>
              </div>

              {/* Borough 1: Mid-Town Grid */}
              <div
                className={`absolute right-0 p-2 ${
                  snap.unlockedBoroughs >= 2 ? 'bg-[#7fe6ff]/10' : 'bg-rose-950/35'
                }`}
                style={{
                  top: `${toPct(1134, true)}%`,
                  left: `${toPct(210)}%`,
                  height: `${toPct(-630, true) - toPct(1134, true)}%`,
                }}
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#7fe6ff]">
                  Mid-Town Grid {snap.unlockedBoroughs < 2 ? '· Beat #12 Scrap' : ''}
                </span>
              </div>

              {/* Borough 3: Crestline Summit */}
              <div
                className={`absolute left-0 right-0 bottom-0 border-t border-white/15 p-2 flex items-end ${
                  snap.unlockedBoroughs >= 4 ? 'bg-[#ff5ad1]/10' : 'bg-rose-950/35'
                }`}
                style={{ top: `${toPct(-630, true)}%` }}
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#ff5ad1]">
                  Crestline Summit {snap.unlockedBoroughs < 4 ? '· Beat #5 Valkyrie' : ''}
                </span>
              </div>

              {/* Elevated Skyway Loop Outline */}
              <div
                title="Halo Express Skyway (Level 2)"
                className="absolute border-2 border-[#7fe6ff]/65 pointer-events-none"
                style={{
                  left: `${skyLeft}%`,
                  top: `${skyTop}%`,
                  width: `${skyWidth}%`,
                  height: `${skyHeight}%`,
                }}
              />

              {/* Harbor Tunnel Line */}
              <div
                title="Harbor Tunnel"
                className="absolute w-1.5 bg-[#ff9a3c]/85 -translate-x-1/2 pointer-events-none"
                style={{
                  left: `${tunLeft}%`,
                  top: `${tunTop}%`,
                  height: `${tunHeight}%`,
                }}
              />

              {/* Selected Named Route Path */}
              {rightTab === 'routes' && (
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  <polyline
                    fill="none"
                    stroke="#ffd08a"
                    strokeWidth="1.2"
                    strokeDasharray="2 1.2"
                    points={selectedRoute.waypoints
                      .map((wp) => `${toPct(wp[0])},${toPct(wp[1], true)}`)
                      .join(' ')}
                  />
                </svg>
              )}

              {/* Landmarks (Airport, Stadium, College, Broadcast Tower) */}
              {LANDMARKS.map((lm) => {
                const isSel = rightTab === 'landmarks' && selectedLandmark.id === lm.id;
                const badge =
                  lm.kind === 'airport'
                    ? 'AIR'
                    : lm.kind === 'stadium'
                      ? 'STD'
                      : lm.kind === 'college'
                        ? 'UNI'
                        : 'TWR';
                return (
                  <button
                    key={lm.id}
                    type="button"
                    onClick={() => {
                      setSelectedLandmark(lm);
                      setRightTab('landmarks');
                    }}
                    title={lm.name}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[9px] font-black uppercase border cursor-pointer ${
                      lm.kind === 'tower'
                        ? 'bg-[#d4af37] text-[#090b10] border-white'
                        : 'bg-[#1b1736] text-[#7fe6ff] border-[#7fe6ff]/60 hover:border-white'
                    } ${isSel ? 'ring-2 ring-white scale-110' : ''}`}
                    style={{
                      left: `${toPct(lm.x)}%`,
                      top: `${toPct(lm.z, true)}%`,
                    }}
                  >
                    {badge}
                  </button>
                );
              })}

              {/* 12 World Place Pins */}
              {WORLD_PLACES.map((wp) => {
                const open = wp.boroughIndex < snap.unlockedBoroughs;
                const isSel = rightTab === 'places' && selectedPlace?.id === wp.id;
                const colorClass =
                  wp.kind === 'safehouse'
                    ? 'bg-[#7fe6ff] text-[#090b10]'
                    : wp.kind === 'dealership'
                      ? 'bg-[#ffd08a] text-[#090b10]'
                      : 'bg-[#ff7a1a] text-[#090b10]';
                const badge = wp.kind === 'safehouse' ? 'S' : wp.kind === 'dealership' ? 'D' : 'P';

                return (
                  <button
                    key={wp.id}
                    type="button"
                    onClick={() => {
                      setSelectedPlace(wp);
                      setRightTab('places');
                    }}
                    title={wp.name}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 text-[10px] font-black border cursor-pointer transition-transform ${
                      open ? colorClass : 'bg-slate-700 text-slate-300 opacity-60'
                    } ${isSel ? 'scale-125 border-white ring-2 ring-white' : 'border-[#090b10]'}`}
                    style={{
                      left: `${toPct(wp.x)}%`,
                      top: `${toPct(wp.z, true)}%`,
                    }}
                  >
                    {badge}
                  </button>
                );
              })}

              {/* Player Marker */}
              <div
                title="Your Position"
                className="absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 bg-white border-2 border-[#090b10] pointer-events-none"
                style={{ left: `${playerPctX}%`, top: `${playerPctY}%` }}
              />
            </div>
          </div>

          {/* Right Legend & Tabbed Inspector */}
          <div className="md:col-span-5 border-t md:border-t-0 md:border-l border-white/10 p-4 flex flex-col justify-between gap-3 overflow-y-auto">
            <div className="flex flex-col gap-3">
              {/* 3 Inspector Tabs */}
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'places', label: 'Places (12)' },
                    { id: 'landmarks', label: 'Landmarks (4)' },
                    { id: 'routes', label: 'Routes (8)' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setRightTab(t.id)}
                    className={`py-1.5 text-[10px] font-bold uppercase border cursor-pointer ${
                      rightTab === t.id
                        ? 'bg-[#ff7a1a] border-[#ffd08a] text-[#090b10]'
                        : 'bg-white/5 border-white/15 text-slate-300 hover:border-white/35'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {rightTab === 'places' && selectedPlace && (
                <div className="p-3.5 bg-white/5 border border-white/15 flex flex-col gap-2">
                  <div className="text-[10px] uppercase tracking-widest text-[#ffd08a]">
                    {BOROUGHS[selectedPlace.boroughIndex]?.name} · {selectedPlace.kind}
                  </div>
                  <div className="font-display text-2xl font-bold uppercase text-white leading-tight">
                    {selectedPlace.name}
                  </div>
                  <p className="text-xs text-slate-300">{selectedPlace.desc}</p>
                  <div className="text-[11px] font-mono-num text-slate-400">
                    Coords ({selectedPlace.x}, {selectedPlace.z})
                  </div>

                  {selectedPlace.boroughIndex < snap.unlockedBoroughs ? (
                    <div className="flex flex-col gap-2 mt-2">
                      <button
                        type="button"
                        onClick={() =>
                          onSetGps({
                            id: selectedPlace.id,
                            name: selectedPlace.name,
                            kind: selectedPlace.kind,
                            x: selectedPlace.x,
                            z: selectedPlace.z,
                          })
                        }
                        className="px-3 py-2 bg-[#7fe6ff] hover:bg-[#a9efff] text-[#090b10] font-bold text-xs uppercase tracking-wider cursor-pointer"
                      >
                        Set GPS Route
                      </button>
                      <button
                        type="button"
                        onClick={() => onDriveToPlace(selectedPlace)}
                        className="px-3 py-2 bg-[#ff7a1a] hover:bg-[#ff9442] text-[#090b10] font-bold text-xs uppercase tracking-wider cursor-pointer"
                      >
                        Enter Directly
                      </button>
                    </div>
                  ) : (
                    <div className="mt-2 px-3 py-2 bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
                      Locked: Defeat {BOROUGHS[selectedPlace.boroughIndex]?.unlockRivalName} to open this district.
                    </div>
                  )}
                </div>
              )}

              {rightTab === 'landmarks' && (
                <div className="flex flex-col gap-2">
                  <div className="grid grid-cols-2 gap-1.5">
                    {LANDMARKS.map((lm) => (
                      <button
                        key={lm.id}
                        type="button"
                        onClick={() => setSelectedLandmark(lm)}
                        className={`px-2 py-1.5 text-left text-[11px] font-bold border cursor-pointer ${
                          selectedLandmark.id === lm.id
                            ? 'bg-white text-[#090b10] border-white'
                            : 'bg-white/5 text-slate-200 border-white/15 hover:border-white/35'
                        }`}
                      >
                        {lm.name.replace('Port Vance ', '').replace('Redline ', '')}
                      </button>
                    ))}
                  </div>
                  <div className="p-3 bg-white/5 border border-white/15 flex flex-col gap-2">
                    <div className="text-[10px] uppercase tracking-widest text-[#7fe6ff]">
                      {BOROUGHS[selectedLandmark.boroughIndex]?.name} · Landmark
                    </div>
                    <div className="font-display text-xl font-bold uppercase text-white">
                      {selectedLandmark.name}
                    </div>
                    <p className="text-xs text-slate-300">{selectedLandmark.desc}</p>
                    <div className="grid grid-cols-2 gap-2 mt-1">
                      <button
                        type="button"
                        onClick={() =>
                          onSetGps({
                            id: selectedLandmark.id,
                            name: selectedLandmark.name,
                            kind: selectedLandmark.kind === 'tower' ? 'finale' : 'landmark',
                            x: selectedLandmark.x,
                            z: selectedLandmark.z,
                          })
                        }
                        className="px-3 py-2 bg-[#7fe6ff] hover:bg-[#a9efff] text-[#090b10] font-bold text-xs uppercase cursor-pointer"
                      >
                        Set GPS
                      </button>
                      <button
                        type="button"
                        onClick={() => onDriveToCoords(selectedLandmark.x, selectedLandmark.z)}
                        className="px-3 py-2 bg-[#ff7a1a] hover:bg-[#ff9442] text-[#090b10] font-bold text-xs uppercase cursor-pointer"
                      >
                        Drive Here
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {rightTab === 'routes' && (
                <div className="flex flex-col gap-2">
                  <div className="max-h-40 overflow-y-auto flex flex-col gap-1 pr-1">
                    {NAMED_ROUTES.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setSelectedRoute(r)}
                        className={`px-2.5 py-1.5 text-left border flex items-center justify-between gap-2 text-xs cursor-pointer ${
                          selectedRoute.id === r.id
                            ? 'bg-[#ff7a1a]/25 border-[#ff7a1a] text-white font-bold'
                            : 'bg-white/5 border-white/10 text-slate-300 hover:border-white/30'
                        }`}
                      >
                        <span className="truncate">{r.name}</span>
                        <span className="font-mono-num text-[#ffd08a] shrink-0">{r.lengthKm} km</span>
                      </button>
                    ))}
                  </div>
                  <div className="p-3 bg-white/5 border border-white/15 flex flex-col gap-2">
                    <div className="flex justify-between text-[10px] uppercase tracking-wider text-[#ffd08a]">
                      <span>{selectedRoute.boroughLabel}</span>
                      <span>{selectedRoute.category} · {selectedRoute.lengthKm} km</span>
                    </div>
                    <p className="text-xs text-slate-300">{selectedRoute.desc}</p>
                    <button
                      type="button"
                      onClick={() => onStartNamedRoute(selectedRoute.id)}
                      className="px-3 py-2 bg-[#ff7a1a] hover:bg-[#ff9442] text-[#090b10] font-bold text-xs uppercase tracking-wider cursor-pointer"
                    >
                      Launch {selectedRoute.name}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-white/10 pt-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-[10px] uppercase tracking-widest text-slate-400">
                  {snap.music.station}
                </div>
                <div className="text-[11px] text-[#ffd08a] font-semibold">
                  {snap.music.title} ({snap.music.bpm} BPM)
                </div>
              </div>
              {FINAL_TOWER_POS && (
                <div className="text-[9px] uppercase text-slate-400 text-right">
                  Cyan = Skyway L2<br />Amber = Tunnel
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
