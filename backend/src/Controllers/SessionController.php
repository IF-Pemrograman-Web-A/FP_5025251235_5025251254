<?php
declare(strict_types=1);

namespace TimeLog\Controllers;

use DateTimeImmutable;
use TimeLog\Core\HttpException;
use TimeLog\Core\Request;
use TimeLog\Core\Response;
use TimeLog\Core\Validator;
use TimeLog\Models\CategoryModel;
use TimeLog\Models\SessionModel;

final class SessionController
{
    private const MAX_SESSION_SECONDS = 24 * 3600;

    public function index(Request $req): void
    {
        $errors = [];
        $filters = [];
        if (isset($req->query['category_id']) && $req->query['category_id'] !== '') {
            $filters['category_id'] = Validator::positiveInt($req->query['category_id'], 'category_id', $errors);
        }
        foreach (['from', 'to'] as $key) {
            if (!empty($req->query[$key])) {
                $d = Validator::date($req->query[$key], $key, $errors);
                $filters[$key] = $d?->format('Y-m-d');
            }
        }
        if ($errors) {
            Validator::fail($errors);
        }

        $page = max(1, (int) ($req->query['page'] ?? 1));
        $perPage = min(100, max(1, (int) ($req->query['per_page'] ?? 20)));
        $result = (new SessionModel())->list($req->userId, $filters, $page, $perPage);

        Response::json([
            'data' => $result['rows'],
            'meta' => [
                'page' => $page,
                'per_page' => $perPage,
                'total' => $result['total'],
                'total_pages' => (int) max(1, ceil($result['total'] / $perPage)),
            ],
        ]);
    }

    /** Sesi yang sedang berjalan (null jika tidak ada). */
    public function active(Request $req): void
    {
        Response::json(['data' => (new SessionModel())->active($req->userId)]);
    }

    public function start(Request $req): void
    {
        $errors = [];
        $categoryId = Validator::positiveInt($req->input('category_id'), 'category_id', $errors);
        if ($errors) {
            Validator::fail($errors);
        }
        $this->requireCategory($req->userId, $categoryId);

        $sessions = new SessionModel();
        if ($sessions->active($req->userId) !== null) {
            throw new HttpException(409, 'Masih ada sesi yang berjalan. Hentikan dulu sebelum memulai yang baru.');
        }
        $id = $sessions->start($req->userId, $categoryId, $this->now());
        Response::json(['data' => $sessions->find($req->userId, $id)], 201);
    }

    /** Hentikan sesi aktif; deskripsi opsional bisa dikirim sekalian. */
    public function stop(Request $req): void
    {
        $errors = [];
        $description = Validator::optionalString($req->input('description'), 'description', 255, $errors);
        if ($errors) {
            Validator::fail($errors);
        }
        $sessions = new SessionModel();
        $active = $sessions->active($req->userId);
        if ($active === null) {
            throw new HttpException(409, 'Tidak ada sesi yang sedang berjalan.');
        }

        $startedAt = new DateTimeImmutable($active['started_at']);
        $endedAt = $this->now();
        $sessions->finish($req->userId, $active['id'], $startedAt, $endedAt, $description);
        Response::json(['data' => $sessions->find($req->userId, $active['id'])]);
    }

    /**
     * Tambah sesi manual atau sinkronisasi dari offline.
     * client_uuid membuat permintaan idempoten: kirim ulang tidak menggandakan data.
     */
    public function store(Request $req): void
    {
        $errors = [];
        $categoryId = Validator::positiveInt($req->input('category_id'), 'category_id', $errors);
        $description = Validator::optionalString($req->input('description'), 'description', 255, $errors);
        $startedAt = Validator::dateTime($req->input('started_at'), 'started_at', $errors);
        $endedAt = Validator::dateTime($req->input('ended_at'), 'ended_at', $errors);

        $uuid = $req->input('client_uuid');
        if ($uuid !== null && (!is_string($uuid)
            || !preg_match('/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/', $uuid))) {
            $errors['client_uuid'] = 'Harus berupa UUID.';
        }
        $this->checkRange($startedAt, $endedAt, $errors);
        if ($errors) {
            Validator::fail($errors);
        }
        $this->requireCategory($req->userId, $categoryId);

        $sessions = new SessionModel();
        if ($uuid !== null) {
            $existing = $sessions->findByUuid($req->userId, $uuid);
            if ($existing !== null) {
                Response::json(['data' => $existing]);
            }
        }
        $id = $sessions->create($req->userId, $categoryId, $description, $startedAt, $endedAt, $uuid);
        Response::json(['data' => $sessions->find($req->userId, $id)], 201);
    }

    public function update(Request $req, array $params): void
    {
        $id = (int) $params['id'];
        $sessions = new SessionModel();
        $current = $sessions->find($req->userId, $id);
        if ($current === null) {
            throw new HttpException(404, 'Sesi tidak ditemukan.');
        }

        $errors = [];
        $categoryId = $current['category_id'];
        if ($req->input('category_id') !== null) {
            $categoryId = Validator::positiveInt($req->input('category_id'), 'category_id', $errors);
        }
        $description = $current['description'];
        if (array_key_exists('description', $req->body)) {
            $description = Validator::optionalString($req->body['description'], 'description', 255, $errors);
        }

        $startedAt = new DateTimeImmutable($current['started_at']);
        $endedAt = $current['ended_at'] !== null ? new DateTimeImmutable($current['ended_at']) : null;
        if ($current['is_active']) {
            // Waktu sesi yang masih berjalan tidak boleh diubah, hanya kategori dan deskripsi.
            if ($req->input('started_at') !== null || $req->input('ended_at') !== null) {
                $errors['started_at'] = 'Waktu sesi yang berjalan tidak dapat diubah.';
            }
        } else {
            if ($req->input('started_at') !== null) {
                $startedAt = Validator::dateTime($req->input('started_at'), 'started_at', $errors) ?? $startedAt;
            }
            if ($req->input('ended_at') !== null) {
                $endedAt = Validator::dateTime($req->input('ended_at'), 'ended_at', $errors) ?? $endedAt;
            }
            $this->checkRange($startedAt, $endedAt, $errors);
        }
        if ($errors) {
            Validator::fail($errors);
        }
        $this->requireCategory($req->userId, $categoryId);

        $sessions->update($req->userId, $id, $categoryId, $description, $startedAt, $endedAt);
        Response::json(['data' => $sessions->find($req->userId, $id)]);
    }

    public function destroy(Request $req, array $params): void
    {
        if (!(new SessionModel())->delete($req->userId, (int) $params['id'])) {
            throw new HttpException(404, 'Sesi tidak ditemukan.');
        }
        Response::noContent();
    }

    private function requireCategory(int $userId, int $categoryId): void
    {
        if ((new CategoryModel())->find($userId, $categoryId) === null) {
            Validator::fail(['category_id' => 'Kategori tidak ditemukan.']);
        }
    }

    private function checkRange(?DateTimeImmutable $start, ?DateTimeImmutable $end, array &$errors): void
    {
        if ($start === null || $end === null) {
            return;
        }
        $seconds = $end->getTimestamp() - $start->getTimestamp();
        if ($seconds <= 0) {
            $errors['ended_at'] = 'Waktu selesai harus setelah waktu mulai.';
        } elseif ($seconds > self::MAX_SESSION_SECONDS) {
            $errors['ended_at'] = 'Durasi satu sesi maksimal 24 jam.';
        } elseif ($end > $this->now()->modify('+5 minutes')) {
            $errors['ended_at'] = 'Waktu selesai tidak boleh di masa depan.';
        }
    }

    private function now(): DateTimeImmutable
    {
        return new DateTimeImmutable('now', Validator::tz());
    }
}
