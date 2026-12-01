import type { RouteLine, Stop, StopKind } from './types';

// Layanan gratis tanpa API key:
// - OSRM demo server untuk menghitung rute jalan (dipanggil hanya saat pembuat tour mengedit rute).
// - Photon (Komoot) untuk mencari nama tempat.
// Untuk pemakaian besar, ganti OSRM_URL ke server OSRM/Valhalla sendiri atau OpenRouteService.
const OSRM_URL = 'https://router.project-osrm.org/route/v1/driving';
const PHOTON_URL = 'https://photon.komoot.io';

/** Rombongan motor lebih lambat dari estimasi mobil: lampu merah, saling tunggu, jalan beriringan. */
export const GROUP_PACE = 1.25;

export const STOP_KINDS: { id: StopKind; label: string; stay: number }[] = [
  { id: 'rest', label: 'Istirahat', stay: 15 },
  { id: 'fuel', label: 'Isi bensin', stay: 10 },
  { id: 'food', label: 'Makan', stay: 45 },
  { id: 'photo', label: 'Spot foto', stay: 15 },
  { id: 'hotel', label: 'Menginap', stay: 600 },
  { id: 'other', label: 'Lainnya', stay: 10 },
];

export function kindLabel(kind: StopKind): string {
  if (kind === 'start') return 'Titik kumpul';
  if (kind === 'finish') return 'Tujuan';
  return STOP_KINDS.find((k) => k.id === kind)?.label ?? 'Lainnya';
}

/** Titik pertama selalu titik kumpul, terakhir selalu tujuan. */
export function normalizeKinds(stops: Stop[]): Stop[] {
  return stops.map((s, i) => {
    if (i === 0) return { ...s, kind: 'start', stay_min: 0 };
    if (i === stops.length - 1) return { ...s, kind: 'finish', stay_min: 0 };
    if (s.kind === 'start' || s.kind === 'finish') return { ...s, kind: 'rest', stay_min: s.stay_min || 15 };
    return s;
  });
}

export async function fetchRoute(stops: Stop[], signal?: AbortSignal): Promise<{ line: RouteLine; legs: { distance: number; duration: number }[] }> {
  const path = stops.map((s) => `${s.lng.toFixed(6)},${s.lat.toFixed(6)}`).join(';');
  const res = await fetch(`${OSRM_URL}/${path}?overview=full&geometries=geojson&steps=false`, { signal });
  const data = await res.json();
  if (data.code !== 'Ok' || !data.routes?.length) {
    throw new Error('Rute jalan tidak ditemukan. Geser titik lebih dekat ke jalan.');
  }
  const r = data.routes[0];
  let coords: [number, number][] = r.geometry.coordinates;
  // Jaga ukuran data tetap kecil untuk disimpan di hosting.
  if (coords.length > 6000) {
    const step = Math.ceil(coords.length / 6000);
    coords = coords.filter((_, i) => i % step === 0 || i === coords.length - 1);
  }
  return {
    line: { coords, distance: Math.round(r.distance), duration: Math.round(r.duration * GROUP_PACE) },
    legs: r.legs.map((l: { distance: number; duration: number }) => ({
      distance: Math.round(l.distance),
      duration: Math.round(l.duration * GROUP_PACE),
    })),
  };
}

export interface Place {
  name: string;
  detail: string;
  lat: number;
  lng: number;
}

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: Record<string, string | undefined>;
}

function toPlace(f: PhotonFeature): Place {
  const p = f.properties;
  const name = p.name || [p.street, p.housenumber].filter(Boolean).join(' ') || p.city || 'Tanpa nama';
  const detail = [p.city || p.district, p.county, p.state].filter((v, i, a) => v && a.indexOf(v) === i && v !== name).join(', ');
  return { name, detail, lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] };
}

export async function searchPlaces(q: string, near?: { lat: number; lng: number }, signal?: AbortSignal): Promise<Place[]> {
  const params = new URLSearchParams({ q, limit: '6' });
  if (near) {
    params.set('lat', String(near.lat));
    params.set('lon', String(near.lng));
  }
  const res = await fetch(`${PHOTON_URL}/api/?${params}`, { signal });
  const data = await res.json();
  return (data.features ?? []).map(toPlace);
}

export async function reverseName(lat: number, lng: number): Promise<string | null> {
  try {
    const res = await fetch(`${PHOTON_URL}/reverse?lat=${lat}&lon=${lng}&limit=1`);
    const f = (await res.json()).features?.[0];
    return f ? toPlace(f).name : null;
  } catch {
    return null;
  }
}

export interface ItineraryRow {
  arrive: number | null; // unix detik
  leave: number | null;
}

/** Hitung jam tiba & berangkat tiap titik dari waktu berangkat + lama perjalanan + lama berhenti. */
export function itinerary(stops: Stop[], departAt: number | null): ItineraryRow[] {
  let t = departAt;
  return stops.map((s, i) => {
    if (t == null) return { arrive: null, leave: null };
    if (i > 0) t += s.leg_duration ?? 0;
    const arrive = t;
    t += (s.stay_min ?? 0) * 60;
    return { arrive: i === 0 ? null : arrive, leave: i === stops.length - 1 ? null : t };
  });
}

const timeFmt = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' });
const dayFmt = new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });

export function formatClock(unix: number): string {
  return timeFmt.format(new Date(unix * 1000));
}

export function formatDay(unix: number): string {
  return dayFmt.format(new Date(unix * 1000));
}

export function formatDuration(sec: number): string {
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} mnt`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} j ${rest} mnt` : `${h} jam`;
}

export function formatKm(m: number): string {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(m < 100000 ? 1 : 0).replace('.', ',')} km`;
}

/** Konversi unix ↔ nilai <input type="datetime-local"> di zona waktu HP. */
export function toLocalInput(unix: number | null): string {
  if (unix == null) return '';
  const d = new Date(unix * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromLocalInput(v: string): number | null {
  if (!v) return null;
  const t = new Date(v).getTime();
  return Number.isNaN(t) ? null : Math.round(t / 1000);
}
