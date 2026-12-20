<?php
declare(strict_types=1);

namespace TimeLog\Controllers;

use TimeLog\Core\HttpException;
use TimeLog\Core\Request;
use TimeLog\Core\Response;
use TimeLog\Core\Validator;
use TimeLog\Models\CategoryModel;

final class CategoryController
{
    public function index(Request $req): void
    {
        Response::json(['data' => (new CategoryModel())->all($req->userId)]);
    }

    public function store(Request $req): void
    {
        [$name, $color] = $this->validated($req, null);
        $model = new CategoryModel();
        $id = $model->create($req->userId, $name, $color);
        Response::json(['data' => $model->find($req->userId, $id)], 201);
    }

    public function update(Request $req, array $params): void
    {
        $id = (int) $params['id'];
        $model = new CategoryModel();
        $this->findOrFail($model, $req->userId, $id);
        [$name, $color] = $this->validated($req, $id);
        $model->update($req->userId, $id, $name, $color);
        Response::json(['data' => $model->find($req->userId, $id)]);
    }

    /** Kategori yang masih punya sesi ditolak (409) kecuali ?force=1. */
    public function destroy(Request $req, array $params): void
    {
        $id = (int) $params['id'];
        $model = new CategoryModel();
        $this->findOrFail($model, $req->userId, $id);

        $force = ($req->query['force'] ?? '') === '1';
        $count = $model->sessionCount($req->userId, $id);
        if ($count > 0 && !$force) {
            throw new HttpException(
                409,
                "Kategori ini dipakai oleh $count sesi. Hapus dengan force=1 untuk ikut menghapus sesinya."
            );
        }
        $model->delete($req->userId, $id, $force);
        Response::noContent();
    }

    private function findOrFail(CategoryModel $model, int $userId, int $id): array
    {
        $category = $model->find($userId, $id);
        if ($category === null) {
            throw new HttpException(404, 'Kategori tidak ditemukan.');
        }
        return $category;
    }

    /** @return array{0:string,1:string} */
    private function validated(Request $req, ?int $exceptId): array
    {
        $errors = [];
        $name = Validator::string($req->input('name'), 'name', 1, 60, $errors);
        $color = Validator::color($req->input('color', '#6366f1'), 'color', $errors);
        if ($name !== null && (new CategoryModel())->nameTaken($req->userId, $name, $exceptId)) {
            $errors['name'] = 'Nama kategori sudah dipakai.';
        }
        if ($errors) {
            Validator::fail($errors);
        }
        return [$name, $color];
    }
}
