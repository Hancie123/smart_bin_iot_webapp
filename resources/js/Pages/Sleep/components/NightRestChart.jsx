import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import ChartCard, { ChartTooltip } from '../../../Components/Dashboard/ChartCard';
import { formatDuration } from './format';

const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const label = (date) => dayFormat.format(new Date(`${date}T12:00:00`));

/**
 * Longest rest per night, oldest to newest, in hours.
 */
export default function NightRestChart({ nights, colors }) {
    const data = [...nights].reverse().map((n) => ({
        date: n.date,
        hours: n.restMinutes === null ? null : Math.round((n.restMinutes / 60) * 10) / 10,
        minutes: n.restMinutes,
    }));

    return (
        <ChartCard
            title="Longest rest per night"
            subtitle="Hours of the longest quiet spell, labelled by the evening the night started"
            empty={data.every((d) => d.hours === null)}
            emptyMessage="No night-time data yet"
        >
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -12 }}>
                    <CartesianGrid vertical={false} stroke={colors.gridline} />
                    <XAxis
                        dataKey="date"
                        tickFormatter={label}
                        tick={{ fill: colors['text-muted'], fontSize: 11 }}
                        axisLine={{ stroke: colors.baseline }}
                        tickLine={false}
                        minTickGap={16}
                    />
                    <YAxis
                        tickFormatter={(v) => `${v}h`}
                        tick={{ fill: colors['text-muted'], fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        width={40}
                    />
                    <Tooltip
                        cursor={{ fill: colors.gridline, opacity: 0.4 }}
                        content={<ChartTooltip formatLabel={(d) => `Night of ${label(d)}`} formatValue={(h) => formatDuration(Math.round(h * 60))} />}
                    />
                    <Bar dataKey="hours" name="Longest rest" fill={colors['series-1']} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                </BarChart>
            </ResponsiveContainer>
        </ChartCard>
    );
}
