<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\UpdateService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

class UpdateTest extends TestCase
{
    use RefreshDatabase;

    private string $statePath;

    private string $versionFile;

    protected function setUp(): void
    {
        parent::setUp();

        $this->statePath = sys_get_temp_dir().'/buku-tamu-updater-'.uniqid();
        $this->versionFile = $this->statePath.'-VERSION';
        File::makeDirectory($this->statePath);
        File::put($this->versionFile, "v1.2.0\n");

        config([
            'updater.state_path' => $this->statePath,
            'updater.version_file' => $this->versionFile,
            'updater.repository' => 'acme/buku-tamu',
        ]);
        Cache::forget(UpdateService::CACHE_KEY);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->statePath);
        File::delete($this->versionFile);

        parent::tearDown();
    }

    private function admin(): User
    {
        return User::factory()->admin()->create();
    }

    /**
     * @param  list<string>  $tags
     */
    private function fakeTags(array $tags, int $status = 200): void
    {
        Http::fake([
            'api.github.com/repos/acme/buku-tamu/tags*' => Http::response(
                array_map(fn (string $name): array => ['name' => $name], $tags),
                $status,
            ),
        ]);
    }

    private function confirmed(User $user): static
    {
        return $this->actingAs($user)->withSession(['auth.password_confirmed_at' => time()]);
    }

    public function test_only_admins_with_a_confirmed_password_can_open_updates(): void
    {
        $this->fakeTags(['v1.2.0']);

        $this->get(route('updates.index'))->assertRedirect(route('login'));
        $this->actingAs(User::factory()->create())->get(route('updates.index'))->assertForbidden();
        $this->actingAs($this->admin())->get(route('updates.index'))->assertRedirect(route('password.confirm'));
    }

    public function test_the_highest_semver_tag_is_offered_as_an_update(): void
    {
        $this->fakeTags(['v1.9.2', 'nightly', 'v1.10.0', 'v1.10.0-beta.1', '1.3.0']);

        $this->confirmed($this->admin())->get(route('updates.index'))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->component('updates/index')
                ->where('currentVersion', 'v1.2.0')
                ->where('state', 'available')
                ->where('release.tag', 'v1.10.0')
                ->where('release.url', 'https://github.com/acme/buku-tamu/releases/tag/v1.10.0'));

        Http::assertSent(fn ($request) => $request->hasHeader('User-Agent', 'buku-tamu-updater'));
    }

    public function test_same_version_is_up_to_date_and_cannot_be_installed(): void
    {
        $this->fakeTags(['v1.2.0', 'v1.1.0']);
        $admin = $this->admin();

        $this->confirmed($admin)->get(route('updates.index'))
            ->assertInertia(fn (AssertableInertia $page) => $page->where('state', 'up_to_date'));

        $this->confirmed($admin)->post(route('updates.store'), ['tag' => 'v1.2.0'])
            ->assertSessionHasErrors(['update' => 'Aplikasi sudah memakai versi terbaru.']);

        $this->assertFileDoesNotExist($this->statePath.'/request.json');
    }

    public function test_private_repository_locks_updates(): void
    {
        $this->fakeTags([], 404);
        $admin = $this->admin();

        $this->confirmed($admin)->get(route('updates.index'))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('state', 'locked')
                ->where('release.message', 'Update aplikasi terkunci oleh developer.'));

        $this->confirmed($admin)->post(route('updates.store'), ['tag' => 'v2.0.0'])
            ->assertSessionHasErrors(['update' => 'Update aplikasi terkunci oleh developer.']);
    }

    public function test_rate_limited_check_reports_an_error(): void
    {
        $this->fakeTags([], 403);

        $this->confirmed($this->admin())->get(route('updates.index'))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('state', 'error')
                ->where('release.message', 'Batas permintaan GitHub tercapai. Coba lagi beberapa saat lagi.'));
    }

    public function test_repository_without_tags_has_no_release(): void
    {
        $this->fakeTags([]);

        $this->confirmed($this->admin())->get(route('updates.index'))
            ->assertInertia(fn (AssertableInertia $page) => $page->where('state', 'no_release'));
    }

    public function test_requesting_an_update_queues_it_for_the_host_updater(): void
    {
        $this->fakeTags(['v1.3.0']);
        $admin = $this->admin();

        $this->confirmed($admin)->post(route('updates.store'), ['tag' => 'v1.3.0'])
            ->assertRedirect()
            ->assertSessionHasNoErrors();

        $request = json_decode(File::get($this->statePath.'/request.json'), true);
        $status = json_decode(File::get($this->statePath.'/status.json'), true);

        $this->assertSame('v1.3.0', $request['tag']);
        $this->assertSame($admin->email, $request['requested_by']);
        $this->assertSame('queued', $status['state']);

        $this->confirmed($admin)->post(route('updates.store'), ['tag' => 'v1.3.0'])
            ->assertSessionHasErrors(['update' => 'Pembaruan lain sedang berjalan.']);
    }

    public function test_only_the_latest_release_can_be_requested(): void
    {
        $this->fakeTags(['v1.4.0', 'v1.3.0']);

        $this->confirmed($this->admin())->post(route('updates.store'), ['tag' => 'v1.3.0'])
            ->assertSessionHasErrors('update');

        $this->confirmed($this->admin())->post(route('updates.store'), ['tag' => 'main; rm -rf /'])
            ->assertSessionHasErrors('tag');

        $this->assertFileDoesNotExist($this->statePath.'/request.json');
    }

    public function test_status_endpoint_reports_progress_log_and_heartbeat(): void
    {
        File::put($this->statePath.'/status.json', json_encode([
            'state' => 'running',
            'step' => 'Build image (composer, React & Vue)',
            'tag' => 'v1.3.0',
        ]));
        File::put($this->statePath.'/update.log', "line 1\nline 2\n");
        File::put($this->statePath.'/heartbeat', 'now');

        $this->confirmed($this->admin())->getJson(route('updates.status'))
            ->assertOk()
            ->assertJson([
                'state' => 'running',
                'step' => 'Build image (composer, React & Vue)',
                'tag' => 'v1.3.0',
                'updater_online' => true,
                'log' => "line 1\nline 2",
            ]);
    }

    public function test_backup_create_command_uses_the_given_prefix(): void
    {
        Storage::fake('local');

        $this->artisan('backup:create', ['--prefix' => 'pre-update'])->assertSuccessful();

        $this->assertCount(1, Storage::disk('local')->files('backups'));
        $this->assertStringStartsWith('backups/pre-update-', Storage::disk('local')->files('backups')[0]);

        $this->artisan('backup:create', ['--prefix' => '../evil'])->assertFailed();
    }
}
