import test from 'node:test';
import assert from 'node:assert/strict';
import type { Question } from '../types/exam';
import {
  PAPER_DATA_SCRIPT_ID,
  PAPER_FILE_FORMAT,
  buildPaperFileFilename,
  hydrateWorkspaceFromPaperFile,
  parsePaperWorkspaceFile,
  serializePaperWorkspaceFile,
  serializePaperWorkspaceHtmlFile,
} from './paperFile';

const baseQuestion: Question = {
  id: 'q_essay_1',
  type: 'essay',
  subject: 'គណិតវិទ្យា',
  gradeLevel: 'ថ្នាក់ទី ១២',
  categoryId: 'cat_bacii',
  question: 'គណនាអាំងតេក្រាលកំណត់',
  options: [],
  correctIndex: -1,
  explanation: 'x^2/2',
  status: 'unlearned',
  attempts: 0,
  correctCount: 0,
};

test('serializePaperWorkspaceFile and parsePaperWorkspaceFile preserve editable Word, elements, drawings, and edits', () => {
  const jsonText = serializePaperWorkspaceFile({
    paperStyle: 'paper-khmer-notebook',
    paperSize: 'a4-portrait',
    activeQuestionIndex: 0,
    activePageIndex: 1,
    sheets: [
      {
        questionId: 'q_essay_1',
        questionIndex: 0,
        pageIndex: 0,
        subject: 'គណិតវិទ្យា',
        gradeLevel: 'ថ្នាក់ទី ១២',
        questionText: 'គណនាអាំងតេក្រាលកំណត់',
        drawingDataUrl: 'data:image/png;base64,AAAA',
        elements: [
          {
            id: 'tb_1',
            type: 'textbox',
            x: 100,
            y: 60,
            width: 240,
            height: 60,
            text: 'កំណត់ចំណាំ',
            fontFamily: 'khmer-battambang',
            fontSize: 18,
            color: '#2563eb',
            bold: true,
            italic: false,
            underline: false,
            align: 'left',
            boxed: true,
          },
        ],
        wordBlocks: [
          {
            id: 'blk_1',
            align: 'left',
            lineHeight: 1.5,
            listType: 'none',
            indent: 0,
            runs: [{ text: 'ដំណោះស្រាយ៖ ', bold: true }],
          },
        ],
      },
      {
        questionId: 'q_essay_1',
        questionIndex: 0,
        pageIndex: 1,
        subject: 'គណិតវិទ្យា',
        questionText: 'គណនាអាំងតេក្រាលកំណត់',
        elements: [
          {
            id: 'tbl_1',
            type: 'table',
            x: 80,
            y: 80,
            width: 300,
            rows: 2,
            cols: 2,
            cells: [
              ['x', 'y'],
              ['1', '2'],
            ],
            fontFamily: 'khmer-siemreap',
            fontSize: 14,
            color: '#0f172a',
            headerRow: true,
          },
        ],
        wordBlocks: [],
      },
    ],
  });

  // Simulate user editing the JSON file before re-importing
  const editedObj = JSON.parse(jsonText);
  editedObj.sheets[0].wordBlocks[0].runs[0].text = 'ដំណោះស្រាយថ្មីដែលបានកែប្រែ';
  editedObj.sheets[0].elements[0].text = 'កែប្រែ TextBox';

  const parsed = parsePaperWorkspaceFile(JSON.stringify(editedObj));
  assert.equal(parsed.format, PAPER_FILE_FORMAT);
  assert.equal(parsed.paperStyle, 'paper-khmer-notebook');
  assert.equal(parsed.paperSize, 'a4-portrait');
  assert.equal(parsed.sheets.length, 2);

  const hydrated = hydrateWorkspaceFromPaperFile(parsed, [baseQuestion]);
  assert.equal(hydrated.questions.length, 1);
  assert.equal(hydrated.pageCounts.q_essay_1, 2);
  assert.equal(hydrated.activePageIndex, 1);
  assert.equal(
    hydrated.pageDrawings.q_essay_1?.[0],
    'data:image/png;base64,AAAA'
  );
  assert.equal(
    hydrated.pageWordDocs['q_essay_1::0']?.[0].runs[0].text,
    'ដំណោះស្រាយថ្មីដែលបានកែប្រែ'
  );
  assert.equal(
    hydrated.pageElements['q_essay_1::0']?.[0].type,
    'textbox'
  );
  if (hydrated.pageElements['q_essay_1::0']?.[0].type === 'textbox') {
    assert.equal(
      hydrated.pageElements['q_essay_1::0'][0].text,
      'កែប្រែ TextBox'
    );
  }
  assert.equal(hydrated.pageElements['q_essay_1::1']?.[0].type, 'table');
});

test('hydrateWorkspaceFromPaperFile synthesizes questions cleanly when imported onto another device', () => {
  const jsonText = serializePaperWorkspaceFile({
    paperStyle: 'paper-grid',
    paperSize: 'a4-landscape',
    activeQuestionIndex: 0,
    activePageIndex: 0,
    sheets: [
      {
        questionId: 'remote_q_99',
        questionIndex: 0,
        pageIndex: 0,
        subject: 'រូបវិទ្យា',
        gradeLevel: 'ថ្នាក់ទី ១១',
        questionText: 'សំណួរពីឧបករណ៍ផ្សេង',
        elements: [],
        wordBlocks: [
          {
            id: 'w1',
            align: 'left',
            lineHeight: 1.5,
            listType: 'none',
            indent: 0,
            runs: [{ text: 'F = m × a' }],
          },
        ],
      },
    ],
  });

  const parsed = parsePaperWorkspaceFile(jsonText);
  const hydrated = hydrateWorkspaceFromPaperFile(parsed, []);
  assert.equal(hydrated.questions.length, 1);
  assert.equal(hydrated.questions[0].id, 'remote_q_99');
  assert.equal(hydrated.questions[0].subject, 'រូបវិទ្យា');
  assert.equal(
    hydrated.pageWordDocs['remote_q_99::0']?.[0].runs[0].text,
    'F = m × a'
  );
});

test('serializePaperWorkspaceHtmlFile produces browser-viewable HTML with lossless re-import & XSS safety', () => {
  const html = serializePaperWorkspaceHtmlFile({
    paperStyle: 'paper-exam',
    paperSize: 'a4-portrait',
    activeQuestionIndex: 0,
    activePageIndex: 0,
    pageWidth: 794,
    pageHeight: 1123,
    sheets: [
      {
        questionId: 'q_essay_1',
        questionIndex: 0,
        pageIndex: 0,
        subject: 'រូបវិទ្យា',
        gradeLevel: 'ថ្នាក់ទី ១២',
        questionText: 'សរសេររូបមន្ត </script><script>alert(1)</script>',
        drawingDataUrl: 'data:image/png;base64,BBBB',
        elements: [
          {
            id: 'tb_html_1',
            type: 'textbox',
            x: 120,
            y: 90,
            width: 240,
            height: 60,
            text: 'TextBox <test>',
            fontFamily: 'khmer-muollight',
            fontSize: 18,
            color: '#1d4ed8',
            bold: true,
            italic: false,
            underline: true,
            align: 'center',
            boxed: true,
          },
        ],
        wordBlocks: [
          {
            id: 'wb_html_1',
            align: 'left',
            lineHeight: 1.5,
            listType: 'none',
            indent: 0,
            runs: [{ text: 'ដំណោះស្រាយលើក្រដាសប្រឡង', fontSize: 16, bold: true }],
          },
        ],
      },
    ],
  });

  assert.ok(html.startsWith('<!DOCTYPE html>'));
  assert.ok(html.includes(`id="${PAPER_DATA_SCRIPT_ID}"`));
  assert.ok(html.includes('paper-exam'));
  assert.ok(html.includes('ដំណោះស្រាយលើក្រដាសប្រឡង'));
  assert.ok(html.includes('line-height:30px'));
  assert.ok(html.includes('margin:0;'));
  assert.ok(!html.includes('<script>alert(1)</script>'));

  const reparsed = parsePaperWorkspaceFile(html);
  assert.equal(reparsed.paperStyle, 'paper-exam');
  assert.equal(reparsed.sheets[0].questionText, 'សរសេររូបមន្ត </script><script>alert(1)</script>');
  assert.equal(reparsed.sheets[0].wordBlocks[0].runs[0].text, 'ដំណោះស្រាយលើក្រដាសប្រឡង');
  assert.equal(reparsed.sheets[0].drawingDataUrl, 'data:image/png;base64,BBBB');
  assert.equal(reparsed.sheets[0].elements.length, 1);
});

test('parsePaperWorkspaceFile rejects invalid JSON or wrong file formats', () => {
  assert.throws(() => parsePaperWorkspaceFile('not-json'));
  assert.throws(() => parsePaperWorkspaceFile('<html><body>No payload</body></html>'));
  assert.throws(() =>
    parsePaperWorkspaceFile(JSON.stringify({ format: 'other', version: 1, sheets: [] }))
  );
  assert.ok(buildPaperFileFilename('all', 123).endsWith('.smartpaper.html'));
});

test('serializePaperWorkspaceHtmlFile preserves cropped, rotated, rounded, and bordered image attributes', () => {
  const html = serializePaperWorkspaceHtmlFile({
    paperStyle: 'paper-lined',
    paperSize: 'a4-portrait',
    activeQuestionIndex: 0,
    activePageIndex: 0,
    sheets: [
      {
        questionId: 'q_essay_1',
        questionIndex: 0,
        pageIndex: 0,
        subject: 'គណិតវិទ្យា',
        questionText: 'តេស្តរូបភាព',
        elements: [
          {
            id: 'img_styled_1',
            type: 'image',
            x: 60,
            y: 80,
            width: 240,
            height: 180,
            src: 'data:image/png;base64,AAAA',
            aspectRatio: 4 / 3,
            naturalWidth: 800,
            naturalHeight: 600,
            crop: { x: 0.1, y: 0.1, width: 0.75, height: 0.8 },
            rotation: -90,
            borderRadius: 24,
            borderWidth: 6,
            borderColor: '#2563eb',
            borderStyle: 'dashed',
          },
        ],
        wordBlocks: [],
      },
    ],
  });

  assert.ok(html.includes('rotate(-90deg)'));
  assert.ok(html.includes('border:6px dashed #2563eb'));
  assert.ok(html.includes('border-radius:24px'));

  const reparsed = parsePaperWorkspaceFile(html);
  const el = reparsed.sheets[0].elements[0];
  assert.equal(el.type, 'image');
  if (el.type === 'image') {
    assert.deepEqual(el.crop, { x: 0.1, y: 0.1, width: 0.75, height: 0.8 });
    assert.equal(el.rotation, -90);
    assert.equal(el.borderRadius, 24);
    assert.equal(el.borderWidth, 6);
    assert.equal(el.borderColor, '#2563eb');
    assert.equal(el.borderStyle, 'dashed');
    assert.equal(el.naturalWidth, 800);
    assert.equal(el.naturalHeight, 600);
  }
});
