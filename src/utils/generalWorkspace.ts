import type {
  GeneralWorkDocument,
  GeneralWorkFolder,
  GeneralWorkLibraryState,
  PaperSizeMode,
  PaperStyle,
  PenWorkspaceMode,
  Question,
  SavedPenSession,
} from '../types/exam';
import { saveGeneralLibraryToIdb } from './offlineStore';

export const GENERAL_LIBRARY_STORAGE_KEY = 'smart_exam_pro_general_library_v1';
export const DEFAULT_GENERAL_FOLDER_ID = 'folder_default';
export const GENERAL_LIBRARY_CHANGED_EVENT = 'smart-exam-general-library-changed';
export const GENERAL_LIBRARY_SYNCED_EVENT = 'smart-exam-general-library-synced';

let cachedGeneralLibrary: GeneralWorkLibraryState | null = null;

export function hydrateGeneralLibraryCache(state: GeneralWorkLibraryState): void {
  cachedGeneralLibrary = normalizeGeneralLibrary(state);
}

export const GENERAL_FOLDER_COLORS: GeneralWorkFolder['color'][] = [
  'indigo',
  'emerald',
  'amber',
  'rose',
  'sky',
];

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

export function createDefaultGeneralFolder(nowMs = Date.now()): GeneralWorkFolder {
  return {
    id: DEFAULT_GENERAL_FOLDER_ID,
    name: 'ទូទៅ',
    color: 'indigo',
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };
}

export function createEmptyGeneralLibrary(nowMs = Date.now()): GeneralWorkLibraryState {
  return {
    folders: [createDefaultGeneralFolder(nowMs)],
    documents: [],
  };
}

export function normalizeGeneralLibrary(
  raw: unknown,
  nowMs = Date.now()
): GeneralWorkLibraryState {
  const fallback = createEmptyGeneralLibrary(nowMs);
  if (!raw || typeof raw !== 'object') return fallback;
  const candidate = raw as Partial<GeneralWorkLibraryState>;

  const rawFolders = Array.isArray(candidate.folders) ? candidate.folders : [];
  const folderMap = new Map<string, GeneralWorkFolder>();
  folderMap.set(DEFAULT_GENERAL_FOLDER_ID, createDefaultGeneralFolder(nowMs));

  for (const f of rawFolders) {
    if (!f || typeof f !== 'object' || typeof f.id !== 'string' || !f.id.trim()) continue;
    const id = f.id.trim();
    const color: GeneralWorkFolder['color'] = GENERAL_FOLDER_COLORS.includes(
      f.color as GeneralWorkFolder['color']
    )
      ? (f.color as GeneralWorkFolder['color'])
      : 'indigo';
    folderMap.set(id, {
      id,
      name: typeof f.name === 'string' && f.name.trim() ? f.name.trim() : 'ថតឯកសារ',
      color,
      createdAtMs: typeof f.createdAtMs === 'number' ? f.createdAtMs : nowMs,
      updatedAtMs: typeof f.updatedAtMs === 'number' ? f.updatedAtMs : nowMs,
    });
  }

  const rawDocs = Array.isArray(candidate.documents) ? candidate.documents : [];
  const documents: GeneralWorkDocument[] = [];
  for (const d of rawDocs) {
    if (!d || typeof d !== 'object' || typeof d.id !== 'string' || !d.session) continue;
    const safeFolderId =
      typeof d.folderId === 'string' && folderMap.has(d.folderId)
        ? d.folderId
        : DEFAULT_GENERAL_FOLDER_ID;
    const summary = resolveGeneralDraftSummary(d.session);
    documents.push({
      id: d.id,
      folderId: safeFolderId,
      title: typeof d.title === 'string' && d.title.trim() ? d.title.trim() : summary.title,
      presetId: d.presetId,
      session: {
        ...d.session,
        mode: 'pen_general',
        workspaceMode: 'general',
        folderId: safeFolderId,
        generalDocId: d.id,
      },
      sectionCount:
        typeof d.sectionCount === 'number' && d.sectionCount > 0
          ? d.sectionCount
          : summary.sectionCount,
      pageCount:
        typeof d.pageCount === 'number' && d.pageCount > 0
          ? d.pageCount
          : summary.totalPages,
      createdAtMs: typeof d.createdAtMs === 'number' ? d.createdAtMs : nowMs,
      updatedAtMs: typeof d.updatedAtMs === 'number' ? d.updatedAtMs : nowMs,
    });
  }

  documents.sort((a, b) => b.updatedAtMs - a.updatedAtMs);

  return {
    folders: Array.from(folderMap.values()),
    documents,
  };
}

export function loadGeneralLibrary(): GeneralWorkLibraryState {
  if (cachedGeneralLibrary) return cachedGeneralLibrary;
  if (typeof window === 'undefined') return createEmptyGeneralLibrary();
  try {
    const raw = window.localStorage.getItem(GENERAL_LIBRARY_STORAGE_KEY);
    if (!raw) return createEmptyGeneralLibrary();
    const normalized = normalizeGeneralLibrary(JSON.parse(raw));
    cachedGeneralLibrary = normalized;
    return normalized;
  } catch {
    return createEmptyGeneralLibrary();
  }
}

export function persistGeneralLibrary(
  state: GeneralWorkLibraryState,
  options?: { silent?: boolean }
): {
  ok: boolean;
  quotaExceeded?: boolean;
  localStorageQuotaExceeded?: boolean;
} {
  cachedGeneralLibrary = state;
  if (typeof window === 'undefined') return { ok: true };

  // Always persist the full lossless library in IndexedDB (even when localStorage is full)
  void saveGeneralLibraryToIdb(state);

  let localStorageQuotaExceeded = false;
  try {
    window.localStorage.setItem(GENERAL_LIBRARY_STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    localStorageQuotaExceeded =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' || err.code === 22);
  }

  if (!options?.silent) {
    window.dispatchEvent(
      new CustomEvent<GeneralWorkLibraryState>(GENERAL_LIBRARY_CHANGED_EVENT, {
        detail: state,
      })
    );
  }

  return {
    ok: true,
    localStorageQuotaExceeded,
  };
}

export function createGeneralFolder(
  state: GeneralWorkLibraryState,
  params: {
    name: string;
    color?: GeneralWorkFolder['color'];
    nowMs?: number;
  }
): { nextState: GeneralWorkLibraryState; created: GeneralWorkFolder } {
  const nowMs = params.nowMs ?? Date.now();
  const cleanName = params.name.trim().slice(0, 80) || 'Folder ថ្មី';
  const color =
    params.color && GENERAL_FOLDER_COLORS.includes(params.color)
      ? params.color
      : GENERAL_FOLDER_COLORS[state.folders.length % GENERAL_FOLDER_COLORS.length];
  const created: GeneralWorkFolder = {
    id: `folder_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    color,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };
  return {
    nextState: {
      ...state,
      folders: [...state.folders, created],
    },
    created,
  };
}

export function renameGeneralFolder(
  state: GeneralWorkLibraryState,
  folderId: string,
  nextName: string,
  nowMs = Date.now()
): GeneralWorkLibraryState {
  const trimmed = nextName.trim().slice(0, 80);
  if (!trimmed) return state;
  return {
    ...state,
    folders: state.folders.map((f) =>
      f.id === folderId ? { ...f, name: trimmed, updatedAtMs: nowMs } : f
    ),
  };
}

export function deleteGeneralFolder(
  state: GeneralWorkLibraryState,
  folderId: string,
  nowMs = Date.now()
): GeneralWorkLibraryState {
  if (folderId === DEFAULT_GENERAL_FOLDER_ID) return state;
  return {
    folders: state.folders.filter((f) => f.id !== folderId),
    documents: state.documents.map((doc) =>
      doc.folderId === folderId
        ? {
            ...doc,
            folderId: DEFAULT_GENERAL_FOLDER_ID,
            updatedAtMs: nowMs,
            session: { ...doc.session, folderId: DEFAULT_GENERAL_FOLDER_ID },
          }
        : doc
    ),
  };
}

export function saveDocumentToGeneralLibrary(
  state: GeneralWorkLibraryState,
  params: {
    docId?: string | null;
    folderId?: string | null;
    title?: string;
    presetId?: 'notes' | 'presentation' | 'sketch';
    session: SavedPenSession;
    nowMs?: number;
  }
): { nextState: GeneralWorkLibraryState; savedDoc: GeneralWorkDocument } {
  const nowMs = params.nowMs ?? Date.now();
  const folderExists =
    params.folderId && state.folders.some((f) => f.id === params.folderId);
  const safeFolderId = folderExists ? params.folderId! : DEFAULT_GENERAL_FOLDER_ID;
  const existing = params.docId
    ? state.documents.find((d) => d.id === params.docId)
    : undefined;
  const targetDocId =
    existing?.id ||
    (params.docId && params.docId.trim()
      ? params.docId.trim()
      : `gdoc_${nowMs}_${Math.random().toString(36).slice(2, 6)}`);

  const summary = resolveGeneralDraftSummary(params.session);
  const finalTitle = (params.title || '').trim() || summary.title;

  const savedDoc: GeneralWorkDocument = {
    id: targetDocId,
    folderId: safeFolderId,
    title: finalTitle,
    presetId: params.presetId ?? existing?.presetId,
    session: {
      ...params.session,
      mode: 'pen_general',
      workspaceMode: 'general',
      folderId: safeFolderId,
      generalDocId: targetDocId,
      generalTitle: finalTitle,
      savedAtMs: nowMs,
    },
    sectionCount: summary.sectionCount,
    pageCount: summary.totalPages,
    createdAtMs: existing?.createdAtMs ?? nowMs,
    updatedAtMs: nowMs,
  };

  const remaining = state.documents.filter((d) => d.id !== targetDocId);
  return {
    nextState: {
      ...state,
      folders: state.folders.map((f) =>
        f.id === safeFolderId ? { ...f, updatedAtMs: nowMs } : f
      ),
      documents: [savedDoc, ...remaining],
    },
    savedDoc,
  };
}

export function moveGeneralDocument(
  state: GeneralWorkLibraryState,
  docId: string,
  targetFolderId: string,
  nowMs = Date.now()
): GeneralWorkLibraryState {
  if (!state.folders.some((f) => f.id === targetFolderId)) return state;
  return {
    ...state,
    documents: state.documents.map((d) =>
      d.id === docId
        ? {
            ...d,
            folderId: targetFolderId,
            updatedAtMs: nowMs,
            session: { ...d.session, folderId: targetFolderId },
          }
        : d
    ),
  };
}

export function duplicateGeneralDocument(
  state: GeneralWorkLibraryState,
  docId: string,
  nowMs = Date.now()
): { nextState: GeneralWorkLibraryState; duplicated: GeneralWorkDocument | null } {
  const source = state.documents.find((d) => d.id === docId);
  if (!source) return { nextState: state, duplicated: null };
  const copyTitle = `${source.title} (ច្បាប់ចម្លង)`;
  const copyId = `gdoc_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
  const clonedDocs = source.session.generalDocuments?.map((q) => ({ ...q }));
  if (clonedDocs && clonedDocs[0]) {
    clonedDocs[0] = { ...clonedDocs[0], question: copyTitle };
  }
  const clonedSession: SavedPenSession = {
    ...source.session,
    generalDocId: copyId,
    generalTitle: copyTitle,
    generalDocuments: clonedDocs,
    savedAtMs: nowMs,
  };
  const { nextState, savedDoc } = saveDocumentToGeneralLibrary(state, {
    docId: copyId,
    folderId: source.folderId,
    title: copyTitle,
    presetId: source.presetId,
    session: clonedSession,
    nowMs,
  });
  return { nextState, duplicated: savedDoc };
}

export function deleteGeneralDocument(
  state: GeneralWorkLibraryState,
  docId: string
): GeneralWorkLibraryState {
  return {
    ...state,
    documents: state.documents.filter((d) => d.id !== docId),
  };
}

export function getFolderDocumentCounts(
  state: GeneralWorkLibraryState
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const f of state.folders) {
    counts[f.id] = 0;
  }
  for (const d of state.documents) {
    counts[d.folderId] = (counts[d.folderId] ?? 0) + 1;
  }
  return counts;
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
