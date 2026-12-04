import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { navigate, useApp } from '../App';
import { Bike, Plate } from '../components/Bike';
import { BadgeIcon } from '../components/BadgeIcon';
import { Header } from '../components/Header';
import { api } from '../lib/api';
import { BIKE_TYPES, TANK_COLORS } from '../lib/bikes';
import { formatClock, formatDuration, formatKm } from '../lib/routing';
import { setThemePref, sunTimes, useTheme, type ThemePref } from '../lib/theme';
import type { AchievementSummary, BikeType, ProfileStats } from '../lib/types';

export type ProfileSection = 'edit' | 'icon' | 'theme';

function formatKmh(v: number): string {
  if (!v) return '0';
  return v.toFixed(1).replace('.', ',');
}

const THEME_LABELS: Record<ThemePref, string> = {
  auto: 'Otomatis',
  light: 'Siang',
  dark: 'Malam',
};

export function ProfilePage({ section }: { section?: ProfileSection }) {
  if (section === 'edit') return <EditIdentityPage />;
  if (section === 'icon') return <EditBikeIconPage />;
  if (section === 'theme') return <ThemePage />;
  return <ProfileOverview />;
}

function ProfileOverview() {
  const { user, setUser } = useApp();
  const { pref } = useTheme();
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [ach, setAch] = useState<AchievementSummary | null>(null);

  useEffect(() => {
    api.myStats().then((r) => setStats(r.stats)).catch(() => {});
    api.achievementsSummary().then(setAch).catch(() => {});
  }, []);

  async function logout() {
    await api.logout().catch(() => {});
    setUser(null);
    navigate('/');
  }

  const bikeLabel = BIKE_TYPES.find((b) => b.id === user.bike_type)?.label ?? user.bike_type;

  return (
    <div className="page">
      <Header />
      <main className="profile-hub">
        <section className="rider-showcase" aria-label="Kartu rider">
          <div className="garage garage-modern">
            <div className="garage-road" />
            <div className="garage-bike">
              {user.icon_url ? (
                <img className="garage-icon" src={user.icon_url} alt="Ikon motor kamu" />
              ) : (
                <Bike user={user} size={84} glyphOnly />
              )}
            </div>
            <div className="garage-caption">
              <strong>{user.name || 'Tanpa nama'}</strong>
              <span>{user.bike_name || bikeLabel}</span>
              <Plate text={user.plate.toUpperCase()} />
            </div>
          </div>
        </section>

        {ach && (
          <a className="rank-strip" href="#/pencapaian">
            <div className="rank-strip-top">
              <div>
                <span className="rank-strip-label">Level {ach.level.level}</span>
                <strong>{ach.level.rank_name}</strong>
              </div>
              <span className="rank-strip-xp">{ach.level.total_xp.toLocaleString('id-ID')} XP</span>
            </div>
            <div className="ach-bar is-thin">
              <span style={{ width: `${ach.level.progress_pct}%` }} />
            </div>
            {ach.featured_badges.length > 0 && (
              <div className="rank-strip-badges">
                {ach.featured_badges.map((b) => (
                  <span key={b.code} className="rank-mini-badge" title={b.name}>
                    <BadgeIcon symbol={b.symbol} tier={b.tier} color={b.color} size={28} />
                    <span>{b.name}</span>
                  </span>
                ))}
              </div>
            )}
          </a>
        )}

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

              {stats.max_kmh > 0 || stats.longest_m > 0 ? (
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

        <nav className="profile-menu" aria-label="Pengaturan profil">
          <a className="menu-row" href="#/pencapaian">
            <span className="menu-row-icon"><TrophyIcon /></span>
            <span className="menu-row-main">
              <strong>Pencapaian & badge</strong>
              <span>{ach ? `${ach.unlocked_count} / ${ach.total_count} badge terbuka · ${ach.level.rank_name}` : 'Lihat level, XP, dan koleksi badge'}</span>
            </span>
            <span className="menu-row-chev" aria-hidden="true">›</span>
          </a>

          <a className="menu-row" href="#/paspor">
            <span className="menu-row-icon"><PassportIcon /></span>
            <span className="menu-row-main">
              <strong>Paspor touring digital</strong>
              <span>Stempel wilayah, % eksplorasi Indonesia & peta</span>
            </span>
            <span className="menu-row-chev" aria-hidden="true">›</span>
          </a>

          <a className="menu-row" href="#/profil/edit">
            <span className="menu-row-icon"><UserIcon /></span>
            <span className="menu-row-main">
              <strong>Edit profil & motor</strong>
              <span>{[user.bike_name || 'Motor belum diisi', user.plate || null].filter(Boolean).join(' · ')}</span>
            </span>
            <span className="menu-row-chev" aria-hidden="true">›</span>
          </a>

          <a className="menu-row" href="#/profil/ikon">
            <span className="menu-row-icon"><BikeIcon /></span>
            <span className="menu-row-main">
              <strong>Ikon & tampilan di peta</strong>
              <span>{user.icon_url ? 'Foto ikon sendiri' : `Tipe ${bikeLabel}`}</span>
            </span>
            <span className="menu-row-chev" aria-hidden="true">›</span>
          </a>

          <a className="menu-row" href="#/profil/tampilan">
            <span className="menu-row-icon"><SunMoonIcon /></span>
            <span className="menu-row-main">
              <strong>Tema tampilan</strong>
              <span>{THEME_LABELS[pref]}</span>
            </span>
            <span className="menu-row-chev" aria-hidden="true">›</span>
          </a>

          <a className="menu-row" href="#/riwayat">
            <span className="menu-row-icon"><ClockIcon /></span>
            <span className="menu-row-main">
              <strong>Riwayat touring</strong>
              <span>{stats ? `${stats.tours_count} touring selesai` : 'Lihat semua touring'}</span>
            </span>
            <span className="menu-row-chev" aria-hidden="true">›</span>
          </a>
        </nav>

        <button type="button" className="btn btn-secondary btn-block profile-logout-btn" onClick={logout}>
          Keluar dari akun
        </button>
      </main>
    </div>
  );
}

function EditIdentityPage() {
  const { user, setUser, toast } = useApp();
  const [name, setName] = useState(user.name);
  const [bikeName, setBikeName] = useState(user.bike_name);
  const [plate, setPlate] = useState(user.plate);
  const [emergencyPhone, setEmergencyPhone] = useState(user.emergency_phone ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api.updateMe({ name, bike_name: bikeName, plate, emergency_phone: emergencyPhone });
      setUser(r.user);
      toast('Profil disimpan');
      navigate('/profil');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <Header />
      <main className="profile-sub">
        <a className="back-link" href="#/profil">Profil</a>
        <h1 className="page-title">Edit profil & motor</h1>
        <form className="profile-card" onSubmit={save}>
          <label className="field">
            <span>Nama panggilan</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
          </label>
          <label className="field">
            <span>Motor</span>
            <input value={bikeName} onChange={(e) => setBikeName(e.target.value)} placeholder="Honda PCX 160" maxLength={60} />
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
          <label className="field">
            <span>Nomor HP kontak darurat (opsional)</span>
            <input
              type="tel"
              value={emergencyPhone}
              onChange={(e) => setEmergencyPhone(e.target.value.replace(/[^0-9+]/g, '').slice(0, 24))}
              placeholder="0812xxxxxxxx"
              inputMode="tel"
            />
            <small>Dipakai otomatis sebagai tujuan SMS SOS saat internet mati. Bersifat pribadi, tidak terlihat rider lain.</small>
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="btn btn-primary btn-block" disabled={busy}>
            {busy ? 'Menyimpan…' : 'Simpan perubahan'}
          </button>
        </form>
      </main>
    </div>
  );
}

function EditBikeIconPage() {
  const { user, setUser, toast } = useApp();
  const [type, setType] = useState<BikeType>(user.bike_type);
  const [color, setColor] = useState(user.bike_color);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const preview = { ...user, bike_type: type, bike_color: color };

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api.updateMe({ bike_type: type, bike_color: color });
      setUser(r.user);
      toast('Ikon motor disimpan');
      navigate('/profil');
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

  return (
    <div className="page">
      <Header />
      <main className="profile-sub">
        <a className="back-link" href="#/profil">Profil</a>
        <h1 className="page-title">Ikon di peta</h1>

        <div className="garage garage-compact">
          <div className="garage-road" />
          <div className="garage-bike">
            {user.icon_url ? (
              <img className="garage-icon" src={user.icon_url} alt="Ikon motor kamu" />
            ) : (
              <Bike user={preview} size={76} glyphOnly />
            )}
          </div>
        </div>

        <form className="profile-card" onSubmit={save}>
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
            <small>Foto motor tampak atas menghadap ke atas. Latar polos otomatis dibuang. Maksimal 2 MB.</small>
          </div>

          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="btn btn-primary btn-block" disabled={busy}>
            {busy ? 'Menyimpan…' : 'Simpan ikon'}
          </button>
        </form>
      </main>
    </div>
  );
}

const THEME_OPTIONS: { id: ThemePref; label: string; desc: string }[] = [
  { id: 'auto', label: 'Otomatis', desc: 'Mengikuti jam matahari terbit & terbenam' },
  { id: 'light', label: 'Siang', desc: 'Kontras tinggi untuk terik matahari' },
  { id: 'dark', label: 'Malam', desc: 'Latar gelap supaya tidak menyilaukan' },
];

function ThemePage() {
  const { pref, theme } = useTheme();
  const sun = sunTimes(new Date(), -6.2, 106.8);

  return (
    <div className="page">
      <Header />
      <main className="profile-sub">
        <a className="back-link" href="#/profil">Profil</a>
        <h1 className="page-title">Tema tampilan</h1>

        <div className="profile-card">
          <div className="theme-list" role="radiogroup" aria-label="Pilih tema tampilan">
            {THEME_OPTIONS.map((o) => (
              <label key={o.id} className={`theme-list-item ${pref === o.id ? 'is-active' : ''}`}>
                <input
                  type="radio"
                  name="theme"
                  value={o.id}
                  checked={pref === o.id}
                  onChange={() => setThemePref(o.id)}
                />
                <span>
                  <strong>{o.label}</strong>
                  <span>{o.desc}</span>
                </span>
              </label>
            ))}
          </div>
          {pref === 'auto' && (
            <p className="hint">
              Terang dari {formatClock(sun.sunrise / 1000)} sampai {formatClock(sun.sunset / 1000)}, gelap setelah matahari terbenam. Saat ride mengikuti lokasimu. Sekarang: <strong>{theme === 'dark' ? 'malam' : 'siang'}</strong>.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}

function UserIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="4" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </svg>
  );
}

function BikeIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="6" cy="17" r="3" />
      <circle cx="18" cy="17" r="3" />
      <path d="M6 17 10 9h4l4 8M10 9l-2-3h3" />
    </svg>
  );
}

function SunMoonIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.5 2" />
    </svg>
  );
}

function TrophyIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z" />
      <path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3" />
    </svg>
  );
}

function PassportIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <circle cx="12" cy="10" r="3" />
      <path d="M8 16h8" />
    </svg>
  );
}
