<?php
declare(strict_types=1);

// Rute & itinerary tour. Semua anggota bisa melihat, hanya pembuat tour yang bisa mengubah.
// Garis rute dihitung di browser (Valhalla) lalu disimpan di sini, jadi tiap rider tidak perlu menghitung ulang.

const STOP_KINDS = ['start', 'rest', 'fuel', 'food', 'photo', 'hotel', 'other', 'finish'];
const MAX_STOPS = 30;
const MAX_ROUTE_POINTS = 8000;

function route_get(int $tourId): never
{
    $uid  = require_user();
    $tour = require_member($tourId, $uid);
    json_out(route_payload($tour));
}

function route_payload(array $tour): array
{
    $stops = q('SELECT * FROM tour_stops WHERE tour_id = ? ORDER BY seq', [$tour['id']])->fetchAll();
    return [
        'depart_at' => $tour['depart_at'] === null ? null : (int)$tour['depart_at'],
        'stops'     => array_map(fn($s) => [
            'id'           => (int)$s['id'],
            'name'         => $s['name'],
            'kind'         => $s['kind'],
            'lat'          => (float)$s['lat'],
            'lng'          => (float)$s['lng'],
            'stay_min'         => (int)$s['stay_min'],
            'note'             => $s['note'],
            'destination_type' => (string)($s['destination_type'] ?? ''),
            'leg_distance'     => $s['leg_distance'] === null ? null : (int)$s['leg_distance'],
            'leg_duration'     => $s['leg_duration'] === null ? null : (int)$s['leg_duration'],
        ], $stops),
        'route' => $tour['route_coords'] ? [
            'coords'   => json_decode($tour['route_coords'], true),
            'distance' => (int)$tour['route_distance'],
            'duration' => (int)$tour['route_duration'],
        ] : null,
    ];
}

function route_save(int $tourId): never
{
    $uid  = require_user();
    $tour = require_member($tourId, $uid);
    if ((int)$tour['owner_id'] !== $uid) {
        fail('Hanya pembuat tour yang bisa mengubah rute.', 403);
    }

    $in    = body();
    $stops = $in['stops'] ?? null;
    if (!is_array($stops) || count($stops) > MAX_STOPS) {
        fail('Daftar titik tidak valid (maksimal ' . MAX_STOPS . ' titik).', 422);
    }

    $depart = $in['depart_at'] ?? null;
    if ($depart !== null && (!is_int($depart) || $depart < 0)) {
        fail('Waktu berangkat tidak valid.', 422);
    }

    $clean = [];
    foreach (array_values($stops) as $i => $s) {
        if (!is_array($s)) {
            fail('Data titik tidak valid.', 422);
        }
        $lat = filter_var($s['lat'] ?? null, FILTER_VALIDATE_FLOAT);
        $lng = filter_var($s['lng'] ?? null, FILTER_VALIDATE_FLOAT);
        if ($lat === false || $lng === false || abs($lat) > 90 || abs($lng) > 180) {
            fail('Koordinat titik ke-' . ($i + 1) . ' tidak valid.', 422);
        }
        $kind = in_array($s['kind'] ?? '', STOP_KINDS, true) ? $s['kind'] : 'other';
        $dtype = (string)($s['destination_type'] ?? '');
        if ($dtype !== '' && !array_key_exists($dtype, AchievementCatalog::DESTINATION_TYPES)) {
            $dtype = '';
        }
        $clean[] = [
            'name'             => mb_substr(trim((string)($s['name'] ?? '')) ?: 'Titik ' . ($i + 1), 0, 120),
            'kind'             => $kind,
            'lat'              => $lat,
            'lng'              => $lng,
            'stay_min'         => max(0, min(1440, (int)($s['stay_min'] ?? 0))),
            'note'             => mb_substr(trim((string)($s['note'] ?? '')), 0, 300),
            'destination_type' => $dtype,
            'leg_distance'     => isset($s['leg_distance']) ? max(0, (int)$s['leg_distance']) : null,
            'leg_duration'     => isset($s['leg_duration']) ? max(0, (int)$s['leg_duration']) : null,
        ];
    }

    $route  = $in['route'] ?? null;
    $coords = null;
    if (is_array($route) && is_array($route['coords'] ?? null)) {
        if (count($route['coords']) > MAX_ROUTE_POINTS) {
            fail('Garis rute terlalu detail.', 413);
        }
        $pts = [];
        foreach ($route['coords'] as $p) {
            if (!is_array($p) || count($p) < 2 || !is_numeric($p[0]) || !is_numeric($p[1])) {
                fail('Garis rute tidak valid.', 422);
            }
            $pts[] = [round((float)$p[0], 5), round((float)$p[1], 5)];
        }
        $coords = json_encode($pts);
    }

    $pdo = db();
    $pdo->beginTransaction();
    try {
        q('DELETE FROM tour_stops WHERE tour_id = ?', [$tourId]);
        foreach ($clean as $i => $s) {
            q(
                'INSERT INTO tour_stops (tour_id, seq, name, kind, lat, lng, stay_min, note, destination_type, leg_distance, leg_duration)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [$tourId, $i, $s['name'], $s['kind'], $s['lat'], $s['lng'], $s['stay_min'], $s['note'], $s['destination_type'], $s['leg_distance'], $s['leg_duration']]
            );
        }
        q(
            'UPDATE tours SET depart_at = ?, route_coords = ?, route_distance = ?, route_duration = ? WHERE id = ?',
            [
                $depart,
                $coords,
                $coords ? max(0, (int)($route['distance'] ?? 0)) : null,
                $coords ? max(0, (int)($route['duration'] ?? 0)) : null,
                $tourId,
            ]
        );
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }

    $tour = q('SELECT * FROM tours WHERE id = ?', [$tourId])->fetch();
    json_out(route_payload($tour));
}
