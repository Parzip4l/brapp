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
