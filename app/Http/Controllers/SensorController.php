<?php

namespace App\Http\Controllers;

use App\Models\Sensor;
use App\Support\Audit;
use Illuminate\Http\RedirectResponse;

class SensorController extends Controller
{
    public function destroy(Sensor $sensor): RedirectResponse
    {
        $sensor->delete();

        Audit::log('sensor.deleted', "Deleted sensor {$sensor->device_id} and its data", ['sensor_id' => $sensor->id]);

        return back()->with('success', "Sensor {$sensor->device_id} and its readings were deleted.");
    }
}
