import { useEffect, useState, type FormEvent } from 'react';
import { useApp } from '../App';
import { api } from '../lib/api';
import type { DestinationCheckin, SafetyChecklistState, Stop, TourId } from '../lib/types';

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

export function DestinationCheckinBox({ tourId, stops }: { tourId: TourId; stops: Stop[] }) {
  const { toast } = useApp();
  const [types, setTypes] = useState<Record<string, string>>({});
  const [list, setList] = useState<DestinationCheckin[]>([]);
  const [open, setOpen] = useState(false);
  const [stopId, setStopId] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState('mountain');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .checkins(tourId)
      .then((r) => {
        setTypes(r.types);
        setList(r.checkins);
      })
      .catch(() => {});
  }, [tourId]);

  function pickStop(val: string) {
    setStopId(val);
    const s = stops.find((x) => String(x.id) === val);
    if (s) setName(s.name);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!('geolocation' in navigator)) {
      setError('Browser ini tidak mendukung GPS.');
      return;
    }
    setBusy(true);
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15000 }),
      );
      const r = await api.createCheckin(tourId, {
        name: name.trim(),
        destination_type: type,
        my_lat: pos.coords.latitude,
        my_lng: pos.coords.longitude,
        ...(stopId ? { stop_id: Number(stopId) } : {}),
      });
      toast(`Check-in berhasil! +${r.xp_gained} XP`);
      setName('');
      setStopId('');
      setOpen(false);
      const updated = await api.checkins(tourId);
      setList(updated.checkins);
    } catch (err) {
      const msg = (err as { code?: number; message?: string }).code === 1
        ? 'Izin lokasi GPS ditolak.'
        : (err as Error).message || 'Gagal mengambil lokasi GPS.';
      setError(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="checkin-box">
      <div className="dues-head">
        <h2 className="section-title">Check-in destinasi</h2>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpen((v) => !v)}>
          {open ? 'Tutup' : '+ Check-in'}
        </button>
      </div>

      {open && (
        <form className="panel due-form" onSubmit={submit}>
          {stops.length > 0 && (
            <label className="field">
              <span>Pilih titik rute (opsional)</span>
              <select value={stopId} onChange={(e) => pickStop(e.target.value)}>
                <option value="">Lokasi saya saat ini</option>
                {stops.filter((s) => s.id).map((s) => (
                  <option key={s.id} value={String(s.id)}>{s.name}</option>
                ))}
              </select>
            </label>
          )}
          <label className="field">
            <span>Nama destinasi</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Mis. Puncak Pass / Pantai Pangandaran"
              maxLength={120}
              required
            />
          </label>
          <label className="field">
            <span>Jenis destinasi</span>
            <select value={type} onChange={(e) => setType(e.target.value)}>
              {Object.entries(types).map(([k, label]) => (
                <option key={k} value={k}>{label}</option>
              ))}
            </select>
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
            {busy ? 'Memvalidasi GPS…' : 'Check-in sekarang (+25 XP)'}
          </button>
        </form>
      )}

      {list.length > 0 && (
        <ul className="checkin-list">
          {list.map((c) => (
            <li key={c.destination_uid} className="checkin-row">
              <strong>{c.name}</strong>
              <span>{types[c.destination_type] ?? c.destination_type}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
