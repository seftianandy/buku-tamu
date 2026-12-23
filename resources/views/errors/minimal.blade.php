<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $title }} - {{ config('app.name') }}</title>
    <style>
        :root { color-scheme: light; --bg:#f6f8f6; --card:#ffffff; --ink:#14231a; --muted:#5f7268; --line:#d8e3dc; --accent:#2f6a4a; --accent-soft:#e8f2ec; }
        * { box-sizing: border-box; }
        body { margin:0; min-height:100vh; display:grid; place-items:center; padding:24px; background:radial-gradient(circle at top, #eef5f0, var(--bg) 55%); color:var(--ink); font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; }
        main { width:min(680px, 100%); background:var(--card); border:1px solid var(--line); border-radius:24px; padding:32px; box-shadow:0 24px 80px -40px rgba(20,35,26,.35); }
        .code { display:inline-flex; align-items:center; border-radius:999px; padding:6px 12px; font:700 12px/1 ui-monospace, SFMono-Regular, monospace; letter-spacing:.18em; color:var(--accent); background:var(--accent-soft); }
        h1 { margin:18px 0 10px; font-size:clamp(28px, 5vw, 42px); line-height:1.1; letter-spacing:-.03em; }
        p { margin:0; color:var(--muted); font-size:16px; line-height:1.7; }
        .actions { margin-top:24px; display:flex; flex-wrap:wrap; gap:12px; align-items:center; }
        .btn { display:inline-flex; align-items:center; justify-content:center; min-height:48px; padding:0 18px; border-radius:12px; border:1px solid var(--accent); background:var(--accent); color:#fff; font:600 15px/1 ui-sans-serif, system-ui, sans-serif; text-decoration:none; }
        .hint { font-size:13px; color:var(--muted); }
        kbd { font:600 11px/1 ui-monospace, SFMono-Regular, monospace; padding:4px 6px; border-radius:6px; border:1px solid var(--line); background:#f8faf9; color:var(--ink); }
        .count { margin-top:18px; font-size:13px; color:var(--muted); }
    </style>
</head>
<body>
<main role="main" aria-labelledby="error-title">
    <span class="code">ERROR {{ $code }}</span>
    <h1 id="error-title">{{ $title }}</h1>
    <p>{{ $message }}</p>
    <div class="actions">
        <a id="back-link" class="btn" href="{{ $homeUrl }}">Kembali</a>
        <span class="hint">Tekan <kbd>Esc</kbd> / <kbd>Enter</kbd> / <kbd>Backspace</kbd> untuk kembali.</span>
    </div>
    <p class="count">Otomatis kembali dalam <span id="seconds">{{ $seconds }}</span> detik.</p>
</main>
<script>
    (function () {
        var target = @json($homeUrl);
        var seconds = {{ (int) $seconds }};
        var label = document.getElementById('seconds');
        function go() { window.location.href = target; }
        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' || event.key === 'Enter' || event.key === 'Backspace') {
                event.preventDefault();
                go();
            }
        });
        window.setInterval(function () {
            seconds -= 1;
            if (label) label.textContent = String(Math.max(0, seconds));
            if (seconds <= 0) go();
        }, 1000);
    })();
</script>
</body>
</html>
