<?php
declare(strict_types=1);

use TimeLog\Controllers\AuthController;
use TimeLog\Controllers\CategoryController;
use TimeLog\Controllers\SessionController;
use TimeLog\Controllers\SummaryController;
use TimeLog\Core\Router;

return static function (Router $r): void {
    // Auth (publik: register, login)
    $r->add('POST', '/auth/register', [AuthController::class, 'register'], false);
    $r->add('POST', '/auth/login', [AuthController::class, 'login'], false);
    $r->add('GET', '/auth/me', [AuthController::class, 'me']);
    $r->add('PUT', '/auth/me', [AuthController::class, 'updateProfile']);
    $r->add('POST', '/auth/avatar', [AuthController::class, 'uploadAvatar']);
    $r->add('DELETE', '/auth/avatar', [AuthController::class, 'deleteAvatar']);

    // Kategori
    $r->add('GET', '/categories', [CategoryController::class, 'index']);
    $r->add('POST', '/categories', [CategoryController::class, 'store']);
    $r->add('PUT', '/categories/{id}', [CategoryController::class, 'update']);
    $r->add('DELETE', '/categories/{id}', [CategoryController::class, 'destroy']);

    // Sesi timer (rute statis harus sebelum rute {id})
    $r->add('GET', '/sessions/active', [SessionController::class, 'active']);
    $r->add('POST', '/sessions/start', [SessionController::class, 'start']);
    $r->add('POST', '/sessions/stop', [SessionController::class, 'stop']);
    $r->add('GET', '/sessions', [SessionController::class, 'index']);
    $r->add('POST', '/sessions', [SessionController::class, 'store']);
    $r->add('PUT', '/sessions/{id}', [SessionController::class, 'update']);
    $r->add('DELETE', '/sessions/{id}', [SessionController::class, 'destroy']);

    // Ringkasan
    $r->add('GET', '/summary', [SummaryController::class, 'index']);
};
