import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Download,
  FileCode2,
  FileText,
  Image as ImageIcon,
  Layers,
  Loader2,
  Presentation,
  Square,
  X,
} from 'lucide-react';
import type { PenWorkspaceMode } from '../types/exam';
import { formatPenSheetShortLabel } from '../utils/generalWorkspace';
import {
  filterSheetsByScope,
  makeSheetKey,
  type DocxExportMode,
  type ImageBundleMode,
  type PenExportFormat,
  type PenExportScope,
  type PenSheetMeta,
} from '../utils/penExport';

export type PenExportModalFormat = PenExportFormat | 'paper';

export interface PenExportRequest {
  format: PenExportModalFormat;
  scope: PenExportScope;
  selectedKeys: string[];
  includePaperBackground: boolean;
  includeHeader: boolean;
  docxMode: DocxExportMode;
  imageBundleMode: ImageBundleMode;
}

interface PenExportModalProps {
  open: boolean;
  allSheets: PenSheetMeta[];
  currentQuestionId: string;
  currentPageIndex: number;
  hasWordContent?: boolean;
  workspaceMode?: PenWorkspaceMode;
  onClose: () => void;
  onExport: (req: PenExportRequest) => Promise<void>;
}

const FORMAT_OPTIONS: {
  id: PenExportModalFormat;
  label: string;
  ext: string;
  pcHint: string;
  icon: React.FC<{ className?: string }>;
  accent: string;
  buttonBg: string;
}[] = [
  {
    id: 'paper',
    label: 'File ក្រដាស (បើកក្នុង Browser)',
    ext: '.smartpaper.html',
    pcHint: 'បើកមើលផ្ទាល់តាម Browser & នាំចូលមកវិញកែបានទាំងអស់',
    icon: FileCode2,
    accent: 'text-indigo-600 dark:text-indigo-400',
    buttonBg: 'bg-indigo-600 hover:bg-indigo-700',
  },
  {
    id: 'pdf',
    label: 'PDF',
    ext: '.pdf',
    pcHint: 'បើកលើ Acrobat / Browser',
    icon: FileText,
    accent: 'text-rose-600 dark:text-rose-400',
    buttonBg: 'bg-rose-600 hover:bg-rose-700',
  },
  {
    id: 'docx',
    label: 'Word',
    ext: '.docx',
    pcHint: 'បើកលើ Microsoft Word',
    icon: FileText,
    accent: 'text-blue-600 dark:text-blue-400',
    buttonBg: 'bg-blue-600 hover:bg-blue-700',
  },
  {
    id: 'pptx',
    label: 'PowerPoint',
    ext: '.pptx',
    pcHint: 'បើកលើ PowerPoint',
    icon: Presentation,
    accent: 'text-orange-600 dark:text-orange-400',
    buttonBg: 'bg-orange-600 hover:bg-orange-700',
  },
  {
    id: 'jpg',
    label: 'JPG',
    ext: '.jpg',
    pcHint: 'រូបភាពគុណភាពខ្ពស់',
    icon: ImageIcon,
    accent: 'text-emerald-600 dark:text-emerald-400',
    buttonBg: 'bg-emerald-600 hover:bg-emerald-700',
  },
  {
    id: 'png',
    label: 'PNG',
    ext: '.png',
    pcHint: 'រូបភាពច្បាស់លម្អិត',
    icon: ImageIcon,
    accent: 'text-purple-600 dark:text-purple-400',
    buttonBg: 'bg-purple-600 hover:bg-purple-700',
  },
];

export const PenExportModal: React.FC<PenExportModalProps> = ({
  open,
  allSheets,
  currentQuestionId,
  currentPageIndex,
  hasWordContent = false,
  workspaceMode = 'study',
  onClose,
  onExport,
}) => {
  const currentKey = makeSheetKey(currentQuestionId, currentPageIndex);
  const [format, setFormat] = useState<PenExportModalFormat>('pdf');
  const [scope, setScope] = useState<PenExportScope>('current');
  const [selectedKeys, setSelectedKeys] = useState<string[]>([currentKey]);
  const [includePaperBackground, setIncludePaperBackground] = useState<boolean>(true);
  const [includeHeader, setIncludeHeader] = useState<boolean>(true);
  const [docxMode, setDocxMode] = useState<DocxExportMode>(
    hasWordContent ? 'editable' : 'visual'
  );
  const [imageBundleMode, setImageBundleMode] = useState<ImageBundleMode>('individual');
  const [exportingFormat, setExportingFormat] = useState<PenExportModalFormat | null>(null);

  useEffect(() => {
    if (open) {
      setDocxMode(hasWordContent ? 'editable' : 'visual');
      setSelectedKeys((prev) => {
        const validSet = new Set(allSheets.map((s) => s.key));
        const kept = prev.filter((k) => validSet.has(k));
        return kept.length > 0 ? kept : [currentKey];
      });
    }
  }, [open, allSheets, currentKey, hasWordContent]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !exportingFormat) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, exportingFormat, onClose]);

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

  const handleConfirmExport = async (chosenFormat: PenExportModalFormat = format) => {
    if (targetSheets.length === 0 || exportingFormat) return;
    setFormat(chosenFormat);
    setExportingFormat(chosenFormat);
    try {
      await onExport({
        format: chosenFormat,
        scope,
        selectedKeys,
        includePaperBackground,
        includeHeader,
        docxMode,
        imageBundleMode,
      });
      onClose();
    } finally {
      setExportingFormat(null);
    }
  };

  const activeFormatInfo =
    FORMAT_OPTIONS.find((f) => f.id === format) || FORMAT_OPTIONS[0];
  const exporting = exportingFormat !== null;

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
        className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-purple-100 dark:bg-purple-900/40 text-purple-600 dark:text-purple-400">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <h3 id="pen-export-title" className="font-bold text-base sm:text-lg">
                ទាញយកសន្លឹកកិច្ចការតាមប្រភេទឯកសារ
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                ជ្រើសទំព័រ ហើយចុចទាញយកប្រភេទឯកសារនីមួយៗសម្រាប់បើកលើកុំព្យូទ័រ និងទូរស័ព្ទ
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
          {/* Scope Selection FIRST so user knows what pages are going into the file */}
          <div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-2">
              ១. ជ្រើសរើសទំព័រដែលត្រូវទាញយក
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

                <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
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
                            <span>{formatPenSheetShortLabel(sheet)}</span>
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

          {/* Sheet Options + Word / Multi-Image Options */}
          <div className="space-y-3 pt-1">
            <div className="space-y-2">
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
                <span>
                  {workspaceMode === 'general'
                    ? 'បង្ហាញចំណងជើងឯកសារ និងលេខទំព័រនៅផ្នែកខាងលើ'
                    : 'បង្ហាញប្រធានលំហាត់ និងលេខទំព័រនៅផ្នែកខាងលើ'}
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 space-y-1.5">
                <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  សម្រាប់ឯកសារ Word (.docx)
                </p>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    aria-pressed={docxMode === 'editable'}
                    onClick={() => setDocxMode('editable')}
                    className={`flex-1 py-1.5 px-2 rounded-xl text-[11px] font-bold transition ${
                      docxMode === 'editable'
                        ? 'bg-blue-600 text-white'
                        : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    អក្សរកែបាន
                  </button>
                  <button
                    type="button"
                    aria-pressed={docxMode === 'visual'}
                    onClick={() => setDocxMode('visual')}
                    className={`flex-1 py-1.5 px-2 rounded-xl text-[11px] font-bold transition ${
                      docxMode === 'visual'
                        ? 'bg-blue-600 text-white'
                        : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    ទម្រង់រូបភាពក្រដាស
                  </button>
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 space-y-1.5">
                <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  សម្រាប់រូបភាព JPG / PNG ច្រើនទំព័រ
                </p>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    aria-pressed={imageBundleMode === 'individual'}
                    onClick={() => setImageBundleMode('individual')}
                    className={`flex-1 py-1.5 px-2 rounded-xl text-[11px] font-bold transition ${
                      imageBundleMode === 'individual'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    ម្តងមួយសន្លឹកៗ
                  </button>
                  <button
                    type="button"
                    aria-pressed={imageBundleMode === 'zip'}
                    onClick={() => setImageBundleMode('zip')}
                    className={`flex-1 py-1.5 px-2 rounded-xl text-[11px] font-bold transition ${
                      imageBundleMode === 'zip'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    ខ្ចប់ជា .ZIP
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Per-Format Clear Selection & One-Click Export Rows */}
          <div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-2">
              ២. ចុចទាញយកតាមប្រភេទឯកសារនីមួយៗ (ត្រូវតាមស្តង់ដារបើកលើកុំព្យូទ័រ)
            </p>
            <div className="space-y-2">
              {FORMAT_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = format === opt.id;
                const isThisLoading = exportingFormat === opt.id;
                return (
                  <div
                    key={opt.id}
                    className={`p-2.5 sm:p-3 rounded-2xl border-2 flex items-center justify-between gap-3 transition ${
                      active
                        ? 'border-purple-500 bg-purple-50/70 dark:bg-purple-950/30'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'
                    }`}
                  >
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => setFormat(opt.id)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left"
                    >
                      <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-700 shrink-0">
                        <Icon className={`w-5 h-5 ${opt.accent}`} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm">{opt.label}</span>
                          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                            {opt.ext}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {opt.pcHint}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={targetSheets.length === 0 || exporting}
                      onClick={() => handleConfirmExport(opt.id)}
                      aria-label={`ទាញយកជា ${opt.label} (${opt.ext})`}
                      className={`px-3.5 py-2 rounded-xl text-white text-xs font-bold flex items-center gap-1.5 shrink-0 shadow-xs transition disabled:opacity-50 ${opt.buttonBg}`}
                    >
                      {isThisLoading ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>កំពុងបង្កើត...</span>
                        </>
                      ) : (
                        <>
                          <Download className="w-3.5 h-3.5" />
                          <span>ទាញយក {opt.label}</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
            ត្រៀមទាញយក {targetSheets.length} ទំព័រ ({activeFormatInfo.label} {activeFormatInfo.ext})
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              disabled={exporting}
              className="px-4 py-2 rounded-xl bg-slate-200/80 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-xs font-bold transition disabled:opacity-50"
            >
              បិទ
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
