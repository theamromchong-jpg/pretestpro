import type {
  AppSettings,
  Category,
  ExamStats,
  GeneralWorkDocument,
  GeneralWorkFolder,
  GeneralWorkLibraryState,
  Question,
  QuestionStatus,
} from '../types/exam';

export type SyncStatusMode =
  | 'offline'
  | 'syncing'
  | 'pending'
  | 'synced'
  | 'local-only'
  | 'error';

export interface QuestionProgressState {
  status: QuestionStatus;
  attempts: number;
  correctCount: number;
}

export interface UserProgressSnapshot {
  stats: ExamStats;
  settings: AppSettings;
  questionStates: Record<string, QuestionProgressState>;
  updatedAtMs?: number;
}

export type PendingSyncOp =
  | { id: string; kind: 'progress'; createdAtMs: number }
  | { id: string; kind: 'category-upsert'; categoryId: string; category: Category; createdAtMs: number }
  | { id: string; kind: 'category-delete'; categoryId: string; createdAtMs: number }
  | { id: string; kind: 'question-upsert'; questionId: string; question: Question; ensureCategory?: Category; createdAtMs: number }
  | { id: string; kind: 'question-delete'; questionId: string; createdAtMs: number }
  | { id: string; kind: 'general-folder-upsert'; folderId: string; folder: GeneralWorkFolder; createdAtMs: number }
  | { id: string; kind: 'general-folder-delete'; folderId: string; createdAtMs: number }
  | { id: string; kind: 'general-doc-upsert'; docId: string; doc: GeneralWorkDocument; createdAtMs: number }
  | { id: string; kind: 'general-doc-delete'; docId: string; createdAtMs: number };

export interface PendingDeletesMap {
  categories: string[];
  questions: string[];
  generalFolders: string[];
  generalDocs: string[];
}

export const EMPTY_PENDING_DELETES: PendingDeletesMap = {
  categories: [],
  questions: [],
  generalFolders: [],
  generalDocs: [],
};

export const MAX_CLOUD_GENERAL_DOC_BYTES = 850_000;

/**
 * Detects offline or transient network/availability errors so offline writes
 * are safely queued rather than crashing the React ErrorBoundary.
 * Never swallows permission-denied or validation errors.
 */
export function isOfflineOrTransientError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  const msg =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : JSON.stringify(error ?? '');
  const lower = msg.toLowerCase();

  if (
    lower.includes('permission-denied') ||
    lower.includes('missing or insufficient permissions')
  ) {
    return false;
  }

  return (
    lower.includes('client is offline') ||
    lower.includes('unavailable') ||
    lower.includes('network-request-failed') ||
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('deadline-exceeded') ||
    lower.includes('could not reach cloud firestore') ||
    lower.includes('backend didn\'t respond') ||
    lower.includes('offline')
  );
}

const STATUS_RANK: Record<QuestionStatus, number> = {
  unlearned: 0,
  review: 1,
  learned: 2,
};

/**
 * Non-destructive merge between local and cloud study progress.
 * Never erases attempts, correct counts, or learned status made offline or before sign-in.
 */
export function mergeUserProgress(
  local: UserProgressSnapshot,
  cloud: UserProgressSnapshot | null,
  localDirty: boolean
): { merged: UserProgressSnapshot; needsCloudPush: boolean } {
  if (!cloud) {
    const hasLocalProgress =
      local.stats.totalAnswered > 0 ||
      Object.keys(local.questionStates).length > 0 ||
      localDirty;
    return {
      merged: local,
      needsCloudPush: hasLocalProgress,
    };
  }

  const allQuestionIds = new Set<string>([
    ...Object.keys(local.questionStates),
    ...Object.keys(cloud.questionStates),
  ]);

  const mergedStates: Record<string, QuestionProgressState> = {};
  let localHadNewer = false;

  for (const qId of allQuestionIds) {
    const l = local.questionStates[qId];
    const c = cloud.questionStates[qId];
    if (l && !c) {
      mergedStates[qId] = { ...l };
      localHadNewer = true;
      continue;
    }
    if (!l && c) {
      mergedStates[qId] = { ...c };
      continue;
    }
    if (l && c) {
      const lAttempts = Math.max(0, Math.floor(l.attempts));
      const cAttempts = Math.max(0, Math.floor(c.attempts));
      const lCorrect = Math.max(0, Math.floor(l.correctCount));
      const cCorrect = Math.max(0, Math.floor(c.correctCount));
      const lRank = STATUS_RANK[l.status] ?? 0;
      const cRank = STATUS_RANK[c.status] ?? 0;

      if (
        lAttempts > cAttempts ||
        (lAttempts === cAttempts && lCorrect > cCorrect) ||
        (lAttempts === cAttempts && lCorrect === cCorrect && lRank > cRank)
      ) {
        mergedStates[qId] = {
          status: l.status,
          attempts: lAttempts,
          correctCount: lCorrect,
        };
        localHadNewer = true;
      } else {
        mergedStates[qId] = {
          status: c.status,
          attempts: cAttempts,
          correctCount: cCorrect,
        };
      }
    }
  }

  const localAnswered = Math.max(0, Math.floor(local.stats.totalAnswered));
  const cloudAnswered = Math.max(0, Math.floor(cloud.stats.totalAnswered));
  const localCorrect = Math.max(0, Math.floor(local.stats.totalCorrect));
  const cloudCorrect = Math.max(0, Math.floor(cloud.stats.totalCorrect));

  const totalAnswered = Math.max(localAnswered, cloudAnswered);
  const totalCorrect = Math.min(totalAnswered, Math.max(localCorrect, cloudCorrect));

  if (localAnswered > cloudAnswered || localCorrect > cloudCorrect) {
    localHadNewer = true;
  }

  const localIsNewer =
    localDirty || (local.updatedAtMs ?? 0) > (cloud.updatedAtMs ?? 0);
  const mergedSettings: AppSettings = localIsNewer ? { ...local.settings } : { ...cloud.settings };
  const settingsDiffer =
    mergedSettings.darkMode !== cloud.settings.darkMode ||
    mergedSettings.soundEnabled !== cloud.settings.soundEnabled;

  return {
    merged: {
      stats: { totalAnswered, totalCorrect },
      settings: mergedSettings,
      questionStates: mergedStates,
      updatedAtMs: Math.max(local.updatedAtMs ?? 0, cloud.updatedAtMs ?? 0),
    },
    needsCloudPush: localHadNewer || (localDirty && settingsDiffer),
  };
}

/**
 * Merges cloud categories with local-only categories (excluding pending deletes).
 */
export function mergeCategories(
  local: Category[],
  cloud: Category[],
  pendingDeletes: string[] = []
): Category[] {
  const deletedSet = new Set(pendingDeletes);
  const map = new Map<string, Category>();

  for (const cat of cloud) {
    if (!deletedSet.has(cat.id)) {
      map.set(cat.id, cat);
    }
  }
  for (const cat of local) {
    if (!deletedSet.has(cat.id) && !map.has(cat.id)) {
      map.set(cat.id, cat);
    }
  }
  return Array.from(map.values());
}

/**
 * Merges cloud questions with local-only questions (excluding pending deletes),
 * preserving local or merged progress stats without wiping offline answers.
 */
export function mergeQuestions(
  local: Question[],
  cloud: Omit<Question, 'status' | 'attempts' | 'correctCount'>[],
  cloudQuestionStates: Record<string, QuestionProgressState>,
  pendingDeletes: string[] = []
): Question[] {
  const deletedSet = new Set(pendingDeletes);
  const localById = new Map<string, Question>();
  for (const q of local) {
    localById.set(q.id, q);
  }

  const merged: Question[] = [];
  const seen = new Set<string>();

  for (const cq of cloud) {
    if (deletedSet.has(cq.id)) continue;
    seen.add(cq.id);
    const lq = localById.get(cq.id);
    const cs = cloudQuestionStates[cq.id];

    const lAttempts = lq?.attempts ?? 0;
    const cAttempts = cs?.attempts ?? 0;
    const useLocalProgress =
      lq &&
      (lAttempts > cAttempts ||
        (lAttempts === cAttempts && (lq.correctCount ?? 0) > (cs?.correctCount ?? 0)) ||
        (lAttempts === cAttempts &&
          (lq.correctCount ?? 0) === (cs?.correctCount ?? 0) &&
          (STATUS_RANK[lq.status] ?? 0) > (STATUS_RANK[cs?.status ?? 'unlearned'] ?? 0)));

    // Keep fresher local question content if user edited it offline
    const useLocalContent =
      lq &&
      typeof lq.updatedAtMs === 'number' &&
      lq.updatedAtMs > (cq.updatedAtMs ?? 0);

    merged.push({
      ...(useLocalContent ? lq : cq),
      status: useLocalProgress ? lq.status : cs?.status || lq?.status || 'unlearned',
      attempts: useLocalProgress ? lAttempts : cAttempts || lAttempts,
      correctCount: useLocalProgress
        ? lq.correctCount
        : Math.max(cs?.correctCount ?? 0, lq?.correctCount ?? 0),
    });
  }

  // Keep any local-only questions not yet present on cloud
  for (const lq of local) {
    if (deletedSet.has(lq.id) || seen.has(lq.id)) continue;
    merged.push(lq);
  }

  return merged;
}

/**
 * Merges local and cloud General Workspace libraries using latest updatedAtMs wins.
 * Guarantees documents created offline on this device are never lost on sync.
 */
export function mergeGeneralLibraries(
  local: GeneralWorkLibraryState,
  cloud: GeneralWorkLibraryState,
  pendingDocDeletes: string[] = [],
  pendingFolderDeletes: string[] = []
): {
  merged: GeneralWorkLibraryState;
  foldersToPush: GeneralWorkFolder[];
  docsToPush: GeneralWorkDocument[];
} {
  const deletedDocs = new Set(pendingDocDeletes);
  const deletedFolders = new Set(pendingFolderDeletes);

  const folderMap = new Map<string, GeneralWorkFolder>();
  const cloudFolderMap = new Map<string, GeneralWorkFolder>();
  for (const f of cloud.folders) {
    if (deletedFolders.has(f.id)) continue;
    cloudFolderMap.set(f.id, f);
    folderMap.set(f.id, f);
  }

  const foldersToPush: GeneralWorkFolder[] = [];
  for (const lf of local.folders) {
    if (deletedFolders.has(lf.id)) continue;
    const cf = cloudFolderMap.get(lf.id);
    if (!cf) {
      folderMap.set(lf.id, lf);
      if (lf.id !== 'folder_default') {
        foldersToPush.push(lf);
      }
    } else if (lf.updatedAtMs > cf.updatedAtMs) {
      folderMap.set(lf.id, lf);
      foldersToPush.push(lf);
    }
  }

  const docMap = new Map<string, GeneralWorkDocument>();
  const cloudDocMap = new Map<string, GeneralWorkDocument>();
  for (const d of cloud.documents) {
    if (deletedDocs.has(d.id)) continue;
    cloudDocMap.set(d.id, d);
    docMap.set(d.id, d);
  }

  const docsToPush: GeneralWorkDocument[] = [];
  for (const ld of local.documents) {
    if (deletedDocs.has(ld.id)) continue;
    const cd = cloudDocMap.get(ld.id);
    if (!cd) {
      docMap.set(ld.id, ld);
      docsToPush.push(ld);
    } else if (ld.updatedAtMs > cd.updatedAtMs) {
      docMap.set(ld.id, ld);
      docsToPush.push(ld);
    }
  }

  const documents = Array.from(docMap.values()).sort(
    (a, b) => b.updatedAtMs - a.updatedAtMs
  );

  return {
    merged: {
      folders: Array.from(folderMap.values()),
      documents,
    },
    foldersToPush,
    docsToPush,
  };
}

/**
 * Compacts a GeneralWorkDocument session JSON to safely fit under Firestore's 1 MB limit.
 * Full lossless drawings & images always remain intact inside local IndexedDB.
 */
export function prepareGeneralDocForCloudSync(doc: GeneralWorkDocument): {
  id: string;
  folderId: string;
  title: string;
  presetId: string;
  sectionCount: number;
  pageCount: number;
  createdAtMs: number;
  updatedAtMs: number;
  payloadJson: string;
  payloadStrippedMedia: boolean;
} {
  let payloadJson = JSON.stringify(doc.session);
  let payloadStrippedMedia = false;

  if (payloadJson.length > MAX_CLOUD_GENERAL_DOC_BYTES) {
    payloadStrippedMedia = true;
    const strippedSession = {
      ...doc.session,
      pageDrawings: undefined,
      pageElements: doc.session.pageElements
        ? Object.fromEntries(
            Object.entries(doc.session.pageElements).map(([k, els]) => [
              k,
              els.map((el) =>
                el.type === 'image' && el.src.length > 4000
                  ? { ...el, src: '' }
                  : el
              ),
            ])
          )
        : undefined,
    };
    payloadJson = JSON.stringify(strippedSession);
  }

  if (payloadJson.length > MAX_CLOUD_GENERAL_DOC_BYTES) {
    payloadStrippedMedia = true;
    const minimalSession = {
      mode: doc.session.mode,
      workspaceMode: doc.session.workspaceMode,
      folderId: doc.session.folderId,
      generalDocId: doc.session.generalDocId,
      questionIds: doc.session.questionIds.slice(0, 100),
      generalDocuments: (doc.session.generalDocuments || []).slice(0, 100).map((q) => ({
        ...q,
        explanation: q.explanation.slice(0, 2000),
      })),
      generalTitle: doc.session.generalTitle,
      currentIndex: doc.session.currentIndex,
      showSolution: doc.session.showSolution,
      pageCounts: doc.session.pageCounts,
      activePageIndex: doc.session.activePageIndex,
      paperStyle: doc.session.paperStyle,
      paperBackground: doc.session.paperBackground,
      paperSize: doc.session.paperSize,
      remainingSeconds: doc.session.remainingSeconds,
      savedAtMs: doc.session.savedAtMs,
    };
    payloadJson = JSON.stringify(minimalSession);
  }

  return {
    id: doc.id.slice(0, 128),
    folderId: doc.folderId.slice(0, 128),
    title: doc.title.slice(0, 200) || 'ឯកសារការងារទូទៅ',
    presetId: doc.presetId || '',
    sectionCount: Math.max(1, Math.floor(doc.sectionCount || 1)),
    pageCount: Math.max(1, Math.floor(doc.pageCount || 1)),
    createdAtMs: Math.max(0, Math.floor(doc.createdAtMs || Date.now())),
    updatedAtMs: Math.max(0, Math.floor(doc.updatedAtMs || Date.now())),
    payloadJson: payloadJson.slice(0, 900_000),
    payloadStrippedMedia,
  };
}

/**
 * Generates a deduplicated key for collapsing redundant queued operations.
 */
function getSyncOpKey(op: PendingSyncOp): string {
  switch (op.kind) {
    case 'progress':
      return 'progress';
    case 'category-upsert':
    case 'category-delete':
      return `category:${op.categoryId}`;
    case 'question-upsert':
    case 'question-delete':
      return `question:${op.questionId}`;
    case 'general-folder-upsert':
    case 'general-folder-delete':
      return `gfolder:${op.folderId}`;
    case 'general-doc-upsert':
    case 'general-doc-delete':
      return `gdoc:${op.docId}`;
  }
}

export function enqueueSyncOp(
  queue: PendingSyncOp[],
  nextOp: PendingSyncOp
): PendingSyncOp[] {
  const key = getSyncOpKey(nextOp);
  const filtered = queue.filter((existing) => getSyncOpKey(existing) !== key);
  return [...filtered, nextOp];
}

export function dedupeSyncQueue(queue: PendingSyncOp[]): PendingSyncOp[] {
  const map = new Map<string, PendingSyncOp>();
  for (const op of queue) {
    map.set(getSyncOpKey(op), op);
  }
  return Array.from(map.values()).sort((a, b) => a.createdAtMs - b.createdAtMs);
}
