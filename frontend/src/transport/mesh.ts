import { api } from '../lib/api';
import type { Alert, Member, Position, Signal, TourId } from '../lib/types';

// Lapisan transport peer-to-peer (mesh) untuk rombongan kecil (≤6 rider).
// Suara dan GPS berjalan langsung antar-HP lewat WebRTC.
// Server PHP hanya dipakai sebagai "kotak surat" signaling lewat polling.
// Kalau nanti pindah ke LiveKit, cukup buat kelas lain dengan event yang sama.

export type PeerState = 'connecting' | 'connected' | 'reconnecting' | 'offline';
export type LinkState = 'online' | 'offline';

export interface TransportEvents {
  members(members: Member[]): void;
  peerState(userId: number, state: PeerState): void;
  peerStream(userId: number, stream: MediaStream | null): void;
  peerPosition(userId: number, pos: Position): void;
  link(state: LinkState): void;
  /** SOS aktif menurut server (cadangan saat koneksi langsung putus). */
  alerts(alerts: Alert[]): void;
  /** Pembuat tour menyelesaikan tour. */
  ended(): void;
  /** Pesan langsung dari rider lain, misalnya SOS. */
  peerMessage(userId: number, msg: PeerMessage): void;
}

export type PeerMessage =
  | { t: 'sos'; reason: Alert['reason']; lat: number | null; lng: number | null; at: number }
  | { t: 'sos-off' }
  | { t: 'sos-ack'; to: number };

interface Peer {
  id: number;
  sid: string;
  pc: RTCPeerConnection;
  dc: RTCDataChannel | null;
  initiator: boolean;
  state: PeerState;
  busy: boolean; // sedang membuat offer/answer
  offerAt: number; // kapan offer terakhir dikirim (ms), 0 kalau sudah dijawab
  troubleSince: number; // kapan koneksi mulai bermasalah (ms), 0 kalau sehat
  restartAskedAt: number;
}

const IDLE_POLL = 4000;
const BUSY_POLL = 1000;
const OFFER_TIMEOUT = 12000;
const TROUBLE_GRACE = 3000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class MeshTransport {
  readonly sid = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  private peers = new Map<number, Peer>();
  private ice: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];
  private running = false;
  private failures = 0;
  private wake: (() => void) | null = null;
  private stream: MediaStream | null = null;

  constructor(private tourId: TourId, private myId: number, private on: TransportEvents) {}

  async start(localStream: MediaStream | null) {
    this.stream = localStream;
    this.running = true;
    try {
      this.ice = (await api.ice()).iceServers;
    } catch {
      /* tetap jalan dengan STUN default */
    }
    void this.loop();
  }

  stop() {
    this.running = false;
    this.wake?.();
    for (const p of this.peers.values()) {
      void api.signal(this.tourId, p.id, 'bye', { to_sid: p.sid, from_sid: this.sid }).catch(() => {});
      this.closePeer(p, false);
    }
    this.peers.clear();
  }

  setMuted(muted: boolean) {
    this.stream?.getAudioTracks().forEach((t) => (t.enabled = !muted));
  }

  /** Kirim pesan penting (SOS) ke semua rider yang tersambung langsung. Paket kecil, dikirim 3x supaya tahan paket hilang. */
  broadcast(msg: PeerMessage) {
    const data = JSON.stringify(msg);
    for (let i = 0; i < 3; i++) {
      setTimeout(() => {
        for (const p of this.peers.values()) {
          if (p.dc?.readyState === 'open') {
            try {
              p.dc.send(data);
            } catch {
              /* channel sedang ditutup */
            }
          }
        }
      }, i * 400);
    }
  }

  /** Kirim posisi ke semua rider yang tersambung langsung. Paket kecil, tanpa retransmit. */
  sendPosition(pos: Position) {
    const msg = JSON.stringify({ t: 'pos', ...pos });
    for (const p of this.peers.values()) {
      if (p.dc?.readyState === 'open') {
        try {
          p.dc.send(msg);
        } catch {
          /* channel sedang ditutup */
        }
      }
    }
  }

  // ---------- polling ----------

  private async loop() {
    while (this.running) {
      try {
        const res = await api.live(this.tourId, this.sid);
        if (!this.running) break;
        if (this.failures > 0) this.on.link('online');
        this.failures = 0;
        this.on.members(res.members);
        this.on.alerts(res.alerts ?? []);
        if (res.ended) {
          this.on.ended();
          break;
        }
        this.syncMembers(res.members);
        for (const s of res.signals) await this.handleSignal(s);
        this.watchdog();
      } catch {
        this.failures++;
        if (this.failures === 1) this.on.link('offline');
      }

      const pending = [...this.peers.values()].some((p) => p.state !== 'connected');
      const delay = this.failures
        ? Math.min(30000, 2000 * 2 ** (this.failures - 1))
        : pending
          ? BUSY_POLL
          : IDLE_POLL;
      await new Promise<void>((resolve) => {
        this.wake = resolve;
        void sleep(delay).then(() => resolve());
      });
      this.wake = null;
    }
  }

  private syncMembers(members: Member[]) {
    const seen = new Set<number>();
    for (const m of members) {
      if (m.id === this.myId) continue;
      seen.add(m.id);
      let peer = this.peers.get(m.id);

      if (!m.online || !m.sid) {
        if (peer) this.closePeer(peer);
        continue;
      }
      // Rider memuat ulang aplikasi → sesi baru, koneksi lama dibuang.
      if (peer && peer.sid !== m.sid) {
        this.closePeer(peer, false);
        peer = undefined;
      }
      if (!peer) {
        peer = this.createPeer(m.id, m.sid);
        if (peer.initiator) void this.sendOffer(peer, false);
      }
    }
    for (const p of [...this.peers.values()]) {
      if (!seen.has(p.id)) this.closePeer(p);
    }
  }

  /** Pemulihan otomatis: ICE restart, buat ulang koneksi, atau minta pihak lain memulai. */
  private watchdog() {
    const now = Date.now();
    for (const p of this.peers.values()) {
      if (p.busy) continue;
      const cs = p.pc.connectionState;

      if (p.initiator) {
        if (p.offerAt && now - p.offerAt > OFFER_TIMEOUT) {
          this.recreate(p); // offer tidak dijawab, ulangi dari awal
        } else if (cs === 'failed' || cs === 'closed') {
          this.recreate(p);
        } else if (cs === 'disconnected' && p.troubleSince && now - p.troubleSince > TROUBLE_GRACE && !p.offerAt) {
          void this.sendOffer(p, true); // ICE restart di koneksi yang sama
        }
      } else {
        const stuck =
          cs === 'failed' ||
          (cs === 'disconnected' && p.troubleSince && now - p.troubleSince > TROUBLE_GRACE * 2) ||
          (cs === 'new' && now - p.restartAskedAt > OFFER_TIMEOUT);
        if (stuck && now - p.restartAskedAt > OFFER_TIMEOUT) {
          p.restartAskedAt = now;
          void api.signal(this.tourId, p.id, 'restart', { to_sid: p.sid, from_sid: this.sid }).catch(() => {});
        }
      }
    }
  }

  // ---------- peer ----------

  private createPeer(id: number, sid: string): Peer {
    const pc = new RTCPeerConnection({ iceServers: this.ice, bundlePolicy: 'max-bundle' });
    const peer: Peer = {
      id,
      sid,
      pc,
      dc: null,
      initiator: this.myId < id, // aturan tetap: ID kecil selalu memulai, jadi tidak ada tabrakan offer
      state: 'connecting',
      busy: false,
      offerAt: 0,
      troubleSince: 0,
      restartAskedAt: Date.now(),
    };
    this.peers.set(id, peer);
    this.wire(peer);
    this.on.peerState(id, 'connecting');
    return peer;
  }

  private wire(peer: Peer) {
    const { pc } = peer;
    if (this.stream) {
      for (const track of this.stream.getAudioTracks()) pc.addTrack(track, this.stream);
    } else {
      pc.addTransceiver('audio', { direction: 'recvonly' });
    }

    pc.ontrack = (e) => this.on.peerStream(peer.id, e.streams[0] ?? new MediaStream([e.track]));

    pc.onconnectionstatechange = () => {
      if (this.peers.get(peer.id)?.pc !== pc) return;
      const cs = pc.connectionState;
      if (cs === 'connected') {
        peer.troubleSince = 0;
        this.setState(peer, 'connected');
      } else if (cs === 'disconnected' || cs === 'failed') {
        if (!peer.troubleSince) peer.troubleSince = Date.now();
        this.setState(peer, 'reconnecting');
        this.wake?.(); // percepat polling supaya pemulihan segera berjalan
      }
    };

    if (peer.initiator) {
      this.wireChannel(peer, pc.createDataChannel('gps', { ordered: false, maxRetransmits: 0 }));
    } else {
      pc.ondatachannel = (e) => this.wireChannel(peer, e.channel);
    }
  }

  private wireChannel(peer: Peer, dc: RTCDataChannel) {
    peer.dc = dc;
    dc.onmessage = (e) => {
      try {
        const m = JSON.parse(e.data);
        if (m.t === 'pos' && typeof m.lat === 'number' && typeof m.lng === 'number') {
          this.on.peerPosition(peer.id, { lat: m.lat, lng: m.lng, heading: m.heading ?? null, speed: m.speed ?? null, at: m.at });
        } else if (m.t === 'sos' || m.t === 'sos-off' || m.t === 'sos-ack') {
          this.on.peerMessage(peer.id, m as PeerMessage);
        }
      } catch {
        /* abaikan paket rusak */
      }
    };
  }

  private setState(peer: Peer, state: PeerState) {
    if (peer.state === state) return;
    peer.state = state;
    this.on.peerState(peer.id, state);
  }

  private recreate(peer: Peer) {
    this.closePeer(peer, false);
    const fresh = this.createPeer(peer.id, peer.sid);
    fresh.state = 'reconnecting';
    this.on.peerState(fresh.id, 'reconnecting');
    if (fresh.initiator) void this.sendOffer(fresh, false);
  }

  private closePeer(peer: Peer, notify = true) {
    peer.pc.onconnectionstatechange = null;
    peer.pc.ontrack = null;
    try {
      peer.dc?.close();
      peer.pc.close();
    } catch {
      /* sudah tertutup */
    }
    if (this.peers.get(peer.id) === peer) this.peers.delete(peer.id);
    this.on.peerStream(peer.id, null);
    if (notify) this.on.peerState(peer.id, 'offline');
  }

  // ---------- signaling ----------

  private async sendOffer(peer: Peer, iceRestart: boolean) {
    if (peer.busy) return;
    peer.busy = true;
    try {
      const offer = await peer.pc.createOffer({ iceRestart });
      await peer.pc.setLocalDescription({ type: 'offer', sdp: tuneOpus(offer.sdp ?? '') });
      await gatherIce(peer.pc);
      await api.signal(this.tourId, peer.id, 'offer', {
        sdp: peer.pc.localDescription?.sdp,
        restart: iceRestart,
        to_sid: peer.sid,
        from_sid: this.sid,
      });
      peer.offerAt = Date.now();
    } catch {
      peer.offerAt = Date.now() - OFFER_TIMEOUT; // biarkan watchdog mengulang
    } finally {
      peer.busy = false;
    }
  }

  private async handleSignal(s: Signal) {
    const p = s.payload as { sdp?: string; restart?: boolean; to_sid?: string; from_sid?: string };
    if (p.to_sid !== this.sid) return; // untuk sesi lama saya
    let peer = this.peers.get(s.from);
    if (!peer || peer.sid !== p.from_sid) return; // dari sesi lama pengirim

    if (s.kind === 'bye') {
      this.closePeer(peer);
      return;
    }

    if (s.kind === 'restart') {
      if (peer.initiator) this.recreate(peer);
      return;
    }

    if (s.kind === 'offer' && !peer.initiator && p.sdp) {
      // Offer baru (bukan ICE restart) berarti pihak lain membuat koneksi dari nol.
      if (!p.restart && peer.pc.remoteDescription) {
        this.closePeer(peer, false);
        peer = this.createPeer(s.from, p.from_sid);
      }
      peer.busy = true;
      try {
        await peer.pc.setRemoteDescription({ type: 'offer', sdp: p.sdp });
        const answer = await peer.pc.createAnswer();
        await peer.pc.setLocalDescription({ type: 'answer', sdp: tuneOpus(answer.sdp ?? '') });
        await gatherIce(peer.pc);
        await api.signal(this.tourId, peer.id, 'answer', {
          sdp: peer.pc.localDescription?.sdp,
          to_sid: peer.sid,
          from_sid: this.sid,
        });
        peer.restartAskedAt = Date.now();
      } catch {
        /* watchdog akan meminta ulang */
      } finally {
        peer.busy = false;
      }
      return;
    }

    if (s.kind === 'answer' && peer.initiator && p.sdp && peer.pc.signalingState === 'have-local-offer') {
      try {
        await peer.pc.setRemoteDescription({ type: 'answer', sdp: p.sdp });
        peer.offerAt = 0;
      } catch {
        this.recreate(peer);
      }
    }
  }
}

/** Tunggu semua kandidat ICE terkumpul (non-trickle), supaya cukup satu pesan per arah. */
function gatherIce(pc: RTCPeerConnection, timeout = 2500): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      pc.removeEventListener('icegatheringstatechange', check);
      resolve();
    };
    const check = () => pc.iceGatheringState === 'complete' && done();
    pc.addEventListener('icegatheringstatechange', check);
    setTimeout(done, timeout);
  });
}

/** Atur Opus untuk jalanan: FEC tahan paket hilang, DTX hemat kuota saat diam, bitrate 32 kbps. */
function tuneOpus(sdp: string): string {
  const pt = sdp.match(/a=rtpmap:(\d+) opus\/48000/i)?.[1];
  if (!pt) return sdp;
  return sdp.replace(new RegExp(`a=fmtp:${pt} ([^\\r\\n]*)`), (_line, params: string) => {
    const set = new Map(params.split(';').filter(Boolean).map((kv) => kv.split('=') as [string, string]));
    set.set('useinbandfec', '1');
    set.set('usedtx', '1');
    set.set('maxaveragebitrate', '32000');
    return `a=fmtp:${pt} ${[...set].map(([k, v]) => `${k}=${v}`).join(';')}`;
  });
}
