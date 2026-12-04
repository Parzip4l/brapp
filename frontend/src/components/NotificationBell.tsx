import { useEffect, useRef, useState } from 'react';
import { navigate } from '../App';
import { api } from '../lib/api';
import { formatDay } from '../lib/routing';
import type { RiderNotification } from '../lib/types';

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<RiderNotification[]>([]);
  const [loaded, setLoaded] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api
      .notifications(1, 15)
      .then((r) => {
        setUnread(r.unread_count);
        setItems(r.notifications);
        setLoaded(true);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    addEventListener('mousedown', onDoc);
    return () => removeEventListener('mousedown', onDoc);
  }, [open]);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next) {
      try {
        const r = await api.notifications(1, 15);
        setUnread(r.unread_count);
        setItems(r.notifications);
        setLoaded(true);
      } catch {
        /* abaikan */
      }
    }
  }

  async function markAll() {
    try {
      const r = await api.markNotificationsRead();
      setUnread(r.unread_count);
      setItems((cur) => cur.map((n) => ({ ...n, read: true })));
    } catch {
      /* abaikan */
    }
  }

  async function openItem(n: RiderNotification) {
    setOpen(false);
    if (!n.read) {
      api.markNotificationsRead([n.id]).then((r) => setUnread(r.unread_count)).catch(() => {});
      setItems((cur) => cur.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    }
    if (n.deep_link) {
      navigate(n.deep_link.replace(/^#/, ''));
    }
  }

  return (
    <div className="notif-wrap" ref={boxRef}>
      <button
        type="button"
        className="notif-btn"
        onClick={toggle}
        aria-label={unread > 0 ? `Notifikasi, ${unread} belum dibaca` : 'Notifikasi'}
        aria-expanded={open}
      >
        <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unread > 0 && <span className="notif-dot">{unread > 9 ? '9+' : unread}</span>}
      </button>

      {open && (
        <div className="notif-panel" role="dialog" aria-label="Notifikasi pencapaian">
          <header className="notif-head">
            <strong>Notifikasi</strong>
            {unread > 0 && (
              <button type="button" className="link-btn" onClick={markAll}>
                Tandai dibaca
              </button>
            )}
          </header>
          {!loaded ? (
            <p className="notif-empty">Memuat…</p>
          ) : items.length === 0 ? (
            <p className="notif-empty">Belum ada notifikasi pencapaian.</p>
          ) : (
            <ul className="notif-list">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    className={`notif-item ${n.read ? '' : 'is-unread'}`}
                    onClick={() => openItem(n)}
                  >
                    <strong>{n.title}</strong>
                    {n.body && <span>{n.body}</span>}
                    <small>{formatDay(n.created_at)}</small>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
