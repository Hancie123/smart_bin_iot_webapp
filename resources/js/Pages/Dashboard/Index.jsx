import { Head, usePage } from '@inertiajs/react';
import ActivityChart from '../../Components/Dashboard/ActivityChart';
import { useChartColors } from '../../Components/Dashboard/colors';
import EnvironmentChart from '../../Components/Dashboard/EnvironmentChart';
import { useLiveData, useLocationSlots } from '../../Components/Dashboard/hooks';
import HourOfDayChart from '../../Components/Dashboard/HourOfDayChart';
import RangeSelector from '../../Components/Dashboard/RangeSelector';
import SensorsTile from '../../Components/Dashboard/SensorsTile';
import StatTile from '../../Components/Dashboard/StatTile';
import { RANGES, formatDateTime, timeAgo } from '../../Components/Dashboard/time';
import PageHeader from '../../Components/PageHeader';
import AppLayout from '../../Layouts/AppLayout';
import LivePresence from './components/LivePresence';
import OpenAlerts from './components/OpenAlerts';
import TemperatureTile from './components/TemperatureTile';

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
    const colors = useChartColors();
    const loading = useLiveData();
    const slots = useLocationSlots(sensors, activations, environment);
    const now = new Date(generatedAt).getTime();
    const rangeLabel = RANGES.find((r) => r.value === range).label.toLowerCase();

    const totalActivations = activations.reduce((sum, a) => sum + a.count, 0);
    const query = `?range=${range}`;

    return (
        <>
            <Head title="Dashboard" />

            <PageHeader
                eyebrow={`${greeting()}, ${auth.user.name.split(' ')[0]}`}
                title="Home activity overview"
                subtitle={`Updated ${timeAgo(generatedAt)}`}
                actions={<RangeSelector range={range} />}
            />

            <div className={`space-y-4 transition-opacity sm:space-y-6 ${loading ? 'opacity-60' : ''}`}>
                <section aria-label="Summary" className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 xl:grid-cols-4">
                    <StatTile
                        icon="activity"
                        label="Motion activations"
                        value={totalActivations.toLocaleString()}
                        delta={{ value: totalActivations, previous: previousTotal, label: rangeLabel.replace('last', 'previous') }}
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

                <div className="grid gap-4 sm:gap-6 xl:grid-cols-2">
                    <LivePresence rooms={rooms} />
                    <OpenAlerts alerts={openAlerts} />
                </div>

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
