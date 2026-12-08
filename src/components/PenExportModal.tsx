import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Download,
  FileText,
  Image as ImageIcon,
  Layers,
  Loader2,
  Presentation,
  Square,
  X,
} from 'lucide-react';
import {
  filterSheetsByScope,
  makeSheetKey,
  type PenExportFormat,
  type PenExportScope,
  type PenSheetMeta,
} from '../utils/penExport';

export interface PenExportRequest {
  format: PenExportFormat;
  scope: PenExportScope;
  selectedKeys: string[];
  includePaperBackground: boolean;
  includeHeader: boolean;
}

interface PenExportModalProps {
  open: boolean;
  allSheets: PenSheetMeta[];
  currentQuestionId: string;
  currentPageIndex: number;
  onClose: () => void;
  onExport: (req: PenExportRequest) => Promise<void>;
}

const FORMAT_OPTIONS: {
  id: PenExportFormat;
  label: string;
  ext: string;
  icon: React.FC<{ className?: string }>;
  accent: string;
}[] = [
  {
    id: 'pdf',
    label: 'PDF',
    ext: '.pdf',
    icon: FileText,
    accent: 'text-rose-600 dark:text-rose-400',
  },
  {
    id: 'docx',
    label: 'Word',
    ext: '.docx',
    icon: FileText,
    accent: 'text-blue-600 dark:text-blue-400',
  },
  {
    id: 'pptx',
    label: 'PowerPoint',
    ext: '.pptx',
    icon: Presentation,
    accent: 'text-orange-600 dark:text-orange-400',
  },
  {
    id: 'jpg',
    label: 'JPG',
    ext: '.jpg',
    icon: ImageIcon,
    accent: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    id: 'png',
    label: 'PNG',
    ext: '.png',
    icon: ImageIcon,
    accent: 'text-purple-600 dark:text-purple-400',
  },
];

export const PenExportModal: React.FC<PenExportModalProps> = ({
  open,
  allSheets,
  currentQuestionId,
  currentPageIndex,
  onClose,
  onExport,
}) => {
  const currentKey = makeSheetKey(currentQuestionId, currentPageIndex);
  const [format, setFormat] = useState<PenExportFormat>('pdf');
  const [scope, setScope] = useState<PenExportScope>('current');
  const [selectedKeys, setSelectedKeys] = useState<string[]>([currentKey]);
  const [includePaperBackground, setIncludePaperBackground] = useState<boolean>(true);
  const [includeHeader, setIncludeHeader] = useState<boolean>(true);
  const [exporting, setExporting] = useState<boolean>(false);

  useEffect(() => {
    if (open) {
      setSelectedKeys((prev) => {
        const validSet = new Set(allSheets.map((s) => s.key));
        const kept = prev.filter((k) => validSet.has(k));
        return kept.length > 0 ? kept : [currentKey];
      });
    }
  }, [open, allSheets, currentKey]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !exporting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, exporting, onClose]);

  const targetSheets = useMemo(
    () =>
      filterSheetsByScope(
        allSheets,
        scope,
        currentQuestionId,
        currentPageIndex,
        selectedKeys
      ),
    [allSheets, scope, currentQuestionId, currentPageIndex, selectedKeys]
  );

  if (!open) return null;

  const toggleKey = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleConfirmExport = async () => {
    if (targetSheets.length === 0 || exporting) return;
    setExporting(true);
    try {
      await onExport({
        format,
        scope,
        selectedKeys,
        includePaperBackground,
        includeHeader,
      });
      onClose();
    } finally {
      setExporting(false);
    }
  };

  const isMultiImageZip =
    (format === 'jpg' || format === 'png') && targetSheets.length > 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !exporting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pen-export-title"
        className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-purple-100 dark:bg-purple-900/40 text-purple-600 dark:text-purple-400">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <h3 id="pen-export-title" className="font-bold text-base sm:text-lg">
                ទាញយកសន្លឹកកិច្ចការសរសេរ
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                ជ្រើសរើសទម្រង់ឯកសារ និងទំព័រដែលត្រូវទាញយក
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={exporting}
            aria-label="បិទផ្ទាំងទាញយក"
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 overflow-y-auto">
          {/* Format Selection */}
          <div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-2">
              ១. ជ្រើសរើសទម្រង់ឯកសារ
            </p>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {FORMAT_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = format === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFormat(opt.id)}
                    className={`p-2.5 rounded-2xl border-2 flex flex-col items-center justify-center gap-1 transition ${
                      active
                        ? 'border-purple-600 bg-purple-50 dark:bg-purple-950/40 shadow-xs'
                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    <Icon className={`w-5 h-5 ${opt.accent}`} />
                    <span className="text-xs font-bold">{opt.label}</span>
                    <span className="text-[11px] text-slate-400 font-mono">
                      {opt.ext}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scope Selection */}
          <div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-2">
              ២. ជ្រើសរើសទំព័រ
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                aria-pressed={scope === 'current'}
                onClick={() => setScope('current')}
                className={`p-3 rounded-2xl border-2 text-left transition ${
                  scope === 'current'
                    ? 'border-purple-600 bg-purple-50 dark:bg-purple-950/40'
                    : 'border-slate-200 dark:border-slate-700 hover:border-slate-300'
                }`}
              >
                <div className="font-bold text-xs sm:text-sm">ទំព័របច្ចុប្បន្ន</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  ទំព័រទី {currentPageIndex + 1} (១ ទំព័រ)
                </div>
              </button>

              <button
                type="button"
                aria-pressed={scope === 'selected'}
                onClick={() => setScope('selected')}
                className={`p-3 rounded-2xl border-2 text-left transition ${
                  scope === 'selected'
                    ? 'border-purple-600 bg-purple-50 dark:bg-purple-950/40'
                    : 'border-slate-200 dark:border-slate-700 hover:border-slate-300'
                }`}
              >
                <div className="font-bold text-xs sm:text-sm">ទំព័រច្រើន</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  ជ្រើសរើស ({selectedKeys.length} ទំព័រ)
                </div>
              </button>

              <button
                type="button"
                aria-pressed={scope === 'all'}
                onClick={() => setScope('all')}
                className={`p-3 rounded-2xl border-2 text-left transition ${
                  scope === 'all'
                    ? 'border-purple-600 bg-purple-50 dark:bg-purple-950/40'
                    : 'border-slate-200 dark:border-slate-700 hover:border-slate-300'
                }`}
              >
                <div className="font-bold text-xs sm:text-sm flex items-center gap-1">
                  <Layers className="w-3.5 h-3.5 text-purple-600" />
                  <span>ទាំងអស់</span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  សរុប {allSheets.length} ទំព័រ
                </div>
              </button>
            </div>

            {/* Multi-select Sheet Picker */}
            {scope === 'selected' && (
              <div className="mt-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    ធីកជ្រើសរើសទំព័រដែលចង់ទាញយក៖
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedKeys(allSheets.map((s) => s.key))}
                      className="text-xs font-bold text-purple-600 hover:underline"
                    >
                      ជ្រើសទាំងអស់
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={() => setSelectedKeys([])}
                      className="text-xs font-bold text-slate-500 hover:underline"
                    >
                      ដកចេញទាំងអស់
                    </button>
                  </div>
                </div>

                <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                  {allSheets.map((sheet) => {
                    const checked = selectedKeys.includes(sheet.key);
                    const isCurrent = sheet.key === currentKey;
                    return (
                      <button
                        key={sheet.key}
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        onClick={() => toggleKey(sheet.key)}
                        className={`w-full px-3 py-2 rounded-xl border text-left flex items-center gap-2.5 transition ${
                          checked
                            ? 'bg-white dark:bg-slate-800 border-purple-400 dark:border-purple-600'
                            : 'bg-white/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 hover:bg-white'
                        }`}
                      >
                        {checked ? (
                          <CheckSquare className="w-4 h-4 text-purple-600 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 text-xs font-bold">
                            <span>
                              លំហាត់ទី {sheet.questionIndex + 1} • ទំព័រ {sheet.pageIndex + 1}/
                              {sheet.totalPagesInQuestion}
                            </span>
                            {isCurrent && (
                              <span className="px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 text-[10px]">
                                បច្ចុប្បន្ន
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {sheet.subject} — {sheet.questionText}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Sheet Options */}
          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2.5 text-xs sm:text-sm font-medium cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includePaperBackground}
                onChange={(e) => setIncludePaperBackground(e.target.checked)}
                className="w-4 h-4 rounded accent-purple-600"
              />
              <span>រួមបញ្ចូលផ្ទៃក្រដាស (បន្ទាត់ / ក្រឡាសៀវភៅ)</span>
            </label>
            <label className="flex items-center gap-2.5 text-xs sm:text-sm font-medium cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeHeader}
                onChange={(e) => setIncludeHeader(e.target.checked)}
                className="w-4 h-4 rounded accent-purple-600"
              />
              <span>បង្ហាញប្រធានលំហាត់ និងលេខទំព័រនៅផ្នែកខាងលើ</span>
            </label>
          </div>

          {isMultiImageZip && (
            <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 px-3 py-2 rounded-xl">
              ពេលជ្រើសរើសរូបភាពចាប់ពី ២ ទំព័រឡើងទៅ ប្រព័ន្ធនឹងវេចខ្ចប់ជាឯកសារ .zip តែមួយដើម្បីងាយស្រួលទាញយក។
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
            នឹងទាញយក {targetSheets.length} ទំព័រ ({format.toUpperCase()})
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              disabled={exporting}
              className="px-4 py-2 rounded-xl bg-slate-200/80 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-xs font-bold transition disabled:opacity-50"
            >
              បោះបង់
            </button>
            <button
              type="button"
              onClick={handleConfirmExport}
              disabled={targetSheets.length === 0 || exporting}
              className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition disabled:opacity-50"
            >
              {exporting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>កំពុងបង្កើតឯកសារ...</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>ទាញយកឥឡូវនេះ</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
