<?php

namespace App\Http\Controllers;

use App\Http\Requests\ConfigurationRequest;
use App\Services\SettingsService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class SettingsController extends Controller
{
    public function edit(Request $request, SettingsService $settings): Response
    {
        return Inertia::render('configuration/index', [
            'settings' => [
                'institution_name' => $settings->institutionName(),
                'ticket_return_seconds' => $settings->ticketReturnSeconds(),
                'kiosk_screensaver_seconds' => $settings->screensaverSeconds(),
                'face_threshold' => $settings->faceThreshold(),
                'voice_enabled' => $settings->voiceEnabled(),
            ],
            'printerToken' => $settings->printerToken(),
            'kioskKey' => $settings->kioskKey(),
            'kioskPairUrl' => $settings->kioskKey() !== ''
                ? route('kiosk.pair', ['key' => $settings->kioskKey()])
                : null,
        ]);
    }

    public function update(ConfigurationRequest $request, SettingsService $settings): RedirectResponse
    {
        $data = $request->validated();

        $settings->set('institution_name', $data['institution_name']);
        $settings->set('ticket_return_seconds', $data['ticket_return_seconds']);
        $settings->set('kiosk_screensaver_seconds', $data['kiosk_screensaver_seconds']);
        $settings->set('face_threshold', $data['face_threshold']);
        $settings->set('voice_enabled', $data['voice_enabled'] ? '1' : '0');

        $this->toastSuccess('Konfigurasi disimpan.');

        return back();
    }

    public function regeneratePrinterToken(SettingsService $settings): RedirectResponse
    {
        $settings->regeneratePrinterToken();

        $this->toastSuccess('Token printer dibuat. Unduh ulang printer agent.');

        return back();
    }

    public function regenerateKioskKey(SettingsService $settings): RedirectResponse
    {
        $settings->regenerateKioskKey();

        $this->toastSuccess('Kunci kiosk dibuat. Pasangkan ulang perangkat kiosk.');

        return back();
    }

    public function disableKioskKey(SettingsService $settings): RedirectResponse
    {
        $settings->set('kiosk_key', null);

        $this->toastSuccess('Kunci kiosk dinonaktifkan.');

        return back();
    }
}
