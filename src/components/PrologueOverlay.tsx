import React from 'react';
import { PROLOGUE_SCENES } from '../game/constants';

interface PrologueOverlayProps {
  sceneIndex: number;
  onAdvance: () => void;
  onSkip: () => void;
}

export const PrologueOverlay: React.FC<PrologueOverlayProps> = ({
  sceneIndex,
  onAdvance,
  onSkip,
}) => {
  const scene = PROLOGUE_SCENES[sceneIndex] ?? PROLOGUE_SCENES[0];
  const isLast = sceneIndex >= PROLOGUE_SCENES.length - 1;

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between p-5 sm:p-10 bg-black/68">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span
            className="w-2.5 h-6"
            style={{ backgroundColor: scene.accentColor }}
          />
          <div>
            <div className="text-[10px] font-mono-num uppercase tracking-[0.28em] text-slate-400">
              {scene.chapter}
            </div>
            <div className="text-xs font-bold uppercase tracking-[0.18em] text-white">
              {scene.location}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onSkip}
          className="px-3 py-1.5 text-xs uppercase tracking-[0.2em] font-bold bg-white/8 hover:bg-white/15 border border-white/20 text-slate-200 cursor-pointer"
        >
          Skip Story
        </button>
      </div>

      {/* Center Narrative Card */}
      <div className="my-auto max-w-2xl mx-auto w-full acrylic-modal p-6 sm:p-9">
        <div
          className="text-xs font-bold uppercase tracking-[0.28em] mb-3"
          style={{ color: scene.accentColor }}
        >
          {scene.speaker}
        </div>
        <h2 className="font-display italic text-2xl sm:text-4xl font-black text-white leading-tight">
          {scene.line}
        </h2>
        <p className="mt-4 text-sm sm:text-base text-slate-300 leading-relaxed border-l-2 pl-4" style={{ borderColor: scene.accentColor }}>
          {scene.subtext}
        </p>

        {/* Progress & Actions */}
        <div className="mt-7 pt-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            {PROLOGUE_SCENES.map((s, idx) => (
              <span
                key={s.id}
                className={`h-1.5 transition-all ${
                  idx === sceneIndex
                    ? 'w-8 bg-[#ff7a1a]'
                    : idx < sceneIndex
                      ? 'w-4 bg-[#ffd08a]/60'
                      : 'w-4 bg-white/15'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={onAdvance}
            className="-skew-x-6 px-6 py-2.5 bg-[#ff7a1a] hover:bg-[#ff9442] text-[#090b10] font-display text-xl font-bold uppercase tracking-[0.1em] cursor-pointer"
          >
            <span className="skew-x-6 block">
              {isLast ? 'Enter Port Vance' : 'Next Scene [Space]'}
            </span>
          </button>
        </div>
      </div>

      {/* Bottom Caption */}
      <div className="text-center text-[11px] uppercase tracking-[0.24em] text-slate-400">
        Stolen Crown Campaign · Act I Ignition
      </div>
    </div>
  );
};
