export type QuestionType = 'mcq' | 'essay';

export type QuestionStatus = 'unlearned' | 'learned' | 'review';

export type UserRole = 'user' | 'admin';

export type AccessStatus = 'none' | 'pending' | 'approved' | 'rejected';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  role: UserRole;
  accessStatus: AccessStatus;
  requestReason: string;
  requestedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type TabId =
  | 'dashboard'
  | 'mcq'
  | 'pen'
  | 'exam'
  | 'mistakes'
  | 'bank';

export type BankSubTabId =
  | 'list'
  | 'ai'
  | 'manual'
  | 'categories'
  | 'excel'
  | 'approvals';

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

export type GeoOverlayType = 'ruler' | 'setsquare' | 'protractor' | 'frenchcurve';

export interface OverlayState {
  open: boolean;
  x: number;
  y: number;
  rotation: number;
  scale: number;
  lengthCm?: number;
}

export type QuestionSortMode =
  | 'newest'
  | 'oldest'
  | 'date_updated'
  | 'alpha_asc'
  | 'alpha_desc';

export type ToastKind = 'info' | 'success' | 'warning' | 'error';

export interface Category {
  id: string;
  name: string;
  createdBy?: string;
}

export interface Question {
  id: string;
  type: QuestionType;
  subject: string;
  lesson?: string;
  gradeLevel?: string;
  categoryId: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  status: QuestionStatus;
  attempts: number;
  correctCount: number;
  createdBy?: string;
  createdAtMs?: number;
  updatedAtMs?: number;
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
  initialSeconds?: number;
  autoStart: boolean;
  label: string;
  token: number;
}

export type SessionMode = 'mcq' | 'pen' | 'exam';

export interface SavedMcqSession {
  mode: 'mcq';
  questionIds: string[];
  currentIndex: number;
  score: number;
  streak: number;
  selectedIdx: number | null;
  shuffleOptions?: boolean;
  optionOrders?: Record<string, number[]>;
  remainingSeconds: number;
  savedAtMs: number;
}

export interface SavedPenSession {
  mode: 'pen';
  questionIds: string[];
  currentIndex: number;
  showSolution: boolean;
  pageCounts: Record<string, number>;
  activePageIndex: number;
  paperStyle: PaperStyle;
  pageDrawings?: Record<string, Record<number, string>>;
  remainingSeconds: number;
  savedAtMs: number;
}

export interface SavedExamSession {
  mode: 'exam';
  questionIds: string[];
  answers: Record<string, number | string | undefined>;
  shuffleOptions?: boolean;
  optionOrders?: Record<string, number[]>;
  remainingSeconds: number;
  savedAtMs: number;
}

export interface SavedSessionsMap {
  mcq?: SavedMcqSession;
  pen?: SavedPenSession;
  exam?: SavedExamSession;
}

export type DashboardProgressTab = 'overall' | 'subject' | 'category' | 'lesson' | 'grade';

export interface ProgressBucket {
  key: string;
  label: string;
  sublabel?: string;
  total: number;
  learned: number;
  review: number;
  unlearned: number;
  attempted: number;
  percentage: number;
}

export interface OverallProgressSummary {
  total: number;
  learned: number;
  review: number;
  unlearned: number;
  attempted: number;
  percentage: number;
}
