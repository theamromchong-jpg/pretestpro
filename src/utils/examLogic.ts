import type {
  Category,
  ExamAnswerDetail,
  ExamResultSummary,
  Question,
  QuestionStatus,
  QuestionType,
} from '../types/exam';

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

export function getUniqueSubjects(questions: Question[]): string[] {
  const set = new Set<string>();
  for (const q of questions) {
    if (q.subject && q.subject.trim()) {
      set.add(q.subject.trim());
    }
  }
  return Array.from(set);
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

export function shuffleQuestions<T>(items: T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface FilterQuestionsOptions {
  type?: QuestionType | 'all';
  subject?: string;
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
    categoryId = 'all',
    status = 'all',
    count = 10,
    rng = Math.random,
  } = options;

  const filtered = questions.filter((q) => {
    if (type !== 'all' && q.type !== type) return false;
    if (subject !== 'all' && q.subject !== subject) return false;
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

export function scoreMixedExam(
  examQuestions: Question[],
  answers: Record<string, number | string | undefined>
): ExamResultSummary {
  let correctCount = 0;
  let wrongCount = 0;

  const details: ExamAnswerDetail[] = examQuestions.map((question) => {
    const userAnswer = answers[question.id];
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
      isCorrect = typeof userAnswer === 'string' && userAnswer.trim().length > 0;
    }

    if (isCorrect) {
      correctCount += 1;
    } else {
      wrongCount += 1;
    }

    return {
      question,
      userAnswer,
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

export interface AIPromptConfig {
  subject: string;
  topic: string;
  count: number;
  qtype: QuestionType;
}

export function buildAIPrompt(config: AIPromptConfig): string {
  const subject = config.subject.trim() || 'ទូទៅ';
  const topic = config.topic.trim() || 'ទូទៅ';
  const count = Math.max(1, Math.min(30, config.count || 5));

  const formatExample =
    config.qtype === 'mcq'
      ? `[{"type":"mcq","subject":"${subject}","question":"សំណួរទី១...","options":["ជម្រើស ក","ជម្រើស ខ","ជម្រើស គ","ជម្រើស ឃ"],"correctIndex":0,"explanation":"ការពន្យល់លម្អិត..."}]`
      : `[{"type":"essay","subject":"${subject}","question":"ប្រធានលំហាត់ទី១...","explanation":"អត្រាកំណែ និងដំណោះស្រាយគំរូលម្អិត..."}]`;

  return `សូមបង្កើតសំណួរត្រៀមប្រឡងជាភាសាខ្មែរ ចំនួន ${count} សំណួរ សម្រាប់មុខវិជ្ជា "${subject}" លើប្រធានបទ "${topic}"។
សូមឆ្លើយតបជាទម្រង់ JSON Array សុទ្ធសាធ (កុំដាក់អក្សរពន្យល់ក្រៅពី JSON) តាមគំរូខាងក្រោម៖
${formatExample}`;
}

export function parseAIQuestionsJson(
  rawInput: string,
  defaultSubject: string,
  categoryId: string,
  existingQuestions: Question[],
  nowMs: number = Date.now()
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
    added.push({
      id: `q_ai_${nowMs}_${idx}`,
      type,
      subject,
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
    addedQuestions.push({
      id: `q_xl_${nowMs}_${idx}`,
      type,
      subject: row.Subject ? String(row.Subject).trim() : 'ទូទៅ',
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
