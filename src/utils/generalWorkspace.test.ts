import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GENERAL_WORK_PRESETS,
  clampGeneralInitialPages,
  createGeneralWorkSection,
  createGeneralWorkWorkspace,
  formatPenSheetHeaderLabel,
  formatPenSheetShortLabel,
  formatSlideshowItemBadge,
  resolveGeneralDraftSummary,
} from './generalWorkspace.ts';
import { parseSavedSessionsMap } from './examLogic.ts';
import {
  hydrateWorkspaceFromPaperFile,
  parsePaperWorkspaceFile,
  serializePaperWorkspaceHtmlFile,
} from './paperFile.ts';

test('clampGeneralInitialPages enforces 1..30 bounds', () => {
  assert.equal(clampGeneralInitialPages('0'), 1);
  assert.equal(clampGeneralInitialPages('-5'), 1);
  assert.equal(clampGeneralInitialPages('abc'), 1);
  assert.equal(clampGeneralInitialPages(7.6), 8);
  assert.equal(clampGeneralInitialPages(55), 30);
});

test('createGeneralWorkSection produces non-exam section entries', () => {
  const sec1 = createGeneralWorkSection({
    title: 'កំណត់ត្រាប្រជុំប្រចាំសប្តាហ៍',
    sectionNumber: 1,
    nowMs: 1700000000000,
  });
  assert.equal(sec1.type, 'essay');
  assert.equal(sec1.subject, 'ការងារទូទៅ');
  assert.equal(sec1.categoryId, 'general_work');
  assert.equal(sec1.question, 'កំណត់ត្រាប្រជុំប្រចាំសប្តាហ៍');
  assert.equal(sec1.explanation, '');

  const sec2 = createGeneralWorkSection({ sectionNumber: 2, nowMs: 1700000000001 });
  assert.equal(sec2.question, 'ផ្នែកការងារទី 2');
});

test('createGeneralWorkWorkspace initializes requested pages and paper config', () => {
  const slidePreset = GENERAL_WORK_PRESETS.find((p) => p.id === 'presentation');
  assert.ok(slidePreset);

  const ws = createGeneralWorkWorkspace({
    title: 'ស្លាយប្រចាំខែ',
    initialPages: 4,
    paperStyle: slidePreset.paperStyle,
    paperSize: slidePreset.paperSize,
    nowMs: 1700000000100,
  });

  assert.equal(ws.documents.length, 1);
  assert.equal(ws.documents[0].question, 'ស្លាយប្រចាំខែ');
  assert.equal(ws.pageCounts[ws.documents[0].id], 4);
  assert.equal(ws.paperStyle, 'paper-blank');
  assert.equal(ws.paperSize, 'a4-landscape');
});

test('resolveGeneralDraftSummary aggregates sections and total pages', () => {
  const sec1 = createGeneralWorkSection({ id: 'g1', title: 'ផែនការលក់', sectionNumber: 1 });
  const sec2 = createGeneralWorkSection({ id: 'g2', title: 'តារាងថវិកា', sectionNumber: 2 });
  const summary = resolveGeneralDraftSummary({
    mode: 'pen_general',
    workspaceMode: 'general',
    questionIds: ['g1', 'g2'],
    generalDocuments: [sec1, sec2],
    generalTitle: 'របាយការណ៍ប្រចាំត្រីមាស',
    currentIndex: 1,
    showSolution: false,
    pageCounts: { g1: 2, g2: 3 },
    activePageIndex: 0,
    paperStyle: 'paper-lined',
    remainingSeconds: 1800,
    savedAtMs: 1700000000200,
  });

  assert.deepEqual(summary, {
    title: 'របាយការណ៍ប្រចាំត្រីមាស',
    sectionCount: 2,
    totalPages: 5,
  });
});

test('General Work label helpers omit exam wording', () => {
  assert.equal(
    formatPenSheetHeaderLabel({
      questionIndex: 0,
      subject: 'ការងារទូទៅ',
      pageIndex: 1,
      totalPagesInQuestion: 3,
      workspaceMode: 'general',
    }),
    'ការងារទូទៅ · ផ្នែកទី 1 — ទំព័រ 2/3'
  );
  assert.equal(
    formatPenSheetShortLabel({
      questionIndex: 1,
      pageIndex: 0,
      totalPagesInQuestion: 2,
      workspaceMode: 'general',
    }),
    'ផ្នែកទី 2 • ទំព័រ 1/2'
  );
  assert.equal(formatSlideshowItemBadge(2, 0, 'general'), 'ស្លាយ 3 · ផ្នែក 1');
  assert.equal(formatSlideshowItemBadge(2, 0, 'study'), 'ស្លាយ 3 · លំហាត់ 1');
});

test('parseSavedSessionsMap keeps Study (pen) and General Work (pen_general) drafts separate', () => {
  const genDoc = createGeneralWorkSection({
    id: 'general_doc_1',
    title: 'កំណត់ត្រាការងារប្រចាំថ្ងៃ',
    sectionNumber: 1,
  });

  const payload = JSON.stringify({
    pen: {
      mode: 'pen',
      workspaceMode: 'study',
      questionIds: ['study_q_1'],
      currentIndex: 0,
      showSolution: true,
      pageCounts: { study_q_1: 1 },
      activePageIndex: 0,
      remainingSeconds: 1200,
      savedAtMs: 1700000001000,
    },
    pen_general: {
      mode: 'pen_general',
      workspaceMode: 'general',
      questionIds: ['general_doc_1'],
      generalDocuments: [genDoc],
      generalTitle: 'កំណត់ត្រាការងារប្រចាំថ្ងៃ',
      currentIndex: 0,
      showSolution: false,
      pageCounts: { general_doc_1: 2 },
      activePageIndex: 1,
      paperStyle: 'paper-grid',
      paperSize: 'a4-landscape',
      remainingSeconds: 1800,
      savedAtMs: 1700000002000,
    },
  });

  const parsed = parseSavedSessionsMap(payload);
  assert.ok(parsed.pen);
  assert.ok(parsed.pen_general);
  assert.equal(parsed.pen.workspaceMode, 'study');
  assert.deepEqual(parsed.pen.questionIds, ['study_q_1']);
  assert.equal(parsed.pen_general.mode, 'pen_general');
  assert.equal(parsed.pen_general.workspaceMode, 'general');
  assert.equal(parsed.pen_general.generalTitle, 'កំណត់ត្រាការងារប្រចាំថ្ងៃ');
  assert.equal(parsed.pen_general.generalDocuments?.[0]?.id, 'general_doc_1');
  assert.equal(parsed.pen_general.pageCounts.general_doc_1, 2);
});

test('smartpaper HTML export/import round-trips workspaceMode general cleanly', () => {
  const html = serializePaperWorkspaceHtmlFile({
    paperStyle: 'paper-lined',
    paperSize: 'a4-landscape',
    workspaceMode: 'general',
    activeQuestionIndex: 0,
    activePageIndex: 0,
    sheets: [
      {
        questionId: 'gen_sec_1',
        questionIndex: 0,
        pageIndex: 0,
        subject: 'ការងារទូទៅ',
        questionText: 'ផែនការសកម្មភាពប្រចាំខែ',
        elements: [],
        wordBlocks: [],
      },
    ],
    nowIso: '2026-12-11T00:00:00.000Z',
  });

  assert.match(html, /ផ្នែកទី 1/);
  assert.doesNotMatch(html, /លំហាត់ទី 1/);

  const parsedFile = parsePaperWorkspaceFile(html);
  assert.equal(parsedFile.workspaceMode, 'general');

  const hydrated = hydrateWorkspaceFromPaperFile(parsedFile, []);
  assert.equal(hydrated.workspaceMode, 'general');
  assert.equal(hydrated.questions[0].categoryId, 'general_work');
  assert.equal(hydrated.questions[0].question, 'ផែនការសកម្មភាពប្រចាំខែ');
});
