<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;
use ZipArchive;

class PrinterAgentDownloadTest extends TestCase
{
    use RefreshDatabase;

    public function test_only_admin_can_open_the_printer_agent_page(): void
    {
        $this->actingAs(User::factory()->staff()->create())
            ->get(route('printer-agent.index'))->assertForbidden();

        $this->actingAs(User::factory()->admin()->create())
            ->get(route('printer-agent.index'))->assertOk();
    }

    public function test_page_reports_agent_online_after_a_recent_poll(): void
    {
        config(['guestbook.printer.token' => 'tok']);

        $this->getJson(route('printer.jobs.next'), ['Authorization' => 'Bearer tok'])->assertNoContent();

        $this->actingAs(User::factory()->admin()->create())
            ->get(route('printer-agent.index'))
            ->assertInertia(fn ($page) => $page->where('agentOnline', true)->where('tokenConfigured', true));

        Cache::forget('printer-agent.last-seen');
    }

    public function test_download_is_blocked_without_a_configured_token(): void
    {
        config(['guestbook.printer.token' => null]);

        $this->actingAs(User::factory()->admin()->create())
            ->get(route('printer-agent.download'))->assertStatus(422);
    }

    public function test_download_contains_the_agent_and_a_prefilled_config(): void
    {
        config(['guestbook.printer.token' => 'tok-123']);

        $response = $this->actingAs(User::factory()->admin()->create())
            ->get(route('printer-agent.download'))
            ->assertOk()
            ->assertDownload('printer-agent.zip');

        $path = tempnam(sys_get_temp_dir(), 'zip-test-');
        file_put_contents($path, $response->streamedContent());

        $zip = new ZipArchive;
        $this->assertTrue($zip->open($path));
        $this->assertNotFalse($zip->locateName('printer-agent/agent.js'));
        $this->assertNotFalse($zip->locateName('printer-agent/install-windows.ps1'));
        $config = json_decode($zip->getFromName('printer-agent/config.json'), true);
        $zip->close();
        unlink($path);

        $this->assertSame('tok-123', $config['token']);
        $this->assertSame(rtrim(config('app.url'), '/'), $config['serverUrl']);
    }
}
