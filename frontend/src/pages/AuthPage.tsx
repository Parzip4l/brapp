import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { bikeSvg } from '../lib/bikes';
import type { User } from '../lib/types';

type Mode = 'login' | 'register' | 'reset';

const CONVOY = [
  { type: 'touring', color: '#1F6FEB' },
  { type: 'naked', color: '#E0452B' },
  { type: 'matic', color: '#2E9E58' },
] as const;

export function AuthPage({ onSignedIn, invite }: { onSignedIn(u: User): void; invite?: string }) {
  // Dari QR undangan, kebanyakan orang belum punya akun: buka tab Daftar lebih dulu.
  const [mode, setMode] = useState<Mode>(location.hash.startsWith('#/reset') ? 'reset' : invite ? 'register' : 'login');
  const [invitation, setInvitation] = useState<{ name: string; problem: string | null } | null>(null);

  useEffect(() => {
    if (!invite) return;
    api
      .invite(invite)
      .then((r) =>
        setInvitation({
          name: r.name,
          problem: r.ended ? 'Tour ini sudah selesai.' : r.full ? 'Tour ini sudah penuh.' : null,
        }),
      )
      .catch((e) => setInvitation({ name: '', problem: e.message }));
  }, [invite]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (mode === 'reset' && password !== confirmPass) {
      setError('Konfirmasi password tidak cocok.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'reset') {
        const r = await api.resetPassword(email, password);
        if (location.hash.startsWith('#/reset')) location.hash = '/';
        onSignedIn(r.user);
        return;
      }
      const r = mode === 'login' ? await api.login(email, password) : await api.register(name, email, password);
      onSignedIn(r.user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <section className="auth-road" aria-hidden="true">
        <div className="road">
          <div className="road-line" />
          <div className="convoy">
            {CONVOY.map((b, i) => (
              <span key={i} className="convoy-bike" style={{ animationDelay: `${i * 140}ms` }}
                dangerouslySetInnerHTML={{ __html: bikeSvg(b.type, b.color, 40) }} />
            ))}
          </div>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-inner">
          <img className="auth-badge" src="/logo-badge.png" alt="Brendy App" width="480" height="552" />
          {invite && invitation && (
            <div className={`invite-banner ${invitation.problem ? 'is-problem' : ''}`} role="status">
              {invitation.problem ? (
                <span>{invitation.problem}</span>
              ) : (
                <>
                  <span>Kamu diundang ke</span>
                  <strong>{invitation.name}</strong>
                  <span>{mode === 'register' ? 'Buat akun dulu, setelah itu langsung bergabung.' : 'Masuk, setelah itu langsung bergabung.'}</span>
                </>
              )}
            </div>
          )}
          <h1 className="auth-title">
            {mode === 'login'
              ? 'Touring bareng, tetap terhubung.'
              : mode === 'register'
                ? 'Gabung ke rombongan.'
                : 'Reset password.'}
          </h1>
          <p className="auth-lead">
            {mode === 'reset'
              ? 'Masukkan email yang terdaftar beserta password barumu.'
              : 'Ngobrol lewat intercom, lihat posisi semua anggota di peta, dan ikuti rute yang sama sampai tujuan.'}
          </p>

          {(mode === 'login' || mode === 'register') && (
            <div className="segmented" role="tablist">
              <button role="tab" aria-selected={mode === 'login'} onClick={() => { setMode('login'); setError(null); }}>
                Masuk
              </button>
              <button role="tab" aria-selected={mode === 'register'} onClick={() => { setMode('register'); setError(null); }}>
                Daftar
              </button>
            </div>
          )}

          <form className="stack" onSubmit={submit}>
            {mode === 'register' && (
              <label className="field">
                <span>Nama panggilan</span>
                <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" maxLength={60} required />
              </label>
            )}
            <label className="field">
              <span>Email</span>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
            </label>
            <label className="field">
              <span>{mode === 'reset' ? 'Password baru' : 'Password'}</span>
              <span className="password-wrap">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  minLength={mode === 'login' ? undefined : 8}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  aria-pressed={showPassword}
                >
                  <EyeIcon open={!showPassword} />
                </button>
              </span>
              {(mode === 'register' || mode === 'reset') && <small>Minimal 8 karakter.</small>}
            </label>
            {mode === 'reset' && (
              <label className="field">
                <span>Ulangi password baru</span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPass}
                  onChange={(e) => setConfirmPass(e.target.value)}
                  autoComplete="new-password"
                  minLength={8}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                />
              </label>
            )}
            {mode === 'login' && (
              <div className="auth-aux">
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => { setMode('reset'); setPassword(''); setConfirmPass(''); setError(null); }}
                >
                  Lupa password?
                </button>
              </div>
            )}
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="btn btn-primary btn-block" disabled={busy}>
              {busy
                ? 'Memproses…'
                : mode === 'login'
                  ? 'Masuk'
                  : mode === 'register'
                    ? 'Buat akun'
                    : 'Simpan password baru'}
            </button>
            {mode === 'reset' && (
              <div className="auth-aux-row">
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => { setMode('login'); setPassword(''); setConfirmPass(''); setError(null); }}
                >
                  Kembali ke Masuk
                </button>
              </div>
            )}
          </form>
        </div>
      </section>
    </div>
  );
}

function EyeIcon({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
      {!open && <path d="M4 4l16 16" />}
    </svg>
  );
}
