import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bold,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Compass,
  Copy,
  CopyPlus,
  Crop,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FileCode2,
  FilePlus2,
  Gauge,
  Highlighter,
  ImagePlus,
  Italic,
  Lasso,
  Lock,
  LogOut,
  Maximize2,
  Minimize2,
  Minus,
  MousePointer2,
  Paintbrush,
  PanelTopClose,
  PanelTopOpen,
  Pen,
  Pencil,
  PenTool,
  Plus,
  Presentation,
  RotateCcw,
  Ruler,
  Save,
  Scissors,
  Search,
  Sparkles,
  Spline,
  Square,
  Table2,
  Trash2,
  Triangle,
  Type,
  Underline,
  Undo2,
  Unlock,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  GeneralWorkFolder,
  GeoOverlayType,
  KhmerFontId,
  OverlayState,
  PaperBackgroundConfig,
  PaperSizeMode,
  PaperStyle,
  PenToolType,
  PenWorkspaceMode,
  WordAlign,
} from '../types/exam';
import {
  KHMER_FONT_OPTIONS,
  MAX_FONT_SIZE,
  MIN_FONT_SIZE,
} from '../utils/paperElements';
import {
  DEFAULT_EASY_TOUCH_BG_COLOR,
  DEFAULT_EASY_TOUCH_BORDER_COLOR,
  EASY_TOUCH_BG_COLOR_PRESETS,
  EASY_TOUCH_BORDER_COLOR_PRESETS,
  EASY_TOUCH_LOGO_OPTIONS,
  EASY_TOUCH_MARGIN,
  EASY_TOUCH_MAX_ORB_SIZE,
  EASY_TOUCH_MIN_ORB_SIZE,
  clampEasyTouchPosition,
  clampEasyTouchSize,
  computeEasyTouchMenuAnchor,
  didExceedEasyTouchDragThreshold,
  isDarkHexColor,
  loadEasyTouchPosition,
  saveEasyTouchPosition,
  type EasyTouchLogoId,
  type EasyTouchPoint,
  type EasyTouchSize,
} from '../utils/easyTouch';
import { PaperBackgroundPicker } from './PaperBackgroundPicker';
import { ToolSizeControl } from './ToolSizeControl';
import { resolveToolSizeKey } from '../utils/lassoSelect';

export type EasyTouchTabId = 'draw' | 'word' | 'geometry' | 'paper';

interface EasyTouchFloatingMenuProps {
  workspaceMode: PenWorkspaceMode;
  tool: PenToolType;
  penColor: string;
  pencilColor: string;
  highlighterColor: string;
  penWidth: number;
  palmRejection: boolean;
  smartShapeEnabled: boolean;
  toolbarHidden: boolean;
  pageLocked: boolean;
  zoomLocked: boolean;
  paperZoom: number;
  minZoom: number;
  maxZoom: number;
  penColors: string[];
  pencilColors: string[];
  highlighterColors: string[];
  // Word, Elements & Clipboard
  multiSelectMode: boolean;
  selectedCount: number;
  selectedElementType: 'textbox' | 'table' | 'image' | null;
  copiedElementsCount: number;
  hasCopiedFormat: boolean;
  formatPainterActive: boolean;
  activeFontId: KhmerFontId;
  activeFontSize: number;
  activeBold: boolean;
  activeItalic: boolean;
  activeUnderline: boolean;
  activeAlign: WordAlign;
  // Geometry Rulers
  snapToRuler: boolean;
  rulerControlsHidden: boolean;
  overlays: Record<GeoOverlayType, OverlayState>;
  // Page / Section / Paper
  activePageIndex: number;
  totalPages: number;
  currentSectionIndex: number;
  totalSections: number;
  paperSize: PaperSizeMode;
  paperStyle: PaperStyle;
  paperBackground: PaperBackgroundConfig;
  showSolution: boolean;
  generalFolders: GeneralWorkFolder[];
  generalTargetFolderId: string;
  // Handlers
  onSelectTool: (tool: PenToolType) => void;
  onActivateWord: () => void;
  onSelectPenColor: (color: string) => void;
  onSelectPencilColor: (color: string) => void;
  onSelectHighlighterColor: (color: string) => void;
  onSelectPenWidth: (width: number) => void;
  onTogglePalmRejection: () => void;
  onToggleSmartShape: () => void;
  onUndo: () => void;
  onClearCanvas: () => void;
  onAddTextBox: () => void;
  onInsertTable: (rows: number, cols: number) => void;
  onTriggerImageUpload: () => void;
  onToggleMultiSelect: () => void;
  onCopySelected: () => void;
  onPasteElements: () => void;
  onCopyFormat: () => void;
  onApplyCopiedFormat: () => void;
  onDeleteSelected: () => void;
  onEditSelectedImage: () => void;
  onChangeFontFamily: (font: KhmerFontId) => void;
  onChangeFontSize: (size: number) => void;
  onToggleBold: () => void;
  onToggleItalic: () => void;
  onToggleUnderline: () => void;
  onChangeAlign: (align: 'left' | 'center' | 'right') => void;
  onToggleSnapToRuler: () => void;
  onToggleRulerControls: () => void;
  onToggleOverlay: (type: GeoOverlayType) => void;
  onAdjustZoom: (delta: number) => void;
  onResetZoom: () => void;
  onFitPaperPage: () => void;
  onToggleZoomLock: () => void;
  onSwitchPage: (index: number) => void;
  onAddPage: () => void;
  onDeleteCurrentPage: () => void;
  hasCopiedPage: boolean;
  onCopyPage: () => void;
  onDuplicatePage: () => void;
  onCutPage: () => void;
  onPastePage: () => void;
  onSwitchSection: (delta: -1 | 1) => void;
  onAddGeneralSection: () => void;
  onChangePaperSize: (size: PaperSizeMode) => void;
  onChangePaperStyle: (style: PaperStyle) => void;
  onChangePaperBackground: (bg: PaperBackgroundConfig) => void;
  onChangeGeneralFolder: (folderId: string) => void;
  onSaveToFolder: () => void;
  onOpenDocSwitcher: () => void;
  onToggleSolution: () => void;
  onOpenSlideshow: () => void;
  onOpenExport: () => void;
  onExportPaperFile: () => void;
  onTriggerImportPaperFile: () => void;
  onToggleToolbarHidden: () => void;
  onTogglePageLock: () => void;
  onHideEasyTouch: () => void;
  onExit: () => void;
  isFullViewport?: boolean;
  logoId: EasyTouchLogoId;
  onChangeLogoId: (id: EasyTouchLogoId) => void;
  logoSize: number;
  onChangeLogoSize: (size: number) => void;
  logoNoRing: boolean;
  onToggleLogoNoRing: () => void;
  logoBgColor: string;
  onChangeLogoBgColor: (color: string) => void;
  logoBorderColor: string;
  onChangeLogoBorderColor: (color: string) => void;
  pointerMode: boolean;
  onTogglePointerMode: () => void;
}

export function renderEasyTouchLogoSvg(
  logoId: EasyTouchLogoId,
  activeAccentColor: string,
  palmRejection: boolean,
  sizeClass: string = 'w-8 h-8',
  noRing: boolean = false,
  pixelSize?: number,
  bgColor: string = DEFAULT_EASY_TOUCH_BG_COLOR,
  borderColor: string = DEFAULT_EASY_TOUCH_BORDER_COLOR
): React.ReactNode {
  const customBorderActive = borderColor !== DEFAULT_EASY_TOUCH_BORDER_COLOR;
  const innerRingStroke = customBorderActive
    ? borderColor
    : logoId === 'laser'
      ? '#f43f5e'
      : activeAccentColor;
  const outerRingStroke = customBorderActive
    ? borderColor
    : palmRejection
      ? '#34d399'
      : '#e2e8f0';
  const innerDiscFill = isDarkHexColor(bgColor) ? '#f8fafc' : '#1e293b';
  const strokeWidthBare = noRing ? 1.3 : 1.0;

  return (
    <svg
      viewBox="0 0 40 40"
      style={{
        ...(pixelSize ? { width: `${pixelSize}px`, height: `${pixelSize}px` } : {}),
        ...(noRing ? { filter: 'drop-shadow(0 2px 5px rgba(15,23,42,0.45))' } : {}),
      }}
      className={`${pixelSize ? '' : sizeClass} pointer-events-none shrink-0`}
      aria-hidden="true"
    >
      {!noRing && (
        <>
          <circle
            cx="20"
            cy="20"
            r="16.5"
            fill="none"
            stroke={outerRingStroke}
            strokeOpacity={customBorderActive || palmRejection ? 0.95 : 0.45}
            strokeWidth="2"
          />
          <circle
            cx="20"
            cy="20"
            r="12.5"
            fill={innerDiscFill}
            stroke={innerRingStroke}
            strokeWidth="1.6"
          />
        </>
      )}

      <g transform={noRing ? 'translate(20 20) scale(1.38) translate(-20 -20)' : undefined}>
        {logoId === 'hand' && (
          <g>
            <circle cx="18.6" cy="10.8" r="2.6" fill={activeAccentColor} fillOpacity="0.4" />
            <path
              d="M18.6 10.6C19.5 10.6 20.1 11.2 20.1 12.1V17.4C20.8 16.9 21.7 17.0 22.2 17.7C22.9 17.3 23.8 17.5 24.3 18.2C25.0 17.9 25.9 18.3 26.0 19.2V23.5C26.0 26.7 23.4 28.9 20.1 28.9H18.9C16.6 28.9 14.9 27.6 14.0 25.6L12.3 21.8C11.9 21.0 12.4 20.1 13.3 19.9C14.1 19.7 14.9 20.2 15.3 20.9L17.1 23.3V12.1C17.1 11.2 17.7 10.6 18.6 10.6Z"
              fill={bgColor}
              stroke={borderColor}
              strokeWidth={strokeWidthBare}
              strokeLinejoin="round"
            />
            <circle cx="18.6" cy="12.1" r="1.0" fill={activeAccentColor} />
          </g>
        )}

        {logoId === 'arrow' && (
          <g>
            <path
              d="M14.2 10.6L26.8 18.4L20.8 20.3L23.9 26.5L21.3 27.9L18.2 21.7L14.2 25.9Z"
              fill={bgColor}
              stroke={borderColor}
              strokeWidth={noRing ? 1.3 : 1.0}
              strokeLinejoin="round"
            />
            <circle cx="15.4" cy="12.5" r="1.2" fill={activeAccentColor} />
          </g>
        )}

        {logoId === 'laser' && (
          <g>
            <circle
              cx="20"
              cy="20"
              r="8.8"
              fill={customBorderActive ? borderColor : '#fb7185'}
              fillOpacity="0.28"
            />
            <circle
              cx="20"
              cy="20"
              r="5.6"
              fill={customBorderActive ? borderColor : '#f43f5e'}
              fillOpacity="0.58"
            />
            <line
              x1="20"
              y1="10.2"
              x2="20"
              y2="14.2"
              stroke={customBorderActive ? borderColor : noRing ? '#e11d48' : '#fda4af'}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <line
              x1="20"
              y1="25.8"
              x2="20"
              y2="29.8"
              stroke={customBorderActive ? borderColor : noRing ? '#e11d48' : '#fda4af'}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <line
              x1="10.2"
              y1="20"
              x2="14.2"
              y2="20"
              stroke={customBorderActive ? borderColor : noRing ? '#e11d48' : '#fda4af'}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <line
              x1="25.8"
              y1="20"
              x2="29.8"
              y2="20"
              stroke={customBorderActive ? borderColor : noRing ? '#e11d48' : '#fda4af'}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <circle
              cx="20"
              cy="20"
              r="3.2"
              fill={bgColor}
              stroke={customBorderActive ? borderColor : '#e11d48'}
              strokeWidth="1.4"
            />
          </g>
        )}

        {logoId === 'pen' && (
          <g>
            <path
              d="M20 10.5L26.2 19.6L23.1 26.8H16.9L13.8 19.6L20 10.5Z"
              fill={bgColor}
              stroke={borderColor}
              strokeWidth={noRing ? 1.25 : 0.9}
              strokeLinejoin="round"
            />
            <line
              x1="20"
              y1="10.5"
              x2="20"
              y2="19.8"
              stroke={borderColor}
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <circle cx="20" cy="20.6" r="1.7" fill={activeAccentColor} />
          </g>
        )}

        {logoId === 'target' && (
          <g>
            {(noRing || customBorderActive) && (
              <>
                <circle cx="20" cy="20" r="7.5" fill="none" stroke={borderColor} strokeWidth="2.7" strokeOpacity="0.88" />
                <line x1="20" y1="10.4" x2="20" y2="14.0" stroke={borderColor} strokeWidth="2.6" strokeLinecap="round" />
                <line x1="20" y1="26.0" x2="20" y2="29.6" stroke={borderColor} strokeWidth="2.6" strokeLinecap="round" />
                <line x1="10.4" y1="20" x2="14.0" y2="20" stroke={borderColor} strokeWidth="2.6" strokeLinecap="round" />
                <line x1="26.0" y1="20" x2="29.6" y2="20" stroke={borderColor} strokeWidth="2.6" strokeLinecap="round" />
              </>
            )}
            <circle cx="20" cy="20" r="7.5" fill="none" stroke={bgColor} strokeWidth="1.5" />
            <circle
              cx="20"
              cy="20"
              r="4.1"
              fill="none"
              stroke={activeAccentColor}
              strokeWidth="1.6"
            />
            <line x1="20" y1="10.4" x2="20" y2="14.0" stroke={bgColor} strokeWidth="1.4" strokeLinecap="round" />
            <line x1="20" y1="26.0" x2="20" y2="29.6" stroke={bgColor} strokeWidth="1.4" strokeLinecap="round" />
            <line x1="10.4" y1="20" x2="14.0" y2="20" stroke={bgColor} strokeWidth="1.4" strokeLinecap="round" />
            <line x1="26.0" y1="20" x2="29.6" y2="20" stroke={bgColor} strokeWidth="1.4" strokeLinecap="round" />
            <circle cx="20" cy="20" r="1.8" fill={bgColor} stroke={borderColor} strokeWidth={noRing || customBorderActive ? 0.9 : 0} />
          </g>
        )}

        {logoId === 'spark' && (
          <g>
            <path
              d="M20 10.2L22.2 17.8L29.8 20L22.2 22.2L20 29.8L17.8 22.2L10.2 20L17.8 17.8Z"
              fill={bgColor}
              stroke={borderColor}
              strokeWidth={noRing ? 1.15 : 0.85}
              strokeLinejoin="round"
            />
            <circle cx="26.2" cy="13.8" r="1.6" fill={activeAccentColor} />
            <circle cx="20" cy="20" r="2.0" fill={activeAccentColor} />
          </g>
        )}

        {logoId === 'orb' && (
          <g>
            <circle
              cx="20"
              cy="20"
              r="9.4"
              fill={bgColor}
              fillOpacity={0.28}
              stroke={borderColor}
              strokeOpacity={noRing || customBorderActive ? 0.72 : 0.28}
              strokeWidth="1.1"
            />
            <circle cx="20" cy="20" r="6.7" fill={bgColor} fillOpacity="0.72" />
            <circle
              cx="20"
              cy="20"
              r="3.8"
              fill={bgColor}
              stroke={customBorderActive ? borderColor : activeAccentColor}
              strokeWidth="1.5"
            />
          </g>
        )}

        {logoId === 'wand' && (
          <g>
            <circle cx="25.5" cy="14.5" r="4.0" fill={activeAccentColor} fillOpacity="0.38" />
            {(noRing || customBorderActive) && (
              <line
                x1="12.8"
                y1="27.2"
                x2="24.2"
                y2="15.8"
                stroke={borderColor}
                strokeWidth="4.2"
                strokeLinecap="round"
              />
            )}
            <line
              x1="12.8"
              y1="27.2"
              x2="24.2"
              y2="15.8"
              stroke={bgColor}
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <line
              x1="12.8"
              y1="27.2"
              x2="17.2"
              y2="22.8"
              stroke="#94a3b8"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <circle
              cx="25.5"
              cy="14.5"
              r="2.4"
              fill={bgColor}
              stroke={customBorderActive ? borderColor : activeAccentColor}
              strokeWidth="1.3"
            />
          </g>
        )}
      </g>
    </svg>
  );
}

function getViewportSize(): EasyTouchSize {
  if (typeof window === 'undefined') {
    return { width: 1280, height: 800 };
  }
  return {
    width: window.innerWidth || document.documentElement.clientWidth || 1280,
    height: window.innerHeight || document.documentElement.clientHeight || 800,
  };
}

export const EasyTouchFloatingMenu: React.FC<EasyTouchFloatingMenuProps> = ({
  workspaceMode,
  tool,
  penColor,
  pencilColor,
  highlighterColor,
  penWidth,
  palmRejection,
  smartShapeEnabled,
  toolbarHidden,
  pageLocked,
  zoomLocked,
  paperZoom,
  minZoom,
  maxZoom,
  penColors,
  pencilColors,
  highlighterColors,
  multiSelectMode,
  selectedCount,
  selectedElementType,
  copiedElementsCount,
  hasCopiedFormat,
  formatPainterActive,
  activeFontId,
  activeFontSize,
  activeBold,
  activeItalic,
  activeUnderline,
  activeAlign,
  snapToRuler,
  rulerControlsHidden,
  overlays,
  activePageIndex,
  totalPages,
  currentSectionIndex,
  totalSections,
  paperSize,
  paperStyle,
  paperBackground,
  showSolution,
  generalFolders,
  generalTargetFolderId,
  onSelectTool,
  onActivateWord,
  onSelectPenColor,
  onSelectPencilColor,
  onSelectHighlighterColor,
  onSelectPenWidth,
  onTogglePalmRejection,
  onToggleSmartShape,
  onUndo,
  onClearCanvas,
  onAddTextBox,
  onInsertTable,
  onTriggerImageUpload,
  onToggleMultiSelect,
  onCopySelected,
  onPasteElements,
  onCopyFormat,
  onApplyCopiedFormat,
  onDeleteSelected,
  onEditSelectedImage,
  onChangeFontFamily,
  onChangeFontSize,
  onToggleBold,
  onToggleItalic,
  onToggleUnderline,
  onChangeAlign,
  onToggleSnapToRuler,
  onToggleRulerControls,
  onToggleOverlay,
  onAdjustZoom,
  onResetZoom,
  onFitPaperPage,
  onToggleZoomLock,
  onSwitchPage,
  onAddPage,
  onDeleteCurrentPage,
  hasCopiedPage,
  onCopyPage,
  onDuplicatePage,
  onCutPage,
  onPastePage,
  onSwitchSection,
  onAddGeneralSection,
  onChangePaperSize,
  onChangePaperStyle,
  onChangePaperBackground,
  onChangeGeneralFolder,
  onSaveToFolder,
  onOpenDocSwitcher,
  onToggleSolution,
  onOpenSlideshow,
  onOpenExport,
  onExportPaperFile,
  onTriggerImportPaperFile,
  onToggleToolbarHidden,
  onTogglePageLock,
  onHideEasyTouch,
  onExit,
  isFullViewport = false,
  logoId,
  onChangeLogoId,
  logoSize,
  onChangeLogoSize,
  logoNoRing,
  onToggleLogoNoRing,
  logoBgColor,
  onChangeLogoBgColor,
  logoBorderColor,
  onChangeLogoBorderColor,
  pointerMode,
  onTogglePointerMode,
}) => {
  const effectiveOrbSize = clampEasyTouchSize(logoSize);
  const [viewport, setViewport] = useState<EasyTouchSize>(() => getViewportSize());
  const [orbPos, setOrbPos] = useState<EasyTouchPoint>(() =>
    loadEasyTouchPosition(getViewportSize(), effectiveOrbSize, EASY_TOUCH_MARGIN)
  );
  const [showLogoPicker, setShowLogoPicker] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<EasyTouchTabId>('draw');
  const [showTablePicker, setShowTablePicker] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [measuredMenuSize, setMeasuredMenuSize] = useState<EasyTouchSize>({
    width: 336,
    height: 470,
  });

  const menuRef = useRef<HTMLDivElement | null>(null);
  const orbPosRef = useRef<EasyTouchPoint>(orbPos);
  orbPosRef.current = orbPos;

  const dragRef = useRef<{
    pointerId: number;
    startClient: EasyTouchPoint;
    startOrb: EasyTouchPoint;
    moved: boolean;
  } | null>(null);
  const suppressNextClickRef = useRef(false);

  useEffect(() => {
    const handleResize = () => {
      const nextVp = getViewportSize();
      setViewport(nextVp);
      setOrbPos((prev) =>
        clampEasyTouchPosition(prev, nextVp, effectiveOrbSize, EASY_TOUCH_MARGIN)
      );
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [effectiveOrbSize]);

  useEffect(() => {
    setOrbPos((prev) =>
      clampEasyTouchPosition(prev, viewport, effectiveOrbSize, EASY_TOUCH_MARGIN)
    );
  }, [effectiveOrbSize, viewport]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  useEffect(() => {
    if (pointerMode) {
      setIsOpen(false);
    }
  }, [pointerMode]);

  useLayoutEffect(() => {
    if (!isOpen || !menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      setMeasuredMenuSize((prev) =>
        Math.abs(prev.width - rect.width) > 2 || Math.abs(prev.height - rect.height) > 2
          ? { width: Math.round(rect.width), height: Math.round(rect.height) }
          : prev
      );
    }
  }, [
    isOpen,
    activeTab,
    showTablePicker,
    showLogoPicker,
    logoId,
    logoSize,
    logoNoRing,
    pointerMode,
    tool,
    palmRejection,
    pageLocked,
    zoomLocked,
    toolbarHidden,
    selectedCount,
    selectedElementType,
    hasCopiedFormat,
    viewport,
  ]);

  const handleOrbPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer capture errors
    }
    dragRef.current = {
      pointerId: e.pointerId,
      startClient: { x: e.clientX, y: e.clientY },
      startOrb: { ...orbPosRef.current },
      moved: false,
    };
  };

  const handleOrbPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const currentClient = { x: e.clientX, y: e.clientY };
    if (!drag.moved && didExceedEasyTouchDragThreshold(drag.startClient, currentClient)) {
      drag.moved = true;
      setIsDragging(true);
    }
    if (!drag.moved) return;

    const nextPos = clampEasyTouchPosition(
      {
        x: drag.startOrb.x + (currentClient.x - drag.startClient.x),
        y: drag.startOrb.y + (currentClient.y - drag.startClient.y),
      },
      viewport,
      effectiveOrbSize,
      EASY_TOUCH_MARGIN
    );
    orbPosRef.current = nextPos;
    setOrbPos(nextPos);
  };

  const finishOrbPointer = (e: React.PointerEvent<HTMLButtonElement>, cancelled: boolean) => {
    e.stopPropagation();
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }

    const wasMoved = drag.moved;
    dragRef.current = null;
    setIsDragging(false);

    if (wasMoved) {
      suppressNextClickRef.current = true;
      saveEasyTouchPosition(orbPosRef.current, viewport, effectiveOrbSize, EASY_TOUCH_MARGIN);
    } else if (!cancelled) {
      suppressNextClickRef.current = true;
      setIsOpen((prev) => !prev);
    }
  };

  const handleOrbClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    setIsOpen((prev) => !prev);
  };

  const menuWidth = Math.min(344, Math.max(272, viewport.width - EASY_TOUCH_MARGIN * 2));
  const anchor = computeEasyTouchMenuAnchor(
    orbPos,
    viewport,
    { width: menuWidth, height: measuredMenuSize.height },
    effectiveOrbSize,
    EASY_TOUCH_MARGIN
  );

  const activeAccentColor =
    tool === 'highlighter'
      ? highlighterColor
      : tool === 'pencil'
        ? pencilColor
        : tool === 'eraser'
          ? '#94a3b8'
          : penColor;

  const freehandButtons: Array<{
    id: PenToolType;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'pen', label: 'ប៊ិក', icon: Pen },
    { id: 'pencil', label: 'ខ្មៅដៃ', icon: Pencil },
    { id: 'highlighter', label: 'ហាយឡាយ', icon: Highlighter },
    { id: 'eraser', label: 'ជ័រលុប', icon: Eraser },
  ];

  const shapeButtons: Array<{
    id: PenToolType;
    label: string;
    icon?: React.ComponentType<{ className?: string }>;
    rotate?: boolean;
  }> = [
    { id: 'line', label: 'បន្ទាត់', icon: Minus, rotate: true },
    { id: 'dashed', label: 'ដាច់ៗ' },
    { id: 'arrow', label: 'ព្រួញ', icon: ArrowUpRight },
    { id: 'rect', label: 'ប្រអប់', icon: Square },
    { id: 'compass', label: 'ដែកឈាន', icon: Compass },
    { id: 'parabola', label: '∪ ប៉ារ៉ាបូល' },
  ];

  const activeSwatches =
    tool === 'highlighter'
      ? highlighterColors
      : tool === 'pencil'
        ? pencilColors
        : penColors;
  const activeColorValue =
    tool === 'highlighter'
      ? highlighterColor
      : tool === 'pencil'
        ? pencilColor
        : penColor;

  const rulerItems: Array<{
    type: GeoOverlayType;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { type: 'ruler', label: 'បន្ទាត់ម៉ែត្រ', icon: Ruler },
    { type: 'setsquare', label: 'បន្ទាត់កែង', icon: Triangle },
    { type: 'protractor', label: 'រ៉ាប័រទ័រ', icon: Gauge },
    { type: 'frenchcurve', label: 'បន្ទាត់កោង', icon: Spline },
  ];

  const tabs: Array<{ id: EasyTouchTabId; label: string }> = [
    { id: 'draw', label: 'គូស/ពណ៌' },
    { id: 'word', label: 'Word/ធាតុ' },
    { id: 'geometry', label: 'បន្ទាត់' },
    { id: 'paper', label: 'ទំព័រ/ផ្សេងៗ' },
  ];

  return (
    <>
      {isOpen && (
        <div
          data-testid="easy-touch-backdrop"
          onPointerDown={(e) => {
            e.stopPropagation();
            setIsOpen(false);
          }}
          className="fixed inset-0 z-[58] bg-slate-950/15"
        />
      )}

      {/* Draggable Easy Touch Compact Logo Orb (hidden during live pointer mode so only one logo shows) */}
      {!pointerMode && (
        <button
          type="button"
          data-testid="easy-touch-orb"
          data-logo={logoId}
          data-logo-size={effectiveOrbSize}
          data-logo-noring={logoNoRing ? 'true' : 'false'}
          data-logo-bg={logoBgColor}
          data-logo-border={logoBorderColor}
          data-pointer-mode="false"
          aria-label="បើក ឬបិទម៉ឺនុយរហ័ស Easy Touch"
          aria-expanded={isOpen}
          title="ចុចដើម្បីបើកឧបករណ៍ ឬអូសដាក់ទីតាំងណាមួយ"
          onPointerDown={handleOrbPointerDown}
          onPointerMove={handleOrbPointerMove}
          onPointerUp={(e) => finishOrbPointer(e, false)}
          onPointerCancel={(e) => finishOrbPointer(e, true)}
          onClick={handleOrbClick}
          style={{
            width: `${effectiveOrbSize}px`,
            height: `${effectiveOrbSize}px`,
            transform: `translate3d(${orbPos.x}px, ${orbPos.y}px, 0)${
              isDragging ? ' scale(1.06)' : ''
            }`,
            touchAction: 'none',
            ...(!logoNoRing && logoBorderColor !== DEFAULT_EASY_TOUCH_BORDER_COLOR
              ? { border: `2px solid ${logoBorderColor}` }
              : {}),
          }}
          className={`fixed top-0 left-0 z-[60] flex items-center justify-center select-none transition-opacity duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
            logoNoRing
              ? 'rounded-xl bg-transparent ring-0 shadow-none opacity-95 hover:opacity-100'
              : isOpen || isDragging
                ? 'rounded-full opacity-100 bg-slate-900/95 dark:bg-slate-800/95 ring-2 ring-blue-400 shadow-[0_12px_28px_rgba(15,23,42,0.42)]'
                : 'rounded-full opacity-85 hover:opacity-100 bg-slate-900/80 dark:bg-slate-800/85 ring-2 ring-white/85 dark:ring-slate-500/85 shadow-[0_8px_22px_rgba(15,23,42,0.32)] backdrop-blur-md'
          }`}
        >
          {renderEasyTouchLogoSvg(
            logoId,
            activeAccentColor,
            palmRejection,
            'w-8 h-8',
            logoNoRing,
            Math.round(effectiveOrbSize * (logoNoRing ? 0.92 : 0.72)),
            logoBgColor,
            logoBorderColor
          )}
        </button>
      )}

      {/* Expanded Complete Easy Touch Command Center */}
      {isOpen && (
        <div
          ref={menuRef}
          data-testid="easy-touch-menu"
          role="dialog"
          aria-label="ឧបករណ៍រហ័ស Easy Touch"
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            width: `${menuWidth}px`,
            maxHeight: `${anchor.maxHeight}px`,
            transform: `translate3d(${anchor.left}px, ${anchor.top}px, 0)`,
            transformOrigin: anchor.transformOrigin,
          }}
          className="fixed top-0 left-0 z-[59] overflow-y-auto rounded-3xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 shadow-2xl p-3 space-y-2.5 text-slate-800 dark:text-slate-100 select-none"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-1.5 pb-1.5 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-1 min-w-0">
              <span className="text-xs font-bold text-slate-900 dark:text-white whitespace-nowrap">
                Easy Touch
              </span>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums truncate">
                · {activePageIndex + 1}/{totalPages} · {Math.round(paperZoom * 100)}%
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                data-testid="easy-touch-logo-toggle-btn"
                onClick={() => setShowLogoPicker((prev) => !prev)}
                aria-expanded={showLogoPicker}
                title="ប្តូរ Logo ទំហំ & Pointer"
                className={`min-h-[34px] px-2 py-1 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap transition ${
                  showLogoPicker
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-200'
                }`}
              >
                {renderEasyTouchLogoSvg(logoId, activeAccentColor, palmRejection, 'w-4 h-4', logoNoRing)}
                <span>ប្តូរ Logo</span>
              </button>
              <button
                type="button"
                data-testid="easy-touch-hide-orb-btn"
                onClick={() => {
                  setIsOpen(false);
                  onHideEasyTouch();
                }}
                title="លាក់ Easy Touch"
                className="min-h-[34px] px-2 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold whitespace-nowrap transition"
              >
                លាក់
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="បិទម៉ឺនុយរហ័ស"
                className="min-h-[34px] min-w-[34px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Selectable Logo Picker Grid + Size, Borderless & Pointer Options */}
          {showLogoPicker && (
            <div
              data-testid="easy-touch-logo-picker"
              className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 space-y-2"
            >
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-300 px-0.5">
                <span>ជ្រើសរូប Logo Easy Touch</span>
                <span className="text-indigo-600 dark:text-indigo-300">
                  {EASY_TOUCH_LOGO_OPTIONS.find((item) => item.id === logoId)?.label}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {EASY_TOUCH_LOGO_OPTIONS.map((opt) => {
                  const selected = logoId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`easy-touch-logo-option-${opt.id}`}
                      aria-pressed={selected}
                      onClick={() => onChangeLogoId(opt.id)}
                      className={`py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-1 text-[10px] font-bold transition ${
                        selected
                          ? 'bg-indigo-600 text-white ring-2 ring-indigo-300 shadow-xs'
                          : 'bg-white dark:bg-slate-700 hover:bg-slate-100 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 border border-slate-200/70 dark:border-slate-600/70'
                      }`}
                    >
                      {renderEasyTouchLogoSvg(
                        opt.id,
                        activeAccentColor,
                        palmRejection,
                        'w-7 h-7',
                        logoNoRing,
                        undefined,
                        logoBgColor,
                        logoBorderColor
                      )}
                      <span className="truncate max-w-full leading-tight">{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Logo Size Slider (- / slider / +) */}
              <div className="p-2 rounded-xl bg-white dark:bg-slate-700/70 border border-slate-200/80 dark:border-slate-600/80 space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="text-slate-700 dark:text-slate-200">ពង្រីក / បង្រួមទំហំ Logo</span>
                  <span
                    data-testid="easy-touch-logo-size-value"
                    className="text-indigo-600 dark:text-indigo-300 tabular-nums"
                  >
                    {effectiveOrbSize}px
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="easy-touch-logo-size-minus"
                    aria-label="បង្រួមទំហំ Logo"
                    onClick={() => onChangeLogoSize(clampEasyTouchSize(effectiveOrbSize - 6))}
                    disabled={effectiveOrbSize <= EASY_TOUCH_MIN_ORB_SIZE}
                    className="min-h-[30px] min-w-[30px] rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-600 disabled:opacity-40 flex items-center justify-center transition"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="range"
                    data-testid="easy-touch-logo-size-slider"
                    aria-label="ពង្រីក ឬបង្រួមទំហំ Logo Easy Touch"
                    min={EASY_TOUCH_MIN_ORB_SIZE}
                    max={EASY_TOUCH_MAX_ORB_SIZE}
                    step={2}
                    value={effectiveOrbSize}
                    onChange={(e) => onChangeLogoSize(clampEasyTouchSize(Number(e.target.value)))}
                    className="flex-1 accent-indigo-600 cursor-pointer"
                  />
                  <button
                    type="button"
                    data-testid="easy-touch-logo-size-plus"
                    aria-label="ពង្រីកទំហំ Logo"
                    onClick={() => onChangeLogoSize(clampEasyTouchSize(effectiveOrbSize + 6))}
                    disabled={effectiveOrbSize >= EASY_TOUCH_MAX_ORB_SIZE}
                    className="min-h-[30px] min-w-[30px] rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-600 disabled:opacity-40 flex items-center justify-center transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Logo Surface Fill & Border Color Controls */}
              <div className="p-2 rounded-xl bg-white dark:bg-slate-700/70 border border-slate-200/80 dark:border-slate-600/80 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="text-slate-700 dark:text-slate-200">ពណ៌ផ្ទៃ & គែម Logo</span>
                  {(logoBgColor !== DEFAULT_EASY_TOUCH_BG_COLOR ||
                    logoBorderColor !== DEFAULT_EASY_TOUCH_BORDER_COLOR) && (
                    <button
                      type="button"
                      data-testid="easy-touch-logo-colors-reset"
                      onClick={() => {
                        onChangeLogoBgColor(DEFAULT_EASY_TOUCH_BG_COLOR);
                        onChangeLogoBorderColor(DEFAULT_EASY_TOUCH_BORDER_COLOR);
                      }}
                      className="text-[10px] font-bold text-indigo-600 dark:text-indigo-300 hover:underline"
                    >
                      លំនាំដើម
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    ពណ៌ផ្ទៃ៖
                  </span>
                  <div className="flex items-center gap-1">
                    {EASY_TOUCH_BG_COLOR_PRESETS.map((c) => (
                      <button
                        key={`bg-${c}`}
                        type="button"
                        aria-label={`ពណ៌ផ្ទៃ Logo ${c}`}
                        onClick={() => onChangeLogoBgColor(c)}
                        style={{ backgroundColor: c }}
                        className={`w-5 h-5 rounded-full border transition ${
                          logoBgColor === c
                            ? 'ring-2 ring-indigo-500 border-white scale-110'
                            : 'border-slate-300 dark:border-slate-500'
                        }`}
                      />
                    ))}
                    <input
                      type="color"
                      data-testid="easy-touch-bg-color-input"
                      aria-label="ជ្រើសពណ៌ផ្ទៃ Logo បន្ថែម"
                      value={logoBgColor}
                      onChange={(e) => onChangeLogoBgColor(e.target.value)}
                      className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    ពណ៌គែម៖
                  </span>
                  <div className="flex items-center gap-1">
                    {EASY_TOUCH_BORDER_COLOR_PRESETS.map((c) => (
                      <button
                        key={`border-${c}`}
                        type="button"
                        aria-label={`ពណ៌គែម Logo ${c}`}
                        onClick={() => onChangeLogoBorderColor(c)}
                        style={{ backgroundColor: c }}
                        className={`w-5 h-5 rounded-full border transition ${
                          logoBorderColor === c
                            ? 'ring-2 ring-indigo-500 border-white scale-110'
                            : 'border-slate-300 dark:border-slate-500'
                        }`}
                      />
                    ))}
                    <input
                      type="color"
                      data-testid="easy-touch-border-color-input"
                      aria-label="ជ្រើសពណ៌គែម Logo បន្ថែម"
                      value={logoBorderColor}
                      onChange={(e) => onChangeLogoBorderColor(e.target.value)}
                      className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                    />
                  </div>
                </div>
              </div>

              {/* Borderless (No Ring) & Pointer Mode Toggles */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  data-testid="easy-touch-no-ring-btn"
                  onClick={onToggleLogoNoRing}
                  aria-pressed={logoNoRing}
                  className={`min-h-[36px] px-2 py-1.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition whitespace-nowrap ${
                    logoNoRing
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                      : 'bg-white dark:bg-slate-700 hover:bg-slate-100 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-600'
                  }`}
                >
                  <span>{logoNoRing ? 'គ្មានរង្វង់ ✓' : 'គ្មានរង្វង់ព័ទ្ធ'}</span>
                </button>
                <button
                  type="button"
                  data-testid="easy-touch-pointer-mode-btn"
                  onClick={() => {
                    onTogglePointerMode();
                    if (!pointerMode) setIsOpen(false);
                  }}
                  aria-pressed={pointerMode}
                  className={`min-h-[36px] px-2 py-1.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition whitespace-nowrap ${
                    pointerMode
                      ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-xs'
                      : 'bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-200 border border-rose-200 dark:border-rose-800'
                  }`}
                >
                  <MousePointer2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{pointerMode ? 'បិទ Pointer' : 'ធ្វើជា Pointer'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Persistent Huawei Pen Toggle */}
          <button
            type="button"
            data-testid="easy-touch-huawei-pen-btn"
            onClick={onTogglePalmRejection}
            aria-pressed={palmRejection}
            className={`w-full min-h-[42px] px-3 py-2 rounded-2xl text-xs font-bold flex items-center justify-between gap-2 transition ${
              palmRejection
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <PenTool className="w-4 h-4 shrink-0" />
              <span className="truncate">Huawei Pen (ការពារបាតដៃ)</span>
            </span>
            <span className="text-[11px] font-bold whitespace-nowrap shrink-0">
              {palmRejection ? 'បើក · តែប៊ិក' : 'បិទ · ប៊ិក+ដៃ'}
            </span>
          </button>

          {/* Persistent Quick Row: Undo / Clear / Pointer / Zoom Lock */}
          <div className="grid grid-cols-4 gap-1">
            <button
              type="button"
              data-testid="easy-touch-undo-btn"
              onClick={onUndo}
              title="ត្រឡប់ក្រោយ"
              aria-label="ត្រឡប់ក្រោយ"
              className="min-h-[38px] px-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center justify-center gap-1 whitespace-nowrap transition"
            >
              <Undo2 className="w-3.5 h-3.5 shrink-0" />
              <span>ត្រឡប់</span>
            </button>
            <button
              type="button"
              data-testid="easy-touch-clear-btn"
              onClick={() => {
                onClearCanvas();
                setIsOpen(false);
              }}
              title="សម្អាតទឹកប៊ិក"
              aria-label="សម្អាតទឹកប៊ិកទាំងអស់"
              className="min-h-[38px] px-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-300 text-[11px] font-bold flex items-center justify-center gap-1 whitespace-nowrap transition"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>សម្អាត</span>
            </button>
            <button
              type="button"
              data-testid="easy-touch-quick-pointer-btn"
              onClick={() => {
                onTogglePointerMode();
                if (!pointerMode) setIsOpen(false);
              }}
              aria-pressed={pointerMode}
              title="យក Logo ធ្វើជា Pointer ចង្អុល"
              className={`min-h-[38px] px-1.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 whitespace-nowrap transition ${
                pointerMode
                  ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              <MousePointer2 className="w-3.5 h-3.5 shrink-0" />
              <span>ចង្អុល</span>
            </button>
            <button
              type="button"
              data-testid="easy-touch-zoom-lock-btn"
              onClick={onToggleZoomLock}
              aria-pressed={zoomLocked}
              title={zoomLocked ? 'ដោះសោរពង្រីកបង្រួម' : 'ចាក់សោរពង្រីកបង្រួម'}
              aria-label={zoomLocked ? 'ដោះសោរពង្រីកបង្រួម' : 'ចាក់សោរពង្រីកបង្រួម'}
              className={`min-h-[38px] px-1.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 whitespace-nowrap transition ${
                zoomLocked
                  ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              {zoomLocked ? (
                <Lock className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Unlock className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{zoomLocked ? 'បានសោរ' : 'សោរ'}</span>
            </button>
          </div>

          {/* 4-Category Tab Switcher */}
          <div
            role="tablist"
            aria-label="ប្រភេទមុខងារក្នុង Easy Touch"
            className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800"
          >
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  data-testid={`easy-touch-tab-${tab.id}`}
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-1.5 px-1 rounded-lg text-[11px] font-bold truncate transition ${
                    active
                      ? 'bg-white dark:bg-slate-700 text-blue-700 dark:text-blue-200 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* TAB 1: Draw, Shapes, Colors & Sizes */}
          {activeTab === 'draw' && (
            <div data-testid="easy-touch-panel-draw" className="space-y-2">
              <div className="grid grid-cols-4 gap-1.5">
                {freehandButtons.map((btn) => {
                  const Icon = btn.icon;
                  const active = tool === btn.id;
                  return (
                    <button
                      key={btn.id}
                      type="button"
                      data-testid={`easy-touch-tool-${btn.id}`}
                      onClick={() => {
                        onSelectTool(btn.id);
                        setIsOpen(false);
                      }}
                      aria-pressed={active}
                      className={`min-h-[40px] px-1.5 py-1.5 rounded-xl text-[11px] font-bold flex flex-col items-center justify-center gap-0.5 transition ${
                        active
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span className="truncate max-w-full">{btn.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {shapeButtons.map((btn) => {
                  const Icon = btn.icon;
                  const active = tool === btn.id;
                  return (
                    <button
                      key={btn.id}
                      type="button"
                      data-testid={`easy-touch-tool-${btn.id}`}
                      onClick={() => {
                        onSelectTool(btn.id);
                        setIsOpen(false);
                      }}
                      aria-pressed={active}
                      className={`min-h-[38px] px-2 py-1.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition whitespace-nowrap ${
                        active
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {Icon && (
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${btn.rotate ? '-rotate-45' : ''}`} />
                      )}
                      <span>{btn.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80">
                <div className="flex items-center gap-1.5">
                  {activeSwatches.map((color) => (
                    <button
                      key={color}
                      type="button"
                      aria-label={`ជ្រើសពណ៌ ${color}`}
                      onClick={() =>
                        tool === 'highlighter'
                          ? onSelectHighlighterColor(color)
                          : tool === 'pencil'
                            ? onSelectPencilColor(color)
                            : onSelectPenColor(color)
                      }
                      style={{ backgroundColor: color }}
                      className={`w-6 h-6 rounded-full border transition ${
                        activeColorValue === color
                          ? 'ring-2 ring-blue-500 border-white scale-110'
                          : 'border-white dark:border-slate-600'
                      }`}
                    />
                  ))}
                  <input
                    type="color"
                    aria-label="ជ្រើសពណ៌បន្ថែម"
                    value={activeColorValue}
                    onChange={(e) =>
                      tool === 'highlighter'
                        ? onSelectHighlighterColor(e.target.value)
                        : tool === 'pencil'
                          ? onSelectPencilColor(e.target.value)
                          : onSelectPenColor(e.target.value)
                    }
                    className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                  />
                </div>

                <div className="w-full">
                  <ToolSizeControl
                    sizeKey={resolveToolSizeKey(tool)}
                    value={penWidth}
                    onChange={onSelectPenWidth}
                    compact
                    testId="easy-touch-tool-size"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  data-testid="easy-touch-tool-lasso"
                  onClick={() => {
                    onSelectTool('lasso');
                    setIsOpen(false);
                  }}
                  aria-pressed={tool === 'lasso'}
                  className={`min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition ${
                    tool === 'lasso'
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/50 dark:hover:bg-purple-900/60 text-purple-700 dark:text-purple-200'
                  }`}
                >
                  <Lasso className="w-3.5 h-3.5 shrink-0" />
                  <span>គូសជ្រើសផ្លាស់ទី</span>
                </button>
                <button
                  type="button"
                  data-testid="easy-touch-smart-shape-btn"
                  onClick={onToggleSmartShape}
                  aria-pressed={smartShapeEnabled}
                  className={`min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center justify-between gap-1.5 transition ${
                    smartShapeEnabled
                      ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
                      : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <span className="flex items-center gap-1 min-w-0">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">រូបរាងស្វ័យប្រវត្តិ</span>
                  </span>
                  <span className="shrink-0 whitespace-nowrap">
                    {smartShapeEnabled ? 'បើក' : 'បិទ'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: Word, Elements, Multi-Select, Copy & Format */}
          {activeTab === 'word' && (
            <div data-testid="easy-touch-panel-word" className="space-y-2">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  data-testid="easy-touch-tool-text"
                  onClick={() => {
                    onActivateWord();
                    setIsOpen(false);
                  }}
                  aria-pressed={tool === 'text'}
                  className={`min-h-[40px] px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                    tool === 'text'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-200'
                  }`}
                >
                  <Type className="w-3.5 h-3.5 shrink-0" />
                  <span>សរសេរ Word</span>
                </button>
                <button
                  type="button"
                  data-testid="easy-touch-tool-select"
                  onClick={() => {
                    onSelectTool('select');
                    setIsOpen(false);
                  }}
                  aria-pressed={tool === 'select'}
                  className={`min-h-[40px] px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                    tool === 'select'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <MousePointer2 className="w-3.5 h-3.5 shrink-0" />
                  <span>ជ្រើស & រំកិល</span>
                </button>
              </div>

              {/* Insert Elements */}
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onAddTextBox();
                    setIsOpen(false);
                  }}
                  className="min-h-[38px] px-2 py-1.5 rounded-xl bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold flex items-center justify-center gap-1 transition whitespace-nowrap"
                >
                  <Type className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-300" />
                  <span>+ TextBox</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowTablePicker((prev) => !prev)}
                  aria-expanded={showTablePicker}
                  className={`min-h-[38px] px-2 py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition whitespace-nowrap ${
                    showTablePicker
                      ? 'bg-purple-600 text-white'
                      : 'bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-slate-700'
                  }`}
                >
                  <Table2 className="w-3.5 h-3.5" />
                  <span>+ តារាង</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onTriggerImageUpload();
                    setIsOpen(false);
                  }}
                  className="min-h-[38px] px-2 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-200 text-xs font-bold flex items-center justify-center gap-1 transition whitespace-nowrap"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>+ រូបភាព</span>
                </button>
              </div>

              {showTablePicker && (
                <div className="grid grid-cols-4 gap-1.5 p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  {[
                    [2, 2],
                    [3, 3],
                    [4, 3],
                    [5, 4],
                  ].map(([r, c]) => (
                    <button
                      key={`${r}x${c}`}
                      type="button"
                      onClick={() => {
                        onInsertTable(r, c);
                        setShowTablePicker(false);
                        setIsOpen(false);
                      }}
                      className="py-1.5 rounded-lg bg-white dark:bg-slate-700 hover:bg-purple-600 hover:text-white text-xs font-bold tabular-nums transition"
                    >
                      {r}×{c}
                    </button>
                  ))}
                </div>
              )}

              {/* Multi-Select & Clipboard Actions */}
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={onToggleMultiSelect}
                  aria-pressed={multiSelectMode}
                  className={`min-h-[38px] px-2 py-1.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition whitespace-nowrap ${
                    multiSelectMode
                      ? 'bg-purple-600 text-white'
                      : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700'
                  }`}
                >
                  <CheckSquare className="w-3.5 h-3.5" />
                  <span>ជ្រើសច្រើន</span>
                </button>
                <button
                  type="button"
                  onClick={onCopySelected}
                  disabled={selectedCount === 0}
                  className="min-h-[38px] px-2 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[11px] font-bold flex items-center justify-center gap-1 disabled:opacity-40 transition whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{selectedCount > 1 ? `ចម្លង (${selectedCount})` : 'ចម្លង'}</span>
                </button>
                <button
                  type="button"
                  onClick={onPasteElements}
                  disabled={copiedElementsCount === 0}
                  className="min-h-[38px] px-2 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[11px] font-bold flex items-center justify-center gap-1 disabled:opacity-40 transition whitespace-nowrap"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>
                    {copiedElementsCount > 0 ? `បិទភ្ជាប់ (${copiedElementsCount})` : 'បិទភ្ជាប់'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onCopyFormat}
                  aria-pressed={formatPainterActive}
                  className={`min-h-[38px] px-2 py-1.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition whitespace-nowrap ${
                    formatPainterActive
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200'
                  }`}
                >
                  <Paintbrush className="w-3.5 h-3.5" />
                  <span>ចម្លងទម្រង់</span>
                </button>
                <button
                  type="button"
                  onClick={onApplyCopiedFormat}
                  disabled={!hasCopiedFormat}
                  className="min-h-[38px] px-2 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold flex items-center justify-center gap-1 disabled:opacity-40 transition whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>ដាក់ទម្រង់</span>
                </button>
                <button
                  type="button"
                  onClick={onDeleteSelected}
                  disabled={selectedCount === 0}
                  className="min-h-[38px] px-2 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 text-[11px] font-bold flex items-center justify-center gap-1 disabled:opacity-40 transition whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>លុបធាតុ</span>
                </button>
              </div>

              {/* Typography & Image Editor Quick Controls */}
              {selectedElementType === 'image' ? (
                <button
                  type="button"
                  onClick={() => {
                    onEditSelectedImage();
                    setIsOpen(false);
                  }}
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
                >
                  <Crop className="w-4 h-4" />
                  <span>កាត់តម្រឹម បង្វិល & ស៊ុមរូបភាព</span>
                </button>
              ) : (
                <div className="space-y-1.5 p-2 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80">
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="ពុម្ពអក្សរក្នុង Easy Touch"
                      value={activeFontId}
                      onChange={(e) => onChangeFontFamily(e.target.value as KhmerFontId)}
                      className="flex-1 min-w-0 px-2 py-1.5 rounded-xl bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-[11px] font-semibold outline-none"
                    >
                      {KHMER_FONT_OPTIONS.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center gap-0.5 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-xl p-0.5">
                      <button
                        type="button"
                        aria-label="បង្រួមទំហំអក្សរ"
                        onClick={() =>
                          onChangeFontSize(
                            Math.max(MIN_FONT_SIZE, activeFontSize - (activeFontSize > 36 ? 4 : 2))
                          )
                        }
                        className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-600"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="px-1 text-[11px] font-bold tabular-nums">
                        {activeFontSize}px
                      </span>
                      <button
                        type="button"
                        aria-label="ពង្រីកទំហំអក្សរ"
                        onClick={() =>
                          onChangeFontSize(
                            Math.min(MAX_FONT_SIZE, activeFontSize + (activeFontSize >= 36 ? 4 : 2))
                          )
                        }
                        className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-600"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-6 gap-1">
                    <button
                      type="button"
                      onClick={onToggleBold}
                      aria-pressed={activeBold}
                      aria-label="អក្សរដិត"
                      className={`min-h-[32px] rounded-lg flex items-center justify-center transition ${
                        activeBold
                          ? 'bg-indigo-600 text-white'
                          : 'bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <Bold className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={onToggleItalic}
                      aria-pressed={activeItalic}
                      aria-label="អក្សរទ្រេត"
                      className={`min-h-[32px] rounded-lg flex items-center justify-center transition ${
                        activeItalic
                          ? 'bg-indigo-600 text-white'
                          : 'bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <Italic className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={onToggleUnderline}
                      aria-pressed={activeUnderline}
                      aria-label="គូសបន្ទាត់ពីក្រោម"
                      className={`min-h-[32px] rounded-lg flex items-center justify-center transition ${
                        activeUnderline
                          ? 'bg-indigo-600 text-white'
                          : 'bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <Underline className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeAlign('left')}
                      aria-pressed={activeAlign === 'left'}
                      aria-label="តម្រឹមឆ្វេង"
                      className={`min-h-[32px] rounded-lg flex items-center justify-center transition ${
                        activeAlign === 'left'
                          ? 'bg-blue-600 text-white'
                          : 'bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <AlignLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeAlign('center')}
                      aria-pressed={activeAlign === 'center'}
                      aria-label="តម្រឹមកណ្តាល"
                      className={`min-h-[32px] rounded-lg flex items-center justify-center transition ${
                        activeAlign === 'center'
                          ? 'bg-blue-600 text-white'
                          : 'bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <AlignCenter className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeAlign('right')}
                      aria-pressed={activeAlign === 'right'}
                      aria-label="តម្រឹមស្តាំ"
                      className={`min-h-[32px] rounded-lg flex items-center justify-center transition ${
                        activeAlign === 'right'
                          ? 'bg-blue-600 text-white'
                          : 'bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <AlignRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Geometry Rulers & Edge Snap */}
          {activeTab === 'geometry' && (
            <div data-testid="easy-touch-panel-geometry" className="space-y-2">
              <button
                type="button"
                onClick={onToggleSnapToRuler}
                aria-pressed={snapToRuler}
                className={`w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-between transition ${
                  snapToRuler
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                <span>គូសរត់ត្រង់តាមគែមបន្ទាត់</span>
                <span>{snapToRuler ? 'បើក' : 'បិទ'}</span>
              </button>

              <button
                type="button"
                data-testid="easy-touch-ruler-controls-btn"
                onClick={onToggleRulerControls}
                aria-pressed={rulerControlsHidden}
                className={`w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-between gap-2 transition ${
                  rulerControlsHidden
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  {rulerControlsHidden ? (
                    <Eye className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="truncate">
                    {rulerControlsHidden ? 'បង្ហាញផ្ទាំងបញ្ជាបន្ទាត់' : 'បង្ហាញតែបន្ទាត់ (លាក់ផ្ទាំងបញ្ជា)'}
                  </span>
                </span>
                <span className="shrink-0">{rulerControlsHidden ? 'បើក' : 'បិទ'}</span>
              </button>

              <div className="grid grid-cols-2 gap-1.5">
                {rulerItems.map((item) => {
                  const Icon = item.icon;
                  const active = overlays[item.type].open;
                  return (
                    <button
                      key={item.type}
                      type="button"
                      onClick={() => onToggleOverlay(item.type)}
                      aria-pressed={active}
                      className={`min-h-[42px] px-2.5 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
                        active
                          ? 'bg-amber-500 text-white shadow-xs'
                          : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: Zoom, Pages, Paper, Slideshow, Export, Folder & Exit */}
          {activeTab === 'paper' && (
            <div data-testid="easy-touch-panel-paper" className="space-y-2">
              {/* Zoom row */}
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => onAdjustZoom(-0.25)}
                  disabled={zoomLocked || paperZoom <= minZoom}
                  aria-label="បង្រួមក្រដាស"
                  className="p-2 rounded-lg hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onResetZoom}
                  disabled={zoomLocked}
                  className="flex-1 py-1 text-xs font-bold tabular-nums rounded-lg hover:bg-white dark:hover:bg-slate-700 disabled:opacity-50"
                >
                  {Math.round(paperZoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => onAdjustZoom(0.25)}
                  disabled={zoomLocked || paperZoom >= maxZoom}
                  aria-label="ពង្រីកក្រដាស"
                  className="p-2 rounded-lg hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                {paperSize !== 'screen' && (
                  <button
                    type="button"
                    onClick={onFitPaperPage}
                    disabled={zoomLocked}
                    className="px-2 py-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-300 rounded-lg hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40"
                  >
                    សមល្មម
                  </button>
                )}
              </div>

              {/* Pages row */}
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => onSwitchPage(Math.max(0, activePageIndex - 1))}
                  disabled={pageLocked || activePageIndex === 0}
                  aria-label="ទំព័រមុន"
                  className="p-2 rounded-lg hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="flex-1 text-center text-xs font-bold tabular-nums">
                  ទំព័រ {activePageIndex + 1}/{totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => onSwitchPage(Math.min(totalPages - 1, activePageIndex + 1))}
                  disabled={pageLocked || activePageIndex >= totalPages - 1}
                  aria-label="ទំព័របន្ទាប់"
                  className="p-2 rounded-lg hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onAddPage}
                  disabled={pageLocked}
                  className="px-2 py-1 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-[11px] font-bold flex items-center gap-1 disabled:opacity-40"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  <span>+ ទំព័រ</span>
                </button>
                {totalPages > 1 && (
                  <button
                    type="button"
                    onClick={onDeleteCurrentPage}
                    disabled={pageLocked}
                    aria-label="លុបទំព័របច្ចុប្បន្ន"
                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-100 dark:hover:bg-rose-900/40 disabled:opacity-40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Page Copy / Duplicate / Cut / Paste row */}
              <div
                data-testid="easy-touch-page-clipboard-row"
                className="grid grid-cols-4 gap-1"
              >
                <button
                  type="button"
                  data-testid="easy-touch-page-copy-btn"
                  onClick={onCopyPage}
                  className="py-1.5 px-1 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-100 text-[11px] font-bold flex items-center justify-center gap-1 whitespace-nowrap"
                >
                  <Copy className="w-3 h-3 shrink-0" />
                  <span>ចម្លង</span>
                </button>
                <button
                  type="button"
                  data-testid="easy-touch-page-duplicate-btn"
                  onClick={onDuplicatePage}
                  disabled={pageLocked}
                  className="py-1.5 px-1 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-200 text-[11px] font-bold flex items-center justify-center gap-1 disabled:opacity-40 whitespace-nowrap"
                >
                  <CopyPlus className="w-3 h-3 shrink-0" />
                  <span>ស្ទួន</span>
                </button>
                <button
                  type="button"
                  data-testid="easy-touch-page-cut-btn"
                  onClick={onCutPage}
                  disabled={pageLocked}
                  className="py-1.5 px-1 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-200 text-[11px] font-bold flex items-center justify-center gap-1 disabled:opacity-40 whitespace-nowrap"
                >
                  <Scissors className="w-3 h-3 shrink-0" />
                  <span>កាត់</span>
                </button>
                <button
                  type="button"
                  data-testid="easy-touch-page-paste-btn"
                  onClick={onPastePage}
                  disabled={!hasCopiedPage || pageLocked}
                  className={`py-1.5 px-1 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 disabled:opacity-40 whitespace-nowrap ${
                    hasCopiedPage
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                  }`}
                >
                  <ClipboardPaste className="w-3 h-3 shrink-0" />
                  <span>បិទភ្ជាប់</span>
                </button>
              </div>

              {/* Section / Question Nav */}
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => onSwitchSection(-1)}
                  disabled={pageLocked || currentSectionIndex === 0}
                  aria-label={workspaceMode === 'general' ? 'ផ្នែកមុន' : 'លំហាត់មុន'}
                  className="p-2 rounded-lg hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <span className="flex-1 text-center text-xs font-bold tabular-nums">
                  {workspaceMode === 'general' ? 'ផ្នែក' : 'លំហាត់'} {currentSectionIndex + 1}/
                  {totalSections}
                </span>
                <button
                  type="button"
                  onClick={() => onSwitchSection(1)}
                  disabled={pageLocked || currentSectionIndex >= totalSections - 1}
                  aria-label={workspaceMode === 'general' ? 'ផ្នែកបន្ទាប់' : 'លំហាត់បន្ទាប់'}
                  className="p-2 rounded-lg hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                {workspaceMode === 'general' && (
                  <button
                    type="button"
                    onClick={onAddGeneralSection}
                    disabled={pageLocked}
                    className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>ផ្នែកថ្មី</span>
                  </button>
                )}
              </div>

              {/* Paper Size & Pattern */}
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  aria-label="ទំហំក្រដាសក្នុង Easy Touch"
                  disabled={pageLocked}
                  value={paperSize}
                  onChange={(e) => onChangePaperSize(e.target.value as PaperSizeMode)}
                  className="w-full p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold outline-none disabled:opacity-50"
                >
                  <option value="screen">ពេញអេក្រង់</option>
                  <option value="a4-portrait">A4 បញ្ឈរ</option>
                  <option value="a4-landscape">A4 ផ្តេក</option>
                </select>
                <select
                  aria-label="ប្រភេទក្រដាសក្នុង Easy Touch"
                  disabled={pageLocked}
                  value={paperStyle}
                  onChange={(e) => onChangePaperStyle(e.target.value as PaperStyle)}
                  className="w-full p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold outline-none disabled:opacity-50"
                >
                  <option value="paper-exam">ក្រដាសប្រឡង</option>
                  <option value="paper-khmer-notebook">ក្រឡា ៤ ជាន់</option>
                  <option value="paper-grid">ក្រឡាការ៉ូ</option>
                  <option value="paper-lined">បន្ទាត់ផ្តេក</option>
                  <option value="paper-dotted">ក្រឡាចំណុច</option>
                  <option value="paper-blank">ក្រដាសទទេ</option>
                </select>
              </div>

              <PaperBackgroundPicker
                value={paperBackground}
                onChange={onChangePaperBackground}
                disabled={pageLocked}
                compact
              />

              <button
                type="button"
                data-testid="easy-touch-open-doc-btn"
                onClick={() => {
                  setIsOpen(false);
                  onOpenDocSwitcher();
                }}
                className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 dark:hover:bg-sky-900/60 text-sky-700 dark:text-sky-200 border border-sky-200 dark:border-sky-800 text-xs font-bold flex items-center justify-center gap-1.5 transition"
              >
                <Search className="w-3.5 h-3.5 shrink-0" />
                <span>ស្វែងរក & បើកឯកសារ</span>
              </button>

              {/* General Folder / Study Solution */}
              {workspaceMode === 'general' ? (
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    aria-label="Folder ក្នុង Easy Touch"
                    value={generalTargetFolderId}
                    onChange={(e) => onChangeGeneralFolder(e.target.value)}
                    className="w-full p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold outline-none"
                  >
                    {generalFolders.map((folder) => (
                      <option key={folder.id} value={folder.id}>
                        {folder.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={onSaveToFolder}
                    className="min-h-[36px] px-2 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-200 text-[11px] font-bold flex items-center justify-center gap-1 transition whitespace-nowrap"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>រក្សាទុក Folder</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onToggleSolution();
                    setIsOpen(false);
                  }}
                  aria-pressed={showSolution}
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 text-xs font-bold flex items-center justify-center gap-1.5 transition"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{showSolution ? 'លាក់អត្រាកំណែគំរូ' : 'មើលអត្រាកំណែគំរូ'}</span>
                </button>
              )}

              {/* Slideshow, Export, Paper File, Exit */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onOpenSlideshow();
                  }}
                  className="min-h-[38px] px-2 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold flex items-center justify-center gap-1 transition"
                >
                  <Presentation className="w-3.5 h-3.5" />
                  <span>បញ្ចាំងស្លាយ</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onOpenExport();
                  }}
                  className="min-h-[38px] px-2 py-1.5 rounded-xl bg-purple-100 hover:bg-purple-200 dark:bg-purple-950/60 text-purple-800 dark:text-purple-200 text-[11px] font-bold flex items-center justify-center gap-1 transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>ទាញយក</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onExportPaperFile();
                  }}
                  className="min-h-[36px] px-2 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/50 text-sky-700 dark:text-sky-200 text-[11px] font-bold flex items-center justify-center gap-1 transition"
                >
                  <FileCode2 className="w-3.5 h-3.5" />
                  <span>នាំចេញ File</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onTriggerImportPaperFile();
                  }}
                  className="min-h-[36px] px-2 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-200 text-[11px] font-bold flex items-center justify-center gap-1 transition"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>នាំចូល File</span>
                </button>
              </div>

              <button
                type="button"
                data-testid="easy-touch-exit-btn"
                onClick={() => {
                  setIsOpen(false);
                  onExit();
                }}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition"
              >
                <LogOut className="w-4 h-4" />
                <span>
                  {workspaceMode === 'general' ? 'ចាកចេញ (រក្សាទុកស្វ័យប្រវត្តិ)' : 'ចាកចេញ'}
                </span>
              </button>
            </div>
          )}

          {/* Bottom Bar Visibility & Full-Page Lock Footer */}
          <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              data-testid="toggle-toolbar-btn"
              onClick={() => {
                setIsOpen(false);
                onToggleToolbarHidden();
              }}
              className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition whitespace-nowrap"
            >
              {toolbarHidden ? (
                <>
                  <PanelTopOpen className="w-3.5 h-3.5 shrink-0" />
                  <span>បង្ហាញរបា</span>
                </>
              ) : (
                <>
                  <PanelTopClose className="w-3.5 h-3.5 shrink-0" />
                  <span>លាក់របា</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="toggle-page-lock-btn"
              onClick={() => {
                setIsOpen(false);
                onTogglePageLock();
              }}
              aria-pressed={pageLocked || isFullViewport}
              className={`min-h-[40px] px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition whitespace-nowrap ${
                pageLocked || isFullViewport
                  ? 'bg-amber-500 hover:bg-amber-600 text-white'
                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100'
              }`}
            >
              {pageLocked || isFullViewport ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{pageLocked ? 'ដោះសោរ' : 'ចេញពេញអេក្រង់'}</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                  <span>ទំព័រពេញ</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
