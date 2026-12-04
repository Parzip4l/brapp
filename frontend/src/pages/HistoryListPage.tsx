import { useEffect, useState } from 'react';
import { Header } from '../components/Header';
import { api } from '../lib/api';
import { formatClock, formatDay, formatDuration, formatKm } from '../lib/routing';
import type { HistoryPageResult } from '../lib/types';

const PER_PAGE = 10;

export function HistoryListPage() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<HistoryPageResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .history(page, PER_PAGE)
      .then((r) => {
        if (cancelled) return;
        setData(r);
        setLoading(false);
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e.message);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page]);

  const totalPages = data?.total_pages ?? 1;
  const total = data?.total ?? 0;

  function go(next: number) {
    const p = Math.max(1, Math.min(totalPages, next));
    if (p === page) return;
    setPage(p);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div className="page">
      <Header />
      <main className="history-page">
        <a className="back-link" href="#/">Beranda</a>

        <header className="history-list-head">
          <div>
            <h1 className="page-title">Riwayat touring</h1>
            <p className="muted">
              {data ? `${total} touring selesai` : 'Memuat riwayat touring…'}
            </p>
          </div>
          {totalPages > 1 && (
            <span className="page-pill">Halaman {page} / {totalPages}</span>
          )}
        </header>

        {error && <p className="form-error">{error}</p>}

        {loading && !data && <div className="skeleton" />}

        {data && data.tours.length === 0 && (
          <div className="empty-card">
            <p className="empty">Belum ada riwayat touring. Tour yang sudah diselesaikan akan otomatis tersimpan di sini beserta jejak peta & statistik rider.</p>
            <a className="btn btn-secondary" href="#/">Kembali ke beranda</a>
          </div>
        )}

        {data && data.tours.length > 0 && (
          <section className={`tour-list ${loading ? 'is-loading' : ''}`} aria-label="Daftar riwayat touring">
            <ul>
              {data.tours.map((h) => (
                <li key={h.id}>
                  <a className="tour-row" href={`#/riwayat/${h.id}`}>
                    <span className="tour-row-main">
                      <span className="tour-row-name">{h.name}</span>
                      <span className="tour-row-meta">
                        <span>{formatDay(h.started)}, {formatClock(h.started)}</span>
                        {h.distance > 0 && <span>{formatKm(h.distance)}</span>}
                        {h.finished > h.started && <span>{formatDuration(h.finished - h.started)}</span>}
                      </span>
                    </span>
                    <span className="history-riders">{h.riders} rider</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {totalPages > 1 && (
          <nav className="pagination" aria-label="Navigasi halaman riwayat">
            <button type="button" className="btn btn-secondary btn-sm" disabled={page <= 1 || loading} onClick={() => go(page - 1)}>
              ‹ Sebelumnya
            </button>
            <span className="pagination-info">
              Hal. <strong>{page}</strong> dari {totalPages}
            </span>
            <button type="button" className="btn btn-secondary btn-sm" disabled={page >= totalPages || loading} onClick={() => go(page + 1)}>
              Berikutnya ›
            </button>
          </nav>
        )}
      </main>
    </div>
  );
}
