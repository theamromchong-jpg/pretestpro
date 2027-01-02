import React, { useEffect, useRef, useState } from 'react';
import { Award, Download, FileText, Image as ImageIcon, Loader2, X } from 'lucide-react';
import type { ToastKind } from '../types/exam';
import {
  COMPETITION_TRACKS,
  getAwardToneClasses,
  type CompetitionAwardRecord,
} from '../utils/competitionEngine';
import {
  downloadCertificatePdf,
  downloadCertificatePng,
  renderCertificateToCanvas,
} from '../utils/certificateExporter';

interface CertificateModalProps {
  award: CompetitionAwardRecord | null;
  onClose: () => void;
  onNotify: (message: string, kind: ToastKind) => void;
}

export const CertificateModal: React.FC<CertificateModalProps> = ({
  award,
  onClose,
  onNotify,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [recipientName, setRecipientName] = useState('');
  const [busyFormat, setBusyFormat] = useState<'png' | 'pdf' | null>(null);

  useEffect(() => {
    if (!award) return;
    setRecipientName(award.recipientName || 'អ្នកសិក្សាឆ្នើម');
  }, [award]);

  useEffect(() => {
    if (!award) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [award, onClose]);

  useEffect(() => {
    if (!award || !canvasRef.current) return;
    let cancelled = false;
    const draw = async () => {
      if (typeof document !== 'undefined' && document.fonts?.ready) {
        await document.fonts.ready;
      }
      if (cancelled || !canvasRef.current) return;
      renderCertificateToCanvas(
        canvasRef.current,
        award,
        recipientName.trim() || award.recipientName
      );
    };
    void draw();
    return () => {
      cancelled = true;
    };
  }, [award, recipientName]);

  if (!award) return null;

  const tone = getAwardToneClasses(award.awardTier);
  const trackMeta = COMPETITION_TRACKS[award.track];

  const handleDownload = async (format: 'png' | 'pdf') => {
    const cleanName = recipientName.trim() || award.recipientName;
    setBusyFormat(format);
    try {
      if (format === 'png') {
        await downloadCertificatePng(award, cleanName);
        onNotify('បានទាញយករូបភាពបណ្ណសរសើរ (PNG) រួចរាល់!', 'success');
      } else {
        await downloadCertificatePdf(award, cleanName);
        onNotify('បានទាញយកបណ្ណសរសើរជា PDF (A4) រួចរាល់!', 'success');
      }
    } catch {
      onNotify('មិនអាចទាញយកបណ្ណសរសើរបានទេ។ សូមសាកល្បងម្តងទៀត។', 'error');
    } finally {
      setBusyFormat(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="certificate-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 select-text touch-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl w-full max-w-4xl max-h-[92vh] overflow-y-auto p-4 sm:p-6 space-y-4"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-700 pb-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Award className={`w-5 h-5 shrink-0 ${tone.text}`} />
              <h3 id="certificate-modal-title" className="font-bold text-base sm:text-lg truncate">
                បណ្ណសរសើរ និងវិញ្ញាបនបត្រ
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {award.awardLabel} · {trackMeta.shortTitle} · {award.overallPercentage}% · លេខកូដ {award.certificateCode}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="បិទផ្ទាំងបណ្ណសរសើរ"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Live Canvas Preview */}
        <div className="w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 shadow-inner">
          <canvas
            ref={canvasRef}
            className="block w-full h-auto"
            aria-label="រូបភាពគំរូបណ្ណសរសើរ"
          />
        </div>

        {/* Name Override & Download Actions */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-1">
          <div className="flex-1 min-w-0">
            <label
              htmlFor="certificate-recipient-name"
              className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1"
            >
              ឈ្មោះបង្ហាញលើបណ្ណសរសើរ
            </label>
            <input
              id="certificate-recipient-name"
              type="text"
              maxLength={120}
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder="បញ្ចូលឈ្មោះរបស់អ្នក"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={busyFormat !== null}
              onClick={() => void handleDownload('png')}
              className="min-h-[44px] flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-900 dark:text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition disabled:opacity-60"
            >
              {busyFormat === 'png' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ImageIcon className="w-4 h-4" />
              )}
              <span>ទាញយករូបភាព (PNG)</span>
            </button>
            <button
              type="button"
              disabled={busyFormat !== null}
              onClick={() => void handleDownload('pdf')}
              className="min-h-[44px] flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm transition disabled:opacity-60"
            >
              {busyFormat === 'pdf' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileText className="w-4 h-4" />
              )}
              <Download className="w-4 h-4 hidden sm:inline" />
              <span>ទាញយក PDF (A4)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
