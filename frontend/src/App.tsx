import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api, ApiError } from './lib/api';
import type { User } from './lib/types';
import { AuthPage } from './pages/AuthPage';
import { HomePage } from './pages/HomePage';
import { ProfilePage } from './pages/ProfilePage';
import { RidePage } from './pages/RidePage';
import { RoutePage } from './pages/RoutePage';
import { HistoryPage } from './pages/HistoryPage';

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

  const toast = useCallback((message: string) => {
    setToastMsg(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(null), 2800);
  }, []);

  if (user === undefined) {
    return <div className="boot" aria-busy="true" />;
  }

  let page: JSX.Element;
  if (!user) {
    page = <AuthPage onSignedIn={setUser} />;
  } else {
    const ride = path.match(/^\/tour\/(\d+)$/);
    const route = path.match(/^\/tour\/(\d+)\/rute$/);
    const history = path.match(/^\/riwayat\/(\d+)$/);
    if (history) page = <HistoryPage key={history[1]} tourId={Number(history[1])} />;
    else if (route) page = <RoutePage key={route[1]} tourId={Number(route[1])} />;
    else if (ride) page = <RidePage key={ride[1]} tourId={Number(ride[1])} />;
    else if (path === '/profil') page = <ProfilePage />;
    else page = <HomePage />;
  }

  return (
    <Ctx.Provider value={{ user: user as User, setUser, toast }}>
      {page}
      <div className="toast-region" role="status" aria-live="polite">
        {toastMsg && <div className="toast">{toastMsg}</div>}
      </div>
    </Ctx.Provider>
  );
}
