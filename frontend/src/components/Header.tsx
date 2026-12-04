import { useEffect, useState } from 'react';
import { useApp } from '../App';
import { Bike } from './Bike';

function useCurrentTab(): 'home' | 'history' | 'profile' {
  const read = (): 'home' | 'history' | 'profile' => {
    const h = location.hash.replace(/^#/, '') || '/';
    if (h.startsWith('/riwayat')) return 'history';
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
        <nav className="desktop-nav" aria-label="Navigasi utama">
          <a className={`nav-pill ${tab === 'home' ? 'is-active' : ''}`} href="#/">Beranda</a>
          <a className={`nav-pill ${tab === 'history' ? 'is-active' : ''}`} href="#/riwayat">Riwayat</a>
          <a className={`me-chip ${tab === 'profile' ? 'is-active' : ''}`} href="#/profil" aria-label="Buka profil">
            <span className="me-chip-bike">
              <Bike user={user} size={16} />
            </span>
            <span className="me-chip-name">{user.name}</span>
          </a>
        </nav>
      </header>

      <nav className="bottom-nav" aria-label="Navigasi utama">
        <a className={`bottom-nav-item ${tab === 'home' ? 'is-active' : ''}`} href="#/" aria-current={tab === 'home' ? 'page' : undefined}>
          <HomeIcon active={tab === 'home'} />
          <span>Beranda</span>
        </a>
        <a className={`bottom-nav-item ${tab === 'history' ? 'is-active' : ''}`} href="#/riwayat" aria-current={tab === 'history' ? 'page' : undefined}>
          <HistoryIcon active={tab === 'history'} />
          <span>Riwayat</span>
        </a>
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
