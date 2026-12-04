<?php
declare(strict_types=1);

// Digital Touring Passport API (Phase 3).

function passport_get(): never
{
    $uid = require_user();
    json_out(PassportService::summary($uid));
}

function passport_stamps(): never
{
    $uid = require_user();
    json_out(PassportService::stamps($uid, [
        'province' => $_GET['province'] ?? '',
        'island'   => $_GET['island'] ?? '',
        'type'     => $_GET['type'] ?? '',
        'year'     => $_GET['year'] ?? '',
        'page'     => $_GET['page'] ?? 1,
        'limit'    => $_GET['limit'] ?? 18,
    ]));
}

function passport_timeline(): never
{
    $uid   = require_user();
    $page  = (int)($_GET['page'] ?? 1);
    $limit = (int)($_GET['limit'] ?? 15);
    json_out(PassportService::timeline($uid, $page, $limit));
}
