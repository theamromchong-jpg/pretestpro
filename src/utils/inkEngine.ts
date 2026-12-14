import type { PaperSizeMode, PenToolType } from '../types/exam';

export const MIN_PAPER_ZOOM = 0.4;
export const MAX_PAPER_ZOOM = 3.0;

export const A4_PORTRAIT_SIZE = { width: 794, height: 1123 } as const;
export const A4_LANDSCAPE_SIZE = { width: 1123, height: 794 } as const;
export const MAX_SAFE_CANVAS_DIM = 4096;
export const MAX_SAFE_CANVAS_AREA = 14_000_000;

export function clampPaperZoom(zoom: number): number {
  return Math.round(Math.min(MAX_PAPER_ZOOM, Math.max(MIN_PAPER_ZOOM, zoom)) * 100) / 100;
}

export function resolvePaperDimensions(
  mode: PaperSizeMode,
  wrapperWidth: number,
  wrapperHeight: number
): { logicalWidth: number; logicalHeight: number; baseScale: number } {
  const safeWrapperW = Math.max(320, Math.floor(wrapperWidth || 800));
  const safeWrapperH = Math.max(240, Math.floor(wrapperHeight || 560));

  if (mode === 'a4-portrait') {
    const padW = safeWrapperW < 520 ? 12 : 28;
    const baseScale = Math.min(1, (safeWrapperW - padW) / A4_PORTRAIT_SIZE.width);
    return {
      logicalWidth: A4_PORTRAIT_SIZE.width,
      logicalHeight: A4_PORTRAIT_SIZE.height,
      baseScale: Math.max(0.25, Math.round(baseScale * 1000) / 1000),
    };
  }

  if (mode === 'a4-landscape') {
    const padW = safeWrapperW < 520 ? 12 : 28;
    const baseScale = Math.min(1, (safeWrapperW - padW) / A4_LANDSCAPE_SIZE.width);
    return {
      logicalWidth: A4_LANDSCAPE_SIZE.width,
      logicalHeight: A4_LANDSCAPE_SIZE.height,
      baseScale: Math.max(0.25, Math.round(baseScale * 1000) / 1000),
    };
  }

  return {
    logicalWidth: safeWrapperW,
    logicalHeight: safeWrapperH,
    baseScale: 1,
  };
}

export function computeFitPageZoom(
  mode: PaperSizeMode,
  wrapperWidth: number,
  wrapperHeight: number
): number {
  const dims = resolvePaperDimensions(mode, wrapperWidth, wrapperHeight);
  const availW = Math.max(200, wrapperWidth - 24);
  const availH = Math.max(200, wrapperHeight - 24);
  const targetTotalScale = Math.min(availW / dims.logicalWidth, availH / dims.logicalHeight);
  return clampPaperZoom(targetTotalScale / Math.max(0.1, dims.baseScale));
}

export function computeSafeBackingScale(
  logicalWidth: number,
  logicalHeight: number,
  devicePixelRatio = 1,
  maxCanvasDimension = MAX_SAFE_CANVAS_DIM,
  effectiveZoom = 1,
  maxCanvasArea = MAX_SAFE_CANVAS_AREA
): number {
  const safeW = Math.max(1, logicalWidth);
  const safeH = Math.max(1, logicalHeight);
  const safeDpr = Math.max(1.25, Math.min(3, devicePixelRatio || 1));
  const zoomBoost = Math.max(1, Number.isFinite(effectiveZoom) ? effectiveZoom : 1);
  const preferred =
    zoomBoost > 1.05
      ? Math.min(4.5, Math.max(2, safeDpr) * zoomBoost)
      : Math.min(2.25, safeDpr);

  const maxByDim = Math.min(maxCanvasDimension / safeW, maxCanvasDimension / safeH);
  const maxByArea = Math.sqrt(Math.max(1, maxCanvasArea) / (safeW * safeH));
  const clamped = Math.max(1, Math.min(preferred, maxByDim, maxByArea));
  return Math.round(clamped * 1000) / 1000;
}

export function computePointerMinMoveDistSq(effectiveZoom = 1): number {
  const safeZoom = Math.max(1, Number.isFinite(effectiveZoom) ? effectiveZoom : 1);
  return Math.max(0.03, 0.25 / (safeZoom * safeZoom));
}

export interface Point2D {
  x: number;
  y: number;
}

export interface InkPoint extends Point2D {
  w?: number;
}

export interface RulerClipPolygonSnapshot {
  outer: Point2D[];
  cutouts: Point2D[][];
}

export interface FreehandInkSegment {
  mode: 'quadratic' | 'linear';
  points: InkPoint[];
}

export type VectorInkOp =
  | {
      kind: 'freehand';
      tool: 'pen' | 'pencil' | 'eraser';
      color: string;
      alpha: number;
      baseWidth: number;
      segments: FreehandInkSegment[];
      clips?: RulerClipPolygonSnapshot[];
    }
  | {
      kind: 'highlighter';
      color: string;
      alpha: number;
      width: number;
      segments: Point2D[][];
      clips?: RulerClipPolygonSnapshot[];
    }
  | {
      kind: 'shape';
      tool: 'line' | 'dashed' | 'rect' | 'arrow' | 'compass' | 'parabola';
      color: string;
      width: number;
      from: Point2D;
      to: Point2D;
      clips?: RulerClipPolygonSnapshot[];
    };

export function applyClipSnapshotsOnCtx(
  ctx: CanvasRenderingContext2D,
  logicalWidth: number,
  logicalHeight: number,
  clips?: RulerClipPolygonSnapshot[]
): void {
  if (!clips || clips.length === 0) return;
  for (const polys of clips) {
    if (polys.outer.length < 3) continue;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(logicalWidth, 0);
    ctx.lineTo(logicalWidth, logicalHeight);
    ctx.lineTo(0, logicalHeight);
    ctx.closePath();

    ctx.moveTo(polys.outer[0].x, polys.outer[0].y);
    for (let i = 1; i < polys.outer.length; i += 1) {
      ctx.lineTo(polys.outer[i].x, polys.outer[i].y);
    }
    ctx.closePath();

    for (const hole of polys.cutouts) {
      if (hole.length < 3) continue;
      ctx.moveTo(hole[0].x, hole[0].y);
      for (let i = 1; i < hole.length; i += 1) {
        ctx.lineTo(hole[i].x, hole[i].y);
      }
      ctx.closePath();
    }
    ctx.clip('evenodd');
  }
}

export function drawArrowGeometryOnCtx(
  ctx: CanvasRenderingContext2D,
  fromx: number,
  fromy: number,
  tox: number,
  toy: number,
  width: number
): void {
  const headlen = 10 + width * 1.5;
  const angle = Math.atan2(toy - fromy, tox - fromx);
  ctx.beginPath();
  ctx.moveTo(fromx, fromy);
  ctx.lineTo(tox, toy);
  ctx.lineTo(
    tox - headlen * Math.cos(angle - Math.PI / 6),
    toy - headlen * Math.sin(angle - Math.PI / 6)
  );
  ctx.moveTo(tox, toy);
  ctx.lineTo(
    tox - headlen * Math.cos(angle + Math.PI / 6),
    toy - headlen * Math.sin(angle + Math.PI / 6)
  );
  ctx.stroke();
}

export function drawParabolaGeometryOnCtx(
  ctx: CanvasRenderingContext2D,
  vx: number,
  vy: number,
  px: number,
  py: number,
  color: string
): void {
  const dx = px - vx;
  const dy = py - vy;
  if (Math.abs(dx) < 2) return;
  const a = dy / (dx * dx);
  const span = Math.abs(dx) * 1.3;
  ctx.beginPath();
  for (let x = vx - span; x <= vx + span; x += 2) {
    const y = vy + a * Math.pow(x - vx, 2);
    if (x === vx - span) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(vx, vy, 3, 0, Math.PI * 2);
  ctx.fill();
}

export function renderVectorInkOpOnCtx(
  ctx: CanvasRenderingContext2D,
  op: VectorInkOp,
  logicalWidth: number,
  logicalHeight: number,
  backingScale: number
): void {
  ctx.save();
  ctx.setTransform(backingScale, 0, 0, backingScale, 0, 0);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash([]);

  if (op.kind === 'freehand') {
    if (op.tool !== 'eraser') {
      applyClipSnapshotsOnCtx(ctx, logicalWidth, logicalHeight, op.clips);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = op.alpha;
      ctx.strokeStyle = op.color;
      ctx.fillStyle = op.color;
    } else {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.globalAlpha = 1.0;
      ctx.fillStyle = '#000000';
    }

    for (const seg of op.segments) {
      if (seg.points.length === 0) continue;
      const p0 = seg.points[0];
      if (seg.points.length === 1) {
        const w0 = p0.w ?? op.baseWidth;
        ctx.beginPath();
        ctx.arc(p0.x, p0.y, w0 * 0.5, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      if (seg.mode === 'linear') {
        for (let i = 1; i < seg.points.length; i += 1) {
          const prev = seg.points[i - 1];
          const curr = seg.points[i];
          ctx.lineWidth = curr.w ?? op.baseWidth;
          ctx.beginPath();
          ctx.moveTo(prev.x, prev.y);
          ctx.lineTo(curr.x, curr.y);
          ctx.stroke();
        }
        continue;
      }

      let batchWidth = p0.w ?? op.baseWidth;
      let anchor: Point2D = { x: p0.x, y: p0.y };
      ctx.lineWidth = batchWidth;
      ctx.beginPath();
      ctx.moveTo(anchor.x, anchor.y);

      for (let i = 1; i < seg.points.length; i += 1) {
        const prev = seg.points[i - 1];
        const curr = seg.points[i];
        const nextWidth = curr.w ?? batchWidth;
        const mid = computeQuadraticMidpoint(prev, curr);

        if (shouldFlushStrokeBatch(batchWidth, nextWidth)) {
          ctx.stroke();
          batchWidth = nextWidth;
          ctx.lineWidth = nextWidth;
          ctx.beginPath();
          ctx.moveTo(anchor.x, anchor.y);
        }

        ctx.quadraticCurveTo(prev.x, prev.y, mid.x, mid.y);
        anchor = mid;
      }
      ctx.stroke();

      const last = seg.points[seg.points.length - 1];
      ctx.lineWidth = batchWidth;
      ctx.beginPath();
      ctx.moveTo(anchor.x, anchor.y);
      ctx.lineTo(last.x, last.y);
      ctx.stroke();
    }

    ctx.restore();
    return;
  }

  if (op.kind === 'highlighter') {
    applyClipSnapshotsOnCtx(ctx, logicalWidth, logicalHeight, op.clips);
    ctx.globalCompositeOperation = 'destination-over';
    ctx.globalAlpha = op.alpha;
    ctx.strokeStyle = op.color;
    ctx.fillStyle = op.color;
    ctx.lineWidth = op.width;

    let hasStroke = false;
    ctx.beginPath();
    for (const poly of op.segments) {
      if (poly.length === 0) continue;
      if (poly.length === 1) {
        ctx.moveTo(poly[0].x, poly[0].y);
        ctx.lineTo(poly[0].x + 0.01, poly[0].y + 0.01);
        hasStroke = true;
        continue;
      }
      ctx.moveTo(poly[0].x, poly[0].y);
      for (let i = 1; i < poly.length; i += 1) {
        ctx.lineTo(poly[i].x, poly[i].y);
      }
      hasStroke = true;
    }
    if (hasStroke) {
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  applyClipSnapshotsOnCtx(ctx, logicalWidth, logicalHeight, op.clips);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1.0;
  ctx.strokeStyle = op.color;
  ctx.fillStyle = op.color;
  ctx.lineWidth = op.width;

  const { x: sx, y: sy } = op.from;
  const { x: tx, y: ty } = op.to;

  if (op.tool === 'line') {
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
  } else if (op.tool === 'dashed') {
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
  } else if (op.tool === 'rect') {
    ctx.strokeRect(sx, sy, tx - sx, ty - sy);
  } else if (op.tool === 'arrow') {
    drawArrowGeometryOnCtx(ctx, sx, sy, tx, ty, op.width);
  } else if (op.tool === 'compass') {
    const radius = Math.hypot(tx - sx, ty - sy);
    ctx.beginPath();
    ctx.arc(sx, sy, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sx, sy, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (op.tool === 'parabola') {
    drawParabolaGeometryOnCtx(ctx, sx, sy, tx, ty, op.color);
  }

  ctx.restore();
}

export function replayVectorInkOpsOnCtx(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  logicalWidth: number,
  logicalHeight: number,
  backingScale: number,
  ops: VectorInkOp[],
  baseImage?: CanvasImageSource | null
): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  if (baseImage) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(baseImage, 0, 0, canvasWidth, canvasHeight);
  }
  ctx.restore();

  for (let i = 0; i < ops.length; i += 1) {
    renderVectorInkOpOnCtx(ctx, ops[i], logicalWidth, logicalHeight, backingScale);
  }
  ctx.setTransform(backingScale, 0, 0, backingScale, 0, 0);
}

export function clampPaperPan(
  pan: Point2D,
  wrapperWidth: number,
  wrapperHeight: number,
  logicalWidth: number,
  logicalHeight: number,
  effectiveScale: number
): Point2D {
  const scaledW = logicalWidth * effectiveScale;
  const scaledH = logicalHeight * effectiveScale;
  const topPad = scaledW < wrapperWidth ? 12 : 0;

  let x: number;
  if (scaledW <= wrapperWidth) {
    x = (wrapperWidth - scaledW) * 0.5;
  } else {
    const minX = wrapperWidth - scaledW - 16;
    const maxX = 16;
    x = Math.min(maxX, Math.max(minX, pan.x));
  }

  let y: number;
  if (scaledH <= wrapperHeight) {
    y = Math.max(0, (wrapperHeight - scaledH) * 0.5);
  } else {
    const minY = wrapperHeight - scaledH - 20;
    const maxY = topPad;
    y = Math.min(maxY, Math.max(minY, pan.y));
  }

  return {
    x: Math.round(x * 100) / 100,
    y: Math.round(y * 100) / 100,
  };
}

export function computeStrokeWidth(
  tool: PenToolType,
  baseWidth: number,
  pointerType: string,
  pressure: number
): number {
  if (tool === 'highlighter') {
    return baseWidth * 4;
  }
  if (tool === 'pencil') {
    return Math.max(1, baseWidth * 0.6);
  }
  if (tool === 'eraser') {
    return baseWidth * 4;
  }
  const safePressure = pressure > 0 ? Math.min(1, pressure) : 0.5;
  const pressureFactor = pointerType === 'pen' ? 0.45 + safePressure * 1.1 : 1;
  return Math.round(baseWidth * pressureFactor * 10) / 10;
}

export function shouldFlushStrokeBatch(
  currentBatchWidth: number,
  nextWidth: number,
  tolerance = 0.15
): boolean {
  return Math.abs(currentBatchWidth - nextWidth) >= tolerance;
}

export function computeQuadraticMidpoint(prev: Point2D, next: Point2D): Point2D {
  return {
    x: (prev.x + next.x) * 0.5,
    y: (prev.y + next.y) * 0.5,
  };
}

export interface PageLockGuardState {
  pageLocked: boolean;
  totalPages: number;
  activePageIndex: number;
}

export function canSwitchPage(state: PageLockGuardState, nextPageIndex: number): boolean {
  if (state.pageLocked) return false;
  if (nextPageIndex < 0 || nextPageIndex >= state.totalPages) return false;
  return nextPageIndex !== state.activePageIndex;
}

export function canModifyPageStructure(pageLocked: boolean): boolean {
  return !pageLocked;
}

export function canChangePaperZoom(zoomLocked: boolean): boolean {
  return !zoomLocked;
}

