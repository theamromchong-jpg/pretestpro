import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NO_LESSON_FILTER_KEY,
  applyOptionOrderToQuestion,
  applySessionOptionOrders,
  assignQuestionsToCategory,
  buildAIPrompt,
  buildExcelExportRows,
  buildReviewLaunchBatch,
  buildSessionOptionOrders,
  calculateAccuracy,
  calculateOverallProgress,
  calculateProgressByCategory,
  calculateProgressByGradeLevel,
  calculateProgressByLesson,
  calculateProgressBySubject,
  clampMinutes,
  createShuffledOptionOrder,
  evaluateMathExpression,
  evaluateMathFunc,
  filterCandidateQuestionsForCategory,
  filterQuestions,
  formatClock,
  formatQuestionDateLabel,
  getAvailableLessonOptions,
  getUniqueGradeLevels,
  getUniqueSubjects,
  isDuplicateQuestion,
  mergeShuffledMistakeOrder,
  moveQuestionsToSubject,
  parseAIQuestionsJson,
  parseExcelQuestionRows,
  parseSavedSessionsMap,
  removeSavedSession,
  renameSubjectInQuestions,
  resolveSavedQuestions,
  scoreMixedExam,
  sortQuestions,
  upsertSavedSession,
  validateQuestionInput,
} from './examLogic';
import type { Category, Question } from '../types/exam';

const SAMPLE_CATEGORIES: Category[] = [
  { id: 'cat_1', name: 'បាក់ឌុប' },
  { id: 'cat_2', name: 'គ្រូបង្រៀន' },
];

const SAMPLE_QUESTIONS: Question[] = [
  {
    id: 'q1',
    type: 'mcq',
    subject: 'គណិតវិទ្យា',
    categoryId: 'cat_1',
    question: '1 + 1 = ?',
    options: ['1', '2', '3', '4'],
    correctIndex: 1,
    explanation: 'ស្មើ 2',
    status: 'unlearned',
    attempts: 0,
    correctCount: 0,
  },
  {
    id: 'q2',
    type: 'mcq',
    subject: 'រូបវិទ្យា',
    categoryId: 'cat_2',
    question: 'ខ្នាតកម្លាំង?',
    options: ['Joule', 'Newton', 'Watt', 'Pascal'],
    correctIndex: 1,
    explanation: 'Newton',
    status: 'review',
    attempts: 1,
    correctCount: 0,
  },
  {
    id: 'q3',
    type: 'essay',
    subject: 'ធរណីមាត្រ',
    categoryId: 'cat_1',
    question: 'សង់ត្រីកោណ ABC',
    options: [],
    correctIndex: -1,
    explanation: 'ប្រើដែកឈាន',
    status: 'learned',
    attempts: 1,
    correctCount: 1,
  },
];

test('formatClock & clampMinutes & calculateAccuracy work reliably', () => {
  assert.equal(formatClock(900), '15:00');
  assert.equal(formatClock(65), '01:05');
  assert.equal(formatClock(-5), '00:00');
  assert.equal(clampMinutes('25'), 25);
  assert.equal(clampMinutes('0', 15), 15);
  assert.equal(clampMinutes('999', 15, 180), 180);
  assert.equal(calculateAccuracy(0, 0), 0);
  assert.equal(calculateAccuracy(3, 4), 75);
});

test('filterQuestions filters by type, subject, categoryId, status and caps count', () => {
  const onlyMcq = filterQuestions(SAMPLE_QUESTIONS, { type: 'mcq', count: 10 });
  assert.equal(onlyMcq.length, 2);

  const onlyCat1Essay = filterQuestions(SAMPLE_QUESTIONS, {
    type: 'essay',
    categoryId: 'cat_1',
    status: 'learned',
    count: 5,
  });
  assert.equal(onlyCat1Essay.length, 1);
  assert.equal(onlyCat1Essay[0].id, 'q3');

  const onlyReview = filterQuestions(SAMPLE_QUESTIONS, {
    status: 'review',
    count: 5,
  });
  assert.equal(onlyReview.length, 1);
  assert.equal(onlyReview[0].id, 'q2');
});

test('isDuplicateQuestion normalizes whitespace and casing', () => {
  assert.equal(isDuplicateQuestion(SAMPLE_QUESTIONS, '  1 + 1   = ? '), true);
  assert.equal(isDuplicateQuestion(SAMPLE_QUESTIONS, '  1 + 1   = ? ', 'q1'), false);
  assert.equal(isDuplicateQuestion(SAMPLE_QUESTIONS, '2 + 2 = ?'), false);
});

test('scoreMixedExam evaluates both MCQ and Essay responses cleanly', () => {
  const summary = scoreMixedExam(SAMPLE_QUESTIONS, {
    q1: 1, // correct MCQ
    q2: 0, // wrong MCQ
    q3: 'បានសង់តាមជំហាន', // non-empty Essay
  });
  assert.equal(summary.totalQuestions, 3);
  assert.equal(summary.correctCount, 2);
  assert.equal(summary.wrongCount, 1);
  assert.equal(summary.percentage, 67);
});

test('buildAIPrompt & parseAIQuestionsJson strip markdown fences and deduplicate', () => {
  const prompt = buildAIPrompt({
    subject: 'គណិតវិទ្យា',
    topic: 'លីមីត',
    count: 3,
    qtype: 'mcq',
  });
  assert.match(prompt, /គណិតវិទ្យា/);
  assert.match(prompt, /លីមីត/);

  const rawJson = `\`\`\`json
  [
    {"type":"mcq","subject":"គណិតវិទ្យា","question":"1 + 1 = ?","options":["1","2","3","4"],"correctIndex":1},
    {"type":"mcq","subject":"គណិតវិទ្យា","question":"2 + 3 = ?","options":["4","5","6","7"],"correctIndex":1,"explanation":"2+3=5"}
  ]
  \`\`\``;

  const parsed = parseAIQuestionsJson(rawJson, 'គណិតវិទ្យា', 'cat_1', SAMPLE_QUESTIONS, 1000);
  assert.equal(parsed.added.length, 1);
  assert.equal(parsed.duplicateCount, 1);
  assert.equal(parsed.added[0].question, '2 + 3 = ?');
  assert.equal(parsed.added[0].categoryId, 'cat_1');
});

test('buildExcelExportRows & parseExcelQuestionRows roundtrip and auto-create categories', () => {
  const rows = buildExcelExportRows(SAMPLE_QUESTIONS, SAMPLE_CATEGORIES);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].Category, 'បាក់ឌុប');

  const imported = parseExcelQuestionRows(
    [
      {
        Type: 'mcq',
        Subject: 'គីមីវិទ្យា',
        Category: 'វិញ្ញាសាថ្មី',
        Question: 'H2O ជាអ្វី?',
        OptionA: 'អាស៊ីត',
        OptionB: 'ទឹក',
        OptionC: 'អំបិល',
        OptionD: 'បាស',
        CorrectIndex: 1,
      },
      {
        Type: 'mcq',
        Subject: 'គណិតវិទ្យា',
        Category: 'បាក់ឌុប',
        Question: '1   +   1 = ?',
      },
    ],
    SAMPLE_QUESTIONS,
    SAMPLE_CATEGORIES,
    2000
  );

  assert.equal(imported.addedQuestions.length, 1);
  assert.equal(imported.duplicateCount, 1);
  assert.equal(imported.addedCategories.length, 1);
  assert.equal(imported.addedCategories[0].name, 'វិញ្ញាសាថ្មី');
});

test('evaluateMathExpression & evaluateMathFunc compute arithmetic and trig safely without eval', () => {
  assert.equal(evaluateMathExpression('2 + 3 * 4'), 14);
  assert.equal(evaluateMathExpression('(2 + 3) * 4'), 20);
  assert.equal(evaluateMathExpression('-5 + 12 / 3'), -1);
  assert.equal(evaluateMathExpression('10 % 3'), 1);
  assert.equal(evaluateMathFunc('sin', '30').result, 0.5);
  assert.equal(evaluateMathFunc('cos', '60').result, 0.5);
  assert.equal(evaluateMathFunc('sqrt', '81').result, 9);
  assert.equal(evaluateMathFunc('sq', '7').result, 49);
  assert.equal(evaluateMathFunc('log', '100').result, 2);
  assert.throws(() => evaluateMathExpression('5 / 0'));
  assert.throws(() => evaluateMathExpression('process.exit()'));
});

test('validateQuestionInput & getUniqueSubjects validate cleanly', () => {
  assert.ok(
    validateQuestionInput({
      type: 'mcq',
      subject: 'Math',
      categoryId: 'cat_1',
      question: '',
      options: ['a', 'b', 'c', 'd'],
      correctIndex: 0,
      explanation: '',
    })
  );
  assert.equal(
    validateQuestionInput({
      type: 'essay',
      subject: 'គណិតវិទ្យា',
      categoryId: 'cat_1',
      question: 'ដោះស្រាយសមីការ',
      options: ['', '', '', ''],
      correctIndex: -1,
      explanation: 'ចម្លើយគំរូ',
    }),
    null
  );
  assert.deepEqual(getUniqueSubjects(SAMPLE_QUESTIONS), [
    'គណិតវិទ្យា',
    'រូបវិទ្យា',
    'ធរណីមាត្រ',
  ]);
});

test('sortQuestions orders by newest, oldest, updated date, and alphabetical order cleanly', () => {
  const timed: Question[] = [
    { ...SAMPLE_QUESTIONS[0], id: 'q_man_1700000100000', question: 'ខ. សំណួរទី២', createdAtMs: 1000, updatedAtMs: 5000 },
    { ...SAMPLE_QUESTIONS[1], id: 'q_man_1700000200000', question: 'ក. សំណួរទី១', createdAtMs: 3000, updatedAtMs: 3000 },
    { ...SAMPLE_QUESTIONS[2], id: 'q_man_1700000300000', question: 'គ. សំណួរទី៣', createdAtMs: 2000, updatedAtMs: 9000 },
  ];

  assert.deepEqual(
    sortQuestions(timed, 'newest').map((q) => q.createdAtMs),
    [3000, 2000, 1000]
  );
  assert.deepEqual(
    sortQuestions(timed, 'oldest').map((q) => q.createdAtMs),
    [1000, 2000, 3000]
  );
  assert.deepEqual(
    sortQuestions(timed, 'date_updated').map((q) => q.updatedAtMs),
    [9000, 5000, 3000]
  );
  assert.deepEqual(
    sortQuestions(timed, 'alpha_asc').map((q) => q.question[0]),
    ['ក', 'ខ', 'គ']
  );
  assert.deepEqual(
    sortQuestions(timed, 'alpha_desc').map((q) => q.question[0]),
    ['គ', 'ខ', 'ក']
  );
  assert.match(formatQuestionDateLabel(1765000000000), /^\d{2}\/\d{2}\/\d{4}$/);
});

test('renameSubjectInQuestions renames modifiable matching questions and skips locked ones', () => {
  const items: Question[] = [
    { ...SAMPLE_QUESTIONS[0], id: 'q1', subject: 'គណិតវិទ្យា', createdBy: 'u1' },
    { ...SAMPLE_QUESTIONS[1], id: 'q2', subject: 'គណិតវិទ្យា', createdBy: 'u2' },
    { ...SAMPLE_QUESTIONS[2], id: 'q3', subject: 'រូបវិទ្យា', createdBy: 'u1' },
  ];

  const res = renameSubjectInQuestions(
    items,
    'គណិតវិទ្យា',
    'គណិតវិទ្យា (ថ្នាក់ទី១២)',
    (q) => q.createdBy === 'u1',
    999999
  );

  assert.equal(res.updatedQuestions.length, 1);
  assert.equal(res.skippedCount, 1);
  assert.equal(res.questions[0].subject, 'គណិតវិទ្យា (ថ្នាក់ទី១២)');
  assert.equal(res.questions[0].updatedAtMs, 999999);
  assert.equal(res.questions[1].subject, 'គណិតវិទ្យា');
  assert.equal(res.questions[2].subject, 'រូបវិទ្យា');
});

test('moveQuestionsToSubject transfers only selected modifiable questions to target subject', () => {
  const items: Question[] = [
    { ...SAMPLE_QUESTIONS[0], id: 'q1', subject: 'គណិតវិទ្យា', createdBy: 'u1' },
    { ...SAMPLE_QUESTIONS[1], id: 'q2', subject: 'រូបវិទ្យា', createdBy: 'u2' },
    { ...SAMPLE_QUESTIONS[2], id: 'q3', subject: 'ធរណីមាត្រ', createdBy: 'u1' },
    { ...SAMPLE_QUESTIONS[0], id: 'q4', subject: 'គីមីវិទ្យា', createdBy: 'u1' },
  ];

  const res = moveQuestionsToSubject(
    items,
    ['q1', 'q2', 'q4'],
    'គីមីវិទ្យា',
    (q) => q.createdBy === 'u1',
    888888
  );

  // q1 updated to គីមីវិទ្យា, q2 skipped (u2), q4 already គីមីវិទ្យា, q3 unselected
  assert.equal(res.updatedQuestions.length, 1);
  assert.equal(res.updatedQuestions[0].id, 'q1');
  assert.equal(res.skippedCount, 1);
  assert.equal(res.questions[0].subject, 'គីមីវិទ្យា');
  assert.equal(res.questions[0].updatedAtMs, 888888);
  assert.equal(res.questions[1].subject, 'រូបវិទ្យា');
  assert.equal(res.questions[2].subject, 'ធរណីមាត្រ');
});

test('dashboard 4-way progress calculators summarize overall, subject, category, and lesson accurately', () => {
  const items: Question[] = [
    { ...SAMPLE_QUESTIONS[0], id: 'q1', subject: 'គណិតវិទ្យា', lesson: 'លីមីត', categoryId: 'cat_1', status: 'learned', attempts: 1 },
    { ...SAMPLE_QUESTIONS[1], id: 'q2', subject: 'គណិតវិទ្យា', lesson: 'លីមីត', categoryId: 'cat_1', status: 'review', attempts: 1 },
    { ...SAMPLE_QUESTIONS[2], id: 'q3', subject: 'រូបវិទ្យា', lesson: '', categoryId: 'cat_2', status: 'unlearned', attempts: 0 },
    { ...SAMPLE_QUESTIONS[0], id: 'q4', subject: 'រូបវិទ្យា', lesson: 'មេកានិច', categoryId: 'unknown_cat', status: 'learned', attempts: 2 },
  ];

  const overall = calculateOverallProgress(items);
  assert.equal(overall.total, 4);
  assert.equal(overall.learned, 2);
  assert.equal(overall.review, 1);
  assert.equal(overall.unlearned, 1);
  assert.equal(overall.attempted, 3);
  assert.equal(overall.percentage, 50);

  const bySubject = calculateProgressBySubject(items);
  assert.equal(bySubject.length, 2);
  assert.equal(bySubject[0].label, 'គណិតវិទ្យា');
  assert.equal(bySubject[0].learned, 1);
  assert.equal(bySubject[0].total, 2);
  assert.equal(bySubject[0].percentage, 50);

  const byCat = calculateProgressByCategory(items, SAMPLE_CATEGORIES);
  assert.equal(byCat.length, 3); // cat_1, cat_2, plus __other__ bucket
  assert.equal(byCat[0].label, 'បាក់ឌុប');
  assert.equal(byCat[0].percentage, 50);
  assert.equal(byCat[1].label, 'គ្រូបង្រៀន');
  assert.equal(byCat[1].percentage, 0);
  assert.equal(byCat[2].label, 'វិញ្ញាសាផ្សេងៗ');
  assert.equal(byCat[2].percentage, 100);

  const byLesson = calculateProgressByLesson(items);
  assert.equal(byLesson.length, 3);
  assert.equal(byLesson[0].label, 'លីមីត');
  assert.equal(byLesson[0].sublabel, 'គណិតវិទ្យា');
  assert.equal(byLesson[1].label, 'មេរៀនទូទៅ');
  assert.equal(byLesson[2].label, 'មេកានិច');
});

test('saved session draft helpers parse, upsert, resolve questions, and remove cleanly', () => {
  const saved = upsertSavedSession({}, {
    mode: 'mcq',
    questionIds: ['q1', 'missing_id', 'q3'],
    currentIndex: 1,
    score: 10,
    streak: 1,
    selectedIdx: null,
    remainingSeconds: 543,
    savedAtMs: 123456,
  });

  const parsed = parseSavedSessionsMap(JSON.stringify(saved));
  assert.equal(parsed.mcq?.remainingSeconds, 543);
  assert.equal(parsed.mcq?.score, 10);

  const resolved = resolveSavedQuestions(parsed.mcq!.questionIds, SAMPLE_QUESTIONS);
  assert.deepEqual(resolved.map((q) => q.id), ['q1', 'q3']);

  const cleared = removeSavedSession(parsed, 'mcq');
  assert.equal(cleared.mcq, undefined);
  assert.deepEqual(parseSavedSessionsMap('invalid-json{'), {});
});

test('lesson field is preserved through AI JSON and Excel import/export', () => {
  const aiParsed = parseAIQuestionsJson(
    '[{"type":"mcq","subject":"គីមីវិទ្យា","lesson":"អាស៊ីត-បាស","question":"pH = 2 គឺជាអ្វី?","options":["អាស៊ីត","បាស","ណឺត","អំបិល"],"correctIndex":0}]',
    'គីមីវិទ្យា',
    'cat_1',
    SAMPLE_QUESTIONS,
    5000
  );
  assert.equal(aiParsed.added[0].lesson, 'អាស៊ីត-បាស');

  const xlRows = buildExcelExportRows(aiParsed.added, SAMPLE_CATEGORIES);
  assert.equal(xlRows[0].Lesson, 'អាស៊ីត-បាស');

  const xlImported = parseExcelQuestionRows(xlRows as unknown as Record<string, unknown>[], [], SAMPLE_CATEGORIES, 6000);
  assert.equal(xlImported.addedQuestions[0].lesson, 'អាស៊ីត-បាស');
});

test('option shuffling permutes MCQ options, remaps correctIndex accurately, and leaves original untouched', () => {
  const original: Question = {
    ...SAMPLE_QUESTIONS[0],
    id: 'q_shuffle_1',
    type: 'mcq',
    options: ['ចម្លើយ ក', 'ចម្លើយ ខ (ត្រូវ)', 'ចម្លើយ គ', 'ចម្លើយ ឃ'],
    correctIndex: 1,
  };

  // Fixed deterministic RNG that reverses/scrambles order cleanly
  let step = 0;
  const deterministicRng = () => {
    const seq = [0.1, 0.7, 0.2, 0.8];
    return seq[step++ % seq.length];
  };

  const order = createShuffledOptionOrder(original.options.length, deterministicRng);
  assert.equal(order.length, 4);
  assert.deepEqual([...order].sort((a, b) => a - b), [0, 1, 2, 3]);

  const shuffled = applyOptionOrderToQuestion(original, order);
  assert.equal(shuffled.options[shuffled.correctIndex], 'ចម្លើយ ខ (ត្រូវ)');
  // Original remains unchanged
  assert.equal(original.correctIndex, 1);
  assert.equal(original.options[0], 'ចម្លើយ ក');

  // Non-shuffled buildSessionOptionOrders returns empty map & preserves original order
  assert.deepEqual(buildSessionOptionOrders([original, SAMPLE_QUESTIONS[2]], false), {});
  const orders = buildSessionOptionOrders([original, SAMPLE_QUESTIONS[2]], true, () => 0);
  assert.ok(Array.isArray(orders['q_shuffle_1']));
  assert.equal(orders['q3'], undefined);

  const prepared = applySessionOptionOrders([original, SAMPLE_QUESTIONS[2]], orders);
  assert.equal(prepared[0].options[prepared[0].correctIndex], 'ចម្លើយ ខ (ត្រូវ)');
  assert.equal(prepared[1].type, 'essay');
});

test('saved session draft preserves shuffleOptions and optionOrders across JSON roundtrip', () => {
  const saved = upsertSavedSession({}, {
    mode: 'mcq',
    questionIds: ['q1', 'q2'],
    currentIndex: 0,
    score: 10,
    streak: 1,
    selectedIdx: 2,
    shuffleOptions: true,
    optionOrders: { q1: [3, 1, 0, 2], q2: [2, 0, 3, 1] },
    remainingSeconds: 600,
    savedAtMs: 789,
  });

  const parsed = parseSavedSessionsMap(JSON.stringify(saved));
  assert.equal(parsed.mcq?.shuffleOptions, true);
  assert.deepEqual(parsed.mcq?.optionOrders, {
    q1: [3, 1, 0, 2],
    q2: [2, 0, 3, 1],
  });
});

test('review mode helpers shuffle mistake cards stably and build shuffled MCQ/Pen launch batches', () => {
  const items: Question[] = [
    { ...SAMPLE_QUESTIONS[0], id: 'r1', type: 'mcq', status: 'review' },
    { ...SAMPLE_QUESTIONS[1], id: 'r2', type: 'mcq', status: 'review' },
    { ...SAMPLE_QUESTIONS[2], id: 'r3', type: 'essay', status: 'review' },
    { ...SAMPLE_QUESTIONS[0], id: 'l1', type: 'mcq', status: 'learned' },
  ];

  // Reverse order via deterministic rng () => 0
  const reviewOnly = items.filter((q) => q.status === 'review');
  const firstOrder = mergeShuffledMistakeOrder([], reviewOnly, () => 0);
  assert.deepEqual(
    firstOrder.map((q) => q.id),
    ['r2', 'r3', 'r1']
  );

  // Removing one resolved card preserves relative order of remaining cards
  const afterResolve = mergeShuffledMistakeOrder(
    firstOrder.map((q) => q.id),
    reviewOnly.filter((q) => q.id !== 'r3'),
    () => 0
  );
  assert.deepEqual(
    afterResolve.map((q) => q.id),
    ['r2', 'r1']
  );

  const batch = buildReviewLaunchBatch(items, () => 0);
  assert.deepEqual(
    batch.mcqQuestions.map((q) => q.id),
    ['r2', 'r1']
  );
  assert.deepEqual(
    batch.penQuestions.map((q) => q.id),
    ['r3']
  );
});

test('category candidate filtering by subject/lesson and batch assignment work reliably', () => {
  const pool: Question[] = [
    { ...SAMPLE_QUESTIONS[0], id: 'p1', subject: 'គណិតវិទ្យា', lesson: 'លីមីត', categoryId: 'cat_2' },
    { ...SAMPLE_QUESTIONS[1], id: 'p2', subject: 'គណិតវិទ្យា', lesson: 'ដេរីវេ', categoryId: 'cat_2' },
    { ...SAMPLE_QUESTIONS[2], id: 'p3', subject: 'រូបវិទ្យា', lesson: undefined, categoryId: 'cat_2' },
    { ...SAMPLE_QUESTIONS[0], id: 'p4', subject: 'គណិតវិទ្យា', lesson: 'លីមីត', categoryId: 'cat_1' },
  ];

  // Excludes questions already in cat_1
  const allCandidates = filterCandidateQuestionsForCategory(pool, 'cat_1', 'all', 'all');
  assert.deepEqual(
    allCandidates.map((q) => q.id),
    ['p1', 'p2', 'p3']
  );

  // Lesson options scoped by subject
  const mathLessons = getAvailableLessonOptions(allCandidates, 'គណិតវិទ្យា');
  assert.deepEqual(mathLessons.lessons, ['ដេរីវេ', 'លីមីត']);
  assert.equal(mathLessons.hasWithoutLesson, false);

  const physLessons = getAvailableLessonOptions(allCandidates, 'រូបវិទ្យា');
  assert.deepEqual(physLessons.lessons, []);
  assert.equal(physLessons.hasWithoutLesson, true);

  // Filter by subject + lesson
  assert.deepEqual(
    filterCandidateQuestionsForCategory(pool, 'cat_1', 'គណិតវិទ្យា', 'លីមីត').map((q) => q.id),
    ['p1']
  );
  assert.deepEqual(
    filterCandidateQuestionsForCategory(pool, 'cat_1', 'រូបវិទ្យា', NO_LESSON_FILTER_KEY).map((q) => q.id),
    ['p3']
  );

  // Batch assign selected questions into cat_1, respecting permissions
  const assigned = assignQuestionsToCategory(
    pool,
    ['p1', 'p3'],
    'cat_1',
    (q) => q.id !== 'p3',
    99999
  );
  assert.equal(assigned.updatedQuestions.length, 1);
  assert.equal(assigned.updatedQuestions[0].id, 'p1');
  assert.equal(assigned.updatedQuestions[0].categoryId, 'cat_1');
  assert.equal(assigned.updatedQuestions[0].updatedAtMs, 99999);
  assert.equal(assigned.skippedCount, 1);
});

test('gradeLevel progress, filtering, unique sorting, and AI/Excel roundtrip work cleanly', () => {
  const pool: Question[] = [
    { ...SAMPLE_QUESTIONS[0], id: 'g1', subject: 'គណិតវិទ្យា', gradeLevel: 'ថ្នាក់ទី ១២', status: 'learned' },
    { ...SAMPLE_QUESTIONS[1], id: 'g2', subject: 'រូបវិទ្យា', gradeLevel: 'ថ្នាក់ទី ៩', status: 'unlearned' },
    { ...SAMPLE_QUESTIONS[2], id: 'g3', subject: 'គណិតវិទ្យា', gradeLevel: 'ថ្នាក់ទី ១២', status: 'review' },
    { ...SAMPLE_QUESTIONS[0], id: 'g4', subject: 'ប្រវត្តិវិទ្យា', gradeLevel: '', status: 'learned' },
  ];

  assert.deepEqual(getUniqueGradeLevels(pool), ['ថ្នាក់ទី ៩', 'ថ្នាក់ទី ១២']);

  const byGrade = calculateProgressByGradeLevel(pool);
  assert.equal(byGrade.length, 3);
  assert.equal(byGrade[0].label, 'ថ្នាក់ទី ៩');
  assert.equal(byGrade[0].percentage, 0);
  assert.equal(byGrade[1].label, 'ថ្នាក់ទី ១២');
  assert.equal(byGrade[1].total, 2);
  assert.equal(byGrade[1].learned, 1);
  assert.equal(byGrade[1].percentage, 50);
  assert.equal(byGrade[2].label, 'មិនទាន់កំណត់កម្រិតថ្នាក់');

  const grade12Only = filterQuestions(pool, { gradeLevel: 'ថ្នាក់ទី ១២', count: 10 });
  assert.deepEqual(grade12Only.map((q) => q.id).sort(), ['g1', 'g3']);

  const aiParsed = parseAIQuestionsJson(
    '[{"type":"mcq","subject":"គណិតវិទ្យា","lesson":"លីមីត","gradeLevel":"ថ្នាក់ទី ១១","question":"lim x = ?","options":["1","2","3","4"],"correctIndex":0}]',
    'គណិតវិទ្យា',
    'cat_1',
    SAMPLE_QUESTIONS,
    7000
  );
  assert.equal(aiParsed.added[0].gradeLevel, 'ថ្នាក់ទី ១១');

  const xlRows = buildExcelExportRows(aiParsed.added, SAMPLE_CATEGORIES);
  assert.equal(xlRows[0].GradeLevel, 'ថ្នាក់ទី ១១');

  const xlImported = parseExcelQuestionRows(
    xlRows as unknown as Record<string, unknown>[],
    [],
    SAMPLE_CATEGORIES,
    8000
  );
  assert.equal(xlImported.addedQuestions[0].gradeLevel, 'ថ្នាក់ទី ១១');
});

import {
  canGoNextQuestion,
  canGoPreviousQuestion,
  canModifyQuestionRecord,
  countAnsweredInMcqMap,
  resolveCanonicalQuestion,
  restoreMcqAnswersFromDraft,
  stepQuestionIndex,
  updateQuestionInSessionList,
} from './examLogic.ts';

test('live-session question edit helpers preserve shuffled option order and check RBAC permissions', () => {
  const canonical: Question = {
    ...SAMPLE_QUESTIONS[0],
    id: 'live_edit_1',
    type: 'mcq',
    question: 'តើ 2 + 2 ស្មើប៉ុន្មាន?',
    options: ['3', '4', '5', '6'],
    correctIndex: 1,
    explanation: '2 + 2 = 4',
    createdBy: 'owner_uid',
  };

  // Shuffled order: [3, 1, 0, 2] -> displayed options are ['6', '4', '3', '5'], correctIndex = 1
  const orders = { live_edit_1: [3, 1, 0, 2] };
  const [shuffled] = applySessionOptionOrders([canonical], orders);
  assert.deepEqual(shuffled.options, ['6', '4', '3', '5']);
  assert.equal(shuffled.correctIndex, 1);

  // Resolving canonical question always recovers unshuffled original for editing
  const resolved = resolveCanonicalQuestion(shuffled, [canonical]);
  assert.deepEqual(resolved.options, ['3', '4', '5', '6']);
  assert.equal(resolved.correctIndex, 1);

  // User edits canonical question: changes option 0 ('3' -> '10'), sets correctIndex = 0, edits explanation
  const updatedCanonical: Question = {
    ...resolved,
    question: 'តើ 5 + 5 ស្មើប៉ុន្មាន?',
    options: ['10', '4', '5', '6'],
    correctIndex: 0,
    explanation: '5 + 5 = 10',
  };
  const updatedSession = updateQuestionInSessionList([shuffled], updatedCanonical, orders);
  // Displayed order remains [3, 1, 0, 2] -> ['6', '4', '10', '5'], so correctIndex is now 2 ('10')
  assert.deepEqual(updatedSession[0].options, ['6', '4', '10', '5']);
  assert.equal(updatedSession[0].correctIndex, 2);
  assert.equal(updatedSession[0].question, 'តើ 5 + 5 ស្មើប៉ុន្មាន?');
  assert.equal(updatedSession[0].explanation, '5 + 5 = 10');

  // Permission checks
  assert.equal(
    canModifyQuestionRecord(canonical, { uid: null, isAdmin: false, hasBankAccess: false, isInCloud: true }),
    true
  );
  assert.equal(
    canModifyQuestionRecord(canonical, { uid: 'other_uid', isAdmin: false, hasBankAccess: true, isInCloud: true }),
    false
  );
  assert.equal(
    canModifyQuestionRecord(canonical, { uid: 'owner_uid', isAdmin: false, hasBankAccess: true, isInCloud: true }),
    true
  );
  assert.equal(
    canModifyQuestionRecord(canonical, { uid: 'admin_uid', isAdmin: true, hasBankAccess: true, isInCloud: true }),
    true
  );
  assert.equal(
    canModifyQuestionRecord(canonical, { uid: 'owner_uid', isAdmin: false, hasBankAccess: false, isInCloud: true }),
    false
  );
});

test('practice session backward/forward navigation helpers clamp bounds and preserve MCQ answer maps', () => {
  assert.equal(canGoPreviousQuestion(0), false);
  assert.equal(canGoPreviousQuestion(1), true);
  assert.equal(canGoPreviousQuestion(2, true), false);

  assert.equal(canGoNextQuestion(0, 3), true);
  assert.equal(canGoNextQuestion(2, 3), false);
  assert.equal(canGoNextQuestion(0, 3, true), false);

  assert.equal(stepQuestionIndex(0, 3, -1), 0);
  assert.equal(stepQuestionIndex(2, 3, -1), 1);
  assert.equal(stepQuestionIndex(1, 3, 1), 2);
  assert.equal(stepQuestionIndex(2, 3, 1), 2);

  const baseMcqs = SAMPLE_QUESTIONS.filter((q) => q.type === 'mcq');
  const mcqSubset: Question[] = [
    baseMcqs[0],
    baseMcqs[1],
    { ...baseMcqs[0], id: 'q_nav_3', question: '3 + 3 = ?' },
  ];
  const answers = { [mcqSubset[0].id]: 1, [mcqSubset[2].id]: 0 };
  assert.equal(countAnsweredInMcqMap(mcqSubset, answers), 2);

  const parsedMap = parseSavedSessionsMap(
    JSON.stringify({
      mcq: {
        mode: 'mcq',
        questionIds: mcqSubset.map((q) => q.id),
        currentIndex: 1,
        score: 20,
        streak: 1,
        selectedIdx: null,
        answers,
        remainingSeconds: 600,
        savedAtMs: 123456,
      },
    })
  );
  assert.deepEqual(parsedMap.mcq?.answers, answers);
  assert.deepEqual(restoreMcqAnswersFromDraft(parsedMap.mcq!), answers);

  // Legacy draft fallback without answers map still restores current question selectedIdx
  const legacyAnswers = restoreMcqAnswersFromDraft({
    questionIds: mcqSubset.map((q) => q.id),
    currentIndex: 1,
    selectedIdx: 2,
  });
  assert.deepEqual(legacyAnswers, { [mcqSubset[1].id]: 2 });
});

import {
  hasExamPaperAnswerContent,
  isExamQuestionAnswered,
} from './examLogic.ts';

test('exam essay paper answers count as answered, score accurately, and roundtrip in saved drafts', () => {
  const essayQ: Question = {
    ...SAMPLE_QUESTIONS[2],
    id: 'q_essay_paper_1',
    type: 'essay',
  };
  const emptyEssayQ: Question = {
    ...SAMPLE_QUESTIONS[2],
    id: 'q_essay_paper_2',
    type: 'essay',
  };

  const paperAnswers = {
    [essayQ.id]: {
      paperStyle: 'paper-khmer-notebook' as const,
      paperBackground: {
        presetId: 'aurora-dream' as const,
        colors: ['#e0f2fe', '#f3e8ff', '#fce7f3'],
        angleDeg: 135,
      },
      pageCount: 2,
      pageDrawings: {
        0: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk',
      },
      updatedAtMs: 5555,
    },
  };

  assert.equal(hasExamPaperAnswerContent(paperAnswers[essayQ.id]), true);
  assert.equal(hasExamPaperAnswerContent(undefined), false);
  assert.equal(isExamQuestionAnswered(essayQ, undefined, paperAnswers[essayQ.id]), true);
  assert.equal(isExamQuestionAnswered(emptyEssayQ, '   ', undefined), false);

  const summary = scoreMixedExam([SAMPLE_QUESTIONS[0], essayQ, emptyEssayQ], {
    [SAMPLE_QUESTIONS[0].id]: SAMPLE_QUESTIONS[0].correctIndex,
  }, paperAnswers);
  assert.equal(summary.totalQuestions, 3);
  assert.equal(summary.correctCount, 2);
  assert.equal(summary.wrongCount, 1);
  assert.equal(summary.details[1].isCorrect, true);
  assert.equal(summary.details[1].paperAnswer?.pageCount, 2);
  assert.equal(summary.details[2].isCorrect, false);

  const savedExam = upsertSavedSession({}, {
    mode: 'exam',
    questionIds: [essayQ.id],
    answers: {},
    paperAnswers,
    remainingSeconds: 900,
    savedAtMs: 7777,
  });
  const roundtripped = parseSavedSessionsMap(JSON.stringify(savedExam));
  assert.equal(roundtripped.exam?.paperAnswers?.[essayQ.id]?.paperStyle, 'paper-khmer-notebook');
  assert.equal(roundtripped.exam?.paperAnswers?.[essayQ.id]?.paperBackground?.presetId, 'aurora-dream');
  assert.equal(roundtripped.exam?.paperAnswers?.[essayQ.id]?.pageCount, 2);
  assert.ok(roundtripped.exam?.paperAnswers?.[essayQ.id]?.pageDrawings?.[0]?.startsWith('data:image/png'));
});
