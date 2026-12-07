<?php
declare(strict_types=1);

namespace TimeLog\Middleware;

use TimeLog\Core\HttpException;
use TimeLog\Core\Jwt;
use TimeLog\Core\Request;

final class Auth
{
    /** Pastikan token Bearer valid, lalu isi $request->userId. */
    public static function handle(Request $request): void
    {
        $token = $request->bearerToken();
        $payload = $token !== null ? Jwt::decode($token) : null;
        if ($payload === null || !isset($payload['sub'])) {
            throw new HttpException(401, 'Belum login atau sesi sudah berakhir.');
        }
        $request->userId = (int) $payload['sub'];
    }
}
