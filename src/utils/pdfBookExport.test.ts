import assert from 'node:assert/strict';
import test from 'node:test';
import type { Category, Question } from '../types/exam';
import {
  buildPdfFilename,
  createDefaultPdfBookConfig,
  filterPdfBookQuestions,
  hasQuestionBeenAttempted,
  paginatePdfBookDocument,
} from './pdfBookExport';

const CATEGORIES: Category[] = [
  { id: 'cat_math', name: 'គណិតវិទ្យា' },
  { id: 'cat_khmer', name: 'អក្សរសាស្ត្រខ្មែរ' },
];

const SAMPLE_QUESTIONS: Question[] = [
  {
    id: 'q1',
    type: 'mcq',
    subject: 'គណិតវិទ្យា',
    gradeLevel: 'ថ្នាក់ទី ១២',
    categoryId: 'cat_math',
    question: 'តើដេរីវេនៃ f(x) = x^2 ស្មើនឹងប៉ុន្មាន?',
    options: ['x', '2x', 'x^2', '2'],
    correctIndex: 1,
    explanation: 'ដេរីវេនៃ x^n គឺ nx^(n-1)',
    status: 'learned',
    attempts: 2,
    correctCount: 2,
  },
  {
    id: 'q2',
    type: 'essay',
    subject: 'គណិតវិទ្យា',
    gradeLevel: 'ថ្នាក់ទី ១២',
    categoryId: 'cat_math',
    question: 'គណនាអាំងតេក្រាល ∫ 2x dx។',
    options: [],
    correctIndex: -1,
    explanation: '∫ 2x dx = x^2 + C',
    status: 'unlearned',
    attempts: 0,
    correctCount: 0,
  },
  {
    id: 'q3',
    type: 'mcq',
    subject: 'អក្សរសាស្ត្រខ្មែរ',
    gradeLevel: 'ថ្នាក់ទី ១២',
    categoryId: 'cat_khmer',
    question: 'តើអ្នកនិពន្ធរឿង «ទុំទាវ» ជាព្រះសង្ឃអង្គណា?',
    options: ['ភិក្ខុ សោម', 'សន្ធរម៉ុក', 'ក្រមង៉ុយ', 'ឧកញ៉ា នូ កន'],
    correctIndex: 0,
    explanation: 'ព្រះភិក្ខុ សោម ជាអ្នកនិពន្ធរឿងទុំទាវនៅឆ្នាំ ១៩១៥។',
    status: 'review',
    attempts: 1,
    correctCount: 0,
  },
  {
    id: 'q4',
    type: 'essay',
    subject: 'អក្សរសាស្ត្រខ្មែរ',
    gradeLevel: 'ថ្នាក់ទី ១១',
    categoryId: 'cat_khmer',
    question: 'ចូរពណ៌នាអំពីគុណតម្លៃនៃសីលធម៌សង្គម។',
    options: [],
    correctIndex: -1,
    explanation: 'សីលធម៌ជួយឱ្យសង្គមមានសន្តិភាព ការគោរពគ្នា និងភាពសុខដុម។',
    status: 'unlearned',
    attempts: 0,
    correctCount: 0,
  },
];

test('hasQuestionBeenAttempted distinguishes done vs undone questions', () => {
  assert.equal(hasQuestionBeenAttempted(SAMPLE_QUESTIONS[0]), true); // learned, 2 attempts
  assert.equal(hasQuestionBeenAttempted(SAMPLE_QUESTIONS[1]), false); // unlearned, 0 attempts
  assert.equal(hasQuestionBeenAttempted(SAMPLE_QUESTIONS[2]), true); // review, 1 attempt
  assert.equal(hasQuestionBeenAttempted(SAMPLE_QUESTIONS[3]), false); // unlearned, 0 attempts
});

test('filterPdfBookQuestions filters by type, attempt status, subject, grade, and manual selection', () => {
  const base = createDefaultPdfBookConfig();

  const attemptedOnly = filterPdfBookQuestions(SAMPLE_QUESTIONS, {
    ...base,
    attemptStatus: 'attempted',
  });
  assert.deepEqual(
    attemptedOnly.map((q) => q.id),
    ['q1', 'q3']
  );

  const unattemptedOnly = filterPdfBookQuestions(SAMPLE_QUESTIONS, {
    ...base,
    attemptStatus: 'unattempted',
  });
  assert.deepEqual(
    unattemptedOnly.map((q) => q.id),
    ['q2', 'q4']
  );

  const essayMath = filterPdfBookQuestions(SAMPLE_QUESTIONS, {
    ...base,
    questionType: 'essay',
    subjectFilter: 'គណិតវិទ្យា',
  });
  assert.deepEqual(
    essayMath.map((q) => q.id),
    ['q2']
  );

  const manualPicked = filterPdfBookQuestions(SAMPLE_QUESTIONS, {
    ...base,
    selectionMode: 'manual',
    selectedIds: ['q4', 'q1'],
  });
  assert.deepEqual(
    manualPicked.map((q) => q.id),
    ['q4', 'q1']
  );
});

test('paginatePdfBookDocument emits cover, exam header on first question page, and trailing answer key pages', () => {
  const cfg = createDefaultPdfBookConfig();
  cfg.headerMode = 'both';
  cfg.answerMode = 'end-key';

  const plan = paginatePdfBookDocument({
    questions: SAMPLE_QUESTIONS,
    categories: CATEGORIES,
    config: cfg,
  });

  assert.equal(plan.totalQuestions, 4);
  assert.equal(plan.mcqCount, 2);
  assert.equal(plan.essayCount, 2);
  assert.equal(plan.pages[0].kind, 'cover');

  const firstQuestionPage = plan.pages.find((p) => p.kind === 'questions');
  assert.ok(firstQuestionPage && firstQuestionPage.kind === 'questions');
  assert.equal(firstQuestionPage.includeExamHeader, true);

  const lastPage = plan.pages[plan.pages.length - 1];
  assert.equal(lastPage.kind, 'answer-key');
  if (lastPage.kind === 'answer-key') {
    assert.equal(lastPage.blocks.length > 0, true);
  }
});

test('paginatePdfBookDocument supports inline answers without appending an answer key page', () => {
  const cfg = createDefaultPdfBookConfig();
  cfg.headerMode = 'exam-header-only';
  cfg.answerMode = 'inline';

  const plan = paginatePdfBookDocument({
    questions: SAMPLE_QUESTIONS,
    categories: CATEGORIES,
    config: cfg,
  });

  assert.equal(
    plan.pages.some((p) => p.kind === 'cover'),
    false
  );
  assert.equal(
    plan.pages.some((p) => p.kind === 'answer-key'),
    false
  );
  const firstQ = plan.pages[0];
  assert.equal(firstQ.kind, 'questions');
  if (firstQ.kind === 'questions') {
    assert.equal(firstQ.blocks[0].inlineAnswerLines.length > 0, true);
    assert.equal(firstQ.blocks[1].essayBlankLines, 0);
  }
});

test('buildPdfFilename creates descriptive safe filenames', () => {
  const name = buildPdfFilename(
    {
      layoutMode: 'book',
      subject: 'គណិតវិទ្យា',
      answerMode: 'end-key',
    },
    Date.UTC(2026, 11, 10)
  );
  assert.match(name, /^SmartExam_Book_.*WithAnswerKey_2026-12-10\.pdf$/);
});
