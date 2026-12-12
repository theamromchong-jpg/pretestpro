import React from 'react';
import { BookmarkCheck, Play, Trash2, AlertCircle } from 'lucide-react';
import type { SessionMode } from '../types/exam';

interface ExitSessionModalProps {
  open: boolean;
  mode: SessionMode | null;
  onSaveAndExit: () => void;
  onDiscardAndExit: () => void;
  onCancel: () => void;
}

export const ExitSessionModal: React.FC<ExitSessionModalProps> = ({
  open,
  mode,
  onSaveAndExit,
  onDiscardAndExit,
  onCancel,
}) => {
  if (!open || !mode) return null;

  const isExam = mode === 'exam';
  const isGeneralPen = mode === 'pen_general';
  const titleText = isExam
    ? 'តើអ្នកចង់ចាកចេញពីការប្រឡងមែនទេ?'
    : isGeneralPen
      ? 'តើអ្នកចង់ចាកចេញពីក្តារការងារទូទៅមែនទេ?'
      : 'តើអ្នកចង់ចាកចេញពីការរៀនមែនទេ?';
  const descText = isGeneralPen
    ? 'អ្នកអាចរក្សាទុកឯកសារ និងគំនូសបច្ចុប្បន្នដើម្បីបន្តនៅពេលក្រោយ ឬចាកចេញដោយមិនរក្សាទុក។'
    : 'អ្នកអាចរក្សាទុកដំណើរការបច្ចុប្បន្នដើម្បីបន្តនៅពេលក្រោយ ឬចាកចេញដោយមិនរក្សាទុក។ នាឡិកាកំណត់ម៉ោងនឹងឈប់ដើរ និងលាក់ទុក។';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="exit-session-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl max-w-md w-full p-6 space-y-5">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h3
              id="exit-session-modal-title"
              className="font-bold text-lg text-slate-900 dark:text-slate-100 leading-snug"
            >
              {titleText}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {descText}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onSaveAndExit}
            className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-sm transition flex items-center justify-center gap-2"
          >
            <BookmarkCheck className="w-4 h-4 shrink-0" />
            <span>រក្សាទុកបន្តពេលក្រោយ</span>
          </button>

          <button
            type="button"
            onClick={onDiscardAndExit}
            className="w-full py-3 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 font-bold text-sm transition flex items-center justify-center gap-2"
          >
            <Trash2 className="w-4 h-4 shrink-0" />
            <span>មិនរក្សាទុក</span>
          </button>

          <button
            type="button"
            onClick={onCancel}
            className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 font-bold text-sm transition flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4 shrink-0" />
            <span>បន្តធ្វើទៀត</span>
          </button>
        </div>
      </div>
    </div>
  );
};
