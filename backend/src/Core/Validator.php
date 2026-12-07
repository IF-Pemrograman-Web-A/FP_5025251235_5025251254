<?php
declare(strict_types=1);

namespace TimeLog\Core;

use DateTimeImmutable;
use DateTimeZone;
use Throwable;

/** Kumpulan helper validasi. Semua melempar HttpException 422 bila gagal. */
final class Validator
{
    /** @param array<string,string> $errors */
    public static function fail(array $errors): never
    {
        throw new HttpException(422, 'Data yang dikirim tidak valid.', $errors);
    }

    public static function string(mixed $value, string $field, int $min, int $max, array &$errors): ?string
    {
        if (!is_string($value)) {
            $errors[$field] = 'Wajib diisi.';
            return null;
        }
        $value = trim($value);
        $len = mb_strlen($value);
        if ($len < $min || $len > $max) {
            $errors[$field] = $min > 0
                ? "Panjang harus $min sampai $max karakter."
                : "Maksimal $max karakter.";
            return null;
        }
        return $value;
    }

    public static function optionalString(mixed $value, string $field, int $max, array &$errors): ?string
    {
        if ($value === null || (is_string($value) && trim($value) === '')) {
            return null;
        }
        return self::string($value, $field, 1, $max, $errors);
    }

    public static function positiveInt(mixed $value, string $field, array &$errors): ?int
    {
        if (is_int($value) || (is_string($value) && ctype_digit($value))) {
            $int = (int) $value;
            if ($int > 0) {
                return $int;
            }
        }
        $errors[$field] = 'Harus berupa angka positif.';
        return null;
    }

    public static function color(mixed $value, string $field, array &$errors): ?string
    {
        if (is_string($value) && preg_match('/^#[0-9a-fA-F]{6}$/', $value)) {
            return strtolower($value);
        }
        $errors[$field] = 'Format warna harus #RRGGBB.';
        return null;
    }

    /** Terima ISO 8601 (mis. dari browser) atau "Y-m-d H:i:s"; hasilnya waktu zona aplikasi. */
    public static function dateTime(mixed $value, string $field, array &$errors): ?DateTimeImmutable
    {
        if (!is_string($value) || $value === '') {
            $errors[$field] = 'Wajib diisi.';
            return null;
        }
        try {
            return (new DateTimeImmutable($value))->setTimezone(self::tz());
        } catch (Throwable) {
            $errors[$field] = 'Format tanggal dan waktu tidak valid.';
            return null;
        }
    }

    /** Tanggal YYYY-MM-DD. */
    public static function date(mixed $value, string $field, array &$errors): ?DateTimeImmutable
    {
        if (is_string($value) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $value)) {
            $d = DateTimeImmutable::createFromFormat('!Y-m-d', $value, self::tz());
            if ($d !== false && $d->format('Y-m-d') === $value) {
                return $d;
            }
        }
        $errors[$field] = 'Format tanggal harus YYYY-MM-DD.';
        return null;
    }

    public static function tz(): DateTimeZone
    {
        return new DateTimeZone(Env::get('APP_TIMEZONE', 'Asia/Jakarta'));
    }
}
