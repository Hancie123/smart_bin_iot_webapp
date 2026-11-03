<?php

use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\BinController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\DeviceController;
use App\Http\Controllers\Api\V1\DeviceRegistrationController;
use App\Http\Controllers\Api\V1\HistoryController;
use App\Http\Controllers\Api\V1\IncidentController;
use App\Http\Controllers\Api\V1\MessageController;
use App\Http\Controllers\Api\V1\ProfileController;
use App\Http\Controllers\Api\V1\ReadingController;
use App\Http\Controllers\Api\V1\ReportController;
use App\Http\Controllers\Api\V1\RoundController;
use App\Http\Controllers\Api\V1\ShiftController;
use Illuminate\Support\Facades\Route;

/*
 * Driver app API. Sign in at POST /api/v1/auth/login, then send the token as
 * `Authorization: Bearer <token>` on every other call.
 */
Route::prefix('v1')->name('api.v1.')->group(function () {
    Route::post('auth/login', [AuthController::class, 'login'])->middleware('throttle:login')->name('auth.login');

    // Sensor devices that post over HTTPS instead of MQTT, each with its own device token. A
    // new device registers itself first with the shared enrollment key.
    Route::post('devices/register', DeviceRegistrationController::class)->middleware('throttle:device-register')->name('devices.register');
    Route::post('device/readings', ReadingController::class)->middleware('throttle:device-api')->name('device.readings');

    Route::middleware(['auth:sanctum', 'role:driver', 'throttle:driver-api'])->group(function () {
        Route::post('auth/logout', [AuthController::class, 'logout'])->name('auth.logout');
        Route::get('me', [AuthController::class, 'me'])->name('me');
        Route::patch('me', [ProfileController::class, 'update'])->name('me.update');
        Route::put('me/password', [ProfileController::class, 'password'])->name('me.password');

        Route::get('dashboard', DashboardController::class)->name('dashboard');
        Route::get('shifts', [HistoryController::class, 'shifts'])->name('shifts.index');
        Route::get('shifts/{shift}', [HistoryController::class, 'shift'])->name('shifts.show');
        Route::get('collections', [HistoryController::class, 'collections'])->name('collections.index');
        Route::get('reports', [ReportController::class, 'index'])->name('reports.index');

        Route::post('shift/start', [ShiftController::class, 'start'])->name('shift.start');
        Route::post('shift/end', [ShiftController::class, 'end'])->name('shift.end');
        Route::post('shift/positions', [ShiftController::class, 'positions'])->name('shift.positions');
        Route::post('shift/break/start', [ShiftController::class, 'startBreak'])->name('shift.break.start');
        Route::post('shift/break/end', [ShiftController::class, 'endBreak'])->name('shift.break.end');

        Route::get('messages', [MessageController::class, 'index'])->name('messages.index');
        Route::post('messages', [MessageController::class, 'store'])->name('messages.store');
        Route::post('incidents', [IncidentController::class, 'store'])->name('incidents.store');

        Route::get('round', RoundController::class)->name('round');
        Route::get('bins', [BinController::class, 'index'])->name('bins.index');
        Route::get('bins/{bin}', [RoundController::class, 'bin'])->name('bins.show');
        Route::get('bins/{bin}/directions', [RoundController::class, 'directions'])->name('bins.directions');
        Route::post('bins/{bin}/collect', [RoundController::class, 'collect'])->name('bins.collect');
        Route::post('bins/{bin}/reports', [ReportController::class, 'store'])->name('bins.reports.store');

        Route::post('devices/push-token', [DeviceController::class, 'store'])->name('devices.push-token.store');
        Route::delete('devices/push-token', [DeviceController::class, 'destroy'])->name('devices.push-token.destroy');
    });
});
