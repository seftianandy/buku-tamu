<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <title>{{ $title }}</title>
    <style>
        @page { margin: 28px 28px 40px; }
        body { font-family: DejaVu Sans, sans-serif; font-size: 9px; color: #1f2937; }
        .header { border-bottom: 2px solid #255238; padding-bottom: 8px; margin-bottom: 10px; }
        .institution { font-size: 8px; letter-spacing: 2px; text-transform: uppercase; color: #2e6644; }
        h1 { font-size: 16px; margin: 2px 0 0; color: #0c1f15; }
        .meta { margin-top: 4px; color: #6b7280; }
        table { width: 100%; border-collapse: collapse; }
        thead { display: table-header-group; }
        th { background: #255238; color: #ffffff; text-align: left; font-weight: bold; padding: 5px 6px; font-size: 8px; text-transform: uppercase; letter-spacing: 0.5px; }
        td { padding: 4px 6px; border-bottom: 1px solid #e0ede3; vertical-align: top; }
        tr:nth-child(even) td { background: #f2f7f3; }
        .empty { text-align: center; padding: 24px; color: #6b7280; }
        .footer { position: fixed; bottom: -24px; left: 0; right: 0; font-size: 8px; color: #9ca3af; }
    </style>
</head>
<body>
    <div class="header">
        <div class="institution">{{ $institution }}</div>
        <h1>{{ $title }}</h1>
        <div class="meta">
            Dibuat {{ $generatedAt }}
            @foreach ($filters as $filter)
                &middot; {{ $filter }}
            @endforeach
        </div>
    </div>

    <table>
        <thead>
            <tr>
                @foreach ($headings as $heading)
                    <th>{{ $heading }}</th>
                @endforeach
            </tr>
        </thead>
        <tbody>
            @forelse ($rows as $row)
                <tr>
                    @foreach ($row as $value)
                        <td>{{ $value }}</td>
                    @endforeach
                </tr>
            @empty
                <tr>
                    <td class="empty" colspan="{{ count($headings) }}">Tidak ada data.</td>
                </tr>
            @endforelse
        </tbody>
    </table>

    <div class="footer">{{ $institution }} &middot; {{ $title }}</div>
</body>
</html>
