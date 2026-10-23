import { Head, router, usePage, usePoll } from '@inertiajs/react';
import { useEffect, useMemo, useState } from 'react';
import AppLayout from '../Layouts/AppLayout';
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
    const { auth } = usePage().props;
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

            <div className="mx-auto max-w-7xl">
                <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                        <p className="text-sm font-medium text-accent">{greeting()}, {auth.user.name.split(' ')[0]}</p>
                        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">Home activity overview</h1>
                        <p className="mt-1 text-sm text-ink-2">
                            Updated {timeAgo(generatedAt)} · refreshes every 30 seconds
                        </p>
                    </div>

                    <div
                        role="radiogroup"
                        aria-label="Time range"
                        className="grid grid-cols-3 rounded-xl border border-hairline bg-surface p-1 text-sm sm:inline-grid"
                    >
                        {RANGES.map((r) => (
                            <button
                                key={r.value}
                                type="button"
                                role="radio"
                                aria-checked={range === r.value}
                                onClick={() => selectRange(r.value)}
                                className={`rounded-lg px-3 py-1.5 whitespace-nowrap transition-colors ${
                                    range === r.value ? 'bg-accent font-semibold text-accent-ink shadow-sm' : 'text-ink-2 hover:bg-wash hover:text-ink'
                                }`}
                            >
                                <span className="sm:hidden">{r.short}</span>
                                <span className="hidden sm:inline">{r.label}</span>
                            </button>
                        ))}
                    </div>
                </header>

                <div className={`space-y-4 transition-opacity sm:space-y-6 ${loading ? 'opacity-60' : ''}`}>
                    <section id="overview" aria-label="Overview" className="grid scroll-mt-24 grid-cols-1 gap-4 min-[420px]:grid-cols-2 xl:grid-cols-4">
                        <StatTile
                            icon="activity"
                            label="Motion activations"
                            value={totalActivations.toLocaleString()}
                            detail={RANGES.find((r) => r.value === range).label.toLowerCase()}
                        />
                        <StatTile
                            icon="clock"
                            label="Last motion"
                            value={lastMotion ? timeAgo(lastMotion.t, now) : 'None yet'}
                            detail={lastMotion ? `${lastMotion.location} · ${formatDateTime(lastMotion.t)}` : null}
                        />
                        <TemperatureTile readings={latestEnvironment} now={now} />
                        <StatTile
                            icon="sensor"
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
                    </section>

                    <div id="activity" className="scroll-mt-24">
                        <ActivityChart activations={activations} since={since} until={generatedAt} range={range} slots={slots} colors={colors} />
                    </div>

                    <div id="environment" className="grid scroll-mt-24 gap-4 sm:gap-6 xl:grid-cols-2">
                        <EnvironmentChart metric="temperature" readings={environment} since={since} until={generatedAt} range={range} slots={slots} colors={colors} />
                        <EnvironmentChart metric="humidity" readings={environment} since={since} until={generatedAt} range={range} slots={slots} colors={colors} />
                    </div>

                    <div id="routine" className="scroll-mt-24">
                        <HourOfDayChart activations={activations} colors={colors} />
                    </div>

                    <div id="sensors" className="scroll-mt-24">
                        <SensorTable sensors={sensors} now={now} />
                    </div>
                </div>
            </div>
        </>
    );
}

Dashboard.layout = (page) => <AppLayout>{page}</AppLayout>;

function greeting() {
    const hour = new Date().getHours();

    return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

function TemperatureTile({ readings, now }) {
    const temperatures = readings.filter((r) => r.temperature !== null);

    if (temperatures.length === 0) {
        return <StatTile icon="thermometer" label="Temperature now" value="—" detail="No readings yet" />;
    }

    const values = temperatures.map((r) => r.temperature);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const latest = temperatures.reduce((a, b) => (new Date(a.t) > new Date(b.t) ? a : b));
    const cold = temperatures.filter((r) => r.temperature < COLD_THRESHOLD);

    return (
        <StatTile
            icon="thermometer"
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
