import type {
  KhmerFontId,
  PaperElement,
  PaperImageElement,
  PaperTableElement,
  PaperTextBoxElement,
} from '../types/exam';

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
