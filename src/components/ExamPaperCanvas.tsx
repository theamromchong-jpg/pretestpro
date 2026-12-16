import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import type { PaperBackgroundConfig, PaperStyle } from '../types/exam';
import {
  computeQuadraticMidpoint,
  computeSafeBackingScale,
  computeStrokeWidth,
  drawArrowGeometryOnCtx,
} from '../utils/inkEngine';
import {
  isPaperBackgroundDark,
  resolvePaperBackgroundCss,
} from '../utils/paperBackgrounds';

export type ExamPaperTool =
  | 'pen'
  | 'pencil'
  | 'highlighter'
  | 'line'
  | 'arrow'
  | 'rect'
  | 'eraser';

export interface ExamPaperCanvasHandle {
  undo: () => void;
  clear: () => void;
  exportDataUrl: () => string;
  canUndo: () => boolean;
}

interface ExamPaperCanvasProps {
  pageKey: string;
  paperStyle: PaperStyle;
  paperBackground?: PaperBackgroundConfig;
  initialDataUrl?: string;
  tool: ExamPaperTool;
  color: string;
  lineWidth: number;
  palmRejection: boolean;
  zoom?: number;
  className?: string;
  testId?: string;
  onChangeDataUrl: (dataUrl: string) => void;
  onUndoCountChange?: (count: number) => void;
}

const MAX_UNDO_STEPS = 25;

export const ExamPaperCanvas = forwardRef<ExamPaperCanvasHandle, ExamPaperCanvasProps>(
  (
    {
      pageKey,
      paperStyle,
      paperBackground,
      initialDataUrl,
      tool,
      color,
      lineWidth,
      palmRejection,
      zoom = 1,
      className = 'w-full h-[320px] sm:h-[380px]',
      testId,
      onChangeDataUrl,
      onUndoCountChange,
    },
    ref
  ) => {
    const surfaceRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

    const backingScaleRef = useRef<number>(2);
    const logicalSizeRef = useRef<{ w: number; h: number }>({ w: 680, h: 360 });
    const undoStackRef = useRef<string[]>([]);
    const currentDataUrlRef = useRef<string>(initialDataUrl || '');
    const hasInkRef = useRef<boolean>(Boolean(initialDataUrl));

    const activePointerIdRef = useRef<number | null>(null);
    const drawingRef = useRef<boolean>(false);
    const startPtRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
    const lastPtRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
    const lastMidRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
    const movedRef = useRef<boolean>(false);

    const onChangeDataUrlRef = useRef(onChangeDataUrl);
    onChangeDataUrlRef.current = onChangeDataUrl;
    const onUndoCountChangeRef = useRef(onUndoCountChange);
    onUndoCountChangeRef.current = onUndoCountChange;

    const latestConfigRef = useRef({
      tool,
      color,
      lineWidth,
      palmRejection,
      zoom,
    });
    latestConfigRef.current = { tool, color, lineWidth, palmRejection, zoom };

    const bgCss = resolvePaperBackgroundCss(paperBackground);
    const isDarkBg = isPaperBackgroundDark(paperBackground);

    const notifyUndoCount = useCallback(() => {
      onUndoCountChangeRef.current?.(undoStackRef.current.length);
    }, []);

    const drawDataUrlToCanvas = useCallback((dataUrl: string) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const { w, h } = logicalSizeRef.current;
      const scale = backingScaleRef.current;
      ctx.save();
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (!dataUrl) {
        ctx.restore();
        hasInkRef.current = false;
        return;
      }
      const img = new Image();
      img.onload = () => {
        const curCanvas = canvasRef.current;
        if (!curCanvas) return;
        const curCtx = curCanvas.getContext('2d');
        if (!curCtx) return;
        const curScale = backingScaleRef.current;
        const { w: cw, h: ch } = logicalSizeRef.current;
        curCtx.save();
        curCtx.setTransform(curScale, 0, 0, curScale, 0, 0);
        curCtx.clearRect(0, 0, cw, ch);
        curCtx.drawImage(img, 0, 0, cw, ch);
        curCtx.restore();
        hasInkRef.current = true;
      };
      img.src = dataUrl;
      ctx.restore();
    }, []);

    const syncCanvasBackingSize = useCallback(() => {
      const surface = surfaceRef.current;
      const canvas = canvasRef.current;
      const preview = previewCanvasRef.current;
      if (!surface || !canvas || !preview) return;

      const rect = surface.getBoundingClientRect();
      const logicalW = Math.max(260, Math.round(rect.width / Math.max(0.4, zoom)));
      const logicalH = Math.max(220, Math.round(rect.height / Math.max(0.4, zoom)));
      const nextScale = computeSafeBackingScale(
        logicalW,
        logicalH,
        typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
        4096,
        zoom
      );
      const targetPixelW = Math.max(1, Math.round(logicalW * nextScale));
      const targetPixelH = Math.max(1, Math.round(logicalH * nextScale));

      if (
        canvas.width === targetPixelW &&
        canvas.height === targetPixelH &&
        logicalSizeRef.current.w === logicalW &&
        logicalSizeRef.current.h === logicalH
      ) {
        return;
      }

      const prevSnapshot = hasInkRef.current
        ? currentDataUrlRef.current || canvas.toDataURL('image/png')
        : '';

      logicalSizeRef.current = { w: logicalW, h: logicalH };
      backingScaleRef.current = nextScale;

      canvas.width = targetPixelW;
      canvas.height = targetPixelH;
      preview.width = targetPixelW;
      preview.height = targetPixelH;

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(nextScale, 0, 0, nextScale, 0, 0);
      }
      const pCtx = preview.getContext('2d');
      if (pCtx) {
        pCtx.setTransform(nextScale, 0, 0, nextScale, 0, 0);
      }

      if (prevSnapshot) {
        drawDataUrlToCanvas(prevSnapshot);
      }
    }, [drawDataUrlToCanvas, zoom]);

    useEffect(() => {
      syncCanvasBackingSize();
      const surface = surfaceRef.current;
      if (!surface || typeof ResizeObserver === 'undefined') return;
      const ro = new ResizeObserver(() => {
        syncCanvasBackingSize();
      });
      ro.observe(surface);
      return () => ro.disconnect();
    }, [syncCanvasBackingSize]);

    useEffect(() => {
      undoStackRef.current = [];
      currentDataUrlRef.current = initialDataUrl || '';
      hasInkRef.current = Boolean(initialDataUrl);
      notifyUndoCount();
      drawDataUrlToCanvas(initialDataUrl || '');
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pageKey]);

    useEffect(() => {
      const normalized = initialDataUrl || '';
      if (normalized !== currentDataUrlRef.current && !drawingRef.current) {
        currentDataUrlRef.current = normalized;
        hasInkRef.current = Boolean(normalized);
        drawDataUrlToCanvas(normalized);
      }
    }, [initialDataUrl, drawDataUrlToCanvas]);

    const commitCurrentSurface = useCallback(() => {
      const canvas = canvasRef.current;
      if (!canvas) return '';
      const out = hasInkRef.current ? canvas.toDataURL('image/png') : '';
      currentDataUrlRef.current = out;
      onChangeDataUrlRef.current(out);
      return out;
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        undo: () => {
          if (undoStackRef.current.length === 0) return;
          const prevUrl = undoStackRef.current.pop() || '';
          notifyUndoCount();
          currentDataUrlRef.current = prevUrl;
          hasInkRef.current = Boolean(prevUrl);
          drawDataUrlToCanvas(prevUrl);
          onChangeDataUrlRef.current(prevUrl);
        },
        clear: () => {
          if (hasInkRef.current) {
            undoStackRef.current.push(currentDataUrlRef.current || '');
            if (undoStackRef.current.length > MAX_UNDO_STEPS) {
              undoStackRef.current.shift();
            }
            notifyUndoCount();
          }
          const canvas = canvasRef.current;
          if (canvas) {
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.save();
              ctx.setTransform(1, 0, 0, 1, 0, 0);
              ctx.clearRect(0, 0, canvas.width, canvas.height);
              ctx.restore();
            }
          }
          currentDataUrlRef.current = '';
          hasInkRef.current = false;
          onChangeDataUrlRef.current('');
        },
        exportDataUrl: () => {
          if (!hasInkRef.current || !canvasRef.current) return '';
          return canvasRef.current.toDataURL('image/png');
        },
        canUndo: () => undoStackRef.current.length > 0,
      }),
      [drawDataUrlToCanvas, notifyUndoCount]
    );

    const getLocalPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return { x: 0, y: 0 };
      const rect = canvas.getBoundingClientRect();
      const { w, h } = logicalSizeRef.current;
      const sx = rect.width > 0 ? w / rect.width : 1;
      const sy = rect.height > 0 ? h / rect.height : 1;
      return {
        x: (e.clientX - rect.left) * sx,
        y: (e.clientY - rect.top) * sy,
      };
    };

    const drawShapeOnCtx = (
      ctx: CanvasRenderingContext2D,
      shapeTool: 'line' | 'arrow' | 'rect',
      from: { x: number; y: number },
      to: { x: number; y: number },
      strokeColor: string,
      width: number
    ) => {
      ctx.save();
      ctx.setTransform(backingScaleRef.current, 0, 0, backingScaleRef.current, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.setLineDash([]);

      if (shapeTool === 'line') {
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
      } else if (shapeTool === 'arrow') {
        drawArrowGeometryOnCtx(ctx, from.x, from.y, to.x, to.y, width);
      } else if (shapeTool === 'rect') {
        ctx.strokeRect(
          Math.min(from.x, to.x),
          Math.min(from.y, to.y),
          Math.abs(to.x - from.x),
          Math.abs(to.y - from.y)
        );
      }
      ctx.restore();
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const cfg = latestConfigRef.current;
      if (cfg.palmRejection && e.pointerType === 'touch') return;

      const canvas = canvasRef.current;
      if (!canvas) return;

      e.preventDefault();
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure on synthetic events
      }

      undoStackRef.current.push(currentDataUrlRef.current || '');
      if (undoStackRef.current.length > MAX_UNDO_STEPS) {
        undoStackRef.current.shift();
      }
      notifyUndoCount();

      activePointerIdRef.current = e.pointerId;
      drawingRef.current = true;
      movedRef.current = false;
      const pt = getLocalPoint(e);
      startPtRef.current = pt;
      lastPtRef.current = pt;
      lastMidRef.current = pt;

      if (cfg.tool === 'pen' || cfg.tool === 'pencil' || cfg.tool === 'highlighter' || cfg.tool === 'eraser') {
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const strokeW = computeStrokeWidth(cfg.tool, cfg.lineWidth, e.pointerType, e.pressure || 0.5);
        ctx.save();
        ctx.setTransform(backingScaleRef.current, 0, 0, backingScaleRef.current, 0, 0);
        if (cfg.tool === 'eraser') {
          ctx.globalCompositeOperation = 'destination-out';
          ctx.globalAlpha = 1;
          ctx.fillStyle = '#000000';
        } else {
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha =
            cfg.tool === 'highlighter' ? 0.32 : cfg.tool === 'pencil' ? 0.78 : 1;
          ctx.fillStyle = cfg.color;
        }
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(0.6, strokeW * 0.5), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        hasInkRef.current = true;
      }
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!drawingRef.current || activePointerIdRef.current !== e.pointerId) return;
      const cfg = latestConfigRef.current;
      if (cfg.palmRejection && e.pointerType === 'touch') return;

      const canvas = canvasRef.current;
      const preview = previewCanvasRef.current;
      if (!canvas || !preview) return;
      e.preventDefault();

      const pt = getLocalPoint(e);
      const dx = pt.x - lastPtRef.current.x;
      const dy = pt.y - lastPtRef.current.y;
      if (dx * dx + dy * dy < 0.25) return;
      movedRef.current = true;

      if (cfg.tool === 'line' || cfg.tool === 'arrow' || cfg.tool === 'rect') {
        const pCtx = preview.getContext('2d');
        if (!pCtx) return;
        pCtx.save();
        pCtx.setTransform(1, 0, 0, 1, 0, 0);
        pCtx.clearRect(0, 0, preview.width, preview.height);
        pCtx.restore();
        drawShapeOnCtx(pCtx, cfg.tool, startPtRef.current, pt, cfg.color, cfg.lineWidth);
        lastPtRef.current = pt;
        return;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const mid = computeQuadraticMidpoint(lastPtRef.current, pt);
      const strokeW = computeStrokeWidth(cfg.tool, cfg.lineWidth, e.pointerType, e.pressure || 0.5);

      ctx.save();
      ctx.setTransform(backingScaleRef.current, 0, 0, backingScaleRef.current, 0, 0);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = strokeW;
      if (cfg.tool === 'eraser') {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#000000';
      } else {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha =
          cfg.tool === 'highlighter' ? 0.32 : cfg.tool === 'pencil' ? 0.78 : 1;
        ctx.strokeStyle = cfg.color;
      }
      ctx.beginPath();
      ctx.moveTo(lastMidRef.current.x, lastMidRef.current.y);
      ctx.quadraticCurveTo(lastPtRef.current.x, lastPtRef.current.y, mid.x, mid.y);
      ctx.stroke();
      ctx.restore();

      lastPtRef.current = pt;
      lastMidRef.current = mid;
      hasInkRef.current = true;
    };

    const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!drawingRef.current || activePointerIdRef.current !== e.pointerId) return;
      const cfg = latestConfigRef.current;
      const canvas = canvasRef.current;
      const preview = previewCanvasRef.current;

      if (preview) {
        const pCtx = preview.getContext('2d');
        if (pCtx) {
          pCtx.save();
          pCtx.setTransform(1, 0, 0, 1, 0, 0);
          pCtx.clearRect(0, 0, preview.width, preview.height);
          pCtx.restore();
        }
      }

      if (canvas && movedRef.current && (cfg.tool === 'line' || cfg.tool === 'arrow' || cfg.tool === 'rect')) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          drawShapeOnCtx(
            ctx,
            cfg.tool,
            startPtRef.current,
            lastPtRef.current,
            cfg.color,
            cfg.lineWidth
          );
          hasInkRef.current = true;
        }
      } else if (canvas && movedRef.current && (cfg.tool === 'pen' || cfg.tool === 'pencil' || cfg.tool === 'highlighter' || cfg.tool === 'eraser')) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const strokeW = computeStrokeWidth(
            cfg.tool,
            cfg.lineWidth,
            e.pointerType,
            e.pressure || 0.5
          );
          ctx.save();
          ctx.setTransform(backingScaleRef.current, 0, 0, backingScaleRef.current, 0, 0);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.lineWidth = strokeW;
          if (cfg.tool === 'eraser') {
            ctx.globalCompositeOperation = 'destination-out';
            ctx.globalAlpha = 1;
            ctx.strokeStyle = '#000000';
          } else {
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha =
              cfg.tool === 'highlighter' ? 0.32 : cfg.tool === 'pencil' ? 0.78 : 1;
            ctx.strokeStyle = cfg.color;
          }
          ctx.beginPath();
          ctx.moveTo(lastMidRef.current.x, lastMidRef.current.y);
          ctx.lineTo(lastPtRef.current.x, lastPtRef.current.y);
          ctx.stroke();
          ctx.restore();
        }
      }

      drawingRef.current = false;
      activePointerIdRef.current = null;
      try {
        canvas?.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore release errors
      }
      commitCurrentSurface();
    };

    return (
      <div
        ref={surfaceRef}
        data-testid={testId}
        style={bgCss ? { backgroundImage: bgCss } : undefined}
        className={`relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 select-none ${
          bgCss ? '' : 'bg-white'
        } ${isDarkBg ? 'paper-bg-dark' : ''} ${className}`}
      >
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-0 ${paperStyle} ${
            bgCss ? 'paper-pattern-transparent' : ''
          }`}
        />
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          className={`relative z-10 w-full h-full touch-none cursor-crosshair block ${
            isDarkBg ? 'mix-blend-normal' : 'mix-blend-multiply'
          }`}
        />
        <canvas
          ref={previewCanvasRef}
          className="pointer-events-none absolute inset-0 z-20 w-full h-full block"
        />
      </div>
    );
  }
);

ExamPaperCanvas.displayName = 'ExamPaperCanvas';
