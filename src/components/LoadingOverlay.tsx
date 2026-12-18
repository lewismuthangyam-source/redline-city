import React from 'react';
import type { AssetLoadProgress } from '../game/assets';

interface LoadingOverlayProps {
  progress: AssetLoadProgress;
}

export const LoadingOverlay: React.FC<LoadingOverlayProps> = ({ progress }) => {
  const pct = Math.round(Math.max(0, Math.min(1, progress.ratio)) * 100);
  return (
    <div
      data-testid="loading-overlay"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#090b10] px-6 text-white"
    >
      <div className="w-full max-w-md flex flex-col gap-4">
        <div className="text-center">
          <div className="font-display italic text-5xl font-black uppercase tracking-[0.08em] leading-none text-white">
            REDLINE <span className="text-[#ff7a1a]">CITY</span>
          </div>
          <p className="text-[11px] uppercase tracking-[0.28em] text-[#7fe6ff] mt-2">
            Initializing Port Vance &amp; Asset Pipeline
          </p>
        </div>

        <div className="acrylic-card p-4 flex flex-col gap-2.5">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider">
            <span data-testid="loading-label" className="text-slate-200 truncate max-w-[72%]">
              {progress.currentLabel}
            </span>
            <span data-testid="loading-pct" className="font-mono-num text-[#ffd08a] font-bold">
              {pct}%
            </span>
          </div>
          <div className="w-full h-2 bg-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#ff7a1a] to-[#7fe6ff] transition-all duration-150"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[10px] font-mono-num text-slate-400">
            <span>
              Assets {progress.loadedCount}/{progress.totalCount}
            </span>
            <span>
              Meshopt:{progress.meshoptReady ? 'OK' : 'OFF'} · Draco:{progress.dracoConfigured ? 'OK' : 'OFF'} · KTX2:{progress.ktx2Configured ? 'OK' : 'OFF'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
