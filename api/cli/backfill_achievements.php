<?php
declare(strict_types=1);

/**
 * CLI Historical Backfill untuk Rider Achievement & Gamification System.
 *
 * Penggunaan:
 *   php api/cli/backfill_achievements.php --dry-run
 *   php api/cli/backfill_achievements.php --user-id=1
 *   php api/cli/backfill_achievements.php --batch=50 --silent
 *
 * Idempoten, resumable, dan tidak menggandakan XP atau badge.
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("Hanya boleh dijalankan melalui CLI.\n");
}

require __DIR__ . '/../lib/bootstrap.php';
require __DIR__ . '/../lib/gamification/Catalog.php';
require __DIR__ . '/../lib/gamification/XpService.php';
require __DIR__ . '/../lib/gamification/Evaluator.php';
require __DIR__ . '/../lib/gamification/RegionLookup.php';
require __DIR__ . '/../lib/gamification/PassportService.php';
require __DIR__ . '/../lib/gamification/AchievementService.php';

$opts = getopt('', ['dry-run', 'user-id:', 'batch:', 'silent', 'notify']);
$dryRun = array_key_exists('dry-run', $opts);
$userId = isset($opts['user-id']) ? (int)$opts['user-id'] : null;
$batch  = max(1, min(500, (int)($opts['batch'] ?? 50)));
$silent = !array_key_exists('notify', $opts); // Default silent agar tidak spam ribuan notifikasi

echo "[backfill] Mulai historical achievement backfill"
    . ($dryRun ? " (DRY-RUN)" : "")
    . ($userId ? " [user_id={$userId}]" : " [semua user]")
    . " [batch={$batch}, silent=" . ($silent ? 'yes' : 'no') . "]\n";

// 1. Ambil daftar tour selesai berurutan kronologis (resumable: event yang sudah diproses otomatis dilewati).
$where = 't.ended_at IS NOT NULL';
$params = [];
if ($userId !== null) {
    $where .= ' AND EXISTS (SELECT 1 FROM tour_results r WHERE r.tour_id = t.id AND r.user_id = ?)';
    $params[] = $userId;
}

$totalTours = (int)q("SELECT COUNT(*) FROM tours t WHERE {$where}", $params)->fetchColumn();
echo "[backfill] Ditemukan {$totalTours} tour selesai.\n";

$toursProcessed = 0;
$ridersEvaluated = 0;
$badgesUnlocked = 0;
$offset = 0;

while ($offset < $totalTours) {
    $tours = q(
        "SELECT t.id, t.public_id, t.name, t.ended_at FROM tours t WHERE {$where} ORDER BY t.ended_at ASC, t.id ASC LIMIT {$batch} OFFSET {$offset}",
        $params
    )->fetchAll();
    if (!$tours) {
        break;
    }

    foreach ($tours as $t) {
        $tid = (int)$t['id'];
        if ($dryRun) {
            $rUsers = q('SELECT user_id FROM tour_results WHERE tour_id = ?', [$tid])->fetchAll(PDO::FETCH_COLUMN);
            $pending = 0;
            foreach ($rUsers as $ru) {
                $ek = "tour_completed:{$tid}:user:{$ru}";
                if (q('SELECT 1 FROM processed_domain_events WHERE event_key = ?', [$ek])->fetchColumn() === false) {
                    $pending++;
                }
            }
            if ($pending > 0) {
                echo "  [dry-run] Tour #{$tid} ({$t['name']}): {$pending} rider akan dievaluasi.\n";
                $ridersEvaluated += $pending;
            }
        } else {
            $res = AchievementService::onTourFinished($tid, $silent);
            $ridersEvaluated += $res['processed'];
            $badgesUnlocked  += $res['unlocked'];
            if ($res['processed'] > 0) {
                echo "  [ok] Tour #{$tid} ({$t['name']}): {$res['processed']} rider diproses, {$res['unlocked']} badge baru.\n";
            }
        }
        $toursProcessed++;
    }
    $offset += $batch;
}

// 2. Evaluasi badge berbasis akun (Founding Rider & Anniversary Rider).
$userSql = $userId !== null ? 'SELECT id FROM users WHERE id = ?' : 'SELECT id FROM users ORDER BY id ASC';
$userIds = q($userSql, $userId !== null ? [$userId] : [])->fetchAll(PDO::FETCH_COLUMN);
$accountBadges = 0;
foreach ($userIds as $uid) {
    if ($dryRun) {
        continue;
    }
    $uUnlocked = AchievementService::ensureAccountBadges((int)$uid, $silent);
    $accountBadges += count($uUnlocked);
}

echo "[backfill] Selesai. Tours dicek: {$toursProcessed}, rider dievaluasi: {$ridersEvaluated}, badge touring: {$badgesUnlocked}, badge akun: {$accountBadges}.\n";
