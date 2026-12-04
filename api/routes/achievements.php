<?php
declare(strict_types=1);

// Endpoint rider-facing untuk Achievement, XP, Level/Rank, dan Notifikasi in-app.
// Tidak ada endpoint admin maupun endpoint untuk manipulasi XP/badge dari client.

function achievements_summary(): never
{
    $uid = require_user();
    json_out(AchievementService::summary($uid));
}

function achievements_list(): never
{
    $uid = require_user();
    json_out(AchievementService::collection($uid, [
        'status'   => $_GET['status'] ?? 'all',
        'category' => $_GET['category'] ?? '',
        'tier'     => $_GET['tier'] ?? '',
        'type'     => $_GET['type'] ?? '',
    ]));
}

function achievements_detail(string $code): never
{
    $uid = require_user();
    json_out(AchievementService::detail($uid, $code));
}

function achievements_category(string $category): never
{
    $uid = require_user();
    json_out(AchievementService::categoryDetail($uid, $category));
}

function achievements_featured_update(): never
{
    $uid = require_user();
    $in  = body();
    $codes = $in['codes'] ?? null;
    if (!is_array($codes)) {
        fail('Daftar featured badges harus berupa array.', 422);
    }
    json_out(AchievementService::updateFeatured($uid, $codes));
}

function achievements_xp_history(): never
{
    $uid   = require_user();
    $page  = (int)($_GET['page'] ?? 1);
    $limit = (int)($_GET['limit'] ?? 20);
    json_out(XpService::history($uid, $page, $limit));
}

function notifications_list(): never
{
    $uid   = require_user();
    $page  = (int)($_GET['page'] ?? 1);
    $limit = (int)($_GET['limit'] ?? 20);
    json_out(AchievementService::notifications($uid, $page, $limit));
}

function notifications_read(): never
{
    $uid = require_user();
    $in  = body();
    $ids = isset($in['ids']) && is_array($in['ids']) ? $in['ids'] : null;
    json_out(AchievementService::markNotificationsRead($uid, $ids));
}

function rider_showcase(int $targetUserId): never
{
    $uid = require_user();
    json_out(AchievementService::publicShowcase($uid, $targetUserId));
}
