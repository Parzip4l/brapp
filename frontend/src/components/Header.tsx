import { useEffect, useState } from 'react';
import { useApp } from '../App';
import { setThemePref, useTheme } from '../lib/theme';
import { Bike } from './Bike';
import { NotificationBell } from './NotificationBell';

function useCurrentTab(): 'home' | 'history' | 'achievements' | 'monitor' | 'profile' {
  const read = (): 'home' | 'history' | 'achievements' | 'monitor' | 'profile' => {
    const h = location.hash.replace(/^#/, '') || '/';
    if (h.startsWith('/riwayat')) return 'history';
    if (h.startsWith('/pencapaian')) return 'achievements';
    if (h.startsWith('/monitor')) return 'monitor';
    if (h.startsWith('/profil')) return 'profile';
    return 'home';
  };
  const [tab, setTab] = useState(read);
  useEffect(() => {
    const on = () => setTab(read());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return tab;
}

export function Header() {
  const { user } = useApp();
  const tab = useCurrentTab();
  return (
    <>
      <header className="header">
        <a className="brand" href="#/">
          <img className="brand-logo" src="/icon-192.png" alt="" width="36" height="36" />
          Brendy App
        </a>
        <div className="header-actions">
          <nav className="desktop-nav" aria-label="Navigasi utama">
            <a className={`nav-pill ${tab === 'home' ? 'is-active' : ''}`} href="#/">Beranda</a>
            <a className={`nav-pill ${tab === 'history' ? 'is-active' : ''}`} href="#/riwayat">Riwayat</a>
            <a className={`nav-pill ${tab === 'achievements' ? 'is-active' : ''}`} href="#/pencapaian">Pencapaian</a>
            {user.can_monitor && (
              <a className={`nav-pill ${tab === 'monitor' ? 'is-active' : ''}`} href="#/monitor">Monitor</a>
            )}
            <a className={`me-chip ${tab === 'profile' ? 'is-active' : ''}`} href="#/profil" aria-label="Buka profil">
              <span className="me-chip-bike">
                <Bike user={user} size={16} />
              </span>
              <span className="me-chip-name">{user.name}</span>
            </a>
          </nav>
          <NotificationBell />
          <ThemeToggle />
        </div>
      </header>

      <nav className={`bottom-nav ${user.can_monitor ? 'has-five' : ''}`} aria-label="Navigasi utama">
        <a className={`bottom-nav-item ${tab === 'home' ? 'is-active' : ''}`} href="#/" aria-current={tab === 'home' ? 'page' : undefined}>
          <HomeIcon active={tab === 'home'} />
          <span>Beranda</span>
        </a>
        <a className={`bottom-nav-item ${tab === 'history' ? 'is-active' : ''}`} href="#/riwayat" aria-current={tab === 'history' ? 'page' : undefined}>
          <HistoryIcon active={tab === 'history'} />
          <span>Riwayat</span>
        </a>
        <a className={`bottom-nav-item ${tab === 'achievements' ? 'is-active' : ''}`} href="#/pencapaian" aria-current={tab === 'achievements' ? 'page' : undefined}>
          <TrophyNavIcon active={tab === 'achievements'} />
          <span>Badge</span>
        </a>
        {user.can_monitor && (
          <a className={`bottom-nav-item ${tab === 'monitor' ? 'is-active' : ''}`} href="#/monitor" aria-current={tab === 'monitor' ? 'page' : undefined}>
            <MonitorNavIcon active={tab === 'monitor'} />
            <span>Monitor</span>
          </a>
        )}
        <a className={`bottom-nav-item ${tab === 'profile' ? 'is-active' : ''}`} href="#/profil" aria-current={tab === 'profile' ? 'page' : undefined}>
          <ProfileIcon active={tab === 'profile'} />
          <span>Profil</span>
        </a>
      </nav>
    </>
  );
}

function HomeIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill={active ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6h-5v6H4a1 1 0 0 1-1-1z" />
    </svg>
  );
}

function HistoryIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={active ? '2.4' : '2'} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.5 2" />
    </svg>
  );
}

function ProfileIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill={active ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20a8 8 0 0 1 16 0" />
    </svg>
  );
}

function TrophyNavIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill={active ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z" />
      <path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3" fill="none" />
    </svg>
  );
}

function MonitorNavIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={active ? '2.4' : '2'} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="4" fill={active ? 'currentColor' : 'none'} />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
    </svg>
  );
}

function ThemeToggle() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? 'Ganti ke mode siang' : 'Ganti ke mode malam'}
      title={isDark ? 'Mode malam (klik untuk siang)' : 'Mode siang (klik untuk malam)'}
      className={`theme-toggle ${isDark ? 'is-dark' : ''}`}
      onClick={() => setThemePref(isDark ? 'light' : 'dark')}
    >
      <span className="theme-toggle-thumb" aria-hidden="true" />
      <span className="theme-toggle-icon is-sun" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      </span>
      <span className="theme-toggle-icon is-moon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      </span>
    </button>
  );
}
