import React, { useMemo } from 'react';
import { EyeOff, Minus, Move, Plus, RotateCcw } from 'lucide-react';
import type { GeoOverlayType, OverlayState } from '../types/exam';
import {
  PIXELS_PER_CM,
  RULER_MAX_CM,
  RULER_MIN_CM,
  SETSQUARE_MAX_CM,
  SETSQUARE_MIN_CM,
  buildFrenchCurveCutoutPaths,
  buildFrenchCurveSvgPath,
  buildFrenchCurveTicks,
  clampRulerLengthCm,
  clampSetSquareLengthCm,
  getOverlayDimensions,
  type Point2D,
} from '../utils/geometrySnap';

interface GeometryRulersOverlayProps {
  overlays: Record<GeoOverlayType, OverlayState>;
  overlayOrder: GeoOverlayType[];
  activeSnapPoint: Point2D | null;
  activeSnapOverlay: GeoOverlayType | null;
  interactiveBody?: boolean;
  controlsHidden?: boolean;
  onHideControls?: () => void;
  onStartDrag: (
    type: GeoOverlayType,
    e: React.PointerEvent<Element>,
    forceMove?: boolean
  ) => void;
  onMoveDrag: (type: GeoOverlayType, e: React.PointerEvent<Element>) => void;
  onEndDrag: () => void;
  onStartResizeLength: (
    type: 'ruler' | 'setsquare',
    e: React.PointerEvent<HTMLButtonElement>
  ) => void;
  onMoveResizeLength: (
    type: 'ruler' | 'setsquare',
    e: React.PointerEvent<HTMLButtonElement>
  ) => void;
  onEndResizeLength: () => void;
  onAdjustLengthCm: (type: 'ruler' | 'setsquare', deltaCm: number) => void;
  onRotate: (type: GeoOverlayType, delta: number) => void;
  onResetTransform: (type: GeoOverlayType) => void;
  onClose: (type: GeoOverlayType) => void;
}

interface OverlayControlsProps {
  label: string;
  lengthCm?: number;
  minCm?: number;
  maxCm?: number;
  onStartForceDrag: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onAdjustLengthCm?: (deltaCm: number) => void;
  onRotate: (delta: number) => void;
  onReset: () => void;
  onHideControls?: () => void;
  onClose: () => void;
  className?: string;
}

const OverlayControls: React.FC<OverlayControlsProps> = ({
  label,
  lengthCm,
  minCm,
  maxCm,
  onStartForceDrag,
  onAdjustLengthCm,
  onRotate,
  onReset,
  onHideControls,
  onClose,
  className = '',
}) => {
  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className={`pointer-events-auto flex items-center gap-0.5 bg-white/95 dark:bg-slate-800/95 border border-slate-300 dark:border-slate-600 rounded-lg px-1 py-0.5 shadow-sm text-[10px] font-bold text-slate-700 dark:text-slate-200 ${className}`}
    >
      <button
        type="button"
        aria-label={`អូសទីតាំង${label}`}
        title={`អូសផ្លាស់ទី${label}`}
        onPointerDown={onStartForceDrag}
        style={{ touchAction: 'none' }}
        className="p-1 rounded hover:bg-blue-50 dark:hover:bg-slate-700 text-blue-600 dark:text-blue-300 cursor-move"
      >
        <Move className="w-3 h-3" />
      </button>
      <span className="h-3 w-px bg-slate-200 dark:bg-slate-600 mx-0.5" />
      {onAdjustLengthCm &&
        lengthCm !== undefined &&
        minCm !== undefined &&
        maxCm !== undefined && (
          <>
            <button
              type="button"
              aria-label={`បង្រួមប្រវែង${label}`}
              title="បន្ថយប្រវែង (-1 cm)"
              disabled={lengthCm <= minCm}
              onClick={() => onAdjustLengthCm(-1)}
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
            >
              <Minus className="w-3 h-3" />
            </button>
            <span className="px-0.5 font-mono text-[9px] min-w-[32px] text-center">
              {lengthCm}cm
            </span>
            <button
              type="button"
              aria-label={`ពន្លូតប្រវែង${label}`}
              title="ពន្លូតប្រវែង (+1 cm)"
              disabled={lengthCm >= maxCm}
              onClick={() => onAdjustLengthCm(1)}
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
            >
              <Plus className="w-3 h-3" />
            </button>
            <span className="h-3 w-px bg-slate-200 dark:bg-slate-600 mx-0.5" />
          </>
        )}
      <button
        type="button"
        aria-label={`បង្វិល${label}ទៅឆ្វេង`}
        title="បង្វិលឆ្វេង (-5°)"
        onClick={() => onRotate(-5)}
        className="px-1 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-700"
      >
        ↺
      </button>
      <button
        type="button"
        aria-label={`បង្វិល${label}ទៅស្តាំ`}
        title="បង្វិលស្តាំ (+5°)"
        onClick={() => onRotate(5)}
        className="px-1 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-700"
      >
        ↻
      </button>
      <button
        type="button"
        aria-label={`កំណត់${label}ឡើងវិញ`}
        title="កំណត់ឡើងវិញ"
        onClick={onReset}
        className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700"
      >
        <RotateCcw className="w-2.5 h-2.5" />
      </button>
      {onHideControls && (
        <button
          type="button"
          data-testid="ruler-hide-controls-btn"
          aria-label={`លាក់ផ្ទាំងបញ្ជា${label} (បង្ហាញតែបន្ទាត់)`}
          title="លាក់ផ្ទាំងបញ្ជា (បង្ហាញតែបន្ទាត់)"
          onClick={onHideControls}
          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
        >
          <EyeOff className="w-3 h-3" />
        </button>
      )}
      <button
        type="button"
        aria-label={`បិទ${label}`}
        title="បិទ"
        onClick={onClose}
        className="px-1 py-0.5 rounded bg-rose-500 hover:bg-rose-600 text-white ml-0.5"
      >
        ✕
      </button>
    </div>
  );
};

export const GeometryRulersOverlay: React.FC<GeometryRulersOverlayProps> = ({
  overlays,
  overlayOrder,
  activeSnapPoint,
  activeSnapOverlay,
  interactiveBody = true,
  controlsHidden = false,
  onHideControls,
  onStartDrag,
  onMoveDrag,
  onEndDrag,
  onStartResizeLength,
  onMoveResizeLength,
  onEndResizeLength,
  onAdjustLengthCm,
  onRotate,
  onResetTransform,
  onClose,
}) => {
  const getZIndex = (type: GeoOverlayType) => 20 + Math.max(0, overlayOrder.indexOf(type));
  const bodyPointerEvents = interactiveBody ? 'visibleFill' : 'none';

  // French Curve shapes & ticks (fixed 1cm = 30px)
  const frenchCurvePath = useMemo(() => buildFrenchCurveSvgPath(), []);
  const frenchCurveCutouts = useMemo(() => buildFrenchCurveCutoutPaths(), []);
  const frenchCurveCombinedPath = useMemo(
    () => `${frenchCurvePath} ${frenchCurveCutouts[0]} ${frenchCurveCutouts[1]}`,
    [frenchCurvePath, frenchCurveCutouts]
  );
  const frenchCurveTicks = useMemo(() => buildFrenchCurveTicks(), []);

  // Straight Ruler dynamic length (10..30 cm, strict 30px/cm)
  const rulerCm = clampRulerLengthCm(overlays.ruler.lengthCm);
  const rulerDims = getOverlayDimensions('ruler', overlays.ruler);
  const rulerMmTicks = useMemo(
    () => Array.from({ length: rulerCm * 10 + 1 }, (_, i) => i),
    [rulerCm]
  );
  const rulerInchCount = Math.floor((rulerCm * PIXELS_PER_CM) / 75);
  const rulerInchTicks = useMemo(
    () => Array.from({ length: rulerInchCount * 8 + 1 }, (_, i) => i),
    [rulerInchCount]
  );

  // Set Square dynamic leg length (6..14 cm, strict 30px/cm)
  const sqCm = clampSetSquareLengthCm(overlays.setsquare.lengthCm);
  const sqDims = getOverlayDimensions('setsquare', overlays.setsquare);
  const sqSize = sqDims.width;
  const sqMargin = 20;
  const sqBottom = sqSize - sqMargin;
  const sqInOff = 38;
  const sqCutLeft = sqMargin + sqInOff;
  const sqCutBottom = sqBottom - sqInOff;
  const sqCutTopY = sqMargin + Math.round(sqInOff * 2.414);
  const sqCutRightX = sqBottom - Math.round(sqInOff * 2.414);
  const sqHasCutout = sqCutRightX > sqCutLeft + 24 && sqCutBottom > sqCutTopY + 24;
  const sqPathD = sqHasCutout
    ? `M ${sqMargin} ${sqBottom} L ${sqBottom} ${sqBottom} L ${sqMargin} ${sqMargin} Z M ${sqCutLeft} ${sqCutBottom} L ${sqCutLeft} ${sqCutTopY} L ${sqCutRightX} ${sqCutBottom} Z`
    : `M ${sqMargin} ${sqBottom} L ${sqBottom} ${sqBottom} L ${sqMargin} ${sqMargin} Z`;

  const setSquareLegMm = useMemo(
    () => Array.from({ length: sqCm * 10 + 1 }, (_, i) => i),
    [sqCm]
  );
  const sqHypMaxHalfCm = Math.floor((sqCm * Math.SQRT1_2));
  const setSquareHypMm = useMemo(() => {
    const halfMm = sqHypMaxHalfCm * 10;
    return Array.from({ length: halfMm * 2 + 1 }, (_, i) => i - halfMm);
  }, [sqHypMaxHalfCm]);

  // Protractor 1° ticks & bottom cm ruler
  const protractorDegTicks = useMemo(() => Array.from({ length: 181 }, (_, i) => i), []);
  const protractorBottomMm = useMemo(() => Array.from({ length: 101 }, (_, i) => i - 50), []);

  return (
    <>
      {/* 1. WinQ Straight Ruler (true-scale 1cm = 30px, extendable 10..30cm) */}
      {overlays.ruler.open && (
        <div
          data-testid="geo-ruler"
          onPointerDown={(e) => onStartDrag('ruler', e)}
          onPointerMove={(e) => onMoveDrag('ruler', e)}
          onPointerUp={onEndDrag}
          onPointerCancel={onEndDrag}
          style={{
            left: `${overlays.ruler.x}px`,
            top: `${overlays.ruler.y}px`,
            width: `${rulerDims.width}px`,
            height: `${rulerDims.height}px`,
            transform: `rotate(${overlays.ruler.rotation}deg)`,
            transformOrigin: `${rulerDims.originX}px ${rulerDims.originY}px`,
            zIndex: getZIndex('ruler'),
            touchAction: 'none',
          }}
          className={`absolute z-20 cursor-move select-none pointer-events-none ${
            activeSnapOverlay === 'ruler' ? 'ring-2 ring-blue-500/50 rounded-md' : ''
          }`}
        >
          <svg
            viewBox={`0 0 ${rulerDims.width} 76`}
            className="w-full h-full drop-shadow-md overflow-visible pointer-events-none"
          >
            <rect
              x="0.5"
              y="0.5"
              width={rulerDims.width - 1}
              height="75"
              rx="3"
              fill="rgba(255, 255, 255, 0.78)"
              stroke={activeSnapOverlay === 'ruler' ? '#2563eb' : '#94a3b8'}
              strokeWidth="1.2"
              pointerEvents={bodyPointerEvents}
            />
            <g pointerEvents="none">
            {/* Top CM Scale (0..rulerCm, strict 30px/cm) */}
            {rulerMmTicks.map((mm) => {
              const x = 25 + (mm * PIXELS_PER_CM) / 10;
              const isCm = mm % 10 === 0;
              const isHalf = mm % 5 === 0 && !isCm;
              const h = isCm ? 13 : isHalf ? 9.5 : 6;
              return (
                <g key={`rm-${mm}`}>
                  <line
                    x1={x}
                    y1={0}
                    x2={x}
                    y2={h}
                    stroke="#dc2626"
                    strokeWidth={isCm ? 1.2 : 0.7}
                  />
                  {isCm && (
                    <text
                      x={x}
                      y={24}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="bold"
                      fill="#dc2626"
                      fontFamily="monospace"
                    >
                      {mm / 10}
                    </text>
                  )}
                </g>
              );
            })}
            <text x="39" y="24" textAnchor="middle" fontSize="6.8" fontWeight="bold" fill="#dc2626">
              CM
            </text>
            <text
              x={rulerDims.width - 28}
              y="34"
              textAnchor="end"
              fontSize="6.5"
              fontWeight="bold"
              fill="#dc2626"
            >
              NO. C{rulerCm}
            </text>

            {/* Center red guideline + WinQ emblem */}
            <line
              x1="12"
              y1="38"
              x2={rulerDims.width - 12}
              y2="38"
              stroke="#dc2626"
              strokeWidth="0.9"
            />
            <ellipse cx="96" cy="38" rx="22" ry="7.5" fill="#ffffff" stroke="#dc2626" strokeWidth="1.2" />
            <text x="96" y="40.5" textAnchor="middle" fontSize="8.5" fontWeight="bold" fill="#dc2626">
              WinQ
            </text>
            <text x="124" y="36" fontSize="5.8" fontWeight="bold" fill="#dc2626">
              STRAIGHT RULER
            </text>
            <text x="124" y="43.5" fontSize="5" fontWeight="bold" fill="#dc2626">
              DURABILITY
            </text>

            {/* Bottom Inch Scale */}
            {rulerInchTicks.map((step) => {
              const x = 25 + step * 9.375;
              const isInch = step % 8 === 0;
              const isHalf = step % 4 === 0 && !isInch;
              const h = isInch ? 13 : isHalf ? 10 : 6;
              return (
                <g key={`ri-${step}`}>
                  <line
                    x1={x}
                    y1={76}
                    x2={x}
                    y2={76 - h}
                    stroke="#0f172a"
                    strokeWidth={isInch ? 1.2 : 0.7}
                  />
                  {isHalf && (
                    <circle
                      cx={x}
                      cy={76 - h - 3}
                      r="1.4"
                      fill="none"
                      stroke="#0f172a"
                      strokeWidth="0.8"
                    />
                  )}
                  {isInch && (
                    <text
                      x={x}
                      y={59}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="bold"
                      fill="#0f172a"
                      fontFamily="monospace"
                    >
                      {step / 8}
                    </text>
                  )}
                </g>
              );
            })}
            <text x="36" y="59" fontSize="6.5" fontWeight="bold" fill="#0f172a">
              INCH
            </text>
            </g>
          </svg>

          {!controlsHidden && (
            <>
              <OverlayControls
                label="បន្ទាត់ម៉ែត្រ"
                lengthCm={rulerCm}
                minCm={RULER_MIN_CM}
                maxCm={RULER_MAX_CM}
                onStartForceDrag={(e) => onStartDrag('ruler', e, true)}
                onAdjustLengthCm={(d) => onAdjustLengthCm('ruler', d)}
                onRotate={(d) => onRotate('ruler', d)}
                onReset={() => onResetTransform('ruler')}
                onHideControls={onHideControls}
                onClose={() => onClose('ruler')}
                className="absolute left-1/2 -translate-x-1/2 top-1/2 -translate-y-1/2"
              />

              {/* Tactile Drag-to-Extend Grip Handle on right end */}
              <button
                type="button"
                aria-label="ទាញពន្លូតប្រវែងបន្ទាត់ម៉ែត្រ"
                title="អូសដើម្បីពន្លូត ឬបង្រួមប្រវែង (cm)"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onStartResizeLength('ruler', e);
                }}
                onPointerMove={(e) => onMoveResizeLength('ruler', e)}
                onPointerUp={onEndResizeLength}
                onPointerCancel={onEndResizeLength}
                style={{ touchAction: 'none' }}
                className="pointer-events-auto absolute -right-2.5 top-1/2 -translate-y-1/2 w-5 h-10 rounded-md bg-blue-600 hover:bg-blue-700 text-white shadow-md flex items-center justify-center text-[10px] font-bold cursor-ew-resize"
              >
                ↔
              </button>
            </>
          )}
        </div>
      )}

      {/* 2. Clear Blue Set Square 45°-45°-90° (true-scale 1cm = 30px, extendable 6..14cm) */}
      {overlays.setsquare.open && (
        <div
          data-testid="geo-setsquare"
          onPointerDown={(e) => onStartDrag('setsquare', e)}
          onPointerMove={(e) => onMoveDrag('setsquare', e)}
          onPointerUp={onEndDrag}
          onPointerCancel={onEndDrag}
          style={{
            left: `${overlays.setsquare.x}px`,
            top: `${overlays.setsquare.y}px`,
            width: `${sqDims.width}px`,
            height: `${sqDims.height}px`,
            transform: `rotate(${overlays.setsquare.rotation}deg)`,
            transformOrigin: `${sqDims.originX}px ${sqDims.originY}px`,
            zIndex: getZIndex('setsquare'),
            touchAction: 'none',
          }}
          className="absolute z-20 cursor-move select-none pointer-events-none"
        >
          <svg
            viewBox={`0 0 ${sqSize} ${sqSize}`}
            className="w-full h-full drop-shadow-md overflow-visible pointer-events-none"
          >
            <path
              d={sqPathD}
              fill="rgba(219, 234, 254, 0.55)"
              fillRule="evenodd"
              stroke={activeSnapOverlay === 'setsquare' ? '#2563eb' : '#1d4ed8'}
              strokeWidth="1.6"
              pointerEvents={bodyPointerEvents}
            />
            <g pointerEvents="none">

            {/* Inner subtle grid lines */}
            {Array.from({ length: Math.max(0, sqCm - 1) }, (_, idx) => idx + 1).map((cm) => {
              const offset = cm * PIXELS_PER_CM;
              const legLen = sqCm * PIXELS_PER_CM;
              const maxSpan = legLen - offset;
              if (maxSpan <= 10) return null;
              return (
                <g key={`sqg-${cm}`} opacity="0.28">
                  <line
                    x1={sqMargin + offset}
                    y1={sqBottom}
                    x2={sqMargin + offset}
                    y2={sqBottom - maxSpan}
                    stroke="#1d4ed8"
                    strokeWidth="0.6"
                  />
                  <line
                    x1={sqMargin}
                    y1={sqBottom - offset}
                    x2={sqMargin + maxSpan}
                    y2={sqBottom - offset}
                    stroke="#1d4ed8"
                    strokeWidth="0.6"
                  />
                </g>
              );
            })}

            {/* Bottom Leg CM Scale */}
            {setSquareLegMm.map((mm) => {
              const x = sqMargin + (mm * PIXELS_PER_CM) / 10;
              const isCm = mm % 10 === 0;
              const isHalf = mm % 5 === 0 && !isCm;
              const h = isCm ? 10 : isHalf ? 7 : 4.5;
              return (
                <g key={`sqb-${mm}`}>
                  <line
                    x1={x}
                    y1={sqBottom}
                    x2={x}
                    y2={sqBottom - h}
                    stroke="#1e40af"
                    strokeWidth={isCm ? 1.1 : 0.65}
                  />
                  {isCm && (
                    <text
                      x={x}
                      y={sqBottom - 13}
                      textAnchor="middle"
                      fontSize="8"
                      fontWeight="bold"
                      fill="#1e3a8a"
                      fontFamily="monospace"
                    >
                      {mm / 10}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Left Leg CM Scale */}
            {setSquareLegMm.map((mm) => {
              const y = sqBottom - (mm * PIXELS_PER_CM) / 10;
              const isCm = mm % 10 === 0;
              const isHalf = mm % 5 === 0 && !isCm;
              const w = isCm ? 10 : isHalf ? 7 : 4.5;
              return (
                <g key={`sql-${mm}`}>
                  <line
                    x1={sqMargin}
                    y1={y}
                    x2={sqMargin + w}
                    y2={y}
                    stroke="#1e40af"
                    strokeWidth={isCm ? 1.1 : 0.65}
                  />
                  {isCm && mm > 0 && (
                    <text
                      x={sqMargin + 14}
                      y={y + 3}
                      fontSize="8"
                      fontWeight="bold"
                      fill="#1e3a8a"
                      fontFamily="monospace"
                    >
                      {mm / 10}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Hypotenuse Centered CM Scale */}
            {setSquareHypMm.map((mm) => {
              const dist = (mm * PIXELS_PER_CM) / 10;
              const cx = sqSize / 2;
              const cy = sqSize / 2;
              const invSqrt2 = Math.SQRT1_2;
              const px = cx - dist * invSqrt2;
              const py = cy - dist * invSqrt2;
              const nx = -invSqrt2;
              const ny = invSqrt2;
              const isCm = mm % 10 === 0;
              const isHalf = mm % 5 === 0 && !isCm;
              const tickLen = isCm ? 10 : isHalf ? 7 : 4.5;
              return (
                <g key={`sqh-${mm}`}>
                  <line
                    x1={px}
                    y1={py}
                    x2={px + nx * tickLen}
                    y2={py + ny * tickLen}
                    stroke="#1e40af"
                    strokeWidth={isCm ? 1.1 : 0.65}
                  />
                  {isCm && (
                    <text
                      x={px + nx * 16}
                      y={py + ny * 16 + 3}
                      textAnchor="middle"
                      fontSize="7.5"
                      fontWeight="bold"
                      fill="#1e3a8a"
                      fontFamily="monospace"
                    >
                      {Math.abs(mm / 10)}
                    </text>
                  )}
                </g>
              );
            })}

            <rect
              x={sqMargin}
              y={sqBottom - 18}
              width="18"
              height="18"
              fill="none"
              stroke="#2563eb"
              strokeWidth="1"
            />
            <text x={sqMargin + 44} y={sqBottom - 26} fontSize="8" fontWeight="bold" fill="#1d4ed8">
              90° / 45° CM
            </text>
            </g>
          </svg>

          {!controlsHidden && (
            <>
              <OverlayControls
                label="បន្ទាត់កែង"
                lengthCm={sqCm}
                minCm={SETSQUARE_MIN_CM}
                maxCm={SETSQUARE_MAX_CM}
                onStartForceDrag={(e) => onStartDrag('setsquare', e, true)}
                onAdjustLengthCm={(d) => onAdjustLengthCm('setsquare', d)}
                onRotate={(d) => onRotate('setsquare', d)}
                onReset={() => onResetTransform('setsquare')}
                onHideControls={onHideControls}
                onClose={() => onClose('setsquare')}
                className="absolute left-8 top-1/2"
              />

              {/* Tactile Drag-to-Extend Grip Handle on right corner */}
              <button
                type="button"
                aria-label="ទាញពន្លូតប្រវែងបន្ទាត់កែង"
                title="អូសដើម្បីពន្លូត ឬបង្រួមទំហំបន្ទាត់កែង (cm)"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onStartResizeLength('setsquare', e);
                }}
                onPointerMove={(e) => onMoveResizeLength('setsquare', e)}
                onPointerUp={onEndResizeLength}
                onPointerCancel={onEndResizeLength}
                style={{ touchAction: 'none' }}
                className="pointer-events-auto absolute right-0 bottom-2 w-6 h-6 rounded-full bg-blue-600 hover:bg-blue-700 text-white shadow-md flex items-center justify-center text-[10px] font-bold cursor-nwse-resize"
              >
                ⤢
              </button>
            </>
          )}
        </div>
      )}

      {/* 3. WinQ 180° Protractor (true-scale degrees + bottom 5..0..5 cm) */}
      {overlays.protractor.open && (
        <div
          data-testid="geo-protractor"
          onPointerDown={(e) => onStartDrag('protractor', e)}
          onPointerMove={(e) => onMoveDrag('protractor', e)}
          onPointerUp={onEndDrag}
          onPointerCancel={onEndDrag}
          style={{
            left: `${overlays.protractor.x}px`,
            top: `${overlays.protractor.y}px`,
            width: '340px',
            height: '185px',
            transform: `rotate(${overlays.protractor.rotation}deg)`,
            transformOrigin: '170px 160px',
            zIndex: getZIndex('protractor'),
            touchAction: 'none',
          }}
          className="absolute z-20 cursor-move select-none pointer-events-none"
        >
          <svg
            viewBox="0 0 340 185"
            className="w-full h-full drop-shadow-md overflow-visible pointer-events-none"
          >
            <path
              d="M 20 160 A 150 150 0 0 1 320 160 L 324 182 L 16 182 Z M 135 160 A 35 35 0 0 1 205 160 Z"
              fill="rgba(255, 255, 255, 0.78)"
              fillRule="evenodd"
              stroke={activeSnapOverlay === 'protractor' ? '#2563eb' : '#64748b'}
              strokeWidth="1.4"
              pointerEvents={bodyPointerEvents}
            />
            <g pointerEvents="none">
            <path
              d="M 135 160 A 35 35 0 0 1 205 160 Z"
              fill="none"
              stroke="#334155"
              strokeWidth="1"
            />
            <path
              d="M 102 160 A 68 68 0 0 1 238 160"
              fill="none"
              stroke="#334155"
              strokeWidth="0.7"
            />
            <path
              d="M 68 160 A 102 102 0 0 1 272 160"
              fill="none"
              stroke="#334155"
              strokeWidth="0.8"
            />

            {protractorDegTicks.map((deg) => {
              const rad = (deg * Math.PI) / 180;
              const cos = Math.cos(rad);
              const sin = Math.sin(rad);
              const is10 = deg % 10 === 0;
              const is5 = deg % 5 === 0 && !is10;
              const outerR = 150;
              const innerR = is10 ? 136 : is5 ? 140 : 144;
              const x1 = 170 - outerR * cos;
              const y1 = 160 - outerR * sin;
              const x2 = 170 - innerR * cos;
              const y2 = 160 - innerR * sin;

              return (
                <g key={`pd-${deg}`}>
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="#0f172a"
                    strokeWidth={is10 ? 1.1 : 0.55}
                  />
                  {is10 && deg > 0 && deg < 180 && (
                    <line
                      x1={170 - 35 * cos}
                      y1={160 - 35 * sin}
                      x2={170 - 102 * cos}
                      y2={160 - 102 * sin}
                      stroke="#334155"
                      strokeWidth="0.6"
                    />
                  )}
                  {is10 && (
                    <>
                      <text
                        x={170 - 125 * cos}
                        y={160 - 125 * sin + 3}
                        textAnchor="middle"
                        fontSize={deg === 90 ? '13' : '8'}
                        fontWeight="bold"
                        fill="#dc2626"
                        fontFamily="sans-serif"
                      >
                        {deg}
                      </text>
                      {deg !== 90 && (
                        <text
                          x={170 - 110 * cos}
                          y={160 - 110 * sin + 2.5}
                          textAnchor="middle"
                          fontSize="7"
                          fontWeight="bold"
                          fill="#0f172a"
                          fontFamily="sans-serif"
                        >
                          {180 - deg}
                        </text>
                      )}
                    </>
                  )}
                </g>
              );
            })}

            <ellipse cx="170" cy="76" rx="22" ry="7.5" fill="#fff" stroke="#dc2626" strokeWidth="1" />
            <text x="170" y="79" textAnchor="middle" fontSize="8.5" fontWeight="bold" fill="#dc2626">
              WinQ
            </text>
            <text x="170" y="91" textAnchor="middle" fontSize="6.5" fontWeight="bold" fill="#dc2626" letterSpacing="1">
              PROTRACTOR
            </text>

            <line x1="20" y1="160" x2="320" y2="160" stroke="#0f172a" strokeWidth="1.2" />
            <line x1="170" y1="125" x2="170" y2="182" stroke="#0f172a" strokeWidth="1" />
            {protractorBottomMm.map((mm) => {
              const x = 170 + (mm * PIXELS_PER_CM) / 10;
              const isCm = mm % 10 === 0;
              const isHalf = mm % 5 === 0 && !isCm;
              const h = isCm ? 11 : isHalf ? 8 : 5;
              return (
                <g key={`pcm-${mm}`}>
                  <line
                    x1={x}
                    y1={182}
                    x2={x}
                    y2={182 - h}
                    stroke="#0f172a"
                    strokeWidth={isCm ? 1.1 : 0.6}
                  />
                  {isCm && (
                    <text
                      x={x}
                      y={168}
                      textAnchor="middle"
                      fontSize="7.5"
                      fontWeight="bold"
                      fill="#0f172a"
                      fontFamily="monospace"
                    >
                      {Math.abs(mm / 10)}
                    </text>
                  )}
                </g>
              );
            })}
            <text x="306" y="169" fontSize="6.5" fontWeight="bold" fill="#0f172a">
              cm
            </text>
            </g>
          </svg>

          {!controlsHidden && (
            <OverlayControls
              label="រ៉ាប័រទ័រ"
              onStartForceDrag={(e) => onStartDrag('protractor', e, true)}
              onRotate={(d) => onRotate('protractor', d)}
              onReset={() => onResetTransform('protractor')}
              onHideControls={onHideControls}
              onClose={() => onClose('protractor')}
              className="absolute left-1/2 -translate-x-1/2 top-[104px]"
            />
          )}
        </div>
      )}

      {/* 4. Clear Acrylic French Curve matching photo silhouette + cm ticks */}
      {overlays.frenchcurve.open && (
        <div
          data-testid="geo-frenchcurve"
          onPointerDown={(e) => onStartDrag('frenchcurve', e)}
          onPointerMove={(e) => onMoveDrag('frenchcurve', e)}
          onPointerUp={onEndDrag}
          onPointerCancel={onEndDrag}
          style={{
            left: `${overlays.frenchcurve.x}px`,
            top: `${overlays.frenchcurve.y}px`,
            width: '320px',
            height: '195px',
            transform: `rotate(${overlays.frenchcurve.rotation}deg)`,
            transformOrigin: '160px 98px',
            zIndex: getZIndex('frenchcurve'),
            touchAction: 'none',
          }}
          className="absolute z-20 cursor-move select-none pointer-events-none"
        >
          <svg
            viewBox="0 0 320 195"
            className="w-full h-full drop-shadow-md overflow-visible pointer-events-none"
          >
            <defs>
              <linearGradient id="french-acrylic-grad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="rgba(241, 245, 249, 0.72)" />
                <stop offset="50%" stopColor="rgba(203, 213, 225, 0.56)" />
                <stop offset="100%" stopColor="rgba(226, 232, 240, 0.70)" />
              </linearGradient>
            </defs>

            {/* Clear acrylic body with true hollow cutouts via evenodd */}
            <path
              d={frenchCurveCombinedPath}
              fill="url(#french-acrylic-grad)"
              fillRule="evenodd"
              stroke={activeSnapOverlay === 'frenchcurve' ? '#2563eb' : '#475569'}
              strokeWidth="1.9"
              pointerEvents={bodyPointerEvents}
            />
            <g pointerEvents="none">
            {/* Inner bevel highlights matching molded clear acrylic edge in photo */}
            <path
              d={frenchCurvePath}
              fill="none"
              stroke="rgba(255, 255, 255, 0.8)"
              strokeWidth="0.8"
            />
            <path
              d={frenchCurveCutouts[0]}
              fill="none"
              stroke={activeSnapOverlay === 'frenchcurve' ? '#2563eb' : '#64748b'}
              strokeWidth="1.2"
            />
            <path
              d={frenchCurveCutouts[1]}
              fill="none"
              stroke={activeSnapOverlay === 'frenchcurve' ? '#2563eb' : '#64748b'}
              strokeWidth="1.2"
            />

            {/* Small numbered CM & MM ticks along outer sweeping spine */}
            {frenchCurveTicks.map((t, idx) => (
              <g key={`fct-${idx}`}>
                <line
                  x1={t.x1}
                  y1={t.y1}
                  x2={t.x2}
                  y2={t.y2}
                  stroke="#0f172a"
                  strokeWidth={t.isMajor ? 1.1 : 0.6}
                />
                {t.label && t.labelX !== undefined && t.labelY !== undefined && (
                  <text
                    x={t.labelX}
                    y={t.labelY}
                    textAnchor="middle"
                    fontSize="7"
                    fontWeight="bold"
                    fill="#0f172a"
                    fontFamily="monospace"
                  >
                    {t.label}
                  </text>
                )}
              </g>
            ))}
            </g>
          </svg>

          {!controlsHidden && (
            <OverlayControls
              label="បន្ទាត់កោង"
              onStartForceDrag={(e) => onStartDrag('frenchcurve', e, true)}
              onRotate={(d) => onRotate('frenchcurve', d)}
              onReset={() => onResetTransform('frenchcurve')}
              onHideControls={onHideControls}
              onClose={() => onClose('frenchcurve')}
              className="absolute right-1 bottom-1"
            />
          )}
        </div>
      )}

      {/* Visual Snap Point Indicator while drawing along a ruler */}
      {activeSnapPoint && (
        <div
          data-testid="ruler-snap-indicator"
          style={{
            left: `${activeSnapPoint.x - 6}px`,
            top: `${activeSnapPoint.y - 6}px`,
          }}
          className="pointer-events-none absolute z-30 w-3 h-3 rounded-full bg-blue-600 ring-4 ring-blue-400/40"
        />
      )}
    </>
  );
};
