import React, { useEffect, useRef, useState } from 'react';
import { renderXMarkFromConfig } from '../effects/xMarkRenderer';
import { AnimationStateSnapshot } from '../engine/animationEngine';
import { markPointSize, viewPointFromNormalized } from '../engine/coordinateMath';
import { useStealthExit } from '../hooks/useStealthExit';
import {
  CameraFacingMode,
  captureVideoFrameToBlob,
  playShutterSound,
  setCameraTorch,
  startCameraStream,
  stopCameraStream,
  toggleFacingMode,
} from '../services/cameraService';
import { XMarkConfig } from '../types/mirage';

interface CameraModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (blob: Blob, width?: number, height?: number) => void;
  showGrid?: boolean;
  onToggleGrid?: () => void;
  lastPhotoSrc?: string | null;
  onOpenGallery?: () => void;
  onOpenConfigure?: () => void;
  xMarkConfig?: XMarkConfig;
  animationState?: AnimationStateSnapshot;
}

type ZoomLevel = 0.5 | 1 | 2;

export const CameraModal: React.FC<CameraModalProps> = ({
  isOpen,
  onClose,
  onCapture,
  showGrid = true,
  onToggleGrid,
  lastPhotoSrc = null,
  onOpenGallery,
  onOpenConfigure,
  xMarkConfig,
  animationState,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<CameraFacingMode>('environment');
  const [zoom, setZoom] = useState<ZoomLevel>(1);
  const [localGrid, setLocalGrid] = useState<boolean>(showGrid);
  const [flashOn, setFlashOn] = useState<boolean>(false);
  const [shutterFlash, setShutterFlash] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [flyPreviewSrc, setFlyPreviewSrc] = useState<string | null>(null);
  const [thumbPulse, setThumbPulse] = useState(false);

  const stealth = useStealthExit(() => {
    if (onOpenConfigure) {
      onOpenConfigure();
    } else {
      onClose();
    }
  }, 2000);

  useEffect(() => {
    setLocalGrid(showGrid);
  }, [showGrid]);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    setError(null);

    const initStream = async () => {
      stopCameraStream(streamRef.current);
      streamRef.current = null;

      try {
        const stream = await startCameraStream(facingMode);
        if (cancelled) {
          stopCameraStream(stream);
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
      } catch (err) {
        if (!cancelled) {
          const msg =
            err instanceof Error
              ? err.message
              : 'Camera access unavailable. Tap the gallery icon to import a photo.';
          setError(msg);
        }
      }
    };

    void initStream();

    return () => {
      cancelled = true;
      stopCameraStream(streamRef.current);
      streamRef.current = null;
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };
  }, [isOpen, facingMode]);

  if (!isOpen) return null;

  const gridVisible = onToggleGrid ? showGrid : localGrid;

  const handleGridToggle = () => {
    if (onToggleGrid) {
      onToggleGrid();
    } else {
      setLocalGrid((prev) => !prev);
    }
  };

  const triggerFlyAnimation = (previewUrl: string) => {
    setFlyPreviewSrc(previewUrl);
    setThumbPulse(true);
    window.setTimeout(() => {
      setFlyPreviewSrc(null);
      URL.revokeObjectURL(previewUrl);
    }, 360);
    window.setTimeout(() => {
      setThumbPulse(false);
    }, 480);
  };

  const handleFlashToggle = () => {
    setFlashOn((prev) => {
      const next = !prev;
      void setCameraTorch(streamRef.current, next);
      return next;
    });
  };

  const handleCapture = async () => {
    const video = videoRef.current;
    if (!video || isCapturing) return;
    setIsCapturing(true);
    setError(null);
    playShutterSound();
    if (flashOn) {
      setShutterFlash(true);
      window.setTimeout(() => setShutterFlash(false), 140);
    }

    try {
      const vw = video.videoWidth || 1080;
      const vh = video.videoHeight || 1440;

      // Composite X onto captured still if visible
      let blob: Blob;
      if (
        xMarkConfig &&
        animationState &&
        animationState.currentOpacity > 0.001
      ) {
        const canvas = document.createElement('canvas');
        canvas.width = vw;
        canvas.height = vh;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Unable to create capture context.');
        ctx.drawImage(video, 0, 0, vw, vh);

        const size = markPointSize(xMarkConfig.markSize, vw, vh, vw, vh, 'fit');
        const pos = viewPointFromNormalized(
          animationState.currentNormalizedPosition,
          vw,
          vh,
          vw,
          vh,
          'fit'
        );
        const blurPx =
          animationState.stage.type === 'vanishing'
            ? Math.max(0, 1 - animationState.currentScale) * 2.2
            : 0;
        renderXMarkFromConfig(
          ctx,
          xMarkConfig,
          pos.x,
          pos.y,
          size,
          animationState.currentOpacity,
          animationState.currentScale,
          blurPx,
          animationState.vanishProgress
        );

        blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error('Failed to encode photo.'))),
            'image/jpeg',
            0.94
          );
        });
      } else {
        blob = await captureVideoFrameToBlob(video, 'image/jpeg', 0.94);
      }

      const previewUrl = URL.createObjectURL(blob);
      triggerFlyAnimation(previewUrl);
      onCapture(blob, vw, vh);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to capture frame.');
    } finally {
      setIsCapturing(false);
    }
  };

  const handleFallbackFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    onCapture(file);
    e.target.value = '';
  };

  const handleThumbnailTap = () => {
    if (onOpenGallery && lastPhotoSrc) {
      onOpenGallery();
    } else {
      fileInputRef.current?.click();
    }
  };

  const videoScale = zoom === 0.5 ? 0.92 : zoom === 2 ? 1.85 : 1;

  return (
    <div
      className="ios-cam-root"
      role="dialog"
      aria-modal="true"
      aria-label="Camera"
      onTouchStart={stealth.onTouchStart}
      onTouchMove={stealth.onTouchMove}
      onTouchEnd={stealth.onTouchEnd}
    >
      {/* Top Bar matching native iOS Camera */}
      <div className="ios-cam-topbar-wrap">
        <div className="ios-cam-topbar-utility">
          <button
            type="button"
            className="ios-cam-stack-btn"
            onClick={() => (onOpenConfigure ? onOpenConfigure() : onClose())}
            aria-label={onOpenConfigure ? 'Open Configure' : 'Close Camera'}
            title={onOpenConfigure ? 'Configure' : 'Close'}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="7" y="7" width="12" height="12" rx="2" />
              <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
            </svg>
          </button>
        </div>

        <div className="ios-cam-topbar">
          <div className="ios-cam-pill">
            <span>JPEG</span>
            <span style={{ opacity: 0.65, fontSize: 10 }}>24</span>
          </div>

          <div className="ios-cam-pill ios-cam-pill-icons">
            <span className="ios-cam-icon-btn" aria-hidden="true">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12.5 3a9 9 0 108.5 11.9A7.2 7.2 0 0112.5 3z" />
              </svg>
            </span>
            <button
              type="button"
              className={`ios-cam-icon-btn ${flashOn ? 'active' : ''}`}
              onClick={handleFlashToggle}
              aria-label={flashOn ? 'Turn flash off' : 'Turn flash on'}
              title={flashOn ? 'Flash On' : 'Flash Off'}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill={flashOn ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
              </svg>
            </button>
            <span className="ios-cam-icon-btn" aria-hidden="true" style={{ opacity: 0.6 }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <circle cx="12" cy="12" r="8" />
                <circle cx="12" cy="12" r="3" />
                <line x1="4" y1="4" x2="20" y2="20" />
              </svg>
            </span>
            <button
              type="button"
              className={`ios-cam-icon-btn ${gridVisible ? 'active' : ''}`}
              onClick={handleGridToggle}
              aria-label="Toggle 3x3 grid"
              title="Grid"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
                <circle cx="6" cy="7" r="1.5" />
                <circle cx="12" cy="7" r="1.5" />
                <circle cx="18" cy="7" r="1.5" />
                <circle cx="6" cy="12" r="1.5" />
                <circle cx="12" cy="12" r="1.5" />
                <circle cx="18" cy="12" r="1.5" />
                <circle cx="6" cy="17" r="1.5" />
                <circle cx="12" cy="17" r="1.5" />
                <circle cx="18" cy="17" r="1.5" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Center 4:3 Viewfinder */}
      <div className="ios-cam-viewfinder-wrap">
        <div className="ios-cam-viewfinder">
          <video
            ref={videoRef}
            className="ios-cam-video"
            style={{ transform: `scale(${videoScale})` }}
            playsInline
            muted
            autoPlay
          />

          {gridVisible && (
            <div className="ios-cam-grid" aria-hidden="true">
              <div className="ios-cam-grid-line-v1" />
              <div className="ios-cam-grid-line-v2" />
              <div className="ios-cam-grid-line-h1" />
              <div className="ios-cam-grid-line-h2" />
              <div className="ios-cam-crosshair" />
            </div>
          )}

          {error && (
            <div
              className="mirage-error"
              style={{
                position: 'absolute',
                left: 16,
                right: 16,
                top: 16,
                textAlign: 'center',
              }}
            >
              {error}
            </div>
          )}

          {/* Live Text / Scan badge matching iOS Camera */}
          <div className="ios-cam-scan-badge" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M4 8V6a2 2 0 012-2h2M16 4h2a2 2 0 012 2v2M20 16v2a2 2 0 01-2 2h-2M8 20H6a2 2 0 01-2-2v-2" />
              <line x1="8" y1="9" x2="16" y2="9" />
              <line x1="8" y1="12" x2="16" y2="12" />
              <line x1="8" y1="15" x2="13" y2="15" />
            </svg>
          </div>

          {shutterFlash && <div className="ios-cam-shutter-flash" aria-hidden="true" />}

          {/* Zoom Selector */}
          <div className="ios-cam-zoom-bar">
            {([0.5, 1, 2] as ZoomLevel[]).map((level) => (
              <button
                key={level}
                type="button"
                className={`ios-cam-zoom-btn ${zoom === level ? 'active' : ''}`}
                onClick={() => setZoom(level)}
              >
                {level === 0.5 ? '.5' : level === 1 ? '1×' : '2'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Deck */}
      <div className="ios-cam-deck">
        <button
          type="button"
          className="ios-cam-shutter"
          onClick={handleCapture}
          disabled={isCapturing || Boolean(error)}
          aria-label="Take photo"
        >
          <div className="ios-cam-shutter-inner" />
        </button>

        <div className="ios-cam-bottom-row">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFallbackFile}
            style={{ display: 'none' }}
          />
          <button
            type="button"
            className={`ios-cam-thumb ${thumbPulse ? 'pulse' : ''}`}
            onClick={handleThumbnailTap}
            aria-label={lastPhotoSrc && onOpenGallery ? 'Open Photos Gallery' : 'Import Photo'}
          >
            {lastPhotoSrc ? (
              <img src={lastPhotoSrc} alt="Latest capture" />
            ) : (
              <span>⊞</span>
            )}
          </button>

          <div className="ios-cam-mode-pill">
            <button
              type="button"
              className="ios-cam-mode-btn"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Import from library"
            >
              VIDEO
            </button>
            <button type="button" className="ios-cam-mode-btn active">
              PHOTO
            </button>
          </div>

          <button
            type="button"
            className="ios-cam-flip-btn"
            onClick={() => setFacingMode((prev) => toggleFacingMode(prev))}
            aria-label="Flip camera"
          >
            ↻
          </button>
        </div>
      </div>

      {/* Flying Capture Preview */}
      {flyPreviewSrc && (
        <div className="ios-cam-fly-preview" aria-hidden="true">
          <img src={flyPreviewSrc} alt="" />
        </div>
      )}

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
