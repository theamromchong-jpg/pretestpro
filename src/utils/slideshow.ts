import type { SlideshowTransition } from '../types/exam';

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
