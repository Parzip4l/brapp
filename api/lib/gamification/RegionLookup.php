<?php
declare(strict_types=1);

/**
 * Spatial lookup wilayah administratif Indonesia berbasis dataset JSON lokal
 * (api/lib/gamification/data/regions_id.json).
 * Tidak pernah memanggil reverse geocoding API per GPS point.
 */
final class RegionLookup
{
    private static ?array $dataset = null;

    public static function dataset(): array
    {
        if (self::$dataset === null) {
            $raw = file_get_contents(__DIR__ . '/data/regions_id.json');
            self::$dataset = json_decode($raw ?: '{}', true) ?: [];
        }
        return self::$dataset;
    }

    public static function meta(): array
    {
        $m = self::dataset()['meta'] ?? [];
        return [
            'total_provinces' => max(1, (int)($m['total_provinces'] ?? 38)),
            'total_cities'    => max(1, (int)($m['total_cities'] ?? 514)),
            'total_islands'   => max(1, (int)($m['total_islands'] ?? 7)),
            'version'         => (string)(self::dataset()['version'] ?? '1.0'),
        ];
    }

    public static function islands(): array
    {
        return self::dataset()['islands'] ?? [];
    }

    /**
     * Cari kabupaten/kota terdekat yang masih berada di dalam radius wilayahnya.
     * Mengembalikan null jika titik berada di luar cakupan dataset.
     */
    public static function findRegion(float $lat, float $lng): ?array
    {
        $regions = self::dataset()['regions'] ?? [];
        $best = null;
        $bestKm = PHP_FLOAT_MAX;

        foreach ($regions as $reg) {
            $dKm = self::distKm($lat, $lng, (float)$reg['lat'], (float)$reg['lng']);
            $maxR = (float)($reg['r'] ?? 30);
            if ($dKm <= $maxR && $dKm < $bestKm) {
                $bestKm = $dKm;
                $best = $reg;
            }
        }
        return $best;
    }

    private static function distKm(float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        $r = deg2rad(1);
        $h = sin(($lat2 - $lat1) * $r / 2) ** 2
           + cos($lat1 * $r) * cos($lat2 * $r) * sin(($lng2 - $lng1) * $r / 2) ** 2;
        return 2 * 6371.0 * asin(min(1.0, sqrt($h)));
    }
}
