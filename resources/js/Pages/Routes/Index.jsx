import { Head, Link, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import RouteMap from '../../Components/Bins/RouteMap';
import StopList, { MapsLinks, roundSummary } from '../../Components/Bins/StopList';
import { WASTE_TYPES } from '../../Components/Bins/status';
import StatTile from '../../Components/Dashboard/StatTile';
import { useLiveData } from '../../Components/Dashboard/hooks';
import PageHeader from '../../Components/PageHeader';
import Button from '../../Components/ui/Button';
import Card, { EmptyState } from '../../Components/ui/Card';
import { Select } from '../../Components/ui/Form';
import AppLayout from '../../Layouts/AppLayout';

export default function Routes({ filters, depot, zones, wasteTypes, forecastHours, start, returnToStart, stops, unlocated, deferred = 0, totalMetres, returnMetres, mapsLinks, road = null }) {
    const { auth } = usePage().props;
    const loading = useLiveData();
    const [locating, setLocating] = useState(false);
    const [threshold, setThreshold] = useState(filters.threshold);
    const summary = roundSummary(totalMetres, stops.length, road);

    const apply = (changes) =>
        router.get(
            '/routes',
            Object.fromEntries(
                Object.entries({ ...filters, ...changes })
                    .filter(([, value]) => value !== null && value !== '' && value !== undefined)
                    .map(([key, value]) => [key, typeof value === 'boolean' ? (value ? 1 : 0) : value]),
            ),
            { preserveState: true, preserveScroll: true, replace: true },
        );

    const useMyLocation = () => {
        setLocating(true);
        navigator.geolocation.getCurrentPosition(
            ({ coords }) => {
                setLocating(false);
                apply({ lat: coords.latitude.toFixed(6), lng: coords.longitude.toFixed(6) });
            },
            () => {
                setLocating(false);
                alert('Your location is not available. Check that this site may use it.');
            },
            { enableHighAccuracy: true, timeout: 10000 },
        );
    };

    const zoneName = zones.find((z) => z.id === filters.zone)?.name;
    const title = ['Collection round', zoneName, filters.type && WASTE_TYPES[filters.type].label].filter(Boolean).join(' · ');

    return (
        <>
            <Head title="Routes" />

            <PageHeader
                title="Collection routes"
                actions={
                    <Button variant="secondary" icon="printer" onClick={() => window.print()} disabled={stops.length === 0}>
                        Print list
                    </Button>
                }
            />

            <div className={`space-y-4 transition-opacity sm:space-y-6 ${loading ? 'opacity-60' : ''}`}>
                <h2 className="hidden text-lg font-semibold text-ink print:block">
                    {title} — {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
                </h2>

                <section aria-label="Route options" className="grid gap-3 rounded-md border border-hairline bg-surface p-4 sm:grid-cols-2 lg:grid-cols-5 print:hidden">
                    <label className="text-xs font-medium text-ink-2">
                        Fill at least
                        <span className="relative mt-1 block">
                            <input
                                type="number"
                                min="0"
                                max="100"
                                value={threshold}
                                onChange={(e) => setThreshold(e.target.value)}
                                onBlur={() => Number(threshold) !== filters.threshold && apply({ threshold })}
                                onKeyDown={(e) => e.key === 'Enter' && apply({ threshold })}
                                className="h-10 w-full rounded-md border border-hairline bg-surface px-3 pr-8 text-sm text-ink tabular-nums outline-none focus:border-[var(--accent)]"
                            />
                            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted">%</span>
                        </span>
                    </label>
                    <label className="text-xs font-medium text-ink-2">
                        Zone
                        <Select className="mt-1" value={filters.zone ?? ''} onChange={(e) => apply({ zone: e.target.value || null })}>
                            <option value="">All zones</option>
                            {zones.map((zone) => (
                                <option key={zone.id} value={zone.id}>
                                    {zone.name}
                                </option>
                            ))}
                        </Select>
                    </label>
                    <label className="text-xs font-medium text-ink-2">
                        Waste type
                        <Select className="mt-1" value={filters.type ?? ''} onChange={(e) => apply({ type: e.target.value || null })}>
                            <option value="">All types</option>
                            {wasteTypes.map((type) => (
                                <option key={type} value={type}>
                                    {WASTE_TYPES[type].label}
                                </option>
                            ))}
                        </Select>
                    </label>
                    <div className="space-y-2 text-sm text-ink lg:col-span-2">
                        <label className="flex items-center gap-2">
                            <input type="checkbox" checked={filters.soon} onChange={(e) => apply({ soon: e.target.checked })} className="accent-[var(--accent)]" />
                            Also bins forecast full within {forecastHours} h
                        </label>
                        <label className="flex items-center gap-2">
                            <input type="checkbox" checked={filters.return} onChange={(e) => apply({ return: e.target.checked })} className="accent-[var(--accent)]" />
                            Return to the start
                        </label>
                        <div className="flex flex-wrap gap-2 pt-1">
                            {filters.lat !== null ? (
                                <Button size="sm" variant="secondary" icon="home" onClick={() => apply({ lat: null, lng: null })} disabled={!depot}>
                                    {depot ? `Start from ${depot.label}` : 'No depot set'}
                                </Button>
                            ) : (
                                'geolocation' in navigator && (
                                    <Button size="sm" variant="secondary" icon="map" loading={locating} onClick={useMyLocation}>
                                        Start from my location
                                    </Button>
                                )
                            )}
                        </div>
                    </div>
                </section>

                {!start && (
                    <p className="rounded-md border border-hairline bg-wash px-4 py-3 text-sm text-ink-2 print:hidden">
                        No depot is set, so the route starts at whichever bin gives the shortest path.{' '}
                        {auth.can.manage && (
                            <Link href="/settings#routes" className="font-medium text-accent-soft-ink hover:underline">
                                Set the depot in Settings
                            </Link>
                        )}
                    </p>
                )}

                <section aria-label="Round summary" className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-3">
                    <StatTile icon="trash" label="Bins to collect" value={stops.length} detail={
                            [deferred > 0 && `${deferred} more for the next round`, unlocated.length > 0 && `${unlocated.length} more without GPS`].filter(Boolean).join(' · ') ||
                            `${filters.threshold}% full or more`
                        }
                    />
                    <StatTile icon="route" label="Distance" value={summary.distance} detail={road ? 'By road' : 'Straight-line, between stops'} />
                    <StatTile icon="clock" label="Estimated time" value={summary.time} detail="Driving plus 3 min a stop" />
                </section>

                <div className="grid gap-4 sm:gap-6 xl:grid-cols-5">
                    <Card title="Map" subtitle="Stops numbered in driving order" className="xl:col-span-3 print:break-inside-avoid">
                        <RouteMap start={start} stops={stops} returnToStart={returnToStart} road={road} className="h-80 sm:h-[28rem]" />
                    </Card>

                    <Card title="Stops" subtitle={stops.length ? 'Open in Google Maps for turn-by-turn directions' : null} actions={<MapsLinks links={mapsLinks} />} className="xl:col-span-2">
                        {stops.length === 0 ? (
                            <EmptyState variant="done" icon="route" title="No stops needed">
                                No bins with a GPS position are {filters.threshold}% full or more.
                            </EmptyState>
                        ) : (
                            <StopList start={start} stops={stops} returnToStart={returnToStart} returnMetres={returnMetres} canMark={auth.can.respond} />
                        )}
                    </Card>
                </div>

                {unlocated.length > 0 && (
                    <Card title="Also due, no GPS position" subtitle="These bins are full enough but cannot be placed on the route.">
                        <ul className="divide-y divide-hairline text-sm">
                            {unlocated.map((bin) => (
                                <li key={bin.id} className="flex items-center justify-between gap-3 py-2">
                                    <Link href={`/bins/${bin.id}`} className="font-medium text-ink hover:underline">
                                        {bin.name}
                                    </Link>
                                    <span className="text-xs text-muted">{[bin.address, `${bin.fillPercent}% full`].filter(Boolean).join(' · ')}</span>
                                </li>
                            ))}
                        </ul>
                    </Card>
                )}
            </div>
        </>
    );
}

Routes.layout = (page) => <AppLayout>{page}</AppLayout>;
