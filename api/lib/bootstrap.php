<?php
declare(strict_types=1);

$configFile = __DIR__ . '/../config.php';
if (!is_file($configFile)) {
    http_response_code(500);
    header('Content-Type: application/json');
    echo json_encode(['error' => 'config.php belum ada. Salin config.example.php menjadi config.php lalu isi data database.']);
    exit;
}
$GLOBALS['BRAPP_CONFIG'] = require $configFile;

function config(string $key, mixed $default = null): mixed
{
    return $GLOBALS['BRAPP_CONFIG'][$key] ?? $default;
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        $pdo = new PDO(config('db_dsn'), config('db_user'), config('db_pass'), [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]);
        if ($pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'sqlite') {
            $pdo->exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 3000;');
        }
    }
    return $pdo;
}

function q(string $sql, array $params = []): PDOStatement
{
    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    return $stmt;
}

final class HttpError extends Exception
{
    public function __construct(string $message, public int $status = 400)
    {
        parent::__construct($message);
    }
}

function fail(string $message, int $status = 400): never
{
    throw new HttpError($message, $status);
}

function json_out(mixed $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function body(): array
{
    static $data = null;
    if ($data === null) {
        $raw = file_get_contents('php://input') ?: '';
        $data = $raw === '' ? [] : json_decode($raw, true);
        if (!is_array($data)) {
            fail('Format data tidak valid.');
        }
    }
    return $data;
}

function str_in(array $src, string $key, int $max, bool $required = true): string
{
    $value = trim((string)($src[$key] ?? ''));
    if ($required && $value === '') {
        fail("Kolom {$key} wajib diisi.", 422);
    }
    if (mb_strlen($value) > $max) {
        fail("Kolom {$key} maksimal {$max} karakter.", 422);
    }
    return $value;
}

function start_session(): void
{
    $secure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    session_name('brapp_sid');
    session_set_cookie_params([
        'lifetime' => 60 * 60 * 24 * 30,
        'path'     => '/',
        'secure'   => $secure,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

function bearer_token(): ?string
{
    $hdr = (string)($_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '');
    if ($hdr === '' && function_exists('getallheaders')) {
        foreach (getallheaders() as $k => $v) {
            if (strtolower((string)$k) === 'authorization') {
                $hdr = (string)$v;
                break;
            }
        }
    }
    if (preg_match('/^Bearer\s+([A-Za-z0-9._-]{32,128})$/i', trim($hdr), $m)) {
        return $m[1];
    }
    $alt = trim((string)($_SERVER['HTTP_X_BRAPP_TOKEN'] ?? ''));
    if (preg_match('/^[A-Za-z0-9._-]{32,128}$/', $alt)) {
        return $alt;
    }
    return null;
}

function current_user_id(): ?int
{
    if (isset($_SESSION['uid'])) {
        return (int)$_SESSION['uid'];
    }
    $tok = bearer_token();
    if ($tok === null) {
        return null;
    }
    try {
        $hash = hash('sha256', $tok);
        $now  = time();
        $row  = q('SELECT user_id, expires_at FROM user_tokens WHERE token_hash = ?', [$hash])->fetch();
        if (!$row || (int)$row['expires_at'] < $now) {
            return null;
        }
        q('UPDATE user_tokens SET last_used_at = ? WHERE token_hash = ?', [$now, $hash]);
        return (int)$row['user_id'];
    } catch (Throwable) {
        return null;
    }
}

function require_user(): int
{
    $uid = current_user_id();
    if ($uid === null) {
        fail('Sesi berakhir. Silakan masuk lagi.', 401);
    }
    // Sesi dilepas lebih awal supaya polling paralel tidak saling mengunci file sesi.
    session_write_close();
    return $uid;
}

function public_user(array $u): array
{
    return [
        'id'         => (int)$u['id'],
        'name'       => $u['name'],
        'bike_name'  => $u['bike_name'],
        'bike_type'  => $u['bike_type'],
        'bike_color' => $u['bike_color'],
        'plate'      => $u['plate'],
        'icon_url'   => $u['icon_url'],
    ];
}

/** Cek apakah akun diizinkan mengakses Mode Monitor (dari DB users.is_monitor atau config monitor_emails). */
function is_monitor_user(array $u): bool
{
    if (!empty($u['is_monitor'])) {
        return true;
    }
    $emails = config('monitor_emails', []);
    if (is_array($emails) && $emails) {
        $me = mb_strtolower(trim((string)($u['email'] ?? '')));
        foreach ($emails as $allowed) {
            if ($me !== '' && $me === mb_strtolower(trim((string)$allowed))) {
                return true;
            }
        }
    }
    return false;
}

function require_monitor(): int
{
    $uid = require_user();
    $u = find_user($uid);
    if (!$u || !is_monitor_user($u)) {
        fail('Akses Mode Monitor tidak diizinkan untuk akun ini.', 403);
    }
    return $uid;
}

/** Data user untuk dirinya sendiri (termasuk kontak darurat pribadi & status monitor, tidak pernah diekspos ke rider lain). */
function self_user(array $u): array
{
    return public_user($u) + [
        'emergency_phone' => (string)($u['emergency_phone'] ?? ''),
        'can_monitor'     => is_monitor_user($u),
    ];
}

/** ID acak tour (dipakai di URL) → ID internal. Tour yang tidak ada dianggap tidak ditemukan. */
function tour_internal_id(string $publicId): int
{
    $id = q('SELECT id FROM tours WHERE public_id = ?', [$publicId])->fetchColumn();
    if ($id === false) {
        fail('Tour tidak ditemukan atau kamu belum bergabung.', 404);
    }
    return (int)$id;
}

function new_public_id(): string
{
    // 12 karakter dari 32 simbol ≈ 60 bit acak: mustahil ditebak, tetap pendek untuk URL.
    $alphabet = 'abcdefghijkmnpqrstuvwxyz23456789';
    do {
        $id = '';
        for ($i = 0; $i < 12; $i++) {
            $id .= $alphabet[random_int(0, 31)];
        }
    } while (q('SELECT 1 FROM tours WHERE public_id = ?', [$id])->fetchColumn());
    return $id;
}

function find_user(int $id): array
{
    $u = q('SELECT * FROM users WHERE id = ?', [$id])->fetch();
    if (!$u) {
        fail('Akun tidak ditemukan.', 404);
    }
    return $u;
}
