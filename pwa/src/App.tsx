import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthGateScreen } from './components/AuthGateScreen';
import { CameraModal } from './components/CameraModal';
import { ConfigurationMode } from './components/ConfigurationMode';
import { GalleryViewer } from './components/GalleryViewer';
import { HomeLauncher } from './components/HomeLauncher';
import { AnimationEngine, AnimationStateSnapshot } from './engine/animationEngine';
import { isSupabaseConfigured, supabase } from './lib/supabaseClient';
import {
  LicenseValidationResult,
  signOutMirage,
  validateLicenseWithServer,
} from './services/authLicenseService';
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

type AppScreen = 'home' | 'camera' | 'gallery' | 'configure' | 'admin';

export const App: React.FC = () => {
  const [screen, setScreen] = useState<AppScreen>('configure');
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(!isSupabaseConfigured);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [licenseResult, setLicenseResult] = useState<LicenseValidationResult | null>(
    isSupabaseConfigured ? null : { valid: true, reason: 'LOCAL_DEV', role: 'user' }
  );
  const [checkingLicense, setCheckingLicense] = useState<boolean>(isSupabaseConfigured);
  const [needsPasswordSetup, setNeedsPasswordSetup] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return /type=(invite|recovery)/i.test(window.location.hash);
  });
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

  const runAuthAndLicenseCheck = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) return;
    setCheckingLicense(true);
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      setIsAuthenticated(false);
      setUserEmail(null);
      setLicenseResult({ valid: false, reason: 'UNAUTHENTICATED' });
      setCheckingLicense(false);
      return;
    }

    setIsAuthenticated(true);
    setUserEmail(session.user.email ?? null);
    const validation = await validateLicenseWithServer();
    setLicenseResult(validation);
    setCheckingLicense(false);

    if (
      validation.valid &&
      validation.role === 'admin' &&
      typeof window !== 'undefined' &&
      (window.location.pathname.endsWith('/admin') || window.location.hash === '#/admin')
    ) {
      setScreen('admin');
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    void runAuthAndLicenseCheck();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setNeedsPasswordSetup(true);
      }
      void runAuthAndLicenseCheck();
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [runAuthAndLicenseCheck]);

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

  if (isSupabaseConfigured && (needsPasswordSetup || !isAuthenticated || !licenseResult?.valid)) {
    return (
      <div className="mirage-app">
        <AuthGateScreen
          isAuthenticated={isAuthenticated}
          needsPasswordSetup={needsPasswordSetup}
          userEmail={userEmail}
          licenseResult={licenseResult}
          isChecking={checkingLicense}
          onRetryValidation={() => void runAuthAndLicenseCheck()}
          onSignedIn={() => void runAuthAndLicenseCheck()}
          onPasswordSet={() => {
            setNeedsPasswordSetup(false);
            if (typeof window !== 'undefined' && window.location.hash) {
              window.history.replaceState(null, '', window.location.pathname + window.location.search);
            }
            void runAuthAndLicenseCheck();
          }}
        />
      </div>
    );
  }

  return (
    <div className="mirage-app">
      {screen === 'admin' && licenseResult?.role === 'admin' && (
        <AdminDashboard onBack={() => setScreen('configure')} />
      )}

      {screen === 'home' && (
        <HomeLauncher
          homeScreenSrc={homeScreenSrc}
          hotspot={config.homeScreenHotspot}
          onLaunchCamera={() => setScreen('camera')}
          onOpenConfigure={() => setScreen('configure')}
        />
      )}

      {screen === 'camera' && (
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
            userEmail={isSupabaseConfigured ? userEmail : null}
            licenseResult={isSupabaseConfigured ? licenseResult : null}
            onOpenAdmin={
              isSupabaseConfigured && licenseResult?.role === 'admin'
                ? () => setScreen('admin')
                : undefined
            }
            onSignOut={isSupabaseConfigured ? () => void signOutMirage() : undefined}
          />

          <nav className="mirage-nav" aria-label="Mode Navigation">
            <button
              type="button"
              className="mirage-nav-btn"
              onClick={() => setScreen('home')}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 10.5L12 3l9 7.5" />
                <path d="M5 9.5V20a1 1 0 001 1h12a1 1 0 001-1V9.5" />
              </svg>
              <span>Home</span>
            </button>
            <button
              type="button"
              className="mirage-nav-btn active"
              onClick={() => setScreen('configure')}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
              </svg>
              <span>Configure</span>
            </button>
            <button
              type="button"
              className="mirage-nav-btn"
              onClick={() => setScreen('camera')}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z" />
                <circle cx="12" cy="13" r="4" />
              </svg>
              <span>Camera</span>
            </button>
          </nav>
        </>
      )}
    </div>
  );
};

export default App;
