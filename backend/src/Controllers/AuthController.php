<?php
declare(strict_types=1);

namespace TimeLog\Controllers;

use TimeLog\Core\Env;
use TimeLog\Core\HttpException;
use TimeLog\Core\Jwt;
use TimeLog\Core\Request;
use TimeLog\Core\Response;
use TimeLog\Core\Validator;
use TimeLog\Models\UserModel;

final class AuthController
{
    private const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
    private const AVATAR_TYPES = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];

    public function register(Request $req): void
    {
        $errors = [];
        $name = Validator::string($req->input('name'), 'name', 2, 100, $errors);
        $email = Validator::string($req->input('email'), 'email', 5, 190, $errors);
        $password = $req->input('password');

        if ($email !== null && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $errors['email'] = 'Format email tidak valid.';
        }
        if (!is_string($password) || strlen($password) < 8 || strlen($password) > 72) {
            $errors['password'] = 'Password harus 8 sampai 72 karakter.';
        }
        if ($errors) {
            Validator::fail($errors);
        }

        $users = new UserModel();
        $email = strtolower($email);
        if ($users->findByEmail($email) !== null) {
            Validator::fail(['email' => 'Email sudah terdaftar.']);
        }

        $id = $users->create($name, $email, password_hash($password, PASSWORD_BCRYPT));
        $user = $users->findById($id);
        Response::json(['token' => $this->issueToken($id), 'user' => UserModel::present($user)], 201);
    }

    public function login(Request $req): void
    {
        $email = strtolower(trim((string) $req->input('email', '')));
        $password = (string) $req->input('password', '');

        $users = new UserModel();
        $user = $email !== '' ? $users->findByEmail($email) : null;
        if ($user === null || !password_verify($password, $user['password_hash'])) {
            throw new HttpException(401, 'Email atau password salah.');
        }
        Response::json(['token' => $this->issueToken((int) $user['id']), 'user' => UserModel::present($user)]);
    }

    public function me(Request $req): void
    {
        Response::json(['user' => UserModel::present($this->currentUser($req))]);
    }

    public function updateProfile(Request $req): void
    {
        $user = $this->currentUser($req);
        $users = new UserModel();
        $errors = [];

        $name = Validator::string($req->input('name', $user['name']), 'name', 2, 100, $errors);

        // Email dan password bersifat opsional: kosong/tidak dikirim = tidak berubah.
        $email = $user['email'];
        $newEmail = $req->input('email');
        if ($newEmail !== null && $newEmail !== '') {
            $candidate = Validator::string($newEmail, 'email', 5, 190, $errors);
            if ($candidate !== null) {
                $candidate = strtolower($candidate);
                $other = filter_var($candidate, FILTER_VALIDATE_EMAIL) ? $users->findByEmail($candidate) : null;
                if (!filter_var($candidate, FILTER_VALIDATE_EMAIL)) {
                    $errors['email'] = 'Format email tidak valid.';
                } elseif ($other !== null && (int) $other['id'] !== $req->userId) {
                    $errors['email'] = 'Email sudah terdaftar.';
                } else {
                    $email = $candidate;
                }
            }
        }

        $passwordHash = null;
        $password = $req->input('password');
        if ($password !== null && $password !== '') {
            if (!is_string($password) || strlen($password) < 8 || strlen($password) > 72) {
                $errors['password'] = 'Password harus 8 sampai 72 karakter.';
            } else {
                $passwordHash = password_hash($password, PASSWORD_BCRYPT);
            }
        }

        if ($errors) {
            Validator::fail($errors);
        }
        $users->updateProfile($req->userId, $name, $email, $passwordHash);
        Response::json(['user' => UserModel::present($users->findById($req->userId))]);
    }

    /** Unggah foto profil: validasi ukuran, MIME asli, dan isi gambar. */
    public function uploadAvatar(Request $req): void
    {
        $user = $this->currentUser($req);
        $file = $req->files['avatar'] ?? null;
        if ($file === null || ($file['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
            Validator::fail(['avatar' => 'Pilih file gambar terlebih dahulu.']);
        }
        if ($file['error'] === UPLOAD_ERR_INI_SIZE || $file['error'] === UPLOAD_ERR_FORM_SIZE
            || $file['size'] > self::AVATAR_MAX_BYTES) {
            Validator::fail(['avatar' => 'Ukuran file maksimal 2 MB.']);
        }
        if ($file['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'])) {
            throw new HttpException(400, 'Unggah file gagal. Coba lagi.');
        }

        $mime = (new \finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
        if (!isset(self::AVATAR_TYPES[$mime]) || @getimagesize($file['tmp_name']) === false) {
            Validator::fail(['avatar' => 'Format harus JPG, PNG, atau WebP.']);
        }

        $dir = dirname(__DIR__, 2) . '/uploads/avatars';
        if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) {
            throw new HttpException(500, 'Folder upload tidak dapat dibuat.');
        }
        $filename = bin2hex(random_bytes(16)) . '.' . self::AVATAR_TYPES[$mime];
        if (!move_uploaded_file($file['tmp_name'], "$dir/$filename")) {
            throw new HttpException(500, 'File gagal disimpan.');
        }

        $this->deleteAvatarFile($user['avatar_path'] ?? null);
        $users = new UserModel();
        $users->updateAvatar($req->userId, 'uploads/avatars/' . $filename);
        Response::json(['user' => UserModel::present($users->findById($req->userId))]);
    }

    public function deleteAvatar(Request $req): void
    {
        $user = $this->currentUser($req);
        $this->deleteAvatarFile($user['avatar_path'] ?? null);
        $users = new UserModel();
        $users->updateAvatar($req->userId, null);
        Response::json(['user' => UserModel::present($users->findById($req->userId))]);
    }

    private function currentUser(Request $req): array
    {
        $user = (new UserModel())->findById((int) $req->userId);
        if ($user === null) {
            throw new HttpException(401, 'Akun tidak ditemukan.');
        }
        return $user;
    }

    private function deleteAvatarFile(?string $path): void
    {
        if ($path === null || !str_starts_with($path, 'uploads/avatars/')) {
            return;
        }
        $full = dirname(__DIR__, 2) . '/' . $path;
        if (is_file($full)) {
            @unlink($full);
        }
    }

    private function issueToken(int $userId): string
    {
        $ttl = (int) Env::get('JWT_TTL_HOURS', '168');
        return Jwt::encode(['sub' => $userId, 'iat' => time(), 'exp' => time() + $ttl * 3600]);
    }
}
