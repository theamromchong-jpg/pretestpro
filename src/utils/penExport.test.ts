import test from 'node:test';
import assert from 'node:assert/strict';
import type { Question } from '../types/exam';
import {
  base64ToUint8Array,
  buildExportFilename,
  buildSessionSheetMetas,
  computeContainedImageRect,
  filterSheetsByScope,
  makeSheetKey,
} from './penExport';

const sampleQuestions: Question[] = [
  {
    id: 'q1',
    type: 'essay',
    subject: 'គណិតវិទ្យា',
    gradeLevel: 'ថ្នាក់ទី ១២',
    question: 'គណនាលីមីត',
    options: [],
    correctIndex: 0,
    explanation: '3',
    categoryId: 'cat1',
    status: 'unlearned',
    attempts: 0,
    correctCount: 0,
    createdAtMs: 1,
  },
  {
    id: 'q2',
    type: 'essay',
    subject: 'រូបវិទ្យា',
    question: 'គណនាកម្លាំង',
    options: [],
    correctIndex: 0,
    explanation: 'F=ma',
    categoryId: 'cat1',
    status: 'unlearned',
    attempts: 0,
    correctCount: 0,
    createdAtMs: 2,
  },
];

test('buildSessionSheetMetas enumerates all pages per question accurately', () => {
  const metas = buildSessionSheetMetas(sampleQuestions, { q1: 3, q2: 1 });
  assert.equal(metas.length, 4);
  assert.equal(metas[0].key, makeSheetKey('q1', 0));
  assert.equal(metas[2].pageIndex, 2);
  assert.equal(metas[2].totalPagesInQuestion, 3);
  assert.equal(metas[3].questionId, 'q2');
  assert.equal(metas[3].totalPagesInQuestion, 1);
});

test('filterSheetsByScope handles current, selected, and all scopes properly', () => {
  const metas = buildSessionSheetMetas(sampleQuestions, { q1: 2, q2: 2 });

  const currentOnly = filterSheetsByScope(metas, 'current', 'q1', 1, []);
  assert.equal(currentOnly.length, 1);
  assert.equal(currentOnly[0].key, makeSheetKey('q1', 1));

  const selected = filterSheetsByScope(metas, 'selected', 'q1', 0, [
    makeSheetKey('q1', 0),
    makeSheetKey('q2', 1),
  ]);
  assert.equal(selected.length, 2);
  assert.deepEqual(
    selected.map((s) => s.key),
    ['q1::0', 'q2::1']
  );

  const all = filterSheetsByScope(metas, 'all', 'q1', 0, []);
  assert.equal(all.length, 4);
});

test('computeContainedImageRect fits aspect ratios symmetrically inside target box', () => {
  const rect = computeContainedImageRect(1000, 500, 500, 500);
  assert.equal(rect.width, 500);
  assert.equal(rect.height, 250);
  assert.equal(rect.x, 0);
  assert.equal(rect.y, 125);
});

test('buildExportFilename outputs expected extension for single and multi-page exports', () => {
  assert.equal(buildExportFilename('pdf', 'all', 4, 100), 'ExamPrep_AllPages_100.pdf');
  assert.equal(buildExportFilename('docx', 'selected', 2, 100), 'ExamPrep_SelectedPages_100.docx');
  assert.equal(buildExportFilename('pptx', 'current', 1, 100), 'ExamPrep_CurrentPage_100.pptx');
  assert.equal(buildExportFilename('jpg', 'current', 1, 100), 'ExamPrep_CurrentPage_100.jpg');
  assert.equal(buildExportFilename('jpg', 'all', 3, 100), 'ExamPrep_AllPages_100_JPG.zip');
  assert.equal(buildExportFilename('png', 'selected', 2, 100), 'ExamPrep_SelectedPages_100_PNG.zip');
});

test('base64ToUint8Array decodes data URL payloads accurately', () => {
  const bytes = base64ToUint8Array('data:image/png;base64,AQIDBA==');
  assert.deepEqual(Array.from(bytes), [1, 2, 3, 4]);
});
