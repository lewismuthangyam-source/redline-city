import React, { useEffect, useRef, useState } from 'react';
import { MOON_PHASE_NAMES } from '../game/constants';
import type { RedlineEngine } from '../game/engine';
import {
  downloadSaveJson,
  getDesktopSaveFilePath,
  summarizeSave,
  validateAndMigrateImportedSave,
  type SaveImportValidationSuccess,
} from '../game/save';
import {
  CAMERA_VIEW_LABELS,
  CAMERA_VIEW_ORDER,
  EXPOSURE_MAX,
  EXPOSURE_MIN,
  KEY_ACTION_META,
  QUALITY_PRESET_ORDER,
  RENDER_SCALE_MAX,
  RENDER_SCALE_MIN,
  formatKeyLabel,
} from '../game/settings';
import type {
  AntiAliasMode,
  CameraViewMode,
  HudSnapshot,
  KeyActionId,
  QualityPreset,
  TrafficDensity,
  TransmissionMode,
} from '../game/types';

export type OptionsTab = 'graphics' | 'audio' | 'controls' | 'gameplay' | 'lighting';

interface OptionsModalProps {
  snap: HudSnapshot;
  engine: RedlineEngine;
  initialTab?: OptionsTab;
  onClose: () => void;
  onOpenGarage: () => void;
  onOpenCareer: () => void;
  onOpenChallenges: () => void;
  onOpenRapSheet: () => void;
}

const TABS: Array<{ id: OptionsTab; label: string }> = [
  { id: 'graphics', label: 'Graphics' },
  { id: 'audio', label: 'Audio' },
  { id: 'controls', label: 'Controls' },
  { id: 'gameplay', label: 'Gameplay' },
  { id: 'lighting', label: 'Time & Lighting' },
];

const CONTROL_CATEGORIES: readonly ('Driving' | 'Camera & Shifting' | 'World & Menus')[] = [
  'Driving',
  'Camera & Shifting',
  'World & Menus',
];

const ACTION_LABEL_MAP: Record<KeyActionId, string> = KEY_ACTION_META.reduce((acc, m) => {
  acc[m.id] = m.label;
  return acc;
}, {} as Record<KeyActionId, string>);

export const OptionsModal: React.FC<OptionsModalProps> = ({
  snap,
  engine,
  initialTab = 'graphics',
  onClose,
  onOpenGarage,
  onOpenCareer,
  onOpenChallenges,
  onOpenRapSheet,
}) => {
  const [tab, setTab] = useState<OptionsTab>(initialTab);
  const [listeningAction, setListeningAction] = useState<KeyActionId | null>(null);
  const [conflict, setConflict] = useState<{
    action: KeyActionId;
    key: string;
    conflictAction: KeyActionId;
  } | null>(null);
  const [rebindError, setRebindError] = useState<string | null>(null);
  const [desktopSavePath, setDesktopSavePath] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<SaveImportValidationSuccess | null>(null);
  const [saveNotice, setSaveNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const { save } = snap;
  const currentSummary = summarizeSave(save);
  const kb = snap.settings.keyBindings;
  const shiftUpLabel = formatKeyLabel(kb.shiftUp);
  const shiftDownLabel = formatKeyLabel(kb.shiftDown);
  const cycleCamLabel = formatKeyLabel(kb.cycleCamera);

  useEffect(() => {
    let active = true;
    void getDesktopSaveFilePath().then((p) => {
      if (active) setDesktopSavePath(p);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleExportSave = () => {
    const filename = downloadSaveJson(save);
    setPendingImport(null);
    setSaveNotice({
      kind: 'ok',
      text: `Exported save (v${save.version}) to ${filename}.`,
    });
  };

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const result = validateAndMigrateImportedSave(text);
      if (!result.ok) {
        setPendingImport(null);
        setSaveNotice({ kind: 'error', text: result.error });
        return;
      }
      setSaveNotice(null);
      setPendingImport(result);
    } catch {
      setPendingImport(null);
      setSaveNotice({ kind: 'error', text: 'Failed to read the selected save file.' });
    }
  };

  const handleConfirmImport = () => {
    if (!pendingImport) return;
    engine.importSaveState(pendingImport.save);
    const migNote = pendingImport.migrated
      ? ` (migrated v${pendingImport.sourceVersion} → v${pendingImport.save.version})`
      : '';
    setSaveNotice({
      kind: 'ok',
      text: `Imported save for ${pendingImport.summary.playerName}${migNote}.`,
    });
    setPendingImport(null);
  };

  useEffect(() => {
    if (tab !== 'controls') {
      setListeningAction(null);
      setConflict(null);
      setRebindError(null);
    }
  }, [tab]);

  useEffect(() => {
    if (!listeningAction) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setListeningAction(null);
        setRebindError(null);
        return;
      }
      const res = engine.setKeyBinding(listeningAction, e.key, false);
      if (res.applied) {
        setListeningAction(null);
        setConflict(null);
        setRebindError(null);
      } else if (res.conflictAction) {
        setConflict({
          action: listeningAction,
          key: e.key,
          conflictAction: res.conflictAction,
        });
        setListeningAction(null);
        setRebindError(null);
      } else {
        setRebindError(`"${e.key}" is reserved and cannot be bound.`);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [listeningAction, engine]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-3 sm:p-5">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Options menu"
        className="w-full max-w-2xl max-h-[90vh] acrylic-modal flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/15 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display italic text-3xl font-black uppercase tracking-[0.08em] text-white leading-none">
              OPTIONS
            </h2>
            <p className="text-[11px] uppercase tracking-[0.2em] text-[#7fe6ff] mt-0.5">
              Port Vance System & Career Config
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
          >
            Back
          </button>
        </div>

        {/* 5 Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-white/10 flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider border cursor-pointer ${
                tab === t.id
                  ? 'bg-[#ff7a1a] text-[#090b10] border-[#ffd08a]'
                  : 'bg-white/5 text-slate-300 border-white/15 hover:border-white/35'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 flex flex-col gap-4">
          {tab === 'graphics' && (
            <>
              <div className="acrylic-card p-4 flex flex-col gap-3">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#ffd08a] mb-2">
                    Render Quality Preset
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {QUALITY_PRESET_ORDER.map((q: QualityPreset) => (
                      <button
                        key={q}
                        type="button"
                        data-testid={`preset-${q}`}
                        onClick={() => engine.setQualityPreset(q)}
                        className={`py-2 text-xs font-bold uppercase border cursor-pointer ${
                          snap.settings.qualityPreset === q
                            ? 'bg-[#7fe6ff] text-[#090b10] border-[#7fe6ff]'
                            : 'bg-white/5 text-slate-200 border-white/15 hover:border-white/35'
                        }`}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1.5">
                    Gates shadow map resolution, render scale, antialiasing, anisotropic filtering, rearview mirror (High/Ultra), and post-processing.
                  </p>
                </div>

                <div>
                  <div className="flex justify-between text-xs uppercase tracking-wider text-slate-300 mb-1">
                    <span>Render Scale</span>
                    <span className="font-mono-num text-[#ffd08a]">
                      {Math.round(snap.settings.renderScale * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={RENDER_SCALE_MIN}
                    max={RENDER_SCALE_MAX}
                    step={0.05}
                    value={snap.settings.renderScale}
                    aria-label="Render Scale"
                    onChange={(e) => engine.setRenderScale(Number(e.target.value))}
                    className="w-full accent-[#ff7a1a] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs uppercase tracking-wider text-slate-300 mb-1">
                    <span>Tone Mapping Exposure</span>
                    <span className="font-mono-num text-[#ffd08a]">
                      {snap.settings.exposure.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={EXPOSURE_MIN}
                    max={EXPOSURE_MAX}
                    step={0.05}
                    value={snap.settings.exposure}
                    aria-label="Tone Mapping Exposure"
                    onChange={(e) => engine.setExposure(Number(e.target.value))}
                    className="w-full accent-[#ff7a1a] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="text-xs uppercase tracking-wider text-slate-300 mb-1.5">
                    Antialiasing
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { id: 'auto', label: 'Auto' },
                        { id: 'none', label: 'Off' },
                        { id: 'smaa', label: 'SMAA' },
                        { id: 'msaa4', label: 'MSAA 4x' },
                      ] as Array<{ id: AntiAliasMode; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => engine.setAaMode(opt.id)}
                        className={`py-1.5 text-[11px] font-bold uppercase border cursor-pointer ${
                          snap.settings.aaMode === opt.id
                            ? 'bg-[#ff7a1a] text-[#090b10] border-[#ffd08a]'
                            : 'bg-white/5 text-slate-200 border-white/15 hover:border-white/35'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="acrylic-card p-4 flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#ffd08a]">
                    Post-Processing Pipeline
                  </div>
                  <label className="flex items-center gap-2 text-xs font-bold uppercase text-white cursor-pointer">
                    <span>{snap.settings.postFx.enabled ? 'On' : 'Off'}</span>
                    <input
                      type="checkbox"
                      data-testid="toggle-postfx-enabled"
                      checked={snap.settings.postFx.enabled}
                      onChange={(e) => engine.setPostFxOption({ enabled: e.target.checked })}
                      className="w-4 h-4 accent-[#7fe6ff] cursor-pointer"
                    />
                  </label>
                </div>
                <div className={`grid grid-cols-2 gap-2 ${snap.settings.postFx.enabled ? '' : 'opacity-45 pointer-events-none'}`}>
                  {(
                    [
                      { key: 'bloom', label: 'Bloom (Lights & Nitro)' },
                      { key: 'colorGrade', label: 'Color Grade' },
                      { key: 'vignette', label: 'Vignette' },
                      { key: 'filmGrain', label: 'Film Grain' },
                      { key: 'speedBlur', label: 'Radial Speed Blur' },
                      { key: 'fovKick', label: 'Nitrous FOV Kick' },
                    ] as const
                  ).map((fx) => (
                    <label
                      key={fx.key}
                      className="flex items-center justify-between gap-2 bg-white/5 border border-white/10 px-2.5 py-2 text-[11px] text-slate-200 cursor-pointer"
                    >
                      <span>{fx.label}</span>
                      <input
                        type="checkbox"
                        data-testid={`toggle-postfx-${fx.key}`}
                        checked={snap.settings.postFx[fx.key]}
                        onChange={(e) => engine.setPostFxOption({ [fx.key]: e.target.checked })}
                        className="w-3.5 h-3.5 accent-[#7fe6ff] cursor-pointer"
                      />
                    </label>
                  ))}
                </div>
              </div>

              <div className="acrylic-card p-4 flex flex-col gap-3">
                <div>
                  <div className="flex justify-between text-xs uppercase tracking-wider text-slate-300 mb-1">
                    <span>HUD Opacity</span>
                    <span className="font-mono-num text-[#ffd08a]">
                      {Math.round(save.hudOpacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={1.0}
                    step={0.05}
                    value={save.hudOpacity}
                    aria-label="HUD Opacity"
                    onChange={(e) => engine.setHudOpacity(Number(e.target.value))}
                    className="w-full accent-[#ff7a1a] cursor-pointer"
                  />
                </div>

                <label className="flex items-center justify-between gap-3 text-xs text-slate-200 cursor-pointer">
                  <div>
                    <div className="font-bold uppercase tracking-wider">Auto-Fade Secondary HUD</div>
                    <div className="text-[11px] text-slate-400">
                      Gently dims non-essential corner bars after 3s of calm cruising.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={save.hudAutoFade}
                    onChange={(e) => engine.setHudAutoFade(e.target.checked)}
                    className="w-4 h-4 accent-[#7fe6ff] cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 text-xs text-slate-200 cursor-pointer">
                  <div>
                    <div className="font-bold uppercase tracking-wider">Reduce Flashing Effects</div>
                    <div className="text-[11px] text-slate-400">
                      Disables full-screen siren strobes and speed-camera white flashes.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={save.reduceFlashing}
                    onChange={(e) => engine.setReduceFlashing(e.target.checked)}
                    className="w-4 h-4 accent-[#7fe6ff] cursor-pointer"
                  />
                </label>
              </div>
            </>
          )}

          {tab === 'audio' && (
            <div className="flex flex-col gap-3">
              <div className="acrylic-card p-4 flex flex-col gap-3.5">
                {(
                  [
                    { key: 'master', label: 'Master Mix', value: save.audioMaster },
                    { key: 'engine', label: 'Engine & Exhaust', value: save.audioEngineVol },
                    { key: 'music', label: 'Music Volume', value: save.audioMusicVol },
                    { key: 'police', label: 'Police Radio & Sirens', value: save.audioPoliceVol },
                  ] as const
                ).map((item) => (
                  <div key={item.key}>
                    <div className="flex justify-between text-xs uppercase tracking-wider text-slate-200 mb-1">
                      <span>{item.label}</span>
                      <span className="font-mono-num text-[#ffd08a]">
                        {Math.round(item.value * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={item.value}
                      aria-label={item.label}
                      onChange={(e) => engine.setAudioMix({ [item.key]: Number(e.target.value) })}
                      className="w-full accent-[#ff7a1a] cursor-pointer"
                    />
                  </div>
                ))}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => engine.toggleMute()}
                    className={`py-2 text-xs font-bold uppercase border cursor-pointer ${
                      snap.muted
                        ? 'bg-rose-950/60 border-rose-500/50 text-rose-200'
                        : 'bg-white/5 border-white/20 text-white hover:border-[#7fe6ff]'
                    }`}
                  >
                    {snap.muted ? 'Audio Muted' : 'Audio Active'}
                  </button>
                  <button
                    type="button"
                    onClick={() => engine.toggleRadioMute()}
                    className={`py-2 text-xs font-bold uppercase border cursor-pointer ${
                      snap.radioMuted
                        ? 'bg-rose-950/60 border-rose-500/50 text-rose-200'
                        : 'bg-white/5 border-white/20 text-white hover:border-[#7fe6ff]'
                    }`}
                  >
                    {snap.radioMuted ? 'Music Muted' : 'Music Active'}
                  </button>
                </div>
              </div>

              <div className="acrylic-card p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#ffd08a]">
                    Music Source &amp; My Music
                  </div>
                  <div className="text-[11px] font-mono-num text-[#7fe6ff]">
                    {snap.myMusic.tracksCount} tracks · {(snap.myMusic.totalSizeBytes / (1024 * 1024)).toFixed(1)} MB
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'synth', label: 'Built-in Synth' },
                      { id: 'my_music', label: 'My Music' },
                      { id: 'off', label: 'Off' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => engine.setMusicConfig({ source: opt.id })}
                      className={`py-1.5 text-[11px] font-bold uppercase border cursor-pointer ${
                        save.musicSource === opt.id
                          ? 'bg-[#7fe6ff] text-[#090b10] border-[#7fe6ff]'
                          : 'bg-white/5 text-slate-300 border-white/15 hover:border-white/35'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div>
                  <div className="flex justify-between text-xs uppercase tracking-wider text-slate-200 mb-1">
                    <span>Crossfade</span>
                    <span className="font-mono-num text-[#ffd08a]">
                      {save.musicCrossfadeSec.toFixed(1)} s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={5}
                    step={0.5}
                    value={save.musicCrossfadeSec}
                    aria-label="Music Crossfade"
                    onChange={(e) => engine.setMusicConfig({ crossfadeSec: Number(e.target.value) })}
                    className="w-full accent-[#ff7a1a] cursor-pointer"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="flex items-center justify-between gap-2 bg-white/5 border border-white/10 px-2.5 py-2 text-xs text-slate-200 cursor-pointer">
                    <span className="font-bold uppercase tracking-wider">Shuffle</span>
                    <input
                      type="checkbox"
                      checked={save.musicShuffle}
                      onChange={(e) => engine.setMusicConfig({ shuffle: e.target.checked })}
                      className="w-4 h-4 accent-[#7fe6ff] cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2 bg-white/5 border border-white/10 px-2.5 py-2 text-xs text-slate-200 cursor-pointer">
                    <span className="font-bold uppercase tracking-wider">Radio Duck (-9 dB)</span>
                    <input
                      type="checkbox"
                      checked={save.musicDucking}
                      onChange={(e) => engine.setMusicConfig({ ducking: e.target.checked })}
                      className="w-4 h-4 accent-[#7fe6ff] cursor-pointer"
                    />
                  </label>
                </div>

                <div>
                  <div className="text-[11px] uppercase tracking-wider text-slate-400 mb-1">
                    In Pursuits
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'keep', label: 'Keep My Music' },
                        { id: 'pursuit', label: 'Switch to Pursuit Score' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => engine.setMusicConfig({ pursuitBehavior: opt.id })}
                        className={`py-1.5 px-2 text-[11px] font-bold uppercase border cursor-pointer ${
                          save.musicPursuitBehavior === opt.id
                            ? 'bg-[#ff7a1a] text-[#090b10] border-[#ffd08a]'
                            : 'bg-white/5 text-slate-300 border-white/15 hover:border-white/35'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => void engine.pickMusicFiles()}
                    className="py-1.5 px-2 bg-[#7fe6ff]/15 hover:bg-[#7fe6ff]/30 border border-[#7fe6ff]/50 text-[#7fe6ff] text-[11px] font-bold uppercase cursor-pointer"
                  >
                    Add Files
                  </button>
                  <button
                    type="button"
                    onClick={() => void engine.pickMusicFolder()}
                    className="py-1.5 px-2 bg-[#7fe6ff]/15 hover:bg-[#7fe6ff]/30 border border-[#7fe6ff]/50 text-[#7fe6ff] text-[11px] font-bold uppercase cursor-pointer"
                  >
                    Add Folder
                  </button>
                  <button
                    type="button"
                    disabled={snap.myMusic.tracksCount === 0}
                    onClick={() => void engine.clearMusicLibrary()}
                    className="py-1.5 px-2 bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 text-rose-200 text-[11px] font-bold uppercase cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Clear
                  </button>
                </div>

                <div className="text-[11px] text-slate-400">
                  Storage: <span className="text-slate-200 font-semibold">{snap.myMusic.storageMode}</span>
                  {snap.myMusic.failedCount > 0 ? ` · ${snap.myMusic.failedCount} skipped` : ''}
                  {snap.myMusic.storageWarning && (
                    <div className="mt-1 text-amber-300">{snap.myMusic.storageWarning}</div>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'controls' && (
            <>
              <div className="acrylic-card p-4 flex flex-col gap-2">
                <div className="flex justify-between text-xs uppercase tracking-wider text-slate-200">
                  <span>Steering Wheel / Gamepad Deadzone</span>
                  <span className="font-mono-num text-[#ffd08a]">
                    {Math.round(save.gamepadDeadzone * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.02}
                  max={0.3}
                  step={0.02}
                  value={save.gamepadDeadzone}
                  aria-label="Steering deadzone"
                  onChange={(e) => engine.setGamepadDeadzone(Number(e.target.value))}
                  className="w-full accent-[#ff7a1a] cursor-pointer"
                />
                <div className="text-[11px] text-slate-400">
                  {snap.gamepad.connected
                    ? `Detected: ${snap.gamepad.label}`
                    : 'No controller or steering wheel currently detected.'}
                </div>
              </div>

              <div className="acrylic-card p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-[#ffd08a]">
                      Keyboard Bindings
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Click any action key to rebind. Esc cancels. Saved separately from career save.
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="reset-keybinds-btn"
                    onClick={() => {
                      engine.resetKeyBindings();
                      setListeningAction(null);
                      setConflict(null);
                      setRebindError(null);
                    }}
                    className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-white/10 hover:bg-white/20 border border-white/20 text-white cursor-pointer"
                  >
                    Reset to Defaults
                  </button>
                </div>

                {rebindError && (
                  <div className="px-3 py-2 bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
                    {rebindError}
                  </div>
                )}

                {conflict && (
                  <div
                    data-testid="keybind-conflict-banner"
                    className="px-3 py-2.5 bg-amber-950/70 border border-amber-400/60 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-100"
                  >
                    <span>
                      <strong className="font-mono-num text-[#ffd08a]">
                        [{formatKeyLabel(conflict.key.toLowerCase())}]
                      </strong>{' '}
                      is already bound to <strong>{ACTION_LABEL_MAP[conflict.conflictAction]}</strong>.
                      Swap keys with <strong>{ACTION_LABEL_MAP[conflict.action]}</strong>?
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid="keybind-swap-btn"
                        onClick={() => {
                          engine.setKeyBinding(conflict.action, conflict.key, true);
                          setConflict(null);
                        }}
                        className="px-2.5 py-1 bg-[#ff7a1a] hover:bg-[#ff9442] text-[#090b10] font-bold uppercase text-[10px] cursor-pointer"
                      >
                        Swap Keys
                      </button>
                      <button
                        type="button"
                        onClick={() => setConflict(null)}
                        className="px-2.5 py-1 bg-white/10 hover:bg-white/20 text-white font-bold uppercase text-[10px] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {CONTROL_CATEGORIES.map((category) => (
                  <div key={category} className="flex flex-col gap-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7fe6ff]">
                      {category}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {KEY_ACTION_META.filter((m) => m.category === category).map((meta) => {
                        const isListening = listeningAction === meta.id;
                        return (
                          <button
                            key={meta.id}
                            type="button"
                            data-testid={`rebind-${meta.id}`}
                            onClick={() => {
                              setConflict(null);
                              setRebindError(null);
                              setListeningAction(isListening ? null : meta.id);
                            }}
                            className={`flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px] border text-left cursor-pointer ${
                              isListening
                                ? 'bg-[#ff7a1a]/25 border-[#ffd08a] text-white'
                                : 'bg-white/5 border-white/10 hover:border-white/35 text-slate-200'
                            }`}
                          >
                            <span className="truncate">{meta.label}</span>
                            <span
                              className={`font-mono-num font-bold shrink-0 px-1.5 py-0.5 border text-[10px] ${
                                isListening
                                  ? 'bg-[#ff7a1a] text-[#090b10] border-[#ffd08a]'
                                  : 'bg-black/35 text-[#ffd08a] border-white/15'
                              }`}
                            >
                              {isListening ? 'Press Key...' : formatKeyLabel(kb[meta.id])}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}

                <div className="flex items-center justify-between gap-2 bg-white/5 border border-white/10 px-2.5 py-1.5 text-[10px] text-slate-400">
                  <span>Reserved Fixed Keys: Esc (Close/Cancel), Enter (Confirm), F4 (Debug Telemetry)</span>
                </div>
              </div>
            </>
          )}

          {tab === 'gameplay' && (
            <>
              <div className="acrylic-card p-4 flex flex-col gap-3">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#ffd08a] mb-1.5">
                    Transmission (All Modes Outside Drag)
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'auto', label: 'Automatic (Default)' },
                        { id: 'manual', label: `Manual (${shiftUpLabel} / ${shiftDownLabel})` },
                      ] as Array<{ id: TransmissionMode; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`transmission-option-${opt.id}`}
                        onClick={() => engine.setTransmission(opt.id)}
                        className={`py-1.5 text-xs font-bold uppercase border cursor-pointer ${
                          snap.settings.transmission === opt.id
                            ? 'bg-[#ff7a1a] text-[#090b10] border-[#ffd08a]'
                            : 'bg-white/5 text-slate-300 border-white/15 hover:border-white/35'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Manual mode uses {shiftUpLabel}/{shiftDownLabel} shifting with a rev limiter and HUD shift prompt; Drag always stays manual.
                  </p>
                </div>

                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#ffd08a] mb-1.5">
                    Camera View [{cycleCamLabel}]
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {CAMERA_VIEW_ORDER.map((view: CameraViewMode) => (
                      <button
                        key={view}
                        type="button"
                        data-testid={`camera-option-${view}`}
                        onClick={() => engine.setCameraView(view)}
                        className={`py-1.5 px-1 text-[10px] font-bold uppercase border cursor-pointer ${
                          snap.settings.cameraView === view
                            ? 'bg-[#7fe6ff] text-[#090b10] border-[#7fe6ff]'
                            : 'bg-white/5 text-slate-300 border-white/15 hover:border-white/35'
                        }`}
                      >
                        {CAMERA_VIEW_LABELS[view]}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#ffd08a] mb-1.5">
                    Traffic Density
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(['low', 'medium', 'high'] as TrafficDensity[]).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => engine.setTrafficDensity(d)}
                        className={`py-1.5 text-xs font-bold uppercase border cursor-pointer ${
                          save.trafficDensity === d
                            ? 'bg-[#7fe6ff] text-[#090b10] border-[#7fe6ff]'
                            : 'bg-white/5 text-slate-300 border-white/15 hover:border-white/35'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-center justify-between gap-3 text-xs text-slate-200 cursor-pointer">
                  <div>
                    <div className="font-bold uppercase tracking-wider">Driving Stability Assist</div>
                    <div className="text-[11px] text-slate-400">
                      Subtly sharpens steering response at highway speeds.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={save.drivingAssist}
                    onChange={(e) => engine.setDrivingAssist(e.target.checked)}
                    className="w-4 h-4 accent-[#7fe6ff] cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 text-xs text-slate-200 cursor-pointer">
                  <div>
                    <div className="font-bold uppercase tracking-wider">Open world - all districts</div>
                    <div className="text-[11px] text-slate-400">
                      Opens all 4 districts, routes, and shops from start without erasing career progress.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={save.openWorld}
                    onChange={(e) => engine.setOpenWorld(e.target.checked)}
                    className="w-4 h-4 accent-[#7fe6ff] cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 text-xs text-slate-200 cursor-pointer">
                  <div>
                    <div className="font-bold uppercase tracking-wider">Open garage - all cars</div>
                    <div className="text-[11px] text-slate-400">
                      Lets you drive every car for free without altering your owned career roster.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={save.openGarage}
                    onChange={(e) => engine.setOpenGarage(e.target.checked)}
                    className="w-4 h-4 accent-[#7fe6ff] cursor-pointer"
                  />
                </label>

                <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                  <div className="bg-white/5 border border-white/10 p-2 flex items-center justify-between">
                    <span className="text-slate-300">Laps</span>
                    <div className="flex items-center gap-1.5 font-mono-num">
                      <button type="button" onClick={() => engine.adjustLaps(-1)} className="w-5 h-5 bg-white/10 cursor-pointer">-</button>
                      <span>{snap.laps}</span>
                      <button type="button" onClick={() => engine.adjustLaps(1)} className="w-5 h-5 bg-white/10 cursor-pointer">+</button>
                    </div>
                  </div>
                  <div className="bg-white/5 border border-white/10 p-2 flex items-center justify-between">
                    <span className="text-slate-300">AI</span>
                    <div className="flex items-center gap-1 font-mono-num">
                      <button type="button" onClick={() => engine.adjustDifficulty(-0.05)} className="w-5 h-5 bg-white/10 cursor-pointer">-</button>
                      <span>x{snap.difficulty.toFixed(2)}</span>
                      <button type="button" onClick={() => engine.adjustDifficulty(0.05)} className="w-5 h-5 bg-white/10 cursor-pointer">+</button>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => engine.toggleCatchUp()}
                    className="bg-white/5 border border-white/15 hover:border-[#7fe6ff] text-[#7fe6ff] font-bold uppercase cursor-pointer"
                  >
                    Catch-Up: {snap.catchUp ? 'On' : 'Off'}
                  </button>
                </div>

                <div>
                  <label className="block text-[10px] uppercase tracking-wider text-slate-400 mb-1">
                    Driver Alias
                  </label>
                  <input
                    type="text"
                    maxLength={18}
                    value={save.playerName}
                    onChange={(e) => engine.setPlayerName(e.target.value)}
                    className="w-full px-3 py-1.5 bg-black/40 border border-white/20 text-xs text-white focus:outline-none focus:border-[#7fe6ff]"
                  />
                </div>
              </div>

              <div className="acrylic-card p-4 flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-[#ffd08a]">
                      Save Data (JSON · v{save.version})
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Export or import your full career save without altering the save format.
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-testid="export-save-btn"
                    onClick={handleExportSave}
                    className="py-2 bg-[#7fe6ff]/15 hover:bg-[#7fe6ff]/30 border border-[#7fe6ff]/50 text-[#7fe6ff] text-xs font-bold uppercase cursor-pointer"
                  >
                    Export Save
                  </button>
                  <button
                    type="button"
                    data-testid="import-save-btn"
                    onClick={() => importInputRef.current?.click()}
                    className="py-2 bg-[#ff7a1a]/15 hover:bg-[#ff7a1a]/30 border border-[#ff7a1a]/50 text-[#ffd08a] text-xs font-bold uppercase cursor-pointer"
                  >
                    Import Save
                  </button>
                  <input
                    ref={importInputRef}
                    type="file"
                    accept=".json,application/json"
                    data-testid="import-save-input"
                    onChange={(e) => void handleImportFileChange(e)}
                    className="hidden"
                  />
                </div>

                {pendingImport && (
                  <div
                    data-testid="save-import-confirm"
                    className="p-3 bg-amber-950/60 border border-amber-400/60 flex flex-col gap-2 text-xs text-amber-100"
                  >
                    <div className="font-bold uppercase tracking-wider text-[#ffd08a]">
                      Overwrite Current Save?
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                      <div className="bg-black/30 border border-white/10 p-2">
                        <div className="text-slate-400 uppercase text-[10px]">Current Save</div>
                        <div className="text-white font-semibold">{currentSummary.playerName}</div>
                        <div className="font-mono-num text-slate-300">
                          ${currentSummary.cash.toLocaleString()} · {currentSummary.ownedCars} cars · BL {currentSummary.blacklistDefeated}
                        </div>
                      </div>
                      <div className="bg-black/30 border border-[#7fe6ff]/30 p-2">
                        <div className="text-[#7fe6ff] uppercase text-[10px]">
                          Incoming Save (v{pendingImport.sourceVersion}
                          {pendingImport.migrated ? ` → v${pendingImport.save.version}` : ''})
                        </div>
                        <div className="text-white font-semibold">{pendingImport.summary.playerName}</div>
                        <div className="font-mono-num text-slate-200">
                          ${pendingImport.summary.cash.toLocaleString()} · {pendingImport.summary.ownedCars} cars · BL {pendingImport.summary.blacklistDefeated}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        data-testid="save-import-confirm-btn"
                        onClick={handleConfirmImport}
                        className="px-3 py-1.5 bg-[#ff7a1a] hover:bg-[#ff9442] text-[#090b10] font-bold uppercase text-[11px] cursor-pointer"
                      >
                        Overwrite Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingImport(null)}
                        className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white font-bold uppercase text-[11px] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {saveNotice && (
                  <div
                    data-testid={saveNotice.kind === 'error' ? 'save-import-error' : 'save-import-success'}
                    className={`px-3 py-2 border text-xs ${
                      saveNotice.kind === 'error'
                        ? 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                        : 'bg-emerald-950/50 border-emerald-400/40 text-emerald-200'
                    }`}
                  >
                    {saveNotice.text}
                  </div>
                )}

                {desktopSavePath && (
                  <div className="bg-black/35 border border-white/10 px-2.5 py-2 text-[11px]">
                    <div className="text-slate-400 uppercase tracking-wider text-[10px] mb-0.5">
                      Desktop App-Data Save File
                    </div>
                    <div
                      data-testid="electron-save-path"
                      className="font-mono-num text-[#7fe6ff] break-all select-all"
                    >
                      {desktopSavePath}
                    </div>
                  </div>
                )}
              </div>

              <div className="acrylic-card p-4 flex flex-col gap-2">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Safehouse & Career Shortcuts
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onOpenGarage}
                    className="py-2 bg-white/5 hover:bg-white/15 border border-white/15 text-xs font-bold uppercase text-white cursor-pointer"
                  >
                    Garage / Safehouse
                  </button>
                  <button
                    type="button"
                    onClick={onOpenCareer}
                    className="py-2 bg-white/5 hover:bg-white/15 border border-white/15 text-xs font-bold uppercase text-[#ffd08a] cursor-pointer"
                  >
                    Blacklist 15
                  </button>
                  <button
                    type="button"
                    onClick={onOpenChallenges}
                    className="py-2 bg-white/5 hover:bg-white/15 border border-white/15 text-xs font-bold uppercase text-[#7fe6ff] cursor-pointer"
                  >
                    Challenge Series
                  </button>
                  <button
                    type="button"
                    onClick={onOpenRapSheet}
                    className="py-2 bg-white/5 hover:bg-white/15 border border-white/15 text-xs font-bold uppercase text-slate-200 cursor-pointer"
                  >
                    Rap Sheet
                  </button>
                </div>
                {(snap.raceActive || snap.finaleActive) && (
                  <button
                    type="button"
                    onClick={() => {
                      engine.abandonActiveRace();
                      onClose();
                    }}
                    className="mt-1 py-2 bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 text-xs font-bold uppercase text-rose-200 cursor-pointer"
                  >
                    Abandon Active Event
                  </button>
                )}
              </div>
            </>
          )}

          {tab === 'lighting' && (
            <div className="acrylic-card p-4 flex flex-col gap-3.5">
              <div>
                <div className="flex justify-between text-xs uppercase tracking-wider text-slate-200 mb-1">
                  <span>Time of Day</span>
                  <span className="font-mono-num text-[#ffd08a]">{snap.clockLabel}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={23.9}
                  step={0.1}
                  value={save.clockHour}
                  aria-label="Time of Day"
                  onChange={(e) => engine.setClockHour(Number(e.target.value))}
                  className="w-full accent-[#ff7a1a] cursor-pointer"
                />
                <div className="grid grid-cols-4 gap-1.5 mt-2">
                  {[
                    { label: 'Dawn 6:15', h: 6.25 },
                    { label: 'Noon 12:30', h: 12.5 },
                    { label: 'Sunset 18:15', h: 18.25 },
                    { label: 'Night 23:30', h: 23.5 },
                  ].map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => engine.setClockHour(p.h)}
                      className="py-1.5 bg-white/5 hover:bg-white/15 border border-white/15 text-[10px] font-bold uppercase text-slate-200 cursor-pointer"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 text-xs text-slate-200 cursor-pointer">
                <span>Lock Time of Day</span>
                <input
                  type="checkbox"
                  checked={save.timeLocked}
                  onChange={(e) => engine.setTimeLocked(e.target.checked)}
                  className="w-4 h-4 accent-[#7fe6ff] cursor-pointer"
                />
              </label>

              <div>
                <div className="flex justify-between text-xs uppercase tracking-wider text-slate-200 mb-1">
                  <span>Full 24h Cycle Length</span>
                  <span className="font-mono-num text-[#ffd08a]">{save.dayLengthMin} min</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={60}
                  step={2}
                  value={save.dayLengthMin}
                  aria-label="Day cycle length"
                  onChange={(e) => engine.setDayLengthMin(Number(e.target.value))}
                  className="w-full accent-[#ff7a1a] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs uppercase tracking-wider text-slate-200 mb-1">
                  <span>Lunar Phase</span>
                  <span className="font-mono-num text-[#7fe6ff]">
                    {MOON_PHASE_NAMES[save.moonPhaseIdx] ?? 'Full Moon'}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={7}
                  step={1}
                  value={save.moonPhaseIdx}
                  aria-label="Lunar phase"
                  onChange={(e) => engine.setMoonPhase(Number(e.target.value))}
                  className="w-full accent-[#7fe6ff] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs uppercase tracking-wider text-slate-200 mb-1">
                  <span>Moonlight Brightness</span>
                  <span className="font-mono-num text-[#7fe6ff]">
                    {Math.round(save.moonBrightness * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={1.6}
                  step={0.05}
                  value={save.moonBrightness}
                  aria-label="Moonlight brightness"
                  onChange={(e) => engine.setMoonBrightness(Number(e.target.value))}
                  className="w-full accent-[#7fe6ff] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs uppercase tracking-wider text-slate-200 mb-1">
                  <span>Golden-Hour Warmth Tint</span>
                  <span className="font-mono-num text-[#ffd08a]">
                    {Math.round((save.sunsetTintStrength / 0.35) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.35}
                  step={0.02}
                  value={save.sunsetTintStrength}
                  aria-label="Golden hour warmth tint"
                  onChange={(e) => engine.setSunsetTintStrength(Number(e.target.value))}
                  className="w-full accent-[#ff7a1a] cursor-pointer"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
