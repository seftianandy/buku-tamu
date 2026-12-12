<?php

use App\Http\Controllers\AdvertisementController;
use App\Http\Controllers\BackupController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\DepartmentController;
use App\Http\Controllers\DisplayController;
use App\Http\Controllers\KioskController;
use App\Http\Controllers\PrinterAgentController;
use App\Http\Controllers\QueueController;
use App\Http\Controllers\SettingsController;
use App\Http\Controllers\UpdateController;
use App\Http\Controllers\UserController;
use App\Http\Controllers\VisitController;
use App\Http\Controllers\VisitorController;
use Illuminate\Support\Facades\Route;

Route::redirect('/', '/kiosk')->name('home');

Route::get('kiosk', [KioskController::class, 'index'])->name('kiosk');
Route::get('kiosk/pair', [KioskController::class, 'pair'])
    ->middleware('throttle:10,1')
    ->name('kiosk.pair');
Route::post('kiosk/recognize', [KioskController::class, 'recognize'])
    ->middleware(['kiosk.device', 'throttle:30,1'])
    ->name('kiosk.recognize');
Route::post('kiosk/register', [KioskController::class, 'register'])
    ->middleware(['kiosk.device', 'throttle:10,1'])
    ->name('kiosk.register');
Route::post('kiosk/check-in', [KioskController::class, 'checkIn'])
    ->middleware(['kiosk.device', 'throttle:10,1'])
    ->name('kiosk.check-in');
Route::post('kiosk/visits/{token}/print', [KioskController::class, 'print'])
    ->middleware(['kiosk.device', 'throttle:10,1'])
    ->name('kiosk.print');
Route::get('kiosk/status/{token}', [KioskController::class, 'status'])
    ->name('kiosk.status');
Route::get('kiosk/status/{token}/data', [KioskController::class, 'statusData'])
    ->middleware('throttle:60,1')
    ->name('kiosk.status.data');

Route::get('display', [DisplayController::class, 'index'])->name('display');
Route::get('display/data', [DisplayController::class, 'data'])
    ->middleware('throttle:60,1')
    ->name('display.data');
Route::get('display/ads/{advertisement}/file', [DisplayController::class, 'advertisementFile'])
    ->name('display.ads.file');

Route::middleware(['auth', 'verified', 'staff.department'])->group(function () {
    Route::get('dashboard', DashboardController::class)->name('dashboard');

    Route::get('queue', [QueueController::class, 'index'])->name('queue.index');
    Route::post('queue/{visit}/start', [QueueController::class, 'start'])->name('queue.start');
    Route::post('queue/{visit}/recall', [QueueController::class, 'recall'])->name('queue.recall');
    Route::post('queue/{visit}/complete', [QueueController::class, 'complete'])->name('queue.complete');

    Route::get('visits', [VisitController::class, 'index'])->name('visits.index');
    Route::get('visits/export/{format}', [VisitController::class, 'export'])
        ->whereIn('format', ['xlsx', 'pdf'])
        ->name('visits.export');

    Route::middleware('admin')->group(function () {
        Route::get('visitors', [VisitorController::class, 'index'])->name('visitors.index');
        Route::get('visitors/export/{format}', [VisitorController::class, 'export'])
            ->whereIn('format', ['xlsx', 'pdf'])
            ->name('visitors.export');
        Route::get('visitors/{visitor}', [VisitorController::class, 'show'])->name('visitors.show');
        Route::patch('visitors/{visitor}', [VisitorController::class, 'update'])->name('visitors.update');
        Route::delete('visitors/{visitor}', [VisitorController::class, 'destroy'])->name('visitors.destroy');
        Route::post('visitors/{visitor}/reset-face', [VisitorController::class, 'resetFace'])->name('visitors.reset-face');
        Route::get('visitors/{visitor}/photo', [VisitorController::class, 'photo'])->name('visitors.photo');
        Route::post('visitors/{visitor}/check-in', [VisitorController::class, 'checkIn'])->name('visitors.check-in');

        Route::resource('departments', DepartmentController::class)->only(['index', 'store', 'update', 'destroy']);
        Route::resource('advertisements', AdvertisementController::class)->only(['index', 'store', 'update', 'destroy']);
        Route::get('configuration', [SettingsController::class, 'edit'])->name('configuration.edit');
        Route::put('configuration', [SettingsController::class, 'update'])->name('configuration.update');
        Route::post('configuration/printer-token', [SettingsController::class, 'regeneratePrinterToken'])->name('configuration.printer-token');
        Route::post('configuration/kiosk-key', [SettingsController::class, 'regenerateKioskKey'])->name('configuration.kiosk-key');
        Route::delete('configuration/kiosk-key', [SettingsController::class, 'disableKioskKey'])->name('configuration.kiosk-key.disable');
        Route::get('printer-agent', [PrinterAgentController::class, 'index'])->name('printer-agent.index');
        Route::get('printer-agent/download', [PrinterAgentController::class, 'download'])->name('printer-agent.download');
        Route::resource('users', UserController::class)->only(['index', 'store', 'update', 'destroy']);

        Route::middleware('password.confirm')->prefix('backups')->name('backups.')->group(function () {
            Route::get('/', [BackupController::class, 'index'])->name('index');
            Route::post('/', [BackupController::class, 'store'])->name('store');
            Route::post('upload', [BackupController::class, 'upload'])->name('upload');
            Route::get('{backup}/download', [BackupController::class, 'download'])->name('download');
            Route::post('{backup}/restore', [BackupController::class, 'restore'])->name('restore');
            Route::delete('{backup}', [BackupController::class, 'destroy'])->name('destroy');
        });

        Route::middleware('password.confirm')->prefix('updates')->name('updates.')->group(function () {
            Route::get('/', [UpdateController::class, 'index'])->name('index');
            Route::post('check', [UpdateController::class, 'check'])->name('check');
            Route::get('status', [UpdateController::class, 'status'])->name('status');
            Route::post('/', [UpdateController::class, 'store'])->name('store');
        });
    });
});

require __DIR__.'/settings.php';
