import { Head, router, usePoll } from '@inertiajs/react';
import { useEffect, useMemo, useState } from 'react';
import ActivityChart from '../Components/Dashboard/ActivityChart';
import { assignSlots, useChartColors } from '../Components/Dashboard/colors';
import EnvironmentChart from '../Components/Dashboard/EnvironmentChart';
import HourOfDayChart from '../Components/Dashboard/HourOfDayChart';
import SensorTable from '../Components/Dashboard/SensorTable';
import StatTile from '../Components/Dashboard/StatTile';
import StatusBadge from '../Components/Dashboard/StatusBadge';
import { RANGES, formatDateTime, timeAgo } from '../Components/Dashboard/time';

const COLD_THRESHOLD = 18;

export default function Dashboard({ range, since, generatedAt, activations, environment, lastMotion, latestEnvironment, sensors }) {
    const colors = useChartColors();
    const [loading, setLoading] = useState(false);
    const now = new Date(generatedAt).getTime();

    // Refresh the data every 30 seconds; the frame stays in place while it reloads.
    usePoll(30_000);

    useEffect(() => {
        const offStart = router.on('start', (event) => event.detail.visit.method === 'get' && !event.detail.visit.async && setLoading(true));
        const offFinish = router.on('finish', () => setLoading(false));

        return () => {
            offStart();
            offFinish();
        };
    }, []);

    // Colour follows the location everywhere on the page, assigned from the full sensor list.
    const slots = useMemo(
        () =>
            assignSlots([
                ...sensors.map((s) => s.room ?? s.deviceId),
                ...activations.map((a) => a.location),
                ...environment.map((e) => e.location),
            ]),
        [sensors, activations, environment],
    );

    const totalActivations = activations.reduce((sum, a) => sum + a.count, 0);
    const onlineCount = sensors.filter((s) => s.online).length;

    const selectRange = (value) =>
        router.get('/', { range: value }, { preserveState: true, preserveScroll: true, replace: true });

    return (
        <>
            <Head title="Dashboard" />

            <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
                <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <h1 className="text-xl font-semibold text-ink">CareLink activity</h1>
                        <p className="mt-1 text-sm text-ink-2">
                            Updated {timeAgo(generatedAt)} · refreshes every 30 seconds
                        </p>
                    </div>

                    <div role="radiogroup" aria-label="Time range" className="flex rounded-lg border border-hairline bg-surface p-0.5 text-sm">
                        {RANGES.map((r) => (
                            <button
                                key={r.value}
                                type="button"
                                role="radio"
                                aria-checked={range === r.value}
                                onClick={() => selectRange(r.value)}
                                className={`rounded-md px-3 py-1.5 transition-colors ${
                                    range === r.value ? 'bg-wash font-semibold text-ink' : 'text-ink-2 hover:text-ink'
                                }`}
                            >
                                {r.label}
                            </button>
                        ))}
                    </div>
                </header>

                <div className={`space-y-4 transition-opacity ${loading ? 'opacity-60' : ''}`}>
                    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                        <StatTile
                            label="Motion activations"
                            value={totalActivations.toLocaleString()}
                            detail={RANGES.find((r) => r.value === range).label.toLowerCase()}
                        />
                        <StatTile
                            label="Last motion"
                            value={lastMotion ? timeAgo(lastMotion.t, now) : 'None yet'}
                            detail={lastMotion ? `${lastMotion.location} · ${formatDateTime(lastMotion.t)}` : null}
                        />
                        <TemperatureTile readings={latestEnvironment} now={now} />
                        <StatTile
                            label="Sensors online"
                            value={`${onlineCount} / ${sensors.length}`}
                            status={
                                sensors.length > 0 &&
                                (onlineCount === sensors.length ? (
                                    <StatusBadge status="good">All reporting</StatusBadge>
                                ) : (
                                    <StatusBadge status="critical">{sensors.length - onlineCount} offline</StatusBadge>
                                ))
                            }
                        />
                    </div>

                    <ActivityChart activations={activations} since={since} until={generatedAt} range={range} slots={slots} colors={colors} />

                    <div className="grid gap-4 lg:grid-cols-2">
                        <EnvironmentChart metric="temperature" readings={environment} since={since} until={generatedAt} range={range} slots={slots} colors={colors} />
                        <EnvironmentChart metric="humidity" readings={environment} since={since} until={generatedAt} range={range} slots={slots} colors={colors} />
                    </div>

                    <HourOfDayChart activations={activations} colors={colors} />

                    <SensorTable sensors={sensors} now={now} />
                </div>
            </div>
        </>
    );
}

function TemperatureTile({ readings, now }) {
    const temperatures = readings.filter((r) => r.temperature !== null);

    if (temperatures.length === 0) {
        return <StatTile label="Temperature now" value="—" detail="No readings yet" />;
    }

    const values = temperatures.map((r) => r.temperature);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const latest = temperatures.reduce((a, b) => (new Date(a.t) > new Date(b.t) ? a : b));
    const cold = temperatures.filter((r) => r.temperature < COLD_THRESHOLD);

    return (
        <StatTile
            label="Temperature now"
            value={min === max ? `${min.toFixed(1)}°C` : `${min.toFixed(1)}–${max.toFixed(1)}°C`}
            detail={temperatures.length === 1 ? `${latest.location} · ${timeAgo(latest.t, now)}` : `${temperatures.length} locations`}
            status={
                cold.length > 0 && (
                    <StatusBadge status="warning">
                        Below {COLD_THRESHOLD}°C{temperatures.length > 1 ? ` in ${cold.map((r) => r.location).join(', ')}` : ''}
                    </StatusBadge>
                )
            }
        />
    );
}
