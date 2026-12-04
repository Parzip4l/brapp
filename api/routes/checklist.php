<?php
declare(strict_types=1);

// Pre-ride Safety Checklist: maks 1 checklist per tour per rider.
// Dihitung ke Responsible Rider & +20 XP saat tour selesai dan terverifikasi.

function checklist_get(int $tourId): never
{
    $uid = require_user();
    require_member($tourId, $uid);

    $row = q('SELECT items_json, completed_at, counted_at FROM tour_safety_checklists WHERE tour_id = ? AND user_id = ?', [$tourId, $uid])->fetch();
    json_out([
        'items'        => AchievementCatalog::SAFETY_CHECKLIST_ITEMS,
        'checked'      => $row ? (json_decode((string)$row['items_json'], true) ?: []) : [],
        'completed_at' => $row ? (int)$row['completed_at'] : null,
        'counted'      => $row ? $row['counted_at'] !== null : false,
    ]);
}

function checklist_save(int $tourId): never
{
    $uid  = require_user();
    $tour = require_member($tourId, $uid);
    if ($tour['ended_at'] !== null) {
        fail('Tour ini sudah selesai.', 409);
    }

    $in = body();
    $checked = $in['checked'] ?? null;
    if (!is_array($checked)) {
        fail('Daftar checklist tidak valid.', 422);
    }

    $validKeys = array_keys(AchievementCatalog::SAFETY_CHECKLIST_ITEMS);
    $clean = array_values(array_unique(array_filter(array_map('strval', $checked), fn($k) => in_array($k, $validKeys, true))));
    if (count($clean) < count($validKeys)) {
        fail('Centang seluruh ' . count($validKeys) . ' item keselamatan sebelum menyimpan.', 422);
    }

    $now = time();
    $exists = q('SELECT completed_at FROM tour_safety_checklists WHERE tour_id = ? AND user_id = ?', [$tourId, $uid])->fetch();
    if (!$exists) {
        q(
            'INSERT INTO tour_safety_checklists (tour_id, user_id, items_json, completed_at, counted_at) VALUES (?, ?, ?, ?, NULL)',
            [$tourId, $uid, json_encode($clean), $now]
        );
    } else {
        q(
            'UPDATE tour_safety_checklists SET items_json = ? WHERE tour_id = ? AND user_id = ?',
            [json_encode($clean), $tourId, $uid]
        );
        $now = (int)$exists['completed_at'];
    }

    json_out([
        'items'        => AchievementCatalog::SAFETY_CHECKLIST_ITEMS,
        'checked'      => $clean,
        'completed_at' => $now,
        'counted'      => false,
    ]);
}
