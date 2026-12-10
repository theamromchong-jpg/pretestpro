import type {
  KhmerFontId,
  PaperElement,
  PaperSizeMode,
  PaperStyle,
  Question,
  WordParagraphBlock,
} from '../types/exam';
import { makePageElementsKey } from './paperElements';
import { normalizeWordBlocks } from './wordDocument';
import type { PenExportScope } from './penExport';

export const PAPER_FILE_FORMAT = 'smart-exam-paper-workspace' as const;
export const PAPER_FILE_VERSION = 1 as const;

export interface PaperFileSheetV1 {
  questionId: string;
  questionIndex: number;
  pageIndex: number;
  subject: string;
  gradeLevel?: string;
  questionText: string;
  drawingDataUrl?: string;
  elements: PaperElement[];
  wordBlocks: WordParagraphBlock[];
}

export interface PaperWorkspaceFileV1 {
  format: typeof PAPER_FILE_FORMAT;
  version: typeof PAPER_FILE_VERSION;
  exportedAt: string;
  paperStyle: PaperStyle;
  paperSize: PaperSizeMode;
  questionIds: string[];
  activeQuestionIndex: number;
  activePageIndex: number;
  pageCounts: Record<string, number>;
  sheets: PaperFileSheetV1[];
}

const VALID_PAPER_STYLES = new Set<PaperStyle>([
  'paper-exam',
  'paper-khmer-notebook',
  'paper-grid',
  'paper-lined',
  'paper-dotted',
  'paper-blank',
]);

const VALID_PAPER_SIZES = new Set<PaperSizeMode>([
  'screen',
  'a4-portrait',
  'a4-landscape',
]);

function isSafeImageSrc(src: unknown): src is string {
  if (typeof src !== 'string') return false;
  const trimmed = src.trim();
  return (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/')
  );
}

function sanitizePaperElement(raw: unknown): PaperElement | null {
  if (!raw || typeof raw !== 'object') return null;
  const el = raw as Record<string, unknown>;
  const id = typeof el.id === 'string' && el.id.trim() ? el.id.trim() : `el_${Date.now()}`;
  const x = typeof el.x === 'number' && Number.isFinite(el.x) ? el.x : 80;
  const y = typeof el.y === 'number' && Number.isFinite(el.y) ? el.y : 40;
  const width =
    typeof el.width === 'number' && Number.isFinite(el.width)
      ? Math.max(40, el.width)
      : 220;

  if (el.type === 'textbox') {
    return {
      id,
      type: 'textbox',
      x,
      y,
      width,
      height:
        typeof el.height === 'number' && Number.isFinite(el.height)
          ? Math.max(32, el.height)
          : 56,
      text: typeof el.text === 'string' ? el.text : '',
      fontFamily:
        typeof el.fontFamily === 'string'
          ? (el.fontFamily as KhmerFontId)
          : 'khmer-battambang',
      fontSize:
        typeof el.fontSize === 'number' && Number.isFinite(el.fontSize)
          ? Math.min(160, Math.max(8, el.fontSize))
          : 16,
      color: typeof el.color === 'string' && el.color.trim() ? el.color : '#0f172a',
      bold: Boolean(el.bold),
      italic: Boolean(el.italic),
      underline: Boolean(el.underline),
      align:
        el.align === 'center' || el.align === 'right' || el.align === 'left'
          ? el.align
          : 'left',
      boxed: el.boxed !== false,
    };
  }

  if (el.type === 'table') {
    const rows =
      typeof el.rows === 'number' && Number.isFinite(el.rows)
        ? Math.max(1, Math.min(20, Math.round(el.rows)))
        : 2;
    const cols =
      typeof el.cols === 'number' && Number.isFinite(el.cols)
        ? Math.max(1, Math.min(12, Math.round(el.cols)))
        : 2;
    const rawCells = Array.isArray(el.cells) ? el.cells : [];
    const cells: string[][] = Array.from({ length: rows }, (_, rIdx) => {
      const row = Array.isArray(rawCells[rIdx]) ? rawCells[rIdx] : [];
      return Array.from({ length: cols }, (_, cIdx) =>
        typeof row[cIdx] === 'string' ? row[cIdx] : ''
      );
    });
    return {
      id,
      type: 'table',
      x,
      y,
      width,
      rows,
      cols,
      cells,
      fontFamily:
        typeof el.fontFamily === 'string'
          ? (el.fontFamily as KhmerFontId)
          : 'khmer-battambang',
      fontSize:
        typeof el.fontSize === 'number' && Number.isFinite(el.fontSize)
          ? Math.min(72, Math.max(8, el.fontSize))
          : 14,
      color: typeof el.color === 'string' && el.color.trim() ? el.color : '#0f172a',
      headerRow: el.headerRow !== false,
    };
  }

  if (el.type === 'image' && isSafeImageSrc(el.src)) {
    const height =
      typeof el.height === 'number' && Number.isFinite(el.height)
        ? Math.max(40, el.height)
        : 180;
    return {
      id,
      type: 'image',
      x,
      y,
      width,
      height,
      src: el.src,
      aspectRatio:
        typeof el.aspectRatio === 'number' &&
        Number.isFinite(el.aspectRatio) &&
        el.aspectRatio > 0
          ? el.aspectRatio
          : width / height,
    };
  }

  return null;
}

export function buildPaperFileFilename(
  scope: PenExportScope = 'all',
  nowMs: number = Date.now()
): string {
  const scopeTag =
    scope === 'current'
      ? 'CurrentPage'
      : scope === 'selected'
        ? 'SelectedPages'
        : 'AllPages';
  return `SmartExam_Paper_${scopeTag}_${nowMs}.smartpaper.json`;
}

export function serializePaperWorkspaceFile(params: {
  paperStyle: PaperStyle;
  paperSize: PaperSizeMode;
  activeQuestionIndex: number;
  activePageIndex: number;
  sheets: PaperFileSheetV1[];
  nowIso?: string;
}): string {
  const pageCounts: Record<string, number> = {};
  const questionIds: string[] = [];

  for (const sheet of params.sheets) {
    if (!questionIds.includes(sheet.questionId)) {
      questionIds.push(sheet.questionId);
    }
    const prevCount = pageCounts[sheet.questionId] || 0;
    pageCounts[sheet.questionId] = Math.max(prevCount, sheet.pageIndex + 1);
  }

  const payload: PaperWorkspaceFileV1 = {
    format: PAPER_FILE_FORMAT,
    version: PAPER_FILE_VERSION,
    exportedAt: params.nowIso || new Date().toISOString(),
    paperStyle: params.paperStyle,
    paperSize: params.paperSize,
    questionIds,
    activeQuestionIndex: Math.max(0, params.activeQuestionIndex),
    activePageIndex: Math.max(0, params.activePageIndex),
    pageCounts,
    sheets: params.sheets.map((s) => ({
      questionId: s.questionId,
      questionIndex: s.questionIndex,
      pageIndex: s.pageIndex,
      subject: s.subject,
      ...(s.gradeLevel ? { gradeLevel: s.gradeLevel } : {}),
      questionText: s.questionText,
      ...(s.drawingDataUrl ? { drawingDataUrl: s.drawingDataUrl } : {}),
      elements: s.elements || [],
      wordBlocks: s.wordBlocks || [],
    })),
  };

  return JSON.stringify(payload, null, 2);
}

export function parsePaperWorkspaceFile(rawText: string): PaperWorkspaceFileV1 {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('ឯកសារក្រដាសមិនត្រឹមត្រូវ (Invalid JSON)');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('ទម្រង់ឯកសារក្រដាសមិនត្រឹមត្រូវ');
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.format !== PAPER_FILE_FORMAT || obj.version !== PAPER_FILE_VERSION) {
    throw new Error('ឯកសារនេះមិនមែនជា File ក្រដាសសរសេររបស់កម្មវិធីទេ');
  }

  if (!Array.isArray(obj.sheets) || obj.sheets.length === 0) {
    throw new Error('ឯកសារក្រដាសនេះគ្មានទំព័រទិន្នន័យទេ');
  }

  const paperStyle: PaperStyle = VALID_PAPER_STYLES.has(obj.paperStyle as PaperStyle)
    ? (obj.paperStyle as PaperStyle)
    : 'paper-exam';
  const paperSize: PaperSizeMode = VALID_PAPER_SIZES.has(obj.paperSize as PaperSizeMode)
    ? (obj.paperSize as PaperSizeMode)
    : 'screen';

  const sheets: PaperFileSheetV1[] = [];
  for (let i = 0; i < obj.sheets.length; i += 1) {
    const rawSheet = obj.sheets[i];
    if (!rawSheet || typeof rawSheet !== 'object') continue;
    const s = rawSheet as Record<string, unknown>;
    const questionId =
      typeof s.questionId === 'string' && s.questionId.trim()
        ? s.questionId.trim()
        : `imported_q_${i + 1}`;
    const pageIndex =
      typeof s.pageIndex === 'number' && Number.isFinite(s.pageIndex)
        ? Math.max(0, Math.floor(s.pageIndex))
        : 0;
    const questionIndex =
      typeof s.questionIndex === 'number' && Number.isFinite(s.questionIndex)
        ? Math.max(0, Math.floor(s.questionIndex))
        : i;
    const drawingDataUrl =
      typeof s.drawingDataUrl === 'string' &&
      s.drawingDataUrl.trim().startsWith('data:image/')
        ? s.drawingDataUrl.trim()
        : undefined;

    const rawElements = Array.isArray(s.elements) ? s.elements : [];
    const elements = rawElements
      .map(sanitizePaperElement)
      .filter((el): el is PaperElement => el !== null);

    const wordBlocks = Array.isArray(s.wordBlocks)
      ? normalizeWordBlocks(s.wordBlocks as WordParagraphBlock[], {
          fontFamily: 'khmer-battambang',
          fontSize: 16,
          color: '#0f172a',
        })
      : [];

    sheets.push({
      questionId,
      questionIndex,
      pageIndex,
      subject:
        typeof s.subject === 'string' && s.subject.trim() ? s.subject.trim() : 'ទូទៅ',
      gradeLevel:
        typeof s.gradeLevel === 'string' && s.gradeLevel.trim()
          ? s.gradeLevel.trim()
          : undefined,
      questionText:
        typeof s.questionText === 'string' && s.questionText.trim()
          ? s.questionText
          : `សន្លឹកក្រដាសទី ${questionIndex + 1}`,
      drawingDataUrl,
      elements,
      wordBlocks,
    });
  }

  if (sheets.length === 0) {
    throw new Error('មិនអាចអានទិន្នន័យទំព័រពីឯកសារក្រដាសនេះបានទេ');
  }

  const pageCounts: Record<string, number> = {};
  const questionIds: string[] = [];
  for (const sheet of sheets) {
    if (!questionIds.includes(sheet.questionId)) {
      questionIds.push(sheet.questionId);
    }
    pageCounts[sheet.questionId] = Math.max(
      pageCounts[sheet.questionId] || 0,
      sheet.pageIndex + 1
    );
  }

  return {
    format: PAPER_FILE_FORMAT,
    version: PAPER_FILE_VERSION,
    exportedAt:
      typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    paperStyle,
    paperSize,
    questionIds,
    activeQuestionIndex:
      typeof obj.activeQuestionIndex === 'number' &&
      Number.isFinite(obj.activeQuestionIndex)
        ? Math.max(0, Math.min(questionIds.length - 1, Math.floor(obj.activeQuestionIndex)))
        : 0,
    activePageIndex:
      typeof obj.activePageIndex === 'number' && Number.isFinite(obj.activePageIndex)
        ? Math.max(0, Math.floor(obj.activePageIndex))
        : 0,
    pageCounts,
    sheets,
  };
}

export interface HydratedPaperWorkspace {
  questions: Question[];
  pageCounts: Record<string, number>;
  pageDrawings: Record<string, Record<number, string>>;
  pageElements: Record<string, PaperElement[]>;
  pageWordDocs: Record<string, WordParagraphBlock[]>;
  paperStyle: PaperStyle;
  paperSize: PaperSizeMode;
  activeQuestionIndex: number;
  activePageIndex: number;
}

/**
 * Rebuilds complete, 100% editable Pen Workspace state from an imported PaperWorkspaceFileV1.
 * Re-indexes per-question pages cleanly so even single-page or multi-page partial exports restore smoothly.
 */
export function hydrateWorkspaceFromPaperFile(
  file: PaperWorkspaceFileV1,
  existingQuestions: Question[]
): HydratedPaperWorkspace {
  const bankMap = new Map(existingQuestions.map((q) => [q.id, q]));
  const questionMap = new Map<string, Question>();
  const sheetsByQuestion = new Map<string, PaperFileSheetV1[]>();

  for (const sheet of file.sheets) {
    if (!questionMap.has(sheet.questionId)) {
      const existing = bankMap.get(sheet.questionId);
      questionMap.set(
        sheet.questionId,
        existing || {
          id: sheet.questionId,
          type: 'essay',
          subject: sheet.subject || 'ទូទៅ',
          gradeLevel: sheet.gradeLevel,
          categoryId: 'imported_paper',
          question: sheet.questionText,
          options: [],
          correctIndex: -1,
          explanation: '',
          status: 'unlearned',
          attempts: 0,
          correctCount: 0,
        }
      );
    }
    const list = sheetsByQuestion.get(sheet.questionId) || [];
    list.push(sheet);
    sheetsByQuestion.set(sheet.questionId, list);
  }

  const questions = Array.from(questionMap.values());
  const pageCounts: Record<string, number> = {};
  const pageDrawings: Record<string, Record<number, string>> = {};
  const pageElements: Record<string, PaperElement[]> = {};
  const pageWordDocs: Record<string, WordParagraphBlock[]> = {};

  for (const q of questions) {
    const rawList = (sheetsByQuestion.get(q.id) || []).sort(
      (a, b) => a.pageIndex - b.pageIndex
    );
    const maxPageIdx = rawList.reduce((acc, s) => Math.max(acc, s.pageIndex), 0);
    pageCounts[q.id] = Math.max(1, maxPageIdx + 1);

    for (const sheet of rawList) {
      if (sheet.drawingDataUrl) {
        if (!pageDrawings[q.id]) pageDrawings[q.id] = {};
        pageDrawings[q.id][sheet.pageIndex] = sheet.drawingDataUrl;
      }
      const key = makePageElementsKey(q.id, sheet.pageIndex);
      if (sheet.elements.length > 0) {
        pageElements[key] = sheet.elements;
      }
      if (sheet.wordBlocks.length > 0) {
        pageWordDocs[key] = sheet.wordBlocks;
      }
    }
  }

  const safeQIdx = Math.max(0, Math.min(questions.length - 1, file.activeQuestionIndex));
  const activeQ = questions[safeQIdx];
  const maxActivePage = activeQ ? Math.max(0, (pageCounts[activeQ.id] || 1) - 1) : 0;
  const safePageIdx = Math.max(0, Math.min(maxActivePage, file.activePageIndex));

  return {
    questions,
    pageCounts,
    pageDrawings,
    pageElements,
    pageWordDocs,
    paperStyle: file.paperStyle,
    paperSize: file.paperSize,
    activeQuestionIndex: safeQIdx,
    activePageIndex: safePageIdx,
  };
}

export function triggerPaperFileDownload(content: string, filename: string): void {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
