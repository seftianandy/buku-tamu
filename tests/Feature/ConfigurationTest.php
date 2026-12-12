<?php

namespace Tests\Feature;

use App\Models\Setting;
use App\Models\User;
use App\Services\SettingsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ConfigurationTest extends TestCase
{
    use RefreshDatabase;

    public function test_only_admin_can_open_configuration(): void
    {
        $this->get(route('configuration.edit'))->assertRedirect(route('login'));
        $this->actingAs(User::factory()->staff()->create())->get(route('configuration.edit'))->assertForbidden();
        $this->actingAs(User::factory()->admin()->create())->get(route('configuration.edit'))->assertOk();
    }

    public function test_settings_fall_back_to_config_until_saved(): void
    {
        config(['guestbook.institution_name' => 'Dari Env', 'guestbook.face.threshold' => 0.45]);

        $settings = app(SettingsService::class);

        $this->assertSame('Dari Env', $settings->institutionName());
        $this->assertSame(0.45, $settings->faceThreshold());
    }

    public function test_admin_can_save_configuration_and_it_overrides_config(): void
    {
        config(['guestbook.institution_name' => 'Dari Env']);
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin)->put(route('configuration.update'), [
            'institution_name' => 'Dinas Contoh',
            'ticket_return_seconds' => 12,
            'kiosk_screensaver_seconds' => 90,
            'face_threshold' => 0.42,
            'voice_enabled' => false,
        ])->assertRedirect();

        $settings = app(SettingsService::class);
        $this->assertSame('Dinas Contoh', $settings->institutionName());
        $this->assertSame(12, $settings->ticketReturnSeconds());
        $this->assertSame(90, $settings->screensaverSeconds());
        $this->assertSame(0.42, $settings->faceThreshold());
        $this->assertFalse($settings->voiceEnabled());
    }

    public function test_voice_is_enabled_by_default_and_can_be_toggled(): void
    {
        $settings = app(SettingsService::class);
        $this->assertTrue($settings->voiceEnabled());

        $admin = User::factory()->admin()->create();
        $payload = [
            'institution_name' => 'Dinas',
            'ticket_return_seconds' => 8,
            'kiosk_screensaver_seconds' => 60,
            'face_threshold' => 0.5,
        ];

        $this->actingAs($admin)->put(route('configuration.update'), $payload + ['voice_enabled' => false])->assertRedirect();
        $this->assertFalse(app(SettingsService::class)->voiceEnabled());

        $this->actingAs($admin)->put(route('configuration.update'), $payload + ['voice_enabled' => true])->assertRedirect();
        $this->assertTrue(app(SettingsService::class)->voiceEnabled());
    }

    public function test_configuration_is_validated(): void
    {
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin)->put(route('configuration.update'), [
            'institution_name' => '',
            'ticket_return_seconds' => 1,
            'kiosk_screensaver_seconds' => 5,
            'face_threshold' => 0.9,
        ])->assertSessionHasErrors(['institution_name', 'ticket_return_seconds', 'kiosk_screensaver_seconds', 'face_threshold']);

        $this->actingAs($admin)->put(route('configuration.update'), [
            'institution_name' => 'Dinas',
            'ticket_return_seconds' => 8,
            'kiosk_screensaver_seconds' => 3601,
            'face_threshold' => 0.5,
            'voice_enabled' => true,
        ])->assertSessionHasErrors(['kiosk_screensaver_seconds']);
    }

    public function test_printer_token_is_generated_encrypted_and_replaced_on_regeneration(): void
    {
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin)->post(route('configuration.printer-token'))->assertRedirect();

        $token = app(SettingsService::class)->printerToken();
        $this->assertSame(64, strlen($token));
        $this->assertNotSame($token, Setting::query()->where('key', 'printer_token')->value('value'));
        $this->assertTrue(Setting::query()->where('key', 'printer_token')->value('is_secret'));

        $this->getJson(route('printer.jobs.next'), ['Authorization' => 'Bearer '.$token])->assertNoContent();

        $this->actingAs($admin)->post(route('configuration.printer-token'))->assertRedirect();

        $this->getJson(route('printer.jobs.next'), ['Authorization' => 'Bearer '.$token])->assertUnauthorized();
    }

    public function test_download_uses_the_token_created_in_configuration(): void
    {
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin)->get(route('printer-agent.download'))->assertStatus(422);

        $this->actingAs($admin)->post(route('configuration.printer-token'));

        $this->actingAs($admin)->get(route('printer-agent.download'))->assertOk();
    }

    public function test_kiosk_key_can_be_enabled_and_disabled(): void
    {
        $admin = User::factory()->admin()->create();
        $settings = app(SettingsService::class);

        $this->actingAs($admin)->post(route('configuration.kiosk-key'))->assertRedirect();
        $this->assertNotSame('', $settings->kioskKey());

        $this->actingAs($admin)->delete(route('configuration.kiosk-key.disable'))->assertRedirect();
        $this->assertSame('', $settings->kioskKey());
    }
}
