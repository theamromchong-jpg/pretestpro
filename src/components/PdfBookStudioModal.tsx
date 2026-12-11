import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileCheck2,
  FileText,
  Filter,
  Loader2,
  Palette,
  PenLine,
  Printer,
  Settings2,
  Shuffle,
  X,
} from 'lucide-react';
import type { Category, Question, ToastKind } from '../types/exam';
import {
  getAvailableLessonOptions,
  getUniqueGradeLevels,
  getUniqueSubjects,
} from '../utils/examLogic';
import {
  createDefaultPdfBookConfig,
  exportPdfBookDocument,
  filterPdfBookQuestions,
  hasQuestionBeenAttempted,
  renderPdfBookPreviewThumbnails,
  type PdfAnswerMode,
  type PdfAttemptStatusFilter,
  type PdfBookExportConfig,
  type PdfCoverTheme,
  type PdfHeaderMode,
  type PdfLayoutMode,
  type PdfPaperRuling,
  type PdfQuestionTypeFilter,
  type RenderedBookPreviewPage,
} from '../utils/pdfBookExport';

export interface PdfBookInitialPreset {
  layoutMode?: PdfLayoutMode;
  questionType?: PdfQuestionTypeFilter;
  subjectFilter?: string;
  gradeFilter?: string;
  categoryFilter?: string;
  selectionMode?: 'filter' | 'manual';
  selectedIds?: string[];
}

interface PdfBookStudioModalProps {
  open: boolean;
  onClose: () => void;
  questions: Question[];
  categories: Category[];
  initialPreset?: PdfBookInitialPreset | null;
  onNotify: (message: string, kind: ToastKind) => void;
}

const COVER_THEME_OPTIONS: { id: PdfCoverTheme; label: string; swatch: string }[] = [
  { id: 'royal-navy', label: 'ខៀវរាជ្យ', swatch: 'bg-blue-800' },
  { id: 'emerald-scholar', label: 'បៃតងសិក្សា', swatch: 'bg-emerald-700' },
  { id: 'khmer-amber', label: 'មាសបុរាណ', swatch: 'bg-amber-700' },
  { id: 'classic-slate', label: 'ខ្មៅបុរាណ', swatch: 'bg-slate-800' },
];

export const PdfBookStudioModal: React.FC<PdfBookStudioModalProps> = ({
  open,
  onClose,
  questions,
  categories,
  initialPreset,
  onNotify,
}) => {
  const [config, setConfig] = useState<PdfBookExportConfig>(() =>
    createDefaultPdfBookConfig()
  );
  const [mobilePane, setMobilePane] = useState<'config' | 'preview'>('config');
  const [previews, setPreviews] = useState<RenderedBookPreviewPage[]>([]);
  const [activePreviewIdx, setActivePreviewIdx] = useState<number>(0);
  const [previewLoading, setPreviewLoading] = useState<boolean>(false);
  const [totalPlannedPages, setTotalPlannedPages] = useState<number>(0);
  const [exporting, setExporting] = useState<boolean>(false);
  const [manualSearch, setManualSearch] = useState<string>('');

  // Sync preset when modal opens
  useEffect(() => {
    if (!open) return;
    const base = createDefaultPdfBookConfig();
    if (initialPreset) {
      const nextSubject =
        initialPreset.subjectFilter && initialPreset.subjectFilter !== 'all'
          ? initialPreset.subjectFilter
          : base.subject;
      const nextGrade =
        initialPreset.gradeFilter && initialPreset.gradeFilter !== 'all'
          ? initialPreset.gradeFilter
          : base.gradeLevel;
      setConfig({
        ...base,
        layoutMode: initialPreset.layoutMode ?? base.layoutMode,
        questionType: initialPreset.questionType ?? base.questionType,
        subjectFilter: initialPreset.subjectFilter ?? 'all',
        gradeFilter: initialPreset.gradeFilter ?? 'all',
        categoryFilter: initialPreset.categoryFilter ?? 'all',
        selectionMode: initialPreset.selectionMode ?? 'filter',
        selectedIds: initialPreset.selectedIds ?? [],
        subject: nextSubject,
        gradeLevel: nextGrade,
      });
    } else {
      setConfig(base);
    }
    setActivePreviewIdx(0);
    setMobilePane('config');
  }, [open, initialPreset]);

  const subjects = useMemo(() => getUniqueSubjects(questions), [questions]);
  const gradeLevels = useMemo(() => getUniqueGradeLevels(questions), [questions]);
  const availableLessons = useMemo(() => {
    const scoped = questions.filter((q) => {
      if (
        config.gradeFilter !== 'all' &&
        (q.gradeLevel || '').trim() !== config.gradeFilter
      ) {
        return false;
      }
      if (config.categoryFilter !== 'all' && q.categoryId !== config.categoryFilter) {
        return false;
      }
      return true;
    });
    return getAvailableLessonOptions(scoped, config.subjectFilter).lessons;
  }, [questions, config.subjectFilter, config.gradeFilter, config.categoryFilter]);

  const statsSummary = useMemo(() => {
    const done = questions.filter((q) => hasQuestionBeenAttempted(q)).length;
    const undone = questions.length - done;
    const mcq = questions.filter((q) => q.type === 'mcq').length;
    const essay = questions.filter((q) => q.type === 'essay').length;
    return { total: questions.length, done, undone, mcq, essay };
  }, [questions]);

  const filteredQuestions = useMemo(
    () => filterPdfBookQuestions(questions, config),
    [questions, config]
  );

  // Manual pool respects basic type / subject / attempt filters when browsing to pick
  const manualPool = useMemo(() => {
    const kw = manualSearch.trim().toLowerCase();
    return questions.filter((q) => {
      if (config.questionType !== 'all' && q.type !== config.questionType) return false;
      if (config.attemptStatus === 'attempted' && !hasQuestionBeenAttempted(q)) {
        return false;
      }
      if (config.attemptStatus === 'unattempted' && hasQuestionBeenAttempted(q)) {
        return false;
      }
      if (config.subjectFilter !== 'all' && q.subject !== config.subjectFilter) {
        return false;
      }
      if (
        config.gradeFilter !== 'all' &&
        (q.gradeLevel || '').trim() !== config.gradeFilter
      ) {
        return false;
      }
      if (config.categoryFilter !== 'all' && q.categoryId !== config.categoryFilter) {
        return false;
      }
      if (kw) {
        const hay = `${q.question} ${q.subject} ${q.lesson || ''}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [
    questions,
    manualSearch,
    config.questionType,
    config.attemptStatus,
    config.subjectFilter,
    config.gradeFilter,
    config.categoryFilter,
  ]);

  // Debounced live preview rendering
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setPreviewLoading(true);
    const timer = window.setTimeout(() => {
      renderPdfBookPreviewThumbnails({
        questions: filteredQuestions,
        categories,
        config,
      })
        .then(({ plan, previews: nextPreviews }) => {
          if (cancelled) return;
          setTotalPlannedPages(plan.pages.length);
          setPreviews(nextPreviews);
          setActivePreviewIdx((prev) =>
            nextPreviews.length === 0 ? 0 : Math.min(prev, nextPreviews.length - 1)
          );
        })
        .catch(() => {
          if (!cancelled) setPreviews([]);
        })
        .finally(() => {
          if (!cancelled) setPreviewLoading(false);
        });
    }, 140);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, filteredQuestions, categories, config]);

  if (!open) return null;

  const updateField = <K extends keyof PdfBookExportConfig>(
    key: K,
    value: PdfBookExportConfig[K]
  ) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  const applyModePreset = (mode: PdfLayoutMode) => {
    setConfig((prev) => ({
      ...prev,
      layoutMode: mode,
      headerMode: mode === 'book' ? 'cover-only' : 'exam-header-only',
      paperRuling: mode === 'exam-paper' ? 'paper-exam' : 'paper-lined',
    }));
  };

  const toggleManualId = (id: string) => {
    setConfig((prev) => {
      const exists = prev.selectedIds.includes(id);
      return {
        ...prev,
        selectedIds: exists
          ? prev.selectedIds.filter((item) => item !== id)
          : [...prev.selectedIds, id],
      };
    });
  };

  const handleSelectAllManualPool = () => {
    setConfig((prev) => {
      const set = new Set(prev.selectedIds);
      for (const q of manualPool) set.add(q.id);
      return { ...prev, selectedIds: Array.from(set) };
    });
  };

  const handleClearManualSelection = () => {
    updateField('selectedIds', []);
  };

  const handleDownloadPdf = async () => {
    if (
      filteredQuestions.length === 0 &&
      config.headerMode === 'none'
    ) {
      onNotify('សូមជ្រើសរើសសំណួរយ៉ាងតិច ១ ឬបើកក្រប/ក្បាលក្រដាសប្រឡង!', 'warning');
      return;
    }

    setExporting(true);
    try {
      const result = await exportPdfBookDocument({
        questions: filteredQuestions,
        categories,
        config,
      });
      onNotify(
        `បានទាញយក PDF "${result.filename}" (${result.pageCount} ទំព័រ · ${result.questionCount} សំណួរ) ដោយជោគជ័យ!`,
        'success'
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'មានបញ្ហាក្នុងការបង្កើតឯកសារ PDF!',
        'error'
      );
    } finally {
      setExporting(false);
    }
  };

  const activePreview = previews[activePreviewIdx] || null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-book-studio-title"
    >
      <div className="w-full max-w-6xl max-h-[94vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-slate-900 dark:text-slate-100">
        {/* Modal Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0 bg-slate-50 dark:bg-slate-900">
          <div className="min-w-0">
            <h2
              id="pdf-book-studio-title"
              className="text-base sm:text-lg font-bold tracking-tight truncate"
            >
              រចនាសៀវភៅ & ក្រដាសប្រឡង PDF
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
              សំណួរត្រូវគ្នា {filteredQuestions.length} · ទំព័រ A4 ប៉ាន់ស្មាន {totalPlannedPages || 1}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Mobile View Switcher */}
            <div className="flex lg:hidden items-center bg-slate-200/80 dark:bg-slate-800 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setMobilePane('config')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 transition ${
                  mobilePane === 'config'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>កំណត់</span>
              </button>
              <button
                type="button"
                onClick={() => setMobilePane('preview')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 transition ${
                  mobilePane === 'preview'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>មើលគំរូ</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="បិទផ្ទាំងរចនា PDF"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Main 2-Pane Studio Content */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* LEFT PANE: Configuration */}
          <div
            className={`lg:col-span-7 overflow-y-auto p-4 sm:p-6 space-y-6 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 ${
              mobilePane === 'preview' ? 'hidden lg:block' : 'block'
            }`}
          >
            {/* 1. Document Style & Header Mode */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>១. ទម្រង់ឯកសារ & ការរចនាក្រប / ក្បាលវិញ្ញាសា</span>
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                <button
                  type="button"
                  onClick={() => applyModePreset('exam-paper')}
                  className={`py-2.5 px-3 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap transition ${
                    config.layoutMode === 'exam-paper'
                      ? 'bg-white dark:bg-slate-700 text-blue-700 dark:text-blue-300 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                  }`}
                >
                  <Printer className="w-4 h-4 shrink-0" />
                  <span>ក្រដាសប្រឡង (ដូចរូប)</span>
                </button>
                <button
                  type="button"
                  onClick={() => applyModePreset('book')}
                  className={`py-2.5 px-3 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap transition ${
                    config.layoutMode === 'book'
                      ? 'bg-white dark:bg-slate-700 text-blue-700 dark:text-blue-300 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                  }`}
                >
                  <BookOpen className="w-4 h-4 shrink-0" />
                  <span>សៀវភៅសិក្សា (Book)</span>
                </button>
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  ជម្រើសក្រប និងក្បាលសន្លឹកប្រឡង
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'both', label: 'ក្រប + ក្បាលប្រឡង' },
                      { id: 'exam-header-only', label: 'ក្បាលប្រឡងដូចរូប' },
                      { id: 'cover-only', label: 'ក្របសៀវភៅ' },
                      { id: 'none', label: 'គ្មានក្រប' },
                    ] as { id: PdfHeaderMode; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateField('headerMode', opt.id)}
                      className={`py-2 px-2.5 rounded-lg border text-xs font-semibold text-center transition ${
                        config.headerMode === opt.id
                          ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {(config.headerMode === 'cover-only' || config.headerMode === 'both') && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1 mr-1">
                    <Palette className="w-3.5 h-3.5" />
                    <span>ពណ៌ក្រប៖</span>
                  </span>
                  {COVER_THEME_OPTIONS.map((theme) => (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => updateField('coverTheme', theme.id)}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition ${
                        config.coverTheme === theme.id
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <span className={`w-3 h-3 rounded-sm ${theme.swatch}`} />
                      <span>{theme.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* 2. Metadata: Name, Date, School, Grade, Subject, Exam Details */}
            <section className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <PenLine className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>២. ព័ត៌មានសៀវភៅ & សន្លឹកកិច្ចការ (ឈ្មោះ · កាលបរិច្ឆេទ · សាលា · ថ្នាក់ · មុខវិជ្ជា)</span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    ឈ្មោះសិស្ស / អ្នករៀបចំ (ទុកទទេដើម្បីព្រីនបន្ទាត់សរសេរដៃ)
                  </label>
                  <input
                    type="text"
                    value={config.studentName}
                    onChange={(e) => updateField('studentName', e.target.value)}
                    placeholder="ឧ. សុខ ចាន់ណា ឬទុកទទេ"
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    កាលបរិច្ឆេទ
                  </label>
                  <input
                    type="text"
                    value={config.dateLabel}
                    onChange={(e) => updateField('dateLabel', e.target.value)}
                    placeholder="ឧ. 10/12/2026"
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    សាលារៀន / មណ្ឌលប្រឡង
                  </label>
                  <input
                    type="text"
                    value={config.schoolName}
                    onChange={(e) => updateField('schoolName', e.target.value)}
                    placeholder="ឧ. វិទ្យាល័យព្រះស៊ីសុវត្ថិ"
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      ថ្នាក់
                    </label>
                    <input
                      type="text"
                      value={config.gradeLevel}
                      onChange={(e) => updateField('gradeLevel', e.target.value)}
                      placeholder="ថ្នាក់ទី ១២"
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      មុខវិជ្ជា (លើក្រប)
                    </label>
                    <input
                      type="text"
                      value={config.subject}
                      onChange={(e) => updateField('subject', e.target.value)}
                      placeholder="គណិតវិទ្យា"
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    ស្ថាប័ន / ក្រសួង
                  </label>
                  <input
                    type="text"
                    value={config.organizationName}
                    onChange={(e) => updateField('organizationName', e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {config.layoutMode === 'book' ? 'ចំណងជើងសៀវភៅ' : 'ឈ្មោះការប្រឡង / វិញ្ញាសា'}
                  </label>
                  <input
                    type="text"
                    value={config.layoutMode === 'book' ? config.bookTitle : config.examTitle}
                    onChange={(e) =>
                      updateField(
                        config.layoutMode === 'book' ? 'bookTitle' : 'examTitle',
                        e.target.value
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {(config.headerMode === 'exam-header-only' ||
                config.headerMode === 'both') && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      សម័យប្រឡង
                    </label>
                    <input
                      type="text"
                      value={config.examSession}
                      onChange={(e) => updateField('examSession', e.target.value)}
                      placeholder="ឧ. ០៥ វិច្ឆិកា"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      វិញ្ញាសា
                    </label>
                    <input
                      type="text"
                      value={config.paperCode}
                      onChange={(e) => updateField('paperCode', e.target.value)}
                      placeholder="វិញ្ញាសាទី ១"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      លេខបន្ទប់
                    </label>
                    <input
                      type="text"
                      value={config.roomNumber}
                      onChange={(e) => updateField('roomNumber', e.target.value)}
                      placeholder="ទុកទទេ / 05"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      លេខតុ
                    </label>
                    <input
                      type="text"
                      value={config.seatNumber}
                      onChange={(e) => updateField('seatNumber', e.target.value)}
                      placeholder="ទុកទទេ / 18"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none"
                    />
                  </div>
                </div>
              )}
            </section>

            {/* 3. Question Filtering: MCQ / Essay + Attempted / Unattempted + Subject / Manual */}
            <section className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <Filter className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>៣. ជ្រើសរើសប្រភេទសំណួរ & ស្ថានភាពធ្វើរួច/មិនទាន់ធ្វើ</span>
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  សរុប {statsSummary.total} · បានធ្វើ {statsSummary.done} · មិនទាន់ធ្វើ {statsSummary.undone}
                </span>
              </div>

              {/* Question Type Toggle */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                    ប្រភេទសំណួរ
                  </span>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                    {(
                      [
                        { id: 'all', label: `ទាំងពីរ (${statsSummary.total})` },
                        { id: 'mcq', label: `ពហុជ្រើស (${statsSummary.mcq})` },
                        { id: 'essay', label: `សរសេរ (${statsSummary.essay})` },
                      ] as { id: PdfQuestionTypeFilter; label: string }[]
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => updateField('questionType', t.id)}
                        className={`py-2 px-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition tabular-nums ${
                          config.questionType === t.id
                            ? 'bg-white dark:bg-slate-700 text-blue-700 dark:text-blue-300 shadow-sm'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Attempt Status Filter */}
                <div>
                  <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                    ស្ថានភាពការធ្វើលំហាត់
                  </span>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                    {(
                      [
                        { id: 'all', label: 'ទាំងអស់' },
                        { id: 'attempted', label: `បានធ្វើរួច (${statsSummary.done})` },
                        { id: 'unattempted', label: `មិនទាន់ធ្វើ (${statsSummary.undone})` },
                      ] as { id: PdfAttemptStatusFilter; label: string }[]
                    ).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => updateField('attemptStatus', s.id)}
                        className={`py-2 px-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition tabular-nums ${
                          config.attemptStatus === s.id
                            ? 'bg-white dark:bg-slate-700 text-blue-700 dark:text-blue-300 shadow-sm'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Subject / Grade / Category / Lesson + Max Count */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <select
                  aria-label="ចម្រោះមុខវិជ្ជា"
                  value={config.subjectFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    setConfig((prev) => ({
                      ...prev,
                      subjectFilter: val,
                      lessonFilter: 'all',
                      subject: val === 'all' ? 'គ្រប់មុខវិជ្ជា' : val,
                    }));
                  }}
                  className="px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none"
                >
                  <option value="all">គ្រប់មុខវិជ្ជា</option>
                  {subjects.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="ចម្រោះកម្រិតថ្នាក់"
                  value={config.gradeFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    setConfig((prev) => ({
                      ...prev,
                      gradeFilter: val,
                      lessonFilter: 'all',
                      gradeLevel: val === 'all' ? prev.gradeLevel : val,
                    }));
                  }}
                  className="px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none"
                >
                  <option value="all">គ្រប់ថ្នាក់</option>
                  {gradeLevels.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="ចម្រោះប្រភេទវិញ្ញាសា"
                  value={config.categoryFilter}
                  onChange={(e) => {
                    setConfig((prev) => ({
                      ...prev,
                      categoryFilter: e.target.value,
                      lessonFilter: 'all',
                    }));
                  }}
                  className="px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none"
                >
                  <option value="all">គ្រប់វិញ្ញាសា</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="ចម្រោះមេរៀន"
                  value={config.lessonFilter}
                  onChange={(e) => updateField('lessonFilter', e.target.value)}
                  className="px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none"
                >
                  <option value="all">គ្រប់មេរៀន</option>
                  {availableLessons.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>

              {/* Filter vs Manual Pick toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  <button
                    type="button"
                    onClick={() => updateField('selectionMode', 'filter')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition ${
                      config.selectionMode === 'filter'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    យកតាមលក្ខខណ្ឌ ({filteredQuestions.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => updateField('selectionMode', 'manual')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition ${
                      config.selectionMode === 'manual'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    ជ្រើសសំណួរដោយដៃ ({config.selectedIds.length})
                  </button>
                </div>

                {config.selectionMode === 'filter' && (
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="pdf-max-count"
                      className="text-xs font-medium text-slate-600 dark:text-slate-400"
                    >
                      កំណត់ចំនួន (0=ទាំងអស់):
                    </label>
                    <input
                      id="pdf-max-count"
                      type="number"
                      min={0}
                      max={300}
                      value={config.maxCount}
                      onChange={(e) =>
                        updateField(
                          'maxCount',
                          Math.max(0, Math.min(300, parseInt(e.target.value, 10) || 0))
                        )
                      }
                      className="w-20 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold tabular-nums outline-none"
                    />
                  </div>
                )}
              </div>

              {config.selectionMode === 'manual' && (
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <input
                      type="text"
                      value={manualSearch}
                      onChange={(e) => setManualSearch(e.target.value)}
                      placeholder="ស្វែងរកសំណួរ..."
                      className="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none"
                    />
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleSelectAllManualPool}
                        className="px-2.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition"
                      >
                        ជ្រើសទាំងអស់ ({manualPool.length})
                      </button>
                      <button
                        type="button"
                        onClick={handleClearManualSelection}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-semibold hover:bg-slate-200/60 dark:hover:bg-slate-700 transition"
                      >
                        សម្អាត
                      </button>
                    </div>
                  </div>
                  <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                    {manualPool.length === 0 ? (
                      <p className="text-xs text-slate-500 text-center py-4">
                        គ្មានសំណួរត្រូវនឹងលក្ខខណ្ឌស្វែងរកទេ
                      </p>
                    ) : (
                      manualPool.map((q) => {
                        const checked = config.selectedIds.includes(q.id);
                        const done = hasQuestionBeenAttempted(q);
                        return (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => toggleManualId(q.id)}
                            className={`w-full text-left px-3 py-2 rounded-lg border text-xs flex items-start gap-2.5 transition ${
                              checked
                                ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-400 dark:border-blue-600'
                                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:bg-slate-100/70'
                            }`}
                          >
                            <span
                              className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                                checked
                                  ? 'bg-blue-600 border-blue-600 text-white'
                                  : 'border-slate-300 dark:border-slate-600'
                              }`}
                            >
                              {checked && <Check className="w-3 h-3" />}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="font-semibold text-slate-800 dark:text-slate-100 line-clamp-1">
                                {q.question}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {q.subject} · {q.type === 'mcq' ? 'ពហុជ្រើស' : 'សរសេរ'} ·{' '}
                                {done ? 'បានធ្វើរួច' : 'មិនទាន់ធ្វើ'}
                              </div>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* 4. Answer Display Mode & Formatting */}
            <section className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>៤. ទម្រង់ចម្លើយ & អត្រាកំណែ</span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    {
                      id: 'end-key',
                      title: 'អត្រាកំណែទំព័រចុងក្រោយ',
                      desc: 'សំណួរទទេសម្រាប់ធ្វើ + ភ្ជាប់អត្រាកំណែនៅទំព័រចុងក្រោយ',
                    },
                    {
                      id: 'inline',
                      title: 'មានចម្លើយស្រាប់',
                      desc: 'បង្ហាញចម្លើយត្រូវ និងការពន្យល់ភ្លាមៗក្រោមសំណួរនីមួយៗ',
                    },
                    {
                      id: 'questions-only',
                      title: 'សំណួរអត់មានចម្លើយ',
                      desc: 'សម្រាប់ព្រីនប្រឡង ឬធ្វើលំហាត់ដោយគ្មានចម្លើយ',
                    },
                  ] as { id: PdfAnswerMode; title: string; desc: string }[]
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => updateField('answerMode', mode.id)}
                    className={`p-3 rounded-xl border text-left transition flex flex-col justify-between gap-1 ${
                      config.answerMode === mode.id
                        ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-500 text-blue-900 dark:text-blue-200 shadow-sm'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/60'
                    }`}
                  >
                    <div className="text-xs font-bold flex items-center justify-between gap-1">
                      <span>{mode.title}</span>
                      {config.answerMode === mode.id && (
                        <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                      {mode.desc}
                    </p>
                  </button>
                ))}
              </div>

              {/* Paper Ruling, Essay Blank Lines & Shuffle Options */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    ប្រភេទបន្ទាត់ចម្លើយសរសេរ
                  </label>
                  <select
                    value={config.paperRuling}
                    onChange={(e) =>
                      updateField('paperRuling', e.target.value as PdfPaperRuling)
                    }
                    className="w-full px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none"
                  >
                    <option value="paper-exam">ក្រដាសប្រឡងស្តង់ដា (បន្ទាត់គែម+ជួរដេក)</option>
                    <option value="paper-lined">ក្រដាសមានបន្ទាត់ជួរដេក</option>
                    <option value="paper-blank">ប្រអប់សទទេ</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    ចំនួនបន្ទាត់ក្រោមសំណួរសរសេរ ({config.essayAnswerLines})
                  </label>
                  <input
                    type="range"
                    min={2}
                    max={12}
                    value={config.essayAnswerLines}
                    onChange={(e) =>
                      updateField('essayAnswerLines', Number(e.target.value))
                    }
                    className="w-full accent-blue-600 mt-2"
                  />
                </div>

                <div className="flex flex-col justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      updateField('shuffleQuestions', !config.shuffleQuestions)
                    }
                    className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                      config.shuffleQuestions
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>ឆ្លាស់លំដាប់សំណួរ</span>
                  </button>
                </div>
              </div>

              {config.answerMode === 'end-key' && (
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none pt-1">
                  <input
                    type="checkbox"
                    checked={config.includeExplanationInKey}
                    onChange={(e) =>
                      updateField('includeExplanationInKey', e.target.checked)
                    }
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>បន្ថែមការពន្យល់លម្អិតក្នុងទំព័រអត្រាកំណែ (សម្រាប់ពហុជ្រើសរើស)</span>
                </label>
              )}
            </section>
          </div>

          {/* RIGHT PANE: Live A4 Preview */}
          <div
            className={`lg:col-span-5 bg-slate-100 dark:bg-slate-950 p-4 flex flex-col min-h-0 overflow-hidden ${
              mobilePane === 'config' ? 'hidden lg:flex' : 'flex'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-3 shrink-0">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>
                  {activePreview ? activePreview.label : 'គំរូទំព័រ A4'}
                </span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={activePreviewIdx <= 0}
                  onClick={() => setActivePreviewIdx((i) => Math.max(0, i - 1))}
                  aria-label="ទំព័រមុន"
                  className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-semibold px-2 tabular-nums text-slate-600 dark:text-slate-300">
                  {previews.length > 0 ? activePreviewIdx + 1 : 0}/{previews.length}
                </span>
                <button
                  type="button"
                  disabled={activePreviewIdx >= previews.length - 1}
                  onClick={() =>
                    setActivePreviewIdx((i) => Math.min(previews.length - 1, i + 1))
                  }
                  aria-label="ទំព័របន្ទាប់"
                  className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Preview Quick Page Buttons */}
            {previews.length > 1 && (
              <div className="flex flex-wrap gap-1.5 mb-3 shrink-0">
                {previews.map((p, idx) => (
                  <button
                    key={`${p.kind}-${p.pageNumber}`}
                    type="button"
                    onClick={() => setActivePreviewIdx(idx)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                      activePreviewIdx === idx
                        ? 'bg-blue-600 text-white'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {p.kind === 'cover'
                      ? 'ក្របសៀវភៅ'
                      : p.kind === 'answer-key'
                        ? `អត្រាកំណែ (ទំព័រ ${p.pageNumber})`
                        : `ទំព័រសំណួរ ${p.pageNumber}`}
                  </button>
                ))}
              </div>
            )}

            {/* Live Rendered Canvas Image */}
            <div className="flex-1 min-h-0 overflow-auto flex items-start justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-200/70 dark:bg-slate-900 p-3 relative">
              {previewLoading && !activePreview && (
                <div className="flex items-center gap-2 text-xs text-slate-500 py-16">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>កំពុងបង្កើតគំរូទំព័រ A4...</span>
                </div>
              )}
              {activePreview && (
                <img
                  src={activePreview.dataUrl}
                  alt={activePreview.label}
                  className="w-full max-w-[420px] h-auto rounded-lg shadow-lg border border-slate-300 dark:border-slate-700 bg-white"
                />
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            នឹងបង្កើត PDF ចំនួន <b>{totalPlannedPages || 1}</b> ទំព័រ · សំណួរសរុប{' '}
            <b>{filteredQuestions.length}</b>
            {config.answerMode === 'end-key' && filteredQuestions.length > 0 && (
              <span> · ភ្ជាប់អត្រាកំណែទំព័រចុងក្រោយ</span>
            )}
          </div>

          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              បិទ
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleDownloadPdf()}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold shadow-sm transition flex items-center gap-2 whitespace-nowrap"
            >
              {exporting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>
                {exporting ? 'កំពុងបង្កើត PDF...' : 'ទាញយក PDF (សៀវភៅ / វិញ្ញាសា)'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
