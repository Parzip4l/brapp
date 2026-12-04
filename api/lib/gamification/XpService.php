<?php
declare(strict_types=1);

/**
 * Experience Point ledger & level/rank recalculation.
 * Semua transaksi XP bersifat idempoten berdasarkan idempotency_key.
 */
final class XpService
{
    /** Catat transaksi XP secara idempoten. Mengembalikan nominal XP yang benar-benar ditambahkan (0 jika duplikat). */
    public static function grant(
        int $userId,
        string $idempotencyKey,
        string $sourceEvent,
        string $referenceId,
        int $amount,
        string $note = ''
    ): int {
        if ($amount === 0) {
            return 0;
        }
        $exists = q('SELECT 1 FROM rider_xp_transactions WHERE idempotency_key = ?', [$idempotencyKey])->fetchColumn();
        if ($exists !== false) {
            return 0;
        }
        q(
            'INSERT INTO rider_xp_transactions (user_id, idempotency_key, source_event, reference_id, amount, note, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)',
            [$userId, $idempotencyKey, $sourceEvent, $referenceId, $amount, mb_substr($note, 0, 200), time()]
        );
        return $amount;
    }

    /** Hitung ulang total XP, level, dan rank dari ledger (source of truth) lalu simpan ke rider_statistics. */
    public static function recalculate(int $userId): array
    {
        $totalXp = max(0, (int)q('SELECT COALESCE(SUM(amount), 0) FROM rider_xp_transactions WHERE user_id = ?', [$userId])->fetchColumn());
        $info = AchievementCatalog::levelInfo($totalXp);
        q(
            'UPDATE rider_statistics SET total_xp = ?, level = ?, rank_code = ?, updated_at = ? WHERE user_id = ?',
            [$info['total_xp'], $info['level'], $info['rank_code'], time(), $userId]
        );
        return $info;
    }

    /** Riwayat transaksi XP dengan pagination. */
    public static function history(int $userId, int $page = 1, int $limit = 20): array
    {
        $page   = max(1, $page);
        $limit  = max(1, min(50, $limit));
        $offset = ($page - 1) * $limit;

        $total = (int)q('SELECT COUNT(*) FROM rider_xp_transactions WHERE user_id = ?', [$userId])->fetchColumn();
        $rows  = q(
            "SELECT id, source_event, reference_id, amount, note, created_at
             FROM rider_xp_transactions
             WHERE user_id = ?
             ORDER BY created_at DESC, id DESC
             LIMIT {$limit} OFFSET {$offset}",
            [$userId]
        )->fetchAll();

        return [
            'transactions' => array_map(fn($r) => [
                'id'           => (int)$r['id'],
                'source_event' => $r['source_event'],
                'reference_id' => $r['reference_id'],
                'amount'       => (int)$r['amount'],
                'note'         => $r['note'],
                'created_at'   => (int)$r['created_at'],
            ], $rows),
            'total'       => $total,
            'page'        => $page,
            'limit'       => $limit,
            'total_pages' => max(1, (int)ceil($total / $limit)),
        ];
    }
}
