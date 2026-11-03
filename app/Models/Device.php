<?php

namespace App\Models;

use App\Events\BinActivity;
use App\Support\Settings;
use Carbon\CarbonImmutable;
use Database\Factories\DeviceFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

/**
 * A sensor device (a Raspberry Pi, an ESP32...). It either registers itself and waits for an
 * admin to assign it to a bin, or is created for a bin with "Issue device token" for firmware
 * that is flashed by hand. Its readings belong to whichever bin it is assigned to now.
 */
#[Fillable(['bin_id', 'uid', 'name', 'model', 'version', 'sensors', 'transport', 'ip', 'seen_at'])]
#[Hidden(['token'])]
class Device extends Model
{
    /** @use HasFactory<DeviceFactory> */
    use HasFactory;

    /**
     * The sensors a device can say it has fitted, and the reading field each one fills.
     */
    public const SENSORS = [
        'distance' => 'distance_cm',
        'temperature' => 'temperature',
        'gas' => 'gas_ppm',
        'gps' => 'latitude',
        'tilt' => 'tilted',
        'battery' => 'battery',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'sensors' => 'array',
            'seen_at' => 'datetime',
        ];
    }

    public function bin(): BelongsTo
    {
        return $this->belongsTo(Bin::class);
    }

    /**
     * Give the device a new HTTPS token, replacing any earlier one. Only its hash is kept, so
     * the returned token has to reach the device now.
     */
    public function issueToken(): string
    {
        $token = Str::random(48);

        $this->forceFill(['token' => hash('sha256', $token)])->save();

        return $token;
    }

    /**
     * The device that sent this bearer token.
     */
    public static function forToken(string $token): ?self
    {
        return $token === '' ? null : static::firstWhere('token', hash('sha256', $token));
    }

    /**
     * In touch, by reading or check-in, within the bin offline window.
     */
    public function isOnline(?CarbonImmutable $now = null): bool
    {
        return $this->seen_at !== null
            && $this->seen_at->gte(($now ?? CarbonImmutable::now())->subMinutes((int) Settings::get('bin_offline_minutes')));
    }

    /**
     * Note a message from the device: when, how and from where, plus what its `device` block
     * says it is. Open pages hear about it, so the Devices page shows it online at once.
     *
     * @param  'https'|'mqtt'  $transport
     */
    public function recordContact(mixed $block, string $transport, ?string $ip = null): void
    {
        $this->fill([...self::details($block) ?? [], 'transport' => $transport, 'ip' => $ip, 'seen_at' => CarbonImmutable::now()])->save();

        rescue(function () {
            broadcast(new BinActivity('device', ['deviceId' => $this->bin?->code ?? "device-{$this->id}"]));
        }, report: false);
    }

    /**
     * The details from a message's `device` block, trimmed to fit; sensors not in SENSORS are
     * dropped. Null when there is no usable block.
     *
     * @return array{name: ?string, model: ?string, version: ?string, sensors: ?list<string>}|null
     */
    public static function details(mixed $block): ?array
    {
        if (! is_array($block)) {
            return null;
        }

        $text = fn (string $key, int $length) => is_scalar($block[$key] ?? null) && trim((string) $block[$key]) !== ''
            ? mb_substr(trim((string) $block[$key]), 0, $length)
            : null;

        $sensors = is_array($block['sensors'] ?? null)
            ? array_values(array_unique(array_filter($block['sensors'], fn ($sensor) => is_string($sensor) && array_key_exists($sensor, self::SENSORS))))
            : null;

        $details = array_filter([
            'name' => $text('name', 64),
            'model' => $text('model', 64),
            'version' => $text('version', 32),
            'sensors' => $sensors,
        ], fn ($value) => $value !== null);

        return $details === [] ? null : $details;
    }

    /**
     * Shape the device for the browser.
     *
     * @return array<string, mixed>
     */
    public function present(?CarbonImmutable $now = null): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'model' => $this->model,
            'version' => $this->version,
            'sensors' => $this->sensors,
            'transport' => $this->transport,
            'ip' => $this->ip,
            'seenAt' => $this->seen_at?->toIso8601ZuluString(),
            'status' => $this->seen_at === null ? 'never' : ($this->isOnline($now) ? 'online' : 'offline'),
            'selfRegistered' => $this->uid !== null,
            'hasToken' => $this->token !== null,
        ];
    }
}
