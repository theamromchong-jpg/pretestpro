import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  ArrowRightLeft,
  ArrowUpDown,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  CloudUpload,
  Copy,
  Download,
  DownloadCloud,
  Edit2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  LayoutList,
  Lock,
  LogIn,
  Paperclip,
  Plus,
  Printer,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Table,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AccessStatus,
  BankSubTabId,
  Category,
  Question,
  QuestionSortMode,
  QuestionType,
  ToastKind,
  UserProfile,
  UserRole,
} from '../types/exam';
import {
  type AIDocumentStrategy,
  type AIPromptQuestionMode,
  NO_LESSON_FILTER_KEY,
  buildAIPrompt,
  filterCandidateQuestionsForCategory,
  formatQuestionDateLabel,
  getAvailableLessonOptions,
  getQuestionCreatedAtMs,
  getUniqueGradeLevels,
  getUniqueSubjects,
  isDuplicateQuestion,
  parseAIQuestionsJson,
  parseExcelQuestionRows,
  sortQuestions,
  validateQuestionInput,
} from '../utils/examLogic';
import { extractTextFromDocumentFile } from '../utils/documentTextExtractor';
import {
  type AIPromptTemplateId,
  type DistractorDifficulty,
  type McqSeedItem,
  buildMcqDistractorPrompt,
  createEmptySeedItem,
  getValidSeedItems,
  parseAIDistractorResponse,
} from '../utils/aiPromptTemplates';
import { AiImportPreviewList } from './AiImportPreviewList';
import { EditQuestionModal } from './EditQuestionModal';
import { GradeLevelField } from './GradeLevelField';
import { McqDistractorSeedPanel } from './McqDistractorSeedPanel';
import { QuestionExcelGrid } from './QuestionExcelGrid';
import type { PdfBookInitialPreset } from './PdfBookStudioModal';

interface QuestionBankViewProps {
  subTab: BankSubTabId;
  onChangeSubTab: (sub: BankSubTabId) => void;
  questions: Question[];
  categories: Category[];
  userProfile: UserProfile | null;
  authReady: boolean;
  authLoading: boolean;
  adminUsers: UserProfile[];
  onSignInGoogle: () => void;
  onSubmitAccessRequest: (reason: string) => Promise<void>;
  onAdminUpdateUser: (
    targetUid: string,
    accessStatus: AccessStatus,
    role?: UserRole
  ) => Promise<void>;
  onSeedCloudDefaults: () => Promise<void>;
  onAddQuestion: (q: Question) => void;
  onEditQuestion: (q: Question) => void;
  onDeleteQuestion: (id: string) => void;
  onImportQuestions: (added: Question[], addedCategories?: Category[]) => void;
  onAddCategory: (name: string) => void;
  onEditCategory: (id: string, name: string) => void;
  onDeleteCategory: (id: string) => void;
  onRenameSubject: (oldSubject: string, newSubject: string) => void;
  onMoveQuestionsToSubject: (questionIds: string[], targetSubject: string) => void;
  onAssignQuestionsToCategory: (
    questionIds: string[],
    targetCategoryId: string
  ) => void;
  onExportExcel: () => void;
  onOpenPdfBookStudio?: (preset?: PdfBookInitialPreset) => void;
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

export const QuestionBankView: React.FC<QuestionBankViewProps> = ({
  subTab,
  onChangeSubTab,
  questions,
  categories,
  userProfile,
  authReady,
  authLoading,
  adminUsers,
  onSignInGoogle,
  onSubmitAccessRequest,
  onAdminUpdateUser,
  onSeedCloudDefaults,
  onAddQuestion,
  onEditQuestion,
  onDeleteQuestion,
  onImportQuestions,
  onAddCategory,
  onEditCategory,
  onDeleteCategory,
  onRenameSubject,
  onMoveQuestionsToSubject,
  onAssignQuestionsToCategory,
  onExportExcel,
  onOpenPdfBookStudio,
  onRequestConfirm,
  onNotify,
}) => {
  // Access request form state
  const [requestReason, setRequestReason] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);

  // Admin approval filters
  const [approvalFilter, setApprovalFilter] = useState<'all' | AccessStatus>('pending');
  const [userSearch, setUserSearch] = useState('');

  // Sub-tab 1: Question List filters, sort, view mode & Edit Modal
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [gradeFilter, setGradeFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | QuestionType>('all');
  const [sortBy, setSortBy] = useState<QuestionSortMode>('newest');
  const [listViewMode, setListViewMode] = useState<'cards' | 'excel'>('cards');
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [subjectManagerOpen, setSubjectManagerOpen] = useState(false);
  const [editingSubjectName, setEditingSubjectName] = useState<string | null>(null);
  const [nextSubjectInput, setNextSubjectInput] = useState('');
  const [selectedTransferIds, setSelectedTransferIds] = useState<string[]>([]);
  const [transferBarOpen, setTransferBarOpen] = useState(false);
  const [transferTargetChoice, setTransferTargetChoice] = useState('');
  const [transferCustomSubject, setTransferCustomSubject] = useState('');

  // Sub-tab 2: AI Prompt & Import
  const [aiSubject, setAiSubject] = useState('គណិតវិទ្យា');
  const [aiGradeLevel, setAiGradeLevel] = useState('');
  const [aiCategoryId, setAiCategoryId] = useState(categories[0]?.id || 'cat_1');
  const [aiTopic, setAiTopic] = useState('លីមីត និងដេរីវេ');
  const [aiQtype, setAiQtype] = useState<AIPromptQuestionMode>('mcq');
  const [aiCount, setAiCount] = useState<string>('5');
  const [aiIncludeDocument, setAiIncludeDocument] = useState<boolean>(false);
  const [aiDocumentAllQuestions, setAiDocumentAllQuestions] = useState<boolean>(true);
  const [aiDocumentStrategy, setAiDocumentStrategy] =
    useState<AIDocumentStrategy>('extract-all');
  const [aiDocumentName, setAiDocumentName] = useState<string>('');
  const [aiDocumentContent, setAiDocumentContent] = useState<string>('');
  const [aiDocExtracting, setAiDocExtracting] = useState<boolean>(false);
  const [aiJsonInput, setAiJsonInput] = useState('');
  const aiDocInputRef = useRef<HTMLInputElement | null>(null);
  const aiResponseFileInputRef = useRef<HTMLInputElement | null>(null);

  // Sub-tab 2b: MCQ Distractor Prompt Template state
  const [aiPromptTemplate, setAiPromptTemplate] =
    useState<AIPromptTemplateId>('standard');
  const [mcqSeedItems, setMcqSeedItems] = useState<McqSeedItem[]>(() => [
    createEmptySeedItem('seed_init_1'),
  ]);
  const [distractorDifficulty, setDistractorDifficulty] =
    useState<DistractorDifficulty>('medium');
  const [distractorOptionCount, setDistractorOptionCount] = useState<3 | 4>(4);
  const [distractorShuffle, setDistractorShuffle] = useState<boolean>(true);
  const [distractorIncludeExplanation, setDistractorIncludeExplanation] =
    useState<boolean>(true);

  // Sub-tab 3: Manual Add Question
  const [manType, setManType] = useState<QuestionType>('mcq');
  const [manSubject, setManSubject] = useState('');
  const [manGradeLevel, setManGradeLevel] = useState('');
  const [manLesson, setManLesson] = useState('');
  const [manCategoryId, setManCategoryId] = useState(categories[0]?.id || 'cat_1');
  const [manQuestion, setManQuestion] = useState('');
  const [manOptions, setManOptions] = useState<[string, string, string, string]>([
    '',
    '',
    '',
    '',
  ]);
  const [manCorrect, setManCorrect] = useState<number>(0);
  const [manExplanation, setManExplanation] = useState('');

  // Sub-tab 4: Categories & Category Inspector
  const [newCategoryName, setNewCategoryName] = useState('');
  const [searchCategory, setSearchCategory] = useState('');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    categories[0]?.id || 'cat_1'
  );
  const [assignSubjectFilter, setAssignSubjectFilter] = useState<string>('all');
  const [assignLessonFilter, setAssignLessonFilter] = useState<string>('all');
  const [assignSelectedIds, setAssignSelectedIds] = useState<string[]>([]);

  // Sub-tab 5: Excel file input ref
  const excelInputRef = useRef<HTMLInputElement | null>(null);

  const filteredQuestions = useMemo(() => {
    const filtered = questions.filter((q) => {
      if (subjectFilter !== 'all' && q.subject !== subjectFilter) return false;
      if (gradeFilter !== 'all' && (q.gradeLevel || '').trim() !== gradeFilter) return false;
      if (typeFilter !== 'all' && q.type !== typeFilter) return false;
      if (searchQuery.trim()) {
        const needle = searchQuery.trim().toLowerCase();
        if (
          !q.question.toLowerCase().includes(needle) &&
          !q.subject.toLowerCase().includes(needle) &&
          !(q.gradeLevel || '').toLowerCase().includes(needle) &&
          !(q.lesson || '').toLowerCase().includes(needle)
        ) {
          return false;
        }
      }
      return true;
    });
    return sortQuestions(filtered, sortBy);
  }, [questions, subjectFilter, gradeFilter, typeFilter, searchQuery, sortBy]);

  const isDistractorTemplate = aiPromptTemplate === 'mcq_distractors';
  const targetAiCategoryId = categories.some((c) => c.id === aiCategoryId)
    ? aiCategoryId
    : categories[0]?.id || 'cat_1';

  const distractorPreviewState = useMemo(() => {
    if (!isDistractorTemplate || !aiJsonInput.trim()) {
      return { result: null, error: null as string | null };
    }
    try {
      const result = parseAIDistractorResponse(aiJsonInput, {
        defaultSubject: aiSubject,
        defaultLesson: aiTopic,
        defaultGradeLevel: aiGradeLevel,
        categoryId: targetAiCategoryId,
        existingQuestions: questions,
        seedItems: mcqSeedItems,
        expectedOptionCount: distractorOptionCount,
      });
      return { result, error: null as string | null };
    } catch (err) {
      return {
        result: null,
        error:
          err instanceof Error
            ? err.message
            : 'ទម្រង់ JSON មិនត្រឹមត្រូវទេ!',
      };
    }
  }, [
    isDistractorTemplate,
    aiJsonInput,
    aiSubject,
    aiTopic,
    aiGradeLevel,
    targetAiCategoryId,
    questions,
    mcqSeedItems,
    distractorOptionCount,
  ]);

  const isAdmin = userProfile?.role === 'admin';
  const hasBankAccess =
    Boolean(userProfile) &&
    (userProfile?.role === 'admin' || userProfile?.accessStatus === 'approved');

  // ==================== ACCESS REQUEST / GATE VIEW ====================
  if (!authReady) {
    return (
      <div className="max-w-lg mx-auto bg-white dark:bg-slate-800 p-8 rounded-3xl border border-slate-200 dark:border-slate-700 text-center text-sm text-slate-500">
        កំពុងពិនិត្យស្ថានភាពគណនី...
      </div>
    );
  }

  if (!userProfile) {
    return (
      <div className="max-w-lg mx-auto bg-white dark:bg-slate-800 p-8 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm text-center space-y-5">
        <div className="w-16 h-16 rounded-2xl bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto">
          <Lock className="w-8 h-8" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-bold">
            តម្រូវឱ្យចូលគណនីសម្រាប់ឃ្លាំងសំណួរ & AI
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            សូមចូលប្រើដោយគណនី Google ដើម្បីស្នើសុំសិទ្ធិគ្រប់គ្រងឃ្លាំងសំណួរ ប្រភេទវិញ្ញាសា និងការបង្កើតសំណួរជាមួយ AI។
          </p>
        </div>
        <button
          type="button"
          disabled={authLoading}
          onClick={onSignInGoogle}
          className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-sm shadow-md transition flex items-center justify-center gap-2"
        >
          <LogIn className="w-5 h-5" />
          <span>ចូលដោយប្រើគណនី Google</span>
        </button>
      </div>
    );
  }

  if (!hasBankAccess) {
    const handleSendRequest = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!requestReason.trim()) {
        onNotify('សូមសរសេរហេតុផល ឬមុខវិជ្ជាដែលអ្នកត្រូវការប្រើប្រាស់!', 'warning');
        return;
      }
      setSubmittingRequest(true);
      try {
        await onSubmitAccessRequest(requestReason);
        setRequestReason('');
      } finally {
        setSubmittingRequest(false);
      }
    };

    return (
      <div className="max-w-xl mx-auto bg-white dark:bg-slate-800 p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm space-y-6">
        <div className="flex items-start gap-4">
          <div
            className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${
              userProfile.accessStatus === 'pending'
                ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400'
                : userProfile.accessStatus === 'rejected'
                  ? 'bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400'
                  : 'bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400'
            }`}
          >
            {userProfile.accessStatus === 'pending' ? (
              <Clock className="w-7 h-7" />
            ) : userProfile.accessStatus === 'rejected' ? (
              <XCircle className="w-7 h-7" />
            ) : (
              <ShieldCheck className="w-7 h-7" />
            )}
          </div>
          <div className="space-y-1">
            <h2 className="text-lg sm:text-xl font-bold">
              {userProfile.accessStatus === 'pending'
                ? 'កំពុងរង់ចាំការអនុម័តពី Admin'
                : userProfile.accessStatus === 'rejected'
                  ? 'សំណើសុំសិទ្ធិត្រូវបានបដិសេធ'
                  : 'ស្នើសុំសិទ្ធិប្រើប្រាស់ឃ្លាំងសំណួរ និង AI'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              គណនី៖ <span className="font-semibold">{userProfile.email}</span>
            </p>
          </div>
        </div>

        {userProfile.accessStatus === 'pending' ? (
          <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 space-y-2 text-sm">
            <p className="font-semibold text-amber-800 dark:text-amber-300">
              សំណើរបស់អ្នកត្រូវបានផ្ញើទៅកាន់ Admin រួចរាល់ហើយ។
            </p>
            {userProfile.requestReason && (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                មូលហេតុដែលបានផ្ញើ៖ {userProfile.requestReason}
              </p>
            )}
            <p className="text-xs text-slate-500 dark:text-slate-400">
              អ្នកនៅតែអាចហ្វឹកហាត់ពហុជ្រើសរើស សរសេរ និងប្រឡងកំណត់ម៉ោងបានជាធម្មតា ខណៈពេលរង់ចាំការអនុម័ត។
            </p>
          </div>
        ) : (
          <form onSubmit={handleSendRequest} className="space-y-4">
            {userProfile.accessStatus === 'rejected' && (
              <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300">
                សំណើមុនរបស់អ្នកមិនទាន់ត្រូវបានអនុម័តទេ។ អ្នកអាចបំពេញព័ត៌មានបន្ថែម ហើយផ្ញើសំណើម្តងទៀតបាន។
              </div>
            )}

            <div>
              <label
                htmlFor="access-request-reason"
                className="block text-xs font-semibold mb-1.5"
              >
                គោលបំណង ឬមុខវិជ្ជាដែលត្រូវការបង្កើតសំណួរ
              </label>
              <textarea
                id="access-request-reason"
                rows={4}
                maxLength={500}
                value={requestReason}
                onChange={(e) => setRequestReason(e.target.value)}
                placeholder="ឧ. ខ្ញុំជាគ្រូបង្រៀនគណិតវិទ្យា ត្រូវការបង្កើតវិញ្ញាសាបាក់ឌុប និងនាំចូលសំណួរតាម AI..."
                className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <button
              type="submit"
              disabled={submittingRequest}
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-sm shadow transition flex items-center justify-center gap-2"
            >
              <Send className="w-4 h-4" />
              <span>
                {submittingRequest ? 'កំពុងផ្ញើសំណើ...' : 'ផ្ញើសំណើសុំសិទ្ធិទៅ Admin'}
              </span>
            </button>
          </form>
        )}
      </div>
    );
  }

  // ==================== AUTHORIZED QUESTION BANK & ADMIN UI ====================
  const subjects = getUniqueSubjects(questions);
  const gradeLevels = getUniqueGradeLevels(questions);
  const pendingUsersCount = adminUsers.filter((u) => u.accessStatus === 'pending').length;

  const activeSelectedIds = selectedTransferIds.filter((id) =>
    questions.some((q) => q.id === id)
  );
  const resolvedTransferChoice =
    transferTargetChoice &&
    (transferTargetChoice === '__custom__' || subjects.includes(transferTargetChoice))
      ? transferTargetChoice
      : subjects.find((s) => s !== subjectFilter) || (subjects[0] ?? '__custom__');

  const toggleTransferId = (id: string) => {
    setSelectedTransferIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleTransferBar = () => {
    setTransferBarOpen((prev) => {
      const next = !prev;
      if (next && !transferTargetChoice) {
        const defaultTarget =
          subjects.find((s) => s !== subjectFilter) || (subjects[0] ?? '__custom__');
        setTransferTargetChoice(defaultTarget);
      }
      return next;
    });
  };

  const filteredUsers = adminUsers.filter((u) => {
    if (approvalFilter !== 'all' && u.accessStatus !== approvalFilter) return false;
    if (userSearch.trim()) {
      const needle = userSearch.trim().toLowerCase();
      if (
        !u.displayName.toLowerCase().includes(needle) &&
        !u.email.toLowerCase().includes(needle)
      ) {
        return false;
      }
    }
    return true;
  });

  const validMcqSeedCount = getValidSeedItems(mcqSeedItems).length;

  const aiPromptText = isDistractorTemplate
    ? buildMcqDistractorPrompt({
        subject: aiSubject,
        topic: aiTopic,
        gradeLevel: aiGradeLevel,
        items: mcqSeedItems,
        difficulty: distractorDifficulty,
        optionCount: distractorOptionCount,
        shuffleOptions: distractorShuffle,
        includeExplanation: distractorIncludeExplanation,
      })
    : buildAIPrompt({
        subject: aiSubject,
        topic: aiTopic,
        gradeLevel: aiGradeLevel,
        count: parseInt(aiCount, 10) || 5,
        qtype: aiQtype,
        includeDocument: aiIncludeDocument,
        documentAllQuestions: aiDocumentAllQuestions,
        documentStrategy: aiDocumentStrategy,
        documentName: aiDocumentName,
        documentContent: aiDocumentContent,
      });

  const handleSelectAiDocumentFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAiDocExtracting(true);
    try {
      const result = await extractTextFromDocumentFile(file);
      setAiDocumentName(result.fileName);
      setAiIncludeDocument(true);
      if (result.extracted && result.text) {
        setAiDocumentContent(result.text);
        onNotify(
          `បានដកស្រង់អត្ថបទពី "${result.fileName}" ចូលក្នុង Prompt រួចរាល់!`,
          'success'
        );
      } else {
        setAiDocumentContent('');
        onNotify(
          `បានភ្ជាប់ឈ្មោះឯកសារ "${result.fileName}"។ ពេលបិទភ្ជាប់ Prompt ក្នុង Gemini/ChatGPT សូមភ្ជាប់ឯកសារនេះទៅជាមួយផង។`,
          'info'
        );
      }
    } catch {
      onNotify('មិនអាចអានឯកសារនេះបានទេ សូមសាកល្បងម្តងទៀត ឬបិទភ្ជាប់អត្ថបទដោយផ្ទាល់។', 'warning');
    } finally {
      setAiDocExtracting(false);
      if (aiDocInputRef.current) aiDocInputRef.current.value = '';
    }
  };

  const handleCopyPrompt = async () => {
    if (isDistractorTemplate && validMcqSeedCount === 0) {
      onNotify(
        'សូមបញ្ចូលយ៉ាងតិច ១ សំណួរ និងចម្លើយត្រឹមត្រូវជាមុនសិន!',
        'warning'
      );
      return;
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(aiPromptText);
      } else {
        const area = document.createElement('textarea');
        area.value = aiPromptText;
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        document.body.removeChild(area);
      }
      onNotify(
        'បានចម្លងគំរូពាក្យបញ្ជា AI រួចរាល់! សូមបិទភ្ជាប់ក្នុង Gemini ឬ ChatGPT។',
        'success'
      );
    } catch {
      onNotify('មិនអាចចម្លងដោយស្វ័យប្រវត្តិទេ សូមជ្រើសរើស និងចម្លងដោយដៃ។', 'warning');
    }
  };

  const handleDownloadPromptTxt = () => {
    if (isDistractorTemplate && validMcqSeedCount === 0) {
      onNotify(
        'សូមបញ្ចូលយ៉ាងតិច ១ សំណួរ និងចម្លើយត្រឹមត្រូវជាមុនសិន!',
        'warning'
      );
      return;
    }
    const blob = new Blob([aiPromptText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeSubject = (aiSubject.trim() || 'exam').replace(/[^\p{L}\p{N}_-]+/gu, '_');
    const prefix = isDistractorTemplate ? 'mcq-distractor-prompt' : 'ai-exam-prompt';
    link.href = url;
    link.download = `${prefix}-${safeSubject}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify('បានទាញយកឯកសារ Prompt (.txt) រួចរាល់!', 'success');
  };

  const handleSelectAiResponseFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      if (!content.trim()) {
        onNotify('ឯកសារនេះទទេ មិនមានទិន្នន័យ JSON ទេ។', 'warning');
      } else {
        setAiJsonInput(content);
        onNotify(`បានបើកឯកសារ "${file.name}" ចូលប្រអប់នាំចូលរួចរាល់!`, 'success');
      }
      if (aiResponseFileInputRef.current) aiResponseFileInputRef.current.value = '';
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleImportAI = () => {
    const raw = aiJsonInput.trim();
    if (!raw) {
      onNotify('សូមបិទភ្ជាប់ទិន្នន័យ JSON ពី AI ជាមុនសិន!', 'warning');
      return;
    }

    try {
      const { added, duplicateCount } = isDistractorTemplate
        ? parseAIDistractorResponse(raw, {
            defaultSubject: aiSubject,
            defaultLesson: aiTopic,
            defaultGradeLevel: aiGradeLevel,
            categoryId: targetAiCategoryId,
            existingQuestions: questions,
            seedItems: mcqSeedItems,
            expectedOptionCount: distractorOptionCount,
            nowMs: Date.now(),
          })
        : parseAIQuestionsJson(
            raw,
            aiSubject,
            targetAiCategoryId,
            questions,
            Date.now(),
            aiGradeLevel
          );
      if (added.length > 0) {
        onImportQuestions(
          added.map((q) => ({ ...q, createdBy: userProfile.uid }))
        );
      }
      setAiJsonInput('');

      if (duplicateCount > 0) {
        onRequestConfirm(
          'លទ្ធផលនាំចូល និងការត្រួតពិនិត្យសំណួរជាន់គ្នា',
          `បាននាំចូលសំណួរថ្មីចំនួន ${added.length} សំណួរដោយជោគជ័យ! និងបានរកឃើញសំណួរជាន់គ្នាចំនួន ${duplicateCount} សំណួរដែលត្រូវបានរំលងដោយស្វ័យប្រវត្តិ។`,
          () => {},
          'យល់ព្រម',
          false,
          'info'
        );
      } else {
        onNotify(`បាននាំចូលសំណួរថ្មីចំនួន ${added.length} ដោយជោគជ័យ!`, 'success');
      }
    } catch {
      onNotify('ទម្រង់ JSON មិនត្រឹមត្រូវទេ! សូមពិនិត្យការចម្លងពី AI ម្តងទៀត។', 'error');
    }
  };

  const handleSaveManual = () => {
    const targetCatId = categories.some((c) => c.id === manCategoryId)
      ? manCategoryId
      : categories[0]?.id || 'cat_1';
    const subjectVal = manSubject.trim() || 'ទូទៅ';
    const validationErr = validateQuestionInput({
      type: manType,
      subject: subjectVal,
      categoryId: targetCatId,
      question: manQuestion,
      options: manOptions,
      correctIndex: manType === 'mcq' ? manCorrect : -1,
      explanation: manExplanation,
    });
    if (validationErr) {
      onNotify(validationErr, 'warning');
      return;
    }

    if (isDuplicateQuestion(questions, manQuestion)) {
      onRequestConfirm(
        'រកឃើញសំណួរជាន់គ្នា!',
        'សំណួរនេះមានរួចហើយនៅក្នុងឃ្លាំងសំណួរ។ ប្រព័ន្ធមិនអនុញ្ញាតឱ្យបញ្ចូលទិន្នន័យស្ទួនទេ។',
        () => {},
        'យល់ព្រម',
        false,
        'warning'
      );
      return;
    }

    const cleanGrade = manGradeLevel.trim().slice(0, 80);
    onAddQuestion({
      id: `q_man_${Date.now()}`,
      type: manType,
      subject: subjectVal,
      gradeLevel: cleanGrade || undefined,
      lesson: manLesson.trim() || undefined,
      categoryId: targetCatId,
      question: manQuestion.trim(),
      options: manType === 'mcq' ? manOptions.map((o) => o.trim()) : [],
      correctIndex: manType === 'mcq' ? manCorrect : -1,
      explanation: manExplanation.trim(),
      status: 'unlearned',
      attempts: 0,
      correctCount: 0,
      createdBy: userProfile.uid,
    });

    setManLesson('');
    setManQuestion('');
    setManExplanation('');
    setManOptions(['', '', '', '']);
    onNotify('បានរក្សាទុកសំណួរថ្មីចូលឃ្លាំងរួចរាល់!', 'success');
  };

  const handleAddCat = () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) {
      onNotify('សូមបញ្ចូលឈ្មោះប្រភេទវិញ្ញាសា!', 'warning');
      return;
    }
    if (categories.some((c) => c.name.trim().toLowerCase() === trimmed.toLowerCase())) {
      onNotify('ប្រភេទវិញ្ញាសានេះមានរួចហើយ!', 'warning');
      return;
    }
    onAddCategory(trimmed);
    setNewCategoryName('');
  };

  const handleExcelUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const buffer = ev.target?.result;
        if (!(buffer instanceof ArrayBuffer)) {
          throw new Error('Invalid file');
        }
        const data = new Uint8Array(buffer);
        const wb = XLSX.read(data, { type: 'array' });
        const ws = wb.Sheets['Questions'] || wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws);

        const { addedQuestions, addedCategories, duplicateCount } =
          parseExcelQuestionRows(rows, questions, categories);

        onImportQuestions(
          addedQuestions.map((q) => ({ ...q, createdBy: userProfile.uid })),
          addedCategories.map((c) => ({ ...c, createdBy: userProfile.uid }))
        );
        onRequestConfirm(
          'លទ្ធផលនាំចូលពី Excel',
          `បាននាំចូលសំណួរថ្មីចំនួន ${addedQuestions.length} សំណួរ។ សំណួរជាន់គ្នាចំនួន ${duplicateCount} ត្រូវបានត្រួតពិនិត្យ និងរំលងដោយស្វ័យប្រវត្តិ។`,
          () => {},
          'យល់ព្រម',
          false,
          'info'
        );
      } catch {
        onNotify('មានបញ្ហាក្នុងការអានឯកសារ Excel!', 'error');
      } finally {
        if (excelInputRef.current) excelInputRef.current.value = '';
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const filteredCategories = categories.filter((c) =>
    c.name.toLowerCase().includes(searchCategory.trim().toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Sub-navigation Tabs inside Question Bank */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 border-b border-slate-200 dark:border-slate-700 pb-3">
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => onChangeSubTab('list')}
            className={`px-2.5 py-2.5 sm:px-4 sm:py-2 rounded-xl text-xs sm:text-sm font-bold transition flex items-center justify-center text-center leading-snug ${
              subTab === 'list'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            បញ្ជីសំណួរទាំងអស់
          </button>

          <button
            type="button"
            onClick={() => onChangeSubTab('ai')}
            className={`px-2.5 py-2.5 sm:px-4 sm:py-2 rounded-xl text-xs sm:text-sm font-bold transition flex items-center justify-center gap-1.5 text-center leading-snug ${
              subTab === 'ai'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
            <span>បង្កើត & នាំចូលពី AI</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeSubTab('manual')}
            className={`px-2.5 py-2.5 sm:px-4 sm:py-2 rounded-xl text-xs sm:text-sm font-bold transition flex items-center justify-center text-center leading-snug ${
              subTab === 'manual'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            + បន្ថែមសំណួរដោយដៃ
          </button>

          <button
            type="button"
            onClick={() => onChangeSubTab('categories')}
            className={`px-2.5 py-2.5 sm:px-4 sm:py-2 rounded-xl text-xs sm:text-sm font-bold transition flex items-center justify-center text-center leading-snug ${
              subTab === 'categories'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            គ្រប់គ្រងប្រភេទវិញ្ញាសា
          </button>

          <button
            type="button"
            onClick={() => onChangeSubTab('excel')}
            className={`px-2.5 py-2.5 sm:px-4 sm:py-2 rounded-xl text-xs sm:text-sm font-bold transition flex items-center justify-center gap-1.5 text-center leading-snug ${
              !isAdmin ? 'col-span-2 sm:col-span-1' : ''
            } ${
              subTab === 'excel'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>Excel នាំចេញ/នាំចូល</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => onChangeSubTab('approvals')}
              className={`px-2.5 py-2.5 sm:px-4 sm:py-2 rounded-xl text-xs sm:text-sm font-bold transition flex items-center justify-center gap-1.5 text-center leading-snug ${
                subTab === 'approvals'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>អនុម័តគណនី (Admin)</span>
              {pendingUsersCount > 0 && (
                <span className="bg-rose-500 text-white text-[10px] px-1.5 py-0.5 rounded-full leading-none shrink-0">
                  {pendingUsersCount}
                </span>
              )}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenPdfBookStudio && (
            <button
              type="button"
              onClick={() =>
                onOpenPdfBookStudio({
                  layoutMode: 'book',
                  questionType: typeFilter === 'all' ? 'all' : typeFilter,
                  subjectFilter,
                  gradeFilter,
                })
              }
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-sm flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span>បង្កើតសៀវភៅ / វិញ្ញាសា PDF</span>
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={onSeedCloudDefaults}
              title="បញ្ចូលសំណួរគំរូ និងវិញ្ញាសាដំបូងទៅកាន់ Cloud Firestore"
            className="w-full sm:w-auto px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 text-slate-700 dark:text-slate-200"
          >
            <CloudUpload className="w-4 h-4 text-blue-600 shrink-0" />
            <span>Sync សំណួរគំរូទៅ Cloud</span>
          </button>
          )}
        </div>
      </div>

      {/* SUB-TAB 1: QUESTION LIST (with Sort, Excel Grid, Edit & Delete) */}
      {subTab === 'list' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-800 p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3">
            <div className="w-full sm:flex-1 sm:min-w-[200px] relative">
              <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ស្វែងរកសំណួរ..."
                className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
              />
            </div>

            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
              <select
                aria-label="ចម្រោះតាមមុខវិជ្ជា"
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                className="col-span-2 sm:w-auto min-w-0 p-2 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
              >
                <option value="all">គ្រប់មុខវិជ្ជាទាំងអស់</option>
                {subjects.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  if (subjectFilter !== 'all') {
                    setEditingSubjectName(subjectFilter);
                    setNextSubjectInput(subjectFilter);
                  } else {
                    setEditingSubjectName(null);
                    setNextSubjectInput('');
                  }
                  setSubjectManagerOpen(true);
                }}
                title="កែឈ្មោះមុខវិជ្ជា"
                aria-label="កែឈ្មោះមុខវិជ្ជា"
                className="w-full sm:w-auto px-2.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-900/30 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-xs font-bold flex items-center justify-center gap-1 transition"
              >
                <Edit2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">កែឈ្មោះមុខវិជ្ជា</span>
              </button>
              <button
                type="button"
                onClick={handleToggleTransferBar}
                aria-pressed={transferBarOpen || activeSelectedIds.length > 0}
                title="ជ្រើសរើសសំណួរផ្ទេរទៅមុខវិជ្ជាផ្សេង"
                className={`w-full sm:w-auto px-2.5 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 transition ${
                  transferBarOpen || activeSelectedIds.length > 0
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                    : 'bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-900/30 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                }`}
              >
                <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">ផ្ទេរមុខវិជ្ជា</span>
                {activeSelectedIds.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-white/20 text-[10px] leading-none tabular-nums shrink-0">
                    {activeSelectedIds.length}
                  </span>
                )}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
              <select
                aria-label="ចម្រោះតាមកម្រិតថ្នាក់"
                value={gradeFilter}
                onChange={(e) => setGradeFilter(e.target.value)}
                className="col-span-2 sm:w-auto min-w-0 p-2 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-xs sm:text-sm outline-none"
              >
                <option value="all">គ្រប់កម្រិតថ្នាក់</option>
                {gradeLevels.map((grade) => (
                  <option key={grade} value={grade}>
                    {grade}
                  </option>
                ))}
              </select>

              <select
                aria-label="ចម្រោះតាមប្រភេទសំណួរ"
                value={typeFilter}
                onChange={(e) =>
                  setTypeFilter(e.target.value as 'all' | QuestionType)
                }
                className="w-full sm:w-auto min-w-0 p-2 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-xs sm:text-sm outline-none"
              >
                <option value="all">គ្រប់ប្រភេទ</option>
                <option value="mcq">ពហុជ្រើសរើស (MCQ)</option>
                <option value="essay">សំណួរសរសេរ (Pen/Essay)</option>
              </select>

              <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-xl px-2.5 py-1 min-w-0">
                <ArrowUpDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <select
                  aria-label="រៀបលំដាប់សំណួរ"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as QuestionSortMode)}
                  className="bg-transparent py-1 text-xs font-semibold outline-none w-full min-w-0"
                >
                  <option value="newest">សំណួរទើបបញ្ចូលថ្មី</option>
                  <option value="oldest">សំណួរចាស់</option>
                  <option value="date_updated">តាមកាលបរិច្ឆេទកែប្រែ</option>
                  <option value="alpha_asc">តាមអក្ខរក្រម (ក → អ)</option>
                  <option value="alpha_desc">តាមអក្ខរក្រម (អ → ក)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:flex items-center gap-1 bg-slate-100 dark:bg-slate-700/80 p-1 rounded-xl w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setListViewMode('cards')}
                aria-pressed={listViewMode === 'cards'}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                  listViewMode === 'cards'
                    ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <LayoutList className="w-3.5 h-3.5 shrink-0" />
                <span>ទម្រង់កាត</span>
              </button>
              <button
                type="button"
                onClick={() => setListViewMode('excel')}
                aria-pressed={listViewMode === 'excel'}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                  listViewMode === 'excel'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Table className="w-3.5 h-3.5 shrink-0" />
                <span>តារាង Excel</span>
              </button>
            </div>
          </div>

          {(transferBarOpen || activeSelectedIds.length > 0) && (
            <div className="bg-indigo-50/90 dark:bg-indigo-950/40 p-3.5 rounded-2xl border border-indigo-200 dark:border-indigo-800/80 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs font-bold tabular-nums">
                  បានជ្រើស {activeSelectedIds.length} សំណួរ
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const modifiableIds = filteredQuestions
                      .filter(
                        (q) =>
                          isAdmin || !q.createdBy || q.createdBy === userProfile.uid
                      )
                      .map((q) => q.id);
                    setSelectedTransferIds((prev) =>
                      Array.from(new Set([...prev, ...modifiableIds]))
                    );
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-700 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100/60 dark:hover:bg-slate-700"
                >
                  ជ្រើសទាំងអស់
                </button>
                <button
                  type="button"
                  disabled={activeSelectedIds.length === 0}
                  onClick={() => setSelectedTransferIds([])}
                  className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 disabled:opacity-50"
                >
                  សម្អាត
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:flex-1 sm:justify-end">
                <select
                  aria-label="ជ្រើសរើសមុខវិជ្ជាគោលដៅ"
                  value={resolvedTransferChoice}
                  onChange={(e) => setTransferTargetChoice(e.target.value)}
                  className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-700 text-xs font-semibold outline-none flex-1 min-w-0 sm:flex-initial sm:min-w-[160px]"
                >
                  {subjects.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                  <option value="__custom__">+ បញ្ចូលឈ្មោះមុខវិជ្ជាថ្មី...</option>
                </select>

                {resolvedTransferChoice === '__custom__' && (
                  <input
                    type="text"
                    value={transferCustomSubject}
                    onChange={(e) => setTransferCustomSubject(e.target.value)}
                    aria-label="ឈ្មោះមុខវិជ្ជាគោលដៅថ្មី"
                    placeholder="វាយឈ្មោះមុខវិជ្ជាថ្មី..."
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-indigo-300 dark:border-indigo-700 text-xs outline-none focus:ring-2 focus:ring-indigo-500 w-full sm:w-auto min-w-0 sm:min-w-[180px]"
                  />
                )}

                <div className="flex items-center gap-1.5 w-full sm:w-auto justify-end">
                  <button
                    type="button"
                    disabled={activeSelectedIds.length === 0}
                    onClick={() => {
                      const resolvedTarget =
                        resolvedTransferChoice === '__custom__'
                          ? transferCustomSubject.trim()
                          : resolvedTransferChoice.trim();
                      if (!resolvedTarget) {
                        onNotify('សូមជ្រើសរើស ឬបញ្ចូលឈ្មោះមុខវិជ្ជាគោលដៅ!', 'warning');
                        return;
                      }
                      onMoveQuestionsToSubject(activeSelectedIds, resolvedTarget);
                      setSelectedTransferIds([]);
                      setTransferCustomSubject('');
                      setTransferBarOpen(false);
                    }}
                    className="flex-1 sm:flex-initial px-3.5 py-2 sm:py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
                    <span>ផ្ទេរទៅមុខវិជ្ជានេះ</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTransferIds([]);
                      setTransferBarOpen(false);
                    }}
                    aria-label="បិទផ្ទាំងផ្ទេរមុខវិជ្ជា"
                    className="p-2 sm:p-1.5 rounded-xl hover:bg-indigo-200/60 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {filteredQuestions.length === 0 ? (
            <div className="bg-white dark:bg-slate-800 p-8 rounded-2xl text-center text-sm text-slate-500">
              មិនមានសំណួរត្រូវនឹងការស្វែងរកទេ។
            </div>
          ) : listViewMode === 'excel' ? (
            <QuestionExcelGrid
              questions={filteredQuestions}
              allQuestions={questions}
              categories={categories}
              isAdmin={isAdmin}
              currentUid={userProfile.uid}
              selectedIds={activeSelectedIds}
              onToggleSelect={toggleTransferId}
              onEditQuestion={onEditQuestion}
              onDeleteQuestion={onDeleteQuestion}
              onRequestConfirm={onRequestConfirm}
              onNotify={onNotify}
            />
          ) : (
            <div className="space-y-3">
              {filteredQuestions.map((q, idx) => {
                const cat = categories.find((c) => c.id === q.categoryId);
                const canModify =
                  isAdmin || !q.createdBy || q.createdBy === userProfile.uid;
                const dateLabel = formatQuestionDateLabel(getQuestionCreatedAtMs(q, idx));
                const isSelected = activeSelectedIds.includes(q.id);

                return (
                  <div
                    key={q.id}
                    className={`bg-white dark:bg-slate-800 p-4 rounded-2xl border flex items-start justify-between gap-4 transition ${
                      isSelected
                        ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={!canModify}
                        onChange={() => toggleTransferId(q.id)}
                        aria-label={`ជ្រើសរើសសំណួរទី ${idx + 1} សម្រាប់ផ្ទេរ`}
                        className="mt-1 w-4 h-4 rounded accent-indigo-600 cursor-pointer shrink-0 disabled:cursor-not-allowed disabled:opacity-40"
                      />
                      <div className="space-y-1 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-md bg-slate-900/5 dark:bg-slate-700 text-slate-700 dark:text-slate-200 tabular-nums">
                            #{idx + 1}
                          </span>
                          <span className="text-xs font-bold px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400">
                            {q.subject}
                          </span>
                          {q.gradeLevel && (
                            <span className="text-xs font-semibold px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300">
                              កម្រិត៖ {q.gradeLevel}
                            </span>
                          )}
                          {q.lesson && (
                            <span className="text-xs font-semibold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300">
                              មេរៀន៖ {q.lesson}
                            </span>
                          )}
                          <span className="text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                            {cat ? cat.name : 'ទូទៅ'}
                          </span>
                          <span
                            className={`text-xs px-2 py-0.5 rounded ${
                              q.type === 'mcq'
                                ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-900/30 dark:text-indigo-300'
                                : 'bg-purple-50 text-purple-600 dark:bg-purple-900/30 dark:text-purple-300'
                            }`}
                          >
                            {q.type === 'mcq' ? 'MCQ' : 'សរសេរ'}
                          </span>
                          {dateLabel && (
                            <span className="text-[11px] text-slate-400 dark:text-slate-400 flex items-center gap-1 tabular-nums">
                              <Calendar className="w-3 h-3" />
                              <span>{dateLabel}</span>
                            </span>
                          )}
                        </div>
                        <p className="font-semibold text-sm">{q.question}</p>
                        {q.type === 'mcq' && q.options.length > 0 && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            ចម្លើយត្រឹមត្រូវ៖ {q.options[q.correctIndex] || '-'}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {canModify ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setEditingQuestion(q)}
                            title="កែសម្រួលសំណួរ"
                            aria-label={`កែសម្រួល ${q.question}`}
                            className="p-2 rounded-xl text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-900/30"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onRequestConfirm(
                                'លុបសំណួរ',
                                'តើអ្នកពិតជាចង់លុបសំណួរនេះចេញពីឃ្លាំងមែនទេ?',
                                () => onDeleteQuestion(q.id),
                                'លុបចោល',
                                true,
                                'danger'
                              )
                            }
                            title="លុបសំណួរ"
                            aria-label={`លុប ${q.question}`}
                            className="p-2 rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/30"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      ) : (
                        <span
                          title="អាចកែសម្រួលបានតែ Admin ឬអ្នកបង្កើត"
                          className="p-2 text-slate-400"
                        >
                          <Lock className="w-4 h-4" />
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: AI PROMPT GENERATOR & IMPORT */}
      {subTab === 'ai' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-800 p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 font-bold">
              <span className="w-7 h-7 rounded-full bg-blue-100 dark:bg-blue-900/50 flex items-center justify-center text-sm shrink-0">
                ១
              </span>
              <h3>បង្កើតគំរូពាក្យបញ្ជាសម្រាប់ AI (Gemini / ChatGPT)</h3>
            </div>

            {/* Prompt Template Selector */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                ជម្រើសគំរូ Prompt បង្កើតវិញ្ញាសា៖
              </span>
              <div
                data-testid="ai-template-selector"
                className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-700/70"
              >
                <button
                  type="button"
                  data-testid="ai-template-standard-btn"
                  onClick={() => setAiPromptTemplate('standard')}
                  aria-pressed={aiPromptTemplate === 'standard'}
                  className={`py-2 px-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 text-center leading-snug ${
                    aiPromptTemplate === 'standard'
                      ? 'bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-300 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>បង្កើតវិញ្ញាសាថ្មី (ទូទៅ)</span>
                </button>
                <button
                  type="button"
                  data-testid="ai-template-distractors-btn"
                  onClick={() => setAiPromptTemplate('mcq_distractors')}
                  aria-pressed={aiPromptTemplate === 'mcq_distractors'}
                  className={`py-2 px-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 text-center leading-snug ${
                    aiPromptTemplate === 'mcq_distractors'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <LayoutList className="w-3.5 h-3.5 shrink-0" />
                  <span>បង្កើតចម្លើយស្រដៀង (MCQ)</span>
                </button>
              </div>
            </div>

            {!isDistractorTemplate && (
              <>
                {/* Toggle: Topic-only vs Document-based Prompt */}
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    ប្រភពខ្លឹមសារសម្រាប់ AI៖
                  </span>
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-700/70">
                    <button
                      type="button"
                      onClick={() => setAiIncludeDocument(false)}
                      aria-pressed={!aiIncludeDocument}
                      className={`py-2 px-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                        !aiIncludeDocument
                          ? 'bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-300 shadow-sm'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <span>គ្មានឯកសារ (តាមប្រធានបទ)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAiIncludeDocument(true)}
                      aria-pressed={aiIncludeDocument}
                      className={`py-2 px-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                        aiIncludeDocument
                          ? 'bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-300 shadow-sm'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5 shrink-0" />
                      <span>មានបញ្ចូលឯកសារ</span>
                    </button>
                  </div>
                </div>

                {aiIncludeDocument && (
                  <div className="p-3.5 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/70 space-y-3">
                    <div className="space-y-1.5">
                      <span className="block text-xs font-semibold text-blue-900 dark:text-blue-200">
                        វិធីបង្កើតសំណួរ & ចម្លើយពីឯកសារ៖
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setAiDocumentStrategy('extract-all')}
                          className={`py-2 px-2.5 rounded-lg border text-xs font-semibold text-left transition ${
                            aiDocumentStrategy === 'extract-all'
                              ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          ដកស្រង់ & បង្កើតតាមឯកសារទាំងអស់
                        </button>
                        <button
                          type="button"
                          onClick={() => setAiDocumentStrategy('generate-from-doc')}
                          className={`py-2 px-2.5 rounded-lg border text-xs font-semibold text-left transition ${
                            aiDocumentStrategy === 'generate-from-doc'
                              ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          បង្កើតសំណួរថ្មីពីមេរៀនក្នុងឯកសារ
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={aiDocInputRef}
                        type="file"
                        accept=".txt,.md,.csv,.json,.html,.htm,.docx,.pdf,.png,.jpg,.jpeg,.webp,text/*,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/*"
                        className="hidden"
                        onChange={handleSelectAiDocumentFile}
                      />
                      <button
                        type="button"
                        disabled={aiDocExtracting}
                        onClick={() => aiDocInputRef.current?.click()}
                        className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-blue-300 dark:border-blue-700 text-xs font-bold text-blue-700 dark:text-blue-300 flex items-center gap-1.5 transition"
                      >
                        <Paperclip className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {aiDocExtracting
                            ? 'កំពុងអានឯកសារ...'
                            : 'បញ្ចូលឯកសារ (.docx, .txt, .pdf, រូបភាព)'}
                        </span>
                      </button>

                      {(aiDocumentName || aiDocumentContent) && (
                        <button
                          type="button"
                          onClick={() => {
                            setAiDocumentName('');
                            setAiDocumentContent('');
                          }}
                          className="px-2.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                        >
                          សម្អាតឯកសារ
                        </button>
                      )}
                    </div>

                    {aiDocumentName && (
                      <div className="text-[11px] text-slate-600 dark:text-slate-300">
                        ឯកសារ៖ <b>{aiDocumentName}</b>{' '}
                        {aiDocumentContent
                          ? `(បានអានអត្ថបទ ${aiDocumentContent.length} តួអក្សរ ចូលក្នុង Prompt)`
                          : '— សូមភ្ជាប់ឯកសារនេះក្នុង Gemini/ChatGPT ពេលបិទភ្ជាប់ Prompt'}
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="ai-doc-content"
                        className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                      >
                        ខ្លឹមសារឯកសារ (បិទភ្ជាប់អត្ថបទដោយផ្ទាល់ ឬទុកទទេបើភ្ជាប់ PDF/រូបភាពក្នុង Gemini/ChatGPT)៖
                      </label>
                      <textarea
                        id="ai-doc-content"
                        rows={3}
                        value={aiDocumentContent}
                        onChange={(e) => setAiDocumentContent(e.target.value)}
                        placeholder="ចម្លងខ្លឹមសារមេរៀន ឬសំណួរពីឯកសារមកបិទភ្ជាប់ទីនេះ..."
                        className="w-full p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={aiDocumentAllQuestions}
                        onChange={(e) => setAiDocumentAllQuestions(e.target.checked)}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span>យកគ្រប់សំណួរ & ចម្លើយទាំងអស់ក្នុងឯកសារ (មិនកំណត់ត្រឹមចំនួនខាងក្រោម)</span>
                    </label>
                  </div>
                )}
              </>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ai-subject" className="block text-xs font-semibold mb-1">
                  មុខវិជ្ជា
                </label>
                <input
                  id="ai-subject"
                  type="text"
                  value={aiSubject}
                  onChange={(e) => setAiSubject(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
                />
              </div>
              <GradeLevelField
                id="ai-grade"
                label="កម្រិតថ្នាក់"
                value={aiGradeLevel}
                onChange={setAiGradeLevel}
                existingGrades={gradeLevels}
              />
              <div>
                <label htmlFor="ai-topic" className="block text-xs font-semibold mb-1">
                  ប្រធានបទ / មេរៀន
                </label>
                <input
                  id="ai-topic"
                  type="text"
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
                />
              </div>
              <div>
                <label htmlFor="ai-category" className="block text-xs font-semibold mb-1">
                  ប្រភេទវិញ្ញាសា
                </label>
                <select
                  id="ai-category"
                  value={aiCategoryId}
                  onChange={(e) => setAiCategoryId(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
              {!isDistractorTemplate && (
                <div className="sm:col-span-2 grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="ai-qtype" className="block text-xs font-semibold mb-1">
                      ប្រភេទសំណួរ
                    </label>
                    <select
                      id="ai-qtype"
                      value={aiQtype}
                      onChange={(e) => setAiQtype(e.target.value as AIPromptQuestionMode)}
                      className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
                    >
                      <option value="mcq">ពហុជ្រើសរើស</option>
                      <option value="essay">សំណួរសរសេរ</option>
                      <option value="both">ទាំងពីរ (ពហុជ្រើស + សរសេរ)</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="ai-count" className="block text-xs font-semibold mb-1">
                      ចំនួនសំណួរ
                    </label>
                    <input
                      id="ai-count"
                      type="number"
                      min={1}
                      max={100}
                      disabled={aiIncludeDocument && aiDocumentAllQuestions}
                      value={aiIncludeDocument && aiDocumentAllQuestions ? '' : aiCount}
                      placeholder={
                        aiIncludeDocument && aiDocumentAllQuestions ? 'ទាំងអស់តាមឯកសារ' : '5'
                      }
                      onChange={(e) => setAiCount(e.target.value)}
                      className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none disabled:opacity-60"
                    />
                  </div>
                </div>
              )}
            </div>

            {isDistractorTemplate && (
              <McqDistractorSeedPanel
                subject={aiSubject}
                topic={aiTopic}
                gradeLevel={aiGradeLevel}
                items={mcqSeedItems}
                onChangeItems={setMcqSeedItems}
                difficulty={distractorDifficulty}
                onChangeDifficulty={setDistractorDifficulty}
                optionCount={distractorOptionCount}
                onChangeOptionCount={setDistractorOptionCount}
                shuffleOptions={distractorShuffle}
                onChangeShuffleOptions={setDistractorShuffle}
                includeExplanation={distractorIncludeExplanation}
                onChangeIncludeExplanation={setDistractorIncludeExplanation}
                onApplyDraftMeta={(meta) => {
                  if (meta.subject) setAiSubject(meta.subject);
                  if (meta.topic) setAiTopic(meta.topic);
                  if (typeof meta.gradeLevel === 'string') setAiGradeLevel(meta.gradeLevel);
                  if (meta.difficulty) setDistractorDifficulty(meta.difficulty);
                  if (meta.optionCount) setDistractorOptionCount(meta.optionCount);
                }}
                onNotify={onNotify}
              />
            )}

            <div>
              <label htmlFor="ai-prompt-output" className="block text-xs font-semibold mb-1">
                គំរូពាក្យបញ្ជា (Prompt)៖
              </label>
              <textarea
                id="ai-prompt-output"
                rows={isDistractorTemplate ? 8 : 7}
                readOnly
                value={aiPromptText}
                className="w-full p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono leading-relaxed outline-none"
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                data-testid="copy-ai-prompt-btn"
                onClick={handleCopyPrompt}
                className={`flex-1 py-3 px-4 rounded-xl text-white font-bold text-xs sm:text-sm shadow transition flex items-center justify-center gap-2 ${
                  isDistractorTemplate
                    ? 'bg-indigo-600 hover:bg-indigo-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                <Copy className="w-4 h-4 shrink-0" />
                <span>
                  {isDistractorTemplate
                    ? 'ចម្លង Prompt ទៅ Gemini / ChatGPT'
                    : 'COPY គំរូ AI ដើម្បីផ្ញើទៅ Gemini / ChatGPT'}
                </span>
              </button>
              <button
                type="button"
                data-testid="download-ai-prompt-btn"
                onClick={handleDownloadPromptTxt}
                className="sm:w-auto py-3 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-100 font-bold text-xs sm:text-sm transition flex items-center justify-center gap-1.5 shrink-0"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>នាំចេញ (.txt)</span>
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-800 p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-700 space-y-4 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold">
                  <span className="w-7 h-7 rounded-full bg-emerald-100 dark:bg-emerald-900/50 flex items-center justify-center text-sm shrink-0">
                    ២
                  </span>
                  <h3>បិទភ្ជាប់ (Paste) លទ្ធផលពី AI ដើម្បីនាំចូល</h3>
                </div>
                <div>
                  <input
                    ref={aiResponseFileInputRef}
                    type="file"
                    accept=".json,.txt,application/json,text/plain"
                    className="hidden"
                    onChange={handleSelectAiResponseFile}
                  />
                  <button
                    type="button"
                    onClick={() => aiResponseFileInputRef.current?.click()}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 transition"
                  >
                    <Upload className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>បើកឯកសារ (.json/.txt)</span>
                  </button>
                </div>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {isDistractorTemplate
                  ? 'ចម្លង JSON ដែល AI បានបង្កើតចម្លើយបន្លំរួចមកបិទភ្ជាប់ខាងក្រោម។ ប្រព័ន្ធនឹងផ្គូផ្គងចម្លើយត្រឹមត្រូវដើម និងបង្ហាញមើលជាមុនមុននាំចូលជាសំណួរពេញលេញ។'
                  : 'ចម្លងកូដ JSON ដែល AI បានបង្កើត រួចបិទភ្ជាប់ខាងក្រោម។ ប្រព័ន្ធនឹងត្រួតពិនិត្យសំណួរជាន់គ្នាដោយស្វ័យប្រវត្តិ។'}
              </p>

              <textarea
                data-testid="ai-json-import-textarea"
                rows={isDistractorTemplate ? 8 : 11}
                value={aiJsonInput}
                onChange={(e) => setAiJsonInput(e.target.value)}
                placeholder="បិទភ្ជាប់លទ្ធផល JSON ពី AI នៅទីនេះ..."
                className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono outline-none focus:ring-2 focus:ring-emerald-500"
              />

              {isDistractorTemplate && distractorPreviewState.error && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-xs text-rose-700 dark:text-rose-300">
                  {distractorPreviewState.error}
                </div>
              )}

              {isDistractorTemplate && distractorPreviewState.result && (
                <AiImportPreviewList preview={distractorPreviewState.result} />
              )}
            </div>

            <button
              type="button"
              data-testid="ai-import-submit-btn"
              onClick={handleImportAI}
              disabled={
                isDistractorTemplate &&
                Boolean(aiJsonInput.trim()) &&
                (!distractorPreviewState.result ||
                  distractorPreviewState.result.added.length === 0)
              }
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-sm shadow transition flex items-center justify-center gap-2"
            >
              <DownloadCloud className="w-4 h-4 shrink-0" />
              <span>
                {isDistractorTemplate && distractorPreviewState.result
                  ? `នាំចូលសំណួរពេញលេញ (${distractorPreviewState.result.added.length})`
                  : isDistractorTemplate
                    ? 'នាំចូលជាសំណួរពហុចម្លើយពេញលេញ'
                    : 'បិទភ្ជាប់ & នាំចូលភ្លាមៗ'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: MANUAL ADD QUESTION */}
      {subTab === 'manual' && (
        <div className="max-w-2xl mx-auto bg-white dark:bg-slate-800 p-6 rounded-3xl border border-slate-200 dark:border-slate-700 space-y-4">
          <h3 className="font-bold text-lg">បន្ថែមសំណួរថ្មីដោយដៃ</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="man-type" className="block text-xs font-semibold mb-1">
                ប្រភេទសំណួរ
              </label>
              <select
                id="man-type"
                value={manType}
                onChange={(e) => setManType(e.target.value as QuestionType)}
                className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
              >
                <option value="mcq">ពហុជ្រើសរើស (MCQ)</option>
                <option value="essay">សំណួរសរសេរ (Pen/Essay)</option>
              </select>
            </div>
            <div>
              <label htmlFor="man-subject" className="block text-xs font-semibold mb-1">
                មុខវិជ្ជា
              </label>
              <input
                id="man-subject"
                type="text"
                value={manSubject}
                onChange={(e) => setManSubject(e.target.value)}
                placeholder="ឧ. រូបវិទ្យា"
                className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
              />
            </div>
            <GradeLevelField
              id="man-grade"
              label="កម្រិតថ្នាក់"
              value={manGradeLevel}
              onChange={setManGradeLevel}
              existingGrades={gradeLevels}
            />
            <div>
              <label htmlFor="man-lesson" className="block text-xs font-semibold mb-1">
                មេរៀន / ប្រធានបទ
              </label>
              <input
                id="man-lesson"
                type="text"
                value={manLesson}
                onChange={(e) => setManLesson(e.target.value)}
                placeholder="ឧ. មេរៀនទី ១៖ អគ្គិសនី"
                className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="man-category" className="block text-xs font-semibold mb-1">
                ប្រភេទវិញ្ញាសា
              </label>
              <select
                id="man-category"
                value={manCategoryId}
                onChange={(e) => setManCategoryId(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="man-question" className="block text-xs font-semibold mb-1">
              ខ្លឹមសារសំណួរ
            </label>
            <textarea
              id="man-question"
              rows={3}
              value={manQuestion}
              onChange={(e) => setManQuestion(e.target.value)}
              placeholder="សរសេរសំណួរនៅទីនេះ..."
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
            />
          </div>

          {manType === 'mcq' && (
            <div className="space-y-3">
              <label className="block text-xs font-semibold">
                ជម្រើសចម្លើយ (ជ្រើសរើសចម្លើយត្រឹមត្រូវខាងឆ្វេង)
              </label>
              {(['ក', 'ខ', 'គ', 'ឃ'] as const).map((khLabel, i) => (
                <div key={khLabel} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="man-correct"
                    checked={manCorrect === i}
                    onChange={() => setManCorrect(i)}
                    aria-label={`ជម្រើសត្រឹមត្រូវ ${khLabel}`}
                    className="w-4 h-4 text-blue-600"
                  />
                  <input
                    type="text"
                    value={manOptions[i]}
                    onChange={(e) => {
                      const next: [string, string, string, string] = [...manOptions];
                      next[i] = e.target.value;
                      setManOptions(next);
                    }}
                    placeholder={`ជម្រើស ${khLabel}`}
                    className="flex-1 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
                  />
                </div>
              ))}
            </div>
          )}

          <div>
            <label htmlFor="man-explanation" className="block text-xs font-semibold mb-1">
              ការពន្យល់ចម្លើយ / អត្រាកំណែគំរូ
            </label>
            <textarea
              id="man-explanation"
              rows={3}
              value={manExplanation}
              onChange={(e) => setManExplanation(e.target.value)}
              placeholder="សរសេរការពន្យល់ ឬដំណោះស្រាយគំរូ..."
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
            />
          </div>

          <button
            type="button"
            onClick={handleSaveManual}
            className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow transition"
          >
            រក្សាទុកសំណួរចូលឃ្លាំង
          </button>
        </div>
      )}

      {/* SUB-TAB 4: MANAGE EXAM CATEGORIES + CATEGORY QUESTIONS INSPECTOR */}
      {subTab === 'categories' && (() => {
        const activeCat =
          categories.find((c) => c.id === selectedCategoryId) || categories[0] || null;
        const activeCatQuestions = activeCat
          ? questions.filter((q) => q.categoryId === activeCat.id)
          : [];
        const canModifyQuestion = (q: Question) =>
          isAdmin || !q.createdBy || q.createdBy === userProfile.uid;
        const modifiableOtherQuestions = activeCat
          ? questions.filter(
              (q) => q.categoryId !== activeCat.id && canModifyQuestion(q)
            )
          : [];
        const fallbackOtherCategory = activeCat
          ? categories.find((c) => c.id !== activeCat.id) || null
          : null;

        const assignSubjectOptions = getUniqueSubjects(modifiableOtherQuestions);
        const effectiveAssignSubject =
          assignSubjectFilter === 'all' ||
          assignSubjectOptions.includes(assignSubjectFilter)
            ? assignSubjectFilter
            : 'all';
        const assignLessonMeta = getAvailableLessonOptions(
          modifiableOtherQuestions,
          effectiveAssignSubject
        );
        const effectiveAssignLesson =
          assignLessonFilter === 'all' ||
          (assignLessonFilter === NO_LESSON_FILTER_KEY &&
            assignLessonMeta.hasWithoutLesson) ||
          assignLessonMeta.lessons.includes(assignLessonFilter)
            ? assignLessonFilter
            : 'all';

        const filteredAssignCandidates = activeCat
          ? filterCandidateQuestionsForCategory(
              questions,
              activeCat.id,
              effectiveAssignSubject,
              effectiveAssignLesson,
              canModifyQuestion
            )
          : [];
        const candidateIdSet = new Set(filteredAssignCandidates.map((q) => q.id));
        const activeAssignSelectedIds = assignSelectedIds.filter((id) =>
          candidateIdSet.has(id)
        );
        const allFilteredSelected =
          filteredAssignCandidates.length > 0 &&
          activeAssignSelectedIds.length === filteredAssignCandidates.length;

        const toggleAssignQuestionId = (qId: string) => {
          setAssignSelectedIds((prev) =>
            prev.includes(qId)
              ? prev.filter((item) => item !== qId)
              : [...prev, qId]
          );
        };

        const handleToggleSelectAllAssign = () => {
          if (allFilteredSelected) {
            setAssignSelectedIds((prev) =>
              prev.filter((id) => !candidateIdSet.has(id))
            );
          } else {
            setAssignSelectedIds((prev) =>
              Array.from(
                new Set([...prev, ...filteredAssignCandidates.map((q) => q.id)])
              )
            );
          }
        };

        const handleAssignSelectedToCategory = () => {
          if (!activeCat || activeAssignSelectedIds.length === 0) return;
          onAssignQuestionsToCategory(activeAssignSelectedIds, activeCat.id);
          setAssignSelectedIds([]);
        };

        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Column: Category List & CRUD */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-800 p-5 rounded-3xl border border-slate-200 dark:border-slate-700 space-y-4">
              <h3 className="font-bold text-lg">គ្រប់គ្រងប្រភេទវិញ្ញាសាប្រឡង</h3>

              <div className="flex items-stretch gap-2">
                <input
                  type="text"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="ឈ្មោះវិញ្ញាសាថ្មី..."
                  className="flex-1 min-w-0 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddCat}
                  className="px-3.5 sm:px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm transition shrink-0 whitespace-nowrap"
                >
                  + បង្កើតថ្មី
                </button>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
                <input
                  type="text"
                  value={searchCategory}
                  onChange={(e) => setSearchCategory(e.target.value)}
                  placeholder="ស្វែងរកប្រភេទវិញ្ញាសា..."
                  className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
                />
              </div>

              <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
                {filteredCategories.length === 0 ? (
                  <p className="text-center text-sm text-slate-500 py-4">
                    រកមិនឃើញប្រភេទវិញ្ញាសាដែលត្រូវគ្នាទេ។
                  </p>
                ) : (
                  filteredCategories.map((cat) => {
                    const count = questions.filter((q) => q.categoryId === cat.id).length;
                    const isEditing = editingCatId === cat.id;
                    const isSelected = activeCat?.id === cat.id;
                    const canModifyCat =
                      isAdmin || !cat.createdBy || cat.createdBy === userProfile.uid;

                    return (
                      <div
                        key={cat.id}
                        className={`flex items-center justify-between gap-2 p-3 rounded-xl border transition ${
                          isSelected
                            ? 'bg-blue-50/80 dark:bg-blue-900/30 border-blue-400 dark:border-blue-600'
                            : 'bg-slate-50 dark:bg-slate-700/50 border-slate-200 dark:border-slate-600 hover:border-slate-300'
                        }`}
                      >
                        {isEditing ? (
                          <div className="flex-1 flex items-center gap-2 min-w-0">
                            <input
                              type="text"
                              value={editingCatName}
                              onChange={(e) => setEditingCatName(e.target.value)}
                              aria-label="កែសម្រួលឈ្មោះវិញ្ញាសា"
                              className="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-blue-400 text-sm outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (editingCatName.trim()) {
                                  onEditCategory(cat.id, editingCatName.trim());
                                }
                                setEditingCatId(null);
                              }}
                              aria-label="រក្សាទុកឈ្មោះវិញ្ញាសា"
                              className="p-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingCatId(null)}
                              aria-label="បោះបង់"
                              className="p-2 rounded-lg bg-slate-200 dark:bg-slate-600 text-slate-700 dark:text-slate-200"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCategoryId(cat.id);
                                setAssignSelectedIds([]);
                              }}
                              className="flex-1 text-left flex items-center justify-between gap-2 min-w-0"
                            >
                              <div className="truncate">
                                <span className="font-bold text-sm">{cat.name}</span>
                                <span className="text-xs text-slate-500 ml-2">
                                  ({count} សំណួរ)
                                </span>
                              </div>
                              <ChevronRight
                                className={`w-4 h-4 shrink-0 ${
                                  isSelected ? 'text-blue-600' : 'text-slate-400'
                                }`}
                              />
                            </button>
                            {canModifyCat ? (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCatId(cat.id);
                                    setEditingCatName(cat.name);
                                  }}
                                  title="កែសម្រួលឈ្មោះ"
                                  aria-label={`កែសម្រួល ${cat.name}`}
                                  className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-600 text-blue-600 dark:text-blue-400"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (categories.length <= 1) {
                                      onNotify(
                                        'ត្រូវរក្សាទុកប្រភេទវិញ្ញាសាយ៉ាងតិច ១!',
                                        'warning'
                                      );
                                      return;
                                    }
                                    onRequestConfirm(
                                      'លុបប្រភេទវិញ្ញាសា',
                                      'តើអ្នកពិតជាចង់លុបប្រភេទវិញ្ញាសានេះមែនទេ?',
                                      () => onDeleteCategory(cat.id),
                                      'លុប',
                                      true,
                                      'danger'
                                    );
                                  }}
                                  title="លុប"
                                  aria-label={`លុប ${cat.name}`}
                                  className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-600 text-rose-500"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            ) : (
                              <span
                                title="អាចកែសម្រួលបានតែ Admin ឬអ្នកបង្កើត"
                                className="p-1.5 text-slate-400"
                              >
                                <Lock className="w-4 h-4" />
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Column: Selected Category Question Inspector */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-800 p-5 rounded-3xl border border-slate-200 dark:border-slate-700 space-y-4">
              {activeCat ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-700 pb-3">
                    <div>
                      <h4 className="font-bold text-base">
                        សំណួរក្នុងវិញ្ញាសា៖{' '}
                        <span className="text-blue-600 dark:text-blue-400">
                          {activeCat.name}
                        </span>
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        សរុប {activeCatQuestions.length} សំណួរ — អាចជ្រើសរើសបញ្ចូល កែសម្រួល ដកចេញ ឬលុបបានផ្ទាល់
                      </p>
                    </div>
                  </div>

                  {/* Assign Existing Questions by Subject, Lesson & Checkbox Selection */}
                  {modifiableOtherQuestions.length > 0 && (
                    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-700/40 border border-slate-200 dark:border-slate-700 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                          បញ្ចូលសំណួរមានស្រាប់តាមមុខវិជ្ជា និងមេរៀន
                        </span>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 tabular-nums">
                          រកឃើញ {filteredAssignCandidates.length} សំណួរ
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          aria-label="កំណត់មុខវិជ្ជាសម្រាប់បញ្ចូលវិញ្ញាសា"
                          value={effectiveAssignSubject}
                          onChange={(e) => {
                            setAssignSubjectFilter(e.target.value);
                            setAssignLessonFilter('all');
                          }}
                          className="w-full min-w-0 p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-xs font-semibold outline-none"
                        >
                          <option value="all">មុខវិជ្ជា៖ ទាំងអស់</option>
                          {assignSubjectOptions.map((subj) => (
                            <option key={subj} value={subj}>
                              {subj}
                            </option>
                          ))}
                        </select>

                        <select
                          aria-label="កំណត់មេរៀនសម្រាប់បញ្ចូលវិញ្ញាសា"
                          value={effectiveAssignLesson}
                          onChange={(e) => setAssignLessonFilter(e.target.value)}
                          className="w-full min-w-0 p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-xs font-semibold outline-none"
                        >
                          <option value="all">មេរៀន៖ ទាំងអស់</option>
                          {assignLessonMeta.lessons.map((lesson) => (
                            <option key={lesson} value={lesson}>
                              {lesson}
                            </option>
                          ))}
                          {assignLessonMeta.hasWithoutLesson && (
                            <option value={NO_LESSON_FILTER_KEY}>
                              គ្មានឈ្មោះមេរៀន
                            </option>
                          )}
                        </select>
                      </div>

                      <div className="rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 overflow-hidden">
                        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-100/80 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-700">
                          <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={allFilteredSelected}
                              disabled={filteredAssignCandidates.length === 0}
                              onChange={handleToggleSelectAllAssign}
                              aria-label="ជ្រើសរើសសំណួរទាំងអស់"
                              className="w-4 h-4 rounded accent-indigo-600 cursor-pointer"
                            />
                            <span>ជ្រើសរើសទាំងអស់</span>
                          </label>
                          <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                            បានជ្រើស {activeAssignSelectedIds.length} /{' '}
                            {filteredAssignCandidates.length}
                          </span>
                        </div>

                        {filteredAssignCandidates.length === 0 ? (
                          <p className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                            មិនមានសំណួរត្រូវនឹងមុខវិជ្ជា ឬមេរៀនដែលបានជ្រើសទេ។
                          </p>
                        ) : (
                          <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-700/70">
                            {filteredAssignCandidates.map((oq) => {
                              const checked = activeAssignSelectedIds.includes(oq.id);
                              const currentCatName =
                                categories.find((c) => c.id === oq.categoryId)?.name ||
                                'ទូទៅ';
                              return (
                                <label
                                  key={oq.id}
                                  className={`flex items-start gap-2.5 p-2.5 cursor-pointer transition ${
                                    checked
                                      ? 'bg-indigo-50/70 dark:bg-indigo-950/40'
                                      : 'hover:bg-slate-50 dark:hover:bg-slate-700/40'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleAssignQuestionId(oq.id)}
                                    className="mt-1 w-4 h-4 rounded accent-indigo-600 cursor-pointer shrink-0"
                                  />
                                  <div className="flex-1 min-w-0 space-y-1">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300">
                                        {oq.subject}
                                      </span>
                                      {oq.gradeLevel && (
                                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300">
                                          {oq.gradeLevel}
                                        </span>
                                      )}
                                      {oq.lesson && (
                                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300">
                                          {oq.lesson}
                                        </span>
                                      )}
                                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                                        {oq.type === 'mcq' ? 'MCQ' : 'សរសេរ'}
                                      </span>
                                      <span className="text-[10px] text-slate-400 dark:text-slate-400 truncate">
                                        ({currentCatName})
                                      </span>
                                    </div>
                                    <p className="text-xs font-medium text-slate-800 dark:text-slate-100 line-clamp-2">
                                      {oq.question}
                                    </p>
                                  </div>
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={activeAssignSelectedIds.length === 0}
                        onClick={handleAssignSelectedToCategory}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition"
                      >
                        <Plus className="w-4 h-4 shrink-0" />
                        <span>
                          បញ្ចូលវិញ្ញាសានេះ
                          {activeAssignSelectedIds.length > 0
                            ? ` (${activeAssignSelectedIds.length})`
                            : ''}
                        </span>
                      </button>
                    </div>
                  )}

                  {/* Questions List inside Active Category */}
                  {activeCatQuestions.length === 0 ? (
                    <div className="py-10 text-center text-sm text-slate-500">
                      មិនទាន់មានសំណួរនៅក្នុងប្រភេទវិញ្ញាសានេះទេ។
                    </div>
                  ) : (
                    <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                      {activeCatQuestions.map((q, qIdx) => {
                        const canModify =
                          isAdmin || !q.createdBy || q.createdBy === userProfile.uid;
                        return (
                          <div
                            key={q.id}
                            className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-700/40 border border-slate-200 dark:border-slate-600 flex items-start justify-between gap-3"
                          >
                            <div className="space-y-1 flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[11px] font-mono font-bold text-slate-400">
                                  #{qIdx + 1}
                                </span>
                                <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400">
                                  {q.subject}
                                </span>
                                {q.gradeLevel && (
                                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300">
                                    {q.gradeLevel}
                                  </span>
                                )}
                                <span className="text-[11px] px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                                  {q.type === 'mcq' ? 'MCQ' : 'សរសេរ'}
                                </span>
                              </div>
                              <p className="text-sm font-semibold">{q.question}</p>
                              {q.type === 'mcq' && q.options.length > 0 && (
                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                  ចម្លើយត្រូវ៖ {q.options[q.correctIndex] || '-'}
                                </p>
                              )}
                            </div>

                            {canModify ? (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setEditingQuestion(q)}
                                  title="កែសម្រួលសំណួរ"
                                  aria-label={`កែសម្រួល ${q.question}`}
                                  className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-100 dark:text-blue-400 dark:hover:bg-blue-900/40"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </button>
                                {fallbackOtherCategory && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onEditQuestion({
                                        ...q,
                                        categoryId: fallbackOtherCategory.id,
                                        updatedAtMs: Date.now(),
                                      })
                                    }
                                    title={`ដកចេញពី ${activeCat.name}`}
                                    aria-label={`ដក ${q.question} ចេញពីវិញ្ញាសានេះ`}
                                    className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-100 dark:text-amber-400 dark:hover:bg-amber-900/40"
                                  >
                                    <X className="w-4 h-4" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    onRequestConfirm(
                                      'លុបសំណួរ',
                                      'តើអ្នកពិតជាចង់លុបសំណួរនេះចេញពីឃ្លាំងមែនទេ?',
                                      () => onDeleteQuestion(q.id),
                                      'លុបចោល',
                                      true,
                                      'danger'
                                    )
                                  }
                                  title="លុបសំណួរចេញពីឃ្លាំង"
                                  aria-label={`លុប ${q.question}`}
                                  className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-100 dark:hover:bg-rose-900/40"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            ) : (
                              <span
                                title="អាចកែសម្រួលបានតែ Admin ឬអ្នកបង្កើត"
                                className="p-1.5 text-slate-400"
                              >
                                <Lock className="w-4 h-4" />
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : (
                <p className="text-sm text-slate-500 text-center py-8">
                  សូមបង្កើតប្រភេទវិញ្ញាសាជាមុនសិន។
                </p>
              )}
            </div>
          </div>
        );
      })()}

      {/* SUB-TAB 5: EXCEL EXPORT & IMPORT */}
      {subTab === 'excel' && (
        <div className="max-w-3xl mx-auto grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-800 p-6 rounded-3xl border border-slate-200 dark:border-slate-700 flex flex-col justify-between space-y-4">
            <div>
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-4">
                <Download className="w-6 h-6" />
              </div>
              <h3 className="font-bold text-lg mb-2">នាំចេញជាឯកសារ Excel (.xlsx)</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                ទាញយកសំណួរទាំងអស់ ប្រភេទវិញ្ញាសា និងស្ថិតិវឌ្ឍនភាពសិក្សារបស់អ្នកទុកជាឯកសារ Excel ដើម្បីរក្សាទុក ឬចែករំលែក។
              </p>
            </div>
            <button
              type="button"
              onClick={onExportExcel}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow transition flex items-center justify-center gap-2"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>ទាញយកឯកសារ Excel</span>
            </button>
          </div>

          <div className="bg-white dark:bg-slate-800 p-6 rounded-3xl border border-slate-200 dark:border-slate-700 flex flex-col justify-between space-y-4">
            <div>
              <div className="w-12 h-12 rounded-2xl bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-4">
                <Upload className="w-6 h-6" />
              </div>
              <h3 className="font-bold text-lg mb-2">នាំចូលពីឯកសារ Excel (.xlsx)</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                ជ្រើសរើសឯកសារ Excel ដែលបាននាំចេញពីមុន។ ប្រព័ន្ធនឹងផ្ទៀងផ្ទាត់សំណួរជាន់គ្នាដោយស្វ័យប្រវត្តិមុនពេលបញ្ចូល។
              </p>
            </div>
            <div>
              <input
                ref={excelInputRef}
                type="file"
                accept=".xlsx, .xls"
                className="hidden"
                onChange={handleExcelUpload}
              />
              <button
                type="button"
                onClick={() => excelInputRef.current?.click()}
                className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow transition flex items-center justify-center gap-2"
              >
                <FolderOpen className="w-4 h-4" />
                <span>ជ្រើសរើសឯកសារ Excel</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 6: ADMIN APPROVALS PANEL */}
      {subTab === 'approvals' && isAdmin && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5 w-full sm:w-auto">
              {(
                [
                  { id: 'pending', label: 'រង់ចាំអនុម័ត' },
                  { id: 'approved', label: 'បានអនុម័ត' },
                  { id: 'rejected', label: 'បានបដិសេធ' },
                  { id: 'all', label: 'ទាំងអស់' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setApprovalFilter(tab.id)}
                  className={`px-3 py-2 sm:py-1.5 rounded-xl text-xs font-bold transition text-center ${
                    approvalFilter === tab.id
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:min-w-[220px] sm:w-auto sm:flex-initial">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="ស្វែងរកឈ្មោះ ឬ Email..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-xs outline-none"
              />
            </div>
          </div>

          {filteredUsers.length === 0 ? (
            <div className="bg-white dark:bg-slate-800 p-8 rounded-2xl border border-slate-200 dark:border-slate-700 text-center text-sm text-slate-500">
              មិនមានគណនីអ្នកប្រើប្រាស់ក្នុងក្រុមនេះទេ។
            </div>
          ) : (
            <div className="space-y-3">
              {filteredUsers.map((u) => {
                const isSelf = u.uid === userProfile.uid;
                return (
                  <div
                    key={u.uid}
                    className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3">
                      {u.photoURL ? (
                        <img
                          src={u.photoURL}
                          alt={u.displayName}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-xl object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-300 font-bold flex items-center justify-center shrink-0">
                          {u.displayName.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm">{u.displayName}</span>
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            ({u.email})
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              u.role === 'admin'
                                ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {u.role === 'admin' ? 'Admin' : 'សិស្ស'}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              u.accessStatus === 'approved'
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                                : u.accessStatus === 'pending'
                                  ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                                  : u.accessStatus === 'rejected'
                                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                                    : 'bg-slate-100 text-slate-500 dark:bg-slate-700'
                            }`}
                          >
                            {u.accessStatus === 'approved'
                              ? 'បានអនុម័ត'
                              : u.accessStatus === 'pending'
                                ? 'រង់ចាំអនុម័ត'
                                : u.accessStatus === 'rejected'
                                  ? 'បានបដិសេធ'
                                  : 'មិនទាន់ស្នើ'}
                          </span>
                        </div>
                        {u.requestReason && (
                          <p className="text-xs text-slate-600 dark:text-slate-300">
                            មូលហេតុ៖ {u.requestReason}
                          </p>
                        )}
                      </div>
                    </div>

                    {!isSelf && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {u.accessStatus !== 'approved' && (
                          <button
                            type="button"
                            onClick={() => onAdminUpdateUser(u.uid, 'approved')}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>អនុម័ត</span>
                          </button>
                        )}
                        {u.accessStatus !== 'rejected' && (
                          <button
                            type="button"
                            onClick={() => onAdminUpdateUser(u.uid, 'rejected')}
                            className="px-3 py-1.5 rounded-xl bg-rose-100 hover:bg-rose-200 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-1"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>បដិសេធ</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onAdminUpdateUser(
                              u.uid,
                              u.role === 'admin' ? u.accessStatus : 'approved',
                              u.role === 'admin' ? 'user' : 'admin'
                            )
                          }
                          className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-xs font-bold"
                        >
                          {u.role === 'admin' ? 'ដកសិទ្ធិ Admin' : 'តែងតាំង Admin'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Edit Question Modal */}
      <EditQuestionModal
        question={editingQuestion}
        allQuestions={questions}
        categories={categories}
        onClose={() => setEditingQuestion(null)}
        onSave={(updated) => {
          onEditQuestion(updated);
          setEditingQuestion(null);
        }}
        onNotify={onNotify}
      />

      {/* Subject Rename Manager Modal */}
      {subjectManagerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="subject-manager-title"
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl max-w-lg w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-700">
              <div>
                <h3 id="subject-manager-title" className="font-bold text-lg">
                  កែឈ្មោះមុខវិជ្ជា
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  ប្តូរឈ្មោះមុខវិជ្ជាសម្រាប់សំណួរទាំងអស់ក្នុងក្រុមតែមួយ
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSubjectManagerOpen(false);
                  setEditingSubjectName(null);
                }}
                aria-label="បិទផ្ទាំងកែឈ្មោះមុខវិជ្ជា"
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-2.5 overflow-y-auto">
              {subjects.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-6">
                  មិនទាន់មានមុខវិជ្ជានៅក្នុងឃ្លាំងទេ។
                </p>
              ) : (
                subjects.map((sub) => {
                  const subCount = questions.filter((q) => q.subject.trim() === sub).length;
                  const isEditingThis = editingSubjectName === sub;

                  return (
                    <div
                      key={sub}
                      className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-700/50 border border-slate-200 dark:border-slate-600"
                    >
                      {isEditingThis ? (
                        <div className="flex-1 flex items-center gap-2 min-w-0">
                          <input
                            type="text"
                            value={nextSubjectInput}
                            onChange={(e) => setNextSubjectInput(e.target.value)}
                            aria-label={`ឈ្មោះថ្មីសម្រាប់មុខវិជ្ជា ${sub}`}
                            placeholder="បញ្ចូលឈ្មោះមុខវិជ្ជាថ្មី..."
                            className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-blue-500 text-sm outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const trimmed = nextSubjectInput.trim();
                              if (!trimmed) {
                                onNotify('សូមបញ្ចូលឈ្មោះមុខវិជ្ជាថ្មី!', 'warning');
                                return;
                              }
                              if (trimmed === sub) {
                                setEditingSubjectName(null);
                                return;
                              }
                              onRenameSubject(sub, trimmed);
                              if (subjectFilter === sub) {
                                setSubjectFilter(trimmed);
                              }
                              setEditingSubjectName(null);
                              setNextSubjectInput('');
                            }}
                            aria-label="រក្សាទុកឈ្មោះមុខវិជ្ជា"
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>រក្សាទុក</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSubjectName(null);
                              setNextSubjectInput('');
                            }}
                            aria-label="បោះបង់"
                            className="p-2 rounded-xl bg-slate-200 dark:bg-slate-600 text-slate-700 dark:text-slate-200"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="min-w-0">
                            <span className="font-bold text-sm">{sub}</span>
                            <span className="text-xs text-slate-500 dark:text-slate-400 ml-2">
                              ({subCount} សំណួរ)
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSubjectName(sub);
                              setNextSubjectInput(sub);
                            }}
                            aria-label={`កែឈ្មោះមុខវិជ្ជា ${sub}`}
                            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 hover:border-blue-500 text-blue-600 dark:text-blue-400 text-xs font-bold flex items-center gap-1 shrink-0"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>កែឈ្មោះ</span>
                          </button>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
