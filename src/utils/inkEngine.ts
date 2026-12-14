import type { PaperSizeMode, PenToolType } from '../types/exam';

export const MIN_PAPER_ZOOM = 0.4;
export const MAX_PAPER_ZOOM = 3.0;

export const A4_PORTRAIT_SIZE = { width: 794, height: 1123 } as const;
export const A4_LANDSCAPE_SIZE = { width: 1123, height: 794 } as const;
export const MAX_SAFE_CANVAS_DIM = 2400;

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
  maxCanvasDimension = MAX_SAFE_CANVAS_DIM
): number {
  const preferred = Math.min(2, Math.max(1.25, devicePixelRatio || 1));
  const safeW = Math.max(1, logicalWidth);
  const safeH = Math.max(1, logicalHeight);
  const maxByDim = Math.min(maxCanvasDimension / safeW, maxCanvasDimension / safeH);
  return Math.max(1, Math.min(preferred, maxByDim));
}

export interface Point2D {
  x: number;
  y: number;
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

