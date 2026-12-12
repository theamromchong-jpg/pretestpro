import type {
  PaperSizeMode,
  PaperStyle,
  PenWorkspaceMode,
  Question,
  SavedPenSession,
} from '../types/exam';

export interface GeneralWorkPresetOption {
  id: 'notes' | 'presentation' | 'sketch';
  label: string;
  description: string;
  defaultTitle: string;
  paperStyle: PaperStyle;
  paperSize: PaperSizeMode;
  initialPages: number;
}

export const GENERAL_WORK_PRESETS: GeneralWorkPresetOption[] = [
  {
    id: 'notes',
    label: 'កត់ត្រា & ឯកសារ',
    description: 'ក្រដាសមានបន្ទាត់សម្រាប់កំណត់ហេតុ ផែនការ ឬអត្ថបទទូទៅ',
    defaultTitle: 'កំណត់ត្រាការងារទូទៅ',
    paperStyle: 'paper-lined',
    paperSize: 'screen',
    initialPages: 1,
  },
  {
    id: 'presentation',
    label: 'បទបង្ហាញស្លាយ',
    description: 'ទំព័រផ្តេក A4 ជាច្រើនស្លាយសម្រាប់ធ្វើបទបង្ហាញផ្ទាល់',
    defaultTitle: 'បទបង្ហាញស្លាយថ្មី',
    paperStyle: 'paper-blank',
    paperSize: 'a4-landscape',
    initialPages: 3,
  },
  {
    id: 'sketch',
    label: 'គូសប្លង់ & ក្រឡា',
    description: 'ក្រដាសក្រឡាការ៉ូសម្រាប់គូសរូប តារាង ឬគណនាការងារ',
    defaultTitle: 'គូសប្លង់ការងារទូទៅ',
    paperStyle: 'paper-grid',
    paperSize: 'screen',
    initialPages: 1,
  },
];

export function clampGeneralInitialPages(raw: number | string): number {
  const num = typeof raw === 'number' ? raw : parseInt(raw, 10);
  if (!Number.isFinite(num)) return 1;
  return Math.max(1, Math.min(30, Math.round(num)));
}

export function createGeneralWorkSection(params?: {
  id?: string;
  title?: string;
  sectionNumber?: number;
  categoryLabel?: string;
  nowMs?: number;
}): Question {
  const nowMs = params?.nowMs ?? Date.now();
  const sectionNumber = Math.max(1, Math.round(params?.sectionNumber ?? 1));
  const cleanTitle = (params?.title || '').trim();
  const fallbackTitle =
    sectionNumber > 1 ? `ផ្នែកការងារទី ${sectionNumber}` : 'ឯកសារការងារទូទៅ';

  return {
    id:
      params?.id && params.id.trim()
        ? params.id.trim()
        : `general_doc_${nowMs}_${sectionNumber}_${Math.random().toString(36).slice(2, 6)}`,
    type: 'essay',
    subject: params?.categoryLabel?.trim() || 'ការងារទូទៅ',
    categoryId: 'general_work',
    question: cleanTitle || fallbackTitle,
    options: [],
    correctIndex: -1,
    explanation: '',
    status: 'unlearned',
    attempts: 0,
    correctCount: 0,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };
}

export function createGeneralWorkWorkspace(params: {
  title: string;
  initialPages: number | string;
  paperStyle: PaperStyle;
  paperSize: PaperSizeMode;
  nowMs?: number;
}): {
  documents: Question[];
  pageCounts: Record<string, number>;
  paperStyle: PaperStyle;
  paperSize: PaperSizeMode;
} {
  const nowMs = params.nowMs ?? Date.now();
  const pages = clampGeneralInitialPages(params.initialPages);
  const firstDoc = createGeneralWorkSection({
    title: params.title,
    sectionNumber: 1,
    nowMs,
  });

  return {
    documents: [firstDoc],
    pageCounts: { [firstDoc.id]: pages },
    paperStyle: params.paperStyle,
    paperSize: params.paperSize,
  };
}

export function resolveGeneralDraftSummary(draft: SavedPenSession): {
  title: string;
  sectionCount: number;
  totalPages: number;
} {
  const docs = draft.generalDocuments || [];
  const ids = docs.length > 0 ? docs.map((d) => d.id) : draft.questionIds;
  const totalPages = ids.reduce(
    (sum, id) => sum + Math.max(1, draft.pageCounts[id] ?? 1),
    0
  );
  const title =
    (draft.generalTitle || '').trim() ||
    (docs[0]?.question || '').trim() ||
    'ឯកសារការងារទូទៅ';

  return {
    title,
    sectionCount: Math.max(1, ids.length),
    totalPages: Math.max(1, totalPages),
  };
}

export function formatPenSheetHeaderLabel(meta: {
  questionIndex: number;
  subject: string;
  gradeLevel?: string;
  pageIndex: number;
  totalPagesInQuestion: number;
  workspaceMode?: PenWorkspaceMode;
}): string {
  const pagePart = `ទំព័រ ${meta.pageIndex + 1}/${meta.totalPagesInQuestion}`;
  if (meta.workspaceMode === 'general') {
    const label = (meta.subject || '').trim() || 'ការងារទូទៅ';
    return `${label} · ផ្នែកទី ${meta.questionIndex + 1} — ${pagePart}`;
  }
  const grade = meta.gradeLevel ? ` (${meta.gradeLevel})` : '';
  return `លំហាត់ទី ${meta.questionIndex + 1} · ${meta.subject}${grade} — ${pagePart}`;
}

export function formatPenSheetShortLabel(meta: {
  questionIndex: number;
  pageIndex: number;
  totalPagesInQuestion: number;
  workspaceMode?: PenWorkspaceMode;
}): string {
  if (meta.workspaceMode === 'general') {
    return `ផ្នែកទី ${meta.questionIndex + 1} • ទំព័រ ${meta.pageIndex + 1}/${meta.totalPagesInQuestion}`;
  }
  return `លំហាត់ទី ${meta.questionIndex + 1} • ទំព័រ ${meta.pageIndex + 1}/${meta.totalPagesInQuestion}`;
}

export function formatSlideshowItemBadge(
  slideIdx: number,
  questionIndex: number,
  workspaceMode?: PenWorkspaceMode
): string {
  if (workspaceMode === 'general') {
    return `ស្លាយ ${slideIdx + 1} · ផ្នែក ${questionIndex + 1}`;
  }
  return `ស្លាយ ${slideIdx + 1} · លំហាត់ ${questionIndex + 1}`;
}
