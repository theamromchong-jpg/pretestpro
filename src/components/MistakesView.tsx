import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle,
  Edit2,
  Play,
  RotateCw,
  Shuffle,
} from 'lucide-react';
import type { Category, Question, ToastKind } from '../types/exam';
import { mergeShuffledMistakeOrder } from '../utils/examLogic';
import { EditQuestionModal } from './EditQuestionModal';

interface MistakesViewProps {
  questions: Question[];
  categories: Category[];
  onRetrySingle: (question: Question) => void;
  onPracticeAllMistakes: () => void;
  onResolveMistake: (questionId: string) => void;
  onEditQuestion?: (updated: Question) => void;
  canEditQuestion?: (q: Question) => boolean;
  onNotify?: (message: string, kind: ToastKind) => void;
}

export const MistakesView: React.FC<MistakesViewProps> = ({
  questions,
  categories,
  onRetrySingle,
  onPracticeAllMistakes,
  onResolveMistake,
  onEditQuestion,
  canEditQuestion,
  onNotify,
}) => {
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);

  const reviewQuestions = useMemo(
    () => questions.filter((q) => q.status === 'review'),
    [questions]
  );

  const [orderedIds, setOrderedIds] = useState<string[]>(() =>
    mergeShuffledMistakeOrder(
      [],
      questions.filter((q) => q.status === 'review')
    ).map((q) => q.id)
  );

  useEffect(() => {
    setOrderedIds((prev) =>
      mergeShuffledMistakeOrder(prev, reviewQuestions).map((q) => q.id)
    );
  }, [reviewQuestions]);

  const mistakes = useMemo(() => {
    const byId = new Map(reviewQuestions.map((q) => [q.id, q]));
    const resolved = orderedIds
      .map((id) => byId.get(id))
      .filter((q): q is Question => Boolean(q));
    return resolved.length === reviewQuestions.length ? resolved : reviewQuestions;
  }, [orderedIds, reviewQuestions]);

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-800 p-6 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2">
            <AlertCircle className="w-6 h-6 text-rose-500" />
            <span>បញ្ជីសំណួរត្រូវរំលឹកឡើងវិញ (Mistakes Review)</span>
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            ប្រមូលផ្តុំសំណួរដែលធ្លាប់ធ្វើខុស ឬមិនទាន់ស្ទាត់ ដើម្បីហាត់ធ្វើឡើងវិញឱ្យច្បាស់លាស់
          </p>
          <span className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/30 px-2.5 py-1 rounded-lg">
            <Shuffle className="w-3.5 h-3.5 shrink-0" />
            <span>ចម្រុះសំណួរ និងជម្រើសចម្លើយ QCM ដោយស្វ័យប្រវត្តិ</span>
          </span>
        </div>

        {mistakes.length > 0 && (
          <button
            type="button"
            onClick={onPracticeAllMistakes}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm shadow transition flex items-center justify-center gap-2 shrink-0"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>ហាត់ធ្វើសំណួរខុសទាំងអស់</span>
          </button>
        )}
      </div>

      {mistakes.length === 0 ? (
        <div className="bg-white dark:bg-slate-800 p-10 rounded-3xl border border-slate-200 dark:border-slate-700 text-center">
          <div className="w-14 h-14 rounded-2xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 mx-auto flex items-center justify-center mb-3">
            <CheckCircle className="w-8 h-8" />
          </div>
          <h3 className="font-bold text-lg">
            អស្ចារ្យ! មិនមានសំណួរខុសដែលត្រូវរំលឹកទេ
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            អ្នកបានធ្វើសំណួរទាំងអស់យ៉ាងស្ទាត់ជំនាញ។
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {mistakes.map((q, idx) => (
            <div
              key={q.id}
              className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 tabular-nums">
                      #{idx + 1}
                    </span>
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-lg bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400">
                      {q.subject}
                    </span>
                    {q.gradeLevel && (
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300">
                        {q.gradeLevel}
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-slate-400 shrink-0">
                    {q.type === 'mcq' ? 'ពហុជ្រើសរើស' : 'សរសេរតាមប៊ិក'}
                  </span>
                </div>
                <p className="font-bold text-sm leading-relaxed">{q.question}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => onRetrySingle(q)}
                  className="flex-1 py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>ហាត់ធ្វើឡើងវិញ</span>
                </button>
                {onEditQuestion && (
                  <button
                    type="button"
                    onClick={() => {
                      if (canEditQuestion && !canEditQuestion(q)) {
                        onNotify?.(
                          'អាចកែសម្រួលបានតែសំណួរដែលអ្នកជាអ្នកបង្កើត ឬ Admin ប៉ុណ្ណោះ!',
                          'warning'
                        );
                        return;
                      }
                      setEditingQuestion(q);
                    }}
                    title="កែសម្រួលសំណួរ និងចម្លើយ"
                    className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-blue-50 dark:bg-slate-700 dark:hover:bg-blue-900/40 text-slate-700 hover:text-blue-700 dark:text-slate-200 dark:hover:text-blue-300 text-xs font-bold transition flex items-center gap-1 whitespace-nowrap"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>កែសម្រួល</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onResolveMistake(q.id)}
                  title="យល់ច្បាស់ហើយ ដកចេញ"
                  className="px-3 py-2 rounded-xl bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition flex items-center gap-1 whitespace-nowrap"
                >
                  <Check className="w-4 h-4" />
                  <span>យល់ច្បាស់ហើយ</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <EditQuestionModal
        question={editingQuestion}
        allQuestions={questions}
        categories={categories}
        subtitle="កែសម្រួលសំណួរ ចម្លើយ ឬការពន្យល់ ដោយរក្សាទុកទៅឃ្លាំងសំណួរភ្លាមៗ"
        onClose={() => setEditingQuestion(null)}
        onSave={(updated) => {
          onEditQuestion?.(updated);
          setEditingQuestion(null);
        }}
        onNotify={(msg, kind) => onNotify?.(msg, kind)}
      />
    </div>
  );
};
