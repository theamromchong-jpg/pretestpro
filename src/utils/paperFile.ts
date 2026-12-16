import type {
  KhmerFontId,
  PaperBackgroundConfig,
  PaperElement,
  PaperSizeMode,
  PaperStyle,
  PenWorkspaceMode,
  Question,
  WordParagraphBlock,
} from '../types/exam';
import {
  isPaperBackgroundDark,
  resolvePaperBackgroundCss,
  sanitizePaperBackgroundConfig,
} from './paperBackgrounds';
import {
  clampFontSize,
  clampImageBorderRadius,
  clampImageBorderWidth,
  clampImageRotation,
  getCroppedImageInnerCssStyle,
  getKhmerFontCss,
  hasActiveImageCrop,
  makePageElementsKey,
  normalizeImageCrop,
  resolveEffectiveImageRadius,
  sanitizeImageBorderStyle,
} from './paperElements';
import {
  DEFAULT_WORD_LINE_HEIGHT,
  getPaperGridMetrics,
  getRuledRowHeightPx,
  isRuledPaperStyle,
  normalizeWordBlocks,
  wordBlocksHaveContent,
} from './wordDocument';
import type { PenExportScope } from './penExport';

export const PAPER_FILE_FORMAT = 'smart-exam-paper-workspace' as const;
export const PAPER_FILE_VERSION = 1 as const;
export const PAPER_DATA_SCRIPT_ID = 'smart-exam-paper-data' as const;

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
  workspaceMode?: PenWorkspaceMode;
  exportedAt: string;
  paperStyle: PaperStyle;
  paperSize: PaperSizeMode;
  paperBackground?: PaperBackgroundConfig;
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

function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeCssColor(raw: string | undefined, fallback = '#0f172a'): string {
  const c = (raw || '').trim();
  if (/^#[0-9a-f]{3,8}$/i.test(c)) return c;
  if (/^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/i.test(c)) {
    return c;
  }
  return fallback;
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
    const natW =
      typeof el.naturalWidth === 'number' &&
      Number.isFinite(el.naturalWidth) &&
      el.naturalWidth > 0
        ? Math.round(el.naturalWidth)
        : undefined;
    const natH =
      typeof el.naturalHeight === 'number' &&
      Number.isFinite(el.naturalHeight) &&
      el.naturalHeight > 0
        ? Math.round(el.naturalHeight)
        : undefined;
    const rawCrop =
      el.crop && typeof el.crop === 'object'
        ? normalizeImageCrop(el.crop as Record<string, number>)
        : undefined;
    const rotation =
      typeof el.rotation === 'number' ? clampImageRotation(el.rotation) : 0;
    const borderRadius =
      typeof el.borderRadius === 'number'
        ? clampImageBorderRadius(el.borderRadius)
        : undefined;
    const borderWidth =
      typeof el.borderWidth === 'number'
        ? clampImageBorderWidth(el.borderWidth)
        : undefined;
    const borderColor =
      typeof el.borderColor === 'string' && el.borderColor.trim()
        ? sanitizeCssColor(el.borderColor, '#0f172a')
        : undefined;
    const borderStyle =
      typeof el.borderStyle === 'string'
        ? sanitizeImageBorderStyle(el.borderStyle)
        : undefined;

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
      ...(natW && natH ? { naturalWidth: natW, naturalHeight: natH } : {}),
      ...(rawCrop && hasActiveImageCrop(rawCrop) ? { crop: rawCrop } : {}),
      ...(rotation !== 0 ? { rotation } : {}),
      ...(borderRadius !== undefined ? { borderRadius } : {}),
      ...(borderWidth !== undefined && borderWidth > 0 ? { borderWidth } : {}),
      ...(borderColor ? { borderColor } : {}),
      ...(borderStyle && borderWidth && borderWidth > 0 ? { borderStyle } : {}),
    };
  }

  return null;
}

export function buildPaperFileFilename(
  scope: PenExportScope = 'all',
  nowMs: number = Date.now(),
  workspaceMode: PenWorkspaceMode = 'study'
): string {
  const scopeTag =
    scope === 'current'
      ? 'CurrentPage'
      : scope === 'selected'
        ? 'SelectedPages'
        : 'AllPages';
  const prefix = workspaceMode === 'general' ? 'GeneralWork_Paper' : 'SmartExam_Paper';
  return `${prefix}_${scopeTag}_${nowMs}.smartpaper.html`;
}

export function buildPaperWorkspacePayload(params: {
  paperStyle: PaperStyle;
  paperSize: PaperSizeMode;
  paperBackground?: PaperBackgroundConfig;
  workspaceMode?: PenWorkspaceMode;
  activeQuestionIndex: number;
  activePageIndex: number;
  sheets: PaperFileSheetV1[];
  nowIso?: string;
}): PaperWorkspaceFileV1 {
  const pageCounts: Record<string, number> = {};
  const questionIds: string[] = [];

  for (const sheet of params.sheets) {
    if (!questionIds.includes(sheet.questionId)) {
      questionIds.push(sheet.questionId);
    }
    const prevCount = pageCounts[sheet.questionId] || 0;
    pageCounts[sheet.questionId] = Math.max(prevCount, sheet.pageIndex + 1);
  }

  const sanitizedBg = params.paperBackground
    ? sanitizePaperBackgroundConfig(params.paperBackground)
    : undefined;

  return {
    format: PAPER_FILE_FORMAT,
    version: PAPER_FILE_VERSION,
    ...(params.workspaceMode ? { workspaceMode: params.workspaceMode } : {}),
    exportedAt: params.nowIso || new Date().toISOString(),
    paperStyle: params.paperStyle,
    paperSize: params.paperSize,
    ...(sanitizedBg && sanitizedBg.presetId !== 'default'
      ? { paperBackground: sanitizedBg }
      : {}),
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
}

export function serializePaperWorkspaceFile(params: {
  paperStyle: PaperStyle;
  paperSize: PaperSizeMode;
  paperBackground?: PaperBackgroundConfig;
  workspaceMode?: PenWorkspaceMode;
  activeQuestionIndex: number;
  activePageIndex: number;
  sheets: PaperFileSheetV1[];
  nowIso?: string;
}): string {
  const payload = buildPaperWorkspacePayload(params);
  return JSON.stringify(payload, null, 2);
}

function getPaperStyleKhmerName(style: PaperStyle): string {
  switch (style) {
    case 'paper-exam':
      return 'ក្រដាសប្រឡងស្តង់ដា';
    case 'paper-khmer-notebook':
      return 'ក្រឡាសៀវភៅ (៤ ជាន់)';
    case 'paper-grid':
      return 'ក្រឡាការ៉ូ';
    case 'paper-lined':
      return 'បន្ទាត់ផ្តេក';
    case 'paper-dotted':
      return 'ក្រឡាចំណុច';
    case 'paper-blank':
    default:
      return 'ក្រដាសទទេ';
  }
}

function resolvePaperLogicalSize(
  paperSize: PaperSizeMode,
  width?: number,
  height?: number
): { width: number; height: number } {
  if (paperSize === 'a4-portrait') {
    return { width: 794, height: 1123 };
  }
  if (paperSize === 'a4-landscape') {
    return { width: 1123, height: 794 };
  }
  return {
    width: width && Number.isFinite(width) && width >= 280 ? Math.round(width) : 820,
    height: height && Number.isFinite(height) && height >= 280 ? Math.round(height) : 1040,
  };
}

function renderHtmlWordLayer(
  wordBlocks: WordParagraphBlock[],
  paperStyle: PaperStyle,
  pageWidth: number
): string {
  if (!wordBlocksHaveContent(wordBlocks)) return '';
  const defaults = {
    fontFamily: 'khmer-battambang' as KhmerFontId,
    fontSize: 16,
    color: '#0f172a',
  };
  const safeBlocks = normalizeWordBlocks(wordBlocks, defaults);
  const grid = getPaperGridMetrics(paperStyle, pageWidth, defaults.fontSize);
  const ruled = isRuledPaperStyle(paperStyle);

  const renderBlockHtml = (block: WordParagraphBlock, tag: 'p' | 'li'): string => {
    const nonEmptyRuns = block.runs.filter((r) => r.text.length > 0);
    const maxFont = (nonEmptyRuns.length > 0 ? nonEmptyRuns : block.runs).reduce(
      (acc, r) => Math.max(acc, clampFontSize(r.fontSize ?? defaults.fontSize)),
      defaults.fontSize
    );
    const mult = block.lineHeight || DEFAULT_WORD_LINE_HEIGHT;
    const lineH = ruled ? `${getRuledRowHeightPx(paperStyle, maxFont, mult)}px` : String(mult);
    const marginStyle = ruled ? 'margin:0;' : 'margin:0 0 6px 0;';
    const indentLeft = tag === 'p' && block.indent > 0 ? `margin-left:${block.indent * 28}px;` : '';
    const listPos =
      tag === 'li' && (block.align === 'center' || block.align === 'right')
        ? 'list-style-position:inside;'
        : '';

    const spansHtml =
      nonEmptyRuns.length === 0
        ? `<span style="font-family:${escapeHtml(getKhmerFontCss(defaults.fontFamily))};font-size:${defaults.fontSize}px;"><br></span>`
        : nonEmptyRuns
            .map((run) => {
              const cssFamily = getKhmerFontCss(run.fontFamily || defaults.fontFamily);
              const fSize = clampFontSize(run.fontSize ?? defaults.fontSize);
              const color = sanitizeCssColor(run.color, defaults.color);
              const weight = run.bold ? '700' : '400';
              const fStyle = run.italic ? 'italic' : 'normal';
              const deco = run.underline ? 'underline' : 'none';
              return `<span style="font-family:${escapeHtml(cssFamily)};font-size:${fSize}px;color:${color};font-weight:${weight};font-style:${fStyle};text-decoration:${deco};">${escapeHtml(run.text)}</span>`;
            })
            .join('');

    return `<${tag} style="text-align:${block.align};line-height:${lineH};${marginStyle}${indentLeft}${listPos}">${spansHtml}</${tag}>`;
  };

  let body = '';
  let idx = 0;
  while (idx < safeBlocks.length) {
    const blk = safeBlocks[idx];
    if (blk.listType === 'bullet' || blk.listType === 'number') {
      const listTag = blk.listType === 'number' ? 'ol' : 'ul';
      const listStyleType = blk.listType === 'number' ? 'decimal' : 'disc';
      const padLeft = 26 + blk.indent * 24;
      const listMargin = ruled ? 'margin:0;' : 'margin:0 0 6px 0;';
      let items = '';
      while (idx < safeBlocks.length && safeBlocks[idx].listType === blk.listType) {
        items += renderBlockHtml(safeBlocks[idx], 'li');
        idx += 1;
      }
      body += `<${listTag} style="${listMargin}padding-left:${padLeft}px;list-style-type:${listStyleType};">${items}</${listTag}>`;
    } else {
      body += renderBlockHtml(blk, 'p');
      idx += 1;
    }
  }

  return `<div class="word-layer" style="top:${grid.top}px;right:${grid.right}px;bottom:${grid.bottom}px;left:${grid.left}px;">${body}</div>`;
}

function renderHtmlElementsLayer(elements: PaperElement[]): string {
  if (!elements || elements.length === 0) return '';
  return elements
    .map((el) => {
      if (el.type === 'textbox') {
        if (!el.text || !el.text.trim()) return '';
        const fontCss = getKhmerFontCss(el.fontFamily);
        const fSize = clampFontSize(el.fontSize);
        const color = sanitizeCssColor(el.color, '#0f172a');
        const boxStyles = el.boxed
          ? 'border:1.5px solid #94a3b8;background:rgba(255,255,255,0.88);border-radius:8px;padding:6px 8px;'
          : 'padding:4px;';
        return `<div class="el-textbox" style="left:${Math.round(el.x)}px;top:${Math.round(el.y)}px;width:${Math.round(el.width)}px;min-height:${Math.round(el.height)}px;font-family:${escapeHtml(fontCss)};font-size:${fSize}px;color:${color};font-weight:${el.bold ? '700' : '400'};font-style:${el.italic ? 'italic' : 'normal'};text-decoration:${el.underline ? 'underline' : 'none'};text-align:${el.align};${boxStyles}">${escapeHtml(el.text || '').replace(/\n/g, '<br>')}</div>`;
      }

      if (el.type === 'table') {
        const fontCss = getKhmerFontCss(el.fontFamily);
        const fSize = clampFontSize(el.fontSize);
        const color = sanitizeCssColor(el.color, '#0f172a');
        const rowsHtml = el.cells
          .map((row, rIdx) => {
            const isHead = el.headerRow && rIdx === 0;
            const bg = isHead ? 'background:#f1f5f9;font-weight:700;' : 'background:rgba(255,255,255,0.9);';
            const cellsHtml = row
              .map(
                (cell) =>
                  `<td style="border:1px solid #64748b;padding:5px 7px;${bg}">${escapeHtml(cell || '')}</td>`
              )
              .join('');
            return `<tr>${cellsHtml}</tr>`;
          })
          .join('');
        return `<div class="el-table" style="left:${Math.round(el.x)}px;top:${Math.round(el.y)}px;width:${Math.round(el.width)}px;font-family:${escapeHtml(fontCss)};font-size:${fSize}px;color:${color};"><table style="width:100%;border-collapse:collapse;table-layout:fixed;"><tbody>${rowsHtml}</tbody></table></div>`;
      }

      if (el.type === 'image' && isSafeImageSrc(el.src)) {
        const rotation = clampImageRotation(el.rotation);
        const radius = resolveEffectiveImageRadius(el);
        const bw = clampImageBorderWidth(el.borderWidth);
        const bStyle = sanitizeImageBorderStyle(el.borderStyle);
        const bColor = sanitizeCssColor(el.borderColor, '#0f172a');
        const cropCss = getCroppedImageInnerCssStyle(el.crop);
        const rotCss = rotation !== 0 ? `transform:rotate(${rotation}deg);transform-origin:center center;` : '';
        const borderCss = bw > 0 ? `border:${bw}px ${bStyle} ${bColor};` : '';
        return `<div class="el-image" style="left:${Math.round(el.x)}px;top:${Math.round(el.y)}px;width:${Math.round(el.width)}px;height:${Math.round(el.height)}px;${rotCss}"><div style="position:relative;width:100%;height:100%;overflow:hidden;box-sizing:border-box;border-radius:${Math.round(radius)}px;${borderCss}"><img src="${escapeHtml(el.src)}" alt="" style="position:absolute;left:0;top:0;max-width:none;max-height:none;width:${cropCss.width};height:${cropCss.height};transform:${cropCss.transform};" /></div></div>`;
      }

      return '';
    })
    .join('');
}

/**
 * Generates a self-contained browser-viewable HTML document (.smartpaper.html) that renders
 * every paper sheet visually (background grids, Word text, TextBoxes, Tables, Images, and ink)
 * AND embeds the lossless JSON payload inside <script id="smart-exam-paper-data"> for re-import.
 */
export function serializePaperWorkspaceHtmlFile(params: {
  paperStyle: PaperStyle;
  paperSize: PaperSizeMode;
  paperBackground?: PaperBackgroundConfig;
  workspaceMode?: PenWorkspaceMode;
  activeQuestionIndex: number;
  activePageIndex: number;
  sheets: PaperFileSheetV1[];
  pageWidth?: number;
  pageHeight?: number;
  nowIso?: string;
}): string {
  const payload = buildPaperWorkspacePayload(params);
  const rawJson = JSON.stringify(payload, null, 2);
  const safeEmbeddedJson = rawJson
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');

  const dims = resolvePaperLogicalSize(
    payload.paperSize,
    params.pageWidth,
    params.pageHeight
  );
  const isGeneralMode = payload.workspaceMode === 'general';
  const bgCss = resolvePaperBackgroundCss(payload.paperBackground);
  const bgDark = isPaperBackgroundDark(payload.paperBackground);

  const sheetsHtml = payload.sheets
    .map((sheet, idx) => {
      const wordHtml = renderHtmlWordLayer(
        sheet.wordBlocks,
        payload.paperStyle,
        dims.width
      );
      const elementsHtml = renderHtmlElementsLayer(sheet.elements);
      const inkHtml =
        sheet.drawingDataUrl && isSafeImageSrc(sheet.drawingDataUrl)
          ? `<img class="ink-layer${bgDark ? ' ink-normal' : ''}" src="${escapeHtml(sheet.drawingDataUrl)}" alt="" />`
          : '';
      const gradeTag = sheet.gradeLevel
        ? `<span class="meta-badge">${escapeHtml(sheet.gradeLevel)}</span>`
        : '';
      const metaLabel = isGeneralMode
        ? `ផ្នែកទី ${sheet.questionIndex + 1} • ទំព័រ ${sheet.pageIndex + 1}`
        : `លំហាត់ទី ${sheet.questionIndex + 1} • ទំព័រ ${sheet.pageIndex + 1}`;
      const sheetBgStyle = bgCss
        ? `background:${bgCss};color:${bgDark ? '#f8fafc' : '#0f172a'};`
        : '';
      const patternOverlayHtml = bgCss
        ? `<div class="paper-pattern-overlay ${payload.paperStyle} paper-pattern-transparent"></div>`
        : '';
      return `
      <section class="sheet-card">
        <header class="sheet-header">
          <div class="sheet-meta">
            <span class="meta-title">${metaLabel}</span>
            <span class="meta-badge">${escapeHtml(sheet.subject || 'ទូទៅ')}</span>
            ${gradeTag}
            <span class="meta-num">#${idx + 1}/${payload.sheets.length}</span>
          </div>
          <p class="sheet-question">${escapeHtml(sheet.questionText || '')}</p>
        </header>
        <div class="sheet-stage" data-paper-w="${dims.width}" data-paper-h="${dims.height}">
          <div class="paper-sheet${bgCss ? (bgDark ? ' paper-bg-dark' : '') : ` ${payload.paperStyle}`}" style="width:${dims.width}px;height:${dims.height}px;${sheetBgStyle}">
            ${patternOverlayHtml}
            ${wordHtml}
            ${elementsHtml}
            ${inkHtml}
          </div>
        </div>
      </section>`;
    })
    .join('\n');

  const exportedDateLabel = escapeHtml(payload.exportedAt.slice(0, 10));
  const styleLabel = escapeHtml(getPaperStyleKhmerName(payload.paperStyle));
  const docTitleLabel = isGeneralMode ? 'ឯកសារការងារទូទៅ' : 'សន្លឹកកិច្ចការ Smart Exam';

  return `<!DOCTYPE html>
<html lang="km">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${docTitleLabel} (${payload.sheets.length} ទំព័រ)</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Battambang:wght@400;700&family=Kantumruy+Pro:wght@400;600;700&family=Moul&family=Siemreap&display=swap" rel="stylesheet" />
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      background: #e2e8f0;
      color: #0f172a;
      font-family: "Khmer OS Battambang", "Battambang", "Kantumruy Pro", system-ui, sans-serif;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .topbar {
      position: sticky;
      top: 0;
      z-index: 40;
      background: rgba(255, 255, 255, 0.94);
      backdrop-filter: blur(8px);
      border-bottom: 1px solid #cbd5e1;
      padding: 10px 16px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .topbar-title {
      font-weight: 700;
      font-size: 15px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .topbar-sub {
      font-size: 12px;
      color: #475569;
    }
    .print-btn {
      border: none;
      background: #2563eb;
      color: #ffffff;
      font-family: inherit;
      font-size: 13px;
      font-weight: 700;
      padding: 8px 14px;
      border-radius: 10px;
      cursor: pointer;
    }
    .print-btn:hover { background: #1d4ed8; }
    .container {
      max-width: ${Math.max(900, dims.width + 48)}px;
      margin: 18px auto 36px;
      padding: 0 12px;
      display: flex;
      flex-direction: column;
      gap: 22px;
    }
    .sheet-card {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 16px;
      padding: 12px;
      box-shadow: 0 4px 14px rgba(15, 23, 42, 0.08);
    }
    .sheet-header {
      margin-bottom: 10px;
      padding-bottom: 8px;
      border-bottom: 1px solid #e2e8f0;
    }
    .sheet-meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      margin-bottom: 4px;
    }
    .meta-title {
      font-size: 13px;
      font-weight: 700;
      color: #1e293b;
    }
    .meta-badge {
      font-size: 11px;
      font-weight: 700;
      background: #e0f2fe;
      color: #0369a1;
      padding: 2px 8px;
      border-radius: 6px;
    }
    .meta-num {
      margin-left: auto;
      font-size: 11px;
      color: #64748b;
      font-weight: 700;
    }
    .sheet-question {
      margin: 0;
      font-size: 13px;
      line-height: 1.5;
      color: #334155;
      white-space: pre-wrap;
    }
    .sheet-stage {
      position: relative;
      margin: 0 auto;
      overflow: hidden;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      background: #ffffff;
    }
    .paper-sheet {
      position: relative;
      transform-origin: top left;
      overflow: hidden;
    }
    .paper-blank { background-color: #ffffff; }
    .paper-lined {
      background-color: #ffffff;
      background-image: linear-gradient(#cbd5e1 1.25px, transparent 1.25px);
      background-size: 100% 32px;
    }
    .paper-grid {
      background-color: #ffffff;
      background-image:
        linear-gradient(to right, #cbd5e1 1.25px, transparent 1.25px),
        linear-gradient(to bottom, #cbd5e1 1.25px, transparent 1.25px);
      background-size: 24px 24px;
    }
    .paper-dotted {
      background-color: #ffffff;
      background-image: radial-gradient(#94a3b8 1.6px, transparent 1.6px);
      background-size: 20px 20px;
    }
    .paper-exam {
      background-color: #ffffff;
      background-image:
        linear-gradient(to right, transparent 48px, #0f172a 48px, #0f172a 50px, transparent 50px),
        linear-gradient(to bottom, #94a3b8 1.25px, transparent 1.25px);
      background-size: 100% 100%, 100% 30px;
      background-position: 0 0, 0 28px;
    }
    .paper-khmer-notebook {
      background-color: #ffffff;
      background-image:
        linear-gradient(to right, transparent 84px, #ec4899 84px, #ec4899 86.5px, transparent 86.5px),
        linear-gradient(to bottom, #475569 1.25px, transparent 1.25px),
        linear-gradient(to right, #ffffff 84px, transparent 84px),
        linear-gradient(to right, #475569 1.25px, transparent 1.25px),
        linear-gradient(to bottom, #cbd5e1 1px, transparent 1px);
      background-size: 100% 100%, 100% 40px, 100% 100%, 40px 100%, 100% 10px;
      background-position: 0 0, 0 0, 0 0, 86px 0, 0 0;
    }
    .compact-grid.paper-lined {
      background-image: linear-gradient(#94a3b8 2.5px, transparent 2.5px);
    }
    .compact-grid.paper-grid {
      background-image:
        linear-gradient(to right, #94a3b8 2.5px, transparent 2.5px),
        linear-gradient(to bottom, #94a3b8 2.5px, transparent 2.5px);
    }
    .compact-grid.paper-dotted {
      background-image: radial-gradient(#64748b 2.5px, transparent 2.5px);
    }
    .compact-grid.paper-exam {
      background-image:
        linear-gradient(to right, transparent 48px, #0f172a 48px, #0f172a 51px, transparent 51px),
        linear-gradient(to bottom, #64748b 2.5px, transparent 2.5px);
    }
    .compact-grid.paper-khmer-notebook {
      background-image:
        linear-gradient(to right, transparent 84px, #ec4899 84px, #ec4899 87px, transparent 87px),
        linear-gradient(to bottom, #334155 2.5px, transparent 2.5px),
        linear-gradient(to right, #ffffff 84px, transparent 84px),
        linear-gradient(to right, #475569 2px, transparent 2px),
        linear-gradient(to bottom, #94a3b8 2px, transparent 2px);
    }
    .paper-pattern-overlay {
      position: absolute;
      inset: 0;
      pointer-events: none;
      z-index: 0;
    }
    .paper-pattern-transparent {
      background-color: transparent !important;
    }
    .paper-khmer-notebook.paper-pattern-transparent {
      background-image:
        linear-gradient(to right, transparent 84px, #ec4899 84px, #ec4899 86.5px, transparent 86.5px),
        linear-gradient(to bottom, rgba(71, 85, 105, 0.55) 1.25px, transparent 1.25px),
        linear-gradient(to right, rgba(71, 85, 105, 0.48) 1.25px, transparent 1.25px),
        linear-gradient(to bottom, rgba(148, 163, 184, 0.42) 1px, transparent 1px);
      background-size: 100% 100%, 100% 40px, 40px 100%, 100% 10px;
      background-position: 0 0, 0 0, 86px 0, 0 0;
    }
    .paper-bg-dark .paper-lined.paper-pattern-transparent {
      background-image: linear-gradient(rgba(226, 232, 240, 0.28) 1.25px, transparent 1.25px);
    }
    .paper-bg-dark .paper-grid.paper-pattern-transparent {
      background-image:
        linear-gradient(to right, rgba(226, 232, 240, 0.25) 1.25px, transparent 1.25px),
        linear-gradient(to bottom, rgba(226, 232, 240, 0.25) 1.25px, transparent 1.25px);
    }
    .paper-bg-dark .paper-dotted.paper-pattern-transparent {
      background-image: radial-gradient(rgba(226, 232, 240, 0.42) 1.6px, transparent 1.6px);
    }
    .paper-bg-dark .paper-exam.paper-pattern-transparent {
      background-image:
        linear-gradient(to right, transparent 48px, #f472b6 48px, #f472b6 50px, transparent 50px),
        linear-gradient(to bottom, rgba(226, 232, 240, 0.28) 1.25px, transparent 1.25px);
    }
    .word-layer {
      position: absolute;
      overflow: hidden;
      word-break: break-word;
      z-index: 15;
    }
    .el-textbox {
      position: absolute;
      z-index: 18;
      word-break: break-word;
      line-height: 1.45;
    }
    .el-table {
      position: absolute;
      z-index: 18;
    }
    .el-image {
      position: absolute;
      z-index: 18;
    }
    .ink-layer {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      mix-blend-mode: multiply;
      z-index: 20;
    }
    .ink-layer.ink-normal {
      mix-blend-mode: normal;
    }
    @media print {
      body { background: #ffffff; }
      .topbar { display: none; }
      .container { margin: 0; padding: 0; max-width: none; gap: 0; }
      .sheet-card {
        border: none;
        box-shadow: none;
        padding: 0;
        page-break-after: always;
        break-after: page;
      }
      .sheet-stage {
        width: ${dims.width}px !important;
        height: ${dims.height}px !important;
        border: none;
      }
      .paper-sheet { transform: none !important; }
    }
  </style>
</head>
<body>
  <div class="topbar">
    <div>
      <div class="topbar-title">${docTitleLabel} • ${payload.sheets.length} ទំព័រ</div>
      <div class="topbar-sub">${styleLabel} • កាលបរិច្ឆេទ ${exportedDateLabel} • អាចនាំចូលទៅកែប្រែក្នុងកម្មវិធីវិញបាន</div>
    </div>
    <button type="button" class="print-btn" onclick="window.print()">បោះពុម្ព / Save PDF</button>
  </div>

  <main class="container">
    ${sheetsHtml}
  </main>

  <script id="${PAPER_DATA_SCRIPT_ID}" type="application/json">
${safeEmbeddedJson}
  </script>
  <script>
    (function () {
      function fitSheets() {
        var stages = document.querySelectorAll('.sheet-stage');
        for (var i = 0; i < stages.length; i++) {
          var stage = stages[i];
          var paper = stage.querySelector('.paper-sheet');
          if (!paper) continue;
          var pw = Number(stage.getAttribute('data-paper-w')) || 800;
          var ph = Number(stage.getAttribute('data-paper-h')) || 1000;
          var card = stage.parentElement;
          var avail = card ? Math.max(240, card.clientWidth - 24) : window.innerWidth - 48;
          var scale = Math.min(1, avail / pw);
          stage.style.width = Math.round(pw * scale) + 'px';
          stage.style.height = Math.round(ph * scale) + 'px';
          if (scale < 0.65) {
            paper.classList.add('compact-grid');
          } else {
            paper.classList.remove('compact-grid');
          }
          if (typeof CSS !== 'undefined' && CSS.supports && CSS.supports('zoom', '1')) {
            paper.style.zoom = scale < 0.999 ? String(scale) : '1';
            paper.style.transform = 'none';
          } else {
            paper.style.transform = scale < 0.999 ? 'scale(' + scale + ')' : 'none';
          }
        }
      }
      window.addEventListener('resize', fitSheets);
      fitSheets();
    })();
  </script>
</body>
</html>`;
}

function extractEmbeddedPaperJsonFromHtml(rawText: string): string {
  const scriptRegex = new RegExp(
    `<script\\b[^>]*\\bid=["']${PAPER_DATA_SCRIPT_ID}["'][^>]*>([\\s\\S]*?)<\\/script>`,
    'i'
  );
  const match = rawText.match(scriptRegex);
  if (!match || !match[1]) {
    throw new Error('រកមិនឃើញទិន្នន័យក្រដាសនៅក្នុងឯកសារ HTML នេះទេ');
  }
  return match[1].trim();
}

export function parsePaperWorkspaceFile(rawText: string): PaperWorkspaceFileV1 {
  const trimmed = rawText.trim();
  const isHtmlInput =
    trimmed.startsWith('<') ||
    trimmed.includes(`id="${PAPER_DATA_SCRIPT_ID}"`) ||
    trimmed.includes(`id='${PAPER_DATA_SCRIPT_ID}'`);
  const jsonSource = isHtmlInput ? extractEmbeddedPaperJsonFromHtml(rawText) : rawText;

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonSource);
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

  const parsedWorkspaceMode: PenWorkspaceMode | undefined =
    obj.workspaceMode === 'general' || obj.workspaceMode === 'study'
      ? obj.workspaceMode
      : undefined;

  const parsedBg = obj.paperBackground
    ? sanitizePaperBackgroundConfig(obj.paperBackground)
    : undefined;

  return {
    format: PAPER_FILE_FORMAT,
    version: PAPER_FILE_VERSION,
    ...(parsedWorkspaceMode ? { workspaceMode: parsedWorkspaceMode } : {}),
    exportedAt:
      typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    paperStyle,
    paperSize,
    ...(parsedBg && parsedBg.presetId !== 'default' ? { paperBackground: parsedBg } : {}),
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
  paperBackground?: PaperBackgroundConfig;
  workspaceMode?: PenWorkspaceMode;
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
          categoryId:
            file.workspaceMode === 'general' ? 'general_work' : 'imported_paper',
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
    ...(file.paperBackground ? { paperBackground: file.paperBackground } : {}),
    ...(file.workspaceMode ? { workspaceMode: file.workspaceMode } : {}),
    activeQuestionIndex: safeQIdx,
    activePageIndex: safePageIdx,
  };
}

export function triggerPaperFileDownload(content: string, filename: string): void {
  const lower = filename.toLowerCase();
  const mimeType =
    lower.endsWith('.html') || lower.endsWith('.htm')
      ? 'text/html;charset=utf-8'
      : 'application/json;charset=utf-8';
  const blob = new Blob([content], { type: mimeType });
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
