import maplibregl from 'maplibre-gl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { navigate, useApp } from '../App';
import { Bike, Plate } from '../components/Bike';
import { Header } from '../components/Header';
import { ShareIcon, ShareStoryModal } from '../components/ShareStoryModal';
import { api } from '../lib/api';
import { safeColor } from '../lib/bikes';
import { mapStyle } from '../lib/mapRoute';
import { formatClock, formatDay, formatDuration, formatKm, kindLabel } from '../lib/routing';
import { reasonLabel } from '../lib/sos';
import { buildTourShareFromHistory } from '../lib/storyCard';
import { useTheme } from '../lib/theme';
import type { HistoryDetail, RiderResult } from '../lib/types';

export function HistoryPage({ tourId }: { tourId: string }) {
  const { user, toast } = useApp();
  const [data, setData] = useState<HistoryDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [focus, setFocus] = useState<number | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function removeHistory() {
    if (!data || deleting) return;
    if (!confirm(`Hapus "${data.tour.name}" dari riwayat touring kamu? Data jejak & statistikmu untuk tour ini akan dihapus.`)) {
      return;
    }
    setDeleting(true);
    try {
      await api.deleteHistory(tourId);
      toast('Riwayat touring dihapus');
      navigate('/riwayat');
    } catch (e) {
      toast((e as Error).message || 'Gagal menghapus riwayat');
      setDeleting(false);
    }
  }

  useEffect(() => {
    api.historyDetail(tourId).then(setData).catch((e) => setError(e.message));
  }, [tourId]);

  const sharePayload = useMemo(
    () => (data ? buildTourShareFromHistory(data, user) : null),
    [data, user],
  );

  if (error) {
    return (
      <div className="page center-page">
        <p className="form-error">{error}</p>
        <a className="btn btn-secondary" href="#/">Kembali ke beranda</a>
      </div>
    );
  }
  if (!data) return <div className="boot" aria-busy="true" />;

  const { tour, route, riders, alerts } = data;
  const starts = riders.map((r) => r.first_at).filter((v): v is number => v != null);
  const ends = riders.map((r) => r.last_at).filter((v): v is number => v != null);
  const start = starts.length ? Math.min(...starts) : route.depart_at ?? tour.created_at;
  const end = ends.length ? Math.max(...ends) : tour.ended_at ?? start;
  const longest = riders.reduce((m, r) => Math.max(m, r.distance), 0);
  const stops = route.stops;

  return (
    <div className="page">
      <Header />
      <main className="history">
        <a className="back-link" href="#/riwayat">Riwayat touring</a>
        <header className="history-head">
          <div className="history-head-row">
            <h1 className="page-title">{tour.name}</h1>
            <div className="history-head-actions">
              <button type="button" className="btn btn-primary btn-sm share-trigger" onClick={() => setShareOpen(true)}>
                <ShareIcon size={16} />
                Bagikan Story
              </button>
              <button
                type="button"
                className="btn btn-quiet btn-sm btn-danger-quiet"
                disabled={deleting}
                onClick={removeHistory}
              >
                {deleting ? 'Menghapus…' : 'Hapus'}
              </button>
            </div>
          </div>
          <p className="muted">
            {formatDay(start)}, {formatClock(start)} sampai {formatDay(end) === formatDay(start) ? '' : `${formatDay(end)}, `}
            {formatClock(end)}
          </p>
        </header>
        {shareOpen && sharePayload && (
          <ShareStoryModal payload={sharePayload} onClose={() => setShareOpen(false)} />
        )}

        <dl className="history-facts">
          <div><dt>Jarak</dt><dd>{longest ? formatKm(longest) : '–'}</dd></div>
          <div><dt>Durasi</dt><dd>{end > start ? formatDuration(end - start) : '–'}</dd></div>
          <div><dt>Rider</dt><dd>{riders.length}</dd></div>
          <div><dt>SOS</dt><dd>{alerts.length}</dd></div>
        </dl>

        <HistoryMap data={data} focus={focus} />

        <section>
          <h2 className="section-title">Rider</h2>
          {riders.length === 0 ? (
            <p className="empty">Tidak ada jejak tersimpan. Jejak hanya terekam dari rider yang memulai ride dengan GPS aktif.</p>
          ) : (
            <ul className="result-list">
              {riders.map((r) => (
                <li key={r.id}>
                  <button
                    className={`result ${focus === r.id ? 'is-focus' : ''}`}
                    onClick={() => setFocus((f) => (f === r.id ? null : r.id))}
                    aria-pressed={focus === r.id}
                  >
                    <span className="result-swatch" style={{ background: safeColor(r.bike_color) }} aria-hidden="true" />
                    <span className="rider-bike"><Bike user={r} size={20} /></span>
                    <span className="result-id">
                      <strong>{r.name} <Plate text={r.plate} /></strong>
                      <span>{r.bike_name || 'Motor belum diisi'}</span>
                      {r.verification_status === 'rejected' && (
                        <span className="cheat-badge is-rejected">Terindikasi Fake GPS · tidak dihitung XP/badge</span>
                      )}
                      {r.verification_status === 'flagged' && (
                        <span className="cheat-badge is-flagged">Anomali GPS · tidak dihitung XP/badge</span>
                      )}
                    </span>
                    <ResultStats r={r} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {riders.length > 0 && <p className="hint">Ketuk rider untuk menyorot jejaknya di peta.</p>}
        </section>

        {stops.length >= 2 && (
          <section>
            <h2 className="section-title">Rencana rute</h2>
            <p className="route-ends">
              <strong>{stops[0].name}</strong>
              <span aria-hidden="true" className="route-arrow" />
              <strong>{stops[stops.length - 1].name}</strong>
            </p>
            <p className="muted">
              {route.route ? `${formatKm(route.route.distance)} direncanakan` : ''}
              {stops.length > 2 ? `, singgah di ${stops.slice(1, -1).map((s) => `${s.name} (${kindLabel(s.kind).toLowerCase()})`).join(', ')}` : ''}.
            </p>
          </section>
        )}

        {alerts.length > 0 && (
          <section>
            <h2 className="section-title">Catatan SOS</h2>
            <ul className="sos-log">
              {alerts.map((a, i) => (
                <li key={i}>
                  <strong>{formatClock(a.created_at)}</strong>
                  <span>
                    {a.name}: {reasonLabel(a.reason)}
                    {a.helpers.length ? `, dibantu ${a.helpers.join(', ')}` : ''}
                    {a.resolved_at ? `. Aman ${formatClock(a.resolved_at)}.` : '.'}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}

function ResultStats({ r }: { r: RiderResult }) {
  return (
    <dl className="result-stats">
      <div><dt>Jarak</dt><dd>{formatKm(r.distance)}</dd></div>
      <div><dt>Bergerak</dt><dd>{r.moving ? formatDuration(r.moving) : '–'}</dd></div>
      <div><dt>Rata-rata</dt><dd>{r.avg_kmh ? `${Math.round(r.avg_kmh)} km/j` : '–'}</dd></div>
      <div><dt>Maks</dt><dd>{r.max_kmh ? `${Math.round(r.max_kmh)} km/j` : '–'}</dd></div>
    </dl>
  );
}

/** Peta riwayat: rencana rute (garis putus abu-abu) + jejak asli tiap rider sesuai warna tangkinya. */
function HistoryMap({ data, focus }: { data: HistoryDetail; focus: number | null }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map>();
  const { theme } = useTheme();
  const focusRef = useRef(focus);
  focusRef.current = focus;

  useEffect(() => {
    const m = new maplibregl.Map({
      container: box.current!,
      style: mapStyle(theme),
      center: [107, -6.6],
      zoom: 8,
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
    });
    map.current = m;
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

    const markers: maplibregl.Marker[] = [];
    const draw = () => {
      const plan = data.route.route?.coords ?? [];
      m.addSource('plan', { type: 'geojson', data: line(plan) });
      m.addLayer({
        id: 'plan',
        type: 'line',
        source: 'plan',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': theme === 'dark' ? '#6b747e' : '#8a929c', 'line-width': 3, 'line-dasharray': [2, 2] },
      });
      for (const r of data.riders) {
        m.addSource(`t${r.id}`, { type: 'geojson', data: line(r.track) });
        m.addLayer({
          id: `t${r.id}-case`,
          type: 'line',
          source: `t${r.id}`,
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': theme === 'dark' ? '#0c0e10' : '#ffffff', 'line-width': 8 },
        });
        m.addLayer({
          id: `t${r.id}`,
          type: 'line',
          source: `t${r.id}`,
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': safeColor(r.bike_color), 'line-width': 4.5 },
        });
      }
      applyFocus(m, data.riders, focusRef.current);
    };
    m.on('load', () => {
      box.current?.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
      draw();
    });

    // Penanda akhir jejak tiap rider (nama di titik terakhir).
    for (const r of data.riders) {
      const last = r.track[r.track.length - 1];
      if (!last) continue;
      const el = document.createElement('div');
      el.className = 'track-end';
      el.style.setProperty('--c', safeColor(r.bike_color));
      el.textContent = r.name;
      markers.push(new maplibregl.Marker({ element: el, anchor: 'left', offset: [-6, 0] }).setLngLat(last).addTo(m));
    }

    const all = [...data.riders.flatMap((r) => r.track), ...(data.route.route?.coords ?? [])];
    if (all.length) {
      const b = new maplibregl.LngLatBounds();
      all.forEach((p) => b.extend(p));
      m.fitBounds(b, { padding: 40, maxZoom: 15, duration: 0 });
    }
    return () => {
      markers.forEach((mk) => mk.remove());
      m.remove();
    };
    // Peta dibuat ulang kalau data atau tema berubah (jarang), supaya kode tetap sederhana.
  }, [data, theme]);

  useEffect(() => {
    const m = map.current;
    if (m?.isStyleLoaded()) applyFocus(m, data.riders, focus);
  }, [focus, data]);

  return <div ref={box} className="history-map" />;
}

function line(coords: [number, number][]): GeoJSON.Feature {
  return { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } };
}

function applyFocus(m: maplibregl.Map, riders: RiderResult[], focus: number | null) {
  for (const r of riders) {
    if (!m.getLayer(`t${r.id}`)) continue;
    const dim = focus != null && focus !== r.id;
    m.setPaintProperty(`t${r.id}`, 'line-opacity', dim ? 0.25 : 1);
    m.setPaintProperty(`t${r.id}-case`, 'line-opacity', dim ? 0.2 : 1);
    m.setPaintProperty(`t${r.id}`, 'line-width', focus === r.id ? 6.5 : 4.5);
    if (focus === r.id) m.moveLayer(`t${r.id}-case`), m.moveLayer(`t${r.id}`);
  }
}
