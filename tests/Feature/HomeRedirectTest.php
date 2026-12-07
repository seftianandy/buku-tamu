<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class HomeRedirectTest extends TestCase
{
    use RefreshDatabase;

    public function test_home_redirects_to_kiosk(): void
    {
        $this->get('/')->assertRedirect('/kiosk');
    }
}
