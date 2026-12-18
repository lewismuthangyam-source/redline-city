import React, { useEffect, useRef, useState } from 'react';
import {
  BODY_KITS,
  CARS,
  DECAL_STYLES,
  GAUGE_STYLES,
  HOOD_STYLES,
  PAINT_FINISH_ORDER,
  PAINT_FINISH_SPECS,
  PART_TIER_NAMES,
  QUICK_PAINT_SWATCHES,
  RIM_COLORS,
  RIM_SIZE_OPTIONS,
  ROOF_SCOOPS,
  SPOILER_STYLES,
  UNDERGLOW_SWATCHES,
  UPGRADE_COSTS,
  UPGRADE_NAMES,
  VINYL_STYLES,
  WHEEL_STYLES,
  WINDOW_TINTS,
} from '../game/constants';
import {
  type CarPerformanceClass,
  computeCarStats,
  getCarBuild,
  getCarClassTier,
  getCarUnlockText,
  hexToHsv,
  hexToRgb,
  hsvToHex,
  isCarSelectable,
  rgbToHex,
} from '../game/rules';
import { formatKeyLabel } from '../game/settings';
import type {
  CarVisualConfig,
  HudSnapshot,
  PaintFinish,
  RimSizeInches,
  TuningConfig,
} from '../game/types';
import { BrandBadge } from './BrandBadge';

interface GarageOverlayProps {
  snap: HudSnapshot;
  onSelectCar: (index: number) => void;
  onBuyUpgrade: (slot: 0 | 1 | 2 | 3) => void;
  onSetTuning: (key: keyof TuningConfig, value: number) => void;
  onSetVisualPart: (key: keyof CarVisualConfig, value: number) => void;
  onSetPaint: (index: number) => void;
  onSetPaintColor: (hex: number | null, reduceHeat?: boolean) => void;
  onSetPaintFinish: (finish: PaintFinish) => void;
  onSetRimSize: (size: RimSizeInches) => void;
  onSetWheelStyle: (index: number) => void;
  onSetUnderglow: (index: number) => void;
  onExit: () => void;
}

type GarageTab = 'cars' | 'tuning' | 'body' | 'wrap';

function hexToCss(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

export const GarageOverlay: React.FC<GarageOverlayProps> = ({
  snap,
  onSelectCar,
  onBuyUpgrade,
  onSetTuning,
  onSetVisualPart,
  onSetPaint,
  onSetPaintColor,
  onSetPaintFinish,
  onSetRimSize,
  onSetWheelStyle,
  onSetUnderglow,
  onExit,
}) => {
  const { save } = snap;
  const [tab, setTab] = useState<GarageTab>(
    snap.shopMode === 'parts' ? 'tuning' : 'cars',
  );
  const [classFilter, setClassFilter] = useState<'ALL' | CarPerformanceClass>('ALL');
  const svPadRef = useRef<HTMLDivElement | null>(null);
  const svDraggingRef = useRef(false);

  useEffect(() => {
    setTab(snap.shopMode === 'parts' ? 'tuning' : 'cars');
  }, [snap.shopMode]);

  const stats = computeCarStats(save);
  const build = getCarBuild(save);
  const activeCar = CARS[save.sel] ?? CARS[0];
  const lockedForAction = snap.heat > 0 || snap.raceActive;
  const carHeat = save.hs[save.sel] | 0;
  const carStrikes = save.sk[save.sel] | 0;
  const activePaintHex = build.paintColor ?? activeCar.color;
  const activeRgb = hexToRgb(activePaintHex);
  const activePaintFinish: PaintFinish = build.paintFinish ?? 'gloss';
  const activeRimSize: RimSizeInches = build.visuals.rimSizeIn ?? 18;
  const [hsv, setHsv] = useState<{ h: number; s: number; v: number }>(() => hexToHsv(activePaintHex));
  const [hexDraft, setHexDraft] = useState<string>(() => hexToCss(activePaintHex));

  useEffect(() => {
    const nextHsv = hexToHsv(activePaintHex);
    // Preserve hue when picking pure black/white/gray so the hue slider doesn't jump to 0°
    setHsv((prev) => (nextHsv.s < 0.02 ? { h: prev.h, s: nextHsv.s, v: nextHsv.v } : nextHsv));
    setHexDraft(hexToCss(activePaintHex));
  }, [activePaintHex, save.sel]);

  const throttleKeyLabel = formatKeyLabel(snap.settings.keyBindings.throttle);

  const applySvFromClient = (clientX: number, clientY: number, reduceHeat: boolean) => {
    const el = svPadRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const s = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const v = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / Math.max(1, rect.height)));
    setHsv((prev) => {
      const next = { h: prev.h, s, v };
      onSetPaintColor(hsvToHex(next.h, next.s, next.v), reduceHeat);
      return next;
    });
  };
  void onSetPaint;

  const shopHeading =
    snap.shopMode === 'dealership'
      ? 'CAR LOT'
      : snap.shopMode === 'parts'
        ? 'ONE-STOP SHOP'
        : 'SAFEHOUSE GARAGE';

  const statBars = [
    { label: 'Speed', ratio: Math.min(1, stats.mv / 165), val: `${Math.round(stats.mv * 3.6)} km/h` },
    { label: 'Accel', ratio: Math.min(1, stats.ac / 2.2), val: `${stats.ac.toFixed(2)}x` },
    { label: 'Grip', ratio: Math.min(1, stats.hd / 2.1), val: `${stats.hd.toFixed(2)}x` },
    { label: 'Nitro', ratio: Math.min(1, stats.nm / 2.5), val: `${stats.nm.toFixed(2)}x` },
  ];

  const OptionGrid = ({
    label,
    items,
    value,
    onChange,
  }: {
    label: string;
    items: readonly string[];
    value: number;
    onChange: (idx: number) => void;
  }) => (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1.5">{label}</div>
      <div className="grid grid-cols-2 gap-1.5">
        {items.map((name, idx) => (
          <button
            key={name}
            type="button"
            onClick={() => onChange(idx)}
            className={`px-2 py-1.5 text-[11px] text-left border cursor-pointer ${
              value === idx
                ? 'bg-white text-[#090b10] border-white font-bold'
                : 'acrylic-card text-slate-300 hover:border-white/40'
            }`}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-end md:justify-start md:flex-row pointer-events-none p-3 sm:p-5">
      <aside
        aria-label="Garage tuner"
        className="pointer-events-auto w-full md:w-[440px] max-h-[64vh] md:max-h-full overflow-y-auto acrylic-panel p-3.5 flex flex-col gap-3"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-2.5">
          <div>
            <h2 className="font-display italic text-2xl sm:text-3xl font-black uppercase tracking-[0.08em] text-white leading-none">
              {shopHeading}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono-num font-bold text-[#ffd08a]">
                ${snap.cash.toLocaleString()}
              </span>
              <span className="text-slate-400">·</span>
              <BrandBadge manufacturer={activeCar.manufacturer} size={20} />
              <span className="text-slate-200 font-semibold">{activeCar.name}</span>
              <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider bg-white/10 border border-white/15 text-[#7fe6ff]">
                {activeCar.engineType.toUpperCase()}
              </span>
              <span className="px-1.5 py-0.5 text-[9px] uppercase tracking-wider bg-white/5 border border-white/10 text-slate-300">
                Hold {throttleKeyLabel}: Rev
              </span>
              {carHeat > 0 && (
                <span className="font-mono-num text-[#ff7a1a]">
                  Heat {'★'.repeat(carHeat)}
                </span>
              )}
              {carStrikes > 0 && (
                <span className="font-mono-num text-rose-400">
                  Strikes {carStrikes}/3
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onExit}
            className="-skew-x-6 px-4 py-2 bg-[#ff7a1a] hover:bg-[#ff9442] text-[#090b10] font-display text-lg font-bold uppercase tracking-[0.08em] cursor-pointer"
          >
            <span className="skew-x-6 block">Drive</span>
          </button>
        </div>

        {lockedForAction && (
          <div className="px-3 py-2 bg-rose-950/75 border border-rose-500/40 text-xs text-rose-200">
            Active pursuit or race: car swaps &amp; engine parts are locked. Exterior changes still reduce car heat (-$300).
          </div>
        )}

        {/* Live Telemetry Stat Bars */}
        <section aria-label="Vehicle stats" className="grid grid-cols-2 gap-x-4 gap-y-1.5">
          {statBars.map((s) => (
            <div key={s.label}>
              <div className="flex justify-between text-[10px] uppercase tracking-wider text-slate-300 mb-0.5">
                <span>{s.label}</span>
                <span className="font-mono-num text-white">{s.val}</span>
              </div>
              <div className="h-1.5 bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[#ff7a1a] transition-all duration-200"
                  style={{ width: `${Math.round(s.ratio * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </section>

        {/* 4 Category Tabs */}
        <div className="grid grid-cols-4 gap-1 border-y border-white/10 py-2">
          {(
            [
              { id: 'cars', label: `Cars (${CARS.length})` },
              { id: 'tuning', label: 'Parts & Tune' },
              { id: 'body', label: 'Body & Aero' },
              { id: 'wrap', label: 'Paint & HUD' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-2 py-1.5 text-[11px] font-bold uppercase tracking-wider border cursor-pointer ${
                tab === t.id
                  ? 'bg-[#ff7a1a] border-[#ffd08a] text-[#090b10]'
                  : 'acrylic-card text-slate-300 hover:border-white/35'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* TAB 1: VEHICLES / CAR LOT */}
        {tab === 'cars' && (
          <section aria-label="Vehicles" className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.18em] text-slate-400">
              <span>
                {save.openGarage
                  ? `${CARS.filter((_c, idx) => !save.ip[idx]).length}/${CARS.length} Open`
                  : `${save.own.filter(Boolean).length}/${CARS.length} Owned`}
              </span>
              <span className="text-[#ffd08a]">
                {activeCar.manufacturer} · Class {getCarClassTier(activeCar)} · {activeCar.tierClass}
              </span>
            </div>
            <div className="grid grid-cols-6 gap-1">
              {(['ALL', 'C', 'B', 'A', 'S', 'X'] as const).map((cls) => (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setClassFilter(cls)}
                  className={`py-1 text-[10px] font-bold uppercase tracking-wider border cursor-pointer ${
                    classFilter === cls
                      ? 'bg-[#7fe6ff] border-[#7fe6ff] text-[#090b10]'
                      : 'acrylic-card text-slate-300 hover:border-white/35'
                  }`}
                >
                  {cls === 'ALL' ? 'All' : cls}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1.5 max-h-[36vh] md:max-h-[44vh] overflow-y-auto pr-1">
              {CARS.map((car, i) => ({ car, i, cls: getCarClassTier(car) }))
                .filter(({ cls }) => classFilter === 'ALL' || cls === classFilter)
                .map(({ car, i, cls }) => {
                  const owned = !!save.own[i];
                  const impounded = !!save.ip[i];
                  const selected = save.sel === i;
                  const selectable = isCarSelectable(save, i, save.openGarage);
                  const strikes = save.sk[i] | 0;
                  const heatLvl = save.hs[i] | 0;
                  const canRelease = impounded && snap.cash >= 1500;
                  const disabled = lockedForAction || (impounded ? !canRelease : !selectable);

                  let subLabel = 'Owned';
                  if (selected) subLabel = 'Active';
                  else if (impounded) subLabel = 'Impounded $1,500';
                  else if (!owned && save.openGarage) subLabel = 'Free Drive';
                  else if (!owned) subLabel = getCarUnlockText(save, i);

                  return (
                    <button
                      key={car.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => onSelectCar(i)}
                      className={`px-2.5 py-2 text-left border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                        selected
                          ? 'bg-[#ff7a1a]/20 border-[#ff7a1a] text-white'
                          : impounded
                            ? 'bg-rose-950/50 border-rose-500/40 text-rose-100 hover:border-rose-400'
                            : 'acrylic-card text-slate-200 hover:border-white/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <BrandBadge manufacturer={car.manufacturer} size={16} />
                          <span className="text-xs font-bold truncate">{car.name}</span>
                        </div>
                        <span
                          className="w-2.5 h-2.5 shrink-0 border border-white/30"
                          style={{ backgroundColor: hexToCss(car.color) }}
                        />
                      </div>
                      <div className="text-[9px] uppercase text-slate-400">
                        {cls} · {car.manufacturer} · {car.tierClass}
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-1 text-[10px] font-mono-num">
                        <span
                          className={`truncate ${
                            selected
                              ? 'text-[#ffd08a]'
                              : impounded
                                ? 'text-rose-300'
                                : selectable
                                  ? 'text-slate-300'
                                  : 'text-amber-300/90'
                          }`}
                        >
                          {subLabel}
                        </span>
                        <span className="text-slate-400 shrink-0">
                          {heatLvl > 0 ? `★${heatLvl}` : ''}
                          {strikes > 0 ? ` · ${strikes}/3` : ''}
                        </span>
                      </div>
                    </button>
                  );
                })}
            </div>
          </section>
        )}

        {/* TAB 2: PART TIERS & TUNING SLIDERS */}
        {tab === 'tuning' && (
          <section aria-label="Performance parts and tuning" className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <div className="text-[11px] uppercase tracking-[0.2em] text-slate-400">
                Part Tiers (Stock → Ultimate)
              </div>
              {UPGRADE_NAMES.map((name, slot) => {
                const lvl = build.up[slot];
                const tierLabel = PART_TIER_NAMES[lvl] ?? 'Ultimate';
                const isMax = lvl >= 5;
                const cost = isMax ? 0 : UPGRADE_COSTS[lvl];
                const canAfford = !isMax && snap.cash >= cost && !lockedForAction;
                return (
                  <div
                    key={name}
                    className="acrylic-card flex items-center justify-between gap-2 px-2.5 py-2"
                  >
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold uppercase text-white">{name}</span>
                        <span className="text-[10px] uppercase text-[#ffd08a] font-semibold">
                          {tierLabel}
                        </span>
                      </div>
                      <div className="flex gap-1">
                        {[0, 1, 2, 3, 4].map((pip) => (
                          <span
                            key={pip}
                            className={`w-4 h-1.5 ${
                              pip < lvl ? 'bg-[#ff7a1a]' : 'bg-white/15'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => onBuyUpgrade(slot as 0 | 1 | 2 | 3)}
                      className="px-2.5 py-1.5 text-[11px] font-mono-num font-bold uppercase bg-[#ff7a1a] hover:bg-[#ff9442] text-[#090b10] disabled:bg-white/10 disabled:text-slate-500 cursor-pointer disabled:cursor-not-allowed"
                    >
                      {isMax ? 'ULTIMATE' : `$${cost.toLocaleString()}`}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="border-t border-white/10 pt-3 flex flex-col gap-3">
              <div className="text-[11px] uppercase tracking-[0.2em] text-slate-400">
                Chassis &amp; Power Tuning
              </div>

              {(
                [
                  {
                    key: 'rideHeight',
                    label: 'Ride Height',
                    left: 'Slammed (+Grip)',
                    right: 'Raised',
                    val: build.tuning.rideHeight,
                  },
                  {
                    key: 'aero',
                    label: 'Aero Downforce',
                    left: 'Low Drag (+Top Speed)',
                    right: 'High DF (+Cornering)',
                    val: build.tuning.aero,
                  },
                  {
                    key: 'nitrousMix',
                    label: 'Nitrous Mix',
                    left: 'Long Burn',
                    right: 'High Boost',
                    val: build.tuning.nitrousMix,
                  },
                ] as const
              ).map((sl) => (
                <div key={sl.key} className="acrylic-card px-3 py-2">
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-bold text-white uppercase">{sl.label}</span>
                    <span className="font-mono-num text-[#7fe6ff]">
                      {sl.val > 0 ? `+${sl.val}` : sl.val}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-2}
                    max={2}
                    step={1}
                    value={sl.val}
                    aria-label={sl.label}
                    onChange={(e) => onSetTuning(sl.key, Number(e.target.value))}
                    className="w-full accent-[#ff7a1a] cursor-pointer"
                  />
                  <div className="flex justify-between text-[9px] uppercase text-slate-400">
                    <span>{sl.left}</span>
                    <span>{sl.right}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* TAB 3: BODY KITS, AERO & WHEELS */}
        {tab === 'body' && (
          <section aria-label="Body and wheels" className="flex flex-col gap-3">
            {carHeat > 0 && (
              <div className="text-[10px] text-[#7fe6ff]">
                Visual swaps lower active car heat -1 (-$300).
              </div>
            )}
            <OptionGrid
              label="Body Kit"
              items={BODY_KITS}
              value={build.visuals.bodyKit}
              onChange={(v) => onSetVisualPart('bodyKit', v)}
            />
            <OptionGrid
              label="Rear Spoiler"
              items={SPOILER_STYLES}
              value={build.visuals.spoiler}
              onChange={(v) => onSetVisualPart('spoiler', v)}
            />
            <OptionGrid
              label="Hood Cowl"
              items={HOOD_STYLES}
              value={build.visuals.hood}
              onChange={(v) => onSetVisualPart('hood', v)}
            />
            <OptionGrid
              label="Roof Scoop"
              items={ROOF_SCOOPS}
              value={build.visuals.roofScoop}
              onChange={(v) => onSetVisualPart('roofScoop', v)}
            />
            <OptionGrid
              label="Window Tint"
              items={WINDOW_TINTS}
              value={build.visuals.tint}
              onChange={(v) => onSetVisualPart('tint', v)}
            />

            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1.5">Wheel Design</div>
              <div className="grid grid-cols-2 gap-1.5">
                {WHEEL_STYLES.map((ws, i) => (
                  <button
                    key={ws.name}
                    type="button"
                    onClick={() => onSetWheelStyle(i)}
                    className={`px-2 py-1.5 text-[11px] text-left border cursor-pointer ${
                      build.wc === i
                        ? 'bg-white text-[#090b10] border-white font-bold'
                        : 'acrylic-card text-slate-300 hover:border-white/40'
                    }`}
                  >
                    {ws.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-slate-400 mb-1.5">
                <span>Rim Size</span>
                <span className="font-mono-num text-[#7fe6ff] font-bold">{activeRimSize}&quot;</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {RIM_SIZE_OPTIONS.map((size) => (
                  <button
                    key={size}
                    type="button"
                    data-testid={`rim-size-${size}`}
                    onClick={() => onSetRimSize(size)}
                    className={`py-1.5 text-xs font-mono-num font-bold border cursor-pointer ${
                      activeRimSize === size
                        ? 'bg-[#7fe6ff] text-[#090b10] border-[#7fe6ff]'
                        : 'acrylic-card text-slate-200 hover:border-white/40'
                    }`}
                  >
                    {size}&quot;
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1.5">Rim Paint</div>
              <div className="flex flex-wrap gap-2">
                {RIM_COLORS.map((rc, i) => (
                  <button
                    key={rc.name}
                    type="button"
                    title={rc.name}
                    aria-label={rc.name}
                    onClick={() => onSetVisualPart('rimColor', i)}
                    className={`w-7 h-7 cursor-pointer border-2 ${
                      build.visuals.rimColor === i ? 'border-white scale-110' : 'border-white/25'
                    }`}
                    style={{ backgroundColor: hexToCss(rc.hex) }}
                  />
                ))}
              </div>
            </div>
          </section>
        )}

        {/* TAB 4: PAINT, VINYLS, DECALS & GAUGES */}
        {tab === 'wrap' && (
          <section aria-label="Paint, vinyls, decals, and gauges" className="flex flex-col gap-3">
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-wider text-slate-400">
                  Custom Paint (HSV / RGB)
                </span>
                <div className="flex items-center gap-1.5">
                  <span
                    className="w-4 h-4 border border-white/40"
                    style={{ backgroundColor: hexToCss(activePaintHex) }}
                  />
                  <span className="font-mono-num text-[10px] text-[#ffd08a] uppercase">
                    {hexToCss(activePaintHex)}
                  </span>
                  <button
                    type="button"
                    data-testid="paint-stock-btn"
                    onClick={() => onSetPaintColor(null, true)}
                    className="px-1.5 py-0.5 text-[9px] font-bold uppercase border border-white/20 bg-white/5 hover:border-white/45 text-slate-200 cursor-pointer"
                  >
                    Stock
                  </button>
                </div>
              </div>

              {/* 2D Saturation / Value Pad */}
              <div
                ref={svPadRef}
                data-testid="paint-sv-pad"
                role="slider"
                aria-label="Paint saturation and brightness"
                aria-valuenow={Math.round(hsv.s * 100)}
                tabIndex={0}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  svDraggingRef.current = true;
                  applySvFromClient(e.clientX, e.clientY, false);
                }}
                onPointerMove={(e) => {
                  if (!svDraggingRef.current) return;
                  applySvFromClient(e.clientX, e.clientY, false);
                }}
                onPointerUp={(e) => {
                  if (!svDraggingRef.current) return;
                  svDraggingRef.current = false;
                  applySvFromClient(e.clientX, e.clientY, true);
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                }}
                className="relative w-full h-28 border border-white/25 cursor-crosshair select-none touch-none"
                style={{
                  backgroundImage: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${Math.round(hsv.h)}, 100%, 50%))`,
                }}
              >
                <div
                  className="absolute w-3.5 h-3.5 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.8)] -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                  style={{
                    left: `${(hsv.s * 100).toFixed(1)}%`,
                    top: `${((1 - hsv.v) * 100).toFixed(1)}%`,
                    backgroundColor: hexToCss(activePaintHex),
                  }}
                />
              </div>

              {/* Hue Slider */}
              <input
                type="range"
                data-testid="paint-hue-slider"
                min={0}
                max={360}
                step={1}
                value={Math.round(hsv.h)}
                aria-label="Paint hue"
                onChange={(e) => {
                  const nextH = Number(e.target.value);
                  const next = { h: nextH, s: hsv.s, v: hsv.v };
                  setHsv(next);
                  onSetPaintColor(hsvToHex(next.h, next.s, next.v), false);
                }}
                className="w-full h-2.5 cursor-pointer appearance-none border border-white/20"
                style={{
                  background:
                    'linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
                }}
              />

              {/* RGB + Hex + Native Picker */}
              <div className="grid grid-cols-5 gap-1.5 items-center text-[10px]">
                {(
                  [
                    { label: 'R', key: 'r', val: activeRgb.r },
                    { label: 'G', key: 'g', val: activeRgb.g },
                    { label: 'B', key: 'b', val: activeRgb.b },
                  ] as const
                ).map((ch) => (
                  <label key={ch.key} className="flex flex-col gap-0.5 text-slate-400">
                    <span>{ch.label}</span>
                    <input
                      type="number"
                      min={0}
                      max={255}
                      value={ch.val}
                      onChange={(e) => {
                        const clamped = Math.max(0, Math.min(255, Number(e.target.value) || 0));
                        const nextRgb = { ...activeRgb, [ch.key]: clamped };
                        onSetPaintColor(rgbToHex(nextRgb.r, nextRgb.g, nextRgb.b), false);
                      }}
                      className="w-full px-1.5 py-1 bg-black/40 border border-white/20 font-mono-num text-white focus:outline-none focus:border-[#7fe6ff]"
                    />
                  </label>
                ))}
                <label className="col-span-2 flex flex-col gap-0.5 text-slate-400">
                  <span>Hex</span>
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      maxLength={7}
                      value={hexDraft}
                      onChange={(e) => {
                        const v = e.target.value;
                        setHexDraft(v);
                        const cleaned = v.trim().replace(/^#/, '');
                        if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
                          onSetPaintColor(parseInt(cleaned, 16), true);
                        }
                      }}
                      className="w-full px-1.5 py-1 bg-black/40 border border-white/20 font-mono-num text-white uppercase focus:outline-none focus:border-[#7fe6ff]"
                    />
                    <input
                      type="color"
                      aria-label="Pick paint color"
                      value={hexToCss(activePaintHex)}
                      onChange={(e) => {
                        const cleaned = e.target.value.replace(/^#/, '');
                        if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
                          onSetPaintColor(parseInt(cleaned, 16), true);
                        }
                      }}
                      className="w-7 h-6 p-0 bg-transparent border border-white/25 cursor-pointer shrink-0"
                    />
                  </div>
                </label>
              </div>

              {/* 6 Quick Swatches */}
              <div className="flex flex-wrap gap-1.5">
                {QUICK_PAINT_SWATCHES.map((sw) => (
                  <button
                    key={sw.name}
                    type="button"
                    title={sw.name}
                    data-testid={`quick-swatch-${sw.name.toLowerCase().replace(/\s+/g, '-')}`}
                    onClick={() => onSetPaintColor(sw.hex, true)}
                    className={`w-7 h-6 cursor-pointer border-2 transition-transform ${
                      activePaintHex === sw.hex
                        ? 'border-white scale-105'
                        : 'border-white/25 hover:scale-105'
                    }`}
                    style={{ backgroundColor: hexToCss(sw.hex) }}
                  />
                ))}
              </div>
            </div>

            {/* Paint Finish Selector */}
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1.5">
                Paint Finish
              </div>
              <div className="grid grid-cols-5 gap-1">
                {PAINT_FINISH_ORDER.map((finish) => {
                  const spec = PAINT_FINISH_SPECS[finish];
                  const active = activePaintFinish === finish;
                  return (
                    <button
                      key={finish}
                      type="button"
                      data-testid={`paint-finish-${finish}`}
                      onClick={() => onSetPaintFinish(finish)}
                      className={`px-1 py-1.5 text-[10px] font-bold uppercase border cursor-pointer ${
                        active
                          ? 'bg-[#ff7a1a] border-[#ffd08a] text-[#090b10]'
                          : 'acrylic-card text-slate-200 hover:border-white/40'
                      }`}
                    >
                      {spec.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1.5">
                Underglow Neon
              </div>
              <div className="flex flex-wrap gap-2">
                {UNDERGLOW_SWATCHES.map((hex, i) => {
                  const labels = ['Off', 'Cyber Cyan', 'Neon Pink', 'Toxic Green', 'Street Amber'];
                  const label = labels[i] ?? `Neon ${i}`;
                  return (
                    <button
                      key={hex}
                      type="button"
                      title={label}
                      aria-label={`Underglow ${label}`}
                      onClick={() => onSetUnderglow(i)}
                      className={`h-7 px-2 text-[10px] font-bold uppercase tracking-wider cursor-pointer border-2 transition-transform flex items-center gap-1.5 ${
                        build.ug === i
                          ? 'border-white bg-white/15 text-white scale-105'
                          : 'border-white/25 text-slate-300 hover:scale-105'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full border border-white/40 shrink-0"
                        style={{
                          backgroundColor: hex === 0 ? '#11151d' : hexToCss(hex),
                          boxShadow: hex === 0 ? 'none' : `0 0 8px ${hexToCss(hex)}`,
                        }}
                      />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <OptionGrid
              label="Vinyl Wrap"
              items={VINYL_STYLES}
              value={build.visuals.vinyl}
              onChange={(v) => onSetVisualPart('vinyl', v)}
            />
            <OptionGrid
              label="Door Decals"
              items={DECAL_STYLES}
              value={build.visuals.decal}
              onChange={(v) => onSetVisualPart('decal', v)}
            />
            <OptionGrid
              label="HUD Speedometer Gauge"
              items={GAUGE_STYLES}
              value={build.visuals.gaugeStyle}
              onChange={(v) => onSetVisualPart('gaugeStyle', v)}
            />
          </section>
        )}
      </aside>
    </div>
  );
};
