<?php

namespace Tests\Feature;

use App\Enums\AdvertisementType;
use App\Models\Advertisement;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class AdvertisementTest extends TestCase
{
    use RefreshDatabase;

    public function test_only_admin_can_manage_advertisements(): void
    {
        $staff = User::factory()->staff()->create();

        $this->get(route('advertisements.index'))->assertRedirect(route('login'));
        $this->actingAs($staff)->get(route('advertisements.index'))->assertForbidden();
    }

    public function test_admin_can_upload_an_image_and_a_video(): void
    {
        Storage::fake('local');
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin)->post(route('advertisements.store'), [
            'title' => 'Banner',
            'file' => UploadedFile::fake()->image('banner.jpg'),
            'duration_seconds' => 8,
            'sort_order' => 1,
            'is_active' => true,
        ])->assertRedirect();

        $this->actingAs($admin)->post(route('advertisements.store'), [
            'title' => 'Video',
            'file' => UploadedFile::fake()->create('promo.mp4', 500, 'video/mp4'),
            'duration_seconds' => 8,
            'sort_order' => 2,
            'is_active' => true,
        ])->assertRedirect();

        $this->assertSame(AdvertisementType::Image, Advertisement::query()->where('title', 'Banner')->first()->type);
        $this->assertSame(AdvertisementType::Video, Advertisement::query()->where('title', 'Video')->first()->type);
        Storage::disk('local')->assertExists(Advertisement::query()->where('title', 'Banner')->value('path'));
    }

    public function test_upload_rejects_unsupported_files(): void
    {
        Storage::fake('local');
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin)->post(route('advertisements.store'), [
            'title' => 'Script',
            'file' => UploadedFile::fake()->create('x.php', 10, 'text/x-php'),
            'duration_seconds' => 8,
            'sort_order' => 1,
            'is_active' => true,
        ])->assertSessionHasErrors('file');

        $this->assertSame(0, Advertisement::query()->count());
    }

    public function test_admin_can_update_without_replacing_the_file(): void
    {
        $admin = User::factory()->admin()->create();
        $advertisement = Advertisement::factory()->create(['title' => 'Lama']);

        $this->actingAs($admin)->patch(route('advertisements.update', $advertisement), [
            'title' => 'Baru',
            'duration_seconds' => 12,
            'sort_order' => 3,
            'is_active' => false,
        ])->assertRedirect();

        $advertisement->refresh();
        $this->assertSame('Baru', $advertisement->title);
        $this->assertFalse($advertisement->is_active);
    }

    public function test_deleting_an_advertisement_removes_its_file(): void
    {
        Storage::fake('local');
        Storage::disk('local')->put('advertisements/x.jpg', 'x');
        $admin = User::factory()->admin()->create();
        $advertisement = Advertisement::factory()->create(['path' => 'advertisements/x.jpg']);

        $this->actingAs($admin)->delete(route('advertisements.destroy', $advertisement))->assertRedirect();

        $this->assertModelMissing($advertisement);
        Storage::disk('local')->assertMissing('advertisements/x.jpg');
    }
}
