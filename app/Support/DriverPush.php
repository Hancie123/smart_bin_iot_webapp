<?php

namespace App\Support;

use App\Models\Bin;
use App\Models\DriverMessage;
use App\Models\PushToken;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/**
 * Push notifications to the driver app through Expo's push service: a bin in a driver's zone
 * filled up, or an admin changed something that alters their round. Sending never breaks the
 * caller; tokens Expo reports as unregistered are removed.
 */
class DriverPush
{
    /**
     * Expo accepts up to this many messages per request.
     */
    protected const BATCH = 100;

    /**
     * Tell the drivers who collect this bin (its zone's drivers and drivers with no zone).
     */
    public static function binFull(Bin $bin): void
    {
        self::send(
            self::driversFor($bin->zone_id),
            "Bin full: {$bin->name}",
            "{$bin->name} is {$bin->fill_percent}% full".($bin->address ? " at {$bin->address}" : '').'. It is on your round.',
            ['type' => 'bin_full', 'bin_id' => $bin->id],
        );
    }

    /**
     * Tell drivers their round changed, so the app re-plans.
     *
     * @param  Collection<int, User>|null  $drivers  every driver when null
     */
    public static function roundChanged(?Collection $drivers, string $reason): void
    {
        self::send(
            $drivers ?? User::where('role', User::ROLE_DRIVER)->get(),
            'Your round changed',
            $reason,
            ['type' => 'round_changed'],
        );
    }

    /**
     * Tell a driver dispatch wrote to them; tapping it opens the conversation.
     */
    public static function message(User $driver, DriverMessage $message): void
    {
        self::send(
            $driver->newCollection([$driver]),
            $message->sender ? "Dispatch · {$message->sender->name}" : 'Dispatch',
            Str::limit($message->body, 150),
            ['type' => 'message', 'message_id' => $message->id],
        );
    }

    /**
     * @return Collection<int, User>
     */
    public static function driversFor(?int $zoneId): Collection
    {
        return User::where('role', User::ROLE_DRIVER)
            ->where(fn ($q) => $q->whereNull('zone_id')->when($zoneId, fn ($q) => $q->orWhere('zone_id', $zoneId)))
            ->get();
    }

    /**
     * @param  Collection<int, User>  $drivers
     * @param  array<string, mixed>  $data
     */
    public static function send(Collection $drivers, string $title, string $body, array $data = []): int
    {
        $tokens = PushToken::whereIn('user_id', $drivers->pluck('id'))->pluck('token');

        if ($tokens->isEmpty()) {
            return 0;
        }

        $sent = 0;

        foreach ($tokens->chunk(self::BATCH) as $chunk) {
            $messages = $chunk->values()->map(fn (string $token) => [
                'to' => $token,
                'title' => $title,
                'body' => $body,
                'data' => $data,
                'sound' => 'default',
                'priority' => 'high',
                'channelId' => 'default',
            ])->all();

            $response = rescue(
                fn () => Http::timeout(10)
                    ->acceptJson()
                    ->when(config('services.expo_push.access_token'), fn ($http, $token) => $http->withToken($token))
                    ->post(config('services.expo_push.url'), $messages),
                null,
                report: false,
            );

            if (! $response?->ok()) {
                Log::warning('Smart Bin push notification failed', ['status' => $response?->status()]);

                continue;
            }

            // Tickets come back in the same order; drop phones that uninstalled or signed out.
            foreach ($response->json('data', []) as $index => $ticket) {
                if (($ticket['status'] ?? null) === 'ok') {
                    $sent++;
                } elseif (($ticket['details']['error'] ?? null) === 'DeviceNotRegistered') {
                    PushToken::where('token', $messages[$index]['to'])->delete();
                }
            }
        }

        return $sent;
    }
}
