<?php

namespace Tests\Feature;

use App\Models\Visit;
use App\Services\SettingsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class KioskDeviceTest extends TestCase
{
    use RefreshDatabase;

    private function descriptor(): array
    {
        return array_fill(0, 128, 0.1);
    }

    public function test_kiosk_is_open_when_no_key_is_configured(): void
    {
        $this->postJson(route('kiosk.recognize'), ['descriptor' => $this->descriptor()])->assertOk();
    }

    public function test_kiosk_endpoints_are_blocked_without_pairing_when_a_key_is_set(): void
    {
        app(SettingsService::class)->regenerateKioskKey();
        $visit = Visit::factory()->create();

        $this->postJson(route('kiosk.recognize'), ['descriptor' => $this->descriptor()])->assertForbidden();
        $this->postJson(route('kiosk.check-in'), [])->assertForbidden();
        $this->postJson(route('kiosk.register'), [])->assertForbidden();
        $this->postJson(route('kiosk.print', $visit->public_token))->assertForbidden();

        $this->get(route('kiosk'))->assertOk()->assertInertia(fn ($page) => $page->where('paired', false));
    }

    public function test_pairing_with_the_correct_key_sets_a_cookie_that_unlocks_the_kiosk(): void
    {
        $key = app(SettingsService::class)->regenerateKioskKey();

        $response = $this->get(route('kiosk.pair', ['key' => $key]))->assertRedirect(route('kiosk'));
        $cookie = $response->getCookie(SettingsService::KIOSK_COOKIE);
        $this->assertNotNull($cookie);

        $this->withCredentials()->withCookie(SettingsService::KIOSK_COOKIE, $cookie->getValue())->postJson(route('kiosk.recognize'), ['descriptor' => $this->descriptor()])
            ->assertOk();
    }

    public function test_pairing_with_a_wrong_key_is_rejected(): void
    {
        app(SettingsService::class)->regenerateKioskKey();

        $this->get(route('kiosk.pair', ['key' => 'salah']))->assertForbidden();
    }

    public function test_regenerating_the_key_invalidates_paired_devices(): void
    {
        $settings = app(SettingsService::class);
        $oldToken = hash_hmac('sha256', $settings->regenerateKioskKey(), config('app.key'));
        $settings->regenerateKioskKey();

        $this->withCredentials()->withCookie(SettingsService::KIOSK_COOKIE, $oldToken)
            ->postJson(route('kiosk.recognize'), ['descriptor' => $this->descriptor()])
            ->assertForbidden();
    }
}
