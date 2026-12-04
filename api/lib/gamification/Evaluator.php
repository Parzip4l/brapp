<?php
declare(strict_types=1);

/**
 * Evaluasi rule achievement secara terarah (hanya untuk metric yang berubah).
 * Tidak pernah menghapus pencapaian historis yang sudah pernah terbuka.
 */
final class AchievementEvaluator
{
    /**
     * @param array<string, int> $metrics Map metric_name => current_value
     * @return array<int, array> Daftar achievement yang BARU terbuka pada evaluasi ini
     */
    public static function evaluateMetrics(
        int $userId,
        array $metrics,
        string $sourceEventId,
        ?string $tourPublicId = null,
        ?int $unlockedAt = null
    ): array {
        if (!$metrics) {
            return [];
        }

        $now = $unlockedAt ?? time();
        $unlockedRows = q('SELECT achievement_code FROM rider_achievements WHERE user_id = ?', [$userId])->fetchAll(PDO::FETCH_COLUMN);
        $alreadyUnlocked = array_flip($unlockedRows ?: []);

        $newlyUnlocked = [];
        foreach (AchievementCatalog::all() as $code => $ach) {
            if ($ach['status'] !== 'active') {
                continue;
            }
            $metric = $ach['metric'];
            if (!array_key_exists($metric, $metrics)) {
                continue;
            }

            $val = max(0, (int)$metrics[$metric]);
            self::upsertProgress($userId, $code, $val, (int)$ach['target'], $now);

            if ($val >= (int)$ach['target'] && !isset($alreadyUnlocked[$code])) {
                q(
                    'INSERT INTO rider_achievements (user_id, achievement_code, rule_version, unlocked_at, source_event_id, source_tour_public_id, xp_awarded)
                     VALUES (?, ?, ?, ?, ?, ?, ?)',
                    [$userId, $code, $ach['rule_version'], $now, $sourceEventId, $tourPublicId, (int)$ach['xp']]
                );
                XpService::grant(
                    $userId,
                    "ach:{$userId}:{$code}",
                    'AchievementUnlocked',
                    $code,
                    (int)$ach['xp'],
                    "Badge {$ach['name']} ({$ach['rarity']})"
                );
                $alreadyUnlocked[$code] = true;
                $newlyUnlocked[] = $ach;
            }
        }

        return $newlyUnlocked;
    }

    private static function upsertProgress(int $userId, string $code, int $current, int $target, int $now): void
    {
        $exists = q(
            'SELECT current_value FROM rider_achievement_progress WHERE user_id = ? AND achievement_code = ?',
            [$userId, $code]
        )->fetchColumn();

        if ($exists === false) {
            q(
                'INSERT INTO rider_achievement_progress (user_id, achievement_code, current_value, target_value, updated_at)
                 VALUES (?, ?, ?, ?, ?)',
                [$userId, $code, $current, $target, $now]
            );
        } else {
            // Simpan nilai tertinggi agar progress tidak pernah mundur untuk metric kumulatif.
            $best = max((int)$exists, $current);
            q(
                'UPDATE rider_achievement_progress SET current_value = ?, target_value = ?, updated_at = ?
                 WHERE user_id = ? AND achievement_code = ?',
                [$best, $target, $now, $userId, $code]
            );
        }
    }
}
