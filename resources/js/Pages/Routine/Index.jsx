import { Head } from '@inertiajs/react';
import { useMemo } from 'react';
import { useChartColors } from '../../Components/Dashboard/colors';
import { isNightHour, useLiveData, useSettings } from '../../Components/Dashboard/hooks';
import HourOfDayChart from '../../Components/Dashboard/HourOfDayChart';
import RangeSelector from '../../Components/Dashboard/RangeSelector';
import { RANGES } from '../../Components/Dashboard/time';
import PageHeader from '../../Components/PageHeader';
import AppLayout from '../../Layouts/AppLayout';
import DeviationNotice from './components/DeviationNotice';
import RoutineSummary from './components/RoutineSummary';
import TodayVsTypicalChart from './components/TodayVsTypicalChart';

export default function Routine({ range, activations, comparison }) {
    const colors = useChartColors();
    const settings = useSettings();
    const loading = useLiveData();
    const rangeLabel = RANGES.find((r) => r.value === range).label.toLowerCase();

    const stats = useMemo(() => {
        const byHour = Array(24).fill(0);

        for (const a of activations) {
            byHour[new Date(a.t).getHours()] += a.count;
        }

        const night = (h) => isNightHour(h, settings);
        const dayHours = byHour.map((c, h) => ({ c, h })).filter(({ c, h }) => c > 0 && !night(h));

        return {
            byHour,
            total: byHour.reduce((s, c) => s + c, 0),
            night: byHour.reduce((s, c, h) => (night(h) ? s + c : s), 0),
            firstHour: dayHours[0]?.h ?? null,
            lastHour: dayHours.at(-1)?.h ?? null,
        };
    }, [activations, settings]);

    return (
        <>
            <Head title="Daily routine" />

            <PageHeader
                title="Daily routine"
                subtitle="The shape of a typical day. Changes over time can be an early sign that someone needs support."
                actions={<RangeSelector range={range} />}
            />

            <div className={`space-y-4 transition-opacity sm:space-y-6 ${loading ? 'opacity-60' : ''}`}>
                <DeviationNotice comparison={comparison} lowActivityPercent={settings.low_activity_percent} />

                <TodayVsTypicalChart comparison={comparison} colors={colors} timezone={settings.timezone} />

                <RoutineSummary {...stats} rangeLabel={rangeLabel} />

                <HourOfDayChart activations={activations} colors={colors} />
            </div>
        </>
    );
}

Routine.layout = (page) => <AppLayout>{page}</AppLayout>;
