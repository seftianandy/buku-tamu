<?php

namespace Tests\Feature;

use App\Models\Setting;
use App\Models\User;
use App\Models\Visit;
use App\Models\Visitor;
use App\Services\BackupService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;
use ZipArchive;

class BackupTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('local');
        $this->admin = User::factory()->admin()->create(['email' => 'admin@example.com']);
    }

    /**
     * Act as the admin with a freshly confirmed password, as the backup routes require.
     */
    private function asConfirmedAdmin(): static
    {
        return $this->actingAs($this->admin)
            ->withSession(['auth.password_confirmed_at' => time()]);
    }

    private function createBackup(): string
    {
        $this->asConfirmedAdmin()->post(route('backups.store'))->assertRedirect();

        return basename(Storage::disk('local')->files(BackupService::DIRECTORY)[0]);
    }

    private function restore(string $name, string $confirmation = 'PULIHKAN'): TestResponse
    {
        return $this->asConfirmedAdmin()->post(route('backups.restore', $name), [
            'confirmation' => $confirmation,
        ]);
    }

    public function test_only_admins_with_a_confirmed_password_can_open_backups(): void
    {
        $this->get(route('backups.index'))->assertRedirect(route('login'));
        $this->actingAs(User::factory()->staff()->create())->get(route('backups.index'))->assertForbidden();
        $this->actingAs($this->admin)->get(route('backups.index'))->assertRedirect(route('password.confirm'));

        $this->asConfirmedAdmin()->get(route('backups.index'))
            ->assertOk()
            ->assertInertia(fn ($page) => $page->component('backups/index')->has('backups', 0));
    }

    public function test_backup_contains_every_table_and_private_files(): void
    {
        Storage::disk('local')->put('visitor-photos/face.jpg', 'photo-bytes');
        Visit::factory()->create();

        $name = $this->createBackup();

        $zip = new ZipArchive;
        $this->assertTrue($zip->open(Storage::disk('local')->path(BackupService::DIRECTORY.'/'.$name)));

        $manifest = json_decode($zip->getFromName('manifest.json'), true);
        $this->assertSame(BackupService::FORMAT_VERSION, $manifest['format_version']);
        $this->assertSame(1, $manifest['counts']['visits']);
        $this->assertSame(1, $manifest['files']);

        foreach (BackupService::TABLES as $table) {
            $this->assertNotFalse($zip->locateName("tables/{$table}.jsonl"), $table);
        }

        $this->assertSame('photo-bytes', $zip->getFromName('files/visitor-photos/face.jpg'));
        $zip->close();

        $this->asConfirmedAdmin()->get(route('backups.index'))
            ->assertInertia(fn ($page) => $page->where('backups.0.name', $name)->where('backups.0.counts.visits', 1));
    }

    public function test_restore_replaces_data_and_files_and_logs_everyone_out(): void
    {
        Storage::disk('local')->put('visitor-photos/face.jpg', 'photo-bytes');
        $visitor = Visitor::factory()->create([
            'name' => 'Siti',
            'photo_path' => 'visitor-photos/face.jpg',
            'face_descriptors' => [array_fill(0, 128, 0.1)],
        ]);
        $visit = Visit::factory()->create(['visitor_id' => $visitor->id]);

        $name = $this->createBackup();

        $visitor->delete();
        Storage::disk('local')->delete('visitor-photos/face.jpg');
        Storage::disk('local')->put('visitor-photos/new.jpg', 'added-later');
        Visitor::factory()->create(['name' => 'Tamu baru']);

        $this->restore($name)
            ->assertRedirect(route('login'))
            ->assertSessionHas('status');

        $this->assertGuest();

        $restored = Visitor::query()->findOrFail($visitor->id);
        $this->assertSame('Siti', $restored->name);
        $this->assertSame([array_fill(0, 128, 0.1)], $restored->face_descriptors);
        $this->assertTrue(Visit::query()->whereKey($visit->id)->exists());
        $this->assertFalse(Visitor::query()->where('name', 'Tamu baru')->exists());
        $this->assertTrue(User::query()->where('email', 'admin@example.com')->exists());

        // Auto-increment ids continue after the restored rows (PostgreSQL sequences are reset).
        $this->assertGreaterThan($visitor->id, Visitor::factory()->create()->id);

        Storage::disk('local')->assertExists('visitor-photos/face.jpg');
        Storage::disk('local')->assertMissing('visitor-photos/new.jpg');

        $snapshots = collect(Storage::disk('local')->files(BackupService::DIRECTORY))
            ->filter(fn (string $file) => str_contains($file, 'pre-restore-'));
        $this->assertCount(1, $snapshots);
    }

    public function test_restore_requires_the_confirmation_phrase(): void
    {
        $name = $this->createBackup();
        Visitor::factory()->create(['name' => 'Tetap ada']);

        $this->restore($name, 'ya')->assertSessionHasErrors('confirmation');

        $this->assertTrue(Visitor::query()->where('name', 'Tetap ada')->exists());
        $this->assertAuthenticatedAs($this->admin);
    }

    public function test_restore_rejects_a_backup_made_with_another_app_key(): void
    {
        $name = $this->createBackup();
        Visitor::factory()->create(['name' => 'Tetap ada']);

        config(['app.key' => 'base64:'.base64_encode(random_bytes(32))]);

        $this->restore($name)->assertSessionHasErrors('backup_action');

        $this->assertTrue(Visitor::query()->where('name', 'Tetap ada')->exists());
    }

    public function test_backup_names_cannot_escape_the_backup_directory(): void
    {
        Storage::disk('local')->put('secret.zip', 'x');

        $this->asConfirmedAdmin()->get('/backups/..%2Fsecret.zip/download')->assertNotFound();
        $this->asConfirmedAdmin()->get(route('backups.download', 'missing.zip'))->assertNotFound();
        $this->restore('missing.zip')->assertNotFound();
    }

    public function test_admin_can_upload_download_and_delete_backups(): void
    {
        Setting::query()->create(['key' => 'institution_name', 'value' => 'Kantor']);
        $name = $this->createBackup();
        $path = Storage::disk('local')->path(BackupService::DIRECTORY.'/'.$name);

        $this->asConfirmedAdmin()->post(route('backups.upload'), [
            'backup' => new UploadedFile($path, $name, 'application/zip', null, true),
        ])->assertRedirect()->assertSessionHasNoErrors();

        $this->assertCount(2, Storage::disk('local')->files(BackupService::DIRECTORY));

        $this->asConfirmedAdmin()->get(route('backups.download', $name))->assertDownload($name);

        $this->asConfirmedAdmin()->delete(route('backups.destroy', $name))->assertRedirect();
        Storage::disk('local')->assertMissing(BackupService::DIRECTORY.'/'.$name);
    }

    public function test_upload_rejects_files_that_are_not_backups(): void
    {
        $this->asConfirmedAdmin()->post(route('backups.upload'), [
            'backup' => UploadedFile::fake()->create('data.csv', 5, 'text/csv'),
        ])->assertSessionHasErrors('backup');

        $zipPath = tempnam(sys_get_temp_dir(), 'not-backup');
        $zip = new ZipArchive;
        $zip->open($zipPath, ZipArchive::OVERWRITE);
        $zip->addFromString('readme.txt', 'hello');
        $zip->close();

        $this->asConfirmedAdmin()->post(route('backups.upload'), [
            'backup' => new UploadedFile($zipPath, 'random.zip', 'application/zip', null, true),
        ])->assertSessionHasErrors('backup');

        $this->assertSame([], Storage::disk('local')->files(BackupService::DIRECTORY));
    }
}
