import React from 'react';
import {
  AlertCircle,
  AlarmClock,
  Calculator,
  CheckCircle2,
  Database,
  FileClock,
  LayoutDashboard,
  LogIn,
  LogOut,
  Moon,
  PenTool,
  ShieldCheck,
  Sun,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { TabId, UserProfile } from '../types/exam';
import { PWAInstallButton } from './PWAInstallButton';

interface TopNavProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  mistakeCount: number;
  pendingApprovalCount: number;
  darkMode: boolean;
  onToggleTheme: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  calcOpen: boolean;
  onToggleCalc: () => void;
  timerVisible: boolean;
  onToggleTimerVisible: () => void;
  onOpenTvReceiver?: () => void;
  authReady: boolean;
  userProfile: UserProfile | null;
  authLoading: boolean;
  onSignInGoogle: () => void;
  onSignOut: () => void;
}

const DESKTOP_NAV: {
  id: TabId;
  label: string;
  mobileLabel: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  {
    id: 'dashboard',
    label: 'ទំព័រដើម',
    mobileLabel: 'ទំព័រដើម',
    icon: LayoutDashboard,
  },
  {
    id: 'mcq',
    label: 'ពហុជ្រើសរើស',
    mobileLabel: 'ពហុជ្រើសរើស',
    icon: CheckCircle2,
  },
  {
    id: 'pen',
    label: 'សរសេរ & គូសវាស',
    mobileLabel: 'សរសេរ',
    icon: PenTool,
  },
  {
    id: 'exam',
    label: 'ប្រឡងកំណត់ម៉ោង',
    mobileLabel: 'ប្រឡង',
    icon: FileClock,
  },
  {
    id: 'mistakes',
    label: 'រំលឹកសំណួរខុស',
    mobileLabel: 'រំលឹក',
    icon: AlertCircle,
  },
  {
    id: 'bank',
    label: 'ឃ្លាំងសំណួរ & AI',
    mobileLabel: 'ឃ្លាំង',
    icon: Database,
  },
];

export const TopNav: React.FC<TopNavProps> = ({
  activeTab,
  onSelectTab,
  mistakeCount,
  pendingApprovalCount,
  darkMode,
  onToggleTheme,
  soundEnabled,
  onToggleSound,
  calcOpen,
  onToggleCalc,
  timerVisible,
  onToggleTimerVisible,
  onOpenTvReceiver,
  authReady,
  userProfile,
  authLoading,
  onSignInGoogle,
  onSignOut,
}) => {
  const isAdmin = userProfile?.role === 'admin';

  return (
    <>
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-800/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-700">
        <div className="w-full px-2.5 sm:px-4 h-16 flex items-center justify-between gap-3">
          {/* Brand */}
          <button
            type="button"
            onClick={() => onSelectTab('dashboard')}
            className="flex items-center gap-2.5 text-left shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 rounded-xl"
          >
            <img
              src="./icon.svg"
              alt=""
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl shadow-md shrink-0"
            />
            <div className="hidden sm:block">
              <h1 className="font-bold text-base leading-tight whitespace-nowrap bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-400 dark:to-indigo-400 bg-clip-text text-transparent">
                ត្រៀមប្រឡង Pro
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                ប្រព័ន្ធហ្វឹកហាត់ និងវាស់ស្ទង់សមត្ថភាព
              </p>
            </div>
          </button>

          {/* Desktop / Tablet Landscape Navigation — full space without right utilities */}
          <nav
            aria-label="ម៉ឺនុយចម្បង"
            className="hidden lg:flex items-center gap-1 bg-slate-100 dark:bg-slate-900/60 p-1 rounded-2xl border border-slate-200/60 dark:border-slate-700/60 min-w-0 overflow-x-auto"
          >
            {DESKTOP_NAV.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`px-2.5 xl:px-3.5 py-2 rounded-xl text-xs xl:text-sm font-medium flex items-center gap-1.5 transition relative whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                  {item.id === 'mistakes' && mistakeCount > 0 && (
                    <span
                      data-testid="nav-mistake-badge"
                      className="bg-rose-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full leading-none tabular-nums"
                    >
                      {mistakeCount}
                    </span>
                  )}
                  {item.id === 'bank' && isAdmin && pendingApprovalCount > 0 && (
                    <span
                      data-testid="nav-pending-badge"
                      className="bg-amber-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full leading-none tabular-nums"
                    >
                      {pendingApprovalCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Mobile / Small Tablet Top-Right Controls (< lg only, where nav is at bottom) */}
          <div className="flex lg:hidden items-center gap-1 sm:gap-1.5 shrink-0">
            <PWAInstallButton />
            {onOpenTvReceiver && (
              <button
                type="button"
                onClick={onOpenTvReceiver}
                data-testid="topnav-tv-btn-mobile"
                title="ទទួលស្លាយលើ Smart TV / LCD"
                aria-label="ទទួលស្លាយលើ Smart TV"
                className="p-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-900/40 dark:hover:bg-indigo-900/60 text-indigo-600 dark:text-indigo-300 transition"
              >
                <Tv className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            )}
            <button
              type="button"
              onClick={onToggleCalc}
              aria-pressed={calcOpen}
              title="ម៉ាស៊ីនគិតលេខ"
              aria-label="ម៉ាស៊ីនគិតលេខ"
              className={`p-2 rounded-xl transition ${
                calcOpen
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200'
              }`}
            >
              <Calculator className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
            <button
              type="button"
              onClick={onToggleTimerVisible}
              aria-pressed={timerVisible}
              title="បិទ/បើកនាឡិកាកំណត់ម៉ោង"
              aria-label="បិទ ឬបើកនាឡិកាកំណត់ម៉ោង"
              className={`p-2 rounded-xl transition ${
                timerVisible
                  ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200'
              }`}
            >
              <AlarmClock className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
            <button
              type="button"
              onClick={onToggleSound}
              aria-pressed={soundEnabled}
              title="បិទ/បើកសំឡេង"
              aria-label={soundEnabled ? 'បិទសំឡេង' : 'បើកសំឡេង'}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 transition"
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" />
              ) : (
                <VolumeX className="w-4 h-4 sm:w-5 sm:h-5 text-slate-400" />
              )}
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              title="ប្តូរពន្លឺ/ងងឹត"
              aria-label={darkMode ? 'ប្តូរទៅផ្ទៃភ្លឺ' : 'ប្តូរទៅផ្ទៃងងឹត'}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 transition"
            >
              {darkMode ? (
                <Sun className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 sm:w-5 sm:h-5" />
              )}
            </button>

            {authReady && (
              userProfile ? (
                <div className="flex items-center gap-1 pl-1 pr-1 py-1 rounded-xl bg-slate-100 dark:bg-slate-700/70 border border-slate-200 dark:border-slate-600">
                  {userProfile.photoURL ? (
                    <img
                      src={userProfile.photoURL}
                      alt={userProfile.displayName}
                      referrerPolicy="no-referrer"
                      className="w-7 h-7 rounded-lg object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-lg bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                      {userProfile.displayName.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={onSignOut}
                    title="ចាកចេញពីគណនី"
                    aria-label="ចាកចេញពីគណនី"
                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-white dark:hover:bg-slate-600 transition"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={onSignInGoogle}
                  className="px-2.5 sm:px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition whitespace-nowrap"
                >
                  <LogIn className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline">ចូល Google</span>
                  <span className="sm:hidden">ចូល</span>
                </button>
              )
            )}
          </div>
        </div>
      </header>

      {/* Left Vertical Utility Rail beneath Logo (Tablet Landscape & Desktop >= lg) */}
      <aside
        aria-label="ឧបករណ៍រហ័ស"
        data-testid="left-utility-rail"
        className="hidden lg:flex fixed left-0 top-16 bottom-0 w-14 z-20 flex-col items-center justify-between py-3 px-1.5 bg-white/95 dark:bg-slate-800/95 backdrop-blur-md border-r border-slate-200 dark:border-slate-700 overflow-y-auto"
      >
        <div className="flex flex-col items-center gap-2 w-full">
          <PWAInstallButton compact />
          {onOpenTvReceiver && (
            <button
              type="button"
              onClick={onOpenTvReceiver}
              data-testid="topnav-tv-btn"
              title="ទទួលស្លាយលើ Smart TV / LCD"
              aria-label="ទទួលស្លាយលើ Smart TV"
              className="w-10 h-10 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-900/40 dark:hover:bg-indigo-900/60 text-indigo-600 dark:text-indigo-300 flex items-center justify-center transition"
            >
              <Tv className="w-5 h-5" />
            </button>
          )}
          <button
            type="button"
            onClick={onToggleCalc}
            aria-pressed={calcOpen}
            title="ម៉ាស៊ីនគិតលេខ"
            aria-label="ម៉ាស៊ីនគិតលេខ"
            className={`w-10 h-10 rounded-xl flex items-center justify-center transition ${
              calcOpen
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200'
            }`}
          >
            <Calculator className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onToggleTimerVisible}
            aria-pressed={timerVisible}
            title="បិទ/បើកនាឡិកាកំណត់ម៉ោង"
            aria-label="បិទ ឬបើកនាឡិកាកំណត់ម៉ោង"
            className={`w-10 h-10 rounded-xl flex items-center justify-center transition ${
              timerVisible
                ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200'
            }`}
          >
            <AlarmClock className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
            title={soundEnabled ? 'បិទសំឡេង' : 'បើកសំឡេង'}
            aria-label={soundEnabled ? 'បិទសំឡេង' : 'បើកសំឡេង'}
            className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 flex items-center justify-center transition"
          >
            {soundEnabled ? (
              <Volume2 className="w-5 h-5" />
            ) : (
              <VolumeX className="w-5 h-5 text-slate-400" />
            )}
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            title={darkMode ? 'ប្តូរទៅផ្ទៃភ្លឺ' : 'ប្តូរទៅផ្ទៃងងឹត'}
            aria-label={darkMode ? 'ប្តូរទៅផ្ទៃភ្លឺ' : 'ប្តូរទៅផ្ទៃងងឹត'}
            className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 flex items-center justify-center transition"
          >
            {darkMode ? (
              <Sun className="w-5 h-5 text-amber-400" />
            ) : (
              <Moon className="w-5 h-5" />
            )}
          </button>
        </div>

        {/* Account Section at Bottom of Left Vertical Rail */}
        {authReady && (
          <div className="flex flex-col items-center gap-2 pt-3 border-t border-slate-200/80 dark:border-slate-700/80 w-full">
            {userProfile ? (
              <>
                <div
                  title={`${userProfile.displayName}${
                    userProfile.role === 'admin'
                      ? ' (Admin)'
                      : userProfile.accessStatus === 'approved'
                        ? ' (បានអនុម័ត)'
                        : userProfile.accessStatus === 'pending'
                          ? ' (រង់ចាំអនុម័ត)'
                          : ' (សិស្ស)'
                  }`}
                  className="relative"
                >
                  {userProfile.photoURL ? (
                    <img
                      src={userProfile.photoURL}
                      alt={userProfile.displayName}
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 rounded-xl object-cover ring-1 ring-slate-200 dark:ring-slate-600"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-xl bg-blue-600 text-white text-xs font-bold flex items-center justify-center">
                      {userProfile.displayName.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  {userProfile.role === 'admin' && (
                    <span
                      aria-hidden="true"
                      className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-white dark:bg-slate-800 flex items-center justify-center shadow-xs"
                    >
                      <ShieldCheck className="w-3 h-3 text-emerald-500" />
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  title="ចាកចេញពីគណនី"
                  aria-label="ចាកចេញពីគណនី"
                  className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-rose-50 dark:bg-slate-700 dark:hover:bg-rose-950/50 text-slate-600 hover:text-rose-600 dark:text-slate-300 dark:hover:text-rose-400 flex items-center justify-center transition"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={authLoading}
                onClick={onSignInGoogle}
                title="ចូលគណនី Google"
                aria-label="ចូល Google"
                className="w-10 h-10 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white flex items-center justify-center shadow-sm transition"
              >
                <LogIn className="w-5 h-5" />
              </button>
            )}
          </div>
        )}
      </aside>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="ម៉ឺនុយទូរស័ព្ទ"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-800/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-700 flex justify-around py-1 px-1"
      >
        {DESKTOP_NAV.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`flex-1 min-w-0 flex flex-col items-center px-0.5 py-1.5 rounded-xl text-[11px] font-medium relative transition ${
                isActive
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5 mb-0.5" />
              <span>{item.mobileLabel}</span>
              {item.id === 'mistakes' && mistakeCount > 0 && (
                <span className="absolute top-1 right-2 w-2 h-2 bg-rose-500 rounded-full" />
              )}
              {item.id === 'bank' && isAdmin && pendingApprovalCount > 0 && (
                <span className="absolute top-1 right-2 w-2 h-2 bg-amber-500 rounded-full" />
              )}
            </button>
          );
        })}
      </nav>
    </>
  );
};
