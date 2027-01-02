import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookOpen,
  Briefcase,
  Calendar,
  Clock,
  Compass,
  Crown,
  Download,
  Flame,
  LineChart,
  Lock,
  PenTool,
  Play,
  Plus,
  Search,
  Shield,
  Sparkles,
  Star,
  Target,
  Trash2,
  Trophy,
  Volume2,
  Zap,
} from 'lucide-react';
import type { Question } from '../types/exam';
import {
  DEFAULT_ACTIVITY_FILTER,
  MOTIVATIONAL_QUOTES,
  analyzeWeakPoints,
  buildDailyBarChartSeries,
  buildEffortSummary,
  buildMedalProgressList,
  buildProgressLineSeries,
  calculateLevelInfo,
  calculateManualXp,
  filterActivityLogs,
  formatDurationKhmer,
  formatKhmerDateTime,
  makeSafeActivityId,
  pickDailyMotivation,
  toLocalDateKey,
  toLocalTimeHHMM,
  type ActivityFilterState,
  type ActivityLogEntry,
  type ActivityType,
  type GamificationState,
  type MedalDefinition,
  type PraiseEvent,
  type WeakPointItem,
} from '../utils/activityTracker';
import { ActivityBarChart, ProgressLineChart } from './ActivityCharts';
import { UsageAnalyticsPanel } from './UsageAnalyticsPanel';
import { MOTIVATION_IMAGES } from './CelebrationModal';
import type { SoundEffect } from '../utils/sound';
import type { UsageLogEntry } from '../utils/usageTracker';
import {
  COMPETITION_TRACKS,
  getAwardToneClasses,
  type CompetitionAwardRecord,
} from '../utils/competitionEngine';

type SubTabId = 'analytics' | 'history' | 'usage' | 'medals';

interface ProgressAnalyticsViewProps {
  logs: ActivityLogEntry[];
  gamification: GamificationState;
  questions: Question[];
  usageLogs: UsageLogEntry[];
  onAddManualLog: (entry: ActivityLogEntry) => void;
  onDeleteLog: (id: string) => void;
  onDeleteUsageLog: (id: string) => void;
  onClearAllUsageLogs: () => void;
  onPracticeWeakPoints: (questionIds: string[]) => void;
  onTriggerPraise: (event: PraiseEvent) => void;
  onPlaySound: (effect: SoundEffect) => void;
  competitionAwards?: CompetitionAwardRecord[];
  onOpenCertificate?: (award: CompetitionAwardRecord) => void;
  onDeleteCompetitionAward?: (id: string) => void;
}

const MEDAL_ICON_MAP: Record<MedalDefinition['icon'], React.FC<{ className?: string }>> = {
  award: Award,
  trophy: Trophy,
  star: Star,
  flame: Flame,
  target: Target,
  book: BookOpen,
  pen: PenTool,
  briefcase: Briefcase,
  shield: Shield,
  crown: Crown,
  zap: Zap,
  compass: Compass,
};

const TIER_STYLES: Record<
  MedalDefinition['tier'],
  { label: string; badgeBg: string; ring: string; text: string }
> = {
  bronze: {
    label: 'សំរឹទ្ធ',
    badgeBg: 'bg-orange-100 dark:bg-orange-950/50',
    ring: 'border-orange-300 dark:border-orange-800',
    text: 'text-orange-700 dark:text-orange-300',
  },
  silver: {
    label: 'ប្រាក់',
    badgeBg: 'bg-slate-200 dark:bg-slate-700',
    ring: 'border-slate-300 dark:border-slate-600',
    text: 'text-slate-700 dark:text-slate-200',
  },
  gold: {
    label: 'មាស',
    badgeBg: 'bg-amber-100 dark:bg-amber-950/60',
    ring: 'border-amber-300 dark:border-amber-700',
    text: 'text-amber-700 dark:text-amber-300',
  },
  diamond: {
    label: 'ពេជ្រ',
    badgeBg: 'bg-indigo-100 dark:bg-indigo-950/60',
    ring: 'border-indigo-300 dark:border-indigo-700',
    text: 'text-indigo-700 dark:text-indigo-300',
  },
};

const TYPE_LABEL: Record<ActivityType, { label: string; colorClass: string }> = {
  study: {
    label: 'បានរៀន',
    colorClass: 'text-blue-700 dark:text-blue-300',
  },
  exam: {
    label: 'បានប្រឡង',
    colorClass: 'text-amber-700 dark:text-amber-300',
  },
  work: {
    label: 'ការងារទូទៅ',
    colorClass: 'text-emerald-700 dark:text-emerald-300',
  },
};

export const ProgressAnalyticsView: React.FC<ProgressAnalyticsViewProps> = ({
  logs,
  gamification,
  questions,
  usageLogs,
  onAddManualLog,
  onDeleteLog,
  onDeleteUsageLog,
  onClearAllUsageLogs,
  onPracticeWeakPoints,
  onTriggerPraise,
  onPlaySound,
  competitionAwards = [],
  onOpenCertificate,
  onDeleteCompetitionAward,
}) => {
  const [subTab, setSubTab] = useState<SubTabId>('analytics');
  const [filter, setFilter] = useState<ActivityFilterState>(DEFAULT_ACTIVITY_FILTER);
  const [barMetric, setBarMetric] = useState<'minutes' | 'count'>('minutes');
  const [lineSeries, setLineSeries] = useState<'accuracy' | 'xp'>('accuracy');
  const [chartDays, setChartDays] = useState<7 | 14 | 30>(7);
  const [showAddForm, setShowAddForm] = useState(false);

  // Manual entry form state
  const [manualType, setManualType] = useState<ActivityType>('study');
  const [manualTitle, setManualTitle] = useState('');
  const [manualSubject, setManualSubject] = useState('ទូទៅ');
  const [manualDate, setManualDate] = useState(() => toLocalDateKey(Date.now()));
  const [manualTime, setManualTime] = useState(() => toLocalTimeHHMM(Date.now()));
  const [manualMinutes, setManualMinutes] = useState('30');
  const [manualNotes, setManualNotes] = useState('');
  const [formError, setFormError] = useState('');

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

  const filteredLogs = useMemo(() => filterActivityLogs(logs, filter), [logs, filter]);
  const effort = useMemo(() => buildEffortSummary(filteredLogs), [filteredLogs]);
  const barSeries = useMemo(
    () => buildDailyBarChartSeries(filteredLogs, chartDays),
    [filteredLogs, chartDays]
  );
  const lineData = useMemo(
    () => buildProgressLineSeries(logs, chartDays),
    [logs, chartDays]
  );
  const weakPoints = useMemo(() => analyzeWeakPoints(questions), [questions]);
  const medals = useMemo(
    () => buildMedalProgressList(logs, gamification),
    [logs, gamification]
  );
  const unlockedCount = useMemo(
    () => medals.filter((m) => m.unlocked).length,
    [medals]
  );
  const dailyQuote = useMemo(() => pickDailyMotivation(), []);

  const handleSubmitManual = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = manualTitle.trim();
    if (!cleanTitle) {
      setFormError('សូមបញ្ចូលឈ្មោះសកម្មភាព!');
      return;
    }
    const mins = Math.max(1, Math.min(720, Number(manualMinutes) || 30));
    const parsedDate = new Date(`${manualDate}T${manualTime || '09:00'}:00`);
    const timestampMs = Number.isNaN(parsedDate.getTime()) ? Date.now() : parsedDate.getTime();
    const durationSec = Math.round(mins * 60);
    const xpEarned = calculateManualXp(manualType, durationSec);

    onAddManualLog({
      id: makeSafeActivityId(manualType),
      type: manualType,
      source: 'manual',
      title: cleanTitle,
      subject: manualSubject.trim() || 'ទូទៅ',
      timestampMs,
      durationSec,
      totalItems: manualType === 'work' ? 1 : 0,
      correctItems: 0,
      xpEarned,
      notes: manualNotes.trim() || undefined,
    });

    setManualTitle('');
    setManualNotes('');
    setManualMinutes('30');
    setFormError('');
    setShowAddForm(false);
  };

  return (
    <div className="space-y-6" data-testid="progress-analytics-view">
      {/* Header & Daily Motivation Banner */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {dailyQuote.author} · {dailyQuote.tag}
              </p>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug text-balance">
                តាមដានវឌ្ឍនភាព ប្រវត្តិសិក្សា និងមេដាយលើកទឹកចិត្ត
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                {dailyQuote.quote}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                data-testid="add-manual-activity-btn"
                onClick={() => {
                  setSubTab('history');
                  setShowAddForm(true);
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>កត់ត្រាសកម្មភាព</span>
              </button>
              <button
                type="button"
                data-testid="test-celebration-btn"
                onClick={() =>
                  onTriggerPraise({
                    id: `preview_${Date.now()}`,
                    kind: 'encourage',
                    title: 'អបអរសាទរការខិតខំរបស់អ្នក!',
                    subtitle: `Level ${overallLv.level} · ${overallLv.title}`,
                    message: dailyQuote.quote,
                    imageKey: dailyQuote.imageKey,
                    sound: 'celebrate',
                  })
                }
                className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-200 border border-amber-200/80 dark:border-amber-800/70 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>សាកល្បងសំឡេង & លើកទឹកចិត្ត</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[168px] lg:min-h-full bg-gradient-to-br from-blue-600 to-indigo-700 overflow-hidden">
            <img
              src={MOTIVATION_IMAGES[dailyQuote.imageKey]}
              alt={dailyQuote.author}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-transparent to-transparent"
            />
            <div className="absolute bottom-3 left-4 right-4 text-white flex items-center justify-between text-xs font-medium tabular-nums">
              <span>មេដាយបានទទួល {unlockedCount}/{medals.length}</span>
              <span>រៀនជាប់គ្នា {gamification.streakDays} ថ្ងៃ</span>
            </div>
          </div>
        </div>
      </div>

      {/* Gamification Level Strip: Overall / Study / Exam / Streak */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            id: 'overall',
            label: 'កម្រិតសរុប (Overall)',
            lv: overallLv,
            bar: 'bg-indigo-600',
            icon: Crown,
            iconTone: 'text-indigo-600 dark:text-indigo-400',
          },
          {
            id: 'study',
            label: 'កម្រិតរៀន (Study)',
            lv: studyLv,
            bar: 'bg-blue-600',
            icon: BookOpen,
            iconTone: 'text-blue-600 dark:text-blue-400',
          },
          {
            id: 'exam',
            label: 'កម្រិតប្រឡង (Exam)',
            lv: examLv,
            bar: 'bg-amber-500',
            icon: Trophy,
            iconTone: 'text-amber-600 dark:text-amber-400',
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.id}
              data-testid={`level-card-${item.id}`}
              className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {item.label}
                  </p>
                  <p className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                    Level {item.lv.level}
                  </p>
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
                    {item.lv.title}
                  </p>
                </div>
                <Icon className={`w-5 h-5 shrink-0 ${item.iconTone}`} />
              </div>

              <div className="space-y-1">
                <div className="w-full h-2 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div
                    className={`h-full ${item.bar} rounded-full transition-all duration-300`}
                    style={{ width: `${item.lv.progressPct}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums flex justify-between">
                  <span>{item.lv.currentXp} XP</span>
                  <span>
                    {item.lv.xpIntoLevel}/{item.lv.xpNeededForNext}
                  </span>
                </p>
              </div>
            </div>
          );
        })}

        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-col justify-between gap-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                វិន័យជាប់គ្នា (Streak)
              </p>
              <p
                data-testid="streak-days-value"
                className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5"
              >
                {gamification.streakDays} ថ្ងៃ
              </p>
            </div>
            <Flame className="w-5 h-5 text-orange-500 shrink-0" />
          </div>
          <div className="pt-2 border-t border-slate-100 dark:border-slate-700/80 text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between tabular-nums">
            <span>ខ្ពស់បំផុត: {gamification.longestStreak} ថ្ងៃ</span>
            <span>ការងារ: {gamification.workXp} XP</span>
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div
        role="tablist"
        aria-label="ផ្នែកតាមដានវឌ្ឍនភាព"
        className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 rounded-xl w-full sm:w-fit overflow-x-auto"
      >
        {(
          [
            { id: 'analytics', label: 'ក្រាប & វឌ្ឍនភាព', icon: BarChart3 },
            { id: 'history', label: `ប្រវត្តិ (${logs.length})`, icon: Calendar },
            { id: 'usage', label: `ការប្រើប្រាស់ (${usageLogs.length})`, icon: Clock },
            { id: 'medals', label: `មេដាយ (${unlockedCount}/${medals.length})`, icon: Award },
          ] as { id: SubTabId; label: string; icon: React.FC<{ className?: string }> }[]
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`progress-subtab-${tab.id}`}
              onClick={() => setSubTab(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Shared Date/Time Filter Bar (Analytics + History) */}
      {(subTab === 'analytics' || subTab === 'history') && (
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900/60 rounded-lg">
              {(
                [
                  { id: 'today', label: 'ថ្ងៃនេះ' },
                  { id: '7d', label: '7 ថ្ងៃ' },
                  { id: '30d', label: '30 ថ្ងៃ' },
                  { id: 'all', label: 'ទាំងអស់' },
                  { id: 'custom', label: 'កំណត់ថ្ងៃ/ម៉ោង' },
                ] as { id: ActivityFilterState['preset']; label: string }[]
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setFilter((prev) => ({
                      ...prev,
                      preset: p.id,
                      ...(p.id === 'custom' && !prev.fromDate
                        ? {
                            fromDate: toLocalDateKey(Date.now() - 6 * 86_400_000),
                            toDate: toLocalDateKey(Date.now()),
                          }
                        : {}),
                    }));
                    if (p.id === '7d') setChartDays(7);
                    else if (p.id === '30d') setChartDays(30);
                  }}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition whitespace-nowrap ${
                    filter.preset === p.id
                      ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900/60 rounded-lg">
              {(
                [
                  { id: 'all', label: 'គ្រប់ប្រភេទ' },
                  { id: 'study', label: 'បានរៀន' },
                  { id: 'exam', label: 'បានប្រឡង' },
                  { id: 'work', label: 'ការងារទូទៅ' },
                ] as { id: ActivityFilterState['type']; label: string }[]
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFilter((prev) => ({ ...prev, type: t.id }))}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition whitespace-nowrap ${
                    filter.type === t.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-1">
            <label className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <span className="flex items-center gap-1 font-medium">
                <Calendar className="w-3.5 h-3.5" />
                ពីថ្ងៃទី
              </span>
              <input
                type="date"
                value={filter.fromDate}
                onChange={(e) =>
                  setFilter((prev) => ({ ...prev, preset: 'custom', fromDate: e.target.value }))
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-xs tabular-nums"
              />
            </label>
            <label className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <span className="flex items-center gap-1 font-medium">
                <Calendar className="w-3.5 h-3.5" />
                ដល់ថ្ងៃទី
              </span>
              <input
                type="date"
                value={filter.toDate}
                onChange={(e) =>
                  setFilter((prev) => ({ ...prev, preset: 'custom', toDate: e.target.value }))
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-xs tabular-nums"
              />
            </label>
            <label className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <span className="flex items-center gap-1 font-medium">
                <Clock className="w-3.5 h-3.5" />
                ពីម៉ោង
              </span>
              <input
                type="time"
                value={filter.fromTime}
                onChange={(e) => setFilter((prev) => ({ ...prev, fromTime: e.target.value }))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-xs tabular-nums"
              />
            </label>
            <label className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <span className="flex items-center gap-1 font-medium">
                <Clock className="w-3.5 h-3.5" />
                ដល់ម៉ោង
              </span>
              <input
                type="time"
                value={filter.toTime}
                onChange={(e) => setFilter((prev) => ({ ...prev, toTime: e.target.value }))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-xs tabular-nums"
              />
            </label>
            <label className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <span className="flex items-center gap-1 font-medium">
                <Search className="w-3.5 h-3.5" />
                ស្វែងរក
              </span>
              <input
                type="search"
                value={filter.query}
                onChange={(e) => setFilter((prev) => ({ ...prev, query: e.target.value }))}
                placeholder="ឈ្មោះ ឬមុខវិជ្ជា..."
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-xs"
              />
            </label>
          </div>
        </div>
      )}

      {/* TAB 1: Analytics, Charts & Weak Points */}
      {subTab === 'analytics' && (
        <div className="space-y-6">
          {/* Effort Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                សង្ខេបពេលវេលាខិតខំ
              </p>
              <p className="text-lg sm:text-xl font-bold mt-1 text-slate-900 dark:text-white tabular-nums">
                {formatDurationKhmer(effort.totalDurationSec)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                {effort.activeDays} ថ្ងៃសកម្ម · {effort.totalSessions} លើក
              </p>
            </div>
            <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                សកម្មភាពរៀន / ប្រឡង / ការងារ
              </p>
              <p className="text-lg sm:text-xl font-bold mt-1 text-slate-900 dark:text-white tabular-nums">
                {effort.studySessions} / {effort.examSessions} / {effort.workSessions}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                សរុប {effort.totalItems} សំណួរ
              </p>
            </div>
            <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                ភាពត្រឹមត្រូវមធ្យម
              </p>
              <p className="text-lg sm:text-xl font-bold mt-1 text-emerald-600 dark:text-emerald-400 tabular-nums">
                {effort.avgAccuracyPct}%
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                ប្រឡងមធ្យម {effort.examAvgPct}%
              </p>
            </div>
            <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                XP រកបានក្នុងរយៈពេលនេះ
              </p>
              <p className="text-lg sm:text-xl font-bold mt-1 text-indigo-600 dark:text-indigo-400 tabular-nums">
                +{effort.totalXp} XP
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                ត្រូវ {effort.totalCorrect}/{effort.totalItems}
              </p>
            </div>
          </div>

          {/* Bar Chart + Line Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-base flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>ក្រាបសសរសកម្មភាពប្រចាំថ្ងៃ</span>
                </h3>
                <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-900 rounded-lg text-xs">
                  <button
                    type="button"
                    onClick={() => setBarMetric('minutes')}
                    className={`px-2.5 py-1 rounded-md font-semibold transition whitespace-nowrap ${
                      barMetric === 'minutes'
                        ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    នាទី
                  </button>
                  <button
                    type="button"
                    onClick={() => setBarMetric('count')}
                    className={`px-2.5 py-1 rounded-md font-semibold transition whitespace-nowrap ${
                      barMetric === 'count'
                        ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    ចំនួនដង
                  </button>
                </div>
              </div>
              <ActivityBarChart data={barSeries} metric={barMetric} />
            </div>

            <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-base flex items-center gap-2">
                  <LineChart className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span>ក្រាបខ្សែវឌ្ឍនភាព</span>
                </h3>
                <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-900 rounded-lg text-xs">
                  <button
                    type="button"
                    onClick={() => setLineSeries('accuracy')}
                    className={`px-2.5 py-1 rounded-md font-semibold transition whitespace-nowrap ${
                      lineSeries === 'accuracy'
                        ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    ភាពត្រឹមត្រូវ
                  </button>
                  <button
                    type="button"
                    onClick={() => setLineSeries('xp')}
                    className={`px-2.5 py-1 rounded-md font-semibold transition whitespace-nowrap ${
                      lineSeries === 'xp'
                        ? 'bg-white dark:bg-slate-800 text-amber-600 dark:text-amber-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    XP សរុប
                  </button>
                </div>
              </div>
              <ProgressLineChart data={lineData} series={lineSeries} />
            </div>
          </div>

          {/* Weak Points Analysis */}
          <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-base flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0" />
                  <span>វិភាគចំណុចខ្សោយគួររំលឹកបន្ថែម</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  រៀបតាមមុខវិជ្ជា និងមេរៀនដែលមានពិន្ទុទាប ឬសំណួរខុសច្រើន
                </p>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {weakPoints.length} ចំណុច
              </span>
            </div>

            {weakPoints.length === 0 ? (
              <div className="py-8 text-center space-y-1.5">
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  មិនទាន់មានចំណុចខ្សោយគួរឱ្យបារម្ភទេ!
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  បន្តហ្វឹកហាត់ MCQ ឬប្រឡងសាកល្បង ប្រព័ន្ធនឹងវិភាគចំណុចខ្សោយដោយស្វ័យប្រវត្តិ។
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-700">
                {weakPoints.map((wp: WeakPointItem) => (
                  <div
                    key={wp.key}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 text-sm">
                        <span className="font-semibold text-slate-900 dark:text-white truncate">
                          {wp.label}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          · {wp.kind === 'subject' ? 'មុខវិជ្ជា' : 'មេរៀន'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        <span className="text-rose-600 dark:text-rose-400 font-semibold">
                          ភាពត្រឹមត្រូវ {wp.accuracyPct}%
                        </span>
                        <span>ត្រូវរំលឹក {wp.reviewCount} សំណួរ</span>
                        <span>ព្យាយាម {wp.attempts} ដង</span>
                      </div>
                      <div className="w-full max-w-md h-1.5 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            wp.accuracyPct < 50
                              ? 'bg-rose-500'
                              : wp.accuracyPct < 75
                                ? 'bg-amber-500'
                                : 'bg-emerald-500'
                          }`}
                          style={{ width: `${Math.max(4, wp.accuracyPct)}%` }}
                        />
                      </div>
                    </div>

                    {wp.questionIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onPracticeWeakPoints(wp.questionIds)}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap shrink-0"
                      >
                        <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                        <span>ហ្វឹកហាត់ឥឡូវ</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Activity History + Manual Entry */}
      {subTab === 'history' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-base text-slate-900 dark:text-white tabular-nums">
              បញ្ជីប្រវត្តិសកម្មភាព ({filteredLogs.length})
            </h3>
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>{showAddForm ? 'បិទទម្រង់' : 'បន្ថែមប្រវត្តិថ្មី'}</span>
            </button>
          </div>

          {showAddForm && (
            <form
              onSubmit={handleSubmitManual}
              data-testid="manual-activity-form"
              className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-200 space-y-1">
                  <span>ប្រភេទសកម្មភាព</span>
                  <select
                    value={manualType}
                    onChange={(e) => setManualType(e.target.value as ActivityType)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-sm"
                  >
                    <option value="study">បានរៀន</option>
                    <option value="exam">បានប្រឡង</option>
                    <option value="work">បានធ្វើការងារទូទៅ</option>
                  </select>
                </label>

                <label className="text-xs font-medium text-slate-700 dark:text-slate-200 space-y-1">
                  <span>ឈ្មោះសកម្មភាព</span>
                  <input
                    type="text"
                    required
                    value={manualTitle}
                    onChange={(e) => setManualTitle(e.target.value)}
                    placeholder="ឧ. រៀនមេរៀនអាំងតេក្រាល..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-sm"
                  />
                </label>

                <label className="text-xs font-medium text-slate-700 dark:text-slate-200 space-y-1">
                  <span>មុខវិជ្ជា / ផ្នែក</span>
                  <input
                    type="text"
                    value={manualSubject}
                    onChange={(e) => setManualSubject(e.target.value)}
                    placeholder="គណិតវិទ្យា, ការងារ..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-sm"
                  />
                </label>

                <label className="text-xs font-medium text-slate-700 dark:text-slate-200 space-y-1">
                  <span>កាលបរិច្ឆេទ</span>
                  <input
                    type="date"
                    value={manualDate}
                    onChange={(e) => setManualDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-sm tabular-nums"
                  />
                </label>

                <label className="text-xs font-medium text-slate-700 dark:text-slate-200 space-y-1">
                  <span>ម៉ោង</span>
                  <input
                    type="time"
                    value={manualTime}
                    onChange={(e) => setManualTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-sm tabular-nums"
                  />
                </label>

                <label className="text-xs font-medium text-slate-700 dark:text-slate-200 space-y-1">
                  <span>រយៈពេល (នាទី)</span>
                  <input
                    type="number"
                    min={1}
                    max={720}
                    value={manualMinutes}
                    onChange={(e) => setManualMinutes(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-sm tabular-nums"
                  />
                </label>
              </div>

              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 space-y-1">
                <span>កំណត់ចំណាំ (ស្រេចចិត្ត)</span>
                <input
                  type="text"
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  placeholder="ចំណុចដែលបានសម្រេច ឬចំណុចត្រូវរំលឹកបន្ថែម..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-sm"
                />
              </label>

              {formError && <p className="text-xs text-rose-600 font-medium">{formError}</p>}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-xs font-semibold transition"
                >
                  បោះបង់
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition"
                >
                  រក្សាទុកប្រវត្តិ
                </button>
              </div>
            </form>
          )}

          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
            {filteredLogs.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  មិនមានប្រវត្តិសកម្មភាពត្រូវនឹងលក្ខខណ្ឌនេះទេ
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  សូមសាកល្បងផ្លាស់ប្តូរថ្ងៃ/ម៉ោង ឬចុច «បន្ថែមប្រវត្តិថ្មី»។
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-700">
                {filteredLogs.map((log) => {
                  const typeMeta = TYPE_LABEL[log.type];
                  const acc =
                    log.totalItems > 0 && log.type !== 'work'
                      ? Math.round((log.correctItems / log.totalItems) * 100)
                      : null;
                  return (
                    <div
                      key={log.id}
                      data-testid="activity-log-row"
                      className="px-4 sm:px-5 py-3.5 flex items-start sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-700/30 transition"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 text-xs">
                          <span className={`font-bold ${typeMeta.colorClass}`}>
                            {typeMeta.label}
                          </span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                            ·
                          </span>
                          <span className="text-slate-500 dark:text-slate-400">
                            {log.subject}
                          </span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                            ·
                          </span>
                          <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                            {formatKhmerDateTime(log.timestampMs)}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {log.title}
                        </p>
                        {log.notes && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {log.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-3 shrink-0 tabular-nums">
                        <div className="text-right text-xs">
                          <span className="block font-bold text-indigo-600 dark:text-indigo-400">
                            +{log.xpEarned} XP
                          </span>
                          <span className="block text-slate-500 dark:text-slate-400">
                            {formatDurationKhmer(log.durationSec)}
                            {acc !== null ? ` · ${acc}%` : ''}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteLog(log.id)}
                          aria-label="លុបប្រវត្តិនេះ"
                          className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: App Usage History & Per-Section Breakdown */}
      {subTab === 'usage' && (
        <UsageAnalyticsPanel
          logs={usageLogs}
          onDeleteLog={onDeleteUsageLog}
          onClearAllLogs={onClearAllUsageLogs}
        />
      )}

      {/* TAB 4: Medals, Studio Sounds & Motivational Gallery */}
      {subTab === 'medals' && (
        <div className="space-y-6">
          {/* Studio Soundboard */}
          <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-center gap-2">
                <Volume2 className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
                <h3 className="font-bold text-base">សំឡេង Studio (Reverb & កណ្តឹងស្រទន់)</h3>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                ចុចស្តាប់សាកល្បងសំឡេងនីមួយៗ
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'celebrate', label: 'អបអរទូទៅ' },
                  { id: 'medal', label: 'ផ្ដល់មេដាយ' },
                  { id: 'levelup', label: 'ឡើងកម្រិត' },
                  { id: 'applause', label: 'ទះដៃលើកទឹកចិត្ត' },
                  { id: 'correct', label: 'ឆ្លើយត្រូវ' },
                  { id: 'wrong', label: 'ឆ្លើយខុស' },
                  { id: 'finish', label: 'បញ្ចប់លំហាត់' },
                  { id: 'timeup', label: 'អស់ម៉ោង' },
                  { id: 'click', label: 'ចុចប៊ូតុង' },
                ] as { id: SoundEffect; label: string }[]
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  data-testid={`studio-sound-btn-${s.id}`}
                  onClick={() => onPlaySound(s.id)}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-blue-50 dark:bg-slate-700 dark:hover:bg-blue-950/50 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap"
                >
                  <Volume2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>{s.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Competition Trophies & Certificates Vault */}
          <div className="space-y-3" data-testid="competition-awards-vault">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-base flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-500 shrink-0" />
                <span>ពាន & បណ្ណសរសើរប្រកួតប្រជែង ({competitionAwards.length})</span>
              </h3>
            </div>
            {competitionAwards.length === 0 ? (
              <div className="p-5 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                មិនទាន់មានពាន ឬបណ្ណសរសើរពីកម្មវិធីប្រឡងប្រជែងនៅឡើយទេ។ សូមចូលផ្ទាំង «ប្រឡង» → «កម្មវិធីប្រឡងប្រជែង» ដើម្បីចាប់ផ្តើម!
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {competitionAwards.map((award) => {
                  const tone = getAwardToneClasses(award.awardTier);
                  const trackMeta = COMPETITION_TRACKS[award.track];
                  return (
                    <div
                      key={award.id}
                      className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 ${tone.bg} ${tone.border}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <p className={`text-xs font-bold ${tone.text}`}>
                            {award.awardLabel} · {trackMeta.shortTitle}
                          </p>
                          <p className="font-bold text-sm text-slate-900 dark:text-white leading-snug line-clamp-2">
                            {award.competitionTitle}
                          </p>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                            មធ្យមភាគ {award.overallPercentage}% · {award.certificateCode}
                          </p>
                        </div>
                        {onDeleteCompetitionAward && (
                          <button
                            type="button"
                            aria-label="លុបបណ្ណសរសើរ"
                            onClick={() => onDeleteCompetitionAward(award.id)}
                            className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-white/60 dark:hover:bg-slate-800/60 shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {onOpenCertificate && (
                        <button
                          type="button"
                          onClick={() => onOpenCertificate(award)}
                          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-bold inline-flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
                        >
                          <Download className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                          <span>មើល & ទាញយកបណ្ណសរសើរ (PNG / PDF)</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Medals Grid */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base flex items-center gap-2">
                <Award className="w-5 h-5 text-amber-500 shrink-0" />
                <span>បញ្ជីមេដាយកិត្តិយស ({unlockedCount}/{medals.length})</span>
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {medals.map((item) => {
                const Icon = MEDAL_ICON_MAP[item.medal.icon] || Award;
                const tier = TIER_STYLES[item.medal.tier];
                return (
                  <button
                    key={item.medal.id}
                    type="button"
                    data-testid={`medal-card-${item.medal.id}`}
                    onClick={() =>
                      onTriggerPraise({
                        id: `medal_${item.medal.id}_${Date.now()}`,
                        kind: 'medal',
                        title: item.medal.title,
                        subtitle: tier.label,
                        message: item.unlocked
                          ? item.medal.praiseMessage
                          : `${item.medal.description} (${item.currentValue}/${item.medal.targetValue} ${item.medal.unitLabel})`,
                        imageKey:
                          item.medal.category === 'exam'
                            ? 'exam'
                            : item.medal.category === 'streak'
                              ? 'lotus'
                              : item.unlocked
                                ? 'trophy'
                                : 'study',
                        sound: item.unlocked ? 'medal' : 'celebrate',
                        medal: item.medal,
                      })
                    }
                    className={`p-4 rounded-2xl border text-left transition space-y-3 ${
                      item.unlocked
                        ? `bg-white dark:bg-slate-800 ${tier.ring} hover:shadow-md`
                        : 'bg-slate-50/70 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700/80 opacity-85 hover:opacity-100'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div
                        className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                          item.unlocked
                            ? `${tier.badgeBg} ${tier.text}`
                            : 'bg-slate-200/80 dark:bg-slate-700 text-slate-400'
                        }`}
                      >
                        {item.unlocked ? (
                          <Icon className="w-5 h-5" />
                        ) : (
                          <Lock className="w-4 h-4" />
                        )}
                      </div>
                      <span className={`text-[11px] font-semibold ${tier.text}`}>
                        {tier.label} · {item.unlocked ? 'បានទទួល' : 'កំពុងខិតខំ'}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <p className="font-bold text-sm text-slate-900 dark:text-white">
                        {item.medal.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        {item.medal.description}
                      </p>
                    </div>

                    <div className="space-y-1">
                      <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            item.unlocked ? 'bg-amber-500' : 'bg-blue-500'
                          }`}
                          style={{ width: `${item.progressPct}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>
                          {item.currentValue}/{item.medal.targetValue} {item.medal.unitLabel}
                        </span>
                        <span>{item.progressPct}%</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Motivational Image Gallery */}
          <div className="space-y-3">
            <h3 className="font-bold text-base flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-500 shrink-0" />
              <span>រូបភាព និងពាក្យលើកទឹកចិត្ត</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {MOTIVATIONAL_QUOTES.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() =>
                    onTriggerPraise({
                      id: `quote_${q.id}_${Date.now()}`,
                      kind: 'encourage',
                      title: q.author,
                      subtitle: q.tag,
                      message: q.quote,
                      imageKey: q.imageKey,
                      sound: 'celebrate',
                    })
                  }
                  className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden text-left hover:shadow-md transition flex flex-col"
                >
                  <div className="aspect-[4/3] w-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
                    <img
                      src={MOTIVATION_IMAGES[q.imageKey]}
                      alt={q.author}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-3.5 space-y-1 flex-1">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {q.author} · {q.tag}
                    </p>
                    <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                      {q.quote}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
