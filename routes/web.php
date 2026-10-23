<?php

use App\Http\Controllers\AnalyticsController;
use App\Http\Controllers\Auth\AuthenticatedSessionController;
use App\Http\Controllers\DashboardController;
use Illuminate\Support\Facades\Route;

Route::middleware('guest')->group(function () {
    Route::get('login', [AuthenticatedSessionController::class, 'create'])->name('login');
    Route::post('login', [AuthenticatedSessionController::class, 'store'])->middleware('throttle:5,1');
});

Route::middleware('auth')->group(function () {
    Route::get('/', DashboardController::class)->name('dashboard');
    Route::get('activity', [AnalyticsController::class, 'activity'])->name('activity');
    Route::get('environment', [AnalyticsController::class, 'environment'])->name('environment');
    Route::get('routine', [AnalyticsController::class, 'routine'])->name('routine');
    Route::get('sensors', [AnalyticsController::class, 'sensors'])->name('sensors');
    Route::post('logout', [AuthenticatedSessionController::class, 'destroy'])->name('logout');
});
