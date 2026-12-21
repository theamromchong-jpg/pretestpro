import {
  auth,
  createViewerPeerDoc,
  deleteHostPeerDoc,
  subscribeHostPeersForRoom,
  subscribeViewerPeerDoc,
  updateHostPeerDoc,
  updateViewerPeerDoc,
  type ScreenSharePeerDoc,
} from '../firebase';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

const SIGNAL_CHANNEL_PREFIX = 'smart_exam_screen_share_v1_';

type LocalSignalMessage =
  | { type: 'viewer-join'; peerId: string }
  | { type: 'host-offer'; peerId: string; sdp: string }
  | { type: 'viewer-answer'; peerId: string; sdp: string }
  | { type: 'host-ice'; peerId: string; candidate: RTCIceCandidateInit }
  | { type: 'viewer-ice'; peerId: string; candidate: RTCIceCandidateInit }
  | { type: 'viewer-leave'; peerId: string }
  | { type: 'host-stop' };

export type ScreenShareSourceMode = 'display' | 'app' | 'camera';

export interface ScreenShareCapabilities {
  supportsDisplayMedia: boolean;
  supportsAppCanvasMirror: boolean;
  supportsCameraShare: boolean;
  isMobileOrTablet: boolean;
  defaultSource: ScreenShareSourceMode;
}

export function isScreenShareSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function')
  );
}

export function isCameraShareSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function')
  );
}

export function isAppCanvasMirrorSupported(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const probe = document.createElement('canvas');
    return typeof probe.captureStream === 'function';
  } catch {
    return false;
  }
}

export function detectIsMobileOrTablet(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/Android|iPhone|iPad|iPod|Mobile|Tablet|Silk|Kindle/i.test(ua)) {
    return true;
  }
  // iPadOS 13+ desktop UA detection
  if (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1) {
    return true;
  }
  return false;
}

export function detectScreenShareCapabilities(): ScreenShareCapabilities {
  const supportsDisplayMedia = isScreenShareSupported();
  const supportsAppCanvasMirror = isAppCanvasMirrorSupported();
  const supportsCameraShare = isCameraShareSupported();
  const isMobileOrTablet = detectIsMobileOrTablet();

  let defaultSource: ScreenShareSourceMode = 'app';
  if (supportsDisplayMedia && !isMobileOrTablet) {
    defaultSource = 'display';
  } else if (supportsAppCanvasMirror) {
    defaultSource = 'app';
  } else if (supportsDisplayMedia) {
    defaultSource = 'display';
  } else if (supportsCameraShare) {
    defaultSource = 'camera';
  }

  return {
    supportsDisplayMedia,
    supportsAppCanvasMirror,
    supportsCameraShare,
    isMobileOrTablet,
    defaultSource,
  };
}

/**
 * Acquires a full-screen/window/tab MediaStream on PC and supported browsers/tablets.
 * Gracefully relaxes constraints if the device rejects frameRate hints.
 */
export async function acquireDisplayShareStream(): Promise<MediaStream> {
  if (!isScreenShareSupported()) {
    throw Object.assign(new Error('getDisplayMedia not supported'), {
      name: 'NotSupportedError',
    });
  }
  try {
    return await navigator.mediaDevices.getDisplayMedia({
      video: {
        frameRate: { ideal: 24, max: 30 },
      },
      audio: false,
    });
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'OverconstrainedError' || name === 'TypeError') {
      return await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
    }
    throw err;
  }
}

/**
 * Acquires a live rear/front camera MediaStream (great for sharing physical paper/whiteboards
 * from any Android phone, iPhone, Android tablet, iPad, or laptop webcam).
 */
export async function acquireCameraShareStream(
  facingMode: 'environment' | 'user' = 'environment'
): Promise<MediaStream> {
  if (!isCameraShareSupported()) {
    throw Object.assign(new Error('getUserMedia not supported'), {
      name: 'NotSupportedError',
    });
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    });
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'OverconstrainedError' || name === 'TypeError') {
      return await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false,
      });
    }
    throw err;
  }
}

export interface AppMirrorFrameSnapshot {
  headerLabel: string;
  questionText: string;
  paperStyle: string;
  paperBackgroundCss?: string;
  paperBackgroundDark?: boolean;
  logicalWidth: number;
  logicalHeight: number;
  wordBlocks: Array<{
    text: string;
    fontSize?: number;
    bold?: boolean;
    italic?: boolean;
    color?: string;
    align?: 'left' | 'center' | 'right' | 'justify';
  }>;
  elements: Array<{
    id: string;
    type: 'textbox' | 'table' | 'image';
    x: number;
    y: number;
    width: number;
    height?: number;
    text?: string;
    fontSize?: number;
    bold?: boolean;
    italic?: boolean;
    color?: string;
    boxed?: boolean;
    rows?: number;
    cols?: number;
    cells?: string[][];
    borderRadius?: number;
    borderWidth?: number;
    borderColor?: string;
    rotation?: number;
    src?: string;
    align?: 'left' | 'center' | 'right';
    zIndex?: number;
  }>;
  inkCanvas?: HTMLCanvasElement | null;
  inkDataUrl?: string;
  pointerVisible?: boolean;
  pointerNormX?: number;
  pointerNormY?: number;
  pointerStyle?: 'laser' | 'spotlight' | 'arrow';
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 40,
  align: CanvasTextAlign = 'left'
): number {
  if (!text) return y;
  ctx.textAlign = align;
  const paragraphs = text.split('\n');
  let cursorY = y;
  let lineCount = 0;

  for (const para of paragraphs) {
    if (lineCount >= maxLines) break;
    if (!para) {
      cursorY += lineHeight * 0.6;
      lineCount += 1;
      continue;
    }
    // Split by spaces first; for Khmer words without spaces also allow safe char-level wrap
    const tokens = para.includes(' ') ? para.split(/(\s+)/) : Array.from(para);
    let line = '';
    for (const token of tokens) {
      const candidate = line + token;
      if (ctx.measureText(candidate).width > maxWidth && line.length > 0) {
        ctx.fillText(line.trimEnd(), x, cursorY);
        line = token.trimStart();
        cursorY += lineHeight;
        lineCount += 1;
        if (lineCount >= maxLines) break;
      } else {
        line = candidate;
      }
    }
    if (line && lineCount < maxLines) {
      ctx.fillText(line.trimEnd(), x, cursorY);
      cursorY += lineHeight;
      lineCount += 1;
    }
  }
  return cursorY;
}

function parseFirstColorStop(css?: string): string | null {
  if (!css) return null;
  const match = css.match(/(#[0-9a-fA-F]{3,8}|rgba?\([^)]+\))/);
  return match ? match[1] : null;
}

/**
 * Generates a live WebRTC-compatible MediaStream mirroring the app's active slide stage,
 * real-time pen strokes, text/image elements, and laser pointer at ~18fps.
 * Works on ALL Android phones/WebAPK, iPhones, iPads, tablets, and desktop browsers.
 */
export class AppScreenMirrorStream {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly stream: MediaStream;
  private readonly getSnapshot: () => AppMirrorFrameSnapshot | null;
  private readonly imageCache = new Map<string, HTMLImageElement>();
  private timerId: number | null = null;
  private disposed = false;

  constructor(
    getSnapshot: () => AppMirrorFrameSnapshot | null,
    options?: { width?: number; height?: number; fps?: number }
  ) {
    this.getSnapshot = getSnapshot;
    const width = options?.width ?? 1280;
    const height = options?.height ?? 720;
    const fps = options?.fps ?? 18;

    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable');
    }
    this.ctx = ctx;

    // Initial frame immediately so WebRTC captures non-black video right away
    this.renderFrame();
    this.stream = this.canvas.captureStream(fps);

    const intervalMs = Math.max(40, Math.round(1000 / fps));
    this.timerId = window.setInterval(() => {
      if (!this.disposed) {
        this.renderFrame();
      }
    }, intervalMs);
  }

  getMediaStream(): MediaStream {
    return this.stream;
  }

  private getCachedImage(src: string): HTMLImageElement | null {
    if (!src) return null;
    const existing = this.imageCache.get(src);
    if (existing) {
      return existing.complete && existing.naturalWidth > 0 ? existing : null;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = src;
    this.imageCache.set(src, img);
    if (this.imageCache.size > 24) {
      const oldestKey = this.imageCache.keys().next().value;
      if (oldestKey) this.imageCache.delete(oldestKey);
    }
    return null;
  }

  private renderFrame() {
    const { ctx, canvas } = this;
    const W = canvas.width;
    const H = canvas.height;

    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, W, H);

    const snap = this.getSnapshot();
    if (!snap) {
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 28px "Battambang", "Noto Sans Khmer", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('កំពុងរៀបចំអេក្រង់ផ្ទាល់...', W / 2, H / 2);
      return;
    }

    const headerH = 72;
    const totalLogicalW = Math.max(400, snap.logicalWidth);
    const totalLogicalH = Math.max(300, snap.logicalHeight) + headerH;
    const pad = 16;
    const scale = Math.min((W - pad * 2) / totalLogicalW, (H - pad * 2) / totalLogicalH);
    const drawW = totalLogicalW * scale;
    const drawH = totalLogicalH * scale;
    const originX = (W - drawW) / 2;
    const originY = (H - drawH) / 2;

    ctx.save();
    ctx.translate(originX, originY);
    ctx.scale(scale, scale);

    // Rounded card clip
    ctx.beginPath();
    ctx.roundRect(0, 0, totalLogicalW, totalLogicalH, 12);
    ctx.clip();

    // Header band
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, totalLogicalW, headerH);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, headerH - 1, totalLogicalW, 1);

    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#4f46e5';
    ctx.font = '700 13px "Battambang", "Noto Sans Khmer", sans-serif';
    ctx.fillText(snap.headerLabel || '', 20, 12);

    ctx.fillStyle = '#0f172a';
    ctx.font = '700 15px "Battambang", "Noto Sans Khmer", sans-serif';
    drawWrappedText(ctx, snap.questionText || '', 20, 32, totalLogicalW - 40, 20, 2, 'left');

    // Paper body background
    const bodyY = headerH;
    const bodyH = Math.max(300, snap.logicalHeight);
    const bgSolid = parseFirstColorStop(snap.paperBackgroundCss);
    const isDark = Boolean(snap.paperBackgroundDark);

    ctx.fillStyle = bgSolid || (isDark ? '#0f172a' : '#ffffff');
    ctx.fillRect(0, bodyY, totalLogicalW, bodyH);

    // Subtle paper pattern lines (grid / ruled) matching real sheet
    if (snap.paperStyle.includes('grid')) {
      ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.18)' : 'rgba(99,102,241,0.16)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < totalLogicalW; gx += 28) {
        ctx.beginPath();
        ctx.moveTo(gx, bodyY);
        ctx.lineTo(gx, bodyY + bodyH);
        ctx.stroke();
      }
      for (let gy = bodyY; gy < bodyY + bodyH; gy += 28) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(totalLogicalW, gy);
        ctx.stroke();
      }
    } else if (snap.paperStyle.includes('ruled') || snap.paperStyle.includes('lined')) {
      ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.2)' : 'rgba(59,130,246,0.2)';
      ctx.lineWidth = 1;
      for (let gy = bodyY + 34; gy < bodyY + bodyH; gy += 34) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(totalLogicalW, gy);
        ctx.stroke();
      }
    }

    // Word blocks
    let wordCursorY = bodyY + 28;
    for (const block of snap.wordBlocks) {
      if (!block.text) {
        wordCursorY += 16;
        continue;
      }
      const fSize = Math.max(11, Math.min(48, block.fontSize ?? 16));
      ctx.font = `${block.italic ? 'italic ' : ''}${block.bold ? '700 ' : '400 '}${fSize}px "Battambang", "Noto Sans Khmer", sans-serif`;
      ctx.fillStyle = block.color || (isDark ? '#f8fafc' : '#0f172a');
      const align =
        block.align === 'center' ? 'center' : block.align === 'right' ? 'right' : 'left';
      const anchorX =
        align === 'center'
          ? totalLogicalW / 2
          : align === 'right'
            ? totalLogicalW - 36
            : 36;
      wordCursorY = drawWrappedText(
        ctx,
        block.text,
        anchorX,
        wordCursorY,
        totalLogicalW - 72,
        fSize * 1.55,
        18,
        align
      );
      wordCursorY += 6;
      if (wordCursorY > bodyY + bodyH - 20) break;
    }

    // Sorted paper elements (images, textboxes, and tables)
    const sortedEls = [...snap.elements].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));
    for (const el of sortedEls) {
      ctx.save();
      const ex = el.x;
      const ey = bodyY + el.y;
      const ew = Math.max(10, el.width);
      const eh = Math.max(24, el.height ?? 48);

      if (el.rotation) {
        ctx.translate(ex + ew / 2, ey + eh / 2);
        ctx.rotate((el.rotation * Math.PI) / 180);
        ctx.translate(-(ex + ew / 2), -(ey + eh / 2));
      }

      if (el.type === 'image' && el.src) {
        const img = this.getCachedImage(el.src);
        if (img) {
          if (el.borderRadius) {
            ctx.beginPath();
            ctx.roundRect(ex, ey, ew, eh, el.borderRadius);
            ctx.clip();
          }
          ctx.drawImage(img, ex, ey, ew, eh);
          if (el.borderWidth && el.borderColor) {
            ctx.strokeStyle = el.borderColor;
            ctx.lineWidth = el.borderWidth;
            ctx.strokeRect(ex, ey, ew, eh);
          }
        }
      } else if (el.type === 'textbox') {
        if (el.boxed) {
          ctx.fillStyle = isDark ? 'rgba(30,41,59,0.85)' : 'rgba(255,255,255,0.92)';
          ctx.strokeStyle = isDark ? '#64748b' : '#cbd5e1';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(ex, ey, ew, eh, el.borderRadius ?? 6);
          ctx.fill();
          ctx.stroke();
        }
        const fSize = Math.max(11, Math.min(64, el.fontSize ?? 16));
        ctx.font = `${el.italic ? 'italic ' : ''}${el.bold ? '700 ' : '400 '}${fSize}px "Battambang", "Noto Sans Khmer", sans-serif`;
        ctx.fillStyle = el.color || (isDark ? '#f8fafc' : '#0f172a');
        const align = el.align ?? 'left';
        const anchorX =
          align === 'center' ? ex + ew / 2 : align === 'right' ? ex + ew - 8 : ex + 8;
        drawWrappedText(
          ctx,
          el.text || '',
          anchorX,
          ey + 8,
          Math.max(20, ew - 16),
          fSize * 1.4,
          24,
          align
        );
      } else if (el.type === 'table' && el.cells && el.cells.length > 0) {
        const rows = Math.max(1, el.rows ?? el.cells.length);
        const cols = Math.max(1, el.cols ?? (el.cells[0]?.length || 1));
        const cellW = ew / cols;
        const cellH = Math.max(32, Math.min(54, Math.max(32, (el.fontSize ?? 14) * 2.2)));
        ctx.strokeStyle = isDark ? '#64748b' : '#94a3b8';
        ctx.lineWidth = 1.2;
        ctx.font = `400 ${Math.max(11, el.fontSize ?? 14)}px "Battambang", "Noto Sans Khmer", sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        for (let r = 0; r < rows; r += 1) {
          for (let c = 0; c < cols; c += 1) {
            const cx = ex + c * cellW;
            const cy = ey + r * cellH;
            ctx.fillStyle =
              r === 0
                ? isDark
                  ? 'rgba(51,65,85,0.8)'
                  : 'rgba(241,245,249,0.95)'
                : isDark
                  ? 'rgba(15,23,42,0.5)'
                  : 'rgba(255,255,255,0.85)';
            ctx.fillRect(cx, cy, cellW, cellH);
            ctx.strokeRect(cx, cy, cellW, cellH);
            const cellText = el.cells[r]?.[c] ?? '';
            if (cellText) {
              ctx.fillStyle = el.color || (isDark ? '#f8fafc' : '#0f172a');
              ctx.fillText(cellText.slice(0, 40), cx + 6, cy + cellH / 2, Math.max(8, cellW - 12));
            }
          }
        }
        ctx.textBaseline = 'top';
      }
      ctx.restore();
    }

    // Live ink layer: prefer active mounted canvas for instant real-time pen strokes!
    if (snap.inkCanvas && snap.inkCanvas.width > 0 && snap.inkCanvas.height > 0) {
      ctx.drawImage(snap.inkCanvas, 0, bodyY, totalLogicalW, bodyH);
    } else if (snap.inkDataUrl) {
      const inkImg = this.getCachedImage(snap.inkDataUrl);
      if (inkImg) {
        ctx.drawImage(inkImg, 0, bodyY, totalLogicalW, bodyH);
      }
    }

    // Live laser pointer / spotlight / arrow overlay
    if (snap.pointerVisible) {
      const px = (snap.pointerNormX ?? 0.5) * totalLogicalW;
      const py = (snap.pointerNormY ?? 0.5) * totalLogicalH;
      ctx.save();
      if (snap.pointerStyle === 'spotlight') {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.30)';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(px, py, 32, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (snap.pointerStyle === 'arrow') {
        ctx.translate(px, py);
        ctx.fillStyle = '#2563eb';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, 26);
        ctx.lineTo(7, 19);
        ctx.lineTo(13, 30);
        ctx.lineTo(17, 28);
        ctx.lineTo(11, 17);
        ctx.lineTo(20, 17);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(244, 63, 94, 0.85)';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(px, py, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    for (const track of this.stream.getTracks()) {
      try {
        track.stop();
      } catch {
        // Ignore stop error
      }
    }
    this.imageCache.clear();
  }
}

function safeParseCandidates(raw: string): RTCIceCandidateInit[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function generatePeerId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `v_${Date.now().toString(36)}_${rand}`;
}

/**
 * Host-side WebRTC screen-share broadcaster.
 * - Same-device LCD tabs connect instantaneously via BroadcastChannel (zero internet/auth).
 * - Remote Smart TVs & scanned mobile phones connect peer-to-peer via Firestore signaling (zero account needed on viewers).
 */
export class HostScreenShareManager {
  private readonly code: string;
  private readonly stream: MediaStream;
  private readonly localChannel: BroadcastChannel | null;
  private readonly peers = new Map<
    string,
    {
      pc: RTCPeerConnection;
      transport: 'local' | 'cloud';
      hostCandidates: RTCIceCandidateInit[];
      addedViewerCandidates: number;
      answerApplied: boolean;
      iceTimer: number | null;
    }
  >();
  private unsubCloudPeers: (() => void) | null = null;
  private closed = false;
  private readonly onPeerCountChange?: (count: number) => void;

  constructor(
    code: string,
    stream: MediaStream,
    onPeerCountChange?: (count: number) => void
  ) {
    this.code = code;
    this.stream = stream;
    this.onPeerCountChange = onPeerCountChange;

    let ch: BroadcastChannel | null = null;
    try {
      if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
        ch = new BroadcastChannel(`${SIGNAL_CHANNEL_PREFIX}${code}`);
        ch.onmessage = (evt: MessageEvent<LocalSignalMessage>) => {
          void this.handleLocalMessage(evt.data);
        };
      }
    } catch {
      ch = null;
    }
    this.localChannel = ch;

    if (auth.currentUser) {
      this.unsubCloudPeers = subscribeHostPeersForRoom(code, (docs) => {
        if (this.closed) return;
        for (const doc of docs) {
          void this.handleCloudPeerDoc(doc);
        }
      });
    }
  }

  private emitPeerCount() {
    this.onPeerCountChange?.(this.peers.size);
  }

  private async createPeer(peerId: string, transport: 'local' | 'cloud') {
    this.closePeer(peerId, false);
    const pc = new RTCPeerConnection(RTC_CONFIG);
    for (const track of this.stream.getTracks()) {
      pc.addTrack(track, this.stream);
    }

    const entry = {
      pc,
      transport,
      hostCandidates: [] as RTCIceCandidateInit[],
      addedViewerCandidates: 0,
      answerApplied: false,
      iceTimer: null as number | null,
    };
    this.peers.set(peerId, entry);
    this.emitPeerCount();

    pc.onicecandidate = (evt) => {
      if (this.closed || !evt.candidate) return;
      const cand = evt.candidate.toJSON();
      if (transport === 'local') {
        this.localChannel?.postMessage({
          type: 'host-ice',
          peerId,
          candidate: cand,
        } satisfies LocalSignalMessage);
      } else {
        entry.hostCandidates.push(cand);
        if (entry.iceTimer !== null) window.clearTimeout(entry.iceTimer);
        entry.iceTimer = window.setTimeout(() => {
          entry.iceTimer = null;
          if (!this.closed && this.peers.has(peerId)) {
            void updateHostPeerDoc(this.code, peerId, {
              hostCandidates: JSON.stringify(entry.hostCandidates.slice(-40)),
              status: entry.answerApplied ? 'connected' : 'offering',
            }).catch(() => undefined);
          }
        }, 250);
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.closePeer(peerId, transport === 'cloud');
      }
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    const sdp = offer.sdp || '';

    if (transport === 'local') {
      this.localChannel?.postMessage({
        type: 'host-offer',
        peerId,
        sdp,
      } satisfies LocalSignalMessage);
    } else {
      await updateHostPeerDoc(this.code, peerId, {
        offerSdp: sdp,
        hostCandidates: JSON.stringify(entry.hostCandidates.slice(-40)),
        status: 'offering',
      }).catch(() => undefined);
    }
  }

  private async handleLocalMessage(msg: LocalSignalMessage) {
    if (this.closed || !msg) return;
    if (msg.type === 'viewer-join') {
      await this.createPeer(msg.peerId, 'local').catch(() => undefined);
    } else if (msg.type === 'viewer-answer') {
      const entry = this.peers.get(msg.peerId);
      if (entry && !entry.answerApplied) {
        entry.answerApplied = true;
        await entry.pc
          .setRemoteDescription({ type: 'answer', sdp: msg.sdp })
          .catch(() => undefined);
      }
    } else if (msg.type === 'viewer-ice') {
      const entry = this.peers.get(msg.peerId);
      if (entry) {
        await entry.pc.addIceCandidate(msg.candidate).catch(() => undefined);
      }
    } else if (msg.type === 'viewer-leave') {
      this.closePeer(msg.peerId, false);
    }
  }

  private async handleCloudPeerDoc(doc: ScreenSharePeerDoc) {
    if (this.closed) return;
    if (doc.status === 'closed') {
      this.closePeer(doc.peerId, true);
      return;
    }

    let entry = this.peers.get(doc.peerId);
    if (!entry && doc.status === 'waiting') {
      await this.createPeer(doc.peerId, 'cloud').catch(() => undefined);
      entry = this.peers.get(doc.peerId);
    }
    if (!entry) return;

    if (doc.answerSdp && !entry.answerApplied) {
      entry.answerApplied = true;
      await entry.pc
        .setRemoteDescription({ type: 'answer', sdp: doc.answerSdp })
        .catch(() => undefined);
    }

    const cands = safeParseCandidates(doc.viewerCandidates);
    while (entry.addedViewerCandidates < cands.length) {
      const cand = cands[entry.addedViewerCandidates];
      entry.addedViewerCandidates += 1;
      await entry.pc.addIceCandidate(cand).catch(() => undefined);
    }
  }

  private closePeer(peerId: string, deleteDoc: boolean) {
    const entry = this.peers.get(peerId);
    if (!entry) return;
    if (entry.iceTimer !== null) window.clearTimeout(entry.iceTimer);
    try {
      entry.pc.close();
    } catch {
      // Ignore close error
    }
    this.peers.delete(peerId);
    this.emitPeerCount();
    if (deleteDoc && auth.currentUser) {
      void deleteHostPeerDoc(this.code, peerId);
    }
  }

  dispose() {
    if (this.closed) return;
    this.closed = true;
    try {
      this.localChannel?.postMessage({ type: 'host-stop' } satisfies LocalSignalMessage);
      this.localChannel?.close();
    } catch {
      // Ignore close error
    }
    this.unsubCloudPeers?.();
    const ids = Array.from(this.peers.keys());
    for (const id of ids) {
      const entry = this.peers.get(id);
      this.closePeer(id, entry?.transport === 'cloud');
    }
  }
}

export type ScreenShareViewerStatus = 'connecting' | 'connected' | 'error';

/**
 * Viewer-side WebRTC receiver for Smart TV, LCD, and scanned mobile phones.
 * Zero login required.
 */
export class ViewerScreenShareClient {
  private readonly code: string;
  private readonly peerId: string;
  private readonly transport: 'local' | 'cloud';
  private readonly pc: RTCPeerConnection;
  private localChannel: BroadcastChannel | null = null;
  private unsubPeer: (() => void) | null = null;
  private readonly viewerCandidates: RTCIceCandidateInit[] = [];
  private addedHostCandidates = 0;
  private offerApplied = false;
  private iceTimer: number | null = null;
  private closed = false;

  constructor(
    code: string,
    preferLocal: boolean,
    callbacks: {
      onStream: (stream: MediaStream) => void;
      onStatus: (status: ScreenShareViewerStatus) => void;
    }
  ) {
    this.code = code;
    this.peerId = generatePeerId();
    this.transport = preferLocal ? 'local' : 'cloud';
    this.pc = new RTCPeerConnection(RTC_CONFIG);

    callbacks.onStatus('connecting');

    this.pc.ontrack = (evt) => {
      if (this.closed) return;
      const stream = evt.streams?.[0] ?? new MediaStream([evt.track]);
      callbacks.onStream(stream);
      callbacks.onStatus('connected');
    };

    this.pc.onconnectionstatechange = () => {
      if (this.closed) return;
      if (this.pc.connectionState === 'connected') {
        callbacks.onStatus('connected');
      } else if (this.pc.connectionState === 'failed') {
        callbacks.onStatus('error');
      }
    };

    this.pc.onicecandidate = (evt) => {
      if (this.closed || !evt.candidate) return;
      const cand = evt.candidate.toJSON();
      if (this.transport === 'local') {
        this.localChannel?.postMessage({
          type: 'viewer-ice',
          peerId: this.peerId,
          candidate: cand,
        } satisfies LocalSignalMessage);
      } else {
        this.viewerCandidates.push(cand);
        if (this.iceTimer !== null) window.clearTimeout(this.iceTimer);
        this.iceTimer = window.setTimeout(() => {
          this.iceTimer = null;
          if (!this.closed) {
            void updateViewerPeerDoc(this.code, this.peerId, {
              viewerCandidates: JSON.stringify(this.viewerCandidates.slice(-40)),
              status: this.offerApplied ? 'connected' : 'offering',
            }).catch(() => undefined);
          }
        }, 250);
      }
    };

    if (this.transport === 'local') {
      try {
        if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
          this.localChannel = new BroadcastChannel(`${SIGNAL_CHANNEL_PREFIX}${code}`);
          this.localChannel.onmessage = (evt: MessageEvent<LocalSignalMessage>) => {
            void this.handleLocalMessage(evt.data);
          };
          this.localChannel.postMessage({
            type: 'viewer-join',
            peerId: this.peerId,
          } satisfies LocalSignalMessage);
        }
      } catch {
        callbacks.onStatus('error');
      }
    } else {
      void this.startCloudHandshake(callbacks.onStatus);
    }
  }

  private async startCloudHandshake(
    onStatus: (status: ScreenShareViewerStatus) => void,
    retryCount = 0
  ) {
    try {
      await createViewerPeerDoc(this.code, this.peerId);
      if (this.closed) return;
      this.unsubPeer = subscribeViewerPeerDoc(this.code, this.peerId, (doc) => {
        if (this.closed || !doc) return;
        void this.handleCloudPeerDoc(doc);
      });
    } catch {
      if (this.closed) return;
      if (retryCount < 2) {
        window.setTimeout(() => {
          if (!this.closed) {
            void this.startCloudHandshake(onStatus, retryCount + 1);
          }
        }, 650);
      } else {
        onStatus('error');
      }
    }
  }

  private async handleLocalMessage(msg: LocalSignalMessage) {
    if (this.closed || !msg) return;
    if (msg.type === 'host-offer' && msg.peerId === this.peerId && !this.offerApplied) {
      this.offerApplied = true;
      await this.pc.setRemoteDescription({ type: 'offer', sdp: msg.sdp }).catch(() => undefined);
      const answer = await this.pc.createAnswer();
      await this.pc.setLocalDescription(answer);
      this.localChannel?.postMessage({
        type: 'viewer-answer',
        peerId: this.peerId,
        sdp: answer.sdp || '',
      } satisfies LocalSignalMessage);
    } else if (msg.type === 'host-ice' && msg.peerId === this.peerId) {
      await this.pc.addIceCandidate(msg.candidate).catch(() => undefined);
    } else if (msg.type === 'host-stop') {
      this.dispose();
    }
  }

  private async handleCloudPeerDoc(doc: ScreenSharePeerDoc) {
    if (this.closed) return;
    if (doc.offerSdp && !this.offerApplied) {
      this.offerApplied = true;
      await this.pc
        .setRemoteDescription({ type: 'offer', sdp: doc.offerSdp })
        .catch(() => undefined);
      const answer = await this.pc.createAnswer();
      await this.pc.setLocalDescription(answer);
      await updateViewerPeerDoc(this.code, this.peerId, {
        answerSdp: answer.sdp || '',
        viewerCandidates: JSON.stringify(this.viewerCandidates.slice(-40)),
        status: 'connected',
      }).catch(() => undefined);
    }
    const cands = safeParseCandidates(doc.hostCandidates);
    while (this.addedHostCandidates < cands.length) {
      const cand = cands[this.addedHostCandidates];
      this.addedHostCandidates += 1;
      await this.pc.addIceCandidate(cand).catch(() => undefined);
    }
  }

  dispose() {
    if (this.closed) return;
    this.closed = true;
    if (this.iceTimer !== null) window.clearTimeout(this.iceTimer);
    if (this.transport === 'local') {
      try {
        this.localChannel?.postMessage({
          type: 'viewer-leave',
          peerId: this.peerId,
        } satisfies LocalSignalMessage);
        this.localChannel?.close();
      } catch {
        // Ignore close errors
      }
    } else {
      this.unsubPeer?.();
      void updateViewerPeerDoc(this.code, this.peerId, { status: 'closed' }).catch(
        () => undefined
      );
    }
    try {
      this.pc.close();
    } catch {
      // Ignore close error
    }
  }
}
