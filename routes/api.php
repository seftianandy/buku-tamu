<?php

use App\Http\Controllers\PrinterJobController;
use Illuminate\Support\Facades\Route;

Route::middleware(['printer.token', 'throttle:120,1'])->prefix('printer')->group(function () {
    Route::get('jobs/next', [PrinterJobController::class, 'next'])->name('printer.jobs.next');
    Route::post('jobs/{printJob}/ack', [PrinterJobController::class, 'ack'])->name('printer.jobs.ack');
});
