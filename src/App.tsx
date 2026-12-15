import { useEffect, useRef, useState } from 'react';
import { CareerOverlay } from './components/CareerOverlay';
import { ChallengesOverlay } from './components/ChallengesOverlay';
import { CutsceneOverlay } from './components/CutsceneOverlay';
import { DebugOverlay } from './components/DebugOverlay';
import { FinaleOverlay } from './components/FinaleOverlay';
import { GarageOverlay } from './components/GarageOverlay';
import { HudOverlay } from './components/HudOverlay';
import { IntroOverlay } from './components/IntroOverlay';
import { MainMenu } from './components/MainMenu';
import { MarkerPickerModal } from './components/MarkerPickerModal';
import { PauseModal } from './components/PauseModal';
import { PrologueOverlay } from './components/PrologueOverlay';
import { RapSheetOverlay } from './components/RapSheetOverlay';
import { WorldMapOverlay } from './components/WorldMapOverlay';
import { RedlineEngine } from './game/engine';
import type { HudSnapshot } from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RedlineEngine | null>(null);
  const [snap, setSnap] = useState<HudSnapshot | null>(null);
  const [eventsOpen, setEventsOpen] = useState(false);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new RedlineEngine(el, (next) => {
      setSnap(next);
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (snap && snap.screen !== 'playing' && eventsOpen) {
      setEventsOpen(false);
    }
    if (snap?.raceActive && eventsOpen) {
      setEventsOpen(false);
    }
  }, [snap?.screen, snap?.raceActive, eventsOpen]);

  const screen = snap?.screen;
  const raceActive = snap?.raceActive ?? false;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      const k = e.key.toLowerCase();
      if (screen === 'playing' && !raceActive && k === 'r') {
        setEventsOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, raceActive]);

  const engine = engineRef.current;
  const hudAlpha = snap?.save.hudOpacity ?? 0.65;

  return (
    <div
      data-screen={snap?.screen ?? 'loading'}
      style={{ ['--hud-alpha' as string]: String(hudAlpha) }}
      className="relative w-full h-full overflow-hidden bg-[#090b10]"
    >
      {/* Isolated WebGL canvas container */}
      <div ref={mountRef} className="fixed inset-0" />

      {/* Warm golden-hour atmospheric tint strictly underneath HUD & menus */}
      {snap && snap.screen !== 'garage' && snap.sunsetTintAlpha > 0.002 && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[5] pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, rgba(255,176,92,0.72), rgba(214,98,42,0.88))',
            opacity: snap.sunsetTintAlpha,
          }}
        />
      )}

      {snap && engine && snap.screen === 'intro' && (
        <IntroOverlay
          stage={snap.introStage}
          subtitle={snap.introSubtitle}
          flashOpacity={snap.flashOpacity}
          onAdvance={() => engine.advanceIntro()}
        />
      )}

      {snap && engine && snap.screen === 'prologue' && (
        <PrologueOverlay
          sceneIndex={snap.prologueIndex}
          onAdvance={() => engine.advancePrologue()}
          onSkip={() => engine.skipPrologue()}
        />
      )}

      {snap && engine && snap.screen === 'cutscene' && snap.cutscene && (
        <CutsceneOverlay
          cutscene={snap.cutscene}
          onSkip={() => engine.skipCutscene()}
        />
      )}

      {snap && engine && snap.screen === 'menu' && (
        <MainMenu
          snap={snap}
          onFreeRoam={() => engine.startFreeRoam()}
          onStartEvent={(type) => engine.startEventFromMenu(type)}
          onOpenGarage={() => engine.openGarage(true)}
          onOpenCareer={() => engine.openScreen('career', 'menu')}
          onOpenWorldMap={() => engine.openScreen('worldmap', 'menu')}
          onOpenChallenges={() => engine.openScreen('challenges', 'menu')}
          onOpenRapSheet={() => engine.openScreen('rapsheet', 'menu')}
          onToggleMute={() => engine.toggleMute()}
          onAdjustLaps={(d) => engine.adjustLaps(d)}
          onAdjustDifficulty={(d) => engine.adjustDifficulty(d)}
          onToggleCatchUp={() => engine.toggleCatchUp()}
        />
      )}

      {snap && engine && snap.screen === 'garage' && (
        <GarageOverlay
          snap={snap}
          onSelectCar={(idx) => engine.selectOrBuyCar(idx)}
          onBuyUpgrade={(slot) => engine.buyUpgrade(slot)}
          onSetTuning={(k, v) => engine.setTuning(k, v)}
          onSetVisualPart={(k, v) => engine.setVisualPart(k, v)}
          onSetPaint={(idx) => engine.setPaint(idx)}
          onSetWheelStyle={(idx) => engine.setWheelStyle(idx)}
          onExit={() => engine.exitGarage()}
        />
      )}

      {snap && engine && snap.screen === 'worldmap' && (
        <WorldMapOverlay
          snap={snap}
          onSetGps={(t) => engine.setGpsTarget(t, !!t)}
          onDriveToPlace={(p) => {
            engine.startFreeRoam({ x: p.x, z: p.z });
            engine.openGarage(false, p.kind);
          }}
          onDriveToCoords={(x, z) => engine.startFreeRoam({ x, z })}
          onStartNamedRoute={(routeId) => engine.startNamedRoute(routeId)}
          onClose={() => engine.closeOverlay()}
        />
      )}

      {snap && engine && snap.screen === 'career' && (
        <CareerOverlay
          snap={snap}
          onChallengeRival={(idx) => engine.startRivalChallenge(idx)}
          onStartFinale={() => engine.startSovereignFinale()}
          onReplayPrologue={() => engine.openPrologue(false)}
          onClose={() => engine.closeOverlay()}
        />
      )}

      {snap && engine && snap.screen === 'challenges' && (
        <ChallengesOverlay
          snap={snap}
          onStartChallenge={(id) => engine.startChallenge(id)}
          onClose={() => engine.closeOverlay()}
        />
      )}

      {snap && engine && snap.screen === 'rapsheet' && (
        <RapSheetOverlay
          snap={snap}
          onClose={() => engine.closeOverlay()}
        />
      )}

      {snap && engine && snap.screen === 'finale' && (
        <FinaleOverlay
          snap={snap}
          onFreeRoam={() => engine.startFreeRoam({ x: 0, z: 0 })}
          onMainMenu={() => engine.returnToMainMenu()}
        />
      )}

      {snap && engine && snap.screen === 'playing' && (
        <HudOverlay
          snap={snap}
          engine={engine}
          eventsOpen={eventsOpen}
          onToggleEvents={() => setEventsOpen((v) => !v)}
          onCloseEvents={() => setEventsOpen(false)}
          onOpenGarage={() => engine.openGarage(false)}
          onOpenMap={() => engine.openScreen('worldmap', 'playing')}
          onPause={() => engine.pauseGame()}
          onToggleMute={() => engine.toggleMute()}
        />
      )}

      {snap && engine && snap.screen === 'playing' && snap.markerPicker && (
        <MarkerPickerModal
          snap={snap}
          onPick={(cardIndex) => engine.pickBlacklistMarker(cardIndex)}
          onClose={() => engine.closeMarkerPicker()}
        />
      )}

      {snap && engine && snap.screen === 'paused' && (
        <PauseModal
          snap={snap}
          engine={engine}
          onResume={() => engine.resumeGame()}
          onOpenMap={() => engine.openScreen('worldmap', 'paused')}
          onRestartEvent={() => engine.restartActiveRace()}
          onOpenGarage={() => engine.openGarage(false)}
          onOpenCareer={() => engine.openScreen('career', 'paused')}
          onOpenChallenges={() => engine.openScreen('challenges', 'paused')}
          onOpenRapSheet={() => engine.openScreen('rapsheet', 'paused')}
          onMainMenu={() => engine.returnToMainMenu()}
        />
      )}

      {snap && engine && <DebugOverlay snap={snap} engine={engine} />}
    </div>
  );
}
