import { useEffect, useState } from 'react';
import { navigate, useApp } from '../App';
import { api } from '../lib/api';
import type { AchievementItem, AchievementTier, RiderNotification } from '../lib/types';
import { BadgeIcon } from './BadgeIcon';
import { ShareAchievementCard } from './ShareAchievementCard';
import { ShareIcon } from './ShareStoryModal';

interface UnlockedPayload {
  code: string;
  name: string;
  rarity: string;
  tier: AchievementTier;
  color: string;
  symbol: string;
  xp: number;
}

/**
 * Modal selebrasi ringan saat rider membuka achievement baru atau naik level.
 * Tidak pernah ditampilkan ketika rider sedang aktif berkendara (suppress = true).
 */
export function AchievementUnlockModal({ suppress }: { suppress: boolean }) {
  const { user, toast } = useApp();
  const [notif, setNotif] = useState<RiderNotification | null>(null);
  const [shareAch, setShareAch] = useState<AchievementItem | null>(null);
  const [loadingShare, setLoadingShare] = useState(false);

  useEffect(() => {
    if (suppress || !user) return;
    let stop = false;
    api
      .notifications(1, 5)
      .then((r) => {
        if (stop) return;
        const first = r.notifications.find((n) => !n.read && (n.kind === 'achievement_unlocked' || n.kind === 'level_up' || n.kind === 'rank_up'));
        if (first) setNotif(first);
      })
      .catch(() => {});
    return () => {
      stop = true;
    };
  }, [suppress, user]);

  if (shareAch) {
    return <ShareAchievementCard achievement={shareAch} onClose={() => setShareAch(null)} />;
  }

  if (suppress || !notif) return null;

  const payload = notif.payload as {
    unlocked?: UnlockedPayload[];
    xp_gained?: number;
    level?: number;
    rank_name?: string;
    leveled_up?: boolean;
  } | null;
  const firstBadge = payload?.unlocked?.[0];

  function close(openLink?: string) {
    const id = notif!.id;
    setNotif(null);
    api.markNotificationsRead([id]).catch(() => {});
    if (openLink) navigate(openLink.replace(/^#/, ''));
  }

  async function openShareStory() {
    if (!firstBadge || loadingShare) return;
    setLoadingShare(true);
    try {
      const res = await api.achievementDetail(firstBadge.code);
      const id = notif!.id;
      setNotif(null);
      api.markNotificationsRead([id]).catch(() => {});
      setShareAch(res.achievement);
    } catch (e) {
      toast((e as Error).message || 'Gagal membuka kartu Story');
    } finally {
      setLoadingShare(false);
    }
  }

  return (
    <div className="dialog-overlay" role="dialog" aria-modal="true" aria-label="Pencapaian baru terbuka">
      <div className="unlock-modal">
        <span className="unlock-kicker">{firstBadge ? 'Achievement Terbuka' : 'Level Naik'}</span>
        {firstBadge && (
          <div className="unlock-badge-burst">
            <BadgeIcon symbol={firstBadge.symbol} tier={firstBadge.tier} color={firstBadge.color} size={96} />
          </div>
        )}
        <h2 className="unlock-title">{notif.title}</h2>
        {notif.body && <p className="muted">{notif.body}</p>}
        {payload?.level && (
          <span className="unlock-level-pill">
            Level {payload.level} · {payload.rank_name}
          </span>
        )}
        <div className="unlock-actions is-stacked">
          {firstBadge && (
            <button
              type="button"
              className="btn btn-primary btn-block share-trigger"
              disabled={loadingShare}
              onClick={openShareStory}
            >
              <ShareIcon size={17} />
              {loadingShare ? 'Menyiapkan Story…' : 'Bagikan Story (WA / IG)'}
            </button>
          )}
          <div className="unlock-actions">
            <button
              type="button"
              className={`btn ${firstBadge ? 'btn-secondary' : 'btn-primary'}`}
              onClick={() => close(firstBadge ? `/pencapaian/${firstBadge.code}` : '/pencapaian')}
            >
              Lihat detail
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => close()}>
              Lanjut
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
