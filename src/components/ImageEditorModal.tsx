import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crop,
  Eye,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Square,
  X,
} from 'lucide-react';
import type { ImageBorderStyle, ImageCropRect, PaperImageElement } from '../types/exam';
import {
  DEFAULT_IMAGE_CROP,
  IMAGE_BORDER_COLOR_PRESETS,
  MIN_IMAGE_CROP_SIZE,
  clampImageBorderRadius,
  clampImageBorderWidth,
  clampImageRotation,
  computeCroppedImageDimensions,
  getCroppedImageInnerCssStyle,
  normalizeImageCrop,
  resolveEffectiveImageRadius,
  rotateImageAngle,
  sanitizeImageBorderStyle,
} from '../utils/paperElements';

type CropAspectMode = 'free' | 'original' | '1:1' | '4:3' | '16:9';
type CropHandleType =
  | 'move'
  | 'nw'
  | 'ne'
  | 'sw'
  | 'se'
  | 'n'
  | 's'
  | 'w'
  | 'e';

interface ImageEditorModalProps {
  open: boolean;
  element: PaperImageElement | null;
  onClose: () => void;
  onApply: (updated: PaperImageElement) => void;
}

function resolveTargetRatio(
  mode: CropAspectMode,
  natW: number,
  natH: number
): number | null {
  switch (mode) {
    case 'original':
      return natW / Math.max(1, natH);
    case '1:1':
      return 1;
    case '4:3':
      return 4 / 3;
    case '16:9':
      return 16 / 9;
    case 'free':
    default:
      return null;
  }
}

export const ImageEditorModal: React.FC<ImageEditorModalProps> = ({
  open,
  element,
  onClose,
  onApply,
}) => {
  const [crop, setCrop] = useState<ImageCropRect>({ ...DEFAULT_IMAGE_CROP });
  const [aspectMode, setAspectMode] = useState<CropAspectMode>('free');
  const [rotation, setRotation] = useState<number>(0);
  const [borderRadius, setBorderRadius] = useState<number>(8);
  const [borderWidth, setBorderWidth] = useState<number>(0);
  const [borderColor, setBorderColor] = useState<string>('#0f172a');
  const [borderStyle, setBorderStyle] = useState<ImageBorderStyle>('solid');
  const [stageView, setStageView] = useState<'crop' | 'preview'>('crop');

  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({
    w: 800,
    h: 600,
  });
  const [viewportBox, setViewportBox] = useState<{ w: number; h: number }>({
    w: 440,
    h: 340,
  });

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    handle: CropHandleType;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    origCrop: ImageCropRect;
    stageW: number;
    stageH: number;
  } | null>(null);

  // Sync draft state when modal opens for a target image element
  useEffect(() => {
    if (!open || !element) return;
    setCrop(normalizeImageCrop(element.crop));
    setAspectMode('free');
    setRotation(clampImageRotation(element.rotation));
    setBorderRadius(clampImageBorderRadius(element.borderRadius));
    setBorderWidth(clampImageBorderWidth(element.borderWidth));
    setBorderColor(element.borderColor || '#0f172a');
    setBorderStyle(sanitizeImageBorderStyle(element.borderStyle));
    setStageView('crop');

    if (
      element.naturalWidth &&
      element.naturalHeight &&
      element.naturalWidth > 0 &&
      element.naturalHeight > 0
    ) {
      setNaturalSize({ w: element.naturalWidth, h: element.naturalHeight });
    } else {
      const prevCrop = normalizeImageCrop(element.crop);
      const estRatio =
        (element.aspectRatio || element.width / Math.max(1, element.height)) *
        (prevCrop.height / prevCrop.width);
      setNaturalSize({
        w: 1000,
        h: Math.max(100, Math.round(1000 / Math.max(0.1, estRatio))),
      });
    }
  }, [open, element]);

  // Measure available viewport for crisp, zero-letterbox crop stage sizing
  useEffect(() => {
    if (!open) return;
    const node = viewportRef.current;
    if (!node) return;
    const updateSize = () => {
      const rect = node.getBoundingClientRect();
      if (rect.width > 80 && rect.height > 80) {
        setViewportBox({ w: rect.width, h: rect.height });
      }
    };
    updateSize();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateSize);
      ro.observe(node);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, [open]);

  // Close cleanly on Escape key
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  const stageDims = useMemo(() => {
    const availW = Math.max(180, viewportBox.w - 28);
    const availH = Math.max(160, viewportBox.h - 28);
    const scale = Math.min(availW / naturalSize.w, availH / naturalSize.h);
    return {
      width: Math.max(140, Math.round(naturalSize.w * scale)),
      height: Math.max(110, Math.round(naturalSize.h * scale)),
    };
  }, [viewportBox, naturalSize]);

  const previewMetrics = useMemo(() => {
    if (!element) {
      return {
        width: 240,
        height: 180,
        aspectRatio: 4 / 3,
        crop: DEFAULT_IMAGE_CROP,
      };
    }
    return computeCroppedImageDimensions({
      el: element,
      nextCrop: crop,
      naturalWidth: naturalSize.w,
      naturalHeight: naturalSize.h,
    });
  }, [element, crop, naturalSize]);

  if (!open || !element) return null;

  const handleSelectAspectMode = (mode: CropAspectMode) => {
    setAspectMode(mode);
    const targetRatio = resolveTargetRatio(mode, naturalSize.w, naturalSize.h);
    if (!targetRatio) return;

    const imgRatio = naturalSize.w / Math.max(1, naturalSize.h);
    const normRatio = targetRatio / imgRatio;

    const cx = crop.x + crop.width / 2;
    const cy = crop.y + crop.height / 2;

    let nextW = crop.width;
    let nextH = nextW / normRatio;
    if (nextH > 1) {
      nextH = 1;
      nextW = nextH * normRatio;
    }
    if (nextW > 1) {
      nextW = 1;
      nextH = nextW / normRatio;
    }
    nextW = Math.max(MIN_IMAGE_CROP_SIZE, Math.min(1, nextW));
    nextH = Math.max(MIN_IMAGE_CROP_SIZE, Math.min(1, nextH));

    const nextX = Math.max(0, Math.min(1 - nextW, cx - nextW / 2));
    const nextY = Math.max(0, Math.min(1 - nextH, cy - nextH / 2));
    setCrop(
      normalizeImageCrop({
        x: nextX,
        y: nextY,
        width: nextW,
        height: nextH,
      })
    );
  };

  const startCropDrag = (
    handle: CropHandleType,
    e: React.PointerEvent<HTMLElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = stageRef.current?.getBoundingClientRect();
    const sw = rect && rect.width > 20 ? rect.width : stageDims.width;
    const sh = rect && rect.height > 20 ? rect.height : stageDims.height;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      handle,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origCrop: { ...crop },
      stageW: sw,
      stageH: sh,
    };
  };

  const moveCropDrag = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const dx = (e.clientX - drag.startClientX) / Math.max(1, drag.stageW);
    const dy = (e.clientY - drag.startClientY) / Math.max(1, drag.stageH);
    const o = drag.origCrop;

    if (drag.handle === 'move') {
      const nx = Math.max(0, Math.min(1 - o.width, o.x + dx));
      const ny = Math.max(0, Math.min(1 - o.height, o.y + dy));
      setCrop(
        normalizeImageCrop({
          x: nx,
          y: ny,
          width: o.width,
          height: o.height,
        })
      );
      return;
    }

    let left = o.x;
    let top = o.y;
    let right = o.x + o.width;
    let bottom = o.y + o.height;

    if (drag.handle.includes('w')) {
      left = Math.max(0, Math.min(right - MIN_IMAGE_CROP_SIZE, o.x + dx));
    }
    if (drag.handle.includes('e')) {
      right = Math.min(1, Math.max(left + MIN_IMAGE_CROP_SIZE, o.x + o.width + dx));
    }
    if (drag.handle.includes('n')) {
      top = Math.max(0, Math.min(bottom - MIN_IMAGE_CROP_SIZE, o.y + dy));
    }
    if (drag.handle.includes('s')) {
      bottom = Math.min(1, Math.max(top + MIN_IMAGE_CROP_SIZE, o.y + o.height + dy));
    }

    const targetRatio = resolveTargetRatio(
      aspectMode,
      naturalSize.w,
      naturalSize.h
    );
    if (targetRatio && (drag.handle === 'nw' || drag.handle === 'ne' || drag.handle === 'sw' || drag.handle === 'se')) {
      const imgRatio = naturalSize.w / Math.max(1, naturalSize.h);
      const normRatio = targetRatio / imgRatio;
      let w = right - left;
      let h = w / normRatio;

      if (drag.handle.includes('n')) {
        top = bottom - h;
        if (top < 0) {
          top = 0;
          h = bottom;
          w = h * normRatio;
          if (drag.handle.includes('w')) left = right - w;
          else right = left + w;
        }
      } else {
        bottom = top + h;
        if (bottom > 1) {
          bottom = 1;
          h = 1 - top;
          w = h * normRatio;
          if (drag.handle.includes('w')) left = right - w;
          else right = left + w;
        }
      }

      if (left < 0) {
        left = 0;
        w = right;
        h = w / normRatio;
        if (drag.handle.includes('n')) top = bottom - h;
        else bottom = top + h;
      } else if (right > 1) {
        right = 1;
        w = 1 - left;
        h = w / normRatio;
        if (drag.handle.includes('n')) top = bottom - h;
        else bottom = top + h;
      }
    }

    setCrop(
      normalizeImageCrop({
        x: left,
        y: top,
        width: Math.max(MIN_IMAGE_CROP_SIZE, right - left),
        height: Math.max(MIN_IMAGE_CROP_SIZE, bottom - top),
      })
    );
  };

  const endCropDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore capture release errors
      }
    }
  };

  const handleResetAll = () => {
    setCrop({ ...DEFAULT_IMAGE_CROP });
    setAspectMode('free');
    setRotation(0);
    setBorderRadius(8);
    setBorderWidth(0);
    setBorderColor('#0f172a');
    setBorderStyle('solid');
  };

  const handleApply = () => {
    const dims = computeCroppedImageDimensions({
      el: element,
      nextCrop: crop,
      naturalWidth: naturalSize.w,
      naturalHeight: naturalSize.h,
    });
    onApply({
      ...element,
      width: dims.width,
      height: dims.height,
      aspectRatio: dims.aspectRatio,
      naturalWidth: naturalSize.w,
      naturalHeight: naturalSize.h,
      crop: dims.crop,
      rotation: clampImageRotation(rotation),
      borderRadius: clampImageBorderRadius(borderRadius),
      borderWidth: clampImageBorderWidth(borderWidth),
      borderColor,
      borderStyle: sanitizeImageBorderStyle(borderStyle),
    });
    onClose();
  };

  const renderStyledPreviewBox = (maxBoxW: number, maxBoxH: number) => {
    const scale = Math.min(
      maxBoxW / Math.max(1, previewMetrics.width),
      maxBoxH / Math.max(1, previewMetrics.height)
    );
    const pw = Math.max(36, Math.round(previewMetrics.width * scale));
    const ph = Math.max(28, Math.round(previewMetrics.height * scale));
    const effRadius = Math.round(
      resolveEffectiveImageRadius({
        width: previewMetrics.width,
        height: previewMetrics.height,
        borderRadius,
      }) * scale
    );
    const scaledBw =
      borderWidth > 0 ? Math.max(1, Math.round(borderWidth * scale)) : 0;

    return (
      <div
        style={{
          width: `${pw}px`,
          height: `${ph}px`,
          transform: rotation ? `rotate(${rotation}deg)` : undefined,
        }}
        className="relative shrink-0 transition-transform duration-150"
      >
        <div
          style={{
            borderRadius: `${effRadius}px`,
            borderWidth: scaledBw > 0 ? `${scaledBw}px` : 0,
            borderStyle: scaledBw > 0 ? borderStyle : 'none',
            borderColor: scaledBw > 0 ? borderColor : 'transparent',
          }}
          className="relative w-full h-full overflow-hidden box-border bg-white shadow-md"
        >
          <img
            src={element.src}
            alt="មើលលទ្ធផលរូបភាព"
            draggable={false}
            style={getCroppedImageInnerCssStyle(crop)}
          />
        </div>
      </div>
    );
  };

  const cropLeftPct = crop.x * 100;
  const cropTopPct = crop.y * 100;
  const cropWidthPct = crop.width * 100;
  const cropHeightPct = crop.height * 100;

  return (
    <div
      data-testid="image-editor-modal"
      className="fixed inset-0 z-[90] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[94dvh] flex flex-col bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-3.5 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold truncate">
                កាត់តម្រឹម បង្វិល គែមជ្រុង & ស៊ុមរូបភាព
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                អូសគែម ឬជ្រុងដើម្បីកាត់ផ្នែកដែលមិនចង់បាន និងកំណត់រចនាប័ទ្មស៊ុម
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleResetAll}
              className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold flex items-center gap-1 transition whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">កំណត់ដើម</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="បិទផ្ទាំងកែរូបភាព"
              className="min-h-[38px] min-w-[38px] p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 flex items-center justify-center transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Workspace: Stage + Controls */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
          {/* Interactive Crop / Live Preview Stage */}
          <div className="flex-1 min-h-[250px] sm:min-h-[320px] flex flex-col bg-slate-100 dark:bg-slate-950/70">
            <div className="px-3 py-2 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setStageView('crop')}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap ${
                    stageView === 'crop'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Crop className="w-3.5 h-3.5" />
                  <span>កាត់តម្រឹម</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStageView('preview')}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap ${
                    stageView === 'preview'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>មើលលទ្ធផលជាក់ស្តែង</span>
                </button>
              </div>

              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                {Math.round(cropWidthPct)}% × {Math.round(cropHeightPct)}% • {rotation}°
              </span>
            </div>

            <div
              ref={viewportRef}
              className="flex-1 min-h-[220px] p-3 flex items-center justify-center overflow-hidden"
            >
              {stageView === 'crop' ? (
                <div
                  ref={stageRef}
                  data-testid="image-crop-stage"
                  style={{
                    width: `${stageDims.width}px`,
                    height: `${stageDims.height}px`,
                    touchAction: 'none',
                  }}
                  className="relative select-none rounded-lg overflow-hidden shadow-lg bg-slate-900"
                >
                  <img
                    src={element.src}
                    alt="កាត់តម្រឹមរូបភាព"
                    draggable={false}
                    onLoad={(e) => {
                      const nw = e.currentTarget.naturalWidth;
                      const nh = e.currentTarget.naturalHeight;
                      if (nw > 0 && nh > 0) {
                        setNaturalSize({ w: nw, h: nh });
                      }
                    }}
                    className="w-full h-full block pointer-events-none"
                  />

                  {/* Dimmed scrim outside active crop box */}
                  <div
                    style={{
                      left: 0,
                      top: 0,
                      width: '100%',
                      height: `${cropTopPct}%`,
                    }}
                    className="absolute bg-slate-950/60 pointer-events-none"
                  />
                  <div
                    style={{
                      left: 0,
                      top: `${cropTopPct + cropHeightPct}%`,
                      width: '100%',
                      bottom: 0,
                    }}
                    className="absolute bg-slate-950/60 pointer-events-none"
                  />
                  <div
                    style={{
                      left: 0,
                      top: `${cropTopPct}%`,
                      width: `${cropLeftPct}%`,
                      height: `${cropHeightPct}%`,
                    }}
                    className="absolute bg-slate-950/60 pointer-events-none"
                  />
                  <div
                    style={{
                      left: `${cropLeftPct + cropWidthPct}%`,
                      top: `${cropTopPct}%`,
                      right: 0,
                      height: `${cropHeightPct}%`,
                    }}
                    className="absolute bg-slate-950/60 pointer-events-none"
                  />

                  {/* Interactive Crop Rectangle + Rule-of-Thirds Grid + 8 Drag Handles */}
                  <div
                    data-testid="crop-selection-box"
                    style={{
                      left: `${cropLeftPct}%`,
                      top: `${cropTopPct}%`,
                      width: `${cropWidthPct}%`,
                      height: `${cropHeightPct}%`,
                    }}
                    onPointerDown={(e) => startCropDrag('move', e)}
                    onPointerMove={moveCropDrag}
                    onPointerUp={endCropDrag}
                    onPointerCancel={endCropDrag}
                    className="absolute border-2 border-white shadow-[0_0_0_1px_rgba(15,23,42,0.5)] cursor-move"
                  >
                    {/* Rule of thirds lines */}
                    <div className="absolute inset-0 pointer-events-none grid grid-cols-3 grid-rows-3">
                      <div className="border-r border-b border-white/35" />
                      <div className="border-r border-b border-white/35" />
                      <div className="border-b border-white/35" />
                      <div className="border-r border-b border-white/35" />
                      <div className="border-r border-b border-white/35" />
                      <div className="border-b border-white/35" />
                      <div className="border-r border-white/35" />
                      <div className="border-r border-white/35" />
                      <div />
                    </div>

                    {/* 4 Corner Handles (generous 32px touch hit target) */}
                    {(
                      [
                        {
                          handle: 'nw' as const,
                          pos: '-top-4 -left-4 cursor-nwse-resize',
                          dot: 'rounded-tl-md border-t-4 border-l-4',
                        },
                        {
                          handle: 'ne' as const,
                          pos: '-top-4 -right-4 cursor-nesw-resize',
                          dot: 'rounded-tr-md border-t-4 border-r-4',
                        },
                        {
                          handle: 'sw' as const,
                          pos: '-bottom-4 -left-4 cursor-nesw-resize',
                          dot: 'rounded-bl-md border-b-4 border-l-4',
                        },
                        {
                          handle: 'se' as const,
                          pos: '-bottom-4 -right-4 cursor-nwse-resize',
                          dot: 'rounded-br-md border-b-4 border-r-4',
                        },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.handle}
                        type="button"
                        data-testid={`crop-handle-${item.handle}`}
                        aria-label={`អូសជ្រុងកាត់ ${item.handle}`}
                        onPointerDown={(e) => startCropDrag(item.handle, e)}
                        onPointerMove={moveCropDrag}
                        onPointerUp={endCropDrag}
                        onPointerCancel={endCropDrag}
                        className={`absolute ${item.pos} w-8 h-8 flex items-center justify-center z-10`}
                      >
                        <span
                          className={`w-4 h-4 border-indigo-400 bg-white/10 ${item.dot} shadow`}
                        />
                      </button>
                    ))}

                    {/* 4 Edge Handles */}
                    <button
                      type="button"
                      data-testid="crop-handle-n"
                      aria-label="កាត់គែមខាងលើ"
                      onPointerDown={(e) => startCropDrag('n', e)}
                      onPointerMove={moveCropDrag}
                      onPointerUp={endCropDrag}
                      onPointerCancel={endCropDrag}
                      className="absolute -top-3 left-1/2 -translate-x-1/2 w-12 h-6 flex items-center justify-center cursor-ns-resize z-10"
                    >
                      <span className="w-7 h-1.5 rounded-full bg-white shadow" />
                    </button>
                    <button
                      type="button"
                      data-testid="crop-handle-s"
                      aria-label="កាត់គែមខាងក្រោម"
                      onPointerDown={(e) => startCropDrag('s', e)}
                      onPointerMove={moveCropDrag}
                      onPointerUp={endCropDrag}
                      onPointerCancel={endCropDrag}
                      className="absolute -bottom-3 left-1/2 -translate-x-1/2 w-12 h-6 flex items-center justify-center cursor-ns-resize z-10"
                    >
                      <span className="w-7 h-1.5 rounded-full bg-white shadow" />
                    </button>
                    <button
                      type="button"
                      data-testid="crop-handle-w"
                      aria-label="កាត់គែមខាងឆ្វេង"
                      onPointerDown={(e) => startCropDrag('w', e)}
                      onPointerMove={moveCropDrag}
                      onPointerUp={endCropDrag}
                      onPointerCancel={endCropDrag}
                      className="absolute top-1/2 -left-3 -translate-y-1/2 w-6 h-12 flex items-center justify-center cursor-ew-resize z-10"
                    >
                      <span className="w-1.5 h-7 rounded-full bg-white shadow" />
                    </button>
                    <button
                      type="button"
                      data-testid="crop-handle-e"
                      aria-label="កាត់គែមខាងស្តាំ"
                      onPointerDown={(e) => startCropDrag('e', e)}
                      onPointerMove={moveCropDrag}
                      onPointerUp={endCropDrag}
                      onPointerCancel={endCropDrag}
                      className="absolute top-1/2 -right-3 -translate-y-1/2 w-6 h-12 flex items-center justify-center cursor-ew-resize z-10"
                    >
                      <span className="w-1.5 h-7 rounded-full bg-white shadow" />
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  data-testid="image-style-preview"
                  className="w-full h-full flex items-center justify-center p-4"
                >
                  {renderStyledPreviewBox(
                    Math.max(160, viewportBox.w - 72),
                    Math.max(140, viewportBox.h - 72)
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right / Bottom Controls Panel */}
          <div className="w-full lg:w-80 xl:w-96 shrink-0 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 p-3.5 space-y-4 overflow-y-auto">
            {/* Compact Real-Time Result Preview */}
            <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80">
              <div className="w-20 h-16 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center overflow-hidden shrink-0">
                {renderStyledPreviewBox(68, 52)}
              </div>
              <div className="min-w-0 flex-1 text-xs space-y-0.5">
                <div className="font-bold text-slate-800 dark:text-slate-100">
                  លទ្ធផលជាក់ស្តែង
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  ទំហំ {previewMetrics.width}×{previewMetrics.height}px
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  បង្វិល {rotation}° • គែម {borderRadius}px • ស៊ុម {borderWidth}px
                </div>
              </div>
            </div>

            {/* 1. Crop Presets */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <Crop className="w-3.5 h-3.5 text-indigo-600" />
                  <span>១. សមាមាត្រកាត់តម្រឹម</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAspectMode('free');
                    setCrop({ ...DEFAULT_IMAGE_CROP });
                  }}
                  className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  យករូបពេញ
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'free', label: 'សេរី' },
                    { id: 'original', label: 'ដើម' },
                    { id: '1:1', label: '1:1' },
                    { id: '4:3', label: '4:3' },
                    { id: '16:9', label: '16:9' },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setStageView('crop');
                      handleSelectAspectMode(preset.id);
                    }}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                      aspectMode === preset.id
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Rotate Controls */}
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <RotateCw className="w-3.5 h-3.5 text-indigo-600" />
                  <span>២. បង្វិលរូបភាព</span>
                </span>
                <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                  {rotation}°
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setRotation((prev) => rotateImageAngle(prev, -90))}
                  className="flex-1 min-h-[36px] px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold flex items-center justify-center gap-1 transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>-90°</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRotation(0)}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold transition"
                >
                  0°
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((prev) => rotateImageAngle(prev, 90))}
                  className="flex-1 min-h-[36px] px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold flex items-center justify-center gap-1 transition"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>+90°</span>
                </button>
              </div>
              <input
                type="range"
                aria-label="មុំបង្វិលរូបភាព"
                min={-180}
                max={180}
                step={1}
                value={rotation}
                onChange={(e) => setRotation(clampImageRotation(parseInt(e.target.value, 10)))}
                className="w-full accent-indigo-600 cursor-pointer"
              />
            </div>

            {/* 3. Corner Radius */}
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <Square className="w-3.5 h-3.5 text-indigo-600 rounded" />
                  <span>៣. កំណត់គែមជ្រុង</span>
                </span>
                <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                  {borderRadius}px
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { value: 0, label: 'ជ្រុង 0' },
                  { value: 12, label: 'មូល 12' },
                  { value: 24, label: 'មូល 24' },
                  { value: 120, label: 'ពងក្រពើ' },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setBorderRadius(opt.value)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                      borderRadius === opt.value
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <input
                type="range"
                aria-label="កម្រិតមូលគែមជ្រុង"
                min={0}
                max={120}
                step={2}
                value={Math.min(120, borderRadius)}
                onChange={(e) =>
                  setBorderRadius(clampImageBorderRadius(parseInt(e.target.value, 10)))
                }
                className="w-full accent-indigo-600 cursor-pointer"
              />
            </div>

            {/* 4. Surrounding Border / Frame */}
            <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                  ៤. ស៊ុមព័ទ្ធជុំវិញ
                </span>
                <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                  {borderWidth === 0 ? 'គ្មាន' : `${borderWidth}px`}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setBorderWidth(0)}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                    borderWidth === 0
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  គ្មានស៊ុម
                </button>
                {(
                  [
                    { id: 'solid', label: 'បន្ទាត់ត្រង់' },
                    { id: 'dashed', label: 'បន្ទាត់ដាច់ៗ' },
                    { id: 'double', label: 'ស៊ុមពីរជាន់' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setBorderStyle(st.id);
                      if (borderWidth === 0) {
                        setBorderWidth(st.id === 'double' ? 6 : 4);
                      } else if (st.id === 'double' && borderWidth < 4) {
                        setBorderWidth(6);
                      }
                    }}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                      borderWidth > 0 && borderStyle === st.id
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  កម្រាស់៖
                </span>
                <input
                  type="range"
                  aria-label="កម្រាស់ស៊ុមរូបភាព"
                  min={0}
                  max={16}
                  step={1}
                  value={borderWidth}
                  onChange={(e) =>
                    setBorderWidth(clampImageBorderWidth(parseInt(e.target.value, 10)))
                  }
                  className="flex-1 accent-indigo-600 cursor-pointer"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {IMAGE_BORDER_COLOR_PRESETS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`ពណ៌ស៊ុម ${c}`}
                    onClick={() => {
                      setBorderColor(c);
                      if (borderWidth === 0) setBorderWidth(4);
                    }}
                    style={{ backgroundColor: c }}
                    className={`w-6 h-6 rounded-full border-2 transition ${
                      borderColor === c
                        ? 'ring-2 ring-indigo-500 border-slate-400 scale-110'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                  />
                ))}
                <input
                  type="color"
                  aria-label="ជ្រើសពណ៌ស៊ុមបន្ថែម"
                  value={borderColor}
                  onChange={(e) => {
                    setBorderColor(e.target.value);
                    if (borderWidth === 0) setBorderWidth(4);
                  }}
                  className="w-7 h-7 rounded-lg cursor-pointer bg-transparent border-0"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-3.5 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/95 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold transition"
          >
            បោះបង់
          </button>
          <button
            type="button"
            data-testid="apply-image-editor-btn"
            onClick={handleApply}
            className="min-h-[42px] px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
          >
            <Check className="w-4 h-4" />
            <span>អនុវត្តការកែរូបភាព</span>
          </button>
        </div>
      </div>
    </div>
  );
};
