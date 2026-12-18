import React, { useState } from 'react';
import { BLACKLIST } from '../game/constants';
import type { RedlineEngine } from '../game/engine';
import { formatKeyLabel } from '../game/settings';
import type { HudSnapshot } from '../game/types';
import { OptionsModal, type OptionsTab } from './OptionsModal';

export const PAUSE_TOP_BUTTON_COUNT = 6;

interface PauseModalProps {
  snap: HudSnapshot;
  engine: RedlineEngine;
  onResume: () => void;
  onOpenMap: () => void;
  onRestartEvent: () => void;
  onOpenGarage: () => void;
  onOpenCareer: () => void;
  onOpenChallenges: () => void;
  onOpenRapSheet: () => void;
  onMainMenu: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  snap,
  engine,
  onResume,
  onOpenMap,
  onRestartEvent,
  onOpenGarage,
  onOpenCareer,
  onOpenChallenges,
  onOpenRapSheet,
  onMainMenu,
}) => {
  const [optionsTab, setOptionsTab] = useState<OptionsTab | null>(null);
  const beaten = snap.save.bl.filter((w) => w >= 3).length;
  const inEvent = snap.raceActive || snap.finaleActive;

  if (optionsTab) {
    return (
      <OptionsModal
        snap={snap}
        engine={engine}
        initialTab={optionsTab}
        onClose={() => setOptionsTab(null)}
        onOpenGarage={onOpenGarage}
        onOpenCareer={onOpenCareer}
        onOpenChallenges={onOpenChallenges}
        onOpenRapSheet={onOpenRapSheet}
      />
    );
  }

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/65 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Game paused"
        className="w-full max-w-md acrylic-modal p-6 flex flex-col gap-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-display italic text-4xl font-black uppercase tracking-[0.08em] text-white leading-none">
              PAUSED
            </h2>
            <p className="text-xs uppercase tracking-[0.2em] text-[#ffd08a] mt-1">
              {snap.boroughName} · {snap.district}
            </p>
          </div>
          <div className="text-right font-mono-num text-[11px] text-slate-300">
            <div className="text-[#7fe6ff] font-bold">{snap.clockLabel}</div>
            <div>{snap.moonPhaseName}</div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 border-y border-white/10 py-3 text-center">
          <div>
            <div className="text-[10px] uppercase text-slate-400">Cash</div>
            <div className="font-mono-num text-sm font-bold text-[#ffd08a]">
              ${snap.cash.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-slate-400">Blacklist</div>
            <div className="font-mono-num text-sm font-bold text-white">
              {beaten}/{BLACKLIST.length}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-slate-400">Heat</div>
            <div className="font-mono-num text-sm font-bold text-[#ff7a1a]">
              {snap.heat}★
            </div>
          </div>
        </div>

        {/* Compact Music Mini-Player */}
        <div className="acrylic-card px-3 py-2 flex items-center justify-between gap-2 text-xs">
          <div className="min-w-0 flex-1">
            <div className="text-[9px] uppercase tracking-wider text-[#7fe6ff] font-bold">
              {snap.music.station}
            </div>
            <div className="text-slate-100 font-semibold truncate">
              {snap.music.title}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => engine.prevRadioTrack()}
              title="Previous Track"
              className="px-2 py-1 bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              ⏮
            </button>
            <button
              type="button"
              onClick={() =>
                snap.save.musicSource === 'my_music'
                  ? engine.toggleMyMusicPause()
                  : engine.toggleRadioMute()
              }
              title="Play / Pause"
              className="px-2 py-1 bg-white/10 hover:bg-white/20 text-[#ffd08a] font-bold cursor-pointer"
            >
              {snap.save.musicSource === 'my_music'
                ? snap.myMusic.paused
                  ? '▶'
                  : '⏸'
                : snap.radioMuted
                  ? '▶'
                  : '⏸'}
            </button>
            <button
              type="button"
              onClick={() => engine.skipRadioTrack()}
              title={`Next Track [${formatKeyLabel(snap.settings.keyBindings.nextTrack)}]`}
              className="px-2 py-1 bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              ⏭
            </button>
          </div>
        </div>

        {/* Strictly 6 clean top-level Pause Menu buttons */}
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onResume}
            className="-skew-x-6 px-4 py-2.5 bg-[#ff7a1a] hover:bg-[#ff9442] text-[#090b10] font-display text-xl font-bold uppercase tracking-[0.08em] cursor-pointer"
          >
            <span className="skew-x-6 block">Resume</span>
          </button>

          <button
            type="button"
            onClick={onOpenMap}
            className="-skew-x-6 px-4 py-2 acrylic-card hover:border-[#7fe6ff] text-[#7fe6ff] font-display text-lg font-bold uppercase tracking-[0.08em] cursor-pointer"
          >
            <span className="skew-x-6 block">World Map</span>
          </button>

          <button
            type="button"
            disabled={!inEvent}
            onClick={onRestartEvent}
            className="-skew-x-6 px-4 py-2 acrylic-card hover:border-[#ffd08a] text-[#ffd08a] font-display text-lg font-bold uppercase tracking-[0.08em] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span className="skew-x-6 block">Restart Event</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setOptionsTab('graphics')}
              className="acrylic-card px-3 py-2 hover:border-white text-white font-display text-base font-bold uppercase tracking-[0.08em] cursor-pointer"
            >
              Options
            </button>
            <button
              type="button"
              onClick={() => setOptionsTab('controls')}
              className="acrylic-card px-3 py-2 hover:border-[#7fe6ff] text-slate-200 font-display text-base font-bold uppercase tracking-[0.08em] cursor-pointer"
            >
              Controls
            </button>
          </div>

          <button
            type="button"
            onClick={onMainMenu}
            className="-skew-x-6 px-4 py-2 acrylic-card hover:border-rose-400/50 text-slate-300 font-display text-lg font-bold uppercase tracking-[0.08em] cursor-pointer"
          >
            <span className="skew-x-6 block">Main Menu</span>
          </button>
        </div>
      </div>
    </div>
  );
};
