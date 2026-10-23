import { Head } from '@inertiajs/react';
import { useChartColors } from '../Components/Dashboard/colors';
import EnvironmentChart from '../Components/Dashboard/EnvironmentChart';
import { useLiveData, useLocationSlots } from '../Components/Dashboard/hooks';
import RangeSelector from '../Components/Dashboard/RangeSelector';
import { COLD_THRESHOLD } from '../Components/Dashboard/SensorsTile';
import StatusBadge from '../Components/Dashboard/StatusBadge';
import { timeAgo } from '../Components/Dashboard/time';
import Icon from '../Components/Icon';
import PageHeader from '../Components/PageHeader';
import AppLayout from '../Layouts/AppLayout';

export default function Environment({ range, since, generatedAt, environment, latestEnvironment, sensors }) {
    const colors = useChartColors();
    const loading = useLiveData();
    const slots = useLocationSlots(sensors, environment);
    const now = new Date(generatedAt).getTime();

    return (
        <>
            <Head title="Environment" />

            <PageHeader
                title="Environment"
                subtitle={`Temperature and humidity in each room. Rooms below ${COLD_THRESHOLD}°C are flagged.`}
                actions={<RangeSelector range={range} />}
            />

            <div className={`space-y-4 transition-opacity sm:space-y-6 ${loading ? 'opacity-60' : ''}`}>
                <section aria-label="Current readings">
                    {latestEnvironment.length === 0 ? (
                        <div className="rounded-lg border border-hairline bg-surface p-6 text-center text-sm text-muted">
                            No temperature sensors have reported yet.
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                            {latestEnvironment.map((r) => (
                                <ReadingCard
                                    key={r.location}
                                    reading={r}
                                    now={now}
                                    color={colors[slots[r.location]]}
                                />
                            ))}
                        </div>
                    )}
                </section>

                <EnvironmentChart metric="temperature" readings={environment} since={since} until={generatedAt} range={range} slots={slots} colors={colors} />
                <EnvironmentChart metric="humidity" readings={environment} since={since} until={generatedAt} range={range} slots={slots} colors={colors} />
            </div>
        </>
    );
}

Environment.layout = (page) => <AppLayout>{page}</AppLayout>;

function ReadingCard({ reading, now, color }) {
    const cold = reading.temperature !== null && reading.temperature < COLD_THRESHOLD;

    return (
        <div className="rounded-lg border border-hairline bg-surface p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
                <p className="flex min-w-0 items-center gap-2 text-sm font-medium text-ink">
                    <span className="size-2.5 shrink-0 rounded-sm" style={{ background: color }} />
                    <span className="truncate">{reading.location}</span>
                </p>
                <span className="shrink-0 text-xs text-muted">{timeAgo(reading.t, now)}</span>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-3">
                <div>
                    <dt className="flex items-center gap-1.5 text-xs text-ink-2">
                        <Icon name="thermometer" className="size-3.5" />
                        Temperature
                    </dt>
                    <dd className="mt-1 text-2xl font-semibold tracking-tight text-ink">
                        {reading.temperature === null ? '—' : `${reading.temperature.toFixed(1)}°C`}
                    </dd>
                </div>
                <div>
                    <dt className="flex items-center gap-1.5 text-xs text-ink-2">
                        <DropIcon />
                        Humidity
                    </dt>
                    <dd className="mt-1 text-2xl font-semibold tracking-tight text-ink">
                        {reading.humidity === null ? '—' : `${Math.round(reading.humidity)}%`}
                    </dd>
                </div>
            </dl>

            <div className="mt-3 min-h-5">
                {cold ? (
                    <StatusBadge status="warning">Below {COLD_THRESHOLD}°C</StatusBadge>
                ) : (
                    reading.temperature !== null && <StatusBadge status="good">Comfortable</StatusBadge>
                )}
            </div>
        </div>
    );
}

function DropIcon() {
    return (
        <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 2.7s-6.5 7.3-6.5 11.8a6.5 6.5 0 0 0 13 0C18.5 10 12 2.7 12 2.7z" />
        </svg>
    );
}
