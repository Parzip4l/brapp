<?php
declare(strict_types=1);

// Iuran touring: pemilik tour membuat daftar iuran dan memverifikasi pembayaran;
// anggota lain melihat tagihan iuran dan bisa mengonfirmasi bahwa mereka sudah membayar.

const MAX_DUES = 20;

function dues_payload(int $tourId): array
{
    $rows = q('SELECT * FROM tour_dues WHERE tour_id = ? ORDER BY created_at ASC, id ASC', [$tourId])->fetchAll();
    if (!$rows) {
        return ['dues' => []];
    }

    $dueIds = array_map(fn($r) => (int)$r['id'], $rows);
    $placeholders = implode(',', array_fill(0, count($dueIds), '?'));
    $payRows = q(
        "SELECT * FROM tour_due_payments WHERE due_id IN ($placeholders)",
        $dueIds
    )->fetchAll();

    $byDue = [];
    foreach ($payRows as $p) {
        $byDue[(int)$p['due_id']][] = [
            'user_id'     => (int)$p['user_id'],
            'status'      => $p['status'],
            'amount'      => (int)($p['amount'] ?? 0),
            'claimed_at'  => $p['claimed_at'] === null ? null : (int)$p['claimed_at'],
            'verified_at' => $p['verified_at'] === null ? null : (int)$p['verified_at'],
        ];
    }

    return [
        'dues' => array_map(fn($r) => [
            'id'         => (int)$r['id'],
            'title'      => $r['title'],
            'amount'     => (int)$r['amount'],
            'note'       => $r['note'],
            'created_at' => (int)$r['created_at'],
            'payments'   => $byDue[(int)$r['id']] ?? [],
        ], $rows),
    ];
}

function dues_list(int $tourId): never
{
    $uid = require_user();
    require_member($tourId, $uid);
    json_out(dues_payload($tourId));
}

function dues_create(int $tourId): never
{
    $uid  = require_user();
    $tour = require_member($tourId, $uid);
    if ((int)$tour['owner_id'] !== $uid) {
        fail('Hanya pembuat tour yang bisa membuat iuran.', 403);
    }

    $count = (int)q('SELECT COUNT(*) FROM tour_dues WHERE tour_id = ?', [$tourId])->fetchColumn();
    if ($count >= MAX_DUES) {
        fail('Maksimal ' . MAX_DUES . ' iuran per tour.', 422);
    }

    $in     = body();
    $title  = mb_substr(trim((string)($in['title'] ?? '')), 0, 100);
    $rawAmt = $in['amount'] ?? 0;
    $amount = $rawAmt === '' || $rawAmt === null ? 0 : filter_var($rawAmt, FILTER_VALIDATE_INT);
    $note   = mb_substr(trim((string)($in['note'] ?? '')), 0, 300);

    if ($title === '') {
        fail('Nama iuran wajib diisi.', 422);
    }
    if ($amount === false || $amount < 0 || $amount > 100_000_000) {
        fail('Nominal iuran tidak valid.', 422);
    }

    q(
        'INSERT INTO tour_dues (tour_id, title, amount, note, created_at) VALUES (?, ?, ?, ?, ?)',
        [$tourId, $title, $amount, $note, time()]
    );

    json_out(dues_payload($tourId), 201);
}

function dues_delete(int $tourId, int $dueId): never
{
    $uid  = require_user();
    $tour = require_member($tourId, $uid);
    if ((int)$tour['owner_id'] !== $uid) {
        fail('Hanya pembuat tour yang bisa menghapus iuran.', 403);
    }

    $due = q('SELECT id FROM tour_dues WHERE id = ? AND tour_id = ?', [$dueId, $tourId])->fetch();
    if (!$due) {
        fail('Iuran tidak ditemukan.', 404);
    }

    q('DELETE FROM tour_due_payments WHERE due_id = ?', [$dueId]);
    q('DELETE FROM tour_dues WHERE id = ?', [$dueId]);

    json_out(dues_payload($tourId));
}

function dues_claim(int $tourId, int $dueId): never
{
    $uid = require_user();
    require_member($tourId, $uid);

    $due = q('SELECT id, amount FROM tour_dues WHERE id = ? AND tour_id = ?', [$dueId, $tourId])->fetch();
    if (!$due) {
        fail('Iuran tidak ditemukan.', 404);
    }

    $in      = body();
    $claimed = (bool)($in['claimed'] ?? true);

    $cur = q('SELECT * FROM tour_due_payments WHERE due_id = ? AND user_id = ?', [$dueId, $uid])->fetch();
    if ($cur && $cur['status'] === 'verified') {
        fail('Pembayaranmu sudah diverifikasi lunas.', 409);
    }

    $amount = 0;
    if ($claimed) {
        $rawAmt = array_key_exists('amount', $in) ? $in['amount'] : (int)$due['amount'];
        $parsed = filter_var($rawAmt, FILTER_VALIDATE_INT);
        if ($parsed === false || $parsed <= 0 || $parsed > 100_000_000) {
            fail('Masukkan nominal yang dibayarkan (lebih dari Rp 0).', 422);
        }
        $amount = (int)$parsed;
    }

    $pdo = db();
    $pdo->beginTransaction();
    try {
        q('DELETE FROM tour_due_payments WHERE due_id = ? AND user_id = ?', [$dueId, $uid]);
        if ($claimed) {
            q(
                'INSERT INTO tour_due_payments (due_id, user_id, status, amount, claimed_at, verified_at) VALUES (?, ?, ?, ?, ?, NULL)',
                [$dueId, $uid, 'claimed', $amount, time()]
            );
        }
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }

    json_out(dues_payload($tourId));
}

function dues_verify(int $tourId, int $dueId): never
{
    $uid  = require_user();
    $tour = require_member($tourId, $uid);
    if ((int)$tour['owner_id'] !== $uid) {
        fail('Hanya pembuat tour yang bisa memverifikasi pembayaran.', 403);
    }

    $due = q('SELECT id, amount FROM tour_dues WHERE id = ? AND tour_id = ?', [$dueId, $tourId])->fetch();
    if (!$due) {
        fail('Iuran tidak ditemukan.', 404);
    }

    $in       = body();
    $targetId = filter_var($in['user_id'] ?? null, FILTER_VALIDATE_INT);
    $paid     = (bool)($in['paid'] ?? true);
    if ($targetId === false || $targetId <= 0) {
        fail('Anggota tidak valid.', 422);
    }

    $isMember = q('SELECT 1 FROM tour_members WHERE tour_id = ? AND user_id = ?', [$tourId, $targetId])->fetchColumn();
    if (!$isMember) {
        fail('Anggota tidak terdaftar di tour ini.', 404);
    }

    $cur = q('SELECT amount, claimed_at FROM tour_due_payments WHERE due_id = ? AND user_id = ?', [$dueId, $targetId])->fetch();
    $claimedAt = $cur && $cur['claimed_at'] !== null ? (int)$cur['claimed_at'] : null;

    $amount = 0;
    if ($paid) {
        if (array_key_exists('amount', $in) && $in['amount'] !== null && $in['amount'] !== '') {
            $parsed = filter_var($in['amount'], FILTER_VALIDATE_INT);
            if ($parsed === false || $parsed < 0 || $parsed > 100_000_000) {
                fail('Nominal pembayaran tidak valid.', 422);
            }
            $amount = (int)$parsed;
        } else {
            $amount = $cur && (int)$cur['amount'] > 0 ? (int)$cur['amount'] : (int)$due['amount'];
        }
    }

    $pdo = db();
    $pdo->beginTransaction();
    try {
        q('DELETE FROM tour_due_payments WHERE due_id = ? AND user_id = ?', [$dueId, $targetId]);
        if ($paid) {
            q(
                'INSERT INTO tour_due_payments (due_id, user_id, status, amount, claimed_at, verified_at) VALUES (?, ?, ?, ?, ?, ?)',
                [$dueId, $targetId, 'verified', $amount, $claimedAt, time()]
            );
        }
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }

    json_out(dues_payload($tourId));
}
