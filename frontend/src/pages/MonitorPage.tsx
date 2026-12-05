import { useCallback, useEffect, useMemo, useState } from 'react';
import { navigate, useApp } from '../App';
import { Bike, Plate } from '../components/Bike';
import { Header } from '../components/Header';
import { RideMap, type CameraMode, type RiderPin } from '../components/RideMap';
import { api } from '../lib/api';
import { formatAgo, formatSpeed } from '../lib/geo';
import { formatClock, formatDay, formatKm } from '../lib/routing';
import { reasonLabel } from '../lib/sos';
import { setThemePref, useTheme } from '../lib/theme';
import type { MonitorTourLiveResponse, MonitorToursResponse, TourId } from '../lib/types';

const STALE_AFTER = 60; // detik

export function MonitorPage({ tourId }: { tourId?: TourId }) {
  const { user } = useApp();

  if (!user.can_monitor) {
    return (
      <div className="page">
        <Header />
        <main className="center-page">
          <h1 className="page-title">Mode Monitor</h1>
          <p className="muted">Akun ini belum memiliki izin Mode Monitor. Aktifkan lewat kolom <code>is_monitor</code> di database atau <code>monitor_emails</code> di konfigurasi server.</p>
          <a className="btn btn-secondary" href="#/">Kembali ke beranda</a>
        </main>
      </div>
    );
  }

  if (tourId) return <MonitorLiveView tourId={tourId} />;
  return <MonitorListView />;
}

function MonitorListView() {
  const [data, setData] = useState<MonitorToursResponse | null>(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (qStr: string, silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.monitorTours(qStr);
      setData(res);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      load(query, false);
    }, query ? 220 : 0);
    return () => clearTimeout(t);
  }, [query, load]);

  useEffect(() => {
    const iv = window.setInterval(() => {
      load(query, true);
    }, 8000);
    return () => clearInterval(iv);
  }, [query, load]);

  const summary = data?.summary;

  return (
    <div className="page">
      <Header />
      <main className="monitor-shell">
        <header className="monitor-head">
          <div>
            <span className="monitor-kicker">Read-Only · Tanpa Masuk Rombongan · Tanpa Voice</span>
            <h1 className="page-title">Live Monitor Touring</h1>
            <p className="muted">Pantau semua rombongan touring yang aktif secara real-time di peta tanpa mengganggu peserta.</p>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={loading}
            onClick={() => load(query, false)}
          >
            {loading ? 'Memuat…' : 'Muat ulang'}
          </button>
        </header>

        <dl className="monitor-kpis">
          <div className="monitor-kpi">
            <dt>Touring aktif</dt>
            <dd>{summary ? summary.active_tours : '–'}</dd>
          </div>
          <div className="monitor-kpi">
            <dt>Rider sedang jalan</dt>
            <dd className="is-go">{summary ? summary.online_riders : '–'}</dd>
          </div>
          <div className={`monitor-kpi ${summary && summary.active_sos > 0 ? 'is-sos' : ''}`}>
            <dt>SOS aktif</dt>
            <dd>{summary ? summary.active_sos : '–'}</dd>
          </div>
        </dl>

        <div className="monitor-search">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama tour, kode undangan, atau ketua rombongan…"
            aria-label="Cari tour aktif"
          />
        </div>

        {error && <p className="form-error">{error}</p>}

        {loading && !data && <div className="skeleton active-tour-skeleton" />}

        {data && data.tours.length === 0 && (
          <div className="empty-card">
            <p className="empty">
              {query.trim()
                ? `Tidak ada tour aktif yang cocok dengan "${query.trim()}".`
                : 'Belum ada rombongan touring yang sedang aktif saat ini.'}
            </p>
          </div>
        )}

        {data && data.tours.length > 0 && (
          <ul className="active-tour-grid">
            {data.tours.map((t) => {
              const hasSos = t.active_sos_count > 0;
              const isLive = t.online_count > 0;
              return (
                <li key={t.id}>
                  <a
                    className={`active-tour-card ${hasSos ? 'is-sos-card' : isLive ? 'is-live' : ''}`}
                    href={`#/monitor/${t.id}`}
                  >
                    <div className="active-tour-top">
                      {hasSos ? (
                        <span className="monitor-badge-sos">SOS AKTIF ({t.active_sos_count})</span>
                      ) : isLive ? (
                        <span className="active-tour-badge is-live">
                          <span className="live-dot">{t.online_count} sedang jalan</span>
                        </span>
                      ) : (
                        <span className="active-tour-badge">Menunggu ride</span>
                      )}
                      <span className="code-chip">{t.invite_code}</span>
                    </div>

                    <div className="active-tour-body">
                      <span className="active-tour-name">{t.name}</span>
                      <span className="tour-row-meta">
                        <span>Ketua: {t.owner_name}</span>
                        <span>{t.member_count} rider</span>
                        {t.tracked_count > 0 && <span>{t.tracked_count} ada GPS</span>}
                        {t.route_distance != null && t.route_distance > 0 && <span>{formatKm(t.route_distance)}</span>}
                      </span>
                      {t.depart_at != null && (
                        <span className="tour-row-meta">
                          <span>Berangkat {formatDay(t.depart_at)}, {formatClock(t.depart_at)}</span>
                        </span>
                      )}
                    </div>

                    <div className="active-tour-foot">
                      <span className="muted" style={{ fontSize: 13 }}>
                        Aktivitas {formatAgo(t.last_activity_at, data.now)}
                      </span>
                      <span className="active-tour-cta" aria-hidden="true">Pantau live ›</span>
                    </div>
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}

function MonitorLiveView({ tourId }: { tourId: TourId }) {
  const [data, setData] = useState<MonitorTourLiveResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [linkOk, setLinkOk] = useState(true);
  const [camera, setCamera] = useState<CameraMode>('fit');
  const [selected, setSelected] = useState<number | null>(null);
  const [sheetOpen, setSheetOpen] = useState(true);
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    const t = window.setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    let stop = false;
    let timer = 0;

    async function poll() {
      try {
        const res = await api.monitorTourLive(tourId);
        if (stop) return;
        setData(res);
        setError(null);
        setLinkOk(true);
      } catch (e) {
        if (stop) return;
        const msg = (e as Error).message;
        setLinkOk(false);
        setData((cur) => {
          if (!cur) setError(msg);
          return cur;
        });
      } finally {
        if (!stop) timer = window.setTimeout(poll, 4000);
      }
    }

    poll();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [tourId]);

  const members = data?.members ?? [];
  const alerts = data?.alerts ?? [];
  const serverNow = data?.now ?? nowSec;

  const sosSet = useMemo(() => new Set(alerts.map((a) => a.user_id)), [alerts]);

  const pins = useMemo<RiderPin[]>(() => {
    const out: RiderPin[] = [];
    for (const m of members) {
      if (!m.position) continue;
      const age = Math.max(0, serverNow - m.position.at);
      out.push({
        member: m,
        pos: m.position,
        isMe: false,
        stale: !m.online && age > STALE_AFTER,
        speaking: false,
        sos: sosSet.has(m.id),
      });
    }
    return out;
  }, [members, serverNow, sosSet]);

  const sortedMembers = useMemo(() => {
    return [...members].sort((a, b) => {
      const aSos = sosSet.has(a.id) ? 1 : 0;
      const bSos = sosSet.has(b.id) ? 1 : 0;
      if (bSos !== aSos) return bSos - aSos;
      const aOn = a.online ? 1 : 0;
      const bOn = b.online ? 1 : 0;
      if (bOn !== aOn) return bOn - aOn;
      const aPos = a.position ? 1 : 0;
      const bPos = b.position ? 1 : 0;
      if (bPos !== aPos) return bPos - aPos;
      return a.name.localeCompare(b.name);
    });
  }, [members, sosSet]);

  function selectRider(id: number | null) {
    setSelected(id);
    setCamera(id == null ? 'fit' : 'rider');
    if (id != null && window.innerWidth < 900) setSheetOpen(false);
  }

  if (error && !data) {
    return (
      <div className="page center-page">
        <p className="form-error">{error}</p>
        <a className="btn btn-secondary" href="#/monitor">Kembali ke daftar monitor</a>
      </div>
    );
  }
  if (!data) return <div className="boot" aria-busy="true" />;

  const onlineCount = members.filter((m) => m.online).length;
  const focused = selected != null ? members.find((m) => m.id === selected) ?? null : null;

  return (
    <div className="ride is-monitor">
      <RideMap
        pins={pins}
        camera={camera}
        focusId={selected}
        route={data.route}
        nextStopIndex={-1}
        sheetOpen={sheetOpen}
        onUserPan={() => setCamera('free')}
        onSelect={(id) => selectRider(id)}
      />

      <div className="ride-top">
        <button type="button" className="btn btn-float" onClick={() => navigate('/monitor')}>
          ‹ Daftar
        </button>
        <MonitorThemeBtn />
        <div className="ride-title">
          <strong>{data.tour.name}</strong>
          <span className={linkOk ? 'link-ok' : 'link-bad'}>
            {data.ended
              ? 'Tour selesai · Mode Monitor'
              : linkOk
                ? `Monitor · ${onlineCount}/${members.length} online · Tanpa voice`
                : 'Koneksi terputus · mencoba ulang…'}
          </span>
        </div>
        <button
          type="button"
          className="btn btn-float"
          onClick={() => {
            setSelected(null);
            setCamera('fit');
          }}
        >
          Semua
        </button>
      </div>

      {alerts.length > 0 && (
        <div className="ride-overlays">
          <div className="sos-strip" role="status" aria-live="assertive">
            {alerts.map((a) => {
              const rider = members.find((m) => m.id === a.user_id);
              const lat = a.lat ?? rider?.position?.lat ?? null;
              const lng = a.lng ?? rider?.position?.lng ?? null;
              const helperNames = a.acks
                .map((id) => members.find((m) => m.id === id)?.name)
                .filter((n): n is string => Boolean(n));
              return (
                <div key={a.id} className="sos-banner is-mine">
                  <div className="sos-banner-text">
                    <strong>SOS: {rider?.name ?? `Rider #${a.user_id}`} — {reasonLabel(a.reason)}</strong>
                    <span>
                      Dikirim {formatAgo(a.created_at, serverNow)}
                      {helperNames.length > 0 ? ` · ${helperNames.join(', ')} menuju lokasi` : ' · Belum ada yang merespons'}
                    </span>
                    {lat != null && lng != null && (
                      <span className="sos-coords">GPS: {lat.toFixed(5)}, {lng.toFixed(5)}</span>
                    )}
                  </div>
                  <div className="sos-banner-actions">
                    {rider?.position && (
                      <button type="button" className="btn sos-btn-light" onClick={() => selectRider(a.user_id)}>
                        Lihat di peta
                      </button>
                    )}
                    {lat != null && lng != null && (
                      <a
                        className="btn sos-btn-light"
                        href={`https://maps.google.com/?q=${lat},${lng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Google Maps
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {focused && (
        <div className="rider-card monitor-rider-card" role="dialog" aria-label={`Detail ${focused.name}`}>
          <div className="rider-card-head">
            <span className="rider-bike"><Bike user={focused} size={22} /></span>
            <div className="rider-card-id">
              <strong>{focused.name} <Plate text={focused.plate} /></strong>
              <span>{focused.bike_name || 'Motor belum diisi'}</span>
            </div>
            <button type="button" className="icon-btn" onClick={() => setSelected(null)} aria-label="Tutup">✕</button>
          </div>
          <dl className="rider-card-facts">
            <div>
              <dt>Status</dt>
              <dd>{sosSet.has(focused.id) ? 'SOS AKTIF' : focused.online ? 'Sedang jalan' : 'Offline'}</dd>
            </div>
            <div>
              <dt>Kecepatan</dt>
              <dd>{focused.position ? `${formatSpeed(focused.position.speed)} km/jam` : '–'}</dd>
            </div>
            <div>
              <dt>Update GPS</dt>
              <dd>{focused.position ? formatAgo(focused.position.at, serverNow) : 'Belum ada'}</dd>
            </div>
          </dl>
        </div>
      )}

      <aside className={`sheet ${sheetOpen ? '' : 'is-collapsed'}`} aria-label="Daftar rombongan dipantau">
        <button
          type="button"
          className="sheet-toggle"
          onClick={() => setSheetOpen((o) => !o)}
          aria-expanded={sheetOpen}
          aria-controls="monitor-sheet-more"
        >
          <span className="sheet-handle" aria-hidden="true" />
          <span>{sheetOpen ? 'Sembunyikan daftar rider' : `Tampilkan rombongan (${onlineCount}/${members.length} online)`}</span>
        </button>

        <div className="monitor-sheet-bar">
          <span className="monitor-pill-ro">Mode Pantau · Read-Only</span>
          <span className="muted" style={{ fontSize: 13 }}>
            Kode {data.tour.invite_code} · Ketua {data.tour.owner_name}
          </span>
        </div>

        <div id="monitor-sheet-more" className="sheet-more" hidden={!sheetOpen}>
          {pins.length === 0 && (
            <p className="notice">Belum ada rider yang mengirim lokasi GPS di tour ini. Peta akan otomatis memperbarui setiap 4 detik.</p>
          )}
          <ul className="roster">
            {sortedMembers.map((m) => {
              const hasPos = Boolean(m.position);
              const isSos = sosSet.has(m.id);
              const neverStarted = !m.online && m.last_seen === 0 && !hasPos;
              return (
                <li
                  key={m.id}
                  className={`rider ${hasPos ? 'rider-button' : ''} ${selected === m.id ? 'is-selected' : ''}`}
                  onClick={() => hasPos && selectRider(m.id)}
                >
                  <span className="rider-bike"><Bike user={m} size={20} /></span>
                  <span className="rider-main">
                    <span className="rider-name">
                      {m.name} {m.plate ? <Plate text={m.plate} /> : null}
                    </span>
                    <span className="rider-sub">
                      {m.bike_name || 'Motor belum diisi'}
                      {m.position
                        ? ` · GPS ${formatAgo(m.position.at, serverNow)}`
                        : m.last_seen > 0
                          ? ` · Aktif ${formatAgo(m.last_seen, serverNow)} (menunggu GPS)`
                          : ' · Belum tekan Mulai ride'}
                    </span>
                  </span>
                  <span className={`status ${isSos ? 'sos-text' : m.online ? 'status-on' : 'status-off'}`}>
                    {isSos
                      ? 'SOS!'
                      : m.online && m.position
                        ? `${formatSpeed(m.position.speed)} km/j`
                        : m.online
                          ? 'Online'
                          : neverStarted
                            ? 'Di lobi'
                            : 'Offline'}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </aside>
    </div>
  );
}

function MonitorThemeBtn() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  return (
    <button
      type="button"
      className="btn btn-float"
      onClick={() => setThemePref(isDark ? 'light' : 'dark')}
      aria-label={isDark ? 'Ganti ke tema siang' : 'Ganti ke tema malam'}
      title={isDark ? 'Tema malam' : 'Tema siang'}
    >
      {isDark ? '☾' : '☀'}
    </button>
  );
}
