import { useEffect, useRef, useState } from 'react';
import { navigate } from '../App';
import { api } from '../lib/api';

/** Dibuka dari QR / link undangan saat sudah login: langsung bergabung lalu masuk ke halaman tour. */
export function JoinPage({ code }: { code: string }) {
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // StrictMode menjalankan efek dua kali saat development
    started.current = true;
    api
      .joinTour(code)
      .then(({ tour }) => {
        // Ganti URL (bukan tambah) supaya tombol kembali tidak mengulang proses gabung.
        location.replace(`#/tour/${tour.id}`);
      })
      .catch((e) => setError(e.message));
  }, [code]);

  if (error) {
    return (
      <div className="page center-page">
        <img className="auth-badge join-badge" src="/logo-badge.png" alt="Brendy App" />
        <p className="form-error">{error}</p>
        <button className="btn btn-secondary" onClick={() => navigate('/')}>Ke beranda</button>
      </div>
    );
  }
  return (
    <div className="page center-page" aria-busy="true">
      <img className="auth-badge join-badge" src="/logo-badge.png" alt="Brendy App" />
      <p className="muted">Bergabung ke tour…</p>
    </div>
  );
}
