// Mitigasi sinyal jelek & blank spot:
// 1. Cache lokal data tour + garis rute (agar tetap ter-load meski offline / refresh).
// 2. Antrean titik GPS offline -> otomatis di-batch-sync saat sinyal kembali.
// 3. Antrean SOS persisten -> tidak hilang saat refresh, terus retry sampai terkirim.
// 4. Pre-fetch vector tiles peta OpenFreeMap di sepanjang garis rute untuk pemakaian offline.

import { api } from './api';
import { mapStyle } from './mapRoute';
import type { Theme } from './theme';
import type { Member, SosReason, Tour, TourId, TourRoute } from './types';

const TOUR_KEY = (id: TourId) => `brendy.cache.tour.${id}`;
const POS_KEY = (id: TourId) => `brendy.queue.pos.${id}`;
const SOS_KEY = (id: TourId) => `brendy.pending.sos.${id}`;
const MAX_QUEUED_POS = 600; // ±2,5 jam perjalanan offline (tiap 15 dtk)

export interface CachedTourBundle {
  tour: Tour;
  members: Member[];
  route: TourRoute | null;
  savedAt: number;
}

export function saveTourCache(id: TourId, patch: Partial<CachedTourBundle>) {
  try {
    const prev = loadTourCache(id);
    const merged: CachedTourBundle = {
      tour: patch.tour ?? prev?.tour!,
      members: patch.members ?? prev?.members ?? [],
      route: patch.route !== undefined ? patch.route : (prev?.route ?? null),
      savedAt: Date.now(),
    };
    if (!merged.tour) return;
    localStorage.setItem(TOUR_KEY(id), JSON.stringify(merged));
  } catch {
    /* kuota storage penuh */
  }
}

export function loadTourCache(id: TourId): CachedTourBundle | null {
  try {
    const raw = localStorage.getItem(TOUR_KEY(id));
    return raw ? (JSON.parse(raw) as CachedTourBundle) : null;
  } catch {
    return null;
  }
}

export interface QueuedPosition {
  lat: number;
  lng: number;
  heading: number | null;
  speed: number | null;
  accuracy: number | null;
  altitude: number | null;
  motion: number | null;
  recorded_at: number; // unix detik saat GPS terekam
}

export function getQueuedPositions(id: TourId): QueuedPosition[] {
  try {
    const raw = localStorage.getItem(POS_KEY(id));
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function enqueuePosition(id: TourId, pt: QueuedPosition): number {
  const list = getQueuedPositions(id);
  list.push(pt);
  const trimmed = list.length > MAX_QUEUED_POS ? list.slice(-MAX_QUEUED_POS) : list;
  try {
    localStorage.setItem(POS_KEY(id), JSON.stringify(trimmed));
  } catch {
    /* abaikan jika penuh */
  }
  return trimmed.length;
}

let flushing = false;

/** Kirim seluruh titik GPS yang tertahan saat offline dalam potongan batch (maks 100/request). */
export async function flushQueuedPositions(id: TourId): Promise<{ flushed: number; remaining: number }> {
  if (flushing) return { flushed: 0, remaining: getQueuedPositions(id).length };
  let list = getQueuedPositions(id);
  if (!list.length) return { flushed: 0, remaining: 0 };

  flushing = true;
  let flushed = 0;
  try {
    while (list.length > 0) {
      const chunk = list.slice(0, 100);
      await api.positionsBatch(id, chunk);
      flushed += chunk.length;
      list = list.slice(chunk.length);
      if (list.length > 0) localStorage.setItem(POS_KEY(id), JSON.stringify(list));
      else localStorage.removeItem(POS_KEY(id));
    }
  } catch {
    // Sinyal masih putus; sisa titik tetap aman tersimpan untuk percobaan berikutnya.
  } finally {
    flushing = false;
  }
  return { flushed, remaining: list.length };
}

export interface PendingSos {
  reason: SosReason;
  lat: number | null;
  lng: number | null;
  createdAt: number;
  delivered: boolean;
}

export function savePendingSos(id: TourId, sos: PendingSos) {
  try {
    localStorage.setItem(SOS_KEY(id), JSON.stringify(sos));
  } catch {
    /* abaikan */
  }
}

export function loadPendingSos(id: TourId): PendingSos | null {
  try {
    const raw = localStorage.getItem(SOS_KEY(id));
    return raw ? (JSON.parse(raw) as PendingSos) : null;
  } catch {
    return null;
  }
}

export function clearPendingSos(id: TourId) {
  try {
    localStorage.removeItem(SOS_KEY(id));
  } catch {
    /* abaikan */
  }
}

// ---------- Pre-fetch peta offline sepanjang rute ----------

function lngLatToTile(lng: number, lat: number, z: number): [number, number] {
  const n = 2 ** z;
  const x = Math.floor(((lng + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
  return [Math.max(0, Math.min(n - 1, x)), Math.max(0, Math.min(n - 1, y))];
}

/**
 * Unduh style + vector tiles OpenFreeMap di sepanjang koridor rute (zoom 10, 12, 13)
 * ke cache Service Worker (`brendy-tiles-v1`) agar peta tetap ter-load di area tanpa sinyal.
 */
export async function prefetchRouteMap(
  coords: [number, number][],
  theme: Theme,
  onProgress?: (done: number, total: number) => void,
): Promise<{ cached: number; total: number }> {
  if (!coords.length) return { cached: 0, total: 0 };

  const styleUrl = mapStyle(theme);
  const styleRes = await fetch(styleUrl);
  if (!styleRes.ok) throw new Error('Gagal mengunduh style peta.');
  const styleJson = (await styleRes.json()) as {
    sources?: Record<string, { url?: string; tiles?: string[] }>;
  };

  // Temukan template URL vector tile dari sumber OpenFreeMap (TileJSON)
  let tileTemplate: string | null = null;
  for (const src of Object.values(styleJson.sources ?? {})) {
    if (src.tiles?.length) {
      tileTemplate = src.tiles[0];
      break;
    }
    if (src.url) {
      try {
        const tjRes = await fetch(src.url);
        if (tjRes.ok) {
          const tj = (await tjRes.json()) as { tiles?: string[] };
          if (tj.tiles?.length) {
            tileTemplate = tj.tiles[0];
            break;
          }
        }
      } catch {
        /* lanjut cek source lain */
      }
    }
  }

  if (!tileTemplate) {
    return { cached: 1, total: 1 };
  }

  // Sampel titik sepanjang rute (~maks 60 titik) lalu kumpulkan tile unik pada zoom 10, 12, 13 (maks 160 tile).
  const step = Math.max(1, Math.floor(coords.length / 60));
  const urls = new Set<string>();
  const zooms = [10, 12, 13];

  for (let i = 0; i < coords.length; i += step) {
    const [lng, lat] = coords[i];
    for (const z of zooms) {
      const [x, y] = lngLatToTile(lng, lat, z);
      urls.add(tileTemplate.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y)));
      if (urls.size >= 160) break;
    }
    if (urls.size >= 160) break;
  }

  const list = [...urls];
  let done = 0;
  let cached = 0;
  onProgress?.(0, list.length);

  // Unduh paralel ringan (4 sekaligus) agar cepat tanpa membebani jaringan
  const concurrency = 4;
  let cursor = 0;
  async function worker() {
    while (cursor < list.length) {
      const u = list[cursor++];
      try {
        const r = await fetch(u);
        if (r.ok) cached++;
      } catch {
        /* abaikan tile gagal */
      }
      done++;
      onProgress?.(done, list.length);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  return { cached, total: list.length };
}
