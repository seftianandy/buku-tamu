import {
    Bar,
    BarChart,
    CartesianGrid,
    LabelList,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { ChartTooltip } from '@/components/dashboard/visit-chart';

export type TopVisitor = {
    id: number;
    name: string;
    origin: string;
    total: number;
};

const ROW_HEIGHT = 34;

export default function TopVisitorsChart({
    visitors,
}: {
    visitors: TopVisitor[];
}) {
    return (
        <div
            className="w-full"
            style={{ height: Math.max(visitors.length, 3) * ROW_HEIGHT + 24 }}
        >
            <ResponsiveContainer width="100%" height="100%">
                <BarChart
                    data={visitors}
                    layout="vertical"
                    margin={{ top: 0, right: 32, bottom: 0, left: 0 }}
                    barCategoryGap={8}
                >
                    <CartesianGrid
                        horizontal={false}
                        stroke="currentColor"
                        strokeOpacity={0.08}
                    />
                    <XAxis type="number" allowDecimals={false} hide />
                    <YAxis
                        type="category"
                        dataKey="name"
                        width={150}
                        tickLine={false}
                        axisLine={false}
                        tick={{ fontSize: 12, fill: 'currentColor' }}
                        tickFormatter={(name: string) =>
                            name.length > 20 ? `${name.slice(0, 19)}…` : name
                        }
                    />
                    <Tooltip
                        cursor={{ fill: 'currentColor', fillOpacity: 0.05 }}
                        content={<ChartTooltip unit="kunjungan" />}
                    />
                    <Bar dataKey="total" fill="#3e7f56" radius={[0, 6, 6, 0]}>
                        <LabelList
                            dataKey="total"
                            position="right"
                            className="fill-foreground font-mono text-xs"
                        />
                    </Bar>
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
}
