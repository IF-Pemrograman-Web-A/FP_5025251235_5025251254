<?php
declare(strict_types=1);

namespace TimeLog\Core;

use RuntimeException;

/** Dilempar dari mana saja untuk menghasilkan respons error JSON. */
final class HttpException extends RuntimeException
{
    public function __construct(
        public readonly int $status,
        string $message,
        public readonly array $fields = []
    ) {
        parent::__construct($message);
    }
}
