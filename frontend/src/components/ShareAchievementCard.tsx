import { useMemo } from 'react';
import { useApp } from '../App';
import { buildAchievementShare } from '../lib/storyCard';
import type { AchievementItem } from '../lib/types';
import { ShareStoryModal } from './ShareStoryModal';

export function ShareAchievementCard({
  achievement,
  riderName,
  rankLabel,
  unlockedRatio,
  onClose,
}: {
  achievement: AchievementItem;
  riderName?: string;
  rankLabel?: string;
  unlockedRatio?: string;
  onClose(): void;
}) {
  const { user } = useApp();
  const payload = useMemo(
    () =>
      buildAchievementShare(
        achievement,
        riderName ? { ...user, name: riderName } : user,
        { rankLabel, unlockedRatio },
      ),
    [achievement, user, riderName, rankLabel, unlockedRatio],
  );

  return <ShareStoryModal payload={payload} onClose={onClose} />;
}
