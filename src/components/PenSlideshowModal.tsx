import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bold,
  Check,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eraser,
  Eye,
  EyeOff,
  Highlighter,
  LayoutGrid,
  Maximize2,
  Minimize2,
  MousePointer2,
  Pause,
  Pen,
  Play,
  Plus,
  Presentation,
  RotateCcw,
  Sparkles,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import type {
  PaperElement,
  PaperTextBoxElement,
  SlideshowTransition,
  WordParagraphBlock,
} from '../types/exam';
import {
  SLIDESHOW_DURATIONS,
  SLIDESHOW_TRANSITIONS,
  clampSlideIntervalSec,
  computePresentationStageScale,
  computeThumbnailPreviewLayout,
  getBigPointerPixelSize,
  getSlideTransitionClass,
  stepSlideIndex,
  type BigPointerSize,
  type BigPointerStyle,
  type PresentationTool,
  type PresentationViewMode,
  type SlideDirection,
  type SlideLiveEntry,
} from '../utils/slideshow';
import {
  formatPenSheetHeaderLabel,
  formatSlideshowItemBadge,
} from '../utils/generalWorkspace';
import { clampFontSize, createTextBoxElement, getKhmerFontCss } from '../utils/paperElements';
import {
  createEmptyWordBlock,
  getPaperGridMetrics,
  getRuledRowHeightPx,
  wordBlocksHaveContent,
} from '../utils/wordDocument';
import { PaperWordEditor, type PaperWordEditorHandle } from './PaperWordEditor';
import { PaperElementsOverlay } from './PaperElementsOverlay';

const SLIDE_HEADER_HEIGHT = 72;
const MAX_INK_UNDO_STEPS = 12;
const INK_SYNC_DEBOUNCE_MS = 220;

const PEN_COLORS = ['#0f172a', '#2563eb', '#dc2626', '#16a34a', '#d97706', '#7c3aed'] as const;
const HIGHLIGHTER_COLORS = ['#fde047', '#86efac', '#f9a8d4', '#7dd3fc'] as const;

interface PointerRipple {
  id: number;
  x: number;
  y: number;
}

interface PendingInkSync {
  slideKey: string;
  questionId: string;
  pageIndex: number;
}

interface PenSlideshowModalProps {
  open: boolean;
  slides: SlideLiveEntry[];
  initialIndex: number;
  loading?: boolean;
  onClose: () => void;
  onSyncSlideInk?: (questionId: string, pageIndex: number, drawingDataUrl: string) => void;
  onSyncSlideWordBlocks?: (
    questionId: string,
    pageIndex: number,
    blocks: WordParagraphBlock[]
  ) => void;
  onSyncSlideElements?: (
    questionId: string,
    pageIndex: number,
    elements: PaperElement[]
  ) => void;
  onSyncQuestionText?: (questionId: string, newQuestionText: string) => void;
}

function isEditableElementFocused(): boolean {
  const active = document.activeElement as HTMLElement | null;
  if (!active) return false;
  const tag = active.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (active.isContentEditable) return true;
  return false;
}

interface SlideMiniPreviewProps {
  slide: SlideLiveEntry;
  questionText: string;
  wordBlocks: WordParagraphBlock[];
  elements: PaperElement[];
  inkDataUrl?: string;
  boxWidth: number;
  boxHeight: number;
  className?: string;
}

const NOOP_SELECT = () => undefined;
const NOOP_ADD_TEXT = () => undefined;
const NOOP_CHANGE_EL = () => undefined;
const NOOP_DELETE_EL = () => undefined;

/**
 * Lightweight, zero-encoding scaled DOM preview for slides.
 * Eliminates expensive canvas/JPEG composite generation across slide lists and thumbnails.
 */
const SlideMiniPreview = memo<SlideMiniPreviewProps>(
  ({
    slide,
    questionText,
    wordBlocks,
    elements,
    inkDataUrl,
    boxWidth,
    boxHeight,
    className = '',
  }) => {
    const logicalW = Math.max(400, Math.round(slide.logicalWidth));
    const bodyH = Math.max(300, Math.round(slide.logicalHeight));
    const totalH = bodyH + SLIDE_HEADER_HEIGHT;

    const { scale, scaledWidth, scaledHeight } = computeThumbnailPreviewLayout(
      boxWidth,
      boxHeight,
      logicalW,
      totalH
    );

    const hasWordContent = wordBlocksHaveContent(wordBlocks);
    const gridMetrics = useMemo(
      () => getPaperGridMetrics(slide.paperStyle, logicalW, 16, 1.5),
      [slide.paperStyle, logicalW]
    );

    return (
      <div
        style={{ width: `${scaledWidth}px`, height: `${scaledHeight}px` }}
        className={`relative overflow-hidden rounded-lg bg-white text-slate-900 select-none pointer-events-none shrink-0 ${className}`}
      >
        <div
          style={{
            width: `${logicalW}px`,
            height: `${totalH}px`,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
          }}
          className="absolute top-0 left-0 bg-white text-slate-900"
        >
          {/* Slide Header */}
          <div
            style={{ height: `${SLIDE_HEADER_HEIGHT}px` }}
            className="px-5 py-2 bg-slate-50 border-b border-slate-200 flex items-center"
          >
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-indigo-600 truncate tabular-nums">
                {formatPenSheetHeaderLabel(slide.meta)}
              </div>
              <p className="text-sm font-bold text-slate-900 line-clamp-2 leading-snug mt-0.5">
                {questionText}
              </p>
            </div>
          </div>

          {/* Paper Surface */}
          <div
            style={{ width: `${logicalW}px`, height: `${bodyH}px` }}
            className={`relative presentation-paper-sheet ${slide.paperStyle}`}
          >
            {hasWordContent && (
              <div
                style={{
                  paddingTop: `${gridMetrics.top}px`,
                  paddingRight: `${gridMetrics.right}px`,
                  paddingBottom: `${gridMetrics.bottom}px`,
                  paddingLeft: `${gridMetrics.left}px`,
                }}
                className="absolute inset-0 overflow-hidden"
              >
                {wordBlocks.map((block, bIdx) => {
                  const firstFontSize = clampFontSize(block.runs[0]?.fontSize ?? 16);
                  const lineHeightPx = gridMetrics.isRuled
                    ? getRuledRowHeightPx(slide.paperStyle, firstFontSize, block.lineHeight || 1.5)
                    : Math.round(firstFontSize * (block.lineHeight || 1.5));
                  const prefix =
                    block.listType === 'number'
                      ? `${bIdx + 1}. `
                      : block.listType === 'bullet'
                        ? '• '
                        : '';
                  return (
                    <p
                      key={block.id || bIdx}
                      style={{
                        margin: gridMetrics.isRuled ? '0px' : '0 0 6px 0',
                        marginLeft: `${(block.indent || 0) * 28}px`,
                        textAlign: block.align || 'left',
                        lineHeight: `${lineHeightPx}px`,
                        minHeight: `${lineHeightPx}px`,
                      }}
                    >
                      {prefix && (
                        <span
                          style={{
                            fontSize: `${firstFontSize}px`,
                            color: block.runs[0]?.color || '#0f172a',
                          }}
                        >
                          {prefix}
                        </span>
                      )}
                      {block.runs.map((run, rIdx) => (
                        <span
                          key={rIdx}
                          style={{
                            fontFamily: getKhmerFontCss(run.fontFamily || 'khmer-battambang'),
                            fontSize: `${clampFontSize(run.fontSize || 16)}px`,
                            color: run.color || '#0f172a',
                            fontWeight: run.bold ? 700 : 400,
                            fontStyle: run.italic ? 'italic' : 'normal',
                            textDecoration: run.underline ? 'underline' : 'none',
                          }}
                        >
                          {run.text}
                        </span>
                      ))}
                    </p>
                  );
                })}
              </div>
            )}

            {elements.length > 0 && (
              <PaperElementsOverlay
                elements={elements}
                interactive={false}
                addTextOnClick={false}
                selectedId={null}
                paperZoom={scale}
                onSelect={NOOP_SELECT}
                onAddTextBoxAt={NOOP_ADD_TEXT}
                onChangeElement={NOOP_CHANGE_EL}
                onDeleteElement={NOOP_DELETE_EL}
              />
            )}

            {inkDataUrl && (
              <img
                src={inkDataUrl}
                alt=""
                draggable={false}
                className="absolute inset-0 w-full h-full object-fill pointer-events-none"
              />
            )}
          </div>
        </div>
      </div>
    );
  }
);

SlideMiniPreview.displayName = 'SlideMiniPreview';

export const PenSlideshowModal: React.FC<PenSlideshowModalProps> = ({
  open,
  slides,
  initialIndex,
  loading = false,
  onClose,
  onSyncSlideInk,
  onSyncSlideWordBlocks,
  onSyncSlideElements,
  onSyncQuestionText,
}) => {
  const [viewMode, setViewMode] = useState<PresentationViewMode>('preview');
  const [slideIdx, setSlideIdx] = useState<number>(initialIndex);
  const [direction, setDirection] = useState<SlideDirection>('next');
  const [animSeq, setAnimSeq] = useState<number>(0);
  const [transition, setTransition] = useState<SlideshowTransition>('slide');
  const [durationMs, setDurationMs] = useState<number>(550);
  const [autoPlay, setAutoPlay] = useState<boolean>(false);
  const [intervalSec, setIntervalSec] = useState<number>(5);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [hideChrome, setHideChrome] = useState<boolean>(false);
  const [showNextPreview, setShowNextPreview] = useState<boolean>(true);

  // Interactive Presentation Tools
  const [presentTool, setPresentTool] = useState<PresentationTool>('pointer');
  const [pointerStyle, setPointerStyle] = useState<BigPointerStyle>('laser');
  const [pointerSize, setPointerSize] = useState<BigPointerSize>('lg');
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number } | null>(null);
  const [ripples, setRipples] = useState<PointerRipple[]>([]);

  // Pen / Highlighter / Eraser / Word options
  const [inkColor, setInkColor] = useState<string>('#dc2626');
  const [highlightColor, setHighlightColor] = useState<string>('#fde047');
  const [inkWidth, setInkWidth] = useState<number>(4);
  const [eraserWidth, setEraserWidth] = useState<number>(26);
  const [wordFontSize, setWordFontSize] = useState<number>(18);
  const [wordColor, setWordColor] = useState<string>('#0f172a');
  const [selectedElId, setSelectedElId] = useState<string | null>(null);

  // Inline slide question-title editing
  const [editingHeaderQId, setEditingHeaderQId] = useState<string | null>(null);
  const [headerDraftText, setHeaderDraftText] = useState<string>('');

  // Live per-slide edits mirrored inside the presentation session
  const [inkMap, setInkMap] = useState<Record<string, string>>({});
  const [wordMap, setWordMap] = useState<Record<string, WordParagraphBlock[]>>({});
  const [elementsMap, setElementsMap] = useState<Record<string, PaperElement[]>>({});
  const [questionTextMap, setQuestionTextMap] = useState<Record<string, string>>({});
  const [undoCounts, setUndoCounts] = useState<Record<string, number>>({});

  // Stage & Preview Showcase measurements for crisp scaling on mobile, tablet, and desktop
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 1200,
    height: 760,
  });
  const [previewBoxSize, setPreviewBoxSize] = useState<{ width: number; height: number }>({
    width: 560,
    height: 360,
  });

  const modalRootRef = useRef<HTMLDivElement | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const previewShowcaseRef = useRef<HTMLDivElement | null>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const wordEditorRef = useRef<PaperWordEditorHandle | null>(null);

  // Fast in-memory ImageData undo stack (0ms undo, no PNG re-encoding per stroke)
  const undoStacksRef = useRef<Record<string, ImageData[]>>({});
  const hydratedSessionRef = useRef<boolean>(false);
  const loadedSlideKeyRef = useRef<string | null>(null);
  const inkSyncTimerRef = useRef<number | null>(null);
  const pendingInkSyncRef = useRef<PendingInkSync | null>(null);

  const activeStrokeRef = useRef<{
    pointerId: number;
    lastX: number;
    lastY: number;
    midX: number;
    midY: number;
    slideKey: string;
    questionId: string;
    pageIndex: number;
  } | null>(null);
  const rippleIdRef = useRef<number>(1);
  const touchStartXRef = useRef<number | null>(null);

  // Flush any debounced ink export synchronously before slide switch, preview switch, or modal close
  const flushPendingInkSync = useCallback(() => {
    if (inkSyncTimerRef.current !== null) {
      window.clearTimeout(inkSyncTimerRef.current);
      inkSyncTimerRef.current = null;
    }
    const pending = pendingInkSyncRef.current;
    pendingInkSyncRef.current = null;
    if (!pending) return;
    const canvas = inkCanvasRef.current;
    if (!canvas || canvas.width === 0 || canvas.height === 0) return;
    if (loadedSlideKeyRef.current !== pending.slideKey) return;
    try {
      const dataUrl = canvas.toDataURL('image/png');
      setInkMap((prev) => ({ ...prev, [pending.slideKey]: dataUrl }));
      onSyncSlideInk?.(pending.questionId, pending.pageIndex, dataUrl);
    } catch {
      // Ignore canvas export failures
    }
  }, [onSyncSlideInk]);

  const scheduleCanvasInkSync = useCallback(
    (slideKey: string, questionId: string, pageIndex: number) => {
      pendingInkSyncRef.current = { slideKey, questionId, pageIndex };
      if (inkSyncTimerRef.current !== null) {
        window.clearTimeout(inkSyncTimerRef.current);
      }
      inkSyncTimerRef.current = window.setTimeout(() => {
        inkSyncTimerRef.current = null;
        flushPendingInkSync();
      }, INK_SYNC_DEBOUNCE_MS);
    },
    [flushPendingInkSync]
  );

  // Reset session refs when modal closes
  useEffect(() => {
    if (!open) {
      hydratedSessionRef.current = false;
      loadedSlideKeyRef.current = null;
      if (inkSyncTimerRef.current !== null) {
        window.clearTimeout(inkSyncTimerRef.current);
        inkSyncTimerRef.current = null;
      }
      pendingInkSyncRef.current = null;
      undoStacksRef.current = {};
    }
  }, [open]);

  // Cleanup debounce timer on unmount
  useEffect(() => {
    return () => {
      if (inkSyncTimerRef.current !== null) {
        window.clearTimeout(inkSyncTimerRef.current);
      }
    };
  }, []);

  // Hydrate once per open session
  useEffect(() => {
    if (!open || loading || hydratedSessionRef.current) return;
    hydratedSessionRef.current = true;
    const clamped = Math.max(0, Math.min(Math.max(0, slides.length - 1), initialIndex));
    setViewMode('preview');
    setSlideIdx(clamped);
    setDirection('next');
    setAnimSeq((prev) => prev + 1);
    setAutoPlay(false);
    setHideChrome(false);
    setPresentTool('pointer');
    setSelectedElId(null);
    setEditingHeaderQId(null);
    setPointerPos(null);

    const nextInk: Record<string, string> = {};
    const nextWords: Record<string, WordParagraphBlock[]> = {};
    const nextEls: Record<string, PaperElement[]> = {};
    const nextQTexts: Record<string, string> = {};
    for (const s of slides) {
      if (s.drawingDataUrl) nextInk[s.meta.key] = s.drawingDataUrl;
      nextWords[s.meta.key] = s.wordBlocks;
      nextEls[s.meta.key] = s.elements;
      nextQTexts[s.meta.questionId] = s.meta.questionText;
    }
    setInkMap(nextInk);
    setWordMap(nextWords);
    setElementsMap(nextEls);
    setQuestionTextMap(nextQTexts);
    undoStacksRef.current = {};
    loadedSlideKeyRef.current = null;
    setUndoCounts({});
  }, [open, loading, initialIndex, slides]);

  const activeSlide = slides[slideIdx];
  const nextSlideIdx = slides.length > 1 ? stepSlideIndex(slideIdx, 1, slides.length, true) : 0;
  const nextSlide = slides.length > 1 ? slides[nextSlideIdx] : undefined;

  const activeKey = activeSlide?.meta.key ?? '';
  const activeWordBlocks = useMemo(() => {
    if (!activeSlide) return [];
    return wordMap[activeSlide.meta.key] ?? activeSlide.wordBlocks;
  }, [activeSlide, wordMap]);

  const activeElements = useMemo(() => {
    if (!activeSlide) return [];
    return elementsMap[activeSlide.meta.key] ?? activeSlide.elements;
  }, [activeSlide, elementsMap]);

  const activeQuestionText = activeSlide
    ? (questionTextMap[activeSlide.meta.questionId] ?? activeSlide.meta.questionText)
    : '';

  const activeInkDataUrl = activeSlide
    ? (inkMap[activeSlide.meta.key] ?? activeSlide.drawingDataUrl)
    : undefined;

  // Measure preview showcase box dynamically for crisp mobile/tablet/desktop preview sizing
  useEffect(() => {
    if (!open || viewMode !== 'preview') return;
    const node = previewShowcaseRef.current;
    if (!node) return;
    const updateBox = () => {
      const rect = node.getBoundingClientRect();
      if (rect.width > 40 && rect.height > 40) {
        setPreviewBoxSize({
          width: Math.max(200, Math.round(rect.width - 24)),
          height: Math.max(160, Math.round(rect.height - 24)),
        });
      }
    };
    updateBox();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => updateBox());
      observer.observe(node);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', updateBox);
    return () => window.removeEventListener('resize', updateBox);
  }, [open, viewMode, slideIdx]);

  // Measure live stage dynamically for edge-to-edge full-screen scaling
  useEffect(() => {
    if (!open || viewMode !== 'present') return;
    const node = stageContainerRef.current;
    if (!node) return;

    const updateSize = () => {
      const rect = node.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => updateSize());
      observer.observe(node);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, [open, viewMode, hideChrome, showNextPreview]);

  // Hydrate ink canvas ONLY when entering 'present' or switching slides (not after self-drawn strokes)
  useEffect(() => {
    if (!open || viewMode !== 'present' || !activeSlide) {
      loadedSlideKeyRef.current = null;
      return;
    }
    const slideKey = activeSlide.meta.key;
    if (loadedSlideKeyRef.current === slideKey) return;

    const canvas = inkCanvasRef.current;
    if (!canvas) return;
    const w = Math.max(400, Math.round(activeSlide.logicalWidth));
    const h = Math.max(300, Math.round(activeSlide.logicalHeight));
    const backingScale = 2;
    if (canvas.width !== w * backingScale || canvas.height !== h * backingScale) {
      canvas.width = w * backingScale;
      canvas.height = h * backingScale;
    }
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    loadedSlideKeyRef.current = slideKey;
    let cancelled = false;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    ctx.setTransform(backingScale, 0, 0, backingScale, 0, 0);

    if (activeInkDataUrl) {
      const img = new Image();
      img.onload = () => {
        if (cancelled || loadedSlideKeyRef.current !== slideKey) return;
        const target = inkCanvasRef.current;
        const tCtx = target?.getContext('2d', { willReadFrequently: true });
        if (!target || !tCtx) return;
        tCtx.save();
        tCtx.setTransform(1, 0, 0, 1, 0, 0);
        tCtx.clearRect(0, 0, target.width, target.height);
        tCtx.drawImage(img, 0, 0, target.width, target.height);
        tCtx.restore();
        tCtx.setTransform(backingScale, 0, 0, backingScale, 0, 0);
      };
      img.src = activeInkDataUrl;
    }
    return () => {
      cancelled = true;
    };
  }, [open, viewMode, activeSlide, activeInkDataUrl]);

  const goStep = useCallback(
    (delta: number) => {
      if (slides.length <= 1) return;
      flushPendingInkSync();
      setSelectedElId(null);
      setEditingHeaderQId(null);
      setDirection(delta >= 0 ? 'next' : 'prev');
      setSlideIdx((prev) => stepSlideIndex(prev, delta, slides.length, true));
      setAnimSeq((prev) => prev + 1);
    },
    [slides.length, flushPendingInkSync]
  );

  const jumpToSlide = (targetIdx: number) => {
    if (targetIdx < 0 || targetIdx >= slides.length) return;
    if (targetIdx === slideIdx) return;
    flushPendingInkSync();
    setSelectedElId(null);
    setEditingHeaderQId(null);
    setDirection(targetIdx > slideIdx ? 'next' : 'prev');
    setSlideIdx(targetIdx);
    setAnimSeq((prev) => prev + 1);
  };

  const switchToPreviewMode = () => {
    flushPendingInkSync();
    setViewMode('preview');
  };

  const enterFullscreenPresentation = useCallback(
    async (startAtIdx?: number) => {
      if (typeof startAtIdx === 'number' && startAtIdx >= 0 && startAtIdx < slides.length) {
        flushPendingInkSync();
        setSlideIdx(startAtIdx);
        setAnimSeq((prev) => prev + 1);
      }
      setViewMode('present');
      setHideChrome(false);
      try {
        if (!document.fullscreenElement && modalRootRef.current?.requestFullscreen) {
          await modalRootRef.current.requestFullscreen();
        }
      } catch {
        // Fallback cleanly to full-viewport stage if iframe blocks Fullscreen API
      }
    },
    [slides.length, flushPendingInkSync]
  );

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement && modalRootRef.current?.requestFullscreen) {
        await modalRootRef.current.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if iframe restricts Fullscreen API
    }
  }, []);

  const handleCloseModal = useCallback(async () => {
    flushPendingInkSync();
    if (document.fullscreenElement && document.exitFullscreen) {
      try {
        await document.exitFullscreen();
      } catch {
        // Ignore fullscreen exit errors
      }
    }
    onClose();
  }, [flushPendingInkSync, onClose]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Auto-play timer (only advances when not actively typing or drawing)
  useEffect(() => {
    if (!open || !autoPlay || slides.length <= 1) return;
    const ms = clampSlideIntervalSec(intervalSec) * 1000;
    const timer = window.setInterval(() => {
      if (!isEditableElementFocused() && !activeStrokeRef.current) {
        goStep(1);
      }
    }, ms);
    return () => window.clearInterval(timer);
  }, [open, autoPlay, intervalSec, slides.length, goStep]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingHeaderQId) {
          setEditingHeaderQId(null);
          return;
        }
        if (isEditableElementFocused()) {
          (document.activeElement as HTMLElement | null)?.blur();
          return;
        }
        void handleCloseModal();
        return;
      }

      if (isEditableElementFocused()) return;

      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault();
        goStep(1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        goStep(-1);
      } else if (viewMode === 'present') {
        const lower = e.key.toLowerCase();
        if (lower === 'p') setPresentTool('pointer');
        else if (lower === 't') setPresentTool('text');
        else if (lower === 'b') setPresentTool('pen');
        else if (lower === 'e') setPresentTool('eraser');
        else if (lower === 'h') setHideChrome((prev) => !prev);
        else if (lower === 'n') setShowNextPreview((prev) => !prev);
        else if (lower === 'f') void handleToggleFullscreen();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, viewMode, editingHeaderQId, goStep, handleCloseModal, handleToggleFullscreen]);

  // Capture synchronous ImageData snapshot before modifying ink
  const pushUndoSnapshot = useCallback((slideKey: string) => {
    const canvas = inkCanvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !ctx || canvas.width === 0 || canvas.height === 0) return;
    try {
      const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const prevList = undoStacksRef.current[slideKey] || [];
      const nextList = [...prevList.slice(-(MAX_INK_UNDO_STEPS - 1)), snap];
      undoStacksRef.current[slideKey] = nextList;
      setUndoCounts((prev) => ({ ...prev, [slideKey]: nextList.length }));
    } catch {
      // Ignore snapshot errors
    }
  }, []);

  const handleUndoInk = () => {
    if (!activeSlide) return;
    const key = activeSlide.meta.key;
    const stack = undoStacksRef.current[key] || [];
    if (stack.length === 0) return;
    const prevImageData = stack[stack.length - 1];
    const nextStack = stack.slice(0, -1);
    undoStacksRef.current[key] = nextStack;
    setUndoCounts((prev) => ({ ...prev, [key]: nextStack.length }));

    const canvas = inkCanvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !ctx) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.putImageData(prevImageData, 0, 0);
    ctx.restore();
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    scheduleCanvasInkSync(key, activeSlide.meta.questionId, activeSlide.meta.pageIndex);
  };

  const handleClearSlideInk = () => {
    if (!activeSlide) return;
    const canvas = inkCanvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !ctx) return;
    pushUndoSnapshot(activeSlide.meta.key);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    scheduleCanvasInkSync(
      activeSlide.meta.key,
      activeSlide.meta.questionId,
      activeSlide.meta.pageIndex
    );
  };

  // Word & Element Live Sync Handlers
  const handleWordBlocksChange = useCallback(
    (next: WordParagraphBlock[]) => {
      if (!activeSlide) return;
      const key = activeSlide.meta.key;
      setWordMap((prev) => ({ ...prev, [key]: next }));
      onSyncSlideWordBlocks?.(activeSlide.meta.questionId, activeSlide.meta.pageIndex, next);
    },
    [activeSlide, onSyncSlideWordBlocks]
  );

  const handleElementsChange = useCallback(
    (updated: PaperElement) => {
      if (!activeSlide) return;
      const key = activeSlide.meta.key;
      const currentList = elementsMap[key] ?? activeSlide.elements;
      const nextList = currentList.map((el) => (el.id === updated.id ? updated : el));
      setElementsMap((prev) => ({ ...prev, [key]: nextList }));
      onSyncSlideElements?.(activeSlide.meta.questionId, activeSlide.meta.pageIndex, nextList);
    },
    [activeSlide, elementsMap, onSyncSlideElements]
  );

  const handleDeleteSlideElement = useCallback(
    (elId: string) => {
      if (!activeSlide) return;
      const key = activeSlide.meta.key;
      const currentList = elementsMap[key] ?? activeSlide.elements;
      const nextList = currentList.filter((el) => el.id !== elId);
      setElementsMap((prev) => ({ ...prev, [key]: nextList }));
      if (selectedElId === elId) setSelectedElId(null);
      onSyncSlideElements?.(activeSlide.meta.questionId, activeSlide.meta.pageIndex, nextList);
    },
    [activeSlide, elementsMap, selectedElId, onSyncSlideElements]
  );

  const handleAddSlideTextBox = () => {
    if (!activeSlide) return;
    const key = activeSlide.meta.key;
    const currentList = elementsMap[key] ?? activeSlide.elements;
    const nextBox: PaperTextBoxElement = createTextBoxElement({
      x: Math.round(activeSlide.logicalWidth * 0.16),
      y: Math.round(activeSlide.logicalHeight * 0.2),
      fontSize: wordFontSize,
      color: wordColor,
      text: 'សរសេរអក្សរទីនេះ...',
    });
    const nextList = [...currentList, nextBox];
    setElementsMap((prev) => ({ ...prev, [key]: nextList }));
    setSelectedElId(nextBox.id);
    setPresentTool('text');
    onSyncSlideElements?.(activeSlide.meta.questionId, activeSlide.meta.pageIndex, nextList);
  };

  const handleSaveHeaderQuestionText = () => {
    if (!activeSlide) return;
    const trimmed = headerDraftText.trim();
    if (!trimmed) {
      setEditingHeaderQId(null);
      return;
    }
    const qId = activeSlide.meta.questionId;
    setQuestionTextMap((prev) => ({ ...prev, [qId]: trimmed }));
    onSyncQuestionText?.(qId, trimmed);
    setEditingHeaderQId(null);
  };

  // Interactive Canvas Stroke Handlers (Pen / Highlighter / Eraser)
  const isDrawingTool =
    presentTool === 'pen' || presentTool === 'highlighter' || presentTool === 'eraser';

  const getCanvasLogicalPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = inkCanvasRef.current;
    if (!canvas || !activeSlide) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = activeSlide.logicalWidth / Math.max(1, rect.width);
    const scaleY = activeSlide.logicalHeight / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handleInkPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingTool || !activeSlide) return;
    e.stopPropagation();
    const canvas = inkCanvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !ctx) return;

    canvas.setPointerCapture(e.pointerId);
    pushUndoSnapshot(activeSlide.meta.key);

    const pt = getCanvasLogicalPoint(e);
    activeStrokeRef.current = {
      pointerId: e.pointerId,
      lastX: pt.x,
      lastY: pt.y,
      midX: pt.x,
      midY: pt.y,
      slideKey: activeSlide.meta.key,
      questionId: activeSlide.meta.questionId,
      pageIndex: activeSlide.meta.pageIndex,
    };

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (presentTool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(0,0,0,1)';
      ctx.lineWidth = eraserWidth;
    } else if (presentTool === 'highlighter') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.32;
      ctx.strokeStyle = highlightColor;
      ctx.lineWidth = Math.max(18, inkWidth * 4);
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = inkWidth;
    }
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineTo(pt.x + 0.01, pt.y + 0.01);
    ctx.stroke();
    ctx.restore();
  };

  const handleInkPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const stroke = activeStrokeRef.current;
    if (!stroke || stroke.pointerId !== e.pointerId) return;
    const canvas = inkCanvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !ctx) return;

    const pt = getCanvasLogicalPoint(e);
    const nextMidX = (stroke.lastX + pt.x) / 2;
    const nextMidY = (stroke.lastY + pt.y) / 2;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (presentTool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(0,0,0,1)';
      ctx.lineWidth = eraserWidth;
    } else if (presentTool === 'highlighter') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.32;
      ctx.strokeStyle = highlightColor;
      ctx.lineWidth = Math.max(18, inkWidth * 4);
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = inkWidth;
    }
    ctx.beginPath();
    ctx.moveTo(stroke.midX, stroke.midY);
    ctx.quadraticCurveTo(stroke.lastX, stroke.lastY, nextMidX, nextMidY);
    ctx.stroke();
    ctx.restore();

    stroke.lastX = pt.x;
    stroke.lastY = pt.y;
    stroke.midX = nextMidX;
    stroke.midY = nextMidY;
  };

  const handleInkPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const stroke = activeStrokeRef.current;
    if (!stroke || stroke.pointerId !== e.pointerId) return;
    activeStrokeRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if capture already released
    }
    scheduleCanvasInkSync(stroke.slideKey, stroke.questionId, stroke.pageIndex);
  };

  // Big Pointer Stage Tracking
  const updateBigPointerFromEvent = (e: React.PointerEvent<HTMLDivElement>) => {
    if (presentTool !== 'pointer' || viewMode !== 'present') return;
    const container = stageContainerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    setPointerPos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  };

  const spawnPointerRipple = (e: React.PointerEvent<HTMLDivElement>) => {
    if (presentTool !== 'pointer' || viewMode !== 'present') return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, select, textarea')) return;
    const container = stageContainerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setPointerPos({ x, y });
    const id = rippleIdRef.current++;
    setRipples((prev) => [...prev.slice(-4), { id, x, y }]);
    window.setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id));
    }, 520);
  };

  if (!open) return null;

  const animClass = getSlideTransitionClass(transition, direction);
  const pointerPx = getBigPointerPixelSize(pointerSize);
  const activeSlideTotalW = activeSlide ? Math.max(400, Math.round(activeSlide.logicalWidth)) : 800;
  const activeSlideBodyH = activeSlide ? Math.max(300, Math.round(activeSlide.logicalHeight)) : 560;
  const activeSlideTotalH = activeSlideBodyH + SLIDE_HEADER_HEIGHT;
  const stagePaddingPx = stageSize.width < 640 ? 8 : hideChrome ? 10 : 20;
  const stageScale = computePresentationStageScale(
    stageSize.width,
    stageSize.height,
    activeSlideTotalW,
    activeSlideTotalH,
    stagePaddingPx
  );
  const activeUndoCount = activeKey ? undoCounts[activeKey] || 0 : 0;

  return (
    <div
      ref={modalRootRef}
      role="dialog"
      aria-modal="true"
      aria-label="មជ្ឈមណ្ឌលបទបង្ហាញស្លាយ"
      data-testid="pen-slideshow-modal"
      data-view-mode={viewMode}
      className="fixed inset-0 z-50 bg-slate-950 text-slate-100 flex flex-col select-none overflow-hidden"
    >
      {/* Slim Single-Row Header */}
      {(!hideChrome || viewMode === 'preview') && (
        <header className="h-10 sm:h-12 px-2.5 sm:px-5 bg-slate-900/95 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
          {/* Left Identity / Slide Counter */}
          <div className="flex items-center gap-2 min-w-0">
            {viewMode === 'present' ? (
              <button
                type="button"
                onClick={switchToPreviewMode}
                title="ត្រឡប់ទៅផ្ទាំងមើលស្លាយជាមុន"
                aria-label="ត្រឡប់ទៅផ្ទាំងមើលស្លាយជាមុន"
                className="min-h-[34px] sm:min-h-[36px] px-2 sm:px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
              >
                <LayoutGrid className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
                <span className="hidden sm:inline">មើលជាមុន</span>
              </button>
            ) : (
              <div className="p-1.5 rounded-lg bg-indigo-600/20 text-indigo-300 border border-indigo-500/30 shrink-0">
                <Presentation className="w-4 h-4" />
              </div>
            )}

            <div className="min-w-0">
              {viewMode === 'preview' ? (
                <div className="flex items-center gap-2 min-w-0">
                  <h2 className="text-xs sm:text-sm font-bold truncate">
                    <span className="sm:hidden">បទបង្ហាញស្លាយ</span>
                    <span className="hidden sm:inline">
                      មើលស្លាយជាមុនពេលភ្ជាប់បទបង្ហាញ (Presentation Preview)
                    </span>
                  </h2>
                </div>
              ) : (
                activeSlide && (
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs sm:text-sm font-bold text-white tabular-nums whitespace-nowrap">
                      ស្លាយ {slideIdx + 1}/{slides.length}
                    </span>
                    <span className="hidden md:inline text-xs text-slate-400 truncate tabular-nums">
                      · {activeSlide.meta.workspaceMode === 'general' ? 'ផ្នែកទី' : 'លំហាត់ទី'}{' '}
                      {activeSlide.meta.questionIndex + 1} · {activeSlide.meta.subject}
                    </span>
                  </div>
                )
              )}
            </div>
          </div>

          {/* Right Compact Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            {viewMode === 'preview' ? (
              <div className="flex items-center gap-1 bg-slate-800 border border-slate-700 p-0.5 rounded-xl">
                <button
                  type="button"
                  onClick={() => setViewMode('preview')}
                  className="px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 bg-indigo-600 text-white shadow-sm whitespace-nowrap shrink-0"
                >
                  <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                  <span>មើលជាមុន</span>
                </button>
                <button
                  type="button"
                  onClick={() => void enterFullscreenPresentation()}
                  className="px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 text-slate-200 hover:bg-slate-700 transition whitespace-nowrap shrink-0"
                >
                  <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                  <span>បញ្ចាំង</span>
                </button>
              </div>
            ) : (
              <>
                {/* Auto-play quick button */}
                <button
                  type="button"
                  onClick={() => setAutoPlay((prev) => !prev)}
                  disabled={slides.length <= 1}
                  aria-pressed={autoPlay}
                  title={autoPlay ? 'ផ្អាកការប្តូរស្វ័យប្រវត្តិ' : 'ប្តូរស្លាយស្វ័យប្រវត្តិ'}
                  className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-bold flex items-center gap-1 transition disabled:opacity-40 whitespace-nowrap shrink-0 ${
                    autoPlay
                      ? 'bg-emerald-600 border-emerald-500 text-white'
                      : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  {autoPlay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span className="hidden md:inline">
                    {autoPlay ? 'ផ្អាក' : `${intervalSec}s`}
                  </span>
                </button>

                {/* Next-Slide Preview Toggle (tablet/desktop) */}
                <button
                  type="button"
                  onClick={() => setShowNextPreview((prev) => !prev)}
                  aria-pressed={showNextPreview}
                  title="បង្ហាញ ឬលាក់ផ្ទាំងមើលស្លាយបន្ទាប់ (N)"
                  className={`hidden sm:flex min-h-[34px] px-2.5 rounded-lg border text-xs font-semibold items-center gap-1.5 transition whitespace-nowrap shrink-0 ${
                    showNextPreview
                      ? 'bg-indigo-600/25 border-indigo-500/50 text-indigo-200'
                      : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {showNextPreview ? (
                    <Eye className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="hidden lg:inline">ស្លាយបន្ទាប់</span>
                </button>

                {/* Hide Chrome Toggle */}
                <button
                  type="button"
                  onClick={() => setHideChrome(true)}
                  title="លាក់របារឧបករណ៍ (H)"
                  aria-label="លាក់របារឧបករណ៍"
                  className="min-h-[34px] px-2 sm:px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1 transition whitespace-nowrap shrink-0"
                >
                  <Minimize2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden md:inline">លាក់របារ</span>
                </button>

                {/* Native Fullscreen */}
                <button
                  type="button"
                  onClick={() => void handleToggleFullscreen()}
                  aria-label={isFullscreen ? 'ចាកចេញពីពេញអេក្រង់' : 'បើកពេញអេក្រង់'}
                  title={isFullscreen ? 'ចាកចេញពីពេញអេក្រង់ (F)' : 'ពេញអេក្រង់ (F)'}
                  className="hidden sm:flex min-h-[34px] w-9 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 items-center justify-center transition shrink-0"
                >
                  {isFullscreen ? (
                    <Minimize2 className="w-4 h-4" />
                  ) : (
                    <Maximize2 className="w-4 h-4" />
                  )}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => void handleCloseModal()}
              aria-label="បិទការបញ្ចាំងស្លាយ"
              className="min-h-[34px] px-2.5 sm:px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1 transition whitespace-nowrap shrink-0"
            >
              <X className="w-4 h-4 shrink-0" />
              <span>បិទ</span>
            </button>
          </div>
        </header>
      )}

      {/* ==================== PRESENTATION PREVIEW MODE ==================== */}
      {viewMode === 'preview' && (
        <div
          data-testid="presentation-preview-pane"
          className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-12 gap-3 sm:gap-4 p-3 sm:p-5 overflow-y-auto md:overflow-hidden bg-slate-950"
        >
          {loading ? (
            <div className="md:col-span-12 flex items-center justify-center py-20 text-sm font-semibold text-slate-300">
              កំពុងរៀបចំស្លាយសម្រាប់មើលជាមុន...
            </div>
          ) : !activeSlide ? (
            <div className="md:col-span-12 flex items-center justify-center py-20 text-sm font-semibold text-slate-300">
              គ្មានស្លាយសម្រាប់បង្ហាញទេ
            </div>
          ) : (
            <>
              {/* Left Showcase (7 cols on tablet, 8 cols on desktop) */}
              <div className="md:col-span-7 lg:col-span-8 flex flex-col gap-3 shrink-0 md:shrink md:min-h-0 md:overflow-y-auto">
                <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3 sm:p-4 flex flex-col gap-3">
                  {/* Showcase Action Bar */}
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <div className="text-xs text-slate-300 font-semibold tabular-nums truncate">
                        ស្លាយទី {slideIdx + 1} / {slides.length} ·{' '}
                        {activeSlide.meta.workspaceMode === 'general' ? 'ផ្នែកទី' : 'លំហាត់ទី'}{' '}
                        {activeSlide.meta.questionIndex + 1} · {activeSlide.meta.subject}
                      </div>
                      <div className="flex items-center gap-1 shrink-0 lg:hidden">
                        <button
                          type="button"
                          onClick={() => goStep(-1)}
                          disabled={slides.length <= 1}
                          aria-label="ស្លាយមុន"
                          className="min-h-[36px] min-w-[36px] px-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold flex items-center justify-center"
                        >
                          <ChevronLeft className="w-4 h-4 shrink-0" />
                        </button>
                        <button
                          type="button"
                          onClick={() => goStep(1)}
                          disabled={slides.length <= 1}
                          aria-label="ស្លាយបន្ទាប់"
                          className="min-h-[36px] min-w-[36px] px-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold flex items-center justify-center"
                        >
                          <ChevronRight className="w-4 h-4 shrink-0" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 lg:justify-end">
                      <button
                        type="button"
                        onClick={() => goStep(-1)}
                        disabled={slides.length <= 1}
                        className="hidden lg:flex min-h-[40px] px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold items-center gap-1 whitespace-nowrap shrink-0"
                      >
                        <ChevronLeft className="w-4 h-4 shrink-0" />
                        <span>ស្លាយមុន</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => goStep(1)}
                        disabled={slides.length <= 1}
                        className="hidden lg:flex min-h-[40px] px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold items-center gap-1 whitespace-nowrap shrink-0"
                      >
                        <span>ស្លាយបន្ទាប់</span>
                        <ChevronRight className="w-4 h-4 shrink-0" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void enterFullscreenPresentation(slideIdx)}
                        className="w-full lg:w-auto min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-lg transition whitespace-nowrap shrink-0"
                      >
                        <Play className="w-4 h-4 fill-current shrink-0" />
                        <span>ចាប់ផ្តើមបញ្ចាំងពេញអេក្រង់</span>
                      </button>
                    </div>
                  </div>

                  {/* Crisp DOM Preview Showcase */}
                  <div
                    ref={previewShowcaseRef}
                    className="relative bg-slate-950/90 border border-slate-800 rounded-xl p-3 flex items-center justify-center h-[220px] sm:h-[320px] lg:h-[380px] overflow-hidden"
                  >
                    <SlideMiniPreview
                      slide={activeSlide}
                      questionText={activeQuestionText}
                      wordBlocks={activeWordBlocks}
                      elements={activeElements}
                      inkDataUrl={activeInkDataUrl}
                      boxWidth={previewBoxSize.width}
                      boxHeight={previewBoxSize.height}
                      className="shadow-2xl border border-slate-700/70"
                    />
                  </div>

                  {/* Organized Presentation Settings Bar */}
                  <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 pt-1 border-t border-slate-800/80">
                    <label className="flex items-center gap-1.5 text-xs text-slate-300 bg-slate-800/90 px-2.5 py-2 rounded-xl border border-slate-700 min-w-0">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <select
                        aria-label="ប្រភេទចលនាស្លាយ"
                        value={transition}
                        onChange={(e) => {
                          setTransition(e.target.value as SlideshowTransition);
                          setAnimSeq((prev) => prev + 1);
                        }}
                        className="bg-transparent text-xs font-semibold text-white outline-none cursor-pointer w-full min-w-0"
                      >
                        {SLIDESHOW_TRANSITIONS.map((opt) => (
                          <option key={opt.id} value={opt.id} className="bg-slate-900 text-white">
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    <select
                      aria-label="ល្បឿនចលនាស្លាយ"
                      value={durationMs}
                      onChange={(e) => setDurationMs(Number(e.target.value) || 550)}
                      className="bg-slate-800/90 border border-slate-700 px-2.5 py-2 rounded-xl text-xs font-semibold text-white outline-none"
                    >
                      {SLIDESHOW_DURATIONS.map((d) => (
                        <option key={d.ms} value={d.ms} className="bg-slate-900 text-white">
                          {d.label}
                        </option>
                      ))}
                    </select>

                    <div className="col-span-2 sm:col-span-1 flex items-center justify-between gap-2 bg-slate-800/90 border border-slate-700 px-2 py-1 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setAutoPlay((prev) => !prev)}
                        disabled={slides.length <= 1}
                        aria-pressed={autoPlay}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition disabled:opacity-40 whitespace-nowrap ${
                          autoPlay ? 'bg-emerald-600 text-white' : 'text-slate-200 hover:bg-slate-700'
                        }`}
                      >
                        {autoPlay ? (
                          <Pause className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5" />
                        )}
                        <span>{autoPlay ? 'ផ្អាកស្វ័យប្រវត្តិ' : 'ប្តូរស្វ័យប្រវត្តិ'}</span>
                      </button>
                      <select
                        aria-label="រយៈពេលប្តូរស្លាយស្វ័យប្រវត្តិ"
                        value={intervalSec}
                        onChange={(e) => setIntervalSec(clampSlideIntervalSec(Number(e.target.value)))}
                        className="bg-slate-900/70 rounded-lg px-2 py-1 text-xs font-semibold text-slate-200 outline-none tabular-nums"
                      >
                        {[3, 5, 8, 12].map((sec) => (
                          <option key={sec} value={sec} className="bg-slate-900 text-white">
                            {sec}s
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Next Slide Preview Strip */}
                {nextSlide && (
                  <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-2.5 sm:p-3 flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                      <SlideMiniPreview
                        slide={nextSlide}
                        questionText={
                          questionTextMap[nextSlide.meta.questionId] ?? nextSlide.meta.questionText
                        }
                        wordBlocks={wordMap[nextSlide.meta.key] ?? nextSlide.wordBlocks}
                        elements={elementsMap[nextSlide.meta.key] ?? nextSlide.elements}
                        inkDataUrl={inkMap[nextSlide.meta.key] ?? nextSlide.drawingDataUrl}
                        boxWidth={78}
                        boxHeight={54}
                        className="border border-slate-700"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-indigo-300 tabular-nums">
                          ស្លាយបន្ទាប់ #{nextSlideIdx + 1}
                        </div>
                        <p className="text-xs text-slate-300 truncate mt-0.5">
                          {nextSlide.meta.workspaceMode === 'general' ? 'ផ្នែកទី' : 'លំហាត់ទី'}{' '}
                          {nextSlide.meta.questionIndex + 1} · {nextSlide.meta.subject} —{' '}
                          {questionTextMap[nextSlide.meta.questionId] ??
                            nextSlide.meta.questionText}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => jumpToSlide(nextSlideIdx)}
                      className="min-h-[38px] px-2.5 sm:px-3 rounded-xl bg-slate-800 hover:bg-indigo-600 text-xs font-semibold text-slate-100 transition whitespace-nowrap shrink-0"
                    >
                      មើលស្លាយនេះ
                    </button>
                  </div>
                )}
              </div>

              {/* Right Slide Deck List (5 cols on tablet, 4 cols on desktop) */}
              <div className="md:col-span-5 lg:col-span-4 bg-slate-900/95 border border-slate-800 rounded-2xl p-3 sm:p-4 flex flex-col gap-2.5 shrink-0 md:shrink md:min-h-0 md:overflow-hidden">
                <div className="flex items-center justify-between gap-2 shrink-0">
                  <h3 className="text-xs sm:text-sm font-bold text-slate-200 tabular-nums">
                    បញ្ជីស្លាយទាំងអស់ ({slides.length})
                  </h3>
                  <span className="text-[11px] text-slate-400">ចុចដើម្បីជ្រើសរើស</span>
                </div>
                <div className="grid grid-cols-1 gap-2 md:overflow-y-auto md:pr-1">
                  {slides.map((s, idx) => {
                    const selected = idx === slideIdx;
                    const sInk = inkMap[s.meta.key] ?? s.drawingDataUrl;
                    const sWords = wordMap[s.meta.key] ?? s.wordBlocks;
                    const sEls = elementsMap[s.meta.key] ?? s.elements;
                    const sQText = questionTextMap[s.meta.questionId] ?? s.meta.questionText;
                    const hasInk = Boolean(sInk);
                    const hasText = wordBlocksHaveContent(sWords);
                    return (
                      <div
                        key={s.meta.key}
                        className={`rounded-xl border p-2 transition flex items-center gap-2.5 ${
                          selected
                            ? 'bg-indigo-950/60 border-indigo-500 ring-1 ring-indigo-500/40'
                            : 'bg-slate-800/70 border-slate-700/80 hover:border-slate-500'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => jumpToSlide(idx)}
                          className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
                        >
                          <div className="relative shrink-0">
                            <SlideMiniPreview
                              slide={s}
                              questionText={sQText}
                              wordBlocks={sWords}
                              elements={sEls}
                              inkDataUrl={sInk}
                              boxWidth={78}
                              boxHeight={54}
                              className="border border-slate-700"
                            />
                            <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-slate-900/90 text-[10px] font-bold text-white tabular-nums">
                              {idx + 1}
                            </span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-white truncate tabular-nums">
                              {formatSlideshowItemBadge(
                                idx,
                                s.meta.questionIndex,
                                s.meta.workspaceMode
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">{sQText}</div>
                            {(hasInk || hasText) && (
                              <div className="text-[10px] text-emerald-400 mt-0.5">
                                {hasText && hasInk
                                  ? 'មានអក្សរ · គំនូស'
                                  : hasText
                                    ? 'មានអក្សរ Word'
                                    : 'មានគំនូសប៊ិក'}
                              </div>
                            )}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => void enterFullscreenPresentation(idx)}
                          title={`ចាប់ផ្តើមបញ្ចាំងពីស្លាយទី ${idx + 1}`}
                          className="min-h-[38px] px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold whitespace-nowrap shrink-0"
                        >
                          បញ្ចាំង
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ==================== LIVE FULL PRESENTATION MODE ==================== */}
      {viewMode === 'present' && (
        <>
          {/* Fullscreen Slide Stage */}
          <div
            ref={stageContainerRef}
            data-testid="presentation-live-stage"
            onPointerMove={updateBigPointerFromEvent}
            onPointerLeave={(e) => {
              if (e.pointerType === 'mouse') {
                setPointerPos(null);
              }
            }}
            onPointerDown={spawnPointerRipple}
            onTouchStart={(e) => {
              if (presentTool === 'pointer') {
                touchStartXRef.current = e.touches[0]?.clientX ?? null;
              }
            }}
            onTouchEnd={(e) => {
              if (presentTool !== 'pointer') return;
              const startX = touchStartXRef.current;
              const endX = e.changedTouches[0]?.clientX;
              touchStartXRef.current = null;
              if (startX === null || endX === undefined) return;
              const delta = endX - startX;
              if (Math.abs(delta) > 85) {
                goStep(delta < 0 ? 1 : -1);
              }
            }}
            className={`relative flex-1 min-h-0 flex items-center justify-center overflow-hidden bg-slate-950 ${
              presentTool === 'pointer' ? 'cursor-none' : ''
            }`}
          >
            {/* Floating Restore HUD when Chrome is hidden */}
            {hideChrome && (
              <div className="absolute top-3 right-3 z-50 flex items-center gap-1.5 bg-slate-900/90 backdrop-blur-md border border-slate-700 p-1.5 rounded-xl shadow-lg">
                <button
                  type="button"
                  onClick={() => setHideChrome(false)}
                  className="min-h-[36px] px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold whitespace-nowrap"
                >
                  បង្ហាញឧបករណ៍
                </button>
                <button
                  type="button"
                  onClick={() => void handleCloseModal()}
                  aria-label="បិទការបញ្ចាំងស្លាយ"
                  className="min-h-[36px] w-9 rounded-lg bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {loading ? (
              <div className="text-sm font-semibold text-slate-300">កំពុងរៀបចំស្លាយ...</div>
            ) : !activeSlide ? (
              <div className="text-sm font-semibold text-slate-300">គ្មានស្លាយសម្រាប់បង្ហាញទេ</div>
            ) : (
              <div
                key={`${activeSlide.meta.key}-${animSeq}`}
                style={
                  {
                    width: `${Math.round(activeSlideTotalW * stageScale)}px`,
                    height: `${Math.round(activeSlideTotalH * stageScale)}px`,
                    '--slide-dur': `${durationMs}ms`,
                  } as React.CSSProperties
                }
                className={`relative shrink-0 flex items-center justify-center ${animClass}`}
              >
                <div
                  data-testid="active-slide-frame"
                  data-transition={transition}
                  data-slide-index={slideIdx}
                  style={{
                    width: `${activeSlideTotalW}px`,
                    height: `${activeSlideTotalH}px`,
                    transform: `scale(${stageScale})`,
                    transformOrigin: 'top left',
                  }}
                  className="absolute top-0 left-0 rounded-xl shadow-2xl overflow-hidden bg-white text-slate-900 border border-slate-700/60"
                >
                  {/* Slide Header (72px logical height) */}
                  <div
                    style={{ height: `${SLIDE_HEADER_HEIGHT}px` }}
                    className="px-5 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-indigo-600 truncate tabular-nums">
                        {formatPenSheetHeaderLabel(activeSlide.meta)}
                      </div>

                      {editingHeaderQId === activeSlide.meta.questionId ? (
                        <div className="flex items-center gap-1.5 mt-1">
                          <input
                            type="text"
                            autoFocus
                            value={headerDraftText}
                            onChange={(e) => setHeaderDraftText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveHeaderQuestionText();
                            }}
                            aria-label="កែអក្សរចំណងជើងសំណួរ"
                            className="flex-1 min-w-0 px-2 py-0.5 text-sm font-bold bg-white border border-indigo-400 rounded text-slate-900 outline-none"
                          />
                          <button
                            type="button"
                            onClick={handleSaveHeaderQuestionText}
                            className="px-2 py-0.5 rounded bg-emerald-600 text-white text-xs font-bold flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>រក្សាទុក</span>
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 mt-0.5">
                          <p className="text-sm font-bold text-slate-900 line-clamp-2 leading-snug">
                            {activeQuestionText}
                          </p>
                          {presentTool === 'text' && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingHeaderQId(activeSlide.meta.questionId);
                                setHeaderDraftText(activeQuestionText);
                              }}
                              title="កែសម្រួលអក្សរសំណួរ"
                              aria-label="កែសម្រួលអក្សរសំណួរ"
                              className="p-1 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 shrink-0"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Interactive Slide Paper Body */}
                  <div
                    style={{
                      width: `${activeSlideTotalW}px`,
                      height: `${activeSlideBodyH}px`,
                    }}
                    className={`relative presentation-paper-sheet ${activeSlide.paperStyle}`}
                  >
                    <PaperWordEditor
                      ref={wordEditorRef}
                      sheetKey={`present::${activeSlide.meta.key}`}
                      blocks={activeWordBlocks}
                      paperStyle={activeSlide.paperStyle}
                      paperWidth={activeSlideTotalW}
                      active={presentTool === 'text'}
                      defaults={{
                        fontFamily: 'khmer-battambang',
                        fontSize: wordFontSize,
                        color: wordColor,
                      }}
                      onChangeBlocks={handleWordBlocksChange}
                    />

                    <PaperElementsOverlay
                      elements={activeElements}
                      interactive={presentTool === 'text'}
                      addTextOnClick={false}
                      passthroughBackground={true}
                      selectedId={selectedElId}
                      paperZoom={stageScale}
                      onSelect={setSelectedElId}
                      onAddTextBoxAt={() => undefined}
                      onChangeElement={handleElementsChange}
                      onDeleteElement={handleDeleteSlideElement}
                    />

                    <canvas
                      ref={inkCanvasRef}
                      data-testid="presentation-ink-canvas"
                      onPointerDown={handleInkPointerDown}
                      onPointerMove={handleInkPointerMove}
                      onPointerUp={handleInkPointerUp}
                      onPointerCancel={handleInkPointerUp}
                      style={{ touchAction: 'none' }}
                      className={`absolute inset-0 w-full h-full block ${
                        isDrawingTool
                          ? 'z-30 pointer-events-auto cursor-crosshair'
                          : 'z-15 pointer-events-none'
                      }`}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Prev / Next Navigation Buttons */}
            {slides.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => goStep(-1)}
                  aria-label="ស្លាយមុន"
                  className="absolute left-1.5 sm:left-4 top-1/2 -translate-y-1/2 z-40 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-slate-900/75 hover:bg-indigo-600 text-white border border-slate-700/90 flex items-center justify-center shadow-lg transition cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5 sm:w-6 sm:h-6" />
                </button>
                <button
                  type="button"
                  onClick={() => goStep(1)}
                  aria-label="ស្លាយបន្ទាប់"
                  className="absolute right-1.5 sm:right-4 top-1/2 -translate-y-1/2 z-40 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-slate-900/75 hover:bg-indigo-600 text-white border border-slate-700/90 flex items-center justify-center shadow-lg transition cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6" />
                </button>
              </>
            )}

            {/* Next-Slide Presenter Preview Card (Tablet & Desktop) */}
            {showNextPreview && nextSlide && !hideChrome && (
              <button
                type="button"
                onClick={() => jumpToSlide(nextSlideIdx)}
                data-testid="next-slide-preview-card"
                title="ចុចដើម្បីប្តូរទៅស្លាយបន្ទាប់"
                className="hidden sm:flex items-center gap-2.5 absolute bottom-3 right-3 z-40 max-w-[260px] p-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 backdrop-blur-md border border-slate-700 shadow-2xl text-left transition cursor-pointer"
              >
                <SlideMiniPreview
                  slide={nextSlide}
                  questionText={
                    questionTextMap[nextSlide.meta.questionId] ?? nextSlide.meta.questionText
                  }
                  wordBlocks={wordMap[nextSlide.meta.key] ?? nextSlide.wordBlocks}
                  elements={elementsMap[nextSlide.meta.key] ?? nextSlide.elements}
                  inkDataUrl={inkMap[nextSlide.meta.key] ?? nextSlide.drawingDataUrl}
                  boxWidth={66}
                  boxHeight={46}
                  className="border border-slate-700"
                />
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-indigo-300 tabular-nums">
                    ស្លាយបន្ទាប់ #{nextSlideIdx + 1}
                  </div>
                  <div className="text-[11px] text-slate-300 truncate">
                    {questionTextMap[nextSlide.meta.questionId] ?? nextSlide.meta.questionText}
                  </div>
                </div>
              </button>
            )}

            {/* Big Pointer Click Ripples */}
            {ripples.map((rp) => (
              <div
                key={rp.id}
                style={{
                  left: rp.x,
                  top: rp.y,
                  width: pointerPx * 1.4,
                  height: pointerPx * 1.4,
                }}
                className="pointer-events-none absolute z-40 rounded-full border-4 border-rose-500/90 pointer-ripple-ring"
              />
            ))}

            {/* Big Presenter Pointer Overlay */}
            {presentTool === 'pointer' && pointerPos && (
              <div
                data-testid="big-presenter-pointer"
                data-pointer-style={pointerStyle}
                style={{
                  transform: `translate3d(${pointerPos.x}px, ${pointerPos.y}px, 0)`,
                }}
                className="pointer-events-none absolute top-0 left-0 z-50"
              >
                {pointerStyle === 'laser' && (
                  <div
                    style={{
                      width: pointerPx,
                      height: pointerPx,
                      transform: 'translate(-50%, -50%)',
                      boxShadow:
                        '0 0 24px 6px rgba(239, 68, 68, 0.72), 0 0 0 3px rgba(255, 255, 255, 0.92)',
                    }}
                    className="rounded-full bg-rose-500/85 flex items-center justify-center"
                  >
                    <div className="w-2.5 h-2.5 rounded-full bg-white shadow" />
                  </div>
                )}

                {pointerStyle === 'spotlight' && (
                  <div
                    style={{
                      width: pointerPx * 1.35,
                      height: pointerPx * 1.35,
                      transform: 'translate(-50%, -50%)',
                      boxShadow: '0 0 28px 6px rgba(245, 158, 11, 0.55)',
                    }}
                    className="rounded-full bg-amber-400/25 border-4 border-amber-400 ring-2 ring-slate-950/60"
                  />
                )}

                {pointerStyle === 'arrow' && (
                  <svg
                    width={pointerPx}
                    height={pointerPx}
                    viewBox="0 0 32 32"
                    style={{
                      transform: 'translate(-4px, -4px)',
                      filter: 'drop-shadow(0 4px 10px rgba(15, 23, 42, 0.6))',
                    }}
                  >
                    <path
                      d="M4 3 L26 15 L16.5 18 L12.5 28 Z"
                      fill="#ef4444"
                      stroke="#ffffff"
                      strokeWidth="2.5"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </div>
            )}
          </div>

          {/* Unified Sleek Bottom Presenter Dock */}
          {!hideChrome && (
            <div className="bg-slate-900/95 border-t border-slate-800 flex flex-col shrink-0">
              {/* Row 1: Single-line Horizontal Sub-Options Strip */}
              <div className="px-2.5 sm:px-4 py-0.5 border-b border-slate-800/80 flex items-center justify-start sm:justify-center gap-1.5 overflow-x-auto no-scrollbar">
                {presentTool === 'pointer' && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[11px] text-slate-400 whitespace-nowrap hidden sm:inline">
                      ទ្រនិច៖
                    </span>
                    {(
                      [
                        { id: 'laser', label: 'Laser' },
                        { id: 'spotlight', label: 'Spotlight' },
                        { id: 'arrow', label: 'ព្រួញធំ' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPointerStyle(opt.id)}
                        className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-bold transition whitespace-nowrap shrink-0 ${
                          pointerStyle === opt.id
                            ? 'bg-rose-600 text-white'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                    <span className="text-slate-600">|</span>
                    {(
                      [
                        { id: 'md', label: 'M' },
                        { id: 'lg', label: 'L' },
                        { id: 'xl', label: 'XL' },
                      ] as const
                    ).map((sz) => (
                      <button
                        key={sz.id}
                        type="button"
                        onClick={() => setPointerSize(sz.id)}
                        className={`min-h-[30px] px-2 rounded-lg text-[11px] font-bold transition shrink-0 ${
                          pointerSize === sz.id
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {sz.label}
                      </button>
                    ))}
                  </div>
                )}

                {presentTool === 'text' && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        const next = clampFontSize(wordFontSize - 2);
                        setWordFontSize(next);
                        wordEditorRef.current?.applyInlineStyle({ fontSize: next });
                      }}
                      className="min-h-[30px] px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold shrink-0"
                    >
                      A-
                    </button>
                    <span className="text-xs font-bold tabular-nums px-0.5 shrink-0">
                      {wordFontSize}px
                    </span>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        const next = clampFontSize(wordFontSize + 2);
                        setWordFontSize(next);
                        wordEditorRef.current?.applyInlineStyle({ fontSize: next });
                      }}
                      className="min-h-[30px] px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold shrink-0"
                    >
                      A+
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => wordEditorRef.current?.applyInlineStyle({ bold: true })}
                      aria-label="អក្សរដិត"
                      className="min-h-[30px] px-2 rounded-lg bg-slate-800 hover:bg-slate-700 shrink-0"
                    >
                      <Bold className="w-3.5 h-3.5" />
                    </button>
                    {PEN_COLORS.slice(0, 4).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setWordColor(c);
                          wordEditorRef.current?.applyInlineStyle({ color: c });
                        }}
                        aria-label={`ពណ៌អក្សរ ${c}`}
                        style={{ backgroundColor: c }}
                        className={`w-5 h-5 rounded-full border-2 shrink-0 ${
                          wordColor === c ? 'border-white scale-110' : 'border-slate-500'
                        }`}
                      />
                    ))}
                    <button
                      type="button"
                      onClick={handleAddSlideTextBox}
                      className="min-h-[30px] px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3 h-3" />
                      <span>ប្រអប់អក្សរ</span>
                    </button>
                    {wordBlocksHaveContent(activeWordBlocks) && (
                      <button
                        type="button"
                        onClick={() =>
                          handleWordBlocksChange([
                            createEmptyWordBlock({
                              fontFamily: 'khmer-battambang',
                              fontSize: wordFontSize,
                              color: wordColor,
                            }),
                          ])
                        }
                        className="min-h-[30px] px-2.5 rounded-lg bg-rose-600/85 hover:bg-rose-600 text-white text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>សម្អាតអក្សរ</span>
                      </button>
                    )}
                  </div>
                )}

                {presentTool === 'pen' && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {PEN_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setInkColor(c)}
                        aria-label={`ពណ៌ប៊ិក ${c}`}
                        style={{ backgroundColor: c }}
                        className={`w-5 h-5 rounded-full border-2 transition shrink-0 ${
                          inkColor === c ? 'border-white scale-110' : 'border-slate-500'
                        }`}
                      />
                    ))}
                    <span className="text-slate-600">|</span>
                    {[2, 4, 7, 10].map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setInkWidth(sz)}
                        className={`min-h-[30px] px-2 rounded-lg text-[11px] font-bold tabular-nums shrink-0 ${
                          inkWidth === sz
                            ? 'bg-sky-600 text-white'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {sz}px
                      </button>
                    ))}
                  </div>
                )}

                {presentTool === 'highlighter' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] text-slate-400 whitespace-nowrap">ពណ៌ហាយឡាយ៖</span>
                    {HIGHLIGHTER_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setHighlightColor(c)}
                        aria-label={`ពណ៌ហាយឡាយ ${c}`}
                        style={{ backgroundColor: c }}
                        className={`w-6 h-6 rounded-full border-2 transition shrink-0 ${
                          highlightColor === c ? 'border-white scale-110' : 'border-slate-500'
                        }`}
                      />
                    ))}
                  </div>
                )}

                {presentTool === 'eraser' && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {[16, 26, 42].map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setEraserWidth(sz)}
                        className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-bold tabular-nums shrink-0 ${
                          eraserWidth === sz
                            ? 'bg-pink-600 text-white'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {sz}px
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={handleClearSlideInk}
                      className="min-h-[30px] px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>សម្អាតគំនូស</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Row 2: Touch-Friendly Single-Line Tool Tabs + Undo */}
              <div className="px-2 sm:px-4 py-0.5 flex items-center justify-start sm:justify-center gap-1.5 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => setPresentTool('pointer')}
                  aria-pressed={presentTool === 'pointer'}
                  title="ទ្រនិចធំ (P)"
                  className={`min-h-[42px] px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 ${
                    presentTool === 'pointer'
                      ? 'bg-rose-600 text-white shadow'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700'
                  }`}
                >
                  <MousePointer2 className="w-4 h-4 shrink-0" />
                  <span>ទ្រនិចធំ</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPresentTool('text');
                    window.setTimeout(() => wordEditorRef.current?.focus(), 40);
                  }}
                  aria-pressed={presentTool === 'text'}
                  title="កែសម្រួលអក្សរលើស្លាយ (T)"
                  className={`min-h-[42px] px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 ${
                    presentTool === 'text'
                      ? 'bg-indigo-600 text-white shadow'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700'
                  }`}
                >
                  <Type className="w-4 h-4 shrink-0" />
                  <span>កែអក្សរ</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPresentTool('pen')}
                  aria-pressed={presentTool === 'pen'}
                  title="សរសេរដោយប៊ិក (B)"
                  className={`min-h-[42px] px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 ${
                    presentTool === 'pen'
                      ? 'bg-sky-600 text-white shadow'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700'
                  }`}
                >
                  <Pen className="w-4 h-4 shrink-0" />
                  <span>សរសេរ</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPresentTool('highlighter')}
                  aria-pressed={presentTool === 'highlighter'}
                  title="ហាយឡាយ"
                  className={`min-h-[42px] px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 ${
                    presentTool === 'highlighter'
                      ? 'bg-amber-500 text-slate-950 shadow'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700'
                  }`}
                >
                  <Highlighter className="w-4 h-4 shrink-0" />
                  <span>ហាយឡាយ</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPresentTool('eraser')}
                  aria-pressed={presentTool === 'eraser'}
                  title="ជ័រលុបគំនូស (E)"
                  className={`min-h-[42px] px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 ${
                    presentTool === 'eraser'
                      ? 'bg-pink-600 text-white shadow'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700'
                  }`}
                >
                  <Eraser className="w-4 h-4 shrink-0" />
                  <span>លុប</span>
                </button>

                <button
                  type="button"
                  onClick={handleUndoInk}
                  disabled={activeUndoCount === 0}
                  title="ត្រឡប់គំនូសវិញ"
                  className="min-h-[42px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  <span>ត្រឡប់វិញ</span>
                </button>
              </div>

              {/* Row 3: Thumbnail Strip (Tablet & Desktop only to maximize Mobile stage space) */}
              {slides.length > 1 && (
                <footer className="hidden md:flex px-4 py-1.5 border-t border-slate-800/80 items-center justify-center gap-2 overflow-x-auto">
                  {slides.map((s, idx) => {
                    const active = idx === slideIdx;
                    return (
                      <button
                        key={s.meta.key}
                        type="button"
                        onClick={() => jumpToSlide(idx)}
                        aria-label={`ទៅស្លាយទី ${idx + 1}`}
                        aria-current={active ? 'page' : undefined}
                        className={`shrink-0 rounded-lg overflow-hidden border-2 transition ${
                          active
                            ? 'border-indigo-500 ring-2 ring-indigo-500/40 scale-105'
                            : 'border-slate-700 opacity-75 hover:opacity-100'
                        }`}
                      >
                        <div className="relative">
                          <SlideMiniPreview
                            slide={s}
                            questionText={questionTextMap[s.meta.questionId] ?? s.meta.questionText}
                            wordBlocks={wordMap[s.meta.key] ?? s.wordBlocks}
                            elements={elementsMap[s.meta.key] ?? s.elements}
                            inkDataUrl={inkMap[s.meta.key] ?? s.drawingDataUrl}
                            boxWidth={64}
                            boxHeight={42}
                          />
                          <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-slate-900/90 text-[9px] font-bold text-white tabular-nums">
                            {idx + 1}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </footer>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
