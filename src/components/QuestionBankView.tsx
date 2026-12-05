import React, { useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Check,
  Copy,
  Download,
  DownloadCloud,
  Edit2,
  FileSpreadsheet,
  FolderOpen,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  BankSubTabId,
  Category,
  Question,
  QuestionType,
  ToastKind,
} from '../types/exam';
import {
  buildAIPrompt,
  getUniqueSubjects,
  isDuplicateQuestion,
  parseAIQuestionsJson,
  parseExcelQuestionRows,
  validateQuestionInput,
} from '../utils/examLogic';

interface QuestionBankViewProps {
  subTab: BankSubTabId;
  onChangeSubTab: (sub: BankSubTabId) => void;
  questions: Question[];
  categories: Category[];
  onAddQuestion: (q: Question) => void;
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
  onAddQuestion,
  onDeleteQuestion,
  onImportQuestions,
  onAddCategory,
  onEditCategory,
  onDeleteCategory,
  onExportExcel,
  onRequestConfirm,
  onNotify,
}) => {
  // Sub-tab 1: Question List filters
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | QuestionType>('all');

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

  const subjects = getUniqueSubjects(questions);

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
        onImportQuestions(added);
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
    });

    setManQuestion('');
    setManExplanation('');
    setManOptions(['', '', '', '']);
    onNotify('បានរក្សាទុកសំណួរថ្មីចូលឃ្លាំងរួចរាល់!', 'success');
  };

  const handleAddCat = () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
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

        onImportQuestions(addedQuestions, addedCategories);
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
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-700 pb-3">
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
      </div>

      {/* SUB-TAB 1: QUESTION LIST */}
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
                return (
                  <div
                    key={q.id}
                    className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1">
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
                    </div>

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
                      aria-label="លុបសំណួរ"
                      className="p-2 rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/30 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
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
            {filteredCategories.map((cat) => {
              const count = questions.filter((q) => q.categoryId === cat.id).length;
              const isEditing = editingCatId === cat.id;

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
                    </>
                  )}
                </div>
              );
            })}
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
    </div>
  );
};
