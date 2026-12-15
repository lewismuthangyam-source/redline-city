import React from 'react';
import type { CutsceneState } from '../game/types';

interface CutsceneOverlayProps {
  cutscene: CutsceneState;
  onSkip: () => void;
}

export const CutsceneOverlay: React.FC<CutsceneOverlayProps> = ({
  cutscene,
  onSkip,
}) => {
  const pct = Math.min(
    100,
    Math.max(0, Math.round((cutscene.elapsed / Math.max(0.1, cutscene.duration)) * 100)),
  );

  return (
    <div
      className="fixed inset-0 z-30 pointer-events-auto flex flex-col justify-between select-none"
      role="dialog"
      aria-modal="true"
      aria-label={cutscene.title}
    >
      {/* Top cinematic letterbox bar */}
      <div className="acrylic-panel border-x-0 border-t-0 px-5 sm:px-10 py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span
            className="w-2.5 h-6 shrink-0"
            style={{ backgroundColor: cutscene.accentColor }}
          />
          <div>
            <div
              className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.28em]"
              style={{ color: cutscene.accentColor }}
            >
              {cutscene.badge}
            </div>
            <h2 className="font-display italic text-2xl sm:text-3xl font-black uppercase tracking-[0.06em] text-white leading-none mt-0.5">
              {cutscene.title}
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={onSkip}
          className="-skew-x-6 px-4 py-2 bg-white/10 hover:bg-[#ff7a1a] text-white hover:text-[#090b10] border border-white/25 hover:border-[#ffd08a] text-xs font-bold uppercase tracking-[0.16em] cursor-pointer transition-colors"
        >
          <span className="skew-x-6 block">Skip [Space / Enter]</span>
        </button>
      </div>

      {/* Middle open 3D camera sweep */}
      <div className="flex-1 pointer-events-none" />

      {/* Bottom cinematic letterbox dialogue & progress bar */}
      <div className="acrylic-panel border-x-0 border-b-0 px-5 sm:px-10 py-5 flex flex-col gap-3">
        <div className="max-w-3xl">
          <div className="text-[11px] uppercase tracking-[0.26em] text-[#ffd08a] font-bold">
            {cutscene.speaker}
          </div>
          <p className="font-display italic text-xl sm:text-3xl font-bold text-white leading-snug mt-1">
            {cutscene.quote}
          </p>
        </div>

        <div className="h-1 bg-white/15 w-full overflow-hidden">
          <div
            className="h-full transition-all duration-100"
            style={{ width: `${pct}%`, backgroundColor: cutscene.accentColor }}
          />
        </div>
      </div>
    </div>
  );
};
