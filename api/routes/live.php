<?php
declare(strict_types=1);

// Endpoint realtime ringan untuk mode peer-to-peer.
// Suara dan GPS utama berjalan langsung antar-HP; server hanya menjadi "kotak surat"
// untuk signaling WebRTC, presence, dan cadangan posisi.

const SIGNAL_KINDS = ['offer', 'answer', 'restart', 'bye'];

function live_poll(int $tourId): never
{
    $uid = require_user();
    require_member($tourId, $uid);

    $sid = preg_replace('/[^A-Za-z0-9_-]/', '', (string)($_GET['sid'] ?? ''));
    if ($sid === '' || strlen($sid) > 40) {
        fail('Parameter sid tidak valid.', 422);
    }
    $now = time();
    q('UPDATE tour_members SET last_seen = ?, sid = ? WHERE tour_id = ? AND user_id = ?', [$now, $sid, $tourId, $uid]);

    // Ambil lalu hapus pesan untuk saya (sekali baca).
    $signals = q(
        'SELECT id, from_user, kind, payload, created_at FROM signals
         WHERE tour_id = ? AND to_user = ? ORDER BY id',
        [$tourId, $uid]
    )->fetchAll();
    if ($signals) {
        $ids = array_column($signals, 'id');
        $marks = implode(',', array_fill(0, count($ids), '?'));
        q("DELETE FROM signals WHERE id IN ($marks)", $ids);
    }
    // Bersihkan pesan basi sesekali.
    if (random_int(1, 20) === 1) {
        q('DELETE FROM signals WHERE created_at < ?', [$now - 120]);
    }

    json_out([
        'now'     => $now,
        'members' => tour_members($tourId),
        'alerts'  => tour_alerts($tourId),
        'ended'   => q('SELECT ended_at FROM tours WHERE id = ?', [$tourId])->fetchColumn() !== null,
        'signals' => array_map(fn($s) => [
            'from'    => (int)$s['from_user'],
            'kind'    => $s['kind'],
            'payload' => json_decode($s['payload'], true),
            'at'      => (int)$s['created_at'],
        ], $signals),
    ]);
}

function live_signal(int $tourId): never
{
    $uid = require_user();
    require_member($tourId, $uid);

    $in   = body();
    $to   = (int)($in['to'] ?? 0);
    $kind = (string)($in['kind'] ?? '');
    if (!in_array($kind, SIGNAL_KINDS, true)) {
        fail('Jenis sinyal tidak dikenal.', 422);
    }
    if ($to === $uid || !q('SELECT 1 FROM tour_members WHERE tour_id = ? AND user_id = ?', [$tourId, $to])->fetchColumn()) {
        fail('Penerima bukan anggota tour ini.', 422);
    }
    $payload = json_encode($in['payload'] ?? new stdClass());
    if (strlen($payload) > 30_000) {
        fail('Data sinyal terlalu besar.', 413);
    }

    q(
        'INSERT INTO signals (tour_id, from_user, to_user, kind, payload, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [$tourId, $uid, $to, $kind, $payload, time()]
    );
    json_out(['ok' => true], 201);
}

function live_position(int $tourId): never
{
    $uid = require_user();
    require_member($tourId, $uid);

    $in  = body();
    $lat = filter_var($in['lat'] ?? null, FILTER_VALIDATE_FLOAT);
    $lng = filter_var($in['lng'] ?? null, FILTER_VALIDATE_FLOAT);
    if ($lat === false || $lng === false || abs($lat) > 90 || abs($lng) > 180) {
        fail('Koordinat tidak valid.', 422);
    }
    $heading  = isset($in['heading']) && is_numeric($in['heading']) ? fmod((float)$in['heading'] + 360, 360) : null;
    $speed    = isset($in['speed']) && is_numeric($in['speed']) ? max(0, (float)$in['speed']) : null;
    $accuracy = isset($in['accuracy']) && is_numeric($in['accuracy']) ? max(0, min(5000, (float)$in['accuracy'])) : null;
    $altitude = isset($in['altitude']) && is_numeric($in['altitude']) ? max(-500, min(10000, (float)$in['altitude'])) : null;
    $motion   = isset($in['motion']) && is_numeric($in['motion']) ? max(0, min(100, (float)$in['motion'])) : null;
    $now      = time();

    q(
        'UPDATE tour_members SET lat = ?, lng = ?, heading = ?, speed = ?, pos_at = ?, last_seen = ?
         WHERE tour_id = ? AND user_id = ?',
        [$lat, $lng, $heading, $speed, $now, $now, $tourId, $uid]
    );
    q(
        'INSERT INTO positions (tour_id, user_id, lat, lng, heading, speed, accuracy, altitude, motion, recorded_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [$tourId, $uid, $lat, $lng, $heading, $speed, $accuracy, $altitude, $motion, $now]
    );
    json_out(['ok' => true]);
}

/**
 * Sinkronisasi antrean titik GPS yang terekam saat rider melewati area tanpa sinyal (blank spot).
 * Maksimal 150 titik per batch; timestamp divalidasi dan dideduplikasi agar aman dari replay/cheat.
 */
function live_positions_batch(int $tourId): never
{
    $uid  = require_user();
    $tour = require_member($tourId, $uid);
    if ($tour['ended_at'] !== null) {
        json_out(['ok' => true, 'saved' => 0]);
    }

    $in  = body();
    $pts = $in['points'] ?? null;
    if (!is_array($pts)) {
        fail('Format daftar posisi tidak valid.', 422);
    }
    $pts = array_slice($pts, 0, 150);
    $now = time();
    $minTs = max((int)$tour['created_at'] - 300, $now - 48 * 3600);
    $maxTs = $now + 60;

    $saved = 0;
    $latest = null;

    $pdo = db();
    $pdo->beginTransaction();
    try {
        foreach ($pts as $p) {
            if (!is_array($p)) continue;
            $lat = filter_var($p['lat'] ?? null, FILTER_VALIDATE_FLOAT);
            $lng = filter_var($p['lng'] ?? null, FILTER_VALIDATE_FLOAT);
            if ($lat === false || $lng === false || abs($lat) > 90 || abs($lng) > 180) continue;

            $ts = isset($p['recorded_at']) && is_numeric($p['recorded_at']) ? (int)$p['recorded_at'] : $now;
            if ($ts < $minTs || $ts > $maxTs) continue;

            // Hindari duplikat timestamp persis sama jika batch sempat ter-retry.
            $dup = q(
                'SELECT 1 FROM positions WHERE tour_id = ? AND user_id = ? AND recorded_at = ? LIMIT 1',
                [$tourId, $uid, $ts]
            )->fetchColumn();
            if ($dup !== false) continue;

            $heading  = isset($p['heading']) && is_numeric($p['heading']) ? fmod((float)$p['heading'] + 360, 360) : null;
            $speed    = isset($p['speed']) && is_numeric($p['speed']) ? max(0, (float)$p['speed']) : null;
            $accuracy = isset($p['accuracy']) && is_numeric($p['accuracy']) ? max(0, min(5000, (float)$p['accuracy'])) : null;
            $altitude = isset($p['altitude']) && is_numeric($p['altitude']) ? max(-500, min(10000, (float)$p['altitude'])) : null;
            $motion   = isset($p['motion']) && is_numeric($p['motion']) ? max(0, min(100, (float)$p['motion'])) : null;

            q(
                'INSERT INTO positions (tour_id, user_id, lat, lng, heading, speed, accuracy, altitude, motion, recorded_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [$tourId, $uid, $lat, $lng, $heading, $speed, $accuracy, $altitude, $motion, $ts]
            );
            $saved++;
            if ($latest === null || $ts >= $latest['ts']) {
                $latest = ['lat' => $lat, 'lng' => $lng, 'heading' => $heading, 'speed' => $speed, 'ts' => $ts];
            }
        }
        if ($latest !== null) {
            q(
                'UPDATE tour_members SET lat = ?, lng = ?, heading = ?, speed = ?, pos_at = ?, last_seen = ?
                 WHERE tour_id = ? AND user_id = ?',
                [$latest['lat'], $latest['lng'], $latest['heading'], $latest['speed'], $latest['ts'], $now, $tourId, $uid]
            );
        }
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }

    json_out(['ok' => true, 'saved' => $saved]);
}

function live_ice(): never
{
    require_user();
    $servers = config('ice_servers', []);

    $keyId = config('cloudflare_turn_key_id');
    $token = config('cloudflare_turn_api_token');
    if ($keyId && $token && function_exists('curl_init')) {
        $ch = curl_init("https://rtc.live.cloudflare.com/v1/turn/keys/{$keyId}/credentials/generate-ice-servers");
        curl_setopt_array($ch, [
            CURLOPT_POST           => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT        => 4,
            CURLOPT_HTTPHEADER     => ["Authorization: Bearer {$token}", 'Content-Type: application/json'],
            CURLOPT_POSTFIELDS     => json_encode(['ttl' => 86400]),
        ]);
        $res = json_decode((string)curl_exec($ch), true);
        curl_close($ch);
        $cf = $res['iceServers'] ?? null;
        if (is_array($cf)) {
            // Respons bisa berupa satu objek atau daftar objek.
            $servers = array_merge($servers, isset($cf['urls']) ? [$cf] : $cf);
        }
    }
    json_out(['iceServers' => $servers]);
}
