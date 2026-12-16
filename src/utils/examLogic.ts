import type {
  Category,
  ExamAnswerDetail,
  ExamPaperAnswer,
  ExamResultSummary,
  OverallProgressSummary,
  PaperStyle,
  ProgressBucket,
  Question,
  QuestionStatus,
  QuestionType,
  SavedExamSession,
  SavedMcqSession,
  SavedPenSession,
  SavedSessionsMap,
  SessionMode,
} from '../types/exam';
import { sanitizePaperBackgroundConfig } from './paperBackgrounds';

export function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = String(Math.floor(clamped / 60)).padStart(2, '0');
  const secs = String(clamped % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export function clampMinutes(raw: number | string, fallback = 15, max = 240): number {
  const parsed = typeof raw === 'number' ? raw : parseInt(raw, 10);
  if (Number.isNaN(parsed) || parsed < 1) return fallback;
  return Math.min(max, parsed);
}

export function calculateAccuracy(totalCorrect: number, totalAnswered: number): number {
  if (totalAnswered <= 0) return 0;
  return Math.round((Math.max(0, totalCorrect) / totalAnswered) * 100);
}

export const GRADE_LEVEL_PRESETS = [
  'ថ្នាក់ទី ៧',
  'ថ្នាក់ទី ៨',
  'ថ្នាក់ទី ៩',
  'ថ្នាក់ទី ១០',
  'ថ្នាក់ទី ១១',
  'ថ្នាក់ទី ១២',
  'ត្រៀមប្រឡងគ្រូ',
  'សាកលវិទ្យាល័យ',
  'ទូទៅ',
] as const;

export const UNASSIGNED_GRADE_LABEL = 'មិនទាន់កំណត់កម្រិតថ្នាក់';

function compareGradeLabels(a: string, b: string): number {
  if (a === UNASSIGNED_GRADE_LABEL) return 1;
  if (b === UNASSIGNED_GRADE_LABEL) return -1;
  const idxA = GRADE_LEVEL_PRESETS.indexOf(a as (typeof GRADE_LEVEL_PRESETS)[number]);
  const idxB = GRADE_LEVEL_PRESETS.indexOf(b as (typeof GRADE_LEVEL_PRESETS)[number]);
  if (idxA !== -1 && idxB !== -1) return idxA - idxB;
  if (idxA !== -1) return -1;
  if (idxB !== -1) return 1;
  return a.localeCompare(b, ['km', 'en'], { sensitivity: 'base' });
}

export function getUniqueSubjects(questions: Question[]): string[] {
  const set = new Set<string>();
  for (const q of questions) {
    if (q.subject && q.subject.trim()) {
      set.add(q.subject.trim());
    }
  }
  return Array.from(set);
}

export function getUniqueGradeLevels(questions: Question[]): string[] {
  const set = new Set<string>();
  for (const q of questions) {
    if (q.gradeLevel && q.gradeLevel.trim()) {
      set.add(q.gradeLevel.trim());
    }
  }
  return Array.from(set).sort(compareGradeLabels);
}

export function calculateOverallProgress(questions: Question[]): OverallProgressSummary {
  const total = questions.length;
  let learned = 0;
  let review = 0;
  let unlearned = 0;
  let attempted = 0;

  for (const q of questions) {
    if (q.status === 'learned') learned += 1;
    else if (q.status === 'review') review += 1;
    else unlearned += 1;

    if (q.status === 'learned' || q.attempts > 0) {
      attempted += 1;
    }
  }

  return {
    total,
    learned,
    review,
    unlearned,
    attempted,
    percentage: total > 0 ? Math.round((learned / total) * 100) : 0,
  };
}

function buildProgressBucket(
  key: string,
  label: string,
  items: Question[],
  sublabel?: string
): ProgressBucket {
  const summary = calculateOverallProgress(items);
  return {
    key,
    label,
    sublabel,
    ...summary,
  };
}

export function calculateProgressBySubject(questions: Question[]): ProgressBucket[] {
  const groups = new Map<string, Question[]>();
  for (const q of questions) {
    const subj = (q.subject || '').trim() || 'ទូទៅ';
    const arr = groups.get(subj);
    if (arr) arr.push(q);
    else groups.set(subj, [q]);
  }
  return Array.from(groups.entries()).map(([subj, items]) =>
    buildProgressBucket(subj, subj, items)
  );
}

export function calculateProgressByCategory(
  questions: Question[],
  categories: Category[]
): ProgressBucket[] {
  const byCat = new Map<string, Question[]>();
  for (const cat of categories) {
    byCat.set(cat.id, []);
  }
  const uncategorized: Question[] = [];

  for (const q of questions) {
    const list = byCat.get(q.categoryId);
    if (list) list.push(q);
    else uncategorized.push(q);
  }

  const buckets: ProgressBucket[] = categories.map((cat) =>
    buildProgressBucket(cat.id, cat.name, byCat.get(cat.id) || [])
  );

  if (uncategorized.length > 0) {
    buckets.push(buildProgressBucket('__other__', 'វិញ្ញាសាផ្សេងៗ', uncategorized));
  }

  return buckets;
}

export function calculateProgressByLesson(questions: Question[]): ProgressBucket[] {
  const groups = new Map<string, { items: Question[]; subjects: Set<string> }>();
  for (const q of questions) {
    const lesson = (q.lesson || '').trim() || 'មេរៀនទូទៅ';
    const subj = (q.subject || '').trim();
    const existing = groups.get(lesson);
    if (existing) {
      existing.items.push(q);
      if (subj) existing.subjects.add(subj);
    } else {
      const subjects = new Set<string>();
      if (subj) subjects.add(subj);
      groups.set(lesson, { items: [q], subjects });
    }
  }

  return Array.from(groups.entries()).map(([lesson, data]) => {
    const sublabel = Array.from(data.subjects).join(' • ') || undefined;
    return buildProgressBucket(lesson, lesson, data.items, sublabel);
  });
}

export function calculateProgressByGradeLevel(questions: Question[]): ProgressBucket[] {
  const groups = new Map<string, { items: Question[]; subjects: Set<string> }>();
  for (const q of questions) {
    const grade = (q.gradeLevel || '').trim() || UNASSIGNED_GRADE_LABEL;
    const subj = (q.subject || '').trim();
    const existing = groups.get(grade);
    if (existing) {
      existing.items.push(q);
      if (subj) existing.subjects.add(subj);
    } else {
      const subjects = new Set<string>();
      if (subj) subjects.add(subj);
      groups.set(grade, { items: [q], subjects });
    }
  }

  return Array.from(groups.entries())
    .sort(([a], [b]) => compareGradeLabels(a, b))
    .map(([grade, data]) => {
      const sublabel = Array.from(data.subjects).join(' • ') || undefined;
      return buildProgressBucket(grade, grade, data.items, sublabel);
    });
}

export const SAVED_SESSIONS_STORAGE_KEY = 'exam_prep_saved_sessions_v1';

export function resolveSavedQuestions(
  questionIds: string[],
  allQuestions: Question[]
): Question[] {
  const map = new Map(allQuestions.map((q) => [q.id, q]));
  return questionIds
    .map((id) => map.get(id))
    .filter((q): q is Question => Boolean(q));
}

function sanitizeOptionOrders(raw: unknown): Record<string, number[]> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const result: Record<string, number[]> = {};
  let hasAny = false;
  for (const [qId, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!Array.isArray(val) || val.length === 0) continue;
    const nums = val.map((n) => Math.floor(Number(n)));
    if (nums.some((n) => !Number.isFinite(n) || n < 0)) continue;
    result[qId] = nums;
    hasAny = true;
  }
  return hasAny ? result : undefined;
}

function sanitizeNumericAnswers(raw: unknown): Record<string, number> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, number> = {};
  let hasAny = false;
  for (const [qId, val] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof val !== 'number' || !Number.isInteger(val) || val < 0) continue;
    out[qId] = val;
    hasAny = true;
  }
  return hasAny ? out : undefined;
}

export function parseSavedSessionsMap(raw: string | null): SavedSessionsMap {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: SavedSessionsMap = {};

    const mcqRaw = parsed.mcq as Partial<SavedMcqSession> | undefined;
    if (
      mcqRaw &&
      mcqRaw.mode === 'mcq' &&
      Array.isArray(mcqRaw.questionIds) &&
      mcqRaw.questionIds.length > 0
    ) {
      const optionOrders = sanitizeOptionOrders(mcqRaw.optionOrders);
      const parsedAnswers = sanitizeNumericAnswers(mcqRaw.answers);
      out.mcq = {
        mode: 'mcq',
        questionIds: mcqRaw.questionIds.map((id) => String(id)),
        currentIndex: Math.max(0, Math.floor(Number(mcqRaw.currentIndex) || 0)),
        score: Math.max(0, Math.floor(Number(mcqRaw.score) || 0)),
        streak: Math.max(0, Math.floor(Number(mcqRaw.streak) || 0)),
        selectedIdx:
          typeof mcqRaw.selectedIdx === 'number' ? mcqRaw.selectedIdx : null,
        ...(parsedAnswers ? { answers: parsedAnswers } : {}),
        ...(typeof mcqRaw.shuffleOptions === 'boolean'
          ? { shuffleOptions: mcqRaw.shuffleOptions }
          : {}),
        ...(optionOrders ? { optionOrders } : {}),
        remainingSeconds: Math.max(1, Math.floor(Number(mcqRaw.remainingSeconds) || 900)),
        savedAtMs: Number(mcqRaw.savedAtMs) || Date.now(),
      };
    }

    const parsePenSession = (
      rawPen: Partial<SavedPenSession> | undefined,
      expectedMode: 'pen' | 'pen_general'
    ): SavedPenSession | undefined => {
      if (
        !rawPen ||
        (rawPen.mode !== expectedMode && !(expectedMode === 'pen' && rawPen.mode === 'pen')) ||
        !Array.isArray(rawPen.questionIds) ||
        rawPen.questionIds.length === 0
      ) {
        return undefined;
      }

      const workspaceMode =
        rawPen.workspaceMode === 'general' || expectedMode === 'pen_general'
          ? 'general'
          : 'study';

      const generalDocuments = Array.isArray(rawPen.generalDocuments)
        ? rawPen.generalDocuments
            .filter(
              (d): d is Question =>
                Boolean(d && typeof d === 'object' && typeof d.id === 'string' && d.id.trim())
            )
            .map((d) => ({
              ...d,
              type: 'essay' as const,
              subject: typeof d.subject === 'string' && d.subject.trim() ? d.subject : 'ការងារទូទៅ',
              question: typeof d.question === 'string' && d.question.trim() ? d.question : 'ឯកសារការងារទូទៅ',
              options: Array.isArray(d.options) ? d.options : [],
              correctIndex: -1,
              explanation: typeof d.explanation === 'string' ? d.explanation : '',
            }))
        : undefined;

      return {
        mode: expectedMode,
        workspaceMode,
        questionIds: rawPen.questionIds.map((id) => String(id)),
        ...(generalDocuments && generalDocuments.length > 0 ? { generalDocuments } : {}),
        ...(typeof rawPen.generalTitle === 'string' && rawPen.generalTitle.trim()
          ? { generalTitle: rawPen.generalTitle.trim() }
          : {}),
        currentIndex: Math.max(0, Math.floor(Number(rawPen.currentIndex) || 0)),
        showSolution: Boolean(rawPen.showSolution),
        pageCounts:
          rawPen.pageCounts && typeof rawPen.pageCounts === 'object'
            ? rawPen.pageCounts
            : {},
        activePageIndex: Math.max(0, Math.floor(Number(rawPen.activePageIndex) || 0)),
        paperStyle: rawPen.paperStyle || (workspaceMode === 'general' ? 'paper-lined' : 'paper-exam'),
        paperSize:
          rawPen.paperSize === 'a4-portrait' ||
          rawPen.paperSize === 'a4-landscape' ||
          rawPen.paperSize === 'screen'
            ? rawPen.paperSize
            : undefined,
        ...(rawPen.paperBackground
          ? (() => {
              const sanitizedBg = sanitizePaperBackgroundConfig(rawPen.paperBackground);
              return sanitizedBg.presetId !== 'default' ? { paperBackground: sanitizedBg } : {};
            })()
          : {}),
        pageDrawings:
          rawPen.pageDrawings && typeof rawPen.pageDrawings === 'object'
            ? rawPen.pageDrawings
            : undefined,
        pageElements:
          rawPen.pageElements && typeof rawPen.pageElements === 'object'
            ? rawPen.pageElements
            : undefined,
        pageWordDocs:
          rawPen.pageWordDocs && typeof rawPen.pageWordDocs === 'object'
            ? rawPen.pageWordDocs
            : undefined,
        remainingSeconds: Math.max(1, Math.floor(Number(rawPen.remainingSeconds) || 1800)),
        savedAtMs: Number(rawPen.savedAtMs) || Date.now(),
      };
    };

    const parsedPen = parsePenSession(parsed.pen as Partial<SavedPenSession> | undefined, 'pen');
    if (parsedPen) {
      out.pen = parsedPen;
    }

    const parsedGeneralPen = parsePenSession(
      parsed.pen_general as Partial<SavedPenSession> | undefined,
      'pen_general'
    );
    if (parsedGeneralPen) {
      out.pen_general = parsedGeneralPen;
    }

    const validPaperStyles = new Set<PaperStyle>([
      'paper-exam',
      'paper-khmer-notebook',
      'paper-grid',
      'paper-lined',
      'paper-dotted',
      'paper-blank',
    ]);

    const sanitizeExamPaperAnswers = (
      rawMap: unknown
    ): Record<string, ExamPaperAnswer> | undefined => {
      if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) {
        return undefined;
      }
      const outMap: Record<string, ExamPaperAnswer> = {};
      for (const [qId, rawVal] of Object.entries(rawMap as Record<string, unknown>)) {
        if (!rawVal || typeof rawVal !== 'object') continue;
        const item = rawVal as Partial<ExamPaperAnswer>;
        const rawDrawings =
          item.pageDrawings && typeof item.pageDrawings === 'object'
            ? item.pageDrawings
            : {};
        const cleanDrawings: Record<number, string> = {};
        for (const [pKey, dataUrl] of Object.entries(rawDrawings)) {
          const idx = Number(pKey);
          if (
            Number.isInteger(idx) &&
            idx >= 0 &&
            typeof dataUrl === 'string' &&
            dataUrl.startsWith('data:image/')
          ) {
            cleanDrawings[idx] = dataUrl;
          }
        }
        const style: PaperStyle = validPaperStyles.has(item.paperStyle as PaperStyle)
          ? (item.paperStyle as PaperStyle)
          : 'paper-lined';
        const paperBackground = sanitizePaperBackgroundConfig(item.paperBackground);
        const pageCount = Math.max(1, Math.min(20, Math.floor(Number(item.pageCount) || 1)));
        outMap[qId] = {
          paperStyle: style,
          ...(paperBackground ? { paperBackground } : {}),
          pageCount,
          pageDrawings: cleanDrawings,
          updatedAtMs: Number(item.updatedAtMs) || Date.now(),
        };
      }
      return Object.keys(outMap).length > 0 ? outMap : undefined;
    };

    const examRaw = parsed.exam as Partial<SavedExamSession> | undefined;
    if (
      examRaw &&
      examRaw.mode === 'exam' &&
      Array.isArray(examRaw.questionIds) &&
      examRaw.questionIds.length > 0
    ) {
      const optionOrders = sanitizeOptionOrders(examRaw.optionOrders);
      const paperAnswers = sanitizeExamPaperAnswers(examRaw.paperAnswers);
      out.exam = {
        mode: 'exam',
        questionIds: examRaw.questionIds.map((id) => String(id)),
        answers:
          examRaw.answers && typeof examRaw.answers === 'object' ? examRaw.answers : {},
        ...(paperAnswers ? { paperAnswers } : {}),
        ...(typeof examRaw.shuffleOptions === 'boolean'
          ? { shuffleOptions: examRaw.shuffleOptions }
          : {}),
        ...(optionOrders ? { optionOrders } : {}),
        remainingSeconds: Math.max(1, Math.floor(Number(examRaw.remainingSeconds) || 1200)),
        savedAtMs: Number(examRaw.savedAtMs) || Date.now(),
      };
    }

    return out;
  } catch {
    return {};
  }
}

export function upsertSavedSession(
  current: SavedSessionsMap,
  session: SavedMcqSession | SavedPenSession | SavedExamSession
): SavedSessionsMap {
  return {
    ...current,
    [session.mode]: session,
  };
}

export function removeSavedSession(
  current: SavedSessionsMap,
  mode: SessionMode
): SavedSessionsMap {
  if (!current[mode]) return current;
  const next = { ...current };
  delete next[mode];
  return next;
}

export function renameSubjectInQuestions(
  questions: Question[],
  oldSubject: string,
  newSubject: string,
  canModify: (q: Question) => boolean = () => true,
  nowMs: number = Date.now()
): {
  questions: Question[];
  updatedQuestions: Question[];
  skippedCount: number;
} {
  const from = oldSubject.trim();
  const to = newSubject.trim();
  if (!from || !to || from === to) {
    return { questions, updatedQuestions: [], skippedCount: 0 };
  }

  const updatedQuestions: Question[] = [];
  let skippedCount = 0;

  const nextQuestions = questions.map((q) => {
    if (q.subject.trim() !== from) return q;
    if (!canModify(q)) {
      skippedCount += 1;
      return q;
    }
    const updated: Question = {
      ...q,
      subject: to,
      updatedAtMs: nowMs,
    };
    updatedQuestions.push(updated);
    return updated;
  });

  return { questions: nextQuestions, updatedQuestions, skippedCount };
}

export function moveQuestionsToSubject(
  questions: Question[],
  questionIds: string[],
  targetSubject: string,
  canModify: (q: Question) => boolean = () => true,
  nowMs: number = Date.now()
): {
  questions: Question[];
  updatedQuestions: Question[];
  skippedCount: number;
} {
  const to = targetSubject.trim();
  const selectedSet = new Set(questionIds);
  if (!to || selectedSet.size === 0) {
    return { questions, updatedQuestions: [], skippedCount: 0 };
  }

  const updatedQuestions: Question[] = [];
  let skippedCount = 0;

  const nextQuestions = questions.map((q) => {
    if (!selectedSet.has(q.id)) return q;
    if (!canModify(q)) {
      skippedCount += 1;
      return q;
    }
    if (q.subject.trim() === to) return q;
    const updated: Question = {
      ...q,
      subject: to,
      updatedAtMs: nowMs,
    };
    updatedQuestions.push(updated);
    return updated;
  });

  return { questions: nextQuestions, updatedQuestions, skippedCount };
}

export const NO_LESSON_FILTER_KEY = '__no_lesson__';

export function getAvailableLessonOptions(
  questions: Question[],
  subjectFilter: string
): { lessons: string[]; hasWithoutLesson: boolean } {
  const lessonSet = new Set<string>();
  let hasWithoutLesson = false;

  for (const q of questions) {
    if (subjectFilter !== 'all' && q.subject.trim() !== subjectFilter) continue;
    const lesson = (q.lesson || '').trim();
    if (lesson) {
      lessonSet.add(lesson);
    } else {
      hasWithoutLesson = true;
    }
  }

  return {
    lessons: Array.from(lessonSet).sort((a, b) =>
      a.localeCompare(b, ['km', 'en'], { sensitivity: 'base' })
    ),
    hasWithoutLesson,
  };
}

export function filterCandidateQuestionsForCategory(
  questions: Question[],
  targetCategoryId: string,
  subjectFilter: string,
  lessonFilter: string,
  canModify: (q: Question) => boolean = () => true
): Question[] {
  return questions.filter((q) => {
    if (q.categoryId === targetCategoryId) return false;
    if (!canModify(q)) return false;
    if (subjectFilter !== 'all' && q.subject.trim() !== subjectFilter) return false;
    const lesson = (q.lesson || '').trim();
    if (lessonFilter === NO_LESSON_FILTER_KEY) {
      return lesson === '';
    }
    if (lessonFilter !== 'all' && lesson !== lessonFilter) {
      return false;
    }
    return true;
  });
}

export function assignQuestionsToCategory(
  questions: Question[],
  questionIds: string[],
  targetCategoryId: string,
  canModify: (q: Question) => boolean = () => true,
  nowMs: number = Date.now()
): {
  questions: Question[];
  updatedQuestions: Question[];
  skippedCount: number;
} {
  const targetId = targetCategoryId.trim();
  const selectedSet = new Set(questionIds);
  if (!targetId || selectedSet.size === 0) {
    return { questions, updatedQuestions: [], skippedCount: 0 };
  }

  const updatedQuestions: Question[] = [];
  let skippedCount = 0;

  const nextQuestions = questions.map((q) => {
    if (!selectedSet.has(q.id)) return q;
    if (!canModify(q)) {
      skippedCount += 1;
      return q;
    }
    if (q.categoryId === targetId) return q;
    const updated: Question = {
      ...q,
      categoryId: targetId,
      updatedAtMs: nowMs,
    };
    updatedQuestions.push(updated);
    return updated;
  });

  return { questions: nextQuestions, updatedQuestions, skippedCount };
}

export function shuffleQuestions<T>(items: T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createShuffledOptionOrder(
  optionCount: number,
  rng: () => number = Math.random
): number[] {
  const indices = Array.from({ length: Math.max(0, optionCount) }, (_, idx) => idx);
  return shuffleQuestions(indices, rng);
}

export function applyOptionOrderToQuestion(
  question: Question,
  order?: number[]
): Question {
  if (
    question.type !== 'mcq' ||
    !order ||
    order.length !== question.options.length ||
    question.options.length <= 1
  ) {
    return question;
  }

  const seen = new Set<number>();
  for (const idx of order) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= question.options.length || seen.has(idx)) {
      return question;
    }
    seen.add(idx);
  }

  const options = order.map((origIdx) => question.options[origIdx]);
  const correctIndex =
    question.correctIndex >= 0 && question.correctIndex < question.options.length
      ? order.indexOf(question.correctIndex)
      : question.correctIndex;

  return {
    ...question,
    options,
    correctIndex,
  };
}

export function buildSessionOptionOrders(
  questions: Question[],
  shuffleOptions: boolean,
  rng: () => number = Math.random
): Record<string, number[]> {
  if (!shuffleOptions) return {};
  const orders: Record<string, number[]> = {};
  for (const q of questions) {
    if (q.type === 'mcq' && q.options.length > 1) {
      orders[q.id] = createShuffledOptionOrder(q.options.length, rng);
    }
  }
  return orders;
}

export function applySessionOptionOrders(
  questions: Question[],
  optionOrders?: Record<string, number[]>
): Question[] {
  if (!optionOrders) return questions;
  return questions.map((q) => applyOptionOrderToQuestion(q, optionOrders[q.id]));
}

export function resolveCanonicalQuestion(
  activeQuestion: Question,
  allQuestions: Question[]
): Question {
  return allQuestions.find((q) => q.id === activeQuestion.id) ?? activeQuestion;
}

export function updateQuestionInSessionList(
  sessionQuestions: Question[],
  updatedCanonical: Question,
  optionOrders?: Record<string, number[]>
): Question[] {
  const prepared =
    updatedCanonical.type === 'mcq' && optionOrders?.[updatedCanonical.id]
      ? applyOptionOrderToQuestion(updatedCanonical, optionOrders[updatedCanonical.id])
      : updatedCanonical;
  return sessionQuestions.map((q) => (q.id === updatedCanonical.id ? prepared : q));
}

export function canModifyQuestionRecord(
  question: Question,
  context: {
    uid: string | null;
    isAdmin: boolean;
    hasBankAccess: boolean;
    isInCloud: boolean;
  }
): boolean {
  if (!context.uid || !context.isInCloud) return true;
  if (context.isAdmin) return true;
  if (!context.hasBankAccess) return false;
  return !question.createdBy || question.createdBy === context.uid;
}

export function stepQuestionIndex(
  currentIndex: number,
  total: number,
  delta: -1 | 1
): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(total - 1, currentIndex + delta));
}

export function canGoPreviousQuestion(
  currentIndex: number,
  pageLocked = false
): boolean {
  return !pageLocked && currentIndex > 0;
}

export function canGoNextQuestion(
  currentIndex: number,
  total: number,
  pageLocked = false
): boolean {
  return !pageLocked && total > 0 && currentIndex < total - 1;
}

export function countAnsweredInMcqMap(
  questions: Question[],
  answers: Record<string, number>
): number {
  let count = 0;
  for (const q of questions) {
    if (typeof answers[q.id] === 'number') {
      count += 1;
    }
  }
  return count;
}

export function restoreMcqAnswersFromDraft(
  draft: Pick<SavedMcqSession, 'questionIds' | 'currentIndex' | 'selectedIdx' | 'answers'>
): Record<string, number> {
  if (draft.answers && Object.keys(draft.answers).length > 0) {
    return { ...draft.answers };
  }
  if (typeof draft.selectedIdx === 'number') {
    const qId = draft.questionIds[draft.currentIndex];
    if (qId) {
      return { [qId]: draft.selectedIdx };
    }
  }
  return {};
}

export function mergeShuffledMistakeOrder(
  currentOrderIds: string[],
  reviewQuestions: Question[],
  rng: () => number = Math.random
): Question[] {
  const byId = new Map(reviewQuestions.map((q) => [q.id, q]));
  const kept: Question[] = [];
  const keptIds = new Set<string>();

  for (const id of currentOrderIds) {
    const found = byId.get(id);
    if (found && !keptIds.has(id)) {
      kept.push(found);
      keptIds.add(id);
    }
  }

  const incoming = reviewQuestions.filter((q) => !keptIds.has(q.id));
  if (incoming.length === 0) return kept;
  return [...kept, ...shuffleQuestions(incoming, rng)];
}

export function buildReviewLaunchBatch(
  questions: Question[],
  rng: () => number = Math.random
): {
  mcqQuestions: Question[];
  penQuestions: Question[];
} {
  const mcqMistakes = questions.filter((q) => q.status === 'review' && q.type === 'mcq');
  const penMistakes = questions.filter((q) => q.status === 'review' && q.type === 'essay');
  return {
    mcqQuestions: shuffleQuestions(mcqMistakes, rng),
    penQuestions: shuffleQuestions(penMistakes, rng),
  };
}

export interface FilterQuestionsOptions {
  type?: QuestionType | 'all';
  subject?: string;
  gradeLevel?: string;
  categoryId?: string;
  status?: QuestionStatus | 'all';
  count?: number;
  rng?: () => number;
}

export function filterQuestions(
  questions: Question[],
  options: FilterQuestionsOptions
): Question[] {
  const {
    type = 'all',
    subject = 'all',
    gradeLevel = 'all',
    categoryId = 'all',
    status = 'all',
    count = 10,
    rng = Math.random,
  } = options;

  const filtered = questions.filter((q) => {
    if (type !== 'all' && q.type !== type) return false;
    if (subject !== 'all' && q.subject !== subject) return false;
    if (gradeLevel !== 'all' && (q.gradeLevel || '').trim() !== gradeLevel) return false;
    if (categoryId !== 'all' && q.categoryId !== categoryId) return false;
    if (status !== 'all' && q.status !== status) return false;
    return true;
  });

  const shuffled = shuffleQuestions(filtered, rng);
  return shuffled.slice(0, Math.max(1, count));
}

export function normalizeQuestionText(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function isDuplicateQuestion(
  questions: Question[],
  questionText: string,
  excludeQuestionId?: string
): boolean {
  const normalized = normalizeQuestionText(questionText);
  if (!normalized) return false;
  return questions.some(
    (q) => q.id !== excludeQuestionId && normalizeQuestionText(q.question) === normalized
  );
}

export function extractQuestionTimestamp(id: string): number | null {
  const match = id.match(/(?:^|_)(\d{12,15})(?:_|$)/);
  if (match) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const numMatch = id.match(/^q_(\d+)$/);
  if (numMatch) {
    // Deterministic baseline order for seeded sample questions q_101..q_112
    const seq = Number(numMatch[1]);
    if (Number.isFinite(seq)) return 1700000000000 + seq * 60000;
  }
  return null;
}

export function getQuestionCreatedAtMs(q: Question, fallbackIndex = 0): number {
  if (typeof q.createdAtMs === 'number' && Number.isFinite(q.createdAtMs)) {
    return q.createdAtMs;
  }
  return extractQuestionTimestamp(q.id) ?? 1700000000000 + fallbackIndex * 1000;
}

export function getQuestionUpdatedAtMs(q: Question, fallbackIndex = 0): number {
  if (typeof q.updatedAtMs === 'number' && Number.isFinite(q.updatedAtMs)) {
    return q.updatedAtMs;
  }
  return getQuestionCreatedAtMs(q, fallbackIndex);
}

export function formatQuestionDateLabel(timestampMs: number): string {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return '';
  const d = new Date(timestampMs);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function sortQuestions(
  questions: Question[],
  sortBy: 'newest' | 'oldest' | 'date_updated' | 'alpha_asc' | 'alpha_desc'
): Question[] {
  const indexed = questions.map((q, idx) => ({
    q,
    created: getQuestionCreatedAtMs(q, idx),
    updated: getQuestionUpdatedAtMs(q, idx),
  }));

  indexed.sort((a, b) => {
    if (sortBy === 'newest') {
      return b.created - a.created;
    }
    if (sortBy === 'oldest') {
      return a.created - b.created;
    }
    if (sortBy === 'date_updated') {
      return b.updated - a.updated;
    }
    const cmp = a.q.question.localeCompare(b.q.question, ['km', 'en'], {
      sensitivity: 'base',
    });
    return sortBy === 'alpha_asc' ? cmp : -cmp;
  });

  return indexed.map((item) => item.q);
}

export function hasExamPaperAnswerContent(paperAnswer?: ExamPaperAnswer): boolean {
  if (!paperAnswer || !paperAnswer.pageDrawings) return false;
  return Object.values(paperAnswer.pageDrawings).some(
    (src) => typeof src === 'string' && src.trim().length > 0
  );
}

export function isExamQuestionAnswered(
  question: Question,
  userAnswer: number | string | undefined,
  paperAnswer?: ExamPaperAnswer
): boolean {
  if (question.type === 'mcq') {
    return (
      typeof userAnswer === 'number' ||
      (typeof userAnswer === 'string' && userAnswer.trim() !== '')
    );
  }
  const hasText = typeof userAnswer === 'string' && userAnswer.trim().length > 0;
  return hasText || hasExamPaperAnswerContent(paperAnswer);
}

export function scoreMixedExam(
  examQuestions: Question[],
  answers: Record<string, number | string | undefined>,
  paperAnswers?: Record<string, ExamPaperAnswer>
): ExamResultSummary {
  let correctCount = 0;
  let wrongCount = 0;

  const details: ExamAnswerDetail[] = examQuestions.map((question) => {
    const userAnswer = answers[question.id];
    const paperAnswer = paperAnswers?.[question.id];
    let isCorrect = false;

    if (question.type === 'mcq') {
      const parsed =
        typeof userAnswer === 'number'
          ? userAnswer
          : typeof userAnswer === 'string' && userAnswer.trim() !== ''
            ? parseInt(userAnswer, 10)
            : NaN;
      isCorrect = !Number.isNaN(parsed) && parsed === question.correctIndex;
    } else {
      const hasText = typeof userAnswer === 'string' && userAnswer.trim().length > 0;
      isCorrect = hasText || hasExamPaperAnswerContent(paperAnswer);
    }

    if (isCorrect) {
      correctCount += 1;
    } else {
      wrongCount += 1;
    }

    return {
      question,
      userAnswer,
      ...(paperAnswer ? { paperAnswer } : {}),
      isCorrect,
    };
  });

  const totalQuestions = examQuestions.length;
  const percentage =
    totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

  return {
    totalQuestions,
    correctCount,
    wrongCount,
    percentage,
    details,
  };
}

export interface QuestionFormDraft {
  type: QuestionType;
  subject: string;
  lesson?: string;
  gradeLevel?: string;
  categoryId: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

export function validateQuestionInput(draft: QuestionFormDraft): string | null {
  if (!draft.question.trim()) {
    return 'សូមបញ្ចូលខ្លឹមសារសំណួរ!';
  }
  if (draft.type === 'mcq') {
    const emptyOption = draft.options.some((opt) => !opt.trim());
    if (emptyOption) {
      return 'សូមបំពេញជម្រើសចម្លើយទាំង ៤!';
    }
    if (draft.correctIndex < 0 || draft.correctIndex > 3) {
      return 'សូមជ្រើសរើសចម្លើយត្រឹមត្រូវ (ក-ឃ)!';
    }
  }
  return null;
}

export type AIPromptQuestionMode = QuestionType | 'both';
export type AIDocumentStrategy = 'extract-all' | 'generate-from-doc';

export interface AIPromptConfig {
  subject: string;
  topic: string;
  gradeLevel?: string;
  count: number;
  qtype: AIPromptQuestionMode;
  includeDocument?: boolean;
  documentAllQuestions?: boolean;
  documentStrategy?: AIDocumentStrategy;
  documentName?: string;
  documentContent?: string;
}

export function buildAIPrompt(config: AIPromptConfig): string {
  const subject = config.subject.trim() || 'ទូទៅ';
  const topic = config.topic.trim() || 'ទូទៅ';
  const gradeLevel = (config.gradeLevel || '').trim();
  const exampleGrade = gradeLevel || 'ថ្នាក់ទី ១២';
  const count = Math.max(1, Math.min(100, config.count || 5));

  const mcqExample = `{"type":"mcq","subject":"${subject}","lesson":"${topic}","gradeLevel":"${exampleGrade}","question":"សំណួរទី១...","options":["ជម្រើស ក","ជម្រើស ខ","ជម្រើស គ","ជម្រើស ឃ"],"correctIndex":0,"explanation":"ការពន្យល់លម្អិត..."}`;
  const essayExample = `{"type":"essay","subject":"${subject}","lesson":"${topic}","gradeLevel":"${exampleGrade}","question":"ប្រធានលំហាត់ទី១...","explanation":"អត្រាកំណែ និងដំណោះស្រាយគំរូលម្អិត..."}`;

  const formatExample =
    config.qtype === 'mcq'
      ? `[${mcqExample}]`
      : config.qtype === 'essay'
        ? `[${essayExample}]`
        : `[${mcqExample},${essayExample}]`;

  const gradeClause = gradeLevel ? ` សម្រាប់កម្រិត "${gradeLevel}"` : '';
  const typeInstruction =
    config.qtype === 'both'
      ? 'បង្កើតទាំងសំណួរពហុជ្រើសរើស ("type":"mcq") និងសំណួរសរសេរ ("type":"essay") ឱ្យសមស្របតាមខ្លឹមសារ'
      : config.qtype === 'mcq'
        ? 'បង្កើតជាសំណួរពហុជ្រើសរើស ("type":"mcq") មាន ៤ ជម្រើស (ក ខ គ ឃ)'
        : 'បង្កើតជាសំណួរសរសេរ ("type":"essay") ភ្ជាប់ជាមួយអត្រាកំណែ និងដំណោះស្រាយលម្អិត';

  if (config.includeDocument) {
    const docName = (config.documentName || '').trim();
    const docContent = (config.documentContent || '').trim();
    const allQuestions = config.documentAllQuestions !== false;
    const strategy: AIDocumentStrategy = config.documentStrategy ?? 'extract-all';

    const countClause = allQuestions
      ? 'ឱ្យគ្របដណ្តប់ខ្លឹមសារ/សំណួរទាំងអស់នៅក្នុងឯកសារទាំងស្រុង (កុំរំលងចំណុចសំខាន់ៗ ឬកំណត់ត្រឹម ៥ សំណួរឡើយ)'
      : `ចំនួន ${count} សំណួរ ដោយគ្របដណ្តប់ខ្លឹមសារសំខាន់ៗក្នុងឯកសារ`;

    const strategyClause =
      strategy === 'extract-all'
        ? 'សូមអាន និងវិភាគឯកសារទាំងអស់ខាងក្រោម/ដែលបានភ្ជាប់ រួចដកស្រង់ និងបង្កើតសំណួរ ព្រមទាំងចម្លើយត្រឹមត្រូវ និងការពន្យល់ឱ្យត្រូវតាមខ្លឹមសារដើមក្នុងឯកសារទាំងស្រុង។ ប្រសិនបើឯកសារមានសំណួរស្រាប់ សូមរក្សាខ្លឹមសារសំណួរទាំងនោះ និងបំពេញចម្លើយ-ការពន្យល់ឱ្យគ្រប់គ្រាន់។'
        : 'សូមអាន និងសិក្សាខ្លឹមសារមេរៀនក្នុងឯកសារទាំងអស់ខាងក្រោម/ដែលបានភ្ជាប់ រួចបង្កើតសំណួរ និងចម្លើយថ្មីៗឱ្យស្របតាមមេរៀនក្នុងឯកសារទាំងស្រុង។';

    const attachmentNote = docName
      ? `\nឯកសារយោង៖ "${docName}"${docContent ? '' : ' (សូមពិនិត្យមើលឯកសារដែលបានភ្ជាប់មកជាមួយសារនេះ)'}`
      : docContent
        ? ''
        : '\n(សូមអានឯកសារ PDF / Word / រូបភាព ដែលខ្ញុំភ្ជាប់មកជាមួយសារនេះឱ្យអស់ពីទំព័រដំបូងដល់ទំព័រចុងក្រោយ)';

    const embeddedDocBlock = docContent
      ? `\n\n--- ចាប់ផ្តើមខ្លឹមសារឯកសារ ---\n${docContent}\n--- បញ្ចប់ខ្លឹមសារឯកសារ ---`
      : '';

    return `សូមបង្កើតសំណួរ និងចម្លើយជាភាសាខ្មែរ ${countClause} សម្រាប់មុខវិជ្ជា "${subject}" ប្រធានបទ "${topic}"${gradeClause}។
${strategyClause}
${typeInstruction}។${attachmentNote}
សូមឆ្លើយតបជាទម្រង់ JSON Array សុទ្ធសាធ (កុំដាក់អក្សរពន្យល់ក្រៅពី JSON) តាមគំរូខាងក្រោម៖
${formatExample}${embeddedDocBlock}`;
  }

  return `សូមបង្កើតសំណួរត្រៀមប្រឡងជាភាសាខ្មែរ ចំនួន ${count} សំណួរ សម្រាប់មុខវិជ្ជា "${subject}" លើប្រធានបទ "${topic}"${gradeClause}។
${typeInstruction}។
សូមឆ្លើយតបជាទម្រង់ JSON Array សុទ្ធសាធ (កុំដាក់អក្សរពន្យល់ក្រៅពី JSON) តាមគំរូខាងក្រោម៖
${formatExample}`;
}

export function parseAIQuestionsJson(
  rawInput: string,
  defaultSubject: string,
  categoryId: string,
  existingQuestions: Question[],
  nowMs: number = Date.now(),
  defaultGradeLevel: string = ''
): { added: Question[]; duplicateCount: number } {
  const trimmed = rawInput.trim();
  const cleaned = trimmed
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  const parsed = JSON.parse(cleaned);
  const candidateList = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.questions)
      ? parsed.questions
      : null;

  if (!Array.isArray(candidateList)) {
    throw new Error('ទម្រង់ JSON មិនត្រឹមត្រូវទេ!');
  }

  const seenNormalized = new Set(
    existingQuestions.map((q) => normalizeQuestionText(q.question))
  );
  const added: Question[] = [];
  let duplicateCount = 0;

  candidateList.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const rec = item as Record<string, unknown>;
    const rawQuestion =
      typeof rec.question === 'string'
        ? rec.question
        : typeof rec.prompt === 'string'
          ? rec.prompt
          : '';
    const questionText = rawQuestion.trim();
    if (!questionText) return;

    const normalized = normalizeQuestionText(questionText);
    if (seenNormalized.has(normalized)) {
      duplicateCount += 1;
      return;
    }

    const type: QuestionType = rec.type === 'essay' ? 'essay' : 'mcq';
    const subject =
      typeof rec.subject === 'string' && rec.subject.trim()
        ? rec.subject.trim()
        : defaultSubject.trim() || 'ទូទៅ';

    let options: string[] = [];
    let correctIndex = -1;
    if (type === 'mcq') {
      options = Array.isArray(rec.options)
        ? rec.options.map((o) => String(o).trim()).filter(Boolean).slice(0, 4)
        : [];
      if (options.length < 2) return;
      const rawIdx =
        typeof rec.correctIndex === 'number'
          ? rec.correctIndex
          : typeof rec.correct === 'number'
            ? rec.correct
            : 0;
      correctIndex = rawIdx >= 0 && rawIdx < options.length ? rawIdx : 0;
    }

    seenNormalized.add(normalized);
    const rawLesson =
      typeof rec.lesson === 'string'
        ? rec.lesson.trim()
        : typeof rec.topic === 'string'
          ? rec.topic.trim()
          : '';
    const rawGradeLevel =
      typeof rec.gradeLevel === 'string'
        ? rec.gradeLevel.trim()
        : typeof rec.grade === 'string'
          ? rec.grade.trim()
          : defaultGradeLevel.trim();
    added.push({
      id: `q_ai_${nowMs}_${idx}`,
      type,
      subject,
      ...(rawLesson ? { lesson: rawLesson } : {}),
      ...(rawGradeLevel ? { gradeLevel: rawGradeLevel } : {}),
      categoryId,
      question: questionText,
      options,
      correctIndex,
      explanation: typeof rec.explanation === 'string' ? rec.explanation.trim() : '',
      status: 'unlearned',
      attempts: 0,
      correctCount: 0,
    });
  });

  if (added.length === 0 && duplicateCount === 0) {
    throw new Error('រកមិនឃើញសំណួរត្រឹមត្រូវក្នុង JSON ទេ!');
  }

  return { added, duplicateCount };
}

export interface ExcelQuestionRow {
  ID: string;
  Type: string;
  Subject: string;
  Lesson: string;
  GradeLevel: string;
  Category: string;
  Question: string;
  OptionA: string;
  OptionB: string;
  OptionC: string;
  OptionD: string;
  CorrectIndex: number;
  Explanation: string;
  Status: QuestionStatus;
  Attempts: number;
  CorrectCount: number;
}

export function buildExcelExportRows(
  questions: Question[],
  categories: Category[]
): ExcelQuestionRow[] {
  return questions.map((q) => {
    const cat = categories.find((c) => c.id === q.categoryId);
    return {
      ID: q.id,
      Type: q.type,
      Subject: q.subject,
      Lesson: q.lesson || '',
      GradeLevel: q.gradeLevel || '',
      Category: cat ? cat.name : 'ទូទៅ',
      Question: q.question,
      OptionA: q.options[0] || '',
      OptionB: q.options[1] || '',
      OptionC: q.options[2] || '',
      OptionD: q.options[3] || '',
      CorrectIndex: q.correctIndex,
      Explanation: q.explanation,
      Status: q.status,
      Attempts: q.attempts,
      CorrectCount: q.correctCount,
    };
  });
}

export function parseExcelQuestionRows(
  rows: Record<string, unknown>[],
  existingQuestions: Question[],
  existingCategories: Category[],
  nowMs: number = Date.now()
): {
  addedQuestions: Question[];
  addedCategories: Category[];
  duplicateCount: number;
} {
  const seenNormalized = new Set(
    existingQuestions.map((q) => normalizeQuestionText(q.question))
  );
  const workingCategories = [...existingCategories];
  const addedCategories: Category[] = [];
  const addedQuestions: Question[] = [];
  let duplicateCount = 0;

  rows.forEach((row, idx) => {
    const rawQuestion = row.Question !== undefined ? String(row.Question).trim() : '';
    if (!rawQuestion) return;

    const normalized = normalizeQuestionText(rawQuestion);
    if (seenNormalized.has(normalized)) {
      duplicateCount += 1;
      return;
    }

    let catId = workingCategories[0]?.id || 'cat_1';
    const rawCat = row.Category !== undefined ? String(row.Category).trim() : '';
    if (rawCat) {
      let existingCat = workingCategories.find((c) => c.name === rawCat);
      if (!existingCat) {
        existingCat = { id: `cat_xl_${nowMs}_${idx}`, name: rawCat };
        workingCategories.push(existingCat);
        addedCategories.push(existingCat);
      }
      catId = existingCat.id;
    }

    const type: QuestionType =
      String(row.Type || '').toLowerCase() === 'essay' ? 'essay' : 'mcq';
    const options =
      type === 'mcq'
        ? [row.OptionA ?? '', row.OptionB ?? '', row.OptionC ?? '', row.OptionD ?? ''].map(
            (v) => String(v)
          )
        : [];
    const parsedCorrect = Number(row.CorrectIndex);
    const correctIndex =
      type === 'mcq'
        ? Number.isFinite(parsedCorrect) && parsedCorrect >= 0 && parsedCorrect <= 3
          ? Math.floor(parsedCorrect)
          : 0
        : -1;

    const rawStatus = String(row.Status || '');
    const status: QuestionStatus =
      rawStatus === 'learned' || rawStatus === 'review' || rawStatus === 'unlearned'
        ? rawStatus
        : 'unlearned';

    seenNormalized.add(normalized);
    const rawLesson = row.Lesson ? String(row.Lesson).trim() : '';
    const rawGradeLevel = row.GradeLevel
      ? String(row.GradeLevel).trim()
      : row['កម្រិតថ្នាក់']
        ? String(row['កម្រិតថ្នាក់']).trim()
        : '';
    addedQuestions.push({
      id: `q_xl_${nowMs}_${idx}`,
      type,
      subject: row.Subject ? String(row.Subject).trim() : 'ទូទៅ',
      ...(rawLesson ? { lesson: rawLesson } : {}),
      ...(rawGradeLevel ? { gradeLevel: rawGradeLevel } : {}),
      categoryId: catId,
      question: rawQuestion,
      options,
      correctIndex,
      explanation: row.Explanation ? String(row.Explanation) : '',
      status,
      attempts: Math.max(0, Number(row.Attempts) || 0),
      correctCount: Math.max(0, Number(row.CorrectCount) || 0),
    });
  });

  return { addedQuestions, addedCategories, duplicateCount };
}

// ==================== SAFE SCIENTIFIC MATH PARSER (NO EVAL) ====================

type MathToken =
  | { kind: 'number'; value: number }
  | { kind: 'op'; value: '+' | '-' | '*' | '/' | '%' }
  | { kind: 'paren'; value: '(' | ')' };

function tokenizeMathExpression(raw: string): MathToken[] {
  const normalized = raw
    .replace(/Math\.PI/g, String(Math.PI))
    .replace(/π/g, String(Math.PI))
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/\s+/g, '');

  if (!normalized) {
    throw new Error('Empty expression');
  }

  const tokens: MathToken[] = [];
  let i = 0;

  while (i < normalized.length) {
    const ch = normalized[i];

    if ((ch >= '0' && ch <= '9') || ch === '.') {
      let numStr = '';
      let dotCount = 0;
      while (
        i < normalized.length &&
        ((normalized[i] >= '0' && normalized[i] <= '9') ||
          normalized[i] === '.' ||
          normalized[i] === 'e' ||
          normalized[i] === 'E' ||
          ((normalized[i] === '+' || normalized[i] === '-') &&
            i > 0 &&
            (normalized[i - 1] === 'e' || normalized[i - 1] === 'E')))
      ) {
        if (normalized[i] === '.') {
          dotCount += 1;
          if (dotCount > 1) throw new Error('Invalid number');
        }
        numStr += normalized[i];
        i += 1;
      }
      const value = Number(numStr);
      if (!Number.isFinite(value)) throw new Error('Invalid number');
      tokens.push({ kind: 'number', value });
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '%') {
      tokens.push({ kind: 'op', value: ch });
      i += 1;
      continue;
    }

    if (ch === '(' || ch === ')') {
      tokens.push({ kind: 'paren', value: ch });
      i += 1;
      continue;
    }

    throw new Error(`Unsupported character: ${ch}`);
  }

  return tokens;
}

export function evaluateMathExpression(expr: string): number {
  const tokens = tokenizeMathExpression(expr);
  let cursor = 0;

  const peek = (): MathToken | undefined => tokens[cursor];
  const consume = (): MathToken => {
    const tok = tokens[cursor];
    cursor += 1;
    return tok;
  };

  function parseExpression(): number {
    let left = parseTerm();
    while (true) {
      const tok = peek();
      if (tok?.kind === 'op' && (tok.value === '+' || tok.value === '-')) {
        consume();
        const right = parseTerm();
        left = tok.value === '+' ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  }

  function parseTerm(): number {
    let left = parseUnary();
    while (true) {
      const tok = peek();
      if (
        tok?.kind === 'op' &&
        (tok.value === '*' || tok.value === '/' || tok.value === '%')
      ) {
        consume();
        const right = parseUnary();
        if (tok.value === '*') left *= right;
        else if (tok.value === '/') {
          if (right === 0) throw new Error('Division by zero');
          left /= right;
        } else {
          if (right === 0) throw new Error('Modulo by zero');
          left %= right;
        }
      } else {
        break;
      }
    }
    return left;
  }

  function parseUnary(): number {
    const tok = peek();
    if (tok?.kind === 'op' && (tok.value === '+' || tok.value === '-')) {
      consume();
      const val = parseUnary();
      return tok.value === '-' ? -val : val;
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    const tok = peek();
    if (!tok) throw new Error('Unexpected end of expression');

    if (tok.kind === 'number') {
      consume();
      return tok.value;
    }

    if (tok.kind === 'paren' && tok.value === '(') {
      consume();
      const val = parseExpression();
      const closeTok = consume();
      if (!closeTok || closeTok.kind !== 'paren' || closeTok.value !== ')') {
        throw new Error('Missing closing parenthesis');
      }
      return val;
    }

    throw new Error('Unexpected token');
  }

  const result = parseExpression();
  if (cursor !== tokens.length || !Number.isFinite(result)) {
    throw new Error('Invalid expression');
  }

  return Math.round(result * 1e10) / 1e10;
}

export type ScientificFunc = 'sin' | 'cos' | 'tan' | 'sqrt' | 'sq' | 'log' | 'ln';

export function evaluateMathFunc(
  fn: ScientificFunc,
  currentExpr: string
): { result: number; inputValue: number } {
  const inputValue = currentExpr.trim() ? evaluateMathExpression(currentExpr) : 0;
  let res = 0;

  if (fn === 'sin') res = Math.sin((inputValue * Math.PI) / 180);
  else if (fn === 'cos') res = Math.cos((inputValue * Math.PI) / 180);
  else if (fn === 'tan') res = Math.tan((inputValue * Math.PI) / 180);
  else if (fn === 'sqrt') {
    if (inputValue < 0) throw new Error('Negative square root');
    res = Math.sqrt(inputValue);
  } else if (fn === 'sq') {
    res = Math.pow(inputValue, 2);
  } else if (fn === 'log') {
    if (inputValue <= 0) throw new Error('Non-positive logarithm');
    res = Math.log10(inputValue);
  } else if (fn === 'ln') {
    if (inputValue <= 0) throw new Error('Non-positive natural logarithm');
    res = Math.log(inputValue);
  }

  if (!Number.isFinite(res)) {
    throw new Error('Invalid math result');
  }

  return {
    inputValue,
    result: Math.round(res * 1e10) / 1e10,
  };
}
