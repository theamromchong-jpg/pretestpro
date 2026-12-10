import type { Question } from '../types/exam';

export type ExcelFillColumn =
  | 'type'
  | 'subject'
  | 'lesson'
  | 'gradeLevel'
  | 'categoryId'
  | 'question'
  | 'opt0'
  | 'opt1'
  | 'opt2'
  | 'opt3'
  | 'correctIndex'
  | 'explanation';

function buildDraftWithColumnValue(
  targetRow: Question,
  sourceRow: Question,
  col: ExcelFillColumn
): Question | null {
  switch (col) {
    case 'type': {
      if (sourceRow.type === 'mcq') {
        return {
          ...targetRow,
          type: 'mcq',
          options: [
            targetRow.options[0] || '',
            targetRow.options[1] || '',
            targetRow.options[2] || '',
            targetRow.options[3] || '',
          ],
          correctIndex:
            targetRow.correctIndex >= 0 && targetRow.correctIndex <= 3
              ? targetRow.correctIndex
              : 0,
        };
      }
      return {
        ...targetRow,
        type: 'essay',
        correctIndex: -1,
      };
    }
    case 'subject':
      return { ...targetRow, subject: sourceRow.subject };
    case 'lesson':
      return { ...targetRow, lesson: sourceRow.lesson || '' };
    case 'gradeLevel':
      return { ...targetRow, gradeLevel: sourceRow.gradeLevel || '' };
    case 'categoryId':
      return { ...targetRow, categoryId: sourceRow.categoryId };
    case 'question':
      return { ...targetRow, question: sourceRow.question };
    case 'opt0':
    case 'opt1':
    case 'opt2':
    case 'opt3': {
      if (targetRow.type !== 'mcq') return null;
      const optIdx = Number(col.slice(3));
      const padded = [
        targetRow.options[0] || '',
        targetRow.options[1] || '',
        targetRow.options[2] || '',
        targetRow.options[3] || '',
      ];
      padded[optIdx] = sourceRow.options[optIdx] || '';
      return { ...targetRow, options: padded };
    }
    case 'correctIndex': {
      if (targetRow.type !== 'mcq' || sourceRow.type !== 'mcq') return null;
      return {
        ...targetRow,
        correctIndex: Math.max(0, Math.min(3, sourceRow.correctIndex)),
      };
    }
    case 'explanation':
      return { ...targetRow, explanation: sourceRow.explanation };
    default:
      return null;
  }
}

export function applyExcelFillColumnDown(params: {
  questions: Question[];
  drafts: Record<string, Question>;
  sourceRowIndex: number;
  targetRowIndex: number;
  col: ExcelFillColumn;
  canModifyRow: (q: Question) => boolean;
}): { nextDrafts: Record<string, Question>; filledCount: number } {
  const {
    questions,
    drafts,
    sourceRowIndex,
    targetRowIndex,
    col,
    canModifyRow,
  } = params;

  if (
    sourceRowIndex < 0 ||
    sourceRowIndex >= questions.length ||
    targetRowIndex <= sourceRowIndex
  ) {
    return { nextDrafts: drafts, filledCount: 0 };
  }

  const endIdx = Math.min(questions.length - 1, targetRowIndex);
  const origSource = questions[sourceRowIndex];
  const sourceRow = drafts[origSource.id] || origSource;

  const nextDrafts = { ...drafts };
  let filledCount = 0;

  for (let i = sourceRowIndex + 1; i <= endIdx; i += 1) {
    const origTarget = questions[i];
    if (!canModifyRow(origTarget)) continue;
    const currentTarget = nextDrafts[origTarget.id] || origTarget;
    const updated = buildDraftWithColumnValue(currentTarget, sourceRow, col);
    if (!updated) continue;
    nextDrafts[origTarget.id] = updated;
    filledCount += 1;
  }

  return { nextDrafts, filledCount };
}
