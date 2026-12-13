import { Head, router } from '@inertiajs/react';
import StatusBadge from '../../Components/Dashboard/StatusBadge';
import { formatDateTime } from '../../Components/Dashboard/time';
import Icon from '../../Components/Icon';
import PageHeader from '../../Components/PageHeader';
import Button from '../../Components/ui/Button';
import { EmptyState } from '../../Components/ui/Card';
import { Select } from '../../Components/ui/Form';
import Pagination from '../../Components/ui/Pagination';
import AppLayout from '../../Layouts/AppLayout';
import ShiftDrawer from './components/ShiftDrawer';

const COLUMNS = ['Started', 'Driver', 'Truck', 'Time', 'Driven vs planned', 'Bins'];

/**
 * Every shift, newest first. Open one in the side panel to compare the planned round with the
 * route driven.
 */
export default function Shifts({ shifts, filters, drivers, trucks, selected = null }) {
    // The side panel follows ?shift=<id>, keeping the current filters and page.
    const view = (id) => {
        const query = Object.fromEntries(new URLSearchParams(window.location.search));
        delete query.shift;
        router.get('/shifts', id ? { ...query, shift: id } : query, { only: ['selected'], preserveState: true, preserveScroll: true, replace: true });
    };
    const filter = (changes) =>
        router.get(
            '/shifts',
            Object.fromEntries(Object.entries({ ...filters, ...changes, page: undefined }).filter(([, value]) => value)),
            { preserveState: true, preserveScroll: true, replace: true },
        );
    const filtered = Boolean(filters.driver || filters.truck);

    return (
        <>
            <Head title="Shifts" />

            <PageHeader
                title="Shifts"
                actions={
                    <>
                        {filtered && (
                            <Button variant="ghost" icon="close" onClick={() => filter({ driver: undefined, truck: undefined })}>
                                Clear
                            </Button>
                        )}
                        <Select compact aria-label="Filter by driver" value={filters.driver ?? ''} onChange={(e) => filter({ driver: e.target.value })} className="w-full sm:w-48">
                            <option value="">All drivers</option>
                            {drivers.map((driver) => (
                                <option key={driver.id} value={driver.id}>
                                    {driver.name}
                                </option>
                            ))}
                        </Select>
                        <Select compact aria-label="Filter by truck" value={filters.truck ?? ''} onChange={(e) => filter({ truck: e.target.value })} className="w-full sm:w-48">
                            <option value="">All trucks</option>
                            {trucks.map((truck) => (
                                <option key={truck.id} value={truck.id}>
                                    {truck.name}
                                </option>
                            ))}
                        </Select>
                    </>
                }
            />

            <div className="space-y-4">
                {shifts.data.length === 0 ? (
                    filtered ? (
                        <EmptyState variant="search" icon="route" title="No matching shifts">
                            No shifts for this driver and truck. Try another filter, or clear them.
                        </EmptyState>
                    ) : (
                        <EmptyState icon="route" title="No shifts yet">
                            Shifts appear when a driver taps “Start truck” in the driver app.
                        </EmptyState>
                    )
                ) : (
                    <section className="overflow-hidden border-t border-table-head-border bg-surface">
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[820px] text-left text-[13px]">
                                <thead className="border-b border-table-head-border bg-table-head-bg text-xs font-semibold tracking-[0.04em] text-table-head-ink uppercase">
                                    <tr>
                                        {COLUMNS.map((label) => (
                                            <th key={label} scope="col" className="h-10 px-4 font-semibold whitespace-nowrap first:pl-4 sm:first:pl-5">
                                                {label}
                                            </th>
                                        ))}
                                        <th scope="col" className="h-10 px-4 text-right font-semibold whitespace-nowrap sm:pr-5">
                                            Actions
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-table-row-border [&>tr:nth-child(even)]:bg-table-zebra">
                                    {shifts.data.map((shift) => (
                                        <tr key={shift.id} onClick={() => view(shift.id)} className={`h-10 cursor-pointer transition-colors hover:bg-table-hover ${selected?.shift.id === shift.id ? 'bg-wash' : ''}`}>
                                            <td className="py-2.5 pr-4 pl-4 whitespace-nowrap sm:pl-5">
                                                <span className="font-medium text-ink">{formatDateTime(shift.startedAt)}</span>
                                                {!shift.endedAt && (
                                                    <span className="ml-2">
                                                        <StatusBadge status="good">Running</StatusBadge>
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-4 py-2 text-ink">{shift.driver ?? '—'}</td>
                                            <td className="px-4 py-2 text-ink-2">{shift.truck ?? '—'}</td>
                                            <td className="px-4 py-2 tabular-nums">{formatMinutes(shift.minutes)}</td>
                                            <td className="px-4 py-2 tabular-nums">
                                                {km(shift.distanceMetres)}
                                                <span className="text-muted"> / {shift.plannedMetres === null ? '—' : km(shift.plannedMetres)}</span>
                                            </td>
                                            <td className="px-4 py-2">
                                                <span className="tabular-nums">
                                                    {shift.emptied} of {shift.plannedStops} emptied
                                                </span>
                                                {shift.unverified > 0 && (
                                                    <span className="ml-2">
                                                        <StatusBadge status="warning">{shift.unverified} not at bin</StatusBadge>
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-4 py-2 text-right sm:pr-5">
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        view(shift.id);
                                                    }}
                                                    className="inline-grid size-8 place-items-center rounded-md text-muted hover:bg-surface hover:text-ink"
                                                    aria-label={`View ${shift.driver ?? 'shift'}'s shift`}
                                                    title="View shift"
                                                >
                                                    <Icon name="eye" className="size-4" />
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <Pagination paginator={shifts} />
                    </section>
                )}
            </div>

            <ShiftDrawer selected={selected} onClose={() => view(null)} />
        </>
    );
}

Shifts.layout = (page) => <AppLayout>{page}</AppLayout>;

export function km(metres) {
    return `${(metres / 1000).toFixed(1)} km`;
}

export function formatMinutes(minutes) {
    return minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`;
}
