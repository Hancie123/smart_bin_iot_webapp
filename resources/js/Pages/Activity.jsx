import { Head } from '@inertiajs/react';
import { useMemo } from 'react';
import ActivityChart from '../Components/Dashboard/ActivityChart';
import { useChartColors } from '../Components/Dashboard/colors';
import { useLiveData, useLocationSlots } from '../Components/Dashboard/hooks';
import RangeSelector from '../Components/Dashboard/RangeSelector';
import StatTile from '../Components/Dashboard/StatTile';
import { RANGES, formatDateTime, timeAgo } from '../Components/Dashboard/time';
import PageHeader from '../Components/PageHeader';
import AppLayout from '../Layouts/AppLayout';

export default function Activity({ range, since, generatedAt, activations, lastMotionByLocation, sensors }) {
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
                    <StatTile icon="activity" label="Total activations" value={total.toLocaleString()} detail={rangeLabel} />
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

                <section className="rounded-lg border border-hairline bg-surface p-4 sm:p-5">
                    <header className="mb-4">
                        <h2 className="text-sm font-semibold text-ink">By location</h2>
                        <p className="mt-0.5 text-xs text-ink-2">Share of activations {rangeLabel}, and the most recent motion in each</p>
                    </header>

                    {locations.length === 0 ? (
                        <div className="flex h-24 items-center justify-center rounded-md bg-wash text-sm text-muted">No motion recorded yet</div>
                    ) : (
                        <ul className="space-y-4">
                            {locations.map((l) => {
                                const share = total ? (l.count / total) * 100 : 0;

                                return (
                                    <li key={l.location}>
                                        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 text-sm">
                                            <span className="flex min-w-0 items-center gap-2 font-medium text-ink">
                                                <span className="size-2.5 shrink-0 rounded-sm" style={{ background: colors[slots[l.location]] }} />
                                                <span className="truncate">{l.location}</span>
                                            </span>
                                            <span className="text-xs text-ink-2 tabular-nums">
                                                <span className="font-semibold text-ink">{l.count.toLocaleString()}</span> · {Math.round(share)}% · last{' '}
                                                {timeAgo(l.lastMotion, now)}
                                            </span>
                                        </div>
                                        <div className="mt-2 h-2 overflow-hidden rounded-full bg-wash">
                                            <div
                                                className="h-full rounded-full"
                                                style={{ width: `${share}%`, background: colors[slots[l.location]] }}
                                            />
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </section>
            </div>
        </>
    );
}

Activity.layout = (page) => <AppLayout>{page}</AppLayout>;
