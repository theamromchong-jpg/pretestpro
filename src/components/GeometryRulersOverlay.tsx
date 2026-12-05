import React, { useMemo } from 'react';
import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import type { GeoOverlayType, OverlayState } from '../types/exam';
import {
  OVERLAY_DIMENSIONS,
  OVERLAY_MAX_SCALE,
  OVERLAY_MIN_SCALE,
  PIXELS_PER_CM,
  buildFrenchCurveSvgPath,
  buildFrenchCurveTicks,
  type Point2D,
} from '../utils/geometrySnap';

interface GeometryRulersOverlayProps {
  overlays: Record<GeoOverlayType, OverlayState>;
  overlayOrder: GeoOverlayType[];
  activeSnapPoint: Point2D | null;
  activeSnapOverlay: GeoOverlayType | null;
  onStartDrag: (type: GeoOverlayType, e: React.PointerEvent<HTMLDivElement>) => void;
  onMoveDrag: (type: GeoOverlayType, e: React.PointerEvent<HTMLDivElement>) => void;
  onEndDrag: () => void;
  onRotate: (type: GeoOverlayType, delta: number) => void;
  onScale: (type: GeoOverlayType, delta: number) => void;
  onResetTransform: (type: GeoOverlayType) => void;
  onClose: (type: GeoOverlayType) => void;
}

interface OverlayControlsProps {
  label: string;
  state: OverlayState;
  onRotate: (delta: number) => void;
  onScale: (delta: number) => void;
  onReset: () => void;
  onClose: () => void;
  className?: string;
}

const OverlayControls: React.FC<OverlayControlsProps> = ({
  label,
  state,
  onRotate,
  onScale,
  onReset,
  onClose,
  className = '',
}) => {
  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className={`flex items-center gap-0.5 bg-white/95 dark:bg-slate-800/95 border border-slate-300 dark:border-slate-600 rounded-lg px-1 py-0.5 shadow-sm text-[10px] font-bold text-slate-700 dark:text-slate-200 ${className}`}
    >
      <button
        type="button"
        aria-label={`បង្រួម${label}`}
        title="បង្រួម (Zoom Out)"
        disabled={state.scale <= OVERLAY_MIN_SCALE}
        onClick={() => onScale(-0.15)}
        className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
      >
        <ZoomOut className="w-3 h-3" />
      </button>
      <span className="px-0.5 font-mono text-[9px] min-w-[30px] text-center">
        {Math.round(state.scale * 100)}%
      </span>
      <button
        type="button"
        aria-label={`ពង្រីក${label}`}
        title="ពង្រីក (Zoom In)"
        disabled={state.scale >= OVERLAY_MAX_SCALE}
        onClick={() => onScale(0.15)}
        className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
      >
        <ZoomIn className="w-3 h-3" />
      </button>
      <span className="h-3 w-px bg-slate-200 dark:bg-slate-600 mx-0.5" />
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
  onStartDrag,
  onMoveDrag,
  onEndDrag,
  onRotate,
  onScale,
  onResetTransform,
  onClose,
}) => {
  const getZIndex = (type: GeoOverlayType) => 20 + Math.max(0, overlayOrder.indexOf(type));
  const frenchCurvePath = useMemo(() => buildFrenchCurveSvgPath(), []);
  const frenchCurveTicks = useMemo(() => buildFrenchCurveTicks(), []);

  // Straight Ruler ticks: 0..15 cm (150 mm)
  const rulerMmTicks = useMemo(() => Array.from({ length: 151 }, (_, i) => i), []);
  // Inch ticks: 0..6 inches in 1/8 inch steps (48 steps)
  const rulerInchTicks = useMemo(() => Array.from({ length: 49 }, (_, i) => i), []);
  // Protractor 1° ticks: 0..180
  const protractorDegTicks = useMemo(() => Array.from({ length: 181 }, (_, i) => i), []);
  // Protractor bottom cm ruler: -5cm..+5cm (100 mm)
  const protractorBottomMm = useMemo(() => Array.from({ length: 101 }, (_, i) => i - 50), []);
  // Set square leg mm ticks: 0..8cm (80 mm)
  const setSquareLegMm = useMemo(() => Array.from({ length: 81 }, (_, i) => i), []);
  // Set square hypotenuse mm ticks: -5cm..+5cm
  const setSquareHypMm = useMemo(() => Array.from({ length: 101 }, (_, i) => i - 50), []);

  return (
    <>
      {/* 1. WinQ Straight Ruler 0-15 cm */}
      {overlays.ruler.open && (
        <div
          data-testid="geo-ruler"
          onPointerDown={(e) => onStartDrag('ruler', e)}
          onPointerMove={(e) => onMoveDrag('ruler', e)}
          onPointerUp={onEndDrag}
          style={{
            left: `${overlays.ruler.x}px`,
            top: `${overlays.ruler.y}px`,
            width: `${OVERLAY_DIMENSIONS.ruler.width}px`,
            height: `${OVERLAY_DIMENSIONS.ruler.height}px`,
            transform: `rotate(${overlays.ruler.rotation}deg) scale(${overlays.ruler.scale})`,
            transformOrigin: `${OVERLAY_DIMENSIONS.ruler.originX}px ${OVERLAY_DIMENSIONS.ruler.originY}px`,
            zIndex: getZIndex('ruler'),
          }}
          className={`absolute z-20 cursor-move select-none ${
            activeSnapOverlay === 'ruler' ? 'ring-2 ring-blue-500/50 rounded-md' : ''
          }`}
        >
          <svg
            viewBox="0 0 500 76"
            className="w-full h-full drop-shadow-md overflow-visible"
          >
            <rect
              x="0.5"
              y="0.5"
              width="499"
              height="75"
              rx="3"
              fill="rgba(255, 255, 255, 0.78)"
              stroke={activeSnapOverlay === 'ruler' ? '#2563eb' : '#94a3b8'}
              strokeWidth="1.2"
            />
            {/* Top CM Scale (0..15 cm, start x=25, 30px/cm) */}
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
            <text x="468" y="34" textAnchor="end" fontSize="6.5" fontWeight="bold" fill="#dc2626">
              NO. C15
            </text>

            {/* Center red guideline + WinQ emblem */}
            <line x1="12" y1="38" x2="488" y2="38" stroke="#dc2626" strokeWidth="0.9" />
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

            {/* Bottom Inch Scale (0..6 in) */}
            {rulerInchTicks.map((step) => {
              const x = 25 + step * 9.375; // 1 inch = 75px -> 6 inches = 450px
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
          </svg>

          <OverlayControls
            label="បន្ទាត់ម៉ែត្រ"
            state={overlays.ruler}
            onRotate={(d) => onRotate('ruler', d)}
            onScale={(d) => onScale('ruler', d)}
            onReset={() => onResetTransform('ruler')}
            onClose={() => onClose('ruler')}
            className="absolute left-1/2 -translate-x-1/2 top-1/2 -translate-y-1/2"
          />
        </div>
      )}

      {/* 2. Clear Blue Set Square 45°-45°-90° with cm graduations & inner protractor */}
      {overlays.setsquare.open && (
        <div
          data-testid="geo-setsquare"
          onPointerDown={(e) => onStartDrag('setsquare', e)}
          onPointerMove={(e) => onMoveDrag('setsquare', e)}
          onPointerUp={onEndDrag}
          style={{
            left: `${overlays.setsquare.x}px`,
            top: `${overlays.setsquare.y}px`,
            width: `${OVERLAY_DIMENSIONS.setsquare.width}px`,
            height: `${OVERLAY_DIMENSIONS.setsquare.height}px`,
            transform: `rotate(${overlays.setsquare.rotation}deg) scale(${overlays.setsquare.scale})`,
            transformOrigin: `${OVERLAY_DIMENSIONS.setsquare.originX}px ${OVERLAY_DIMENSIONS.setsquare.originY}px`,
            zIndex: getZIndex('setsquare'),
          }}
          className="absolute z-20 cursor-move select-none"
        >
          <svg
            viewBox="0 0 280 280"
            className="w-full h-full drop-shadow-md overflow-visible"
          >
            {/* Outer acrylic triangle + inner cutout */}
            <path
              d="M 16 264 L 264 264 L 16 16 Z M 56 224 L 56 122 L 158 224 Z"
              fill="rgba(219, 234, 254, 0.55)"
              fillRule="evenodd"
              stroke={activeSnapOverlay === 'setsquare' ? '#2563eb' : '#1d4ed8'}
              strokeWidth="1.6"
            />
            {/* Inner subtle grid lines */}
            {[1, 2, 3, 4, 5, 6, 7].map((cm) => {
              const offset = cm * PIXELS_PER_CM;
              const maxSpan = 248 - offset;
              if (maxSpan <= 10) return null;
              return (
                <g key={`sqg-${cm}`} opacity="0.28">
                  <line
                    x1={16 + offset}
                    y1={264}
                    x2={16 + offset}
                    y2={264 - maxSpan}
                    stroke="#1d4ed8"
                    strokeWidth="0.6"
                  />
                  <line
                    x1={16}
                    y1={264 - offset}
                    x2={16 + maxSpan}
                    y2={264 - offset}
                    stroke="#1d4ed8"
                    strokeWidth="0.6"
                  />
                </g>
              );
            })}

            {/* Bottom Leg CM Scale (0..8 cm) */}
            {setSquareLegMm.map((mm) => {
              const x = 16 + (mm * PIXELS_PER_CM) / 10;
              const isCm = mm % 10 === 0;
              const isHalf = mm % 5 === 0 && !isCm;
              const h = isCm ? 10 : isHalf ? 7 : 4.5;
              return (
                <g key={`sqb-${mm}`}>
                  <line
                    x1={x}
                    y1={264}
                    x2={x}
                    y2={264 - h}
                    stroke="#1e40af"
                    strokeWidth={isCm ? 1.1 : 0.65}
                  />
                  {isCm && (
                    <text
                      x={x}
                      y={251}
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

            {/* Left Leg CM Scale (0..8 cm) */}
            {setSquareLegMm.map((mm) => {
              const y = 264 - (mm * PIXELS_PER_CM) / 10;
              const isCm = mm % 10 === 0;
              const isHalf = mm % 5 === 0 && !isCm;
              const w = isCm ? 10 : isHalf ? 7 : 4.5;
              return (
                <g key={`sql-${mm}`}>
                  <line
                    x1={16}
                    y1={y}
                    x2={16 + w}
                    y2={y}
                    stroke="#1e40af"
                    strokeWidth={isCm ? 1.1 : 0.65}
                  />
                  {isCm && mm > 0 && (
                    <text
                      x={30}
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

            {/* Hypotenuse Centered CM Scale (-5..0..+5 cm) along (264,264)->(16,16) */}
            {setSquareHypMm.map((mm) => {
              const dist = (mm * PIXELS_PER_CM) / 10;
              const cx = 140;
              const cy = 140;
              const invSqrt2 = Math.SQRT1_2;
              // Tangent along hypotenuse (up-left), inward normal (down-left)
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

            {/* Right-angle marker & label */}
            <rect
              x="16"
              y="246"
              width="18"
              height="18"
              fill="none"
              stroke="#2563eb"
              strokeWidth="1"
            />
            <text x="64" y="216" fontSize="8" fontWeight="bold" fill="#1d4ed8">
              90° / 45° CM
            </text>
          </svg>

          <OverlayControls
            label="បន្ទាត់កែង"
            state={overlays.setsquare}
            onRotate={(d) => onRotate('setsquare', d)}
            onScale={(d) => onScale('setsquare', d)}
            onReset={() => onResetTransform('setsquare')}
            onClose={() => onClose('setsquare')}
            className="absolute left-12 top-36"
          />
        </div>
      )}

      {/* 3. WinQ 180° Protractor with Degree Scales + Bottom CM Ruler */}
      {overlays.protractor.open && (
        <div
          data-testid="geo-protractor"
          onPointerDown={(e) => onStartDrag('protractor', e)}
          onPointerMove={(e) => onMoveDrag('protractor', e)}
          onPointerUp={onEndDrag}
          style={{
            left: `${overlays.protractor.x}px`,
            top: `${overlays.protractor.y}px`,
            width: `${OVERLAY_DIMENSIONS.protractor.width}px`,
            height: `${OVERLAY_DIMENSIONS.protractor.height}px`,
            transform: `rotate(${overlays.protractor.rotation}deg) scale(${overlays.protractor.scale})`,
            transformOrigin: `${OVERLAY_DIMENSIONS.protractor.originX}px ${OVERLAY_DIMENSIONS.protractor.originY}px`,
            zIndex: getZIndex('protractor'),
          }}
          className="absolute z-20 cursor-move select-none"
        >
          <svg
            viewBox="0 0 340 185"
            className="w-full h-full drop-shadow-md overflow-visible"
          >
            {/* Outer Protractor Acrylic Body */}
            <path
              d="M 20 160 A 150 150 0 0 1 320 160 L 324 182 L 16 182 Z"
              fill="rgba(255, 255, 255, 0.78)"
              stroke={activeSnapOverlay === 'protractor' ? '#2563eb' : '#64748b'}
              strokeWidth="1.4"
            />
            {/* Inner Semi-Circle Cutout & Arcs (strictly upper half y <= 160) */}
            <path
              d="M 135 160 A 35 35 0 0 1 205 160 Z"
              fill="rgba(241, 245, 249, 0.45)"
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

            {/* 0..180 Degree Ticks & Radial Lines */}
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
                      {/* Outer Red Scale 0..180 */}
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
                      {/* Inner Black Scale 180..0 */}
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

            {/* WinQ Protractor Logo */}
            <ellipse cx="170" cy="76" rx="22" ry="7.5" fill="#fff" stroke="#dc2626" strokeWidth="1" />
            <text x="170" y="79" textAnchor="middle" fontSize="8.5" fontWeight="bold" fill="#dc2626">
              WinQ
            </text>
            <text x="170" y="91" textAnchor="middle" fontSize="6.5" fontWeight="bold" fill="#dc2626" letterSpacing="1">
              PROTRACTOR
            </text>

            {/* Baseline & Bottom CM Ruler (-5..0..+5 cm along y=182) */}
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
          </svg>

          <OverlayControls
            label="រ៉ាប័រទ័រ"
            state={overlays.protractor}
            onRotate={(d) => onRotate('protractor', d)}
            onScale={(d) => onScale('protractor', d)}
            onReset={() => onResetTransform('protractor')}
            onClose={() => onClose('protractor')}
            className="absolute left-1/2 -translate-x-1/2 top-[104px]"
          />
        </div>
      )}

      {/* 4. French Curve / Parabola Ruler with numbered cm graduations */}
      {overlays.frenchcurve.open && (
        <div
          data-testid="geo-frenchcurve"
          onPointerDown={(e) => onStartDrag('frenchcurve', e)}
          onPointerMove={(e) => onMoveDrag('frenchcurve', e)}
          onPointerUp={onEndDrag}
          style={{
            left: `${overlays.frenchcurve.x}px`,
            top: `${overlays.frenchcurve.y}px`,
            width: `${OVERLAY_DIMENSIONS.frenchcurve.width}px`,
            height: `${OVERLAY_DIMENSIONS.frenchcurve.height}px`,
            transform: `rotate(${overlays.frenchcurve.rotation}deg) scale(${overlays.frenchcurve.scale})`,
            transformOrigin: `${OVERLAY_DIMENSIONS.frenchcurve.originX}px ${OVERLAY_DIMENSIONS.frenchcurve.originY}px`,
            zIndex: getZIndex('frenchcurve'),
          }}
          className="absolute z-20 cursor-move select-none"
        >
          <svg
            viewBox="0 0 300 190"
            className="w-full h-full drop-shadow-md overflow-visible"
          >
            {/* Main French Curve Contour */}
            <path
              d={frenchCurvePath}
              fill="rgba(59, 130, 246, 0.22)"
              stroke={activeSnapOverlay === 'frenchcurve' ? '#1d4ed8' : '#2563eb'}
              strokeWidth="1.8"
            />
            {/* Inner teardrop/comma cutouts inspired by classic French curve templates */}
            <path
              d="M 60 112 C 62 72, 108 58, 126 78 C 134 88, 114 114, 104 128 C 94 142, 58 144, 60 112 Z"
              fill="rgba(255, 255, 255, 0.52)"
              stroke="#2563eb"
              strokeWidth="1.1"
            />
            <path
              d="M 218 42 C 234 42, 248 52, 246 64 C 244 74, 228 68, 220 58 C 214 50, 210 42, 218 42 Z"
              fill="rgba(255, 255, 255, 0.52)"
              stroke="#2563eb"
              strokeWidth="1.1"
            />

            {/* Small numbered CM & MM ticks along outer curve */}
            {frenchCurveTicks.map((t, idx) => (
              <g key={`fct-${idx}`}>
                <line
                  x1={t.x1}
                  y1={t.y1}
                  x2={t.x2}
                  y2={t.y2}
                  stroke="#1e3a8a"
                  strokeWidth={t.isMajor ? 1.1 : 0.6}
                />
                {t.label && t.labelX !== undefined && t.labelY !== undefined && (
                  <text
                    x={t.labelX}
                    y={t.labelY}
                    textAnchor="middle"
                    fontSize="7"
                    fontWeight="bold"
                    fill="#1e3a8a"
                    fontFamily="monospace"
                  >
                    {t.label}
                  </text>
                )}
              </g>
            ))}

            <text
              x="92"
              y="108"
              textAnchor="middle"
              fontSize="7.5"
              fontWeight="bold"
              fill="#1e40af"
            >
              បន្ទាត់កោង (cm)
            </text>
          </svg>

          <OverlayControls
            label="បន្ទាត់កោង"
            state={overlays.frenchcurve}
            onRotate={(d) => onRotate('frenchcurve', d)}
            onScale={(d) => onScale('frenchcurve', d)}
            onReset={() => onResetTransform('frenchcurve')}
            onClose={() => onClose('frenchcurve')}
            className="absolute left-6 bottom-2"
          />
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
