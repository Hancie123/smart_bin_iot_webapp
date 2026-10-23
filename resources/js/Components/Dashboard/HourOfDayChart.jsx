import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import ChartCard, { ChartTooltip, DataTable } from './ChartCard';
import { formatHour } from './time';

/**
 * Daily routine: all activations in the range, totalled by local hour of day.
 */
export default function HourOfDayChart({ activations, colors, detailsHref }) {
    const data = useMemo(() => {
        const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, count: 0 }));

        for (const a of activations) {
            hours[new Date(a.t).getHours()].count += a.count;
        }

        return hours;
    }, [activations]);

    return (
        <ChartCard
            detailsHref={detailsHref}
            title="Daily routine"
            subtitle="Total activations by hour of day, all locations"
            empty={activations.length === 0}
            emptyMessage="No motion recorded in this range"
            table={
                <DataTable
                    columns={[
                        { key: 'hour', label: 'Hour', format: formatHour },
                        { key: 'count', label: 'Activations', align: 'right' },
                    ]}
                    rows={data}
                />
            }
        >
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -12 }}>
                    <CartesianGrid vertical={false} stroke={colors.gridline} />
                    <XAxis
                        dataKey="hour"
                        tickFormatter={formatHour}
                        tick={{ fill: colors['text-muted'], fontSize: 11 }}
                        axisLine={{ stroke: colors.baseline }}
                        tickLine={false}
                        interval={2}
                    />
                    <YAxis
                        allowDecimals={false}
                        tick={{ fill: colors['text-muted'], fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        width={40}
                    />
                    <Tooltip
                        cursor={{ fill: colors.gridline, opacity: 0.4 }}
                        content={
                            <ChartTooltip
                                formatLabel={(hour) => `${formatHour(hour)}–${formatHour((hour + 1) % 24)}`}
                                formatValue={(v) => v}
                            />
                        }
                    />
                    <Bar
                        dataKey="count"
                        name="Activations"
                        fill={colors['series-1']}
                        maxBarSize={24}
                        radius={[4, 4, 0, 0]}
                        isAnimationActive={false}
                    />
                </BarChart>
            </ResponsiveContainer>
        </ChartCard>
    );
}
