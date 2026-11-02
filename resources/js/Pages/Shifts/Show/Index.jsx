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
const FUEL_LEVELS = { empty: 'Empty', quarter: '¼ tank', half: '½ tank', three_quarters: '¾ tank', full: 'Full' };

export default function ShiftShow({ shift, track, visits, collections, vehicle, breaks }) {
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

                <div className="grid gap-4 sm:gap-6 xl:grid-cols-3">
                    <Card title="Vehicle check" subtitle="Done by the driver before the shift started">
                        {vehicle.checklist.length === 0 ? (
                            <p className="text-sm text-muted">No vehicle check recorded for this shift.</p>
                        ) : (
                            <ul className="-my-2 divide-y divide-hairline text-sm">
                                {vehicle.checklist.map((entry) => (
                                    <li key={entry.item} className="py-2">
                                        <div className="flex items-center justify-between gap-3">
                                            <span className="text-ink">{entry.label}</span>
                                            {entry.ok ? <StatusBadge status="good">OK</StatusBadge> : <StatusBadge status="critical">Problem</StatusBadge>}
                                        </div>
                                        {entry.note && <p className="mt-0.5 text-xs text-ink-2">{entry.note}</p>}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Card>

                    <Card title="Fuel and odometer" subtitle={shift.endedAt ? 'Logged when the shift ended' : 'Logged when the shift ends'}>
                        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                            <Figure label="Odometer" value={vehicle.odometerKm === null ? '—' : `${vehicle.odometerKm.toLocaleString()} km`} />
                            <Figure
                                label="Driven by odometer"
                                value={vehicle.odometerKm !== null && vehicle.odometerStartKm !== null ? `${(vehicle.odometerKm - vehicle.odometerStartKm).toFixed(1)} km` : '—'}
                            />
                            <Figure label="Fuel gauge" value={FUEL_LEVELS[vehicle.fuelLevel] ?? '—'} />
                            <Figure label="Fuel added" value={vehicle.fuelLitres ? `${vehicle.fuelLitres} L` : 'None'} />
                        </dl>
                        {vehicle.endNote && <p className="mt-4 border-l-2 border-hairline pl-3 text-sm whitespace-pre-wrap text-ink">{vehicle.endNote}</p>}
                    </Card>

                    <Card title="Breaks" subtitle="Location sharing is paused during a break">
                        {breaks.length === 0 ? (
                            <p className="text-sm text-muted">No breaks taken.</p>
                        ) : (
                            <ul className="-my-2 divide-y divide-hairline text-sm">
                                {breaks.map((pause) => (
                                    <li key={pause.startedAt} className="flex items-center justify-between gap-3 py-2">
                                        <span className="text-ink">
                                            {formatDateTime(pause.startedAt)}
                                            {pause.endedAt ? '' : ' → now'}
                                        </span>
                                        <span className="text-ink-2 tabular-nums">{formatMinutes(pause.minutes)}</span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Card>
                </div>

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

function Figure({ label, value }) {
    return (
        <div>
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="mt-0.5 font-semibold text-ink tabular-nums">{value}</dd>
        </div>
    );
}

ShiftShow.layout = (page) => <AppLayout>{page}</AppLayout>;
