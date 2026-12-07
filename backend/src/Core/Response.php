<?php
declare(strict_types=1);

namespace TimeLog\Core;

final class Response
{
    public static function json(mixed $data, int $status = 200): never
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    public static function error(string $message, int $status, array $fields = []): never
    {
        $error = ['message' => $message];
        if ($fields) {
            $error['fields'] = $fields;
        }
        self::json(['error' => $error], $status);
    }

    public static function noContent(): never
    {
        http_response_code(204);
        exit;
    }
}
