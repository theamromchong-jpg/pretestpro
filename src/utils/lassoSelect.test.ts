import assert from 'node:assert/strict';
import test from 'node:test';
import type { PaperElement } from '../types/exam';
import type { VectorInkOp } from './inkEngine';
import {
  clampToolSize,
  computeActualToolStrokeWidth,
  computeCombinedSelectionBounds,
  computeVectorInkOpBounds,
  describeVectorInkOpLabel,
  duplicateSelectedVectorInkOps,
  expandSelectionWithGroups,
  groupSelectedItems,
  hasGroupedItemInSelection,
  isPointInPolygon,
  isPointInsideBounds,
  isPointOnResizeHandle,
  removeSelectedVectorInkOps,
  reorderPaperElements,
  reorderVectorInkOps,
  resolveToolSizeKey,
  scalePaperElement,
  scaleVectorInkOp,
  selectElementIdsInLasso,
  selectVectorOpIndicesInLasso,
  translatePaperElement,
  translateVectorInkOp,
  ungroupSelectedItems,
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

test('grouping, expanding, and ungrouping work seamlessly across ink ops and paper elements', () => {
  const ops: VectorInkOp[] = [
    {
      kind: 'shape',
      tool: 'line',
      color: '#000',
      width: 3,
      from: { x: 10, y: 10 },
      to: { x: 50, y: 10 },
    },
    {
      kind: 'shape',
      tool: 'rect',
      color: '#2563eb',
      width: 3,
      from: { x: 100, y: 100 },
      to: { x: 160, y: 160 },
    },
  ];
  const els: PaperElement[] = [
    {
      id: 'img-1',
      type: 'image',
      x: 20,
      y: 20,
      width: 60,
      height: 60,
      src: 'data:image/png;base64,',
      aspectRatio: 1,
    },
  ];

  const grouped = groupSelectedItems(ops, [0], els, ['img-1'], 'grp_1');
  assert.equal(hasGroupedItemInSelection(grouped.nextOps, [0], grouped.nextElements, []), true);

  const expanded = expandSelectionWithGroups(grouped.nextOps, [0], grouped.nextElements, []);
  assert.deepEqual(expanded.opIndices, [0]);
  assert.deepEqual(expanded.elementIds, ['img-1']);

  const ungrouped = ungroupSelectedItems(grouped.nextOps, [0], grouped.nextElements, []);
  assert.equal(
    hasGroupedItemInSelection(ungrouped.nextOps, [0], ungrouped.nextElements, ['img-1']),
    false
  );
});

test('layer ordering moves vector ops and elements forward, backward, front, and back', () => {
  const mkLine = (color: string): VectorInkOp => ({
    kind: 'shape',
    tool: 'line',
    color,
    width: 3,
    from: { x: 0, y: 0 },
    to: { x: 20, y: 20 },
  });
  const ops = [mkLine('a'), mkLine('b'), mkLine('c')];

  const fwd = reorderVectorInkOps(ops, [0], 'forward');
  assert.deepEqual(
    fwd.nextOps.map((o) => (o.kind === 'shape' ? o.color : '')),
    ['b', 'a', 'c']
  );
  assert.deepEqual(fwd.nextIndices, [1]);

  const front = reorderVectorInkOps(ops, [0], 'front');
  assert.deepEqual(
    front.nextOps.map((o) => (o.kind === 'shape' ? o.color : '')),
    ['b', 'c', 'a']
  );
  assert.deepEqual(front.nextIndices, [2]);

  const back = reorderVectorInkOps(ops, [2], 'back');
  assert.deepEqual(
    back.nextOps.map((o) => (o.kind === 'shape' ? o.color : '')),
    ['c', 'a', 'b']
  );
  assert.deepEqual(back.nextIndices, [0]);

  const els: PaperElement[] = ['e1', 'e2', 'e3'].map((id) => ({
    id,
    type: 'image',
    x: 0,
    y: 0,
    width: 40,
    height: 40,
    src: '',
    aspectRatio: 1,
  }));
  assert.deepEqual(
    reorderPaperElements(els, ['e1'], 'front').map((e) => e.id),
    ['e2', 'e3', 'e1']
  );
  assert.deepEqual(
    reorderPaperElements(els, ['e3'], 'backward').map((e) => e.id),
    ['e1', 'e3', 'e2']
  );
  assert.equal(describeVectorInkOpLabel(mkLine('a')), 'បន្ទាត់ត្រង់');
});

test('per-tool custom sizes, scaling, translate, duplicate, and remove work cleanly', () => {
  assert.equal(resolveToolSizeKey('eraser'), 'eraser');
  assert.equal(resolveToolSizeKey('highlighter'), 'highlighter');
  assert.equal(resolveToolSizeKey('arrow'), 'shape');
  assert.equal(clampToolSize('eraser', 200), 140);
  assert.equal(clampToolSize('pen', 0), 1);
  assert.equal(computeActualToolStrokeWidth('eraser', 48, 'mouse', 0.5), 48);
  assert.equal(computeActualToolStrokeWidth('highlighter', 30, 'mouse', 0.5), 30);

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

  const scaled = scaleVectorInkOp(shape, { x: 10, y: 20 }, 2, 1.5);
  assert.equal(scaled.kind === 'smart-shape' && scaled.bounds.width, 100);
  assert.equal(scaled.kind === 'smart-shape' && scaled.bounds.height, 75);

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
  assert.equal(movedEl.x, 35);
  const scaledEl = scalePaperElement(el, { x: 20, y: 30 }, 1.5, 2);
  assert.equal(scaledEl.width, 150);
  assert.equal(scaledEl.type !== 'table' && scaledEl.height, 160);

  const bounds = computeCombinedSelectionBounds([moved], [0], [movedEl], ['img-1'], 5);
  assert.ok(bounds);
  assert.equal(isPointInsideBounds({ x: 50, y: 50 }, bounds), true);
  assert.equal(isPointOnResizeHandle({ x: bounds.maxX, y: bounds.maxY }, bounds), true);

  const dup = duplicateSelectedVectorInkOps([shape], [0], { x: 20, y: 20 });
  assert.equal(dup.nextOps.length, 2);
  assert.deepEqual(dup.newIndices, [1]);

  const removed = removeSelectedVectorInkOps(dup.nextOps, [0]);
  assert.equal(removed.length, 1);
  assert.equal(removed[0].kind === 'smart-shape' && removed[0].bounds.x, 30);
});
