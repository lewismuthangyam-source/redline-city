import React from 'react';
import { TUNING } from '../game/constants';
import type { RedlineEngine } from '../game/engine';
import type { EngineSoundType, HudSnapshot } from '../game/types';

interface DebugOverlayProps {
  snap: HudSnapshot;
  engine: RedlineEngine;
}

const ENGINE_PROFILES: EngineSoundType[] = [
  'i4',
  'i4_turbo',
  'flat4',
  'v6',
  'flat6',
  'i6',
  'v8',
  'v8_muscle',
  'v8_super',
  'v10',
  'v12',
  'rotary',
  'diesel_truck',
  'city_bus',
  'electric',
];

export const DebugOverlay: React.FC<DebugOverlayProps> = ({ snap, engine }) => {
  const { debug } = snap;
  if (!debug.open) return null;

  const overLights = debug.activeDynamicLights > 10;
  const overTris = debug.activeVehicleTris > TUNING.maxVehicleTris;

  return (
    <div
      role="region"
      aria-label="Developer Telemetry and Debug Panel"
      className="pointer-events-auto fixed top-12 left-3 sm:left-[156px] z-40 w-80 max-w-[92vw] max-h-[calc(100vh-200px)] overflow-y-auto acrylic-modal p-3.5 flex flex-col gap-3 text-[11px]"
    >
      <div className="flex items-center justify-between border-b border-white/15 pb-1.5">
        <div>
          <span className="font-display text-lg font-bold uppercase tracking-wider text-[#7fe6ff]">
            F4 TELEMETRY & TOOLS
          </span>
        </div>
        <button
          type="button"
          onClick={() => engine.closeDebugPanel()}
          className="px-2 py-0.5 bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer"
        >
          Close
        </button>
      </div>

      {/* Budgets */}
      <div className="grid grid-cols-2 gap-1.5 font-mono-num">
        <div className="bg-white/5 border border-white/10 p-2">
          <div className="text-[9px] uppercase text-slate-400">Dynamic Lights</div>
          <div className={overLights ? 'text-rose-400 font-bold' : 'text-emerald-400 font-bold'}>
            {debug.activeDynamicLights} / 10
          </div>
        </div>
        <div className="bg-white/5 border border-white/10 p-2">
          <div className="text-[9px] uppercase text-slate-400">Vehicle Tris</div>
          <div className={overTris ? 'text-rose-400 font-bold' : 'text-emerald-400 font-bold'}>
            {(debug.activeVehicleTris / 1000).toFixed(1)}k / 400k
          </div>
        </div>
        <div className="bg-white/5 border border-white/10 p-2">
          <div className="text-[9px] uppercase text-slate-400">Clock / Night</div>
          <div className="text-[#ffd08a] font-bold">
            {snap.clockLabel} · {Math.round(snap.nightFactor * 100)}%
          </div>
        </div>
        <div className="bg-white/5 border border-white/10 p-2">
          <div className="text-[9px] uppercase text-slate-400">Active Traffic</div>
          <div className="text-white font-bold">{debug.activeTrafficCount} units</div>
        </div>
        <div className="bg-white/5 border border-white/10 p-2">
          <div className="text-[9px] uppercase text-slate-400">Draw Calls</div>
          <div data-testid="f4-draw-calls" className="text-[#7fe6ff] font-bold">
            {debug.proof.renderCalls} calls
          </div>
          <div className="text-[9px] text-slate-300">
            W {debug.proof.worldRenderCalls} · V {debug.proof.vehicleRenderCalls}
          </div>
        </div>
        <div className="bg-white/5 border border-white/10 p-2">
          <div className="text-[9px] uppercase text-slate-400">Scene Tris</div>
          <div data-testid="f4-scene-tris" className="text-[#ffd08a] font-bold">
            {(debug.proof.renderTris / 1000).toFixed(1)}k tris
          </div>
          <div className="text-[9px] text-slate-300">
            W {(debug.proof.worldRenderTris / 1000).toFixed(1)}k · V {(debug.proof.vehicleRenderTris / 1000).toFixed(1)}k
          </div>
        </div>
      </div>

      {/* Time Skip & Speed */}
      <div className="flex flex-col gap-1.5 border-t border-white/10 pt-2">
        <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
          Time & Atmosphere
        </div>
        <div className="grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={() => engine.adjustClockHour(1)}
            className="py-1 bg-white/5 hover:bg-white/15 border border-white/15 text-white cursor-pointer"
          >
            +1h
          </button>
          <button
            type="button"
            onClick={() => engine.adjustClockHour(6)}
            className="py-1 bg-white/5 hover:bg-white/15 border border-white/15 text-white cursor-pointer"
          >
            +6h
          </button>
          <button
            type="button"
            onClick={() => engine.setTimeLocked(!snap.save.timeLocked)}
            className={`py-1 border font-bold cursor-pointer ${
              snap.save.timeLocked
                ? 'bg-[#ff7a1a] text-[#090b10] border-[#ffd08a]'
                : 'bg-white/5 text-slate-300 border-white/15'
            }`}
          >
            {snap.save.timeLocked ? 'Locked' : 'Free'}
          </button>
        </div>
        <div className="grid grid-cols-4 gap-1 text-[10px]">
          {[
            { label: 'Dawn', h: 6.25 },
            { label: 'Noon', h: 12.5 },
            { label: 'Dusk', h: 18.25 },
            { label: 'Night', h: 23.5 },
          ].map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => engine.setClockHour(p.h)}
              className="py-1 bg-white/5 hover:bg-white/15 border border-white/15 text-[#ffd08a] cursor-pointer"
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between gap-1">
          <span className="text-slate-400">Clock Scale:</span>
          <div className="flex gap-1">
            {([1, 10, 60] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => engine.setDebugTimeScaleClock(s)}
                className={`px-2 py-0.5 border cursor-pointer ${
                  debug.timeScaleClock === s
                    ? 'bg-[#7fe6ff] text-[#090b10] border-[#7fe6ff] font-bold'
                    : 'bg-white/5 text-slate-300 border-white/15'
                }`}
              >
                {s}x
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => engine.setMoonPhase(snap.save.moonPhaseIdx + 1)}
            className="px-2 py-0.5 bg-white/5 hover:bg-white/15 border border-white/15 text-[#7fe6ff] cursor-pointer"
          >
            Moon+
          </button>
        </div>
      </div>

      {/* AI & Lamp Audit */}
      <div className="flex flex-col gap-1.5 border-t border-white/10 pt-2">
        <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
          Diagnostics Overlays
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => engine.setDebugShowAi(!debug.showAiDebug)}
            className={`py-1 px-2 border text-left cursor-pointer ${
              debug.showAiDebug
                ? 'bg-[#7fe6ff]/25 border-[#7fe6ff] text-[#7fe6ff] font-bold'
                : 'bg-white/5 border-white/15 text-slate-300'
            }`}
          >
            AI Minimap: {debug.showAiDebug ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={() => engine.setDebugShowLampAudit(!debug.showLampAudit)}
            className={`py-1 px-2 border text-left cursor-pointer ${
              debug.showLampAudit
                ? 'bg-[#ff7a1a]/25 border-[#ff7a1a] text-[#ffd08a] font-bold'
                : 'bg-white/5 border-white/15 text-slate-300'
            }`}
          >
            Lamp Audit: {debug.showLampAudit ? `${debug.lampGapCount} gaps` : 'OFF'}
          </button>
          <button
            type="button"
            onClick={() => engine.setOpenWorld(!snap.save.openWorld)}
            className={`py-1 px-2 border text-left cursor-pointer ${
              snap.save.openWorld
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 font-bold'
                : 'bg-white/5 border-white/15 text-slate-300'
            }`}
          >
            Open World: {snap.save.openWorld ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={() => engine.setOpenGarage(!snap.save.openGarage)}
            className={`py-1 px-2 border text-left cursor-pointer ${
              snap.save.openGarage
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 font-bold'
                : 'bg-white/5 border-white/15 text-slate-300'
            }`}
          >
            Open Garage: {snap.save.openGarage ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      {/* World Spawners */}
      <div className="flex flex-col gap-1.5 border-t border-white/10 pt-2">
        <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
          Pursuit & Encounter Spawners
        </div>
        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => engine.debugSpawnStreetRacer()}
            className="py-1 bg-[#7fe6ff]/15 hover:bg-[#7fe6ff]/30 border border-[#7fe6ff]/50 text-[#7fe6ff] font-bold cursor-pointer"
          >
            Spawn Street Racer
          </button>
          <button
            type="button"
            onClick={() => engine.debugRespawnTraffic()}
            className="py-1 bg-white/5 hover:bg-white/15 border border-white/15 text-white cursor-pointer"
          >
            Respawn Traffic
          </button>
        </div>
        <div className="grid grid-cols-5 gap-1">
          {[0, 1, 3, 5, 6].map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => engine.debugTriggerHeat(h)}
              className={`py-1 border text-[10px] font-bold cursor-pointer ${
                h === 0
                  ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                  : 'bg-rose-950/60 border-rose-500/40 text-rose-200 hover:bg-rose-900/70'
              }`}
            >
              {h === 0 ? 'Clear' : `${h}★`}
            </button>
          ))}
        </div>
      </div>

      {/* District Warp for Per-District Sampling */}
      <div className="flex flex-col gap-1.5 border-t border-white/10 pt-2">
        <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
          District Warp (F4 Sampling)
        </div>
        <div className="grid grid-cols-3 gap-1 text-[10px]">
          {[
            { name: 'Downtown', x: 0, z: 0 },
            { name: 'Midtown', x: 560, z: 0 },
            { name: 'Industrial', x: 840, z: 0 },
            { name: 'Suburbs', x: -840, z: 0 },
            { name: 'Park', x: 980, z: 700 },
            { name: 'Harbor', x: 140, z: 1400 },
          ].map((d) => (
            <button
              key={d.name}
              type="button"
              onClick={() => engine.debugWarpTo(d.x, d.z)}
              className="py-1 bg-white/5 hover:bg-white/15 border border-white/15 text-slate-200 cursor-pointer"
            >
              {d.name}
            </button>
          ))}
        </div>
      </div>

      {/* Engine Sound Tester */}
      <div className="flex flex-col gap-1.5 border-t border-white/10 pt-2">
        <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
          15-Profile Engine Synth Tester
        </div>
        <div className="flex gap-1.5">
          <select
            aria-label="Engine sound profile"
            value={debug.selectedSoundTest}
            onChange={(e) => engine.setDebugSoundTest(e.target.value as EngineSoundType)}
            className="flex-1 bg-black/50 border border-white/20 px-2 py-1 text-white"
          >
            {ENGINE_PROFILES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => engine.playDebugSoundTest()}
            className="px-3 py-1 bg-[#ff7a1a] hover:bg-[#ff9442] text-[#090b10] font-bold uppercase cursor-pointer"
          >
            Test
          </button>
        </div>
      </div>

      {snap.screen === 'garage' && (
        <div className="flex flex-col gap-1.5 border-t border-white/10 pt-2">
          <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
            Garage Body Preview ({debug.garagePreviewBody ?? 'player'})
          </div>
          <div className="grid grid-cols-5 gap-1 text-[10px]">
            {([null, 'coupe', 'sedan', 'hatch', 'suv', 'pickup', 'van', 'truck', 'bus'] as const).map((b) => (
              <button
                key={b ?? 'own'}
                type="button"
                onClick={() => engine.setDebugGarageBody(b)}
                className={`py-1 border uppercase cursor-pointer ${
                  (debug.garagePreviewBody ?? null) === b
                    ? 'bg-[#7fe6ff] text-[#090b10] border-[#7fe6ff] font-bold'
                    : 'bg-white/5 border-white/15 text-slate-300'
                }`}
              >
                {b ?? 'Own'}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* F4 Proof Panel */}
      <div className="flex flex-col gap-1 border-t border-white/15 pt-2 font-mono-num text-[10px]">
        <div className="text-[10px] uppercase tracking-wider text-[#ffd08a] font-bold font-sans">
          F4 Proof Telemetry
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-400">Clock / Night:</span>
          <span className="text-white">{debug.proof.clockHour.toFixed(2)}h · night {Math.round(debug.proof.nightFactor * 100)}%</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-400">Moon / Sunset:</span>
          <span className="text-white text-right">
            {debug.proof.moonPhaseName} ({Math.round(debug.proof.moonLitFraction * 100)}%) · tint {debug.proof.sunsetTintAlpha.toFixed(3)}/{debug.proof.sunsetTintStrength.toFixed(2)}
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-400">Windows / Lamps:</span>
          <span className="text-white text-right">
            {debug.proof.windowsLitPct}% lit · {debug.proof.activeStreetLamps} lamps ({debug.proof.activeLampPointLights} pts / {debug.proof.activeDynamicLights} dyn)
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-400">Br / Park / Sky / Spot:</span>
          <span className="text-[#ffd08a] text-right">
            {debug.proof.bridgeLampCount} / {debug.proof.parkLampCount} / {debug.proof.skywayLampCount} · {debug.proof.spotPitchSummary}
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-400">Nearest Signal:</span>
          <span className="text-[#7fe6ff] text-right">{debug.proof.nearestSignal}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-400">Player Engine / LOD0:</span>
          <span className="text-white">
            {debug.proof.playerEngineProfile} @ {debug.proof.playerRpm} RPM · {debug.proof.playerLod0Tris} tris
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-400">Hull / Lights / Badges:</span>
          <span className={debug.proof.headlightsForward && debug.proof.playerBadgeCount >= 6 ? 'text-emerald-300' : 'text-amber-300'}>
            {debug.proof.hasSculptedHull ? 'sculpted+panels' : 'box'} · {debug.proof.headlightsForward ? 'fwd +Z' : 'BACK -Z'} · {debug.proof.playerBadgeCount} emblems
          </span>
        </div>
        <div className="flex flex-col gap-0.5 bg-white/5 border border-white/10 p-1.5">
          <span className="text-slate-400">
            Alive Models ({debug.proof.aliveVehicleModels.length}):
          </span>
          <span className="text-slate-200 leading-tight break-words">
            {debug.proof.aliveVehicleModels.join(', ')}
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-400">Civ AI (Sig/Yld/Evd/Hnk/Ovt):</span>
          <span className="text-white">
            {debug.proof.civSignalling} / {debug.proof.civYielding} / {debug.proof.civEvading} / {debug.proof.civHonking} / {debug.proof.civOvertaking}
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-400">Civ AI ms/frame (avg, max):</span>
          <span className="text-white">
            {debug.proof.civAiMsAvg.toFixed(2)} ms / {debug.proof.civAiMsMax.toFixed(2)} ms
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-400">Police ({debug.proof.policeRoles.length}):</span>
          <span className="text-white text-right">
            {debug.proof.policeRoles.length > 0
              ? `${debug.proof.policeRoles.join(', ')} (agg ${debug.proof.policeAvgAggression.toFixed(2)})`
              : 'none'}
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-400">Belief / Roadblock:</span>
          <span className="text-white text-right">
            {debug.proof.beliefHotCells} cells (max {debug.proof.beliefMaxScore.toFixed(2)}) · {debug.proof.lastRoadblockPos}
          </span>
        </div>
        <div className="flex flex-col gap-0.5 bg-white/5 border border-white/10 p-1.5">
          <span className="text-slate-400">
            Last 10 Racer Rolls ({debug.proof.racerSpawnRolls.length}):
          </span>
          <span className="text-slate-200 leading-tight break-words">
            {debug.proof.racerSpawnRolls.length > 0
              ? debug.proof.racerSpawnRolls
                  .map((r) => `${r.roll.toFixed(2)}${r.spawned ? '✓' : '×'}@${r.timeSec}s`)
                  .join(' ')
              : 'none yet (60s interval)'}
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-400">HUD Alpha / Pause Btns:</span>
          <span className="text-white">
            {Math.round(debug.proof.hudAlpha * 100)}% · {debug.proof.pauseButtonCount} top-level
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-400">Cars selectable / Boroughs:</span>
          <span className="text-[#7fe6ff]">
            Cars selectable {debug.proof.carsSelectable}/{debug.proof.totalCars} · Boroughs open {debug.proof.boroughsOpen}/4
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-400">Renderer Info:</span>
          <span data-testid="f4-renderer-info" className="text-[#7fe6ff]">
            {debug.proof.renderCalls} calls · {debug.proof.renderTris.toLocaleString()} tris
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-400">World / Vehicles:</span>
          <span data-testid="f4-world-vehicles" className="text-slate-200 text-right">
            W {debug.proof.worldRenderCalls}c/{debug.proof.worldRenderTris.toLocaleString()}t · V {debug.proof.vehicleRenderCalls}c/{debug.proof.vehicleRenderTris.toLocaleString()}t
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-400">Curbs / Sidewalks:</span>
          <span data-testid="f4-curbs-sidewalks" className="text-emerald-300 text-right">
            {debug.proof.curbSidewalkCalls} calls · {debug.proof.curbSidewalkTris.toLocaleString()} tris ({snap.save.qualityPreset})
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-400">Music:</span>
          <span className="text-[#ffd08a] text-right truncate max-w-[205px]">
            {debug.proof.musicSummary}
          </span>
        </div>
      </div>
    </div>
  );
};
