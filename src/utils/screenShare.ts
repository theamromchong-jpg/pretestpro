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

export function isScreenShareSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function')
  );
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
