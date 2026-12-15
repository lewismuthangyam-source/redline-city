import React from 'react';

interface IntroOverlayProps {
  stage: number;
  subtitle: string;
  flashOpacity: number;
  onAdvance: () => void;
}

export const IntroOverlay: React.FC<IntroOverlayProps> = ({
  stage,
  subtitle,
  flashOpacity,
  onAdvance,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between overflow-hidden">
      {/* Stage 0: Studio Opening Card */}
      {stage === 0 && (
        <button
          type="button"
          onClick={onAdvance}
          aria-label="Skip studio intro"
          className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#090b10] text-center cursor-pointer focus:outline-none"
        >
          <div className="animate-studio-card flex flex-col items-center">
            <svg
              viewBox="0 0 120 32"
              className="w-28 h-8 mb-3"
              aria-hidden="true"
            >
              <polygon points="8,26 24,6 34,6 18,26" fill="#ff7a1a" />
              <polygon points="28,26 44,6 54,6 38,26" fill="#ffd08a" />
              <rect x="60" y="13" width="52" height="5" fill="#ffffff" />
            </svg>
            <div className="font-display text-3xl sm:text-5xl font-bold uppercase tracking-[0.42em] text-white">
              REDLINE STUDIOS
            </div>
          </div>
          <div className="animate-studio-sub mt-4 text-xs sm:text-sm uppercase tracking-[0.5em] text-[#ffd08a]/85">
            PRESENTS
          </div>
        </button>
      )}

      {/* Stage 1 & 2: Live Chase Cinema Letterbox */}
      {stage >= 1 && (
        <>
          <div className="h-[11vh] min-h-12 acrylic-panel border-x-0 border-t-0 flex items-center justify-end px-5">
            <button
              type="button"
              onClick={onAdvance}
              className="px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-white/80 hover:text-white border border-white/20 bg-black/50 transition-colors cursor-pointer"
            >
              {stage < 2 ? 'Skip Intro' : 'Continue'}
            </button>
          </div>

          <button
            type="button"
            onClick={onAdvance}
            aria-label="Continue to main menu"
            className="flex-1 flex flex-col items-center justify-center px-6 text-center cursor-pointer focus:outline-none"
          >
            <div className="max-w-3xl flex flex-col items-center">
              <svg
                viewBox="0 0 360 44"
                className="w-64 sm:w-80 h-10 mb-2 drop-shadow-[0_4px_18px_rgba(0,0,0,0.85)]"
                aria-hidden="true"
              >
                <polygon points="10,36 32,8 48,8 26,36" fill="#ff7a1a" />
                <polygon points="36,36 58,8 70,8 48,36" fill="#ffd08a" />
                <rect x="82" y="19" width="204" height="4" fill="#ff7a1a" />
                <polygon points="300,36 322,8 334,8 312,36" fill="#ffd08a" />
                <polygon points="324,36 346,8 356,8 334,36" fill="#ff7a1a" />
              </svg>

              <h1
                className="font-display italic font-black uppercase tracking-[0.12em] leading-none text-white"
                style={{
                  fontSize: 'clamp(3.2rem, 8.5vw, 6.2rem)',
                  textShadow:
                    '0 6px 28px rgba(0, 0, 0, 0.85), 0 0 36px rgba(255, 122, 26, 0.45)',
                }}
              >
                REDLINE <span className="text-[#ff7a1a]">CITY</span>
              </h1>

              <p
                className="mt-2 font-ui text-xs sm:text-sm uppercase tracking-[0.42em] text-[#ffd08a]"
                style={{ textShadow: '0 2px 10px rgba(0,0,0,0.9)' }}
              >
                THE STREETS ARE WATCHING
              </p>

              {stage === 2 && (
                <div
                  className="animate-blink-soft mt-10 px-6 py-2.5 acrylic-panel border-[#ff7a1a]/60 font-ui text-xs sm:text-sm font-semibold uppercase tracking-[0.26em] text-white"
                >
                  Press Any Key Or Click To Continue
                </div>
              )}
            </div>
          </button>

          <div className="h-[11vh] min-h-12 acrylic-panel border-x-0 border-b-0 flex items-center justify-center px-6">
            {stage === 1 && subtitle ? (
              <p className="font-ui text-sm sm:text-base tracking-wide text-slate-100 text-center">
                {subtitle}
              </p>
            ) : (
              <p className="font-ui text-[11px] uppercase tracking-[0.28em] text-slate-400">
                15 Blacklist Rivals · 6 Heat Conditions · Open Street Pursuit
              </p>
            )}
          </div>
        </>
      )}

      {/* White transition flash on rev/start */}
      {flashOpacity > 0.01 && (
        <div
          className="fixed inset-0 z-50 pointer-events-none bg-white"
          style={{ opacity: Math.min(1, flashOpacity) }}
        />
      )}
    </div>
  );
};
