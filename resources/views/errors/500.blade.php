@php
    $isKiosk = request()->is('kiosk') || request()->is('kiosk/*') || request()->is('display') || request()->is('display/*');
    $homeUrl = $isKiosk ? route('kiosk') : url('/');
@endphp
@include('errors.minimal', [
    'code' => '500',
    'title' => 'Terjadi kesalahan',
    'message' => 'Sistem mengalami kendala sementara. Silakan kembali dan coba lagi.',
    'homeUrl' => $homeUrl,
    'seconds' => 10,
])
