import { DEFAULT_ROUTINE_CONFIG, GalleryPhoto, RoutineConfig, SavedRoutinePreset } from '../types/mirage';

const DB_NAME = 'project-mirage-db';
const DB_VERSION = 3;
const STORE_NAME = 'mirageStore';
const PHOTOS_STORE = 'photos';
const GALLERY_STORE = 'gallery';
const ROUTINES_STORE = 'routines';

const KEY_ROUTINE_CONFIG = 'routineConfig';
const KEY_TARGET_PHOTO = 'targetPhotoBlob';
const KEY_HOME_SCREEN = 'homeScreen';
const KEY_ROUTINES_FALLBACK = 'mirageRoutinesFallback';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this environment.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
      if (!db.objectStoreNames.contains(PHOTOS_STORE)) {
        db.createObjectStore(PHOTOS_STORE);
      }
      if (!db.objectStoreNames.contains(GALLERY_STORE)) {
        db.createObjectStore(GALLERY_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(ROUTINES_STORE)) {
        db.createObjectStore(ROUTINES_STORE, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB.'));
  });
}

async function putValue<T>(storeName: string, key: string | undefined, value: T): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    if (key !== undefined) {
      store.put(value, key);
    } else {
      store.put(value);
    }
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error(`Failed to save to ${storeName} in IndexedDB.`));
    };
  });
}

async function getValue<T>(storeName: string, key: string): Promise<T | null> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const request = store.get(key);
    request.onsuccess = () => {
      db.close();
      resolve((request.result as T | undefined) ?? null);
    };
    request.onerror = () => {
      db.close();
      reject(request.error ?? new Error(`Failed to load ${key} from ${storeName} in IndexedDB.`));
    };
  });
}

async function getAllValues<T>(storeName: string): Promise<T[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const request = store.getAll();
    request.onsuccess = () => {
      db.close();
      resolve((request.result as T[] | undefined) ?? []);
    };
    request.onerror = () => {
      db.close();
      reject(request.error ?? new Error(`Failed to load records from ${storeName} in IndexedDB.`));
    };
  });
}

async function deleteValue(storeName: string, key: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.delete(key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error(`Failed to delete ${key} from ${storeName} in IndexedDB.`));
    };
  });
}

export async function saveRoutineConfig(config: RoutineConfig): Promise<void> {
  try {
    await putValue(STORE_NAME, KEY_ROUTINE_CONFIG, config);
  } catch {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(KEY_ROUTINE_CONFIG, JSON.stringify(config));
    }
  }
}

export async function loadRoutineConfig(): Promise<RoutineConfig> {
  try {
    const stored = await getValue<RoutineConfig>(STORE_NAME, KEY_ROUTINE_CONFIG);
    if (stored) {
      return mergeRoutineDefaults(stored);
    }
  } catch {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(KEY_ROUTINE_CONFIG);
      if (raw) {
        try {
          return mergeRoutineDefaults(JSON.parse(raw) as Partial<RoutineConfig>);
        } catch {
          return DEFAULT_ROUTINE_CONFIG;
        }
      }
    }
  }
  return DEFAULT_ROUTINE_CONFIG;
}

function mergeRoutineDefaults(stored: Partial<RoutineConfig>): RoutineConfig {
  const storedX = stored.xMark;
  return {
    ...DEFAULT_ROUTINE_CONFIG,
    ...stored,
    xMark: {
      ...DEFAULT_ROUTINE_CONFIG.xMark,
      ...(storedX ?? {}),
      step1: {
        ...DEFAULT_ROUTINE_CONFIG.xMark.step1,
        ...(storedX?.step1 ?? {}),
      },
      step2: {
        ...DEFAULT_ROUTINE_CONFIG.xMark.step2,
        ...(storedX?.step2 ?? {}),
      },
      step3: {
        ...DEFAULT_ROUTINE_CONFIG.xMark.step3,
        ...(storedX?.step3 ?? {}),
      },
      step4: {
        ...DEFAULT_ROUTINE_CONFIG.xMark.step4,
        ...(storedX?.step4 ?? {}),
      },
    },
  };
}

export async function saveTargetPhoto(blob: Blob | null): Promise<void> {
  if (!blob) {
    await deleteValue(STORE_NAME, KEY_TARGET_PHOTO);
    return;
  }
  await putValue(STORE_NAME, KEY_TARGET_PHOTO, blob);
}

export async function loadTargetPhoto(): Promise<Blob | null> {
  try {
    return await getValue<Blob>(STORE_NAME, KEY_TARGET_PHOTO);
  } catch {
    return null;
  }
}

export async function saveHomeScreenPhoto(blob: Blob | null): Promise<void> {
  if (!blob) {
    await deleteValue(PHOTOS_STORE, KEY_HOME_SCREEN);
    return;
  }
  await putValue(PHOTOS_STORE, KEY_HOME_SCREEN, blob);
}

export async function loadHomeScreenPhoto(): Promise<Blob | null> {
  try {
    return await getValue<Blob>(PHOTOS_STORE, KEY_HOME_SCREEN);
  } catch {
    return null;
  }
}

export async function saveGalleryPhoto(
  blob: Blob,
  width = 0,
  height = 0
): Promise<GalleryPhoto> {
  const dataUrl = await blobToDataUrl(blob);
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `photo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const entry: GalleryPhoto = {
    id,
    createdAt: Date.now(),
    dataUrl,
    width,
    height,
  };

  await putValue(GALLERY_STORE, undefined, entry);
  return entry;
}

export async function loadGalleryPhotos(): Promise<GalleryPhoto[]> {
  try {
    const items = await getAllValues<GalleryPhoto>(GALLERY_STORE);
    return items.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export async function deleteGalleryPhoto(id: string): Promise<void> {
  await deleteValue(GALLERY_STORE, id);
}

export async function saveRoutinePreset(preset: SavedRoutinePreset): Promise<void> {
  try {
    await putValue(ROUTINES_STORE, undefined, preset);
  } catch {
    if (typeof localStorage !== 'undefined') {
      const existing = await loadRoutinePresets();
      const next = [preset, ...existing.filter((p) => p.id !== preset.id)];
      localStorage.setItem(KEY_ROUTINES_FALLBACK, JSON.stringify(next));
    }
  }
}

export async function loadRoutinePresets(): Promise<SavedRoutinePreset[]> {
  try {
    const items = await getAllValues<SavedRoutinePreset>(ROUTINES_STORE);
    return items.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(KEY_ROUTINES_FALLBACK);
      if (raw) {
        try {
          const parsed = JSON.parse(raw) as SavedRoutinePreset[];
          return parsed.sort((a, b) => b.updatedAt - a.updatedAt);
        } catch {
          return [];
        }
      }
    }
    return [];
  }
}

export async function deleteRoutinePreset(id: string): Promise<void> {
  try {
    await deleteValue(ROUTINES_STORE, id);
  } catch {
    if (typeof localStorage !== 'undefined') {
      const existing = await loadRoutinePresets();
      localStorage.setItem(
        KEY_ROUTINES_FALLBACK,
        JSON.stringify(existing.filter((p) => p.id !== id))
      );
    }
  }
}

export async function clearAllStorage(): Promise<void> {
  try {
    await deleteValue(STORE_NAME, KEY_ROUTINE_CONFIG);
    await deleteValue(STORE_NAME, KEY_TARGET_PHOTO);
    await deleteValue(PHOTOS_STORE, KEY_HOME_SCREEN);
  } catch {
    // Ignore cleanup errors
  }
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(KEY_ROUTINE_CONFIG);
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to convert Blob to Data URL.'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('FileReader failed.'));
    reader.readAsDataURL(blob);
  });
}
