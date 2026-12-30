import type { Question } from '../types/exam';

export type ActivityType = 'study' | 'exam' | 'work';

export type ActivitySource =
  | 'mcq'
  | 'pen_study'
  | 'pen_general'
  | 'exam'
  | 'mistake_review'
  | 'manual';

export interface ActivityLogEntry {
  id: string;
  type: ActivityType;
  source: ActivitySource;
  title: string;
  subject: string;
  timestampMs: number;
  durationSec: number;
  totalItems: number;
  correctItems: number;
  xpEarned: number;
  notes?: string;
}

export interface GamificationState {
  totalXp: number;
  studyXp: number;
  examXp: number;
  workXp: number;
  unlockedMedalIds: string[];
  medalUnlockedAt: Record<string, number>;
  streakDays: number;
  longestStreak: number;
  lastActiveDate: string; // YYYY-MM-DD in local timezone
  updatedAtMs: number;
}

export type MedalTier = 'bronze' | 'silver' | 'gold' | 'diamond';

export interface MedalDefinition {
  id: string;
  title: string;
  description: string;
  praiseMessage: string;
  tier: MedalTier;
  category: 'study' | 'exam' | 'work' | 'streak' | 'level' | 'mastery';
  icon:
    | 'award'
    | 'trophy'
    | 'star'
    | 'flame'
    | 'target'
    | 'book'
    | 'pen'
    | 'briefcase'
    | 'shield'
    | 'crown'
    | 'zap'
    | 'compass';
  targetValue: number;
  unitLabel: string;
}

export interface MedalProgressItem {
  medal: MedalDefinition;
  unlocked: boolean;
  unlockedAtMs?: number;
  currentValue: number;
  progressPct: number;
}

export interface LevelInfo {
  level: number;
  title: string;
  currentXp: number;
  xpIntoLevel: number;
  xpNeededForNext: number;
  progressPct: number;
}

export interface ActivityFilterState {
  preset: 'today' | '7d' | '30d' | 'all' | 'custom';
  type: 'all' | ActivityType;
  fromDate: string; // YYYY-MM-DD or ''
  toDate: string; // YYYY-MM-DD or ''
  fromTime: string; // HH:MM or ''
  toTime: string; // HH:MM or ''
  query: string;
}

export interface DailyChartPoint {
  dateKey: string;
  label: string;
  studyMinutes: number;
  examMinutes: number;
  workMinutes: number;
  totalMinutes: number;
  studyCount: number;
  examCount: number;
  workCount: number;
  totalCount: number;
  totalXp: number;
}

export interface TrendChartPoint {
  dateKey: string;
  label: string;
  accuracyPct: number | null;
  cumulativeXp: number;
  dailyXp: number;
  examScorePct: number | null;
  sessions: number;
}

export interface EffortSummary {
  totalSessions: number;
  studySessions: number;
  examSessions: number;
  workSessions: number;
  totalDurationSec: number;
  totalItems: number;
  totalCorrect: number;
  avgAccuracyPct: number;
  examAvgPct: number;
  totalXp: number;
  activeDays: number;
}

export interface WeakPointItem {
  key: string;
  label: string;
  kind: 'subject' | 'lesson';
  totalQuestions: number;
  reviewCount: number;
  attempts: number;
  correctCount: number;
  accuracyPct: number;
  weaknessScore: number; // higher = needs more practice
  questionIds: string[];
}

export interface PraiseEvent {
  id: string;
  kind: 'medal' | 'levelup' | 'exam_win' | 'study_win' | 'encourage';
  title: string;
  subtitle: string;
  message: string;
  imageKey: 'trophy' | 'study' | 'exam' | 'lotus';
  sound: 'celebrate' | 'medal' | 'levelup' | 'applause';
  xpEarned?: number;
  medal?: MedalDefinition;
  newLevel?: number;
}

export const ACTIVITY_LOGS_STORAGE_KEY = 'smart_exam_pro_activity_logs_v1';
export const GAMIFICATION_STORAGE_KEY = 'smart_exam_pro_gamification_v1';
export const MAX_LOCAL_ACTIVITY_LOGS = 600;
export const MAX_CLOUD_MEDAL_IDS = 50;

export const DEFAULT_ACTIVITY_FILTER: ActivityFilterState = {
  preset: '30d',
  type: 'all',
  fromDate: '',
  toDate: '',
  fromTime: '',
  toTime: '',
  query: '',
};

export const EMPTY_GAMIFICATION_STATE: GamificationState = {
  totalXp: 0,
  studyXp: 0,
  examXp: 0,
  workXp: 0,
  unlockedMedalIds: [],
  medalUnlockedAt: {},
  streakDays: 0,
  longestStreak: 0,
  lastActiveDate: '',
  updatedAtMs: 0,
};

export const MOTIVATIONAL_QUOTES: {
  id: string;
  quote: string;
  author: string;
  imageKey: 'trophy' | 'study' | 'exam' | 'lotus';
  tag: string;
}[] = [
  {
    id: 'q1',
    quote: 'ការព្យាយាមរៀនតិចៗរៀងរាល់ថ្ងៃ បង្កើតបានជាជោគជ័យដ៏អស្ចារ្យនៅថ្ងៃប្រឡង!',
    author: 'ពាក្យលើកទឹកចិត្ត',
    imageKey: 'study',
    tag: 'ការសិក្សា',
  },
  {
    id: 'q2',
    quote: 'កំហុសថ្ងៃនេះ គឺជាគ្រូដ៏ល្អបំផុតដែលនាំអ្នកទៅរកពិន្ទុខ្ពស់នៅថ្ងៃស្អែក។',
    author: 'កម្លាំងចិត្ត',
    imageKey: 'lotus',
    tag: 'អត់ធ្មត់',
  },
  {
    id: 'q3',
    quote: 'ជឿជាក់លើសមត្ថភាពរបស់អ្នក! រាល់សំណួរដែលអ្នកហ្វឹកហាត់ គឺជាជំហានឆ្ពោះទៅកាន់ជ័យជម្នះ។',
    author: 'ស្មារតីជើងឯក',
    imageKey: 'exam',
    tag: 'ប្រឡង',
  },
  {
    id: 'q4',
    quote: 'ជ័យលាភីពិតប្រាកដមិនមែនកើតឡើងដោយចៃដន្យទេ តែកើតចេញពីវិន័យ និងការខិតខំប្រឹងប្រែង!',
    author: 'គោលដៅជោគជ័យ',
    imageKey: 'trophy',
    tag: 'មេដាយ',
  },
];

export const MEDAL_DEFINITIONS: MedalDefinition[] = [
  {
    id: 'first_step',
    title: 'ជំហានដំបូង',
    description: 'បញ្ចប់សកម្មភាពរៀន ប្រឡង ឬការងារដំបូង',
    praiseMessage: 'អបអរសាទរ! អ្នកបានចាប់ផ្ដើមដំណើរឆ្ពោះទៅរកភាពជោគជ័យហើយ!',
    tier: 'bronze',
    category: 'study',
    icon: 'compass',
    targetValue: 1,
    unitLabel: 'សកម្មភាព',
  },
  {
    id: 'mcq_learner_10',
    title: 'អ្នកហ្វឹកហាត់សកម្ម',
    description: 'ឆ្លើយសំណួរសរុបបាន ១០ សំណួរ',
    praiseMessage: 'ពូកែណាស់! ការហ្វឹកហាត់ជាប្រចាំជួយឱ្យអ្នកចងចាំមេរៀនបានកាន់តែច្បាស់!',
    tier: 'bronze',
    category: 'study',
    icon: 'book',
    targetValue: 10,
    unitLabel: 'សំណួរ',
  },
  {
    id: 'mcq_master_50',
    title: 'សិស្សពូកែពហុជ្រើសរើស',
    description: 'ឆ្លើយសំណួរសរុបបាន ៥០ សំណួរ',
    praiseMessage: 'អស្ចារ្យ! ការខិតខំប្រឹងប្រែងរបស់អ្នកពិតជាគួរឱ្យកោតសរសើរ!',
    tier: 'silver',
    category: 'study',
    icon: 'star',
    targetValue: 50,
    unitLabel: 'សំណួរ',
  },
  {
    id: 'exam_first',
    title: 'អ្នកក្លាហានប្រឡង',
    description: 'បញ្ចប់ការប្រឡងសាកល្បងលើកដំបូង',
    praiseMessage: 'ល្អណាស់! អ្នកបានហ៊ានសាកល្បងសមត្ថភាពរបស់អ្នកដោយជោគជ័យ!',
    tier: 'bronze',
    category: 'exam',
    icon: 'shield',
    targetValue: 1,
    unitLabel: 'លើក',
  },
  {
    id: 'exam_champ_80',
    title: 'ជើងឯកប្រឡង ៨០%+',
    description: 'ប្រឡងទទួលបានពិន្ទុ ៨០% ឡើងទៅ',
    praiseMessage: 'សូមអបអរសាទរ! ពិន្ទុប្រឡងរបស់អ្នកខ្ពស់គួរឱ្យមោទនៈ!',
    tier: 'gold',
    category: 'exam',
    icon: 'trophy',
    targetValue: 80,
    unitLabel: '%',
  },
  {
    id: 'exam_perfect',
    title: 'កំពូលពិន្ទុពេញ ១០០%',
    description: 'ប្រឡងទទួលបានពិន្ទុពេញ ១០០%',
    praiseMessage: 'អស្ចារ្យបំផុត! ពិន្ទុពេញ ១០០% បង្ហាញពីការត្រៀមខ្លួនយ៉ាងល្អឥតខ្ចោះ!',
    tier: 'diamond',
    category: 'exam',
    icon: 'crown',
    targetValue: 100,
    unitLabel: '%',
  },
  {
    id: 'exam_veteran_5',
    title: 'អ្នកប្រយុទ្ធវិញ្ញាសា',
    description: 'បញ្ចប់ការប្រឡងសាកល្បងចំនួន ៥ លើក',
    praiseMessage: 'ខ្លាំងណាស់! បទពិសោធន៍ប្រឡងទាំងនេះនឹងធ្វើឱ្យអ្នកស្ងប់ចិត្តពេលប្រឡងពិត!',
    tier: 'silver',
    category: 'exam',
    icon: 'target',
    targetValue: 5,
    unitLabel: 'លើក',
  },
  {
    id: 'pen_writer',
    title: 'អ្នកសរសេរឧស្សាហ៍',
    description: 'ហ្វឹកហាត់សរសេរលើក្ដារសរសេរបាន ៣ ដង',
    praiseMessage: 'សរសេរដៃបានល្អ! ការហ្វឹកហាត់សរសេរជួយពង្រឹងការយល់ដឹងបានជ្រៅជ្រះ!',
    tier: 'bronze',
    category: 'study',
    icon: 'pen',
    targetValue: 3,
    unitLabel: 'ដង',
  },
  {
    id: 'work_pro_3',
    title: 'អ្នកធ្វើការងារសកម្ម',
    description: 'រក្សាទុកឯកសារការងារទូទៅបាន ៣ ដង',
    praiseMessage: 'មានរបៀបរៀបរយ និងផលិតភាពខ្ពស់ណាស់!',
    tier: 'silver',
    category: 'work',
    icon: 'briefcase',
    targetValue: 3,
    unitLabel: 'ដង',
  },
  {
    id: 'streak_3',
    title: 'ភ្លើងខិតខំ ៣ ថ្ងៃជាប់',
    description: 'សិក្សា ឬធ្វើការងារជាប់គ្នា ៣ ថ្ងៃ',
    praiseMessage: 'អបអរសាទរ! វិន័យរៀនជាប់គ្នា ៣ ថ្ងៃជាកម្លាំងជំរុញដ៏អស្ចារ្យ!',
    tier: 'silver',
    category: 'streak',
    icon: 'flame',
    targetValue: 3,
    unitLabel: 'ថ្ងៃ',
  },
  {
    id: 'streak_7',
    title: 'ជើងឯកវិន័យ ៧ ថ្ងៃ',
    description: 'សិក្សា ឬធ្វើការងារជាប់គ្នា ៧ ថ្ងៃពេញ',
    praiseMessage: 'អស្ចារ្យណាស់! ១ សប្ដាហ៍ពេញដោយមិនខកខាន អ្នកពិតជាអ្នកឈ្នះ!',
    tier: 'gold',
    category: 'streak',
    icon: 'flame',
    targetValue: 7,
    unitLabel: 'ថ្ងៃ',
  },
  {
    id: 'level_5',
    title: 'តារាកម្រិត ៥',
    description: 'ឡើងដល់កម្រិតសរុប Level 5 ឡើងទៅ',
    praiseMessage: 'អបអរសាទរការឡើងកម្រិត! ភាពជំនាញរបស់អ្នកកំពុងកើនឡើងយ៉ាងឆាប់រហ័ស!',
    tier: 'gold',
    category: 'level',
    icon: 'zap',
    targetValue: 5,
    unitLabel: 'Lv',
  },
];

const OVERALL_RANK_TITLES: { minLevel: number; title: string }[] = [
  { minLevel: 1, title: 'អ្នកចាប់ផ្តើម' },
  { minLevel: 2, title: 'អ្នកសិក្សាសកម្ម' },
  { minLevel: 4, title: 'អ្នកហ្វឹកហាត់ពូកែ' },
  { minLevel: 6, title: 'អ្នកជំនាញវិញ្ញាសា' },
  { minLevel: 9, title: 'ជើងឯកប្រឡង' },
  { minLevel: 12, title: 'មហាគ្រូឆ្លាតវៃ' },
  { minLevel: 16, title: 'រឿងព្រេងសិក្សា' },
];

const STUDY_RANK_TITLES: { minLevel: number; title: string }[] = [
  { minLevel: 1, title: 'សិស្សថ្មី' },
  { minLevel: 3, title: 'អ្នកស្រាវជ្រាវ' },
  { minLevel: 5, title: 'សិស្សពូកែ' },
  { minLevel: 8, title: 'បញ្ញវន្ត' },
  { minLevel: 12, title: 'កំពូលអ្នកសិក្សា' },
];

const EXAM_RANK_TITLES: { minLevel: number; title: string }[] = [
  { minLevel: 1, title: 'អ្នកប្រឡងសាកល្បង' },
  { minLevel: 3, title: 'អ្នកប្រយុទ្ធវិញ្ញាសា' },
  { minLevel: 5, title: 'ម្ចាស់ពិន្ទុខ្ពស់' },
  { minLevel: 8, title: 'ជើងឯកប្រឡង' },
  { minLevel: 12, title: 'កំពូលជើងឯកជាតិ' },
];

function resolveRankTitle(
  level: number,
  table: { minLevel: number; title: string }[]
): string {
  let out = table[0].title;
  for (const row of table) {
    if (level >= row.minLevel) out = row.title;
  }
  return out;
}

/**
 * Progressive XP curve: level 1->2 needs 100 XP, level 2->3 needs 150 XP, etc.
 */
export function xpRequiredForLevelStep(level: number, baseStep = 100): number {
  const safeLv = Math.max(1, Math.floor(level));
  return baseStep + (safeLv - 1) * 50;
}

export function calculateLevelInfo(
  rawXp: number,
  track: 'overall' | 'study' | 'exam' = 'overall'
): LevelInfo {
  const xp = Math.max(0, Math.floor(Number.isFinite(rawXp) ? rawXp : 0));
  const baseStep = track === 'overall' ? 120 : 90;
  let level = 1;
  let remaining = xp;
  let stepCost = xpRequiredForLevelStep(level, baseStep);

  while (remaining >= stepCost && level < 99) {
    remaining -= stepCost;
    level += 1;
    stepCost = xpRequiredForLevelStep(level, baseStep);
  }

  const progressPct =
    level >= 99 ? 100 : Math.min(100, Math.round((remaining / Math.max(1, stepCost)) * 100));

  const titleTable =
    track === 'study'
      ? STUDY_RANK_TITLES
      : track === 'exam'
        ? EXAM_RANK_TITLES
        : OVERALL_RANK_TITLES;

  return {
    level,
    title: resolveRankTitle(level, titleTable),
    currentXp: xp,
    xpIntoLevel: remaining,
    xpNeededForNext: stepCost,
    progressPct,
  };
}

export function toLocalDateKey(timestampMs: number): string {
  const d = new Date(timestampMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function toLocalTimeHHMM(timestampMs: number): string {
  const d = new Date(timestampMs);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatShortKhmerDate(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}/${parts[1]}`;
}

export function formatKhmerDateTime(timestampMs: number): string {
  const d = new Date(timestampMs);
  const dateKey = `${String(d.getDate()).padStart(2, '0')}/${String(
    d.getMonth() + 1
  ).padStart(2, '0')}/${d.getFullYear()}`;
  const timeStr = toLocalTimeHHMM(timestampMs);
  return `${dateKey} · ${timeStr}`;
}

export function formatDurationKhmer(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  if (sec < 60) return `${sec} វិ.`;
  const mins = Math.floor(sec / 60);
  if (mins < 60) return `${mins} នាទី`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs} ម៉ោង ${remMins} នាទី` : `${hrs} ម៉ោង`;
}

export function computeStreakFromDateKeys(
  dateKeys: Iterable<string>,
  referenceTimestampMs: number = Date.now()
): { currentStreak: number; longestStreak: number; lastActiveDate: string } {
  const uniqueSorted = Array.from(new Set(Array.from(dateKeys).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k)))).sort();
  if (uniqueSorted.length === 0) {
    return { currentStreak: 0, longestStreak: 0, lastActiveDate: '' };
  }

  const dayToEpochDays = (k: string): number => {
    const [y, m, d] = k.split('-').map(Number);
    return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
  };

  let longest = 1;
  let run = 1;
  for (let i = 1; i < uniqueSorted.length; i++) {
    const diff = dayToEpochDays(uniqueSorted[i]) - dayToEpochDays(uniqueSorted[i - 1]);
    if (diff === 1) {
      run += 1;
      if (run > longest) longest = run;
    } else if (diff > 1) {
      run = 1;
    }
  }

  const todayKey = toLocalDateKey(referenceTimestampMs);
  const todayDay = dayToEpochDays(todayKey);
  const lastKey = uniqueSorted[uniqueSorted.length - 1];
  const lastDay = dayToEpochDays(lastKey);

  let current = 0;
  if (todayDay - lastDay <= 1) {
    current = 1;
    for (let i = uniqueSorted.length - 2; i >= 0; i--) {
      const diff = dayToEpochDays(uniqueSorted[i + 1]) - dayToEpochDays(uniqueSorted[i]);
      if (diff === 1) {
        current += 1;
      } else {
        break;
      }
    }
  }

  return { currentStreak: current, longestStreak: longest, lastActiveDate: lastKey };
}

export function calculateStudyXp(params: {
  source: ActivitySource;
  isCorrect: boolean;
}): number {
  if (params.source === 'mistake_review') return 12;
  if (params.source === 'pen_study') return params.isCorrect ? 16 : 7;
  return params.isCorrect ? 10 : 4;
}

export function calculateExamXp(params: {
  totalQuestions: number;
  correctCount: number;
  percentage: number;
}): number {
  const base = 40;
  const perQuestion = Math.min(60, Math.max(0, Math.floor(params.totalQuestions)) * 3);
  const correctBonus = Math.min(60, Math.max(0, Math.floor(params.correctCount)) * 5);
  const gradeBonus =
    params.percentage >= 100
      ? 60
      : params.percentage >= 80
        ? 35
        : params.percentage >= 60
          ? 15
          : 0;
  return base + perQuestion + correctBonus + gradeBonus;
}

export function calculateWorkXp(params: {
  pageCount: number;
  durationSec: number;
}): number {
  const base = 18;
  const pageBonus = Math.min(30, Math.max(1, Math.floor(params.pageCount)) * 4);
  const timeBonus = Math.min(30, Math.floor(Math.max(0, params.durationSec) / 120) * 5);
  return base + pageBonus + timeBonus;
}

export function calculateManualXp(type: ActivityType, durationSec: number): number {
  const mins = Math.max(1, Math.round(Math.max(60, durationSec) / 60));
  const rate = type === 'exam' ? 2 : type === 'study' ? 1.5 : 1;
  return Math.min(180, Math.max(10, Math.round(mins * rate)));
}

export function makeSafeActivityId(prefix = 'act'): string {
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'act';
  const rand = Math.random().toString(36).slice(2, 8);
  return `${safePrefix}_${Date.now()}_${rand}`;
}

export function sanitizeActivityLog(entry: ActivityLogEntry): ActivityLogEntry {
  const type: ActivityType =
    entry.type === 'exam' || entry.type === 'work' ? entry.type : 'study';
  const allowedSources: ActivitySource[] = [
    'mcq',
    'pen_study',
    'pen_general',
    'exam',
    'mistake_review',
    'manual',
  ];
  const source: ActivitySource = allowedSources.includes(entry.source)
    ? entry.source
    : type === 'exam'
      ? 'exam'
      : type === 'work'
        ? 'pen_general'
        : 'mcq';
  const id = String(entry.id || makeSafeActivityId(type))
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  const title = (String(entry.title || 'សកម្មភាព').trim() || 'សកម្មភាព').slice(0, 160);
  const subject = (String(entry.subject || 'ទូទៅ').trim() || 'ទូទៅ').slice(0, 100);
  const timestampMs = Math.max(0, Math.floor(Number(entry.timestampMs) || Date.now()));
  const durationSec = Math.max(0, Math.min(86400, Math.floor(Number(entry.durationSec) || 0)));
  const totalItems = Math.max(0, Math.min(5000, Math.floor(Number(entry.totalItems) || 0)));
  const correctItems = Math.max(
    0,
    Math.min(totalItems || 5000, Math.floor(Number(entry.correctItems) || 0))
  );
  const xpEarned = Math.max(0, Math.min(2000, Math.floor(Number(entry.xpEarned) || 0)));
  const notes = entry.notes ? String(entry.notes).trim().slice(0, 400) : undefined;
  return {
    id,
    type,
    source,
    title,
    subject,
    timestampMs,
    durationSec,
    totalItems,
    correctItems,
    xpEarned,
    ...(notes ? { notes } : {}),
  };
}

export function sanitizeGamificationState(raw: Partial<GamificationState> | null | undefined): GamificationState {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_GAMIFICATION_STATE };
  const unlockedMedalIds = Array.isArray(raw.unlockedMedalIds)
    ? Array.from(
        new Set(
          raw.unlockedMedalIds
            .map((id) => String(id).replace(/[^a-zA-Z0-9_-]/g, ''))
            .filter(Boolean)
        )
      ).slice(0, MAX_CLOUD_MEDAL_IDS)
    : [];
  const medalUnlockedAt: Record<string, number> = {};
  if (raw.medalUnlockedAt && typeof raw.medalUnlockedAt === 'object') {
    for (const [k, v] of Object.entries(raw.medalUnlockedAt)) {
      if (unlockedMedalIds.includes(k) && Number.isFinite(Number(v))) {
        medalUnlockedAt[k] = Math.max(0, Math.floor(Number(v)));
      }
    }
  }
  return {
    totalXp: Math.max(0, Math.floor(Number(raw.totalXp) || 0)),
    studyXp: Math.max(0, Math.floor(Number(raw.studyXp) || 0)),
    examXp: Math.max(0, Math.floor(Number(raw.examXp) || 0)),
    workXp: Math.max(0, Math.floor(Number(raw.workXp) || 0)),
    unlockedMedalIds,
    medalUnlockedAt,
    streakDays: Math.max(0, Math.floor(Number(raw.streakDays) || 0)),
    longestStreak: Math.max(0, Math.floor(Number(raw.longestStreak) || 0)),
    lastActiveDate:
      typeof raw.lastActiveDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.lastActiveDate)
        ? raw.lastActiveDate
        : '',
    updatedAtMs: Math.max(0, Math.floor(Number(raw.updatedAtMs) || 0)),
  };
}

export function recomputeGamificationFromLogs(
  logs: ActivityLogEntry[],
  previous: GamificationState = EMPTY_GAMIFICATION_STATE,
  nowMs: number = Date.now()
): { state: GamificationState; newlyUnlockedMedals: MedalDefinition[]; leveledUpTo: number | null } {
  let studyXp = 0;
  let examXp = 0;
  let workXp = 0;
  let totalItemsAnswered = 0;
  let examCount = 0;
  let bestExamPct = 0;
  let penStudySessions = 0;
  let workSessions = 0;
  const dateKeys = new Set<string>();

  for (const log of logs) {
    if (log.type === 'study') {
      studyXp += log.xpEarned;
      totalItemsAnswered += log.totalItems;
      if (log.source === 'pen_study') penStudySessions += 1;
    } else if (log.type === 'exam') {
      examXp += log.xpEarned;
      examCount += 1;
      totalItemsAnswered += log.totalItems;
      if (log.totalItems > 0) {
        const pct = Math.round((log.correctItems / log.totalItems) * 100);
        if (pct > bestExamPct) bestExamPct = pct;
      }
    } else if (log.type === 'work') {
      workXp += log.xpEarned;
      workSessions += 1;
    }
    dateKeys.add(toLocalDateKey(log.timestampMs));
  }

  const totalXp = studyXp + examXp + workXp;
  const prevLevel = calculateLevelInfo(previous.totalXp, 'overall').level;
  const nextLevel = calculateLevelInfo(totalXp, 'overall').level;
  const streak = computeStreakFromDateKeys(dateKeys, nowMs);

  const metricMap: Record<string, number> = {
    first_step: logs.length,
    mcq_learner_10: totalItemsAnswered,
    mcq_master_50: totalItemsAnswered,
    exam_first: examCount,
    exam_champ_80: bestExamPct,
    exam_perfect: bestExamPct,
    exam_veteran_5: examCount,
    pen_writer: penStudySessions,
    work_pro_3: workSessions,
    streak_3: Math.max(streak.currentStreak, streak.longestStreak),
    streak_7: Math.max(streak.currentStreak, streak.longestStreak),
    level_5: nextLevel,
  };

  const prevUnlockedSet = new Set(previous.unlockedMedalIds);
  const nextUnlockedIds = new Set(previous.unlockedMedalIds);
  const nextUnlockedAt: Record<string, number> = { ...previous.medalUnlockedAt };
  const newlyUnlockedMedals: MedalDefinition[] = [];

  for (const medal of MEDAL_DEFINITIONS) {
    const val = metricMap[medal.id] ?? 0;
    if (val >= medal.targetValue) {
      if (!prevUnlockedSet.has(medal.id)) {
        newlyUnlockedMedals.push(medal);
        nextUnlockedAt[medal.id] = nowMs;
      }
      nextUnlockedIds.add(medal.id);
    }
  }

  const nextState: GamificationState = {
    totalXp,
    studyXp,
    examXp,
    workXp,
    unlockedMedalIds: Array.from(nextUnlockedIds).slice(0, MAX_CLOUD_MEDAL_IDS),
    medalUnlockedAt: nextUnlockedAt,
    streakDays: streak.currentStreak,
    longestStreak: Math.max(previous.longestStreak, streak.longestStreak),
    lastActiveDate: streak.lastActiveDate,
    updatedAtMs: nowMs,
  };

  return {
    state: nextState,
    newlyUnlockedMedals,
    leveledUpTo: nextLevel > prevLevel && previous.totalXp > 0 ? nextLevel : null,
  };
}

export function buildMedalProgressList(
  logs: ActivityLogEntry[],
  gamification: GamificationState
): MedalProgressItem[] {
  let totalItemsAnswered = 0;
  let examCount = 0;
  let bestExamPct = 0;
  let penStudySessions = 0;
  let workSessions = 0;

  for (const log of logs) {
    if (log.type === 'study') {
      totalItemsAnswered += log.totalItems;
      if (log.source === 'pen_study') penStudySessions += 1;
    } else if (log.type === 'exam') {
      examCount += 1;
      totalItemsAnswered += log.totalItems;
      if (log.totalItems > 0) {
        const pct = Math.round((log.correctItems / log.totalItems) * 100);
        if (pct > bestExamPct) bestExamPct = pct;
      }
    } else if (log.type === 'work') {
      workSessions += 1;
    }
  }

  const overallLevel = calculateLevelInfo(gamification.totalXp, 'overall').level;
  const maxStreak = Math.max(gamification.streakDays, gamification.longestStreak);

  const metricMap: Record<string, number> = {
    first_step: logs.length,
    mcq_learner_10: totalItemsAnswered,
    mcq_master_50: totalItemsAnswered,
    exam_first: examCount,
    exam_champ_80: bestExamPct,
    exam_perfect: bestExamPct,
    exam_veteran_5: examCount,
    pen_writer: penStudySessions,
    work_pro_3: workSessions,
    streak_3: maxStreak,
    streak_7: maxStreak,
    level_5: overallLevel,
  };

  const unlockedSet = new Set(gamification.unlockedMedalIds);

  return MEDAL_DEFINITIONS.map((medal) => {
    const rawVal = metricMap[medal.id] ?? 0;
    const unlocked = unlockedSet.has(medal.id) || rawVal >= medal.targetValue;
    const progressPct = unlocked
      ? 100
      : Math.min(99, Math.round((rawVal / Math.max(1, medal.targetValue)) * 100));
    return {
      medal,
      unlocked,
      unlockedAtMs: gamification.medalUnlockedAt[medal.id],
      currentValue: Math.min(rawVal, medal.targetValue),
      progressPct,
    };
  });
}

export function filterActivityLogs(
  logs: ActivityLogEntry[],
  filter: ActivityFilterState,
  nowMs: number = Date.now()
): ActivityLogEntry[] {
  let effectiveFromDate = filter.fromDate;
  let effectiveToDate = filter.toDate;

  if (filter.preset === 'today') {
    const today = toLocalDateKey(nowMs);
    effectiveFromDate = today;
    effectiveToDate = today;
  } else if (filter.preset === '7d') {
    effectiveFromDate = toLocalDateKey(nowMs - 6 * 86_400_000);
    effectiveToDate = toLocalDateKey(nowMs);
  } else if (filter.preset === '30d') {
    effectiveFromDate = toLocalDateKey(nowMs - 29 * 86_400_000);
    effectiveToDate = toLocalDateKey(nowMs);
  } else if (filter.preset === 'all') {
    effectiveFromDate = '';
    effectiveToDate = '';
  }

  const queryNorm = filter.query.trim().toLowerCase();

  return logs
    .filter((log) => {
      if (filter.type !== 'all' && log.type !== filter.type) return false;
      const dateKey = toLocalDateKey(log.timestampMs);
      if (effectiveFromDate && dateKey < effectiveFromDate) return false;
      if (effectiveToDate && dateKey > effectiveToDate) return false;
      const timeStr = toLocalTimeHHMM(log.timestampMs);
      if (filter.fromTime && timeStr < filter.fromTime) return false;
      if (filter.toTime && timeStr > filter.toTime) return false;
      if (queryNorm) {
        const hay = `${log.title} ${log.subject} ${log.notes || ''}`.toLowerCase();
        if (!hay.includes(queryNorm)) return false;
      }
      return true;
    })
    .sort((a, b) => b.timestampMs - a.timestampMs);
}

export function buildEffortSummary(logs: ActivityLogEntry[]): EffortSummary {
  let studySessions = 0;
  let examSessions = 0;
  let workSessions = 0;
  let totalDurationSec = 0;
  let totalItems = 0;
  let totalCorrect = 0;
  let examItems = 0;
  let examCorrect = 0;
  let totalXp = 0;
  const activeDates = new Set<string>();

  for (const log of logs) {
    totalDurationSec += log.durationSec;
    totalXp += log.xpEarned;
    activeDates.add(toLocalDateKey(log.timestampMs));

    if (log.type === 'study') {
      studySessions += 1;
      totalItems += log.totalItems;
      totalCorrect += log.correctItems;
    } else if (log.type === 'exam') {
      examSessions += 1;
      totalItems += log.totalItems;
      totalCorrect += log.correctItems;
      examItems += log.totalItems;
      examCorrect += log.correctItems;
    } else {
      workSessions += 1;
    }
  }

  return {
    totalSessions: logs.length,
    studySessions,
    examSessions,
    workSessions,
    totalDurationSec,
    totalItems,
    totalCorrect,
    avgAccuracyPct: totalItems > 0 ? Math.round((totalCorrect / totalItems) * 100) : 0,
    examAvgPct: examItems > 0 ? Math.round((examCorrect / examItems) * 100) : 0,
    totalXp,
    activeDays: activeDates.size,
  };
}

export function buildDailyBarChartSeries(
  logs: ActivityLogEntry[],
  daysCount = 7,
  nowMs: number = Date.now()
): DailyChartPoint[] {
  const safeDays = Math.max(1, Math.min(31, daysCount));
  const map = new Map<string, DailyChartPoint>();

  for (let i = safeDays - 1; i >= 0; i--) {
    const dk = toLocalDateKey(nowMs - i * 86_400_000);
    map.set(dk, {
      dateKey: dk,
      label: formatShortKhmerDate(dk),
      studyMinutes: 0,
      examMinutes: 0,
      workMinutes: 0,
      totalMinutes: 0,
      studyCount: 0,
      examCount: 0,
      workCount: 0,
      totalCount: 0,
      totalXp: 0,
    });
  }

  for (const log of logs) {
    const dk = toLocalDateKey(log.timestampMs);
    const point = map.get(dk);
    if (!point) continue;
    const mins = Math.max(1, Math.round(log.durationSec / 60));
    point.totalCount += 1;
    point.totalXp += log.xpEarned;
    point.totalMinutes += mins;
    if (log.type === 'study') {
      point.studyCount += 1;
      point.studyMinutes += mins;
    } else if (log.type === 'exam') {
      point.examCount += 1;
      point.examMinutes += mins;
    } else {
      point.workCount += 1;
      point.workMinutes += mins;
    }
  }

  return Array.from(map.values());
}

export function buildProgressLineSeries(
  logs: ActivityLogEntry[],
  daysCount = 7,
  nowMs: number = Date.now()
): TrendChartPoint[] {
  const safeDays = Math.max(1, Math.min(31, daysCount));
  const accMap = new Map<
    string,
    {
      dateKey: string;
      items: number;
      correct: number;
      examItems: number;
      examCorrect: number;
      xp: number;
      sessions: number;
    }
  >();

  const startKey = toLocalDateKey(nowMs - (safeDays - 1) * 86_400_000);
  let priorXp = 0;
  for (const log of logs) {
    if (toLocalDateKey(log.timestampMs) < startKey) {
      priorXp += log.xpEarned;
    }
  }

  for (let i = safeDays - 1; i >= 0; i--) {
    const dk = toLocalDateKey(nowMs - i * 86_400_000);
    accMap.set(dk, {
      dateKey: dk,
      items: 0,
      correct: 0,
      examItems: 0,
      examCorrect: 0,
      xp: 0,
      sessions: 0,
    });
  }

  for (const log of logs) {
    const dk = toLocalDateKey(log.timestampMs);
    const bucket = accMap.get(dk);
    if (!bucket) continue;
    bucket.xp += log.xpEarned;
    bucket.sessions += 1;
    if (log.type === 'study' || log.type === 'exam') {
      bucket.items += log.totalItems;
      bucket.correct += log.correctItems;
    }
    if (log.type === 'exam') {
      bucket.examItems += log.totalItems;
      bucket.examCorrect += log.correctItems;
    }
  }

  let runningXp = priorXp;
  return Array.from(accMap.values()).map((b) => {
    runningXp += b.xp;
    return {
      dateKey: b.dateKey,
      label: formatShortKhmerDate(b.dateKey),
      accuracyPct: b.items > 0 ? Math.round((b.correct / b.items) * 100) : null,
      examScorePct: b.examItems > 0 ? Math.round((b.examCorrect / b.examItems) * 100) : null,
      dailyXp: b.xp,
      cumulativeXp: runningXp,
      sessions: b.sessions,
    };
  });
}

export function analyzeWeakPoints(questions: Question[]): WeakPointItem[] {
  const subjectBuckets = new Map<string, WeakPointItem>();
  const lessonBuckets = new Map<string, WeakPointItem>();

  for (const q of questions) {
    const hasActivity = q.attempts > 0 || q.status === 'review';
    const isWeak = q.status === 'review' || (q.attempts > 0 && q.correctCount / q.attempts < 0.75);
    if (!hasActivity && !isWeak) continue;

    const sKey = q.subject.trim() || 'ទូទៅ';
    const sBucket = subjectBuckets.get(sKey) || {
      key: `sub:${sKey}`,
      label: sKey,
      kind: 'subject' as const,
      totalQuestions: 0,
      reviewCount: 0,
      attempts: 0,
      correctCount: 0,
      accuracyPct: 0,
      weaknessScore: 0,
      questionIds: [],
    };
    sBucket.totalQuestions += 1;
    sBucket.attempts += q.attempts;
    sBucket.correctCount += q.correctCount;
    if (q.status === 'review') sBucket.reviewCount += 1;
    if (isWeak) sBucket.questionIds.push(q.id);
    subjectBuckets.set(sKey, sBucket);

    if (q.lesson && q.lesson.trim()) {
      const lKey = `${sKey}::${q.lesson.trim()}`;
      const lBucket = lessonBuckets.get(lKey) || {
        key: `les:${lKey}`,
        label: `${q.lesson.trim()} (${sKey})`,
        kind: 'lesson' as const,
        totalQuestions: 0,
        reviewCount: 0,
        attempts: 0,
        correctCount: 0,
        accuracyPct: 0,
        weaknessScore: 0,
        questionIds: [],
      };
      lBucket.totalQuestions += 1;
      lBucket.attempts += q.attempts;
      lBucket.correctCount += q.correctCount;
      if (q.status === 'review') lBucket.reviewCount += 1;
      if (isWeak) lBucket.questionIds.push(q.id);
      lessonBuckets.set(lKey, lBucket);
    }
  }

  const finalize = (bucket: WeakPointItem): WeakPointItem | null => {
    const accuracyPct =
      bucket.attempts > 0 ? Math.round((bucket.correctCount / bucket.attempts) * 100) : 0;
    const errorRate = 100 - accuracyPct;
    const weaknessScore = bucket.reviewCount * 35 + errorRate;
    if (bucket.reviewCount === 0 && accuracyPct >= 80) return null;
    return { ...bucket, accuracyPct, weaknessScore };
  };

  const results: WeakPointItem[] = [];
  for (const b of subjectBuckets.values()) {
    const f = finalize(b);
    if (f) results.push(f);
  }
  for (const b of lessonBuckets.values()) {
    const f = finalize(b);
    if (f && f.reviewCount > 0) results.push(f);
  }

  return results.sort((a, b) => b.weaknessScore - a.weaknessScore).slice(0, 8);
}

export function mergeActivityLogs(
  localLogs: ActivityLogEntry[],
  cloudLogs: ActivityLogEntry[]
): ActivityLogEntry[] {
  const map = new Map<string, ActivityLogEntry>();
  for (const l of cloudLogs) {
    const clean = sanitizeActivityLog(l);
    map.set(clean.id, clean);
  }
  for (const l of localLogs) {
    const clean = sanitizeActivityLog(l);
    if (!map.has(clean.id)) {
      map.set(clean.id, clean);
    }
  }
  return Array.from(map.values())
    .sort((a, b) => b.timestampMs - a.timestampMs)
    .slice(0, MAX_LOCAL_ACTIVITY_LOGS);
}

export function loadActivityLogs(): ActivityLogEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(ACTIVITY_LOGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => sanitizeActivityLog(item as ActivityLogEntry))
      .sort((a, b) => b.timestampMs - a.timestampMs)
      .slice(0, MAX_LOCAL_ACTIVITY_LOGS);
  } catch {
    return [];
  }
}

export function persistActivityLogs(logs: ActivityLogEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      ACTIVITY_LOGS_STORAGE_KEY,
      JSON.stringify(logs.slice(0, MAX_LOCAL_ACTIVITY_LOGS))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadGamificationState(): GamificationState {
  if (typeof window === 'undefined') return { ...EMPTY_GAMIFICATION_STATE };
  try {
    const raw = window.localStorage.getItem(GAMIFICATION_STORAGE_KEY);
    if (!raw) return { ...EMPTY_GAMIFICATION_STATE };
    return sanitizeGamificationState(JSON.parse(raw) as Partial<GamificationState>);
  } catch {
    return { ...EMPTY_GAMIFICATION_STATE };
  }
}

export function persistGamificationState(state: GamificationState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GAMIFICATION_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function pickDailyMotivation(dateMs: number = Date.now()) {
  const dayNum = Math.floor(dateMs / 86_400_000);
  return MOTIVATIONAL_QUOTES[dayNum % MOTIVATIONAL_QUOTES.length];
}
