import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import ChartCard, { ChartTooltip, DataTable, Legend } from '../../../Components/Dashboard/ChartCard';
import { formatHour } from '../../../Components/Dashboard/time';

/**
 * Today's activations per hour (bars) against the typical day (line), on one shared axis.
 */
export default function TodayVsTypicalChart({ comparison, colors, timezone }) {
    const { hours, baselineDays, currentHour } = comparison;
    // Hours still to come today have no "today" value yet.
    const data = hours.map((h) => ({ ...h, today: h.hour <= currentHour ? h.today : null }));
    const empty = baselineDays === 0 && hours.every((h) => h.today === 0);

    return (
        <ChartCard
            title="Today vs a typical day"
            subtitle={
                baselineDays > 0
                    ? `Activations per hour today, against the average of the last ${baselineDays} day${baselineDays === 1 ? '' : 's'} with data (${timezone} time)`
                    : 'The typical-day line appears once there is at least one previous day of data'
            }
            empty={empty}
            emptyMessage="No motion recorded yet"
            legend={
                <Legend
                    mark="rect"
                    colors={{ today: colors['series-1'], typical: colors['text-secondary'] }}
                    items={[
                        { name: 'Today', slot: 'today' },
                        { name: 'Typical day', slot: 'typical' },
                    ]}
                />
            }
            table={
                <DataTable
                    columns={[
                        { key: 'hour', label: 'Hour', format: formatHour },
                        { key: 'today', label: 'Today', align: 'right', format: (v) => v ?? '—' },
                        { key: 'typical', label: 'Typical', align: 'right' },
                    ]}
                    rows={data}
                />
            }
        >
            <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -12 }}>
                    <CartesianGrid vertical={false} stroke={colors.gridline} />
                    <XAxis
                        dataKey="hour"
                        tickFormatter={formatHour}
                        tick={{ fill: colors['text-muted'], fontSize: 11 }}
                        axisLine={{ stroke: colors.baseline }}
                        tickLine={false}
                        interval={2}
                    />
                    <YAxis allowDecimals={false} tick={{ fill: colors['text-muted'], fontSize: 11 }} axisLine={false} tickLine={false} width={40} />
                    <Tooltip
                        cursor={{ fill: colors.gridline, opacity: 0.4 }}
                        content={<ChartTooltip formatLabel={(h) => `${formatHour(h)}–${formatHour((h + 1) % 24)}`} formatValue={(v) => v} />}
                    />
                    <Bar dataKey="today" name="Today" fill={colors['series-1']} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    {baselineDays > 0 && (
                        <Line
                            dataKey="typical"
                            name="Typical day"
                            type="monotone"
                            stroke={colors['text-secondary']}
                            strokeWidth={2}
                            dot={false}
                            activeDot={{ r: 4, stroke: colors['surface-1'], strokeWidth: 2 }}
                            isAnimationActive={false}
                        />
                    )}
                </ComposedChart>
            </ResponsiveContainer>
        </ChartCard>
    );
}
