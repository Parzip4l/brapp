import { useEffect, useState } from 'react';
import { useApp } from '../App';
import { api } from '../lib/api';
import type { SafetyChecklistState, TourId } from '../lib/types';

export function SafetyChecklistBox({ tourId }: { tourId: TourId }) {
  const { toast } = useApp();
  const [state, setState] = useState<SafetyChecklistState | null>(null);
  const [checked, setChecked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .checklist(tourId)
      .then((r) => {
        setState(r);
        setChecked(r.checked);
      })
      .catch(() => {});
  }, [tourId]);

  if (!state) return null;
  const entries = Object.entries(state.items);
  const allDone = entries.length > 0 && checked.length === entries.length;

  function toggle(key: string) {
    setChecked((cur) => (cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key]));
  }

  async function submit() {
    setBusy(true);
    try {
      const r = await api.saveChecklist(tourId, checked);
      setState(r);
      setChecked(r.checked);
      toast('Safety checklist tersimpan (+20 XP saat tour selesai)');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="checklist-box" open={!state.completed_at}>
      <summary className="checklist-summary">
        <span>Pre-ride safety checklist</span>
        <span className={`checklist-pill ${state.completed_at ? 'is-done' : ''}`}>
          {state.completed_at ? 'Selesai ✓' : `${checked.length}/${entries.length}`}
        </span>
      </summary>
      <div className="safety-list">
        {entries.map(([key, label]) => (
          <label key={key} className="safety-item">
            <input
              type="checkbox"
              checked={checked.includes(key)}
              disabled={!!state.completed_at}
              onChange={() => toggle(key)}
            />
            <span>{label}</span>
          </label>
        ))}
        {!state.completed_at ? (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={!allDone || busy}
            onClick={submit}
          >
            {busy ? 'Menyimpan…' : allDone ? 'Simpan checklist keselamatan' : `Centang semua (${checked.length}/${entries.length})`}
          </button>
        ) : (
          <p className="hint">Checklist sudah tercatat untuk tour ini. Dihitung ke badge Responsible Rider saat tour selesai.</p>
        )}
      </div>
    </details>
  );
}

/** Info ringkas verifikasi kunjungan otomatis via GPS & larangan Fake GPS (tanpa check-in manual). */
export function GpsAutoNotice() {
  return (
    <p className="gps-auto-note">
      <strong>Kunjungan otomatis via GPS.</strong> Wilayah dan destinasi dicatat otomatis saat kamu benar-benar berkunjung (berhenti atau melambat ≥ 2 menit di lokasi). Penggunaan <strong>Fake GPS dilarang</strong> dan otomatis ditolak dari XP, badge, maupun paspor.
    </p>
  );
}
