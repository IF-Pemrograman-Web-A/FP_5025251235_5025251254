<?php
declare(strict_types=1);

/**
 * Front controller REST API TimeLog.
 * Semua request (selain file statis) diarahkan ke sini oleh .htaccess.
 */

use TimeLog\Core\Env;
use TimeLog\Core\HttpException;
use TimeLog\Core\Request;
use TimeLog\Core\Response;
use TimeLog\Core\Router;

spl_autoload_register(static function (string $class): void {
    $prefix = 'TimeLog\\';
    if (strncmp($class, $prefix, strlen($prefix)) !== 0) {
        return;
    }
    $file = __DIR__ . '/src/' . str_replace('\\', '/', substr($class, strlen($prefix))) . '.php';
    if (is_file($file)) {
        require $file;
    }
});

Env::load(__DIR__ . '/.env');
date_default_timezone_set(Env::get('APP_TIMEZONE', 'Asia/Jakarta'));

// CORS
header('Access-Control-Allow-Origin: ' . Env::get('CORS_ORIGIN', '*'));
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Vary: Origin');
header('X-Content-Type-Options: nosniff');
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

try {
    $basePath = str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? ''));
    $request = Request::fromGlobals($basePath === '/' ? '' : $basePath);

    $router = new Router();
    (require __DIR__ . '/routes.php')($router);
    $router->dispatch($request);
} catch (HttpException $e) {
    Response::error($e->getMessage(), $e->status, $e->fields);
} catch (PDOException $e) {
    error_log('[TimeLog] DB error: ' . $e->getMessage());
    Response::error('Terjadi kesalahan pada database.', 500);
} catch (Throwable $e) {
    error_log('[TimeLog] ' . $e->getMessage());
    Response::error('Terjadi kesalahan pada server.', 500);
}
