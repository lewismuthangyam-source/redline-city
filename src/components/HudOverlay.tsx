import React, { useEffect, useRef, useState } from 'react';
import { BLACKLIST, EVENT_LABELS, NAMED_ROUTES } from '../game/constants';
import type { RedlineEngine } from '../game/engine';
import { isRivalChallengeReady, nextBlacklistChallenge } from '../game/rules';
import type { EventType, HudSnapshot } from '../game/types';

interface HudOverlayProps {
  snap: HudSnapshot;
  engine: RedlineEngine;
  eventsOpen: boolean;
  onToggleEvents: () => void;
  onCloseEvents: () => void;
  onOpenGarage: () => void;
  onOpenMap: () => void;
  onPause: () => void;
  onToggleMute: () => void;
}

const QUICK_EVENTS: Array<{ id: EventType; label: string }> = [
  { id: 'sprint', label: 'Sprint' },
  { id: 'circuit', label: 'Circuit' },
  { id: 'knockout', label: 'Lap Knockout' },
  { id: 'drag', label: 'Drag' },
  { id: 'speedtrap', label: 'Speedtrap' },
  { id: 'tollbooth', label: 'Tollbooth' },
];

export const HudOverlay: React.FC<HudOverlayProps> = ({
  snap,
  engine,
  eventsOpen,
  onToggleEvents,
  onCloseEvents,
  onOpenGarage,
  onOpenMap,
  onPause,
  onToggleMute,
}) => {
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  useEffect(() => {
    engine.setMinimapCanvas(minimapRef.current);
    return () => engine.setMinimapCanvas(null);
  }, [engine]);

  useEffect(() => {
    const checkTouch = () => {
      const coarse =
        window.matchMedia?.('(pointer: coarse)').matches ||
        window.innerWidth < 768;
      setIsTouchDevice(coarse);
    };
    checkTouch();
    window.addEventListener('resize', checkTouch);
    return () => window.removeEventListener('resize', checkTouch);
  }, []);

  const nextBl = nextBlacklistChallenge(snap.save);
  const nextBlReady = nextBl ? isRivalChallengeReady(snap.save, nextBl.rivalIndex) : false;

  const sirenStyle: React.CSSProperties =
    snap.sirenAlpha > 0.01
      ? {
          boxShadow:
            snap.sirenPhase === 0
              ? `inset 28px 0 60px rgba(255,42,61,${snap.sirenAlpha}), inset -28px 0 60px rgba(42,107,255,${snap.sirenAlpha * 0.45})`
              : `inset 28px 0 60px rgba(42,107,255,${snap.sirenAlpha * 0.45}), inset -28px 0 60px rgba(255,42,61,${snap.sirenAlpha})`,
        }
      : {};

  // Gauge style palettes (0 Analog Amber, 1 Cyber Cyan, 2 Carbon Track, 3 Sovereign Gold)
  const gaugeTheme =
    snap.gaugeStyle === 1
      ? { border: 'border-[#7fe6ff]/45', accent: 'text-[#7fe6ff]', bar: 'bg-[#7fe6ff]' }
      : snap.gaugeStyle === 2
        ? { border: 'border-rose-500/50', accent: 'text-rose-400', bar: 'bg-rose-500' }
        : snap.gaugeStyle === 3
          ? { border: 'border-[#d4af37]/60', accent: 'text-[#d4af37]', bar: 'bg-[#d4af37]' }
          : { border: 'border-white/15', accent: 'text-[#ff7a1a]', bar: 'bg-[#ff7a1a]' };

  const speedPct = Math.min(100, Math.round((snap.speedKmh / 380) * 100));
  const secondaryFadeClass = snap.hudSecondaryFaded
    ? 'opacity-35 hover:opacity-100 transition-opacity duration-500'
    : 'opacity-100 transition-opacity duration-300';

  if (!snap.hudVisible) {
    return (
      <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
        {snap.arrest && (
          <div className="pointer-events-auto acrylic-modal absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 border-rose-500/70 px-7 py-5 text-center max-w-md flex flex-col items-center gap-2">
            <div className="font-display italic text-5xl font-black uppercase text-rose-500 leading-none">
              BUSTED
            </div>
            <p className="text-xs sm:text-sm text-slate-200">{snap.arrest.detail}</p>
            <button
              type="button"
              onClick={() => engine.dismissArrest()}
              className="mt-2 px-5 py-1.5 bg-rose-500 hover:bg-rose-400 text-[#090b10] font-display text-base font-bold uppercase tracking-wider cursor-pointer"
            >
              Continue [Space]
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* Screen-space Pursuit Siren Vignette */}
      {!snap.save.reduceFlashing && snap.sirenAlpha > 0.01 && (
        <div className="siren-overlay fixed inset-0 pointer-events-none" style={sirenStyle} />
      )}

      {/* NFS Most Wanted Speedbreaker Golden-Amber Contrast Vignette */}
      {snap.speedBreakerActive && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at center, rgba(255, 195, 92, 0.04) 48%, rgba(160, 88, 12, 0.28) 100%)',
            boxShadow: 'inset 0 0 90px rgba(245, 158, 11, 0.28)',
          }}
        />
      )}

      {/* Helicopter Swoop Dust Overlay */}
      {snap.dustOpacity > 0.01 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{ backgroundColor: `rgba(195, 155, 105, ${snap.dustOpacity})` }}
        />
      )}

      {/* Speed Camera Flash */}
      {!snap.save.reduceFlashing && snap.flashOpacity > 0.01 && (
        <div
          className="fixed inset-0 pointer-events-none bg-white"
          style={{ opacity: Math.min(1, snap.flashOpacity) }}
        />
      )}

      {/* TOP BAR */}
      <div className="absolute top-2.5 left-2.5 right-2.5 sm:top-3 sm:left-3 sm:right-3 flex items-start justify-between gap-2">
        {/* TOP-LEFT: Combined Cash, Location, Clock, Lights & Minimap */}
        <div className={`flex flex-col gap-1.5 shrink-0 ${secondaryFadeClass}`}>
          <div className="acrylic-bar flex items-baseline gap-1.5 sm:gap-2 px-2 sm:px-2.5 py-1">
            <span className="font-mono-num text-sm sm:text-lg font-bold text-[#ffd08a]">
              ${snap.cash.toLocaleString()}
            </span>
            <span className="text-[9px] sm:text-[10px] uppercase tracking-[0.11em] text-slate-200 font-semibold max-w-[140px] sm:max-w-[280px] truncate">
              {snap.nearbyLandmark ? (
                <span className="text-[#7fe6ff]">{snap.nearbyLandmark.name}</span>
              ) : (
                <>
                  {snap.boroughName}
                  <span className="hidden sm:inline text-slate-400"> · {snap.district}</span>
                </>
              )}
            </span>
            <span className="font-mono-num text-[9px] sm:text-[10px] font-bold text-[#7fe6ff]">
              {snap.clockLabel}
            </span>
            <span
              title="Toggle High Beams [L]"
              className={`px-1 py-0.5 text-[8px] font-bold uppercase border ${
                snap.highBeamsOn
                  ? 'bg-[#7fe6ff]/25 border-[#7fe6ff] text-[#7fe6ff]'
                  : snap.headlightsOn
                    ? 'bg-[#ffd08a]/20 border-[#ffd08a]/60 text-[#ffd08a]'
                    : 'bg-white/5 border-white/15 text-slate-400'
              }`}
            >
              {snap.highBeamsOn ? 'HI' : snap.headlightsOn ? 'LO' : 'OFF'}
            </span>
            {(snap.inTunnel || snap.roadLevel === 1) && (
              <span
                className={`px-1 py-0.5 text-[8px] font-bold uppercase tracking-wider border ${
                  snap.inTunnel
                    ? 'bg-[#ff7a1a]/25 border-[#ff7a1a] text-[#ffd08a]'
                    : 'bg-[#7fe6ff]/20 border-[#7fe6ff] text-[#7fe6ff]'
                }`}
              >
                {snap.inTunnel ? 'TUNNEL' : 'SKYWAY'}
              </span>
            )}
          </div>

          <div className="acrylic-panel w-[92px] h-[92px] sm:w-[132px] sm:h-[132px] p-1">
            <canvas
              ref={minimapRef}
              width={136}
              height={136}
              className="w-full h-full block"
              aria-label="City minimap"
            />
          </div>
        </div>

        {/* TOP-CENTER: Unified NFS MW Pursuit Bar, Finale & Active Race */}
        <div className="hidden md:flex flex-col items-center gap-1 max-w-md text-center">
          {snap.finaleActive && (
            <div className="acrylic-bar border-[#d4af37]/70 px-3.5 py-1 text-center">
              <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#d4af37]">
                FINAL PURSUIT · BROADCAST TOWER {snap.finaleDist ?? 0} m
              </div>
            </div>
          )}

          {snap.heat > 0 && (
            <div className="acrylic-panel border-[#ff7a1a]/55 px-3 py-1.5 flex flex-col items-center gap-1 min-w-[300px]">
              <div className="flex items-center justify-between w-full gap-3 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold uppercase tracking-[0.14em] text-[#ff7a1a]">
                    Heat {snap.heat}
                  </span>
                  <span className="text-xs tracking-wider text-[#ffd08a]">
                    {'★'.repeat(snap.heat)}
                  </span>
                </div>
                <div className="font-mono-num text-slate-200 flex items-center gap-2">
                  <span>{snap.copsCount} Cops</span>
                  <span className="text-[#ffd08a]">${snap.bounty.toLocaleString()}</span>
                  <span className="text-[#7fe6ff]" title="Cost To State">
                    $CTS {snap.costToState.toLocaleString()}
                  </span>
                  {snap.backupSec !== null && (
                    <span className="text-[#ff7a1a]">+{snap.backupSec}s</span>
                  )}
                </div>
              </div>

              {snap.cooldownActive ? (
                <div className="w-full">
                  <div className="flex justify-between text-[9px] uppercase font-bold text-[#7fe6ff] mb-0.5">
                    <span>{snap.isHidden ? 'Cooldown Hidden (3x)' : 'Cooldown Evade'}</span>
                    <span className="font-mono-num">{snap.cooldownSec}s</span>
                  </div>
                  <div className="h-1.5 bg-white/15">
                    <div
                      className={`h-full ${snap.isHidden ? 'bg-[#6fd16f]' : 'bg-[#7fe6ff]'}`}
                      style={{ width: `${Math.round(snap.cooldownRatio * 100)}%` }}
                    />
                  </div>
                </div>
              ) : (
                <div className="w-full">
                  <div className="flex justify-between text-[8px] uppercase font-bold tracking-wider mb-0.5">
                    <span className="text-[#6fd16f]">Evade</span>
                    {snap.milestoneText && (
                      <span className="text-[#ffd08a] truncate max-w-[155px]">{snap.milestoneText}</span>
                    )}
                    <span className="text-rose-400">
                      Busted{snap.bustRatio > 0.04 ? ` ${Math.round(snap.bustRatio * 100)}%` : ''}
                    </span>
                  </div>
                  <div className="relative h-1.5 bg-white/15 overflow-hidden">
                    <div
                      className="h-full bg-[#6fd16f] transition-all duration-100"
                      style={{
                        width: `${
                          snap.bustRatio > 0.04
                            ? Math.max(8, 50 - Math.round(snap.bustRatio * 46))
                            : snap.nearestCopDist !== null && snap.nearestCopDist > 120
                              ? 82
                              : 52
                        }%`,
                      }}
                    />
                    <div
                      className="absolute top-0 right-0 bottom-0 bg-rose-500 transition-all duration-100"
                      style={{ width: `${Math.round(snap.bustRatio * 100)}%` }}
                    />
                  </div>
                </div>
              )}

              {snap.policeRadioText && (
                <div className="text-[9px] text-[#7fe6ff] truncate max-w-[300px]">
                  {snap.policeRadioText}
                </div>
              )}
            </div>
          )}

          {snap.raceActive && (
            <div className="acrylic-bar border-[#ffd08a]/50 px-3.5 py-1 font-mono-num text-xs font-bold text-white uppercase tracking-wider">
              {snap.activeRouteName && (
                <div className="text-[9px] text-[#7fe6ff] tracking-[0.16em]">
                  {snap.activeRouteName} {snap.activeRouteLengthKm ? `(${snap.activeRouteLengthKm} km)` : ''}
                </div>
              )}
              <div>{snap.raceStatusText}</div>
            </div>
          )}
          {snap.racerEncounter?.active && (
            <div className="acrylic-bar border-[#7fe6ff]/65 px-3.5 py-1 text-center">
              {snap.racerEncounter.countdownSec > 0 ? (
                <div className="font-mono-num text-[11px] font-bold text-[#ffd08a] uppercase tracking-wider">
                  OUTRUN DUEL vs {snap.racerEncounter.name} · STARTING IN {snap.racerEncounter.countdownSec}...
                </div>
              ) : snap.racerEncounter.raceActive ? (
                <div className="font-mono-num text-[11px] font-bold text-[#7fe6ff] uppercase tracking-wider">
                  OUTRUN DUEL vs {snap.racerEncounter.name} · {snap.racerEncounter.dist}m · {snap.racerEncounter.timeLeft}s
                </div>
              ) : snap.racerEncounter.challengePending ? (
                <button
                  type="button"
                  onClick={() => engine.acceptStreetRacerDuel()}
                  className="pointer-events-auto text-[11px] font-bold uppercase tracking-wider text-[#7fe6ff] hover:text-white cursor-pointer"
                >
                  {snap.racerEncounter.name} ({snap.racerEncounter.carName}) — Press [L] or Click to Duel ({snap.racerEncounter.timeLeft}s)
                </button>
              ) : (
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                  Street Rival Nearby: {snap.racerEncounter.name} ({snap.racerEncounter.dist}m)
                </div>
              )}
            </div>
          )}
        </div>

        {/* TOP-RIGHT: Utility Actions, GPS Route & Radio Bar */}
        <div className={`flex flex-col items-end gap-1.5 ${secondaryFadeClass}`}>
          <div className="pointer-events-auto grid grid-cols-2 sm:flex sm:flex-wrap justify-end gap-1 sm:gap-1.5">
            {!snap.raceActive && (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleEvents();
                }}
                className={`px-2 py-1 sm:px-2.5 sm:py-1.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider border cursor-pointer ${
                  eventsOpen
                    ? 'bg-[#ff7a1a] text-[#090b10] border-[#ffd08a]'
                    : 'acrylic-bar text-white hover:border-[#ff7a1a]'
                }`}
              >
                Events<span className="hidden sm:inline"> [R]</span>
              </button>
            )}
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenMap();
              }}
              className="acrylic-bar px-2 py-1 sm:px-2.5 sm:py-1.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#7fe6ff] hover:border-[#7fe6ff] cursor-pointer"
            >
              Map<span className="hidden sm:inline"> [Tab]</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenGarage();
              }}
              className="acrylic-bar px-2 py-1 sm:px-2.5 sm:py-1.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-white hover:border-[#ff7a1a] cursor-pointer"
            >
              Garage<span className="hidden sm:inline"> [G]</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={snap.muted ? 'Unmute sound' : 'Mute sound'}
              className="acrylic-bar px-2 py-1 sm:px-2.5 sm:py-1.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-white hover:border-[#ff7a1a] cursor-pointer"
            >
              {snap.muted ? 'Muted' : 'Audio'}<span className="hidden sm:inline"> [M]</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="acrylic-bar px-2 py-1 sm:px-2.5 sm:py-1.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-white hover:border-[#ff7a1a] cursor-pointer"
            >
              Pause<span className="hidden sm:inline"> [P]</span>
            </button>
          </div>

          {/* Auto-hiding Now Playing Dynamic Music Bar (visible ~4s on track change, pursuit, or drawer open) */}
          {(snap.musicBarVisible || eventsOpen || snap.gamepad.connected) && (
            <div className="pointer-events-auto flex items-center gap-2 acrylic-bar px-2.5 py-1 text-[10px]">
              {snap.gamepad.connected && (
                <span className="px-1.5 py-0.5 bg-[#7fe6ff]/20 border border-[#7fe6ff]/50 text-[#7fe6ff] font-bold uppercase">
                  {snap.gamepad.isWheel ? 'WHEEL' : 'PAD'}
                </span>
              )}
              <span className="text-[#ffd08a] uppercase font-bold">
                {snap.save.musicSource === 'my_music'
                  ? 'MY MUSIC'
                  : snap.heat > 0
                    ? 'SCORE'
                    : 'FM'}
              </span>
              <span className="text-white font-semibold max-w-[180px] truncate">
                {snap.music.title}
              </span>
              {snap.music.bpm > 0 && (
                <span className="hidden sm:inline text-slate-400 font-mono-num">
                  {snap.music.bpm} BPM
                </span>
              )}
              <button
                type="button"
                onClick={() => engine.skipRadioTrack()}
                title="Next Track [N]"
                className="px-1.5 py-0.5 bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                ⏭
              </button>
              <button
                type="button"
                onClick={() => engine.toggleRadioMute()}
                title={snap.radioMuted ? 'Unmute Music' : 'Mute Music'}
                className="px-1.5 py-0.5 bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                {snap.radioMuted ? 'Off' : 'On'}
              </button>
            </div>
          )}

          {/* GPS Route or Checkpoint */}
          {snap.gpsTarget ? (
            <div className="pointer-events-auto flex items-center gap-2 acrylic-bar border-[#7fe6ff]/50 px-2.5 py-1 font-mono-num text-[10px] sm:text-[11px] text-[#7fe6ff]">
              <span>GPS: {snap.gpsTarget.name} ({snap.gpsTarget.dist} m)</span>
              {snap.gpsTarget.kind !== 'finale' && (
                <button
                  type="button"
                  onClick={() => engine.setGpsTarget(null)}
                  className="text-slate-300 hover:text-white cursor-pointer font-bold"
                >
                  ×
                </button>
              )}
            </div>
          ) : snap.checkpointDist !== null ? (
            <div className="acrylic-bar px-2 sm:px-2.5 py-0.5 sm:py-1 font-mono-num text-[10px] sm:text-[11px] text-[#ffd08a]">
              Checkpoint {snap.checkpointDist} m
            </div>
          ) : null}
        </div>
      </div>

      {/* MOBILE TOP-CENTER TELEMETRY */}
      {(snap.heat > 0 || snap.raceActive || snap.finaleActive) && (
        <div className="md:hidden absolute top-[146px] left-2.5 right-2.5 flex flex-col items-center gap-1 text-center">
          {snap.finaleActive && (
            <div className="acrylic-bar border-[#d4af37]/70 px-3 py-1 font-mono-num text-[11px] font-bold text-[#d4af37]">
              ESCAPE TO TOWER · {snap.finaleDist ?? 0} m
            </div>
          )}
          {snap.raceActive && (
            <div className="acrylic-bar border-[#ffd08a]/50 px-3 py-1 font-mono-num text-[11px] font-bold text-white uppercase tracking-wider">
              {snap.raceStatusText}
            </div>
          )}
          {snap.heat > 0 && (
            <div className="acrylic-panel border-[#ff7a1a]/55 px-3 py-1 flex flex-col items-center gap-0.5 w-full max-w-xs">
              <div className="flex items-center gap-2 text-[11px]">
                <span className="font-bold uppercase text-[#ff7a1a]">Heat {snap.heat}</span>
                <span className="text-[#ffd08a]">{'★'.repeat(snap.heat)}</span>
                <span className="font-mono-num text-slate-200">Cops {snap.copsCount}</span>
                <span className="font-mono-num text-[#7fe6ff]">$CTS {snap.costToState.toLocaleString()}</span>
              </div>
              {snap.cooldownActive && (
                <div className="w-full h-1 bg-white/15">
                  <div className="h-full bg-[#7fe6ff]" style={{ width: `${Math.round(snap.cooldownRatio * 100)}%` }} />
                </div>
              )}
              {snap.bustRatio > 0.04 && (
                <div className="w-full h-1 bg-white/15">
                  <div className="h-full bg-rose-500" style={{ width: `${Math.round(snap.bustRatio * 100)}%` }} />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* IN-GAME EVENTS PICKER DRAWER */}
      {eventsOpen && !snap.raceActive && (
        <div className="pointer-events-auto absolute top-20 sm:top-14 right-2.5 sm:right-3 w-80 acrylic-modal p-3 flex flex-col gap-2 max-h-[75vh] overflow-y-auto">
          <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
            <span className="font-display text-lg font-bold uppercase tracking-wider text-white">
              Start Street Event
            </span>
            <button
              type="button"
              onClick={onCloseEvents}
              className="text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              Close
            </button>
          </div>

          {snap.heat > 0 ? (
            <p className="text-xs text-[#ff7a1a]">
              Lose the police pursuit before entering an event.
            </p>
          ) : (
            <>
              <button
                type="button"
                disabled={!nextBl || !nextBlReady}
                onClick={() => {
                  engine.startBlacklistEvent();
                  onCloseEvents();
                }}
                className="w-full px-3 py-2 text-left bg-[#ff7a1a] hover:bg-[#ff9442] text-[#090b10] font-bold text-xs uppercase tracking-wider cursor-pointer disabled:opacity-40"
              >
                {nextBl
                  ? nextBlReady
                    ? `Blacklist #${BLACKLIST[nextBl.rivalIndex].rank}: ${BLACKLIST[nextBl.rivalIndex].name} (${nextBl.eventIndex + 1}/3 · ${EVENT_LABELS[BLACKLIST[nextBl.rivalIndex].events[nextBl.eventIndex]]})`
                    : `Next Rival #${BLACKLIST[nextBl.rivalIndex].rank} needs ${BLACKLIST[nextBl.rivalIndex].requiredMilestones} MS & $${BLACKLIST[nextBl.rivalIndex].requiredBounty.toLocaleString()}`
                  : 'All 15 Blacklist Rivals Cleared'}
              </button>

              <div className="grid grid-cols-2 gap-1.5">
                {QUICK_EVENTS.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => {
                      engine.startRace(ev.id, null);
                      onCloseEvents();
                    }}
                    className="px-2.5 py-1.5 text-left text-xs font-semibold uppercase tracking-wide bg-white/5 hover:bg-white/15 border border-white/15 text-white cursor-pointer"
                  >
                    {ev.label}
                  </button>
                ))}
              </div>

              <div className="border-t border-white/10 pt-2">
                <div className="text-[10px] uppercase tracking-wider text-[#7fe6ff] font-bold mb-1">
                  Named City Routes (5.8 – 28.6 km)
                </div>
                <div className="flex flex-col gap-1 max-h-36 overflow-y-auto pr-1">
                  {NAMED_ROUTES.map((rt) => (
                    <button
                      key={rt.id}
                      type="button"
                      onClick={() => {
                        engine.startNamedRoute(rt.id);
                        onCloseEvents();
                      }}
                      className="px-2 py-1 text-left bg-white/5 hover:bg-white/15 border border-white/10 text-[11px] flex items-center justify-between gap-2 text-slate-200 cursor-pointer"
                    >
                      <span className="truncate">{rt.name}</span>
                      <span className="font-mono-num text-[#ffd08a] shrink-0">{rt.lengthKm}km</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between text-[10px] text-slate-300 border-t border-white/10 pt-2">
                <div className="flex items-center gap-1">
                  <span>Laps</span>
                  <button
                    type="button"
                    onClick={() => engine.adjustLaps(-1)}
                    className="w-5 h-5 bg-white/10 text-white cursor-pointer"
                  >
                    -
                  </button>
                  <span className="font-mono-num w-3 text-center">{snap.laps}</span>
                  <button
                    type="button"
                    onClick={() => engine.adjustLaps(1)}
                    className="w-5 h-5 bg-white/10 text-white cursor-pointer"
                  >
                    +
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <span>Diff</span>
                  <button
                    type="button"
                    onClick={() => engine.adjustDifficulty(-0.05)}
                    className="w-5 h-5 bg-white/10 text-white cursor-pointer"
                  >
                    -
                  </button>
                  <span className="font-mono-num">x{snap.difficulty.toFixed(2)}</span>
                  <button
                    type="button"
                    onClick={() => engine.adjustDifficulty(0.05)}
                    className="w-5 h-5 bg-white/10 text-white cursor-pointer"
                  >
                    +
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => engine.toggleCatchUp()}
                  className="px-1.5 py-0.5 bg-white/10 text-[#7fe6ff] cursor-pointer"
                >
                  CU:{snap.catchUp ? 'On' : 'Off'}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* PHYSICAL WORLD PLACE PROXIMITY PROMPT */}
      {snap.nearbyPlace && snap.heat === 0 && !snap.raceActive && !snap.markerPicker && (
        <div className="pointer-events-auto absolute bottom-28 sm:bottom-24 left-1/2 -translate-x-1/2">
          <button
            type="button"
            onClick={() => engine.enterNearbyPlace()}
            className="acrylic-panel -skew-x-6 px-5 py-2 border-2 border-[#7fe6ff] text-white hover:bg-[#7fe6ff] hover:text-[#090b10] transition-colors cursor-pointer"
          >
            <span className="skew-x-6 block text-xs sm:text-sm font-bold uppercase tracking-[0.14em]">
              Drive In or [B] Enter {snap.nearbyPlace.name} ({snap.nearbyPlace.kind})
            </span>
          </button>
        </div>
      )}

      {/* STACKED COMPACT TRANSIENT TOASTS (max 3) */}
      {snap.toastQueue.length > 0 && (
        <div
          className={`absolute left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 max-w-[88vw] ${
            snap.heat > 0 && (snap.raceActive || snap.finaleActive)
              ? 'top-[230px] sm:top-[168px]'
              : snap.heat > 0
                ? 'top-[205px] sm:top-[124px]'
                : snap.raceActive || snap.finaleActive || snap.racerEncounter?.active
                  ? 'top-[190px] sm:top-[84px]'
                  : 'top-40 sm:top-[56px]'
          }`}
        >
          {snap.toastQueue.slice(0, 3).map((t, idx) => (
            <div
              key={`${idx}-${t.text}`}
              className="acrylic-bar px-3.5 py-0.5 text-center"
              style={{ opacity: idx === 0 ? 1 : idx === 1 ? 0.85 : 0.65 }}
            >
              <span
                className="font-display text-sm sm:text-base font-bold uppercase tracking-[0.08em] whitespace-nowrap"
                style={{ color: t.color }}
              >
                {t.text}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* RACE FINISH MODAL BANNER */}
      {snap.raceResult && (
        <div className="acrylic-modal absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 border-[#ffd08a]/60 px-7 py-5 text-center min-w-[270px]">
          <div className="text-[11px] uppercase tracking-[0.26em] text-slate-400">
            {snap.raceResult.subtitle}
          </div>
          <div
            className={`font-display italic text-4xl sm:text-5xl font-black uppercase mt-1 ${
              snap.raceResult.isEliminated ? 'text-rose-500' : 'text-[#ffd08a]'
            }`}
          >
            {snap.raceResult.title}
          </div>
          <div className="mt-2 font-mono-num text-sm text-white">
            {snap.raceResult.timeText}
          </div>
          <div className="mt-1 font-mono-num text-sm font-bold text-[#7fe6ff]">
            {snap.raceResult.payoutText}
          </div>
        </div>
      )}

      {/* ARREST MODAL */}
      {snap.arrest && (
        <div className="pointer-events-auto acrylic-modal absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 border-rose-500/70 px-7 py-5 text-center max-w-md flex flex-col items-center gap-2">
          <div className="font-display italic text-5xl font-black uppercase text-rose-500 leading-none">
            BUSTED
          </div>
          <div className="font-mono-num text-xs uppercase tracking-[0.2em] text-[#ffd08a]">
            Car Strike {snap.arrest.strike}/3
          </div>
          <p className="text-xs sm:text-sm text-slate-200">{snap.arrest.detail}</p>
          <button
            type="button"
            onClick={() => engine.dismissArrest()}
            className="mt-2 px-5 py-1.5 bg-rose-500 hover:bg-rose-400 text-[#090b10] font-display text-base font-bold uppercase tracking-wider cursor-pointer"
          >
            Continue [Space]
          </button>
        </div>
      )}

      {/* BOTTOM HUD CLUSTER */}
      <div className="absolute bottom-2.5 sm:bottom-3 left-2.5 right-2.5 sm:left-3 sm:right-3 flex flex-col gap-2">
        <div className="flex items-end justify-between gap-3">
          {/* BOTTOM-LEFT: Quiet Event Feed + Nitro, Integrity, Speed Breaker */}
          <div className={`flex flex-col gap-1.5 ${secondaryFadeClass}`}>
            {snap.feedText && (
              <div
                className="acrylic-bar px-2.5 py-0.5 font-mono-num text-[10px] sm:text-xs font-semibold tracking-wide max-w-[220px] truncate"
                style={{ color: snap.feedText.color }}
              >
                {snap.feedText.text}
              </div>
            )}
            <div className="acrylic-panel px-2.5 py-2 sm:px-3 sm:py-2.5 w-40 sm:w-56 flex flex-col gap-1.5 sm:gap-2">
              <div>
                <div className="flex justify-between gap-2 text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-300 mb-0.5">
                  <span>Nitro [Space]</span>
                  <span className="font-mono-num text-[#ff9a3a]">
                    {Math.round(snap.nitroRatio * 100)}%
                  </span>
                </div>
                <div className="h-1.5 sm:h-2 bg-white/10">
                  <div
                    className="h-full bg-[#ff7a1a]"
                    style={{ width: `${Math.round(Math.min(1, snap.nitroRatio) * 100)}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between gap-2 text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-300 mb-0.5">
                  <span>Integrity</span>
                  <span className="font-mono-num text-[#7fe6ff]">{Math.round(snap.hp)}%</span>
                </div>
                <div className="h-1.5 bg-white/10">
                  <div
                    className="h-full bg-[#7fe6ff]"
                    style={{ width: `${Math.round(snap.hp)}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between gap-2 text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-300 mb-0.5">
                  <span>Breaker [Q]</span>
                  <span className="font-mono-num text-[#ffd08a]">
                    {snap.speedBreakerActive ? 'ACTIVE' : `${Math.round(snap.speedBreakerRatio * 100)}%`}
                  </span>
                </div>
                <div className="h-1.5 bg-white/10">
                  <div
                    className={`h-full ${snap.speedBreakerActive ? 'bg-white' : 'bg-[#ffd08a]'}`}
                    style={{ width: `${Math.round(snap.speedBreakerRatio * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* BOTTOM-RIGHT: Styled Speedometer, Tachometer & Drag Manual Gearbox */}
          <div className="flex flex-col items-end gap-1.5 sm:gap-2">
            {(snap.drafting || snap.driftScore > 0) && (
              <div className="flex items-center gap-1.5">
                {snap.drafting && (
                  <span className="px-2 py-0.5 bg-[#7fe6ff]/90 text-[#090b10] font-display text-[11px] sm:text-xs font-bold uppercase tracking-wider shadow">
                    SLIPSTREAM
                  </span>
                )}
                {snap.driftScore > 0 && (
                  <span className="px-2 py-0.5 bg-[#ff7a1a]/95 text-[#090b10] font-mono-num text-[11px] sm:text-xs font-bold uppercase tracking-wider shadow">
                    DRIFT +{snap.driftScore.toLocaleString()}
                  </span>
                )}
              </div>
            )}

            {snap.raceType === 'drag' && (
              <div className="pointer-events-auto acrylic-panel px-2.5 py-1.5 sm:px-3 sm:py-2 w-44 sm:w-56">
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-display text-base sm:text-lg font-bold uppercase text-white">
                    Gear <span className="text-[#ffd08a] font-mono-num">{snap.dragGear}</span>/6
                  </span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => engine.shiftDragGear(-1)}
                      className="px-2 py-0.5 text-[10px] font-bold bg-white/10 border border-white/20 text-white cursor-pointer"
                    >
                      F-
                    </button>
                    <button
                      type="button"
                      onClick={() => engine.shiftDragGear(1)}
                      className="px-2 py-0.5 text-[10px] font-bold bg-[#ff7a1a] text-[#090b10] cursor-pointer"
                    >
                      E+
                    </button>
                  </div>
                </div>
                <div className="relative h-2.5 bg-white/10 overflow-hidden">
                  <div
                    className="absolute top-0 bottom-0 bg-emerald-400/35"
                    style={{ left: '84%', right: '0%' }}
                  />
                  <div
                    className={`h-full transition-all duration-75 ${
                      snap.dragRpmRatio > 1.02
                        ? 'bg-rose-500'
                        : snap.dragRpmRatio >= 0.86
                          ? 'bg-emerald-400'
                          : 'bg-[#ffd08a]'
                    }`}
                    style={{ width: `${Math.min(100, Math.round(snap.dragRpmRatio * 100))}%` }}
                  />
                </div>
                <div className="mt-1 flex justify-between text-[9px] uppercase tracking-wider text-slate-400">
                  <span>E Up · F Down</span>
                  {snap.dragShiftBoost && <span className="text-[#7fe6ff] font-bold">BOOST</span>}
                </div>
              </div>
            )}

            <div
              className={`acrylic-panel ${gaugeTheme.border} px-3 py-1.5 sm:px-4 sm:py-2 text-right min-w-[132px] sm:min-w-[168px]`}
              data-gear={snap.raceType === 'drag' ? snap.dragGear : snap.gear}
              data-speed={snap.speedKmh}
            >
              <div className="flex items-baseline justify-end gap-2">
                {snap.raceType !== 'drag' && (
                  <span
                    className={`font-mono-num text-xs sm:text-sm font-bold px-1.5 py-0.5 border ${
                      snap.rpmRatio >= 0.88
                        ? 'border-rose-400/80 bg-rose-500/30 text-rose-200'
                        : 'border-white/15 bg-white/10 text-[#ffd08a]'
                    }`}
                  >
                    G{snap.gear}
                  </span>
                )}
                <div
                  className="font-mono-num font-bold leading-none text-white"
                  style={{
                    fontSize: 'clamp(1.75rem, 4vw, 3.2rem)',
                    textShadow: '0 2px 10px rgba(0,0,0,0.8)',
                  }}
                >
                  {snap.speedKmh}
                </div>
              </div>
              {snap.raceType !== 'drag' && (
                <div className="relative h-1.5 bg-white/10 mt-1.5 overflow-hidden">
                  <div
                    className="absolute top-0 bottom-0 right-0 w-[14%] bg-rose-500/35"
                  />
                  <div
                    className={`h-full transition-all duration-75 ${
                      snap.rpmRatio >= 0.88
                        ? 'bg-rose-500'
                        : snap.rpmRatio >= 0.72
                          ? 'bg-[#ff7a1a]'
                          : 'bg-[#7fe6ff]'
                    }`}
                    style={{ width: `${Math.min(100, Math.round(snap.rpmRatio * 100))}%` }}
                  />
                </div>
              )}
              <div className="h-1 bg-white/10 mt-1 overflow-hidden">
                <div className={`h-full ${gaugeTheme.bar}`} style={{ width: `${speedPct}%` }} />
              </div>
              <div className={`text-[9px] sm:text-[10px] uppercase tracking-[0.26em] font-bold mt-1 ${gaugeTheme.accent}`}>
                KM/H
              </div>
            </div>
          </div>
        </div>

        {/* Dedicated full-width Touch Control Row on mobile/coarse devices */}
        {isTouchDevice && (
          <div className="pointer-events-auto flex items-center justify-between gap-2 pt-0.5">
            <div className="flex gap-1.5">
              <button
                type="button"
                onPointerDown={() => { engine.touchLeft = true; }}
                onPointerUp={() => { engine.touchLeft = false; }}
                onPointerCancel={() => { engine.touchLeft = false; }}
                onPointerLeave={() => { engine.touchLeft = false; }}
                className="acrylic-bar w-12 h-11 text-white font-bold text-base active:bg-[#ff7a1a] active:text-[#090b10]"
                aria-label="Steer left"
              >
                ◀
              </button>
              <button
                type="button"
                onPointerDown={() => { engine.touchRight = true; }}
                onPointerUp={() => { engine.touchRight = false; }}
                onPointerCancel={() => { engine.touchRight = false; }}
                onPointerLeave={() => { engine.touchRight = false; }}
                className="acrylic-bar w-12 h-11 text-white font-bold text-base active:bg-[#ff7a1a] active:text-[#090b10]"
                aria-label="Steer right"
              >
                ▶
              </button>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onPointerDown={() => { engine.touchBrake = true; }}
                onPointerUp={() => { engine.touchBrake = false; }}
                onPointerCancel={() => { engine.touchBrake = false; }}
                onPointerLeave={() => { engine.touchBrake = false; }}
                className="acrylic-bar px-2.5 h-11 text-white text-[10px] font-bold uppercase"
              >
                Brk
              </button>
              <button
                type="button"
                onPointerDown={() => { engine.touchBreaker = true; }}
                onPointerUp={() => { engine.touchBreaker = false; }}
                onPointerCancel={() => { engine.touchBreaker = false; }}
                onPointerLeave={() => { engine.touchBreaker = false; }}
                className="acrylic-bar px-2.5 h-11 border-[#7fe6ff]/60 text-[#7fe6ff] text-[10px] font-bold uppercase"
              >
                SB
              </button>
              <button
                type="button"
                onPointerDown={() => { engine.touchNitro = true; }}
                onPointerUp={() => { engine.touchNitro = false; }}
                onPointerCancel={() => { engine.touchNitro = false; }}
                onPointerLeave={() => { engine.touchNitro = false; }}
                className="acrylic-bar px-2.5 h-11 border-[#ff7a1a]/60 text-[#ffd08a] text-[10px] font-bold uppercase"
              >
                NOS
              </button>
              <button
                type="button"
                onPointerDown={() => { engine.touchGas = true; }}
                onPointerUp={() => { engine.touchGas = false; }}
                onPointerCancel={() => { engine.touchGas = false; }}
                onPointerLeave={() => { engine.touchGas = false; }}
                className="px-4 h-11 bg-[#ff7a1a]/90 border border-[#ffd08a] text-[#090b10] text-xs font-bold uppercase"
              >
                Gas
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
