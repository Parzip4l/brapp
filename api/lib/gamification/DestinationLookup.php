<?php
declare(strict_types=1);

/**
 * Deteksi kunjungan destinasi & titik singgah wilayah SEPENUHNYA OTOMATIS dari jejak GPS.
 *
 * Aturan kunjungan (bukan sekadar lewat ngebut):
 * - Destinasi: GPS berada dalam radius spot (400-1200 m) DAN (menetap >= 120 detik ATAU melambat < 20 km/jam ATAU titik akhir tour).
 * - Wilayah (Kota/Kab): titik awal/akhir tour, titik singgah rute yang dicapai GPS, ATAU titik dwell (menetap/melambat >= 180 detik).
 */
final class DestinationLookup
{
    public const DEST_MIN_DWELL_S     = 120; // 2 menit
    public const DEST_SLOW_MS         = 5.6; // ~20 km/jam
    public const REGION_MIN_DWELL_S   = 180; // 3 menit
    public const REGION_DWELL_RAD_M   = 350.0;
    public const STOP_VISIT_RADIUS_M  = 400.0;

    private static ?array $catalog = null;

    public static function catalog(): array
    {
        if (self::$catalog === null) {
            $raw = file_get_contents(__DIR__ . '/data/destinations_id.json');
            $data = json_decode($raw ?: '{}', true) ?: [];
            self::$catalog = $data['destinations'] ?? [];
        }
        return self::$catalog;
    }

    /**
     * Deteksi destinasi unik yang benar-benar dikunjungi dari titik GPS mentah + tour_stops bertag.
     *
     * @param array<int, array> $pts Baris mentah positions (lat, lng, speed, recorded_at)
     * @param array<int, array> $stops Baris tour_stops (name, destination_type, lat, lng)
     * @return array<int, array{uid: string, name: string, type: string, lat: float, lng: float}>
     */
    public static function detectVisitedDestinations(array $pts, array $stops): array
    {
        if (!$pts) {
            return [];
        }

        // Gabungkan kandidat destinasi: katalog populer + tour_stops yang diberi destination_type.
        $candidates = [];
        foreach (self::catalog() as $c) {
            $candidates[$c['uid']] = [
                'uid'  => $c['uid'],
                'name' => $c['name'],
                'type' => $c['type'],
                'lat'  => (float)$c['lat'],
                'lng'  => (float)$c['lng'],
                'r_m'  => (float)($c['r_m'] ?? 500),
            ];
        }
        foreach ($stops as $s) {
            $dtype = (string)($s['destination_type'] ?? '');
            if ($dtype === '' || !array_key_exists($dtype, AchievementCatalog::DESTINATION_TYPES)) {
                continue;
            }
            $lat  = (float)$s['lat'];
            $lng  = (float)$s['lng'];
            $name = (string)$s['name'];
            $slug = trim((string)preg_replace('/[^a-z0-9]+/', '-', mb_strtolower($name)), '-');
            $uid  = mb_substr(sprintf('spot:%.3f:%.3f:%s', round($lat, 3), round($lng, 3), $slug), 0, 120);
            $candidates[$uid] = [
                'uid'  => $uid,
                'name' => $name,
                'type' => $dtype,
                'lat'  => $lat,
                'lng'  => $lng,
                'r_m'  => self::STOP_VISIT_RADIUS_M,
            ];
        }

        $lastIdx = count($pts) - 1;
        $visited = [];

        foreach ($candidates as $cand) {
            $firstIn = null;
            $lastIn  = null;
            $slowHits = 0;
            $endedHere = false;

            foreach ($pts as $idx => $p) {
                $d = self::distM((float)$p['lat'], (float)$p['lng'], $cand['lat'], $cand['lng']);
                if ($d <= $cand['r_m']) {
                    $t = (int)$p['recorded_at'];
                    if ($firstIn === null) {
                        $firstIn = $t;
                    }
                    $lastIn = $t;
                    $spd = $p['speed'] === null ? null : (float)$p['speed'];
                    if ($spd !== null && $spd <= self::DEST_SLOW_MS) {
                        $slowHits++;
                    }
                    if ($idx === $lastIdx) {
                        $endedHere = true;
                    }
                }
            }

            if ($firstIn === null) {
                continue;
            }
            $dwellS = max(0, ($lastIn ?? $firstIn) - $firstIn);
            // Kunjungan sah jika menetap >= 2 menit, ATAU melambat (< 20 km/j) minimal 2 sampel, ATAU titik akhir tour.
            if ($dwellS >= self::DEST_MIN_DWELL_S || $slowHits >= 2 || $endedHere) {
                $visited[] = [
                    'uid'  => $cand['uid'],
                    'name' => $cand['name'],
                    'type' => $cand['type'],
                    'lat'  => $cand['lat'],
                    'lng'  => $cand['lng'],
                ];
            }
        }

        return $visited;
    }

    /**
     * Ekstrak titik kunjungan wilayah (kota/kabupaten) yang valid dari GPS mentah:
     * hanya titik awal, titik akhir, dan titik tempat rider benar-benar berhenti/melambat >= 3 menit.
     * Wilayah yang sekadar dilewati ngebut di jalan raya TIDAK dimasukkan.
     *
     * @param array<int, array> $pts
     * @return array<int, array{lat: float, lng: float}>
     */
    public static function extractRegionVisitPoints(array $pts): array
    {
        if (!$pts) {
            return [];
        }
        $out = [];
        $first = $pts[0];
        $last  = $pts[count($pts) - 1];
        $out[] = ['lat' => (float)$first['lat'], 'lng' => (float)$first['lng']];
        $out[] = ['lat' => (float)$last['lat'],  'lng' => (float)$last['lng']];

        // Cluster dwell: jika rider berada dalam radius 350 m selama >= 180 detik, catat sebagai titik singgah.
        $anchor = ['lat' => (float)$first['lat'], 'lng' => (float)$first['lng'], 'start' => (int)$first['recorded_at'], 'added' => false];
        for ($i = 1; $i < count($pts); $i++) {
            $lat = (float)$pts[$i]['lat'];
            $lng = (float)$pts[$i]['lng'];
            $t   = (int)$pts[$i]['recorded_at'];
            if (self::distM($anchor['lat'], $anchor['lng'], $lat, $lng) <= self::REGION_DWELL_RAD_M) {
                if (!$anchor['added'] && ($t - $anchor['start']) >= self::REGION_MIN_DWELL_S) {
                    $out[] = ['lat' => $anchor['lat'], 'lng' => $anchor['lng']];
                    $anchor['added'] = true;
                }
            } else {
                $anchor = ['lat' => $lat, 'lng' => $lng, 'start' => $t, 'added' => false];
            }
        }

        return $out;
    }

    private static function distM(float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        $r = deg2rad(1);
        $h = sin(($lat2 - $lat1) * $r / 2) ** 2
           + cos($lat1 * $r) * cos($lat2 * $r) * sin(($lng2 - $lng1) * $r / 2) ** 2;
        return 2 * 6371000.0 * asin(min(1.0, sqrt($h)));
    }
}
