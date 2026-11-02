import { Head, Link } from '@inertiajs/react';
import StatTile from '../../../Components/Dashboard/StatTile';
import StatusBadge from '../../../Components/Dashboard/StatusBadge';
import { formatDateTime } from '../../../Components/Dashboard/time';
import PageHeader from '../../../Components/PageHeader';
import Button from '../../../Components/ui/Button';
import Card, { EmptyState } from '../../../Components/ui/Card';
import AppLayout from '../../../Layouts/AppLayout';
import { useLive } from '../../../live/LiveProvider';
import { formatMinutes, km } from '../Index';
import ShiftMap from './components/ShiftMap';

/**
 * One shift: what was planned when it started against what was actually driven and done.
 */
export default function ShiftShow({ shift, track, visits, collections }) {
    const planned = shift.plannedRoute;
    const { trucks: liveTrucks } = useLive();
    // The truck's latest broadcast position, when it belongs to this running shift.
    const live = !shift.endedAt && liveTrucks[shift.truckId]?.shiftId === shift.id ? liveTrucks[shift.truckId] : null;
    const plannedStops = planned?.stops ?? [];
    const visitedIds = new Set(visits.map((v) => v.binId));
    const emptiedIds = new Set(collections.map((c) => c.bin?.id));
    const missed = plannedStops.filter((s) => !emptiedIds.has(s.id));
    const detour = shift.plannedMetres ? Math.round(((shift.distanceMetres - shift.plannedMetres) / shift.plannedMetres) * 100) : null;

    return (
        <>
            <Head title={`Shift · ${shift.driver ?? ''}`} />

            <PageHeader
                visible
                eyebrow={
                    <Button variant="ghost" size="sm" href="/shifts" icon="arrowLeft" className="mb-1 -ml-3">
                        All shifts
                    </Button>
                }
                title={`${shift.driver ?? 'Driver'} · ${shift.truck ?? 'Truck'}`}
                subtitle={`${formatDateTime(shift.startedAt)} → ${shift.endedAt ? formatDateTime(shift.endedAt) : 'still running'}`}
            />

            <div className="space-y-4 sm:space-y-6">
                <section aria-label="Summary" className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 xl:grid-cols-4">
                    <StatTile icon="clock" label="Time" value={formatMinutes(shift.minutes)} detail={shift.endedAt ? 'Shift ended' : 'Running now'} />
                    <StatTile
                        icon="route"
                        label="Driven"
                        value={km(shift.distanceMetres)}
                        detail={shift.plannedMetres === null ? 'No plan recorded' : `Planned ${km(shift.plannedMetres)}${detour !== null ? ` · ${detour > 0 ? '+' : ''}${detour}%` : ''}`}
                    />
                    <StatTile
                        icon="check"
                        label="Emptied"
                        value={`${shift.emptied} / ${plannedStops.length}`}
                        detail={missed.length ? `${missed.length} planned bin${missed.length === 1 ? '' : 's'} not emptied` : 'Every planned bin emptied'}
                    />
                    <StatTile
                        icon="map"
                        label="Stops at bins"
                        value={shift.visited}
                        status={shift.unverified > 0 && <StatusBadge status="warning">{shift.unverified} emptied without a stop</StatusBadge>}
                        detail="Truck seen stopped within 30 m"
                    />
                </section>

                <Card title="Planned vs driven" subtitle="Dashed: the round planned at the start of the shift. Solid: the GPS track driven. Ticks: bins the truck stopped at. Truck: where it is now.">
                    <ShiftMap planned={planned} track={track} visits={visits} truckLabel={shift.truck} driverName={shift.driver} live={live} running={!shift.endedAt} />
                </Card>

                <div className="grid gap-4 sm:gap-6 xl:grid-cols-2">
                    <Card title="Planned stops" subtitle={planned ? 'In planned order' : 'This shift was started before plans were recorded'}>
                        {plannedStops.length === 0 ? (
                            <EmptyState compact icon="route" title="No stops were planned">
                                No bin was due when this shift started.
                            </EmptyState>
                        ) : (
                            <ol className="-my-2 divide-y divide-hairline text-sm">
                                {plannedStops.map((stop) => (
                                    <li key={stop.id} className="flex items-center justify-between gap-3 py-2">
                                        <Link href={`/bins/${stop.id}`} className="text-ink hover:underline">
                                            {stop.stop}. {stop.name}
                                        </Link>
                                        <span className="flex gap-2">
                                            {visitedIds.has(stop.id) && <StatusBadge status="good">Stopped</StatusBadge>}
                                            {emptiedIds.has(stop.id) ? <StatusBadge status="good">Emptied</StatusBadge> : <StatusBadge status="warning">Not emptied</StatusBadge>}
                                        </span>
                                    </li>
                                ))}
                            </ol>
                        )}
                    </Card>

                    <Card title="Emptied this shift">
                        {collections.length === 0 ? (
                            <EmptyState compact icon="trash" title="Nothing emptied yet">
                                Bins the driver marks emptied appear here.
                            </EmptyState>
                        ) : (
                            <ul className="-my-2 divide-y divide-hairline text-sm">
                                {collections.map((collection) => (
                                    <li key={collection.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                                        <span>
                                            <Link href={`/bins/${collection.bin?.id}`} className="text-ink hover:underline">
                                                {collection.bin?.name}
                                            </Link>
                                            <span className="ml-2 text-xs text-muted">{formatDateTime(collection.collectedAt)}</span>
                                        </span>
                                        <span className="flex gap-2 text-xs">
                                            {collection.fillBefore !== null && <span className="text-ink-2 tabular-nums">{collection.fillBefore}% before</span>}
                                            {collection.verified === false ? (
                                                <StatusBadge status="warning">Truck not seen at the bin</StatusBadge>
                                            ) : collection.verified ? (
                                                <StatusBadge status="good">Verified by GPS</StatusBadge>
                                            ) : null}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Card>
                </div>
            </div>
        </>
    );
}

ShiftShow.layout = (page) => <AppLayout>{page}</AppLayout>;
