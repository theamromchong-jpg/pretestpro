import type {
  PaperBackgroundConfig,
  PaperElement,
  PaperStyle,
  WordParagraphBlock,
} from '../types/exam';
import type { VectorInkOp } from './inkEngine';
import { clonePaperElement } from './paperClipboard';
import { createElementId, makePageElementsKey } from './paperElements';

export interface CopiedPagePayload {
  id: string;
  mode: 'copy' | 'cut';
  sourceQuestionId?: string;
  sourcePageIndex?: number;
  sourceTitle?: string;
  paperStyle?: PaperStyle;
  paperBackground?: PaperBackgroundConfig;
  baseDrawingDataUrl?: string;
  previewDrawingDataUrl?: string;
  inkOps: VectorInkOp[];
  elements: PaperElement[];
  wordBlocks: WordParagraphBlock[];
  copiedAtMs: number;
}

export function cloneWordBlocks(
  blocks: WordParagraphBlock[] | undefined
): WordParagraphBlock[] {
  if (!blocks || blocks.length === 0) return [];
  return blocks.map((block) => ({
    ...block,
    id: createElementId('wp'),
    runs: (block.runs || []).map((run) => ({ ...run })),
  }));
}

export function cloneVectorInkOps(ops: VectorInkOp[] | undefined): VectorInkOp[] {
  if (!ops || ops.length === 0) return [];
  return ops.map((op) => {
    const clonedClips = op.clips
      ? op.clips.map((c) => ({
          outer: c.outer.map((pt) => ({ ...pt })),
          cutouts: c.cutouts.map((poly) => poly.map((pt) => ({ ...pt }))),
        }))
      : undefined;

    if (op.kind === 'freehand') {
      return {
        ...op,
        segments: op.segments.map((seg) => ({
          ...seg,
          points: seg.points.map((pt) => ({ ...pt })),
        })),
        clips: clonedClips,
      };
    }

    if (op.kind === 'highlighter') {
      return {
        ...op,
        segments: op.segments.map((seg) => seg.map((pt) => ({ ...pt }))),
        clips: clonedClips,
      };
    }

    if (op.kind === 'smart-shape') {
      return {
        ...op,
        points: op.points.map((pt) => ({ ...pt })),
        bounds: { ...op.bounds },
        clips: clonedClips,
      };
    }

    return {
      ...op,
      from: { ...op.from },
      to: { ...op.to },
      clips: clonedClips,
    };
  });
}

export function clonePageElementsList(
  elements: PaperElement[] | undefined
): PaperElement[] {
  if (!elements || elements.length === 0) return [];
  return elements.map((el) =>
    clonePaperElement(el, {
      offsetX: 0,
      offsetY: 0,
      maxWidth: 4000,
      maxHeight: 4000,
    })
  );
}

export function clonePagePayload(
  payload: CopiedPagePayload,
  modeOverride?: 'copy' | 'cut'
): CopiedPagePayload {
  return {
    ...payload,
    id: createElementId('pgclip'),
    mode: modeOverride ?? payload.mode,
    paperBackground: payload.paperBackground
      ? {
          ...payload.paperBackground,
          colors: [...payload.paperBackground.colors],
        }
      : undefined,
    inkOps: cloneVectorInkOps(payload.inkOps),
    elements: clonePageElementsList(payload.elements),
    wordBlocks: cloneWordBlocks(payload.wordBlocks),
  };
}

export function clampPageInsertIndex(insertIndex: number, currentTotalPages: number): number {
  const safeTotal = Math.max(1, Math.round(currentTotalPages));
  return Math.max(0, Math.min(safeTotal, Math.round(insertIndex)));
}

export function insertPageRecordAt<T>(
  map: Record<number, T> | undefined,
  currentTotalPages: number,
  insertIndex: number,
  insertedItem?: T
): Record<number, T> {
  const safeTotal = Math.max(1, Math.round(currentTotalPages));
  const safeInsert = clampPageInsertIndex(insertIndex, safeTotal);
  const next: Record<number, T> = {};

  if (map) {
    for (let i = 0; i < safeTotal; i++) {
      const val = map[i];
      if (val === undefined) continue;
      if (i < safeInsert) {
        next[i] = val;
      } else {
        next[i + 1] = val;
      }
    }
  }

  if (insertedItem !== undefined) {
    next[safeInsert] = insertedItem;
  }

  return next;
}

export function removePageRecordAt<T>(
  map: Record<number, T> | undefined,
  currentTotalPages: number,
  removeIndex: number
): Record<number, T> {
  const safeTotal = Math.max(1, Math.round(currentTotalPages));
  const safeRemove = Math.max(0, Math.min(safeTotal - 1, Math.round(removeIndex)));
  const next: Record<number, T> = {};

  if (!map) return next;

  for (let i = 0; i < safeTotal; i++) {
    const val = map[i];
    if (val === undefined) continue;
    if (i < safeRemove) {
      next[i] = val;
    } else if (i > safeRemove) {
      next[i - 1] = val;
    }
  }

  return next;
}

export function clearPageRecordAt<T>(
  map: Record<number, T> | undefined,
  pageIndex: number
): Record<number, T> {
  if (!map) return {};
  const next = { ...map };
  delete next[pageIndex];
  return next;
}

export function shiftKeyedPageMapOnInsert<T>(
  allMap: Record<string, T[]>,
  questionId: string,
  insertIndex: number,
  currentTotalPages: number,
  insertedItems?: T[]
): Record<string, T[]> {
  const safeTotal = Math.max(1, Math.round(currentTotalPages));
  const safeInsert = clampPageInsertIndex(insertIndex, safeTotal);
  const next: Record<string, T[]> = {};
  const prefix = `${questionId}::`;

  for (const [key, list] of Object.entries(allMap)) {
    if (!key.startsWith(prefix)) {
      next[key] = list;
    }
  }

  for (let i = 0; i < safeTotal; i++) {
    const items = allMap[makePageElementsKey(questionId, i)];
    if (!items || items.length === 0) continue;
    if (i < safeInsert) {
      next[makePageElementsKey(questionId, i)] = items;
    } else {
      next[makePageElementsKey(questionId, i + 1)] = items;
    }
  }

  if (insertedItems && insertedItems.length > 0) {
    next[makePageElementsKey(questionId, safeInsert)] = insertedItems;
  }

  return next;
}

export function clearKeyedPageEntry<T>(
  allMap: Record<string, T[]>,
  questionId: string,
  pageIndex: number
): Record<string, T[]> {
  const key = makePageElementsKey(questionId, pageIndex);
  if (!(key in allMap)) return allMap;
  const next = { ...allMap };
  delete next[key];
  return next;
}
