import type { PenToolType } from '../types/exam';

export const MIN_PAPER_ZOOM = 0.75;
export const MAX_PAPER_ZOOM = 3.0;

export function clampPaperZoom(zoom: number): number {
  return Math.round(Math.min(MAX_PAPER_ZOOM, Math.max(MIN_PAPER_ZOOM, zoom)) * 100) / 100;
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

export interface Point2D {
  x: number;
  y: number;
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
