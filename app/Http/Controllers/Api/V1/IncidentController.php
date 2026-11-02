<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Incident;
use App\Support\AlertEngine;
use App\Support\Audit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class IncidentController extends Controller
{
    /**
     * A driver sends an SOS or reports an incident on the road, with where the phone is. The
     * position is optional: an SOS must still go through when the phone has no fix. Admins are
     * alerted straight away rather than at the next scheduled alert check.
     */
    public function store(Request $request, AlertEngine $alerts): JsonResponse
    {
        $data = $request->validate([
            'kind' => ['required', Rule::in(Incident::KINDS)],
            'note' => ['nullable', 'string', 'max:1000'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90', 'required_with:longitude'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180', 'required_with:latitude'],
            'accuracy' => ['nullable', 'numeric', 'min:0', 'max:100000'],
            'recorded_at' => ['nullable', 'date'],
        ]);

        $driver = $request->user();
        $shift = $driver->activeShift()->first();

        $incident = DB::transaction(function () use ($driver, $shift, $data) {
            $incident = Incident::create([
                'user_id' => $driver->id,
                'shift_id' => $shift?->id,
                'truck_id' => $shift?->truck_id ?? $driver->truck?->id,
                'kind' => $data['kind'],
                'note' => $data['note'] ?? null,
                'latitude' => $data['latitude'] ?? null,
                'longitude' => $data['longitude'] ?? null,
                'accuracy_m' => isset($data['accuracy']) ? (int) round($data['accuracy']) : null,
                'recorded_at' => $data['recorded_at'] ?? null,
            ]);
            Audit::log('incident.reported', "Reported {$incident->label()}".($incident->note ? ": {$incident->note}" : ''), ['incident_id' => $incident->id]);

            return $incident;
        });

        rescue(fn () => $alerts->run());

        return response()->json(['incident' => $incident->present()], 201);
    }
}
