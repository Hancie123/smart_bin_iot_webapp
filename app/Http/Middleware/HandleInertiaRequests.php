<?php

namespace App\Http\Middleware;

use App\Models\Alert;
use App\Models\BinReport;
use App\Models\DriverMessage;
use App\Models\Incident;
use App\Support\ListenerStatus;
use App\Support\Settings;
use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        $user = $request->user();

        return [
            ...parent::share($request),
            'auth' => [
                'user' => $user?->only('id', 'name', 'email', 'role'),
                'can' => [
                    'manage' => (bool) $user?->isAdmin(),
                    'respond' => (bool) $user?->canRespond(),
                ],
            ],
            'flash' => fn () => $request->session()->get('success'),
            // A device token just issued on the Bins page, shown once.
            'deviceToken' => fn () => $request->session()->get('deviceToken'),
            // Data for the app shell (alert bell, collector status, thresholds) on every page.
            'alertCount' => fn () => $user ? Alert::needsAttention()->count() : 0,
            'unreadMessages' => fn () => $user?->isAdmin() ? DriverMessage::where('from', DriverMessage::FROM_DRIVER)->whereNull('read_at')->count() : 0,
            'openIncidents' => fn () => $user?->isAdmin() ? Incident::open()->count() : 0,
            'openReports' => fn () => $user?->isAdmin() ? BinReport::open()->count() : 0,
            'collector' => fn () => $user ? ListenerStatus::status() : null,
            'settings' => fn () => $user ? Settings::public() : null,
        ];
    }
}
