import React, { useEffect, useRef } from 'react';
import { GripVertical, Minus, Plus, Trash2 } from 'lucide-react';
import type { PaperElement, PaperTableElement } from '../types/exam';
import {
  getKhmerFontCss,
  resizeTableGrid,
  updateTableCellText,
} from '../utils/paperElements';

interface PaperElementsOverlayProps {
  elements: PaperElement[];
  interactive: boolean;
  addTextOnClick: boolean;
  passthroughBackground?: boolean;
  selectedId: string | null;
  paperZoom: number;
  onSelect: (id: string | null) => void;
  onAddTextBoxAt: (x: number, y: number) => void;
  onChangeElement: (updated: PaperElement) => void;
  onDeleteElement: (id: string) => void;
}

export const PaperElementsOverlay: React.FC<PaperElementsOverlayProps> = ({
  elements,
  interactive,
  addTextOnClick,
  passthroughBackground = false,
  selectedId,
  paperZoom,
  onSelect,
  onAddTextBoxAt,
  onChangeElement,
  onDeleteElement,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const resizeRef = useRef<{
    element: PaperElement;
    startClientX: number;
    startClientY: number;
    origW: number;
    origH: number;
  } | null>(null);
  const textRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  useEffect(() => {
    if (!selectedId) return;
    const target = textRefs.current[selectedId];
    if (target && document.activeElement !== target) {
      target.focus();
    }
  }, [selectedId, elements.length]);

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
      onSelect(null);
    }
  };

  const startDrag = (el: PaperElement, e: React.PointerEvent<HTMLElement>) => {
    if (!interactive) return;
    e.stopPropagation();
    onSelect(el.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      id: el.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: el.x,
      origY: el.y,
    };
  };

  const moveDrag = (el: PaperElement, e: React.PointerEvent<HTMLElement>) => {
    if (!dragRef.current || dragRef.current.id !== el.id) return;
    const zoom = paperZoom || 1;
    const dx = (e.clientX - dragRef.current.startClientX) / zoom;
    const dy = (e.clientY - dragRef.current.startClientY) / zoom;
    onChangeElement({
      ...el,
      x: Math.max(4, Math.round(dragRef.current.origX + dx)),
      y: Math.max(4, Math.round(dragRef.current.origY + dy)),
    });
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const startResize = (el: PaperElement, e: React.PointerEvent<HTMLButtonElement>) => {
    if (!interactive) return;
    e.stopPropagation();
    onSelect(el.id);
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
      const nextH = Math.max(60, Math.round(nextW / (el.aspectRatio || 1)));
      onChangeElement({ ...el, width: nextW, height: nextH });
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

  return (
    <div
      ref={containerRef}
      data-testid="paper-elements-overlay"
      onPointerDown={handleBackgroundPointerDown}
      className={`absolute inset-0 overflow-hidden ${
        interactive
          ? `z-25 ${passthroughBackground ? 'pointer-events-none' : 'pointer-events-auto'} ${
              addTextOnClick ? 'cursor-text' : 'cursor-default'
            }`
          : 'z-10 pointer-events-none'
      }`}
    >
      {elements.map((el) => {
        const isSelected = interactive && selectedId === el.id;

        if (el.type === 'image') {
          return (
            <div
              key={el.id}
              onPointerDown={(e) => {
                if (!interactive) return;
                e.stopPropagation();
                onSelect(el.id);
              }}
              style={{
                left: el.x,
                top: el.y,
                width: el.width,
                height: el.height,
              }}
              className={`absolute group select-none ${
                interactive ? 'pointer-events-auto' : 'pointer-events-none'
              } ${
                isSelected
                  ? 'ring-2 ring-purple-600 shadow-lg rounded-lg'
                  : interactive
                    ? 'hover:ring-2 hover:ring-purple-400/70 rounded-lg'
                    : ''
              }`}
            >
              <img
                src={el.src}
                alt="រូបភាពលើក្រដាស"
                draggable={false}
                className="w-full h-full object-contain rounded-lg pointer-events-none"
              />

              {isSelected && (
                <>
                  <div className="absolute -top-8 left-0 flex items-center gap-1 bg-slate-900/90 text-white px-2 py-1 rounded-lg shadow text-[11px] font-bold">
                    <button
                      type="button"
                      aria-label="រំកិលរូបភាព"
                      onPointerDown={(e) => startDrag(el, e)}
                      onPointerMove={(e) => moveDrag(el, e)}
                      onPointerUp={endDrag}
                      onPointerCancel={endDrag}
                      className="cursor-grab active:cursor-grabbing flex items-center gap-1"
                    >
                      <GripVertical className="w-3.5 h-3.5" />
                      <span>រំកិល</span>
                    </button>
                    <button
                      type="button"
                      aria-label="លុបរូបភាព"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteElement(el.id);
                      }}
                      className="ml-1 text-rose-400 hover:text-rose-300"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    aria-label="ពង្រីក ឬបង្រួមរូបភាព"
                    onPointerDown={(e) => startResize(el, e)}
                    onPointerMove={(e) => moveResize(el, e)}
                    onPointerUp={endResize}
                    onPointerCancel={endResize}
                    className="absolute -bottom-2 -right-2 w-4 h-4 rounded-full bg-purple-600 border-2 border-white shadow cursor-nwse-resize"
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
              onPointerDown={(e) => {
                if (!interactive) return;
                e.stopPropagation();
                onSelect(el.id);
              }}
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
                  : interactive
                    ? 'hover:border-purple-400/70'
                    : ''
              }`}
            >
              {isSelected && (
                <div className="absolute -top-7 left-0 flex items-center gap-1 bg-purple-600 text-white px-2 py-0.5 rounded-t-lg shadow text-[11px] font-bold">
                  <button
                    type="button"
                    aria-label="រំកិលប្រអប់អក្សរ"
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
                readOnly={!interactive}
                onFocus={() => onSelect(el.id)}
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
                className="w-full h-full bg-transparent resize-none overflow-hidden outline-none px-2 py-1.5 rounded-lg placeholder:text-slate-400/70"
              />

              {isSelected && (
                <button
                  type="button"
                  aria-label="ពង្រីក ឬបង្រួមប្រអប់អក្សរ"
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
            onPointerDown={(e) => {
              if (!interactive) return;
              e.stopPropagation();
              onSelect(el.id);
            }}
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
                : interactive
                  ? 'hover:ring-1 hover:ring-purple-400'
                  : ''
            }`}
          >
            {isSelected && (
              <div className="absolute -top-8 left-0 flex items-center gap-1.5 bg-slate-900/90 text-white px-2 py-1 rounded-lg shadow text-[11px] font-bold whitespace-nowrap">
                <button
                  type="button"
                  aria-label="រំកិលតារាង"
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
                          readOnly={!interactive}
                          onFocus={() => onSelect(el.id)}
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
                          className="w-full bg-transparent outline-none px-2 py-1.5"
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>

            {isSelected && (
              <button
                type="button"
                aria-label="កែទទឹងតារាង"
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
