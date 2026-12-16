import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Eraser,
  Highlighter,
  Lock,
  Maximize2,
  Minimize2,
  MousePointer2,
  PanelTopOpen,
  Pen,
  Pencil,
  PenTool,
  Trash2,
  Type,
  Undo2,
  Unlock,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { PenToolType } from '../types/exam';
import {
  EASY_TOUCH_MARGIN,
  EASY_TOUCH_ORB_SIZE,
  clampEasyTouchPosition,
  computeEasyTouchMenuAnchor,
  didExceedEasyTouchDragThreshold,
  loadEasyTouchPosition,
  saveEasyTouchPosition,
  type EasyTouchPoint,
  type EasyTouchSize,
} from '../utils/easyTouch';

interface EasyTouchFloatingMenuProps {
  tool: PenToolType;
  penColor: string;
  highlighterColor: string;
  penWidth: number;
  palmRejection: boolean;
  pageLocked: boolean;
  zoomLocked: boolean;
  paperZoom: number;
  minZoom: number;
  maxZoom: number;
  penColors: string[];
  highlighterColors: string[];
  onSelectTool: (tool: PenToolType) => void;
  onActivateWord: () => void;
  onSelectPenColor: (color: string) => void;
  onSelectHighlighterColor: (color: string) => void;
  onSelectPenWidth: (width: number) => void;
  onTogglePalmRejection: () => void;
  onUndo: () => void;
  onClearCanvas: () => void;
  onAdjustZoom: (delta: number) => void;
  onToggleZoomLock: () => void;
  onShowToolbar: () => void;
  onTogglePageLock: () => void;
}

const PEN_WIDTH_OPTIONS = [2, 4, 8, 16];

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
  tool,
  penColor,
  highlighterColor,
  penWidth,
  palmRejection,
  pageLocked,
  zoomLocked,
  paperZoom,
  minZoom,
  maxZoom,
  penColors,
  highlighterColors,
  onSelectTool,
  onActivateWord,
  onSelectPenColor,
  onSelectHighlighterColor,
  onSelectPenWidth,
  onTogglePalmRejection,
  onUndo,
  onClearCanvas,
  onAdjustZoom,
  onToggleZoomLock,
  onShowToolbar,
  onTogglePageLock,
}) => {
  const [viewport, setViewport] = useState<EasyTouchSize>(() => getViewportSize());
  const [orbPos, setOrbPos] = useState<EasyTouchPoint>(() =>
    loadEasyTouchPosition(getViewportSize(), EASY_TOUCH_ORB_SIZE, EASY_TOUCH_MARGIN)
  );
  const [isOpen, setIsOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [measuredMenuSize, setMeasuredMenuSize] = useState<EasyTouchSize>({
    width: 320,
    height: 430,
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
        clampEasyTouchPosition(prev, nextVp, EASY_TOUCH_ORB_SIZE, EASY_TOUCH_MARGIN)
      );
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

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
  }, [isOpen, tool, palmRejection, pageLocked, zoomLocked, viewport]);

  const handleOrbPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer capture issues in automated test environments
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
      EASY_TOUCH_ORB_SIZE,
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
      saveEasyTouchPosition(orbPosRef.current, viewport, EASY_TOUCH_ORB_SIZE, EASY_TOUCH_MARGIN);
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

  const menuWidth = Math.min(332, Math.max(260, viewport.width - EASY_TOUCH_MARGIN * 2));
  const anchor = computeEasyTouchMenuAnchor(
    orbPos,
    viewport,
    { width: menuWidth, height: measuredMenuSize.height },
    EASY_TOUCH_ORB_SIZE,
    EASY_TOUCH_MARGIN
  );

  const activeAccentColor =
    tool === 'highlighter' ? highlighterColor : tool === 'eraser' ? '#94a3b8' : penColor;

  const toolItems: Array<{
    id: PenToolType;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    onClick: () => void;
    activeClass?: string;
  }> = [
    {
      id: 'pen',
      label: 'ប៊ិក',
      icon: Pen,
      onClick: () => onSelectTool('pen'),
    },
    {
      id: 'pencil',
      label: 'ខ្មៅដៃ',
      icon: Pencil,
      onClick: () => onSelectTool('pencil'),
    },
    {
      id: 'highlighter',
      label: 'ហាយឡាយ',
      icon: Highlighter,
      onClick: () => onSelectTool('highlighter'),
    },
    {
      id: 'eraser',
      label: 'ជ័រលុប',
      icon: Eraser,
      onClick: () => onSelectTool('eraser'),
    },
    {
      id: 'text',
      label: 'Word',
      icon: Type,
      onClick: onActivateWord,
      activeClass: 'bg-indigo-600 text-white shadow-xs',
    },
    {
      id: 'select',
      label: 'រំកិល',
      icon: MousePointer2,
      onClick: () => onSelectTool('select'),
    },
  ];

  const activeSwatches = tool === 'highlighter' ? highlighterColors : penColors;
  const activeColorValue = tool === 'highlighter' ? highlighterColor : penColor;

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

      {/* Draggable Easy Touch Compact Logo Orb */}
      <button
        type="button"
        data-testid="easy-touch-orb"
        aria-label="បើក ឬបិទម៉ឺនុយរហ័ស Easy Touch"
        aria-expanded={isOpen}
        title="ចុចដើម្បីបើកឧបករណ៍ ឬអូសដាក់ទីតាំងណាមួយ"
        onPointerDown={handleOrbPointerDown}
        onPointerMove={handleOrbPointerMove}
        onPointerUp={(e) => finishOrbPointer(e, false)}
        onPointerCancel={(e) => finishOrbPointer(e, true)}
        onClick={handleOrbClick}
        style={{
          width: `${EASY_TOUCH_ORB_SIZE}px`,
          height: `${EASY_TOUCH_ORB_SIZE}px`,
          transform: `translate3d(${orbPos.x}px, ${orbPos.y}px, 0)${
            isDragging ? ' scale(1.06)' : ''
          }`,
          touchAction: 'none',
        }}
        className={`fixed top-0 left-0 z-[60] rounded-full flex items-center justify-center select-none transition-opacity duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
          isOpen || isDragging
            ? 'opacity-100 bg-slate-900/95 dark:bg-slate-800/95 ring-2 ring-blue-400 shadow-[0_12px_28px_rgba(15,23,42,0.42)]'
            : 'opacity-85 hover:opacity-100 bg-slate-900/80 dark:bg-slate-800/85 ring-2 ring-white/85 dark:ring-slate-500/85 shadow-[0_8px_22px_rgba(15,23,42,0.32)] backdrop-blur-md'
        }`}
      >
        <svg
          viewBox="0 0 40 40"
          className="w-8 h-8 pointer-events-none"
          aria-hidden="true"
        >
          {/* Outer Easy Touch tactile ring */}
          <circle
            cx="20"
            cy="20"
            r="16.5"
            fill="none"
            stroke={palmRejection ? '#34d399' : '#e2e8f0'}
            strokeOpacity={palmRejection ? 0.95 : 0.45}
            strokeWidth="2"
          />
          {/* Inner subtle badge disc */}
          <circle
            cx="20"
            cy="20"
            r="12.5"
            fill="#1e293b"
            stroke={activeAccentColor}
            strokeWidth="1.6"
          />
          {/* Branded Pen Nib Logo */}
          <path
            d="M20 10.5L26.2 19.6L23.1 26.8H16.9L13.8 19.6L20 10.5Z"
            fill="#ffffff"
          />
          <line
            x1="20"
            y1="10.5"
            x2="20"
            y2="19.8"
            stroke="#0f172a"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <circle cx="20" cy="20.6" r="1.7" fill={activeAccentColor} />
        </svg>
      </button>

      {/* Expanded Compact Floating Controls Popover */}
      {isOpen && (
        <div
          ref={menuRef}
          data-testid="easy-touch-menu"
          role="dialog"
          aria-label="ឧបករណ៍រហ័ស Easy Touch"
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            width: `${menuWidth}px`,
            transform: `translate3d(${anchor.left}px, ${anchor.top}px, 0)`,
            transformOrigin: anchor.transformOrigin,
          }}
          className="fixed top-0 left-0 z-[59] max-h-[calc(100dvh-24px)] overflow-y-auto rounded-3xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 shadow-2xl p-3 space-y-2.5 text-slate-800 dark:text-slate-100 select-none"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                ម៉ឺនុយរហ័ស Easy Touch
              </span>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                · {Math.round(paperZoom * 100)}%
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="បិទម៉ឺនុយរហ័ស"
              className="min-h-[36px] min-w-[36px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Huawei Pen Mode Switch */}
          <button
            type="button"
            data-testid="easy-touch-huawei-pen-btn"
            onClick={onTogglePalmRejection}
            aria-pressed={palmRejection}
            className={`w-full min-h-[44px] px-3 py-2 rounded-2xl text-xs font-bold flex items-center justify-between gap-2 transition ${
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

          {/* Writing & Editing Tools Grid */}
          <div className="grid grid-cols-3 gap-1.5">
            {toolItems.map((item) => {
              const Icon = item.icon;
              const active = tool === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`easy-touch-tool-${item.id}`}
                  onClick={() => {
                    item.onClick();
                    setIsOpen(false);
                  }}
                  aria-pressed={active}
                  className={`min-h-[42px] px-2 py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
                    active
                      ? item.activeClass || 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Quick Colors + Pen Thickness */}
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
            </div>

            <div className="flex items-center gap-1">
              {PEN_WIDTH_OPTIONS.map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => onSelectPenWidth(w)}
                  aria-pressed={penWidth === w}
                  className={`min-h-[32px] px-2 py-1 rounded-lg text-[11px] font-bold tabular-nums transition ${
                    penWidth === w
                      ? 'bg-slate-900 dark:bg-blue-600 text-white'
                      : 'bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {w}px
                </button>
              ))}
            </div>
          </div>

          {/* Undo / Clear / Zoom Controls */}
          <div className="grid grid-cols-5 gap-1.5">
            <button
              type="button"
              data-testid="easy-touch-undo-btn"
              onClick={onUndo}
              title="ត្រឡប់ក្រោយ"
              aria-label="ត្រឡប់ក្រោយ"
              className="min-h-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition"
            >
              <Undo2 className="w-4 h-4" />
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
              className="min-h-[42px] rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-300 flex items-center justify-center transition"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onAdjustZoom(-0.25)}
              disabled={zoomLocked || paperZoom <= minZoom}
              title="បង្រួមក្រដាស"
              aria-label="បង្រួមក្រដាស"
              className="min-h-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center disabled:opacity-40 transition"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onAdjustZoom(0.25)}
              disabled={zoomLocked || paperZoom >= maxZoom}
              title="ពង្រីកក្រដាស"
              aria-label="ពង្រីកក្រដាស"
              className="min-h-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center disabled:opacity-40 transition"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-testid="toggle-zoom-lock-btn"
              onClick={onToggleZoomLock}
              aria-pressed={zoomLocked}
              title={zoomLocked ? 'ដោះសោរពង្រីកបង្រួម' : 'ចាក់សោរពង្រីកបង្រួម'}
              aria-label={zoomLocked ? 'ដោះសោរពង្រីកបង្រួម' : 'ចាក់សោរពង្រីកបង្រួម'}
              className={`min-h-[42px] rounded-xl flex items-center justify-center transition ${
                zoomLocked
                  ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              {zoomLocked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
            </button>
          </div>

          {/* Primary Bar Visibility & Full-Page Lock Controls */}
          <div className="grid grid-cols-2 gap-1.5 pt-0.5">
            <button
              type="button"
              data-testid="toggle-toolbar-btn"
              onClick={() => {
                setIsOpen(false);
                onShowToolbar();
              }}
              className="min-h-[44px] px-3 py-2 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition whitespace-nowrap"
            >
              <PanelTopOpen className="w-4 h-4 shrink-0" />
              <span>បង្ហាញរបា</span>
            </button>

            <button
              type="button"
              data-testid="toggle-page-lock-btn"
              onClick={() => {
                setIsOpen(false);
                onTogglePageLock();
              }}
              aria-pressed={pageLocked}
              className={`min-h-[44px] px-3 py-2 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition whitespace-nowrap ${
                pageLocked
                  ? 'bg-amber-500 hover:bg-amber-600 text-white'
                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100'
              }`}
            >
              {pageLocked ? (
                <>
                  <Minimize2 className="w-4 h-4 shrink-0" />
                  <span>ដោះសោរ</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-4 h-4 shrink-0" />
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
