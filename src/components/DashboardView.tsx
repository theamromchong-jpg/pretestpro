import React, { useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  BookOpen,
  BookOpenCheck,
  Bot,
  Briefcase,
  CheckSquare,
  FileSpreadsheet,
  Flame,
  FolderKanban,
  GraduationCap,
  Layers,
  PenTool,
  Play,
  Printer,
  RefreshCw,
  Sparkles,
  Target,
  Timer,
  Trophy,
} from 'lucide-react';
import type {
  BankSubTabId,
  Category,
  DashboardProgressTab,
  ExamStats,
  PenWorkspaceMode,
  ProgressBucket,
  Question,
  TabId,
} from '../types/exam';
import {
  calculateAccuracy,
  calculateOverallProgress,
  calculateProgressByCategory,
  calculateProgressByGradeLevel,
  calculateProgressByLesson,
  calculateProgressBySubject,
} from '../utils/examLogic';
import {
  EMPTY_GAMIFICATION_STATE,
  MEDAL_DEFINITIONS,
  calculateLevelInfo,
  type GamificationState,
} from '../utils/activityTracker';

interface DashboardViewProps {
  questions: Question[];
  categories: Category[];
  stats: ExamStats;
  gamification?: GamificationState;
  onNavigate: (tab: TabId, bankSubTab?: BankSubTabId) => void;
  onOpenPenMode?: (mode: PenWorkspaceMode) => void;
  onExportExcel: () => void;
  onOpenPdfBookStudio: () => void;
}

const PROGRESS_TABS: { id: DashboardProgressTab; label: string }[] = [
  { id: 'overall', label: 'សរុបរួម' },
  { id: 'subject', label: 'តាមមុខវិជ្ជា' },
  { id: 'category', label: 'តាមវិញ្ញាសា' },
  { id: 'lesson', label: 'តាមមេរៀន / ប្រធានបទ' },
  { id: 'grade', label: 'តាមកម្រិតថ្នាក់' },
];

export const DashboardView: React.FC<DashboardViewProps> = ({
  questions,
  categories,
  stats,
  gamification = EMPTY_GAMIFICATION_STATE,
  onNavigate,
  onOpenPenMode,
  onExportExcel,
  onOpenPdfBookStudio,
}) => {
  const overallLv = useMemo(
    () => calculateLevelInfo(gamification.totalXp, 'overall'),
    [gamification.totalXp]
  );
  const studyLv = useMemo(
    () => calculateLevelInfo(gamification.studyXp, 'study'),
    [gamification.studyXp]
  );
  const examLv = useMemo(
    () => calculateLevelInfo(gamification.examXp, 'exam'),
    [gamification.examXp]
  );
  const unlockedMedalsCount = gamification.unlockedMedalIds.length;
  const [progressTab, setProgressTab] = useState<DashboardProgressTab>('overall');

  const overall = useMemo(() => calculateOverallProgress(questions), [questions]);
  const bySubject = useMemo(() => calculateProgressBySubject(questions), [questions]);
  const byCategory = useMemo(
    () => calculateProgressByCategory(questions, categories),
    [questions, categories]
  );
  const byLesson = useMemo(() => calculateProgressByLesson(questions), [questions]);
  const byGrade = useMemo(() => calculateProgressByGradeLevel(questions), [questions]);

  const accuracy = calculateAccuracy(stats.totalCorrect, stats.totalAnswered);

  const activeBuckets: ProgressBucket[] =
    progressTab === 'subject'
      ? bySubject
      : progressTab === 'category'
        ? byCategory
        : progressTab === 'grade'
          ? byGrade
          : byLesson;

  const barColorClass =
    progressTab === 'category'
      ? 'bg-indigo-600'
      : progressTab === 'lesson'
        ? 'bg-emerald-600'
        : progressTab === 'grade'
          ? 'bg-amber-500'
          : 'bg-blue-600';

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 rounded-3xl p-6 sm:p-8 text-white shadow-lg relative overflow-hidden">
        <div className="relative z-10 max-w-2xl">
          <span className="inline-block px-3 py-1 rounded-full bg-white/20 backdrop-blur-sm text-xs font-semibold mb-3">
            សូមស្វាគមន៍មកកាន់ការសិក្សា!
          </span>
          <h2 className="text-2xl sm:text-3xl font-bold mb-2">
            ត្រៀមខ្លួនឱ្យរួចរាល់សម្រាប់ការប្រឡងរបស់អ្នក
          </h2>
          <p className="text-blue-100 text-sm sm:text-base mb-6">
            តាមដានវឌ្ឍនភាព ហ្វឹកហាត់សំណួរពហុជ្រើសរើស សរសេរសម្រាយបញ្ជាក់ និងប្រឡងសាកល្បងជាមួយប្រព័ន្ធវិភាគស្វ័យប្រវត្តិ។
          </p>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => onNavigate('mcq')}
              className="px-3 sm:px-5 py-2.5 rounded-xl bg-white text-blue-600 font-semibold text-xs sm:text-sm hover:bg-blue-50 shadow transition flex items-center justify-center gap-1.5 sm:gap-2"
            >
              <Play className="w-4 h-4 fill-current shrink-0" />
              <span>ចាប់ផ្តើមហ្វឹកហាត់</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('exam')}
              className="px-3 sm:px-5 py-2.5 rounded-xl bg-blue-500/40 hover:bg-blue-500/60 border border-white/30 text-white font-semibold text-xs sm:text-sm backdrop-blur-sm transition flex items-center justify-center gap-1.5 sm:gap-2"
            >
              <Timer className="w-4 h-4 shrink-0" />
              <span>ប្រឡងសាកល្បង</span>
            </button>
          </div>
        </div>
        <Award
          aria-hidden="true"
          className="w-48 h-48 text-white/10 absolute -right-6 -bottom-6 rotate-12 pointer-events-none"
        />
      </div>

      {/* Gamification Level, Streak & Medals Quick Strip */}
      <button
        type="button"
        data-testid="dashboard-gamification-strip"
        onClick={() => onNavigate('progress')}
        className="w-full bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-500 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left"
      >
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 min-w-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Trophy className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Level {overallLv.level} · {overallLv.title}
              </p>
              <div className="flex items-center gap-2 mt-0.5">
                <div className="w-24 sm:w-32 h-2 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 rounded-full"
                    style={{ width: `${overallLv.progressPct}%` }}
                  />
                </div>
                <span className="text-xs font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                  {overallLv.currentXp} XP
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            <span>រៀន Lv.{studyLv.level}</span>
            <span>ប្រឡង Lv.{examLv.level}</span>
            <span className="inline-flex items-center gap-1 text-orange-600 dark:text-orange-400 font-semibold">
              <Flame className="w-3.5 h-3.5 shrink-0" />
              {gamification.streakDays} ថ្ងៃជាប់
            </span>
            <span className="font-semibold text-amber-700 dark:text-amber-300">
              មេដាយ {unlockedMedalsCount}/{MEDAL_DEFINITIONS.length}
            </span>
          </div>
        </div>

        <span className="text-xs font-semibold text-blue-600 dark:text-blue-400 whitespace-nowrap shrink-0">
          មើលប្រវត្តិ & មេដាយ →
        </span>
      </button>

      {/* 4 Key Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <Layers className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              សំណួរសរុបក្នុងឃ្លាំង
            </p>
            <h3
              data-testid="stat-total-questions"
              className="text-2xl font-bold mt-0.5 tabular-nums"
            >
              {overall.total}
            </h3>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <CheckSquare className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              សំណួរដែលបានធ្វើរួច
            </p>
            <h3
              data-testid="stat-completed-questions"
              className="text-2xl font-bold mt-0.5 tabular-nums"
            >
              {overall.attempted}
            </h3>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <Target className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              ភាគរយភាពត្រឹមត្រូវ
            </p>
            <h3
              data-testid="stat-accuracy"
              className="text-2xl font-bold mt-0.5 tabular-nums"
            >
              {accuracy}%
            </h3>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('mistakes')}
          className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex items-center gap-4 cursor-pointer hover:border-rose-400 transition text-left"
        >
          <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <RefreshCw className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              សំណួរត្រូវរំលឹកឡើងវិញ
            </p>
            <h3
              data-testid="stat-mistakes"
              className="text-2xl font-bold mt-0.5 text-rose-600 dark:text-rose-400 tabular-nums"
            >
              {overall.review}
            </h3>
          </div>
        </button>
      </div>

      {/* 4-Way Progress Breakdown & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-slate-800 p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="font-bold text-lg flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>វឌ្ឍនភាពសិក្សា</span>
            </h3>

            <div
              role="tablist"
              aria-label="ប្រភេទមើលវឌ្ឍនភាព"
              className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5 bg-slate-100 dark:bg-slate-900/60 p-1 rounded-xl"
            >
              {PROGRESS_TABS.map((tab) => {
                const isActive = progressTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setProgressTab(tab.id)}
                    className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition text-center whitespace-nowrap ${
                      tab.id === 'overall' ? 'col-span-2 sm:col-span-1' : ''
                    } ${
                      isActive
                        ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {progressTab === 'overall' ? (
            <div className="space-y-4">
              {/* Overall Completion Card */}
              <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      វឌ្ឍនភាពសរុបរួមទាំងអស់
                    </p>
                    <p className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums">
                      ចេះច្បាស់ {overall.learned} / {overall.total} សំណួរ
                    </p>
                  </div>
                  <span
                    data-testid="overall-progress-pct"
                    className="text-2xl sm:text-3xl font-extrabold text-blue-600 dark:text-blue-400 tabular-nums"
                  >
                    {overall.percentage}%
                  </span>
                </div>

                <div className="w-full h-3 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden flex">
                  {overall.total > 0 && (
                    <>
                      <div
                        className="h-full bg-emerald-500 transition-all duration-500"
                        style={{
                          width: `${Math.round((overall.learned / overall.total) * 100)}%`,
                        }}
                      />
                      <div
                        className="h-full bg-amber-400 transition-all duration-500"
                        style={{
                          width: `${Math.round((overall.review / overall.total) * 100)}%`,
                        }}
                      />
                    </>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">
                    <span className="text-slate-500 dark:text-slate-400 block">
                      ចេះច្បាស់
                    </span>
                    <span className="font-bold text-sm text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {overall.learned}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">
                    <span className="text-slate-500 dark:text-slate-400 block">
                      ត្រូវរំលឹក
                    </span>
                    <span className="font-bold text-sm text-amber-600 dark:text-amber-400 tabular-nums">
                      {overall.review}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">
                    <span className="text-slate-500 dark:text-slate-400 block">
                      មិនទាន់រៀន
                    </span>
                    <span className="font-bold text-sm text-slate-600 dark:text-slate-300 tabular-nums">
                      {overall.unlearned}
                    </span>
                  </div>
                </div>
              </div>

              {/* Quick Summary Links into Subject / Category / Lesson / Grade */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setProgressTab('subject')}
                  className="p-3.5 rounded-2xl bg-blue-50/70 hover:bg-blue-100/80 dark:bg-blue-950/30 dark:hover:bg-blue-900/40 border border-blue-200/80 dark:border-blue-800/60 text-left transition"
                >
                  <div className="flex items-center gap-2 text-blue-700 dark:text-blue-300 font-bold text-xs mb-1">
                    <Layers className="w-4 h-4 shrink-0" />
                    <span>តាមមុខវិជ្ជា</span>
                  </div>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                    {bySubject.length} មុខវិជ្ជា
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    ចុចដើម្បីមើលលម្អិត
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setProgressTab('category')}
                  className="p-3.5 rounded-2xl bg-indigo-50/70 hover:bg-indigo-100/80 dark:bg-indigo-950/30 dark:hover:bg-indigo-900/40 border border-indigo-200/80 dark:border-indigo-800/60 text-left transition"
                >
                  <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-300 font-bold text-xs mb-1">
                    <FolderKanban className="w-4 h-4 shrink-0" />
                    <span>តាមវិញ្ញាសា</span>
                  </div>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                    {byCategory.length} ប្រភេទវិញ្ញាសា
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    ចុចដើម្បីមើលលម្អិត
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setProgressTab('lesson')}
                  className="p-3.5 rounded-2xl bg-emerald-50/70 hover:bg-emerald-100/80 dark:bg-emerald-950/30 dark:hover:bg-emerald-900/40 border border-emerald-200/80 dark:border-emerald-800/60 text-left transition"
                >
                  <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-bold text-xs mb-1">
                    <BookOpen className="w-4 h-4 shrink-0" />
                    <span>តាមមេរៀន / ប្រធានបទ</span>
                  </div>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                    {byLesson.length} មេរៀន / ប្រធានបទ
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    ចុចដើម្បីមើលលម្អិត
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setProgressTab('grade')}
                  className="p-3.5 rounded-2xl bg-amber-50/70 hover:bg-amber-100/80 dark:bg-amber-950/30 dark:hover:bg-amber-900/40 border border-amber-200/80 dark:border-amber-800/60 text-left transition"
                >
                  <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-bold text-xs mb-1">
                    <GraduationCap className="w-4 h-4 shrink-0" />
                    <span>តាមកម្រិតថ្នាក់</span>
                  </div>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                    {byGrade.length} កម្រិតថ្នាក់
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    ចុចដើម្បីមើលលម្អិត
                  </p>
                </button>
              </div>
            </div>
          ) : activeBuckets.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              មិនទាន់មានទិន្នន័យសំណួរនៅឡើយទេ។
            </p>
          ) : (
            <div className="space-y-4 max-h-[380px] overflow-y-auto pr-1">
              {activeBuckets.map((bucket) => (
                <div key={bucket.key} className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2 text-sm">
                    <div className="min-w-0">
                      <span className="font-semibold block truncate">
                        {bucket.label}
                      </span>
                      {bucket.sublabel && (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">
                          {bucket.sublabel}
                        </span>
                      )}
                    </div>
                    <span className="text-slate-600 dark:text-slate-300 font-semibold text-xs sm:text-sm shrink-0 tabular-nums">
                      {bucket.learned} / {bucket.total} ({bucket.percentage}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${barColorClass} rounded-full transition-all duration-500`}
                      style={{ width: `${bucket.percentage}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>ចេះ: {bucket.learned}</span>
                    <span>រំលឹក: {bucket.review}</span>
                    <span>មិនទាន់រៀន: {bucket.unlearned}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick Tools Card */}
        <div className="bg-white dark:bg-slate-800 p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="font-bold text-lg mb-4 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-500" />
              <span>មុខងាររហ័ស</span>
            </h3>
            <div className="space-y-3">
              <button
                type="button"
                onClick={onOpenPdfBookStudio}
                className="w-full p-3.5 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/50 border border-blue-200 dark:border-blue-800 flex items-center gap-3 text-left transition"
              >
                <div className="p-2 rounded-lg bg-blue-600 text-white shrink-0">
                  <Printer className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-semibold text-sm text-blue-900 dark:text-blue-100">
                    បង្កើតសៀវភៅ & ក្រដាសប្រឡង PDF
                  </div>
                  <div className="text-xs text-blue-700/80 dark:text-blue-300/80">
                    រចនាក្រប ក្បាលវិញ្ញាសា ចម្លើយស្រាប់ ឬអត្រាកំណែទំព័រចុងក្រោយ
                  </div>
                </div>
              </button>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-700/50 border border-slate-200 dark:border-slate-600 space-y-2.5">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-purple-100 text-purple-600 dark:bg-purple-900/40 dark:text-purple-400 shrink-0">
                    <PenTool className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-sm">ក្តារសរសេរ & ដែកឈាន</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      ចែកជា ២ ផ្នែក៖ សម្រាប់រៀន និងការងារទូទៅ
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => (onOpenPenMode ? onOpenPenMode('study') : onNavigate('pen'))}
                    className="min-h-[40px] px-2.5 py-2 rounded-lg bg-white hover:bg-purple-50 dark:bg-slate-800 dark:hover:bg-purple-950/40 border border-slate-200 dark:border-slate-600 text-xs font-bold text-purple-700 dark:text-purple-300 flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                  >
                    <BookOpenCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>សម្រាប់រៀន</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => (onOpenPenMode ? onOpenPenMode('general') : onNavigate('pen'))}
                    className="min-h-[40px] px-2.5 py-2 rounded-lg bg-white hover:bg-emerald-50 dark:bg-slate-800 dark:hover:bg-emerald-950/40 border border-slate-200 dark:border-slate-600 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                  >
                    <Briefcase className="w-3.5 h-3.5 shrink-0" />
                    <span>ការងារទូទៅ</span>
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('bank', 'ai')}
                className="w-full p-3.5 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-700/50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center gap-3 text-left transition"
              >
                <div className="p-2 rounded-lg bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-400 shrink-0">
                  <Bot className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-semibold text-sm">បង្កើតសំណួរជាមួយ AI</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    ចម្លងគំរូ Prompt សម្រាប់ Gemini/ChatGPT
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={onExportExcel}
                className="w-full p-3.5 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-700/50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center gap-3 text-left transition"
              >
                <div className="p-2 rounded-lg bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-400 shrink-0">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-semibold text-sm">បម្រុងទុកទិន្នន័យ (Excel)</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    នាំចេញសំណួរ និងស្ថិតិទាំងអស់
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
