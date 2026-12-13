<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Arr;
use Tests\TestCase;

class TranslationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        app()->setLocale('id');
    }

    public function test_failed_login_shows_a_readable_indonesian_message(): void
    {
        $user = User::factory()->create();

        $response = $this->from('/login')->post('/login', [
            'email' => $user->email,
            'password' => 'salah-total',
        ]);

        $response->assertSessionHasErrors('email');

        $message = session('errors')->first('email');

        $this->assertSame('Email atau kata sandi salah.', $message);
        $this->assertStringNotContainsString('auth.', $message);
    }

    public function test_validation_messages_are_translated_with_field_names(): void
    {
        $validator = validator(['email' => '', 'name' => 'x'], [
            'email' => 'required',
            'name' => 'min:3',
        ]);

        $this->assertSame('Email wajib diisi.', $validator->errors()->first('email'));
        $this->assertSame('Nama minimal 3 karakter.', $validator->errors()->first('name'));
    }

    public function test_every_english_translation_key_exists_in_indonesian(): void
    {
        foreach (['auth', 'validation', 'passwords', 'pagination'] as $file) {
            $english = array_keys(array_filter(Arr::dot(require lang_path("en/{$file}.php")), 'is_string'));
            $indonesian = array_keys(array_filter(Arr::dot(require lang_path("id/{$file}.php")), 'is_string'));

            $this->assertSame([], array_values(array_diff($english, $indonesian)), "Kunci hilang di lang/id/{$file}.php");
        }
    }
}
