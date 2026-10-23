<?php

use App\Http\Controllers\AlertController;
use App\Http\Controllers\AnalyticsController;
use App\Http\Controllers\AuditLogController;
use App\Http\Controllers\Auth\AuthenticatedSessionController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\ExportController;
use App\Http\Controllers\ReportController;
use App\Http\Controllers\RoomController;
use App\Http\Controllers\SensorController;
use App\Http\Controllers\SettingsController;
use App\Http\Controllers\UserController;
use Illuminate\Support\Facades\Route;

Route::middleware('guest')->group(function () {
    Route::get('login', [AuthenticatedSessionController::class, 'create'])->name('login');
    Route::post('login', [AuthenticatedSessionController::class, 'store'])->middleware('throttle:5,1');
});

Route::middleware('auth')->group(function () {
    Route::post('logout', [AuthenticatedSessionController::class, 'destroy'])->name('logout');

    // Monitoring: every role can view.
    Route::get('/', DashboardController::class)->name('dashboard');
    Route::get('floor-plan', [AnalyticsController::class, 'floorPlan'])->name('floor-plan');
    Route::get('activity', [AnalyticsController::class, 'activity'])->name('activity');
    Route::get('environment', [AnalyticsController::class, 'environment'])->name('environment');
    Route::get('routine', [AnalyticsController::class, 'routine'])->name('routine');
    Route::get('sleep', [AnalyticsController::class, 'sleep'])->name('sleep');
    Route::get('sensors', [AnalyticsController::class, 'sensors'])->name('sensors');
    Route::get('alerts', [AlertController::class, 'index'])->name('alerts.index');
    Route::get('reports/daily/{date?}', [ReportController::class, 'daily'])->name('reports.daily');
    Route::get('export', [ExportController::class, 'index'])->name('export.index');
    Route::get('export/download', [ExportController::class, 'download'])->name('export.download');

    // Responding to alerts: admins and carers.
    Route::middleware('role:admin,carer')->group(function () {
        Route::post('alerts/acknowledge-all', [AlertController::class, 'acknowledgeAll'])->name('alerts.acknowledge-all');
        Route::post('alerts/{alert}/acknowledge', [AlertController::class, 'acknowledge'])->name('alerts.acknowledge');
        Route::post('alerts/{alert}/resolve', [AlertController::class, 'resolve'])->name('alerts.resolve');
    });

    // Administration.
    Route::middleware('role:admin')->group(function () {
        Route::get('rooms', [RoomController::class, 'index'])->name('rooms.index');
        Route::post('rooms', [RoomController::class, 'store'])->name('rooms.store');
        Route::put('rooms/{room}', [RoomController::class, 'update'])->name('rooms.update');
        Route::delete('rooms/{room}', [RoomController::class, 'destroy'])->name('rooms.destroy');

        Route::put('sensors/{sensor}', [SensorController::class, 'update'])->name('sensors.update');
        Route::delete('sensors/{sensor}', [SensorController::class, 'destroy'])->name('sensors.destroy');

        Route::get('users', [UserController::class, 'index'])->name('users.index');
        Route::post('users', [UserController::class, 'store'])->name('users.store');
        Route::put('users/{user}', [UserController::class, 'update'])->name('users.update');
        Route::delete('users/{user}', [UserController::class, 'destroy'])->name('users.destroy');

        Route::get('settings', [SettingsController::class, 'edit'])->name('settings.edit');
        Route::put('settings', [SettingsController::class, 'update'])->name('settings.update');
        Route::post('settings/test-notification', [SettingsController::class, 'test'])->name('settings.test');

        Route::post('reports/daily/{date}/send', [ReportController::class, 'send'])->name('reports.send');

        Route::get('audit-log', [AuditLogController::class, 'index'])->name('audit-log');
    });
});
