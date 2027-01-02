import React from 'react';
import { AlertTriangle, CheckCircle2, ShieldCheck } from 'lucide-react';
import type { DistractorImportResult } from '../utils/aiPromptTemplates';

interface AiImportPreviewListProps {
  preview: DistractorImportResult;
}

const KH_LABELS = ['ក', 'ខ', 'គ', 'ឃ'] as const;

export const AiImportPreviewList: React.FC<AiImportPreviewListProps> = ({
  preview,
}) => {
  return (
    <div
      data-testid="ai-import-preview"
      className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>ត្រៀមនាំចូល {preview.added.length} សំណួរពហុចម្លើយពេញលេញ</span>
        </span>
        {(preview.duplicateCount > 0 || preview.skippedCount > 0) && (
          <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
            {preview.duplicateCount > 0 ? `ជាន់គ្នា ${preview.duplicateCount}` : ''}
            {preview.duplicateCount > 0 && preview.skippedCount > 0 ? ' • ' : ''}
            {preview.skippedCount > 0 ? `រំលង ${preview.skippedCount}` : ''}
          </span>
        )}
      </div>

      {preview.warnings.length > 0 && (
        <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-[11px] text-amber-800 dark:text-amber-200 space-y-0.5">
          {preview.warnings.map((w, i) => (
            <div key={i} className="flex items-start gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}

      {preview.previews.length > 0 && (
        <div className="space-y-2 max-h-[290px] overflow-y-auto pr-0.5">
          {preview.previews.map((item, idx) => {
            const q = item.questionObj;
            return (
              <div
                key={`${q.id}_${idx}`}
                className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100 leading-snug">
                    {idx + 1}. {q.question}
                  </p>
                  {item.sourceMatched && (
                    <span
                      title="បានផ្គូផ្គងជាមួយសំណួរ និងចម្លើយដើមរបស់អ្នក"
                      className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-[10px] font-bold text-indigo-700 dark:text-indigo-300"
                    >
                      <ShieldCheck className="w-3 h-3 shrink-0" />
                      <span>ត្រូវដើម</span>
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {q.options.map((opt, optIdx) => {
                    const isCorrect = optIdx === q.correctIndex;
                    return (
                      <div
                        key={optIdx}
                        className={`px-2 py-1.5 rounded-lg text-[11px] border flex items-start gap-1.5 ${
                          isCorrect
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200 font-bold'
                            : 'bg-slate-50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <span className="shrink-0">{KH_LABELS[optIdx] || optIdx + 1}.</span>
                        <span className="min-w-0 break-words">{opt}</span>
                      </div>
                    );
                  })}
                </div>

                {q.explanation && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    ពន្យល់៖ {q.explanation}
                  </p>
                )}

                {item.warnings.length > 0 && (
                  <div className="text-[10px] text-amber-700 dark:text-amber-300 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    <span>{item.warnings.join(' • ')}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
