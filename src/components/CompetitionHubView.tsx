import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronRight,
  Clock,
  Crown,
  Edit2,
  Globe2,
  GraduationCap,
  Lock,
  Medal,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Trophy,
  User,
  Users,
} from 'lucide-react';
import type { Category, Question, ToastKind, UserProfile } from '../types/exam';
import {
  COMPETITION_TRACKS,
  COMPETITION_TRACK_LIST,
  getAwardToneClasses,
  type CompetitionAwardRecord,
  type CompetitionLeaderboardEntry,
  type CompetitionProgram,
  type CompetitionTrack,
  type CompetitionUserProgress,
} from '../utils/competitionEngine';
import { fetchCompetitionLeaderboardFromFirestore } from '../firebase';
import { CompetitionBuilderModal } from './CompetitionBuilderModal';

interface CompetitionHubViewProps {
  questions: Question[];
  categories: Category[];
  soloCompetitions: CompetitionProgram[];
  officialCompetitions: CompetitionProgram[];
  progressMap: Record<string, CompetitionUserProgress>;
  awards: CompetitionAwardRecord[];
  userProfile: UserProfile | null;
  isAdmin: boolean;
  onSaveCompetition: (program: CompetitionProgram) => void | Promise<void>;
  onDeleteCompetition: (program: CompetitionProgram) => void | Promise<void>;
  onStartRound: (program: CompetitionProgram, roundIndex: number) => void;
  onOpenCertificate: (award: CompetitionAwardRecord) => void;
  onRefreshOfficial?: () => void;
  onRequestConfirm: (
    title: string,
    description: string,
    onConfirm: () => void,
    confirmLabel?: string
  ) => void;
  onNotify: (message: string, kind: ToastKind) => void;
}

const TRACK_ICONS: Record<CompetitionTrack, React.FC<{ className?: string }>> = {
  medals: Medal,
  grades: GraduationCap,
  ranks: Award,
  trophies: Crown,
};

function formatSecondsShort(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export const CompetitionHubView: React.FC<CompetitionHubViewProps> = ({
  questions,
  categories,
  soloCompetitions,
  officialCompetitions,
  progressMap,
  awards,
  userProfile,
  isAdmin,
  onSaveCompetition,
  onDeleteCompetition,
  onStartRound,
  onOpenCertificate,
  onRefreshOfficial,
  onRequestConfirm,
  onNotify,
}) => {
  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<'rounds' | 'leaderboard'>('rounds');
  const [builderOpen, setBuilderOpen] = useState(false);
  const [builderInitialTrack, setBuilderInitialTrack] = useState<CompetitionTrack>('medals');
  const [editingProgram, setEditingProgram] = useState<CompetitionProgram | null>(null);
  const [leaderboardEntries, setLeaderboardEntries] = useState<CompetitionLeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);

  const allPrograms = useMemo(
    () => [...officialCompetitions, ...soloCompetitions],
    [officialCompetitions, soloCompetitions]
  );

  const selectedProgram = useMemo(() => {
    if (!selectedProgramId) return null;
    return allPrograms.find((p) => p.id === selectedProgramId) || null;
  }, [allPrograms, selectedProgramId]);

  useEffect(() => {
    if (!selectedProgram || detailTab !== 'leaderboard') return;
    if (selectedProgram.scope !== 'official') {
      setLeaderboardEntries([]);
      return;
    }
    let cancelled = false;
    setLeaderboardLoading(true);
    fetchCompetitionLeaderboardFromFirestore(selectedProgram.id)
      .then((items) => {
        if (!cancelled) setLeaderboardEntries(items);
      })
      .catch(() => {
        if (!cancelled) setLeaderboardEntries([]);
      })
      .finally(() => {
        if (!cancelled) setLeaderboardLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedProgram, detailTab]);

  const openCreateWithTrack = (track: CompetitionTrack) => {
    setEditingProgram(null);
    setBuilderInitialTrack(track);
    setBuilderOpen(true);
  };

  const openEditProgram = (program: CompetitionProgram) => {
    setEditingProgram(program);
    setBuilderInitialTrack(program.track);
    setBuilderOpen(true);
  };

  const renderProgramCard = (program: CompetitionProgram) => {
    const meta = COMPETITION_TRACKS[program.track];
    const Icon = TRACK_ICONS[program.track];
    const prog = progressMap[program.id];
    const doneRounds = prog
      ? Object.values(prog.bestAttempts || {}).filter((a) => a && (a.passed || a.roundIndex === 3)).length
      : 0;
    const isSelected = selectedProgram?.id === program.id;
    const canModify = program.scope === 'solo' || isAdmin;
    const latestAward = awards.find((a) => a.competitionId === program.id);

    return (
      <div
        key={program.id}
        data-testid={`competition-card-${program.id}`}
        onClick={() => {
          setSelectedProgramId(program.id);
          setDetailTab('rounds');
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setSelectedProgramId(program.id);
            setDetailTab('rounds');
          }
        }}
        className={`p-4 rounded-2xl border transition cursor-pointer flex flex-col gap-3 ${
          isSelected
            ? `bg-white dark:bg-slate-800 ${meta.accentBorder} ring-2 ring-blue-500/25 shadow-sm`
            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${meta.accentBg}`}>
              <Icon className={`w-5 h-5 ${meta.accentText}`} />
            </div>
            <div className="min-w-0">
              <p className="font-bold text-sm text-slate-900 dark:text-white leading-snug line-clamp-2">
                {program.title}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {program.scope === 'official' ? 'ផ្លូវការ Admin' : 'ផ្ទាល់ខ្លួន'}
                {' · '}
                {program.subject === 'all' ? 'គ្រប់មុខវិជ្ជា' : program.subject}
                {' · '}
                វគ្គ {doneRounds}/4
              </p>
            </div>
          </div>

          {canModify && (
            <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                aria-label="កែសម្រួលកម្មវិធី"
                onClick={() => openEditProgram(program)}
                className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40"
              >
                <Edit2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="លុបកម្មវិធី"
                onClick={() =>
                  onRequestConfirm(
                    'លុបកម្មវិធីប្រឡងប្រជែង?',
                    `តើអ្នកពិតជាចង់លុប «${program.title}» មែនទេ?`,
                    () => {
                      if (selectedProgramId === program.id) setSelectedProgramId(null);
                      void onDeleteCompetition(program);
                    },
                    'លុប'
                  )
                }
                className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
          <div
            className="h-full rounded-full bg-blue-600 transition-all duration-300"
            style={{ width: `${Math.round((doneRounds / 4) * 100)}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-slate-500 dark:text-slate-400 truncate">
            {latestAward ? `ទទួលបាន៖ ${latestAward.awardLabel}` : meta.awardsSummary}
          </span>
          <span className="inline-flex items-center gap-0.5 font-semibold text-blue-600 dark:text-blue-400 shrink-0">
            <span>បើក ៤ វគ្គ</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </span>
        </div>
      </div>
    );
  };

  // Detail View for Selected Competition (4-Round Journey + Leaderboard)
  const renderSelectedDetail = () => {
    if (!selectedProgram) return null;
    const meta = COMPETITION_TRACKS[selectedProgram.track];
    const Icon = TRACK_ICONS[selectedProgram.track];
    const prog = progressMap[selectedProgram.id];
    const unlockedIdx = prog ? prog.unlockedRoundIndex : 0;
    const latestAward = awards.find((a) => a.competitionId === selectedProgram.id);
    const localBestAttempts = prog?.bestAttempts || {};

    return (
      <div
        data-testid="competition-detail-panel"
        className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 p-4 sm:p-6 space-y-5 shadow-sm"
      >
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-700 pb-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${meta.accentBg}`}>
              <Icon className={`w-6 h-6 ${meta.accentText}`} />
            </div>
            <div className="min-w-0 space-y-1">
              <p className={`text-xs font-bold ${meta.accentText}`}>
                {selectedProgram.scope === 'official' ? 'កម្មវិធីផ្លូវការ Admin' : 'ប្រកួតផ្ទាល់ខ្លួន'}
                {' · '}
                {meta.shortTitle}
              </p>
              <h3 className="font-extrabold text-base sm:text-xl text-slate-900 dark:text-white leading-snug">
                {selectedProgram.title}
              </h3>
              {selectedProgram.description && (
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {selectedProgram.description}
                </p>
              )}
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {selectedProgram.subject === 'all' ? 'គ្រប់មុខវិជ្ជា' : selectedProgram.subject}
                {' · '}
                {selectedProgram.gradeLevel === 'all' ? 'គ្រប់កម្រិតថ្នាក់' : selectedProgram.gradeLevel}
                {' · '}
                {meta.awardsSummary}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {latestAward && (
              <button
                type="button"
                onClick={() => onOpenCertificate(latestAward)}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-950/70 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
              >
                <Award className="w-4 h-4 shrink-0" />
                <span>បណ្ណសរសើរ ({latestAward.awardLabel})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedProgramId(null)}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-xs sm:text-sm font-semibold"
            >
              បិទព័ត៌មាន
            </button>
          </div>
        </div>

        {/* Sub-tabs: 4-Round Journey | Leaderboard */}
        <div className="flex gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-900/60 w-full sm:w-fit">
          <button
            type="button"
            onClick={() => setDetailTab('rounds')}
            className={`min-h-[40px] flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition ${
              detailTab === 'rounds'
                ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Trophy className="w-4 h-4" />
            <span>ដំណើរ ៤ វគ្គ</span>
          </button>
          <button
            type="button"
            onClick={() => setDetailTab('leaderboard')}
            className={`min-h-[40px] flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition ${
              detailTab === 'leaderboard'
                ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>តារាងចំណាត់ថ្នាក់</span>
          </button>
        </div>

        {detailTab === 'rounds' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {selectedProgram.rounds.map((r, idx) => {
              const best = localBestAttempts[r.id];
              const unlocked = idx <= unlockedIdx || Boolean(best);
              const passed = Boolean(best && (best.passed || idx === 3));
              const manualCount = r.manualQuestionIds?.length || 0;
              const qCount = manualCount > 0 ? manualCount : r.questionCount;

              return (
                <div
                  key={r.id}
                  data-testid={`competition-round-${idx}`}
                  className={`p-4 rounded-2xl border flex flex-col justify-between gap-4 transition ${
                    passed
                      ? 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800'
                      : unlocked
                        ? 'bg-slate-50/70 dark:bg-slate-900/40 border-blue-200 dark:border-blue-800/80'
                        : 'bg-slate-50/40 dark:bg-slate-900/20 border-slate-200 dark:border-slate-700/70 opacity-75'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                        វគ្គទី {idx + 1} / 4
                      </span>
                      {passed ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>ជាប់វគ្គ</span>
                        </span>
                      ) : unlocked ? (
                        <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
                          រួចរាល់
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400">
                          <Lock className="w-3.5 h-3.5" />
                          <span>ជាប់វគ្គមុនសិន</span>
                        </span>
                      )}
                    </div>

                    <h4 className="font-extrabold text-base text-slate-900 dark:text-white">
                      {r.title}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {r.subtitle}
                      {manualCount > 0 ? ' · សំណួរ Admin' : ' · ស្វ័យប្រវត្តិ'}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums pt-1">
                      {qCount} សំណួរ
                      {' · '}
                      {r.durationMinutes} នាទី
                      {idx < 3 ? ` · ជាប់ ${r.passPercent}%+` : ' · វគ្គដណ្តើមរង្វាន់'}
                    </p>
                    {best && (
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                        ពិន្ទុខ្ពស់បំផុត៖ {best.percentage}% ({best.correctCount}/{best.totalQuestions}) · {formatSecondsShort(best.durationSec)}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={!unlocked}
                    onClick={() => onStartRound(selectedProgram, idx)}
                    className={`min-h-[44px] w-full rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 transition ${
                      unlocked
                        ? `${meta.buttonBg} text-white shadow-sm`
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <Play className="w-4 h-4" />
                    <span>
                      {best ? 'ប្រឡងវគ្គនេះម្តងទៀត' : idx === 3 ? 'ចាប់ផ្តើមវគ្គផ្តាច់ព្រ័ត្រ' : `ចាប់ផ្តើម${r.title}`}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-3">
            {selectedProgram.scope === 'official' ? (
              leaderboardLoading ? (
                <p className="text-center text-sm text-slate-500 py-8">
                  កំពុងទាញតារាងចំណាត់ថ្នាក់...
                </p>
              ) : leaderboardEntries.length === 0 ? (
                <p className="text-center text-sm text-slate-500 py-8">
                  មិនទាន់មានអ្នកបញ្ចប់ការប្រឡងក្នុងកម្មវិធីនេះនៅឡើយទេ។ ចាប់ផ្តើមមុនគេ!
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-700 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                  {leaderboardEntries.map((entry, idx) => {
                    const tone = getAwardToneClasses(entry.awardTier);
                    const isMe = userProfile?.uid === entry.uid;
                    return (
                      <div
                        key={entry.uid}
                        className={`p-3.5 flex items-center justify-between gap-3 ${
                          isMe ? 'bg-blue-50/70 dark:bg-blue-950/30' : 'bg-white dark:bg-slate-800'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-7 text-center font-extrabold text-sm tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="font-bold text-sm text-slate-900 dark:text-white truncate">
                              {entry.displayName}
                              {isMe ? ' (អ្នក)' : ''}
                            </p>
                            <p className={`text-xs font-medium ${entry.awardLabel ? tone.text : 'text-slate-500 dark:text-slate-400'}`}>
                              {entry.awardLabel || `ដល់វគ្គទី ${entry.highestRoundIndex + 1}/4`}
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <p className="font-extrabold text-sm text-slate-900 dark:text-white">
                            {entry.finalScorePercent}%
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            <span>{formatSecondsShort(entry.totalDurationSec)}</span>
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700 space-y-2">
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  កំណត់ត្រាផ្ទាល់ខ្លួនរបស់អ្នក
                </p>
                {Object.keys(localBestAttempts).length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    មិនទាន់មានលទ្ធផលនៅឡើយទេ។ សូមចាប់ផ្តើមវគ្គជម្រុះដើម្បីកត់ត្រាពិន្ទុ!
                  </p>
                ) : (
                  <div className="space-y-1.5 text-xs tabular-nums">
                    {selectedProgram.rounds.map((r) => {
                      const a = localBestAttempts[r.id];
                      return (
                        <div key={r.id} className="flex items-center justify-between gap-2 py-1 border-b border-slate-200/70 dark:border-slate-700/70 last:border-0">
                          <span className="font-semibold text-slate-700 dark:text-slate-200">{r.title}</span>
                          <span className="text-slate-600 dark:text-slate-300">
                            {a ? `${a.percentage}% · ${formatSecondsShort(a.durationSec)}` : 'មិនទាន់ប្រឡង'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6" data-testid="competition-hub-view">
      {/* Intro & Create CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-800 p-4 sm:p-5 rounded-3xl border border-slate-200 dark:border-slate-700">
        <div className="space-y-1 min-w-0">
          <h2 className="font-extrabold text-lg sm:text-xl text-slate-900 dark:text-white flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-500 shrink-0" />
            <span>កម្មវិធីប្រឡងប្រជែង ៤ វគ្គ</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            វគ្គជម្រុះ · ៨ នាក់ចុងក្រោយ · ពាក់កណ្តាលផ្តាច់ព្រ័ត្រ · ផ្តាច់ព្រ័ត្រ (ស្រួល → ពិបាក)
          </p>
        </div>

        <button
          type="button"
          data-testid="open-competition-builder-btn"
          onClick={() => openCreateWithTrack('medals')}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm shrink-0 transition"
        >
          <Plus className="w-4 h-4" />
          <span>បង្កើតកម្មវិធីថ្មី</span>
        </button>
      </div>

      {/* 4 Track Quick-Launch Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {COMPETITION_TRACK_LIST.map((meta) => {
          const Icon = TRACK_ICONS[meta.id];
          return (
            <button
              key={meta.id}
              type="button"
              data-testid={`track-create-${meta.id}`}
              onClick={() => openCreateWithTrack(meta.id)}
              className={`p-4 rounded-2xl border text-left transition flex flex-col justify-between gap-3 ${meta.accentBg} ${meta.accentBorder} hover:shadow-md`}
            >
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 shadow-sm flex items-center justify-center">
                  <Icon className={`w-5 h-5 ${meta.accentText}`} />
                </div>
                <div>
                  <p className="font-extrabold text-sm text-slate-900 dark:text-white leading-snug">
                    {meta.shortTitle}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                    {meta.awardsSummary}
                  </p>
                </div>
              </div>
              <span className={`text-xs font-bold inline-flex items-center gap-1 ${meta.accentText}`}>
                <Plus className="w-3.5 h-3.5" />
                <span>បង្កើតប្រកួត</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Selected Competition 4-Round Detail Panel */}
      {selectedProgram && renderSelectedDetail()}

      {/* Official Admin Cloud Competitions */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-base text-slate-900 dark:text-white inline-flex items-center gap-2">
            <Globe2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>កម្មវិធីផ្លូវការ Admin ({officialCompetitions.length})</span>
          </h3>
          {onRefreshOfficial && userProfile && (
            <button
              type="button"
              onClick={onRefreshOfficial}
              className="min-h-[36px] px-3 py-1 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>ទាញថ្មី</span>
            </button>
          )}
        </div>

        {officialCompetitions.length === 0 ? (
          <div className="p-5 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {userProfile
              ? isAdmin
                ? 'មិនទាន់មានកម្មវិធីផ្លូវការនៅឡើយទេ។ ចុច «បង្កើតកម្មវិធីថ្មី» រួចជ្រើស «កម្មវិធីផ្លូវការ Admin (Cloud)» ដើម្បីផ្សព្វផ្សាយ។'
                : 'មិនទាន់មានកម្មវិធីប្រឡងផ្លូវការពី Admin នៅឡើយទេ។ អ្នកអាចបង្កើតកម្មវិធីប្រកួតផ្ទាល់ខ្លួនខាងក្រោមបាន។'
              : 'សូមចូលគណនី Google ដើម្បីមើលកម្មវិធីផ្លូវការ និងតារាងចំណាត់ថ្នាក់ Cloud។'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {officialCompetitions.map(renderProgramCard)}
          </div>
        )}
      </div>

      {/* Solo Personal Competitions */}
      <div className="space-y-3">
        <h3 className="font-bold text-base text-slate-900 dark:text-white inline-flex items-center gap-2">
          <User className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <span>កម្មវិធីប្រកួតផ្ទាល់ខ្លួន ({soloCompetitions.length})</span>
        </h3>

        {soloCompetitions.length === 0 ? (
          <div className="p-5 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            មិនទាន់មានកម្មវិធីប្រកួតផ្ទាល់ខ្លួននៅឡើយទេ។ ចុចលើប្រភេទកម្មវិធីទាំង ៤ ខាងលើដើម្បីចាប់ផ្តើម!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {soloCompetitions.map(renderProgramCard)}
          </div>
        )}
      </div>

      <CompetitionBuilderModal
        open={builderOpen}
        initialTrack={builderInitialTrack}
        editingProgram={editingProgram}
        questions={questions}
        categories={categories}
        isAdmin={isAdmin}
        canCreateOfficial={Boolean(userProfile)}
        onClose={() => {
          setBuilderOpen(false);
          setEditingProgram(null);
        }}
        onSave={onSaveCompetition}
        onNotify={onNotify}
      />
    </div>
  );
};
