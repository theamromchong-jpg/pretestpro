export type QuestionType = 'mcq' | 'essay';

export type QuestionStatus = 'unlearned' | 'learned' | 'review';

export type TabId =
  | 'dashboard'
  | 'mcq'
  | 'pen'
  | 'exam'
  | 'mistakes'
  | 'bank';

export type BankSubTabId = 'list' | 'ai' | 'manual' | 'categories' | 'excel';

export type ThemeMode = 'light' | 'dark';

export type PaperStyle =
  | 'paper-exam'
  | 'paper-grid'
  | 'paper-lined'
  | 'paper-dotted'
  | 'paper-blank';

export type PenToolType =
  | 'pen'
  | 'pencil'
  | 'highlighter'
  | 'line'
  | 'dashed'
  | 'arrow'
  | 'rect'
  | 'compass'
  | 'parabola'
  | 'eraser';

export type GeoOverlayType = 'ruler' | 'setsquare' | 'protractor';

export type ToastKind = 'info' | 'success' | 'warning' | 'error';

export interface Category {
  id: string;
  name: string;
}

export interface Question {
  id: string;
  type: QuestionType;
  subject: string;
  categoryId: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  status: QuestionStatus;
  attempts: number;
  correctCount: number;
}

export interface ExamStats {
  totalAnswered: number;
  totalCorrect: number;
}

export interface AppSettings {
  soundEnabled: boolean;
  darkMode: boolean;
}

export interface AppDataState {
  categories: Category[];
  questions: Question[];
  stats: ExamStats;
  settings: AppSettings;
}

export interface ToastMessage {
  id: string;
  message: string;
  kind: ToastKind;
}

export interface ConfirmDialogState {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  showCancel?: boolean;
  tone?: 'info' | 'danger' | 'warning';
  onConfirm: (() => void) | null;
}

export interface ExamAnswerDetail {
  question: Question;
  userAnswer: number | string | undefined;
  isCorrect: boolean;
}

export interface ExamResultSummary {
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  percentage: number;
  details: ExamAnswerDetail[];
}

export interface TimerCommand {
  minutes: number;
  autoStart: boolean;
  label: string;
  token: number;
}
