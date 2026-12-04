import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { navigate, useApp } from '../App';
import { Bike, Plate } from '../components/Bike';
import { Header } from '../components/Header';
import { api } from '../lib/api';
import { BIKE_TYPES, TANK_COLORS } from '../lib/bikes';
import { formatClock, formatDuration, formatKm } from '../lib/routing';
import { setThemePref, sunTimes, useTheme, type ThemePref } from '../lib/theme';
import type { BikeType, ProfileStats } from '../lib/types';

function formatKmh(v: number): string {
  if (!v) return '0';
  return v.toFixed(1).replace('.', ',');
}

export function ProfilePage() {
  const { user, setUser, toast } = useApp();
  const [name, setName] = useState(user.name);
  const [bikeName, setBikeName] = useState(user.bike_name);
  const [plate, setPlate] = useState(user.plate);
  const [type, setType] = useState<BikeType>(user.bike_type);
  const [color, setColor] = useState(user.bike_color);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.myStats().then((r) => setStats(r.stats)).catch(() => {});
  }, []);

  const preview = { ...user, name, bike_type: type, bike_color: color };

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api.updateMe({ name, bike_name: bikeName, plate, bike_type: type, bike_color: color });
      setUser(r.user);
      toast('Profil disimpan');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function upload(file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      const r = await api.uploadIcon(file);
      setUser(r.user);
      toast('Ikon diunggah');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function clearIcon() {
    const r = await api.updateMe({ clear_icon: true });
    setUser(r.user);
    toast('Ikon dihapus, kembali ke gambar motor');
  }

  async function logout() {
    await api.logout().catch(() => {});
    setUser(null);
    navigate('/');
  }

  return (
    <div className="page">
      <Header />
      <main className="profile-shell">
        <div className="profile-topbar">
          <a className="back-link" href="#/">Beranda</a>
          <h1 className="page-title">Profil rider</h1>
        </div>

        <div className="profile-layout">
          <aside className="profile-sidebar">
            <section className="rider-showcase" aria-label="Kartu rider dan pratinjau di peta">
              <div className="garage garage-modern">
                <div className="garage-road" />
                <div className="garage-bike">
                  {user.icon_url ? (
                    <img className="garage-icon" src={user.icon_url} alt="Ikon motor kamu" />
                  ) : (
                    <Bike user={preview} size={84} glyphOnly />
                  )}
                </div>
                <div className="garage-caption">
                  <strong>{name || 'Tanpa nama'}</strong>
                  <span>{bikeName || BIKE_TYPES.find((b) => b.id === type)?.label}</span>
                  <Plate text={plate.toUpperCase()} />
                </div>
              </div>
            </section>

            <section className="stats-card" aria-labelledby="stats-heading">
              <div className="stats-card-head">
                <h2 id="stats-heading" className="stats-card-title">Statistik touring</h2>
                <a className="stats-history-link" href="#/riwayat">Riwayat ›</a>
              </div>

              {!stats ? (
                <div className="stats-skeleton" />
              ) : (
                <>
                  <dl className="stats-grid">
                    <div className="stat-box is-primary">
                      <dt>Total jarak</dt>
                      <dd>{stats.total_distance_m > 0 ? formatKm(stats.total_distance_m) : '0 km'}</dd>
                    </div>
                    <div className="stat-box">
                      <dt>Rata-rata kecepatan</dt>
                      <dd>{formatKmh(stats.avg_kmh)} <small>km/j</small></dd>
                    </div>
                    <div className="stat-box">
                      <dt>Tour selesai</dt>
                      <dd>{stats.tours_count} <small>tour</small></dd>
                    </div>
                    <div className="stat-box">
                      <dt>Waktu di jalan</dt>
                      <dd>{stats.total_moving_s > 0 ? formatDuration(stats.total_moving_s) : '–'}</dd>
                    </div>
                  </dl>

                  {(stats.max_kmh > 0 || stats.longest_m > 0) ? (
                    <div className="stats-records">
                      <div>
                        <span>Kecepatan puncak</span>
                        <strong>{formatKmh(stats.max_kmh)} km/j</strong>
                      </div>
                      <div>
                        <span>Tour terjauh</span>
                        <strong>{stats.longest_m > 0 ? formatKm(stats.longest_m) : '–'}</strong>
                      </div>
                    </div>
                  ) : (
                    <p className="stats-empty">Selesaikan tour dengan GPS aktif untuk mulai merekam jarak & kecepatanmu.</p>
                  )}
                </>
              )}
            </section>
          </aside>

          <form className="profile-sections" onSubmit={save}>
            <section className="profile-card">
              <header className="profile-card-head">
                <h2>Identitas & motor</h2>
                <p>Ditampilkan ke anggota rombongan di peta dan daftar rider.</p>
              </header>
              <div className="row-2">
                <label className="field">
                  <span>Nama panggilan</span>
                  <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
                </label>
                <label className="field">
                  <span>Plat nomor</span>
                  <input
                    value={plate}
                    onChange={(e) => setPlate(e.target.value.toUpperCase().slice(0, 10))}
                    placeholder="B 3141 XY"
                    autoCapitalize="characters"
                  />
                </label>
              </div>
              <label className="field">
                <span>Motor</span>
                <input value={bikeName} onChange={(e) => setBikeName(e.target.value)} placeholder="Honda PCX 160" maxLength={60} />
              </label>
            </section>

            <section className="profile-card">
              <header className="profile-card-head">
                <h2>Ikon di peta</h2>
                <p>Pilih bentuk dan warna motormu, atau unggah foto motor sendiri.</p>
              </header>

              <fieldset className="field">
                <legend>Jenis motor</legend>
                <div className="type-grid">
                  {BIKE_TYPES.map((b) => (
                    <label key={b.id} className="type-tile">
                      <input type="radio" name="bike_type" value={b.id} checked={type === b.id} onChange={() => setType(b.id)} />
                      <Bike user={{ ...preview, bike_type: b.id }} size={22} glyphOnly />
                      <span>{b.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <fieldset className="field">
                <legend>Warna tangki</legend>
                <div className="swatches">
                  {TANK_COLORS.map((c) => (
                    <label key={c} className="swatch" style={{ '--swatch': c } as CSSProperties}>
                      <input type="radio" name="bike_color" value={c} checked={color.toUpperCase() === c} onChange={() => setColor(c)} />
                      <span className="sr-only">{c}</span>
                    </label>
                  ))}
                  <label className="swatch swatch-custom" title="Warna lain">
                    <input type="color" value={color} onChange={(e) => setColor(e.target.value.toUpperCase())} />
                    <span className="sr-only">Pilih warna lain</span>
                  </label>
                </div>
              </fieldset>

              <div className="field">
                <span className="field-label">Ikon sendiri (opsional)</span>
                <div className="upload-row">
                  {user.icon_url ? (
                    <>
                      <Bike user={user} size={44} />
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => fileRef.current?.click()}>Ganti gambar</button>
                      <button type="button" className="btn btn-quiet btn-sm" onClick={clearIcon}>Hapus</button>
                    </>
                  ) : (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => fileRef.current?.click()}>Unggah gambar</button>
                  )}
                  <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => upload(e.target.files?.[0])} />
                </div>
                <small>Gunakan foto motor tampak atas menghadap ke atas. Latar polos otomatis dibuang. Maksimal 2 MB.</small>
              </div>
            </section>

            <section className="profile-card">
              <header className="profile-card-head">
                <h2>Tampilan aplikasi</h2>
                <p>Atur tema siang atau malam supaya tetap nyaman di jalan.</p>
              </header>
              <ThemeSetting />
            </section>

            {error && <p className="form-error" role="alert">{error}</p>}

            <div className="profile-actions">
              <button className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan perubahan'}</button>
              <button type="button" className="btn btn-quiet profile-logout" onClick={logout}>Keluar dari akun</button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}

const THEME_OPTIONS: { id: ThemePref; label: string }[] = [
  { id: 'auto', label: 'Otomatis' },
  { id: 'light', label: 'Siang' },
  { id: 'dark', label: 'Malam' },
];

function ThemeSetting() {
  const { pref, theme } = useTheme();
  const sun = sunTimes(new Date(), -6.2, 106.8);
  const hint =
    pref === 'auto'
      ? `Terang dari ${formatClock(sun.sunrise / 1000)} sampai ${formatClock(sun.sunset / 1000)}, gelap setelah matahari terbenam. Saat ride, jamnya mengikuti lokasimu. Sekarang: ${theme === 'dark' ? 'malam' : 'siang'}.`
      : pref === 'light'
        ? 'Kontras tinggi supaya tetap terbaca di bawah terik matahari.'
        : 'Latar gelap dan warna redup supaya mata tidak silau saat berkendara malam.';
  return (
    <div className="field">
      <div className="theme-choice" role="radiogroup" aria-label="Tema tampilan">
        {THEME_OPTIONS.map((o) => (
          <label key={o.id} className="theme-option">
            <input type="radio" name="theme" value={o.id} checked={pref === o.id} onChange={() => setThemePref(o.id)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
      <small>{hint}</small>
    </div>
  );
}
