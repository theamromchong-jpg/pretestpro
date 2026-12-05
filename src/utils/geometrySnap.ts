import type { GeoOverlayType, OverlayState } from '../types/exam';

export interface Point2D {
  x: number;
  y: number;
}

export interface SnapResult {
  snapped: boolean;
  point: Point2D;
  overlayType: GeoOverlayType | null;
  edgeId: string | null;
  distance: number;
}

export interface OverlayDimensions {
  width: number;
  height: number;
  originX: number;
  originY: number;
}

export const OVERLAY_DIMENSIONS: Record<GeoOverlayType, OverlayDimensions> = {
  ruler: { width: 500, height: 76, originX: 250, originY: 38 },
  setsquare: { width: 280, height: 280, originX: 16, originY: 264 },
  protractor: { width: 340, height: 185, originX: 170, originY: 160 },
  frenchcurve: { width: 300, height: 190, originX: 150, originY: 95 },
};

export const PIXELS_PER_CM = 30;
export const OVERLAY_MIN_SCALE = 0.6;
export const OVERLAY_MAX_SCALE = 2.0;

export function clampOverlayScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  return Math.round(Math.min(OVERLAY_MAX_SCALE, Math.max(OVERLAY_MIN_SCALE, scale)) * 100) / 100;
}

/**
 * Converts a point in local unrotated/unscaled overlay coordinates to canvas coordinates.
 */
export function localToCanvas(
  local: Point2D,
  overlay: OverlayState,
  dims: OverlayDimensions
): Point2D {
  const dx = (local.x - dims.originX) * overlay.scale;
  const dy = (local.y - dims.originY) * overlay.scale;
  const rad = (overlay.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: overlay.x + dims.originX + dx * cos - dy * sin,
    y: overlay.y + dims.originY + dx * sin + dy * cos,
  };
}

/**
 * Converts a point in canvas coordinates to local unrotated/unscaled overlay coordinates.
 */
export function canvasToLocal(
  canvasPt: Point2D,
  overlay: OverlayState,
  dims: OverlayDimensions
): Point2D {
  const rx = canvasPt.x - (overlay.x + dims.originX);
  const ry = canvasPt.y - (overlay.y + dims.originY);
  const rad = (overlay.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const unrotX = rx * cos + ry * sin;
  const unrotY = -rx * sin + ry * cos;
  const s = overlay.scale || 1;
  return {
    x: dims.originX + unrotX / s,
    y: dims.originY + unrotY / s,
  };
}

function projectOntoSegment(p: Point2D, a: Point2D, b: Point2D): { point: Point2D; dist: number } {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const lenSq = abx * abx + aby * aby;
  if (lenSq < 1e-6) {
    return { point: { ...a }, dist: Math.hypot(p.x - a.x, p.y - a.y) };
  }
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby) / lenSq));
  const proj = { x: a.x + t * abx, y: a.y + t * aby };
  return { point: proj, dist: Math.hypot(p.x - proj.x, p.y - proj.y) };
}

function projectOntoUpperArc(
  p: Point2D,
  cx: number,
  cy: number,
  radius: number
): { point: Point2D; dist: number } {
  // Upper semicircle in SVG coordinates (y <= cy): angle in [-PI, 0]
  let angle = Math.atan2(p.y - cy, p.x - cx);
  if (angle > 0) {
    // Clamp to nearest baseline endpoint (left PI or right 0)
    angle = p.x < cx ? -Math.PI : 0;
  }
  const proj = {
    x: cx + radius * Math.cos(angle),
    y: cy + radius * Math.sin(angle),
  };
  return { point: proj, dist: Math.hypot(p.x - proj.x, p.y - proj.y) };
}

function evaluateCubicBezier(
  p0: Point2D,
  p1: Point2D,
  p2: Point2D,
  p3: Point2D,
  t: number
): Point2D {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
  };
}

interface CubicSegment {
  p0: Point2D;
  p1: Point2D;
  p2: Point2D;
  p3: Point2D;
}

// Smooth closed French Curve contour inspired by classic parabola/curve templates (300x190 box)
const FRENCH_CURVE_SEGMENTS: CubicSegment[] = [
  { p0: { x: 24, y: 120 }, p1: { x: 24, y: 42 }, p2: { x: 105, y: 16 }, p3: { x: 195, y: 20 } },
  { p0: { x: 195, y: 20 }, p1: { x: 255, y: 23 }, p2: { x: 282, y: 54 }, p3: { x: 274, y: 84 } },
  { p0: { x: 274, y: 84 }, p1: { x: 266, y: 112 }, p2: { x: 224, y: 106 }, p3: { x: 212, y: 82 } },
  { p0: { x: 212, y: 82 }, p1: { x: 202, y: 62 }, p2: { x: 158, y: 58 }, p3: { x: 142, y: 88 } },
  { p0: { x: 142, y: 88 }, p1: { x: 128, y: 116 }, p2: { x: 166, y: 132 }, p3: { x: 168, y: 152 } },
  { p0: { x: 168, y: 152 }, p1: { x: 170, y: 174 }, p2: { x: 125, y: 178 }, p3: { x: 84, y: 170 } },
  { p0: { x: 84, y: 170 }, p1: { x: 42, y: 162 }, p2: { x: 24, y: 148 }, p3: { x: 24, y: 120 } },
];

export function sampleFrenchCurvePerimeter(stepsPerSeg = 24): Point2D[] {
  const pts: Point2D[] = [];
  for (const seg of FRENCH_CURVE_SEGMENTS) {
    for (let i = 0; i < stepsPerSeg; i += 1) {
      pts.push(evaluateCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, i / stepsPerSeg));
    }
  }
  return pts;
}

export const FRENCH_CURVE_POLYLINE: Point2D[] = sampleFrenchCurvePerimeter(24);

export function buildFrenchCurveSvgPath(): string {
  const first = FRENCH_CURVE_SEGMENTS[0].p0;
  const cmds = [`M ${first.x} ${first.y}`];
  for (const seg of FRENCH_CURVE_SEGMENTS) {
    cmds.push(
      `C ${seg.p1.x} ${seg.p1.y}, ${seg.p2.x} ${seg.p2.y}, ${seg.p3.x} ${seg.p3.y}`
    );
  }
  cmds.push('Z');
  return cmds.join(' ');
}

export interface CurveTickMark {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label?: string;
  labelX?: number;
  labelY?: number;
  isMajor: boolean;
  isMid: boolean;
}

/**
 * Generates 1mm / 5mm / 1cm graduated ticks along the sweeping outer arc of the French Curve.
 */
export function buildFrenchCurveTicks(): CurveTickMark[] {
  const dense = sampleFrenchCurvePerimeter(60);
  // Measure along the primary outer sweeping edge (first 5 segments: index 0..300)
  const arcPts = dense.slice(0, 140);
  const ticks: CurveTickMark[] = [];
  const mmStep = PIXELS_PER_CM / 10; // 3px per mm

  let accum = 0;
  let nextMm = 0;

  for (let i = 1; i < arcPts.length; i += 1) {
    const a = arcPts[i - 1];
    const b = arcPts[i];
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (segLen < 1e-4) continue;
    const tx = (b.x - a.x) / segLen;
    const ty = (b.y - a.y) / segLen;
    // Right-hand inward normal for clockwise curve in y-down coords: (-ty, tx)
    const nx = -ty;
    const ny = tx;

    while (accum + segLen >= nextMm * mmStep && nextMm <= 100) {
      const distIntoSeg = nextMm * mmStep - accum;
      const ratio = distIntoSeg / segLen;
      const px = a.x + (b.x - a.x) * ratio;
      const py = a.y + (b.y - a.y) * ratio;

      const isMajor = nextMm % 10 === 0;
      const isMid = !isMajor && nextMm % 5 === 0;
      const tickLen = isMajor ? 9 : isMid ? 6 : 3.5;

      const cmNumber = nextMm / 10;
      ticks.push({
        x1: px,
        y1: py,
        x2: px + nx * tickLen,
        y2: py + ny * tickLen,
        isMajor,
        isMid,
        ...(isMajor
          ? {
              label: `${cmNumber}`,
              labelX: px + nx * 16,
              labelY: py + ny * 16 + 3,
            }
          : {}),
      });
      nextMm += 1;
    }
    accum += segLen;
  }

  return ticks;
}

function projectOntoClosedPolyline(
  p: Point2D,
  poly: Point2D[]
): { point: Point2D; dist: number } {
  let bestDist = Infinity;
  let bestPt: Point2D = { ...p };
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const res = projectOntoSegment(p, a, b);
    if (res.dist < bestDist) {
      bestDist = res.dist;
      bestPt = res.point;
    }
  }
  return { point: bestPt, dist: bestDist };
}

interface SnapEdgeCandidate {
  overlayType: GeoOverlayType;
  edgeId: string;
  projectLocal: (localPt: Point2D) => { point: Point2D; dist: number };
}

const EDGE_CANDIDATES: SnapEdgeCandidate[] = [
  // Straight Ruler (500 x 76)
  {
    overlayType: 'ruler',
    edgeId: 'ruler-top',
    projectLocal: (p) => projectOntoSegment(p, { x: 0, y: 0 }, { x: 500, y: 0 }),
  },
  {
    overlayType: 'ruler',
    edgeId: 'ruler-bottom',
    projectLocal: (p) => projectOntoSegment(p, { x: 0, y: 76 }, { x: 500, y: 76 }),
  },
  // Set Square (280 x 280, right angle at (16, 264))
  {
    overlayType: 'setsquare',
    edgeId: 'setsquare-bottom',
    projectLocal: (p) => projectOntoSegment(p, { x: 16, y: 264 }, { x: 264, y: 264 }),
  },
  {
    overlayType: 'setsquare',
    edgeId: 'setsquare-left',
    projectLocal: (p) => projectOntoSegment(p, { x: 16, y: 264 }, { x: 16, y: 16 }),
  },
  {
    overlayType: 'setsquare',
    edgeId: 'setsquare-hypotenuse',
    projectLocal: (p) => projectOntoSegment(p, { x: 264, y: 264 }, { x: 16, y: 16 }),
  },
  // Protractor (340 x 185, center (170, 160), radius 150, bottom ruler y = 182)
  {
    overlayType: 'protractor',
    edgeId: 'protractor-base',
    projectLocal: (p) => projectOntoSegment(p, { x: 16, y: 182 }, { x: 324, y: 182 }),
  },
  {
    overlayType: 'protractor',
    edgeId: 'protractor-arc',
    projectLocal: (p) => projectOntoUpperArc(p, 170, 160, 150),
  },
  // French Curve closed perimeter
  {
    overlayType: 'frenchcurve',
    edgeId: 'frenchcurve-outer',
    projectLocal: (p) => projectOntoClosedPolyline(p, FRENCH_CURVE_POLYLINE),
  },
];

/**
 * Finds the nearest geometry ruler edge within `thresholdPx` in canvas coordinates,
 * or projects directly onto `lockedTarget` if a stroke is already locked to a ruler edge.
 */
export function snapPointerToRulers(
  canvasPt: Point2D,
  overlays: Record<GeoOverlayType, OverlayState>,
  thresholdPx = 24,
  lockedTarget: { overlayType: GeoOverlayType; edgeId: string } | null = null
): SnapResult {
  if (lockedTarget) {
    const overlay = overlays[lockedTarget.overlayType];
    const candidate = EDGE_CANDIDATES.find(
      (c) =>
        c.overlayType === lockedTarget.overlayType && c.edgeId === lockedTarget.edgeId
    );
    if (overlay && overlay.open && candidate) {
      const dims = OVERLAY_DIMENSIONS[lockedTarget.overlayType];
      const localPt = canvasToLocal(canvasPt, overlay, dims);
      const projectedLocal = candidate.projectLocal(localPt);
      const snappedCanvas = localToCanvas(projectedLocal.point, overlay, dims);
      return {
        snapped: true,
        point: snappedCanvas,
        overlayType: lockedTarget.overlayType,
        edgeId: lockedTarget.edgeId,
        distance: Math.hypot(canvasPt.x - snappedCanvas.x, canvasPt.y - snappedCanvas.y),
      };
    }
  }

  let best: SnapResult = {
    snapped: false,
    point: canvasPt,
    overlayType: null,
    edgeId: null,
    distance: Infinity,
  };

  for (const candidate of EDGE_CANDIDATES) {
    const overlay = overlays[candidate.overlayType];
    if (!overlay || !overlay.open) continue;
    const dims = OVERLAY_DIMENSIONS[candidate.overlayType];
    const localPt = canvasToLocal(canvasPt, overlay, dims);
    const projectedLocal = candidate.projectLocal(localPt);
    const snappedCanvas = localToCanvas(projectedLocal.point, overlay, dims);
    const canvasDist = Math.hypot(
      canvasPt.x - snappedCanvas.x,
      canvasPt.y - snappedCanvas.y
    );

    if (canvasDist <= thresholdPx && canvasDist < best.distance) {
      best = {
        snapped: true,
        point: snappedCanvas,
        overlayType: candidate.overlayType,
        edgeId: candidate.edgeId,
        distance: canvasDist,
      };
    }
  }

  return best;
}
