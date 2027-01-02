import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import * as XLSX from 'xlsx';
import { DEFAULT_CATEGORIES, DEFAULT_QUESTIONS } from './data/defaultQuestions';
import {
  adminUpdateUserAccess,
  auth,
  batchAssignCategoryInFirestore,
  batchImportToFirestore,
  batchRenameSubjectInFirestore,
  createCategoryInFirestore,
  createQuestionInFirestore,
  deleteActivityLogInFirestore,
  deleteCategoryInFirestore,
  deleteGeneralDocInFirestore,
  deleteGeneralFolderInFirestore,
  deleteQuestionInFirestore,
  deleteUsageLogInFirestore,
  deleteUsageLogsBatchInFirestore,
  ensureUserProfile,
  fetchUserActivityLogsFromFirestore,
  fetchUserGamificationFromFirestore,
  fetchUserGeneralLibraryFromFirestore,
  fetchUserUsageLogsFromFirestore,
  saveMergedUserProgressToFirestore,
  saveUserGamificationToFirestore,
  saveUserProgressToFirestore,
  seedDefaultsToFirestore,
  signInWithGoogle,
  signOutUser,
  submitAccessRequest,
  subscribeAllUsersForAdmin,
  subscribePublicCategories,
  subscribePublicQuestions,
  subscribeUserProfile,
  subscribeUserProgress,
  updateCategoryInFirestore,
  updateQuestionInFirestore,
  upsertActivityLogInFirestore,
  upsertGeneralDocInFirestore,
  upsertGeneralFolderInFirestore,
  upsertUsageLogInFirestore,
  fetchOfficialCompetitionsFromFirestore,
  upsertOfficialCompetitionInFirestore,
  deleteOfficialCompetitionInFirestore,
  upsertCompetitionEntryInFirestore,
  fetchUserCompetitionAwardsFromFirestore,
  upsertCompetitionAwardInFirestore,
  deleteCompetitionAwardInFirestore,
} from './firebase';
import type {
  AccessStatus,
  AppDataState,
  BankSubTabId,
  Category,
  ConfirmDialogState,
  ExamResultSummary,
  PenWorkspaceMode,
  Question,
  QuestionStatus,
  SavedExamSession,
  SavedMcqSession,
  SavedPenSession,
  SavedSessionsMap,
  SessionMode,
  TabId,
  TimerCommand,
  ToastKind,
  ToastMessage,
  UserProfile,
  UserRole,
} from './types/exam';
import {
  SAVED_SESSIONS_STORAGE_KEY,
  assignQuestionsToCategory,
  buildExcelExportRows,
  buildReviewLaunchBatch,
  canModifyQuestionRecord,
  moveQuestionsToSubject,
  parseSavedSessionsMap,
  removeSavedSession,
  renameSubjectInQuestions,
  upsertSavedSession,
} from './utils/examLogic';
import {
  GENERAL_LIBRARY_CHANGED_EVENT,
  GENERAL_LIBRARY_SYNCED_EVENT,
  hydrateGeneralLibraryCache,
  loadGeneralLibrary,
  persistGeneralLibrary,
  saveDocumentToGeneralLibrary,
} from './utils/generalWorkspace';
import type { GeneralWorkLibraryState } from './types/exam';
import {
  DEFAULT_SYNC_META,
  loadCachedAuthState,
  loadLocalIdbSnapshot,
  loadSyncMetaFromLocalStorage,
  requestPersistentOfflineStorage,
  saveAppDataToIdb,
  saveCachedAuthState,
  savePendingDeletes,
  savePendingSyncQueue,
  saveSavedSessionsToIdb,
  saveSyncMeta,
  type OfflineSyncMeta,
} from './utils/offlineStore';
import {
  EMPTY_PENDING_DELETES,
  dedupeSyncQueue,
  enqueueSyncOp,
  isOfflineOrTransientError,
  mergeCategories,
  mergeGeneralLibraries,
  mergeQuestions,
  mergeUserProgress,
  type PendingDeletesMap,
  type PendingSyncOp,
  type QuestionProgressState,
  type SyncStatusMode,
  type UserProgressSnapshot,
} from './utils/offlineSync';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { playSoundEffect, type SoundEffect } from './utils/sound';
import { TopNav } from './components/TopNav';
import { FloatingTimerWidget } from './components/FloatingTimerWidget';
import { FloatingCalculator } from './components/FloatingCalculator';
import { ConfirmModal } from './components/ConfirmModal';
import { ExitSessionModal } from './components/ExitSessionModal';
import { ToastContainer } from './components/ToastContainer';
import { DashboardView } from './components/DashboardView';
import { McqPracticeView, type ActiveMcqSessionHandle } from './components/McqPracticeView';
import { PenPracticeView, type ActivePenSessionHandle } from './components/PenPracticeView';
import { TimedExamView, type ActiveExamSessionHandle } from './components/TimedExamView';
import { MistakesView } from './components/MistakesView';
import { ProgressAnalyticsView } from './components/ProgressAnalyticsView';
import { CelebrationModal } from './components/CelebrationModal';
import { CertificateModal } from './components/CertificateModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { QuestionBankView } from './components/QuestionBankView';
import {
  PdfBookStudioModal,
  type PdfBookInitialPreset,
} from './components/PdfBookStudioModal';
import { TvDisplayView } from './components/TvDisplayView';
import {
  parseTvDisplayLaunchFromLocation,
  type TvDisplayLaunchMode,
} from './utils/tvCast';
import {
  MAX_CLOUD_MEDAL_IDS,
  MAX_LOCAL_ACTIVITY_LOGS,
  calculateExamXp,
  calculateStudyXp,
  calculateWorkXp,
  loadActivityLogs,
  loadGamificationState,
  makeSafeActivityId,
  mergeActivityLogs,
  persistActivityLogs,
  persistGamificationState,
  recomputeGamificationFromLogs,
  sanitizeActivityLog,
  type ActivityLogEntry,
  type GamificationState,
  type PraiseEvent,
} from './utils/activityTracker';
import {
  buildCertificateCode,
  evaluateCompetitionAward,
  loadLocalCompetitionAwards,
  loadLocalCompetitionProgressMap,
  loadLocalSoloCompetitions,
  makeSafeCompetitionId,
  mergeCompetitionAwards,
  saveLocalCompetitionAwards,
  saveLocalCompetitionProgressMap,
  saveLocalSoloCompetitions,
  type CompetitionAwardRecord,
  type CompetitionProgram,
  type CompetitionUserProgress,
} from './utils/competitionEngine';
import {
  MAX_LOCAL_USAGE_LOGS,
  MIN_USAGE_SESSION_SEC,
  loadUsageLogs,
  makeSafeUsageId,
  mergeUsageLogs,
  persistUsageLogs,
  sanitizeUsageLog,
  type UsageLogEntry,
  type UsageSectionId,
} from './utils/usageTracker';

const STORAGE_KEY = 'exam_prep_pro_data_v1';

type ActiveSessionHandle =
  | ActiveMcqSessionHandle
  | ActivePenSessionHandle
  | ActiveExamSessionHandle;

function loadSavedSessions(): SavedSessionsMap {
  if (typeof window === 'undefined') return {};
  return parseSavedSessionsMap(window.localStorage.getItem(SAVED_SESSIONS_STORAGE_KEY));
}

function persistSavedSessions(map: SavedSessionsMap): void {
  if (typeof window === 'undefined') return;
  // Always save full lossless sessions (including heavy pen drawings & paper answers) to IndexedDB
  void saveSavedSessionsToIdb(map);
  try {
    window.localStorage.setItem(SAVED_SESSIONS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Fallback without heavy pen canvas drawings only in localStorage (IndexedDB keeps full copy)
    try {
      const lite: SavedSessionsMap = {
        ...map,
        pen: map.pen ? { ...map.pen, pageDrawings: undefined } : undefined,
        pen_general: map.pen_general
          ? { ...map.pen_general, pageDrawings: undefined }
          : undefined,
        exam: map.exam ? { ...map.exam, paperAnswers: undefined } : undefined,
      };
      window.localStorage.setItem(SAVED_SESSIONS_STORAGE_KEY, JSON.stringify(lite));
    } catch {
      // Ignore unrecoverable localStorage quota errors (IndexedDB retains full data)
    }
  }
}

function buildProgressSnapshot(
  state: AppDataState,
  updatedAtMs?: number
): UserProgressSnapshot {
  const questionStates: Record<string, QuestionProgressState> = {};
  for (const q of state.questions) {
    if (q.status !== 'unlearned' || q.attempts > 0 || q.correctCount > 0) {
      questionStates[q.id] = {
        status: q.status,
        attempts: Math.max(0, Math.floor(q.attempts)),
        correctCount: Math.max(0, Math.floor(q.correctCount)),
      };
    }
  }
  return {
    stats: state.stats,
    settings: state.settings,
    questionStates,
    updatedAtMs,
  };
}

function makeOpId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function loadInitialState(): AppDataState {
  const fallback: AppDataState = {
    categories: DEFAULT_CATEGORIES,
    questions: DEFAULT_QUESTIONS,
    stats: { totalAnswered: 0, totalCorrect: 0 },
    settings: { soundEnabled: true, darkMode: false },
  };

  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AppDataState>;
    return {
      categories:
        Array.isArray(parsed.categories) && parsed.categories.length > 0
          ? parsed.categories
          : DEFAULT_CATEGORIES,
      questions:
        Array.isArray(parsed.questions) && parsed.questions.length > 0
          ? parsed.questions
          : DEFAULT_QUESTIONS,
      stats: {
        totalAnswered: parsed.stats?.totalAnswered ?? 0,
        totalCorrect: parsed.stats?.totalCorrect ?? 0,
      },
      settings: {
        soundEnabled:
          typeof parsed.settings?.soundEnabled === 'boolean'
            ? parsed.settings.soundEnabled
            : true,
        darkMode:
          typeof parsed.settings?.darkMode === 'boolean'
            ? parsed.settings.darkMode
            : false,
      },
    };
  } catch {
    return fallback;
  }
}

export default function App() {
  const [tvLaunchMode, setTvLaunchMode] = useState<TvDisplayLaunchMode>(() =>
    typeof window !== 'undefined'
      ? parseTvDisplayLaunchFromLocation(window.location.pathname, window.location.search)
      : { mode: 'none' }
  );
  const [appData, setAppData] = useState<AppDataState>(() => loadInitialState());
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [bankSubTab, setBankSubTab] = useState<BankSubTabId>('list');

  // Firebase Auth & RBAC State
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [adminUsers, setAdminUsers] = useState<UserProfile[]>([]);
  const [cloudCategories, setCloudCategories] = useState<Category[] | null>(null);
  const [cloudQuestions, setCloudQuestions] = useState<
    Omit<Question, 'status' | 'attempts' | 'correctCount'>[] | null
  >(null);
  const [cloudQuestionStates, setCloudQuestionStates] = useState<
    Record<string, { status: QuestionStatus; attempts: number; correctCount: number }>
  >({});
  const [asyncError, setAsyncError] = useState<Error | null>(null);

  // Cross-view session launchers (from Mistakes Review)
  const [mcqOverride, setMcqOverride] = useState<{
    questions: Question[];
    token: number;
    forceShuffleOptions?: boolean;
  } | null>(null);
  const [penOverride, setPenOverride] = useState<{
    questions: Question[];
    token: number;
  } | null>(null);
  const [penEntryMode, setPenEntryMode] = useState<{
    mode: PenWorkspaceMode;
    token: number;
  } | null>(null);

  // Floating widgets (timer stays hidden at startup until user starts learning/exam)
  const [calcOpen, setCalcOpen] = useState<boolean>(false);
  const [timerVisible, setTimerVisible] = useState<boolean>(false);
  const [timerCommand, setTimerCommand] = useState<TimerCommand | null>(null);
  const [pauseSignal, setPauseSignal] = useState<number>(0);
  const [timerContext, setTimerContext] = useState<'idle' | 'mcq' | 'pen' | 'exam'>(
    'idle'
  );
  const [examAutoSubmitSignal, setExamAutoSubmitSignal] = useState<number>(0);

  // Notifications & Modals
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState>({
    open: false,
    title: '',
    description: '',
    onConfirm: null,
  });

  // Saved sessions & Exit Confirmation Modal
  const [savedSessions, setSavedSessions] = useState<SavedSessionsMap>(() =>
    loadSavedSessions()
  );
  const [exitPrompt, setExitPrompt] = useState<{
    open: boolean;
    mode: SessionMode | null;
    targetTab: TabId | null;
  }>({ open: false, mode: null, targetTab: null });
  const [pdfStudioState, setPdfStudioState] = useState<{
    open: boolean;
    preset: PdfBookInitialPreset | null;
  }>({ open: false, preset: null });

  const isOnline = useOnlineStatus();
  const [syncStatus, setSyncStatus] = useState<SyncStatusMode | 'idle'>('idle');
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);

  // Activity Tracking & Gamification State
  const [activityLogs, setActivityLogs] = useState<ActivityLogEntry[]>(() =>
    loadActivityLogs()
  );
  const [gamification, setGamification] = useState<GamificationState>(() =>
    loadGamificationState()
  );
  const [praiseEvent, setPraiseEvent] = useState<PraiseEvent | null>(null);

  // Competition Mode State (solo local + official Admin Cloud + awards/certificates)
  const [soloCompetitions, setSoloCompetitions] = useState<CompetitionProgram[]>(() =>
    loadLocalSoloCompetitions()
  );
  const [officialCompetitions, setOfficialCompetitions] = useState<CompetitionProgram[]>([]);
  const [competitionProgressMap, setCompetitionProgressMap] = useState<
    Record<string, CompetitionUserProgress>
  >(() => loadLocalCompetitionProgressMap());
  const [competitionAwards, setCompetitionAwards] = useState<CompetitionAwardRecord[]>(() =>
    loadLocalCompetitionAwards()
  );
  const [certificateTarget, setCertificateTarget] = useState<CompetitionAwardRecord | null>(
    null
  );
  const competitionAwardsRef = useRef(competitionAwards);
  competitionAwardsRef.current = competitionAwards;
  const competitionProgressRef = useRef(competitionProgressMap);
  competitionProgressRef.current = competitionProgressMap;

  // Per-Section App Usage History State
  const [usageLogs, setUsageLogs] = useState<UsageLogEntry[]>(() => loadUsageLogs());
  const [penWorkspaceMode, setPenWorkspaceMode] = useState<PenWorkspaceMode>('study');

  const activeSessionRef = useRef<ActiveSessionHandle | null>(null);
  const timerSecondsLeftRef = useRef<number>(900);

  const progressSaveTimerRef = useRef<number | null>(null);
  const syncedResetTimerRef = useRef<number | null>(null);
  const syncQueueRef = useRef<PendingSyncOp[]>([]);
  const pendingDeletesRef = useRef<PendingDeletesMap>(EMPTY_PENDING_DELETES);
  const syncMetaRef = useRef<OfflineSyncMeta>(loadSyncMetaFromLocalStorage());
  const localEditRevisionRef = useRef<number>(0);
  const appDataRef = useRef<AppDataState>(appData);
  const cloudQuestionStatesRef = useRef<Record<string, QuestionProgressState>>({});
  const prevGeneralLibraryRef = useRef<GeneralWorkLibraryState>(loadGeneralLibrary());
  const activityLogsRef = useRef<ActivityLogEntry[]>(activityLogs);
  const gamificationRef = useRef<GamificationState>(gamification);
  const usageLogsRef = useRef<UsageLogEntry[]>(usageLogs);
  const activeVisitRef = useRef<{
    section: UsageSectionId;
    startedAtMs: number;
    activeStartMs: number | null;
    accumulatedMs: number;
  } | null>(null);
  const lastGeneralLogAtRef = useRef<Record<string, number>>({});
  const isFlushingRef = useRef<boolean>(false);
  const hasHydratedIdbRef = useRef<boolean>(false);

  appDataRef.current = appData;
  cloudQuestionStatesRef.current = cloudQuestionStates;
  activityLogsRef.current = activityLogs;
  gamificationRef.current = gamification;
  usageLogsRef.current = usageLogs;

  if (asyncError) {
    throw asyncError;
  }

  const showSyncedBriefly = useCallback(() => {
    if (syncedResetTimerRef.current) {
      window.clearTimeout(syncedResetTimerRef.current);
    }
    setSyncStatus('synced');
    syncedResetTimerRef.current = window.setTimeout(() => {
      setSyncStatus('idle');
    }, 3800);
  }, []);

  const persistSyncQueueState = useCallback((nextQueue: PendingSyncOp[]) => {
    const deduped = dedupeSyncQueue(nextQueue);
    syncQueueRef.current = deduped;
    setPendingSyncCount(deduped.length);
    void savePendingSyncQueue(deduped);
  }, []);

  const enqueuePendingOp = useCallback(
    (op: PendingSyncOp) => {
      const next = enqueueSyncOp(syncQueueRef.current, op);
      persistSyncQueueState(next);
    },
    [persistSyncQueueState]
  );

  const recordPendingDelete = useCallback(
    (bucket: keyof PendingDeletesMap, id: string) => {
      const current = pendingDeletesRef.current[bucket];
      if (current.includes(id)) return;
      const next: PendingDeletesMap = {
        ...pendingDeletesRef.current,
        [bucket]: [...current, id],
      };
      pendingDeletesRef.current = next;
      void savePendingDeletes(next);
    },
    []
  );

  const clearPendingDelete = useCallback(
    (bucket: keyof PendingDeletesMap, id: string) => {
      const current = pendingDeletesRef.current[bucket];
      if (!current.includes(id)) return;
      const next: PendingDeletesMap = {
        ...pendingDeletesRef.current,
        [bucket]: current.filter((x) => x !== id),
      };
      pendingDeletesRef.current = next;
      void savePendingDeletes(next);
    },
    []
  );

  const updateSyncMeta = useCallback((patch: Partial<OfflineSyncMeta>) => {
    const next: OfflineSyncMeta = {
      ...syncMetaRef.current,
      ...patch,
    };
    syncMetaRef.current = next;
    void saveSyncMeta(next);
  }, []);

  const handleFirestoreMutationError = useCallback(
    (err: unknown, fallbackOp?: PendingSyncOp) => {
      if (isOfflineOrTransientError(err)) {
        if (fallbackOp) {
          enqueuePendingOp(fallbackOp);
        }
        setSyncStatus(
          typeof navigator !== 'undefined' && navigator.onLine === false
            ? 'offline'
            : 'pending'
        );
        return;
      }
      setAsyncError(err instanceof Error ? err : new Error(String(err)));
    },
    [enqueuePendingOp]
  );

  const notify = useCallback((message: string, kind: ToastKind = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, kind }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  // Request persistent storage & hydrate full lossless offline data from IndexedDB on startup
  useEffect(() => {
    let cancelled = false;
    void requestPersistentOfflineStorage();

    void Promise.all([loadLocalIdbSnapshot(), loadCachedAuthState()]).then(
      ([snapshot, cachedAuth]) => {
        if (cancelled) return;
        hasHydratedIdbRef.current = true;

        syncQueueRef.current = dedupeSyncQueue(snapshot.syncQueue);
        setPendingSyncCount(syncQueueRef.current.length);
        pendingDeletesRef.current = snapshot.pendingDeletes;
        syncMetaRef.current = snapshot.meta || DEFAULT_SYNC_META;

        if (snapshot.savedSessions && Object.keys(snapshot.savedSessions).length > 0) {
          setSavedSessions((prev) => {
            const merged: SavedSessionsMap = { ...prev };
            for (const key of ['mcq', 'pen', 'pen_general', 'exam'] as const) {
              const idbEntry = snapshot.savedSessions?.[key];
              const localEntry = prev[key];
              if (idbEntry && (!localEntry || idbEntry.savedAtMs >= localEntry.savedAtMs)) {
                (merged as Record<string, unknown>)[key] = idbEntry;
              }
            }
            return merged;
          });
        }

        if (snapshot.generalLibrary && snapshot.generalLibrary.folders.length > 0) {
          const currentLocalLib = loadGeneralLibrary();
          const { merged } = mergeGeneralLibraries(
            snapshot.generalLibrary,
            currentLocalLib,
            snapshot.pendingDeletes.generalDocs,
            snapshot.pendingDeletes.generalFolders
          );
          hydrateGeneralLibraryCache(merged);
          prevGeneralLibraryRef.current = merged;
          window.dispatchEvent(
            new CustomEvent<GeneralWorkLibraryState>(GENERAL_LIBRARY_SYNCED_EVENT, {
              detail: merged,
            })
          );
        }

        if (snapshot.appData && localEditRevisionRef.current === 0) {
          setAppData((prev) => {
            const idbProgress = buildProgressSnapshot(
              snapshot.appData!,
              snapshot.meta.localProgressUpdatedAtMs
            );
            const prevProgress = buildProgressSnapshot(prev, 0);
            const { merged } = mergeUserProgress(prevProgress, idbProgress, false);
            const useIdbCatalog =
              snapshot.meta.appDataUpdatedAtMs >= (syncMetaRef.current.appDataUpdatedAtMs || 0) &&
              snapshot.appData!.questions.length >= prev.questions.length;
            const baseCategories = useIdbCatalog
              ? snapshot.appData!.categories
              : prev.categories;
            const baseQuestions = useIdbCatalog
              ? snapshot.appData!.questions
              : prev.questions;
            return {
              ...prev,
              categories:
                baseCategories.length > 0 ? baseCategories : prev.categories,
              questions: baseQuestions.map((q) => {
                const st = merged.questionStates[q.id];
                return st ? { ...q, ...st } : q;
              }),
              stats: merged.stats,
              settings:
                snapshot.meta.localProgressUpdatedAtMs > 0
                  ? snapshot.appData!.settings
                  : prev.settings,
            };
          });
        }

        if (cachedAuth.profile && navigator.onLine === false) {
          setUserProfile((prev) => prev || cachedAuth.profile);
        }
        if (cachedAuth.cloudCategories && navigator.onLine === false) {
          setCloudCategories((prev) => prev || cachedAuth.cloudCategories);
        }
        if (cachedAuth.cloudQuestions && navigator.onLine === false) {
          setCloudQuestions((prev) => prev || cachedAuth.cloudQuestions);
        }
      }
    );

    return () => {
      cancelled = true;
    };
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        setUserProfile(null);
        setAdminUsers([]);
        setCloudCategories(null);
        setCloudQuestions(null);
        setAuthReady(true);
        return;
      }

      try {
        const profile = await ensureUserProfile(fbUser);
        setUserProfile(profile);
        void saveCachedAuthState({ profile });
      } catch (err) {
        if (isOfflineOrTransientError(err)) {
          const cached = await loadCachedAuthState();
          if (cached.profile && cached.profile.uid === fbUser.uid) {
            setUserProfile(cached.profile);
          }
          setSyncStatus('offline');
        } else {
          setAsyncError(err instanceof Error ? err : new Error(String(err)));
        }
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  const uid = firebaseUser?.uid || null;
  const isAdmin = userProfile?.role === 'admin';
  const hasBankAccess =
    Boolean(userProfile) &&
    (userProfile?.role === 'admin' || userProfile?.accessStatus === 'approved');

  // Firestore Subscriptions (only when authenticated)
  useEffect(() => {
    if (!authReady || !uid) return;

    const unsubProfile = subscribeUserProfile(
      uid,
      (profile) => {
        if (profile) {
          setUserProfile(profile);
          void saveCachedAuthState({ profile });
        }
      },
      (err) => {
        if (isOfflineOrTransientError(err)) {
          setSyncStatus('offline');
          return;
        }
        setAsyncError(err);
      }
    );

    const unsubCats = subscribePublicCategories(
      (cats) => {
        setCloudCategories(cats);
        void saveCachedAuthState({ cloudCategories: cats });
      },
      (err) => {
        if (isOfflineOrTransientError(err)) {
          setSyncStatus('offline');
          return;
        }
        setAsyncError(err);
      }
    );

    const unsubQuestions = subscribePublicQuestions(
      (qs) => {
        setCloudQuestions(qs);
        void saveCachedAuthState({ cloudQuestions: qs });
      },
      (err) => {
        if (isOfflineOrTransientError(err)) {
          setSyncStatus('offline');
          return;
        }
        setAsyncError(err);
      }
    );

    const unsubProgress = subscribeUserProgress(
      uid,
      (cloudProgress) => {
        const localSnapshot = buildProgressSnapshot(
          appDataRef.current,
          syncMetaRef.current.localProgressUpdatedAtMs
        );
        const { merged, needsCloudPush } = mergeUserProgress(
          localSnapshot,
          cloudProgress,
          syncMetaRef.current.localProgressDirty
        );

        setCloudQuestionStates(merged.questionStates);
        setAppData((prev) => ({
          ...prev,
          stats: merged.stats,
          settings: merged.settings,
          questions: prev.questions.map((q) => {
            const st = merged.questionStates[q.id];
            return st
              ? {
                  ...q,
                  status: st.status,
                  attempts: st.attempts,
                  correctCount: st.correctCount,
                }
              : q;
          }),
        }));

        if (needsCloudPush && navigator.onLine !== false) {
          void saveMergedUserProgressToFirestore(uid, merged)
            .then(() => {
              updateSyncMeta({
                localProgressDirty: false,
                lastCloudSyncAtMs: Date.now(),
              });
            })
            .catch((err) => {
              handleFirestoreMutationError(err, {
                id: makeOpId('progress'),
                kind: 'progress',
                createdAtMs: Date.now(),
              });
            });
        } else if (needsCloudPush) {
          enqueuePendingOp({
            id: makeOpId('progress'),
            kind: 'progress',
            createdAtMs: Date.now(),
          });
        }
      },
      (err) => {
        if (isOfflineOrTransientError(err)) {
          setSyncStatus('offline');
          return;
        }
        setAsyncError(err);
      }
    );

    return () => {
      unsubProfile();
      unsubCats();
      unsubQuestions();
      unsubProgress();
    };
  }, [authReady, uid, enqueuePendingOp, handleFirestoreMutationError, updateSyncMeta]);

  // Admin-only Users List Subscription
  useEffect(() => {
    if (!authReady || !uid || !isAdmin) {
      setAdminUsers([]);
      return;
    }
    const unsubUsers = subscribeAllUsersForAdmin(
      (users) => setAdminUsers(users),
      (err) => {
        if (isOfflineOrTransientError(err)) {
          setSyncStatus('offline');
          return;
        }
        setAsyncError(err);
      }
    );
    return unsubUsers;
  }, [authReady, uid, isAdmin]);

  // Non-destructive merge of cloud categories & questions into appData
  useEffect(() => {
    if (!uid || cloudCategories === null || cloudQuestions === null) return;

    setAppData((prev) => {
      const mergedCategories = mergeCategories(
        prev.categories,
        cloudCategories.length > 0 ? cloudCategories : DEFAULT_CATEGORIES,
        pendingDeletesRef.current.categories
      );

      const mergedQuestions = mergeQuestions(
        prev.questions,
        cloudQuestions,
        cloudQuestionStates,
        pendingDeletesRef.current.questions
      );

      return {
        ...prev,
        categories: mergedCategories.length > 0 ? mergedCategories : DEFAULT_CATEGORIES,
        questions: mergedQuestions.length > 0 ? mergedQuestions : prev.questions,
      };
    });
  }, [uid, cloudCategories, cloudQuestions, cloudQuestionStates]);

  // Persist locally to BOTH localStorage and IndexedDB (lossless device storage)
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
    } catch {
      // Ignore localStorage quota errors; IndexedDB retains the full copy
    }
    void saveAppDataToIdb(appData);
    if (hasHydratedIdbRef.current) {
      updateSyncMeta({ appDataUpdatedAtMs: Date.now() });
    }
  }, [appData, updateSyncMeta]);

  // Debounced sync of personal progress to Firestore (queues safely when offline or signed out)
  const scheduleProgressSync = useCallback(
    (nextState: AppDataState) => {
      localEditRevisionRef.current += 1;
      const now = Date.now();
      updateSyncMeta({
        localProgressDirty: true,
        localProgressUpdatedAtMs: now,
        appDataUpdatedAtMs: now,
      });

      if (!uid) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        enqueuePendingOp({
          id: makeOpId('progress'),
          kind: 'progress',
          createdAtMs: now,
        });
        setSyncStatus('offline');
        return;
      }

      if (progressSaveTimerRef.current) {
        window.clearTimeout(progressSaveTimerRef.current);
      }
      progressSaveTimerRef.current = window.setTimeout(() => {
        void saveUserProgressToFirestore(
          uid,
          nextState.stats,
          nextState.settings,
          nextState.questions
        )
          .then(() => {
            updateSyncMeta({
              localProgressDirty: false,
              lastCloudSyncAtMs: Date.now(),
            });
          })
          .catch((err) => {
            handleFirestoreMutationError(err, {
              id: makeOpId('progress'),
              kind: 'progress',
              createdAtMs: Date.now(),
            });
          });
      }, 1200);
    },
    [uid, enqueuePendingOp, handleFirestoreMutationError, updateSyncMeta]
  );

  // Listen to General Workspace folder/doc edits and either sync immediately or queue offline
  useEffect(() => {
    const handleLibraryChanged = (evt: Event) => {
      const custom = evt as CustomEvent<GeneralWorkLibraryState>;
      const nextLib = custom.detail || loadGeneralLibrary();
      const prevLib = prevGeneralLibraryRef.current;
      prevGeneralLibraryRef.current = nextLib;
      updateSyncMeta({ generalLibraryUpdatedAtMs: Date.now() });

      const now = Date.now();
      const prevFolderMap = new Map(prevLib.folders.map((f) => [f.id, f]));
      const nextFolderMap = new Map(nextLib.folders.map((f) => [f.id, f]));
      const prevDocMap = new Map(prevLib.documents.map((d) => [d.id, d]));
      const nextDocMap = new Map(nextLib.documents.map((d) => [d.id, d]));

      const canPushNow = Boolean(uid) && navigator.onLine !== false;

      // Changed / created folders
      for (const f of nextLib.folders) {
        if (f.id === 'folder_default') continue;
        const oldF = prevFolderMap.get(f.id);
        if (!oldF || oldF.updatedAtMs !== f.updatedAtMs || oldF.name !== f.name || oldF.color !== f.color) {
          clearPendingDelete('generalFolders', f.id);
          if (canPushNow && uid) {
            void upsertGeneralFolderInFirestore(uid, f).catch((err) => {
              handleFirestoreMutationError(err, {
                id: makeOpId('gfolder'),
                kind: 'general-folder-upsert',
                folderId: f.id,
                folder: f,
                createdAtMs: now,
              });
            });
          } else if (uid) {
            enqueuePendingOp({
              id: makeOpId('gfolder'),
              kind: 'general-folder-upsert',
              folderId: f.id,
              folder: f,
              createdAtMs: now,
            });
          }
        }
      }

      // Deleted folders
      for (const oldF of prevLib.folders) {
        if (oldF.id === 'folder_default') continue;
        if (!nextFolderMap.has(oldF.id)) {
          recordPendingDelete('generalFolders', oldF.id);
          if (canPushNow && uid) {
            void deleteGeneralFolderInFirestore(uid, oldF.id)
              .then(() => clearPendingDelete('generalFolders', oldF.id))
              .catch((err) => {
                handleFirestoreMutationError(err, {
                  id: makeOpId('gfolder_del'),
                  kind: 'general-folder-delete',
                  folderId: oldF.id,
                  createdAtMs: now,
                });
              });
          } else if (uid) {
            enqueuePendingOp({
              id: makeOpId('gfolder_del'),
              kind: 'general-folder-delete',
              folderId: oldF.id,
              createdAtMs: now,
            });
          }
        }
      }

      // Changed / created documents
      for (const d of nextLib.documents) {
        const oldD = prevDocMap.get(d.id);
        if (
          !oldD ||
          oldD.updatedAtMs !== d.updatedAtMs ||
          oldD.folderId !== d.folderId ||
          oldD.title !== d.title
        ) {
          clearPendingDelete('generalDocs', d.id);
          if (canPushNow && uid) {
            void upsertGeneralDocInFirestore(uid, d).catch((err) => {
              handleFirestoreMutationError(err, {
                id: makeOpId('gdoc'),
                kind: 'general-doc-upsert',
                docId: d.id,
                doc: d,
                createdAtMs: now,
              });
            });
          } else if (uid) {
            enqueuePendingOp({
              id: makeOpId('gdoc'),
              kind: 'general-doc-upsert',
              docId: d.id,
              doc: d,
              createdAtMs: now,
            });
          }
        }
      }

      // Deleted documents
      for (const oldD of prevLib.documents) {
        if (!nextDocMap.has(oldD.id)) {
          recordPendingDelete('generalDocs', oldD.id);
          if (canPushNow && uid) {
            void deleteGeneralDocInFirestore(uid, oldD.id)
              .then(() => clearPendingDelete('generalDocs', oldD.id))
              .catch((err) => {
                handleFirestoreMutationError(err, {
                  id: makeOpId('gdoc_del'),
                  kind: 'general-doc-delete',
                  docId: oldD.id,
                  createdAtMs: now,
                });
              });
          } else if (uid) {
            enqueuePendingOp({
              id: makeOpId('gdoc_del'),
              kind: 'general-doc-delete',
              docId: oldD.id,
              createdAtMs: now,
            });
          }
        }
      }
    };

    window.addEventListener(GENERAL_LIBRARY_CHANGED_EVENT, handleLibraryChanged);
    return () => {
      window.removeEventListener(GENERAL_LIBRARY_CHANGED_EVENT, handleLibraryChanged);
    };
  }, [
    uid,
    clearPendingDelete,
    enqueuePendingOp,
    handleFirestoreMutationError,
    recordPendingDelete,
    updateSyncMeta,
  ]);

  // Automatic cloud sync flush on sign-in or reconnect
  const flushOfflineSyncQueue = useCallback(
    async (activeUid: string) => {
      if (isFlushingRef.current) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setSyncStatus('offline');
        return;
      }

      isFlushingRef.current = true;
      setSyncStatus('syncing');
      let uploadedCount = 0;

      try {
        const snapshot = await loadLocalIdbSnapshot();
        const combinedQueue = dedupeSyncQueue([
          ...snapshot.syncQueue,
          ...syncQueueRef.current,
        ]);
        const remainingQueue: PendingSyncOp[] = [];

        for (const op of combinedQueue) {
          try {
            switch (op.kind) {
              case 'progress': {
                const progressSnap = buildProgressSnapshot(
                  appDataRef.current,
                  syncMetaRef.current.localProgressUpdatedAtMs
                );
                await saveMergedUserProgressToFirestore(activeUid, progressSnap);
                updateSyncMeta({ localProgressDirty: false });
                uploadedCount += 1;
                break;
              }
              case 'category-upsert': {
                if (!hasBankAccess) {
                  remainingQueue.push(op);
                  break;
                }
                await createCategoryInFirestore(op.category, activeUid);
                clearPendingDelete('categories', op.categoryId);
                uploadedCount += 1;
                break;
              }
              case 'category-delete': {
                if (!hasBankAccess) {
                  remainingQueue.push(op);
                  break;
                }
                await deleteCategoryInFirestore(op.categoryId);
                clearPendingDelete('categories', op.categoryId);
                uploadedCount += 1;
                break;
              }
              case 'question-upsert': {
                if (!hasBankAccess) {
                  remainingQueue.push(op);
                  break;
                }
                await createQuestionInFirestore(op.question, activeUid, op.ensureCategory);
                clearPendingDelete('questions', op.questionId);
                uploadedCount += 1;
                break;
              }
              case 'question-delete': {
                if (!hasBankAccess) {
                  remainingQueue.push(op);
                  break;
                }
                await deleteQuestionInFirestore(op.questionId);
                clearPendingDelete('questions', op.questionId);
                uploadedCount += 1;
                break;
              }
              case 'general-folder-upsert': {
                await upsertGeneralFolderInFirestore(activeUid, op.folder);
                clearPendingDelete('generalFolders', op.folderId);
                uploadedCount += 1;
                break;
              }
              case 'general-folder-delete': {
                await deleteGeneralFolderInFirestore(activeUid, op.folderId);
                clearPendingDelete('generalFolders', op.folderId);
                uploadedCount += 1;
                break;
              }
              case 'general-doc-upsert': {
                await upsertGeneralDocInFirestore(activeUid, op.doc);
                clearPendingDelete('generalDocs', op.docId);
                uploadedCount += 1;
                break;
              }
              case 'general-doc-delete': {
                await deleteGeneralDocInFirestore(activeUid, op.docId);
                clearPendingDelete('generalDocs', op.docId);
                uploadedCount += 1;
                break;
              }
            }
          } catch (opErr) {
            if (isOfflineOrTransientError(opErr)) {
              remainingQueue.push(op);
            }
          }
        }

        persistSyncQueueState(remainingQueue);

        // Non-destructively sync & merge General Workspace Library (folders + documents)
        try {
          const localLib = loadGeneralLibrary();
          const cloudLib = await fetchUserGeneralLibraryFromFirestore(activeUid);
          const { merged, foldersToPush, docsToPush } = mergeGeneralLibraries(
            localLib,
            cloudLib,
            pendingDeletesRef.current.generalDocs,
            pendingDeletesRef.current.generalFolders
          );

          prevGeneralLibraryRef.current = merged;
          persistGeneralLibrary(merged, { silent: true });
          window.dispatchEvent(
            new CustomEvent<GeneralWorkLibraryState>(GENERAL_LIBRARY_SYNCED_EVENT, {
              detail: merged,
            })
          );

          for (const folder of foldersToPush) {
            try {
              await upsertGeneralFolderInFirestore(activeUid, folder);
              uploadedCount += 1;
            } catch (fErr) {
              if (isOfflineOrTransientError(fErr)) {
                enqueuePendingOp({
                  id: makeOpId('gfolder'),
                  kind: 'general-folder-upsert',
                  folderId: folder.id,
                  folder,
                  createdAtMs: Date.now(),
                });
              }
            }
          }

          for (const docItem of docsToPush) {
            try {
              await upsertGeneralDocInFirestore(activeUid, docItem);
              uploadedCount += 1;
            } catch (dErr) {
              if (isOfflineOrTransientError(dErr)) {
                enqueuePendingOp({
                  id: makeOpId('gdoc'),
                  kind: 'general-doc-upsert',
                  docId: docItem.id,
                  doc: docItem,
                  createdAtMs: Date.now(),
                });
              }
            }
          }
        } catch (libErr) {
          if (!isOfflineOrTransientError(libErr)) {
            console.error('General library sync failed:', libErr);
          }
        }

        // Non-destructively sync & merge activity history and gamification state
        try {
          const [cloudLogs, cloudGam] = await Promise.all([
            fetchUserActivityLogsFromFirestore(activeUid),
            fetchUserGamificationFromFirestore(activeUid),
          ]);
          const cloudLogIds = new Set(cloudLogs.map((l) => l.id));
          const mergedLogs = mergeActivityLogs(activityLogsRef.current, cloudLogs);

          const baseLocalGam = gamificationRef.current;
          const combinedMedalIds = Array.from(
            new Set([
              ...baseLocalGam.unlockedMedalIds,
              ...cloudGam.unlockedMedalIds,
            ])
          ).slice(0, MAX_CLOUD_MEDAL_IDS);
          const combinedUnlockedAt: Record<string, number> = {
            ...cloudGam.medalUnlockedAt,
            ...baseLocalGam.medalUnlockedAt,
          };
          const seedPrev: GamificationState = {
            ...baseLocalGam,
            unlockedMedalIds: combinedMedalIds,
            medalUnlockedAt: combinedUnlockedAt,
            longestStreak: Math.max(
              baseLocalGam.longestStreak,
              cloudGam.longestStreak
            ),
            totalXp: Math.max(baseLocalGam.totalXp, cloudGam.totalXp),
          };
          const recomputed = recomputeGamificationFromLogs(mergedLogs, seedPrev);

          activityLogsRef.current = mergedLogs;
          gamificationRef.current = recomputed.state;
          setActivityLogs(mergedLogs);
          setGamification(recomputed.state);
          persistActivityLogs(mergedLogs);
          persistGamificationState(recomputed.state);

          const logsToPush = mergedLogs
            .filter((l) => !cloudLogIds.has(l.id))
            .slice(0, 40);
          for (const logItem of logsToPush) {
            await upsertActivityLogInFirestore(activeUid, logItem).catch(() => {});
          }
          if (
            logsToPush.length > 0 ||
            recomputed.state.totalXp !== cloudGam.totalXp ||
            recomputed.state.unlockedMedalIds.length !== cloudGam.unlockedMedalIds.length
          ) {
            await saveUserGamificationToFirestore(activeUid, recomputed.state).catch(
              () => {}
            );
          }
        } catch (actErr) {
          if (!isOfflineOrTransientError(actErr)) {
            console.error('Activity/gamification sync failed:', actErr);
          }
        }

        // Sync official Admin competitions & user competition awards
        try {
          const [offComps, cloudAwards] = await Promise.all([
            fetchOfficialCompetitionsFromFirestore(),
            fetchUserCompetitionAwardsFromFirestore(activeUid),
          ]);
          setOfficialCompetitions(offComps);
          const mergedAwards = mergeCompetitionAwards(
            competitionAwardsRef.current,
            cloudAwards
          );
          competitionAwardsRef.current = mergedAwards;
          setCompetitionAwards(mergedAwards);
          saveLocalCompetitionAwards(mergedAwards);
        } catch (compErr) {
          if (!isOfflineOrTransientError(compErr)) {
            console.error('Competition sync failed:', compErr);
          }
        }

        // Non-destructively sync & merge per-section app usage logs
        try {
          const cloudUsage = await fetchUserUsageLogsFromFirestore(activeUid);
          const cloudUsageMap = new Map(cloudUsage.map((u) => [u.id, u.durationSec]));
          const mergedUsage = mergeUsageLogs(usageLogsRef.current, cloudUsage);

          usageLogsRef.current = mergedUsage;
          setUsageLogs(mergedUsage);
          persistUsageLogs(mergedUsage);

          const usageToPush = mergedUsage
            .filter((u) => {
              const cloudDur = cloudUsageMap.get(u.id);
              return cloudDur === undefined || u.durationSec > cloudDur;
            })
            .slice(0, 40);
          for (const uItem of usageToPush) {
            await upsertUsageLogInFirestore(activeUid, uItem).catch(() => {});
          }
        } catch (uErr) {
          if (!isOfflineOrTransientError(uErr)) {
            console.error('Usage logs sync failed:', uErr);
          }
        }

        // Flush dirty local study progress if still marked dirty
        if (syncMetaRef.current.localProgressDirty) {
          try {
            const localProgress = buildProgressSnapshot(
              appDataRef.current,
              syncMetaRef.current.localProgressUpdatedAtMs
            );
            await saveMergedUserProgressToFirestore(activeUid, localProgress);
            updateSyncMeta({ localProgressDirty: false });
            uploadedCount += 1;
          } catch (pErr) {
            if (isOfflineOrTransientError(pErr)) {
              enqueuePendingOp({
                id: makeOpId('progress'),
                kind: 'progress',
                createdAtMs: Date.now(),
              });
            }
          }
        }

        updateSyncMeta({ lastCloudSyncAtMs: Date.now() });

        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          setSyncStatus('offline');
        } else if (remainingQueue.length > 0) {
          setSyncStatus('pending');
        } else {
          showSyncedBriefly();
          if (uploadedCount > 0) {
            notify('បានធ្វើសមកាលកម្មទិន្នន័យចូលគណនីស្វ័យប្រវត្តិ!', 'success');
          }
        }
      } catch (err) {
        if (isOfflineOrTransientError(err)) {
          setSyncStatus('offline');
        } else {
          setSyncStatus('error');
        }
      } finally {
        isFlushingRef.current = false;
      }
    },
    [
      clearPendingDelete,
      enqueuePendingOp,
      hasBankAccess,
      notify,
      persistSyncQueueState,
      showSyncedBriefly,
      updateSyncMeta,
    ]
  );

  // Trigger automatic cloud sync when signed in and online (sign-in or reconnect)
  useEffect(() => {
    if (!authReady || !uid) return;
    if (!isOnline) {
      setSyncStatus('offline');
      return;
    }
    const timer = window.setTimeout(() => {
      void flushOfflineSyncQueue(uid);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [authReady, uid, isOnline, flushOfflineSyncQueue]);

  // Apply light/dark theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (appData.settings.darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [appData.settings.darkMode]);

  const handleSignInGoogle = useCallback(async () => {
    setAuthLoading(true);
    try {
      await signInWithGoogle();
      notify('បានចូលគណនី Google ដោយជោគជ័យ!', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        notify('មិនអាចចូលគណនី Google បានទេ។ សូមព្យាយាមម្តងទៀត!', 'error');
      }
    } finally {
      setAuthLoading(false);
    }
  }, [notify]);

  const handleSignOut = useCallback(async () => {
    try {
      await signOutUser();
      if (bankSubTab === 'approvals') setBankSubTab('list');
      notify('បានចាកចេញពីគណនីរួចរាល់', 'info');
    } catch {
      notify('មានបញ្ហាក្នុងការចាកចេញពីគណនី', 'error');
    }
  }, [bankSubTab, notify]);

  const handleSubmitAccessRequest = useCallback(
    async (reason: string) => {
      if (!uid) return;
      await submitAccessRequest(uid, reason);
      notify('បានផ្ញើសំណើសុំសិទ្ធិទៅ Admin ដោយជោគជ័យ!', 'success');
    },
    [uid, notify]
  );

  const handleAdminUpdateUser = useCallback(
    async (targetUid: string, accessStatus: AccessStatus, role?: UserRole) => {
      await adminUpdateUserAccess(targetUid, accessStatus, role);
      notify(
        accessStatus === 'approved'
          ? 'បានអនុម័តគណនីអ្នកប្រើប្រាស់រួចរាល់!'
          : 'បានធ្វើបច្ចុប្បន្នភាពសិទ្ធិអ្នកប្រើប្រាស់!',
        'success'
      );
    },
    [notify]
  );

  const cloudCatIdSet = useMemo(
    () => new Set((cloudCategories || []).map((c) => c.id)),
    [cloudCategories]
  );
  const cloudQuestionIdSet = useMemo(
    () => new Set((cloudQuestions || []).map((q) => q.id)),
    [cloudQuestions]
  );

  const handleSeedCloudDefaults = useCallback(async () => {
    if (!uid || !isAdmin) return;
    const count = await seedDefaultsToFirestore(uid, cloudCatIdSet, cloudQuestionIdSet);
    if (count === 0) {
      notify('សំណួរគំរូទាំងអស់មាននៅលើ Cloud រួចហើយ!', 'info');
    } else {
      notify(`បានបញ្ចូលទិន្នន័យគំរូចំនួន ${count} ទៅ Cloud រួចរាល់!`, 'success');
    }
  }, [uid, isAdmin, cloudCatIdSet, cloudQuestionIdSet, notify]);

  const playSound = useCallback(
    (effect: SoundEffect) => {
      playSoundEffect(effect, appData.settings.soundEnabled);
    },
    [appData.settings.soundEnabled]
  );

  const recordActivity = useCallback(
    (entry: ActivityLogEntry, options?: { celebrateIf?: PraiseEvent }) => {
      const clean = sanitizeActivityLog(entry);
      const nextLogs = [
        clean,
        ...activityLogsRef.current.filter((l) => l.id !== clean.id),
      ]
        .sort((a, b) => b.timestampMs - a.timestampMs)
        .slice(0, MAX_LOCAL_ACTIVITY_LOGS);

      const rec = recomputeGamificationFromLogs(
        nextLogs,
        gamificationRef.current,
        Date.now()
      );

      activityLogsRef.current = nextLogs;
      gamificationRef.current = rec.state;
      setActivityLogs(nextLogs);
      setGamification(rec.state);
      persistActivityLogs(nextLogs);
      persistGamificationState(rec.state);

      if (uid && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
        void upsertActivityLogInFirestore(uid, clean).catch(() => {});
        void saveUserGamificationToFirestore(uid, rec.state).catch(() => {});
      }

      if (rec.leveledUpTo) {
        const evt: PraiseEvent = {
          id: makeSafeActivityId('lvl'),
          kind: 'levelup',
          title: `អបអរសាទរ! ឡើងកម្រិត Level ${rec.leveledUpTo}`,
          subtitle: 'អ្នកកំពុងរីកចម្រើនយ៉ាងអស្ចារ្យ!',
          message:
            'ការខិតខំរៀនសូត្រ និងហ្វឹកហាត់ជាប្រចាំរបស់អ្នកបាននាំមកនូវជោគជ័យថ្មី។ បន្តដំណើរទៅមុខទៀត!',
          imageKey: 'exam',
          sound: 'levelup',
          xpEarned: clean.xpEarned,
          newLevel: rec.leveledUpTo,
        };
        setPraiseEvent(evt);
        playSound('levelup');
      } else if (rec.newlyUnlockedMedals.length > 0) {
        const medal = rec.newlyUnlockedMedals[0];
        const evt: PraiseEvent = {
          id: makeSafeActivityId('mdl'),
          kind: 'medal',
          title: `ទទួលបានមេដាយ: ${medal.title}`,
          subtitle: medal.description,
          message: medal.praiseMessage,
          imageKey: 'trophy',
          sound: 'medal',
          xpEarned: clean.xpEarned,
          medal,
        };
        setPraiseEvent(evt);
        playSound('medal');
      } else if (options?.celebrateIf) {
        setPraiseEvent(options.celebrateIf);
        playSound(options.celebrateIf.sound);
      }
    },
    [uid, playSound]
  );

  const handleDeleteActivityLog = useCallback(
    (logId: string) => {
      const nextLogs = activityLogsRef.current.filter((l) => l.id !== logId);
      const rec = recomputeGamificationFromLogs(
        nextLogs,
        gamificationRef.current,
        Date.now()
      );
      activityLogsRef.current = nextLogs;
      gamificationRef.current = rec.state;
      setActivityLogs(nextLogs);
      setGamification(rec.state);
      persistActivityLogs(nextLogs);
      persistGamificationState(rec.state);
      notify('បានលុបកំណត់ត្រាសកម្មភាពរួចរាល់', 'info');

      if (uid && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
        void deleteActivityLogInFirestore(uid, logId).catch(() => {});
        void saveUserGamificationToFirestore(uid, rec.state).catch(() => {});
      }
    },
    [uid, notify]
  );

  // Per-section app usage visit lifecycle (pauses when hidden, flushes on switch/hide/pagehide)
  const currentUsageSection: UsageSectionId =
    activeTab === 'pen'
      ? penWorkspaceMode === 'general'
        ? 'pen_general'
        : 'pen_study'
      : activeTab;

  const commitUsageEntry = useCallback(
    (entry: UsageLogEntry) => {
      const clean = sanitizeUsageLog(entry);
      if (clean.durationSec < MIN_USAGE_SESSION_SEC) return;
      const next = [clean, ...usageLogsRef.current.filter((u) => u.id !== clean.id)]
        .sort((a, b) => b.startedAtMs - a.startedAtMs)
        .slice(0, MAX_LOCAL_USAGE_LOGS);
      usageLogsRef.current = next;
      setUsageLogs(next);
      persistUsageLogs(next);

      if (uid && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
        void upsertUsageLogInFirestore(uid, clean).catch(() => {});
      }
    },
    [uid]
  );

  const flushActiveVisit = useCallback(
    (nowMs: number = Date.now()) => {
      const visit = activeVisitRef.current;
      if (!visit) return;
      const runningMs = visit.activeStartMs !== null ? Math.max(0, nowMs - visit.activeStartMs) : 0;
      const totalMs = visit.accumulatedMs + runningMs;
      activeVisitRef.current = null;

      const durationSec = Math.round(totalMs / 1000);
      if (durationSec >= MIN_USAGE_SESSION_SEC) {
        commitUsageEntry({
          id: makeSafeUsageId(visit.section),
          section: visit.section,
          startedAtMs: visit.startedAtMs,
          endedAtMs: Math.max(visit.startedAtMs, nowMs),
          durationSec,
        });
      }
    },
    [commitUsageEntry]
  );

  useEffect(() => {
    if (tvLaunchMode.mode !== 'none') return;
    const nowMs = Date.now();
    const prev = activeVisitRef.current;
    if (prev && prev.section !== currentUsageSection) {
      flushActiveVisit(nowMs);
    }
    if (!activeVisitRef.current || activeVisitRef.current.section !== currentUsageSection) {
      const isVisible =
        typeof document === 'undefined' || document.visibilityState === 'visible';
      activeVisitRef.current = {
        section: currentUsageSection,
        startedAtMs: nowMs,
        activeStartMs: isVisible ? nowMs : null,
        accumulatedMs: 0,
      };
    }
  }, [currentUsageSection, tvLaunchMode.mode, flushActiveVisit]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      const nowMs = Date.now();
      if (document.visibilityState === 'hidden') {
        flushActiveVisit(nowMs);
      } else if (tvLaunchMode.mode === 'none') {
        activeVisitRef.current = {
          section: currentUsageSection,
          startedAtMs: nowMs,
          activeStartMs: nowMs,
          accumulatedMs: 0,
        };
      }
    };
    const handlePageHide = () => {
      flushActiveVisit(Date.now());
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [currentUsageSection, tvLaunchMode.mode, flushActiveVisit]);

  const handleDeleteUsageLog = useCallback(
    (logId: string) => {
      const next = usageLogsRef.current.filter((u) => u.id !== logId);
      usageLogsRef.current = next;
      setUsageLogs(next);
      persistUsageLogs(next);
      notify('បានលុបកំណត់ត្រាការប្រើប្រាស់រួចរាល់', 'info');

      if (uid && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
        void deleteUsageLogInFirestore(uid, logId).catch(() => {});
      }
    },
    [uid, notify]
  );

  const handleClearAllUsageLogs = useCallback(() => {
    const ids = usageLogsRef.current.map((u) => u.id);
    usageLogsRef.current = [];
    setUsageLogs([]);
    persistUsageLogs([]);
    notify('បានសម្អាតប្រវត្តិការប្រើប្រាស់ទាំងអស់', 'info');

    if (uid && ids.length > 0 && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      void deleteUsageLogsBatchInFirestore(uid, ids).catch(() => {});
    }
  }, [uid, notify]);

  const handlePracticeWeakPoints = useCallback(
    (questionIds: string[]) => {
      playSound('click');
      const idSet = new Set(questionIds);
      const matched = appDataRef.current.questions.filter((q) => idSet.has(q.id));
      const mcqList = matched.filter((q) => q.type === 'mcq');
      const penList = matched.filter((q) => q.type !== 'mcq');
      if (mcqList.length > 0) {
        setMcqOverride({
          questions: mcqList,
          forceShuffleOptions: true,
          token: Date.now(),
        });
        setActiveTab('mcq');
      } else if (penList.length > 0) {
        setPenOverride({
          questions: penList,
          token: Date.now(),
        });
        setActiveTab('pen');
      } else {
        notify('មិនមានសំណួរត្រូវហ្វឹកហាត់ក្នុងចំណុចនេះទេ!', 'info');
      }
    },
    [playSound, notify]
  );

  const openPdfBookStudio = useCallback(
    (preset?: PdfBookInitialPreset) => {
      playSound('click');
      setPdfStudioState({ open: true, preset: preset ?? null });
    },
    [playSound]
  );

  const requestConfirm = useCallback(
    (
      title: string,
      description: string,
      onConfirm: () => void,
      confirmLabel = 'យល់ព្រម',
      showCancel = true,
      tone: 'info' | 'danger' | 'warning' = 'info'
    ) => {
      setConfirmDialog({
        open: true,
        title,
        description,
        confirmLabel,
        showCancel,
        tone,
        onConfirm,
      });
    },
    []
  );

  const handleStartTimer = useCallback(
    (
      minutes: number,
      label: string,
      context: 'mcq' | 'pen' | 'exam',
      initialSeconds?: number
    ) => {
      const effectiveSeconds =
        typeof initialSeconds === 'number' && initialSeconds > 0
          ? Math.floor(initialSeconds)
          : minutes * 60;
      timerSecondsLeftRef.current = effectiveSeconds;
      setTimerVisible(true);
      setTimerContext(context);
      setTimerCommand({
        minutes,
        initialSeconds,
        autoStart: true,
        label,
        token: Date.now(),
      });
    },
    []
  );

  const handleStopAndHideTimer = useCallback(() => {
    setPauseSignal((prev) => prev + 1);
    setTimerVisible(false);
    setTimerContext('idle');
  }, []);

  const handleClearSavedDraft = useCallback((mode: SessionMode) => {
    setSavedSessions((prev) => {
      const next = removeSavedSession(prev, mode);
      persistSavedSessions(next);
      return next;
    });
  }, []);

  const handleSaveDraft = useCallback(
    (draft: SavedMcqSession | SavedPenSession | SavedExamSession) => {
      setSavedSessions((prev) => {
        const next = upsertSavedSession(prev, draft);
        persistSavedSessions(next);
        return next;
      });
      if (draft.mode === 'pen_general') {
        const currentLib = loadGeneralLibrary();
        const { nextState: nextLib } = saveDocumentToGeneralLibrary(currentLib, {
          docId: draft.generalDocId,
          folderId: draft.folderId,
          title: draft.generalTitle,
          session: draft,
        });
        persistGeneralLibrary(nextLib);

        const docKey = draft.generalDocId || 'default';
        const nowMs = Date.now();
        const lastLogged = lastGeneralLogAtRef.current[docKey] || 0;
        if (nowMs - lastLogged >= 90_000) {
          lastGeneralLogAtRef.current[docKey] = nowMs;
          const totalPages = Math.max(
            1,
            Object.values(draft.pageCounts || {}).reduce(
              (sum, count) => sum + Math.max(1, Number(count) || 1),
              0
            )
          );
          recordActivity({
            id: makeSafeActivityId('work'),
            type: 'work',
            source: 'pen_general',
            title: (draft.generalTitle || 'ការងារទូទៅ (សរសេរ)').trim(),
            subject: 'ការងារទូទៅ',
            timestampMs: nowMs,
            durationSec: 180,
            totalItems: totalPages,
            correctItems: 0,
            xpEarned: calculateWorkXp({ pageCount: totalPages, durationSec: 180 }),
          });
        }
      }
    },
    [recordActivity]
  );

  const handleActiveSessionChange = useCallback(
    (handle: ActiveSessionHandle | null) => {
      activeSessionRef.current = handle;
    },
    []
  );

  const autoSaveAndExitGeneralSession = useCallback(
    (active: ActiveSessionHandle, targetTab: TabId | null) => {
      const draft = active.buildDraft(timerSecondsLeftRef.current);
      if (draft) {
        handleSaveDraft(draft);
      }
      active.exitNow();
      setExitPrompt({ open: false, mode: null, targetTab: null });
      if (targetTab) setActiveTab(targetTab);
      notify('បានរក្សាទុកឯកសារស្វ័យប្រវត្តិក្នុង Folder!', 'success');
    },
    [handleSaveDraft, notify]
  );

  const handleRequestExitSession = useCallback(
    (targetTab: TabId | null = null) => {
      const active = activeSessionRef.current;
      if (!active) {
        if (targetTab) setActiveTab(targetTab);
        return;
      }
      if (active.mode === 'pen_general') {
        autoSaveAndExitGeneralSession(active, targetTab);
        return;
      }
      setExitPrompt({
        open: true,
        mode: active.mode,
        targetTab,
      });
    },
    [autoSaveAndExitGeneralSession]
  );

  const handleNavigateTab = useCallback(
    (tab: TabId) => {
      playSound('click');
      if (tab !== activeTab && activeSessionRef.current) {
        if (activeSessionRef.current.mode === 'pen_general') {
          autoSaveAndExitGeneralSession(activeSessionRef.current, tab);
          return;
        }
        setExitPrompt({
          open: true,
          mode: activeSessionRef.current.mode,
          targetTab: tab,
        });
        return;
      }
      setActiveTab(tab);
    },
    [activeTab, playSound, autoSaveAndExitGeneralSession]
  );

  const handleSaveAndExitSession = useCallback(() => {
    const active = activeSessionRef.current;
    const targetTab = exitPrompt.targetTab;
    if (active) {
      const draft = active.buildDraft(timerSecondsLeftRef.current);
      if (draft) {
        handleSaveDraft(draft);
      }
      active.exitNow();
    } else {
      handleStopAndHideTimer();
    }
    setExitPrompt({ open: false, mode: null, targetTab: null });
    if (targetTab) setActiveTab(targetTab);
    notify('បានរក្សាទុកដំណើរការសម្រាប់បន្តពេលក្រោយ!', 'success');
  }, [exitPrompt.targetTab, handleSaveDraft, handleStopAndHideTimer, notify]);

  const handleDiscardAndExitSession = useCallback(() => {
    const active = activeSessionRef.current;
    const targetTab = exitPrompt.targetTab;
    const modeToClear = active?.mode ?? exitPrompt.mode;
    if (modeToClear) {
      handleClearSavedDraft(modeToClear);
    }
    if (active) {
      active.exitNow();
    } else {
      handleStopAndHideTimer();
    }
    setExitPrompt({ open: false, mode: null, targetTab: null });
    if (targetTab) setActiveTab(targetTab);
    notify('បានចាកចេញដោយមិនរក្សាទុក', 'info');
  }, [
    exitPrompt.targetTab,
    exitPrompt.mode,
    handleClearSavedDraft,
    handleStopAndHideTimer,
    notify,
  ]);

  const handleCancelExitSession = useCallback(() => {
    setExitPrompt({ open: false, mode: null, targetTab: null });
  }, []);

  const handleTimerComplete = useCallback(() => {
    if (timerContext === 'exam') {
      setExamAutoSubmitSignal((prev) => prev + 1);
      setTimerContext('idle');
    } else if (timerContext === 'mcq') {
      notify('អស់ម៉ោងហ្វឹកហាត់ MCQ ហើយ!', 'warning');
      setTimerContext('idle');
    } else if (timerContext === 'pen') {
      notify('អស់ម៉ោងហ្វឹកហាត់សរសេរហើយ!', 'warning');
      setTimerContext('idle');
    }
  }, [timerContext, notify]);

  const handleRecordMcqAnswer = useCallback(
    (questionId: string, isCorrect: boolean) => {
      const targetQ = appDataRef.current.questions.find((q) => q.id === questionId);
      setAppData((prev) => {
        const next: AppDataState = {
          ...prev,
          stats: {
            totalAnswered: prev.stats.totalAnswered + 1,
            totalCorrect: prev.stats.totalCorrect + (isCorrect ? 1 : 0),
          },
          questions: prev.questions.map((q) => {
            if (q.id !== questionId) return q;
            return {
              ...q,
              attempts: q.attempts + 1,
              correctCount: q.correctCount + (isCorrect ? 1 : 0),
              status: isCorrect ? 'learned' : 'review',
            };
          }),
        };
        scheduleProgressSync(next);
        return next;
      });
      recordActivity({
        id: makeSafeActivityId('mcq'),
        type: 'study',
        source: 'mcq',
        title: targetQ?.question ? targetQ.question.slice(0, 72) : 'ហ្វឹកហាត់ MCQ',
        subject: targetQ?.subject || 'ចំណេះដឹងទូទៅ',
        timestampMs: Date.now(),
        durationSec: 25,
        totalItems: 1,
        correctItems: isCorrect ? 1 : 0,
        xpEarned: calculateStudyXp({ source: 'mcq', isCorrect }),
      });
    },
    [scheduleProgressSync, recordActivity]
  );

  const handleRatePenQuestion = useCallback(
    (questionId: string, isGood: boolean) => {
      const targetQ = appDataRef.current.questions.find((q) => q.id === questionId);
      setAppData((prev) => {
        const next: AppDataState = {
          ...prev,
          stats: {
            totalAnswered: prev.stats.totalAnswered + 1,
            totalCorrect: prev.stats.totalCorrect + (isGood ? 1 : 0),
          },
          questions: prev.questions.map((q) => {
            if (q.id !== questionId) return q;
            return {
              ...q,
              attempts: q.attempts + 1,
              correctCount: q.correctCount + (isGood ? 1 : 0),
              status: isGood ? 'learned' : 'review',
            };
          }),
        };
        scheduleProgressSync(next);
        return next;
      });
      recordActivity({
        id: makeSafeActivityId('pen'),
        type: 'study',
        source: 'pen_study',
        title: targetQ?.question ? targetQ.question.slice(0, 72) : 'ហ្វឹកហាត់សរសេរ',
        subject: targetQ?.subject || 'ចំណេះដឹងទូទៅ',
        timestampMs: Date.now(),
        durationSec: 60,
        totalItems: 1,
        correctItems: isGood ? 1 : 0,
        xpEarned: calculateStudyXp({ source: 'pen_study', isCorrect: isGood }),
      });
    },
    [scheduleProgressSync, recordActivity]
  );

  const handleCompleteExam = useCallback(
    (summary: ExamResultSummary) => {
      setAppData((prev) => {
        const outcomeMap = new Map<string, boolean>();
        for (const detail of summary.details) {
          outcomeMap.set(detail.question.id, detail.isCorrect);
        }

        const next: AppDataState = {
          ...prev,
          stats: {
            totalAnswered: prev.stats.totalAnswered + summary.totalQuestions,
            totalCorrect: prev.stats.totalCorrect + summary.correctCount,
          },
          questions: prev.questions.map((q) => {
            if (!outcomeMap.has(q.id)) return q;
            const isCorrect = outcomeMap.get(q.id) === true;
            return {
              ...q,
              attempts: q.attempts + 1,
              correctCount:
                q.type === 'mcq' && isCorrect ? q.correctCount + 1 : q.correctCount,
              status: isCorrect ? 'learned' : 'review',
            };
          }),
        };
        scheduleProgressSync(next);
        return next;
      });

      const primarySubject =
        summary.details[0]?.question?.subject || 'ប្រឡងសាកល្បង';
      const xpEarned = calculateExamXp({
        totalQuestions: summary.totalQuestions,
        correctCount: summary.correctCount,
        percentage: summary.percentage,
      });
      const passed = summary.percentage >= 60;
      recordActivity(
        {
          id: makeSafeActivityId('exam'),
          type: 'exam',
          source: 'exam',
          title: `ប្រឡងសាកល្បង (${summary.correctCount}/${summary.totalQuestions} · ${summary.percentage}%)`,
          subject: primarySubject,
          timestampMs: Date.now(),
          durationSec: Math.max(60, summary.totalQuestions * 45),
          totalItems: summary.totalQuestions,
          correctItems: summary.correctCount,
          xpEarned,
        },
        {
          celebrateIf: {
            id: makeSafeActivityId('exm_praise'),
            kind: passed ? 'exam_win' : 'encourage',
            title: passed
              ? `ពូកែណាស់! ទទួលបាន ${summary.percentage}%`
              : `កុំបោះបង់! ទទួលបាន ${summary.percentage}%`,
            subtitle: `ឆ្លើយត្រូវ ${summary.correctCount} / ${summary.totalQuestions} សំណួរ`,
            message: passed
              ? 'អ្នកបានបញ្ចប់ការប្រឡងដោយលទ្ធផលល្អ! សូមបន្តខិតខំដើម្បីឈានដល់ពិន្ទុពេញ ១០០%!'
              : 'រាល់ការសាកល្បងគឺជាបទពិសោធន៍ដ៏មានតម្លៃ។ សូមពិនិត្យចំណុចខ្សោយ និងព្យាយាមម្តងទៀត!',
            imageKey: passed ? 'exam' : 'lotus',
            sound: passed ? 'applause' : 'celebrate',
            xpEarned,
          },
        }
      );
    },
    [scheduleProgressSync, recordActivity]
  );

  const handleResolveMistake = useCallback(
    (questionId: string) => {
      const targetQ = appDataRef.current.questions.find((q) => q.id === questionId);
      setAppData((prev) => {
        const next: AppDataState = {
          ...prev,
          questions: prev.questions.map((q) =>
            q.id === questionId ? { ...q, status: 'learned' } : q
          ),
        };
        scheduleProgressSync(next);
        return next;
      });
      recordActivity({
        id: makeSafeActivityId('rev'),
        type: 'study',
        source: 'mistake_review',
        title: targetQ?.question
          ? `រំលឹកកំហុស: ${targetQ.question.slice(0, 60)}`
          : 'រំលឹកសំណួរខុស',
        subject: targetQ?.subject || 'ចំណេះដឹងទូទៅ',
        timestampMs: Date.now(),
        durationSec: 30,
        totalItems: 1,
        correctItems: 1,
        xpEarned: calculateStudyXp({ source: 'mistake_review', isCorrect: true }),
      });
      playSound('correct');
      notify('បានដកសំណួរចេញពីបញ្ជីរំលឹករួចរាល់!', 'success');
    },
    [playSound, notify, scheduleProgressSync, recordActivity]
  );

  const canEditQuestion = useCallback(
    (q: Question) =>
      canModifyQuestionRecord(q, {
        uid,
        isAdmin,
        hasBankAccess,
        isInCloud: cloudQuestionIdSet.has(q.id),
      }),
    [uid, isAdmin, hasBankAccess, cloudQuestionIdSet]
  );

  const handleRefreshOfficialCompetitions = useCallback(() => {
    if (!uid) return;
    void fetchOfficialCompetitionsFromFirestore()
      .then((items) => {
        setOfficialCompetitions(items);
        notify(`បានទាញកម្មវិធីផ្លូវការចំនួន ${items.length} រួចរាល់!`, 'success');
      })
      .catch(() => {
        notify('មិនអាចទាញកម្មវិធីផ្លូវការបានទេ។ សូមពិនិត្យអ៊ីនធឺណិត។', 'warning');
      });
  }, [uid, notify]);

  const handleSaveCompetition = useCallback(
    async (program: CompetitionProgram) => {
      if (program.scope === 'official' && isAdmin && uid) {
        try {
          await upsertOfficialCompetitionInFirestore(program, uid);
          const updated = await fetchOfficialCompetitionsFromFirestore();
          setOfficialCompetitions(updated);
          playSound('correct');
          notify('បានផ្សព្វផ្សាយកម្មវិធីប្រឡងផ្លូវការទៅ Cloud!', 'success');
        } catch {
          notify('មិនអាចរក្សាទុកកម្មវិធីផ្លូវការទៅ Cloud បានទេ។', 'error');
        }
        return;
      }

      setSoloCompetitions((prev) => {
        const idx = prev.findIndex((p) => p.id === program.id);
        const next =
          idx >= 0
            ? prev.map((p, i) => (i === idx ? program : p))
            : [program, ...prev];
        saveLocalSoloCompetitions(next);
        return next;
      });
      playSound('correct');
      notify('បានរក្សាទុកកម្មវិធីប្រកួតផ្ទាល់ខ្លួន!', 'success');
    },
    [isAdmin, uid, playSound, notify]
  );

  const handleDeleteCompetition = useCallback(
    async (program: CompetitionProgram) => {
      if (program.scope === 'official') {
        if (!isAdmin || !uid) return;
        try {
          await deleteOfficialCompetitionInFirestore(program.id);
          setOfficialCompetitions((prev) => prev.filter((p) => p.id !== program.id));
          notify('បានលុបកម្មវិធីផ្លូវការរួចរាល់!', 'info');
        } catch {
          notify('មិនអាចលុបកម្មវិធីផ្លូវការបានទេ។', 'error');
        }
        return;
      }
      setSoloCompetitions((prev) => {
        const next = prev.filter((p) => p.id !== program.id);
        saveLocalSoloCompetitions(next);
        return next;
      });
      notify('បានលុបកម្មវិធីប្រកួតផ្ទាល់ខ្លួនរួចរាល់!', 'info');
    },
    [isAdmin, uid, notify]
  );

  const handleDeleteCompetitionAward = useCallback(
    (awardId: string) => {
      setCompetitionAwards((prev) => {
        const next = prev.filter((a) => a.id !== awardId);
        competitionAwardsRef.current = next;
        saveLocalCompetitionAwards(next);
        return next;
      });
      if (uid) {
        void deleteCompetitionAwardInFirestore(uid, awardId).catch(() => {});
      }
      notify('បានលុបបណ្ណសរសើររួចរាល់!', 'info');
    },
    [uid, notify]
  );

  const handleCompleteCompetitionRound = useCallback(
    (payload: {
      program: CompetitionProgram;
      roundIndex: number;
      percentage: number;
      correctCount: number;
      totalQuestions: number;
      durationSec: number;
    }): { passed: boolean; award?: CompetitionAwardRecord } => {
      const { program, roundIndex, percentage, correctCount, totalQuestions, durationSec } =
        payload;
      const safeIdx = Math.max(0, Math.min(3, roundIndex));
      const roundCfg = program.rounds[safeIdx];
      const passed = safeIdx === 3 ? true : percentage >= (roundCfg?.passPercent ?? 50);
      const now = Date.now();

      const prevMap = competitionProgressRef.current;
      const existing: CompetitionUserProgress = prevMap[program.id] || {
        competitionId: program.id,
        unlockedRoundIndex: 0,
        completed: false,
        bestAttempts: {},
        updatedAtMs: now,
      };
      const prevAttempt = existing.bestAttempts[roundCfg.id];
      const shouldReplaceBest =
        !prevAttempt ||
        percentage > prevAttempt.percentage ||
        (percentage === prevAttempt.percentage && durationSec < prevAttempt.durationSec);

      const nextBestAttempts = {
        ...existing.bestAttempts,
        ...(shouldReplaceBest
          ? {
              [roundCfg.id]: {
                roundId: roundCfg.id,
                roundIndex: safeIdx,
                percentage,
                correctCount,
                totalQuestions,
                durationSec,
                passed,
                completedAtMs: now,
              },
            }
          : {}),
      };

      const nextUnlocked = passed
        ? Math.min(3, Math.max(existing.unlockedRoundIndex, safeIdx + 1))
        : existing.unlockedRoundIndex;
      const completedAll = safeIdx === 3 || existing.completed;

      let awarded: CompetitionAwardRecord | undefined;
      if (safeIdx === 3) {
        const roundScores = program.rounds.map((r) => nextBestAttempts[r.id]?.percentage ?? 0);
        const totalDurationSec = program.rounds.reduce(
          (acc, r) => acc + (nextBestAttempts[r.id]?.durationSec ?? 0),
          0
        );
        const overallPct = Math.round(
          roundScores.reduce((sum, s) => sum + s, 0) / Math.max(1, roundScores.length)
        );
        const evaluated = evaluateCompetitionAward({
          track: program.track,
          overallPercentage: overallPct,
          thresholds: program.thresholds,
        });
        const awardId = makeSafeCompetitionId('award');
        awarded = {
          id: awardId,
          uid: uid || 'local',
          competitionId: program.id,
          competitionTitle: program.title,
          track: program.track,
          awardTier: evaluated.awardTier,
          awardLabel: evaluated.awardLabel,
          ...(typeof evaluated.rankNumber === 'number'
            ? { rankNumber: evaluated.rankNumber }
            : {}),
          overallPercentage: overallPct,
          roundScores,
          totalDurationSec,
          recipientName: userProfile?.displayName || 'អ្នកសិក្សាឆ្នើម',
          certificateCode: buildCertificateCode(program.id, now),
          awardedAtMs: now,
        };

        setCompetitionAwards((prev) => {
          const next = [awarded!, ...prev];
          competitionAwardsRef.current = next;
          saveLocalCompetitionAwards(next);
          return next;
        });

        if (uid) {
          void upsertCompetitionAwardInFirestore(uid, awarded).catch(() => {});
        }

        setPraiseEvent({
          id: `comp_award_${awardId}`,
          kind: 'medal',
          title: `អបអរសាទរ! ${evaluated.awardLabel}`,
          subtitle: `${program.title} · មធ្យមភាគ ${overallPct}%`,
          message:
            'អ្នកបានបញ្ចប់ទាំង ៤ វគ្គដោយជោគជ័យ! បណ្ណសរសើរ និងពានរបស់អ្នកត្រូវបានរក្សាទុកក្នុងបន្ទប់មេដាយ។',
          imageKey: 'trophy',
          sound: 'medal',
        });
        playSound('medal');
      } else if (passed) {
        playSound('applause');
      } else {
        playSound('finish');
      }

      const nextProg: CompetitionUserProgress = {
        ...existing,
        unlockedRoundIndex: nextUnlocked,
        completed: completedAll,
        bestAttempts: nextBestAttempts,
        latestAwardId: awarded?.id || existing.latestAwardId,
        updatedAtMs: now,
      };
      const nextMap = { ...prevMap, [program.id]: nextProg };
      competitionProgressRef.current = nextMap;
      setCompetitionProgressMap(nextMap);
      saveLocalCompetitionProgressMap(nextMap);

      // Update official Cloud leaderboard entry
      if (program.scope === 'official' && uid && userProfile) {
        const roundScores = program.rounds.map((r) => nextBestAttempts[r.id]?.percentage ?? 0);
        const avgPct = Math.round(
          roundScores.reduce((s, v) => s + v, 0) / Math.max(1, safeIdx === 3 ? 4 : safeIdx + 1)
        );
        const totalDur = program.rounds.reduce(
          (acc, r) => acc + (nextBestAttempts[r.id]?.durationSec ?? 0),
          0
        );
        void upsertCompetitionEntryInFirestore({
          uid,
          competitionId: program.id,
          displayName: userProfile.displayName || 'អ្នកសិក្សា',
          photoURL: userProfile.photoURL || '',
          highestRoundIndex: nextUnlocked,
          finalScorePercent: awarded ? awarded.overallPercentage : avgPct,
          totalDurationSec: totalDur,
          awardTier: awarded?.awardTier || '',
          awardLabel: awarded?.awardLabel || '',
          completed: completedAll,
          updatedAtMs: now,
        }).catch(() => {});
      }

      return { passed, award: awarded };
    },
    [uid, userProfile, playSound]
  );

  const handleEditQuestion = useCallback(
    (updated: Question) => {
      if (!canEditQuestion(updated)) {
        notify(
          'អាចកែសម្រួលបានតែសំណួរដែលអ្នកជាអ្នកបង្កើត ឬ Admin ប៉ុណ្ណោះ!',
          'warning'
        );
        return;
      }
      const stamped: Question = {
        ...updated,
        updatedAtMs: Date.now(),
      };
      setAppData((prev) => ({
        ...prev,
        questions: prev.questions.map((q) =>
          q.id === stamped.id ? stamped : q
        ),
      }));
      playSound('correct');
      notify('បានកែសម្រួលសំណួរ និងចម្លើយដោយជោគជ័យ!', 'success');
      if (uid && hasBankAccess) {
        const cat = appData.categories.find(
          (c) => c.id === stamped.categoryId
        );
        const ensureCat =
          cat && !cloudCatIdSet.has(cat.id) ? cat : undefined;
        const fallbackOp: PendingSyncOp = {
          id: makeOpId('q_upsert'),
          kind: 'question-upsert',
          questionId: stamped.id,
          question: stamped,
          ensureCategory: ensureCat,
          createdAtMs: Date.now(),
        };
        if (cloudQuestionIdSet.has(stamped.id)) {
          void updateQuestionInFirestore(stamped).catch((err) => {
            handleFirestoreMutationError(err, fallbackOp);
          });
        } else {
          void createQuestionInFirestore(stamped, uid, ensureCat).catch(
            (err) => {
              handleFirestoreMutationError(err, fallbackOp);
            }
          );
        }
      }
    },
    [
      canEditQuestion,
      notify,
      playSound,
      uid,
      hasBankAccess,
      cloudQuestionIdSet,
      appData.categories,
      cloudCatIdSet,
      handleFirestoreMutationError,
    ]
  );

  const handleExportExcel = useCallback(() => {
    try {
      const qRows = buildExcelExportRows(appData.questions, appData.categories);
      const statsRows = [
        { Metric: 'TotalAnswered', Value: appData.stats.totalAnswered },
        { Metric: 'TotalCorrect', Value: appData.stats.totalCorrect },
      ];

      const wb = XLSX.utils.book_new();
      const wsQuestions = XLSX.utils.json_to_sheet(qRows);
      const wsStats = XLSX.utils.json_to_sheet(statsRows);

      XLSX.utils.book_append_sheet(wb, wsQuestions, 'Questions');
      XLSX.utils.book_append_sheet(wb, wsStats, 'Statistics');

      XLSX.writeFile(
        wb,
        `ExamPrep_Backup_${new Date().toISOString().slice(0, 10)}.xlsx`
      );
      notify('បាននាំចេញឯកសារ Excel ដោយជោគជ័យ!', 'success');
    } catch {
      notify('មានបញ្ហាក្នុងការនាំចេញឯកសារ Excel!', 'error');
    }
  }, [appData.questions, appData.categories, appData.stats, notify]);

  const mistakeCount = appData.questions.filter((q) => q.status === 'review').length;
  const pendingApprovalCount = adminUsers.filter(
    (u) => u.accessStatus === 'pending'
  ).length;

  const handleExitTvDisplay = useCallback(() => {
    try {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.delete('c');
      nextUrl.searchParams.delete('m');
      nextUrl.searchParams.delete('tv');
      nextUrl.searchParams.delete('lcd');
      if (/^\/(?:(?:c|tv|live|join)\/)?[0-9]{6}\/?$/i.test(nextUrl.pathname)) {
        nextUrl.pathname = '/';
      }
      window.history.replaceState({}, '', nextUrl.toString());
    } catch {
      // Ignore history API errors
    }
    setTvLaunchMode({ mode: 'none' });
  }, []);

  if (tvLaunchMode.mode !== 'none') {
    return (
      <TvDisplayView
        mode={tvLaunchMode.mode}
        initialCode={
          tvLaunchMode.mode === 'tv' || tvLaunchMode.mode === 'lcd'
            ? tvLaunchMode.code
            : ''
        }
        onExit={handleExitTvDisplay}
      />
    );
  }

  return (
    <div className="bg-slate-50 text-slate-800 dark:bg-slate-900 dark:text-slate-100 transition-colors duration-200 min-h-screen flex flex-col">
      <TopNav
        activeTab={activeTab}
        onSelectTab={handleNavigateTab}
        mistakeCount={mistakeCount}
        pendingApprovalCount={pendingApprovalCount}
        darkMode={appData.settings.darkMode}
        onToggleTheme={() =>
          setAppData((prev) => {
            const next = {
              ...prev,
              settings: { ...prev.settings, darkMode: !prev.settings.darkMode },
            };
            scheduleProgressSync(next);
            return next;
          })
        }
        soundEnabled={appData.settings.soundEnabled}
        onToggleSound={() =>
          setAppData((prev) => {
            const nextSound = !prev.settings.soundEnabled;
            notify(
              nextSound ? 'បានបើកសំឡេងជូនដំណឹង' : 'បានបិទសំឡេងជូនដំណឹង',
              'info'
            );
            const next = {
              ...prev,
              settings: { ...prev.settings, soundEnabled: nextSound },
            };
            scheduleProgressSync(next);
            return next;
          })
        }
        calcOpen={calcOpen}
        onToggleCalc={() => {
          playSound('click');
          setCalcOpen((prev) => !prev);
        }}
        timerVisible={timerVisible}
        onToggleTimerVisible={() => {
          playSound('click');
          setTimerVisible((prev) => !prev);
        }}
        authReady={authReady}
        userProfile={userProfile}
        authLoading={authLoading}
        onSignInGoogle={handleSignInGoogle}
        onSignOut={handleSignOut}
      />

      <div className="flex-1 w-full lg:pl-14 flex flex-col">
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 pb-24 lg:pb-10">
        {activeTab === 'dashboard' && (
          <DashboardView
            questions={appData.questions}
            categories={appData.categories}
            stats={appData.stats}
            gamification={gamification}
            onNavigate={(tab, sub) => {
              playSound('click');
              if (tab === 'bank' && sub) {
                setBankSubTab(sub);
              }
              setActiveTab(tab);
            }}
            onOpenPenMode={(mode) => {
              playSound('click');
              setPenEntryMode({ mode, token: Date.now() });
              setActiveTab('pen');
            }}
            onExportExcel={handleExportExcel}
            onOpenPdfBookStudio={() => openPdfBookStudio()}
          />
        )}

        {activeTab === 'progress' && (
          <ProgressAnalyticsView
            logs={activityLogs}
            gamification={gamification}
            questions={appData.questions}
            usageLogs={usageLogs}
            onAddManualLog={(entry) => {
              recordActivity(entry);
              notify('បានកត់ត្រាសកម្មភាពដោយជោគជ័យ!', 'success');
            }}
            onDeleteLog={handleDeleteActivityLog}
            onDeleteUsageLog={handleDeleteUsageLog}
            onClearAllUsageLogs={handleClearAllUsageLogs}
            onPracticeWeakPoints={handlePracticeWeakPoints}
            onTriggerPraise={(event) => {
              setPraiseEvent(event);
              playSound(event.sound);
            }}
            onPlaySound={playSound}
            competitionAwards={competitionAwards}
            onOpenCertificate={(award) => setCertificateTarget(award)}
            onDeleteCompetitionAward={handleDeleteCompetitionAward}
          />
        )}

        {activeTab === 'mcq' && (
          <McqPracticeView
            questions={appData.questions}
            categories={appData.categories}
            overrideSession={mcqOverride}
            onClearOverride={() => setMcqOverride(null)}
            savedDraft={savedSessions.mcq}
            onClearSavedDraft={() => handleClearSavedDraft('mcq')}
            onRequestExitSession={() => handleRequestExitSession(null)}
            onActiveSessionChange={handleActiveSessionChange}
            onRecordAnswer={handleRecordMcqAnswer}
            onEditQuestion={handleEditQuestion}
            canEditQuestion={canEditQuestion}
            onStartTimer={(mins, lbl, initSecs) =>
              handleStartTimer(mins, lbl, 'mcq', initSecs)
            }
            onStopAndHideTimer={handleStopAndHideTimer}
            onPlaySound={playSound}
            onNotify={notify}
            onOpenPdfBookStudio={openPdfBookStudio}
            onFinishModal={(finalScore, total, onConfirm) =>
              requestConfirm(
                'បញ្ចប់ការហ្វឹកហាត់ MCQ!',
                `អ្នកទទួលបានពិន្ទុសរុប ${finalScore} ពិន្ទុ ពីសំណួរទាំង ${total}។`,
                onConfirm,
                'យល់ព្រម',
                false,
                'info'
              )
            }
          />
        )}

        {activeTab === 'pen' && (
          <PenPracticeView
            questions={appData.questions}
            categories={appData.categories}
            overrideSession={penOverride}
            onClearOverride={() => setPenOverride(null)}
            entryModeRequest={penEntryMode}
            onClearEntryModeRequest={() => setPenEntryMode(null)}
            savedDraft={savedSessions.pen}
            onClearSavedDraft={() => handleClearSavedDraft('pen')}
            savedGeneralDraft={savedSessions.pen_general}
            onClearSavedGeneralDraft={() => handleClearSavedDraft('pen_general')}
            onRequestExitSession={() => handleRequestExitSession(null)}
            onActiveSessionChange={handleActiveSessionChange}
            onRateQuestion={handleRatePenQuestion}
            onEditQuestion={handleEditQuestion}
            canEditQuestion={canEditQuestion}
            onStartTimer={(mins, lbl, initSecs) =>
              handleStartTimer(mins, lbl, 'pen', initSecs)
            }
            onStopAndHideTimer={handleStopAndHideTimer}
            onPlaySound={playSound}
            onNotify={notify}
            onOpenPdfBookStudio={openPdfBookStudio}
            onWorkspaceModeChange={setPenWorkspaceMode}
          />
        )}

        {activeTab === 'exam' && (
          <TimedExamView
            questions={appData.questions}
            categories={appData.categories}
            autoSubmitSignal={examAutoSubmitSignal}
            savedDraft={savedSessions.exam}
            onClearSavedDraft={() => handleClearSavedDraft('exam')}
            onRequestExitSession={() => handleRequestExitSession(null)}
            onActiveSessionChange={handleActiveSessionChange}
            onCompleteExam={handleCompleteExam}
            onEditQuestion={handleEditQuestion}
            canEditQuestion={canEditQuestion}
            onStartExamTimer={(mins, initSecs) =>
              handleStartTimer(mins, 'កំពុងប្រឡង', 'exam', initSecs)
            }
            onStopAndHideTimer={handleStopAndHideTimer}
            onRequestConfirm={(title, desc, onConfirm, confirmLabel) =>
              requestConfirm(title, desc, onConfirm, confirmLabel, true, 'info')
            }
            onPlaySound={playSound}
            onNotify={notify}
            onOpenPdfBookStudio={openPdfBookStudio}
            soloCompetitions={soloCompetitions}
            officialCompetitions={officialCompetitions}
            competitionProgressMap={competitionProgressMap}
            competitionAwards={competitionAwards}
            userProfile={userProfile}
            isAdmin={isAdmin}
            onSaveCompetition={handleSaveCompetition}
            onDeleteCompetition={handleDeleteCompetition}
            onCompleteCompetitionRound={handleCompleteCompetitionRound}
            onOpenCertificate={(award) => setCertificateTarget(award)}
            onRefreshOfficialCompetitions={handleRefreshOfficialCompetitions}
          />
        )}

        {activeTab === 'mistakes' && (
          <MistakesView
            questions={appData.questions}
            categories={appData.categories}
            onEditQuestion={handleEditQuestion}
            canEditQuestion={canEditQuestion}
            onNotify={notify}
            onRetrySingle={(q) => {
              playSound('click');
              if (q.type === 'mcq') {
                setMcqOverride({
                  questions: [q],
                  forceShuffleOptions: true,
                  token: Date.now(),
                });
                setActiveTab('mcq');
              } else {
                setPenOverride({ questions: [q], token: Date.now() });
                setActiveTab('pen');
              }
            }}
            onPracticeAllMistakes={() => {
              playSound('click');
              const { mcqQuestions, penQuestions } = buildReviewLaunchBatch(
                appData.questions
              );
              if (mcqQuestions.length > 0) {
                setMcqOverride({
                  questions: mcqQuestions,
                  forceShuffleOptions: true,
                  token: Date.now(),
                });
                setActiveTab('mcq');
              } else if (penQuestions.length > 0) {
                setPenOverride({ questions: penQuestions, token: Date.now() });
                setActiveTab('pen');
              }
            }}
            onResolveMistake={handleResolveMistake}
          />
        )}

        {activeTab === 'bank' && (
          <QuestionBankView
            subTab={bankSubTab}
            onChangeSubTab={setBankSubTab}
            questions={appData.questions}
            categories={appData.categories}
            userProfile={userProfile}
            authReady={authReady}
            authLoading={authLoading}
            adminUsers={adminUsers}
            onSignInGoogle={handleSignInGoogle}
            onSubmitAccessRequest={handleSubmitAccessRequest}
            onAdminUpdateUser={handleAdminUpdateUser}
            onSeedCloudDefaults={handleSeedCloudDefaults}
            onAddQuestion={(q) => {
              const now = Date.now();
              const stamped: Question = {
                ...q,
                createdAtMs: q.createdAtMs ?? now,
                updatedAtMs: q.updatedAtMs ?? now,
              };
              clearPendingDelete('questions', stamped.id);
              setAppData((prev) => ({
                ...prev,
                questions: [...prev.questions, stamped],
              }));
              playSound('correct');
              if (uid && hasBankAccess) {
                const cat = appData.categories.find((c) => c.id === stamped.categoryId);
                const ensureCat =
                  cat && !cloudCatIdSet.has(cat.id) ? cat : undefined;
                void createQuestionInFirestore(stamped, uid, ensureCat).catch((err) => {
                  handleFirestoreMutationError(err, {
                    id: makeOpId('q_upsert'),
                    kind: 'question-upsert',
                    questionId: stamped.id,
                    question: stamped,
                    ensureCategory: ensureCat,
                    createdAtMs: now,
                  });
                });
              }
            }}
            onEditQuestion={handleEditQuestion}
            onDeleteQuestion={(qId) => {
              recordPendingDelete('questions', qId);
              setAppData((prev) => ({
                ...prev,
                questions: prev.questions.filter((q) => q.id !== qId),
              }));
              notify('បានលុបសំណួររួចរាល់', 'info');
              if (uid && hasBankAccess && cloudQuestionIdSet.has(qId)) {
                void deleteQuestionInFirestore(qId)
                  .then(() => clearPendingDelete('questions', qId))
                  .catch((err) => {
                    handleFirestoreMutationError(err, {
                      id: makeOpId('q_del'),
                      kind: 'question-delete',
                      questionId: qId,
                      createdAtMs: Date.now(),
                    });
                  });
              }
            }}
            onImportQuestions={(added, addedCategories) => {
              const now = Date.now();
              const stampedAdded = added.map((q) => ({
                ...q,
                createdAtMs: q.createdAtMs ?? now,
                updatedAtMs: q.updatedAtMs ?? now,
              }));
              setAppData((prev) => ({
                ...prev,
                categories:
                  addedCategories && addedCategories.length > 0
                    ? [...prev.categories, ...addedCategories]
                    : prev.categories,
                questions: [...prev.questions, ...stampedAdded],
              }));
              if (stampedAdded.length > 0) playSound('correct');
              if (uid && hasBankAccess && stampedAdded.length > 0) {
                const catsMap = new Map<string, Category>();
                for (const c of addedCategories || []) {
                  catsMap.set(c.id, c);
                }
                for (const q of stampedAdded) {
                  if (!cloudCatIdSet.has(q.categoryId) && !catsMap.has(q.categoryId)) {
                    const existingCat = appData.categories.find(
                      (c) => c.id === q.categoryId
                    );
                    if (existingCat) catsMap.set(existingCat.id, existingCat);
                  }
                }
                const ensureCats = Array.from(catsMap.values());
                void batchImportToFirestore(stampedAdded, ensureCats, uid).catch(
                  (err) => {
                    if (isOfflineOrTransientError(err)) {
                      for (const cat of ensureCats) {
                        enqueuePendingOp({
                          id: makeOpId('cat_upsert'),
                          kind: 'category-upsert',
                          categoryId: cat.id,
                          category: cat,
                          createdAtMs: now,
                        });
                      }
                      for (const q of stampedAdded) {
                        enqueuePendingOp({
                          id: makeOpId('q_upsert'),
                          kind: 'question-upsert',
                          questionId: q.id,
                          question: q,
                          createdAtMs: now,
                        });
                      }
                      setSyncStatus('offline');
                    } else {
                      setAsyncError(
                        err instanceof Error ? err : new Error(String(err))
                      );
                    }
                  }
                );
              }
            }}
            onAddCategory={(name) => {
              const now = Date.now();
              const newCat: Category = {
                id: `cat_${now}`,
                name,
                createdBy: uid || undefined,
              };
              clearPendingDelete('categories', newCat.id);
              setAppData((prev) => ({
                ...prev,
                categories: [...prev.categories, newCat],
              }));
              notify('បានបង្កើតប្រភេទវិញ្ញាសាថ្មី!', 'success');
              if (uid && hasBankAccess) {
                void createCategoryInFirestore(newCat, uid).catch((err) => {
                  handleFirestoreMutationError(err, {
                    id: makeOpId('cat_upsert'),
                    kind: 'category-upsert',
                    categoryId: newCat.id,
                    category: newCat,
                    createdAtMs: now,
                  });
                });
              }
            }}
            onEditCategory={(catId, name) => {
              const updatedCat: Category = { id: catId, name, createdBy: uid || undefined };
              setAppData((prev) => ({
                ...prev,
                categories: prev.categories.map((c) =>
                  c.id === catId ? { ...c, name } : c
                ),
              }));
              notify('បានកែប្រែឈ្មោះវិញ្ញាសារួចរាល់!', 'success');
              if (uid && hasBankAccess) {
                const fallbackOp: PendingSyncOp = {
                  id: makeOpId('cat_upsert'),
                  kind: 'category-upsert',
                  categoryId: catId,
                  category: updatedCat,
                  createdAtMs: Date.now(),
                };
                if (cloudCatIdSet.has(catId)) {
                  void updateCategoryInFirestore(catId, name).catch((err) => {
                    handleFirestoreMutationError(err, fallbackOp);
                  });
                } else {
                  void createCategoryInFirestore(updatedCat, uid).catch((err) => {
                    handleFirestoreMutationError(err, fallbackOp);
                  });
                }
              }
            }}
            onDeleteCategory={(catId) => {
              recordPendingDelete('categories', catId);
              setAppData((prev) => ({
                ...prev,
                categories: prev.categories.filter((c) => c.id !== catId),
              }));
              notify('បានលុបប្រភេទវិញ្ញាសា!', 'info');
              if (uid && hasBankAccess && cloudCatIdSet.has(catId)) {
                void deleteCategoryInFirestore(catId)
                  .then(() => clearPendingDelete('categories', catId))
                  .catch((err) => {
                    handleFirestoreMutationError(err, {
                      id: makeOpId('cat_del'),
                      kind: 'category-delete',
                      categoryId: catId,
                      createdAtMs: Date.now(),
                    });
                  });
              }
            }}
            onRenameSubject={(oldSubject, newSubject) => {
              const canModifyFn = (q: Question) =>
                isAdmin || !q.createdBy || q.createdBy === uid;
              const result = renameSubjectInQuestions(
                appData.questions,
                oldSubject,
                newSubject,
                canModifyFn
              );
              if (result.updatedQuestions.length === 0) {
                if (result.skippedCount > 0) {
                  notify(
                    'អាចកែឈ្មោះបានតែមុខវិជ្ជានៃសំណួរដែលអ្នកជាអ្នកបង្កើត ឬ Admin ប៉ុណ្ណោះ!',
                    'warning'
                  );
                }
                return;
              }
              setAppData((prev) => ({
                ...prev,
                questions: renameSubjectInQuestions(
                  prev.questions,
                  oldSubject,
                  newSubject,
                  canModifyFn
                ).questions,
              }));
              playSound('correct');
              const suffix =
                result.skippedCount > 0
                  ? ` (រំលង ${result.skippedCount} សំណួររបស់អ្នកដទៃ)`
                  : '';
              notify(
                `បានប្តូរឈ្មោះមុខវិជ្ជាពី "${oldSubject}" ទៅជា "${newSubject.trim()}" (${result.updatedQuestions.length} សំណួរ)${suffix}`,
                'success'
              );
              if (uid && hasBankAccess) {
                const cloudUpdated = result.updatedQuestions.filter((q) =>
                  cloudQuestionIdSet.has(q.id)
                );
                const localUpdated = result.updatedQuestions.filter(
                  (q) => !cloudQuestionIdSet.has(q.id)
                );
                if (cloudUpdated.length > 0) {
                  void batchRenameSubjectInFirestore(cloudUpdated, newSubject).catch(
                    (err) => {
                      if (isOfflineOrTransientError(err)) {
                        for (const cq of cloudUpdated) {
                          enqueuePendingOp({
                            id: makeOpId('q_upsert'),
                            kind: 'question-upsert',
                            questionId: cq.id,
                            question: { ...cq, subject: newSubject.trim(), updatedAtMs: Date.now() },
                            createdAtMs: Date.now(),
                          });
                        }
                        setSyncStatus('offline');
                      } else {
                        setAsyncError(err instanceof Error ? err : new Error(String(err)));
                      }
                    }
                  );
                }
                for (const lq of localUpdated) {
                  const cat = appData.categories.find((c) => c.id === lq.categoryId);
                  const ensureCat =
                    cat && !cloudCatIdSet.has(cat.id) ? cat : undefined;
                  void createQuestionInFirestore(lq, uid, ensureCat).catch((err) => {
                    handleFirestoreMutationError(err, {
                      id: makeOpId('q_upsert'),
                      kind: 'question-upsert',
                      questionId: lq.id,
                      question: lq,
                      ensureCategory: ensureCat,
                      createdAtMs: Date.now(),
                    });
                  });
                }
              }
            }}
            onMoveQuestionsToSubject={(questionIds, targetSubject) => {
              const trimmedTarget = targetSubject.trim();
              if (!trimmedTarget) return;
              const canModifyFn = (q: Question) =>
                isAdmin || !q.createdBy || q.createdBy === uid;
              const result = moveQuestionsToSubject(
                appData.questions,
                questionIds,
                trimmedTarget,
                canModifyFn
              );
              if (result.updatedQuestions.length === 0) {
                if (result.skippedCount > 0) {
                  notify(
                    'អាចផ្ទេរបានតែសំណួរដែលអ្នកជាអ្នកបង្កើត ឬ Admin ប៉ុណ្ណោះ!',
                    'warning'
                  );
                } else {
                  notify('សំណួរដែលបានជ្រើសស្ថិតក្នុងមុខវិជ្ជានេះរួចហើយ!', 'info');
                }
                return;
              }
              setAppData((prev) => ({
                ...prev,
                questions: moveQuestionsToSubject(
                  prev.questions,
                  questionIds,
                  trimmedTarget,
                  canModifyFn
                ).questions,
              }));
              playSound('correct');
              const suffix =
                result.skippedCount > 0
                  ? ` (រំលង ${result.skippedCount} សំណួររបស់អ្នកដទៃ)`
                  : '';
              notify(
                `បានផ្ទេរសំណួរចំនួន ${result.updatedQuestions.length} ទៅកាន់មុខវិជ្ជា "${trimmedTarget}"${suffix}`,
                'success'
              );
              if (uid && hasBankAccess) {
                const cloudUpdated = result.updatedQuestions.filter((q) =>
                  cloudQuestionIdSet.has(q.id)
                );
                const localUpdated = result.updatedQuestions.filter(
                  (q) => !cloudQuestionIdSet.has(q.id)
                );
                if (cloudUpdated.length > 0) {
                  void batchRenameSubjectInFirestore(cloudUpdated, trimmedTarget).catch(
                    (err) => {
                      if (isOfflineOrTransientError(err)) {
                        for (const cq of cloudUpdated) {
                          enqueuePendingOp({
                            id: makeOpId('q_upsert'),
                            kind: 'question-upsert',
                            questionId: cq.id,
                            question: { ...cq, subject: trimmedTarget, updatedAtMs: Date.now() },
                            createdAtMs: Date.now(),
                          });
                        }
                        setSyncStatus('offline');
                      } else {
                        setAsyncError(err instanceof Error ? err : new Error(String(err)));
                      }
                    }
                  );
                }
                for (const lq of localUpdated) {
                  const cat = appData.categories.find((c) => c.id === lq.categoryId);
                  const ensureCat =
                    cat && !cloudCatIdSet.has(cat.id) ? cat : undefined;
                  void createQuestionInFirestore(lq, uid, ensureCat).catch((err) => {
                    handleFirestoreMutationError(err, {
                      id: makeOpId('q_upsert'),
                      kind: 'question-upsert',
                      questionId: lq.id,
                      question: lq,
                      ensureCategory: ensureCat,
                      createdAtMs: Date.now(),
                    });
                  });
                }
              }
            }}
            onAssignQuestionsToCategory={(questionIds, targetCategoryId) => {
              const canModifyFn = (q: Question) =>
                isAdmin || !q.createdBy || q.createdBy === uid;
              const result = assignQuestionsToCategory(
                appData.questions,
                questionIds,
                targetCategoryId,
                canModifyFn
              );
              if (result.updatedQuestions.length === 0) {
                if (result.skippedCount > 0) {
                  notify(
                    'អាចបញ្ចូលបានតែសំណួរដែលអ្នកជាអ្នកបង្កើត ឬ Admin ប៉ុណ្ណោះ!',
                    'warning'
                  );
                }
                return;
              }
              setAppData((prev) => ({
                ...prev,
                questions: assignQuestionsToCategory(
                  prev.questions,
                  questionIds,
                  targetCategoryId,
                  canModifyFn
                ).questions,
              }));
              playSound('correct');
              const targetCatName =
                appData.categories.find((c) => c.id === targetCategoryId)?.name ||
                'វិញ្ញាសា';
              const suffix =
                result.skippedCount > 0
                  ? ` (រំលង ${result.skippedCount} សំណួររបស់អ្នកដទៃ)`
                  : '';
              notify(
                `បានបញ្ចូលសំណួរចំនួន ${result.updatedQuestions.length} ទៅក្នុងវិញ្ញាសា "${targetCatName}"${suffix}`,
                'success'
              );
              if (uid && hasBankAccess) {
                const cloudUpdated = result.updatedQuestions.filter((q) =>
                  cloudQuestionIdSet.has(q.id)
                );
                const localUpdated = result.updatedQuestions.filter(
                  (q) => !cloudQuestionIdSet.has(q.id)
                );
                if (cloudUpdated.length > 0) {
                  void batchAssignCategoryInFirestore(
                    cloudUpdated,
                    targetCategoryId
                  ).catch((err) => {
                    if (isOfflineOrTransientError(err)) {
                      for (const cq of cloudUpdated) {
                        enqueuePendingOp({
                          id: makeOpId('q_upsert'),
                          kind: 'question-upsert',
                          questionId: cq.id,
                          question: { ...cq, categoryId: targetCategoryId, updatedAtMs: Date.now() },
                          createdAtMs: Date.now(),
                        });
                      }
                      setSyncStatus('offline');
                    } else {
                      setAsyncError(err instanceof Error ? err : new Error(String(err)));
                    }
                  });
                }
                const targetCat = appData.categories.find(
                  (c) => c.id === targetCategoryId
                );
                const ensureCat =
                  targetCat && !cloudCatIdSet.has(targetCat.id)
                    ? targetCat
                    : undefined;
                for (const lq of localUpdated) {
                  void createQuestionInFirestore(lq, uid, ensureCat).catch((err) => {
                    handleFirestoreMutationError(err, {
                      id: makeOpId('q_upsert'),
                      kind: 'question-upsert',
                      questionId: lq.id,
                      question: lq,
                      ensureCategory: ensureCat,
                      createdAtMs: Date.now(),
                    });
                  });
                }
              }
            }}
            onExportExcel={handleExportExcel}
            onOpenPdfBookStudio={openPdfBookStudio}
            onRequestConfirm={requestConfirm}
            onNotify={notify}
          />
        )}
      </main>
      </div>

      <FloatingTimerWidget
        visible={timerVisible}
        command={timerCommand}
        pauseSignal={pauseSignal}
        onSecondsChange={(secs) => {
          timerSecondsLeftRef.current = secs;
        }}
        onTimerComplete={handleTimerComplete}
        onPlaySound={playSound}
        onNotify={notify}
      />

      <FloatingCalculator
        open={calcOpen}
        onClose={() => setCalcOpen(false)}
      />

      <PdfBookStudioModal
        open={pdfStudioState.open}
        onClose={() => setPdfStudioState({ open: false, preset: null })}
        questions={appData.questions}
        categories={appData.categories}
        initialPreset={pdfStudioState.preset}
        onNotify={notify}
      />

      <ExitSessionModal
        open={exitPrompt.open}
        mode={exitPrompt.mode}
        onSaveAndExit={handleSaveAndExitSession}
        onDiscardAndExit={handleDiscardAndExitSession}
        onCancel={handleCancelExitSession}
      />

      <ConfirmModal
        dialog={confirmDialog}
        onClose={() =>
          setConfirmDialog((prev) => ({ ...prev, open: false, onConfirm: null }))
        }
      />

      <CelebrationModal
        event={praiseEvent}
        onClose={() => setPraiseEvent(null)}
        onPlaySound={playSound}
        onOpenProgressTab={() => {
          setPraiseEvent(null);
          setActiveTab('progress');
        }}
      />

      <CertificateModal
        award={certificateTarget}
        onClose={() => setCertificateTarget(null)}
        onNotify={notify}
      />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) =>
          setToasts((prev) => prev.filter((t) => t.id !== id))
        }
      />

      <OfflineIndicator
        syncStatus={syncStatus}
        pendingCount={pendingSyncCount}
        isSignedIn={Boolean(uid)}
      />
    </div>
  );
}
