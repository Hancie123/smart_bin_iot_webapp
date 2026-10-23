<?php

namespace App\Http\Controllers;

use App\Models\Room;
use App\Models\Sensor;
use App\Support\Audit;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class RoomController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('Rooms', [
            'rooms' => Room::with('sensors:id,room_id,device_id,type')->orderBy('name')->get()->map(fn (Room $room) => [
                'id' => $room->id,
                'name' => $room->name,
                'kind' => $room->kind,
                'plan' => $room->plan_x === null ? null : [
                    'x' => $room->plan_x, 'y' => $room->plan_y, 'w' => $room->plan_w, 'h' => $room->plan_h,
                ],
                'sensors' => $room->sensors->map->only('id', 'device_id', 'type'),
            ]),
            'unassigned' => Sensor::whereNull('room_id')->orderBy('device_id')->get(['id', 'device_id', 'type']),
            'kinds' => Room::KINDS,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $room = Room::create($this->validated($request));
        $this->syncSensors($room, $request->input('sensor_ids', []));

        Audit::log('room.created', "Created room \"{$room->name}\"", ['room_id' => $room->id]);

        return back()->with('success', "Room \"{$room->name}\" created.");
    }

    public function update(Request $request, Room $room): RedirectResponse
    {
        $room->update($this->validated($request, $room));
        $this->syncSensors($room, $request->input('sensor_ids', []));

        Audit::log('room.updated', "Updated room \"{$room->name}\"", ['room_id' => $room->id]);

        return back()->with('success', "Room \"{$room->name}\" saved.");
    }

    public function destroy(Room $room): RedirectResponse
    {
        $room->delete();

        Audit::log('room.deleted', "Deleted room \"{$room->name}\"", ['room_id' => $room->id]);

        return back()->with('success', "Room \"{$room->name}\" deleted. Its sensors are now unassigned.");
    }

    /**
     * @return array<string, mixed>
     */
    protected function validated(Request $request, ?Room $room = null): array
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:60', Rule::unique('rooms', 'name')->ignore($room)],
            'kind' => ['required', Rule::in(Room::KINDS)],
            'plan' => ['nullable', 'array'],
            'plan.x' => ['required_with:plan', 'integer', 'min:0', 'max:11'],
            'plan.y' => ['required_with:plan', 'integer', 'min:0', 'max:7'],
            'plan.w' => ['required_with:plan', 'integer', 'min:1', 'max:12'],
            'plan.h' => ['required_with:plan', 'integer', 'min:1', 'max:8'],
            'sensor_ids' => ['array'],
            'sensor_ids.*' => ['integer', 'exists:sensors,id'],
        ]);

        return [
            'name' => $data['name'],
            'kind' => $data['kind'],
            'plan_x' => $data['plan']['x'] ?? null,
            'plan_y' => $data['plan']['y'] ?? null,
            'plan_w' => isset($data['plan']) ? min($data['plan']['w'], 12 - $data['plan']['x']) : null,
            'plan_h' => isset($data['plan']) ? min($data['plan']['h'], 8 - $data['plan']['y']) : null,
        ];
    }

    /**
     * Make exactly the given sensors belong to the room.
     *
     * @param  list<int>  $sensorIds
     */
    protected function syncSensors(Room $room, array $sensorIds): void
    {
        Sensor::where('room_id', $room->id)->whereNotIn('id', $sensorIds)->update(['room_id' => null]);
        Sensor::whereIn('id', $sensorIds)->update(['room_id' => $room->id]);
    }
}
