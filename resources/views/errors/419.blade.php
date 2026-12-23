@php
    $isKiosk = request()->is('kiosk') || request()->is('kiosk/*') || request()->is('display') || request()->is('display/*');
    $homeUrl = $isKiosk ? route('kiosk') : (url()->previous() ?: url('/'));
    if ($homeUrl === url()->current()) {
        $homeUrl = $isKiosk ? route('kiosk') : url('/');
    }
@endphp
@include('errors.minimal', [
    'code' => '419',
    'title' => 'Sesi berakhir',
    'message' => 'Sesi halaman ini sudah berakhir. Silakan kembali dan coba lagi.',
    'homeUrl' => $homeUrl,
    'seconds' => 8,
])
