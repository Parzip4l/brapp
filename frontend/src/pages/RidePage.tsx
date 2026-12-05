import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { navigate, useApp } from '../App';
import { Bike, Plate } from '../components/Bike';
import { RideMap, type CameraMode, type RiderPin } from '../components/RideMap';
import { api } from '../lib/api';
import { audioContext, watchSpeaking } from '../lib/audio';
import { bearing, distance, formatAgo, formatDistance, formatSpeed } from '../lib/geo';
import { fetchApproachRoute, formatClock, formatDay, formatDuration, formatKm, kindLabel } from '../lib/routing';
import { setThemeLocation, setThemePref, useTheme, type ThemePref } from '../lib/theme';
import { InviteQr } from '../components/InviteQr';
import { RiderShowcaseModal } from '../components/RiderShowcaseModal';
import { ShareIcon, ShareStoryModal } from '../components/ShareStoryModal';
import { formatRp, TourDues } from '../components/TourDues';
import { GpsAutoNotice, SafetyChecklistBox } from '../components/TourExtras';
import { inviteLink } from '../lib/invite';
import { buildTourShareFromLobby } from '../lib/storyCard';
import { AlertModal, AlertStrip, MySosBanner, SosButton, SosSheet, type AlertView } from '../components/Sos';
import { playAlarm, smsLink } from '../lib/sos';
import { nativeStartRide, nativeStopRide } from '../lib/nativeBridge';
import {
  clearPendingSos,
  enqueuePosition,
  flushQueuedPositions,
  getQueuedPositions,
  loadPendingSos,
  loadTourCache,
  prefetchRouteMap,
  savePendingSos,
  saveTourCache,
} from '../lib/offline';
import type { Alert, Member, Position, RouteLine, SosReason, Tour, TourDue, TourRoute } from '../lib/types';
import { MeshTransport, type LinkState, type PeerMessage, type PeerState } from '../transport/mesh';

const STALE_AFTER = 60; // detik

export function RidePage({ tourId }: { tourId: string }) {
  const cached = useMemo(() => loadTourCache(tourId), [tourId]);
  const [tour, setTour] = useState<Tour | null>(cached?.tour ?? null);
  const [members, setMembers] = useState<Member[]>(cached?.members ?? []);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [route, setRoute] = useState<TourRoute | null>(cached?.route ?? null);
  const [dues, setDues] = useState<TourDue[]>([]);

  useEffect(() => {
    api
      .route(tourId)
      .then((r) => {
        setRoute(r);
        saveTourCache(tourId, { route: r });
      })
      .catch(() => {
        /* tetap pakai rute dari cache offline jika tersedia */
      });
  }, [tourId]);

  // Data awal + polling ringan selama di lobi (otomatis simpan cache untuk offline).
  useEffect(() => {
    let stop = false;
    const load = () => {
      api
        .tour(tourId)
        .then((r) => {
          if (stop) return;
          // Tour yang sudah selesai langsung dibuka di halaman riwayat.
          if (r.tour.ended_at) return navigate(`/riwayat/${tourId}`);
          setTour(r.tour);
          setMembers(r.members);
          setError(null);
          saveTourCache(tourId, { tour: r.tour, members: r.members });
        })
        .catch((e) => !stop && setError(e.message));
      api
        .dues(tourId)
        .then((r) => !stop && setDues(r.dues))
        .catch(() => {});
    };
    void load();
    const t = setInterval(() => !live && load(), 5000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [tourId, live]);

  if (error && !tour) {
    return (
      <div className="page center-page">
        <p className="form-error">{error}</p>
        <a className="btn btn-secondary" href="#/">Kembali ke beranda</a>
      </div>
    );
  }
  if (!tour) return <div className="boot" aria-busy="true" />;

  return live ? (
    <LiveRide tour={tour} route={route} initialMembers={members} onEnd={() => setLive(false)} />
  ) : (
    <Lobby tour={tour} route={route} members={members} dues={dues} onDuesChange={setDues} onStart={() => setLive(true)} />
  );
}

// ---------------- Lobi ----------------

function Lobby({
  tour,
  route,
  members,
  dues,
  onDuesChange,
  onStart,
}: {
  tour: Tour;
  route: TourRoute | null;
  members: Member[];
  dues: TourDue[];
  onDuesChange(next: TourDue[]): void;
  onStart(): void;
}) {
  const { user, toast } = useApp();
  const [showQr, setShowQr] = useState(false);
  const [tab, setTab] = useState<'info' | 'members' | 'dues'>('info');
  const [showcaseId, setShowcaseId] = useState<number | null>(null);
  const [storyOpen, setStoryOpen] = useState(false);
  const storyPayload = useMemo(
    () => (storyOpen ? buildTourShareFromLobby(tour, route, members.length, user) : null),
    [storyOpen, tour, route, members.length, user],
  );

  const onlineCount = members.filter((m) => m.online).length;
  const myUnpaidDues = dues.filter((d) => (d.payments.find((p) => p.user_id === user.id)?.status ?? 'unpaid') === 'unpaid');
  const myUnpaidTotal = myUnpaidDues.reduce((sum, d) => sum + d.amount, 0);
  const pendingVerify = tour.is_owner
    ? dues.reduce((sum, d) => sum + d.payments.filter((p) => p.status === 'claimed').length, 0)
    : 0;
  const duesAlertCount = tour.is_owner ? pendingVerify : myUnpaidDues.length;

  async function share() {
    // Link undangan: dibuka → login/daftar → langsung bergabung. Kode tetap disertakan untuk diketik manual.
    const link = inviteLink(tour.invite_code);
    const text = `Gabung tour "${tour.name}" di Brendy App. Buka link ini, atau masukkan kode ${tour.invite_code}.`;
    try {
      if (navigator.share) await navigator.share({ title: 'Brendy App', text, url: link });
      else {
        await navigator.clipboard.writeText(`${text}\n${link}`);
        toast('Link undangan disalin');
      }
    } catch {
      /* dibatalkan pengguna */
    }
  }

  async function leave() {
    if (!confirm(`Keluar dari tour "${tour.name}"? Kamu perlu kode undangan untuk bergabung lagi.`)) return;
    await api.leaveTour(tour.id);
    toast('Kamu keluar dari tour');
    navigate('/');
  }

  return (
    <div className="page">
      <main className="lobby">
        <a className="back-link" href="#/">Beranda</a>

        <header className="lobby-hero">
          <div className="lobby-hero-top">
            <h1 className="page-title">{tour.name}</h1>
            <button className="btn btn-primary" onClick={onStart}>Mulai ride</button>
          </div>
          <div className="invite-inline">
            <span className="invite-inline-code">
              <span className="muted">Kode</span>
              <strong>{tour.invite_code}</strong>
            </span>
            <div className="invite-inline-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowQr(true)}>
                <QrIcon /> QR
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setStoryOpen(true)}>
                <ShareIcon size={15} /> Story
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={share}>Bagikan</button>
            </div>
          </div>
          {showQr && <InviteQr tour={tour} onClose={() => setShowQr(false)} />}
          {storyOpen && storyPayload && <ShareStoryModal payload={storyPayload} onClose={() => setStoryOpen(false)} />}
        </header>

        <nav className="lobby-tabs" role="tablist" aria-label="Bagian detail tour">
          <button type="button" role="tab" aria-selected={tab === 'info'} onClick={() => setTab('info')}>
            Ringkasan
          </button>
          <button type="button" role="tab" aria-selected={tab === 'members'} onClick={() => setTab('members')}>
            Rombongan <span className="tab-count">{members.length}</span>
          </button>
          <button type="button" role="tab" aria-selected={tab === 'dues'} onClick={() => setTab('dues')}>
            Iuran
            {duesAlertCount > 0 ? (
              <span className="tab-count is-alert">{duesAlertCount}</span>
            ) : dues.length > 0 ? (
              <span className="tab-count">{dues.length}</span>
            ) : null}
          </button>
        </nav>

        {tab === 'info' && (
          <div className="lobby-panel" role="tabpanel">
            {!tour.is_owner && myUnpaidDues.length > 0 && (
              <button type="button" className="due-shortcut" onClick={() => setTab('dues')}>
                <span>
                  <strong>
                    {myUnpaidTotal > 0 && myUnpaidDues.every((d) => d.amount > 0)
                      ? `Tagihan iuran ${formatRp(myUnpaidTotal)}`
                      : `Kamu punya ${myUnpaidDues.length} iuran belum dibayar`}
                  </strong>
                  <span>Ketuk untuk lihat detail & konfirmasi bayar</span>
                </span>
                <span aria-hidden="true">›</span>
              </button>
            )}
            {tour.is_owner && pendingVerify > 0 && (
              <button type="button" className="due-shortcut" onClick={() => setTab('dues')}>
                <span>
                  <strong>{pendingVerify} pembayaran menunggu verifikasi</strong>
                  <span>Ketuk untuk cek dan verifikasi iuran</span>
                </span>
                <span aria-hidden="true">›</span>
              </button>
            )}

            <RouteSummary tour={tour} route={route} />

            <SafetyChecklistBox tourId={tour.id} />

            <GpsAutoNotice />

            <div className="lobby-foot-actions">
              {tour.is_owner && <FinishTourButton tour={tour} />}
              <button className="btn btn-quiet btn-sm" onClick={leave}>Keluar dari tour</button>
            </div>
          </div>
        )}

        {tab === 'members' && (
          <section className="lobby-panel" role="tabpanel">
            <div className="dues-head">
              <h2 className="section-title">Rombongan ({members.length} rider)</h2>
              {onlineCount > 0 && <span className="live-dot">{onlineCount} sedang jalan</span>}
            </div>
            <ul className="roster roster-static">
              {members.map((m) => (
                <li
                  key={m.id}
                  className="rider rider-button"
                  onClick={() => setShowcaseId(m.id)}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setShowcaseId(m.id))}
                  tabIndex={0}
                  aria-label={`Lihat profil ${m.name}`}
                >
                  <span className="rider-bike"><Bike user={m} size={20} /></span>
                  <span className="rider-main">
                    <span className="rider-name">{m.id === user.id ? `${m.name} (kamu)` : m.name}</span>
                    <span className="rider-sub">{m.bike_name || 'Motor belum diisi'}</span>
                  </span>
                  <span className={`status ${m.online ? 'status-on' : 'status-off'}`}>
                    {m.online ? 'Sedang jalan' : 'Belum mulai'}
                  </span>
                </li>
              ))}
            </ul>
            {showcaseId !== null && <RiderShowcaseModal userId={showcaseId} onClose={() => setShowcaseId(null)} />}
          </section>
        )}

        {tab === 'dues' && (
          <div className="lobby-panel" role="tabpanel">
            <TourDues tour={tour} members={members} dues={dues} onChange={onDuesChange} />
          </div>
        )}
      </main>
    </div>
  );
}

// ---------------- Ride berjalan ----------------

function LiveRide({ tour, route, initialMembers, onEnd }: { tour: Tour; route: TourRoute | null; initialMembers: Member[]; onEnd(): void }) {
  const { user, toast } = useApp();
  const [members, setMembers] = useState(initialMembers);
  const [peerState, setPeerState] = useState<Record<number, PeerState>>({});
  const [p2pPos, setP2pPos] = useState<Record<number, Position>>({});
  const [speaking, setSpeaking] = useState<Record<number, boolean>>({});
  const [myPos, setMyPos] = useState<Position | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [link, setLink] = useState<LinkState>('online');
  const [muted, setMuted] = useState(false);
  const [camera, setCamera] = useState<CameraMode>('follow');
  const [selected, setSelected] = useState<number | null>(null);
  const [sheetOpen, setSheetOpen] = useState(true);
  const [nav, setNav] = useState(false); // mode navigasi: peta mengikuti arah motor, panel ringkas
  const [reached, setReached] = useState(-1); // indeks titik rute terakhir yang sudah dilewati
  const [now, setNow] = useState(Date.now() / 1000);

  // --- darurat (SOS) & antrean GPS offline ---
  type PeerSos = Extract<PeerMessage, { t: 'sos' }>;
  const [serverAlerts, setServerAlerts] = useState<Alert[]>([]);
  const [peerSos, setPeerSos] = useState<Record<number, PeerSos>>({});
  const [peerAcks, setPeerAcks] = useState<number[]>([]); // rider yang membalas SOS saya lewat P2P
  const [mySos, setMySos] = useState<{ reason: SosReason; delivered: boolean } | null>(() => {
    const saved = loadPendingSos(tour.id);
    return saved ? { reason: saved.reason, delivered: saved.delivered } : null;
  });
  const [queuedGps, setQueuedGps] = useState(() => getQueuedPositions(tour.id).length);
  const [sosSheet, setSosSheet] = useState(false);
  const [alertOpen, setAlertOpen] = useState<number | null>(null);
  const [myAcks, setMyAcks] = useState<number[]>([]); // SOS rider lain yang sedang saya datangi
  const sosRef = useRef(mySos);
  sosRef.current = mySos;
  const myPosRef = useRef(myPos);
  myPosRef.current = myPos;
  const resolvedAt = useRef(0);
  const alarmed = useRef(new Set<number>());

  const transport = useRef<MeshTransport>();
  const audios = useRef(new Map<number, { el: HTMLAudioElement; stopMeter(): void }>());

  // Mulai: mic → transport → GPS → wake lock.
  useEffect(() => {
    let cancelled = false;
    let watchId: number | null = null;
    let wakeLock: WakeLockSentinel | null = null;
    let stopMyMeter: (() => void) | null = null;
    let localStream: MediaStream | null = null;
    let lastSent = 0;
    let lastPosted = 0;
    let prev: Position | null = null;
    let lastFix: { lat: number; lng: number; t: number } | null = null;
    let estSpeed: number | null = null;

    // Sampling pasif getaran motor (accelerometer) untuk membantu deteksi Fake GPS di server.
    // Tidak memunculkan popup izin di iOS; jika tidak tersedia akan mengirim null.
    let motionSum = 0;
    let motionCount = 0;
    const onMotion = (ev: DeviceMotionEvent) => {
      const a = ev.acceleration ?? ev.accelerationIncludingGravity;
      if (!a || (a.x == null && a.y == null && a.z == null)) return;
      const mag = ev.acceleration
        ? Math.hypot(a.x ?? 0, a.y ?? 0, a.z ?? 0)
        : Math.abs(Math.hypot(a.x ?? 0, a.y ?? 0, a.z ?? 0) - 9.81);
      if (Number.isFinite(mag)) {
        motionSum += mag;
        motionCount++;
      }
    };
    if (typeof DeviceMotionEvent !== 'undefined') {
      addEventListener('devicemotion', onMotion);
    }

    const t = new MeshTransport(tour.id, user.id, {
      members: setMembers,
      ended: () => {
        toast('Tour sudah diselesaikan. Membuka riwayat.');
        navigate(`/riwayat/${tour.id}`);
      },
      alerts: (list) => {
        setServerAlerts(list);
        // SOS dari P2P yang tidak ada di server dan sudah lama: anggap sudah selesai (pesan "aman" mungkin hilang).
        const onServer = new Set(list.map((a) => a.user_id));
        setPeerSos((cur) => {
          const next: Record<number, PeerSos> = {};
          for (const [id, v] of Object.entries(cur)) {
            if (onServer.has(Number(id)) || Date.now() / 1000 - v.at < 20) next[Number(id)] = v;
          }
          return next;
        });
      },
      peerMessage: (id, m) => {
        if (m.t === 'sos') setPeerSos((cur) => ({ ...cur, [id]: m }));
        else if (m.t === 'sos-off')
          setPeerSos((cur) => {
            const { [id]: _gone, ...rest } = cur;
            return rest;
          });
        else if (m.t === 'sos-ack' && m.to === user.id) setPeerAcks((cur) => (cur.includes(id) ? cur : [...cur, id]));
      },
      link: (s) => {
        setLink(s);
        if (s === 'online') {
          toast('Tersambung lagi');
          void flushQueuedPositions(tour.id).then((r) => {
            setQueuedGps(r.remaining);
            if (r.flushed > 0) toast(`${r.flushed} titik GPS offline tersinkronkan`);
          });
        }
      },
      peerState: (id, s) => setPeerState((st) => ({ ...st, [id]: s })),
      peerPosition: (id, p) => setP2pPos((st) => ({ ...st, [id]: p })),
      peerStream: (id, stream) => {
        const old = audios.current.get(id);
        if (old) {
          old.stopMeter();
          old.el.srcObject = null;
          audios.current.delete(id);
        }
        if (!stream) {
          setSpeaking((s) => ({ ...s, [id]: false }));
          return;
        }
        const el = new Audio();
        el.autoplay = true;
        el.srcObject = stream;
        void el.play().catch(() => {});
        const stopMeter = watchSpeaking(stream, (on) => setSpeaking((s) => ({ ...s, [id]: on })));
        audios.current.set(id, { el, stopMeter });
      },
    });
    transport.current = t;

    const onGps = (g: GeolocationPosition) => {
      const c = g.coords;
      const nowMs = Date.now();
      let heading = prev?.heading ?? null;
      if (c.heading != null && !Number.isNaN(c.heading) && (c.speed ?? 0) > 1) heading = c.heading;
      else if (prev && distance(prev, { lat: c.latitude, lng: c.longitude }) > 8) heading = bearing(prev, { lat: c.latitude, lng: c.longitude });

      // Sebagian HP/browser tidak mengirim kecepatan: hitung sendiri dari perpindahan posisi.
      let speed = c.speed != null && !Number.isNaN(c.speed) ? c.speed : null;
      if (speed == null && lastFix) {
        const dt = (nowMs - lastFix.t) / 1000;
        if (dt >= 1) {
          const d = distance(lastFix, { lat: c.latitude, lng: c.longitude });
          const v = d < Math.max(3, (c.accuracy ?? 10) * 0.5) ? 0 : d / dt; // abaikan goyangan GPS saat diam
          estSpeed = estSpeed == null ? v : estSpeed * 0.5 + v * 0.5;
          lastFix = { lat: c.latitude, lng: c.longitude, t: nowMs };
        }
        speed = estSpeed;
      } else if (!lastFix) {
        lastFix = { lat: c.latitude, lng: c.longitude, t: nowMs };
        speed = speed ?? 0;
      } else if (speed != null) {
        lastFix = { lat: c.latitude, lng: c.longitude, t: nowMs };
      }

      const pos: Position = { lat: c.latitude, lng: c.longitude, heading, speed, at: nowMs / 1000 };
      const moved = prev ? distance(prev, pos) : Infinity;
      if (!prev || moved > 4 || heading !== prev.heading) prev = pos;
      setMyPos(pos);
      setGpsError(null);
      setThemeLocation(pos.lat, pos.lng);

      // Langsung ke rider lain (±1 detik sekali), cadangan ke server tiap 15 detik.
      if (nowMs - lastSent > 1000 && (moved > 3 || nowMs - lastSent > 5000)) {
        lastSent = nowMs;
        t.sendPosition(pos);
      }
      // Saat SOS aktif, posisi ke server lebih sering supaya rider lain bisa menemukan walau koneksi langsung putus.
      // Jika sinyal mati (blank spot), simpan ke antrean lokal lalu otomatis batch-sync saat sinyal balik.
      if (nowMs - lastPosted > (sosRef.current ? 5000 : 15000)) {
        lastPosted = nowMs;
        const motionAvg = motionCount >= 3 ? Number((motionSum / motionCount).toFixed(3)) : null;
        motionSum = 0;
        motionCount = 0;
        const payload = {
          lat: pos.lat,
          lng: pos.lng,
          heading: pos.heading,
          speed: pos.speed,
          accuracy: c.accuracy != null && !Number.isNaN(c.accuracy) ? c.accuracy : null,
          altitude: c.altitude != null && !Number.isNaN(c.altitude) ? c.altitude : null,
          motion: motionAvg,
        };
        void api
          .position(tour.id, payload)
          .then(() => {
            if (getQueuedPositions(tour.id).length > 0) {
              void flushQueuedPositions(tour.id).then((r) => setQueuedGps(r.remaining));
            }
          })
          .catch(() => {
            const count = enqueuePosition(tour.id, { ...payload, recorded_at: Math.floor(nowMs / 1000) });
            setQueuedGps(count);
          });
      }
    };

    const requestWake = async () => {
      try {
        wakeLock = await navigator.wakeLock?.request('screen');
      } catch {
        /* tidak didukung atau baterai hemat */
      }
    };
    const onVisible = () => document.visibilityState === 'visible' && void requestWake();

    (async () => {
      audioContext();
      try {
        localStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
        });
        if (cancelled) return localStream.getTracks().forEach((tr) => tr.stop());
        stopMyMeter = watchSpeaking(localStream, (on) => setSpeaking((s) => ({ ...s, [user.id]: on })));
      } catch {
        setMicError('Mikrofon tidak diizinkan. Kamu tetap bisa mendengar rombongan. Izinkan mikrofon di pengaturan browser lalu mulai ulang ride.');
      }
      if (cancelled) return;
      await t.start(localStream);

      if ('geolocation' in navigator) {
        watchId = navigator.geolocation.watchPosition(
          onGps,
          (e) =>
            setGpsError(
              e.code === e.PERMISSION_DENIED
                ? 'Lokasi tidak diizinkan. Rombongan tidak bisa melihat posisimu.'
                : 'Sinyal GPS lemah. Posisi akan diperbarui saat sinyal kembali.',
            ),
          { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 },
        );
      } else {
        setGpsError('Browser ini tidak mendukung GPS.');
      }
      await requestWake();
      void nativeStartRide(tour.id, tour.name);
      document.addEventListener('visibilitychange', onVisible);
    })();

    const clock = setInterval(() => setNow(Date.now() / 1000), 5000);
    const onOnline = () => {
      void flushQueuedPositions(tour.id).then((r) => {
        setQueuedGps(r.remaining);
        if (r.flushed > 0) toast(`${r.flushed} titik GPS offline tersinkronkan`);
      });
    };
    addEventListener('online', onOnline);

    return () => {
      cancelled = true;
      void nativeStopRide();
      clearInterval(clock);
      removeEventListener('online', onOnline);
      t.stop();
      if (watchId != null) navigator.geolocation.clearWatch(watchId);
      if (typeof DeviceMotionEvent !== 'undefined') removeEventListener('devicemotion', onMotion);
      document.removeEventListener('visibilitychange', onVisible);
      void wakeLock?.release().catch(() => {});
      stopMyMeter?.();
      localStream?.getTracks().forEach((tr) => tr.stop());
      for (const a of audios.current.values()) {
        a.stopMeter();
        a.el.srcObject = null;
      }
      audios.current.clear();
    };
  }, [tour.id, user.id, toast]);

  const toggleMute = useCallback(() => {
    setMuted((m) => {
      transport.current?.setMuted(!m);
      return !m;
    });
  }, []);

  // Gabungkan posisi: P2P (paling baru) > server (cadangan).
  const riders = useMemo(() => {
    return members.map((m) => {
      const isMe = m.id === user.id;
      const server = m.position;
      const direct = p2pPos[m.id];
      const pos = isMe ? myPos : direct && (!server || direct.at >= server.at) ? direct : server;
      const state: PeerState | 'me' = isMe ? 'me' : !m.online ? 'offline' : (peerState[m.id] ?? 'connecting');
      const stale = !isMe && (!pos || now - pos.at > STALE_AFTER || state === 'offline');
      const dist = !isMe && pos && myPos ? distance(myPos, pos) : null;
      return { m, isMe, pos, state, stale, dist, speaking: !!speaking[m.id] };
    });
  }, [members, p2pPos, myPos, peerState, speaking, now, user.id]);

  // ---------- SOS: kirim, ulangi, selesai ----------

  const sendSos = useCallback(
    (reason: SosReason) => {
      setSosSheet(false);
      setMySos({ reason, delivered: false });
      const p = myPosRef.current;
      savePendingSos(tour.id, { reason, lat: p?.lat ?? null, lng: p?.lng ?? null, createdAt: Date.now(), delivered: false });
      transport.current?.broadcast({ t: 'sos', reason, lat: p?.lat ?? null, lng: p?.lng ?? null, at: Date.now() / 1000 });
    },
    [tour.id],
  );

  // Kirim ke server sampai berhasil (sinyal bisa putus-sambung; juga dipicu segera saat browser kembali online).
  useEffect(() => {
    if (!mySos || mySos.delivered) return;
    let stop = false;
    let timer = 0;
    const attempt = async () => {
      const p = myPosRef.current;
      try {
        const r = await api.sos(tour.id, { reason: mySos.reason, ...(p ? { lat: p.lat, lng: p.lng } : {}) });
        if (stop) return;
        setServerAlerts(r.alerts);
        setMySos((cur) => (cur ? { ...cur, delivered: true } : cur));
        savePendingSos(tour.id, { reason: mySos.reason, lat: p?.lat ?? null, lng: p?.lng ?? null, createdAt: Date.now(), delivered: true });
      } catch {
        if (!stop) timer = window.setTimeout(attempt, 4000);
      }
    };
    const onOnlineRetry = () => {
      clearTimeout(timer);
      void attempt();
    };
    addEventListener('online', onOnlineRetry);
    void attempt();
    return () => {
      stop = true;
      clearTimeout(timer);
      removeEventListener('online', onOnlineRetry);
    };
  }, [mySos, tour.id]);

  // Selama SOS aktif, ulangi siaran P2P (rider yang baru tersambung ikut menerima).
  useEffect(() => {
    if (!mySos) return;
    const t = setInterval(() => {
      const p = myPosRef.current;
      transport.current?.broadcast({ t: 'sos', reason: mySos.reason, lat: p?.lat ?? null, lng: p?.lng ?? null, at: Date.now() / 1000 });
    }, 10000);
    return () => clearInterval(t);
  }, [mySos]);

  // Muat ulang halaman saat SOS masih aktif: pulihkan dari server.
  useEffect(() => {
    const mine = serverAlerts.find((a) => a.user_id === user.id);
    if (mine && !sosRef.current && Date.now() - resolvedAt.current > 15000) setMySos({ reason: mine.reason, delivered: true });
  }, [serverAlerts, user.id]);

  async function resolveSos() {
    resolvedAt.current = Date.now();
    setMySos(null);
    clearPendingSos(tour.id);
    setPeerAcks([]);
    transport.current?.broadcast({ t: 'sos-off' });
    toast('Rombongan diberi tahu kamu sudah aman');
    for (let i = 0; i < 10; i++) {
      try {
        const r = await api.sosResolve(tour.id);
        setServerAlerts(r.alerts);
        return;
      } catch {
        await new Promise((res) => setTimeout(res, 4000));
      }
    }
  }

  // Gabungkan SOS rider lain dari server & P2P.
  const otherAlerts: (AlertView & { id?: number })[] = useMemo(() => {
    const byUser = new Map<number, { id?: number; reason: SosReason; lat: number | null; lng: number | null; at: number; acks: number[] }>();
    for (const a of serverAlerts) {
      if (a.user_id !== user.id) byUser.set(a.user_id, { id: a.id, reason: a.reason, lat: a.lat, lng: a.lng, at: a.created_at, acks: a.acks });
    }
    for (const [id, p] of Object.entries(peerSos)) {
      const uid = Number(id);
      if (!byUser.has(uid)) byUser.set(uid, { reason: p.reason, lat: p.lat, lng: p.lng, at: p.at, acks: [] });
    }
    return [...byUser.entries()].map(([uid, a]) => {
      const rider = riders.find((r) => r.m.id === uid);
      const pos = rider?.pos ?? (a.lat != null && a.lng != null ? { lat: a.lat, lng: a.lng } : null);
      const helpers = a.acks.filter((h) => h !== user.id).map((h) => members.find((m) => m.id === h)?.name ?? 'Rider');
      return {
        id: a.id,
        userId: uid,
        name: rider?.m.name ?? 'Rider',
        reason: a.reason,
        distance: pos && myPos ? formatDistance(distance(myPos, pos)) : null,
        direction: pos && myPos ? compass(bearing(myPos, pos)) : null,
        ago: formatAgo(a.at, now),
        acked: myAcks.includes(uid) || a.acks.includes(user.id),
        helpers,
      };
    });
  }, [serverAlerts, peerSos, riders, members, myPos, now, myAcks, user.id]);

  // SOS baru: bunyi + getar + jendela peringatan.
  useEffect(() => {
    const ids = new Set(otherAlerts.map((a) => a.userId));
    for (const a of otherAlerts) {
      if (!alarmed.current.has(a.userId)) {
        alarmed.current.add(a.userId);
        playAlarm();
        setAlertOpen(a.userId);
      }
    }
    for (const id of [...alarmed.current]) if (!ids.has(id)) alarmed.current.delete(id);
    if (alertOpen != null && !ids.has(alertOpen)) setAlertOpen(null);
  }, [otherAlerts, alertOpen]);

  function goHelp(a: (typeof otherAlerts)[number]) {
    setMyAcks((cur) => (cur.includes(a.userId) ? cur : [...cur, a.userId]));
    transport.current?.broadcast({ t: 'sos-ack', to: a.userId });
    if (a.id) void api.sosAck(tour.id, a.id).then((r) => setServerAlerts(r.alerts)).catch(() => {});
    setAlertOpen(null);
    select(a.userId);
  }

  const mine = serverAlerts.find((a) => a.user_id === user.id);
  const myHelpers = [...new Set([...(mine?.acks ?? []), ...peerAcks])].map((h) => members.find((m) => m.id === h)?.name ?? 'Rider');
  const sosUsers = new Set([...otherAlerts.map((a) => a.userId), ...(mySos ? [user.id] : [])]);
  const openAlert = otherAlerts.find((a) => a.userId === alertOpen) ?? null;

  const pins: RiderPin[] = riders
    .filter((r) => r.pos)
    .map((r) => ({ member: r.m, pos: r.pos!, isMe: r.isMe, stale: r.stale, speaking: r.speaking, sos: sosUsers.has(r.m.id) }));

  // Titik singgah berikutnya: proyeksikan posisi saya ke garis rute, lalu ambil titik pertama di depan.
  // Kalau garis rute tidak ada, pakai titik yang belum pernah didekati (radius 300 m).
  const stops = route?.stops ?? [];
  const line = route?.route?.coords ?? null;
  const stopOnLine = useMemo(() => (line ? stops.map((st) => nearestIndex(line, st)) : null), [route]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!myPos) return;
    let next = reached;
    if (line && stopOnLine) {
      const me = nearestIndex(line, myPos);
      const ahead = stopOnLine.findIndex((idx, i) => idx > me && distance(myPos, stops[i]) > 150);
      next = (ahead === -1 ? stops.length : ahead) - 1;
    } else {
      stops.forEach((st, i) => {
        if (i > next && distance(myPos, st) < 300) next = i;
      });
    }
    if (next !== reached) setReached(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myPos, route]);
  const nextStop = stops[reached + 1] ?? null;
  const selectedRider = riders.find((r) => r.m.id === selected) ?? null;

  // Jarak ke titik singgah berikutnya menyusuri garis rute (lebih jujur daripada garis lurus).
  const toNextStop = useMemo(() => {
    if (!myPos || !nextStop) return null;
    const straight = distance(myPos, nextStop);
    if (!line || !stopOnLine) return { meters: straight, alongRoute: false };
    const from = nearestIndex(line, myPos);
    const to = stopOnLine[reached + 1];
    if (to == null || to <= from) return { meters: straight, alongRoute: false };
    let d = distance(myPos, { lng: line[from][0], lat: line[from][1] });
    for (let i = from; i < to; i++) d += distance({ lng: line[i][0], lat: line[i][1] }, { lng: line[i + 1][0], lat: line[i + 1][1] });
    return { meters: d, alongRoute: true };
  }, [myPos, nextStop, line, stopOnLine, reached]);

  // Auto-reroute (seperti Google Maps): kalau posisi saya di luar garis rute (>120 m),
  // otomatis gambar rute jalan motor menuju titik sambung di rute utama, dan hilang saat kembali masuk (<60 m).
  const [reroute, setReroute] = useState<(RouteLine & { offline?: boolean; direction?: string }) | null>(null);
  const [rerouting, setRerouting] = useState(false);
  const rerouteMeta = useRef<{ lat: number; lng: number; at: number } | null>(null);
  const rerouteRef = useRef<RouteLine | null>(null);
  rerouteRef.current = reroute;

  useEffect(() => {
    if (!myPos || (!line?.length && !nextStop)) {
      if (rerouteRef.current) setReroute(null);
      return;
    }

    let distToRoute: number;
    let target: { lat: number; lng: number };
    if (line && line.length > 0) {
      const idx = nearestIndex(line, myPos);
      const nearestPt = { lng: line[idx][0], lat: line[idx][1] };
      distToRoute = distance(myPos, nearestPt);
      // Ambil titik sedikit di depan pada garis rute agar menyambung searah,
      // atau langsung ke titik singgah berikutnya kalau lebih dekat.
      const aheadIdx = Math.min(line.length - 1, idx + 3);
      const aheadPt = { lng: line[aheadIdx][0], lat: line[aheadIdx][1] };
      target = nextStop && distance(myPos, nextStop) < distance(myPos, aheadPt) ? nextStop : aheadPt;
    } else {
      distToRoute = distance(myPos, nextStop!);
      target = nextStop!;
    }

    if (distToRoute <= 60) {
      if (rerouteRef.current) setReroute(null);
      rerouteMeta.current = null;
      return;
    }
    if (distToRoute <= 120 && !rerouteRef.current) return;

    const nowMs = Date.now();
    const last = rerouteMeta.current;
    const movedSinceLast = last ? distance(last, myPos) : Infinity;
    const driftedFromReroute = rerouteRef.current?.coords.length
      ? (() => {
          const ri = nearestIndex(rerouteRef.current!.coords, myPos);
          const p = rerouteRef.current!.coords[ri];
          return distance(myPos, { lng: p[0], lat: p[1] }) > 80;
        })()
      : false;

    const shouldFetch =
      !rerouteRef.current ||
      (nowMs - (last?.at ?? 0) >= 12000 && (movedSinceLast >= 50 || driftedFromReroute));
    if (!shouldFetch) return;

    rerouteMeta.current = { lat: myPos.lat, lng: myPos.lng, at: nowMs };
    const ctrl = new AbortController();
    setRerouting(true);
    fetchApproachRoute(myPos, target, ctrl.signal)
      .then((res) => {
        if (!ctrl.signal.aborted) setReroute(res);
      })
      .catch(() => {
        // Fallback offline (blank spot): tetap tampilkan garis pengarah lurus + jarak & arah kompas ke rute utama!
        if (!ctrl.signal.aborted) {
          const directDist = Math.round(distance(myPos, target));
          setReroute({
            coords: [
              [myPos.lng, myPos.lat],
              [target.lng, target.lat],
            ],
            distance: directDist,
            duration: Math.round(directDist / 10),
            offline: true,
            direction: compass(bearing(myPos, target)),
          });
        }
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setRerouting(false);
      });
    return () => ctrl.abort();
  }, [myPos, line, nextStop]);

  function startNav() {
    setSelected(null);
    setNav(true);
    setCamera('nav');
  }
  function stopNav() {
    setNav(false);
    setCamera('follow');
  }

  function select(id: number | null) {
    setSelected(id);
    if (nav) {
      // Di mode navigasi, memilih rider membuka kartunya tanpa meninggalkan kamera navigasi.
      if (id == null) setCamera('nav');
      return;
    }
    setCamera(id == null ? 'free' : 'rider');
    // Di HP, lipat panel bawah supaya rider yang dipilih tidak terjepit antara kartu dan panel.
    if (id != null && window.innerWidth < 900) setSheetOpen(false);
  }

  const sorted = [...riders].sort((a, b) => (a.isMe ? -1 : b.isMe ? 1 : (a.dist ?? 1e9) - (b.dist ?? 1e9)));
  const talkers = riders.filter((r) => r.speaking && !r.isMe).map((r) => r.m.name);

  const [endDialog, setEndDialog] = useState(false);

  return (
    <div className={`ride ${nav ? 'is-nav' : ''}`}>
      <RideMap
        pins={pins}
        camera={camera}
        focusId={selected}
        route={route}
        rerouteCoords={reroute?.coords ?? null}
        nextStopIndex={nextStop ? reached + 1 : -1}
        sheetOpen={sheetOpen}
        onUserPan={() => setCamera('free')}
        onSelect={select}
      />

      <div className="ride-overlays">
        {mySos && (
          <MySosBanner
            reason={mySos.reason}
            delivered={mySos.delivered}
            helpers={myHelpers}
            smsHref={smsLink(user.name, mySos.reason, myPos?.lat ?? null, myPos?.lng ?? null, user.emergency_phone)}
            lat={myPos?.lat ?? null}
            lng={myPos?.lng ?? null}
            onCopyCoords={() => {
              if (!myPos) return;
              const txt = `${myPos.lat.toFixed(6)}, ${myPos.lng.toFixed(6)}`;
              navigator.clipboard?.writeText(txt).then(() => toast('Koordinat GPS disalin')).catch(() => {});
            }}
            onResolve={resolveSos}
          />
        )}
        <AlertStrip alerts={otherAlerts.filter((a) => a.userId !== alertOpen)} onShow={(id) => select(id)} />
        {selectedRider && (
          <RiderCard rider={selectedRider} me={myPos} nextStop={nextStop} now={now} onClose={() => select(null)} />
        )}
      </div>

      {endDialog && <EndDialog tour={tour} onLeaveRide={onEnd} onClose={() => setEndDialog(false)} />}
      {sosSheet && <SosSheet onSend={sendSos} onCancel={() => setSosSheet(false)} />}
      {openAlert && (
        <AlertModal
          alert={openAlert}
          onGo={() => goHelp(openAlert)}
          onShow={() => {
            setAlertOpen(null);
            select(openAlert.userId);
          }}
          onClose={() => setAlertOpen(null)}
        />
      )}

      {nav && (
        <NavHud
          riders={riders}
          me={myPos}
          muted={muted}
          micError={!!micError}
          talking={!!speaking[user.id] && !muted}
          onToggleMute={toggleMute}
          nextStop={nextStop}
          nextStopNum={reached + 2}
          toNextStop={toNextStop}
          reroute={reroute}
          rerouting={rerouting}
          sosUsers={sosUsers}
          mySos={!!mySos}
          onSos={() => (mySos ? undefined : setSosSheet(true))}
          recenter={camera !== 'nav' ? () => setCamera('nav') : null}
          onSelect={(id) => select(id)}
          onExit={stopNav}
          linkOk={link === 'online'}
          notice={gpsError}
        />
      )}

      <div className="ride-top" hidden={nav}>
        <button className="btn btn-float" onClick={() => setEndDialog(true)}>Selesai</button>
        <ThemeQuickToggle />
        <div className="ride-title">
          <strong>{tour.name}</strong>
          <span className={link === 'online' ? 'link-ok' : 'link-bad'}>
            {link === 'online'
              ? queuedGps > 0
                ? `Menyinkronkan ${queuedGps} titik GPS…`
                : `Kode ${tour.invite_code}`
              : queuedGps > 0
                ? `Offline · ${queuedGps} titik GPS tersimpan aman`
                : 'Offline · GPS & rute tetap aktif'}
          </span>
        </div>
        <button className="btn btn-float nav-btn" onClick={startNav} aria-label="Mode navigasi" title="Mode navigasi">
          <NavIcon />
        </button>
        <SosButton active={!!mySos} onOpen={() => (mySos ? undefined : setSosSheet(true))} />
      </div>

      <aside className={`sheet ${sheetOpen ? '' : 'is-collapsed'}`} aria-label="Rombongan dan intercom" hidden={nav}>
        <button
          type="button"
          className="sheet-toggle"
          onClick={() => setSheetOpen((o) => !o)}
          aria-expanded={sheetOpen}
          aria-controls="sheet-more"
        >
          <span className="sheet-handle" aria-hidden="true" />
          <span className="sheet-toggle-text">{sheetOpen ? 'Sembunyikan panel' : `Tampilkan rombongan (${riders.length})`}</span>
        </button>

        <div className="console">
          <button
            className={`mic ${muted ? 'mic-off' : 'mic-on'} ${speaking[user.id] && !muted ? 'mic-talking' : ''}`}
            onClick={toggleMute}
            disabled={!!micError}
            aria-pressed={!muted}
          >
            <MicIcon off={muted || !!micError} />
            <span className="mic-text">
              <strong>{micError ? 'Mic tidak aktif' : muted ? 'Mic mati' : 'Mic aktif'}</strong>
              <span>{micError ? 'Hanya mendengar' : muted ? 'Ketuk untuk bicara' : 'Ketuk untuk mematikan'}</span>
            </span>
          </button>

          <div className="speedo" aria-label="Kecepatan kamu">
            <span className="speedo-value">{formatSpeed(myPos?.speed)}</span>
            <span className="speedo-unit">km/jam</span>
          </div>
        </div>

        <div id="sheet-more" className="sheet-more" hidden={!sheetOpen}>
        <div className="talk-line" aria-live="polite">
          {talkers.length > 0 ? <span className="talking">{talkers.join(', ')} bicara</span> : <span>&nbsp;</span>}
          <div className="cam-switch" role="group" aria-label="Tampilan peta">
            <button aria-pressed={camera === 'follow'} onClick={() => { setSelected(null); setCamera('follow'); }}>Ikuti saya</button>
            <button aria-pressed={camera === 'fit'} onClick={() => { setSelected(null); setCamera('fit'); }}>Semua</button>
            <button onClick={startNav}>Navigasi</button>
          </div>
        </div>

        {(micError || gpsError) && <p className="notice">{micError ?? gpsError}</p>}

        {(reroute || rerouting) && (
          <p className="reroute-banner" role="status">
            <strong>{reroute?.offline ? 'Di luar rute (offline)' : 'Di luar rute'}</strong>
            <span>
              {reroute
                ? reroute.offline
                  ? `Arah ke rute: ${formatDistance(reroute.distance)} ke ${reroute.direction ?? 'rute utama'}`
                  : `Ikuti garis biru kembali ke rute (${formatDistance(reroute.distance)}, ±${formatDuration(reroute.duration)})`
                : 'Menghitung arah kembali ke rute…'}
            </span>
          </p>
        )}

        {nextStop && (
          <p className="next-stop">
            <span className="next-stop-num">{reached + 2}</span>
            <span>
              <strong>{nextStop.name}</strong>
              <span className="muted">
                {kindLabel(nextStop.kind)}
                {myPos ? `, ${formatDistance(distance(myPos, nextStop))} garis lurus` : ''}
              </span>
            </span>
          </p>
        )}

        <ul className="roster">
          {sorted.map((r) => (
            <li
              key={r.m.id}
              className={`rider rider-button ${r.speaking ? 'is-speaking' : ''} ${selected === r.m.id ? 'is-selected' : ''}`}
              onClick={() => r.pos && select(r.m.id)}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && r.pos && (e.preventDefault(), select(r.m.id))}
              tabIndex={r.pos ? 0 : -1}
              aria-label={`Lihat detail ${r.isMe ? 'kamu' : r.m.name}`}
            >
              <span className="rider-bike"><Bike user={r.m} size={20} /></span>
              <span className="rider-main">
                <span className="rider-name">
                  {r.isMe ? 'Kamu' : r.m.name} <Plate text={r.m.plate} />
                </span>
                {sosUsers.has(r.m.id) ? (
                  <span className="rider-sub sos-text">SOS, butuh bantuan</span>
                ) : (
                  <span className="rider-sub">{riderStatus(r.state, r.pos, now)}</span>
                )}
              </span>
              <span className="rider-dist">
                {r.isMe ? '' : r.dist != null ? formatDistance(r.dist) : '–'}
              </span>
            </li>
          ))}
        </ul>
        </div>
      </aside>
    </div>
  );
}

// ---------------- Mode navigasi ----------------

function NavHud(props: {
  riders: Rider[];
  me: Position | null;
  muted: boolean;
  micError: boolean;
  talking: boolean;
  onToggleMute(): void;
  nextStop: TourRoute['stops'][number] | null;
  nextStopNum: number;
  toNextStop: { meters: number; alongRoute: boolean } | null;
  reroute: (RouteLine & { offline?: boolean; direction?: string }) | null;
  rerouting: boolean;
  sosUsers: Set<number>;
  mySos: boolean;
  onSos(): void;
  recenter: (() => void) | null;
  onSelect(id: number): void;
  onExit(): void;
  linkOk: boolean;
  notice: string | null;
}) {
  const { riders, me, nextStop, toNextStop } = props;
  // Rider offline disembunyikan dari panel jarak terdekat (tetap ada di daftar rombongan),
  // kecuali sedang mengirim SOS agar tetap bisa ditolong.
  const others = riders
    .filter((r) => !r.isMe && (r.state !== 'offline' || props.sosUsers.has(r.m.id)))
    .sort((a, b) => (a.dist ?? 1e12) - (b.dist ?? 1e12));
  const hasAnyOther = riders.some((r) => !r.isMe);
  const heading = me?.heading ?? 0;

  return (
    <>
      <div className="nav-top">
        <button className="btn btn-float nav-exit" onClick={props.onExit} aria-label="Keluar dari mode navigasi">
          ✕
        </button>
        {props.reroute || props.rerouting ? (
          <div className="nav-next is-reroute">
            <span className="nav-reroute-dot" aria-hidden="true" />
            <span className="nav-next-text">
              <strong>{props.reroute?.offline ? 'Kembali ke rute (offline)' : 'Kembali ke rute'}</strong>
              <span>
                {props.reroute
                  ? props.reroute.offline
                    ? `${formatDistance(props.reroute.distance)} ke ${props.reroute.direction ?? 'rute'}`
                    : `${formatDistance(props.reroute.distance)} · ±${formatDuration(props.reroute.duration)}`
                  : 'Menghitung rute kembali…'}
              </span>
            </span>
          </div>
        ) : nextStop ? (
          <div className="nav-next">
            <span className="next-stop-num">{props.nextStopNum}</span>
            <span className="nav-next-text">
              <strong>{nextStop.name}</strong>
              <span>
                {toNextStop ? formatDistance(toNextStop.meters) : kindLabel(nextStop.kind)}
                {toNextStop && !toNextStop.alongRoute ? ' garis lurus' : ''}
              </span>
            </span>
          </div>
        ) : (
          <div className="nav-next is-empty">
            <span className="nav-next-text">
              <strong>Mode navigasi</strong>
              <span>{props.linkOk ? 'Peta mengikuti arah motor' : 'Internet terputus, menyambung ulang…'}</span>
            </span>
          </div>
        )}
      </div>

      <aside className="nav-side" aria-label="Jarak ke rider lain">
        <SosButton active={props.mySos} onOpen={props.onSos} />
        <ul className="nav-riders">
          {others.length === 0 && (
            <li className="nav-rider is-empty">{hasAnyOther ? 'Tidak ada rider lain yang online' : 'Belum ada rider lain'}</li>
          )}
          {others.map((r) => {
            const rel = r.pos && me ? bearing(me, r.pos) - heading : null;
            const sos = props.sosUsers.has(r.m.id);
            return (
              <li key={r.m.id}>
                <button
                  type="button"
                  className={`nav-rider ${r.stale ? 'is-stale' : ''} ${r.speaking ? 'is-speaking' : ''} ${sos ? 'is-sos' : ''}`}
                  onClick={() => r.pos && props.onSelect(r.m.id)}
                  aria-label={`${r.m.name}, ${r.dist != null ? formatDistance(r.dist) : 'jarak belum diketahui'}${rel != null ? `, ${relWord(rel)}` : ''}`}
                >
                  <span className="nav-rider-name">{r.m.name}</span>
                  <span className="nav-rider-dist">
                    {rel != null && !r.stale && (
                      <svg className="nav-arrow" viewBox="0 0 24 24" width="16" height="16" style={{ transform: `rotate(${rel}deg)` }} aria-hidden="true">
                        <path d="M12 3l6 16-6-4-6 4z" fill="currentColor" />
                      </svg>
                    )}
                    {r.dist != null ? formatDistance(r.dist) : '–'}
                  </span>
                  <span className="nav-rider-sub">
                    {sos ? 'SOS' : r.stale ? 'Offline' : rel != null ? relWord(rel) : r.pos ? '' : 'Belum ada GPS'}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      <div className="nav-bottom">
        <div className="speedo nav-speedo" aria-label="Kecepatan kamu">
          <span className="speedo-value">{formatSpeed(me?.speed)}</span>
          <span className="speedo-unit">km/jam</span>
        </div>
        <button
          className={`mic nav-mic ${props.muted ? 'mic-off' : 'mic-on'} ${props.talking ? 'mic-talking' : ''}`}
          onClick={props.onToggleMute}
          disabled={props.micError}
          aria-pressed={!props.muted}
          aria-label={props.micError ? 'Mic tidak aktif' : props.muted ? 'Mic mati, ketuk untuk bicara' : 'Mic aktif, ketuk untuk mematikan'}
        >
          <MicIcon off={props.muted || props.micError} />
        </button>
        {props.recenter && (
          <button className="btn btn-float nav-recenter" onClick={props.recenter}>
            <NavIcon /> Pusatkan
          </button>
        )}
        {props.notice && <p className="notice nav-notice">{props.notice}</p>}
      </div>
    </>
  );
}

/** Posisi relatif rider lain terhadap arah motor saya. */
function relWord(rel: number): string {
  const a = Math.abs((((rel % 360) + 540) % 360) - 180); // 0 = tepat di depan, 180 = tepat di belakang
  if (a <= 45) return 'di depan';
  if (a >= 135) return 'di belakang';
  const right = ((rel % 360) + 360) % 360 < 180;
  return right ? 'di kanan' : 'di kiri';
}

function NavIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <path d="M12 2l7 19-7-4-7 4z" fill="currentColor" />
    </svg>
  );
}

function riderStatus(state: PeerState | 'me', pos: Position | null, now: number): string {
  const speed = pos?.speed != null ? `, ${formatSpeed(pos.speed)} km/jam` : '';
  switch (state) {
    case 'me':
      return pos ? `GPS aktif${speed}` : 'Mencari sinyal GPS…';
    case 'connected':
      return `Terhubung${speed}`;
    case 'connecting':
      return 'Menyambungkan suara…';
    case 'reconnecting':
      return 'Sinyal lemah, menyambung ulang…';
    case 'offline':
      return pos ? `Offline, terakhir ${formatAgo(pos.at, now)}` : 'Offline';
  }
}

/** Indeks titik garis rute yang paling dekat dengan posisi. */
function nearestIndex(line: [number, number][], p: { lat: number; lng: number }): number {
  let best = 0;
  let bestD = Infinity;
  const k = Math.cos((p.lat * Math.PI) / 180);
  for (let i = 0; i < line.length; i++) {
    const dx = (line[i][0] - p.lng) * k;
    const dy = line[i][1] - p.lat;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

const COMPASS = ['utara', 'timur laut', 'timur', 'tenggara', 'selatan', 'barat daya', 'barat', 'barat laut'];
const compass = (deg: number) => COMPASS[Math.round(((deg % 360) + 360) % 360 / 45) % 8];

type Rider = {
  m: Member;
  isMe: boolean;
  pos: Position | null;
  state: PeerState | 'me';
  stale: boolean;
  dist: number | null;
  speaking: boolean;
};

function RiderCard({ rider, me, nextStop, now, onClose }: {
  rider: Rider;
  me: Position | null;
  nextStop: TourRoute['stops'][number] | null;
  now: number;
  onClose(): void;
}) {
  const { m, pos } = rider;
  const toNext = pos && nextStop ? distance(pos, nextStop) : null;
  return (
    <section className="rider-card" aria-label={`Detail ${m.name}`}>
      <header className="rider-card-head">
        <span className="rider-card-bike"><Bike user={m} size={30} /></span>
        <div className="rider-card-id">
          <strong>{rider.isMe ? `${m.name} (kamu)` : m.name} <Plate text={m.plate} /></strong>
          <span>{m.bike_name || 'Motor belum diisi'}</span>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Tutup detail">✕</button>
      </header>

      <dl className="rider-card-stats">
        <div className="stat-speed">
          <dt>Kecepatan</dt>
          <dd>{rider.stale ? '–' : formatSpeed(pos?.speed)}<small>km/jam</small></dd>
        </div>
        <div>
          <dt>{rider.isMe ? 'Arah' : 'Jarak dari kamu'}</dt>
          <dd>
            {rider.isMe
              ? pos?.heading != null ? compass(pos.heading) : '–'
              : rider.dist != null ? formatDistance(rider.dist) : me ? '–' : 'GPS kamu belum aktif'}
          </dd>
        </div>
        {!rider.isMe && (
          <div>
            <dt>Arah</dt>
            <dd>{pos?.heading != null ? `Ke ${compass(pos.heading)}` : '–'}</dd>
          </div>
        )}
        {nextStop && (
          <div>
            <dt>Ke {nextStop.name}</dt>
            <dd>{toNext != null ? formatDistance(toNext) : '–'}</dd>
          </div>
        )}
      </dl>
      <p className="rider-card-foot">
        <span>{riderStatus(rider.state, pos, now)}</span>
        {pos && <span>Posisi diperbarui {formatAgo(pos.at, now)}</span>}
      </p>
    </section>
  );
}

const NEXT_PREF: Record<ThemePref, ThemePref> = { auto: 'light', light: 'dark', dark: 'auto' };
const PREF_LABEL: Record<ThemePref, string> = { auto: 'Tema otomatis', light: 'Tema siang', dark: 'Tema malam' };

/** Ganti tema tanpa berhenti: Otomatis → Siang → Malam. */
function ThemeQuickToggle() {
  const { pref, theme } = useTheme();
  const { toast } = useApp();
  return (
    <button
      className="btn btn-float theme-toggle"
      onClick={() => {
        const next = NEXT_PREF[pref];
        setThemePref(next);
        toast(PREF_LABEL[next]);
      }}
      aria-label={`${PREF_LABEL[pref]}, sekarang ${theme === 'dark' ? 'malam' : 'siang'}. Ketuk untuk ganti.`}
      title={PREF_LABEL[pref]}
    >
      <ThemeIcon pref={pref} theme={theme} />
    </button>
  );
}

function ThemeIcon({ pref, theme }: { pref: ThemePref; theme: 'light' | 'dark' }) {
  const moon = (pref === 'auto' ? theme : pref) === 'dark';
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {moon ? (
        <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
      ) : (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </>
      )}
      {pref === 'auto' && <text x="17.5" y="23" fontSize="8" fontWeight="700" fill="currentColor" stroke="none">A</text>}
    </svg>
  );
}

function MicIcon({ off }: { off: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <rect x="9" y="3" width="6" height="11" rx="3" fill={off ? 'none' : 'currentColor'} />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
      {off && <path d="M4 4l16 16" />}
    </svg>
  );
}

function RouteSummary({ tour, route }: { tour: Tour; route: TourRoute | null }) {
  const { toast } = useApp();
  const { theme } = useTheme();
  const [dlState, setDlState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [dlProg, setDlProg] = useState('');
  const stops = route?.stops ?? [];
  const href = `#/tour/${tour.id}/rute`;
  if (stops.length < 2) {
    return (
      <section className="route-summary is-empty">
        <div>
          <h2 className="section-title">Rute</h2>
          <p className="muted">
            {tour.is_owner ? 'Tentukan titik kumpul, tempat singgah, dan tujuan supaya rombongan tahu rencananya.' : 'Pembuat tour belum mengatur rute.'}
          </p>
        </div>
        {tour.is_owner && <a className="btn btn-secondary" href={href}>Atur rute</a>}
      </section>
    );
  }
  const first = stops[0];
  const last = stops[stops.length - 1];
  const middle = stops.length - 2;

  async function downloadOfflineMap() {
    const coords = route?.route?.coords;
    if (!coords?.length) return;
    setDlState('busy');
    setDlProg('Menyiapkan…');
    try {
      const r = await prefetchRouteMap(coords, theme, (d, t) => setDlProg(`${d}/${t}`));
      setDlState('done');
      toast(`Peta rute tersimpan offline (${r.cached} area)`);
    } catch {
      setDlState('idle');
      toast('Gagal menyimpan peta offline. Periksa koneksi internet.');
    }
  }

  return (
    <section className="route-summary">
      <div>
        <h2 className="section-title">Rute</h2>
        <p className="route-ends">
          <strong>{first.name}</strong>
          <span aria-hidden="true" className="route-arrow" />
          <strong>{last.name}</strong>
        </p>
        <p className="muted">
          {route?.route ? `${formatKm(route.route.distance)}, sekitar ${formatDuration(route.route.duration)} di jalan (estimasi)` : 'Jarak belum dihitung'}
          {middle > 0 ? `, ${middle} tempat singgah` : ''}
          {route?.depart_at ? `. Berangkat ${formatDay(route.depart_at)} ${formatClock(route.depart_at)}.` : '.'}
        </p>
      </div>
      <div className="route-summary-actions">
        <a className="btn btn-secondary btn-sm" href={href}>{tour.is_owner ? 'Ubah rute' : 'Lihat itinerary'}</a>
        {route?.route?.coords?.length ? (
          <button type="button" className="btn btn-quiet btn-sm" disabled={dlState === 'busy'} onClick={downloadOfflineMap}>
            {dlState === 'busy' ? `Menyimpan peta (${dlProg})…` : dlState === 'done' ? 'Peta siap offline ✓' : 'Simpan peta offline'}
          </button>
        ) : null}
      </div>
    </section>
  );
}

/** Pilihan saat menekan "Selesai": berhenti ride sendiri, atau (pembuat tour) menutup tour untuk semua. */
function EndDialog({ tour, onLeaveRide, onClose }: { tour: Tour; onLeaveRide(): void; onClose(): void }) {
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);

  async function finish() {
    setBusy(true);
    try {
      await api.finishTour(tour.id);
      toast('Tour selesai dan tersimpan di riwayat');
      navigate(`/riwayat/${tour.id}`);
    } catch (e) {
      toast((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="dialog-overlay" role="dialog" aria-modal="true" aria-labelledby="end-title" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog">
        <h2 id="end-title" className="dialog-title">Selesai ride?</h2>
        {tour.is_owner ? (
          <>
            <button className="dialog-choice is-primary" onClick={finish} disabled={busy}>
              <strong>{busy ? 'Menyimpan riwayat…' : 'Selesaikan tour untuk semua'}</strong>
              <span>Jejak & statistik semua rider disimpan ke riwayat. Tour ini tidak bisa dipakai ride lagi.</span>
            </button>
            <button className="dialog-choice" onClick={onLeaveRide} disabled={busy}>
              <strong>Berhenti ride untuk saya saja</strong>
              <span>Rombongan tetap berjalan. Kamu bisa mulai ride lagi dari halaman tour.</span>
            </button>
          </>
        ) : (
          <>
            <button className="dialog-choice is-primary" onClick={onLeaveRide}>
              <strong>Berhenti ride</strong>
              <span>Kamu bisa mulai ride lagi dari halaman tour.</span>
            </button>
            <p className="muted dialog-note">Tour diselesaikan oleh pembuat tour. Setelah itu riwayatnya muncul di beranda semua anggota.</p>
          </>
        )}
        <button className="btn btn-quiet btn-block" onClick={onClose} disabled={busy}>Batal</button>
      </div>
    </div>
  );
}

/** Di lobi: pembuat tour bisa menutup tour tanpa harus masuk layar ride. */
function FinishTourButton({ tour }: { tour: Tour }) {
  const { toast } = useApp();
  async function finish() {
    if (!confirm(`Selesaikan "${tour.name}"? Jejak & statistik disimpan ke riwayat dan tour tidak bisa dipakai ride lagi.`)) return;
    try {
      await api.finishTour(tour.id);
      toast('Tour selesai dan tersimpan di riwayat');
      navigate(`/riwayat/${tour.id}`);
    } catch (e) {
      toast((e as Error).message);
    }
  }
  return <button className="btn btn-secondary" onClick={finish}>Selesaikan tour</button>;
}

function QrIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <path d="M14 14h3v3M21 14v.01M17 21h4v-4M14 18v3" />
    </svg>
  );
}
