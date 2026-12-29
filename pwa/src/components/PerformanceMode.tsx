import React, { useEffect, useRef, useState } from 'react';
import { AnimationEngine, AnimationStateSnapshot } from '../engine/animationEngine';
import { releaseWakeLock, requestWakeLock } from '../services/cameraService';
import { RoutineConfig, XMarkConfig } from '../types/mirage';
import { ImageCanvas } from './ImageCanvas';
import { PerformerControlsSheet } from './PerformerControlsSheet';

interface PerformanceModeProps {
  imageSrc: string | null;
  config: RoutineConfig;
  engine: AnimationEngine;
  animationState: AnimationStateSnapshot;
  onUpdateConfig: (next: RoutineConfig) => void;
  onUpdateXMark: (next: XMarkConfig) => void;
  onExit: () => void;
}

const REMOTE_TRIGGER_KEYS = new Set([
  'VolumeUp',
  'AudioVolumeUp',
  'ArrowUp',
  'Enter',
  ' ',
  'Space',
]);

export const PerformanceMode: React.FC<PerformanceModeProps> = ({
  imageSrc,
  config,
  engine,
  animationState,
  onUpdateConfig,
  onUpdateXMark,
  onExit,
}) => {
  const [controlsOpen, setControlsOpen] = useState(false);
  const longPressTimerRef = useRef<number | null>(null);
  const tapTimestampsRef = useRef<number[]>([]);

  // Keep screen awake during Performance Mode
  useEffect(() => {
    let sentinel: WakeLockSentinel | null = null;
    let mounted = true;

    const acquire = async () => {
      sentinel = await requestWakeLock();
      if (!mounted && sentinel) {
        await releaseWakeLock(sentinel);
      }
    };

    void acquire();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void acquire();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      mounted = false;
      document.removeEventListener('visibilitychange', handleVisibility);
      void releaseWakeLock(sentinel);
    };
  }, []);

  // Volume / Bluetooth HID remote trigger listener
  useEffect(() => {
    if (!config.volumeTriggerEnabled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (controlsOpen) return;
      if (REMOTE_TRIGGER_KEYS.has(event.key) || REMOTE_TRIGGER_KEYS.has(event.code)) {
        event.preventDefault();
        engine.stepForward();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [config.volumeTriggerEnabled, controlsOpen, engine]);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleCornerPointerDown = () => {
    clearLongPress();
    const delayMs = Math.max(300, config.longPressDuration * 1000);
    longPressTimerRef.current = window.setTimeout(() => {
      setControlsOpen(true);
      longPressTimerRef.current = null;
    }, delayMs);
  };

  const handleTripleTap = () => {
    const now = Date.now();
    const recent = tapTimestampsRef.current.filter((t) => now - t < 650);
    recent.push(now);
    tapTimestampsRef.current = recent;

    if (recent.length >= 3) {
      tapTimestampsRef.current = [];
      setControlsOpen(true);
    }
  };

  return (
    <div className="mirage-performance">
      {imageSrc ? (
        <ImageCanvas
          imageSrc={imageSrc}
          contentMode={config.aspectMode}
          xMarkConfig={config.xMark}
          animationState={animationState}
        />
      ) : (
        <div
          className="mirage-empty-box"
          style={{ height: '100%', background: '#000000', borderRadius: 0 }}
        >
          <div style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
            No Target Photograph
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {config.performanceGesture === 'cornerLongPress'
              ? 'Hold bottom-right corner to open Performer Controls.'
              : 'Triple-tap anywhere to open Performer Controls.'}
          </div>
        </div>
      )}

      {config.performanceGesture === 'cornerLongPress' ? (
        <div
          className="mirage-stealth-corner"
          onPointerDown={handleCornerPointerDown}
          onPointerUp={clearLongPress}
          onPointerCancel={clearLongPress}
          onPointerLeave={clearLongPress}
          aria-hidden="true"
        />
      ) : (
        <div
          className="mirage-stealth-full"
          onClick={handleTripleTap}
          aria-hidden="true"
        />
      )}

      <PerformerControlsSheet
        isOpen={controlsOpen}
        onClose={() => setControlsOpen(false)}
        onExitPerformanceMode={onExit}
        engine={engine}
        animationState={animationState}
        config={config}
        onUpdateConfig={onUpdateConfig}
        onUpdateXMark={onUpdateXMark}
        imageSrc={imageSrc}
      />
    </div>
  );
};
