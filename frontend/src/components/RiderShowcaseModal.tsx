import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { formatDay, formatKm } from '../lib/routing';
import type { RiderShowcase } from '../lib/types';
import { BadgeIcon } from './BadgeIcon';
import { Bike, Plate } from './Bike';

export function RiderShowcaseModal({ userId, onClose }: { userId: number; onClose(): void }) {
  const [data, setData] = useState<RiderShowcase | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.riderShowcase(userId).then(setData).catch((e) => setError(e.message));
  }, [userId]);

  return (
    <div className="dialog-overlay" role="dialog" aria-modal="true" aria-label="Profil publik rider" onClick={onClose}>
      <div className="showcase-modal" onClick={(e) => e.stopPropagation()}>
        <header className="share-modal-head">
          <strong>Profil rider</strong>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Tutup">✕</button>
        </header>

        {error && <p className="form-error">{error}</p>}
        {!data && !error && <p className="muted">Memuat profil rider…</p>}

        {data && (
          <div className="showcase-body">
            <div className="showcase-head">
              <span className="rider-card-bike"><Bike user={data.rider} size={30} /></span>
              <div className="showcase-id">
                <strong>{data.rider.name} <Plate text={data.rider.plate} /></strong>
                <span>{data.rider.bike_name || 'Motor belum diisi'}</span>
                <small>Bergabung {formatDay(data.rider.member_since)}</small>
              </div>
            </div>

            <div className="showcase-rank">
              <div>
                <strong>{data.level.rank_name}</strong>
                <span>Level {data.level.level}</span>
              </div>
              <span>{data.unlocked_count}/{data.total_count} badge</span>
            </div>

            <dl className="showcase-stats">
              <div><dt>Total jarak</dt><dd>{data.stats.total_distance_m > 0 ? formatKm(data.stats.total_distance_m) : '0 km'}</dd></div>
              <div><dt>Tour selesai</dt><dd>{data.stats.completed_tours}</dd></div>
              <div><dt>Destinasi</dt><dd>{data.stats.visited_destinations}</dd></div>
              <div><dt>Bulan aktif</dt><dd>{data.stats.active_months}</dd></div>
            </dl>

            {data.featured_badges.length > 0 && (
              <div className="showcase-badges">
                <h3>Featured badges</h3>
                <div className="featured-strip">
                  {data.featured_badges.map((b) => (
                    <div key={b.code} className="badge-tile">
                      <BadgeIcon symbol={b.symbol} tier={b.tier} color={b.color} size={46} />
                      <strong>{b.name}</strong>
                      <span>{b.rarity}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
