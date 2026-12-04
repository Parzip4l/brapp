import { navigate, useApp } from '../App';
import { Bike } from './Bike';

export function Header() {
  const { user } = useApp();
  return (
    <header className="header">
      <a className="brand" href="#/">
        <img className="brand-logo" src="/icon-192.png" alt="" width="36" height="36" />
        Brendy App
      </a>
      <div className="header-right">
        <a className="header-nav-link" href="#/riwayat">Riwayat</a>
        <button className="me-chip" onClick={() => navigate('/profil')} aria-label="Buka profil">
          <span className="me-chip-bike">
            <Bike user={user} size={16} />
          </span>
          <span className="me-chip-name">{user.name}</span>
        </button>
      </div>
    </header>
  );
}
