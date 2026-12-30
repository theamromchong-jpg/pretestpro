import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bold,
  BookmarkCheck,
  BookOpenCheck,
  Briefcase,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronsDown,
  ChevronsUp,
  ClipboardPaste,
  Clock,
  Compass,
  Copy,
  CopyPlus,
  Crop,
  Download,
  Edit2,
  Edit3,
  Eraser,
  Eye,
  EyeOff,
  FileCode2,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Gauge,
  Group,
  Highlighter,
  ImagePlus,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Lasso,
  Layers,
  List,
  ListOrdered,
  Lock,
  Maximize2,
  Minimize2,
  Minus,
  MoreHorizontal,
  MousePointer2,
  Paintbrush,
  PanelTopClose,
  PanelTopOpen,
  Pen,
  Pencil,
  PenTool,
  Play,
  Plus,
  Presentation,
  Printer,
  RotateCcw,
  RotateCw,
  Ruler,
  Save,
  Scissors,
  Search,
  Sparkles,
  Spline,
  Square,
  Table2,
  ThumbsUp,
  Trash2,
  Triangle,
  Type,
  Underline,
  Undo2,
  Ungroup,
  Unlock,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  Category,
  GeneralWorkDocument,
  GeneralWorkFolder,
  GeneralWorkLibraryState,
  GeoOverlayType,
  ImageBorderStyle,
  KhmerFontId,
  OverlayState,
  PaperBackgroundConfig,
  PaperElement,
  PaperSizeMode,
  PaperStyle,
  PenToolType,
  PenWorkspaceMode,
  Question,
  QuestionStatus,
  SavedPenSession,
  SessionMode,
  ToastKind,
  WordParagraphBlock,
} from '../types/exam';
import {
  DEFAULT_GENERAL_FOLDER_ID,
  GENERAL_FOLDER_COLORS,
  GENERAL_LIBRARY_SYNCED_EVENT,
  GENERAL_WORK_PRESETS,
  clampGeneralInitialPages,
  createGeneralFolder,
  createGeneralWorkSection,
  createGeneralWorkWorkspace,
  deleteGeneralDocument,
  deleteGeneralFolder,
  duplicateGeneralDocument,
  getFolderDocumentCounts,
  loadGeneralLibrary,
  moveGeneralDocument,
  persistGeneralLibrary,
  renameGeneralFolder,
  resolveGeneralDraftSummary,
  saveDocumentToGeneralLibrary,
} from '../utils/generalWorkspace';
import {
  clampMinutes,
  filterQuestions,
  formatClock,
  getUniqueGradeLevels,
  getUniqueSubjects,
  resolveCanonicalQuestion,
  resolveSavedQuestions,
  stepQuestionIndex,
  updateQuestionInSessionList,
} from '../utils/examLogic';
import {
  MAX_PAPER_ZOOM,
  MAX_SAFE_CANVAS_DIM,
  MIN_PAPER_ZOOM,
  canChangePaperZoom,
  canModifyPageStructure,
  canSwitchPage,
  clampPaperPan,
  clampPaperZoom,
  computeFitPageZoom,
  computePointerMinMoveDistSq,
  computeQuadraticMidpoint,
  computeSafeBackingScale,
  drawArrowGeometryOnCtx,
  drawParabolaGeometryOnCtx,
  drawSmartShapeGeometryOnCtx,
  replayVectorInkOpsOnCtx,
  resolvePaperDimensions,
  shouldFlushStrokeBatch,
  type FreehandInkSegment,
  type Point2D,
  type RulerClipPolygonSnapshot,
  type VectorInkOp,
} from '../utils/inkEngine';
import {
  analyzeStrokeForStraightLine,
  getSmartShapeCandidates,
  rebuildSmartShapeForType,
  recognizeSmartShapeFromPoints,
  snapLineEndpointAngle,
  type SmartPoint2D,
  type SmartShapeBounds,
  type SmartShapeKind,
} from '../utils/smartShape';
import {
  PIXELS_PER_CM,
  RULER_DEFAULT_CM,
  SETSQUARE_DEFAULT_CM,
  clampRulerLengthCm,
  clampSetSquareLengthCm,
  doesSegmentCrossSolidRulerBody,
  getRulerClipPolygons,
  isPointInsideSolidRulerBody,
  snapPointerToRulers,
} from '../utils/geometrySnap';
import type { SoundEffect } from '../utils/sound';
import { GeometryRulersOverlay } from './GeometryRulersOverlay';
import { PaperElementsOverlay } from './PaperElementsOverlay';
import {
  PaperWordEditor,
  type PaperWordEditorHandle,
  type WordSelectionState,
} from './PaperWordEditor';
import { QuestionPickerPanel, type QuestionSelectionMode } from './QuestionPickerPanel';
import { PenExportModal, type PenExportRequest } from './PenExportModal';
import { PenSlideshowModal } from './PenSlideshowModal';
import { EasyTouchFloatingMenu, renderEasyTouchLogoSvg } from './EasyTouchFloatingMenu';
import {
  DEFAULT_EASY_TOUCH_BORDER_COLOR,
  getEasyTouchLogoHotspot,
  getEasyTouchTouchDragHotspot,
  isPointInsideEasyTouchPointerLogo,
  loadEasyTouchBgColor,
  loadEasyTouchBorderColor,
  loadEasyTouchLogo,
  loadEasyTouchNoRing,
  loadEasyTouchSize,
  saveEasyTouchBgColor,
  saveEasyTouchBorderColor,
  saveEasyTouchLogo,
  saveEasyTouchNoRing,
  saveEasyTouchSize,
  type EasyTouchLogoId,
} from '../utils/easyTouch';
import { EditQuestionModal } from './EditQuestionModal';
import { ImageEditorModal } from './ImageEditorModal';
import { PaperBackgroundPicker } from './PaperBackgroundPicker';
import { QuickDocSwitcherModal } from './QuickDocSwitcherModal';
import { SmartShapeAssistBar } from './SmartShapeAssistBar';
import { ToolSizeControl } from './ToolSizeControl';
import { LayersPanel } from './LayersPanel';
import {
  DEFAULT_TOOL_SIZES,
  computeActualToolStrokeWidth,
  computeCombinedSelectionBounds,
  duplicateSelectedVectorInkOps,
  expandSelectionWithGroups,
  groupSelectedItems,
  hasGroupedItemInSelection,
  isPointInsideBounds,
  isPointOnResizeHandle,
  removeSelectedVectorInkOps,
  reorderPaperElements,
  reorderVectorInkOps,
  resolveToolSizeKey,
  scalePaperElement,
  scaleVectorInkOp,
  selectElementIdsInLasso,
  selectVectorOpIndicesInLasso,
  translatePaperElement,
  translateVectorInkOp,
  ungroupSelectedItems,
  type LayerOrderAction,
  type SelectionBounds,
  type ToolSizesMap,
} from '../utils/lassoSelect';
import {
  DEFAULT_PAPER_BACKGROUND,
  isPaperBackgroundDark,
  resolvePaperBackgroundCss,
  sanitizePaperBackgroundConfig,
} from '../utils/paperBackgrounds';
import type { SlideLiveEntry } from '../utils/slideshow';
import {
  buildSessionSheetMetas,
  exportRenderedSheets,
  filterSheetsByScope,
  renderPenSheetComposite,
  type PenSheetMeta,
  type RenderedPenSheet,
} from '../utils/penExport';
import {
  buildPaperFileFilename,
  hydrateWorkspaceFromPaperFile,
  parsePaperWorkspaceFile,
  serializePaperWorkspaceHtmlFile,
  triggerPaperFileDownload,
  type PaperFileSheetV1,
} from '../utils/paperFile';
import {
  clearKeyedPageEntry,
  clearPageRecordAt,
  clonePageElementsList,
  clonePagePayload,
  cloneVectorInkOps,
  cloneWordBlocks,
  insertPageRecordAt,
  removePageRecordAt,
  shiftKeyedPageMapOnInsert,
  type CopiedPagePayload,
} from '../utils/pageClipboard';
import {
  FONT_SIZE_PRESETS,
  IMAGE_BORDER_COLOR_PRESETS,
  KHMER_FONT_OPTIONS,
  MAX_FONT_SIZE,
  MIN_FONT_SIZE,
  clampFontSize,
  clampImageBorderRadius,
  clampImageBorderWidth,
  clampImageRotation,
  computeScaledTextBoxDimensions,
  createImageElement,
  createTableElement,
  createTextBoxElement,
  getKhmerFontCss,
  makePageElementsKey,
  rotateImageAngle,
  sanitizeImageBorderStyle,
  shiftPageElementsOnDelete,
} from '../utils/paperElements';
import {
  DEFAULT_WORD_LINE_HEIGHT,
  createEmptyWordBlock,
  shiftPageWordDocsOnDelete,
  wordBlocksHaveContent,
} from '../utils/wordDocument';
import {
  INITIAL_PAPER_CLIPBOARD,
  applyFormatToElements,
  copySelectedElements,
  describeCopiedFormatLabel,
  extractFormatFromElement,
  extractFormatFromWordState,
  formatHasTextStyling,
  pasteCopiedElements,
  type PaperClipboardState,
} from '../utils/paperClipboard';
import type { PdfBookInitialPreset } from './PdfBookStudioModal';

export interface ActivePenSessionHandle {
  mode: SessionMode;
  buildDraft: (remainingSeconds: number) => SavedPenSession | null;
  exitNow: () => void;
}

interface PenPracticeViewProps {
  questions: Question[];
  categories: Category[];
  overrideSession: { questions: Question[]; token: number } | null;
  onClearOverride: () => void;
  entryModeRequest?: { mode: PenWorkspaceMode; token: number } | null;
  onClearEntryModeRequest?: () => void;
  savedDraft?: SavedPenSession;
  onClearSavedDraft: () => void;
  savedGeneralDraft?: SavedPenSession;
  onClearSavedGeneralDraft?: () => void;
  onRequestExitSession: () => void;
  onActiveSessionChange: (handle: ActivePenSessionHandle | null) => void;
  onRateQuestion: (questionId: string, isGood: boolean) => void;
  onEditQuestion?: (updated: Question) => void;
  canEditQuestion?: (q: Question) => boolean;
  onStartTimer: (minutes: number, label: string, initialSeconds?: number) => void;
  onStopAndHideTimer: () => void;
  onPlaySound: (effect: SoundEffect) => void;
  onNotify: (message: string, kind: ToastKind) => void;
  onOpenPdfBookStudio?: (preset?: PdfBookInitialPreset) => void;
  onWorkspaceModeChange?: (mode: PenWorkspaceMode) => void;
}

const COLOR_PRESETS = ['#0f172a', '#2563eb', '#dc2626', '#16a34a', '#eab308'];
const PENCIL_COLOR_PRESETS = ['#52525b', '#3f3f46', '#71717a', '#2563eb', '#dc2626'];
const HIGHLIGHTER_COLOR_PRESETS = ['#fde047', '#86efac', '#67e8f9', '#f9a8d4', '#fdba74'];
const MAX_UNDO_STEPS = 24;

type VectorUndoEntry =
  | { kind: 'pop-op' }
  | { kind: 'restore-sheet'; ops: VectorInkOp[]; baseDataUrl?: string };

function captureOpenRulerClipSnapshots(
  overlays: Record<GeoOverlayType, OverlayState>,
  insetPx = 1.5
): RulerClipPolygonSnapshot[] | undefined {
  const types: GeoOverlayType[] = ['ruler', 'setsquare', 'protractor', 'frenchcurve'];
  const clips: RulerClipPolygonSnapshot[] = [];
  for (const type of types) {
    const overlay = overlays[type];
    if (!overlay || !overlay.open) continue;
    const polys = getRulerClipPolygons(type, overlay, insetPx);
    if (polys.outer.length < 3) continue;
    clips.push({ outer: polys.outer, cutouts: polys.cutouts });
  }
  return clips.length > 0 ? clips : undefined;
}

function applyOpenRulersExclusionClip(
  ctx: CanvasRenderingContext2D,
  logicalWidth: number,
  logicalHeight: number,
  overlays: Record<GeoOverlayType, OverlayState>,
  insetPx = 1.5
): void {
  const types: GeoOverlayType[] = ['ruler', 'setsquare', 'protractor', 'frenchcurve'];
  for (const type of types) {
    const overlay = overlays[type];
    if (!overlay || !overlay.open) continue;
    const polys = getRulerClipPolygons(type, overlay, insetPx);
    if (polys.outer.length < 3) continue;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(logicalWidth, 0);
    ctx.lineTo(logicalWidth, logicalHeight);
    ctx.lineTo(0, logicalHeight);
    ctx.closePath();

    ctx.moveTo(polys.outer[0].x, polys.outer[0].y);
    for (let i = 1; i < polys.outer.length; i += 1) {
      ctx.lineTo(polys.outer[i].x, polys.outer[i].y);
    }
    ctx.closePath();

    for (const hole of polys.cutouts) {
      if (hole.length < 3) continue;
      ctx.moveTo(hole[0].x, hole[0].y);
      for (let i = 1; i < hole.length; i += 1) {
        ctx.lineTo(hole[i].x, hole[i].y);
      }
      ctx.closePath();
    }
    ctx.clip('evenodd');
  }
}

function getFast2DContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  return canvas.getContext('2d');
}

function cloneCanvasSnapshot(source: HTMLCanvasElement): HTMLCanvasElement | null {
  if (source.width <= 0 || source.height <= 0) return null;
  const snap = document.createElement('canvas');
  snap.width = source.width;
  snap.height = source.height;
  const sCtx = snap.getContext('2d');
  if (!sCtx) return null;
  sCtx.drawImage(source, 0, 0);
  return snap;
}

function restoreCanvasFromSnapshot(
  target: HTMLCanvasElement,
  snapshot: HTMLCanvasElement,
  backingScale: number,
  drawLogicalWidth?: number,
  drawLogicalHeight?: number
): void {
  const ctx = getFast2DContext(target);
  if (!ctx) return;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, target.width, target.height);
  if (drawLogicalWidth && drawLogicalHeight) {
    ctx.setTransform(backingScale, 0, 0, backingScale, 0, 0);
    ctx.drawImage(snapshot, 0, 0, drawLogicalWidth, drawLogicalHeight);
  } else {
    ctx.drawImage(snapshot, 0, 0, target.width, target.height);
  }
  ctx.restore();
  ctx.setTransform(backingScale, 0, 0, backingScale, 0, 0);
}

export const PenPracticeView: React.FC<PenPracticeViewProps> = ({
  questions,
  categories,
  overrideSession,
  onClearOverride,
  entryModeRequest,
  onClearEntryModeRequest,
  savedDraft,
  onClearSavedDraft,
  savedGeneralDraft,
  onClearSavedGeneralDraft,
  onRequestExitSession,
  onActiveSessionChange,
  onRateQuestion,
  onEditQuestion,
  canEditQuestion,
  onStartTimer,
  onStopAndHideTimer,
  onPlaySound,
  onNotify,
  onOpenPdfBookStudio,
  onWorkspaceModeChange,
}) => {
  // Dual-mode setup state (For Study vs For General Work)
  const [setupMode, setSetupMode] = useState<PenWorkspaceMode>('study');
  const [activeWorkspaceMode, setActiveWorkspaceMode] = useState<PenWorkspaceMode>('study');
  useEffect(() => {
    onWorkspaceModeChange?.(activeWorkspaceMode);
  }, [activeWorkspaceMode, onWorkspaceModeChange]);
  const [subject, setSubject] = useState<string>('all');
  const [gradeLevel, setGradeLevel] = useState<string>('all');
  const [categoryId, setCategoryId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<QuestionStatus | 'all'>('all');
  const [countInput, setCountInput] = useState<string>('5');
  const [minutesInput, setMinutesInput] = useState<string>('30');
  const [selectionMode, setSelectionMode] = useState<QuestionSelectionMode>('auto');
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([]);

  // General Work setup & Folder Library state
  const [generalLibrary, setGeneralLibrary] = useState<GeneralWorkLibraryState>(() =>
    loadGeneralLibrary()
  );
  useEffect(() => {
    const handleLibrarySynced = (evt: Event) => {
      const custom = evt as CustomEvent<GeneralWorkLibraryState>;
      if (custom.detail && Array.isArray(custom.detail.folders)) {
        setGeneralLibrary(custom.detail);
      } else {
        setGeneralLibrary(loadGeneralLibrary());
      }
    };
    window.addEventListener(GENERAL_LIBRARY_SYNCED_EVENT, handleLibrarySynced);
    return () => {
      window.removeEventListener(GENERAL_LIBRARY_SYNCED_EVENT, handleLibrarySynced);
    };
  }, []);
  const [selectedFolderFilterId, setSelectedFolderFilterId] = useState<string>('all');
  const [generalTargetFolderId, setGeneralTargetFolderId] = useState<string>(
    DEFAULT_GENERAL_FOLDER_ID
  );
  const [activeGeneralDocId, setActiveGeneralDocId] = useState<string | null>(null);
  const [showNewFolderForm, setShowNewFolderForm] = useState<boolean>(false);
  const [newFolderNameInput, setNewFolderNameInput] = useState<string>('');
  const [newFolderColor, setNewFolderColor] =
    useState<GeneralWorkFolder['color']>('indigo');
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameFolderInput, setRenameFolderInput] = useState<string>('');
  const [confirmDeleteFolderId, setConfirmDeleteFolderId] = useState<string | null>(null);
  const [confirmDeleteDocId, setConfirmDeleteDocId] = useState<string | null>(null);
  const [generalDocSearch, setGeneralDocSearch] = useState<string>('');

  const [generalPresetId, setGeneralPresetId] = useState<'notes' | 'presentation' | 'sketch'>(
    'notes'
  );
  const [generalTitleInput, setGeneralTitleInput] = useState<string>('');
  const [generalPaperStyle, setGeneralPaperStyle] = useState<PaperStyle>('paper-lined');
  const [generalPaperSize, setGeneralPaperSize] = useState<PaperSizeMode>('screen');
  const [generalPagesInput, setGeneralPagesInput] = useState<string>('1');
  const [editingGeneralTitle, setEditingGeneralTitle] = useState<boolean>(false);
  const [generalTitleDraft, setGeneralTitleDraft] = useState<string>('');

  // Active workspace session & multi-page state
  const [sessionQuestions, setSessionQuestions] = useState<Question[] | null>(null);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [showSolution, setShowSolution] = useState<boolean>(false);
  const [pageCounts, setPageCounts] = useState<Record<string, number>>({});
  const [activePageIndex, setActivePageIndex] = useState<number>(0);

  // Paper Size, Zoom, Pan & Page Lock state (crisp GPU-safe ink preserved at all zoom levels)
  const [paperSize, setPaperSize] = useState<PaperSizeMode>('screen');
  const [paperBaseScale, setPaperBaseScale] = useState<number>(1);
  const [paperLogicalSize, setPaperLogicalSize] = useState<{ width: number; height: number }>({
    width: 800,
    height: 560,
  });
  const [paperZoom, setPaperZoom] = useState<number>(1);
  const [paperPan, setPaperPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [pageLocked, setPageLocked] = useState<boolean>(false);
  const [fullScreenMode, setFullScreenMode] = useState<boolean>(false);
  const [zoomLocked, setZoomLocked] = useState<boolean>(false);
  const [toolbarHidden, setToolbarHidden] = useState<boolean>(false);
  const [showEasyTouch, setShowEasyTouch] = useState<boolean>(false);
  const [easyTouchLogoId, setEasyTouchLogoId] = useState<EasyTouchLogoId>(() =>
    loadEasyTouchLogo()
  );
  const [easyTouchLogoSize, setEasyTouchLogoSize] = useState<number>(() => loadEasyTouchSize());
  const [easyTouchNoRing, setEasyTouchNoRing] = useState<boolean>(() => loadEasyTouchNoRing());
  const [easyTouchBgColor, setEasyTouchBgColor] = useState<string>(() => loadEasyTouchBgColor());
  const [easyTouchBorderColor, setEasyTouchBorderColor] = useState<string>(() =>
    loadEasyTouchBorderColor()
  );
  const [easyTouchPointerMode, setEasyTouchPointerMode] = useState<boolean>(false);
  const [easyTouchPointerPos, setEasyTouchPointerPos] = useState<{
    x: number;
    y: number;
    pressing: boolean;
    touchAnchor?: boolean;
  } | null>(null);
  const [pointerRipples, setPointerRipples] = useState<
    Array<{ id: number; x: number; y: number }>
  >([]);
  const pointerRippleSeqRef = useRef<number>(0);
  const activeGeneralDocIdRef = useRef<string | null>(null);
  const [showExportModal, setShowExportModal] = useState<boolean>(false);
  const [showDocSwitcherModal, setShowDocSwitcherModal] = useState<boolean>(false);
  const [slideshowOpen, setSlideshowOpen] = useState<boolean>(false);
  const [slideshowSlides, setSlideshowSlides] = useState<SlideLiveEntry[]>([]);
  const [slideshowStartIndex, setSlideshowStartIndex] = useState<number>(0);
  const [slideshowTargetIndex, setSlideshowTargetIndex] = useState<{
    token: number;
    index: number;
  } | null>(null);
  const [slideshowLoading, setSlideshowLoading] = useState<boolean>(false);
  const [copiedPage, setCopiedPage] = useState<CopiedPagePayload | null>(null);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const paperZoomRef = useRef<number>(1);
  const paperBaseScaleRef = useRef<number>(1);
  const paperSizeRef = useRef<PaperSizeMode>('screen');
  const paperPanRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const pageLockedRef = useRef<boolean>(false);
  const fullScreenModeRef = useRef<boolean>(false);
  const zoomLockedRef = useRef<boolean>(false);
  const manualZoomUnlockedRef = useRef<boolean>(false);
  const easyTouchPointerModeRef = useRef<boolean>(false);
  const easyTouchPointerPosRef = useRef<{
    x: number;
    y: number;
    pressing: boolean;
    touchAnchor?: boolean;
  } | null>(null);
  const pointerLogoTapRef = useRef<{
    activeDown: {
      pointerId: number;
      startX: number;
      startY: number;
      startedOnLogo: boolean;
      moved: boolean;
      pointerType: string;
    } | null;
    lastTap: {
      x: number;
      y: number;
      at: number;
    } | null;
  }>({ activeDown: null, lastTap: null });
  paperZoomRef.current = paperZoom;
  paperBaseScaleRef.current = paperBaseScale;
  paperSizeRef.current = paperSize;
  paperPanRef.current = paperPan;
  pageLockedRef.current = pageLocked;
  fullScreenModeRef.current = fullScreenMode;
  zoomLockedRef.current = zoomLocked;
  easyTouchPointerModeRef.current = easyTouchPointerMode;
  easyTouchPointerPosRef.current = easyTouchPointerPos;

  // Drawing tool & Keyboard Word / Table / Image element state
  const [tool, setTool] = useState<PenToolType>('pen');
  const [mobileToolbarSection, setMobileToolbarSection] = useState<
    'draw' | 'word' | 'geometry' | 'paper'
  >('draw');
  const [penColor, setPenColor] = useState<string>('#0f172a');
  const [pencilColor, setPencilColor] = useState<string>('#52525b');
  const [highlighterColor, setHighlighterColor] = useState<string>('#fde047');
  const [toolSizes, setToolSizes] = useState<ToolSizesMap>(DEFAULT_TOOL_SIZES);
  const activeSizeKey = resolveToolSizeKey(tool);
  const penWidth = toolSizes[activeSizeKey];
  const handleChangeActiveToolSize = useCallback(
    (nextSize: number) => {
      const key = resolveToolSizeKey(tool);
      setToolSizes((prev) => ({ ...prev, [key]: nextSize }));
    },
    [tool]
  );
  const [showLayersPanel, setShowLayersPanel] = useState<boolean>(false);
  const [useLayersOnSelect, setUseLayersOnSelect] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = window.localStorage.getItem('smart_exam_pro_use_layers_on_select_v1');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const handleToggleUseLayersOnSelect = useCallback(() => {
    const next = !useLayersOnSelect;
    setUseLayersOnSelect(next);
    try {
      window.localStorage.setItem('smart_exam_pro_use_layers_on_select_v1', String(next));
    } catch {
      // Ignore storage errors
    }
    if (!next) {
      setShowLayersPanel(false);
    }
  }, [useLayersOnSelect]);
  const [, setLayerTick] = useState<number>(0);
  const [paperStyle, setPaperStyle] = useState<PaperStyle>('paper-exam');
  const [paperBackground, setPaperBackground] = useState<PaperBackgroundConfig>(
    DEFAULT_PAPER_BACKGROUND
  );
  const [palmRejection, setPalmRejection] = useState<boolean>(false);
  const [smartShapeEnabled, setSmartShapeEnabled] = useState<boolean>(true);
  const [smartShapeAssist, setSmartShapeAssist] = useState<{
    questionId: string;
    pageIndex: number;
    opIndex: number;
    activeShapeType: SmartShapeKind;
    candidates: SmartShapeKind[];
    bounds: SmartShapeBounds;
    originalFreehandOp: VectorInkOp;
  } | null>(null);
  const [lassoPreviewPts, setLassoPreviewPts] = useState<Point2D[] | null>(null);
  const [lassoSelection, setLassoSelection] = useState<{
    questionId: string;
    pageIndex: number;
    opIndices: number[];
    elementIds: string[];
    bounds: SelectionBounds;
  } | null>(null);
  const [snapToRuler, setSnapToRuler] = useState<boolean>(true);
  const [rulerControlsHidden, setRulerControlsHidden] = useState<boolean>(false);
  const [activeSnapOverlay, setActiveSnapOverlay] = useState<GeoOverlayType | null>(null);
  const [pageElements, setPageElements] = useState<Record<string, PaperElement[]>>({});
  const [pageWordDocs, setPageWordDocs] = useState<Record<string, WordParagraphBlock[]>>({});
  const [selectedElementIds, setSelectedElementIds] = useState<string[]>([]);
  const selectedElementId =
    selectedElementIds.length > 0
      ? selectedElementIds[selectedElementIds.length - 1]
      : null;
  const setSelectedElementId = useCallback(
    (updater: string | null | ((prev: string | null) => string | null)) => {
      setSelectedElementIds((prevIds) => {
        const prevSingle =
          prevIds.length > 0 ? prevIds[prevIds.length - 1] : null;
        const next =
          typeof updater === 'function' ? updater(prevSingle) : updater;
        if (next === null) return [];
        return [next];
      });
    },
    []
  );
  const [multiSelectMode, setMultiSelectMode] = useState<boolean>(false);
  const [clipboardState, setClipboardState] = useState<PaperClipboardState>(
    INITIAL_PAPER_CLIPBOARD
  );
  const [formatPainterActive, setFormatPainterActive] = useState<boolean>(false);
  const [editingImageElementId, setEditingImageElementId] = useState<string | null>(null);
  const [textFont, setTextFont] = useState<KhmerFontId>('khmer-battambang');
  const [textSize, setTextSize] = useState<number>(16);
  const [fontSizeInput, setFontSizeInput] = useState<string>('16');
  const [wordSelection, setWordSelection] = useState<WordSelectionState>({
    fontFamily: 'khmer-battambang',
    fontSize: 16,
    color: '#0f172a',
    bold: false,
    italic: false,
    underline: false,
    align: 'left',
    lineHeight: DEFAULT_WORD_LINE_HEIGHT,
    listType: 'none',
    indent: 0,
  });
  const wordEditorRef = useRef<PaperWordEditorHandle | null>(null);
  const [showTableMenu, setShowTableMenu] = useState<boolean>(false);
  const [tableRowsInput, setTableRowsInput] = useState<number>(3);
  const [tableColsInput, setTableColsInput] = useState<number>(3);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const paperFileInputRef = useRef<HTMLInputElement | null>(null);

  // Interactive geometry overlays (scale locked to 1 for exact cm markings; length extendable)
  const [overlays, setOverlays] = useState<Record<GeoOverlayType, OverlayState>>({
    ruler: { open: false, x: 36, y: 36, rotation: 0, scale: 1, lengthCm: RULER_DEFAULT_CM },
    setsquare: {
      open: false,
      x: 560,
      y: 36,
      rotation: 0,
      scale: 1,
      lengthCm: SETSQUARE_DEFAULT_CM,
    },
    protractor: { open: false, x: 40, y: 220, rotation: 0, scale: 1 },
    frenchcurve: { open: false, x: 560, y: 260, rotation: 0, scale: 1 },
  });
  const [overlayOrder, setOverlayOrder] = useState<GeoOverlayType[]>([
    'ruler',
    'setsquare',
    'protractor',
    'frenchcurve',
  ]);

  // Canvas & pointer refs
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const canvasRectRef = useRef<DOMRect | null>(null);
  const snapDotRef = useRef<HTMLDivElement | null>(null);
  const logicalSizeRef = useRef<{ width: number; height: number }>({ width: 800, height: 560 });
  const backingScaleRef = useRef<number>(
    computeSafeBackingScale(800, 560, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1)
  );
  const pinchRafRef = useRef<number | null>(null);
  const pendingPinchZoomRef = useRef<{ zoom: number; pan: { x: number; y: number } } | null>(null);

  const isDrawingRef = useRef<boolean>(false);
  const hasMovedRef = useRef<boolean>(false);
  const lockedSnapRef = useRef<{ overlayType: GeoOverlayType; edgeId: string } | null>(null);
  const startPtRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastPtRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const batchAnchorRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const activeStrokeWidthRef = useRef<number>(4);
  const highlighterPtsRef = useRef<{ x: number; y: number }[][]>([]);
  const penClippedRef = useRef<boolean>(false);
  const snapshotRef = useRef<HTMLCanvasElement | null>(null);
  const undoStackRef = useRef<VectorUndoEntry[]>([]);
  const pageInkOpsRef = useRef<Record<string, Record<number, VectorInkOp[]>>>({});
  const pageSnapshotsRef = useRef<Record<string, Record<number, HTMLCanvasElement>>>({});
  const resumedDrawingsRef = useRef<Record<string, Record<number, string>>>({});
  const baseImageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const restoreRequestTokenRef = useRef<number>(0);
  const activeStrokeOpRef = useRef<VectorInkOp | null>(null);
  const activeFreehandSegRef = useRef<FreehandInkSegment | null>(null);
  const loadedSheetKeyRef = useRef<string | null>(null);

  // Draw-and-hold straight line & closed-loop smart shape recognition refs
  const smartShapeEnabledRef = useRef<boolean>(smartShapeEnabled);
  smartShapeEnabledRef.current = smartShapeEnabled;
  const smartRawPtsRef = useRef<SmartPoint2D[]>([]);
  const smartHoldTimerRef = useRef<number | null>(null);
  const smartHoldAnchorRef = useRef<SmartPoint2D>({ x: 0, y: 0 });
  const smartSnapModeRef = useRef<'none' | 'line' | 'closed'>('none');
  const smartSnapPayloadRef = useRef<{
    shapeType: SmartShapeKind;
    points: Point2D[];
    bounds: SmartShapeBounds;
  } | null>(null);

  // Freehand lasso selection & group drag-to-move / resize refs
  const lassoPtsRef = useRef<Point2D[]>([]);
  const lassoDragRef = useRef<{
    active: boolean;
    mode: 'move' | 'resize';
    anchor: Point2D;
    startPt: Point2D;
    origOps: VectorInkOp[];
    origElements: PaperElement[];
    origBounds: SelectionBounds;
    opIndices: number[];
    elementIds: string[];
    questionId: string;
    pageIndex: number;
    sheetKey: string;
    moved: boolean;
  } | null>(null);

  // Two-finger pinch-to-zoom & pan tracking (works even in Huawei Pen / Stylus Only mode)
  const activeTouchesRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStateRef = useRef<{
    dist0: number;
    zoom0: number;
    anchorX: number;
    anchorY: number;
  } | null>(null);

  // Ruler drag & resize refs
  const overlayDragRef = useRef<{
    type: GeoOverlayType | null;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ type: null, startX: 0, startY: 0, origX: 0, origY: 0 });

  const overlayResizeRef = useRef<{
    type: 'ruler' | 'setsquare' | null;
    startX: number;
    startY: number;
    origCm: number;
  }>({ type: null, startX: 0, startY: 0, origCm: RULER_DEFAULT_CM });

  const subjects = getUniqueSubjects(questions);
  const gradeLevels = getUniqueGradeLevels(questions);

  const candidateQuestions = useMemo(
    () =>
      filterQuestions(questions, {
        type: 'essay',
        subject,
        gradeLevel,
        categoryId,
        status: statusFilter,
        count: questions.length,
      }),
    [questions, subject, gradeLevel, categoryId, statusFilter]
  );

  const resizeCanvas = useCallback((): boolean => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return false;

    const rect = wrapper.getBoundingClientRect();
    const wrapperW = Math.max(320, Math.floor(rect.width || wrapper.clientWidth || 800));
    const wrapperH = Math.max(240, Math.floor(rect.height || wrapper.clientHeight || 560));

    const dims = resolvePaperDimensions(paperSizeRef.current, wrapperW, wrapperH);
    const logicalW = dims.logicalWidth;
    const logicalH = dims.logicalHeight;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const effectiveZoom = Math.max(1, dims.baseScale * paperZoomRef.current);
    const scale = computeSafeBackingScale(
      logicalW,
      logicalH,
      dpr,
      MAX_SAFE_CANVAS_DIM,
      effectiveZoom
    );
    const targetW = Math.round(logicalW * scale);
    const targetH = Math.round(logicalH * scale);

    logicalSizeRef.current = { width: logicalW, height: logicalH };
    backingScaleRef.current = scale;
    paperBaseScaleRef.current = dims.baseScale;
    setPaperBaseScale(dims.baseScale);
    setPaperLogicalSize((prev) =>
      prev.width === logicalW && prev.height === logicalH
        ? prev
        : { width: logicalW, height: logicalH }
    );
    setPaperPan((prevPan) =>
      clampPaperPan(
        prevPan,
        wrapperW,
        wrapperH,
        logicalW,
        logicalH,
        dims.baseScale * paperZoomRef.current
      )
    );

    const dimsChanged =
      canvas.width === 0 ||
      canvas.height === 0 ||
      Math.abs(canvas.width - targetW) >= 16 ||
      Math.abs(canvas.height - targetH) >= 16;

    if (!dimsChanged) {
      canvas.style.width = `${logicalW}px`;
      canvas.style.height = `${logicalH}px`;
      if (!ctxRef.current) {
        const ctx = getFast2DContext(canvas);
        if (ctx) {
          ctx.setTransform(scale, 0, 0, scale, 0, 0);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctxRef.current = ctx;
        }
      }
      return false;
    }

    canvas.width = targetW;
    canvas.height = targetH;
    canvas.style.width = `${logicalW}px`;
    canvas.style.height = `${logicalH}px`;

    const ctx = getFast2DContext(canvas);
    if (!ctx) return false;
    ctxRef.current = ctx;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    return true;
  }, []);

  const restorePageSnapshot = useCallback((questionId: string, pageIdx: number) => {
    const canvas = canvasRef.current;
    if (!canvas || canvas.width === 0 || canvas.height === 0) return;
    const ctx = ctxRef.current || getFast2DContext(canvas);
    if (!ctx) return;
    ctxRef.current = ctx;

    const ops = pageInkOpsRef.current[questionId]?.[pageIdx] || [];
    const savedDataUrl = resumedDrawingsRef.current[questionId]?.[pageIdx];
    const logicalW = logicalSizeRef.current.width;
    const logicalH = logicalSizeRef.current.height;
    const bScale = backingScaleRef.current;

    if (!savedDataUrl) {
      restoreRequestTokenRef.current += 1;
      replayVectorInkOpsOnCtx(
        ctx,
        canvas.width,
        canvas.height,
        logicalW,
        logicalH,
        bScale,
        ops,
        null
      );
      return;
    }

    const cachedImg = baseImageCacheRef.current.get(savedDataUrl);
    if (cachedImg && cachedImg.complete && cachedImg.naturalWidth > 0) {
      restoreRequestTokenRef.current += 1;
      replayVectorInkOpsOnCtx(
        ctx,
        canvas.width,
        canvas.height,
        logicalW,
        logicalH,
        bScale,
        ops,
        cachedImg
      );
      return;
    }

    const token = ++restoreRequestTokenRef.current;
    // Replay any vector ops immediately first while image finishes decoding
    replayVectorInkOpsOnCtx(
      ctx,
      canvas.width,
      canvas.height,
      logicalW,
      logicalH,
      bScale,
      ops,
      null
    );

    const img = new Image();
    img.onload = () => {
      baseImageCacheRef.current.set(savedDataUrl, img);
      if (restoreRequestTokenRef.current !== token) return;
      const targetCanvas = canvasRef.current;
      const targetCtx = targetCanvas
        ? ctxRef.current || getFast2DContext(targetCanvas)
        : null;
      if (!targetCanvas || !targetCtx) return;
      const latestOps = pageInkOpsRef.current[questionId]?.[pageIdx] || [];
      replayVectorInkOpsOnCtx(
        targetCtx,
        targetCanvas.width,
        targetCanvas.height,
        logicalSizeRef.current.width,
        logicalSizeRef.current.height,
        backingScaleRef.current,
        latestOps,
        img
      );
    };
    img.src = savedDataUrl;
  }, []);

  const clearCanvasSurface = useCallback((saveUndo = true) => {
    const canvas = canvasRef.current;
    if (!canvas || canvas.width === 0 || canvas.height === 0) return;
    const ctx = ctxRef.current || getFast2DContext(canvas);
    if (!ctx) return;

    const cur = latestPenRef.current;
    const activeQ = cur.sessionQuestions?.[cur.currentIndex];
    if (activeQ) {
      const prevOps = pageInkOpsRef.current[activeQ.id]?.[cur.activePageIndex] || [];
      const prevBaseUrl = resumedDrawingsRef.current[activeQ.id]?.[cur.activePageIndex];
      if (saveUndo && (prevOps.length > 0 || prevBaseUrl)) {
        if (undoStackRef.current.length >= MAX_UNDO_STEPS) undoStackRef.current.shift();
        undoStackRef.current.push({
          kind: 'restore-sheet',
          ops: [...prevOps],
          baseDataUrl: prevBaseUrl,
        });
      }
      if (pageInkOpsRef.current[activeQ.id]) {
        pageInkOpsRef.current[activeQ.id][cur.activePageIndex] = [];
      }
      if (resumedDrawingsRef.current[activeQ.id]) {
        delete resumedDrawingsRef.current[activeQ.id][cur.activePageIndex];
      }
      if (pageSnapshotsRef.current[activeQ.id]) {
        delete pageSnapshotsRef.current[activeQ.id][cur.activePageIndex];
      }
    }

    setSmartShapeAssist(null);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    ctx.setTransform(backingScaleRef.current, 0, 0, backingScaleRef.current, 0, 0);
  }, []);

  const saveCurrentPageSnapshot = useCallback((questionId: string, pageIdx: number) => {
    const canvas = canvasRef.current;
    if (!canvas || canvas.width === 0 || canvas.height === 0) return;
    const hasOps = (pageInkOpsRef.current[questionId]?.[pageIdx]?.length || 0) > 0;
    const hasBase = Boolean(resumedDrawingsRef.current[questionId]?.[pageIdx]);
    if (!hasOps && !hasBase) {
      if (pageSnapshotsRef.current[questionId]) {
        delete pageSnapshotsRef.current[questionId][pageIdx];
      }
      return;
    }
    const snap = cloneCanvasSnapshot(canvas);
    if (!snap) return;
    if (!pageSnapshotsRef.current[questionId]) {
      pageSnapshotsRef.current[questionId] = {};
    }
    pageSnapshotsRef.current[questionId][pageIdx] = snap;
  }, []);

  // Resize canvas when workspace activates, paperSize changes, or window resizes
  useEffect(() => {
    if (!sessionQuestions) return;
    const syncAndRestore = () => {
      resizeCanvas();
      const q = latestPenRef.current.sessionQuestions?.[latestPenRef.current.currentIndex];
      if (q) {
        restorePageSnapshot(q.id, latestPenRef.current.activePageIndex);
      }
    };
    const id = window.setTimeout(syncAndRestore, 40);
    window.addEventListener('resize', syncAndRestore);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('resize', syncAndRestore);
    };
  }, [sessionQuestions, paperSize, resizeCanvas, currentIndex, activePageIndex, restorePageSnapshot]);

  // Refit canvas dimensions cleanly when toggling Full-Page Lock or Hide/Show Toolbar
  useEffect(() => {
    if (!sessionQuestions) return;
    let rafId = 0;
    const timerId = window.setTimeout(() => {
      rafId = window.requestAnimationFrame(() => {
        if (resizeCanvas()) {
          const activeQ = latestPenRef.current.sessionQuestions?.[latestPenRef.current.currentIndex];
          if (activeQ) {
            restorePageSnapshot(activeQ.id, latestPenRef.current.activePageIndex);
          }
        }
      });
    }, 50);
    return () => {
      window.clearTimeout(timerId);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [sessionQuestions, pageLocked, fullScreenMode, toolbarHidden, resizeCanvas, restorePageSnapshot]);

  // Upgrade backing canvas resolution after zoom settles so ink stays razor-sharp at 150%-300% zoom
  useEffect(() => {
    if (!sessionQuestions) return;
    const timerId = window.setTimeout(() => {
      if (isDrawingRef.current) return;
      if (resizeCanvas()) {
        const activeQ = latestPenRef.current.sessionQuestions?.[latestPenRef.current.currentIndex];
        if (activeQ) {
          restorePageSnapshot(activeQ.id, latestPenRef.current.activePageIndex);
        }
      }
    }, 110);
    return () => window.clearTimeout(timerId);
  }, [sessionQuestions, paperZoom, paperBaseScale, resizeCanvas, restorePageSnapshot]);

  // Recover gracefully if browser resets GPU backing store on 2D canvas during prolonged zoom
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !sessionQuestions) return;

    const handleContextLost = (ev: Event) => {
      ev.preventDefault();
    };

    const handleContextRestored = () => {
      ctxRef.current = null;
      resizeCanvas();
      const activeQ = sessionQuestions[currentIndex];
      if (activeQ) {
        restorePageSnapshot(activeQ.id, activePageIndex);
      }
    };

    canvas.addEventListener('contextlost', handleContextLost);
    canvas.addEventListener('contextrestored', handleContextRestored);
    return () => {
      canvas.removeEventListener('contextlost', handleContextLost);
      canvas.removeEventListener('contextrestored', handleContextRestored);
    };
  }, [sessionQuestions, currentIndex, activePageIndex, resizeCanvas, restorePageSnapshot]);

  // Reset or restore sheet when question/page changes
  useEffect(() => {
    if (!sessionQuestions || !sessionQuestions[currentIndex]) return;
    const qId = sessionQuestions[currentIndex].id;
    const nextKey = `${qId}::${activePageIndex}`;
    if (loadedSheetKeyRef.current === nextKey) return;
    loadedSheetKeyRef.current = nextKey;
    undoStackRef.current = [];
    setSmartShapeAssist(null);
    const id = window.setTimeout(() => {
      resizeCanvas();
      restorePageSnapshot(qId, activePageIndex);
    }, 30);
    return () => window.clearTimeout(id);
  }, [sessionQuestions, currentIndex, activePageIndex, resizeCanvas, restorePageSnapshot]);

  // Pre-select Study vs General Work tab when launched from Dashboard shortcuts
  useEffect(() => {
    if (!entryModeRequest) return;
    if (!sessionQuestions) {
      setSetupMode(entryModeRequest.mode);
    }
    onClearEntryModeRequest?.();
  }, [entryModeRequest, sessionQuestions, onClearEntryModeRequest]);

  // Launch custom session when navigating from Mistakes Review
  useEffect(() => {
    if (!overrideSession || overrideSession.questions.length === 0) return;
    const mins = clampMinutes(minutesInput, 30, 180);
    pageInkOpsRef.current = {};
    pageSnapshotsRef.current = {};
    resumedDrawingsRef.current = {};
    undoStackRef.current = [];
    loadedSheetKeyRef.current = null;
    setPageCounts({});
    setPageElements({});
    setPageWordDocs({});
    setSelectedElementId(null);
    setActiveWorkspaceMode('study');
    setSetupMode('study');
    setPaperStyle('paper-exam');
    setPaperBackground(DEFAULT_PAPER_BACKGROUND);
    paperSizeRef.current = 'screen';
    setPaperSize('screen');
    setSessionQuestions(overrideSession.questions);
    setCurrentIndex(0);
    setActivePageIndex(0);
    setShowSolution(false);
    setEditingGeneralTitle(false);
    setPaperZoom(1);
    setPaperPan({ x: 0, y: 0 });
    setPageLocked(false);
    manualZoomUnlockedRef.current = false;
    zoomLockedRef.current = false;
    setZoomLocked(false);
    setFullScreenMode(true);
    setToolbarHidden(true);
    setShowEasyTouch(true);
    onStartTimer(mins, 'ហ្វឹកហាត់សរសេរ');
  }, [overrideSession]);

  const handleStart = () => {
    const mins = clampMinutes(minutesInput, 30, 180);
    let chosen: Question[] = [];

    if (selectionMode === 'manual') {
      const candidateMap = new Map(candidateQuestions.map((q) => [q.id, q]));
      chosen = selectedQuestionIds
        .map((id) => candidateMap.get(id))
        .filter((q): q is Question => Boolean(q));
      if (chosen.length === 0) {
        onNotify('សូមជ្រើសរើសលំហាត់យ៉ាងតិច ១ មុននឹងបើកក្តារសរសេរ!', 'warning');
        return;
      }
    } else {
      const count = Math.max(1, Math.min(50, parseInt(countInput, 10) || 5));
      chosen = filterQuestions(questions, {
        type: 'essay',
        subject,
        gradeLevel,
        categoryId,
        status: statusFilter,
        count,
      });
      if (chosen.length === 0) {
        onNotify('រកមិនឃើញលំហាត់សរសេរតាមលក្ខខណ្ឌនេះទេ!', 'warning');
        return;
      }
    }

    onClearOverride();
    onClearSavedDraft();
    pageInkOpsRef.current = {};
    pageSnapshotsRef.current = {};
    resumedDrawingsRef.current = {};
    undoStackRef.current = [];
    loadedSheetKeyRef.current = null;
    setPageCounts({});
    setPageElements({});
    setPageWordDocs({});
    setSelectedElementId(null);
    setActiveWorkspaceMode('study');
    setSetupMode('study');
    setPaperStyle('paper-exam');
    setPaperBackground(DEFAULT_PAPER_BACKGROUND);
    paperSizeRef.current = 'screen';
    setPaperSize('screen');
    setSessionQuestions(chosen);
    setCurrentIndex(0);
    setActivePageIndex(0);
    setShowSolution(false);
    setEditingGeneralTitle(false);
    setPaperZoom(1);
    setPaperPan({ x: 0, y: 0 });
    setPageLocked(false);
    manualZoomUnlockedRef.current = false;
    zoomLockedRef.current = false;
    setZoomLocked(false);
    setFullScreenMode(true);
    setToolbarHidden(true);
    setShowEasyTouch(true);
    onStartTimer(mins, 'ហ្វឹកហាត់សរសេរ');
  };

  const handleApplyGeneralPreset = (presetId: 'notes' | 'presentation' | 'sketch') => {
    const preset = GENERAL_WORK_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setGeneralPresetId(preset.id);
    setGeneralPaperStyle(preset.paperStyle);
    setGeneralPaperSize(preset.paperSize);
    setGeneralPagesInput(String(preset.initialPages));
    if (!generalTitleInput.trim()) {
      setGeneralTitleInput(preset.defaultTitle);
    }
  };

  const commitGeneralLibrary = useCallback(
    (nextLib: GeneralWorkLibraryState): boolean => {
      setGeneralLibrary(nextLib);
      const res = persistGeneralLibrary(nextLib);
      if (!res.ok) {
        onNotify(
          res.quotaExceeded
            ? 'ទំហំផ្ទុក Browser ពេញហើយ — សូមលុបឯកសារចាស់ៗខ្លះ ឬនាំចេញជា File ក្រដាស!'
            : 'មិនអាចរក្សាទុកថតឯកសារបានទេ',
          'warning'
        );
        return false;
      }
      return true;
    },
    [onNotify]
  );

  const handleCreateFolder = () => {
    const clean = newFolderNameInput.trim();
    if (!clean) {
      onNotify('សូមបញ្ចូលឈ្មោះ Folder ថ្មីជាមុនសិន', 'warning');
      return;
    }
    const { nextState, created } = createGeneralFolder(generalLibrary, {
      name: clean,
      color: newFolderColor,
    });
    if (commitGeneralLibrary(nextState)) {
      setSelectedFolderFilterId(created.id);
      setGeneralTargetFolderId(created.id);
      setNewFolderNameInput('');
      setShowNewFolderForm(false);
      onNotify(`បានបង្កើត Folder "${created.name}" ដោយជោគជ័យ!`, 'success');
    }
  };

  const handleConfirmRenameFolder = (folderId: string) => {
    const clean = renameFolderInput.trim();
    if (!clean) return;
    const nextState = renameGeneralFolder(generalLibrary, folderId, clean);
    if (commitGeneralLibrary(nextState)) {
      setRenamingFolderId(null);
      setRenameFolderInput('');
      onNotify(`បានប្តូរឈ្មោះ Folder ទៅជា "${clean}"`, 'success');
    }
  };

  const handleConfirmDeleteFolder = (folderId: string) => {
    const nextState = deleteGeneralFolder(generalLibrary, folderId);
    if (commitGeneralLibrary(nextState)) {
      if (selectedFolderFilterId === folderId) {
        setSelectedFolderFilterId('all');
      }
      if (generalTargetFolderId === folderId) {
        setGeneralTargetFolderId(DEFAULT_GENERAL_FOLDER_ID);
      }
      setConfirmDeleteFolderId(null);
      onNotify('បានលុប Folder ហើយផ្លាស់ទីឯកសារទៅថត "ទូទៅ" រួចរាល់', 'info');
    }
  };

  const handleMoveDocToFolder = (docId: string, nextFolderId: string) => {
    const nextState = moveGeneralDocument(generalLibrary, docId, nextFolderId);
    if (commitGeneralLibrary(nextState)) {
      const folderName =
        nextState.folders.find((f) => f.id === nextFolderId)?.name || 'ទូទៅ';
      onNotify(`បានផ្លាស់ទីឯកសារទៅ Folder "${folderName}"`, 'success');
    }
  };

  const handleDuplicateGeneralDoc = (docId: string) => {
    const { nextState, duplicated } = duplicateGeneralDocument(generalLibrary, docId);
    if (!duplicated) return;
    if (commitGeneralLibrary(nextState)) {
      onNotify(`បានចម្លងឯកសារ "${duplicated.title}"`, 'success');
    }
  };

  const handleConfirmDeleteGeneralDoc = (docId: string) => {
    const nextState = deleteGeneralDocument(generalLibrary, docId);
    if (commitGeneralLibrary(nextState)) {
      if (activeGeneralDocId === docId) setActiveGeneralDocId(null);
      setConfirmDeleteDocId(null);
      onNotify('បានលុបឯកសារចេញពី Folder រួចរាល់', 'info');
    }
  };

  const handleOpenSavedGeneralDoc = (doc: GeneralWorkDocument) => {
    const draft = doc.session;
    const restoredDocs =
      draft.generalDocuments && draft.generalDocuments.length > 0
        ? draft.generalDocuments
        : draft.questionIds.map((id, idx) =>
            createGeneralWorkSection({
              id,
              title: idx === 0 ? doc.title : undefined,
              sectionNumber: idx + 1,
            })
          );
    if (restoredDocs.length === 0) return;

    const safeIdx = Math.max(
      0,
      Math.min(draft.currentIndex ?? 0, restoredDocs.length - 1)
    );
    onClearOverride();
    onStopAndHideTimer();
    pageInkOpsRef.current = {};
    pageSnapshotsRef.current = {};
    resumedDrawingsRef.current = draft.pageDrawings
      ? JSON.parse(JSON.stringify(draft.pageDrawings))
      : {};
    undoStackRef.current = [];
    loadedSheetKeyRef.current = null;
    setPageCounts(draft.pageCounts ? { ...draft.pageCounts } : {});
    setPageElements(
      draft.pageElements ? JSON.parse(JSON.stringify(draft.pageElements)) : {}
    );
    setPageWordDocs(
      draft.pageWordDocs ? JSON.parse(JSON.stringify(draft.pageWordDocs)) : {}
    );
    setSelectedElementIds([]);
    setMultiSelectMode(false);
    setFormatPainterActive(false);
    activeGeneralDocIdRef.current = doc.id;
    setActiveGeneralDocId(doc.id);
    setGeneralTargetFolderId(doc.folderId || DEFAULT_GENERAL_FOLDER_ID);
    setActiveWorkspaceMode('general');
    setSetupMode('general');
    setPaperStyle(draft.paperStyle || 'paper-lined');
    setPaperBackground(sanitizePaperBackgroundConfig(draft.paperBackground));
    paperSizeRef.current = draft.paperSize || 'screen';
    setPaperSize(draft.paperSize || 'screen');
    setSessionQuestions(restoredDocs);
    setCurrentIndex(safeIdx);
    setActivePageIndex(draft.activePageIndex || 0);
    setShowSolution(false);
    setEditingGeneralTitle(false);
    setPaperZoom(1);
    setPaperPan({ x: 0, y: 0 });
    setPageLocked(false);
    manualZoomUnlockedRef.current = false;
    zoomLockedRef.current = false;
    setZoomLocked(false);
    setFullScreenMode(true);
    setToolbarHidden(true);
    setShowEasyTouch(true);
  };

  const handleStartGeneral = () => {
    const preset = GENERAL_WORK_PRESETS.find((p) => p.id === generalPresetId);
    const chosenTitle =
      generalTitleInput.trim() || preset?.defaultTitle || 'ឯកសារការងារទូទៅ';
    const workspace = createGeneralWorkWorkspace({
      title: chosenTitle,
      initialPages: generalPagesInput,
      paperStyle: generalPaperStyle,
      paperSize: generalPaperSize,
    });

    const initialSession: SavedPenSession = {
      mode: 'pen_general',
      workspaceMode: 'general',
      folderId: generalTargetFolderId,
      questionIds: workspace.documents.map((q) => q.id),
      generalDocuments: workspace.documents,
      generalTitle: chosenTitle,
      currentIndex: 0,
      showSolution: false,
      pageCounts: { ...workspace.pageCounts },
      activePageIndex: 0,
      paperStyle: workspace.paperStyle,
      paperSize: workspace.paperSize,
      remainingSeconds: 1800,
      savedAtMs: Date.now(),
    };

    const { nextState, savedDoc } = saveDocumentToGeneralLibrary(generalLibrary, {
      folderId: generalTargetFolderId,
      title: chosenTitle,
      presetId: generalPresetId,
      session: initialSession,
    });
    commitGeneralLibrary(nextState);
    activeGeneralDocIdRef.current = savedDoc.id;
    setActiveGeneralDocId(savedDoc.id);

    onClearOverride();
    onClearSavedGeneralDraft?.();
    onStopAndHideTimer();
    pageInkOpsRef.current = {};
    pageSnapshotsRef.current = {};
    resumedDrawingsRef.current = {};
    undoStackRef.current = [];
    loadedSheetKeyRef.current = null;
    setPageCounts(workspace.pageCounts);
    setPageElements({});
    setPageWordDocs({});
    setSelectedElementIds([]);
    setMultiSelectMode(false);
    setFormatPainterActive(false);
    setActiveWorkspaceMode('general');
    setSetupMode('general');
    setPaperStyle(workspace.paperStyle);
    setPaperBackground(DEFAULT_PAPER_BACKGROUND);
    paperSizeRef.current = workspace.paperSize;
    setPaperSize(workspace.paperSize);
    setSessionQuestions(workspace.documents);
    setCurrentIndex(0);
    setActivePageIndex(0);
    setShowSolution(false);
    setEditingGeneralTitle(false);
    setPaperZoom(1);
    setPaperPan({ x: 0, y: 0 });
    setPageLocked(false);
    manualZoomUnlockedRef.current = false;
    zoomLockedRef.current = false;
    setZoomLocked(false);
    setFullScreenMode(true);
    setToolbarHidden(true);
    setShowEasyTouch(true);
  };

  const latestPenRef = useRef({
    sessionQuestions,
    currentIndex,
    showSolution,
    pageCounts,
    activePageIndex,
    paperStyle,
    paperSize,
    paperBackground,
    pageElements,
    pageWordDocs,
    activeWorkspaceMode,
    generalTargetFolderId,
    activeGeneralDocId,
  });
  latestPenRef.current = {
    sessionQuestions,
    currentIndex,
    showSolution,
    pageCounts,
    activePageIndex,
    paperStyle,
    paperSize,
    paperBackground,
    pageElements,
    pageWordDocs,
    activeWorkspaceMode,
    generalTargetFolderId,
    activeGeneralDocId,
  };
  activeGeneralDocIdRef.current = activeGeneralDocId;

  const exitImmediately = useCallback(() => {
    onStopAndHideTimer();
    onClearOverride();
    setSessionQuestions(null);
    setPageLocked(false);
    setFullScreenMode(false);
    setZoomLocked(false);
    setToolbarHidden(false);
    setShowEasyTouch(false);
    setEasyTouchPointerMode(false);
    setEasyTouchPointerPos(null);
    setShowExportModal(false);
    setShowDocSwitcherModal(false);
    setSlideshowOpen(false);
    setEditingQuestion(null);
    setEditingGeneralTitle(false);
    setShowTableMenu(false);
    setSelectedElementIds([]);
    setMultiSelectMode(false);
    setFormatPainterActive(false);
    setPaperBackground(DEFAULT_PAPER_BACKGROUND);
    activeGeneralDocIdRef.current = null;
    setActiveGeneralDocId(null);
    setGeneralLibrary(loadGeneralLibrary());
    loadedSheetKeyRef.current = null;
    pageInkOpsRef.current = {};
    pageSnapshotsRef.current = {};
    resumedDrawingsRef.current = {};
    undoStackRef.current = [];
  }, [onStopAndHideTimer, onClearOverride]);

  // Lock outer document scrolling when Fullscreen / Full-Page Lock is active while writing & allow Escape exit
  useEffect(() => {
    if (!sessionQuestions || !(pageLocked || fullScreenMode)) return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevOverscroll = body.style.overscrollBehavior;

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    body.style.overscrollBehavior = 'none';

    const preventWheel = (ev: WheelEvent) => {
      ev.preventDefault();
    };
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      if (
        showExportModal ||
        showDocSwitcherModal ||
        slideshowOpen ||
        editingQuestion ||
        editingGeneralTitle
      ) {
        return;
      }
      const target = ev.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const cur = latestPenRef.current;
      const activeQ = cur.sessionQuestions?.[cur.currentIndex];
      if (activeQ) {
        saveCurrentPageSnapshot(activeQ.id, cur.activePageIndex);
      }
      const wasLocked = pageLockedRef.current;
      setPageLocked(false);
      setFullScreenMode(false);
      setToolbarHidden(false);
      onNotify(
        wasLocked
          ? 'បានដោះសោរទំព័រពេញ & ត្រឡប់មកទំហំធម្មតា'
          : 'បានចេញពីអេក្រង់ពេញ & ត្រឡប់មកទំហំធម្មតា',
        'info'
      );
    };
    window.addEventListener('wheel', preventWheel, { passive: false });
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      body.style.overscrollBehavior = prevOverscroll;
      window.removeEventListener('wheel', preventWheel);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [
    sessionQuestions,
    pageLocked,
    fullScreenMode,
    showExportModal,
    showDocSwitcherModal,
    slideshowOpen,
    editingQuestion,
    editingGeneralTitle,
    saveCurrentPageSnapshot,
    onNotify,
  ]);

  useEffect(() => {
    if (!sessionQuestions) {
      onActiveSessionChange(null);
      return;
    }
    const handleMode: SessionMode =
      activeWorkspaceMode === 'general' ? 'pen_general' : 'pen';
    onActiveSessionChange({
      mode: handleMode,
      buildDraft: (remainingSeconds: number) => {
        const cur = latestPenRef.current;
        if (!cur.sessionQuestions || cur.sessionQuestions.length === 0) return null;
        const activeQ = cur.sessionQuestions[cur.currentIndex];
        if (activeQ) {
          saveCurrentPageSnapshot(activeQ.id, cur.activePageIndex);
        }

        const pageDrawings: Record<string, Record<number, string>> = {};

        // Start from any previously resumed drawings not yet rasterized onto the canvas
        for (const [qId, pages] of Object.entries(resumedDrawingsRef.current)) {
          pageDrawings[qId] = { ...pages };
        }

        for (const [qId, pages] of Object.entries(pageSnapshotsRef.current)) {
          if (!pageDrawings[qId]) pageDrawings[qId] = {};
          for (const [pIdxStr, snapCanvas] of Object.entries(pages)) {
            if (!snapCanvas) continue;
            try {
              pageDrawings[qId][Number(pIdxStr)] = snapCanvas.toDataURL('image/png');
            } catch {
              // Ignore canvas export errors
            }
          }
        }

        const isGeneral = cur.activeWorkspaceMode === 'general';
        return {
          mode: isGeneral ? 'pen_general' : 'pen',
          workspaceMode: cur.activeWorkspaceMode,
          questionIds: cur.sessionQuestions.map((q) => q.id),
          ...(isGeneral
            ? {
                generalDocuments: cur.sessionQuestions,
                generalTitle: cur.sessionQuestions[0]?.question,
                folderId: cur.generalTargetFolderId,
                generalDocId:
                  activeGeneralDocIdRef.current || cur.activeGeneralDocId || undefined,
              }
            : {}),
          currentIndex: cur.currentIndex,
          showSolution: cur.showSolution,
          pageCounts: { ...cur.pageCounts },
          activePageIndex: cur.activePageIndex,
          paperStyle: cur.paperStyle,
          paperSize: cur.paperSize,
          ...(cur.paperBackground.presetId !== 'default'
            ? { paperBackground: cur.paperBackground }
            : {}),
          pageDrawings: Object.keys(pageDrawings).length > 0 ? pageDrawings : undefined,
          pageElements:
            Object.keys(cur.pageElements).length > 0 ? cur.pageElements : undefined,
          pageWordDocs:
            Object.keys(cur.pageWordDocs).length > 0 ? cur.pageWordDocs : undefined,
          remainingSeconds: Math.max(1, Math.floor(remainingSeconds)),
          savedAtMs: Date.now(),
        };
      },
      exitNow: exitImmediately,
    });
  }, [
    sessionQuestions,
    activeWorkspaceMode,
    onActiveSessionChange,
    exitImmediately,
    saveCurrentPageSnapshot,
  ]);

  const handleSaveCurrentGeneralDocToFolder = useCallback(
    (asNewCopy = false) => {
      const cur = latestPenRef.current;
      if (
        !cur.sessionQuestions ||
        cur.sessionQuestions.length === 0 ||
        cur.activeWorkspaceMode !== 'general'
      ) {
        return;
      }
      const activeQ = cur.sessionQuestions[cur.currentIndex];
      if (activeQ) {
        saveCurrentPageSnapshot(activeQ.id, cur.activePageIndex);
      }

      const pageDrawings: Record<string, Record<number, string>> = {};
      for (const [qId, pages] of Object.entries(resumedDrawingsRef.current)) {
        pageDrawings[qId] = { ...pages };
      }
      for (const [qId, pages] of Object.entries(pageSnapshotsRef.current)) {
        if (!pageDrawings[qId]) pageDrawings[qId] = {};
        for (const [pIdxStr, snapCanvas] of Object.entries(pages)) {
          if (!snapCanvas) continue;
          try {
            pageDrawings[qId][Number(pIdxStr)] = snapCanvas.toDataURL('image/png');
          } catch {
            // Ignore canvas export errors
          }
        }
      }

      const baseTitle = cur.sessionQuestions[0]?.question || 'ឯកសារការងារទូទៅ';
      const targetTitle = asNewCopy ? `${baseTitle} (ច្បាប់ថ្មី)` : baseTitle;
      const snapshotSession: SavedPenSession = {
        mode: 'pen_general',
        workspaceMode: 'general',
        folderId: cur.generalTargetFolderId,
        generalDocId: asNewCopy ? undefined : cur.activeGeneralDocId || undefined,
        questionIds: cur.sessionQuestions.map((q) => q.id),
        generalDocuments: cur.sessionQuestions,
        generalTitle: targetTitle,
        currentIndex: cur.currentIndex,
        showSolution: cur.showSolution,
        pageCounts: { ...cur.pageCounts },
        activePageIndex: cur.activePageIndex,
        paperStyle: cur.paperStyle,
        paperSize: cur.paperSize,
        ...(cur.paperBackground.presetId !== 'default'
          ? { paperBackground: cur.paperBackground }
          : {}),
        pageDrawings: Object.keys(pageDrawings).length > 0 ? pageDrawings : undefined,
        pageElements:
          Object.keys(cur.pageElements).length > 0 ? cur.pageElements : undefined,
        pageWordDocs:
          Object.keys(cur.pageWordDocs).length > 0 ? cur.pageWordDocs : undefined,
        remainingSeconds: 1800,
        savedAtMs: Date.now(),
      };

      const latestLib = loadGeneralLibrary();
      const { nextState, savedDoc } = saveDocumentToGeneralLibrary(latestLib, {
        docId: asNewCopy ? undefined : cur.activeGeneralDocId,
        folderId: cur.generalTargetFolderId,
        title: targetTitle,
        session: snapshotSession,
      });

      if (commitGeneralLibrary(nextState)) {
        activeGeneralDocIdRef.current = savedDoc.id;
        setActiveGeneralDocId(savedDoc.id);
        const folderName =
          nextState.folders.find((f) => f.id === savedDoc.folderId)?.name || 'ទូទៅ';
        onNotify(
          `បានរក្សាទុក "${savedDoc.title}" ក្នុង Folder "${folderName}" រួចរាល់!`,
          'success'
        );
      }
    },
    [saveCurrentPageSnapshot, commitGeneralLibrary, onNotify]
  );

  const persistGeneralDocSilently = useCallback(() => {
    const cur = latestPenRef.current;
    if (
      !cur.sessionQuestions ||
      cur.sessionQuestions.length === 0 ||
      cur.activeWorkspaceMode !== 'general'
    ) {
      return;
    }
    const activeQ = cur.sessionQuestions[cur.currentIndex];
    if (activeQ) {
      saveCurrentPageSnapshot(activeQ.id, cur.activePageIndex);
    }

    const pageDrawings: Record<string, Record<number, string>> = {};
    for (const [qId, pages] of Object.entries(resumedDrawingsRef.current)) {
      pageDrawings[qId] = { ...pages };
    }
    for (const [qId, pages] of Object.entries(pageSnapshotsRef.current)) {
      if (!pageDrawings[qId]) pageDrawings[qId] = {};
      for (const [pIdxStr, snapCanvas] of Object.entries(pages)) {
        if (!snapCanvas) continue;
        try {
          pageDrawings[qId][Number(pIdxStr)] = snapCanvas.toDataURL('image/png');
        } catch {
          // Ignore canvas export errors
        }
      }
    }

    const targetTitle = cur.sessionQuestions[0]?.question || 'ឯកសារការងារទូទៅ';
    const docId = activeGeneralDocIdRef.current || cur.activeGeneralDocId || undefined;
    const snapshotSession: SavedPenSession = {
      mode: 'pen_general',
      workspaceMode: 'general',
      folderId: cur.generalTargetFolderId,
      generalDocId: docId,
      questionIds: cur.sessionQuestions.map((q) => q.id),
      generalDocuments: cur.sessionQuestions,
      generalTitle: targetTitle,
      currentIndex: cur.currentIndex,
      showSolution: cur.showSolution,
      pageCounts: { ...cur.pageCounts },
      activePageIndex: cur.activePageIndex,
      paperStyle: cur.paperStyle,
      paperSize: cur.paperSize,
      ...(cur.paperBackground.presetId !== 'default'
        ? { paperBackground: cur.paperBackground }
        : {}),
      pageDrawings: Object.keys(pageDrawings).length > 0 ? pageDrawings : undefined,
      pageElements:
        Object.keys(cur.pageElements).length > 0 ? cur.pageElements : undefined,
      pageWordDocs:
        Object.keys(cur.pageWordDocs).length > 0 ? cur.pageWordDocs : undefined,
      remainingSeconds: 1800,
      savedAtMs: Date.now(),
    };

    const latestLib = loadGeneralLibrary();
    const { nextState, savedDoc } = saveDocumentToGeneralLibrary(latestLib, {
      docId,
      folderId: cur.generalTargetFolderId,
      title: targetTitle,
      session: snapshotSession,
    });
    if (persistGeneralLibrary(nextState)) {
      activeGeneralDocIdRef.current = savedDoc.id;
      if (cur.activeGeneralDocId !== savedDoc.id) {
        setActiveGeneralDocId(savedDoc.id);
      }
    }
  }, [saveCurrentPageSnapshot]);

  const handleOpenDocSwitcher = useCallback(() => {
    const cur = latestPenRef.current;
    if (cur.sessionQuestions && cur.activeWorkspaceMode === 'general') {
      persistGeneralDocSilently();
    }
    setGeneralLibrary(loadGeneralLibrary());
    setShowDocSwitcherModal(true);
  }, [persistGeneralDocSilently]);

  const handleQuickSwitchGeneralDoc = (doc: GeneralWorkDocument) => {
    if (activeWorkspaceMode === 'general' && doc.id !== activeGeneralDocId) {
      persistGeneralDocSilently();
    }
    const latestLib = loadGeneralLibrary();
    const freshDoc = latestLib.documents.find((d) => d.id === doc.id) || doc;
    setGeneralLibrary(latestLib);
    setShowDocSwitcherModal(false);
    handleOpenSavedGeneralDoc(freshDoc);
    onNotify(`បានបើកឯកសារ "${freshDoc.title}"`, 'success');
  };

  const handleQuickCreateNewGeneralDoc = (title?: string, folderId?: string) => {
    if (activeWorkspaceMode === 'general') {
      persistGeneralDocSilently();
    }
    const targetFolder = folderId || generalTargetFolderId || DEFAULT_GENERAL_FOLDER_ID;
    const chosenTitle = (title || '').trim() || 'ឯកសារការងារទូទៅថ្មី';
    const workspace = createGeneralWorkWorkspace({
      title: chosenTitle,
      initialPages: 1,
      paperStyle: 'paper-lined',
      paperSize: 'screen',
    });
    const initialSession: SavedPenSession = {
      mode: 'pen_general',
      workspaceMode: 'general',
      folderId: targetFolder,
      questionIds: workspace.documents.map((q) => q.id),
      generalDocuments: workspace.documents,
      generalTitle: chosenTitle,
      currentIndex: 0,
      showSolution: false,
      pageCounts: { ...workspace.pageCounts },
      activePageIndex: 0,
      paperStyle: workspace.paperStyle,
      paperSize: workspace.paperSize,
      remainingSeconds: 1800,
      savedAtMs: Date.now(),
    };
    const latestLib = loadGeneralLibrary();
    const { nextState, savedDoc } = saveDocumentToGeneralLibrary(latestLib, {
      folderId: targetFolder,
      title: chosenTitle,
      presetId: 'notes',
      session: initialSession,
    });
    if (commitGeneralLibrary(nextState)) {
      setShowDocSwitcherModal(false);
      handleOpenSavedGeneralDoc(savedDoc);
      onNotify(`បានបង្កើតឯកសារថ្មី "${savedDoc.title}"`, 'success');
    }
  };

  useEffect(() => {
    if (!sessionQuestions || activeWorkspaceMode !== 'general') return;
    const timer = window.setTimeout(() => {
      persistGeneralDocSilently();
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [
    sessionQuestions,
    activeWorkspaceMode,
    currentIndex,
    activePageIndex,
    pageCounts,
    pageElements,
    pageWordDocs,
    paperStyle,
    paperSize,
    paperBackground,
    generalTargetFolderId,
    persistGeneralDocSilently,
  ]);

  useEffect(() => {
    if (!sessionQuestions || activeWorkspaceMode !== 'general') return;
    const handleUnloadSave = () => {
      persistGeneralDocSilently();
    };
    window.addEventListener('pagehide', handleUnloadSave);
    window.addEventListener('beforeunload', handleUnloadSave);
    return () => {
      window.removeEventListener('pagehide', handleUnloadSave);
      window.removeEventListener('beforeunload', handleUnloadSave);
    };
  }, [sessionQuestions, activeWorkspaceMode, persistGeneralDocSilently]);

  useEffect(() => {
    return () => onActiveSessionChange(null);
  }, [onActiveSessionChange]);

  const handleResumeDraft = () => {
    if (!savedDraft) return;
    const restored = resolveSavedQuestions(savedDraft.questionIds, questions);
    if (restored.length === 0) {
      onClearSavedDraft();
      onNotify('លំហាត់សរសេរដែលបានរក្សាទុកមិនមាននៅក្នុងឃ្លាំងទៀតទេ', 'warning');
      return;
    }
    const safeIdx = Math.min(savedDraft.currentIndex, restored.length - 1);
    const secs = Math.max(1, savedDraft.remainingSeconds);
    const mins = Math.max(1, Math.ceil(secs / 60));
    onClearOverride();
    onClearSavedDraft();
    pageInkOpsRef.current = {};
    pageSnapshotsRef.current = {};
    resumedDrawingsRef.current = savedDraft.pageDrawings || {};
    undoStackRef.current = [];
    loadedSheetKeyRef.current = null;
    setPageCounts(savedDraft.pageCounts || {});
    setPageElements(savedDraft.pageElements || {});
    setPageWordDocs(savedDraft.pageWordDocs || {});
    setSelectedElementId(null);
    setActiveWorkspaceMode('study');
    setSetupMode('study');
    setPaperStyle(savedDraft.paperStyle || 'paper-exam');
    setPaperBackground(sanitizePaperBackgroundConfig(savedDraft.paperBackground));
    paperSizeRef.current = savedDraft.paperSize || 'screen';
    setPaperSize(savedDraft.paperSize || 'screen');
    setSessionQuestions(restored);
    setCurrentIndex(safeIdx);
    setActivePageIndex(savedDraft.activePageIndex || 0);
    setShowSolution(Boolean(savedDraft.showSolution));
    setEditingGeneralTitle(false);
    setPaperZoom(1);
    setPaperPan({ x: 0, y: 0 });
    setPageLocked(false);
    manualZoomUnlockedRef.current = false;
    zoomLockedRef.current = false;
    setZoomLocked(false);
    setFullScreenMode(true);
    setToolbarHidden(true);
    setShowEasyTouch(true);
    onStartTimer(mins, 'ហ្វឹកហាត់សរសេរ', secs);
  };

  const handleResumeGeneralDraft = () => {
    if (!savedGeneralDraft) return;
    const restoredDocs =
      savedGeneralDraft.generalDocuments && savedGeneralDraft.generalDocuments.length > 0
        ? savedGeneralDraft.generalDocuments
        : savedGeneralDraft.questionIds.map((id, idx) =>
            createGeneralWorkSection({
              id,
              title:
                idx === 0
                  ? savedGeneralDraft.generalTitle || 'ឯកសារការងារទូទៅ'
                  : undefined,
              sectionNumber: idx + 1,
            })
          );
    if (restoredDocs.length === 0) {
      onClearSavedGeneralDraft?.();
      return;
    }
    const safeIdx = Math.max(
      0,
      Math.min(savedGeneralDraft.currentIndex, restoredDocs.length - 1)
    );
    onClearOverride();
    onClearSavedGeneralDraft?.();
    onStopAndHideTimer();
    pageInkOpsRef.current = {};
    pageSnapshotsRef.current = {};
    resumedDrawingsRef.current = savedGeneralDraft.pageDrawings || {};
    undoStackRef.current = [];
    loadedSheetKeyRef.current = null;
    setPageCounts(savedGeneralDraft.pageCounts || {});
    setPageElements(savedGeneralDraft.pageElements || {});
    setPageWordDocs(savedGeneralDraft.pageWordDocs || {});
    setSelectedElementId(null);
    setGeneralTargetFolderId(
      savedGeneralDraft.folderId || DEFAULT_GENERAL_FOLDER_ID
    );
    setActiveGeneralDocId(savedGeneralDraft.generalDocId || null);
    setActiveWorkspaceMode('general');
    setSetupMode('general');
    setPaperStyle(savedGeneralDraft.paperStyle || 'paper-lined');
    setPaperBackground(sanitizePaperBackgroundConfig(savedGeneralDraft.paperBackground));
    paperSizeRef.current = savedGeneralDraft.paperSize || 'screen';
    setPaperSize(savedGeneralDraft.paperSize || 'screen');
    setSessionQuestions(restoredDocs);
    setCurrentIndex(safeIdx);
    setActivePageIndex(savedGeneralDraft.activePageIndex || 0);
    setShowSolution(false);
    setEditingGeneralTitle(false);
    setPaperZoom(1);
    setPaperPan({ x: 0, y: 0 });
    setPageLocked(false);
    manualZoomUnlockedRef.current = false;
    zoomLockedRef.current = false;
    setZoomLocked(false);
    setFullScreenMode(true);
    setToolbarHidden(true);
    setShowEasyTouch(true);
  };

  const handleExit = () => {
    onRequestExitSession();
  };

  const handleTogglePageLock = () => {
    const activeQ = sessionQuestions?.[currentIndex];
    if (activeQ) {
      saveCurrentPageSnapshot(activeQ.id, activePageIndex);
    }
    if (pageLockedRef.current || fullScreenModeRef.current) {
      const wasLocked = pageLockedRef.current;
      setPageLocked(false);
      setFullScreenMode(false);
      setToolbarHidden(false);
      onNotify(
        wasLocked
          ? 'បានដោះសោរទំព័រ & ត្រឡប់មកទំហំធម្មតា'
          : 'បានចេញពីអេក្រង់ពេញ & ត្រឡប់មកទំហំធម្មតា',
        'info'
      );
    } else {
      setPageLocked(true);
      setFullScreenMode(true);
      onNotify('បានចាក់សោរទំព័រ & បើកទំព័រពេញ', 'success');
    }
  };

  const handleToggleToolbarHidden = () => {
    const activeQ = sessionQuestions?.[currentIndex];
    if (activeQ) {
      saveCurrentPageSnapshot(activeQ.id, activePageIndex);
    }
    const next = !toolbarHidden;
    setToolbarHidden(next);
    if (next) {
      setShowEasyTouch(true);
      setFullScreenMode(true);
    }
  };

  const handleToggleEasyTouch = () => {
    const next = !showEasyTouch;
    setShowEasyTouch(next);
    if (!next) {
      if (toolbarHidden) setToolbarHidden(false);
      if (!pageLockedRef.current && fullScreenModeRef.current) {
        setFullScreenMode(false);
      }
      setEasyTouchPointerMode(false);
      setEasyTouchPointerPos(null);
    }
  };

  const handleChangeEasyTouchLogoId = (nextId: EasyTouchLogoId) => {
    setEasyTouchLogoId(nextId);
    saveEasyTouchLogo(nextId);
  };

  const handleChangeEasyTouchLogoSize = (nextSize: number) => {
    setEasyTouchLogoSize(nextSize);
    saveEasyTouchSize(nextSize);
  };

  const handleToggleEasyTouchNoRing = () => {
    const next = !easyTouchNoRing;
    setEasyTouchNoRing(next);
    saveEasyTouchNoRing(next);
  };

  const handleChangeEasyTouchBgColor = (nextColor: string) => {
    setEasyTouchBgColor(nextColor);
    saveEasyTouchBgColor(nextColor);
  };

  const handleChangeEasyTouchBorderColor = (nextColor: string) => {
    setEasyTouchBorderColor(nextColor);
    saveEasyTouchBorderColor(nextColor);
  };

  const spawnPointerRipple = useCallback(
    (pos: { x: number; y: number; touchAnchor?: boolean }) => {
      const tipHotspot = getEasyTouchLogoHotspot(easyTouchLogoId, easyTouchNoRing);
      const anchorHotspot = pos.touchAnchor ? getEasyTouchTouchDragHotspot() : tipHotspot;
      const leftPx = Math.round(pos.x - easyTouchLogoSize * anchorHotspot.xRatio);
      const topPx = Math.round(pos.y - easyTouchLogoSize * anchorHotspot.yRatio);
      const tipX = leftPx + easyTouchLogoSize * tipHotspot.xRatio;
      const tipY = topPx + easyTouchLogoSize * tipHotspot.yRatio;
      const id = ++pointerRippleSeqRef.current;
      setPointerRipples((prev) => [...prev.slice(-3), { id, x: tipX, y: tipY }]);
    },
    [easyTouchLogoId, easyTouchNoRing, easyTouchLogoSize]
  );

  const exitEasyTouchPointerMode = useCallback(() => {
    easyTouchPointerModeRef.current = false;
    easyTouchPointerPosRef.current = null;
    pointerLogoTapRef.current = { activeDown: null, lastTap: null };
    setEasyTouchPointerMode(false);
    setEasyTouchPointerPos(null);
    setPointerRipples([]);
  }, []);

  const handleToggleEasyTouchPointerMode = () => {
    const next = !easyTouchPointerModeRef.current;
    if (next) {
      setSelectedElementId(null);
      const wrapper = wrapperRef.current;
      const initialPos = {
        x: wrapper ? Math.round(wrapper.clientWidth / 2) : 200,
        y: wrapper ? Math.round(wrapper.clientHeight / 2) : 200,
        pressing: false,
      };
      easyTouchPointerModeRef.current = true;
      easyTouchPointerPosRef.current = initialPos;
      pointerLogoTapRef.current = { activeDown: null, lastTap: null };
      setEasyTouchPointerMode(true);
      setEasyTouchPointerPos(initialPos);
    } else {
      exitEasyTouchPointerMode();
    }
  };

  const handleToggleZoomLock = () => {
    const next = !zoomLockedRef.current;
    manualZoomUnlockedRef.current = !next;
    zoomLockedRef.current = next;
    setZoomLocked(next);
    onNotify(
      next
        ? 'បានចាក់សោរការពង្រីកបង្រួមពេលសរសេរ'
        : 'បានដោះសោរការពង្រីកបង្រួម',
      next ? 'success' : 'info'
    );
  };

  const switchQuestion = (nextIdx: number) => {
    if (!sessionQuestions || !canModifyPageStructure(pageLocked)) return;
    const currentQ = sessionQuestions[currentIndex];
    if (currentQ) {
      saveCurrentPageSnapshot(currentQ.id, activePageIndex);
    }
    setShowSolution(false);
    setEditingGeneralTitle(false);
    setSelectedElementId(null);
    setShowTableMenu(false);
    setCurrentIndex(nextIdx);
    setActivePageIndex(0);
  };

  const handleAddGeneralSection = () => {
    if (!sessionQuestions || activeWorkspaceMode !== 'general') return;
    if (!canModifyPageStructure(pageLocked)) return;
    const currentQ = sessionQuestions[currentIndex];
    if (currentQ) {
      saveCurrentPageSnapshot(currentQ.id, activePageIndex);
    }
    const nextNum = sessionQuestions.length + 1;
    const nextSection = createGeneralWorkSection({ sectionNumber: nextNum });
    setPageCounts((prev) => ({ ...prev, [nextSection.id]: 1 }));
    setSessionQuestions((prev) => (prev ? [...prev, nextSection] : [nextSection]));
    setEditingGeneralTitle(false);
    setSelectedElementId(null);
    setShowTableMenu(false);
    setCurrentIndex(nextNum - 1);
    setActivePageIndex(0);
    onNotify(`បានបន្ថែមផ្នែកការងារទី ${nextNum}`, 'success');
  };

  const handleSaveInlineGeneralTitle = () => {
    if (!sessionQuestions || activeWorkspaceMode !== 'general') return;
    const activeQ = sessionQuestions[currentIndex];
    if (!activeQ) {
      setEditingGeneralTitle(false);
      return;
    }
    const trimmed = generalTitleDraft.trim();
    if (trimmed) {
      setSessionQuestions((prev) =>
        prev
          ? prev.map((q) => (q.id === activeQ.id ? { ...q, question: trimmed } : q))
          : prev
      );
    }
    setEditingGeneralTitle(false);
  };

  const switchPage = (nextPageIdx: number) => {
    if (!sessionQuestions) return;
    const currentQ = sessionQuestions[currentIndex];
    if (!currentQ) return;
    const total = pageCounts[currentQ.id] ?? 1;
    if (!canSwitchPage({ pageLocked, totalPages: total, activePageIndex }, nextPageIdx)) {
      return;
    }
    saveCurrentPageSnapshot(currentQ.id, activePageIndex);
    setSelectedElementId(null);
    setShowTableMenu(false);
    setActivePageIndex(nextPageIdx);
  };

  const handleAddPage = () => {
    if (!sessionQuestions || !canModifyPageStructure(pageLocked)) return;
    const currentQ = sessionQuestions[currentIndex];
    if (!currentQ) return;
    saveCurrentPageSnapshot(currentQ.id, activePageIndex);
    const currentTotal = pageCounts[currentQ.id] ?? 1;
    const nextTotal = currentTotal + 1;
    setPageCounts((prev) => ({ ...prev, [currentQ.id]: nextTotal }));
    setSelectedElementId(null);
    setShowTableMenu(false);
    setActivePageIndex(nextTotal - 1);
    onNotify(`បានបន្ថែមក្រដាសទំព័រទី ${nextTotal}`, 'success');
  };

  const handleDeleteCurrentPage = () => {
    if (!sessionQuestions || !canModifyPageStructure(pageLocked)) return;
    const currentQ = sessionQuestions[currentIndex];
    if (!currentQ) return;
    const currentTotal = pageCounts[currentQ.id] ?? 1;
    if (currentTotal <= 1) return;

    const qPages = pageSnapshotsRef.current[currentQ.id] || {};
    const shifted: Record<number, HTMLCanvasElement> = {};
    for (let i = 0; i < currentTotal; i++) {
      if (i < activePageIndex && qPages[i]) {
        shifted[i] = qPages[i];
      } else if (i > activePageIndex && qPages[i]) {
        shifted[i - 1] = qPages[i];
      }
    }
    pageSnapshotsRef.current[currentQ.id] = shifted;

    const qOps = pageInkOpsRef.current[currentQ.id] || {};
    const shiftedOps: Record<number, VectorInkOp[]> = {};
    for (let i = 0; i < currentTotal; i++) {
      if (i < activePageIndex && qOps[i]) {
        shiftedOps[i] = qOps[i];
      } else if (i > activePageIndex && qOps[i]) {
        shiftedOps[i - 1] = qOps[i];
      }
    }
    pageInkOpsRef.current[currentQ.id] = shiftedOps;

    const qResumed = resumedDrawingsRef.current[currentQ.id] || {};
    const shiftedResumed: Record<number, string> = {};
    for (let i = 0; i < currentTotal; i++) {
      if (i < activePageIndex && qResumed[i]) {
        shiftedResumed[i] = qResumed[i];
      } else if (i > activePageIndex && qResumed[i]) {
        shiftedResumed[i - 1] = qResumed[i];
      }
    }
    resumedDrawingsRef.current[currentQ.id] = shiftedResumed;
    setPageElements((prev) =>
      shiftPageElementsOnDelete(prev, currentQ.id, activePageIndex, currentTotal)
    );
    setPageWordDocs((prev) =>
      shiftPageWordDocsOnDelete(prev, currentQ.id, activePageIndex, currentTotal)
    );
    setSelectedElementId(null);
    const nextTotal = currentTotal - 1;
    const nextIdx = Math.min(activePageIndex, nextTotal - 1);
    setPageCounts((prev) => ({ ...prev, [currentQ.id]: nextTotal }));
    loadedSheetKeyRef.current = null;
    setActivePageIndex(nextIdx);
    onNotify('បានលុបទំព័រក្រដាសបច្ចុប្បន្ន', 'info');
  };

  const renderPageDrawingPreviewDataUrl = useCallback(
    (questionId: string, pageIdx: number, isLiveActive = false): string | undefined => {
      const snapCanvas = isLiveActive
        ? canvasRef.current
        : pageSnapshotsRef.current[questionId]?.[pageIdx];
      const baseUrl = resumedDrawingsRef.current[questionId]?.[pageIdx];
      const ops = pageInkOpsRef.current[questionId]?.[pageIdx] || [];
      const hasOps = ops.length > 0;

      if (snapCanvas && snapCanvas.width > 0 && snapCanvas.height > 0 && (hasOps || baseUrl)) {
        try {
          return snapCanvas.toDataURL('image/png');
        } catch {
          // Fall through to offscreen render or baseUrl
        }
      }

      if (hasOps && !baseUrl) {
        const { width: logW, height: logH } = logicalSizeRef.current;
        const bScale = backingScaleRef.current || 1;
        const offscreen = document.createElement('canvas');
        offscreen.width = Math.max(1, Math.round(logW * bScale));
        offscreen.height = Math.max(1, Math.round(logH * bScale));
        const ctx = offscreen.getContext('2d');
        if (ctx) {
          replayVectorInkOpsOnCtx(
            ctx,
            offscreen.width,
            offscreen.height,
            logW,
            logH,
            bScale,
            ops,
            null
          );
          try {
            return offscreen.toDataURL('image/png');
          } catch {
            // Keep baseUrl undefined
          }
        }
      }

      return baseUrl;
    },
    []
  );

  const buildSlideshowEntriesFromSnapshot = useCallback(
    (params?: {
      counts?: Record<string, number>;
      elements?: Record<string, PaperElement[]>;
      wordDocs?: Record<string, WordParagraphBlock[]>;
      useLiveCanvas?: boolean;
    }): SlideLiveEntry[] => {
      if (!sessionQuestions) return [];
      const counts = params?.counts ?? pageCounts;
      const elsMap = params?.elements ?? pageElements;
      const wordsMap = params?.wordDocs ?? pageWordDocs;
      const useLiveCanvas = params?.useLiveCanvas ?? true;
      const sheets = buildSessionSheetMetas(sessionQuestions, counts, activeWorkspaceMode);
      const activeQ = sessionQuestions[currentIndex];
      const { width: logicalWidth, height: logicalHeight } = logicalSizeRef.current;

      return sheets.map((meta) => {
        const isLiveActive = Boolean(
          useLiveCanvas &&
            activeQ &&
            meta.questionId === activeQ.id &&
            meta.pageIndex === activePageIndex
        );
        const drawingDataUrl = renderPageDrawingPreviewDataUrl(
          meta.questionId,
          meta.pageIndex,
          isLiveActive
        );
        const sheetKey = makePageElementsKey(meta.questionId, meta.pageIndex);
        return {
          meta,
          paperStyle,
          paperBackground,
          logicalWidth,
          logicalHeight,
          drawingDataUrl,
          wordBlocks: wordsMap[sheetKey] || [],
          elements: elsMap[sheetKey] || [],
        };
      });
    },
    [
      sessionQuestions,
      pageCounts,
      pageElements,
      pageWordDocs,
      activeWorkspaceMode,
      currentIndex,
      activePageIndex,
      paperStyle,
      paperBackground,
      renderPageDrawingPreviewDataUrl,
    ]
  );

  const extractPagePayload = useCallback(
    (questionId: string, pageIdx: number, mode: 'copy' | 'cut'): CopiedPagePayload | null => {
      if (!sessionQuestions) return null;
      const currentQ = sessionQuestions[currentIndex];
      const isLiveActive = Boolean(currentQ && currentQ.id === questionId && activePageIndex === pageIdx);
      if (isLiveActive) {
        saveCurrentPageSnapshot(questionId, pageIdx);
      }
      const inkOps = cloneVectorInkOps(pageInkOpsRef.current[questionId]?.[pageIdx]);
      const baseDrawingDataUrl = resumedDrawingsRef.current[questionId]?.[pageIdx];
      const previewDrawingDataUrl = renderPageDrawingPreviewDataUrl(
        questionId,
        pageIdx,
        isLiveActive
      );
      const sheetKey = makePageElementsKey(questionId, pageIdx);
      const elements = clonePageElementsList(pageElements[sheetKey]);
      const wordBlocks = cloneWordBlocks(pageWordDocs[sheetKey]);
      const qTitle = sessionQuestions.find((q) => q.id === questionId)?.question;

      return {
        id: `pgclip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        mode,
        sourceQuestionId: questionId,
        sourcePageIndex: pageIdx,
        sourceTitle: qTitle,
        paperStyle,
        paperBackground,
        baseDrawingDataUrl,
        previewDrawingDataUrl,
        inkOps,
        elements,
        wordBlocks,
        copiedAtMs: Date.now(),
      };
    },
    [
      sessionQuestions,
      currentIndex,
      activePageIndex,
      saveCurrentPageSnapshot,
      renderPageDrawingPreviewDataUrl,
      pageElements,
      pageWordDocs,
      paperStyle,
      paperBackground,
    ]
  );

  const insertPagePayloadAt = useCallback(
    (
      targetQuestionId: string,
      insertIndex: number,
      rawPayload: CopiedPagePayload,
      options?: { switchToInserted?: boolean; fromSlideshow?: boolean }
    ): { nextTotal: number; insertedIndex: number } | null => {
      if (!sessionQuestions) return null;
      const currentQ = sessionQuestions[currentIndex];
      if (currentQ) {
        saveCurrentPageSnapshot(currentQ.id, activePageIndex);
      }
      const currentTotal = pageCounts[targetQuestionId] ?? 1;
      const safeInsert = Math.max(0, Math.min(currentTotal, Math.round(insertIndex)));
      const cloned = clonePagePayload(rawPayload);

      pageSnapshotsRef.current[targetQuestionId] = insertPageRecordAt(
        pageSnapshotsRef.current[targetQuestionId],
        currentTotal,
        safeInsert,
        undefined
      );
      pageInkOpsRef.current[targetQuestionId] = insertPageRecordAt(
        pageInkOpsRef.current[targetQuestionId],
        currentTotal,
        safeInsert,
        cloned.inkOps.length > 0 ? cloned.inkOps : undefined
      );
      const insertedBaseUrl =
        cloned.baseDrawingDataUrl ??
        (cloned.inkOps.length === 0 ? cloned.previewDrawingDataUrl : undefined);
      resumedDrawingsRef.current[targetQuestionId] = insertPageRecordAt(
        resumedDrawingsRef.current[targetQuestionId],
        currentTotal,
        safeInsert,
        insertedBaseUrl
      );

      const nextTotal = currentTotal + 1;
      const nextCounts = { ...pageCounts, [targetQuestionId]: nextTotal };
      const nextElements = shiftKeyedPageMapOnInsert(
        pageElements,
        targetQuestionId,
        safeInsert,
        currentTotal,
        cloned.elements
      );
      const nextWordDocs = shiftKeyedPageMapOnInsert(
        pageWordDocs,
        targetQuestionId,
        safeInsert,
        currentTotal,
        cloned.wordBlocks
      );

      setPageCounts(nextCounts);
      setPageElements(nextElements);
      setPageWordDocs(nextWordDocs);
      setSelectedElementIds([]);
      setShowTableMenu(false);

      if (options?.switchToInserted !== false) {
        if (currentQ?.id === targetQuestionId) {
          loadedSheetKeyRef.current = null;
          setActivePageIndex(safeInsert);
        }
      } else if (currentQ?.id === targetQuestionId && activePageIndex >= safeInsert) {
        loadedSheetKeyRef.current = null;
        setActivePageIndex(activePageIndex + 1);
      }

      if (options?.fromSlideshow || slideshowOpen) {
        const nextSlides = buildSlideshowEntriesFromSnapshot({
          counts: nextCounts,
          elements: nextElements,
          wordDocs: nextWordDocs,
          useLiveCanvas: false,
        });
        setSlideshowSlides(nextSlides);
        const insertedGlobalIdx = nextSlides.findIndex(
          (s) => s.meta.questionId === targetQuestionId && s.meta.pageIndex === safeInsert
        );
        if (insertedGlobalIdx >= 0) {
          setSlideshowTargetIndex({ token: Date.now(), index: insertedGlobalIdx });
        }
      }

      return { nextTotal, insertedIndex: safeInsert };
    },
    [
      sessionQuestions,
      currentIndex,
      activePageIndex,
      saveCurrentPageSnapshot,
      pageCounts,
      pageElements,
      pageWordDocs,
      slideshowOpen,
      buildSlideshowEntriesFromSnapshot,
    ]
  );

  const handleCopyPage = useCallback(
    (targetQId?: string, targetPageIdx?: number, fromSlideshow = false) => {
      if (!sessionQuestions) return;
      const qId = targetQId ?? sessionQuestions[currentIndex]?.id;
      const pIdx = targetPageIdx ?? activePageIndex;
      if (!qId) return;
      const payload = extractPagePayload(qId, pIdx, 'copy');
      if (!payload) return;
      setCopiedPage(payload);
      onNotify(
        fromSlideshow
          ? `បានចម្លងស្លាយទី ${pIdx + 1} (រួមទាំង Word, ធាតុ និងគំនូស)`
          : `បានចម្លងទំព័រទី ${pIdx + 1} (រួមទាំង Word, ធាតុ និងគំនូស)`,
        'success'
      );
    },
    [sessionQuestions, currentIndex, activePageIndex, extractPagePayload, onNotify]
  );

  const handleDuplicatePage = useCallback(
    (targetQId?: string, targetPageIdx?: number, fromSlideshow = false) => {
      if (!sessionQuestions) return;
      if (!canModifyPageStructure(pageLocked)) {
        onNotify('សូមដោះសោរទំព័រជាមុនសិន', 'warning');
        return;
      }
      const qId = targetQId ?? sessionQuestions[currentIndex]?.id;
      const pIdx = targetPageIdx ?? activePageIndex;
      if (!qId) return;
      const payload = extractPagePayload(qId, pIdx, 'copy');
      if (!payload) return;
      const res = insertPagePayloadAt(qId, pIdx + 1, payload, {
        switchToInserted: !fromSlideshow,
        fromSlideshow,
      });
      if (res) {
        onNotify(
          fromSlideshow
            ? `បានស្ទួនស្លាយទី ${pIdx + 1} ទៅស្លាយទី ${res.insertedIndex + 1}`
            : `បានស្ទួនទំព័រទី ${pIdx + 1} ទៅទំព័រទី ${res.insertedIndex + 1}`,
          'success'
        );
      }
    },
    [
      sessionQuestions,
      pageLocked,
      currentIndex,
      activePageIndex,
      extractPagePayload,
      insertPagePayloadAt,
      onNotify,
    ]
  );

  const handleCutPage = useCallback(
    (targetQId?: string, targetPageIdx?: number, fromSlideshow = false) => {
      if (!sessionQuestions) return;
      if (!canModifyPageStructure(pageLocked)) {
        onNotify('សូមដោះសោរទំព័រជាមុនសិន', 'warning');
        return;
      }
      const currentQ = sessionQuestions[currentIndex];
      const qId = targetQId ?? currentQ?.id;
      const pIdx = targetPageIdx ?? activePageIndex;
      if (!qId) return;

      const payload = extractPagePayload(qId, pIdx, 'cut');
      if (!payload) return;
      setCopiedPage(payload);

      const currentTotal = pageCounts[qId] ?? 1;
      if (currentTotal <= 1) {
        pageSnapshotsRef.current[qId] = clearPageRecordAt(pageSnapshotsRef.current[qId], 0);
        pageInkOpsRef.current[qId] = clearPageRecordAt(pageInkOpsRef.current[qId], 0);
        resumedDrawingsRef.current[qId] = clearPageRecordAt(resumedDrawingsRef.current[qId], 0);
        const nextElements = clearKeyedPageEntry(pageElements, qId, 0);
        const nextWordDocs = clearKeyedPageEntry(pageWordDocs, qId, 0);
        setPageElements(nextElements);
        setPageWordDocs(nextWordDocs);
        setSelectedElementIds([]);
        setShowTableMenu(false);

        if (currentQ?.id === qId && activePageIndex === 0) {
          undoStackRef.current = [];
          loadedSheetKeyRef.current = null;
          clearCanvasSurface(false);
        }

        if (fromSlideshow || slideshowOpen) {
          const nextSlides = buildSlideshowEntriesFromSnapshot({
            counts: pageCounts,
            elements: nextElements,
            wordDocs: nextWordDocs,
            useLiveCanvas: false,
          });
          setSlideshowSlides(nextSlides);
          const stayedIdx = nextSlides.findIndex(
            (s) => s.meta.questionId === qId && s.meta.pageIndex === 0
          );
          if (stayedIdx >= 0) {
            setSlideshowTargetIndex({ token: Date.now(), index: stayedIdx });
          }
        }

        onNotify(
          fromSlideshow
            ? 'បានកាត់ស្លាយទៅក្នុង Clipboard (សម្អាតស្លាយដើម)'
            : 'បានកាត់ទំព័រទៅក្នុង Clipboard (សម្អាតទំព័រដើម)',
          'info'
        );
        return;
      }

      if (currentQ) {
        saveCurrentPageSnapshot(currentQ.id, activePageIndex);
      }

      pageSnapshotsRef.current[qId] = removePageRecordAt(
        pageSnapshotsRef.current[qId],
        currentTotal,
        pIdx
      );
      pageInkOpsRef.current[qId] = removePageRecordAt(
        pageInkOpsRef.current[qId],
        currentTotal,
        pIdx
      );
      resumedDrawingsRef.current[qId] = removePageRecordAt(
        resumedDrawingsRef.current[qId],
        currentTotal,
        pIdx
      );

      const nextElements = shiftPageElementsOnDelete(pageElements, qId, pIdx, currentTotal);
      const nextWordDocs = shiftPageWordDocsOnDelete(pageWordDocs, qId, pIdx, currentTotal);
      const nextTotal = currentTotal - 1;
      const nextCounts = { ...pageCounts, [qId]: nextTotal };

      setPageElements(nextElements);
      setPageWordDocs(nextWordDocs);
      setPageCounts(nextCounts);
      setSelectedElementIds([]);
      setShowTableMenu(false);

      const nextIdxForQ = Math.min(pIdx, nextTotal - 1);
      if (currentQ?.id === qId) {
        loadedSheetKeyRef.current = null;
        if (activePageIndex === pIdx) {
          setActivePageIndex(nextIdxForQ);
        } else if (activePageIndex > pIdx) {
          setActivePageIndex(activePageIndex - 1);
        }
      }

      if (fromSlideshow || slideshowOpen) {
        const nextSlides = buildSlideshowEntriesFromSnapshot({
          counts: nextCounts,
          elements: nextElements,
          wordDocs: nextWordDocs,
          useLiveCanvas: false,
        });
        setSlideshowSlides(nextSlides);
        const focusIdx = nextSlides.findIndex(
          (s) => s.meta.questionId === qId && s.meta.pageIndex === nextIdxForQ
        );
        if (focusIdx >= 0) {
          setSlideshowTargetIndex({ token: Date.now(), index: focusIdx });
        }
      }

      onNotify(
        fromSlideshow ? 'បានកាត់ស្លាយទៅក្នុង Clipboard' : 'បានកាត់ទំព័រទៅក្នុង Clipboard',
        'info'
      );
    },
    [
      sessionQuestions,
      pageLocked,
      currentIndex,
      activePageIndex,
      extractPagePayload,
      pageCounts,
      pageElements,
      pageWordDocs,
      clearCanvasSurface,
      slideshowOpen,
      buildSlideshowEntriesFromSnapshot,
      saveCurrentPageSnapshot,
      onNotify,
    ]
  );

  const handlePastePage = useCallback(
    (targetQId?: string, afterPageIdx?: number, fromSlideshow = false) => {
      if (!sessionQuestions) return;
      if (!copiedPage) {
        onNotify('មិនទាន់មានទំព័រ ឬស្លាយដែលបានចម្លងទុកទេ', 'warning');
        return;
      }
      if (!canModifyPageStructure(pageLocked)) {
        onNotify('សូមដោះសោរទំព័រជាមុនសិន', 'warning');
        return;
      }
      const qId = targetQId ?? sessionQuestions[currentIndex]?.id;
      const baseIdx = afterPageIdx ?? activePageIndex;
      if (!qId) return;

      const res = insertPagePayloadAt(qId, baseIdx + 1, copiedPage, {
        switchToInserted: !fromSlideshow,
        fromSlideshow,
      });
      if (res) {
        if (copiedPage.mode === 'cut') {
          setCopiedPage((prev) => (prev ? { ...prev, mode: 'copy' } : null));
        }
        onNotify(
          fromSlideshow
            ? `បានបិទភ្ជាប់ស្លាយថ្មីនៅទីតាំងទី ${res.insertedIndex + 1}`
            : `បានបិទភ្ជាប់ទំព័រថ្មីនៅទំព័រទី ${res.insertedIndex + 1}`,
          'success'
        );
      }
    },
    [
      sessionQuestions,
      copiedPage,
      pageLocked,
      currentIndex,
      activePageIndex,
      insertPagePayloadAt,
      onNotify,
    ]
  );

  const handleAdjustPaperZoom = (delta: number) => {
    if (!canChangePaperZoom(zoomLockedRef.current)) return;
    const wrapper = wrapperRef.current;
    const wrapperW = wrapper?.clientWidth || logicalSizeRef.current.width;
    const wrapperH = wrapper?.clientHeight || logicalSizeRef.current.height;
    const logicalW = logicalSizeRef.current.width;
    const logicalH = logicalSizeRef.current.height;
    const baseScale = paperBaseScaleRef.current;

    const prevZoom = paperZoomRef.current;
    const nextZoom = clampPaperZoom(prevZoom + delta);
    if (nextZoom !== prevZoom) {
      const cx = wrapperW / 2;
      const cy = paperPanRef.current.y === 0 && prevZoom <= 1 ? 0 : wrapperH / 2;
      setPaperZoom(nextZoom);
      setPaperPan((prevPan) => {
        const prevEff = baseScale * prevZoom;
        const nextEff = baseScale * nextZoom;
        const anchorX = (cx - prevPan.x) / prevEff;
        const anchorY = (cy - prevPan.y) / prevEff;
        return clampPaperPan(
          {
            x: cx - anchorX * nextEff,
            y: cy - anchorY * nextEff,
          },
          wrapperW,
          wrapperH,
          logicalW,
          logicalH,
          nextEff
        );
      });
    }
  };

  const handleFitPaperPage = () => {
    if (!canChangePaperZoom(zoomLockedRef.current)) return;
    const wrapper = wrapperRef.current;
    const wrapperW = wrapper?.clientWidth || logicalSizeRef.current.width;
    const wrapperH = wrapper?.clientHeight || logicalSizeRef.current.height;
    const fitZoom = computeFitPageZoom(paperSizeRef.current, wrapperW, wrapperH);
    setPaperZoom(fitZoom);
    setPaperPan(
      clampPaperPan(
        { x: 0, y: 0 },
        wrapperW,
        wrapperH,
        logicalSizeRef.current.width,
        logicalSizeRef.current.height,
        paperBaseScaleRef.current * fitZoom
      )
    );
  };

  const handleResetPaperZoom = () => {
    if (!canChangePaperZoom(zoomLockedRef.current)) return;
    const wrapper = wrapperRef.current;
    const wrapperW = wrapper?.clientWidth || logicalSizeRef.current.width;
    const wrapperH = wrapper?.clientHeight || logicalSizeRef.current.height;
    setPaperZoom(1);
    setPaperPan(
      clampPaperPan(
        { x: 0, y: 0 },
        wrapperW,
        wrapperH,
        logicalSizeRef.current.width,
        logicalSizeRef.current.height,
        paperBaseScaleRef.current
      )
    );
  };

  const handleChangePaperSize = (nextSize: PaperSizeMode) => {
    if (!canModifyPageStructure(pageLocked)) return;
    const currentQ = sessionQuestions?.[currentIndex];
    if (currentQ) {
      saveCurrentPageSnapshot(currentQ.id, activePageIndex);
    }
    paperSizeRef.current = nextSize;
    setPaperSize(nextSize);
    setPaperZoom(1);
    setPaperPan({ x: 0, y: 0 });
    const labels: Record<PaperSizeMode, string> = {
      screen: 'ទំហំក្រដាស៖ ពេញអេក្រង់',
      'a4-portrait': 'ទំហំក្រដាស៖ A4 បញ្ឈរ (210×297mm)',
      'a4-landscape': 'ទំហំក្រដាស៖ A4 ផ្តេក (297×210mm)',
    };
    onNotify(labels[nextSize], 'info');
  };

  const handleUndo = () => {
    const activeQ = sessionQuestions?.[currentIndex];
    if (!activeQ || undoStackRef.current.length === 0) return;
    const entry = undoStackRef.current.pop();
    if (!entry) return;

    if (entry.kind === 'pop-op') {
      const ops = pageInkOpsRef.current[activeQ.id]?.[activePageIndex];
      if (ops && ops.length > 0) {
        ops.pop();
      }
    } else if (entry.kind === 'restore-sheet') {
      if (!pageInkOpsRef.current[activeQ.id]) {
        pageInkOpsRef.current[activeQ.id] = {};
      }
      pageInkOpsRef.current[activeQ.id][activePageIndex] = [...entry.ops];
      if (entry.baseDataUrl) {
        if (!resumedDrawingsRef.current[activeQ.id]) {
          resumedDrawingsRef.current[activeQ.id] = {};
        }
        resumedDrawingsRef.current[activeQ.id][activePageIndex] = entry.baseDataUrl;
      }
    }
    setSmartShapeAssist(null);
    restorePageSnapshot(activeQ.id, activePageIndex);
    saveCurrentPageSnapshot(activeQ.id, activePageIndex);
  };

  const allSessionSheets = useMemo(() => {
    if (!sessionQuestions) return [];
    return buildSessionSheetMetas(sessionQuestions, pageCounts, activeWorkspaceMode);
  }, [sessionQuestions, pageCounts, activeWorkspaceMode]);

  const handleOpenExportModal = () => {
    if (!sessionQuestions) return;
    const currentQ = sessionQuestions[currentIndex];
    if (currentQ) {
      saveCurrentPageSnapshot(currentQ.id, activePageIndex);
    }
    setShowExportModal(true);
  };

  const handleOpenSlideshow = () => {
    if (!sessionQuestions) return;
    const currentQ = sessionQuestions[currentIndex];
    if (!currentQ) return;

    saveCurrentPageSnapshot(currentQ.id, activePageIndex);
    const activeKey = `${currentQ.id}::${activePageIndex}`;
    const startIdx = Math.max(
      0,
      allSessionSheets.findIndex((s) => s.key === activeKey)
    );
    const entries = buildSlideshowEntriesFromSnapshot({ useLiveCanvas: true });

    setSlideshowStartIndex(startIdx);
    setSlideshowTargetIndex(null);
    setSlideshowSlides(entries);
    setSlideshowLoading(false);
    setSlideshowOpen(true);
  };

  const handleSyncSlideInk = useCallback(
    (questionId: string, pageIndex: number, drawingDataUrl: string) => {
      if (!resumedDrawingsRef.current[questionId]) {
        resumedDrawingsRef.current[questionId] = {};
      }
      resumedDrawingsRef.current[questionId][pageIndex] = drawingDataUrl;
      if (pageInkOpsRef.current[questionId]) {
        pageInkOpsRef.current[questionId][pageIndex] = [];
      }
      if (pageSnapshotsRef.current[questionId]) {
        delete pageSnapshotsRef.current[questionId][pageIndex];
      }
      const img = new Image();
      img.onload = () => {
        const { width: logW, height: logH } = logicalSizeRef.current;
        const bScale = backingScaleRef.current || 2;
        const offscreen = document.createElement('canvas');
        offscreen.width = Math.max(1, Math.round(logW * bScale));
        offscreen.height = Math.max(1, Math.round(logH * bScale));
        const oCtx = offscreen.getContext('2d');
        if (oCtx) {
          oCtx.drawImage(img, 0, 0, offscreen.width, offscreen.height);
          if (!pageSnapshotsRef.current[questionId]) {
            pageSnapshotsRef.current[questionId] = {};
          }
          pageSnapshotsRef.current[questionId][pageIndex] = offscreen;
        }
        const activeQ = sessionQuestions?.[currentIndex];
        if (activeQ && activeQ.id === questionId && activePageIndex === pageIndex) {
          undoStackRef.current = [];
          restorePageSnapshot(questionId, pageIndex);
        }
      };
      img.src = drawingDataUrl;
    },
    [sessionQuestions, currentIndex, activePageIndex, restorePageSnapshot]
  );

  const handleSyncSlideWordBlocks = useCallback(
    (questionId: string, pageIndex: number, blocks: WordParagraphBlock[]) => {
      const key = makePageElementsKey(questionId, pageIndex);
      setPageWordDocs((prev) => ({ ...prev, [key]: blocks }));
    },
    []
  );

  const handleSyncSlideElements = useCallback(
    (questionId: string, pageIndex: number, nextElements: PaperElement[]) => {
      const key = makePageElementsKey(questionId, pageIndex);
      setPageElements((prev) => ({ ...prev, [key]: nextElements }));
    },
    []
  );

  const handleSyncSlideQuestionText = useCallback(
    (questionId: string, newQuestionText: string) => {
      setSessionQuestions((prev) =>
        prev
          ? prev.map((q) => (q.id === questionId ? { ...q, question: newQuestionText } : q))
          : prev
      );
      if (activeWorkspaceMode === 'general') return;
      const target = sessionQuestions?.find((q) => q.id === questionId);
      if (target && onEditQuestion) {
        const canonical = resolveCanonicalQuestion(target, questions);
        if (!canEditQuestion || canEditQuestion(canonical)) {
          onEditQuestion({ ...canonical, question: newQuestionText });
        }
      }
    },
    [sessionQuestions, questions, onEditQuestion, canEditQuestion, activeWorkspaceMode]
  );

  const buildPaperSheetsPayload = useCallback(
    (targets: PenSheetMeta[]): PaperFileSheetV1[] => {
      const currentQ = sessionQuestions?.[currentIndex];
      return targets.map((meta) => {
        const isLiveActive =
          currentQ && meta.questionId === currentQ.id && meta.pageIndex === activePageIndex;
        const snapCanvas = isLiveActive
          ? canvasRef.current
          : pageSnapshotsRef.current[meta.questionId]?.[meta.pageIndex];
        let drawingDataUrl = resumedDrawingsRef.current[meta.questionId]?.[meta.pageIndex];
        if (snapCanvas && snapCanvas.width > 0 && snapCanvas.height > 0) {
          try {
            drawingDataUrl = snapCanvas.toDataURL('image/png');
          } catch {
            // Keep existing drawing data URL if canvas export fails
          }
        }
        const key = makePageElementsKey(meta.questionId, meta.pageIndex);
        return {
          questionId: meta.questionId,
          questionIndex: meta.questionIndex,
          pageIndex: meta.pageIndex,
          subject: meta.subject,
          gradeLevel: meta.gradeLevel,
          questionText: meta.questionText,
          drawingDataUrl,
          elements: pageElements[key] || [],
          wordBlocks: pageWordDocs[key] || [],
        };
      });
    },
    [sessionQuestions, currentIndex, activePageIndex, pageElements, pageWordDocs]
  );

  const handleExportPaperFileNow = () => {
    if (!sessionQuestions) return;
    const currentQ = sessionQuestions[currentIndex];
    if (currentQ) {
      saveCurrentPageSnapshot(currentQ.id, activePageIndex);
    }
    const sheets = buildPaperSheetsPayload(allSessionSheets);
    if (sheets.length === 0) return;
    const { width: pageWidth, height: pageHeight } = logicalSizeRef.current;
    const content = serializePaperWorkspaceHtmlFile({
      paperStyle,
      paperSize,
      paperBackground,
      workspaceMode: activeWorkspaceMode,
      activeQuestionIndex: currentIndex,
      activePageIndex,
      sheets,
      pageWidth,
      pageHeight,
    });
    triggerPaperFileDownload(
      content,
      buildPaperFileFilename('all', Date.now(), activeWorkspaceMode)
    );
    onNotify(
      `បានទាញយក File ក្រដាស (${sheets.length} ទំព័រ) — បើកមើលក្នុង Browser ឬនាំចូលកែវិញបាន!`,
      'success'
    );
  };

  const handleImportPaperFile = async (file: File) => {
    try {
      const rawText = await file.text();
      const parsed = parsePaperWorkspaceFile(rawText);
      const hydrated = hydrateWorkspaceFromPaperFile(parsed, questions);
      const nextMode: PenWorkspaceMode = hydrated.workspaceMode || setupMode;

      onClearOverride();
      if (nextMode === 'general') {
        onClearSavedGeneralDraft?.();
      } else {
        onClearSavedDraft();
      }
      pageInkOpsRef.current = {};
      pageSnapshotsRef.current = {};
      resumedDrawingsRef.current = hydrated.pageDrawings;
      undoStackRef.current = [];
      loadedSheetKeyRef.current = null;
      setPageCounts(hydrated.pageCounts);
      setPageElements(hydrated.pageElements);
      setPageWordDocs(hydrated.pageWordDocs);
      setSelectedElementId(null);
      setShowTableMenu(false);
      setActiveWorkspaceMode(nextMode);
      setSetupMode(nextMode);
      setPaperStyle(hydrated.paperStyle);
      setPaperBackground(sanitizePaperBackgroundConfig(hydrated.paperBackground));
      paperSizeRef.current = hydrated.paperSize;
      setPaperSize(hydrated.paperSize);
      setPaperZoom(1);
      setPaperPan({ x: 0, y: 0 });
      setPageLocked(false);
      manualZoomUnlockedRef.current = false;
      zoomLockedRef.current = false;
      setZoomLocked(false);
      setFullScreenMode(true);
      setToolbarHidden(true);
      setShowEasyTouch(true);
      setSessionQuestions(hydrated.questions);
      setCurrentIndex(hydrated.activeQuestionIndex);
      setActivePageIndex(hydrated.activePageIndex);
      setShowSolution(false);
      setEditingGeneralTitle(false);

      if (nextMode === 'study') {
        const mins = clampMinutes(minutesInput, 30, 180);
        onStartTimer(mins, 'ហ្វឹកហាត់សរសេរ');
      } else {
        onStopAndHideTimer();
      }
      onNotify(
        `បាននាំចូល File ក្រដាស (${parsed.sheets.length} ទំព័រ) ដោយជោគជ័យ — អាចកែប្រែទិន្នន័យលើក្រដាសទាំងអស់បាន!`,
        'success'
      );
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'មិនអាចនាំចូល File ក្រដាសនេះបានទេ';
      onNotify(msg, 'error');
    }
  };

  const handleExportSheets = async (req: PenExportRequest) => {
    if (!sessionQuestions) return;
    const currentQ = sessionQuestions[currentIndex];
    if (!currentQ) return;

    saveCurrentPageSnapshot(currentQ.id, activePageIndex);

    const targets = filterSheetsByScope(
      allSessionSheets,
      req.scope,
      currentQ.id,
      activePageIndex,
      req.selectedKeys
    );
    if (targets.length === 0) {
      onNotify('សូមជ្រើសរើសទំព័រយ៉ាងតិច ១ មុននឹងទាញយក', 'warning');
      return;
    }

    if (req.format === 'paper') {
      const sheets = buildPaperSheetsPayload(targets);
      const { width: pageWidth, height: pageHeight } = logicalSizeRef.current;
      const content = serializePaperWorkspaceHtmlFile({
        paperStyle,
        paperSize,
        paperBackground,
        workspaceMode: activeWorkspaceMode,
        activeQuestionIndex: currentIndex,
        activePageIndex,
        sheets,
        pageWidth,
        pageHeight,
      });
      triggerPaperFileDownload(
        content,
        buildPaperFileFilename(req.scope, Date.now(), activeWorkspaceMode)
      );
      onNotify(
        `បានទាញយក File ក្រដាស (${sheets.length} ទំព័រ) — បើកមើលក្នុង Browser ឬនាំចូលកែវិញបាន!`,
        'success'
      );
      return;
    }

    const { width: logicalWidth, height: logicalHeight } = logicalSizeRef.current;
    const forceOpaque =
      req.format === 'jpg' || req.format === 'pdf' || req.format === 'docx' || req.format === 'pptx';

    try {
      const rendered = await Promise.all(
        targets.map((meta) => {
          const isLiveActive =
            meta.questionId === currentQ.id && meta.pageIndex === activePageIndex;
          const snapCanvas = isLiveActive
            ? canvasRef.current
            : pageSnapshotsRef.current[meta.questionId]?.[meta.pageIndex];
          const resumedUrl =
            resumedDrawingsRef.current[meta.questionId]?.[meta.pageIndex];
          const sheetElements =
            pageElements[makePageElementsKey(meta.questionId, meta.pageIndex)] || [];
          const sheetWordBlocks =
            pageWordDocs[makePageElementsKey(meta.questionId, meta.pageIndex)] || [];

          return renderPenSheetComposite({
            meta,
            logicalWidth,
            logicalHeight,
            sourceCanvas: snapCanvas,
            sourceDataUrl: resumedUrl,
            elements: sheetElements,
            wordBlocks: sheetWordBlocks,
            paperStyle,
            paperBackground,
            includePaperBackground: req.includePaperBackground,
            includeHeader: req.includeHeader,
            forceOpaqueBackground: forceOpaque,
          });
        })
      );

      await exportRenderedSheets({
        sheets: rendered,
        format: req.format,
        scope: req.scope,
        docxMode: req.docxMode,
        imageBundleMode: req.imageBundleMode,
      });

      const formatLabel =
        req.format === 'pdf'
          ? 'PDF'
          : req.format === 'docx'
            ? 'Word (.docx)'
            : req.format === 'pptx'
              ? 'PowerPoint (.pptx)'
              : req.format === 'jpg'
                ? 'JPG'
                : 'PNG';
      onNotify(
        `បានទាញយក ${rendered.length} ទំព័រ ជា ${formatLabel} ដោយជោគជ័យ!`,
        'success'
      );
    } catch (err) {
      console.error('Pen export failed:', err);
      onNotify('មានបញ្ហាក្នុងការបង្កើតឯកសារ សូមព្យាយាមម្តងទៀត', 'error');
      throw err;
    }
  };

  const handleTogglePalmRejection = () => {
    const next = !palmRejection;
    setPalmRejection(next);
    if (next) {
      manualZoomUnlockedRef.current = false;
      if (!zoomLockedRef.current) {
        zoomLockedRef.current = true;
        setZoomLocked(true);
      }
      onNotify(
        'បានបើក Huawei Pen Only (បានចាក់សោរការពង្រីកបង្រួមស្វ័យប្រវត្តិ)',
        'success'
      );
    } else {
      onNotify('អនុញ្ញាតទាំងប៊ិក Stylus និងម្រាមដៃ', 'info');
    }
  };

  const handleToggleSmartShape = () => {
    const next = !smartShapeEnabled;
    setSmartShapeEnabled(next);
    if (!next) {
      setSmartShapeAssist(null);
    }
    onNotify(
      next
        ? 'បានបើកគូសបន្ទាត់ & កែរូបរាងស្វ័យប្រវត្តិ (គូសឈប់បន្តិច ឬគូសជុំវិញដល់ចំណុចផ្តើម)'
        : 'បានបិទគូសកែរូបរាងស្វ័យប្រវត្តិ',
      next ? 'success' : 'info'
    );
  };

  const handleChangeLastSmartShape = useCallback(
    (nextShapeType: SmartShapeKind) => {
      if (!smartShapeAssist) return;
      const { questionId, pageIndex, opIndex, bounds } = smartShapeAssist;
      const ops = pageInkOpsRef.current[questionId]?.[pageIndex];
      const targetOp = ops?.[opIndex];
      if (!ops || !targetOp || targetOp.kind !== 'smart-shape') return;

      const lineSeg =
        targetOp.points.length >= 2
          ? { from: targetOp.points[0], to: targetOp.points[targetOp.points.length - 1] }
          : undefined;
      const rebuilt = rebuildSmartShapeForType(nextShapeType, bounds, lineSeg);
      ops[opIndex] = {
        ...targetOp,
        shapeType: nextShapeType,
        points: rebuilt.points,
        bounds: rebuilt.bounds,
      };
      restorePageSnapshot(questionId, pageIndex);
      saveCurrentPageSnapshot(questionId, pageIndex);
      setSmartShapeAssist((prev) =>
        prev
          ? {
              ...prev,
              activeShapeType: nextShapeType,
              candidates: getSmartShapeCandidates(nextShapeType),
              bounds: rebuilt.bounds,
            }
          : null
      );
    },
    [smartShapeAssist, restorePageSnapshot, saveCurrentPageSnapshot]
  );

  const handleRevertSmartShapeToFreehand = useCallback(() => {
    if (!smartShapeAssist) return;
    const { questionId, pageIndex, opIndex, originalFreehandOp } = smartShapeAssist;
    const ops = pageInkOpsRef.current[questionId]?.[pageIndex];
    if (!ops || opIndex < 0 || opIndex >= ops.length) return;

    ops[opIndex] = originalFreehandOp;
    restorePageSnapshot(questionId, pageIndex);
    saveCurrentPageSnapshot(questionId, pageIndex);
    setSmartShapeAssist(null);
  }, [smartShapeAssist, restorePageSnapshot, saveCurrentPageSnapshot]);

  const clearLassoSelection = useCallback(() => {
    lassoPtsRef.current = [];
    lassoDragRef.current = null;
    setLassoPreviewPts(null);
    setLassoSelection(null);
  }, []);

  useEffect(() => {
    if (tool !== 'lasso') {
      clearLassoSelection();
    }
  }, [tool, clearLassoSelection]);

  const handleDuplicateLassoSelection = useCallback(() => {
    if (!lassoSelection) return;
    const { questionId, pageIndex, opIndices, elementIds } = lassoSelection;
    const sheetKey = makePageElementsKey(questionId, pageIndex);
    const ops = pageInkOpsRef.current[questionId]?.[pageIndex] || [];
    const offset = { x: 24, y: 24 };

    let nextOpIndices: number[] = [];
    if (opIndices.length > 0) {
      undoStackRef.current.push({
        kind: 'restore-sheet',
        ops: cloneVectorInkOps(ops),
      });
      if (undoStackRef.current.length > MAX_UNDO_STEPS) undoStackRef.current.shift();
      const dup = duplicateSelectedVectorInkOps(ops, opIndices, offset);
      if (!pageInkOpsRef.current[questionId]) pageInkOpsRef.current[questionId] = {};
      pageInkOpsRef.current[questionId][pageIndex] = dup.nextOps;
      nextOpIndices = dup.newIndices;
      restorePageSnapshot(questionId, pageIndex);
      saveCurrentPageSnapshot(questionId, pageIndex);
    }

    const nextElementIds: string[] = [];
    const currentEls = pageElements[sheetKey] || [];
    let nextEls = currentEls;
    if (elementIds.length > 0) {
      const idSet = new Set(elementIds);
      const clonedEls = currentEls
        .filter((el) => idSet.has(el.id))
        .map((el) => {
          const newId = `${el.type}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          nextElementIds.push(newId);
          const cloned: PaperElement = {
            ...JSON.parse(JSON.stringify(el)),
            id: newId,
            x: el.x + offset.x,
            y: el.y + offset.y,
          };
          delete cloned.groupId;
          return cloned;
        });
      nextEls = [...currentEls, ...clonedEls];
      setPageElements((prev) => ({ ...prev, [sheetKey]: nextEls }));
      setSelectedElementIds(nextElementIds);
    }

    const nextOpsList = pageInkOpsRef.current[questionId]?.[pageIndex] || [];
    const nextBounds = computeCombinedSelectionBounds(
      nextOpsList,
      nextOpIndices,
      nextEls,
      nextElementIds
    );
    if (nextBounds) {
      setLassoSelection({
        questionId,
        pageIndex,
        opIndices: nextOpIndices,
        elementIds: nextElementIds,
        bounds: nextBounds,
      });
    }
    onNotify('បានចម្លងធាតុដែលបានជ្រើស!', 'success');
  }, [lassoSelection, pageElements, restorePageSnapshot, saveCurrentPageSnapshot, onNotify]);

  const handleDeleteLassoSelection = useCallback(() => {
    if (!lassoSelection) return;
    const { questionId, pageIndex, opIndices, elementIds } = lassoSelection;
    const sheetKey = makePageElementsKey(questionId, pageIndex);

    if (opIndices.length > 0) {
      const ops = pageInkOpsRef.current[questionId]?.[pageIndex] || [];
      undoStackRef.current.push({
        kind: 'restore-sheet',
        ops: cloneVectorInkOps(ops),
      });
      if (undoStackRef.current.length > MAX_UNDO_STEPS) undoStackRef.current.shift();
      pageInkOpsRef.current[questionId][pageIndex] = removeSelectedVectorInkOps(ops, opIndices);
      restorePageSnapshot(questionId, pageIndex);
      saveCurrentPageSnapshot(questionId, pageIndex);
    }

    if (elementIds.length > 0) {
      const idSet = new Set(elementIds);
      setPageElements((prev) => ({
        ...prev,
        [sheetKey]: (prev[sheetKey] || []).filter((el) => !idSet.has(el.id)),
      }));
      setSelectedElementIds([]);
    }

    clearLassoSelection();
    onNotify('បានលុបធាតុដែលបានជ្រើស', 'info');
  }, [lassoSelection, restorePageSnapshot, saveCurrentPageSnapshot, clearLassoSelection, onNotify]);

  const handleGroupLassoSelection = useCallback(() => {
    if (!lassoSelection) return;
    const { questionId, pageIndex, opIndices, elementIds } = lassoSelection;
    if (opIndices.length + elementIds.length < 2) {
      onNotify('សូមជ្រើសរើសយ៉ាងតិច ២ ធាតុដើម្បីចាប់ក្រុម', 'info');
      return;
    }
    const sheetKey = makePageElementsKey(questionId, pageIndex);
    const groupId = `grp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const ops = pageInkOpsRef.current[questionId]?.[pageIndex] || [];
    const els = pageElements[sheetKey] || [];
    const { nextOps, nextElements } = groupSelectedItems(ops, opIndices, els, elementIds, groupId);
    if (opIndices.length > 0) {
      if (!pageInkOpsRef.current[questionId]) pageInkOpsRef.current[questionId] = {};
      pageInkOpsRef.current[questionId][pageIndex] = nextOps;
    }
    if (elementIds.length > 0) {
      setPageElements((prev) => ({ ...prev, [sheetKey]: nextElements }));
    }
    setLayerTick((t) => t + 1);
    onNotify('បានចាប់ក្រុមធាតុដែលបានជ្រើស!', 'success');
  }, [lassoSelection, pageElements, onNotify]);

  const handleUngroupLassoSelection = useCallback(() => {
    if (!lassoSelection) return;
    const { questionId, pageIndex, opIndices, elementIds } = lassoSelection;
    const sheetKey = makePageElementsKey(questionId, pageIndex);
    const ops = pageInkOpsRef.current[questionId]?.[pageIndex] || [];
    const els = pageElements[sheetKey] || [];
    const { nextOps, nextElements } = ungroupSelectedItems(ops, opIndices, els, elementIds);
    if (opIndices.length > 0) {
      if (!pageInkOpsRef.current[questionId]) pageInkOpsRef.current[questionId] = {};
      pageInkOpsRef.current[questionId][pageIndex] = nextOps;
    }
    if (elementIds.length > 0) {
      setPageElements((prev) => ({ ...prev, [sheetKey]: nextElements }));
    }
    setLayerTick((t) => t + 1);
    onNotify('បានបំបែកក្រុមរួចរាល់', 'info');
  }, [lassoSelection, pageElements, onNotify]);

  const handleReorderLassoSelection = useCallback(
    (action: LayerOrderAction) => {
      if (!lassoSelection) return;
      const { questionId, pageIndex, opIndices, elementIds } = lassoSelection;
      const sheetKey = makePageElementsKey(questionId, pageIndex);
      let nextOpIndices = opIndices;
      let nextOps = pageInkOpsRef.current[questionId]?.[pageIndex] || [];
      if (opIndices.length > 0 && nextOps.length > 1) {
        undoStackRef.current.push({ kind: 'restore-sheet', ops: cloneVectorInkOps(nextOps) });
        if (undoStackRef.current.length > MAX_UNDO_STEPS) undoStackRef.current.shift();
        const reordered = reorderVectorInkOps(nextOps, opIndices, action);
        nextOps = reordered.nextOps;
        nextOpIndices = reordered.nextIndices;
        if (!pageInkOpsRef.current[questionId]) pageInkOpsRef.current[questionId] = {};
        pageInkOpsRef.current[questionId][pageIndex] = nextOps;
        restorePageSnapshot(questionId, pageIndex);
        saveCurrentPageSnapshot(questionId, pageIndex);
      }
      const els = pageElements[sheetKey] || [];
      let nextEls = els;
      if (elementIds.length > 0 && els.length > 1) {
        nextEls = reorderPaperElements(els, elementIds, action);
        setPageElements((prev) => ({ ...prev, [sheetKey]: nextEls }));
      }
      const nextBounds = computeCombinedSelectionBounds(nextOps, nextOpIndices, nextEls, elementIds, 8);
      if (nextBounds) {
        setLassoSelection({
          questionId,
          pageIndex,
          opIndices: nextOpIndices,
          elementIds,
          bounds: nextBounds,
        });
      }
    },
    [lassoSelection, pageElements, restorePageSnapshot, saveCurrentPageSnapshot]
  );

  const handleGroupSelectedElements = useCallback(() => {
    const activeQ = sessionQuestions?.[currentIndex];
    if (!activeQ || selectedElementIds.length < 2) {
      onNotify('សូមជ្រើសរើសយ៉ាងតិច ២ ធាតុដើម្បីចាប់ក្រុម', 'info');
      return;
    }
    const sheetKey = makePageElementsKey(activeQ.id, activePageIndex);
    const groupId = `grp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setPageElements((prev) => {
      const els = prev[sheetKey] || [];
      const { nextElements } = groupSelectedItems([], [], els, selectedElementIds, groupId);
      return { ...prev, [sheetKey]: nextElements };
    });
    onNotify('បានចាប់ក្រុមធាតុរួចរាល់!', 'success');
  }, [sessionQuestions, currentIndex, activePageIndex, selectedElementIds, onNotify]);

  const handleUngroupSelectedElements = useCallback(() => {
    const activeQ = sessionQuestions?.[currentIndex];
    if (!activeQ || selectedElementIds.length === 0) return;
    const sheetKey = makePageElementsKey(activeQ.id, activePageIndex);
    setPageElements((prev) => {
      const els = prev[sheetKey] || [];
      const { nextElements } = ungroupSelectedItems([], [], els, selectedElementIds);
      return { ...prev, [sheetKey]: nextElements };
    });
    onNotify('បានបំបែកក្រុមរួចរាល់', 'info');
  }, [sessionQuestions, currentIndex, activePageIndex, selectedElementIds, onNotify]);

  const handleReorderSelectedElements = useCallback(
    (action: LayerOrderAction) => {
      const activeQ = sessionQuestions?.[currentIndex];
      if (!activeQ || selectedElementIds.length === 0) return;
      const sheetKey = makePageElementsKey(activeQ.id, activePageIndex);
      setPageElements((prev) => {
        const els = prev[sheetKey] || [];
        return { ...prev, [sheetKey]: reorderPaperElements(els, selectedElementIds, action) };
      });
    },
    [sessionQuestions, currentIndex, activePageIndex, selectedElementIds]
  );

  const handleLayerSelectOp = useCallback(
    (opIndex: number) => {
      const activeQ = sessionQuestions?.[currentIndex];
      if (!activeQ) return;
      const sheetKey = makePageElementsKey(activeQ.id, activePageIndex);
      const ops = pageInkOpsRef.current[activeQ.id]?.[activePageIndex] || [];
      const els = pageElements[sheetKey] || [];
      const expanded = expandSelectionWithGroups(ops, [opIndex], els, []);
      const bounds = computeCombinedSelectionBounds(
        ops,
        expanded.opIndices,
        els,
        expanded.elementIds,
        8
      );
      if (bounds) {
        setTool('lasso');
        setLassoSelection({
          questionId: activeQ.id,
          pageIndex: activePageIndex,
          opIndices: expanded.opIndices,
          elementIds: expanded.elementIds,
          bounds,
        });
        setSelectedElementIds(expanded.elementIds);
      }
    },
    [sessionQuestions, currentIndex, activePageIndex, pageElements]
  );

  const handleLayerSelectElement = useCallback(
    (elementId: string) => {
      const activeQ = sessionQuestions?.[currentIndex];
      if (!activeQ) return;
      const sheetKey = makePageElementsKey(activeQ.id, activePageIndex);
      const ops = pageInkOpsRef.current[activeQ.id]?.[activePageIndex] || [];
      const els = pageElements[sheetKey] || [];
      const expanded = expandSelectionWithGroups(ops, [], els, [elementId]);
      if (expanded.opIndices.length > 0) {
        const bounds = computeCombinedSelectionBounds(
          ops,
          expanded.opIndices,
          els,
          expanded.elementIds,
          8
        );
        if (bounds) {
          setTool('lasso');
          setLassoSelection({
            questionId: activeQ.id,
            pageIndex: activePageIndex,
            opIndices: expanded.opIndices,
            elementIds: expanded.elementIds,
            bounds,
          });
        }
      } else {
        setSelectedElementIds(expanded.elementIds);
      }
    },
    [sessionQuestions, currentIndex, activePageIndex, pageElements]
  );

  const handleLayerReorderOp = useCallback(
    (opIndex: number, action: LayerOrderAction) => {
      const activeQ = sessionQuestions?.[currentIndex];
      if (!activeQ) return;
      const ops = pageInkOpsRef.current[activeQ.id]?.[activePageIndex] || [];
      if (ops.length <= 1) return;
      undoStackRef.current.push({ kind: 'restore-sheet', ops: cloneVectorInkOps(ops) });
      if (undoStackRef.current.length > MAX_UNDO_STEPS) undoStackRef.current.shift();
      const reordered = reorderVectorInkOps(ops, [opIndex], action);
      if (!pageInkOpsRef.current[activeQ.id]) pageInkOpsRef.current[activeQ.id] = {};
      pageInkOpsRef.current[activeQ.id][activePageIndex] = reordered.nextOps;
      restorePageSnapshot(activeQ.id, activePageIndex);
      saveCurrentPageSnapshot(activeQ.id, activePageIndex);
      setLayerTick((t) => t + 1);
      if (
        lassoSelection &&
        lassoSelection.questionId === activeQ.id &&
        lassoSelection.pageIndex === activePageIndex
      ) {
        const sheetKey = makePageElementsKey(activeQ.id, activePageIndex);
        const els = pageElements[sheetKey] || [];
        const nextBounds = computeCombinedSelectionBounds(
          reordered.nextOps,
          reordered.nextIndices,
          els,
          [],
          8
        );
        if (nextBounds) {
          setLassoSelection({
            questionId: activeQ.id,
            pageIndex: activePageIndex,
            opIndices: reordered.nextIndices,
            elementIds: [],
            bounds: nextBounds,
          });
        }
      }
    },
    [sessionQuestions, currentIndex, activePageIndex, restorePageSnapshot, saveCurrentPageSnapshot, lassoSelection, pageElements]
  );

  const handleLayerReorderElement = useCallback(
    (elementId: string, action: LayerOrderAction) => {
      const activeQ = sessionQuestions?.[currentIndex];
      if (!activeQ) return;
      const sheetKey = makePageElementsKey(activeQ.id, activePageIndex);
      setPageElements((prev) => ({
        ...prev,
        [sheetKey]: reorderPaperElements(prev[sheetKey] || [], [elementId], action),
      }));
    },
    [sessionQuestions, currentIndex, activePageIndex]
  );

  const handleLayerDeleteOp = useCallback(
    (opIndex: number) => {
      const activeQ = sessionQuestions?.[currentIndex];
      if (!activeQ) return;
      const ops = pageInkOpsRef.current[activeQ.id]?.[activePageIndex] || [];
      undoStackRef.current.push({ kind: 'restore-sheet', ops: cloneVectorInkOps(ops) });
      if (undoStackRef.current.length > MAX_UNDO_STEPS) undoStackRef.current.shift();
      pageInkOpsRef.current[activeQ.id][activePageIndex] = removeSelectedVectorInkOps(ops, [opIndex]);
      restorePageSnapshot(activeQ.id, activePageIndex);
      saveCurrentPageSnapshot(activeQ.id, activePageIndex);
      setLayerTick((t) => t + 1);
      if (lassoSelection) clearLassoSelection();
    },
    [sessionQuestions, currentIndex, activePageIndex, restorePageSnapshot, saveCurrentPageSnapshot, lassoSelection, clearLassoSelection]
  );

  const handleLayerDeleteElement = useCallback(
    (elementId: string) => {
      const activeQ = sessionQuestions?.[currentIndex];
      if (!activeQ) return;
      const sheetKey = makePageElementsKey(activeQ.id, activePageIndex);
      setPageElements((prev) => ({
        ...prev,
        [sheetKey]: (prev[sheetKey] || []).filter((el) => el.id !== elementId),
      }));
      setSelectedElementIds((prev) => prev.filter((id) => id !== elementId));
      if (lassoSelection) clearLassoSelection();
    },
    [sessionQuestions, currentIndex, activePageIndex, lassoSelection, clearLassoSelection]
  );

  const activeSheetKey = sessionQuestions?.[currentIndex]
    ? makePageElementsKey(sessionQuestions[currentIndex].id, activePageIndex)
    : '';

  const currentSheetElements = useMemo(
    () => (activeSheetKey ? pageElements[activeSheetKey] || [] : []),
    [pageElements, activeSheetKey]
  );

  const currentSheetWordBlocks = useMemo(() => {
    if (!activeSheetKey) return [createEmptyWordBlock()];
    return pageWordDocs[activeSheetKey] || [
      createEmptyWordBlock({ fontFamily: textFont, fontSize: textSize, color: penColor }),
    ];
  }, [pageWordDocs, activeSheetKey, textFont, textSize, penColor]);

  const anySheetHasWordContent = useMemo(
    () => Object.values(pageWordDocs).some((blocks) => wordBlocksHaveContent(blocks)),
    [pageWordDocs]
  );

  const handleChangeCurrentWordBlocks = useCallback(
    (nextBlocks: WordParagraphBlock[]) => {
      if (!activeSheetKey) return;
      setPageWordDocs((prev) => ({
        ...prev,
        [activeSheetKey]: nextBlocks,
      }));
    },
    [activeSheetKey]
  );

  const selectedElements = useMemo(() => {
    if (selectedElementIds.length === 0) return [];
    const set = new Set(selectedElementIds);
    return currentSheetElements.filter((el) => set.has(el.id));
  }, [currentSheetElements, selectedElementIds]);

  const selectedElement = useMemo(() => {
    if (selectedElementIds.length === 0) return null;
    const primaryId = selectedElementIds[selectedElementIds.length - 1];
    return currentSheetElements.find((el) => el.id === primaryId) || null;
  }, [currentSheetElements, selectedElementIds]);

  const editingImageElement = useMemo(() => {
    if (!editingImageElementId) return null;
    const found = currentSheetElements.find(
      (el) => el.id === editingImageElementId && el.type === 'image'
    );
    return found && found.type === 'image' ? found : null;
  }, [currentSheetElements, editingImageElementId]);

  const appendElementToCurrentSheet = useCallback(
    (element: PaperElement) => {
      if (!activeSheetKey) return;
      setPageElements((prev) => ({
        ...prev,
        [activeSheetKey]: [...(prev[activeSheetKey] || []), element],
      }));
      setSelectedElementIds([element.id]);
    },
    [activeSheetKey]
  );

  const handleChangeElement = useCallback(
    (updated: PaperElement) => {
      if (!activeSheetKey) return;
      setPageElements((prev) => ({
        ...prev,
        [activeSheetKey]: (prev[activeSheetKey] || []).map((el) =>
          el.id === updated.id ? updated : el
        ),
      }));
    },
    [activeSheetKey]
  );

  const handleReplaceSheetElements = useCallback(
    (nextAll: PaperElement[]) => {
      if (!activeSheetKey) return;
      setPageElements((prev) => ({
        ...prev,
        [activeSheetKey]: nextAll,
      }));
    },
    [activeSheetKey]
  );

  const handleBatchUpdateSelectedElements = useCallback(
    (updater: (el: PaperElement) => PaperElement) => {
      if (!activeSheetKey || selectedElementIds.length === 0) return;
      const set = new Set(selectedElementIds);
      setPageElements((prev) => ({
        ...prev,
        [activeSheetKey]: (prev[activeSheetKey] || []).map((el) =>
          set.has(el.id) ? updater(el) : el
        ),
      }));
    },
    [activeSheetKey, selectedElementIds]
  );

  const handleDeleteElement = useCallback(
    (id: string) => {
      if (!activeSheetKey) return;
      setPageElements((prev) => ({
        ...prev,
        [activeSheetKey]: (prev[activeSheetKey] || []).filter((el) => el.id !== id),
      }));
      setSelectedElementIds((prev) => prev.filter((itemId) => itemId !== id));
    },
    [activeSheetKey]
  );

  const handleDeleteSelectedElements = useCallback(() => {
    if (!activeSheetKey || selectedElementIds.length === 0) return;
    const set = new Set(selectedElementIds);
    const count = selectedElementIds.length;
    setPageElements((prev) => ({
      ...prev,
      [activeSheetKey]: (prev[activeSheetKey] || []).filter((el) => !set.has(el.id)),
    }));
    setSelectedElementIds([]);
    onNotify(`បានលុបធាតុ ${count}`, 'info');
  }, [activeSheetKey, selectedElementIds, onNotify]);

  const handleCopySelectedElements = useCallback(() => {
    if (selectedElementIds.length === 0) {
      onNotify('សូមជ្រើសរើសធាតុ (TextBox / តារាង / រូបភាព) យ៉ាងតិច ១ មុននឹងចម្លង', 'warning');
      return;
    }
    const copied = copySelectedElements(currentSheetElements, selectedElementIds);
    if (copied.length === 0) return;
    setClipboardState((prev) => ({
      ...prev,
      elements: copied,
      pasteGeneration: 0,
    }));
    onNotify(
      `បានចម្លងធាតុ ${copied.length} — អាចបិទភ្ជាប់លើទំព័រនេះ ទំព័រផ្សេង ឬ Slide បាន!`,
      'success'
    );
  }, [currentSheetElements, selectedElementIds, onNotify]);

  const handlePasteCopiedElements = useCallback(() => {
    if (!activeSheetKey || clipboardState.elements.length === 0) {
      onNotify('មិនទាន់មានធាតុដែលបានចម្លងទុកទេ', 'warning');
      return;
    }
    const nextStep = clipboardState.pasteGeneration + 1;
    const { pasted, selectedIds: newIds } = pasteCopiedElements(
      clipboardState.elements,
      {
        pasteStep: nextStep,
        maxWidth: logicalSizeRef.current.width,
        maxHeight: logicalSizeRef.current.height,
      }
    );
    if (pasted.length === 0) return;
    setPageElements((prev) => ({
      ...prev,
      [activeSheetKey]: [...(prev[activeSheetKey] || []), ...pasted],
    }));
    setClipboardState((prev) => ({
      ...prev,
      pasteGeneration: nextStep,
    }));
    setSelectedElementIds(newIds);
    setTool((prev) => (prev === 'text' ? 'text' : 'select'));
    setMobileToolbarSection('word');
    onNotify(`បានបិទភ្ជាប់ធាតុ ${pasted.length} ទៅលើក្រដាស!`, 'success');
  }, [activeSheetKey, clipboardState.elements, clipboardState.pasteGeneration, onNotify]);

  const handleCopyFormat = useCallback(() => {
    if (selectedElement) {
      const fmt = extractFormatFromElement(selectedElement);
      setClipboardState((prev) => ({ ...prev, copiedFormat: fmt }));
      setFormatPainterActive(true);
      onNotify(
        `បានចម្លង${describeCopiedFormatLabel(fmt)} — ចុចលើធាតុ ១ ឬច្រើនដើម្បីដាក់ទម្រង់!`,
        'success'
      );
      return;
    }
    if (tool === 'text') {
      const fmt = extractFormatFromWordState(wordSelection);
      setClipboardState((prev) => ({ ...prev, copiedFormat: fmt }));
      setFormatPainterActive(true);
      onNotify(
        'បានចម្លងទម្រង់អក្សរ Word — ចុចលើអក្សរ Word ឬ TextBox/តារាង ដើម្បីដាក់ទម្រង់!',
        'success'
      );
      return;
    }
    onNotify('សូមជ្រើសរើសធាតុ ១ ឬចូលសរសេរ Word មុននឹងចម្លងទម្រង់', 'warning');
  }, [selectedElement, tool, wordSelection, onNotify]);

  const handleApplyCopiedFormat = useCallback(() => {
    const fmt = clipboardState.copiedFormat;
    if (!fmt) {
      onNotify('សូមចុច "ចម្លងទម្រង់" ជាមុនសិន', 'warning');
      return;
    }
    if (selectedElementIds.length > 0 && activeSheetKey) {
      const { nextElements, updatedCount } = applyFormatToElements(
        currentSheetElements,
        selectedElementIds,
        fmt,
        logicalSizeRef.current.width
      );
      if (updatedCount === 0) {
        onNotify(
          'ទម្រង់ដែលបានចម្លងមិនត្រូវគ្នានឹងធាតុដែលបានជ្រើសទេ',
          'warning'
        );
        return;
      }
      setPageElements((prev) => ({
        ...prev,
        [activeSheetKey]: nextElements,
      }));
      setFormatPainterActive(false);
      onNotify(`បានដាក់ទម្រង់លើធាតុ ${updatedCount} ដោយជោគជ័យ!`, 'success');
      return;
    }
    if (tool === 'text') {
      const applied = wordEditorRef.current?.applyCopiedFormat(fmt) ?? false;
      if (applied) {
        setFormatPainterActive(false);
        onNotify('បានដាក់ទម្រង់អក្សរលើ Word ដោយជោគជ័យ!', 'success');
      } else {
        onNotify('ទម្រង់រូបភាពមិនអាចដាក់លើអត្ថបទ Word បានទេ', 'warning');
      }
      return;
    }
    onNotify('សូមជ្រើសរើសធាតុ ១ ឬច្រើន ឬចុចលើអត្ថបទ Word ដើម្បីដាក់ទម្រង់', 'info');
  }, [
    clipboardState.copiedFormat,
    selectedElementIds,
    activeSheetKey,
    currentSheetElements,
    tool,
    onNotify,
  ]);

  const handleTapElementWithFormatPainter = useCallback(
    (targetId: string) => {
      const fmt = clipboardState.copiedFormat;
      if (!fmt || !activeSheetKey) {
        setFormatPainterActive(false);
        return;
      }
      const { nextElements, updatedCount } = applyFormatToElements(
        currentSheetElements,
        [targetId],
        fmt,
        logicalSizeRef.current.width
      );
      if (updatedCount > 0) {
        setPageElements((prev) => ({
          ...prev,
          [activeSheetKey]: nextElements,
        }));
        setSelectedElementIds([targetId]);
        onNotify('បានដាក់ទម្រង់លើធាតុ!', 'success');
      } else {
        onNotify('ទម្រង់ដែលបានចម្លងមិនត្រូវគ្នានឹងប្រភេទធាតុនេះទេ', 'warning');
      }
    },
    [clipboardState.copiedFormat, activeSheetKey, currentSheetElements, onNotify]
  );

  const applyFontSizeToSelectionOrDefault = useCallback(
    (rawSize: number, focusWordEditor = true) => {
      const nextSize = clampFontSize(rawSize);
      setTextSize(nextSize);
      setFontSizeInput(String(nextSize));
      if (selectedElementIds.length > 1) {
        handleBatchUpdateSelectedElements((el) => {
          if (el.type === 'textbox') {
            const { width: nextWidth, height: nextHeight } =
              computeScaledTextBoxDimensions(
                el,
                nextSize,
                logicalSizeRef.current.width
              );
            return {
              ...el,
              fontSize: nextSize,
              width: nextWidth,
              height: nextHeight,
            };
          }
          if (el.type === 'table') {
            return { ...el, fontSize: Math.min(72, nextSize) };
          }
          return el;
        });
      } else if (selectedElement?.type === 'textbox') {
        const { width: nextWidth, height: nextHeight } = computeScaledTextBoxDimensions(
          selectedElement,
          nextSize,
          logicalSizeRef.current.width
        );
        handleChangeElement({
          ...selectedElement,
          fontSize: nextSize,
          width: nextWidth,
          height: nextHeight,
        });
      } else if (selectedElement?.type === 'table') {
        handleChangeElement({
          ...selectedElement,
          fontSize: Math.min(72, nextSize),
        });
      } else if (tool === 'text') {
        wordEditorRef.current?.applyInlineStyle(
          { fontSize: nextSize },
          { focusEditor: focusWordEditor }
        );
      }
    },
    [
      selectedElementIds.length,
      selectedElement,
      handleBatchUpdateSelectedElements,
      handleChangeElement,
      tool,
    ]
  );

  useEffect(() => {
    if (
      selectedElement &&
      (selectedElement.type === 'textbox' || selectedElement.type === 'table')
    ) {
      setFontSizeInput(String(selectedElement.fontSize));
    } else if (tool === 'text') {
      setFontSizeInput(String(wordSelection.fontSize));
    } else {
      setFontSizeInput(String(textSize));
    }
  }, [selectedElement, textSize, tool, wordSelection.fontSize]);

  const handleAddTextBoxAt = useCallback(
    (x: number, y: number) => {
      const tb = createTextBoxElement({
        x,
        y,
        fontFamily: textFont,
        fontSize: textSize,
        color: penColor,
      });
      appendElementToCurrentSheet(tb);
      setTool('select');
      setMobileToolbarSection('word');
    },
    [appendElementToCurrentSheet, textFont, textSize, penColor]
  );

  const handleQuickAddTextBox = () => {
    const offset = (currentSheetElements.length % 5) * 24;
    handleAddTextBoxAt(105 + offset, 52 + offset);
  };

  const activateWordPaperMode = () => {
    setSelectedElementId(null);
    setTool('text');
    setMobileToolbarSection('word');
    window.setTimeout(() => wordEditorRef.current?.focus(), 30);
  };

  const handleInsertTable = (rows: number, cols: number) => {
    const offset = (currentSheetElements.length % 4) * 24;
    const tbl = createTableElement({
      x: 105 + offset,
      y: 64 + offset,
      rows,
      cols,
      fontFamily: textFont,
      fontSize: Math.min(72, clampFontSize(textSize)),
      color: penColor,
    });
    appendElementToCurrentSheet(tbl);
    setShowTableMenu(false);
    setTool('select');
    onNotify(`បានបន្ថែមតារាង ${rows}×${cols}`, 'success');
  };

  const insertImageFile = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        const src = typeof reader.result === 'string' ? reader.result : '';
        if (!src) return;
        const img = new Image();
        img.onload = () => {
          const maxDim = 1600;
          let finalSrc = src;
          if (img.naturalWidth > maxDim || img.naturalHeight > maxDim) {
            const ratio = Math.min(maxDim / img.naturalWidth, maxDim / img.naturalHeight);
            const tmp = document.createElement('canvas');
            tmp.width = Math.round(img.naturalWidth * ratio);
            tmp.height = Math.round(img.naturalHeight * ratio);
            const tCtx = tmp.getContext('2d');
            if (tCtx) {
              tCtx.drawImage(img, 0, 0, tmp.width, tmp.height);
              finalSrc = tmp.toDataURL('image/png');
            }
          }
          const offset = (currentSheetElements.length % 4) * 20;
          const imgEl = createImageElement({
            x: 110 + offset,
            y: 50 + offset,
            src: finalSrc,
            naturalWidth: img.naturalWidth,
            naturalHeight: img.naturalHeight,
            maxInitialWidth: 340,
          });
          appendElementToCurrentSheet(imgEl);
          setTool((prev) => (prev === 'text' ? 'text' : 'select'));
          onNotify('បានបញ្ចូលរូបភាពទៅលើក្រដាស!', 'success');
        };
        img.src = src;
      };
      reader.readAsDataURL(file);
    },
    [appendElementToCurrentSheet, currentSheetElements.length, onNotify]
  );

  // Support Ctrl+V image paste OR internal element paste directly onto the active writing sheet
  useEffect(() => {
    if (!sessionQuestions || slideshowOpen || editingImageElementId) return;
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (items) {
        for (const item of Array.from(items)) {
          if (item.type.startsWith('image/')) {
            const blob = item.getAsFile();
            if (blob) {
              e.preventDefault();
              insertImageFile(blob);
              return;
            }
          }
        }
      }
      const active = document.activeElement as HTMLElement | null;
      const inEditable =
        active &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.tagName === 'SELECT' ||
          active.isContentEditable);
      if (!inEditable && clipboardState.elements.length > 0) {
        e.preventDefault();
        handlePasteCopiedElements();
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [
    sessionQuestions,
    slideshowOpen,
    editingImageElementId,
    insertImageFile,
    clipboardState.elements.length,
    handlePasteCopiedElements,
  ]);

  // Keyboard shortcuts for element Copy (Ctrl+C), Duplicate (Ctrl+D), Paste (Ctrl+V), Delete, Escape
  useEffect(() => {
    if (!sessionQuestions || slideshowOpen || editingImageElementId || showExportModal) {
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      const active = document.activeElement as HTMLElement | null;
      const inEditable =
        active &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.tagName === 'SELECT' ||
          active.isContentEditable);

      if (e.key === 'Escape') {
        if (formatPainterActive) {
          setFormatPainterActive(false);
          return;
        }
        if (selectedElementIds.length > 0 && !inEditable) {
          setSelectedElementIds([]);
        }
        return;
      }

      if (inEditable) return;

      const isMod = e.ctrlKey || e.metaKey;
      if (isMod && e.shiftKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        handleCopyPage();
      } else if (isMod && e.shiftKey && e.key.toLowerCase() === 'x') {
        e.preventDefault();
        handleCutPage();
      } else if (isMod && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleDuplicatePage();
      } else if (isMod && e.shiftKey && e.key.toLowerCase() === 'v') {
        if (copiedPage) {
          e.preventDefault();
          handlePastePage();
        }
      } else if (isMod && e.key.toLowerCase() === 'c' && selectedElementIds.length > 0) {
        e.preventDefault();
        handleCopySelectedElements();
      } else if (isMod && e.key.toLowerCase() === 'v' && clipboardState.elements.length > 0) {
        e.preventDefault();
        handlePasteCopiedElements();
      } else if (isMod && e.key.toLowerCase() === 'd' && selectedElementIds.length > 0) {
        e.preventDefault();
        const copied = copySelectedElements(currentSheetElements, selectedElementIds);
        if (copied.length > 0 && activeSheetKey) {
          const { pasted, selectedIds: newIds } = pasteCopiedElements(copied, {
            pasteStep: 1,
            maxWidth: logicalSizeRef.current.width,
            maxHeight: logicalSizeRef.current.height,
          });
          setPageElements((prev) => ({
            ...prev,
            [activeSheetKey]: [...(prev[activeSheetKey] || []), ...pasted],
          }));
          setSelectedElementIds(newIds);
          onNotify(`បានចម្លងស្ទួនធាតុ ${pasted.length}`, 'success');
        }
      } else if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        selectedElementIds.length > 0
      ) {
        e.preventDefault();
        handleDeleteSelectedElements();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    sessionQuestions,
    slideshowOpen,
    editingImageElementId,
    showExportModal,
    formatPainterActive,
    selectedElementIds,
    clipboardState.elements.length,
    currentSheetElements,
    activeSheetKey,
    copiedPage,
    handleCopyPage,
    handleCutPage,
    handleDuplicatePage,
    handlePastePage,
    handleCopySelectedElements,
    handlePasteCopiedElements,
    handleDeleteSelectedElements,
    onNotify,
  ]);

  const getPointerPosFromRect = (
    clientX: number,
    clientY: number,
    pointerType: string,
    pressure: number,
    rect: DOMRect
  ) => {
    const logicalW = logicalSizeRef.current.width || rect.width || 1;
    const logicalH = logicalSizeRef.current.height || rect.height || 1;
    const scaleX = rect.width > 0 ? logicalW / rect.width : 1 / (paperBaseScaleRef.current * paperZoomRef.current || 1);
    const scaleY = rect.height > 0 ? logicalH / rect.height : 1 / (paperBaseScaleRef.current * paperZoomRef.current || 1);
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
      pressure: pointerType === 'pen' && pressure > 0 ? pressure : 0.5,
    };
  };

  const updateSnapDot = (pt: { x: number; y: number } | null) => {
    const dot = snapDotRef.current;
    if (!dot) return;
    if (!pt) {
      dot.style.opacity = '0';
      return;
    }
    dot.style.opacity = '1';
    dot.style.left = `${pt.x - 5}px`;
    dot.style.top = `${pt.y - 5}px`;
  };

  const canSnapCurrentTool = () =>
    snapToRuler &&
    (tool === 'pen' ||
      tool === 'pencil' ||
      tool === 'highlighter' ||
      tool === 'line' ||
      tool === 'dashed');

  // Wrapper touch tracking so two-finger pinch-to-zoom & pan work (throttled with rAF & clamped cleanly)
  const handleWrapperPointerDownCapture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') {
      activeTouchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (
      easyTouchPointerModeRef.current &&
      !(e.pointerType === 'touch' && activeTouchesRef.current.size >= 2)
    ) {
      const wrapper = wrapperRef.current;
      if (wrapper) {
        const wRect = wrapper.getBoundingClientRect();
        const relX = Math.max(0, Math.min(wRect.width, e.clientX - wRect.left));
        const relY = Math.max(0, Math.min(wRect.height, e.clientY - wRect.top));
        const curPos = easyTouchPointerPosRef.current;
        const isTouchDrag = e.pointerType === 'touch';
        const startedOnLogo = Boolean(
          curPos &&
            isPointInsideEasyTouchPointerLogo(
              relX,
              relY,
              curPos.x,
              curPos.y,
              easyTouchLogoSize,
              easyTouchLogoId,
              easyTouchNoRing,
              undefined,
              Boolean(curPos.touchAnchor)
            )
        );
        pointerLogoTapRef.current.activeDown = {
          pointerId: e.pointerId,
          startX: relX,
          startY: relY,
          startedOnLogo,
          moved: false,
          pointerType: e.pointerType,
        };
        if (!startedOnLogo) {
          pointerLogoTapRef.current.lastTap = null;
          const nextPos = { x: relX, y: relY, pressing: true, touchAnchor: isTouchDrag };
          easyTouchPointerPosRef.current = nextPos;
          setEasyTouchPointerPos(nextPos);
          spawnPointerRipple(nextPos);
        } else if (curPos) {
          const nextPos = { ...curPos, pressing: true };
          easyTouchPointerPosRef.current = nextPos;
          setEasyTouchPointerPos(nextPos);
          spawnPointerRipple(nextPos);
        }
      }
    }

    if (e.pointerType !== 'touch') return;

    if (activeTouchesRef.current.size === 2) {
      if (smartHoldTimerRef.current !== null) {
        window.clearTimeout(smartHoldTimerRef.current);
        smartHoldTimerRef.current = null;
      }
      if (isDrawingRef.current) {
        isDrawingRef.current = false;
        activeStrokeOpRef.current = null;
        activeFreehandSegRef.current = null;
        highlighterPtsRef.current = [];
        smartRawPtsRef.current = [];
        smartSnapModeRef.current = 'none';
        smartSnapPayloadRef.current = null;
        penClippedRef.current = false;
        snapshotRef.current = null;
        lockedSnapRef.current = null;
        setActiveSnapOverlay(null);
        updateSnapDot(null);
        const cur = latestPenRef.current;
        const activeQ = cur.sessionQuestions?.[cur.currentIndex];
        if (activeQ) {
          restorePageSnapshot(activeQ.id, cur.activePageIndex);
        }
      }

      if (!canChangePaperZoom(zoomLockedRef.current)) {
        pinchStateRef.current = null;
        return;
      }

      const wrapper = wrapperRef.current;
      if (!wrapper) return;
      const wRect = wrapper.getBoundingClientRect();
      const pts = Array.from(activeTouchesRef.current.values());
      const dist0 = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const midX = (pts[0].x + pts[1].x) / 2 - wRect.left;
      const midY = (pts[0].y + pts[1].y) / 2 - wRect.top;
      const zoom0 = paperZoomRef.current;
      const eff0 = paperBaseScaleRef.current * zoom0;
      const pan0 = paperPanRef.current;

      pinchStateRef.current = {
        dist0,
        zoom0,
        anchorX: (midX - pan0.x) / eff0,
        anchorY: (midY - pan0.y) / eff0,
      };
    }
  };

  const handleWrapperPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' && activeTouchesRef.current.has(e.pointerId)) {
      activeTouchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (
      easyTouchPointerModeRef.current &&
      !(e.pointerType === 'touch' && activeTouchesRef.current.size >= 2)
    ) {
      const wrapper = wrapperRef.current;
      if (wrapper) {
        const wRect = wrapper.getBoundingClientRect();
        const relX = Math.max(0, Math.min(wRect.width, e.clientX - wRect.left));
        const relY = Math.max(0, Math.min(wRect.height, e.clientY - wRect.top));
        const activeDown = pointerLogoTapRef.current.activeDown;
        if (activeDown && activeDown.pointerId === e.pointerId) {
          if (Math.hypot(relX - activeDown.startX, relY - activeDown.startY) > 10) {
            activeDown.moved = true;
          }
        }
        if (!activeDown || !activeDown.startedOnLogo || activeDown.moved) {
          const nextPos = {
            x: relX,
            y: relY,
            pressing: e.buttons > 0 || e.pointerType !== 'mouse',
            touchAnchor: e.pointerType === 'touch',
          };
          easyTouchPointerPosRef.current = nextPos;
          setEasyTouchPointerPos(nextPos);
        }
      }
    }

    if (e.pointerType !== 'touch' || !activeTouchesRef.current.has(e.pointerId)) return;

    if (!canChangePaperZoom(zoomLockedRef.current)) return;

    if (activeTouchesRef.current.size >= 2 && pinchStateRef.current) {
      const wrapper = wrapperRef.current;
      if (!wrapper) return;
      const wRect = wrapper.getBoundingClientRect();
      const pts = Array.from(activeTouchesRef.current.values());
      const dist1 = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const midX1 = (pts[0].x + pts[1].x) / 2 - wRect.left;
      const midY1 = (pts[0].y + pts[1].y) / 2 - wRect.top;

      const { dist0, zoom0, anchorX, anchorY } = pinchStateRef.current;
      const nextZoom = clampPaperZoom(zoom0 * (dist1 / dist0));
      const nextEff = paperBaseScaleRef.current * nextZoom;
      const nextPan = clampPaperPan(
        {
          x: midX1 - anchorX * nextEff,
          y: midY1 - anchorY * nextEff,
        },
        wrapper.clientWidth,
        wrapper.clientHeight,
        logicalSizeRef.current.width,
        logicalSizeRef.current.height,
        nextEff
      );
      pendingPinchZoomRef.current = { zoom: nextZoom, pan: nextPan };
      if (pinchRafRef.current === null) {
        pinchRafRef.current = window.requestAnimationFrame(() => {
          pinchRafRef.current = null;
          const pending = pendingPinchZoomRef.current;
          if (!pending) return;
          setPaperZoom(pending.zoom);
          setPaperPan(pending.pan);
        });
      }
    }
  };

  const handleWrapperPointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (easyTouchPointerModeRef.current) {
      const activeDown = pointerLogoTapRef.current.activeDown;
      pointerLogoTapRef.current.activeDown = null;
      if (
        e.type !== 'pointercancel' &&
        activeDown &&
        activeDown.pointerId === e.pointerId &&
        activeDown.startedOnLogo &&
        !activeDown.moved
      ) {
        const wrapper = wrapperRef.current;
        const wRect = wrapper?.getBoundingClientRect();
        const relX = wRect
          ? Math.max(0, Math.min(wRect.width, e.clientX - wRect.left))
          : activeDown.startX;
        const relY = wRect
          ? Math.max(0, Math.min(wRect.height, e.clientY - wRect.top))
          : activeDown.startY;
        const now = Date.now();
        const prevTap = pointerLogoTapRef.current.lastTap;
        if (prevTap && now - prevTap.at <= 480 && Math.hypot(relX - prevTap.x, relY - prevTap.y) <= 48) {
          if (e.pointerType === 'touch') {
            activeTouchesRef.current.delete(e.pointerId);
            if (activeTouchesRef.current.size < 2) {
              pinchStateRef.current = null;
            }
          }
          exitEasyTouchPointerMode();
          return;
        }
        pointerLogoTapRef.current.lastTap = { x: relX, y: relY, at: now };
      } else if (activeDown && activeDown.moved) {
        pointerLogoTapRef.current.lastTap = null;
      }

      setEasyTouchPointerPos((prev) => {
        const next = prev ? { ...prev, pressing: false } : prev;
        easyTouchPointerPosRef.current = next;
        return next;
      });
    }
    if (e.pointerType !== 'touch') return;
    activeTouchesRef.current.delete(e.pointerId);
    if (activeTouchesRef.current.size < 2) {
      pinchStateRef.current = null;
    }
  };

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper || !sessionQuestions) return;

    const handleNativeWheel = (e: WheelEvent) => {
      const wRect = wrapper.getBoundingClientRect();
      const wrapperW = wrapper.clientWidth;
      const wrapperH = wrapper.clientHeight;
      const logicalW = logicalSizeRef.current.width;
      const logicalH = logicalSizeRef.current.height;
      const baseScale = paperBaseScaleRef.current;

      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        if (!canChangePaperZoom(zoomLockedRef.current)) return;
        const delta = e.deltaY < 0 ? 0.15 : -0.15;
        const cx = e.clientX - wRect.left;
        const cy = e.clientY - wRect.top;
        const prevZoom = paperZoomRef.current;
        const nextZoom = clampPaperZoom(prevZoom + delta);
        if (nextZoom === prevZoom) return;
        const prevEff = baseScale * prevZoom;
        const nextEff = baseScale * nextZoom;
        const anchorX = (cx - paperPanRef.current.x) / prevEff;
        const anchorY = (cy - paperPanRef.current.y) / prevEff;
        setPaperZoom(nextZoom);
        setPaperPan(
          clampPaperPan(
            { x: cx - anchorX * nextEff, y: cy - anchorY * nextEff },
            wrapperW,
            wrapperH,
            logicalW,
            logicalH,
            nextEff
          )
        );
        return;
      }

      if (pageLockedRef.current) return;
      const eff = baseScale * paperZoomRef.current;
      if (logicalH * eff > wrapperH || logicalW * eff > wrapperW) {
        setPaperPan((prev) =>
          clampPaperPan(
            { x: prev.x - e.deltaX, y: prev.y - e.deltaY },
            wrapperW,
            wrapperH,
            logicalW,
            logicalH,
            eff
          )
        );
      }
    };

    wrapper.addEventListener('wheel', handleNativeWheel, { passive: false });
    return () => wrapper.removeEventListener('wheel', handleNativeWheel);
  }, [sessionQuestions]);

  const drawHighlighterPass = (
    ctx: CanvasRenderingContext2D,
    canvas: HTMLCanvasElement,
    segments: { x: number; y: number }[][],
    color: string,
    lineWidth: number
  ) => {
    if (snapshotRef.current) {
      restoreCanvasFromSnapshot(canvas, snapshotRef.current, backingScaleRef.current);
    } else {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
      ctx.setTransform(backingScaleRef.current, 0, 0, backingScaleRef.current, 0, 0);
    }
    if (segments.length === 0) return;

    ctx.save();
    ctx.setTransform(backingScaleRef.current, 0, 0, backingScaleRef.current, 0, 0);
    applyOpenRulersExclusionClip(
      ctx,
      logicalSizeRef.current.width,
      logicalSizeRef.current.height,
      overlays
    );
    ctx.globalCompositeOperation = 'destination-over';
    ctx.globalAlpha = 0.65;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash([]);

    let hasStroke = false;
    ctx.beginPath();
    for (const poly of segments) {
      if (poly.length === 0) continue;
      if (poly.length === 1) {
        ctx.moveTo(poly[0].x, poly[0].y);
        ctx.lineTo(poly[0].x + 0.01, poly[0].y + 0.01);
        hasStroke = true;
        continue;
      }
      ctx.moveTo(poly[0].x, poly[0].y);
      for (let i = 1; i < poly.length; i += 1) {
        ctx.lineTo(poly[i].x, poly[i].y);
      }
      hasStroke = true;
    }
    if (hasStroke) {
      ctx.stroke();
    }
    ctx.restore();
  };

  const clearSmartHoldTimer = useCallback(() => {
    if (smartHoldTimerRef.current !== null) {
      window.clearTimeout(smartHoldTimerRef.current);
      smartHoldTimerRef.current = null;
    }
  }, []);

  const renderSmartShapePreviewOnCanvas = useCallback(
    (
      canvas: HTMLCanvasElement,
      ctx: CanvasRenderingContext2D,
      shapeType: SmartShapeKind,
      points: Point2D[],
      bounds: SmartShapeBounds,
      strokeTool: 'pen' | 'pencil',
      strokeColor: string,
      strokeW: number
    ) => {
      if (snapshotRef.current) {
        restoreCanvasFromSnapshot(canvas, snapshotRef.current, backingScaleRef.current);
      } else {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.restore();
      }
      ctx.save();
      ctx.setTransform(backingScaleRef.current, 0, 0, backingScaleRef.current, 0, 0);
      applyOpenRulersExclusionClip(
        ctx,
        logicalSizeRef.current.width,
        logicalSizeRef.current.height,
        overlays
      );
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = strokeTool === 'pencil' ? 0.86 : 1.0;
      ctx.strokeStyle = strokeColor;
      ctx.fillStyle = strokeColor;
      ctx.lineWidth = strokeW;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.setLineDash([]);
      drawSmartShapeGeometryOnCtx(ctx, shapeType, points, bounds);
      ctx.restore();
    },
    [overlays]
  );

  const scheduleSmartHoldCheck = useCallback(
    (
      strokeTool: 'pen' | 'pencil',
      strokeColor: string,
      baseWidth: number
    ) => {
      clearSmartHoldTimer();
      smartHoldTimerRef.current = window.setTimeout(() => {
        smartHoldTimerRef.current = null;
        if (
          !isDrawingRef.current ||
          !smartShapeEnabledRef.current ||
          lockedSnapRef.current ||
          smartSnapModeRef.current !== 'none'
        ) {
          return;
        }
        const pts = smartRawPtsRef.current;
        if (pts.length < 3) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = ctxRef.current || getFast2DContext(canvas);
        if (!ctx) return;

        const uniformW = computeActualToolStrokeWidth(strokeTool, baseWidth, 'mouse', 0.5);
        const closedRes = recognizeSmartShapeFromPoints(pts);
        if (closedRes) {
          smartSnapModeRef.current = 'closed';
          smartSnapPayloadRef.current = {
            shapeType: closedRes.shapeType,
            points: closedRes.points,
            bounds: closedRes.bounds,
          };
          renderSmartShapePreviewOnCanvas(
            canvas,
            ctx,
            closedRes.shapeType,
            closedRes.points,
            closedRes.bounds,
            strokeTool,
            strokeColor,
            uniformW
          );
          return;
        }

        const lineRes = analyzeStrokeForStraightLine(pts);
        if (lineRes) {
          smartSnapModeRef.current = 'line';
          smartSnapPayloadRef.current = {
            shapeType: 'line',
            points: [lineRes.from, lineRes.to],
            bounds: lineRes.bounds,
          };
          startPtRef.current = lineRes.from;
          lastPtRef.current = lineRes.to;
          renderSmartShapePreviewOnCanvas(
            canvas,
            ctx,
            'line',
            [lineRes.from, lineRes.to],
            lineRes.bounds,
            strokeTool,
            strokeColor,
            uniformW
          );
        }
      }, 390);
    },
    [clearSmartHoldTimer, renderSmartShapePreviewOnCanvas]
  );

  const beginCanvasStroke = (params: {
    clientX: number;
    clientY: number;
    pointerId: number;
    pointerType: string;
    pressure: number;
    captureEl?: HTMLElement;
  }) => {
    if (easyTouchPointerModeRef.current) return;
    if (tool === 'text') {
      wordEditorRef.current?.focus();
      return;
    }
    if (tool === 'select') return;
    if (params.pointerType === 'touch' && activeTouchesRef.current.size >= 2) return;
    if (palmRejection && params.pointerType === 'touch') return;

    if (
      !zoomLockedRef.current &&
      (!manualZoomUnlockedRef.current || params.pointerType === 'pen')
    ) {
      manualZoomUnlockedRef.current = false;
      zoomLockedRef.current = true;
      setZoomLocked(true);
    }

    if (tool === 'lasso') {
      const canvasEl = canvasRef.current;
      if (!canvasEl) return;
      const rect = canvasEl.getBoundingClientRect();
      canvasRectRef.current = rect;
      const rawPos = getPointerPosFromRect(
        params.clientX,
        params.clientY,
        params.pointerType,
        params.pressure,
        rect
      );
      const pos = { x: rawPos.x, y: rawPos.y };
      const cur = latestPenRef.current;
      const activeQ = cur.sessionQuestions?.[cur.currentIndex];
      if (!activeQ) return;
      const sheetKey = makePageElementsKey(activeQ.id, cur.activePageIndex);

      try {
        (params.captureEl || canvasEl).setPointerCapture(params.pointerId);
      } catch {
        // Ignore non-capturable pointers
      }

      setSmartShapeAssist(null);
      const onResizeHandle =
        lassoSelection &&
        lassoSelection.questionId === activeQ.id &&
        lassoSelection.pageIndex === cur.activePageIndex &&
        isPointOnResizeHandle(pos, lassoSelection.bounds, 18);
      const insideSelection =
        lassoSelection &&
        lassoSelection.questionId === activeQ.id &&
        lassoSelection.pageIndex === cur.activePageIndex &&
        isPointInsideBounds(pos, lassoSelection.bounds, 12);

      if (lassoSelection && (onResizeHandle || insideSelection)) {
        // Begin dragging or resizing selected ink + shapes + elements
        const ops = pageInkOpsRef.current[activeQ.id]?.[cur.activePageIndex] || [];
        const els = cur.pageElements[sheetKey] || [];
        lassoDragRef.current = {
          active: true,
          mode: onResizeHandle ? 'resize' : 'move',
          anchor: { x: lassoSelection.bounds.minX, y: lassoSelection.bounds.minY },
          startPt: pos,
          origOps: cloneVectorInkOps(ops),
          origElements: clonePageElementsList(els),
          origBounds: { ...lassoSelection.bounds },
          opIndices: [...lassoSelection.opIndices],
          elementIds: [...lassoSelection.elementIds],
          questionId: activeQ.id,
          pageIndex: cur.activePageIndex,
          sheetKey,
          moved: false,
        };
        isDrawingRef.current = true;
        return;
      }

      // Start drawing a new freehand lasso loop
      lassoDragRef.current = null;
      setLassoSelection(null);
      setSelectedElementIds([]);
      lassoPtsRef.current = [pos];
      setLassoPreviewPts([pos]);
      isDrawingRef.current = true;
      return;
    }

    clearSmartHoldTimer();
    smartRawPtsRef.current = [];
    smartSnapModeRef.current = 'none';
    smartSnapPayloadRef.current = null;
    setSmartShapeAssist(null);

    // Ensure backing resolution matches current zoom synchronously before starting stroke
    if (resizeCanvas()) {
      const activeQ = latestPenRef.current.sessionQuestions?.[latestPenRef.current.currentIndex];
      if (activeQ) {
        restorePageSnapshot(activeQ.id, latestPenRef.current.activePageIndex);
      }
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = ctxRef.current || getFast2DContext(canvas);
    if (!ctx) return;
    ctxRef.current = ctx;

    const scale = backingScaleRef.current;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    isDrawingRef.current = true;
    hasMovedRef.current = false;
    penClippedRef.current = false;
    try {
      (params.captureEl || canvas).setPointerCapture(params.pointerId);
    } catch {
      // Ignore synthetic/non-capturable pointers in automated environments
    }

    const rect = canvas.getBoundingClientRect();
    canvasRectRef.current = rect;

    const needsPreviewSnapshot =
      tool === 'highlighter' ||
      tool === 'line' ||
      tool === 'dashed' ||
      tool === 'rect' ||
      tool === 'arrow' ||
      tool === 'compass' ||
      tool === 'parabola' ||
      ((tool === 'pen' || tool === 'pencil') && smartShapeEnabledRef.current);
    snapshotRef.current = needsPreviewSnapshot ? cloneCanvasSnapshot(canvas) : null;

    const rawPos = getPointerPosFromRect(
      params.clientX,
      params.clientY,
      params.pointerType,
      params.pressure,
      rect
    );
    let pos = { x: rawPos.x, y: rawPos.y };

    lockedSnapRef.current = null;
    if (canSnapCurrentTool()) {
      const snap = snapPointerToRulers(pos, overlays, 26, null);
      if (snap.snapped && snap.overlayType && snap.edgeId) {
        lockedSnapRef.current = { overlayType: snap.overlayType, edgeId: snap.edgeId };
        pos = snap.point;
        setActiveSnapOverlay(snap.overlayType);
        updateSnapDot(pos);
      } else {
        setActiveSnapOverlay(null);
        updateSnapDot(null);
      }
    } else {
      setActiveSnapOverlay(null);
      updateSnapDot(null);
    }

    startPtRef.current = pos;
    lastPtRef.current = pos;
    batchAnchorRef.current = pos;

    const blockedStart =
      tool !== 'eraser' &&
      !lockedSnapRef.current &&
      isPointInsideSolidRulerBody(pos, overlays, 2.5);
    penClippedRef.current = blockedStart;
    const clipSnapshots =
      tool !== 'eraser' ? captureOpenRulerClipSnapshots(overlays, 1.5) : undefined;

    if (tool === 'highlighter') {
      const initW = computeActualToolStrokeWidth('highlighter', penWidth, params.pointerType, rawPos.pressure);
      activeStrokeWidthRef.current = initW;
      highlighterPtsRef.current = blockedStart ? [] : [[pos]];
      activeStrokeOpRef.current = {
        kind: 'highlighter',
        color: highlighterColor,
        alpha: 0.65,
        width: initW,
        segments: highlighterPtsRef.current,
        clips: clipSnapshots,
      };
      activeFreehandSegRef.current = null;
      if (!blockedStart) {
        drawHighlighterPass(ctx, canvas, highlighterPtsRef.current, highlighterColor, initW);
      }
      return;
    }

    highlighterPtsRef.current = [];
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash([]);

    if (tool === 'pen' || tool === 'pencil' || tool === 'eraser') {
      const initW = computeActualToolStrokeWidth(tool, penWidth, params.pointerType, rawPos.pressure);
      activeStrokeWidthRef.current = initW;
      ctx.lineWidth = initW;

      const activeStrokeColor = tool === 'pencil' ? pencilColor : penColor;
      const op: VectorInkOp = {
        kind: 'freehand',
        tool,
        color: activeStrokeColor,
        alpha: tool === 'pencil' ? 0.86 : 1.0,
        baseWidth: initW,
        segments: [],
        clips: clipSnapshots,
      };
      activeStrokeOpRef.current = op;
      if (!blockedStart) {
        const seg: FreehandInkSegment = {
          mode: lockedSnapRef.current ? 'linear' : 'quadratic',
          points: [{ x: pos.x, y: pos.y, w: initW }],
        };
        op.segments.push(seg);
        activeFreehandSegRef.current = seg;
        if ((tool === 'pen' || tool === 'pencil') && smartShapeEnabledRef.current && !lockedSnapRef.current) {
          smartRawPtsRef.current = [{ x: pos.x, y: pos.y }];
          smartHoldAnchorRef.current = { x: pos.x, y: pos.y };
        }
      } else {
        activeFreehandSegRef.current = null;
      }

      if (blockedStart) return;

      ctx.save();
      if (tool !== 'eraser') {
        applyOpenRulersExclusionClip(
          ctx,
          logicalSizeRef.current.width,
          logicalSizeRef.current.height,
          overlays
        );
      }
      if (tool === 'eraser') {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.globalAlpha = 1.0;
        ctx.fillStyle = '#000000';
      } else {
        const activeStrokeColor = tool === 'pencil' ? pencilColor : penColor;
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = tool === 'pencil' ? 0.86 : 1.0;
        ctx.strokeStyle = activeStrokeColor;
        ctx.fillStyle = activeStrokeColor;
      }

      ctx.beginPath();
      ctx.arc(pos.x, pos.y, initW * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      activeStrokeOpRef.current = null;
      activeFreehandSegRef.current = null;
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1.0;
    }
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    beginCanvasStroke({
      clientX: e.clientX,
      clientY: e.clientY,
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      pressure: e.pressure,
      captureEl: e.currentTarget,
    });
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch' && activeTouchesRef.current.size >= 2) return;
    if (!isDrawingRef.current) return;
    if (palmRejection && e.pointerType === 'touch') return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = ctxRef.current || getFast2DContext(canvas);
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    canvasRectRef.current = rect;
    const nativeEv = e.nativeEvent;

    if (tool === 'lasso') {
      const rawPos = getPointerPosFromRect(
        e.clientX,
        e.clientY,
        e.pointerType,
        e.pressure,
        rect
      );
      const pos = { x: rawPos.x, y: rawPos.y };
      const drag = lassoDragRef.current;
      if (drag && drag.active) {
        if (drag.mode === 'resize') {
          const origW = Math.max(8, drag.origBounds.maxX - drag.origBounds.minX);
          const origH = Math.max(8, drag.origBounds.maxY - drag.origBounds.minY);
          const sx = Math.max(0.15, (pos.x - drag.anchor.x) / origW);
          const sy = Math.max(0.15, (pos.y - drag.anchor.y) / origH);
          if (Math.abs(sx - 1) >= 0.01 || Math.abs(sy - 1) >= 0.01) {
            drag.moved = true;
          }
          let nextOps = drag.origOps;
          if (drag.opIndices.length > 0) {
            const opIdxSet = new Set(drag.opIndices);
            if (!pageInkOpsRef.current[drag.questionId]) {
              pageInkOpsRef.current[drag.questionId] = {};
            }
            nextOps = drag.origOps.map((op, idx) =>
              opIdxSet.has(idx) ? scaleVectorInkOp(op, drag.anchor, sx, sy) : op
            );
            pageInkOpsRef.current[drag.questionId][drag.pageIndex] = nextOps;
            restorePageSnapshot(drag.questionId, drag.pageIndex);
          }
          let nextEls = drag.origElements;
          if (drag.elementIds.length > 0) {
            const idSet = new Set(drag.elementIds);
            nextEls = drag.origElements.map((el) =>
              idSet.has(el.id) ? scalePaperElement(el, drag.anchor, sx, sy) : el
            );
            setPageElements((prev) => ({ ...prev, [drag.sheetKey]: nextEls }));
          }
          const nextBounds = computeCombinedSelectionBounds(
            nextOps,
            drag.opIndices,
            nextEls,
            drag.elementIds,
            8
          ) || {
            minX: drag.anchor.x,
            minY: drag.anchor.y,
            maxX: drag.anchor.x + origW * sx,
            maxY: drag.anchor.y + origH * sy,
          };
          setLassoSelection({
            questionId: drag.questionId,
            pageIndex: drag.pageIndex,
            opIndices: drag.opIndices,
            elementIds: drag.elementIds,
            bounds: nextBounds,
          });
          return;
        }
        const dx = pos.x - drag.startPt.x;
        const dy = pos.y - drag.startPt.y;
        if (Math.abs(dx) >= 0.5 || Math.abs(dy) >= 0.5) {
          drag.moved = true;
        }
        if (drag.opIndices.length > 0) {
          const opIdxSet = new Set(drag.opIndices);
          if (!pageInkOpsRef.current[drag.questionId]) {
            pageInkOpsRef.current[drag.questionId] = {};
          }
          pageInkOpsRef.current[drag.questionId][drag.pageIndex] = drag.origOps.map(
            (op, idx) => (opIdxSet.has(idx) ? translateVectorInkOp(op, dx, dy) : op)
          );
          restorePageSnapshot(drag.questionId, drag.pageIndex);
        }
        if (drag.elementIds.length > 0) {
          const idSet = new Set(drag.elementIds);
          const nextEls = drag.origElements.map((el) =>
            idSet.has(el.id) ? translatePaperElement(el, dx, dy) : el
          );
          setPageElements((prev) => ({ ...prev, [drag.sheetKey]: nextEls }));
        }
        setLassoSelection({
          questionId: drag.questionId,
          pageIndex: drag.pageIndex,
          opIndices: drag.opIndices,
          elementIds: drag.elementIds,
          bounds: {
            minX: drag.origBounds.minX + dx,
            minY: drag.origBounds.minY + dy,
            maxX: drag.origBounds.maxX + dx,
            maxY: drag.origBounds.maxY + dy,
          },
        });
        return;
      }

      const last = lassoPtsRef.current[lassoPtsRef.current.length - 1];
      if (!last || Math.hypot(pos.x - last.x, pos.y - last.y) >= 4) {
        lassoPtsRef.current = [...lassoPtsRef.current, pos];
        setLassoPreviewPts(lassoPtsRef.current);
      }
      return;
    }

    if (tool === 'highlighter') {
      const events: PointerEvent[] =
        typeof nativeEv.getCoalescedEvents === 'function'
          ? nativeEv.getCoalescedEvents()
          : [nativeEv];
      const evList = events.length > 0 ? events : [nativeEv];
      const snapActive = Boolean(canSnapCurrentTool() && lockedSnapRef.current);
      const strokeW = activeStrokeWidthRef.current;
      let lastSnapPt: { x: number; y: number } | null = null;
      let changed = false;

      for (const ev of evList) {
        const rawPt = getPointerPosFromRect(
          ev.clientX,
          ev.clientY,
          ev.pointerType,
          ev.pressure,
          rect
        );
        let nextPt = { x: rawPt.x, y: rawPt.y };

        if (snapActive && lockedSnapRef.current) {
          const snapPt = snapPointerToRulers(nextPt, overlays, 26, lockedSnapRef.current);
          if (snapPt.snapped && snapPt.overlayType && snapPt.edgeId) {
            lockedSnapRef.current = {
              overlayType: snapPt.overlayType,
              edgeId: snapPt.edgeId,
            };
            nextPt = snapPt.point;
          }
          lastSnapPt = nextPt;
        }

        const dx = nextPt.x - lastPtRef.current.x;
        const dy = nextPt.y - lastPtRef.current.y;
        const minDistSq = computePointerMinMoveDistSq(
          Math.max(1, paperBaseScaleRef.current * paperZoomRef.current)
        );
        if (dx * dx + dy * dy < minDistSq && highlighterPtsRef.current.length > 0) continue;

        const insideSolid =
          !snapActive && isPointInsideSolidRulerBody(nextPt, overlays, 2.5);
        const crossesSolid =
          !penClippedRef.current &&
          highlighterPtsRef.current.length > 0 &&
          doesSegmentCrossSolidRulerBody(lastPtRef.current, nextPt, overlays, 3.5);

        if (insideSolid || crossesSolid) {
          penClippedRef.current = true;
          lastPtRef.current = nextPt;
          continue;
        }

        if (penClippedRef.current || highlighterPtsRef.current.length === 0) {
          highlighterPtsRef.current.push([nextPt]);
          penClippedRef.current = false;
        } else {
          highlighterPtsRef.current[highlighterPtsRef.current.length - 1].push(nextPt);
        }
        lastPtRef.current = nextPt;
        batchAnchorRef.current = nextPt;
        hasMovedRef.current = true;
        changed = true;
      }

      if (lastSnapPt) updateSnapDot(lastSnapPt);
      if (changed) {
        if (activeStrokeOpRef.current && activeStrokeOpRef.current.kind === 'highlighter') {
          activeStrokeOpRef.current.segments = highlighterPtsRef.current;
        }
        drawHighlighterPass(ctx, canvas, highlighterPtsRef.current, highlighterColor, strokeW);
      }
      return;
    }

    if (tool === 'eraser' || tool === 'pen' || tool === 'pencil') {
      if ((tool === 'pen' || tool === 'pencil') && smartSnapModeRef.current === 'line') {
        const rawPos = getPointerPosFromRect(
          e.clientX,
          e.clientY,
          e.pointerType,
          e.pressure,
          rect
        );
        const endPt = snapLineEndpointAngle(startPtRef.current, { x: rawPos.x, y: rawPos.y }, 3.5);
        const bounds = {
          x: Math.min(startPtRef.current.x, endPt.x),
          y: Math.min(startPtRef.current.y, endPt.y),
          width: Math.max(1, Math.abs(endPt.x - startPtRef.current.x)),
          height: Math.max(1, Math.abs(endPt.y - startPtRef.current.y)),
        };
        const uniformW = computeActualToolStrokeWidth(tool, penWidth, 'mouse', 0.5);
        smartSnapPayloadRef.current = {
          shapeType: 'line',
          points: [{ ...startPtRef.current }, endPt],
          bounds,
        };
        lastPtRef.current = endPt;
        hasMovedRef.current = true;
        renderSmartShapePreviewOnCanvas(
          canvas,
          ctx,
          'line',
          smartSnapPayloadRef.current.points,
          bounds,
          tool,
          tool === 'pencil' ? pencilColor : penColor,
          uniformW
        );
        return;
      }

      if ((tool === 'pen' || tool === 'pencil') && smartSnapModeRef.current === 'closed') {
        return;
      }

      const events: PointerEvent[] =
        typeof nativeEv.getCoalescedEvents === 'function'
          ? nativeEv.getCoalescedEvents()
          : [nativeEv];
      const evList = events.length > 0 ? events : [nativeEv];
      const snapActive = Boolean(
        tool !== 'eraser' && canSnapCurrentTool() && lockedSnapRef.current
      );
      const minDistSq = computePointerMinMoveDistSq(
        Math.max(1, paperBaseScaleRef.current * paperZoomRef.current)
      );

      ctx.save();
      ctx.setTransform(backingScaleRef.current, 0, 0, backingScaleRef.current, 0, 0);
      if (tool !== 'eraser') {
        applyOpenRulersExclusionClip(
          ctx,
          logicalSizeRef.current.width,
          logicalSizeRef.current.height,
          overlays
        );
        const activeStrokeColor = tool === 'pencil' ? pencilColor : penColor;
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = tool === 'pencil' ? 0.86 : 1.0;
        ctx.strokeStyle = activeStrokeColor;
        ctx.fillStyle = activeStrokeColor;
      } else {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.globalAlpha = 1.0;
      }
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.setLineDash([]);

      if (snapActive) {
        let lastSnapPt: { x: number; y: number } | null = null;
        for (const ev of evList) {
          const rawPt = getPointerPosFromRect(
            ev.clientX,
            ev.clientY,
            ev.pointerType,
            ev.pressure,
            rect
          );
          const snapPt = snapPointerToRulers(
            { x: rawPt.x, y: rawPt.y },
            overlays,
            26,
            lockedSnapRef.current
          );
          const ptX =
            snapPt.snapped && snapPt.overlayType && snapPt.edgeId
              ? snapPt.point.x
              : rawPt.x;
          const ptY =
            snapPt.snapped && snapPt.overlayType && snapPt.edgeId
              ? snapPt.point.y
              : rawPt.y;
          if (snapPt.snapped && snapPt.overlayType && snapPt.edgeId) {
            lockedSnapRef.current = {
              overlayType: snapPt.overlayType,
              edgeId: snapPt.edgeId,
            };
          }
          const nextPt = { x: ptX, y: ptY };
          const crossesSolid = doesSegmentCrossSolidRulerBody(
            lastPtRef.current,
            nextPt,
            overlays,
            3.5
          );
          const segW = computeActualToolStrokeWidth(tool, penWidth, ev.pointerType, rawPt.pressure);
          if (!crossesSolid) {
            ctx.lineWidth = segW;
            ctx.beginPath();
            ctx.moveTo(lastPtRef.current.x, lastPtRef.current.y);
            ctx.lineTo(ptX, ptY);
            ctx.stroke();

            const op = activeStrokeOpRef.current;
            if (op && op.kind === 'freehand') {
              if (!activeFreehandSegRef.current || activeFreehandSegRef.current.mode !== 'linear') {
                const seg: FreehandInkSegment = {
                  mode: 'linear',
                  points: [
                    { x: lastPtRef.current.x, y: lastPtRef.current.y, w: segW },
                    { x: ptX, y: ptY, w: segW },
                  ],
                };
                op.segments.push(seg);
                activeFreehandSegRef.current = seg;
              } else {
                activeFreehandSegRef.current.points.push({ x: ptX, y: ptY, w: segW });
              }
            }
          } else {
            activeFreehandSegRef.current = null;
          }
          lastPtRef.current = nextPt;
          batchAnchorRef.current = nextPt;
          lastSnapPt = nextPt;
          hasMovedRef.current = true;
        }
        ctx.restore();
        if (lastSnapPt) updateSnapDot(lastSnapPt);
        return;
      }

      // High-speed batched quadratic curve rendering (with solid ruler clipping & cutout support)
      let batchOpen = false;
      let addedSmartPoint = false;
      for (const ev of evList) {
        const rawPt = getPointerPosFromRect(
          ev.clientX,
          ev.clientY,
          ev.pointerType,
          ev.pressure,
          rect
        );
        const dx = rawPt.x - lastPtRef.current.x;
        const dy = rawPt.y - lastPtRef.current.y;
        if (dx * dx + dy * dy < minDistSq) continue;

        if (tool !== 'eraser') {
          const insideSolid = isPointInsideSolidRulerBody(rawPt, overlays, 2.5);
          const crossesSolid =
            !penClippedRef.current &&
            doesSegmentCrossSolidRulerBody(lastPtRef.current, rawPt, overlays, 3.5);
          if (insideSolid || crossesSolid) {
            if (batchOpen) {
              ctx.stroke();
              batchOpen = false;
            }
            penClippedRef.current = true;
            activeFreehandSegRef.current = null;
            lastPtRef.current = { x: rawPt.x, y: rawPt.y };
            batchAnchorRef.current = { x: rawPt.x, y: rawPt.y };
            continue;
          }
          if (penClippedRef.current) {
            penClippedRef.current = false;
            const resumeW = computeActualToolStrokeWidth(tool, penWidth, ev.pointerType, rawPt.pressure);
            const op = activeStrokeOpRef.current;
            if (op && op.kind === 'freehand') {
              const seg: FreehandInkSegment = {
                mode: 'quadratic',
                points: [{ x: rawPt.x, y: rawPt.y, w: resumeW }],
              };
              op.segments.push(seg);
              activeFreehandSegRef.current = seg;
            }
            lastPtRef.current = { x: rawPt.x, y: rawPt.y };
            batchAnchorRef.current = { x: rawPt.x, y: rawPt.y };
            hasMovedRef.current = true;
            continue;
          }
        }

        hasMovedRef.current = true;
        const nextW = computeActualToolStrokeWidth(tool, penWidth, ev.pointerType, rawPt.pressure);
        const mid = computeQuadraticMidpoint(lastPtRef.current, rawPt);

        if (!batchOpen) {
          ctx.lineWidth = activeStrokeWidthRef.current;
          ctx.beginPath();
          ctx.moveTo(batchAnchorRef.current.x, batchAnchorRef.current.y);
          batchOpen = true;
        } else if (shouldFlushStrokeBatch(activeStrokeWidthRef.current, nextW)) {
          ctx.stroke();
          activeStrokeWidthRef.current = nextW;
          ctx.lineWidth = nextW;
          ctx.beginPath();
          ctx.moveTo(batchAnchorRef.current.x, batchAnchorRef.current.y);
        }

        const op = activeStrokeOpRef.current;
        if (op && op.kind === 'freehand') {
          if (!activeFreehandSegRef.current) {
            const seg: FreehandInkSegment = {
              mode: 'quadratic',
              points: [{ x: lastPtRef.current.x, y: lastPtRef.current.y, w: activeStrokeWidthRef.current }],
            };
            op.segments.push(seg);
            activeFreehandSegRef.current = seg;
          }
          activeFreehandSegRef.current.points.push({ x: rawPt.x, y: rawPt.y, w: nextW });
        }

        if ((tool === 'pen' || tool === 'pencil') && smartShapeEnabledRef.current) {
          smartRawPtsRef.current.push({ x: rawPt.x, y: rawPt.y });
          addedSmartPoint = true;
        }

        ctx.quadraticCurveTo(lastPtRef.current.x, lastPtRef.current.y, mid.x, mid.y);
        lastPtRef.current = { x: rawPt.x, y: rawPt.y };
        batchAnchorRef.current = mid;
      }
      if (batchOpen) {
        ctx.stroke();
        if (tool === 'pencil') {
          ctx.save();
          ctx.globalAlpha = 0.24;
          ctx.lineWidth = Math.max(1, activeStrokeWidthRef.current * 1.2);
          ctx.setLineDash([1.6, 1.4]);
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();

      if (addedSmartPoint && (tool === 'pen' || tool === 'pencil') && smartShapeEnabledRef.current) {
        const latest = smartRawPtsRef.current[smartRawPtsRef.current.length - 1];
        const moveFromHold = Math.hypot(
          latest.x - smartHoldAnchorRef.current.x,
          latest.y - smartHoldAnchorRef.current.y
        );
        if (moveFromHold > 4.5 || smartHoldTimerRef.current === null) {
          smartHoldAnchorRef.current = { ...latest };
          scheduleSmartHoldCheck(tool, tool === 'pencil' ? pencilColor : penColor, penWidth);
        }
      }
      return;
    }

    // Shape tools: fast GPU blit from pre-stroke snapshot + ruler exclusion clip
    const rawPos = getPointerPosFromRect(
      e.clientX,
      e.clientY,
      e.pointerType,
      e.pressure,
      rect
    );
    let pos = { x: rawPos.x, y: rawPos.y };

    if (canSnapCurrentTool() && lockedSnapRef.current) {
      const snap = snapPointerToRulers(pos, overlays, 26, lockedSnapRef.current);
      if (snap.snapped && snap.overlayType && snap.edgeId) {
        lockedSnapRef.current = { overlayType: snap.overlayType, edgeId: snap.edgeId };
        pos = snap.point;
        updateSnapDot(pos);
      }
    }

    lastPtRef.current = pos;
    hasMovedRef.current = true;

    if (snapshotRef.current) {
      restoreCanvasFromSnapshot(canvas, snapshotRef.current, backingScaleRef.current);
    } else {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
      ctx.setTransform(backingScaleRef.current, 0, 0, backingScaleRef.current, 0, 0);
    }

    ctx.save();
    ctx.setTransform(backingScaleRef.current, 0, 0, backingScaleRef.current, 0, 0);
    applyOpenRulersExclusionClip(
      ctx,
      logicalSizeRef.current.width,
      logicalSizeRef.current.height,
      overlays
    );
    ctx.globalAlpha = 1.0;
    ctx.setLineDash([]);
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = penColor;
    ctx.lineWidth = penWidth;

    const sx = startPtRef.current.x;
    const sy = startPtRef.current.y;

    if (tool === 'line') {
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
    } else if (tool === 'dashed') {
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
    } else if (tool === 'rect') {
      ctx.strokeRect(sx, sy, pos.x - sx, pos.y - sy);
    } else if (tool === 'arrow') {
      drawArrowGeometryOnCtx(ctx, sx, sy, pos.x, pos.y, penWidth);
    } else if (tool === 'compass') {
      const radius = Math.hypot(pos.x - sx, pos.y - sy);
      ctx.beginPath();
      ctx.arc(sx, sy, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = penColor;
      ctx.beginPath();
      ctx.arc(sx, sy, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (tool === 'parabola') {
      drawParabolaGeometryOnCtx(ctx, sx, sy, pos.x, pos.y, penColor);
    }
    ctx.restore();
  };

  const handleCanvasPointerUp = () => {
    clearSmartHoldTimer();
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;

    if (tool === 'lasso') {
      const drag = lassoDragRef.current;
      if (drag && drag.active) {
        lassoDragRef.current = null;
        if (drag.moved && drag.opIndices.length > 0) {
          if (undoStackRef.current.length >= MAX_UNDO_STEPS) undoStackRef.current.shift();
          undoStackRef.current.push({
            kind: 'restore-sheet',
            ops: drag.origOps,
          });
          saveCurrentPageSnapshot(drag.questionId, drag.pageIndex);
        }
        return;
      }

      const poly = lassoPtsRef.current;
      lassoPtsRef.current = [];
      setLassoPreviewPts(null);
      if (poly.length < 3) return;

      const cur = latestPenRef.current;
      const activeQ = cur.sessionQuestions?.[cur.currentIndex];
      if (!activeQ) return;
      const sheetKey = makePageElementsKey(activeQ.id, cur.activePageIndex);
      const ops = pageInkOpsRef.current[activeQ.id]?.[cur.activePageIndex] || [];
      const els = cur.pageElements[sheetKey] || [];

      const rawOpIndices = selectVectorOpIndicesInLasso(ops, poly);
      const rawElementIds = selectElementIdsInLasso(els, poly);
      const expanded = expandSelectionWithGroups(ops, rawOpIndices, els, rawElementIds);
      const bounds = computeCombinedSelectionBounds(
        ops,
        expanded.opIndices,
        els,
        expanded.elementIds,
        8
      );

      if (bounds && (expanded.opIndices.length > 0 || expanded.elementIds.length > 0)) {
        setLassoSelection({
          questionId: activeQ.id,
          pageIndex: cur.activePageIndex,
          opIndices: expanded.opIndices,
          elementIds: expanded.elementIds,
          bounds,
        });
        setSelectedElementIds(expanded.elementIds);
      } else {
        setLassoSelection(null);
        setSelectedElementIds([]);
      }
      return;
    }

    const canvas = canvasRef.current;
    const ctx = canvas ? ctxRef.current || getFast2DContext(canvas) : null;
    let committedOp: VectorInkOp | null = null;
    let pendingAssistMeta: {
      shapeType: SmartShapeKind;
      candidates: SmartShapeKind[];
      bounds: SmartShapeBounds;
      originalFreehandOp: VectorInkOp;
    } | null = null;

    if (ctx && canvas) {
      if (tool === 'highlighter') {
        if (highlighterPtsRef.current.length > 0) {
          drawHighlighterPass(
            ctx,
            canvas,
            highlighterPtsRef.current,
            highlighterColor,
            activeStrokeWidthRef.current
          );
          if (activeStrokeOpRef.current && activeStrokeOpRef.current.kind === 'highlighter') {
            committedOp = activeStrokeOpRef.current;
          }
        }
        highlighterPtsRef.current = [];
      } else if (tool === 'pen' || tool === 'pencil' || tool === 'eraser') {
        const freehandOriginal = activeStrokeOpRef.current;
        const uniformW = computeActualToolStrokeWidth(
          tool,
          penWidth,
          'mouse',
          0.5
        );

        if (
          (tool === 'pen' || tool === 'pencil') &&
          smartSnapModeRef.current !== 'none' &&
          smartSnapPayloadRef.current &&
          freehandOriginal
        ) {
          const payload = smartSnapPayloadRef.current;
          const activeStrokeColor = tool === 'pencil' ? pencilColor : penColor;
          const clipSnapshots = captureOpenRulerClipSnapshots(overlays, 1.5);
          renderSmartShapePreviewOnCanvas(
            canvas,
            ctx,
            payload.shapeType,
            payload.points,
            payload.bounds,
            tool,
            activeStrokeColor,
            uniformW
          );
          committedOp = {
            kind: 'smart-shape',
            shapeType: payload.shapeType,
            color: activeStrokeColor,
            width: uniformW,
            alpha: tool === 'pencil' ? 0.86 : 1.0,
            points: payload.points,
            bounds: payload.bounds,
            clips: clipSnapshots,
          };
          pendingAssistMeta = {
            shapeType: payload.shapeType,
            candidates: getSmartShapeCandidates(payload.shapeType),
            bounds: payload.bounds,
            originalFreehandOp: freehandOriginal,
          };
        } else {
          // If user drew a closed loop back to the start point and released right away without pausing
          const closedOnRelease =
            (tool === 'pen' || tool === 'pencil') &&
            smartShapeEnabledRef.current &&
            !lockedSnapRef.current &&
            freehandOriginal &&
            smartRawPtsRef.current.length >= 8
              ? recognizeSmartShapeFromPoints(smartRawPtsRef.current)
              : null;

          if ((tool === 'pen' || tool === 'pencil') && closedOnRelease && freehandOriginal) {
            const activeStrokeColor = tool === 'pencil' ? pencilColor : penColor;
            const clipSnapshots = captureOpenRulerClipSnapshots(overlays, 1.5);
            renderSmartShapePreviewOnCanvas(
              canvas,
              ctx,
              closedOnRelease.shapeType,
              closedOnRelease.points,
              closedOnRelease.bounds,
              tool,
              activeStrokeColor,
              uniformW
            );
            committedOp = {
              kind: 'smart-shape',
              shapeType: closedOnRelease.shapeType,
              color: activeStrokeColor,
              width: uniformW,
              alpha: tool === 'pencil' ? 0.86 : 1.0,
              points: closedOnRelease.points,
              bounds: closedOnRelease.bounds,
              clips: clipSnapshots,
            };
            pendingAssistMeta = {
              shapeType: closedOnRelease.shapeType,
              candidates: closedOnRelease.candidates,
              bounds: closedOnRelease.bounds,
              originalFreehandOp: freehandOriginal,
            };
          } else {
            if (hasMovedRef.current && !penClippedRef.current) {
              ctx.save();
              ctx.setTransform(backingScaleRef.current, 0, 0, backingScaleRef.current, 0, 0);
              if (tool !== 'eraser') {
                applyOpenRulersExclusionClip(
                  ctx,
                  logicalSizeRef.current.width,
                  logicalSizeRef.current.height,
                  overlays
                );
                ctx.globalCompositeOperation = 'source-over';
                ctx.globalAlpha = tool === 'pencil' ? 0.86 : 1.0;
                ctx.strokeStyle = tool === 'pencil' ? pencilColor : penColor;
              } else {
                ctx.globalCompositeOperation = 'destination-out';
                ctx.globalAlpha = 1.0;
              }
              ctx.lineCap = 'round';
              ctx.lineJoin = 'round';
              ctx.setLineDash([]);
              ctx.lineWidth = activeStrokeWidthRef.current;
              ctx.beginPath();
              ctx.moveTo(batchAnchorRef.current.x, batchAnchorRef.current.y);
              ctx.lineTo(lastPtRef.current.x, lastPtRef.current.y);
              ctx.stroke();
              ctx.restore();
            }
            if (
              activeStrokeOpRef.current &&
              activeStrokeOpRef.current.kind === 'freehand' &&
              activeStrokeOpRef.current.segments.length > 0
            ) {
              committedOp = activeStrokeOpRef.current;
            }
          }
        }
      } else if (
        (tool === 'line' ||
          tool === 'dashed' ||
          tool === 'rect' ||
          tool === 'arrow' ||
          tool === 'compass' ||
          tool === 'parabola') &&
        hasMovedRef.current &&
        Math.hypot(
          lastPtRef.current.x - startPtRef.current.x,
          lastPtRef.current.y - startPtRef.current.y
        ) >= 1
      ) {
        committedOp = {
          kind: 'shape',
          tool,
          color: penColor,
          width: penWidth,
          from: { ...startPtRef.current },
          to: { ...lastPtRef.current },
          clips: captureOpenRulerClipSnapshots(overlays, 1.5),
        };
      }
      ctx.globalAlpha = 1.0;
      ctx.setLineDash([]);
      ctx.globalCompositeOperation = 'source-over';
    }

    if (committedOp) {
      const cur = latestPenRef.current;
      const activeQ = cur.sessionQuestions?.[cur.currentIndex];
      if (activeQ) {
        if (!pageInkOpsRef.current[activeQ.id]) {
          pageInkOpsRef.current[activeQ.id] = {};
        }
        if (!pageInkOpsRef.current[activeQ.id][cur.activePageIndex]) {
          pageInkOpsRef.current[activeQ.id][cur.activePageIndex] = [];
        }
        const list = pageInkOpsRef.current[activeQ.id][cur.activePageIndex];
        list.push(committedOp);
        if (undoStackRef.current.length >= MAX_UNDO_STEPS) undoStackRef.current.shift();
        undoStackRef.current.push({ kind: 'pop-op' });
        if (pendingAssistMeta) {
          setSmartShapeAssist({
            questionId: activeQ.id,
            pageIndex: cur.activePageIndex,
            opIndex: list.length - 1,
            activeShapeType: pendingAssistMeta.shapeType,
            candidates: pendingAssistMeta.candidates,
            bounds: pendingAssistMeta.bounds,
            originalFreehandOp: pendingAssistMeta.originalFreehandOp,
          });
        }
      }
    }

    activeStrokeOpRef.current = null;
    activeFreehandSegRef.current = null;
    snapshotRef.current = null;
    smartRawPtsRef.current = [];
    smartSnapModeRef.current = 'none';
    smartSnapPayloadRef.current = null;
    penClippedRef.current = false;
    lockedSnapRef.current = null;
    setActiveSnapOverlay(null);
    updateSnapDot(null);
  };

  const bringOverlayToFront = (type: GeoOverlayType) => {
    setOverlayOrder((prev) => [...prev.filter((t) => t !== type), type]);
  };

  const toggleOverlay = (type: GeoOverlayType) => {
    setOverlays((prev) => ({
      ...prev,
      [type]: { ...prev[type], open: !prev[type].open },
    }));
    bringOverlayToFront(type);
  };

  const rotateOverlay = (type: GeoOverlayType, delta: number) => {
    bringOverlayToFront(type);
    setOverlays((prev) => ({
      ...prev,
      [type]: { ...prev[type], rotation: (prev[type].rotation + delta) % 360 },
    }));
  };

  const adjustOverlayLengthCm = (type: 'ruler' | 'setsquare', deltaCm: number) => {
    bringOverlayToFront(type);
    setOverlays((prev) => {
      const current = prev[type].lengthCm;
      const nextCm =
        type === 'ruler'
          ? clampRulerLengthCm((current ?? RULER_DEFAULT_CM) + deltaCm)
          : clampSetSquareLengthCm((current ?? SETSQUARE_DEFAULT_CM) + deltaCm);
      return {
        ...prev,
        [type]: { ...prev[type], lengthCm: nextCm },
      };
    });
  };

  const resetOverlayTransform = (type: GeoOverlayType) => {
    bringOverlayToFront(type);
    setOverlays((prev) => ({
      ...prev,
      [type]: {
        ...prev[type],
        rotation: 0,
        scale: 1,
        lengthCm:
          type === 'ruler'
            ? RULER_DEFAULT_CM
            : type === 'setsquare'
              ? SETSQUARE_DEFAULT_CM
              : prev[type].lengthCm,
      },
    }));
  };

  const startOverlayDrag = (
    type: GeoOverlayType,
    e: React.PointerEvent<Element>,
    forceMove = false
  ) => {
    bringOverlayToFront(type);
    if (!forceMove && (e.target as HTMLElement).closest('button')) return;
    if (activeTouchesRef.current.size >= 2) return;

    // When clicking right along a ruler rim with Snap enabled, trace smoothly along the rim instead of moving the ruler
    if (
      !forceMove &&
      snapToRuler &&
      tool !== 'select' &&
      tool !== 'text' &&
      tool !== 'eraser'
    ) {
      const canvas = canvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const rawPos = getPointerPosFromRect(
          e.clientX,
          e.clientY,
          e.pointerType,
          e.pressure,
          rect
        );
        const edgeHit = snapPointerToRulers(
          { x: rawPos.x, y: rawPos.y },
          { [type]: overlays[type] } as Record<GeoOverlayType, OverlayState>,
          11,
          null
        );
        if (edgeHit.snapped) {
          e.stopPropagation();
          beginCanvasStroke({
            clientX: e.clientX,
            clientY: e.clientY,
            pointerId: e.pointerId,
            pointerType: e.pointerType,
            pressure: e.pressure,
            captureEl: canvas,
          });
          return;
        }
      }
    }

    e.stopPropagation();
    const captureHost =
      ((e.currentTarget as HTMLElement).closest('[data-testid^="geo-"]') as HTMLElement) ||
      (e.currentTarget as HTMLElement);
    try {
      captureHost.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic/non-capturable pointers in automated environments
    }
    overlayDragRef.current = {
      type,
      startX: e.clientX,
      startY: e.clientY,
      origX: overlays[type].x,
      origY: overlays[type].y,
    };
  };

  const moveOverlayDrag = (
    type: GeoOverlayType,
    e: React.PointerEvent<Element>
  ) => {
    if (overlayDragRef.current.type !== type) return;
    const zoom = paperBaseScaleRef.current * paperZoomRef.current || 1;
    const dx = (e.clientX - overlayDragRef.current.startX) / zoom;
    const dy = (e.clientY - overlayDragRef.current.startY) / zoom;
    setOverlays((prev) => ({
      ...prev,
      [type]: {
        ...prev[type],
        x: overlayDragRef.current.origX + dx,
        y: overlayDragRef.current.origY + dy,
      },
    }));
  };

  const endOverlayDrag = () => {
    overlayDragRef.current.type = null;
  };

  const startOverlayResizeLength = (
    type: 'ruler' | 'setsquare',
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    bringOverlayToFront(type);
    e.currentTarget.setPointerCapture(e.pointerId);
    const fallback = type === 'ruler' ? RULER_DEFAULT_CM : SETSQUARE_DEFAULT_CM;
    overlayResizeRef.current = {
      type,
      startX: e.clientX,
      startY: e.clientY,
      origCm: overlays[type].lengthCm ?? fallback,
    };
  };

  const moveOverlayResizeLength = (
    type: 'ruler' | 'setsquare',
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (overlayResizeRef.current.type !== type) return;
    const zoom = paperBaseScaleRef.current * paperZoomRef.current || 1;
    const dx = (e.clientX - overlayResizeRef.current.startX) / zoom;
    const dy = (e.clientY - overlayResizeRef.current.startY) / zoom;
    const rad = (overlays[type].rotation * Math.PI) / 180;
    const projPx = dx * Math.cos(rad) + dy * Math.sin(rad);
    const deltaCm = Math.round(projPx / PIXELS_PER_CM);
    const nextCm =
      type === 'ruler'
        ? clampRulerLengthCm(overlayResizeRef.current.origCm + deltaCm)
        : clampSetSquareLengthCm(overlayResizeRef.current.origCm + deltaCm);

    setOverlays((prev) => ({
      ...prev,
      [type]: { ...prev[type], lengthCm: nextCm },
    }));
  };

  const endOverlayResizeLength = () => {
    overlayResizeRef.current.type = null;
  };

  if (!sessionQuestions) {
    const resolvedDraftQuestions = savedDraft
      ? resolveSavedQuestions(savedDraft.questionIds, questions)
      : [];
    const generalDraftSummary = savedGeneralDraft
      ? resolveGeneralDraftSummary(savedGeneralDraft)
      : null;
    const clampedGeneralPages = clampGeneralInitialPages(generalPagesInput);

    return (
      <div className="bg-white dark:bg-slate-800 p-5 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm max-w-3xl mx-auto">
        <div className="flex items-start gap-3 mb-5">
          <div className="p-3 rounded-2xl bg-purple-100 dark:bg-purple-900/40 text-purple-600 dark:text-purple-400 shrink-0">
            {setupMode === 'general' ? (
              <Briefcase className="w-6 h-6" />
            ) : (
              <PenTool className="w-6 h-6" />
            )}
          </div>
          <div>
            <h2 className="text-xl font-bold">ក្តារសរសេរ & គូសវាស</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              ចែកមុខងារចូលប្រើប្រាស់ជាពីរផ្នែក៖ សម្រាប់រៀន ឬសម្រាប់ការងារទូទៅ
            </p>
          </div>
        </div>

        {/* Dual-Mode Selector: Study vs General Work */}
        <div
          data-testid="pen-mode-selector"
          role="tablist"
          aria-label="ជ្រើសរើសរបៀបប្រើប្រាស់ក្តារសរសេរ"
          className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6"
        >
          <button
            type="button"
            role="tab"
            aria-selected={setupMode === 'study'}
            data-testid="pen-mode-tab-study"
            onClick={() => setSetupMode('study')}
            className={`min-h-[60px] p-4 rounded-2xl border-2 text-left flex items-start gap-3 transition ${
              setupMode === 'study'
                ? 'border-purple-600 bg-purple-50/90 dark:bg-purple-950/50 dark:border-purple-400 shadow-sm'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/30 hover:border-purple-300 dark:hover:border-purple-700'
            }`}
          >
            <div
              className={`p-2.5 rounded-xl shrink-0 ${
                setupMode === 'study'
                  ? 'bg-purple-600 text-white'
                  : 'bg-white dark:bg-slate-800 text-purple-600 dark:text-purple-400 border border-slate-200 dark:border-slate-700'
              }`}
            >
              <PenTool className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm text-slate-900 dark:text-slate-100 whitespace-nowrap">
                សម្រាប់រៀន
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                ធ្វើលំហាត់ វិញ្ញាសា នាទីប្រឡង និងអត្រាកំណែគំរូ
              </p>
            </div>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={setupMode === 'general'}
            data-testid="pen-mode-tab-general"
            onClick={() => setSetupMode('general')}
            className={`min-h-[60px] p-4 rounded-2xl border-2 text-left flex items-start gap-3 transition ${
              setupMode === 'general'
                ? 'border-indigo-600 bg-indigo-50/90 dark:bg-indigo-950/50 dark:border-indigo-400 shadow-sm'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/30 hover:border-indigo-300 dark:hover:border-indigo-700'
            }`}
          >
            <div
              className={`p-2.5 rounded-xl shrink-0 ${
                setupMode === 'general'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 border border-slate-200 dark:border-slate-700'
              }`}
            >
              <Briefcase className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm text-slate-900 dark:text-slate-100 whitespace-nowrap">
                សម្រាប់ការងារទូទៅ
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                កត់ត្រា បទបង្ហាញស្លាយ គូសប្លង់ តារាង និងឯកសារប្រចាំថ្ងៃ
              </p>
            </div>
          </button>
        </div>

        {/* Shared hidden input for importing .smartpaper files in both Study and General modes */}
        <input
          ref={paperFileInputRef}
          type="file"
          accept=".html,.htm,.json,.smartpaper.html,.smartpaper.json,text/html,application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleImportPaperFile(file);
            e.target.value = '';
          }}
        />

        {setupMode === 'study' ? (
          <div data-testid="pen-setup-study">
            {savedDraft && resolvedDraftQuestions.length > 0 && (
              <div className="mb-6 p-4 rounded-2xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-purple-600 text-white shrink-0">
                    <BookmarkCheck className="w-5 h-5" />
                  </div>
                  <div className="space-y-0.5">
                    <h3 className="font-bold text-sm text-purple-900 dark:text-purple-200">
                      មានការហ្វឹកហាត់សរសេរដែលបានរក្សាទុក
                    </h3>
                    <p className="text-xs text-purple-700 dark:text-purple-300 flex flex-wrap items-center gap-2 tabular-nums">
                      <span>
                        លំហាត់ទី {Math.min(savedDraft.currentIndex + 1, resolvedDraftQuestions.length)} / {resolvedDraftQuestions.length}
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        ម៉ោងនៅសល់ {formatClock(savedDraft.remainingSeconds)}
                      </span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleResumeDraft}
                    className="flex-1 sm:flex-initial min-h-[44px] px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>បន្តសរសេរឡើងវិញ</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClearSavedDraft}
                    aria-label="លុបការរក្សាទុកក្តារសរសេរ"
                    title="លុបចោល"
                    className="min-h-[44px] min-w-[44px] p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/30 flex items-center justify-center transition"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
              <div>
                <label htmlFor="pen-subject" className="block text-sm font-semibold mb-1.5">
                  មុខវិជ្ជា
                </label>
                <select
                  id="pen-subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
                >
                  <option value="all">គ្រប់មុខវិជ្ជាទាំងអស់</option>
                  {subjects.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="pen-grade" className="block text-sm font-semibold mb-1.5">
                  កម្រិតថ្នាក់
                </label>
                <select
                  id="pen-grade"
                  value={gradeLevel}
                  onChange={(e) => setGradeLevel(e.target.value)}
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
                >
                  <option value="all">គ្រប់កម្រិតថ្នាក់ទាំងអស់</option>
                  {gradeLevels.map((grade) => (
                    <option key={grade} value={grade}>
                      {grade}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="pen-category" className="block text-sm font-semibold mb-1.5">
                  ប្រភេទវិញ្ញាសា
                </label>
                <select
                  id="pen-category"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
                >
                  <option value="all">គ្រប់ប្រភេទវិញ្ញាសា</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="pen-status" className="block text-sm font-semibold mb-1.5">
                  ស្ថានភាពលំហាត់
                </label>
                <select
                  id="pen-status"
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as QuestionStatus | 'all')
                  }
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
                >
                  <option value="all">ទាំងអស់</option>
                  <option value="unlearned">មិនទាន់បានធ្វើ</option>
                  <option value="learned">បានធ្វើរួច</option>
                  <option value="review">ត្រូវហាត់បន្ថែម</option>
                </select>
              </div>

              <div className="sm:col-span-2 grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pen-count" className="block text-sm font-semibold mb-1.5">
                    ចំនួនលំហាត់
                  </label>
                  <input
                    id="pen-count"
                    type="number"
                    min={1}
                    max={50}
                    disabled={selectionMode === 'manual'}
                    value={selectionMode === 'manual' ? selectedQuestionIds.length : countInput}
                    onChange={(e) => setCountInput(e.target.value)}
                    className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none disabled:opacity-60"
                  />
                </div>
                <div>
                  <label htmlFor="pen-minutes" className="block text-sm font-semibold mb-1.5">
                    កំណត់នាទី
                  </label>
                  <input
                    id="pen-minutes"
                    type="number"
                    min={1}
                    max={180}
                    value={minutesInput}
                    onChange={(e) => setMinutesInput(e.target.value)}
                    className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
                  />
                </div>
              </div>
            </div>

            <QuestionPickerPanel
              mode={selectionMode}
              onModeChange={setSelectionMode}
              candidateQuestions={candidateQuestions}
              selectedIds={selectedQuestionIds}
              onChangeSelectedIds={setSelectedQuestionIds}
              categories={categories}
              accentColor="purple"
            />

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={handleStart}
                className="flex-1 min-h-[48px] py-3.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold shadow-md transition flex items-center justify-center gap-2"
              >
                <Edit3 className="w-5 h-5" />
                <span>បើកក្តារសរសេរលំហាត់</span>
              </button>

              {onOpenPdfBookStudio && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenPdfBookStudio({
                      layoutMode: 'exam-paper',
                      questionType: 'essay',
                      subjectFilter: subject,
                      gradeFilter: gradeLevel,
                      categoryFilter: categoryId,
                      selectionMode: selectionMode === 'manual' ? 'manual' : 'filter',
                      selectedIds: selectionMode === 'manual' ? selectedQuestionIds : [],
                    })
                  }
                  className="sm:w-auto min-h-[48px] px-4 py-3.5 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-200 border border-blue-200 dark:border-blue-800 font-bold transition flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <Printer className="w-4 h-4 shrink-0" />
                  <span>សៀវភៅ / ក្រដាសប្រឡង PDF</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => paperFileInputRef.current?.click()}
                className="sm:w-auto min-h-[48px] px-4 py-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-100 font-bold transition flex items-center justify-center gap-2"
              >
                <Upload className="w-4 h-4" />
                <span>នាំចូល File ក្រដាស</span>
              </button>
            </div>
          </div>
        ) : (
          <div data-testid="pen-setup-general" className="space-y-5">
            {savedGeneralDraft && generalDraftSummary && (
              <div
                data-testid="general-draft-banner"
                className="p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="p-2.5 rounded-xl bg-indigo-600 text-white shrink-0">
                    <BookmarkCheck className="w-5 h-5" />
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <h3 className="font-bold text-sm text-indigo-950 dark:text-indigo-100">
                      មានឯកសារការងារទូទៅដែលបានរក្សាទុក
                    </h3>
                    <p className="text-xs text-indigo-700 dark:text-indigo-300 flex flex-wrap items-center gap-1.5 tabular-nums">
                      <span className="font-semibold truncate max-w-[220px]">
                        {generalDraftSummary.title}
                      </span>
                      <span>·</span>
                      <span>
                        ផ្នែកទី {Math.min(savedGeneralDraft.currentIndex + 1, generalDraftSummary.sectionCount)} / {generalDraftSummary.sectionCount}
                      </span>
                      <span>·</span>
                      <span>សរុប {generalDraftSummary.totalPages} ទំព័រ</span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleResumeGeneralDraft}
                    className="flex-1 sm:flex-initial min-h-[44px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>បន្តការងារឡើងវិញ</span>
                  </button>
                  {onClearSavedGeneralDraft && (
                    <button
                      type="button"
                      onClick={onClearSavedGeneralDraft}
                      aria-label="លុបឯកសារការងារទូទៅដែលបានរក្សាទុក"
                      title="លុបចោល"
                      className="min-h-[44px] min-w-[44px] p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/30 flex items-center justify-center transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* General Work Folders & Saved Documents Library */}
            <div
              data-testid="general-folder-library"
              className="p-3.5 sm:p-4 rounded-2xl bg-slate-50/90 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <FolderOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    ថតឯកសារ & ឯកសារដែលបានរក្សាទុក
                  </h3>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    · {generalLibrary.documents.length} ឯកសារ
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="toggle-new-folder-btn"
                  onClick={() => setShowNewFolderForm((prev) => !prev)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
                >
                  <FolderPlus className="w-3.5 h-3.5 shrink-0" />
                  <span>+ បង្កើត Folder ថ្មី</span>
                </button>
              </div>

              {showNewFolderForm && (
                <div
                  data-testid="new-folder-form"
                  className="p-3 rounded-xl bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-700/60 flex flex-col sm:flex-row sm:items-center gap-2"
                >
                  <input
                    type="text"
                    data-testid="new-folder-name-input"
                    aria-label="ឈ្មោះ Folder ថ្មី"
                    value={newFolderNameInput}
                    onChange={(e) => setNewFolderNameInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleCreateFolder();
                      }
                    }}
                    placeholder="ឈ្មោះ Folder ថ្មី (ឧ. កំណត់ហេតុប្រជុំ, ផែនការបង្រៀន...)"
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-xs sm:text-sm outline-none focus:border-indigo-500"
                  />
                  <div className="flex items-center gap-1.5 shrink-0">
                    {GENERAL_FOLDER_COLORS.map((col) => {
                      const dotBg =
                        col === 'indigo'
                          ? 'bg-indigo-500'
                          : col === 'emerald'
                            ? 'bg-emerald-500'
                            : col === 'amber'
                              ? 'bg-amber-500'
                              : col === 'rose'
                                ? 'bg-rose-500'
                                : 'bg-sky-500';
                      return (
                        <button
                          key={col}
                          type="button"
                          aria-label={`ពណ៌ Folder ${col}`}
                          onClick={() => setNewFolderColor(col)}
                          className={`w-6 h-6 rounded-full ${dotBg} border-2 transition ${
                            newFolderColor === col
                              ? 'border-slate-900 dark:border-white scale-110'
                              : 'border-transparent opacity-75'
                          }`}
                        />
                      );
                    })}
                    <button
                      type="button"
                      data-testid="create-folder-submit-btn"
                      onClick={handleCreateFolder}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold whitespace-nowrap"
                    >
                      បង្កើត
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowNewFolderForm(false);
                        setNewFolderNameInput('');
                      }}
                      className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold whitespace-nowrap"
                    >
                      បោះបង់
                    </button>
                  </div>
                </div>
              )}

              {/* Folder Filter Tabs + Inline Rename / Delete */}
              {(() => {
                const counts = getFolderDocumentCounts(generalLibrary);
                const selectedFolder = generalLibrary.folders.find(
                  (f) => f.id === selectedFolderFilterId
                );
                const query = generalDocSearch.trim().toLowerCase();
                const visibleDocs = generalLibrary.documents.filter((d) => {
                  if (
                    selectedFolderFilterId !== 'all' &&
                    d.folderId !== selectedFolderFilterId
                  ) {
                    return false;
                  }
                  if (query && !d.title.toLowerCase().includes(query)) {
                    return false;
                  }
                  return true;
                });

                return (
                  <>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        data-testid="folder-tab-all"
                        onClick={() => setSelectedFolderFilterId('all')}
                        className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 ${
                          selectedFolderFilterId === 'all'
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                        }`}
                      >
                        <Layers className="w-3.5 h-3.5 shrink-0" />
                        <span>ទាំងអស់ ({generalLibrary.documents.length})</span>
                      </button>

                      {generalLibrary.folders.map((folder) => {
                        const active = selectedFolderFilterId === folder.id;
                        const docCount = counts[folder.id] ?? 0;
                        return (
                          <button
                            key={folder.id}
                            type="button"
                            data-testid={`folder-tab-${folder.id}`}
                            onClick={() => {
                              setSelectedFolderFilterId(folder.id);
                              setGeneralTargetFolderId(folder.id);
                            }}
                            className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 ${
                              active
                                ? 'bg-indigo-600 text-white shadow-xs'
                                : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                            }`}
                          >
                            <Folder className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {folder.name} ({docCount})
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {selectedFolder && selectedFolder.id !== DEFAULT_GENERAL_FOLDER_ID && (
                      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                        {renamingFolderId === selectedFolder.id ? (
                          <div className="flex flex-wrap items-center gap-2 flex-1">
                            <input
                              type="text"
                              aria-label="ប្តូរឈ្មោះ Folder"
                              value={renameFolderInput}
                              onChange={(e) => setRenameFolderInput(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleConfirmRenameFolder(selectedFolder.id);
                                }
                              }}
                              className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-700 border border-indigo-400 outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleConfirmRenameFolder(selectedFolder.id)}
                              className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-bold whitespace-nowrap"
                            >
                              រក្សាទុក
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenamingFolderId(null)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold whitespace-nowrap"
                            >
                              បោះបង់
                            </button>
                          </div>
                        ) : confirmDeleteFolderId === selectedFolder.id ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                            <span className="font-semibold text-rose-600 dark:text-rose-400">
                              លុប Folder &quot;{selectedFolder.name}&quot;? (ឯកសារនឹងផ្លាស់ទីទៅ &quot;ទូទៅ&quot;)
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleConfirmDeleteFolder(selectedFolder.id)}
                                className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold whitespace-nowrap"
                              >
                                បញ្ជាក់លុប
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteFolderId(null)}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 font-bold whitespace-nowrap"
                              >
                                បោះបង់
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <span className="font-semibold text-slate-600 dark:text-slate-300">
                              Folder កំពុងមើល៖ <strong className="text-slate-900 dark:text-white">{selectedFolder.name}</strong>
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setRenamingFolderId(selectedFolder.id);
                                  setRenameFolderInput(selectedFolder.name);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold inline-flex items-center gap-1 whitespace-nowrap"
                              >
                                <Edit2 className="w-3 h-3" />
                                <span>ប្តូរឈ្មោះ</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteFolderId(selectedFolder.id)}
                                className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-300 font-bold inline-flex items-center gap-1 whitespace-nowrap"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>លុប Folder</span>
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    )}

                    {/* Search & Saved Document Cards */}
                    {generalLibrary.documents.length > 0 && (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          aria-label="ស្វែងរកឯកសារក្នុង Folder"
                          value={generalDocSearch}
                          onChange={(e) => setGeneralDocSearch(e.target.value)}
                          placeholder="ស្វែងរកតាមចំណងជើងឯកសារ..."
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none focus:border-indigo-500"
                        />
                      </div>
                    )}

                    {visibleDocs.length === 0 ? (
                      <div className="p-4 rounded-xl bg-white dark:bg-slate-800/80 border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500 dark:text-slate-400">
                        {generalLibrary.documents.length === 0
                          ? 'មិនទាន់មានឯកសារដែលបានរក្សាទុកក្នុង Folder ទេ — បង្កើតឯកសារថ្មីខាងក្រោមដើម្បីចាប់ផ្តើម!'
                          : 'រកមិនឃើញឯកសារនៅក្នុង Folder ឬលក្ខខណ្ឌស្វែងរកនេះទេ'}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-2 max-h-[280px] overflow-y-auto pr-0.5">
                        {visibleDocs.map((doc) => {
                          const docFolder = generalLibrary.folders.find(
                            (f) => f.id === doc.folderId
                          );
                          return (
                            <div
                              key={doc.id}
                              data-testid={`general-doc-card-${doc.id}`}
                              className="p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                            >
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="font-bold text-xs sm:text-sm text-slate-900 dark:text-slate-100 truncate">
                                  {doc.title}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5 tabular-nums">
                                  <span>{docFolder?.name || 'ទូទៅ'}</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{doc.sectionCount} ផ្នែក</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{doc.pageCount} ទំព័រ</span>
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    {new Date(doc.updatedAtMs).toLocaleDateString('km-KH')}
                                  </span>
                                </div>
                              </div>

                              {confirmDeleteDocId === doc.id ? (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleConfirmDeleteGeneralDoc(doc.id)}
                                    className="min-h-[36px] px-3 rounded-lg bg-rose-600 text-white text-xs font-bold whitespace-nowrap"
                                  >
                                    បញ្ជាក់លុប
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteDocId(null)}
                                    className="min-h-[36px] px-2.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-xs font-bold whitespace-nowrap"
                                  >
                                    បោះបង់
                                  </button>
                                </div>
                              ) : (
                                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    data-testid={`open-general-doc-${doc.id}`}
                                    onClick={() => handleOpenSavedGeneralDoc(doc)}
                                    className="min-h-[36px] px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1 transition whitespace-nowrap"
                                  >
                                    <FileText className="w-3.5 h-3.5 shrink-0" />
                                    <span>បើកកែ</span>
                                  </button>

                                  <select
                                    aria-label={`ផ្លាស់ទី ${doc.title} ទៅ Folder`}
                                    value={doc.folderId}
                                    onChange={(e) =>
                                      handleMoveDocToFolder(doc.id, e.target.value)
                                    }
                                    className="min-h-[36px] px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-xs font-semibold outline-none"
                                  >
                                    {generalLibrary.folders.map((f) => (
                                      <option key={f.id} value={f.id}>
                                        {f.name}
                                      </option>
                                    ))}
                                  </select>

                                  <button
                                    type="button"
                                    aria-label={`ចម្លងឯកសារ ${doc.title}`}
                                    title="ចម្លងឯកសារថ្មី"
                                    onClick={() => handleDuplicateGeneralDoc(doc.id)}
                                    className="min-h-[36px] min-w-[36px] p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition"
                                  >
                                    <Copy className="w-3.5 h-3.5" />
                                  </button>

                                  <button
                                    type="button"
                                    aria-label={`លុបឯកសារ ${doc.title}`}
                                    title="លុបឯកសារ"
                                    onClick={() => setConfirmDeleteDocId(doc.id)}
                                    className="min-h-[36px] min-w-[36px] p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-300 flex items-center justify-center transition"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            <div>
              <span className="block text-sm font-semibold mb-2">
                គំរូការងារទូទៅរហ័ស (បង្កើតឯកសារថ្មី)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {GENERAL_WORK_PRESETS.map((preset) => {
                  const active = generalPresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleApplyGeneralPreset(preset.id)}
                      className={`min-h-[68px] p-3.5 rounded-2xl border text-left transition ${
                        active
                          ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 dark:border-indigo-400'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/30 hover:border-indigo-300 dark:hover:border-indigo-700'
                      }`}
                    >
                      <div className="font-bold text-xs text-slate-900 dark:text-slate-100">
                        {preset.label}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                        {preset.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="general-title" className="block text-sm font-semibold mb-1.5">
                  ចំណងជើងឯកសារ / ការងារ
                </label>
                <input
                  id="general-title"
                  type="text"
                  value={generalTitleInput}
                  onChange={(e) => setGeneralTitleInput(e.target.value)}
                  placeholder="ឧ. កំណត់ត្រាប្រជុំ / បទបង្ហាញស្លាយ / គូសប្លង់ការងារ..."
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label
                  htmlFor="general-target-folder"
                  className="block text-sm font-semibold mb-1.5"
                >
                  រក្សាទុកក្នុង Folder
                </label>
                <select
                  id="general-target-folder"
                  data-testid="general-target-folder-select"
                  value={generalTargetFolderId}
                  onChange={(e) => setGeneralTargetFolderId(e.target.value)}
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
                >
                  {generalLibrary.folders.map((folder) => (
                    <option key={folder.id} value={folder.id}>
                      {folder.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="general-paper-style" className="block text-sm font-semibold mb-1.5">
                  ប្រភេទក្រដាស
                </label>
                <select
                  id="general-paper-style"
                  value={generalPaperStyle}
                  onChange={(e) => setGeneralPaperStyle(e.target.value as PaperStyle)}
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
                >
                  <option value="paper-lined">បន្ទាត់ផ្តេក</option>
                  <option value="paper-blank">ក្រដាសទទេ</option>
                  <option value="paper-grid">ក្រឡាការ៉ូ</option>
                  <option value="paper-dotted">ក្រឡាចំណុច</option>
                  <option value="paper-khmer-notebook">ក្រឡាសៀវភៅ (៤ ជាន់)</option>
                  <option value="paper-exam">ក្រដាសប្រឡងស្តង់ដា</option>
                </select>
              </div>

              <div>
                <label htmlFor="general-paper-size" className="block text-sm font-semibold mb-1.5">
                  ទំហំក្រដាស
                </label>
                <select
                  id="general-paper-size"
                  value={generalPaperSize}
                  onChange={(e) => setGeneralPaperSize(e.target.value as PaperSizeMode)}
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
                >
                  <option value="screen">ទំហំ: ពេញអេក្រង់</option>
                  <option value="a4-portrait">A4 បញ្ឈរ (Portrait)</option>
                  <option value="a4-landscape">A4 ផ្តេក (Landscape)</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="general-pages" className="block text-sm font-semibold mb-1.5">
                  ចំនួនទំព័រដំបូង (១ - ៣០ ទំព័រ)
                </label>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <input
                    id="general-pages"
                    type="number"
                    min={1}
                    max={30}
                    value={generalPagesInput}
                    onChange={(e) => setGeneralPagesInput(e.target.value)}
                    className="w-full sm:w-40 p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none tabular-nums"
                  />
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    ទំព័រដំបូងនឹងបង្កើតចំនួន {clampedGeneralPages} ទំព័រ (អាចបន្ថែមផ្នែក និងទំព័របន្តទៀតបានគ្រប់ពេល)
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleStartGeneral}
                data-testid="start-general-workspace-btn"
                className="flex-1 min-h-[48px] py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-md transition flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Briefcase className="w-5 h-5 shrink-0" />
                <span>+ បង្កើត & បើកឯកសារថ្មី</span>
              </button>

              <button
                type="button"
                onClick={() => paperFileInputRef.current?.click()}
                className="sm:w-auto min-h-[48px] px-4 py-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-100 font-bold transition flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Upload className="w-4 h-4 shrink-0" />
                <span>នាំចូល File ក្រដាស</span>
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  const currentQ = sessionQuestions[currentIndex];
  const total = sessionQuestions.length;
  const totalPages = pageCounts[currentQ.id] ?? 1;

  const freehandButtons: {
    id: PenToolType;
    title: string;
    label: string;
    icon: React.FC<{ className?: string }>;
  }[] = [
    { id: 'pen', title: 'ប៊ិក (Pen)', label: 'ប៊ិក', icon: Pen },
    { id: 'pencil', title: 'ខ្មៅដៃ (Pencil)', label: 'ខ្មៅដៃ', icon: Pencil },
    { id: 'highlighter', title: 'ហាយឡាយ (Highlighter)', label: 'ហាយឡាយ', icon: Highlighter },
  ];

  const shapeButtons: {
    id: PenToolType;
    title: string;
    icon?: React.FC<{ className?: string }>;
    label?: string;
    rotate?: boolean;
  }[] = [
    { id: 'line', title: 'បន្ទាត់ត្រង់', icon: Minus, rotate: true },
    { id: 'dashed', title: 'បន្ទាត់ដាច់ៗ', icon: MoreHorizontal },
    { id: 'arrow', title: 'ព្រួញ', icon: ArrowUpRight },
    { id: 'rect', title: 'ប្រអប់ចតុកោណ', icon: Square },
    { id: 'compass', title: 'ដែកឈានគូសរង្វង់ (Compass)', icon: Compass },
    { id: 'parabola', title: 'គូសប៉ារ៉ាបូល (Parabola)', label: '∪ ប៉ារ៉ាបូល' },
  ];

  const mobileCategoryTabs: {
    id: 'draw' | 'word' | 'geometry' | 'paper';
    label: string;
  }[] = [
    { id: 'draw', label: 'គូស & ពណ៌' },
    { id: 'word', label: 'Word/ធាតុ' },
    { id: 'geometry', label: 'បន្ទាត់' },
    { id: 'paper', label: 'ទំព័រ' },
  ];

  const isWordMode = tool === 'text' && !selectedElement;
  const activeFontId =
    selectedElement &&
    (selectedElement.type === 'textbox' || selectedElement.type === 'table')
      ? selectedElement.fontFamily
      : isWordMode
        ? wordSelection.fontFamily
        : textFont;
  const activeFontSize =
    selectedElement &&
    (selectedElement.type === 'textbox' || selectedElement.type === 'table')
      ? selectedElement.fontSize
      : isWordMode
        ? wordSelection.fontSize
        : textSize;
  const activeTextColor =
    selectedElement &&
    (selectedElement.type === 'textbox' || selectedElement.type === 'table')
      ? selectedElement.color
      : isWordMode
        ? wordSelection.color
        : penColor;

  const isFullViewport = pageLocked || fullScreenMode;

  return (
    <div
      data-testid="pen-workspace-root"
      data-fullpage-locked={pageLocked ? 'true' : 'false'}
      data-fullscreen-writing={isFullViewport ? 'true' : 'false'}
      style={isFullViewport ? { touchAction: 'none', overscrollBehavior: 'none' } : undefined}
      className={
        isFullViewport
          ? 'fixed inset-0 z-[45] bg-slate-100 dark:bg-slate-950 p-1.5 sm:p-2.5 flex flex-col gap-1.5 overflow-hidden select-none'
          : 'space-y-3'
      }
    >
      {/* Workspace Header (Hidden during Fullscreen / Full-Page Lock to maximize canvas height) */}
      {!isFullViewport && (
      <div className="bg-white dark:bg-slate-800 p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <button
            type="button"
            onClick={handleExit}
            aria-label="ត្រឡប់ទៅផ្ទាំងកំណត់"
            className="min-h-[40px] min-w-[40px] p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 mt-0.5"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0 flex-1">
            {activeWorkspaceMode === 'general' ? (
              <>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  <span className="font-bold text-indigo-600 dark:text-indigo-300">
                    ការងារទូទៅ
                  </span>
                  <span>·</span>
                  <span className="font-semibold">
                    ផ្នែកទី {currentIndex + 1} / {total}
                  </span>
                  <span>·</span>
                  <span>
                    ទំព័រ {activePageIndex + 1} / {totalPages}
                  </span>
                  {total > 1 && (
                    <div className="inline-flex items-center gap-1 ml-1">
                      <button
                        type="button"
                        disabled={pageLocked || currentIndex === 0}
                        onClick={() => switchQuestion(stepQuestionIndex(currentIndex, total, -1))}
                        aria-label="ផ្នែកមុន"
                        className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-0.5 transition whitespace-nowrap shrink-0"
                      >
                        <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
                        <span>ផ្នែកមុន</span>
                      </button>
                      <button
                        type="button"
                        disabled={pageLocked || currentIndex >= total - 1}
                        onClick={() => switchQuestion(stepQuestionIndex(currentIndex, total, 1))}
                        aria-label="ផ្នែកបន្ទាប់"
                        className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-0.5 transition whitespace-nowrap shrink-0"
                      >
                        <span>ផ្នែកបន្ទាប់</span>
                        <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    </div>
                  )}
                </div>

                {editingGeneralTitle ? (
                  <div className="flex flex-wrap items-center gap-2 mt-1.5">
                    <input
                      type="text"
                      aria-label="កែចំណងជើងឯកសារ"
                      value={generalTitleDraft}
                      onChange={(e) => setGeneralTitleDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSaveInlineGeneralTitle();
                        } else if (e.key === 'Escape') {
                          setEditingGeneralTitle(false);
                        }
                      }}
                      autoFocus
                      className="flex-1 min-w-[180px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-700 border border-indigo-400 text-sm font-bold outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleSaveInlineGeneralTitle}
                      aria-label="រក្សាទុកចំណងជើង"
                      className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1 transition whitespace-nowrap shrink-0"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>រក្សាទុក</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingGeneralTitle(false)}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold transition whitespace-nowrap shrink-0"
                    >
                      បោះបង់
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 mt-1 min-w-0">
                    <h3
                      data-testid="general-active-title"
                      className="font-bold text-base sm:text-lg break-words"
                    >
                      {currentQ.question}
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setGeneralTitleDraft(currentQ.question);
                        setEditingGeneralTitle(true);
                      }}
                      aria-label="កែចំណងជើងឯកសារ"
                      title="កែចំណងជើង"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition shrink-0"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-purple-600 dark:text-purple-400 tabular-nums">
                    លំហាត់ទី {currentIndex + 1} / {total}
                  </span>
                  {total > 1 && (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        disabled={pageLocked || currentIndex === 0}
                        onClick={() => switchQuestion(stepQuestionIndex(currentIndex, total, -1))}
                        aria-label="ថយក្រោយទៅលំហាត់មុន"
                        title={
                          pageLocked
                            ? 'សូមដោះសោរទំព័រជាមុនសិន'
                            : 'ថយក្រោយទៅលំហាត់មុន'
                        }
                        className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-0.5 transition whitespace-nowrap shrink-0"
                      >
                        <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
                        <span>ថយក្រោយ</span>
                      </button>
                      <button
                        type="button"
                        disabled={pageLocked || currentIndex >= total - 1}
                        onClick={() => switchQuestion(stepQuestionIndex(currentIndex, total, 1))}
                        aria-label="ទៅលំហាត់បន្ទាប់"
                        title={
                          pageLocked
                            ? 'សូមដោះសោរទំព័រជាមុនសិន'
                            : 'ទៅលំហាត់បន្ទាប់'
                        }
                        className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-0.5 transition whitespace-nowrap shrink-0"
                      >
                        <span>បន្ទាប់</span>
                        <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    </div>
                  )}
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    · {currentQ.subject}
                  </span>
                  {currentQ.gradeLevel && (
                    <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                      · {currentQ.gradeLevel}
                    </span>
                  )}
                </div>
                <h3 className="font-bold text-base sm:text-lg mt-1 break-words">{currentQ.question}</h3>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2 shrink-0 w-full lg:w-auto">
          {activeWorkspaceMode === 'general' ? (
            <>
              <select
                aria-label="Folder សម្រាប់រក្សាទុកឯកសារ"
                data-testid="active-general-folder-select"
                value={generalTargetFolderId}
                onChange={(e) => setGeneralTargetFolderId(e.target.value)}
                className="px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-[11px] sm:text-xs font-bold outline-none"
              >
                {generalLibrary.folders.map((folder) => (
                  <option key={folder.id} value={folder.id}>
                    {folder.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => handleSaveCurrentGeneralDocToFolder(false)}
                data-testid="save-general-doc-btn"
                className="px-2.5 sm:px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800 text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 sm:gap-1.5 transition whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span>រក្សាទុកក្នុង Folder</span>
              </button>
              <button
                type="button"
                onClick={handleAddGeneralSection}
                disabled={pageLocked}
                data-testid="add-general-section-btn"
                className="px-2.5 sm:px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 sm:gap-1.5 disabled:opacity-40 transition whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span>+ ផ្នែកថ្មី</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setShowSolution((prev) => !prev)}
                className="px-2.5 sm:px-3 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/40 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-300 text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 sm:gap-1.5 transition"
              >
                <Eye className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span className="truncate">អត្រាកំណែគំរូ</span>
              </button>
              {onEditQuestion && (
                <button
                  type="button"
                  onClick={() => {
                    const canonical = resolveCanonicalQuestion(currentQ, questions);
                    if (canEditQuestion && !canEditQuestion(canonical)) {
                      onNotify(
                        'អាចកែសម្រួលបានតែសំណួរដែលអ្នកជាអ្នកបង្កើត ឬ Admin ប៉ុណ្ណោះ!',
                        'warning'
                      );
                      return;
                    }
                    setEditingQuestion(canonical);
                  }}
                  aria-label="កែសម្រួលសំណួរ និងចម្លើយ"
                  className="px-2.5 sm:px-3 py-2 rounded-xl bg-slate-100 hover:bg-blue-50 dark:bg-slate-700 dark:hover:bg-blue-900/40 text-slate-700 hover:text-blue-700 dark:text-slate-200 dark:hover:text-blue-300 text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 sm:gap-1.5 transition"
                >
                  <Edit2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  <span className="truncate">កែសម្រួល</span>
                </button>
              )}
            </>
          )}
          <button
            type="button"
            data-testid="open-doc-switcher-btn"
            onClick={handleOpenDocSwitcher}
            aria-label="ស្វែងរក និងបើកឯកសារពេលកំពុងធ្វើការងារ"
            title="ស្វែងរក & បើកឯកសារផ្សេងទៀតភ្លាមៗ"
            className="px-2.5 sm:px-3 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 dark:hover:bg-sky-900/60 text-sky-700 dark:text-sky-200 border border-sky-200 dark:border-sky-800 text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 sm:gap-1.5 transition whitespace-nowrap"
          >
            <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="truncate">ស្វែងរកឯកសារ</span>
          </button>
          <button
            type="button"
            onClick={handleOpenSlideshow}
            aria-label="បញ្ចាំងស្លាយជាមួយ Animation"
            className="px-2.5 sm:px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 sm:gap-1.5 shadow-sm transition"
          >
            <Presentation className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="truncate">បញ្ចាំងស្លាយ</span>
          </button>
          <button
            type="button"
            onClick={handleOpenExportModal}
            aria-label="ទាញយកសន្លឹកកិច្ចការ (PDF, Word, PowerPoint, JPG)"
            className="px-2.5 sm:px-3 py-2 rounded-xl bg-purple-100 hover:bg-purple-200 dark:bg-purple-900/40 dark:hover:bg-purple-900/60 text-purple-800 dark:text-purple-200 text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 sm:gap-1.5 transition"
          >
            <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="truncate">ទាញយក</span>
          </button>
        </div>
      </div>
      )}

      {/* Sample Solution Drawer (Study Mode Only; compact scrollable when fullscreen) */}
      {activeWorkspaceMode === 'study' && showSolution && (
        <div
          className={`bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 p-3.5 sm:p-4 rounded-2xl ${
            isFullViewport ? 'max-h-36 overflow-y-auto shrink-0 shadow-sm' : ''
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
            <h4 className="font-bold text-sm text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
              <BookOpenCheck className="w-4 h-4" />
              <span>អត្រាកំណែ និងដំណោះស្រាយគំរូ៖</span>
            </h4>
            {onEditQuestion && (
              <button
                type="button"
                onClick={() => {
                  const canonical = resolveCanonicalQuestion(currentQ, questions);
                  if (canEditQuestion && !canEditQuestion(canonical)) {
                    onNotify(
                      'អាចកែសម្រួលបានតែសំណួរដែលអ្នកជាអ្នកបង្កើត ឬ Admin ប៉ុណ្ណោះ!',
                      'warning'
                    );
                    return;
                  }
                  setEditingQuestion(canonical);
                }}
                className="px-2.5 py-1 rounded-lg bg-white/90 dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1 hover:bg-white transition whitespace-nowrap"
              >
                <Edit2 className="w-3 h-3" />
                <span>កែអត្រាកំណែ / សំណួរ</span>
              </button>
            )}
          </div>
          <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed">
            {currentQ.explanation || 'មិនមានអត្រាកំណែគំរូទេ។'}
          </p>
        </div>
      )}

      {/* Fullscreen / Full-Page Lock Compact Toolbar (Shown when Fullscreen is active and toolbar is visible) */}
      {isFullViewport && !toolbarHidden && (
        <div
          data-testid="fullpage-lock-toolbar"
          className="bg-white dark:bg-slate-800 px-2.5 py-2 rounded-2xl border border-amber-300 dark:border-amber-700/80 shadow-sm flex flex-wrap items-center justify-between gap-1.5 shrink-0"
        >
          <div className="flex flex-wrap items-center gap-1 bg-slate-100 dark:bg-slate-900/60 p-1 rounded-xl">
            <span className="hidden lg:inline px-2 text-[11px] font-bold text-amber-700 dark:text-amber-300 tabular-nums whitespace-nowrap">
              {activeWorkspaceMode === 'general'
                ? `ផ្នែក ${currentIndex + 1}/${total}`
                : `លំហាត់ ${currentIndex + 1}/${total}`}{' '}
              • ទំព័រ {activePageIndex + 1}/{totalPages}
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedElementId(null);
                setTool('pen');
              }}
              aria-pressed={tool === 'pen'}
              className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition whitespace-nowrap ${
                tool === 'pen'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700'
              }`}
            >
              <Pen className="w-3.5 h-3.5" />
              <span>ប៊ិក</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedElementId(null);
                setTool('pencil');
              }}
              aria-pressed={tool === 'pencil'}
              className={`min-h-[36px] px-2 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition whitespace-nowrap ${
                tool === 'pencil'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700'
              }`}
            >
              <Pencil className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">ខ្មៅដៃ</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedElementId(null);
                setTool('highlighter');
              }}
              aria-pressed={tool === 'highlighter'}
              className={`min-h-[36px] px-2 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition whitespace-nowrap ${
                tool === 'highlighter'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700'
              }`}
            >
              <Highlighter className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">ហាយឡាយ</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedElementId(null);
                setTool('eraser');
              }}
              aria-pressed={tool === 'eraser'}
              className={`min-h-[36px] px-2 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition whitespace-nowrap ${
                tool === 'eraser'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">ជ័រលុប</span>
            </button>
            <button
              type="button"
              onClick={activateWordPaperMode}
              aria-pressed={tool === 'text'}
              className={`min-h-[36px] px-2 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition whitespace-nowrap ${
                tool === 'text'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700'
              }`}
            >
              <Type className="w-3.5 h-3.5" />
              <span>Word</span>
            </button>
            <button
              type="button"
              onClick={() => setTool('select')}
              aria-pressed={tool === 'select'}
              className={`min-h-[36px] px-2 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition whitespace-nowrap ${
                tool === 'select'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700'
              }`}
            >
              <MousePointer2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="lasso-tool-btn-compact"
              onClick={() => setTool('lasso')}
              aria-pressed={tool === 'lasso'}
              title="គូសជុំវិញធាតុដើម្បីផ្លាស់ទី (Lasso)"
              className={`min-h-[36px] px-2 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition whitespace-nowrap ${
                tool === 'lasso'
                  ? 'bg-purple-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700'
              }`}
            >
              <Lasso className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="hidden sm:flex items-center gap-1 bg-slate-100 dark:bg-slate-900/60 px-1.5 py-1 rounded-xl">
              {(tool === 'pencil'
                ? PENCIL_COLOR_PRESETS.slice(0, 4)
                : tool === 'highlighter'
                  ? HIGHLIGHTER_COLOR_PRESETS.slice(0, 4)
                  : COLOR_PRESETS.slice(0, 4)
              ).map((c) => {
                const activeColor =
                  tool === 'pencil'
                    ? pencilColor
                    : tool === 'highlighter'
                      ? highlighterColor
                      : penColor;
                const onPick =
                  tool === 'pencil'
                    ? () => setPencilColor(c)
                    : tool === 'highlighter'
                      ? () => setHighlighterColor(c)
                      : () => setPenColor(c);
                return (
                  <button
                    key={c}
                    type="button"
                    aria-label={`ពណ៌ ${c}`}
                    onClick={onPick}
                    style={{ backgroundColor: c }}
                    className={`w-4 h-4 rounded-full border transition ${
                      activeColor === c
                        ? 'ring-2 ring-blue-500 border-white scale-110'
                        : 'border-white'
                    }`}
                  />
                );
              })}
              <div className="ml-1">
                <ToolSizeControl
                  sizeKey={activeSizeKey}
                  value={penWidth}
                  onChange={handleChangeActiveToolSize}
                  compact
                  testId="compact-tool-size"
                />
              </div>
            </div>

            <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-900/60 p-0.5 rounded-xl">
              <button
                type="button"
                onClick={() => handleAdjustPaperZoom(-0.25)}
                disabled={zoomLocked || paperZoom <= MIN_PAPER_ZOOM}
                aria-label="បង្រួមក្រដាស"
                className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="px-1.5 text-[11px] font-bold tabular-nums">
                {Math.round(paperZoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => handleAdjustPaperZoom(0.25)}
                disabled={zoomLocked || paperZoom >= MAX_PAPER_ZOOM}
                aria-label="ពង្រីកក្រដាស"
                className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-testid="toggle-zoom-lock-btn"
                onClick={handleToggleZoomLock}
                aria-pressed={zoomLocked}
                aria-label={zoomLocked ? 'ដោះសោរពង្រីកបង្រួម' : 'ចាក់សោរពង្រីកបង្រួម'}
                title={
                  zoomLocked
                    ? 'ដោះសោរពង្រីកបង្រួម'
                    : 'ចាក់សោរពង្រីកបង្រួមពេលសរសេរ'
                }
                className={`min-h-[32px] px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition whitespace-nowrap ${
                  zoomLocked
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {zoomLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                <span>{zoomLocked ? 'បានសោរពង្រីក' : 'សោរពង្រីក'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleUndo}
              title="ត្រឡប់ក្រោយ (Undo)"
              aria-label="ត្រឡប់ក្រោយ"
              className="min-h-[36px] p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
            >
              <Undo2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => clearCanvasSurface(true)}
              title="លុបគំនូរប៊ិកទាំងអស់"
              aria-label="លុបផ្ទាំងគំនូរទាំងអស់"
              className="min-h-[36px] p-2 rounded-xl bg-rose-100 hover:bg-rose-200 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400"
            >
              <Trash2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleTogglePalmRejection}
              aria-pressed={palmRejection}
              aria-label={palmRejection ? 'Huawei Pen Only' : 'Pen + Touch'}
              title="ការពារបាតដៃប៉ះ (Huawei Pen Only / Stylus)"
              className={`min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition whitespace-nowrap ${
                palmRejection
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              <PenTool className="w-3.5 h-3.5" />
              <span className="hidden md:inline">
                {palmRejection ? 'Huawei Pen' : 'Pen+ដៃ'}
              </span>
            </button>

            {(overlays.ruler.open ||
              overlays.setsquare.open ||
              overlays.protractor.open ||
              overlays.frenchcurve.open) && (
              <button
                type="button"
                data-testid="fullpage-toggle-ruler-controls-btn"
                onClick={() => setRulerControlsHidden((prev) => !prev)}
                aria-pressed={rulerControlsHidden}
                aria-label={
                  rulerControlsHidden ? 'បង្ហាញផ្ទាំងបញ្ជាបន្ទាត់' : 'បង្ហាញតែបន្ទាត់ (លាក់ផ្ទាំងបញ្ជា)'
                }
                title={
                  rulerControlsHidden
                    ? 'បង្ហាញផ្ទាំងបញ្ជាបន្ទាត់ឡើងវិញ'
                    : 'លាក់ផ្ទាំងបញ្ជា — បង្ហាញតែបន្ទាត់ប៉ុណ្ណោះ'
                }
                className={`min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition whitespace-nowrap ${
                  rulerControlsHidden
                    ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
                    : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {rulerControlsHidden ? (
                  <Eye className="w-3.5 h-3.5" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">
                  {rulerControlsHidden ? 'បង្ហាញផ្ទាំងបញ្ជាបន្ទាត់' : 'បង្ហាញតែបន្ទាត់'}
                </span>
              </button>
            )}

            <button
              type="button"
              data-testid="fullpage-open-doc-btn"
              onClick={handleOpenDocSwitcher}
              aria-label="ស្វែងរក និងបើកឯកសារ"
              title="ស្វែងរក & បើកឯកសារផ្សេងទៀត"
              className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-200 text-xs font-bold flex items-center gap-1 transition whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">ស្វែងរកឯកសារ</span>
            </button>

            <button
              type="button"
              data-testid="toggle-easy-touch-btn"
              onClick={handleToggleEasyTouch}
              aria-pressed={showEasyTouch}
              aria-label={showEasyTouch ? 'លាក់ Easy Touch' : 'បង្ហាញ Easy Touch'}
              title={showEasyTouch ? 'លាក់ Easy Touch' : 'បង្ហាញប៊ូតុងអណ្តែត Easy Touch'}
              className={`min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition whitespace-nowrap ${
                showEasyTouch
                  ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">
                {showEasyTouch ? 'លាក់ Easy Touch' : 'Easy Touch'}
              </span>
            </button>

            <button
              type="button"
              data-testid="toggle-toolbar-btn"
              onClick={handleToggleToolbarHidden}
              aria-pressed={toolbarHidden}
              aria-label="លាក់របាឧបករណ៍"
              title="លាក់របាឧបករណ៍ និងបង្ហាញ Easy Touch"
              className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1 transition whitespace-nowrap"
            >
              <PanelTopClose className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">លាក់របា</span>
            </button>

            <button
              type="button"
              data-testid="toggle-page-lock-btn"
              onClick={handleTogglePageLock}
              aria-pressed={pageLocked || isFullViewport}
              aria-label={pageLocked ? 'ដោះសោរទំព័រពេញ' : 'ចេញពីអេក្រង់ពេញ'}
              title={pageLocked ? 'ដោះសោរទំព័រពេញ (Esc)' : 'ចេញពីអេក្រង់ពេញ (Esc)'}
              className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1 shadow-xs transition whitespace-nowrap"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>{pageLocked ? 'ដោះសោរ' : 'ចេញពេញអេក្រង់'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Categorized Studio Toolbar (Unified 4-Tab Bar across Mobile, Tablet & Desktop) */}
      {!isFullViewport && !toolbarHidden && (
      <div
        data-testid="studio-toolbar"
        className="bg-white dark:bg-slate-800 p-2.5 sm:p-3 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2.5 shadow-sm"
      >
        {/* Top Persistent Quick-Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900/60 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setSelectedElementId(null);
                setTool('pen');
              }}
              aria-pressed={tool === 'pen'}
              title="ប៊ិកសរសេរ"
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition ${
                tool === 'pen'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700'
              }`}
            >
              <Pen className="w-3.5 h-3.5" />
              <span>ប៊ិក</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedElementId(null);
                setTool('eraser');
              }}
              aria-pressed={tool === 'eraser'}
              title="ជ័រលុប"
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition ${
                tool === 'eraser'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">ជ័រលុប</span>
            </button>
            <button
              type="button"
              onClick={activateWordPaperMode}
              aria-pressed={tool === 'text'}
              title="សរសេរ Keyboard លើក្រដាសដូច Word"
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition ${
                tool === 'text'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700'
              }`}
            >
              <Type className="w-3.5 h-3.5" />
              <span>Word</span>
            </button>
            <button
              type="button"
              onClick={() => setTool('select')}
              aria-pressed={tool === 'select'}
              title="ជ្រើស & រំកិល (TextBox/តារាង/រូបភាព)"
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition ${
                tool === 'select'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700'
              }`}
            >
              <MousePointer2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">រំកិល</span>
            </button>
            <button
              type="button"
              data-testid="lasso-tool-btn"
              onClick={() => setTool('lasso')}
              aria-pressed={tool === 'lasso'}
              title="គូសជុំវិញគំនូស រូបរាង ឬធាតុដើម្បីផ្លាស់ទី"
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition whitespace-nowrap ${
                tool === 'lasso'
                  ? 'bg-purple-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700'
              }`}
            >
              <Lasso className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">គូសជ្រើស</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              data-testid="toggle-zoom-lock-btn"
              onClick={handleToggleZoomLock}
              aria-pressed={zoomLocked}
              aria-label={zoomLocked ? 'ដោះសោរពង្រីកបង្រួម' : 'ចាក់សោរពង្រីកបង្រួម'}
              title={
                zoomLocked
                  ? 'ដោះសោរពង្រីកបង្រួម'
                  : 'ចាក់សោរពង្រីកបង្រួមពេលសរសេរ'
              }
              className={`min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition whitespace-nowrap ${
                zoomLocked
                  ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              {zoomLocked ? <Lock className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">
                {zoomLocked ? 'បានសោរពង្រីក' : 'សោរពង្រីក'}
              </span>
            </button>

            <button
              type="button"
              data-testid="toggle-page-lock-btn"
              onClick={handleTogglePageLock}
              aria-pressed={pageLocked}
              aria-label={pageLocked ? 'ដោះសោរទំព័រ' : 'ចាក់សោរទំព័រពេញ'}
              title={pageLocked ? 'ដោះសោរទំព័រ' : 'ចាក់សោរទំព័រ & បើកទំព័រពេញ'}
              className={`min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition whitespace-nowrap ${
                pageLocked
                  ? 'bg-amber-500 hover:bg-amber-600 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              {pageLocked ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">
                {pageLocked ? 'ដោះសោរ' : 'ទំព័រពេញ'}
              </span>
            </button>

            <button
              type="button"
              data-testid="toggle-easy-touch-btn"
              onClick={handleToggleEasyTouch}
              aria-pressed={showEasyTouch}
              aria-label={showEasyTouch ? 'លាក់ Easy Touch' : 'បង្ហាញ Easy Touch'}
              title={showEasyTouch ? 'លាក់ Easy Touch' : 'បង្ហាញប៊ូតុងអណ្តែត Easy Touch'}
              className={`min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition whitespace-nowrap ${
                showEasyTouch
                  ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {showEasyTouch ? 'លាក់ Easy Touch' : 'Easy Touch'}
              </span>
            </button>

            <button
              type="button"
              data-testid="toggle-toolbar-btn"
              onClick={handleToggleToolbarHidden}
              aria-pressed={toolbarHidden}
              aria-label="លាក់របាឧបករណ៍"
              title="លាក់របាឧបករណ៍"
              className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1 transition whitespace-nowrap"
            >
              <PanelTopClose className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">លាក់របា</span>
            </button>

            <button
              type="button"
              data-testid="layers-panel-toggle-btn"
              onClick={() => setShowLayersPanel((prev) => !prev)}
              aria-pressed={showLayersPanel}
              title="ស្រទាប់លើ ក្រោម តាមលំដាប់"
              aria-label="ស្រទាប់លើ ក្រោម"
              className={`min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition whitespace-nowrap ${
                showLayersPanel
                  ? 'bg-purple-600 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">ស្រទាប់</span>
            </button>

            <button
              type="button"
              onClick={handleUndo}
              title="ត្រឡប់ក្រោយ (Undo)"
              aria-label="ត្រឡប់ក្រោយ"
              className="min-h-[36px] p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
            >
              <Undo2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => clearCanvasSurface(true)}
              title="លុបគំនូរប៊ិកទាំងអស់"
              aria-label="លុបផ្ទាំងគំនូរទាំងអស់"
              className="min-h-[36px] p-2 rounded-xl bg-rose-100 hover:bg-rose-200 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Unified Category Switcher (Mobile, Tablet & Desktop) */}
        <div
          role="tablist"
          aria-label="ប្រភេទឧបករណ៍សរសេរ"
          className="grid grid-cols-4 gap-1 bg-slate-100 dark:bg-slate-900/70 p-1 rounded-2xl"
        >
          {mobileCategoryTabs.map((tab) => {
            const active = mobileToolbarSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                data-testid={`studio-toolbar-tab-${tab.id}`}
                aria-selected={active}
                onClick={() => setMobileToolbarSection(tab.id)}
                className={`py-1.5 sm:py-2 px-1.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-bold truncate transition ${
                  active
                    ? 'bg-white dark:bg-slate-700 text-purple-700 dark:text-purple-200 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Active Category Section (1 visible at a time across Mobile, Tablet & Desktop) */}
        <div className="grid grid-cols-1 gap-2 pt-1 border-t border-slate-100 dark:border-slate-700/80">
          {/* Section 1: Drawing, Shapes, Colors & Stylus */}
          <div
            data-testid="toolbar-section-draw"
            className={`${
              mobileToolbarSection === 'draw' ? 'flex' : 'hidden'
            } flex-col gap-2 p-2.5 rounded-xl bg-slate-50/90 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-700/80`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                ១. គូសវាស រូបរាង & ពណ៌
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  data-testid="smart-shape-toggle-btn"
                  onClick={handleToggleSmartShape}
                  title="គូសបន្ទាត់ត្រង់ដោយឈប់បន្តិច ឬគូសប៊ិកជុំដល់ចំណុចផ្តើមចេញរូបរាងផ្សេងៗ"
                  aria-pressed={smartShapeEnabled}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition whitespace-nowrap ${
                    smartShapeEnabled
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span>{smartShapeEnabled ? 'រូបរាងស្វ័យប្រវត្តិ' : 'គូសធម្មតា'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleTogglePalmRejection}
                  title="ការពារបាតដៃប៉ះ (Huawei Pen Lite / Stylus Only — ប្រើម្រាមដៃពីរពង្រីកក្រដាសបាន)"
                  aria-pressed={palmRejection}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition whitespace-nowrap ${
                    palmRejection
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <PenTool className="w-3 h-3 shrink-0" />
                  <span>{palmRejection ? 'Huawei Pen Only' : 'Pen + Touch'}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {freehandButtons.map((btn) => {
                const Icon = btn.icon;
                const active = tool === btn.id;
                return (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => setTool(btn.id)}
                    title={btn.title}
                    aria-label={btn.title}
                    aria-pressed={active}
                    className={`px-2 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="text-[11px]">{btn.label}</span>
                    {btn.id === 'highlighter' && (
                      <span
                        style={{ backgroundColor: highlighterColor }}
                        className="w-2.5 h-2.5 rounded-full border border-slate-400/50 shrink-0"
                      />
                    )}
                    {btn.id === 'pencil' && (
                      <span
                        style={{ backgroundColor: pencilColor }}
                        className="w-2.5 h-2.5 rounded-full border border-slate-400/50 shrink-0"
                      />
                    )}
                  </button>
                );
              })}

              <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-0.5" />

              {shapeButtons.map((btn) => {
                const Icon = btn.icon;
                const active = tool === btn.id;
                return (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => setTool(btn.id)}
                    title={btn.title}
                    aria-label={btn.title}
                    aria-pressed={active}
                    className={`${
                      btn.label ? 'px-2 py-1.5 text-[11px] font-bold' : 'p-1.5'
                    } rounded-lg transition ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {Icon ? (
                      <Icon className={`w-3.5 h-3.5 ${btn.rotate ? '-rotate-45' : ''}`} />
                    ) : (
                      btn.label
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              {tool === 'highlighter' ? (
                <div className="flex items-center gap-1.5 bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700/70 p-1 rounded-xl">
                  <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300 px-1">
                    ពណ៌ហាយឡាយ
                  </span>
                  {HIGHLIGHTER_COLOR_PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`ពណ៌ហាយឡាយ ${c}`}
                      onClick={() => setHighlighterColor(c)}
                      style={{ backgroundColor: c }}
                      className={`w-5 h-5 rounded-full border shadow-xs transition ${
                        highlighterColor === c
                          ? 'ring-2 ring-amber-500 border-slate-800 scale-110'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}
                    />
                  ))}
                  <input
                    type="color"
                    aria-label="ជ្រើសរើសពណ៌ហាយឡាយបន្ថែម"
                    value={highlighterColor}
                    onChange={(e) => setHighlighterColor(e.target.value)}
                    className="w-6 h-5 rounded cursor-pointer bg-transparent border-0"
                  />
                </div>
              ) : tool === 'pencil' ? (
                <div
                  data-testid="pencil-color-strip"
                  className="flex items-center gap-1.5 bg-white dark:bg-slate-800 border border-zinc-300 dark:border-zinc-600 p-1 rounded-xl"
                >
                  <span className="text-[10px] font-bold text-zinc-600 dark:text-zinc-300 px-1">
                    ពណ៌ខ្មៅដៃ
                  </span>
                  {PENCIL_COLOR_PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`ពណ៌ខ្មៅដៃ ${c}`}
                      onClick={() => setPencilColor(c)}
                      style={{ backgroundColor: c }}
                      className={`w-5 h-5 rounded-full border shadow-xs transition ${
                        pencilColor === c
                          ? 'ring-2 ring-zinc-600 border-white scale-110'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}
                    />
                  ))}
                  <input
                    type="color"
                    aria-label="ជ្រើសរើសពណ៌ខ្មៅដៃបន្ថែម"
                    value={pencilColor}
                    onChange={(e) => setPencilColor(e.target.value)}
                    className="w-6 h-5 rounded cursor-pointer bg-transparent border-0"
                  />
                </div>
              ) : (
                <div className="flex items-center gap-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-1 rounded-xl">
                  {COLOR_PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`ពណ៌ ${c}`}
                      onClick={() => setPenColor(c)}
                      style={{ backgroundColor: c }}
                      className={`w-5 h-5 rounded-full border shadow-xs transition ${
                        penColor === c ? 'ring-2 ring-blue-500 border-white scale-110' : 'border-white'
                      }`}
                    />
                  ))}
                  <input
                    type="color"
                    aria-label="ជ្រើសរើសពណ៌បន្ថែម"
                    value={penColor}
                    onChange={(e) => setPenColor(e.target.value)}
                    className="w-6 h-5 rounded cursor-pointer bg-transparent border-0"
                  />
                </div>
              )}

              <ToolSizeControl
                sizeKey={activeSizeKey}
                value={penWidth}
                onChange={handleChangeActiveToolSize}
                testId="main-tool-size"
              />
            </div>
          </div>

          {/* Section 2: Word Paper Writing & Insert Elements */}
          <div
            data-testid="toolbar-section-word"
            className={`${
              mobileToolbarSection === 'word' ? 'flex' : 'hidden'
            } flex-col gap-2 p-2.5 rounded-xl bg-slate-50/90 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-700/80`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                ២. សរសេរលើក្រដាសដូច Word & បញ្ចូល
              </span>
              <span className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-300">
                Keyboard • តារាង • រូបភាព
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={activateWordPaperMode}
                aria-pressed={tool === 'text'}
                title="សរសេរ Keyboard លើផ្ទៃក្រដាសដូច Microsoft Word"
                className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition ${
                  tool === 'text'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-900/40 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-200'
                }`}
              >
                <Type className="w-3.5 h-3.5" />
                <span>សរសេរ Word លើក្រដាស</span>
              </button>

              <button
                type="button"
                onClick={() => setTool('select')}
                aria-pressed={tool === 'select'}
                title="ជ្រើស & រំកិល TextBox តារាង ឬរូបភាព"
                className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition ${
                  tool === 'select'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                <MousePointer2 className="w-3.5 h-3.5" />
                <span>ជ្រើស & រំកិល</span>
              </button>
              <button
                type="button"
                data-testid="lasso-tool-btn-word"
                onClick={() => setTool('lasso')}
                aria-pressed={tool === 'lasso'}
                title="គូសជុំវិញធាតុដើម្បីផ្លាស់ទី"
                className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition ${
                  tool === 'lasso'
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-800 border border-purple-200 dark:border-purple-700/70 text-purple-700 dark:text-purple-200'
                }`}
              >
                <Lasso className="w-3.5 h-3.5" />
                <span>គូសជុំវិញផ្លាស់ទី</span>
              </button>

              <button
                type="button"
                onClick={handleQuickAddTextBox}
                title="បន្ថែមប្រអប់អក្សរចល័ត (TextBox)"
                className="px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-700/70 hover:bg-indigo-50 dark:hover:bg-indigo-900/40 text-indigo-700 dark:text-indigo-200 transition"
              >
                <Type className="w-3.5 h-3.5" />
                <span>+ TextBox</span>
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowTableMenu((prev) => !prev)}
                  aria-expanded={showTableMenu}
                  title="បញ្ចូលតារាង"
                  className="px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-700/70 hover:bg-indigo-50 dark:hover:bg-indigo-900/40 text-indigo-700 dark:text-indigo-200 transition"
                >
                  <Table2 className="w-3.5 h-3.5" />
                  <span>+ តារាង</span>
                </button>

                {showTableMenu && (
                  <div className="absolute left-0 top-full mt-2 z-50 w-60 p-3 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl space-y-2.5">
                    <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                      ជ្រើសទំហំតារាង
                    </p>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[
                        [2, 2],
                        [3, 3],
                        [4, 3],
                        [5, 4],
                      ].map(([r, c]) => (
                        <button
                          key={`${r}x${c}`}
                          type="button"
                          onClick={() => handleInsertTable(r, c)}
                          className="py-1.5 rounded-lg bg-slate-100 hover:bg-purple-600 hover:text-white dark:bg-slate-700 text-xs font-bold tabular-nums transition"
                        >
                          {r}×{c}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100 dark:border-slate-700">
                      <label className="text-[11px] font-semibold">
                        ជួរដេក
                        <input
                          type="number"
                          min={1}
                          max={12}
                          value={tableRowsInput}
                          onChange={(e) =>
                            setTableRowsInput(
                              Math.max(1, Math.min(12, parseInt(e.target.value, 10) || 1))
                            )
                          }
                          className="mt-1 w-full px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 text-xs outline-none"
                        />
                      </label>
                      <label className="text-[11px] font-semibold">
                        ជួរឈរ
                        <input
                          type="number"
                          min={1}
                          max={10}
                          value={tableColsInput}
                          onChange={(e) =>
                            setTableColsInput(
                              Math.max(1, Math.min(10, parseInt(e.target.value, 10) || 1))
                            )
                          }
                          className="mt-1 w-full px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 text-xs outline-none"
                        />
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleInsertTable(tableRowsInput, tableColsInput)}
                      className="w-full py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition"
                    >
                      បង្កើតតារាង ({tableRowsInput}×{tableColsInput})
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                title="បញ្ចូលរូបភាពពីឧបករណ៍ (ឬ Paste Ctrl+V)"
                className="px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-900/40 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-200 transition whitespace-nowrap shrink-0"
              >
                <ImagePlus className="w-3.5 h-3.5 shrink-0" />
                <span>+ រូបភាព</span>
              </button>
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) insertImageFile(file);
                  e.target.value = '';
                }}
              />

              <button
                type="button"
                data-testid="toggle-multiselect-btn"
                onClick={() => {
                  const next = !multiSelectMode;
                  setMultiSelectMode(next);
                  if (next) setTool('select');
                }}
                aria-pressed={multiSelectMode}
                title="បិទ/បើក ជ្រើសធាតុច្រើន (ឬប្រើ Shift+Click)"
                className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition whitespace-nowrap shrink-0 ${
                  multiSelectMode
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-purple-50 dark:hover:bg-slate-700'
                }`}
              >
                <CheckSquare className="w-3.5 h-3.5 shrink-0" />
                <span>ជ្រើសច្រើន</span>
              </button>

              <button
                type="button"
                data-testid="copy-elements-btn"
                onClick={handleCopySelectedElements}
                disabled={selectedElementIds.length === 0}
                title="ចម្លងធាតុ ១ ឬច្រើន (Ctrl+C)"
                className="px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-indigo-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-40 transition whitespace-nowrap shrink-0"
              >
                <Copy className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {selectedElementIds.length > 1
                    ? `ចម្លង (${selectedElementIds.length})`
                    : 'ចម្លង'}
                </span>
              </button>

              <button
                type="button"
                data-testid="paste-elements-btn"
                onClick={handlePasteCopiedElements}
                disabled={clipboardState.elements.length === 0}
                title="បិទភ្ជាប់ធាតុដែលបានចម្លង (Ctrl+V)"
                className="px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-emerald-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-40 transition whitespace-nowrap shrink-0"
              >
                <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
                <span>
                  បិទភ្ជាប់
                  {clipboardState.elements.length > 0
                    ? ` (${clipboardState.elements.length})`
                    : ''}
                </span>
              </button>

              <button
                type="button"
                data-testid="copy-format-btn"
                onClick={handleCopyFormat}
                aria-pressed={formatPainterActive}
                title="ចម្លងទម្រង់ពីធាតុ ឬ Word"
                className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition whitespace-nowrap shrink-0 ${
                  formatPainterActive
                    ? 'bg-amber-500 text-slate-950 shadow-xs'
                    : 'bg-amber-50 hover:bg-amber-100 dark:bg-amber-900/30 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-700/60'
                }`}
              >
                <Paintbrush className="w-3.5 h-3.5 shrink-0" />
                <span>ចម្លងទម្រង់</span>
              </button>

              {clipboardState.copiedFormat && (
                <button
                  type="button"
                  data-testid="paste-format-btn"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleApplyCopiedFormat}
                  title="ដាក់ទម្រង់ដែលបានចម្លងលើធាតុ ឬ Word"
                  className="px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 bg-amber-600 hover:bg-amber-700 text-white shadow-xs transition whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>ដាក់ទម្រង់</span>
                </button>
              )}
            </div>
          </div>

          {/* Section 3: Geometry Rulers & Edge Snapping */}
          <div
            data-testid="toolbar-section-geometry"
            className={`${
              mobileToolbarSection === 'geometry' ? 'flex' : 'hidden'
            } flex-col gap-2 p-2.5 rounded-xl bg-slate-50/90 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-700/80`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                ៣. ឧបករណ៍បន្ទាត់ធរណីមាត្រ
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  data-testid="toggle-ruler-controls-btn"
                  onClick={() => setRulerControlsHidden((prev) => !prev)}
                  title={
                    rulerControlsHidden
                      ? 'បង្ហាញផ្ទាំងបញ្ជាបន្ទាត់ឡើងវិញ'
                      : 'លាក់ផ្ទាំងបញ្ជា — បង្ហាញតែបន្ទាត់តែប៉ុណ្ណោះ'
                  }
                  aria-pressed={rulerControlsHidden}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition whitespace-nowrap ${
                    rulerControlsHidden
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  {rulerControlsHidden ? (
                    <Eye className="w-3 h-3" />
                  ) : (
                    <EyeOff className="w-3 h-3" />
                  )}
                  <span>
                    {rulerControlsHidden ? 'បង្ហាញផ្ទាំងបញ្ជាបន្ទាត់' : 'បង្ហាញតែបន្ទាត់'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setSnapToRuler((prev) => !prev)}
                  title="បិទ/បើក ការគូសរត់ត្រង់តាមគែមបន្ទាត់"
                  aria-pressed={snapToRuler}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold transition whitespace-nowrap ${
                    snapToRuler
                      ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                      : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500'
                  }`}
                >
                  {snapToRuler ? 'គូសតាមបន្ទាត់: បើក' : 'គូសតាមបន្ទាត់: បិទ'}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => toggleOverlay('ruler')}
                title="បន្ទាត់ម៉ែត្រ (Ruler)"
                aria-pressed={overlays.ruler.open}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition ${
                  overlays.ruler.open
                    ? 'bg-amber-500 text-white'
                    : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-amber-50 dark:hover:bg-slate-700'
                }`}
              >
                <Ruler className="w-3.5 h-3.5" />
                <span>បន្ទាត់ម៉ែត្រ</span>
              </button>

              <button
                type="button"
                onClick={() => toggleOverlay('setsquare')}
                title="បន្ទាត់កែង (Set Square)"
                aria-pressed={overlays.setsquare.open}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition ${
                  overlays.setsquare.open
                    ? 'bg-amber-500 text-white'
                    : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-amber-50 dark:hover:bg-slate-700'
                }`}
              >
                <Triangle className="w-3.5 h-3.5" />
                <span>បន្ទាត់កែង</span>
              </button>

              <button
                type="button"
                onClick={() => toggleOverlay('protractor')}
                title="រ៉ាប័រទ័រ (Protractor)"
                aria-pressed={overlays.protractor.open}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition ${
                  overlays.protractor.open
                    ? 'bg-amber-500 text-white'
                    : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-amber-50 dark:hover:bg-slate-700'
                }`}
              >
                <Gauge className="w-3.5 h-3.5" />
                <span>រ៉ាប័រទ័រ</span>
              </button>

              <button
                type="button"
                onClick={() => toggleOverlay('frenchcurve')}
                title="បន្ទាត់កោង / ប៉ារ៉ាបូល (French Curve)"
                aria-pressed={overlays.frenchcurve.open}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition ${
                  overlays.frenchcurve.open
                    ? 'bg-amber-500 text-white'
                    : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-amber-50 dark:hover:bg-slate-700'
                }`}
              >
                <Spline className="w-3.5 h-3.5" />
                <span>បន្ទាត់កោង</span>
              </button>
            </div>
          </div>

          {/* Section 4: Page Navigation, Zoom, Paper Size & Paper Pattern */}
          <div
            data-testid="toolbar-section-paper"
            className={`${
              mobileToolbarSection === 'paper' ? 'flex' : 'hidden'
            } flex-col gap-2 p-2.5 rounded-xl bg-slate-50/90 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-700/80`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                ៤. ទំព័រ ពង្រីក & ប្រភេទក្រដាស
              </span>
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                ទំព័រ {activePageIndex + 1}/{totalPages}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {/* Paper Zoom Controls */}
              <div
                className={`flex items-center gap-0.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-0.5 rounded-xl ${
                  zoomLocked ? 'ring-1 ring-indigo-400/70' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleAdjustPaperZoom(-0.25)}
                  disabled={zoomLocked || paperZoom <= MIN_PAPER_ZOOM}
                  aria-label="បង្រួមក្រដាស"
                  title="បង្រួមក្រដាស (-25%)"
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleResetPaperZoom}
                  disabled={zoomLocked}
                  aria-label="កំណត់ទំហំក្រដាស 100%"
                  title="កំណត់ទំហំក្រដាសដើម (100%)"
                  className="px-2 py-1 text-xs font-bold tabular-nums hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg disabled:pointer-events-none disabled:opacity-50"
                >
                  {Math.round(paperZoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => handleAdjustPaperZoom(0.25)}
                  disabled={zoomLocked || paperZoom >= MAX_PAPER_ZOOM}
                  aria-label="ពង្រីកក្រដាស"
                  title="ពង្រីកក្រដាស (+25%)"
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                {paperSize !== 'screen' && (
                  <button
                    type="button"
                    onClick={handleFitPaperPage}
                    disabled={zoomLocked}
                    aria-label="សមល្មមទំព័រ A4"
                    title="បង្ហាញពេញទំព័រ A4"
                    className="px-2 py-1 text-[11px] font-bold hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg text-indigo-600 dark:text-indigo-300 disabled:opacity-40"
                  >
                    សមល្មម
                  </button>
                )}
                {(paperZoom !== 1 || paperPan.x !== 0 || paperPan.y !== 0) && (
                  <button
                    type="button"
                    onClick={handleResetPaperZoom}
                    disabled={zoomLocked}
                    aria-label="កំណត់ទីតាំងក្រដាសឡើងវិញ"
                    title="កំណត់ទីតាំងក្រដាសឡើងវិញ"
                    className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-blue-600 dark:text-blue-400 disabled:opacity-40"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleToggleZoomLock}
                  aria-pressed={zoomLocked}
                  aria-label={zoomLocked ? 'ដោះសោរពង្រីកបង្រួម' : 'ចាក់សោរពង្រីកបង្រួម'}
                  title="ចាក់សោរពង្រីកបង្រួមពេលសរសេរ"
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition whitespace-nowrap ${
                    zoomLocked
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  {zoomLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                  <span>{zoomLocked ? 'បានសោរ' : 'សោរពង្រីក'}</span>
                </button>
              </div>

              {/* Multi-Page Controls */}
              <div
                className={`flex items-center gap-0.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-0.5 rounded-xl ${
                  pageLocked ? 'opacity-50' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => switchPage(Math.max(0, activePageIndex - 1))}
                  disabled={pageLocked || activePageIndex === 0}
                  aria-label="ទំព័រមុន"
                  title="ទំព័រមុន"
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-1.5 text-xs font-bold tabular-nums">
                  {activePageIndex + 1}/{totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => switchPage(Math.min(totalPages - 1, activePageIndex + 1))}
                  disabled={pageLocked || activePageIndex >= totalPages - 1}
                  aria-label="ទំព័របន្ទាប់"
                  title="ទំព័របន្ទាប់"
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleAddPage}
                  disabled={pageLocked}
                  aria-label="បន្ថែមទំព័រក្រដាសថ្មី"
                  title="បន្ថែមទំព័រក្រដាសថ្មី"
                  className="px-2 py-1 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center gap-1 disabled:opacity-40"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  <span>+ ទំព័រ</span>
                </button>
                {totalPages > 1 && (
                  <button
                    type="button"
                    onClick={handleDeleteCurrentPage}
                    disabled={pageLocked}
                    aria-label="លុបទំព័របច្ចុប្បន្ន"
                    title="លុបទំព័របច្ចុប្បន្ន"
                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-100 dark:hover:bg-rose-900/40 disabled:opacity-40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Page Copy / Duplicate / Cut / Paste Controls */}
            <div
              data-testid="paper-page-clipboard-bar"
              className="flex flex-wrap items-center gap-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-1 rounded-xl"
            >
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 px-1.5 whitespace-nowrap">
                ទំព័រ៖
              </span>
              <button
                type="button"
                data-testid="paper-page-copy-btn"
                onClick={() => handleCopyPage()}
                aria-label="ចម្លងទំព័របច្ចុប្បន្ន"
                title="ចម្លងទំព័រទាំងមូល (Ctrl+Shift+C)"
                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-100 text-xs font-bold flex items-center gap-1 transition whitespace-nowrap shrink-0"
              >
                <Copy className="w-3.5 h-3.5 shrink-0" />
                <span>ចម្លង</span>
              </button>
              <button
                type="button"
                data-testid="paper-page-duplicate-btn"
                onClick={() => handleDuplicatePage()}
                disabled={pageLocked}
                aria-label="ស្ទួនទំព័របច្ចុប្បន្ន"
                title="ស្ទួនទំព័របច្ចុប្បន្ន (Ctrl+Shift+D)"
                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-900/40 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-200 text-xs font-bold flex items-center gap-1 transition disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <CopyPlus className="w-3.5 h-3.5 shrink-0" />
                <span>ស្ទួន</span>
              </button>
              <button
                type="button"
                data-testid="paper-page-cut-btn"
                onClick={() => handleCutPage()}
                disabled={pageLocked}
                aria-label="កាត់ទំព័របច្ចុប្បន្ន"
                title="កាត់ទំព័រទៅ Clipboard (Ctrl+Shift+X)"
                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-900/40 dark:hover:bg-amber-900/60 text-amber-700 dark:text-amber-200 text-xs font-bold flex items-center gap-1 transition disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Scissors className="w-3.5 h-3.5 shrink-0" />
                <span>កាត់</span>
              </button>
              <button
                type="button"
                data-testid="paper-page-paste-btn"
                onClick={() => handlePastePage()}
                disabled={!copiedPage || pageLocked}
                aria-label="បិទភ្ជាប់ទំព័រ"
                title="បិទភ្ជាប់ទំព័រដែលបានចម្លង ឬកាត់ (Ctrl+Shift+V)"
                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition disabled:opacity-40 whitespace-nowrap shrink-0 ${
                  copiedPage
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-700 text-slate-400'
                }`}
              >
                <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
                <span>បិទភ្ជាប់</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <select
                aria-label="ទំហំក្រដាស (A4 ផ្តេក/បញ្ឈរ)"
                disabled={pageLocked}
                value={paperSize}
                onChange={(e) => handleChangePaperSize(e.target.value as PaperSizeMode)}
                className="w-full p-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold outline-none disabled:opacity-50"
              >
                <option value="screen">ទំហំ: ពេញអេក្រង់</option>
                <option value="a4-portrait">A4 បញ្ឈរ (Portrait)</option>
                <option value="a4-landscape">A4 ផ្តេក (Landscape)</option>
              </select>

              <select
                aria-label="ប្រភេទក្រដាស"
                disabled={pageLocked}
                value={paperStyle}
                onChange={(e) => setPaperStyle(e.target.value as PaperStyle)}
                className="w-full p-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold outline-none disabled:opacity-50"
              >
                <option value="paper-exam">ក្រដាសប្រឡងស្តង់ដា</option>
                <option value="paper-khmer-notebook">ក្រឡាសៀវភៅ (៤ ជាន់)</option>
                <option value="paper-grid">ក្រឡាការ៉ូ</option>
                <option value="paper-lined">បន្ទាត់ផ្តេក</option>
                <option value="paper-dotted">ក្រឡាចំណុច</option>
                <option value="paper-blank">ក្រដាសទទេ</option>
              </select>
            </div>

            <PaperBackgroundPicker
              value={paperBackground}
              onChange={setPaperBackground}
              disabled={pageLocked}
            />

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={handleExportPaperFileNow}
                title="ទាញយក File ក្រដាសបើកមើលតាម Browser & កែប្រែបាន (.smartpaper.html)"
                className="px-2.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-sky-900/40 dark:hover:bg-sky-900/60 text-sky-700 dark:text-sky-200 text-xs font-bold flex items-center justify-center gap-1 transition"
              >
                <FileCode2 className="w-3.5 h-3.5" />
                <span>នាំចេញ File ក្រដាស</span>
              </button>
              <button
                type="button"
                onClick={() => paperFileInputRef.current?.click()}
                title="នាំចូល File ក្រដាស (.smartpaper.html / .json) ដើម្បីកែប្រែទិន្នន័យលើក្រដាសទាំងអស់"
                className="px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-900/40 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-200 text-xs font-bold flex items-center justify-center gap-1 transition"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>នាំចូល File ក្រដាស</span>
              </button>
              <input
                ref={paperFileInputRef}
                type="file"
                accept=".html,.htm,.json,.smartpaper.html,.smartpaper.json,text/html,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleImportPaperFile(file);
                  e.target.value = '';
                }}
              />
            </div>
          </div>
        </div>
      </div>
      )}

      {/* Word Document / Element Formatting Ribbon */}
      {!toolbarHidden &&
        (tool === 'text' ||
          tool === 'select' ||
          selectedElement !== null ||
          formatPainterActive ||
          selectedElementIds.length > 0) && (
        <div
          data-testid={
            selectedElement?.type === 'image'
              ? 'image-formatting-ribbon'
              : 'word-formatting-ribbon'
          }
          className="bg-indigo-50/90 dark:bg-slate-800/95 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-2xl border border-indigo-200 dark:border-indigo-800/60 flex flex-wrap items-center gap-1.5 sm:gap-2 shadow-xs"
        >
          {formatPainterActive && clipboardState.copiedFormat && (
            <div
              data-testid="format-painter-banner"
              className="w-full flex flex-wrap items-center justify-between gap-2 pb-1.5 mb-0.5 border-b border-amber-300/60 dark:border-amber-700/60 text-xs"
            >
              <span className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                <Paintbrush className="w-3.5 h-3.5 shrink-0" />
                <span>
                  កំពុងបើក Format Painter ({describeCopiedFormatLabel(clipboardState.copiedFormat)}) — ចុចលើធាតុ ១ ឬច្រើន ឬអត្ថបទ Word ដើម្បីដាក់ទម្រង់
                </span>
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleApplyCopiedFormat}
                  className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold whitespace-nowrap"
                >
                  ដាក់ទម្រង់ឥឡូវ
                </button>
                <button
                  type="button"
                  onClick={() => setFormatPainterActive(false)}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 font-bold whitespace-nowrap"
                >
                  បិទ
                </button>
              </div>
            </div>
          )}

          {selectedElementIds.length >= 2 && (
            <div
              data-testid="ribbon-multiselect-bar"
              className="w-full flex flex-wrap items-center justify-between gap-2 pb-1.5 mb-0.5 border-b border-indigo-200/80 dark:border-indigo-700/60 text-xs"
            >
              <span className="font-bold text-indigo-800 dark:text-indigo-200 tabular-nums">
                បានជ្រើស {selectedElementIds.length} ធាតុ (រួមគ្នា)
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  data-testid="ribbon-group-btn"
                  onClick={handleGroupSelectedElements}
                  className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-bold flex items-center gap-1 whitespace-nowrap"
                >
                  <Group className="w-3.5 h-3.5" />
                  <span>ចាប់ក្រុម</span>
                </button>
                {hasGroupedItemInSelection([], [], currentSheetElements, selectedElementIds) && (
                  <button
                    type="button"
                    data-testid="ribbon-ungroup-btn"
                    onClick={handleUngroupSelectedElements}
                    className="px-2.5 py-1 rounded-lg bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-200 font-bold flex items-center gap-1 whitespace-nowrap"
                  >
                    <Ungroup className="w-3.5 h-3.5" />
                    <span>បំបែកក្រុម</span>
                  </button>
                )}
                <button
                  type="button"
                  data-testid="ribbon-use-layers-toggle"
                  onClick={handleToggleUseLayersOnSelect}
                  aria-pressed={useLayersOnSelect}
                  title={useLayersOnSelect ? 'បិទការប្រើស្រទាប់ពេលជ្រើសរើស' : 'បើកការប្រើស្រទាប់ពេលជ្រើសរើស'}
                  className={`px-2 py-1 rounded-lg font-bold flex items-center gap-1 whitespace-nowrap transition ${
                    useLayersOnSelect
                      ? 'bg-purple-100 text-purple-800 dark:bg-purple-900/60 dark:text-purple-200 border border-purple-300 dark:border-purple-700'
                      : 'bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-600'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>{useLayersOnSelect ? 'ស្រទាប់: បើក' : 'ស្រទាប់: បិទ'}</span>
                </button>
                {useLayersOnSelect && (
                  <div className="flex items-center gap-0.5 bg-white dark:bg-slate-700 p-0.5 rounded-lg border border-slate-200 dark:border-slate-600">
                    <button type="button" title="នាំមកលើគេ" onClick={() => handleReorderSelectedElements('front')} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-600"><ChevronsUp className="w-3.5 h-3.5" /></button>
                    <button type="button" title="ឡើង ១ ស្រទាប់" onClick={() => handleReorderSelectedElements('forward')} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-600"><ChevronUp className="w-3.5 h-3.5" /></button>
                    <button type="button" title="ចុះ ១ ស្រទាប់" onClick={() => handleReorderSelectedElements('backward')} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-600"><ChevronDown className="w-3.5 h-3.5" /></button>
                    <button type="button" title="ទម្លាក់ក្រោមគេ" onClick={() => handleReorderSelectedElements('back')} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-600"><ChevronsDown className="w-3.5 h-3.5" /></button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleCopySelectedElements}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 font-bold flex items-center gap-1 whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>ចម្លងទាំងអស់</span>
                </button>
                {clipboardState.copiedFormat && (
                  <button
                    type="button"
                    onClick={handleApplyCopiedFormat}
                    className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold flex items-center gap-1 whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>ដាក់ទម្រង់លើទាំង {selectedElementIds.length}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDeleteSelectedElements}
                  className="px-2.5 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 font-bold flex items-center gap-1 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>លុបទាំងអស់</span>
                </button>
              </div>
            </div>
          )}

          {selectedElement?.type === 'image' ? (
            <>
              <span className="hidden sm:inline text-xs font-bold text-indigo-700 dark:text-indigo-300">
                កែសម្រួលរូបភាព៖
              </span>

              <button
                type="button"
                data-testid="ribbon-open-image-editor-btn"
                onClick={() => setEditingImageElementId(selectedElement.id)}
                className="min-h-[34px] px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition whitespace-nowrap"
              >
                <Crop className="w-3.5 h-3.5" />
                <span>កាត់តម្រឹម & ស៊ុម</span>
              </button>

              {/* Rotate -90 / +90 */}
              <div className="flex items-center gap-0.5 bg-white dark:bg-slate-700 p-0.5 rounded-xl border border-slate-200 dark:border-slate-600">
                <button
                  type="button"
                  aria-label="បង្វិលឆ្វេង 90 ដឺក្រេ"
                  title="បង្វិលឆ្វេង -90°"
                  onClick={() =>
                    handleBatchUpdateSelectedElements((el) =>
                      el.type === 'image'
                        ? { ...el, rotation: rotateImageAngle(el.rotation, -90) }
                        : el
                    )
                  }
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <span className="px-1.5 text-xs font-bold tabular-nums text-slate-700 dark:text-slate-200">
                  {clampImageRotation(selectedElement.rotation)}°
                </span>
                <button
                  type="button"
                  aria-label="បង្វិលស្តាំ 90 ដឺក្រេ"
                  title="បង្វិលស្តាំ +90°"
                  onClick={() =>
                    handleBatchUpdateSelectedElements((el) =>
                      el.type === 'image'
                        ? { ...el, rotation: rotateImageAngle(el.rotation, 90) }
                        : el
                    )
                  }
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Corner Radius Quick Control */}
              <label className="flex items-center gap-1.5 bg-white dark:bg-slate-700 px-2 py-1 rounded-xl border border-slate-200 dark:border-slate-600 text-[11px] font-bold">
                <span className="text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  គែមជ្រុង
                </span>
                <input
                  type="range"
                  aria-label="កំណត់គែមជ្រុងរូបភាព"
                  min={0}
                  max={100}
                  step={4}
                  value={Math.min(100, clampImageBorderRadius(selectedElement.borderRadius))}
                  onChange={(e) => {
                    const nextR = clampImageBorderRadius(parseInt(e.target.value, 10));
                    handleBatchUpdateSelectedElements((el) =>
                      el.type === 'image' ? { ...el, borderRadius: nextR } : el
                    );
                  }}
                  className="w-16 accent-indigo-600 cursor-pointer"
                />
                <span className="tabular-nums text-indigo-600 dark:text-indigo-300 w-8 text-right">
                  {clampImageBorderRadius(selectedElement.borderRadius)}px
                </span>
              </label>

              {/* Border Width + Style + Color */}
              <div className="flex items-center gap-1 bg-white dark:bg-slate-700 px-2 py-1 rounded-xl border border-slate-200 dark:border-slate-600">
                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  ស៊ុម
                </span>
                <select
                  aria-label="កម្រាស់ស៊ុមរូបភាព"
                  value={clampImageBorderWidth(selectedElement.borderWidth)}
                  onChange={(e) => {
                    const nextBw = clampImageBorderWidth(parseInt(e.target.value, 10));
                    handleBatchUpdateSelectedElements((el) =>
                      el.type === 'image' ? { ...el, borderWidth: nextBw } : el
                    );
                  }}
                  className="px-1.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold outline-none tabular-nums"
                >
                  <option value={0}>គ្មាន</option>
                  <option value={2}>2px</option>
                  <option value={4}>4px</option>
                  <option value={6}>6px</option>
                  <option value={8}>8px</option>
                  <option value={12}>12px</option>
                </select>
                <select
                  aria-label="ម៉ូតស៊ុមរូបភាព"
                  value={sanitizeImageBorderStyle(selectedElement.borderStyle)}
                  onChange={(e) => {
                    const nextStyle = e.target.value as ImageBorderStyle;
                    handleBatchUpdateSelectedElements((el) => {
                      if (el.type !== 'image') return el;
                      const curBw = clampImageBorderWidth(el.borderWidth);
                      return {
                        ...el,
                        borderStyle: nextStyle,
                        borderWidth:
                          curBw === 0
                            ? nextStyle === 'double'
                              ? 6
                              : 4
                            : nextStyle === 'double' && curBw < 4
                              ? 6
                              : curBw,
                      };
                    });
                  }}
                  className="px-1.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold outline-none"
                >
                  <option value="solid">ត្រង់</option>
                  <option value="dashed">ដាច់ៗ</option>
                  <option value="double">ពីរជាន់</option>
                </select>
                {IMAGE_BORDER_COLOR_PRESETS.slice(0, 4).map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`ពណ៌ស៊ុម ${c}`}
                    onClick={() => {
                      handleBatchUpdateSelectedElements((el) => {
                        if (el.type !== 'image') return el;
                        const curBw = clampImageBorderWidth(el.borderWidth);
                        return {
                          ...el,
                          borderColor: c,
                          borderWidth: curBw === 0 ? 4 : curBw,
                        };
                      });
                    }}
                    style={{ backgroundColor: c }}
                    className={`w-4 h-4 rounded-full border transition ${
                      (selectedElement.borderColor || '#0f172a') === c
                        ? 'ring-2 ring-indigo-500 border-white scale-110'
                        : 'border-slate-300'
                    }`}
                  />
                ))}
                <input
                  type="color"
                  aria-label="ពណ៌ស៊ុមរូបភាព"
                  value={selectedElement.borderColor || '#0f172a'}
                  onChange={(e) => {
                    const nextCol = e.target.value;
                    handleBatchUpdateSelectedElements((el) => {
                      if (el.type !== 'image') return el;
                      const curBw = clampImageBorderWidth(el.borderWidth);
                      return {
                        ...el,
                        borderColor: nextCol,
                        borderWidth: curBw === 0 ? 4 : curBw,
                      };
                    });
                  }}
                  className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                />
              </div>

              <button
                type="button"
                onClick={handleCopySelectedElements}
                className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-xs font-bold flex items-center gap-1 whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>ចម្លង</span>
              </button>

              <button
                type="button"
                onClick={handleCopyFormat}
                className="px-2.5 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 text-xs font-bold flex items-center gap-1 whitespace-nowrap"
              >
                <Paintbrush className="w-3.5 h-3.5" />
                <span>ចម្លងទម្រង់</span>
              </button>

              <button
                type="button"
                onClick={() => handleDeleteSelectedElements()}
                className="px-2.5 py-1.5 rounded-xl bg-rose-100 hover:bg-rose-200 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-1 ml-auto whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>លុប</span>
              </button>

              {(tool === 'text' || tool === 'select') && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedElementIds([]);
                    setTool('pen');
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1 whitespace-nowrap"
                >
                  <Pen className="w-3.5 h-3.5" />
                  <span>ត្រឡប់ទៅគូសប៊ិក</span>
                </button>
              )}
            </>
          ) : (
            <>
          <span className="hidden sm:inline text-xs font-bold text-indigo-700 dark:text-indigo-300">
            {isWordMode
              ? 'សរសេរលើក្រដាសដូច Word៖'
              : 'កំណែទម្រង់អក្សរ & ធាតុ៖'}
          </span>

          <select
            aria-label="ពុម្ពអក្សរ"
            value={activeFontId}
            onChange={(e) => {
              const nextFont = e.target.value as KhmerFontId;
              setTextFont(nextFont);
              if (selectedElementIds.length > 0) {
                handleBatchUpdateSelectedElements((el) =>
                  el.type === 'textbox' || el.type === 'table'
                    ? { ...el, fontFamily: nextFont }
                    : el
                );
              } else if (isWordMode) {
                wordEditorRef.current?.applyInlineStyle(
                  { fontFamily: nextFont },
                  { focusEditor: false }
                );
              }
            }}
            style={{ fontFamily: getKhmerFontCss(activeFontId) }}
            className="px-2 sm:px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-xs font-semibold outline-none"
          >
            {KHMER_FONT_OPTIONS.map((f) => (
              <option key={f.id} value={f.id} style={{ fontFamily: f.cssFamily }}>
                {f.label}
              </option>
            ))}
          </select>

          {/* Customizable Free Font Size (8px - 160px) */}
          <div className="flex items-center gap-0.5 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-xl p-0.5">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              aria-label="បង្រួមទំហំអក្សរ"
              title="បង្រួមទំហំអក្សរ (-2px)"
              onClick={() => {
                applyFontSizeToSelectionOrDefault(
                  activeFontSize - (activeFontSize > 36 ? 4 : 2),
                  true
                );
              }}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <input
              type="number"
              aria-label="ទំហំអក្សរ (px)"
              title="វាយទំហំអក្សរតាមចិត្ត (8 - 160px)"
              list="pen-font-size-presets"
              min={MIN_FONT_SIZE}
              max={MAX_FONT_SIZE}
              value={fontSizeInput}
              onChange={(e) => {
                const raw = e.target.value;
                setFontSizeInput(raw);
                const parsed = parseInt(raw, 10);
                if (Number.isFinite(parsed) && parsed >= MIN_FONT_SIZE && parsed <= MAX_FONT_SIZE) {
                  applyFontSizeToSelectionOrDefault(parsed, false);
                }
              }}
              onBlur={() => {
                const parsed = parseInt(fontSizeInput, 10);
                applyFontSizeToSelectionOrDefault(
                  Number.isFinite(parsed) ? parsed : activeFontSize,
                  false
                );
              }}
              className="w-12 text-center bg-transparent text-xs font-bold tabular-nums outline-none"
            />
            <span className="text-[11px] font-semibold text-slate-400 pr-1">px</span>
            <datalist id="pen-font-size-presets">
              {FONT_SIZE_PRESETS.map((sz) => (
                <option key={sz} value={sz} />
              ))}
            </datalist>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              aria-label="ពង្រីកទំហំអក្សរ"
              title="ពង្រីកទំហំអក្សរ (+2px)"
              onClick={() => {
                applyFontSizeToSelectionOrDefault(
                  activeFontSize + (activeFontSize >= 36 ? 4 : 2),
                  true
                );
              }}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Inline Bold / Italic / Underline (Word Mode + TextBox) */}
          {(isWordMode || selectedElement?.type === 'textbox') && (
            <div className="flex items-center gap-1 bg-white dark:bg-slate-700 p-0.5 rounded-xl border border-slate-200 dark:border-slate-600">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                aria-label="អក្សរដិត (Bold)"
                aria-pressed={
                  selectedElement?.type === 'textbox'
                    ? selectedElement.bold
                    : wordSelection.bold
                }
                onClick={() => {
                  if (selectedElement?.type === 'textbox') {
                    const nextB = !selectedElement.bold;
                    handleBatchUpdateSelectedElements((el) =>
                      el.type === 'textbox' ? { ...el, bold: nextB } : el
                    );
                  } else {
                    wordEditorRef.current?.applyInlineStyle({ bold: !wordSelection.bold });
                  }
                }}
                className={`p-1.5 rounded-lg ${
                  (
                    selectedElement?.type === 'textbox'
                      ? selectedElement.bold
                      : wordSelection.bold
                  )
                    ? 'bg-indigo-600 text-white'
                    : ''
                }`}
              >
                <Bold className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                aria-label="អក្សរទ្រេត (Italic)"
                aria-pressed={
                  selectedElement?.type === 'textbox'
                    ? selectedElement.italic
                    : wordSelection.italic
                }
                onClick={() => {
                  if (selectedElement?.type === 'textbox') {
                    const nextI = !selectedElement.italic;
                    handleBatchUpdateSelectedElements((el) =>
                      el.type === 'textbox' ? { ...el, italic: nextI } : el
                    );
                  } else {
                    wordEditorRef.current?.applyInlineStyle({
                      italic: !wordSelection.italic,
                    });
                  }
                }}
                className={`p-1.5 rounded-lg ${
                  (
                    selectedElement?.type === 'textbox'
                      ? selectedElement.italic
                      : wordSelection.italic
                  )
                    ? 'bg-indigo-600 text-white'
                    : ''
                }`}
              >
                <Italic className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                aria-label="គូសបន្ទាត់ពីក្រោម (Underline)"
                aria-pressed={
                  selectedElement?.type === 'textbox'
                    ? selectedElement.underline
                    : wordSelection.underline
                }
                onClick={() => {
                  if (selectedElement?.type === 'textbox') {
                    const nextU = !selectedElement.underline;
                    handleBatchUpdateSelectedElements((el) =>
                      el.type === 'textbox' ? { ...el, underline: nextU } : el
                    );
                  } else {
                    wordEditorRef.current?.applyInlineStyle({
                      underline: !wordSelection.underline,
                    });
                  }
                }}
                className={`p-1.5 rounded-lg ${
                  (
                    selectedElement?.type === 'textbox'
                      ? selectedElement.underline
                      : wordSelection.underline
                  )
                    ? 'bg-indigo-600 text-white'
                    : ''
                }`}
              >
                <Underline className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Alignment (Left / Center / Right / Justify) */}
          {(isWordMode || selectedElement?.type === 'textbox') && (
            <div className="flex items-center gap-0.5 bg-white dark:bg-slate-700 p-0.5 rounded-xl border border-slate-200 dark:border-slate-600">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                aria-label="តម្រឹមឆ្វេង"
                aria-pressed={
                  (selectedElement?.type === 'textbox'
                    ? selectedElement.align
                    : wordSelection.align) === 'left'
                }
                onClick={() => {
                  if (selectedElement?.type === 'textbox') {
                    handleBatchUpdateSelectedElements((el) =>
                      el.type === 'textbox' ? { ...el, align: 'left' } : el
                    );
                  } else {
                    wordEditorRef.current?.applyBlockFormat({ align: 'left' });
                  }
                }}
                className={`p-1.5 rounded-lg ${
                  (selectedElement?.type === 'textbox'
                    ? selectedElement.align
                    : wordSelection.align) === 'left'
                    ? 'bg-indigo-600 text-white'
                    : ''
                }`}
              >
                <AlignLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                aria-label="តម្រឹមកណ្តាល"
                aria-pressed={
                  (selectedElement?.type === 'textbox'
                    ? selectedElement.align
                    : wordSelection.align) === 'center'
                }
                onClick={() => {
                  if (selectedElement?.type === 'textbox') {
                    handleBatchUpdateSelectedElements((el) =>
                      el.type === 'textbox' ? { ...el, align: 'center' } : el
                    );
                  } else {
                    wordEditorRef.current?.applyBlockFormat({ align: 'center' });
                  }
                }}
                className={`p-1.5 rounded-lg ${
                  (selectedElement?.type === 'textbox'
                    ? selectedElement.align
                    : wordSelection.align) === 'center'
                    ? 'bg-indigo-600 text-white'
                    : ''
                }`}
              >
                <AlignCenter className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                aria-label="តម្រឹមស្តាំ"
                aria-pressed={
                  (selectedElement?.type === 'textbox'
                    ? selectedElement.align
                    : wordSelection.align) === 'right'
                }
                onClick={() => {
                  if (selectedElement?.type === 'textbox') {
                    handleBatchUpdateSelectedElements((el) =>
                      el.type === 'textbox' ? { ...el, align: 'right' } : el
                    );
                  } else {
                    wordEditorRef.current?.applyBlockFormat({ align: 'right' });
                  }
                }}
                className={`p-1.5 rounded-lg ${
                  (selectedElement?.type === 'textbox'
                    ? selectedElement.align
                    : wordSelection.align) === 'right'
                    ? 'bg-indigo-600 text-white'
                    : ''
                }`}
              >
                <AlignRight className="w-3.5 h-3.5" />
              </button>
              {isWordMode && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  aria-label="តម្រឹមសងខាង (Justify)"
                  aria-pressed={wordSelection.align === 'justify'}
                  onClick={() =>
                    wordEditorRef.current?.applyBlockFormat({ align: 'justify' })
                  }
                  className={`p-1.5 rounded-lg ${
                    wordSelection.align === 'justify' ? 'bg-indigo-600 text-white' : ''
                  }`}
                >
                  <AlignJustify className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Word-Only Lists, Indent & Line Spacing */}
          {isWordMode && (
            <>
              <div className="flex items-center gap-0.5 bg-white dark:bg-slate-700 p-0.5 rounded-xl border border-slate-200 dark:border-slate-600">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  aria-label="បញ្ជីចំណុច (Bullet List)"
                  aria-pressed={wordSelection.listType === 'bullet'}
                  onClick={() =>
                    wordEditorRef.current?.applyBlockFormat({ listType: 'bullet' })
                  }
                  className={`p-1.5 rounded-lg ${
                    wordSelection.listType === 'bullet' ? 'bg-indigo-600 text-white' : ''
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  aria-label="បញ្ជីលេខរៀង (Numbered List)"
                  aria-pressed={wordSelection.listType === 'number'}
                  onClick={() =>
                    wordEditorRef.current?.applyBlockFormat({ listType: 'number' })
                  }
                  className={`p-1.5 rounded-lg ${
                    wordSelection.listType === 'number' ? 'bg-indigo-600 text-white' : ''
                  }`}
                >
                  <ListOrdered className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  aria-label="បន្ថយចូលបន្ទាត់ (Outdent)"
                  onClick={() =>
                    wordEditorRef.current?.applyBlockFormat({ indentDelta: -1 })
                  }
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-600"
                >
                  <IndentDecrease className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  aria-label="ចូលបន្ទាត់បន្ថែម (Indent)"
                  onClick={() =>
                    wordEditorRef.current?.applyBlockFormat({ indentDelta: 1 })
                  }
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-600"
                >
                  <IndentIncrease className="w-3.5 h-3.5" />
                </button>
              </div>

              <select
                aria-label="គម្លាតបន្ទាត់ (Line Spacing)"
                value={String(wordSelection.lineHeight)}
                onChange={(e) => {
                  const lh = parseFloat(e.target.value);
                  if (Number.isFinite(lh)) {
                    wordEditorRef.current?.applyBlockFormat({ lineHeight: lh });
                  }
                }}
                className="px-2 py-1.5 rounded-xl bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-xs font-semibold outline-none tabular-nums"
              >
                <option value="1.15">គម្លាត 1.15</option>
                <option value="1.35">គម្លាត 1.35</option>
                <option value="1.5">គម្លាត 1.5</option>
                <option value="2">គម្លាត 2.0</option>
              </select>
            </>
          )}

          {selectedElement?.type === 'textbox' && (
            <button
              type="button"
              onClick={() => {
                const nextBoxed = !selectedElement.boxed;
                handleBatchUpdateSelectedElements((el) =>
                  el.type === 'textbox' ? { ...el, boxed: nextBoxed } : el
                );
              }}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition whitespace-nowrap ${
                selectedElement.boxed
                  ? 'bg-white dark:bg-slate-700 border-indigo-400 text-indigo-700 dark:text-indigo-200'
                  : 'bg-slate-100 dark:bg-slate-700 border-transparent text-slate-600 dark:text-slate-300'
              }`}
            >
              {selectedElement.boxed ? 'ផ្ទៃប្រអប់៖ បើក' : 'ផ្ទៃប្រអប់៖ ថ្លា'}
            </button>
          )}

          {(isWordMode ||
            (selectedElement &&
              (selectedElement.type === 'textbox' || selectedElement.type === 'table'))) && (
            <input
              type="color"
              aria-label="ពណ៌អក្សរ"
              value={activeTextColor}
              onChange={(e) => {
                const nextColor = e.target.value;
                setPenColor(nextColor);
                if (selectedElementIds.length > 0) {
                  handleBatchUpdateSelectedElements((el) =>
                    el.type === 'textbox' || el.type === 'table'
                      ? { ...el, color: nextColor }
                      : el
                  );
                } else if (isWordMode) {
                  wordEditorRef.current?.applyInlineStyle(
                    { color: nextColor },
                    { focusEditor: false }
                  );
                }
              }}
              className="w-7 h-7 rounded-lg cursor-pointer bg-transparent border-0"
            />
          )}

          {selectedElement?.type === 'table' && (
            <button
              type="button"
              onClick={() => {
                const nextHr = !selectedElement.headerRow;
                handleBatchUpdateSelectedElements((el) =>
                  el.type === 'table' ? { ...el, headerRow: nextHr } : el
                );
              }}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition whitespace-nowrap ${
                selectedElement.headerRow
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600'
              }`}
            >
              ក្បាលតារាង
            </button>
          )}

          {/* Quick Copy / Copy Format / Apply Format inside Ribbon */}
          {selectedElementIds.length > 0 && (
            <button
              type="button"
              onClick={handleCopySelectedElements}
              className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-xs font-bold flex items-center gap-1 whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>ចម្លង</span>
            </button>
          )}

          {(isWordMode || selectedElement) && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleCopyFormat}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 whitespace-nowrap transition ${
                formatPainterActive
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200'
              }`}
            >
              <Paintbrush className="w-3.5 h-3.5" />
              <span>ចម្លងទម្រង់</span>
            </button>
          )}

          {clipboardState.copiedFormat && formatHasTextStyling(clipboardState.copiedFormat) && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleApplyCopiedFormat}
              className="px-2.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>ដាក់ទម្រង់</span>
            </button>
          )}

          {selectedElement && (
            <button
              type="button"
              onClick={() => handleDeleteSelectedElements()}
              className="px-2.5 py-1.5 rounded-xl bg-rose-100 hover:bg-rose-200 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-1 ml-auto whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>លុប</span>
            </button>
          )}

          {isWordMode && wordBlocksHaveContent(currentSheetWordBlocks) && (
            <button
              type="button"
              onClick={() =>
                handleChangeCurrentWordBlocks([
                  createEmptyWordBlock({
                    fontFamily: textFont,
                    fontSize: textSize,
                    color: penColor,
                  }),
                ])
              }
              className="px-2.5 py-1.5 rounded-xl bg-rose-100 hover:bg-rose-200 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-1 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>សម្អាត Word</span>
            </button>
          )}

          {isWordMode && (
            <div
              data-testid="word-page-clipboard-group"
              className="flex items-center gap-1 pl-1 border-l border-indigo-200 dark:border-indigo-700"
            >
              <button
                type="button"
                data-testid="word-page-copy-btn"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleCopyPage()}
                title="ចម្លងទំព័រ Word ទាំងមូល"
                aria-label="ចម្លងទំព័រ Word"
                className="px-2 py-1.5 rounded-xl bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-600 text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <Copy className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">ចម្លងទំព័រ</span>
              </button>
              <button
                type="button"
                data-testid="word-page-duplicate-btn"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleDuplicatePage()}
                disabled={pageLocked}
                title="ស្ទួនទំព័រ Word បច្ចុប្បន្ន"
                aria-label="ស្ទួនទំព័រ Word"
                className="px-2 py-1.5 rounded-xl bg-indigo-100 hover:bg-indigo-200 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-200 text-xs font-bold flex items-center gap-1 disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <CopyPlus className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">ស្ទួនទំព័រ</span>
              </button>
              <button
                type="button"
                data-testid="word-page-cut-btn"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleCutPage()}
                disabled={pageLocked}
                title="កាត់ទំព័រ Word"
                aria-label="កាត់ទំព័រ Word"
                className="px-2 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 text-xs font-bold flex items-center gap-1 disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Scissors className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">កាត់ទំព័រ</span>
              </button>
              <button
                type="button"
                data-testid="word-page-paste-btn"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handlePastePage()}
                disabled={!copiedPage || pageLocked}
                title="បិទភ្ជាប់ទំព័រ Word"
                aria-label="បិទភ្ជាប់ទំព័រ Word"
                className={`px-2 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 disabled:opacity-40 whitespace-nowrap shrink-0 ${
                  copiedPage
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-400'
                }`}
              >
                <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">បិទភ្ជាប់ទំព័រ</span>
              </button>
            </div>
          )}

          {(tool === 'text' || tool === 'select') && (
            <button
              type="button"
              onClick={() => {
                setSelectedElementIds([]);
                setTool('pen');
              }}
              className="px-2.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1 ml-auto whitespace-nowrap"
            >
              <Pen className="w-3.5 h-3.5" />
              <span>ត្រឡប់ទៅគូសប៊ិក</span>
            </button>
          )}
            </>
          )}
        </div>
      )}

      {/* Zoomable GPU-Safe Paper Viewport with Word Layer + Interactive Elements + Geometry Rulers */}
      <div
        ref={wrapperRef}
        id="canvas-wrapper"
        onPointerDownCapture={handleWrapperPointerDownCapture}
        onPointerMove={handleWrapperPointerMove}
        onPointerUp={handleWrapperPointerUpOrCancel}
        onPointerCancel={handleWrapperPointerUpOrCancel}
        onDoubleClick={(e) => {
          if (!easyTouchPointerModeRef.current) return;
          const wrapper = wrapperRef.current;
          const curPos = easyTouchPointerPosRef.current;
          if (!wrapper || !curPos) return;
          const wRect = wrapper.getBoundingClientRect();
          const relX = Math.max(0, Math.min(wRect.width, e.clientX - wRect.left));
          const relY = Math.max(0, Math.min(wRect.height, e.clientY - wRect.top));
          if (
            isPointInsideEasyTouchPointerLogo(
              relX,
              relY,
              curPos.x,
              curPos.y,
              easyTouchLogoSize,
              easyTouchLogoId,
              easyTouchNoRing,
              undefined,
              Boolean(curPos.touchAnchor)
            )
          ) {
            exitEasyTouchPointerMode();
          }
        }}
        onPointerLeave={(e) => {
          if (easyTouchPointerModeRef.current && e.pointerType === 'mouse') {
            setEasyTouchPointerPos((prev) => {
              const next = prev ? { ...prev, pressing: false } : prev;
              easyTouchPointerPosRef.current = next;
              return next;
            });
          }
        }}
        style={{
          touchAction: 'none',
          cursor: easyTouchPointerMode ? 'none' : undefined,
        }}
        className={`relative rounded-2xl border-2 overflow-hidden shadow-inner bg-slate-200/80 dark:bg-slate-900/90 transition-colors ${
          isFullViewport
            ? pageLocked
              ? 'flex-1 min-h-0 w-full border-amber-400 dark:border-amber-500 ring-2 ring-amber-400/40'
              : 'flex-1 min-h-0 w-full border-slate-200 dark:border-slate-700'
            : toolbarHidden
              ? 'w-full h-[calc(100dvh-210px)] min-h-[520px] sm:h-[680px] border-slate-200 dark:border-slate-700'
              : 'w-full h-[500px] sm:h-[600px] border-slate-200 dark:border-slate-700'
        }`}
      >

        {(() => {
          const activePaperBgCss = resolvePaperBackgroundCss(paperBackground);
          const activePaperBgDark = isPaperBackgroundDark(paperBackground);
          return (
            <div
              ref={surfaceRef}
              id="paper-surface"
              data-paper-size={paperSize}
              style={{
                width: paperSize === 'screen' ? '100%' : `${paperLogicalSize.width}px`,
                height: paperSize === 'screen' ? '100%' : `${paperLogicalSize.height}px`,
                transform: `translate3d(${paperPan.x}px, ${paperPan.y}px, 0) scale(${
                  paperBaseScale * paperZoom
                })`,
                transformOrigin: '0 0',
                ...(activePaperBgCss
                  ? {
                      background: activePaperBgCss,
                      color: activePaperBgDark ? '#f8fafc' : '#0f172a',
                    }
                  : {}),
              }}
              className={`relative shadow-md ${easyTouchPointerMode ? 'pointer-events-none' : ''} ${
                activePaperBgCss
                  ? activePaperBgDark
                    ? 'paper-bg-dark'
                    : ''
                  : paperStyle
              }`}
            >
              {activePaperBgCss && (
                <div
                  aria-hidden="true"
                  data-testid="paper-pattern-overlay"
                  className={`pointer-events-none absolute inset-0 z-0 ${paperStyle} paper-pattern-transparent`}
                />
              )}
              <canvas
                ref={canvasRef}
                id="drawing-canvas"
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                onPointerCancel={handleCanvasPointerUp}
                onLostPointerCapture={handleCanvasPointerUp}
                style={{ touchAction: 'none' }}
                className={`drawing-surface relative z-20 w-full h-full block ${
                  tool === 'lasso' ? 'cursor-crosshair' : ''
                } ${
                  activePaperBgDark
                    ? 'mix-blend-normal'
                    : 'mix-blend-multiply dark:mix-blend-normal'
                }`}
              />

              {/* Freehand Lasso Loop Preview & Active Selection Bounding Box */}
              {(lassoPreviewPts || lassoSelection) && (
                <svg
                  data-testid="lasso-overlay-svg"
                  aria-hidden="true"
                  width={paperLogicalSize.width}
                  height={paperLogicalSize.height}
                  viewBox={`0 0 ${paperLogicalSize.width} ${paperLogicalSize.height}`}
                  className="pointer-events-none absolute inset-0 z-30"
                >
                  {lassoPreviewPts && lassoPreviewPts.length >= 2 && (
                    <polygon
                      points={lassoPreviewPts.map((p) => `${p.x},${p.y}`).join(' ')}
                      fill="rgba(147, 51, 234, 0.12)"
                      stroke="#7c3aed"
                      strokeWidth="2"
                      strokeDasharray="6 4"
                      strokeLinejoin="round"
                    />
                  )}
                  {lassoSelection && (
                    <>
                      <rect
                        data-testid="lasso-selection-box"
                        x={lassoSelection.bounds.minX}
                        y={lassoSelection.bounds.minY}
                        width={Math.max(4, lassoSelection.bounds.maxX - lassoSelection.bounds.minX)}
                        height={Math.max(4, lassoSelection.bounds.maxY - lassoSelection.bounds.minY)}
                        rx="8"
                        fill="rgba(124, 58, 237, 0.08)"
                        stroke="#7c3aed"
                        strokeWidth="2"
                        strokeDasharray="6 4"
                      />
                      <rect
                        data-testid="lasso-resize-handle"
                        x={lassoSelection.bounds.maxX - 7}
                        y={lassoSelection.bounds.maxY - 7}
                        width="14"
                        height="14"
                        rx="4"
                        fill="#7c3aed"
                        stroke="#ffffff"
                        strokeWidth="2"
                      />
                    </>
                  )}
                </svg>
              )}

          <PaperWordEditor
            ref={wordEditorRef}
            sheetKey={activeSheetKey}
            blocks={currentSheetWordBlocks}
            paperStyle={paperStyle}
            paperWidth={paperLogicalSize.width}
            active={tool === 'text'}
            defaults={{ fontFamily: textFont, fontSize: textSize, color: penColor }}
            formatPainterActive={formatPainterActive && !selectedElement}
            onPainterApply={() => {
              if (!clipboardState.copiedFormat) return;
              const ok = wordEditorRef.current?.applyCopiedFormat(
                clipboardState.copiedFormat
              );
              if (ok) {
                setFormatPainterActive(false);
                onNotify('បានដាក់ទម្រង់អក្សរលើ Word!', 'success');
              } else {
                onNotify('ទម្រង់រូបភាពមិនអាចដាក់លើអត្ថបទ Word បានទេ', 'warning');
              }
            }}
            onChangeBlocks={handleChangeCurrentWordBlocks}
            onSelectionStateChange={setWordSelection}
            onEditorFocus={() => setSelectedElementIds([])}
          />

          <PaperElementsOverlay
            elements={currentSheetElements}
            interactive={tool === 'select' || tool === 'text'}
            addTextOnClick={false}
            passthroughBackground={tool === 'text'}
            selectedIds={selectedElementIds}
            multiSelectMode={multiSelectMode}
            formatPainterActive={formatPainterActive}
            paperZoom={paperBaseScale * paperZoom}
            onSelectIds={setSelectedElementIds}
            onTapElementWithFormatPainter={handleTapElementWithFormatPainter}
            onAddTextBoxAt={handleAddTextBoxAt}
            onChangeElement={handleChangeElement}
            onChangeElements={handleReplaceSheetElements}
            onDeleteElement={handleDeleteElement}
            onDeleteSelected={handleDeleteSelectedElements}
            onCopySelected={handleCopySelectedElements}
            onCopyFormatSelected={handleCopyFormat}
            onEditImage={(id) => setEditingImageElementId(id)}
          />

          <GeometryRulersOverlay
            overlays={overlays}
            overlayOrder={overlayOrder}
            activeSnapPoint={null}
            activeSnapOverlay={activeSnapOverlay}
            interactiveBody={tool !== 'text'}
            controlsHidden={rulerControlsHidden}
            onHideControls={() => setRulerControlsHidden(true)}
            onStartDrag={startOverlayDrag}
            onMoveDrag={moveOverlayDrag}
            onEndDrag={endOverlayDrag}
            onStartResizeLength={startOverlayResizeLength}
            onMoveResizeLength={moveOverlayResizeLength}
            onEndResizeLength={endOverlayResizeLength}
            onAdjustLengthCm={adjustOverlayLengthCm}
            onRotate={rotateOverlay}
            onResetTransform={resetOverlayTransform}
            onClose={toggleOverlay}
          />

          {/* High-frequency snap indicator dot */}
          <div
            ref={snapDotRef}
            data-testid="ruler-snap-indicator"
            style={{ opacity: 0 }}
            className="pointer-events-none absolute z-30 w-2.5 h-2.5 rounded-full bg-blue-600 ring-4 ring-blue-400/40"
          />
            </div>
          );
        })()}

        {(lassoSelection || showLayersPanel) && (
          <div className="pointer-events-none absolute inset-x-0 top-3 z-40 flex flex-col items-center gap-2 px-2">
        {lassoSelection && (() => {
          const selOps = pageInkOpsRef.current[lassoSelection.questionId]?.[lassoSelection.pageIndex] || [];
          const selEls = pageElements[makePageElementsKey(lassoSelection.questionId, lassoSelection.pageIndex)] || [];
          const totalSelected = lassoSelection.opIndices.length + lassoSelection.elementIds.length;
          const anyGrouped = hasGroupedItemInSelection(
            selOps,
            lassoSelection.opIndices,
            selEls,
            lassoSelection.elementIds
          );
          return (
            <div className="w-full flex justify-center">
              <div
                data-testid="lasso-action-bar"
                onPointerDown={(e) => e.stopPropagation()}
                className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 px-3 py-2 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-purple-200 dark:border-purple-800 shadow-xl text-xs font-bold"
              >
                <span className="inline-flex items-center gap-1 text-purple-700 dark:text-purple-300 px-1 whitespace-nowrap">
                  <Lasso className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    បានជ្រើស {totalSelected} ធាតុ (អូស/ពង្រីក)
                  </span>
                </span>
                {totalSelected >= 2 && (
                  <button
                    type="button"
                    data-testid="lasso-group-btn"
                    onClick={handleGroupLassoSelection}
                    className="min-h-[34px] px-2.5 py-1 rounded-xl bg-purple-600 hover:bg-purple-700 text-white inline-flex items-center gap-1 transition whitespace-nowrap"
                  >
                    <Group className="w-3.5 h-3.5 shrink-0" />
                    <span>ចាប់ក្រុម</span>
                  </button>
                )}
                {anyGrouped && (
                  <button
                    type="button"
                    data-testid="lasso-ungroup-btn"
                    onClick={handleUngroupLassoSelection}
                    className="min-h-[34px] px-2.5 py-1 rounded-xl bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/60 dark:hover:bg-purple-900/60 text-purple-700 dark:text-purple-200 inline-flex items-center gap-1 transition whitespace-nowrap"
                  >
                    <Ungroup className="w-3.5 h-3.5 shrink-0" />
                    <span>បំបែកក្រុម</span>
                  </button>
                )}
                <button
                  type="button"
                  data-testid="lasso-use-layers-toggle"
                  onClick={handleToggleUseLayersOnSelect}
                  aria-pressed={useLayersOnSelect}
                  title={useLayersOnSelect ? 'បិទការប្រើស្រទាប់ពេលជ្រើសរើស' : 'បើកការប្រើស្រទាប់ពេលជ្រើសរើស'}
                  className={`min-h-[34px] px-2.5 py-1 rounded-xl inline-flex items-center gap-1 transition whitespace-nowrap ${
                    useLayersOnSelect
                      ? 'bg-purple-100 hover:bg-purple-200 dark:bg-purple-900/60 dark:hover:bg-purple-800/70 text-purple-800 dark:text-purple-200'
                      : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  <span>{useLayersOnSelect ? 'ស្រទាប់: បើក' : 'ស្រទាប់: បិទ'}</span>
                </button>
                {useLayersOnSelect && (
                  <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl">
                    <button
                      type="button"
                      data-testid="lasso-layer-front"
                      onClick={() => handleReorderLassoSelection('front')}
                      title="នាំមកលើគេ"
                      aria-label="នាំមកលើគេ"
                      className="min-h-[30px] px-1.5 py-1 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                    >
                      <ChevronsUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      data-testid="lasso-layer-forward"
                      onClick={() => handleReorderLassoSelection('forward')}
                      title="ឡើង ១ ស្រទាប់"
                      aria-label="ឡើង ១ ស្រទាប់"
                      className="min-h-[30px] px-1.5 py-1 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      data-testid="lasso-layer-backward"
                      onClick={() => handleReorderLassoSelection('backward')}
                      title="ចុះ ១ ស្រទាប់"
                      aria-label="ចុះ ១ ស្រទាប់"
                      className="min-h-[30px] px-1.5 py-1 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      data-testid="lasso-layer-back"
                      onClick={() => handleReorderLassoSelection('back')}
                      title="ទម្លាក់ក្រោមគេ"
                      aria-label="ទម្លាក់ក្រោមគេ"
                      className="min-h-[30px] px-1.5 py-1 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                    >
                      <ChevronsDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      data-testid="lasso-layers-panel-btn"
                      onClick={() => setShowLayersPanel((prev) => !prev)}
                      aria-pressed={showLayersPanel}
                      title={showLayersPanel ? 'បិទផ្ទាំងស្រទាប់' : 'បើកផ្ទាំងស្រទាប់'}
                      aria-label="បើកឬបិទផ្ទាំងស្រទាប់"
                      className={`min-h-[30px] px-1.5 py-1 rounded-lg transition ${
                        showLayersPanel
                          ? 'bg-purple-600 text-white'
                          : 'hover:bg-white dark:hover:bg-slate-700 text-purple-700 dark:text-purple-300'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  data-testid="lasso-duplicate-btn"
                  onClick={handleDuplicateLassoSelection}
                  className="min-h-[34px] px-2.5 py-1 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-200 inline-flex items-center gap-1 transition whitespace-nowrap"
                >
                  <CopyPlus className="w-3.5 h-3.5 shrink-0" />
                  <span>ចម្លង</span>
                </button>
                <button
                  type="button"
                  data-testid="lasso-delete-btn"
                  onClick={handleDeleteLassoSelection}
                  className="min-h-[34px] px-2.5 py-1 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-200 inline-flex items-center gap-1 transition whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>លុប</span>
                </button>
                <button
                  type="button"
                  data-testid="lasso-clear-btn"
                  onClick={clearLassoSelection}
                  className="min-h-[34px] px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 transition whitespace-nowrap"
                >
                  <span>បិទ</span>
                </button>
              </div>
            </div>
          );
        })()}

        {showLayersPanel && (() => {
          const activeQ = sessionQuestions?.[currentIndex];
          if (!activeQ) return null;
          const sheetKey = makePageElementsKey(activeQ.id, activePageIndex);
          const ops = pageInkOpsRef.current[activeQ.id]?.[activePageIndex] || [];
          const els = pageElements[sheetKey] || [];
          return (
            <div className="self-end pr-1">
              <LayersPanel
                ops={ops}
                elements={els}
                selectedOpIndices={lassoSelection?.opIndices || []}
                selectedElementIds={selectedElementIds}
                onSelectOp={handleLayerSelectOp}
                onSelectElement={handleLayerSelectElement}
                onReorderOp={handleLayerReorderOp}
                onReorderElement={handleLayerReorderElement}
                onDeleteOp={handleLayerDeleteOp}
                onDeleteElement={handleLayerDeleteElement}
                onClose={() => setShowLayersPanel(false)}
              />
            </div>
          );
        })()}
          </div>
        )}

        {smartShapeAssist && !lassoSelection && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 z-40 flex justify-center px-2">
            <SmartShapeAssistBar
              activeShapeType={smartShapeAssist.activeShapeType}
              candidates={smartShapeAssist.candidates}
              canRevert={true}
              onSelectShape={handleChangeLastSmartShape}
              onRevertToFreehand={handleRevertSmartShapeToFreehand}
              onDismiss={() => setSmartShapeAssist(null)}
            />
          </div>
        )}

        {easyTouchPointerMode && easyTouchPointerPos && (() => {
          const tipHotspot = getEasyTouchLogoHotspot(easyTouchLogoId, easyTouchNoRing);
          const anchorHotspot = easyTouchPointerPos.touchAnchor
            ? getEasyTouchTouchDragHotspot()
            : tipHotspot;
          const pointerAccent =
            tool === 'highlighter'
              ? highlighterColor
              : tool === 'pencil'
                ? pencilColor
                : tool === 'eraser'
                  ? '#f43f5e'
                  : penColor;
          const leftPx = Math.round(
            easyTouchPointerPos.x - easyTouchLogoSize * anchorHotspot.xRatio
          );
          const topPx = Math.round(
            easyTouchPointerPos.y - easyTouchLogoSize * anchorHotspot.yRatio
          );
          const tipX = leftPx + easyTouchLogoSize * tipHotspot.xRatio;
          const tipY = topPx + easyTouchLogoSize * tipHotspot.yRatio;
          const rippleBasePx = Math.round(Math.max(26, Math.min(40, easyTouchLogoSize * 0.52)));
          const hasCustomBorder =
            !easyTouchNoRing &&
            easyTouchBorderColor.toLowerCase() !== DEFAULT_EASY_TOUCH_BORDER_COLOR;
          return (
            <>
              <div
                data-testid="easy-touch-live-pointer"
                data-logo={easyTouchLogoId}
                data-logo-size={easyTouchLogoSize}
                data-logo-noring={easyTouchNoRing ? 'true' : 'false'}
                data-logo-bg={easyTouchBgColor}
                data-logo-border={easyTouchBorderColor}
                data-touch-anchor={easyTouchPointerPos.touchAnchor ? 'true' : 'false'}
                title="ចុចពីរដងដើម្បីត្រឡប់ទៅមុខងារសរសេរ"
                aria-hidden="true"
                style={{
                  width: `${easyTouchLogoSize}px`,
                  height: `${easyTouchLogoSize}px`,
                  transformOrigin: `${tipHotspot.xRatio * 100}% ${tipHotspot.yRatio * 100}%`,
                  transform: `translate3d(${leftPx}px, ${topPx}px, 0)${
                    easyTouchPointerPos.pressing ? ' scale(0.94)' : ''
                  }`,
                  ...(hasCustomBorder
                    ? { border: `2.5px solid ${easyTouchBorderColor}` }
                    : {}),
                }}
                className={`pointer-events-none absolute top-0 left-0 z-[42] flex items-center justify-center ${
                  easyTouchNoRing
                    ? 'bg-transparent'
                    : hasCustomBorder
                      ? 'rounded-full bg-slate-900/90 shadow-[0_8px_22px_rgba(15,23,42,0.38)]'
                      : 'rounded-full bg-slate-900/90 ring-2 ring-white/90 shadow-[0_8px_22px_rgba(15,23,42,0.38)]'
                }`}
              >
                {renderEasyTouchLogoSvg(
                  easyTouchLogoId,
                  pointerAccent,
                  palmRejection,
                  'w-8 h-8',
                  easyTouchNoRing,
                  Math.round(easyTouchLogoSize * (easyTouchNoRing ? 0.92 : 0.72)),
                  easyTouchBgColor,
                  easyTouchBorderColor
                )}
              </div>
              {easyTouchPointerPos.pressing && (
                <div
                  aria-hidden="true"
                  style={{
                    left: `${tipX}px`,
                    top: `${tipY}px`,
                    transform: 'translate(-50%, -50%)',
                  }}
                  className="pointer-events-none absolute z-[43] w-5 h-5 rounded-full border-2 border-red-500/85 bg-red-500/15"
                />
              )}
              {pointerRipples.map((r) => (
                <React.Fragment key={r.id}>
                  <span
                    aria-hidden="true"
                    data-testid="easy-touch-pointer-ripple"
                    style={{
                      left: `${r.x}px`,
                      top: `${r.y}px`,
                      width: `${rippleBasePx}px`,
                      height: `${rippleBasePx}px`,
                    }}
                    className="pointer-events-none absolute z-[43] rounded-full border-2 border-red-500 shadow-[0_0_8px_rgba(239,68,68,0.45)] pointer-ripple-ring"
                  />
                  <span
                    aria-hidden="true"
                    data-testid="easy-touch-pointer-ripple-outer"
                    style={{
                      left: `${r.x}px`,
                      top: `${r.y}px`,
                      width: `${rippleBasePx}px`,
                      height: `${rippleBasePx}px`,
                    }}
                    onAnimationEnd={() =>
                      setPointerRipples((prev) => prev.filter((item) => item.id !== r.id))
                    }
                    className="pointer-events-none absolute z-[43] rounded-full border border-red-500/75 pointer-ripple-ring-outer"
                  />
                </React.Fragment>
              ))}
            </>
          );
        })()}
      </div>

      {/* Footer Controls (Hidden during Full-Page Lock so canvas fills screen height) */}
      {!pageLocked && (activeWorkspaceMode === 'general' ? (
        <div
          data-testid="general-workspace-footer"
          className="bg-white dark:bg-slate-800 p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={pageLocked || activePageIndex === 0}
              onClick={() => switchPage(Math.max(0, activePageIndex - 1))}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold inline-flex items-center gap-1 transition whitespace-nowrap"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>ទំព័រមុន</span>
            </button>
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300 px-1.5 tabular-nums">
              ទំព័រ {activePageIndex + 1} / {totalPages}
            </span>
            <button
              type="button"
              disabled={pageLocked || activePageIndex >= totalPages - 1}
              onClick={() => switchPage(Math.min(totalPages - 1, activePageIndex + 1))}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold inline-flex items-center gap-1 transition whitespace-nowrap"
            >
              <span>ទំព័របន្ទាប់</span>
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={pageLocked}
              onClick={handleAddPage}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800 disabled:opacity-40 text-xs font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <FilePlus2 className="w-4 h-4" />
              <span>+ បន្ថែមទំព័រ</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 ml-auto">
            {total > 1 && (
              <>
                <button
                  type="button"
                  disabled={pageLocked || currentIndex === 0}
                  onClick={() => switchQuestion(stepQuestionIndex(currentIndex, total, -1))}
                  className="min-h-[42px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-40 text-xs font-bold inline-flex items-center gap-1 transition whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>ផ្នែកមុន</span>
                </button>
                <button
                  type="button"
                  disabled={pageLocked || currentIndex >= total - 1}
                  onClick={() => switchQuestion(stepQuestionIndex(currentIndex, total, 1))}
                  className="min-h-[42px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-40 text-xs font-bold inline-flex items-center gap-1 transition whitespace-nowrap"
                >
                  <span>ផ្នែកបន្ទាប់</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </>
            )}
            <button
              type="button"
              data-testid="general-exit-autosave-btn"
              onClick={handleExit}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition whitespace-nowrap"
            >
              <BookmarkCheck className="w-4 h-4" />
              <span>ចាកចេញ (រក្សាទុកស្វ័យប្រវត្តិ)</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              វាយតម្លៃខ្លួនឯង៖
            </span>
            <button
              type="button"
              onClick={() => {
                onPlaySound('correct');
                onRateQuestion(currentQ.id, true);
                onNotify('អស្ចារ្យ! បានកត់ត្រាថាធ្វើបានល្អ', 'success');
              }}
              className="px-4 py-2 rounded-xl bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5 transition"
            >
              <ThumbsUp className="w-4 h-4" />
              <span>ធ្វើបានលអ</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onPlaySound('wrong');
                onRateQuestion(currentQ.id, false);
                onNotify('បានកត់ត្រាទុកក្នុងបញ្ជីត្រូវហាត់បន្ថែម', 'warning');
              }}
              className="px-4 py-2 rounded-xl bg-rose-100 hover:bg-rose-200 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-1.5 transition"
            >
              <AlertTriangle className="w-4 h-4" />
              <span>ត្រូវហាត់បន្ថែម</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pageLocked || currentIndex === 0}
              onClick={() => switchQuestion(stepQuestionIndex(currentIndex, total, -1))}
              aria-label="ថយក្រោយទៅលំហាត់មុន"
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>ថយក្រោយ</span>
            </button>
            <button
              type="button"
              disabled={pageLocked}
              onClick={() => {
                if (currentIndex < total - 1) {
                  switchQuestion(stepQuestionIndex(currentIndex, total, 1));
                } else {
                  onNotify('អ្នកបានបញ្ចប់លំហាត់ទាំងអស់ហើយ!', 'success');
                }
              }}
              className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
            >
              <span>បន្ទាប់</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
        </div>
      ))}

      <PenExportModal
        open={showExportModal}
        workspaceMode={activeWorkspaceMode}
        allSheets={allSessionSheets}
        currentQuestionId={currentQ.id}
        currentPageIndex={activePageIndex}
        hasWordContent={anySheetHasWordContent}
        onClose={() => setShowExportModal(false)}
        onExport={handleExportSheets}
      />

      <PenSlideshowModal
        open={slideshowOpen}
        slides={slideshowSlides}
        initialIndex={slideshowStartIndex}
        slideFocusRequest={slideshowTargetIndex}
        loading={slideshowLoading}
        pageLocked={pageLocked}
        hasCopiedPage={Boolean(copiedPage)}
        clipboard={clipboardState}
        onClipboardChange={setClipboardState}
        onClose={() => setSlideshowOpen(false)}
        onSyncSlideInk={handleSyncSlideInk}
        onSyncSlideWordBlocks={handleSyncSlideWordBlocks}
        onSyncSlideElements={handleSyncSlideElements}
        onSyncQuestionText={handleSyncSlideQuestionText}
        onCopySlidePage={(qId, pIdx) => handleCopyPage(qId, pIdx, true)}
        onDuplicateSlidePage={(qId, pIdx) => handleDuplicatePage(qId, pIdx, true)}
        onCutSlidePage={(qId, pIdx) => handleCutPage(qId, pIdx, true)}
        onPasteSlidePage={(qId, afterIdx) => handlePastePage(qId, afterIdx, true)}
      />

      <EditQuestionModal
        question={activeWorkspaceMode === 'study' ? editingQuestion : null}
        allQuestions={questions}
        categories={categories}
        lockType={true}
        subtitle="ការកែសម្រួលសំណួរ និងអត្រាកំណែគំរូ នឹងរក្សាទុកភ្លាមៗដោយមិនបាត់បង់ការគូសវាសលើក្រដាសទេ"
        onClose={() => setEditingQuestion(null)}
        onSave={(updated) => {
          onEditQuestion?.(updated);
          setSessionQuestions((prev) =>
            prev ? updateQuestionInSessionList(prev, updated) : prev
          );
          setEditingQuestion(null);
        }}
        onNotify={onNotify}
      />

      <ImageEditorModal
        open={Boolean(editingImageElement)}
        element={editingImageElement}
        onClose={() => setEditingImageElementId(null)}
        onApply={(updatedImg) => {
          handleChangeElement(updatedImg);
          setSelectedElementId(updatedImg.id);
          onNotify('បានអនុវត្តការកែសម្រួលរូបភាព!', 'success');
        }}
      />

      <QuickDocSwitcherModal
        open={showDocSwitcherModal}
        workspaceMode={activeWorkspaceMode}
        library={generalLibrary}
        activeGeneralDocId={activeGeneralDocId}
        sessionQuestions={sessionQuestions}
        currentQuestionIndex={currentIndex}
        pageLocked={pageLocked}
        onClose={() => setShowDocSwitcherModal(false)}
        onSelectGeneralDoc={handleQuickSwitchGeneralDoc}
        onJumpToStudyQuestion={(idx) => {
          setShowDocSwitcherModal(false);
          switchQuestion(idx);
        }}
        onCreateNewGeneralDoc={handleQuickCreateNewGeneralDoc}
      />

      {(showEasyTouch || toolbarHidden) &&
        !slideshowOpen &&
        !showExportModal &&
        !showDocSwitcherModal &&
        !editingImageElement &&
        !editingQuestion && (
          <EasyTouchFloatingMenu
            workspaceMode={activeWorkspaceMode}
            tool={tool}
            penColor={penColor}
            pencilColor={pencilColor}
            highlighterColor={highlighterColor}
            penWidth={penWidth}
            palmRejection={palmRejection}
            smartShapeEnabled={smartShapeEnabled}
            toolbarHidden={toolbarHidden}
            pageLocked={pageLocked}
            zoomLocked={zoomLocked}
            paperZoom={paperZoom}
            minZoom={MIN_PAPER_ZOOM}
            maxZoom={MAX_PAPER_ZOOM}
            penColors={COLOR_PRESETS}
            pencilColors={PENCIL_COLOR_PRESETS}
            highlighterColors={HIGHLIGHTER_COLOR_PRESETS}
            multiSelectMode={multiSelectMode}
            selectedCount={selectedElementIds.length}
            selectedElementType={selectedElement ? selectedElement.type : null}
            copiedElementsCount={clipboardState.elements.length}
            hasCopiedFormat={Boolean(clipboardState.copiedFormat)}
            formatPainterActive={formatPainterActive}
            activeFontId={activeFontId}
            activeFontSize={activeFontSize}
            activeBold={
              selectedElement?.type === 'textbox'
                ? selectedElement.bold
                : wordSelection.bold
            }
            activeItalic={
              selectedElement?.type === 'textbox'
                ? selectedElement.italic
                : wordSelection.italic
            }
            activeUnderline={
              selectedElement?.type === 'textbox'
                ? selectedElement.underline
                : wordSelection.underline
            }
            activeAlign={
              selectedElement?.type === 'textbox'
                ? selectedElement.align
                : wordSelection.align
            }
            snapToRuler={snapToRuler}
            rulerControlsHidden={rulerControlsHidden}
            overlays={overlays}
            activePageIndex={activePageIndex}
            totalPages={totalPages}
            currentSectionIndex={currentIndex}
            totalSections={total}
            paperSize={paperSize}
            paperStyle={paperStyle}
            paperBackground={paperBackground}
            showSolution={showSolution}
            generalFolders={generalLibrary.folders}
            generalTargetFolderId={generalTargetFolderId}
            onSelectTool={(nextTool) => {
              setEasyTouchPointerMode(false);
              setEasyTouchPointerPos(null);
              if (nextTool !== 'select' && nextTool !== 'text') {
                setSelectedElementId(null);
              }
              setTool(nextTool);
            }}
            onActivateWord={() => {
              setEasyTouchPointerMode(false);
              setEasyTouchPointerPos(null);
              activateWordPaperMode();
            }}
            onSelectPenColor={setPenColor}
            onSelectPencilColor={setPencilColor}
            onSelectHighlighterColor={setHighlighterColor}
            onSelectPenWidth={handleChangeActiveToolSize}
            onTogglePalmRejection={handleTogglePalmRejection}
            onToggleSmartShape={handleToggleSmartShape}
            onUndo={handleUndo}
            onClearCanvas={() => clearCanvasSurface(true)}
            onAddTextBox={handleQuickAddTextBox}
            onInsertTable={handleInsertTable}
            onTriggerImageUpload={() => imageInputRef.current?.click()}
            onToggleMultiSelect={() => {
              const next = !multiSelectMode;
              setMultiSelectMode(next);
              if (next) setTool('select');
            }}
            onCopySelected={handleCopySelectedElements}
            onPasteElements={handlePasteCopiedElements}
            onCopyFormat={handleCopyFormat}
            onApplyCopiedFormat={handleApplyCopiedFormat}
            onDeleteSelected={handleDeleteSelectedElements}
            onEditSelectedImage={() => {
              if (selectedElement?.type === 'image') {
                setEditingImageElementId(selectedElement.id);
              }
            }}
            onChangeFontFamily={(nextFont) => {
              setTextFont(nextFont);
              if (selectedElementIds.length > 0) {
                handleBatchUpdateSelectedElements((el) =>
                  el.type === 'textbox' || el.type === 'table'
                    ? { ...el, fontFamily: nextFont }
                    : el
                );
              } else if (isWordMode) {
                wordEditorRef.current?.applyInlineStyle(
                  { fontFamily: nextFont },
                  { focusEditor: false }
                );
              }
            }}
            onChangeFontSize={(nextSize) => applyFontSizeToSelectionOrDefault(nextSize, false)}
            onToggleBold={() => {
              if (selectedElement?.type === 'textbox') {
                const nextB = !selectedElement.bold;
                handleBatchUpdateSelectedElements((el) =>
                  el.type === 'textbox' ? { ...el, bold: nextB } : el
                );
              } else {
                wordEditorRef.current?.applyInlineStyle({ bold: !wordSelection.bold });
              }
            }}
            onToggleItalic={() => {
              if (selectedElement?.type === 'textbox') {
                const nextI = !selectedElement.italic;
                handleBatchUpdateSelectedElements((el) =>
                  el.type === 'textbox' ? { ...el, italic: nextI } : el
                );
              } else {
                wordEditorRef.current?.applyInlineStyle({ italic: !wordSelection.italic });
              }
            }}
            onToggleUnderline={() => {
              if (selectedElement?.type === 'textbox') {
                const nextU = !selectedElement.underline;
                handleBatchUpdateSelectedElements((el) =>
                  el.type === 'textbox' ? { ...el, underline: nextU } : el
                );
              } else {
                wordEditorRef.current?.applyInlineStyle({
                  underline: !wordSelection.underline,
                });
              }
            }}
            onChangeAlign={(nextAlign) => {
              if (selectedElement?.type === 'textbox') {
                handleBatchUpdateSelectedElements((el) =>
                  el.type === 'textbox' ? { ...el, align: nextAlign } : el
                );
              } else {
                wordEditorRef.current?.applyBlockFormat({ align: nextAlign });
              }
            }}
            onToggleSnapToRuler={() => setSnapToRuler((prev) => !prev)}
            onToggleRulerControls={() => setRulerControlsHidden((prev) => !prev)}
            onToggleOverlay={toggleOverlay}
            onAdjustZoom={handleAdjustPaperZoom}
            onResetZoom={handleResetPaperZoom}
            onFitPaperPage={handleFitPaperPage}
            onToggleZoomLock={handleToggleZoomLock}
            onSwitchPage={switchPage}
            onAddPage={handleAddPage}
            onDeleteCurrentPage={handleDeleteCurrentPage}
            hasCopiedPage={Boolean(copiedPage)}
            onCopyPage={() => handleCopyPage()}
            onDuplicatePage={() => handleDuplicatePage()}
            onCutPage={() => handleCutPage()}
            onPastePage={() => handlePastePage()}
            onSwitchSection={(delta) =>
              switchQuestion(stepQuestionIndex(currentIndex, total, delta))
            }
            onAddGeneralSection={handleAddGeneralSection}
            onChangePaperSize={handleChangePaperSize}
            onChangePaperStyle={setPaperStyle}
            onChangePaperBackground={setPaperBackground}
            onChangeGeneralFolder={setGeneralTargetFolderId}
            onSaveToFolder={() => handleSaveCurrentGeneralDocToFolder(false)}
            onOpenDocSwitcher={handleOpenDocSwitcher}
            onToggleSolution={() => setShowSolution((prev) => !prev)}
            onOpenSlideshow={handleOpenSlideshow}
            onOpenExport={handleOpenExportModal}
            onExportPaperFile={handleExportPaperFileNow}
            onTriggerImportPaperFile={() => paperFileInputRef.current?.click()}
            onToggleToolbarHidden={handleToggleToolbarHidden}
            onTogglePageLock={handleTogglePageLock}
            isFullViewport={isFullViewport}
            logoId={easyTouchLogoId}
            onChangeLogoId={handleChangeEasyTouchLogoId}
            logoSize={easyTouchLogoSize}
            onChangeLogoSize={handleChangeEasyTouchLogoSize}
            logoNoRing={easyTouchNoRing}
            onToggleLogoNoRing={handleToggleEasyTouchNoRing}
            logoBgColor={easyTouchBgColor}
            onChangeLogoBgColor={handleChangeEasyTouchBgColor}
            logoBorderColor={easyTouchBorderColor}
            onChangeLogoBorderColor={handleChangeEasyTouchBorderColor}
            pointerMode={easyTouchPointerMode}
            onTogglePointerMode={handleToggleEasyTouchPointerMode}
            onHideEasyTouch={() => {
              setShowEasyTouch(false);
              setEasyTouchPointerMode(false);
              setEasyTouchPointerPos(null);
              if (toolbarHidden) setToolbarHidden(false);
              if (!pageLockedRef.current && fullScreenModeRef.current) {
                setFullScreenMode(false);
              }
            }}
            onExit={handleExit}
          />
        )}
    </div>
  );
};
