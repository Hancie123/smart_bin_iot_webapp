import { Head } from '@inertiajs/react';
import { useMemo } from 'react';
import { useChartColors } from '../Components/Dashboard/colors';
import { useLiveData } from '../Components/Dashboard/hooks';
import HourOfDayChart from '../Components/Dashboard/HourOfDayChart';
import RangeSelector from '../Components/Dashboard/RangeSelector';
import StatTile from '../Components/Dashboard/StatTile';
import { RANGES, formatHour } from '../Components/Dashboard/time';
import PageHeader from '../Components/PageHeader';
import AppLayout from '../Layouts/AppLayout';

// Night is 22:00–06:00 local time.
const isNight = (hour) => hour >= 22 || hour < 6;

export default function Routine({ range, activations }) {
    const colors = useChartColors();
    const loading = useLiveData();
    const rangeLabel = RANGES.find((r) => r.value === range).label.toLowerCase();

    const { byHour, total, night, firstHour, lastHour } = useMemo(() => {
        const byHour = Array(24).fill(0);

        for (const a of activations) {
            byHour[new Date(a.t).getHours()] += a.count;
        }

        const total = byHour.reduce((s, c) => s + c, 0);
        const night = byHour.reduce((s, c, h) => (isNight(h) ? s + c : s), 0);
        const dayHours = byHour.map((c, h) => ({ c, h })).filter(({ c, h }) => c > 0 && !isNight(h));

        return {
            byHour,
            total,
            night,
            firstHour: dayHours[0]?.h ?? null,
            lastHour: dayHours.at(-1)?.h ?? null,
        };
    }, [activations]);

    const peak = total ? byHour.indexOf(Math.max(...byHour)) : null;

    return (
        <>
            <Head title="Daily routine" />

            <PageHeader
                title="Daily routine"
                subtitle="The shape of a typical day. Changes over time can be an early sign that someone needs support."
                actions={<RangeSelector range={range} />}
            />

            <div className={`space-y-4 transition-opacity sm:space-y-6 ${loading ? 'opacity-60' : ''}`}>
                <section aria-label="Summary" className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 xl:grid-cols-4">
                    <StatTile
                        icon="activity"
                        label="Busiest hour"
                        value={peak === null ? '—' : `${formatHour(peak)}`}
                        detail={peak === null ? 'No motion in this range' : `${byHour[peak].toLocaleString()} activations`}
                    />
                    <StatTile
                        icon="clock"
                        label="Daytime activity"
                        value={firstHour === null ? '—' : `${formatHour(firstHour)}–${formatHour((lastHour + 1) % 24)}`}
                        detail="First to last active hour, 06:00–22:00"
                    />
                    <StatTile
                        icon="bell"
                        label="Night-time activity"
                        value={night.toLocaleString()}
                        detail={total ? `${Math.round((night / total) * 100)}% of activations, 22:00–06:00` : '22:00–06:00'}
                    />
                    <StatTile icon="overview" label="Total activations" value={total.toLocaleString()} detail={rangeLabel} />
                </section>

                <HourOfDayChart activations={activations} colors={colors} />
            </div>
        </>
    );
}

Routine.layout = (page) => <AppLayout>{page}</AppLayout>;
