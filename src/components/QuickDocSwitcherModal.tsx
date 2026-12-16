import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  Layers,
  Search,
  X,
} from 'lucide-react';
import type {
  GeneralWorkDocument,
  GeneralWorkLibraryState,
  PenWorkspaceMode,
  Question,
} from '../types/exam';
import { getFolderDocumentCounts } from '../utils/generalWorkspace';
import { resolvePaperBackgroundCss } from '../utils/paperBackgrounds';

interface QuickDocSwitcherModalProps {
  open: boolean;
  workspaceMode: PenWorkspaceMode;
  library: GeneralWorkLibraryState;
  activeGeneralDocId: string | null;
  sessionQuestions: Question[] | null;
  currentQuestionIndex: number;
  pageLocked: boolean;
  onClose: () => void;
  onSelectGeneralDoc: (doc: GeneralWorkDocument) => void;
  onJumpToStudyQuestion: (index: number) => void;
  onCreateNewGeneralDoc?: (title?: string, folderId?: string) => void;
}

function formatShortTimestamp(ms: number): string {
  try {
    const d = new Date(ms);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return '';
  }
}

export const QuickDocSwitcherModal: React.FC<QuickDocSwitcherModalProps> = ({
  open,
  workspaceMode,
  library,
  activeGeneralDocId,
  sessionQuestions,
  currentQuestionIndex,
  pageLocked,
  onClose,
  onSelectGeneralDoc,
  onJumpToStudyQuestion,
  onCreateNewGeneralDoc,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFolderId, setSelectedFolderId] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<'library' | 'session'>('library');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setSearchQuery('');
    setSelectedFolderId('all');
    setActiveTab('library');
    const id = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 40);
    return () => window.clearTimeout(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const folderCounts = useMemo(
    () => getFolderDocumentCounts(library),
    [library]
  );

  const folderMap = useMemo(
    () => new Map(library.folders.map((f) => [f.id, f])),
    [library.folders]
  );

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return library.documents.filter((doc) => {
      if (selectedFolderId !== 'all' && doc.folderId !== selectedFolderId) {
        return false;
      }
      if (!q) return true;
      const folderName = folderMap.get(doc.folderId)?.name.toLowerCase() || '';
      const inTitle = doc.title.toLowerCase().includes(q);
      const inFolder = folderName.includes(q);
      const inSections = (doc.session.generalDocuments || []).some((sec) =>
        sec.question.toLowerCase().includes(q)
      );
      return inTitle || inFolder || inSections;
    });
  }, [library.documents, selectedFolderId, searchQuery, folderMap]);

  const filteredSessionItems = useMemo(() => {
    const list = sessionQuestions || [];
    const q = searchQuery.trim().toLowerCase();
    return list
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => {
        if (!q) return true;
        return (
          item.question.toLowerCase().includes(q) ||
          item.subject.toLowerCase().includes(q)
        );
      });
  }, [sessionQuestions, searchQuery]);

  if (!open) return null;

  const hasSessionSections = Boolean(
    sessionQuestions &&
      sessionQuestions.length > 0 &&
      (workspaceMode === 'study' || sessionQuestions.length > 1)
  );

  return (
    <div
      data-testid="quick-doc-switcher-modal"
      role="dialog"
      aria-modal="true"
      aria-label="ស្វែងរក និងបើកឯកសារពេលកំពុងធ្វើការងារ"
      onClick={onClose}
      className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88dvh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100"
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/80 dark:bg-slate-800/70">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <FolderOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold truncate">
                ស្វែងរក & បើកឯកសារភ្លាមៗ
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {workspaceMode === 'general'
                  ? 'ឯកសារបច្ចុប្បន្ននឹងត្រូវបានរក្សាទុកស្វ័យប្រវត្តិមុនពេលប្តូរ'
                  : 'ប្តូរទៅលំហាត់ ឬបើកឯកសារក្នុង Folder ដោយមិនចាំបាច់ចាកចេញ'}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="quick-doc-switcher-close-btn"
            onClick={onClose}
            aria-label="បិទផ្ទាំងស្វែងរកឯកសារ"
            className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search Input + Mode Tabs */}
        <div className="p-3.5 sm:p-4 border-b border-slate-100 dark:border-slate-800 space-y-2.5">
          <div className="relative flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                data-testid="quick-doc-search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="វាយឈ្មោះឯកសារ ឈ្មោះ Folder ឬពាក្យគន្លឹះ..."
                aria-label="ស្វែងរកឯកសារ"
                className="w-full pl-9 pr-9 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:border-indigo-500 text-xs sm:text-sm font-medium outline-none transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="សម្អាតពាក្យស្វែងរក"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {onCreateNewGeneralDoc && activeTab === 'library' && (
              <button
                type="button"
                data-testid="quick-doc-create-btn"
                onClick={() =>
                  onCreateNewGeneralDoc(
                    searchQuery.trim() || undefined,
                    selectedFolderId !== 'all' ? selectedFolderId : undefined
                  )
                }
                className="min-h-[40px] px-3 py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap shadow-xs transition"
              >
                <FilePlus2 className="w-4 h-4" />
                <span>បង្កើតថ្មី</span>
              </button>
            )}
          </div>

          {hasSessionSections && (
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setActiveTab('library')}
                className={`py-1.5 px-2 rounded-lg text-xs font-bold transition ${
                  activeTab === 'library'
                    ? 'bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-200 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                ឯកសារក្នុង Folder ({library.documents.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('session')}
                className={`py-1.5 px-2 rounded-lg text-xs font-bold transition ${
                  activeTab === 'session'
                    ? 'bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-200 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {workspaceMode === 'general'
                  ? `ផ្នែកក្នុងឯកសារ (${sessionQuestions?.length || 0})`
                  : `លំហាត់ក្នុងវគ្គនេះ (${sessionQuestions?.length || 0})`}
              </button>
            </div>
          )}

          {activeTab === 'library' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedFolderId('all')}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition whitespace-nowrap ${
                  selectedFolderId === 'all'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                ទាំងអស់ ({library.documents.length})
              </button>
              {library.folders.map((folder) => {
                const count = folderCounts[folder.id] || 0;
                const active = selectedFolderId === folder.id;
                return (
                  <button
                    key={folder.id}
                    type="button"
                    onClick={() => setSelectedFolderId(folder.id)}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 transition whitespace-nowrap ${
                      active
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Folder className="w-3 h-3 shrink-0" />
                    <span>{folder.name}</span>
                    <span className="opacity-80 tabular-nums">({count})</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Results List */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-2">
          {activeTab === 'library' ? (
            filteredDocs.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <FileText className="w-9 h-9 mx-auto text-slate-300 dark:text-slate-600" />
                <p className="text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400">
                  {searchQuery.trim()
                    ? `រកមិនឃើញឯកសារសម្រាប់ "${searchQuery.trim()}" ទេ`
                    : 'មិនទាន់មានឯកសារនៅក្នុង Folder នេះទេ'}
                </p>
              </div>
            ) : (
              filteredDocs.map((doc) => {
                const folderName = folderMap.get(doc.folderId)?.name || 'ទូទៅ';
                const totalDocPages = Object.values(doc.session.pageCounts || {}).reduce(
                  (sum, n) => sum + (Number(n) || 0),
                  0
                );
                const sectionCount = doc.session.generalDocuments?.length || doc.session.questionIds.length || 1;
                const isCurrent =
                  workspaceMode === 'general' && doc.id === activeGeneralDocId;
                const bgCss = resolvePaperBackgroundCss(doc.session.paperBackground);

                return (
                  <button
                    key={doc.id}
                    type="button"
                    data-testid={`quick-doc-item-${doc.id}`}
                    onClick={() => onSelectGeneralDoc(doc)}
                    className={`w-full text-left p-3 rounded-2xl border transition flex items-center justify-between gap-3 ${
                      isCurrent
                        ? 'bg-indigo-50/90 dark:bg-indigo-950/50 border-indigo-400 dark:border-indigo-700'
                        : 'bg-slate-50 hover:bg-indigo-50/60 dark:bg-slate-800/70 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div
                        style={bgCss ? { background: bgCss } : undefined}
                        className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                          bgCss
                            ? 'border-white shadow-xs text-slate-900'
                            : 'bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600 text-indigo-600 dark:text-indigo-300'
                        }`}
                      >
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-xs sm:text-sm truncate">
                            {doc.title}
                          </span>
                          {isCurrent && (
                            <span className="px-1.5 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-bold inline-flex items-center gap-0.5 shrink-0">
                              <Check className="w-2.5 h-2.5" />
                              <span>កំពុងបើក</span>
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1 font-semibold text-indigo-700 dark:text-indigo-300">
                            <Folder className="w-3 h-3" />
                            {folderName}
                          </span>
                          <span className="tabular-nums">
                            · {sectionCount} ផ្នែក · {Math.max(1, totalDocPages)} ទំព័រ
                          </span>
                          <span className="tabular-nums">
                            · {formatShortTimestamp(doc.updatedAtMs)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <span className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-[11px] font-bold text-indigo-700 dark:text-indigo-200 shrink-0 whitespace-nowrap">
                      {isCurrent ? 'បច្ចុប្បន្ន' : 'បើក'}
                    </span>
                  </button>
                );
              })
            )
          ) : (
            filteredSessionItems.map(({ item, idx }) => {
              const isCurrent = idx === currentQuestionIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={pageLocked}
                  onClick={() => onJumpToStudyQuestion(idx)}
                  className={`w-full text-left p-3 rounded-2xl border transition flex items-center justify-between gap-3 disabled:opacity-50 ${
                    isCurrent
                      ? 'bg-indigo-50/90 dark:bg-indigo-950/50 border-indigo-400 dark:border-indigo-700'
                      : 'bg-slate-50 hover:bg-indigo-50/60 dark:bg-slate-800/70 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-200 font-bold text-xs flex items-center justify-center shrink-0 tabular-nums">
                      #{idx + 1}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs sm:text-sm line-clamp-2">
                          {item.question}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <Layers className="w-3 h-3" />
                        <span>{item.subject}</span>
                        {item.gradeLevel && <span>· {item.gradeLevel}</span>}
                      </div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-[11px] font-bold text-purple-700 dark:text-purple-200 shrink-0 whitespace-nowrap">
                    {isCurrent ? 'កំពុងធ្វើ' : 'ទៅទីនេះ'}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
