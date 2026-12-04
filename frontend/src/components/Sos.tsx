import { useEffect, useState } from 'react';
import { SOS_REASONS, reasonLabel } from '../lib/sos';
import type { SosReason } from '../lib/types';

const AUTO_SEND = 10; // detik: kalau rider tidak sempat memilih (misalnya jatuh), SOS tetap terkirim

/** Tombol SOS di bar atas. Ketuk sekali membuka pilihan, jadi tidak terkirim karena tersenggol. */
export function SosButton({ active, onOpen }: { active: boolean; onOpen(): void }) {
  return (
    <button className={`sos-btn ${active ? 'is-active' : ''}`} onClick={onOpen} aria-label={active ? 'SOS aktif' : 'Minta bantuan darurat'}>
      SOS
    </button>
  );
}

export function SosSheet({ onSend, onCancel }: { onSend(r: SosReason): void; onCancel(): void }) {
  const [left, setLeft] = useState(AUTO_SEND);

  useEffect(() => {
    const t = setInterval(() => setLeft((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (left <= 0) onSend('help');
  }, [left, onSend]);

  return (
    <div className="sos-overlay" role="dialog" aria-modal="true" aria-labelledby="sos-title">
      <div className="sos-sheet">
        <h2 id="sos-title" className="sos-title">Minta bantuan rombongan</h2>
        <p className="sos-lead">
          Pilih masalahnya. Kalau tidak memilih, permintaan bantuan terkirim otomatis dalam <strong>{Math.max(0, left)} detik</strong>.
        </p>
        <div className="sos-reasons">
          {SOS_REASONS.map((r) => (
            <button key={r.id} className="sos-reason" onClick={() => onSend(r.id)}>
              {r.label}
            </button>
          ))}
        </div>
        <button className="btn btn-quiet btn-block" onClick={onCancel}>Batal, saya tidak apa-apa</button>
      </div>
    </div>
  );
}

/** Banner untuk rider yang sedang minta bantuan (4 lapis: P2P, retry persisten, SMS fallback menonjol, koordinat mentah). */
export function MySosBanner({
  reason,
  delivered,
  helpers,
  smsHref,
  lat,
  lng,
  onCopyCoords,
  onResolve,
}: {
  reason: SosReason;
  delivered: boolean;
  helpers: string[];
  smsHref: string;
  lat: number | null;
  lng: number | null;
  onCopyCoords?(): void;
  onResolve(): void;
}) {
  const [delayed, setDelayed] = useState(false);

  useEffect(() => {
    if (delivered) {
      setDelayed(false);
      return;
    }
    const t = setTimeout(() => setDelayed(true), 8000);
    return () => clearTimeout(t);
  }, [delivered]);

  const status = !delivered
    ? delayed
      ? 'Sinyal internet tidak tersedia — ketuk Kirim via SMS sekarang (tetap terkirim lewat jaringan telepon). SOS internet akan terus dicoba otomatis.'
      : 'Mengirim ke rombongan, dicoba terus sampai tersambung. Kirim SMS kalau internet mati.'
    : helpers.length
      ? `${helpers.join(', ')} menuju ke lokasimu.`
      : 'Terkirim ke rombongan. Posisimu dibagikan terus sampai kamu menandai aman.';

  const coordsText = lat != null && lng != null ? `${lat.toFixed(5)}, ${lng.toFixed(5)}` : null;

  return (
    <section className="sos-banner is-mine" role="status" aria-live="assertive">
      <div className="sos-banner-text">
        <strong>SOS aktif: {reasonLabel(reason)}</strong>
        <span>{status}</span>
        {coordsText && (
          <span className="sos-coords" aria-label="Koordinat GPS kamu">
            GPS: {coordsText}
          </span>
        )}
      </div>
      <div className="sos-banner-actions">
        <a className={`btn ${delayed && !delivered ? 'sos-btn-sms-urgent' : 'sos-btn-light'}`} href={smsHref}>
          {delayed && !delivered ? 'Kirim via SMS sekarang' : 'Kirim SMS'}
        </a>
        {coordsText && onCopyCoords && (
          <button type="button" className="btn sos-btn-light" onClick={onCopyCoords}>Salin GPS</button>
        )}
        <button className="btn sos-btn-light" onClick={onResolve}>Saya sudah aman</button>
      </div>
    </section>
  );
}

export interface AlertView {
  userId: number;
  name: string;
  reason: SosReason;
  distance: string | null;
  direction: string | null;
  ago: string;
  acked: boolean;
  helpers: string[];
}

/** Peringatan besar saat ada rider lain minta bantuan. */
export function AlertModal({ alert, onGo, onShow, onClose }: { alert: AlertView; onGo(): void; onShow(): void; onClose(): void }) {
  return (
    <div className="sos-overlay" role="alertdialog" aria-modal="true" aria-labelledby="alert-title">
      <div className="sos-sheet is-alert">
        <h2 id="alert-title" className="sos-title">{alert.name} butuh bantuan</h2>
        <p className="sos-reason-big">{reasonLabel(alert.reason)}</p>
        <dl className="sos-facts">
          <div><dt>Jarak</dt><dd>{alert.distance ?? 'Belum diketahui'}</dd></div>
          <div><dt>Arah</dt><dd>{alert.direction ?? '–'}</dd></div>
          <div><dt>Dikirim</dt><dd>{alert.ago}</dd></div>
        </dl>
        {alert.helpers.length > 0 && <p className="sos-lead">{alert.helpers.join(', ')} sudah menuju ke sana.</p>}
        <div className="sos-modal-actions">
          <button className="btn sos-btn-go" onClick={onGo} disabled={alert.acked}>
            {alert.acked ? 'Kamu sedang menuju' : 'Saya ke sana'}
          </button>
          <button className="btn btn-secondary" onClick={onShow}>Lihat di peta</button>
          <button className="btn btn-quiet" onClick={onClose}>Tutup</button>
        </div>
      </div>
    </div>
  );
}

/** Pengingat ringkas selama masih ada SOS aktif dari rider lain. */
export function AlertStrip({ alerts, onShow }: { alerts: AlertView[]; onShow(userId: number): void }) {
  if (!alerts.length) return null;
  return (
    <div className="sos-strip" role="status">
      {alerts.map((a) => (
        <button key={a.userId} className="sos-banner" onClick={() => onShow(a.userId)}>
          <span className="sos-banner-text">
            <strong>SOS: {a.name}, {reasonLabel(a.reason)}</strong>
            <span>
              {a.distance ? `${a.distance} ${a.direction ? `ke ${a.direction}` : ''}` : 'Lokasi belum diketahui'}
              {a.acked ? '. Kamu sedang menuju.' : a.helpers.length ? `. ${a.helpers.join(', ')} menuju.` : ''}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}
