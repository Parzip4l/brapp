<?php
declare(strict_types=1);

/**
 * Orkestrasi utama Rider Achievement & Gamification System.
 * Idempoten, atomik per rider, dan terpisah dari polling GPS live.
 */
final class AchievementService
{
    public static function ensureStatsRow(int $userId): array
    {
        $row = q('SELECT * FROM rider_statistics WHERE user_id = ?', [$userId])->fetch();
        if (!$row) {
            q(
                'INSERT INTO rider_statistics (user_id, total_xp, level, rank_code, updated_at) VALUES (?, 0, 1, ?, ?)',
                [$userId, 'rookie_rider', time()]
            );
            $row = q('SELECT * FROM rider_statistics WHERE user_id = ?', [$userId])->fetch();
        }
        return $row;
    }

    /** Validasi anti-cheat untuk 1 baris tour_results (menghormati hasil AntiCheat::analyze jika sudah flagged/rejected). */
    public static function classifyResult(array $r): string
    {
        $existing = (string)($r['verification_status'] ?? 'verified');
        if ($existing === 'rejected' || $existing === 'flagged') {
            return $existing;
        }
        $dist   = (int)($r['distance_m'] ?? 0);
        $moving = (int)($r['moving_s'] ?? 0);
        $avg    = (float)($r['avg_kmh'] ?? 0);

        if ($dist <= 0 || $moving <= 0) {
            return 'rejected';
        }
        if ($avg > AchievementCatalog::MAX_PLAUSIBLE_AVG_KMH) {
            return 'flagged';
        }
        return 'verified';
    }

    /**
     * Evaluasi pencapaian saat sebuah tour selesai (dipanggil dari tours_finish atau CLI backfill).
     * Idempoten: aman dipanggil ulang tanpa menggandakan statistik, badge, atau XP.
     *
     * @param array<int, array{destinations?: array, region_points?: array}> $gpsContext Deteksi otomatis dari positions mentah per user_id
     */
    public static function onTourFinished(int $tourId, bool $silent = false, array $gpsContext = []): array
    {
        $tour = q('SELECT * FROM tours WHERE id = ?', [$tourId])->fetch();
        if (!$tour || $tour['ended_at'] === null) {
            return ['processed' => 0, 'unlocked' => 0];
        }

        $results = q('SELECT * FROM tour_results WHERE tour_id = ?', [$tourId])->fetchAll();
        if (!$results) {
            return ['processed' => 0, 'unlocked' => 0];
        }

        // Langkah 1: klasifikasi verifikasi tiap rider (anti-cheat).
        $verified = [];
        foreach ($results as $r) {
            $status = self::classifyResult($r);
            if (($r['verification_status'] ?? 'verified') !== $status) {
                q(
                    'UPDATE tour_results SET verification_status = ? WHERE tour_id = ? AND user_id = ?',
                    [$status, $tourId, $r['user_id']]
                );
            }
            if ($status === 'verified') {
                $verified[] = $r;
            }
        }

        if (!$verified) {
            return ['processed' => 0, 'unlocked' => 0];
        }

        $qualifyingRiders = array_values(array_filter($verified, fn($r) =>
            (int)$r['distance_m'] >= AchievementCatalog::MIN_TOURING_DISTANCE_M
            && (int)$r['moving_s'] >= AchievementCatalog::MIN_TOURING_MOVING_S
        ));
        $verifiedCount = count($qualifyingRiders);
        $isGroupRide   = $verifiedCount >= AchievementCatalog::MIN_GROUP_RIDERS;
        $isUnityRide   = $verifiedCount >= AchievementCatalog::UNITY_RIDE_MIN_RIDERS;
        $isSoloRide    = $verifiedCount === 1;
        $tz            = new DateTimeZone((string)config('timezone', 'Asia/Jakarta'));
        $tourPublicId  = (string)$tour['public_id'];
        $tourEndedAt   = (int)$tour['ended_at'];
        $ownerId       = (int)$tour['owner_id'];

        $processedCount = 0;
        $totalUnlocked  = 0;

        foreach ($verified as $r) {
            $uid      = (int)$r['user_id'];
            $eventKey = "tour_completed:{$tourId}:user:{$uid}";

            $pdo = db();
            $inTx = $pdo->inTransaction();
            if (!$inTx) {
                $pdo->beginTransaction();
            }
            try {
                if (q('SELECT 1 FROM processed_domain_events WHERE event_key = ?', [$eventKey])->fetchColumn() !== false) {
                    if (!$inTx) {
                        $pdo->commit();
                    }
                    continue;
                }

                $stats = self::ensureStatsRow($uid);
                $prevLevel = (int)$stats['level'];
                $prevRank  = (string)$stats['rank_code'];

                $dist   = (int)$r['distance_m'];
                $moving = (int)$r['moving_s'];
                $isQualifyingTour = $dist >= AchievementCatalog::MIN_TOURING_DISTANCE_M
                    && $moving >= AchievementCatalog::MIN_TOURING_MOVING_S;
                $isOrganizer = $ownerId === $uid && $isQualifyingTour && $isGroupRide;

                // Catat domain event sebagai sudah diproses (idempotency guard).
                q(
                    'INSERT INTO processed_domain_events (event_key, event_type, user_id, processed_at) VALUES (?, ?, ?, ?)',
                    [$eventKey, 'TouringCompleted', $uid, time()]
                );

                // Update statistik inkremental.
                $newDist = (int)$stats['total_distance_m'] + $dist;
                $newTours = (int)$stats['completed_tours'] + ($isQualifyingTour ? 1 : 0);
                $newGroup = (int)$stats['completed_group_rides'] + ($isQualifyingTour && $isGroupRide ? 1 : 0);
                $newOrg   = (int)$stats['organized_tours'] + ($isOrganizer ? 1 : 0);

                // Bulan aktif unik (timezone konsisten).
                $ts = $r['first_at'] !== null ? (int)$r['first_at'] : $tourEndedAt;
                $ym = (new DateTimeImmutable('@' . $ts))->setTimezone($tz)->format('Y-m');
                if ($isQualifyingTour) {
                    $hasMonth = q('SELECT 1 FROM rider_active_months WHERE user_id = ? AND ym = ?', [$uid, $ym])->fetchColumn();
                    if ($hasMonth === false) {
                        q(
                            'INSERT INTO rider_active_months (user_id, ym, first_tour_id, created_at) VALUES (?, ?, ?, ?)',
                            [$uid, $ym, $tourId, time()]
                        );
                    }
                }
                $activeMonths = (int)q('SELECT COUNT(*) FROM rider_active_months WHERE user_id = ?', [$uid])->fetchColumn();

                // Hitung pre-ride safety checklist (maks 1 per qualifying tour per rider).
                $countedChecklist = false;
                if ($isQualifyingTour) {
                    $chk = q('SELECT completed_at, counted_at FROM tour_safety_checklists WHERE tour_id = ? AND user_id = ?', [$tourId, $uid])->fetch();
                    if ($chk && $chk['counted_at'] === null) {
                        q('UPDATE tour_safety_checklists SET counted_at = ? WHERE tour_id = ? AND user_id = ?', [time(), $tourId, $uid]);
                        $countedChecklist = true;
                    }
                }
                $newChecklists = (int)$stats['completed_checklists'] + ($countedChecklist ? 1 : 0);

                q(
                    'UPDATE rider_statistics
                     SET total_distance_m = ?, completed_tours = ?, completed_group_rides = ?, organized_tours = ?, active_months = ?, completed_checklists = ?, updated_at = ?
                     WHERE user_id = ?',
                    [$newDist, $newTours, $newGroup, $newOrg, $activeMonths, $newChecklists, time(), $uid]
                );

                // XP aktivitas terverifikasi (stacked rewards eksplisit, masing-masing idempoten).
                $xpGained = 0;
                if ($isQualifyingTour) {
                    $xpGained += XpService::grant(
                        $uid,
                        "tour:{$tourId}:user:{$uid}:completed_touring",
                        'TouringCompleted',
                        $tourPublicId,
                        AchievementCatalog::XP_REWARDS['completed_touring'],
                        "Menyelesaikan touring {$tour['name']}"
                    );
                    if ($isGroupRide) {
                        $xpGained += XpService::grant(
                            $uid,
                            "tour:{$tourId}:user:{$uid}:completed_group_ride",
                            'GroupRideCompleted',
                            $tourPublicId,
                            AchievementCatalog::XP_REWARDS['completed_group_ride'],
                            "Group ride {$tour['name']}"
                        );
                    }
                    if ($isOrganizer) {
                        $xpGained += XpService::grant(
                            $uid,
                            "tour:{$tourId}:user:{$uid}:organized_touring",
                            'TouringEventOrganized',
                            $tourPublicId,
                            AchievementCatalog::XP_REWARDS['organized_touring'],
                            "Menyelenggarakan touring {$tour['name']}"
                        );
                    }
                    if ($countedChecklist) {
                        $xpGained += XpService::grant(
                            $uid,
                            "tour:{$tourId}:user:{$uid}:safety_checklist",
                            'SafetyChecklistCompleted',
                            $tourPublicId,
                            AchievementCatalog::XP_REWARDS['valid_safety_checklist'],
                            "Safety checklist sebelum touring {$tour['name']}"
                        );
                    }
                }

                // Evaluasi hanya metric yang berubah pada event ini.
                $metrics = [
                    'total_distance_m'      => $newDist,
                    'completed_tours'       => $newTours,
                    'completed_group_rides' => $newGroup,
                    'organized_tours'       => $newOrg,
                    'active_months'         => $activeMonths,
                    'completed_checklists'  => $newChecklists,
                ];
                if ($isQualifyingTour && $isSoloRide) {
                    $metrics['solo_tours'] = 1;
                }
                if ($isQualifyingTour && $isUnityRide) {
                    $metrics['unity_rides'] = 1;
                }
                if ($uid <= AchievementCatalog::FOUNDING_RIDER_MAX_ID) {
                    $metrics['founding_rider'] = 1;
                }

                $unlocked = AchievementEvaluator::evaluateMetrics($uid, $metrics, $eventKey, $tourPublicId, $tourEndedAt);
                foreach ($unlocked as $a) {
                    $xpGained += (int)$a['xp'];
                }

                // Evaluasi destinasi & wilayah administratif OTOMATIS dari jejak GPS (tanpa check-in manual).
                if ($isQualifyingTour && class_exists('PassportService')) {
                    $ctx = $gpsContext[$uid] ?? [];
                    // 1. Destinasi otomatis dari GPS dwell/slow-down (katalog populer + tour_stops bertag)
                    foreach ($ctx['destinations'] ?? [] as $dest) {
                        $dRes = self::onDestinationVisited(
                            $uid,
                            (string)$dest['uid'],
                            (string)$dest['name'],
                            (string)$dest['type'],
                            (float)$dest['lat'],
                            (float)$dest['lng'],
                            $tourPublicId,
                            true // notifikasi digabung jadi 1 di akhir event tour ini
                        );
                        $xpGained += (int)$dRes['xp_gained'];
                        foreach ($dRes['unlocked'] as $da) {
                            $unlocked[] = $da;
                        }
                    }

                    // 2. Wilayah administratif dari titik dwell GPS (bukan sekadar melintas) + titik awal/akhir
                    $regionPoints = $ctx['region_points'] ?? null;
                    if ($regionPoints !== null) {
                        $trackCoords = [];
                        $tourStops = $regionPoints;
                    } else {
                        $trackCoords = json_decode((string)($r['track'] ?? '[]'), true) ?: [];
                        $tourStops = q('SELECT lat, lng FROM tour_stops WHERE tour_id = ? ORDER BY seq', [$tourId])->fetchAll();
                    }
                    $regRes = PassportService::recordRegionsFromTour($uid, $tourId, $tourPublicId, $trackCoords, $tourStops, $tourEndedAt, $silent);
                    $xpGained += (int)$regRes['xp_gained'];
                    foreach ($regRes['unlocked'] as $ra) {
                        $unlocked[] = $ra;
                    }
                }

                $levelInfo = XpService::recalculate($uid);
                $leveledUp = $levelInfo['level'] > $prevLevel;
                $rankUp    = $levelInfo['rank_code'] !== $prevRank;

                if (!$silent && ($unlocked || $leveledUp)) {
                    self::dispatchConsolidatedNotification($uid, $unlocked, $levelInfo, $leveledUp, $rankUp, $xpGained, $tourPublicId);
                }

                if (!$inTx) {
                    $pdo->commit();
                }
                $processedCount++;
                $totalUnlocked += count($unlocked);
            } catch (Throwable $e) {
                if (!$inTx && $pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                throw $e;
            }
        }

        return ['processed' => $processedCount, 'unlocked' => $totalUnlocked];
    }

    /** Evaluasi badge berbasis akun (Founding Rider & Anniversary Rider) secara idempoten. */
    public static function ensureAccountBadges(int $userId, bool $silent = false): array
    {
        $u = q('SELECT id, created_at FROM users WHERE id = ?', [$userId])->fetch();
        if (!$u) {
            return [];
        }
        $stats = self::ensureStatsRow($userId);
        $prevLevel = (int)$stats['level'];
        $prevRank  = (string)$stats['rank_code'];

        $metrics = [];
        if ($userId <= AchievementCatalog::FOUNDING_RIDER_MAX_ID) {
            $metrics['founding_rider'] = 1;
        }
        if ((int)$u['created_at'] > 0 && time() - (int)$u['created_at'] >= 365 * 86400) {
            $metrics['anniversary'] = 1;
        }
        if (!$metrics) {
            return [];
        }

        $unlocked = AchievementEvaluator::evaluateMetrics($userId, $metrics, "account_check:{$userId}");
        if (!$unlocked) {
            return [];
        }
        $levelInfo = XpService::recalculate($userId);
        $xpGained  = array_sum(array_map(fn($a) => (int)$a['xp'], $unlocked));
        if (!$silent) {
            self::dispatchConsolidatedNotification(
                $userId,
                $unlocked,
                $levelInfo,
                $levelInfo['level'] > $prevLevel,
                $levelInfo['rank_code'] !== $prevRank,
                $xpGained,
                null
            );
        }
        return $unlocked;
    }

    private static function dispatchConsolidatedNotification(
        int $userId,
        array $unlocked,
        array $levelInfo,
        bool $leveledUp,
        bool $rankUp,
        int $xpGained,
        ?string $tourPublicId
    ): void {
        $count = count($unlocked);
        if ($count === 1) {
            $a = $unlocked[0];
            $title = "Badge baru: {$a['name']}";
            $body  = "{$a['rarity']} · +{$xpGained} XP" . ($leveledUp ? " · Naik ke Level {$levelInfo['level']}" : '');
            $deep  = "#/pencapaian/{$a['code']}";
            $kind  = 'achievement_unlocked';
        } elseif ($count > 1) {
            $names = implode(', ', array_slice(array_map(fn($a) => $a['name'], $unlocked), 0, 2));
            $more  = $count > 2 ? ' +' . ($count - 2) . ' lainnya' : '';
            $title = "{$count} badge baru terbuka!";
            $body  = "{$names}{$more} · +{$xpGained} XP" . ($leveledUp ? " · Level {$levelInfo['level']}" : '');
            $deep  = '#/pencapaian';
            $kind  = 'achievement_unlocked';
        } else {
            $title = $rankUp ? "Rank baru: {$levelInfo['rank_name']}!" : "Naik ke Level {$levelInfo['level']}!";
            $body  = "Total {$levelInfo['total_xp']} XP · {$levelInfo['rank_name']}";
            $deep  = '#/pencapaian';
            $kind  = $rankUp ? 'rank_up' : 'level_up';
        }

        $payload = [
            'unlocked'   => array_map(fn($a) => [
                'code'   => $a['code'],
                'name'   => $a['name'],
                'rarity' => $a['rarity'],
                'tier'   => $a['tier'],
                'color'  => $a['color'],
                'symbol' => $a['symbol'],
                'xp'     => $a['xp'],
            ], $unlocked),
            'xp_gained'  => $xpGained,
            'level'      => $levelInfo['level'],
            'rank_name'  => $levelInfo['rank_name'],
            'leveled_up' => $leveledUp,
            'rank_up'    => $rankUp,
            'tour_id'    => $tourPublicId,
        ];

        q(
            'INSERT INTO rider_notifications (user_id, kind, title, body, payload_json, deep_link, read_at, created_at)
             VALUES (?, ?, ?, ?, ?, ?, NULL, ?)',
            [$userId, $kind, mb_substr($title, 0, 140), mb_substr($body, 0, 300), json_encode($payload, JSON_UNESCAPED_UNICODE), $deep, time()]
        );
    }

    /** Gabungkan definisi katalog dengan progress & status unlock milik rider. */
    private static function hydrateForUser(int $userId): array
    {
        $stats = self::ensureStatsRow($userId);

        $unlockedRows = q('SELECT * FROM rider_achievements WHERE user_id = ?', [$userId])->fetchAll();
        $unlockedMap = [];
        foreach ($unlockedRows as $u) {
            $unlockedMap[$u['achievement_code']] = $u;
        }

        $progRows = q('SELECT achievement_code, current_value FROM rider_achievement_progress WHERE user_id = ?', [$userId])->fetchAll();
        $progMap = [];
        foreach ($progRows as $p) {
            $progMap[$p['achievement_code']] = (int)$p['current_value'];
        }

        $items = [];
        foreach (AchievementCatalog::all() as $code => $ach) {
            $u = $unlockedMap[$code] ?? null;
            $metricVal = isset($stats[$ach['metric']]) ? (int)$stats[$ach['metric']] : 0;
            $cur = max($progMap[$code] ?? 0, $metricVal);
            if ($u) {
                $cur = max($cur, (int)$ach['target']);
            }
            $pct = (int)$ach['target'] > 0
                ? round(min(100, ($cur / (int)$ach['target']) * 100), 1)
                : 0.0;

            $items[$code] = $ach + [
                'unlocked'              => $u !== null,
                'unlocked_at'           => $u ? (int)$u['unlocked_at'] : null,
                'source_tour_public_id' => $u ? $u['source_tour_public_id'] : null,
                'current_value'         => $cur,
                'progress_pct'          => $u ? 100.0 : $pct,
            ];
        }

        return ['stats' => $stats, 'items' => $items];
    }

    public static function summary(int $userId): array
    {
        self::ensureAccountBadges($userId, false);
        ['stats' => $stats, 'items' => $items] = self::hydrateForUser($userId);

        $levelInfo = AchievementCatalog::levelInfo((int)$stats['total_xp']);
        $allList   = array_values($items);
        $activeAll = array_values(array_filter($allList, fn($a) => $a['status'] === 'active'));
        $unlocked  = array_values(array_filter($allList, fn($a) => $a['unlocked']));

        usort($unlocked, fn($a, $b) => ($b['unlocked_at'] ?? 0) <=> ($a['unlocked_at'] ?? 0));
        $recent = array_slice($unlocked, 0, 5);

        $featuredCodes = json_decode((string)$stats['featured_badges'], true) ?: [];
        $featured = [];
        foreach ($featuredCodes as $c) {
            if (isset($items[$c]) && $items[$c]['unlocked']) {
                $featured[] = $items[$c];
            }
        }
        if (!$featured && $unlocked) {
            $featured = array_slice($unlocked, 0, 3);
        }

        // Ringkasan per kategori + next milestones.
        $categories = [];
        $nextMilestones = [];
        foreach (AchievementCatalog::categories() as $catCode => $cat) {
            $catItems = array_values(array_filter($allList, fn($a) => $a['category'] === $catCode));
            $catUnlocked = array_values(array_filter($catItems, fn($a) => $a['unlocked']));
            $currentTier = $catUnlocked ? end($catUnlocked)['tier'] : null;
            $nextItem = null;
            foreach ($catItems as $it) {
                if (!$it['unlocked']) {
                    $nextItem = $it;
                    break;
                }
            }
            if ($nextItem) {
                $nextMilestones[] = $nextItem;
            }
            $categories[] = $cat + [
                'current_value'  => (int)($stats[$cat['metric']] ?? 0),
                'current_tier'   => $currentTier,
                'unlocked_count' => count($catUnlocked),
                'total_count'    => count($catItems),
                'next'           => $nextItem,
            ];
        }

        // Urutkan next milestones dari progress tertinggi dulu.
        usort($nextMilestones, fn($a, $b) => $b['progress_pct'] <=> $a['progress_pct']);

        return [
            'level'              => $levelInfo,
            'unlocked_count'     => count($unlocked),
            'total_count'        => count($activeAll),
            'catalog_total'      => count($allList),
            'completion_pct'     => count($activeAll) ? round(count($unlocked) / count($activeAll) * 100, 1) : 0.0,
            'featured_badges'    => $featured,
            'featured_codes'     => array_map(fn($a) => $a['code'], $featured),
            'recent_unlocked'    => $recent,
            'next_milestones'    => array_slice($nextMilestones, 0, 4),
            'categories'         => $categories,
        ];
    }

    public static function collection(int $userId, array $filters = []): array
    {
        self::ensureAccountBadges($userId, false);
        ['items' => $items] = self::hydrateForUser($userId);
        $list = array_values($items);

        $status   = (string)($filters['status'] ?? 'all');
        $category = (string)($filters['category'] ?? '');
        $tier     = (string)($filters['tier'] ?? '');
        $type     = (string)($filters['type'] ?? '');

        $list = array_values(array_filter($list, function ($a) use ($status, $category, $tier, $type) {
            if ($status === 'unlocked' && !$a['unlocked']) return false;
            if ($status === 'locked' && $a['unlocked']) return false;
            if ($status === 'in_progress' && ($a['unlocked'] || $a['current_value'] <= 0)) return false;
            if ($category !== '' && $a['category'] !== $category) return false;
            if ($tier !== '' && $a['tier'] !== $tier) return false;
            if ($type !== '' && $a['type'] !== $type) return false;
            return true;
        }));

        return [
            'achievements' => $list,
            'total'        => count($list),
        ];
    }

    public static function detail(int $userId, string $code): array
    {
        self::ensureAccountBadges($userId, false);
        ['items' => $items] = self::hydrateForUser($userId);
        if (!isset($items[$code])) {
            fail('Achievement tidak ditemukan.', 404);
        }
        $item = $items[$code];
        $tour = null;
        if (!empty($item['source_tour_public_id'])) {
            $t = q('SELECT public_id, name, ended_at FROM tours WHERE public_id = ?', [$item['source_tour_public_id']])->fetch();
            if ($t) {
                $tour = ['id' => $t['public_id'], 'name' => $t['name'], 'ended_at' => (int)$t['ended_at']];
            }
        }
        return ['achievement' => $item, 'related_tour' => $tour];
    }

    public static function categoryDetail(int $userId, string $catCode): array
    {
        $cats = AchievementCatalog::categories();
        if (!isset($cats[$catCode])) {
            fail('Kategori achievement tidak ditemukan.', 404);
        }
        self::ensureAccountBadges($userId, false);
        ['stats' => $stats, 'items' => $items] = self::hydrateForUser($userId);
        $cat = $cats[$catCode];
        $tiers = array_values(array_filter($items, fn($a) => $a['category'] === $catCode));
        $unlocked = array_values(array_filter($tiers, fn($a) => $a['unlocked']));

        return [
            'category' => $cat + [
                'current_value'  => (int)($stats[$cat['metric']] ?? 0),
                'current_tier'   => $unlocked ? end($unlocked)['tier'] : null,
                'unlocked_count' => count($unlocked),
                'total_count'    => count($tiers),
            ],
            'tiers' => $tiers,
        ];
    }

    public static function updateFeatured(int $userId, array $codes): array
    {
        self::ensureStatsRow($userId);
        $clean = array_values(array_unique(array_map('strval', $codes)));
        if (count($clean) > 3) {
            fail('Maksimal 3 featured badges.', 422);
        }
        foreach ($clean as $c) {
            $ok = q('SELECT 1 FROM rider_achievements WHERE user_id = ? AND achievement_code = ?', [$userId, $c])->fetchColumn();
            if ($ok === false) {
                fail('Hanya badge yang sudah terbuka yang bisa dijadikan featured.', 422);
            }
        }
        q('UPDATE rider_statistics SET featured_badges = ?, updated_at = ? WHERE user_id = ?', [json_encode($clean), time(), $userId]);
        return self::summary($userId);
    }

    public static function notifications(int $userId, int $page = 1, int $limit = 20): array
    {
        $page   = max(1, $page);
        $limit  = max(1, min(50, $limit));
        $offset = ($page - 1) * $limit;

        $unread = (int)q('SELECT COUNT(*) FROM rider_notifications WHERE user_id = ? AND read_at IS NULL', [$userId])->fetchColumn();
        $total  = (int)q('SELECT COUNT(*) FROM rider_notifications WHERE user_id = ?', [$userId])->fetchColumn();
        $rows   = q(
            "SELECT * FROM rider_notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT {$limit} OFFSET {$offset}",
            [$userId]
        )->fetchAll();

        return [
            'unread_count'  => $unread,
            'total'         => $total,
            'page'          => $page,
            'total_pages'   => max(1, (int)ceil($total / $limit)),
            'notifications' => array_map(fn($r) => [
                'id'         => (int)$r['id'],
                'kind'       => $r['kind'],
                'title'      => $r['title'],
                'body'       => $r['body'],
                'payload'    => $r['payload_json'] ? json_decode($r['payload_json'], true) : null,
                'deep_link'  => $r['deep_link'],
                'read'       => $r['read_at'] !== null,
                'created_at' => (int)$r['created_at'],
            ], $rows),
        ];
    }

    public static function markNotificationsRead(int $userId, ?array $ids = null): array
    {
        $now = time();
        if ($ids && count($ids) > 0) {
            $clean = array_values(array_filter(array_map('intval', $ids), fn($i) => $i > 0));
            if ($clean) {
                $ph = implode(',', array_fill(0, count($clean), '?'));
                q("UPDATE rider_notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL AND id IN ({$ph})", [$now, $userId, ...$clean]);
            }
        } else {
            q('UPDATE rider_notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL', [$now, $userId]);
        }
        return ['unread_count' => (int)q('SELECT COUNT(*) FROM rider_notifications WHERE user_id = ? AND read_at IS NULL', [$userId])->fetchColumn()];
    }

    /**
     * Catat kunjungan destinasi unik setelah validasi geofence GPS.
     * Memberi +25 XP (idempoten) dan mengevaluasi Destination Collector + special terkait.
     */
    public static function onDestinationVisited(
        int $userId,
        string $destinationUid,
        string $name,
        string $destinationType,
        float $lat,
        float $lng,
        ?string $tourPublicId = null,
        bool $silent = false
    ): array {
        $pdo = db();
        $inTx = $pdo->inTransaction();
        if (!$inTx) {
            $pdo->beginTransaction();
        }
        try {
            $exists = q(
                'SELECT 1 FROM rider_visited_destinations WHERE user_id = ? AND destination_uid = ?',
                [$userId, $destinationUid]
            )->fetchColumn();
            if ($exists !== false) {
                if (!$inTx) {
                    $pdo->commit();
                }
                return ['is_new' => false, 'xp_gained' => 0, 'unlocked' => []];
            }

            $stats = self::ensureStatsRow($userId);
            $prevLevel = (int)$stats['level'];
            $prevRank  = (string)$stats['rank_code'];
            $now = time();

            q(
                'INSERT INTO rider_visited_destinations (user_id, destination_uid, name, destination_type, lat, lng, visited_at, source_tour_public_id)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                [$userId, $destinationUid, mb_substr($name, 0, 120), $destinationType, $lat, $lng, $now, $tourPublicId]
            );
            if (class_exists('PassportService')) {
                PassportService::recordDestinationStamp($userId, $destinationUid, $name, $destinationType, $lat, $lng, $now, $tourPublicId);
            }

            $totalDest = (int)q('SELECT COUNT(*) FROM rider_visited_destinations WHERE user_id = ?', [$userId])->fetchColumn();
            q('UPDATE rider_statistics SET visited_destinations = ?, updated_at = ? WHERE user_id = ?', [$totalDest, $now, $userId]);

            $xpGained = XpService::grant(
                $userId,
                "dest:{$userId}:{$destinationUid}",
                'DestinationVisited',
                $destinationUid,
                AchievementCatalog::XP_REWARDS['visit_new_destination'],
                "Check-in destinasi {$name}"
            );

            $metrics = ['visited_destinations' => $totalDest];
            if ($destinationType === 'mountain') {
                $metrics['mountain_visits'] = (int)q(
                    'SELECT COUNT(*) FROM rider_visited_destinations WHERE user_id = ? AND destination_type = ?',
                    [$userId, 'mountain']
                )->fetchColumn();
            } elseif ($destinationType === 'beach') {
                $metrics['coastal_visits'] = (int)q(
                    'SELECT COUNT(*) FROM rider_visited_destinations WHERE user_id = ? AND destination_type = ?',
                    [$userId, 'beach']
                )->fetchColumn();
            } elseif ($destinationType === 'camping') {
                $metrics['camping_visits'] = (int)q(
                    'SELECT COUNT(*) FROM rider_visited_destinations WHERE user_id = ? AND destination_type = ?',
                    [$userId, 'camping']
                )->fetchColumn();
            }

            $unlocked = AchievementEvaluator::evaluateMetrics($userId, $metrics, "dest_visit:{$userId}:{$destinationUid}", $tourPublicId, $now);
            foreach ($unlocked as $a) {
                $xpGained += (int)$a['xp'];
            }

            $levelInfo = XpService::recalculate($userId);
            $leveledUp = $levelInfo['level'] > $prevLevel;
            $rankUp    = $levelInfo['rank_code'] !== $prevRank;
            if (!$silent && ($unlocked || $leveledUp)) {
                self::dispatchConsolidatedNotification($userId, $unlocked, $levelInfo, $leveledUp, $rankUp, $xpGained, $tourPublicId);
            }

            if (!$inTx) {
                $pdo->commit();
            }
            return ['is_new' => true, 'xp_gained' => $xpGained, 'unlocked' => $unlocked, 'level' => $levelInfo];
        } catch (Throwable $e) {
            if (!$inTx && $pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }
    }

    /** Evaluasi special badge Helping Hand ketika SOS yang dibantu rider telah diselesaikan. */
    public static function onSosHelped(int $helperUserId, int $alertId, ?string $tourPublicId = null, bool $silent = false): array
    {
        $eventKey = "sos_helped:{$alertId}:user:{$helperUserId}";
        $pdo = db();
        $inTx = $pdo->inTransaction();
        if (!$inTx) {
            $pdo->beginTransaction();
        }
        try {
            if (q('SELECT 1 FROM processed_domain_events WHERE event_key = ?', [$eventKey])->fetchColumn() !== false) {
                if (!$inTx) {
                    $pdo->commit();
                }
                return [];
            }
            $stats = self::ensureStatsRow($helperUserId);
            $prevLevel = (int)$stats['level'];
            $prevRank  = (string)$stats['rank_code'];

            q(
                'INSERT INTO processed_domain_events (event_key, event_type, user_id, processed_at) VALUES (?, ?, ?, ?)',
                [$eventKey, 'SosHelped', $helperUserId, time()]
            );

            $unlocked = AchievementEvaluator::evaluateMetrics($helperUserId, ['sos_helped' => 1], $eventKey, $tourPublicId);
            $xpGained = array_sum(array_map(fn($a) => (int)$a['xp'], $unlocked));
            $levelInfo = XpService::recalculate($helperUserId);

            if (!$silent && ($unlocked || $levelInfo['level'] > $prevLevel)) {
                self::dispatchConsolidatedNotification(
                    $helperUserId,
                    $unlocked,
                    $levelInfo,
                    $levelInfo['level'] > $prevLevel,
                    $levelInfo['rank_code'] !== $prevRank,
                    $xpGained,
                    $tourPublicId
                );
            }
            if (!$inTx) {
                $pdo->commit();
            }
            return $unlocked;
        } catch (Throwable $e) {
            if (!$inTx && $pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }
    }

    /**
     * Profil publik ringkas rider lain (hanya bisa dilihat oleh sesama anggota tour atau diri sendiri).
     * Tidak pernah mengekspos email, lokasi sensitif, atau track GPS pribadi.
     */
    public static function publicShowcase(int $viewerId, int $targetUserId): array
    {
        if ($viewerId !== $targetUserId) {
            $shared = q(
                'SELECT 1 FROM tour_members a JOIN tour_members b ON a.tour_id = b.tour_id
                 WHERE a.user_id = ? AND b.user_id = ? LIMIT 1',
                [$viewerId, $targetUserId]
            )->fetchColumn();
            if ($shared === false) {
                fail('Kamu hanya bisa melihat profil rider yang pernah satu tour denganmu.', 403);
            }
        }

        $u = q('SELECT * FROM users WHERE id = ?', [$targetUserId])->fetch();
        if (!$u) {
            fail('Rider tidak ditemukan.', 404);
        }

        $sum = self::summary($targetUserId);
        $stats = self::ensureStatsRow($targetUserId);

        return [
            'rider' => [
                'id'           => (int)$u['id'],
                'name'         => $u['name'],
                'bike_name'    => $u['bike_name'],
                'bike_type'    => $u['bike_type'],
                'bike_color'   => $u['bike_color'],
                'plate'        => $u['plate'],
                'icon_url'     => $u['icon_url'],
                'member_since' => (int)$u['created_at'],
            ],
            'level'           => $sum['level'],
            'unlocked_count'  => $sum['unlocked_count'],
            'total_count'     => $sum['total_count'],
            'featured_badges' => $sum['featured_badges'],
            'recent_unlocked' => $sum['recent_unlocked'],
            'stats' => [
                'total_distance_m'     => (int)$stats['total_distance_m'],
                'completed_tours'      => (int)$stats['completed_tours'],
                'visited_cities'       => (int)$stats['visited_cities'],
                'visited_destinations' => (int)$stats['visited_destinations'],
                'active_months'        => (int)$stats['active_months'],
            ],
        ];
    }
}
