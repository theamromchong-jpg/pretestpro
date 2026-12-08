import React, { useMemo, useState } from 'react';
import { GRADE_LEVEL_PRESETS } from '../utils/examLogic';

interface GradeLevelFieldProps {
  id: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  existingGrades?: string[];
  placeholder?: string;
  selectClassName?: string;
  inputClassName?: string;
}

const CUSTOM_OPTION = '__custom__';

export const GradeLevelField: React.FC<GradeLevelFieldProps> = ({
  id,
  label = 'កម្រិតថ្នាក់',
  value,
  onChange,
  existingGrades = [],
  placeholder = 'វាយកម្រិតថ្នាក់ផ្សេងទៀត (ឧ. ថ្នាក់ទី ៦)...',
  selectClassName = 'w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none',
  inputClassName = 'mt-2 w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-blue-400 dark:border-blue-500 text-sm outline-none',
}) => {
  const [forceCustom, setForceCustom] = useState(false);

  const options = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const preset of GRADE_LEVEL_PRESETS) {
      seen.add(preset);
      list.push(preset);
    }
    for (const g of existingGrades) {
      const trimmed = g.trim();
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
        list.push(trimmed);
      }
    }
    return list;
  }, [existingGrades]);

  const trimmedValue = value.trim();
  const isKnownOption = trimmedValue === '' || options.includes(trimmedValue);
  const showCustomInput = forceCustom || !isKnownOption;
  const selectValue = showCustomInput ? CUSTOM_OPTION : trimmedValue;

  return (
    <div>
      {label && (
        <label htmlFor={id} className="block text-xs font-semibold mb-1">
          {label}
        </label>
      )}
      <select
        id={id}
        value={selectValue}
        onChange={(e) => {
          const next = e.target.value;
          if (next === CUSTOM_OPTION) {
            setForceCustom(true);
            if (options.includes(trimmedValue)) {
              onChange('');
            }
          } else {
            setForceCustom(false);
            onChange(next);
          }
        }}
        className={selectClassName}
      >
        <option value="">-- មិនទាន់កំណត់កម្រិតថ្នាក់ --</option>
        {options.map((grade) => (
          <option key={grade} value={grade}>
            {grade}
          </option>
        ))}
        <option value={CUSTOM_OPTION}>+ បញ្ចូលកម្រិតថ្នាក់ផ្សេង...</option>
      </select>

      {showCustomInput && (
        <input
          type="text"
          maxLength={80}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label="បញ្ចូលកម្រិតថ្នាក់ផ្ទាល់ខ្លួន"
          placeholder={placeholder}
          className={inputClassName}
        />
      )}
    </div>
  );
};
