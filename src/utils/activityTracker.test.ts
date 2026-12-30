import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ACTIVITY_FILTER,
  EMPTY_GAMIFICATION_STATE,
  analyzeWeakPoints,
  buildDailyBarChartSeries,
  buildEffortSummary,
  buildMedalProgressList,
  buildProgressLineSeries,
  calculateExamXp,
  calculateLevelInfo,
  calculateStudyXp,
  calculateWorkXp,
  computeStreakFromDateKeys,
  filterActivityLogs,
  mergeActivityLogs,
  recomputeGamificationFromLogs,
  sanitizeActivityLog,
  toLocalDateKey,
  type ActivityLogEntry,
} from './activityTracker.ts';
import type { Question } from '../types/exam.ts';

test('calculateLevelInfo computes progressive levels and Khmer titles cleanly', () => {
  const lv1 = calculateLevelInfo(0, 'overall');
  assert.equal(lv1.level, 1);
  assert.equal(lv1.progressPct, 0);
  assert.equal(lv1.title, 'អ្នកចាប់ផ្តើម');

  const lv2 = calculateLevelInfo(120, 'overall');
  assert.equal(lv2.level, 2);
  assert.equal(lv2.xpIntoLevel, 0);
  assert.equal(lv2.title, 'អ្នកសិក្សាសកម្ម');

  const studyLv = calculateLevelInfo(250, 'study');
  assert.ok(studyLv.level >= 3);
  assert.equal(studyLv.title, 'អ្នកស្រាវជ្រាវ');

  const examLv = calculateLevelInfo(95, 'exam');
  assert.equal(examLv.level, 2);
});

test('XP calculators award proportional study, exam, and work XP', () => {
  assert.equal(calculateStudyXp({ source: 'mcq', isCorrect: true }), 10);
  assert.equal(calculateStudyXp({ source: 'mcq', isCorrect: false }), 4);
  assert.equal(calculateStudyXp({ source: 'pen_study', isCorrect: true }), 16);
  assert.equal(calculateStudyXp({ source: 'mistake_review', isCorrect: true }), 12);

  const highExamXp = calculateExamXp({ totalQuestions: 10, correctCount: 10, percentage: 100 });
  const lowExamXp = calculateExamXp({ totalQuestions: 10, correctCount: 4, percentage: 40 });
  assert.ok(highExamXp > lowExamXp);

  const workXp = calculateWorkXp({ pageCount: 3, durationSec: 360 });
  assert.ok(workXp >= 40);
});

test('computeStreakFromDateKeys handles consecutive days and gaps properly', () => {
  const ref = new Date(2026, 11, 30, 10, 0).getTime(); // 2026-12-30
  const streak = computeStreakFromDateKeys(
    ['2026-12-20', '2026-12-21', '2026-12-28', '2026-12-29', '2026-12-30'],
    ref
  );
  assert.equal(streak.currentStreak, 3);
  assert.equal(streak.longestStreak, 3);
  assert.equal(streak.lastActiveDate, '2026-12-30');

  const broken = computeStreakFromDateKeys(['2026-12-10', '2026-12-11'], ref);
  assert.equal(broken.currentStreak, 0);
  assert.equal(broken.longestStreak, 2);
});

test('filterActivityLogs filters accurately by type, date, time window, and search text', () => {
  const d1Morning = new Date(2026, 11, 29, 8, 30).getTime();
  const d1Evening = new Date(2026, 11, 29, 19, 15).getTime();
  const d2Noon = new Date(2026, 11, 30, 12, 0).getTime();

  const logs: ActivityLogEntry[] = [
    sanitizeActivityLog({
      id: 'a1',
      type: 'study',
      source: 'mcq',
      title: 'ហ្វឹកហាត់គណិតវិទ្យា',
      subject: 'គណិតវិទ្យា',
      timestampMs: d1Morning,
      durationSec: 600,
      totalItems: 10,
      correctItems: 8,
      xpEarned: 88,
    }),
    sanitizeActivityLog({
      id: 'a2',
      type: 'exam',
      source: 'exam',
      title: 'ប្រឡងរូបវិទ្យា',
      subject: 'រូបវិទ្យា',
      timestampMs: d1Evening,
      durationSec: 900,
      totalItems: 10,
      correctItems: 9,
      xpEarned: 150,
    }),
    sanitizeActivityLog({
      id: 'a3',
      type: 'work',
      source: 'pen_general',
      title: 'ស្លាយប្រជុំ',
      subject: 'ការងារទូទៅ',
      timestampMs: d2Noon,
      durationSec: 1200,
      totalItems: 1,
      correctItems: 0,
      xpEarned: 45,
    }),
  ];

  const onlyWork = filterActivityLogs(logs, { ...DEFAULT_ACTIVITY_FILTER, preset: 'all', type: 'work' });
  assert.equal(onlyWork.length, 1);
  assert.equal(onlyWork[0].id, 'a3');

  const morningOnly = filterActivityLogs(logs, {
    ...DEFAULT_ACTIVITY_FILTER,
    preset: 'custom',
    fromDate: '2026-12-29',
    toDate: '2026-12-29',
    fromTime: '08:00',
    toTime: '12:00',
  });
  assert.equal(morningOnly.length, 1);
  assert.equal(morningOnly[0].id, 'a1');

  const searchRes = filterActivityLogs(logs, {
    ...DEFAULT_ACTIVITY_FILTER,
    preset: 'all',
    query: 'រូបវិទ្យា',
  });
  assert.equal(searchRes.length, 1);
  assert.equal(searchRes[0].id, 'a2');
});

test('chart aggregations, effort summary, medals, and level-up detection work together', () => {
  const now = new Date(2026, 11, 30, 14, 0).getTime();
  const yest = new Date(2026, 11, 29, 10, 0).getTime();
  const logs: ActivityLogEntry[] = [
    sanitizeActivityLog({
      id: 'l1',
      type: 'study',
      source: 'mcq',
      title: 'MCQ 1',
      subject: 'ខ្មែរ',
      timestampMs: yest,
      durationSec: 300,
      totalItems: 10,
      correctItems: 6,
      xpEarned: 80,
    }),
    sanitizeActivityLog({
      id: 'l2',
      type: 'exam',
      source: 'exam',
      title: 'Exam 1',
      subject: 'គណិតវិទ្យា',
      timestampMs: now,
      durationSec: 600,
      totalItems: 10,
      correctItems: 9,
      xpEarned: 150,
    }),
  ];

  const bar = buildDailyBarChartSeries(logs, 7, now);
  assert.equal(bar.length, 7);
  const todayBar = bar.find((p) => p.dateKey === toLocalDateKey(now));
  assert.equal(todayBar?.examCount, 1);
  assert.equal(todayBar?.examMinutes, 10);

  const line = buildProgressLineSeries(logs, 7, now);
  assert.equal(line.length, 7);
  const todayLine = line.find((p) => p.dateKey === toLocalDateKey(now));
  assert.equal(todayLine?.accuracyPct, 90);
  assert.equal(todayLine?.cumulativeXp, 230);

  const summary = buildEffortSummary(logs);
  assert.equal(summary.totalSessions, 2);
  assert.equal(summary.totalXp, 230);
  assert.equal(summary.avgAccuracyPct, 75);
  assert.equal(summary.examAvgPct, 90);

  const rec = recomputeGamificationFromLogs(logs, { ...EMPTY_GAMIFICATION_STATE, totalXp: 80 }, now);
  assert.equal(rec.leveledUpTo, 2);
  assert.ok(rec.newlyUnlockedMedals.some((m) => m.id === 'first_step'));
  assert.ok(rec.newlyUnlockedMedals.some((m) => m.id === 'exam_champ_80'));

  const medals = buildMedalProgressList(logs, rec.state);
  assert.equal(medals.length, 12);
  assert.equal(medals.find((m) => m.medal.id === 'exam_champ_80')?.unlocked, true);
});

test('analyzeWeakPoints ranks lowest-accuracy and review-flagged subjects highest', () => {
  const qs: Question[] = [
    {
      id: 'q1',
      type: 'mcq',
      subject: 'គណិត',
      lesson: 'អាំងតេក្រាល',
      categoryId: 'c1',
      question: '?',
      options: ['a', 'b'],
      correctIndex: 0,
      explanation: '',
      status: 'review',
      attempts: 4,
      correctCount: 1,
    },
    {
      id: 'q2',
      type: 'mcq',
      subject: 'ខ្មែរ',
      categoryId: 'c1',
      question: '?',
      options: ['a', 'b'],
      correctIndex: 0,
      explanation: '',
      status: 'learned',
      attempts: 5,
      correctCount: 5,
    },
  ];
  const weak = analyzeWeakPoints(qs);
  assert.ok(weak.length >= 1);
  assert.equal(weak[0].label, 'គណិត');
  assert.equal(weak[0].reviewCount, 1);
});

test('mergeActivityLogs deduplicates by id and keeps newest first', () => {
  const merged = mergeActivityLogs(
    [
      sanitizeActivityLog({
        id: 'x1',
        type: 'study',
        source: 'mcq',
        title: 'A',
        subject: 'S',
        timestampMs: 2000,
        durationSec: 60,
        totalItems: 1,
        correctItems: 1,
        xpEarned: 10,
      }),
    ],
    [
      sanitizeActivityLog({
        id: 'x1',
        type: 'study',
        source: 'mcq',
        title: 'A',
        subject: 'S',
        timestampMs: 2000,
        durationSec: 60,
        totalItems: 1,
        correctItems: 1,
        xpEarned: 10,
      }),
      sanitizeActivityLog({
        id: 'x2',
        type: 'work',
        source: 'pen_general',
        title: 'B',
        subject: 'W',
        timestampMs: 5000,
        durationSec: 120,
        totalItems: 1,
        correctItems: 0,
        xpEarned: 20,
      }),
    ]
  );
  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 'x2');
});
