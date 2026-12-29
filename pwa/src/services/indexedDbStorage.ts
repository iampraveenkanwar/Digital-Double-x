import { DEFAULT_ROUTINE_CONFIG, RoutineConfig } from '../types/mirage';

const DB_NAME = 'project-mirage-db';
const DB_VERSION = 1;
const STORE_NAME = 'mirageStore';
const KEY_ROUTINE_CONFIG = 'routineConfig';
const KEY_TARGET_PHOTO = 'targetPhotoBlob';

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
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB.'));
  });
}

async function putValue<T>(key: string, value: T): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(value, key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error(`Failed to save ${key} in IndexedDB.`));
    };
  });
}

async function getValue<T>(key: string): Promise<T | null> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.get(key);
    request.onsuccess = () => {
      db.close();
      resolve((request.result as T | undefined) ?? null);
    };
    request.onerror = () => {
      db.close();
      reject(request.error ?? new Error(`Failed to load ${key} from IndexedDB.`));
    };
  });
}

async function deleteValue(key: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.delete(key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error(`Failed to delete ${key} from IndexedDB.`));
    };
  });
}

export async function saveRoutineConfig(config: RoutineConfig): Promise<void> {
  try {
    await putValue(KEY_ROUTINE_CONFIG, config);
  } catch {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(KEY_ROUTINE_CONFIG, JSON.stringify(config));
    }
  }
}

export async function loadRoutineConfig(): Promise<RoutineConfig> {
  try {
    const stored = await getValue<RoutineConfig>(KEY_ROUTINE_CONFIG);
    if (stored) {
      return {
        ...DEFAULT_ROUTINE_CONFIG,
        ...stored,
        xMark: {
          ...DEFAULT_ROUTINE_CONFIG.xMark,
          ...(stored.xMark ?? {}),
        },
      };
    }
  } catch {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(KEY_ROUTINE_CONFIG);
      if (raw) {
        try {
          const parsed = JSON.parse(raw) as Partial<RoutineConfig>;
          return {
            ...DEFAULT_ROUTINE_CONFIG,
            ...parsed,
            xMark: {
              ...DEFAULT_ROUTINE_CONFIG.xMark,
              ...(parsed.xMark ?? {}),
            },
          };
        } catch {
          return DEFAULT_ROUTINE_CONFIG;
        }
      }
    }
  }
  return DEFAULT_ROUTINE_CONFIG;
}

export async function saveTargetPhoto(blob: Blob | null): Promise<void> {
  if (!blob) {
    await deleteValue(KEY_TARGET_PHOTO);
    return;
  }
  await putValue(KEY_TARGET_PHOTO, blob);
}

export async function loadTargetPhoto(): Promise<Blob | null> {
  try {
    return await getValue<Blob>(KEY_TARGET_PHOTO);
  } catch {
    return null;
  }
}

export async function clearAllStorage(): Promise<void> {
  try {
    await deleteValue(KEY_ROUTINE_CONFIG);
    await deleteValue(KEY_TARGET_PHOTO);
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
