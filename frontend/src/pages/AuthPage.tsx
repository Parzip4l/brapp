import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { bikeSvg } from '../lib/bikes';
import type { User } from '../lib/types';

type Mode = 'login' | 'register';

const CONVOY = [
  { type: 'touring', color: '#1F6FEB' },
  { type: 'naked', color: '#E0452B' },
  { type: 'matic', color: '#2E9E58' },
] as const;

export function AuthPage({ onSignedIn }: { onSignedIn(u: User): void }) {
  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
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
          <div className="brand">
            <img className="brand-logo" src="/logo.svg" alt="" width="36" height="36" />
            Brapp
          </div>
          <h1 className="auth-title">Ngobrol dan pantau rombongan selama touring.</h1>
          <p className="auth-lead">Intercom suara dan peta posisi untuk rombongan sampai 6 motor, langsung dari browser HP.</p>

          <div className="segmented" role="tablist">
            <button role="tab" aria-selected={mode === 'login'} onClick={() => { setMode('login'); setError(null); }}>
              Masuk
            </button>
            <button role="tab" aria-selected={mode === 'register'} onClick={() => { setMode('register'); setError(null); }}>
              Daftar
            </button>
          </div>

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
              <span>Password</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                minLength={mode === 'register' ? 8 : undefined}
                required
              />
              {mode === 'register' && <small>Minimal 8 karakter.</small>}
            </label>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="btn btn-primary btn-block" disabled={busy}>
              {busy ? 'Memproses…' : mode === 'login' ? 'Masuk' : 'Buat akun'}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
