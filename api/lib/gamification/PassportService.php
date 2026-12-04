<?php
declare(strict_types=1);

/**
 * Digital Touring Passport & Territory Exploration Service (Phase 3).
 * Mengelola wilayah yang dikunjungi, travel stamps, % eksplorasi Indonesia, dan timeline perjalanan.
 */
final class PassportService
{
    /**
     * Evaluasi wilayah yang dikunjungi dari sebuah tour selesai (menggunakan titik singgah
     * dan sampel titik awal/akhir track — membedakan kunjungan nyata vs sekadar lewat).
     *
     * @param array<int, array{0: float, 1: float}> $trackCoords [[lng, lat], ...]
     * @param array<int, array{lat: float, lng: float}> $stops
     */
    public static function recordRegionsFromTour(
        int $userId,
        int $tourId,
        string $tourPublicId,
        array $trackCoords,
        array $stops,
        int $visitedAt,
        bool $silent = false
    ): array {
        // Ambil titik-titik kunjungan: titik awal & akhir track + seluruh titik singgah (stops).
        $samplePoints = [];
        if (count($trackCoords) >= 1) {
            $first = $trackCoords[0];
            $last  = $trackCoords[count($trackCoords) - 1];
            $samplePoints[] = ['lat' => (float)$first[1], 'lng' => (float)$first[0]];
            $samplePoints[] = ['lat' => (float)$last[1],  'lng' => (float)$last[0]];
        }
        foreach ($stops as $s) {
            $samplePoints[] = ['lat' => (float)$s['lat'], 'lng' => (float)$s['lng']];
        }

        // Deduplikasi wilayah unik pada tour ini.
        $foundRegions = [];
        foreach ($samplePoints as $pt) {
            $reg = RegionLookup::findRegion($pt['lat'], $pt['lng']);
            if ($reg) {
                $foundRegions[$reg['id']] = $reg;
            }
        }
        if (!$foundRegions) {
            return ['new_cities' => 0, 'xp_gained' => 0, 'unlocked' => []];
        }

        $stats = AchievementService::ensureStatsRow($userId);
        $newCities = 0;
        $xpGained  = 0;
        $provincesInTour = [];

        foreach ($foundRegions as $reg) {
            $provincesInTour[$reg['province_id']] = true;
            $existing = q(
                'SELECT visit_count FROM rider_visited_regions WHERE user_id = ? AND region_id = ?',
                [$userId, $reg['id']]
            )->fetch();

            if (!$existing) {
                q(
                    'INSERT INTO rider_visited_regions
                     (user_id, region_id, region_name, province_id, province_name, island_code, first_visit_at, last_visit_at, visit_count, source_tour_public_id)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)',
                    [$userId, $reg['id'], $reg['name'], $reg['province_id'], $reg['province'], $reg['island'], $visitedAt, $visitedAt, $tourPublicId]
                );
                $newCities++;
                $xpGained += XpService::grant(
                    $userId,
                    "region:{$userId}:{$reg['id']}",
                    'TerritoryVisited',
                    $reg['id'],
                    AchievementCatalog::XP_REWARDS['visit_new_city'],
                    "Mengunjungi wilayah baru: {$reg['name']}"
                );
            } else {
                q(
                    'UPDATE rider_visited_regions SET last_visit_at = ?, visit_count = visit_count + 1, source_tour_public_id = ?
                     WHERE user_id = ? AND region_id = ?',
                    [max($visitedAt, time()), $tourPublicId, $userId, $reg['id']]
                );
            }

            self::upsertStamp(
                $userId,
                "region:{$reg['id']}",
                'region',
                $reg['name'],
                $reg['id'],
                $reg['province'],
                $reg['island'],
                '',
                (float)$reg['lat'],
                (float)$reg['lng'],
                $visitedAt,
                $tourPublicId
            );
        }

        $totalCities    = (int)q('SELECT COUNT(*) FROM rider_visited_regions WHERE user_id = ?', [$userId])->fetchColumn();
        $totalProvinces = (int)q('SELECT COUNT(DISTINCT province_id) FROM rider_visited_regions WHERE user_id = ?', [$userId])->fetchColumn();
        $totalIslands   = (int)q('SELECT COUNT(DISTINCT island_code) FROM rider_visited_regions WHERE user_id = ?', [$userId])->fetchColumn();

        q(
            'UPDATE rider_statistics SET visited_cities = ?, visited_provinces = ?, visited_islands = ?, updated_at = ? WHERE user_id = ?',
            [$totalCities, $totalProvinces, $totalIslands, time(), $userId]
        );

        $metrics = [
            'visited_cities'  => $totalCities,
            'visited_islands' => $totalIslands,
        ];
        if (count($provincesInTour) >= 2) {
            $metrics['border_crosses'] = 1;
        }

        $unlocked = AchievementEvaluator::evaluateMetrics($userId, $metrics, "territory_tour:{$tourId}:user:{$userId}", $tourPublicId, $visitedAt);
        foreach ($unlocked as $a) {
            $xpGained += (int)$a['xp'];
        }
        XpService::recalculate($userId);

        return ['new_cities' => $newCities, 'xp_gained' => $xpGained, 'unlocked' => $unlocked];
    }

    /** Catat stempel paspor untuk destinasi check-in. */
    public static function recordDestinationStamp(
        int $userId,
        string $destinationUid,
        string $name,
        string $destinationType,
        float $lat,
        float $lng,
        int $visitedAt,
        ?string $tourPublicId
    ): void {
        $reg = RegionLookup::findRegion($lat, $lng);
        self::upsertStamp(
            $userId,
            "dest:{$destinationUid}",
            'destination',
            $name,
            $destinationUid,
            $reg['province'] ?? '',
            $reg['island'] ?? '',
            $destinationType,
            $lat,
            $lng,
            $visitedAt,
            $tourPublicId
        );
    }

    private static function upsertStamp(
        int $userId,
        string $stampKey,
        string $stampType,
        string $label,
        string $refId,
        string $province,
        string $island,
        string $destType,
        float $lat,
        float $lng,
        int $visitedAt,
        ?string $tourPublicId
    ): void {
        $exists = q('SELECT id FROM passport_stamps WHERE user_id = ? AND stamp_key = ?', [$userId, $stampKey])->fetchColumn();
        if ($exists === false) {
            q(
                'INSERT INTO passport_stamps
                 (user_id, stamp_key, stamp_type, label, region_or_dest_id, province_name, island_code, destination_type, lat, lng, first_visit_at, last_visit_at, visit_count, source_tour_public_id)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)',
                [$userId, mb_substr($stampKey, 0, 140), $stampType, mb_substr($label, 0, 120), mb_substr($refId, 0, 120), $province, $island, $destType, $lat, $lng, $visitedAt, $visitedAt, $tourPublicId]
            );
        } else {
            q(
                'UPDATE passport_stamps SET last_visit_at = ?, visit_count = visit_count + 1, source_tour_public_id = ? WHERE id = ?',
                [$visitedAt, $tourPublicId, (int)$exists]
            );
        }
    }

    public static function summary(int $userId): array
    {
        $u = find_user($userId);
        $stats = AchievementService::ensureStatsRow($userId);
        $level = AchievementCatalog::levelInfo((int)$stats['total_xp']);
        $meta  = RegionLookup::meta();
        $unlocked = (int)q('SELECT COUNT(*) FROM rider_achievements WHERE user_id = ?', [$userId])->fetchColumn();
        $stampCount = (int)q('SELECT COUNT(*) FROM passport_stamps WHERE user_id = ?', [$userId])->fetchColumn();

        $visitedProv   = (int)$stats['visited_provinces'];
        $visitedCities = (int)$stats['visited_cities'];
        $visitedIsl    = (int)$stats['visited_islands'];

        $mapPoints = q(
            'SELECT stamp_type, label, province_name, island_code, lat, lng, visit_count, last_visit_at
             FROM passport_stamps
             WHERE user_id = ? AND lat IS NOT NULL AND lng IS NOT NULL
             ORDER BY last_visit_at DESC LIMIT 200',
            [$userId]
        )->fetchAll();

        $provinces = q(
            'SELECT DISTINCT province_name FROM passport_stamps WHERE user_id = ? AND province_name <> \'\' ORDER BY province_name',
            [$userId]
        )->fetchAll(PDO::FETCH_COLUMN);

        return [
            'rider' => public_user($u) + ['member_since' => (int)$u['created_at']],
            'level' => $level,
            'stats' => [
                'total_distance_m'     => (int)$stats['total_distance_m'],
                'completed_tours'      => (int)$stats['completed_tours'],
                'visited_cities'       => $visitedCities,
                'visited_provinces'    => $visitedProv,
                'visited_islands'      => $visitedIsl,
                'visited_destinations' => (int)$stats['visited_destinations'],
                'unlocked_achievements'=> $unlocked,
                'total_stamps'         => $stampCount,
            ],
            'exploration' => [
                'provinces_pct'   => round(min(100, $visitedProv / $meta['total_provinces'] * 100), 1),
                'cities_pct'      => round(min(100, $visitedCities / $meta['total_cities'] * 100), 1),
                'islands_pct'     => round(min(100, $visitedIsl / $meta['total_islands'] * 100), 1),
                'total_provinces' => $meta['total_provinces'],
                'total_cities'    => $meta['total_cities'],
                'total_islands'   => $meta['total_islands'],
                'dataset_version' => $meta['version'],
            ],
            'islands'       => RegionLookup::islands(),
            'provinces'     => $provinces,
            'map_points'    => array_map(fn($p) => [
                'type'        => $p['stamp_type'],
                'label'       => $p['label'],
                'province'    => $p['province_name'],
                'island'      => $p['island_code'],
                'lat'         => (float)$p['lat'],
                'lng'         => (float)$p['lng'],
                'visit_count' => (int)$p['visit_count'],
                'last_visit'  => (int)$p['last_visit_at'],
            ], $mapPoints),
        ];
    }

    public static function stamps(int $userId, array $filters = []): array
    {
        $page   = max(1, (int)($filters['page'] ?? 1));
        $limit  = max(1, min(50, (int)($filters['limit'] ?? 18)));
        $offset = ($page - 1) * $limit;

        $where = ['user_id = ?'];
        $params = [$userId];

        if (!empty($filters['province'])) {
            $where[] = 'province_name = ?';
            $params[] = (string)$filters['province'];
        }
        if (!empty($filters['island'])) {
            $where[] = 'island_code = ?';
            $params[] = (string)$filters['island'];
        }
        if (!empty($filters['type'])) {
            $where[] = 'stamp_type = ?';
            $params[] = (string)$filters['type'];
        }
        if (!empty($filters['year']) && ctype_digit((string)$filters['year'])) {
            $y = (int)$filters['year'];
            $tz = new DateTimeZone((string)config('timezone', 'Asia/Jakarta'));
            $start = (new DateTimeImmutable("{$y}-01-01 00:00:00", $tz))->getTimestamp();
            $end   = (new DateTimeImmutable(($y + 1) . '-01-01 00:00:00', $tz))->getTimestamp();
            $where[] = 'last_visit_at >= ? AND last_visit_at < ?';
            $params[] = $start;
            $params[] = $end;
        }

        $sqlWhere = implode(' AND ', $where);
        $total = (int)q("SELECT COUNT(*) FROM passport_stamps WHERE {$sqlWhere}", $params)->fetchColumn();
        $rows  = q(
            "SELECT * FROM passport_stamps WHERE {$sqlWhere} ORDER BY last_visit_at DESC, id DESC LIMIT {$limit} OFFSET {$offset}",
            $params
        )->fetchAll();

        return [
            'stamps' => array_map(fn($r) => [
                'id'                    => (int)$r['id'],
                'stamp_type'            => $r['stamp_type'],
                'label'                 => $r['label'],
                'province_name'         => $r['province_name'],
                'island_code'           => $r['island_code'],
                'destination_type'      => $r['destination_type'],
                'first_visit_at'        => (int)$r['first_visit_at'],
                'last_visit_at'         => (int)$r['last_visit_at'],
                'visit_count'           => (int)$r['visit_count'],
                'source_tour_public_id' => $r['source_tour_public_id'],
            ], $rows),
            'total'       => $total,
            'page'        => $page,
            'total_pages' => max(1, (int)ceil($total / $limit)),
        ];
    }

    public static function timeline(int $userId, int $page = 1, int $limit = 15): array
    {
        $page   = max(1, $page);
        $limit  = max(1, min(50, $limit));
        $offset = ($page - 1) * $limit;

        $total = (int)q(
            'SELECT COUNT(*) FROM tours t JOIN tour_results r ON r.tour_id = t.id
             WHERE r.user_id = ? AND t.ended_at IS NOT NULL',
            [$userId]
        )->fetchColumn();

        $rows = q(
            "SELECT t.public_id, t.name, t.ended_at, r.distance_m, r.moving_s, r.avg_kmh, r.verification_status
             FROM tours t JOIN tour_results r ON r.tour_id = t.id
             WHERE r.user_id = ? AND t.ended_at IS NOT NULL
             ORDER BY t.ended_at DESC
             LIMIT {$limit} OFFSET {$offset}",
            [$userId]
        )->fetchAll();

        $items = [];
        foreach ($rows as $row) {
            $stamps = q(
                'SELECT label, stamp_type FROM passport_stamps WHERE user_id = ? AND source_tour_public_id = ? ORDER BY id ASC LIMIT 6',
                [$userId, $row['public_id']]
            )->fetchAll();
            $items[] = [
                'tour_id'             => $row['public_id'],
                'name'                => $row['name'],
                'ended_at'            => (int)$row['ended_at'],
                'distance_m'          => (int)$row['distance_m'],
                'moving_s'            => (int)$row['moving_s'],
                'avg_kmh'             => round((float)$row['avg_kmh'], 1),
                'verification_status' => $row['verification_status'] ?? 'verified',
                'stamps'              => $stamps,
            ];
        }

        return [
            'timeline'    => $items,
            'total'       => $total,
            'page'        => $page,
            'total_pages' => max(1, (int)ceil($total / $limit)),
        ];
    }
}
