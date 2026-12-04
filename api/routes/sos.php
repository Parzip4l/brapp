<?php
declare(strict_types=1);

// Tombol darurat. Satu rider hanya punya satu SOS aktif; mengirim ulang memperbarui alasan & posisi
// (aman untuk retry saat sinyal putus-sambung).

const SOS_REASONS = ['help', 'flat', 'breakdown', 'crash', 'fuel', 'lost', 'other'];

function sos_send(int $tourId): never
{
    $uid = require_user();
    require_member($tourId, $uid);

    $in     = body();
    $reason = in_array($in['reason'] ?? '', SOS_REASONS, true) ? $in['reason'] : 'help';
    $note   = mb_substr(trim((string)($in['note'] ?? '')), 0, 200);
    $lat    = filter_var($in['lat'] ?? null, FILTER_VALIDATE_FLOAT);
    $lng    = filter_var($in['lng'] ?? null, FILTER_VALIDATE_FLOAT);
    $hasPos = $lat !== false && $lng !== false && abs($lat) <= 90 && abs($lng) <= 180;
    $now    = time();

    $active = q('SELECT id FROM tour_alerts WHERE tour_id = ? AND user_id = ? AND resolved_at IS NULL', [$tourId, $uid])->fetchColumn();
    if ($active) {
        q(
            'UPDATE tour_alerts SET reason = ?, note = ?, lat = COALESCE(?, lat), lng = COALESCE(?, lng) WHERE id = ?',
            [$reason, $note, $hasPos ? $lat : null, $hasPos ? $lng : null, $active]
        );
    } else {
        q(
            'INSERT INTO tour_alerts (tour_id, user_id, reason, note, lat, lng, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [$tourId, $uid, $reason, $note, $hasPos ? $lat : null, $hasPos ? $lng : null, $now]
        );
    }
    if ($hasPos) {
        // Posisi darurat juga jadi posisi terakhir rider, supaya tampil di peta semua anggota.
        q(
            'UPDATE tour_members SET lat = ?, lng = ?, pos_at = ?, last_seen = ? WHERE tour_id = ? AND user_id = ?',
            [$lat, $lng, $now, $now, $tourId, $uid]
        );
    }
    json_out(['alerts' => tour_alerts($tourId)]);
}

function sos_resolve(int $tourId): never
{
    $uid  = require_user();
    $tour = require_member($tourId, $uid);
    $active = q('SELECT id, acks FROM tour_alerts WHERE tour_id = ? AND user_id = ? AND resolved_at IS NULL', [$tourId, $uid])->fetchAll();
    q('UPDATE tour_alerts SET resolved_at = ? WHERE tour_id = ? AND user_id = ? AND resolved_at IS NULL', [time(), $tourId, $uid]);

    // Beri penghargaan Helping Hand bagi rider lain yang telah mengonfirmasi menuju lokasi SOS.
    foreach ($active as $al) {
        $acks = json_decode((string)$al['acks'], true) ?: [];
        foreach ($acks as $helperId) {
            $hid = (int)$helperId;
            if ($hid > 0 && $hid !== $uid) {
                try {
                    AchievementService::onSosHelped($hid, (int)$al['id'], $tour['public_id']);
                } catch (Throwable $e) {
                    error_log('[brapp] sos helping hand error: ' . $e->getMessage());
                }
            }
        }
    }

    json_out(['alerts' => tour_alerts($tourId)]);
}

function sos_ack(int $tourId, int $alertId): never
{
    $uid = require_user();
    require_member($tourId, $uid);

    $alert = q('SELECT * FROM tour_alerts WHERE id = ? AND tour_id = ? AND resolved_at IS NULL', [$alertId, $tourId])->fetch();
    if (!$alert) {
        fail('Permintaan bantuan ini sudah selesai.', 404);
    }
    $acks = json_decode($alert['acks'], true) ?: [];
    if (!in_array($uid, $acks, true) && (int)$alert['user_id'] !== $uid) {
        $acks[] = $uid;
        q('UPDATE tour_alerts SET acks = ? WHERE id = ?', [json_encode($acks), $alertId]);
    }
    json_out(['alerts' => tour_alerts($tourId)]);
}

/** SOS yang masih aktif (maksimal 12 jam terakhir) beserta posisi terbaru rider. */
function tour_alerts(int $tourId): array
{
    $rows = q(
        'SELECT a.*, m.lat AS m_lat, m.lng AS m_lng, m.pos_at
         FROM tour_alerts a LEFT JOIN tour_members m ON m.tour_id = a.tour_id AND m.user_id = a.user_id
         WHERE a.tour_id = ? AND a.resolved_at IS NULL AND a.created_at > ?
         ORDER BY a.created_at',
        [$tourId, time() - 12 * 3600]
    )->fetchAll();

    return array_map(function ($a) {
        $useMember = $a['m_lat'] !== null && (int)$a['pos_at'] >= (int)$a['created_at'];
        return [
            'id'         => (int)$a['id'],
            'user_id'    => (int)$a['user_id'],
            'reason'     => $a['reason'],
            'note'       => $a['note'],
            'lat'        => $useMember ? (float)$a['m_lat'] : ($a['lat'] === null ? null : (float)$a['lat']),
            'lng'        => $useMember ? (float)$a['m_lng'] : ($a['lng'] === null ? null : (float)$a['lng']),
            'acks'       => array_map('intval', json_decode($a['acks'], true) ?: []),
            'created_at' => (int)$a['created_at'],
        ];
    }, $rows);
}
