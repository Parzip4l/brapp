// "Tambahkan ke layar utama" (PWA).
// - Android/desktop Chrome & Edge: tangkap event `beforeinstallprompt`, lalu tampilkan dialog pasang lewat tombol kita.
// - iPhone/iPad (Safari): tidak ada dialog otomatis, jadi tampilkan petunjuk Bagikan → Tambah ke Layar Utama.
import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

export function isStandalone(): boolean {
  return (
    matchMedia('(display-mode: standalone)').matches ||
    matchMedia('(display-mode: fullscreen)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function isIos(): boolean {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

/** Dipanggil sekali di main.tsx, sebelum React render, supaya event tidak terlewat. */
export function initInstall() {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    emit();
  });
  addEventListener('appinstalled', () => {
    deferred = null;
    emit();
  });
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }
}

export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  const ev = deferred;
  deferred = null;
  await ev.prompt();
  const { outcome } = await ev.userChoice;
  emit();
  return outcome === 'accepted';
}

const DISMISS_KEY = 'brendy.install.dismissed';
const DISMISS_DAYS = 14;

export function dismissInstall() {
  localStorage.setItem(DISMISS_KEY, String(Date.now()));
  emit();
}

function recentlyDismissed(): boolean {
  const t = Number(localStorage.getItem(DISMISS_KEY) || 0);
  return Date.now() - t < DISMISS_DAYS * 86400_000;
}

/** 'prompt' = bisa pasang dengan satu tombol, 'ios' = tampilkan petunjuk, null = sembunyikan. */
export function useInstall(): 'prompt' | 'ios' | null {
  const calc = (): 'prompt' | 'ios' | null => {
    if (isStandalone() || recentlyDismissed()) return null;
    if (deferred) return 'prompt';
    if (isIos()) return 'ios';
    return null;
  };
  const [mode, setMode] = useState(calc);
  useEffect(() => {
    const fn = () => setMode(calc());
    listeners.add(fn);
    fn();
    return () => {
      listeners.delete(fn);
    };
  }, []);
  return mode;
}
