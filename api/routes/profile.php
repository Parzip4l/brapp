<?php
declare(strict_types=1);

const BIKE_TYPES = ['matic', 'sport', 'naked', 'trail', 'touring', 'cruiser'];

function profile_get(): never
{
    $uid = require_user();
    json_out(['user' => public_user(find_user($uid))]);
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
    if (!empty($in['clear_icon'])) {
        $old = find_user($uid)['icon_url'];
        delete_icon_file($old);
        $set['icon_url'] = null;
    }

    if ($set) {
        $cols = implode(', ', array_map(fn($k) => "$k = ?", array_keys($set)));
        q("UPDATE users SET $cols WHERE id = ?", [...array_values($set), $uid]);
    }
    json_out(['user' => public_user(find_user($uid))]);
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

    // Potong tengah jadi persegi lalu kecilkan ke 128px. Hasil selalu PNG baru,
    // jadi isi file asli (termasuk metadata) tidak pernah disimpan.
    $w = imagesx($src);
    $h = imagesy($src);
    $side = min($w, $h);
    $dst = imagecreatetruecolor(128, 128);
    imagealphablending($dst, false);
    imagesavealpha($dst, true);
    imagefill($dst, 0, 0, imagecolorallocatealpha($dst, 0, 0, 0, 127));
    imagecopyresampled($dst, $src, 0, 0, (int)(($w - $side) / 2), (int)(($h - $side) / 2), 128, 128, $side, $side);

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
    json_out(['user' => public_user(find_user($uid))]);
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
