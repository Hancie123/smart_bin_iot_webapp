import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import ChartCard, { ChartTooltip, DataTable, Legend } from './ChartCard';
import { OTHER, seriesFor } from './colors';
import { bucketLabel, bucketStarts, floorToBucket, formatBucket, formatTick } from './time';

/**
 * Motion activations over time, stacked by location and bucketed in local time.
 */
export default function ActivityChart({ activations, since, until, range, slots, colors, detailsHref }) {
    const { data, series } = useMemo(() => {
        const series = orderedSeries(activations.map((a) => seriesFor(a.location, slots)), slots);
        const rows = new Map(
            bucketStarts(since, until, range).map((t) => [t, Object.fromEntries([['t', t], ...series.map((s) => [s, 0])])]),
        );

        for (const a of activations) {
            const row = rows.get(floorToBucket(a.t, range).getTime());
            if (row) {
                row[seriesFor(a.location, slots)] += a.count;
            }
        }

        return { data: [...rows.values()], series };
    }, [activations, since, until, range, slots]);

    const slotOf = (name) => (name === OTHER ? 'series-other' : slots[name]);

    return (
        <ChartCard
            detailsHref={detailsHref}
            title="Motion activity"
            subtitle={`Activations ${bucketLabel(range)}, by location`}
            empty={series.length === 0}
            emptyMessage="No motion recorded in this range"
            legend={<Legend items={series.map((s) => ({ name: s, slot: slotOf(s) }))} colors={colors} />}
            table={
                <DataTable
                    columns={[
                        { key: 't', label: 'Period', format: (t) => formatBucket(t, range) },
                        ...series.map((s) => ({ key: s, label: s, align: 'right' })),
                    ]}
                    rows={data.filter((row) => series.some((s) => row[s] > 0))}
                />
            }
        >
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -12 }}>
                    <CartesianGrid vertical={false} stroke={colors.gridline} />
                    <XAxis
                        dataKey="t"
                        tickFormatter={(t) => formatTick(t, range)}
                        tick={{ fill: colors['text-muted'], fontSize: 11 }}
                        axisLine={{ stroke: colors.baseline }}
                        tickLine={false}
                        minTickGap={24}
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
                        content={<ChartTooltip formatLabel={(t) => formatBucket(t, range)} formatValue={(v) => v} />}
                    />
                    {series.map((s, i) => (
                        <Bar
                            key={s}
                            dataKey={s}
                            name={s}
                            stackId="activity"
                            fill={colors[slotOf(s)]}
                            stroke={colors['surface-1']}
                            strokeWidth={1}
                            maxBarSize={24}
                            radius={i === series.length - 1 ? [4, 4, 0, 0] : 0}
                            isAnimationActive={false}
                        />
                    ))}
                </BarChart>
            </ResponsiveContainer>
        </ChartCard>
    );
}

/**
 * Unique series in slot order, with "Other" last.
 */
export function orderedSeries(names, slots) {
    const order = Object.keys(slots);

    return [...new Set(names)].sort((a, b) => {
        if (a === OTHER) return 1;
        if (b === OTHER) return -1;

        return order.indexOf(a) - order.indexOf(b);
    });
}
