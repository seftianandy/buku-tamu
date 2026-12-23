<?php

namespace App\Http\Controllers;

use App\Enums\CheckInMethod;
use App\Enums\PrintJobStatus;
use App\Http\Requests\KioskCheckInRequest;
use App\Http\Requests\KioskRecognizeRequest;
use App\Http\Requests\KioskRegisterRequest;
use App\Http\Resources\VisitResource;
use App\Models\Advertisement;
use App\Models\Department;
use App\Models\PrintJob;
use App\Models\Visit;
use App\Models\Visitor;
use App\Services\FaceRecognitionService;
use App\Services\SettingsService;
use App\Services\VisitService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use RuntimeException;
use Throwable;

class KioskController extends Controller
{
    public function index(Request $request, SettingsService $settings): Response
    {
        return Inertia::render('kiosk/index', [
            'paired' => $settings->isKioskPaired($request),
            'ticketReturnSeconds' => $settings->ticketReturnSeconds(),
            'screensaverSeconds' => $settings->screensaverSeconds(),
            'institution' => $settings->institutionName(),
            'advertisements' => Advertisement::query()
                ->active()
                ->orderBy('sort_order')
                ->orderBy('id')
                ->get()
                ->map(fn (Advertisement $advertisement): array => $advertisement->toDisplayArray())
                ->values(),
            'departments' => Department::query()
                ->active()
                ->orderBy('name')
                ->get(['id', 'name', 'code']),
        ]);
    }

    public function pair(Request $request, SettingsService $settings): RedirectResponse
    {
        $key = $settings->kioskKey();

        abort_if($key === '' || ! hash_equals($key, (string) $request->query('key')), 403);

        return redirect()->route('kiosk')->withCookie(cookie(
            SettingsService::KIOSK_COOKIE,
            $settings->kioskDeviceToken(),
            60 * 24 * 365 * 5,
            httpOnly: true,
            sameSite: 'lax',
        ));
    }

    public function recognize(KioskRecognizeRequest $request, FaceRecognitionService $faces): JsonResponse
    {
        $visitor = $faces->match([$request->validated('descriptor')]);

        if (! $visitor) {
            $request->session()->forget(['kiosk.visitor_id', 'kiosk.recognized_at']);

            return response()->json(['matched' => false]);
        }

        $request->session()->put([
            'kiosk.visitor_id' => $visitor->id,
            'kiosk.recognized_at' => now()->timestamp,
        ]);

        $activeVisit = Visit::query()
            ->where('visitor_id', $visitor->id)
            ->whereIn('status', ['waiting', 'serving'])
            ->with(['visitor', 'department'])
            ->latest('checked_in_at')
            ->first();

        return response()->json([
            'matched' => true,
            'visitor' => [
                'id' => $visitor->id,
                'name' => $visitor->name,
                'origin' => $visitor->origin,
                'visits_this_year' => Visit::query()
                    ->where('visitor_id', $visitor->id)
                    ->whereBetween('visit_date', [
                        now()->startOfYear()->toDateString(),
                        now()->endOfYear()->toDateString(),
                    ])
                    ->count(),
            ],
            'active_visit' => $activeVisit ? new VisitResource($activeVisit) : null,
            'status_url' => $activeVisit ? route('kiosk.status', $activeVisit->public_token) : null,
        ]);
    }

    public function register(
        KioskRegisterRequest $request,
        FaceRecognitionService $faces,
        VisitService $visits,
    ): JsonResponse {
        $data = $request->validated();
        $descriptors = $data['face_descriptors'];
        $matchedVisitor = $faces->match($descriptors);

        if ($matchedVisitor) {
            $request->session()->put([
                'kiosk.visitor_id' => $matchedVisitor->id,
                'kiosk.recognized_at' => now()->timestamp,
            ]);

            return response()->json([
                'message' => 'Wajah sudah terdaftar sebagai '.$matchedVisitor->name.'. Silakan lanjut check-in.',
                'matched' => [
                    'name' => $matchedVisitor->name,
                    'origin' => $matchedVisitor->origin,
                ],
            ], 409);
        }

        $photoPath = $request->file('photo')->store('visitor-photos', 'local');

        if ($photoPath === false) {
            throw new RuntimeException('Foto tamu gagal disimpan.');
        }

        try {
            [$visitor, $visit] = DB::transaction(function () use ($data, $descriptors, $photoPath, $visits): array {
                $visitor = Visitor::create([
                    'name' => $data['name'],
                    'phone' => $data['phone'],
                    'origin' => $data['origin'],
                    'address' => $data['address'] ?? null,
                    'email' => $data['email'] ?? null,
                    'notes' => $data['notes'] ?? null,
                    'photo_path' => $photoPath,
                    'face_descriptors' => $descriptors,
                    'consent_at' => now(),
                ]);

                $visit = $visits->checkIn(
                    $visitor,
                    Department::query()->findOrFail((int) $data['department_id']),
                    $data['purpose'],
                    CheckInMethod::Face,
                );

                return [$visitor, $visit];
            });
        } catch (ValidationException $exception) {
            Storage::disk('local')->delete($photoPath);

            return response()->json([
                'message' => $exception->getMessage(),
                'errors' => $exception->errors(),
            ], 409);
        } catch (Throwable $exception) {
            Storage::disk('local')->delete($photoPath);

            throw $exception;
        }

        $request->session()->forget(['kiosk.visitor_id', 'kiosk.recognized_at']);

        return response()->json([
            'visitor' => [
                'id' => $visitor->id,
                'name' => $visitor->name,
                'origin' => $visitor->origin,
            ],
            'visit' => new VisitResource($visit),
            'public_token' => $visit->public_token,
            'status_url' => route('kiosk.status', $visit->public_token),
        ], 201);
    }

    public function checkIn(
        KioskCheckInRequest $request,
        VisitService $visits,
    ): JsonResponse {
        $visitorId = $request->session()->get('kiosk.visitor_id');
        $recognizedAt = (int) $request->session()->get('kiosk.recognized_at');

        if (! $visitorId || ! $recognizedAt || now()->getTimestamp() - $recognizedAt > 600) {
            return response()->json([
                'message' => 'Sesi pengenalan wajah sudah berakhir. Silakan scan ulang.',
            ], 409);
        }

        $visitor = Visitor::query()->find((int) $visitorId);

        if (! $visitor) {
            $request->session()->forget(['kiosk.visitor_id', 'kiosk.recognized_at']);

            return response()->json(['message' => 'Data tamu tidak ditemukan.'], 409);
        }

        try {
            $visit = $visits->checkIn(
                $visitor,
                Department::query()->findOrFail((int) $request->validated('department_id')),
                $request->validated('purpose'),
                CheckInMethod::Face,
            );
        } catch (ValidationException $exception) {
            return response()->json([
                'message' => $exception->getMessage(),
                'errors' => $exception->errors(),
            ], 409);
        }

        $request->session()->forget(['kiosk.visitor_id', 'kiosk.recognized_at']);

        return response()->json([
            'visit' => new VisitResource($visit),
            'public_token' => $visit->public_token,
            'status_url' => route('kiosk.status', $visit->public_token),
        ], 201);
    }

    public function print(string $token): JsonResponse
    {
        $visit = $this->visitByToken($token);

        if (! $visit) {
            return response()->json(['message' => 'Kunjungan tidak ditemukan.'], 404);
        }

        if (! $visit->visit_date->isToday()) {
            return response()->json(['message' => 'Nomor antrean sudah tidak berlaku.'], 409);
        }

        $job = PrintJob::query()
            ->where('visit_id', $visit->id)
            ->whereIn('status', [PrintJobStatus::Pending, PrintJobStatus::Printing])
            ->first();

        if (! $job) {
            if ($visit->printJobs()->count() >= 3) {
                return response()->json(['message' => 'Batas cetak ulang tercapai.'], 429);
            }

            $job = $visit->printJobs()->create(['status' => PrintJobStatus::Pending]);
        }

        return response()->json(['id' => $job->id, 'status' => $job->status->value], 201);
    }

    public function status(string $token): Response|RedirectResponse
    {
        $visit = $this->visitByToken($token);

        if (! $visit) {
            return redirect()->route('kiosk');
        }

        return Inertia::render('kiosk/status', [
            'visit' => (new VisitResource($visit))->resolve(request()),
            'token' => $token,
        ]);
    }

    public function statusData(string $token): JsonResponse
    {
        $visit = $this->visitByToken($token);

        if (! $visit) {
            return response()->json(['message' => 'Kunjungan tidak ditemukan.'], 404);
        }

        return response()->json((new VisitResource($visit))->resolve(request()));
    }

    private function visitByToken(string $token): ?Visit
    {
        return Visit::query()
            ->where('public_token', $token)
            ->with(['visitor', 'department'])
            ->first();
    }
}
