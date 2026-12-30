import React, { useState } from 'react';
import { useStealthExit } from '../hooks/useStealthExit';
import { NormalizedPoint } from '../types/mirage';

interface HomeLauncherProps {
  homeScreenSrc: string | null;
  hotspot: NormalizedPoint;
  onLaunchCamera: () => void;
  onOpenConfigure: () => void;
}

export const HomeLauncher: React.FC<HomeLauncherProps> = ({
  homeScreenSrc,
  hotspot,
  onLaunchCamera,
  onOpenConfigure,
}) => {
  const [zooming, setZooming] = useState(false);
  const stealth = useStealthExit(onOpenConfigure, 2000);

  const handleHotspotTap = () => {
    if (zooming) return;
    setZooming(true);
    window.setTimeout(() => {
      onLaunchCamera();
    }, 260);
  };

  return (
    <div
      className={`home-launcher ${zooming ? 'zooming' : ''}`}
      onTouchStart={stealth.onTouchStart}
      onTouchMove={stealth.onTouchMove}
      onTouchEnd={stealth.onTouchEnd}
    >
      {homeScreenSrc ? (
        <>
          <img
            src={homeScreenSrc}
            alt="Home Screen"
            className="home-launcher-img"
            draggable={false}
          />
          <button
            type="button"
            className="home-launcher-hotspot"
            style={{
              left: `${hotspot.x * 100}%`,
              top: `${hotspot.y * 100}%`,
            }}
            onClick={handleHotspotTap}
            aria-label="Open Camera"
          />
        </>
      ) : (
        <div className="home-launcher-fallback">
          <div className="mirage-kicker">Digital Double X</div>
          <h2 className="mirage-title" style={{ margin: 0 }}>
            Home Screen Ready
          </h2>
          <p
            style={{
              margin: 0,
              fontSize: 13,
              color: 'var(--text-secondary)',
              maxWidth: 280,
            }}
          >
            Upload a screenshot of your iPhone Home Screen in Configure, then tap your Camera icon hotspot to launch.
          </p>
          <div className="mirage-btn-row" style={{ width: '100%', maxWidth: 280 }}>
            <button
              type="button"
              className="mirage-btn mirage-btn-primary"
              onClick={handleHotspotTap}
            >
              Open Camera
            </button>
            <button
              type="button"
              className="mirage-btn"
              onClick={onOpenConfigure}
            >
              Configure
            </button>
          </div>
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
