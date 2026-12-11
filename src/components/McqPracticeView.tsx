import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookmarkCheck,
  Check,
  CheckCircle2,
  Clock,
  Edit2,
  Flame,
  ListOrdered,
  Play,
  Printer,
  Shuffle,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  Category,
  Question,
  QuestionStatus,
  SavedMcqSession,
  SessionMode,
  ToastKind,
} from '../types/exam';
import {
  applySessionOptionOrders,
  buildSessionOptionOrders,
  clampMinutes,
  countAnsweredInMcqMap,
  filterQuestions,
  formatClock,
  getUniqueGradeLevels,
  getUniqueSubjects,
  resolveCanonicalQuestion,
  resolveSavedQuestions,
  restoreMcqAnswersFromDraft,
  stepQuestionIndex,
  updateQuestionInSessionList,
} from '../utils/examLogic';
import type { SoundEffect } from '../utils/sound';
import {
  QuestionPickerPanel,
  type QuestionSelectionMode,
} from './QuestionPickerPanel';
import { EditQuestionModal } from './EditQuestionModal';
import type { PdfBookInitialPreset } from './PdfBookStudioModal';

export interface ActiveMcqSessionHandle {
  mode: SessionMode;
  buildDraft: (remainingSeconds: number) => SavedMcqSession | null;
  exitNow: () => void;
}

interface McqPracticeViewProps {
  questions: Question[];
  categories: Category[];
  overrideSession: {
    questions: Question[];
    token: number;
    forceShuffleOptions?: boolean;
  } | null;
  onClearOverride: () => void;
  savedDraft?: SavedMcqSession;
  onClearSavedDraft: () => void;
  onRequestExitSession: () => void;
  onActiveSessionChange: (handle: ActiveMcqSessionHandle | null) => void;
  onRecordAnswer: (questionId: string, isCorrect: boolean) => void;
  onEditQuestion?: (updated: Question) => void;
  canEditQuestion?: (q: Question) => boolean;
  onStartTimer: (minutes: number, label: string, initialSeconds?: number) => void;
  onStopAndHideTimer: () => void;
  onPlaySound: (effect: SoundEffect) => void;
  onNotify: (message: string, kind: ToastKind) => void;
  onFinishModal: (score: number, total: number, onConfirm: () => void) => void;
  onOpenPdfBookStudio?: (preset?: PdfBookInitialPreset) => void;
}

const KHMER_LABELS = ['ក', 'ខ', 'គ', 'ឃ', 'ង'];

export const McqPracticeView: React.FC<McqPracticeViewProps> = ({
  questions,
  categories,
  overrideSession,
  onClearOverride,
  savedDraft,
  onClearSavedDraft,
  onRequestExitSession,
  onActiveSessionChange,
  onRecordAnswer,
  onEditQuestion,
  canEditQuestion,
  onStartTimer,
  onStopAndHideTimer,
  onPlaySound,
  onNotify,
  onFinishModal,
  onOpenPdfBookStudio,
}) => {
  // Setup filters
  const [subject, setSubject] = useState<string>('all');
  const [gradeLevel, setGradeLevel] = useState<string>('all');
  const [categoryId, setCategoryId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<QuestionStatus | 'all'>('all');
  const [countInput, setCountInput] = useState<string>('10');
  const [minutesInput, setMinutesInput] = useState<string>('15');
  const [selectionMode, setSelectionMode] = useState<QuestionSelectionMode>('auto');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [shuffleOptions, setShuffleOptions] = useState<boolean>(false);

  // Active session state
  const [sessionQuestions, setSessionQuestions] = useState<Question[] | null>(null);
  const [sessionShuffled, setSessionShuffled] = useState<boolean>(false);
  const [sessionOptionOrders, setSessionOptionOrders] = useState<Record<string, number[]>>(
    {}
  );
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [score, setScore] = useState<number>(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);

  const latestRef = useRef({
    sessionQuestions,
    sessionShuffled,
    sessionOptionOrders,
    currentIndex,
    streak,
    score,
    selectedAnswers,
  });
  latestRef.current = {
    sessionQuestions,
    sessionShuffled,
    sessionOptionOrders,
    currentIndex,
    streak,
    score,
    selectedAnswers,
  };

  const exitImmediately = useCallback(() => {
    onStopAndHideTimer();
    onClearOverride();
    setSessionQuestions(null);
    setSessionShuffled(false);
    setSessionOptionOrders({});
    setSelectedAnswers({});
    setEditingQuestion(null);
  }, [onStopAndHideTimer, onClearOverride]);

  useEffect(() => {
    if (!sessionQuestions) {
      onActiveSessionChange(null);
      return;
    }
    onActiveSessionChange({
      mode: 'mcq',
      buildDraft: (remainingSeconds: number) => {
        const cur = latestRef.current;
        if (!cur.sessionQuestions || cur.sessionQuestions.length === 0) return null;
        const activeQ = cur.sessionQuestions[cur.currentIndex];
        const curSelectedIdx = activeQ
          ? (cur.selectedAnswers[activeQ.id] ?? null)
          : null;
        return {
          mode: 'mcq',
          questionIds: cur.sessionQuestions.map((q) => q.id),
          currentIndex: cur.currentIndex,
          score: cur.score,
          streak: cur.streak,
          selectedIdx: curSelectedIdx,
          answers: { ...cur.selectedAnswers },
          shuffleOptions: cur.sessionShuffled,
          optionOrders: cur.sessionShuffled ? cur.sessionOptionOrders : undefined,
          remainingSeconds: Math.max(1, Math.floor(remainingSeconds)),
          savedAtMs: Date.now(),
        };
      },
      exitNow: exitImmediately,
    });
  }, [sessionQuestions, onActiveSessionChange, exitImmediately]);

  useEffect(() => {
    return () => onActiveSessionChange(null);
  }, [onActiveSessionChange]);

  const subjects = getUniqueSubjects(questions);
  const gradeLevels = getUniqueGradeLevels(questions);

  const candidateMcqQuestions = questions.filter((q) => {
    if (q.type !== 'mcq') return false;
    if (subject !== 'all' && q.subject !== subject) return false;
    if (gradeLevel !== 'all' && (q.gradeLevel || '').trim() !== gradeLevel) return false;
    if (categoryId !== 'all' && q.categoryId !== categoryId) return false;
    if (statusFilter !== 'all' && q.status !== statusFilter) return false;
    return true;
  });

  // Launch custom MCQ session when coming from Mistakes Review (auto-shuffles QCM options)
  useEffect(() => {
    if (!overrideSession || overrideSession.questions.length === 0) return;
    const mins = clampMinutes(minutesInput, 15, 180);
    const shouldShuffleOpts = overrideSession.forceShuffleOptions ?? shuffleOptions;
    const orders = buildSessionOptionOrders(overrideSession.questions, shouldShuffleOpts);
    const prepared = applySessionOptionOrders(overrideSession.questions, orders);
    setSessionShuffled(shouldShuffleOpts);
    setSessionOptionOrders(orders);
    setSessionQuestions(prepared);
    setCurrentIndex(0);
    setStreak(0);
    setScore(0);
    setSelectedAnswers({});
    onStartTimer(mins, 'ហ្វឹកហាត់ MCQ');
  }, [overrideSession]);

  const handleStart = () => {
    const mins = clampMinutes(minutesInput, 15, 180);
    let chosen: Question[] = [];

    if (selectionMode === 'manual') {
      const idMap = new Map(questions.map((q) => [q.id, q]));
      chosen = selectedIds
        .map((id) => idMap.get(id))
        .filter((q): q is Question => Boolean(q && q.type === 'mcq'));
      if (chosen.length === 0) {
        onNotify('សូមជ្រើសរើសសំណួរយ៉ាងតិច ១ សំណួរ!', 'warning');
        return;
      }
    } else {
      const count = Math.max(1, Math.min(100, parseInt(countInput, 10) || 10));
      chosen = filterQuestions(questions, {
        type: 'mcq',
        subject,
        gradeLevel,
        categoryId,
        status: statusFilter,
        count,
      });
      if (chosen.length === 0) {
        onNotify('រកមិនឃើញសំណួរពហុជ្រើសរើសតាមលក្ខខណ្ឌនេះទេ!', 'warning');
        return;
      }
    }

    const orders = buildSessionOptionOrders(chosen, shuffleOptions);
    const prepared = applySessionOptionOrders(chosen, orders);
    onClearOverride();
    onClearSavedDraft();
    setSessionShuffled(shuffleOptions);
    setSessionOptionOrders(orders);
    setSessionQuestions(prepared);
    setCurrentIndex(0);
    setStreak(0);
    setScore(0);
    setSelectedAnswers({});
    onStartTimer(mins, 'ហ្វឹកហាត់ MCQ');
  };

  const handleResumeDraft = () => {
    if (!savedDraft) return;
    const baseRestored = resolveSavedQuestions(savedDraft.questionIds, questions);
    if (baseRestored.length === 0) {
      onClearSavedDraft();
      onNotify('សំណួរដែលបានរក្សាទុកមិនមាននៅក្នុងឃ្លាំងទៀតទេ', 'warning');
      return;
    }
    const useShuffle = Boolean(savedDraft.shuffleOptions);
    const orders = savedDraft.optionOrders || {};
    const restored = applySessionOptionOrders(baseRestored, orders);
    const safeIdx = Math.min(savedDraft.currentIndex, restored.length - 1);
    const secs = Math.max(1, savedDraft.remainingSeconds);
    const mins = Math.max(1, Math.ceil(secs / 60));
    onClearOverride();
    onClearSavedDraft();
    setShuffleOptions(useShuffle);
    setSessionShuffled(useShuffle);
    setSessionOptionOrders(orders);
    setSessionQuestions(restored);
    setCurrentIndex(safeIdx);
    setStreak(savedDraft.streak);
    setScore(savedDraft.score);
    setSelectedAnswers(restoreMcqAnswersFromDraft(savedDraft));
    onStartTimer(mins, 'ហ្វឹកហាត់ MCQ', secs);
  };

  const handleExit = () => {
    onRequestExitSession();
  };

  const handleSelectOption = (idx: number) => {
    if (!sessionQuestions) return;
    const currentQ = sessionQuestions[currentIndex];
    if (!currentQ || selectedAnswers[currentQ.id] !== undefined) return;
    const isCorrect = idx === currentQ.correctIndex;

    setSelectedAnswers((prev) => ({
      ...prev,
      [currentQ.id]: idx,
    }));
    onRecordAnswer(currentQ.id, isCorrect);

    if (isCorrect) {
      onPlaySound('correct');
      setStreak((prev) => prev + 1);
      setScore((prev) => prev + 10);
    } else {
      onPlaySound('wrong');
      setStreak(0);
    }
  };

  const handlePrevious = useCallback(() => {
    setCurrentIndex((prev) =>
      stepQuestionIndex(prev, sessionQuestions?.length ?? 0, -1)
    );
  }, [sessionQuestions?.length]);

  const handleNext = () => {
    if (!sessionQuestions) return;
    if (currentIndex < sessionQuestions.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      onStopAndHideTimer();
      onClearSavedDraft();
      onPlaySound('finish');
      onFinishModal(score, sessionQuestions.length, exitImmediately);
    }
  };

  useEffect(() => {
    if (!sessionQuestions || editingQuestion) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft' && currentIndex > 0) {
        e.preventDefault();
        handlePrevious();
      } else if (
        e.key === 'ArrowRight' &&
        currentIndex < sessionQuestions.length - 1
      ) {
        e.preventDefault();
        setCurrentIndex((prev) => prev + 1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sessionQuestions, editingQuestion, currentIndex, handlePrevious]);

  if (!sessionQuestions) {
    const resolvedDraftQuestions = savedDraft
      ? resolveSavedQuestions(savedDraft.questionIds, questions)
      : [];

    return (
      <div className="bg-white dark:bg-slate-800 p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm max-w-3xl mx-auto">
        {savedDraft && resolvedDraftQuestions.length > 0 && (
          <div className="mb-6 p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-blue-600 text-white shrink-0">
                <BookmarkCheck className="w-5 h-5" />
              </div>
              <div className="space-y-0.5">
                <h3 className="font-bold text-sm text-blue-900 dark:text-blue-200">
                  មានការហ្វឹកហាត់ MCQ ដែលបានរក្សាទុក
                </h3>
                <p className="text-xs text-blue-700 dark:text-blue-300 flex flex-wrap items-center gap-2 tabular-nums">
                  <span>
                    សំណួរទី {Math.min(savedDraft.currentIndex + 1, resolvedDraftQuestions.length)} / {resolvedDraftQuestions.length}
                  </span>
                  <span>•</span>
                  <span>ពិន្ទុ: {savedDraft.score}</span>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    ម៉ោងនៅសល់ {formatClock(savedDraft.remainingSeconds)}
                  </span>
                  {savedDraft.shuffleOptions && (
                    <>
                      <span>•</span>
                      <span>ចម្រុះជម្រើស</span>
                    </>
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleResumeDraft}
                className="flex-1 sm:flex-initial px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>បន្តធ្វើឡើងវិញ</span>
              </button>
              <button
                type="button"
                onClick={onClearSavedDraft}
                aria-label="លុបការរក្សាទុក MCQ"
                title="លុបចោល"
                className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/30 transition"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div className="flex items-center gap-3 mb-6">
          <div className="p-3 rounded-2xl bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold">
              កំណត់ការហ្វឹកហាត់សំណួរពហុជ្រើសរើស (MCQ)
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              ជ្រើសរើសលក្ខខណ្ឌខាងក្រោម ម៉ោងនឹងមិនទាន់ដើរទេ រហូតដល់អ្នកចុចចាប់ផ្តើម
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
          <div>
            <label htmlFor="mcq-subject" className="block text-sm font-semibold mb-1.5">
              មុខវិជ្ជា
            </label>
            <select
              id="mcq-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            >
              <option value="all">គ្រប់មុខវិជ្ជាទាំងអស់</option>
              {subjects.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="mcq-grade" className="block text-sm font-semibold mb-1.5">
              កម្រិតថ្នាក់
            </label>
            <select
              id="mcq-grade"
              value={gradeLevel}
              onChange={(e) => setGradeLevel(e.target.value)}
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            >
              <option value="all">គ្រប់កម្រិតថ្នាក់ទាំងអស់</option>
              {gradeLevels.map((grade) => (
                <option key={grade} value={grade}>
                  {grade}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="mcq-category" className="block text-sm font-semibold mb-1.5">
              ប្រភេទវិញ្ញាសា
            </label>
            <select
              id="mcq-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            >
              <option value="all">គ្រប់ប្រភេទវិញ្ញាសា</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="mcq-status" className="block text-sm font-semibold mb-1.5">
              ស្ថានភាពសិក្សា
            </label>
            <select
              id="mcq-status"
              value={statusFilter}
              onChange={(e) => {
                const next = e.target.value as QuestionStatus | 'all';
                setStatusFilter(next);
                if (next === 'review') {
                  setShuffleOptions(true);
                }
              }}
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            >
              <option value="all">ទាំងអស់ (All)</option>
              <option value="unlearned">មិនទាន់បានរៀន</option>
              <option value="learned">បានរៀនរួច</option>
              <option value="review">ត្រូវរំលឹកឡើងវិញ</option>
            </select>
          </div>

          <div className="sm:col-span-2 grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="mcq-count" className="block text-sm font-semibold mb-1.5">
                ចំនួនសំណួរ
              </label>
              <input
                id="mcq-count"
                type="number"
                min={1}
                max={100}
                disabled={selectionMode === 'manual'}
                value={selectionMode === 'manual' ? String(selectedIds.length || 0) : countInput}
                onChange={(e) => setCountInput(e.target.value)}
                className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm focus:ring-2 focus:ring-blue-500 outline-none disabled:opacity-60"
              />
            </div>
            <div>
              <label htmlFor="mcq-minutes" className="block text-sm font-semibold mb-1.5">
                កំណត់នាទី
              </label>
              <input
                id="mcq-minutes"
                type="number"
                min={1}
                max={180}
                value={minutesInput}
                onChange={(e) => setMinutesInput(e.target.value)}
                className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
          </div>
        </div>

        <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2 rounded-2xl bg-slate-100 dark:bg-slate-700/60">
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300 px-2">
            ជម្រើសចម្លើយ (ក ខ គ ឃ)៖
          </span>
          <div className="grid grid-cols-2 gap-1.5 flex-1 sm:max-w-md">
            <button
              type="button"
              onClick={() => setShuffleOptions(false)}
              aria-pressed={!shuffleOptions}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                !shuffleOptions
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700'
              }`}
            >
              <ListOrdered className="w-3.5 h-3.5 shrink-0" />
              <span>លំដាប់ដើម</span>
            </button>
            <button
              type="button"
              onClick={() => setShuffleOptions(true)}
              aria-pressed={shuffleOptions}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                shuffleOptions
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700'
              }`}
            >
              <Shuffle className="w-3.5 h-3.5 shrink-0" />
              <span>ចម្រុះជម្រើស</span>
            </button>
          </div>
        </div>

        <QuestionPickerPanel
          mode={selectionMode}
          onModeChange={setSelectionMode}
          candidateQuestions={candidateMcqQuestions}
          selectedIds={selectedIds}
          onChangeSelectedIds={setSelectedIds}
          categories={categories}
          accentColor="blue"
        />

        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={handleStart}
            className="flex-1 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-md transition flex items-center justify-center gap-2"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>ចាប់ផ្តើមហ្វឹកហាត់ឥឡូវនេះ</span>
          </button>

          {onOpenPdfBookStudio && (
            <button
              type="button"
              onClick={() =>
                onOpenPdfBookStudio({
                  layoutMode: 'exam-paper',
                  questionType: 'mcq',
                  subjectFilter: subject,
                  gradeFilter: gradeLevel,
                  categoryFilter: categoryId,
                  selectionMode: selectionMode === 'manual' ? 'manual' : 'filter',
                  selectedIds: selectionMode === 'manual' ? selectedIds : [],
                })
              }
              className="sm:w-auto px-4 py-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-100 font-bold transition flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span>ទាញយកសៀវភៅ / វិញ្ញាសា PDF</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const currentQ = sessionQuestions[currentIndex];
  const total = sessionQuestions.length;
  const catName =
    categories.find((c) => c.id === currentQ.categoryId)?.name || 'ទូទៅ';
  const selectedIdx = selectedAnswers[currentQ.id] ?? null;
  const hasAnswered = selectedIdx !== null;
  const isCorrect = hasAnswered && selectedIdx === currentQ.correctIndex;
  const answeredCount = countAnsweredInMcqMap(sessionQuestions, selectedAnswers);

  const handleOpenEditCurrent = () => {
    const canonical = resolveCanonicalQuestion(currentQ, questions);
    if (canEditQuestion && !canEditQuestion(canonical)) {
      onNotify(
        'អាចកែសម្រួលបានតែសំណួរដែលអ្នកជាអ្នកបង្កើត ឬ Admin ប៉ុណ្ណោះ!',
        'warning'
      );
      return;
    }
    setEditingQuestion(canonical);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      {/* Top Progress & Streak Bar */}
      <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleExit}
              title="ចាកចេញ"
              aria-label="ត្រឡប់ទៅផ្ទាំងកំណត់"
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>ចាកចេញ</span>
            </button>
            <div>
              <div className="flex items-center gap-2 text-sm font-bold tabular-nums">
                <span>
                  សំណួរទី {currentIndex + 1} / {total}
                </span>
                <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  បានឆ្លើយ {answeredCount}/{total}
                </span>
              </div>
              <div className="w-32 sm:w-48 h-2 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden mt-1">
                <div
                  className="h-full bg-blue-600 transition-all duration-300"
                  style={{ width: `${((currentIndex + 1) / total) * 100}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="px-3 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 text-sm font-bold flex items-center gap-1.5 tabular-nums">
              <Flame className="w-4 h-4 fill-current" />
              <span>Streak: {streak}</span>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-sm font-bold tabular-nums">
              ពិន្ទុ: {score}
            </div>
          </div>
        </div>

        {total > 1 && (
          <div
            className="flex items-center gap-1.5 overflow-x-auto pt-1 pb-0.5"
            aria-label="ជ្រើសរើសលេខសំណួរ"
          >
            {sessionQuestions.map((qItem, idx) => {
              const ans = selectedAnswers[qItem.id];
              const isCurrent = idx === currentIndex;
              const isItemAnswered = typeof ans === 'number';
              const isItemCorrect = isItemAnswered && ans === qItem.correctIndex;
              let btnClass =
                'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-700/70 dark:text-slate-300 dark:hover:bg-slate-700';
              if (isCurrent) {
                btnClass =
                  'bg-blue-600 text-white shadow-sm ring-2 ring-blue-300 dark:ring-blue-500/50';
              } else if (isItemAnswered) {
                btnClass = isItemCorrect
                  ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-300'
                  : 'bg-rose-100 text-rose-700 hover:bg-rose-200 dark:bg-rose-900/40 dark:text-rose-300';
              }
              return (
                <button
                  key={qItem.id}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  aria-current={isCurrent ? 'step' : undefined}
                  aria-label={`សំណួរទី ${idx + 1}`}
                  className={`min-w-[34px] h-8 px-2 rounded-lg text-xs font-bold tabular-nums transition shrink-0 ${btnClass}`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Question Card */}
      <div className="bg-white dark:bg-slate-800 p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 text-xs font-semibold">
              {currentQ.subject}
            </span>
            {currentQ.gradeLevel && (
              <span className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 text-xs font-semibold">
                {currentQ.gradeLevel}
              </span>
            )}
            <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-medium">
              {catName}
            </span>
            {sessionShuffled && (
              <span className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1">
                <Shuffle className="w-3 h-3" />
                <span>ចម្រុះជម្រើស</span>
              </span>
            )}
          </div>

          {onEditQuestion && (
            <button
              type="button"
              onClick={handleOpenEditCurrent}
              title="កែសម្រួលសំណួរ និងចម្លើយ"
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-blue-50 dark:bg-slate-700 dark:hover:bg-blue-900/40 text-slate-700 hover:text-blue-700 dark:text-slate-200 dark:hover:text-blue-300 text-xs font-bold inline-flex items-center gap-1.5 transition shrink-0 whitespace-nowrap"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>កែសម្រួល</span>
            </button>
          )}
        </div>

        <h3 className="text-lg sm:text-xl font-bold leading-relaxed mb-6">
          {currentQ.question}
        </h3>

        {/* Options List */}
        <div className="space-y-3">
          {currentQ.options.map((opt, idx) => {
            let optStyle =
              'border-slate-200 dark:border-slate-700 hover:border-blue-500 dark:hover:border-blue-500 bg-slate-50/50 dark:bg-slate-800/50';
            if (hasAnswered) {
              if (idx === currentQ.correctIndex) {
                optStyle =
                  'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-200';
              } else if (idx === selectedIdx) {
                optStyle =
                  'border-rose-500 bg-rose-50 dark:bg-rose-900/30 text-rose-800 dark:text-rose-200';
              } else {
                optStyle =
                  'border-slate-200 dark:border-slate-700 opacity-60 bg-slate-50/40 dark:bg-slate-800/40';
              }
            }

            return (
              <button
                key={idx}
                type="button"
                disabled={hasAnswered}
                onClick={() => handleSelectOption(idx)}
                className={`w-full p-4 rounded-2xl border-2 text-left flex items-center gap-3.5 transition ${optStyle}`}
              >
                <span className="w-8 h-8 rounded-xl bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center justify-center font-bold text-sm shrink-0">
                  {KHMER_LABELS[idx] || idx + 1}
                </span>
                <span className="text-sm sm:text-base font-medium flex-1">{opt}</span>
              </button>
            );
          })}
        </div>

        {/* Instant Explanation Box */}
        {hasAnswered && (
          <div className="mt-6 p-4 rounded-2xl bg-slate-50 dark:bg-slate-700/60 border border-slate-200 dark:border-slate-600">
            <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-sm mb-1.5">
              <div className="flex items-center gap-2">
                {isCorrect ? (
                  <>
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    <span className="text-emerald-600 dark:text-emerald-400">
                      ចម្លើយត្រឹមត្រូវ! អស្ចារ្យណាស់!
                    </span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
                    <span className="text-rose-600 dark:text-rose-400">
                      មិនត្រឹមត្រូវទេ! សំណួរនេះត្រូវបានកត់ត្រាទុកសម្រាប់រំលឹកឡើងវិញ។
                    </span>
                  </>
                )}
              </div>
              {onEditQuestion && (
                <button
                  type="button"
                  onClick={handleOpenEditCurrent}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 hover:border-blue-400 text-xs font-semibold text-blue-600 dark:text-blue-400 inline-flex items-center gap-1 transition whitespace-nowrap"
                >
                  <Edit2 className="w-3 h-3" />
                  <span>កែចម្លើយ/ការពន្យល់</span>
                </button>
              )}
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {currentQ.explanation || 'មិនមានការពន្យល់បន្ថែមទេ។'}
            </p>
          </div>
        )}

        {/* Persistent Back / Next Navigation Bar */}
        <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            disabled={currentIndex === 0}
            onClick={handlePrevious}
            aria-label="ថយក្រោយទៅសំណួរមុន"
            className="px-4 py-2.5 sm:py-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 dark:text-slate-100 text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>ថយក្រោយ</span>
          </button>

          <div className="flex items-center gap-2 ml-auto">
            {hasAnswered ? (
              <button
                type="button"
                onClick={handleNext}
                className={`px-5 py-2.5 sm:py-3 rounded-xl text-white text-xs sm:text-sm font-bold shadow transition inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
                  currentIndex < total - 1
                    ? 'bg-blue-600 hover:bg-blue-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {currentIndex < total - 1 ? (
                  <>
                    <span>សំណួរបន្ទាប់</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </>
                ) : (
                  <>
                    <span>បញ្ចប់ការហ្វឹកហាត់</span>
                    <Check className="w-4 h-4 shrink-0" />
                  </>
                )}
              </button>
            ) : currentIndex < total - 1 ? (
              <button
                type="button"
                onClick={handleNext}
                className="px-4 py-2.5 sm:py-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-bold transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <span>រំលងទៅមុខ</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            ) : answeredCount > 0 ? (
              <button
                type="button"
                onClick={handleNext}
                className="px-4 py-2.5 sm:py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <span>បញ្ចប់ការហ្វឹកហាត់</span>
                <Check className="w-4 h-4 shrink-0" />
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <EditQuestionModal
        question={editingQuestion}
        allQuestions={questions}
        categories={categories}
        lockType={true}
        subtitle="ការកែសម្រួលនឹងធ្វើបច្ចុប្បន្នភាពភ្លាមៗ និងរក្សាទុកទៅឃ្លាំងសំណួរ"
        onClose={() => setEditingQuestion(null)}
        onSave={(updated) => {
          onEditQuestion?.(updated);
          setSessionQuestions((prev) =>
            prev
              ? updateQuestionInSessionList(
                  prev,
                  updated,
                  sessionShuffled ? sessionOptionOrders : undefined
                )
              : prev
          );
          setEditingQuestion(null);
        }}
        onNotify={onNotify}
      />
    </div>
  );
};
