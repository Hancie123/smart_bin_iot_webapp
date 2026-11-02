<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;

/**
 * SQL fragments that differ between the databases the app runs on (PostgreSQL, MySQL/MariaDB,
 * and SQLite in tests).
 */
class Sql
{
    /**
     * Seconds since the Unix epoch for a timestamp column, as a number.
     */
    public static function epoch(string $column): string
    {
        return match (DB::connection()->getDriverName()) {
            'sqlite' => "CAST(strftime('%s', {$column}) AS REAL)",
            'mysql', 'mariadb' => "UNIX_TIMESTAMP({$column})",
            default => "EXTRACT(EPOCH FROM {$column})",
        };
    }
}
