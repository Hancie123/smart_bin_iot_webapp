import { Head, usePage } from '@inertiajs/react';
import ActivityChart from '../Components/Dashboard/ActivityChart';
import { useChartColors } from '../Components/Dashboard/colors';
import EnvironmentChart from '../Components/Dashboard/EnvironmentChart';
import { useLiveData, useLocationSlots } from '../Components/Dashboard/hooks';
import HourOfDayChart from '../Components/Dashboard/HourOfDayChart';
import RangeSelector from '../Components/Dashboard/RangeSelector';
import SensorsTile, { COLD_THRESHOLD } from '../Components/Dashboard/SensorsTile';
import StatTile from '../Components/Dashboard/StatTile';
import StatusBadge from '../Components/Dashboard/StatusBadge';
import { RANGES, formatDateTime, timeAgo } from '../Components/Dashboard/time';
import PageHeader from '../Components/PageHeader';
import AppLayout from '../Layouts/AppLayout';

export default function Dashboard({ range, since, generatedAt, activations, environment, lastMotion, latestEnvironment, sensors }) {
    const { auth } = usePage().props;
    const colors = useChartColors();
    const loading = useLiveData();
    const slots = useLocationSlots(sensors, activations, environment);
    const now = new Date(generatedAt).getTime();

    const totalActivations = activations.reduce((sum, a) => sum + a.count, 0);
    const query = `?range=${range}`;

    return (
        <>
            <Head title="Dashboard" />

            <PageHeader
                eyebrow={`${greeting()}, ${auth.user.name.split(' ')[0]}`}
                title="Home activity overview"
                subtitle={`Updated ${timeAgo(generatedAt)} · refreshes every 30 seconds`}
                actions={<RangeSelector range={range} />}
            />

            <div className={`space-y-4 transition-opacity sm:space-y-6 ${loading ? 'opacity-60' : ''}`}>
                <section aria-label="Summary" className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 xl:grid-cols-4">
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
                    <SensorsTile sensors={sensors} />
                </section>

                <ActivityChart
                    activations={activations}
                    since={since}
                    until={generatedAt}
                    range={range}
                    slots={slots}
                    colors={colors}
                    detailsHref={`/activity${query}`}
                />

                <div className="grid gap-4 sm:gap-6 xl:grid-cols-2">
                    <EnvironmentChart
                        metric="temperature"
                        readings={environment}
                        since={since}
                        until={generatedAt}
                        range={range}
                        slots={slots}
                        colors={colors}
                        detailsHref={`/environment${query}`}
                    />
                    <HourOfDayChart activations={activations} colors={colors} detailsHref={`/routine${query}`} />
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
