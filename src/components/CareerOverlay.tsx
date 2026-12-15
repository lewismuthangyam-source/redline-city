import React, { useState } from 'react';
import { BLACKLIST, BOROUGHS, CARS, EVENT_LABELS } from '../game/constants';
import { evaluateRivalGate } from '../game/rules';
import type { HudSnapshot } from '../game/types';

interface CareerOverlayProps {
  snap: HudSnapshot;
  onChallengeRival: (rivalIndex: number) => void;
  onStartFinale: () => void;
  onReplayPrologue: () => void;
  onClose: () => void;
}

export const CareerOverlay: React.FC<CareerOverlayProps> = ({
  snap,
  onChallengeRival,
  onStartFinale,
  onReplayPrologue,
  onClose,
}) => {
  const { save } = snap;
  const firstActiveIdx = Math.max(0, BLACKLIST.findIndex((_, i) => (save.bl[i] | 0) < 3));
  const [selectedIdx, setSelectedIdx] = useState<number>(firstActiveIdx);
  const [actFilter, setActFilter] = useState<0 | 1 | 2 | 3 | 4>(0);

  const beatenCount = save.bl.filter((w) => w >= 3).length;
  const sovereignBeaten = (save.bl[BLACKLIST.length - 1] | 0) >= 3;
  const rival = BLACKLIST[selectedIdx] ?? BLACKLIST[0];
  const gate = evaluateRivalGate(save, selectedIdx);
  const ready = gate.unlocked && !gate.defeated && gate.milestonesMet && gate.bountyMet;
  const sigCar = CARS[rival.carIndex];
  const currentEvent = rival.events[Math.min(2, gate.wins)] ?? 'sprint';

  const filtered = BLACKLIST.map((r, i) => ({ r, i })).filter(
    ({ r }) => actFilter === 0 || r.act === actFilter,
  );

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-3 sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Blacklist 15 career"
        className="w-full max-w-5xl max-h-[92vh] acrylic-modal flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display italic text-3xl font-black uppercase tracking-[0.08em] text-white leading-none">
              BLACKLIST <span className="text-[#ff7a1a]">15</span>
            </h2>
            <p className="text-xs uppercase tracking-[0.2em] text-slate-400 mt-1">
              {beatenCount}/15 Rivals Defeated · {snap.unlockedBoroughs}/4 Boroughs Open · Bounty ${save.bty.toLocaleString()} · Milestones {save.ms}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onReplayPrologue}
              className="px-3 py-1.5 text-xs uppercase tracking-wider font-bold bg-white/8 hover:bg-white/15 border border-white/20 text-[#ffd08a] cursor-pointer"
            >
              Story Prologue
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-xs uppercase tracking-wider font-bold bg-[#ff7a1a] hover:bg-[#ff9442] text-[#090b10] cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>

        {/* Borough Unlock Ribbon */}
        <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-white/10 bg-white/[0.02]">
          {BOROUGHS.map((b) => {
            const open = snap.unlockedBoroughs > b.index;
            return (
              <div
                key={b.index}
                className={`px-3 py-2 border-r border-white/10 last:border-r-0 ${
                  open ? 'opacity-100' : 'opacity-45'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] uppercase tracking-wider">
                  <span style={{ color: open ? b.accentHex : '#94a3b8' }} className="font-bold">
                    Act {b.index + 1}
                  </span>
                  <span className={open ? 'text-[#7fe6ff]' : 'text-rose-400'}>
                    {open ? 'Unlocked' : `Beat ${b.unlockRivalName}`}
                  </span>
                </div>
                <div className="text-xs font-bold text-white truncate">{b.name}</div>
              </div>
            );
          })}
        </div>

        {/* Act Filter Tabs */}
        <div className="flex flex-wrap gap-1.5 px-5 py-2.5 border-b border-white/10">
          {([0, 1, 2, 3, 4] as const).map((act) => (
            <button
              key={act}
              type="button"
              onClick={() => setActFilter(act)}
              className={`px-3 py-1 text-[11px] font-bold uppercase tracking-wider border cursor-pointer ${
                actFilter === act
                  ? 'bg-[#ff7a1a] border-[#ffd08a] text-[#090b10]'
                  : 'bg-white/5 border-white/15 text-slate-300 hover:border-white/35'
              }`}
            >
              {act === 0 ? 'All 15' : `Act ${act}`}
            </button>
          ))}
        </div>

        {/* Main Split View */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12">
          {/* Rival List */}
          <div className="md:col-span-5 overflow-y-auto border-b md:border-b-0 md:border-r border-white/10 p-3 flex flex-col gap-1.5 max-h-[34vh] md:max-h-none">
            {filtered.map(({ r, i }) => {
              const g = evaluateRivalGate(save, i);
              const isSel = i === selectedIdx;
              return (
                <button
                  key={r.rank}
                  type="button"
                  onClick={() => setSelectedIdx(i)}
                  className={`px-3 py-2 text-left border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    isSel
                      ? 'bg-[#ff7a1a]/20 border-[#ff7a1a] text-white'
                      : g.defeated
                        ? 'bg-emerald-950/30 border-emerald-500/30 text-slate-200'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:border-white/30'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="font-mono-num text-xs font-black w-7 text-center py-0.5 shrink-0 text-[#090b10]"
                      style={{ backgroundColor: r.color }}
                    >
                      #{r.rank}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate flex items-center gap-1.5">
                        <span>{r.name}</span>
                        {r.captainTheme && (
                          <span className="text-[9px] uppercase px-1 bg-[#ffd08a]/20 text-[#ffd08a] border border-[#ffd08a]/40">
                            Captain
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {r.borough} · {r.signatureCar}
                      </div>
                    </div>
                  </div>
                  <div className="text-[10px] font-mono-num shrink-0 font-bold">
                    {g.defeated ? (
                      <span className="text-emerald-400">CLEARED</span>
                    ) : g.unlocked ? (
                      <span className="text-[#ffd08a]">{g.wins}/3</span>
                    ) : (
                      <span className="text-slate-500">LOCKED</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Rival Dossier */}
          <div className="md:col-span-7 overflow-y-auto p-5 flex flex-col justify-between gap-4">
            <div className="flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[10px] uppercase tracking-[0.24em] text-[#ffd08a]">
                    Blacklist #{rival.rank} · {rival.alias} · {rival.borough}
                  </div>
                  <h3 className="font-display italic text-4xl font-black uppercase text-white mt-0.5">
                    {rival.name}
                  </h3>
                </div>
                <div className="text-right">
                  <div className="text-[10px] uppercase text-slate-400">Pink Slip Prize</div>
                  <div className="text-xs font-bold text-[#7fe6ff]">{sigCar?.name ?? rival.signatureCar}</div>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{rival.bio}</p>
              <blockquote className="text-xs italic text-[#ffd08a] border-l-2 border-[#ff7a1a] pl-3 py-0.5">
                &ldquo;{rival.quote}&rdquo;
              </blockquote>

              {rival.captainTheme && (
                <div className="px-3 py-2 bg-white/5 border border-[#ffd08a]/25 text-xs flex items-center justify-between">
                  <span className="text-slate-300 uppercase tracking-wider text-[10px]">
                    Boss Finale Theme (Stage 3/3)
                  </span>
                  <span className="font-bold text-[#ffd08a]">
                    {rival.captainTheme.title} ({rival.captainTheme.bpm} BPM)
                  </span>
                </div>
              )}

              {/* 3-Part Challenge Gates */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                <div className={`p-2.5 border ${gate.defeated ? 'border-emerald-500/40 bg-emerald-950/20' : 'border-white/15 bg-white/5'}`}>
                  <div className="text-[10px] uppercase text-slate-400">Showdown Wins</div>
                  <div className="font-mono-num text-base font-bold text-white mt-0.5">
                    {gate.wins} / {gate.requiredWins}
                  </div>
                  <div className="text-[10px] text-[#ff7a1a] mt-0.5">
                    Next: {EVENT_LABELS[currentEvent]}
                  </div>
                </div>

                <div className={`p-2.5 border ${gate.milestonesMet ? 'border-[#7fe6ff]/40 bg-[#7fe6ff]/10' : 'border-rose-500/40 bg-rose-950/20'}`}>
                  <div className="text-[10px] uppercase text-slate-400">Pursuit Milestones</div>
                  <div className="font-mono-num text-base font-bold text-white mt-0.5">
                    {save.ms} / {rival.requiredMilestones}
                  </div>
                  <div className="text-[10px] text-slate-300 mt-0.5">
                    {gate.milestonesMet ? 'Requirement Met' : 'Earn in Police Pursuits'}
                  </div>
                </div>

                <div className={`p-2.5 border ${gate.bountyMet ? 'border-[#7fe6ff]/40 bg-[#7fe6ff]/10' : 'border-rose-500/40 bg-rose-950/20'}`}>
                  <div className="text-[10px] uppercase text-slate-400">Career Bounty</div>
                  <div className="font-mono-num text-base font-bold text-white mt-0.5">
                    ${save.bty.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-slate-300 mt-0.5">
                    Req: ${rival.requiredBounty.toLocaleString()}
                  </div>
                </div>
              </div>
            </div>

            {/* Action Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10">
              {sovereignBeaten && (
                <button
                  type="button"
                  onClick={onStartFinale}
                  className="-skew-x-6 px-5 py-2.5 bg-[#d4af37] hover:bg-[#ffe175] text-[#090b10] font-display text-lg font-bold uppercase tracking-wider cursor-pointer"
                >
                  <span className="skew-x-6 block">Launch Heat 6 Bridge Escape</span>
                </button>
              )}

              <button
                type="button"
                disabled={!ready}
                onClick={() => onChallengeRival(selectedIdx)}
                className="-skew-x-6 px-6 py-2.5 bg-[#ff7a1a] hover:bg-[#ff9442] text-[#090b10] font-display text-xl font-bold uppercase tracking-[0.08em] cursor-pointer disabled:bg-white/10 disabled:text-slate-500 disabled:cursor-not-allowed ml-auto"
              >
                <span className="skew-x-6 block">
                  {gate.defeated
                    ? 'Rival Defeated'
                    : !gate.unlocked
                      ? 'Beat Previous Rival First'
                      : !ready
                        ? 'Meet Bounty & Milestones'
                        : `Race Event ${gate.wins + 1}/3 (${EVENT_LABELS[currentEvent]})`}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
