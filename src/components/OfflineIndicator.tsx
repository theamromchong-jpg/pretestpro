import React from 'react';
import { AlertCircle, CheckCircle2, CloudUpload, RefreshCw, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import type { SyncStatusMode } from '../utils/offlineSync';

interface OfflineIndicatorProps {
  syncStatus?: SyncStatusMode | 'idle';
  pendingCount?: number;
  isSignedIn?: boolean;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({
  syncStatus = 'idle',
  pendingCount = 0,
  isSignedIn = false,
}) => {
  const isOnline = useOnlineStatus();

  if (!isOnline || syncStatus === 'offline') {
    const pendingSuffix =
      isSignedIn && pendingCount > 0 ? ` • រង់ចាំផ្ទេរ (${pendingCount})` : '';
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="offline-indicator"
        className="fixed bottom-20 lg:bottom-4 left-3 lg:left-18 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3 py-2 text-xs font-semibold text-white shadow-lg"
      >
        <WifiOff className="w-3.5 h-3.5 shrink-0" />
        <span>ក្រៅបណ្តាញ • រក្សាទុកក្នុងឧបករណ៍{pendingSuffix}</span>
      </div>
    );
  }

  if (syncStatus === 'syncing') {
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="offline-indicator"
        className="fixed bottom-20 lg:bottom-4 left-3 lg:left-18 z-50 flex items-center gap-2 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white shadow-lg"
      >
        <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin" />
        <span>កំពុងធ្វើសមកាលកម្មចូលគណនី...</span>
      </div>
    );
  }

  if (syncStatus === 'synced') {
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="offline-indicator"
        className="fixed bottom-20 lg:bottom-4 left-3 lg:left-18 z-50 flex items-center gap-2 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-lg"
      >
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>បានផ្ទេរទិន្នន័យចូលគណនីរួចរាល់!</span>
      </div>
    );
  }

  if (syncStatus === 'error') {
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="offline-indicator"
        className="fixed bottom-20 lg:bottom-4 left-3 lg:left-18 z-50 flex items-center gap-2 rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white shadow-lg"
      >
        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
        <span>សមកាលកម្មមិនទាន់បាន • ទិន្នន័យរក្សាទុកលើឧបករណ៍</span>
      </div>
    );
  }

  if (isSignedIn && pendingCount > 0) {
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="offline-indicator"
        className="fixed bottom-20 lg:bottom-4 left-3 lg:left-18 z-50 flex items-center gap-2 rounded-xl bg-slate-800 px-3 py-2 text-xs font-semibold text-white shadow-lg"
      >
        <CloudUpload className="w-3.5 h-3.5 shrink-0" />
        <span>រង់ចាំសមកាលកម្ម ({pendingCount})</span>
      </div>
    );
  }

  return null;
};

