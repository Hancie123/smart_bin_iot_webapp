import { useMemo } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { orderedSeries } from './ActivityChart';
import ChartCard, { ChartTooltip, DataTable, Legend } from './ChartCard';
import { OTHER, seriesFor } from './colors';
import { useSettings } from './hooks';
import { formatDateTime, formatTick } from './time';

const METRICS = {
    temperature: { title: 'Temperature', unit: '°C', hasThreshold: true },
    humidity: { title: 'Humidity', unit: '%', band: [40, 60] },
};

/**
 * One environment measure over time, one line per location. Temperature and humidity are
 * separate charts so each keeps a single y-axis.
 */
export default function EnvironmentChart({ metric, readings, since, until, range, slots, colors, detailsHref }) {
    const { title, unit, hasThreshold, band } = METRICS[metric];
    const settings = useSettings();
    const threshold = hasThreshold ? Number(settings.cold_threshold) : null;
    const thresholdLabel = `${threshold}°C`;

    const { data, series } = useMemo(() => {
        const series = orderedSeries(
            readings.filter((r) => r[metric] !== null).map((r) => seriesFor(r.location, slots)),
            slots,
        );
        const rows = new Map();

        for (const r of readings) {
            if (r[metric] === null) continue;

            const t = new Date(r.t).getTime();
            const name = seriesFor(r.location, slots);
            const row = rows.get(t) ?? { t };
            // Locations folded into "Other" share one line: average them.
            row[`${name}__values`] = [...(row[`${name}__values`] ?? []), r[metric]];
            row[name] = average(row[`${name}__values`]);
            rows.set(t, row);
        }

        return { data: [...rows.values()].sort((a, b) => a.t - b.t), series };
    }, [readings, metric, slots]);

    const slotOf = (name) => (name === OTHER ? 'series-other' : slots[name]);
    const format = (v) => `${Number(v).toFixed(1)}${unit}`;

    return (
        <ChartCard
            detailsHref={detailsHref}
            title={title}
            subtitle={`Average ${title.toLowerCase()} by location${threshold ? `, with the ${thresholdLabel} cold threshold` : ''}${band ? `, with the recommended ${band[0]}–${band[1]}${unit} band` : ''}`}
            empty={series.length === 0}
            emptyMessage={`No ${title.toLowerCase()} readings in this range`}
            legend={<Legend items={series.map((s) => ({ name: s, slot: slotOf(s) }))} colors={colors} mark="line" />}
            table={
                <DataTable
                    columns={[
                        { key: 't', label: 'Time', format: formatDateTime },
                        ...series.map((s) => ({
                            key: s,
                            label: s,
                            align: 'right',
                            format: (v) => (v === undefined ? '—' : format(v)),
                        })),
                    ]}
                    rows={[...data].reverse()}
                />
            }
        >
            <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                    <CartesianGrid vertical={false} stroke={colors.gridline} />
                    <XAxis
                        dataKey="t"
                        type="number"
                        scale="time"
                        domain={[new Date(since).getTime(), new Date(until).getTime()]}
                        tickFormatter={(t) => formatTick(t, range)}
                        tick={{ fill: colors['text-muted'], fontSize: 11 }}
                        axisLine={{ stroke: colors.baseline }}
                        tickLine={false}
                        minTickGap={32}
                    />
                    <YAxis
                        domain={['auto', 'auto']}
                        tickFormatter={(v) => `${Number(v.toFixed(1))}${unit}`}
                        tick={{ fill: colors['text-muted'], fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        width={52}
                    />
                    {band && (
                        <ReferenceArea
                            y1={band[0]}
                            y2={band[1]}
                            fill="var(--accent)"
                            fillOpacity={0.07}
                            stroke="none"
                            ifOverflow="hidden"
                            label={{ value: `Recommended ${band[0]}–${band[1]}${unit}`, position: 'insideTopRight', fill: colors['text-muted'], fontSize: 11 }}
                        />
                    )}
                    {threshold && <ReferenceArea y1={threshold - 100} y2={threshold} fill="var(--status-warning)" fillOpacity={0.08} stroke="none" ifOverflow="hidden" />}
                    {threshold && (
                        <ReferenceLine
                            y={threshold}
                            stroke={colors.baseline}
                            ifOverflow="extendDomain"
                            label={{
                                value: thresholdLabel,
                                position: 'insideBottomRight',
                                fill: colors['text-muted'],
                                fontSize: 11,
                            }}
                        />
                    )}
                    <Tooltip
                        cursor={{ stroke: colors.baseline, strokeWidth: 1 }}
                        content={<ChartTooltip formatLabel={formatDateTime} formatValue={format} />}
                    />
                    {series.map((s) => (
                        <Line
                            key={s}
                            dataKey={s}
                            name={s}
                            type="monotone"
                            stroke={colors[slotOf(s)]}
                            strokeWidth={2}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            dot={false}
                            activeDot={{ r: 4, stroke: colors['surface-1'], strokeWidth: 2 }}
                            isAnimationActive={false}
                        />
                    ))}
                </LineChart>
            </ResponsiveContainer>
        </ChartCard>
    );
}

function average(values) {
    return values.reduce((sum, v) => sum + v, 0) / values.length;
}
