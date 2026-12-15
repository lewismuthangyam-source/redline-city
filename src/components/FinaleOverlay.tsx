import React from 'react';
import type { HudSnapshot } from '../game/types';

interface FinaleOverlayProps {
  snap: HudSnapshot;
  onFreeRoam: () => void;
  onMainMenu: () => void;
}

export const FinaleOverlay: React.FC<FinaleOverlayProps> = ({
  snap,
  onFreeRoam,
  onMainMenu,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/72 p-5">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Campaign Finale Complete"
        className="w-full max-w-2xl acrylic-modal border-[#d4af37]/70 p-7 sm:p-9 text-center flex flex-col items-center gap-4"
      >
        <div className="text-xs font-bold uppercase tracking-[0.32em] text-[#d4af37]">
          Harbor Bridge Crossed · Broadcast Tower Reached
        </div>
        <h2 className="font-display italic text-4xl sm:text-6xl font-black uppercase text-white leading-none">
          CROWN <span className="text-[#d4af37]">RECLAIMED</span>
        </h2>
        <p className="text-sm sm:text-base text-slate-300 max-w-xl leading-relaxed">
          You cleared Sergeant Cross’s Street Racing Unit off Harbor Bridge under Heat 6, broadcast Sovereign’s sabotage proof city-wide, and reclaimed your Signature Crown GT. Port Vance belongs to you.
        </p>

        <div className="w-full grid grid-cols-3 gap-3 border-y border-white/10 py-4 my-1">
          <div>
            <div className="text-[10px] uppercase text-slate-400">Finale Bonus</div>
            <div className="font-mono-num text-lg font-bold text-[#ffd08a]">+$250,000</div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-slate-400">Career Bounty</div>
            <div className="font-mono-num text-lg font-bold text-[#7fe6ff]">
              ${snap.save.bty.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-slate-400">Top Speed</div>
            <div className="font-mono-num text-lg font-bold text-white">
              {snap.save.topSpeedKmh} km/h
            </div>
          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-3 mt-1">
          <button
            type="button"
            onClick={onFreeRoam}
            className="-skew-x-6 px-6 py-2.5 bg-[#ff7a1a] hover:bg-[#ff9442] text-[#090b10] font-display text-xl font-bold uppercase tracking-[0.08em] cursor-pointer"
          >
            <span className="skew-x-6 block">Keep Driving Crown GT</span>
          </button>
          <button
            type="button"
            onClick={onMainMenu}
            className="-skew-x-6 px-6 py-2.5 bg-white/10 hover:bg-white/20 border border-white/20 text-white font-display text-xl font-bold uppercase tracking-[0.08em] cursor-pointer"
          >
            <span className="skew-x-6 block">Main Menu</span>
          </button>
        </div>
      </div>
    </div>
  );
};
