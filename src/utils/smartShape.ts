export interface SmartPoint2D {
  x: number;
  y: number;
}

export type SmartShapeKind =
  | 'line'
  | 'right-triangle'
  | 'scalene-triangle'
  | 'equilateral-triangle'
  | 'isosceles-triangle'
  | 'rectangle'
  | 'square'
  | 'parallelogram'
  | 'trapezoid'
  | 'right-trapezoid'
  | 'circle'
  | 'ellipse'
  | 'pentagon'
  | 'hexagon'
  | 'heptagon'
  | 'octagon'
  | 'nonagon'
  | 'polygon'
  | 'diamond'
  | 'star'
  | 'thought-bubble'
  | 'heart';

export interface SmartShapeBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
}

export interface SmartShapeRecognitionResult {
  shapeType: SmartShapeKind;
  points: SmartPoint2D[];
  bounds: SmartShapeBounds;
  candidates: SmartShapeKind[];
  confidence: number;
}

export interface SmartShapeMeta {
  type: SmartShapeKind;
  label: string;
  shortLabel: string;
  category: 'line' | 'triangle' | 'quad' | 'polygon' | 'curve';
}

export const ALL_SMART_SHAPES: SmartShapeMeta[] = [
  { type: 'line', label: 'បន្ទាត់ត្រង់', shortLabel: 'បន្ទាត់', category: 'line' },
  { type: 'right-triangle', label: 'ត្រីកោណកែង', shortLabel: 'កែង', category: 'triangle' },
  { type: 'scalene-triangle', label: 'ត្រីកោណសាមញ្ញ', shortLabel: 'សាមញ្ញ', category: 'triangle' },
  { type: 'equilateral-triangle', label: 'ត្រីកោណសម័ង្ស', shortLabel: 'សម័ង្ស', category: 'triangle' },
  { type: 'isosceles-triangle', label: 'ត្រីកោណសមបាត', shortLabel: 'សមបាត', category: 'triangle' },
  { type: 'rectangle', label: 'ចតុកោណកែង', shortLabel: 'ចតុកោណកែង', category: 'quad' },
  { type: 'square', label: 'ការេ', shortLabel: 'ការេ', category: 'quad' },
  { type: 'parallelogram', label: 'ប្រលេឡូក្រាម', shortLabel: 'ប្រលេឡូក្រាម', category: 'quad' },
  { type: 'trapezoid', label: 'ចតុកោណព្នាយ', shortLabel: 'ព្នាយ', category: 'quad' },
  { type: 'right-trapezoid', label: 'ចតុកោណព្នាយកែង', shortLabel: 'ព្នាយកែង', category: 'quad' },
  { type: 'diamond', label: 'ពេជ្រ', shortLabel: 'ពេជ្រ', category: 'quad' },
  { type: 'circle', label: 'រង្វង់', shortLabel: 'រង្វង់', category: 'curve' },
  { type: 'ellipse', label: 'រាងអេលីប', shortLabel: 'អេលីប', category: 'curve' },
  { type: 'pentagon', label: 'បញ្ចកោណ (៥)', shortLabel: 'បញ្ចកោណ', category: 'polygon' },
  { type: 'hexagon', label: 'ឆកោណ (៦)', shortLabel: 'ឆកោណ', category: 'polygon' },
  { type: 'heptagon', label: 'សប្តកោណ (៧)', shortLabel: 'សប្តកោណ', category: 'polygon' },
  { type: 'octagon', label: 'អដ្ឋកោណ (៨)', shortLabel: 'អដ្ឋកោណ', category: 'polygon' },
  { type: 'nonagon', label: 'នព្វកោណ (៩)', shortLabel: 'នព្វកោណ', category: 'polygon' },
  { type: 'polygon', label: 'ពហុកោណ', shortLabel: 'ពហុកោណ', category: 'polygon' },
  { type: 'star', label: 'ផ្កាយ', shortLabel: 'ផ្កាយ', category: 'curve' },
  { type: 'thought-bubble', label: 'សញ្ញាគិត', shortLabel: 'សញ្ញាគិត', category: 'curve' },
  { type: 'heart', label: 'បេះដូង', shortLabel: 'បេះដូង', category: 'curve' },
];

const SMART_SHAPE_MAP = new Map<SmartShapeKind, SmartShapeMeta>(
  ALL_SMART_SHAPES.map((m) => [m.type, m])
);

export function getSmartShapeLabel(shapeType: SmartShapeKind): string {
  return SMART_SHAPE_MAP.get(shapeType)?.label || shapeType;
}

export function getSmartShapeShortLabel(shapeType: SmartShapeKind): string {
  return SMART_SHAPE_MAP.get(shapeType)?.shortLabel || shapeType;
}

export function getSmartShapeCandidates(shapeType: SmartShapeKind): SmartShapeKind[] {
  switch (shapeType) {
    case 'line':
      return ['line'];
    case 'right-triangle':
    case 'scalene-triangle':
    case 'equilateral-triangle':
    case 'isosceles-triangle':
      return [
        shapeType,
        ...(['right-triangle', 'equilateral-triangle', 'isosceles-triangle', 'scalene-triangle'].filter(
          (t) => t !== shapeType
        ) as SmartShapeKind[]),
      ];
    case 'rectangle':
    case 'square':
    case 'parallelogram':
    case 'trapezoid':
    case 'right-trapezoid':
    case 'diamond':
      return [
        shapeType,
        ...(
          ['square', 'rectangle', 'parallelogram', 'trapezoid', 'right-trapezoid', 'diamond'].filter(
            (t) => t !== shapeType
          ) as SmartShapeKind[]
        ),
      ];
    case 'pentagon':
    case 'hexagon':
    case 'heptagon':
    case 'octagon':
    case 'nonagon':
    case 'polygon':
      return [
        shapeType,
        ...(
          ['pentagon', 'hexagon', 'heptagon', 'octagon', 'nonagon', 'polygon', 'star'].filter(
            (t) => t !== shapeType
          ) as SmartShapeKind[]
        ),
      ];
    case 'circle':
    case 'ellipse':
      return [
        shapeType,
        ...(
          ['circle', 'ellipse', 'octagon', 'thought-bubble', 'heart', 'star'].filter(
            (t) => t !== shapeType
          ) as SmartShapeKind[]
        ),
      ];
    case 'star':
    case 'thought-bubble':
    case 'heart':
      return [
        shapeType,
        ...(
          ['star', 'thought-bubble', 'heart', 'circle', 'diamond', 'pentagon'].filter(
            (t) => t !== shapeType
          ) as SmartShapeKind[]
        ),
      ];
  }
}

function dist(a: SmartPoint2D, b: SmartPoint2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function computePathLength(pts: SmartPoint2D[]): number {
  let len = 0;
  for (let i = 1; i < pts.length; i += 1) {
    len += dist(pts[i - 1], pts[i]);
  }
  return len;
}

export function computePointsBounds(pts: SmartPoint2D[]): SmartShapeBounds {
  if (pts.length === 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

function resamplePoints(pts: SmartPoint2D[], step: number): SmartPoint2D[] {
  if (pts.length <= 1) return pts.map((p) => ({ x: p.x, y: p.y }));
  const deduped: SmartPoint2D[] = [{ x: pts[0].x, y: pts[0].y }];
  for (let i = 1; i < pts.length; i += 1) {
    const prev = deduped[deduped.length - 1];
    if (dist(prev, pts[i]) >= 0.75) {
      deduped.push({ x: pts[i].x, y: pts[i].y });
    }
  }
  if (deduped.length <= 1) return deduped;

  const out: SmartPoint2D[] = [deduped[0]];
  let accum = 0;
  for (let i = 1; i < deduped.length; i += 1) {
    let p0 = deduped[i - 1];
    const p1 = deduped[i];
    let d = dist(p0, p1);
    while (accum + d >= step) {
      const t = (step - accum) / d;
      const nx = p0.x + t * (p1.x - p0.x);
      const ny = p0.y + t * (p1.y - p0.y);
      const np = { x: nx, y: ny };
      out.push(np);
      p0 = np;
      d = dist(p0, p1);
      accum = 0;
    }
    accum += d;
  }
  const last = deduped[deduped.length - 1];
  if (dist(out[out.length - 1], last) > 0.5) {
    out.push(last);
  }
  return out;
}

function perpendicularDistToSegment(
  pt: SmartPoint2D,
  a: SmartPoint2D,
  b: SmartPoint2D
): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-6) return dist(pt, a);
  const t = ((pt.x - a.x) * vx + (pt.y - a.y) * vy) / lenSq;
  const projX = a.x + t * vx;
  const projY = a.y + t * vy;
  return Math.hypot(pt.x - projX, pt.y - projY);
}

function perpendicularDistClamped(
  pt: SmartPoint2D,
  a: SmartPoint2D,
  b: SmartPoint2D
): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-6) return dist(pt, a);
  const t = Math.max(0, Math.min(1, ((pt.x - a.x) * vx + (pt.y - a.y) * vy) / lenSq));
  const projX = a.x + t * vx;
  const projY = a.y + t * vy;
  return Math.hypot(pt.x - projX, pt.y - projY);
}

export function snapLineEndpointAngle(
  from: SmartPoint2D,
  to: SmartPoint2D,
  axisSnapDeg = 3.5
): SmartPoint2D {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) return { ...to };
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  const mod45 = Math.round(angleDeg / 90) * 90;
  if (Math.abs(angleDeg - mod45) <= axisSnapDeg) {
    const rad = (mod45 * Math.PI) / 180;
    return {
      x: Math.round((from.x + Math.cos(rad) * len) * 10) / 10,
      y: Math.round((from.y + Math.sin(rad) * len) * 10) / 10,
    };
  }
  return { x: to.x, y: to.y };
}

export function analyzeStrokeForStraightLine(
  rawPoints: SmartPoint2D[]
): { from: SmartPoint2D; to: SmartPoint2D; bounds: SmartShapeBounds } | null {
  if (rawPoints.length < 2) return null;
  const first = rawPoints[0];
  const last = rawPoints[rawPoints.length - 1];
  const totalLen = computePathLength(rawPoints);
  const chordLen = dist(first, last);
  if (totalLen < 18 || chordLen < 16) return null;

  const straightness = chordLen / Math.max(1, totalLen);
  if (straightness < 0.86) return null;

  let maxDev = 0;
  for (let i = 1; i < rawPoints.length - 1; i += 1) {
    const d = perpendicularDistToSegment(rawPoints[i], first, last);
    if (d > maxDev) maxDev = d;
  }
  const allowedDev = Math.max(11, chordLen * 0.095);
  if (maxDev > allowedDev) return null;

  const snappedTo = snapLineEndpointAngle(first, last, 3.5);
  return {
    from: { x: first.x, y: first.y },
    to: snappedTo,
    bounds: computePointsBounds([first, snappedTo]),
  };
}

function normalizeClosedLoopPoints(rawPoints: SmartPoint2D[]): {
  loopPts: SmartPoint2D[];
  bounds: SmartShapeBounds;
  pathLen: number;
} | null {
  if (rawPoints.length < 8) return null;
  const bounds = computePointsBounds(rawPoints);
  const maxDim = Math.max(bounds.width, bounds.height);
  const minDim = Math.min(bounds.width, bounds.height);

  // Handwriting safety guard: never snap tiny Khmer/Latin letters or flat scribbles
  if (maxDim < 34 || minDim < 18) return null;

  const pathLen = computePathLength(rawPoints);
  if (pathLen < 95) return null;

  const first = rawPoints[0];
  const last = rawPoints[rawPoints.length - 1];
  const endGap = dist(first, last);
  const diag = Math.hypot(bounds.width, bounds.height);
  if (endGap > Math.max(36, 0.36 * diag)) return null;

  // Trim any tiny overshoot past start at end of stroke
  let endIdx = rawPoints.length - 1;
  const startSearchIdx = Math.floor(rawPoints.length * 0.72);
  let bestTailIdx = endIdx;
  let bestTailDist = endGap;
  for (let i = startSearchIdx; i < rawPoints.length; i += 1) {
    const d = dist(first, rawPoints[i]);
    if (d < bestTailDist) {
      bestTailDist = d;
      bestTailIdx = i;
    }
  }
  if (bestTailDist <= Math.max(24, 0.25 * maxDim)) {
    endIdx = bestTailIdx;
  }

  const trimmed = rawPoints.slice(0, endIdx + 1);
  const step = Math.max(3, Math.min(7, pathLen / 90));
  const resampled = resamplePoints(trimmed, step);
  if (resampled.length < 10) return null;

  // Compute centroid & verify full angular sweep (prevents open U-curves or Z-shapes)
  let cx = 0;
  let cy = 0;
  for (const p of resampled) {
    cx += p.x;
    cy += p.y;
  }
  cx /= resampled.length;
  cy /= resampled.length;

  let netAngle = 0;
  let absAngle = 0;
  for (let i = 1; i < resampled.length; i += 1) {
    const a0 = Math.atan2(resampled[i - 1].y - cy, resampled[i - 1].x - cx);
    const a1 = Math.atan2(resampled[i].y - cy, resampled[i].x - cx);
    let da = a1 - a0;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    netAngle += da;
    absAngle += Math.abs(da);
  }
  if (absAngle < 4.5 || Math.abs(netAngle) < 4.2) return null;

  // Close loop explicitly if gap remains
  const closed = [...resampled];
  if (dist(closed[0], closed[closed.length - 1]) > step) {
    closed.push({ x: closed[0].x, y: closed[0].y });
  }
  return { loopPts: closed, bounds: computePointsBounds(closed), pathLen };
}

export function isClosedLoopStroke(rawPoints: SmartPoint2D[]): boolean {
  return normalizeClosedLoopPoints(rawPoints) !== null;
}

function rdpOpen(pts: SmartPoint2D[], eps: number): SmartPoint2D[] {
  if (pts.length <= 2) return pts;
  const first = pts[0];
  const last = pts[pts.length - 1];
  let maxD = 0;
  let maxIdx = 0;
  for (let i = 1; i < pts.length - 1; i += 1) {
    const d = perpendicularDistClamped(pts[i], first, last);
    if (d > maxD) {
      maxD = d;
      maxIdx = i;
    }
  }
  if (maxD > eps) {
    const left = rdpOpen(pts.slice(0, maxIdx + 1), eps);
    const right = rdpOpen(pts.slice(maxIdx), eps);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

function computePolygonVerticesFromClosedStroke(
  pts: SmartPoint2D[],
  centroid: SmartPoint2D,
  eps: number
): SmartPoint2D[] {
  const uniquePts =
    pts.length > 2 && dist(pts[0], pts[pts.length - 1]) < 2 ? pts.slice(0, -1) : pts;
  if (uniquePts.length < 3) return uniquePts;

  // Split loop at the vertex furthest from centroid (almost always a true polygon corner)
  let anchorIdx = 0;
  let maxR = -1;
  for (let i = 0; i < uniquePts.length; i += 1) {
    const r = dist(centroid, uniquePts[i]);
    if (r > maxR) {
      maxR = r;
      anchorIdx = i;
    }
  }
  const rotated = [...uniquePts.slice(anchorIdx), ...uniquePts.slice(0, anchorIdx), uniquePts[anchorIdx]];
  let poly = rdpOpen(rotated, eps);
  if (poly.length > 1 && dist(poly[0], poly[poly.length - 1]) < 3) {
    poly = poly.slice(0, -1);
  }

  // Merge tiny short edges and near-collinear pseudo-corners iteratively
  const minEdgeLen = Math.max(10, eps * 1.45);
  let changed = true;
  let guard = 0;
  while (changed && poly.length > 3 && guard < 18) {
    changed = false;
    guard += 1;
    // Remove very short edges
    for (let i = 0; i < poly.length; i += 1) {
      const next = (i + 1) % poly.length;
      if (dist(poly[i], poly[next]) < minEdgeLen) {
        const mid = {
          x: (poly[i].x + poly[next].x) * 0.5,
          y: (poly[i].y + poly[next].y) * 0.5,
        };
        if (next === 0) {
          poly[0] = mid;
          poly.splice(i, 1);
        } else {
          poly[i] = mid;
          poly.splice(next, 1);
        }
        changed = true;
        break;
      }
    }
    if (changed || poly.length <= 3) continue;

    // Remove nearly-collinear vertices (turn angle < 21 deg -> interior angle ~159-180 deg)
    for (let i = 0; i < poly.length; i += 1) {
      const prev = poly[(i - 1 + poly.length) % poly.length];
      const curr = poly[i];
      const next = poly[(i + 1) % poly.length];
      const dev = perpendicularDistClamped(curr, prev, next);
      const chord = dist(prev, next);
      const angle = cornerInteriorAngleDeg(prev, curr, next);
      if (angle > 159 || (chord > 1 && dev / chord < 0.075)) {
        poly.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  return poly;
}

function cornerInteriorAngleDeg(
  prev: SmartPoint2D,
  curr: SmartPoint2D,
  next: SmartPoint2D
): number {
  const ax = prev.x - curr.x;
  const ay = prev.y - curr.y;
  const bx = next.x - curr.x;
  const by = next.y - curr.y;
  const la = Math.hypot(ax, ay);
  const lb = Math.hypot(bx, by);
  if (la < 1e-5 || lb < 1e-5) return 180;
  const cos = Math.max(-1, Math.min(1, (ax * bx + ay * by) / (la * lb)));
  return (Math.acos(cos) * 180) / Math.PI;
}

function normalizeAngleRad(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

function ensureClockwise(poly: SmartPoint2D[]): SmartPoint2D[] {
  let signedArea = 0;
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    signedArea += a.x * b.y - b.x * a.y;
  }
  // In screen coordinates (y down), positive signedArea = clockwise
  return signedArea < 0 ? [...poly].reverse() : poly;
}

function polygonFitNormalizedError(
  strokePts: SmartPoint2D[],
  poly: SmartPoint2D[],
  meanRadius: number
): number {
  if (poly.length < 3 || strokePts.length === 0) return Infinity;
  let sumSq = 0;
  for (const pt of strokePts) {
    let minD = Infinity;
    for (let i = 0; i < poly.length; i += 1) {
      const d = perpendicularDistClamped(pt, poly[i], poly[(i + 1) % poly.length]);
      if (d < minD) minD = d;
    }
    sumSq += minD * minD;
  }
  return Math.sqrt(sumSq / strokePts.length) / Math.max(1, meanRadius);
}

function computePCAAndEllipseFit(
  pts: SmartPoint2D[],
  centroid: SmartPoint2D
): {
  a: number;
  b: number;
  phi: number;
  aspect: number;
  radialCV: number;
  meanR: number;
  ellipseErr: number;
  obbW: number;
  obbH: number;
} {
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  let rSum = 0;
  const radii: number[] = [];

  for (const p of pts) {
    const dx = p.x - centroid.x;
    const dy = p.y - centroid.y;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
    const r = Math.hypot(dx, dy);
    radii.push(r);
    rSum += r;
  }
  const n = Math.max(1, pts.length);
  sxx /= n;
  syy /= n;
  sxy /= n;
  const meanR = rSum / n;

  let rVar = 0;
  for (const r of radii) {
    rVar += (r - meanR) * (r - meanR);
  }
  const radialCV = Math.sqrt(rVar / n) / Math.max(1, meanR);

  const trace = sxx + syy;
  const diff = sxx - syy;
  const root = Math.sqrt(diff * diff + 4 * sxy * sxy);
  const lambda1 = Math.max(1, (trace + root) * 0.5);
  const lambda2 = Math.max(1, (trace - root) * 0.5);
  const phi = 0.5 * Math.atan2(2 * sxy, diff);

  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (const p of pts) {
    const dx = p.x - centroid.x;
    const dy = p.y - centroid.y;
    const u = dx * cosPhi + dy * sinPhi;
    const v = -dx * sinPhi + dy * cosPhi;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  const obbW = Math.max(1, maxU - minU);
  const obbH = Math.max(1, maxV - minV);
  const a = obbW * 0.5;
  const b = obbH * 0.5;
  const aspect = Math.max(a, b) / Math.max(1, Math.min(a, b));

  // Approximate radial distance to ellipse (u/a)^2 + (v/b)^2 = 1
  let eSumSq = 0;
  for (const p of pts) {
    const dx = p.x - centroid.x;
    const dy = p.y - centroid.y;
    const u = dx * cosPhi + dy * sinPhi;
    const v = -dx * sinPhi + dy * cosPhi;
    const norm = Math.hypot(u / Math.max(1, a), v / Math.max(1, b));
    const radialScale = norm > 1e-4 ? Math.abs(1 - 1 / norm) * Math.hypot(u, v) : a;
    eSumSq += radialScale * radialScale;
  }
  const ellipseErr = Math.sqrt(eSumSq / n) / Math.max(1, meanR);

  return { a, b, phi, aspect, radialCV, meanR, ellipseErr, obbW, obbH };
}

function detectHeartShape(pts: SmartPoint2D[], bounds: SmartShapeBounds): boolean {
  const { x, y, width, height } = bounds;
  if (width < 28 || height < 28) return false;
  const aspect = width / height;
  if (aspect < 0.65 || aspect > 1.55) return false;

  const cx = x + width * 0.5;
  const upperPts = pts.filter((p) => p.y <= y + height * 0.55);
  const lowerPts = pts.filter((p) => p.y >= y + height * 0.68);
  if (upperPts.length < 4 || lowerPts.length < 3) return false;

  const leftTop = upperPts.filter((p) => p.x < cx - width * 0.08);
  const rightTop = upperPts.filter((p) => p.x > cx + width * 0.08);
  const centerTop = upperPts.filter((p) => Math.abs(p.x - cx) <= width * 0.14);
  if (leftTop.length === 0 || rightTop.length === 0 || centerTop.length === 0) return false;

  const leftMinY = Math.min(...leftTop.map((p) => p.y));
  const rightMinY = Math.min(...rightTop.map((p) => p.y));
  const avgLobeTop = (leftMinY + rightMinY) * 0.5;
  // Use lowest (highest y value) point in upper center region to detect cleft dip
  const centerDipY = Math.max(...centerTop.map((p) => p.y));
  const cleftDepth = (centerDipY - avgLobeTop) / height;
  if (cleftDepth < 0.09) return false;

  // Bottom tip should narrow strongly toward center
  const bottomBand = pts.filter((p) => p.y >= y + height * 0.84);
  if (bottomBand.length === 0) return false;
  const minBx = Math.min(...bottomBand.map((p) => p.x));
  const maxBx = Math.max(...bottomBand.map((p) => p.x));
  const bottomWidthRatio = (maxBx - minBx) / width;
  let bottomMost = bottomBand[0];
  for (const p of bottomBand) {
    if (p.y > bottomMost.y) bottomMost = p;
  }
  const bottomCentered = Math.abs(bottomMost.x - cx) <= width * 0.24;
  return bottomWidthRatio <= 0.44 && bottomCentered;
}

function detectStarOrThoughtBubble(
  loopPts: SmartPoint2D[],
  centroid: SmartPoint2D
): 'star' | 'thought-bubble' | null {
  const unique =
    loopPts.length > 2 && dist(loopPts[0], loopPts[loopPts.length - 1]) < 2
      ? loopPts.slice(0, -1)
      : loopPts;
  const n = unique.length;
  if (n < 20) return null;

  const cw = ensureClockwise(unique);
  const stride = Math.max(2, Math.min(5, Math.floor(n / 20)));
  const sinTurns = new Array<number>(n).fill(0);

  for (let i = 0; i < n; i += 1) {
    const prev = cw[(i - stride + n) % n];
    const curr = cw[i];
    const next = cw[(i + stride) % n];
    const ax = curr.x - prev.x;
    const ay = curr.y - prev.y;
    const bx = next.x - curr.x;
    const by = next.y - curr.y;
    const la = Math.hypot(ax, ay);
    const lb = Math.hypot(bx, by);
    if (la < 1 || lb < 1) continue;
    // In screen coords (y down) clockwise order: cross > 0 is convex outward turn, cross < 0 is concave inward cusp
    sinTurns[i] = (ax * by - ay * bx) / (la * lb);
  }

  // Find contiguous concave clusters where sinTurn < -0.14
  const concaveClusters: number[] = [];
  let inCluster = false;
  let bestIdx = 0;
  let bestVal = 0;
  for (let i = 0; i < n; i += 1) {
    if (sinTurns[i] < -0.14) {
      if (!inCluster) {
        inCluster = true;
        bestIdx = i;
        bestVal = sinTurns[i];
      } else if (sinTurns[i] < bestVal) {
        bestVal = sinTurns[i];
        bestIdx = i;
      }
    } else if (inCluster) {
      concaveClusters.push(bestIdx);
      inCluster = false;
    }
  }
  if (inCluster) {
    if (concaveClusters.length > 0 && sinTurns[0] < -0.14) {
      // Merge wrap-around cluster
      if (sinTurns[bestIdx] < sinTurns[concaveClusters[0]]) {
        concaveClusters[0] = bestIdx;
      }
    } else {
      concaveClusters.push(bestIdx);
    }
  }

  // Convex shapes (parallelograms, hexagons, rectangles, circles) have 0 (or <=1 jitter) concave cusps
  if (concaveClusters.length < 4) return null;

  // Measure lobe sagitta between adjacent concave cusps:
  // Thought bubble has curved outward-bulging puffy arcs between cusps; Star has sharp V-tip arms
  const bounds = computePointsBounds(cw);
  const scaleRef = Math.max(bounds.width, bounds.height);
  let lobeRoundnessSum = 0;
  let armDepthRatios: number[] = [];

  for (let c = 0; c < concaveClusters.length; c += 1) {
    const startIdx = concaveClusters[c];
    const endIdx = concaveClusters[(c + 1) % concaveClusters.length];
    const count = ((endIdx - startIdx + n) % n) || n;
    const midIdx = (startIdx + Math.floor(count / 2)) % n;

    const pStart = cw[startIdx];
    const pEnd = cw[endIdx];
    const chord = dist(pStart, pEnd);
    const rValley = dist(centroid, pStart);
    const rMid = dist(centroid, cw[midIdx]);
    if (rMid > 1) armDepthRatios.push(rValley / rMid);

    // Sample curvature around midpoint of lobe: a sharp star tip bends ~110-140 deg over 15% of lobe,
    // while a rounded cloud lobe bulges smoothly across the whole span
    const q1 = cw[(startIdx + Math.floor(count * 0.25)) % n];
    const q2 = cw[midIdx];
    const q3 = cw[(startIdx + Math.floor(count * 0.75)) % n];
    const archDev = chord > 2 ? perpendicularDistClamped(q2, pStart, pEnd) / chord : 0;
    const shoulderDev =
      chord > 2
        ? (perpendicularDistClamped(q1, pStart, pEnd) +
            perpendicularDistClamped(q3, pStart, pEnd)) /
          (2 * chord)
        : 0;
    // On a rounded semicircle arc, shoulderDev / archDev is ~0.86 (cos(45°)~0.707 + arc); on a straight-sided sharp triangle spike, shoulderDev / archDev is ~0.50!
    if (archDev > 0.05) {
      lobeRoundnessSum += shoulderDev / archDev;
    }
  }

  const avgShoulderRatio = lobeRoundnessSum / Math.max(1, concaveClusters.length);
  const minValleyPeak = armDepthRatios.length > 0 ? Math.min(...armDepthRatios) : 1;

  // Star: ~5 concave cusps, sharp straight V-arms (avgShoulderRatio < 0.69) and deep valleys (minValleyPeak < 0.68)
  if (
    concaveClusters.length >= 4 &&
    concaveClusters.length <= 6 &&
    (minValleyPeak < 0.62 || avgShoulderRatio < 0.68) &&
    scaleRef >= 34
  ) {
    return 'star';
  }

  // Thought bubble: 5+ concave cusps with rounded puffy arcs (avgShoulderRatio >= 0.68 or >= 6 lobes)
  if (concaveClusters.length >= 5) {
    return 'thought-bubble';
  }

  return null;
}

function classifyTriangleFromCorners(corners: SmartPoint2D[]): {
  shapeType: 'right-triangle' | 'equilateral-triangle' | 'isosceles-triangle' | 'scalene-triangle';
  points: SmartPoint2D[];
} {
  const ordered = ensureClockwise(corners);
  const [p0, p1, p2] = ordered;
  const angles = [
    cornerInteriorAngleDeg(p2, p0, p1),
    cornerInteriorAngleDeg(p0, p1, p2),
    cornerInteriorAngleDeg(p1, p2, p0),
  ];
  const sides = [dist(p0, p1), dist(p1, p2), dist(p2, p0)];
  const sortedSides = [...sides].sort((a, b) => a - b);

  let maxAngleIdx = 0;
  for (let i = 1; i < 3; i += 1) {
    if (angles[i] > angles[maxAngleIdx]) maxAngleIdx = i;
  }

  // Right triangle: one angle clearly near 90° -> force perpendicular legs around that vertex
  if (Math.abs(angles[maxAngleIdx] - 90) <= 10.5) {
    const corner = ordered[maxAngleIdx];
    const legA = ordered[(maxAngleIdx + 2) % 3];
    const legB = ordered[(maxAngleIdx + 1) % 3];

    const va = { x: legA.x - corner.x, y: legA.y - corner.y };
    const vb = { x: legB.x - corner.x, y: legB.y - corner.y };
    const la = Math.hypot(va.x, va.y);
    const lb = Math.hypot(vb.x, vb.y);
    if (la > 4 && lb > 4) {
      let angleA = Math.atan2(va.y, va.x);
      // Snap angleA if near horizontal or vertical
      const mod90 = Math.round((angleA * 180) / Math.PI / 90) * 90;
      if (Math.abs((angleA * 180) / Math.PI - mod90) <= 12) {
        angleA = (mod90 * Math.PI) / 180;
      }
      const snappedLegA = {
        x: corner.x + Math.cos(angleA) * la,
        y: corner.y + Math.sin(angleA) * la,
      };
      // Pick perpendicular +90 or -90 closest to vb
      const perp1 = angleA + Math.PI / 2;
      const perp2 = angleA - Math.PI / 2;
      const dot1 = Math.cos(perp1) * vb.x + Math.sin(perp1) * vb.y;
      const dot2 = Math.cos(perp2) * vb.x + Math.sin(perp2) * vb.y;
      const angleB = dot1 >= dot2 ? perp1 : perp2;
      const snappedLegB = {
        x: corner.x + Math.cos(angleB) * lb,
        y: corner.y + Math.sin(angleB) * lb,
      };
      return {
        shapeType: 'right-triangle',
        points: ensureClockwise([corner, snappedLegB, snappedLegA]),
      };
    }
  }

  // Equilateral: all 3 sides close in length
  if ((sortedSides[2] - sortedSides[0]) / Math.max(1, sortedSides[2]) <= 0.16) {
    const b = computePointsBounds(ordered);
    return {
      shapeType: 'equilateral-triangle',
      points: buildSmartShapePointsFromBounds('equilateral-triangle', b),
    };
  }

  // Isosceles: 2 sides close in length -> symmetrize apex over base!
  const sideRatio01 = Math.abs(sides[0] - sides[1]) / Math.max(1, Math.max(sides[0], sides[1]));
  const sideRatio12 = Math.abs(sides[1] - sides[2]) / Math.max(1, Math.max(sides[1], sides[2]));
  const sideRatio20 = Math.abs(sides[2] - sides[0]) / Math.max(1, Math.max(sides[2], sides[0]));
  const minDiff = Math.min(sideRatio01, sideRatio12, sideRatio20);
  if (minDiff <= 0.10) {
    // Identify apex opposite the distinct base
    let apexIdx = 0;
    if (minDiff === sideRatio01) apexIdx = 1;
    else if (minDiff === sideRatio12) apexIdx = 2;
    else apexIdx = 0;

    const apex = ordered[apexIdx];
    const b1 = ordered[(apexIdx + 1) % 3];
    const b2 = ordered[(apexIdx + 2) % 3];
    const mid = { x: (b1.x + b2.x) * 0.5, y: (b1.y + b2.y) * 0.5 };
    const bx = b2.x - b1.x;
    const by = b2.y - b1.y;
    const baseLen = Math.hypot(bx, by);
    if (baseLen > 4) {
      let baseAngle = Math.atan2(by, bx);
      const mod90 = Math.round((baseAngle * 180) / Math.PI / 90) * 90;
      if (Math.abs((baseAngle * 180) / Math.PI - mod90) <= 10) {
        baseAngle = (mod90 * Math.PI) / 180;
      }
      const ux = Math.cos(baseAngle);
      const uy = Math.sin(baseAngle);
      const nx = -uy;
      const ny = ux;
      const hProj = (apex.x - mid.x) * nx + (apex.y - mid.y) * ny;
      const cleanB1 = { x: mid.x - ux * baseLen * 0.5, y: mid.y - uy * baseLen * 0.5 };
      const cleanB2 = { x: mid.x + ux * baseLen * 0.5, y: mid.y + uy * baseLen * 0.5 };
      const cleanApex = { x: mid.x + nx * hProj, y: mid.y + ny * hProj };
      return {
        shapeType: 'isosceles-triangle',
        points: ensureClockwise([cleanApex, cleanB1, cleanB2]),
      };
    }
  }

  return {
    shapeType: 'scalene-triangle',
    points: ordered,
  };
}

function classifyQuadFromCorners(corners: SmartPoint2D[], bounds: SmartShapeBounds): {
  shapeType: 'rectangle' | 'square' | 'parallelogram' | 'trapezoid' | 'right-trapezoid' | 'diamond';
  points: SmartPoint2D[];
} {
  const ordered = ensureClockwise(corners);
  const [p0, p1, p2, p3] = ordered;

  // Check Diamond orientation (vertices near top/right/bottom/left centers & diagonals ~perpendicular)
  const cx = bounds.x + bounds.width * 0.5;
  const cy = bounds.y + bounds.height * 0.5;
  const d02 = dist(p0, p2);
  const d13 = dist(p1, p3);
  const a02 = Math.atan2(p2.y - p0.y, p2.x - p0.x);
  const a13 = Math.atan2(p3.y - p1.y, p3.x - p1.x);
  const diagAngleDiffDeg =
    (Math.abs(normalizeAngleRad(a02 - a13)) * 180) / Math.PI;
  const diagOrtho = Math.abs(diagAngleDiffDeg - 90) <= 18;

  const edges = [
    { a: p0, b: p1 },
    { a: p1, b: p2 },
    { a: p2, b: p3 },
    { a: p3, b: p0 },
  ];
  const edgeAnglesDeg = edges.map((e) => {
    const deg = Math.abs((Math.atan2(e.b.y - e.a.y, e.b.x - e.a.x) * 180) / Math.PI) % 180;
    return Math.min(deg, 180 - deg);
  });
  const allEdgesDiagonal = edgeAnglesDeg.every((d) => d >= 20 && d <= 72);
  if (diagOrtho && allEdgesDiagonal && d02 > 10 && d13 > 10) {
    return {
      shapeType: 'diamond',
      points: [
        { x: cx, y: bounds.y },
        { x: bounds.x + bounds.width, y: cy },
        { x: cx, y: bounds.y + bounds.height },
        { x: bounds.x, y: cy },
      ],
    };
  }

  // Sort vertices into top pair and bottom pair for clean quad comparison
  const byY = [...ordered].sort((a, b) => a.y - b.y);
  const topPair = [byY[0], byY[1]].sort((a, b) => a.x - b.x);
  const botPair = [byY[2], byY[3]].sort((a, b) => a.x - b.x);
  const tl = topPair[0];
  const tr = topPair[1];
  const bl = botPair[0];
  const br = botPair[1];

  const topWidth = Math.max(1, tr.x - tl.x);
  const botWidth = Math.max(1, br.x - bl.x);
  const leftHeight = Math.max(1, bl.y - tl.y);
  const rightHeight = Math.max(1, br.y - tr.y);

  const leftDx = bl.x - tl.x;
  const rightDx = br.x - tr.x;
  const leftTiltDeg = (Math.atan2(Math.abs(leftDx), leftHeight) * 180) / Math.PI;
  const rightTiltDeg = (Math.atan2(Math.abs(rightDx), rightHeight) * 180) / Math.PI;

  const widthDiffRatio =
    Math.abs(topWidth - botWidth) / Math.max(topWidth, botWidth);

  const cAngles = [
    cornerInteriorAngleDeg(bl, tl, tr),
    cornerInteriorAngleDeg(tl, tr, br),
    cornerInteriorAngleDeg(tr, br, bl),
    cornerInteriorAngleDeg(br, bl, tl),
  ];
  const avgRectErr =
    cAngles.reduce((acc, a) => acc + Math.abs(a - 90), 0) / 4;

  // Parallelogram vs Trapezoids when skewed or asymmetric bases
  if (widthDiffRatio > 0.17) {
    // Check right trapezoid: one side nearly vertical (<= 14 deg) and the other noticeably slanted (>= 15 deg)
    const leftVertical = leftTiltDeg <= 14;
    const rightVertical = rightTiltDeg <= 14;
    if (leftVertical !== rightVertical) {
      const topY = (tl.y + tr.y) * 0.5;
      const botY = (bl.y + br.y) * 0.5;
      if (leftVertical) {
        const leftX = (tl.x + bl.x) * 0.5;
        return {
          shapeType: 'right-trapezoid',
          points: [
            { x: leftX, y: topY },
            { x: tr.x, y: topY },
            { x: br.x, y: botY },
            { x: leftX, y: botY },
          ],
        };
      }
      const rightX = (tr.x + br.x) * 0.5;
      return {
        shapeType: 'right-trapezoid',
        points: [
          { x: tl.x, y: topY },
          { x: rightX, y: topY },
          { x: rightX, y: botY },
          { x: bl.x, y: botY },
        ],
      };
    }

    // General / Isosceles trapezoid
    const topY = (tl.y + tr.y) * 0.5;
    const botY = (bl.y + br.y) * 0.5;
    const midX = (tl.x + tr.x + bl.x + br.x) * 0.25;
    return {
      shapeType: 'trapezoid',
      points: [
        { x: midX - topWidth * 0.5, y: topY },
        { x: midX + topWidth * 0.5, y: topY },
        { x: midX + botWidth * 0.5, y: botY },
        { x: midX - botWidth * 0.5, y: botY },
      ],
    };
  }

  // Opposite bases similar width: check skew for parallelogram vs rectangle/square
  const avgTilt = (leftTiltDeg + rightTiltDeg) * 0.5;
  const sameLeanSign = leftDx * rightDx >= 0;
  if (avgTilt >= 14.5 && sameLeanSign && avgRectErr >= 12.5) {
    const topY = (tl.y + tr.y) * 0.5;
    const botY = (bl.y + br.y) * 0.5;
    const meanW = (topWidth + botWidth) * 0.5;
    const meanSkew = (leftDx + rightDx) * 0.5;
    const topLeftX = (tl.x + (bl.x - meanSkew)) * 0.5;
    return {
      shapeType: 'parallelogram',
      points: [
        { x: topLeftX, y: topY },
        { x: topLeftX + meanW, y: topY },
        { x: topLeftX + meanW + meanSkew, y: botY },
        { x: topLeftX + meanSkew, y: botY },
      ],
    };
  }

  const aspect = Math.min(bounds.width, bounds.height) / Math.max(1, Math.max(bounds.width, bounds.height));
  if (aspect >= 0.84) {
    return {
      shapeType: 'square',
      points: buildSmartShapePointsFromBounds('square', bounds),
    };
  }
  return {
    shapeType: 'rectangle',
    points: buildSmartShapePointsFromBounds('rectangle', bounds),
  };
}

export function buildRegularPolygonPoints(
  sides: number,
  bounds: SmartShapeBounds
): SmartPoint2D[] {
  const n = Math.max(3, Math.round(sides));
  const cx = bounds.x + bounds.width * 0.5;
  const cy = bounds.y + bounds.height * 0.5;
  const rx = bounds.width * 0.5;
  const ry = bounds.height * 0.5;
  const pts: SmartPoint2D[] = [];
  for (let i = 0; i < n; i += 1) {
    const angle = -Math.PI / 2 + (i * Math.PI * 2) / n;
    pts.push({
      x: cx + Math.cos(angle) * rx,
      y: cy + Math.sin(angle) * ry,
    });
  }
  return pts;
}

export function buildSmartShapePointsFromBounds(
  shapeType: SmartShapeKind,
  bounds: SmartShapeBounds
): SmartPoint2D[] {
  const { x, y, width: w, height: h } = bounds;
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;

  switch (shapeType) {
    case 'line':
      return [
        { x, y: cy },
        { x: x + w, y: cy },
      ];
    case 'right-triangle':
      return [
        { x, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ];
    case 'scalene-triangle':
      return [
        { x: x + w * 0.28, y },
        { x: x + w, y: y + h * 0.82 },
        { x, y: y + h },
      ];
    case 'equilateral-triangle': {
      const s = Math.max(16, Math.min(w, h / (Math.sqrt(3) / 2)));
      const triH = (s * Math.sqrt(3)) / 2;
      const topY = cy - triH * 0.5;
      const botY = cy + triH * 0.5;
      return [
        { x: cx, y: topY },
        { x: cx + s * 0.5, y: botY },
        { x: cx - s * 0.5, y: botY },
      ];
    }
    case 'isosceles-triangle':
      return [
        { x: cx, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ];
    case 'rectangle':
      return [
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ];
    case 'square': {
      const s = Math.max(16, (w + h) * 0.5);
      return [
        { x: cx - s * 0.5, y: cy - s * 0.5 },
        { x: cx + s * 0.5, y: cy - s * 0.5 },
        { x: cx + s * 0.5, y: cy + s * 0.5 },
        { x: cx - s * 0.5, y: cy + s * 0.5 },
      ];
    }
    case 'parallelogram': {
      const skew = w * 0.22;
      return [
        { x: x + skew, y },
        { x: x + w, y },
        { x: x + w - skew, y: y + h },
        { x, y: y + h },
      ];
    }
    case 'trapezoid': {
      const inset = w * 0.2;
      return [
        { x: x + inset, y },
        { x: x + w - inset, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ];
    }
    case 'right-trapezoid':
      return [
        { x, y },
        { x: x + w * 0.65, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ];
    case 'diamond':
      return [
        { x: cx, y },
        { x: x + w, y: cy },
        { x: cx, y: y + h },
        { x, y: cy },
      ];
    case 'pentagon':
      return buildRegularPolygonPoints(5, bounds);
    case 'hexagon':
      return buildRegularPolygonPoints(6, bounds);
    case 'heptagon':
      return buildRegularPolygonPoints(7, bounds);
    case 'octagon':
      return buildRegularPolygonPoints(8, bounds);
    case 'nonagon':
      return buildRegularPolygonPoints(9, bounds);
    case 'polygon':
      return buildRegularPolygonPoints(10, bounds);
    case 'star': {
      const outerR = Math.max(12, Math.min(w, h) * 0.5);
      const innerR = outerR * 0.42;
      const pts: SmartPoint2D[] = [];
      for (let i = 0; i < 10; i += 1) {
        const angle = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 === 0 ? outerR : innerR;
        pts.push({
          x: cx + Math.cos(angle) * r,
          y: cy + Math.sin(angle) * r,
        });
      }
      return pts;
    }
    case 'circle': {
      const r = Math.max(10, (w + h) * 0.25);
      return [
        { x: cx - r, y: cy - r },
        { x: cx + r, y: cy + r },
      ];
    }
    case 'ellipse':
    case 'heart':
    case 'thought-bubble':
      return [
        { x, y },
        { x: x + w, y: y + h },
      ];
  }
}

export function normalizeBoundsForShape(
  shapeType: SmartShapeKind,
  bounds: SmartShapeBounds,
  points: SmartPoint2D[]
): SmartShapeBounds {
  if (shapeType === 'circle') {
    const cx = bounds.x + bounds.width * 0.5;
    const cy = bounds.y + bounds.height * 0.5;
    const r = Math.max(10, (bounds.width + bounds.height) * 0.25);
    return { x: cx - r, y: cy - r, width: r * 2, height: r * 2, rotation: 0 };
  }
  if (shapeType === 'square') {
    const cx = bounds.x + bounds.width * 0.5;
    const cy = bounds.y + bounds.height * 0.5;
    const s = Math.max(16, (bounds.width + bounds.height) * 0.5);
    return { x: cx - s * 0.5, y: cy - s * 0.5, width: s, height: s, rotation: 0 };
  }
  if (shapeType === 'ellipse') {
    return {
      x: bounds.x,
      y: bounds.y,
      width: Math.max(12, bounds.width),
      height: Math.max(12, bounds.height),
      rotation: bounds.rotation ?? 0,
    };
  }
  if (shapeType === 'heart' || shapeType === 'thought-bubble') {
    return {
      x: bounds.x,
      y: bounds.y,
      width: Math.max(24, bounds.width),
      height: Math.max(24, bounds.height),
      rotation: 0,
    };
  }
  const ptBounds = computePointsBounds(points);
  return { ...ptBounds, rotation: bounds.rotation ?? 0 };
}

export function rebuildSmartShapeForType(
  shapeType: SmartShapeKind,
  bounds: SmartShapeBounds,
  lineSegment?: { from: SmartPoint2D; to: SmartPoint2D }
): { shapeType: SmartShapeKind; points: SmartPoint2D[]; bounds: SmartShapeBounds } {
  if (shapeType === 'line' && lineSegment) {
    return {
      shapeType: 'line',
      points: [{ ...lineSegment.from }, { ...lineSegment.to }],
      bounds: computePointsBounds([lineSegment.from, lineSegment.to]),
    };
  }
  const pts = buildSmartShapePointsFromBounds(shapeType, bounds);
  const nextBounds = normalizeBoundsForShape(shapeType, bounds, pts);
  return {
    shapeType,
    points: pts,
    bounds: nextBounds,
  };
}

export function recognizeSmartShapeFromPoints(
  rawPoints: SmartPoint2D[]
): SmartShapeRecognitionResult | null {
  const closedInfo = normalizeClosedLoopPoints(rawPoints);
  if (!closedInfo) return null;

  const { loopPts, bounds } = closedInfo;
  let cx = 0;
  let cy = 0;
  for (const p of loopPts) {
    cx += p.x;
    cy += p.y;
  }
  cx /= loopPts.length;
  cy /= loopPts.length;
  const centroid = { x: cx, y: cy };

  // 1. Heart check first (distinct top cleft + bottom point)
  if (detectHeartShape(loopPts, bounds)) {
    const res = rebuildSmartShapeForType('heart', bounds);
    return {
      ...res,
      candidates: getSmartShapeCandidates('heart'),
      confidence: 0.9,
    };
  }

  // 2. Concave-cusp check for Star vs Thought Bubble (never fires on convex polygons/circles)
  const radialSpecial = detectStarOrThoughtBubble(loopPts, centroid);
  if (radialSpecial === 'star') {
    const res = rebuildSmartShapeForType('star', bounds);
    return {
      ...res,
      candidates: getSmartShapeCandidates('star'),
      confidence: 0.9,
    };
  }
  if (radialSpecial === 'thought-bubble') {
    const res = rebuildSmartShapeForType('thought-bubble', bounds);
    return {
      ...res,
      candidates: getSmartShapeCandidates('thought-bubble'),
      confidence: 0.88,
    };
  }

  // 3. Compare Polygon vs Circle / Ellipse fit
  const maxDim = Math.max(bounds.width, bounds.height);
  const eps = Math.max(4.5, Math.min(13.5, 0.03 * maxDim));
  const corners = computePolygonVerticesFromClosedStroke(loopPts, centroid, eps);
  const pca = computePCAAndEllipseFit(loopPts, centroid);
  const polyErr = polygonFitNormalizedError(loopPts, corners, pca.meanR);

  // Clean N-gons (3..9 vertices, or 10..16-sided polygon that fits straight edges better than an ellipse)
  const clearlyPolygonal =
    (corners.length >= 3 &&
      corners.length <= 9 &&
      polyErr <= 0.05 &&
      (corners.length <= 5 || polyErr < pca.ellipseErr * 0.88)) ||
    (corners.length >= 10 &&
      corners.length <= 16 &&
      polyErr <= 0.04 &&
      polyErr < pca.ellipseErr * 0.75);

  const smoothCurveLike =
    corners.length < 3 ||
    (!clearlyPolygonal && pca.ellipseErr < 0.088 && pca.ellipseErr <= polyErr * 1.15);

  if (smoothCurveLike) {
    if (pca.aspect <= 1.24 && pca.radialCV <= 0.13) {
      const res = rebuildSmartShapeForType('circle', bounds);
      return {
        ...res,
        candidates: getSmartShapeCandidates('circle'),
        confidence: 0.93,
      };
    }
    const ellipseBounds: SmartShapeBounds = {
      x: cx - pca.a,
      y: cy - pca.b,
      width: pca.a * 2,
      height: pca.b * 2,
      rotation: Math.abs((pca.phi * 180) / Math.PI) <= 8 ? 0 : pca.phi,
    };
    const res = rebuildSmartShapeForType('ellipse', ellipseBounds);
    return {
      ...res,
      candidates: getSmartShapeCandidates('ellipse'),
      confidence: 0.9,
    };
  }

  // 4. Triangles (3 corners)
  if (corners.length === 3) {
    const tri = classifyTriangleFromCorners(corners);
    return {
      shapeType: tri.shapeType,
      points: tri.points,
      bounds: computePointsBounds(tri.points),
      candidates: getSmartShapeCandidates(tri.shapeType),
      confidence: 0.92,
    };
  }

  // 5. Quadrilaterals (4 corners)
  if (corners.length === 4) {
    const quad = classifyQuadFromCorners(corners, bounds);
    return {
      shapeType: quad.shapeType,
      points: quad.points,
      bounds: computePointsBounds(quad.points),
      candidates: getSmartShapeCandidates(quad.shapeType),
      confidence: 0.9,
    };
  }

  // 6. Regular & Custom N-sided Polygons (5..9, 10+)
  if (corners.length >= 5 && corners.length <= 9) {
    const nMap: Record<number, SmartShapeKind> = {
      5: 'pentagon',
      6: 'hexagon',
      7: 'heptagon',
      8: 'octagon',
      9: 'nonagon',
    };
    const shapeType = nMap[corners.length];
    const pts = buildRegularPolygonPoints(corners.length, bounds);
    return {
      shapeType,
      points: pts,
      bounds: computePointsBounds(pts),
      candidates: getSmartShapeCandidates(shapeType),
      confidence: 0.87,
    };
  }

  // 10+ corner custom polygon (unless circular and ellipse fits better than polygon)
  if (!clearlyPolygonal && pca.ellipseErr < 0.08 && pca.ellipseErr <= polyErr * 1.1) {
    const curveType: SmartShapeKind =
      pca.aspect <= 1.24 && pca.radialCV <= 0.13 ? 'circle' : 'ellipse';
    const res = rebuildSmartShapeForType(curveType, bounds);
    return {
      ...res,
      candidates: getSmartShapeCandidates(curveType),
      confidence: 0.85,
    };
  }

  const orderedPoly = ensureClockwise(corners);
  return {
    shapeType: 'polygon',
    points: orderedPoly,
    bounds: computePointsBounds(orderedPoly),
    candidates: getSmartShapeCandidates('polygon'),
    confidence: 0.84,
  };
}
