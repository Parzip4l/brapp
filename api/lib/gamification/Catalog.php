<?php
declare(strict_types=1);

/**
 * Centralized, source-controlled Achievement & Gamification Catalog.
 * Seluruh 8 kategori, 5 tier, 40 badge utama, 12 special badge, 50 level, 7 rank,
 * dan aturan XP didefinisikan di sini sebagai single source of truth (tanpa admin panel).
 */
final class AchievementCatalog
{
    public const RULE_VERSION = '1.0';

    // Threshold kualifikasi (anti-farming & anti-cheat)
    public const MIN_TOURING_DISTANCE_M = 5000;   // 5 km minimal untuk qualifying touring
    public const MIN_TOURING_MOVING_S   = 300;    // 5 menit bergerak
    public const MAX_PLAUSIBLE_AVG_KMH  = 160.0;  // rata-rata > 160 km/j ditandai flagged
    public const MIN_GROUP_RIDERS       = 2;      // minimal 2 rider terverifikasi untuk Brotherhood/Captain
    public const UNITY_RIDE_MIN_RIDERS  = 20;     // minimal 20 rider untuk special Unity Ride
    public const FOUNDING_RIDER_MAX_ID  = 1000;   // 1.000 pengguna pertama
    public const CHECKIN_GEOFENCE_M     = 500;    // radius geofence check-in destinasi (meter)

    public const DESTINATION_TYPES = [
        'mountain'      => 'Gunung / Dataran Tinggi',
        'beach'         => 'Pantai / Pesisir',
        'camping'       => 'Camping Ground',
        'waterfall'     => 'Air Terjun',
        'landmark'      => 'Landmark',
        'historical'    => 'Situs Sejarah',
        'attraction'    => 'Objek Wisata',
        'lake'          => 'Danau / Waduk',
        'meeting_point' => 'Titik Kumpul Komunitas',
        'other'         => 'Destinasi Lainnya',
    ];

    public const SAFETY_CHECKLIST_ITEMS = [
        'tire_condition'   => 'Kondisi ban layak jalan',
        'tire_pressure'    => 'Tekanan angin ban sesuai',
        'brakes'           => 'Rem depan & belakang berfungsi baik',
        'lights'           => 'Lampu utama, rem, dan sein menyala',
        'fuel_battery'     => 'Bahan bakar / daya kendaraan cukup',
        'helmet'           => 'Helm SNI terpasang dengan benar',
        'jacket'           => 'Jaket riding siap dipakai',
        'gloves'           => 'Sarung tangan riding siap',
        'documents'        => 'SIM & STNK dibawa',
        'rider_condition'  => 'Kondisi fisik fit & tidak mengantuk',
        'emergency_contact'=> 'Kontak darurat / SOS siap digunakan',
    ];

    public const XP_REWARDS = [
        'completed_touring'     => 100,
        'visit_new_city'        => 50,
        'visit_new_destination' => 25,
        'completed_group_ride'  => 75,
        'organized_touring'     => 150,
        'valid_safety_checklist'=> 20,
        'tier_bronze'           => 50,
        'tier_silver'           => 100,
        'tier_gold'             => 250,
        'tier_platinum'         => 500,
        'tier_legendary'        => 1000,
        'special_default'       => 200,
    ];

    public static function tiers(): array
    {
        return [
            'bronze'    => ['code' => 'bronze',    'level' => 1, 'roman' => 'I',   'label' => 'Bronze',    'color' => '#B77C49', 'classification' => 'Beginner',    'xp' => 50],
            'silver'    => ['code' => 'silver',    'level' => 2, 'roman' => 'II',  'label' => 'Silver',    'color' => '#A8B2C1', 'classification' => 'Experienced', 'xp' => 100],
            'gold'      => ['code' => 'gold',      'level' => 3, 'roman' => 'III', 'label' => 'Gold',      'color' => '#D4AF37', 'classification' => 'Advanced',    'xp' => 250],
            'platinum'  => ['code' => 'platinum',  'level' => 4, 'roman' => 'IV',  'label' => 'Platinum',  'color' => '#62B4C8', 'classification' => 'Expert',      'xp' => 500],
            'legendary' => ['code' => 'legendary', 'level' => 5, 'roman' => 'V',   'label' => 'Legendary', 'color' => '#A477E5', 'classification' => 'Legend',      'xp' => 1000],
        ];
    }

    public static function categories(): array
    {
        return [
            'mileage'     => ['code' => 'mileage',     'name' => 'Mileage Master',        'description' => 'Total jarak tempuh terverifikasi selama touring.',                  'metric' => 'total_distance_m',      'unit' => 'km',       'unit_divisor' => 1000, 'symbol' => 'speedo',   'order' => 1],
            'explorer'    => ['code' => 'explorer',    'name' => 'The Explorer',          'description' => 'Total perjalanan touring yang diselesaikan dan terverifikasi.',      'metric' => 'completed_tours',       'unit' => 'touring',  'unit_divisor' => 1,    'symbol' => 'compass',  'order' => 2],
            'territory'   => ['code' => 'territory',   'name' => 'Territory Hunter',      'description' => 'Jumlah kabupaten/kota unik yang berhasil dikunjungi.',              'metric' => 'visited_cities',        'unit' => 'kota',     'unit_divisor' => 1,    'symbol' => 'pin',      'order' => 3],
            'brotherhood' => ['code' => 'brotherhood', 'name' => 'Brotherhood',           'description' => 'Partisipasi dalam group ride bersama rombongan terverifikasi.',      'metric' => 'completed_group_rides', 'unit' => 'group ride','unit_divisor' => 1,   'symbol' => 'group',    'order' => 4],
            'captain'     => ['code' => 'captain',     'name' => 'Ride Captain',          'description' => 'Total touring selesai yang kamu selenggarakan sebagai ketua.',       'metric' => 'organized_tours',       'unit' => 'event',    'unit_divisor' => 1,    'symbol' => 'flag',     'order' => 5],
            'destination' => ['code' => 'destination', 'name' => 'Destination Collector', 'description' => 'Jumlah destinasi unik yang berhasil kamu check-in.',                'metric' => 'visited_destinations',  'unit' => 'destinasi','unit_divisor' => 1,    'symbol' => 'mountain', 'order' => 6],
            'safety'      => ['code' => 'safety',      'name' => 'Responsible Rider',     'description' => 'Kebiasaan menyelesaikan pre-ride safety checklist sebelum jalan.',  'metric' => 'completed_checklists',  'unit' => 'checklist','unit_divisor' => 1,    'symbol' => 'shield',   'order' => 7],
            'loyalty'     => ['code' => 'loyalty',     'name' => 'Riding Loyalty',        'description' => 'Jumlah bulan unik aktif melakukan qualifying ride.',                'metric' => 'active_months',         'unit' => 'bulan',    'unit_divisor' => 1,    'symbol' => 'wheel',    'order' => 8],
        ];
    }

    /** Seluruh 52 achievement (40 main + 12 special), diindeks berdasarkan stable code. */
    public static function all(): array
    {
        static $cache = null;
        if ($cache !== null) {
            return $cache;
        }

        $tiers = self::tiers();
        $list = [];

        $mainSpecs = [
            'mileage' => [
                ['bronze',    'Road Rookie',          100_000,    'Tempuh total jarak touring terverifikasi 100 km.'],
                ['silver',    'Road Wanderer',        500_000,    'Tempuh total jarak touring terverifikasi 500 km.'],
                ['gold',      'Road Warrior',         2_000_000,  'Tempuh total jarak touring terverifikasi 2.000 km.'],
                ['platinum',  'Highway Master',       10_000_000, 'Tempuh total jarak touring terverifikasi 10.000 km.'],
                ['legendary', 'Road Legend',          50_000_000, 'Tempuh total jarak touring terverifikasi 50.000 km.'],
            ],
            'explorer' => [
                ['bronze',    'First Explorer',       1,   'Selesaikan 1 touring terverifikasi.'],
                ['silver',    'Weekend Explorer',     5,   'Selesaikan 5 touring terverifikasi.'],
                ['gold',      'Adventure Seeker',     15,  'Selesaikan 15 touring terverifikasi.'],
                ['platinum',  'Expedition Master',    50,  'Selesaikan 50 touring terverifikasi.'],
                ['legendary', 'Endless Explorer',     100, 'Selesaikan 100 touring terverifikasi.'],
            ],
            'territory' => [
                ['bronze',    'Local Explorer',       3,   'Kunjungi 3 kabupaten/kota unik.'],
                ['silver',    'City Hopper',          10,  'Kunjungi 10 kabupaten/kota unik.'],
                ['gold',      'Territory Hunter',     25,  'Kunjungi 25 kabupaten/kota unik.'],
                ['platinum',  'Archipelago Explorer', 50,  'Kunjungi 50 kabupaten/kota unik.'],
                ['legendary', 'Nusantara Conqueror',  100, 'Kunjungi 100 kabupaten/kota unik.'],
            ],
            'brotherhood' => [
                ['bronze',    'Riding Buddy',         1,  'Ikuti 1 group ride yang selesai dan terverifikasi.'],
                ['silver',    'Road Companion',       5,  'Ikuti 5 group ride yang selesai dan terverifikasi.'],
                ['gold',      'Brotherhood Rider',    15, 'Ikuti 15 group ride yang selesai dan terverifikasi.'],
                ['platinum',  'Unity Rider',          30, 'Ikuti 30 group ride yang selesai dan terverifikasi.'],
                ['legendary', 'Brotherhood Legend',   75, 'Ikuti 75 group ride yang selesai dan terverifikasi.'],
            ],
            'captain' => [
                ['bronze',    'Ride Initiator',       1,  'Selenggarakan 1 touring selesai bersama rombongan.'],
                ['silver',    'Road Coordinator',     5,  'Selenggarakan 5 touring selesai bersama rombongan.'],
                ['gold',      'Ride Leader',          10, 'Selenggarakan 10 touring selesai bersama rombongan.'],
                ['platinum',  'Road Captain',         25, 'Selenggarakan 25 touring selesai bersama rombongan.'],
                ['legendary', 'Legendary Captain',    50, 'Selenggarakan 50 touring selesai bersama rombongan.'],
            ],
            'destination' => [
                ['bronze',    'Spot Finder',          5,   'Check-in di 5 destinasi unik.'],
                ['silver',    'Destination Seeker',   15,  'Check-in di 15 destinasi unik.'],
                ['gold',      'Hidden Gem Hunter',    30,  'Check-in di 30 destinasi unik.'],
                ['platinum',  'Destination Master',   75,  'Check-in di 75 destinasi unik.'],
                ['legendary', 'World Wanderer',       150, 'Check-in di 150 destinasi unik.'],
            ],
            'safety' => [
                ['bronze',    'Safety First',         5,   'Selesaikan 5 pre-ride safety checklist pada touring valid.'],
                ['silver',    'Smart Rider',          15,  'Selesaikan 15 pre-ride safety checklist pada touring valid.'],
                ['gold',      'Safety Guardian',      30,  'Selesaikan 30 pre-ride safety checklist pada touring valid.'],
                ['platinum',  'Safety Ambassador',    75,  'Selesaikan 75 pre-ride safety checklist pada touring valid.'],
                ['legendary', 'Guardian of the Road', 150, 'Selesaikan 150 pre-ride safety checklist pada touring valid.'],
            ],
            'loyalty' => [
                ['bronze',    'Active Rider',         1,  'Aktif melakukan qualifying ride di 1 bulan unik.'],
                ['silver',    'Passionate Rider',     3,  'Aktif melakukan qualifying ride di 3 bulan unik.'],
                ['gold',      'Dedicated Rider',      6,  'Aktif melakukan qualifying ride di 6 bulan unik.'],
                ['platinum',  'True Rider',           12, 'Aktif melakukan qualifying ride di 12 bulan unik.'],
                ['legendary', 'Born to Ride',         24, 'Aktif melakukan qualifying ride di 24 bulan unik.'],
            ],
        ];

        $cats = self::categories();
        foreach ($mainSpecs as $catCode => $rows) {
            $cat = $cats[$catCode];
            foreach ($rows as [$tierCode, $name, $target, $desc]) {
                $t = $tiers[$tierCode];
                $code = "{$catCode}.{$tierCode}";
                $list[$code] = [
                    'code'         => $code,
                    'type'         => 'main',
                    'category'     => $catCode,
                    'tier'         => $tierCode,
                    'level'        => $t['level'],
                    'rarity'       => $t['label'],
                    'color'        => $t['color'],
                    'symbol'       => $cat['symbol'],
                    'name'         => $name,
                    'description'  => $desc,
                    'metric'       => $cat['metric'],
                    'target'       => $target,
                    'unit'         => $cat['unit'],
                    'unit_divisor' => $cat['unit_divisor'],
                    'xp'           => $t['xp'],
                    'visibility'   => 'public',
                    'status'       => 'active',
                    'rule_version' => self::RULE_VERSION,
                ];
            }
        }

        // 12 Special & Exclusive Achievements
        $specials = [
            ['special.first_ride',        'First Ride',        'Menyelesaikan touring pertama yang terverifikasi.',                  'completed_tours', 1,  200, '#D4AF37', 'flag',     'active'],
            ['special.island_hopper',     'Island Hopper',     'Mengunjungi minimal 2 pulau berbeda.',                               'visited_islands', 2,  350, '#62B4C8', 'compass',  'active'],
            ['special.mountain_hunter',   'Mountain Hunter',   'Mengunjungi 5 destinasi pegunungan.',                                'mountain_visits', 5,  300, '#B77C49', 'mountain', 'active'],
            ['special.coastal_rider',     'Coastal Rider',     'Mengunjungi 5 destinasi pantai.',                                    'coastal_visits',  5,  300, '#62B4C8', 'pin',      'active'],
            ['special.camping_rider',     'Camping Rider',     'Menyelesaikan touring dengan aktivitas camping terverifikasi.',      'camping_visits',  1,  250, '#46B47A', 'mountain', 'active'],
            ['special.solo_adventurer',   'Solo Adventurer',   'Menyelesaikan solo touring pertama yang terverifikasi.',             'solo_tours',      1,  200, '#A8B2C1', 'compass',  'active'],
            ['special.unity_ride',        'Unity Ride',        'Menyelesaikan group ride dengan minimal 20 rider terverifikasi.',    'unity_rides',     1,  500, '#A477E5', 'group',    'active'],
            ['special.founding_rider',    'Founding Rider',    'Termasuk 1.000 pengguna pertama Brendy App.',                        'founding_rider',  1,  250, '#D4AF37', 'shield',   'active'],
            ['special.road_storyteller',  'Road Storyteller',  'Membuat 10 jurnal perjalanan yang memenuhi syarat (segera hadir).',  'travel_journals', 10, 300, '#8F99A3', 'flag',     'unavailable'],
            ['special.border_crosser',    'Border Crosser',    'Menyelesaikan touring lintas provinsi.',                             'border_crosses',  1,  350, '#62B4C8', 'speedo',   'active'],
            ['special.helping_hand',      'Helping Hand',      'Memberikan bantuan SOS terverifikasi kepada rider lain.',            'sos_helped',      1,  300, '#E0452B', 'shield',   'active'],
            ['special.anniversary_rider', 'Anniversary Rider', 'Satu tahun bergabung bersama Brendy App.',                           'anniversary',     1,  250, '#A477E5', 'wheel',    'active'],
        ];

        foreach ($specials as [$code, $name, $desc, $metric, $target, $xp, $color, $symbol, $status]) {
            $list[$code] = [
                'code'         => $code,
                'type'         => 'special',
                'category'     => 'special',
                'tier'         => 'special',
                'level'        => 0,
                'rarity'       => 'Special',
                'color'        => $color,
                'symbol'       => $symbol,
                'name'         => $name,
                'description'  => $desc,
                'metric'       => $metric,
                'target'       => $target,
                'unit'         => '',
                'unit_divisor' => 1,
                'xp'           => $xp,
                'visibility'   => 'public',
                'status'       => $status,
                'rule_version' => self::RULE_VERSION,
            ];
        }

        $cache = $list;
        return $cache;
    }

    public static function get(string $code): ?array
    {
        return self::all()[$code] ?? null;
    }

    public static function byCategory(string $category): array
    {
        return array_values(array_filter(self::all(), fn($a) => $a['category'] === $category));
    }

    public static function ranks(): array
    {
        return [
            ['code' => 'rookie_rider',    'name' => 'Rookie Rider',    'min_level' => 1,  'max_level' => 5,  'min_xp' => 0,     'max_xp' => 999],
            ['code' => 'street_rider',    'name' => 'Street Rider',    'min_level' => 6,  'max_level' => 10, 'min_xp' => 1000,  'max_xp' => 2999],
            ['code' => 'road_explorer',   'name' => 'Road Explorer',   'min_level' => 11, 'max_level' => 20, 'min_xp' => 3000,  'max_xp' => 7499],
            ['code' => 'road_warrior',    'name' => 'Road Warrior',    'min_level' => 21, 'max_level' => 30, 'min_xp' => 7500,  'max_xp' => 14999],
            ['code' => 'veteran_rider',   'name' => 'Veteran Rider',   'min_level' => 31, 'max_level' => 40, 'min_xp' => 15000, 'max_xp' => 29999],
            ['code' => 'road_master',     'name' => 'Road Master',     'min_level' => 41, 'max_level' => 49, 'min_xp' => 30000, 'max_xp' => 49999],
            ['code' => 'legendary_rider', 'name' => 'Legendary Rider', 'min_level' => 50, 'max_level' => 50, 'min_xp' => 50000, 'max_xp' => null],
        ];
    }

    /**
     * Threshold XP minimum untuk setiap level 1..50 (selaras tepat dengan batas rank).
     * Level 1 = 0, Level 6 = 1.000, Level 11 = 3.000, Level 21 = 7.500,
     * Level 31 = 15.000, Level 41 = 30.000, Level 50 = 50.000.
     */
    public static function levelThresholds(): array
    {
        static $thresholds = null;
        if ($thresholds !== null) {
            return $thresholds;
        }
        $thresholds = [];
        // Level 1..5: 0..999 (step 200)
        for ($l = 1; $l <= 5; $l++) {
            $thresholds[$l] = ($l - 1) * 200;
        }
        // Level 6..10: 1000..2999 (step 400)
        for ($l = 6; $l <= 10; $l++) {
            $thresholds[$l] = 1000 + ($l - 6) * 400;
        }
        // Level 11..20: 3000..7499 (step 450)
        for ($l = 11; $l <= 20; $l++) {
            $thresholds[$l] = 3000 + ($l - 11) * 450;
        }
        // Level 21..30: 7500..14999 (step 750)
        for ($l = 21; $l <= 30; $l++) {
            $thresholds[$l] = 7500 + ($l - 21) * 750;
        }
        // Level 31..40: 15000..29999 (step 1500)
        for ($l = 31; $l <= 40; $l++) {
            $thresholds[$l] = 15000 + ($l - 31) * 1500;
        }
        // Level 41..49: 30000..49999 (step ~2222)
        for ($l = 41; $l <= 49; $l++) {
            $thresholds[$l] = 30000 + (int)round(($l - 41) * (20000 / 9));
        }
        // Level 50: 50000+
        $thresholds[50] = 50000;
        return $thresholds;
    }

    public static function levelInfo(int $totalXp): array
    {
        $xp = max(0, $totalXp);
        $thresholds = self::levelThresholds();
        $level = 1;
        for ($l = 50; $l >= 1; $l--) {
            if ($xp >= $thresholds[$l]) {
                $level = $l;
                break;
            }
        }

        $rank = self::ranks()[0];
        foreach (self::ranks() as $r) {
            if ($level >= $r['min_level'] && $level <= $r['max_level']) {
                $rank = $r;
                break;
            }
        }

        $curMin  = $thresholds[$level];
        $nextMin = $level < 50 ? $thresholds[$level + 1] : null;
        $progressPct = $nextMin === null
            ? 100.0
            : round(min(100, max(0, (($xp - $curMin) / max(1, $nextMin - $curMin)) * 100)), 1);

        return [
            'level'         => $level,
            'rank_code'     => $rank['code'],
            'rank_name'     => $rank['name'],
            'total_xp'      => $xp,
            'level_min_xp'  => $curMin,
            'next_level_xp' => $nextMin,
            'xp_to_next'    => $nextMin === null ? 0 : max(0, $nextMin - $xp),
            'progress_pct'  => $progressPct,
        ];
    }
}
