import type { Question } from '../types/exam';
import { normalizeQuestionText } from './examLogic';

export type AIPromptTemplateId = 'standard' | 'mcq_distractors';
export type DistractorDifficulty = 'easy' | 'medium' | 'hard';

export interface McqSeedItem {
  id: string;
  question: string;
  correctAnswer: string;
}

export interface McqDistractorPromptConfig {
  subject: string;
  topic: string;
  gradeLevel?: string;
  items: McqSeedItem[];
  difficulty: DistractorDifficulty;
  optionCount?: 3 | 4;
  shuffleOptions?: boolean;
  includeExplanation?: boolean;
}

export interface ParsedDistractorPreviewItem {
  questionObj: Question;
  sourceMatched: boolean;
  correctAnswerOriginal?: string;
  warnings: string[];
}

export interface DistractorImportResult {
  added: Question[];
  previews: ParsedDistractorPreviewItem[];
  duplicateCount: number;
  skippedCount: number;
  warnings: string[];
}

export const DISTRACTOR_DIFFICULTY_META: Record<
  DistractorDifficulty,
  { label: string; shortLabel: string; hint: string; promptInstruction: string }
> = {
  easy: {
    label: 'ងាយ (ស្រដៀងល្មម)',
    shortLabel: 'ងាយ',
    hint: 'ចម្លើយបន្លំនៅក្នុងប្រធានបទដូចគ្នា តែងាយបែងចែក',
    promptInstruction:
      'បង្កើតចម្លើយបន្លំកម្រិតងាយ-មធ្យម ដែលស្ថិតក្នុងប្រធានបទដូចគ្នា មានទម្រង់ និងប្រវែងស្រដៀងចម្លើយត្រឹមត្រូវ ប៉ុន្តែអ្នកចេះមេរៀនមូលដ្ឋានអាចញែកដាច់បាន។',
  },
  medium: {
    label: 'មធ្យម (ស្រដៀងប្រហាក់ប្រហែល)',
    shortLabel: 'មធ្យម',
    hint: 'ស្រដៀងទាំងន័យ ប្រវែង និងឯកតា ផ្អែកលើកំហុសទូទៅរបស់សិស្ស',
    promptInstruction:
      'បង្កើតចម្លើយបន្លំកម្រិតមធ្យម ដែលស្រដៀងចម្លើយត្រឹមត្រូវទាំងទម្រង់ ប្រវែង ឯកតា ឬប្រភេទលេខ/គំនិត ដោយផ្អែកលើកំហុសដែលសិស្សតែងភាន់ច្រឡំជាញឹកញាប់។',
  },
  hard: {
    label: 'ពិបាក (ស្រដៀងខ្លាំង/បន្លំជិតស្និទ្ធ)',
    shortLabel: 'ពិបាក',
    hint: 'ស្រដៀងខ្លាំងបំផុត សម្រាប់វិញ្ញាសាប្រកួតប្រជែង ឬប្រឡងបាក់ឌុប',
    promptInstruction:
      'បង្កើតចម្លើយបន្លំកម្រិតពិបាក និងស្រដៀងខ្លាំងបំផុតជាមួយចម្លើយត្រឹមត្រូវ (ទម្រង់ វេយ្យាករណ៍ ប្រវែង ឯកតា ឬតម្លៃលេខជិតគ្នា) ដែលទាមទារការយល់ដឹងច្បាស់លាស់ទើបជ្រើសរើសត្រូវ ប៉ុន្តែត្រូវធានាថាមានតែចម្លើយដើមប៉ុណ្ណោះដែលត្រឹមត្រូវពិតប្រាកដ ១០០%។',
  },
};

export function createEmptySeedItem(seedId?: string): McqSeedItem {
  return {
    id: seedId || `seed_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    question: '',
    correctAnswer: '',
  };
}

export function getValidSeedItems(items: McqSeedItem[]): McqSeedItem[] {
  return items
    .map((item) => ({
      ...item,
      question: item.question.trim(),
      correctAnswer: item.correctAnswer.trim(),
    }))
    .filter((item) => item.question.length > 0 && item.correctAnswer.length > 0);
}

function normalizeAnswerKey(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function stripLeadingQuestionNumber(line: string): string {
  return line
    .trim()
    .replace(/^(?:(?:សំណួរ|លំហាត់|Q|Question)\s*)?[0-9០-៩]+[\s.)៖:\-–—]+\s*/i, (match) => {
      // Preserve math/numeric questions if the whole prefix was just a bare number with no separator
      return /^[0-9០-៩]+[.)៖:\-–—]\s+/.test(match) || /^(?:សំណួរ|លំហាត់|Q|Question)/i.test(match)
        ? ''
        : match;
    })
    .replace(/^[-•*]\s+/, '')
    .trim();
}

function stripLeadingOptionPrefix(option: string, protectedAnswer?: string): string {
  const trimmed = option.trim();
  if (
    protectedAnswer &&
    normalizeAnswerKey(trimmed) === normalizeAnswerKey(protectedAnswer)
  ) {
    return trimmed;
  }
  const stripped = trimmed
    .replace(/^(?:[កខគឃង]|[A-Ea-e]|[1-5១-៥])\s*[.)៖:\-]\s+/, '')
    .trim();
  return stripped || trimmed;
}

/**
 * Extracts a JSON payload cleanly from raw AI output, stripping markdown code fences
 * and any conversational text before/after the JSON array or object.
 */
export function extractJsonPayload(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';

  // Prefer fenced JSON block if present
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fencedMatch && fencedMatch[1]?.trim()) {
    return fencedMatch[1].trim();
  }

  const firstBracket = trimmed.indexOf('[');
  const lastBracket = trimmed.lastIndexOf(']');
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');

  // If an array appears before an object (or no object), slice array
  if (
    firstBracket !== -1 &&
    lastBracket > firstBracket &&
    (firstBrace === -1 || firstBracket < firstBrace)
  ) {
    return trimmed.slice(firstBracket, lastBracket + 1).trim();
  }

  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1).trim();
  }

  return trimmed;
}

/**
 * Parses bulk pasted Q&A seed text into structured { question, correctAnswer } pairs.
 * Supports:
 * - JSON array of { question, correctAnswer } (exported draft format)
 * - Pipe-separated lines: `សំណួរ | ចម្លើយត្រឹមត្រូវ`
 * - Tab-separated lines (Excel/Google Sheets copy-paste): `សំណួរ\tចម្លើយត្រឹមត្រូវ`
 * - Labeled pairs (single-line or multi-line): `សំណួរ: ...` / `ចម្លើយ: ...`, `Q: ...` / `A: ...`
 */
export function parseBulkMcqSeedText(
  rawText: string
): Array<{ question: string; correctAnswer: string }> {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  const results: Array<{ question: string; correctAnswer: string }> = [];
  const seen = new Set<string>();

  const pushUnique = (questionRaw: string, answerRaw: string) => {
    const question = questionRaw.trim();
    const correctAnswer = answerRaw.trim();
    if (!question || !correctAnswer) return;
    const key = normalizeQuestionText(question);
    if (seen.has(key)) return;
    seen.add(key);
    results.push({ question, correctAnswer });
  };

  // 1) Try JSON format first (supports re-importing exported draft JSON)
  if (trimmed.startsWith('[') || trimmed.startsWith('{') || trimmed.startsWith('```')) {
    try {
      const parsed = JSON.parse(extractJsonPayload(trimmed));
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.items)
          ? parsed.items
          : Array.isArray(parsed?.questions)
            ? parsed.questions
            : null;
      if (Array.isArray(list)) {
        list.forEach((entry) => {
          if (!entry || typeof entry !== 'object') return;
          const rec = entry as Record<string, unknown>;
          const q =
            typeof rec.question === 'string'
              ? rec.question
              : typeof rec.prompt === 'string'
                ? rec.prompt
                : '';
          let a =
            typeof rec.correctAnswer === 'string'
              ? rec.correctAnswer
              : typeof rec.answer === 'string'
                ? rec.answer
                : '';
          if (
            !a &&
            Array.isArray(rec.options) &&
            typeof rec.correctIndex === 'number' &&
            rec.options[rec.correctIndex] !== undefined
          ) {
            a = String(rec.options[rec.correctIndex]);
          }
          pushUnique(q, a);
        });
        if (results.length > 0) return results;
      }
    } catch {
      // Fall through to line-based parsing
    }
  }

  // 2) Line-based parsing
  const lines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const qPrefixRe = /^(?:[0-9០-៩]+[.)]\s*)?(?:សំណួរ(?:\s*ទី\s*[0-9០-៩]+)?|Question|Q)\s*[:៖\-–—]\s*(.+)$/i;
  const aPrefixRe = /^(?:ចម្លើយត្រឹមត្រូវ|ចម្លើយ|Correct\s*Answer|Answer|Ans|A)\s*[:៖\-–—]\s*(.+)$/i;

  let pendingQuestion = '';

  for (const line of lines) {
    // Check inline pipe delimiter first: "Question | Answer"
    if (line.includes('|')) {
      const parts = line.split('|');
      if (parts.length >= 2) {
        const q = stripLeadingQuestionNumber(parts[0]).replace(
          /^(?:សំណួរ|Question|Q)\s*[:៖\-–—]\s*/i,
          ''
        );
        const a = parts
          .slice(1)
          .join('|')
          .trim()
          .replace(/^(?:ចម្លើយត្រឹមត្រូវ|ចម្លើយ|Correct\s*Answer|Answer|Ans|A)\s*[:៖\-–—]\s*/i, '');
        if (q && a) {
          if (pendingQuestion) pendingQuestion = '';
          pushUnique(q, a);
          continue;
        }
      }
    }

    // Check Excel/Sheets tab delimiter: "Question\tAnswer"
    if (line.includes('\t')) {
      const parts = line.split('\t').map((p) => p.trim()).filter(Boolean);
      if (parts.length >= 2) {
        const q = stripLeadingQuestionNumber(parts[0]);
        const a = parts.slice(1).join(' ').trim();
        if (q && a) {
          if (pendingQuestion) pendingQuestion = '';
          pushUnique(q, a);
          continue;
        }
      }
    }

    const qMatch = line.match(qPrefixRe);
    if (qMatch && qMatch[1]) {
      pendingQuestion = qMatch[1].trim();
      continue;
    }

    const aMatch = line.match(aPrefixRe);
    if (aMatch && aMatch[1] && pendingQuestion) {
      pushUnique(pendingQuestion, aMatch[1]);
      pendingQuestion = '';
      continue;
    }

    // Fallback arrow separator: "Question => Answer" or "Question -> Answer"
    const arrowParts = line.split(/\s*(?:=>|->|→)\s*/);
    if (arrowParts.length === 2 && arrowParts[0].trim() && arrowParts[1].trim()) {
      pushUnique(stripLeadingQuestionNumber(arrowParts[0]), arrowParts[1]);
      pendingQuestion = '';
    }
  }

  return results;
}

/**
 * Generates a high-precision Khmer prompt instructing Gemini/ChatGPT to create
 * realistic, similar-looking MCQ distractors for each user-supplied question & correct answer.
 */
export function buildMcqDistractorPrompt(config: McqDistractorPromptConfig): string {
  const subject = config.subject.trim() || 'ទូទៅ';
  const topic = config.topic.trim() || 'ទូទៅ';
  const gradeLevel = (config.gradeLevel || '').trim();
  const exampleGrade = gradeLevel || 'ថ្នាក់ទី ១២';
  const optionCount: 3 | 4 = config.optionCount === 3 ? 3 : 4;
  const distractorCount = optionCount - 1;
  const shuffleOptions = config.shuffleOptions !== false;
  const includeExplanation = config.includeExplanation !== false;
  const diffMeta = DISTRACTOR_DIFFICULTY_META[config.difficulty] || DISTRACTOR_DIFFICULTY_META.medium;

  const validItems = getValidSeedItems(config.items);
  const seedPayload = validItems.map((item, index) => ({
    no: index + 1,
    question: item.question,
    correctAnswer: item.correctAnswer,
  }));

  const gradeClause = gradeLevel ? ` សម្រាប់កម្រិត "${gradeLevel}"` : '';
  const optionLabels = optionCount === 3 ? 'ក, ខ, គ' : 'ក, ខ, គ, ឃ';
  const exampleOptions =
    optionCount === 3
      ? '["ចម្លើយបន្លំ ១","ចម្លើយត្រឹមត្រូវដើម","ចម្លើយបន្លំ ២"]'
      : '["ចម្លើយបន្លំ ១","ចម្លើយត្រឹមត្រូវដើម","ចម្លើយបន្លំ ២","ចម្លើយបន្លំ ៣"]';

  const explanationRule = includeExplanation
    ? `\n- បន្ថែម "explanation" ជាភាសាខ្មែរពន្យល់ខ្លីៗ និងច្បាស់លាស់ថាហេតុអ្វីចម្លើយនោះត្រឹមត្រូវ។`
    : `\n- ដាក់ "explanation": ""។`;

  const shuffleRule = shuffleOptions
    ? `\n- លាយលំដាប់ទីតាំងចម្លើយត្រឹមត្រូវដោយចៃដន្យនៅក្នុង index 0 ដល់ ${optionCount - 1} (កុំដាក់ចម្លើយត្រឹមត្រូវនៅទីតាំងដដែលគ្រប់សំណួរ) ហើយកំណត់ "correctIndex" ឱ្យត្រូវតាមទីតាំងពិតប្រាកដនៃចម្លើយត្រឹមត្រូវក្នុង "options"។`
    : `\n- រៀបលំដាប់ជម្រើសចម្លើយឱ្យសមស្រប និងកំណត់ "correctIndex" ឱ្យត្រូវតាមទីតាំងពិតប្រាកដនៃចម្លើយត្រឹមត្រូវក្នុង "options"។`;

  const seedSection =
    seedPayload.length > 0
      ? JSON.stringify(seedPayload, null, 2)
      : JSON.stringify(
          [
            {
              no: 1,
              question: '[បញ្ចូលសំណួរទី ១ របស់អ្នកនៅទីនេះ]',
              correctAnswer: '[បញ្ចូលចម្លើយត្រឹមត្រូវទី ១]',
            },
          ],
          null,
          2
        );

  const explanationExampleField = includeExplanation
    ? ',"explanation":"ការពន្យល់ខ្លីៗថាហេតុអ្វីចម្លើយនេះត្រឹមត្រូវ..."'
    : ',"explanation":""';

  return `អ្នកជាគ្រូជំនាញរៀបចំវិញ្ញាសាប្រឡងពហុជ្រើសរើស (MCQ) ជាភាសាខ្មែរ។
ខ្ញុំមានសំណួរ និងចម្លើយត្រឹមត្រូវស្រាប់សម្រាប់មុខវិជ្ជា "${subject}" ប្រធានបទ "${topic}"${gradeClause}។
ភារកិច្ចរបស់អ្នក៖ សូមបង្កើតចម្លើយបន្លំ (distractors) ចំនួន ${distractorCount} បន្ថែមលើចម្លើយត្រឹមត្រូវដើម ដើម្បីឱ្យសំណួរនីមួយៗក្លាយជាសំណួរពហុជ្រើសរើសពេញលេញមាន ${optionCount} ជម្រើស (${optionLabels})។

ច្បាប់សំខាន់ៗដែលត្រូវគោរពដាច់ខាត៖
1. រក្សាខ្លឹមសារ "question" និងអត្ថបទ "correctAnswer" ដើមឱ្យដូចបេះបិទ ១០០% (កុំកែពាក្យ កុំបន្ថែមលេខខាងមុខ កុំប្តូរឯកតា)។
2. ${diffMeta.promptInstruction}
3. ចម្លើយបន្លំទាំង ${distractorCount} ត្រូវតែខុសគ្នាទាំងស្រុង មិនជាន់គ្នា និងមិនជាន់ជាមួយចម្លើយត្រឹមត្រូវ។
4. ហាមប្រើជម្រើសបែប "ទាំងអស់ខាងលើ", "គ្មានចម្លើយត្រឹមត្រូវ" ឬ "ក និង ខ ត្រឹមត្រូវ" លើកលែងតែចម្លើយដើមតម្រូវ។
5. កុំដាក់សញ្ញា "ក)", "ខ)", "A." នៅខាងមុខអត្ថបទជម្រើស។${shuffleRule}${explanationRule}
6. ត្រូវបំពេញគ្រប់ ${seedPayload.length > 0 ? `${seedPayload.length} ` : ''}សំណួរទាំងអស់ កុំរំលងសំណួរណាមួយឡើយ។

សូមឆ្លើយតបជាទម្រង់ JSON Array សុទ្ធសាធ (កុំដាក់អក្សរពន្យល់ក្រៅពី JSON) តាមគំរូនេះ៖
[{"type":"mcq","subject":"${subject}","lesson":"${topic}","gradeLevel":"${exampleGrade}","question":"សំណួរដើម","options":${exampleOptions},"correctIndex":1,"correctAnswer":"ចម្លើយត្រឹមត្រូវដើម"${explanationExampleField}}]

បញ្ជីសំណួរ និងចម្លើយត្រឹមត្រូវដើម៖
${seedSection}`;
}

export function buildDistractorDraftExportJson(params: {
  subject: string;
  topic: string;
  gradeLevel?: string;
  difficulty: DistractorDifficulty;
  optionCount: 3 | 4;
  items: McqSeedItem[];
}): string {
  const validItems = getValidSeedItems(params.items);
  return JSON.stringify(
    {
      format: 'smart-exam-prep-mcq-seed-v1',
      subject: params.subject.trim() || 'ទូទៅ',
      topic: params.topic.trim() || 'ទូទៅ',
      gradeLevel: (params.gradeLevel || '').trim(),
      difficulty: params.difficulty,
      optionCount: params.optionCount,
      exportedAt: new Date().toISOString(),
      items: validItems.map(({ question, correctAnswer }) => ({
        question,
        correctAnswer,
      })),
    },
    null,
    2
  );
}

export interface ParseAIDistractorOptions {
  defaultSubject: string;
  defaultLesson?: string;
  defaultGradeLevel?: string;
  categoryId: string;
  existingQuestions: Question[];
  seedItems?: McqSeedItem[];
  expectedOptionCount?: 3 | 4;
  nowMs?: number;
}

/**
 * Parses AI output for MCQ distractor generation into complete Question objects.
 * Defensively handles:
 * - Both complete MCQ `{ options, correctIndex }` and `{ correctAnswer, distractors }` shapes
 * - Accidental conversational text or markdown fences around JSON
 * - Re-aligning `correctIndex` to the exact original `correctAnswer` even if AI mis-indexed
 * - Deduplicating options and flagging incomplete or mismatched items in preview
 */
export function parseAIDistractorResponse(
  rawInput: string,
  options: ParseAIDistractorOptions
): DistractorImportResult {
  const jsonPayload = extractJsonPayload(rawInput);
  if (!jsonPayload) {
    throw new Error('សូមបិទភ្ជាប់លទ្ធផល JSON ពី AI ជាមុនសិន!');
  }

  const parsed = JSON.parse(jsonPayload);
  const candidateList = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.questions)
      ? parsed.questions
      : Array.isArray(parsed?.items)
        ? parsed.items
        : null;

  if (!Array.isArray(candidateList)) {
    throw new Error('ទម្រង់ JSON មិនត្រឹមត្រូវទេ!');
  }

  const nowMs = options.nowMs ?? Date.now();
  const validSeeds = getValidSeedItems(options.seedItems || []);
  const seedByQuestion = new Map<string, McqSeedItem>();
  validSeeds.forEach((s) => seedByQuestion.set(normalizeQuestionText(s.question), s));

  const seenNormalized = new Set(
    options.existingQuestions.map((q) => normalizeQuestionText(q.question))
  );
  const added: Question[] = [];
  const previews: ParsedDistractorPreviewItem[] = [];
  const globalWarnings: string[] = [];
  let duplicateCount = 0;
  let skippedCount = 0;

  candidateList.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') {
      skippedCount += 1;
      return;
    }

    const rec = entry as Record<string, unknown>;
    const rawQuestion =
      typeof rec.question === 'string'
        ? rec.question
        : typeof rec.prompt === 'string'
          ? rec.prompt
          : '';
    let questionText = rawQuestion.trim();

    // Match against user's original seed item by normalized text first, or index fallback
    let matchedSeed = questionText
      ? seedByQuestion.get(normalizeQuestionText(questionText))
      : undefined;
    if (
      !matchedSeed &&
      validSeeds.length > 0 &&
      candidateList.length === validSeeds.length &&
      validSeeds[idx]
    ) {
      matchedSeed = validSeeds[idx];
    }

    const itemWarnings: string[] = [];

    if (!questionText && matchedSeed) {
      questionText = matchedSeed.question;
    }
    if (!questionText) {
      skippedCount += 1;
      return;
    }

    const normalizedQ = normalizeQuestionText(questionText);
    if (seenNormalized.has(normalizedQ)) {
      duplicateCount += 1;
      return;
    }

    const declaredCorrect =
      typeof rec.correctAnswer === 'string'
        ? rec.correctAnswer.trim()
        : typeof rec.answer === 'string'
          ? rec.answer.trim()
          : '';

    const authoritativeCorrect = matchedSeed?.correctAnswer || declaredCorrect;

    // Collect options from either `options` or `correctAnswer + distractors`
    let rawOptions: string[] = [];
    if (Array.isArray(rec.options)) {
      rawOptions = rec.options.map((o) => String(o ?? '').trim()).filter(Boolean);
    } else if (Array.isArray(rec.distractors)) {
      const distractors = rec.distractors
        .map((o) => String(o ?? '').trim())
        .filter(Boolean);
      rawOptions = authoritativeCorrect
        ? [authoritativeCorrect, ...distractors]
        : distractors;
    }

    // Strip accidental "ក) " / "A. " prefixes without harming exact answer match
    const cleanedOptions: string[] = [];
    const seenOptionKeys = new Set<string>();
    for (const opt of rawOptions) {
      const cleanOpt = stripLeadingOptionPrefix(opt, authoritativeCorrect);
      const optKey = normalizeAnswerKey(cleanOpt);
      if (!optKey || seenOptionKeys.has(optKey)) continue;
      seenOptionKeys.add(optKey);
      cleanedOptions.push(cleanOpt);
    }

    let finalOptions = cleanedOptions.slice(0, 4);
    let correctIndex = -1;

    if (authoritativeCorrect) {
      const targetKey = normalizeAnswerKey(authoritativeCorrect);
      correctIndex = finalOptions.findIndex((o) => normalizeAnswerKey(o) === targetKey);

      if (correctIndex === -1) {
        // Fallback: check AI's declared correctIndex if matchedSeed wasn't present
        if (
          typeof rec.correctIndex === 'number' &&
          rec.correctIndex >= 0 &&
          rec.correctIndex < finalOptions.length &&
          !matchedSeed
        ) {
          correctIndex = rec.correctIndex;
        } else {
          // Insert original correct answer so the question stays faithful
          if (finalOptions.length >= 4) {
            finalOptions[finalOptions.length - 1] = authoritativeCorrect;
            correctIndex = finalOptions.length - 1;
          } else {
            finalOptions = [...finalOptions, authoritativeCorrect];
            correctIndex = finalOptions.length - 1;
          }
          itemWarnings.push('បានបញ្ចូលចម្លើយត្រឹមត្រូវដើមឡើងវិញដោយស្វ័យប្រវត្តិ');
        }
      } else if (
        matchedSeed &&
        finalOptions[correctIndex] !== matchedSeed.correctAnswer
      ) {
        finalOptions[correctIndex] = matchedSeed.correctAnswer;
      }
    } else if (
      typeof rec.correctIndex === 'number' &&
      rec.correctIndex >= 0 &&
      rec.correctIndex < finalOptions.length
    ) {
      correctIndex = rec.correctIndex;
    } else {
      correctIndex = 0;
      itemWarnings.push('AI មិនបានបញ្ជាក់ទីតាំងចម្លើយត្រឹមត្រូវ សូមពិនិត្យមុននាំចូល');
    }

    if (finalOptions.length < 2) {
      skippedCount += 1;
      globalWarnings.push(`រំលងសំណួរ "${questionText.slice(0, 40)}..." ព្រោះមានជម្រើសតិចជាង ២`);
      return;
    }

    const expectedCount = options.expectedOptionCount ?? 4;
    if (finalOptions.length < expectedCount) {
      itemWarnings.push(
        `មានជម្រើសត្រឹមតែ ${finalOptions.length}/${expectedCount} (ជម្រើសស្ទួនត្រូវបានដកចេញ)`
      );
    }

    // If question came from a seed item and text slightly drifted, preserve original wording
    if (matchedSeed && normalizeQuestionText(questionText) !== normalizeQuestionText(matchedSeed.question)) {
      questionText = matchedSeed.question;
      itemWarnings.push('បានរក្សាខ្លឹមសារសំណួរដើម');
    }

    seenNormalized.add(normalizeQuestionText(questionText));

    const subject =
      typeof rec.subject === 'string' && rec.subject.trim()
        ? rec.subject.trim()
        : options.defaultSubject.trim() || 'ទូទៅ';
    const rawLesson =
      typeof rec.lesson === 'string' && rec.lesson.trim()
        ? rec.lesson.trim()
        : typeof rec.topic === 'string' && rec.topic.trim()
          ? rec.topic.trim()
          : (options.defaultLesson || '').trim();
    const rawGradeLevel =
      typeof rec.gradeLevel === 'string' && rec.gradeLevel.trim()
        ? rec.gradeLevel.trim()
        : typeof rec.grade === 'string' && rec.grade.trim()
          ? rec.grade.trim()
          : (options.defaultGradeLevel || '').trim();

    const questionObj: Question = {
      id: `q_ai_${nowMs}_${idx}`,
      type: 'mcq',
      subject,
      ...(rawLesson ? { lesson: rawLesson } : {}),
      ...(rawGradeLevel ? { gradeLevel: rawGradeLevel } : {}),
      categoryId: options.categoryId,
      question: questionText,
      options: finalOptions,
      correctIndex,
      explanation: typeof rec.explanation === 'string' ? rec.explanation.trim() : '',
      status: 'unlearned',
      attempts: 0,
      correctCount: 0,
    };

    added.push(questionObj);
    previews.push({
      questionObj,
      sourceMatched: Boolean(matchedSeed),
      correctAnswerOriginal: matchedSeed?.correctAnswer || declaredCorrect || undefined,
      warnings: itemWarnings,
    });
  });

  if (added.length === 0 && duplicateCount === 0) {
    throw new Error('រកមិនឃើញសំណួរពហុចម្លើយត្រឹមត្រូវក្នុង JSON ទេ!');
  }

  return {
    added,
    previews,
    duplicateCount,
    skippedCount,
    warnings: globalWarnings,
  };
}
