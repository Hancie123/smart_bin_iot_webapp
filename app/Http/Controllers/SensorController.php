<?php

namespace App\Http\Controllers;

use App\Models\Room;
use App\Models\Sensor;
use App\Support\Audit;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class SensorController extends Controller
{
    /**
     * Assign a sensor to a room (or unassign it).
     */
    public function update(Request $request, Sensor $sensor): RedirectResponse
    {
        $data = $request->validate([
            'room_id' => ['nullable', 'integer', 'exists:rooms,id'],
        ]);

        $sensor->update(['room_id' => $data['room_id']]);
        $room = $data['room_id'] ? Room::find($data['room_id'])->name : null;

        Audit::log('sensor.assigned', $room
            ? "Assigned sensor {$sensor->device_id} to {$room}"
            : "Unassigned sensor {$sensor->device_id}", ['sensor_id' => $sensor->id, 'room_id' => $data['room_id']]);

        return back()->with('success', $room ? "{$sensor->device_id} is now in {$room}." : "{$sensor->device_id} is unassigned.");
    }

    public function destroy(Sensor $sensor): RedirectResponse
    {
        $sensor->delete();

        Audit::log('sensor.deleted', "Deleted sensor {$sensor->device_id} and its data", ['sensor_id' => $sensor->id]);

        return back()->with('success', "Sensor {$sensor->device_id} and its readings were deleted.");
    }
}
