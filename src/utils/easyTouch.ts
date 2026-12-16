export interface EasyTouchPoint {
  x: number;
  y: number;
}

export interface EasyTouchSize {
  width: number;
  height: number;
}

export interface EasyTouchStoredPosition {
  xRatio: number;
  yRatio: number;
}

export const EASY_TOUCH_STORAGE_KEY = 'smart_exam_pro_easytouch_pos_v1';
export const EASY_TOUCH_ORB_SIZE = 52;
export const EASY_TOUCH_MARGIN = 12;
export const EASY_TOUCH_DRAG_THRESHOLD_PX = 6;

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (max < min) return min;
  return Math.min(max, Math.max(min, value));
}

export function clampEasyTouchPosition(
  pos: EasyTouchPoint,
  viewport: EasyTouchSize,
  orbSize: number = EASY_TOUCH_ORB_SIZE,
  margin: number = EASY_TOUCH_MARGIN
): EasyTouchPoint {
  const maxX = Math.max(margin, viewport.width - orbSize - margin);
  const maxY = Math.max(margin, viewport.height - orbSize - margin);
  return {
    x: Math.round(clampNumber(pos.x, margin, maxX)),
    y: Math.round(clampNumber(pos.y, margin, maxY)),
  };
}

export function getDefaultEasyTouchPosition(
  viewport: EasyTouchSize,
  orbSize: number = EASY_TOUCH_ORB_SIZE,
  margin: number = EASY_TOUCH_MARGIN
): EasyTouchPoint {
  return clampEasyTouchPosition(
    {
      x: viewport.width - orbSize - 16,
      y: Math.min(78, Math.max(margin, Math.round(viewport.height * 0.1))),
    },
    viewport,
    orbSize,
    margin
  );
}

export function positionToRatio(
  pos: EasyTouchPoint,
  viewport: EasyTouchSize,
  orbSize: number = EASY_TOUCH_ORB_SIZE,
  margin: number = EASY_TOUCH_MARGIN
): EasyTouchStoredPosition {
  const spanX = Math.max(1, viewport.width - orbSize - margin * 2);
  const spanY = Math.max(1, viewport.height - orbSize - margin * 2);
  const clamped = clampEasyTouchPosition(pos, viewport, orbSize, margin);
  return {
    xRatio: clampNumber((clamped.x - margin) / spanX, 0, 1),
    yRatio: clampNumber((clamped.y - margin) / spanY, 0, 1),
  };
}

export function ratioToPosition(
  stored: EasyTouchStoredPosition,
  viewport: EasyTouchSize,
  orbSize: number = EASY_TOUCH_ORB_SIZE,
  margin: number = EASY_TOUCH_MARGIN
): EasyTouchPoint {
  const spanX = Math.max(0, viewport.width - orbSize - margin * 2);
  const spanY = Math.max(0, viewport.height - orbSize - margin * 2);
  return clampEasyTouchPosition(
    {
      x: margin + clampNumber(stored.xRatio, 0, 1) * spanX,
      y: margin + clampNumber(stored.yRatio, 0, 1) * spanY,
    },
    viewport,
    orbSize,
    margin
  );
}

export function loadEasyTouchPosition(
  viewport: EasyTouchSize,
  orbSize: number = EASY_TOUCH_ORB_SIZE,
  margin: number = EASY_TOUCH_MARGIN
): EasyTouchPoint {
  if (typeof window === 'undefined') {
    return getDefaultEasyTouchPosition(viewport, orbSize, margin);
  }
  try {
    const raw = window.localStorage.getItem(EASY_TOUCH_STORAGE_KEY);
    if (!raw) return getDefaultEasyTouchPosition(viewport, orbSize, margin);
    const parsed = JSON.parse(raw) as Partial<EasyTouchStoredPosition>;
    if (typeof parsed?.xRatio !== 'number' || typeof parsed?.yRatio !== 'number') {
      return getDefaultEasyTouchPosition(viewport, orbSize, margin);
    }
    return ratioToPosition(
      { xRatio: parsed.xRatio, yRatio: parsed.yRatio },
      viewport,
      orbSize,
      margin
    );
  } catch {
    return getDefaultEasyTouchPosition(viewport, orbSize, margin);
  }
}

export function saveEasyTouchPosition(
  pos: EasyTouchPoint,
  viewport: EasyTouchSize,
  orbSize: number = EASY_TOUCH_ORB_SIZE,
  margin: number = EASY_TOUCH_MARGIN
): void {
  if (typeof window === 'undefined') return;
  try {
    const ratio = positionToRatio(pos, viewport, orbSize, margin);
    window.localStorage.setItem(EASY_TOUCH_STORAGE_KEY, JSON.stringify(ratio));
  } catch {
    // Ignore storage quota errors
  }
}

export function didExceedEasyTouchDragThreshold(
  start: EasyTouchPoint,
  current: EasyTouchPoint,
  thresholdPx: number = EASY_TOUCH_DRAG_THRESHOLD_PX
): boolean {
  return Math.hypot(current.x - start.x, current.y - start.y) > thresholdPx;
}

export interface EasyTouchMenuAnchor {
  left: number;
  top: number;
  transformOrigin: string;
}

export function computeEasyTouchMenuAnchor(
  orbPos: EasyTouchPoint,
  viewport: EasyTouchSize,
  menuSize: EasyTouchSize,
  orbSize: number = EASY_TOUCH_ORB_SIZE,
  margin: number = EASY_TOUCH_MARGIN,
  gap: number = 10
): EasyTouchMenuAnchor {
  const maxLeft = Math.max(margin, viewport.width - menuSize.width - margin);
  const maxTop = Math.max(margin, viewport.height - menuSize.height - margin);

  const orbCenterX = orbPos.x + orbSize / 2;
  const openLeft = orbCenterX > viewport.width / 2;
  const rawLeft = openLeft ? orbPos.x + orbSize - menuSize.width : orbPos.x;
  const left = Math.round(clampNumber(rawLeft, margin, maxLeft));

  const spaceBelow = viewport.height - (orbPos.y + orbSize + gap + margin);
  const spaceAbove = orbPos.y - (gap + margin);
  const openAbove = spaceBelow < menuSize.height && spaceAbove > spaceBelow;

  const rawTop = openAbove
    ? orbPos.y - gap - menuSize.height
    : orbPos.y + orbSize + gap;
  const top = Math.round(clampNumber(rawTop, margin, maxTop));

  const originX = openLeft ? 'right' : 'left';
  const originY = openAbove ? 'bottom' : 'top';

  return {
    left,
    top,
    transformOrigin: `${originY} ${originX}`,
  };
}
