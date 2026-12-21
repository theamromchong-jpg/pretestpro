import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Monitor, MonitorPlay, Smartphone, Tv, WifiOff } from 'lucide-react';
import { subscribeTvSessionFromFirestore } from '../firebase';
import {
  ViewerScreenShareClient,
  type ScreenShareViewerStatus,
} from '../utils/screenShare';
import { formatPenSheetHeaderLabel } from '../utils/generalWorkspace';
import {
  isPaperBackgroundDark,
  resolvePaperBackgroundCss,
} from '../utils/paperBackgrounds';
import {
  computePresentationStageScale,
  getSlideTransitionClass,
  type SlideDirection,
} from '../utils/slideshow';
import {
  formatTvCodeDisplay,
  isValidTvCode,
  parseTvCastSlideJson,
  sanitizeTvCode,
  subscribeLocalTvCastState,
  type TvCastSessionState,
} from '../utils/tvCast';
import { isOfflineOrTransientError } from '../utils/offlineSync';
import { PaperElementsOverlay } from './PaperElementsOverlay';
import { PaperWordEditor } from './PaperWordEditor';

const SLIDE_HEADER_HEIGHT = 72;

interface TvDisplayViewProps {
  mode: 'tv-entry' | 'tv' | 'lcd';
  initialCode?: string;
  onExit?: () => void;
}

const NOOP = () => undefined;

export const TvDisplayView: React.FC<TvDisplayViewProps> = ({
  mode,
  initialCode = '',
}) => {
  const [activeCode, setActiveCode] = useState<string>(() =>
    isValidTvCode(initialCode) ? initialCode : ''
  );
  const [codeInput, setCodeInput] = useState<string>(() =>
    isValidTvCode(initialCode) ? initialCode : ''
  );
  const [inputError, setInputError] = useState<string>('');
  const [castState, setCastState] = useState<TvCastSessionState | null>(null);
  const [connectionError, setConnectionError] = useState<string>('');
  const [waitingTimedOut, setWaitingTimedOut] = useState<boolean>(false);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [screenStatus, setScreenStatus] = useState<ScreenShareViewerStatus>('connecting');
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const [animSeq, setAnimSeq] = useState<number>(0);
  const [direction, setDirection] = useState<SlideDirection>('next');
  const prevSlideIdxRef = useRef<number>(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [showRotateHint, setShowRotateHint] = useState<boolean>(true);
  const [viewport, setViewport] = useState<{ width: number; height: number }>(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));

  useEffect(() => {
    const handleResize = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Keep Smart TV / phone screen awake while viewing slides
  useEffect(() => {
    if (!activeCode) return;
    let wakeLock: { release?: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release?: () => Promise<void> }> };
    };
    if (nav.wakeLock?.request) {
      void nav.wakeLock
        .request('screen')
        .then((sentinel) => {
          wakeLock = sentinel;
        })
        .catch(() => undefined);
    }
    return () => {
      if (wakeLock?.release) {
        void wakeLock.release().catch(() => undefined);
      }
    };
  }, [activeCode]);

  // Auto-hide mobile portrait rotate tip after 4.5s
  useEffect(() => {
    if (!castState?.broadcasting) return;
    setShowRotateHint(true);
    const t = window.setTimeout(() => setShowRotateHint(false), 4500);
    return () => window.clearTimeout(t);
  }, [castState?.broadcasting]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => undefined);
        }
      } else if ((e.key === 'f' || e.key === 'F') && activeCode) {
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => undefined);
        } else if (rootRef.current?.requestFullscreen) {
          void rootRef.current.requestFullscreen().catch(() => undefined);
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activeCode]);

  // Dual-transport subscription: instant local BroadcastChannel/localStorage + Firestore remote sync
  useEffect(() => {
    if (!isValidTvCode(activeCode)) return;
    setConnectionError('');
    setWaitingTimedOut(false);

    const applyUpdate = (next: TvCastSessionState | null) => {
      if (!next) return;
      setCastState((prev) => {
        if (prev && next.updatedAtMs < prev.updatedAtMs) return prev;
        if (prev && prev.slideIndex !== next.slideIndex) {
          setDirection(next.slideIndex >= prevSlideIdxRef.current ? 'next' : 'prev');
          prevSlideIdxRef.current = next.slideIndex;
          setAnimSeq((s) => s + 1);
        } else if (!prev) {
          prevSlideIdxRef.current = next.slideIndex;
        }
        return next;
      });
      setConnectionError('');
    };

    const unsubLocal = subscribeLocalTvCastState(activeCode, (localState) => {
      applyUpdate(localState);
    });

    let unsubCloud: () => void = () => {};
    if (mode !== 'lcd' || navigator.onLine !== false) {
      unsubCloud = subscribeTvSessionFromFirestore(
        activeCode,
        (cloudState) => {
          if (cloudState) {
            applyUpdate(cloudState);
          }
        },
        (err) => {
          if (isOfflineOrTransientError(err)) {
            if (mode === 'tv') {
              setConnectionError('គ្មានអ៊ីនធឺណិត — សូមភ្ជាប់បណ្តាញលើ Smart TV');
            }
          } else {
            setConnectionError('មិនអាចភ្ជាប់ទៅលេខកូដនេះបានទេ');
          }
        }
      );
    }

    const waitTimer = window.setTimeout(() => {
      setWaitingTimedOut(true);
    }, 6000);

    return () => {
      window.clearTimeout(waitTimer);
      unsubLocal();
      unsubCloud();
    };
  }, [activeCode, mode]);

  // Connect live WebRTC screen-share receiver whenever Admin activates shareMode === 'screen'
  const isScreenShareActive = Boolean(
    activeCode &&
      castState?.active &&
      castState?.broadcasting &&
      castState?.shareMode === 'screen'
  );

  useEffect(() => {
    if (!isScreenShareActive || !activeCode) {
      setScreenStream(null);
      setScreenStatus('connecting');
      return;
    }

    const client = new ViewerScreenShareClient(activeCode, mode === 'lcd', {
      onStream: (stream) => {
        setScreenStream(stream);
      },
      onStatus: (status) => {
        setScreenStatus(status);
      },
    });

    return () => {
      client.dispose();
      setScreenStream(null);
    };
  }, [isScreenShareActive, activeCode, mode]);

  useEffect(() => {
    const videoEl = screenVideoRef.current;
    if (!videoEl) return;
    if (videoEl.srcObject !== screenStream) {
      videoEl.srcObject = screenStream;
    }
    if (screenStream) {
      void videoEl.play().catch(() => undefined);
    }
  }, [screenStream]);

  const handleConnectCode = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = sanitizeTvCode(codeInput);
    if (!isValidTvCode(clean)) {
      setInputError('សូមបញ្ចូលលេខកូដ ៦ ខ្ទង់ឱ្យបានត្រឹមត្រូវ');
      return;
    }
    setInputError('');
    setCastState(null);
    setActiveCode(clean);
    try {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.delete('tv');
      nextUrl.searchParams.delete('m');
      nextUrl.searchParams.delete('c');
      nextUrl.searchParams.delete('lcd');
      nextUrl.searchParams.set(mode === 'lcd' ? 'lcd' : 'c', clean);
      window.history.replaceState({}, '', nextUrl.toString());
    } catch {
      // Ignore history errors
    }
  };

  const handleToggleFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    } else if (rootRef.current?.requestFullscreen) {
      void rootRef.current.requestFullscreen().catch(() => undefined);
    }
  };

  const slidePayload = useMemo(
    () => (castState?.active ? parseTvCastSlideJson(castState.slideJson) : null),
    [castState]
  );

  // ── 1) Smart TV Code Entry Screen (shown when no valid code is connected yet) ──
  if (!activeCode) {
    return (
      <div
        ref={rootRef}
        data-testid="tv-code-entry-screen"
        className="fixed inset-0 z-[100] bg-slate-950 text-white flex flex-col items-center justify-center p-6 select-none"
      >
        <div className="w-full max-w-md rounded-3xl bg-slate-900/95 border border-slate-700/80 shadow-2xl p-7 sm:p-8 text-center">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-indigo-600/20 border border-indigo-500/40 text-indigo-300 flex items-center justify-center mb-4">
            <Tv className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white">
            ភ្ជាប់អេក្រង់ Smart TV / LCD / ទូរស័ព្ទ
          </h1>
          <p className="text-sm text-slate-400 mt-2 leading-relaxed">
            បញ្ចូលលេខកូដ ៦ ខ្ទង់ពីអេក្រង់ Admin ដើម្បីមើលស្លាយផ្ទាល់ — ពុំចាំបាច់មានគណនីឡើយ
          </p>

          <form onSubmit={handleConnectCode} className="mt-6 space-y-4">
            <input
              type="text"
              inputMode="numeric"
              autoFocus
              maxLength={7}
              value={formatTvCodeDisplay(codeInput)}
              onChange={(e) => {
                setCodeInput(sanitizeTvCode(e.target.value));
                if (inputError) setInputError('');
              }}
              placeholder="000 000"
              aria-label="លេខកូដបញ្ចាំងស្លាយ ៦ ខ្ទង់"
              data-testid="tv-code-input"
              className="w-full h-16 text-center text-3xl sm:text-4xl font-extrabold tracking-[0.22em] rounded-2xl bg-slate-950 border-2 border-slate-700 focus:border-indigo-500 text-white outline-none tabular-nums"
            />
            {inputError && (
              <p className="text-xs font-semibold text-rose-400">{inputError}</p>
            )}
            <button
              type="submit"
              data-testid="tv-connect-btn"
              className="w-full min-h-[52px] rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-base shadow-lg transition flex items-center justify-center gap-2"
            >
              <MonitorPlay className="w-5 h-5" />
              <span>ភ្ជាប់ & បង្ហាញស្លាយ</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  // ── 2A) Connected Lobby / Standby Screen (waiting for Admin to click "ចាប់ផ្តើមបញ្ចាំង") ──
  if (castState && castState.active && castState.broadcasting === false) {
    return (
      <div
        ref={rootRef}
        data-testid="tv-lobby-waiting-screen"
        data-cast-code={activeCode}
        className="fixed inset-0 z-[100] bg-slate-950 text-white flex flex-col items-center justify-center p-6 select-none"
      >
        <div className="text-center max-w-md space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>បានភ្ជាប់ហើយ · មិនបាច់គណនី</span>
          </div>

          <div className="w-16 h-16 mx-auto rounded-2xl bg-indigo-600/20 border border-indigo-500/40 text-indigo-300 flex items-center justify-center">
            {viewport.width < 640 ? (
              <Smartphone className="w-8 h-8 animate-pulse" />
            ) : (
              <Tv className="w-8 h-8 animate-pulse" />
            )}
          </div>

          <div className="inline-block px-5 py-2 rounded-2xl bg-slate-900 border border-slate-700 text-3xl font-extrabold tracking-[0.22em] text-indigo-300 tabular-nums">
            {formatTvCodeDisplay(activeCode)}
          </div>

          <h2 className="text-xl sm:text-2xl font-extrabold text-white leading-snug">
            កំពុងរង់ចាំ Admin ចុច «ចាប់ផ្តើមបញ្ចាំង»...
          </h2>

          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
            សរុប <span className="font-bold text-slate-200 tabular-nums">{castState.totalSlides}</span> ស្លាយ — ពេល Admin ចាប់ផ្តើម ផ្ទាំងស្លាយនឹងបង្ហាញស្របពេលគ្នាលើ Smart TV, LCD និងទូរស័ព្ទ។
          </p>
        </div>
      </div>
    );
  }

  // ── 2B) Waiting / Session Ended State ──
  if (!castState || !castState.active || !slidePayload) {
    const isEnded = castState && !castState.active;
    return (
      <div
        ref={rootRef}
        data-testid="tv-waiting-screen"
        className="fixed inset-0 z-[100] bg-slate-950 text-white flex flex-col items-center justify-center p-6 select-none"
      >
        <div className="text-center max-w-md space-y-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-slate-900 border border-slate-700 text-indigo-300 flex items-center justify-center">
            {connectionError ? (
              <WifiOff className="w-8 h-8 text-amber-400" />
            ) : (
              <Tv className="w-8 h-8 animate-pulse" />
            )}
          </div>
          <div className="inline-block px-4 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-2xl font-extrabold tracking-[0.2em] text-indigo-300 tabular-nums">
            {formatTvCodeDisplay(activeCode)}
          </div>
          <h2 className="text-xl font-bold text-white">
            {connectionError
              ? connectionError
              : isEnded
                ? 'ការបញ្ចាំងស្លាយត្រូវបានបញ្ឈប់'
                : 'កំពុងភ្ជាប់ទៅអេក្រង់ Admin...'}
          </h2>
          {waitingTimedOut && !castState && !connectionError && (
            <p className="text-xs text-slate-400 leading-relaxed">
              សូមពិនិត្យមើលថាលេខកូដ <span className="font-bold text-slate-200">{formatTvCodeDisplay(activeCode)}</span> ត្រូវគ្នា និង Admin បានបើកផ្ទាំងបញ្ចាំង TV/QR ហើយឬនៅ។
            </p>
          )}
        </div>
      </div>
    );
  }

  // ── 2C) LIVE FULLSCREEN SCREEN SHARE VIEW (Zero account, zero back button) ──
  if (castState.shareMode === 'screen') {
    return (
      <div
        ref={rootRef}
        data-testid="tv-screen-share-view"
        data-cast-code={activeCode}
        onDoubleClick={handleToggleFullscreen}
        onClick={() => {
          if (showRotateHint) setShowRotateHint(false);
        }}
        className="fixed inset-0 z-[100] bg-black text-white flex items-center justify-center overflow-hidden select-none"
      >
        <video
          ref={screenVideoRef}
          autoPlay
          playsInline
          muted
          className="w-full h-full object-contain bg-black"
        />

        {!screenStream && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-slate-950/95 p-6 text-center">
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 flex items-center justify-center">
              <Monitor className="w-8 h-8 animate-pulse" />
            </div>
            <div className="inline-block px-4 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-2xl font-extrabold tracking-[0.2em] text-emerald-300 tabular-nums">
              {formatTvCodeDisplay(activeCode)}
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-white">
              {screenStatus === 'error'
                ? 'មិនអាចភ្ជាប់វីដេអូ Share Screen បានទេ — សូមពិនិត្យអ៊ីនធឺណិត'
                : 'កំពុងភ្ជាប់អេក្រង់ Share Screen ផ្ទាល់ពី Admin...'}
            </h2>
            <p className="text-xs text-slate-400 max-w-md leading-relaxed">
              រូបភាពអេក្រង់ Admin នឹងបង្ហាញនៅទីនេះដោយស្វ័យប្រវត្តិ — ពុំចាំបាច់មានគណនីឡើយ។
            </p>
          </div>
        )}

        {/* Subtle auto-hiding mobile portrait hint */}
        {showRotateHint && viewport.width < 640 && viewport.height > viewport.width && (
          <div className="pointer-events-none absolute bottom-4 inset-x-0 flex justify-center z-50 px-4">
            <div className="px-3.5 py-1.5 rounded-full bg-slate-900/90 border border-slate-700 text-slate-200 text-[11px] font-semibold shadow-lg">
              បង្វិលទូរស័ព្ទផ្តេកដើម្បីមើលធំជាងមុន
            </div>
          </div>
        )}

        {/* Discreet hover-only Fullscreen toggle */}
        <div className="absolute top-3 right-3 z-50 flex items-center gap-1.5 opacity-0 hover:opacity-100 focus-within:opacity-100 transition-opacity duration-200">
          <button
            type="button"
            onClick={handleToggleFullscreen}
            title="ពេញអេក្រង់"
            aria-label="ពេញអេក្រង់"
            className="p-2 rounded-xl bg-slate-900/85 hover:bg-slate-800 border border-slate-700 text-slate-200"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  // ── 3) PURE FULLSCREEN SLIDE VIEW (NO Admin Controls, NO Toolbars, NO Prev/Next, NO Back!) ──
  const logicalW = slidePayload.logicalWidth;
  const bodyH = slidePayload.logicalHeight;
  const totalH = bodyH + SLIDE_HEADER_HEIGHT;
  const stageScale = computePresentationStageScale(
    viewport.width,
    viewport.height,
    logicalW,
    totalH,
    12
  );
  const scaledW = Math.round(logicalW * stageScale);
  const scaledH = Math.round(totalH * stageScale);
  const bgCss = resolvePaperBackgroundCss(slidePayload.paperBackground);
  const bgDark = isPaperBackgroundDark(slidePayload.paperBackground);
  const animClass = getSlideTransitionClass(castState.transition, direction);

  return (
    <div
      ref={rootRef}
      data-testid="tv-slide-only-view"
      data-slide-index={castState.slideIndex}
      data-cast-code={activeCode}
      onDoubleClick={handleToggleFullscreen}
      onClick={() => {
        if (showRotateHint) setShowRotateHint(false);
      }}
      className="fixed inset-0 z-[100] bg-slate-950 flex items-center justify-center overflow-hidden select-none"
    >
      {/* Subtle auto-hiding mobile portrait hint */}
      {showRotateHint && viewport.width < 640 && viewport.height > viewport.width && (
        <div className="pointer-events-none absolute bottom-4 inset-x-0 flex justify-center z-50 px-4">
          <div className="px-3.5 py-1.5 rounded-full bg-slate-900/90 border border-slate-700 text-slate-200 text-[11px] font-semibold shadow-lg">
            បង្វិលទូរស័ព្ទផ្តេកដើម្បីមើលធំជាងមុន
          </div>
        </div>
      )}

      {/* Hidden-by-default fullscreen button — only revealed on pointer hover/focus */}
      <div className="absolute top-3 right-3 z-50 flex items-center gap-1.5 opacity-0 hover:opacity-100 focus-within:opacity-100 transition-opacity duration-200">
        <button
          type="button"
          onClick={handleToggleFullscreen}
          title="ពេញអេក្រង់"
          aria-label="ពេញអេក្រង់"
          className="p-2 rounded-xl bg-slate-900/85 hover:bg-slate-800 border border-slate-700 text-slate-200"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>

      {/* Pure Slide Stage */}
      <div
        key={`${slidePayload.meta.key}-${animSeq}`}
        style={
          {
            width: `${scaledW}px`,
            height: `${scaledH}px`,
            '--slide-dur': `${castState.durationMs}ms`,
          } as React.CSSProperties
        }
        className={`relative shrink-0 ${animClass}`}
      >
        <div
          style={{
            width: `${logicalW}px`,
            height: `${totalH}px`,
            transform: `scale(${stageScale})`,
            transformOrigin: 'top left',
          }}
          className="absolute top-0 left-0 rounded-xl shadow-2xl overflow-hidden bg-white text-slate-900"
        >
          {/* Slide Header */}
          <div
            style={{ height: `${SLIDE_HEADER_HEIGHT}px` }}
            className="px-5 py-2 bg-slate-50 border-b border-slate-200 flex items-center"
          >
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-indigo-600 truncate tabular-nums">
                {formatPenSheetHeaderLabel(slidePayload.meta)}
              </div>
              <p className="text-sm font-bold text-slate-900 line-clamp-2 leading-snug mt-0.5">
                {slidePayload.questionText}
              </p>
            </div>
          </div>

          {/* Slide Body */}
          <div
            style={{
              width: `${logicalW}px`,
              height: `${bodyH}px`,
              ...(bgCss
                ? {
                    background: bgCss,
                    color: bgDark ? '#f8fafc' : '#0f172a',
                  }
                : {}),
            }}
            className={`relative presentation-paper-sheet ${
              bgCss ? (bgDark ? 'paper-bg-dark' : '') : slidePayload.paperStyle
            }`}
          >
            {bgCss && (
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 z-0 ${slidePayload.paperStyle} paper-pattern-transparent`}
              />
            )}

            <PaperWordEditor
              sheetKey={`tv::${slidePayload.meta.key}`}
              blocks={slidePayload.wordBlocks}
              paperStyle={slidePayload.paperStyle}
              paperWidth={logicalW}
              active={false}
              defaults={{
                fontFamily: 'khmer-battambang',
                fontSize: 16,
                color: bgDark ? '#f8fafc' : '#0f172a',
              }}
              onChangeBlocks={NOOP}
            />

            <PaperElementsOverlay
              elements={slidePayload.elements}
              interactive={false}
              addTextOnClick={false}
              passthroughBackground={true}
              selectedIds={[]}
              multiSelectMode={false}
              formatPainterActive={false}
              paperZoom={stageScale}
              onSelectIds={NOOP}
              onAddTextBoxAt={NOOP}
              onChangeElement={NOOP}
              onChangeElements={NOOP}
              onDeleteElement={NOOP}
            />

            {slidePayload.drawingDataUrl && (
              <img
                src={slidePayload.drawingDataUrl}
                alt=""
                draggable={false}
                className={`pointer-events-none absolute inset-0 w-full h-full object-contain z-15 ${
                  bgDark ? 'mix-blend-normal' : 'mix-blend-multiply'
                }`}
              />
            )}
          </div>
        </div>

        {/* Synced Presenter Laser Pointer (read-only indicator) */}
        {castState.pointerVisible && (
          <div
            data-testid="tv-synced-pointer"
            style={{
              left: `${Math.round(castState.pointerNormX * scaledW)}px`,
              top: `${Math.round(castState.pointerNormY * scaledH)}px`,
              transform: 'translate(-50%, -50%)',
            }}
            className="pointer-events-none absolute z-40"
          >
            {castState.pointerStyle === 'spotlight' ? (
              <div className="w-16 h-16 rounded-full bg-amber-300/30 border-2 border-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.85)]" />
            ) : (
              <div className="w-6 h-6 rounded-full bg-rose-500/80 border-2 border-white shadow-[0_0_18px_rgba(244,63,94,0.95)]" />
            )}
          </div>
        )}
      </div>
    </div>
  );
};
