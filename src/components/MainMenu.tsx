import React, { useEffect, useState } from 'react';
import {
  BLACKLIST,
  CARS,
  EVENT_DESCRIPTIONS,
  EVENT_LABELS,
} from '../game/constants';
import { isRivalChallengeReady, nextBlacklistChallenge } from '../game/rules';
import { formatKeyLabel } from '../game/settings';
import type { EventType, HudSnapshot } from '../game/types';

interface MainMenuProps {
  snap: HudSnapshot;
  onFreeRoam: () => void;
  onStartEvent: (type: EventType | 'blacklist') => void;
  onOpenGarage: () => void;
  onOpenCareer: () => void;
  onOpenWorldMap: () => void;
  onOpenChallenges: () => void;
  onOpenRapSheet: () => void;
  onToggleMute: () => void;
  onAdjustLaps: (delta: number) => void;
  onAdjustDifficulty: (delta: number) => void;
  onToggleCatchUp: () => void;
}

const EVENT_ITEMS: Array<{ id: EventType | 'blacklist'; label: string }> = [
  { id: 'blacklist', label: 'Next Blacklist Rival' },
  { id: 'sprint', label: 'Sprint' },
  { id: 'circuit', label: 'Circuit' },
  { id: 'knockout', label: 'Lap Knockout' },
  { id: 'drag', label: 'Drag (6-Speed)' },
  { id: 'speedtrap', label: 'Speedtrap' },
  { id: 'tollbooth', label: 'Tollbooth' },
  { id: 'drift', label: 'Drift' },
];

export const MainMenu: React.FC<MainMenuProps> = ({
  snap,
  onFreeRoam,
  onStartEvent,
  onOpenGarage,
  onOpenCareer,
  onOpenWorldMap,
  onOpenChallenges,
  onOpenRapSheet,
  onToggleMute,
  onAdjustLaps,
  onAdjustDifficulty,
  onToggleCatchUp,
}) => {
  const [subMenu, setSubMenu] = useState<'root' | 'events'>('root');
  const [focusIdx, setFocusIdx] = useState(0);

  const nextBl = nextBlacklistChallenge(snap.save);
  const nextBlReady = nextBl ? isRivalChallengeReady(snap.save, nextBl.rivalIndex) : false;
  const beatenRivals = snap.save.bl.filter((wins) => wins >= 3).length;
  const clearedChallenges = snap.save.challengesDone.filter(Boolean).length;
  const ownedCars = snap.save.own.filter(Boolean).length;
  const activeCar = CARS[snap.save.sel] ?? CARS[0];

  const rootItems = [
    {
      id: 'freeroam',
      label: 'Free Roam',
      tag: `${snap.unlockedBoroughs}/4 Boroughs`,
      hint: 'Cruise Port Vance 5.6 km grid, Harbor Tunnel, Airport & trigger police pursuits',
      action: onFreeRoam,
      isStart: true,
    },
    {
      id: 'career',
      label: 'Blacklist 15',
      tag: `${beatenRivals}/15`,
      hint: nextBl
        ? `Rival #${BLACKLIST[nextBl.rivalIndex].rank} ${BLACKLIST[nextBl.rivalIndex].name} (${BLACKLIST[nextBl.rivalIndex].borough})`
        : 'All 15 Blacklist rivals defeated — Heat 6 Finale ready',
      action: onOpenCareer,
      isStart: false,
    },
    {
      id: 'worldmap',
      label: 'World Map & Routes',
      tag: '5.8–28.6km',
      hint: 'Explore Airport, Stadium, Campus, Skyway, Harbor Tunnel & 8 named routes',
      action: onOpenWorldMap,
      isStart: false,
    },
    {
      id: 'challenges',
      label: 'Challenge Series',
      tag: `${clearedChallenges}/64`,
      hint: '64 scripted spec-car events with cash & Jail Marker rewards',
      action: onOpenChallenges,
      isStart: false,
    },
    {
      id: 'events',
      label: 'Quick Race',
      tag: '6 Modes',
      hint: 'Launch Sprint, Circuit, Knockout, Drag, Speedtrap, or Tollbooth',
      action: () => {
        setSubMenu('events');
        setFocusIdx(0);
      },
      isStart: false,
    },
    {
      id: 'garage',
      label: 'Safehouse & Garage',
      tag: `${ownedCars}/${CARS.length}`,
      hint: `${activeCar.name} · Parts, Ride Height/Aero Sliders, Body Kits & Vinyls`,
      action: onOpenGarage,
      isStart: false,
    },
    {
      id: 'rapsheet',
      label: 'Rap Sheet',
      tag: `${snap.save.ms} MS`,
      hint: 'Inspect Bounty, Cost to State, Cops Wrecked & Career Statistics',
      action: onOpenRapSheet,
      isStart: false,
    },
    {
      id: 'sound',
      label: `Audio: ${snap.muted ? 'Muted' : 'Active'}`,
      tag: '[M]',
      hint: `${snap.music.station} · ${snap.music.title}`,
      action: onToggleMute,
      isStart: false,
    },
  ];

  const activeListCount = subMenu === 'root' ? rootItems.length : EVENT_ITEMS.length + 1;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowdown' || k === 's') {
        e.preventDefault();
        setFocusIdx((i) => (i + 1) % activeListCount);
      } else if (k === 'arrowup' || k === 'w') {
        e.preventDefault();
        setFocusIdx((i) => (i - 1 + activeListCount) % activeListCount);
      } else if (k === 'enter' || k === ' ') {
        e.preventDefault();
        if (subMenu === 'root') {
          rootItems[focusIdx]?.action();
        } else if (focusIdx < EVENT_ITEMS.length) {
          onStartEvent(EVENT_ITEMS[focusIdx].id);
        } else {
          setSubMenu('root');
          setFocusIdx(4);
        }
      } else if (k === 'escape' && subMenu === 'events') {
        e.preventDefault();
        setSubMenu('root');
        setFocusIdx(4);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const focusedEvent = subMenu === 'events' ? EVENT_ITEMS[focusIdx] : null;
  const focusedDesc = focusedEvent
    ? focusedEvent.id === 'blacklist'
      ? nextBl
        ? nextBlReady
          ? `Ready: #${BLACKLIST[nextBl.rivalIndex].rank} ${BLACKLIST[nextBl.rivalIndex].name} (${nextBl.eventIndex + 1}/3) · ${EVENT_LABELS[BLACKLIST[nextBl.rivalIndex].events[nextBl.eventIndex]]}`
          : `Requires ${BLACKLIST[nextBl.rivalIndex].requiredMilestones} milestones & $${BLACKLIST[nextBl.rivalIndex].requiredBounty.toLocaleString()} bounty`
        : 'All 15 Blacklist rivals cleared.'
      : EVENT_DESCRIPTIONS[focusedEvent.id]
    : rootItems[focusIdx]?.hint ?? '';

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-8 pointer-events-none">
      {/* Top Row: Title Emblem & Career Ledger */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="pointer-events-auto -skew-x-6 acrylic-panel px-4 py-2">
          <div className="skew-x-6 flex items-center gap-3">
            <svg viewBox="0 0 44 44" className="w-8 h-8 sm:w-10 sm:h-10 shrink-0" aria-hidden="true">
              <polygon points="4,36 18,8 28,8 14,36" fill="#ff7a1a" />
              <polygon points="20,36 34,8 42,8 28,36" fill="#ffd08a" />
            </svg>
            <div>
              <h1
                className="font-display italic font-black uppercase tracking-[0.09em] leading-none text-white"
                style={{
                  fontSize: 'clamp(1.9rem, 4.2vw, 3.2rem)',
                  textShadow: '0 4px 20px rgba(0,0,0,0.85)',
                }}
              >
                REDLINE <span className="text-[#ff7a1a]">CITY</span>
              </h1>
              <p className="text-[10px] uppercase tracking-[0.32em] text-[#ffd08a] mt-0.5">
                {subMenu === 'root' ? 'Port Vance Most Wanted' : 'Quick Race & Showdown'}
              </p>
            </div>
          </div>
        </div>

        {/* Career Profile Ledger + Now Playing */}
        <div className="pointer-events-auto acrylic-panel px-4 py-2.5 text-right min-w-[220px]">
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-[10px] uppercase tracking-[0.22em] text-slate-400">Bankroll</span>
            <span className="font-mono-num text-xl font-bold text-[#ffd08a]">
              ${snap.cash.toLocaleString()}
            </span>
          </div>
          <div className="mt-1.5 grid grid-cols-3 gap-3 border-t border-white/10 pt-1.5 text-[11px]">
            <div>
              <div className="text-slate-400 uppercase text-[9px]">Blacklist</div>
              <div className="font-mono-num font-bold text-white">{beatenRivals}/15</div>
            </div>
            <div>
              <div className="text-slate-400 uppercase text-[9px]">Garage</div>
              <div className="font-mono-num font-bold text-white">{ownedCars}/{CARS.length}</div>
            </div>
            <div>
              <div className="text-slate-400 uppercase text-[9px]">Markers</div>
              <div className="font-mono-num font-bold text-[#7fe6ff]">{snap.save.mk}</div>
            </div>
          </div>
          <div className="mt-1.5 pt-1 border-t border-white/10 text-[10px] text-slate-300 flex items-center justify-between gap-2">
            <span className="text-[#7fe6ff] uppercase tracking-wider">Radio</span>
            <span className="truncate">{snap.music.title} ({snap.music.bpm} BPM)</span>
          </div>
        </div>
      </div>

      {/* Middle Left Navigation Rail */}
      <div className="my-auto flex flex-col items-start max-w-md pointer-events-auto">
        {subMenu === 'root' ? (
          <nav aria-label="Main menu" className="flex flex-col gap-1.5 w-72 sm:w-80">
            {rootItems.map((item, idx) => {
              const active = idx === focusIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-start={item.isStart ? 'true' : undefined}
                  onMouseEnter={() => setFocusIdx(idx)}
                  onClick={item.action}
                  className={`group relative -skew-x-6 px-4 py-2 text-left transition-all cursor-pointer border ${
                    active
                      ? 'bg-[#ff7a1a] border-[#ffd08a] text-[#090b10] translate-x-2 shadow-[0_10px_28px_rgba(255,122,26,0.35)]'
                      : 'acrylic-card text-white hover:border-[#ff7a1a]/60'
                  }`}
                >
                  <div className="skew-x-6 flex items-center justify-between gap-2">
                    <span className="font-display text-xl font-bold uppercase tracking-[0.08em]">
                      {item.label}
                    </span>
                    <span
                      className={`text-[11px] font-mono-num font-bold ${
                        active ? 'text-[#090b10]' : 'text-[#ffd08a]'
                      }`}
                    >
                      {item.tag}
                    </span>
                  </div>
                </button>
              );
            })}
          </nav>
        ) : (
          <div className="flex flex-col gap-1.5 w-80 sm:w-96">
            <div className="grid grid-cols-1 gap-1.5">
              {EVENT_ITEMS.map((ev, idx) => {
                const active = idx === focusIdx;
                const isBlDisabled = ev.id === 'blacklist' && (!nextBl || !nextBlReady);
                return (
                  <button
                    key={ev.id}
                    type="button"
                    disabled={isBlDisabled}
                    onMouseEnter={() => setFocusIdx(idx)}
                    onClick={() => onStartEvent(ev.id)}
                    className={`-skew-x-6 px-4 py-2 text-left transition-all cursor-pointer border disabled:opacity-45 disabled:cursor-not-allowed ${
                      active
                        ? 'bg-[#ff7a1a] border-[#ffd08a] text-[#090b10] translate-x-1.5'
                        : 'acrylic-card text-white hover:border-[#ff7a1a]/60'
                    }`}
                  >
                    <div className="skew-x-6 flex items-center justify-between">
                      <span className="font-display text-lg font-bold uppercase tracking-[0.08em]">
                        {ev.label}
                      </span>
                      {ev.id === 'blacklist' && nextBl && (
                        <span
                          className={`text-[11px] font-semibold uppercase tracking-wider ${
                            active ? 'text-[#090b10]' : 'text-[#ffd08a]'
                          }`}
                        >
                          #{BLACKLIST[nextBl.rivalIndex].rank} {BLACKLIST[nextBl.rivalIndex].name}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-1 acrylic-panel px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400 uppercase text-[10px]">Laps</span>
                <button
                  type="button"
                  onClick={() => onAdjustLaps(-1)}
                  className="w-6 h-6 bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer"
                  aria-label="Decrease circuit laps"
                >
                  -
                </button>
                <span className="font-mono-num w-4 text-center font-bold text-white">{snap.laps}</span>
                <button
                  type="button"
                  onClick={() => onAdjustLaps(1)}
                  className="w-6 h-6 bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer"
                  aria-label="Increase circuit laps"
                >
                  +
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-slate-400 uppercase text-[10px]">Rivals</span>
                <button
                  type="button"
                  onClick={() => onAdjustDifficulty(-0.05)}
                  className="w-6 h-6 bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer"
                  aria-label="Decrease rival speed"
                >
                  -
                </button>
                <span className="font-mono-num text-white font-bold">x{snap.difficulty.toFixed(2)}</span>
                <button
                  type="button"
                  onClick={() => onAdjustDifficulty(0.05)}
                  className="w-6 h-6 bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer"
                  aria-label="Increase rival speed"
                >
                  +
                </button>
              </div>

              <button
                type="button"
                onClick={onToggleCatchUp}
                className={`px-2 py-1 text-[10px] uppercase tracking-wider font-semibold border cursor-pointer ${
                  snap.catchUp
                    ? 'border-[#7fe6ff]/60 text-[#7fe6ff] bg-[#7fe6ff]/10'
                    : 'border-white/15 text-slate-400 bg-white/5'
                }`}
              >
                Catch-up {snap.catchUp ? 'On' : 'Off'}
              </button>
            </div>

            <button
              type="button"
              onMouseEnter={() => setFocusIdx(EVENT_ITEMS.length)}
              onClick={() => {
                setSubMenu('root');
                setFocusIdx(4);
              }}
              className={`-skew-x-6 px-4 py-2 text-left border cursor-pointer ${
                focusIdx === EVENT_ITEMS.length
                  ? 'bg-white text-[#090b10] border-white'
                  : 'acrylic-card text-slate-300 hover:text-white'
              }`}
            >
              <span className="skew-x-6 block font-display text-base font-bold uppercase tracking-[0.1em]">
                Back
              </span>
            </button>
          </div>
        )}

        <p
          className="mt-2.5 acrylic-bar px-3 py-1.5 text-xs text-slate-200 max-w-sm"
          style={{ textShadow: '0 1px 4px rgba(0,0,0,0.8)' }}
        >
          {focusedDesc}
        </p>
      </div>

      {/* Bottom Clean Control Hints */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] sm:text-[11px] uppercase tracking-[0.16em] text-slate-300/90">
        <span style={{ textShadow: '0 1px 6px rgba(0,0,0,0.9)' }}>
          {formatKeyLabel(snap.settings.keyBindings.throttle)}
          {formatKeyLabel(snap.settings.keyBindings.steerLeft)}
          {formatKeyLabel(snap.settings.keyBindings.brake)}
          {formatKeyLabel(snap.settings.keyBindings.steerRight)} Drive ·{' '}
          {formatKeyLabel(snap.settings.keyBindings.handbrake)} Drift ·{' '}
          {formatKeyLabel(snap.settings.keyBindings.nitro)} Nitro ·{' '}
          {formatKeyLabel(snap.settings.keyBindings.speedBreaker)} Speed Breaker ·{' '}
          {formatKeyLabel(snap.settings.keyBindings.photoMode)} Photo · Drive In or [{formatKeyLabel(snap.settings.keyBindings.enterShop)}] Enter Shop ·{' '}
          {formatKeyLabel(snap.settings.keyBindings.worldMap)} Map ·{' '}
          {formatKeyLabel(snap.settings.keyBindings.pause)} Pause
        </span>
        <span className="font-mono-num text-[#ffd08a]" style={{ textShadow: '0 1px 6px rgba(0,0,0,0.9)' }}>
          Bounty ${snap.save.bty.toLocaleString()}
        </span>
      </div>
    </div>
  );
};
