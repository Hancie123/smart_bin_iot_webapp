import { Head, Link, router } from '@inertiajs/react';
import { useState } from 'react';
import StatTile from '../../Components/Dashboard/StatTile';
import StatusBadge from '../../Components/Dashboard/StatusBadge';
import { useLiveData } from '../../Components/Dashboard/hooks';
import { formatDateTime, timeAgo } from '../../Components/Dashboard/time';
import Icon from '../../Components/Icon';
import PageHeader from '../../Components/PageHeader';
import Button from '../../Components/ui/Button';
import Card from '../../Components/ui/Card';
import AppLayout from '../../Layouts/AppLayout';
import { useLive } from '../../live/LiveProvider';
import { isStale, silentMinutes, useNow } from '../Trucks/components/FleetMap';
import DriverFormModal from './components/DriverFormModal';

/**
 * Driver management: accounts for the driver app, the truck and zone each driver works, and
 * who is on the road right now.
 */
export default function Drivers({ generatedAt, drivers, trucks, zones }) {
    const loading = useLiveData();
    const { trucks: live } = useLive();
    const [editingDriver, setEditingDriver] = useState(null);
    const now = Math.max(new Date(generatedAt).getTime(), useNow());

    const onShift = drivers.filter((d) => d.shift);
    const collectedToday = drivers.reduce((sum, d) => sum + d.collectedToday, 0);
    const kilometres = onShift.reduce((sum, d) => sum + d.shift.distanceMetres, 0) / 1000;

    const confirm = (message, action) => window.confirm(message) && action();
    const post = (url) => router.post(url, {}, { preserveScroll: true });

    return (
        <>
            <Head title="Drivers" />

            <PageHeader
                title="Drivers"
                actions={
                    <Button icon="plus" onClick={() => setEditingDriver({})}>
                        Add driver
                    </Button>
                }
            />

            <div className={`space-y-4 transition-opacity sm:space-y-6 ${loading ? 'opacity-60' : ''}`}>
                <section aria-label="Summary" className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 xl:grid-cols-4">
                    <StatTile icon="users" label="Drivers" value={drivers.length} detail={`${drivers.filter((d) => d.devices > 0).length} signed in to the app`} />
                    <StatTile icon="route" label="On the road" value={onShift.length} detail={onShift.length ? onShift.map((d) => d.name).join(', ') : 'No shifts running'} />
                    <StatTile
                        icon="truck"
                        label="Without a truck"
                        value={drivers.filter((d) => !d.truckId).length}
                        detail={`${trucks.filter((t) => t.active && !t.driverId).length} free truck${trucks.filter((t) => t.active && !t.driverId).length === 1 ? '' : 's'} to assign`}
                    />
                    <StatTile icon="check" label="Emptied today" value={collectedToday} detail={`${kilometres.toFixed(1)} km driven on current shifts`} />
                </section>

                <Card title="Drivers" padded={false}>
                    {drivers.length === 0 ? (
                        <p className="px-4 pb-5 text-sm text-muted sm:px-5">No drivers yet. Add one, then give them their email and password for the driver app.</p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[860px] text-left text-sm">
                                <thead className="bg-table-head text-[11px] font-semibold tracking-wide text-white uppercase">
                                    <tr>
                                        {['Driver', 'Truck', 'Zone', 'Status', 'Today', 'App'].map((label) => (
                                            <th key={label} scope="col" className="h-10 px-4 font-semibold whitespace-nowrap first:pl-4 sm:first:pl-5">
                                                {label}
                                            </th>
                                        ))}
                                        <th scope="col" className="h-10 w-28 px-4 sm:pr-5">
                                            <span className="sr-only">Actions</span>
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-hairline">
                                    {drivers.map((driver) => {
                                        const position = driver.truckId ? live[driver.truckId] ?? trucks.find((t) => t.id === driver.truckId) : null;

                                        return (
                                            <tr key={driver.id} className="group h-16 transition-colors hover:bg-wash">
                                                <td className="py-2.5 pr-4 pl-4 sm:pl-5">
                                                    <p className="font-medium text-ink">{driver.name}</p>
                                                    <p className="mt-0.5 text-xs text-muted">{[driver.email, driver.phone].filter(Boolean).join(' · ')}</p>
                                                </td>
                                                <td className="px-4 py-2.5 text-ink">{driver.truckName ?? <span className="text-muted">No truck</span>}</td>
                                                <td className="px-4 py-2.5 text-ink-2">{driver.zoneName ?? 'Every zone'}</td>
                                                <td className="px-4 py-2.5">
                                                    {driver.shift ? (
                                                        <>
                                                            {position && isStale({ ...position, onShift: true }, now) ? (
                                                                <StatusBadge status="warning">On shift · no signal {silentMinutes(position, now) ?? 'yet'}{silentMinutes(position, now) !== null ? ' min' : ''}</StatusBadge>
                                                            ) : (
                                                                <StatusBadge status="good">On shift since {formatDateTime(driver.shift.startedAt)}</StatusBadge>
                                                            )}
                                                            <Link href={`/shifts/${driver.shift.id}`} className="ml-2 text-xs font-medium text-accent-soft-ink hover:underline">
                                                                View shift
                                                            </Link>
                                                            <p className="mt-0.5 text-xs text-muted tabular-nums">
                                                                {(driver.shift.distanceMetres / 1000).toFixed(1)} km
                                                                {position?.positionAt && ` · seen ${timeAgo(position.positionAt, Math.max(now, Date.now()))}`}
                                                                {position?.speedKmh != null && ` · ${Math.round(position.speedKmh)} km/h`}
                                                            </p>
                                                        </>
                                                    ) : (
                                                        <StatusBadge status="neutral">Off shift</StatusBadge>
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5 text-ink tabular-nums">{driver.collectedToday} emptied</td>
                                                <td className="px-4 py-2.5 text-ink-2">{driver.devices ? `${driver.devices} device${driver.devices === 1 ? '' : 's'}` : 'Not signed in'}</td>
                                                <td className="px-4 py-2.5 sm:pr-5">
                                                    <div className="flex justify-end gap-1 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">
                                                        {driver.shift && (
                                                            <IconButton
                                                                icon="close"
                                                                label={`End ${driver.name}'s shift`}
                                                                onClick={() => confirm(`End ${driver.name}'s shift? Their app stops tracking.`, () => post(`/drivers/${driver.id}/end-shift`))}
                                                            />
                                                        )}
                                                        {driver.devices > 0 && (
                                                            <IconButton
                                                                icon="logout"
                                                                label={`Sign ${driver.name} out of the app`}
                                                                onClick={() => confirm(`Sign ${driver.name} out of the driver app on every device?`, () => post(`/drivers/${driver.id}/sign-out`))}
                                                            />
                                                        )}
                                                        <IconButton icon="edit" label={`Edit ${driver.name}`} onClick={() => setEditingDriver(driver)} />
                                                        <IconButton
                                                            icon="trash"
                                                            danger
                                                            label={`Delete ${driver.name}`}
                                                            onClick={() => confirm(`Delete ${driver.name}'s account? Their collection history is kept.`, () => router.delete(`/drivers/${driver.id}`, { preserveScroll: true }))}
                                                        />
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </Card>
            </div>

            <DriverFormModal open={editingDriver !== null} driver={editingDriver?.id ? editingDriver : null} zones={zones} trucks={trucks} onClose={() => setEditingDriver(null)} />
        </>
    );
}

Drivers.layout = (page) => <AppLayout>{page}</AppLayout>;

function IconButton({ icon, label, onClick, danger = false }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={`grid size-8 place-items-center rounded-md text-muted ${danger ? 'hover:bg-[var(--danger-soft)] hover:text-[var(--danger-ink)]' : 'hover:bg-surface hover:text-ink'}`}
            aria-label={label}
            title={label}
        >
            <Icon name={icon} className="size-4" />
        </button>
    );
}
