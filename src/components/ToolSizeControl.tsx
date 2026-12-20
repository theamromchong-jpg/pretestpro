import React from 'react';
import { Minus, Plus } from 'lucide-react';
import {
  TOOL_SIZE_META,
  clampToolSize,
  type ToolSizeKey,
} from '../utils/lassoSelect';

interface ToolSizeControlProps {
  sizeKey: ToolSizeKey;
  value: number;
  onChange: (nextSize: number) => void;
  compact?: boolean;
  testId?: string;
}

export const ToolSizeControl: React.FC<ToolSizeControlProps> = ({
  sizeKey,
  value,
  onChange,
  compact = false,
  testId = 'tool-size-control',
}) => {
  const meta = TOOL_SIZE_META[sizeKey];
  const clamped = clampToolSize(sizeKey, value);
  const stepAmount = meta.max >= 80 ? 2 : 1;

  const commit = (next: number) => {
    onChange(clampToolSize(sizeKey, next));
  };

  return (
    <div
      data-testid={testId}
      className={`flex items-center gap-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 ${
        compact ? 'px-1.5 py-1' : 'px-2 py-1'
      }`}
    >
      {!compact && (
        <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
          {meta.label}
        </span>
      )}

      <button
        type="button"
        data-testid={`${testId}-dec`}
        onClick={() => commit(clamped - stepAmount)}
        disabled={clamped <= meta.min}
        aria-label={`បង្រួម${meta.label}`}
        title={`បង្រួម${meta.label}`}
        className="w-6 h-6 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-40 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 transition"
      >
        <Minus className="w-3 h-3" />
      </button>

      <input
        type="range"
        data-testid={`${testId}-slider`}
        min={meta.min}
        max={meta.max}
        step={meta.step}
        value={clamped}
        aria-label={meta.label}
        onChange={(e) => commit(parseInt(e.target.value, 10))}
        className={`${
          compact ? 'w-16 sm:w-20' : 'w-20 sm:w-28'
        } h-1.5 accent-blue-600 cursor-pointer shrink-0`}
      />

      <button
        type="button"
        data-testid={`${testId}-inc`}
        onClick={() => commit(clamped + stepAmount)}
        disabled={clamped >= meta.max}
        aria-label={`ពង្រីក${meta.label}`}
        title={`ពង្រីក${meta.label}`}
        className="w-6 h-6 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-40 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 transition"
      >
        <Plus className="w-3 h-3" />
      </button>

      <div className="flex items-center gap-0.5 shrink-0">
        <input
          type="number"
          data-testid={`${testId}-input`}
          min={meta.min}
          max={meta.max}
          value={clamped}
          aria-label={`តម្លៃ${meta.label} (px)`}
          onChange={(e) => {
            const parsed = parseInt(e.target.value, 10);
            if (Number.isFinite(parsed)) {
              commit(parsed);
            }
          }}
          className="w-10 px-1 py-0.5 rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-center tabular-nums outline-none focus:border-blue-500"
        />
        <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
          px
        </span>
      </div>
    </div>
  );
};
