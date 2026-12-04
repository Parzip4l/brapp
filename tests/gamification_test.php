<?php
declare(strict_types=1);

/**
 * Automated Test Suite — Rider Achievement & Gamification System (Phase 1).
 * Berjalan terhadap SQLite temporer agar tidak menyentuh database lokal/produksi.
 *
 * Jalankan: php tests/gamification_test.php
 */

$tmpDb = sys_get_temp_dir() . '/brapp_gamification_test_' . getmypid() . '.sqlite';
@unlink($tmpDb);

$GLOBALS['BRAPP_CONFIG'] = [
    'db_dsn'        => 'sqlite:' . $tmpDb,
    'db_user'       => null,
    'db_pass'       => null,
    'timezone'      => 'Asia/Jakarta',
    'online_window' => 15,
];

// Minimal bootstrap tanpa membaca api/config.php
function config(string $key, mixed $default = null): mixed { return $GLOBALS['BRAPP_CONFIG'][$key] ?? $default; }
function db(): PDO {
    static $pdo = null;
    if ($pdo === null) {
        $pdo = new PDO(config('db_dsn'), null, null, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]);
        $pdo->exec('PRAGMA foreign_keys = ON;');
    }
    return $pdo;
}
function q(string $sql, array $params = []): PDOStatement {
    $s = db()->prepare($sql);
    $s->execute($params);
    return $s;
}
final class HttpError extends Exception {
    public function __construct(string $message, public int $status = 400) { parent::__construct($message); }
}
function fail(string $message, int $status = 400): never { throw new HttpError($message, $status); }

require __DIR__ . '/../api/lib/gamification/Catalog.php';
require __DIR__ . '/../api/lib/gamification/XpService.php';
require __DIR__ . '/../api/lib/gamification/Evaluator.php';
require __DIR__ . '/../api/lib/gamification/AntiCheat.php';
require __DIR__ . '/../api/lib/gamification/DestinationLookup.php';
require __DIR__ . '/../api/lib/gamification/RegionLookup.php';
require __DIR__ . '/../api/lib/gamification/PassportService.php';
require __DIR__ . '/../api/lib/gamification/AchievementService.php';

function find_user(int $id): array { return q('SELECT * FROM users WHERE id = ?', [$id])->fetch(); }
function public_user(array $u): array {
    return ['id' => (int)$u['id'], 'name' => $u['name'], 'bike_name' => $u['bike_name'], 'bike_type' => $u['bike_type'], 'bike_color' => $u['bike_color'], 'plate' => $u['plate'], 'icon_url' => $u['icon_url']];
}

db()->exec(file_get_contents(__DIR__ . '/../database/schema.sqlite.sql'));

$passed = 0;
function check(bool $cond, string $label): void {
    global $passed;
    if (!$cond) {
        fwrite(STDERR, "[FAIL] {$label}\n");
        exit(1);
    }
    $passed++;
    echo "[PASS] {$label}\n";
}

try {
    // 1. Catalog integrity
    $all = AchievementCatalog::all();
    check(count(AchievementCatalog::categories()) === 8, 'Catalog has 8 main categories');
    check(count(AchievementCatalog::tiers()) === 5, 'Catalog has 5 tiers');
    check(count($all) === 52, 'Catalog has 52 total achievements (40 main + 12 special)');
    check(count(AchievementCatalog::levelThresholds()) === 50, 'Catalog has 50 individual level thresholds');
    check(count(AchievementCatalog::ranks()) === 7, 'Catalog has 7 global rider ranks');
    check($all['special.road_storyteller']['status'] === 'unavailable', 'Road Storyteller is marked unavailable');

    // 2. Level & Rank math
    check(AchievementCatalog::levelInfo(0)['level'] === 1 && AchievementCatalog::levelInfo(0)['rank_code'] === 'rookie_rider', '0 XP = Lv 1 Rookie Rider');
    check(AchievementCatalog::levelInfo(1000)['level'] === 6 && AchievementCatalog::levelInfo(1000)['rank_code'] === 'street_rider', '1.000 XP = Lv 6 Street Rider');
    check(AchievementCatalog::levelInfo(3000)['level'] === 11 && AchievementCatalog::levelInfo(3000)['rank_code'] === 'road_explorer', '3.000 XP = Lv 11 Road Explorer');
    check(AchievementCatalog::levelInfo(7500)['level'] === 21 && AchievementCatalog::levelInfo(7500)['rank_code'] === 'road_warrior', '7.500 XP = Lv 21 Road Warrior');
    check(AchievementCatalog::levelInfo(15000)['level'] === 31 && AchievementCatalog::levelInfo(15000)['rank_code'] === 'veteran_rider', '15.000 XP = Lv 31 Veteran Rider');
    check(AchievementCatalog::levelInfo(30000)['level'] === 41 && AchievementCatalog::levelInfo(30000)['rank_code'] === 'road_master', '30.000 XP = Lv 41 Road Master');
    check(AchievementCatalog::levelInfo(50000)['level'] === 50 && AchievementCatalog::levelInfo(50000)['rank_code'] === 'legendary_rider', '50.000 XP = Lv 50 Legendary Rider');

    // Setup 2 test riders
    $t0 = 1764547200; // 2025-12-01 UTC
    q('INSERT INTO users (email, password_hash, name, created_at) VALUES (?, ?, ?, ?)', ['r1@test.local', 'x', 'Rider 1', $t0]);
    $u1 = (int)db()->lastInsertId();
    q('INSERT INTO users (email, password_hash, name, created_at) VALUES (?, ?, ?, ?)', ['r2@test.local', 'x', 'Rider 2', $t0]);
    $u2 = (int)db()->lastInsertId();

    // 3. Anti-cheat: flagged ride (>160 km/h) earns 0 XP & 0 badges
    q('INSERT INTO tours (public_id, name, invite_code, owner_id, created_at, ended_at) VALUES (?, ?, ?, ?, ?, ?)', ['tourflag0001', 'Flagged Ride', 'FLG001', $u1, $t0, $t0 + 1000]);
    $tidFlag = (int)db()->lastInsertId();
    q('INSERT INTO tour_results (tour_id, user_id, distance_m, moving_s, avg_kmh, max_kmh, first_at, last_at, track) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [$tidFlag, $u1, 200000, 3600, 200.0, 220.0, $t0, $t0 + 3600, '[]']);
    $resFlag = AchievementService::onTourFinished($tidFlag, false);
    check($resFlag['processed'] === 0, 'Flagged ride (>160 km/h) excluded from evaluation');
    $stFlag = q('SELECT verification_status FROM tour_results WHERE tour_id = ? AND user_id = ?', [$tidFlag, $u1])->fetchColumn();
    check($stFlag === 'flagged', 'Flagged ride status persisted as flagged');

    // 4. Solo touring (550 km): multi-tier unlock (mileage.bronze + mileage.silver) + explorer.bronze + loyalty.bronze + first_ride + solo_adventurer + founding_rider
    q('INSERT INTO tours (public_id, name, invite_code, owner_id, created_at, ended_at) VALUES (?, ?, ?, ?, ?, ?)', ['toursolo0001', 'Solo 550km', 'SLO001', $u1, $t0, $t0 + 36000]);
    $tidSolo = (int)db()->lastInsertId();
    q('INSERT INTO tour_results (tour_id, user_id, distance_m, moving_s, avg_kmh, max_kmh, first_at, last_at, track) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [$tidSolo, $u1, 550000, 36000, 55.0, 88.0, $t0, $t0 + 36000, '[]']);
    $resSolo = AchievementService::onTourFinished($tidSolo, false);
    check($resSolo['processed'] === 1 && $resSolo['unlocked'] >= 7, 'Solo 550km unlocks multi-tier mileage + explorer + loyalty + solo + first_ride + founding');

    $u1Codes = q('SELECT achievement_code FROM rider_achievements WHERE user_id = ?', [$u1])->fetchAll(PDO::FETCH_COLUMN);
    check(in_array('mileage.bronze', $u1Codes, true) && in_array('mileage.silver', $u1Codes, true), 'Multi-tier unlock: mileage.bronze and mileage.silver both unlocked');
    check(!in_array('mileage.gold', $u1Codes, true), 'mileage.gold (2000km) NOT unlocked at 550km');
    check(in_array('special.solo_adventurer', $u1Codes, true), 'special.solo_adventurer unlocked on solo tour');
    check(in_array('special.first_ride', $u1Codes, true), 'special.first_ride unlocked on first tour');
    check(in_array('special.founding_rider', $u1Codes, true), 'special.founding_rider unlocked for user ID <= 1000');

    // 5. Idempotency: re-running onTourFinished does NOT duplicate badges or XP
    $xpBefore = (int)q('SELECT total_xp FROM rider_statistics WHERE user_id = ?', [$u1])->fetchColumn();
    $resDup = AchievementService::onTourFinished($tidSolo, false);
    $xpAfter = (int)q('SELECT total_xp FROM rider_statistics WHERE user_id = ?', [$u1])->fetchColumn();
    check($resDup['processed'] === 0 && $xpBefore === $xpAfter, 'Duplicate event processing is idempotent (no duplicate XP/badges)');

    // 6. Consolidated notification created
    $notifs = AchievementService::notifications($u1);
    check($notifs['unread_count'] === 1, 'Multiple unlocks from 1 event consolidated into 1 notification');

    // 7. Group ride (2 riders, same month -> active_months stays 1 for u1; organizer gets captain.bronze + brotherhood.bronze)
    q('INSERT INTO tours (public_id, name, invite_code, owner_id, created_at, ended_at) VALUES (?, ?, ?, ?, ?, ?)', ['tourgrp00001', 'Group Ride', 'GRP001', $u1, $t0 + 86400, $t0 + 90000]);
    $tidGrp = (int)db()->lastInsertId();
    q('INSERT INTO tour_results (tour_id, user_id, distance_m, moving_s, avg_kmh, max_kmh, first_at, last_at, track) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [$tidGrp, $u1, 60000, 3600, 60.0, 80.0, $t0 + 86400, $t0 + 90000, '[]']);
    q('INSERT INTO tour_results (tour_id, user_id, distance_m, moving_s, avg_kmh, max_kmh, first_at, last_at, track) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [$tidGrp, $u2, 60000, 3600, 60.0, 80.0, $t0 + 86400, $t0 + 90000, '[]']);
    AchievementService::onTourFinished($tidGrp, true);

    $u1Stats = q('SELECT * FROM rider_statistics WHERE user_id = ?', [$u1])->fetch();
    $u1Codes = q('SELECT achievement_code FROM rider_achievements WHERE user_id = ?', [$u1])->fetchAll(PDO::FETCH_COLUMN);
    check((int)$u1Stats['active_months'] === 1, 'Same-month touring counted once in rider_active_months');
    check(in_array('brotherhood.bronze', $u1Codes, true) && in_array('captain.bronze', $u1Codes, true), 'Group ride unlocks brotherhood.bronze and captain.bronze for organizer');
    $u2Codes = q('SELECT achievement_code FROM rider_achievements WHERE user_id = ?', [$u2])->fetchAll(PDO::FETCH_COLUMN);
    check(in_array('brotherhood.bronze', $u2Codes, true) && !in_array('captain.bronze', $u2Codes, true), 'Non-organizer gets brotherhood.bronze but NOT captain.bronze');

    // 8. Featured badges validation
    $threw = false;
    try { AchievementService::updateFeatured($u1, ['mileage.gold']); } catch (HttpError $e) { $threw = $e->status === 422; }
    check($threw, 'Cannot set locked badge as featured');
    $sum = AchievementService::updateFeatured($u1, ['mileage.silver', 'brotherhood.bronze', 'special.first_ride']);
    check(count($sum['featured_badges']) === 3, 'Can set up to 3 unlocked badges as featured');

    // 9. Phase 2: Safety Checklist counted once on qualifying tour finish (+20 XP)
    q('INSERT INTO tours (public_id, name, invite_code, owner_id, created_at, ended_at) VALUES (?, ?, ?, ?, ?, ?)', ['tourchk00001', 'Checklist Ride', 'CHK001', $u1, $t0 + 200000, $t0 + 204000]);
    $tidChk = (int)db()->lastInsertId();
    q('INSERT INTO tour_safety_checklists (tour_id, user_id, items_json, completed_at, counted_at) VALUES (?, ?, ?, ?, NULL)',
        [$tidChk, $u1, json_encode(array_keys(AchievementCatalog::SAFETY_CHECKLIST_ITEMS)), $t0 + 199000]);
    q('INSERT INTO tour_results (tour_id, user_id, distance_m, moving_s, avg_kmh, max_kmh, first_at, last_at, track) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [$tidChk, $u1, 20000, 1200, 60.0, 75.0, $t0 + 200000, $t0 + 201200, '[]']);
    AchievementService::onTourFinished($tidChk, true);
    $chkCount = (int)q('SELECT completed_checklists FROM rider_statistics WHERE user_id = ?', [$u1])->fetchColumn();
    check($chkCount === 1, 'Safety checklist counted on qualifying tour finish');

    // 10. Phase 2: Destination check-in deduplication + Destination Collector + Mountain Hunter + Camping Rider
    $d1 = AchievementService::onDestinationVisited($u1, 'spot:-6.700:107.000:puncak', 'Puncak Pass', 'mountain', -6.7, 107.0, 'tourchk00001', true);
    check($d1['is_new'] === true && $d1['xp_gained'] === 25, 'New destination check-in grants +25 XP');
    $d1Dup = AchievementService::onDestinationVisited($u1, 'spot:-6.700:107.000:puncak', 'Puncak Pass', 'mountain', -6.7, 107.0, 'tourchk00001', true);
    check($d1Dup['is_new'] === false && $d1Dup['xp_gained'] === 0, 'Duplicate destination check-in is prevented');
    for ($i = 2; $i <= 5; $i++) {
        AchievementService::onDestinationVisited($u1, "spot:-6.70{$i}:107.000:gunung{$i}", "Gunung {$i}", 'mountain', -6.7, 107.0, 'tourchk00001', true);
    }
    AchievementService::onDestinationVisited($u1, 'spot:-6.800:107.500:camp', 'Ranca Upas', 'camping', -6.8, 107.5, 'tourchk00001', true);
    $u1Codes = q('SELECT achievement_code FROM rider_achievements WHERE user_id = ?', [$u1])->fetchAll(PDO::FETCH_COLUMN);
    check(in_array('destination.bronze', $u1Codes, true), '5 unique destinations unlocks destination.bronze');
    check(in_array('special.mountain_hunter', $u1Codes, true), '5 mountain check-ins unlocks special.mountain_hunter');
    check(in_array('special.camping_rider', $u1Codes, true), 'Camping check-in unlocks special.camping_rider');

    // 11. Phase 2: Helping Hand on SOS resolved
    AchievementService::onSosHelped($u2, 99, 'tourgrp00001', true);
    $u2Codes = q('SELECT achievement_code FROM rider_achievements WHERE user_id = ?', [$u2])->fetchAll(PDO::FETCH_COLUMN);
    check(in_array('special.helping_hand', $u2Codes, true), 'SOS helper unlocks special.helping_hand');

    // 12. Phase 2: Public Rider Showcase privacy check
    q('INSERT INTO users (email, password_hash, name, created_at) VALUES (?, ?, ?, ?)', ['stranger@test.local', 'x', 'Stranger', $t0]);
    $u3 = (int)db()->lastInsertId();
    q('INSERT INTO tour_members (tour_id, user_id, joined_at) VALUES (?, ?, ?), (?, ?, ?)', [$tidGrp, $u1, $t0, $tidGrp, $u2, $t0]);
    $sc = AchievementService::publicShowcase($u2, $u1);
    check($sc['rider']['name'] === 'Rider 1' && !isset($sc['rider']['email']), 'Tour companion can view public showcase without sensitive email');
    $denied = false;
    try { AchievementService::publicShowcase($u3, $u1); } catch (HttpError $e) { $denied = $e->status === 403; }
    check($denied, 'Stranger without shared tour cannot view rider showcase (403)');

    // 13. Phase 3: RegionLookup + Territory Hunter + Border Crosser + Island Hopper + Passport Summary/Stamps/Timeline
    $jkt = RegionLookup::findRegion(-6.1754, 106.8272);
    $bdg = RegionLookup::findRegion(-6.9175, 107.6191);
    $dps = RegionLookup::findRegion(-8.6705, 115.2126);
    check($jkt && $jkt['name'] === 'Jakarta' && $bdg && $bdg['name'] === 'Bandung' && $dps && $dps['island'] === 'bali_nustra', 'RegionLookup resolves Jakarta, Bandung, and Denpasar');

    // Tour lintas provinsi (Jakarta -> Bogor -> Bandung = 3 kota, 2 provinsi -> Territory Hunter Bronze + Border Crosser)
    q('INSERT INTO tours (public_id, name, invite_code, owner_id, created_at, ended_at) VALUES (?, ?, ?, ?, ?, ?)', ['tourjktbdg01', 'Jakarta Bandung', 'JKTBDG', $u1, $t0 + 300000, $t0 + 315000]);
    $tidJb = (int)db()->lastInsertId();
    q('INSERT INTO tour_stops (tour_id, seq, name, kind, lat, lng) VALUES (?, 0, ?, ?, ?, ?), (?, 1, ?, ?, ?, ?), (?, 2, ?, ?, ?, ?)',
        [$tidJb, 'Monas', 'start', -6.1754, 106.8272, $tidJb, 'Bogor', 'rest', -6.5971, 106.8060, $tidJb, 'Bandung', 'finish', -6.9175, 107.6191]);
    q('INSERT INTO tour_results (tour_id, user_id, distance_m, moving_s, avg_kmh, max_kmh, first_at, last_at, track) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [$tidJb, $u1, 178000, 14400, 44.5, 80.0, $t0 + 300000, $t0 + 314400, json_encode([[106.8272, -6.1754], [107.6191, -6.9175]])]);
    AchievementService::onTourFinished($tidJb, true);

    $u1Codes = q('SELECT achievement_code FROM rider_achievements WHERE user_id = ?', [$u1])->fetchAll(PDO::FETCH_COLUMN);
    check(in_array('territory.bronze', $u1Codes, true), '3 unique cities unlocks territory.bronze (Local Explorer)');
    check(in_array('special.border_crosser', $u1Codes, true), 'Cross-province tour unlocks special.border_crosser');

    // Tour di Bali -> Island Hopper (2 pulau berbeda: jawa + bali_nustra)
    q('INSERT INTO tours (public_id, name, invite_code, owner_id, created_at, ended_at) VALUES (?, ?, ?, ?, ?, ?)', ['tourbali0001', 'Bali Loop', 'BALI01', $u1, $t0 + 400000, $t0 + 410000]);
    $tidBali = (int)db()->lastInsertId();
    q('INSERT INTO tour_results (tour_id, user_id, distance_m, moving_s, avg_kmh, max_kmh, first_at, last_at, track) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [$tidBali, $u1, 45000, 3600, 45.0, 70.0, $t0 + 400000, $t0 + 403600, json_encode([[115.2126, -8.6705], [115.3255, -8.5441]])]);
    AchievementService::onTourFinished($tidBali, true);

    $u1Codes = q('SELECT achievement_code FROM rider_achievements WHERE user_id = ?', [$u1])->fetchAll(PDO::FETCH_COLUMN);
    check(in_array('special.island_hopper', $u1Codes, true), 'Visiting 2 islands unlocks special.island_hopper');

    $pass = PassportService::summary($u1);
    check($pass['stats']['visited_cities'] >= 4 && $pass['stats']['visited_islands'] === 2, 'Passport summary counts visited cities & islands accurately');
    check($pass['exploration']['total_provinces'] === 38 && $pass['exploration']['provinces_pct'] > 0, 'Passport computes Indonesia exploration % from reference dataset');
    $stamps = PassportService::stamps($u1, ['island' => 'bali_nustra']);
    check($stamps['total'] >= 1, 'Passport stamps filter by island works');
    $tl = PassportService::timeline($u1, 1, 10);
    check($tl['total'] >= 4 && count($tl['timeline']) >= 4, 'Passport timeline returns completed tours');

    // 14. Anti-Fake GPS detection
    $realPts = [];
    for ($i = 0; $i < 12; $i++) {
        $realPts[] = [
            'lat' => -6.2000 + $i * 0.002,
            'lng' => 106.8000,
            'speed' => 12.0 + ($i % 4) * 1.3,
            'accuracy' => 4.2 + ($i % 5) * 1.7,
            'altitude' => 25.0 + $i * 0.4,
            'motion' => 0.85 + ($i % 3) * 0.3,
            'recorded_at' => $t0 + $i * 15,
        ];
    }
    $acReal = AntiCheat::analyze($realPts, 48.0);
    check($acReal['status'] === 'verified' && $acReal['score'] < 40, 'Real motorcycle GPS with fluctuating accuracy & vibration is verified');

    $fakePts = [];
    for ($i = 0; $i < 12; $i++) {
        $fakePts[] = [
            'lat' => -6.2000 + $i * 0.002,
            'lng' => 106.8000,
            'speed' => 16.67,   // constant synthetic speed
            'accuracy' => 5.0,  // constant synthetic accuracy
            'altitude' => 0.0,
            'motion' => 0.01,   // phone sitting motionless on desk!
            'recorded_at' => $t0 + $i * 15,
        ];
    }
    $acFake = AntiCheat::analyze($fakePts, 60.0);
    check($acFake['status'] === 'rejected' && $acFake['score'] >= 70 && in_array('stationary_motion', $acFake['flags'], true) && in_array('constant_accuracy', $acFake['flags'], true), 'Fake GPS (constant accuracy + constant speed + motionless phone) is rejected');

    // 15. GPS-only Destination Visit Detection (passing fast vs dwelling >= 2 min)
    $passFast = [
        ['lat' => -6.6900, 'lng' => 106.9958, 'speed' => 18.0, 'recorded_at' => $t0],
        ['lat' => -6.7019, 'lng' => 106.9958, 'speed' => 19.0, 'recorded_at' => $t0 + 15], // single fast point at Puncak Pass
        ['lat' => -6.7150, 'lng' => 106.9958, 'speed' => 18.0, 'recorded_at' => $t0 + 30],
    ];
    $visFast = DestinationLookup::detectVisitedDestinations($passFast, []);
    check(count($visFast) === 0, 'Speeding past Puncak Pass without slowing/stopping is NOT counted as a visit');

    $dwellPuncak = [
        ['lat' => -6.6900, 'lng' => 106.9958, 'speed' => 15.0, 'recorded_at' => $t0],
        ['lat' => -6.7019, 'lng' => 106.9958, 'speed' => 2.0,  'recorded_at' => $t0 + 60],
        ['lat' => -6.7020, 'lng' => 106.9959, 'speed' => 0.0,  'recorded_at' => $t0 + 200], // dwelled > 2 min at Puncak Pass
        ['lat' => -6.7150, 'lng' => 106.9958, 'speed' => 14.0, 'recorded_at' => $t0 + 300],
    ];
    $visDwell = DestinationLookup::detectVisitedDestinations($dwellPuncak, []);
    check(count($visDwell) === 1 && $visDwell[0]['uid'] === 'id:puncak-pass', 'Dwelling >= 2 min at Puncak Pass automatically records destination visit');

    echo "\nALL {$passed} GAMIFICATION TESTS PASSED!\n";
} finally {
    @unlink($tmpDb);
}
