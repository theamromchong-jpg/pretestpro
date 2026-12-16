import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eraser,
  FilePlus2,
  Highlighter,
  Minus,
  Paintbrush,
  Pen,
  Pencil,
  PenTool,
  Square,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  ExamPaperAnswer,
  PaperBackgroundConfig,
  PaperStyle,
  Question,
} from '../types/exam';
import { clampPaperZoom } from '../utils/inkEngine';
import {
  DEFAULT_PAPER_BACKGROUND,
  isPaperBackgroundDark,
} from '../utils/paperBackgrounds';
import {
  ExamPaperCanvas,
  type ExamPaperCanvasHandle,
  type ExamPaperTool,
} from './ExamPaperCanvas';
import { PaperBackgroundPicker } from './PaperBackgroundPicker';

interface ExamEssayPaperModalProps {
  open: boolean;
  question: Question | null;
  questionNumber: number;
  initialPaperAnswer?: ExamPaperAnswer;
  onSaveAndClose: (nextAnswer: ExamPaperAnswer) => void;
  onClose: () => void;
}

const INK_COLORS = [
  { hex: '#0f172a', label: 'ខ្មៅ' },
  { hex: '#1d4ed8', label: 'ខៀវ' },
  { hex: '#dc2626', label: 'ក្រហម' },
  { hex: '#15803d', label: 'បៃតង' },
  { hex: '#ffffff', label: 'ស' },
] as const;

const WIDTH_OPTIONS = [2, 3.5, 6, 11] as const;

export const ExamEssayPaperModal: React.FC<ExamEssayPaperModalProps> = ({
  open,
  question,
  questionNumber,
  initialPaperAnswer,
  onSaveAndClose,
  onClose,
}) => {
  const canvasRef = useRef<ExamPaperCanvasHandle | null>(null);

  const [paperStyle, setPaperStyle] = useState<PaperStyle>(
    initialPaperAnswer?.paperStyle || 'paper-lined'
  );
  const [paperBackground, setPaperBackground] = useState<PaperBackgroundConfig | undefined>(
    initialPaperAnswer?.paperBackground
  );
  const [pageCount, setPageCount] = useState<number>(
    Math.max(1, initialPaperAnswer?.pageCount || 1)
  );
  const [activePage, setActivePage] = useState<number>(0);
  const [pageDrawings, setPageDrawings] = useState<Record<number, string>>(
    initialPaperAnswer?.pageDrawings || {}
  );

  const [tool, setTool] = useState<ExamPaperTool>('pen');
  const [color, setColor] = useState<string>('#1d4ed8');
  const [lineWidth, setLineWidth] = useState<number>(3.5);
  const [palmRejection, setPalmRejection] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(1);
  const [showBgPicker, setShowBgPicker] = useState<boolean>(false);
  const [showQuestionBanner, setShowQuestionBanner] = useState<boolean>(true);
  const [undoCount, setUndoCount] = useState<number>(0);

  useEffect(() => {
    if (!open || !question) return;
    setPaperStyle(initialPaperAnswer?.paperStyle || 'paper-lined');
    setPaperBackground(initialPaperAnswer?.paperBackground);
    setPageCount(Math.max(1, initialPaperAnswer?.pageCount || 1));
    setActivePage(0);
    setPageDrawings({ ...(initialPaperAnswer?.pageDrawings || {}) });
    setZoom(1);
    setShowBgPicker(false);
    setShowQuestionBanner(true);
  }, [open, question, initialPaperAnswer]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleCommitAndSave();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, paperStyle, paperBackground, pageCount, activePage, pageDrawings]);

  if (!open || !question) return null;

  const isDarkBg = isPaperBackgroundDark(paperBackground);

  const buildCurrentAnswer = (): ExamPaperAnswer => {
    const liveDataUrl = canvasRef.current?.exportDataUrl();
    const mergedDrawings: Record<number, string> = { ...pageDrawings };
    if (typeof liveDataUrl === 'string') {
      if (liveDataUrl) {
        mergedDrawings[activePage] = liveDataUrl;
      } else {
        delete mergedDrawings[activePage];
      }
    }
    return {
      paperStyle,
      ...(paperBackground ? { paperBackground } : {}),
      pageCount: Math.max(1, pageCount),
      pageDrawings: mergedDrawings,
      updatedAtMs: Date.now(),
    };
  };

  const handleCommitAndSave = () => {
    onSaveAndClose(buildCurrentAnswer());
  };

  const handleSelectPage = (nextPage: number) => {
    if (nextPage < 0 || nextPage >= pageCount || nextPage === activePage) return;
    const currentUrl = canvasRef.current?.exportDataUrl() || '';
    setPageDrawings((prev) => {
      const next = { ...prev };
      if (currentUrl) next[activePage] = currentUrl;
      else delete next[activePage];
      return next;
    });
    setActivePage(nextPage);
  };

  const handleAddPage = () => {
    if (pageCount >= 20) return;
    const currentUrl = canvasRef.current?.exportDataUrl() || '';
    setPageDrawings((prev) => {
      const next = { ...prev };
      if (currentUrl) next[activePage] = currentUrl;
      else delete next[activePage];
      return next;
    });
    const nextIdx = pageCount;
    setPageCount(nextIdx + 1);
    setActivePage(nextIdx);
  };

  const handleDeletePage = () => {
    if (pageCount <= 1) return;
    setPageDrawings((prev) => {
      const next: Record<number, string> = {};
      for (let i = 0; i < pageCount; i += 1) {
        if (i === activePage) continue;
        const targetIdx = i > activePage ? i - 1 : i;
        if (prev[i]) next[targetIdx] = prev[i];
      }
      return next;
    });
    const nextTotal = pageCount - 1;
    setPageCount(nextTotal);
    setActivePage((prev) => Math.min(prev, nextTotal - 1));
  };

  const handleBgChange = (nextBg: PaperBackgroundConfig | undefined) => {
    setPaperBackground(nextBg);
    if (isPaperBackgroundDark(nextBg) && color === '#0f172a') {
      setColor('#ffffff');
    } else if (!isPaperBackgroundDark(nextBg) && color === '#ffffff') {
      setColor('#1d4ed8');
    }
  };

  const toolItems: {
    id: ExamPaperTool;
    label: string;
    icon: React.FC<{ className?: string }>;
  }[] = [
    { id: 'pen', label: 'ប៊ិក', icon: Pen },
    { id: 'pencil', label: 'ខ្មៅដៃ', icon: Pencil },
    { id: 'highlighter', label: 'ហាយឡាយ', icon: Highlighter },
    { id: 'line', label: 'បន្ទាត់', icon: Minus },
    { id: 'arrow', label: 'ព្រួញ', icon: ArrowUpRight },
    { id: 'rect', label: 'ចតុកោណ', icon: Square },
    { id: 'eraser', label: 'ជ័រលុប', icon: Eraser },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`ក្រដាសសរសេរប្រឡង សំណួរទី ${questionNumber}`}
      data-testid="exam-essay-paper-modal"
      className="fixed inset-0 z-[80] bg-slate-100 dark:bg-slate-950 flex flex-col text-slate-900 dark:text-slate-100"
    >
      {/* Top Bar */}
      <header className="px-3 sm:px-5 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0">
            <PenTool className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold truncate">
              ក្រដាសប្រឡង · សំណួរទី {questionNumber}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {question.subject}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowQuestionBanner((v) => !v)}
            className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap transition"
          >
            <span>{showQuestionBanner ? 'លាក់សំណួរ' : 'មើលសំណួរ'}</span>
            {showQuestionBanner ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            data-testid="exam-paper-modal-save-btn"
            onClick={handleCommitAndSave}
            className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs transition"
          >
            <Check className="w-4 h-4" />
            <span>រួចរាល់ & រក្សាទុក</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="បិទ"
            title="បិទ"
            className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Collapsible Question Prompt */}
      {showQuestionBanner && (
        <div className="px-3 sm:px-5 py-2.5 bg-purple-50/90 dark:bg-purple-950/30 border-b border-purple-200/80 dark:border-purple-800/60 shrink-0">
          <p className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 max-w-5xl mx-auto leading-relaxed">
            {question.question}
          </p>
        </div>
      )}

      {/* Writing Toolbar */}
      <div className="px-3 sm:px-5 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0 space-y-2">
        <div className="flex flex-wrap items-center gap-1.5 max-w-6xl mx-auto">
          {/* Tools */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 overflow-x-auto max-w-full">
            {toolItems.map((item) => {
              const Icon = item.icon;
              const active = tool === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTool(item.id)}
                  title={item.label}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap transition ${
                    active
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden md:inline">{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Colors */}
          <div className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            {INK_COLORS.map((c) => {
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
                  className={`w-6 h-6 rounded-full border transition ${
                    active
                      ? 'ring-2 ring-purple-600 ring-offset-1 border-white scale-110'
                      : 'border-slate-300 dark:border-slate-600'
                  }`}
                />
              );
            })}
          </div>

          {/* Width */}
          <select
            aria-label="កម្រាស់ប៊ិក"
            value={String(lineWidth)}
            onChange={(e) => setLineWidth(Number(e.target.value))}
            className="min-h-[36px] px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold outline-none"
          >
            {WIDTH_OPTIONS.map((w) => (
              <option key={w} value={String(w)}>
                {w}px
              </option>
            ))}
          </select>

          {/* Paper Style */}
          <select
            aria-label="ប្រភេទក្រដាស"
            data-testid="exam-paper-modal-style-select"
            value={paperStyle}
            onChange={(e) => setPaperStyle(e.target.value as PaperStyle)}
            className="min-h-[36px] px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold outline-none"
          >
            <option value="paper-lined">បន្ទាត់ផ្តេក</option>
            <option value="paper-exam">ក្រដាសប្រឡងស្តង់ដា</option>
            <option value="paper-khmer-notebook">ក្រឡាសៀវភៅ (៤ ជាន់)</option>
            <option value="paper-grid">ក្រឡាការ៉ូ</option>
            <option value="paper-dotted">ក្រឡាចំណុច</option>
            <option value="paper-blank">ក្រដាសទទេ</option>
          </select>

          {/* Mixed Paper Background Toggle */}
          <button
            type="button"
            onClick={() => setShowBgPicker((v) => !v)}
            className={`min-h-[36px] px-2.5 py-1 rounded-xl text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap transition ${
              showBgPicker || paperBackground
                ? 'bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-200 border border-purple-300 dark:border-purple-700'
                : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
            }`}
          >
            <Paintbrush className="w-3.5 h-3.5 shrink-0" />
            <span>ពណ៌ផ្ទៃ</span>
          </button>

          {/* Huawei Pen Palm Rejection */}
          <button
            type="button"
            aria-pressed={palmRejection}
            onClick={() => setPalmRejection((v) => !v)}
            className={`min-h-[36px] px-2.5 py-1 rounded-xl text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap transition ${
              palmRejection
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
            }`}
          >
            <PenTool className="w-3.5 h-3.5 shrink-0" />
            <span>Huawei Pen</span>
          </button>

          {/* Page Navigation */}
          <div className="flex items-center gap-1 px-1.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              disabled={activePage <= 0}
              onClick={() => handleSelectPage(activePage - 1)}
              aria-label="ទំព័រមុន"
              className="p-1 rounded-lg hover:bg-white dark:hover:bg-slate-700 disabled:opacity-35"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-bold px-1.5 tabular-nums whitespace-nowrap">
              ទំព័រ {activePage + 1}/{pageCount}
            </span>
            <button
              type="button"
              disabled={activePage >= pageCount - 1}
              onClick={() => handleSelectPage(activePage + 1)}
              aria-label="ទំព័របន្ទាប់"
              className="p-1 rounded-lg hover:bg-white dark:hover:bg-slate-700 disabled:opacity-35"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleAddPage}
              disabled={pageCount >= 20}
              data-testid="exam-paper-modal-add-page-btn"
              className="px-2 py-1 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-40"
            >
              <FilePlus2 className="w-3 h-3" />
              <span>+ ទំព័រ</span>
            </button>
            {pageCount > 1 && (
              <button
                type="button"
                onClick={handleDeletePage}
                aria-label="លុបទំព័រនេះ"
                title="លុបទំព័រនេះ"
                className="p-1 rounded-lg text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-900/40"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Zoom + Undo + Clear */}
          <div className="flex items-center gap-1 ml-auto">
            <div className="hidden sm:flex items-center gap-0.5 px-1.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setZoom((z) => clampPaperZoom(z - 0.15))}
                aria-label="បង្រួម"
                className="p-1 rounded-lg hover:bg-white dark:hover:bg-slate-700"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-bold px-1.5 tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => clampPaperZoom(z + 0.15))}
                aria-label="ពង្រីក"
                className="p-1 rounded-lg hover:bg-white dark:hover:bg-slate-700"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              disabled={undoCount === 0}
              onClick={() => canvasRef.current?.undo()}
              title="ត្រឡប់ក្រោយ"
              aria-label="ត្រឡប់ក្រោយ"
              className="min-h-[36px] px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 inline-flex items-center gap-1 text-xs font-bold"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => canvasRef.current?.clear()}
              title="សម្អាតទំព័រនេះ"
              aria-label="សម្អាតទំព័រនេះ"
              className="min-h-[36px] px-2.5 py-1 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-300 inline-flex items-center gap-1 text-xs font-bold"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">សម្អាត</span>
            </button>
          </div>
        </div>

        {showBgPicker && (
          <div className="max-w-6xl mx-auto pt-1">
            <PaperBackgroundPicker
              value={paperBackground || DEFAULT_PAPER_BACKGROUND}
              onChange={handleBgChange}
              compact={true}
            />
          </div>
        )}
      </div>

      {/* Main Writing Stage */}
      <div className="flex-1 overflow-auto p-3 sm:p-5 flex justify-center items-start">
        <div
          style={{
            width: `${Math.round(100 * zoom)}%`,
            maxWidth: zoom <= 1 ? '1020px' : 'none',
            minHeight: '520px',
          }}
          className="h-full flex flex-col"
        >
          <ExamPaperCanvas
            ref={canvasRef}
            pageKey={`${question.id}::modal::${activePage}`}
            paperStyle={paperStyle}
            paperBackground={paperBackground}
            initialDataUrl={pageDrawings[activePage]}
            tool={tool}
            color={isDarkBg && color === '#0f172a' ? '#ffffff' : color}
            lineWidth={lineWidth}
            palmRejection={palmRejection}
            zoom={zoom}
            testId="exam-paper-modal-canvas"
            className="w-full flex-1 min-h-[480px] sm:min-h-[600px] shadow-md"
            onUndoCountChange={setUndoCount}
            onChangeDataUrl={(url) => {
              setPageDrawings((prev) => {
                const next = { ...prev };
                if (url) next[activePage] = url;
                else delete next[activePage];
                return next;
              });
            }}
          />
          {palmRejection && (
            <p className="text-[11px] text-center text-indigo-600 dark:text-indigo-300 mt-2 font-semibold">
              កំពុងបើក Huawei Pen (ការពារបាតដៃ) — គូរដោយប៊ិក ឬ Mouse
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
