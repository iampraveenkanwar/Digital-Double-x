import React, { useRef, useState } from 'react';
import {
  CanvasContentMode,
  NormalizedPoint,
  PerformanceGestureType,
  RoutineConfig,
  TransitionStyle,
  TriggerMode,
  XMarkConfig,
} from '../types/mirage';
import { CameraModal } from './CameraModal';
import { ImageCanvas } from './ImageCanvas';

interface ConfigurationModeProps {
  imageSrc: string | null;
  config: RoutineConfig;
  onUpdateConfig: (next: RoutineConfig) => void;
  onSavePhotoBlob: (blob: Blob | null) => void;
  onResetAll: () => void;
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
  config,
  onUpdateConfig,
  onSavePhotoBlob,
  onResetAll,
}) => {
  const [cameraOpen, setCameraOpen] = useState(false);
  const [tapMode, setTapMode] = useState<'origin' | 'destination'>('origin');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const { xMark } = config;

  const updateXMark = (patch: Partial<XMarkConfig>) => {
    onUpdateConfig({
      ...config,
      xMark: { ...xMark, ...patch },
    });
  };

  const handleCanvasTap = (point: NormalizedPoint) => {
    if (tapMode === 'origin') {
      updateXMark({ initialPosition: point });
    } else {
      updateXMark({
        destinationPositions: [...xMark.destinationPositions, point],
      });
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    onSavePhotoBlob(file);
    e.target.value = '';
  };

  return (
    <div className="mirage-scroll">
      <div className="mirage-container">
        <div className="mirage-header">
          <div>
            <div className="mirage-kicker">Project Mirage</div>
            <h1 className="mirage-title">Configure Routine</h1>
          </div>
        </div>

        {/* Target Photograph */}
        <div>
          <div className="mirage-section-header">
            <span>Target Photograph</span>
            <span className="mirage-section-trailing">
              {imageSrc ? 'Ready' : 'No Image'}
            </span>
          </div>
          <div className="mirage-card">
            {imageSrc ? (
              <div className="mirage-canvas-frame">
                <ImageCanvas
                  imageSrc={imageSrc}
                  contentMode={config.aspectMode}
                  xMarkConfig={xMark}
                  showWaypoints
                  onTapNormalized={handleCanvasTap}
                />
              </div>
            ) : (
              <div className="mirage-empty-box">
                <div>Capture or import a spectator&apos;s palm photograph.</div>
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
                Photo Library
              </button>
            </div>

            {imageSrc && (
              <button
                type="button"
                className="mirage-btn mirage-btn-danger"
                onClick={() => onSavePhotoBlob(null)}
              >
                Clear Photograph
              </button>
            )}
          </div>
        </div>

        {/* Tap Placement */}
        {imageSrc && (
          <div>
            <div className="mirage-section-header">
              <span>Tap Placement</span>
              <span className="mirage-section-trailing">
                {xMark.destinationPositions.length} Waypoints
              </span>
            </div>
            <div className="mirage-card">
              <div className="mirage-segmented">
                <button
                  type="button"
                  className={tapMode === 'origin' ? 'active' : ''}
                  onClick={() => setTapMode('origin')}
                >
                  Set Origin
                </button>
                <button
                  type="button"
                  className={tapMode === 'destination' ? 'active' : ''}
                  onClick={() => setTapMode('destination')}
                >
                  Add Waypoint
                </button>
              </div>
              <div className="mirage-row">
                <span className="mirage-mono" style={{ fontSize: 11 }}>
                  Origin: ({xMark.initialPosition.x.toFixed(2)}, {xMark.initialPosition.y.toFixed(2)})
                </span>
                {xMark.destinationPositions.length > 0 && (
                  <button
                    type="button"
                    className="mirage-btn mirage-btn-danger"
                    style={{ padding: '6px 10px', fontSize: 11 }}
                    onClick={() => updateXMark({ destinationPositions: [] })}
                  >
                    Clear Waypoints
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Transition & Trigger Mode */}
        <div>
          <div className="mirage-section-header">
            <span>Transition &amp; Trigger Mode</span>
          </div>
          <div className="mirage-card">
            <div className="mirage-segmented">
              {(['move', 'jump'] as TransitionStyle[]).map((style) => (
                <button
                  key={style}
                  type="button"
                  className={xMark.transitionStyle === style ? 'active' : ''}
                  onClick={() => updateXMark({ transitionStyle: style })}
                >
                  {style === 'move' ? 'Move (Slide)' : 'Jump (Snap)'}
                </button>
              ))}
            </div>

            <div className="mirage-segmented mirage-segmented-3">
              {(['hybrid', 'autoDelay', 'manualStep'] as TriggerMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className={xMark.triggerMode === mode ? 'active' : ''}
                  onClick={() => updateXMark({ triggerMode: mode })}
                >
                  {mode === 'hybrid' ? 'Hybrid' : mode === 'autoDelay' ? 'Auto Delay' : 'Manual Step'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* X-Mark Styling */}
        <div>
          <div className="mirage-section-header">
            <span>X-Mark Appearance</span>
          </div>
          <div className="mirage-card">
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

        {/* Routine Timing */}
        <div>
          <div className="mirage-section-header">
            <span>Routine Timing</span>
          </div>
          <div className="mirage-card">
            <RangeRow
              label="Appear Duration"
              value={xMark.appearDuration}
              min={0.1}
              max={2.0}
              step={0.05}
              suffix="s"
              decimals={2}
              onChange={(v) => updateXMark({ appearDuration: v })}
            />
            <RangeRow
              label="Move Delay"
              value={xMark.moveDelay}
              min={0}
              max={3.0}
              step={0.05}
              suffix="s"
              decimals={2}
              onChange={(v) => updateXMark({ moveDelay: v })}
            />
            <RangeRow
              label="Move Duration"
              value={xMark.moveDuration}
              min={0.2}
              max={4.0}
              step={0.05}
              suffix="s"
              decimals={2}
              onChange={(v) => updateXMark({ moveDuration: v })}
            />
            <RangeRow
              label="Vanish Duration"
              value={xMark.vanishDuration}
              min={0.1}
              max={2.0}
              step={0.05}
              suffix="s"
              decimals={2}
              onChange={(v) => updateXMark({ vanishDuration: v })}
            />
          </div>
        </div>

        {/* Camera & Stealth Settings */}
        <div>
          <div className="mirage-section-header">
            <span>Camera &amp; Performance Stealth</span>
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
              label="Volume / Remote Trigger"
              checked={config.volumeTriggerEnabled}
              onToggle={() =>
                onUpdateConfig({
                  ...config,
                  volumeTriggerEnabled: !config.volumeTriggerEnabled,
                })
              }
            />

            <div className="mirage-segmented">
              {(['cornerLongPress', 'tripleTap'] as PerformanceGestureType[]).map(
                (gesture) => (
                  <button
                    key={gesture}
                    type="button"
                    className={config.performanceGesture === gesture ? 'active' : ''}
                    onClick={() =>
                      onUpdateConfig({ ...config, performanceGesture: gesture })
                    }
                  >
                    {gesture === 'cornerLongPress' ? 'Corner Hold' : 'Triple Tap'}
                  </button>
                )
              )}
            </div>

            {config.performanceGesture === 'cornerLongPress' && (
              <RangeRow
                label="Hold Duration"
                value={config.longPressDuration}
                min={0.4}
                max={2.0}
                step={0.1}
                suffix="s"
                decimals={1}
                onChange={(v) =>
                  onUpdateConfig({ ...config, longPressDuration: v })
                }
              />
            )}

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
          </div>
        </div>

        <button
          type="button"
          className="mirage-btn mirage-btn-solid-danger"
          onClick={onResetAll}
        >
          Reset Configuration &amp; Photo
        </button>
      </div>

      <CameraModal
        isOpen={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(blob) => onSavePhotoBlob(blob)}
        showGrid={config.showCameraGrid}
        onToggleGrid={() =>
          onUpdateConfig({ ...config, showCameraGrid: !config.showCameraGrid })
        }
        lastPhotoSrc={imageSrc}
      />
    </div>
  );
};

interface ToggleRowProps {
  label: string;
  checked: boolean;
  onToggle: () => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({ label, checked, onToggle }) => (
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

interface RangeRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix: string;
  multiplier?: number;
  decimals: number;
  onChange: (value: number) => void;
}

const RangeRow: React.FC<RangeRowProps> = ({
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
