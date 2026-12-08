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
  return {
    id: createElementId('tb'),
    type: 'textbox',
    x: Math.max(8, Math.round(params.x)),
    y: Math.max(8, Math.round(params.y)),
    width: Math.max(120, Math.round(params.width ?? 260)),
    height: Math.max(44, Math.round(params.height ?? 76)),
    text: params.text ?? '',
    fontFamily: params.fontFamily ?? 'khmer-battambang',
    fontSize: params.fontSize ?? 16,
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
  const cells = Array.from({ length: safeRows }, () =>
    Array.from({ length: safeCols }, () => '')
  );
  return {
    id: createElementId('tbl'),
    type: 'table',
    x: Math.max(8, Math.round(params.x)),
    y: Math.max(8, Math.round(params.y)),
    width: Math.max(180, Math.round(params.width ?? Math.min(520, Math.max(240, safeCols * 110)))),
    rows: safeRows,
    cols: safeCols,
    cells,
    fontFamily: params.fontFamily ?? 'khmer-battambang',
    fontSize: params.fontSize ?? 14,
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
