import assert from 'node:assert/strict';
import test from 'node:test';
import type { PaperElement } from '../types/exam';
import type { VectorInkOp } from './inkEngine';
import {
  computeCombinedSelectionBounds,
  computeVectorInkOpBounds,
  duplicateSelectedVectorInkOps,
  isPointInPolygon,
  isPointInsideBounds,
  removeSelectedVectorInkOps,
  selectElementIdsInLasso,
  selectVectorOpIndicesInLasso,
  translatePaperElement,
  translateVectorInkOp,
} from './lassoSelect';

test('isPointInPolygon handles convex rectangles and concave shapes', () => {
  const square = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
    { x: 0, y: 100 },
  ];
  assert.equal(isPointInPolygon({ x: 50, y: 50 }, square), true);
  assert.equal(isPointInPolygon({ x: 120, y: 50 }, square), false);

  const uShape = [
    { x: 0, y: 0 },
    { x: 30, y: 0 },
    { x: 30, y: 70 },
    { x: 70, y: 70 },
    { x: 70, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
    { x: 0, y: 100 },
  ];
  assert.equal(isPointInPolygon({ x: 15, y: 50 }, uShape), true);
  assert.equal(isPointInPolygon({ x: 50, y: 30 }, uShape), false);
});

test('selectVectorOpIndicesInLasso captures strokes and smart shapes inside loop while skipping eraser and outside ops', () => {
  const insideStroke: VectorInkOp = {
    kind: 'freehand',
    tool: 'pen',
    color: '#0f172a',
    alpha: 1,
    baseWidth: 4,
    segments: [
      {
        mode: 'quadratic',
        points: [
          { x: 40, y: 40, w: 4 },
          { x: 80, y: 60, w: 4 },
        ],
      },
    ],
  };
  const eraserOp: VectorInkOp = {
    kind: 'freehand',
    tool: 'eraser',
    color: '#000',
    alpha: 1,
    baseWidth: 16,
    segments: [{ mode: 'quadratic', points: [{ x: 50, y: 50, w: 16 }] }],
  };
  const insideShape: VectorInkOp = {
    kind: 'smart-shape',
    shapeType: 'heart',
    color: '#dc2626',
    width: 4,
    alpha: 1,
    points: [
      { x: 50, y: 50 },
      { x: 90, y: 90 },
    ],
    bounds: { x: 45, y: 45, width: 50, height: 50 },
  };
  const outsideStroke: VectorInkOp = {
    kind: 'shape',
    tool: 'rect',
    color: '#2563eb',
    width: 4,
    from: { x: 300, y: 300 },
    to: { x: 400, y: 360 },
  };

  const lasso = [
    { x: 10, y: 10 },
    { x: 150, y: 10 },
    { x: 150, y: 150 },
    { x: 10, y: 150 },
  ];

  const ops = [insideStroke, eraserOp, insideShape, outsideStroke];
  assert.equal(computeVectorInkOpBounds(eraserOp), null);
  assert.deepEqual(selectVectorOpIndicesInLasso(ops, lasso), [0, 2]);
});

test('selectElementIdsInLasso captures paper elements inside lasso loop', () => {
  const els: PaperElement[] = [
    {
      id: 'tb-1',
      type: 'textbox',
      x: 40,
      y: 40,
      width: 100,
      height: 40,
      text: 'សួស្តី',
      fontFamily: 'khmer-battambang',
      fontSize: 16,
      color: '#0f172a',
      bold: false,
      italic: false,
      underline: false,
      align: 'left',
      boxed: false,
    },
    {
      id: 'tb-2',
      type: 'textbox',
      x: 400,
      y: 400,
      width: 120,
      height: 40,
      text: 'ឆ្ងាយ',
      fontFamily: 'khmer-battambang',
      fontSize: 16,
      color: '#0f172a',
      bold: false,
      italic: false,
      underline: false,
      align: 'left',
      boxed: false,
    },
  ];
  const lasso = [
    { x: 0, y: 0 },
    { x: 200, y: 0 },
    { x: 200, y: 150 },
    { x: 0, y: 150 },
  ];
  assert.deepEqual(selectElementIdsInLasso(els, lasso), ['tb-1']);
});

test('translate, duplicate, and remove vector ops preserve originals immutably', () => {
  const shape: VectorInkOp = {
    kind: 'smart-shape',
    shapeType: 'square',
    color: '#2563eb',
    width: 4,
    alpha: 1,
    points: [
      { x: 10, y: 20 },
      { x: 60, y: 20 },
      { x: 60, y: 70 },
      { x: 10, y: 70 },
    ],
    bounds: { x: 10, y: 20, width: 50, height: 50 },
  };
  const moved = translateVectorInkOp(shape, 30, -10);
  assert.equal(shape.kind === 'smart-shape' && shape.bounds.x, 10);
  assert.equal(moved.kind === 'smart-shape' && moved.bounds.x, 40);
  assert.equal(moved.kind === 'smart-shape' && moved.bounds.y, 10);

  const el: PaperElement = {
    id: 'img-1',
    type: 'image',
    x: 20,
    y: 30,
    width: 100,
    height: 80,
    src: 'data:image/png;base64,',
    aspectRatio: 1.25,
  };
  const movedEl = translatePaperElement(el, 15, 25);
  assert.equal(el.x, 20);
  assert.equal(movedEl.x, 35);
  assert.equal(movedEl.y, 55);

  const bounds = computeCombinedSelectionBounds([moved], [0], [movedEl], ['img-1'], 5);
  assert.ok(bounds);
  assert.equal(isPointInsideBounds({ x: 50, y: 50 }, bounds), true);
  assert.equal(isPointInsideBounds({ x: 500, y: 500 }, bounds), false);

  const dup = duplicateSelectedVectorInkOps([shape], [0], { x: 20, y: 20 });
  assert.equal(dup.nextOps.length, 2);
  assert.deepEqual(dup.newIndices, [1]);

  const removed = removeSelectedVectorInkOps(dup.nextOps, [0]);
  assert.equal(removed.length, 1);
  assert.equal(removed[0].kind === 'smart-shape' && removed[0].bounds.x, 30);
});
