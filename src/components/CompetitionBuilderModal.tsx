import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  Crown,
  Globe2,
  GraduationCap,
  ListChecks,
  Medal,
  Save,
  Search,
  Shuffle,
  User,
  X,
} from 'lucide-react';
import type { Category, Question, QuestionType, ToastKind } from '../types/exam';
import { getUniqueGradeLevels, getUniqueSubjects } from '../utils/examLogic';
import {
  COMPETITION_TRACKS,
  COMPETITION_TRACK_LIST,
  DIFFICULTY_LABELS,
  getCandidateQuestionsForProgram,
  getDefaultRounds,
  getDefaultThresholds,
  makeSafeCompetitionId,
  resolveQuestionDifficulty,
  sanitizeCompetitionProgram,
  type CompetitionAwardThresholds,
  type CompetitionProgram,
  type CompetitionRoundConfig,
  type CompetitionScope,
  type CompetitionTrack,
} from '../utils/competitionEngine';

interface CompetitionBuilderModalProps {
  open: boolean;
  initialTrack?: CompetitionTrack;
  editingProgram?: CompetitionProgram | null;
  questions: Question[];
  categories: Category[];
  isAdmin: boolean;
  canCreateOfficial: boolean;
  onClose: () => void;
  onSave: (program: CompetitionProgram) => void | Promise<void>;
  onNotify: (message: string, kind: ToastKind) => void;
}

const TRACK_ICONS: Record<CompetitionTrack, React.FC<{ className?: string }>> = {
  medals: Medal,
  grades: GraduationCap,
  ranks: Award,
  trophies: Crown,
};

export const CompetitionBuilderModal: React.FC<CompetitionBuilderModalProps> = ({
  open,
  initialTrack = 'medals',
  editingProgram = null,
  questions,
  categories,
  isAdmin,
  canCreateOfficial,
  onClose,
  onSave,
  onNotify,
}) => {
  const [track, setTrack] = useState<CompetitionTrack>(initialTrack);
  const [scope, setScope] = useState<CompetitionScope>('solo');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subject, setSubject] = useState('all');
  const [gradeLevel, setGradeLevel] = useState('all');
  const [categoryId, setCategoryId] = useState('all');
  const [questionType, setQuestionType] = useState<'mixed' | QuestionType>('mixed');
  const [shuffleOptions, setShuffleOptions] = useState(true);
  const [rounds, setRounds] = useState<CompetitionRoundConfig[]>(() => getDefaultRounds());
  const [thresholds, setThresholds] = useState<CompetitionAwardThresholds>(() =>
    getDefaultThresholds(initialTrack)
  );
  const [manualPickerRoundIdx, setManualPickerRoundIdx] = useState<number | null>(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const [saving, setSaving] = useState(false);

  const allowOfficial = isAdmin && canCreateOfficial;

  useEffect(() => {
    if (!open) return;
    if (editingProgram) {
      setTrack(editingProgram.track);
      setScope(allowOfficial ? editingProgram.scope : 'solo');
      setTitle(editingProgram.title);
      setDescription(editingProgram.description || '');
      setSubject(editingProgram.subject);
      setGradeLevel(editingProgram.gradeLevel);
      setCategoryId(editingProgram.categoryId);
      setQuestionType(editingProgram.questionType);
      setShuffleOptions(editingProgram.shuffleOptions);
      setRounds(editingProgram.rounds.map((r) => ({ ...r, manualQuestionIds: r.manualQuestionIds ? [...r.manualQuestionIds] : undefined })));
      setThresholds({ ...editingProgram.thresholds });
    } else {
      const defMeta = COMPETITION_TRACKS[initialTrack];
      setTrack(initialTrack);
      setScope('solo');
      setTitle(defMeta.title);
      setDescription('');
      setSubject('all');
      setGradeLevel('all');
      setCategoryId('all');
      setQuestionType('mixed');
      setShuffleOptions(true);
      setRounds(getDefaultRounds());
      setThresholds(getDefaultThresholds(initialTrack));
    }
    setManualPickerRoundIdx(null);
    setPickerSearch('');
    setSaving(false);
  }, [open, editingProgram, initialTrack, allowOfficial]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (manualPickerRoundIdx !== null) setManualPickerRoundIdx(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, manualPickerRoundIdx, onClose]);

  const subjects = useMemo(() => getUniqueSubjects(questions), [questions]);
  const gradeLevels = useMemo(() => getUniqueGradeLevels(questions), [questions]);

  const candidatePool = useMemo(
    () =>
      getCandidateQuestionsForProgram(questions, {
        subject,
        gradeLevel,
        categoryId,
        questionType,
      }),
    [questions, subject, gradeLevel, categoryId, questionType]
  );

  const difficultyBreakdown = useMemo(() => {
    let easy = 0;
    let medium = 0;
    let hard = 0;
    for (const q of candidatePool) {
      const { level } = resolveQuestionDifficulty(q);
      if (level === 'easy') easy += 1;
      else if (level === 'medium') medium += 1;
      else hard += 1;
    }
    return { easy, medium, hard, total: candidatePool.length };
  }, [candidatePool]);

  const pickerFilteredQuestions = useMemo(() => {
    const qStr = pickerSearch.trim().toLowerCase();
    const base = candidatePool.length > 0 ? candidatePool : questions;
    if (!qStr) return base;
    return base.filter(
      (q) =>
        q.question.toLowerCase().includes(qStr) ||
        q.subject.toLowerCase().includes(qStr) ||
        (q.lesson || '').toLowerCase().includes(qStr)
    );
  }, [candidatePool, questions, pickerSearch]);

  if (!open) return null;

  const handleTrackChange = (nextTrack: CompetitionTrack) => {
    setTrack(nextTrack);
    if (!editingProgram) {
      setThresholds(getDefaultThresholds(nextTrack));
      const prevTitles = Object.values(COMPETITION_TRACKS).map((t) => t.title);
      if (!title.trim() || prevTitles.includes(title.trim())) {
        setTitle(COMPETITION_TRACKS[nextTrack].title);
      }
    } else if (nextTrack === 'ranks' && typeof thresholds.tier4 !== 'number') {
      setThresholds((prev) => ({ ...prev, tier4: 60 }));
    }
  };

  const updateRound = (idx: number, patch: Partial<CompetitionRoundConfig>) => {
    setRounds((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const toggleManualQuestionId = (roundIdx: number, questionId: string) => {
    setRounds((prev) =>
      prev.map((r, i) => {
        if (i !== roundIdx) return r;
        const cur = new Set(r.manualQuestionIds || []);
        if (cur.has(questionId)) cur.delete(questionId);
        else if (cur.size < 50) cur.add(questionId);
        const list = Array.from(cur);
        return {
          ...r,
          manualQuestionIds: list.length > 0 ? list : undefined,
          questionCount: list.length > 0 ? list.length : r.questionCount,
        };
      })
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      onNotify('សូមបញ្ចូលឈ្មោះកម្មវិធីប្រឡងប្រជែង!', 'warning');
      return;
    }
    if (questions.length === 0) {
      onNotify('មិនទាន់មានសំណួរក្នុងឃ្លាំងនៅឡើយទេ!', 'warning');
      return;
    }

    const effectiveScope: CompetitionScope = allowOfficial ? scope : 'solo';
    const now = Date.now();
    const built = sanitizeCompetitionProgram({
      id:
        editingProgram?.id ||
        makeSafeCompetitionId(effectiveScope === 'official' ? 'comp_off' : 'comp_solo'),
      title: cleanTitle,
      description: description.trim() || undefined,
      track,
      scope: effectiveScope,
      subject,
      gradeLevel,
      categoryId,
      questionType,
      shuffleOptions,
      rounds,
      thresholds,
      createdBy: editingProgram?.createdBy,
      createdAtMs: editingProgram?.createdAtMs || now,
      updatedAtMs: now,
    });

    setSaving(true);
    try {
      await onSave(built);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const thresholdLabels = (() => {
    if (track === 'medals') {
      return { t1: 'មេដាយមាស ≥ (%)', t2: 'មេដាយប្រាក់ ≥ (%)', t3: 'មេដាយសំរឹទ្ធ ≥ (%)' };
    }
    if (track === 'grades') {
      return { t1: 'និទ្ទេស A ≥ (%)', t2: 'និទ្ទេស B ≥ (%)', t3: 'និទ្ទេស C ចាប់ពី (%)' };
    }
    if (track === 'ranks') {
      return {
        t1: 'លេខ ១ ≥ (%)',
        t2: 'លេខ ២ ≥ (%)',
        t3: 'លេខ ៣ ≥ (%)',
        t4: 'លេខ ៤ ≥ (%)',
      };
    }
    return { t1: 'ពានមាស ≥ (%)', t2: 'ពានប្រាក់ ≥ (%)', t3: 'ពានសំរឹទ្ធ ≥ (%)' };
  })();

  const activePickerRound =
    manualPickerRoundIdx !== null ? rounds[manualPickerRoundIdx] : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="comp-builder-title"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 select-text touch-auto"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto p-4 sm:p-6 space-y-5"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-700 pb-3">
          <div className="min-w-0">
            <h3 id="comp-builder-title" className="font-bold text-lg">
              {editingProgram ? 'កែសម្រួលកម្មវិធីប្រឡងប្រជែង' : 'បង្កើតកម្មវិធីប្រឡងប្រជែងថ្មី'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              រៀបចំ ៤ វគ្គស្វ័យប្រវត្តិតាមកម្រិតស្រួល → ពិបាក ឬជ្រើសរើសសំណួរផ្ទាល់ដោយ Admin
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="បិទផ្ទាំងបង្កើតកម្មវិធី"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Track Selection */}
        <div className="space-y-2">
          <span className="block text-xs font-bold text-slate-600 dark:text-slate-300">
            ១. ជ្រើសរើសប្រភេទកម្មវិធីប្រឡងប្រជែង
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {COMPETITION_TRACK_LIST.map((item) => {
              const Icon = TRACK_ICONS[item.id];
              const selected = track === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTrackChange(item.id)}
                  className={`min-h-[60px] p-3 rounded-2xl border text-left transition flex items-start gap-3 ${
                    selected
                      ? `${item.accentBg} ${item.accentBorder} ring-2 ring-blue-500/30`
                      : 'bg-slate-50/70 dark:bg-slate-700/40 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700/70'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      selected
                        ? 'bg-white dark:bg-slate-800 shadow-sm'
                        : 'bg-white/80 dark:bg-slate-800/80'
                    }`}
                  >
                    <Icon className={`w-5 h-5 ${item.accentText}`} />
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-slate-900 dark:text-white leading-snug">
                      {item.shortTitle}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                      {item.awardsSummary}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scope Selector (Admin only can publish official Cloud competitions) */}
        {allowOfficial && (
          <div className="space-y-2">
            <span className="block text-xs font-bold text-slate-600 dark:text-slate-300">
              ប្រភេទការផ្សព្វផ្សាយ (សិទ្ធិ Admin)
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setScope('solo')}
                className={`min-h-[44px] px-3.5 py-2.5 rounded-xl border text-sm font-semibold inline-flex items-center gap-2 transition ${
                  scope === 'solo'
                    ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-400 dark:border-blue-600 text-blue-800 dark:text-blue-200'
                    : 'bg-slate-50 dark:bg-slate-700/40 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <User className="w-4 h-4 shrink-0" />
                <span>ប្រកួតផ្ទាល់ខ្លួន (ក្នុងឧបករណ៍)</span>
              </button>
              <button
                type="button"
                onClick={() => setScope('official')}
                className={`min-h-[44px] px-3.5 py-2.5 rounded-xl border text-sm font-semibold inline-flex items-center gap-2 transition ${
                  scope === 'official'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-600 text-emerald-800 dark:text-emerald-200'
                    : 'bg-slate-50 dark:bg-slate-700/40 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Globe2 className="w-4 h-4 shrink-0" />
                <span>កម្មវិធីផ្លូវការ Admin (Cloud)</span>
              </button>
            </div>
          </div>
        )}

        {/* Title, Description & Question Pool Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <label htmlFor="comp-title" className="block text-xs font-semibold mb-1">
              ឈ្មោះកម្មវិធី
            </label>
            <input
              id="comp-title"
              type="text"
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="ឧ. ប្រឡងប្រជែងដណ្តើមមេដាយគណិតវិទ្យា ថ្នាក់ទី១២"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="comp-desc" className="block text-xs font-semibold mb-1">
              សេចក្តីពិពណ៌នាខ្លី (ជាជម្រើស)
            </label>
            <input
              id="comp-desc"
              type="text"
              maxLength={400}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="ឧ. សូមខិតខំប្រឡងឆ្លងកាត់ទាំង ៤ វគ្គដើម្បីទទួលបណ្ណសរសើរ"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
            />
          </div>

          <div>
            <label htmlFor="comp-category" className="block text-xs font-semibold mb-1">
              ប្រភេទវិញ្ញាសា
            </label>
            <select
              id="comp-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
            >
              <option value="all">គ្រប់ប្រភេទវិញ្ញាសា</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="comp-subject" className="block text-xs font-semibold mb-1">
              មុខវិជ្ជា
            </label>
            <select
              id="comp-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
            >
              <option value="all">គ្រប់មុខវិជ្ជាទាំងអស់</option>
              {subjects.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="comp-grade" className="block text-xs font-semibold mb-1">
              កម្រិតថ្នាក់
            </label>
            <select
              id="comp-grade"
              value={gradeLevel}
              onChange={(e) => setGradeLevel(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
            >
              <option value="all">គ្រប់កម្រិតថ្នាក់</option>
              {gradeLevels.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="comp-qtype" className="block text-xs font-semibold mb-1">
              ប្រភេទសំណួរ
            </label>
            <select
              id="comp-qtype"
              value={questionType}
              onChange={(e) => setQuestionType(e.target.value as 'mixed' | QuestionType)}
              className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
            >
              <option value="mixed">លាយគ្នា (ពហុជ្រើសរើស + សរសេរ)</option>
              <option value="mcq">តែពហុជ្រើសរើស (MCQ)</option>
              <option value="essay">តែសំណួរសរសេរ (Essay)</option>
            </select>
          </div>
        </div>

        {/* Pool Summary & Shuffle Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-700/40 border border-slate-200 dark:border-slate-700 text-xs">
          <div className="text-slate-600 dark:text-slate-300 tabular-nums">
            <span className="font-bold text-slate-900 dark:text-white">
              ឃ្លាំងសំណួរត្រូវគ្នា៖ {difficultyBreakdown.total} សំណួរ
            </span>
            <span className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>
            <span>ងាយ {difficultyBreakdown.easy}</span>
            <span className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>
            <span>មធ្យម {difficultyBreakdown.medium}</span>
            <span className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>
            <span>ពិបាក {difficultyBreakdown.hard}</span>
          </div>
          <label className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={shuffleOptions}
              onChange={(e) => setShuffleOptions(e.target.checked)}
              className="w-4 h-4 rounded accent-blue-600"
            />
            <Shuffle className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>ច្របល់ជម្រើសចម្លើយ</span>
          </label>
        </div>

        {/* 4-Round Configuration */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              ២. កំណត់វិញ្ញាសាទាំង ៤ វគ្គ (ស្រួល → លំបាក)
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              ចំនួនសំណួរ · នាទី · ពិន្ទុជាប់ (%)
            </span>
          </div>

          <div className="space-y-2">
            {rounds.map((r, idx) => {
              const manualCount = r.manualQuestionIds?.length || 0;
              return (
                <div
                  key={r.id}
                  className="p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/30 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-slate-900 dark:text-white">
                        វគ្គទី {idx + 1}៖ {r.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {r.subtitle}
                        {manualCount > 0
                          ? ` · Admin បានជ្រើស ${manualCount} សំណួរផ្ទាល់`
                          : ' · រៀបស្វ័យប្រវត្តិតាមកម្រិត'}
                      </p>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setManualPickerRoundIdx(idx);
                          setPickerSearch('');
                        }}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-xs font-semibold text-blue-700 dark:text-blue-300 inline-flex items-center gap-1.5 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition"
                      >
                        <ListChecks className="w-3.5 h-3.5" />
                        <span>
                          {manualCount > 0 ? `កែសំណួរ (${manualCount})` : 'ជ្រើសដោយ Admin'}
                        </span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-0.5">
                        សំណួរ
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={50}
                        disabled={manualCount > 0}
                        value={manualCount > 0 ? manualCount : r.questionCount}
                        onChange={(e) =>
                          updateRound(idx, {
                            questionCount: Math.max(1, Math.min(50, Number(e.target.value) || 5)),
                          })
                        }
                        className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-sm tabular-nums disabled:opacity-60"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-0.5">
                        នាទី
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={180}
                        value={r.durationMinutes}
                        onChange={(e) =>
                          updateRound(idx, {
                            durationMinutes: Math.max(1, Math.min(180, Number(e.target.value) || 10)),
                          })
                        }
                        className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-0.5">
                        {idx === 3 ? 'វគ្គផ្តាច់ព្រ័ត្រ' : 'ជាប់ (%)'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        disabled={idx === 3}
                        value={idx === 3 ? 0 : r.passPercent}
                        onChange={(e) =>
                          updateRound(idx, {
                            passPercent: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                          })
                        }
                        className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-sm tabular-nums disabled:opacity-50"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Award Thresholds */}
        <div className="space-y-2">
          <span className="block text-xs font-bold text-slate-600 dark:text-slate-300">
            ៣. លក្ខខណ្ឌផ្តល់រង្វាន់ (មធ្យមភាគ ៤ វគ្គ)
          </span>
          <div className={`grid gap-2.5 ${track === 'ranks' ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-1 sm:grid-cols-3'}`}>
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-0.5">
                {thresholdLabels.t1}
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={thresholds.tier1}
                onChange={(e) =>
                  setThresholds((p) => ({
                    ...p,
                    tier1: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                  }))
                }
                className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-0.5">
                {thresholdLabels.t2}
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={thresholds.tier2}
                onChange={(e) =>
                  setThresholds((p) => ({
                    ...p,
                    tier2: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                  }))
                }
                className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-0.5">
                {thresholdLabels.t3}
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={thresholds.tier3}
                onChange={(e) =>
                  setThresholds((p) => ({
                    ...p,
                    tier3: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                  }))
                }
                className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm tabular-nums"
              />
            </div>
            {track === 'ranks' && (
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-0.5">
                  {thresholdLabels.t4}
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={thresholds.tier4 ?? 60}
                  onChange={(e) =>
                    setThresholds((p) => ({
                      ...p,
                      tier4: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                    }))
                  }
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm tabular-nums"
                />
              </div>
            )}
          </div>
        </div>

        {/* Submit */}
        <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-sm font-bold"
          >
            បោះបង់
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold inline-flex items-center gap-2 shadow-sm disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{editingProgram ? 'រក្សាទុកការកែសម្រួល' : 'បង្កើតកម្មវិធីប្រឡងប្រជែង'}</span>
          </button>
        </div>
      </form>

      {/* Nested Admin Manual Question Picker Overlay */}
      {activePickerRound && manualPickerRoundIdx !== null && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setManualPickerRoundIdx(null);
          }}
          className="fixed inset-0 z-[60] bg-slate-950/60 flex items-center justify-center p-3 sm:p-5"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden"
          >
            <div className="p-4 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h4 className="font-bold text-sm sm:text-base truncate">
                  ជ្រើសសំណួរផ្ទាល់ — {activePickerRound.title}
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  បានជ្រើស {activePickerRound.manualQuestionIds?.length || 0} សំណួរ (ទទេ = រៀបស្វ័យប្រវត្តិ)
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {(activePickerRound.manualQuestionIds?.length || 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => updateRound(manualPickerRoundIdx, { manualQuestionIds: undefined })}
                    className="min-h-[36px] px-2.5 py-1 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    សម្អាត
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setManualPickerRoundIdx(null)}
                  className="min-h-[36px] px-3 py-1 rounded-xl bg-blue-600 text-white text-xs font-bold"
                >
                  រួចរាល់
                </button>
              </div>
            </div>

            <div className="p-3 border-b border-slate-200 dark:border-slate-700">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="ស្វែងរកសំណួរ មុខវិជ្ជា ឬមេរៀន..."
                  className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {pickerFilteredQuestions.length === 0 ? (
                <p className="text-center text-sm text-slate-500 py-8">
                  រកមិនឃើញសំណួរដែលត្រូវគ្នាទេ។
                </p>
              ) : (
                pickerFilteredQuestions.slice(0, 120).map((q) => {
                  const selected = (activePickerRound.manualQuestionIds || []).includes(q.id);
                  const diff = resolveQuestionDifficulty(q);
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => toggleManualQuestionId(manualPickerRoundIdx, q.id)}
                      className={`w-full p-3 rounded-2xl border text-left transition flex items-start gap-3 ${
                        selected
                          ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-400 dark:border-blue-600'
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/50'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${
                          selected
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5" />}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-xs sm:text-sm font-medium text-slate-900 dark:text-white line-clamp-2">
                          {q.question}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {q.subject}
                          {' · '}
                          {q.type === 'mcq' ? 'MCQ' : 'សរសេរ'}
                          {' · '}
                          កម្រិត{DIFFICULTY_LABELS[diff.level]}
                          {diff.source === 'manual' ? ' (Admin)' : ''}
                        </p>
                      </div>
                    </button>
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
