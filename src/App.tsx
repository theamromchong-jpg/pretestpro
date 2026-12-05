import { useCallback, useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import { DEFAULT_CATEGORIES, DEFAULT_QUESTIONS } from './data/defaultQuestions';
import type {
  AppDataState,
  BankSubTabId,
  Category,
  ConfirmDialogState,
  ExamResultSummary,
  Question,
  TabId,
  TimerCommand,
  ToastKind,
  ToastMessage,
} from './types/exam';
import { buildExcelExportRows } from './utils/examLogic';
import { playSoundEffect, type SoundEffect } from './utils/sound';
import { TopNav } from './components/TopNav';
import { FloatingTimerWidget } from './components/FloatingTimerWidget';
import { FloatingCalculator } from './components/FloatingCalculator';
import { ConfirmModal } from './components/ConfirmModal';
import { ToastContainer } from './components/ToastContainer';
import { DashboardView } from './components/DashboardView';
import { McqPracticeView } from './components/McqPracticeView';
import { PenPracticeView } from './components/PenPracticeView';
import { TimedExamView } from './components/TimedExamView';
import { MistakesView } from './components/MistakesView';
import { QuestionBankView } from './components/QuestionBankView';

const STORAGE_KEY = 'exam_prep_pro_data_v1';

function loadInitialState(): AppDataState {
  const fallback: AppDataState = {
    categories: DEFAULT_CATEGORIES,
    questions: DEFAULT_QUESTIONS,
    stats: { totalAnswered: 0, totalCorrect: 0 },
    settings: { soundEnabled: true, darkMode: false },
  };

  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AppDataState>;
    return {
      categories:
        Array.isArray(parsed.categories) && parsed.categories.length > 0
          ? parsed.categories
          : DEFAULT_CATEGORIES,
      questions:
        Array.isArray(parsed.questions) && parsed.questions.length > 0
          ? parsed.questions
          : DEFAULT_QUESTIONS,
      stats: {
        totalAnswered: parsed.stats?.totalAnswered ?? 0,
        totalCorrect: parsed.stats?.totalCorrect ?? 0,
      },
      settings: {
        soundEnabled:
          typeof parsed.settings?.soundEnabled === 'boolean'
            ? parsed.settings.soundEnabled
            : true,
        darkMode:
          typeof parsed.settings?.darkMode === 'boolean'
            ? parsed.settings.darkMode
            : false,
      },
    };
  } catch {
    return fallback;
  }
}

export default function App() {
  const [appData, setAppData] = useState<AppDataState>(() => loadInitialState());
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [bankSubTab, setBankSubTab] = useState<BankSubTabId>('list');

  // Cross-view session launchers (from Mistakes Review)
  const [mcqOverride, setMcqOverride] = useState<{
    questions: Question[];
    token: number;
  } | null>(null);
  const [penOverride, setPenOverride] = useState<{
    questions: Question[];
    token: number;
  } | null>(null);

  // Floating widgets
  const [calcOpen, setCalcOpen] = useState<boolean>(false);
  const [timerVisible, setTimerVisible] = useState<boolean>(true);
  const [timerCommand, setTimerCommand] = useState<TimerCommand | null>(null);
  const [pauseSignal, setPauseSignal] = useState<number>(0);
  const [timerContext, setTimerContext] = useState<'idle' | 'mcq' | 'pen' | 'exam'>(
    'idle'
  );
  const [examAutoSubmitSignal, setExamAutoSubmitSignal] = useState<number>(0);

  // Notifications & Modal
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState>({
    open: false,
    title: '',
    description: '',
    onConfirm: null,
  });

  // Persist to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
    } catch {
      // Ignore quota errors
    }
  }, [appData]);

  // Apply light/dark theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (appData.settings.darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [appData.settings.darkMode]);

  const notify = useCallback((message: string, kind: ToastKind = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, kind }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const playSound = useCallback(
    (effect: SoundEffect) => {
      playSoundEffect(effect, appData.settings.soundEnabled);
    },
    [appData.settings.soundEnabled]
  );

  const requestConfirm = useCallback(
    (
      title: string,
      description: string,
      onConfirm: () => void,
      confirmLabel = 'យល់ព្រម',
      showCancel = true,
      tone: 'info' | 'danger' | 'warning' = 'info'
    ) => {
      setConfirmDialog({
        open: true,
        title,
        description,
        confirmLabel,
        showCancel,
        tone,
        onConfirm,
      });
    },
    []
  );

  const handleStartTimer = useCallback(
    (minutes: number, label: string, context: 'mcq' | 'pen' | 'exam') => {
      setTimerVisible(true);
      setTimerContext(context);
      setTimerCommand({
        minutes,
        autoStart: true,
        label,
        token: Date.now(),
      });
    },
    []
  );

  const handlePauseTimer = useCallback(() => {
    setPauseSignal((prev) => prev + 1);
    setTimerContext('idle');
  }, []);

  const handleTimerComplete = useCallback(() => {
    if (timerContext === 'exam') {
      setExamAutoSubmitSignal((prev) => prev + 1);
      setTimerContext('idle');
    } else if (timerContext === 'mcq') {
      notify('អស់ម៉ោងហ្វឹកហាត់ MCQ ហើយ!', 'warning');
      setTimerContext('idle');
    } else if (timerContext === 'pen') {
      notify('អស់ម៉ោងហ្វឹកហាត់សរសេរហើយ!', 'warning');
      setTimerContext('idle');
    }
  }, [timerContext, notify]);

  const handleRecordMcqAnswer = useCallback(
    (questionId: string, isCorrect: boolean) => {
      setAppData((prev) => ({
        ...prev,
        stats: {
          totalAnswered: prev.stats.totalAnswered + 1,
          totalCorrect: prev.stats.totalCorrect + (isCorrect ? 1 : 0),
        },
        questions: prev.questions.map((q) => {
          if (q.id !== questionId) return q;
          return {
            ...q,
            attempts: q.attempts + 1,
            correctCount: q.correctCount + (isCorrect ? 1 : 0),
            status: isCorrect ? 'learned' : 'review',
          };
        }),
      }));
    },
    []
  );

  const handleRatePenQuestion = useCallback(
    (questionId: string, isGood: boolean) => {
      setAppData((prev) => ({
        ...prev,
        stats: {
          totalAnswered: prev.stats.totalAnswered + 1,
          totalCorrect: prev.stats.totalCorrect + (isGood ? 1 : 0),
        },
        questions: prev.questions.map((q) => {
          if (q.id !== questionId) return q;
          return {
            ...q,
            attempts: q.attempts + 1,
            correctCount: q.correctCount + (isGood ? 1 : 0),
            status: isGood ? 'learned' : 'review',
          };
        }),
      }));
    },
    []
  );

  const handleCompleteExam = useCallback((summary: ExamResultSummary) => {
    setAppData((prev) => {
      const outcomeMap = new Map<string, boolean>();
      for (const detail of summary.details) {
        outcomeMap.set(detail.question.id, detail.isCorrect);
      }

      return {
        ...prev,
        stats: {
          totalAnswered: prev.stats.totalAnswered + summary.totalQuestions,
          totalCorrect: prev.stats.totalCorrect + summary.correctCount,
        },
        questions: prev.questions.map((q) => {
          if (!outcomeMap.has(q.id)) return q;
          const isCorrect = outcomeMap.get(q.id) === true;
          return {
            ...q,
            attempts: q.attempts + 1,
            correctCount:
              q.type === 'mcq' && isCorrect ? q.correctCount + 1 : q.correctCount,
            status: isCorrect ? 'learned' : 'review',
          };
        }),
      };
    });
  }, []);

  const handleResolveMistake = useCallback(
    (questionId: string) => {
      setAppData((prev) => ({
        ...prev,
        questions: prev.questions.map((q) =>
          q.id === questionId ? { ...q, status: 'learned' } : q
        ),
      }));
      playSound('correct');
      notify('បានដកសំណួរចេញពីបញ្ជីរំលឹករួចរាល់!', 'success');
    },
    [playSound, notify]
  );

  const handleExportExcel = useCallback(() => {
    try {
      const qRows = buildExcelExportRows(appData.questions, appData.categories);
      const statsRows = [
        { Metric: 'TotalAnswered', Value: appData.stats.totalAnswered },
        { Metric: 'TotalCorrect', Value: appData.stats.totalCorrect },
      ];

      const wb = XLSX.utils.book_new();
      const wsQuestions = XLSX.utils.json_to_sheet(qRows);
      const wsStats = XLSX.utils.json_to_sheet(statsRows);

      XLSX.utils.book_append_sheet(wb, wsQuestions, 'Questions');
      XLSX.utils.book_append_sheet(wb, wsStats, 'Statistics');

      XLSX.writeFile(
        wb,
        `ExamPrep_Backup_${new Date().toISOString().slice(0, 10)}.xlsx`
      );
      notify('បាននាំចេញឯកសារ Excel ដោយជោគជ័យ!', 'success');
    } catch {
      notify('មានបញ្ហាក្នុងការនាំចេញឯកសារ Excel!', 'error');
    }
  }, [appData.questions, appData.categories, appData.stats, notify]);

  const mistakeCount = appData.questions.filter((q) => q.status === 'review').length;

  return (
    <div className="bg-slate-50 text-slate-800 dark:bg-slate-900 dark:text-slate-100 transition-colors duration-200 min-h-screen flex flex-col">
      <TopNav
        activeTab={activeTab}
        onSelectTab={(tab) => {
          playSound('click');
          setActiveTab(tab);
        }}
        mistakeCount={mistakeCount}
        darkMode={appData.settings.darkMode}
        onToggleTheme={() =>
          setAppData((prev) => ({
            ...prev,
            settings: { ...prev.settings, darkMode: !prev.settings.darkMode },
          }))
        }
        soundEnabled={appData.settings.soundEnabled}
        onToggleSound={() =>
          setAppData((prev) => {
            const nextSound = !prev.settings.soundEnabled;
            notify(
              nextSound ? 'បានបើកសំឡេងជូនដំណឹង' : 'បានបិទសំឡេងជូនដំណឹង',
              'info'
            );
            return {
              ...prev,
              settings: { ...prev.settings, soundEnabled: nextSound },
            };
          })
        }
        calcOpen={calcOpen}
        onToggleCalc={() => {
          playSound('click');
          setCalcOpen((prev) => !prev);
        }}
        timerVisible={timerVisible}
        onToggleTimerVisible={() => {
          playSound('click');
          setTimerVisible((prev) => !prev);
        }}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 pb-24 lg:pb-10">
        {activeTab === 'dashboard' && (
          <DashboardView
            questions={appData.questions}
            stats={appData.stats}
            onNavigate={(tab, sub) => {
              playSound('click');
              if (tab === 'bank' && sub) {
                setBankSubTab(sub);
              }
              setActiveTab(tab);
            }}
            onExportExcel={handleExportExcel}
          />
        )}

        {activeTab === 'mcq' && (
          <McqPracticeView
            questions={appData.questions}
            categories={appData.categories}
            overrideSession={mcqOverride}
            onClearOverride={() => setMcqOverride(null)}
            onRecordAnswer={handleRecordMcqAnswer}
            onStartTimer={(mins, lbl) => handleStartTimer(mins, lbl, 'mcq')}
            onPauseTimer={handlePauseTimer}
            onPlaySound={playSound}
            onNotify={notify}
            onFinishModal={(finalScore, total, onConfirm) =>
              requestConfirm(
                'បញ្ចប់ការហ្វឹកហាត់ MCQ!',
                `អ្នកទទួលបានពិន្ទុសរុប ${finalScore} ពិន្ទុ ពីសំណួរទាំង ${total}។`,
                onConfirm,
                'យល់ព្រម',
                false,
                'info'
              )
            }
          />
        )}

        {activeTab === 'pen' && (
          <PenPracticeView
            questions={appData.questions}
            categories={appData.categories}
            overrideSession={penOverride}
            onClearOverride={() => setPenOverride(null)}
            onRateQuestion={handleRatePenQuestion}
            onStartTimer={(mins, lbl) => handleStartTimer(mins, lbl, 'pen')}
            onPauseTimer={handlePauseTimer}
            onPlaySound={playSound}
            onNotify={notify}
          />
        )}

        {activeTab === 'exam' && (
          <TimedExamView
            questions={appData.questions}
            categories={appData.categories}
            autoSubmitSignal={examAutoSubmitSignal}
            onCompleteExam={handleCompleteExam}
            onStartExamTimer={(mins) => handleStartTimer(mins, 'កំពុងប្រឡង', 'exam')}
            onPauseTimer={handlePauseTimer}
            onRequestConfirm={(title, desc, onConfirm, confirmLabel) =>
              requestConfirm(title, desc, onConfirm, confirmLabel, true, 'info')
            }
            onPlaySound={playSound}
            onNotify={notify}
          />
        )}

        {activeTab === 'mistakes' && (
          <MistakesView
            questions={appData.questions}
            onRetrySingle={(q) => {
              playSound('click');
              if (q.type === 'mcq') {
                setMcqOverride({ questions: [q], token: Date.now() });
                setActiveTab('mcq');
              } else {
                setPenOverride({ questions: [q], token: Date.now() });
                setActiveTab('pen');
              }
            }}
            onPracticeAllMistakes={() => {
              playSound('click');
              const mcqMistakes = appData.questions.filter(
                (q) => q.status === 'review' && q.type === 'mcq'
              );
              const penMistakes = appData.questions.filter(
                (q) => q.status === 'review' && q.type === 'essay'
              );
              if (mcqMistakes.length > 0) {
                setMcqOverride({ questions: mcqMistakes, token: Date.now() });
                setActiveTab('mcq');
              } else if (penMistakes.length > 0) {
                setPenOverride({ questions: penMistakes, token: Date.now() });
                setActiveTab('pen');
              }
            }}
            onResolveMistake={handleResolveMistake}
          />
        )}

        {activeTab === 'bank' && (
          <QuestionBankView
            subTab={bankSubTab}
            onChangeSubTab={setBankSubTab}
            questions={appData.questions}
            categories={appData.categories}
            onAddQuestion={(q) => {
              setAppData((prev) => ({
                ...prev,
                questions: [...prev.questions, q],
              }));
              playSound('correct');
            }}
            onDeleteQuestion={(qId) => {
              setAppData((prev) => ({
                ...prev,
                questions: prev.questions.filter((q) => q.id !== qId),
              }));
              notify('បានលុបសំណួររួចរាល់', 'info');
            }}
            onImportQuestions={(added, addedCategories) => {
              setAppData((prev) => ({
                ...prev,
                categories:
                  addedCategories && addedCategories.length > 0
                    ? [...prev.categories, ...addedCategories]
                    : prev.categories,
                questions: [...prev.questions, ...added],
              }));
              if (added.length > 0) playSound('correct');
            }}
            onAddCategory={(name) => {
              setAppData((prev) => ({
                ...prev,
                categories: [
                  ...prev.categories,
                  { id: `cat_${Date.now()}`, name },
                ],
              }));
              notify('បានបង្កើតប្រភេទវិញ្ញាសាថ្មី!', 'success');
            }}
            onEditCategory={(catId, name) => {
              setAppData((prev) => ({
                ...prev,
                categories: prev.categories.map((c) =>
                  c.id === catId ? { ...c, name } : c
                ),
              }));
              notify('បានកែប្រែឈ្មោះវិញ្ញាសារួចរាល់!', 'success');
            }}
            onDeleteCategory={(catId) => {
              setAppData((prev) => ({
                ...prev,
                categories: prev.categories.filter((c) => c.id !== catId),
              }));
              notify('បានលុបប្រភេទវិញ្ញាសា!', 'info');
            }}
            onExportExcel={handleExportExcel}
            onRequestConfirm={requestConfirm}
            onNotify={notify}
          />
        )}
      </main>

      <FloatingTimerWidget
        visible={timerVisible}
        command={timerCommand}
        pauseSignal={pauseSignal}
        onTimerComplete={handleTimerComplete}
        onPlaySound={playSound}
        onNotify={notify}
      />

      <FloatingCalculator
        open={calcOpen}
        onClose={() => setCalcOpen(false)}
      />

      <ConfirmModal
        dialog={confirmDialog}
        onClose={() =>
          setConfirmDialog((prev) => ({ ...prev, open: false, onConfirm: null }))
        }
      />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) =>
          setToasts((prev) => prev.filter((t) => t.id !== id))
        }
      />
    </div>
  );
}
