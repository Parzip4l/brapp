<?php
declare(strict_types=1);

// Destination Check-in dengan validasi lokasi GPS (geofence radius).
// Setiap destinasi unik hanya dihitung 1x per rider untuk Destination Collector & special badges.

function checkins_list(int $tourId): never
{
    $uid  = require_user();
    $tour = require_member($tourId, $uid);

    $rows = q(
        'SELECT destination_uid, name, destination_type, lat, lng, visited_at
         FROM rider_visited_destinations
         WHERE user_id = ? AND source_tour_public_id = ?
         ORDER BY visited_at DESC',
        [$uid, $tour['public_id']]
    )->fetchAll();

    json_out([
        'types'    => AchievementCatalog::DESTINATION_TYPES,
        'checkins' => array_map(fn($r) => [
            'destination_uid'  => $r['destination_uid'],
            'name'             => $r['name'],
            'destination_type' => $r['destination_type'],
            'lat'              => (float)$r['lat'],
            'lng'              => (float)$r['lng'],
            'visited_at'       => (int)$r['visited_at'],
        ], $rows),
    ]);
}

function checkins_create(int $tourId): never
{
    $uid  = require_user();
    $tour = require_member($tourId, $uid);
    if ($tour['ended_at'] !== null) {
        fail('Tour ini sudah selesai.', 409);
    }

    $in   = body();
    $name = mb_substr(trim((string)($in['name'] ?? '')), 0, 120);
    $type = (string)($in['destination_type'] ?? 'other');
    if (!array_key_exists($type, AchievementCatalog::DESTINATION_TYPES)) {
        $type = 'other';
    }

    $myLat = filter_var($in['my_lat'] ?? null, FILTER_VALIDATE_FLOAT);
    $myLng = filter_var($in['my_lng'] ?? null, FILTER_VALIDATE_FLOAT);
    if ($myLat === false || $myLng === false || abs($myLat) > 90 || abs($myLng) > 180) {
        fail('Lokasi GPS kamu dibutuhkan untuk validasi check-in.', 422);
    }

    // Jika check-in ke titik singgah rute (stop_id), validasi radius geofence ke koordinat stop.
    $stopId = isset($in['stop_id']) ? (int)$in['stop_id'] : 0;
    $destLat = $myLat;
    $destLng = $myLng;
    $destUid = '';

    if ($stopId > 0) {
        $stop = q('SELECT id, name, lat, lng FROM tour_stops WHERE id = ? AND tour_id = ?', [$stopId, $tourId])->fetch();
        if (!$stop) {
            fail('Titik rute tidak ditemukan.', 404);
        }
        $destLat = (float)$stop['lat'];
        $destLng = (float)$stop['lng'];
        if ($name === '') {
            $name = $stop['name'];
        }
        $dist = haversine($myLat, $myLng, $destLat, $destLng);
        if ($dist > AchievementCatalog::CHECKIN_GEOFENCE_M) {
            fail('Kamu masih terlalu jauh dari titik ini (' . round($dist) . ' m). Mendekatlah dalam radius ' . AchievementCatalog::CHECKIN_GEOFENCE_M . ' m untuk check-in.', 422);
        }
        // Grid ~250 m + slug nama agar destinasi yang sama tidak dihitung ganda walau dari tour berbeda.
        $slug = preg_replace('/[^a-z0-9]+/', '-', mb_strtolower($name));
        $destUid = sprintf('spot:%.3f:%.3f:%s', round($destLat, 3), round($destLng, 3), trim((string)$slug, '-'));
    } else {
        if ($name === '') {
            fail('Nama destinasi wajib diisi.', 422);
        }
        $slug = preg_replace('/[^a-z0-9]+/', '-', mb_strtolower($name));
        $destUid = sprintf('spot:%.3f:%.3f:%s', round($destLat, 3), round($destLng, 3), trim((string)$slug, '-'));
    }

    $res = AchievementService::onDestinationVisited(
        $uid,
        mb_substr($destUid, 0, 120),
        $name,
        $type,
        $destLat,
        $destLng,
        $tour['public_id'],
        false
    );

    if (!$res['is_new']) {
        fail('Kamu sudah pernah check-in di destinasi ini sebelumnya.', 409);
    }

    json_out([
        'ok'        => true,
        'xp_gained' => $res['xp_gained'],
        'unlocked'  => $res['unlocked'],
        'level'     => $res['level'] ?? null,
    ], 201);
}
