import React, { useEffect, useMemo, useRef } from 'react';
import {
  Check,
  Copy,
  Crop,
  GripVertical,
  Minus,
  Paintbrush,
  Plus,
  RotateCw,
  Trash2,
} from 'lucide-react';
import type { PaperElement, PaperTableElement } from '../types/exam';
import {
  clampImageBorderWidth,
  clampImageRotation,
  getCroppedImageInnerCssStyle,
  getKhmerFontCss,
  resizeTableGrid,
  resolveEffectiveImageRadius,
  rotateImageAngle,
  sanitizeImageBorderStyle,
  updateTableCellText,
} from '../utils/paperElements';
import { moveSelectedElements, toggleElementSelection } from '../utils/paperClipboard';

interface PaperElementsOverlayProps {
  elements: PaperElement[];
  interactive: boolean;
  addTextOnClick: boolean;
  passthroughBackground?: boolean;
  selectedId?: string | null;
  selectedIds?: string[];
  multiSelectMode?: boolean;
  formatPainterActive?: boolean;
  paperZoom: number;
  onSelect?: (id: string | null) => void;
  onSelectIds?: (ids: string[]) => void;
  onTapElementWithFormatPainter?: (id: string) => void;
  onAddTextBoxAt: (x: number, y: number) => void;
  onChangeElement: (updated: PaperElement) => void;
  onChangeElements?: (nextAll: PaperElement[]) => void;
  onDeleteElement: (id: string) => void;
  onDeleteSelected?: () => void;
  onCopySelected?: () => void;
  onCopyFormatSelected?: () => void;
  onEditImage?: (id: string) => void;
}

export const PaperElementsOverlay: React.FC<PaperElementsOverlayProps> = ({
  elements,
  interactive,
  addTextOnClick,
  passthroughBackground = false,
  selectedId = null,
  selectedIds,
  multiSelectMode = false,
  formatPainterActive = false,
  paperZoom,
  onSelect,
  onSelectIds,
  onTapElementWithFormatPainter,
  onAddTextBoxAt,
  onChangeElement,
  onChangeElements,
  onDeleteElement,
  onDeleteSelected,
  onCopySelected,
  onCopyFormatSelected,
  onEditImage,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    id: string;
    startClientX: number;
    startClientY: number;
    origins: Record<string, { x: number; y: number }>;
  } | null>(null);
  const resizeRef = useRef<{
    element: PaperElement;
    startClientX: number;
    startClientY: number;
    origW: number;
    origH: number;
  } | null>(null);
  const textRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  const activeSelectedIds = useMemo(() => {
    if (selectedIds) return selectedIds;
    return selectedId ? [selectedId] : [];
  }, [selectedIds, selectedId]);

  const activeSelectedSet = useMemo(
    () => new Set(activeSelectedIds),
    [activeSelectedIds]
  );

  const primarySelectedId =
    activeSelectedIds.length > 0
      ? activeSelectedIds[activeSelectedIds.length - 1]
      : null;

  const updateSelectionIds = (nextIds: string[]) => {
    if (onSelectIds) {
      onSelectIds(nextIds);
    } else if (onSelect) {
      onSelect(nextIds.length > 0 ? nextIds[nextIds.length - 1] : null);
    }
  };

  useEffect(() => {
    if (!interactive || multiSelectMode || formatPainterActive) return;
    if (activeSelectedIds.length !== 1) return;
    const onlyId = activeSelectedIds[0];
    const target = textRefs.current[onlyId];
    if (target && document.activeElement !== target) {
      target.focus();
    }
  }, [activeSelectedIds, elements.length, interactive, multiSelectMode, formatPainterActive]);

  const handleElementPointerSelect = (
    elId: string,
    e: React.PointerEvent<HTMLElement>
  ) => {
    if (!interactive) return;
    e.stopPropagation();
    if (formatPainterActive && onTapElementWithFormatPainter) {
      e.preventDefault();
      onTapElementWithFormatPainter(elId);
      return;
    }
    const isMulti = multiSelectMode || e.shiftKey || e.ctrlKey || e.metaKey;
    const nextIds = toggleElementSelection(activeSelectedIds, elId, isMulti);
    updateSelectionIds(nextIds);
  };

  const handleBackgroundPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    if (e.target !== containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const zoom = paperZoom || 1;
    const x = (e.clientX - rect.left) / zoom;
    const y = (e.clientY - rect.top) / zoom;
    if (addTextOnClick) {
      onAddTextBoxAt(x, y);
    } else {
      updateSelectionIds([]);
    }
  };

  const startDrag = (el: PaperElement, e: React.PointerEvent<HTMLElement>) => {
    if (!interactive) return;
    e.stopPropagation();
    let groupIds = activeSelectedIds;
    if (!activeSelectedSet.has(el.id)) {
      groupIds = [el.id];
      updateSelectionIds(groupIds);
    }
    const origins: Record<string, { x: number; y: number }> = {};
    for (const item of elements) {
      if (groupIds.includes(item.id)) {
        origins[item.id] = { x: item.x, y: item.y };
      }
    }
    if (!origins[el.id]) {
      origins[el.id] = { x: el.x, y: el.y };
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      id: el.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origins,
    };
  };

  const moveDrag = (el: PaperElement, e: React.PointerEvent<HTMLElement>) => {
    if (!dragRef.current || dragRef.current.id !== el.id) return;
    const zoom = paperZoom || 1;
    const dx = (e.clientX - dragRef.current.startClientX) / zoom;
    const dy = (e.clientY - dragRef.current.startClientY) / zoom;
    const originIds = Object.keys(dragRef.current.origins);
    if (originIds.length > 1 && onChangeElements) {
      onChangeElements(
        moveSelectedElements(elements, dragRef.current.origins, dx, dy)
      );
      return;
    }
    const orig = dragRef.current.origins[el.id] ?? { x: el.x, y: el.y };
    onChangeElement({
      ...el,
      x: Math.max(4, Math.round(orig.x + dx)),
      y: Math.max(4, Math.round(orig.y + dy)),
    });
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const startResize = (el: PaperElement, e: React.PointerEvent<HTMLButtonElement>) => {
    if (!interactive) return;
    e.stopPropagation();
    updateSelectionIds([el.id]);
    e.currentTarget.setPointerCapture(e.pointerId);
    resizeRef.current = {
      element: el,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origW: el.width,
      origH: el.type === 'table' ? 0 : el.height,
    };
  };

  const moveResize = (el: PaperElement, e: React.PointerEvent<HTMLButtonElement>) => {
    if (!resizeRef.current || resizeRef.current.element.id !== el.id) return;
    const zoom = paperZoom || 1;
    const dx = (e.clientX - resizeRef.current.startClientX) / zoom;
    const dy = (e.clientY - resizeRef.current.startClientY) / zoom;
    const nextW = Math.max(120, Math.round(resizeRef.current.origW + dx));

    if (el.type === 'image') {
      const rotRad = (clampImageRotation(el.rotation) * Math.PI) / 180;
      const localDx = rotRad !== 0 ? dx * Math.cos(rotRad) + dy * Math.sin(rotRad) : dx;
      const nextImgW = Math.max(80, Math.round(resizeRef.current.origW + localDx));
      const nextImgH = Math.max(50, Math.round(nextImgW / (el.aspectRatio || 1)));
      onChangeElement({ ...el, width: nextImgW, height: nextImgH });
    } else if (el.type === 'textbox') {
      const nextH = Math.max(44, Math.round(resizeRef.current.origH + dy));
      onChangeElement({ ...el, width: nextW, height: nextH });
    } else if (el.type === 'table') {
      onChangeElement({ ...el, width: Math.max(180, nextW) });
    }
  };

  const endResize = () => {
    resizeRef.current = null;
  };

  const handleTableGridResize = (
    table: PaperTableElement,
    nextRows: number,
    nextCols: number
  ) => {
    onChangeElement(resizeTableGrid(table, nextRows, nextCols));
  };

  const multiCount = interactive ? activeSelectedIds.length : 0;

  return (
    <div
      ref={containerRef}
      data-testid="paper-elements-overlay"
      onPointerDown={handleBackgroundPointerDown}
      className={`absolute inset-0 overflow-hidden ${
        interactive
          ? `z-25 ${passthroughBackground ? 'pointer-events-none' : 'pointer-events-auto'} ${
              formatPainterActive
                ? 'cursor-copy'
                : addTextOnClick
                  ? 'cursor-text'
                  : 'cursor-default'
            }`
          : 'z-10 pointer-events-none'
      }`}
    >
      {/* Floating Multi-Select Group Action Bar */}
      {interactive && multiCount >= 2 && (
        <div
          data-testid="multi-select-floating-bar"
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute top-2.5 left-1/2 -translate-x-1/2 z-40 pointer-events-auto flex items-center gap-1.5 bg-slate-900/95 text-white px-2.5 py-1.5 rounded-2xl shadow-xl border border-indigo-400/50 text-xs font-bold whitespace-nowrap"
        >
          <span className="text-indigo-300 tabular-nums px-1">
            បានជ្រើស {multiCount} ធាតុ
          </span>
          {onCopySelected && (
            <button
              type="button"
              data-testid="floating-multi-copy-btn"
              onClick={(e) => {
                e.stopPropagation();
                onCopySelected();
              }}
              className="min-h-[30px] px-2 rounded-lg bg-slate-800 hover:bg-indigo-600 text-white flex items-center gap-1 transition"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>ចម្លង</span>
            </button>
          )}
          {onCopyFormatSelected && (
            <button
              type="button"
              data-testid="floating-multi-format-btn"
              onClick={(e) => {
                e.stopPropagation();
                onCopyFormatSelected();
              }}
              className="min-h-[30px] px-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white flex items-center gap-1 transition"
            >
              <Paintbrush className="w-3.5 h-3.5" />
              <span>ទម្រង់</span>
            </button>
          )}
          {onDeleteSelected && (
            <button
              type="button"
              data-testid="floating-multi-delete-btn"
              onClick={(e) => {
                e.stopPropagation();
                onDeleteSelected();
              }}
              className="min-h-[30px] px-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white flex items-center gap-1 transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>លុប</span>
            </button>
          )}
        </div>
      )}

      {elements.map((el) => {
        const isSelected = interactive && activeSelectedSet.has(el.id);
        const isPrimarySelected = interactive && primarySelectedId === el.id;
        const showSingleBar = isPrimarySelected && multiCount === 1;

        if (el.type === 'image') {
          const rotation = clampImageRotation(el.rotation);
          const radius = resolveEffectiveImageRadius(el);
          const bw = clampImageBorderWidth(el.borderWidth);
          const bStyle = sanitizeImageBorderStyle(el.borderStyle);
          const bColor = el.borderColor || '#0f172a';
          const cropCss = getCroppedImageInnerCssStyle(el.crop);

          return (
            <div
              key={el.id}
              data-testid={`paper-image-el-${el.id}`}
              data-selected={isSelected ? 'true' : 'false'}
              onPointerDown={(e) => handleElementPointerSelect(el.id, e)}
              style={{
                left: el.x,
                top: el.y,
                width: el.width,
                height: el.height,
                transform: rotation ? `rotate(${rotation}deg)` : undefined,
                transformOrigin: 'center center',
              }}
              className={`absolute group select-none ${
                interactive
                  ? formatPainterActive
                    ? 'pointer-events-auto cursor-copy'
                    : 'pointer-events-auto cursor-pointer'
                  : 'pointer-events-none'
              } ${
                isSelected
                  ? 'ring-2 ring-purple-600 shadow-lg'
                  : interactive && formatPainterActive
                    ? 'hover:ring-2 hover:ring-amber-400'
                    : interactive
                      ? 'hover:ring-2 hover:ring-purple-400/70'
                      : ''
              }`}
            >
              <div
                style={{
                  borderRadius: `${radius}px`,
                  borderWidth: bw > 0 ? `${bw}px` : 0,
                  borderStyle: bw > 0 ? bStyle : 'none',
                  borderColor: bw > 0 ? bColor : 'transparent',
                }}
                className="relative w-full h-full overflow-hidden box-border pointer-events-none"
              >
                <img
                  src={el.src}
                  alt="រូបភាពលើក្រដាស"
                  draggable={false}
                  style={cropCss}
                  className="pointer-events-none select-none"
                />
              </div>

              {isSelected && multiCount > 1 && (
                <button
                  type="button"
                  aria-label="រំកិលរូបភាពជាក្រុម"
                  style={{ touchAction: 'none' }}
                  onPointerDown={(e) => startDrag(el, e)}
                  onPointerMove={(e) => moveDrag(el, e)}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  className="absolute -top-3 -left-3 w-6 h-6 rounded-full bg-indigo-600 text-white border-2 border-white shadow flex items-center justify-center cursor-grab active:cursor-grabbing z-20"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
              )}

              {showSingleBar && (
                <>
                  <div className="absolute -top-10 left-0 flex items-center gap-1 bg-slate-900/95 text-white px-2 py-1 rounded-xl shadow-lg text-[11px] font-bold whitespace-nowrap z-20">
                    <button
                      type="button"
                      aria-label="រំកិលរូបភាព"
                      style={{ touchAction: 'none' }}
                      onPointerDown={(e) => startDrag(el, e)}
                      onPointerMove={(e) => moveDrag(el, e)}
                      onPointerUp={endDrag}
                      onPointerCancel={endDrag}
                      className="min-h-[28px] px-1 cursor-grab active:cursor-grabbing flex items-center gap-1"
                    >
                      <GripVertical className="w-3.5 h-3.5" />
                      <span>រំកិល</span>
                    </button>
                    {onEditImage && (
                      <button
                        type="button"
                        data-testid={`open-image-editor-${el.id}`}
                        aria-label="កាត់តម្រឹម និងស៊ុមរូបភាព"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditImage(el.id);
                        }}
                        className="min-h-[28px] px-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white flex items-center gap-1 transition"
                      >
                        <Crop className="w-3 h-3" />
                        <span>កាត់/ស៊ុម</span>
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="បង្វិល +90°"
                      title="បង្វិល +90°"
                      onClick={(e) => {
                        e.stopPropagation();
                        onChangeElement({
                          ...el,
                          rotation: rotateImageAngle(el.rotation, 90),
                        });
                      }}
                      className="min-h-[28px] px-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-0.5 transition"
                    >
                      <RotateCw className="w-3 h-3" />
                      <span>90°</span>
                    </button>
                    <button
                      type="button"
                      aria-label="លុបរូបភាព"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteElement(el.id);
                      }}
                      className="min-h-[28px] px-1 text-rose-400 hover:text-rose-300"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    aria-label="ពង្រីក ឬបង្រួមរូបភាព"
                    style={{ touchAction: 'none' }}
                    onPointerDown={(e) => startResize(el, e)}
                    onPointerMove={(e) => moveResize(el, e)}
                    onPointerUp={endResize}
                    onPointerCancel={endResize}
                    className="absolute -bottom-2.5 -right-2.5 w-5 h-5 rounded-full bg-purple-600 border-2 border-white shadow cursor-nwse-resize z-20"
                  />
                </>
              )}
            </div>
          );
        }

        if (el.type === 'textbox') {
          const fontCss = getKhmerFontCss(el.fontFamily);
          return (
            <div
              key={el.id}
              data-testid={`paper-textbox-el-${el.id}`}
              data-selected={isSelected ? 'true' : 'false'}
              onPointerDown={(e) => handleElementPointerSelect(el.id, e)}
              style={{
                left: el.x,
                top: el.y,
                width: el.width,
                height: el.height,
              }}
              className={`absolute rounded-lg transition-shadow ${
                interactive ? 'pointer-events-auto' : 'pointer-events-none'
              } ${
                el.boxed
                  ? 'bg-white/95 dark:bg-slate-900/90 border border-slate-300 dark:border-slate-600 shadow-xs'
                  : 'bg-transparent border border-transparent'
              } ${
                isSelected
                  ? 'ring-2 ring-purple-600 border-purple-500 shadow-md'
                  : interactive && formatPainterActive
                    ? 'hover:ring-2 hover:ring-amber-400'
                    : interactive
                      ? 'hover:border-purple-400/70'
                      : ''
              }`}
            >
              {isSelected && multiCount > 1 && (
                <button
                  type="button"
                  aria-label="រំកិលប្រអប់អក្សរជាក្រុម"
                  style={{ touchAction: 'none' }}
                  onPointerDown={(e) => startDrag(el, e)}
                  onPointerMove={(e) => moveDrag(el, e)}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  className="absolute -top-3 -left-3 w-6 h-6 rounded-full bg-indigo-600 text-white border-2 border-white shadow flex items-center justify-center cursor-grab active:cursor-grabbing z-20"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
              )}

              {showSingleBar && (
                <div className="absolute -top-7 left-0 flex items-center gap-1 bg-purple-600 text-white px-2 py-0.5 rounded-t-lg shadow text-[11px] font-bold">
                  <button
                    type="button"
                    aria-label="រំកិលប្រអប់អក្សរ"
                    style={{ touchAction: 'none' }}
                    onPointerDown={(e) => startDrag(el, e)}
                    onPointerMove={(e) => moveDrag(el, e)}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    className="cursor-grab active:cursor-grabbing flex items-center gap-0.5"
                  >
                    <GripVertical className="w-3 h-3" />
                    <span>រំកិល</span>
                  </button>
                  <button
                    type="button"
                    aria-label="លុបប្រអប់អក្សរ"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteElement(el.id);
                    }}
                    className="ml-1 hover:text-rose-200"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              )}

              <textarea
                ref={(node) => {
                  textRefs.current[el.id] = node;
                }}
                aria-label="ប្រអប់សរសេរអក្សរ"
                value={el.text}
                placeholder={interactive ? 'សរសេរអក្សរនៅទីនេះ...' : ''}
                readOnly={!interactive || multiSelectMode || formatPainterActive}
                onFocus={() => {
                  if (!multiSelectMode && !formatPainterActive && !activeSelectedSet.has(el.id)) {
                    updateSelectionIds([el.id]);
                  }
                }}
                onChange={(e) => {
                  const nextText = e.target.value;
                  const neededH = Math.max(el.height, e.target.scrollHeight + 4);
                  onChangeElement({
                    ...el,
                    text: nextText,
                    height: neededH,
                  });
                }}
                style={{
                  fontFamily: fontCss,
                  fontSize: `${el.fontSize}px`,
                  color: el.color,
                  fontWeight: el.bold ? 700 : 400,
                  fontStyle: el.italic ? 'italic' : 'normal',
                  textDecoration: el.underline ? 'underline' : 'none',
                  textAlign: el.align,
                  lineHeight: 1.45,
                }}
                className={`w-full h-full bg-transparent resize-none overflow-hidden outline-none px-2 py-1.5 rounded-lg placeholder:text-slate-400/70 ${
                  formatPainterActive
                    ? 'cursor-copy pointer-events-none select-none'
                    : multiSelectMode
                      ? 'cursor-pointer pointer-events-none select-none'
                      : ''
                }`}
              />

              {showSingleBar && (
                <button
                  type="button"
                  aria-label="ពង្រីក ឬបង្រួមប្រអប់អក្សរ"
                  style={{ touchAction: 'none' }}
                  onPointerDown={(e) => startResize(el, e)}
                  onPointerMove={(e) => moveResize(el, e)}
                  onPointerUp={endResize}
                  onPointerCancel={endResize}
                  className="absolute -bottom-2 -right-2 w-4 h-4 rounded-full bg-purple-600 border-2 border-white shadow cursor-nwse-resize"
                />
              )}
            </div>
          );
        }

        // Table element
        const tableFontCss = getKhmerFontCss(el.fontFamily);
        return (
          <div
            key={el.id}
            data-testid={`paper-table-el-${el.id}`}
            data-selected={isSelected ? 'true' : 'false'}
            onPointerDown={(e) => handleElementPointerSelect(el.id, e)}
            style={{
              left: el.x,
              top: el.y,
              width: el.width,
            }}
            className={`absolute rounded-lg bg-white/95 dark:bg-slate-900/95 shadow-xs ${
              interactive ? 'pointer-events-auto' : 'pointer-events-none'
            } ${
              isSelected
                ? 'ring-2 ring-purple-600 shadow-md'
                : interactive && formatPainterActive
                  ? 'hover:ring-2 hover:ring-amber-400'
                  : interactive
                    ? 'hover:ring-1 hover:ring-purple-400'
                    : ''
            }`}
          >
            {isSelected && multiCount > 1 && (
              <button
                type="button"
                aria-label="រំកិលតារាងជាក្រុម"
                style={{ touchAction: 'none' }}
                onPointerDown={(e) => startDrag(el, e)}
                onPointerMove={(e) => moveDrag(el, e)}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                className="absolute -top-3 -left-3 w-6 h-6 rounded-full bg-indigo-600 text-white border-2 border-white shadow flex items-center justify-center cursor-grab active:cursor-grabbing z-20"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
            )}

            {showSingleBar && (
              <div className="absolute -top-8 left-0 flex items-center gap-1.5 bg-slate-900/90 text-white px-2 py-1 rounded-lg shadow text-[11px] font-bold whitespace-nowrap">
                <button
                  type="button"
                  aria-label="រំកិលតារាង"
                  style={{ touchAction: 'none' }}
                  onPointerDown={(e) => startDrag(el, e)}
                  onPointerMove={(e) => moveDrag(el, e)}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  className="cursor-grab active:cursor-grabbing flex items-center gap-0.5"
                >
                  <GripVertical className="w-3.5 h-3.5" />
                  <span>តារាង</span>
                </button>
                <span className="text-slate-500">|</span>
                <button
                  type="button"
                  aria-label="បន្ថែមជួរដេក"
                  onClick={() => handleTableGridResize(el, el.rows + 1, el.cols)}
                  className="hover:text-emerald-300 flex items-center gap-0.5"
                >
                  <Plus className="w-3 h-3" />
                  <span>ជួរដេក</span>
                </button>
                <button
                  type="button"
                  aria-label="ដកជួរដេក"
                  onClick={() => handleTableGridResize(el, el.rows - 1, el.cols)}
                  className="hover:text-amber-300 flex items-center gap-0.5"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="text-slate-500">|</span>
                <button
                  type="button"
                  aria-label="បន្ថែមជួរឈរ"
                  onClick={() => handleTableGridResize(el, el.rows, el.cols + 1)}
                  className="hover:text-emerald-300 flex items-center gap-0.5"
                >
                  <Plus className="w-3 h-3" />
                  <span>ជួរឈរ</span>
                </button>
                <button
                  type="button"
                  aria-label="ដកជួរឈរ"
                  onClick={() => handleTableGridResize(el, el.rows, el.cols - 1)}
                  className="hover:text-amber-300 flex items-center gap-0.5"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  aria-label="លុបតារាង"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteElement(el.id);
                  }}
                  className="ml-1 text-rose-400 hover:text-rose-300"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <table className="w-full border-collapse table-fixed">
              <tbody>
                {el.cells.map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className={
                      el.headerRow && rIdx === 0
                        ? 'bg-slate-100 dark:bg-slate-800 font-bold'
                        : ''
                    }
                  >
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className="border border-slate-400 dark:border-slate-600 p-0 align-middle"
                      >
                        <input
                          type="text"
                          aria-label={`ក្រឡាតារាង ជួរទី ${rIdx + 1} ជួរឈរទី ${cIdx + 1}`}
                          value={cell}
                          readOnly={!interactive || multiSelectMode || formatPainterActive}
                          onFocus={() => {
                            if (!multiSelectMode && !formatPainterActive && !activeSelectedSet.has(el.id)) {
                              updateSelectionIds([el.id]);
                            }
                          }}
                          onChange={(e) =>
                            onChangeElement(
                              updateTableCellText(el, rIdx, cIdx, e.target.value)
                            )
                          }
                          style={{
                            fontFamily: tableFontCss,
                            fontSize: `${el.fontSize}px`,
                            color: el.color,
                            fontWeight: el.headerRow && rIdx === 0 ? 700 : 400,
                            lineHeight: 1.35,
                          }}
                          className={`w-full bg-transparent outline-none px-2 py-1.5 ${
                            formatPainterActive || multiSelectMode
                              ? 'pointer-events-none select-none'
                              : ''
                          }`}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>

            {showSingleBar && (
              <button
                type="button"
                aria-label="កែទទឹងតារាង"
                style={{ touchAction: 'none' }}
                onPointerDown={(e) => startResize(el, e)}
                onPointerMove={(e) => moveResize(el, e)}
                onPointerUp={endResize}
                onPointerCancel={endResize}
                className="absolute -bottom-2 -right-2 w-4 h-4 rounded-full bg-purple-600 border-2 border-white shadow cursor-ew-resize"
              />
            )}
          </div>
        );
      })}
    </div>
  );
};
