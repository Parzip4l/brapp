import maplibregl from 'maplibre-gl';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../App';
import { api } from '../lib/api';
import { mapStyle, setRouteLine, stopMarkerEl, switchMapTheme, whenReady } from '../lib/mapRoute';
import { useTheme } from '../lib/theme';
import {
  STOP_KINDS,
  fetchRoute,
  formatClock,
  formatDay,
  formatDuration,
  formatKm,
  fromLocalInput,
  itinerary,
  kindLabel,
  normalizeKinds,
  reverseName,
  searchPlaces,
  toLocalInput,
  type Place,
} from '../lib/routing';
import type { RouteLine, Stop, StopKind, Tour } from '../lib/types';

type Draft = Stop & { key: string };
let keySeq = 0;
const newKey = () => `s${++keySeq}`;

export function RoutePage({ tourId }: { tourId: string }) {
  const { toast } = useApp();
  const [tour, setTour] = useState<Tour | null>(null);
  const [stops, setStops] = useState<Draft[]>([]);
  const [departAt, setDepartAt] = useState<number | null>(null);
  const [line, setLine] = useState<RouteLine | null>(null);
  const [routing, setRouting] = useState<'idle' | 'busy' | 'error'>('idle');
  const [routeError, setRouteError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [fullMap, setFullMap] = useState(false);
  const toggleFullMap = useCallback(() => setFullMap((f) => !f), []);

  const editable = !!tour?.is_owner;

  useEffect(() => {
    Promise.all([api.tour(tourId), api.route(tourId)])
      .then(([t, r]) => {
        setTour(t.tour);
        setStops(r.stops.map((s) => ({ ...s, key: newKey() })));
        setDepartAt(r.depart_at);
        setLine(r.route);
      })
      .catch((e) => setLoadError(e.message));
  }, [tourId]);

  // Hitung ulang rute jalan setiap titik berubah (hanya saat mengedit).
  const geoKey = stops.map((s) => `${s.lat.toFixed(5)},${s.lng.toFixed(5)}`).join('|');
  useEffect(() => {
    if (!dirty) return;
    if (stops.length < 2) {
      setLine(null);
      setRouting('idle');
      return;
    }
    const ctrl = new AbortController();
    setRouting('busy');
    const t = setTimeout(async () => {
      try {
        const { line: l, legs } = await fetchRoute(stops, ctrl.signal);
        setLine(l);
        setStops((cur) =>
          cur.map((s, i) => ({ ...s, leg_distance: i ? legs[i - 1]?.distance ?? null : null, leg_duration: i ? legs[i - 1]?.duration ?? null : null })),
        );
        setRouting('idle');
        setRouteError(null);
      } catch (e) {
        if (ctrl.signal.aborted) return;
        setRouting('error');
        setRouteError(e instanceof TypeError ? 'Layanan rute tidak bisa dihubungi. Periksa internet lalu geser satu titik untuk mencoba lagi.' : (e as Error).message);
      }
    }, 500);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geoKey, dirty]);

  function update(next: Draft[]) {
    setStops(normalizeKinds(next) as Draft[]);
    setDirty(true);
  }

  async function addStop(lat: number, lng: number, name?: string) {
    const key = newKey();
    const draft: Draft = { key, name: name ?? 'Mencari nama tempat…', kind: 'rest', lat, lng, stay_min: 15, note: '', leg_distance: null, leg_duration: null };
    setStops((cur) => normalizeKinds([...cur, draft]) as Draft[]);
    setDirty(true);
    setActive(key);
    if (!name) {
      const found = await reverseName(lat, lng);
      setStops((cur) => cur.map((s) => (s.key === key ? { ...s, name: found ?? `Titik di ${lat.toFixed(4)}, ${lng.toFixed(4)}` } : s)));
    }
  }

  function patch(key: string, p: Partial<Stop>) {
    update(stops.map((s) => (s.key === key ? { ...s, ...p } : s)));
  }

  function move(index: number, dir: -1 | 1) {
    const next = [...stops];
    const [it] = next.splice(index, 1);
    next.splice(index + dir, 0, it);
    update(next);
  }

  async function save() {
    setSaving(true);
    try {
      const r = await api.saveRoute(tourId, {
        depart_at: departAt,
        stops: stops.map(({ key: _k, ...s }) => s),
        route: stops.length >= 2 ? line : null,
      });
      setStops(r.stops.map((s) => ({ ...s, key: newKey() })));
      setLine(r.route);
      setDirty(false);
      toast('Rute disimpan');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const times = useMemo(() => itinerary(stops, departAt), [stops, departAt]);
  const arriveAt = times.length ? times[times.length - 1].arrive : null;
  const totalStay = stops.reduce((sum, s) => sum + s.stay_min * 60, 0);

  if (loadError) {
    return (
      <div className="page center-page">
        <p className="form-error">{loadError}</p>
        <a className="btn btn-secondary" href="#/">Kembali ke beranda</a>
      </div>
    );
  }
  if (!tour) return <div className="boot" aria-busy="true" />;

  return (
    <div className={`planner ${fullMap ? 'is-full-map' : ''}`}>
      <PlannerMap
        stops={stops}
        line={line}
        editable={editable}
        active={active}
        full={fullMap}
        summary={stops.length ? `${stops.length} titik${line ? `, ${formatKm(line.distance)}, ${formatDuration(line.duration)}` : ''}` : 'Belum ada titik'}
        onToggleFull={toggleFullMap}
        onAdd={addStop}
        onMove={(key, lat, lng) => patch(key, { lat, lng })}
        onPick={setActive}
      />

      <section className="planner-panel">
        <header className="planner-head">
          <a className="back-link" href={`#/tour/${tourId}`}>{tour.name}</a>
          <h1 className="page-title">Rute & itinerary</h1>
        </header>

        <div className="trip-facts">
          <label className="field depart">
            <span>Berangkat</span>
            {editable ? (
              <input type="datetime-local" value={toLocalInput(departAt)} onChange={(e) => { setDepartAt(fromLocalInput(e.target.value)); setDirty(true); }} />
            ) : (
              <strong>{departAt ? `${formatDay(departAt)}, ${formatClock(departAt)}` : 'Belum ditentukan'}</strong>
            )}
          </label>
          <dl className="facts">
            <div><dt>Jarak</dt><dd>{line ? formatKm(line.distance) : '–'}</dd></div>
            <div><dt>Di jalan</dt><dd>{line ? `±${formatDuration(line.duration)}` : '–'}</dd></div>
            <div><dt>Berhenti</dt><dd>{totalStay ? formatDuration(totalStay) : '–'}</dd></div>
            <div><dt>Tiba</dt><dd>{arriveAt ? `±${formatClock(arriveAt)}` : '–'}</dd></div>
          </dl>
          {line && (
            <p className="estimate-note">
              <strong>Estimasi.</strong> Waktu tempuh dan jam tiba dihitung dari rute motor tanpa tol dan lama berhenti di tiap titik.
              Kondisi nyata bisa berbeda karena macet, cuaca, perbaikan jalan, dan kecepatan rombongan.
            </p>
          )}
          {routing === 'busy' && <p className="hint">Menghitung rute jalan…</p>}
          {routing === 'error' && <p className="form-error">{routeError}</p>}
        </div>

        {editable && <PlaceSearch near={stops[stops.length - 1]} onPick={(p) => addStop(p.lat, p.lng, p.name)} />}

        {stops.length === 0 ? (
          <p className="empty">
            {editable
              ? 'Cari tempat di atas atau ketuk peta untuk menambah titik kumpul. Titik berikutnya jadi tempat singgah, titik terakhir jadi tujuan.'
              : 'Pembuat tour belum mengatur rute.'}
          </p>
        ) : (
          <ol className="itinerary">
            {stops.map((s, i) => (
              <li key={s.key} className={`stop stop-row-${s.kind} ${active === s.key ? 'is-active' : ''}`} onFocusCapture={() => setActive(s.key)}>
                {i > 0 && s.leg_distance != null && (
                  <p className="leg">{formatKm(s.leg_distance)}, sekitar {formatDuration(s.leg_duration ?? 0)} berkendara</p>
                )}
                <div className="stop-card">
                  <span className="stop-num" aria-hidden="true">{i + 1}</span>
                  <div className="stop-body">
                    <div className="stop-times">
                      <span className="stop-kind">{kindLabel(s.kind)}</span>
                      {times[i].arrive != null && <span>tiba ±{formatClock(times[i].arrive!)}</span>}
                      {times[i].leave != null && <span>{i === 0 ? 'berangkat ' : 'lanjut ±'}{formatClock(times[i].leave!)}</span>}
                    </div>
                    {editable ? (
                      <>
                        <input className="stop-name" value={s.name} aria-label={`Nama titik ${i + 1}`} onChange={(e) => patch(s.key, { name: e.target.value })} maxLength={120} />
                        {s.kind !== 'start' && s.kind !== 'finish' && (
                          <div className="stop-opts">
                            <select aria-label="Jenis singgah" value={s.kind} onChange={(e) => {
                              const k = e.target.value as StopKind;
                              patch(s.key, { kind: k, stay_min: STOP_KINDS.find((x) => x.id === k)?.stay ?? s.stay_min });
                            }}>
                              {STOP_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
                            </select>
                            <label className="stay">
                              <input type="number" min={0} max={1440} step={5} value={s.stay_min} onChange={(e) => patch(s.key, { stay_min: Math.max(0, Number(e.target.value) || 0) })} />
                              <span>menit</span>
                            </label>
                          </div>
                        )}
                        <input className="stop-note" value={s.note} placeholder="Catatan, misalnya: isi full di sini" aria-label={`Catatan titik ${i + 1}`} onChange={(e) => patch(s.key, { note: e.target.value })} maxLength={300} />
                        {s.kind !== 'start' && (
                          <select
                            className="stop-dest-type"
                            aria-label={`Kategori destinasi titik ${i + 1}`}
                            value={s.destination_type ?? ''}
                            onChange={(e) => patch(s.key, { destination_type: e.target.value })}
                          >
                            <option value="">Kategori destinasi (opsional, untuk badge otomatis GPS)</option>
                            <option value="mountain">Gunung / Dataran Tinggi</option>
                            <option value="beach">Pantai / Pesisir</option>
                            <option value="camping">Camping Ground</option>
                            <option value="waterfall">Air Terjun</option>
                            <option value="lake">Danau / Waduk</option>
                            <option value="landmark">Landmark</option>
                            <option value="historical">Situs Sejarah</option>
                            <option value="attraction">Objek Wisata</option>
                            <option value="meeting_point">Titik Kumpul Komunitas</option>
                            <option value="other">Destinasi Lainnya</option>
                          </select>
                        )}
                      </>
                    ) : (
                      <>
                        <strong className="stop-title">{s.name}</strong>
                        {s.kind !== 'start' && s.kind !== 'finish' && s.stay_min > 0 && <span className="stop-stay">Berhenti {formatDuration(s.stay_min * 60)}</span>}
                        {s.note && <p className="stop-note-text">{s.note}</p>}
                      </>
                    )}
                  </div>
                  {editable && (
                    <div className="stop-tools">
                      <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Naikkan">↑</button>
                      <button type="button" onClick={() => move(i, 1)} disabled={i === stops.length - 1} aria-label="Turunkan">↓</button>
                      <button type="button" onClick={() => update(stops.filter((x) => x.key !== s.key))} aria-label="Hapus titik">✕</button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}

        {editable && (
          <div className="save-bar">
            <span className="muted">{dirty ? 'Ada perubahan yang belum disimpan' : 'Semua perubahan tersimpan'}</span>
            <button className="btn btn-primary" onClick={save} disabled={!dirty || saving || routing === 'busy'}>
              {saving ? 'Menyimpan…' : 'Simpan rute'}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

// ---------- pencarian tempat ----------

function PlaceSearch({ near, onPick }: { near?: { lat: number; lng: number }; onPick(p: Place): void }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const [state, setState] = useState<'idle' | 'busy' | 'none' | 'error'>('idle');

  useEffect(() => {
    if (q.trim().length < 3) {
      setResults([]);
      setState('idle');
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setState('busy');
      try {
        const r = await searchPlaces(q, near, ctrl.signal);
        setResults(r);
        setState(r.length ? 'idle' : 'none');
      } catch {
        if (!ctrl.signal.aborted) setState('error');
      }
    }, 350);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  return (
    <div className="place-search">
      <label className="field">
        <span>Tambah titik</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari SPBU, rest area, kota, atau tempat makan" autoComplete="off" />
      </label>
      {(results.length > 0 || state !== 'idle') && (
        <ul className="place-results" role="listbox">
          {state === 'busy' && <li className="place-state">Mencari…</li>}
          {state === 'none' && <li className="place-state">Tidak ditemukan. Coba nama lain, atau ketuk langsung di peta.</li>}
          {state === 'error' && <li className="place-state">Pencarian tidak bisa dihubungi. Ketuk langsung di peta.</li>}
          {results.map((p, i) => (
            <li key={i}>
              <button type="button" onClick={() => { onPick(p); setQ(''); setResults([]); }}>
                <strong>{p.name}</strong>
                {p.detail && <span>{p.detail}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------- peta perencana ----------

function PlannerMap({
  stops,
  line,
  editable,
  active,
  full,
  summary,
  onToggleFull,
  onAdd,
  onMove,
  onPick,
}: {
  stops: Draft[];
  line: RouteLine | null;
  editable: boolean;
  active: string | null;
  full: boolean;
  summary: string;
  onToggleFull(): void;
  onAdd(lat: number, lng: number): void;
  onMove(key: string, lat: number, lng: number): void;
  onPick(key: string): void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map>();
  const markers = useRef<maplibregl.Marker[]>([]);
  const fitted = useRef(false);
  const { theme } = useTheme();
  const themeRef = useRef(theme);
  const lineRef = useRef(line);
  lineRef.current = line;
  const handlers = useRef({ onAdd, onMove, onPick });
  const stopsRef = useRef(stops);
  stopsRef.current = stops;
  handlers.current = { onAdd, onMove, onPick };

  useEffect(() => {
    const m = new maplibregl.Map({
      container: box.current!,
      style: mapStyle(themeRef.current),
      center: [107.0, -6.6],
      zoom: 8,
      attributionControl: { compact: true },
      pitchWithRotate: false,
      dragRotate: false,
    });
    map.current = m;
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    m.on('load', () => box.current?.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'));
    if (editable) {
      m.on('click', (e) => handlers.current.onAdd(e.lngLat.lat, e.lngLat.lng));
      m.getCanvas().style.cursor = 'crosshair';
    }
    return () => m.remove();
  }, [editable]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    whenReady(m, () => setRouteLine(m, line?.coords ?? null, themeRef.current));
  }, [line]);

  useEffect(() => {
    const m = map.current;
    if (!m || themeRef.current === theme) return;
    themeRef.current = theme;
    switchMapTheme(m, theme, () => lineRef.current?.coords ?? null);
  }, [theme]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    markers.current.forEach((mk) => mk.remove());
    markers.current = stops.map((s, i) => {
      const el = stopMarkerEl(s, i);
      el.classList.toggle('is-active', s.key === active);
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        handlers.current.onPick(s.key);
      });
      const mk = new maplibregl.Marker({ element: el, draggable: editable }).setLngLat([s.lng, s.lat]).addTo(m);
      el.setAttribute('aria-label', el.dataset.label ?? '');
      mk.on('dragend', () => {
        const p = mk.getLngLat();
        handlers.current.onMove(s.key, p.lat, p.lng);
      });
      return mk;
    });

    // Sekali saja: arahkan kamera ke seluruh rute saat data pertama dimuat.
    if (!fitted.current && stops.length) {
      fitted.current = true;
      const b = new maplibregl.LngLatBounds();
      stops.forEach((s) => b.extend([s.lng, s.lat]));
      m.fitBounds(b, { padding: 60, maxZoom: 14, duration: 0 });
    } else if (stops.length && active) {
      const s = stops.find((x) => x.key === active);
      if (s && !m.getBounds().contains([s.lng, s.lat])) m.easeTo({ center: [s.lng, s.lat], duration: 500 });
    }
  }, [stops, active, editable]);

  // Ukuran peta berubah saat masuk/keluar layar penuh: minta MapLibre menggambar ulang.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const t = setTimeout(() => {
      m.resize();
      // Tampilkan seluruh rute setiap kali ukuran peta berubah.
      const pts = stopsRef.current;
      if (pts.length > 1) {
        const b = new maplibregl.LngLatBounds();
        pts.forEach((p) => b.extend([p.lng, p.lat]));
        m.fitBounds(b, { padding: { top: 80, bottom: 120, left: 40, right: 40 }, maxZoom: 14, duration: 400 });
      }
    }, 50);
    document.body.style.overflow = full ? 'hidden' : '';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && full && onToggleFull();
    addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.body.style.overflow = '';
      removeEventListener('keydown', onKey);
    };
  }, [full, onToggleFull]);

  return (
    <div className="planner-map">
      <div ref={box} className="map" />
      <button type="button" className="btn btn-float map-full-toggle" onClick={onToggleFull} aria-pressed={full}>
        <FullIcon exit={full} />
        {full ? 'Kembali' : 'Layar penuh'}
      </button>
      {full && <p className="map-summary">{summary}</p>}
      {editable && <p className="map-hint">Ketuk peta untuk menambah titik. Geser penanda untuk memindahkan.</p>}
    </div>
  );
}

function FullIcon({ exit }: { exit: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {exit ? (
        <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
      ) : (
        <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
      )}
    </svg>
  );
}
