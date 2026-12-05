<?php
declare(strict_types=1);

// Menyelesaikan tour & riwayat.
// Saat tour diselesaikan, posisi mentah tiap rider diringkas sekali (jarak, waktu bergerak, kecepatan)
// dan jejaknya disederhanakan, lalu posisi mentah dihapus supaya database tetap kecil.

const MAX_PLAUSIBLE_MS = 70.0;   // > 250 km/jam dianggap lompatan GPS
const MOVING_MS = 1.4;           // > 5 km/jam dianggap bergerak
const TRACK_TOLERANCE_M = 12.0;  // toleransi penyederhanaan jejak

function tours_finish(int $tourId): never
{
    $uid  = require_user();
    $tour = require_member($tourId, $uid);
    if ((int)$tour['owner_id'] !== $uid) {
        fail('Hanya pembuat tour yang bisa menyelesaikan tour.', 403);
    }
    if ($tour['ended_at'] !== null) {
        json_out(['tour' => tour_summary($tour, $uid)]);
    }

    $now = time();
    $tourStops = q('SELECT name, destination_type, lat, lng FROM tour_stops WHERE tour_id = ? ORDER BY seq', [$tourId])->fetchAll();
    $gpsContext = [];

    $pdo = db();
    $pdo->beginTransaction();
    try {
        $users = q('SELECT DISTINCT user_id FROM positions WHERE tour_id = ?', [$tourId])->fetchAll(PDO::FETCH_COLUMN);
        foreach ($users as $userId) {
            $pts = q(
                'SELECT lat, lng, speed, accuracy, altitude, motion, recorded_at FROM positions WHERE tour_id = ? AND user_id = ? ORDER BY recorded_at, id',
                [$tourId, $userId]
            )->fetchAll();
            $r  = summarize_track($pts);
            $ac = AntiCheat::analyze($pts, (float)$r['avg']);

            // Deteksi destinasi & titik singgah wilayah otomatis dari GPS mentah sebelum positions dibersihkan.
            if ($ac['status'] === 'verified') {
                $gpsContext[(int)$userId] = [
                    'destinations'  => DestinationLookup::detectVisitedDestinations($pts, $tourStops),
                    'region_points' => DestinationLookup::extractRegionVisitPoints($pts),
                ];
            }

            q('DELETE FROM tour_results WHERE tour_id = ? AND user_id = ?', [$tourId, $userId]);
            q(
                'INSERT INTO tour_results (tour_id, user_id, distance_m, moving_s, avg_kmh, max_kmh, first_at, last_at, track, verification_status, cheat_score, cheat_flags)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [
                    $tourId, $userId, $r['distance'], $r['moving'], $r['avg'], $r['max'],
                    $r['first'], $r['last'], json_encode($r['track']),
                    $ac['status'], $ac['score'], json_encode($ac['flags']),
                ]
            );
        }
        q('DELETE FROM positions WHERE tour_id = ?', [$tourId]);
        q('DELETE FROM signals WHERE tour_id = ?', [$tourId]);
        q('UPDATE tour_alerts SET resolved_at = ? WHERE tour_id = ? AND resolved_at IS NULL', [$now, $tourId]);
        q('UPDATE tours SET ended_at = ? WHERE id = ?', [$now, $tourId]);
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }

    // Evaluasi achievement, destinasi otomatis GPS, wilayah & XP secara atomik dan idempoten.
    try {
        AchievementService::onTourFinished($tourId, false, $gpsContext);
    } catch (Throwable $e) {
        error_log('[brapp] achievement evaluation error on tour ' . $tourId . ': ' . $e->getMessage());
    }

    $tour = q('SELECT * FROM tours WHERE id = ?', [$tourId])->fetch();
    json_out(['tour' => tour_summary($tour, $uid)]);
}

/** Riwayat: tour selesai yang pernah saya ikuti (dengan pagination). */
function history_list(): never
{
    $uid   = require_user();
    $page  = max(1, (int)($_GET['page'] ?? 1));
    $limit = max(1, min(50, (int)($_GET['limit'] ?? 10)));
    $offset = ($page - 1) * $limit;

    $total = (int)q(
        'SELECT COUNT(*) FROM tours t JOIN tour_members m ON m.tour_id = t.id
         WHERE m.user_id = ? AND t.ended_at IS NOT NULL',
        [$uid]
    )->fetchColumn();

    $rows = q(
        "SELECT t.*,
                (SELECT COUNT(*) FROM tour_results r WHERE r.tour_id = t.id) AS riders,
                (SELECT MAX(distance_m) FROM tour_results r WHERE r.tour_id = t.id) AS distance,
                (SELECT MIN(first_at) FROM tour_results r WHERE r.tour_id = t.id) AS first_at,
                (SELECT MAX(last_at) FROM tour_results r WHERE r.tour_id = t.id) AS last_at
         FROM tours t JOIN tour_members m ON m.tour_id = t.id
         WHERE m.user_id = ? AND t.ended_at IS NOT NULL
         ORDER BY t.ended_at DESC
         LIMIT {$limit} OFFSET {$offset}",
        [$uid]
    )->fetchAll();

    json_out([
        'tours' => array_map(fn($t) => [
            'id'       => $t['public_id'],
            'name'     => $t['name'],
            'ended_at' => (int)$t['ended_at'],
            'started'  => $t['first_at'] !== null ? (int)$t['first_at'] : ($t['depart_at'] !== null ? (int)$t['depart_at'] : (int)$t['created_at']),
            'finished' => $t['last_at'] !== null ? (int)$t['last_at'] : (int)$t['ended_at'],
            'riders'   => (int)$t['riders'],
            'distance' => (int)($t['distance'] ?? 0),
        ], $rows),
        'total'       => $total,
        'page'        => $page,
        'limit'       => $limit,
        'total_pages' => max(1, (int)ceil($total / $limit)),
    ]);
}

/** Detail riwayat satu tour: rute rencana, jejak & statistik tiap rider, catatan SOS. */
function history_show(int $tourId): never
{
    $uid  = require_user();
    $tour = require_member($tourId, $uid);

    $results = q(
        'SELECT r.*, u.* FROM tour_results r JOIN users u ON u.id = r.user_id WHERE r.tour_id = ? ORDER BY r.distance_m DESC',
        [$tourId]
    )->fetchAll();

    $names = [];
    foreach (q('SELECT u.id, u.name FROM users u JOIN tour_alerts a ON a.user_id = u.id WHERE a.tour_id = ?', [$tourId])->fetchAll() as $u) {
        $names[(int)$u['id']] = $u['name'];
    }
    foreach ($results as $r) {
        $names[(int)$r['user_id']] = $r['name'];
    }
    $alerts = q('SELECT * FROM tour_alerts WHERE tour_id = ? ORDER BY created_at', [$tourId])->fetchAll();

    json_out([
        'tour'    => tour_summary($tour, $uid),
        'route'   => route_payload($tour),
        'riders'  => array_map(fn($r) => public_user($r + ['id' => $r['user_id']]) + [
            'distance' => (int)$r['distance_m'],
            'moving'   => (int)$r['moving_s'],
            'avg_kmh'  => round((float)$r['avg_kmh'], 1),
            'max_kmh'  => round((float)$r['max_kmh'], 1),
            'first_at'            => $r['first_at'] === null ? null : (int)$r['first_at'],
            'last_at'             => $r['last_at'] === null ? null : (int)$r['last_at'],
            'track'               => json_decode((string)$r['track'], true) ?: [],
            'verification_status' => (string)($r['verification_status'] ?? 'verified'),
            'cheat_score'         => (int)($r['cheat_score'] ?? 0),
            'cheat_flags'         => json_decode((string)($r['cheat_flags'] ?? '[]'), true) ?: [],
        ], $results),
        'alerts'  => array_map(fn($a) => [
            'name'        => $names[(int)$a['user_id']] ?? 'Rider',
            'reason'      => $a['reason'],
            'created_at'  => (int)$a['created_at'],
            'resolved_at' => $a['resolved_at'] === null ? null : (int)$a['resolved_at'],
            'helpers'     => array_values(array_map(fn($id) => $names[$id] ?? 'Rider', json_decode($a['acks'], true) ?: [])),
        ], $alerts),
    ]);
}

/**
 * Hapus riwayat touring dari akun rider yang meminta.
 * - Menghapus catatan tour_members, tour_results, dan sisa positions milik rider ini.
 * - Jika tidak ada anggota lain tersisa di tour tersebut, menghapus baris tours (beserta stops/alerts/dues via CASCADE).
 * - Jika masih ada anggota lain dan pemilik tour yang menghapus, kepemilikan dipindahkan ke anggota terlama yang tersisa
 *   supaya riwayat teman satu rombongan tidak ikut hilang.
 */
function history_delete(int $tourId): never
{
    $uid  = require_user();
    $tour = require_member($tourId, $uid);
    if ($tour['ended_at'] === null) {
        fail('Tour ini masih aktif. Selesaikan atau keluar dari tour terlebih dahulu.', 409);
    }

    $pdo = db();
    $pdo->beginTransaction();
    try {
        q('DELETE FROM tour_results WHERE tour_id = ? AND user_id = ?', [$tourId, $uid]);
        q('DELETE FROM positions WHERE tour_id = ? AND user_id = ?', [$tourId, $uid]);
        q('DELETE FROM tour_members WHERE tour_id = ? AND user_id = ?', [$tourId, $uid]);

        $nextOwner = q(
            'SELECT user_id FROM tour_members WHERE tour_id = ? ORDER BY joined_at ASC LIMIT 1',
            [$tourId]
        )->fetchColumn();

        if ($nextOwner === false) {
            q('DELETE FROM positions WHERE tour_id = ?', [$tourId]);
            q('DELETE FROM signals WHERE tour_id = ?', [$tourId]);
            q('DELETE FROM tours WHERE id = ?', [$tourId]);
        } elseif ((int)$tour['owner_id'] === $uid) {
            q('UPDATE tours SET owner_id = ? WHERE id = ?', [(int)$nextOwner, $tourId]);
        }

        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }

    json_out(['ok' => true]);
}

function haversine(float $lat1, float $lng1, float $lat2, float $lng2): float
{
    $r = deg2rad(1);
    $h = sin(($lat2 - $lat1) * $r / 2) ** 2 + cos($lat1 * $r) * cos($lat2 * $r) * sin(($lng2 - $lng1) * $r / 2) ** 2;
    return 2 * 6371000 * asin(min(1, sqrt($h)));
}

function summarize_track(array $pts): array
{
    $distance = 0.0;
    $moving = 0;
    $gpsMax = 0.0;      // kecepatan maksimum dari sensor GPS HP (paling akurat)
    $segSpeeds = [];    // kecepatan antar-titik, cadangan kalau HP tidak mengirim kecepatan
    $clean = [];
    $prev = null;
    foreach ($pts as $p) {
        $p = ['lat' => (float)$p['lat'], 'lng' => (float)$p['lng'], 'speed' => $p['speed'] === null ? null : (float)$p['speed'], 't' => (int)$p['recorded_at']];
        if ($p['speed'] !== null && $p['speed'] < MAX_PLAUSIBLE_MS) {
            $gpsMax = max($gpsMax, $p['speed']);
        }
        if ($prev) {
            $dt = $p['t'] - $prev['t'];
            $d  = haversine($prev['lat'], $prev['lng'], $p['lat'], $p['lng']);
            if ($dt > 0 && $d / $dt > MAX_PLAUSIBLE_MS) {
                continue; // lompatan GPS, abaikan titik ini
            }
            $distance += $d;
            if ($dt > 0 && $dt <= 180 && $d / $dt > MOVING_MS) {
                $moving += $dt;
                $segSpeeds[] = $d / $dt;
            }
        }
        $clean[] = $p;
        $prev = $p;
    }

    // Kecepatan antar-titik bisa melonjak karena GPS meleset; pakai persentil 90 supaya lonjakan terbuang.
    $max = $gpsMax;
    if ($max <= 0 && $segSpeeds) {
        sort($segSpeeds);
        $max = $segSpeeds[(int)floor((count($segSpeeds) - 1) * 0.9)];
    }

    return [
        'distance' => (int)round($distance),
        'moving'   => $moving,
        'avg'      => $moving > 0 ? $distance / $moving * 3.6 : 0,
        'max'      => $max * 3.6,
        'first'    => $clean ? $clean[0]['t'] : null,
        'last'     => $clean ? $clean[count($clean) - 1]['t'] : null,
        'track'    => simplify_track(array_map(fn($p) => [round($p['lng'], 5), round($p['lat'], 5)], $clean)),
    ];
}

/** Douglas–Peucker (iteratif): buang titik di jalan lurus, pertahankan tikungan. */
function simplify_track(array $pts): array
{
    $n = count($pts);
    if ($n < 3) {
        return $pts;
    }
    $keep = array_fill(0, $n, false);
    $keep[0] = $keep[$n - 1] = true;
    $stack = [[0, $n - 1]];
    $mPerDegLat = 111320.0;
    $mPerDegLng = 111320.0 * cos(deg2rad($pts[0][1]));

    while ($stack) {
        [$a, $b] = array_pop($stack);
        $ax = $pts[$a][0] * $mPerDegLng;
        $ay = $pts[$a][1] * $mPerDegLat;
        $bx = $pts[$b][0] * $mPerDegLng;
        $by = $pts[$b][1] * $mPerDegLat;
        $len = hypot($bx - $ax, $by - $ay);
        $maxD = 0.0;
        $idx = -1;
        for ($i = $a + 1; $i < $b; $i++) {
            $px = $pts[$i][0] * $mPerDegLng;
            $py = $pts[$i][1] * $mPerDegLat;
            $d = $len > 0 ? abs(($bx - $ax) * ($ay - $py) - ($ax - $px) * ($by - $ay)) / $len : hypot($px - $ax, $py - $ay);
            if ($d > $maxD) {
                $maxD = $d;
                $idx = $i;
            }
        }
        if ($idx > 0 && $maxD > TRACK_TOLERANCE_M) {
            $keep[$idx] = true;
            $stack[] = [$a, $idx];
            $stack[] = [$idx, $b];
        }
    }
    return array_values(array_filter($pts, fn($_, $i) => $keep[$i], ARRAY_FILTER_USE_BOTH));
}
