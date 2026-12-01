<?php
declare(strict_types=1);

function invite_code(): string
{
    // Tanpa huruf/angka yang mirip (0/O, 1/I/L) supaya mudah dibacakan lewat intercom.
    $alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    do {
        $code = '';
        for ($i = 0; $i < 6; $i++) {
            $code .= $alphabet[random_int(0, strlen($alphabet) - 1)];
        }
    } while (q('SELECT 1 FROM tours WHERE invite_code = ?', [$code])->fetchColumn());
    return $code;
}

function require_member(int $tourId, int $uid): array
{
    $tour = q(
        'SELECT t.* FROM tours t JOIN tour_members m ON m.tour_id = t.id WHERE t.id = ? AND m.user_id = ?',
        [$tourId, $uid]
    )->fetch();
    if (!$tour) {
        fail('Tour tidak ditemukan atau kamu belum bergabung.', 404);
    }
    return $tour;
}

function tour_summary(array $t, int $uid): array
{
    $window = time() - (int)config('online_window', 15);
    $count  = q('SELECT COUNT(*) FROM tour_members WHERE tour_id = ?', [$t['id']])->fetchColumn();
    $online = q('SELECT COUNT(*) FROM tour_members WHERE tour_id = ? AND last_seen >= ?', [$t['id'], $window])->fetchColumn();
    return [
        'id'           => $t['public_id'],
        'name'         => $t['name'],
        'invite_code'  => $t['invite_code'],
        'is_owner'     => (int)$t['owner_id'] === $uid,
        'member_count' => (int)$count,
        'online_count' => (int)$online,
        'created_at'   => (int)$t['created_at'],
        'depart_at'    => isset($t['depart_at']) ? (int)$t['depart_at'] : null,
        'stop_count'   => (int)q('SELECT COUNT(*) FROM tour_stops WHERE tour_id = ?', [$t['id']])->fetchColumn(),
        'route_distance' => isset($t['route_distance']) ? (int)$t['route_distance'] : null,
        'ended_at'     => isset($t['ended_at']) ? (int)$t['ended_at'] : null,
    ];
}

function tours_list(): never
{
    $uid   = require_user();
    $tours = q(
        'SELECT t.* FROM tours t JOIN tour_members m ON m.tour_id = t.id
         WHERE m.user_id = ? AND t.ended_at IS NULL ORDER BY t.created_at DESC',
        [$uid]
    )->fetchAll();
    json_out(['tours' => array_map(fn($t) => tour_summary($t, $uid), $tours)]);
}

function tours_create(): never
{
    $uid  = require_user();
    $name = str_in(body(), 'name', 80);
    $now  = time();

    q('INSERT INTO tours (public_id, name, invite_code, owner_id, created_at) VALUES (?, ?, ?, ?, ?)', [new_public_id(), $name, invite_code(), $uid, $now]);
    $id = (int)db()->lastInsertId();
    q('INSERT INTO tour_members (tour_id, user_id, joined_at) VALUES (?, ?, ?)', [$id, $uid, $now]);

    $tour = q('SELECT * FROM tours WHERE id = ?', [$id])->fetch();
    json_out(['tour' => tour_summary($tour, $uid)], 201);
}

function tours_join(): never
{
    $uid  = require_user();
    $code = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string)(body()['code'] ?? '')));

    $tour = q('SELECT * FROM tours WHERE invite_code = ?', [$code])->fetch();
    if (!$tour) {
        fail('Kode undangan tidak ditemukan. Periksa lagi 6 karakternya.', 404);
    }

    $already = q('SELECT 1 FROM tour_members WHERE tour_id = ? AND user_id = ?', [$tour['id'], $uid])->fetchColumn();
    if (!$already && $tour['ended_at'] !== null) {
        fail('Tour ini sudah selesai. Minta kode tour baru ke ketua rombongan.', 409);
    }
    if (!$already) {
        $count = (int)q('SELECT COUNT(*) FROM tour_members WHERE tour_id = ?', [$tour['id']])->fetchColumn();
        $max   = (int)config('max_members', 6);
        if ($count >= $max) {
            fail("Tour ini sudah penuh ({$max} rider).", 409);
        }
        q('INSERT INTO tour_members (tour_id, user_id, joined_at) VALUES (?, ?, ?)', [$tour['id'], $uid, time()]);
    }
    json_out(['tour' => tour_summary($tour, $uid)]);
}

/**
 * Info singkat undangan untuk halaman scan QR / link undangan. Tanpa login, jadi hanya
 * memberi nama tour & jumlah anggota (tidak ada data rider, posisi, atau rute).
 */
function invite_info(string $code): never
{
    $code = strtoupper($code);
    $tour = q('SELECT id, name, ended_at FROM tours WHERE invite_code = ?', [$code])->fetch();
    if (!$tour) {
        fail('Kode undangan tidak ditemukan. Minta QR atau kode baru ke ketua rombongan.', 404);
    }
    $count = (int)q('SELECT COUNT(*) FROM tour_members WHERE tour_id = ?', [$tour['id']])->fetchColumn();
    json_out([
        'name'         => $tour['name'],
        'member_count' => $count,
        'full'         => $count >= (int)config('max_members', 6),
        'ended'        => $tour['ended_at'] !== null,
    ]);
}

function tours_show(int $tourId): never
{
    $uid  = require_user();
    $tour = require_member($tourId, $uid);
    json_out(['tour' => tour_summary($tour, $uid), 'members' => tour_members($tourId)]);
}

function tours_leave(int $tourId): never
{
    $uid  = require_user();
    $tour = require_member($tourId, $uid);

    q('DELETE FROM tour_members WHERE tour_id = ? AND user_id = ?', [$tourId, $uid]);
    q('DELETE FROM signals WHERE tour_id = ? AND (to_user = ? OR from_user = ?)', [$tourId, $uid, $uid]);

    // Tour tanpa anggota dihapus. Kalau pemilik keluar, kepemilikan pindah ke anggota terlama.
    $next = q('SELECT user_id FROM tour_members WHERE tour_id = ? ORDER BY joined_at LIMIT 1', [$tourId])->fetchColumn();
    if ($next === false) {
        q('DELETE FROM positions WHERE tour_id = ?', [$tourId]);
        q('DELETE FROM tours WHERE id = ?', [$tourId]);
    } elseif ((int)$tour['owner_id'] === $uid) {
        q('UPDATE tours SET owner_id = ? WHERE id = ?', [(int)$next, $tourId]);
    }
    json_out(['ok' => true]);
}

function tour_members(int $tourId): array
{
    $window = time() - (int)config('online_window', 15);
    $rows = q(
        'SELECT u.*, m.last_seen, m.sid, m.lat, m.lng, m.heading, m.speed, m.pos_at
         FROM tour_members m JOIN users u ON u.id = m.user_id
         WHERE m.tour_id = ? ORDER BY m.joined_at',
        [$tourId]
    )->fetchAll();

    return array_map(fn($r) => public_user($r) + [
        'online'    => (int)$r['last_seen'] >= $window,
        'last_seen' => (int)$r['last_seen'],
        'sid'       => $r['sid'],
        'position'  => $r['lat'] === null ? null : [
            'lat'     => (float)$r['lat'],
            'lng'     => (float)$r['lng'],
            'heading' => $r['heading'] === null ? null : (float)$r['heading'],
            'speed'   => $r['speed'] === null ? null : (float)$r['speed'],
            'at'      => (int)$r['pos_at'],
        ],
    ], $rows);
}
