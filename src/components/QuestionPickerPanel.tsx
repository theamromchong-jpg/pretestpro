import React, { useMemo, useState } from 'react';
import { CheckSquare, ListChecks, Search, Shuffle, Square } from 'lucide-react';
import type { Category, Question } from '../types/exam';

export type QuestionSelectionMode = 'auto' | 'manual';

interface QuestionPickerPanelProps {
  mode: QuestionSelectionMode;
  onModeChange: (mode: QuestionSelectionMode) => void;
  candidateQuestions: Question[];
  selectedIds: string[];
  onChangeSelectedIds: (ids: string[]) => void;
  categories: Category[];
  accentColor?: 'blue' | 'purple' | 'indigo';
}

export const QuestionPickerPanel: React.FC<QuestionPickerPanelProps> = ({
  mode,
  onModeChange,
  candidateQuestions,
  selectedIds,
  onChangeSelectedIds,
  categories,
  accentColor = 'blue',
}) => {
  const [search, setSearch] = useState('');

  const filteredCandidates = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return candidateQuestions;
    return candidateQuestions.filter(
      (q) =>
        q.question.toLowerCase().includes(needle) ||
        q.subject.toLowerCase().includes(needle) ||
        (q.gradeLevel || '').toLowerCase().includes(needle) ||
        (q.lesson || '').toLowerCase().includes(needle)
    );
  }, [candidateQuestions, search]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const activeBtnClass =
    accentColor === 'purple'
      ? 'bg-purple-600 text-white shadow-sm'
      : accentColor === 'indigo'
        ? 'bg-indigo-600 text-white shadow-sm'
        : 'bg-blue-600 text-white shadow-sm';

  const toggleId = (id: string) => {
    if (selectedSet.has(id)) {
      onChangeSelectedIds(selectedIds.filter((item) => item !== id));
    } else {
      onChangeSelectedIds([...selectedIds, id]);
    }
  };

  const selectAllVisible = () => {
    const next = [...selectedIds];
    const existing = new Set(next);
    for (const q of filteredCandidates) {
      if (!existing.has(q.id)) {
        next.push(q.id);
        existing.add(q.id);
      }
    }
    onChangeSelectedIds(next);
  };

  return (
    <div className="mb-6 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2 rounded-2xl bg-slate-100 dark:bg-slate-700/60">
        <span className="text-xs font-bold text-slate-600 dark:text-slate-300 px-2">
          របៀបជ្រើសរើសសំណួរ៖
        </span>
        <div className="grid grid-cols-2 gap-1.5 flex-1 sm:max-w-md">
          <button
            type="button"
            onClick={() => onModeChange('auto')}
            aria-pressed={mode === 'auto'}
            className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
              mode === 'auto'
                ? activeBtnClass
                : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700'
            }`}
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>រើសស្វ័យប្រវត្តិ</span>
          </button>
          <button
            type="button"
            onClick={() => onModeChange('manual')}
            aria-pressed={mode === 'manual'}
            className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
              mode === 'manual'
                ? activeBtnClass
                : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700'
            }`}
          >
            <ListChecks className="w-3.5 h-3.5" />
            <span>ជ្រើសរើសមួយៗតាមចិត្ត</span>
          </button>
        </div>
      </div>

      {mode === 'manual' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 p-3.5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2">
            <div className="relative w-full sm:flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ស្វែងរកសំណួរដើម្បីជ្រើសរើស..."
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-xs outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto justify-between sm:justify-end">
              <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 tabular-nums">
                បានជ្រើស {selectedIds.length} សំណួរ
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={selectAllVisible}
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 hover:bg-slate-100 text-xs font-semibold flex items-center gap-1"
                >
                  <CheckSquare className="w-3.5 h-3.5" />
                  <span>ជ្រើសទាំងអស់</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeSelectedIds([])}
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 hover:bg-slate-100 text-xs font-semibold flex items-center gap-1"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>សម្អាត</span>
                </button>
              </div>
            </div>
          </div>

          {filteredCandidates.length === 0 ? (
            <p className="text-center text-xs text-slate-500 py-4">
              រកមិនឃើញសំណួរតាមតម្រងបច្ចុប្បន្នទេ។
            </p>
          ) : (
            <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
              {filteredCandidates.map((q) => {
                const isSelected = selectedSet.has(q.id);
                const orderIdx = selectedIds.indexOf(q.id);
                const catName =
                  categories.find((c) => c.id === q.categoryId)?.name || 'ទូទៅ';

                return (
                  <label
                    key={q.id}
                    className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition ${
                      isSelected
                        ? 'bg-blue-50/90 dark:bg-blue-900/30 border-blue-400 dark:border-blue-600'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleId(q.id)}
                      className="mt-1 w-4 h-4 rounded text-blue-600 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                        {orderIdx >= 0 && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-600 text-white tabular-nums">
                            #{orderIdx + 1}
                          </span>
                        )}
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                          {q.subject}
                        </span>
                        {q.gradeLevel && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300">
                            {q.gradeLevel}
                          </span>
                        )}
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300">
                          {catName}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-300">
                          {q.type === 'mcq' ? 'MCQ' : 'សរសេរ'}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-slate-800 dark:text-slate-100 line-clamp-2">
                        {q.question}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
