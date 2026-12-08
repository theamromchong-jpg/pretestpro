import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canModifyPageStructure,
  canSwitchPage,
  clampPaperZoom,
  computeQuadraticMidpoint,
  computeStrokeWidth,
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
  assert.equal(clampPaperZoom(0.2), 0.75);
  assert.equal(clampPaperZoom(5.0), 3.0);
});
