import React, { useRef } from 'react';
import { PHOTO_FILTER_PRESETS } from '../game/constants';
import type { RedlineEngine } from '../game/engine';
import { formatKeyLabel } from '../game/settings';
import type { HudSnapshot, PhotoFilterPreset } from '../game/types';

interface PhotoModeOverlayProps {
  snap: HudSnapshot;
  engine: RedlineEngine;
}

const FILTER_ORDER: readonly PhotoFilterPreset[] = [
  'none',
  'noir',
  'sunset',
  'cyber',
  'vintage',
];

export const PhotoModeOverlay: React.FC<PhotoModeOverlayProps> = ({ snap, engine }) => {
  const pm = snap.photoMode;
  const dragRef = useRef<{ active: boolean; mode: 'orbit' | 'pan'; x: number; y: number }>({
    active: false,
    mode: 'orbit',
    x: 0,
    y: 0,
  });

  if (!pm) return null;

  const kb = snap.settings.keyBindings;
  const photoKey = formatKeyLabel(kb.photoMode);
  const flyKeys = `${formatKeyLabel(kb.throttle)}${formatKeyLabel(kb.steerLeft)}${formatKeyLabel(kb.brake)}${formatKeyLabel(kb.steerRight)}`;
  const elevKeys = `${formatKeyLabel(kb.speedBreaker)}/${formatKeyLabel(kb.shiftUp)}`;

  return (
    <div className="fixed inset-0 z-30 select-none overflow-hidden">
      {/* Vignette radial overlay (kept strictly below the bottom controls dock) */}
      {pm.vignette > 0.01 && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none"
          style={{
            background: `radial-gradient(circle at center, rgba(0,0,0,0) 44%, rgba(0,0,0,${(pm.vignette * 0.88).toFixed(3)}) 100%)`,
          }}
        />
      )}

      {/* Full-screen pointer hit layer for orbit / pan / zoom */}
      <div
        data-testid="photo-viewport-layer"
        className="fixed inset-0 cursor-grab active:cursor-grabbing"
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragRef.current = {
            active: true,
            mode: e.button === 2 || e.shiftKey ? 'pan' : 'orbit',
            x: e.clientX,
            y: e.clientY,
          };
        }}
        onPointerMove={(e) => {
          if (!dragRef.current.active) return;
          const dx = e.clientX - dragRef.current.x;
          const dy = e.clientY - dragRef.current.y;
          dragRef.current.x = e.clientX;
          dragRef.current.y = e.clientY;
          if (dragRef.current.mode === 'pan') {
            engine.panPhotoCamera(dx, dy);
          } else {
            engine.orbitPhotoCamera(dx, dy);
          }
        }}
        onPointerUp={(e) => {
          dragRef.current.active = false;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        onPointerCancel={() => {
          dragRef.current.active = false;
        }}
        onWheel={(e) => {
          e.preventDefault();
          engine.zoomPhotoCamera(e.deltaY);
        }}
      />

      {/* Minimal top-left Photo Mode badge */}
      <div className="fixed top-3 left-3 pointer-events-none flex items-center gap-2">
        <div className="acrylic-bar px-3 py-1 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#ff7a1a]" />
          <span className="font-display italic text-sm font-bold uppercase tracking-[0.14em] text-white">
            Photo Mode
          </span>
          <span className="text-[10px] font-mono-num text-slate-300">
            Paused · {pm.clockLabel}
          </span>
        </div>
        {pm.lastSavedFilename && (
          <div
            data-testid="photo-saved-badge"
            className="acrylic-bar border-emerald-400/60 px-2.5 py-1 text-[10px] font-mono-num text-emerald-300"
          >
            Saved {pm.lastSavedFilename}
          </div>
        )}
      </div>

      {/* Bottom compact controls dock */}
      <div
        data-testid="photo-mode-dock"
        className="fixed bottom-3 left-1/2 -translate-x-1/2 w-[calc(100vw-24px)] max-w-4xl acrylic-modal px-4 py-3 flex flex-col gap-2.5 pointer-events-auto"
      >
        {/* Row 1: Filter presets + Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
              Filter
            </span>
            {FILTER_ORDER.map((id) => {
              const spec = PHOTO_FILTER_PRESETS[id];
              const active = pm.filterPreset === id;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`photo-filter-${id}`}
                  onClick={() => engine.setPhotoModeParam({ filterPreset: id })}
                  className={`px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider border cursor-pointer ${
                    active
                      ? 'bg-[#ff7a1a] border-[#ffd08a] text-[#090b10]'
                      : 'bg-white/5 border-white/15 text-slate-200 hover:border-white/40'
                  }`}
                >
                  {spec.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="photo-save-btn"
              onClick={() => engine.capturePhotoScreenshot()}
              className="px-3 py-1.5 bg-[#7fe6ff] hover:bg-[#a6efff] text-[#090b10] font-display text-sm font-bold uppercase tracking-[0.08em] cursor-pointer"
            >
              Save Screenshot
            </button>
            <button
              type="button"
              data-testid="photo-exit-btn"
              onClick={() => engine.exitPhotoMode()}
              className="px-3 py-1.5 bg-white/10 hover:bg-white/20 border border-white/25 text-white text-[11px] font-bold uppercase tracking-wider cursor-pointer"
            >
              Exit [{photoKey} / Esc]
            </button>
          </div>
        </div>

        {/* Row 2: Camera & Color sliders */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-3 gap-y-2 text-[10px]">
          <label className="flex flex-col gap-1">
            <span className="flex justify-between uppercase tracking-wider text-slate-300">
              <span>FOV</span>
              <span className="font-mono-num text-[#ffd08a]">{Math.round(pm.fov)}°</span>
            </span>
            <input
              type="range"
              data-testid="photo-fov-slider"
              min={25}
              max={105}
              step={1}
              value={pm.fov}
              onChange={(e) => engine.setPhotoModeParam({ fov: Number(e.target.value) })}
              className="w-full accent-[#ff7a1a] cursor-pointer"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="flex justify-between uppercase tracking-wider text-slate-300">
              <span>Time</span>
              <span className="font-mono-num text-[#7fe6ff]">{pm.clockLabel}</span>
            </span>
            <input
              type="range"
              data-testid="photo-time-slider"
              min={0}
              max={23.9}
              step={0.1}
              value={pm.clockHour}
              onChange={(e) => engine.setPhotoModeParam({ clockHour: Number(e.target.value) })}
              className="w-full accent-[#7fe6ff] cursor-pointer"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="flex justify-between uppercase tracking-wider text-slate-300">
              <span>Vignette</span>
              <span className="font-mono-num text-white">{Math.round(pm.vignette * 100)}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={pm.vignette}
              onChange={(e) => engine.setPhotoModeParam({ vignette: Number(e.target.value) })}
              className="w-full accent-[#ff7a1a] cursor-pointer"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="flex justify-between uppercase tracking-wider text-slate-300">
              <span>Sat</span>
              <span className="font-mono-num text-white">{Math.round(pm.saturation * 100)}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={2}
              step={0.05}
              value={pm.saturation}
              onChange={(e) => engine.setPhotoModeParam({ saturation: Number(e.target.value) })}
              className="w-full accent-[#ff7a1a] cursor-pointer"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="flex justify-between uppercase tracking-wider text-slate-300">
              <span>Contrast</span>
              <span className="font-mono-num text-white">{Math.round(pm.contrast * 100)}%</span>
            </span>
            <input
              type="range"
              min={0.5}
              max={2}
              step={0.05}
              value={pm.contrast}
              onChange={(e) => engine.setPhotoModeParam({ contrast: Number(e.target.value) })}
              className="w-full accent-[#ff7a1a] cursor-pointer"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="flex justify-between uppercase tracking-wider text-slate-300">
              <span>Warmth</span>
              <span className="font-mono-num text-white">
                {pm.warmth > 0 ? `+${Math.round(pm.warmth * 100)}` : Math.round(pm.warmth * 100)}
              </span>
            </span>
            <input
              type="range"
              min={-1}
              max={1}
              step={0.05}
              value={pm.warmth}
              onChange={(e) => engine.setPhotoModeParam({ warmth: Number(e.target.value) })}
              className="w-full accent-[#7fe6ff] cursor-pointer"
            />
          </label>
        </div>

        {/* Row 3: Compact fly/orbit hint */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[9px] uppercase tracking-[0.14em] text-slate-400">
          <span>
            Drag Orbit · Right/Shift-Drag Pan · Scroll Zoom · {flyKeys} / Arrows Fly · {elevKeys} Elev
          </span>
          <span>Exiting restores exact time, FOV &amp; pursuit state</span>
        </div>
      </div>
    </div>
  );
};
