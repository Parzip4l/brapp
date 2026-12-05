<?php
declare(strict_types=1);

// Satu pintu masuk untuk semua endpoint /api/*. Butuh PHP 8.1+.
require __DIR__ . '/lib/bootstrap.php';
require __DIR__ . '/lib/gamification/Catalog.php';
require __DIR__ . '/lib/gamification/XpService.php';
require __DIR__ . '/lib/gamification/Evaluator.php';
require __DIR__ . '/lib/gamification/AntiCheat.php';
require __DIR__ . '/lib/gamification/DestinationLookup.php';
require __DIR__ . '/lib/gamification/RegionLookup.php';
require __DIR__ . '/lib/gamification/PassportService.php';
require __DIR__ . '/lib/gamification/AchievementService.php';
require __DIR__ . '/routes/auth.php';
require __DIR__ . '/routes/profile.php';
require __DIR__ . '/routes/tours.php';
require __DIR__ . '/routes/live.php';
require __DIR__ . '/routes/route.php';
require __DIR__ . '/routes/sos.php';
require __DIR__ . '/routes/history.php';
require __DIR__ . '/routes/dues.php';
require __DIR__ . '/routes/achievements.php';
require __DIR__ . '/routes/checklist.php';
require __DIR__ . '/routes/checkins.php';
require __DIR__ . '/routes/passport.php';
require __DIR__ . '/routes/monitor.php';

$method = $_SERVER['REQUEST_METHOD'];
$uri    = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$path   = preg_replace('#^.*?/api(?=/|$)#', '', $uri);
$path   = '/' . trim($path, '/');

$routes = [
    ['POST',  '#^/auth/register$#',          'auth_register'],
    ['POST',  '#^/auth/login$#',             'auth_login'],
    ['POST',  '#^/auth/logout$#',            'auth_logout'],
    ['POST',  '#^/auth/token$#',             'auth_issue_token'],
    ['POST',  '#^/auth/forgot$#',            'auth_forgot'],
    ['POST',  '#^/auth/reset$#',             'auth_reset'],
    ['GET',   '#^/me$#',                     'profile_get'],
    ['GET',   '#^/me/stats$#',               'profile_stats'],
    ['PATCH', '#^/me$#',                     'profile_update'],
    ['POST',  '#^/me/icon$#',                'profile_upload_icon'],
    ['GET',   '#^/tours$#',                  'tours_list'],
    ['POST',  '#^/tours$#',                  'tours_create'],
    ['POST',  '#^/tours/join$#',             'tours_join'],
    ['GET',   '#^/tours/{tour}$#',            'tours_show'],
    ['POST',  '#^/tours/{tour}/leave$#',      'tours_leave'],
    ['GET',   '#^/tours/{tour}/live$#',       'live_poll'],
    ['POST',  '#^/tours/{tour}/signal$#',     'live_signal'],
    ['POST',  '#^/tours/{tour}/position$#',   'live_position'],
    ['POST',  '#^/tours/{tour}/positions/batch$#', 'live_positions_batch'],
    ['GET',   '#^/tours/{tour}/route$#',      'route_get'],
    ['POST',  '#^/tours/{tour}/route$#',      'route_save'],
    ['POST',  '#^/tours/{tour}/sos$#',        'sos_send'],
    ['POST',  '#^/tours/{tour}/sos/resolve$#','sos_resolve'],
    ['POST',  '#^/tours/{tour}/sos/(\d+)/ack$#', 'sos_ack'],
    ['GET',   '#^/tours/{tour}/dues$#',          'dues_list'],
    ['POST',  '#^/tours/{tour}/dues$#',          'dues_create'],
    ['DELETE','#^/tours/{tour}/dues/(\d+)$#',    'dues_delete'],
    ['POST',  '#^/tours/{tour}/dues/(\d+)/claim$#',  'dues_claim'],
    ['POST',  '#^/tours/{tour}/dues/(\d+)/verify$#', 'dues_verify'],
    ['POST',  '#^/tours/{tour}/finish$#',     'tours_finish'],
    ['GET',   '#^/history$#',                'history_list'],
    ['GET',   '#^/history/{tour}$#',          'history_show'],
    ['DELETE','#^/history/{tour}$#',          'history_delete'],
    ['GET',   '#^/achievements/summary$#',    'achievements_summary'],
    ['GET',   '#^/achievements$#',            'achievements_list'],
    ['GET',   '#^/achievements/xp$#',         'achievements_xp_history'],
    ['PATCH', '#^/achievements/featured$#',   'achievements_featured_update'],
    ['GET',   '#^/achievements/categories/([a-z_]+)$#', 'achievements_category'],
    ['GET',   '#^/achievements/([a-z0-9._-]+)$#',       'achievements_detail'],
    ['GET',   '#^/notifications$#',           'notifications_list'],
    ['POST',  '#^/notifications/read$#',      'notifications_read'],
    ['GET',   '#^/riders/(\d+)/showcase$#',   'rider_showcase'],
    ['GET',   '#^/tours/{tour}/checklist$#',  'checklist_get'],
    ['POST',  '#^/tours/{tour}/checklist$#',  'checklist_save'],
    ['GET',   '#^/tours/{tour}/checkins$#',   'checkins_list'],
    ['GET',   '#^/passport$#',                'passport_get'],
    ['GET',   '#^/passport/stamps$#',         'passport_stamps'],
    ['GET',   '#^/passport/timeline$#',       'passport_timeline'],
    ['GET',   '#^/invite/([A-Za-z0-9]{4,8})$#', 'invite_info'],
    ['GET',   '#^/ice$#',                    'live_ice'],
    ['GET',   '#^/monitor/tours$#',          'monitor_tours_list'],
    ['GET',   '#^/monitor/tours/{tour}$#',   'monitor_tour_live'],
];

try {
    // Perlindungan CSRF sederhana: request yang mengubah data wajib membawa header kustom.
    // Browser tidak bisa mengirim header ini lintas situs tanpa izin CORS.
    if ($method !== 'GET' && ($_SERVER['HTTP_X_BRAPP'] ?? '') !== '1') {
        fail('Permintaan ditolak.', 403);
    }

    start_session();

    foreach ($routes as [$m, $pattern, $handler]) {
        $isTour  = str_contains($pattern, '{tour}');
        $pattern = str_replace('{tour}', '([a-z0-9]{1,16})', $pattern);
        if ($m === $method && preg_match($pattern, $path, $match)) {
            $args = array_slice($match, 1);
            // ID tour di URL adalah ID acak; ubah ke ID internal. ID lain tetap angka.
            $args = array_map(fn($a, $i) => $isTour && $i === 0 ? tour_internal_id($a) : (ctype_digit($a) ? (int)$a : $a), $args, array_keys($args));
            $handler(...$args);
        }
    }
    fail('Endpoint tidak ditemukan.', 404);
} catch (HttpError $e) {
    json_out(['error' => $e->getMessage()], $e->status);
} catch (Throwable $e) {
    error_log('[brapp] ' . $e);
    json_out(['error' => 'Terjadi kesalahan di server. Coba lagi sebentar lagi.'], 500);
}
