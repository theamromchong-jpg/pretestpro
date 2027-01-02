import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Download,
  ListPlus,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ToastKind } from '../types/exam';
import {
  DISTRACTOR_DIFFICULTY_META,
  type DistractorDifficulty,
  type McqSeedItem,
  buildDistractorDraftExportJson,
  createEmptySeedItem,
  getValidSeedItems,
  parseBulkMcqSeedText,
} from '../utils/aiPromptTemplates';

interface McqDistractorSeedPanelProps {
  subject: string;
  topic: string;
  gradeLevel: string;
  items: McqSeedItem[];
  onChangeItems: (items: McqSeedItem[]) => void;
  difficulty: DistractorDifficulty;
  onChangeDifficulty: (value: DistractorDifficulty) => void;
  optionCount: 3 | 4;
  onChangeOptionCount: (value: 3 | 4) => void;
  shuffleOptions: boolean;
  onChangeShuffleOptions: (value: boolean) => void;
  includeExplanation: boolean;
  onChangeIncludeExplanation: (value: boolean) => void;
  onApplyDraftMeta?: (meta: {
    subject?: string;
    topic?: string;
    gradeLevel?: string;
    difficulty?: DistractorDifficulty;
    optionCount?: 3 | 4;
  }) => void;
  onNotify: (message: string, kind: ToastKind) => void;
}

export const McqDistractorSeedPanel: React.FC<McqDistractorSeedPanelProps> = ({
  subject,
  topic,
  gradeLevel,
  items,
  onChangeItems,
  difficulty,
  onChangeDifficulty,
  optionCount,
  onChangeOptionCount,
  shuffleOptions,
  onChangeShuffleOptions,
  includeExplanation,
  onChangeIncludeExplanation,
  onApplyDraftMeta,
  onNotify,
}) => {
  const [entryMode, setEntryMode] = useState<'rows' | 'bulk'>('rows');
  const [bulkText, setBulkText] = useState('');
  const draftFileInputRef = useRef<HTMLInputElement | null>(null);

  const validCount = useMemo(() => getValidSeedItems(items).length, [items]);
  const bulkParsedPreview = useMemo(
    () => (entryMode === 'bulk' ? parseBulkMcqSeedText(bulkText) : []),
    [bulkText, entryMode]
  );

  const handleUpdateRow = (
    id: string,
    field: 'question' | 'correctAnswer',
    value: string
  ) => {
    onChangeItems(
      items.map((row) => (row.id === id ? { ...row, [field]: value } : row))
    );
  };

  const handleAddRow = () => {
    onChangeItems([...items, createEmptySeedItem()]);
  };

  const handleRemoveRow = (id: string) => {
    if (items.length <= 1) {
      onChangeItems([createEmptySeedItem()]);
      return;
    }
    onChangeItems(items.filter((row) => row.id !== id));
  };

  const handleClearAll = () => {
    onChangeItems([createEmptySeedItem()]);
    setBulkText('');
    onNotify('បានសម្អាតបញ្ជីសំណួរដើមរួចរាល់។', 'info');
  };

  const handleApplyBulk = (replaceExisting: boolean) => {
    const parsed = parseBulkMcqSeedText(bulkText);
    if (parsed.length === 0) {
      onNotify(
        'រកមិនឃើញគូសំណួរ-ចម្លើយត្រឹមត្រូវទេ។ សូមប្រើទម្រង់ "សំណួរ | ចម្លើយ" ឬ "សំណួរ: ... / ចម្លើយ: ..."។',
        'warning'
      );
      return;
    }

    const mapped: McqSeedItem[] = parsed.map((p, idx) => ({
      id: `seed_bulk_${Date.now()}_${idx}`,
      question: p.question,
      correctAnswer: p.correctAnswer,
    }));

    if (replaceExisting) {
      onChangeItems(mapped);
    } else {
      const existingNonEmpty = getValidSeedItems(items);
      const existingSet = new Set(
        existingNonEmpty.map((x) => x.question.trim().toLowerCase())
      );
      const uniqueNew = mapped.filter(
        (m) => !existingSet.has(m.question.trim().toLowerCase())
      );
      const merged = [...existingNonEmpty, ...uniqueNew];
      onChangeItems(merged.length > 0 ? merged : [createEmptySeedItem()]);
    }

    setBulkText('');
    setEntryMode('rows');
    onNotify(
      `បានបម្លែងសំណួរ និងចម្លើយត្រឹមត្រូវចំនួន ${parsed.length} ចូលក្នុងបញ្ជីរួចរាល់!`,
      'success'
    );
  };

  const handleExportDraftJson = () => {
    if (validCount === 0) {
      onNotify('សូមបញ្ចូលយ៉ាងតិច ១ សំណួរ និងចម្លើយត្រឹមត្រូវជាមុនសិន!', 'warning');
      return;
    }
    const content = buildDistractorDraftExportJson({
      subject,
      topic,
      gradeLevel,
      difficulty,
      optionCount,
      items,
    });
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeSubject = (subject.trim() || 'mcq').replace(/[^\p{L}\p{N}_-]+/gu, '_');
    link.href = url;
    link.download = `mcq-seed-${safeSubject}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify('បាននាំចេញឯកសារសំណួរដើម (.json) រួចរាល់!', 'success');
  };

  const handleImportDraftFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const raw = typeof reader.result === 'string' ? reader.result : '';
        if (!raw.trim()) throw new Error('Empty file');

        // Read optional draft metadata when JSON matches our export format
        try {
          const maybeJson = JSON.parse(raw) as Record<string, unknown>;
          if (maybeJson && typeof maybeJson === 'object' && onApplyDraftMeta) {
            const metaDiff =
              maybeJson.difficulty === 'easy' ||
              maybeJson.difficulty === 'medium' ||
              maybeJson.difficulty === 'hard'
                ? maybeJson.difficulty
                : undefined;
            const metaOpt =
              maybeJson.optionCount === 3 || maybeJson.optionCount === 4
                ? maybeJson.optionCount
                : undefined;
            onApplyDraftMeta({
              subject:
                typeof maybeJson.subject === 'string' ? maybeJson.subject : undefined,
              topic: typeof maybeJson.topic === 'string' ? maybeJson.topic : undefined,
              gradeLevel:
                typeof maybeJson.gradeLevel === 'string'
                  ? maybeJson.gradeLevel
                  : undefined,
              difficulty: metaDiff,
              optionCount: metaOpt,
            });
          }
        } catch {
          // Not JSON; fall through to bulk text parser
        }

        const parsed = parseBulkMcqSeedText(raw);
        if (parsed.length === 0) {
          onNotify('រកមិនឃើញគូសំណួរ និងចម្លើយត្រឹមត្រូវនៅក្នុងឯកសារនេះទេ!', 'warning');
          return;
        }
        onChangeItems(
          parsed.map((p, idx) => ({
            id: `seed_file_${Date.now()}_${idx}`,
            question: p.question,
            correctAnswer: p.correctAnswer,
          }))
        );
        setEntryMode('rows');
        onNotify(
          `បាននាំចូលសំណួរដើមចំនួន ${parsed.length} ពី "${file.name}" រួចរាល់!`,
          'success'
        );
      } catch {
        onNotify('មិនអាចអានឯកសារសំណួរដើមបានទេ សូមពិនិត្យទម្រង់ឯកសារ។', 'error');
      } finally {
        if (draftFileInputRef.current) draftFileInputRef.current.value = '';
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  return (
    <div
      data-testid="mcq-distractor-panel"
      className="p-3.5 sm:p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/70 space-y-3.5"
    >
      {/* Header & valid count */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5 min-w-0">
          <div className="text-xs font-bold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
            <ListPlus className="w-4 h-4 shrink-0" />
            <span>បញ្ចូលសំណួរ និងចម្លើយត្រឹមត្រូវ (សម្រាប់ AI បង្កើតចម្លើយបន្លំស្រដៀង)</span>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-300">
            AI នឹងរក្សាសំណួរ និងចម្លើយដើម ហើយបង្កើតជម្រើសបន្លំ {optionCount - 1} ផ្សេងទៀតដែលស្រដៀងគ្នា។
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-700 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 tabular-nums shrink-0">
          {validCount} សំណួរត្រៀមរួច
        </span>
      </div>

      {/* Difficulty & Option count controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <span className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200">
            កម្រិតស្រដៀងនៃចម្លើយបន្លំ៖
          </span>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white dark:bg-slate-800 border border-indigo-200/80 dark:border-indigo-800/60">
            {(['easy', 'medium', 'hard'] as DistractorDifficulty[]).map((level) => {
              const active = difficulty === level;
              return (
                <button
                  key={level}
                  type="button"
                  onClick={() => onChangeDifficulty(level)}
                  aria-pressed={active}
                  className={`py-1.5 px-1 rounded-lg text-[11px] font-bold transition ${
                    active
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  {DISTRACTOR_DIFFICULTY_META[level].shortLabel}
                </button>
              );
            })}
          </div>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">
            {DISTRACTOR_DIFFICULTY_META[difficulty].hint}
          </p>
        </div>

        <div className="space-y-1">
          <span className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200">
            ចំនួនជម្រើសក្នុងមួយសំណួរ៖
          </span>
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white dark:bg-slate-800 border border-indigo-200/80 dark:border-indigo-800/60">
            {([4, 3] as const).map((cnt) => {
              const active = optionCount === cnt;
              return (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => onChangeOptionCount(cnt)}
                  aria-pressed={active}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition ${
                    active
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  {cnt === 4 ? '៤ ជម្រើស (ក-ឃ)' : '៣ ជម្រើស (ក-គ)'}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 pt-0.5">
            <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={shuffleOptions}
                onChange={(e) => onChangeShuffleOptions(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>លាយទីតាំងចម្លើយ</span>
            </label>
            <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeExplanation}
                onChange={(e) => onChangeIncludeExplanation(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>បន្ថែមការពន្យល់</span>
            </label>
          </div>
        </div>
      </div>

      {/* Entry Mode Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setEntryMode('rows')}
            aria-pressed={entryMode === 'rows'}
            className={`py-1.5 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
              entryMode === 'rows'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>បញ្ចូលម្តងមួយៗ</span>
          </button>
          <button
            type="button"
            onClick={() => setEntryMode('bulk')}
            aria-pressed={entryMode === 'bulk'}
            className={`py-1.5 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
              entryMode === 'bulk'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5 shrink-0" />
            <span>បិទភ្ជាប់ជាបញ្ជី</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <input
            ref={draftFileInputRef}
            type="file"
            accept=".json,.txt,.csv,.tsv,text/plain,application/json"
            className="hidden"
            onChange={handleImportDraftFile}
          />
          <button
            type="button"
            onClick={() => draftFileInputRef.current?.click()}
            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1 transition"
          >
            <Upload className="w-3.5 h-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
            <span>នាំចូលគំរូដើម</span>
          </button>
          <button
            type="button"
            onClick={handleExportDraftJson}
            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1 transition"
          >
            <Download className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>នាំចេញ (.json)</span>
          </button>
        </div>
      </div>

      {/* Row Entry Mode */}
      {entryMode === 'rows' ? (
        <div className="space-y-2.5">
          <div className="space-y-2 max-h-[340px] overflow-y-auto pr-0.5">
            {items.map((row, idx) => (
              <div
                key={row.id}
                className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-2"
              >
                <div className="flex items-start gap-2">
                  <span className="w-6 h-6 mt-1 rounded-full bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                    {idx + 1}
                  </span>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <input
                      type="text"
                      aria-label={`សំណួរទី ${idx + 1}`}
                      value={row.question}
                      onChange={(e) =>
                        handleUpdateRow(row.id, 'question', e.target.value)
                      }
                      placeholder="សំណួរ... (ឧ. តើទីក្រុងភ្នំពេញស្ថិតនៅទ្វីបណា?)"
                      className="w-full px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 text-xs outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <input
                      type="text"
                      aria-label={`ចម្លើយត្រឹមត្រូវទី ${idx + 1}`}
                      value={row.correctAnswer}
                      onChange={(e) =>
                        handleUpdateRow(row.id, 'correctAnswer', e.target.value)
                      }
                      placeholder="ចម្លើយត្រឹមត្រូវ... (ឧ. អាស៊ីអាគ្នេយ៍)"
                      className="w-full px-2.5 py-2 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 text-xs font-medium text-emerald-900 dark:text-emerald-200 outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveRow(row.id)}
                    aria-label={`លុបសំណួរទី ${idx + 1}`}
                    className="p-1.5 mt-0.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleAddRow}
              data-testid="add-seed-row-btn"
              className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>បន្ថែមសំណួរ</span>
            </button>

            <button
              type="button"
              onClick={handleClearAll}
              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-rose-600 dark:text-rose-400 transition"
            >
              សម្អាតទាំងអស់
            </button>
          </div>
        </div>
      ) : (
        /* Bulk Paste Mode */
        <div className="space-y-2.5">
          <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
            អាចបិទភ្ជាប់បានច្រើនទម្រង់៖ <b>សំណួរ | ចម្លើយ</b> (មួយបន្ទាត់មួយ), ពី Excel/Sheets (Tab), <b>សំណួរ: ... / ចម្លើយ: ...</b> ឬ JSON។
          </p>
          <textarea
            rows={5}
            data-testid="mcq-bulk-seed-textarea"
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            placeholder={`ឧទាហរណ៍៖\nតើ 2x + 4 = 10 នោះ x ស្មើប៉ុន្មាន? | 3\nសំណួរ: តើទឹកដាំពុះនៅសីតុណ្ហភាពប៉ុន្មាន? \nចម្លើយ: 100°C`}
            className="w-full p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>រកឃើញ {bulkParsedPreview.length} គូសំណួរ-ចម្លើយ</span>
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleApplyBulk(false)}
                disabled={bulkParsedPreview.length === 0}
                data-testid="bulk-append-seed-btn"
                className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition"
              >
                បន្ថែមចូលបញ្ជី
              </button>
              <button
                type="button"
                onClick={() => handleApplyBulk(true)}
                disabled={bulkParsedPreview.length === 0}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 border border-indigo-200 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 text-xs font-bold transition"
              >
                ជំនួសបញ្ជីចាស់
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
