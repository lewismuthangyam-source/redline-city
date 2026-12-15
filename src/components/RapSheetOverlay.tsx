import React from 'react';
import { BLACKLIST, CARS, CHALLENGES } from '../game/constants';
import type { HudSnapshot } from '../game/types';

interface RapSheetOverlayProps {
  snap: HudSnapshot;
  onClose: () => void;
}

export const RapSheetOverlay: React.FC<RapSheetOverlayProps> = ({ snap, onClose }) => {
  const { save } = snap;
  const rivalsCleared = save.bl.filter((w) => w >= 3).length;
  const challengesCleared = save.challengesDone.filter(Boolean).length;
  const ownedCars = save.own.filter(Boolean).length;

  const stats = [
    { label: 'Total Bounty', value: `$${save.bty.toLocaleString()}`, accent: '#ffd08a' },
    { label: 'Lifetime Cost to State', value: `$${save.totalCostToState.toLocaleString()}`, accent: '#ff7a1a' },
    { label: 'Pursuit Milestones', value: `${save.ms}`, accent: '#7fe6ff' },
    { label: 'Pursuits Evaded', value: `${save.pursuitsEvaded}`, accent: '#7fe6ff' },
    { label: 'Cops Wrecked', value: `${save.copsWrecked}`, accent: '#ff7a1a' },
    { label: 'Recorded Infractions', value: `${save.inf}`, accent: '#ffd08a' },
    { label: 'Speed Camera Tickets', value: `${save.tk}`, accent: '#ff7a1a' },
    { label: 'Times Busted', value: `${save.timesBusted}`, accent: '#f43f5e' },
    { label: 'Top Recorded Speed', value: `${save.topSpeedKmh} km/h`, accent: '#7fe6ff' },
    { label: 'Street Events Won', value: `${save.eventsWon}`, accent: '#ffd08a' },
    { label: 'Blacklist Rivals', value: `${rivalsCleared} / ${BLACKLIST.length}`, accent: '#ffd08a' },
    { label: 'Challenge Series', value: `${challengesCleared} / ${CHALLENGES.length}`, accent: '#7fe6ff' },
  ];

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Police Rap Sheet"
        className="w-full max-w-3xl max-h-[90vh] acrylic-modal flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display italic text-3xl font-black uppercase tracking-[0.08em] text-white leading-none">
              PVPD <span className="text-[#ff7a1a]">RAP SHEET</span>
            </h2>
            <p className="text-xs uppercase tracking-[0.2em] text-slate-400 mt-1">
              Permanent Street Record · Garage {ownedCars}/{CARS.length} · Jail Markers {save.mk}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs uppercase font-bold bg-[#ff7a1a] hover:bg-[#ff9442] text-[#090b10] cursor-pointer"
          >
            Close
          </button>
        </div>

        <div className="p-5 grid grid-cols-2 sm:grid-cols-3 gap-3 overflow-y-auto">
          {stats.map((s) => (
            <div key={s.label} className="acrylic-card p-3.5">
              <div className="text-[10px] uppercase tracking-[0.18em] text-slate-400">
                {s.label}
              </div>
              <div
                className="font-mono-num text-xl sm:text-2xl font-bold mt-1"
                style={{ color: s.accent }}
              >
                {s.value}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
