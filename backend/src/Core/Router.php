<?php
declare(strict_types=1);

namespace TimeLog\Core;

final class Router
{
    /** @var array<int, array{method:string, regex:string, handler:array, auth:bool}> */
    private array $routes = [];

    public function add(string $method, string $pattern, array $handler, bool $auth = true): void
    {
        $regex = '#^' . preg_replace('#\{(\w+)\}#', '(?P<$1>[^/]+)', $pattern) . '$#';
        $this->routes[] = [
            'method' => strtoupper($method),
            'regex' => $regex,
            'handler' => $handler,
            'auth' => $auth,
        ];
    }

    public function dispatch(Request $request): never
    {
        $pathMatched = false;
        foreach ($this->routes as $route) {
            if (!preg_match($route['regex'], $request->path, $matches)) {
                continue;
            }
            $pathMatched = true;
            if ($route['method'] !== $request->method) {
                continue;
            }
            if ($route['auth']) {
                \TimeLog\Middleware\Auth::handle($request);
            }
            $params = array_filter($matches, 'is_string', ARRAY_FILTER_USE_KEY);
            [$class, $action] = $route['handler'];
            (new $class())->$action($request, $params);
            exit;
        }
        if ($pathMatched) {
            throw new HttpException(405, 'Metode HTTP tidak diizinkan untuk endpoint ini.');
        }
        throw new HttpException(404, 'Endpoint tidak ditemukan.');
    }
}
