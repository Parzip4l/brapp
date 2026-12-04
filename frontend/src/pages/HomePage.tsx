import { useEffect, useState, type FormEvent } from 'react';
import { navigate, useApp } from '../App';
import { Header } from '../components/Header';
import { InstallPrompt } from '../components/InstallPrompt';
import { api } from '../lib/api';
import { formatClock, formatDay, formatDuration, formatKm } from '../lib/routing';
import type { HistoryItem, Tour } from '../lib/types';

export function HomePage() {
  const { user } = useApp();
  const [tours, setTours] = useState<Tour[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);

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

  return (
    <div className="page">
      <Header />
      <main className="home">
        <div className="home-intro">
          <h1 className="page-title">Halo, {user.name}</h1>
          <p className="muted">Buat tour lalu bagikan kodenya, atau masukkan kode dari ketua rombongan.</p>
        </div>

        <InstallPrompt />

        <div className="home-grid">
          <div className="home-actions">
            <JoinTour />
            <CreateTour />
          </div>

          <section className="tour-list" aria-labelledby="tour-list-title">
            <h2 id="tour-list-title" className="section-title">Tour kamu</h2>
            {loadError && <p className="form-error">{loadError}</p>}
            {!tours && !loadError && <div className="skeleton" />}
            {tours?.length === 0 && (
              <p className="empty">Belum ada tour. Buat tour baru, lalu bagikan kodenya ke rombongan.</p>
            )}
            <ul>
              {tours?.map((t) => (
                <li key={t.id}>
                  <a className="tour-row" href={`#/tour/${t.id}`}>
                    <span className="tour-row-main">
                      <span className="tour-row-name">{t.name}</span>
                      <span className="tour-row-meta">
                        {t.member_count} rider
                        {t.online_count > 0 && <span className="live-dot">{t.online_count} sedang jalan</span>}
                      </span>
                    </span>
                    <span className="code-chip">{t.invite_code}</span>
                  </a>
                </li>
              ))}
            </ul>
            {history.length > 0 && (
              <>
                <div className="history-section-head">
                  <h2 className="section-title">Riwayat terbaru</h2>
                  <a className="history-all-link" href="#/riwayat">
                    Lihat semua ({historyTotal}) ›
                  </a>
                </div>
                <ul>
                  {history.map((h) => (
                    <li key={h.id}>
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
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </div>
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
