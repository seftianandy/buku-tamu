<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TrustedProxyTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @return array<string, string>
     */
    private function proxyHeaders(): array
    {
        return [
            'X-Forwarded-Proto' => 'https',
            'X-Forwarded-Host' => 'nek.example.test',
            'X-Forwarded-Port' => '443',
        ];
    }

    public function test_login_redirect_uses_https_behind_a_tls_terminating_proxy(): void
    {
        $user = User::factory()->admin()->create();

        $response = $this->withHeaders($this->proxyHeaders())->post(route('login.store'), [
            'email' => $user->email,
            'password' => 'password',
        ]);

        $response->assertRedirect('https://nek.example.test/dashboard');
    }

    public function test_logout_redirect_uses_https_behind_a_tls_terminating_proxy(): void
    {
        $user = User::factory()->admin()->create();

        $response = $this->actingAs($user)->withHeaders($this->proxyHeaders())->post(route('logout'));

        $this->assertStringStartsWith('https://nek.example.test', (string) $response->headers->get('Location'));
    }

    public function test_urls_stay_http_without_proxy_headers(): void
    {
        $user = User::factory()->admin()->create();

        $response = $this->post(route('login.store'), [
            'email' => $user->email,
            'password' => 'password',
        ]);

        $this->assertStringStartsWith('http://', (string) $response->headers->get('Location'));
    }
}
