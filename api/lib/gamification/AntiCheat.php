<?php
declare(strict_types=1);

/**
 * Multi-Signal Fake GPS & Telemetry Anomaly Analyzer.
 *
 * Di browser/PWA, flag isFromMockProvider OS tidak tersedia, sehingga deteksi
 * menggabungkan 5 sinyal telemetri GPS & sensor gerak menjadi skor risiko (0..100):
 *   - score < 40  -> 'verified' (sah)
 *   - 40..69      -> 'flagged'  (anomali GPS, ditahan dari XP/badge/paspor)
 *   - score >= 70 -> 'rejected' (terindikasi kuat Fake GPS, ditolak)
 */
final class AntiCheat
{
    public const SCORE_FLAGGED  = 40;
    public const SCORE_REJECTED = 70;

    /**
     * Analisis urutan titik mentah `positions` milik 1 rider dalam 1 tour.
     *
     * @param array<int, array> $pts Baris dari tabel positions (lat, lng, speed, accuracy, altitude, motion, recorded_at)
     * @param float $avgKmh Rata-rata kecepatan hasil ringkasan track
     * @return array{score: int, status: string, flags: string[]}
     */
    public static function analyze(array $pts, float $avgKmh): array
    {
        $score = 0;
        $flags = [];

        $n = count($pts);
        if ($n < 2) {
            return ['score' => 0, 'status' => 'verified', 'flags' => []];
        }

        // 1. Rata-rata kecepatan tidak masuk akal untuk motor touring
        if ($avgKmh > AchievementCatalog::MAX_PLAUSIBLE_AVG_KMH) {
            $score += 50;
            $flags[] = 'impossible_avg_speed';
        }

        // 2. Teleportasi & akselerasi mustahil + urutan timestamp
        $teleports = 0;
        $extremeAccel = 0;
        $backwardsTs = 0;
        $prev = null;
        $prevSegSpeed = null;

        $accuracies = [];
        $movingSpeeds = [];
        $movingMotions = [];

        foreach ($pts as $row) {
            $lat = (float)$row['lat'];
            $lng = (float)$row['lng'];
            $t   = (int)$row['recorded_at'];
            $spd = $row['speed'] === null ? null : (float)$row['speed'];
            $acc = $row['accuracy'] === null ? null : (float)$row['accuracy'];
            $mot = $row['motion'] === null ? null : (float)$row['motion'];

            if ($acc !== null && $acc >= 0) {
                $accuracies[] = round($acc, 2);
            }
            if ($spd !== null && $spd > 5.0) { // > 18 km/jam
                $movingSpeeds[] = round($spd, 2);
            }

            if ($prev !== null) {
                $dt = $t - $prev['t'];
                if ($dt < 0) {
                    $backwardsTs++;
                } elseif ($dt > 0) {
                    $d = self::distM($prev['lat'], $prev['lng'], $lat, $lng);
                    $segSpeed = $d / $dt; // m/s
                    if ($segSpeed > 70.0 && $d > 300) { // > 252 km/jam & lompat > 300 m
                        $teleports++;
                    }
                    if ($prevSegSpeed !== null && $dt <= 30) {
                        $accel = abs($segSpeed - $prevSegSpeed) / $dt;
                        if ($accel > 20.0 && $d > 100) {
                            $extremeAccel++;
                        }
                    }
                    // Kumpulkan sampel motion saat GPS benar-benar melaju > 25 km/jam (7 m/s)
                    if ($mot !== null && $segSpeed > 7.0 && $segSpeed < 70.0) {
                        $movingMotions[] = $mot;
                    }
                    $prevSegSpeed = $segSpeed;
                }
            }
            $prev = ['lat' => $lat, 'lng' => $lng, 't' => $t];
        }

        if ($teleports >= 2) {
            $score += 45;
            $flags[] = 'teleport';
        } elseif ($teleports === 1) {
            $score += 25;
            $flags[] = 'gps_jump';
        }

        if ($extremeAccel >= 3) {
            $score += 25;
            $flags[] = 'impossible_acceleration';
        }

        if ($backwardsTs >= 1) {
            $score += 35;
            $flags[] = 'timestamp_anomaly';
        }

        // 3. Akurasi GPS konstan sintetis (ciri khas kuat app Fake GPS: tepat 1.0 / 3.0 / 5.0 m terus-menerus)
        if (count($accuracies) >= 8) {
            $uniqueAcc = count(array_unique($accuracies));
            if ($uniqueAcc === 1) {
                $score += 35;
                $flags[] = 'constant_accuracy';
            }
        }

        // 4. Kecepatan konstan sintetis tanpa fluktuasi sama sekali
        if (count($movingSpeeds) >= 8) {
            $uniqueSpd = count(array_unique($movingSpeeds));
            if ($uniqueSpd === 1) {
                $score += 25;
                $flags[] = 'synthetic_speed';
            }
        }

        // 5. Sensor gerak HP (accelerometer): GPS melaju > 25 km/j tapi HP diam total (di atas meja)
        if (count($movingMotions) >= 6) {
            $avgMotion = array_sum($movingMotions) / count($movingMotions);
            if ($avgMotion < 0.08) {
                $score += 45;
                $flags[] = 'stationary_motion';
            }
        }

        $score = min(100, $score);
        $status = $score >= self::SCORE_REJECTED
            ? 'rejected'
            : ($score >= self::SCORE_FLAGGED ? 'flagged' : 'verified');

        return [
            'score'  => $score,
            'status' => $status,
            'flags'  => $flags,
        ];
    }

    private static function distM(float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        $r = deg2rad(1);
        $h = sin(($lat2 - $lat1) * $r / 2) ** 2
           + cos($lat1 * $r) * cos($lat2 * $r) * sin(($lng2 - $lng1) * $r / 2) ** 2;
        return 2 * 6371000.0 * asin(min(1.0, sqrt($h)));
    }
}
