import React, { useMemo } from 'react';
import { Award, Crown, Sparkles, Trophy, Volume2, X } from 'lucide-react';
import trophyImg from '../assets/images/medal_celebration_trophy_1798639629196.jpg';
import studyImg from '../assets/images/motivation_study_success_1798639629686.jpg';
import examImg from '../assets/images/motivation_exam_champion_1798639631547.jpg';
import lotusImg from '../assets/images/motivation_keep_going_1798639630898.jpg';
import type { PraiseEvent } from '../utils/activityTracker';
import type { SoundEffect } from '../utils/sound';

export const MOTIVATION_IMAGES = {
  trophy: trophyImg,
  study: studyImg,
  exam: examImg,
  lotus: lotusImg,
} as const;

interface CelebrationModalProps {
  event: PraiseEvent | null;
  onClose: () => void;
  onPlaySound: (effect: SoundEffect) => void;
  onOpenProgressTab?: () => void;
}

const CONFETTI_COLORS = ['#f59e0b', '#2563eb', '#10b981', '#e11d48', '#8b5cf6', '#facc15'];

export const CelebrationModal: React.FC<CelebrationModalProps> = ({
  event,
  onClose,
  onPlaySound,
  onOpenProgressTab,
}) => {
  const confettiPieces = useMemo(
    () =>
      Array.from({ length: 24 }, (_, idx) => ({
        id: idx,
        leftPct: (idx * 4.2 + 2) % 98,
        delayMs: (idx % 8) * 90,
        durationMs: 1700 + (idx % 5) * 280,
        color: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
        size: idx % 3 === 0 ? 10 : 7,
        round: idx % 2 === 0,
      })),
    []
  );

  if (!event) return null;

  const imgSrc = MOTIVATION_IMAGES[event.imageKey] || trophyImg;
  const tierLabel =
    event.medal?.tier === 'diamond'
      ? 'មេដាយពេជ្រ'
      : event.medal?.tier === 'gold'
        ? 'មេដាយមាស'
        : event.medal?.tier === 'silver'
          ? 'មេដាយប្រាក់'
          : event.medal?.tier === 'bronze'
            ? 'មេដាយសំរឹទ្ធ'
            : null;

  const headerAccent =
    event.kind === 'levelup'
      ? 'from-amber-500 via-orange-500 to-rose-500'
      : event.kind === 'medal'
        ? 'from-indigo-600 via-blue-600 to-amber-500'
        : 'from-blue-600 via-indigo-600 to-emerald-500';

  const Icon =
    event.kind === 'levelup'
      ? Crown
      : event.kind === 'medal'
        ? Award
        : event.kind === 'exam_win'
          ? Trophy
          : Sparkles;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="celebration-modal-title"
      data-testid="celebration-modal"
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs"
      onClick={onClose}
    >
      {/* Subtle compositor-only confetti rain */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        {confettiPieces.map((p) => (
          <span
            key={p.id}
            style={{
              left: `${p.leftPct}%`,
              width: `${p.size}px`,
              height: `${p.size}px`,
              backgroundColor: p.color,
              animationDelay: `${p.delayMs}ms`,
              animationDuration: `${p.durationMs}ms`,
            }}
            className={`absolute -top-4 opacity-90 confetti-fall-piece ${
              p.round ? 'rounded-full' : 'rounded-xs'
            }`}
          />
        ))}
      </div>

      <div
        className="relative w-full max-w-md bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden celebration-pop"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="បិទផ្ទាំងអបអរសាទរ"
          className="absolute top-3 right-3 z-20 w-9 h-9 rounded-full bg-slate-900/55 hover:bg-slate-900/75 text-white flex items-center justify-center transition"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Visual Banner */}
        <div className={`relative h-52 w-full bg-gradient-to-br ${headerAccent} overflow-hidden`}>
          <img
            src={imgSrc}
            alt={event.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent"
          />
          <div className="absolute bottom-3.5 left-4 right-4 flex items-end justify-between gap-3 text-white">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs text-amber-200 font-semibold mb-0.5">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {tierLabel || event.subtitle}
                </span>
              </div>
              <h2
                id="celebration-modal-title"
                className="text-xl sm:text-2xl font-bold leading-snug"
              >
                {event.title}
              </h2>
            </div>
            {typeof event.xpEarned === 'number' && event.xpEarned > 0 && (
              <div className="shrink-0 text-right tabular-nums">
                <span className="block text-[11px] text-amber-200 font-medium">
                  ទទួលបាន
                </span>
                <span className="text-xl font-extrabold text-amber-300">
                  +{event.xpEarned} XP
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-4">
          {event.newLevel && (
            <div className="flex items-center justify-between text-sm pb-3 border-b border-slate-200 dark:border-slate-700">
              <span className="text-slate-600 dark:text-slate-300 font-medium">
                កម្រិតថ្មីរបស់អ្នក
              </span>
              <span className="font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                Level {event.newLevel}
              </span>
            </div>
          )}

          <p className="text-sm sm:text-[15px] leading-relaxed text-slate-700 dark:text-slate-200">
            {event.message}
          </p>

          {/* Replay Sound Controls */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => onPlaySound(event.sound)}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <Volume2 className="w-3.5 h-3.5 shrink-0" />
              <span>ស្ដាប់សំឡេងអបអរ</span>
            </button>
            <button
              type="button"
              onClick={() => onPlaySound('applause')}
              className="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>សំឡេងទះដៃ</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
            {onOpenProgressTab && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenProgressTab();
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-100 text-sm font-semibold transition whitespace-nowrap"
              >
                មើលមេដាយ & ប្រវត្តិ
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className={`min-h-[42px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition whitespace-nowrap ${
                onOpenProgressTab ? '' : 'sm:col-span-2'
              }`}
            >
              បន្តការខិតខំ!
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
