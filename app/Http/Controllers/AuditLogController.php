<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class AuditLogController extends Controller
{
    public function index(Request $request): Response
    {
        $actions = AuditLog::distinct()->orderBy('action')->pluck('action');
        $action = $actions->contains($request->query('action')) ? $request->query('action') : null;

        return Inertia::render('AuditLog', [
            'entries' => AuditLog::with('user:id,name,email')
                ->when($action, fn ($q) => $q->where('action', $action))
                ->latest('created_at')
                ->paginate(30)
                ->withQueryString()
                ->through(fn (AuditLog $entry) => [
                    'id' => $entry->id,
                    'action' => $entry->action,
                    'description' => $entry->description,
                    'user' => $entry->user?->name ?? 'System',
                    'ip' => $entry->ip_address,
                    'at' => $entry->created_at->toIso8601ZuluString(),
                ]),
            'actions' => $actions,
            'filters' => ['action' => $action],
        ]);
    }
}
