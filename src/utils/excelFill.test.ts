import test from 'node:test';
import assert from 'node:assert/strict';
import type { Question } from '../types/exam';
import { applyExcelFillColumnDown } from './excelFill';

function makeQ(id: string, overrides: Partial<Question> = {}): Question {
  return {
    id,
    type: 'mcq',
    subject: 'គណិតវិទ្យា',
    lesson: '',
    gradeLevel: '',
    categoryId: 'cat1',
    question: `សំណួរ ${id}`,
    options: ['ក', 'ខ', 'គ', 'ឃ'],
    correctIndex: 0,
    explanation: '',
    status: 'unlearned',
    attempts: 0,
    correctCount: 0,
    ...overrides,
  };
}

test('applyExcelFillColumnDown copies lesson and gradeLevel down across editable rows', () => {
  const rows = [
    makeQ('q1', { lesson: 'សាលាបឋមសិក្សាគំរូ', gradeLevel: 'ថ្នាក់ទី ១២' }),
    makeQ('q2'),
    makeQ('q3', { createdBy: 'other_user' }),
    makeQ('q4'),
  ];

  const { nextDrafts, filledCount } = applyExcelFillColumnDown({
    questions: rows,
    drafts: {},
    sourceRowIndex: 0,
    targetRowIndex: 3,
    col: 'lesson',
    canModifyRow: (q) => q.createdBy !== 'other_user',
  });

  assert.equal(filledCount, 2);
  assert.equal(nextDrafts.q2.lesson, 'សាលាបឋមសិក្សាគំរូ');
  assert.equal(nextDrafts.q3, undefined);
  assert.equal(nextDrafts.q4.lesson, 'សាលាបឋមសិក្សាគំរូ');
});

test('applyExcelFillColumnDown reads unsaved draft value from source row and normalizes type changes', () => {
  const rows = [
    makeQ('q1', { type: 'mcq', lesson: 'ចាស់' }),
    makeQ('q2', { type: 'essay', correctIndex: -1, options: [] }),
    makeQ('q3', { type: 'mcq', options: ['1', '2', '3', '4'], correctIndex: 2 }),
  ];

  // Fill from unsaved source draft lesson
  const res1 = applyExcelFillColumnDown({
    questions: rows,
    drafts: { q1: { ...rows[0], lesson: 'មេរៀនទី ៥' } },
    sourceRowIndex: 0,
    targetRowIndex: 2,
    col: 'lesson',
    canModifyRow: () => true,
  });
  assert.equal(res1.filledCount, 2);
  assert.equal(res1.nextDrafts.q2.lesson, 'មេរៀនទី ៥');
  assert.equal(res1.nextDrafts.q3.lesson, 'មេរៀនទី ៥');

  // Option column fill skips essay rows safely
  const resOpt = applyExcelFillColumnDown({
    questions: rows,
    drafts: {},
    sourceRowIndex: 0,
    targetRowIndex: 2,
    col: 'opt1',
    canModifyRow: () => true,
  });
  assert.equal(resOpt.filledCount, 1);
  assert.equal(resOpt.nextDrafts.q2, undefined);
  assert.equal(resOpt.nextDrafts.q3.options[1], 'ខ');

  // Type column fill pads options when converting essay -> mcq
  const resType = applyExcelFillColumnDown({
    questions: rows,
    drafts: {},
    sourceRowIndex: 0,
    targetRowIndex: 1,
    col: 'type',
    canModifyRow: () => true,
  });
  assert.equal(resType.nextDrafts.q2.type, 'mcq');
  assert.equal(resType.nextDrafts.q2.options.length, 4);
  assert.equal(resType.nextDrafts.q2.correctIndex, 0);
});
