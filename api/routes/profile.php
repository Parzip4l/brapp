<?php
declare(strict_types=1);

const BIKE_TYPES = ['matic', 'sport', 'naked', 'trail', 'touring', 'cruiser'];

function profile_get(): never
{
    $uid = require_user();
    json_out(['user' => self_user(find_user($uid))]);
}

function profile_stats(): never
{
    $uid = require_user();
    $toursCount = (int)q(
        'SELECT COUNT(*) FROM tours t JOIN tour_members m ON m.tour_id = t.id
         WHERE m.user_id = ? AND t.ended_at IS NOT NULL',
        [$uid]
    )->fetchColumn();

    $agg = q(
        'SELECT COUNT(*) AS recorded_tours,
                COALESCE(SUM(distance_m), 0) AS total_distance_m,
                COALESCE(SUM(moving_s), 0) AS total_moving_s,
                COALESCE(MAX(max_kmh), 0) AS max_kmh,
                COALESCE(MAX(distance_m), 0) AS longest_m
         FROM tour_results
         WHERE user_id = ?',
        [$uid]
    )->fetch();

    $dist   = (int)($agg['total_distance_m'] ?? 0);
    $moving = (int)($agg['total_moving_s'] ?? 0);
    $avgKmh = $moving > 0 ? round($dist / $moving * 3.6, 1) : 0.0;

    json_out([
        'stats' => [
            'tours_count'      => $toursCount,
            'recorded_tours'   => (int)($agg['recorded_tours'] ?? 0),
            'total_distance_m' => $dist,
            'total_moving_s'   => $moving,
            'avg_kmh'          => $avgKmh,
            'max_kmh'          => round((float)($agg['max_kmh'] ?? 0), 1),
            'longest_m'        => (int)($agg['longest_m'] ?? 0),
        ],
    ]);
}

function profile_update(): never
{
    $uid = require_user();
    $in  = body();
    $set = [];

    if (array_key_exists('name', $in)) {
        $set['name'] = str_in($in, 'name', 60);
    }
    if (array_key_exists('bike_name', $in)) {
        $set['bike_name'] = str_in($in, 'bike_name', 60, false);
    }
    if (array_key_exists('bike_type', $in)) {
        if (!in_array($in['bike_type'], BIKE_TYPES, true)) {
            fail('Jenis motor tidak dikenal.', 422);
        }
        $set['bike_type'] = $in['bike_type'];
    }
    if (array_key_exists('bike_color', $in)) {
        if (!preg_match('/^#[0-9a-fA-F]{6}$/', (string)$in['bike_color'])) {
            fail('Warna harus format hex, contoh #E0452B.', 422);
        }
        $set['bike_color'] = strtoupper($in['bike_color']);
    }
    if (array_key_exists('plate', $in)) {
        $plate = strtoupper(preg_replace('/[^A-Za-z0-9 ]/', '', (string)$in['plate']));
        $set['plate'] = mb_substr(trim($plate), 0, 10);
    }
    if (array_key_exists('emergency_phone', $in)) {
        $phone = preg_replace('/[^0-9+]/', '', (string)$in['emergency_phone']);
        $set['emergency_phone'] = mb_substr($phone, 0, 24);
    }
    if (!empty($in['clear_icon'])) {
        $old = find_user($uid)['icon_url'];
        delete_icon_file($old);
        $set['icon_url'] = null;
    }

    if ($set) {
        $cols = implode(', ', array_map(fn($k) => "$k = ?", array_keys($set)));
        q("UPDATE users SET $cols WHERE id = ?", [...array_values($set), $uid]);
    }
    json_out(['user' => self_user(find_user($uid))]);
}

function profile_upload_icon(): never
{
    $uid  = require_user();
    $file = $_FILES['icon'] ?? null;

    if (!$file || $file['error'] !== UPLOAD_ERR_OK) {
        fail('File ikon tidak terkirim. Pilih gambar PNG, JPG, atau WebP.', 422);
    }
    if ($file['size'] > 2 * 1024 * 1024) {
        fail('Ukuran gambar maksimal 2 MB.', 422);
    }
    $info = @getimagesize($file['tmp_name']);
    $mime = $info['mime'] ?? '';
    $src  = match ($mime) {
        'image/png'  => @imagecreatefrompng($file['tmp_name']),
        'image/jpeg' => @imagecreatefromjpeg($file['tmp_name']),
        'image/webp' => function_exists('imagecreatefromwebp') ? @imagecreatefromwebp($file['tmp_name']) : false,
        default      => false,
    };
    if (!$src) {
        fail('Gambar tidak bisa dibaca. Gunakan PNG, JPG, atau WebP.', 422);
    }

    // Kecilkan (tanpa memotong), buang latar polos, lalu pangkas ke bentuk motor.
    // Hasil selalu PNG baru, jadi isi file asli (termasuk metadata) tidak pernah disimpan.
    $dst = icon_process($src);

    $dir = config('upload_dir');
    if (!is_dir($dir) && !mkdir($dir, 0755, true)) {
        fail('Folder upload belum bisa ditulis. Periksa izin folder uploads/icons.', 500);
    }
    $name = 'u' . $uid . '-' . bin2hex(random_bytes(6)) . '.png';
    imagepng($dst, rtrim($dir, '/') . '/' . $name, 6);

    $old = find_user($uid)['icon_url'];
    delete_icon_file($old);

    $url = rtrim(config('upload_url'), '/') . '/' . $name;
    q('UPDATE users SET icon_url = ? WHERE id = ?', [$url, $uid]);
    json_out(['user' => self_user(find_user($uid))]);
}

function delete_icon_file(?string $url): void
{
    if (!$url) {
        return;
    }
    $file = rtrim(config('upload_dir'), '/') . '/' . basename($url);
    if (is_file($file)) {
        @unlink($file);
    }
}

const ICON_MAX = 220;      // sisi terpanjang ikon (px)
const BG_TOLERANCE = 60;   // seberapa mirip warna dengan latar untuk dianggap latar

/** Siapkan gambar upload jadi ikon motor: ukuran kecil, latar transparan, rapat ke objek. */
function icon_process(GdImage $src): GdImage
{
    $w = imagesx($src);
    $h = imagesy($src);
    $scale = min(1, ICON_MAX / max($w, $h));
    $nw = max(1, (int)round($w * $scale));
    $nh = max(1, (int)round($h * $scale));

    $img = imagecreatetruecolor($nw, $nh);
    imagealphablending($img, false);
    imagesavealpha($img, true);
    imagefill($img, 0, 0, imagecolorallocatealpha($img, 0, 0, 0, 127));
    imagecopyresampled($img, $src, 0, 0, 0, 0, $nw, $nh, $w, $h);

    icon_remove_background($img);
    return icon_trim($img);
}

/**
 * Buang latar polos: mulai dari tepi gambar, semua piksel yang warnanya mirip warna sudut
 * dijadikan transparan (flood fill), jadi bagian motor yang kebetulan putih di tengah tidak ikut hilang.
 */
function icon_remove_background(GdImage $img): void
{
    $w = imagesx($img);
    $h = imagesy($img);
    $px = fn(int $x, int $y) => imagecolorat($img, $x, $y);
    $rgba = fn(int $c) => [($c >> 16) & 0xFF, ($c >> 8) & 0xFF, $c & 0xFF, ($c >> 24) & 0x7F];

    $corners = [$rgba($px(0, 0)), $rgba($px($w - 1, 0)), $rgba($px(0, $h - 1)), $rgba($px($w - 1, $h - 1))];
    foreach ($corners as $c) {
        if ($c[3] > 100) {
            return; // gambar sudah punya latar transparan
        }
    }
    // Pakai warna sudut sebagai warna latar; kalau sudut-sudutnya beda jauh, latarnya bukan warna polos.
    $bg = [0, 0, 0];
    foreach ($corners as $c) {
        $bg[0] += $c[0] / 4;
        $bg[1] += $c[1] / 4;
        $bg[2] += $c[2] / 4;
    }
    $dist = fn(array $c) => sqrt(($c[0] - $bg[0]) ** 2 + ($c[1] - $bg[1]) ** 2 + ($c[2] - $bg[2]) ** 2);
    foreach ($corners as $c) {
        if ($dist($c) > BG_TOLERANCE) {
            return;
        }
    }

    $clear = imagecolorallocatealpha($img, 0, 0, 0, 127);
    $seen = [];
    $queue = [];
    for ($x = 0; $x < $w; $x++) {
        $queue[] = [$x, 0];
        $queue[] = [$x, $h - 1];
    }
    for ($y = 0; $y < $h; $y++) {
        $queue[] = [0, $y];
        $queue[] = [$w - 1, $y];
    }
    while ($queue) {
        [$x, $y] = array_pop($queue);
        if ($x < 0 || $y < 0 || $x >= $w || $y >= $h) {
            continue;
        }
        $k = $y * $w + $x;
        if (isset($seen[$k])) {
            continue;
        }
        $seen[$k] = true;
        $c = $rgba($px($x, $y));
        if ($c[3] < 100 && $dist($c) > BG_TOLERANCE) {
            continue; // bagian motor
        }
        imagesetpixel($img, $x, $y, $clear);
        $queue[] = [$x + 1, $y];
        $queue[] = [$x - 1, $y];
        $queue[] = [$x, $y + 1];
        $queue[] = [$x, $y - 1];
    }

    // Haluskan pinggiran: piksel di tepi objek yang warnanya masih dekat dengan latar (sisa anti-alias)
    // dibuat semi-transparan, supaya tidak ada garis putih di sekeliling motor.
    for ($pass = 0; $pass < 2; $pass++) {
        $edits = [];
        for ($y = 0; $y < $h; $y++) {
            for ($x = 0; $x < $w; $x++) {
                $c = $rgba($px($x, $y));
                if ($c[3] >= 100) {
                    continue;
                }
                $touchesClear = false;
                foreach ([[1, 0], [-1, 0], [0, 1], [0, -1]] as [$dx, $dy]) {
                    $nx = $x + $dx;
                    $ny = $y + $dy;
                    if ($nx >= 0 && $ny >= 0 && $nx < $w && $ny < $h && (($px($nx, $ny) >> 24) & 0x7F) >= 100) {
                        $touchesClear = true;
                        break;
                    }
                }
                if (!$touchesClear) {
                    continue;
                }
                $d = $dist($c);
                if ($d < BG_TOLERANCE * 2.5) {
                    $keep = max(0.0, min(1.0, ($d - BG_TOLERANCE) / (BG_TOLERANCE * 1.5)));
                    $edits[] = [$x, $y, $c, (int)round(127 * (1 - $keep * 0.85))];
                }
            }
        }
        foreach ($edits as [$x, $y, $c, $alpha]) {
            imagesetpixel($img, $x, $y, imagecolorallocatealpha($img, $c[0], $c[1], $c[2], max($c[3], $alpha)));
        }
    }
}

/** Pangkas area transparan di sekeliling objek (sisakan 2px). */
function icon_trim(GdImage $img): GdImage
{
    $w = imagesx($img);
    $h = imagesy($img);
    $minX = $w;
    $minY = $h;
    $maxX = -1;
    $maxY = -1;
    for ($y = 0; $y < $h; $y++) {
        for ($x = 0; $x < $w; $x++) {
            if (((imagecolorat($img, $x, $y) >> 24) & 0x7F) < 110) {
                $minX = min($minX, $x);
                $maxX = max($maxX, $x);
                $minY = min($minY, $y);
                $maxY = max($maxY, $y);
            }
        }
    }
    if ($maxX < 0) {
        return $img; // seluruhnya transparan, biarkan
    }
    $minX = max(0, $minX - 2);
    $minY = max(0, $minY - 2);
    $cw = min($w, $maxX + 3) - $minX;
    $ch = min($h, $maxY + 3) - $minY;

    $out = imagecreatetruecolor($cw, $ch);
    imagealphablending($out, false);
    imagesavealpha($out, true);
    imagefill($out, 0, 0, imagecolorallocatealpha($out, 0, 0, 0, 127));
    imagecopy($out, $img, 0, 0, $minX, $minY, $cw, $ch);
    return $out;
}
