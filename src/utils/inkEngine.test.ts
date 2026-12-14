import test from 'node:test';
import assert from 'node:assert/strict';
import {
  A4_LANDSCAPE_SIZE,
  A4_PORTRAIT_SIZE,
  canChangePaperZoom,
  canModifyPageStructure,
  canSwitchPage,
  clampPaperPan,
  clampPaperZoom,
  computeFitPageZoom,
  computeQuadraticMidpoint,
  computeSafeBackingScale,
  computeStrokeWidth,
  resolvePaperDimensions,
  shouldFlushStrokeBatch,
} from './inkEngine.ts';

test('computeStrokeWidth applies crisp pressure curve for stylus and fixed width for mouse/touch', () => {
  assert.equal(computeStrokeWidth('pen', 4, 'mouse', 0.5), 4);
  assert.equal(computeStrokeWidth('pen', 4, 'touch', 0.2), 4);
  const light = computeStrokeWidth('pen', 4, 'pen', 0.2);
  const heavy = computeStrokeWidth('pen', 4, 'pen', 0.9);
  assert.ok(heavy > light);
  assert.equal(computeStrokeWidth('pencil', 4, 'pen', 0.8), 2.4);
  assert.equal(computeStrokeWidth('highlighter', 4, 'pen', 0.8), 16);
  assert.equal(computeStrokeWidth('eraser', 4, 'touch', 0.5), 16);
});

test('shouldFlushStrokeBatch coalesces tiny pressure changes and flushes real shifts', () => {
  assert.equal(shouldFlushStrokeBatch(4.0, 4.08), false);
  assert.equal(shouldFlushStrokeBatch(4.0, 4.2), true);
});

test('computeQuadraticMidpoint calculates smooth curve anchor point', () => {
  assert.deepEqual(computeQuadraticMidpoint({ x: 10, y: 20 }, { x: 30, y: 50 }), {
    x: 20,
    y: 35,
  });
});

test('page-lock guards block page switches, structure changes, and zoom changes cleanly', () => {
  assert.equal(
    canSwitchPage({ pageLocked: true, totalPages: 3, activePageIndex: 0 }, 1),
    false
  );
  assert.equal(
    canSwitchPage({ pageLocked: false, totalPages: 3, activePageIndex: 0 }, 1),
    true
  );
  assert.equal(
    canSwitchPage({ pageLocked: false, totalPages: 3, activePageIndex: 0 }, 5),
    false
  );
  assert.equal(canModifyPageStructure(true), false);
  assert.equal(canModifyPageStructure(false), true);
  assert.equal(canChangePaperZoom(true), false);
  assert.equal(canChangePaperZoom(false), true);
  assert.equal(clampPaperZoom(0.2), 0.4);
  assert.equal(clampPaperZoom(5.0), 3.0);
});

test('resolvePaperDimensions returns exact A4 portrait/landscape dimensions and safe fit scale', () => {
  const portrait = resolvePaperDimensions('a4-portrait', 1100, 620);
  assert.equal(portrait.logicalWidth, A4_PORTRAIT_SIZE.width);
  assert.equal(portrait.logicalHeight, A4_PORTRAIT_SIZE.height);
  assert.equal(portrait.baseScale, 1);

  const landscape = resolvePaperDimensions('a4-landscape', 1100, 620);
  assert.equal(landscape.logicalWidth, A4_LANDSCAPE_SIZE.width);
  assert.equal(landscape.logicalHeight, A4_LANDSCAPE_SIZE.height);
  assert.ok(landscape.baseScale < 1 && landscape.baseScale > 0.9);

  const screen = resolvePaperDimensions('screen', 1100, 620);
  assert.equal(screen.logicalWidth, 1100);
  assert.equal(screen.logicalHeight, 620);
  assert.equal(screen.baseScale, 1);

  const fitZoom = computeFitPageZoom('a4-portrait', 1100, 620);
  assert.ok(fitZoom < 0.7 && fitZoom >= 0.4);
});

test('computeSafeBackingScale and clampPaperPan prevent GPU OOM and offscreen black void', () => {
  // Even on 3x DPR screens with 1123px landscape sheet, backing dimension stays <= 2400px
  const scale = computeSafeBackingScale(1123, 794, 3);
  assert.ok(scale <= 2 && 1123 * scale <= 2400 && 794 * scale <= 2400);

  // Narrower sheet centers horizontally inside wider desk viewport
  const centeredPan = clampPaperPan({ x: -500, y: -5000 }, 1200, 600, 794, 1123, 1);
  assert.equal(centeredPan.x, 203);
  assert.ok(centeredPan.y >= 600 - 1123 - 20);
});
