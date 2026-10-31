import { Head, Link, router } from '@inertiajs/react';
import RouteMap from '../../Components/Bins/RouteMap';
import StopList, { MapsLinks, roundSummary } from '../../Components/Bins/StopList';
import { WASTE_TYPES } from '../../Components/Bins/status';
import StatTile from '../../Components/Dashboard/StatTile';
import { formatDateTime } from '../../Components/Dashboard/time';
import PageHeader from '../../Components/PageHeader';
import Button from '../../Components/ui/Button';
import Card, { EmptyState } from '../../Components/ui/Card';
import AppLayout from '../../Layouts/AppLayout';

/**
 * A driver's screen: today's bins in driving order, each with a button to mark it emptied.
 */
export default function Today({ zone, type, wasteTypes, threshold, emptied, start, returnToStart, stops, unlocated, deferred = 0, totalMetres, returnMetres, mapsLinks, road = null }) {
    const summary = roundSummary(totalMetres, stops.length, road);
    const remaining = stops.length + unlocated.length + deferred;

    return (
        <>
            <Head title="Today" />

            <PageHeader
                visible
                eyebrow={zone ? zone.name : 'All zones'}
                title={remaining ? `${remaining} bin${remaining === 1 ? '' : 's'} to empty today` : 'Nothing left to empty today'}
                subtitle={`Bins ${threshold}% full or more, or forecast to be full before the end of the day.`}
                actions={
                    <div className="flex flex-wrap gap-2 print:hidden">
                        <Button variant="secondary" icon="printer" onClick={() => window.print()} disabled={stops.length === 0}>
                            Print
                        </Button>
                        <MapsLinks links={mapsLinks} />
                    </div>
                }
            />

            <div className="space-y-4 sm:space-y-6">
                <div role="tablist" aria-label="Waste type" className="flex flex-wrap gap-1 print:hidden">
                    {[null, ...wasteTypes].map((value) => (
                        <button
                            key={value ?? 'all'}
                            type="button"
                            role="tab"
                            aria-selected={type === value}
                            onClick={() => router.get('/today', value ? { type: value } : {}, { preserveScroll: true, replace: true })}
                            className={`h-8 rounded-md px-3 text-xs transition-colors ${type === value ? 'bg-accent font-semibold text-accent-ink' : 'border border-hairline bg-surface text-ink-2 hover:bg-wash'}`}
                        >
                            {value ? WASTE_TYPES[value].label : 'All waste'}
                        </button>
                    ))}
                </div>

                <section aria-label="Today" className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-3">
                    <StatTile icon="trash" label="To empty" value={remaining} detail={
                            [deferred > 0 && `${deferred} for a second round`, unlocated.length > 0 && `${unlocated.length} without GPS`].filter(Boolean).join(' · ') || 'All on the route'
                        }
                    />
                    <StatTile icon="check" label="Emptied today" value={emptied.length} detail={emptied.length ? `Last at ${formatDateTime(emptied[0].collectedAt)}` : 'None yet'} />
                    <StatTile icon="route" label="Round" value={summary.distance} detail={`About ${summary.time}`} />
                </section>

                <Card title="Your round" subtitle="In driving order. Tap Emptied after each bin.">
                    {stops.length === 0 && unlocated.length === 0 ? (
                        <EmptyState variant="done" icon="truck" title="All done">
                            Nothing else needs emptying today.
                        </EmptyState>
                    ) : (
                        <>
                            <StopList start={start} stops={stops} returnToStart={returnToStart} returnMetres={returnMetres} canMark />
                            {unlocated.length > 0 && (
                                <>
                                    <p className="mt-4 mb-1 text-xs font-medium text-muted">No GPS position</p>
                                    <StopList stops={unlocated.map((bin, i) => ({ ...bin, stop: stops.length + i + 1, legMetres: 0 }))} canMark />
                                </>
                            )}
                        </>
                    )}
                </Card>

                {stops.length > 0 && (
                    <Card title="Map" className="print:hidden">
                        <RouteMap start={start} stops={stops} returnToStart={returnToStart} road={road} className="h-72 sm:h-96" />
                    </Card>
                )}

                {emptied.length > 0 && (
                    <Card title="Emptied today">
                        <ul className="divide-y divide-hairline text-sm">
                            {emptied.map((collection) => (
                                <li key={collection.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                                    <Link href={`/bins/${collection.bin.id}`} className="font-medium text-ink hover:underline">
                                        {collection.bin.name}
                                    </Link>
                                    <span className="text-xs text-muted">
                                        {formatDateTime(collection.collectedAt)} · {collection.driver ?? 'Detected by the sensor'}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </Card>
                )}
            </div>
        </>
    );
}

Today.layout = (page) => <AppLayout>{page}</AppLayout>;
