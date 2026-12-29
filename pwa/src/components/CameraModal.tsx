import React, { useEffect, useRef, useState } from 'react';
import {
  CameraFacingMode,
  captureVideoFrameToBlob,
  startCameraStream,
  stopCameraStream,
  toggleFacingMode,
} from '../services/cameraService';

interface CameraModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (blob: Blob) => void;
  showGrid?: boolean;
  onToggleGrid?: () => void;
  lastPhotoSrc?: string | null;
  onOpenConfigure?: () => void;
}

type ZoomLevel = 0.5 | 1 | 2;

export const CameraModal: React.FC<CameraModalProps> = ({
  isOpen,
  onClose,
  onCapture,
  showGrid = true,
  onToggleGrid,
  lastPhotoSrc = null,
  onOpenConfigure,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<CameraFacingMode>('environment');
  const [zoom, setZoom] = useState<ZoomLevel>(1);
  const [localGrid, setLocalGrid] = useState<boolean>(showGrid);
  const [flashOn, setFlashOn] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);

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
              : 'Camera access unavailable. Tap the gallery button to import a photo.';
          setError(msg);
        }
      }
    };

    void initStream();

    return () => {
      cancelled = true;
      stopCameraStream(streamRef.current);
      streamRef.current = null;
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

  const handleCapture = async () => {
    if (!videoRef.current || isCapturing) return;
    setIsCapturing(true);
    setError(null);
    try {
      const blob = await captureVideoFrameToBlob(videoRef.current, 'image/jpeg', 0.94);
      onCapture(blob);
      onClose();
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
    onClose();
  };

  const handleConfigureTrigger = () => {
    if (onOpenConfigure) {
      onOpenConfigure();
    } else {
      onClose();
    }
  };

  const videoScale = zoom === 0.5 ? 0.92 : zoom === 2 ? 1.85 : 1;

  return (
    <div className="ios-cam-root" role="dialog" aria-modal="true" aria-label="Camera">
      {/* Top Bar */}
      <div className="ios-cam-topbar">
        <div className="ios-cam-pill">
          <span>JPEG</span>
          <span style={{ opacity: 0.65 }}>24</span>
        </div>

        <div className="ios-cam-pill">
          <button
            type="button"
            className={`ios-cam-icon-btn ${flashOn ? 'active' : ''}`}
            onClick={() => setFlashOn((prev) => !prev)}
            aria-label="Toggle flash indicator"
            title="Flash"
          >
            ⚡
          </button>
          <button
            type="button"
            className={`ios-cam-icon-btn ${gridVisible ? 'active' : ''}`}
            onClick={handleGridToggle}
            aria-label="Toggle 3x3 grid"
            title="Grid"
          >
            #
          </button>
        </div>

        <button
          type="button"
          className="ios-cam-circle-btn"
          onClick={handleConfigureTrigger}
          aria-label={onOpenConfigure ? 'Open Configure' : 'Close Camera'}
          title={onOpenConfigure ? 'Configure' : 'Close'}
        >
          {onOpenConfigure ? '☰' : '✕'}
        </button>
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
            className="ios-cam-thumb"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Import from Photo Library"
          >
            {lastPhotoSrc ? (
              <img src={lastPhotoSrc} alt="Latest photo" />
            ) : (
              <span>⊞</span>
            )}
          </button>

          <div className="ios-cam-mode-pill">
            <button
              type="button"
              className="ios-cam-mode-btn"
              onClick={handleConfigureTrigger}
              aria-label="Mode switcher"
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
    </div>
  );
};
