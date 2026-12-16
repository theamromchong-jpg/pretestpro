import { jsPDF } from 'jspdf';
import {
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  PageBreak,
  PageOrientation,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import PptxGenJS from 'pptxgenjs';
import JSZip from 'jszip';
import type {
  PaperBackgroundConfig,
  PaperElement,
  PaperImageElement,
  PaperStyle,
  PenWorkspaceMode,
  Question,
  WordParagraphBlock,
} from '../types/exam';
import {
  drawPaperBackgroundGradientOnCtx,
  isPaperBackgroundDark,
} from './paperBackgrounds';
import {
  clampImageBorderRadius,
  clampImageBorderWidth,
  clampImageRotation,
  getKhmerFontCss,
  hasActiveImageCrop,
  normalizeImageCrop,
  resolveEffectiveImageRadius,
  sanitizeImageBorderStyle,
  wrapCanvasTextLines,
} from './paperElements';
import { formatPenSheetHeaderLabel } from './generalWorkspace';
import {
  buildDocxParagraphsFromWordBlocks,
  drawWordBlocksOnCtx,
  wordBlocksHaveContent,
} from './wordDocument';

export type PenExportFormat = 'pdf' | 'docx' | 'pptx' | 'jpg' | 'png';
export type PenExportScope = 'current' | 'selected' | 'all';
export type DocxExportMode = 'visual' | 'editable';
export type ImageBundleMode = 'individual' | 'zip';

export const EXPORT_MIME_TYPES: Record<PenExportFormat | 'zip', string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  jpg: 'image/jpeg',
  png: 'image/png',
  zip: 'application/zip',
};

export interface PenSheetMeta {
  key: string;
  questionId: string;
  questionIndex: number;
  questionText: string;
  subject: string;
  gradeLevel?: string;
  pageIndex: number;
  totalPagesInQuestion: number;
  workspaceMode?: PenWorkspaceMode;
}

export interface RenderedPenSheet {
  meta: PenSheetMeta;
  pngDataUrl: string;
  jpegDataUrl: string;
  width: number;
  height: number;
  wordBlocks?: WordParagraphBlock[];
  elements?: PaperElement[];
}

export function makeSheetKey(questionId: string, pageIndex: number): string {
  return `${questionId}::${pageIndex}`;
}

export function buildSessionSheetMetas(
  questions: Question[],
  pageCounts: Record<string, number>,
  workspaceMode: PenWorkspaceMode = 'study'
): PenSheetMeta[] {
  const result: PenSheetMeta[] = [];
  for (let qIdx = 0; qIdx < questions.length; qIdx++) {
    const q = questions[qIdx];
    const totalPages = Math.max(1, pageCounts[q.id] ?? 1);
    for (let pIdx = 0; pIdx < totalPages; pIdx++) {
      result.push({
        key: makeSheetKey(q.id, pIdx),
        questionId: q.id,
        questionIndex: qIdx,
        questionText: q.question,
        subject: q.subject,
        gradeLevel: q.gradeLevel,
        pageIndex: pIdx,
        totalPagesInQuestion: totalPages,
        workspaceMode,
      });
    }
  }
  return result;
}

export function filterSheetsByScope(
  allSheets: PenSheetMeta[],
  scope: PenExportScope,
  currentQuestionId: string,
  currentPageIndex: number,
  selectedKeys: string[]
): PenSheetMeta[] {
  if (scope === 'all') {
    return allSheets;
  }
  if (scope === 'current') {
    const targetKey = makeSheetKey(currentQuestionId, currentPageIndex);
    const match = allSheets.find((s) => s.key === targetKey);
    if (match) return [match];
    return allSheets.length > 0 ? [allSheets[0]] : [];
  }
  const selectedSet = new Set(selectedKeys);
  return allSheets.filter((s) => selectedSet.has(s.key));
}

export function computeContainedImageRect(
  imgWidth: number,
  imgHeight: number,
  boxWidth: number,
  boxHeight: number
): { x: number; y: number; width: number; height: number } {
  const safeImgW = Math.max(1, imgWidth);
  const safeImgH = Math.max(1, imgHeight);
  const safeBoxW = Math.max(1, boxWidth);
  const safeBoxH = Math.max(1, boxHeight);

  const scale = Math.min(safeBoxW / safeImgW, safeBoxH / safeImgH);
  const width = safeImgW * scale;
  const height = safeImgH * scale;
  return {
    x: (safeBoxW - width) / 2,
    y: (safeBoxH - height) / 2,
    width,
    height,
  };
}

export function buildExportFilename(
  format: PenExportFormat,
  scope: PenExportScope,
  sheetCount: number,
  nowMs: number = Date.now(),
  imageBundleMode: ImageBundleMode = 'zip',
  workspaceMode: PenWorkspaceMode = 'study'
): string {
  const scopeTag =
    scope === 'current' ? 'CurrentPage' : scope === 'selected' ? 'SelectedPages' : 'AllPages';
  const prefix = workspaceMode === 'general' ? 'GeneralWork' : 'ExamPrep';
  const base = `${prefix}_${scopeTag}_${nowMs}`;
  if (format === 'pdf') return `${base}.pdf`;
  if (format === 'docx') return `${base}.docx`;
  if (format === 'pptx') return `${base}.pptx`;
  if (format === 'jpg') {
    return sheetCount > 1 && imageBundleMode === 'zip' ? `${base}_JPG.zip` : `${base}.jpg`;
  }
  return sheetCount > 1 && imageBundleMode === 'zip' ? `${base}_PNG.zip` : `${base}.png`;
}

export function buildIndividualImageFilename(
  format: 'jpg' | 'png',
  meta: PenSheetMeta,
  idx: number,
  nowMs: number = Date.now()
): string {
  const num = String(idx + 1).padStart(2, '0');
  const ext = format === 'jpg' ? 'jpg' : 'png';
  const prefix = meta.workspaceMode === 'general' ? 'GeneralWork' : 'ExamPrep';
  const secTag = meta.workspaceMode === 'general' ? 'Sec' : 'Q';
  return `${prefix}_${num}_${secTag}${meta.questionIndex + 1}_Page${meta.pageIndex + 1}_${nowMs}.${ext}`;
}

export function base64ToUint8Array(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  if (typeof atob === 'function') {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  }
  return Uint8Array.from(Buffer.from(b64, 'base64'));
}

export function dataUrlToTypedBlob(dataUrl: string, mimeType: string): Blob {
  const bytes = base64ToUint8Array(dataUrl);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy], { type: mimeType });
}

function drawPaperPattern(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  paperStyle: PaperStyle,
  transparentBase = false,
  darkBg = false
): void {
  ctx.save();
  if (!transparentBase) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
  }

  const primaryLineColor = darkBg ? 'rgba(226, 232, 240, 0.30)' : '#e2e8f0';
  const dotColor = darkBg ? 'rgba(226, 232, 240, 0.42)' : '#cbd5e1';
  const examLineColor = darkBg ? 'rgba(226, 232, 240, 0.30)' : '#cbd5e1';
  const examMarginColor = darkBg ? '#f472b6' : '#0f172a';

  if (paperStyle === 'paper-lined') {
    ctx.strokeStyle = primaryLineColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = 32; y < height; y += 32) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }
    ctx.stroke();
  } else if (paperStyle === 'paper-grid') {
    ctx.strokeStyle = primaryLineColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 24; x < width; x += 24) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, height);
    }
    for (let y = 24; y < height; y += 24) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }
    ctx.stroke();
  } else if (paperStyle === 'paper-dotted') {
    ctx.fillStyle = dotColor;
    for (let y = 10; y < height; y += 20) {
      for (let x = 10; x < width; x += 20) {
        ctx.beginPath();
        ctx.arc(x, y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (paperStyle === 'paper-exam') {
    ctx.strokeStyle = examLineColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = 28; y < height; y += 30) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }
    ctx.stroke();

    ctx.fillStyle = examMarginColor;
    ctx.fillRect(48, 0, 2, height);
  } else if (paperStyle === 'paper-khmer-notebook') {
    const marginX = 84;
    const gridPitch = 40;
    const subPitch = 10;

    // 1. Minor horizontal sub-lines (right of magenta margin only)
    ctx.strokeStyle = darkBg ? 'rgba(226, 232, 240, 0.18)' : 'rgba(148, 163, 184, 0.52)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = subPitch; y < height; y += subPitch) {
      if (y % gridPitch === 0) continue;
      ctx.moveTo(marginX + 2, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }
    ctx.stroke();

    // 2. Vertical column lines (right of magenta margin)
    ctx.strokeStyle = darkBg ? 'rgba(226, 232, 240, 0.32)' : 'rgba(71, 85, 105, 0.52)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = marginX + 2 + gridPitch; x < width; x += gridPitch) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, height);
    }
    ctx.stroke();

    // 3. Major horizontal lines (full width, including left margin)
    ctx.beginPath();
    for (let y = gridPitch; y < height; y += gridPitch) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }
    ctx.stroke();

    // 4. Bold pink/magenta margin line
    ctx.fillStyle = darkBg ? '#f472b6' : '#ec4899';
    ctx.fillRect(marginX, 0, 2.5, height);
  }
  ctx.restore();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.length > 0) {
    const last = lines[maxLines - 1];
    if (ctx.measureText(last).width > maxWidth) {
      lines[maxLines - 1] = last.slice(0, Math.max(1, last.length - 3)) + '...';
    }
  }
  return lines;
}

async function loadDataUrlImage(dataUrl: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rawRadius: number
): void {
  const r = Math.max(0, Math.min(rawRadius, w / 2, h / 2));
  if (r <= 0.1) {
    ctx.rect(x, y, w, h);
    return;
  }
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawStyledImageOnCtx(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  el: PaperImageElement,
  drawX: number,
  drawY: number
): void {
  const rotation = clampImageRotation(el.rotation);
  const crop = normalizeImageCrop(el.crop);
  const bw = clampImageBorderWidth(el.borderWidth);
  const bStyle = sanitizeImageBorderStyle(el.borderStyle);
  const bColor = el.borderColor || '#0f172a';
  const radius = resolveEffectiveImageRadius(el);

  ctx.save();
  if (rotation !== 0) {
    const cx = drawX + el.width / 2;
    const cy = drawY + el.height / 2;
    ctx.translate(cx, cy);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.translate(-cx, -cy);
  }

  const inset = Math.min(bw, Math.min(el.width, el.height) / 3);
  const innerX = drawX + inset;
  const innerY = drawY + inset;
  const innerW = Math.max(1, el.width - inset * 2);
  const innerH = Math.max(1, el.height - inset * 2);
  const innerRadius = Math.max(0, radius - inset);

  ctx.save();
  ctx.beginPath();
  drawRoundedRectPath(ctx, innerX, innerY, innerW, innerH, innerRadius);
  ctx.clip();

  const natW = img.naturalWidth || img.width || 1;
  const natH = img.naturalHeight || img.height || 1;
  const sx = crop.x * natW;
  const sy = crop.y * natH;
  const sw = Math.max(1, crop.width * natW);
  const sh = Math.max(1, crop.height * natH);
  ctx.drawImage(img, sx, sy, sw, sh, innerX, innerY, innerW, innerH);
  ctx.restore();

  if (bw > 0) {
    if (bStyle === 'double' && bw >= 3) {
      const third = bw / 3;
      ctx.strokeStyle = bColor;
      ctx.lineWidth = third;
      ctx.setLineDash([]);
      ctx.beginPath();
      drawRoundedRectPath(
        ctx,
        drawX + third / 2,
        drawY + third / 2,
        Math.max(1, el.width - third),
        Math.max(1, el.height - third),
        Math.max(0, radius - third / 2)
      );
      ctx.stroke();

      const innerOffset = bw - third / 2;
      ctx.beginPath();
      drawRoundedRectPath(
        ctx,
        drawX + innerOffset,
        drawY + innerOffset,
        Math.max(1, el.width - innerOffset * 2),
        Math.max(1, el.height - innerOffset * 2),
        Math.max(0, radius - innerOffset)
      );
      ctx.stroke();
    } else {
      ctx.strokeStyle = bColor;
      ctx.lineWidth = bw;
      if (bStyle === 'dashed') {
        ctx.setLineDash([Math.max(4, bw * 2.2), Math.max(3, bw * 1.4)]);
      } else {
        ctx.setLineDash([]);
      }
      ctx.beginPath();
      drawRoundedRectPath(
        ctx,
        drawX + bw / 2,
        drawY + bw / 2,
        Math.max(1, el.width - bw),
        Math.max(1, el.height - bw),
        Math.max(0, radius - bw / 2)
      );
      ctx.stroke();
    }
  }
  ctx.restore();
}

async function rasterizeStyledImageForDocx(
  el: PaperImageElement
): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  const needsTransform =
    hasActiveImageCrop(el.crop) ||
    clampImageRotation(el.rotation) !== 0 ||
    clampImageBorderWidth(el.borderWidth) > 0 ||
    clampImageBorderRadius(el.borderRadius) > 0;

  if (!needsTransform || typeof document === 'undefined') {
    return {
      bytes: base64ToUint8Array(el.src),
      width: el.width,
      height: el.height,
    };
  }

  const img = await loadDataUrlImage(el.src);
  if (!img) {
    return {
      bytes: base64ToUint8Array(el.src),
      width: el.width,
      height: el.height,
    };
  }

  const rotRad = (clampImageRotation(el.rotation) * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rotRad));
  const sin = Math.abs(Math.sin(rotRad));
  const boundW = Math.max(1, Math.ceil(el.width * cos + el.height * sin));
  const boundH = Math.max(1, Math.ceil(el.width * sin + el.height * cos));

  const scale = 2;
  const off = document.createElement('canvas');
  off.width = boundW * scale;
  off.height = boundH * scale;
  const oCtx = off.getContext('2d');
  if (!oCtx) {
    return {
      bytes: base64ToUint8Array(el.src),
      width: el.width,
      height: el.height,
    };
  }

  oCtx.scale(scale, scale);
  const drawX = (boundW - el.width) / 2;
  const drawY = (boundH - el.height) / 2;
  drawStyledImageOnCtx(oCtx, img, el, drawX, drawY);
  const dataUrl = off.toDataURL('image/png');
  return {
    bytes: base64ToUint8Array(dataUrl),
    width: boundW,
    height: boundH,
  };
}

async function drawPaperElementsOnCtx(
  ctx: CanvasRenderingContext2D,
  elements: PaperElement[]
): Promise<void> {
  for (const el of elements) {
    if (el.type === 'image') {
      const img = await loadDataUrlImage(el.src);
      if (img) {
        drawStyledImageOnCtx(ctx, img, el, el.x, el.y);
      }
      continue;
    }

    if (el.type === 'textbox') {
      ctx.save();
      if (el.boxed) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
        ctx.fillRect(el.x, el.y, el.width, el.height);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1;
        ctx.strokeRect(el.x, el.y, el.width, el.height);
      }

      const fontCss = getKhmerFontCss(el.fontFamily);
      const weight = el.bold ? 'bold ' : '';
      const style = el.italic ? 'italic ' : '';
      ctx.font = `${style}${weight}${el.fontSize}px ${fontCss}`;
      ctx.fillStyle = el.color || '#0f172a';
      ctx.textBaseline = 'top';

      const padX = 8;
      const padY = 6;
      const maxTextW = Math.max(20, el.width - padX * 2);
      const lineHeight = Math.round(el.fontSize * 1.45);
      const lines = wrapCanvasTextLines(
        (candidate) => ctx.measureText(candidate).width,
        el.text || '',
        maxTextW
      );

      ctx.beginPath();
      ctx.rect(el.x, el.y, el.width, el.height);
      ctx.clip();

      lines.forEach((line, idx) => {
        const ty = el.y + padY + idx * lineHeight;
        let tx = el.x + padX;
        if (el.align === 'center') {
          ctx.textAlign = 'center';
          tx = el.x + el.width / 2;
        } else if (el.align === 'right') {
          ctx.textAlign = 'right';
          tx = el.x + el.width - padX;
        } else {
          ctx.textAlign = 'left';
        }
        ctx.fillText(line, tx, ty);

        if (el.underline && line.length > 0) {
          const metrics = ctx.measureText(line);
          const uY = ty + el.fontSize + 2;
          let uStart = tx;
          if (el.align === 'center') uStart = tx - metrics.width / 2;
          else if (el.align === 'right') uStart = tx - metrics.width;
          ctx.beginPath();
          ctx.strokeStyle = el.color || '#0f172a';
          ctx.lineWidth = 1;
          ctx.moveTo(uStart, uY);
          ctx.lineTo(uStart + metrics.width, uY);
          ctx.stroke();
        }
      });

      ctx.restore();
      continue;
    }

    if (el.type === 'table') {
      ctx.save();
      const fontCss = getKhmerFontCss(el.fontFamily);
      const colW = el.width / Math.max(1, el.cols);
      const baseRowH = Math.max(30, Math.round(el.fontSize * 1.9));
      const totalH = baseRowH * el.rows;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(el.x, el.y, el.width, totalH);

      for (let r = 0; r < el.rows; r++) {
        const ry = el.y + r * baseRowH;
        if (el.headerRow && r === 0) {
          ctx.fillStyle = '#f1f5f9';
          ctx.fillRect(el.x, ry, el.width, baseRowH);
        }
        for (let c = 0; c < el.cols; c++) {
          const cx = el.x + c * colW;
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 1;
          ctx.strokeRect(cx, ry, colW, baseRowH);

          const cellText = el.cells[r]?.[c] ?? '';
          if (cellText) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(cx + 4, ry + 2, colW - 8, baseRowH - 4);
            ctx.clip();
            ctx.fillStyle = el.color || '#0f172a';
            ctx.font = `${el.headerRow && r === 0 ? 'bold ' : ''}${el.fontSize}px ${fontCss}`;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(cellText, cx + 6, ry + baseRowH / 2);
            ctx.restore();
          }
        }
      }
      ctx.restore();
    }
  }
}

export async function renderPenSheetComposite(params: {
  meta: PenSheetMeta;
  logicalWidth: number;
  logicalHeight: number;
  sourceCanvas?: HTMLCanvasElement | null;
  sourceDataUrl?: string;
  elements?: PaperElement[];
  wordBlocks?: WordParagraphBlock[];
  paperStyle: PaperStyle;
  paperBackground?: PaperBackgroundConfig;
  includePaperBackground: boolean;
  includeHeader: boolean;
  forceOpaqueBackground: boolean;
}): Promise<RenderedPenSheet> {
  const {
    meta,
    logicalWidth,
    logicalHeight,
    sourceCanvas,
    sourceDataUrl,
    elements,
    wordBlocks,
    paperStyle,
    paperBackground,
    includePaperBackground,
    includeHeader,
    forceOpaqueBackground,
  } = params;

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Ignore font readiness errors
    }
  }

  const w = Math.max(400, Math.round(logicalWidth));
  const h = Math.max(300, Math.round(logicalHeight));
  const headerHeight = includeHeader ? 72 : 0;
  const totalH = h + headerHeight;
  const scale = 2;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w * scale;
  outCanvas.height = totalH * scale;

  const ctx = outCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('Cannot acquire 2D context for export');
  }
  ctx.scale(scale, scale);

  if (forceOpaqueBackground || includePaperBackground || includeHeader) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, totalH);
  }

  if (includeHeader) {
    ctx.save();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, headerHeight);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, headerHeight - 0.5);
    ctx.lineTo(w, headerHeight - 0.5);
    ctx.stroke();

    ctx.fillStyle = '#4f46e5';
    ctx.font = 'bold 12px "Kantumruy Pro", system-ui, sans-serif';
    const metaLabel = formatPenSheetHeaderLabel(meta);
    ctx.fillText(metaLabel, 20, 24);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 14px "Kantumruy Pro", system-ui, sans-serif';
    const lines = wrapTextLines(ctx, meta.questionText, w - 40, 2);
    lines.forEach((line, idx) => {
      ctx.fillText(line, 20, 44 + idx * 18);
    });
    ctx.restore();
  }

  ctx.save();
  ctx.translate(0, headerHeight);

  let bgIsDark = false;
  if (includePaperBackground) {
    const hasGradient = drawPaperBackgroundGradientOnCtx(ctx, w, h, paperBackground);
    bgIsDark = hasGradient && isPaperBackgroundDark(paperBackground);
    drawPaperPattern(ctx, w, h, paperStyle, hasGradient, bgIsDark);
  } else if (forceOpaqueBackground) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
  }

  if (wordBlocks && wordBlocks.length > 0) {
    drawWordBlocksOnCtx(ctx, wordBlocks, {
      paperStyle,
      width: w,
      height: h,
    });
  }

  if (elements && elements.length > 0) {
    await drawPaperElementsOnCtx(ctx, elements);
  }

  const inkBlendOp = bgIsDark ? 'source-over' : 'multiply';
  if (sourceCanvas && sourceCanvas.width > 0 && sourceCanvas.height > 0) {
    ctx.save();
    ctx.globalCompositeOperation = inkBlendOp;
    ctx.drawImage(sourceCanvas, 0, 0, w, h);
    ctx.restore();
  } else if (sourceDataUrl) {
    const img = await loadDataUrlImage(sourceDataUrl);
    if (img) {
      ctx.save();
      ctx.globalCompositeOperation = inkBlendOp;
      ctx.drawImage(img, 0, 0, w, h);
      ctx.restore();
    }
  }
  ctx.restore();

  return {
    meta,
    pngDataUrl: outCanvas.toDataURL('image/png'),
    jpegDataUrl: outCanvas.toDataURL('image/jpeg', 0.94),
    width: w,
    height: totalH,
    wordBlocks,
    elements,
  };
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function buildEditableDocxChildren(
  sheets: RenderedPenSheet[]
): Promise<(Paragraph | Table)[]> {
  const children: (Paragraph | Table)[] = [];

  for (let idx = 0; idx < sheets.length; idx += 1) {
    const sheet = sheets[idx];
    if (idx > 0) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
    }

    children.push(
      new Paragraph({
        spacing: { after: 80 },
        children: [
          new TextRun({
            text: formatPenSheetHeaderLabel(sheet.meta),
            bold: true,
            size: 20,
            color: '4F46E5',
            font: 'Khmer OS Battambang',
          }),
        ],
      })
    );

    children.push(
      new Paragraph({
        spacing: { after: 160 },
        children: [
          new TextRun({
            text: sheet.meta.questionText,
            bold: true,
            size: 24,
            color: '0F172A',
            font: 'Khmer OS Battambang',
          }),
        ],
      })
    );

    if (wordBlocksHaveContent(sheet.wordBlocks)) {
      children.push(...buildDocxParagraphsFromWordBlocks(sheet.wordBlocks!));
    }

    if (sheet.elements && sheet.elements.length > 0) {
      for (const el of sheet.elements) {
        if (el.type === 'textbox' && el.text.trim()) {
          for (const line of el.text.split('\n')) {
            children.push(
              new Paragraph({
                spacing: { after: 100 },
                children: [
                  new TextRun({
                    text: line,
                    bold: el.bold,
                    italics: el.italic,
                    size: Math.round(el.fontSize * 1.5),
                    font: 'Khmer OS Battambang',
                    color: (el.color || '#0F172A').replace('#', ''),
                  }),
                ],
              })
            );
          }
        } else if (el.type === 'table') {
          const rows = el.cells.map(
            (row, rIdx) =>
              new TableRow({
                children: row.map(
                  (cellText) =>
                    new TableCell({
                      borders: {
                        top: { style: BorderStyle.SINGLE, size: 6, color: '64748B' },
                        bottom: { style: BorderStyle.SINGLE, size: 6, color: '64748B' },
                        left: { style: BorderStyle.SINGLE, size: 6, color: '64748B' },
                        right: { style: BorderStyle.SINGLE, size: 6, color: '64748B' },
                      },
                      children: [
                        new Paragraph({
                          children: [
                            new TextRun({
                              text: cellText || '',
                              bold: el.headerRow && rIdx === 0,
                              size: Math.round(el.fontSize * 1.5),
                              font: 'Khmer OS Battambang',
                            }),
                          ],
                        }),
                      ],
                    })
                ),
              })
          );
          children.push(
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows,
            })
          );
          children.push(new Paragraph({ children: [] }));
        } else if (el.type === 'image') {
          const raster = await rasterizeStyledImageForDocx(el);
          const box = computeContainedImageRect(raster.width, raster.height, 480, 420);
          children.push(
            new Paragraph({
              spacing: { before: 120, after: 120 },
              children: [
                new ImageRun({
                  type: 'png',
                  data: raster.bytes,
                  transformation: {
                    width: Math.round(box.width),
                    height: Math.round(box.height),
                  },
                }),
              ],
            })
          );
        }
      }
    }
  }

  return children;
}

export async function exportRenderedSheets(params: {
  sheets: RenderedPenSheet[];
  format: PenExportFormat;
  scope: PenExportScope;
  docxMode?: DocxExportMode;
  imageBundleMode?: ImageBundleMode;
}): Promise<string> {
  const {
    sheets,
    format,
    scope,
    docxMode = 'visual',
    imageBundleMode = 'individual',
  } = params;
  if (sheets.length === 0) {
    throw new Error('គ្មានទំព័រសម្រាប់ទាញយកទេ');
  }

  const nowMs = Date.now();
  const modeForFilename: PenWorkspaceMode =
    sheets[0]?.meta.workspaceMode === 'general' ? 'general' : 'study';
  const filename = buildExportFilename(
    format,
    scope,
    sheets.length,
    nowMs,
    imageBundleMode,
    modeForFilename
  );

  if (format === 'pdf') {
    const first = sheets[0];
    const orientation = first.width >= first.height ? 'landscape' : 'portrait';
    const doc = new jsPDF({ orientation, unit: 'pt', format: 'a4' });

    sheets.forEach((sheet, idx) => {
      const sheetOrientation = sheet.width >= sheet.height ? 'landscape' : 'portrait';
      if (idx > 0) {
        doc.addPage('a4', sheetOrientation);
      }
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();
      const margin = 24;
      const box = computeContainedImageRect(
        sheet.width,
        sheet.height,
        pageW - margin * 2,
        pageH - margin * 2
      );
      doc.addImage(
        sheet.jpegDataUrl,
        'JPEG',
        margin + box.x,
        margin + box.y,
        box.width,
        box.height
      );
    });

    const rawPdf = doc.output('arraybuffer');
    const blob = new Blob([rawPdf], { type: EXPORT_MIME_TYPES.pdf });
    triggerBlobDownload(blob, filename);
    return filename;
  }

  if (format === 'docx') {
    const first = sheets[0];
    const isLandscape = first.width > first.height;
    const maxBoxW = isLandscape ? 740 : 535;
    const maxBoxH = isLandscape ? 495 : 755;

    let children: (Paragraph | Table)[] = [];
    if (docxMode === 'editable') {
      children = await buildEditableDocxChildren(sheets);
    } else {
      sheets.forEach((sheet, idx) => {
        const box = computeContainedImageRect(sheet.width, sheet.height, maxBoxW, maxBoxH);
        const imageBytes = base64ToUint8Array(sheet.pngDataUrl);

        if (idx > 0) {
          children.push(new Paragraph({ children: [new PageBreak()] }));
        }
        children.push(
          new Paragraph({
            children: [
              new ImageRun({
                type: 'png',
                data: imageBytes,
                transformation: {
                  width: Math.round(box.width),
                  height: Math.round(box.height),
                },
              }),
            ],
          })
        );
      });
    }

    const wordDoc = new Document({
      sections: [
        {
          properties: {
            page: {
              size: isLandscape
                ? { width: 16838, height: 11906, orientation: PageOrientation.LANDSCAPE }
                : { width: 11906, height: 16838, orientation: PageOrientation.PORTRAIT },
              margin: { top: 480, right: 480, bottom: 480, left: 480 },
            },
          },
          children,
        },
      ],
    });
    const rawDocx = await Packer.toArrayBuffer(wordDoc);
    const blob = new Blob([rawDocx], { type: EXPORT_MIME_TYPES.docx });
    triggerBlobDownload(blob, filename);
    return filename;
  }

  if (format === 'pptx') {
    const pptx = new PptxGenJS();
    pptx.layout = 'LAYOUT_16x9';
    const slideW = 10;
    const slideH = 5.625;
    const pad = 0.25;

    sheets.forEach((sheet) => {
      const slide = pptx.addSlide();
      const box = computeContainedImageRect(
        sheet.width,
        sheet.height,
        slideW - pad * 2,
        slideH - pad * 2
      );
      slide.addImage({
        data: sheet.pngDataUrl,
        x: pad + box.x,
        y: pad + box.y,
        w: box.width,
        h: box.height,
      });
    });

    const rawPptx = (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer;
    const blob = new Blob([rawPptx], { type: EXPORT_MIME_TYPES.pptx });
    triggerBlobDownload(blob, filename);
    return filename;
  }

  // JPG or PNG
  const mimeType = format === 'jpg' ? EXPORT_MIME_TYPES.jpg : EXPORT_MIME_TYPES.png;

  if (sheets.length === 1) {
    const single = sheets[0];
    const dataUrl = format === 'jpg' ? single.jpegDataUrl : single.pngDataUrl;
    const blob = dataUrlToTypedBlob(dataUrl, mimeType);
    triggerBlobDownload(blob, filename);
    return filename;
  }

  if (imageBundleMode === 'individual') {
    for (let idx = 0; idx < sheets.length; idx++) {
      const sheet = sheets[idx];
      const dataUrl = format === 'jpg' ? sheet.jpegDataUrl : sheet.pngDataUrl;
      const blob = dataUrlToTypedBlob(dataUrl, mimeType);
      const itemName = buildIndividualImageFilename(format, sheet.meta, idx, nowMs);
      triggerBlobDownload(blob, itemName);
      if (idx < sheets.length - 1) {
        await new Promise((r) => window.setTimeout(r, 180));
      }
    }
    return filename;
  }

  const zip = new JSZip();
  sheets.forEach((sheet, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    const ext = format === 'jpg' ? 'jpg' : 'png';
    const dataUrl = format === 'jpg' ? sheet.jpegDataUrl : sheet.pngDataUrl;
    const bytes = base64ToUint8Array(dataUrl);
    zip.file(
      `${num}_Q${sheet.meta.questionIndex + 1}_Page${sheet.meta.pageIndex + 1}.${ext}`,
      bytes
    );
  });
  const rawZip = await zip.generateAsync({ type: 'arraybuffer' });
  const zipBlob = new Blob([rawZip], { type: EXPORT_MIME_TYPES.zip });
  triggerBlobDownload(zipBlob, filename);
  return filename;
}
