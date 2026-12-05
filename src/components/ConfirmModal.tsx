import React from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import type { ConfirmDialogState } from '../types/exam';

interface ConfirmModalProps {
  dialog: ConfirmDialogState;
  onClose: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({ dialog, onClose }) => {
  if (!dialog.open) return null;

  const isDanger = dialog.tone === 'danger';
  const showCancel = dialog.showCancel !== false;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-700 transform transition-all">
        <div className="flex items-center gap-3 mb-4">
          <div
            className={`p-2.5 rounded-xl shrink-0 ${
              isDanger
                ? 'bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-400'
                : 'bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-400'
            }`}
          >
            {isDanger ? (
              <AlertTriangle className="w-6 h-6" />
            ) : (
              <Info className="w-6 h-6" />
            )}
          </div>
          <h3
            id="confirm-modal-title"
            className="text-lg font-bold text-slate-900 dark:text-white"
          >
            {dialog.title}
          </h3>
        </div>

        <p className="text-slate-600 dark:text-slate-300 text-sm leading-relaxed mb-6">
          {dialog.description}
        </p>

        <div className="flex justify-end gap-3">
          {showCancel && (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 transition"
            >
              បោះបង់
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const fn = dialog.onConfirm;
              onClose();
              fn?.();
            }}
            className={`px-4 py-2 rounded-xl text-sm font-medium text-white shadow-sm transition ${
              isDanger
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {dialog.confirmLabel || 'យល់ព្រម'}
          </button>
        </div>
      </div>
    </div>
  );
};
