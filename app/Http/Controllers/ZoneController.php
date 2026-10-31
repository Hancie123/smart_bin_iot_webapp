<?php

namespace App\Http\Controllers;

use App\Models\Bin;
use App\Models\Zone;
use App\Support\Audit;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class ZoneController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('Zones', [
            'zones' => Zone::withCount(['bins', 'drivers'])->orderBy('name')->get()->map(fn (Zone $zone) => [
                'id' => $zone->id,
                'name' => $zone->name,
                'notifyEmails' => $zone->notify_emails ?? [],
                'telegramChatId' => $zone->telegram_chat_id,
                'binsCount' => $zone->bins_count,
                'driversCount' => $zone->drivers_count,
            ]),
            'unzonedBins' => Bin::whereNull('zone_id')->count(),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $this->validated($request);

        $zone = DB::transaction(function () use ($data) {
            $zone = Zone::create($data);
            Audit::log('zone.created', "Added zone {$zone->name}", ['zone_id' => $zone->id]);

            return $zone;
        });

        return back()->with('success', "{$zone->name} added.");
    }

    public function update(Request $request, Zone $zone): RedirectResponse
    {
        $zone->fill($this->validated($request, $zone));

        DB::transaction(function () use ($zone) {
            $changes = array_keys($zone->getDirty());
            $zone->save();
            Audit::log('zone.updated', "Updated zone {$zone->name}", ['zone_id' => $zone->id, 'changed' => $changes]);
        });

        return back()->with('success', "{$zone->name} saved.");
    }

    public function destroy(Zone $zone): RedirectResponse
    {
        DB::transaction(function () use ($zone) {
            $zone->delete();
            Audit::log('zone.deleted', "Deleted zone {$zone->name}; its bins and drivers are now unzoned", ['zone_id' => $zone->id]);
        });

        return back()->with('success', "{$zone->name} deleted. Its bins are kept without a zone.");
    }

    /**
     * Every zone as {id, name}, for filters and pickers.
     *
     * @return list<array{id: int, name: string}>
     */
    public static function options(): array
    {
        return Zone::orderBy('name')->get(['id', 'name'])->map(fn (Zone $zone) => $zone->only('id', 'name'))->all();
    }

    /**
     * @return array<string, mixed>
     */
    protected function validated(Request $request, ?Zone $zone = null): array
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100', Rule::unique('zones', 'name')->ignore($zone)],
            'notify_emails' => ['array'],
            'notify_emails.*' => ['email'],
            'telegram_chat_id' => ['nullable', 'string', 'max:50'],
        ]);

        $data['notify_emails'] = array_values(array_filter($data['notify_emails'] ?? []));

        return $data;
    }
}
