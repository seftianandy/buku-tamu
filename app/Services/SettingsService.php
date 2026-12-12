<?php

namespace App\Services;

use App\Models\Setting;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Str;

/**
 * Pengaturan bisnis yang dapat diubah admin lewat halaman konfigurasi.
 *
 * Nilai dibaca dari database (di-cache di store bersama agar konsisten antar worker),
 * dan jatuh ke config/guestbook.php (yang berasal dari .env) bila belum diatur.
 */
class SettingsService
{
    public const CACHE_KEY = 'guestbook.settings';

    /**
     * @var array<string, array{config: string, secret: bool}>
     */
    private const DEFINITIONS = [
        'institution_name' => ['config' => 'guestbook.institution_name', 'secret' => false],
        'ticket_return_seconds' => ['config' => 'guestbook.ticket.return_seconds', 'secret' => false],
        'voice_enabled' => ['config' => 'guestbook.voice.enabled', 'secret' => false],
        'face_threshold' => ['config' => 'guestbook.face.threshold', 'secret' => false],
        'printer_token' => ['config' => 'guestbook.printer.token', 'secret' => true],
        'kiosk_key' => ['config' => 'guestbook.kiosk.key', 'secret' => true],
        'kiosk_screensaver_seconds' => ['config' => 'guestbook.kiosk.screensaver_seconds', 'secret' => false],
    ];

    public function institutionName(): string
    {
        return (string) $this->get('institution_name');
    }

    public function ticketReturnSeconds(): int
    {
        return max(3, (int) $this->get('ticket_return_seconds'));
    }

    /**
     * Idle time before the kiosk switches to its full-screen screensaver.
     */
    public function screensaverSeconds(): int
    {
        return min(3600, max(10, (int) $this->get('kiosk_screensaver_seconds')));
    }

    public function voiceEnabled(): bool
    {
        return filter_var($this->get('voice_enabled'), FILTER_VALIDATE_BOOLEAN);
    }

    public function faceThreshold(): float
    {
        return (float) $this->get('face_threshold');
    }

    public function printerToken(): string
    {
        return (string) $this->get('printer_token');
    }

    public function kioskKey(): string
    {
        return (string) $this->get('kiosk_key');
    }

    public const KIOSK_COOKIE = 'kiosk_device';

    /**
     * Token perangkat kiosk turunan dari kunci kiosk; berubah otomatis bila kunci dibuat ulang.
     */
    public function kioskDeviceToken(): string
    {
        return hash_hmac('sha256', $this->kioskKey(), (string) config('app.key'));
    }

    /**
     * Kiosk terbuka bila kunci belum diatur, selain itu perangkat harus sudah dipasangkan.
     */
    public function isKioskPaired(Request $request): bool
    {
        if ($this->kioskKey() === '') {
            return true;
        }

        return hash_equals($this->kioskDeviceToken(), (string) $request->cookie(self::KIOSK_COOKIE));
    }

    public function regeneratePrinterToken(): string
    {
        return $this->generateSecret('printer_token');
    }

    public function regenerateKioskKey(): string
    {
        return $this->generateSecret('kiosk_key');
    }

    public function get(string $key): mixed
    {
        $definition = self::DEFINITIONS[$key] ?? null;

        if ($definition === null) {
            return null;
        }

        $stored = $this->loadAll()[$key] ?? null;

        if ($stored !== null && $stored !== '') {
            if (! $definition['secret']) {
                return $stored;
            }

            try {
                return Crypt::decryptString($stored);
            } catch (DecryptException) {
                // Nilai rusak (APP_KEY berubah): perlakukan sebagai belum diatur.
            }
        }

        return config($definition['config']);
    }

    public function set(string $key, string|int|float|null $value): void
    {
        $definition = self::DEFINITIONS[$key] ?? null;

        abort_if($definition === null, 500, "Pengaturan tidak dikenal: {$key}");

        if ($value === null || $value === '') {
            Setting::query()->where('key', $key)->delete();
        } else {
            Setting::query()->updateOrCreate(
                ['key' => $key],
                [
                    'value' => $definition['secret'] ? Crypt::encryptString((string) $value) : (string) $value,
                    'is_secret' => $definition['secret'],
                ],
            );
        }

        Cache::forget(self::CACHE_KEY);
    }

    private function generateSecret(string $key): string
    {
        $secret = Str::lower(bin2hex(random_bytes(32)));

        $this->set($key, $secret);

        return $secret;
    }

    /**
     * @return array<string, string|null>
     */
    private function loadAll(): array
    {
        try {
            return Cache::rememberForever(
                self::CACHE_KEY,
                fn (): array => Setting::query()->pluck('value', 'key')->all(),
            );
        } catch (QueryException) {
            return [];
        }
    }
}
