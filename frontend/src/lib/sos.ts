import { audioContext } from './audio';
import type { SosReason } from './types';

export const SOS_REASONS: { id: SosReason; label: string }[] = [
  { id: 'flat', label: 'Ban bocor' },
  { id: 'breakdown', label: 'Motor mogok' },
  { id: 'fuel', label: 'Bensin habis' },
  { id: 'crash', label: 'Jatuh / kecelakaan' },
  { id: 'lost', label: 'Terpisah / nyasar' },
  { id: 'other', label: 'Lainnya' },
];

export function reasonLabel(r: SosReason): string {
  return SOS_REASONS.find((x) => x.id === r)?.label ?? 'Butuh bantuan';
}

/** Bunyi peringatan dua nada (±2 detik) + getar, supaya terdengar walau HP di holder. */
export function playAlarm() {
  try {
    const ac = audioContext();
    const t0 = ac.currentTime + 0.05;
    const gain = ac.createGain();
    gain.gain.value = 0.0001;
    gain.connect(ac.destination);
    const osc = ac.createOscillator();
    osc.type = 'square';
    osc.connect(gain);
    for (let i = 0; i < 8; i++) {
      const t = t0 + i * 0.25;
      osc.frequency.setValueAtTime(i % 2 ? 720 : 980, t);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.setValueAtTime(0.0001, t + 0.2);
    }
    osc.start(t0);
    osc.stop(t0 + 2.05);
  } catch {
    /* audio belum diizinkan */
  }
  navigator.vibrate?.([400, 150, 400, 150, 800]);
}

export function mapsLink(lat: number, lng: number): string {
  return `https://maps.google.com/?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

/** Link SMS berisi lokasi: tetap bisa terkirim walau internet mati, selama ada sinyal telepon. */
export function smsLink(
  name: string,
  reason: SosReason,
  lat: number | null,
  lng: number | null,
  phone?: string,
): string {
  const where = lat != null && lng != null ? ` Lokasi: ${mapsLink(lat, lng)}` : '';
  const body = `SOS dari ${name} (rombongan Brendy App): ${reasonLabel(reason)}. Mohon bantuan.${where}`;
  const iOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const cleanPhone = (phone ?? '').replace(/[^0-9+]/g, '');
  const sep = iOS ? (cleanPhone ? '&' : '&') : '?';
  return `sms:${cleanPhone}${sep}body=${encodeURIComponent(body)}`;
}
