import React, { useState } from 'react';
import { Palette, Plus, SlidersHorizontal, X } from 'lucide-react';
import type { PaperBackgroundConfig } from '../types/exam';
import {
  PAPER_BACKGROUND_PRESETS,
  PAPER_GRADIENT_ANGLES,
  createPresetBackgroundConfig,
  getPaperBackgroundLabel,
  resolvePaperBackgroundCss,
  sanitizeHexColor,
} from '../utils/paperBackgrounds';

interface PaperBackgroundPickerProps {
  value: PaperBackgroundConfig;
  onChange: (next: PaperBackgroundConfig) => void;
  disabled?: boolean;
  compact?: boolean;
}

export const PaperBackgroundPicker: React.FC<PaperBackgroundPickerProps> = ({
  value,
  onChange,
  disabled = false,
  compact = false,
}) => {
  const [showCustomMixer, setShowCustomMixer] = useState(value.presetId === 'custom');

  const testPrefix = compact ? 'easy-touch-' : '';
  const activeColors =
    value.colors.length >= 2 ? value.colors : ['#ffe4e6', '#e0e7ff', '#ccfbf1'];

  const handleUpdateCustomColors = (nextColors: string[]) => {
    onChange({
      presetId: 'custom',
      colors: nextColors.map((c) => sanitizeHexColor(c, '#e0e7ff')),
      angleDeg: value.angleDeg || 135,
    });
  };

  const handleUpdateAngle = (angleDeg: number) => {
    onChange({
      presetId: value.presetId === 'default' ? 'custom' : value.presetId,
      colors: activeColors,
      angleDeg,
    });
  };

  return (
    <div
      data-testid={`${testPrefix}paper-bg-picker`}
      className={`${
        compact
          ? 'p-2 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 space-y-2'
          : 'p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-2'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Palette className="w-3.5 h-3.5 text-fuchsia-600 dark:text-fuchsia-400 shrink-0" />
          <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 truncate">
            ផ្ទៃក្រដាសចម្រុះ៖{' '}
            <span className="text-fuchsia-700 dark:text-fuchsia-300">
              {getPaperBackgroundLabel(value)}
            </span>
          </span>
        </div>

        <button
          type="button"
          data-testid={`${testPrefix}paper-bg-custom-toggle`}
          disabled={disabled}
          onClick={() => setShowCustomMixer((prev) => !prev)}
          aria-expanded={showCustomMixer}
          className={`px-2 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition whitespace-nowrap disabled:opacity-40 ${
            showCustomMixer || value.presetId === 'custom'
              ? 'bg-fuchsia-600 text-white shadow-xs'
              : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200'
          }`}
        >
          <SlidersHorizontal className="w-3 h-3 shrink-0" />
          <span>លាយពណ៌</span>
        </button>
      </div>

      {/* Gradient Preset Swatches */}
      <div className="flex flex-wrap items-center gap-1.5">
        {PAPER_BACKGROUND_PRESETS.map((preset) => {
          const isSelected = value.presetId === preset.id;
          const swatchBg =
            resolvePaperBackgroundCss({
              presetId: preset.id,
              colors: preset.colors,
              angleDeg: preset.angleDeg,
            }) || '#ffffff';

          return (
            <button
              key={preset.id}
              type="button"
              data-testid={`${testPrefix}paper-bg-preset-${preset.id}`}
              disabled={disabled}
              onClick={() => onChange(createPresetBackgroundConfig(preset.id))}
              title={preset.label}
              aria-label={`ពណ៌ផ្ទៃក្រដាស៖ ${preset.label}`}
              aria-pressed={isSelected}
              style={{ background: swatchBg }}
              className={`${
                compact ? 'w-7 h-7' : 'w-7 h-7 sm:w-8 sm:h-8'
              } rounded-xl border transition shrink-0 disabled:opacity-40 ${
                isSelected
                  ? 'ring-2 ring-fuchsia-600 ring-offset-1 dark:ring-offset-slate-800 border-white scale-105 shadow-sm'
                  : 'border-slate-300 dark:border-slate-600 hover:scale-105'
              }`}
            />
          );
        })}
      </div>

      {/* Custom Multi-Stop Gradient Mixer */}
      {showCustomMixer && (
        <div
          data-testid={`${testPrefix}paper-bg-custom-panel`}
          className="pt-2 border-t border-slate-200/80 dark:border-slate-700/80 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {activeColors.slice(0, 3).map((hex, idx) => (
                <label
                  key={idx}
                  className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-[10px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <span>ពណ៌ {idx + 1}</span>
                  <input
                    type="color"
                    data-testid={`${testPrefix}paper-bg-color-${idx}`}
                    disabled={disabled}
                    aria-label={`ជ្រើសពណ៌លាយទី ${idx + 1}`}
                    value={sanitizeHexColor(hex, '#e0e7ff')}
                    onChange={(e) => {
                      const next = [...activeColors.slice(0, 3)];
                      next[idx] = e.target.value;
                      handleUpdateCustomColors(next);
                    }}
                    className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                  />
                </label>
              ))}

              {activeColors.length < 3 ? (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => handleUpdateCustomColors([...activeColors, '#bbf7d0'])}
                  className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-[10px] font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-0.5 transition"
                >
                  <Plus className="w-3 h-3" />
                  <span>ពណ៌ទី ៣</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => handleUpdateCustomColors(activeColors.slice(0, 2))}
                  aria-label="ដកពណ៌ទី ៣"
                  className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 text-[10px] font-bold text-rose-600 dark:text-rose-300 inline-flex items-center gap-0.5 transition"
                >
                  <X className="w-3 h-3" />
                  <span>២ ពណ៌</span>
                </button>
              )}
            </div>

            {/* Gradient Angle Selector */}
            <div className="flex items-center gap-1">
              {PAPER_GRADIENT_ANGLES.map((ang) => {
                const active = value.angleDeg === ang.deg && value.presetId !== 'default';
                return (
                  <button
                    key={ang.deg}
                    type="button"
                    disabled={disabled}
                    onClick={() => handleUpdateAngle(ang.deg)}
                    aria-pressed={active}
                    className={`px-1.5 py-1 rounded-lg text-[10px] font-bold tabular-nums transition ${
                      active
                        ? 'bg-fuchsia-600 text-white'
                        : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {ang.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
