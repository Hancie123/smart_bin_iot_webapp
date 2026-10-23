import { Head, router } from '@inertiajs/react';
import { useChartColors } from '../../Components/Dashboard/colors';
import { useLiveData, useSettings } from '../../Components/Dashboard/hooks';
import StatTile from '../../Components/Dashboard/StatTile';
import { formatHour } from '../../Components/Dashboard/time';
import PageHeader from '../../Components/PageHeader';
import SeverityIcon from '../../Components/ui/SeverityIcon';
import AppLayout from '../../Layouts/AppLayout';
import NightRestChart from './components/NightRestChart';
import NightTable from './components/NightTable';
import { formatDuration } from './components/format';

export default function Sleep({ nightCount, nights, hasBathroom }) {
    const colors = useChartColors();
    const settings = useSettings();
    const loading = useLiveData();

    const complete = nights.filter((n) => n.hasData && !n.inProgress);
    const avg = (key) => (complete.length ? complete.reduce((s, n) => s + (n[key] ?? 0), 0) / complete.length : null);
    const avgRest = complete.some((n) => n.restMinutes !== null) ? Math.round(avg('restMinutes')) : null;

    const selectNights = (value) => router.get('/sleep', { nights: value }, { preserveState: true, preserveScroll: true, replace: true });

    return (
        <>
            <Head title="Sleep & night" />

            <PageHeader
                title="Sleep & night"
                subtitle={`Rest estimated from motion between ${formatHour(settings.night_start)} and ${formatHour(settings.night_end)}.`}
                actions={
                    <div role="radiogroup" aria-label="Nights" className="grid grid-cols-3 rounded-lg border border-hairline bg-surface shadow-card p-1 text-sm sm:inline-grid">
                        {[7, 14, 30].map((n) => (
                            <button
                                key={n}
                                type="button"
                                role="radio"
                                aria-checked={nightCount === n}
                                onClick={() => selectNights(n)}
                                className={`rounded-md px-3 py-1.5 whitespace-nowrap transition-colors ${
                                    nightCount === n ? 'bg-accent font-semibold text-accent-ink shadow-sm' : 'text-ink-2 hover:bg-wash hover:text-ink'
                                }`}
                            >
                                {n} nights
                            </button>
                        ))}
                    </div>
                }
            />

            <div className={`space-y-4 transition-opacity sm:space-y-6 ${loading ? 'opacity-60' : ''}`}>
                <section aria-label="Averages" className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 xl:grid-cols-4">
                    <StatTile icon="bed" label="Average longest rest" value={formatDuration(avgRest)} detail="Longest quiet spell per night" />
                    <StatTile
                        icon="activity"
                        label="Average get-ups"
                        value={avg('getUps') === null ? '—' : avg('getUps').toFixed(1)}
                        detail="Activity after 45+ min of quiet"
                    />
                    <StatTile
                        icon="droplet"
                        label="Average bathroom visits"
                        value={!hasBathroom ? '—' : avg('bathroomVisits') === null ? '—' : avg('bathroomVisits').toFixed(1)}
                        detail={hasBathroom ? 'Per night' : 'Needs a room of type "bathroom"'}
                    />
                    <StatTile icon="moon" label="Nights with data" value={`${complete.length} / ${nightCount}`} detail="Completed nights only" />
                </section>

                <div className="flex items-start gap-3 rounded-xl border border-hairline bg-surface shadow-card p-4 text-sm text-ink-2 sm:p-5">
                    <SeverityIcon severity="info" className="mt-0.5 size-5 shrink-0" />
                    <p>
                        These are estimates from motion sensors, not a sleep measurement. A quiet spell means no motion was detected, which can also happen
                        when someone is awake but still. Rising get-ups or bathroom visits over several nights is worth a conversation.
                    </p>
                </div>

                <NightRestChart nights={nights} colors={colors} />

                <NightTable nights={nights} hasBathroom={hasBathroom} />
            </div>
        </>
    );
}

Sleep.layout = (page) => <AppLayout>{page}</AppLayout>;
