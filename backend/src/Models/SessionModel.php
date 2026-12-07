<?php
declare(strict_types=1);

namespace TimeLog\Models;

use DateTimeImmutable;
use TimeLog\Core\Database;
use TimeLog\Core\Validator;

final class SessionModel
{
    private const SELECT = 'SELECT s.id, s.category_id, c.name AS category_name, c.color AS category_color,
                                   s.description, s.started_at, s.ended_at, s.duration_seconds, s.client_uuid
                            FROM sessions s
                            JOIN categories c ON c.id = s.category_id';

    /**
     * @param array{category_id?:int, from?:string, to?:string} $filters
     * @return array{rows:array, total:int}
     */
    public function list(int $userId, array $filters, int $page, int $perPage): array
    {
        $where = ['s.user_id = ?'];
        $params = [$userId];
        if (!empty($filters['category_id'])) {
            $where[] = 's.category_id = ?';
            $params[] = $filters['category_id'];
        }
        if (!empty($filters['from'])) {
            $where[] = 's.started_at >= ?';
            $params[] = $filters['from'] . ' 00:00:00';
        }
        if (!empty($filters['to'])) {
            $where[] = 's.started_at < DATE_ADD(?, INTERVAL 1 DAY)';
            $params[] = $filters['to'] . ' 00:00:00';
        }
        $whereSql = ' WHERE ' . implode(' AND ', $where);
        $pdo = Database::pdo();

        $count = $pdo->prepare('SELECT COUNT(*) FROM sessions s' . $whereSql);
        $count->execute($params);
        $total = (int) $count->fetchColumn();

        $offset = max(0, ($page - 1) * $perPage);
        $stmt = $pdo->prepare(
            self::SELECT . $whereSql . " ORDER BY s.started_at DESC, s.id DESC LIMIT $perPage OFFSET $offset"
        );
        $stmt->execute($params);

        return ['rows' => array_map([self::class, 'present'], $stmt->fetchAll()), 'total' => $total];
    }

    public function find(int $userId, int $id): ?array
    {
        $stmt = Database::pdo()->prepare(self::SELECT . ' WHERE s.user_id = ? AND s.id = ? LIMIT 1');
        $stmt->execute([$userId, $id]);
        $row = $stmt->fetch();
        return $row ? self::present($row) : null;
    }

    public function findByUuid(int $userId, string $uuid): ?array
    {
        $stmt = Database::pdo()->prepare(self::SELECT . ' WHERE s.user_id = ? AND s.client_uuid = ? LIMIT 1');
        $stmt->execute([$userId, $uuid]);
        $row = $stmt->fetch();
        return $row ? self::present($row) : null;
    }

    public function active(int $userId): ?array
    {
        $stmt = Database::pdo()->prepare(
            self::SELECT . ' WHERE s.user_id = ? AND s.ended_at IS NULL ORDER BY s.started_at DESC LIMIT 1'
        );
        $stmt->execute([$userId]);
        $row = $stmt->fetch();
        return $row ? self::present($row) : null;
    }

    public function start(int $userId, int $categoryId, DateTimeImmutable $startedAt): int
    {
        $pdo = Database::pdo();
        $pdo->prepare('INSERT INTO sessions (user_id, category_id, started_at) VALUES (?, ?, ?)')
            ->execute([$userId, $categoryId, $startedAt->format('Y-m-d H:i:s')]);
        return (int) $pdo->lastInsertId();
    }

    /** Selesaikan sesi: isi ended_at, hitung durasi, dan (opsional) deskripsi. */
    public function finish(int $userId, int $id, DateTimeImmutable $startedAt, DateTimeImmutable $endedAt, ?string $description): void
    {
        $duration = max(0, $endedAt->getTimestamp() - $startedAt->getTimestamp());
        Database::pdo()->prepare(
            'UPDATE sessions SET ended_at = ?, duration_seconds = ?, description = ? WHERE id = ? AND user_id = ?'
        )->execute([$endedAt->format('Y-m-d H:i:s'), $duration, $description, $id, $userId]);
    }

    public function create(
        int $userId,
        int $categoryId,
        ?string $description,
        DateTimeImmutable $startedAt,
        DateTimeImmutable $endedAt,
        ?string $clientUuid
    ): int {
        $duration = max(0, $endedAt->getTimestamp() - $startedAt->getTimestamp());
        $pdo = Database::pdo();
        $pdo->prepare(
            'INSERT INTO sessions (user_id, category_id, description, started_at, ended_at, duration_seconds, client_uuid)
             VALUES (?, ?, ?, ?, ?, ?, ?)'
        )->execute([
            $userId, $categoryId, $description,
            $startedAt->format('Y-m-d H:i:s'), $endedAt->format('Y-m-d H:i:s'), $duration, $clientUuid,
        ]);
        return (int) $pdo->lastInsertId();
    }

    public function update(
        int $userId,
        int $id,
        int $categoryId,
        ?string $description,
        DateTimeImmutable $startedAt,
        ?DateTimeImmutable $endedAt
    ): void {
        $duration = $endedAt ? max(0, $endedAt->getTimestamp() - $startedAt->getTimestamp()) : null;
        Database::pdo()->prepare(
            'UPDATE sessions SET category_id = ?, description = ?, started_at = ?, ended_at = ?, duration_seconds = ?
             WHERE id = ? AND user_id = ?'
        )->execute([
            $categoryId, $description, $startedAt->format('Y-m-d H:i:s'),
            $endedAt?->format('Y-m-d H:i:s'), $duration, $id, $userId,
        ]);
    }

    public function delete(int $userId, int $id): bool
    {
        $stmt = Database::pdo()->prepare('DELETE FROM sessions WHERE id = ? AND user_id = ?');
        $stmt->execute([$id, $userId]);
        return $stmt->rowCount() > 0;
    }

    /** Ubah baris DB menjadi bentuk respons API (waktu ISO 8601 dengan offset zona). */
    public static function present(array $row): array
    {
        $tz = Validator::tz();
        $iso = static fn (?string $v): ?string =>
            $v === null ? null : (new DateTimeImmutable($v, $tz))->format('c');
        return [
            'id' => (int) $row['id'],
            'category_id' => (int) $row['category_id'],
            'category_name' => $row['category_name'],
            'category_color' => $row['category_color'],
            'description' => $row['description'],
            'started_at' => $iso($row['started_at']),
            'ended_at' => $iso($row['ended_at']),
            'duration_seconds' => $row['duration_seconds'] === null ? null : (int) $row['duration_seconds'],
            'is_active' => $row['ended_at'] === null,
        ];
    }
}
