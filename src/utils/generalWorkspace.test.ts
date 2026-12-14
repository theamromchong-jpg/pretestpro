import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_GENERAL_FOLDER_ID,
  GENERAL_WORK_PRESETS,
  clampGeneralInitialPages,
  createEmptyGeneralLibrary,
  createGeneralFolder,
  createGeneralWorkSection,
  createGeneralWorkWorkspace,
  deleteGeneralDocument,
  deleteGeneralFolder,
  duplicateGeneralDocument,
  formatPenSheetHeaderLabel,
  formatPenSheetShortLabel,
  formatSlideshowItemBadge,
  getFolderDocumentCounts,
  moveGeneralDocument,
  normalizeGeneralLibrary,
  renameGeneralFolder,
  resolveGeneralDraftSummary,
  saveDocumentToGeneralLibrary,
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

test('General Work folders CRUD protects default folder and reassigns orphaned docs safely', () => {
  let lib = createEmptyGeneralLibrary(1000);
  assert.equal(lib.folders.length, 1);
  assert.equal(lib.folders[0].id, DEFAULT_GENERAL_FOLDER_ID);

  const created = createGeneralFolder(lib, {
    name: 'របាយការណ៍លក់',
    color: 'emerald',
    nowMs: 1100,
  });
  lib = created.nextState;
  assert.equal(lib.folders.length, 2);
  assert.equal(created.created.name, 'របាយការណ៍លក់');
  assert.equal(created.created.color, 'emerald');

  lib = renameGeneralFolder(lib, created.created.id, 'ផែនការប្រចាំឆ្នាំ', 1200);
  assert.equal(
    lib.folders.find((f) => f.id === created.created.id)?.name,
    'ផែនការប្រចាំឆ្នាំ'
  );

  const sec = createGeneralWorkSection({ id: 'doc_sec_1', title: 'ត្រីមាសទី១', sectionNumber: 1 });
  const saved = saveDocumentToGeneralLibrary(lib, {
    folderId: created.created.id,
    title: 'របាយការណ៍ត្រីមាសទី១',
    presetId: 'presentation',
    nowMs: 1300,
    session: {
      mode: 'pen_general',
      workspaceMode: 'general',
      questionIds: ['doc_sec_1'],
      generalDocuments: [sec],
      pageCounts: { doc_sec_1: 3 },
      paperStyle: 'paper-blank',
      currentIndex: 0,
      showSolution: false,
      activePageIndex: 0,
      remainingSeconds: 1800,
      savedAtMs: 1300,
    },
  });
  lib = saved.nextState;
  assert.equal(lib.documents.length, 1);
  assert.equal(lib.documents[0].folderId, created.created.id);
  assert.equal(lib.documents[0].pageCount, 3);

  // Attempting to delete default folder is a no-op
  const afterProtectedDelete = deleteGeneralFolder(lib, DEFAULT_GENERAL_FOLDER_ID, 1400);
  assert.equal(afterProtectedDelete.folders.length, 2);

  // Deleting custom folder preserves documents by reassigning to default folder
  lib = deleteGeneralFolder(lib, created.created.id, 1500);
  assert.equal(lib.folders.length, 1);
  assert.equal(lib.documents.length, 1);
  assert.equal(lib.documents[0].folderId, DEFAULT_GENERAL_FOLDER_ID);
  assert.equal(lib.documents[0].session.folderId, DEFAULT_GENERAL_FOLDER_ID);
});

test('saveDocumentToGeneralLibrary updates existing docs, moves, duplicates, deletes, and counts accurately', () => {
  let lib = createEmptyGeneralLibrary(2000);
  const f1 = createGeneralFolder(lib, { name: 'ការងារការិយាល័យ', nowMs: 2010 });
  lib = f1.nextState;
  const f2 = createGeneralFolder(lib, { name: 'ស្លាយប្រជុំ', nowMs: 2020 });
  lib = f2.nextState;

  const sec = createGeneralWorkSection({ id: 's1', title: 'កំណត់ហេតុ', sectionNumber: 1 });
  const firstSave = saveDocumentToGeneralLibrary(lib, {
    folderId: f1.created.id,
    title: 'កំណត់ហេតុប្រជុំ',
    nowMs: 2100,
    session: {
      mode: 'pen_general',
      workspaceMode: 'general',
      questionIds: ['s1'],
      generalDocuments: [sec],
      pageCounts: { s1: 2 },
      paperStyle: 'paper-lined',
      currentIndex: 0,
      showSolution: false,
      activePageIndex: 0,
      remainingSeconds: 1800,
      savedAtMs: 2100,
    },
  });
  lib = firstSave.nextState;
  const docId = firstSave.savedDoc.id;

  // Update same document id with extra pages
  const updatedSave = saveDocumentToGeneralLibrary(lib, {
    docId,
    folderId: f1.created.id,
    title: 'កំណត់ហេតុប្រជុំ កែសម្រួល',
    nowMs: 2200,
    session: {
      ...firstSave.savedDoc.session,
      pageCounts: { s1: 5 },
    },
  });
  lib = updatedSave.nextState;
  assert.equal(lib.documents.length, 1);
  assert.equal(lib.documents[0].title, 'កំណត់ហេតុប្រជុំ កែសម្រួល');
  assert.equal(lib.documents[0].pageCount, 5);

  // Move to second folder
  lib = moveGeneralDocument(lib, docId, f2.created.id, 2300);
  assert.equal(lib.documents[0].folderId, f2.created.id);

  // Duplicate
  const dup = duplicateGeneralDocument(lib, docId, 2400);
  lib = dup.nextState;
  assert.ok(dup.duplicated);
  assert.equal(lib.documents.length, 2);
  assert.notEqual(dup.duplicated.id, docId);
  assert.match(dup.duplicated.title, /ច្បាប់ចម្លង/);

  const counts = getFolderDocumentCounts(lib);
  assert.equal(counts[DEFAULT_GENERAL_FOLDER_ID], 0);
  assert.equal(counts[f1.created.id], 0);
  assert.equal(counts[f2.created.id], 2);

  // Delete duplicate
  lib = deleteGeneralDocument(lib, dup.duplicated.id);
  assert.equal(lib.documents.length, 1);
});

test('normalizeGeneralLibrary restores default folder and rescues invalid folder references', () => {
  const sec = createGeneralWorkSection({ id: 'n1', title: 'ឯកសារសង្គ្រោះ', sectionNumber: 1 });
  const normalized = normalizeGeneralLibrary(
    {
      folders: [],
      documents: [
        {
          id: 'orphan_doc',
          folderId: 'missing_folder',
          title: 'ឯកសារសង្គ្រោះ',
          session: {
            mode: 'pen_general',
            workspaceMode: 'general',
            questionIds: ['n1'],
            generalDocuments: [sec],
            pageCounts: { n1: 1 },
            currentIndex: 0,
            showSolution: false,
            activePageIndex: 0,
            remainingSeconds: 1800,
            savedAtMs: 3000,
          },
        },
      ],
    },
    3100
  );

  assert.equal(normalized.folders[0].id, DEFAULT_GENERAL_FOLDER_ID);
  assert.equal(normalized.documents[0].folderId, DEFAULT_GENERAL_FOLDER_ID);
  assert.equal(normalized.documents[0].session.generalDocId, 'orphan_doc');
});
