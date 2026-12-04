<?php
declare(strict_types=1);

function auth_register(): never
{
    $in    = body();
    $name  = str_in($in, 'name', 60);
    $email = mb_strtolower(str_in($in, 'email', 190));
    $pass  = (string)($in['password'] ?? '');

    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        fail('Format email belum benar.', 422);
    }
    if (strlen($pass) < 8) {
        fail('Password minimal 8 karakter.', 422);
    }
    if (q('SELECT 1 FROM users WHERE email = ?', [$email])->fetchColumn()) {
        fail('Email ini sudah terdaftar. Masuk dengan email tersebut.', 409);
    }

    q(
        'INSERT INTO users (email, password_hash, name, created_at) VALUES (?, ?, ?, ?)',
        [$email, password_hash($pass, PASSWORD_DEFAULT), $name, time()]
    );
    $id = (int)db()->lastInsertId();

    session_regenerate_id(true);
    $_SESSION['uid'] = $id;
    json_out(['user' => public_user(find_user($id))], 201);
}

function auth_login(): never
{
    $in    = body();
    $email = mb_strtolower(str_in($in, 'email', 190));
    $pass  = (string)($in['password'] ?? '');

    $u = q('SELECT * FROM users WHERE email = ?', [$email])->fetch();
    if (!$u || !password_verify($pass, $u['password_hash'])) {
        // Jeda kecil memperlambat tebak-tebakan password.
        usleep(400_000);
        fail('Email atau password salah.', 401);
    }

    session_regenerate_id(true);
    $_SESSION['uid'] = (int)$u['id'];
    json_out(['user' => public_user($u)]);
}

function auth_logout(): never
{
    $_SESSION = [];
    session_destroy();
    json_out(['ok' => true]);
}

function auth_forgot(): never
{
    $in    = body();
    $email = mb_strtolower(str_in($in, 'email', 190));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        fail('Format email belum benar.', 422);
    }

    $msg = 'Jika email terdaftar, kode reset 6 digit sudah dikirim. Periksa kotak masuk atau folder Spam.';
    $u   = q('SELECT id, name, email FROM users WHERE email = ?', [$email])->fetch();
    if (!$u) {
        usleep(300_000);
        json_out(['ok' => true, 'message' => $msg]);
    }

    $now = time();
    $recent = q('SELECT created_at FROM password_resets WHERE user_id = ? ORDER BY id DESC LIMIT 1', [$u['id']])->fetchColumn();
    if ($recent !== false && $now - (int)$recent < 60) {
        fail('Tunggu 1 menit sebelum meminta kode reset lagi.', 429);
    }

    $code = str_pad((string)random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    $hash = hash('sha256', $code);

    q('DELETE FROM password_resets WHERE user_id = ?', [$u['id']]);
    q(
        'INSERT INTO password_resets (user_id, code_hash, attempts, expires_at, created_at) VALUES (?, ?, 0, ?, ?)',
        [$u['id'], $hash, $now + 900, $now]
    );

    $host    = preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? 'localhost');
    $isLocal = in_array($host, ['localhost', '127.0.0.1'], true);
    $scheme  = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https' ? 'https' : 'http';
    $origin  = $scheme . '://' . ($_SERVER['HTTP_HOST'] ?? 'localhost');
    $link    = $origin . '/#/reset?email=' . rawurlencode($email) . '&code=' . $code;

    $from    = (string)config('mail_from', '');
    if ($from === '') {
        $from = 'noreply@' . ($isLocal ? 'brapp.local' : $host);
    }

    $subject = 'Kode reset password Brendy App';
    $body    = "Halo {$u['name']},\n\n"
             . "Kode reset password akun Brendy App kamu adalah:\n\n"
             . "  {$code}\n\n"
             . "Kode ini berlaku selama 15 menit.\n"
             . "Kamu juga bisa langsung buka link ini:\n"
             . "{$link}\n\n"
             . "Abaikan email ini jika kamu tidak meminta reset password.\n";

    $headers = implode("\r\n", [
        'From: Brendy App <' . $from . '>',
        'Content-Type: text/plain; charset=UTF-8',
        'X-Mailer: BrendyApp',
    ]);

    if (!$isLocal) {
        @mail($email, '=?UTF-8?B?' . base64_encode($subject) . '?=', $body, $headers);
    } else {
        error_log("[brapp] Reset password {$email}: kode {$code}");
    }

    $out = ['ok' => true, 'message' => $msg];
    if ($isLocal) {
        $out['dev_code'] = $code;
    }
    json_out($out);
}

function auth_reset(): never
{
    $in    = body();
    $email = mb_strtolower(str_in($in, 'email', 190));
    $code  = preg_replace('/\D/', '', (string)($in['code'] ?? ''));
    $pass  = (string)($in['password'] ?? '');

    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        fail('Format email belum benar.', 422);
    }
    if (strlen($code) !== 6) {
        fail('Kode reset harus 6 digit angka.', 422);
    }
    if (strlen($pass) < 8) {
        fail('Password baru minimal 8 karakter.', 422);
    }

    $u = q('SELECT * FROM users WHERE email = ?', [$email])->fetch();
    if (!$u) {
        usleep(400_000);
        fail('Kode reset salah atau sudah kedaluwarsa.', 400);
    }

    $row = q('SELECT * FROM password_resets WHERE user_id = ? ORDER BY id DESC LIMIT 1', [$u['id']])->fetch();
    if (!$row || (int)$row['expires_at'] < time() || (int)$row['attempts'] >= 5) {
        if ($row) {
            q('DELETE FROM password_resets WHERE id = ?', [$row['id']]);
        }
        usleep(400_000);
        fail('Kode reset sudah kedaluwarsa. Minta kode baru.', 400);
    }

    if (!hash_equals($row['code_hash'], hash('sha256', $code))) {
        $tries = (int)$row['attempts'] + 1;
        if ($tries >= 5) {
            q('DELETE FROM password_resets WHERE id = ?', [$row['id']]);
        } else {
            q('UPDATE password_resets SET attempts = ? WHERE id = ?', [$tries, $row['id']]);
        }
        usleep(400_000);
        fail('Kode reset salah. Periksa lagi 6 digit di emailmu.', 400);
    }

    q('UPDATE users SET password_hash = ? WHERE id = ?', [password_hash($pass, PASSWORD_DEFAULT), $u['id']]);
    q('DELETE FROM password_resets WHERE user_id = ?', [$u['id']]);

    session_regenerate_id(true);
    $_SESSION['uid'] = (int)$u['id'];
    json_out(['user' => public_user($u)]);
}
