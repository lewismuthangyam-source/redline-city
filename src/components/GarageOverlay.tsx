import React, { useEffect, useState } from 'react';
import {
  BODY_KITS,
  CARS,
  DECAL_STYLES,
  GAUGE_STYLES,
  HOOD_STYLES,
  PAINT_SWATCHES,
  PART_TIER_NAMES,
  RIM_COLORS,
  ROOF_SCOOPS,
  SPOILER_STYLES,
  UPGRADE_COSTS,
  UPGRADE_NAMES,
  VINYL_STYLES,
  WHEEL_STYLES,
  WINDOW_TINTS,
} from '../game/constants';
import {
  type CarPerformanceClass,
  computeCarStats,
  getCarClassTier,
  getCarUnlockText,
  isCarSelectable,
} from '../game/rules';
import type { CarVisualConfig, HudSnapshot, TuningConfig } from '../game/types';
import { BrandBadge } from './BrandBadge';

interface GarageOverlayProps {
  snap: HudSnapshot;
  onSelectCar: (index: number) => void;
  onBuyUpgrade: (slot: 0 | 1 | 2 | 3) => void;
  onSetTuning: (key: keyof TuningConfig, value: number) => void;
  onSetVisualPart: (key: keyof CarVisualConfig, value: number) => void;
  onSetPaint: (index: number) => void;
  onSetWheelStyle: (index: number) => void;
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
  onSetWheelStyle,
  onExit,
}) => {
  const { save } = snap;
  const [tab, setTab] = useState<GarageTab>(
    snap.shopMode === 'parts' ? 'tuning' : 'cars',
  );
  const [classFilter, setClassFilter] = useState<'ALL' | CarPerformanceClass>('ALL');

  useEffect(() => {
    setTab(snap.shopMode === 'parts' ? 'tuning' : 'cars');
  }, [snap.shopMode]);

  const stats = computeCarStats(save);
  const activeCar = CARS[save.sel] ?? CARS[0];
  const lockedForAction = snap.heat > 0 || snap.raceActive;
  const carHeat = save.hs[save.sel] | 0;
  const carStrikes = save.sk[save.sel] | 0;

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
                Hold W: Rev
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
                const lvl = save.up[slot];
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
                    val: save.tuning.rideHeight,
                  },
                  {
                    key: 'aero',
                    label: 'Aero Downforce',
                    left: 'Low Drag (+Top Speed)',
                    right: 'High DF (+Cornering)',
                    val: save.tuning.aero,
                  },
                  {
                    key: 'nitrousMix',
                    label: 'Nitrous Mix',
                    left: 'Long Burn',
                    right: 'High Boost',
                    val: save.tuning.nitrousMix,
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
              value={save.visuals.bodyKit}
              onChange={(v) => onSetVisualPart('bodyKit', v)}
            />
            <OptionGrid
              label="Rear Spoiler"
              items={SPOILER_STYLES}
              value={save.visuals.spoiler}
              onChange={(v) => onSetVisualPart('spoiler', v)}
            />
            <OptionGrid
              label="Hood Cowl"
              items={HOOD_STYLES}
              value={save.visuals.hood}
              onChange={(v) => onSetVisualPart('hood', v)}
            />
            <OptionGrid
              label="Roof Scoop"
              items={ROOF_SCOOPS}
              value={save.visuals.roofScoop}
              onChange={(v) => onSetVisualPart('roofScoop', v)}
            />
            <OptionGrid
              label="Window Tint"
              items={WINDOW_TINTS}
              value={save.visuals.tint}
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
                      save.wc === i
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
                      save.visuals.rimColor === i ? 'border-white scale-110' : 'border-white/25'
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
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1.5">Paint Finish</div>
              <div className="flex flex-wrap gap-2">
                {PAINT_SWATCHES.map((hex, i) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Paint swatch ${i + 1}`}
                    onClick={() => onSetPaint(i)}
                    className={`w-7 h-7 cursor-pointer border-2 transition-transform ${
                      save.pc === i ? 'border-white scale-110' : 'border-white/25 hover:scale-105'
                    }`}
                    style={{ backgroundColor: hexToCss(hex) }}
                  />
                ))}
              </div>
            </div>

            <OptionGrid
              label="Vinyl Wrap"
              items={VINYL_STYLES}
              value={save.visuals.vinyl}
              onChange={(v) => onSetVisualPart('vinyl', v)}
            />
            <OptionGrid
              label="Door Decals"
              items={DECAL_STYLES}
              value={save.visuals.decal}
              onChange={(v) => onSetVisualPart('decal', v)}
            />
            <OptionGrid
              label="HUD Speedometer Gauge"
              items={GAUGE_STYLES}
              value={save.visuals.gaugeStyle}
              onChange={(v) => onSetVisualPart('gaugeStyle', v)}
            />
          </section>
        )}
      </aside>
    </div>
  );
};
