import maplibregl from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { Bike, Plate } from '../components/Bike';
import { Header } from '../components/Header';
import { api } from '../lib/api';
import { mapStyle } from '../lib/mapRoute';
import { formatDay, formatDuration, formatKm } from '../lib/routing';
import { useTheme } from '../lib/theme';
import type { PassportStamp, PassportSummary, PassportTimelineItem } from '../lib/types';

export function PassportPage() {
  const [tab, setTab] = useState<'stamps' | 'map' | 'timeline'>('stamps');
  const [summary, setSummary] = useState<PassportSummary | null>(null);
  const [stampsData, setStampsData] = useState<{ stamps: PassportStamp[]; total: number; page: number; total_pages: number } | null>(null);
  const [timelineData, setTimelineData] = useState<{ timeline: PassportTimelineItem[]; total: number; page: number; total_pages: number } | null>(null);

  const [islandFilter, setIslandFilter] = useState('');
  const [provFilter, setProvFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [stampPage, setStampPage] = useState(1);
  const [tlPage, setTlPage] = useState(1);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.passport().then(setSummary).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (tab !== 'stamps') return;
    api
      .passportStamps({
        island: islandFilter,
        province: provFilter,
        type: typeFilter,
        year: yearFilter,
        page: stampPage,
      })
      .then(setStampsData)
      .catch(() => {});
  }, [tab, islandFilter, provFilter, typeFilter, yearFilter, stampPage]);

  useEffect(() => {
    if (tab !== 'timeline') return;
    api.passportTimeline(tlPage, 15).then(setTimelineData).catch(() => {});
  }, [tab, tlPage]);

  if (error && !summary) {
    return (
      <div className="page center-page">
        <p className="form-error">{error}</p>
        <a className="btn btn-secondary" href="#/profil">Kembali ke profil</a>
      </div>
    );
  }
  if (!summary) return <div className="boot" aria-busy="true" />;

  const { rider, level, stats, exploration, islands, provinces } = summary;
  const curYear = new Date().getFullYear();
  const years = [curYear, curYear - 1, curYear - 2];

  return (
    <div className="page">
      <Header />
      <main className="passport-shell">
        <a className="back-link" href="#/profil">Profil</a>

        {/* Cover Paspor Digital */}
        <section className="passport-cover" aria-label="Paspor touring digital">
          <div className="passport-cover-head">
            <div>
              <span className="passport-kicker">Paspor Touring Digital</span>
              <h1 className="passport-name">{rider.name}</h1>
              <p className="passport-sub">
                {level.rank_name} · Lv. {level.level} · Sejak {formatDay(rider.member_since)}
              </p>
            </div>
            <div className="passport-avatar">
              <Bike user={rider} size={40} />
              <Plate text={rider.plate} />
            </div>
          </div>

          <dl className="passport-metrics">
            <div><dt>Jarak</dt><dd>{stats.total_distance_m > 0 ? formatKm(stats.total_distance_m) : '0 km'}</dd></div>
            <div><dt>Touring</dt><dd>{stats.completed_tours}</dd></div>
            <div><dt>Kab/Kota</dt><dd>{stats.visited_cities}</dd></div>
            <div><dt>Destinasi</dt><dd>{stats.visited_destinations}</dd></div>
          </dl>

          <div className="passport-explore">
            <div className="passport-explore-row">
              <span>Eksplorasi Provinsi Indonesia</span>
              <strong>{stats.visited_provinces} / {exploration.total_provinces} ({exploration.provinces_pct.toFixed(1).replace('.', ',')}%)</strong>
            </div>
            <div className="ach-bar is-thin">
              <span style={{ width: `${exploration.provinces_pct}%` }} />
            </div>
            <div className="passport-explore-sub">
              <span>{stats.visited_cities} / {exploration.total_cities} kab/kota ({exploration.cities_pct.toFixed(1).replace('.', ',')}%)</span>
              <span>{stats.visited_islands} / {exploration.total_islands} kepulauan ({exploration.islands_pct.toFixed(1).replace('.', ',')}%)</span>
            </div>
          </div>
        </section>

        <nav className="lobby-tabs" role="tablist" aria-label="Bagian paspor touring">
          <button type="button" role="tab" aria-selected={tab === 'stamps'} onClick={() => setTab('stamps')}>
            Stempel <span className="tab-count">{stats.total_stamps}</span>
          </button>
          <button type="button" role="tab" aria-selected={tab === 'map'} onClick={() => setTab('map')}>
            Peta
          </button>
          <button type="button" role="tab" aria-selected={tab === 'timeline'} onClick={() => setTab('timeline')}>
            Timeline
          </button>
        </nav>

        {tab === 'stamps' && (
          <div className="ach-stack">
            <div className="ach-filters">
              <div className="filter-chips" role="group" aria-label="Jenis stempel">
                {(
                  [
                    ['', 'Semua'],
                    ['region', 'Kota/Wilayah'],
                    ['destination', 'Destinasi'],
                  ] as const
                ).map(([v, label]) => (
                  <button
                    key={v}
                    type="button"
                    className={`filter-chip ${typeFilter === v ? 'is-active' : ''}`}
                    onClick={() => { setTypeFilter(v); setStampPage(1); }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="filter-selects is-three">
                <select value={islandFilter} onChange={(e) => { setIslandFilter(e.target.value); setStampPage(1); }} aria-label="Filter pulau">
                  <option value="">Semua pulau</option>
                  {Object.entries(islands).map(([k, label]) => (
                    <option key={k} value={k}>{label}</option>
                  ))}
                </select>
                <select value={provFilter} onChange={(e) => { setProvFilter(e.target.value); setStampPage(1); }} aria-label="Filter provinsi">
                  <option value="">Semua provinsi</option>
                  {provinces.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
                <select value={yearFilter} onChange={(e) => { setYearFilter(e.target.value); setStampPage(1); }} aria-label="Filter tahun">
                  <option value="">Semua tahun</option>
                  {years.map((y) => (
                    <option key={y} value={String(y)}>{y}</option>
                  ))}
                </select>
              </div>
            </div>

            {!stampsData ? (
              <div className="skeleton" />
            ) : stampsData.stamps.length === 0 ? (
              <div className="empty-card">
                <p className="empty">Belum ada stempel perjalanan. Selesaikan touring atau lakukan check-in destinasi untuk mengoleksi stempel paspormu.</p>
              </div>
            ) : (
              <>
                <div className="stamp-grid">
                  {stampsData.stamps.map((s) => (
                    <article key={s.id} className={`stamp-card is-${s.stamp_type}`}>
                      <span className="stamp-kind">{s.stamp_type === 'region' ? 'WILAYAH' : 'DESTINASI'}</span>
                      <strong className="stamp-label">{s.label}</strong>
                      {s.province_name && <span className="stamp-prov">{s.province_name}</span>}
                      <div className="stamp-foot">
                        <span>{s.visit_count}× kunjung</span>
                        <span>{formatDay(s.last_visit_at)}</span>
                      </div>
                    </article>
                  ))}
                </div>
                {stampsData.total_pages > 1 && (
                  <nav className="pagination">
                    <button type="button" className="btn btn-secondary btn-sm" disabled={stampPage <= 1} onClick={() => setStampPage((p) => p - 1)}>
                      ‹ Sebelumnya
                    </button>
                    <span className="pagination-info">Hal. {stampsData.page} / {stampsData.total_pages}</span>
                    <button type="button" className="btn btn-secondary btn-sm" disabled={stampPage >= stampsData.total_pages} onClick={() => setStampPage((p) => p + 1)}>
                      Berikutnya ›
                    </button>
                  </nav>
                )}
              </>
            )}
          </div>
        )}

        {tab === 'map' && (
          <div className="ach-stack">
            <PassportMap points={summary.map_points} />
            {summary.map_points.length === 0 && (
              <p className="hint">Peta akan menampilkan pin semua wilayah dan destinasi yang sudah kamu kunjungi.</p>
            )}
          </div>
        )}

        {tab === 'timeline' && (
          <div className="ach-stack">
            {!timelineData ? (
              <div className="skeleton" />
            ) : timelineData.timeline.length === 0 ? (
              <div className="empty-card">
                <p className="empty">Belum ada perjalanan tercatat di timeline.</p>
              </div>
            ) : (
              <>
                <ol className="passport-timeline">
                  {timelineData.timeline.map((item) => (
                    <li key={item.tour_id} className="tl-item">
                      <a className="tl-card" href={`#/riwayat/${item.tour_id}`}>
                        <div className="tl-head">
                          <strong>{item.name}</strong>
                          <span>{formatDay(item.ended_at)}</span>
                        </div>
                        <div className="tl-meta">
                          <span>{item.distance_m > 0 ? formatKm(item.distance_m) : '–'}</span>
                          <span>{item.moving_s > 0 ? formatDuration(item.moving_s) : '–'}</span>
                          {item.avg_kmh > 0 && <span>rata-rata {item.avg_kmh.toFixed(1).replace('.', ',')} km/j</span>}
                        </div>
                        {item.stamps.length > 0 && (
                          <div className="tl-stamps">
                            {item.stamps.map((st, idx) => (
                              <span key={idx} className="tl-stamp-chip">{st.label}</span>
                            ))}
                          </div>
                        )}
                      </a>
                    </li>
                  ))}
                </ol>
                {timelineData.total_pages > 1 && (
                  <nav className="pagination">
                    <button type="button" className="btn btn-secondary btn-sm" disabled={tlPage <= 1} onClick={() => setTlPage((p) => p - 1)}>
                      ‹ Sebelumnya
                    </button>
                    <span className="pagination-info">Hal. {timelineData.page} / {timelineData.total_pages}</span>
                    <button type="button" className="btn btn-secondary btn-sm" disabled={tlPage >= timelineData.total_pages} onClick={() => setTlPage((p) => p + 1)}>
                      Berikutnya ›
                    </button>
                  </nav>
                )}
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

function PassportMap({ points }: { points: PassportSummary['map_points'] }) {
  const box = useRef<HTMLDivElement>(null);
  const { theme } = useTheme();

  useEffect(() => {
    if (!box.current) return;
    const m = new maplibregl.Map({
      container: box.current,
      style: mapStyle(theme),
      center: [113.9213, -2.5489], // Indonesia center
      zoom: 4.1,
      attributionControl: false,
    });
    m.addControl(new maplibregl.AttributionControl({ compact: true }), 'top-right');

    if (points.length > 0) {
      const bounds = new maplibregl.LngLatBounds();
      for (const p of points) {
        const el = document.createElement('div');
        el.className = `passport-pin is-${p.type}`;
        el.title = `${p.label}${p.province ? ` (${p.province})` : ''} · ${p.visit_count}×`;
        new maplibregl.Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(m);
        bounds.extend([p.lng, p.lat]);
      }
      if (points.length === 1) {
        m.setCenter([points[0].lng, points[0].lat]);
        m.setZoom(9);
      } else {
        m.fitBounds(bounds, { padding: 48, maxZoom: 11, duration: 0 });
      }
    }

    return () => m.remove();
  }, [points, theme]);

  return <div ref={box} className="passport-map" aria-label="Peta eksplorasi wilayah Indonesia" />;
}
