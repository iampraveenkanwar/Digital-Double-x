import React, { useEffect, useRef, useState } from 'react';
import { renderXMarkFromConfig } from '../effects/xMarkRenderer';
import { AnimationEngine, AnimationStateSnapshot } from '../engine/animationEngine';
import {
  CanvasContentMode,
  NormalizedPoint,
  RoutineConfig,
  SavedRoutinePreset,
  Step1Config,
  Step4Config,
  Step4Mode,
  StepConfig,
  StepTriggerType,
  TransitionStyle,
  XMarkConfig,
} from '../types/mirage';
import { LicenseValidationResult } from '../services/authLicenseService';
import {
  deleteRoutinePreset,
  loadRoutinePresets,
  saveRoutinePreset,
} from '../services/indexedDbStorage';
import { CameraModal } from './CameraModal';
import { ImageCanvas } from './ImageCanvas';

interface ConfigurationModeProps {
  imageSrc: string | null;
  homeScreenSrc: string | null;
  config: RoutineConfig;
  engine: AnimationEngine;
  animationState: AnimationStateSnapshot;
  onUpdateConfig: (next: RoutineConfig) => void;
  onSavePhotoBlob: (blob: Blob | null, width?: number, height?: number) => void;
  onSaveHomeScreenBlob: (blob: Blob | null) => void;
  onResetAll: () => void;
  userEmail?: string | null;
  licenseResult?: LicenseValidationResult | null;
  onOpenAdmin?: () => void;
  onSignOut?: () => void;
}

const INK_PRESETS = [
  { name: 'Ink Black', hex: '#1A1615' },
  { name: 'Charcoal', hex: '#2A2827' },
  { name: 'Sepia Ink', hex: '#3B2B23' },
  { name: 'Crimson', hex: '#6D1F1F' },
  { name: 'Deep Navy', hex: '#1B2638' },
];

export const ConfigurationMode: React.FC<ConfigurationModeProps> = ({
  imageSrc,
  homeScreenSrc,
  config,
  engine,
  animationState,
  onUpdateConfig,
  onSavePhotoBlob,
  onSaveHomeScreenBlob,
  onResetAll,
  userEmail,
  licenseResult,
  onOpenAdmin,
  onSignOut,
}) => {
  const [cameraOpen, setCameraOpen] = useState(false);
  const [learningKey, setLearningKey] = useState(false);
  const [cameraPermStatus, setCameraPermStatus] = useState<string>('Unknown');
  const [swReady, setSwReady] = useState<boolean>(false);
  const [routines, setRoutines] = useState<SavedRoutinePreset[]>([]);
  const [routineName, setRoutineName] = useState<string>('');
  const [editingRoutineId, setEditingRoutineId] = useState<string | null>(null);
  const [editingRoutineName, setEditingRoutineName] = useState<string>('');
  const [routineBanner, setRoutineBanner] = useState<string | null>(null);

  useEffect(() => {
    void loadRoutinePresets().then(setRoutines);
  }, []);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const homeInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const { xMark } = config;

  // Check health status (Camera permission & Service Worker)
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistration().then((reg) => {
        setSwReady(Boolean(reg));
      });
    }
    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions
        .query({ name: 'camera' as PermissionName })
        .then((res) => setCameraPermStatus(res.state))
        .catch(() => setCameraPermStatus('Prompt on use'));
    } else {
      setCameraPermStatus('Prompt on use');
    }
  }, []);

  // Learn Key listener
  useEffect(() => {
    if (!learningKey) return;
    const handleKey = (e: KeyboardEvent) => {
      e.preventDefault();
      const detected = e.key || e.code;
      onUpdateConfig({ ...config, remoteKeyCode: detected });
      setLearningKey(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [learningKey, config, onUpdateConfig]);

  // Live X-Mark Preview Canvas
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 160;
    const h = 90;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#d4b499';
    ctx.fillRect(0, 0, w, h);

    renderXMarkFromConfig(
      ctx,
      xMark,
      w / 2,
      h / 2,
      Math.min(w, h) * (xMark.markSize * 5.2),
      xMark.opacity,
      1.0,
      0,
      0
    );
    ctx.restore();
  }, [xMark]);

  const updateXMark = (patch: Partial<XMarkConfig>) => {
    onUpdateConfig({
      ...config,
      xMark: { ...xMark, ...patch },
    });
  };

  const handleDragWaypoint = (wp: 1 | 2 | 3, point: NormalizedPoint) => {
    if (wp === 1) {
      updateXMark({ initialPosition: point });
      return;
    }
    const nextDest = [...xMark.destinationPositions];
    while (nextDest.length < 2) {
      nextDest.push({ x: 0.5, y: 0.5 });
    }
    nextDest[wp - 2] = point;
    updateXMark({ destinationPositions: nextDest });
  };

  const handleHomeHotspotTap = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    onUpdateConfig({ ...config, homeScreenHotspot: { x, y } });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    onSavePhotoBlob(file);
    e.target.value = '';
  };

  const handleHomeFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    onSaveHomeScreenBlob(file);
    e.target.value = '';
  };

  const handleSaveNewRoutine = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = routineName.trim() || `Routine ${routines.length + 1}`;
    const now = Date.now();
    const preset: SavedRoutinePreset = {
      id:
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `routine-${now}`,
      name: cleanName,
      createdAt: now,
      updatedAt: now,
      xMark: JSON.parse(JSON.stringify(xMark)) as XMarkConfig,
    };
    await saveRoutinePreset(preset);
    setRoutines((prev) => [preset, ...prev]);
    setRoutineName('');
    setRoutineBanner(`Saved "${cleanName}"`);
  };

  const handleLoadRoutine = (preset: SavedRoutinePreset) => {
    onUpdateConfig({
      ...config,
      xMark: JSON.parse(JSON.stringify(preset.xMark)) as XMarkConfig,
    });
    setRoutineBanner(`Loaded "${preset.name}"`);
  };

  const handleUpdateRoutine = async (preset: SavedRoutinePreset) => {
    const updated: SavedRoutinePreset = {
      ...preset,
      updatedAt: Date.now(),
      xMark: JSON.parse(JSON.stringify(xMark)) as XMarkConfig,
    };
    await saveRoutinePreset(updated);
    setRoutines((prev) => prev.map((r) => (r.id === preset.id ? updated : r)));
    setRoutineBanner(`Updated "${preset.name}"`);
  };

  const handleRenameRoutine = async (preset: SavedRoutinePreset) => {
    const nextName = editingRoutineName.trim();
    if (!nextName) return;
    const updated: SavedRoutinePreset = {
      ...preset,
      name: nextName,
      updatedAt: Date.now(),
    };
    await saveRoutinePreset(updated);
    setRoutines((prev) => prev.map((r) => (r.id === preset.id ? updated : r)));
    setEditingRoutineId(null);
    setEditingRoutineName('');
    setRoutineBanner(`Renamed to "${nextName}"`);
  };

  const handleDeleteRoutine = async (preset: SavedRoutinePreset) => {
    await deleteRoutinePreset(preset.id);
    setRoutines((prev) => prev.filter((r) => r.id !== preset.id));
    setRoutineBanner(`Deleted "${preset.name}"`);
  };

  return (
    <div className="mirage-scroll aurora-bg">
      <div className="mirage-container">
        <div className="mirage-header">
          <div>
            <div className="mirage-kicker">Digital Double X</div>
            <h1 className="mirage-title">Configure Routine</h1>
          </div>
        </div>

        {/* SECTION A: Target Photo, Home Screen & Waypoints 1-3 */}
        <div>
          <div className="mirage-section-header">
            <span>A · Target Photo &amp; Waypoints (1–3)</span>
            <span className="mirage-section-trailing">Drag 1 · 2 · 3</span>
          </div>
          <div className="mirage-card">
            {imageSrc ? (
              <div className="mirage-canvas-frame">
                <ImageCanvas
                  imageSrc={imageSrc}
                  contentMode={config.aspectMode}
                  xMarkConfig={xMark}
                  showWaypoints
                  onDragWaypoint={handleDragWaypoint}
                />
              </div>
            ) : (
              <div className="mirage-empty-box">
                <div>Capture or import a spectator&apos;s palm photograph to place Waypoints 1–3.</div>
              </div>
            )}

            <div className="mirage-btn-row">
              <button
                type="button"
                className={`mirage-btn ${imageSrc ? '' : 'mirage-btn-highlight'}`}
                onClick={() => setCameraOpen(true)}
              >
                {imageSrc ? 'Retake Photo' : 'Open Camera'}
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                style={{ display: 'none' }}
              />
              <button
                type="button"
                className="mirage-btn"
                onClick={() => fileInputRef.current?.click()}
              >
                Import Photo
              </button>
            </div>

            {imageSrc && (
              <div className="mirage-row">
                <span className="mirage-mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                  1:({xMark.initialPosition.x.toFixed(2)},{xMark.initialPosition.y.toFixed(2)})
                  {xMark.destinationPositions[0]
                    ? ` · 2:(${xMark.destinationPositions[0].x.toFixed(2)},${xMark.destinationPositions[0].y.toFixed(2)})`
                    : ''}
                  {xMark.destinationPositions[1]
                    ? ` · 3:(${xMark.destinationPositions[1].x.toFixed(2)},${xMark.destinationPositions[1].y.toFixed(2)})`
                    : ''}
                </span>
                <button
                  type="button"
                  className="mirage-btn mirage-btn-danger"
                  style={{ padding: '6px 10px', fontSize: 11 }}
                  onClick={() => onSavePhotoBlob(null)}
                >
                  Clear
                </button>
              </div>
            )}

            {/* Home Screen Screenshot & Camera Hotspot */}
            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12 }}>
              <div className="mirage-row" style={{ marginBottom: 8 }}>
                <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Fake Home Screen &amp; Camera Hotspot
                </span>
                <input
                  ref={homeInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleHomeFileChange}
                  style={{ display: 'none' }}
                />
                <button
                  type="button"
                  className="mirage-btn"
                  style={{ padding: '6px 10px', fontSize: 11 }}
                  onClick={() => homeInputRef.current?.click()}
                >
                  {homeScreenSrc ? 'Replace' : 'Upload Screenshot'}
                </button>
              </div>

              {homeScreenSrc && (
                <div
                  onClick={handleHomeHotspotTap}
                  style={{
                    position: 'relative',
                    width: 140,
                    aspectRatio: '9 / 19.5',
                    margin: '0 auto',
                    borderRadius: 14,
                    overflow: 'hidden',
                    border: '1px solid var(--border-strong)',
                    cursor: 'crosshair',
                  }}
                >
                  <img
                    src={homeScreenSrc}
                    alt="Home Screen Preview"
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      left: `${config.homeScreenHotspot.x * 100}%`,
                      top: `${config.homeScreenHotspot.y * 100}%`,
                      width: 28,
                      height: 28,
                      transform: 'translate(-50%, -50%)',
                      borderRadius: 8,
                      border: '2px solid #10b981',
                      background: 'rgba(16, 185, 129, 0.25)',
                      pointerEvents: 'none',
                    }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* SECTION B: X Appearance + Live Preview */}
        <div>
          <div className="mirage-section-header">
            <span>B · X-Mark Appearance</span>
            <span className="mirage-section-trailing">Live Skin Preview</span>
          </div>
          <div className="mirage-card">
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <canvas
                ref={previewCanvasRef}
                style={{
                  width: 160,
                  height: 90,
                  borderRadius: 10,
                  border: '1px solid var(--border-strong)',
                }}
              />
            </div>

            <RangeRow
              label="Thickness"
              value={xMark.strokeWidth}
              min={1}
              max={16}
              step={0.5}
              suffix=" pt"
              decimals={1}
              onChange={(v) => updateXMark({ strokeWidth: v })}
            />
            <RangeRow
              label="Mark Size"
              value={xMark.markSize}
              min={0.03}
              max={0.25}
              step={0.005}
              suffix=""
              decimals={3}
              onChange={(v) => updateXMark({ markSize: v })}
            />
            <RangeRow
              label="Opacity"
              value={xMark.opacity}
              min={0.1}
              max={1.0}
              step={0.05}
              suffix="%"
              multiplier={100}
              decimals={0}
              onChange={(v) => updateXMark({ opacity: v })}
            />
            <RangeRow
              label="Irregularity"
              value={xMark.irregularity}
              min={0}
              max={1}
              step={0.05}
              suffix="%"
              multiplier={100}
              decimals={0}
              onChange={(v) => updateXMark({ irregularity: v })}
            />
            <RangeRow
              label="Skin Blend"
              value={xMark.blendIntensity}
              min={0}
              max={1}
              step={0.05}
              suffix="%"
              multiplier={100}
              decimals={0}
              onChange={(v) => updateXMark({ blendIntensity: v })}
            />
            <RangeRow
              label="Rotation"
              value={xMark.rotationDegrees}
              min={-45}
              max={45}
              step={1}
              suffix="°"
              decimals={0}
              onChange={(v) => updateXMark({ rotationDegrees: v })}
            />

            <div className="mirage-row" style={{ paddingTop: 4 }}>
              <div className="mirage-swatches">
                {INK_PRESETS.map((preset) => (
                  <button
                    key={preset.hex}
                    type="button"
                    className={`mirage-swatch ${
                      xMark.colorHex.toLowerCase() === preset.hex.toLowerCase()
                        ? 'active'
                        : ''
                    }`}
                    style={{ backgroundColor: preset.hex }}
                    title={preset.name}
                    aria-label={preset.name}
                    onClick={() => updateXMark({ colorHex: preset.hex })}
                  />
                ))}
              </div>
              <span className="mirage-mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {xMark.colorHex}
              </span>
            </div>
          </div>
        </div>

        {/* SECTION C: Routine, Timing & Per-Step Triggers (Steps 1-4) */}
        <div>
          <div className="mirage-section-header">
            <span>C · Routine &amp; Per-Step Triggers</span>
          </div>
          <div className="mirage-card">
            <Step1Editor
              step1={xMark.step1}
              onChange={(next) => updateXMark({ step1: next })}
            />

            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12 }}>
              <StepEditor
                title="Step 2 (Waypoint 1 → 2)"
                step={xMark.step2}
                onChange={(next) => updateXMark({ step2: next })}
              />
            </div>

            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12 }}>
              <StepEditor
                title="Step 3 (Waypoint 2 → 3)"
                step={xMark.step3}
                onChange={(next) => updateXMark({ step3: next })}
              />
            </div>

            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12 }}>
              <Step4Editor
                step4={xMark.step4}
                onChange={(next) => updateXMark({ step4: next })}
              />
            </div>

            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12 }}>
              <div className="mirage-row">
                <div>
                  <div style={{ fontSize: 13 }}>Remote Key</div>
                  <div className="mirage-mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                    {config.remoteKeyCode}
                  </div>
                </div>
                <button
                  type="button"
                  className={`mirage-btn ${learningKey ? 'mirage-btn-highlight' : ''}`}
                  onClick={() => setLearningKey((prev) => !prev)}
                >
                  {learningKey ? 'Press Any Key…' : 'Learn Key'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* SECTION D: Camera & Stealth Settings */}
        <div>
          <div className="mirage-section-header">
            <span>D · Camera &amp; Stealth</span>
          </div>
          <div className="mirage-card">
            <ToggleRow
              label="Launch Directly into Camera"
              checked={config.launchToCamera}
              onToggle={() =>
                onUpdateConfig({ ...config, launchToCamera: !config.launchToCamera })
              }
            />
            <ToggleRow
              label="Show Camera 3×3 Grid"
              checked={config.showCameraGrid}
              onToggle={() =>
                onUpdateConfig({ ...config, showCameraGrid: !config.showCameraGrid })
              }
            />
            <ToggleRow
              label="Remote / Volume Key Trigger"
              checked={config.volumeTriggerEnabled}
              onToggle={() =>
                onUpdateConfig({
                  ...config,
                  volumeTriggerEnabled: !config.volumeTriggerEnabled,
                })
              }
            />

            <div className="mirage-segmented">
              {(['fit', 'fill'] as CanvasContentMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className={config.aspectMode === mode ? 'active' : ''}
                  onClick={() => onUpdateConfig({ ...config, aspectMode: mode })}
                >
                  Aspect: {mode.toUpperCase()}
                </button>
              ))}
            </div>

            <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
              Stealth Exit: <strong>3-finger swipe down</strong> anywhere or{' '}
              <strong>2s bottom-right corner hold</strong> returns to Configure from Home, Camera, or Gallery.
            </div>
          </div>
        </div>

        {/* SECTION E: Performance Test Rehearsal & Health Checks */}
        <div>
          <div className="mirage-section-header">
            <span>E · Rehearsal &amp; Health Checks</span>
            <span className="mirage-section-trailing">
              Step {animationState.currentStepNumber} / 4
            </span>
          </div>
          <div className="mirage-card">
            {imageSrc ? (
              <div className="mirage-canvas-frame" style={{ height: 220 }}>
                <ImageCanvas
                  imageSrc={imageSrc}
                  contentMode={config.aspectMode}
                  xMarkConfig={xMark}
                  animationState={animationState}
                />
              </div>
            ) : (
              <div className="mirage-empty-box" style={{ height: 100 }}>
                Load a target photo above to rehearse Steps 1–4.
              </div>
            )}

            <div className="mirage-btn-row">
              <button
                type="button"
                className="mirage-btn mirage-btn-highlight"
                onClick={() => engine.handleTouchTrigger()}
              >
                Test Touch
              </button>
              <button
                type="button"
                className="mirage-btn"
                onClick={() => engine.handleRemoteTrigger()}
              >
                Test Remote
              </button>
            </div>
            <button
              type="button"
              className="mirage-btn"
              onClick={() => engine.reset()}
            >
              Reset Rehearsal
            </button>

            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 10 }}>
              <HealthRow label="Camera Permission" ok={cameraPermStatus === 'granted'} text={cameraPermStatus} />
              <HealthRow label="Target Photo Loaded" ok={Boolean(imageSrc)} text={imageSrc ? 'Ready' : 'Missing'} />
              <HealthRow
                label="Waypoints (1–3) Set"
                ok={xMark.destinationPositions.length >= 2}
                text={`${xMark.destinationPositions.length + 1} pts`}
              />
              <HealthRow label="Remote Key Configured" ok={Boolean(config.remoteKeyCode)} text={config.remoteKeyCode} />
              <HealthRow label="Offline SW Ready" ok={swReady} text={swReady ? 'Cached' : 'Pending'} />
            </div>
          </div>
        </div>

        {/* ROUTINES & PRESETS */}
        <div>
          <div className="mirage-section-header">
            <span>Routines &amp; Presets</span>
            <span className="mirage-section-trailing">{routines.length} Saved</span>
          </div>
          <div className="mirage-card">
            <form
              onSubmit={(e) => void handleSaveNewRoutine(e)}
              style={{ display: 'flex', gap: 8, alignItems: 'center' }}
            >
              <input
                type="text"
                placeholder="Routine name (e.g. Palm Jump)"
                value={routineName}
                onChange={(e) => setRoutineName(e.target.value)}
                style={{
                  flex: 1,
                  minWidth: 0,
                  padding: '10px 14px',
                  borderRadius: 999,
                  border: '1px solid var(--border-subtle)',
                  background: 'rgba(9, 6, 7, 0.6)',
                  color: 'var(--text-primary)',
                  fontSize: 13,
                  outline: 'none',
                }}
              />
              <button
                type="submit"
                className="mirage-btn mirage-btn-primary"
                style={{ padding: '10px 16px', flexShrink: 0 }}
              >
                Save Routine
              </button>
            </form>

            {routineBanner && (
              <div style={{ fontSize: 12, color: '#6ee7b7' }}>{routineBanner}</div>
            )}

            {routines.length === 0 ? (
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Save your current Steps 1–4 triggers, delays, and X-Mark appearance as a reusable routine preset.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {routines.map((preset) => (
                  <div
                    key={preset.id}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 16,
                      background: 'rgba(9, 6, 7, 0.45)',
                      border: '1px solid var(--border-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    {editingRoutineId === preset.id ? (
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <input
                          type="text"
                          value={editingRoutineName}
                          onChange={(e) => setEditingRoutineName(e.target.value)}
                          autoFocus
                          style={{
                            flex: 1,
                            minWidth: 0,
                            padding: '7px 12px',
                            borderRadius: 999,
                            border: '1px solid var(--border-strong)',
                            background: 'rgba(9, 6, 7, 0.75)',
                            color: 'var(--text-primary)',
                            fontSize: 12,
                            outline: 'none',
                          }}
                        />
                        <button
                          type="button"
                          className="mirage-btn mirage-btn-primary"
                          style={{ padding: '6px 12px', fontSize: 11 }}
                          onClick={() => void handleRenameRoutine(preset)}
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          className="mirage-btn"
                          style={{ padding: '6px 10px', fontSize: 11 }}
                          onClick={() => {
                            setEditingRoutineId(null);
                            setEditingRoutineName('');
                          }}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="mirage-row">
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {preset.name}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                            {preset.xMark.step4.mode} · {preset.xMark.strokeWidth.toFixed(1)}pt · {Math.round(preset.xMark.opacity * 100)}%
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                          <button
                            type="button"
                            className="mirage-btn mirage-btn-highlight"
                            style={{ padding: '6px 12px', fontSize: 11 }}
                            onClick={() => handleLoadRoutine(preset)}
                          >
                            Load
                          </button>
                          <button
                            type="button"
                            className="mirage-btn"
                            style={{ padding: '6px 10px', fontSize: 11 }}
                            onClick={() => {
                              setEditingRoutineId(preset.id);
                              setEditingRoutineName(preset.name);
                            }}
                          >
                            Rename
                          </button>
                          <button
                            type="button"
                            className="mirage-btn"
                            style={{ padding: '6px 10px', fontSize: 11 }}
                            onClick={() => void handleUpdateRoutine(preset)}
                            title="Overwrite preset with current settings"
                          >
                            Update
                          </button>
                          <button
                            type="button"
                            className="mirage-btn mirage-btn-danger"
                            style={{ padding: '6px 10px', fontSize: 11 }}
                            onClick={() => void handleDeleteRoutine(preset)}
                          >
                            Del
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {licenseResult && (
          <div>
            <div className="mirage-section-header">
              <span>F · Account &amp; License</span>
              <span className="mirage-section-trailing">
                {licenseResult.offlineGrace ? 'Offline Grace' : 'Verified'}
              </span>
            </div>
            <div className="mirage-card">
              <div className="mirage-row" style={{ fontSize: 12 }}>
                <span style={{ color: 'var(--text-secondary)' }}>Account</span>
                <span className="mirage-mono">{userEmail ?? 'Local'}</span>
              </div>
              <div className="mirage-row" style={{ fontSize: 12 }}>
                <span style={{ color: 'var(--text-secondary)' }}>Plan</span>
                <span className="mirage-mono">{licenseResult.licenseType ?? 'active'}</span>
              </div>
              <div className="mirage-row" style={{ fontSize: 12 }}>
                <span style={{ color: 'var(--text-secondary)' }}>Expires</span>
                <span className="mirage-mono">
                  {licenseResult.expiresAt
                    ? new Date(licenseResult.expiresAt).toLocaleDateString()
                    : 'Lifetime'}
                </span>
              </div>
              <div className="mirage-row" style={{ fontSize: 12 }}>
                <span style={{ color: 'var(--text-secondary)' }}>Devices</span>
                <span className="mirage-mono">
                  {licenseResult.activeDevices ?? 1} / {licenseResult.maxDevices ?? 2}
                </span>
              </div>
              {licenseResult.role === 'admin' && onOpenAdmin && (
                <button
                  type="button"
                  className="mirage-btn mirage-btn-primary"
                  onClick={onOpenAdmin}
                >
                  Open Admin Dashboard
                </button>
              )}
              {onSignOut && (
                <button type="button" className="mirage-btn" onClick={onSignOut}>
                  Sign Out
                </button>
              )}
            </div>
          </div>
        )}

        <div>
          <div className="mirage-section-header">
            <span>G · About</span>
          </div>
          <div className="mirage-card">
            <div className="mirage-row" style={{ fontSize: 12 }}>
              <span style={{ color: 'var(--text-secondary)' }}>Application</span>
              <span className="mirage-mono">Digital Double X</span>
            </div>
            <div className="mirage-row" style={{ fontSize: 12 }}>
              <span style={{ color: 'var(--text-secondary)' }}>Version</span>
              <span className="mirage-mono">1.0.0</span>
            </div>
            <div className="mirage-row" style={{ fontSize: 12 }}>
              <span style={{ color: 'var(--text-secondary)' }}>Created By</span>
              <span className="mirage-mono">Praveen Kanwar</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          className="mirage-btn mirage-btn-solid-danger"
          onClick={onResetAll}
        >
          Reset Configuration &amp; Photos
        </button>
      </div>

      <CameraModal
        isOpen={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(blob, w, h) => {
          onSavePhotoBlob(blob, w, h);
          setCameraOpen(false);
        }}
        showGrid={config.showCameraGrid}
        onToggleGrid={() =>
          onUpdateConfig({ ...config, showCameraGrid: !config.showCameraGrid })
        }
        lastPhotoSrc={imageSrc}
      />
    </div>
  );
};

const DELAY_PRESETS = [0, 1, 2, 5, 10];

const DelayChips: React.FC<{
  value: number;
  onChange: (next: number) => void;
}> = ({ value, onChange }) => (
  <div className="mirage-delay-chips">
    {DELAY_PRESETS.map((sec) => (
      <button
        key={sec}
        type="button"
        className={`mirage-delay-chip ${Math.abs(value - sec) < 0.05 ? 'active' : ''}`}
        onClick={() => onChange(sec)}
      >
        {sec}s
      </button>
    ))}
  </div>
);

const Step1Editor: React.FC<{
  step1: Step1Config;
  onChange: (next: Step1Config) => void;
}> = ({ step1, onChange }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
    <div style={{ fontSize: 13, fontWeight: 600 }}>Step 1 (Appear at Waypoint 1)</div>
    <div className="mirage-segmented mirage-segmented-3">
      {(['autoDelay', 'touch', 'remote'] as StepTriggerType[]).map((trig) => (
        <button
          key={trig}
          type="button"
          className={step1.trigger === trig ? 'active' : ''}
          onClick={() => onChange({ ...step1, trigger: trig })}
        >
          {trig === 'autoDelay' ? 'Auto' : trig === 'touch' ? 'Touch' : 'Remote'}
        </button>
      ))}
    </div>

    <RangeRow
      label="Step 1 Delay"
      value={step1.delaySeconds}
      min={0}
      max={10}
      step={0.5}
      suffix="s"
      decimals={1}
      onChange={(v) => onChange({ ...step1, delaySeconds: v })}
    />
    <DelayChips
      value={step1.delaySeconds}
      onChange={(v) => onChange({ ...step1, delaySeconds: v })}
    />

    <RangeRow
      label="Appear Speed"
      value={step1.speedSeconds}
      min={0.1}
      max={3.0}
      step={0.05}
      suffix="s"
      decimals={2}
      onChange={(v) => onChange({ ...step1, speedSeconds: v })}
    />
  </div>
);

const StepEditor: React.FC<{
  title: string;
  step: StepConfig;
  onChange: (next: StepConfig) => void;
}> = ({ title, step, onChange }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
    <div style={{ fontSize: 13, fontWeight: 600 }}>{title}</div>
    <div className="mirage-segmented mirage-segmented-3">
      {(['autoDelay', 'touch', 'remote'] as StepTriggerType[]).map((trig) => (
        <button
          key={trig}
          type="button"
          className={step.trigger === trig ? 'active' : ''}
          onClick={() => onChange({ ...step, trigger: trig })}
        >
          {trig === 'autoDelay' ? 'Auto' : trig === 'touch' ? 'Touch' : 'Remote'}
        </button>
      ))}
    </div>

    <RangeRow
      label="Step Delay"
      value={step.delaySeconds}
      min={0}
      max={10}
      step={0.5}
      suffix="s"
      decimals={1}
      onChange={(v) => onChange({ ...step, delaySeconds: v })}
    />
    <DelayChips
      value={step.delaySeconds}
      onChange={(v) => onChange({ ...step, delaySeconds: v })}
    />

    <RangeRow
      label="Speed Duration"
      value={step.speedSeconds}
      min={0.2}
      max={4.0}
      step={0.1}
      suffix="s"
      decimals={1}
      onChange={(v) => onChange({ ...step, speedSeconds: v })}
    />

    <div className="mirage-segmented">
      {(['move', 'jump'] as TransitionStyle[]).map((style) => (
        <button
          key={style}
          type="button"
          className={step.transitionStyle === style ? 'active' : ''}
          onClick={() => onChange({ ...step, transitionStyle: style })}
        >
          {style === 'move' ? 'Smooth Move' : 'Instant Jump'}
        </button>
      ))}
    </div>
  </div>
);

const Step4Editor: React.FC<{
  step4: Step4Config;
  onChange: (next: Step4Config) => void;
}> = ({ step4, onChange }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
    <div style={{ fontSize: 13, fontWeight: 600 }}>Step 4 (Final Reveal / Vanish)</div>
    <div className="mirage-segmented mirage-segmented-3">
      {(['autoDelay', 'touch', 'remote'] as StepTriggerType[]).map((trig) => (
        <button
          key={trig}
          type="button"
          className={step4.trigger === trig ? 'active' : ''}
          onClick={() => onChange({ ...step4, trigger: trig })}
        >
          {trig === 'autoDelay' ? 'Auto' : trig === 'touch' ? 'Touch' : 'Remote'}
        </button>
      ))}
    </div>

    <RangeRow
      label="Step Delay"
      value={step4.delaySeconds}
      min={0}
      max={10}
      step={0.5}
      suffix="s"
      decimals={1}
      onChange={(v) => onChange({ ...step4, delaySeconds: v })}
    />
    <DelayChips
      value={step4.delaySeconds}
      onChange={(v) => onChange({ ...step4, delaySeconds: v })}
    />

    <RangeRow
      label="Fade Duration"
      value={step4.fadeDuration}
      min={1}
      max={10}
      step={0.5}
      suffix="s"
      decimals={1}
      onChange={(v) => onChange({ ...step4, fadeDuration: v })}
    />

    <div className="mirage-segmented">
      {(['shrinkVanish', 'cornerErase', 'fadeOut', 'fadeIn'] as Step4Mode[]).map((mode) => (
        <button
          key={mode}
          type="button"
          className={step4.mode === mode ? 'active' : ''}
          onClick={() => onChange({ ...step4, mode })}
        >
          {mode === 'shrinkVanish'
            ? 'Dot Vanish'
            : mode === 'cornerErase'
            ? 'Corner Erase'
            : mode === 'fadeOut'
            ? 'Fade Out'
            : 'Fade In'}
        </button>
      ))}
    </div>
  </div>
);

const HealthRow: React.FC<{ label: string; ok: boolean; text: string }> = ({
  label,
  ok,
  text,
}) => (
  <div className="mirage-health-row">
    <span style={{ color: 'var(--text-secondary)' }}>{label}</span>
    <span className={ok ? 'mirage-badge-ok' : 'mirage-badge-warn'}>{text}</span>
  </div>
);

const ToggleRow: React.FC<{
  label: string;
  checked: boolean;
  onToggle: () => void;
}> = ({ label, checked, onToggle }) => (
  <div className="mirage-toggle-row">
    <span>{label}</span>
    <button
      type="button"
      className={`mirage-switch ${checked ? 'on' : ''}`}
      onClick={onToggle}
      aria-pressed={checked}
      aria-label={label}
    >
      <span className="mirage-switch-thumb" />
    </button>
  </div>
);

const RangeRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix: string;
  multiplier?: number;
  decimals: number;
  onChange: (value: number) => void;
}> = ({
  label,
  value,
  min,
  max,
  step,
  suffix,
  multiplier = 1,
  decimals,
  onChange,
}) => (
  <div className="mirage-slider-group">
    <div className="mirage-slider-label">
      <span>{label}</span>
      <span className="mirage-mono">
        {(value * multiplier).toFixed(decimals)}
        {suffix}
      </span>
    </div>
    <input
      type="range"
      className="mirage-slider"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
    />
  </div>
);
