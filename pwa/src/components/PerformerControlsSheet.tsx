import React, { useState } from 'react';
import { AnimationEngine, AnimationStateSnapshot } from '../engine/animationEngine';
import {
  NormalizedPoint,
  RoutineConfig,
  TransitionStyle,
  TriggerMode,
  XMarkConfig,
} from '../types/mirage';
import { ImageCanvas } from './ImageCanvas';

interface PerformerControlsSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onExitPerformanceMode: () => void;
  engine: AnimationEngine;
  animationState: AnimationStateSnapshot;
  config: RoutineConfig;
  onUpdateConfig: (next: RoutineConfig) => void;
  onUpdateXMark: (next: XMarkConfig) => void;
  imageSrc: string | null;
}

export const PerformerControlsSheet: React.FC<PerformerControlsSheetProps> = ({
  isOpen,
  onClose,
  onExitPerformanceMode,
  engine,
  animationState,
  config,
  onUpdateConfig,
  onUpdateXMark,
  imageSrc,
}) => {
  const [placementMode, setPlacementMode] = useState<'origin' | 'destination'>('origin');

  if (!isOpen) return null;

  const { xMark } = config;

  const stageLabel = (): string => {
    const s = animationState.stage;
    switch (s.type) {
      case 'hidden':
        return 'Hidden';
      case 'appearing':
        return 'Appearing';
      case 'atOrigin':
        return 'At Origin';
      case 'moving':
        return `Moving (Waypoint ${s.waypointIndex + 1})`;
      case 'atDestination':
        return 'At Destination';
      case 'vanishing':
        return 'Vanishing';
      case 'vanished':
        return 'Vanished';
    }
  };

  const handleTap = (point: NormalizedPoint) => {
    if (placementMode === 'origin') {
      onUpdateXMark({ ...xMark, initialPosition: point });
    } else {
      onUpdateXMark({
        ...xMark,
        destinationPositions: [...xMark.destinationPositions, point],
      });
    }
  };

  return (
    <div className="mirage-backdrop" onClick={onClose}>
      <div
        className="mirage-sheet"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Performer Controls"
      >
        <div className="mirage-sheet-header">
          <div>
            <div className="mirage-kicker">Performer Controls</div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
              State: <span className="mirage-mono">{stageLabel()}</span>
            </div>
          </div>
          <button type="button" className="mirage-btn mirage-btn-highlight" onClick={onClose}>
            Done
          </button>
        </div>

        <div className="mirage-sheet-body">
          {/* Live Triggers */}
          <div>
            <div className="mirage-section-header">
              <span>Live Triggers</span>
              <span className="mirage-section-trailing">
                {xMark.destinationPositions.length} waypoints
              </span>
            </div>
            <div className="mirage-card">
              <button
                type="button"
                className="mirage-btn mirage-btn-highlight"
                onClick={() => engine.stepForward()}
              >
                Step Forward ({xMark.triggerMode === 'manualStep' ? 'Manual' : xMark.triggerMode === 'autoDelay' ? 'Auto' : 'Hybrid'})
              </button>

              <div className="mirage-btn-row">
                <button
                  type="button"
                  className="mirage-btn"
                  onClick={() => engine.appear()}
                >
                  Appear
                </button>
                <button
                  type="button"
                  className="mirage-btn"
                  onClick={() => engine.moveNext()}
                >
                  Move Next
                </button>
                <button
                  type="button"
                  className="mirage-btn"
                  onClick={() => engine.vanish()}
                >
                  Vanish
                </button>
                <button
                  type="button"
                  className="mirage-btn"
                  onClick={() => engine.reappear()}
                >
                  Reappear
                </button>
              </div>
              <div className="mirage-btn-row">
                <button
                  type="button"
                  className="mirage-btn mirage-btn-primary"
                  onClick={() => engine.replay(true)}
                >
                  Replay Routine
                </button>
                <button
                  type="button"
                  className="mirage-btn"
                  onClick={() => engine.reset()}
                >
                  Reset
                </button>
              </div>
            </div>
          </div>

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
                    onClick={() => onUpdateXMark({ ...xMark, transitionStyle: style })}
                  >
                    {style === 'move' ? 'Smooth Move' : 'Instant Jump'}
                  </button>
                ))}
              </div>

              <div className="mirage-segmented mirage-segmented-3">
                {(['hybrid', 'autoDelay', 'manualStep'] as TriggerMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    className={xMark.triggerMode === mode ? 'active' : ''}
                    onClick={() => onUpdateXMark({ ...xMark, triggerMode: mode })}
                  >
                    {mode === 'hybrid' ? 'Hybrid' : mode === 'autoDelay' ? 'Auto Delay' : 'Manual'}
                  </button>
                ))}
              </div>

              <div className="mirage-toggle-row">
                <span>Volume / Remote Trigger</span>
                <button
                  type="button"
                  className={`mirage-switch ${config.volumeTriggerEnabled ? 'on' : ''}`}
                  onClick={() =>
                    onUpdateConfig({
                      ...config,
                      volumeTriggerEnabled: !config.volumeTriggerEnabled,
                    })
                  }
                  aria-pressed={config.volumeTriggerEnabled}
                  aria-label="Toggle Volume or Remote Trigger"
                >
                  <span className="mirage-switch-thumb" />
                </button>
              </div>
            </div>
          </div>

          {/* Tap-to-place */}
          <div>
            <div className="mirage-section-header">
              <span>Positioning</span>
              <span className="mirage-section-trailing">Tap Photo</span>
            </div>
            <div className="mirage-card">
              <div className="mirage-segmented">
                <button
                  type="button"
                  className={placementMode === 'origin' ? 'active' : ''}
                  onClick={() => setPlacementMode('origin')}
                >
                  Origin
                </button>
                <button
                  type="button"
                  className={placementMode === 'destination' ? 'active' : ''}
                  onClick={() => setPlacementMode('destination')}
                >
                  Add Waypoint
                </button>
              </div>

              {imageSrc ? (
                <div className="mirage-canvas-frame" style={{ height: 200 }}>
                  <ImageCanvas
                    imageSrc={imageSrc}
                    contentMode={config.aspectMode}
                    xMarkConfig={xMark}
                    showWaypoints
                    onTapNormalized={handleTap}
                  />
                </div>
              ) : (
                <div className="mirage-empty-box" style={{ height: 100 }}>
                  No target photo loaded.
                </div>
              )}

              <div className="mirage-row">
                <span className="mirage-mono" style={{ fontSize: 11 }}>
                  Origin: ({xMark.initialPosition.x.toFixed(2)}, {xMark.initialPosition.y.toFixed(2)})
                </span>
                {xMark.destinationPositions.length > 0 && (
                  <button
                    type="button"
                    className="mirage-btn mirage-btn-danger"
                    style={{ padding: '6px 10px', fontSize: 11 }}
                    onClick={() => onUpdateXMark({ ...xMark, destinationPositions: [] })}
                  >
                    Clear Waypoints
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Timing & Appearance Quick Tune */}
          <div>
            <div className="mirage-section-header">
              <span>Timing &amp; Appearance</span>
            </div>
            <div className="mirage-card">
              <SliderControl
                label="Appear"
                value={xMark.appearDuration}
                min={0.1}
                max={2.0}
                step={0.05}
                unit="s"
                onChange={(v) => onUpdateXMark({ ...xMark, appearDuration: v })}
              />
              <SliderControl
                label="Move Delay"
                value={xMark.moveDelay}
                min={0.0}
                max={3.0}
                step={0.05}
                unit="s"
                onChange={(v) => onUpdateXMark({ ...xMark, moveDelay: v })}
              />
              <SliderControl
                label="Move Duration"
                value={xMark.moveDuration}
                min={0.2}
                max={4.0}
                step={0.05}
                unit="s"
                onChange={(v) => onUpdateXMark({ ...xMark, moveDuration: v })}
              />
              <SliderControl
                label="Vanish"
                value={xMark.vanishDuration}
                min={0.1}
                max={2.0}
                step={0.05}
                unit="s"
                onChange={(v) => onUpdateXMark({ ...xMark, vanishDuration: v })}
              />
              <SliderControl
                label="Opacity"
                value={xMark.opacity}
                min={0.1}
                max={1.0}
                step={0.05}
                unit="%"
                multiplier={100}
                onChange={(v) => onUpdateXMark({ ...xMark, opacity: v })}
              />
              <SliderControl
                label="Mark Size"
                value={xMark.markSize}
                min={0.03}
                max={0.25}
                step={0.005}
                unit=""
                decimals={3}
                onChange={(v) => onUpdateXMark({ ...xMark, markSize: v })}
              />
            </div>
          </div>

          <button
            type="button"
            className="mirage-btn mirage-btn-solid-danger"
            onClick={() => {
              onClose();
              onExitPerformanceMode();
            }}
          >
            Exit Performance Mode
          </button>
        </div>
      </div>
    </div>
  );
};

interface SliderControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  multiplier?: number;
  decimals?: number;
  onChange: (value: number) => void;
}

const SliderControl: React.FC<SliderControlProps> = ({
  label,
  value,
  min,
  max,
  step,
  unit,
  multiplier = 1,
  decimals = 2,
  onChange,
}) => (
  <div className="mirage-slider-group">
    <div className="mirage-slider-label">
      <span>{label}</span>
      <span className="mirage-mono">
        {(value * multiplier).toFixed(multiplier === 100 ? 0 : decimals)}
        {unit}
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
