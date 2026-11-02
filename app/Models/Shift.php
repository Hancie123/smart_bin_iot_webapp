<?php

namespace App\Models;

use App\Events\FleetChanged;
use App\Events\TruckMoved;
use App\Support\RoutePlanner;
use Carbon\CarbonImmutable;
use Database\Factories\ShiftFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * One driver in one truck, from "start shift" to "end shift", with the GPS track the driver
 * app sends while it runs.
 */
#[Fillable(['truck_id', 'user_id', 'started_at', 'ended_at', 'distance_metres', 'planned_route', 'planned_metres', 'checklist', 'odometer_start_km', 'odometer_km', 'fuel_level', 'fuel_litres', 'end_note'])]
class Shift extends Model
{
    /** @use HasFactory<ShiftFactory> */
    use HasFactory;

    /**
     * Fixes less accurate than this (metres) are stored but never move the truck or add distance.
     */
    public const MAX_ACCURACY_METRES = 100;

    /**
     * Moves shorter than this are GPS jitter while parked, not driving.
     */
    public const MIN_MOVE_METRES = 10;

    /**
     * Points stamped further ahead than this are a wrong phone clock and are rejected.
     */
    public const FUTURE_TOLERANCE_SECONDS = 120;

    /**
     * What the driver checks on the truck before a shift.
     */
    public const CHECKLIST_ITEMS = ['tyres', 'lights', 'hydraulics'];

    public const CHECKLIST_LABELS = ['tyres' => 'Tyres', 'lights' => 'Lights', 'hydraulics' => 'Hydraulics'];

    /**
     * The fuel gauge as the driver reads it at the end of the shift.
     */
    public const FUEL_LEVELS = ['empty', 'quarter', 'half', 'three_quarters', 'full'];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'started_at' => 'datetime',
            'ended_at' => 'datetime',
            'distance_metres' => 'integer',
            'planned_route' => 'array',
            'planned_metres' => 'integer',
            'checklist' => 'array',
            'odometer_start_km' => 'float',
            'odometer_km' => 'float',
            'fuel_litres' => 'float',
        ];
    }

    public function truck(): BelongsTo
    {
        return $this->belongsTo(Truck::class);
    }

    public function driver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function positions(): HasMany
    {
        return $this->hasMany(TruckPosition::class);
    }

    public function collections(): HasMany
    {
        return $this->hasMany(BinCollection::class);
    }

    public function visits(): HasMany
    {
        return $this->hasMany(BinVisit::class);
    }

    public function reports(): HasMany
    {
        return $this->hasMany(BinReport::class);
    }

    public function breaks(): HasMany
    {
        return $this->hasMany(ShiftBreak::class);
    }

    public function activeBreak(): HasOne
    {
        return $this->hasOne(ShiftBreak::class)->whereNull('ended_at');
    }

    /**
     * The checklist items the driver marked as a problem.
     *
     * @return list<array{item: string, ok: bool, note: string|null}>
     */
    public function checklistProblems(): array
    {
        return array_values(array_filter($this->checklist ?? [], fn (array $entry) => ! $entry['ok']));
    }

    /**
     * Time spent on breaks, including a break still running.
     */
    public function breakSeconds(): int
    {
        return (int) $this->breaks->sum(fn (ShiftBreak $break) => $break->seconds());
    }

    /**
     * Pause the shift. Calling it again while on a break returns the running break.
     */
    public function startBreak(): ShiftBreak
    {
        return $this->activeBreak()->first() ?? $this->breaks()->create(['started_at' => now()]);
    }

    public function endBreak(): void
    {
        $this->activeBreak()->update(['ended_at' => now()]);
    }

    /**
     * Start the driver's shift in their assigned truck, or return the one already running.
     *
     * @throws ValidationException when the driver has no active truck or the truck is in use
     */
    public static function start(User $driver): self
    {
        // The truck row is locked, so a double tap or a second phone cannot open two shifts.
        return DB::transaction(function () use ($driver) {
            $truck = $driver->truck()->lockForUpdate()->first();

            if ($running = $driver->activeShift()->first()) {
                return $running;
            }

            if (! $truck || ! $truck->active) {
                throw ValidationException::withMessages(['truck' => 'No truck is assigned to you. Ask an admin to assign one.']);
            }

            if ($truck->activeShift()->exists()) {
                throw ValidationException::withMessages(['truck' => "{$truck->name} is already on a shift."]);
            }

            $shift = self::create(['truck_id' => $truck->id, 'user_id' => $driver->id, 'started_at' => now()]);
            DB::afterCommit(fn () => rescue(function () {
                broadcast(new FleetChanged);
            }, report: false));

            return $shift;
        });
    }

    /**
     * Close the shift, with the driver's fuel and odometer log when they made one. The
     * odometer reading becomes the truck's latest, so the next shift's log can be checked
     * against it.
     *
     * @param  array{odometer_km?: float|null, fuel_level?: string|null, fuel_litres?: float|null, note?: string|null}  $log
     */
    public function end(array $log = []): void
    {
        if ($this->ended_at === null) {
            $this->endBreak();

            $odometer = $log['odometer_km'] ?? null;
            if ($odometer !== null) {
                $this->odometer_start_km = $this->truck->odometer_km;
                $this->truck->forceFill(['odometer_km' => $odometer])->save();
            }

            $this->update([
                'ended_at' => now(),
                'odometer_km' => $odometer,
                'fuel_level' => $log['fuel_level'] ?? null,
                'fuel_litres' => $log['fuel_litres'] ?? null,
                'end_note' => $log['note'] ?? null,
            ]);
            DB::afterCommit(fn () => rescue(function () {
                broadcast(new FleetChanged);
            }, report: false));
        }
    }

    /**
     * Store a batch of GPS fixes from the driver app, which buffers them while offline, so
     * they can arrive late and out of order. Accurate fixes that really moved add to the
     * shift's distance, and the newest one becomes the truck's live position.
     *
     * @param  list<array{latitude: float, longitude: float, recorded_at: string, speed?: float|null, heading?: float|null, accuracy?: float|null}>  $points
     * @return int how many points were stored
     */
    public function recordPositions(array $points): int
    {
        $truck = $this->truck;
        $latest = $truck->last_position_at ? CarbonImmutable::parse($truck->last_position_at) : null;
        $previous = $truck->last_latitude !== null && $truck->last_longitude !== null ? [$truck->last_latitude, $truck->last_longitude] : null;
        $limit = CarbonImmutable::now()->addSeconds(self::FUTURE_TOLERANCE_SECONDS);

        $rows = collect($points)
            ->map(fn (array $point) => [...$point, 'time' => CarbonImmutable::parse($point['recorded_at'])])
            ->filter(fn (array $point) => $point['time']->gte($this->started_at) && $point['time']->lte($limit))
            ->sortBy(fn (array $point) => $point['time']->getTimestamp())
            ->values();

        if ($rows->isEmpty()) {
            return 0;
        }

        $distance = 0.0;
        $newest = null;

        foreach ($rows as $point) {
            $accurate = ($point['accuracy'] ?? 0) <= self::MAX_ACCURACY_METRES;

            // Late points from an offline stretch are kept for the track, but only fixes newer
            // than the truck's last position count towards distance and the live position.
            if (! $accurate || ($latest && $point['time']->lte($latest))) {
                continue;
            }

            $here = [$point['latitude'], $point['longitude']];
            $moved = $previous ? RoutePlanner::metres($previous[0], $previous[1], $here[0], $here[1]) : 0.0;

            // Parked: the truck is still where it was, it just reported again.
            if ($previous && $moved < self::MIN_MOVE_METRES) {
                $newest = [...$point, 'latitude' => $previous[0], 'longitude' => $previous[1]];
                $latest = $point['time'];

                continue;
            }

            $distance += $moved;
            $previous = $here;
            $newest = $point;
            $latest = $point['time'];
        }

        DB::transaction(function () use ($rows, $truck, $distance, $newest) {
            TruckPosition::insert($rows->map(fn (array $point) => [
                'shift_id' => $this->id,
                'truck_id' => $truck->id,
                'time' => $point['time'],
                'latitude' => $point['latitude'],
                'longitude' => $point['longitude'],
                // The phone reports speed in metres per second.
                'speed_kmh' => isset($point['speed']) && $point['speed'] >= 0 ? round($point['speed'] * 3.6, 1) : null,
                'heading' => isset($point['heading']) && $point['heading'] >= 0 ? ((int) round($point['heading'])) % 360 : null,
                'accuracy_m' => isset($point['accuracy']) ? (int) min(65535, round($point['accuracy'])) : null,
            ])->all());

            if ($distance > 0) {
                $this->increment('distance_metres', (int) round($distance));
            }

            if ($newest) {
                $truck->forceFill([
                    'last_latitude' => $newest['latitude'],
                    'last_longitude' => $newest['longitude'],
                    'last_speed_kmh' => isset($newest['speed']) && $newest['speed'] >= 0 ? round($newest['speed'] * 3.6, 1) : null,
                    'last_heading' => isset($newest['heading']) && $newest['heading'] >= 0 ? ((int) round($newest['heading'])) % 360 : null,
                    'last_position_at' => $newest['time'],
                ])->save();
            }

            $this->detectVisits($rows);
        });

        if ($newest) {
            rescue(function () use ($truck) {
                broadcast(new TruckMoved($truck->load('driver:id,name'), $this->id));
            }, report: false);
        }

        return $rows->count();
    }

    /**
     * Record a visit for every bin the truck stopped next to: an accurate fix, slow enough to
     * be standing (or with no speed reported), within the visit radius. Points can arrive late
     * from the phone's offline queue, so a visit found now also verifies an "Emptied" tap the
     * driver made before it arrived.
     *
     * @param  Collection<int, array<string, mixed>>  $rows
     */
    protected function detectVisits(Collection $rows): void
    {
        $stopped = $rows->filter(fn (array $point) => ($point['accuracy'] ?? 0) <= self::MAX_ACCURACY_METRES
            && (! isset($point['speed']) || $point['speed'] < 0 || $point['speed'] <= BinVisit::STOPPED_SPEED));

        if ($stopped->isEmpty()) {
            return;
        }

        // Only bins inside the stopped points' bounding box, padded by the radius, are checked.
        $padLat = BinVisit::RADIUS_METRES / 111_000;
        $padLng = $padLat / max(0.1, cos(deg2rad($stopped->avg('latitude'))));
        $visited = $this->visits()->pluck('bin_id')->flip();

        $bins = Bin::whereNotNull('latitude')
            ->whereBetween('latitude', [$stopped->min('latitude') - $padLat, $stopped->max('latitude') + $padLat])
            ->whereBetween('longitude', [$stopped->min('longitude') - $padLng, $stopped->max('longitude') + $padLng])
            ->get(['id', 'latitude', 'longitude'])
            ->reject(fn (Bin $bin) => $visited->has($bin->id));

        foreach ($bins as $bin) {
            $closest = $stopped
                ->map(fn (array $point) => [...$point, 'metres' => RoutePlanner::metres($point['latitude'], $point['longitude'], $bin->latitude, $bin->longitude)])
                ->sortBy('metres')
                ->first();

            if ($closest['metres'] > BinVisit::RADIUS_METRES) {
                continue;
            }

            $this->visits()->create(['bin_id' => $bin->id, 'arrived_at' => $closest['time'], 'distance_m' => (int) round($closest['metres'])]);
            $this->collections()->where('bin_id', $bin->id)->where('verified', false)->update(['verified' => true]);
        }
    }

    /**
     * Whether the truck was seen stopped at the bin on this shift. Null when the bin has no
     * position to check against.
     */
    public function visited(Bin $bin): ?bool
    {
        if ($bin->latitude === null) {
            return null;
        }

        return $this->visits()->where('bin_id', $bin->id)->exists();
    }
}
