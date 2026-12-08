import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Presentation,
  Sparkles,
  X,
} from 'lucide-react';
import type { SlideshowTransition } from '../types/exam';
import type { RenderedPenSheet } from '../utils/penExport';
import {
  SLIDESHOW_DURATIONS,
  SLIDESHOW_TRANSITIONS,
  clampSlideIntervalSec,
  getSlideTransitionClass,
  stepSlideIndex,
  type SlideDirection,
} from '../utils/slideshow';

interface PenSlideshowModalProps {
  open: boolean;
  slides: RenderedPenSheet[];
  initialIndex: number;
  loading?: boolean;
  onClose: () => void;
}

export const PenSlideshowModal: React.FC<PenSlideshowModalProps> = ({
  open,
  slides,
  initialIndex,
  loading = false,
  onClose,
}) => {
  const [slideIdx, setSlideIdx] = useState<number>(initialIndex);
  const [direction, setDirection] = useState<SlideDirection>('next');
  const [animSeq, setAnimSeq] = useState<number>(0);
  const [transition, setTransition] = useState<SlideshowTransition>('slide');
  const [durationMs, setDurationMs] = useState<number>(550);
  const [autoPlay, setAutoPlay] = useState<boolean>(false);
  const [intervalSec, setIntervalSec] = useState<number>(5);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const clamped = Math.max(0, Math.min(Math.max(0, slides.length - 1), initialIndex));
    setSlideIdx(clamped);
    setDirection('next');
    setAnimSeq((prev) => prev + 1);
    setAutoPlay(false);
  }, [open, initialIndex, slides.length]);

  const goStep = useCallback(
    (delta: number) => {
      if (slides.length <= 1) return;
      setDirection(delta >= 0 ? 'next' : 'prev');
      setSlideIdx((prev) => stepSlideIndex(prev, delta, slides.length, true));
      setAnimSeq((prev) => prev + 1);
    },
    [slides.length]
  );

  const jumpToSlide = (targetIdx: number) => {
    if (targetIdx === slideIdx || targetIdx < 0 || targetIdx >= slides.length) return;
    setDirection(targetIdx > slideIdx ? 'next' : 'prev');
    setSlideIdx(targetIdx);
    setAnimSeq((prev) => prev + 1);
  };

  // Keyboard shortcuts
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault();
        goStep(1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        goStep(-1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose, goStep]);

  // Auto-play timer
  useEffect(() => {
    if (!open || !autoPlay || slides.length <= 1) return;
    const ms = clampSlideIntervalSec(intervalSec) * 1000;
    const timer = window.setInterval(() => {
      goStep(1);
    }, ms);
    return () => window.clearInterval(timer);
  }, [open, autoPlay, intervalSec, slides.length, goStep]);

  // Listen to native fullscreen exit
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && stageRef.current?.requestFullscreen) {
        await stageRef.current.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if iframe restricts Fullscreen API
    }
  };

  if (!open) return null;

  const activeSlide = slides[slideIdx];
  const animClass = getSlideTransitionClass(transition, direction);

  return (
    <div
      ref={stageRef}
      role="dialog"
      aria-modal="true"
      aria-label="ការបញ្ចាំងស្លាយ Slideshow"
      data-testid="pen-slideshow-modal"
      className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-sm text-white flex flex-col select-none"
    >
      {/* Top Presenter Control Bar */}
      <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-900/90 border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-xl bg-purple-600/20 text-purple-300 border border-purple-500/30 shrink-0">
            <Presentation className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold truncate">
              បញ្ចាំងស្លាយ (Slideshow)
            </h2>
            {activeSlide && (
              <p className="text-[11px] text-slate-400 truncate tabular-nums">
                ស្លាយ {slideIdx + 1} / {slides.length} · លំហាត់ទី{' '}
                {activeSlide.meta.questionIndex + 1} · {activeSlide.meta.subject}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Transition Type Picker */}
          <label className="flex items-center gap-1.5 text-xs text-slate-300 bg-slate-800 px-2.5 py-1.5 rounded-xl border border-slate-700">
            <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="hidden sm:inline">ចលនា៖</span>
            <select
              aria-label="ប្រភេទចលនាស្លាយ"
              value={transition}
              onChange={(e) => {
                setTransition(e.target.value as SlideshowTransition);
                setAnimSeq((prev) => prev + 1);
              }}
              className="bg-transparent text-xs font-semibold text-white outline-none cursor-pointer"
            >
              {SLIDESHOW_TRANSITIONS.map((opt) => (
                <option key={opt.id} value={opt.id} className="bg-slate-900 text-white">
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          {/* Transition Speed */}
          <select
            aria-label="ល្បឿនចលនាស្លាយ"
            value={durationMs}
            onChange={(e) => setDurationMs(Number(e.target.value) || 550)}
            className="bg-slate-800 border border-slate-700 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-white outline-none"
          >
            {SLIDESHOW_DURATIONS.map((d) => (
              <option key={d.ms} value={d.ms} className="bg-slate-900 text-white">
                {d.label}
              </option>
            ))}
          </select>

          {/* Auto-play Toggle */}
          <div className="flex items-center gap-1 bg-slate-800 border border-slate-700 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setAutoPlay((prev) => !prev)}
              disabled={slides.length <= 1}
              aria-pressed={autoPlay}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition disabled:opacity-40 ${
                autoPlay
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-200 hover:bg-slate-700'
              }`}
            >
              {autoPlay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{autoPlay ? 'ផ្អាក' : 'ស្វ័យប្រវត្តិ'}</span>
            </button>
            <select
              aria-label="រយៈពេលប្តូរស្លាយស្វ័យប្រវត្តិ"
              value={intervalSec}
              onChange={(e) => setIntervalSec(clampSlideIntervalSec(Number(e.target.value)))}
              className="bg-transparent px-1.5 py-1 text-xs font-semibold text-slate-300 outline-none tabular-nums"
            >
              {[3, 5, 8, 12].map((sec) => (
                <option key={sec} value={sec} className="bg-slate-900 text-white">
                  {sec}s
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-label={isFullscreen ? 'ចាកចេញពីពេញអេក្រង់' : 'បើកពេញអេក្រង់'}
            title={isFullscreen ? 'ចាកចេញពីពេញអេក្រង់' : 'ពេញអេក្រង់'}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="បិទការបញ្ចាំងស្លាយ"
            className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1 transition"
          >
            <X className="w-4 h-4" />
            <span>បិទ</span>
          </button>
        </div>
      </header>

      {/* Main Animated Slide Stage */}
      <div
        onTouchStart={(e) => {
          touchStartXRef.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          const startX = touchStartXRef.current;
          const endX = e.changedTouches[0]?.clientX;
          touchStartXRef.current = null;
          if (startX === null || endX === undefined) return;
          const delta = endX - startX;
          if (Math.abs(delta) > 48) {
            goStep(delta < 0 ? 1 : -1);
          }
        }}
        className="relative flex-1 min-h-0 flex items-center justify-center p-4 sm:p-8 overflow-hidden"
      >
        {loading ? (
          <div className="text-sm font-semibold text-slate-300">កំពុងរៀបចំស្លាយ...</div>
        ) : !activeSlide ? (
          <div className="text-sm font-semibold text-slate-300">គ្មានស្លាយសម្រាប់បង្ហាញទេ</div>
        ) : (
          <div
            key={`${activeSlide.meta.key}-${animSeq}`}
            data-testid="active-slide-frame"
            data-transition={transition}
            data-slide-index={slideIdx}
            style={{ '--slide-dur': `${durationMs}ms` } as React.CSSProperties}
            className={`max-w-full max-h-full flex items-center justify-center ${animClass}`}
          >
            <img
              src={activeSlide.pngDataUrl}
              alt={`ស្លាយទី ${slideIdx + 1}`}
              className="max-w-full max-h-[calc(100vh-195px)] w-auto h-auto object-contain rounded-xl shadow-2xl border border-slate-700/60 bg-white"
            />
          </div>
        )}

        {slides.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => goStep(-1)}
              aria-label="ស្លាយមុន"
              className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-slate-900/80 hover:bg-purple-600 text-white border border-slate-700 flex items-center justify-center shadow-lg transition"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
            <button
              type="button"
              onClick={() => goStep(1)}
              aria-label="ស្លាយបន្ទាប់"
              className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-slate-900/80 hover:bg-purple-600 text-white border border-slate-700 flex items-center justify-center shadow-lg transition"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </>
        )}
      </div>

      {/* Slide Thumbnail Strip */}
      {slides.length > 0 && (
        <footer className="px-4 py-2.5 bg-slate-900/90 border-t border-slate-800 flex items-center justify-center gap-2 overflow-x-auto shrink-0">
          {slides.map((s, idx) => {
            const active = idx === slideIdx;
            return (
              <button
                key={s.meta.key}
                type="button"
                onClick={() => jumpToSlide(idx)}
                aria-label={`ទៅស្លាយទី ${idx + 1}`}
                aria-current={active ? 'page' : undefined}
                className={`shrink-0 rounded-lg overflow-hidden border-2 transition ${
                  active
                    ? 'border-purple-500 ring-2 ring-purple-500/40 scale-105'
                    : 'border-slate-700 opacity-65 hover:opacity-100'
                }`}
              >
                <div className="relative w-16 h-11 bg-white">
                  <img
                    src={s.jpegDataUrl}
                    alt={`ស្លាយតូច ${idx + 1}`}
                    className="w-full h-full object-contain"
                  />
                  <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-slate-900/80 text-[9px] font-bold text-white tabular-nums">
                    {idx + 1}
                  </span>
                </div>
              </button>
            );
          })}
        </footer>
      )}
    </div>
  );
};
