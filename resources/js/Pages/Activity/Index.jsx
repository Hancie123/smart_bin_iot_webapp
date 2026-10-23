import { Head } from '@inertiajs/react';
import { useMemo } from 'react';
import ActivityChart from '../../Components/Dashboard/ActivityChart';
import { useChartColors } from '../../Components/Dashboard/colors';
import { useLiveData, useLocationSlots } from '../../Components/Dashboard/hooks';
import RangeSelector from '../../Components/Dashboard/RangeSelector';
import StatTile from '../../Components/Dashboard/StatTile';
import { RANGES, formatDateTime, timeAgo } from '../../Components/Dashboard/time';
import PageHeader from '../../Components/PageHeader';
import AppLayout from '../../Layouts/AppLayout';
import LocationBreakdown from './components/LocationBreakdown';
import TransitionList from './components/TransitionList';

export default function Activity({ range, since, generatedAt, activations, previousTotal, lastMotionByLocation, transitions, sensors }) {
    const colors = useChartColors();
    const loading = useLiveData();
    const slots = useLocationSlots(sensors, activations);
    const now = new Date(generatedAt).getTime();
    const rangeLabel = RANGES.find((r) => r.value === range).label.toLowerCase();

    const locations = useMemo(() => {
        const totals = new Map();

        for (const a of activations) {
            totals.set(a.location, (totals.get(a.location) ?? 0) + a.count);
        }
        for (const l of lastMotionByLocation) {
            if (!totals.has(l.location)) totals.set(l.location, 0);
        }

        const lastSeen = Object.fromEntries(lastMotionByLocation.map((l) => [l.location, l.t]));

        return [...totals.entries()]
            .map(([location, count]) => ({ location, count, lastMotion: lastSeen[location] ?? null }))
            .sort((a, b) => b.count - a.count || a.location.localeCompare(b.location));
    }, [activations, lastMotionByLocation]);

    const total = locations.reduce((sum, l) => sum + l.count, 0);
    const busiest = locations.find((l) => l.count > 0);
    const latest = lastMotionByLocation[0];

    return (
        <>
            <Head title="Motion activity" />

            <PageHeader
                title="Motion activity"
                subtitle="When and where movement is detected around the home"
                actions={<RangeSelector range={range} />}
            />

            <div className={`space-y-4 transition-opacity sm:space-y-6 ${loading ? 'opacity-60' : ''}`}>
                <section aria-label="Summary" className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 xl:grid-cols-3">
                    <StatTile
                        icon="activity"
                        label="Total activations"
                        value={total.toLocaleString()}
                        delta={{ value: total, previous: previousTotal, label: rangeLabel.replace('last', 'previous') }}
                    />
                    <StatTile
                        icon="overview"
                        label="Most active location"
                        value={busiest?.location ?? '—'}
                        detail={busiest ? `${busiest.count.toLocaleString()} activations · ${Math.round((busiest.count / total) * 100)}% of all` : 'No motion in this range'}
                    />
                    <StatTile
                        icon="clock"
                        label="Last motion"
                        value={latest ? timeAgo(latest.t, now) : 'None yet'}
                        detail={latest ? `${latest.location} · ${formatDateTime(latest.t)}` : null}
                    />
                </section>

                <ActivityChart activations={activations} since={since} until={generatedAt} range={range} slots={slots} colors={colors} />

                <div className="grid gap-4 sm:gap-6 xl:grid-cols-2">
                    <LocationBreakdown locations={locations} total={total} rangeLabel={rangeLabel} colors={colors} slots={slots} now={now} />
                    <TransitionList transitions={transitions} colors={colors} slots={slots} />
                </div>
            </div>
        </>
    );
}

Activity.layout = (page) => <AppLayout>{page}</AppLayout>;
