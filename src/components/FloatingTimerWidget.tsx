import React, { useEffect, useRef, useState } from 'react';
import {
  GripHorizontal,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import type { TimerCommand } from '../types/exam';
import { clampMinutes, formatClock } from '../utils/examLogic';
import type { SoundEffect } from '../utils/sound';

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
  const [minimized, setMinimized] = useState(false);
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

  const dragState = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    initialLeft: number;
    initialTop: number;
  }>({ active: false, startX: 0, startY: 0, initialLeft: 0, initialTop: 0 });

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
    };

    const onMouseMove = (e: MouseEvent) => handlePointerMove(e.clientX, e.clientY);
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches[0]) {
        handlePointerMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    };
    const onEnd = () => {
      dragState.current.active = false;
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

  return (
    <aside
      ref={widgetRef}
      id="floating-timer"
      aria-label="នាឡិកាកំណត់ម៉ោង"
      style={
        position
          ? { left: `${position.left}px`, top: `${position.top}px` }
          : undefined
      }
      className={`fixed z-40 bg-white/95 dark:bg-slate-800/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl select-none transition-shadow ${
        position ? '' : 'bottom-20 right-4 sm:bottom-6 sm:right-6'
      }`}
    >
      {/* Drag Handle & Header */}
      <div
        id="timer-drag-handle"
        onMouseDown={(e) => startDrag(e.clientX, e.clientY)}
        onTouchStart={(e) => {
          if (e.touches[0]) startDrag(e.touches[0].clientX, e.touches[0].clientY);
        }}
        className="flex items-center justify-between gap-2 px-3.5 py-2 bg-slate-100/80 dark:bg-slate-700/80 rounded-t-2xl cursor-move border-b border-slate-200 dark:border-slate-600"
      >
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <GripHorizontal className="w-4 h-4 text-slate-400 shrink-0" />
          <span className="truncate max-w-[140px]">{label}</span>
        </div>
        <button
          type="button"
          onMouseDown={(e) => e.stopPropagation()}
          onClick={() => setMinimized((prev) => !prev)}
          title="បង្រួម/ពង្រីក"
          aria-label={minimized ? 'ពង្រីកនាឡិកា' : 'បង្រួមនាឡិកា'}
          className="p-1 hover:bg-slate-200 dark:hover:bg-slate-600 rounded-lg text-slate-500 dark:text-slate-300"
        >
          {minimized ? (
            <Maximize2 className="w-3.5 h-3.5" />
          ) : (
            <Minimize2 className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Timer Body */}
      <div className="p-3.5 flex flex-col items-center">
        <div
          data-testid="float-timer-display"
          className={`text-3xl font-bold font-mono tracking-wider my-1 tabular-nums ${
            isUrgent
              ? 'text-rose-600 dark:text-rose-400 animate-pulse'
              : 'text-blue-600 dark:text-blue-400'
          }`}
        >
          {formatClock(secondsLeft)}
        </div>

        {!minimized && (
          <div className="flex items-center gap-2 mt-2">
            <button
              type="button"
              onClick={handleToggleRun}
              title="ចាប់ផ្តើម / ផ្អាក"
              aria-label={running ? 'ផ្អាកនាឡិកា' : 'ចាប់ផ្តើមនាឡិកា'}
              className="p-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition"
            >
              {running ? (
                <Pause className="w-4 h-4" />
              ) : (
                <Play className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={handleReset}
              title="កំណត់ឡើងវិញ"
              aria-label="កំណត់នាឡិកាឡើងវិញ"
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 transition"
            >
              <RotateCcw className="w-4 h-4" />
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
                className="w-10 bg-transparent text-center text-sm font-semibold focus:outline-none text-slate-800 dark:text-slate-100"
              />
              <span className="text-xs text-slate-500 dark:text-slate-400">នាទី</span>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
