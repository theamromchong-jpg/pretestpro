import type { Question, QuestionDifficulty, QuestionType } from '../types/exam';

export type CompetitionTrack = 'medals' | 'grades' | 'ranks' | 'trophies';
export type CompetitionScope = 'solo' | 'official';
export type CompetitionRoundId =
  | 'qualifying'
  | 'quarterfinal'
  | 'semifinal'
  | 'final';

export interface CompetitionRoundConfig {
  id: CompetitionRoundId;
  index: number;
  title: string;
  shortTitle: string;
  subtitle: string;
  difficultyFocus: 'easy' | 'medium' | 'medium-hard' | 'hard';
  questionCount: number;
  durationMinutes: number;
  passPercent: number;
  manualQuestionIds?: string[];
}

export interface CompetitionAwardThresholds {
  tier1: number; // Gold / Grade A / Rank 1 / Gold Trophy
  tier2: number; // Silver / Grade B / Rank 2 / Silver Trophy
  tier3: number; // Bronze / Grade C / Rank 3 / Bronze Trophy
  tier4?: number; // Rank 4 threshold (used for ranks track)
}

export interface CompetitionProgram {
  id: string;
  title: string;
  description?: string;
  track: CompetitionTrack;
  scope: CompetitionScope;
  subject: string; // 'all' or subject name
  gradeLevel: string; // 'all' or grade level string
  categoryId: string; // 'all' or category ID
  questionType: 'mixed' | QuestionType;
  shuffleOptions: boolean;
  rounds: CompetitionRoundConfig[];
  thresholds: CompetitionAwardThresholds;
  createdBy?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface RoundAttemptRecord {
  roundId: CompetitionRoundId;
  roundIndex: number;
  percentage: number;
  correctCount: number;
  totalQuestions: number;
  durationSec: number;
  passed: boolean;
  completedAtMs: number;
}

export interface CompetitionUserProgress {
  competitionId: string;
  unlockedRoundIndex: number; // 0..3
  completed: boolean;
  bestAttempts: Partial<Record<CompetitionRoundId, RoundAttemptRecord>>;
  latestAwardId?: string;
  updatedAtMs: number;
}

export interface CompetitionAwardRecord {
  id: string;
  uid: string;
  competitionId: string;
  competitionTitle: string;
  track: CompetitionTrack;
  awardTier: string; // e.g. 'gold', 'silver', 'bronze', 'honor', 'grade_a', 'rank_1'...
  awardLabel: string; // Khmer display label
  rankNumber?: number; // 1..5 for ranks track
  overallPercentage: number;
  roundScores: number[]; // length 4
  totalDurationSec: number;
  recipientName: string;
  certificateCode: string;
  awardedAtMs: number;
}

export interface CompetitionLeaderboardEntry {
  uid: string;
  competitionId: string;
  displayName: string;
  photoURL: string;
  highestRoundIndex: number; // 0..3
  finalScorePercent: number;
  totalDurationSec: number;
  awardTier: string;
  awardLabel: string;
  completed: boolean;
  updatedAtMs: number;
}

export interface CompetitionTrackMeta {
  id: CompetitionTrack;
  title: string;
  shortTitle: string;
  subtitle: string;
  awardsSummary: string;
  accentText: string;
  accentBg: string;
  accentBorder: string;
  buttonBg: string;
}

export const COMPETITION_TRACKS: Record<CompetitionTrack, CompetitionTrackMeta> = {
  medals: {
    id: 'medals',
    title: 'កម្មវិធីប្រឡងប្រជែងដណ្តើមមេដាយ',
    shortTitle: 'ដណ្តើមមេដាយ',
    subtitle: 'ប្រកួត ៤ វគ្គដើម្បីដណ្តើមមេដាយមាស ប្រាក់ សំរឹទ្ធ និងកិត្តិយស',
    awardsSummary: 'មាស · ប្រាក់ · សំរឹទ្ធ · កិត្តិយស',
    accentText: 'text-amber-700 dark:text-amber-300',
    accentBg: 'bg-amber-50 dark:bg-amber-950/35',
    accentBorder: 'border-amber-200 dark:border-amber-800/70',
    buttonBg: 'bg-amber-600 hover:bg-amber-700',
  },
  grades: {
    id: 'grades',
    title: 'កម្មវិធីប្រឡងប្រជែងនិទ្ទេស',
    shortTitle: 'និទ្ទេស A · B · C',
    subtitle: 'វាយតម្លៃសមត្ថភាពឆ្លងកាត់ ៤ វគ្គ ដើម្បីទទួលនិទ្ទេស A B ឬ C',
    awardsSummary: 'និទ្ទេស A · និទ្ទេស B · និទ្ទេស C',
    accentText: 'text-blue-700 dark:text-blue-300',
    accentBg: 'bg-blue-50 dark:bg-blue-950/35',
    accentBorder: 'border-blue-200 dark:border-blue-800/70',
    buttonBg: 'bg-blue-600 hover:bg-blue-700',
  },
  ranks: {
    id: 'ranks',
    title: 'កម្មវិធីប្រឡងប្រជែងបណ្ណសរសើរចំណាត់ថ្នាក់',
    shortTitle: 'បណ្ណសរសើរ ១–៥',
    subtitle: 'ប្រជែងយកបណ្ណសរសើរចំណាត់ថ្នាក់ លេខ ១ ដល់ លេខ ៥',
    awardsSummary: 'លេខ ១ · ២ · ៣ · ៤ · ៥',
    accentText: 'text-emerald-700 dark:text-emerald-300',
    accentBg: 'bg-emerald-50 dark:bg-emerald-950/35',
    accentBorder: 'border-emerald-200 dark:border-emerald-800/70',
    buttonBg: 'bg-emerald-600 hover:bg-emerald-700',
  },
  trophies: {
    id: 'trophies',
    title: 'កម្មវិធីប្រឡងប្រជែងជំនាញអ្នកសិក្សា (ពាន)',
    shortTitle: 'ពានជំនាញអ្នកសិក្សា',
    subtitle: 'បង្ហាញជំនាញកម្រិតខ្ពស់ដណ្តើមពានមាស ប្រាក់ សំរឹទ្ធ និងកិត្តិយស',
    awardsSummary: 'ពានមាស · ពានប្រាក់ · ពានសំរឹទ្ធ · ពានកិត្តិយស',
    accentText: 'text-indigo-700 dark:text-indigo-300',
    accentBg: 'bg-indigo-50 dark:bg-indigo-950/35',
    accentBorder: 'border-indigo-200 dark:border-indigo-800/70',
    buttonBg: 'bg-indigo-600 hover:bg-indigo-700',
  },
};

export const COMPETITION_TRACK_LIST: CompetitionTrackMeta[] = [
  COMPETITION_TRACKS.medals,
  COMPETITION_TRACKS.grades,
  COMPETITION_TRACKS.ranks,
  COMPETITION_TRACKS.trophies,
];

export const DIFFICULTY_LABELS: Record<QuestionDifficulty, string> = {
  easy: 'ងាយ',
  medium: 'មធ្យម',
  hard: 'ពិបាក',
};

export function getDefaultRounds(): CompetitionRoundConfig[] {
  return [
    {
      id: 'qualifying',
      index: 0,
      title: 'វគ្គជម្រុះ',
      shortTitle: 'ជម្រុះ',
      subtitle: 'កម្រិតស្រួល → មធ្យម',
      difficultyFocus: 'easy',
      questionCount: 5,
      durationMinutes: 8,
      passPercent: 50,
    },
    {
      id: 'quarterfinal',
      index: 1,
      title: 'វគ្គប្រាំបីនាក់ចុងក្រោយ',
      shortTitle: '៨ នាក់ចុងក្រោយ',
      subtitle: 'កម្រិតមធ្យម',
      difficultyFocus: 'medium',
      questionCount: 6,
      durationMinutes: 10,
      passPercent: 55,
    },
    {
      id: 'semifinal',
      index: 2,
      title: 'វគ្គពាក់កណ្តាលផ្តាច់ព្រ័ត្រ',
      shortTitle: 'ពាក់កណ្តាលផ្តាច់ព្រ័ត្រ',
      subtitle: 'កម្រិតមធ្យម → ពិបាក',
      difficultyFocus: 'medium-hard',
      questionCount: 8,
      durationMinutes: 14,
      passPercent: 60,
    },
    {
      id: 'final',
      index: 3,
      title: 'វគ្គផ្តាច់ព្រ័ត្រ',
      shortTitle: 'ផ្តាច់ព្រ័ត្រ',
      subtitle: 'កម្រិតពិបាកដណ្តើមរង្វាន់',
      difficultyFocus: 'hard',
      questionCount: 10,
      durationMinutes: 18,
      passPercent: 0,
    },
  ];
}

export function getDefaultThresholds(
  track: CompetitionTrack
): CompetitionAwardThresholds {
  if (track === 'grades') {
    return { tier1: 80, tier2: 65, tier3: 0 };
  }
  if (track === 'ranks') {
    return { tier1: 90, tier2: 80, tier3: 70, tier4: 60 };
  }
  return { tier1: 85, tier2: 70, tier3: 55 };
}

export function makeSafeCompetitionId(prefix = 'comp'): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '') || 'comp';
  const rand = Math.random().toString(36).slice(2, 8);
  return `${cleanPrefix}_${Date.now()}_${rand}`.slice(0, 120);
}

/**
 * Resolves a question's effective difficulty using a hybrid strategy:
 * 1. Explicit Admin manual override (`question.difficulty`) takes highest priority.
 * 2. Historical answer accuracy (`correctCount / attempts`) when attempted at least once.
 * 3. Deterministic structural fallback (essay / prompt complexity) when unattempted.
 */
export function resolveQuestionDifficulty(q: Question): {
  level: QuestionDifficulty;
  source: 'manual' | 'stats' | 'heuristic';
  score: number; // 0 (easiest) .. 100 (hardest)
} {
  if (q.difficulty === 'easy' || q.difficulty === 'medium' || q.difficulty === 'hard') {
    return {
      level: q.difficulty,
      source: 'manual',
      score: q.difficulty === 'easy' ? 20 : q.difficulty === 'medium' ? 55 : 90,
    };
  }

  const attempts = Math.max(0, Number(q.attempts) || 0);
  const correct = Math.max(0, Math.min(attempts, Number(q.correctCount) || 0));
  if (attempts > 0) {
    const accuracy = correct / attempts;
    const score = Math.round((1 - accuracy) * 100);
    if (accuracy >= 0.75) return { level: 'easy', source: 'stats', score };
    if (accuracy >= 0.4) return { level: 'medium', source: 'stats', score };
    return { level: 'hard', source: 'stats', score };
  }

  // Structural fallback when a question has never been answered yet
  const len = (q.question || '').trim().length;
  const explainLen = (q.explanation || '').trim().length;
  let score = q.type === 'essay' ? 68 : 32;
  if (len >= 120) score += 16;
  else if (len >= 65) score += 8;
  if (explainLen >= 180) score += 10;
  score = Math.max(10, Math.min(95, score));

  if (score < 42) return { level: 'easy', source: 'heuristic', score };
  if (score < 70) return { level: 'medium', source: 'heuristic', score };
  return { level: 'hard', source: 'heuristic', score };
}

export function getCandidateQuestionsForProgram(
  allQuestions: Question[],
  program: Pick<
    CompetitionProgram,
    'subject' | 'gradeLevel' | 'categoryId' | 'questionType'
  >
): Question[] {
  return allQuestions.filter((q) => {
    if (program.questionType !== 'mixed' && q.type !== program.questionType) {
      return false;
    }
    if (program.subject !== 'all' && q.subject !== program.subject) {
      return false;
    }
    if (
      program.gradeLevel !== 'all' &&
      (q.gradeLevel || '').trim() !== program.gradeLevel
    ) {
      return false;
    }
    if (program.categoryId !== 'all' && q.categoryId !== program.categoryId) {
      return false;
    }
    return true;
  });
}

function getTargetDifficultyOrder(
  focus: CompetitionRoundConfig['difficultyFocus']
): QuestionDifficulty[] {
  switch (focus) {
    case 'easy':
      return ['easy', 'medium', 'hard'];
    case 'medium':
      return ['medium', 'easy', 'hard'];
    case 'medium-hard':
      return ['medium', 'hard', 'easy'];
    case 'hard':
      return ['hard', 'medium', 'easy'];
  }
}

/**
 * Generates an ordered question list for a competition round.
 * Uses Admin manual selection when configured; otherwise auto-builds from
 * easiest → hardest matching the round's difficulty focus and avoiding repeats
 * from earlier rounds when the pool allows.
 */
export function buildRoundQuestions(
  allQuestions: Question[],
  program: CompetitionProgram,
  roundIndex: number
): Question[] {
  const safeIdx = Math.max(0, Math.min(3, roundIndex));
  const round = program.rounds[safeIdx] || getDefaultRounds()[safeIdx];
  const byId = new Map(allQuestions.map((q) => [q.id, q]));

  // Admin-specified manual question list takes priority
  if (Array.isArray(round.manualQuestionIds) && round.manualQuestionIds.length > 0) {
    const manualPicked = round.manualQuestionIds
      .map((id) => byId.get(id))
      .filter((q): q is Question => Boolean(q));
    if (manualPicked.length > 0) {
      return manualPicked;
    }
  }

  let pool = getCandidateQuestionsForProgram(allQuestions, program);
  if (pool.length === 0) {
    pool = [...allQuestions];
  }
  if (pool.length === 0) return [];

  const desiredCount = Math.max(1, Math.min(pool.length, round.questionCount || 5));

  // Pre-partition pool by resolved difficulty sorted by numeric hardness score
  const decorated = pool.map((q) => ({ q, meta: resolveQuestionDifficulty(q) }));
  const sortedAsc = [...decorated].sort((a, b) => {
    if (a.meta.score !== b.meta.score) return a.meta.score - b.meta.score;
    return a.q.id.localeCompare(b.q.id);
  });

  // Allocate disjoint slices across rounds 0..3 when pool is large enough
  const roundUsedIds = new Set<string>();
  const targetOrder = getTargetDifficultyOrder(round.difficultyFocus);

  // If pool is large, reserve earlier easy slices so final round gets harder items naturally
  if (safeIdx > 0 && pool.length >= desiredCount * 2) {
    const totalEarlierCount = program.rounds
      .slice(0, safeIdx)
      .reduce((acc, r) => acc + Math.max(1, r.questionCount || 5), 0);
    const maxReserve = Math.max(0, sortedAsc.length - desiredCount);
    const reserveCount = Math.min(maxReserve, totalEarlierCount);
    for (let i = 0; i < reserveCount; i += 1) {
      roundUsedIds.add(sortedAsc[i].q.id);
    }
  }

  const pickByDifficulty = (allowReserved: boolean): Question[] => {
    const chosen: Question[] = [];
    const chosenSet = new Set<string>();

    for (const diff of targetOrder) {
      const bucket = sortedAsc.filter(
        (d) =>
          d.meta.level === diff &&
          !chosenSet.has(d.q.id) &&
          (allowReserved || !roundUsedIds.has(d.q.id))
      );
      for (const item of bucket) {
        if (chosen.length >= desiredCount) break;
        chosen.push(item.q);
        chosenSet.add(item.q.id);
      }
      if (chosen.length >= desiredCount) break;
    }

    // Fill any remainder from remaining pool
    if (chosen.length < desiredCount) {
      for (const item of sortedAsc) {
        if (chosen.length >= desiredCount) break;
        if (chosenSet.has(item.q.id)) continue;
        chosen.push(item.q);
        chosenSet.add(item.q.id);
      }
    }

    return chosen;
  };

  const selected = pickByDifficulty(false);
  // Present within each round ordered smoothly from easier to harder
  return selected.sort(
    (a, b) => resolveQuestionDifficulty(a).score - resolveQuestionDifficulty(b).score
  );
}

export function buildCertificateCode(
  competitionId: string,
  awardedAtMs: number
): string {
  const date = new Date(awardedAtMs);
  const y = String(date.getFullYear()).slice(-2);
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  let hash = 0;
  const seed = `${competitionId}_${awardedAtMs}`;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const suffix = hash.toString(36).toUpperCase().padStart(5, '0').slice(-5);
  return `SEP-${y}${m}${d}-${suffix}`;
}

export function evaluateCompetitionAward(params: {
  track: CompetitionTrack;
  overallPercentage: number;
  thresholds: CompetitionAwardThresholds;
  explicitRankNumber?: number; // For official leaderboard placement
}): {
  awardTier: string;
  awardLabel: string;
  rankNumber?: number;
} {
  const pct = Math.max(0, Math.min(100, Math.round(params.overallPercentage)));
  const t1 = params.thresholds.tier1;
  const t2 = params.thresholds.tier2;
  const t3 = params.thresholds.tier3;
  const t4 = params.thresholds.tier4 ?? 60;

  switch (params.track) {
    case 'medals': {
      if (pct >= t1) return { awardTier: 'gold', awardLabel: 'មេដាយមាស' };
      if (pct >= t2) return { awardTier: 'silver', awardLabel: 'មេដាយប្រាក់' };
      if (pct >= t3) return { awardTier: 'bronze', awardLabel: 'មេដាយសំរឹទ្ធ' };
      return { awardTier: 'honor', awardLabel: 'មេដាយកិត្តិយស' };
    }
    case 'grades': {
      if (pct >= t1) return { awardTier: 'grade_a', awardLabel: 'និទ្ទេស A' };
      if (pct >= t2) return { awardTier: 'grade_b', awardLabel: 'និទ្ទេស B' };
      return { awardTier: 'grade_c', awardLabel: 'និទ្ទេស C' };
    }
    case 'ranks': {
      const rank =
        params.explicitRankNumber &&
        params.explicitRankNumber >= 1 &&
        params.explicitRankNumber <= 5
          ? params.explicitRankNumber
          : pct >= t1
            ? 1
            : pct >= t2
              ? 2
              : pct >= t3
                ? 3
                : pct >= t4
                  ? 4
                  : 5;
      const khDigits = ['១', '២', '៣', '៤', '៥'];
      return {
        awardTier: `rank_${rank}`,
        awardLabel: `បណ្ណសរសើរ លេខ ${khDigits[rank - 1]}`,
        rankNumber: rank,
      };
    }
    case 'trophies': {
      if (pct >= t1) return { awardTier: 'trophy_gold', awardLabel: 'ពានមាស' };
      if (pct >= t2) return { awardTier: 'trophy_silver', awardLabel: 'ពានប្រាក់' };
      if (pct >= t3) return { awardTier: 'trophy_bronze', awardLabel: 'ពានសំរឹទ្ធ' };
      return { awardTier: 'trophy_honor', awardLabel: 'ពានកិត្តិយស' };
    }
  }
}

export function getAwardToneClasses(awardTier: string): {
  bg: string;
  border: string;
  text: string;
  accentHex: string;
  secondaryHex: string;
} {
  if (
    awardTier === 'gold' ||
    awardTier === 'trophy_gold' ||
    awardTier === 'rank_1' ||
    awardTier === 'grade_a'
  ) {
    return {
      bg: 'bg-amber-50 dark:bg-amber-950/40',
      border: 'border-amber-300 dark:border-amber-700',
      text: 'text-amber-800 dark:text-amber-200',
      accentHex: '#B45309',
      secondaryHex: '#F59E0B',
    };
  }
  if (
    awardTier === 'silver' ||
    awardTier === 'trophy_silver' ||
    awardTier === 'rank_2' ||
    awardTier === 'grade_b'
  ) {
    return {
      bg: 'bg-slate-100 dark:bg-slate-800',
      border: 'border-slate-300 dark:border-slate-600',
      text: 'text-slate-700 dark:text-slate-200',
      accentHex: '#475569',
      secondaryHex: '#94A3B8',
    };
  }
  if (
    awardTier === 'bronze' ||
    awardTier === 'trophy_bronze' ||
    awardTier === 'rank_3'
  ) {
    return {
      bg: 'bg-orange-50 dark:bg-orange-950/40',
      border: 'border-orange-300 dark:border-orange-700',
      text: 'text-orange-800 dark:text-orange-200',
      accentHex: '#9A3412',
      secondaryHex: '#EA580C',
    };
  }
  return {
    bg: 'bg-blue-50 dark:bg-blue-950/40',
    border: 'border-blue-300 dark:border-blue-700',
    text: 'text-blue-800 dark:text-blue-200',
    accentHex: '#1D4ED8',
    secondaryHex: '#3B82F6',
  };
}

export function sortCompetitionEntries(
  entries: CompetitionLeaderboardEntry[]
): CompetitionLeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? -1 : 1;
    if (a.highestRoundIndex !== b.highestRoundIndex) {
      return b.highestRoundIndex - a.highestRoundIndex;
    }
    if (a.finalScorePercent !== b.finalScorePercent) {
      return b.finalScorePercent - a.finalScorePercent;
    }
    if (a.totalDurationSec !== b.totalDurationSec) {
      return a.totalDurationSec - b.totalDurationSec;
    }
    return a.updatedAtMs - b.updatedAtMs;
  });
}

export function sanitizeCompetitionProgram(
  input: Partial<CompetitionProgram> & { title?: string; track?: CompetitionTrack }
): CompetitionProgram {
  const now = Date.now();
  const track: CompetitionTrack =
    input.track === 'grades' ||
    input.track === 'ranks' ||
    input.track === 'trophies' ||
    input.track === 'medals'
      ? input.track
      : 'medals';
  const defaultRounds = getDefaultRounds();
  const rounds = defaultRounds.map((def, idx) => {
    const src = Array.isArray(input.rounds) ? input.rounds[idx] : undefined;
    const manualIds = Array.isArray(src?.manualQuestionIds)
      ? src.manualQuestionIds
          .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
          .slice(0, 50)
      : undefined;
    return {
      ...def,
      questionCount: Math.max(1, Math.min(50, Math.round(Number(src?.questionCount) || def.questionCount))),
      durationMinutes: Math.max(1, Math.min(180, Math.round(Number(src?.durationMinutes) || def.durationMinutes))),
      passPercent:
        idx === 3
          ? 0
          : Math.max(0, Math.min(100, Math.round(src?.passPercent ?? def.passPercent))),
      ...(manualIds && manualIds.length > 0 ? { manualQuestionIds: manualIds } : {}),
    };
  });

  const defThresholds = getDefaultThresholds(track);
  const rawTh = input.thresholds || defThresholds;
  const thresholds: CompetitionAwardThresholds = {
    tier1: Math.max(0, Math.min(100, Math.round(Number(rawTh.tier1 ?? defThresholds.tier1)))),
    tier2: Math.max(0, Math.min(100, Math.round(Number(rawTh.tier2 ?? defThresholds.tier2)))),
    tier3: Math.max(0, Math.min(100, Math.round(Number(rawTh.tier3 ?? defThresholds.tier3)))),
    ...(track === 'ranks'
      ? {
          tier4: Math.max(
            0,
            Math.min(100, Math.round(Number(rawTh.tier4 ?? defThresholds.tier4 ?? 60)))
          ),
        }
      : {}),
  };

  const safeId =
    typeof input.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(input.id)
      ? input.id
      : makeSafeCompetitionId(input.scope === 'official' ? 'comp_off' : 'comp_solo');

  return {
    id: safeId,
    title:
      (input.title || '').trim().slice(0, 140) || COMPETITION_TRACKS[track].title,
    description: (input.description || '').trim().slice(0, 400) || undefined,
    track,
    scope: input.scope === 'official' ? 'official' : 'solo',
    subject: (input.subject || 'all').trim().slice(0, 100) || 'all',
    gradeLevel: (input.gradeLevel || 'all').trim().slice(0, 80) || 'all',
    categoryId: (input.categoryId || 'all').trim().slice(0, 128) || 'all',
    questionType:
      input.questionType === 'mcq' || input.questionType === 'essay'
        ? input.questionType
        : 'mixed',
    shuffleOptions: input.shuffleOptions !== false,
    rounds,
    thresholds,
    ...(input.createdBy ? { createdBy: input.createdBy.slice(0, 128) } : {}),
    createdAtMs: Math.max(0, Math.floor(Number(input.createdAtMs) || now)),
    updatedAtMs: Math.max(0, Math.floor(Number(input.updatedAtMs) || now)),
  };
}

export function sanitizeCompetitionAward(
  input: Partial<CompetitionAwardRecord>
): CompetitionAwardRecord {
  const now = Date.now();
  const track: CompetitionTrack =
    input.track === 'grades' ||
    input.track === 'ranks' ||
    input.track === 'trophies' ||
    input.track === 'medals'
      ? input.track
      : 'medals';
  const safeId =
    typeof input.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(input.id)
      ? input.id
      : makeSafeCompetitionId('award');
  const roundScores = Array.isArray(input.roundScores)
    ? input.roundScores
        .slice(0, 4)
        .map((s) => Math.max(0, Math.min(100, Math.round(Number(s) || 0))))
    : [0, 0, 0, 0];
  while (roundScores.length < 4) roundScores.push(0);

  return {
    id: safeId,
    uid: (input.uid || 'local').trim().slice(0, 128) || 'local',
    competitionId: (input.competitionId || 'solo').trim().slice(0, 128) || 'solo',
    competitionTitle:
      (input.competitionTitle || COMPETITION_TRACKS[track].title)
        .trim()
        .slice(0, 140),
    track,
    awardTier: (input.awardTier || 'honor').trim().slice(0, 40) || 'honor',
    awardLabel: (input.awardLabel || 'កិត្តិយស').trim().slice(0, 80) || 'កិត្តិយស',
    ...(typeof input.rankNumber === 'number' &&
    input.rankNumber >= 1 &&
    input.rankNumber <= 5
      ? { rankNumber: Math.round(input.rankNumber) }
      : {}),
    overallPercentage: Math.max(
      0,
      Math.min(100, Math.round(Number(input.overallPercentage) || 0))
    ),
    roundScores,
    totalDurationSec: Math.max(
      0,
      Math.min(86400, Math.round(Number(input.totalDurationSec) || 0))
    ),
    recipientName: (input.recipientName || 'អ្នកសិក្សាឆ្នើម').trim().slice(0, 120),
    certificateCode:
      (input.certificateCode || buildCertificateCode(safeId, now))
        .trim()
        .slice(0, 40),
    awardedAtMs: Math.max(0, Math.floor(Number(input.awardedAtMs) || now)),
  };
}

export function mergeCompetitionAwards(
  localAwards: CompetitionAwardRecord[],
  cloudAwards: CompetitionAwardRecord[]
): CompetitionAwardRecord[] {
  const byId = new Map<string, CompetitionAwardRecord>();
  for (const a of localAwards) {
    byId.set(a.id, sanitizeCompetitionAward(a));
  }
  for (const a of cloudAwards) {
    const clean = sanitizeCompetitionAward(a);
    const existing = byId.get(clean.id);
    if (!existing || clean.awardedAtMs >= existing.awardedAtMs) {
      byId.set(clean.id, clean);
    }
  }
  return Array.from(byId.values()).sort((a, b) => b.awardedAtMs - a.awardedAtMs);
}

// LocalStorage persistence keys
const SOLO_PROGRAMS_KEY = 'smart_exam_comp_solo_programs_v1';
const COMP_PROGRESS_KEY = 'smart_exam_comp_progress_v1';
const COMP_AWARDS_KEY = 'smart_exam_comp_awards_v1';

export function loadLocalSoloCompetitions(): CompetitionProgram[] {
  try {
    const raw = localStorage.getItem(SOLO_PROGRAMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((p) => sanitizeCompetitionProgram({ ...p, scope: 'solo' }))
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch {
    return [];
  }
}

export function saveLocalSoloCompetitions(programs: CompetitionProgram[]): void {
  try {
    localStorage.setItem(SOLO_PROGRAMS_KEY, JSON.stringify(programs.slice(0, 100)));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalCompetitionProgressMap(): Record<
  string,
  CompetitionUserProgress
> {
  try {
    const raw = localStorage.getItem(COMP_PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Record<string, CompetitionUserProgress>;
  } catch {
    return {};
  }
}

export function saveLocalCompetitionProgressMap(
  map: Record<string, CompetitionUserProgress>
): void {
  try {
    localStorage.setItem(COMP_PROGRESS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalCompetitionAwards(): CompetitionAwardRecord[] {
  try {
    const raw = localStorage.getItem(COMP_AWARDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((a) => sanitizeCompetitionAward(a))
      .sort((a, b) => b.awardedAtMs - a.awardedAtMs);
  } catch {
    return [];
  }
}

export function saveLocalCompetitionAwards(awards: CompetitionAwardRecord[]): void {
  try {
    localStorage.setItem(COMP_AWARDS_KEY, JSON.stringify(awards.slice(0, 200)));
  } catch {
    // Ignore storage quota errors
  }
}
