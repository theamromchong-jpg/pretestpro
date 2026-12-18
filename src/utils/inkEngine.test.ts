import test from 'node:test';
import assert from 'node:assert/strict';
import {
  A4_LANDSCAPE_SIZE,
  A4_PORTRAIT_SIZE,
  MAX_SAFE_CANVAS_AREA,
  MAX_SAFE_CANVAS_DIM,
  canChangePaperZoom,
  canModifyPageStructure,
  canSwitchPage,
  clampPaperPan,
  clampPaperZoom,
  computeFitPageZoom,
  computePointerMinMoveDistSq,
  computeQuadraticMidpoint,
  computeSafeBackingScale,
  computeStrokeWidth,
  replayVectorInkOpsOnCtx,
  resolvePaperDimensions,
  shouldFlushStrokeBatch,
  type VectorInkOp,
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

test('computeSafeBackingScale upgrades crisp resolution when zoomed in while staying within GPU limits', () => {
  const scale1x = computeSafeBackingScale(1200, 700, 1.5, MAX_SAFE_CANVAS_DIM, 1);
  const scaleZoom240 = computeSafeBackingScale(1200, 700, 1.5, MAX_SAFE_CANVAS_DIM, 2.4);
  assert.ok(scaleZoom240 > scale1x && scaleZoom240 >= 3.2);
  assert.ok(1200 * scaleZoom240 <= MAX_SAFE_CANVAS_DIM);
  assert.ok(700 * scaleZoom240 <= MAX_SAFE_CANVAS_DIM);
  assert.ok(1200 * scaleZoom240 * (700 * scaleZoom240) <= MAX_SAFE_CANVAS_AREA);

  // Narrower sheet centers horizontally inside wider desk viewport
  const centeredPan = clampPaperPan({ x: -500, y: -5000 }, 1200, 600, 794, 1123, 1);
  assert.equal(centeredPan.x, 203);
  assert.ok(centeredPan.y >= 600 - 1123 - 20);
});

test('computePointerMinMoveDistSq tightens curve point sampling proportionally when zoomed in', () => {
  const baseThresh = computePointerMinMoveDistSq(1);
  const zoomedThresh = computePointerMinMoveDistSq(2.4);
  assert.equal(baseThresh, 0.25);
  assert.ok(zoomedThresh < baseThresh && zoomedThresh >= 0.03);
});

test('replayVectorInkOpsOnCtx replays freehand, highlighter, eraser, and shapes at zoomed backing scale', () => {
  const opsLog: string[] = [];
  const fakeCtx = {
    lineCap: 'butt',
    lineJoin: 'miter',
    lineWidth: 1,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    strokeStyle: '#000',
    fillStyle: '#000',
    imageSmoothingEnabled: false,
    imageSmoothingQuality: 'low',
    save() {
      opsLog.push('save');
    },
    restore() {
      opsLog.push('restore');
    },
    setTransform(a: number) {
      opsLog.push(`transform:${a}`);
    },
    clearRect() {
      opsLog.push('clear');
    },
    setLineDash() {},
    beginPath() {
      opsLog.push('beginPath');
    },
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {
      opsLog.push('quad');
    },
    arc() {
      opsLog.push('arc');
    },
    ellipse() {
      opsLog.push('ellipse');
    },
    closePath() {
      opsLog.push('closePath');
    },
    bezierCurveTo() {
      opsLog.push('bezier');
    },
    stroke() {
      opsLog.push('stroke');
    },
    fill() {
      opsLog.push('fill');
    },
    strokeRect() {
      opsLog.push('rect');
    },
  } as unknown as CanvasRenderingContext2D;

  const sampleOps: VectorInkOp[] = [
    {
      kind: 'freehand',
      tool: 'pen',
      color: '#dc2626',
      alpha: 1,
      baseWidth: 2,
      segments: [
        {
          mode: 'quadratic',
          points: [
            { x: 10, y: 10, w: 2 },
            { x: 20, y: 18, w: 2 },
            { x: 32, y: 15, w: 2 },
          ],
        },
      ],
    },
    {
      kind: 'shape',
      tool: 'rect',
      color: '#0f172a',
      width: 2,
      from: { x: 40, y: 40 },
      to: { x: 100, y: 80 },
    },
    {
      kind: 'smart-shape',
      shapeType: 'heart',
      color: '#e11d48',
      width: 3,
      alpha: 1,
      points: [
        { x: 120, y: 120 },
        { x: 220, y: 220 },
      ],
      bounds: { x: 120, y: 120, width: 100, height: 100, rotation: 0 },
    },
    {
      kind: 'smart-shape',
      shapeType: 'circle',
      color: '#2563eb',
      width: 3,
      alpha: 1,
      points: [
        { x: 240, y: 120 },
        { x: 320, y: 200 },
      ],
      bounds: { x: 240, y: 120, width: 80, height: 80, rotation: 0 },
    },
  ];

  replayVectorInkOpsOnCtx(fakeCtx, 3600, 2100, 1000, 583, 3.6, sampleOps, null);
  assert.ok(opsLog.includes('clear'));
  assert.ok(opsLog.includes('transform:3.6'));
  assert.ok(opsLog.includes('quad'));
  assert.ok(opsLog.includes('rect'));
  assert.ok(opsLog.includes('bezier'));
  assert.ok(opsLog.includes('ellipse'));
});
