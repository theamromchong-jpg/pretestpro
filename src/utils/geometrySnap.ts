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

export const PIXELS_PER_CM = 30;
export const OVERLAY_MIN_SCALE = 1;
export const OVERLAY_MAX_SCALE = 1;

export const RULER_MIN_CM = 10;
export const RULER_MAX_CM = 30;
export const RULER_DEFAULT_CM = 15;

export const SETSQUARE_MIN_CM = 6;
export const SETSQUARE_MAX_CM = 14;
export const SETSQUARE_DEFAULT_CM = 8;

export function clampRulerLengthCm(cm: number | undefined): number {
  if (typeof cm !== 'number' || !Number.isFinite(cm)) return RULER_DEFAULT_CM;
  return Math.round(Math.min(RULER_MAX_CM, Math.max(RULER_MIN_CM, cm)));
}

export function clampSetSquareLengthCm(cm: number | undefined): number {
  if (typeof cm !== 'number' || !Number.isFinite(cm)) return SETSQUARE_DEFAULT_CM;
  return Math.round(Math.min(SETSQUARE_MAX_CM, Math.max(SETSQUARE_MIN_CM, cm)));
}

export function clampOverlayScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  return 1;
}

export function getOverlayDimensions(
  type: GeoOverlayType,
  overlay?: Pick<OverlayState, 'lengthCm'>
): OverlayDimensions {
  if (type === 'ruler') {
    const cm = clampRulerLengthCm(overlay?.lengthCm);
    const width = 50 + cm * PIXELS_PER_CM; // 25px left margin + cm*30 + 25px right margin
    return {
      width,
      height: 76,
      originX: width / 2,
      originY: 38,
    };
  }
  if (type === 'setsquare') {
    const cm = clampSetSquareLengthCm(overlay?.lengthCm);
    const size = 40 + cm * PIXELS_PER_CM; // margin 20 on each side
    return {
      width: size,
      height: size,
      originX: 20,
      originY: size - 20,
    };
  }
  if (type === 'protractor') {
    return { width: 340, height: 185, originX: 170, originY: 160 };
  }
  return { width: 320, height: 195, originX: 160, originY: 98 };
}

export const OVERLAY_DIMENSIONS: Record<GeoOverlayType, OverlayDimensions> = {
  ruler: getOverlayDimensions('ruler', { lengthCm: RULER_DEFAULT_CM }),
  setsquare: getOverlayDimensions('setsquare', { lengthCm: SETSQUARE_DEFAULT_CM }),
  protractor: getOverlayDimensions('protractor'),
  frenchcurve: getOverlayDimensions('frenchcurve'),
};

/**
 * Converts a point in local unrotated overlay coordinates to canvas coordinates.
 * Scale is intentionally locked to 1 so cm graduations stay strictly true-to-scale.
 */
export function localToCanvas(
  local: Point2D,
  overlay: OverlayState,
  dims: OverlayDimensions
): Point2D {
  const s = overlay.scale || 1;
  const dx = (local.x - dims.originX) * s;
  const dy = (local.y - dims.originY) * s;
  const rad = (overlay.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: overlay.x + dims.originX + dx * cos - dy * sin,
    y: overlay.y + dims.originY + dx * sin + dy * cos,
  };
}

/**
 * Converts a point in canvas coordinates to local unrotated overlay coordinates.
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
  let angle = Math.atan2(p.y - cy, p.x - cx);
  if (angle > 0) {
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

// Clear acrylic French Curve matching the classic dual-cutout scrolled drafting curve photo (320x195 box)
const FRENCH_CURVE_OUTER_SEGMENTS: CubicSegment[] = [
  // 1. Large rounded left head arcing up & right along the smooth outer sweeping spine
  { p0: { x: 18, y: 92 }, p1: { x: 12, y: 34 }, p2: { x: 74, y: 10 }, p3: { x: 148, y: 22 } },
  // 2. Smooth sweeping back down-right to the slender lower arm
  { p0: { x: 148, y: 22 }, p1: { x: 218, y: 34 }, p2: { x: 270, y: 78 }, p3: { x: 298, y: 136 } },
  // 3. Round knob tip at the tail end
  { p0: { x: 298, y: 136 }, p1: { x: 308, y: 156 }, p2: { x: 294, y: 176 }, p3: { x: 274, y: 170 } },
  // 4. Inner side sweeping up-left into the lower concave bay
  { p0: { x: 274, y: 170 }, p1: { x: 256, y: 164 }, p2: { x: 254, y: 146 }, p3: { x: 262, y: 134 } },
  { p0: { x: 262, y: 134 }, p1: { x: 242, y: 106 }, p2: { x: 218, y: 92 }, p3: { x: 206, y: 104 } },
  // 5. Middle scroll lobe curving down-left & looping back up into the tight neck notch
  { p0: { x: 206, y: 104 }, p1: { x: 220, y: 122 }, p2: { x: 206, y: 152 }, p3: { x: 180, y: 148 } },
  { p0: { x: 180, y: 148 }, p1: { x: 154, y: 144 }, p2: { x: 148, y: 112 }, p3: { x: 160, y: 92 } },
  // 6. Tight inner notch back around the bottom of the large oval head
  { p0: { x: 160, y: 92 }, p1: { x: 164, y: 80 }, p2: { x: 152, y: 76 }, p3: { x: 144, y: 90 } },
  { p0: { x: 144, y: 90 }, p1: { x: 126, y: 118 }, p2: { x: 88, y: 130 }, p3: { x: 46, y: 122 } },
  { p0: { x: 46, y: 122 }, p1: { x: 26, y: 118 }, p2: { x: 20, y: 106 }, p3: { x: 18, y: 92 } },
];

// Inner D/crescent cutout inside the large oval head
const FRENCH_CURVE_CUTOUT_1_SEGMENTS: CubicSegment[] = [
  { p0: { x: 52, y: 72 }, p1: { x: 54, y: 48 }, p2: { x: 98, y: 42 }, p3: { x: 116, y: 58 } },
  { p0: { x: 116, y: 58 }, p1: { x: 122, y: 66 }, p2: { x: 104, y: 88 }, p3: { x: 88, y: 92 } },
  { p0: { x: 88, y: 92 }, p1: { x: 66, y: 96 }, p2: { x: 50, y: 86 }, p3: { x: 52, y: 72 } },
];

// Inner comma/kidney cutout inside the middle lobe
const FRENCH_CURVE_CUTOUT_2_SEGMENTS: CubicSegment[] = [
  { p0: { x: 178, y: 110 }, p1: { x: 188, y: 104 }, p2: { x: 196, y: 116 }, p3: { x: 190, y: 128 } },
  { p0: { x: 190, y: 128 }, p1: { x: 184, y: 138 }, p2: { x: 168, y: 134 }, p3: { x: 170, y: 120 } },
  { p0: { x: 170, y: 120 }, p1: { x: 170, y: 115 }, p2: { x: 174, y: 112 }, p3: { x: 178, y: 110 } },
];

function sampleSegments(segments: CubicSegment[], stepsPerSeg = 24): Point2D[] {
  const pts: Point2D[] = [];
  for (const seg of segments) {
    for (let i = 0; i < stepsPerSeg; i += 1) {
      pts.push(evaluateCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, i / stepsPerSeg));
    }
  }
  return pts;
}

function segmentsToSvgPath(segments: CubicSegment[]): string {
  const first = segments[0].p0;
  const cmds = [`M ${first.x} ${first.y}`];
  for (const seg of segments) {
    cmds.push(
      `C ${seg.p1.x} ${seg.p1.y}, ${seg.p2.x} ${seg.p2.y}, ${seg.p3.x} ${seg.p3.y}`
    );
  }
  cmds.push('Z');
  return cmds.join(' ');
}

export function sampleFrenchCurvePerimeter(stepsPerSeg = 24): Point2D[] {
  return sampleSegments(FRENCH_CURVE_OUTER_SEGMENTS, stepsPerSeg);
}

export const FRENCH_CURVE_POLYLINE: Point2D[] = sampleSegments(FRENCH_CURVE_OUTER_SEGMENTS, 24);
export const FRENCH_CURVE_CUTOUT_1_POLYLINE: Point2D[] = sampleSegments(
  FRENCH_CURVE_CUTOUT_1_SEGMENTS,
  20
);
export const FRENCH_CURVE_CUTOUT_2_POLYLINE: Point2D[] = sampleSegments(
  FRENCH_CURVE_CUTOUT_2_SEGMENTS,
  18
);

export function buildFrenchCurveSvgPath(): string {
  return segmentsToSvgPath(FRENCH_CURVE_OUTER_SEGMENTS);
}

export function buildFrenchCurveCutoutPaths(): [string, string] {
  return [
    segmentsToSvgPath(FRENCH_CURVE_CUTOUT_1_SEGMENTS),
    segmentsToSvgPath(FRENCH_CURVE_CUTOUT_2_SEGMENTS),
  ];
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
 * Generates 1mm / 5mm / 1cm graduated ticks along the sweeping outer spine of the French Curve.
 */
export function buildFrenchCurveTicks(): CurveTickMark[] {
  const dense = sampleFrenchCurvePerimeter(60);
  // First 2 segments cover the primary outer sweeping spine (indices 0..118)
  const arcPts = dense.slice(0, 118);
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
      const tickLen = isMajor ? 8 : isMid ? 5.5 : 3;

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
              labelX: px + nx * 14,
              labelY: py + ny * 14 + 2.5,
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

export function getEdgesForOverlay(
  type: GeoOverlayType,
  overlay: OverlayState
): SnapEdgeCandidate[] {
  const dims = getOverlayDimensions(type, overlay);

  if (type === 'ruler') {
    const w = dims.width;
    const h = dims.height;
    return [
      {
        overlayType: 'ruler',
        edgeId: 'ruler-top',
        projectLocal: (p) => projectOntoSegment(p, { x: 0, y: 0 }, { x: w, y: 0 }),
      },
      {
        overlayType: 'ruler',
        edgeId: 'ruler-right',
        projectLocal: (p) => projectOntoSegment(p, { x: w, y: 0 }, { x: w, y: h }),
      },
      {
        overlayType: 'ruler',
        edgeId: 'ruler-bottom',
        projectLocal: (p) => projectOntoSegment(p, { x: w, y: h }, { x: 0, y: h }),
      },
      {
        overlayType: 'ruler',
        edgeId: 'ruler-left',
        projectLocal: (p) => projectOntoSegment(p, { x: 0, y: h }, { x: 0, y: 0 }),
      },
    ];
  }

  if (type === 'setsquare') {
    const s = dims.width;
    const m = 20;
    const b = s - m;
    const inOff = 38;
    const cutLeft = m + inOff;
    const cutBottom = b - inOff;
    const cutTopY = m + Math.round(inOff * 2.414);
    const cutRightX = b - Math.round(inOff * 2.414);
    const candidates: SnapEdgeCandidate[] = [
      {
        overlayType: 'setsquare',
        edgeId: 'setsquare-bottom',
        projectLocal: (p) => projectOntoSegment(p, { x: m, y: b }, { x: b, y: b }),
      },
      {
        overlayType: 'setsquare',
        edgeId: 'setsquare-left',
        projectLocal: (p) => projectOntoSegment(p, { x: m, y: b }, { x: m, y: m }),
      },
      {
        overlayType: 'setsquare',
        edgeId: 'setsquare-hypotenuse',
        projectLocal: (p) => projectOntoSegment(p, { x: b, y: b }, { x: m, y: m }),
      },
    ];
    if (cutRightX > cutLeft + 24 && cutBottom > cutTopY + 24) {
      candidates.push(
        {
          overlayType: 'setsquare',
          edgeId: 'setsquare-inner-left',
          projectLocal: (p) =>
            projectOntoSegment(p, { x: cutLeft, y: cutBottom }, { x: cutLeft, y: cutTopY }),
        },
        {
          overlayType: 'setsquare',
          edgeId: 'setsquare-inner-bottom',
          projectLocal: (p) =>
            projectOntoSegment(p, { x: cutLeft, y: cutBottom }, { x: cutRightX, y: cutBottom }),
        },
        {
          overlayType: 'setsquare',
          edgeId: 'setsquare-inner-hyp',
          projectLocal: (p) =>
            projectOntoSegment(p, { x: cutLeft, y: cutTopY }, { x: cutRightX, y: cutBottom }),
        }
      );
    }
    return candidates;
  }

  if (type === 'protractor') {
    return [
      {
        overlayType: 'protractor',
        edgeId: 'protractor-arc',
        projectLocal: (p) => projectOntoUpperArc(p, 170, 160, 150),
      },
      {
        overlayType: 'protractor',
        edgeId: 'protractor-right',
        projectLocal: (p) => projectOntoSegment(p, { x: 320, y: 160 }, { x: 324, y: 182 }),
      },
      {
        overlayType: 'protractor',
        edgeId: 'protractor-base',
        projectLocal: (p) => projectOntoSegment(p, { x: 16, y: 182 }, { x: 324, y: 182 }),
      },
      {
        overlayType: 'protractor',
        edgeId: 'protractor-left',
        projectLocal: (p) => projectOntoSegment(p, { x: 16, y: 182 }, { x: 20, y: 160 }),
      },
      {
        overlayType: 'protractor',
        edgeId: 'protractor-inner-arc',
        projectLocal: (p) => projectOntoUpperArc(p, 170, 160, 35),
      },
      {
        overlayType: 'protractor',
        edgeId: 'protractor-inner-base',
        projectLocal: (p) => projectOntoSegment(p, { x: 135, y: 160 }, { x: 205, y: 160 }),
      },
    ];
  }

  return [
    {
      overlayType: 'frenchcurve',
      edgeId: 'frenchcurve-outer',
      projectLocal: (p) => projectOntoClosedPolyline(p, FRENCH_CURVE_POLYLINE),
    },
    {
      overlayType: 'frenchcurve',
      edgeId: 'frenchcurve-cutout-1',
      projectLocal: (p) => projectOntoClosedPolyline(p, FRENCH_CURVE_CUTOUT_1_POLYLINE),
    },
    {
      overlayType: 'frenchcurve',
      edgeId: 'frenchcurve-cutout-2',
      projectLocal: (p) => projectOntoClosedPolyline(p, FRENCH_CURVE_CUTOUT_2_POLYLINE),
    },
  ];
}

/**
 * Finds the nearest ruler edge within `thresholdPx`, or keeps snapping to `lockedTarget`'s
 * overlay (allowing seamless corner transitions around the full contour of that ruler).
 */
export function snapPointerToRulers(
  canvasPt: Point2D,
  overlays: Record<GeoOverlayType, OverlayState>,
  thresholdPx = 24,
  lockedTarget: { overlayType: GeoOverlayType; edgeId: string } | null = null
): SnapResult {
  if (lockedTarget) {
    const overlay = overlays[lockedTarget.overlayType];
    if (overlay && overlay.open) {
      const dims = getOverlayDimensions(lockedTarget.overlayType, overlay);
      const localPt = canvasToLocal(canvasPt, overlay, dims);
      const edges = getEdgesForOverlay(lockedTarget.overlayType, overlay);

      let bestScore = Infinity;
      let bestResult: SnapResult | null = null;

      for (const candidate of edges) {
        const projectedLocal = candidate.projectLocal(localPt);
        const snappedCanvas = localToCanvas(projectedLocal.point, overlay, dims);
        const canvasDist = Math.hypot(
          canvasPt.x - snappedCanvas.x,
          canvasPt.y - snappedCanvas.y
        );
        // Apply 4px hysteresis bonus to current edge so intersections stay stable,
        // while allowing smooth corner transitions onto adjacent edges within reach
        const isCurrent = candidate.edgeId === lockedTarget.edgeId;
        const score = isCurrent ? canvasDist - 4 : canvasDist;
        if ((isCurrent || canvasDist <= thresholdPx) && score < bestScore) {
          bestScore = score;
          bestResult = {
            snapped: true,
            point: snappedCanvas,
            overlayType: lockedTarget.overlayType,
            edgeId: candidate.edgeId,
            distance: canvasDist,
          };
        }
      }

      if (bestResult) return bestResult;
    }
  }

  let best: SnapResult = {
    snapped: false,
    point: canvasPt,
    overlayType: null,
    edgeId: null,
    distance: Infinity,
  };

  const overlayTypes: GeoOverlayType[] = ['ruler', 'setsquare', 'protractor', 'frenchcurve'];
  for (const type of overlayTypes) {
    const overlay = overlays[type];
    if (!overlay || !overlay.open) continue;
    const dims = getOverlayDimensions(type, overlay);
    const localPt = canvasToLocal(canvasPt, overlay, dims);
    const edges = getEdgesForOverlay(type, overlay);

    for (const candidate of edges) {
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
          overlayType: type,
          edgeId: candidate.edgeId,
          distance: canvasDist,
        };
      }
    }
  }

  return best;
}

export interface RulerClipPolygons {
  overlayType: GeoOverlayType;
  outer: Point2D[];
  cutouts: Point2D[][];
}

function getPolygonCentroid(poly: Point2D[]): Point2D {
  if (poly.length === 0) return { x: 0, y: 0 };
  let sx = 0;
  let sy = 0;
  for (const p of poly) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / poly.length, y: sy / poly.length };
}

function shrinkOrExpandPolygon(poly: Point2D[], deltaPx: number): Point2D[] {
  if (poly.length < 3 || Math.abs(deltaPx) < 1e-4) return poly;
  const centroid = getPolygonCentroid(poly);
  return poly.map((p) => {
    const dx = centroid.x - p.x;
    const dy = centroid.y - p.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-4) return p;
    const step = Math.min(len * 0.45, deltaPx);
    return {
      x: p.x + (dx / len) * step,
      y: p.y + (dy / len) * step,
    };
  });
}

function buildProtractorOuterLocal(insetPx: number): Point2D[] {
  const cx = 170;
  const cy = 160;
  const r = Math.max(10, 150 - insetPx);
  const pts: Point2D[] = [];
  const steps = 48;
  for (let i = 0; i <= steps; i += 1) {
    const rad = Math.PI - (i / steps) * Math.PI;
    pts.push({
      x: cx + r * Math.cos(rad),
      y: cy - r * Math.sin(rad),
    });
  }
  const baseY = 182 - insetPx;
  const rightX = 324 - insetPx;
  const leftX = 16 + insetPx;
  pts.push({ x: rightX, y: baseY });
  pts.push({ x: leftX, y: baseY });
  return pts;
}

function buildProtractorCutoutLocal(outsetPx: number): Point2D[] {
  const cx = 170;
  const cy = 160;
  const r = 35 + outsetPx;
  const pts: Point2D[] = [];
  const steps = 28;
  for (let i = 0; i <= steps; i += 1) {
    const rad = Math.PI - (i / steps) * Math.PI;
    pts.push({
      x: cx + r * Math.cos(rad),
      y: cy - r * Math.sin(rad),
    });
  }
  pts.push({ x: cx + r, y: cy + outsetPx });
  pts.push({ x: cx - r, y: cy + outsetPx });
  return pts;
}

/**
 * Returns closed canvas-coordinate polygons for a ruler's solid body (`outer`)
 * and any hollow cutouts (`cutouts`) where writing is permitted.
 * `insetPx` gives a narrow rim tolerance so tracing right along the edge is never clipped.
 */
export function getRulerClipPolygons(
  type: GeoOverlayType,
  overlay: OverlayState,
  insetPx = 2
): RulerClipPolygons {
  const dims = getOverlayDimensions(type, overlay);
  const toCanvas = (pt: Point2D) => localToCanvas(pt, overlay, dims);

  if (type === 'ruler') {
    const w = dims.width;
    const h = dims.height;
    const m = Math.max(0, Math.min(10, insetPx));
    const localOuter: Point2D[] = [
      { x: m, y: m },
      { x: w - m, y: m },
      { x: w - m, y: h - m },
      { x: m, y: h - m },
    ];
    return {
      overlayType: 'ruler',
      outer: localOuter.map(toCanvas),
      cutouts: [],
    };
  }

  if (type === 'setsquare') {
    const s = dims.width;
    const m = 20;
    const b = s - m;
    const outerTri: Point2D[] = [
      { x: m, y: b },
      { x: b, y: b },
      { x: m, y: m },
    ];
    const insetOuter = shrinkOrExpandPolygon(outerTri, insetPx * 1.6);

    const inOff = 38;
    const cutLeft = m + inOff;
    const cutBottom = b - inOff;
    const cutTopY = m + Math.round(inOff * 2.414);
    const cutRightX = b - Math.round(inOff * 2.414);
    const cutouts: Point2D[][] = [];
    if (cutRightX > cutLeft + 24 && cutBottom > cutTopY + 24) {
      const innerTri: Point2D[] = [
        { x: cutLeft, y: cutBottom },
        { x: cutLeft, y: cutTopY },
        { x: cutRightX, y: cutBottom },
      ];
      // Expand cutout slightly toward outer edges so cutout-edge tracing stays unclipped
      cutouts.push(shrinkOrExpandPolygon(innerTri, -insetPx * 1.4).map(toCanvas));
    }

    return {
      overlayType: 'setsquare',
      outer: insetOuter.map(toCanvas),
      cutouts,
    };
  }

  if (type === 'protractor') {
    return {
      overlayType: 'protractor',
      outer: buildProtractorOuterLocal(insetPx).map(toCanvas),
      cutouts: [buildProtractorCutoutLocal(insetPx).map(toCanvas)],
    };
  }

  // French Curve: outer spline inset slightly, dual hollow cutouts expanded slightly
  const outer = shrinkOrExpandPolygon(FRENCH_CURVE_POLYLINE, insetPx * 1.2).map(toCanvas);
  const cut1 = shrinkOrExpandPolygon(FRENCH_CURVE_CUTOUT_1_POLYLINE, -insetPx * 1.2).map(
    toCanvas
  );
  const cut2 = shrinkOrExpandPolygon(FRENCH_CURVE_CUTOUT_2_POLYLINE, -insetPx * 1.2).map(
    toCanvas
  );
  return {
    overlayType: 'frenchcurve',
    outer,
    cutouts: [cut1, cut2],
  };
}

export function isPointInPolygon(pt: Point2D, poly: Point2D[]): boolean {
  if (poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;

    const intersects =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi || 1e-9) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

/**
 * Returns true if `canvasPt` lies inside the solid acrylic body of any open ruler
 * (outside its hollow cutouts and beyond `insetPx` from any drawable edge).
 */
export function isPointInsideSolidRulerBody(
  canvasPt: Point2D,
  overlays: Record<GeoOverlayType, OverlayState>,
  insetPx = 2.5
): boolean {
  const types: GeoOverlayType[] = ['ruler', 'setsquare', 'protractor', 'frenchcurve'];
  for (const type of types) {
    const overlay = overlays[type];
    if (!overlay || !overlay.open) continue;
    const polys = getRulerClipPolygons(type, overlay, insetPx);
    if (!isPointInPolygon(canvasPt, polys.outer)) continue;
    const insideCutout = polys.cutouts.some((hole) => isPointInPolygon(canvasPt, hole));
    if (!insideCutout) return true;
  }
  return false;
}

/**
 * Checks whether a linear jump from `a` to `b` passes through the solid body of any open ruler.
 */
export function doesSegmentCrossSolidRulerBody(
  a: Point2D,
  b: Point2D,
  overlays: Record<GeoOverlayType, OverlayState>,
  insetPx = 3
): boolean {
  const dist = Math.hypot(b.x - a.x, b.y - a.y);
  if (dist < 4) return false;
  const steps = Math.min(16, Math.max(2, Math.ceil(dist / 12)));
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const sample = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    if (isPointInsideSolidRulerBody(sample, overlays, insetPx)) {
      return true;
    }
  }
  return false;
}

