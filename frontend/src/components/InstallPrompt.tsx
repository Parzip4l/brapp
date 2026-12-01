import { useState } from 'react';
import { dismissInstall, promptInstall, useInstall } from '../lib/install';

export function InstallPrompt() {
  const mode = useInstall();
  const [busy, setBusy] = useState(false);
  if (!mode) return null;

  return (
    <section className="install-card" aria-labelledby="install-title">
      <img className="install-icon" src="/icon-192.png" alt="" width="52" height="52" />
      <div className="install-body">
        <h2 id="install-title" className="install-title">Pasang Brendy App</h2>
        {mode === 'prompt' ? (
          <p className="install-text">Buka langsung dari layar utama, layar penuh tanpa bar browser.</p>
        ) : (
          <p className="install-text">
            Ketuk tombol <strong>Bagikan</strong> <ShareIcon /> di Safari, lalu pilih <strong>Tambah ke Layar Utama</strong>.
          </p>
        )}
        <div className="install-actions">
          {mode === 'prompt' && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await promptInstall();
                setBusy(false);
              }}
            >
              Tambahkan ke layar utama
            </button>
          )}
          <button type="button" className="btn btn-quiet" onClick={dismissInstall}>
            Nanti saja
          </button>
        </div>
      </div>
    </section>
  );
}

function ShareIcon() {
  return (
    <svg className="install-share" viewBox="0 0 24 24" width="18" height="18" aria-label="ikon Bagikan" role="img">
      <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M6 11H5v10h14V11h-1" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
