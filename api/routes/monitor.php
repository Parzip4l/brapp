<?php
declare(strict_types=1);

/**
 * Mode Monitor (Live Control Center) — 100% read-only.
 * Memungkinkan akun monitor memantau semua touring aktif, posisi GPS real-time,
 * dan alert SOS tanpa bergabung ke tour_members, tanpa mengirim GPS sendiri,
 * dan tanpa membuka koneksi suara (WebRTC).
 */

function monitor_tours_list(): never
{
    $uid = require_monitor();
    $window = time() - (int)config('online_window', 15);
    $qText  = trim((string)($_GET['q'] ?? ''));

    $sql = 'SELECT t.*, u.name AS owner_name
            FROM tours t
            JOIN users u ON u.id = t.owner_id
            WHERE t.ended_at IS NULL';
    $params = [];

    if ($qText !== '') {
        $like = '%' . mb_strtolower($qText) . '%';
        $sql .= ' AND (LOWER(t.name) LIKE ? OR LOWER(t.invite_code) LIKE ? OR LOWER(u.name) LIKE ?)';
        $params = [$like, $like, $like];
    }
    $sql .= ' ORDER BY t.created_at DESC LIMIT 100';

    $rows = q($sql, $params)->fetchAll();

    $items = [];
    $totalOnline = 0;
    $totalSos    = 0;

    foreach ($rows as $t) {
        $tid = (int)$t['id'];
        $summary = tour_summary($t, $uid);
        $activeSos = (int)q(
            'SELECT COUNT(*) FROM tour_alerts WHERE tour_id = ? AND resolved_at IS NULL',
            [$tid]
        )->fetchColumn();
        $tracked = (int)q(
            'SELECT COUNT(*) FROM tour_members WHERE tour_id = ? AND lat IS NOT NULL AND lng IS NOT NULL',
            [$tid]
        )->fetchColumn();
        $lastAct = (int)q(
            'SELECT COALESCE(MAX(last_seen), 0) FROM tour_members WHERE tour_id = ?',
            [$tid]
        )->fetchColumn();

        $totalOnline += $summary['online_count'];
        $totalSos    += $activeSos;

        $items[] = $summary + [
            'owner_name'       => (string)$t['owner_name'],
            'active_sos_count' => $activeSos,
            'tracked_count'    => $tracked,
            'last_activity_at' => $lastAct > 0 ? $lastAct : $summary['created_at'],
        ];
    }

    // Prioritas: ada SOS aktif paling atas, lalu jumlah rider online terbanyak, lalu aktivitas terakhir.
    usort($items, static function (array $a, array $b): int {
        if (($b['active_sos_count'] > 0) !== ($a['active_sos_count'] > 0)) {
            return $b['active_sos_count'] <=> $a['active_sos_count'];
        }
        if ($b['online_count'] !== $a['online_count']) {
            return $b['online_count'] <=> $a['online_count'];
        }
        return $b['last_activity_at'] <=> $a['last_activity_at'];
    });

    json_out([
        'now'     => time(),
        'window'  => $window,
        'summary' => [
            'active_tours'  => count($items),
            'online_riders' => $totalOnline,
            'active_sos'    => $totalSos,
        ],
        'tours'   => $items,
    ]);
}

function monitor_tour_live(int $tourId): never
{
    $uid = require_monitor();
    $tour = q(
        'SELECT t.*, u.name AS owner_name
         FROM tours t
         JOIN users u ON u.id = t.owner_id
         WHERE t.id = ?',
        [$tourId]
    )->fetch();

    if (!$tour) {
        fail('Tour tidak ditemukan.', 404);
    }

    // 100% read-only: tidak pernah menyentuh tour_members, positions, atau signals.
    json_out([
        'now'     => time(),
        'tour'    => tour_summary($tour, $uid) + ['owner_name' => (string)$tour['owner_name']],
        'ended'   => $tour['ended_at'] !== null,
        'route'   => route_payload($tour),
        'members' => tour_members($tourId),
        'alerts'  => tour_alerts($tourId),
    ]);
}
