import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_SMART_SHAPES,
  analyzeStrokeForStraightLine,
  getSmartShapeCandidates,
  isClosedLoopStroke,
  rebuildSmartShapeForType,
  recognizeSmartShapeFromPoints,
  type SmartPoint2D,
} from './smartShape';

function tracePolyline(vertices: SmartPoint2D[], closed = true, stepsPerEdge = 12): SmartPoint2D[] {
  const pts: SmartPoint2D[] = [];
  const count = closed ? vertices.length : vertices.length - 1;
  for (let i = 0; i < count; i += 1) {
    const a = vertices[i];
    const b = vertices[(i + 1) % vertices.length];
    for (let s = 0; s < stepsPerEdge; s += 1) {
      const t = s / stepsPerEdge;
      pts.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  if (!closed) {
    pts.push({ ...vertices[vertices.length - 1] });
  } else {
    pts.push({ ...vertices[0] });
  }
  return pts;
}

test('ALL_SMART_SHAPES includes straight line plus all 21 Khmer geometric and symbolic shapes', () => {
  assert.equal(ALL_SMART_SHAPES.length, 22);
  const types = new Set(ALL_SMART_SHAPES.map((s) => s.type));
  for (const expected of [
    'line',
    'right-triangle',
    'scalene-triangle',
    'equilateral-triangle',
    'isosceles-triangle',
    'rectangle',
    'square',
    'parallelogram',
    'trapezoid',
    'right-trapezoid',
    'circle',
    'ellipse',
    'pentagon',
    'hexagon',
    'heptagon',
    'octagon',
    'nonagon',
    'polygon',
    'diamond',
    'star',
    'thought-bubble',
    'heart',
  ] as const) {
    assert.ok(types.has(expected), `Missing shape type: ${expected}`);
  }
});

test('analyzeStrokeForStraightLine detects draw-and-hold straight strokes and ignores curved scribbles', () => {
  const almostHorizontal = tracePolyline(
    [
      { x: 100, y: 200 },
      { x: 190, y: 203 },
      { x: 280, y: 201 },
    ],
    false,
    10
  );
  const line = analyzeStrokeForStraightLine(almostHorizontal);
  assert.ok(line);
  assert.equal(line.from.x, 100);
  assert.equal(line.from.y, 200);
  assert.equal(line.to.y, 200); // snapped within 3.5 deg of horizontal

  const curvedU = Array.from({ length: 25 }, (_, i) => {
    const t = i / 24;
    return { x: 100 + t * 140, y: 200 + Math.sin(t * Math.PI) * 70 };
  });
  assert.equal(analyzeStrokeForStraightLine(curvedU), null);
});

test('small handwriting loops (< 34px) never trigger smart shape snapping', () => {
  const tinyCircle = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 23) * Math.PI * 2;
    return { x: 50 + Math.cos(a) * 10, y: 50 + Math.sin(a) * 10 };
  });
  assert.equal(isClosedLoopStroke(tinyCircle), false);
  assert.equal(recognizeSmartShapeFromPoints(tinyCircle), null);
});

test('recognizes right, equilateral, isosceles, and scalene triangles', () => {
  const rightTri = tracePolyline([
    { x: 100, y: 100 },
    { x: 100, y: 240 },
    { x: 260, y: 240 },
  ]);
  const resRight = recognizeSmartShapeFromPoints(rightTri);
  assert.equal(resRight?.shapeType, 'right-triangle');

  const hEq = (160 * Math.sqrt(3)) / 2;
  const eqTri = tracePolyline([
    { x: 200, y: 100 },
    { x: 280, y: 100 + hEq },
    { x: 120, y: 100 + hEq },
  ]);
  const resEq = recognizeSmartShapeFromPoints(eqTri);
  assert.equal(resEq?.shapeType, 'equilateral-triangle');

  const isoTri = tracePolyline([
    { x: 200, y: 80 },
    { x: 250, y: 280 },
    { x: 150, y: 280 },
  ]);
  const resIso = recognizeSmartShapeFromPoints(isoTri);
  assert.equal(resIso?.shapeType, 'isosceles-triangle');

  const scaleneTri = tracePolyline([
    { x: 110, y: 90 },
    { x: 340, y: 170 },
    { x: 150, y: 270 },
  ]);
  const resScalene = recognizeSmartShapeFromPoints(scaleneTri);
  assert.equal(resScalene?.shapeType, 'scalene-triangle');
});

test('recognizes square, rectangle, parallelogram, trapezoid, right-trapezoid, and diamond', () => {
  const square = tracePolyline([
    { x: 100, y: 100 },
    { x: 240, y: 100 },
    { x: 240, y: 240 },
    { x: 100, y: 240 },
  ]);
  assert.equal(recognizeSmartShapeFromPoints(square)?.shapeType, 'square');

  const rect = tracePolyline([
    { x: 100, y: 100 },
    { x: 320, y: 100 },
    { x: 320, y: 210 },
    { x: 100, y: 210 },
  ]);
  assert.equal(recognizeSmartShapeFromPoints(rect)?.shapeType, 'rectangle');

  const parallelogram = tracePolyline([
    { x: 150, y: 100 },
    { x: 330, y: 100 },
    { x: 280, y: 230 },
    { x: 100, y: 230 },
  ]);
  assert.equal(recognizeSmartShapeFromPoints(parallelogram)?.shapeType, 'parallelogram');

  const trapezoid = tracePolyline([
    { x: 150, y: 100 },
    { x: 270, y: 100 },
    { x: 320, y: 230 },
    { x: 100, y: 230 },
  ]);
  assert.equal(recognizeSmartShapeFromPoints(trapezoid)?.shapeType, 'trapezoid');

  const rightTrap = tracePolyline([
    { x: 100, y: 100 },
    { x: 230, y: 100 },
    { x: 310, y: 230 },
    { x: 100, y: 230 },
  ]);
  assert.equal(recognizeSmartShapeFromPoints(rightTrap)?.shapeType, 'right-trapezoid');

  const diamond = tracePolyline([
    { x: 200, y: 80 },
    { x: 290, y: 170 },
    { x: 200, y: 260 },
    { x: 110, y: 170 },
  ]);
  assert.equal(recognizeSmartShapeFromPoints(diamond)?.shapeType, 'diamond');
});

test('recognizes circle, ellipse, pentagon, hexagon, heptagon, octagon, nonagon, and 10+ polygon', () => {
  const circle = Array.from({ length: 48 }, (_, i) => {
    const a = (i / 47) * Math.PI * 2;
    return { x: 220 + Math.cos(a) * 80, y: 220 + Math.sin(a) * 80 };
  });
  assert.equal(recognizeSmartShapeFromPoints(circle)?.shapeType, 'circle');

  const ellipse = Array.from({ length: 48 }, (_, i) => {
    const a = (i / 47) * Math.PI * 2;
    return { x: 240 + Math.cos(a) * 120, y: 200 + Math.sin(a) * 60 };
  });
  assert.equal(recognizeSmartShapeFromPoints(ellipse)?.shapeType, 'ellipse');

  const polygonTests: Array<[number, string]> = [
    [5, 'pentagon'],
    [6, 'hexagon'],
    [7, 'heptagon'],
    [8, 'octagon'],
    [9, 'nonagon'],
  ];
  for (const [n, expected] of polygonTests) {
    const verts: SmartPoint2D[] = [];
    for (let i = 0; i < n; i += 1) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / n;
      verts.push({ x: 250 + Math.cos(a) * 110, y: 250 + Math.sin(a) * 110 });
    }
    const pts = tracePolyline(verts, true, 10);
    const detected = recognizeSmartShapeFromPoints(pts);
    assert.equal(detected?.shapeType, expected, `Expected ${expected} for ${n}-gon`);
  }

  // 10-vertex straight-edged decagon polygon
  const decagonPts = tracePolyline(
    Array.from({ length: 10 }, (_, i) => {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 10;
      const r = i % 3 === 0 ? 122 : 104;
      return { x: 250 + Math.cos(a) * r, y: 250 + Math.sin(a) * r };
    }),
    true,
    8
  );
  const resCustomPoly = recognizeSmartShapeFromPoints(decagonPts);
  assert.equal(resCustomPoly?.shapeType, 'polygon');
});

test('recognizes star, thought-bubble, and heart strokes', () => {
  const starVerts: SmartPoint2D[] = [];
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? 110 : 44;
    starVerts.push({ x: 250 + Math.cos(a) * r, y: 250 + Math.sin(a) * r });
  }
  const starPts = tracePolyline(starVerts, true, 8);
  assert.equal(recognizeSmartShapeFromPoints(starPts)?.shapeType, 'star');

  // Scalloped cloud/thought bubble outline (8 outward rounded arcs)
  const bubblePts: SmartPoint2D[] = [];
  const totalPts = 96;
  for (let i = 0; i < totalPts; i += 1) {
    const theta = (i / (totalPts - 1)) * Math.PI * 2;
    const scallop = Math.abs(Math.sin(theta * 4));
    const rx = 120 * (0.82 + 0.2 * scallop);
    const ry = 85 * (0.82 + 0.2 * scallop);
    bubblePts.push({ x: 250 + Math.cos(theta) * rx, y: 220 + Math.sin(theta) * ry });
  }
  assert.equal(recognizeSmartShapeFromPoints(bubblePts)?.shapeType, 'thought-bubble');

  // Classic heart parametric curve
  const heartPts: SmartPoint2D[] = [];
  for (let i = 0; i < 72; i += 1) {
    const t = (i / 71) * Math.PI * 2;
    const hx = 16 * Math.pow(Math.sin(t), 3);
    const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
    heartPts.push({ x: 240 + hx * 6, y: 220 + hy * 6 });
  }
  assert.equal(recognizeSmartShapeFromPoints(heartPts)?.shapeType, 'heart');
});

test('rebuildSmartShapeForType generates valid non-empty geometry and candidates for all 22 types', () => {
  const sampleBounds = { x: 80, y: 90, width: 160, height: 120 };
  for (const meta of ALL_SMART_SHAPES) {
    const rebuilt = rebuildSmartShapeForType(meta.type, sampleBounds, {
      from: { x: 80, y: 150 },
      to: { x: 240, y: 150 },
    });
    assert.equal(rebuilt.shapeType, meta.type);
    assert.ok(rebuilt.points.length >= 2);
    assert.ok(getSmartShapeCandidates(meta.type).includes(meta.type));
  }
});
