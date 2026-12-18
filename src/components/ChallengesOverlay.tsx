import React, { useState } from 'react';
import { CARS, CHALLENGES, EVENT_LABELS } from '../game/constants';
import type { EventType, HudSnapshot } from '../game/types';

interface ChallengesOverlayProps {
  snap: HudSnapshot;
  onStartChallenge: (id: number) => void;
  onClose: () => void;
}

const FILTER_TABS: Array<{ id: 'all' | EventType; label: string }> = [
  { id: 'all', label: 'All 64' },
  { id: 'sprint', label: 'Sprint' },
  { id: 'circuit', label: 'Circuit' },
  { id: 'knockout', label: 'Knockout' },
  { id: 'drag', label: 'Drag' },
  { id: 'speedtrap', label: 'Speedtrap' },
  { id: 'tollbooth', label: 'Tollbooth' },
  { id: 'drift', label: 'Drift' },
];

export const ChallengesOverlay: React.FC<ChallengesOverlayProps> = ({
  snap,
  onStartChallenge,
  onClose,
}) => {
  const [filter, setFilter] = useState<'all' | EventType>('all');
  const clearedCount = snap.save.challengesDone.filter(Boolean).length;
  const visible = CHALLENGES.filter((c) => filter === 'all' || c.category === filter);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-3 sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Challenge Series"
        className="w-full max-w-5xl max-h-[92vh] acrylic-modal flex flex-col overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display italic text-3xl font-black uppercase tracking-[0.08em] text-white leading-none">
              CHALLENGE <span className="text-[#ffd08a]">SERIES</span>
            </h2>
            <p className="text-xs uppercase tracking-[0.2em] text-slate-400 mt-1">
              {clearedCount}/64 Scripted Events Cleared · Assigned Spec Cars · Bonus Cash &amp; Jail Markers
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

        {/* Category Filter */}
        <div className="flex flex-wrap gap-1.5 px-5 py-2.5 border-b border-white/10">
          {FILTER_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`px-3 py-1 text-[11px] font-bold uppercase tracking-wider border cursor-pointer ${
                filter === t.id
                  ? 'bg-[#ff7a1a] border-[#ffd08a] text-[#090b10]'
                  : 'bg-white/5 border-white/15 text-slate-300 hover:border-white/35'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Challenge Grid */}
        <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {visible.map((ch) => {
            const done = !!snap.save.challengesDone[ch.id - 1];
            const car = CARS[ch.carIndex] ?? CARS[0];
            return (
              <div
                key={ch.id}
                className={`p-3 border flex flex-col justify-between gap-2.5 ${
                  done ? 'bg-emerald-950/35 border-emerald-500/40' : 'acrylic-card'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[10px] uppercase tracking-wider">
                    <span className="font-bold text-[#ffd08a]">{EVENT_LABELS[ch.category]}</span>
                    {done ? (
                      <span className="font-bold text-emerald-400">CLEARED</span>
                    ) : ch.targetHeat > 0 ? (
                      <span className="font-bold text-[#ff7a1a]">Heat {'★'.repeat(ch.targetHeat)}</span>
                    ) : (
                      <span className="text-slate-400">Open Street</span>
                    )}
                  </div>
                  <div className="text-base font-bold text-white mt-0.5">{ch.title}</div>
                  <div className="text-[11px] text-slate-300 mt-0.5">{car.name}</div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                  <div className="text-[11px] font-mono-num">
                    <span className="text-[#ffd08a] font-bold">+${ch.rewardCash.toLocaleString()}</span>
                    {ch.rewardMarker && <span className="text-[#7fe6ff] ml-1.5">+1 Marker</span>}
                  </div>
                  <button
                    type="button"
                    onClick={() => onStartChallenge(ch.id)}
                    className="px-3 py-1 text-[11px] font-bold uppercase tracking-wider bg-[#ff7a1a] hover:bg-[#ff9442] text-[#090b10] cursor-pointer"
                  >
                    {done ? 'Replay' : 'Launch'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
