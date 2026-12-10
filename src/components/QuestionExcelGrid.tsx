import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Lock, RotateCcw, Save, Trash2 } from 'lucide-react';
import type { Category, Question, QuestionType, ToastKind } from '../types/exam';
import {
  GRADE_LEVEL_PRESETS,
  isDuplicateQuestion,
  validateQuestionInput,
} from '../utils/examLogic';
import {
  applyExcelFillColumnDown,
  type ExcelFillColumn,
} from '../utils/excelFill';

interface QuestionExcelGridProps {
  questions: Question[];
  allQuestions: Question[];
  categories: Category[];
  isAdmin: boolean;
  currentUid: string;
  selectedIds?: string[];
  onToggleSelect?: (id: string) => void;
  onEditQuestion: (updated: Question) => void;
  onDeleteQuestion: (id: string) => void;
  onRequestConfirm: (
    title: string,
    description: string,
    onConfirm: () => void,
    confirmLabel?: string,
    showCancel?: boolean,
    tone?: 'info' | 'danger' | 'warning'
  ) => void;
  onNotify: (message: string, kind: ToastKind) => void;
}

const OPTION_LABELS = ['ក', 'ខ', 'គ', 'ឃ'] as const;

export const QuestionExcelGrid: React.FC<QuestionExcelGridProps> = ({
  questions,
  allQuestions,
  categories,
  isAdmin,
  currentUid,
  selectedIds,
  onToggleSelect,
  onEditQuestion,
  onDeleteQuestion,
  onRequestConfirm,
  onNotify,
}) => {
  const [drafts, setDrafts] = useState<Record<string, Question>>({});
  const [activeCell, setActiveCell] = useState<{
    rowId: string;
    rowIndex: number;
    col: ExcelFillColumn;
  } | null>(null);
  const [fillDrag, setFillDrag] = useState<{
    sourceRowIndex: number;
    targetRowIndex: number;
    col: ExcelFillColumn;
  } | null>(null);
  const fillDragRef = useRef<{
    sourceRowIndex: number;
    targetRowIndex: number;
    col: ExcelFillColumn;
  } | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const tbodyRef = useRef<HTMLTableSectionElement | null>(null);

  useEffect(() => {
    if (!activeCell) return;
    const rafId = window.requestAnimationFrame(() => {
      const container = scrollContainerRef.current;
      if (!container) return;
      const handleEl = container.querySelector('[data-testid="excel-fill-handle"]');
      const td = handleEl?.closest('td');
      if (!td) return;
      const contRect = container.getBoundingClientRect();
      const tdRect = td.getBoundingClientRect();
      if (tdRect.right > contRect.right - 14) {
        container.scrollLeft += tdRect.right - (contRect.right - 14);
      } else if (tdRect.left < contRect.left + 8) {
        container.scrollLeft -= contRect.left + 8 - tdRect.left;
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [activeCell]);

  const dirtyIds = useMemo(() => Object.keys(drafts), [drafts]);

  const canModifyQuestion = (q: Question) =>
    isAdmin || !q.createdBy || q.createdBy === currentUid;

  const getRowData = (q: Question): Question => drafts[q.id] || q;

  const updateRowDraft = (original: Question, patch: Partial<Question>) => {
    setDrafts((prev) => {
      const current = prev[original.id] || original;
      let next: Question = { ...current, ...patch };
      if (patch.type === 'mcq' && next.options.length < 4) {
        next = {
          ...next,
          options: [
            next.options[0] || '',
            next.options[1] || '',
            next.options[2] || '',
            next.options[3] || '',
          ],
          correctIndex: next.correctIndex >= 0 && next.correctIndex <= 3 ? next.correctIndex : 0,
        };
      } else if (patch.type === 'essay') {
        next = {
          ...next,
          correctIndex: -1,
        };
      }
      return { ...prev, [original.id]: next };
    });
  };

  const updateRowOption = (original: Question, optIndex: number, value: string) => {
    setDrafts((prev) => {
      const current = prev[original.id] || original;
      const padded = [
        current.options[0] || '',
        current.options[1] || '',
        current.options[2] || '',
        current.options[3] || '',
      ];
      padded[optIndex] = value;
      return {
        ...prev,
        [original.id]: {
          ...current,
          options: padded,
        },
      };
    });
  };

  const revertRow = (id: string) => {
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleStartFillDrag = (
    sourceRowIndex: number,
    col: ExcelFillColumn,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const init = { sourceRowIndex, targetRowIndex: sourceRowIndex, col };
    fillDragRef.current = init;
    setFillDrag(init);
  };

  const handleMoveFillDrag = (e: React.PointerEvent<HTMLButtonElement>) => {
    const active = fillDragRef.current;
    if (!active) return;

    const scroller = scrollContainerRef.current;
    if (scroller) {
      const sRect = scroller.getBoundingClientRect();
      if (e.clientY > sRect.bottom - 28) {
        scroller.scrollTop += 16;
      } else if (e.clientY < sRect.top + 48) {
        scroller.scrollTop = Math.max(0, scroller.scrollTop - 16);
      }
    }

    const tbody = tbodyRef.current;
    if (!tbody) return;
    const rows = tbody.querySelectorAll<HTMLTableRowElement>('tr[data-excel-row-index]');
    let matchedIdx = active.sourceRowIndex;

    rows.forEach((tr) => {
      const rIdxAttr = tr.getAttribute('data-excel-row-index');
      if (rIdxAttr === null) return;
      const rIdx = parseInt(rIdxAttr, 10);
      if (!Number.isFinite(rIdx) || rIdx < active.sourceRowIndex) return;
      const rect = tr.getBoundingClientRect();
      if (e.clientY >= rect.top) {
        matchedIdx = Math.max(matchedIdx, rIdx);
      }
    });

    if (matchedIdx !== active.targetRowIndex) {
      const nextState = { ...active, targetRowIndex: matchedIdx };
      fillDragRef.current = nextState;
      setFillDrag(nextState);
    }
  };

  const handleEndFillDrag = () => {
    const active = fillDragRef.current;
    fillDragRef.current = null;
    setFillDrag(null);
    if (!active || active.targetRowIndex <= active.sourceRowIndex) return;

    const result = applyExcelFillColumnDown({
      questions,
      drafts,
      sourceRowIndex: active.sourceRowIndex,
      targetRowIndex: active.targetRowIndex,
      col: active.col,
      canModifyRow: canModifyQuestion,
    });

    if (result.filledCount > 0) {
      setDrafts(result.nextDrafts);
      onNotify(`បានអូសចម្លងចុះក្រោម ${result.filledCount} ជួរ`, 'success');
    }
  };

  const isCellInFillRange = (idx: number, col: ExcelFillColumn) =>
    Boolean(
      fillDrag &&
        fillDrag.col === col &&
        idx > fillDrag.sourceRowIndex &&
        idx <= fillDrag.targetRowIndex
    );

  const isCellActive = (rowId: string, col: ExcelFillColumn) =>
    Boolean(activeCell && activeCell.rowId === rowId && activeCell.col === col);

  const getCellClassName = (rowId: string, idx: number, col: ExcelFillColumn) => {
    const active = isCellActive(rowId, col);
    const inFill = isCellInFillRange(idx, col);
    return `border border-slate-200 dark:border-slate-700 p-1 relative ${
      inFill
        ? 'bg-blue-100/80 dark:bg-blue-900/40 ring-2 ring-dashed ring-blue-500 ring-inset'
        : active
          ? 'ring-2 ring-blue-600 ring-inset bg-blue-50/30 dark:bg-blue-950/20'
          : ''
    }`;
  };

  const renderFillHandle = (
    rowId: string,
    idx: number,
    col: ExcelFillColumn,
    allowed: boolean
  ) => {
    if (!allowed || !isCellActive(rowId, col)) return null;
    const deltaRows =
      fillDrag && fillDrag.col === col && fillDrag.sourceRowIndex === idx
        ? fillDrag.targetRowIndex - fillDrag.sourceRowIndex
        : 0;
    return (
      <button
        type="button"
        data-testid="excel-fill-handle"
        aria-label="អូសចុះក្រោមដើម្បីចម្លងទិន្នន័យ"
        title="ចុចអូសចុះក្រោមដើម្បីចម្លងទិន្នន័យ (Fill Down)"
        onMouseDown={(e) => e.preventDefault()}
        onPointerDown={(e) => handleStartFillDrag(idx, col, e)}
        onPointerMove={handleMoveFillDrag}
        onPointerUp={handleEndFillDrag}
        onPointerCancel={handleEndFillDrag}
        style={{ touchAction: 'none' }}
        className="absolute -bottom-2.5 right-0.5 z-30 w-7 h-7 flex items-center justify-center cursor-crosshair select-none"
      >
        <span className="w-3.5 h-3.5 rounded-xs bg-blue-600 border-2 border-white shadow-md block pointer-events-none" />
        {deltaRows > 0 && (
          <span className="absolute right-0 bottom-full mb-0.5 px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px] font-bold whitespace-nowrap shadow-md pointer-events-none">
            +{deltaRows} ជួរ
          </span>
        )}
      </button>
    );
  };

  const sanitizeDraftForSave = (draft: Question): Question => {
    const subjectVal = draft.subject.trim() || 'ទូទៅ';
    const targetCatId = categories.some((c) => c.id === draft.categoryId)
      ? draft.categoryId
      : categories[0]?.id || 'cat_1';
    const options =
      draft.type === 'mcq'
        ? [
            draft.options[0] || '',
            draft.options[1] || '',
            draft.options[2] || '',
            draft.options[3] || '',
          ].map((o) => o.trim())
        : [];
    const correctIndex =
      draft.type === 'mcq'
        ? draft.correctIndex >= 0 && draft.correctIndex < options.length
          ? draft.correctIndex
          : 0
        : -1;

    const cleanLesson = draft.lesson?.trim() || undefined;
    const cleanGrade = draft.gradeLevel?.trim().slice(0, 80) || undefined;
    return {
      ...draft,
      subject: subjectVal,
      gradeLevel: cleanGrade,
      lesson: cleanLesson,
      categoryId: targetCatId,
      question: draft.question.trim(),
      options,
      correctIndex,
      explanation: draft.explanation.trim(),
      updatedAtMs: Date.now(),
    };
  };

  const handleSaveSingleRow = (id: string) => {
    const draft = drafts[id];
    if (!draft) return;

    const clean = sanitizeDraftForSave(draft);
    const tupleOpts: [string, string, string, string] = [
      clean.options[0] || '',
      clean.options[1] || '',
      clean.options[2] || '',
      clean.options[3] || '',
    ];
    const validationErr = validateQuestionInput({
      type: clean.type,
      subject: clean.subject,
      categoryId: clean.categoryId,
      question: clean.question,
      options: tupleOpts,
      correctIndex: clean.correctIndex,
      explanation: clean.explanation,
    });
    if (validationErr) {
      onNotify(validationErr, 'warning');
      return;
    }

    if (isDuplicateQuestion(allQuestions, clean.question, clean.id)) {
      onNotify('មានសំណួរដូចគ្នានេះរួចហើយនៅក្នុងឃ្លាំង!', 'warning');
      return;
    }

    onEditQuestion(clean);
    revertRow(id);
  };

  const handleSaveAllDirty = () => {
    if (dirtyIds.length === 0) return;

    const cleanedRows: Question[] = [];
    for (const id of dirtyIds) {
      const draft = drafts[id];
      if (!draft) continue;
      const clean = sanitizeDraftForSave(draft);
      const tupleOpts: [string, string, string, string] = [
        clean.options[0] || '',
        clean.options[1] || '',
        clean.options[2] || '',
        clean.options[3] || '',
      ];
      const validationErr = validateQuestionInput({
        type: clean.type,
        subject: clean.subject,
        categoryId: clean.categoryId,
        question: clean.question,
        options: tupleOpts,
        correctIndex: clean.correctIndex,
        explanation: clean.explanation,
      });
      if (validationErr) {
        onNotify(`សំណួរ "${clean.question.slice(0, 24) || '...'}"៖ ${validationErr}`, 'warning');
        return;
      }
      if (isDuplicateQuestion(allQuestions, clean.question, clean.id)) {
        onNotify(`រកឃើញសំណួរជាន់គ្នា៖ "${clean.question.slice(0, 28)}"`, 'warning');
        return;
      }
      cleanedRows.push(clean);
    }

    for (const row of cleanedRows) {
      onEditQuestion(row);
    }
    setDrafts({});
  };

  return (
    <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
      {/* Top Spreadsheet Action Bar */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/80 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
          <span>ទម្រង់តារាង Excel ({questions.length} សំណួរ)</span>
          {activeCell && (
            <span className="px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-[11px] font-semibold">
              អូសចំណុចខៀវកែងក្រោមស្តាំ ដើម្បីចម្លងចុះ
            </span>
          )}
          {dirtyIds.length > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300">
              មិនទាន់រក្សាទុក៖ {dirtyIds.length} ជួរ
            </span>
          )}
        </div>

        {dirtyIds.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDrafts({})}
              className="px-3 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-xs font-bold flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>បោះបង់ការកែប្រែ</span>
            </button>
            <button
              type="button"
              onClick={handleSaveAllDirty}
              className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 shadow-sm"
            >
              <Save className="w-3.5 h-3.5" />
              <span>រក្សាទុកការកែប្រែទាំងអស់ ({dirtyIds.length})</span>
            </button>
          </div>
        )}
      </div>

      {/* Horizontal Scrollable Excel-like Table */}
      <div ref={scrollContainerRef} className="overflow-x-auto max-h-[65vh]">
        <table className="w-full min-w-[1580px] border-collapse text-xs">
          <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-bold">
            <tr>
              <th className="border border-slate-200 dark:border-slate-700 px-2.5 py-2 w-12 text-center">
                #
              </th>
              <th className="border border-slate-200 dark:border-slate-700 px-2.5 py-2 w-28 text-left">
                ប្រភេទ
              </th>
              <th className="border border-slate-200 dark:border-slate-700 px-2.5 py-2 w-32 text-left">
                មុខវិជ្ជា
              </th>
              <th className="border border-slate-200 dark:border-slate-700 px-2.5 py-2 w-36 text-left">
                មេរៀន
              </th>
              <th className="border border-slate-200 dark:border-slate-700 px-2.5 py-2 w-32 text-left">
                កម្រិតថ្នាក់
              </th>
              <th className="border border-slate-200 dark:border-slate-700 px-2.5 py-2 w-40 text-left">
                ប្រភេទវិញ្ញាសា
              </th>
              <th className="border border-slate-200 dark:border-slate-700 px-2.5 py-2 min-w-[260px] text-left">
                ខ្លឹមសារសំណួរ
              </th>
              <th className="border border-slate-200 dark:border-slate-700 px-2.5 py-2 w-36 text-left">
                ជម្រើស ក
              </th>
              <th className="border border-slate-200 dark:border-slate-700 px-2.5 py-2 w-36 text-left">
                ជម្រើស ខ
              </th>
              <th className="border border-slate-200 dark:border-slate-700 px-2.5 py-2 w-36 text-left">
                ជម្រើស គ
              </th>
              <th className="border border-slate-200 dark:border-slate-700 px-2.5 py-2 w-36 text-left">
                ជម្រើស ឃ
              </th>
              <th className="border border-slate-200 dark:border-slate-700 px-2.5 py-2 w-24 text-center">
                ចម្លើយត្រូវ
              </th>
              <th className="border border-slate-200 dark:border-slate-700 px-2.5 py-2 min-w-[200px] text-left">
                ការពន្យល់ / អត្រាកំណែ
              </th>
              <th className="border border-slate-200 dark:border-slate-700 px-2.5 py-2 w-28 text-center">
                សកម្មភាព
              </th>
            </tr>
          </thead>

          <tbody ref={tbodyRef} className={fillDrag ? 'select-none' : undefined}>
            {questions.map((origQ, idx) => {
              const row = getRowData(origQ);
              const isDirty = Boolean(drafts[origQ.id]);
              const canModify = canModifyQuestion(origQ);
              const isMcq = row.type === 'mcq';

              const isSelected = Boolean(selectedIds?.includes(origQ.id));

              return (
                <tr
                  key={origQ.id}
                  data-excel-row-index={idx}
                  className={
                    isDirty
                      ? 'bg-amber-50/70 dark:bg-amber-950/25'
                      : isSelected
                        ? 'bg-blue-50/70 dark:bg-blue-950/25'
                        : idx % 2 === 0
                          ? 'bg-white dark:bg-slate-800'
                          : 'bg-slate-50/40 dark:bg-slate-800/60'
                  }
                >
                  <td className="border border-slate-200 dark:border-slate-700 px-2 py-1.5 text-center font-mono font-bold text-slate-500">
                    <div className="flex items-center justify-center gap-1.5">
                      {onToggleSelect && (
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={!canModify}
                          onChange={() => onToggleSelect(origQ.id)}
                          aria-label={`ជ្រើសរើសសំណួរទី ${idx + 1} សម្រាប់ផ្ទេរ`}
                          className="w-3.5 h-3.5 rounded accent-blue-600 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                        />
                      )}
                      <span>{idx + 1}</span>
                      {isDirty && (
                        <span
                          title="បានកែប្រែ"
                          className="w-2 h-2 rounded-full bg-amber-500 inline-block"
                        />
                      )}
                    </div>
                  </td>

                  <td className={getCellClassName(origQ.id, idx, 'type')}>
                    <select
                      aria-label={`ប្រភេទសំណួរជួរទី ${idx + 1}`}
                      disabled={!canModify}
                      value={row.type}
                      onFocus={() =>
                        setActiveCell({ rowId: origQ.id, rowIndex: idx, col: 'type' })
                      }
                      onChange={(e) =>
                        updateRowDraft(origQ, { type: e.target.value as QuestionType })
                      }
                      className="w-full p-1.5 rounded bg-transparent focus:bg-white dark:focus:bg-slate-900 border border-transparent outline-none disabled:opacity-60"
                    >
                      <option value="mcq">MCQ</option>
                      <option value="essay">សរសេរ</option>
                    </select>
                    {renderFillHandle(origQ.id, idx, 'type', canModify)}
                  </td>

                  <td className={getCellClassName(origQ.id, idx, 'subject')}>
                    <input
                      type="text"
                      aria-label={`មុខវិជ្ជាជួរទី ${idx + 1}`}
                      disabled={!canModify}
                      value={row.subject}
                      onFocus={() =>
                        setActiveCell({ rowId: origQ.id, rowIndex: idx, col: 'subject' })
                      }
                      onChange={(e) => updateRowDraft(origQ, { subject: e.target.value })}
                      className="w-full p-1.5 rounded bg-transparent focus:bg-white dark:focus:bg-slate-900 border border-transparent outline-none disabled:opacity-60"
                    />
                    {renderFillHandle(origQ.id, idx, 'subject', canModify)}
                  </td>

                  <td className={getCellClassName(origQ.id, idx, 'lesson')}>
                    <input
                      type="text"
                      aria-label={`មេរៀនជួរទី ${idx + 1}`}
                      disabled={!canModify}
                      value={row.lesson || ''}
                      placeholder="មេរៀន..."
                      onFocus={() =>
                        setActiveCell({ rowId: origQ.id, rowIndex: idx, col: 'lesson' })
                      }
                      onChange={(e) => updateRowDraft(origQ, { lesson: e.target.value })}
                      className="w-full p-1.5 rounded bg-transparent focus:bg-white dark:focus:bg-slate-900 border border-transparent outline-none disabled:opacity-60"
                    />
                    {renderFillHandle(origQ.id, idx, 'lesson', canModify)}
                  </td>

                  <td className={getCellClassName(origQ.id, idx, 'gradeLevel')}>
                    <input
                      type="text"
                      list="excel-grade-presets"
                      aria-label={`កម្រិតថ្នាក់ជួរទី ${idx + 1}`}
                      disabled={!canModify}
                      maxLength={80}
                      value={row.gradeLevel || ''}
                      placeholder="កម្រិតថ្នាក់..."
                      onFocus={() =>
                        setActiveCell({
                          rowId: origQ.id,
                          rowIndex: idx,
                          col: 'gradeLevel',
                        })
                      }
                      onChange={(e) =>
                        updateRowDraft(origQ, { gradeLevel: e.target.value })
                      }
                      className="w-full p-1.5 rounded bg-transparent focus:bg-white dark:focus:bg-slate-900 border border-transparent outline-none disabled:opacity-60"
                    />
                    {renderFillHandle(origQ.id, idx, 'gradeLevel', canModify)}
                  </td>

                  <td className={getCellClassName(origQ.id, idx, 'categoryId')}>
                    <select
                      aria-label={`ប្រភេទវិញ្ញាសាជួរទី ${idx + 1}`}
                      disabled={!canModify}
                      value={row.categoryId}
                      onFocus={() =>
                        setActiveCell({
                          rowId: origQ.id,
                          rowIndex: idx,
                          col: 'categoryId',
                        })
                      }
                      onChange={(e) => updateRowDraft(origQ, { categoryId: e.target.value })}
                      className="w-full p-1.5 rounded bg-transparent focus:bg-white dark:focus:bg-slate-900 border border-transparent outline-none disabled:opacity-60"
                    >
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                    {renderFillHandle(origQ.id, idx, 'categoryId', canModify)}
                  </td>

                  <td className={getCellClassName(origQ.id, idx, 'question')}>
                    <textarea
                      rows={2}
                      aria-label={`ខ្លឹមសារសំណួរជួរទី ${idx + 1}`}
                      disabled={!canModify}
                      value={row.question}
                      onFocus={() =>
                        setActiveCell({ rowId: origQ.id, rowIndex: idx, col: 'question' })
                      }
                      onChange={(e) => updateRowDraft(origQ, { question: e.target.value })}
                      className="w-full p-1.5 rounded bg-transparent focus:bg-white dark:focus:bg-slate-900 border border-transparent outline-none resize-y disabled:opacity-60"
                    />
                    {renderFillHandle(origQ.id, idx, 'question', canModify)}
                  </td>

                  {[0, 1, 2, 3].map((optIdx) => {
                    const optCol = `opt${optIdx}` as ExcelFillColumn;
                    return (
                      <td
                        key={`opt-${origQ.id}-${optIdx}`}
                        className={getCellClassName(origQ.id, idx, optCol)}
                      >
                        <input
                          type="text"
                          aria-label={`ជម្រើស ${OPTION_LABELS[optIdx]} ជួរទី ${idx + 1}`}
                          disabled={!canModify || !isMcq}
                          value={isMcq ? row.options[optIdx] || '' : ''}
                          placeholder={isMcq ? `ជម្រើស ${OPTION_LABELS[optIdx]}` : '—'}
                          onFocus={() =>
                            setActiveCell({
                              rowId: origQ.id,
                              rowIndex: idx,
                              col: optCol,
                            })
                          }
                          onChange={(e) => updateRowOption(origQ, optIdx, e.target.value)}
                          className="w-full p-1.5 rounded bg-transparent focus:bg-white dark:focus:bg-slate-900 border border-transparent outline-none disabled:opacity-40"
                        />
                        {renderFillHandle(origQ.id, idx, optCol, canModify && isMcq)}
                      </td>
                    );
                  })}

                  <td className={getCellClassName(origQ.id, idx, 'correctIndex')}>
                    <select
                      aria-label={`ចម្លើយត្រឹមត្រូវជួរទី ${idx + 1}`}
                      disabled={!canModify || !isMcq}
                      value={isMcq ? Math.max(0, row.correctIndex) : 0}
                      onFocus={() =>
                        setActiveCell({
                          rowId: origQ.id,
                          rowIndex: idx,
                          col: 'correctIndex',
                        })
                      }
                      onChange={(e) =>
                        updateRowDraft(origQ, {
                          correctIndex: parseInt(e.target.value, 10) || 0,
                        })
                      }
                      className="w-full p-1.5 rounded bg-transparent focus:bg-white dark:focus:bg-slate-900 border border-transparent outline-none font-bold text-center disabled:opacity-40"
                    >
                      {OPTION_LABELS.map((lbl, i) => (
                        <option key={lbl} value={i}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                    {renderFillHandle(origQ.id, idx, 'correctIndex', canModify && isMcq)}
                  </td>

                  <td className={getCellClassName(origQ.id, idx, 'explanation')}>
                    <textarea
                      rows={2}
                      aria-label={`ការពន្យល់ជួរទី ${idx + 1}`}
                      disabled={!canModify}
                      value={row.explanation}
                      onFocus={() =>
                        setActiveCell({
                          rowId: origQ.id,
                          rowIndex: idx,
                          col: 'explanation',
                        })
                      }
                      onChange={(e) =>
                        updateRowDraft(origQ, { explanation: e.target.value })
                      }
                      className="w-full p-1.5 rounded bg-transparent focus:bg-white dark:focus:bg-slate-900 border border-transparent outline-none resize-y disabled:opacity-60"
                    />
                    {renderFillHandle(origQ.id, idx, 'explanation', canModify)}
                  </td>

                  <td className="border border-slate-200 dark:border-slate-700 px-2 py-1 text-center">
                    {canModify ? (
                      <div className="flex items-center justify-center gap-1">
                        {isDirty && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleSaveSingleRow(origQ.id)}
                              title="រក្សាទុកជួរនេះ"
                              aria-label={`រក្សាទុកជួរទី ${idx + 1}`}
                              className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
                            >
                              <Save className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => revertRow(origQ.id)}
                              title="ត្រឡប់ដើម"
                              aria-label={`ត្រឡប់ជួរទី ${idx + 1}`}
                              className="p-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onRequestConfirm(
                              'លុបសំណួរ',
                              'តើអ្នកពិតជាចង់លុបសំណួរនេះចេញពីឃ្លាំងមែនទេ?',
                              () => {
                                revertRow(origQ.id);
                                onDeleteQuestion(origQ.id);
                              },
                              'លុបចោល',
                              true,
                              'danger'
                            )
                          }
                          title="លុបសំណួរ"
                          aria-label={`លុបជួរទី ${idx + 1}`}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/30"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <span
                        title="អាចកែសម្រួលបានតែ Admin ឬអ្នកបង្កើត"
                        className="inline-flex p-1.5 text-slate-400"
                      >
                        <Lock className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <datalist id="excel-grade-presets">
        {GRADE_LEVEL_PRESETS.map((grade) => (
          <option key={grade} value={grade} />
        ))}
      </datalist>
    </div>
  );
};
