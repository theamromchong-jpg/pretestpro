import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KHMER_FONT_OPTIONS,
  clampFontSize,
  clampImageBorderRadius,
  clampImageBorderWidth,
  clampImageRotation,
  computeCroppedImageDimensions,
  computeScaledTextBoxDimensions,
  createImageElement,
  createTableElement,
  createTextBoxElement,
  getCroppedImageInnerCssStyle,
  getKhmerFontCss,
  hasActiveImageCrop,
  makePageElementsKey,
  normalizeImageCrop,
  resizeTableGrid,
  resolveEffectiveImageRadius,
  rotateImageAngle,
  sanitizeImageBorderStyle,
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
  assert.equal(img.naturalWidth, 800);
  assert.equal(img.naturalHeight, 400);
});

test('image crop, rotation, corner radius, and border utilities clamp and compute CSS accurately', () => {
  const baseImg = createImageElement({
    x: 40,
    y: 50,
    src: 'data:image/png;base64,abc',
    naturalWidth: 1000,
    naturalHeight: 800,
    maxInitialWidth: 300,
  });
  assert.equal(baseImg.width, 300);
  assert.equal(baseImg.height, 240);

  // Normalize out-of-bounds crops safely
  const clampedCrop = normalizeImageCrop({ x: -0.2, y: 0.95, width: 2, height: 0.01 });
  assert.equal(clampedCrop.x, 0);
  assert.ok(clampedCrop.y <= 0.92);
  assert.equal(clampedCrop.width, 1);
  assert.ok(clampedCrop.height >= 0.08);
  assert.equal(hasActiveImageCrop(normalizeImageCrop(null)), false);
  assert.equal(hasActiveImageCrop({ x: 0.1, y: 0, width: 0.7, height: 1 }), true);

  // Cropping 70% width (cutting off right margin) preserves height & scales width proportionally
  const cropped = computeCroppedImageDimensions({
    el: baseImg,
    nextCrop: { x: 0, y: 0, width: 0.7, height: 1 },
  });
  assert.equal(cropped.width, 210);
  assert.equal(cropped.height, 240);
  assert.ok(Math.abs(cropped.aspectRatio - (700 / 800)) < 0.001);

  // Inner CSS positioning aligns clipped area exact to crop fraction
  const css = getCroppedImageInnerCssStyle({ x: 0.2, y: 0.25, width: 0.5, height: 0.5 });
  assert.equal(css.width, '200.0000%');
  assert.equal(css.height, '200.0000%');
  assert.equal(css.transform, 'translate3d(-20.0000%, -25.0000%, 0)');

  // Rotation wrapping & border/radius clamping
  assert.equal(rotateImageAngle(90, 90), 180);
  assert.equal(rotateImageAngle(180, 90), -90);
  assert.equal(rotateImageAngle(-90, -90), -180);
  assert.equal(clampImageRotation(450), 90);
  assert.equal(clampImageBorderRadius(250), 160);
  assert.equal(clampImageBorderRadius(-5), 0);
  assert.equal(clampImageBorderWidth(30), 20);
  assert.equal(sanitizeImageBorderStyle('double'), 'double');
  assert.equal(sanitizeImageBorderStyle('unknown'), 'solid');
  assert.equal(resolveEffectiveImageRadius({ width: 100, height: 80, borderRadius: 120 }), 40);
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
