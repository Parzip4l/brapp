<?php
// Salin file ini menjadi config.php lalu isi sesuai hosting.
// config.php tidak boleh masuk git (berisi password database).

return [
    // MySQL di cPanel: buat database + user di menu "MySQL Databases".
    'db_dsn'  => 'mysql:host=localhost;dbname=cpaneluser_brapp;charset=utf8mb4',
    'db_user' => 'cpaneluser_brapp',
    'db_pass' => 'ganti-password',

    // Untuk development lokal bisa pakai SQLite:
    // 'db_dsn' => 'sqlite:' . __DIR__ . '/../dev/brapp.sqlite',

    // Folder upload ikon motor (harus bisa ditulis PHP) dan URL publiknya.
    'upload_dir' => __DIR__ . '/../uploads/icons',
    'upload_url' => '/uploads/icons',

    // Jumlah maksimal rider per tour. Mode peer-to-peer nyaman untuk 4, maksimal 6.
    'max_members' => 0, // 0 = tanpa batas anggota

    // Rider dianggap online kalau ada polling atau kiriman GPS dalam N detik terakhir.
    'online_window' => 45,

    // Server STUN/TURN untuk WebRTC.
    'ice_servers' => [
        ['urls' => ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478']],
        // TURN statis (misalnya dari Metered free tier):
        // ['urls' => ['turn:global.relay.metered.ca:80', 'turns:global.relay.metered.ca:443?transport=tcp'],
        //  'username' => '...', 'credential' => '...'],
    ],

    // Opsional: alamat pengirim email untuk fitur lupa password (default: noreply@domain-kamu).
    'mail_from' => '',

    // Opsional: Cloudflare Realtime TURN. Kredensial sementara dibuat otomatis per sesi.
    'cloudflare_turn_key_id'    => '',
    'cloudflare_turn_api_token' => '',

    // Opsional: daftar email yang diizinkan mengakses Mode Monitor (selain kolom users.is_monitor = 1).
    'monitor_emails' => [],
];
