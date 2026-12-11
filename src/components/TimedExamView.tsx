import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookmarkCheck,
  CheckCircle2,
  Clock,
  Edit2,
  FileClock,
  ListOrdered,
  Play,
  Printer,
  Send,
  ShieldCheck,
  Shuffle,
  Trash2,
  Trophy,
  XCircle,
} from 'lucide-react';
import type {
  Category,
  ExamResultSummary,
  Question,
  QuestionStatus,
  QuestionType,
  SavedExamSession,
  SessionMode,
  ToastKind,
} from '../types/exam';
import {
  applySessionOptionOrders,
  buildSessionOptionOrders,
  clampMinutes,
  filterQuestions,
  formatClock,
  getUniqueGradeLevels,
  getUniqueSubjects,
  resolveCanonicalQuestion,
  resolveSavedQuestions,
  scoreMixedExam,
  updateQuestionInSessionList,
} from '../utils/examLogic';
import type { SoundEffect } from '../utils/sound';
import {
  QuestionPickerPanel,
  type QuestionSelectionMode,
} from './QuestionPickerPanel';
import { EditQuestionModal } from './EditQuestionModal';
import type { PdfBookInitialPreset } from './PdfBookStudioModal';

export interface ActiveExamSessionHandle {
  mode: SessionMode;
  buildDraft: (remainingSeconds: number) => SavedExamSession | null;
  exitNow: () => void;
}

interface TimedExamViewProps {
  questions: Question[];
  categories: Category[];
  autoSubmitSignal: number;
  savedDraft?: SavedExamSession;
  onClearSavedDraft: () => void;
  onRequestExitSession: () => void;
  onActiveSessionChange: (handle: ActiveExamSessionHandle | null) => void;
  onCompleteExam: (summary: ExamResultSummary) => void;
  onEditQuestion?: (updated: Question) => void;
  canEditQuestion?: (q: Question) => boolean;
  onStartExamTimer: (minutes: number, initialSeconds?: number) => void;
  onStopAndHideTimer: () => void;
  onRequestConfirm: (
    title: string,
    description: string,
    onConfirm: () => void,
    confirmLabel?: string
  ) => void;
  onPlaySound: (effect: SoundEffect) => void;
  onNotify: (message: string, kind: ToastKind) => void;
  onOpenPdfBookStudio?: (preset?: PdfBookInitialPreset) => void;
}

const KHMER_LABELS = ['ក', 'ខ', 'គ', 'ឃ'];

export const TimedExamView: React.FC<TimedExamViewProps> = ({
  questions,
  categories,
  autoSubmitSignal,
  savedDraft,
  onClearSavedDraft,
  onRequestExitSession,
  onActiveSessionChange,
  onCompleteExam,
  onEditQuestion,
  canEditQuestion,
  onStartExamTimer,
  onStopAndHideTimer,
  onRequestConfirm,
  onPlaySound,
  onNotify,
  onOpenPdfBookStudio,
}) => {
  // Setup state
  const [categoryId, setCategoryId] = useState<string>('all');
  const [subject, setSubject] = useState<string>('all');
  const [gradeLevel, setGradeLevel] = useState<string>('all');
  const [qtype, setQtype] = useState<'mixed' | QuestionType>('mixed');
  const [statusFilter, setStatusFilter] = useState<QuestionStatus | 'all'>('all');
  const [countInput, setCountInput] = useState<string>('10');
  const [minutesInput, setMinutesInput] = useState<string>('20');
  const [selectionMode, setSelectionMode] = useState<QuestionSelectionMode>('auto');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [shuffleOptions, setShuffleOptions] = useState<boolean>(false);

  // Exam session state
  const [examQuestions, setExamQuestions] = useState<Question[] | null>(null);
  const [sessionShuffled, setSessionShuffled] = useState<boolean>(false);
  const [sessionOptionOrders, setSessionOptionOrders] = useState<Record<string, number[]>>(
    {}
  );
  const [answers, setAnswers] = useState<Record<string, number | string | undefined>>(
    {}
  );
  const [result, setResult] = useState<ExamResultSummary | null>(null);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);

  const latestRef = useRef({
    examQuestions,
    sessionShuffled,
    sessionOptionOrders,
    answers,
    result,
  });
  latestRef.current = {
    examQuestions,
    sessionShuffled,
    sessionOptionOrders,
    answers,
    result,
  };

  const exitImmediately = useCallback(() => {
    onStopAndHideTimer();
    setExamQuestions(null);
    setSessionShuffled(false);
    setSessionOptionOrders({});
    setAnswers({});
    setResult(null);
    setEditingQuestion(null);
  }, [onStopAndHideTimer]);

  const isExamActive = Boolean(examQuestions && !result);

  useEffect(() => {
    if (!isExamActive) {
      onActiveSessionChange(null);
      return;
    }
    onActiveSessionChange({
      mode: 'exam',
      buildDraft: (remainingSeconds: number) => {
        const cur = latestRef.current;
        if (!cur.examQuestions || cur.examQuestions.length === 0 || cur.result) {
          return null;
        }
        return {
          mode: 'exam',
          questionIds: cur.examQuestions.map((q) => q.id),
          answers: { ...cur.answers },
          shuffleOptions: cur.sessionShuffled,
          optionOrders: cur.sessionShuffled ? cur.sessionOptionOrders : undefined,
          remainingSeconds: Math.max(1, Math.floor(remainingSeconds)),
          savedAtMs: Date.now(),
        };
      },
      exitNow: exitImmediately,
    });
  }, [isExamActive, onActiveSessionChange, exitImmediately]);

  useEffect(() => {
    return () => onActiveSessionChange(null);
  }, [onActiveSessionChange]);

  const subjects = getUniqueSubjects(questions);
  const gradeLevels = getUniqueGradeLevels(questions);

  const candidateExamQuestions = questions.filter((q) => {
    if (qtype !== 'mixed' && q.type !== qtype) return false;
    if (subject !== 'all' && q.subject !== subject) return false;
    if (gradeLevel !== 'all' && (q.gradeLevel || '').trim() !== gradeLevel) return false;
    if (categoryId !== 'all' && q.categoryId !== categoryId) return false;
    if (statusFilter !== 'all' && q.status !== statusFilter) return false;
    return true;
  });

  const submitExam = useCallback(
    (isAuto: boolean) => {
      if (!examQuestions) return;
      onStopAndHideTimer();
      onClearSavedDraft();
      const summary = scoreMixedExam(examQuestions, answers);
      setResult(summary);
      onCompleteExam(summary);
      onPlaySound('finish');
      if (isAuto) {
        onNotify(
          'អស់ម៉ោងប្រឡង! ប្រព័ន្ធបានបញ្ជូនសន្លឹកកិច្ចការដោយស្វ័យប្រវត្តិ។',
          'info'
        );
      }
    },
    [
      examQuestions,
      answers,
      onStopAndHideTimer,
      onClearSavedDraft,
      onCompleteExam,
      onPlaySound,
      onNotify,
    ]
  );

  // Auto-submit when floating timer hits 00:00 while exam is active
  useEffect(() => {
    if (autoSubmitSignal > 0 && examQuestions && !result) {
      submitExam(true);
    }
  }, [autoSubmitSignal, examQuestions, result, submitExam]);

  const handleStartExam = () => {
    const mins = clampMinutes(minutesInput, 20, 240);
    let chosen: Question[] = [];

    if (selectionMode === 'manual') {
      const idMap = new Map(questions.map((q) => [q.id, q]));
      chosen = selectedIds
        .map((id) => idMap.get(id))
        .filter((q): q is Question => Boolean(q));
      if (chosen.length === 0) {
        onNotify('សូមជ្រើសរើសសំណួរប្រឡងយ៉ាងតិច ១ សំណួរ!', 'warning');
        return;
      }
    } else {
      const count = Math.max(1, Math.min(100, parseInt(countInput, 10) || 10));
      const typeFilter = qtype === 'mixed' ? 'all' : qtype;
      chosen = filterQuestions(questions, {
        type: typeFilter,
        subject,
        gradeLevel,
        categoryId,
        status: statusFilter,
        count,
      });
      if (chosen.length === 0) {
        onNotify('រកមិនឃើញសំណួរប្រឡងតាមលក្ខខណ្ឌនេះទេ!', 'warning');
        return;
      }
    }

    const orders = buildSessionOptionOrders(chosen, shuffleOptions);
    const prepared = applySessionOptionOrders(chosen, orders);
    onClearSavedDraft();
    setSessionShuffled(shuffleOptions);
    setSessionOptionOrders(orders);
    setExamQuestions(prepared);
    setAnswers({});
    setResult(null);
    onStartExamTimer(mins);
  };

  const handleResumeDraft = () => {
    if (!savedDraft) return;
    const baseRestored = resolveSavedQuestions(savedDraft.questionIds, questions);
    if (baseRestored.length === 0) {
      onClearSavedDraft();
      onNotify('សំណួរប្រឡងដែលបានរក្សាទុកមិនមាននៅក្នុងឃ្លាំងទៀតទេ', 'warning');
      return;
    }
    const useShuffle = Boolean(savedDraft.shuffleOptions);
    const orders = savedDraft.optionOrders || {};
    const restored = applySessionOptionOrders(baseRestored, orders);
    const secs = Math.max(1, savedDraft.remainingSeconds);
    const mins = Math.max(1, Math.ceil(secs / 60));
    onClearSavedDraft();
    setShuffleOptions(useShuffle);
    setSessionShuffled(useShuffle);
    setSessionOptionOrders(orders);
    setExamQuestions(restored);
    setAnswers(savedDraft.answers || {});
    setResult(null);
    onStartExamTimer(mins, secs);
  };

  const handleRecordAnswer = (qId: string, val: number | string) => {
    setAnswers((prev) => {
      const next = { ...prev };
      if (val === '' || val === null || val === undefined) {
        delete next[qId];
      } else {
        next[qId] = val;
      }
      return next;
    });
  };

  const handleConfirmSubmit = () => {
    onRequestConfirm(
      'បញ្ជាក់ការបញ្ជូនសន្លឹកកិច្ចការ',
      'តើអ្នកពិតជាចង់បញ្ជូនសន្លឹកកិច្ចការប្រឡងឥឡូវនេះមែនទេ?',
      () => submitExam(false),
      'បញ្ជូនឥឡូវនេះ'
    );
  };

  const handleResetView = () => {
    onStopAndHideTimer();
    setExamQuestions(null);
    setAnswers({});
    setResult(null);
    setEditingQuestion(null);
  };

  const handleOpenEditQuestion = (targetQ: Question) => {
    const canonical = resolveCanonicalQuestion(targetQ, questions);
    if (canEditQuestion && !canEditQuestion(canonical)) {
      onNotify(
        'អាចកែសម្រួលបានតែសំណួរដែលអ្នកជាអ្នកបង្កើត ឬ Admin ប៉ុណ្ណោះ!',
        'warning'
      );
      return;
    }
    setEditingQuestion(canonical);
  };

  const handleSaveEditedQuestion = (updated: Question) => {
    onEditQuestion?.(updated);
    setExamQuestions((prev) => {
      if (!prev) return prev;
      const next = updateQuestionInSessionList(
        prev,
        updated,
        sessionShuffled ? sessionOptionOrders : undefined
      );
      if (result) {
        setResult(scoreMixedExam(next, answers));
      }
      return next;
    });
    setEditingQuestion(null);
  };

  const editModalElement = (
    <EditQuestionModal
      question={editingQuestion}
      allQuestions={questions}
      categories={categories}
      lockType={true}
      subtitle="ការកែសម្រួលនឹងធ្វើបច្ចុប្បន្នភាពវិញ្ញាសានេះភ្លាមៗ និងរក្សាទុកទៅឃ្លាំងសំណួរ"
      onClose={() => setEditingQuestion(null)}
      onSave={handleSaveEditedQuestion}
      onNotify={onNotify}
    />
  );

  if (result) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="bg-white dark:bg-slate-800 p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-700 text-center shadow-sm">
          <div className="w-16 h-16 rounded-2xl bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-4">
            <Trophy className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-bold mb-1">លទ្ធផលនៃការប្រឡង</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
            ការផ្ទៀងផ្ទាត់ចម្លើយលម្អិតត្រូវបានបង្ហាញខាងក្រោម
          </p>

          <div className="grid grid-cols-3 gap-4 max-w-lg mx-auto mb-6">
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-700/50">
              <div className="text-xs text-slate-500 dark:text-slate-400">ពិន្ទុសរុប</div>
              <div className="text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1 tabular-nums">
                {result.correctCount}/{result.totalQuestions}
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-700/50">
              <div className="text-xs text-slate-500 dark:text-slate-400">ភាគរយ</div>
              <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                {result.percentage}%
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-700/50">
              <div className="text-xs text-slate-500 dark:text-slate-400">សំណួរខុស</div>
              <div className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
                {result.wrongCount}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetView}
            className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm transition"
          >
            ត្រឡប់ទៅផ្ទាំងប្រឡង
          </button>
        </div>

        {/* Detailed Review */}
        <div className="space-y-4">
          {result.details.map((item, idx) => {
            const q = item.question;
            if (q.type === 'mcq') {
              const selectedNum =
                typeof item.userAnswer === 'number' ? item.userAnswer : undefined;
              return (
                <div
                  key={q.id}
                  className={`bg-white dark:bg-slate-800 p-5 rounded-2xl border shadow-sm ${
                    item.isCorrect
                      ? 'border-emerald-300 dark:border-emerald-700/70'
                      : 'border-rose-300 dark:border-rose-700/70'
                  }`}
                >
                  <div className="flex flex-wrap justify-between items-start gap-2 mb-2">
                    <span className="font-bold text-sm flex-1 min-w-0">
                      សំណួរទី {idx + 1}: {q.question}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {onEditQuestion && (
                        <button
                          type="button"
                          onClick={() => handleOpenEditQuestion(q)}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 dark:bg-slate-700 dark:hover:bg-blue-900/40 text-slate-700 hover:text-blue-700 dark:text-slate-200 dark:hover:text-blue-300 text-xs font-bold inline-flex items-center gap-1 transition whitespace-nowrap"
                        >
                          <Edit2 className="w-3 h-3" />
                          <span>កែសម្រួល</span>
                        </button>
                      )}
                      <span
                        className={`text-xs font-bold px-2.5 py-1 rounded-full shrink-0 inline-flex items-center gap-1 ${
                          item.isCorrect
                            ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {item.isCorrect ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5" />
                        )}
                        <span>{item.isCorrect ? 'ត្រឹមត្រូវ' : 'ខុស'}</span>
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                    ចម្លើយរបស់អ្នក៖{' '}
                    <b>
                      {selectedNum !== undefined
                        ? `${KHMER_LABELS[selectedNum] || selectedNum + 1}. ${
                            q.options[selectedNum] || ''
                          }`
                        : 'មិនបានឆ្លើយ'}
                    </b>
                  </p>
                  <p className="text-xs text-emerald-600 dark:text-emerald-400 mb-2">
                    ចម្លើយត្រឹមត្រូវ៖{' '}
                    <b>
                      {KHMER_LABELS[q.correctIndex] || q.correctIndex + 1}.{' '}
                      {q.options[q.correctIndex] || ''}
                    </b>
                  </p>
                  {q.explanation && (
                    <p className="text-xs bg-slate-50 dark:bg-slate-700/50 p-3 rounded-xl text-slate-600 dark:text-slate-300 whitespace-pre-line">
                      {q.explanation}
                    </p>
                  )}
                </div>
              );
            }

            const essayText =
              typeof item.userAnswer === 'string' && item.userAnswer.trim()
                ? item.userAnswer
                : '';

            return (
              <div
                key={q.id}
                className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-purple-300 dark:border-purple-700/70 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                  <div className="font-bold text-sm flex-1 min-w-0">
                    សំណួរទី {idx + 1} (សរសេរ): {q.question}
                  </div>
                  {onEditQuestion && (
                    <button
                      type="button"
                      onClick={() => handleOpenEditQuestion(q)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 dark:bg-slate-700 dark:hover:bg-blue-900/40 text-slate-700 hover:text-blue-700 dark:text-slate-200 dark:hover:text-blue-300 text-xs font-bold inline-flex items-center gap-1 transition shrink-0 whitespace-nowrap"
                    >
                      <Edit2 className="w-3 h-3" />
                      <span>កែសម្រួល</span>
                    </button>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
                  ចម្លើយរបស់អ្នក៖{' '}
                  <span className="italic">
                    {essayText || 'មិនបានសរសេរ'}
                  </span>
                </p>
                <div className="text-xs bg-amber-50 dark:bg-amber-950/40 p-3 rounded-xl text-slate-700 dark:text-slate-200 whitespace-pre-line">
                  <b>អត្រាកំណែគំរូ៖</b>
                  {'\n'}
                  {q.explanation || ''}
                </div>
              </div>
            );
          })}
        </div>

        {editModalElement}
      </div>
    );
  }

  if (examQuestions) {
    const answeredCount = Object.keys(answers).length;
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Exam Top Bar */}
        <div className="sticky top-16 z-20 bg-white/95 dark:bg-slate-800/95 backdrop-blur-md p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onRequestExitSession}
              aria-label="ចាកចេញពីការប្រឡង"
              title="ចាកចេញ"
              className="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1 shrink-0 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>ចាកចេញ</span>
            </button>
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base truncate">
                វិញ្ញាសាប្រឡងកំពុងដំណើរការ
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                បានឆ្លើយ {answeredCount} / {examQuestions.length} សំណួរ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleConfirmSubmit}
            className="w-full sm:w-auto px-4 sm:px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow transition flex items-center justify-center gap-2 shrink-0"
          >
            <Send className="w-4 h-4" />
            <span>បញ្ជូនសន្លឹកកិច្ចការ</span>
          </button>
        </div>

        {/* Quick Question Jump Navigator */}
        {examQuestions.length > 1 && (
          <div className="bg-white dark:bg-slate-800 px-3.5 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center gap-2 overflow-x-auto">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
              សំណួរ៖
            </span>
            <div className="flex items-center gap-1.5">
              {examQuestions.map((qItem, idx) => {
                const rawAns = answers[qItem.id];
                const isAnswered =
                  typeof rawAns === 'number' ||
                  (typeof rawAns === 'string' && rawAns.trim().length > 0);
                return (
                  <button
                    key={qItem.id}
                    type="button"
                    onClick={() => {
                      document
                        .getElementById(`exam-question-${qItem.id}`)
                        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }}
                    aria-label={`ទៅសំណួរទី ${idx + 1}`}
                    className={`min-w-[32px] h-8 px-2 rounded-lg text-xs font-bold tabular-nums transition shrink-0 ${
                      isAnswered
                        ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-300'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Questions List (Mixed MCQ + Essay) */}
        <div className="space-y-6">
          {examQuestions.map((q, index) => {
            if (q.type === 'mcq') {
              return (
                <div
                  key={q.id}
                  id={`exam-question-${q.id}`}
                  className="bg-white dark:bg-slate-800 p-6 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                        សំណួរទី {index + 1} • {q.subject}
                      </span>
                      {q.gradeLevel && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300">
                          {q.gradeLevel}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {sessionShuffled && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 inline-flex items-center gap-1">
                          <Shuffle className="w-3 h-3" />
                          <span>ចម្រុះ</span>
                        </span>
                      )}
                      <span className="text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700">
                        ពហុជ្រើសរើស
                      </span>
                      {onEditQuestion && (
                        <button
                          type="button"
                          onClick={() => handleOpenEditQuestion(q)}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 dark:bg-slate-700 dark:hover:bg-blue-900/40 text-slate-700 hover:text-blue-700 dark:text-slate-200 dark:hover:text-blue-300 text-xs font-bold inline-flex items-center gap-1 transition whitespace-nowrap"
                        >
                          <Edit2 className="w-3 h-3" />
                          <span>កែសម្រួល</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="font-bold text-base mb-4">{q.question}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {q.options.map((opt, oIdx) => (
                      <label
                        key={oIdx}
                        className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/50 cursor-pointer transition"
                      >
                        <input
                          type="radio"
                          name={`exam_q_${q.id}`}
                          value={oIdx}
                          checked={answers[q.id] === oIdx}
                          onChange={() => handleRecordAnswer(q.id, oIdx)}
                          className="w-4 h-4 text-indigo-600"
                        />
                        <span className="text-sm font-medium">
                          <b>{KHMER_LABELS[oIdx] || oIdx + 1}.</b> {opt}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              );
            }

            return (
              <div
                key={q.id}
                id={`exam-question-${q.id}`}
                className="bg-white dark:bg-slate-800 p-6 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-purple-600 dark:text-purple-400">
                      សំណួរទី {index + 1} • {q.subject}
                    </span>
                    {q.gradeLevel && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300">
                        {q.gradeLevel}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700">
                      សំណួរសរសេរ
                    </span>
                    {onEditQuestion && (
                      <button
                        type="button"
                        onClick={() => handleOpenEditQuestion(q)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 dark:bg-slate-700 dark:hover:bg-blue-900/40 text-slate-700 hover:text-blue-700 dark:text-slate-200 dark:hover:text-blue-300 text-xs font-bold inline-flex items-center gap-1 transition whitespace-nowrap"
                      >
                        <Edit2 className="w-3 h-3" />
                        <span>កែសម្រួល</span>
                      </button>
                    )}
                  </div>
                </div>
                <p className="font-bold text-base mb-4">{q.question}</p>
                <textarea
                  rows={4}
                  value={typeof answers[q.id] === 'string' ? (answers[q.id] as string) : ''}
                  onChange={(e) => handleRecordAnswer(q.id, e.target.value)}
                  placeholder="សរសេរចម្លើយរបស់អ្នកនៅទីនេះ..."
                  className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            );
          })}
        </div>

        {editModalElement}
      </div>
    );
  }

  const resolvedDraftQuestions = savedDraft
    ? resolveSavedQuestions(savedDraft.questionIds, questions)
    : [];
  const savedAnsweredCount = savedDraft
    ? Object.keys(savedDraft.answers || {}).length
    : 0;

  return (
    <div className="bg-white dark:bg-slate-800 p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm max-w-3xl mx-auto">
      {savedDraft && resolvedDraftQuestions.length > 0 && (
        <div className="mb-6 p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-600 text-white shrink-0">
              <BookmarkCheck className="w-5 h-5" />
            </div>
            <div className="space-y-0.5">
              <h3 className="font-bold text-sm text-indigo-900 dark:text-indigo-200">
                មានវិញ្ញាសាប្រឡងដែលបានរក្សាទុក
              </h3>
              <p className="text-xs text-indigo-700 dark:text-indigo-300 flex flex-wrap items-center gap-2 tabular-nums">
                <span>
                  បានឆ្លើយ {savedAnsweredCount} / {resolvedDraftQuestions.length} សំណួរ
                </span>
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
              className="flex-1 sm:flex-initial px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>បន្តប្រឡងឡើងវិញ</span>
            </button>
            <button
              type="button"
              onClick={onClearSavedDraft}
              aria-label="លុបវិញ្ញាសាដែលបានរក្សាទុក"
              title="លុបចោល"
              className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/30 transition"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <div className="flex items-center gap-3 mb-6">
        <div className="p-3 rounded-2xl bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400">
          <FileClock className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-xl font-bold">កំណត់ការប្រឡងសាកល្បង (Timed Exam)</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            បរិយាកាសប្រឡងពិតប្រាកដ បញ្ជូនសន្លឹកកិច្ចការដោយស្វ័យប្រវត្តិពេលអស់ម៉ោង
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
        <div>
          <label htmlFor="exam-category" className="block text-sm font-semibold mb-1.5">
            ប្រភេទវិញ្ញាសាប្រឡង
          </label>
          <select
            id="exam-category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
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
          <label htmlFor="exam-subject" className="block text-sm font-semibold mb-1.5">
            មុខវិជ្ជា
          </label>
          <select
            id="exam-subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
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
          <label htmlFor="exam-grade" className="block text-sm font-semibold mb-1.5">
            កម្រិតថ្នាក់
          </label>
          <select
            id="exam-grade"
            value={gradeLevel}
            onChange={(e) => setGradeLevel(e.target.value)}
            className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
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
          <label htmlFor="exam-qtype" className="block text-sm font-semibold mb-1.5">
            ប្រភេទសំណួរ
          </label>
          <select
            id="exam-qtype"
            value={qtype}
            onChange={(e) => setQtype(e.target.value as 'mixed' | QuestionType)}
            className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
          >
            <option value="mixed">លាយគ្នា (ពហុជ្រើសរើស + សរសេរ)</option>
            <option value="mcq">ពហុជ្រើសរើសតែប៉ុណ្ណោះ (MCQ)</option>
            <option value="essay">សំណួរសរសេរតែប៉ុណ្ណោះ</option>
          </select>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="exam-status" className="block text-sm font-semibold mb-1.5">
            ស្ថានភាពសំណួរ
          </label>
          <select
            id="exam-status"
            value={statusFilter}
            onChange={(e) => {
              const next = e.target.value as QuestionStatus | 'all';
              setStatusFilter(next);
              if (next === 'review') {
                setShuffleOptions(true);
              }
            }}
            className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
          >
            <option value="all">គ្រប់សំណួរទាំងអស់</option>
            <option value="unlearned">សំណួរថ្មី (មិនទាន់រៀន)</option>
            <option value="review">សំណួរធ្លាប់ខុស</option>
          </select>
        </div>

        <div>
          <label htmlFor="exam-count" className="block text-sm font-semibold mb-1.5">
            ចំនួនសំណួរប្រឡង
          </label>
          <input
            id="exam-count"
            type="number"
            min={1}
            max={100}
            disabled={selectionMode === 'manual'}
            value={selectionMode === 'manual' ? String(selectedIds.length || 0) : countInput}
            onChange={(e) => setCountInput(e.target.value)}
            className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none disabled:opacity-60"
          />
        </div>

        <div>
          <label htmlFor="exam-minutes" className="block text-sm font-semibold mb-1.5">
            រយៈពេលប្រឡង (នាទី)
          </label>
          <input
            id="exam-minutes"
            type="number"
            min={1}
            max={240}
            value={minutesInput}
            onChange={(e) => setMinutesInput(e.target.value)}
            className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
          />
        </div>
      </div>

      {qtype !== 'essay' && (
        <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2 rounded-2xl bg-slate-100 dark:bg-slate-700/60">
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300 px-2">
            ជម្រើសចម្លើយពហុជ្រើសរើស៖
          </span>
          <div className="grid grid-cols-2 gap-1.5 flex-1 sm:max-w-md">
            <button
              type="button"
              onClick={() => setShuffleOptions(false)}
              aria-pressed={!shuffleOptions}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                !shuffleOptions
                  ? 'bg-indigo-600 text-white shadow-sm'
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
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700'
              }`}
            >
              <Shuffle className="w-3.5 h-3.5 shrink-0" />
              <span>ចម្រុះជម្រើស</span>
            </button>
          </div>
        </div>
      )}

      <QuestionPickerPanel
        mode={selectionMode}
        onModeChange={setSelectionMode}
        candidateQuestions={candidateExamQuestions}
        selectedIds={selectedIds}
        onChangeSelectedIds={setSelectedIds}
        categories={categories}
        accentColor="indigo"
      />

      <div className="flex flex-col sm:flex-row gap-2.5">
        <button
          type="button"
          onClick={handleStartExam}
          className="flex-1 py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-md transition flex items-center justify-center gap-2"
        >
          <ShieldCheck className="w-5 h-5" />
          <span>ចាប់ផ្តើមប្រឡងឥឡូវនេះ</span>
        </button>

        {onOpenPdfBookStudio && (
          <button
            type="button"
            onClick={() =>
              onOpenPdfBookStudio({
                layoutMode: 'exam-paper',
                questionType: qtype === 'mixed' ? 'all' : qtype,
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
            <span>បង្កើតក្រដាសប្រឡង PDF</span>
          </button>
        )}
      </div>
    </div>
  );
};
