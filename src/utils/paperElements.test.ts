import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KHMER_FONT_OPTIONS,
  clampFontSize,
  computeScaledTextBoxDimensions,
  createImageElement,
  createTableElement,
  createTextBoxElement,
  getKhmerFontCss,
  makePageElementsKey,
  resizeTableGrid,
  shiftPageElementsOnDelete,
  updateTableCellText,
  wrapCanvasTextLines,
} from './paperElements';

test('clampFontSize supports wide custom range 8px..160px', () => {
  assert.equal(clampFontSize(2), 8);
  assert.equal(clampFontSize(42), 42);
  assert.equal(clampFontSize(120), 120);
  assert.equal(clampFontSize(300), 160);
  assert.equal(clampFontSize(NaN), 16);

  const bigBox = createTextBoxElement({ x: 20, y: 20, fontSize: 72 });
  assert.equal(bigBox.fontSize, 72);
  assert.ok(bigBox.height >= 160);

  const bigTable = createTableElement({ x: 20, y: 20, rows: 2, cols: 2, fontSize: 36 });
  assert.equal(bigTable.fontSize, 36);
});

test('computeScaledTextBoxDimensions expands multi-line Khmer textbox cleanly at 46px', () => {
  const tb = createTextBoxElement({
    x: 40,
    y: 40,
    fontSize: 16,
    text: 'មេរៀនទី ១៖\nអនុគមន៍អិចស្ប៉ូណង់ស្យែល',
  });
  const scaled = computeScaledTextBoxDimensions(tb, 46, 794);
  assert.ok(scaled.width > tb.width, 'width should expand for large font');
  assert.ok(scaled.width <= 794 - 40 - 16, 'width should stay inside A4 portrait paper');
  assert.ok(scaled.height >= 158, 'height must fit 2+ lines at 46px without clipping');
});

test('wrapCanvasTextLines splits unspaced Khmer phrases at grapheme boundaries within maxWidth', () => {
  const measure = (s: string) => s.length * 10;
  const wrapped = wrapCanvasTextLines(measure, 'មេរៀនទី១\nអនុគមន៍អិចស្ប៉ូណង់ស្យែល', 80);
  assert.ok(wrapped.length >= 3);
  assert.equal(wrapped[0], 'មេរៀនទី១');
  for (const line of wrapped) {
    assert.ok(measure(line) <= 80, `line "${line}" exceeds 80px`);
  }
});

test('KHMER_FONT_OPTIONS exposes Muol Light, Battambang, Siemreap, and OpenSchool fonts', () => {
  const labels = KHMER_FONT_OPTIONS.map((f) => f.label).join(' ');
  assert.match(labels, /Khmer OS Muol Light/);
  assert.match(labels, /Khmer OS Battambang/);
  assert.match(labels, /Khmer OS Siemreap/);
  assert.match(labels, /OpenSchool/);
  assert.match(getKhmerFontCss('khmer-muollight'), /Moul/);
  assert.match(getKhmerFontCss('khmer-battambang'), /Battambang/);
  assert.match(getKhmerFontCss('khmer-siemreap'), /Siemreap/);
  assert.match(getKhmerFontCss('openschool'), /OpenSchool/);
});

test('createTextBoxElement & createImageElement apply safe dimensions and aspect ratio', () => {
  const tb = createTextBoxElement({ x: 2, y: 4, fontFamily: 'khmer-muollight', text: 'សួស្តី' });
  assert.equal(tb.x, 8);
  assert.equal(tb.y, 8);
  assert.equal(tb.fontFamily, 'khmer-muollight');
  assert.equal(tb.text, 'សួស្តី');

  const img = createImageElement({
    x: 40,
    y: 50,
    src: 'data:image/png;base64,abc',
    naturalWidth: 800,
    naturalHeight: 400,
    maxInitialWidth: 300,
  });
  assert.equal(img.width, 300);
  assert.equal(img.height, 150);
  assert.equal(img.aspectRatio, 2);
});

test('createTableElement, updateTableCellText, and resizeTableGrid preserve existing cells', () => {
  const tbl0 = createTableElement({ x: 50, y: 60, rows: 2, cols: 2, fontFamily: 'openschool' });
  const tbl1 = updateTableCellText(tbl0, 0, 1, 'ចម្លើយ');
  const tbl2 = resizeTableGrid(tbl1, 3, 3);
  assert.equal(tbl2.rows, 3);
  assert.equal(tbl2.cols, 3);
  assert.equal(tbl2.cells[0][1], 'ចម្លើយ');
  assert.equal(tbl2.cells[2][2], '');

  const tblShrink = resizeTableGrid(tbl2, 1, 2);
  assert.equal(tblShrink.rows, 1);
  assert.equal(tblShrink.cols, 2);
  assert.equal(tblShrink.cells[0][1], 'ចម្លើយ');
});

test('shiftPageElementsOnDelete removes target page and shifts subsequent pages cleanly', () => {
  const tb0 = createTextBoxElement({ x: 10, y: 10, text: 'p0' });
  const tb1 = createTextBoxElement({ x: 10, y: 10, text: 'p1' });
  const tb2 = createTextBoxElement({ x: 10, y: 10, text: 'p2' });
  const other = createTextBoxElement({ x: 10, y: 10, text: 'other' });

  const initial = {
    [makePageElementsKey('q1', 0)]: [tb0],
    [makePageElementsKey('q1', 1)]: [tb1],
    [makePageElementsKey('q1', 2)]: [tb2],
    [makePageElementsKey('q2', 0)]: [other],
  };

  const shifted = shiftPageElementsOnDelete(initial, 'q1', 1, 3);
  assert.equal(shifted[makePageElementsKey('q1', 0)]?.[0].id, tb0.id);
  assert.equal(shifted[makePageElementsKey('q1', 1)]?.[0].id, tb2.id);
  assert.equal(shifted[makePageElementsKey('q1', 2)], undefined);
  assert.equal(shifted[makePageElementsKey('q2', 0)]?.[0].id, other.id);
});
