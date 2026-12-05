import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api, ApiError } from './lib/api';
import { isNativeApp, nativeSyncAuth } from './lib/nativeBridge';
import type { User } from './lib/types';
import { AuthPage } from './pages/AuthPage';
import { HomePage } from './pages/HomePage';
import { ProfilePage } from './pages/ProfilePage';
import { RidePage } from './pages/RidePage';
import { RoutePage } from './pages/RoutePage';
import { HistoryPage } from './pages/HistoryPage';
import { HistoryListPage } from './pages/HistoryListPage';
import { AchievementsPage } from './pages/AchievementsPage';
import { PassportPage } from './pages/PassportPage';
import { MonitorPage } from './pages/MonitorPage';
import { AchievementUnlockModal } from './components/AchievementUnlockModal';
import { JoinPage } from './pages/JoinPage';

// ---------- sesi & notifikasi ----------

interface AppCtx {
  user: User;
  setUser(u: User | null): void;
  toast(message: string): void;
}
const Ctx = createContext<AppCtx | null>(null);
export const useApp = () => useContext(Ctx)!;

export function navigate(path: string) {
  location.hash = path;
}

function useHashPath(): string {
  const read = () => location.hash.replace(/^#/, '') || '/';
  const [path, setPath] = useState(read);
  useEffect(() => {
    const on = () => setPath(read());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return path;
}

export function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimer = useRef<number>();
  const path = useHashPath();

  useEffect(() => {
    api
      .me()
      .then((r) => setUser(r.user))
      .catch((e) => setUser(e instanceof ApiError && e.status === 401 ? null : null));
  }, []);

  // Sinkronkan Bearer token ke aplikasi Flutter native agar Background GPS tetap aktif di lock screen.
  useEffect(() => {
    if (!isNativeApp() || user === undefined) return;
    if (!user) {
      sessionStorage.removeItem('brapp_native_token');
      void nativeSyncAuth(null);
      return;
    }
    const cached = sessionStorage.getItem('brapp_native_token');
    if (cached) {
      void nativeSyncAuth(cached, user.name);
      return;
    }
    api
      .issueToken('flutter-app')
      .then((r) => {
        sessionStorage.setItem('brapp_native_token', r.token);
        void nativeSyncAuth(r.token, user.name);
      })
      .catch(() => {});
  }, [user]);

  const toast = useCallback((message: string) => {
    setToastMsg(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(null), 2800);
  }, []);

  if (user === undefined) {
    return <div className="boot" aria-busy="true" />;
  }

  let page: JSX.Element;
  const join = path.match(/^\/gabung\/([A-Za-z0-9]{4,8})$/);
  if (!user) {
    // Dari QR/link undangan: login atau daftar dulu, lalu JoinPage otomatis menggabungkan.
    page = <AuthPage key={join?.[1] ?? 'auth'} onSignedIn={setUser} invite={join?.[1]} />;
  } else if (join) {
    page = <JoinPage code={join[1].toUpperCase()} />;
  } else {
    const ride = path.match(/^\/tour\/([a-z0-9]+)$/);
    const route = path.match(/^\/tour\/([a-z0-9]+)\/rute$/);
    const history = path.match(/^\/riwayat\/([a-z0-9]+)$/);
    const achCat = path.match(/^\/pencapaian\/kategori\/([a-z_]+)$/);
    const achDet = path.match(/^\/pencapaian\/([a-z0-9._-]+)$/);
    const monitorTour = path.match(/^\/monitor\/([a-z0-9]+)$/);
    if (history) page = <HistoryPage key={history[1]} tourId={history[1]} />;
    else if (path === '/riwayat') page = <HistoryListPage />;
    else if (monitorTour) page = <MonitorPage key={`mon-${monitorTour[1]}`} tourId={monitorTour[1]} />;
    else if (path === '/monitor') page = <MonitorPage />;
    else if (achCat) page = <AchievementsPage key={`cat-${achCat[1]}`} categoryCode={achCat[1]} />;
    else if (achDet) page = <AchievementsPage key={`ach-${achDet[1]}`} achievementCode={achDet[1]} />;
    else if (path === '/pencapaian') page = <AchievementsPage />;
    else if (path === '/paspor') page = <PassportPage />;
    else if (route) page = <RoutePage key={route[1]} tourId={route[1]} />;
    else if (ride) page = <RidePage key={ride[1]} tourId={ride[1]} />;
    else if (path === '/profil/edit') page = <ProfilePage section="edit" />;
    else if (path === '/profil/ikon') page = <ProfilePage section="icon" />;
    else if (path === '/profil/tampilan') page = <ProfilePage section="theme" />;
    else if (path === '/profil') page = <ProfilePage />;
    else page = <HomePage />;
  }

  return (
    <Ctx.Provider value={{ user: user as User, setUser, toast }}>
      {page}
      {user && <AchievementUnlockModal suppress={path.startsWith('/tour/') || path.startsWith('/monitor/')} />}
      <div className="toast-region" role="status" aria-live="polite">
        {toastMsg && <div className="toast">{toastMsg}</div>}
      </div>
    </Ctx.Provider>
  );
}
