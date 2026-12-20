import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        title="ដំឡើងកម្មវិធីលើអេក្រង់ដើម"
        aria-label="ដំឡើងកម្មវិធី"
        className={`rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition whitespace-nowrap ${
          compact ? 'w-10 h-10 p-0' : 'p-2 2xl:px-2.5'
        }`}
      >
        <Download className="w-4 h-4 sm:w-5 sm:h-5 2xl:w-4 2xl:h-4 shrink-0" />
        {!compact && <span className="hidden 2xl:inline">ដំឡើង</span>}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="បង្កើត Shortcut លើ iPhone / iPad"
          aria-label="ដំឡើងកម្មវិធីលើ iOS"
          className={`rounded-xl border border-indigo-200 dark:border-indigo-700 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
            compact ? 'w-10 h-10 p-0' : 'p-2 2xl:px-2.5'
          }`}
        >
          <Download className="w-4 h-4 sm:w-5 sm:h-5 2xl:w-4 2xl:h-4 shrink-0" />
          {!compact && <span className="hidden 2xl:inline">ដំឡើង</span>}
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          >
            <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-5 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src="./pwa-192x192.png"
                    alt="ត្រៀមប្រឡង Pro"
                    className="w-12 h-12 rounded-xl shadow-md shrink-0"
                  />
                  <div>
                    <h3
                      id="ios-install-title"
                      className="text-base font-bold text-slate-900 dark:text-white"
                    >
                      ដំឡើងកម្មវិធីលើ iPhone / iPad
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      ត្រៀមប្រឡងឆ្លាតវៃ
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="បិទ"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 dark:hover:text-slate-200 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <ol className="mt-4 space-y-2.5 text-sm text-slate-700 dark:text-slate-200">
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    ចុចប៊ូតុង <strong className="inline-flex items-center gap-1"><Share className="w-3.5 h-3.5 inline" /> Share</strong> នៅលើរបារខាងក្រោមរបស់ Safari។
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    អូសចុះក្រោម រួចចុច <strong>Add to Home Screen</strong> ដើម្បីបង្ហាញរូបតំណាងកម្មវិធីលើអេក្រង់ដើម។
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 py-2.5 text-sm font-bold text-white transition"
              >
                យល់ព្រម
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
