import React, { useState } from 'react';
import { ChevronDown, ChevronUp, RotateCcw, Sparkles, X } from 'lucide-react';
import {
  ALL_SMART_SHAPES,
  getSmartShapeLabel,
  getSmartShapeShortLabel,
  type SmartShapeKind,
} from '../utils/smartShape';

export const SmartShapeSvgIcon: React.FC<{
  shapeType: SmartShapeKind;
  className?: string;
}> = ({ shapeType, className = 'w-4 h-4 shrink-0' }) => {
  const renderShape = () => {
    switch (shapeType) {
      case 'line':
        return <line x1="4" y1="18" x2="20" y2="6" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />;
      case 'right-triangle':
        return <polygon points="5,5 5,19 19,19" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />;
      case 'scalene-triangle':
        return <polygon points="7,4 20,17 4,20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />;
      case 'equilateral-triangle':
        return <polygon points="12,4 20,19 4,19" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />;
      case 'isosceles-triangle':
        return <polygon points="12,3 18,20 6,20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />;
      case 'rectangle':
        return <rect x="3" y="6" width="18" height="12" rx="0.5" fill="none" stroke="currentColor" strokeWidth="1.9" />;
      case 'square':
        return <rect x="5" y="5" width="14" height="14" rx="0.5" fill="none" stroke="currentColor" strokeWidth="1.9" />;
      case 'parallelogram':
        return <polygon points="7,6 21,6 17,18 3,18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />;
      case 'trapezoid':
        return <polygon points="7,6 17,6 21,18 3,18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />;
      case 'right-trapezoid':
        return <polygon points="5,6 15,6 20,18 5,18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />;
      case 'diamond':
        return <polygon points="12,3 21,12 12,21 3,12" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />;
      case 'circle':
        return <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.9" />;
      case 'ellipse':
        return <ellipse cx="12" cy="12" rx="9" ry="5.5" fill="none" stroke="currentColor" strokeWidth="1.9" />;
      case 'pentagon':
        return <polygon points="12,3 20.5,9.5 17.3,19.5 6.7,19.5 3.5,9.5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />;
      case 'hexagon':
        return <polygon points="12,3 19.8,7.5 19.8,16.5 12,21 4.2,16.5 4.2,7.5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />;
      case 'heptagon':
        return <polygon points="12,3 18.8,6.5 20.6,14 15.8,20.2 8.2,20.2 3.4,14 5.2,6.5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />;
      case 'octagon':
        return <polygon points="8.5,3.5 15.5,3.5 20.5,8.5 20.5,15.5 15.5,20.5 8.5,20.5 3.5,15.5 3.5,8.5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />;
      case 'nonagon':
        return <polygon points="12,3 17.7,5.2 20.8,10.4 19.8,16.4 15.1,20.4 8.9,20.4 4.2,16.4 3.2,10.4 6.3,5.2" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />;
      case 'polygon':
        return <polygon points="12,3 17,4.8 20.3,9 20.3,14.5 17,18.8 12,20.5 7,18.8 3.7,14.5 3.7,9 7,4.8" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />;
      case 'star':
        return <polygon points="12,3 14.8,8.7 21,9.6 16.5,14 17.6,20.2 12,17.2 6.4,20.2 7.5,14 3,9.6 9.2,8.7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />;
      case 'thought-bubble':
        return (
          <>
            <path
              d="M7.5 15.5C5.2 15.5 3.5 13.9 3.5 11.8C3.5 10.1 4.7 8.7 6.3 8.3C6.9 5.8 9.2 4 12 4C15.1 4 17.6 6.2 17.9 9.1C19.5 9.6 20.5 11 20.5 12.6C20.5 14.5 18.8 15.5 16.6 15.5H7.5Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <circle cx="7" cy="18.4" r="1.3" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <circle cx="4.4" cy="20.4" r="0.8" fill="currentColor" />
          </>
        );
      case 'heart':
        return (
          <path
            d="M12 20.5C12 20.5 4 15.1 4 9.3C4 6.5 6.2 4.5 8.7 4.5C10.2 4.5 11.4 5.3 12 6.5C12.6 5.3 13.8 4.5 15.3 4.5C17.8 4.5 20 6.5 20 9.3C20 15.1 12 20.5 12 20.5Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
        );
    }
  };

  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      {renderShape()}
    </svg>
  );
};

interface SmartShapeAssistBarProps {
  activeShapeType: SmartShapeKind;
  candidates: SmartShapeKind[];
  canRevert?: boolean;
  onSelectShape: (shapeType: SmartShapeKind) => void;
  onRevertToFreehand?: () => void;
  onDismiss: () => void;
}

export const SmartShapeAssistBar: React.FC<SmartShapeAssistBarProps> = ({
  activeShapeType,
  candidates,
  canRevert = true,
  onSelectShape,
  onRevertToFreehand,
  onDismiss,
}) => {
  const [showAllShapes, setShowAllShapes] = useState(false);

  const visibleCandidates = candidates.length > 0 ? candidates : [activeShapeType];

  return (
    <div
      data-testid="smart-shape-switcher"
      onPointerDown={(e) => e.stopPropagation()}
      className="pointer-events-auto relative z-40 max-w-[calc(100%-16px)] flex flex-col items-center gap-1.5"
    >
      {showAllShapes && (
        <div
          data-testid="smart-shape-all-grid"
          className="w-full max-w-[540px] max-h-[220px] overflow-y-auto p-2 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 shadow-2xl grid grid-cols-3 sm:grid-cols-4 gap-1"
        >
          {ALL_SMART_SHAPES.map((meta) => {
            const active = meta.type === activeShapeType;
            return (
              <button
                key={meta.type}
                type="button"
                data-testid={`smart-shape-all-item-${meta.type}`}
                onClick={() => {
                  onSelectShape(meta.type);
                  setShowAllShapes(false);
                }}
                aria-pressed={active}
                className={`min-h-[36px] px-2 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition text-left ${
                  active
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                <SmartShapeSvgIcon shapeType={meta.type} className="w-4 h-4 shrink-0" />
                <span className="truncate">{meta.label}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-1 px-2 py-1.5 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-blue-200 dark:border-blue-800/80 shadow-xl">
        <span className="inline-flex items-center gap-1 px-1.5 text-[11px] font-bold text-blue-700 dark:text-blue-300 whitespace-nowrap">
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>{getSmartShapeLabel(activeShapeType)}</span>
        </span>

        {visibleCandidates.map((cand) => {
          const active = cand === activeShapeType;
          return (
            <button
              key={cand}
              type="button"
              data-testid={`smart-shape-option-${cand}`}
              onClick={() => onSelectShape(cand)}
              aria-pressed={active}
              title={getSmartShapeLabel(cand)}
              className={`min-h-[34px] px-2 py-1 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 transition whitespace-nowrap ${
                active
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              <SmartShapeSvgIcon shapeType={cand} className="w-3.5 h-3.5 shrink-0" />
              <span>{getSmartShapeShortLabel(cand)}</span>
            </button>
          );
        })}

        {activeShapeType !== 'line' && (
          <button
            type="button"
            data-testid="smart-shape-all-toggle"
            onClick={() => setShowAllShapes((prev) => !prev)}
            aria-expanded={showAllShapes}
            title="ជ្រើសរូបរាងផ្សេងទៀតទាំងអស់"
            className={`min-h-[34px] px-2 py-1 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 transition whitespace-nowrap ${
              showAllShapes
                ? 'bg-indigo-600 text-white'
                : 'bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-200'
            }`}
          >
            <span>រូបផ្សេង</span>
            {showAllShapes ? (
              <ChevronDown className="w-3 h-3" />
            ) : (
              <ChevronUp className="w-3 h-3" />
            )}
          </button>
        )}

        {canRevert && onRevertToFreehand && (
          <button
            type="button"
            data-testid="smart-shape-revert-btn"
            onClick={onRevertToFreehand}
            title="ត្រឡប់ទៅគំនូសដៃដើមវិញ"
            aria-label="ត្រឡប់ទៅគំនូសដៃដើម"
            className="min-h-[34px] px-2 py-1 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-[11px] font-bold inline-flex items-center gap-1 transition whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3 shrink-0" />
            <span>ដើម</span>
          </button>
        )}

        <button
          type="button"
          data-testid="smart-shape-dismiss-btn"
          onClick={onDismiss}
          aria-label="បិទផ្ទាំងជ្រើសរូបរាង"
          className="min-h-[34px] min-w-[34px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 inline-flex items-center justify-center transition"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
