<?php

namespace App\Support;

use App\Models\AuditLog;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Request;

class Audit
{
    /**
     * Record who did what. Called from controllers for every security- or care-relevant action.
     *
     * @param  array<string, mixed>  $properties
     */
    public static function log(string $action, string $description, array $properties = [], ?int $userId = null): void
    {
        AuditLog::create([
            'user_id' => $userId ?? Auth::id(),
            'action' => $action,
            'description' => $description,
            'properties' => $properties ?: null,
            'ip_address' => Request::ip(),
            'created_at' => now(),
        ]);
    }
}
