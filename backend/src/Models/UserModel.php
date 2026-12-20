<?php
declare(strict_types=1);

namespace TimeLog\Models;

use TimeLog\Core\Database;

final class UserModel
{
    public function findByEmail(string $email): ?array
    {
        $stmt = Database::pdo()->prepare('SELECT * FROM users WHERE email = ? LIMIT 1');
        $stmt->execute([$email]);
        return $stmt->fetch() ?: null;
    }

    public function findById(int $id): ?array
    {
        $stmt = Database::pdo()->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
        return $stmt->fetch() ?: null;
    }

    public function create(string $name, string $email, string $passwordHash): int
    {
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)');
        $stmt->execute([$name, $email, $passwordHash]);
        return (int) $pdo->lastInsertId();
    }

    /** Ubah nama dan email; password hanya diganti bila $passwordHash diberikan. */
    public function updateProfile(int $id, string $name, string $email, ?string $passwordHash): void
    {
        if ($passwordHash === null) {
            Database::pdo()
                ->prepare('UPDATE users SET name = ?, email = ? WHERE id = ?')
                ->execute([$name, $email, $id]);
            return;
        }
        Database::pdo()
            ->prepare('UPDATE users SET name = ?, email = ?, password_hash = ? WHERE id = ?')
            ->execute([$name, $email, $passwordHash, $id]);
    }

    public function updateAvatar(int $id, ?string $path): void
    {
        Database::pdo()->prepare('UPDATE users SET avatar_path = ? WHERE id = ?')->execute([$path, $id]);
    }

    /** Bentuk aman untuk dikirim ke klien (tanpa hash password). */
    public static function present(array $user): array
    {
        $avatarUrl = null;
        if (!empty($user['avatar_path'])) {
            $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
                || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https' ? 'https' : 'http';
            $dir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '')), '/');
            $avatarUrl = "$scheme://" . ($_SERVER['HTTP_HOST'] ?? 'localhost') . "$dir/" . $user['avatar_path'];
        }
        return [
            'id' => (int) $user['id'],
            'name' => $user['name'],
            'email' => $user['email'],
            'avatar_url' => $avatarUrl,
            'created_at' => $user['created_at'],
        ];
    }
}
