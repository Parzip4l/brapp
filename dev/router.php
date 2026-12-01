<?php
// Router untuk server lokal: php -S 127.0.0.1:8000 dev/router.php (jalankan dari root project)
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (str_starts_with($path, '/uploads/') && is_file(__DIR__ . '/..' . $path)) {
    return false;
}
require __DIR__ . '/../api/index.php';
