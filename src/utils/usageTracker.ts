import { formatShortKhmerDate, toLocalDateKey } from './activityTracker';

export type UsageSectionId =
  | 'dashboard'
  | 'mcq'
  | 'pen_study'
  | 'pen_general'
  | 'exam'
  | 'mistakes'
  | 'progress'
  | 'bank';

export interface UsageSectionMeta {
  id: UsageSectionId;
  label: string;
  shortLabel: string;
  description: string;
  colorClass: string;
  barBgClass: string;
  dotColor: string;
}

export interface UsageLogEntry {
  id: string;
  section: UsageSectionId;
  startedAtMs: number;
  endedAtMs: number;
  durationSec: number;
}

export interface UsageFilterState {
  preset: 'today' | '7d' | '30d' | 'all' | 'custom';
  section: 'all' | UsageSectionId;
  fromDate: string;
  toDate: string;
  fromTime: string;
  toTime: string;
}

export interface UsageSummary {
  totalDurationSec: number;
  totalVisits: number;
  avgSessionSec: number;
  todayDurationSec: number;
  mostUsedSection: UsageSectionMeta | null;
  mostUsedSectionSec: number;
  activeDays: number;
}

export interface UsageSectionBreakdownItem {
  meta: UsageSectionMeta;
  totalSec: number;
  visits: number;
  avgSec: number;
  sharePct: number;
}

export interface DailyUsagePoint {
  dateKey: string;
  label: string;
  minutes: number;
  durationSec: number;
  visits: number;
}

export const USAGE_LOGS_STORAGE_KEY = 'smart_exam_pro_usage_logs_v1';
export const MAX_LOCAL_USAGE_LOGS = 500;
export const MIN_USAGE_SESSION_SEC = 1;

export const USAGE_SECTIONS: UsageSectionMeta[] = [
  {
    id: 'dashboard',
    label: 'ទំព័រដើម',
    shortLabel: 'ដើម',
    description: 'ទិដ្ឋភាពទូទៅ និងសង្ខេបវឌ្ឍនភាព',
    colorClass: 'text-slate-700 dark:text-slate-200',
    barBgClass: 'bg-slate-500',
    dotColor: '#64748b',
  },
  {
    id: 'mcq',
    label: 'ពហុជ្រើសរើស (MCQ)',
    shortLabel: 'MCQ',
    description: 'ហ្វឹកហាត់សំណួរជ្រើសរើសចម្លើយ',
    colorClass: 'text-blue-600 dark:text-blue-400',
    barBgClass: 'bg-blue-600',
    dotColor: '#2563eb',
  },
  {
    id: 'pen_study',
    label: 'សរសេរហ្វឹកហាត់',
    shortLabel: 'សរសេររៀន',
    description: 'ហ្វឹកហាត់ដោះស្រាយលំហាត់ដោយប៊ិក',
    colorClass: 'text-indigo-600 dark:text-indigo-400',
    barBgClass: 'bg-indigo-500',
    dotColor: '#6366f1',
  },
  {
    id: 'pen_general',
    label: 'ការងារទូទៅ (សរសេរ)',
    shortLabel: 'ការងារទូទៅ',
    description: 'កំណត់ត្រា ស្លាយ និងគំនូរទូទៅ',
    colorClass: 'text-emerald-600 dark:text-emerald-400',
    barBgClass: 'bg-emerald-500',
    dotColor: '#10b981',
  },
  {
    id: 'exam',
    label: 'ប្រឡងកំណត់ម៉ោង',
    shortLabel: 'ប្រឡង',
    description: 'ការប្រឡងសាកល្បងតាមពេលវេលា',
    colorClass: 'text-amber-600 dark:text-amber-400',
    barBgClass: 'bg-amber-500',
    dotColor: '#f59e0b',
  },
  {
    id: 'mistakes',
    label: 'រំលឹកសំណួរខុស',
    shortLabel: 'រំលឹក',
    description: 'ពិនិត្យ និងដោះស្រាយកំហុសឡើងវិញ',
    colorClass: 'text-rose-600 dark:text-rose-400',
    barBgClass: 'bg-rose-500',
    dotColor: '#f43f5e',
  },
  {
    id: 'progress',
    label: 'ប្រវត្តិ & មេដាយ',
    shortLabel: 'ប្រវត្តិ',
    description: 'វិភាគក្រាប មេដាយ និងការប្រើប្រាស់',
    colorClass: 'text-violet-600 dark:text-violet-400',
    barBgClass: 'bg-violet-500',
    dotColor: '#8b5cf6',
  },
  {
    id: 'bank',
    label: 'ឃ្លាំងសំណួរ & AI',
    shortLabel: 'ឃ្លាំង',
    description: 'គ្រប់គ្រង និងបញ្ចូលសំណួរថ្មីៗ',
    colorClass: 'text-cyan-600 dark:text-cyan-400',
    barBgClass: 'bg-cyan-500',
    dotColor: '#06b6d4',
  },
];

export const USAGE_SECTION_MAP: Record<UsageSectionId, UsageSectionMeta> = USAGE_SECTIONS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<UsageSectionId, UsageSectionMeta>
);

export const ALLOWED_USAGE_SECTIONS: UsageSectionId[] = USAGE_SECTIONS.map((s) => s.id);

export const DEFAULT_USAGE_FILTER: UsageFilterState = {
  preset: '30d',
  section: 'all',
  fromDate: '',
  toDate: '',
  fromTime: '',
  toTime: '',
};

export function makeSafeUsageId(section: UsageSectionId = 'dashboard'): string {
  const safePrefix = section.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 14) || 'use';
  const rand = Math.random().toString(36).slice(2, 8);
  return `use_${safePrefix}_${Date.now()}_${rand}`.slice(0, 128);
}

export function sanitizeUsageLog(entry: Partial<UsageLogEntry>): UsageLogEntry {
  const section: UsageSectionId =
    entry.section && ALLOWED_USAGE_SECTIONS.includes(entry.section)
      ? entry.section
      : 'dashboard';
  const rawStart = Number(entry.startedAtMs);
  const rawEnd = Number(entry.endedAtMs);
  const now = Date.now();
  const startedAtMs = Number.isFinite(rawStart) && rawStart > 0 ? Math.floor(rawStart) : now;
  const endedAtMs =
    Number.isFinite(rawEnd) && rawEnd >= startedAtMs ? Math.floor(rawEnd) : startedAtMs;
  const computedSec = Math.round((endedAtMs - startedAtMs) / 1000);
  const rawDur = Number(entry.durationSec);
  const durationSec = Math.max(
    0,
    Math.min(
      86400,
      Math.floor(Number.isFinite(rawDur) && rawDur >= 0 ? rawDur : computedSec)
    )
  );
  const id = String(entry.id || makeSafeUsageId(section))
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);

  return {
    id: id || makeSafeUsageId(section),
    section,
    startedAtMs,
    endedAtMs: Math.max(startedAtMs, endedAtMs),
    durationSec,
  };
}

function parseTimeToMinutes(hhmm: string): number | null {
  if (!/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [hh, mm] = hhmm.split(':').map(Number);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

export function filterUsageLogs(
  logs: UsageLogEntry[],
  filter: UsageFilterState,
  referenceNowMs: number = Date.now()
): UsageLogEntry[] {
  const todayStart = new Date(referenceNowMs);
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(referenceNowMs);
  todayEnd.setHours(23, 59, 59, 999);

  let minDateMs = -Infinity;
  let maxDateMs = Infinity;

  if (filter.preset === 'today') {
    minDateMs = todayStart.getTime();
    maxDateMs = todayEnd.getTime();
  } else if (filter.preset === '7d') {
    minDateMs = todayStart.getTime() - 6 * 86_400_000;
    maxDateMs = todayEnd.getTime();
  } else if (filter.preset === '30d') {
    minDateMs = todayStart.getTime() - 29 * 86_400_000;
    maxDateMs = todayEnd.getTime();
  } else if (filter.preset === 'custom') {
    if (filter.fromDate && /^\d{4}-\d{2}-\d{2}$/.test(filter.fromDate)) {
      const [y, m, d] = filter.fromDate.split('-').map(Number);
      minDateMs = new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
    }
    if (filter.toDate && /^\d{4}-\d{2}-\d{2}$/.test(filter.toDate)) {
      const [y, m, d] = filter.toDate.split('-').map(Number);
      maxDateMs = new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
    }
  }

  const fromMin = parseTimeToMinutes(filter.fromTime);
  const toMin = parseTimeToMinutes(filter.toTime);

  return logs.filter((log) => {
    if (filter.section !== 'all' && log.section !== filter.section) return false;
    if (log.startedAtMs < minDateMs || log.startedAtMs > maxDateMs) return false;
    if (fromMin !== null || toMin !== null) {
      const d = new Date(log.startedAtMs);
      const mins = d.getHours() * 60 + d.getMinutes();
      if (fromMin !== null && mins < fromMin) return false;
      if (toMin !== null && mins > toMin) return false;
    }
    return true;
  });
}

export function buildUsageSummary(
  logs: UsageLogEntry[],
  referenceNowMs: number = Date.now()
): UsageSummary {
  const todayKey = toLocalDateKey(referenceNowMs);
  let totalDurationSec = 0;
  let todayDurationSec = 0;
  const secBySection = new Map<UsageSectionId, number>();
  const visitsBySection = new Map<UsageSectionId, number>();
  const activeDayKeys = new Set<string>();

  for (const log of logs) {
    totalDurationSec += log.durationSec;
    secBySection.set(log.section, (secBySection.get(log.section) || 0) + log.durationSec);
    visitsBySection.set(log.section, (visitsBySection.get(log.section) || 0) + 1);
    const dk = toLocalDateKey(log.startedAtMs);
    activeDayKeys.add(dk);
    if (dk === todayKey) {
      todayDurationSec += log.durationSec;
    }
  }

  let bestSection: UsageSectionMeta | null = null;
  let bestSec = -1;
  let bestVisits = -1;
  for (const meta of USAGE_SECTIONS) {
    const sec = secBySection.get(meta.id) || 0;
    const vis = visitsBySection.get(meta.id) || 0;
    if (vis === 0) continue;
    if (sec > bestSec || (sec === bestSec && vis > bestVisits)) {
      bestSection = meta;
      bestSec = sec;
      bestVisits = vis;
    }
  }

  const totalVisits = logs.length;
  return {
    totalDurationSec,
    totalVisits,
    avgSessionSec: totalVisits > 0 ? Math.round(totalDurationSec / totalVisits) : 0,
    todayDurationSec,
    mostUsedSection: bestSection,
    mostUsedSectionSec: bestSec > 0 ? bestSec : 0,
    activeDays: activeDayKeys.size,
  };
}

export function buildSectionBreakdown(
  logs: UsageLogEntry[]
): UsageSectionBreakdownItem[] {
  const bucket = new Map<UsageSectionId, { totalSec: number; visits: number }>();
  let grandTotalSec = 0;

  for (const log of logs) {
    const prev = bucket.get(log.section) || { totalSec: 0, visits: 0 };
    prev.totalSec += log.durationSec;
    prev.visits += 1;
    bucket.set(log.section, prev);
    grandTotalSec += log.durationSec;
  }

  return USAGE_SECTIONS.map((meta) => {
    const data = bucket.get(meta.id) || { totalSec: 0, visits: 0 };
    const sharePct =
      grandTotalSec > 0 ? Math.round((data.totalSec / grandTotalSec) * 100) : 0;
    const avgSec = data.visits > 0 ? Math.round(data.totalSec / data.visits) : 0;
    return {
      meta,
      totalSec: data.totalSec,
      visits: data.visits,
      avgSec,
      sharePct,
    };
  }).sort((a, b) => b.totalSec - a.totalSec || b.visits - a.visits);
}

export function buildDailyUsageSeries(
  logs: UsageLogEntry[],
  days = 14,
  referenceNowMs: number = Date.now()
): DailyUsagePoint[] {
  const safeDays = Math.max(1, Math.min(90, Math.floor(days)));
  const dayStart = new Date(referenceNowMs);
  dayStart.setHours(0, 0, 0, 0);

  const buckets = new Map<string, DailyUsagePoint>();
  const orderedKeys: string[] = [];

  for (let i = safeDays - 1; i >= 0; i--) {
    const ts = dayStart.getTime() - i * 86_400_000;
    const key = toLocalDateKey(ts);
    orderedKeys.push(key);
    buckets.set(key, {
      dateKey: key,
      label: formatShortKhmerDate(key),
      minutes: 0,
      durationSec: 0,
      visits: 0,
    });
  }

  for (const log of logs) {
    const key = toLocalDateKey(log.startedAtMs);
    const pt = buckets.get(key);
    if (!pt) continue;
    pt.durationSec += log.durationSec;
    pt.visits += 1;
  }

  return orderedKeys.map((key) => {
    const pt = buckets.get(key)!;
    return {
      ...pt,
      minutes: Math.round((pt.durationSec / 60) * 10) / 10,
    };
  });
}

export function mergeUsageLogs(
  localLogs: UsageLogEntry[],
  cloudLogs: UsageLogEntry[]
): UsageLogEntry[] {
  const map = new Map<string, UsageLogEntry>();
  for (const item of cloudLogs) {
    const clean = sanitizeUsageLog(item);
    map.set(clean.id, clean);
  }
  for (const item of localLogs) {
    const clean = sanitizeUsageLog(item);
    const existing = map.get(clean.id);
    if (!existing || clean.durationSec > existing.durationSec) {
      map.set(clean.id, clean);
    }
  }
  return Array.from(map.values())
    .sort((a, b) => b.startedAtMs - a.startedAtMs)
    .slice(0, MAX_LOCAL_USAGE_LOGS);
}

export function loadUsageLogs(): UsageLogEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(USAGE_LOGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => sanitizeUsageLog(item as Partial<UsageLogEntry>))
      .sort((a, b) => b.startedAtMs - a.startedAtMs)
      .slice(0, MAX_LOCAL_USAGE_LOGS);
  } catch {
    return [];
  }
}

export function persistUsageLogs(logs: UsageLogEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      USAGE_LOGS_STORAGE_KEY,
      JSON.stringify(logs.slice(0, MAX_LOCAL_USAGE_LOGS))
    );
  } catch {
    // Ignore storage quota errors
  }
}
