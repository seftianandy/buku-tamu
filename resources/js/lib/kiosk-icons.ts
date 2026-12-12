/**
 * Data SVG ikon Lucide yang dipakai halaman kiosk Vue.
 * Disalin dari lucide-react agar tampilan identik tanpa dependency ikon tambahan.
 */
type IconNode = [tag: string, attributes: Record<string, string>][];

export const kioskIcons = {
    'arrow-left': [
        ['path', { d: 'm12 19-7-7 7-7' }],
        ['path', { d: 'M19 12H5' }],
    ],
    'building-2': [
        ['path', { d: 'M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z' }],
        ['path', { d: 'M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2' }],
        ['path', { d: 'M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2' }],
        ['path', { d: 'M10 6h4' }],
        ['path', { d: 'M10 10h4' }],
        ['path', { d: 'M10 14h4' }],
        ['path', { d: 'M10 18h4' }],
    ],
    camera: [
        [
            'path',
            {
                d: 'M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z',
            },
        ],
        ['circle', { cx: '12', cy: '13', r: '3' }],
    ],
    check: [['path', { d: 'M20 6 9 17l-5-5' }]],
    'clock-3': [
        ['circle', { cx: '12', cy: '12', r: '10' }],
        ['polyline', { points: '12 6 12 12 16.5 12' }],
    ],
    'loader-circle': [['path', { d: 'M21 12a9 9 0 1 1-6.219-8.56' }]],
    orbit: [
        ['circle', { cx: '12', cy: '12', r: '3' }],
        ['circle', { cx: '19', cy: '5', r: '2' }],
        ['circle', { cx: '5', cy: '19', r: '2' }],
        ['path', { d: 'M10.4 21.9a10 10 0 0 0 9.941-15.416' }],
        ['path', { d: 'M13.5 2.1a10 10 0 0 0-9.841 15.416' }],
    ],
    printer: [
        [
            'path',
            {
                d: 'M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2',
            },
        ],
        ['path', { d: 'M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6' }],
        ['rect', { x: '6', y: '14', width: '12', height: '8', rx: '1' }],
    ],
    radio: [
        ['path', { d: 'M4.9 19.1C1 15.2 1 8.8 4.9 4.9' }],
        ['path', { d: 'M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5' }],
        ['circle', { cx: '12', cy: '12', r: '2' }],
        ['path', { d: 'M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5' }],
        ['path', { d: 'M19.1 4.9C23 8.8 23 15.1 19.1 19' }],
    ],
    'scan-face': [
        ['path', { d: 'M3 7V5a2 2 0 0 1 2-2h2' }],
        ['path', { d: 'M17 3h2a2 2 0 0 1 2 2v2' }],
        ['path', { d: 'M21 17v2a2 2 0 0 1-2 2h-2' }],
        ['path', { d: 'M7 21H5a2 2 0 0 1-2-2v-2' }],
        ['path', { d: 'M8 14s1.5 2 4 2 4-2 4-2' }],
        ['path', { d: 'M9 9h.01' }],
        ['path', { d: 'M15 9h.01' }],
    ],
    'shield-check': [
        [
            'path',
            {
                d: 'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z',
            },
        ],
        ['path', { d: 'm9 12 2 2 4-4' }],
    ],
    sparkles: [
        [
            'path',
            {
                d: 'M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z',
            },
        ],
        ['path', { d: 'M20 3v4' }],
        ['path', { d: 'M22 5h-4' }],
        ['path', { d: 'M4 17v2' }],
        ['path', { d: 'M5 18H3' }],
    ],
    'user-round': [
        ['circle', { cx: '12', cy: '8', r: '5' }],
        ['path', { d: 'M20 21a8 8 0 0 0-16 0' }],
    ],
    cpu: [
        ['rect', { width: '16', height: '16', x: '4', y: '4', rx: '2' }],
        ['rect', { width: '6', height: '6', x: '9', y: '9', rx: '1' }],
        ['path', { d: 'M15 2v2' }],
        ['path', { d: 'M15 20v2' }],
        ['path', { d: 'M2 15h2' }],
        ['path', { d: 'M2 9h2' }],
        ['path', { d: 'M20 15h2' }],
        ['path', { d: 'M20 9h2' }],
        ['path', { d: 'M9 2v2' }],
        ['path', { d: 'M9 20v2' }],
    ],
    'lock-keyhole': [
        ['circle', { cx: '12', cy: '16', r: '1' }],
        ['rect', { x: '3', y: '10', width: '18', height: '12', rx: '2' }],
        ['path', { d: 'M7 10V7a5 5 0 0 1 10 0v3' }],
    ],
    'log-in': [
        ['path', { d: 'M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4' }],
        ['polyline', { points: '10 17 15 12 10 7' }],
        ['line', { x1: '15', x2: '3', y1: '12', y2: '12' }],
    ],
    satellite: [
        ['path', { d: 'M13 7 9 3 5 7l4 4' }],
        ['path', { d: 'm17 11 4 4-4 4-4-4' }],
        ['path', { d: 'm8 12 4 4 6-6-4-4Z' }],
        ['path', { d: 'm16 8 3-3' }],
        ['path', { d: 'M9 21a6 6 0 0 0-6-6' }],
    ],
    'triangle-alert': [
        [
            'path',
            {
                d: 'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3',
            },
        ],
        ['path', { d: 'M12 9v4' }],
        ['path', { d: 'M12 17h.01' }],
    ],
    x: [
        ['path', { d: 'M18 6 6 18' }],
        ['path', { d: 'm6 6 12 12' }],
    ],
} satisfies Record<string, IconNode>;

export type KioskIconName = keyof typeof kioskIcons;
