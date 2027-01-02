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
  | 'progress'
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
  | 'paper-khmer-notebook'
  | 'paper-grid'
  | 'paper-lined'
  | 'paper-dotted'
  | 'paper-blank';

export type PaperBackgroundPresetId =
  | 'default'
  | 'pastel-sunset'
  | 'ocean-mint'
  | 'aurora-dream'
  | 'warm-peach'
  | 'lavender-sky'
  | 'emerald-breeze'
  | 'rainbow-soft'
  | 'royal-violet'
  | 'midnight-nebula'
  | 'custom';

export interface PaperBackgroundConfig {
  presetId: PaperBackgroundPresetId;
  colors: string[];
  angleDeg: number;
}

export type PaperSizeMode = 'screen' | 'a4-portrait' | 'a4-landscape';

export type SlideshowTransition = 'fade' | 'slide' | 'zoom' | 'flip' | 'push' | 'none';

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
  | 'eraser'
  | 'text'
  | 'select'
  | 'lasso';

export type KhmerFontId =
  | 'khmer-muollight'
  | 'khmer-battambang'
  | 'khmer-siemreap'
  | 'openschool'
  | 'kantumruy';

export interface PaperTextBoxElement {
  id: string;
  type: 'textbox';
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  fontFamily: KhmerFontId;
  fontSize: number;
  color: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  align: 'left' | 'center' | 'right';
  boxed: boolean;
  groupId?: string;
}

export interface PaperTableElement {
  id: string;
  type: 'table';
  x: number;
  y: number;
  width: number;
  rows: number;
  cols: number;
  cells: string[][];
  fontFamily: KhmerFontId;
  fontSize: number;
  color: string;
  headerRow: boolean;
  groupId?: string;
}

export interface ImageCropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type ImageBorderStyle = 'solid' | 'dashed' | 'double';

export interface PaperImageElement {
  id: string;
  type: 'image';
  x: number;
  y: number;
  width: number;
  height: number;
  src: string;
  aspectRatio: number;
  naturalWidth?: number;
  naturalHeight?: number;
  crop?: ImageCropRect;
  rotation?: number;
  borderRadius?: number;
  borderWidth?: number;
  borderColor?: string;
  borderStyle?: ImageBorderStyle;
  groupId?: string;
}

export type PaperElement =
  | PaperTextBoxElement
  | PaperTableElement
  | PaperImageElement;

export type WordAlign = 'left' | 'center' | 'right' | 'justify';
export type WordListType = 'none' | 'bullet' | 'number';

export interface WordRun {
  text: string;
  fontFamily?: KhmerFontId;
  fontSize?: number;
  color?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
}

export interface WordParagraphBlock {
  id: string;
  align: WordAlign;
  lineHeight: number;
  listType: WordListType;
  indent: number;
  runs: WordRun[];
}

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

export type QuestionDifficulty = 'easy' | 'medium' | 'hard';

export interface Question {
  id: string;
  type: QuestionType;
  subject: string;
  lesson?: string;
  gradeLevel?: string;
  difficulty?: QuestionDifficulty;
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

export interface ExamPaperAnswer {
  paperStyle: PaperStyle;
  paperBackground?: PaperBackgroundConfig;
  pageCount: number;
  pageDrawings: Record<number, string>;
  updatedAtMs: number;
}

export interface ExamAnswerDetail {
  question: Question;
  userAnswer: number | string | undefined;
  paperAnswer?: ExamPaperAnswer;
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

export type SessionMode = 'mcq' | 'pen' | 'pen_general' | 'exam';

export type PenWorkspaceMode = 'study' | 'general';

export interface SavedMcqSession {
  mode: 'mcq';
  questionIds: string[];
  currentIndex: number;
  score: number;
  streak: number;
  selectedIdx: number | null;
  answers?: Record<string, number>;
  shuffleOptions?: boolean;
  optionOrders?: Record<string, number[]>;
  remainingSeconds: number;
  savedAtMs: number;
}

export interface GeneralWorkFolder {
  id: string;
  name: string;
  color: 'indigo' | 'emerald' | 'amber' | 'rose' | 'sky';
  createdAtMs: number;
  updatedAtMs: number;
}

export interface GeneralWorkDocument {
  id: string;
  folderId: string;
  title: string;
  presetId?: 'notes' | 'presentation' | 'sketch';
  session: SavedPenSession;
  sectionCount: number;
  pageCount: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface GeneralWorkLibraryState {
  folders: GeneralWorkFolder[];
  documents: GeneralWorkDocument[];
}

export interface SavedPenSession {
  mode: 'pen' | 'pen_general';
  workspaceMode?: PenWorkspaceMode;
  folderId?: string;
  generalDocId?: string;
  questionIds: string[];
  generalDocuments?: Question[];
  generalTitle?: string;
  currentIndex: number;
  showSolution: boolean;
  pageCounts: Record<string, number>;
  activePageIndex: number;
  paperStyle: PaperStyle;
  paperBackground?: PaperBackgroundConfig;
  paperSize?: PaperSizeMode;
  pageDrawings?: Record<string, Record<number, string>>;
  pageElements?: Record<string, PaperElement[]>;
  pageWordDocs?: Record<string, WordParagraphBlock[]>;
  remainingSeconds: number;
  savedAtMs: number;
}

export interface SavedExamSession {
  mode: 'exam';
  questionIds: string[];
  answers: Record<string, number | string | undefined>;
  paperAnswers?: Record<string, ExamPaperAnswer>;
  shuffleOptions?: boolean;
  optionOrders?: Record<string, number[]>;
  remainingSeconds: number;
  savedAtMs: number;
}

export interface SavedSessionsMap {
  mcq?: SavedMcqSession;
  pen?: SavedPenSession;
  pen_general?: SavedPenSession;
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
