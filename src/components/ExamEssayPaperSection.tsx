import React, { useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eraser,
  FilePlus2,
  Highlighter,
  Maximize2,
  Pen,
  Pencil,
  PenTool,
  Trash2,
  Undo2,
} from 'lucide-react';
import type { ExamPaperAnswer, PaperStyle } from '../types/exam';
import { isPaperBackgroundDark } from '../utils/paperBackgrounds';
import {
  ExamPaperCanvas,
  type ExamPaperCanvasHandle,
  type ExamPaperTool,
} from './ExamPaperCanvas';

interface ExamEssayPaperSectionProps {
  questionId: string;
  paperAnswer?: ExamPaperAnswer;
  onChangePaperAnswer: (next: ExamPaperAnswer) => void;
  onOpenFullscreen: () => void;
}

const INLINE_COLORS = [
  { hex: '#0f172a', label: 'ខ្មៅ' },
  { hex: '#1d4ed8', label: 'ខៀវ' },
  { hex: '#dc2626', label: 'ក្រហម' },
  { hex: '#15803d', label: 'បៃតង' },
] as const;

export const ExamEssayPaperSection: React.FC<ExamEssayPaperSectionProps> = ({
  questionId,
  paperAnswer,
  onChangePaperAnswer,
  onOpenFullscreen,
}) => {
  const canvasRef = useRef<ExamPaperCanvasHandle | null>(null);
  const [activePage, setActivePage] = useState<number>(0);
  const [tool, setTool] = useState<ExamPaperTool>('pen');
  const [color, setColor] = useState<string>('#1d4ed8');
  const [lineWidth, setLineWidth] = useState<number>(3.5);
  const [palmRejection, setPalmRejection] = useState<boolean>(false);
  const [undoCount, setUndoCount] = useState<number>(0);

  const paperStyle: PaperStyle = paperAnswer?.paperStyle || 'paper-lined';
  const paperBackground = paperAnswer?.paperBackground;
  const pageCount = Math.max(1, paperAnswer?.pageCount || 1);
  const safeActivePage = Math.min(activePage, pageCount - 1);
  const pageDrawings = paperAnswer?.pageDrawings || {};
  const isDarkBg = isPaperBackgroundDark(paperBackground);

  const commitUpdate = (patch: Partial<ExamPaperAnswer>) => {
    const next: ExamPaperAnswer = {
      paperStyle,
      ...(paperBackground ? { paperBackground } : {}),
      pageCount,
      pageDrawings: { ...pageDrawings },
      ...patch,
      updatedAtMs: Date.now(),
    };
    onChangePaperAnswer(next);
  };

  const handlePageDataUrlChange = (pageIdx: number, dataUrl: string) => {
    const nextDrawings = { ...pageDrawings };
    if (dataUrl) {
      nextDrawings[pageIdx] = dataUrl;
    } else {
      delete nextDrawings[pageIdx];
    }
    commitUpdate({ pageDrawings: nextDrawings });
  };

  const handleAddPage = () => {
    if (pageCount >= 20) return;
    const nextTotal = pageCount + 1;
    commitUpdate({ pageCount: nextTotal });
    setActivePage(nextTotal - 1);
  };

  const tools: {
    id: ExamPaperTool;
    label: string;
    icon: React.FC<{ className?: string }>;
  }[] = [
    { id: 'pen', label: 'ប៊ិក', icon: Pen },
    { id: 'pencil', label: 'ខ្មៅដៃ', icon: Pencil },
    { id: 'highlighter', label: 'ហាយឡាយ', icon: Highlighter },
    { id: 'eraser', label: 'ជ័រលុប', icon: Eraser },
  ];

  const availableColors = isDarkBg
    ? [...INLINE_COLORS, { hex: '#ffffff', label: 'ស' }]
    : INLINE_COLORS;

  return (
    <div
      data-testid={`exam-essay-paper-pad-${questionId}`}
      className="space-y-2.5"
    >
      {/* Inline Compact Toolbar */}
      <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700">
        {/* Tools */}
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          {tools.map((item) => {
            const Icon = item.icon;
            const active = tool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTool(item.id)}
                title={item.label}
                aria-label={item.label}
                className={`min-h-[32px] px-2 py-1 rounded-md text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap transition ${
                  active
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Ink Colors */}
        <div className="flex items-center gap-1 px-1.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          {availableColors.map((c) => {
            const active = color === c.hex && tool !== 'eraser';
            return (
              <button
                key={c.hex}
                type="button"
                onClick={() => {
                  setColor(c.hex);
                  if (tool === 'eraser') setTool('pen');
                }}
                aria-label={`ពណ៌${c.label}`}
                title={c.label}
                style={{ backgroundColor: c.hex }}
                className={`w-5 h-5 rounded-full border transition ${
                  active
                    ? 'ring-2 ring-purple-600 ring-offset-1 border-white scale-110'
                    : 'border-slate-300 dark:border-slate-600'
                }`}
              />
            );
          })}
        </div>

        {/* Thickness */}
        <select
          aria-label="កម្រាស់ប៊ិក"
          value={String(lineWidth)}
          onChange={(e) => setLineWidth(Number(e.target.value))}
          className="min-h-[34px] px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold outline-none"
        >
          <option value="2">2px</option>
          <option value="3.5">3.5px</option>
          <option value="6">6px</option>
          <option value="11">11px</option>
        </select>

        {/* Paper Style */}
        <select
          aria-label="ប្រភេទក្រដាស"
          data-testid={`exam-paper-style-select-${questionId}`}
          value={paperStyle}
          onChange={(e) =>
            commitUpdate({ paperStyle: e.target.value as PaperStyle })
          }
          className="min-h-[34px] px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold outline-none"
        >
          <option value="paper-lined">បន្ទាត់ផ្តេក</option>
          <option value="paper-exam">ក្រដាសប្រឡងស្តង់ដា</option>
          <option value="paper-khmer-notebook">ក្រឡាសៀវភៅ (៤ ជាន់)</option>
          <option value="paper-grid">ក្រឡាការ៉ូ</option>
          <option value="paper-dotted">ក្រឡាចំណុច</option>
          <option value="paper-blank">ក្រដាសទទេ</option>
        </select>

        {/* Huawei Pen */}
        <button
          type="button"
          aria-pressed={palmRejection}
          onClick={() => setPalmRejection((v) => !v)}
          className={`min-h-[34px] px-2 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap transition ${
            palmRejection
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
          }`}
        >
          <PenTool className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">Huawei Pen</span>
        </button>

        {/* Multi-page */}
        <div className="flex items-center gap-0.5 px-1 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          <button
            type="button"
            disabled={safeActivePage <= 0}
            onClick={() => setActivePage((p) => Math.max(0, p - 1))}
            aria-label="ទំព័រមុន"
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-35"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] font-bold px-1 tabular-nums whitespace-nowrap">
            {safeActivePage + 1}/{pageCount}
          </span>
          <button
            type="button"
            disabled={safeActivePage >= pageCount - 1}
            onClick={() => setActivePage((p) => Math.min(pageCount - 1, p + 1))}
            aria-label="ទំព័របន្ទាប់"
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-35"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleAddPage}
            disabled={pageCount >= 20}
            data-testid={`exam-paper-add-page-btn-${questionId}`}
            title="បន្ថែមទំព័រក្រដាស"
            className="px-1.5 py-0.5 rounded bg-purple-600 hover:bg-purple-700 text-white text-[11px] font-bold inline-flex items-center gap-0.5 whitespace-nowrap disabled:opacity-40"
          >
            <FilePlus2 className="w-3 h-3" />
            <span>+ ទំព័រ</span>
          </button>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1 ml-auto">
          <button
            type="button"
            disabled={undoCount === 0}
            onClick={() => canvasRef.current?.undo()}
            aria-label="ត្រឡប់ក្រោយ"
            title="ត្រឡប់ក្រោយ"
            className="min-h-[34px] px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-40"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => canvasRef.current?.clear()}
            aria-label="សម្អាតទំព័រនេះ"
            title="សម្អាតទំព័រនេះ"
            className="min-h-[34px] px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-300"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid={`exam-paper-expand-btn-${questionId}`}
            onClick={onOpenFullscreen}
            className="min-h-[34px] px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap shadow-xs transition"
          >
            <Maximize2 className="w-3.5 h-3.5 shrink-0" />
            <span>ពេញអេក្រង់</span>
          </button>
        </div>
      </div>

      {/* Writable Paper Pad */}
      <ExamPaperCanvas
        ref={canvasRef}
        pageKey={`${questionId}::inline::${safeActivePage}`}
        paperStyle={paperStyle}
        paperBackground={paperBackground}
        initialDataUrl={pageDrawings[safeActivePage]}
        tool={tool}
        color={isDarkBg && color === '#0f172a' ? '#ffffff' : color}
        lineWidth={lineWidth}
        palmRejection={palmRejection}
        testId={`exam-paper-canvas-${questionId}`}
        className="w-full h-[290px] sm:h-[360px]"
        onUndoCountChange={setUndoCount}
        onChangeDataUrl={(url) => handlePageDataUrlChange(safeActivePage, url)}
      />
    </div>
  );
};
