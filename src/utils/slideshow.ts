import type {
  PaperBackgroundConfig,
  PaperElement,
  PaperStyle,
  SlideshowTransition,
  WordParagraphBlock,
} from '../types/exam';
import type { PenSheetMeta } from './penExport';

export interface SlideshowTransitionOption {
  id: SlideshowTransition;
  label: string;
}

export const SLIDESHOW_TRANSITIONS: SlideshowTransitionOption[] = [
  { id: 'fade', label: 'រលាយចេញចូល (Fade)' },
  { id: 'slide', label: 'រំកិលឆ្វេង/ស្តាំ (Slide)' },
  { id: 'zoom', label: 'ពង្រីកបង្រួម (Zoom)' },
  { id: 'flip', label: 'បង្វិល 3D (Flip)' },
  { id: 'push', label: 'រុញឡើងលើ (Push)' },
  { id: 'none', label: 'គ្មានចលនា (None)' },
];

export const SLIDESHOW_DURATIONS = [
  { ms: 300, label: 'រហ័ស (0.3s)' },
  { ms: 550, label: 'ធម្មតា (0.55s)' },
  { ms: 900, label: 'យឺត (0.9s)' },
] as const;

export type SlideDirection = 'next' | 'prev';
export type PresentationViewMode = 'preview' | 'present';
export type PresentationTool = 'pointer' | 'text' | 'pen' | 'highlighter' | 'eraser';
export type BigPointerStyle = 'laser' | 'spotlight' | 'arrow';
export type BigPointerSize = 'md' | 'lg' | 'xl';

export interface SlideLiveEntry {
  meta: PenSheetMeta;
  paperStyle: PaperStyle;
  paperBackground?: PaperBackgroundConfig;
  logicalWidth: number;
  logicalHeight: number;
  drawingDataUrl?: string;
  wordBlocks: WordParagraphBlock[];
  elements: PaperElement[];
  thumbnailUrl?: string;
}

export function stepSlideIndex(
  currentIndex: number,
  delta: number,
  totalSlides: number,
  loop = true
): number {
  if (totalSlides <= 0) return 0;
  const raw = currentIndex + delta;
  if (loop) {
    return ((raw % totalSlides) + totalSlides) % totalSlides;
  }
  return Math.max(0, Math.min(totalSlides - 1, raw));
}

export function getSlideTransitionClass(
  transition: SlideshowTransition,
  direction: SlideDirection
): string {
  switch (transition) {
    case 'fade':
      return 'slide-anim-fade';
    case 'slide':
      return direction === 'next' ? 'slide-anim-slide-next' : 'slide-anim-slide-prev';
    case 'zoom':
      return 'slide-anim-zoom';
    case 'flip':
      return direction === 'next' ? 'slide-anim-flip-next' : 'slide-anim-flip-prev';
    case 'push':
      return direction === 'next' ? 'slide-anim-push-next' : 'slide-anim-push-prev';
    case 'none':
    default:
      return '';
  }
}

export function clampSlideIntervalSec(raw: number): number {
  if (!Number.isFinite(raw)) return 5;
  return Math.max(2, Math.min(60, Math.round(raw)));
}

export function computePresentationStageScale(
  stageWidth: number,
  stageHeight: number,
  slideWidth: number,
  slideHeight: number,
  paddingPx = 24
): number {
  const safeSlideW = Math.max(100, slideWidth);
  const safeSlideH = Math.max(100, slideHeight);
  const availW = Math.max(120, stageWidth - paddingPx * 2);
  const availH = Math.max(120, stageHeight - paddingPx * 2);
  const rawScale = Math.min(availW / safeSlideW, availH / safeSlideH);
  return Math.max(0.2, Math.min(3.5, rawScale));
}

export function computeThumbnailPreviewLayout(
  boxWidth: number,
  boxHeight: number,
  slideWidth: number,
  slideHeight: number
): { scale: number; scaledWidth: number; scaledHeight: number } {
  const safeBoxW = Math.max(32, boxWidth);
  const safeBoxH = Math.max(24, boxHeight);
  const safeSlideW = Math.max(100, slideWidth);
  const safeSlideH = Math.max(100, slideHeight);
  const scale = Math.min(safeBoxW / safeSlideW, safeBoxH / safeSlideH);
  return {
    scale,
    scaledWidth: Math.round(safeSlideW * scale),
    scaledHeight: Math.round(safeSlideH * scale),
  };
}

export function getBigPointerPixelSize(size: BigPointerSize): number {
  switch (size) {
    case 'md':
      return 32;
    case 'xl':
      return 68;
    case 'lg':
    default:
      return 48;
  }
}

