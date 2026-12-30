import React, { useEffect, useRef, useState } from 'react';
import { AnimationEngine, AnimationStateSnapshot } from '../engine/animationEngine';
import { useStealthExit } from '../hooks/useStealthExit';
import { releaseWakeLock, requestWakeLock } from '../services/cameraService';
import { GalleryPhoto, RoutineConfig } from '../types/mirage';
import { ImageCanvas } from './ImageCanvas';

interface GalleryViewerProps {
  photos: GalleryPhoto[];
  activeIndex: number;
  onSelectIndex: (index: number) => void;
  onDeletePhoto: (id: string) => void;
  onBackToCamera: () => void;
  onOpenConfigure: () => void;
  config: RoutineConfig;
  engine: AnimationEngine;
  animationState: AnimationStateSnapshot;
}

export const GalleryViewer: React.FC<GalleryViewerProps> = ({
  photos,
  activeIndex,
  onSelectIndex,
  onDeletePhoto,
  onBackToCamera,
  onOpenConfigure,
  config,
  engine,
  animationState,
}) => {
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dismissOffsetY, setDismissOffsetY] = useState(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const lastTapTimeRef = useRef<number>(0);
  const tapTimerRef = useRef<number | null>(null);
  const gestureRef = useRef<{
    mode: 'none' | 'pan' | 'pinch' | 'swipe';
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
    startScale: number;
    startPinchDist: number;
    moved: boolean;
  }>({
    mode: 'none',
    startX: 0,
    startY: 0,
    startPanX: 0,
    startPanY: 0,
    startScale: 1,
    startPinchDist: 0,
    moved: false,
  });

  const stealth = useStealthExit(onOpenConfigure, 2000);
  const activePhoto = photos[activeIndex] ?? null;

  // Keep screen awake in GalleryViewer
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

    return () => {
      mounted = false;
      void releaseWakeLock(sentinel);
    };
  }, []);

  // Reset zoom/pan when switching photos
  useEffect(() => {
    setScale(1);
    setPan({ x: 0, y: 0 });
    setDismissOffsetY(0);
  }, [activeIndex]);

  // Remote key listener (Bluetooth shutter / keyboard)
  useEffect(() => {
    if (!config.volumeTriggerEnabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const targetKey = config.remoteKeyCode || 'AudioVolumeUp';
      if (
        e.key === targetKey ||
        e.code === targetKey ||
        e.key === 'AudioVolumeUp' ||
        e.key === 'VolumeUp' ||
        e.key === 'ArrowUp' ||
        e.key === 'Enter' ||
        e.key === ' '
      ) {
        e.preventDefault();
        engine.handleRemoteTrigger();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [config.volumeTriggerEnabled, config.remoteKeyCode, engine]);

  const pinchDistance = (t1: React.Touch, t2: React.Touch): number =>
    Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

  const handleTouchStart = (e: React.TouchEvent) => {
    stealth.onTouchStart(e);
    if (e.touches.length >= 3) {
      gestureRef.current.mode = 'none';
      return;
    }

    if (e.touches.length === 2) {
      const dist = pinchDistance(e.touches[0], e.touches[1]);
      gestureRef.current = {
        ...gestureRef.current,
        mode: 'pinch',
        startScale: scale,
        startPinchDist: dist,
        moved: true,
      };
      return;
    }

    if (e.touches.length === 1) {
      const t = e.touches[0];
      gestureRef.current = {
        mode: scale > 1.02 ? 'pan' : 'swipe',
        startX: t.clientX,
        startY: t.clientY,
        startPanX: pan.x,
        startPanY: pan.y,
        startScale: scale,
        startPinchDist: 0,
        moved: false,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    stealth.onTouchMove(e);
    if (e.touches.length >= 3) return;

    const g = gestureRef.current;

    if (g.mode === 'pinch' && e.touches.length === 2) {
      const dist = pinchDistance(e.touches[0], e.touches[1]);
      if (g.startPinchDist > 0) {
        const nextScale = Math.min(4, Math.max(1, g.startScale * (dist / g.startPinchDist)));
        setScale(nextScale);
        if (nextScale <= 1.02) {
          setPan({ x: 0, y: 0 });
        }
      }
      g.moved = true;
      return;
    }

    if (e.touches.length === 1) {
      const t = e.touches[0];
      const dx = t.clientX - g.startX;
      const dy = t.clientY - g.startY;
      if (Math.hypot(dx, dy) > 8) {
        g.moved = true;
      }

      if (g.mode === 'pan') {
        setPan({ x: g.startPanX + dx, y: g.startPanY + dy });
      } else if (g.mode === 'swipe' && dy > 24 && Math.abs(dy) > Math.abs(dx)) {
        setDismissOffsetY(dy);
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    stealth.onTouchEnd();
    const g = gestureRef.current;

    if (g.mode === 'swipe' && g.moved && e.changedTouches.length === 1) {
      const t = e.changedTouches[0];
      const dx = t.clientX - g.startX;
      const dy = t.clientY - g.startY;

      // Swipe down to close back to Camera
      if (dy > 110 && Math.abs(dy) > Math.abs(dx)) {
        setDismissOffsetY(0);
        onBackToCamera();
        return;
      }
      setDismissOffsetY(0);

      // Horizontal swipe between photos
      if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0 && activeIndex < photos.length - 1) {
          onSelectIndex(activeIndex + 1);
        } else if (dx > 0 && activeIndex > 0) {
          onSelectIndex(activeIndex - 1);
        }
        return;
      }
    }

    // Single tap vs Double tap
    if (!g.moved && e.changedTouches.length === 1) {
      const now = Date.now();
      if (now - lastTapTimeRef.current < 260) {
        // Double-tap zoom toggle
        if (tapTimerRef.current !== null) {
          window.clearTimeout(tapTimerRef.current);
          tapTimerRef.current = null;
        }
        lastTapTimeRef.current = 0;
        if (scale > 1.05) {
          setScale(1);
          setPan({ x: 0, y: 0 });
        } else {
          setScale(2.2);
        }
      } else {
        lastTapTimeRef.current = now;
        tapTimerRef.current = window.setTimeout(() => {
          tapTimerRef.current = null;
          engine.handleTouchTrigger();
        }, 265);
      }
    }

    gestureRef.current.mode = 'none';
  };

  const handleShare = async () => {
    if (!activePhoto) return;
    try {
      if (navigator.share) {
        const res = await fetch(activePhoto.dataUrl);
        const blob = await res.blob();
        const file = new File([blob], 'photo.jpg', { type: blob.type || 'image/jpeg' });
        await navigator.share({ files: [file] });
      }
    } catch {
      // User cancelled share
    }
  };

  const [favorited, setFavorited] = useState(false);

  const dateLabel = activePhoto
    ? (() => {
        const d = new Date(activePhoto.createdAt);
        const now = new Date();
        const isToday = d.toDateString() === now.toDateString();
        const day = isToday ? 'Today' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
        const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
        return { day, time };
      })()
    : { day: 'Today', time: '' };

  return (
    <div className="ios-gallery-root">
      {/* Top Bar matching native iOS Photos */}
      <div className="ios-gallery-topbar">
        <button
          type="button"
          className="ios-gallery-glass-circle"
          onClick={onBackToCamera}
          aria-label="Back to Camera"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>

        <div className="ios-gallery-title-pill ios-gallery-glass-pill">
          <div style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.15 }}>{dateLabel.day}</div>
          {dateLabel.time && (
            <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.72)', lineHeight: 1.15 }}>
              {dateLabel.time}
            </div>
          )}
        </div>

        <div className="ios-gallery-glass-pill ios-gallery-top-actions">
          <span className="ios-gallery-pill-icon" aria-hidden="true">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="7" y="7" width="12" height="10" rx="2" />
              <path d="M5 15H4a2 2 0 01-2-2V5a2 2 0 012-2h10a2 2 0 012 2v1" />
              <circle cx="11" cy="11" r="1" fill="currentColor" />
            </svg>
          </span>
          <span className="ios-gallery-pill-icon" aria-hidden="true">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="5" cy="12" r="1.7" />
              <circle cx="12" cy="12" r="1.7" />
              <circle cx="19" cy="12" r="1.7" />
            </svg>
          </span>
        </div>
      </div>

      {/* Transformed Photo + Digital X Stage */}
      <div
        ref={stageRef}
        className="ios-gallery-stage"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onClick={(e) => {
          // Desktop / mouse fallback for testing Touch trigger
          if (e.detail === 1 && !('ontouchstart' in window)) {
            engine.handleTouchTrigger();
          }
        }}
      >
        <div
          className="ios-gallery-transformed"
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y + dismissOffsetY}px, 0) scale(${scale})`,
            transition: gestureRef.current.mode === 'none' ? 'transform 0.18s ease-out' : 'none',
          }}
        >
          {activePhoto ? (
            <ImageCanvas
              imageSrc={activePhoto.dataUrl}
              contentMode={config.aspectMode}
              xMarkConfig={config.xMark}
              animationState={animationState}
            />
          ) : (
            <div className="mirage-empty-box" style={{ height: '100%', background: '#000' }}>
              No photos in gallery.
            </div>
          )}
        </div>
      </div>

      {/* Bottom Scrubber & Native iOS Toolbar */}
      <div className="ios-gallery-bottom">
        {photos.length > 0 && (
          <div className="ios-gallery-scrubber">
            {photos.map((photo, idx) => (
              <button
                key={photo.id}
                type="button"
                className={`ios-gallery-thumb ${idx === activeIndex ? 'active' : ''}`}
                onClick={() => onSelectIndex(idx)}
                aria-label={`Photo ${idx + 1}`}
              >
                <img src={photo.dataUrl} alt="" />
              </button>
            ))}
          </div>
        )}

        <div className="ios-gallery-actions">
          <button
            type="button"
            className="ios-gallery-glass-circle ios-gallery-action-circle"
            onClick={() => void handleShare()}
            aria-label="Share photo"
          >
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8" />
              <polyline points="16 6 12 2 8 6" />
              <line x1="12" y1="2" x2="12" y2="15" />
            </svg>
          </button>

          <div className="ios-gallery-glass-pill ios-gallery-center-pill">
            <button
              type="button"
              className="ios-gallery-pill-icon"
              onClick={() => setFavorited((f) => !f)}
              aria-label="Favorite"
              style={{ color: favorited ? '#ff375f' : '#ffffff' }}
            >
              <svg width="19" height="19" viewBox="0 0 24 24" fill={favorited ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z" />
              </svg>
            </button>
            <span className="ios-gallery-pill-icon" aria-hidden="true">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="9" />
                <line x1="12" y1="16" x2="12" y2="11" />
                <circle cx="12" cy="8" r="0.8" fill="currentColor" />
              </svg>
            </span>
            <span className="ios-gallery-pill-icon" aria-hidden="true">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <line x1="4" y1="7" x2="20" y2="7" />
                <circle cx="9" cy="7" r="2" fill="#1c1c1e" />
                <line x1="4" y1="12" x2="20" y2="12" />
                <circle cx="15" cy="12" r="2" fill="#1c1c1e" />
                <line x1="4" y1="17" x2="20" y2="17" />
                <circle cx="11" cy="17" r="2" fill="#1c1c1e" />
              </svg>
            </span>
          </div>

          <button
            type="button"
            className="ios-gallery-glass-circle ios-gallery-action-circle"
            onClick={() => {
              if (activePhoto) onDeletePhoto(activePhoto.id);
            }}
            aria-label="Delete photo"
          >
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" />
              <path d="M10 11v6M14 11v6" />
              <path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2" />
            </svg>
          </button>
        </div>
      </div>

      {/* 2s Bottom-Right Corner Long-Press */}
      <div
        className="mirage-stealth-corner"
        onPointerDown={stealth.onCornerPointerDown}
        onPointerUp={stealth.onCornerPointerEnd}
        onPointerCancel={stealth.onCornerPointerEnd}
        onPointerLeave={stealth.onCornerPointerEnd}
        aria-hidden="true"
      />
    </div>
  );
};
