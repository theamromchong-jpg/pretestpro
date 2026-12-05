import React, { useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Check,
  Clock,
  CloudUpload,
  Copy,
  Download,
  DownloadCloud,
  Edit2,
  FileSpreadsheet,
  FolderOpen,
  Lock,
  LogIn,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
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
  QuestionType,
  ToastKind,
  UserProfile,
  UserRole,
} from '../types/exam';
import {
  buildAIPrompt,
  getUniqueSubjects,
  isDuplicateQuestion,
  parseAIQuestionsJson,
  parseExcelQuestionRows,
  validateQuestionInput,
} from '../utils/examLogic';
import { EditQuestionModal } from './EditQuestionModal';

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
  onExportExcel: () => void;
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
  onExportExcel,
  onRequestConfirm,
  onNotify,
}) => {
  // Access request form state
  const [requestReason, setRequestReason] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);

  // Admin approval filters
  const [approvalFilter, setApprovalFilter] = useState<'all' | AccessStatus>('pending');
  const [userSearch, setUserSearch] = useState('');

  // Sub-tab 1: Question List filters & Edit Modal
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | QuestionType>('all');
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);

  // Sub-tab 2: AI Prompt & Import
  const [aiSubject, setAiSubject] = useState('គណិតវិទ្យា');
  const [aiCategoryId, setAiCategoryId] = useState(categories[0]?.id || 'cat_1');
  const [aiTopic, setAiTopic] = useState('លីមីត និងដេរីវេ');
  const [aiQtype, setAiQtype] = useState<QuestionType>('mcq');
  const [aiCount, setAiCount] = useState<string>('5');
  const [aiJsonInput, setAiJsonInput] = useState('');

  // Sub-tab 3: Manual Add Question
  const [manType, setManType] = useState<QuestionType>('mcq');
  const [manSubject, setManSubject] = useState('');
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

  // Sub-tab 4: Categories
  const [newCategoryName, setNewCategoryName] = useState('');
  const [searchCategory, setSearchCategory] = useState('');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');

  // Sub-tab 5: Excel file input ref
  const excelInputRef = useRef<HTMLInputElement | null>(null);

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
  const pendingUsersCount = adminUsers.filter((u) => u.accessStatus === 'pending').length;

  const filteredQuestions = questions.filter((q) => {
    if (subjectFilter !== 'all' && q.subject !== subjectFilter) return false;
    if (typeFilter !== 'all' && q.type !== typeFilter) return false;
    if (searchQuery.trim()) {
      const needle = searchQuery.trim().toLowerCase();
      if (
        !q.question.toLowerCase().includes(needle) &&
        !q.subject.toLowerCase().includes(needle)
      ) {
        return false;
      }
    }
    return true;
  });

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

  const aiPromptText = buildAIPrompt({
    subject: aiSubject,
    topic: aiTopic,
    count: parseInt(aiCount, 10) || 5,
    qtype: aiQtype,
  });

  const handleCopyPrompt = async () => {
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

  const handleImportAI = () => {
    const raw = aiJsonInput.trim();
    if (!raw) {
      onNotify('សូមបិទភ្ជាប់ទិន្នន័យ JSON ពី AI ជាមុនសិន!', 'warning');
      return;
    }

    try {
      const targetCatId = categories.some((c) => c.id === aiCategoryId)
        ? aiCategoryId
        : categories[0]?.id || 'cat_1';
      const { added, duplicateCount } = parseAIQuestionsJson(
        raw,
        aiSubject,
        targetCatId,
        questions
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

    onAddQuestion({
      id: `q_man_${Date.now()}`,
      type: manType,
      subject: subjectVal,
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
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700 pb-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onChangeSubTab('list')}
            className={`px-4 py-2 rounded-xl text-sm font-bold transition ${
              subTab === 'list'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            បញ្ជីសំណួរទាំងអស់
          </button>

          <button
            type="button"
            onClick={() => onChangeSubTab('ai')}
            className={`px-4 py-2 rounded-xl text-sm font-bold transition flex items-center gap-1.5 ${
              subTab === 'ai'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span>បង្កើត & នាំចូលពី AI</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeSubTab('manual')}
            className={`px-4 py-2 rounded-xl text-sm font-bold transition ${
              subTab === 'manual'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            + បន្ថែមសំណួរដោយដៃ
          </button>

          <button
            type="button"
            onClick={() => onChangeSubTab('categories')}
            className={`px-4 py-2 rounded-xl text-sm font-bold transition ${
              subTab === 'categories'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            គ្រប់គ្រងប្រភេទវិញ្ញាសា
          </button>

          <button
            type="button"
            onClick={() => onChangeSubTab('excel')}
            className={`px-4 py-2 rounded-xl text-sm font-bold transition flex items-center gap-1.5 ${
              subTab === 'excel'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
            <span>Excel នាំចេញ/នាំចូល</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => onChangeSubTab('approvals')}
              className={`px-4 py-2 rounded-xl text-sm font-bold transition flex items-center gap-1.5 ${
                subTab === 'approvals'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>អនុម័តគណនី (Admin)</span>
              {pendingUsersCount > 0 && (
                <span className="bg-rose-500 text-white text-[10px] px-1.5 py-0.5 rounded-full leading-none">
                  {pendingUsersCount}
                </span>
              )}
            </button>
          )}
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={onSeedCloudDefaults}
            title="បញ្ចូលសំណួរគំរូ និងវិញ្ញាសាដំបូងទៅកាន់ Cloud Firestore"
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold flex items-center gap-1.5 text-slate-700 dark:text-slate-200"
          >
            <CloudUpload className="w-4 h-4 text-blue-600" />
            <span>Sync សំណួរគំរូទៅ Cloud</span>
          </button>
        )}
      </div>

      {/* SUB-TAB 1: QUESTION LIST (with Edit & Delete) */}
      {subTab === 'list' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-wrap gap-3">
            <div className="flex-1 min-w-[200px] relative">
              <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ស្វែងរកសំណួរ..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
              />
            </div>

            <select
              aria-label="ចម្រោះតាមមុខវិជ្ជា"
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
            >
              <option value="all">គ្រប់មុខវិជ្ជាទាំងអស់</option>
              {subjects.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>

            <select
              aria-label="ចម្រោះតាមប្រភេទសំណួរ"
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(e.target.value as 'all' | QuestionType)
              }
              className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
            >
              <option value="all">គ្រប់ប្រភេទ</option>
              <option value="mcq">ពហុជ្រើសរើស (MCQ)</option>
              <option value="essay">សំណួរសរសេរ (Pen/Essay)</option>
            </select>
          </div>

          {filteredQuestions.length === 0 ? (
            <div className="bg-white dark:bg-slate-800 p-8 rounded-2xl text-center text-sm text-slate-500">
              មិនមានសំណួរត្រូវនឹងការស្វែងរកទេ។
            </div>
          ) : (
            <div className="space-y-3">
              {filteredQuestions.map((q) => {
                const cat = categories.find((c) => c.id === q.categoryId);
                const canModify =
                  isAdmin || !q.createdBy || q.createdBy === userProfile.uid;

                return (
                  <div
                    key={q.id}
                    className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400">
                          {q.subject}
                        </span>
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
                      </div>
                      <p className="font-semibold text-sm">{q.question}</p>
                      {q.type === 'mcq' && q.options.length > 0 && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          ចម្លើយត្រឹមត្រូវ៖ {q.options[q.correctIndex] || '-'}
                        </p>
                      )}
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
          <div className="bg-white dark:bg-slate-800 p-6 rounded-3xl border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 font-bold">
              <span className="w-7 h-7 rounded-full bg-blue-100 dark:bg-blue-900/50 flex items-center justify-center text-sm">
                ១
              </span>
              <h3>បង្កើតគំរូពាក្យបញ្ជាសម្រាប់ AI (Gemini / ChatGPT)</h3>
            </div>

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
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="ai-qtype" className="block text-xs font-semibold mb-1">
                    ប្រភេទសំណួរ
                  </label>
                  <select
                    id="ai-qtype"
                    value={aiQtype}
                    onChange={(e) => setAiQtype(e.target.value as QuestionType)}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
                  >
                    <option value="mcq">ពហុជ្រើសរើស</option>
                    <option value="essay">សំណួរសរសេរ</option>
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
                    max={30}
                    value={aiCount}
                    onChange={(e) => setAiCount(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
                  />
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="ai-prompt-output" className="block text-xs font-semibold mb-1">
                គំរូពាក្យបញ្ជា (Prompt)៖
              </label>
              <textarea
                id="ai-prompt-output"
                rows={7}
                readOnly
                value={aiPromptText}
                className="w-full p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono leading-relaxed outline-none"
              />
            </div>

            <button
              type="button"
              onClick={handleCopyPrompt}
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow transition flex items-center justify-center gap-2"
            >
              <Copy className="w-4 h-4" />
              <span>COPY គំរូ AI ដើម្បីផ្ញើទៅ Gemini / ChatGPT</span>
            </button>
          </div>

          <div className="bg-white dark:bg-slate-800 p-6 rounded-3xl border border-slate-200 dark:border-slate-700 space-y-4 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold">
                <span className="w-7 h-7 rounded-full bg-emerald-100 dark:bg-emerald-900/50 flex items-center justify-center text-sm">
                  ២
                </span>
                <h3>បិទភ្ជាប់ (Paste) លទ្ធផលពី AI ដើម្បីនាំចូល</h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                ចម្លងកូដ JSON ដែល AI បានបង្កើត រួចបិទភ្ជាប់ខាងក្រោម។ ប្រព័ន្ធនឹងត្រួតពិនិត្យសំណួរជាន់គ្នាដោយស្វ័យប្រវត្តិ។
              </p>
              <textarea
                rows={11}
                value={aiJsonInput}
                onChange={(e) => setAiJsonInput(e.target.value)}
                placeholder="បិទភ្ជាប់លទ្ធផល JSON ពី AI នៅទីនេះ..."
                className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <button
              type="button"
              onClick={handleImportAI}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow transition flex items-center justify-center gap-2"
            >
              <DownloadCloud className="w-4 h-4" />
              <span>បិទភ្ជាប់ & នាំចូលភ្លាមៗ</span>
            </button>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: MANUAL ADD QUESTION */}
      {subTab === 'manual' && (
        <div className="max-w-2xl mx-auto bg-white dark:bg-slate-800 p-6 rounded-3xl border border-slate-200 dark:border-slate-700 space-y-4">
          <h3 className="font-bold text-lg">បន្ថែមសំណួរថ្មីដោយដៃ</h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
            <div>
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

      {/* SUB-TAB 4: MANAGE EXAM CATEGORIES */}
      {subTab === 'categories' && (
        <div className="max-w-2xl mx-auto bg-white dark:bg-slate-800 p-6 rounded-3xl border border-slate-200 dark:border-slate-700 space-y-5">
          <h3 className="font-bold text-lg">គ្រប់គ្រងប្រភេទវិញ្ញាសាប្រឡង</h3>

          <div className="flex gap-2">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="បញ្ចូលឈ្មោះវិញ្ញាសាថ្មី (ឧ. ប្រឡងបាក់ឌុប ២០២៦)..."
              className="flex-1 p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
            />
            <button
              type="button"
              onClick={handleAddCat}
              className="px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm transition shrink-0"
            >
              + បង្កើតថ្មី
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
            <input
              type="text"
              value={searchCategory}
              onChange={(e) => setSearchCategory(e.target.value)}
              placeholder="ស្វែងរកប្រភេទវិញ្ញាសា..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
            />
          </div>

          <div className="space-y-2">
            {filteredCategories.length === 0 ? (
              <p className="text-center text-sm text-slate-500 py-4">
                រកមិនឃើញប្រភេទវិញ្ញាសាដែលត្រូវគ្នាទេ។
              </p>
            ) : (
              filteredCategories.map((cat) => {
                const count = questions.filter((q) => q.categoryId === cat.id).length;
                const isEditing = editingCatId === cat.id;
                const canModifyCat =
                  isAdmin || !cat.createdBy || cat.createdBy === userProfile.uid;

                return (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between gap-2 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-700/50 border border-slate-200 dark:border-slate-600"
                  >
                    {isEditing ? (
                      <div className="flex-1 flex items-center gap-2">
                        <input
                          type="text"
                          value={editingCatName}
                          onChange={(e) => setEditingCatName(e.target.value)}
                          aria-label="កែសម្រួលឈ្មោះវិញ្ញាសា"
                          className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-blue-400 text-sm outline-none"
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
                        <div>
                          <span className="font-bold text-sm">{cat.name}</span>
                          <span className="text-xs text-slate-500 ml-2">
                            ({count} សំណួរ)
                          </span>
                        </div>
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
                              className="p-2 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-600 text-blue-600 dark:text-blue-400"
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
                              className="p-2 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-600 text-rose-500"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <span
                            title="អាចកែសម្រួលបានតែ Admin ឬអ្នកបង្កើត"
                            className="p-2 text-slate-400"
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
      )}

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
          <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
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
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                    approvalFilter === tab.id
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative min-w-[220px] flex-1 sm:flex-initial">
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
    </div>
  );
};
