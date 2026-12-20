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
  deleteCategoryInFirestore,
  deleteQuestionInFirestore,
  ensureUserProfile,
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
  loadGeneralLibrary,
  persistGeneralLibrary,
  saveDocumentToGeneralLibrary,
} from './utils/generalWorkspace';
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
import { OfflineIndicator } from './components/OfflineIndicator';
import { QuestionBankView } from './components/QuestionBankView';
import {
  PdfBookStudioModal,
  type PdfBookInitialPreset,
} from './components/PdfBookStudioModal';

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
  try {
    window.localStorage.setItem(SAVED_SESSIONS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Fallback without heavy pen canvas drawings if storage quota is exceeded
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
      // Ignore unrecoverable storage quota errors
    }
  }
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

  const activeSessionRef = useRef<ActiveSessionHandle | null>(null);
  const timerSecondsLeftRef = useRef<number>(900);

  const progressSaveTimerRef = useRef<number | null>(null);
  const skipNextProgressSaveRef = useRef<boolean>(false);

  if (asyncError) {
    throw asyncError;
  }

  const notify = useCallback((message: string, kind: ToastKind = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, kind }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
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
      } catch (err) {
        setAsyncError(err instanceof Error ? err : new Error(String(err)));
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
        if (profile) setUserProfile(profile);
      },
      (err) => setAsyncError(err)
    );

    const unsubCats = subscribePublicCategories(
      (cats) => setCloudCategories(cats),
      (err) => setAsyncError(err)
    );

    const unsubQuestions = subscribePublicQuestions(
      (qs) => setCloudQuestions(qs),
      (err) => setAsyncError(err)
    );

    const unsubProgress = subscribeUserProgress(
      uid,
      (progress) => {
        if (!progress) return;
        skipNextProgressSaveRef.current = true;
        setCloudQuestionStates(progress.questionStates);
        setAppData((prev) => ({
          ...prev,
          stats: progress.stats,
          settings: progress.settings,
          questions: prev.questions.map((q) => {
            const st = progress.questionStates[q.id];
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
      },
      (err) => setAsyncError(err)
    );

    return () => {
      unsubProfile();
      unsubCats();
      unsubQuestions();
      unsubProgress();
    };
  }, [authReady, uid]);

  // Admin-only Users List Subscription
  useEffect(() => {
    if (!authReady || !uid || !isAdmin) {
      setAdminUsers([]);
      return;
    }
    const unsubUsers = subscribeAllUsersForAdmin(
      (users) => setAdminUsers(users),
      (err) => setAsyncError(err)
    );
    return unsubUsers;
  }, [authReady, uid, isAdmin]);

  // Merge cloud categories & questions cleanly into appData when authenticated
  useEffect(() => {
    if (!uid || cloudCategories === null || cloudQuestions === null) return;

    setAppData((prev) => {
      const mergedCategories =
        cloudCategories.length > 0 ? cloudCategories : DEFAULT_CATEGORIES;

      const baseQuestions =
        cloudQuestions.length > 0
          ? cloudQuestions.map((cq) => {
              const existingLocal = prev.questions.find((pq) => pq.id === cq.id);
              const cloudState = cloudQuestionStates[cq.id];
              return {
                ...cq,
                status: cloudState?.status || existingLocal?.status || 'unlearned',
                attempts: cloudState?.attempts ?? existingLocal?.attempts ?? 0,
                correctCount:
                  cloudState?.correctCount ?? existingLocal?.correctCount ?? 0,
              };
            })
          : prev.questions;

      return {
        ...prev,
        categories: mergedCategories,
        questions: baseQuestions,
      };
    });
  }, [uid, cloudCategories, cloudQuestions, cloudQuestionStates]);

  // Persist locally
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
    } catch {
      // Ignore quota errors
    }
  }, [appData]);

  // Debounced sync of personal progress to Firestore (when signed in)
  const scheduleProgressSync = useCallback(
    (nextState: AppDataState) => {
      if (!uid) return;
      if (skipNextProgressSaveRef.current) {
        skipNextProgressSaveRef.current = false;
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
        ).catch((err) => {
          setAsyncError(err instanceof Error ? err : new Error(String(err)));
        });
      }, 1200);
    },
    [uid]
  );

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
      }
    },
    []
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
    },
    [scheduleProgressSync]
  );

  const handleRatePenQuestion = useCallback(
    (questionId: string, isGood: boolean) => {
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
    },
    [scheduleProgressSync]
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
    },
    [scheduleProgressSync]
  );

  const handleResolveMistake = useCallback(
    (questionId: string) => {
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
      playSound('correct');
      notify('បានដកសំណួរចេញពីបញ្ជីរំលឹករួចរាល់!', 'success');
    },
    [playSound, notify, scheduleProgressSync]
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
        if (cloudQuestionIdSet.has(stamped.id)) {
          void updateQuestionInFirestore(stamped).catch((err) => {
            setAsyncError(err instanceof Error ? err : new Error(String(err)));
          });
        } else {
          const cat = appData.categories.find(
            (c) => c.id === stamped.categoryId
          );
          const ensureCat =
            cat && !cloudCatIdSet.has(cat.id) ? cat : undefined;
          void createQuestionInFirestore(stamped, uid, ensureCat).catch(
            (err) => {
              setAsyncError(
                err instanceof Error ? err : new Error(String(err))
              );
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
                  setAsyncError(err instanceof Error ? err : new Error(String(err)));
                });
              }
            }}
            onEditQuestion={handleEditQuestion}
            onDeleteQuestion={(qId) => {
              setAppData((prev) => ({
                ...prev,
                questions: prev.questions.filter((q) => q.id !== qId),
              }));
              notify('បានលុបសំណួររួចរាល់', 'info');
              if (uid && hasBankAccess && cloudQuestionIdSet.has(qId)) {
                void deleteQuestionInFirestore(qId).catch((err) => {
                  setAsyncError(err instanceof Error ? err : new Error(String(err)));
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
                void batchImportToFirestore(
                  stampedAdded,
                  Array.from(catsMap.values()),
                  uid
                ).catch((err) => {
                  setAsyncError(err instanceof Error ? err : new Error(String(err)));
                });
              }
            }}
            onAddCategory={(name) => {
              const newCat: Category = {
                id: `cat_${Date.now()}`,
                name,
                createdBy: uid || undefined,
              };
              setAppData((prev) => ({
                ...prev,
                categories: [...prev.categories, newCat],
              }));
              notify('បានបង្កើតប្រភេទវិញ្ញាសាថ្មី!', 'success');
              if (uid && hasBankAccess) {
                void createCategoryInFirestore(newCat, uid).catch((err) => {
                  setAsyncError(err instanceof Error ? err : new Error(String(err)));
                });
              }
            }}
            onEditCategory={(catId, name) => {
              setAppData((prev) => ({
                ...prev,
                categories: prev.categories.map((c) =>
                  c.id === catId ? { ...c, name } : c
                ),
              }));
              notify('បានកែប្រែឈ្មោះវិញ្ញាសារួចរាល់!', 'success');
              if (uid && hasBankAccess) {
                if (cloudCatIdSet.has(catId)) {
                  void updateCategoryInFirestore(catId, name).catch((err) => {
                    setAsyncError(err instanceof Error ? err : new Error(String(err)));
                  });
                } else {
                  void createCategoryInFirestore({ id: catId, name }, uid).catch(
                    (err) => {
                      setAsyncError(
                        err instanceof Error ? err : new Error(String(err))
                      );
                    }
                  );
                }
              }
            }}
            onDeleteCategory={(catId) => {
              setAppData((prev) => ({
                ...prev,
                categories: prev.categories.filter((c) => c.id !== catId),
              }));
              notify('បានលុបប្រភេទវិញ្ញាសា!', 'info');
              if (uid && hasBankAccess && cloudCatIdSet.has(catId)) {
                void deleteCategoryInFirestore(catId).catch((err) => {
                  setAsyncError(err instanceof Error ? err : new Error(String(err)));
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
                      setAsyncError(err instanceof Error ? err : new Error(String(err)));
                    }
                  );
                }
                for (const lq of localUpdated) {
                  const cat = appData.categories.find((c) => c.id === lq.categoryId);
                  const ensureCat =
                    cat && !cloudCatIdSet.has(cat.id) ? cat : undefined;
                  void createQuestionInFirestore(lq, uid, ensureCat).catch((err) => {
                    setAsyncError(err instanceof Error ? err : new Error(String(err)));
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
                      setAsyncError(err instanceof Error ? err : new Error(String(err)));
                    }
                  );
                }
                for (const lq of localUpdated) {
                  const cat = appData.categories.find((c) => c.id === lq.categoryId);
                  const ensureCat =
                    cat && !cloudCatIdSet.has(cat.id) ? cat : undefined;
                  void createQuestionInFirestore(lq, uid, ensureCat).catch((err) => {
                    setAsyncError(err instanceof Error ? err : new Error(String(err)));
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
                    setAsyncError(err instanceof Error ? err : new Error(String(err)));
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
                    setAsyncError(err instanceof Error ? err : new Error(String(err)));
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

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) =>
          setToasts((prev) => prev.filter((t) => t.id !== id))
        }
      />

      <OfflineIndicator />
    </div>
  );
}
