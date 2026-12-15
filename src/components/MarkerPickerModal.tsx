import React from 'react';
import type { BonusMarkerKind, HudSnapshot } from '../game/types';

interface MarkerPickerModalProps {
  snap: HudSnapshot;
  onPick: (cardIndex: number) => void;
  onClose: () => void;
}

function getKindBadge(kind: BonusMarkerKind): { label: string; border: string; text: string; bg: string } {
  switch (kind) {
    case 'pinkslip':
      return {
        label: 'PINK SLIP',
        border: 'border-[#d4af37]',
        text: 'text-[#d4af37]',
        bg: 'bg-[#d4af37]/15',
      };
    case 'cash':
      return {
        label: 'CASH BONUS',
        border: 'border-[#ffd08a]',
        text: 'text-[#ffd08a]',
        bg: 'bg-[#ffd08a]/15',
      };
    case 'upgrade':
      return {
        label: 'JUNKMAN PART',
        border: 'border-[#7fe6ff]',
        text: 'text-[#7fe6ff]',
        bg: 'bg-[#7fe6ff]/15',
      };
    case 'jail':
      return {
        label: 'GET OUT FREE',
        border: 'border-emerald-400',
        text: 'text-emerald-300',
        bg: 'bg-emerald-500/15',
      };
    case 'clear_impound':
      return {
        label: 'STRIKE CLEAR',
        border: 'border-rose-400',
        text: 'text-rose-300',
        bg: 'bg-rose-500/15',
      };
  }
}

export const MarkerPickerModal: React.FC<MarkerPickerModalProps> = ({
  snap,
  onPick,
  onClose,
}) => {
  const picker = snap.markerPicker;
  if (!picker) return null;

  const donePicking = picker.picksRemaining <= 0;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Blacklist #${picker.rivalRank} Bonus Markers`}
        className="w-full max-w-2xl acrylic-modal p-6 sm:p-7 flex flex-col gap-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-3.5">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.26em] text-[#ff7a1a]">
              Blacklist #{picker.rivalRank} Defeated · {picker.rivalName}
            </div>
            <h2 className="font-display italic text-3xl sm:text-4xl font-black uppercase tracking-[0.06em] text-white leading-none mt-1">
              PICK 2 BONUS MARKERS
            </h2>
            <p className="text-xs text-slate-300 mt-1">
              Select two of the six Backroom Markers. Pink slip awards {picker.carName} free; remaining cars unlock for purchase.
            </p>
          </div>

          <div className="acrylic-card px-3.5 py-2 text-right shrink-0">
            <div className="text-[10px] uppercase tracking-[0.2em] text-slate-400">
              Picks Left
            </div>
            <div className="font-mono-num text-2xl font-bold text-[#ffd08a] leading-none mt-0.5">
              {picker.picksRemaining} / 2
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {picker.cards.map((card, idx) => {
            const revealed = card.revealed;
            const badge = getKindBadge(card.kind);
            const canClick = !revealed && !donePicking;

            return (
              <button
                key={card.id}
                type="button"
                disabled={!canClick}
                onClick={() => onPick(idx)}
                aria-label={revealed ? `${card.title}: ${card.subtitle}` : `Bonus Marker ${idx + 1}`}
                className={`min-h-[126px] p-4 border text-left flex flex-col justify-between transition-all ${
                  revealed
                    ? `${badge.bg} ${badge.border} cursor-default`
                    : canClick
                      ? 'acrylic-card border-white/20 hover:border-[#ff7a1a] hover:-translate-y-0.5 cursor-pointer'
                      : 'acrylic-card border-white/10 opacity-45 cursor-not-allowed'
                }`}
              >
                {!revealed ? (
                  <>
                    <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.2em] text-slate-400">
                      <span>Marker #{idx + 1}</span>
                      <span className="text-[#ff7a1a] font-bold">MW</span>
                    </div>
                    <div className="my-auto text-center">
                      <div className="font-display italic text-4xl font-black text-white/90 leading-none">
                        ?
                      </div>
                      <div className="text-[10px] uppercase tracking-[0.22em] text-[#ffd08a] mt-1">
                        Click To Reveal
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className={`text-[10px] font-bold uppercase tracking-[0.18em] ${badge.text}`}>
                      {badge.label}
                    </div>
                    <div>
                      <div className="font-display text-lg font-bold uppercase text-white leading-tight">
                        {card.title}
                      </div>
                      <div className="text-[11px] text-slate-200 mt-1">
                        {card.subtitle}
                      </div>
                    </div>
                  </>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/10">
          <div className="text-xs text-slate-300">
            {donePicking
              ? 'Markers claimed. Hit Continue to return to the streets.'
              : `Choose ${picker.picksRemaining} more marker${picker.picksRemaining === 1 ? '' : 's'} to claim your rival reward.`}
          </div>
          <button
            type="button"
            disabled={!donePicking}
            onClick={onClose}
            className="-skew-x-6 px-6 py-2.5 bg-[#ff7a1a] hover:bg-[#ff9442] text-[#090b10] font-display text-xl font-bold uppercase tracking-[0.08em] cursor-pointer disabled:bg-white/10 disabled:text-slate-500 disabled:cursor-not-allowed"
          >
            <span className="skew-x-6 block">
              {picker.triggerFinaleAfter ? 'Launch Final Pursuit' : 'Continue'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
