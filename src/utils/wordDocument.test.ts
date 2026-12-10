import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDocxParagraphsFromWordBlocks,
  createEmptyWordBlock,
  getPaperGridMetrics,
  getRuledRowHeightPx,
  getWordPageInsets,
  matchKhmerFontIdFromCss,
  normalizeCssColorToHex,
  normalizeWordBlocks,
  shiftPageWordDocsOnDelete,
  wordBlocksHaveContent,
} from './wordDocument';
import type { WordParagraphBlock } from '../types/exam';
import { makePageElementsKey } from './paperElements';

test('getWordPageInsets and getPaperGridMetrics align cleanly across all paper styles', () => {
  const nb = getPaperGridMetrics('paper-khmer-notebook', 794, 16);
  assert.equal(nb.left, 96);
  assert.equal(nb.top, 40);
  assert.equal(nb.pitchPx, 40);
  assert.equal(nb.rowHeightPx, 40);

  const exam = getPaperGridMetrics('paper-exam', 794, 16);
  assert.equal(exam.left, 62);
  assert.equal(exam.top, 28);
  assert.equal(exam.pitchPx, 30);
  assert.equal(exam.rowHeightPx, 30);

  const lined = getPaperGridMetrics('paper-lined', 794, 16);
  assert.equal(lined.top, 32);
  assert.equal(lined.rowHeightPx, 32);

  const grid = getPaperGridMetrics('paper-grid', 794, 16);
  assert.equal(grid.left, 48);
  assert.equal(grid.top, 24);
  assert.equal(grid.rowHeightPx, 24);

  const dotted = getPaperGridMetrics('paper-dotted', 794, 16);
  assert.equal(dotted.top, 20);
  assert.equal(dotted.rowHeightPx, 40);

  const blank = getWordPageInsets('paper-blank', 794);
  assert.equal(blank.left, 38);

  // Larger font sizes step in integer multiples of the paper pitch
  assert.equal(getRuledRowHeightPx('paper-exam', 24), 60);
  assert.equal(getRuledRowHeightPx('paper-khmer-notebook', 30), 80);
  assert.equal(getRuledRowHeightPx('paper-lined', 24), 64);
  assert.equal(getRuledRowHeightPx('paper-grid', 24), 48);
});

test('wordBlocksHaveContent and normalizeWordBlocks preserve formatting safely', () => {
  const empty = createEmptyWordBlock();
  assert.equal(wordBlocksHaveContent([empty]), false);

  const filled: WordParagraphBlock = {
    ...empty,
    align: 'center',
    listType: 'number',
    indent: 9,
    runs: [
      {
        text: 'ប្រឡងបាក់ឌុប',
        fontFamily: 'khmer-muollight',
        fontSize: 300,
        bold: true,
        color: '#1d4ed8',
      },
    ],
  };
  assert.equal(wordBlocksHaveContent([filled]), true);
  const normalized = normalizeWordBlocks([filled], {
    fontFamily: 'khmer-battambang',
    fontSize: 16,
    color: '#0f172a',
  });
  assert.equal(normalized[0].indent, 4);
  assert.equal(normalized[0].runs[0].fontSize, 160);
  assert.equal(normalized[0].runs[0].bold, true);
  assert.equal(normalized[0].align, 'center');
});

test('shiftPageWordDocsOnDelete shifts subsequent page Word documents cleanly', () => {
  const b0 = [createEmptyWordBlock()];
  b0[0].runs[0].text = 'Page 0';
  const b1 = [createEmptyWordBlock()];
  b1[0].runs[0].text = 'Page 1';
  const b2 = [createEmptyWordBlock()];
  b2[0].runs[0].text = 'Page 2';

  const shifted = shiftPageWordDocsOnDelete(
    {
      [makePageElementsKey('q1', 0)]: b0,
      [makePageElementsKey('q1', 1)]: b1,
      [makePageElementsKey('q1', 2)]: b2,
    },
    'q1',
    1,
    3
  );
  assert.equal(shifted[makePageElementsKey('q1', 0)]?.[0].runs[0].text, 'Page 0');
  assert.equal(shifted[makePageElementsKey('q1', 1)]?.[0].runs[0].text, 'Page 2');
  assert.equal(shifted[makePageElementsKey('q1', 2)], undefined);
});

test('matchKhmerFontIdFromCss, normalizeCssColorToHex, and buildDocxParagraphsFromWordBlocks produce native Word paragraphs', () => {
  assert.equal(matchKhmerFontIdFromCss('"Khmer OS Muol Light", serif'), 'khmer-muollight');
  assert.equal(matchKhmerFontIdFromCss('"OpenSchool", sans-serif'), 'openschool');
  assert.equal(normalizeCssColorToHex('rgb(15, 23, 42)'), '#0f172a');
  assert.equal(normalizeCssColorToHex('#abc'), '#aabbcc');
  assert.equal(normalizeCssColorToHex('', '#112233'), '#112233');
  const paras = buildDocxParagraphsFromWordBlocks([
    {
      id: 'p1',
      align: 'center',
      lineHeight: 1.5,
      listType: 'bullet',
      indent: 1,
      runs: [
        {
          text: 'មេរៀនទី ១',
          fontFamily: 'khmer-muollight',
          fontSize: 24,
          color: '#1e293b',
          bold: true,
          underline: true,
        },
      ],
    },
  ]);
  assert.equal(paras.length, 1);
});
