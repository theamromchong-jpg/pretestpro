import { jsPDF } from 'jspdf';
import type { Category, Question } from '../types/exam';
import { wrapCanvasTextLines } from './paperElements';

function shuffleItems<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export type PdfLayoutMode = 'book' | 'exam-paper';
export type PdfHeaderMode = 'cover-only' | 'exam-header-only' | 'both' | 'none';
export type PdfCoverTheme =
  | 'royal-navy'
  | 'emerald-scholar'
  | 'khmer-amber'
  | 'classic-slate';
export type PdfQuestionTypeFilter = 'all' | 'mcq' | 'essay';
export type PdfAttemptStatusFilter = 'all' | 'attempted' | 'unattempted';
export type PdfAnswerMode = 'inline' | 'end-key' | 'questions-only';
export type PdfPaperRuling = 'paper-exam' | 'paper-lined' | 'paper-blank';
export type PdfSelectionMode = 'filter' | 'manual';

export interface PdfBookExportConfig {
  layoutMode: PdfLayoutMode;
  headerMode: PdfHeaderMode;
  coverTheme: PdfCoverTheme;

  // Book & Exam Paper Metadata
  organizationName: string;
  bookTitle: string;
  subtitle: string;
  examTitle: string;
  studentName: string;
  dateLabel: string;
  schoolName: string;
  gradeLevel: string;
  subject: string;
  examSession: string;
  roomNumber: string;
  seatNumber: string;
  birthDate: string;
  paperCode: string;
  durationLabel: string;

  // Filtering
  questionType: PdfQuestionTypeFilter;
  attemptStatus: PdfAttemptStatusFilter;
  subjectFilter: string;
  gradeFilter: string;
  categoryFilter: string;
  lessonFilter: string;
  selectionMode: PdfSelectionMode;
  selectedIds: string[];
  maxCount: number; // 0 = all matching
  shuffleQuestions: boolean;
  shuffleOptions: boolean;

  // Answer & Formatting options
  answerMode: PdfAnswerMode;
  includeExplanationInKey: boolean;
  essayAnswerLines: number;
  paperRuling: PdfPaperRuling;
}

export const A4_LOGICAL_WIDTH = 794;
export const A4_LOGICAL_HEIGHT = 1123;
export const PDF_MARGIN_X = 44;
export const PDF_MARGIN_TOP = 40;
export const PDF_MARGIN_BOTTOM = 48;
export const PDF_CONTENT_WIDTH = A4_LOGICAL_WIDTH - PDF_MARGIN_X * 2;
export const MOEYS_HEADER_HEIGHT = 276;

const KHMER_OPTION_LABELS = ['ក', 'ខ', 'គ', 'ឃ', 'ង', 'ច'];

const KHMER_DIGITS = ['០', '១', '២', '៣', '៤', '៥', '៦', '៧', '៨', '៩'];

export function toKhmerDigits(num: number): string {
  return String(Math.max(0, Math.floor(num)))
    .split('')
    .map((ch) => KHMER_DIGITS[Number(ch)] ?? ch)
    .join('');
}

export function createDefaultPdfBookConfig(): PdfBookExportConfig {
  const today = new Date();
  const formattedDate = `${String(today.getDate()).padStart(2, '0')}/${String(
    today.getMonth() + 1
  ).padStart(2, '0')}/${today.getFullYear()}`;

  return {
    layoutMode: 'exam-paper',
    headerMode: 'both',
    coverTheme: 'royal-navy',

    organizationName: 'ក្រសួងអប់រំ យុវជន និងកីឡា',
    bookTitle: 'សៀវភៅកម្រងសំណួរ & វិញ្ញាសាត្រៀមប្រឡង',
    subtitle: 'ឯកសារហ្វឹកហាត់សំណួរពហុជ្រើសរើស និងសំណួរសរសេរ',
    examTitle: 'វិញ្ញាសាប្រឡងសាកល្បង',
    studentName: '',
    dateLabel: formattedDate,
    schoolName: '',
    gradeLevel: 'ថ្នាក់ទី ១២',
    subject: 'គ្រប់មុខវិជ្ជា',
    examSession: '',
    roomNumber: '',
    seatNumber: '',
    birthDate: '',
    paperCode: 'វិញ្ញាសាទី ១',
    durationLabel: '៩០ នាទី',

    questionType: 'all',
    attemptStatus: 'all',
    subjectFilter: 'all',
    gradeFilter: 'all',
    categoryFilter: 'all',
    lessonFilter: 'all',
    selectionMode: 'filter',
    selectedIds: [],
    maxCount: 0,
    shuffleQuestions: false,
    shuffleOptions: false,

    answerMode: 'end-key',
    includeExplanationInKey: true,
    essayAnswerLines: 6,
    paperRuling: 'paper-exam',
  };
}

export function hasQuestionBeenAttempted(question: Question): boolean {
  return (question.attempts ?? 0) > 0 || question.status !== 'unlearned';
}

export function filterPdfBookQuestions(
  questions: Question[],
  config: Pick<
    PdfBookExportConfig,
    | 'questionType'
    | 'attemptStatus'
    | 'subjectFilter'
    | 'gradeFilter'
    | 'categoryFilter'
    | 'lessonFilter'
    | 'selectionMode'
    | 'selectedIds'
    | 'maxCount'
    | 'shuffleQuestions'
    | 'shuffleOptions'
  >
): Question[] {
  let list: Question[];

  if (config.selectionMode === 'manual') {
    const selectedSet = new Set(config.selectedIds);
    const byId = new Map(questions.map((q) => [q.id, q]));
    list = config.selectedIds
      .map((id) => byId.get(id))
      .filter((q): q is Question => Boolean(q && selectedSet.has(q.id)));
  } else {
    list = questions.filter((q) => {
      if (config.questionType !== 'all' && q.type !== config.questionType) {
        return false;
      }
      if (config.attemptStatus === 'attempted' && !hasQuestionBeenAttempted(q)) {
        return false;
      }
      if (config.attemptStatus === 'unattempted' && hasQuestionBeenAttempted(q)) {
        return false;
      }
      if (config.subjectFilter !== 'all' && q.subject !== config.subjectFilter) {
        return false;
      }
      if (
        config.gradeFilter !== 'all' &&
        (q.gradeLevel || '').trim() !== config.gradeFilter
      ) {
        return false;
      }
      if (config.categoryFilter !== 'all' && q.categoryId !== config.categoryFilter) {
        return false;
      }
      if (
        config.lessonFilter !== 'all' &&
        (q.lesson || '').trim() !== config.lessonFilter
      ) {
        return false;
      }
      return true;
    });

    if (config.shuffleQuestions) {
      list = shuffleItems(list);
    }

    if (config.maxCount > 0 && list.length > config.maxCount) {
      list = list.slice(0, config.maxCount);
    }
  }

  if (config.shuffleOptions) {
    return list.map((q) => {
      if (q.type !== 'mcq' || q.options.length <= 1) return q;
      const indexed = q.options.map((opt, idx) => ({
        opt,
        isCorrect: idx === q.correctIndex,
      }));
      const shuffled = shuffleItems(indexed);
      return {
        ...q,
        options: shuffled.map((item) => item.opt),
        correctIndex: Math.max(
          0,
          shuffled.findIndex((item) => item.isCorrect)
        ),
      };
    });
  }

  return list;
}

export interface PdfRenderedQuestionBlock {
  kind: 'question';
  question: Question;
  number: number;
  categoryName: string;
  questionLines: string[];
  optionRows: {
    label: string;
    lines: string[];
    isCorrect: boolean;
  }[];
  inlineAnswerLines: string[];
  essayBlankLines: number;
  height: number;
}

export interface PdfRenderedAnswerKeyBlock {
  kind: 'answer-key';
  question: Question;
  number: number;
  headerText: string;
  answerLines: string[];
  explanationLines: string[];
  height: number;
}

export type PdfPageKind = 'cover' | 'questions' | 'answer-key';

export interface PdfQuestionPagePlan {
  kind: 'questions';
  pageNumber: number;
  includeExamHeader: boolean;
  blocks: PdfRenderedQuestionBlock[];
}

export interface PdfAnswerKeyPagePlan {
  kind: 'answer-key';
  pageNumber: number;
  isFirstKeyPage: boolean;
  blocks: PdfRenderedAnswerKeyBlock[];
}

export interface PdfCoverPagePlan {
  kind: 'cover';
  pageNumber: number;
}

export type PdfPagePlan = PdfCoverPagePlan | PdfQuestionPagePlan | PdfAnswerKeyPagePlan;

export interface PdfBookDocumentPlan {
  pages: PdfPagePlan[];
  totalQuestions: number;
  mcqCount: number;
  essayCount: number;
}

export type TextMeasureFn = (text: string, fontSpec: string) => number;

const FONT_BODY_BOLD = 'bold 14px "Kantumruy Pro", "Khmer OS Battambang", sans-serif';
const FONT_OPTION = '13px "Kantumruy Pro", "Khmer OS Battambang", sans-serif';
const FONT_INLINE_ANS = '12.5px "Kantumruy Pro", "Khmer OS Battambang", sans-serif';

function defaultMeasureText(text: string, fontSpec: string): number {
  const isBold = fontSpec.includes('bold');
  const pxMatch = fontSpec.match(/(\d+(?:\.\d+)?)px/);
  const size = pxMatch ? Number(pxMatch[1]) : 14;
  return text.length * size * (isBold ? 0.58 : 0.53);
}

export function buildPdfFilename(
  config: Pick<PdfBookExportConfig, 'layoutMode' | 'subject' | 'answerMode'>,
  nowMs: number = Date.now()
): string {
  const modeTag = config.layoutMode === 'book' ? 'Book' : 'ExamPaper';
  const ansTag =
    config.answerMode === 'inline'
      ? 'WithAnswers'
      : config.answerMode === 'end-key'
        ? 'WithAnswerKey'
        : 'QuestionsOnly';
  const cleanSubject = (config.subject || 'All')
    .replace(/[^\p{L}\p{N}_-]+/gu, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  const stamp = new Date(nowMs).toISOString().slice(0, 10);
  return `SmartExam_${modeTag}_${cleanSubject || 'Study'}_${ansTag}_${stamp}.pdf`;
}

export function paginatePdfBookDocument(params: {
  questions: Question[];
  categories: Category[];
  config: PdfBookExportConfig;
  measureText?: TextMeasureFn;
}): PdfBookDocumentPlan {
  const {
    questions,
    categories,
    config,
    measureText = defaultMeasureText,
  } = params;

  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));
  const pages: PdfPagePlan[] = [];

  const includeCover =
    config.headerMode === 'cover-only' || config.headerMode === 'both';
  const includeExamHeader =
    config.headerMode === 'exam-header-only' || config.headerMode === 'both';

  let pageNumber = 1;
  if (includeCover) {
    pages.push({ kind: 'cover', pageNumber });
    pageNumber += 1;
  }

  const maxQuestionPageBottom = A4_LOGICAL_HEIGHT - PDF_MARGIN_BOTTOM;
  const maxTextW = PDF_CONTENT_WIDTH - 24;
  const optionTextW = PDF_CONTENT_WIDTH - 58;
  const essayLinePitch = 28;
  const showInlineAnswers = config.answerMode === 'inline';

  const questionBlocks: PdfRenderedQuestionBlock[] = questions.map((q, idx) => {
    const qNumber = idx + 1;
    const categoryName = categoryMap.get(q.categoryId) || '';
    const typeTag = q.type === 'essay' ? ' (សំណួរសរសេរ)' : '';
    const promptPrefix = `${qNumber}. `;
    const questionLines = wrapCanvasTextLines(
      (candidate) => measureText(candidate, FONT_BODY_BOLD),
      `${promptPrefix}${q.question}${typeTag}`,
      maxTextW
    );

    const optionRows =
      q.type === 'mcq'
        ? q.options.map((opt, optIdx) => {
            const label = KHMER_OPTION_LABELS[optIdx] || String(optIdx + 1);
            const lines = wrapCanvasTextLines(
              (candidate) => measureText(candidate, FONT_OPTION),
              opt || '—',
              optionTextW
            );
            return {
              label,
              lines: lines.length > 0 ? lines : ['—'],
              isCorrect: optIdx === q.correctIndex,
            };
          })
        : [];

    let inlineAnswerLines: string[] = [];
    if (showInlineAnswers) {
      if (q.type === 'mcq') {
        const rightLabel =
          KHMER_OPTION_LABELS[q.correctIndex] || String(q.correctIndex + 1);
        const rightOpt = q.options[q.correctIndex] || '';
        const ansHeader = `✓ ចម្លើយត្រឹមត្រូវ៖ ${rightLabel}. ${rightOpt}`;
        const combined = q.explanation?.trim()
          ? `${ansHeader}\nពន្យល់៖ ${q.explanation.trim()}`
          : ansHeader;
        inlineAnswerLines = wrapCanvasTextLines(
          (candidate) => measureText(candidate, FONT_INLINE_ANS),
          combined,
          maxTextW - 14
        );
      } else {
        const ansText = q.explanation?.trim()
          ? `✓ ចម្លើយគំរូ / ដំណោះស្រាយ៖\n${q.explanation.trim()}`
          : '✓ ចម្លើយគំរូ៖ (មិនទាន់មានកំណត់ត្រាចម្លើយគំរូ)';
        inlineAnswerLines = wrapCanvasTextLines(
          (candidate) => measureText(candidate, FONT_INLINE_ANS),
          ansText,
          maxTextW - 14
        );
      }
    }

    const essayBlankLines =
      q.type === 'essay' && !showInlineAnswers
        ? Math.max(2, Math.min(14, Math.round(config.essayAnswerLines || 6)))
        : 0;

    // Height calculation
    const metaHeaderH = 18;
    const promptH = Math.max(1, questionLines.length) * 21;
    const optionsH =
      optionRows.length > 0
        ? 6 +
          optionRows.reduce((sum, row) => sum + Math.max(1, row.lines.length) * 19 + 4, 0)
        : 0;
    const blankLinesH =
      essayBlankLines > 0 ? 8 + essayBlankLines * essayLinePitch + 6 : 0;
    const inlineAnsH =
      inlineAnswerLines.length > 0
        ? 10 + inlineAnswerLines.length * 18 + 14
        : 0;
    const totalH = metaHeaderH + promptH + optionsH + blankLinesH + inlineAnsH + 16;

    return {
      kind: 'question',
      question: q,
      number: qNumber,
      categoryName,
      questionLines: questionLines.length > 0 ? questionLines : [`${qNumber}.`],
      optionRows,
      inlineAnswerLines,
      essayBlankLines,
      height: totalH,
    };
  });

  // Paginate question blocks
  let firstQuestionPage = true;
  let currentY =
    PDF_MARGIN_TOP + (includeExamHeader ? MOEYS_HEADER_HEIGHT + 14 : 36);
  let currentBlocks: PdfRenderedQuestionBlock[] = [];

  for (const block of questionBlocks) {
    const pageTopY =
      firstQuestionPage && includeExamHeader
        ? PDF_MARGIN_TOP + MOEYS_HEADER_HEIGHT + 14
        : PDF_MARGIN_TOP + 36;
    const usableH = maxQuestionPageBottom - pageTopY;

    if (currentBlocks.length > 0 && currentY + block.height > maxQuestionPageBottom) {
      pages.push({
        kind: 'questions',
        pageNumber,
        includeExamHeader: firstQuestionPage && includeExamHeader,
        blocks: currentBlocks,
      });
      pageNumber += 1;
      firstQuestionPage = false;
      currentBlocks = [];
      currentY = PDF_MARGIN_TOP + 36;
    }

    // Safety for very tall single block
    if (block.height > usableH && currentBlocks.length > 0) {
      pages.push({
        kind: 'questions',
        pageNumber,
        includeExamHeader: firstQuestionPage && includeExamHeader,
        blocks: currentBlocks,
      });
      pageNumber += 1;
      firstQuestionPage = false;
      currentBlocks = [];
      currentY = PDF_MARGIN_TOP + 36;
    }

    currentBlocks.push(block);
    currentY += block.height;
  }

  // Always emit at least one question page if header/exam sheet was requested or no cover exists
  if (currentBlocks.length > 0 || !includeCover || includeExamHeader) {
    pages.push({
      kind: 'questions',
      pageNumber,
      includeExamHeader: firstQuestionPage && includeExamHeader,
      blocks: currentBlocks,
    });
    pageNumber += 1;
  }

  // Final Answer Key pages when answerMode === 'end-key'
  if (config.answerMode === 'end-key' && questions.length > 0) {
    const keyBlocks: PdfRenderedAnswerKeyBlock[] = questions.map((q, idx) => {
      const qNumber = idx + 1;
      const subjPart = q.subject ? ` · ${q.subject}` : '';
      const typePart = q.type === 'essay' ? ' (សំណួរសរសេរ)' : ' (ពហុជ្រើសរើស)';
      const headerText = `សំណួរទី ${qNumber}${typePart}${subjPart}`;

      let answerText = '';
      if (q.type === 'mcq') {
        const rightLabel =
          KHMER_OPTION_LABELS[q.correctIndex] || String(q.correctIndex + 1);
        const rightOpt = q.options[q.correctIndex] || '';
        answerText = `ចម្លើយត្រឹមត្រូវ៖ ${rightLabel}. ${rightOpt}`;
      } else {
        answerText = q.explanation?.trim()
          ? `ចម្លើយគំរូ៖ ${q.explanation.trim()}`
          : 'ចម្លើយគំរូ៖ (ផ្ទៀងផ្ទាត់តាមអត្រាកំណែគ្រូបង្រៀន)';
      }

      const answerLines = wrapCanvasTextLines(
        (candidate) => measureText(candidate, FONT_BODY_BOLD),
        answerText,
        PDF_CONTENT_WIDTH - 28
      );

      let explanationLines: string[] = [];
      if (q.type === 'mcq' && config.includeExplanationInKey && q.explanation?.trim()) {
        explanationLines = wrapCanvasTextLines(
          (candidate) => measureText(candidate, FONT_INLINE_ANS),
          `ពន្យល់បន្ថែម៖ ${q.explanation.trim()}`,
          PDF_CONTENT_WIDTH - 28
        );
      }

      const height =
        24 +
        Math.max(1, answerLines.length) * 19 +
        (explanationLines.length > 0 ? 4 + explanationLines.length * 18 : 0) +
        14;

      return {
        kind: 'answer-key',
        question: q,
        number: qNumber,
        headerText,
        answerLines,
        explanationLines,
        height,
      };
    });

    let isFirstKeyPage = true;
    let keyY = PDF_MARGIN_TOP + 82;
    let currentKeyBlocks: PdfRenderedAnswerKeyBlock[] = [];

    for (const block of keyBlocks) {
      if (currentKeyBlocks.length > 0 && keyY + block.height > maxQuestionPageBottom) {
        pages.push({
          kind: 'answer-key',
          pageNumber,
          isFirstKeyPage,
          blocks: currentKeyBlocks,
        });
        pageNumber += 1;
        isFirstKeyPage = false;
        currentKeyBlocks = [];
        keyY = PDF_MARGIN_TOP + 46;
      }
      currentKeyBlocks.push(block);
      keyY += block.height;
    }

    if (currentKeyBlocks.length > 0) {
      pages.push({
        kind: 'answer-key',
        pageNumber,
        isFirstKeyPage,
        blocks: currentKeyBlocks,
      });
    }
  }

  return {
    pages,
    totalQuestions: questions.length,
    mcqCount: questions.filter((q) => q.type === 'mcq').length,
    essayCount: questions.filter((q) => q.type === 'essay').length,
  };
}

interface CoverPalette {
  primary: string;
  secondary: string;
  accent: string;
  tint: string;
  border: string;
}

const COVER_PALETTES: Record<PdfCoverTheme, CoverPalette> = {
  'royal-navy': {
    primary: '#1e3a8a',
    secondary: '#1d4ed8',
    accent: '#d97706',
    tint: '#eff6ff',
    border: '#bfdbfe',
  },
  'emerald-scholar': {
    primary: '#065f46',
    secondary: '#059669',
    accent: '#b45309',
    tint: '#ecfdf5',
    border: '#a7f3d0',
  },
  'khmer-amber': {
    primary: '#78350f',
    secondary: '#b45309',
    accent: '#1e3a8a',
    tint: '#fffbeb',
    border: '#fde68a',
  },
  'classic-slate': {
    primary: '#0f172a',
    secondary: '#334155',
    accent: '#2563eb',
    tint: '#f8fafc',
    border: '#cbd5e1',
  },
};

function drawDottedOrFilledField(
  ctx: CanvasRenderingContext2D,
  label: string,
  value: string,
  x: number,
  y: number,
  endX: number,
  fontLabel: string,
  fontValue: string
): void {
  ctx.save();
  ctx.font = fontLabel;
  ctx.fillStyle = '#0f172a';
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y);

  const labelW = ctx.measureText(label).width;
  const lineStart = x + labelW + 4;
  const safeEndX = Math.max(lineStart + 24, endX);

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(lineStart, y + 3);
  ctx.lineTo(safeEndX, y + 3);
  ctx.stroke();

  if (value.trim()) {
    ctx.font = fontValue;
    ctx.fillStyle = '#0f172a';
    ctx.save();
    ctx.beginPath();
    ctx.rect(lineStart, y - 16, safeEndX - lineStart, 20);
    ctx.clip();
    ctx.fillText(value.trim(), lineStart + 6, y - 1);
    ctx.restore();
  }
  ctx.restore();
}

function drawSecretBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number
): void {
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, width, height);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(x, y, width, height);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 13.5px "Kantumruy Pro", "Khmer OS Battambang", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('អក្សរសម្ងាត់', x + width / 2, y + height / 2 + 1);
  ctx.restore();
}

function drawMoeysOfficialHeader(
  ctx: CanvasRenderingContext2D,
  config: PdfBookExportConfig
): number {
  const x = PDF_MARGIN_X;
  const y = PDF_MARGIN_TOP;
  const rightX = A4_LOGICAL_WIDTH - PDF_MARGIN_X;
  const secretBoxW = 148;
  const secretBoxH = 38;
  const secretBoxX = rightX - secretBoxW;

  const fontMoul = 'bold 15px "Moul", "Khmer OS Muol Light", "Kantumruy Pro", serif';
  const fontSubBold = 'bold 13.5px "Kantumruy Pro", "Khmer OS Battambang", sans-serif';
  const fontBody = '12.5px "Kantumruy Pro", "Khmer OS Battambang", sans-serif';
  const fontValue = 'bold 12.5px "Kantumruy Pro", "Khmer OS Battambang", sans-serif';

  ctx.save();
  ctx.fillStyle = '#0f172a';
  ctx.textBaseline = 'alphabetic';

  // Top-left Ministry / Org & Top-right Room + Seat
  ctx.font = fontMoul;
  ctx.textAlign = 'left';
  ctx.fillText(
    config.organizationName.trim() || 'ក្រសួងអប់រំ យុវជន និងកីឡា',
    x,
    y + 18
  );

  drawDottedOrFilledField(
    ctx,
    'លេខបន្ទប់:',
    config.roomNumber,
    rightX - 156,
    y + 16,
    rightX,
    fontBody,
    fontValue
  );
  drawDottedOrFilledField(
    ctx,
    'លេខតុ:',
    config.seatNumber,
    rightX - 156,
    y + 38,
    rightX,
    fontBody,
    fontValue
  );

  // Line 2: Exam Title
  ctx.font = fontSubBold;
  ctx.textAlign = 'left';
  ctx.fillText(
    config.examTitle.trim() || 'ប្រឡងសញ្ញាបត្រមធ្យមសិក្សាទុតិយភូមិ',
    x,
    y + 42
  );

  // Line 3: Exam session + Exam center / School
  const midSessionX = x + 224;
  drawDottedOrFilledField(
    ctx,
    'សម័យប្រឡង:',
    config.examSession || config.dateLabel,
    x,
    y + 66,
    midSessionX - 10,
    fontBody,
    fontValue
  );
  drawDottedOrFilledField(
    ctx,
    'មណ្ឌលប្រឡង / សាលា:',
    config.schoolName,
    midSessionX,
    y + 66,
    rightX,
    fontBody,
    fontValue
  );

  // Candidate & Invigilator Block + Secret Box 1
  const invigEndX = x + 130;
  const candX = invigEndX + 14;
  const candEndX = secretBoxX - 16;

  ctx.font = fontSubBold;
  ctx.fillStyle = '#0f172a';
  ctx.fillText('ហត្ថលេខាអនុរក្ស', x, y + 92);

  ctx.font = fontBody;
  ctx.fillText('-  ..................', x + 4, y + 116);
  ctx.fillText('-  ..................', x + 4, y + 140);

  drawDottedOrFilledField(
    ctx,
    'នាមត្រកូល និងនាមខ្លួន:',
    config.studentName,
    candX,
    y + 92,
    candEndX,
    fontBody,
    fontValue
  );
  drawDottedOrFilledField(
    ctx,
    'ថ្ងៃខែឆ្នាំកំណើត:',
    config.birthDate,
    candX,
    y + 116,
    candEndX,
    fontBody,
    fontValue
  );

  const halfCandX = candX + (candEndX - candX) * 0.54;
  drawDottedOrFilledField(
    ctx,
    'ហត្ថលេខា:',
    '',
    candX,
    y + 140,
    halfCandX - 8,
    fontBody,
    fontValue
  );
  drawDottedOrFilledField(
    ctx,
    'ថ្នាក់:',
    config.gradeLevel,
    halfCandX,
    y + 140,
    candEndX,
    fontBody,
    fontValue
  );

  drawSecretBox(ctx, secretBoxX, y + 96, secretBoxW, secretBoxH);

  // Warning Note
  ctx.font = '11.5px "Kantumruy Pro", "Khmer OS Battambang", sans-serif';
  ctx.fillStyle = '#1e293b';
  ctx.textAlign = 'left';
  ctx.fillText(
    '• បេក្ខជនមិនត្រូវធ្វើសញ្ញាសម្គាល់អ្វីមួយនៅលើសន្លឹកប្រឡងឡើយ។ សន្លឹកប្រឡងណា ដែលមានសញ្ញាសម្គាល់នឹងត្រូវបានពិន្ទុសូន្យ។',
    x,
    y + 166
  );

  // Dashed Scissors Tear-Off Line
  const cutY = y + 186;
  ctx.font = 'bold 14px sans-serif';
  ctx.fillStyle = '#0f172a';
  ctx.fillText('✂', x, cutY + 4);

  ctx.save();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(x + 18, cutY);
  ctx.lineTo(rightX, cutY);
  ctx.stroke();
  ctx.restore();

  // Lower Tear-Off Stub: វិញ្ញាសា + មុខវិជ្ជា + កាលបរិច្ឆេទ + Secret Box 2
  const stubLeftStart = x + 36;
  drawDottedOrFilledField(
    ctx,
    'វិញ្ញាសា:',
    config.paperCode,
    stubLeftStart,
    y + 214,
    secretBoxX - 16,
    fontSubBold,
    fontValue
  );

  const subjMidX = stubLeftStart + (secretBoxX - 16 - stubLeftStart) * 0.56;
  drawDottedOrFilledField(
    ctx,
    'មុខវិជ្ជា:',
    config.subject,
    stubLeftStart,
    y + 240,
    subjMidX - 8,
    fontBody,
    fontValue
  );
  drawDottedOrFilledField(
    ctx,
    'កាលបរិច្ឆេទ:',
    config.dateLabel,
    subjMidX,
    y + 240,
    secretBoxX - 16,
    fontBody,
    fontValue
  );

  drawSecretBox(ctx, secretBoxX, y + 206, secretBoxW, secretBoxH);

  // Horizontal separator matching the top border of the ruled sheet in the reference photo
  const ruleTopY = y + MOEYS_HEADER_HEIGHT - 8;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, ruleTopY);
  ctx.lineTo(rightX, ruleTopY);
  ctx.stroke();

  ctx.restore();
  return y + MOEYS_HEADER_HEIGHT;
}

function renderCoverPageCanvas(
  config: PdfBookExportConfig,
  plan: PdfBookDocumentPlan,
  totalPageCount: number
): HTMLCanvasElement {
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = A4_LOGICAL_WIDTH * scale;
  canvas.height = A4_LOGICAL_HEIGHT * scale;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Cannot acquire 2D context');
  ctx.scale(scale, scale);

  const palette = COVER_PALETTES[config.coverTheme] || COVER_PALETTES['royal-navy'];

  // Crisp page paper
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, A4_LOGICAL_WIDTH, A4_LOGICAL_HEIGHT);

  // Top decorative accent band
  ctx.fillStyle = palette.primary;
  ctx.fillRect(0, 0, A4_LOGICAL_WIDTH, 18);
  ctx.fillStyle = palette.accent;
  ctx.fillRect(0, 18, A4_LOGICAL_WIDTH, 4);

  // Double classic book cover frame
  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = 2.2;
  ctx.strokeRect(32, 42, A4_LOGICAL_WIDTH - 64, A4_LOGICAL_HEIGHT - 84);
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1;
  ctx.strokeRect(40, 50, A4_LOGICAL_WIDTH - 80, A4_LOGICAL_HEIGHT - 100);

  // Corner diamonds
  const drawCornerMark = (cx: number, cy: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = palette.accent;
    ctx.fillRect(-5, -5, 10, 10);
    ctx.restore();
  };
  drawCornerMark(54, 64);
  drawCornerMark(A4_LOGICAL_WIDTH - 54, 64);
  drawCornerMark(54, A4_LOGICAL_HEIGHT - 64);
  drawCornerMark(A4_LOGICAL_WIDTH - 54, A4_LOGICAL_HEIGHT - 64);

  // Institutional header
  ctx.fillStyle = palette.primary;
  ctx.font = 'bold 17px "Moul", "Khmer OS Muol Light", "Kantumruy Pro", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(
    config.organizationName.trim() || 'ព្រះរាជាណាចក្រកម្ពុជា · ជាតិ សាសនា ព្រះមហាក្សត្រ',
    A4_LOGICAL_WIDTH / 2,
    94
  );

  if (config.schoolName.trim()) {
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 15px "Kantumruy Pro", "Khmer OS Battambang", sans-serif';
    ctx.fillText(config.schoolName.trim(), A4_LOGICAL_WIDTH / 2, 130);
  }

  // Ornamental divider
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(A4_LOGICAL_WIDTH / 2 - 90, 168);
  ctx.lineTo(A4_LOGICAL_WIDTH / 2 + 90, 168);
  ctx.stroke();

  // Layout mode subtitle tag
  const editionText =
    config.layoutMode === 'book'
      ? 'សៀវភៅសិក្សា & ឯកសារត្រៀមប្រឡង'
      : 'សន្លឹកវិញ្ញាសា & កិច្ចការប្រឡង';
  ctx.fillStyle = palette.secondary;
  ctx.font = 'bold 14px "Kantumruy Pro", "Khmer OS Battambang", sans-serif';
  ctx.fillText(editionText, A4_LOGICAL_WIDTH / 2, 206);

  // Main Book / Exam Title
  const titleText =
    config.bookTitle.trim() ||
    config.examTitle.trim() ||
    'កម្រងសំណួរត្រៀមប្រឡង';
  const titleFont = 'bold 28px "Moul", "Khmer OS Muol Light", "Kantumruy Pro", serif';
  ctx.font = titleFont;
  const titleLines = wrapCanvasTextLines(
    (cand) => ctx.measureText(cand).width,
    titleText,
    A4_LOGICAL_WIDTH - 140
  );

  let titleY = 258;
  ctx.fillStyle = '#0f172a';
  for (const line of titleLines) {
    ctx.fillText(line, A4_LOGICAL_WIDTH / 2, titleY);
    titleY += 46;
  }

  // Subtitle
  const subText = config.subtitle.trim();
  if (subText) {
    ctx.font = '15.5px "Kantumruy Pro", "Khmer OS Battambang", sans-serif';
    ctx.fillStyle = '#475569';
    const subLines = wrapCanvasTextLines(
      (cand) => ctx.measureText(cand).width,
      subText,
      A4_LOGICAL_WIDTH - 160
    );
    let subY = Math.max(titleY + 12, 360);
    for (const line of subLines) {
      ctx.fillText(line, A4_LOGICAL_WIDTH / 2, subY);
      subY += 26;
    }
  }

  // Central Subject Emblem Band
  const emblemY = 472;
  ctx.fillStyle = palette.tint;
  ctx.fillRect(108, emblemY, A4_LOGICAL_WIDTH - 216, 108);
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(108, emblemY, A4_LOGICAL_WIDTH - 216, 108);

  ctx.fillStyle = palette.primary;
  ctx.font = 'bold 20px "Kantumruy Pro", "Khmer OS Battambang", sans-serif';
  ctx.fillText(
    `មុខវិជ្ជា៖ ${config.subject.trim() || 'គ្រប់មុខវិជ្ជា'}`,
    A4_LOGICAL_WIDTH / 2,
    emblemY + 24
  );

  ctx.fillStyle = '#334155';
  ctx.font = 'bold 14.5px "Kantumruy Pro", "Khmer OS Battambang", sans-serif';
  ctx.fillText(
    `កម្រិតថ្នាក់៖ ${config.gradeLevel.trim() || 'ទូទៅ'}${
      config.durationLabel.trim() ? `  ·  រយៈពេល៖ ${config.durationLabel.trim()}` : ''
    }`,
    A4_LOGICAL_WIDTH / 2,
    emblemY + 62
  );

  // Structured Metadata Info Box
  const cardX = 96;
  const cardY = 636;
  const cardW = A4_LOGICAL_WIDTH - 192;
  const rows: { label: string; value: string }[] = [
    {
      label: 'ឈ្មោះសិស្ស / អ្នករៀបចំ',
      value: config.studentName.trim() || '......................................................',
    },
    {
      label: 'សាលារៀន / មណ្ឌល',
      value: config.schoolName.trim() || '......................................................',
    },
    {
      label: 'ថ្នាក់ / ប្រភេទវិញ្ញាសា',
      value:
        [config.gradeLevel.trim(), config.paperCode.trim()].filter(Boolean).join(' · ') ||
        'ទូទៅ',
    },
    {
      label: 'កាលបរិច្ឆេទ',
      value: config.dateLabel.trim() || '......................................................',
    },
    {
      label: 'ទម្រង់ចម្លើយ',
      value:
        config.answerMode === 'inline'
          ? 'មានចម្លើយ និងការពន្យល់ស្រាប់'
          : config.answerMode === 'end-key'
            ? 'សំណួរដាច់ដោយឡែក + អត្រាកំណែនៅទំព័រចុងក្រោយ'
            : 'សំណួរហ្វឹកហាត់ (គ្មានចម្លើយ)',
    },
  ];
  const rowH = 44;
  const cardH = rows.length * rowH + 24;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cardX, cardY, cardW, cardH);
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1.4;
  ctx.strokeRect(cardX, cardY, cardW, cardH);

  rows.forEach((r, idx) => {
    const ry = cardY + 14 + idx * rowH;
    if (idx > 0) {
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cardX + 20, ry - 4);
      ctx.lineTo(cardX + cardW - 20, ry - 4);
      ctx.stroke();
    }

    ctx.textAlign = 'left';
    ctx.font = 'bold 13.5px "Kantumruy Pro", "Khmer OS Battambang", sans-serif';
    ctx.fillStyle = palette.primary;
    ctx.fillText(r.label, cardX + 24, ry + 10);

    ctx.font = '14px "Kantumruy Pro", "Khmer OS Battambang", sans-serif';
    ctx.fillStyle = '#0f172a';
    ctx.fillText(r.value, cardX + 225, ry + 10);
  });

  // Bottom summary bar
  ctx.textAlign = 'center';
  ctx.fillStyle = '#475569';
  ctx.font = '13px "Kantumruy Pro", "Khmer OS Battambang", sans-serif';
  ctx.fillText(
    `សរុប ${toKhmerDigits(plan.totalQuestions)} សំណួរ (ពហុជ្រើសរើស ${toKhmerDigits(
      plan.mcqCount
    )} · សំណួរសរសេរ ${toKhmerDigits(plan.essayCount)})  ·  ទំព័រសរុប ${toKhmerDigits(
      totalPageCount
    )}`,
    A4_LOGICAL_WIDTH / 2,
    A4_LOGICAL_HEIGHT - 96
  );

  ctx.fillStyle = palette.primary;
  ctx.fillRect(0, A4_LOGICAL_HEIGHT - 14, A4_LOGICAL_WIDTH, 14);

  return canvas;
}

function drawPageFooter(
  ctx: CanvasRenderingContext2D,
  pageNumber: number,
  totalPages: number,
  config: PdfBookExportConfig
): void {
  const y = A4_LOGICAL_HEIGHT - 28;
  ctx.save();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PDF_MARGIN_X, y - 10);
  ctx.lineTo(A4_LOGICAL_WIDTH - PDF_MARGIN_X, y - 10);
  ctx.stroke();

  ctx.font = '11px "Kantumruy Pro", "Khmer OS Battambang", sans-serif';
  ctx.fillStyle = '#64748b';
  ctx.textBaseline = 'middle';

  const leftFooter = [
    config.bookTitle.trim() || config.examTitle.trim(),
    config.subject.trim(),
  ]
    .filter(Boolean)
    .join(' · ');
  ctx.textAlign = 'left';
  ctx.fillText(leftFooter.slice(0, 68), PDF_MARGIN_X, y);

  ctx.textAlign = 'right';
  ctx.fillText(
    `ទំព័រទី ${toKhmerDigits(pageNumber)} / ${toKhmerDigits(totalPages)}`,
    A4_LOGICAL_WIDTH - PDF_MARGIN_X,
    y
  );
  ctx.restore();
}

function drawEssayRuledArea(
  ctx: CanvasRenderingContext2D,
  x: number,
  startY: number,
  width: number,
  lineCount: number,
  ruling: PdfPaperRuling
): void {
  const pitch = 28;
  const totalH = lineCount * pitch;
  ctx.save();

  if (ruling === 'paper-exam') {
    // Classic vertical left margin line matching the user's exam paper photo
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x + 26, startY - 4, 1.8, totalH + 4);
  }

  if (ruling === 'paper-exam' || ruling === 'paper-lined') {
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i <= lineCount; i++) {
      const ly = startY + i * pitch - 6;
      ctx.moveTo(x, ly + 0.5);
      ctx.lineTo(x + width, ly + 0.5);
    }
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, startY, width, totalH - 4);
  }

  ctx.restore();
}

function renderQuestionPageCanvas(
  page: PdfQuestionPagePlan,
  config: PdfBookExportConfig,
  totalPageCount: number
): HTMLCanvasElement {
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = A4_LOGICAL_WIDTH * scale;
  canvas.height = A4_LOGICAL_HEIGHT * scale;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Cannot acquire 2D context');
  ctx.scale(scale, scale);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, A4_LOGICAL_WIDTH, A4_LOGICAL_HEIGHT);

  let curY = PDF_MARGIN_TOP;

  if (page.includeExamHeader) {
    curY = drawMoeysOfficialHeader(ctx, config) + 14;
  } else {
    // Clean running header bar on question pages without MoEYS tear-off header
    ctx.save();
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 12.5px "Kantumruy Pro", "Khmer OS Battambang", sans-serif';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    const runningTitle =
      config.layoutMode === 'book'
        ? config.bookTitle.trim() || 'កម្រងសំណួរសិក្សា'
        : config.examTitle.trim() || 'វិញ្ញាសាប្រឡង';
    ctx.fillText(runningTitle, PDF_MARGIN_X, curY);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#475569';
    ctx.font = '12px "Kantumruy Pro", "Khmer OS Battambang", sans-serif';
    const metaRight = [config.subject, config.gradeLevel, config.dateLabel]
      .filter((s) => Boolean(s && s.trim()))
      .join(' · ');
    ctx.fillText(metaRight, A4_LOGICAL_WIDTH - PDF_MARGIN_X, curY);

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PDF_MARGIN_X, curY + 22);
    ctx.lineTo(A4_LOGICAL_WIDTH - PDF_MARGIN_X, curY + 22);
    ctx.stroke();
    ctx.restore();
    curY += 36;
  }

  // If MoEYS sheet has zero questions selected, draw full blank exam paper lines like the photo!
  if (page.blocks.length === 0) {
    const remainingLines = Math.max(
      4,
      Math.floor((A4_LOGICAL_HEIGHT - PDF_MARGIN_BOTTOM - curY) / 28)
    );
    drawEssayRuledArea(
      ctx,
      PDF_MARGIN_X,
      curY,
      PDF_CONTENT_WIDTH,
      remainingLines,
      config.paperRuling
    );
    drawPageFooter(ctx, page.pageNumber, totalPageCount, config);
    return canvas;
  }

  for (const block of page.blocks) {
    const { question, questionLines, optionRows, inlineAnswerLines, essayBlankLines } =
      block;

    // Quiet metadata label above question
    ctx.save();
    ctx.font = '11px "Kantumruy Pro", "Khmer OS Battambang", sans-serif';
    ctx.fillStyle = '#64748b';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    const metaText = [
      question.subject,
      question.gradeLevel,
      block.categoryName,
      question.type === 'mcq' ? 'ពហុជ្រើសរើស' : 'សំណួរសរសេរ',
    ]
      .filter(Boolean)
      .join(' · ');
    ctx.fillText(metaText, PDF_MARGIN_X, curY);
    curY += 18;

    // Question prompt
    ctx.font = FONT_BODY_BOLD;
    ctx.fillStyle = '#0f172a';
    for (const line of questionLines) {
      ctx.fillText(line, PDF_MARGIN_X + 4, curY);
      curY += 21;
    }

    // MCQ options
    if (optionRows.length > 0) {
      curY += 6;
      for (const row of optionRows) {
        const highlightCorrect = config.answerMode === 'inline' && row.isCorrect;
        if (highlightCorrect) {
          ctx.fillStyle = '#ecfdf5';
          ctx.fillRect(
            PDF_MARGIN_X + 16,
            curY - 2,
            PDF_CONTENT_WIDTH - 24,
            row.lines.length * 19 + 4
          );
        }
        ctx.font = highlightCorrect
          ? 'bold 13px "Kantumruy Pro", "Khmer OS Battambang", sans-serif'
          : FONT_OPTION;
        ctx.fillStyle = highlightCorrect ? '#047857' : '#1e293b';
        ctx.fillText(`${row.label}.`, PDF_MARGIN_X + 22, curY);

        row.lines.forEach((optLine, lIdx) => {
          ctx.fillText(optLine, PDF_MARGIN_X + 44, curY + lIdx * 19);
        });
        curY += row.lines.length * 19 + 4;
      }
    }

    // Essay writing ruled lines (when not showing inline answer)
    if (essayBlankLines > 0) {
      curY += 8;
      drawEssayRuledArea(
        ctx,
        PDF_MARGIN_X + 4,
        curY,
        PDF_CONTENT_WIDTH - 8,
        essayBlankLines,
        config.paperRuling
      );
      curY += essayBlankLines * 28 + 6;
    }

    // Inline answer box
    if (inlineAnswerLines.length > 0) {
      curY += 10;
      const boxH = inlineAnswerLines.length * 18 + 12;
      ctx.fillStyle = '#f0fdf4';
      ctx.fillRect(PDF_MARGIN_X + 12, curY - 4, PDF_CONTENT_WIDTH - 20, boxH);
      ctx.strokeStyle = '#bbf7d0';
      ctx.lineWidth = 1;
      ctx.strokeRect(PDF_MARGIN_X + 12, curY - 4, PDF_CONTENT_WIDTH - 20, boxH);

      ctx.font = FONT_INLINE_ANS;
      ctx.fillStyle = '#065f46';
      inlineAnswerLines.forEach((ansLine, idx) => {
        ctx.fillText(ansLine, PDF_MARGIN_X + 20, curY + 2 + idx * 18);
      });
      curY += boxH + 4;
    }

    // Subtle divider between questions
    curY += 8;
    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PDF_MARGIN_X, curY);
    ctx.lineTo(A4_LOGICAL_WIDTH - PDF_MARGIN_X, curY);
    ctx.stroke();
    curY += 8;
    ctx.restore();
  }

  drawPageFooter(ctx, page.pageNumber, totalPageCount, config);
  return canvas;
}

function renderAnswerKeyPageCanvas(
  page: PdfAnswerKeyPagePlan,
  config: PdfBookExportConfig,
  totalPageCount: number
): HTMLCanvasElement {
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = A4_LOGICAL_WIDTH * scale;
  canvas.height = A4_LOGICAL_HEIGHT * scale;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Cannot acquire 2D context');
  ctx.scale(scale, scale);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, A4_LOGICAL_WIDTH, A4_LOGICAL_HEIGHT);

  let curY = PDF_MARGIN_TOP;

  ctx.save();
  ctx.textBaseline = 'top';

  if (page.isFirstKeyPage) {
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(PDF_MARGIN_X, curY, PDF_CONTENT_WIDTH, 58);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.font = 'bold 18px "Moul", "Khmer OS Muol Light", "Kantumruy Pro", serif';
    ctx.fillText('អត្រាកំណែ និងចម្លើយគំរូ (Answer Key)', PDF_MARGIN_X + 18, curY + 10);

    ctx.font = '12px "Kantumruy Pro", "Khmer OS Battambang", sans-serif';
    ctx.fillStyle = '#dbeafe';
    const subInfo = [
      config.bookTitle.trim() || config.examTitle.trim(),
      config.subject.trim(),
      config.gradeLevel.trim(),
      config.dateLabel.trim(),
    ]
      .filter(Boolean)
      .join(' · ');
    ctx.fillText(subInfo.slice(0, 82), PDF_MARGIN_X + 18, curY + 36);
    curY += 76;
  } else {
    ctx.fillStyle = '#1e3a8a';
    ctx.font = 'bold 13px "Kantumruy Pro", "Khmer OS Battambang", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('អត្រាកំណែ និងចម្លើយគំរូ (ត)', PDF_MARGIN_X, curY);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PDF_MARGIN_X, curY + 22);
    ctx.lineTo(A4_LOGICAL_WIDTH - PDF_MARGIN_X, curY + 22);
    ctx.stroke();
    curY += 36;
  }

  for (const block of page.blocks) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(PDF_MARGIN_X, curY, PDF_CONTENT_WIDTH, block.height - 8);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.strokeRect(PDF_MARGIN_X, curY, PDF_CONTENT_WIDTH, block.height - 8);

    let yInner = curY + 8;
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 12px "Kantumruy Pro", "Khmer OS Battambang", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(block.headerText, PDF_MARGIN_X + 14, yInner);
    yInner += 20;

    ctx.fillStyle = '#065f46';
    ctx.font = FONT_BODY_BOLD;
    for (const line of block.answerLines) {
      ctx.fillText(line, PDF_MARGIN_X + 14, yInner);
      yInner += 19;
    }

    if (block.explanationLines.length > 0) {
      yInner += 4;
      ctx.fillStyle = '#334155';
      ctx.font = FONT_INLINE_ANS;
      for (const line of block.explanationLines) {
        ctx.fillText(line, PDF_MARGIN_X + 14, yInner);
        yInner += 18;
      }
    }

    curY += block.height;
  }
  ctx.restore();

  drawPageFooter(ctx, page.pageNumber, totalPageCount, config);
  return canvas;
}

export interface RenderedBookPreviewPage {
  pageNumber: number;
  kind: PdfPageKind;
  label: string;
  dataUrl: string;
}

function measureCanvasTextFactory(): TextMeasureFn {
  if (typeof document === 'undefined') return defaultMeasureText;
  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) return defaultMeasureText;
  return (text: string, fontSpec: string) => {
    mCtx.font = fontSpec;
    return mCtx.measureText(text).width;
  };
}

export async function renderPdfBookCanvases(params: {
  questions: Question[];
  categories: Category[];
  config: PdfBookExportConfig;
  onlyPreviewIndices?: number[];
}): Promise<{
  plan: PdfBookDocumentPlan;
  canvases: { page: PdfPagePlan; canvas: HTMLCanvasElement }[];
}> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Ignore font loading errors
    }
  }

  const measureText = measureCanvasTextFactory();
  const plan = paginatePdfBookDocument({
    questions: params.questions,
    categories: params.categories,
    config: params.config,
    measureText,
  });

  const totalPages = plan.pages.length;
  const indices = params.onlyPreviewIndices
    ? params.onlyPreviewIndices.filter((i) => i >= 0 && i < totalPages)
    : plan.pages.map((_, idx) => idx);

  const canvases = indices.map((idx) => {
    const page = plan.pages[idx];
    let canvas: HTMLCanvasElement;
    if (page.kind === 'cover') {
      canvas = renderCoverPageCanvas(params.config, plan, totalPages);
    } else if (page.kind === 'answer-key') {
      canvas = renderAnswerKeyPageCanvas(page, params.config, totalPages);
    } else {
      canvas = renderQuestionPageCanvas(page, params.config, totalPages);
    }
    return { page, canvas };
  });

  return { plan, canvases };
}

export async function renderPdfBookPreviewThumbnails(params: {
  questions: Question[];
  categories: Category[];
  config: PdfBookExportConfig;
}): Promise<{
  plan: PdfBookDocumentPlan;
  previews: RenderedBookPreviewPage[];
}> {
  const measureText = measureCanvasTextFactory();
  const plan = paginatePdfBookDocument({
    questions: params.questions,
    categories: params.categories,
    config: params.config,
    measureText,
  });

  const total = plan.pages.length;
  const targetIndices = new Set<number>();
  if (total > 0) targetIndices.add(0);
  const firstQIdx = plan.pages.findIndex((p) => p.kind === 'questions');
  if (firstQIdx >= 0) targetIndices.add(firstQIdx);
  const firstKeyIdx = plan.pages.findIndex((p) => p.kind === 'answer-key');
  if (firstKeyIdx >= 0) targetIndices.add(firstKeyIdx);
  if (total > 1) targetIndices.add(total - 1);

  const { canvases } = await renderPdfBookCanvases({
    ...params,
    onlyPreviewIndices: Array.from(targetIndices).sort((a, b) => a - b),
  });

  const previews: RenderedBookPreviewPage[] = canvases.map(({ page, canvas }) => {
    const label =
      page.kind === 'cover'
        ? `ទំព័រទី ${page.pageNumber} · ក្របសៀវភៅ`
        : page.kind === 'answer-key'
          ? `ទំព័រទី ${page.pageNumber} · អត្រាកំណែ`
          : `ទំព័រទី ${page.pageNumber} · ${
              page.includeExamHeader ? 'ក្បាលក្រដាសប្រឡង & សំណួរ' : 'តួសំណួរ'
            }`;
    return {
      pageNumber: page.pageNumber,
      kind: page.kind,
      label,
      dataUrl: canvas.toDataURL('image/jpeg', 0.88),
    };
  });

  return { plan, previews };
}

export async function exportPdfBookDocument(params: {
  questions: Question[];
  categories: Category[];
  config: PdfBookExportConfig;
}): Promise<{ filename: string; pageCount: number; questionCount: number }> {
  const { plan, canvases } = await renderPdfBookCanvases(params);
  if (canvases.length === 0) {
    throw new Error('គ្មានទំព័រសម្រាប់ទាញយកទេ');
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  canvases.forEach(({ canvas }, idx) => {
    if (idx > 0) {
      doc.addPage('a4', 'portrait');
    }
    const jpegUrl = canvas.toDataURL('image/jpeg', 0.94);
    doc.addImage(jpegUrl, 'JPEG', 0, 0, pageW, pageH);
  });

  const filename = buildPdfFilename(params.config);
  const rawPdf = doc.output('arraybuffer');
  const blob = new Blob([rawPdf], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);

  return {
    filename,
    pageCount: canvases.length,
    questionCount: plan.totalQuestions,
  };
}
