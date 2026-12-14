import type {
  ImageBorderStyle,
  KhmerFontId,
  PaperElement,
  PaperImageElement,
  PaperTableElement,
  PaperTextBoxElement,
  WordAlign,
} from '../types/exam';
import {
  clampFontSize,
  clampImageBorderRadius,
  clampImageBorderWidth,
  clampImageRotation,
  computeScaledTextBoxDimensions,
  createElementId,
  sanitizeImageBorderStyle,
} from './paperElements';

export interface CopiedElementFormat {
  sourceType: 'textbox' | 'table' | 'image' | 'word';
  fontFamily?: KhmerFontId;
  fontSize?: number;
  color?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  align?: WordAlign;
  boxed?: boolean;
  headerRow?: boolean;
  lineHeight?: number;
  borderRadius?: number;
  borderWidth?: number;
  borderColor?: string;
  borderStyle?: ImageBorderStyle;
  rotation?: number;
}

export interface PaperClipboardState {
  elements: PaperElement[];
  pasteGeneration: number;
  copiedFormat: CopiedElementFormat | null;
}

export const INITIAL_PAPER_CLIPBOARD: PaperClipboardState = {
  elements: [],
  pasteGeneration: 0,
  copiedFormat: null,
};

export function clonePaperElement(
  el: PaperElement,
  options?: {
    offsetX?: number;
    offsetY?: number;
    maxWidth?: number;
    maxHeight?: number;
  }
): PaperElement {
  const dx = options?.offsetX ?? 0;
  const dy = options?.offsetY ?? 0;
  const maxW = options?.maxWidth ?? 1200;
  const maxH = options?.maxHeight ?? 900;

  if (el.type === 'textbox') {
    const x = Math.max(8, Math.min(Math.max(8, maxW - el.width - 8), Math.round(el.x + dx)));
    const y = Math.max(8, Math.min(Math.max(8, maxH - el.height - 8), Math.round(el.y + dy)));
    return {
      ...el,
      id: createElementId('tb'),
      x,
      y,
    };
  }

  if (el.type === 'table') {
    const estH = Math.max(80, el.rows * 36);
    const x = Math.max(8, Math.min(Math.max(8, maxW - el.width - 8), Math.round(el.x + dx)));
    const y = Math.max(8, Math.min(Math.max(8, maxH - estH - 8), Math.round(el.y + dy)));
    return {
      ...el,
      id: createElementId('tbl'),
      x,
      y,
      cells: el.cells.map((row) => [...row]),
    };
  }

  const x = Math.max(8, Math.min(Math.max(8, maxW - el.width - 8), Math.round(el.x + dx)));
  const y = Math.max(8, Math.min(Math.max(8, maxH - el.height - 8), Math.round(el.y + dy)));
  return {
    ...el,
    id: createElementId('img'),
    x,
    y,
    crop: el.crop ? { ...el.crop } : undefined,
  };
}

export function copySelectedElements(
  elements: PaperElement[],
  selectedIds: string[]
): PaperElement[] {
  if (selectedIds.length === 0 || elements.length === 0) return [];
  const selectedSet = new Set(selectedIds);
  return elements
    .filter((el) => selectedSet.has(el.id))
    .map((el) => clonePaperElement(el));
}

export function pasteCopiedElements(
  copied: PaperElement[],
  params?: {
    pasteStep?: number;
    maxWidth?: number;
    maxHeight?: number;
  }
): {
  pasted: PaperElement[];
  selectedIds: string[];
} {
  if (copied.length === 0) {
    return { pasted: [], selectedIds: [] };
  }
  const step = Math.max(1, params?.pasteStep ?? 1);
  const offset = 24 * (((step - 1) % 6) + 1);
  const pasted = copied.map((el) =>
    clonePaperElement(el, {
      offsetX: offset,
      offsetY: offset,
      maxWidth: params?.maxWidth,
      maxHeight: params?.maxHeight,
    })
  );
  return {
    pasted,
    selectedIds: pasted.map((el) => el.id),
  };
}

export function extractFormatFromElement(el: PaperElement): CopiedElementFormat {
  if (el.type === 'textbox') {
    return {
      sourceType: 'textbox',
      fontFamily: el.fontFamily,
      fontSize: el.fontSize,
      color: el.color,
      bold: el.bold,
      italic: el.italic,
      underline: el.underline,
      align: el.align,
      boxed: el.boxed,
    };
  }
  if (el.type === 'table') {
    return {
      sourceType: 'table',
      fontFamily: el.fontFamily,
      fontSize: el.fontSize,
      color: el.color,
      headerRow: el.headerRow,
    };
  }
  return {
    sourceType: 'image',
    borderRadius: clampImageBorderRadius(el.borderRadius),
    borderWidth: clampImageBorderWidth(el.borderWidth),
    borderColor: el.borderColor || '#0f172a',
    borderStyle: sanitizeImageBorderStyle(el.borderStyle),
    rotation: clampImageRotation(el.rotation),
  };
}

export function extractFormatFromWordState(state: {
  fontFamily: KhmerFontId;
  fontSize: number;
  color: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  align: WordAlign;
  lineHeight?: number;
}): CopiedElementFormat {
  return {
    sourceType: 'word',
    fontFamily: state.fontFamily,
    fontSize: clampFontSize(state.fontSize),
    color: state.color,
    bold: state.bold,
    italic: state.italic,
    underline: state.underline,
    align: state.align,
    lineHeight: state.lineHeight,
  };
}

export function formatHasTextStyling(fmt: CopiedElementFormat | null | undefined): boolean {
  if (!fmt) return false;
  return Boolean(
    fmt.fontFamily !== undefined ||
      fmt.fontSize !== undefined ||
      fmt.color !== undefined ||
      fmt.bold !== undefined ||
      fmt.italic !== undefined ||
      fmt.underline !== undefined ||
      fmt.align !== undefined
  );
}

export function formatHasImageStyling(fmt: CopiedElementFormat | null | undefined): boolean {
  if (!fmt) return false;
  return Boolean(
    fmt.borderRadius !== undefined ||
      fmt.borderWidth !== undefined ||
      fmt.borderColor !== undefined ||
      fmt.borderStyle !== undefined ||
      fmt.rotation !== undefined
  );
}

export function applyFormatToElement(
  el: PaperElement,
  fmt: CopiedElementFormat,
  maxPaperWidth = 1120
): PaperElement {
  if (el.type === 'textbox') {
    if (!formatHasTextStyling(fmt) && fmt.boxed === undefined) return el;
    const nextFontSize =
      fmt.fontSize !== undefined ? clampFontSize(fmt.fontSize) : el.fontSize;
    const scaled =
      nextFontSize > el.fontSize
        ? computeScaledTextBoxDimensions(el, nextFontSize, maxPaperWidth)
        : { width: el.width, height: el.height };
    const nextAlign: PaperTextBoxElement['align'] =
      fmt.align === 'center' || fmt.align === 'right' || fmt.align === 'left'
        ? fmt.align
        : fmt.align === 'justify'
          ? 'left'
          : el.align;
    return {
      ...el,
      fontFamily: fmt.fontFamily ?? el.fontFamily,
      fontSize: nextFontSize,
      color: fmt.color ?? el.color,
      bold: fmt.bold ?? el.bold,
      italic: fmt.italic ?? el.italic,
      underline: fmt.underline ?? el.underline,
      align: nextAlign,
      boxed: fmt.boxed ?? el.boxed,
      width: scaled.width,
      height: scaled.height,
    };
  }

  if (el.type === 'table') {
    if (!formatHasTextStyling(fmt) && fmt.headerRow === undefined) return el;
    const nextTable: PaperTableElement = {
      ...el,
      fontFamily: fmt.fontFamily ?? el.fontFamily,
      fontSize:
        fmt.fontSize !== undefined ? Math.min(72, clampFontSize(fmt.fontSize)) : el.fontSize,
      color: fmt.color ?? el.color,
      headerRow: fmt.headerRow ?? el.headerRow,
    };
    return nextTable;
  }

  if (!formatHasImageStyling(fmt)) return el;
  const nextImg: PaperImageElement = {
    ...el,
    borderRadius:
      fmt.borderRadius !== undefined
        ? clampImageBorderRadius(fmt.borderRadius)
        : el.borderRadius,
    borderWidth:
      fmt.borderWidth !== undefined
        ? clampImageBorderWidth(fmt.borderWidth)
        : el.borderWidth,
    borderColor: fmt.borderColor ?? el.borderColor,
    borderStyle:
      fmt.borderStyle !== undefined
        ? sanitizeImageBorderStyle(fmt.borderStyle)
        : el.borderStyle,
    rotation:
      fmt.rotation !== undefined ? clampImageRotation(fmt.rotation) : el.rotation,
  };
  return nextImg;
}

export function applyFormatToElements(
  elements: PaperElement[],
  targetIds: string[],
  fmt: CopiedElementFormat,
  maxPaperWidth = 1120
): {
  nextElements: PaperElement[];
  updatedCount: number;
} {
  if (targetIds.length === 0) {
    return { nextElements: elements, updatedCount: 0 };
  }
  const targetSet = new Set(targetIds);
  let updatedCount = 0;
  const nextElements = elements.map((el) => {
    if (!targetSet.has(el.id)) return el;
    const next = applyFormatToElement(el, fmt, maxPaperWidth);
    if (next !== el) updatedCount += 1;
    return next;
  });
  return { nextElements, updatedCount };
}

export function toggleElementSelection(
  currentIds: string[],
  targetId: string | null,
  multi: boolean
): string[] {
  if (targetId === null) return [];
  if (!multi) return [targetId];
  if (currentIds.includes(targetId)) {
    return currentIds.filter((id) => id !== targetId);
  }
  return [...currentIds, targetId];
}

export function moveSelectedElements(
  elements: PaperElement[],
  origins: Record<string, { x: number; y: number }>,
  dx: number,
  dy: number
): PaperElement[] {
  return elements.map((el) => {
    const orig = origins[el.id];
    if (!orig) return el;
    return {
      ...el,
      x: Math.max(4, Math.round(orig.x + dx)),
      y: Math.max(4, Math.round(orig.y + dy)),
    };
  });
}

export function describeCopiedFormatLabel(fmt: CopiedElementFormat | null): string {
  if (!fmt) return '';
  if (fmt.sourceType === 'image') return 'ទម្រង់រូបភាព';
  if (fmt.sourceType === 'table') return 'ទម្រង់តារាង';
  if (fmt.sourceType === 'word') return 'ទម្រង់អក្សរ Word';
  return 'ទម្រង់ប្រអប់អក្សរ';
}
