import { Head, Link, router } from '@inertiajs/react';
import { useState } from 'react';
import StatTile from '../../Components/Dashboard/StatTile';
import StatusBadge from '../../Components/Dashboard/StatusBadge';
import { useLiveData } from '../../Components/Dashboard/hooks';
import { formatDateTime, timeAgo } from '../../Components/Dashboard/time';
import Icon from '../../Components/Icon';
import PageHeader from '../../Components/PageHeader';
import Button from '../../Components/ui/Button';
import Card, { EmptyState } from '../../Components/ui/Card';
import Drawer from '../../Components/ui/Drawer';
import AppLayout from '../../Layouts/AppLayout';
import { useLive } from '../../live/LiveProvider';
import FleetMap, { isStale, silentMinutes, useNow } from './components/FleetMap';
import TruckFormModal from './components/TruckFormModal';

/**
 * The fleet: every collection truck, who drives it, and a live map of the trucks on shift.
 * Trucks are assigned to drivers on the Drivers page.
 */
export default function Trucks({ generatedAt, trucks, trails }) {
    const loading = useLiveData();
    const { trucks: live } = useLive();
    const [editing, setEditing] = useState(null);
    const [listOpen, setListOpen] = useState(false);
    const [query, setQuery] = useState('');
    const now = Math.max(new Date(generatedAt).getTime(), useNow());

    const current = trucks.map((truck) => ({ ...truck, ...(live[truck.id] && live[truck.id].positionAt > (truck.positionAt ?? '') ? live[truck.id] : {}) }));
    const onShift = current.filter((t) => t.onShift);

    // Match name, plate, driver and status, so "parked", "AB-12" or a driver's name all work.
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = current.filter((truck) => {
        const status = !truck.active ? 'out of service' : truck.onShift ? 'on shift' : 'parked';
        const text = [truck.name, truck.plate, truck.driverName ?? 'no driver', status].join(' ').toLowerCase();

        return terms.every((term) => text.includes(term));
    });
    const kilometres = onShift.reduce((sum, t) => sum + (t.shiftDistanceMetres ?? 0), 0) / 1000;

    const remove = (truck) => {
        if (window.confirm(`Delete ${truck.name}? Its shift history and GPS tracks are deleted too.`)) {
            router.delete(`/trucks/${truck.id}`, { preserveScroll: true });
        }
    };

    return (
        <>
            <Head title="Trucks" />

            <PageHeader
                title="Trucks"
                actions={
                    <div className="flex flex-wrap gap-2">
                        <Button variant="secondary" icon="list" onClick={() => setListOpen(true)}>
                            View trucks
                        </Button>
                        <Button icon="plus" onClick={() => setEditing({})}>
                            Add truck
                        </Button>
                    </div>
                }
            />

            <div className={`space-y-4 transition-opacity sm:space-y-6 ${loading ? 'opacity-60' : ''}`}>
                <section aria-label="Summary" className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 xl:grid-cols-4">
                    <StatTile icon="truck" label="Trucks" value={trucks.length} detail={`${trucks.filter((t) => t.active).length} in service`} />
                    <StatTile icon="route" label="On the road" value={onShift.length} detail={onShift.length ? onShift.map((t) => t.name).join(', ') : 'No shifts running'} />
                    <StatTile icon="activity" label="Driven this shift" value={`${kilometres.toFixed(1)} km`} detail="Across trucks on shift now" />
                    <StatTile
                        icon="users"
                        label="Without a driver"
                        value={trucks.filter((t) => t.active && !t.driverId).length}
                        detail={
                            <Link href="/drivers" className="font-medium text-accent-soft-ink hover:underline">
                                Assign on the Drivers page
                            </Link>
                        }
                    />
                </section>

                <Card title="Live fleet" subtitle="Trucks on shift move as their driver's phone reports, pointing the way they are heading. The line is the route driven this shift.">
                    <FleetMap trucks={trucks} trails={trails} fillScreen />
                </Card>

            </div>

            <Drawer
                open={listOpen}
                onClose={() => setListOpen(false)}
                title="All trucks"
                description={`${trucks.length} truck${trucks.length === 1 ? '' : 's'} · ${onShift.length} on the road`}
                actions={
                    <Button size="sm" icon="plus" onClick={() => setEditing({})}>
                        Add truck
                    </Button>
                }
            >
                <div className="border-b border-hairline px-5 py-3">
                    <label className="relative block">
                        <span className="sr-only">Search trucks</span>
                        <Icon name="search" className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted" />
                        <input
                            type="search"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search name, plate, driver or status"
                            className="h-9 w-full rounded-md border border-hairline bg-surface pr-3 pl-8.5 text-sm text-ink outline-none placeholder:text-muted focus:border-[var(--accent)]"
                        />
                    </label>
                </div>
                {shown.length === 0 ? (
                    trucks.length === 0 ? (
                        <EmptyState plain icon="truck" title="No trucks yet">
                            Add one, then assign it to a driver.
                        </EmptyState>
                    ) : (
                        <EmptyState plain variant="search" icon="truck" title="No matching trucks">
                            No trucks match “{query}”. Try a name, plate, driver or status.
                        </EmptyState>
                    )
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[720px] text-left text-[13px]">
                            <thead className="border-b border-table-head-border bg-table-head-bg text-xs font-semibold tracking-[0.04em] text-table-head-ink uppercase">
                                <tr>
                                    {['Truck', 'Driver', 'Status', 'Last position', 'Shifts'].map((label) => (
                                        <th key={label} scope="col" className="h-10 px-4 font-semibold whitespace-nowrap first:pl-4 sm:first:pl-5">
                                            {label}
                                        </th>
                                    ))}
                                    <th scope="col" className="h-10 w-24 px-4 sm:pr-5">
                                        <span className="sr-only">Actions</span>
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-table-row-border [&>tr:nth-child(even)]:bg-table-zebra">
                                {shown.map((truck) => (
                                    <tr key={truck.id} className="group h-10 transition-colors hover:bg-table-hover">
                                        <td className="py-2.5 pr-4 pl-4 sm:pl-5">
                                            <div className="flex items-center gap-3">
                                                <span className="grid size-9 shrink-0 place-items-center rounded-md bg-wash text-ink-2 ring-1 ring-hairline ring-inset">
                                                    <Icon name="truck" className="size-4" />
                                                </span>
                                                <span>
                                                    <span className="block font-medium text-ink">{truck.name}</span>
                                                    <span className="mt-0.5 block font-mono text-xs text-muted">{truck.plate}</span>
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-4 py-2 text-ink">{truck.driverName ?? <span className="text-muted">No driver</span>}</td>
                                        <td className="px-4 py-2">
                                            {!truck.active ? (
                                                <StatusBadge status="warning">Out of service</StatusBadge>
                                            ) : truck.onShift ? (
                                                <>
                                                    {isStale(truck, now) ? (
                                                        <StatusBadge status="warning">On shift · no signal {silentMinutes(truck, now) ?? 'yet'}{silentMinutes(truck, now) !== null ? ' min' : ''}</StatusBadge>
                                                    ) : (
                                                        <StatusBadge status="good">On shift</StatusBadge>
                                                    )}
                                                    <p className="mt-0.5 text-xs text-muted tabular-nums">
                                                        since {formatDateTime(truck.shiftStartedAt)} · {((truck.shiftDistanceMetres ?? 0) / 1000).toFixed(1)} km
                                                    </p>
                                                </>
                                            ) : (
                                                <StatusBadge status="neutral">Parked</StatusBadge>
                                            )}
                                        </td>
                                        <td className="px-4 py-2 whitespace-nowrap">
                                            {truck.positionAt ? (
                                                <>
                                                    <p className="text-ink">{timeAgo(truck.positionAt, now)}</p>
                                                    <p className="mt-0.5 text-xs text-muted tabular-nums">
                                                        {truck.onShift && truck.speedKmh !== null ? `${Math.round(truck.speedKmh)} km/h` : formatDateTime(truck.positionAt)}
                                                    </p>
                                                </>
                                            ) : (
                                                <span className="text-muted">Never</span>
                                            )}
                                        </td>
                                        <td className="px-4 py-2 text-ink-2 tabular-nums">{truck.shiftsCount}</td>
                                        <td className="px-4 py-2 sm:pr-5">
                                            <div className="flex justify-end gap-1 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">
                                                <button
                                                    type="button"
                                                    onClick={() => setEditing(truck)}
                                                    className="grid size-8 place-items-center rounded-md text-muted hover:bg-surface hover:text-ink"
                                                    aria-label={`Edit ${truck.name}`}
                                                >
                                                    <Icon name="edit" className="size-4" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => remove(truck)}
                                                    className="grid size-8 place-items-center rounded-md text-muted hover:bg-[var(--danger-soft)] hover:text-[var(--danger-ink)]"
                                                    aria-label={`Delete ${truck.name}`}
                                                >
                                                    <Icon name="trash" className="size-4" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Drawer>

            <TruckFormModal open={editing !== null} truck={editing?.id ? editing : null} onClose={() => setEditing(null)} />
        </>
    );
}

Trucks.layout = (page) => <AppLayout>{page}</AppLayout>;
