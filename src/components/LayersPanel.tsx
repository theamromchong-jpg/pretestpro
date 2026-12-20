import React from 'react';
import {
  ChevronDown,
  ChevronUp,
  ChevronsDown,
  ChevronsUp,
  Group,
  Layers,
  Trash2,
  X,
} from 'lucide-react';
import type { PaperElement } from '../types/exam';
import type { VectorInkOp } from '../utils/inkEngine';
import {
  describePaperElementLabel,
  describeVectorInkOpLabel,
  type LayerOrderAction,
} from '../utils/lassoSelect';

interface LayersPanelProps {
  ops: VectorInkOp[];
  elements: PaperElement[];
  selectedOpIndices: number[];
  selectedElementIds: string[];
  onSelectOp: (index: number) => void;
  onSelectElement: (id: string) => void;
  onReorderOp: (index: number, action: LayerOrderAction) => void;
  onReorderElement: (id: string, action: LayerOrderAction) => void;
  onDeleteOp: (index: number) => void;
  onDeleteElement: (id: string) => void;
  onClose: () => void;
}

export const LayersPanel: React.FC<LayersPanelProps> = ({
  ops,
  elements,
  selectedOpIndices,
  selectedElementIds,
  onSelectOp,
  onSelectElement,
  onReorderOp,
  onReorderElement,
  onDeleteOp,
  onDeleteElement,
  onClose,
}) => {
  const selectedOpSet = new Set(selectedOpIndices);
  const selectedElSet = new Set(selectedElementIds);

  // Display top-most layer first for both PaperElements and VectorInkOps
  const elementRows = elements
    .map((el, idx) => ({ el, idx }))
    .reverse();
  const inkRows = ops
    .map((op, idx) => ({ op, idx }))
    .filter(({ op }) => !(op.kind === 'freehand' && op.tool === 'eraser'))
    .reverse();

  return (
    <div
      data-testid="layers-panel"
      onPointerDown={(e) => e.stopPropagation()}
      className="pointer-events-auto w-72 max-w-[calc(100vw-24px)] max-h-[380px] flex flex-col rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-200/80 dark:border-slate-700/80 bg-slate-50/90 dark:bg-slate-800/80">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
          <Layers className="w-4 h-4 text-purple-600 dark:text-purple-400" />
          <span>ស្រទាប់លើ ក្រោម ({elementRows.length + inkRows.length})</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="បិទផ្ទាំងស្រទាប់"
          className="p-1 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-2">
        {elementRows.length === 0 && inkRows.length === 0 && (
          <p className="text-center text-xs text-slate-500 dark:text-slate-400 py-6">
            មិនទាន់មានស្រទាប់ធាតុ ឬគំនូសនៅលើទំព័រនេះទេ
          </p>
        )}

        {elementRows.length > 0 && (
          <div className="space-y-1">
            <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 px-1">
              ធាតុ Word / តារាង / រូបភាព (លើ)
            </div>
            {elementRows.map(({ el }, revIdx) => {
              const isSelected = selectedElSet.has(el.id);
              const isTop = revIdx === 0;
              const isBottom = revIdx === elementRows.length - 1;
              return (
                <div
                  key={el.id}
                  data-testid={`layer-element-${el.id}`}
                  className={`flex items-center gap-1 p-1.5 rounded-xl border text-xs transition ${
                    isSelected
                      ? 'bg-purple-50 dark:bg-purple-950/50 border-purple-300 dark:border-purple-700'
                      : 'bg-slate-50/70 dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-700/70'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectElement(el.id)}
                    className="flex-1 min-w-0 text-left flex items-center gap-1.5"
                  >
                    <span className="truncate font-semibold text-slate-700 dark:text-slate-200">
                      {describePaperElementLabel(el)}
                    </span>
                    {el.groupId && (
                      <span
                        title="នៅក្នុងក្រុម"
                        className="text-purple-600 dark:text-purple-400 shrink-0"
                      >
                        <Group className="w-3 h-3" />
                      </span>
                    )}
                  </button>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={isTop}
                      onClick={() => onReorderElement(el.id, 'front')}
                      title="នាំមកលើគេ"
                      aria-label="នាំមកលើគេ"
                      className="p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30"
                    >
                      <ChevronsUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={isTop}
                      onClick={() => onReorderElement(el.id, 'forward')}
                      title="ឡើង ១ ស្រទាប់"
                      aria-label="ឡើង ១ ស្រទាប់"
                      className="p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30"
                    >
                      <ChevronUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={isBottom}
                      onClick={() => onReorderElement(el.id, 'backward')}
                      title="ចុះ ១ ស្រទាប់"
                      aria-label="ចុះ ១ ស្រទាប់"
                      className="p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30"
                    >
                      <ChevronDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={isBottom}
                      onClick={() => onReorderElement(el.id, 'back')}
                      title="ទម្លាក់ក្រោមគេ"
                      aria-label="ទម្លាក់ក្រោមគេ"
                      className="p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30"
                    >
                      <ChevronsDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteElement(el.id)}
                      title="លុបស្រទាប់"
                      aria-label="លុបស្រទាប់"
                      className="p-1 rounded-md text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/60"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {inkRows.length > 0 && (
          <div className="space-y-1">
            <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 px-1">
              គំនូស & រូបរាង (ក្រោម)
            </div>
            {inkRows.map(({ op, idx }, revIdx) => {
              const isSelected = selectedOpSet.has(idx);
              const isTop = revIdx === 0;
              const isBottom = revIdx === inkRows.length - 1;
              return (
                <div
                  key={`ink-${idx}`}
                  data-testid={`layer-ink-${idx}`}
                  className={`flex items-center gap-1 p-1.5 rounded-xl border text-xs transition ${
                    isSelected
                      ? 'bg-purple-50 dark:bg-purple-950/50 border-purple-300 dark:border-purple-700'
                      : 'bg-slate-50/70 dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-700/70'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectOp(idx)}
                    className="flex-1 min-w-0 text-left flex items-center gap-1.5"
                  >
                    <span
                      style={{ backgroundColor: op.color }}
                      className="w-2.5 h-2.5 rounded-full border border-slate-300 dark:border-slate-600 shrink-0"
                    />
                    <span className="truncate font-semibold text-slate-700 dark:text-slate-200">
                      {describeVectorInkOpLabel(op)}
                    </span>
                    {op.groupId && (
                      <span
                        title="នៅក្នុងក្រុម"
                        className="text-purple-600 dark:text-purple-400 shrink-0"
                      >
                        <Group className="w-3 h-3" />
                      </span>
                    )}
                  </button>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={isTop}
                      onClick={() => onReorderOp(idx, 'front')}
                      title="នាំមកលើគេ"
                      aria-label="នាំមកលើគេ"
                      className="p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30"
                    >
                      <ChevronsUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={isTop}
                      onClick={() => onReorderOp(idx, 'forward')}
                      title="ឡើង ១ ស្រទាប់"
                      aria-label="ឡើង ១ ស្រទាប់"
                      className="p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30"
                    >
                      <ChevronUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={isBottom}
                      onClick={() => onReorderOp(idx, 'backward')}
                      title="ចុះ ១ ស្រទាប់"
                      aria-label="ចុះ ១ ស្រទាប់"
                      className="p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30"
                    >
                      <ChevronDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={isBottom}
                      onClick={() => onReorderOp(idx, 'back')}
                      title="ទម្លាក់ក្រោមគេ"
                      aria-label="ទម្លាក់ក្រោមគេ"
                      className="p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30"
                    >
                      <ChevronsDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteOp(idx)}
                      title="លុបស្រទាប់"
                      aria-label="លុបស្រទាប់"
                      className="p-1 rounded-md text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/60"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
