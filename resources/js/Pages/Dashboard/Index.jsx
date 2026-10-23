import { Head, usePage } from '@inertiajs/react';
import { useMemo } from 'react';
import ActivityChart from '../../Components/Dashboard/ActivityChart';
import { useChartColors } from '../../Components/Dashboard/colors';
import EnvironmentChart from '../../Components/Dashboard/EnvironmentChart';
import { useLiveData, useLocationSlots, useSettings } from '../../Components/Dashboard/hooks';
import RangeSelector from '../../Components/Dashboard/RangeSelector';
import StatusBadge from '../../Components/Dashboard/StatusBadge';
import { RANGES, bucketStarts, floorToBucket, timeAgo } from '../../Components/Dashboard/time';
import PageHeader from '../../Components/PageHeader';
import AppLayout from '../../Layouts/AppLayout';
import LivePresence from './components/LivePresence';
import OpenAlerts from './components/OpenAlerts';
import RoomActivity from './components/RoomActivity';
import RoutineHeatmap from './components/RoutineHeatmap';
import StatusOverview from './components/StatusOverview';
import TemperatureHeatmap from './components/TemperatureHeatmap';
import TrendTile from './components/TrendTile';

const HUMIDITY_BAND = [40, 60];

export default function Dashboard({
    range,
    since,
    generatedAt,
    activations,
    previousTotal,
    environment,
    lastMotion,
    latestEnvironment,
    sensors,
    rooms,
    openAlerts,
}) {
    const { auth } = usePage().props;
    const settings = useSettings();
    const colors = useChartColors();
    const loading = useLiveData();
    const slots = useLocationSlots(sensors, activations, environment);
    const now = new Date(generatedAt).getTime();
    const rangeLabel = RANGES.find((r) => r.value === range).label.toLowerCase();
    const query = `?range=${range}`;

    const totalActivations = activations.reduce((sum, a) => sum + a.count, 0);

    const trends = useMemo(() => {
        const buckets = new Map(bucketStarts(since, generatedAt, range).map((t) => [t, 0]));
        for (const a of activations) {
            const t = floorToBucket(a.t, range).getTime();
            if (buckets.has(t)) buckets.set(t, buckets.get(t) + a.count);
        }

        return {
            activity: [...buckets.values()],
            temperature: averageOverTime(environment, 'temperature'),
            humidity: averageOverTime(environment, 'humidity'),
            quiet: quietOverTime(activations, since, generatedAt),
        };
    }, [activations, environment, since, generatedAt, range]);

    const temperatures = latestEnvironment.filter((r) => r.temperature !== null);
    const humidities = latestEnvironment.filter((r) => r.humidity !== null);
    const coldThreshold = Number(settings.cold_threshold);
    const cold = temperatures.filter((r) => r.temperature < coldThreshold);
    const humidityNow = humidities.length ? mean(humidities.map((r) => r.humidity)) : null;
    const quietHours = lastMotion ? (now - new Date(lastMotion.t).getTime()) / 3_600_000 : null;

    return (
        <>
            <Head title="Dashboard" />

            <PageHeader
                visible
                eyebrow={`${greeting()}, ${auth.user.name.split(' ')[0]}`}
                title="Care overview"
                subtitle={`${RANGES.find((r) => r.value === range).label} · updated ${timeAgo(generatedAt)}`}
                actions={<RangeSelector range={range} />}
            />

            <div className={`space-y-4 transition-opacity sm:space-y-5 ${loading ? 'opacity-60' : ''}`}>
                <StatusOverview alerts={openAlerts} lastMotion={lastMotion} sensors={sensors} rooms={rooms} now={now} />

                <section aria-label="Key measures" className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 sm:gap-5 xl:grid-cols-4">
                    <TrendTile
                        icon="activity"
                        label="Motion activations"
                        value={totalActivations.toLocaleString()}
                        trend={trends.activity}
                        delta={{ value: totalActivations, previous: previousTotal, label: rangeLabel.replace('last', 'previous') }}
                    />
                    <TrendTile
                        icon="clock"
                        label="Time since motion"
                        value={quietHours === null ? '—' : formatDuration(quietHours)}
                        trend={trends.quiet}
                        meter={
                            quietHours !== null && {
                                value: quietHours,
                                max: settings.inactivity_hours,
                                label: `Inactivity alert after ${settings.inactivity_hours} h`,
                            }
                        }
                    />
                    <TrendTile
                        icon="thermometer"
                        label="Temperature"
                        value={temperatures.length ? mean(temperatures.map((r) => r.temperature)).toFixed(1) : '—'}
                        unit={temperatures.length ? '°C' : null}
                        trend={trends.temperature}
                        status={
                            temperatures.length > 0 &&
                            cold.length > 0 && <StatusBadge status="warning">Below {coldThreshold}°C in {cold.map((r) => r.location).join(', ')}</StatusBadge>
                        }
                    />
                    <TrendTile
                        icon="droplet"
                        label="Humidity"
                        value={humidityNow === null ? '—' : Math.round(humidityNow)}
                        unit={humidityNow === null ? null : '%'}
                        trend={trends.humidity}
                        status={
                            humidityNow !== null &&
                            (humidityNow < HUMIDITY_BAND[0] || humidityNow > HUMIDITY_BAND[1]) && (
                                <StatusBadge status="warning">{humidityNow < HUMIDITY_BAND[0] ? 'Dry' : 'Humid'}, outside 40–60%</StatusBadge>
                            )
                        }
                    />
                </section>

                <div className="grid gap-4 sm:gap-5 xl:grid-cols-3">
                    <div className="xl:col-span-2">
                        <LivePresence rooms={rooms} />
                    </div>
                    <OpenAlerts alerts={openAlerts} />
                </div>

                <div className="grid gap-4 sm:gap-5 xl:grid-cols-3">
                    <div className="xl:col-span-2">
                        <ActivityChart
                            activations={activations}
                            since={since}
                            until={generatedAt}
                            range={range}
                            slots={slots}
                            colors={colors}
                            detailsHref={`/activity${query}`}
                        />
                    </div>
                    <RoomActivity activations={activations} slots={slots} colors={colors} detailsHref={`/activity${query}`} />
                </div>

                <div className="grid gap-4 sm:gap-5 2xl:grid-cols-2">
                    <RoutineHeatmap activations={activations} since={since} until={generatedAt} detailsHref={`/routine${query}`} />
                    <TemperatureHeatmap readings={environment} since={since} until={generatedAt} detailsHref={`/environment${query}`} />
                </div>

                <div className="grid gap-4 sm:gap-5 xl:grid-cols-2">
                    {['temperature', 'humidity'].map((metric) => (
                        <EnvironmentChart
                            key={metric}
                            metric={metric}
                            readings={environment}
                            since={since}
                            until={generatedAt}
                            range={range}
                            slots={slots}
                            colors={colors}
                            detailsHref={`/environment${query}`}
                        />
                    ))}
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

function mean(values) {
    return values.reduce((sum, v) => sum + v, 0) / values.length;
}

/**
 * One value per reading time, averaged across locations, for a sparkline.
 */
function averageOverTime(readings, metric) {
    const byTime = new Map();

    for (const r of readings) {
        if (r[metric] === null) continue;
        byTime.set(r.t, [...(byTime.get(r.t) ?? []), r[metric]]);
    }

    return [...byTime]
        .sort(([a], [b]) => new Date(a) - new Date(b))
        .map(([, values]) => mean(values));
}

/**
 * Hours since the last movement, sampled hourly across the range: rises through quiet spells and
 * drops to zero on motion, so long gaps stand out as peaks.
 */
function quietOverTime(activations, since, until) {
    const times = activations.map((a) => new Date(a.t).getTime()).sort((a, b) => a - b);
    const end = new Date(until).getTime();
    const samples = [];
    let next = 0;
    let last = null;

    for (let t = new Date(since).getTime(); t <= end + 3_599_999; t += 3_600_000) {
        const at = Math.min(t, end);
        while (next < times.length && times[next] <= at) last = times[next++];
        samples.push(last === null ? null : (at - last) / 3_600_000);
    }

    return samples;
}

function formatDuration(hours) {
    if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
    if (hours < 48) return `${hours < 10 ? hours.toFixed(1) : Math.round(hours)} h`;

    return `${Math.round(hours / 24)} days`;
}
