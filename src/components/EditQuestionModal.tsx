import React, { useEffect, useState } from 'react';
import { Save, X } from 'lucide-react';
import type { Category, Question, QuestionDifficulty, QuestionType, ToastKind } from '../types/exam';
import {
  getUniqueGradeLevels,
  isDuplicateQuestion,
  validateQuestionInput,
} from '../utils/examLogic';
import { GradeLevelField } from './GradeLevelField';

interface EditQuestionModalProps {
  question: Question | null;
  allQuestions: Question[];
  categories: Category[];
  lockType?: boolean;
  subtitle?: string;
  onClose: () => void;
  onSave: (updated: Question) => void;
  onNotify: (message: string, kind: ToastKind) => void;
}

export const EditQuestionModal: React.FC<EditQuestionModalProps> = ({
  question,
  allQuestions,
  categories,
  lockType = false,
  subtitle,
  onClose,
  onSave,
  onNotify,
}) => {
  const [type, setType] = useState<QuestionType>('mcq');
  const [subject, setSubject] = useState('');
  const [gradeLevel, setGradeLevel] = useState('');
  const [lesson, setLesson] = useState('');
  const [categoryId, setCategoryId] = useState('cat_1');
  const [prompt, setPrompt] = useState('');
  const [options, setOptions] = useState<[string, string, string, string]>(['', '', '', '']);
  const [correctIndex, setCorrectIndex] = useState(0);
  const [explanation, setExplanation] = useState('');
  const [difficulty, setDifficulty] = useState<'' | QuestionDifficulty>('');

  useEffect(() => {
    if (!question) return;
    setType(question.type);
    setSubject(question.subject);
    setGradeLevel(question.gradeLevel || '');
    setLesson(question.lesson || '');
    setCategoryId(
      categories.some((c) => c.id === question.categoryId)
        ? question.categoryId
        : categories[0]?.id || 'cat_1'
    );
    setPrompt(question.question);
    setOptions([
      question.options[0] || '',
      question.options[1] || '',
      question.options[2] || '',
      question.options[3] || '',
    ]);
    setCorrectIndex(question.type === 'mcq' ? Math.max(0, question.correctIndex) : 0);
    setExplanation(question.explanation || '');
    setDifficulty(question.difficulty || '');
  }, [question, categories]);

  useEffect(() => {
    if (!question) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [question, onClose]);

  if (!question) return null;

  const existingGrades = getUniqueGradeLevels(allQuestions);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveType = lockType ? question.type : type;
    const subjectVal = subject.trim() || 'ទូទៅ';
    const targetCatId = categories.some((c) => c.id === categoryId)
      ? categoryId
      : categories[0]?.id || 'cat_1';

    const validationErr = validateQuestionInput({
      type: effectiveType,
      subject: subjectVal,
      categoryId: targetCatId,
      question: prompt,
      options,
      correctIndex: effectiveType === 'mcq' ? correctIndex : -1,
      explanation,
    });
    if (validationErr) {
      onNotify(validationErr, 'warning');
      return;
    }

    if (isDuplicateQuestion(allQuestions, prompt, question.id)) {
      onNotify('មានសំណួរដូចគ្នានេះរួចហើយនៅក្នុងឃ្លាំង!', 'warning');
      return;
    }

    const cleanLesson = lesson.trim();
    const cleanGrade = gradeLevel.trim().slice(0, 80);
    onSave({
      ...question,
      type: effectiveType,
      subject: subjectVal,
      gradeLevel: cleanGrade || undefined,
      lesson: cleanLesson || undefined,
      categoryId: targetCatId,
      question: prompt.trim(),
      options: effectiveType === 'mcq' ? options.map((o) => o.trim()) : [],
      correctIndex: effectiveType === 'mcq' ? correctIndex : -1,
      explanation: explanation.trim(),
      difficulty: difficulty || undefined,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-question-title"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 select-text touch-auto"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 select-text touch-auto"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-700 pb-3">
          <div>
            <h3 id="edit-question-title" className="font-bold text-lg">
              កែសម្រួលសំណួរ និងចម្លើយ
            </h3>
            {subtitle && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="បិទផ្ទាំងកែសម្រួល"
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="edit-q-type" className="block text-xs font-semibold mb-1">
              ប្រភេទសំណួរ
            </label>
            <select
              id="edit-q-type"
              value={type}
              disabled={lockType}
              onChange={(e) => setType(e.target.value as QuestionType)}
              className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none disabled:opacity-60"
            >
              <option value="mcq">ពហុជ្រើសរើស (MCQ)</option>
              <option value="essay">សំណួរសរសេរ (Pen/Essay)</option>
            </select>
            {lockType && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                ប្រភេទសំណួរត្រូវបានរក្សាទុកដូចដើមពេលកំពុងអនុវត្ត
              </p>
            )}
          </div>
          <div>
            <label htmlFor="edit-q-subject" className="block text-xs font-semibold mb-1">
              មុខវិជ្ជា
            </label>
            <input
              id="edit-q-subject"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
            />
          </div>
          <GradeLevelField
            id="edit-q-grade"
            label="កម្រិតថ្នាក់"
            value={gradeLevel}
            onChange={setGradeLevel}
            existingGrades={existingGrades}
          />
          <div>
            <label htmlFor="edit-q-lesson" className="block text-xs font-semibold mb-1">
              មេរៀន / ប្រធានបទ
            </label>
            <input
              id="edit-q-lesson"
              type="text"
              value={lesson}
              onChange={(e) => setLesson(e.target.value)}
              placeholder="ឧ. លីមីត និងដេរីវេ"
              className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
            />
          </div>
          <div>
            <label htmlFor="edit-q-category" className="block text-xs font-semibold mb-1">
              ប្រភេទវិញ្ញាសា
            </label>
            <select
              id="edit-q-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="edit-q-difficulty" className="block text-xs font-semibold mb-1">
              កម្រិតលំបាក (ប្រឡងប្រជែង)
            </label>
            <select
              id="edit-q-difficulty"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as '' | QuestionDifficulty)}
              className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
            >
              <option value="">ស្វ័យប្រវត្តិ (តាមស្ថិតិឆ្លើយ)</option>
              <option value="easy">ងាយ (វគ្គជម្រុះ)</option>
              <option value="medium">មធ្យម (៨ នាក់ចុងក្រោយ)</option>
              <option value="hard">ពិបាក (ពាក់កណ្តាល / ផ្តាច់ព្រ័ត្រ)</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="edit-q-prompt" className="block text-xs font-semibold mb-1">
            ខ្លឹមសារសំណួរ
          </label>
          <textarea
            id="edit-q-prompt"
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
          />
        </div>

        {type === 'mcq' && (
          <div className="space-y-2.5">
            <span className="block text-xs font-semibold">
              ជម្រើសចម្លើយ (ជ្រើសរើសចម្លើយត្រឹមត្រូវខាងឆ្វេង)
            </span>
            {(['ក', 'ខ', 'គ', 'ឃ'] as const).map((khLabel, i) => (
              <div key={khLabel} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="edit-q-correct"
                  checked={correctIndex === i}
                  onChange={() => setCorrectIndex(i)}
                  aria-label={`ជម្រើសត្រឹមត្រូវ ${khLabel}`}
                  className="w-4 h-4 text-blue-600"
                />
                <input
                  type="text"
                  value={options[i]}
                  onChange={(e) => {
                    const next: [string, string, string, string] = [...options];
                    next[i] = e.target.value;
                    setOptions(next);
                  }}
                  placeholder={`ជម្រើស ${khLabel}`}
                  className="flex-1 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
                />
              </div>
            ))}
          </div>
        )}

        <div>
          <label htmlFor="edit-q-explanation" className="block text-xs font-semibold mb-1">
            ការពន្យល់ចម្លើយ / អត្រាកំណែគំរូ
          </label>
          <textarea
            id="edit-q-explanation"
            rows={3}
            value={explanation}
            onChange={(e) => setExplanation(e.target.value)}
            className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-sm font-bold"
          >
            បោះបង់
          </button>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold flex items-center gap-1.5 shadow-sm"
          >
            <Save className="w-4 h-4" />
            <span>រក្សាទុកការកែសម្រួល</span>
          </button>
        </div>
      </form>
    </div>
  );
};
