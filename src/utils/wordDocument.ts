import {
  AlignmentType,
  Paragraph,
  TextRun,
  UnderlineType,
} from 'docx';
import type {
  KhmerFontId,
  PaperStyle,
  WordAlign,
  WordListType,
  WordParagraphBlock,
  WordRun,
} from '../types/exam';
import {
  KHMER_FONT_OPTIONS,
  clampFontSize,
  createElementId,
  getKhmerFontCss,
  makePageElementsKey,
} from './paperElements';

export const DEFAULT_WORD_LINE_HEIGHT = 1.5;

export interface WordStyleDefaults {
  fontFamily: KhmerFontId;
  fontSize: number;
  color: string;
}

export interface WordPageInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export function getWordPageInsets(
  paperStyle: PaperStyle,
  paperWidth: number = 794
): WordPageInsets {
  const narrow = paperWidth < 480;
  const sidePad = narrow ? 20 : 38;
  const vertPad = narrow ? 22 : 34;

  if (paperStyle === 'paper-khmer-notebook') {
    return {
      top: narrow ? 24 : 38,
      right: sidePad,
      bottom: vertPad,
      left: 96,
    };
  }
  if (paperStyle === 'paper-exam') {
    return {
      top: narrow ? 22 : 28,
      right: sidePad,
      bottom: vertPad,
      left: 62,
    };
  }
  return {
    top: vertPad,
    right: sidePad,
    bottom: vertPad,
    left: sidePad,
  };
}

export function createEmptyWordBlock(
  defaults?: Partial<WordStyleDefaults> & {
    align?: WordAlign;
    lineHeight?: number;
    listType?: WordListType;
    indent?: number;
  }
): WordParagraphBlock {
  return {
    id: createElementId('wp'),
    align: defaults?.align ?? 'left',
    lineHeight: defaults?.lineHeight ?? DEFAULT_WORD_LINE_HEIGHT,
    listType: defaults?.listType ?? 'none',
    indent: Math.max(0, Math.min(4, defaults?.indent ?? 0)),
    runs: [
      {
        text: '',
        fontFamily: defaults?.fontFamily ?? 'khmer-battambang',
        fontSize: clampFontSize(defaults?.fontSize ?? 16),
        color: defaults?.color ?? '#0f172a',
        bold: false,
        italic: false,
        underline: false,
      },
    ],
  };
}

export function wordBlocksHaveContent(blocks: WordParagraphBlock[] | undefined): boolean {
  if (!blocks || blocks.length === 0) return false;
  return blocks.some((b) =>
    b.runs.some((r) => r.text.replace(/\u200B/g, '').trim().length > 0)
  );
}

export function normalizeWordBlocks(
  blocks: WordParagraphBlock[],
  defaults: WordStyleDefaults
): WordParagraphBlock[] {
  if (!blocks || blocks.length === 0) {
    return [createEmptyWordBlock(defaults)];
  }
  return blocks.map((b) => ({
    id: b.id || createElementId('wp'),
    align:
      b.align === 'center' || b.align === 'right' || b.align === 'justify'
        ? b.align
        : 'left',
    lineHeight:
      Number.isFinite(b.lineHeight) && b.lineHeight >= 1 && b.lineHeight <= 3
        ? b.lineHeight
        : DEFAULT_WORD_LINE_HEIGHT,
    listType: b.listType === 'bullet' || b.listType === 'number' ? b.listType : 'none',
    indent: Math.max(0, Math.min(4, Math.round(b.indent || 0))),
    runs:
      b.runs && b.runs.length > 0
        ? b.runs.map((r) => ({
            text: String(r.text ?? '').replace(/\u200B/g, ''),
            fontFamily: r.fontFamily || defaults.fontFamily,
            fontSize: clampFontSize(r.fontSize ?? defaults.fontSize),
            color: r.color || defaults.color,
            bold: Boolean(r.bold),
            italic: Boolean(r.italic),
            underline: Boolean(r.underline),
          }))
        : [
            {
              text: '',
              fontFamily: defaults.fontFamily,
              fontSize: clampFontSize(defaults.fontSize),
              color: defaults.color,
              bold: false,
              italic: false,
              underline: false,
            },
          ],
  }));
}

export function shiftPageWordDocsOnDelete(
  allMap: Record<string, WordParagraphBlock[]>,
  questionId: string,
  deletedPageIdx: number,
  currentTotalPages: number
): Record<string, WordParagraphBlock[]> {
  const next: Record<string, WordParagraphBlock[]> = {};
  const prefix = `${questionId}::`;

  for (const [key, list] of Object.entries(allMap)) {
    if (!key.startsWith(prefix)) {
      next[key] = list;
    }
  }

  for (let i = 0; i < currentTotalPages; i++) {
    const blocks = allMap[makePageElementsKey(questionId, i)];
    if (!blocks || blocks.length === 0) continue;
    if (i < deletedPageIdx) {
      next[makePageElementsKey(questionId, i)] = blocks;
    } else if (i > deletedPageIdx) {
      next[makePageElementsKey(questionId, i - 1)] = blocks;
    }
  }

  return next;
}

export function matchKhmerFontIdFromCss(cssValue: string | undefined | null): KhmerFontId | undefined {
  if (!cssValue) return undefined;
  const low = cssValue.toLowerCase();
  if (low.includes('muol') || low.includes('moul')) return 'khmer-muollight';
  if (low.includes('siemreap')) return 'khmer-siemreap';
  if (low.includes('openschool')) return 'openschool';
  if (low.includes('kantumruy')) return 'kantumruy';
  if (low.includes('battambang')) return 'khmer-battambang';
  return undefined;
}

function rgbToHex(color: string): string | undefined {
  const trimmed = color.trim();
  if (!trimmed || trimmed === 'transparent' || trimmed === 'inherit') return undefined;
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    return (
      '#' +
      trimmed[1] +
      trimmed[1] +
      trimmed[2] +
      trimmed[2] +
      trimmed[3] +
      trimmed[3]
    ).toLowerCase();
  }
  const match = trimmed.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (!match) return undefined;
  const r = Math.min(255, Number(match[1])).toString(16).padStart(2, '0');
  const g = Math.min(255, Number(match[2])).toString(16).padStart(2, '0');
  const b = Math.min(255, Number(match[3])).toString(16).padStart(2, '0');
  return `#${r}${g}${b}`;
}

export function normalizeCssColorToHex(
  color: string | undefined | null,
  fallback = '#0f172a'
): string {
  if (!color) return fallback;
  return rgbToHex(color) || fallback;
}

export function parseDomToWordBlocks(
  rootEl: HTMLElement,
  defaults: WordStyleDefaults
): WordParagraphBlock[] {
  const blocks: WordParagraphBlock[] = [];
  const seenBlockIds = new Set<string>();

  const collectRuns = (
    node: Node,
    inherited: Required<Omit<WordRun, 'text'>>,
    outRuns: WordRun[]
  ) => {
    if (node.nodeType === 3) {
      const txt = (node.textContent ?? '').replace(/\u200B/g, '');
      if (txt.length > 0) {
        const last = outRuns[outRuns.length - 1];
        if (
          last &&
          last.fontFamily === inherited.fontFamily &&
          last.fontSize === inherited.fontSize &&
          last.color === inherited.color &&
          Boolean(last.bold) === inherited.bold &&
          Boolean(last.italic) === inherited.italic &&
          Boolean(last.underline) === inherited.underline
        ) {
          last.text += txt;
        } else {
          outRuns.push({ ...inherited, text: txt });
        }
      }
      return;
    }

    if (node.nodeType !== 1) return;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (tag === 'br') return;

    const next = { ...inherited };
    if (tag === 'b' || tag === 'strong') next.bold = true;
    if (tag === 'i' || tag === 'em') next.italic = true;
    if (tag === 'u') next.underline = true;

    const style = el.style;
    if (style) {
      if (style.fontWeight === 'bold' || Number(style.fontWeight) >= 600) {
        next.bold = true;
      } else if (style.fontWeight === 'normal' || style.fontWeight === '400') {
        next.bold = false;
      }
      if (style.fontStyle === 'italic') next.italic = true;
      else if (style.fontStyle === 'normal') next.italic = false;
      if (style.textDecoration?.includes('underline') || style.textDecorationLine?.includes('underline')) {
        next.underline = true;
      }
      const parsedFont = matchKhmerFontIdFromCss(
        el.dataset.fontId || style.fontFamily
      );
      if (parsedFont) next.fontFamily = parsedFont;
      if (style.fontSize) {
        const px = parseFloat(style.fontSize);
        if (Number.isFinite(px)) next.fontSize = clampFontSize(px);
      }
      if (style.color) {
        const hex = rgbToHex(style.color);
        if (hex) next.color = hex;
      }
    }

    if (tag === 'font') {
      const cAttr = el.getAttribute('color');
      const hex = cAttr ? rgbToHex(cAttr) : undefined;
      if (hex) next.color = hex;
    }

    for (const child of Array.from(el.childNodes)) {
      collectRuns(child, next, outRuns);
    }
  };

  const baseStyle: Required<Omit<WordRun, 'text'>> = {
    fontFamily: defaults.fontFamily,
    fontSize: clampFontSize(defaults.fontSize),
    color: defaults.color,
    bold: false,
    italic: false,
    underline: false,
  };

  const readBlockProps = (el: HTMLElement, listType: WordListType): WordParagraphBlock => {
    const runs: WordRun[] = [];
    collectRuns(el, baseStyle, runs);

    const alignAttr = (el.style?.textAlign || el.getAttribute('align') || 'left').toLowerCase();
    const align: WordAlign =
      alignAttr === 'center' || alignAttr === 'right' || alignAttr === 'justify'
        ? alignAttr
        : 'left';

    const lhRaw = parseFloat(el.style?.lineHeight || '');
    const lineHeight =
      Number.isFinite(lhRaw) && lhRaw >= 1 && lhRaw <= 3
        ? lhRaw
        : DEFAULT_WORD_LINE_HEIGHT;

    const indentAttr = parseInt(el.dataset.indent || '0', 10);
    const mlPx = parseFloat(el.style?.marginLeft || '0');
    const indent = Math.max(
      0,
      Math.min(
        4,
        Number.isFinite(indentAttr) && indentAttr > 0
          ? indentAttr
          : Math.round((Number.isFinite(mlPx) ? mlPx : 0) / 28)
      )
    );

    let blockId = el.dataset.blockId || '';
    if (!blockId || seenBlockIds.has(blockId)) {
      blockId = createElementId('wp');
      el.dataset.blockId = blockId;
    }
    seenBlockIds.add(blockId);

    return {
      id: blockId,
      align,
      lineHeight,
      listType,
      indent,
      runs: runs.length > 0 ? runs : [{ ...baseStyle, text: '' }],
    };
  };

  let looseRuns: WordRun[] = [];
  const flushLooseRuns = () => {
    if (looseRuns.length === 0) return;
    blocks.push({
      id: createElementId('wp'),
      align: 'left',
      lineHeight: DEFAULT_WORD_LINE_HEIGHT,
      listType: 'none',
      indent: 0,
      runs: looseRuns,
    });
    looseRuns = [];
  };

  for (const child of Array.from(rootEl.childNodes)) {
    if (child.nodeType === 3) {
      const txt = (child.textContent ?? '').replace(/\u200B/g, '');
      if (txt) {
        looseRuns.push({ ...baseStyle, text: txt });
      }
      continue;
    }
    if (child.nodeType !== 1) continue;
    const el = child as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (tag === 'ul' || tag === 'ol') {
      flushLooseRuns();
      const lt: WordListType = tag === 'ol' ? 'number' : 'bullet';
      const items = Array.from(el.children).filter(
        (c) => c.tagName.toLowerCase() === 'li'
      ) as HTMLElement[];
      if (items.length === 0) {
        blocks.push(readBlockProps(el, lt));
      } else {
        for (const li of items) {
          blocks.push(readBlockProps(li, lt));
        }
      }
    } else if (tag === 'p' || tag === 'div' || tag === 'li' || tag === 'h1' || tag === 'h2' || tag === 'h3') {
      flushLooseRuns();
      const lt: WordListType =
        el.dataset.listType === 'bullet' || el.dataset.listType === 'number'
          ? el.dataset.listType
          : 'none';
      blocks.push(readBlockProps(el, lt));
    } else {
      collectRuns(el, baseStyle, looseRuns);
    }
  }
  flushLooseRuns();

  return normalizeWordBlocks(blocks, defaults);
}

export function populateRootFromWordBlocks(
  rootEl: HTMLElement,
  blocks: WordParagraphBlock[],
  defaults: WordStyleDefaults
): void {
  const safeBlocks = normalizeWordBlocks(blocks, defaults);
  const doc = rootEl.ownerDocument;
  const fragments: Node[] = [];

  const buildParagraphDom = (block: WordParagraphBlock, tag: 'p' | 'li'): HTMLElement => {
    const el = doc.createElement(tag);
    el.dataset.blockId = block.id;
    el.dataset.indent = String(block.indent || 0);
    if (block.listType !== 'none') {
      el.dataset.listType = block.listType;
    }
    el.style.textAlign = block.align;
    el.style.lineHeight = String(block.lineHeight || DEFAULT_WORD_LINE_HEIGHT);
    el.style.margin = '0 0 6px 0';
    if (tag === 'li') {
      el.style.listStylePosition =
        block.align === 'center' || block.align === 'right' ? 'inside' : 'outside';
    }
    if (block.indent > 0 && tag === 'p') {
      el.style.marginLeft = `${block.indent * 28}px`;
    }

    const nonEmptyRuns = block.runs.filter((r) => r.text.length > 0);
    if (nonEmptyRuns.length === 0) {
      const firstRun = block.runs[0];
      const span = doc.createElement('span');
      const fid = firstRun?.fontFamily || defaults.fontFamily;
      span.dataset.fontId = fid;
      span.style.fontFamily = getKhmerFontCss(fid);
      span.style.fontSize = `${clampFontSize(firstRun?.fontSize ?? defaults.fontSize)}px`;
      span.style.color = firstRun?.color || defaults.color;
      if (firstRun?.bold) span.style.fontWeight = '700';
      if (firstRun?.italic) span.style.fontStyle = 'italic';
      if (firstRun?.underline) span.style.textDecoration = 'underline';
      span.appendChild(doc.createElement('br'));
      el.appendChild(span);
      return el;
    }

    for (const run of nonEmptyRuns) {
      const span = doc.createElement('span');
      const fid = run.fontFamily || defaults.fontFamily;
      span.dataset.fontId = fid;
      span.style.fontFamily = getKhmerFontCss(fid);
      span.style.fontSize = `${clampFontSize(run.fontSize ?? defaults.fontSize)}px`;
      span.style.color = run.color || defaults.color;
      if (run.bold) span.style.fontWeight = '700';
      if (run.italic) span.style.fontStyle = 'italic';
      if (run.underline) span.style.textDecoration = 'underline';
      span.textContent = run.text;
      el.appendChild(span);
    }
    return el;
  };

  let idx = 0;
  while (idx < safeBlocks.length) {
    const blk = safeBlocks[idx];
    if (blk.listType === 'bullet' || blk.listType === 'number') {
      const listTag = blk.listType === 'number' ? 'ol' : 'ul';
      const listEl = doc.createElement(listTag);
      listEl.style.margin = '0 0 6px 0';
      listEl.style.paddingLeft = `${26 + blk.indent * 24}px`;
      listEl.style.listStyleType = blk.listType === 'number' ? 'decimal' : 'disc';
      while (idx < safeBlocks.length && safeBlocks[idx].listType === blk.listType) {
        listEl.appendChild(buildParagraphDom(safeBlocks[idx], 'li'));
        idx += 1;
      }
      fragments.push(listEl);
    } else {
      fragments.push(buildParagraphDom(blk, 'p'));
      idx += 1;
    }
  }

  rootEl.replaceChildren(...fragments);
}

interface PositionedSegment {
  text: string;
  fontCss: string;
  fontStr: string;
  fontSize: number;
  color: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  width: number;
}

function segmentWordsAndGraphemes(text: string): string[] {
  const parts: string[] = [];
  const tokens = text.split(/(\s+)/);
  for (const tok of tokens) {
    if (!tok) continue;
    parts.push(tok);
  }
  return parts;
}

function splitTokenToFitWidth(
  token: string,
  maxWidth: number,
  measure: (s: string) => number
): string[] {
  if (measure(token) <= maxWidth) return [token];
  const graphemes =
    typeof Intl !== 'undefined' && 'Segmenter' in Intl
      ? Array.from(new Intl.Segmenter('km', { granularity: 'grapheme' }).segment(token), (s) => s.segment)
      : Array.from(token);
  const out: string[] = [];
  let cur = '';
  for (const g of graphemes) {
    if (cur && measure(cur + g) > maxWidth) {
      out.push(cur);
      cur = g;
    } else {
      cur += g;
    }
  }
  if (cur) out.push(cur);
  return out;
}

export function drawWordBlocksOnCtx(
  ctx: CanvasRenderingContext2D,
  blocks: WordParagraphBlock[],
  opts: {
    paperStyle: PaperStyle;
    width: number;
    height: number;
    defaults?: WordStyleDefaults;
  }
): void {
  if (!wordBlocksHaveContent(blocks)) return;
  const insets = getWordPageInsets(opts.paperStyle, opts.width);
  const baseDefaults: WordStyleDefaults = opts.defaults ?? {
    fontFamily: 'khmer-battambang',
    fontSize: 16,
    color: '#0f172a',
  };

  ctx.save();
  ctx.beginPath();
  ctx.rect(insets.left, insets.top, opts.width - insets.left - insets.right, opts.height - insets.top - insets.bottom);
  ctx.clip();

  let cursorY = insets.top;
  let listCounter = 0;

  for (const block of blocks) {
    if (block.listType === 'number') {
      listCounter += 1;
    } else {
      listCounter = 0;
    }

    const indentPx = (block.indent || 0) * 28;
    const listPrefix =
      block.listType === 'bullet'
        ? '• '
        : block.listType === 'number'
          ? `${listCounter}. `
          : '';
    const prefixPad = block.listType !== 'none' ? 24 : 0;
    const blockLeft = insets.left + indentPx + prefixPad;
    const blockMaxW = Math.max(80, opts.width - insets.right - blockLeft);

    // Build visual lines from runs
    const visualLines: { segs: PositionedSegment[]; totalW: number; maxFontSize: number }[] = [];
    let curLineSegs: PositionedSegment[] = [];
    let curLineW = 0;
    let curLineMaxFont = block.runs[0]?.fontSize ?? baseDefaults.fontSize;

    const pushLine = () => {
      visualLines.push({
        segs: curLineSegs,
        totalW: curLineW,
        maxFontSize: curLineMaxFont,
      });
      curLineSegs = [];
      curLineW = 0;
      curLineMaxFont = block.runs[0]?.fontSize ?? baseDefaults.fontSize;
    };

    for (const run of block.runs) {
      const fSize = clampFontSize(run.fontSize ?? baseDefaults.fontSize);
      const fCss = getKhmerFontCss(run.fontFamily || baseDefaults.fontFamily);
      const fontStr = `${run.italic ? 'italic ' : ''}${run.bold ? 'bold ' : ''}${fSize}px ${fCss}`;
      ctx.font = fontStr;

      const pieces = segmentWordsAndGraphemes(run.text);
      for (const piece of pieces) {
        const subChunks = splitTokenToFitWidth(piece, blockMaxW, (s) => ctx.measureText(s).width);
        for (const chunk of subChunks) {
          ctx.font = fontStr;
          const w = ctx.measureText(chunk).width;
          const isWhitespaceOnly = /^\s+$/.test(chunk);
          if (curLineSegs.length > 0 && !isWhitespaceOnly && curLineW + w > blockMaxW) {
            pushLine();
          }
          if (curLineSegs.length === 0 && isWhitespaceOnly) {
            continue;
          }
          curLineSegs.push({
            text: chunk,
            fontCss: fCss,
            fontStr,
            fontSize: fSize,
            color: run.color || baseDefaults.color,
            bold: Boolean(run.bold),
            italic: Boolean(run.italic),
            underline: Boolean(run.underline),
            width: w,
          });
          curLineW += w;
          curLineMaxFont = Math.max(curLineMaxFont, fSize);
        }
      }
    }
    pushLine();

    const lhMult = block.lineHeight || DEFAULT_WORD_LINE_HEIGHT;

    visualLines.forEach((line, lineIdx) => {
      const linePx = Math.round(line.maxFontSize * lhMult);
      if (cursorY + linePx > opts.height - insets.bottom) return;

      if (lineIdx === 0 && listPrefix) {
        const firstSeg = line.segs[0];
        const pFontSize = firstSeg?.fontSize ?? clampFontSize(baseDefaults.fontSize);
        const pFontCss = firstSeg?.fontCss ?? getKhmerFontCss(baseDefaults.fontFamily);
        ctx.font = `bold ${pFontSize}px ${pFontCss}`;
        ctx.fillStyle = firstSeg?.color || baseDefaults.color;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(listPrefix, insets.left + indentPx + 2, cursorY);
      }

      let x = blockLeft;
      if (block.align === 'center') {
        x = blockLeft + Math.max(0, (blockMaxW - line.totalW) / 2);
      } else if (block.align === 'right') {
        x = blockLeft + Math.max(0, blockMaxW - line.totalW);
      }

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';

      const isJustify =
        block.align === 'justify' &&
        lineIdx < visualLines.length - 1 &&
        line.segs.length > 1;
      const spaceCount = isJustify
        ? line.segs.filter((s) => /^\s+$/.test(s.text)).length
        : 0;
      const extraPerSpace =
        isJustify && spaceCount > 0
          ? Math.max(0, (blockMaxW - line.totalW) / spaceCount)
          : 0;

      for (const seg of line.segs) {
        ctx.font = seg.fontStr;
        ctx.fillStyle = seg.color;
        const yOffset = Math.max(0, (line.maxFontSize - seg.fontSize) * 0.85);
        ctx.fillText(seg.text, x, cursorY + yOffset);
        if (seg.underline && seg.text.trim().length > 0) {
          ctx.beginPath();
          ctx.strokeStyle = seg.color;
          ctx.lineWidth = Math.max(1, seg.fontSize / 16);
          const uy = cursorY + yOffset + seg.fontSize + 2;
          ctx.moveTo(x, uy);
          ctx.lineTo(x + seg.width, uy);
          ctx.stroke();
        }
        x += seg.width + (/^\s+$/.test(seg.text) ? extraPerSpace : 0);
      }

      cursorY += linePx;
    });

    cursorY += 6;
  }

  ctx.restore();
}

function getWordDocxFontName(fontId?: KhmerFontId): string {
  const found = KHMER_FONT_OPTIONS.find((f) => f.id === fontId);
  return found ? found.label : 'Khmer OS Battambang';
}

export function buildDocxParagraphsFromWordBlocks(
  blocks: WordParagraphBlock[],
  defaults: WordStyleDefaults = {
    fontFamily: 'khmer-battambang',
    fontSize: 16,
    color: '#0f172a',
  }
): Paragraph[] {
  const safeBlocks = normalizeWordBlocks(blocks, defaults);
  let numCounter = 0;

  return safeBlocks.map((block) => {
    if (block.listType === 'number') numCounter += 1;
    else numCounter = 0;

    const alignment =
      block.align === 'center'
        ? AlignmentType.CENTER
        : block.align === 'right'
          ? AlignmentType.RIGHT
          : block.align === 'justify'
            ? AlignmentType.JUSTIFIED
            : AlignmentType.LEFT;

    const runs: TextRun[] = [];
    if (block.listType === 'bullet') {
      runs.push(
        new TextRun({
          text: '•  ',
          bold: true,
          font: getWordDocxFontName(block.runs[0]?.fontFamily || defaults.fontFamily),
          size: Math.round(clampFontSize(block.runs[0]?.fontSize ?? defaults.fontSize) * 1.5),
        })
      );
    } else if (block.listType === 'number') {
      runs.push(
        new TextRun({
          text: `${numCounter}. `,
          bold: true,
          font: getWordDocxFontName(block.runs[0]?.fontFamily || defaults.fontFamily),
          size: Math.round(clampFontSize(block.runs[0]?.fontSize ?? defaults.fontSize) * 1.5),
        })
      );
    }

    for (const r of block.runs) {
      const hex = (r.color || defaults.color).replace('#', '');
      runs.push(
        new TextRun({
          text: r.text,
          font: getWordDocxFontName(r.fontFamily || defaults.fontFamily),
          // Convert CSS px (~0.75pt) to Word half-points
          size: Math.round(clampFontSize(r.fontSize ?? defaults.fontSize) * 1.5),
          color: /^[0-9a-f]{6}$/i.test(hex) ? hex : '0F172A',
          bold: Boolean(r.bold),
          italics: Boolean(r.italic),
          underline: r.underline ? { type: UnderlineType.SINGLE } : undefined,
        })
      );
    }

    return new Paragraph({
      alignment,
      indent:
        block.indent > 0 || block.listType !== 'none'
          ? { left: (block.indent || 0) * 360 + (block.listType !== 'none' ? 320 : 0) }
          : undefined,
      spacing: {
        line: Math.round((block.lineHeight || DEFAULT_WORD_LINE_HEIGHT) * 240),
        after: 120,
      },
      children: runs,
    });
  });
}
