@php
    $isKiosk = request()->is('kiosk') || request()->is('kiosk/*') || request()->is('display') || request()->is('display/*');
    $homeUrl = $isKiosk ? route('kiosk') : (url()->previous() ?: url('/'));
    if ($homeUrl === url()->current()) {
        $homeUrl = $isKiosk ? route('kiosk') : url('/');
    }
@endphp
@include('errors.minimal', [
    'code' => '404',
    'title' => 'Halaman tidak ditemukan',
    'message' => 'Data atau halaman yang Anda buka tidak tersedia. Mungkin sudah dihapus atau tautannya berubah.',
    'homeUrl' => $homeUrl,
    'seconds' => 10,
])
