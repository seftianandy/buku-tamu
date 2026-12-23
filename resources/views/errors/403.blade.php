@php
    $isKiosk = request()->is('kiosk') || request()->is('kiosk/*') || request()->is('display') || request()->is('display/*');
    $homeUrl = $isKiosk ? route('kiosk') : (url()->previous() ?: url('/'));
    if ($homeUrl === url()->current()) {
        $homeUrl = $isKiosk ? route('kiosk') : url('/');
    }
@endphp
@include('errors.minimal', [
    'code' => '403',
    'title' => 'Akses tidak tersedia',
    'message' => 'Anda tidak memiliki akses ke halaman ini.',
    'homeUrl' => $homeUrl,
    'seconds' => 10,
])
