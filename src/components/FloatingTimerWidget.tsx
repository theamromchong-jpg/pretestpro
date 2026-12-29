import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDownToLine,
  ArrowUpToLine,
  ChevronDown,
  GripHorizontal,
  GripVertical,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import type { TimerCommand } from '../types/exam';
import { clampMinutes, formatClock } from '../utils/examLogic';
import type { SoundEffect } from '../utils/sound';

const TIMER_DOCKED_STORAGE_KEY = 'smart_exam_pro_timer_docked_v1';
const TOP_NAV_TIMER_SLOT_ID = 'top-nav-timer-slot';

function loadTimerDockedPreference(): boolean {
  try {
    return window.localStorage.getItem(TIMER_DOCKED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function saveTimerDockedPreference(docked: boolean): void {
  try {
    window.localStorage.setItem(TIMER_DOCKED_STORAGE_KEY, docked ? 'true' : 'false');
  } catch {
    // Ignore storage errors (private mode, quota, etc.)
  }
}

function getVisibleTopNavSlot(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const el = document.getElementById(TOP_NAV_TIMER_SLOT_ID);
  if (!el) return null;
  const header = el.closest('header');
  if (!header) return null;
  const rect = header.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0 ? el : null;
}

interface FloatingTimerWidgetProps {
  visible: boolean;
  command: TimerCommand | null;
  pauseSignal: number;
  onSecondsChange?: (secondsLeft: number) => void;
  onTimerComplete: () => void;
  onPlaySound: (effect: SoundEffect) => void;
  onNotify: (msg: string, kind: 'info' | 'warning') => void;
}

export const FloatingTimerWidget: React.FC<FloatingTimerWidgetProps> = ({
  visible,
  command,
  pauseSignal,
  onSecondsChange,
  onTimerComplete,
  onPlaySound,
  onNotify,
}) => {
  const widgetRef = useRef<HTMLDivElement | null>(null);
  const dockedPopoverRef = useRef<HTMLDivElement | null>(null);
  const dockedTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [minimized, setMinimized] = useState(true);
  const [docked, setDocked] = useState<boolean>(() => loadTimerDockedPreference());
  const [dockMenuOpen, setDockMenuOpen] = useState(false);
  const [dockHovering, setDockHovering] = useState(false);
  const [slotEl, setSlotEl] = useState<HTMLElement | null>(null);
  const [customMinutes, setCustomMinutes] = useState<string>('15');
  const [initialSeconds, setInitialSeconds] = useState<number>(15 * 60);
  const [secondsLeft, setSecondsLeft] = useState<number>(15 * 60);
  const [running, setRunning] = useState<boolean>(false);
  const [label, setLabel] = useState<string>('នាឡិកាកំណត់ម៉ោង');
  const [position, setPosition] = useState<{ left: number; top: number } | null>(
    null
  );

  const onTimerCompleteRef = useRef(onTimerComplete);
  onTimerCompleteRef.current = onTimerComplete;
  const onPlaySoundRef = useRef(onPlaySound);
  onPlaySoundRef.current = onPlaySound;
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;
  const onSecondsChangeRef = useRef(onSecondsChange);
  onSecondsChangeRef.current = onSecondsChange;
  const dockHoverRef = useRef(false);

  const dragState = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    initialLeft: number;
    initialTop: number;
  }>({ active: false, startX: 0, startY: 0, initialLeft: 0, initialTop: 0 });

  const setDockedPersisted = (nextDocked: boolean) => {
    setDocked(nextDocked);
    saveTimerDockedPreference(nextDocked);
    setDockMenuOpen(false);
    setDockHovering(false);
    dockHoverRef.current = false;
    if (!nextDocked) {
      setMinimized(true);
      setPosition(null);
    }
    onPlaySoundRef.current('click');
  };

  // Track whether the top-bar portal slot is currently mounted & visible
  useEffect(() => {
    if (!visible || !docked) {
      setSlotEl(null);
      return;
    }
    const syncSlot = () => {
      setSlotEl(getVisibleTopNavSlot());
    };
    syncSlot();
    const rafId = window.requestAnimationFrame(syncSlot);
    window.addEventListener('resize', syncSlot);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', syncSlot);
    };
  }, [visible, docked]);

  // Apply external timer commands (e.g. starting or resuming MCQ, Pen, or Timed Exam)
  useEffect(() => {
    if (!command) return;
    const mins = clampMinutes(command.minutes, 15, 240);
    const total =
      typeof command.initialSeconds === 'number' && command.initialSeconds > 0
        ? Math.floor(command.initialSeconds)
        : mins * 60;
    const displayMins = Math.max(1, Math.min(240, Math.ceil(total / 60)));
    setCustomMinutes(String(displayMins));
    setInitialSeconds(total);
    setSecondsLeft(total);
    setLabel(command.label || 'នាឡិកាកំណត់ម៉ោង');
    setRunning(command.autoStart);
  }, [command]);

  // Report current remaining seconds for save-and-resume drafts
  useEffect(() => {
    onSecondsChangeRef.current?.(secondsLeft);
  }, [secondsLeft]);

  // Pause signal from exiting or submitting a session
  useEffect(() => {
    if (pauseSignal > 0) {
      setRunning(false);
    }
  }, [pauseSignal]);

  // Countdown tick — pure updater; side effects handled when secondsLeft reaches 0
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  // Fire completion callback safely outside state updater
  useEffect(() => {
    if (running && secondsLeft === 0) {
      setRunning(false);
      onPlaySoundRef.current('timeup');
      onNotifyRef.current('អស់ម៉ោងកំណត់ហើយ!', 'warning');
      onTimerCompleteRef.current();
    }
  }, [running, secondsLeft]);

  // Close docked dropdown popover on outside click or Escape
  useEffect(() => {
    if (!dockMenuOpen) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (dockedPopoverRef.current?.contains(target)) return;
      if (dockedTriggerRef.current?.contains(target)) return;
      setDockMenuOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDockMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [dockMenuOpen]);

  // Clamp dragged position within viewport when expanding/collapsing or resizing
  useEffect(() => {
    if (docked) return;
    const clampCurrentPosition = () => {
      const el = widgetRef.current;
      if (!el) return;
      setPosition((prev) => {
        if (!prev) return prev;
        const maxLeft = Math.max(8, window.innerWidth - el.offsetWidth - 8);
        const maxTop = Math.max(8, window.innerHeight - el.offsetHeight - 8);
        const nextLeft = Math.max(8, Math.min(maxLeft, prev.left));
        const nextTop = Math.max(8, Math.min(maxTop, prev.top));
        if (nextLeft === prev.left && nextTop === prev.top) return prev;
        return { left: nextLeft, top: nextTop };
      });
    };
    const rafId = window.requestAnimationFrame(clampCurrentPosition);
    window.addEventListener('resize', clampCurrentPosition);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', clampCurrentPosition);
    };
  }, [minimized, visible, docked]);

  useEffect(() => {
    const handlePointerMove = (clientX: number, clientY: number) => {
      if (!dragState.current.active || !widgetRef.current) return;
      const el = widgetRef.current;
      const dx = clientX - dragState.current.startX;
      const dy = clientY - dragState.current.startY;
      const nextLeft = Math.max(
        8,
        Math.min(
          window.innerWidth - el.offsetWidth - 8,
          dragState.current.initialLeft + dx
        )
      );
      const nextTop = Math.max(
        8,
        Math.min(
          window.innerHeight - el.offsetHeight - 8,
          dragState.current.initialTop + dy
        )
      );
      setPosition({ left: nextLeft, top: nextTop });

      // Detect dragging into the top header bar to offer seamless drag-to-dock
      const slotAvailable = Boolean(getVisibleTopNavSlot());
      const hoveringTopBar = slotAvailable && clientY <= 68;
      if (hoveringTopBar !== dockHoverRef.current) {
        dockHoverRef.current = hoveringTopBar;
        setDockHovering(hoveringTopBar);
      }
    };

    const onMouseMove = (e: MouseEvent) => handlePointerMove(e.clientX, e.clientY);
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches[0]) {
        handlePointerMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    };
    const onEnd = () => {
      if (dragState.current.active && dockHoverRef.current) {
        dragState.current.active = false;
        dockHoverRef.current = false;
        setDockHovering(false);
        setDocked(true);
        saveTimerDockedPreference(true);
        setDockMenuOpen(false);
        onPlaySoundRef.current('click');
        return;
      }
      dragState.current.active = false;
      if (dockHoverRef.current) {
        dockHoverRef.current = false;
        setDockHovering(false);
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onEnd);
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onEnd);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onEnd);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onEnd);
    };
  }, []);

  if (!visible) return null;

  const startDrag = (clientX: number, clientY: number) => {
    if (!widgetRef.current) return;
    const rect = widgetRef.current.getBoundingClientRect();
    dragState.current = {
      active: true,
      startX: clientX,
      startY: clientY,
      initialLeft: rect.left,
      initialTop: rect.top,
    };
    setPosition({ left: rect.left, top: rect.top });
  };

  const handleCustomMinutesChange = (rawVal: string) => {
    setCustomMinutes(rawVal);
    const mins = clampMinutes(rawVal, 15, 180);
    setRunning(false);
    setInitialSeconds(mins * 60);
    setSecondsLeft(mins * 60);
    setLabel('នាឡិកាកំណត់ម៉ោង');
  };

  const handleToggleRun = () => {
    onPlaySound('click');
    if (running) {
      setRunning(false);
    } else {
      if (secondsLeft <= 0) {
        setSecondsLeft(initialSeconds);
      }
      setRunning(true);
    }
  };

  const handleReset = () => {
    setRunning(false);
    setSecondsLeft(initialSeconds);
    onPlaySound('click');
  };

  const isUrgent = secondsLeft <= 60 && secondsLeft > 0;
  const defaultAnchorClass = 'top-[72px] right-3 sm:top-[74px] sm:right-5';

  // Docked inside the Top Bar via portal
  if (docked && slotEl) {
    return (
      <>
        {createPortal(
          <button
            ref={dockedTriggerRef}
            id="floating-timer"
            data-docked="true"
            type="button"
            onClick={() => setDockMenuOpen((prev) => !prev)}
            aria-expanded={dockMenuOpen}
            aria-label={label}
            title={`${label} — ចុចដើម្បីបញ្ជា ឬដកចេញអណ្តែត`}
            className={`h-8 px-2 rounded-xl border flex items-center gap-1 shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 whitespace-nowrap shrink-0 ${
              isUrgent
                ? 'bg-rose-50 border-rose-300 text-rose-600 dark:bg-rose-950/60 dark:border-rose-700 dark:text-rose-300 animate-pulse'
                : dockMenuOpen
                  ? 'bg-blue-50 border-blue-300 text-blue-700 dark:bg-blue-950/60 dark:border-blue-600 dark:text-blue-300'
                  : 'bg-slate-100 hover:bg-slate-200/80 border-slate-200 text-blue-600 dark:bg-slate-700 dark:hover:bg-slate-600 dark:border-slate-600 dark:text-blue-300'
            }`}
          >
            <span
              data-testid="float-timer-display"
              className="font-mono text-xs sm:text-sm font-bold tracking-tight tabular-nums leading-none"
            >
              {formatClock(secondsLeft)}
            </span>
            <ChevronDown
              className={`w-3 h-3 shrink-0 opacity-75 transition-transform ${
                dockMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>,
          slotEl
        )}

        {dockMenuOpen && (
          <div
            ref={dockedPopoverRef}
            data-testid="docked-timer-popover"
            role="dialog"
            aria-label={label}
            className="fixed top-[68px] left-2 sm:left-4 z-50 w-[196px] bg-white/95 dark:bg-slate-800/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl select-none overflow-hidden"
          >
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-slate-100/80 dark:bg-slate-700/80 border-b border-slate-200 dark:border-slate-600">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 truncate">
                {label}
              </span>
              <button
                type="button"
                onClick={() => setDockMenuOpen(false)}
                aria-label="បិទផ្ទាំងនាឡិកា"
                className="p-0.5 rounded-md text-slate-500 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="px-3 py-2.5 flex flex-col items-center gap-2">
              <div
                className={`text-2xl font-bold font-mono tracking-wider tabular-nums leading-tight ${
                  isUrgent
                    ? 'text-rose-600 dark:text-rose-400 animate-pulse'
                    : 'text-blue-600 dark:text-blue-400'
                }`}
              >
                {formatClock(secondsLeft)}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleToggleRun}
                  title="ចាប់ផ្តើម / ផ្អាក"
                  aria-label={running ? 'ផ្អាកនាឡិកា' : 'ចាប់ផ្តើមនាឡិកា'}
                  className="p-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 transition"
                >
                  {running ? (
                    <Pause className="w-3.5 h-3.5" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  title="កំណត់ឡើងវិញ"
                  aria-label="កំណត់នាឡិកាឡើងវិញ"
                  className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <div className="flex items-center bg-slate-100 dark:bg-slate-700 rounded-xl px-2 py-1">
                  <label htmlFor="timer-custom-mins" className="sr-only">
                    ចំនួននាទី
                  </label>
                  <input
                    id="timer-custom-mins"
                    type="number"
                    min={1}
                    max={180}
                    value={customMinutes}
                    onChange={(e) => handleCustomMinutesChange(e.target.value)}
                    className="w-9 bg-transparent text-center text-xs font-semibold tabular-nums focus:outline-none text-slate-800 dark:text-slate-100"
                  />
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    នាទី
                  </span>
                </div>
              </div>
              <button
                type="button"
                data-testid="float-timer-undock-btn"
                onClick={() => setDockedPersisted(false)}
                className="w-full py-1.5 px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 transition"
              >
                <ArrowDownToLine className="w-3.5 h-3.5 shrink-0" />
                <span className="whitespace-nowrap">ដាក់អណ្តែតវិញ</span>
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  if (minimized) {
    return (
      <aside
        ref={widgetRef}
        id="floating-timer"
        data-minimized="true"
        data-docked="false"
        aria-label={label}
        title={label}
        style={
          position
            ? { left: `${position.left}px`, top: `${position.top}px` }
            : undefined
        }
        className={`fixed z-40 flex items-center gap-0.5 pl-1.5 pr-1 py-1 bg-white/95 dark:bg-slate-800/95 backdrop-blur-md border rounded-xl shadow-md select-none transition-colors ${
          dockHovering
            ? 'border-blue-500 ring-2 ring-blue-400/50'
            : 'border-slate-200 dark:border-slate-700'
        } ${position ? '' : defaultAnchorClass}`}
      >
        <div
          id="timer-drag-handle"
          onMouseDown={(e) => startDrag(e.clientX, e.clientY)}
          onTouchStart={(e) => {
            if (e.touches[0]) startDrag(e.touches[0].clientX, e.touches[0].clientY);
          }}
          className="flex items-center gap-1 cursor-move pr-0.5"
        >
          <GripVertical className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span
            data-testid="float-timer-display"
            className={`font-mono text-xs sm:text-sm font-bold tracking-wide tabular-nums whitespace-nowrap leading-none ${
              isUrgent
                ? 'text-rose-600 dark:text-rose-400 animate-pulse'
                : 'text-blue-600 dark:text-blue-400'
            }`}
          >
            {formatClock(secondsLeft)}
          </span>
        </div>
        <button
          type="button"
          data-testid="float-timer-dock-btn"
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onClick={() => setDockedPersisted(true)}
          title="ដាក់លើរបាខាងលើ"
          aria-label="ដាក់លើរបាខាងលើ"
          className="p-1 rounded-lg text-slate-500 dark:text-slate-300 hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-slate-700 dark:hover:text-blue-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 transition-colors"
        >
          <ArrowUpToLine className="w-3 h-3" />
        </button>
        <button
          type="button"
          data-testid="float-timer-toggle-btn"
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onClick={() => setMinimized(false)}
          title="ពង្រីកនាឡិកា"
          aria-label="ពង្រីកនាឡិកា"
          className="p-1 rounded-lg text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 transition-colors"
        >
          <Maximize2 className="w-3 h-3" />
        </button>
      </aside>
    );
  }

  return (
    <aside
      ref={widgetRef}
      id="floating-timer"
      data-minimized="false"
      data-docked="false"
      aria-label="នាឡិកាកំណត់ម៉ោង"
      style={
        position
          ? { left: `${position.left}px`, top: `${position.top}px` }
          : undefined
      }
      className={`fixed z-40 bg-white/95 dark:bg-slate-800/95 backdrop-blur-md border rounded-2xl shadow-xl select-none transition-colors ${
        dockHovering
          ? 'border-blue-500 ring-2 ring-blue-400/50'
          : 'border-slate-200 dark:border-slate-700'
      } ${position ? '' : defaultAnchorClass}`}
    >
      {/* Drag Handle & Header */}
      <div
        id="timer-drag-handle"
        onMouseDown={(e) => startDrag(e.clientX, e.clientY)}
        onTouchStart={(e) => {
          if (e.touches[0]) startDrag(e.touches[0].clientX, e.touches[0].clientY);
        }}
        className="flex items-center justify-between gap-1.5 px-3 py-1.5 bg-slate-100/80 dark:bg-slate-700/80 rounded-t-2xl cursor-move border-b border-slate-200 dark:border-slate-600"
      >
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 min-w-0">
          <GripHorizontal className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="truncate max-w-[115px] whitespace-nowrap">{label}</span>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            data-testid="float-timer-dock-btn"
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onClick={() => setDockedPersisted(true)}
            title="ដាក់លើរបាខាងលើ"
            aria-label="ដាក់លើរបាខាងលើ"
            className="p-1 hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-slate-600 dark:hover:text-blue-300 rounded-lg text-slate-500 dark:text-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 transition-colors"
          >
            <ArrowUpToLine className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="float-timer-toggle-btn"
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onClick={() => setMinimized(true)}
            title="បង្រួមនាឡិកា"
            aria-label="បង្រួមនាឡិកា"
            className="p-1 hover:bg-slate-200 dark:hover:bg-slate-600 rounded-lg text-slate-500 dark:text-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 transition-colors"
          >
            <Minimize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Timer Body */}
      <div className="px-3 py-2.5 flex flex-col items-center">
        <div
          data-testid="float-timer-display"
          className={`text-2xl font-bold font-mono tracking-wider tabular-nums leading-tight ${
            isUrgent
              ? 'text-rose-600 dark:text-rose-400 animate-pulse'
              : 'text-blue-600 dark:text-blue-400'
          }`}
        >
          {formatClock(secondsLeft)}
        </div>

        <div className="flex items-center gap-1.5 mt-2">
          <button
            type="button"
            onClick={handleToggleRun}
            title="ចាប់ផ្តើម / ផ្អាក"
            aria-label={running ? 'ផ្អាកនាឡិកា' : 'ចាប់ផ្តើមនាឡិកា'}
            className="p-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 transition"
          >
            {running ? (
              <Pause className="w-3.5 h-3.5" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={handleReset}
            title="កំណត់ឡើងវិញ"
            aria-label="កំណត់នាឡិកាឡើងវិញ"
            className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <div className="flex items-center bg-slate-100 dark:bg-slate-700 rounded-xl px-2 py-1">
            <label htmlFor="timer-custom-mins" className="sr-only">
              ចំនួននាទី
            </label>
            <input
              id="timer-custom-mins"
              type="number"
              min={1}
              max={180}
              value={customMinutes}
              onChange={(e) => handleCustomMinutesChange(e.target.value)}
              className="w-9 bg-transparent text-center text-xs font-semibold tabular-nums focus:outline-none text-slate-800 dark:text-slate-100"
            />
            <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
              នាទី
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
};
