import type {
  ImageBorderStyle,
  ImageCropRect,
  KhmerFontId,
  PaperElement,
  PaperImageElement,
  PaperTableElement,
  PaperTextBoxElement,
} from '../types/exam';

export const DEFAULT_IMAGE_CROP: ImageCropRect = {
  x: 0,
  y: 0,
  width: 1,
  height: 1,
};

export const MIN_IMAGE_CROP_SIZE = 0.08;
export const MAX_IMAGE_BORDER_RADIUS = 160;
export const MAX_IMAGE_BORDER_WIDTH = 20;

export const IMAGE_BORDER_COLOR_PRESETS = [
  '#0f172a',
  '#2563eb',
  '#dc2626',
  '#16a34a',
  '#d97706',
  '#7c3aed',
  '#ffffff',
] as const;

export function normalizeImageCrop(
  crop?: Partial<ImageCropRect> | null
): ImageCropRect {
  if (!crop || typeof crop !== 'object') {
    return { ...DEFAULT_IMAGE_CROP };
  }
  const rawX = typeof crop.x === 'number' && Number.isFinite(crop.x) ? crop.x : 0;
  const rawY = typeof crop.y === 'number' && Number.isFinite(crop.y) ? crop.y : 0;
  const rawW =
    typeof crop.width === 'number' && Number.isFinite(crop.width) ? crop.width : 1;
  const rawH =
    typeof crop.height === 'number' && Number.isFinite(crop.height) ? crop.height : 1;

  const x = Math.max(0, Math.min(1 - MIN_IMAGE_CROP_SIZE, rawX));
  const y = Math.max(0, Math.min(1 - MIN_IMAGE_CROP_SIZE, rawY));
  const width = Math.max(MIN_IMAGE_CROP_SIZE, Math.min(1 - x, rawW));
  const height = Math.max(MIN_IMAGE_CROP_SIZE, Math.min(1 - y, rawH));

  return {
    x: Number(x.toFixed(4)),
    y: Number(y.toFixed(4)),
    width: Number(width.toFixed(4)),
    height: Number(height.toFixed(4)),
  };
}

export function hasActiveImageCrop(crop?: Partial<ImageCropRect> | null): boolean {
  const c = normalizeImageCrop(crop);
  return c.x > 0.002 || c.y > 0.002 || c.width < 0.998 || c.height < 0.998;
}

export function clampImageRotation(deg?: number): number {
  if (typeof deg !== 'number' || !Number.isFinite(deg)) return 0;
  let wrapped = ((((deg + 180) % 360) + 360) % 360) - 180;
  if (wrapped === -180 && deg > 0) wrapped = 180;
  return Math.round(wrapped);
}

export function rotateImageAngle(
  currentDeg: number | undefined,
  deltaDeg: number
): number {
  const base = clampImageRotation(currentDeg);
  return clampImageRotation(base + deltaDeg);
}

export function clampImageBorderRadius(raw?: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 8;
  return Math.max(0, Math.min(MAX_IMAGE_BORDER_RADIUS, Math.round(raw)));
}

export function clampImageBorderWidth(raw?: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(MAX_IMAGE_BORDER_WIDTH, Math.round(raw)));
}

export function sanitizeImageBorderStyle(raw?: unknown): ImageBorderStyle {
  if (raw === 'dashed' || raw === 'double' || raw === 'solid') {
    return raw;
  }
  return 'solid';
}

export function resolveEffectiveImageRadius(
  el: Pick<PaperImageElement, 'width' | 'height' | 'borderRadius'>
): number {
  const radius = clampImageBorderRadius(el.borderRadius);
  const maxHalf = Math.max(0, Math.min(el.width, el.height) / 2);
  return Math.min(radius, maxHalf);
}

export function computeCroppedImageDimensions(params: {
  el: Pick<
    PaperImageElement,
    'width' | 'height' | 'aspectRatio' | 'crop' | 'naturalWidth' | 'naturalHeight'
  >;
  nextCrop: Partial<ImageCropRect>;
  naturalWidth?: number;
  naturalHeight?: number;
}): {
  width: number;
  height: number;
  aspectRatio: number;
  crop: ImageCropRect;
} {
  const prevCrop = normalizeImageCrop(params.el.crop);
  const nextCrop = normalizeImageCrop(params.nextCrop);
  const nw = params.naturalWidth ?? params.el.naturalWidth;
  const nh = params.naturalHeight ?? params.el.naturalHeight;

  const fullRatio =
    nw && nh && nw > 0 && nh > 0
      ? nw / nh
      : (params.el.aspectRatio || 1) * (prevCrop.height / prevCrop.width);

  const nextAspectRatio = Math.max(0.1, fullRatio * (nextCrop.width / nextCrop.height));
  const rawW = params.el.width * (nextCrop.width / prevCrop.width);
  let width = Math.max(80, Math.round(rawW));
  let height = Math.round(width / nextAspectRatio);
  if (height < 50) {
    height = 50;
    width = Math.max(80, Math.round(height * nextAspectRatio));
  }

  return {
    width,
    height,
    aspectRatio: nextAspectRatio,
    crop: nextCrop,
  };
}

export function getCroppedImageInnerCssStyle(crop?: Partial<ImageCropRect>): {
  position: 'absolute';
  left: number;
  top: number;
  maxWidth: 'none';
  maxHeight: 'none';
  width: string;
  height: string;
  transform: string;
} {
  const c = normalizeImageCrop(crop);
  return {
    position: 'absolute',
    left: 0,
    top: 0,
    maxWidth: 'none',
    maxHeight: 'none',
    width: `${(100 / c.width).toFixed(4)}%`,
    height: `${(100 / c.height).toFixed(4)}%`,
    transform: `translate3d(${(-c.x * 100).toFixed(4)}%, ${(-c.y * 100).toFixed(4)}%, 0)`,
  };
}

export interface KhmerFontOption {
  id: KhmerFontId;
  label: string;
  shortLabel: string;
  cssFamily: string;
}

export const KHMER_FONT_OPTIONS: KhmerFontOption[] = [
  {
    id: 'khmer-battambang',
    label: 'Khmer OS Battambang',
    shortLabel: 'Battambang',
    cssFamily: '"Khmer OS Battambang", "KhmerOSBattambang", "Battambang", sans-serif',
  },
  {
    id: 'khmer-muollight',
    label: 'Khmer OS Muol Light',
    shortLabel: 'Muol Light',
    cssFamily: '"Khmer OS Muol Light", "KhmerOSMuolLight", "Moul", serif',
  },
  {
    id: 'khmer-siemreap',
    label: 'Khmer OS Siemreap',
    shortLabel: 'Siemreap',
    cssFamily: '"Khmer OS Siemreap", "KhmerOSSiemreap", "Siemreap", sans-serif',
  },
  {
    id: 'openschool',
    label: 'OpenSchool (Khmer)',
    shortLabel: 'OpenSchool',
    cssFamily: '"OpenSchool", "Khmer OS OpenSchool", "Khmer OS Content", "Hanuman", "Kantumruy Pro", sans-serif',
  },
  {
    id: 'kantumruy',
    label: 'Kantumruy Pro',
    shortLabel: 'Kantumruy',
    cssFamily: '"Kantumruy Pro", "Plus Jakarta Sans", sans-serif',
  },
];

export const MIN_FONT_SIZE = 8;
export const MAX_FONT_SIZE = 160;
export const FONT_SIZE_PRESETS = [10, 12, 14, 16, 18, 20, 24, 28, 36, 48, 64, 72, 96, 120] as const;

export function clampFontSize(raw: number): number {
  if (!Number.isFinite(raw)) return 16;
  return Math.max(MIN_FONT_SIZE, Math.min(MAX_FONT_SIZE, Math.round(raw)));
}

export function computeScaledTextBoxDimensions(
  tb: PaperTextBoxElement,
  nextFontSize: number,
  maxPaperWidth: number = 1120
): { width: number; height: number } {
  const safeSize = clampFontSize(nextFontSize);
  const availableW = Math.max(180, Math.round(maxPaperWidth - tb.x - 16));
  const rawParas = (tb.text || '').split('\n');
  const longestParaLen = rawParas.reduce((m, p) => Math.max(m, p.length), 0);

  let nextWidth = tb.width;
  if (safeSize > tb.fontSize) {
    const scaleRatio = safeSize / Math.max(12, tb.fontSize);
    const estimatedTextWidth = longestParaLen > 0 ? Math.round(longestParaLen * safeSize * 0.65 + 32) : 0;
    const scaledWidth = Math.round(tb.width * Math.min(2.2, scaleRatio));
    nextWidth = Math.min(availableW, Math.max(tb.width, Math.max(scaledWidth, estimatedTextWidth)));
  }

  const charsPerLine = Math.max(4, Math.floor((nextWidth - 16) / (safeSize * 0.62)));
  const totalLines = rawParas.reduce(
    (sum, p) => sum + Math.max(1, Math.ceil(Math.max(1, p.length) / charsPerLine)),
    0
  );
  const lineH = Math.round(safeSize * 1.5);
  const minHeight = Math.max(44, totalLines * lineH + 20, Math.round(safeSize * 2.1) + 16);

  return {
    width: Math.max(120, nextWidth),
    height: Math.max(tb.height, minHeight),
  };
}

function segmentGraphemes(text: string): string[] {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const seg = new Intl.Segmenter('km', { granularity: 'grapheme' });
    return Array.from(seg.segment(text), (s) => s.segment);
  }
  return Array.from(text);
}

export function wrapCanvasTextLines(
  measureFn: (candidate: string) => number,
  text: string,
  maxWidth: number
): string[] {
  const safeMaxW = Math.max(20, maxWidth);
  const rawParas = (text || '').split('\n');
  const lines: string[] = [];

  for (const para of rawParas) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let cur = '';

    const pushWrappedWord = (word: string) => {
      if (measureFn(word) <= safeMaxW) {
        cur = word;
        return;
      }
      const graphemes = segmentGraphemes(word);
      let chunk = '';
      for (const g of graphemes) {
        const nextChunk = chunk + g;
        if (chunk && measureFn(nextChunk) > safeMaxW) {
          lines.push(chunk);
          chunk = g;
        } else {
          chunk = nextChunk;
        }
      }
      cur = chunk;
    };

    for (const w of words) {
      if (!w) continue;
      const cand = cur ? `${cur} ${w}` : w;
      if (measureFn(cand) <= safeMaxW) {
        cur = cand;
      } else {
        if (cur) lines.push(cur);
        cur = '';
        pushWrappedWord(w);
      }
    }
    if (cur) lines.push(cur);
  }

  return lines;
}

export function getKhmerFontCss(fontId: KhmerFontId): string {
  const found = KHMER_FONT_OPTIONS.find((f) => f.id === fontId);
  return found ? found.cssFamily : KHMER_FONT_OPTIONS[0].cssFamily;
}

export function makePageElementsKey(questionId: string, pageIndex: number): string {
  return `${questionId}::${pageIndex}`;
}

export function createElementId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createTextBoxElement(params: {
  x: number;
  y: number;
  fontFamily?: KhmerFontId;
  fontSize?: number;
  color?: string;
  width?: number;
  height?: number;
  text?: string;
  boxed?: boolean;
}): PaperTextBoxElement {
  const safeSize = clampFontSize(params.fontSize ?? 16);
  const minAutoHeight = Math.max(44, Math.round(safeSize * 2.1) + 16);
  return {
    id: createElementId('tb'),
    type: 'textbox',
    x: Math.max(8, Math.round(params.x)),
    y: Math.max(8, Math.round(params.y)),
    width: Math.max(120, Math.round(params.width ?? Math.max(260, safeSize * 7))),
    height: Math.max(minAutoHeight, Math.round(params.height ?? 76)),
    text: params.text ?? '',
    fontFamily: params.fontFamily ?? 'khmer-battambang',
    fontSize: safeSize,
    color: params.color ?? '#0f172a',
    bold: false,
    italic: false,
    underline: false,
    align: 'left',
    boxed: params.boxed ?? true,
  };
}

export function createTableElement(params: {
  x: number;
  y: number;
  rows: number;
  cols: number;
  fontFamily?: KhmerFontId;
  fontSize?: number;
  color?: string;
  width?: number;
  headerRow?: boolean;
}): PaperTableElement {
  const safeRows = Math.max(1, Math.min(12, Math.round(params.rows)));
  const safeCols = Math.max(1, Math.min(10, Math.round(params.cols)));
  const safeSize = Math.min(72, clampFontSize(params.fontSize ?? 14));
  const cells = Array.from({ length: safeRows }, () =>
    Array.from({ length: safeCols }, () => '')
  );
  return {
    id: createElementId('tbl'),
    type: 'table',
    x: Math.max(8, Math.round(params.x)),
    y: Math.max(8, Math.round(params.y)),
    width: Math.max(180, Math.round(params.width ?? Math.min(580, Math.max(260, safeCols * 120)))),
    rows: safeRows,
    cols: safeCols,
    cells,
    fontFamily: params.fontFamily ?? 'khmer-battambang',
    fontSize: safeSize,
    color: params.color ?? '#0f172a',
    headerRow: params.headerRow ?? true,
  };
}

export function createImageElement(params: {
  x: number;
  y: number;
  src: string;
  naturalWidth: number;
  naturalHeight: number;
  maxInitialWidth?: number;
}): PaperImageElement {
  const nw = Math.max(1, params.naturalWidth);
  const nh = Math.max(1, params.naturalHeight);
  const ratio = nw / nh;
  const maxW = params.maxInitialWidth ?? 320;
  const width = Math.min(maxW, Math.max(120, nw));
  const height = Math.max(60, Math.round(width / ratio));

  return {
    id: createElementId('img'),
    type: 'image',
    x: Math.max(8, Math.round(params.x)),
    y: Math.max(8, Math.round(params.y)),
    width: Math.round(width),
    height,
    src: params.src,
    aspectRatio: ratio,
    naturalWidth: Math.round(nw),
    naturalHeight: Math.round(nh),
  };
}

export function resizeTableGrid(
  table: PaperTableElement,
  nextRows: number,
  nextCols: number
): PaperTableElement {
  const rows = Math.max(1, Math.min(12, Math.round(nextRows)));
  const cols = Math.max(1, Math.min(10, Math.round(nextCols)));
  const cells: string[][] = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => table.cells[r]?.[c] ?? '')
  );
  return {
    ...table,
    rows,
    cols,
    cells,
  };
}

export function updateTableCellText(
  table: PaperTableElement,
  rowIdx: number,
  colIdx: number,
  value: string
): PaperTableElement {
  if (rowIdx < 0 || rowIdx >= table.rows || colIdx < 0 || colIdx >= table.cols) {
    return table;
  }
  const nextCells = table.cells.map((row, r) =>
    r === rowIdx ? row.map((cell, c) => (c === colIdx ? value : cell)) : row
  );
  return {
    ...table,
    cells: nextCells,
  };
}

export function shiftPageElementsOnDelete(
  allMap: Record<string, PaperElement[]>,
  questionId: string,
  deletedPageIdx: number,
  currentTotalPages: number
): Record<string, PaperElement[]> {
  const next: Record<string, PaperElement[]> = {};
  const prefix = `${questionId}::`;

  for (const [key, list] of Object.entries(allMap)) {
    if (!key.startsWith(prefix)) {
      next[key] = list;
    }
  }

  for (let i = 0; i < currentTotalPages; i++) {
    const items = allMap[makePageElementsKey(questionId, i)];
    if (!items || items.length === 0) continue;
    if (i < deletedPageIdx) {
      next[makePageElementsKey(questionId, i)] = items;
    } else if (i > deletedPageIdx) {
      next[makePageElementsKey(questionId, i - 1)] = items;
    }
  }

  return next;
}
