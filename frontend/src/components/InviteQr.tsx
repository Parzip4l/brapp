import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { inviteLink } from '../lib/invite';
import type { Tour } from '../lib/types';

/** QR undangan: discan pakai kamera HP → login/daftar → langsung bergabung ke tour. */
export function InviteQr({ tour, onClose }: { tour: Tour; onClose(): void }) {
  const [svg, setSvg] = useState<string>('');
  const link = inviteLink(tour.invite_code);

  useEffect(() => {
    // Selalu hitam di atas putih (juga di tema malam) supaya kamera mudah membaca.
    QRCode.toString(link, { type: 'svg', errorCorrectionLevel: 'M', margin: 2, color: { dark: '#111111', light: '#ffffff' } })
      .then(setSvg)
      .catch(() => setSvg(''));
  }, [link]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="dialog-overlay qr-overlay" role="dialog" aria-modal="true" aria-labelledby="qr-title" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog qr-dialog">
        <h2 id="qr-title" className="dialog-title">Scan untuk gabung</h2>
        <p className="muted">Arahkan kamera HP ke kode ini. Yang belum punya akun diminta daftar dulu, lalu langsung masuk ke tour.</p>
        <div className="qr-box" role="img" aria-label={`QR undangan ${tour.name}`} dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="qr-code-line">
          <span>Atau masukkan kode</span>
          <span className="invite-code">{tour.invite_code}</span>
        </p>
        <button className="btn btn-primary btn-block" onClick={onClose}>Tutup</button>
      </div>
    </div>
  );
}
