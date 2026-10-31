import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import ChartCard, { ChartTooltip, DataTable } from '../../../../Components/Dashboard/ChartCard';
import { useSettings } from '../../../../Components/Dashboard/hooks';
import { formatDateTime, formatTick } from '../../../../Components/Dashboard/time';

const METRICS = {
    fill: {
        title: 'Fill level',
        unit: '%',
        slot: 'series-1',
        domain: [0, 100],
        thresholds: (s) => [
            { value: Number(s.bin_nearly_full_percent), label: 'Nearly full' },
            { value: Number(s.bin_full_percent), label: 'Full' },
        ],
        format: (v) => `${Math.round(v)}%`,
    },
    gas: {
        title: 'Gas (odour)',
        unit: ' ppm',
        slot: 'series-2',
        domain: [0, 'auto'],
        thresholds: (s) => [
            { value: Number(s.odour_moderate_ppm), label: 'Moderate' },
            { value: Number(s.odour_strong_ppm), label: 'Strong' },
        ],
        format: (v) => `${Math.round(v)} ppm`,
    },
    temperature: {
        title: 'Temperature',
        unit: '°C',
        slot: 'series-4',
        domain: ['auto', 'auto'],
        thresholds: (s) => [{ value: Number(s.odour_hot_temperature), label: 'Hot' }],
        format: (v) => `${Number(v).toFixed(1)}°C`,
    },
};

/**
 * One bin measure over time, with the thresholds that decide its status drawn as lines.
 */
export default function BinHistoryChart({ metric, history, since, until, range, colors }) {
    const { title, slot, domain, thresholds, format } = METRICS[metric];
    const settings = useSettings();
    const data = history.filter((r) => r[metric] !== null).map((r) => ({ t: new Date(r.t).getTime(), value: r[metric] }));
    const lines = thresholds(settings);

    return (
        <ChartCard
            title={title}
            subtitle={`Average per interval, with the ${lines.map((l) => l.label.toLowerCase()).join(' and ')} threshold${lines.length > 1 ? 's' : ''}`}
            empty={data.length === 0}
            emptyMessage={`No ${title.toLowerCase()} readings in this range`}
            table={
                <DataTable
                    columns={[
                        { key: 't', label: 'Time', format: formatDateTime },
                        { key: 'value', label: title, align: 'right', format },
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
                    <YAxis domain={domain} tickFormatter={format} tick={{ fill: colors['text-muted'], fontSize: 11 }} axisLine={false} tickLine={false} width={60} />
                    {lines.map((line) => (
                        <ReferenceLine
                            key={line.label}
                            y={line.value}
                            stroke={colors.baseline}
                            strokeDasharray="4 4"
                            ifOverflow="extendDomain"
                            label={{ value: line.label, position: 'insideTopRight', fill: colors['text-muted'], fontSize: 11 }}
                        />
                    ))}
                    <Tooltip cursor={{ stroke: colors.baseline, strokeWidth: 1 }} content={<ChartTooltip formatLabel={formatDateTime} formatValue={format} />} />
                    <Line
                        dataKey="value"
                        name={title}
                        type="monotone"
                        stroke={colors[slot]}
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        dot={false}
                        activeDot={{ r: 4, stroke: colors['surface-1'], strokeWidth: 2 }}
                        isAnimationActive={false}
                    />
                </LineChart>
            </ResponsiveContainer>
        </ChartCard>
    );
}
