import { useSyncExternalStore } from 'react';

// Tema tampilan: siang (kontras tinggi untuk terik matahari) atau malam (redup, tidak menyilaukan).
// "Otomatis" mengikuti matahari terbit/terbenam di lokasi rider, bukan pengaturan HP,
// karena banyak HP tetap di mode terang walaupun sudah malam.

export type ThemePref = 'auto' | 'light' | 'dark';
export type Theme = 'light' | 'dark';

const KEY = 'brapp.theme';
let pref: ThemePref = readPref();
let loc = { lat: -6.2, lng: 106.8 }; // default Jakarta sampai GPS tersedia
let current: Theme = typeof window === 'undefined' ? 'light' : resolve();
const listeners = new Set<() => void>();

function readPref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'auto';
  } catch {
    return 'auto';
  }
}

function resolve(): Theme {
  if (pref !== 'auto') return pref;
  return isDaylight(Date.now(), loc.lat, loc.lng) ? 'light' : 'dark';
}

function apply() {
  const next = resolve();
  const changed = next !== current;
  current = next;
  document.documentElement.dataset.theme = current;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', current === 'dark' ? '#111417' : '#23272C');
  if (changed) listeners.forEach((l) => l());
}

export function initTheme() {
  apply();
  setInterval(apply, 60_000); // cek ulang tiap menit, menjelang senja tema berganti sendiri
}

export function setThemePref(p: ThemePref) {
  pref = p;
  try {
    localStorage.setItem(KEY, p);
  } catch {
    /* mode privat: preferensi hanya berlaku sampai halaman ditutup */
  }
  apply();
  listeners.forEach((l) => l());
}

/** Dipanggil dari GPS supaya jam matahari sesuai lokasi touring. */
export function setThemeLocation(lat: number, lng: number) {
  if (Math.abs(lat - loc.lat) + Math.abs(lng - loc.lng) < 0.5) return;
  loc = { lat, lng };
  apply();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useTheme(): { theme: Theme; pref: ThemePref } {
  const theme = useSyncExternalStore(subscribe, () => current);
  const p = useSyncExternalStore(subscribe, () => pref);
  return { theme, pref: p };
}

/** Siang kalau sekarang berada di antara terbit & terbenam hari ini, kemarin, atau besok (aman untuk semua zona waktu). */
export function isDaylight(now: number, lat: number, lng: number): boolean {
  const base = solarDay(now, lng);
  return [-1, 0, 1].some((d) => {
    const t = sunTimesForDay(base + d, lat, lng);
    return now >= t.sunrise && now < t.sunset;
  });
}

/** Jam matahari terbit & terbenam untuk hari matahari lokal yang sedang berjalan (ms epoch). */
export function sunTimes(date: Date, lat: number, lng: number): { sunrise: number; sunset: number } {
  return sunTimesForDay(solarDay(date.getTime(), lng), lat, lng);
}

/** Nomor hari sejak J2000 yang siang harinya (transit matahari) paling dekat dengan waktu ini di lokasi tsb. */
function solarDay(ms: number, lng: number): number {
  const jd = ms / 86400000 + 2440587.5;
  return Math.round(jd - 2451545 - 0.0008 + lng / 360);
}

/** Rumus sunrise equation, akurat ±2 menit. */
function sunTimesForDay(n: number, lat: number, lng: number): { sunrise: number; sunset: number } {
  const rad = Math.PI / 180;
  const jStar = n - lng / 360;
  const M = (357.5291 + 0.98560028 * jStar) % 360;
  const C = 1.9148 * Math.sin(M * rad) + 0.02 * Math.sin(2 * M * rad) + 0.0003 * Math.sin(3 * M * rad);
  const lambda = (M + C + 180 + 102.9372) % 360;
  const transit = 2451545 + jStar + 0.0053 * Math.sin(M * rad) - 0.0069 * Math.sin(2 * lambda * rad);
  const decl = Math.asin(Math.sin(lambda * rad) * Math.sin(23.44 * rad));
  const cosW = (Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(decl)) / (Math.cos(lat * rad) * Math.cos(decl));
  const w = Math.acos(Math.max(-1, Math.min(1, cosW))) / rad;
  const toMs = (j: number) => (j - 2440587.5) * 86400000;
  return { sunrise: toMs(transit - w / 360), sunset: toMs(transit + w / 360) };
}
