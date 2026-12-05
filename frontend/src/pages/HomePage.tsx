import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { navigate, useApp } from '../App';
import { Header } from '../components/Header';
import { InstallPrompt } from '../components/InstallPrompt';
import { ShareIcon, ShareStoryModal } from '../components/ShareStoryModal';
import { api } from '../lib/api';
import { formatClock, formatDay, formatDuration, formatKm } from '../lib/routing';
import { buildTourShareFromHistory, buildTourShareFromLobby, type SharePayload } from '../lib/storyCard';
import type { HistoryItem, Tour } from '../lib/types';

export function HomePage() {
  const { user, toast } = useApp();
  const [tours, setTours] = useState<Tour[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [sharePayload, setSharePayload] = useState<SharePayload | null>(null);
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function removeHistoryTour(id: string, name: string) {
    if (deletingId) return;
    if (!confirm(`Hapus "${name}" dari riwayat touring kamu?`)) return;
    setDeletingId(id);
    try {
      await api.deleteHistory(id);
      toast('Riwayat touring dihapus');
      setHistory((cur) => cur.filter((x) => x.id !== id));
      setHistoryTotal((n) => Math.max(0, n - 1));
    } catch (e) {
      toast((e as Error).message || 'Gagal menghapus riwayat');
    } finally {
      setDeletingId(null);
    }
  }

  async function shareActiveTour(t: Tour) {
    if (sharingId) return;
    setSharingId(t.id);
    try {
      const route = await api.route(t.id).catch(() => null);
      setSharePayload(buildTourShareFromLobby(t, route, t.member_count, user));
    } finally {
      setSharingId(null);
    }
  }

  async function shareHistoryTour(id: string) {
    if (sharingId) return;
    setSharingId(id);
    try {
      const detail = await api.historyDetail(id);
      setSharePayload(buildTourShareFromHistory(detail, user));
    } catch (e) {
      toast((e as Error).message || 'Gagal menyiapkan kartu Story');
    } finally {
      setSharingId(null);
    }
  }

  useEffect(() => {
    api
      .tours()
      .then((r) => setTours(r.tours))
      .catch((e) => setLoadError(e.message));
    api
      .history(1, 3)
      .then((r) => {
        setHistory(r.tours);
        setHistoryTotal(r.total);
      })
      .catch(() => {});
  }, []);

  const activeTours = useMemo(() => {
    if (!tours) return null;
    return [...tours].sort((a, b) => {
      const aLive = a.online_count > 0 ? 1 : 0;
      const bLive = b.online_count > 0 ? 1 : 0;
      if (bLive !== aLive) return bLive - aLive;
      if (b.online_count !== a.online_count) return b.online_count - a.online_count;
      return b.created_at - a.created_at;
    });
  }, [tours]);

  const hasActiveTours = (activeTours?.length ?? 0) > 0;
  const showActiveSection = tours === null || Boolean(loadError) || hasActiveTours;
  const showEmptyNotice = tours !== null && tours.length === 0 && history.length === 0;
  const showRightColumn = history.length > 0 || showEmptyNotice;

  return (
    <div className="page">
      <Header />
      <main className="home">
        <div className="home-intro">
          <h1 className="page-title">Halo, {user.name}</h1>
          {!hasActiveTours && (
            <p className="muted">Buat tour lalu bagikan kodenya, atau masukkan kode dari ketua rombongan.</p>
          )}
        </div>

        {showActiveSection && (
          <section className="active-tours" aria-labelledby="active-tours-title">
            <div className="active-tours-head">
              <h2 id="active-tours-title" className="section-title">Touring aktif</h2>
              {activeTours && activeTours.length > 1 && (
                <span className="active-tours-count">{activeTours.length} tour</span>
              )}
            </div>
            {loadError && <p className="form-error">{loadError}</p>}
            {tours === null && !loadError && <div className="skeleton active-tour-skeleton" />}
            {activeTours && activeTours.length > 0 && (
              <ul className={`active-tour-grid ${activeTours.length === 1 ? 'is-single' : ''}`}>
                {activeTours.map((t) => (
                  <li key={t.id}>
                    <a className={`active-tour-card ${t.online_count > 0 ? 'is-live' : ''}`} href={`#/tour/${t.id}`}>
                      <div className="active-tour-top">
                        {t.online_count > 0 ? (
                          <span className="active-tour-badge is-live">
                            <span className="live-dot">{t.online_count} sedang jalan</span>
                          </span>
                        ) : (
                          <span className="active-tour-badge">Aktif</span>
                        )}
                        <span className="code-chip">{t.invite_code}</span>
                      </div>
                      <div className="active-tour-body">
                        <span className="active-tour-name">{t.name}</span>
                        <span className="tour-row-meta">
                          <span>{t.member_count} rider</span>
                          {t.route_distance != null && t.route_distance > 0 && (
                            <span>{formatKm(t.route_distance)}</span>
                          )}
                          {t.depart_at != null && (
                            <span>{formatDay(t.depart_at)}, {formatClock(t.depart_at)}</span>
                          )}
                        </span>
                      </div>
                      <div className="active-tour-foot">
                        <span className="active-tour-cta" aria-hidden="true">Buka touring ›</span>
                        <button
                          type="button"
                          className="card-share-pill"
                          disabled={sharingId === t.id}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            shareActiveTour(t);
                          }}
                          aria-label={`Bagikan Story ${t.name}`}
                        >
                          <ShareIcon size={14} />
                          Story
                        </button>
                      </div>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        <InstallPrompt />

        <div className={`home-grid ${!showRightColumn ? 'is-actions-only' : ''}`}>
          <div className="home-actions">
            <JoinTour />
            <CreateTour />
          </div>

          {showRightColumn && (
            <section className="tour-list" aria-labelledby="history-list-title">
              {showEmptyNotice && (
                <>
                  <h2 id="history-list-title" className="section-title">Tour kamu</h2>
                  <p className="empty">Belum ada tour aktif. Buat tour baru, lalu bagikan kodenya ke rombongan.</p>
                </>
              )}
              {history.length > 0 && (
                <>
                  <div className="history-section-head is-top">
                    <h2 id="history-list-title" className="section-title">Riwayat terbaru</h2>
                    <a className="history-all-link" href="#/riwayat">
                      Lihat semua ({historyTotal}) ›
                    </a>
                  </div>
                  <ul>
                    {history.map((h) => (
                      <li key={h.id} className="tour-row-wrap">
                        <a className="tour-row" href={`#/riwayat/${h.id}`}>
                          <span className="tour-row-main">
                            <span className="tour-row-name">{h.name}</span>
                            <span className="tour-row-meta">
                              {formatDay(h.started)}, {formatClock(h.started)}
                              {h.distance > 0 && <span>{formatKm(h.distance)}</span>}
                              {h.finished > h.started && <span>{formatDuration(h.finished - h.started)}</span>}
                            </span>
                          </span>
                          <span className="history-riders">{h.riders} rider</span>
                        </a>
                        <button
                          type="button"
                          className="tour-share-btn"
                          onClick={() => shareHistoryTour(h.id)}
                          disabled={sharingId === h.id}
                          aria-label={`Bagikan Story ${h.name}`}
                          title="Bagikan Story (WA / IG)"
                        >
                          <ShareIcon size={17} />
                        </button>
                        <button
                          type="button"
                          className="tour-delete-btn"
                          onClick={() => removeHistoryTour(h.id, h.name)}
                          disabled={deletingId === h.id}
                          aria-label={`Hapus riwayat ${h.name}`}
                          title="Hapus riwayat touring"
                        >
                          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <polyline points="3 6 5 6 21 6" />
                            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                            <path d="M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                          </svg>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}
        </div>
        {sharePayload && (
          <ShareStoryModal payload={sharePayload} onClose={() => setSharePayload(null)} />
        )}
      </main>
    </div>
  );
}

function JoinTour() {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { tour } = await api.joinTour(code);
      navigate(`/tour/${tour.id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="panel" onSubmit={submit}>
      <h2 className="section-title">Gabung tour</h2>
      <label className="field">
        <span>Kode undangan</span>
        <input
          className="code-input"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
          placeholder="K7RM2Q"
          inputMode="text"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          required
          minLength={6}
        />
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="btn btn-primary btn-block" disabled={busy || code.length < 6}>
        {busy ? 'Bergabung…' : 'Gabung'}
      </button>
    </form>
  );
}

function CreateTour() {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { tour } = await api.createTour(name);
      navigate(`/tour/${tour.id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="panel" onSubmit={submit}>
      <h2 className="section-title">Buat tour baru</h2>
      <label className="field">
        <span>Nama tour</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Jakarta – Bandung via Puncak" maxLength={80} required />
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="btn btn-secondary btn-block" disabled={busy || !name.trim()}>
        {busy ? 'Membuat…' : 'Buat tour'}
      </button>
    </form>
  );
}
