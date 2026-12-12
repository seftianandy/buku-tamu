import {
    Area,
    AreaChart,
    CartesianGrid,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';

export type ChartPoint = { label: string; total: number };

const STROKE = '#2e6644';

export default function VisitChart({ points }: { points: ChartPoint[] }) {
    return (
        <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                    data={points}
                    margin={{ top: 8, right: 8, bottom: 0, left: -16 }}
                >
                    <defs>
                        <linearGradient
                            id="visit-chart-fill"
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                        >
                            <stop
                                offset="0%"
                                stopColor={STROKE}
                                stopOpacity={0.35}
                            />
                            <stop
                                offset="100%"
                                stopColor={STROKE}
                                stopOpacity={0.02}
                            />
                        </linearGradient>
                    </defs>
                    <CartesianGrid
                        vertical={false}
                        stroke="currentColor"
                        strokeOpacity={0.08}
                    />
                    <XAxis
                        dataKey="label"
                        tickLine={false}
                        axisLine={false}
                        tickMargin={8}
                        minTickGap={12}
                        tick={{
                            fontSize: 11,
                            fill: 'currentColor',
                            opacity: 0.6,
                        }}
                    />
                    <YAxis
                        allowDecimals={false}
                        tickLine={false}
                        axisLine={false}
                        width={48}
                        tick={{
                            fontSize: 11,
                            fill: 'currentColor',
                            opacity: 0.6,
                        }}
                    />
                    <Tooltip
                        cursor={{ stroke: STROKE, strokeOpacity: 0.3 }}
                        content={<ChartTooltip />}
                    />
                    <Area
                        type="monotone"
                        dataKey="total"
                        stroke={STROKE}
                        strokeWidth={2}
                        fill="url(#visit-chart-fill)"
                        activeDot={{ r: 4 }}
                    />
                </AreaChart>
            </ResponsiveContainer>
        </div>
    );
}

export function ChartTooltip({
    active,
    payload,
    label,
    unit = 'kunjungan',
}: {
    active?: boolean;
    payload?: { value?: number | string }[];
    label?: string | number;
    unit?: string;
}) {
    if (!active || !payload?.length) {
        return null;
    }

    return (
        <div className="rounded-lg border border-sidebar-border/70 bg-popover px-3 py-2 text-xs shadow-md dark:border-sidebar-border">
            <p className="font-medium text-popover-foreground">{label}</p>
            <p className="mt-0.5 text-muted-foreground">
                <span className="font-mono font-semibold text-popover-foreground tabular-nums">
                    {payload[0]?.value ?? 0}
                </span>{' '}
                {unit}
            </p>
        </div>
    );
}
