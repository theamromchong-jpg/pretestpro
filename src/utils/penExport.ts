import { jsPDF } from 'jspdf';
import { Document, ImageRun, Packer, PageBreak, Paragraph } from 'docx';
import PptxGenJS from 'pptxgenjs';
import JSZip from 'jszip';
import type { PaperStyle, Question } from '../types/exam';

export type PenExportFormat = 'pdf' | 'docx' | 'pptx' | 'jpg' | 'png';
export type PenExportScope = 'current' | 'selected' | 'all';

export interface PenSheetMeta {
  key: string;
  questionId: string;
  questionIndex: number;
  questionText: string;
  subject: string;
  gradeLevel?: string;
  pageIndex: number;
  totalPagesInQuestion: number;
}

export interface RenderedPenSheet {
  meta: PenSheetMeta;
  pngDataUrl: string;
  jpegDataUrl: string;
  width: number;
  height: number;
}

export function makeSheetKey(questionId: string, pageIndex: number): string {
  return `${questionId}::${pageIndex}`;
}

export function buildSessionSheetMetas(
  questions: Question[],
  pageCounts: Record<string, number>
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
  nowMs: number = Date.now()
): string {
  const scopeTag =
    scope === 'current' ? 'CurrentPage' : scope === 'selected' ? 'SelectedPages' : 'AllPages';
  const base = `ExamPrep_${scopeTag}_${nowMs}`;
  if (format === 'pdf') return `${base}.pdf`;
  if (format === 'docx') return `${base}.docx`;
  if (format === 'pptx') return `${base}.pptx`;
  if (format === 'jpg') {
    return sheetCount > 1 ? `${base}_JPG.zip` : `${base}.jpg`;
  }
  return sheetCount > 1 ? `${base}_PNG.zip` : `${base}.png`;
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

function drawPaperPattern(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  paperStyle: PaperStyle
): void {
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  if (paperStyle === 'paper-lined') {
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = 32; y < height; y += 32) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }
    ctx.stroke();
  } else if (paperStyle === 'paper-grid') {
    ctx.strokeStyle = '#e2e8f0';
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
    ctx.fillStyle = '#cbd5e1';
    for (let y = 20; y < height; y += 20) {
      for (let x = 20; x < width; x += 20) {
        ctx.beginPath();
        ctx.arc(x, y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (paperStyle === 'paper-exam') {
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = 28; y < height; y += 30) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(48, 0, 2, height);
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

export async function renderPenSheetComposite(params: {
  meta: PenSheetMeta;
  logicalWidth: number;
  logicalHeight: number;
  sourceCanvas?: HTMLCanvasElement | null;
  sourceDataUrl?: string;
  paperStyle: PaperStyle;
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
    paperStyle,
    includePaperBackground,
    includeHeader,
    forceOpaqueBackground,
  } = params;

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
    const metaLabel = `លំហាត់ទី ${meta.questionIndex + 1} • ${meta.subject}${
      meta.gradeLevel ? ` (${meta.gradeLevel})` : ''
    } — ទំព័រ ${meta.pageIndex + 1}/${meta.totalPagesInQuestion}`;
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

  if (includePaperBackground) {
    drawPaperPattern(ctx, w, h, paperStyle);
  } else if (forceOpaqueBackground) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
  }

  if (sourceCanvas && sourceCanvas.width > 0 && sourceCanvas.height > 0) {
    ctx.drawImage(sourceCanvas, 0, 0, w, h);
  } else if (sourceDataUrl) {
    const img = await loadDataUrlImage(sourceDataUrl);
    if (img) {
      ctx.drawImage(img, 0, 0, w, h);
    }
  }
  ctx.restore();

  return {
    meta,
    pngDataUrl: outCanvas.toDataURL('image/png'),
    jpegDataUrl: outCanvas.toDataURL('image/jpeg', 0.94),
    width: w,
    height: totalH,
  };
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function triggerDataUrlDownload(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function exportRenderedSheets(params: {
  sheets: RenderedPenSheet[];
  format: PenExportFormat;
  scope: PenExportScope;
}): Promise<string> {
  const { sheets, format, scope } = params;
  if (sheets.length === 0) {
    throw new Error('គ្មានទំព័រសម្រាប់ទាញយកទេ');
  }

  const filename = buildExportFilename(format, scope, sheets.length);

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

    const blob = doc.output('blob');
    triggerBlobDownload(blob, filename);
    return filename;
  }

  if (format === 'docx') {
    const children: Paragraph[] = [];
    sheets.forEach((sheet, idx) => {
      const box = computeContainedImageRect(sheet.width, sheet.height, 600, 780);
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

    const wordDoc = new Document({
      sections: [
        {
          properties: {
            page: {
              margin: { top: 480, right: 480, bottom: 480, left: 480 },
            },
          },
          children,
        },
      ],
    });
    const blob = await Packer.toBlob(wordDoc);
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

    const out = (await pptx.write({ outputType: 'blob' })) as Blob;
    triggerBlobDownload(out, filename);
    return filename;
  }

  // JPG or PNG
  if (sheets.length === 1) {
    const single = sheets[0];
    triggerDataUrlDownload(
      format === 'jpg' ? single.jpegDataUrl : single.pngDataUrl,
      filename
    );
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
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(zipBlob, filename);
  return filename;
}
