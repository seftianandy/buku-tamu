<?php

namespace App\Http\Controllers;

use App\Enums\AdvertisementType;
use App\Http\Requests\AdvertisementRequest;
use App\Models\Advertisement;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

class AdvertisementController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('advertisements/index', [
            'advertisements' => Advertisement::query()
                ->orderBy('sort_order')
                ->orderBy('id')
                ->get()
                ->map(fn (Advertisement $advertisement): array => [
                    'id' => $advertisement->id,
                    'title' => $advertisement->title,
                    'type' => $advertisement->type->value,
                    'url' => route('display.ads.file', $advertisement, absolute: false),
                    'duration_seconds' => $advertisement->duration_seconds,
                    'sort_order' => $advertisement->sort_order,
                    'is_active' => $advertisement->is_active,
                ]),
        ]);
    }

    public function store(AdvertisementRequest $request): RedirectResponse
    {
        $data = $request->validated();
        $file = $request->file('file');
        $path = $file->store('advertisements', 'local');

        if ($path === false) {
            return back()->withErrors(['file' => 'File gagal disimpan.']);
        }

        Advertisement::create([
            'title' => $data['title'],
            'type' => str_starts_with((string) $file->getMimeType(), 'video/')
                ? AdvertisementType::Video
                : AdvertisementType::Image,
            'path' => $path,
            'duration_seconds' => $data['duration_seconds'],
            'sort_order' => $data['sort_order'],
            'is_active' => $data['is_active'],
        ]);

        $this->toastSuccess('Iklan ditambahkan.');

        return back();
    }

    public function update(AdvertisementRequest $request, Advertisement $advertisement): RedirectResponse
    {
        $advertisement->update($request->safe()->except('file'));

        $this->toastSuccess('Iklan diperbarui.');

        return back();
    }

    public function destroy(Advertisement $advertisement): RedirectResponse
    {
        Storage::disk('local')->delete($advertisement->path);
        $advertisement->delete();

        $this->toastSuccess('Iklan dihapus.');

        return back();
    }
}
