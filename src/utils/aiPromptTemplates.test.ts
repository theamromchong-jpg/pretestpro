import test from 'node:test';
import assert from 'node:assert/strict';
import type { Question } from '../types/exam';
import {
  buildDistractorDraftExportJson,
  buildMcqDistractorPrompt,
  extractJsonPayload,
  parseAIDistractorResponse,
  parseBulkMcqSeedText,
} from './aiPromptTemplates.ts';

const EXISTING_QUESTIONS: Question[] = [
  {
    id: 'ex_1',
    type: 'mcq',
    subject: 'គណិតវិទ្យា',
    categoryId: 'cat_1',
    question: 'តើ 1 + 1 ស្មើប៉ុន្មាន?',
    options: ['1', '2', '3', '4'],
    correctIndex: 1,
    explanation: '1 + 1 = 2',
    status: 'learned',
    attempts: 1,
    correctCount: 1,
  },
];

test('parseBulkMcqSeedText parses pipe, tab, Khmer Q/A, English Q/A, arrow, and deduplicates', () => {
  const raw = `
1. តើទីក្រុងភ្នំពេញស្ថិតនៅប្រទេសណា? | កម្ពុជា
តើទឹកដាំពុះនៅសីតុណ្ហភាពប៉ុន្មាន?\t100°C
សំណួរ: តើផែនដីវិលជុំវិញអ្វី?
ចម្លើយត្រឹមត្រូវ: ព្រះអាទិត្យ
Q: 2x = 10, x = ?
A: 5
តើទីក្រុងភ្នំពេញស្ថិតនៅប្រទេសណា? | កម្ពុជា
តើនិមិត្តសញ្ញាទឹកគឺជាអ្វី? => H2O
`;

  const parsed = parseBulkMcqSeedText(raw);
  assert.equal(parsed.length, 5);
  assert.deepEqual(parsed[0], {
    question: 'តើទីក្រុងភ្នំពេញស្ថិតនៅប្រទេសណា?',
    correctAnswer: 'កម្ពុជា',
  });
  assert.deepEqual(parsed[1], {
    question: 'តើទឹកដាំពុះនៅសីតុណ្ហភាពប៉ុន្មាន?',
    correctAnswer: '100°C',
  });
  assert.deepEqual(parsed[2], {
    question: 'តើផែនដីវិលជុំវិញអ្វី?',
    correctAnswer: 'ព្រះអាទិត្យ',
  });
  assert.deepEqual(parsed[3], {
    question: '2x = 10, x = ?',
    correctAnswer: '5',
  });
  assert.deepEqual(parsed[4], {
    question: 'តើនិមិត្តសញ្ញាទឹកគឺជាអ្វី?',
    correctAnswer: 'H2O',
  });
});

test('buildDistractorDraftExportJson round-trips cleanly through parseBulkMcqSeedText', () => {
  const json = buildDistractorDraftExportJson({
    subject: 'រូបវិទ្យា',
    topic: 'ចលនាត្រង់',
    gradeLevel: 'ថ្នាក់ទី ១០',
    difficulty: 'hard',
    optionCount: 4,
    items: [
      { id: '1', question: 'តើឯកតាល្បឿនជាអ្វី?', correctAnswer: 'm/s' },
      { id: '2', question: '  ', correctAnswer: 'ignored' },
      { id: '3', question: 'តើឯកតាសំទុះជាអ្វី?', correctAnswer: 'm/s²' },
    ],
  });

  const roundTrip = parseBulkMcqSeedText(json);
  assert.deepEqual(roundTrip, [
    { question: 'តើឯកតាល្បឿនជាអ្វី?', correctAnswer: 'm/s' },
    { question: 'តើឯកតាសំទុះជាអ្វី?', correctAnswer: 'm/s²' },
  ]);
});

test('buildMcqDistractorPrompt includes verbatim seeds, difficulty, option count, and schema', () => {
  const prompt = buildMcqDistractorPrompt({
    subject: 'គីមីវិទ្យា',
    topic: 'អាតូម',
    gradeLevel: 'ថ្នាក់ទី ៩',
    difficulty: 'hard',
    optionCount: 4,
    shuffleOptions: true,
    includeExplanation: true,
    items: [
      { id: 's1', question: 'តើនិមិត្តសញ្ញាអុកស៊ីសែនគឺអ្វី?', correctAnswer: 'O' },
    ],
  });

  assert.match(prompt, /គីមីវិទ្យា/);
  assert.match(prompt, /អាតូម/);
  assert.match(prompt, /ថ្នាក់ទី ៩/);
  assert.match(prompt, /តើនិមិត្តសញ្ញាអុកស៊ីសែនគឺអ្វី\?/);
  assert.match(prompt, /"correctAnswer": "O"/);
  assert.match(prompt, /ចំនួន 3/);
  assert.match(prompt, /៤ ជម្រើស|4 ជម្រើស/);
  assert.match(prompt, /ស្រដៀងខ្លាំង/);
  assert.match(prompt, /explanation/);

  const threeOptPrompt = buildMcqDistractorPrompt({
    subject: 'ប្រវត្តិវិទ្យា',
    topic: 'អង្គរ',
    difficulty: 'easy',
    optionCount: 3,
    shuffleOptions: false,
    includeExplanation: false,
    items: [{ id: 's2', question: 'តើប្រាសាទអង្គរវត្តនៅខេត្តណា?', correctAnswer: 'សៀមរាប' }],
  });
  assert.match(threeOptPrompt, /ចំនួន 2/);
  assert.match(threeOptPrompt, /ក, ខ, គ/);
  assert.match(threeOptPrompt, /"explanation": ""/);
});

test('extractJsonPayload handles conversational wrappers and markdown code fences', () => {
  const wrapped = `នេះជាលទ្ធផលរបស់អ្នក៖\n\`\`\`json\n[{"question":"A?","options":["1","2"]}]\n\`\`\`\nសូមអរគុណ!`;
  assert.equal(extractJsonPayload(wrapped), '[{"question":"A?","options":["1","2"]}]');

  const prose = `Here is your JSON: [{"question":"B?","options":["x","y"]}] Enjoy!`;
  assert.equal(extractJsonPayload(prose), '[{"question":"B?","options":["x","y"]}]');
});

test('parseAIDistractorResponse aligns correctIndex to original seed answer and supports distractors field', () => {
  const seedItems = [
    { id: 's1', question: 'តើ 2x + 4 = 10 នោះ x ស្មើប៉ុន្មាន?', correctAnswer: '3' },
    { id: 's2', question: 'តើទឹកដាំពុះនៅសីតុណ្ហភាពប៉ុន្មាន?', correctAnswer: '100°C' },
  ];

  // First item deliberately has wrong correctIndex (0 instead of 2) and option prefixes ("ក) ")
  // Second item uses separate `distractors` array format
  // Third item is a duplicate of an existing question in the bank
  const aiResponse = `
  \`\`\`json
  [
    {
      "type": "mcq",
      "question": "តើ 2x + 4 = 10 នោះ x ស្មើប៉ុន្មាន?",
      "options": ["ក) 2", "ខ) 4", "គ) 3", "ឃ) 5"],
      "correctIndex": 0,
      "explanation": "2x = 6 => x = 3"
    },
    {
      "question": "តើទឹកដាំពុះនៅសីតុណ្ហភាពប៉ុន្មាន?",
      "correctAnswer": "100°C",
      "distractors": ["90°C", "95°C", "105°C"],
      "explanation": "នៅសម្ពាធធម្មតា ទឹកដាំពុះនៅ 100°C"
    },
    {
      "question": "តើ 1 + 1 ស្មើប៉ុន្មាន?",
      "options": ["1", "2", "3", "4"],
      "correctIndex": 1
    }
  ]
  \`\`\`
  `;

  const result = parseAIDistractorResponse(aiResponse, {
    defaultSubject: 'គណិតវិទ្យា',
    defaultLesson: 'សមីការ',
    defaultGradeLevel: 'ថ្នាក់ទី ៨',
    categoryId: 'cat_mcq',
    existingQuestions: EXISTING_QUESTIONS,
    seedItems,
    expectedOptionCount: 4,
    nowMs: 5000,
  });

  assert.equal(result.added.length, 2);
  assert.equal(result.duplicateCount, 1);
  assert.equal(result.skippedCount, 0);

  // Item 1: prefixes stripped and correctIndex realigned to index 2 ("3")
  assert.deepEqual(result.added[0].options, ['2', '4', '3', '5']);
  assert.equal(result.added[0].correctIndex, 2);
  assert.equal(result.added[0].categoryId, 'cat_mcq');
  assert.equal(result.added[0].subject, 'គណិតវិទ្យា');
  assert.equal(result.added[0].lesson, 'សមីការ');
  assert.equal(result.added[0].gradeLevel, 'ថ្នាក់ទី ៨');
  assert.equal(result.previews[0].sourceMatched, true);

  // Item 2: merged from distractors array
  assert.deepEqual(result.added[1].options, ['100°C', '90°C', '95°C', '105°C']);
  assert.equal(result.added[1].correctIndex, 0);
});

test('parseAIDistractorResponse restores missing original correctAnswer and warns on duplicate distractors', () => {
  const seedItems = [
    { id: 's1', question: 'តើរាជធានីកម្ពុជាគឺជាទីក្រុងណា?', correctAnswer: 'ភ្នំពេញ' },
  ];

  const aiResponse = JSON.stringify([
    {
      question: 'តើរាជធានីកម្ពុជាគឺជាទីក្រុងណា?',
      options: ['សៀមរាប', 'បាត់ដំបង', 'បាត់ដំបង', 'កំពត'],
      correctIndex: 0,
    },
  ]);

  const result = parseAIDistractorResponse(aiResponse, {
    defaultSubject: 'ភូមិវិទ្យា',
    categoryId: 'cat_1',
    existingQuestions: [],
    seedItems,
    expectedOptionCount: 4,
    nowMs: 9000,
  });

  assert.equal(result.added.length, 1);
  assert.equal(result.added[0].options[result.added[0].correctIndex], 'ភ្នំពេញ');
  assert.equal(result.added[0].options.length, 4);
  assert.ok(result.previews[0].warnings.length > 0);
});
