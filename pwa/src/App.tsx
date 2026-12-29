import React, { useEffect, useRef, useState } from 'react';
import { CameraModal } from './components/CameraModal';
import { ConfigurationMode } from './components/ConfigurationMode';
import { PerformanceMode } from './components/PerformanceMode';
import { AnimationEngine, AnimationStateSnapshot } from './engine/animationEngine';
import {
  blobToDataUrl,
  clearAllStorage,
  loadRoutineConfig,
  loadTargetPhoto,
  saveRoutineConfig,
  saveTargetPhoto,
} from './services/indexedDbStorage';
import {
  DEFAULT_ROUTINE_CONFIG,
  RoutineConfig,
  XMarkConfig,
} from './types/mirage';

export const App: React.FC = () => {
  const [mode, setMode] = useState<'configure' | 'perform' | 'camera'>('configure');
  const [config, setConfig] = useState<RoutineConfig>(DEFAULT_ROUTINE_CONFIG);
  const [imageSrc, setImageSrc] = useState<string | null>(null);

  const engineRef = useRef<AnimationEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new AnimationEngine(DEFAULT_ROUTINE_CONFIG.xMark);
  }
  const engine = engineRef.current;

  const [animationState, setAnimationState] = useState<AnimationStateSnapshot>(() =>
    engine.getState()
  );

  // Subscribe to AnimationEngine updates
  useEffect(() => {
    const unsubscribe = engine.subscribe((snapshot) => {
      setAnimationState(snapshot);
    });
    return () => {
      unsubscribe();
      engine.destroy();
    };
  }, [engine]);

  // Restore persisted configuration and photo from IndexedDB
  useEffect(() => {
    let cancelled = false;

    const hydrate = async () => {
      const [loadedConfig, loadedBlob] = await Promise.all([
        loadRoutineConfig(),
        loadTargetPhoto(),
      ]);
      if (cancelled) return;

      setConfig(loadedConfig);
      engine.updateConfiguration(loadedConfig.xMark);

      if (loadedConfig.launchToCamera) {
        setMode('camera');
      }

      if (loadedBlob) {
        const dataUrl = await blobToDataUrl(loadedBlob);
        if (!cancelled) {
          setImageSrc(dataUrl);
        }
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

  const handleUpdateXMark = (nextXMark: XMarkConfig) => {
    handleUpdateConfig({ ...config, xMark: nextXMark });
  };

  const handleSavePhotoBlob = async (blob: Blob | null) => {
    await saveTargetPhoto(blob);
    if (!blob) {
      setImageSrc(null);
      return;
    }
    const dataUrl = await blobToDataUrl(blob);
    setImageSrc(dataUrl);
  };

  const handleCameraLaunchCapture = async (blob: Blob) => {
    await handleSavePhotoBlob(blob);
    engine.updateConfiguration(config.xMark);
    engine.reset();
    setMode('perform');
  };

  const handleResetAll = async () => {
    await clearAllStorage();
    setConfig(DEFAULT_ROUTINE_CONFIG);
    setImageSrc(null);
    engine.updateConfiguration(DEFAULT_ROUTINE_CONFIG.xMark);
    engine.reset();
  };

  return (
    <div className="mirage-app">
      {mode === 'camera' ? (
        <CameraModal
          isOpen
          onClose={() => setMode('perform')}
          onCapture={(blob) => void handleCameraLaunchCapture(blob)}
          showGrid={config.showCameraGrid}
          onToggleGrid={() =>
            handleUpdateConfig({
              ...config,
              showCameraGrid: !config.showCameraGrid,
            })
          }
          lastPhotoSrc={imageSrc}
          onOpenConfigure={() => setMode('configure')}
        />
      ) : mode === 'perform' ? (
        <PerformanceMode
          imageSrc={imageSrc}
          config={config}
          engine={engine}
          animationState={animationState}
          onUpdateConfig={handleUpdateConfig}
          onUpdateXMark={handleUpdateXMark}
          onExit={() => setMode('configure')}
        />
      ) : (
        <>
          <ConfigurationMode
            imageSrc={imageSrc}
            config={config}
            onUpdateConfig={handleUpdateConfig}
            onSavePhotoBlob={(blob) => void handleSavePhotoBlob(blob)}
            onResetAll={() => void handleResetAll()}
          />

          <nav className="mirage-nav" aria-label="Mode Navigation">
            <button
              type="button"
              className="mirage-nav-btn active"
              onClick={() => setMode('configure')}
            >
              <span>Configure</span>
            </button>
            <button
              type="button"
              className="mirage-nav-btn"
              onClick={() => {
                engine.updateConfiguration(config.xMark);
                setMode('perform');
              }}
            >
              <span>Perform</span>
            </button>
          </nav>
        </>
      )}
    </div>
  );
};

export default App;
