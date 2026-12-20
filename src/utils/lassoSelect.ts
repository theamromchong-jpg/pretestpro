import type { PaperElement } from '../types/exam';
import type { Point2D, RulerClipPolygonSnapshot, VectorInkOp } from './inkEngine';

export interface SelectionBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function expandBounds(
  current: SelectionBounds | null,
  x: number,
  y: number,
  pad = 0
): SelectionBounds {
  const x0 = x - pad;
  const y0 = y - pad;
  const x1 = x + pad;
  const y1 = y + pad;
  if (!current) {
    return { minX: x0, minY: y0, maxX: x1, maxY: y1 };
  }
  return {
    minX: Math.min(current.minX, x0),
    minY: Math.min(current.minY, y0),
    maxX: Math.max(current.maxX, x1),
    maxY: Math.max(current.maxY, y1),
  };
}

function mergeBounds(
  a: SelectionBounds | null,
  b: SelectionBounds | null
): SelectionBounds | null {
  if (!a) return b;
  if (!b) return a;
  return {
    minX: Math.min(a.minX, b.minX),
    minY: Math.min(a.minY, b.minY),
    maxX: Math.max(a.maxX, b.maxX),
    maxY: Math.max(a.maxY, b.maxY),
  };
}

export function isPointInPolygon(pt: Point2D, polygon: Point2D[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function computePolygonBounds(polygon: Point2D[]): SelectionBounds | null {
  if (polygon.length === 0) return null;
  let bounds: SelectionBounds | null = null;
  for (let i = 0; i < polygon.length; i += 1) {
    bounds = expandBounds(bounds, polygon[i].x, polygon[i].y);
  }
  return bounds;
}

export function computeVectorInkOpBounds(op: VectorInkOp): SelectionBounds | null {
  if (op.kind === 'freehand') {
    if (op.tool === 'eraser') return null;
    const halfW = Math.max(1, op.baseWidth * 0.5);
    let bounds: SelectionBounds | null = null;
    for (const seg of op.segments) {
      for (const pt of seg.points) {
        bounds = expandBounds(bounds, pt.x, pt.y, Math.max(halfW, (pt.w ?? op.baseWidth) * 0.5));
      }
    }
    return bounds;
  }

  if (op.kind === 'highlighter') {
    const halfW = Math.max(2, op.width * 0.5);
    let bounds: SelectionBounds | null = null;
    for (const poly of op.segments) {
      for (const pt of poly) {
        bounds = expandBounds(bounds, pt.x, pt.y, halfW);
      }
    }
    return bounds;
  }

  if (op.kind === 'smart-shape') {
    const halfW = Math.max(1, op.width * 0.5);
    let bounds: SelectionBounds | null = null;
    if (op.shapeType === 'line') {
      for (const pt of op.points) {
        bounds = expandBounds(bounds, pt.x, pt.y, halfW);
      }
      return bounds;
    }
    bounds = expandBounds(bounds, op.bounds.x, op.bounds.y, halfW);
    bounds = expandBounds(
      bounds,
      op.bounds.x + op.bounds.width,
      op.bounds.y + op.bounds.height,
      halfW
    );
    for (const pt of op.points) {
      bounds = expandBounds(bounds, pt.x, pt.y, halfW);
    }
    return bounds;
  }

  // shape
  const halfW = Math.max(1, op.width * 0.5);
  if (op.tool === 'compass') {
    const radius = Math.hypot(op.to.x - op.from.x, op.to.y - op.from.y);
    return {
      minX: op.from.x - radius - halfW,
      minY: op.from.y - radius - halfW,
      maxX: op.from.x + radius + halfW,
      maxY: op.from.y + radius + halfW,
    };
  }
  if (op.tool === 'parabola') {
    const dx = op.to.x - op.from.x;
    const span = Math.abs(dx) * 1.3;
    const a = Math.abs(dx) >= 2 ? (op.to.y - op.from.y) / (dx * dx) : 0;
    let bounds: SelectionBounds | null = null;
    const steps = 16;
    for (let i = 0; i <= steps; i += 1) {
      const x = op.from.x - span + (span * 2 * i) / steps;
      const y = op.from.y + a * (x - op.from.x) * (x - op.from.x);
      bounds = expandBounds(bounds, x, y, halfW);
    }
    return bounds;
  }

  let bounds: SelectionBounds | null = null;
  bounds = expandBounds(bounds, op.from.x, op.from.y, halfW);
  bounds = expandBounds(bounds, op.to.x, op.to.y, halfW);
  return bounds;
}

function sampleOpPoints(op: VectorInkOp): Point2D[] {
  const pts: Point2D[] = [];
  if (op.kind === 'freehand') {
    if (op.tool === 'eraser') return pts;
    for (const seg of op.segments) {
      const step = Math.max(1, Math.floor(seg.points.length / 20));
      for (let i = 0; i < seg.points.length; i += step) {
        pts.push({ x: seg.points[i].x, y: seg.points[i].y });
      }
      if (seg.points.length > 0) {
        const last = seg.points[seg.points.length - 1];
        pts.push({ x: last.x, y: last.y });
      }
    }
    return pts;
  }

  if (op.kind === 'highlighter') {
    for (const poly of op.segments) {
      const step = Math.max(1, Math.floor(poly.length / 16));
      for (let i = 0; i < poly.length; i += step) {
        pts.push({ x: poly[i].x, y: poly[i].y });
      }
    }
    return pts;
  }

  if (op.kind === 'smart-shape') {
    const { x, y, width, height } = op.bounds;
    pts.push({ x: x + width * 0.5, y: y + height * 0.5 });
    const step = Math.max(1, Math.floor(op.points.length / 18));
    for (let i = 0; i < op.points.length; i += step) {
      pts.push({ x: op.points[i].x, y: op.points[i].y });
    }
    if (op.shapeType !== 'line') {
      pts.push(
        { x, y },
        { x: x + width, y },
        { x: x + width, y: y + height },
        { x, y: y + height }
      );
    } else if (op.points.length >= 2) {
      pts.push({
        x: (op.points[0].x + op.points[op.points.length - 1].x) * 0.5,
        y: (op.points[0].y + op.points[op.points.length - 1].y) * 0.5,
      });
    }
    return pts;
  }

  // shape
  pts.push(
    { x: op.from.x, y: op.from.y },
    { x: op.to.x, y: op.to.y },
    { x: (op.from.x + op.to.x) * 0.5, y: (op.from.y + op.to.y) * 0.5 }
  );
  if (op.tool === 'compass') {
    const r = Math.hypot(op.to.x - op.from.x, op.to.y - op.from.y);
    for (let i = 0; i < 8; i += 1) {
      const a = (i * Math.PI * 2) / 8;
      pts.push({ x: op.from.x + Math.cos(a) * r, y: op.from.y + Math.sin(a) * r });
    }
  } else if (op.tool === 'rect') {
    pts.push(
      { x: op.from.x, y: op.to.y },
      { x: op.to.x, y: op.from.y }
    );
  }
  return pts;
}

export function selectVectorOpIndicesInLasso(
  ops: VectorInkOp[],
  lassoPolygon: Point2D[]
): number[] {
  if (lassoPolygon.length < 3) return [];
  const lassoBounds = computePolygonBounds(lassoPolygon);
  if (!lassoBounds) return [];

  const selected: number[] = [];
  for (let i = 0; i < ops.length; i += 1) {
    const op = ops[i];
    const bounds = computeVectorInkOpBounds(op);
    if (!bounds) continue;
    // Fast bbox reject
    if (
      bounds.maxX < lassoBounds.minX ||
      bounds.minX > lassoBounds.maxX ||
      bounds.maxY < lassoBounds.minY ||
      bounds.minY > lassoBounds.maxY
    ) {
      continue;
    }

    const samples = sampleOpPoints(op);
    if (samples.length === 0) continue;

    let insideCount = 0;
    for (const pt of samples) {
      if (isPointInPolygon(pt, lassoPolygon)) insideCount += 1;
    }
    const center = {
      x: (bounds.minX + bounds.maxX) * 0.5,
      y: (bounds.minY + bounds.maxY) * 0.5,
    };
    if (isPointInPolygon(center, lassoPolygon) || insideCount / samples.length >= 0.35) {
      selected.push(i);
    }
  }
  return selected;
}

export function computePaperElementBounds(el: PaperElement): SelectionBounds {
  const estHeight =
    el.type === 'table'
      ? Math.max(80, el.rows * (el.fontSize + 18))
      : el.height;
  return {
    minX: el.x,
    minY: el.y,
    maxX: el.x + el.width,
    maxY: el.y + estHeight,
  };
}

export function selectElementIdsInLasso(
  elements: PaperElement[],
  lassoPolygon: Point2D[]
): string[] {
  if (lassoPolygon.length < 3) return [];
  const lassoBounds = computePolygonBounds(lassoPolygon);
  if (!lassoBounds) return [];

  const ids: string[] = [];
  for (const el of elements) {
    const b = computePaperElementBounds(el);
    if (
      b.maxX < lassoBounds.minX ||
      b.minX > lassoBounds.maxX ||
      b.maxY < lassoBounds.minY ||
      b.minY > lassoBounds.maxY
    ) {
      continue;
    }
    const cx = (b.minX + b.maxX) * 0.5;
    const cy = (b.minY + b.maxY) * 0.5;
    const testPts: Point2D[] = [
      { x: cx, y: cy },
      { x: b.minX, y: b.minY },
      { x: b.maxX, y: b.minY },
      { x: b.maxX, y: b.maxY },
      { x: b.minX, y: b.maxY },
    ];
    if (isPointInPolygon({ x: cx, y: cy }, lassoPolygon) || testPts.some((p) => isPointInPolygon(p, lassoPolygon))) {
      ids.push(el.id);
    }
  }
  return ids;
}

export function computeCombinedSelectionBounds(
  ops: VectorInkOp[],
  opIndices: number[],
  elements: PaperElement[],
  elementIds: string[],
  pad = 8
): SelectionBounds | null {
  let combined: SelectionBounds | null = null;
  for (const idx of opIndices) {
    const op = ops[idx];
    if (!op) continue;
    combined = mergeBounds(combined, computeVectorInkOpBounds(op));
  }
  if (elementIds.length > 0) {
    const idSet = new Set(elementIds);
    for (const el of elements) {
      if (idSet.has(el.id)) {
        combined = mergeBounds(combined, computePaperElementBounds(el));
      }
    }
  }
  if (!combined) return null;
  return {
    minX: combined.minX - pad,
    minY: combined.minY - pad,
    maxX: combined.maxX + pad,
    maxY: combined.maxY + pad,
  };
}

export function isPointInsideBounds(
  pt: Point2D,
  bounds: SelectionBounds | null,
  pad = 8
): boolean {
  if (!bounds) return false;
  return (
    pt.x >= bounds.minX - pad &&
    pt.x <= bounds.maxX + pad &&
    pt.y >= bounds.minY - pad &&
    pt.y <= bounds.maxY + pad
  );
}

function translateClipSnapshots(
  clips: RulerClipPolygonSnapshot[] | undefined,
  dx: number,
  dy: number
): RulerClipPolygonSnapshot[] | undefined {
  if (!clips) return undefined;
  return clips.map((c) => ({
    outer: c.outer.map((p) => ({ x: p.x + dx, y: p.y + dy })),
    cutouts: c.cutouts.map((hole) => hole.map((p) => ({ x: p.x + dx, y: p.y + dy }))),
  }));
}

export function translateVectorInkOp(
  op: VectorInkOp,
  dx: number,
  dy: number
): VectorInkOp {
  if (op.kind === 'freehand') {
    return {
      ...op,
      segments: op.segments.map((seg) => ({
        mode: seg.mode,
        points: seg.points.map((p) => ({
          x: p.x + dx,
          y: p.y + dy,
          ...(p.w !== undefined ? { w: p.w } : {}),
        })),
      })),
      clips: translateClipSnapshots(op.clips, dx, dy),
    };
  }
  if (op.kind === 'highlighter') {
    return {
      ...op,
      segments: op.segments.map((poly) =>
        poly.map((p) => ({ x: p.x + dx, y: p.y + dy }))
      ),
      clips: translateClipSnapshots(op.clips, dx, dy),
    };
  }
  if (op.kind === 'smart-shape') {
    return {
      ...op,
      points: op.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
      bounds: {
        ...op.bounds,
        x: op.bounds.x + dx,
        y: op.bounds.y + dy,
      },
      clips: translateClipSnapshots(op.clips, dx, dy),
    };
  }
  return {
    ...op,
    from: { x: op.from.x + dx, y: op.from.y + dy },
    to: { x: op.to.x + dx, y: op.to.y + dy },
    clips: translateClipSnapshots(op.clips, dx, dy),
  };
}

export function translatePaperElement(
  el: PaperElement,
  dx: number,
  dy: number
): PaperElement {
  return {
    ...el,
    x: el.x + dx,
    y: el.y + dy,
  };
}

export function duplicateSelectedVectorInkOps(
  ops: VectorInkOp[],
  opIndices: number[],
  offset: Point2D = { x: 24, y: 24 }
): { nextOps: VectorInkOp[]; newIndices: number[] } {
  const nextOps = [...ops];
  const newIndices: number[] = [];
  for (const idx of opIndices) {
    const src = ops[idx];
    if (!src) continue;
    nextOps.push(translateVectorInkOp(src, offset.x, offset.y));
    newIndices.push(nextOps.length - 1);
  }
  return { nextOps, newIndices };
}

export function removeSelectedVectorInkOps(
  ops: VectorInkOp[],
  opIndices: number[]
): VectorInkOp[] {
  const removeSet = new Set(opIndices);
  return ops.filter((_, idx) => !removeSet.has(idx));
}
