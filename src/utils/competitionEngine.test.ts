import test from 'node:test';
import assert from 'node:assert/strict';
import type { Question } from '../types/exam';
import {
  buildRoundQuestions,
  evaluateCompetitionAward,
  getDefaultRounds,
  getDefaultThresholds,
  mergeCompetitionAwards,
  resolveQuestionDifficulty,
  sanitizeCompetitionAward,
  sanitizeCompetitionProgram,
  sortCompetitionEntries,
} from './competitionEngine.ts';

function makeSampleQuestions(): Question[] {
  const base: Omit<Question, 'id' | 'question' | 'attempts' | 'correctCount' | 'difficulty'> = {
    type: 'mcq',
    subject: 'គណិតវិទ្យា',
    gradeLevel: 'ថ្នាក់ទី ១២',
    categoryId: 'cat_1',
    options: ['1', '2', '3', '4'],
    correctIndex: 0,
    explanation: 'ពន្យល់ខ្លី',
    status: 'unlearned',
  };
  return [
    { ...base, id: 'q_easy_1', question: '1+1?', attempts: 10, correctCount: 9 }, // 90% -> easy
    { ...base, id: 'q_easy_2', question: '2+2?', attempts: 10, correctCount: 8 }, // 80% -> easy
    { ...base, id: 'q_med_1', question: '3x=9?', attempts: 10, correctCount: 6 }, // 60% -> medium
    { ...base, id: 'q_med_2', question: '4x=16?', attempts: 10, correctCount: 5 }, // 50% -> medium
    { ...base, id: 'q_hard_1', question: 'lim?', attempts: 10, correctCount: 2 }, // 20% -> hard
    { ...base, id: 'q_hard_2', question: 'integral?', attempts: 10, correctCount: 1 }, // 10% -> hard
    // Manual override overrides stats (easy stats marked as hard manually!)
    {
      ...base,
      id: 'q_manual_hard',
      question: 'override hard?',
      attempts: 10,
      correctCount: 10,
      difficulty: 'hard',
    },
    // Unattempted essay fallback -> medium/hard
    {
      ...base,
      id: 'q_unattempted_essay',
      type: 'essay',
      options: [],
      correctIndex: -1,
      question: 'ចូរស្រាយបញ្ជាក់ទ្រឹស្តីបទ និងដោះស្រាយលំហាត់វែងនេះដោយលម្អិតជាទីបំផុតតាមជំហាន',
      attempts: 0,
      correctCount: 0,
    },
  ];
}

test('resolveQuestionDifficulty prioritizes manual override, then accuracy stats, then heuristic', () => {
  const qs = makeSampleQuestions();
  assert.equal(resolveQuestionDifficulty(qs[0]).level, 'easy');
  assert.equal(resolveQuestionDifficulty(qs[0]).source, 'stats');
  assert.equal(resolveQuestionDifficulty(qs[2]).level, 'medium');
  assert.equal(resolveQuestionDifficulty(qs[4]).level, 'hard');

  const manual = qs.find((q) => q.id === 'q_manual_hard')!;
  assert.equal(resolveQuestionDifficulty(manual).level, 'hard');
  assert.equal(resolveQuestionDifficulty(manual).source, 'manual');

  const essay = qs.find((q) => q.id === 'q_unattempted_essay')!;
  assert.equal(resolveQuestionDifficulty(essay).source, 'heuristic');
});

test('buildRoundQuestions orders easy to hard and respects Admin manualQuestionIds', () => {
  const qs = makeSampleQuestions();
  const rounds = getDefaultRounds();
  rounds[0].questionCount = 3;
  rounds[3].questionCount = 3;

  const program = sanitizeCompetitionProgram({
    id: 'comp_test_1',
    title: 'ប្រឡងតេស្ត',
    track: 'medals',
    scope: 'official',
    subject: 'គណិតវិទ្យា',
    gradeLevel: 'all',
    categoryId: 'all',
    questionType: 'mixed',
    rounds,
  });

  const round0 = buildRoundQuestions(qs, program, 0);
  assert.equal(round0.length, 3);
  const scores0 = round0.map((q) => resolveQuestionDifficulty(q).score);
  assert.ok(scores0[0] <= scores0[1] && scores0[1] <= scores0[2]);
  assert.equal(round0[0].id, 'q_easy_1');

  // Admin manual override picks exact sequence
  program.rounds[1].manualQuestionIds = ['q_hard_2', 'q_easy_2'];
  const round1 = buildRoundQuestions(qs, program, 1);
  assert.deepEqual(
    round1.map((q) => q.id),
    ['q_hard_2', 'q_easy_2']
  );
});

test('evaluateCompetitionAward assigns exact Khmer labels across all 4 tracks', () => {
  // Medals
  assert.equal(
    evaluateCompetitionAward({
      track: 'medals',
      overallPercentage: 90,
      thresholds: getDefaultThresholds('medals'),
    }).awardLabel,
    'មេដាយមាស'
  );
  assert.equal(
    evaluateCompetitionAward({
      track: 'medals',
      overallPercentage: 72,
      thresholds: getDefaultThresholds('medals'),
    }).awardLabel,
    'មេដាយប្រាក់'
  );
  assert.equal(
    evaluateCompetitionAward({
      track: 'medals',
      overallPercentage: 58,
      thresholds: getDefaultThresholds('medals'),
    }).awardLabel,
    'មេដាយសំរឹទ្ធ'
  );
  assert.equal(
    evaluateCompetitionAward({
      track: 'medals',
      overallPercentage: 40,
      thresholds: getDefaultThresholds('medals'),
    }).awardLabel,
    'មេដាយកិត្តិយស'
  );

  // Grades A B C
  assert.equal(
    evaluateCompetitionAward({
      track: 'grades',
      overallPercentage: 85,
      thresholds: getDefaultThresholds('grades'),
    }).awardLabel,
    'និទ្ទេស A'
  );
  assert.equal(
    evaluateCompetitionAward({
      track: 'grades',
      overallPercentage: 70,
      thresholds: getDefaultThresholds('grades'),
    }).awardLabel,
    'និទ្ទេស B'
  );
  assert.equal(
    evaluateCompetitionAward({
      track: 'grades',
      overallPercentage: 45,
      thresholds: getDefaultThresholds('grades'),
    }).awardLabel,
    'និទ្ទេស C'
  );

  // Ranks 1..5
  assert.equal(
    evaluateCompetitionAward({
      track: 'ranks',
      overallPercentage: 95,
      thresholds: getDefaultThresholds('ranks'),
    }).rankNumber,
    1
  );
  assert.equal(
    evaluateCompetitionAward({
      track: 'ranks',
      overallPercentage: 30,
      thresholds: getDefaultThresholds('ranks'),
    }).awardLabel,
    'បណ្ណសរសើរ លេខ ៥'
  );

  // Trophies
  assert.equal(
    evaluateCompetitionAward({
      track: 'trophies',
      overallPercentage: 88,
      thresholds: getDefaultThresholds('trophies'),
    }).awardLabel,
    'ពានមាស'
  );
  assert.equal(
    evaluateCompetitionAward({
      track: 'trophies',
      overallPercentage: 42,
      thresholds: getDefaultThresholds('trophies'),
    }).awardLabel,
    'ពានកិត្តិយស'
  );
});

test('sortCompetitionEntries ranks completed > highest round > score > faster duration', () => {
  const sorted = sortCompetitionEntries([
    {
      uid: 'u1',
      competitionId: 'c1',
      displayName: 'A',
      photoURL: '',
      highestRoundIndex: 3,
      finalScorePercent: 80,
      totalDurationSec: 500,
      awardTier: 'silver',
      awardLabel: 'មេដាយប្រាក់',
      completed: true,
      updatedAtMs: 100,
    },
    {
      uid: 'u2',
      competitionId: 'c1',
      displayName: 'B',
      photoURL: '',
      highestRoundIndex: 3,
      finalScorePercent: 80,
      totalDurationSec: 320,
      awardTier: 'silver',
      awardLabel: 'មេដាយប្រាក់',
      completed: true,
      updatedAtMs: 200,
    },
    {
      uid: 'u3',
      competitionId: 'c1',
      displayName: 'C',
      photoURL: '',
      highestRoundIndex: 3,
      finalScorePercent: 95,
      totalDurationSec: 600,
      awardTier: 'gold',
      awardLabel: 'មេដាយមាស',
      completed: true,
      updatedAtMs: 300,
    },
    {
      uid: 'u4',
      competitionId: 'c1',
      displayName: 'D',
      photoURL: '',
      highestRoundIndex: 1,
      finalScorePercent: 100,
      totalDurationSec: 100,
      awardTier: '',
      awardLabel: '',
      completed: false,
      updatedAtMs: 400,
    },
  ]);

  assert.deepEqual(
    sorted.map((e) => e.uid),
    ['u3', 'u2', 'u1', 'u4']
  );
});

test('mergeCompetitionAwards deduplicates and keeps latest award timestamp', () => {
  const a1 = sanitizeCompetitionAward({
    id: 'aw_1',
    competitionTitle: 'Test 1',
    overallPercentage: 70,
    awardedAtMs: 1000,
  });
  const a1Newer = sanitizeCompetitionAward({
    id: 'aw_1',
    competitionTitle: 'Test 1',
    overallPercentage: 90,
    awardedAtMs: 2000,
  });
  const a2 = sanitizeCompetitionAward({
    id: 'aw_2',
    competitionTitle: 'Test 2',
    overallPercentage: 80,
    awardedAtMs: 1500,
  });

  const merged = mergeCompetitionAwards([a1, a2], [a1Newer]);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 'aw_1');
  assert.equal(merged[0].overallPercentage, 90);
});
