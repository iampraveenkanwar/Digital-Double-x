import React, { useEffect, useRef, useState } from 'react';
import { CameraModal } from './components/CameraModal';
import { ConfigurationMode } from './components/ConfigurationMode';
import { GalleryViewer } from './components/GalleryViewer';
import { HomeLauncher } from './components/HomeLauncher';
import { AnimationEngine, AnimationStateSnapshot } from './engine/animationEngine';
import {
  blobToDataUrl,
  clearAllStorage,
  deleteGalleryPhoto,
  loadGalleryPhotos,
  loadHomeScreenPhoto,
  loadRoutineConfig,
  loadTargetPhoto,
  saveGalleryPhoto,
  saveHomeScreenPhoto,
  saveRoutineConfig,
  saveTargetPhoto,
} from './services/indexedDbStorage';
import {
  DEFAULT_ROUTINE_CONFIG,
  GalleryPhoto,
  RoutineConfig,
} from './types/mirage';

type AppScreen = 'home' | 'camera' | 'gallery' | 'configure';

export const App: React.FC = () => {
  const [screen, setScreen] = useState<AppScreen>('configure');
  const [config, setConfig] = useState<RoutineConfig>(DEFAULT_ROUTINE_CONFIG);
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [homeScreenSrc, setHomeScreenSrc] = useState<string | null>(null);
  const [galleryPhotos, setGalleryPhotos] = useState<GalleryPhoto[]>([]);
  const [activeGalleryIndex, setActiveGalleryIndex] = useState<number>(0);

  const engineRef = useRef<AnimationEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new AnimationEngine(DEFAULT_ROUTINE_CONFIG.xMark);
  }
  const engine = engineRef.current;

  const [animationState, setAnimationState] = useState<AnimationStateSnapshot>(() =>
    engine.getState()
  );

  useEffect(() => {
    const unsubscribe = engine.subscribe((snapshot) => {
      setAnimationState(snapshot);
    });
    return () => {
      unsubscribe();
      engine.destroy();
    };
  }, [engine]);

  // Restore persisted configuration, target photo, home screen, and gallery
  useEffect(() => {
    let cancelled = false;

    const hydrate = async () => {
      const [loadedConfig, targetBlob, homeBlob, photos] = await Promise.all([
        loadRoutineConfig(),
        loadTargetPhoto(),
        loadHomeScreenPhoto(),
        loadGalleryPhotos(),
      ]);
      if (cancelled) return;

      setConfig(loadedConfig);
      engine.updateConfiguration(loadedConfig.xMark);
      setGalleryPhotos(photos);

      if (loadedConfig.launchToCamera) {
        setScreen('camera');
      } else if (homeBlob) {
        setScreen('home');
      }

      if (targetBlob) {
        const url = await blobToDataUrl(targetBlob);
        if (!cancelled) setImageSrc(url);
      } else if (photos.length > 0) {
        setImageSrc(photos[0].dataUrl);
      }

      if (homeBlob) {
        const homeUrl = await blobToDataUrl(homeBlob);
        if (!cancelled) setHomeScreenSrc(homeUrl);
      }
    };

    void hydrate();

    return () => {
      cancelled = true;
    };
  }, [engine]);

  const handleUpdateConfig = (next: RoutineConfig) => {
    setConfig(next);
    engine.updateConfiguration(next.xMark);
    void saveRoutineConfig(next);
  };

  const handleSavePhotoBlob = async (
    blob: Blob | null,
    width?: number,
    height?: number
  ) => {
    await saveTargetPhoto(blob);
    if (!blob) {
      setImageSrc(null);
      return;
    }
    const saved = await saveGalleryPhoto(blob, width, height);
    setImageSrc(saved.dataUrl);
    setGalleryPhotos((prev) => [saved, ...prev]);
    setActiveGalleryIndex(0);
  };

  const handleSaveHomeScreenBlob = async (blob: Blob | null) => {
    await saveHomeScreenPhoto(blob);
    if (!blob) {
      setHomeScreenSrc(null);
      return;
    }
    const url = await blobToDataUrl(blob);
    setHomeScreenSrc(url);
  };

  const handleDeleteGalleryPhoto = async (id: string) => {
    await deleteGalleryPhoto(id);
    setGalleryPhotos((prev) => {
      const next = prev.filter((p) => p.id !== id);
      if (next.length === 0) {
        setActiveGalleryIndex(0);
        setScreen('camera');
      } else if (activeGalleryIndex >= next.length) {
        setActiveGalleryIndex(next.length - 1);
      }
      return next;
    });
  };

  const handleResetAll = async () => {
    await clearAllStorage();
    setConfig(DEFAULT_ROUTINE_CONFIG);
    setImageSrc(null);
    setHomeScreenSrc(null);
    setGalleryPhotos([]);
    setActiveGalleryIndex(0);
    engine.updateConfiguration(DEFAULT_ROUTINE_CONFIG.xMark);
    engine.reset();
  };

  const latestThumbSrc = galleryPhotos[0]?.dataUrl ?? imageSrc;

  return (
    <div className="mirage-app">
      {screen === 'home' && (
        <HomeLauncher
          homeScreenSrc={homeScreenSrc}
          hotspot={config.homeScreenHotspot}
          onLaunchCamera={() => setScreen('camera')}
          onOpenConfigure={() => setScreen('configure')}
        />
      )}

      {(screen === 'camera' || screen === 'gallery') && (
        <div style={{ display: screen === 'camera' ? 'contents' : 'none' }}>
          <CameraModal
            isOpen
            onClose={() => setScreen('configure')}
            onCapture={(blob, w, h) => void handleSavePhotoBlob(blob, w, h)}
            showGrid={config.showCameraGrid}
            onToggleGrid={() =>
              handleUpdateConfig({
                ...config,
                showCameraGrid: !config.showCameraGrid,
              })
            }
            lastPhotoSrc={latestThumbSrc}
            onOpenGallery={() => {
              if (galleryPhotos.length > 0) {
                setActiveGalleryIndex(0);
                engine.updateConfiguration(config.xMark);
                engine.reset();
                setScreen('gallery');
              }
            }}
            onOpenConfigure={() => setScreen('configure')}
            xMarkConfig={config.xMark}
            animationState={animationState}
          />
        </div>
      )}

      {screen === 'gallery' && (
        <GalleryViewer
          photos={galleryPhotos}
          activeIndex={activeGalleryIndex}
          onSelectIndex={setActiveGalleryIndex}
          onDeletePhoto={(id) => void handleDeleteGalleryPhoto(id)}
          onBackToCamera={() => setScreen('camera')}
          onOpenConfigure={() => setScreen('configure')}
          config={config}
          engine={engine}
          animationState={animationState}
        />
      )}

      {screen === 'configure' && (
        <>
          <ConfigurationMode
            imageSrc={imageSrc}
            homeScreenSrc={homeScreenSrc}
            config={config}
            engine={engine}
            animationState={animationState}
            onUpdateConfig={handleUpdateConfig}
            onSavePhotoBlob={(blob, w, h) => void handleSavePhotoBlob(blob, w, h)}
            onSaveHomeScreenBlob={(blob) => void handleSaveHomeScreenBlob(blob)}
            onResetAll={() => void handleResetAll()}
          />

          <nav className="mirage-nav" aria-label="Mode Navigation">
            <button
              type="button"
              className="mirage-nav-btn"
              onClick={() => setScreen('home')}
            >
              <span>Home</span>
            </button>
            <button
              type="button"
              className="mirage-nav-btn"
              onClick={() => setScreen('camera')}
            >
              <span>Camera</span>
            </button>
            <button
              type="button"
              className="mirage-nav-btn active"
              onClick={() => setScreen('configure')}
            >
              <span>Configure</span>
            </button>
          </nav>
        </>
      )}
    </div>
  );
};

export default App;
