import React from 'react';
import {
  Award,
  BarChart3,
  Bot,
  CheckSquare,
  FileSpreadsheet,
  Layers,
  PenTool,
  Play,
  RefreshCw,
  Sparkles,
  Target,
  Timer,
} from 'lucide-react';
import type { BankSubTabId, ExamStats, Question, TabId } from '../types/exam';
import { calculateAccuracy, getUniqueSubjects } from '../utils/examLogic';

interface DashboardViewProps {
  questions: Question[];
  stats: ExamStats;
  onNavigate: (tab: TabId, bankSubTab?: BankSubTabId) => void;
  onExportExcel: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  questions,
  stats,
  onNavigate,
  onExportExcel,
}) => {
  const totalQuestions = questions.length;
  const completedQuestions = questions.filter(
    (q) => q.status === 'learned' || q.attempts > 0
  ).length;
  const mistakesCount = questions.filter((q) => q.status === 'review').length;
  const accuracy = calculateAccuracy(stats.totalCorrect, stats.totalAnswered);
  const subjects = getUniqueSubjects(questions);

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
              {totalQuestions}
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
              {completedQuestions}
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
              {mistakesCount}
            </h3>
          </div>
        </button>
      </div>

      {/* Subject Progress & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Subject Breakdown */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-800 p-6 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-lg flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <span>វឌ្ឍនភាពតាមមុខវិជ្ជា</span>
            </h3>
          </div>

          {subjects.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              មិនទាន់មានទិន្នន័យសំណួរនៅឡើយទេ។
            </p>
          ) : (
            <div className="space-y-4">
              {subjects.map((sub) => {
                const subQs = questions.filter((q) => q.subject === sub);
                const subLearned = subQs.filter((q) => q.status === 'learned').length;
                const pct = Math.round((subLearned / subQs.length) * 100);
                return (
                  <div key={sub}>
                    <div className="flex justify-between text-sm font-medium mb-1">
                      <span>{sub}</span>
                      <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                        {subLearned} / {subQs.length} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-600 rounded-full transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Quick Tools Card */}
        <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="font-bold text-lg mb-4 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-500" />
              <span>មុខងាររហ័ស</span>
            </h3>
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => onNavigate('pen')}
                className="w-full p-3.5 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-700/50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center gap-3 text-left transition"
              >
                <div className="p-2 rounded-lg bg-purple-100 text-purple-600 dark:bg-purple-900/40 dark:text-purple-400 shrink-0">
                  <PenTool className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-semibold text-sm">ក្តារសរសេរ & ដែកឈាន</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    គាំទ្រ Stylus Pen និងក្រឡាសៀវភៅ
                  </div>
                </div>
              </button>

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
