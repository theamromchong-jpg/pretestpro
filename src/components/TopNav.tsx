import React from 'react';
import {
  AlertCircle,
  AlarmClock,
  Calculator,
  CheckCircle2,
  Database,
  FileClock,
  GraduationCap,
  LayoutDashboard,
  Moon,
  PenTool,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { TabId } from '../types/exam';

interface TopNavProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  mistakeCount: number;
  darkMode: boolean;
  onToggleTheme: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  calcOpen: boolean;
  onToggleCalc: () => void;
  timerVisible: boolean;
  onToggleTimerVisible: () => void;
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
  darkMode,
  onToggleTheme,
  soundEnabled,
  onToggleSound,
  calcOpen,
  onToggleCalc,
  timerVisible,
  onToggleTimerVisible,
}) => {
  return (
    <>
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-slate-800/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-700">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Brand */}
          <button
            type="button"
            onClick={() => onSelectTab('dashboard')}
            className="flex items-center gap-3 text-left shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 rounded-xl"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-md shrink-0">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-bold text-base sm:text-lg leading-tight bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-400 dark:to-indigo-400 bg-clip-text text-transparent">
                ត្រៀមប្រឡង Pro
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:block">
                ប្រព័ន្ធហ្វឹកហាត់ និងវាស់ស្ទង់សមត្ថភាព
              </p>
            </div>
          </button>

          {/* Desktop Navigation */}
          <nav
            aria-label="ម៉ឺនុយចម្បង"
            className="hidden lg:flex items-center gap-1 bg-slate-100 dark:bg-slate-900/60 p-1.5 rounded-2xl border border-slate-200/60 dark:border-slate-700/60"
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
                  className={`px-3 py-2 rounded-xl text-sm font-medium flex items-center gap-1.5 transition relative whitespace-nowrap ${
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
                      className="bg-rose-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full leading-none"
                    >
                      {mistakeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Controls (Calculator, Timer, Sound & Theme) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleCalc}
              aria-pressed={calcOpen}
              title="ម៉ាស៊ីនគិតលេខ"
              aria-label="ម៉ាស៊ីនគិតលេខ"
              className={`p-2.5 rounded-xl transition ${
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
              className={`p-2.5 rounded-xl transition ${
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
              title="បិទ/បើកសំឡេង"
              aria-label={soundEnabled ? 'បិទសំឡេង' : 'បើកសំឡេង'}
              className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 transition"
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
              title="ប្តូរពន្លឺ/ងងឹត"
              aria-label={darkMode ? 'ប្តូរទៅផ្ទៃភ្លឺ' : 'ប្តូរទៅផ្ទៃងងឹត'}
              className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 transition"
            >
              {darkMode ? (
                <Sun className="w-5 h-5 text-amber-400" />
              ) : (
                <Moon className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>
      </header>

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
              className={`flex flex-col items-center p-1.5 rounded-xl text-[11px] font-medium relative transition ${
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
            </button>
          );
        })}
      </nav>
    </>
  );
};
