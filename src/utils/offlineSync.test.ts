import assert from 'node:assert/strict';
import test from 'node:test';
import type { GeneralWorkDocument, GeneralWorkLibraryState, Question } from '../types/exam';
import {
  MAX_CLOUD_GENERAL_DOC_BYTES,
  dedupeSyncQueue,
  enqueueSyncOp,
  isOfflineOrTransientError,
  mergeCategories,
  mergeGeneralLibraries,
  mergeQuestions,
  mergeUserProgress,
  prepareGeneralDocForCloudSync,
  type PendingSyncOp,
} from './offlineSync';

test('isOfflineOrTransientError distinguishes network errors from permission errors', () => {
  assert.equal(
    isOfflineOrTransientError(new Error('Failed to get document because the client is offline.')),
    true
  );
  assert.equal(isOfflineOrTransientError(new Error('unavailable: backend unreachable')), true);
  assert.equal(
    isOfflineOrTransientError(new Error('Missing or insufficient permissions.')),
    false
  );
  assert.equal(isOfflineOrTransientError(new Error('permission-denied')), false);
});

test('mergeUserProgress preserves offline attempts and higher stats without wiping progress', () => {
  const local = {
    stats: { totalAnswered: 12, totalCorrect: 9 },
    settings: { soundEnabled: false, darkMode: true },
    questionStates: {
      q1: { status: 'learned' as const, attempts: 3, correctCount: 3 },
      q2: { status: 'review' as const, attempts: 2, correctCount: 0 },
    },
    updatedAtMs: 2000,
  };
  const cloud = {
    stats: { totalAnswered: 8, totalCorrect: 6 },
    settings: { soundEnabled: true, darkMode: false },
    questionStates: {
      q1: { status: 'review' as const, attempts: 1, correctCount: 0 },
      q3: { status: 'learned' as const, attempts: 4, correctCount: 4 },
    },
    updatedAtMs: 1000,
  };

  const { merged, needsCloudPush } = mergeUserProgress(local, cloud, true);
  assert.equal(needsCloudPush, true);
  assert.equal(merged.stats.totalAnswered, 12);
  assert.equal(merged.stats.totalCorrect, 9);
  assert.equal(merged.settings.darkMode, true);
  assert.equal(merged.questionStates.q1.status, 'learned');
  assert.equal(merged.questionStates.q1.attempts, 3);
  assert.equal(merged.questionStates.q2.status, 'review');
  assert.equal(merged.questionStates.q3.status, 'learned');
});

test('mergeCategories and mergeQuestions retain offline items and skip pending deletes', () => {
  const cats = mergeCategories(
    [
      { id: 'cat_local', name: 'Local' },
      { id: 'cat_del', name: 'Deleted' },
    ],
    [{ id: 'cat_cloud', name: 'Cloud' }],
    ['cat_del']
  );
  assert.deepEqual(
    cats.map((c) => c.id),
    ['cat_cloud', 'cat_local']
  );

  const localQ: Question = {
    id: 'q_local',
    type: 'mcq',
    subject: 'គណិត',
    categoryId: 'cat_local',
    question: '2+2?',
    options: ['3', '4'],
    correctIndex: 1,
    explanation: '',
    status: 'learned',
    attempts: 2,
    correctCount: 2,
  };
  const mergedQs = mergeQuestions(
    [localQ],
    [
      {
        id: 'q_cloud',
        type: 'mcq',
        subject: 'រូប',
        categoryId: 'cat_cloud',
        question: 'F=?',
        options: ['ma', 'mv'],
        correctIndex: 0,
        explanation: '',
      },
    ],
    { q_cloud: { status: 'review', attempts: 1, correctCount: 0 } }
  );
  assert.equal(mergedQs.length, 2);
  assert.equal(mergedQs.find((q) => q.id === 'q_local')?.status, 'learned');
  assert.equal(mergedQs.find((q) => q.id === 'q_cloud')?.status, 'review');
});

test('mergeGeneralLibraries keeps offline-created docs and picks newer updatedAtMs', () => {
  const makeDoc = (id: string, title: string, updatedAtMs: number): GeneralWorkDocument => ({
    id,
    folderId: 'folder_default',
    title,
    sectionCount: 1,
    pageCount: 1,
    createdAtMs: 100,
    updatedAtMs,
    session: {
      mode: 'pen_general',
      workspaceMode: 'general',
      folderId: 'folder_default',
      generalDocId: id,
      questionIds: ['s1'],
      currentIndex: 0,
      showSolution: false,
      pageCounts: { s1: 1 },
      activePageIndex: 0,
      paperStyle: 'paper-lined',
      remainingSeconds: 0,
      savedAtMs: updatedAtMs,
    },
  });

  const local: GeneralWorkLibraryState = {
    folders: [
      { id: 'folder_default', name: 'ទូទៅ', color: 'indigo', createdAtMs: 1, updatedAtMs: 1 },
      { id: 'f_local', name: 'Local Folder', color: 'emerald', createdAtMs: 1, updatedAtMs: 50 },
    ],
    documents: [
      makeDoc('doc_shared', 'Newer Local', 500),
      makeDoc('doc_local', 'Offline Only', 300),
    ],
  };

  const cloud: GeneralWorkLibraryState = {
    folders: [
      { id: 'folder_default', name: 'ទូទៅ', color: 'indigo', createdAtMs: 1, updatedAtMs: 1 },
    ],
    documents: [
      makeDoc('doc_shared', 'Older Cloud', 200),
      makeDoc('doc_cloud', 'Cloud Only', 400),
    ],
  };

  const res = mergeGeneralLibraries(local, cloud);
  assert.equal(res.merged.documents.length, 3);
  assert.equal(res.merged.documents.find((d) => d.id === 'doc_shared')?.title, 'Newer Local');
  assert.deepEqual(
    res.foldersToPush.map((f) => f.id),
    ['f_local']
  );
  assert.deepEqual(
    res.docsToPush.map((d) => d.id).sort(),
    ['doc_local', 'doc_shared']
  );
});

test('prepareGeneralDocForCloudSync strips oversized drawings while keeping metadata intact', () => {
  const hugeDrawing = `data:image/png;base64,${'A'.repeat(MAX_CLOUD_GENERAL_DOC_BYTES + 10000)}`;
  const doc: GeneralWorkDocument = {
    id: 'doc_huge',
    folderId: 'folder_default',
    title: 'Big Drawing',
    sectionCount: 1,
    pageCount: 1,
    createdAtMs: 1,
    updatedAtMs: 2,
    session: {
      mode: 'pen_general',
      workspaceMode: 'general',
      questionIds: ['s1'],
      currentIndex: 0,
      showSolution: false,
      pageCounts: { s1: 1 },
      activePageIndex: 0,
      paperStyle: 'paper-blank',
      pageDrawings: { s1: { 0: hugeDrawing } },
      remainingSeconds: 0,
      savedAtMs: 2,
    },
  };

  const prepared = prepareGeneralDocForCloudSync(doc);
  assert.equal(prepared.payloadStrippedMedia, true);
  assert.ok(prepared.payloadJson.length <= MAX_CLOUD_GENERAL_DOC_BYTES);
  assert.equal(prepared.title, 'Big Drawing');
});

test('enqueueSyncOp and dedupeSyncQueue collapse redundant operations per entity', () => {
  let queue: PendingSyncOp[] = [];
  queue = enqueueSyncOp(queue, { id: '1', kind: 'progress', createdAtMs: 10 });
  queue = enqueueSyncOp(queue, { id: '2', kind: 'progress', createdAtMs: 20 });
  queue = enqueueSyncOp(queue, {
    id: '3',
    kind: 'category-upsert',
    categoryId: 'c1',
    category: { id: 'c1', name: 'A' },
    createdAtMs: 30,
  });
  queue = enqueueSyncOp(queue, {
    id: '4',
    kind: 'category-delete',
    categoryId: 'c1',
    createdAtMs: 40,
  });
  const deduped = dedupeSyncQueue(queue);
  assert.equal(deduped.length, 2);
  assert.equal(deduped[0].kind, 'progress');
  assert.equal(deduped[1].kind, 'category-delete');
});
