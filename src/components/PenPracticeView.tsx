import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  BookmarkCheck,
  BookOpenCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Download,
  Edit3,
  Eraser,
  Eye,
  FilePlus2,
  Gauge,
  Highlighter,
  Minus,
  MoreHorizontal,
  Pen,
  Pencil,
  PenTool,
  Play,
  Plus,
  RotateCcw,
  Ruler,
  Spline,
  Square,
  ThumbsUp,
  Trash2,
  Triangle,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  Category,
  GeoOverlayType,
  OverlayState,
  PaperStyle,
  PenToolType,
  Question,
  QuestionStatus,
  SavedPenSession,
  SessionMode,
  ToastKind,
} from '../types/exam';
import {
  clampMinutes,
  filterQuestions,
  formatClock,
  getUniqueGradeLevels,
  getUniqueSubjects,
  resolveSavedQuestions,
} from '../utils/examLogic';
import {
  PIXELS_PER_CM,
  RULER_DEFAULT_CM,
  SETSQUARE_DEFAULT_CM,
  clampRulerLengthCm,
  clampSetSquareLengthCm,
  snapPointerToRulers,
} from '../utils/geometrySnap';
import type { SoundEffect } from '../utils/sound';
import { GeometryRulersOverlay } from './GeometryRulersOverlay';
import { QuestionPickerPanel, type QuestionSelectionMode } from './QuestionPickerPanel';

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
  savedDraft?: SavedPenSession;
  onClearSavedDraft: () => void;
  onRequestExitSession: () => void;
  onActiveSessionChange: (handle: ActivePenSessionHandle | null) => void;
  onRateQuestion: (questionId: string, isGood: boolean) => void;
  onStartTimer: (minutes: number, label: string, initialSeconds?: number) => void;
  onStopAndHideTimer: () => void;
  onPlaySound: (effect: SoundEffect) => void;
  onNotify: (message: string, kind: ToastKind) => void;
}

const COLOR_PRESETS = ['#0f172a', '#2563eb', '#dc2626', '#16a34a', '#eab308'];
const MIN_PAPER_ZOOM = 0.75;
const MAX_PAPER_ZOOM = 3.0;

function clampPaperZoom(zoom: number): number {
  return Math.round(Math.min(MAX_PAPER_ZOOM, Math.max(MIN_PAPER_ZOOM, zoom)) * 100) / 100;
}

function getBackingScale(): number {
  if (typeof window === 'undefined') return 2.5;
  return Math.max(window.devicePixelRatio || 1, 2.5);
}

function drawArrowOnCtx(
  ctx: CanvasRenderingContext2D,
  fromx: number,
  fromy: number,
  tox: number,
  toy: number,
  width: number
) {
  const headlen = 10 + width * 1.5;
  const angle = Math.atan2(toy - fromy, tox - fromx);
  ctx.beginPath();
  ctx.moveTo(fromx, fromy);
  ctx.lineTo(tox, toy);
  ctx.lineTo(
    tox - headlen * Math.cos(angle - Math.PI / 6),
    toy - headlen * Math.sin(angle - Math.PI / 6)
  );
  ctx.moveTo(tox, toy);
  ctx.lineTo(
    tox - headlen * Math.cos(angle + Math.PI / 6),
    toy - headlen * Math.sin(angle + Math.PI / 6)
  );
  ctx.stroke();
}

function drawParabolaOnCtx(
  ctx: CanvasRenderingContext2D,
  vx: number,
  vy: number,
  px: number,
  py: number,
  color: string
) {
  const dx = px - vx;
  const dy = py - vy;
  if (Math.abs(dx) < 2) return;
  const a = dy / (dx * dx);
  const span = Math.abs(dx) * 1.3;
  ctx.beginPath();
  for (let x = vx - span; x <= vx + span; x += 2) {
    const y = vy + a * Math.pow(x - vx, 2);
    if (x === vx - span) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(vx, vy, 3, 0, Math.PI * 2);
  ctx.fill();
}

export const PenPracticeView: React.FC<PenPracticeViewProps> = ({
  questions,
  categories,
  overrideSession,
  onClearOverride,
  savedDraft,
  onClearSavedDraft,
  onRequestExitSession,
  onActiveSessionChange,
  onRateQuestion,
  onStartTimer,
  onStopAndHideTimer,
  onPlaySound,
  onNotify,
}) => {
  // Setup state
  const [subject, setSubject] = useState<string>('all');
  const [gradeLevel, setGradeLevel] = useState<string>('all');
  const [categoryId, setCategoryId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<QuestionStatus | 'all'>('all');
  const [countInput, setCountInput] = useState<string>('5');
  const [minutesInput, setMinutesInput] = useState<string>('30');
  const [selectionMode, setSelectionMode] = useState<QuestionSelectionMode>('auto');
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([]);

  // Active workspace session & multi-page state
  const [sessionQuestions, setSessionQuestions] = useState<Question[] | null>(null);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [showSolution, setShowSolution] = useState<boolean>(false);
  const [pageCounts, setPageCounts] = useState<Record<string, number>>({});
  const [activePageIndex, setActivePageIndex] = useState<number>(0);

  // Paper Zoom & Pan state (crisp HiDPI ink preserved at all zoom levels)
  const [paperZoom, setPaperZoom] = useState<number>(1);
  const [paperPan, setPaperPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const paperZoomRef = useRef<number>(1);
  const paperPanRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  paperZoomRef.current = paperZoom;
  paperPanRef.current = paperPan;

  // Drawing tool state
  const [tool, setTool] = useState<PenToolType>('pen');
  const [penColor, setPenColor] = useState<string>('#0f172a');
  const [penWidth, setPenWidth] = useState<number>(4);
  const [paperStyle, setPaperStyle] = useState<PaperStyle>('paper-exam');
  const [palmRejection, setPalmRejection] = useState<boolean>(false);
  const [snapToRuler, setSnapToRuler] = useState<boolean>(true);
  const [activeSnapOverlay, setActiveSnapOverlay] = useState<GeoOverlayType | null>(null);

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
  const snapDotRef = useRef<HTMLDivElement | null>(null);
  const logicalSizeRef = useRef<{ width: number; height: number }>({ width: 800, height: 560 });
  const backingScaleRef = useRef<number>(getBackingScale());

  const isDrawingRef = useRef<boolean>(false);
  const lockedSnapRef = useRef<{ overlayType: GeoOverlayType; edgeId: string } | null>(null);
  const startPtRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastPtRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const snapshotRef = useRef<ImageData | null>(null);
  const undoStackRef = useRef<ImageData[]>([]);
  const pageSnapshotsRef = useRef<Record<string, Record<number, ImageData>>>({});
  const resumedDrawingsRef = useRef<Record<string, Record<number, string>>>({});
  const loadedSheetKeyRef = useRef<string | null>(null);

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

  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;

    const rect = wrapper.getBoundingClientRect();
    const logicalW = Math.max(1, Math.floor(rect.width || wrapper.clientWidth || 800));
    const logicalH = Math.max(1, Math.floor(rect.height || wrapper.clientHeight || 560));
    const scale = getBackingScale();
    const targetW = Math.round(logicalW * scale);
    const targetH = Math.round(logicalH * scale);

    logicalSizeRef.current = { width: logicalW, height: logicalH };
    backingScaleRef.current = scale;

    if (canvas.width === targetW && canvas.height === targetH) return;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    let tempImage: ImageData | null = null;
    if (canvas.width > 0 && canvas.height > 0) {
      try {
        tempImage = ctx.getImageData(0, 0, canvas.width, canvas.height);
      } catch {
        tempImage = null;
      }
    }

    canvas.width = targetW;
    canvas.height = targetH;
    canvas.style.width = `${logicalW}px`;
    canvas.style.height = `${logicalH}px`;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (tempImage) {
      ctx.putImageData(tempImage, 0, 0);
    }
  }, []);

  const clearCanvasSurface = useCallback((saveUndo = true) => {
    const canvas = canvasRef.current;
    if (!canvas || canvas.width === 0 || canvas.height === 0) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    if (saveUndo) {
      if (undoStackRef.current.length > 20) undoStackRef.current.shift();
      undoStackRef.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }, []);

  const saveCurrentPageSnapshot = useCallback((questionId: string, pageIdx: number) => {
    const canvas = canvasRef.current;
    if (!canvas || canvas.width === 0 || canvas.height === 0) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    if (!pageSnapshotsRef.current[questionId]) {
      pageSnapshotsRef.current[questionId] = {};
    }
    pageSnapshotsRef.current[questionId][pageIdx] = ctx.getImageData(
      0,
      0,
      canvas.width,
      canvas.height
    );
  }, []);

  const restorePageSnapshot = useCallback(
    (questionId: string, pageIdx: number) => {
      const canvas = canvasRef.current;
      if (!canvas || canvas.width === 0 || canvas.height === 0) return;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      const saved = pageSnapshotsRef.current[questionId]?.[pageIdx];
      const savedDataUrl = resumedDrawingsRef.current[questionId]?.[pageIdx];
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (saved) {
        ctx.putImageData(saved, 0, 0);
      } else if (savedDataUrl) {
        const img = new Image();
        img.onload = () => {
          const targetCanvas = canvasRef.current;
          const targetCtx = targetCanvas?.getContext('2d', { willReadFrequently: true });
          if (!targetCanvas || !targetCtx) return;
          targetCtx.save();
          targetCtx.setTransform(1, 0, 0, 1, 0, 0);
          targetCtx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
          targetCtx.drawImage(img, 0, 0, targetCanvas.width, targetCanvas.height);
          targetCtx.restore();
        };
        img.src = savedDataUrl;
      }
      ctx.restore();
    },
    []
  );

  // Resize canvas when workspace activates or window resizes
  useEffect(() => {
    if (!sessionQuestions) return;
    const id = window.setTimeout(() => {
      resizeCanvas();
      const q = sessionQuestions[currentIndex];
      if (q) {
        restorePageSnapshot(q.id, activePageIndex);
      }
    }, 40);
    window.addEventListener('resize', resizeCanvas);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('resize', resizeCanvas);
    };
  }, [sessionQuestions, resizeCanvas, currentIndex, activePageIndex, restorePageSnapshot]);

  // Reset or restore sheet when question/page changes
  useEffect(() => {
    if (!sessionQuestions || !sessionQuestions[currentIndex]) return;
    const qId = sessionQuestions[currentIndex].id;
    const nextKey = `${qId}::${activePageIndex}`;
    if (loadedSheetKeyRef.current === nextKey) return;
    loadedSheetKeyRef.current = nextKey;
    undoStackRef.current = [];
    const id = window.setTimeout(() => {
      resizeCanvas();
      restorePageSnapshot(qId, activePageIndex);
    }, 30);
    return () => window.clearTimeout(id);
  }, [sessionQuestions, currentIndex, activePageIndex, resizeCanvas, restorePageSnapshot]);

  // Launch custom session when navigating from Mistakes Review
  useEffect(() => {
    if (!overrideSession || overrideSession.questions.length === 0) return;
    const mins = clampMinutes(minutesInput, 30, 180);
    pageSnapshotsRef.current = {};
    loadedSheetKeyRef.current = null;
    setPageCounts({});
    setSessionQuestions(overrideSession.questions);
    setCurrentIndex(0);
    setActivePageIndex(0);
    setShowSolution(false);
    setPaperZoom(1);
    setPaperPan({ x: 0, y: 0 });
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
    pageSnapshotsRef.current = {};
    resumedDrawingsRef.current = {};
    loadedSheetKeyRef.current = null;
    setPageCounts({});
    setSessionQuestions(chosen);
    setCurrentIndex(0);
    setActivePageIndex(0);
    setShowSolution(false);
    setPaperZoom(1);
    setPaperPan({ x: 0, y: 0 });
    onStartTimer(mins, 'ហ្វឹកហាត់សរសេរ');
  };

  const latestPenRef = useRef({
    sessionQuestions,
    currentIndex,
    showSolution,
    pageCounts,
    activePageIndex,
    paperStyle,
  });
  latestPenRef.current = {
    sessionQuestions,
    currentIndex,
    showSolution,
    pageCounts,
    activePageIndex,
    paperStyle,
  };

  const exitImmediately = useCallback(() => {
    onStopAndHideTimer();
    onClearOverride();
    setSessionQuestions(null);
    loadedSheetKeyRef.current = null;
    resumedDrawingsRef.current = {};
  }, [onStopAndHideTimer, onClearOverride]);

  useEffect(() => {
    if (!sessionQuestions) {
      onActiveSessionChange(null);
      return;
    }
    onActiveSessionChange({
      mode: 'pen',
      buildDraft: (remainingSeconds: number) => {
        const cur = latestPenRef.current;
        if (!cur.sessionQuestions || cur.sessionQuestions.length === 0) return null;
        const activeQ = cur.sessionQuestions[cur.currentIndex];
        if (activeQ) {
          saveCurrentPageSnapshot(activeQ.id, cur.activePageIndex);
        }

        const pageDrawings: Record<string, Record<number, string>> = {};
        const offCanvas = document.createElement('canvas');
        const offCtx = offCanvas.getContext('2d');

        // Start from any previously resumed drawings not yet rasterized onto the canvas
        for (const [qId, pages] of Object.entries(resumedDrawingsRef.current)) {
          pageDrawings[qId] = { ...pages };
        }

        for (const [qId, pages] of Object.entries(pageSnapshotsRef.current)) {
          if (!pageDrawings[qId]) pageDrawings[qId] = {};
          for (const [pIdxStr, imgData] of Object.entries(pages)) {
            if (!offCtx || !imgData) continue;
            offCanvas.width = imgData.width;
            offCanvas.height = imgData.height;
            offCtx.putImageData(imgData, 0, 0);
            try {
              pageDrawings[qId][Number(pIdxStr)] = offCanvas.toDataURL('image/png');
            } catch {
              // Ignore canvas export errors
            }
          }
        }

        return {
          mode: 'pen',
          questionIds: cur.sessionQuestions.map((q) => q.id),
          currentIndex: cur.currentIndex,
          showSolution: cur.showSolution,
          pageCounts: { ...cur.pageCounts },
          activePageIndex: cur.activePageIndex,
          paperStyle: cur.paperStyle,
          pageDrawings: Object.keys(pageDrawings).length > 0 ? pageDrawings : undefined,
          remainingSeconds: Math.max(1, Math.floor(remainingSeconds)),
          savedAtMs: Date.now(),
        };
      },
      exitNow: exitImmediately,
    });
  }, [sessionQuestions, onActiveSessionChange, exitImmediately, saveCurrentPageSnapshot]);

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
    pageSnapshotsRef.current = {};
    resumedDrawingsRef.current = savedDraft.pageDrawings || {};
    loadedSheetKeyRef.current = null;
    setPageCounts(savedDraft.pageCounts || {});
    setPaperStyle(savedDraft.paperStyle || 'paper-exam');
    setSessionQuestions(restored);
    setCurrentIndex(safeIdx);
    setActivePageIndex(savedDraft.activePageIndex || 0);
    setShowSolution(Boolean(savedDraft.showSolution));
    setPaperZoom(1);
    setPaperPan({ x: 0, y: 0 });
    onStartTimer(mins, 'ហ្វឹកហាត់សរសេរ', secs);
  };

  const handleExit = () => {
    onRequestExitSession();
  };

  const switchQuestion = (nextIdx: number) => {
    if (!sessionQuestions) return;
    const currentQ = sessionQuestions[currentIndex];
    if (currentQ) {
      saveCurrentPageSnapshot(currentQ.id, activePageIndex);
    }
    setShowSolution(false);
    setCurrentIndex(nextIdx);
    setActivePageIndex(0);
  };

  const switchPage = (nextPageIdx: number) => {
    if (!sessionQuestions) return;
    const currentQ = sessionQuestions[currentIndex];
    if (!currentQ) return;
    saveCurrentPageSnapshot(currentQ.id, activePageIndex);
    setActivePageIndex(nextPageIdx);
  };

  const handleAddPage = () => {
    if (!sessionQuestions) return;
    const currentQ = sessionQuestions[currentIndex];
    if (!currentQ) return;
    saveCurrentPageSnapshot(currentQ.id, activePageIndex);
    const currentTotal = pageCounts[currentQ.id] ?? 1;
    const nextTotal = currentTotal + 1;
    setPageCounts((prev) => ({ ...prev, [currentQ.id]: nextTotal }));
    setActivePageIndex(nextTotal - 1);
    onNotify(`បានបន្ថែមក្រដាសទំព័រទី ${nextTotal}`, 'success');
  };

  const handleDeleteCurrentPage = () => {
    if (!sessionQuestions) return;
    const currentQ = sessionQuestions[currentIndex];
    if (!currentQ) return;
    const currentTotal = pageCounts[currentQ.id] ?? 1;
    if (currentTotal <= 1) return;

    const qPages = pageSnapshotsRef.current[currentQ.id] || {};
    const shifted: Record<number, ImageData> = {};
    for (let i = 0; i < currentTotal; i++) {
      if (i < activePageIndex && qPages[i]) {
        shifted[i] = qPages[i];
      } else if (i > activePageIndex && qPages[i]) {
        shifted[i - 1] = qPages[i];
      }
    }
    pageSnapshotsRef.current[currentQ.id] = shifted;
    const nextTotal = currentTotal - 1;
    const nextIdx = Math.min(activePageIndex, nextTotal - 1);
    setPageCounts((prev) => ({ ...prev, [currentQ.id]: nextTotal }));
    loadedSheetKeyRef.current = null;
    setActivePageIndex(nextIdx);
    onNotify('បានលុបទំព័រក្រដាសបច្ចុប្បន្ន', 'info');
  };

  const handleAdjustPaperZoom = (delta: number) => {
    setPaperZoom((prevZoom) => {
      const nextZoom = clampPaperZoom(prevZoom + delta);
      const wrapper = wrapperRef.current;
      if (wrapper && nextZoom !== prevZoom) {
        const cx = wrapper.clientWidth / 2;
        const cy = paperPanRef.current.y === 0 && prevZoom <= 1 ? 0 : wrapper.clientHeight / 2;
        setPaperPan((prevPan) => {
          if (nextZoom <= 1) return { x: 0, y: 0 };
          const anchorX = (cx - prevPan.x) / prevZoom;
          const anchorY = (cy - prevPan.y) / prevZoom;
          return {
            x: Math.min(0, cx - anchorX * nextZoom),
            y: Math.min(0, cy - anchorY * nextZoom),
          };
        });
      }
      return nextZoom;
    });
  };

  const handleResetPaperZoom = () => {
    setPaperZoom(1);
    setPaperPan({ x: 0, y: 0 });
  };

  const saveUndoState = () => {
    const canvas = canvasRef.current;
    if (!canvas || canvas.width === 0 || canvas.height === 0) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    if (undoStackRef.current.length > 20) undoStackRef.current.shift();
    undoStackRef.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    if (!canvas || undoStackRef.current.length === 0) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const imgData = undoStackRef.current.pop();
    if (imgData) ctx.putImageData(imgData, 0, 0);
  };

  const handleDownloadPNG = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `ExamPrep_Page${activePageIndex + 1}_${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    onNotify('បានទាញយកសន្លឹកកិច្ចការជារូបភាព PNG!', 'success');
  };

  const handleTogglePalmRejection = () => {
    const next = !palmRejection;
    setPalmRejection(next);
    if (next) {
      onNotify(
        'បានបើក Huawei Pen Only (អាចប្រើម្រាមដៃពីរពង្រីក/រំកិលក្រដាសបាន)',
        'success'
      );
    } else {
      onNotify('អនុញ្ញាតទាំងប៊ិក Stylus និងម្រាមដៃ', 'info');
    }
  };

  const getPointerPos = (e: React.PointerEvent<HTMLCanvasElement> | PointerEvent) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const zoom = paperZoomRef.current || 1;
    return {
      x: (e.clientX - rect.left) / zoom,
      y: (e.clientY - rect.top) / zoom,
      pressure: e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5,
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

  // Wrapper touch tracking so two-finger pinch-to-zoom & pan work even when palmRejection is active
  const handleWrapperPointerDownCapture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'touch') return;
    activeTouchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activeTouchesRef.current.size === 2) {
      // Cancel any active 1-finger ink stroke cleanly so pinch never leaves a stray mark
      if (isDrawingRef.current) {
        isDrawingRef.current = false;
        lockedSnapRef.current = null;
        setActiveSnapOverlay(null);
        updateSnapDot(null);
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d', { willReadFrequently: true });
        if (ctx && snapshotRef.current) {
          ctx.putImageData(snapshotRef.current, 0, 0);
        }
        undoStackRef.current.pop();
      }

      const wrapper = wrapperRef.current;
      if (!wrapper) return;
      const wRect = wrapper.getBoundingClientRect();
      const pts = Array.from(activeTouchesRef.current.values());
      const dist0 = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const midX = (pts[0].x + pts[1].x) / 2 - wRect.left;
      const midY = (pts[0].y + pts[1].y) / 2 - wRect.top;
      const zoom0 = paperZoomRef.current;
      const pan0 = paperPanRef.current;

      pinchStateRef.current = {
        dist0,
        zoom0,
        anchorX: (midX - pan0.x) / zoom0,
        anchorY: (midY - pan0.y) / zoom0,
      };
    }
  };

  const handleWrapperPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'touch' || !activeTouchesRef.current.has(e.pointerId)) return;
    activeTouchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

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
      setPaperZoom(nextZoom);
      setPaperPan({
        x: midX1 - anchorX * nextZoom,
        y: midY1 - anchorY * nextZoom,
      });
    }
  };

  const handleWrapperPointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'touch') return;
    activeTouchesRef.current.delete(e.pointerId);
    if (activeTouchesRef.current.size < 2) {
      pinchStateRef.current = null;
    }
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch' && activeTouchesRef.current.size >= 2) return;
    if (palmRejection && e.pointerType === 'touch') return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const scale = backingScaleRef.current;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    isDrawingRef.current = true;
    canvas.setPointerCapture(e.pointerId);
    saveUndoState();

    const rawPos = getPointerPos(e);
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
    snapshotRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);

    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch' && activeTouchesRef.current.size >= 2) return;
    if (!isDrawingRef.current) return;
    if (palmRejection && e.pointerType === 'touch') return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const scale = backingScaleRef.current;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    const nativeEv = e.nativeEvent;
    const events: PointerEvent[] =
      typeof nativeEv.getCoalescedEvents === 'function'
        ? nativeEv.getCoalescedEvents()
        : [nativeEv];
    const rawPos = getPointerPos(e);
    let pos = { x: rawPos.x, y: rawPos.y };

    if (canSnapCurrentTool() && lockedSnapRef.current) {
      const snap = snapPointerToRulers(pos, overlays, 26, lockedSnapRef.current);
      if (snap.snapped && snap.overlayType && snap.edgeId) {
        lockedSnapRef.current = { overlayType: snap.overlayType, edgeId: snap.edgeId };
        pos = snap.point;
        updateSnapDot(pos);
      }
    }

    ctx.globalAlpha = 1.0;
    ctx.setLineDash([]);
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineWidth = penWidth * 4;
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
      return;
    }

    if (tool === 'pen' || tool === 'pencil' || tool === 'highlighter') {
      ctx.strokeStyle = penColor;
      const evList = events.length > 0 ? events : [nativeEv];
      for (const ev of evList) {
        const rawPt = getPointerPos(ev);
        let ptX = rawPt.x;
        let ptY = rawPt.y;

        if (canSnapCurrentTool() && lockedSnapRef.current) {
          const snapPt = snapPointerToRulers(
            { x: rawPt.x, y: rawPt.y },
            overlays,
            26,
            lockedSnapRef.current
          );
          if (snapPt.snapped && snapPt.overlayType && snapPt.edgeId) {
            lockedSnapRef.current = {
              overlayType: snapPt.overlayType,
              edgeId: snapPt.edgeId,
            };
            ptX = snapPt.point.x;
            ptY = snapPt.point.y;
          }
        }

        if (tool === 'highlighter') {
          ctx.globalAlpha = 0.35;
          ctx.lineWidth = penWidth * 4;
        } else if (tool === 'pencil') {
          ctx.globalAlpha = 0.75;
          ctx.lineWidth = Math.max(1, penWidth * 0.6);
        } else {
          const pressureFactor =
            ev.pointerType === 'pen' ? 0.45 + rawPt.pressure * 1.1 : 1;
          ctx.lineWidth = penWidth * pressureFactor;
        }

        if (lockedSnapRef.current) {
          ctx.beginPath();
          ctx.moveTo(lastPtRef.current.x, lastPtRef.current.y);
          ctx.lineTo(ptX, ptY);
          ctx.stroke();
          lastPtRef.current = { x: ptX, y: ptY };
          updateSnapDot({ x: ptX, y: ptY });
        } else {
          const midX = (lastPtRef.current.x + ptX) / 2;
          const midY = (lastPtRef.current.y + ptY) / 2;
          ctx.quadraticCurveTo(lastPtRef.current.x, lastPtRef.current.y, midX, midY);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(midX, midY);
          lastPtRef.current = { x: ptX, y: ptY };
        }
      }
      return;
    }

    if (snapshotRef.current) {
      ctx.putImageData(snapshotRef.current, 0, 0);
    }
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
      drawArrowOnCtx(ctx, sx, sy, pos.x, pos.y, penWidth);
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
      drawParabolaOnCtx(ctx, sx, sy, pos.x, pos.y, penColor);
    }
  };

  const handleCanvasPointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lockedSnapRef.current = null;
    setActiveSnapOverlay(null);
    updateSnapDot(null);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      ctx.globalAlpha = 1.0;
      ctx.setLineDash([]);
      ctx.globalCompositeOperation = 'source-over';
    }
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
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    bringOverlayToFront(type);
    if ((e.target as HTMLElement).closest('button')) return;
    if (activeTouchesRef.current.size >= 2) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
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
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (overlayDragRef.current.type !== type) return;
    const zoom = paperZoomRef.current || 1;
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
    const zoom = paperZoomRef.current || 1;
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

    return (
      <div className="bg-white dark:bg-slate-800 p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm max-w-3xl mx-auto">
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
                  <span>•</span>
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
                className="flex-1 sm:flex-initial px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>បន្តសរសេរឡើងវិញ</span>
              </button>
              <button
                type="button"
                onClick={onClearSavedDraft}
                aria-label="លុបការរក្សាទុកក្តារសរសេរ"
                title="លុបចោល"
                className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/30 transition"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div className="flex items-center gap-3 mb-6">
          <div className="p-3 rounded-2xl bg-purple-100 dark:bg-purple-900/40 text-purple-600 dark:text-purple-400">
            <PenTool className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold">
              កំណត់ការហ្វឹកហាត់សរសេរតាមប៊ិក & គូសវាស
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              គាំទ្រការសរសេរលើ Tablet (Stylus Pen) និងឧបករណ៍ធរណីមាត្រ
            </p>
          </div>
        </div>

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

        <button
          type="button"
          onClick={handleStart}
          className="w-full py-3.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold shadow-md transition flex items-center justify-center gap-2"
        >
          <Edit3 className="w-5 h-5" />
          <span>បើកក្តារសរសេរលំហាត់</span>
        </button>
      </div>
    );
  }

  const currentQ = sessionQuestions[currentIndex];
  const total = sessionQuestions.length;
  const totalPages = pageCounts[currentQ.id] ?? 1;

  const toolButtons: {
    id: PenToolType;
    title: string;
    icon?: React.FC<{ className?: string }>;
    label?: string;
    rotate?: boolean;
  }[] = [
    { id: 'pen', title: 'ប៊ិក (Pen)', icon: Pen },
    { id: 'pencil', title: 'ខ្មៅដៃ (Pencil)', icon: Pencil },
    { id: 'highlighter', title: 'ហាយឡាយ (Highlighter)', icon: Highlighter },
    { id: 'line', title: 'បន្ទាត់ត្រង់', icon: Minus, rotate: true },
    { id: 'dashed', title: 'បន្ទាត់ដាច់ៗ', icon: MoreHorizontal },
    { id: 'arrow', title: 'ព្រួញ', icon: ArrowUpRight },
    { id: 'rect', title: 'ប្រអប់ចតុកោណ', icon: Square },
    { id: 'compass', title: 'ដែកឈានគូសរង្វង់ (Compass)', icon: Compass },
    { id: 'parabola', title: 'គូសប៉ារ៉ាបូល (Parabola)', label: '∪ ប៉ារ៉ាបូល' },
  ];

  return (
    <div className="space-y-3">
      {/* Question Header */}
      <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={handleExit}
            aria-label="ត្រឡប់ទៅផ្ទាំងកំណត់"
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 shrink-0 mt-0.5"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-purple-100 dark:bg-purple-900/40 text-purple-600 dark:text-purple-400">
                លំហាត់ទី {currentIndex + 1} / {total}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {currentQ.subject}
              </span>
              {currentQ.gradeLevel && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300">
                  {currentQ.gradeLevel}
                </span>
              )}
            </div>
            <h3 className="font-bold text-base sm:text-lg mt-1">{currentQ.question}</h3>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          <button
            type="button"
            onClick={() => setShowSolution((prev) => !prev)}
            className="px-3.5 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/40 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-300 text-xs font-bold flex items-center gap-1.5 transition"
          >
            <Eye className="w-4 h-4" />
            <span>អត្រាកំណែគំរូ</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPNG}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 transition"
          >
            <Download className="w-4 h-4" />
            <span>PNG</span>
          </button>
        </div>
      </div>

      {/* Sample Solution Drawer */}
      {showSolution && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 p-4 rounded-2xl">
          <h4 className="font-bold text-sm text-amber-800 dark:text-amber-300 mb-1 flex items-center gap-1.5">
            <BookOpenCheck className="w-4 h-4" />
            <span>អត្រាកំណែ និងដំណោះស្រាយគំរូ៖</span>
          </h4>
          <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed">
            {currentQ.explanation || 'មិនមានអត្រាកំណែគំរូទេ។'}
          </p>
        </div>
      )}

      {/* Drawing Toolbar */}
      <div className="bg-white dark:bg-slate-800 p-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 shadow-sm">
        <div className="flex flex-wrap items-center gap-1">
          {toolButtons.map((btn, i) => {
            const Icon = btn.icon;
            const active = tool === btn.id;
            return (
              <React.Fragment key={btn.id}>
                {i === 3 && (
                  <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1" />
                )}
                <button
                  type="button"
                  onClick={() => setTool(btn.id)}
                  title={btn.title}
                  aria-label={btn.title}
                  aria-pressed={active}
                  className={`${
                    btn.label ? 'px-2.5 py-2 text-xs font-bold' : 'p-2'
                  } rounded-xl transition ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {Icon ? (
                    <Icon className={`w-4 h-4 ${btn.rotate ? '-rotate-45' : ''}`} />
                  ) : (
                    btn.label
                  )}
                </button>
              </React.Fragment>
            );
          })}

          <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1" />

          {/* Geometry Overlay Toggles */}
          <button
            type="button"
            onClick={() => toggleOverlay('ruler')}
            title="បន្ទាត់ម៉ែត្រ (Ruler)"
            aria-pressed={overlays.ruler.open}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition ${
              overlays.ruler.open
                ? 'bg-amber-500 text-white'
                : 'bg-slate-100 dark:bg-slate-700 hover:bg-amber-100 dark:hover:bg-slate-600'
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
                : 'bg-slate-100 dark:bg-slate-700 hover:bg-amber-100 dark:hover:bg-slate-600'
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
                : 'bg-slate-100 dark:bg-slate-700 hover:bg-amber-100 dark:hover:bg-slate-600'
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
                : 'bg-slate-100 dark:bg-slate-700 hover:bg-amber-100 dark:hover:bg-slate-600'
            }`}
          >
            <Spline className="w-3.5 h-3.5" />
            <span>បន្ទាត់កោង</span>
          </button>

          <button
            type="button"
            onClick={() => setSnapToRuler((prev) => !prev)}
            title="បិទ/បើក ការគូសរត់ត្រង់តាមគែមបន្ទាត់"
            aria-pressed={snapToRuler}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition ${
              snapToRuler
                ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                : 'bg-slate-100 dark:bg-slate-700 text-slate-500'
            }`}
          >
            {snapToRuler ? 'គូសតាមបន្ទាត់: បើក' : 'គូសតាមបន្ទាត់: បិទ'}
          </button>

          <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1" />

          <button
            type="button"
            onClick={() => setTool('eraser')}
            title="ជ័រលុប (Eraser)"
            aria-label="ជ័រលុប"
            aria-pressed={tool === 'eraser'}
            className={`p-2 rounded-xl transition ${
              tool === 'eraser'
                ? 'bg-blue-600 text-white'
                : 'hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <Eraser className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleTogglePalmRejection}
            title="ការពារបាតដៃប៉ះ (Huawei Pen Lite / Stylus Only — ប្រើម្រាមដៃពីរពង្រីកក្រដាសបាន)"
            aria-pressed={palmRejection}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition ${
              palmRejection
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            <PenTool className="w-3.5 h-3.5" />
            <span>{palmRejection ? 'Huawei Pen Only' : 'Pen + Touch'}</span>
          </button>
        </div>

        {/* Colors & Thickness */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-700 p-1 rounded-xl">
            {COLOR_PRESETS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`ពណ៌ ${c}`}
                onClick={() => setPenColor(c)}
                style={{ backgroundColor: c }}
                className={`w-5 h-5 rounded-full border shadow-sm transition ${
                  penColor === c ? 'ring-2 ring-blue-500 border-white scale-110' : 'border-white'
                }`}
              />
            ))}
            <input
              type="color"
              aria-label="ជ្រើសរើសពណ៌បន្ថែម"
              value={penColor}
              onChange={(e) => setPenColor(e.target.value)}
              className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
            />
          </div>

          <select
            aria-label="កម្រាស់ប៊ិក"
            value={penWidth}
            onChange={(e) => setPenWidth(parseInt(e.target.value, 10))}
            className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-semibold outline-none"
          >
            <option value={2}>ស្តើង (2px)</option>
            <option value={4}>មធ្យម (4px)</option>
            <option value={8}>ក្រាស់ (8px)</option>
            <option value={16}>ធំ (16px)</option>
          </select>
        </div>

        {/* Paper Style, Paper Zoom, Multi-page, Undo/Clear */}
        <div className="flex flex-wrap items-center gap-1.5 w-full xl:w-auto justify-between xl:justify-end pt-1 xl:pt-0 border-t xl:border-t-0 border-slate-100 dark:border-slate-700">
          {/* Paper Zoom Controls */}
          <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-700 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => handleAdjustPaperZoom(-0.25)}
              disabled={paperZoom <= MIN_PAPER_ZOOM}
              aria-label="បង្រួមក្រដាស"
              title="បង្រួមក្រដាស (-25%)"
              className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-600 disabled:opacity-40"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleResetPaperZoom}
              aria-label="កំណត់ទំហំក្រដាស 100%"
              title="កំណត់ទំហំក្រដាសដើម (100%)"
              className="px-2 py-1 text-xs font-bold tabular-nums hover:bg-white dark:hover:bg-slate-600 rounded-lg"
            >
              {Math.round(paperZoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => handleAdjustPaperZoom(0.25)}
              disabled={paperZoom >= MAX_PAPER_ZOOM}
              aria-label="ពង្រីកក្រដាស"
              title="ពង្រីកក្រដាស (+25%)"
              className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-600 disabled:opacity-40"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            {(paperZoom !== 1 || paperPan.x !== 0 || paperPan.y !== 0) && (
              <button
                type="button"
                onClick={handleResetPaperZoom}
                aria-label="កំណត់ទីតាំងក្រដាសឡើងវិញ"
                title="កំណត់ទីតាំងក្រដាសឡើងវិញ"
                className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-600 text-blue-600 dark:text-blue-400"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Multi-Page Controls */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-700 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => switchPage(Math.max(0, activePageIndex - 1))}
              disabled={activePageIndex === 0}
              aria-label="ទំព័រមុន"
              title="ទំព័រមុន"
              className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-600 disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 text-xs font-bold tabular-nums">
              ទំព័រ {activePageIndex + 1}/{totalPages}
            </span>
            <button
              type="button"
              onClick={() => switchPage(Math.min(totalPages - 1, activePageIndex + 1))}
              disabled={activePageIndex >= totalPages - 1}
              aria-label="ទំព័របន្ទាប់"
              title="ទំព័របន្ទាប់"
              className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-600 disabled:opacity-40"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleAddPage}
              aria-label="បន្ថែមទំព័រក្រដាសថ្មី"
              title="បន្ថែមទំព័រក្រដាសថ្មី"
              className="px-2 py-1 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center gap-1"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>+ បន្ថែមទំព័រ</span>
            </button>
            {totalPages > 1 && (
              <button
                type="button"
                onClick={handleDeleteCurrentPage}
                aria-label="លុបទំព័របច្ចុប្បន្ន"
                title="លុបទំព័របច្ចុប្បន្ន"
                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-100 dark:hover:bg-rose-900/40"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            aria-label="ប្រភេទក្រដាស"
            value={paperStyle}
            onChange={(e) => setPaperStyle(e.target.value as PaperStyle)}
            className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-semibold outline-none"
          >
            <option value="paper-exam">ក្រដាសប្រឡងស្តង់ដា</option>
            <option value="paper-grid">ក្រឡាការ៉ូ</option>
            <option value="paper-lined">បន្ទាត់ផ្តេក</option>
            <option value="paper-dotted">ក្រឡាចំណុច</option>
            <option value="paper-blank">ក្រដាសទទេ</option>
          </select>

          <button
            type="button"
            onClick={handleUndo}
            title="ត្រឡប់ក្រោយ (Undo)"
            aria-label="ត្រឡប់ក្រោយ"
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
          >
            <Undo2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => clearCanvasSurface(true)}
            title="លុបទាំងអស់"
            aria-label="លុបផ្ទាំងគំនូរទាំងអស់"
            className="p-2 rounded-xl bg-rose-100 hover:bg-rose-200 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Zoomable HiDPI Paper Viewport with Interactive Geometry Tools Overlay */}
      <div
        ref={wrapperRef}
        id="canvas-wrapper"
        onPointerDownCapture={handleWrapperPointerDownCapture}
        onPointerMove={handleWrapperPointerMove}
        onPointerUp={handleWrapperPointerUpOrCancel}
        onPointerCancel={handleWrapperPointerUpOrCancel}
        style={{ touchAction: 'none' }}
        className="relative w-full h-[480px] sm:h-[580px] rounded-2xl border-2 border-slate-200 dark:border-slate-700 overflow-hidden shadow-inner bg-slate-200/70 dark:bg-slate-900/80"
      >
        <div
          ref={surfaceRef}
          id="paper-surface"
          style={{
            width: '100%',
            height: '100%',
            transform: `translate(${paperPan.x}px, ${paperPan.y}px) scale(${paperZoom})`,
            transformOrigin: '0 0',
          }}
          className={`relative shadow-sm ${paperStyle}`}
        >
          <canvas
            ref={canvasRef}
            id="drawing-canvas"
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onPointerCancel={handleCanvasPointerUp}
            onLostPointerCapture={handleCanvasPointerUp}
            style={{ touchAction: 'none' }}
            className="drawing-surface w-full h-full block"
          />

          <GeometryRulersOverlay
            overlays={overlays}
            overlayOrder={overlayOrder}
            activeSnapPoint={null}
            activeSnapOverlay={activeSnapOverlay}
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
      </div>

      {/* Self-Assessment & Next Controls */}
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
            <span>ធ្វើបានល្អ</span>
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
            disabled={currentIndex === 0}
            onClick={() => switchQuestion(Math.max(0, currentIndex - 1))}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 disabled:opacity-50 text-xs font-bold"
          >
            មុន
          </button>
          <button
            type="button"
            onClick={() => {
              if (currentIndex < total - 1) {
                switchQuestion(currentIndex + 1);
              } else {
                onNotify('អ្នកបានបញ្ចប់លំហាត់ទាំងអស់ហើយ!', 'success');
              }
            }}
            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold"
          >
            បន្ទាប់
          </button>
        </div>
      </div>
    </div>
  );
};
