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

export type EasyTouchLogoId =
  | 'hand'
  | 'arrow'
  | 'laser'
  | 'pen'
  | 'target'
  | 'spark'
  | 'orb'
  | 'wand';

export interface EasyTouchLogoOption {
  id: EasyTouchLogoId;
  label: string;
}

export const EASY_TOUCH_LOGO_OPTIONS: EasyTouchLogoOption[] = [
  { id: 'hand', label: 'ដៃចង្អុល' },
  { id: 'arrow', label: 'រូបព្រួញ' },
  { id: 'laser', label: 'Laser' },
  { id: 'pen', label: 'ប៊ិក' },
  { id: 'target', label: 'គោលដៅ' },
  { id: 'spark', label: 'ផ្កាយ' },
  { id: 'orb', label: 'រង្វង់ភ្លឺ' },
  { id: 'wand', label: 'ដងចង្អុល' },
];

export const DEFAULT_EASY_TOUCH_LOGO: EasyTouchLogoId = 'hand';
export const DEFAULT_EASY_TOUCH_BG_COLOR = '#ffffff';
export const DEFAULT_EASY_TOUCH_BORDER_COLOR = '#0f172a';
export const EASY_TOUCH_BG_COLOR_PRESETS = [
  '#ffffff',
  '#0f172a',
  '#fef08a',
  '#bae6fd',
  '#fbcfe8',
  '#bbf7d0',
];
export const EASY_TOUCH_BORDER_COLOR_PRESETS = [
  '#0f172a',
  '#ffffff',
  '#2563eb',
  '#dc2626',
  '#16a34a',
  '#d97706',
];
export const EASY_TOUCH_STORAGE_KEY = 'smart_exam_pro_easytouch_pos_v1';
export const EASY_TOUCH_LOGO_STORAGE_KEY = 'smart_exam_pro_easytouch_logo_v1';
export const EASY_TOUCH_SIZE_STORAGE_KEY = 'smart_exam_pro_easytouch_size_v1';
export const EASY_TOUCH_NO_RING_STORAGE_KEY = 'smart_exam_pro_easytouch_no_ring_v1';
export const EASY_TOUCH_BG_COLOR_STORAGE_KEY = 'smart_exam_pro_easytouch_bg_color_v1';
export const EASY_TOUCH_BORDER_COLOR_STORAGE_KEY = 'smart_exam_pro_easytouch_border_color_v1';
export const EASY_TOUCH_ORB_SIZE = 52;
export const EASY_TOUCH_MIN_ORB_SIZE = 36;
export const EASY_TOUCH_MAX_ORB_SIZE = 104;
export const EASY_TOUCH_MARGIN = 12;
export const EASY_TOUCH_DRAG_THRESHOLD_PX = 6;

export function isValidEasyTouchLogoId(value: unknown): value is EasyTouchLogoId {
  return (
    typeof value === 'string' &&
    EASY_TOUCH_LOGO_OPTIONS.some((item) => item.id === value)
  );
}

export function loadEasyTouchLogo(): EasyTouchLogoId {
  if (typeof window === 'undefined') return DEFAULT_EASY_TOUCH_LOGO;
  try {
    const raw = window.localStorage.getItem(EASY_TOUCH_LOGO_STORAGE_KEY);
    return isValidEasyTouchLogoId(raw) ? raw : DEFAULT_EASY_TOUCH_LOGO;
  } catch {
    return DEFAULT_EASY_TOUCH_LOGO;
  }
}

export function saveEasyTouchLogo(logoId: EasyTouchLogoId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(EASY_TOUCH_LOGO_STORAGE_KEY, logoId);
  } catch {
    // Ignore storage errors
  }
}

export function clampEasyTouchSize(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return EASY_TOUCH_ORB_SIZE;
  return Math.round(
    Math.min(EASY_TOUCH_MAX_ORB_SIZE, Math.max(EASY_TOUCH_MIN_ORB_SIZE, num))
  );
}

export function loadEasyTouchSize(): number {
  if (typeof window === 'undefined') return EASY_TOUCH_ORB_SIZE;
  try {
    const raw = window.localStorage.getItem(EASY_TOUCH_SIZE_STORAGE_KEY);
    return raw === null ? EASY_TOUCH_ORB_SIZE : clampEasyTouchSize(raw);
  } catch {
    return EASY_TOUCH_ORB_SIZE;
  }
}

export function saveEasyTouchSize(size: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(EASY_TOUCH_SIZE_STORAGE_KEY, String(clampEasyTouchSize(size)));
  } catch {
    // Ignore storage errors
  }
}

export function loadEasyTouchNoRing(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(EASY_TOUCH_NO_RING_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveEasyTouchNoRing(noRing: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(EASY_TOUCH_NO_RING_STORAGE_KEY, noRing ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

export function normalizeEasyTouchHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim().toLowerCase();
  return /^#[0-9a-f]{6}$/.test(trimmed) ? trimmed : fallback;
}

export function isDarkHexColor(hex: string): boolean {
  const clean = normalizeEasyTouchHexColor(hex, '#ffffff');
  const r = parseInt(clean.slice(1, 3), 16) / 255;
  const g = parseInt(clean.slice(3, 5), 16) / 255;
  const b = parseInt(clean.slice(5, 7), 16) / 255;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance < 0.28;
}

export function loadEasyTouchBgColor(): string {
  if (typeof window === 'undefined') return DEFAULT_EASY_TOUCH_BG_COLOR;
  try {
    return normalizeEasyTouchHexColor(
      window.localStorage.getItem(EASY_TOUCH_BG_COLOR_STORAGE_KEY),
      DEFAULT_EASY_TOUCH_BG_COLOR
    );
  } catch {
    return DEFAULT_EASY_TOUCH_BG_COLOR;
  }
}

export function saveEasyTouchBgColor(color: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      EASY_TOUCH_BG_COLOR_STORAGE_KEY,
      normalizeEasyTouchHexColor(color, DEFAULT_EASY_TOUCH_BG_COLOR)
    );
  } catch {
    // Ignore storage errors
  }
}

export function loadEasyTouchBorderColor(): string {
  if (typeof window === 'undefined') return DEFAULT_EASY_TOUCH_BORDER_COLOR;
  try {
    return normalizeEasyTouchHexColor(
      window.localStorage.getItem(EASY_TOUCH_BORDER_COLOR_STORAGE_KEY),
      DEFAULT_EASY_TOUCH_BORDER_COLOR
    );
  } catch {
    return DEFAULT_EASY_TOUCH_BORDER_COLOR;
  }
}

export function saveEasyTouchBorderColor(color: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      EASY_TOUCH_BORDER_COLOR_STORAGE_KEY,
      normalizeEasyTouchHexColor(color, DEFAULT_EASY_TOUCH_BORDER_COLOR)
    );
  } catch {
    // Ignore storage errors
  }
}

export function getEasyTouchLogoHotspot(
  logoId: EasyTouchLogoId,
  noRing: boolean
): { xRatio: number; yRatio: number } {
  switch (logoId) {
    case 'hand':
      return noRing ? { xRatio: 0.456, yRatio: 0.249 } : { xRatio: 0.475, yRatio: 0.358 };
    case 'arrow':
      return noRing ? { xRatio: 0.354, yRatio: 0.262 } : { xRatio: 0.417, yRatio: 0.365 };
    case 'pen':
      return noRing ? { xRatio: 0.5, yRatio: 0.198 } : { xRatio: 0.5, yRatio: 0.329 };
    case 'wand':
      return noRing ? { xRatio: 0.675, yRatio: 0.325 } : { xRatio: 0.599, yRatio: 0.401 };
    case 'laser':
    case 'target':
    case 'spark':
    case 'orb':
    default:
      return { xRatio: 0.5, yRatio: 0.5 };
  }
}

export function getEasyTouchTouchDragHotspot(): { xRatio: number; yRatio: number } {
  return { xRatio: 0.5, yRatio: 0.88 };
}

export function isPointInsideEasyTouchPointerLogo(
  px: number,
  py: number,
  pointerX: number,
  pointerY: number,
  logoSize: number,
  logoId: EasyTouchLogoId,
  noRing: boolean,
  padding?: number,
  touchAnchor: boolean = false
): boolean {
  const hotspot = touchAnchor
    ? getEasyTouchTouchDragHotspot()
    : getEasyTouchLogoHotspot(logoId, noRing);
  const safeSize = clampEasyTouchSize(logoSize);
  const left = pointerX - safeSize * hotspot.xRatio;
  const top = pointerY - safeSize * hotspot.yRatio;
  const pad = padding ?? Math.max(14, Math.round(safeSize * 0.25));
  return (
    px >= left - pad &&
    px <= left + safeSize + pad &&
    py >= top - pad &&
    py <= top + safeSize + pad
  );
}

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
  maxHeight: number;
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

  const orbCenterX = orbPos.x + orbSize / 2;
  const openLeft = orbCenterX > viewport.width / 2;
  const rawLeft = openLeft ? orbPos.x + orbSize - menuSize.width : orbPos.x;
  const left = Math.round(clampNumber(rawLeft, margin, maxLeft));

  const spaceBelow = Math.max(0, viewport.height - (orbPos.y + orbSize + gap + margin));
  const spaceAbove = Math.max(0, orbPos.y - (gap + margin));
  const openAbove = spaceBelow < menuSize.height && spaceAbove > spaceBelow;

  const availableVerticalSpace = openAbove ? spaceAbove : spaceBelow;
  const fallbackViewportMax = Math.max(200, viewport.height - margin * 2);
  const maxHeight = Math.round(
    availableVerticalSpace >= 220 ? availableVerticalSpace : fallbackViewportMax
  );
  const effectiveHeight = Math.min(menuSize.height, maxHeight);
  const maxTop = Math.max(margin, viewport.height - effectiveHeight - margin);

  const rawTop = openAbove
    ? orbPos.y - gap - effectiveHeight
    : orbPos.y + orbSize + gap;
  const top = Math.round(clampNumber(rawTop, margin, maxTop));

  const originX = openLeft ? 'right' : 'left';
  const originY = openAbove ? 'bottom' : 'top';

  return {
    left,
    top,
    maxHeight,
    transformOrigin: `${originY} ${originX}`,
  };
}
