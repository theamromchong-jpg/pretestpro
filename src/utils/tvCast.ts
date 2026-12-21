import type {
  PaperBackgroundConfig,
  PaperElement,
  PaperStyle,
  SlideshowTransition,
  WordParagraphBlock,
} from '../types/exam';
import type { PenSheetMeta } from './penExport';
import type { BigPointerStyle, SlideLiveEntry } from './slideshow';

export const TV_CAST_STORAGE_PREFIX = 'smart_exam_tv_cast_v1_';
export const TV_CAST_CHANNEL_PREFIX = 'smart_exam_tv_cast_channel_v1_';
export const MAX_TV_SLIDE_JSON_BYTES = 850_000;
export const TV_CODE_REGEX = /^[0-9]{6}$/;

export interface TvCastSlidePayload {
  meta: PenSheetMeta;
  paperStyle: PaperStyle;
  paperBackground?: PaperBackgroundConfig;
  logicalWidth: number;
  logicalHeight: number;
  questionText: string;
  wordBlocks: WordParagraphBlock[];
  elements: PaperElement[];
  drawingDataUrl?: string;
}

export interface TvCastSessionState {
  code: string;
  hostUid: string;
  slideIndex: number;
  totalSlides: number;
  transition: SlideshowTransition;
  durationMs: number;
  pointerVisible: boolean;
  pointerNormX: number;
  pointerNormY: number;
  pointerStyle: BigPointerStyle;
  active: boolean;
  /** True once Admin clicks "ចាប់ផ្តើមបញ្ចាំង"; false keeps viewers in synced waiting lobby */
  broadcasting: boolean;
  /** Active broadcast media: synced slides or live WebRTC screen share */
  shareMode: 'slides' | 'screen';
  slideJson: string;
  updatedAtMs: number;
}

export type TvDisplayLaunchMode =
  | { mode: 'none' }
  | { mode: 'tv-entry' }
  | { mode: 'tv'; code: string }
  | { mode: 'lcd'; code: string };

/**
 * Generates a 6-digit numeric code easy to type with a Smart TV remote.
 */
export function generateTvRoomCode(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return String(100000 + (buf[0] % 900000));
  }
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function sanitizeTvCode(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 6);
}

export function isValidTvCode(code: string): boolean {
  return TV_CODE_REGEX.test(code);
}

export function formatTvCodeDisplay(code: string): string {
  const clean = sanitizeTvCode(code);
  if (clean.length <= 3) return clean;
  return `${clean.slice(0, 3)} ${clean.slice(3)}`;
}

/**
 * Reads URL query parameters (?c=CODE, ?m=CODE, ?tv=CODE, ?tv=1, ?lcd=CODE)
 * or short paths (/482915, /c/482915, /tv/482915, /live/482915) for account-free viewer mode.
 */
export function parseTvDisplayLaunchFromLocation(
  pathname: string,
  search: string
): TvDisplayLaunchMode {
  const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
  const lcdParam = params.get('lcd');
  if (lcdParam) {
    const cleanLcd = sanitizeTvCode(lcdParam);
    if (isValidTvCode(cleanLcd)) {
      return { mode: 'lcd', code: cleanLcd };
    }
  }
  const shortParam = params.get('c') ?? params.get('m');
  if (shortParam !== null) {
    const cleanShort = sanitizeTvCode(shortParam);
    if (isValidTvCode(cleanShort)) {
      return { mode: 'tv', code: cleanShort };
    }
    return { mode: 'tv-entry' };
  }
  const tvParam = params.get('tv');
  if (tvParam !== null) {
    const cleanTv = sanitizeTvCode(tvParam);
    if (isValidTvCode(cleanTv)) {
      return { mode: 'tv', code: cleanTv };
    }
    return { mode: 'tv-entry' };
  }

  const trimmedPath = pathname.replace(/\/+$/, '');
  const pathMatch = trimmedPath.match(/^\/(?:(?:c|tv|live|join)\/)?([0-9]{6})$/i);
  if (pathMatch) {
    return { mode: 'tv', code: pathMatch[1] };
  }
  return { mode: 'none' };
}

export function parseTvDisplayLaunchFromSearch(search: string): TvDisplayLaunchMode {
  return parseTvDisplayLaunchFromLocation('', search);
}

export function buildTvCastUrl(
  code: string,
  kind: 'short' | 'tv' | 'lcd' | 'mobile' = 'short'
): string {
  const param = kind === 'lcd' ? 'lcd' : 'c';
  if (typeof window === 'undefined') return `?${param}=${code}`;
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.pathname = url.pathname.replace(
    /\/(?:(?:c|tv|live|join)\/)?[0-9]{6}\/?$/i,
    '/'
  );
  url.searchParams.set(param, code);
  return url.toString();
}

export function formatShortDisplayLink(code: string): string {
  const full = buildTvCastUrl(code, 'short');
  return full.replace(/^https?:\/\//i, '');
}

/**
 * Compacts the active slide payload so Firestore writes never exceed the 1 MB limit.
 * Same-device BroadcastChannel/localStorage still receives the crisp full drawing whenever possible.
 */
export function serializeSlideForTvCast(
  slide: SlideLiveEntry,
  overrides: {
    questionText: string;
    wordBlocks: WordParagraphBlock[];
    elements: PaperElement[];
    drawingDataUrl?: string;
  },
  maxBytes = MAX_TV_SLIDE_JSON_BYTES
): string {
  const fullPayload: TvCastSlidePayload = {
    meta: slide.meta,
    paperStyle: slide.paperStyle,
    paperBackground: slide.paperBackground,
    logicalWidth: Math.max(400, Math.round(slide.logicalWidth)),
    logicalHeight: Math.max(300, Math.round(slide.logicalHeight)),
    questionText: overrides.questionText,
    wordBlocks: overrides.wordBlocks,
    elements: overrides.elements,
    drawingDataUrl: overrides.drawingDataUrl,
  };

  let json = JSON.stringify(fullPayload);
  if (json.length <= maxBytes) return json;

  // Step 1: Drop huge embedded base64 images inside elements while keeping ink & layout
  const lighterEls = overrides.elements.map((el) =>
    el.type === 'image' && el.src.length > 50_000 ? { ...el, src: '' } : el
  );
  json = JSON.stringify({ ...fullPayload, elements: lighterEls });
  if (json.length <= maxBytes) return json;

  // Step 2: Drop oversized drawing dataUrl only if still above limit
  json = JSON.stringify({
    ...fullPayload,
    elements: lighterEls,
    drawingDataUrl: undefined,
  });
  if (json.length <= maxBytes) return json;

  // Step 3: Ultimate safe compact slide (title + text blocks truncated)
  const minimal: TvCastSlidePayload = {
    meta: slide.meta,
    paperStyle: slide.paperStyle,
    paperBackground: slide.paperBackground,
    logicalWidth: fullPayload.logicalWidth,
    logicalHeight: fullPayload.logicalHeight,
    questionText: overrides.questionText.slice(0, 1500),
    wordBlocks: overrides.wordBlocks.slice(0, 80),
    elements: [],
    drawingDataUrl: undefined,
  };
  return JSON.stringify(minimal).slice(0, maxBytes);
}

export function parseTvCastSlideJson(slideJson: string): TvCastSlidePayload | null {
  if (!slideJson || typeof slideJson !== 'string') return null;
  try {
    const parsed = JSON.parse(slideJson) as Partial<TvCastSlidePayload>;
    if (!parsed || !parsed.meta || typeof parsed.logicalWidth !== 'number') {
      return null;
    }
    return {
      meta: parsed.meta,
      paperStyle: parsed.paperStyle || 'paper-blank',
      paperBackground: parsed.paperBackground,
      logicalWidth: Math.max(400, Math.round(parsed.logicalWidth)),
      logicalHeight: Math.max(300, Math.round(parsed.logicalHeight || 600)),
      questionText: typeof parsed.questionText === 'string' ? parsed.questionText : '',
      wordBlocks: Array.isArray(parsed.wordBlocks) ? parsed.wordBlocks : [],
      elements: Array.isArray(parsed.elements) ? parsed.elements : [],
      drawingDataUrl:
        typeof parsed.drawingDataUrl === 'string' && parsed.drawingDataUrl
          ? parsed.drawingDataUrl
          : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Broadcasts cast state locally across tabs/windows on the same device (wired LCD / HDMI screen).
 * Works instantly with zero internet latency and zero sign-in required.
 */
export function publishLocalTvCastState(state: TvCastSessionState): void {
  if (typeof window === 'undefined') return;
  try {
    if ('BroadcastChannel' in window) {
      const ch = new BroadcastChannel(`${TV_CAST_CHANNEL_PREFIX}${state.code}`);
      ch.postMessage(state);
      ch.close();
    }
  } catch {
    // Ignore BroadcastChannel errors
  }
  try {
    window.localStorage.setItem(
      `${TV_CAST_STORAGE_PREFIX}${state.code}`,
      JSON.stringify(state)
    );
  } catch {
    // Ignore quota errors on localStorage fallback
  }
}

export function loadLocalTvCastState(code: string): TvCastSessionState | null {
  if (typeof window === 'undefined' || !isValidTvCode(code)) return null;
  try {
    const raw = window.localStorage.getItem(`${TV_CAST_STORAGE_PREFIX}${code}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TvCastSessionState>;
    if (parsed && parsed.code === code && typeof parsed.slideJson === 'string') {
      return {
        ...(parsed as TvCastSessionState),
        broadcasting: parsed.broadcasting !== false,
        shareMode: parsed.shareMode === 'screen' ? 'screen' : 'slides',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearLocalTvCastState(code: string): void {
  if (typeof window === 'undefined' || !isValidTvCode(code)) return;
  try {
    window.localStorage.removeItem(`${TV_CAST_STORAGE_PREFIX}${code}`);
  } catch {
    // Ignore storage errors
  }
}

export function subscribeLocalTvCastState(
  code: string,
  onUpdate: (state: TvCastSessionState) => void
): () => void {
  if (typeof window === 'undefined' || !isValidTvCode(code)) {
    return () => undefined;
  }

  let ch: BroadcastChannel | null = null;
  try {
    if ('BroadcastChannel' in window) {
      ch = new BroadcastChannel(`${TV_CAST_CHANNEL_PREFIX}${code}`);
      ch.onmessage = (evt: MessageEvent<Partial<TvCastSessionState>>) => {
        if (evt.data && evt.data.code === code) {
          onUpdate({
            ...(evt.data as TvCastSessionState),
            broadcasting: evt.data.broadcasting !== false,
            shareMode: evt.data.shareMode === 'screen' ? 'screen' : 'slides',
          });
        }
      };
    }
  } catch {
    ch = null;
  }

  const handleStorage = (evt: StorageEvent) => {
    if (evt.key === `${TV_CAST_STORAGE_PREFIX}${code}` && evt.newValue) {
      try {
        const parsed = JSON.parse(evt.newValue) as Partial<TvCastSessionState>;
        if (parsed && parsed.code === code) {
          onUpdate({
            ...(parsed as TvCastSessionState),
            broadcasting: parsed.broadcasting !== false,
            shareMode: parsed.shareMode === 'screen' ? 'screen' : 'slides',
          });
        }
      } catch {
        // Ignore invalid JSON
      }
    }
  };
  window.addEventListener('storage', handleStorage);

  // Immediately hydrate latest local snapshot if present
  const existing = loadLocalTvCastState(code);
  if (existing) {
    onUpdate(existing);
  }

  return () => {
    window.removeEventListener('storage', handleStorage);
    try {
      ch?.close();
    } catch {
      // Ignore close errors
    }
  };
}
