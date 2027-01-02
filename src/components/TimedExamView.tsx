import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookmarkCheck,
  CheckCircle2,
  Clock,
  Edit2,
  FileClock,
  ListOrdered,
  PenTool,
  Play,
  Printer,
  RotateCcw,
  Send,
  ShieldCheck,
  Shuffle,
  Trash2,
  Trophy,
  Type,
  XCircle,
} from 'lucide-react';
import type {
  Category,
  ExamPaperAnswer,
  ExamResultSummary,
  Question,
  QuestionStatus,
  QuestionType,
  SavedExamSession,
  SessionMode,
  ToastKind,
  UserProfile,
} from '../types/exam';
import {
  applySessionOptionOrders,
  buildSessionOptionOrders,
  clampMinutes,
  filterQuestions,
  formatClock,
  getUniqueGradeLevels,
  getUniqueSubjects,
  hasExamPaperAnswerContent,
  isExamQuestionAnswered,
  resolveCanonicalQuestion,
  resolveSavedQuestions,
  scoreMixedExam,
  updateQuestionInSessionList,
} from '../utils/examLogic';
import {
  isPaperBackgroundDark,
  resolvePaperBackgroundCss,
} from '../utils/paperBackgrounds';
import type { SoundEffect } from '../utils/sound';
import {
  QuestionPickerPanel,
  type QuestionSelectionMode,
} from './QuestionPickerPanel';
import { EditQuestionModal } from './EditQuestionModal';
import type { PdfBookInitialPreset } from './PdfBookStudioModal';
import { ExamEssayPaperSection } from './ExamEssayPaperSection';
import { ExamEssayPaperModal } from './ExamEssayPaperModal';
import { CompetitionHubView } from './CompetitionHubView';
import {
  COMPETITION_TRACKS,
  buildRoundQuestions,
  type CompetitionAwardRecord,
  type CompetitionProgram,
  type CompetitionUserProgress,
} from '../utils/competitionEngine';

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
  // Competition mode integration
  soloCompetitions?: CompetitionProgram[];
  officialCompetitions?: CompetitionProgram[];
  competitionProgressMap?: Record<string, CompetitionUserProgress>;
  competitionAwards?: CompetitionAwardRecord[];
  userProfile?: UserProfile | null;
  isAdmin?: boolean;
  onSaveCompetition?: (program: CompetitionProgram) => void | Promise<void>;
  onDeleteCompetition?: (program: CompetitionProgram) => void | Promise<void>;
  onCompleteCompetitionRound?: (payload: {
    program: CompetitionProgram;
    roundIndex: number;
    percentage: number;
    correctCount: number;
    totalQuestions: number;
    durationSec: number;
  }) => { passed: boolean; award?: CompetitionAwardRecord };
  onOpenCertificate?: (award: CompetitionAwardRecord) => void;
  onRefreshOfficialCompetitions?: () => void;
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
  soloCompetitions = [],
  officialCompetitions = [],
  competitionProgressMap = {},
  competitionAwards = [],
  userProfile = null,
  isAdmin = false,
  onSaveCompetition,
  onDeleteCompetition,
  onCompleteCompetitionRound,
  onOpenCertificate,
  onRefreshOfficialCompetitions,
}) => {
  // Mode switcher inside Timed Exam screen
  const [examHubMode, setExamHubMode] = useState<'normal' | 'competition'>('normal');
  const [activeCompRun, setActiveCompRun] = useState<{
    program: CompetitionProgram;
    roundIndex: number;
    startedAtMs: number;
  } | null>(null);
  const [compRoundOutcome, setCompRoundOutcome] = useState<{
    passed: boolean;
    award?: CompetitionAwardRecord;
    durationSec: number;
  } | null>(null);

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
  const [paperAnswers, setPaperAnswers] = useState<Record<string, ExamPaperAnswer>>({});
  const [essayInputModes, setEssayInputModes] = useState<Record<string, 'text' | 'paper'>>({});
  const [fullscreenPaperTarget, setFullscreenPaperTarget] = useState<{
    question: Question;
    index: number;
  } | null>(null);
  const [result, setResult] = useState<ExamResultSummary | null>(null);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);

  const latestRef = useRef({
    examQuestions,
    sessionShuffled,
    sessionOptionOrders,
    answers,
    paperAnswers,
    result,
  });
  latestRef.current = {
    examQuestions,
    sessionShuffled,
    sessionOptionOrders,
    answers,
    paperAnswers,
    result,
  };

  const exitImmediately = useCallback(() => {
    onStopAndHideTimer();
    setExamQuestions(null);
    setSessionShuffled(false);
    setSessionOptionOrders({});
    setAnswers({});
    setPaperAnswers({});
    setEssayInputModes({});
    setFullscreenPaperTarget(null);
    setResult(null);
    setEditingQuestion(null);
    setActiveCompRun(null);
    setCompRoundOutcome(null);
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
          ...(Object.keys(cur.paperAnswers).length > 0
            ? { paperAnswers: { ...cur.paperAnswers } }
            : {}),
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
      setFullscreenPaperTarget(null);
      const summary = scoreMixedExam(examQuestions, answers, paperAnswers);
      setResult(summary);
      onCompleteExam(summary);
      if (activeCompRun && onCompleteCompetitionRound) {
        const durationSec = Math.max(
          1,
          Math.round((Date.now() - activeCompRun.startedAtMs) / 1000)
        );
        const outcome = onCompleteCompetitionRound({
          program: activeCompRun.program,
          roundIndex: activeCompRun.roundIndex,
          percentage: summary.percentage,
          correctCount: summary.correctCount,
          totalQuestions: summary.totalQuestions,
          durationSec,
        });
        setCompRoundOutcome({ ...outcome, durationSec });
      } else {
        onPlaySound('finish');
      }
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
      paperAnswers,
      activeCompRun,
      onCompleteCompetitionRound,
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
    setPaperAnswers({});
    setEssayInputModes({});
    setFullscreenPaperTarget(null);
    setResult(null);
    setActiveCompRun(null);
    setCompRoundOutcome(null);
    onStartExamTimer(mins);
  };

  const handleStartCompetitionRound = (
    program: CompetitionProgram,
    roundIndex: number
  ) => {
    const safeIdx = Math.max(0, Math.min(3, roundIndex));
    const roundCfg = program.rounds[safeIdx];
    const chosen = buildRoundQuestions(questions, program, safeIdx);
    if (chosen.length === 0) {
      onNotify('មិនទាន់មានសំណួរគ្រប់គ្រាន់សម្រាប់វគ្គនេះនៅឡើយទេ!', 'warning');
      return;
    }
    const useShuffle = Boolean(program.shuffleOptions);
    const orders = buildSessionOptionOrders(chosen, useShuffle);
    const prepared = applySessionOptionOrders(chosen, orders);
    onClearSavedDraft();
    setSessionShuffled(useShuffle);
    setSessionOptionOrders(orders);
    setExamQuestions(prepared);
    setAnswers({});
    setPaperAnswers({});
    setEssayInputModes({});
    setFullscreenPaperTarget(null);
    setResult(null);
    setCompRoundOutcome(null);
    setExamHubMode('competition');
    setActiveCompRun({
      program,
      roundIndex: safeIdx,
      startedAtMs: Date.now(),
    });
    onStartExamTimer(clampMinutes(roundCfg.durationMinutes, 10, 180));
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
    const restoredPaperAnswers = savedDraft.paperAnswers || {};
    const restoredModes: Record<string, 'text' | 'paper'> = {};
    for (const rq of restored) {
      if (rq.type === 'essay' && hasExamPaperAnswerContent(restoredPaperAnswers[rq.id])) {
        const txt = savedDraft.answers?.[rq.id];
        if (typeof txt !== 'string' || !txt.trim()) {
          restoredModes[rq.id] = 'paper';
        }
      }
    }
    onClearSavedDraft();
    setShuffleOptions(useShuffle);
    setSessionShuffled(useShuffle);
    setSessionOptionOrders(orders);
    setExamQuestions(restored);
    setAnswers(savedDraft.answers || {});
    setPaperAnswers(restoredPaperAnswers);
    setEssayInputModes(restoredModes);
    setFullscreenPaperTarget(null);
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

  const handleUpdatePaperAnswer = (qId: string, nextPaper: ExamPaperAnswer) => {
    setPaperAnswers((prev) => ({
      ...prev,
      [qId]: nextPaper,
    }));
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
    setPaperAnswers({});
    setEssayInputModes({});
    setFullscreenPaperTarget(null);
    setResult(null);
    setEditingQuestion(null);
    setActiveCompRun(null);
    setCompRoundOutcome(null);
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
        setResult(scoreMixedExam(next, answers, paperAnswers));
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
    const activeRoundCfg = activeCompRun
      ? activeCompRun.program.rounds[activeCompRun.roundIndex]
      : null;
    const isFinalRound = activeCompRun ? activeCompRun.roundIndex === 3 : false;
    const nextRoundCfg =
      activeCompRun && activeCompRun.roundIndex < 3
        ? activeCompRun.program.rounds[activeCompRun.roundIndex + 1]
        : null;
    const passedCompRound = Boolean(compRoundOutcome?.passed || isFinalRound);

    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="bg-white dark:bg-slate-800 p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-700 text-center shadow-sm">
          <div className="w-16 h-16 rounded-2xl bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-4">
            <Trophy className="w-8 h-8" />
          </div>
          {activeCompRun && activeRoundCfg ? (
            <>
              <p className="text-xs font-bold text-amber-600 dark:text-amber-400 mb-1">
                {activeCompRun.program.title} · វគ្គទី {activeCompRun.roundIndex + 1}/4
              </p>
              <h2 className="text-2xl font-bold mb-1">
                {isFinalRound
                  ? compRoundOutcome?.award
                    ? `អបអរសាទរ! ទទួលបាន ${compRoundOutcome.award.awardLabel}`
                    : 'បញ្ចប់វគ្គផ្តាច់ព្រ័ត្រ!'
                  : passedCompRound
                    ? `ជាប់${activeRoundCfg.title}!`
                    : `មិនទាន់ជាប់${activeRoundCfg.title}`}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
                {isFinalRound
                  ? 'រង្វាន់ និងបណ្ណសរសើរត្រូវបានរក្សាទុកក្នុងប្រវត្តិ និងបន្ទប់មេដាយ'
                  : passedCompRound
                    ? `ពិន្ទុលើសលក្ខខណ្ឌជាប់ (${activeRoundCfg.passPercent}%) — អាចបន្តទៅវគ្គបន្ទាប់បាន`
                    : `ត្រូវការពិន្ទុយ៉ាងតិច ${activeRoundCfg.passPercent}% ដើម្បីឆ្លងទៅវគ្គបន្ទាប់`}
              </p>
            </>
          ) : (
            <>
              <h2 className="text-2xl font-bold mb-1">លទ្ធផលនៃការប្រឡង</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
                ការផ្ទៀងផ្ទាត់ចម្លើយលម្អិតត្រូវបានបង្ហាញខាងក្រោម
              </p>
            </>
          )}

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

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {activeCompRun && compRoundOutcome?.award && onOpenCertificate && (
              <button
                type="button"
                onClick={() => onOpenCertificate(compRoundOutcome.award!)}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm inline-flex items-center gap-2 shadow-sm transition"
              >
                <Award className="w-4 h-4" />
                <span>មើលបណ្ណសរសើរ & ទាញយក</span>
              </button>
            )}
            {activeCompRun && nextRoundCfg && passedCompRound && (
              <button
                type="button"
                onClick={() =>
                  handleStartCompetitionRound(
                    activeCompRun.program,
                    activeCompRun.roundIndex + 1
                  )
                }
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm inline-flex items-center gap-2 shadow-sm transition"
              >
                <span>ទៅ{nextRoundCfg.title}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
            {activeCompRun && !passedCompRound && (
              <button
                type="button"
                onClick={() =>
                  handleStartCompetitionRound(
                    activeCompRun.program,
                    activeCompRun.roundIndex
                  )
                }
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm inline-flex items-center gap-2 shadow-sm transition"
              >
                <RotateCcw className="w-4 h-4" />
                <span>ប្រឡងសងឡើងវិញ</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleResetView}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm transition"
            >
              {activeCompRun ? 'ត្រឡប់ទៅកម្មវិធីប្រកួត' : 'ត្រឡប់ទៅផ្ទាំងប្រឡង'}
            </button>
          </div>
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
            const hasPaper = hasExamPaperAnswerContent(item.paperAnswer);
            const paperBgCss = resolvePaperBackgroundCss(item.paperAnswer?.paperBackground);
            const isDarkPaperBg = isPaperBackgroundDark(item.paperAnswer?.paperBackground);
            const paperPages = item.paperAnswer
              ? Object.entries(item.paperAnswer.pageDrawings)
                  .filter(([, src]) => typeof src === 'string' && src.trim().length > 0)
                  .sort((a, b) => Number(a[0]) - Number(b[0]))
              : [];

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
                <div className="text-xs text-slate-500 dark:text-slate-400 mb-2 space-y-2">
                  <div>
                    ចម្លើយរបស់អ្នក៖{' '}
                    <span className="italic text-slate-700 dark:text-slate-200">
                      {essayText || (!hasPaper ? 'មិនបានសរសេរ' : 'បានសរសេរលើក្រដាស')}
                    </span>
                  </div>
                  {paperPages.length > 0 && item.paperAnswer && (
                    <div
                      data-testid={`exam-result-paper-${q.id}`}
                      className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                    >
                      {paperPages.map(([pageIdx, dataUrl]) => (
                        <div
                          key={pageIdx}
                          className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-50 dark:bg-slate-900"
                        >
                          <div className="px-2.5 py-1 text-[11px] font-bold text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                            ក្រដាសចម្លើយ · ទំព័រទី {Number(pageIdx) + 1}
                          </div>
                          <div
                            style={paperBgCss ? { backgroundImage: paperBgCss } : undefined}
                            className={`relative aspect-[16/10] w-full overflow-hidden ${
                              paperBgCss ? '' : 'bg-white'
                            } ${isDarkPaperBg ? 'paper-bg-dark' : ''}`}
                          >
                            <div
                              aria-hidden="true"
                              className={`pointer-events-none absolute inset-0 z-0 ${item.paperAnswer!.paperStyle} ${
                                paperBgCss ? 'paper-pattern-transparent' : ''
                              }`}
                            />
                            <img
                              src={dataUrl}
                              alt={`ចម្លើយក្រដាស ទំព័រទី ${Number(pageIdx) + 1}`}
                              className={`relative z-10 w-full h-full object-contain ${
                                isDarkPaperBg ? 'mix-blend-normal' : 'mix-blend-multiply'
                              }`}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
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
    const answeredCount = examQuestions.filter((qItem) =>
      isExamQuestionAnswered(qItem, answers[qItem.id], paperAnswers[qItem.id])
    ).length;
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
                {activeCompRun
                  ? `${activeCompRun.program.rounds[activeCompRun.roundIndex].title} — ${activeCompRun.program.title}`
                  : 'វិញ្ញាសាប្រឡងកំពុងដំណើរការ'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                បានឆ្លើយ {answeredCount} / {examQuestions.length} សំណួរ
                {activeCompRun
                  ? ` · វគ្គទី ${activeCompRun.roundIndex + 1}/4 · ${COMPETITION_TRACKS[activeCompRun.program.track].shortTitle}`
                  : ''}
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
                const isAnswered = isExamQuestionAnswered(
                  qItem,
                  answers[qItem.id],
                  paperAnswers[qItem.id]
                );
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

            const essayMode = essayInputModes[q.id] || 'text';
            const currentPaper = paperAnswers[q.id];
            const hasPaperContent = hasExamPaperAnswerContent(currentPaper);
            const paperFilledPages = currentPaper
              ? Object.values(currentPaper.pageDrawings).filter(
                  (src) => typeof src === 'string' && src.trim().length > 0
                ).length
              : 0;

            return (
              <div
                key={q.id}
                id={`exam-question-${q.id}`}
                className="bg-white dark:bg-slate-800 p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-purple-600 dark:text-purple-400">
                    <span>សំណួរទី {index + 1}</span>
                    <span aria-hidden="true">·</span>
                    <span>{q.subject}</span>
                    {q.gradeLevel && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-700 dark:text-amber-300">
                          {q.gradeLevel}
                        </span>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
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

                {/* Essay Input Switcher: Typing vs Paper Writing */}
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div
                    role="tablist"
                    aria-label="វិធីសាស្ត្រឆ្លើយសំណួរសរសេរ"
                    className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900/70"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={essayMode === 'text'}
                      data-testid={`exam-essay-mode-text-${q.id}`}
                      onClick={() =>
                        setEssayInputModes((prev) => ({ ...prev, [q.id]: 'text' }))
                      }
                      className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition ${
                        essayMode === 'text'
                          ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-300 shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Type className="w-3.5 h-3.5 shrink-0" />
                      <span>វាយអក្សរ</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={essayMode === 'paper'}
                      data-testid={`exam-essay-mode-paper-${q.id}`}
                      onClick={() =>
                        setEssayInputModes((prev) => ({ ...prev, [q.id]: 'paper' }))
                      }
                      className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition ${
                        essayMode === 'paper'
                          ? 'bg-purple-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <PenTool className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        សរសេរលើក្រដាស
                        {hasPaperContent ? ` (${paperFilledPages})` : ''}
                      </span>
                    </button>
                  </div>

                  {essayMode === 'text' && (
                    <button
                      type="button"
                      data-testid={`exam-open-paper-shortcut-${q.id}`}
                      onClick={() => {
                        setEssayInputModes((prev) => ({ ...prev, [q.id]: 'paper' }));
                        setFullscreenPaperTarget({ question: q, index });
                      }}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 dark:bg-purple-900/30 dark:hover:bg-purple-900/50 text-purple-700 dark:text-purple-200 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition"
                    >
                      <PenTool className="w-3.5 h-3.5 shrink-0" />
                      <span>បើកក្រដាសសរសេរពេញអេក្រង់</span>
                    </button>
                  )}
                </div>

                {essayMode === 'text' ? (
                  <div className="space-y-2">
                    <textarea
                      rows={4}
                      value={typeof answers[q.id] === 'string' ? (answers[q.id] as string) : ''}
                      onChange={(e) => handleRecordAnswer(q.id, e.target.value)}
                      placeholder="សរសេរចម្លើយរបស់អ្នកនៅទីនេះ..."
                      className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    {hasPaperContent && (
                      <div className="flex items-center justify-between text-xs text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/30 px-3 py-2 rounded-xl border border-purple-200/80 dark:border-purple-800/60">
                        <span>មានចម្លើយសរសេរលើក្រដាសចំនួន {paperFilledPages} ទំព័រ</span>
                        <button
                          type="button"
                          onClick={() =>
                            setEssayInputModes((prev) => ({ ...prev, [q.id]: 'paper' }))
                          }
                          className="font-bold underline hover:no-underline"
                        >
                          មើល / សរសេរបន្ត
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <ExamEssayPaperSection
                    questionId={q.id}
                    paperAnswer={currentPaper}
                    onChangePaperAnswer={(nextPaper) =>
                      handleUpdatePaperAnswer(q.id, nextPaper)
                    }
                    onOpenFullscreen={() =>
                      setFullscreenPaperTarget({ question: q, index })
                    }
                  />
                )}
              </div>
            );
          })}
        </div>

        <ExamEssayPaperModal
          open={Boolean(fullscreenPaperTarget)}
          question={fullscreenPaperTarget?.question || null}
          questionNumber={(fullscreenPaperTarget?.index ?? 0) + 1}
          initialPaperAnswer={
            fullscreenPaperTarget
              ? paperAnswers[fullscreenPaperTarget.question.id]
              : undefined
          }
          onSaveAndClose={(nextPaper) => {
            if (fullscreenPaperTarget) {
              handleUpdatePaperAnswer(fullscreenPaperTarget.question.id, nextPaper);
              setEssayInputModes((prev) => ({
                ...prev,
                [fullscreenPaperTarget.question.id]: 'paper',
              }));
            }
            setFullscreenPaperTarget(null);
          }}
          onClose={() => setFullscreenPaperTarget(null)}
        />

        {editModalElement}
      </div>
    );
  }

  const resolvedDraftQuestions = savedDraft
    ? resolveSavedQuestions(savedDraft.questionIds, questions)
    : [];
  const savedAnsweredCount = savedDraft
    ? resolvedDraftQuestions.filter((rq) =>
        isExamQuestionAnswered(
          rq,
          savedDraft.answers?.[rq.id],
          savedDraft.paperAnswers?.[rq.id]
        )
      ).length
    : 0;

  const modeToggleElement = (
    <div
      role="tablist"
      aria-label="ជម្រើសទម្រង់ប្រឡង"
      data-testid="exam-mode-toggle"
      className="max-w-3xl mx-auto mb-5 p-1 rounded-2xl bg-slate-200/70 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 grid grid-cols-2 gap-1"
    >
      <button
        type="button"
        role="tab"
        aria-selected={examHubMode === 'normal'}
        data-testid="exam-mode-normal-btn"
        onClick={() => setExamHubMode('normal')}
        className={`min-h-[44px] px-3 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition ${
          examHubMode === 'normal'
            ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
        }`}
      >
        <FileClock className="w-4 h-4 shrink-0" />
        <span>ប្រឡងធម្មតា</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={examHubMode === 'competition'}
        data-testid="exam-mode-competition-btn"
        onClick={() => setExamHubMode('competition')}
        className={`min-h-[44px] px-3 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition ${
          examHubMode === 'competition'
            ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-sm'
            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
        }`}
      >
        <Trophy className="w-4 h-4 shrink-0" />
        <span>កម្មវិធីប្រឡងប្រជែង</span>
      </button>
    </div>
  );

  if (examHubMode === 'competition' && onSaveCompetition && onDeleteCompetition && onOpenCertificate) {
    return (
      <div className="max-w-5xl mx-auto">
        {modeToggleElement}
        <CompetitionHubView
          questions={questions}
          categories={categories}
          soloCompetitions={soloCompetitions}
          officialCompetitions={officialCompetitions}
          progressMap={competitionProgressMap}
          awards={competitionAwards}
          userProfile={userProfile}
          isAdmin={isAdmin}
          onSaveCompetition={onSaveCompetition}
          onDeleteCompetition={onDeleteCompetition}
          onStartRound={handleStartCompetitionRound}
          onOpenCertificate={onOpenCertificate}
          onRefreshOfficial={onRefreshOfficialCompetitions}
          onRequestConfirm={onRequestConfirm}
          onNotify={onNotify}
        />
      </div>
    );
  }

  return (
    <div>
      {modeToggleElement}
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
    </div>
  );
};
