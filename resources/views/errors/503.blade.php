@php
    $isKiosk = request()->is('kiosk') || request()->is('kiosk/*') || request()->is('display') || request()->is('display/*');
    $homeUrl = $isKiosk ? route('kiosk') : url('/');
@endphp
@include('errors.minimal', [
    'code' => '503',
    'title' => 'Layanan sedang tidak tersedia',
    'message' => 'Sistem sedang pemeliharaan atau sementara tidak tersedia. Silakan coba lagi sebentar.',
    'homeUrl' => $homeUrl,
    'seconds' => 15,
])
