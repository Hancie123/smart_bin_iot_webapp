<?php

use App\Http\Controllers\AlertController;
use App\Http\Controllers\AuditLogController;
use App\Http\Controllers\Auth\AuthenticatedSessionController;
use App\Http\Controllers\BinController;
use App\Http\Controllers\CollectionController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\ExportController;
use App\Http\Controllers\ReportController;
use App\Http\Controllers\RouteController;
use App\Http\Controllers\SettingsController;
use App\Http\Controllers\TodayController;
use App\Http\Controllers\UserController;
use App\Http\Controllers\ZoneController;
use Illuminate\Support\Facades\Route;

Route::middleware('guest')->group(function () {
    Route::get('login', [AuthenticatedSessionController::class, 'create'])->name('login');
    Route::post('login', [AuthenticatedSessionController::class, 'store'])->middleware('throttle:login');
});

Route::middleware('auth')->group(function () {
    Route::post('logout', [AuthenticatedSessionController::class, 'destroy'])->name('logout');

    Route::get('/', DashboardController::class)->name('dashboard');
    Route::get('bins', [BinController::class, 'index'])->name('bins.index');
    Route::get('bins/{bin}', [BinController::class, 'show'])->name('bins.show');
    Route::get('alerts', [AlertController::class, 'index'])->name('alerts.index');
    Route::get('routes', [RouteController::class, 'index'])->name('routes.index');
    Route::get('collections', [CollectionController::class, 'index'])->name('collections.index');
    Route::get('reports/daily/{date?}', [ReportController::class, 'daily'])->name('reports.daily');

    Route::middleware('role:admin,driver')->group(function () {
        Route::get('today', TodayController::class)->name('today');
        Route::get('export', [ExportController::class, 'index'])->name('export.index');
        Route::get('export/download', [ExportController::class, 'download'])->name('export.download');
        Route::post('bins/{bin}/collections', [CollectionController::class, 'store'])->name('bins.collections.store');
        Route::post('alerts/acknowledge-all', [AlertController::class, 'acknowledgeAll'])->name('alerts.acknowledge-all');
        Route::post('alerts/{alert}/acknowledge', [AlertController::class, 'acknowledge'])->name('alerts.acknowledge');
        Route::post('alerts/{alert}/resolve', [AlertController::class, 'resolve'])->name('alerts.resolve');
    });

    Route::middleware('role:admin')->group(function () {
        Route::post('bins', [BinController::class, 'store'])->name('bins.store');
        Route::put('bins/{bin}', [BinController::class, 'update'])->name('bins.update');
        Route::delete('bins/{bin}', [BinController::class, 'destroy'])->name('bins.destroy');
        Route::put('bins/{bin}/home', [BinController::class, 'rehome'])->name('bins.rehome');

        Route::get('zones', [ZoneController::class, 'index'])->name('zones.index');
        Route::post('zones', [ZoneController::class, 'store'])->name('zones.store');
        Route::put('zones/{zone}', [ZoneController::class, 'update'])->name('zones.update');
        Route::delete('zones/{zone}', [ZoneController::class, 'destroy'])->name('zones.destroy');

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
