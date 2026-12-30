import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_USAGE_FILTER,
  buildDailyUsageSeries,
  buildSectionBreakdown,
  buildUsageSummary,
  filterUsageLogs,
  mergeUsageLogs,
  sanitizeUsageLog,
  type UsageLogEntry,
} from './usageTracker';

test('sanitizeUsageLog clamps invalid section, timestamps, duration, and id', () => {
  const cleaned = sanitizeUsageLog({
    id: 'bad id!@#',
    section: 'unknown' as UsageLogEntry['section'],
    startedAtMs: 5000,
    endedAtMs: 1000,
    durationSec: 999999,
  });

  assert.equal(cleaned.section, 'dashboard');
  assert.equal(cleaned.endedAtMs, 5000);
  assert.equal(cleaned.durationSec, 86400);
  assert.match(cleaned.id, /^[a-zA-Z0-9_-]+$/);
});

test('filterUsageLogs respects presets, section, and custom date/time windows', () => {
  const now = new Date(2026, 11, 30, 14, 0, 0).getTime();
  const logs: UsageLogEntry[] = [
    {
      id: 'u1',
      section: 'mcq',
      startedAtMs: new Date(2026, 11, 30, 9, 30, 0).getTime(),
      endedAtMs: new Date(2026, 11, 30, 9, 45, 0).getTime(),
      durationSec: 900,
    },
    {
      id: 'u2',
      section: 'exam',
      startedAtMs: new Date(2026, 11, 25, 18, 0, 0).getTime(),
      endedAtMs: new Date(2026, 11, 25, 18, 20, 0).getTime(),
      durationSec: 1200,
    },
    {
      id: 'u3',
      section: 'pen_general',
      startedAtMs: new Date(2026, 10, 1, 10, 0, 0).getTime(),
      endedAtMs: new Date(2026, 10, 1, 10, 10, 0).getTime(),
      durationSec: 600,
    },
  ];

  assert.equal(
    filterUsageLogs(logs, { ...DEFAULT_USAGE_FILTER, preset: 'today' }, now).length,
    1
  );
  assert.equal(
    filterUsageLogs(logs, { ...DEFAULT_USAGE_FILTER, preset: '7d' }, now).length,
    2
  );
  assert.equal(
    filterUsageLogs(logs, { ...DEFAULT_USAGE_FILTER, preset: 'all', section: 'exam' }, now).length,
    1
  );
  assert.equal(
    filterUsageLogs(
      logs,
      {
        preset: 'custom',
        section: 'all',
        fromDate: '2026-12-25',
        toDate: '2026-12-30',
        fromTime: '09:00',
        toTime: '12:00',
      },
      now
    ).length,
    1
  );
});

test('buildUsageSummary and buildSectionBreakdown rank sections accurately', () => {
  const now = new Date(2026, 11, 30, 15, 0, 0).getTime();
  const logs: UsageLogEntry[] = [
    {
      id: 'a',
      section: 'mcq',
      startedAtMs: now - 3600_000,
      endedAtMs: now - 3000_000,
      durationSec: 600,
    },
    {
      id: 'b',
      section: 'mcq',
      startedAtMs: now - 2000_000,
      endedAtMs: now - 1700_000,
      durationSec: 300,
    },
    {
      id: 'c',
      section: 'exam',
      startedAtMs: now - 86_400_000,
      endedAtMs: now - 86_400_000 + 300_000,
      durationSec: 300,
    },
  ];

  const summary = buildUsageSummary(logs, now);
  assert.equal(summary.totalDurationSec, 1200);
  assert.equal(summary.totalVisits, 3);
  assert.equal(summary.avgSessionSec, 400);
  assert.equal(summary.todayDurationSec, 900);
  assert.equal(summary.mostUsedSection?.id, 'mcq');
  assert.equal(summary.activeDays, 2);

  const breakdown = buildSectionBreakdown(logs);
  assert.equal(breakdown[0].meta.id, 'mcq');
  assert.equal(breakdown[0].sharePct, 75);
  assert.equal(breakdown[0].visits, 2);
  assert.equal(breakdown[1].meta.id, 'exam');
  assert.equal(breakdown[1].sharePct, 25);
});

test('buildDailyUsageSeries and mergeUsageLogs handle ordering and longer durations', () => {
  const now = new Date(2026, 11, 30, 12, 0, 0).getTime();
  const local: UsageLogEntry[] = [
    { id: 'x1', section: 'mcq', startedAtMs: now - 120_000, endedAtMs: now, durationSec: 120 },
  ];
  const cloud: UsageLogEntry[] = [
    { id: 'x1', section: 'mcq', startedAtMs: now - 120_000, endedAtMs: now - 60_000, durationSec: 60 },
    { id: 'x2', section: 'bank', startedAtMs: now - 86_400_000, endedAtMs: now - 86_400_000 + 180_000, durationSec: 180 },
  ];

  const merged = mergeUsageLogs(local, cloud);
  assert.equal(merged.length, 2);
  assert.equal(merged.find((m) => m.id === 'x1')?.durationSec, 120);

  const series = buildDailyUsageSeries(merged, 7, now);
  assert.equal(series.length, 7);
  assert.equal(series[6].minutes, 2);
  assert.equal(series[5].minutes, 3);
});
