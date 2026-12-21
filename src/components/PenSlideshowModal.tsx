import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bold,
  Camera,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Crop,
  Edit3,
  Eraser,
  ExternalLink,
  Eye,
  EyeOff,
  Highlighter,
  ImagePlus,
  LayoutGrid,
  Maximize2,
  Minimize2,
  MonitorUp,
  MousePointer2,
  Paintbrush,
  Pause,
  Pen,
  Play,
  Plus,
  Presentation,
  Radio,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Scissors,
  Smartphone,
  Sparkles,
  Square,
  Trash2,
  Tv,
  Type,
  X,
} from 'lucide-react';
import type {
  ImageBorderStyle,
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
import {
  IMAGE_BORDER_COLOR_PRESETS,
  clampFontSize,
  clampImageBorderRadius,
  clampImageBorderWidth,
  clampImageRotation,
  createImageElement,
  createTextBoxElement,
  getKhmerFontCss,
  rotateImageAngle,
  sanitizeImageBorderStyle,
} from '../utils/paperElements';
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
import {
  createEmptyWordBlock,
  getPaperGridMetrics,
  getRuledRowHeightPx,
  wordBlocksHaveContent,
} from '../utils/wordDocument';
import {
  isPaperBackgroundDark,
  resolvePaperBackgroundCss,
} from '../utils/paperBackgrounds';
import {
  PaperWordEditor,
  type PaperWordEditorHandle,
  type WordSelectionState,
} from './PaperWordEditor';
import { PaperElementsOverlay } from './PaperElementsOverlay';
import { ImageEditorModal } from './ImageEditorModal';
import { QrCodeImage } from './QrCodeImage';
import {
  auth,
  deleteTvSessionFromFirestore,
  publishTvSessionToFirestore,
} from '../firebase';
import {
  buildTvCastUrl,
  clearLocalTvCastState,
  formatShortDisplayLink,
  formatTvCodeDisplay,
  generateTvRoomCode,
  publishLocalTvCastState,
  serializeSlideForTvCast,
  type TvCastSessionState,
} from '../utils/tvCast';
import {
  AppScreenMirrorStream,
  HostScreenShareManager,
  acquireCameraShareStream,
  acquireDisplayShareStream,
  detectScreenShareCapabilities,
  type AppMirrorFrameSnapshot,
  type ScreenShareSourceMode,
} from '../utils/screenShare';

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
  slideFocusRequest?: { token: number; index: number } | null;
  loading?: boolean;
  pageLocked?: boolean;
  hasCopiedPage?: boolean;
  clipboard?: PaperClipboardState;
  onClipboardChange?: (next: PaperClipboardState) => void;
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
  onCopySlidePage?: (questionId: string, pageIndex: number) => void;
  onDuplicateSlidePage?: (questionId: string, pageIndex: number) => void;
  onCutSlidePage?: (questionId: string, pageIndex: number) => void;
  onPasteSlidePage?: (questionId: string, afterPageIndex: number) => void;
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
    const slideBgCss = resolvePaperBackgroundCss(slide.paperBackground);
    const slideBgDark = isPaperBackgroundDark(slide.paperBackground);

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
            style={{
              width: `${logicalW}px`,
              height: `${bodyH}px`,
              ...(slideBgCss
                ? {
                    background: slideBgCss,
                    color: slideBgDark ? '#f8fafc' : '#0f172a',
                  }
                : {}),
            }}
            className={`relative presentation-paper-sheet ${
              slideBgCss ? (slideBgDark ? 'paper-bg-dark' : '') : slide.paperStyle
            }`}
          >
            {slideBgCss && (
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 z-0 ${slide.paperStyle} paper-pattern-transparent`}
              />
            )}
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
                className={`absolute inset-0 w-full h-full object-fill pointer-events-none ${
                  slideBgDark ? 'mix-blend-normal' : 'mix-blend-multiply'
                }`}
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
  slideFocusRequest = null,
  loading = false,
  pageLocked = false,
  hasCopiedPage = false,
  clipboard,
  onClipboardChange,
  onClose,
  onSyncSlideInk,
  onSyncSlideWordBlocks,
  onSyncSlideElements,
  onSyncQuestionText,
  onCopySlidePage,
  onDuplicateSlidePage,
  onCutSlidePage,
  onPasteSlidePage,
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
  const [pointerVisible, setPointerVisible] = useState<boolean>(false);
  const [ripples, setRipples] = useState<PointerRipple[]>([]);

  // Pen / Highlighter / Eraser / Word / Multi-Select & Clipboard options
  const [inkColor, setInkColor] = useState<string>('#dc2626');
  const [highlightColor, setHighlightColor] = useState<string>('#fde047');
  const [inkWidth, setInkWidth] = useState<number>(4);
  const [eraserWidth, setEraserWidth] = useState<number>(26);
  const [wordFontSize, setWordFontSize] = useState<number>(18);
  const [wordColor, setWordColor] = useState<string>('#0f172a');
  const [selectedElIds, setSelectedElIds] = useState<string[]>([]);
  const [multiSelectMode, setMultiSelectMode] = useState<boolean>(false);
  const [formatPainterActive, setFormatPainterActive] = useState<boolean>(false);
  const [slideToast, setSlideToast] = useState<string | null>(null);
  const [wordSelectionState, setWordSelectionState] = useState<WordSelectionState>({
    fontFamily: 'khmer-battambang',
    fontSize: 18,
    color: '#0f172a',
    bold: false,
    italic: false,
    underline: false,
    align: 'left',
    lineHeight: 1.5,
    listType: 'none',
    indent: 0,
  });
  const [internalClipboard, setInternalClipboard] = useState<PaperClipboardState>(
    INITIAL_PAPER_CLIPBOARD
  );
  const [editingSlideImageId, setEditingSlideImageId] = useState<string | null>(null);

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
  const pointerOverlayRef = useRef<HTMLDivElement | null>(null);
  const slideImageInputRef = useRef<HTMLInputElement | null>(null);
  const slideToastTimerRef = useRef<number | null>(null);

  // Smart TV, Wired LCD & Mobile QR Live Casting state
  const screenShareCaps = useMemo(() => detectScreenShareCapabilities(), []);
  const [castCode, setCastCode] = useState<string | null>(null);
  const [castBroadcasting, setCastBroadcasting] = useState<boolean>(false);
  const [castShareMode, setCastShareMode] = useState<'slides' | 'screen'>('slides');
  const [castPanelTab, setCastPanelTab] = useState<'slides' | 'screen'>('slides');
  const [screenShareSource, setScreenShareSource] = useState<ScreenShareSourceMode>(
    () => screenShareCaps.defaultSource
  );
  const [activeScreenSource, setActiveScreenSource] = useState<ScreenShareSourceMode | null>(null);
  const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment');
  const [screenShareError, setScreenShareError] = useState<string>('');
  const [screenSharePeerCount, setScreenSharePeerCount] = useState<number>(0);
  const [castPopoverOpen, setCastPopoverOpen] = useState<boolean>(false);
  const [castCloudStatus, setCastCloudStatus] = useState<
    'idle' | 'live' | 'needs-auth' | 'error'
  >('idle');
  const [copiedCastField, setCopiedCastField] = useState<'code' | 'link' | null>(null);
  const castCodeRef = useRef<string | null>(null);
  castCodeRef.current = castCode;
  const castBroadcastingRef = useRef<boolean>(false);
  castBroadcastingRef.current = castBroadcasting;
  const castShareModeRef = useRef<'slides' | 'screen'>('slides');
  castShareModeRef.current = castShareMode;
  const screenStreamRef = useRef<MediaStream | null>(null);
  const appMirrorRef = useRef<AppScreenMirrorStream | null>(null);
  const mirrorSnapshotRef = useRef<() => AppMirrorFrameSnapshot | null>(() => null);
  const screenShareManagerRef = useRef<HostScreenShareManager | null>(null);
  const pointerNormRef = useRef<{ x: number; y: number }>({ x: 0.5, y: 0.5 });
  const castCloudTimerRef = useRef<number | null>(null);
  const castPointerCloudAtRef = useRef<number>(0);
  const castPointerLocalAtRef = useRef<number>(0);
  const lastCastPayloadRef = useRef<TvCastSessionState | null>(null);

  const activeClipboard = clipboard ?? internalClipboard;
  const activeClipboardRef = useRef<PaperClipboardState>(activeClipboard);
  activeClipboardRef.current = activeClipboard;

  const updateClipboard = useCallback(
    (updater: (prev: PaperClipboardState) => PaperClipboardState) => {
      const next = updater(activeClipboardRef.current);
      activeClipboardRef.current = next;
      if (onClipboardChange) {
        onClipboardChange(next);
      } else {
        setInternalClipboard(next);
      }
    },
    [onClipboardChange]
  );

  const showSlideToast = useCallback((msg: string) => {
    setSlideToast(msg);
    if (slideToastTimerRef.current !== null) {
      window.clearTimeout(slideToastTimerRef.current);
    }
    slideToastTimerRef.current = window.setTimeout(() => {
      slideToastTimerRef.current = null;
      setSlideToast(null);
    }, 2600);
  }, []);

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
  const pointerCoordsRef = useRef<{ x: number; y: number } | null>(null);
  const pointerRafRef = useRef<number | null>(null);
  const pointerDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);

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

  // Cleanup debounce & toast timers on unmount
  useEffect(() => {
    return () => {
      if (inkSyncTimerRef.current !== null) {
        window.clearTimeout(inkSyncTimerRef.current);
      }
      if (slideToastTimerRef.current !== null) {
        window.clearTimeout(slideToastTimerRef.current);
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
    setSelectedElIds([]);
    setMultiSelectMode(false);
    setFormatPainterActive(false);
    setSlideToast(null);
    setEditingSlideImageId(null);
    setEditingHeaderQId(null);
    pointerCoordsRef.current = null;
    setPointerVisible(false);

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

  const prevSlidesPropRef = useRef<SlideLiveEntry[]>(slides);
  useEffect(() => {
    if (!open || loading || !hydratedSessionRef.current) {
      prevSlidesPropRef.current = slides;
      return;
    }
    if (prevSlidesPropRef.current === slides) return;
    prevSlidesPropRef.current = slides;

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
    setSelectedElIds([]);
    setEditingSlideImageId(null);
    setEditingHeaderQId(null);
    setSlideIdx((prev) => Math.max(0, Math.min(Math.max(0, slides.length - 1), prev)));
  }, [open, loading, slides]);

  const lastAppliedFocusTokenRef = useRef<number | null>(null);
  useEffect(() => {
    if (!open || !slideFocusRequest) return;
    if (lastAppliedFocusTokenRef.current === slideFocusRequest.token) return;
    lastAppliedFocusTokenRef.current = slideFocusRequest.token;
    const clamped = Math.max(
      0,
      Math.min(Math.max(0, slides.length - 1), slideFocusRequest.index)
    );
    setSelectedElIds([]);
    setMultiSelectMode(false);
    setFormatPainterActive(false);
    setEditingSlideImageId(null);
    setEditingHeaderQId(null);
    setSlideIdx(clamped);
    setAnimSeq((prev) => prev + 1);
  }, [open, slideFocusRequest, slides.length]);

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

  const selectedElSet = useMemo(() => new Set(selectedElIds), [selectedElIds]);

  const selectedSlideElements = useMemo(
    () => activeElements.filter((el) => selectedElSet.has(el.id)),
    [activeElements, selectedElSet]
  );

  const selectedSlideElement = useMemo(() => {
    if (selectedElIds.length === 0) return null;
    const primaryId = selectedElIds[selectedElIds.length - 1];
    return activeElements.find((el) => el.id === primaryId) || null;
  }, [activeElements, selectedElIds]);

  const editingSlideImageElement = useMemo(() => {
    if (!editingSlideImageId) return null;
    const found = activeElements.find(
      (el) => el.id === editingSlideImageId && el.type === 'image'
    );
    return found && found.type === 'image' ? found : null;
  }, [activeElements, editingSlideImageId]);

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
      setSelectedElIds([]);
      setMultiSelectMode(false);
      setFormatPainterActive(false);
      setEditingSlideImageId(null);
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
    setSelectedElIds([]);
    setMultiSelectMode(false);
    setFormatPainterActive(false);
    setEditingSlideImageId(null);
    setEditingHeaderQId(null);
    setDirection(targetIdx > slideIdx ? 'next' : 'prev');
    setSlideIdx(targetIdx);
    setAnimSeq((prev) => prev + 1);
  };

  const switchToPreviewMode = () => {
    flushPendingInkSync();
    setViewMode('preview');
  };

  const handleCopyActiveSlide = () => {
    if (!activeSlide || !onCopySlidePage) return;
    flushPendingInkSync();
    onCopySlidePage(activeSlide.meta.questionId, activeSlide.meta.pageIndex);
    showSlideToast(`បានចម្លងស្លាយទី ${slideIdx + 1}`);
  };

  const handleDuplicateActiveSlide = () => {
    if (!activeSlide || !onDuplicateSlidePage || pageLocked) return;
    flushPendingInkSync();
    onDuplicateSlidePage(activeSlide.meta.questionId, activeSlide.meta.pageIndex);
    showSlideToast(`បានស្ទួនស្លាយទី ${slideIdx + 1}`);
  };

  const handleCutActiveSlide = () => {
    if (!activeSlide || !onCutSlidePage || pageLocked) return;
    flushPendingInkSync();
    onCutSlidePage(activeSlide.meta.questionId, activeSlide.meta.pageIndex);
    showSlideToast(`បានកាត់ស្លាយទី ${slideIdx + 1} ទៅក្នុង Clipboard`);
  };

  const handlePasteAfterActiveSlide = () => {
    if (!activeSlide || !onPasteSlidePage || !hasCopiedPage || pageLocked) return;
    flushPendingInkSync();
    onPasteSlidePage(activeSlide.meta.questionId, activeSlide.meta.pageIndex);
    showSlideToast('បានបិទភ្ជាប់ស្លាយថ្មី!');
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

  const buildCurrentCastState = useCallback(
    (code: string, isActive: boolean, isBroadcasting: boolean): TvCastSessionState | null => {
      if (!activeSlide) return null;
      const slideJson = serializeSlideForTvCast(activeSlide, {
        questionText: activeQuestionText,
        wordBlocks: activeWordBlocks,
        elements: activeElements,
        drawingDataUrl: activeInkDataUrl,
      });
      return {
        code,
        hostUid: auth.currentUser?.uid || 'local',
        slideIndex: slideIdx,
        totalSlides: slides.length,
        transition,
        durationMs,
        pointerVisible: viewMode === 'present' && presentTool === 'pointer' && pointerVisible,
        pointerNormX: pointerNormRef.current.x,
        pointerNormY: pointerNormRef.current.y,
        pointerStyle,
        active: isActive,
        broadcasting: isBroadcasting,
        shareMode: isActive ? castShareModeRef.current : 'slides',
        slideJson,
        updatedAtMs: Date.now(),
      };
    },
    [
      activeSlide,
      activeQuestionText,
      activeWordBlocks,
      activeElements,
      activeInkDataUrl,
      slideIdx,
      slides.length,
      transition,
      durationMs,
      viewMode,
      presentTool,
      pointerVisible,
      pointerStyle,
    ]
  );

  const pushCastCloudState = useCallback((payload: TvCastSessionState) => {
    if (!auth.currentUser) {
      setCastCloudStatus('needs-auth');
      return;
    }
    void publishTvSessionToFirestore(payload)
      .then(() => {
        if (castCodeRef.current === payload.code) {
          setCastCloudStatus('live');
        }
      })
      .catch(() => {
        if (castCodeRef.current === payload.code) {
          setCastCloudStatus('error');
        }
      });
  }, []);

  // Always expose latest live slide, elements, ink canvas, and pointer to AppScreenMirrorStream
  mirrorSnapshotRef.current = () => {
    if (!activeSlide) return null;
    const bgCss = resolvePaperBackgroundCss(activeSlide.paperBackground);
    const bgDark = isPaperBackgroundDark(activeSlide.paperBackground);
    return {
      headerLabel: formatPenSheetHeaderLabel(activeSlide.meta),
      questionText: activeQuestionText,
      paperStyle: activeSlide.paperStyle,
      paperBackgroundCss: bgCss || undefined,
      paperBackgroundDark: bgDark,
      logicalWidth: Math.max(400, Math.round(activeSlide.logicalWidth)),
      logicalHeight: Math.max(300, Math.round(activeSlide.logicalHeight)),
      wordBlocks: activeWordBlocks.map((b) => {
        const firstRun = b.runs[0];
        return {
          text: b.runs.map((r) => r.text).join(''),
          fontSize: firstRun?.fontSize,
          bold: firstRun?.bold,
          italic: firstRun?.italic,
          color: firstRun?.color,
          align: b.align,
        };
      }),
      elements: activeElements.map((el, idx) => {
        if (el.type === 'image') {
          return {
            id: el.id,
            type: 'image' as const,
            x: el.x,
            y: el.y,
            width: el.width,
            height: el.height,
            src: el.src,
            rotation: el.rotation,
            borderRadius: el.borderRadius,
            borderWidth: el.borderWidth,
            borderColor: el.borderColor,
            zIndex: idx,
          };
        }
        if (el.type === 'table') {
          return {
            id: el.id,
            type: 'table' as const,
            x: el.x,
            y: el.y,
            width: el.width,
            rows: el.rows,
            cols: el.cols,
            cells: el.cells,
            fontSize: el.fontSize,
            color: el.color,
            zIndex: idx,
          };
        }
        return {
          id: el.id,
          type: 'textbox' as const,
          x: el.x,
          y: el.y,
          width: el.width,
          height: el.height,
          text: el.text,
          fontSize: el.fontSize,
          bold: el.bold,
          italic: el.italic,
          color: el.color,
          align: el.align,
          boxed: el.boxed,
          zIndex: idx,
        };
      }),
      inkCanvas: viewMode === 'present' ? inkCanvasRef.current : null,
      inkDataUrl: activeInkDataUrl,
      pointerVisible: viewMode === 'present' && presentTool === 'pointer' && pointerVisible,
      pointerNormX: pointerNormRef.current.x,
      pointerNormY: pointerNormRef.current.y,
      pointerStyle,
    };
  };

  const cleanupScreenShare = useCallback(() => {
    if (screenShareManagerRef.current) {
      screenShareManagerRef.current.dispose();
      screenShareManagerRef.current = null;
    }
    if (appMirrorRef.current) {
      appMirrorRef.current.dispose();
      appMirrorRef.current = null;
    }
    if (screenStreamRef.current) {
      for (const track of screenStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore stop errors
        }
      }
      screenStreamRef.current = null;
    }
    setActiveScreenSource(null);
    setScreenSharePeerCount(0);
  }, []);

  const stopCastingSession = useCallback(
    (closePopover = true) => {
      cleanupScreenShare();
      const code = castCodeRef.current;
      if (castCloudTimerRef.current !== null) {
        window.clearTimeout(castCloudTimerRef.current);
        castCloudTimerRef.current = null;
      }
      if (code) {
        const last = lastCastPayloadRef.current;
        if (last && last.code === code) {
          publishLocalTvCastState({
            ...last,
            active: false,
            broadcasting: false,
            shareMode: 'slides',
            updatedAtMs: Date.now(),
          });
        }
        clearLocalTvCastState(code);
        if (auth.currentUser) {
          void deleteTvSessionFromFirestore(code).catch(() => undefined);
        }
      }
      castCodeRef.current = null;
      castBroadcastingRef.current = false;
      castShareModeRef.current = 'slides';
      lastCastPayloadRef.current = null;
      setCastCode(null);
      setCastBroadcasting(false);
      setCastShareMode('slides');
      setCastPanelTab('slides');
      setScreenShareError('');
      setCastCloudStatus('idle');
      if (closePopover) setCastPopoverOpen(false);
    },
    [cleanupScreenShare]
  );

  const handleStopScreenShare = useCallback(
    (notify = true) => {
      cleanupScreenShare();
      castShareModeRef.current = 'slides';
      setCastShareMode('slides');
      setScreenShareError('');
      const code = castCodeRef.current;
      if (code) {
        const payload = buildCurrentCastState(code, true, castBroadcastingRef.current);
        if (payload) {
          const slidePayload: TvCastSessionState = {
            ...payload,
            shareMode: 'slides',
            updatedAtMs: Date.now(),
          };
          lastCastPayloadRef.current = slidePayload;
          publishLocalTvCastState(slidePayload);
          pushCastCloudState(slidePayload);
        }
      }
      if (notify) {
        showSlideToast('បានបញ្ឈប់ Share Screen — ត្រឡប់ទៅផ្ទាំងស្លាយវិញ');
      }
    },
    [cleanupScreenShare, buildCurrentCastState, pushCastCloudState, showSlideToast]
  );

  const handleStartScreenShare = useCallback(
    async (requestedSource?: ScreenShareSourceMode, overrideFacing?: 'environment' | 'user') => {
      setScreenShareError('');
      const code = castCodeRef.current;
      if (!code) return;

      let chosen: ScreenShareSourceMode = requestedSource ?? screenShareSource;
      const facing = overrideFacing ?? cameraFacing;

      const startWithStream = (stream: MediaStream, actualSource: ScreenShareSourceMode) => {
        screenStreamRef.current = stream;
        setActiveScreenSource(actualSource);
        setScreenShareSource(actualSource);

        if (actualSource !== 'app') {
          const videoTrack = stream.getVideoTracks()[0];
          if (videoTrack) {
            videoTrack.addEventListener('ended', () => {
              if (castShareModeRef.current === 'screen') {
                handleStopScreenShare(true);
              }
            });
          }
        }

        castShareModeRef.current = 'screen';
        castBroadcastingRef.current = true;
        setCastShareMode('screen');
        setCastPanelTab('screen');
        setCastBroadcasting(true);

        const basePayload = buildCurrentCastState(code, true, true);
        if (basePayload) {
          const screenPayload: TvCastSessionState = {
            ...basePayload,
            broadcasting: true,
            shareMode: 'screen',
            updatedAtMs: Date.now(),
          };
          lastCastPayloadRef.current = screenPayload;
          publishLocalTvCastState(screenPayload);
          pushCastCloudState(screenPayload);
        }

        screenShareManagerRef.current = new HostScreenShareManager(code, stream, (count) => {
          setScreenSharePeerCount(count);
        });

        if (actualSource === 'app') {
          showSlideToast('កំពុង Share អេក្រង់ផ្ទាល់ទៅ TV · LCD · ទូរស័ព្ទ!');
        } else if (actualSource === 'camera') {
          showSlideToast('កំពុង Share កាមេរ៉ាផ្ទាល់ទៅ TV · LCD · ទូរស័ព្ទ!');
        } else {
          showSlideToast('កំពុង Share Screen ផ្ទាល់ទៅ TV · LCD · ទូរស័ព្ទ!');
        }
      };

      const startAppMirrorFallback = () => {
        cleanupScreenShare();
        const mirror = new AppScreenMirrorStream(() => mirrorSnapshotRef.current(), {
          width: 1280,
          height: 720,
          fps: 18,
        });
        appMirrorRef.current = mirror;
        startWithStream(mirror.getMediaStream(), 'app');
      };

      // If full-screen capture is requested but unavailable on this phone/tablet, smoothly use Live App Mirror
      if (chosen === 'display' && !screenShareCaps.supportsDisplayMedia) {
        if (screenShareCaps.supportsAppCanvasMirror) {
          chosen = 'app';
        } else if (screenShareCaps.supportsCameraShare) {
          chosen = 'camera';
        } else {
          setScreenShareError('ឧបករណ៍នេះមិនគាំទ្រការថតវីដេអូផ្ទាល់ទេ សូមបន្តប្រើ «បញ្ចាំងស្លាយ»។');
          return;
        }
      }

      if (chosen === 'app') {
        try {
          if (!screenShareCaps.supportsAppCanvasMirror) {
            setScreenShareError('កម្មវិធីរុករកនេះមិនគាំទ្រអេក្រង់ផ្ទាល់ទេ សូមប្រើ «បញ្ចាំងស្លាយ» ឬ «កាមេរ៉ា»។');
            return;
          }
          startAppMirrorFallback();
        } catch {
          setScreenShareError('មិនអាចចាប់ផ្តើមអេក្រង់ផ្ទាល់បានទេ សូមសាកល្បងម្តងទៀត។');
        }
        return;
      }

      if (chosen === 'camera') {
        try {
          const stream = await acquireCameraShareStream(facing);
          cleanupScreenShare();
          setCameraFacing(facing);
          startWithStream(stream, 'camera');
        } catch (err) {
          const name = err instanceof Error ? err.name : '';
          if (name === 'NotAllowedError' || name === 'AbortError') {
            setScreenShareError('សូមអនុញ្ញាតសិទ្ធិប្រើកាមេរ៉ា ដើម្បី Share ផ្ទាល់។');
          } else {
            setScreenShareError('មិនអាចបើកកាមេរ៉ាបានទេ សូមសាកល្បងជ្រើស «អេក្រង់ផ្ទាល់» ជំនួសវិញ។');
          }
        }
        return;
      }

      // Full-screen / window / tab capture (PC & supported browsers/tablets)
      try {
        const stream = await acquireDisplayShareStream();
        cleanupScreenShare();
        startWithStream(stream, 'display');
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'AbortError') {
          setScreenShareError('បានបោះបង់ការជ្រើសរើសអេក្រង់ — អ្នកអាចជ្រើស «អេក្រង់ផ្ទាល់» ដើម្បី Share ភ្លាមៗបាន។');
        } else if (screenShareCaps.supportsAppCanvasMirror) {
          // Automatic seamless fallback for mobile/tablet browsers blocking getDisplayMedia
          startAppMirrorFallback();
        } else {
          setScreenShareError('មិនអាចចាប់ផ្តើម Share Screen បានទេ សូមសាកល្បងជ្រើស «អេក្រង់ផ្ទាល់»។');
        }
      }
    },
    [
      screenShareSource,
      cameraFacing,
      screenShareCaps,
      cleanupScreenShare,
      handleStopScreenShare,
      buildCurrentCastState,
      pushCastCloudState,
      showSlideToast,
    ]
  );

  const handleOpenCastLobby = useCallback(() => {
    if (!activeSlide) {
      showSlideToast('មិនទាន់មានស្លាយសម្រាប់បញ្ចាំងទេ');
      return;
    }
    const code = generateTvRoomCode();
    castCodeRef.current = code;
    castBroadcastingRef.current = false;
    castShareModeRef.current = 'slides';
    setCastCode(code);
    setCastBroadcasting(false);
    setCastShareMode('slides');
    setCastPanelTab('slides');
    setScreenShareError('');
    setCastPopoverOpen(true);
    const payload = buildCurrentCastState(code, true, false);
    if (payload) {
      lastCastPayloadRef.current = payload;
      publishLocalTvCastState(payload);
      pushCastCloudState(payload);
    }
    showSlideToast(`បានបង្កើតកូដ ${formatTvCodeDisplay(code)} — រួចរាល់សម្រាប់ស្កែន QR`);
  }, [activeSlide, buildCurrentCastState, pushCastCloudState, showSlideToast]);

  const handleLaunchBroadcast = useCallback(() => {
    const code = castCodeRef.current;
    if (!code) return;
    if (castShareModeRef.current === 'screen') {
      cleanupScreenShare();
      castShareModeRef.current = 'slides';
      setCastShareMode('slides');
    }
    castBroadcastingRef.current = true;
    setCastBroadcasting(true);
    setCastPopoverOpen(false);
    const payload = buildCurrentCastState(code, true, true);
    if (payload) {
      const nextPayload: TvCastSessionState = {
        ...payload,
        broadcasting: true,
        shareMode: 'slides',
        updatedAtMs: Date.now(),
      };
      lastCastPayloadRef.current = nextPayload;
      publishLocalTvCastState(nextPayload);
      pushCastCloudState(nextPayload);
    }
    showSlideToast('កំពុងបញ្ចាំងស្របពេលគ្នាលើ Admin · TV · LCD · ទូរស័ព្ទ!');
    void enterFullscreenPresentation(slideIdx);
  }, [
    cleanupScreenShare,
    buildCurrentCastState,
    pushCastCloudState,
    showSlideToast,
    enterFullscreenPresentation,
    slideIdx,
  ]);

  const handlePauseBroadcast = useCallback(() => {
    const code = castCodeRef.current;
    if (!code) return;
    if (castShareModeRef.current === 'screen') {
      cleanupScreenShare();
      castShareModeRef.current = 'slides';
      setCastShareMode('slides');
    }
    castBroadcastingRef.current = false;
    setCastBroadcasting(false);
    const payload = buildCurrentCastState(code, true, false);
    if (payload) {
      const nextPayload: TvCastSessionState = {
        ...payload,
        broadcasting: false,
        shareMode: 'slides',
        updatedAtMs: Date.now(),
      };
      lastCastPayloadRef.current = nextPayload;
      publishLocalTvCastState(nextPayload);
      pushCastCloudState(nextPayload);
    }
    showSlideToast('បានផ្អាកអេក្រង់ទស្សនិកជនទៅផ្ទាំងរង់ចាំ');
  }, [cleanupScreenShare, buildCurrentCastState, pushCastCloudState, showSlideToast]);

  const handleCopyCastText = useCallback(
    async (text: string, field: 'code' | 'link') => {
      try {
        await navigator.clipboard.writeText(text);
        setCopiedCastField(field);
        window.setTimeout(() => {
          setCopiedCastField((prev) => (prev === field ? null : prev));
        }, 1800);
        showSlideToast(field === 'code' ? 'បានចម្លងលេខកូដ TV' : 'បានចម្លងតំណភ្ជាប់ខ្លី');
      } catch {
        showSlideToast('មិនអាចចម្លងស្វ័យប្រវត្តិបានទេ');
      }
    },
    [showSlideToast]
  );

  // Live dual-transport sync whenever active slide or presentation content changes
  useEffect(() => {
    if (!open || !castCode || !activeSlide) return;
    const payload = buildCurrentCastState(castCode, true, castBroadcasting);
    if (!payload) return;
    lastCastPayloadRef.current = payload;
    publishLocalTvCastState(payload);

    if (castCloudTimerRef.current !== null) {
      window.clearTimeout(castCloudTimerRef.current);
    }
    castCloudTimerRef.current = window.setTimeout(() => {
      castCloudTimerRef.current = null;
      if (castCodeRef.current === castCode && lastCastPayloadRef.current) {
        pushCastCloudState(lastCastPayloadRef.current);
      }
    }, 160);

    return () => {
      if (castCloudTimerRef.current !== null) {
        window.clearTimeout(castCloudTimerRef.current);
        castCloudTimerRef.current = null;
      }
    };
  }, [open, castCode, castBroadcasting, activeSlide, buildCurrentCastState, pushCastCloudState]);

  // Ensure cast room is cleaned up when slideshow modal closes or unmounts
  useEffect(() => {
    if (!open && castCodeRef.current) {
      stopCastingSession(true);
    }
  }, [open, stopCastingSession]);

  useEffect(() => {
    return () => {
      if (castCodeRef.current) {
        stopCastingSession(true);
      }
    };
  }, [stopCastingSession]);

  const handleCloseModal = useCallback(async () => {
    flushPendingInkSync();
    if (castCodeRef.current) {
      stopCastingSession(true);
    }
    if (document.fullscreenElement && document.exitFullscreen) {
      try {
        await document.exitFullscreen();
      } catch {
        // Ignore fullscreen exit errors
      }
    }
    onClose();
  }, [flushPendingInkSync, stopCastingSession, onClose]);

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

  const handleReplaceSlideElements = useCallback(
    (nextList: PaperElement[]) => {
      if (!activeSlide) return;
      const key = activeSlide.meta.key;
      setElementsMap((prev) => ({ ...prev, [key]: nextList }));
      onSyncSlideElements?.(activeSlide.meta.questionId, activeSlide.meta.pageIndex, nextList);
    },
    [activeSlide, onSyncSlideElements]
  );

  const handleBatchUpdateSlideElements = useCallback(
    (updater: (el: PaperElement) => PaperElement) => {
      if (!activeSlide || selectedElIds.length === 0) return;
      const key = activeSlide.meta.key;
      const currentList = elementsMap[key] ?? activeSlide.elements;
      const idSet = new Set(selectedElIds);
      const nextList = currentList.map((el) => (idSet.has(el.id) ? updater(el) : el));
      setElementsMap((prev) => ({ ...prev, [key]: nextList }));
      onSyncSlideElements?.(activeSlide.meta.questionId, activeSlide.meta.pageIndex, nextList);
    },
    [activeSlide, elementsMap, selectedElIds, onSyncSlideElements]
  );

  const handleDeleteSlideElement = useCallback(
    (elId: string) => {
      if (!activeSlide) return;
      const key = activeSlide.meta.key;
      const currentList = elementsMap[key] ?? activeSlide.elements;
      const nextList = currentList.filter((el) => el.id !== elId);
      setElementsMap((prev) => ({ ...prev, [key]: nextList }));
      setSelectedElIds((prev) => prev.filter((id) => id !== elId));
      onSyncSlideElements?.(activeSlide.meta.questionId, activeSlide.meta.pageIndex, nextList);
    },
    [activeSlide, elementsMap, onSyncSlideElements]
  );

  const handleDeleteSelectedSlideElements = useCallback(() => {
    if (!activeSlide || selectedElIds.length === 0) return;
    const key = activeSlide.meta.key;
    const currentList = elementsMap[key] ?? activeSlide.elements;
    const idSet = new Set(selectedElIds);
    const nextList = currentList.filter((el) => !idSet.has(el.id));
    setElementsMap((prev) => ({ ...prev, [key]: nextList }));
    setSelectedElIds([]);
    onSyncSlideElements?.(activeSlide.meta.questionId, activeSlide.meta.pageIndex, nextList);
    showSlideToast(`បានលុបធាតុ ${idSet.size} ចេញពីស្លាយ`);
  }, [activeSlide, elementsMap, selectedElIds, onSyncSlideElements, showSlideToast]);

  const handleCopySlideElements = useCallback(() => {
    if (selectedElIds.length === 0) {
      showSlideToast('សូមជ្រើសរើសធាតុ (TextBox / តារាង / រូបភាព) ១ ឬច្រើន មុននឹងចម្លង');
      return;
    }
    const copied = copySelectedElements(activeElements, selectedElIds);
    if (copied.length === 0) return;
    updateClipboard((prev) => ({
      ...prev,
      elements: copied,
      pasteGeneration: 0,
    }));
    showSlideToast(`បានចម្លងធាតុ ${copied.length} — អាចបិទភ្ជាប់លើស្លាយ ឬក្រដាសសរសេរ!`);
  }, [activeElements, selectedElIds, updateClipboard, showSlideToast]);

  const handlePasteSlideElements = useCallback(() => {
    if (!activeSlide || activeClipboard.elements.length === 0) {
      showSlideToast('មិនទាន់មានធាតុដែលបានចម្លងទុកទេ');
      return;
    }
    const nextStep = activeClipboard.pasteGeneration + 1;
    const { pasted, selectedIds: newIds } = pasteCopiedElements(
      activeClipboard.elements,
      {
        pasteStep: nextStep,
        maxWidth: activeSlide.logicalWidth,
        maxHeight: activeSlide.logicalHeight,
      }
    );
    if (pasted.length === 0) return;
    const key = activeSlide.meta.key;
    const currentList = elementsMap[key] ?? activeSlide.elements;
    const nextList = [...currentList, ...pasted];
    setElementsMap((prev) => ({ ...prev, [key]: nextList }));
    updateClipboard((prev) => ({ ...prev, pasteGeneration: nextStep }));
    setSelectedElIds(newIds);
    setPresentTool('text');
    onSyncSlideElements?.(activeSlide.meta.questionId, activeSlide.meta.pageIndex, nextList);
    showSlideToast(`បានបិទភ្ជាប់ធាតុ ${pasted.length} លើស្លាយ!`);
  }, [
    activeSlide,
    activeClipboard.elements,
    activeClipboard.pasteGeneration,
    elementsMap,
    updateClipboard,
    onSyncSlideElements,
    showSlideToast,
  ]);

  const handleCopySlideFormat = useCallback(() => {
    if (selectedSlideElement) {
      const fmt = extractFormatFromElement(selectedSlideElement);
      updateClipboard((prev) => ({ ...prev, copiedFormat: fmt }));
      setFormatPainterActive(true);
      showSlideToast(
        `បានចម្លង${describeCopiedFormatLabel(fmt)} — ចុចលើធាតុ ១ ឬច្រើនដើម្បីដាក់ទម្រង់!`
      );
      return;
    }
    if (presentTool === 'text') {
      const fmt = extractFormatFromWordState(wordSelectionState);
      updateClipboard((prev) => ({ ...prev, copiedFormat: fmt }));
      setFormatPainterActive(true);
      showSlideToast(
        'បានចម្លងទម្រង់អក្សរ Word — ចុចលើអក្សរ Word ឬ TextBox/តារាង ដើម្បីដាក់ទម្រង់!'
      );
      return;
    }
    showSlideToast('សូមចូល "កែអក្សរ" ឬជ្រើសរើសធាតុ ១ មុននឹងចម្លងទម្រង់');
  }, [selectedSlideElement, presentTool, wordSelectionState, updateClipboard, showSlideToast]);

  const handleApplySlideFormat = useCallback(() => {
    const fmt = activeClipboard.copiedFormat;
    if (!fmt) {
      showSlideToast('សូមចុច "ចម្លងទម្រង់" ជាមុនសិន');
      return;
    }
    if (selectedElIds.length > 0 && activeSlide) {
      const { nextElements, updatedCount } = applyFormatToElements(
        activeElements,
        selectedElIds,
        fmt,
        activeSlide.logicalWidth
      );
      if (updatedCount === 0) {
        showSlideToast('ទម្រង់ដែលបានចម្លងមិនត្រូវគ្នានឹងធាតុដែលបានជ្រើសទេ');
        return;
      }
      const key = activeSlide.meta.key;
      setElementsMap((prev) => ({ ...prev, [key]: nextElements }));
      onSyncSlideElements?.(activeSlide.meta.questionId, activeSlide.meta.pageIndex, nextElements);
      setFormatPainterActive(false);
      showSlideToast(`បានដាក់ទម្រង់លើធាតុ ${updatedCount} ដោយជោគជ័យ!`);
      return;
    }
    if (presentTool === 'text') {
      const applied = wordEditorRef.current?.applyCopiedFormat(fmt) ?? false;
      if (applied) {
        setFormatPainterActive(false);
        showSlideToast('បានដាក់ទម្រង់អក្សរលើ Word ដោយជោគជ័យ!');
      } else {
        showSlideToast('ទម្រង់រូបភាពមិនអាចដាក់លើអត្ថបទ Word បានទេ');
      }
      return;
    }
    showSlideToast('សូមជ្រើសរើសធាតុ ១ ឬច្រើន ឬចុចលើអត្ថបទ Word');
  }, [
    activeClipboard.copiedFormat,
    selectedElIds,
    activeSlide,
    activeElements,
    presentTool,
    onSyncSlideElements,
    showSlideToast,
  ]);

  const handleTapSlideElementWithPainter = useCallback(
    (targetId: string) => {
      const fmt = activeClipboard.copiedFormat;
      if (!fmt || !activeSlide) {
        setFormatPainterActive(false);
        return;
      }
      const { nextElements, updatedCount } = applyFormatToElements(
        activeElements,
        [targetId],
        fmt,
        activeSlide.logicalWidth
      );
      if (updatedCount > 0) {
        const key = activeSlide.meta.key;
        setElementsMap((prev) => ({ ...prev, [key]: nextElements }));
        onSyncSlideElements?.(activeSlide.meta.questionId, activeSlide.meta.pageIndex, nextElements);
        setSelectedElIds([targetId]);
        showSlideToast('បានដាក់ទម្រង់លើធាតុ!');
      } else {
        showSlideToast('ទម្រង់ដែលបានចម្លងមិនត្រូវគ្នានឹងប្រភេទធាតុនេះទេ');
      }
    },
    [activeClipboard.copiedFormat, activeSlide, activeElements, onSyncSlideElements, showSlideToast]
  );

  const handleAddSlideTextBox = () => {
    if (!activeSlide) return;
    const key = activeSlide.meta.key;
    const currentList = elementsMap[key] ?? activeSlide.elements;
    const offset = (currentList.length % 4) * 18;
    const nextBox: PaperTextBoxElement = createTextBoxElement({
      x: Math.round(activeSlide.logicalWidth * 0.16) + offset,
      y: Math.round(activeSlide.logicalHeight * 0.2) + offset,
      fontSize: wordFontSize,
      color: wordColor,
      text: 'សរសេរអក្សរទីនេះ...',
    });
    const nextList = [...currentList, nextBox];
    setElementsMap((prev) => ({ ...prev, [key]: nextList }));
    setSelectedElIds([nextBox.id]);
    setPresentTool('text');
    onSyncSlideElements?.(activeSlide.meta.questionId, activeSlide.meta.pageIndex, nextList);
  };

  const handleInsertSlideImageFile = (file: File) => {
    if (!activeSlide) return;
    const targetKey = activeSlide.meta.key;
    const targetQId = activeSlide.meta.questionId;
    const targetPageIdx = activeSlide.meta.pageIndex;
    const targetLogicalW = activeSlide.logicalWidth;
    const targetLogicalH = activeSlide.logicalHeight;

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
        const currentList = elementsMap[targetKey] ?? activeSlide.elements;
        const offset = (currentList.length % 4) * 20;
        const imgEl = createImageElement({
          x: Math.round(targetLogicalW * 0.2) + offset,
          y: Math.round(targetLogicalH * 0.16) + offset,
          src: finalSrc,
          naturalWidth: img.naturalWidth,
          naturalHeight: img.naturalHeight,
          maxInitialWidth: Math.min(340, Math.round(targetLogicalW * 0.45)),
        });
        const nextList = [...currentList, imgEl];
        setElementsMap((prev) => ({ ...prev, [targetKey]: nextList }));
        setSelectedElIds([imgEl.id]);
        setPresentTool('text');
        onSyncSlideElements?.(targetQId, targetPageIdx, nextList);
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  };

  // Keyboard shortcuts (navigation, presenter tools, Copy/Paste/Delete elements)
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (editingSlideImageId) {
        if (e.key === 'Escape') {
          setEditingSlideImageId(null);
        }
        return;
      }

      if (e.key === 'Escape') {
        if (editingHeaderQId) {
          setEditingHeaderQId(null);
          return;
        }
        if (formatPainterActive) {
          setFormatPainterActive(false);
          return;
        }
        if (selectedElIds.length > 0) {
          setSelectedElIds([]);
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

      if (viewMode === 'present' && (e.ctrlKey || e.metaKey)) {
        const lower = e.key.toLowerCase();
        if (lower === 'c' && selectedElIds.length > 0) {
          e.preventDefault();
          handleCopySlideElements();
          return;
        }
        if (lower === 'v' && activeClipboard.elements.length > 0) {
          e.preventDefault();
          handlePasteSlideElements();
          return;
        }
        if (lower === 'd' && selectedElIds.length > 0 && activeSlide) {
          e.preventDefault();
          const copied = copySelectedElements(activeElements, selectedElIds);
          const { pasted, selectedIds: newIds } = pasteCopiedElements(copied, {
            pasteStep: 1,
            maxWidth: activeSlide.logicalWidth,
            maxHeight: activeSlide.logicalHeight,
          });
          if (pasted.length > 0) {
            const nextList = [...activeElements, ...pasted];
            handleReplaceSlideElements(nextList);
            setSelectedElIds(newIds);
            showSlideToast(`បានចម្លងស្ទួនធាតុ ${pasted.length}!`);
          }
          return;
        }
      }

      if (
        viewMode === 'present' &&
        presentTool === 'text' &&
        (e.key === 'Delete' || e.key === 'Backspace') &&
        selectedElIds.length > 0
      ) {
        e.preventDefault();
        handleDeleteSelectedSlideElements();
        return;
      }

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
  }, [
    open,
    viewMode,
    presentTool,
    editingSlideImageId,
    editingHeaderQId,
    formatPainterActive,
    selectedElIds,
    activeClipboard.elements.length,
    activeSlide,
    activeElements,
    goStep,
    handleCloseModal,
    handleToggleFullscreen,
    handleCopySlideElements,
    handlePasteSlideElements,
    handleReplaceSlideElements,
    handleDeleteSelectedSlideElements,
    showSlideToast,
  ]);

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

  // Apply direct GPU transform on pointer overlay without re-rendering React tree on every move
  const applyPointerOverlayTransform = useCallback((x: number, y: number) => {
    const node = pointerOverlayRef.current;
    if (!node) return;
    node.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    node.dataset.pointerX = String(Math.round(x));
    node.dataset.pointerY = String(Math.round(y));
  }, []);

  const schedulePointerPosition = useCallback(
    (rawX: number, rawY: number) => {
      const container = stageContainerRef.current;
      const maxW = container ? container.clientWidth : stageSize.width;
      const maxH = container ? container.clientHeight : stageSize.height;
      const x = Math.max(0, Math.min(maxW, rawX));
      const y = Math.max(0, Math.min(maxH, rawY));
      pointerCoordsRef.current = { x, y };
      if (!pointerVisible) {
        setPointerVisible(true);
      }
      if (castCodeRef.current && lastCastPayloadRef.current) {
        const slideW = Math.max(400, Math.round(activeSlide?.logicalWidth ?? 800));
        const slideH =
          Math.max(300, Math.round(activeSlide?.logicalHeight ?? 560)) + SLIDE_HEADER_HEIGHT;
        const padPx = maxW < 640 ? 8 : hideChrome ? 10 : 20;
        const scaleNow = computePresentationStageScale(maxW, maxH, slideW, slideH, padPx);
        const scaledSlideW = Math.max(1, slideW * scaleNow);
        const scaledSlideH = Math.max(1, slideH * scaleNow);
        const offsetX = (maxW - scaledSlideW) / 2;
        const offsetY = (maxH - scaledSlideH) / 2;
        const nx = Math.max(0, Math.min(1, (x - offsetX) / scaledSlideW));
        const ny = Math.max(0, Math.min(1, (y - offsetY) / scaledSlideH));
        pointerNormRef.current = { x: nx, y: ny };

        const now = Date.now();
        if (now - castPointerLocalAtRef.current >= 45) {
          castPointerLocalAtRef.current = now;
          const nextState: TvCastSessionState = {
            ...lastCastPayloadRef.current,
            pointerVisible: true,
            pointerNormX: nx,
            pointerNormY: ny,
            pointerStyle,
            updatedAtMs: now,
          };
          lastCastPayloadRef.current = nextState;
          publishLocalTvCastState(nextState);
          if (auth.currentUser && now - castPointerCloudAtRef.current >= 450) {
            castPointerCloudAtRef.current = now;
            pushCastCloudState(nextState);
          }
        }
      }
      if (pointerRafRef.current === null) {
        pointerRafRef.current = window.requestAnimationFrame(() => {
          pointerRafRef.current = null;
          const coords = pointerCoordsRef.current;
          if (coords) {
            applyPointerOverlayTransform(coords.x, coords.y);
          }
        });
      }
    },
    [
      pointerVisible,
      stageSize.width,
      stageSize.height,
      applyPointerOverlayTransform,
      activeSlide,
      hideChrome,
      pointerStyle,
      pushCastCloudState,
    ]
  );

  // Sync overlay transform immediately when pointer becomes visible or style changes
  useEffect(() => {
    if (viewMode !== 'present' || presentTool !== 'pointer' || !pointerVisible) return;
    const coords = pointerCoordsRef.current;
    if (coords) {
      applyPointerOverlayTransform(coords.x, coords.y);
    }
  }, [viewMode, presentTool, pointerVisible, pointerStyle, pointerSize, applyPointerOverlayTransform]);

  // Cancel any pending rAF when modal closes or unmounts
  useEffect(() => {
    return () => {
      if (pointerRafRef.current !== null) {
        window.cancelAnimationFrame(pointerRafRef.current);
        pointerRafRef.current = null;
      }
    };
  }, []);

  const ensurePointerPreviewVisible = useCallback(() => {
    if (!pointerCoordsRef.current) {
      const container = stageContainerRef.current;
      const w = container ? container.clientWidth : stageSize.width;
      const h = container ? container.clientHeight : stageSize.height;
      pointerCoordsRef.current = { x: Math.round(w / 2), y: Math.round(h / 2) };
    }
    setPointerVisible(true);
  }, [stageSize.width, stageSize.height]);

  const handlePointerSurfaceDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (presentTool !== 'pointer' || viewMode !== 'present') return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointerId
    }
    pointerDragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
    };
    const container = stageContainerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    schedulePointerPosition(e.clientX - rect.left, e.clientY - rect.top);
  };

  const handlePointerSurfaceMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (presentTool !== 'pointer' || viewMode !== 'present') return;
    const drag = pointerDragRef.current;
    if (drag && drag.pointerId === e.pointerId) {
      if (!drag.moved) {
        const dist = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
        if (dist > 8) drag.moved = true;
      }
    } else if (e.pointerType !== 'mouse') {
      // For touch/stylus, track smoothly while pressed/captured
      return;
    }

    const container = stageContainerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    schedulePointerPosition(e.clientX - rect.left, e.clientY - rect.top);
  };

  const handlePointerSurfaceUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = pointerDragRef.current;
    if (drag && drag.pointerId === e.pointerId) {
      const wasTap = e.type === 'pointerup' && !drag.moved;
      pointerDragRef.current = null;
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore if pointer capture already released
      }

      if (wasTap && presentTool === 'pointer' && viewMode === 'present') {
        const container = stageContainerRef.current;
        if (container) {
          const rect = container.getBoundingClientRect();
          const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
          const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
          const id = rippleIdRef.current++;
          setRipples((prev) => [...prev.slice(-2), { id, x, y }]);
          window.setTimeout(() => {
            setRipples((prev) => prev.filter((r) => r.id !== id));
          }, 480);
        }
      }
    }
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
                {/* Compact Slide Copy / Duplicate / Cut / Paste inside Presentation Header */}
                {activeSlide && (
                  <div className="hidden md:flex items-center gap-1 bg-slate-800/90 border border-slate-700 p-0.5 rounded-lg shrink-0">
                    <button
                      type="button"
                      data-testid="present-slide-copy-btn"
                      onClick={handleCopyActiveSlide}
                      title="ចម្លងស្លាយនេះ"
                      aria-label="ចម្លងស្លាយនេះ"
                      className="min-h-[30px] px-2 rounded-md hover:bg-slate-700 text-slate-200 text-[11px] font-bold flex items-center gap-1 whitespace-nowrap"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span className="hidden xl:inline">ចម្លង</span>
                    </button>
                    <button
                      type="button"
                      data-testid="present-slide-duplicate-btn"
                      onClick={handleDuplicateActiveSlide}
                      disabled={pageLocked}
                      title="ស្ទួនស្លាយនេះ"
                      aria-label="ស្ទួនស្លាយនេះ"
                      className="min-h-[30px] px-2 rounded-md hover:bg-indigo-600/40 text-indigo-200 text-[11px] font-bold flex items-center gap-1 disabled:opacity-40 whitespace-nowrap"
                    >
                      <CopyPlus className="w-3.5 h-3.5" />
                      <span className="hidden xl:inline">ស្ទួន</span>
                    </button>
                    <button
                      type="button"
                      data-testid="present-slide-cut-btn"
                      onClick={handleCutActiveSlide}
                      disabled={pageLocked}
                      title="កាត់ស្លាយនេះ"
                      aria-label="កាត់ស្លាយនេះ"
                      className="min-h-[30px] px-2 rounded-md hover:bg-amber-600/30 text-amber-200 text-[11px] font-bold flex items-center gap-1 disabled:opacity-40 whitespace-nowrap"
                    >
                      <Scissors className="w-3.5 h-3.5" />
                      <span className="hidden xl:inline">កាត់</span>
                    </button>
                    <button
                      type="button"
                      data-testid="present-slide-paste-btn"
                      onClick={handlePasteAfterActiveSlide}
                      disabled={!hasCopiedPage || pageLocked}
                      title="បិទភ្ជាប់ស្លាយ"
                      aria-label="បិទភ្ជាប់ស្លាយ"
                      className={`min-h-[30px] px-2 rounded-md text-[11px] font-bold flex items-center gap-1 disabled:opacity-40 whitespace-nowrap ${
                        hasCopiedPage
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          : 'text-slate-500'
                      }`}
                    >
                      <ClipboardPaste className="w-3.5 h-3.5" />
                      <span className="hidden xl:inline">បិទភ្ជាប់</span>
                    </button>
                  </div>
                )}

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

            {/* Smart TV, Wired LCD & Mobile QR Cast Button (always accessible in preview & present) */}
            <button
              type="button"
              data-testid="slideshow-tv-cast-btn"
              onClick={() => {
                if (castCode) {
                  setCastPopoverOpen((prev) => !prev);
                } else {
                  handleOpenCastLobby();
                }
              }}
              title="បញ្ចាំងស្លាយទៅ Smart TV, LCD និងទូរស័ព្ទ (QR Code)"
              aria-label="បញ្ចាំងស្លាយទៅ Smart TV LCD ឬទូរស័ព្ទ"
              className={`min-h-[34px] px-2 sm:px-2.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 ${
                castCode
                  ? castBroadcasting
                    ? 'bg-emerald-600/20 border-emerald-500/70 text-emerald-300 hover:bg-emerald-600/30'
                    : 'bg-amber-600/20 border-amber-500/70 text-amber-200 hover:bg-amber-600/30'
                  : 'bg-indigo-600/20 border-indigo-500/50 text-indigo-200 hover:bg-indigo-600/35'
              }`}
            >
              {castCode ? (
                <>
                  <span
                    className={`w-2 h-2 rounded-full animate-pulse shrink-0 ${
                      castBroadcasting ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                  />
                  {castShareMode === 'screen' ? (
                    <MonitorUp className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Radio className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="tabular-nums">
                    {castShareMode === 'screen'
                      ? 'SHARE'
                      : castBroadcasting
                        ? 'LIVE'
                        : 'រង់ចាំ'}{' '}
                    · {formatTvCodeDisplay(castCode)}
                  </span>
                </>
              ) : (
                <>
                  <Tv className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">បញ្ចាំង TV/QR</span>
                  <span className="sm:hidden">TV/QR</span>
                </>
              )}
            </button>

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

      {/* Smart TV / Wired LCD / Mobile QR Broadcast Control Popover */}
      {castCode && castPopoverOpen && (
        <div
          data-testid="tv-cast-popover"
          className="fixed top-12 sm:top-14 right-3 sm:right-5 z-[70] w-[min(390px,calc(100vw-1.5rem))] max-h-[calc(100vh-4.5rem)] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl p-4 text-slate-100 space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div
                className={`flex items-center gap-1.5 text-xs font-bold ${
                  castBroadcasting ? 'text-emerald-400' : 'text-amber-300'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full animate-pulse ${
                    castBroadcasting ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
                <span>
                  {castBroadcasting
                    ? 'កំពុងបញ្ចាំងផ្ទាល់ស្របពេលគ្នា (LIVE)'
                    : 'រួចរាល់ — ស្កែន QR ឬភ្ជាប់ TV/LCD ជាមុន'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                ទូរស័ព្ទ Smart TV និង LCD ពុំចាំបាច់មានគណនីឡើយ
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCastPopoverOpen(false)}
              aria-label="បិទផ្ទាំងគ្រប់គ្រង TV"
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 2-Tab Mode Switcher: Slideshow Cast vs Live Share Screen */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800">
            <button
              type="button"
              data-testid="tv-mode-slides-btn"
              onClick={() => {
                setCastPanelTab('slides');
                if (castShareMode === 'screen') {
                  handleStopScreenShare(true);
                }
              }}
              className={`min-h-[36px] px-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                castPanelTab === 'slides'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
              }`}
            >
              <Tv className="w-3.5 h-3.5 shrink-0" />
              <span>បញ្ចាំងស្លាយ</span>
            </button>
            <button
              type="button"
              data-testid="tv-mode-screen-btn"
              onClick={() => {
                setCastPanelTab('screen');
                setScreenShareError('');
              }}
              className={`min-h-[36px] px-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                castPanelTab === 'screen'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
              }`}
            >
              <MonitorUp className="w-3.5 h-3.5 shrink-0" />
              <span>Share Screen</span>
            </button>
          </div>

          {/* QR Code (Phone) + 6-digit Code (Smart TV) */}
          <div className="rounded-xl bg-slate-950 border border-slate-700/80 p-3 flex items-center gap-3.5">
            <div className="flex flex-col items-center shrink-0">
              <QrCodeImage
                value={buildTvCastUrl(castCode, 'short')}
                size={112}
                alt="QR Code សម្រាប់ស្កែនមើលស្លាយលើទូរស័ព្ទ"
              />
              <span className="text-[10px] font-bold text-slate-300 mt-1.5">
                ស្កែនមើលលើទូរស័ព្ទ
              </span>
            </div>

            <div className="flex-1 min-w-0 space-y-2.5">
              <div>
                <div className="text-[10px] font-bold text-slate-400">
                  លេខកូដ Smart TV / ទូរស័ព្ទ
                </div>
                <div
                  data-testid="tv-cast-code-display"
                  className="text-2xl font-extrabold tracking-[0.16em] text-indigo-300 tabular-nums mt-0.5"
                >
                  {formatTvCodeDisplay(castCode)}
                </div>
              </div>

              <button
                type="button"
                data-testid="tv-copy-code-btn"
                onClick={() => void handleCopyCastText(castCode, 'code')}
                className="w-full min-h-[34px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 transition"
              >
                {copiedCastField === 'code' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>បានចម្លងកូដ</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>ចម្លងលេខកូដ</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Short Link for Smart TV / Phone Browser */}
          <div className="space-y-1">
            <div className="text-[11px] font-semibold text-slate-300">
              តំណភ្ជាប់ខ្លី (Smart TV / ទូរស័ព្ទ មិនបាច់គណនី)៖
            </div>
            <div className="flex items-center gap-1.5">
              <div
                data-testid="tv-short-link-display"
                className="flex-1 min-w-0 px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-indigo-200 truncate font-mono font-semibold"
              >
                {formatShortDisplayLink(castCode)}
              </div>
              <button
                type="button"
                data-testid="tv-copy-link-btn"
                onClick={() => void handleCopyCastText(buildTvCastUrl(castCode, 'short'), 'link')}
                title="ចម្លងតំណភ្ជាប់ខ្លី"
                className="min-h-[36px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1 shrink-0"
              >
                {copiedCastField === 'link' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {castPanelTab === 'slides' ? (
            <>
              {/* Primary Slideshow Broadcast Start / Pause Control Button */}
              {!castBroadcasting || castShareMode === 'screen' ? (
                <button
                  type="button"
                  data-testid="tv-start-broadcast-btn"
                  onClick={handleLaunchBroadcast}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-lg transition"
                >
                  <Play className="w-4 h-4 fill-current shrink-0" />
                  <span>ចាប់ផ្តើមបញ្ចាំងស្របពេលគ្នា</span>
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="tv-pause-broadcast-btn"
                  onClick={handlePauseBroadcast}
                  className="w-full min-h-[42px] px-4 rounded-xl bg-amber-600/25 hover:bg-amber-600/40 border border-amber-500/60 text-amber-200 text-xs font-extrabold flex items-center justify-center gap-2 transition"
                >
                  <Pause className="w-4 h-4 shrink-0" />
                  <span>ផ្អាកអេក្រង់ទស្សនិកជនទៅផ្ទាំងរង់ចាំ</span>
                </button>
              )}
            </>
          ) : (
            <div className="space-y-2.5" data-testid="tv-screen-share-panel">
              {castShareMode === 'screen' ? (
                <div className="rounded-xl bg-emerald-950/60 border border-emerald-500/50 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs font-bold text-emerald-300">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      <span>
                        {activeScreenSource === 'camera'
                          ? 'កំពុង Share កាមេរ៉ាផ្ទាល់'
                          : activeScreenSource === 'app'
                            ? 'កំពុង Share អេក្រង់ផ្ទាល់'
                            : 'កំពុង Share Screen ពេញ'}
                      </span>
                    </span>
                    <span className="tabular-nums text-[11px] text-emerald-200">
                      {screenSharePeerCount} ឧបករណ៍
                    </span>
                  </div>
                  <p className="text-[11px] text-emerald-100/80 leading-snug">
                    {activeScreenSource === 'app'
                      ? 'រាល់ការសរសេរ គូរ ប្តូរស្លាយ និង Pointer នឹងផ្សាយផ្ទាល់ទៅ TV, LCD និងទូរស័ព្ទភ្លាមៗ។'
                      : 'Smart TV, LCD និងទូរស័ព្ទដែលស្កែន QR កំពុងមើលផ្ទាល់ដោយមិនបាច់ចូលគណនី។'}
                  </p>
                  {activeScreenSource === 'app' && (
                    <button
                      type="button"
                      data-testid="tv-mirror-present-btn"
                      onClick={() => {
                        setCastPopoverOpen(false);
                        void enterFullscreenPresentation(slideIdx);
                      }}
                      className="w-full min-h-[38px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
                    >
                      <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                      <span>បន្តសរសេរ & បញ្ចាំងផ្ទាល់</span>
                    </button>
                  )}
                  {activeScreenSource === 'camera' && (
                    <button
                      type="button"
                      data-testid="tv-flip-camera-btn"
                      onClick={() => {
                        const nextFacing = cameraFacing === 'environment' ? 'user' : 'environment';
                        void handleStartScreenShare('camera', nextFacing);
                      }}
                      className="w-full min-h-[38px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 transition"
                    >
                      <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        ប្តូរកាមេរ៉ា ({cameraFacing === 'environment' ? 'មុខ' : 'ក្រោយ'})
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="tv-stop-screen-share-btn"
                    onClick={() => handleStopScreenShare(true)}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition"
                  >
                    <Square className="w-3.5 h-3.5 fill-current shrink-0" />
                    <span>បញ្ឈប់ Share Screen (ត្រឡប់ស្លាយ)</span>
                  </button>
                </div>
              ) : (
                <>
                  {/* Universal 3-Source Selector: works on Phone, Tablet & PC */}
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800">
                    <button
                      type="button"
                      data-testid="tv-source-app-btn"
                      onClick={() => {
                        setScreenShareSource('app');
                        setScreenShareError('');
                      }}
                      className={`min-h-[42px] px-1.5 py-1.5 rounded-lg text-[11px] font-bold flex flex-col items-center justify-center gap-1 transition ${
                        screenShareSource === 'app'
                          ? 'bg-emerald-600/25 border border-emerald-500/70 text-emerald-200'
                          : 'border border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                      }`}
                    >
                      <Smartphone className="w-3.5 h-3.5 shrink-0" />
                      <span className="leading-none">អេក្រង់ផ្ទាល់</span>
                    </button>
                    <button
                      type="button"
                      data-testid="tv-source-display-btn"
                      onClick={() => {
                        setScreenShareSource('display');
                        setScreenShareError('');
                      }}
                      className={`min-h-[42px] px-1.5 py-1.5 rounded-lg text-[11px] font-bold flex flex-col items-center justify-center gap-1 transition ${
                        screenShareSource === 'display'
                          ? 'bg-emerald-600/25 border border-emerald-500/70 text-emerald-200'
                          : 'border border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                      }`}
                    >
                      <MonitorUp className="w-3.5 h-3.5 shrink-0" />
                      <span className="leading-none">អេក្រង់ពេញ</span>
                    </button>
                    <button
                      type="button"
                      data-testid="tv-source-camera-btn"
                      onClick={() => {
                        setScreenShareSource('camera');
                        setScreenShareError('');
                      }}
                      className={`min-h-[42px] px-1.5 py-1.5 rounded-lg text-[11px] font-bold flex flex-col items-center justify-center gap-1 transition ${
                        screenShareSource === 'camera'
                          ? 'bg-emerald-600/25 border border-emerald-500/70 text-emerald-200'
                          : 'border border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                      }`}
                    >
                      <Camera className="w-3.5 h-3.5 shrink-0" />
                      <span className="leading-none">កាមេរ៉ា</span>
                    </button>
                  </div>

                  <p className="text-[11px] text-slate-300 leading-relaxed bg-slate-950/70 border border-slate-800 rounded-xl px-3 py-2">
                    {screenShareSource === 'app'
                      ? 'ដំណើរការលើទូរស័ព្ទ Tablet និងកុំព្យូទ័រគ្រប់ប្រភេទ — ផ្សាយស្លាយ ការសរសេរផ្ទាល់ និង Pointer ទៅ TV, LCD និងទូរស័ព្ទ។'
                      : screenShareSource === 'camera'
                        ? 'បើកកាមេរ៉ាទូរស័ព្ទ/Tablet (មុខ ឬក្រោយ) ដើម្បីបង្ហាញក្រដាស ឬក្តារខៀនផ្ទាល់ទៅ TV, LCD និងទូរស័ព្ទ។'
                        : screenShareCaps.supportsDisplayMedia
                          ? 'បង្ហាញអេក្រង់កុំព្យូទ័រ កម្មវិធី ឬ Tab ពេញទៅ TV, LCD និងទូរស័ព្ទដោយប្រើលេខកូដដដែល។'
                          : 'លើទូរស័ព្ទ/Tablet នេះ នឹងប្តូរទៅ «អេក្រង់ផ្ទាល់» ដោយស្វ័យប្រវត្តិពេលចុចចាប់ផ្តើម ដើម្បី Share បានភ្លាមៗ។'}
                  </p>

                  <button
                    type="button"
                    data-testid="tv-start-screen-share-btn"
                    onClick={() => void handleStartScreenShare(screenShareSource)}
                    className="w-full min-h-[48px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-lg transition"
                  >
                    {screenShareSource === 'camera' ? (
                      <Camera className="w-4 h-4 shrink-0" />
                    ) : screenShareSource === 'app' ? (
                      <Smartphone className="w-4 h-4 shrink-0" />
                    ) : (
                      <MonitorUp className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      {screenShareSource === 'camera'
                        ? 'ចាប់ផ្តើម Share កាមេរ៉ា'
                        : screenShareSource === 'app'
                          ? 'ចាប់ផ្តើម Share អេក្រង់ផ្ទាល់'
                          : 'ចាប់ផ្តើម Share Screen'}
                    </span>
                  </button>
                </>
              )}

              {screenShareError && (
                <div
                  data-testid="tv-screen-share-error"
                  className="text-[11px] rounded-xl px-3 py-2 border bg-rose-950/60 border-rose-500/50 text-rose-200 leading-snug"
                >
                  {screenShareError}
                </div>
              )}
            </div>
          )}

          {/* Wired LCD / Extended Screen Direct Window Link */}
          <a
            href={buildTvCastUrl(castCode, 'lcd')}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="tv-open-lcd-link"
            className="w-full min-h-[40px] px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition"
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            <span>បើកអេក្រង់ LCD / អេក្រង់ទី ២</span>
          </a>

          {/* Cloud Sync Status */}
          <div
            className={`text-[11px] rounded-xl px-3 py-2 border leading-snug ${
              castCloudStatus === 'live'
                ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-200'
                : 'bg-amber-950/50 border-amber-700/60 text-amber-200'
            }`}
          >
            {castCloudStatus === 'live'
              ? '✓ Smart TV · ទូរស័ព្ទ (QR) · LCD ភ្ជាប់ផ្ទាល់រួចរាល់ហើយ'
              : castCloudStatus === 'needs-auth'
                ? 'LCD ដំណើរការហើយ — Admin សូមចូលគណនី Google ដើម្បីផ្ញើទៅ Smart TV & ទូរស័ព្ទ (ទស្សនិកជនមិនបាច់គណនីទេ)'
                : castCloudStatus === 'error'
                  ? 'LCD ដំណើរការហើយ — មិនអាចផ្ញើទៅអ៊ីនធឺណិតបានទេ (សូមពិនិត្យបណ្តាញ)'
                  : 'កំពុងភ្ជាប់សេវាបញ្ចាំង...'}
          </div>

          <button
            type="button"
            data-testid="tv-stop-cast-btn"
            onClick={() => stopCastingSession(true)}
            className="w-full min-h-[36px] rounded-xl bg-rose-600/15 hover:bg-rose-600 border border-rose-500/40 text-rose-200 hover:text-white text-xs font-bold transition"
          >
            បញ្ឈប់ការបញ្ចាំង
          </button>
        </div>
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
                        onClick={() => {
                          if (castCodeRef.current && !castBroadcastingRef.current) {
                            handleLaunchBroadcast();
                          } else {
                            void enterFullscreenPresentation(slideIdx);
                          }
                        }}
                        className="w-full lg:w-auto min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-lg transition whitespace-nowrap shrink-0"
                      >
                        <Play className="w-4 h-4 fill-current shrink-0" />
                        <span>
                          {castCode && !castBroadcasting
                            ? 'ចាប់ផ្តើមបញ្ចាំងស្របពេលគ្នា'
                            : 'ចាប់ផ្តើមបញ្ចាំងពេញអេក្រង់'}
                        </span>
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

                  {/* Slide Copy / Duplicate / Cut / Paste Bar in Preview */}
                  <div
                    data-testid="slideshow-slide-clipboard-bar"
                    className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800/80"
                  >
                    <button
                      type="button"
                      data-testid="slideshow-slide-copy-btn"
                      onClick={handleCopyActiveSlide}
                      className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5 shrink-0" />
                      <span>ចម្លងស្លាយ</span>
                    </button>
                    <button
                      type="button"
                      data-testid="slideshow-slide-duplicate-btn"
                      onClick={handleDuplicateActiveSlide}
                      disabled={pageLocked}
                      className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-indigo-600/25 hover:bg-indigo-600/40 border border-indigo-500/40 text-indigo-200 text-xs font-bold flex items-center justify-center gap-1.5 transition disabled:opacity-40 whitespace-nowrap shrink-0"
                    >
                      <CopyPlus className="w-3.5 h-3.5 shrink-0" />
                      <span>ស្ទួនស្លាយ</span>
                    </button>
                    <button
                      type="button"
                      data-testid="slideshow-slide-cut-btn"
                      onClick={handleCutActiveSlide}
                      disabled={pageLocked}
                      className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-500/40 text-amber-200 text-xs font-bold flex items-center justify-center gap-1.5 transition disabled:opacity-40 whitespace-nowrap shrink-0"
                    >
                      <Scissors className="w-3.5 h-3.5 shrink-0" />
                      <span>កាត់ស្លាយ</span>
                    </button>
                    <button
                      type="button"
                      data-testid="slideshow-slide-paste-btn"
                      onClick={handlePasteAfterActiveSlide}
                      disabled={!hasCopiedPage || pageLocked}
                      className={`min-h-[36px] px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition disabled:opacity-40 whitespace-nowrap shrink-0 ${
                        hasCopiedPage
                          ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-500 text-white'
                          : 'bg-slate-800/70 border-slate-700 text-slate-500'
                      }`}
                    >
                      <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
                      <span>បិទភ្ជាប់ស្លាយ</span>
                    </button>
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
            className={`relative flex-1 min-h-0 flex items-center justify-center overflow-hidden bg-slate-950 ${
              presentTool === 'pointer' ? 'cursor-none touch-none' : ''
            }`}
          >
            {/* Dedicated Touch/Mouse Capture Surface for Laser, Spotlight & Big Arrow (Never jumps slides on drag) */}
            {presentTool === 'pointer' && (
              <div
                data-testid="presentation-pointer-surface"
                onPointerDown={handlePointerSurfaceDown}
                onPointerMove={handlePointerSurfaceMove}
                onPointerUp={handlePointerSurfaceUpOrCancel}
                onPointerCancel={handlePointerSurfaceUpOrCancel}
                onPointerLeave={(e) => {
                  if (e.pointerType === 'mouse' && !pointerDragRef.current) {
                    setPointerVisible(false);
                  }
                }}
                style={{ touchAction: 'none' }}
                className="absolute inset-0 z-30 cursor-none select-none touch-none"
              />
            )}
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

            {/* Format Painter Active Banner or Live Status Feedback */}
            {(formatPainterActive || slideToast) && (
              <div className="absolute top-2.5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 max-w-[92%] px-3 py-1.5 rounded-xl bg-slate-900/95 border border-amber-400/60 text-white text-xs font-semibold shadow-xl backdrop-blur-md">
                {formatPainterActive && activeClipboard.copiedFormat ? (
                  <>
                    <Paintbrush className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="truncate">
                      កំពុងចម្លង{describeCopiedFormatLabel(activeClipboard.copiedFormat)} — ចុចលើធាតុ ឬអក្សរ Word ដើម្បីដាក់ទម្រង់
                    </span>
                    <button
                      type="button"
                      onClick={() => setFormatPainterActive(false)}
                      aria-label="បោះបង់ការចម្លងទម្រង់"
                      className="p-0.5 rounded hover:bg-slate-700 text-slate-300 shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <span className="truncate">{slideToast}</span>
                )}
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
                  {(() => {
                    const activeBgCss = resolvePaperBackgroundCss(activeSlide.paperBackground);
                    const activeBgDark = isPaperBackgroundDark(activeSlide.paperBackground);
                    return (
                      <div
                        style={{
                          width: `${activeSlideTotalW}px`,
                          height: `${activeSlideBodyH}px`,
                          ...(activeBgCss
                            ? {
                                background: activeBgCss,
                                color: activeBgDark ? '#f8fafc' : '#0f172a',
                              }
                            : {}),
                        }}
                        className={`relative presentation-paper-sheet ${
                          activeBgCss
                            ? activeBgDark
                              ? 'paper-bg-dark'
                              : ''
                            : activeSlide.paperStyle
                        }`}
                      >
                        {activeBgCss && (
                          <div
                            aria-hidden="true"
                            data-testid="presentation-pattern-overlay"
                            className={`pointer-events-none absolute inset-0 z-0 ${activeSlide.paperStyle} paper-pattern-transparent`}
                          />
                        )}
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
                      formatPainterActive={
                        formatPainterActive &&
                        formatHasTextStyling(activeClipboard.copiedFormat) &&
                        selectedElIds.length === 0
                      }
                      onPainterApply={() => {
                        const fmt = activeClipboard.copiedFormat;
                        if (fmt && wordEditorRef.current?.applyCopiedFormat(fmt)) {
                          setFormatPainterActive(false);
                          showSlideToast('បានដាក់ទម្រង់អក្សរលើ Word!');
                        }
                      }}
                      onSelectionStateChange={setWordSelectionState}
                      onChangeBlocks={handleWordBlocksChange}
                      onEditorFocus={() => setSelectedElIds([])}
                    />

                    <PaperElementsOverlay
                      elements={activeElements}
                      interactive={presentTool === 'text'}
                      addTextOnClick={false}
                      passthroughBackground={true}
                      selectedIds={selectedElIds}
                      multiSelectMode={multiSelectMode}
                      formatPainterActive={formatPainterActive}
                      paperZoom={stageScale}
                      onSelectIds={setSelectedElIds}
                      onTapElementWithFormatPainter={handleTapSlideElementWithPainter}
                      onAddTextBoxAt={() => undefined}
                      onChangeElement={handleElementsChange}
                      onChangeElements={handleReplaceSlideElements}
                      onDeleteElement={handleDeleteSlideElement}
                      onDeleteSelected={handleDeleteSelectedSlideElements}
                      onCopySelected={handleCopySlideElements}
                      onCopyFormatSelected={handleCopySlideFormat}
                      onEditImage={(id) => setEditingSlideImageId(id)}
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
                        isPaperBackgroundDark(activeSlide.paperBackground)
                          ? 'mix-blend-normal'
                          : 'mix-blend-multiply'
                      } ${
                        isDrawingTool
                          ? 'z-30 pointer-events-auto cursor-crosshair'
                          : 'z-15 pointer-events-none'
                      }`}
                    />
                      </div>
                    );
                  })()}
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

            {/* Big Presenter Pointer Overlay (GPU-composited direct transform for smooth 60/120fps drag) */}
            {presentTool === 'pointer' && pointerVisible && (
              <div
                ref={pointerOverlayRef}
                data-testid="big-presenter-pointer"
                data-pointer-style={pointerStyle}
                style={{
                  transform: `translate3d(${pointerCoordsRef.current?.x ?? Math.round(stageSize.width / 2)}px, ${pointerCoordsRef.current?.y ?? Math.round(stageSize.height / 2)}px, 0)`,
                  willChange: 'transform',
                }}
                className="pointer-events-none absolute top-0 left-0 z-[45]"
              >
                {pointerStyle === 'laser' && (
                  <div
                    style={{
                      width: pointerPx,
                      height: pointerPx,
                      transform: 'translate(-50%, -50%)',
                      boxShadow:
                        '0 0 26px 8px rgba(239, 68, 68, 0.78), 0 0 0 3px rgba(255, 255, 255, 0.95)',
                    }}
                    className="rounded-full bg-rose-500/90 flex items-center justify-center"
                  >
                    <div className="w-2.5 h-2.5 rounded-full bg-white shadow" />
                  </div>
                )}

                {pointerStyle === 'spotlight' && (
                  <div
                    style={{
                      width: Math.round(pointerPx * 2.2),
                      height: Math.round(pointerPx * 2.2),
                      transform: 'translate(-50%, -50%)',
                      boxShadow:
                        '0 0 0 9999px rgba(2, 6, 23, 0.56), 0 0 28px 6px rgba(250, 204, 21, 0.55)',
                    }}
                    className="rounded-full bg-amber-300/10 border-4 border-amber-400"
                  />
                )}

                {pointerStyle === 'arrow' && (
                  <svg
                    width={Math.round(pointerPx * 1.15)}
                    height={Math.round(pointerPx * 1.15)}
                    viewBox="0 0 32 32"
                    style={{
                      transform: 'translate(-4px, -4px)',
                      filter: 'drop-shadow(0 4px 12px rgba(15, 23, 42, 0.7))',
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
                        onClick={() => {
                          setPointerStyle(opt.id);
                          ensurePointerPreviewVisible();
                        }}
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
                    <input
                      ref={slideImageInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleInsertSlideImageFile(file);
                        e.target.value = '';
                      }}
                    />

                    {selectedSlideElements.length > 1 ? (
                      <>
                        <span className="px-2 py-1 rounded-lg bg-indigo-600/30 border border-indigo-400/40 text-indigo-200 text-[11px] font-bold whitespace-nowrap tabular-nums shrink-0">
                          បានជ្រើស {selectedSlideElements.length} ធាតុ
                        </span>
                        {selectedSlideElements.some(
                          (el) => el.type === 'textbox' || el.type === 'table'
                        ) && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                handleBatchUpdateSlideElements((el) =>
                                  el.type === 'textbox' || el.type === 'table'
                                    ? { ...el, fontSize: clampFontSize(el.fontSize - 2) }
                                    : el
                                )
                              }
                              className="min-h-[30px] px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold shrink-0"
                            >
                              A-
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleBatchUpdateSlideElements((el) =>
                                  el.type === 'textbox' || el.type === 'table'
                                    ? { ...el, fontSize: clampFontSize(el.fontSize + 2) }
                                    : el
                                )
                              }
                              className="min-h-[30px] px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold shrink-0"
                            >
                              A+
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleBatchUpdateSlideElements((el) =>
                                  el.type === 'textbox' ? { ...el, bold: !el.bold } : el
                                )
                              }
                              aria-label="ដិតអក្សរទាំងអស់"
                              className="min-h-[30px] px-2 rounded-lg bg-slate-800 hover:bg-slate-700 shrink-0"
                            >
                              <Bold className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </>
                    ) : selectedSlideElement?.type === 'image' ? (
                      <>
                        <button
                          type="button"
                          data-testid="slide-open-image-editor-btn"
                          onClick={() => setEditingSlideImageId(selectedSlideElement.id)}
                          className="min-h-[30px] px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <Crop className="w-3 h-3" />
                          <span>កាត់ & ស៊ុម</span>
                        </button>
                        <button
                          type="button"
                          aria-label="បង្វិលស្លាយឆ្វេង 90 ដឺក្រេ"
                          onClick={() =>
                            handleElementsChange({
                              ...selectedSlideElement,
                              rotation: rotateImageAngle(selectedSlideElement.rotation, -90),
                            })
                          }
                          className="min-h-[30px] px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold flex items-center gap-0.5 whitespace-nowrap shrink-0"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>-90°</span>
                        </button>
                        <button
                          type="button"
                          aria-label="បង្វិលស្លាយស្តាំ 90 ដឺក្រេ"
                          onClick={() =>
                            handleElementsChange({
                              ...selectedSlideElement,
                              rotation: rotateImageAngle(selectedSlideElement.rotation, 90),
                            })
                          }
                          className="min-h-[30px] px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold flex items-center gap-0.5 whitespace-nowrap shrink-0"
                        >
                          <RotateCw className="w-3 h-3" />
                          <span>+90°</span>
                        </button>
                        <select
                          aria-label="គែមជ្រុងរូបភាពលើស្លាយ"
                          value={String(clampImageBorderRadius(selectedSlideElement.borderRadius))}
                          onChange={(e) =>
                            handleElementsChange({
                              ...selectedSlideElement,
                              borderRadius: clampImageBorderRadius(parseInt(e.target.value, 10)),
                            })
                          }
                          className="min-h-[30px] px-2 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-100 outline-none shrink-0"
                        >
                          <option value="0">គែម 0px</option>
                          <option value="8">គែម 8px</option>
                          <option value="16">គែម 16px</option>
                          <option value="28">គែម 28px</option>
                          <option value="120">រាងមូល</option>
                        </select>
                        <select
                          aria-label="ស៊ុមរូបភាពលើស្លាយ"
                          value={String(clampImageBorderWidth(selectedSlideElement.borderWidth))}
                          onChange={(e) =>
                            handleElementsChange({
                              ...selectedSlideElement,
                              borderWidth: clampImageBorderWidth(parseInt(e.target.value, 10)),
                            })
                          }
                          className="min-h-[30px] px-2 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-100 outline-none shrink-0"
                        >
                          <option value="0">គ្មានស៊ុម</option>
                          <option value="3">ស៊ុម 3px</option>
                          <option value="6">ស៊ុម 6px</option>
                          <option value="10">ស៊ុម 10px</option>
                        </select>
                        <select
                          aria-label="ម៉ូតស៊ុមរូបភាពលើស្លាយ"
                          value={sanitizeImageBorderStyle(selectedSlideElement.borderStyle)}
                          onChange={(e) => {
                            const nextStyle = e.target.value as ImageBorderStyle;
                            const curBw = clampImageBorderWidth(selectedSlideElement.borderWidth);
                            handleElementsChange({
                              ...selectedSlideElement,
                              borderStyle: nextStyle,
                              borderWidth:
                                curBw === 0
                                  ? nextStyle === 'double'
                                    ? 6
                                    : 4
                                  : curBw,
                            });
                          }}
                          className="min-h-[30px] px-2 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-100 outline-none shrink-0"
                        >
                          <option value="solid">ត្រង់</option>
                          <option value="dashed">ដាច់ៗ</option>
                          <option value="double">ពីរជាន់</option>
                        </select>
                        {IMAGE_BORDER_COLOR_PRESETS.slice(0, 4).map((c) => (
                          <button
                            key={c}
                            type="button"
                            aria-label={`ពណ៌ស៊ុមស្លាយ ${c}`}
                            onClick={() => {
                              const curBw = clampImageBorderWidth(
                                selectedSlideElement.borderWidth
                              );
                              handleElementsChange({
                                ...selectedSlideElement,
                                borderColor: c,
                                borderWidth: curBw === 0 ? 4 : curBw,
                              });
                            }}
                            style={{ backgroundColor: c }}
                            className={`w-5 h-5 rounded-full border-2 shrink-0 ${
                              (selectedSlideElement.borderColor || '#0f172a') === c
                                ? 'border-white scale-110'
                                : 'border-slate-500'
                            }`}
                          />
                        ))}
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            if (selectedSlideElement?.type === 'textbox') {
                              handleElementsChange({
                                ...selectedSlideElement,
                                fontSize: clampFontSize(selectedSlideElement.fontSize - 2),
                              });
                              return;
                            }
                            if (selectedSlideElement?.type === 'table') {
                              handleElementsChange({
                                ...selectedSlideElement,
                                fontSize: clampFontSize(selectedSlideElement.fontSize - 2),
                              });
                              return;
                            }
                            const next = clampFontSize(wordFontSize - 2);
                            setWordFontSize(next);
                            wordEditorRef.current?.applyInlineStyle({ fontSize: next });
                          }}
                          className="min-h-[30px] px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold shrink-0"
                        >
                          A-
                        </button>
                        <span className="text-xs font-bold tabular-nums px-0.5 shrink-0">
                          {selectedSlideElement &&
                          (selectedSlideElement.type === 'textbox' ||
                            selectedSlideElement.type === 'table')
                            ? selectedSlideElement.fontSize
                            : wordFontSize}
                          px
                        </span>
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            if (selectedSlideElement?.type === 'textbox') {
                              handleElementsChange({
                                ...selectedSlideElement,
                                fontSize: clampFontSize(selectedSlideElement.fontSize + 2),
                              });
                              return;
                            }
                            if (selectedSlideElement?.type === 'table') {
                              handleElementsChange({
                                ...selectedSlideElement,
                                fontSize: clampFontSize(selectedSlideElement.fontSize + 2),
                              });
                              return;
                            }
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
                          onClick={() => {
                            if (selectedSlideElement?.type === 'textbox') {
                              handleElementsChange({
                                ...selectedSlideElement,
                                bold: !selectedSlideElement.bold,
                              });
                              return;
                            }
                            wordEditorRef.current?.applyInlineStyle({ bold: true });
                          }}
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
                              if (
                                selectedSlideElement?.type === 'textbox' ||
                                selectedSlideElement?.type === 'table'
                              ) {
                                handleElementsChange({
                                  ...selectedSlideElement,
                                  color: c,
                                });
                                return;
                              }
                              setWordColor(c);
                              wordEditorRef.current?.applyInlineStyle({ color: c });
                            }}
                            aria-label={`ពណ៌អក្សរ ${c}`}
                            style={{ backgroundColor: c }}
                            className={`w-5 h-5 rounded-full border-2 shrink-0 ${
                              (selectedSlideElement &&
                              (selectedSlideElement.type === 'textbox' ||
                                selectedSlideElement.type === 'table')
                                ? selectedSlideElement.color
                                : wordColor) === c
                                ? 'border-white scale-110'
                                : 'border-slate-500'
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
                      </>
                    )}

                    <button
                      type="button"
                      data-testid="slide-insert-image-btn"
                      onClick={() => slideImageInputRef.current?.click()}
                      className="min-h-[30px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <ImagePlus className="w-3 h-3" />
                      <span>+ រូបភាព</span>
                    </button>

                    <span className="text-slate-700">|</span>

                    {/* Multi-Select, Copy, Paste, Copy Format, Apply Format */}
                    <button
                      type="button"
                      data-testid="slide-multi-select-btn"
                      onClick={() => setMultiSelectMode((prev) => !prev)}
                      aria-pressed={multiSelectMode}
                      title="ជ្រើសធាតុច្រើន"
                      className={`min-h-[30px] px-2 rounded-lg text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 ${
                        multiSelectMode
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                      }`}
                    >
                      <CheckSquare className="w-3 h-3" />
                      <span>ជ្រើសច្រើន</span>
                    </button>

                    <button
                      type="button"
                      data-testid="slide-copy-btn"
                      onClick={handleCopySlideElements}
                      disabled={selectedElIds.length === 0}
                      title="ចម្លងធាតុ (Ctrl+C)"
                      className="min-h-[30px] px-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-100 text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <Copy className="w-3 h-3" />
                      <span>
                        ចម្លង{selectedElIds.length > 1 ? ` (${selectedElIds.length})` : ''}
                      </span>
                    </button>

                    <button
                      type="button"
                      data-testid="slide-paste-btn"
                      onClick={handlePasteSlideElements}
                      disabled={activeClipboard.elements.length === 0}
                      title="បិទភ្ជាប់ធាតុ (Ctrl+V)"
                      className="min-h-[30px] px-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-100 text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <ClipboardPaste className="w-3 h-3" />
                      <span>
                        បិទភ្ជាប់
                        {activeClipboard.elements.length > 0
                          ? ` (${activeClipboard.elements.length})`
                          : ''}
                      </span>
                    </button>

                    <button
                      type="button"
                      data-testid="slide-copy-format-btn"
                      onClick={handleCopySlideFormat}
                      title="ចម្លងទម្រង់ (Copy Format)"
                      className={`min-h-[30px] px-2 rounded-lg text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 ${
                        formatPainterActive
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-800 hover:bg-slate-700 text-amber-300'
                      }`}
                    >
                      <Paintbrush className="w-3 h-3" />
                      <span>ចម្លងទម្រង់</span>
                    </button>

                    {activeClipboard.copiedFormat && (
                      <button
                        type="button"
                        data-testid="slide-apply-format-btn"
                        onClick={handleApplySlideFormat}
                        title={`ដាក់${describeCopiedFormatLabel(activeClipboard.copiedFormat)}`}
                        className="min-h-[30px] px-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
                      >
                        <Check className="w-3 h-3" />
                        <span>ដាក់ទម្រង់</span>
                      </button>
                    )}

                    {selectedElIds.length > 0 ? (
                      <>
                        <button
                          type="button"
                          onClick={handleDeleteSelectedSlideElements}
                          className="min-h-[30px] px-2 rounded-lg bg-rose-600/90 hover:bg-rose-600 text-white text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>
                            លុប{selectedElIds.length > 1 ? ` (${selectedElIds.length})` : ''}
                          </span>
                        </button>
                        {selectedElIds.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setSelectedElIds([])}
                            className="min-h-[30px] px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold whitespace-nowrap shrink-0"
                          >
                            បោះបង់
                          </button>
                        )}
                      </>
                    ) : (
                      wordBlocksHaveContent(activeWordBlocks) && (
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
                      )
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
                  onClick={() => {
                    setPresentTool('pointer');
                    ensurePointerPreviewVisible();
                  }}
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

      <ImageEditorModal
        open={Boolean(editingSlideImageElement)}
        element={editingSlideImageElement}
        onClose={() => setEditingSlideImageId(null)}
        onApply={(updatedImg) => {
          handleElementsChange(updatedImg);
          setSelectedElIds([updatedImg.id]);
        }}
      />
    </div>
  );
};
