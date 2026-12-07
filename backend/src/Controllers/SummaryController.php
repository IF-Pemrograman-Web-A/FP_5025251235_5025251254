<?php
declare(strict_types=1);

namespace TimeLog\Controllers;

use DateInterval;
use DateTimeImmutable;
use TimeLog\Core\Database;
use TimeLog\Core\Request;
use TimeLog\Core\Response;
use TimeLog\Core\Validator;

/**
 * GET /summary?period=day|week|month|year&date=YYYY-MM-DD
 * Ringkasan waktu per kategori dan deret waktu untuk grafik.
 * Sesi dihitung berdasarkan waktu mulainya (started_at).
 */
final class SummaryController
{
    private const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

    public function index(Request $req): void
    {
        $errors = [];
        $period = $req->query['period'] ?? 'day';
        if (!in_array($period, ['day', 'week', 'month', 'year'], true)) {
            $errors['period'] = 'Harus salah satu dari: day, week, month, year.';
        }
        $anchor = new DateTimeImmutable('today', Validator::tz());
        if (!empty($req->query['date'])) {
            $anchor = Validator::date($req->query['date'], 'date', $errors) ?? $anchor;
        }
        if ($errors) {
            Validator::fail($errors);
        }

        [$start, $end] = $this->range($period, $anchor);
        [$prevStart, $prevEnd] = $this->previousRange($period, $start);
        $userId = $req->userId;

        $byCategory = $this->totalsByCategory($userId, $start, $end);
        $totalSeconds = array_sum(array_column($byCategory, 'total_seconds'));
        $sessionCount = array_sum(array_column($byCategory, 'session_count'));
        $previousTotal = array_sum(array_column($this->totalsByCategory($userId, $prevStart, $prevEnd), 'total_seconds'));

        Response::json([
            'period' => $period,
            'range' => [
                'start' => $start->format('Y-m-d'),
                'end' => $end->modify('-1 day')->format('Y-m-d'),
            ],
            'total_seconds' => $totalSeconds,
            'session_count' => $sessionCount,
            'previous_total_seconds' => $previousTotal,
            'by_category' => $byCategory,
            'series' => $this->series($userId, $period, $start, $end, $byCategory),
        ]);
    }

    /** @return array{0:DateTimeImmutable,1:DateTimeImmutable} [awal, akhir) */
    private function range(string $period, DateTimeImmutable $d): array
    {
        return match ($period) {
            'day' => [$d->setTime(0, 0), $d->setTime(0, 0)->modify('+1 day')],
            'week' => [
                $d->modify('monday this week')->setTime(0, 0),
                $d->modify('monday this week')->setTime(0, 0)->modify('+7 days'),
            ],
            'month' => [
                $d->modify('first day of this month')->setTime(0, 0),
                $d->modify('first day of next month')->setTime(0, 0),
            ],
            default => [
                $d->setDate((int) $d->format('Y'), 1, 1)->setTime(0, 0),
                $d->setDate((int) $d->format('Y') + 1, 1, 1)->setTime(0, 0),
            ],
        };
    }

    /** @return array{0:DateTimeImmutable,1:DateTimeImmutable} */
    private function previousRange(string $period, DateTimeImmutable $start): array
    {
        $prev = match ($period) {
            'day' => $start->modify('-1 day'),
            'week' => $start->modify('-7 days'),
            'month' => $start->modify('first day of previous month'),
            default => $start->modify('-1 year'),
        };
        return $this->range($period, $prev);
    }

    private function totalsByCategory(int $userId, DateTimeImmutable $start, DateTimeImmutable $end): array
    {
        $stmt = Database::pdo()->prepare(
            'SELECT c.id, c.name, c.color,
                    SUM(s.duration_seconds) AS total_seconds, COUNT(*) AS session_count
             FROM sessions s
             JOIN categories c ON c.id = s.category_id
             WHERE s.user_id = ? AND s.ended_at IS NOT NULL
               AND s.started_at >= ? AND s.started_at < ?
             GROUP BY c.id, c.name, c.color
             ORDER BY total_seconds DESC'
        );
        $stmt->execute([$userId, $start->format('Y-m-d H:i:s'), $end->format('Y-m-d H:i:s')]);
        return array_map(static fn (array $r): array => [
            'category_id' => (int) $r['id'],
            'name' => $r['name'],
            'color' => $r['color'],
            'total_seconds' => (int) $r['total_seconds'],
            'session_count' => (int) $r['session_count'],
        ], $stmt->fetchAll());
    }

    /**
     * Deret waktu: day per jam, week/month per tanggal, year per bulan.
     * Setiap kategori punya satu dataset berisi detik per bucket (bucket kosong = 0).
     */
    private function series(int $userId, string $period, DateTimeImmutable $start, DateTimeImmutable $end, array $byCategory): array
    {
        [$bucketSql, $labels, $keys] = $this->buckets($period, $start, $end);

        $stmt = Database::pdo()->prepare(
            "SELECT s.category_id, $bucketSql AS bucket, SUM(s.duration_seconds) AS total
             FROM sessions s
             WHERE s.user_id = ? AND s.ended_at IS NOT NULL
               AND s.started_at >= ? AND s.started_at < ?
             GROUP BY s.category_id, bucket"
        );
        $stmt->execute([$userId, $start->format('Y-m-d H:i:s'), $end->format('Y-m-d H:i:s')]);

        $matrix = [];
        foreach ($stmt->fetchAll() as $row) {
            $matrix[(int) $row['category_id']][(string) $row['bucket']] = (int) $row['total'];
        }

        $datasets = [];
        foreach ($byCategory as $cat) {
            $data = [];
            foreach ($keys as $key) {
                $data[] = $matrix[$cat['category_id']][(string) $key] ?? 0;
            }
            $datasets[] = [
                'category_id' => $cat['category_id'],
                'name' => $cat['name'],
                'color' => $cat['color'],
                'data' => $data,
            ];
        }
        return ['labels' => $labels, 'datasets' => $datasets];
    }

    /** @return array{0:string,1:string[],2:array<int,string|int>} [ekspresi SQL, label, kunci bucket] */
    private function buckets(string $period, DateTimeImmutable $start, DateTimeImmutable $end): array
    {
        if ($period === 'day') {
            $labels = [];
            $keys = range(0, 23);
            foreach ($keys as $h) {
                $labels[] = sprintf('%02d', $h);
            }
            return ['HOUR(s.started_at)', $labels, $keys];
        }
        if ($period === 'year') {
            return ['MONTH(s.started_at)', self::MONTHS, range(1, 12)];
        }
        $labels = [];
        $keys = [];
        for ($d = $start; $d < $end; $d = $d->add(new DateInterval('P1D'))) {
            $keys[] = $d->format('Y-m-d');
            $labels[] = $period === 'week' ? $d->format('D j') : $d->format('j');
        }
        return ['DATE_FORMAT(s.started_at, \'%Y-%m-%d\')', $labels, $keys];
    }
}
