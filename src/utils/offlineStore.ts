import type {
  AppDataState,
  Category,
  GeneralWorkLibraryState,
  Question,
  SavedSessionsMap,
  UserProfile,
} from '../types/exam';
import type { PendingDeletesMap, PendingSyncOp } from './offlineSync';

const DB_NAME = 'smart_exam_prep_offline_v1';
const DB_VERSION = 1;
const STORE_NAME = 'kv';

export const IDB_KEYS = {
  APP_DATA: 'app_data_v1',
  SAVED_SESSIONS: 'saved_sessions_v1',
  GENERAL_LIBRARY: 'general_library_v1',
  SYNC_QUEUE: 'sync_queue_v1',
  PENDING_DELETES: 'pending_deletes_v1',
  SYNC_META: 'sync_meta_v1',
  CACHED_PROFILE: 'cached_user_profile_v1',
  CACHED_CLOUD_CATS: 'cached_cloud_categories_v1',
  CACHED_CLOUD_QS: 'cached_cloud_questions_v1',
} as const;

export interface OfflineSyncMeta {
  localProgressDirty: boolean;
  localProgressUpdatedAtMs: number;
  lastCloudSyncAtMs: number;
  appDataUpdatedAtMs: number;
  savedSessionsUpdatedAtMs: number;
  generalLibraryUpdatedAtMs: number;
}

export const DEFAULT_SYNC_META: OfflineSyncMeta = {
  localProgressDirty: false,
  localProgressUpdatedAtMs: 0,
  lastCloudSyncAtMs: 0,
  appDataUpdatedAtMs: 0,
  savedSessionsUpdatedAtMs: 0,
  generalLibraryUpdatedAtMs: 0,
};

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

export async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openOfflineDb();
  if (!db) return null;
  return new Promise<T | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result !== undefined ? (req.result as T) : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbSet<T>(key: string, value: T): Promise<boolean> {
  const db = await openOfflineDb();
  if (!db) return false;
  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(value, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function idbDelete(key: string): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Ask the browser for persistent storage so offline user work is not evicted on low disk.
 */
export async function requestPersistentOfflineStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return false;
  }
  try {
    const already = await navigator.storage.persisted();
    if (already) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function saveAppDataToIdb(data: AppDataState): Promise<void> {
  await idbSet(IDB_KEYS.APP_DATA, data);
}

export async function saveSavedSessionsToIdb(sessions: SavedSessionsMap): Promise<void> {
  await idbSet(IDB_KEYS.SAVED_SESSIONS, sessions);
}

export async function saveGeneralLibraryToIdb(library: GeneralWorkLibraryState): Promise<void> {
  await idbSet(IDB_KEYS.GENERAL_LIBRARY, library);
}

export async function savePendingSyncQueue(ops: PendingSyncOp[]): Promise<void> {
  await idbSet(IDB_KEYS.SYNC_QUEUE, ops);
}

export async function loadPendingSyncQueue(): Promise<PendingSyncOp[]> {
  const ops = await idbGet<PendingSyncOp[]>(IDB_KEYS.SYNC_QUEUE);
  return Array.isArray(ops) ? ops : [];
}

export async function savePendingDeletes(deletes: PendingDeletesMap): Promise<void> {
  await idbSet(IDB_KEYS.PENDING_DELETES, deletes);
}

export async function loadPendingDeletes(): Promise<PendingDeletesMap> {
  const raw = await idbGet<PendingDeletesMap>(IDB_KEYS.PENDING_DELETES);
  if (!raw || typeof raw !== 'object') {
    return { categories: [], questions: [], generalFolders: [], generalDocs: [] };
  }
  return {
    categories: Array.isArray(raw.categories) ? raw.categories : [],
    questions: Array.isArray(raw.questions) ? raw.questions : [],
    generalFolders: Array.isArray(raw.generalFolders) ? raw.generalFolders : [],
    generalDocs: Array.isArray(raw.generalDocs) ? raw.generalDocs : [],
  };
}

export async function saveSyncMeta(meta: OfflineSyncMeta): Promise<void> {
  await idbSet(IDB_KEYS.SYNC_META, meta);
  try {
    window.localStorage.setItem(IDB_KEYS.SYNC_META, JSON.stringify(meta));
  } catch {
    // Ignore storage errors
  }
}

export function loadSyncMetaFromLocalStorage(): OfflineSyncMeta {
  if (typeof window === 'undefined') return DEFAULT_SYNC_META;
  try {
    const raw = window.localStorage.getItem(IDB_KEYS.SYNC_META);
    if (!raw) return DEFAULT_SYNC_META;
    const parsed = JSON.parse(raw) as Partial<OfflineSyncMeta>;
    return {
      localProgressDirty: Boolean(parsed.localProgressDirty),
      localProgressUpdatedAtMs: Number(parsed.localProgressUpdatedAtMs) || 0,
      lastCloudSyncAtMs: Number(parsed.lastCloudSyncAtMs) || 0,
      appDataUpdatedAtMs: Number(parsed.appDataUpdatedAtMs) || 0,
      savedSessionsUpdatedAtMs: Number(parsed.savedSessionsUpdatedAtMs) || 0,
      generalLibraryUpdatedAtMs: Number(parsed.generalLibraryUpdatedAtMs) || 0,
    };
  } catch {
    return DEFAULT_SYNC_META;
  }
}

export async function saveCachedAuthState(params: {
  profile?: UserProfile | null;
  cloudCategories?: Category[] | null;
  cloudQuestions?: Omit<Question, 'status' | 'attempts' | 'correctCount'>[] | null;
}): Promise<void> {
  if (params.profile !== undefined) {
    if (params.profile) {
      await idbSet(IDB_KEYS.CACHED_PROFILE, params.profile);
    } else {
      await idbDelete(IDB_KEYS.CACHED_PROFILE);
    }
  }
  if (params.cloudCategories !== undefined && params.cloudCategories !== null) {
    await idbSet(IDB_KEYS.CACHED_CLOUD_CATS, params.cloudCategories);
  }
  if (params.cloudQuestions !== undefined && params.cloudQuestions !== null) {
    await idbSet(IDB_KEYS.CACHED_CLOUD_QS, params.cloudQuestions);
  }
}

export async function loadCachedAuthState(): Promise<{
  profile: UserProfile | null;
  cloudCategories: Category[] | null;
  cloudQuestions: Omit<Question, 'status' | 'attempts' | 'correctCount'>[] | null;
}> {
  const [profile, cloudCategories, cloudQuestions] = await Promise.all([
    idbGet<UserProfile>(IDB_KEYS.CACHED_PROFILE),
    idbGet<Category[]>(IDB_KEYS.CACHED_CLOUD_CATS),
    idbGet<Omit<Question, 'status' | 'attempts' | 'correctCount'>[]>(IDB_KEYS.CACHED_CLOUD_QS),
  ]);
  return { profile, cloudCategories, cloudQuestions };
}

export async function loadLocalIdbSnapshot(): Promise<{
  appData: AppDataState | null;
  savedSessions: SavedSessionsMap | null;
  generalLibrary: GeneralWorkLibraryState | null;
  syncQueue: PendingSyncOp[];
  pendingDeletes: PendingDeletesMap;
  meta: OfflineSyncMeta;
}> {
  const [appData, savedSessions, generalLibrary, syncQueue, pendingDeletes, meta] =
    await Promise.all([
      idbGet<AppDataState>(IDB_KEYS.APP_DATA),
      idbGet<SavedSessionsMap>(IDB_KEYS.SAVED_SESSIONS),
      idbGet<GeneralWorkLibraryState>(IDB_KEYS.GENERAL_LIBRARY),
      loadPendingSyncQueue(),
      loadPendingDeletes(),
      idbGet<OfflineSyncMeta>(IDB_KEYS.SYNC_META),
    ]);

  return {
    appData,
    savedSessions,
    generalLibrary,
    syncQueue,
    pendingDeletes,
    meta: meta || loadSyncMetaFromLocalStorage(),
  };
}
