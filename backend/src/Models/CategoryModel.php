<?php
declare(strict_types=1);

namespace TimeLog\Models;

use TimeLog\Core\Database;

final class CategoryModel
{
    /** Semua kategori milik user beserta jumlah sesi dan total detiknya. */
    public function all(int $userId): array
    {
        $sql = 'SELECT c.id, c.name, c.color, c.created_at,
                       COUNT(s.id) AS session_count,
                       COALESCE(SUM(s.duration_seconds), 0) AS total_seconds
                FROM categories c
                LEFT JOIN sessions s ON s.category_id = c.id AND s.ended_at IS NOT NULL
                WHERE c.user_id = ?
                GROUP BY c.id, c.name, c.color, c.created_at
                ORDER BY c.name ASC';
        $stmt = Database::pdo()->prepare($sql);
        $stmt->execute([$userId]);
        return array_map([self::class, 'present'], $stmt->fetchAll());
    }

    public function find(int $userId, int $id): ?array
    {
        $stmt = Database::pdo()->prepare(
            'SELECT id, name, color, created_at FROM categories WHERE id = ? AND user_id = ? LIMIT 1'
        );
        $stmt->execute([$id, $userId]);
        $row = $stmt->fetch();
        return $row ? self::present($row) : null;
    }

    public function nameTaken(int $userId, string $name, ?int $exceptId = null): bool
    {
        $stmt = Database::pdo()->prepare(
            'SELECT 1 FROM categories WHERE user_id = ? AND name = ? AND id <> ? LIMIT 1'
        );
        $stmt->execute([$userId, $name, $exceptId ?? 0]);
        return (bool) $stmt->fetchColumn();
    }

    public function create(int $userId, string $name, string $color): int
    {
        $pdo = Database::pdo();
        $pdo->prepare('INSERT INTO categories (user_id, name, color) VALUES (?, ?, ?)')
            ->execute([$userId, $name, $color]);
        return (int) $pdo->lastInsertId();
    }

    public function update(int $userId, int $id, string $name, string $color): void
    {
        Database::pdo()
            ->prepare('UPDATE categories SET name = ?, color = ? WHERE id = ? AND user_id = ?')
            ->execute([$name, $color, $id, $userId]);
    }

    public function sessionCount(int $userId, int $id): int
    {
        $stmt = Database::pdo()->prepare(
            'SELECT COUNT(*) FROM sessions WHERE category_id = ? AND user_id = ?'
        );
        $stmt->execute([$id, $userId]);
        return (int) $stmt->fetchColumn();
    }

    /** Hapus kategori; $withSessions = true ikut menghapus seluruh sesinya. */
    public function delete(int $userId, int $id, bool $withSessions): void
    {
        $pdo = Database::pdo();
        $pdo->beginTransaction();
        try {
            if ($withSessions) {
                $pdo->prepare('DELETE FROM sessions WHERE category_id = ? AND user_id = ?')
                    ->execute([$id, $userId]);
            }
            $pdo->prepare('DELETE FROM categories WHERE id = ? AND user_id = ?')
                ->execute([$id, $userId]);
            $pdo->commit();
        } catch (\Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
    }

    public static function present(array $row): array
    {
        $out = [
            'id' => (int) $row['id'],
            'name' => $row['name'],
            'color' => $row['color'],
            'created_at' => $row['created_at'],
        ];
        if (isset($row['session_count'])) {
            $out['session_count'] = (int) $row['session_count'];
            $out['total_seconds'] = (int) $row['total_seconds'];
        }
        return $out;
    }
}
