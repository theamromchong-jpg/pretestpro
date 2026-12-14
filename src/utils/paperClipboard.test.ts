import assert from 'node:assert/strict';
import test from 'node:test';
import type { PaperImageElement, PaperTextBoxElement } from '../types/exam.ts';
import {
  createImageElement,
  createTableElement,
  createTextBoxElement,
} from './paperElements.ts';
import {
  applyFormatToElement,
  applyFormatToElements,
  copySelectedElements,
  extractFormatFromElement,
  extractFormatFromWordState,
  moveSelectedElements,
  pasteCopiedElements,
  toggleElementSelection,
} from './paperClipboard.ts';

test('copySelectedElements and pasteCopiedElements clone 1, 2, or N elements with fresh IDs and stepped offsets', () => {
  const tb1 = createTextBoxElement({ x: 40, y: 60, text: 'ប្រអប់ទី ១', color: '#dc2626' });
  const tbl1 = createTableElement({ x: 120, y: 180, rows: 2, cols: 3 });
  const img1 = createImageElement({
    x: 260,
    y: 120,
    src: 'data:image/png;base64,AAA',
    naturalWidth: 400,
    naturalHeight: 300,
  });

  const all = [tb1, tbl1, img1];

  // Copy 2 elements (textbox + table)
  const copiedTwo = copySelectedElements(all, [tb1.id, tbl1.id]);
  assert.equal(copiedTwo.length, 2);
  assert.notEqual(copiedTwo[0].id, tb1.id);
  assert.notEqual(copiedTwo[1].id, tbl1.id);

  // Paste step 1 and step 2 produce distinct IDs and shifted positions
  const paste1 = pasteCopiedElements(copiedTwo, {
    pasteStep: 1,
    maxWidth: 1000,
    maxHeight: 800,
  });
  const paste2 = pasteCopiedElements(copiedTwo, {
    pasteStep: 2,
    maxWidth: 1000,
    maxHeight: 800,
  });
  assert.equal(paste1.pasted.length, 2);
  assert.equal(paste1.selectedIds.length, 2);
  assert.notEqual(paste1.pasted[0].id, paste2.pasted[0].id);
  assert.equal(paste1.pasted[0].x, tb1.x + 24);
  assert.equal(paste2.pasted[0].x, tb1.x + 48);

  // Deep clone verification on table cells
  if (paste1.pasted[1].type === 'table' && tbl1.type === 'table') {
    paste1.pasted[1].cells[0][0] = 'កែប្រែ';
    assert.notEqual(tbl1.cells[0][0], 'កែប្រែ');
  }

  // Copy 3 elements including image
  const copiedAll = copySelectedElements(all, [tb1.id, tbl1.id, img1.id]);
  assert.equal(copiedAll.length, 3);
  const pasteAll = pasteCopiedElements(copiedAll, { pasteStep: 1 });
  assert.equal(pasteAll.pasted.length, 3);
});

test('extractFormatFromElement and applyFormatToElements apply styles across textboxes, tables, and Word without mutating unrelated fields', () => {
  const sourceBox: PaperTextBoxElement = {
    ...createTextBoxElement({
      x: 50,
      y: 50,
      text: 'គំរូ',
      fontFamily: 'khmer-muollight',
      fontSize: 28,
      color: '#2563eb',
      boxed: false,
    }),
    bold: true,
    italic: true,
    underline: true,
    align: 'center',
  };

  const targetBox1 = createTextBoxElement({ x: 200, y: 100, text: 'គោលដៅ ១', fontSize: 16 });
  const targetBox2 = createTextBoxElement({ x: 200, y: 200, text: 'គោលដៅ ២', fontSize: 14 });
  const targetTable = createTableElement({
    x: 300,
    y: 300,
    rows: 2,
    cols: 2,
    fontSize: 14,
    color: '#0f172a',
  });
  const targetImage: PaperImageElement = {
    ...createImageElement({
      x: 400,
      y: 400,
      src: 'data:image/png;base64,IMG',
      naturalWidth: 200,
      naturalHeight: 200,
    }),
    borderWidth: 2,
  };

  const fmt = extractFormatFromElement(sourceBox);
  const result = applyFormatToElements(
    [targetBox1, targetBox2, targetTable, targetImage],
    [targetBox1.id, targetBox2.id, targetTable.id, targetImage.id],
    fmt,
    1120
  );

  // Textbox x2 + Table x1 updated; Image skipped cleanly because text format doesn't apply to image
  assert.equal(result.updatedCount, 3);
  const updated1 = result.nextElements[0];
  const updated2 = result.nextElements[1];
  const updatedTbl = result.nextElements[2];
  const untouchedImg = result.nextElements[3];

  assert.equal(updated1.type, 'textbox');
  if (updated1.type === 'textbox') {
    assert.equal(updated1.text, 'គោលដៅ ១');
    assert.equal(updated1.fontFamily, 'khmer-muollight');
    assert.equal(updated1.fontSize, 28);
    assert.equal(updated1.color, '#2563eb');
    assert.equal(updated1.bold, true);
    assert.equal(updated1.italic, true);
    assert.equal(updated1.underline, true);
    assert.equal(updated1.align, 'center');
    assert.equal(updated1.boxed, false);
  }
  assert.equal(updated2.type, 'textbox');
  if (updated2.type === 'textbox') {
    assert.equal(updated2.text, 'គោលដៅ ២');
    assert.equal(updated2.fontSize, 28);
  }
  if (updatedTbl.type === 'table') {
    assert.equal(updatedTbl.fontFamily, 'khmer-muollight');
    assert.equal(updatedTbl.fontSize, 28);
    assert.equal(updatedTbl.color, '#2563eb');
  }
  assert.strictEqual(untouchedImg, targetImage);
});

test('applyFormatToElement supports image border/radius/rotation copy format and Word -> TextBox justify mapping', () => {
  const srcImg: PaperImageElement = {
    ...createImageElement({
      x: 20,
      y: 20,
      src: 'data:image/png;base64,SRC',
      naturalWidth: 300,
      naturalHeight: 200,
    }),
    borderRadius: 24,
    borderWidth: 6,
    borderColor: '#16a34a',
    borderStyle: 'dashed',
    rotation: 90,
  };
  const dstImg: PaperImageElement = {
    ...createImageElement({
      x: 120,
      y: 120,
      src: 'data:image/png;base64,DST',
      naturalWidth: 500,
      naturalHeight: 400,
    }),
    borderRadius: 0,
    borderWidth: 0,
    borderColor: '#0f172a',
    borderStyle: 'solid',
    rotation: 0,
  };

  const imgFmt = extractFormatFromElement(srcImg);
  const styledImg = applyFormatToElement(dstImg, imgFmt);
  assert.equal(styledImg.type, 'image');
  if (styledImg.type === 'image') {
    assert.equal(styledImg.src, 'data:image/png;base64,DST');
    assert.equal(styledImg.borderRadius, 24);
    assert.equal(styledImg.borderWidth, 6);
    assert.equal(styledImg.borderColor, '#16a34a');
    assert.equal(styledImg.borderStyle, 'dashed');
    assert.equal(styledImg.rotation, 90);
  }

  // Word justify alignment maps cleanly to left on TextBox
  const wordFmt = extractFormatFromWordState({
    fontFamily: 'khmer-siemreap',
    fontSize: 22,
    color: '#7c3aed',
    bold: true,
    italic: false,
    underline: true,
    align: 'justify',
    lineHeight: 1.75,
  });
  const dstBox: PaperTextBoxElement = {
    ...createTextBoxElement({ x: 10, y: 10 }),
    align: 'right',
  };
  const styledBox = applyFormatToElement(dstBox, wordFmt);
  if (styledBox.type === 'textbox') {
    assert.equal(styledBox.fontFamily, 'khmer-siemreap');
    assert.equal(styledBox.fontSize, 22);
    assert.equal(styledBox.color, '#7c3aed');
    assert.equal(styledBox.align, 'left');
  }
});

test('toggleElementSelection and moveSelectedElements handle multi-select group drag cleanly', () => {
  let sel = toggleElementSelection([], 'a', false);
  assert.deepEqual(sel, ['a']);
  sel = toggleElementSelection(sel, 'b', true);
  assert.deepEqual(sel, ['a', 'b']);
  sel = toggleElementSelection(sel, 'a', true);
  assert.deepEqual(sel, ['b']);
  sel = toggleElementSelection(sel, null, false);
  assert.deepEqual(sel, []);

  const b1: PaperTextBoxElement = { ...createTextBoxElement({ x: 50, y: 60 }), id: 'e1' };
  const b2: PaperTextBoxElement = { ...createTextBoxElement({ x: 140, y: 200 }), id: 'e2' };
  const b3: PaperTextBoxElement = { ...createTextBoxElement({ x: 300, y: 300 }), id: 'e3' };

  const moved = moveSelectedElements(
    [b1, b2, b3],
    {
      e1: { x: 50, y: 60 },
      e2: { x: 140, y: 200 },
    },
    30,
    -20
  );

  assert.equal(moved[0].x, 80);
  assert.equal(moved[0].y, 40);
  assert.equal(moved[1].x, 170);
  assert.equal(moved[1].y, 180);
  assert.equal(moved[2].x, 300);
  assert.equal(moved[2].y, 300);
});
