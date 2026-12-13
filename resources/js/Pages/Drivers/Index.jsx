import { Head, router } from '@inertiajs/react';
import { useState } from 'react';
import StatTile from '../../Components/Dashboard/StatTile';
import { useLiveData } from '../../Components/Dashboard/hooks';
import Icon from '../../Components/Icon';
import PageHeader from '../../Components/PageHeader';
import Button from '../../Components/ui/Button';
import ConfirmModal from '../../Components/ui/ConfirmModal';
import AppLayout from '../../Layouts/AppLayout';
import { useLive } from '../../live/LiveProvider';
import { useNow } from '../Trucks/components/FleetMap';
import DriverDrawer from './components/DriverDrawer';
import DriverFormModal from './components/DriverFormModal';
import ResetPasswordModal from './components/ResetPasswordModal';
import ShiftStatus from './components/ShiftStatus';
import { EmptyState } from '../../Components/ui/Card';

/**
 * Driver management: accounts for the driver app, the truck and zone each driver works, and
 * who is on the road right now.
 */
export default function Drivers({ generatedAt, drivers, trucks, zones }) {
    const loading = useLiveData();
    const { trucks: live } = useLive();
    const [editingDriver, setEditingDriver] = useState(null);
    const [viewingId, setViewingId] = useState(null);
    const [resettingDriver, setResettingDriver] = useState(null);
    const [query, setQuery] = useState('');
    const viewing = drivers.find((d) => d.id === viewingId) ?? null;
    const now = Math.max(new Date(generatedAt).getTime(), useNow());

    const onShift = drivers.filter((d) => d.shift);
    const collectedToday = drivers.reduce((sum, d) => sum + d.collectedToday, 0);
    const kilometres = onShift.reduce((sum, d) => sum + d.shift.distanceMetres, 0) / 1000;

    // Match name, email, phone, truck, zone and status, so "on shift" or a plate both work.
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = drivers.filter((driver) => {
        const text = [driver.name, driver.email, driver.phone, driver.truckName ?? 'no truck', driver.zoneName ?? 'every zone', driver.shift ? 'on shift' : 'off shift']
            .join(' ')
            .toLowerCase();

        return terms.every((term) => text.includes(term));
    });

    const [confirming, setConfirming] = useState(null);
    const [processing, setProcessing] = useState(false);

    /** Run the confirmed request, keeping the dialog open with a spinner until it finishes. */
    const visit = (method, url) => () =>
        router.visit(url, {
            method,
            preserveScroll: true,
            onStart: () => setProcessing(true),
            onFinish: () => {
                setProcessing(false);
                setConfirming(null);
            },
        });

    return (
        <>
            <Head title="Drivers" />

            <PageHeader title="Drivers" />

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

                <div className="flex flex-wrap items-center justify-end gap-2 sm:flex-nowrap">
                    <label className="relative block w-full sm:w-72">
                        <span className="sr-only">Search drivers</span>
                        <Icon name="search" className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted" />
                        <input
                            type="search"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search name, email, truck or zone"
                            className="h-9 w-full rounded-md border border-hairline bg-surface pr-3 pl-8.5 text-[13px] text-ink outline-none placeholder:text-muted focus:border-[var(--accent)]"
                        />
                    </label>
                    <Button icon="plus" onClick={() => setEditingDriver({})}>
                        Add driver
                    </Button>
                </div>

                <section aria-label="Drivers" className="overflow-hidden border-t border-table-head-border bg-surface">
                    {shown.length === 0 ? (
                        drivers.length === 0 ? (
                            <EmptyState plain icon="users" title="No drivers yet">
                                Add one, then give them their email and password for the driver app.
                            </EmptyState>
                        ) : (
                            <EmptyState plain variant="search" icon="users" title="No matching drivers">
                                No drivers match “{query}”. Try a name, email, truck or zone.
                            </EmptyState>
                        )
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[860px] text-left text-[13px]">
                                <thead className="border-b border-table-head-border bg-table-head-bg text-xs font-semibold tracking-[0.04em] text-table-head-ink uppercase">
                                    <tr>
                                        {['Driver', 'Truck', 'Zone', 'Status', 'Today', 'App'].map((label) => (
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
                                    {shown.map((driver) => {
                                        const position = driver.truckId ? live[driver.truckId] ?? trucks.find((t) => t.id === driver.truckId) : null;

                                        return (
                                            <tr key={driver.id} className="group h-10 transition-colors hover:bg-table-hover">
                                                <td className="py-2.5 pr-4 pl-4 sm:pl-5">
                                                    <p className="font-medium text-ink">{driver.name}</p>
                                                    <p className="mt-0.5 text-xs text-muted">{[driver.email, driver.phone].filter(Boolean).join(' · ')}</p>
                                                </td>
                                                <td className="px-4 py-2 text-ink">{driver.truckName ?? <span className="text-muted">No truck</span>}</td>
                                                <td className="px-4 py-2 text-ink-2">{driver.zoneName ?? 'Every zone'}</td>
                                                <td className="px-4 py-2">
                                                    <ShiftStatus driver={driver} position={position} now={now} />
                                                </td>
                                                <td className="px-4 py-2 text-ink tabular-nums">{driver.collectedToday} emptied</td>
                                                <td className="px-4 py-2 text-ink-2">{driver.devices ? `${driver.devices} device${driver.devices === 1 ? '' : 's'}` : 'Not signed in'}</td>
                                                <td className="px-4 py-2 sm:pr-5">
                                                    <div className="flex justify-end gap-1">
                                                        <IconButton icon="eye" label={`View ${driver.name}`} onClick={() => setViewingId(driver.id)} />
                                                        {driver.shift && (
                                                            <IconButton
                                                                icon="close"
                                                                label={`End ${driver.name}'s shift`}
                                                                onClick={() =>
                                                                    setConfirming({
                                                                        title: `End ${driver.name}'s shift?`,
                                                                        message: 'Their app stops tracking and the shift is closed.',
                                                                        label: 'End shift',
                                                                        onConfirm: visit('post', `/drivers/${driver.id}/end-shift`),
                                                                    })
                                                                }
                                                            />
                                                        )}
                                                        {driver.devices > 0 && (
                                                            <IconButton
                                                                icon="logout"
                                                                label={`Sign ${driver.name} out of the app`}
                                                                onClick={() =>
                                                                    setConfirming({
                                                                        title: `Sign ${driver.name} out?`,
                                                                        message: 'They are signed out of the driver app on every device and must sign in again.',
                                                                        label: 'Sign out',
                                                                        onConfirm: visit('post', `/drivers/${driver.id}/sign-out`),
                                                                    })
                                                                }
                                                            />
                                                        )}
                                                        <IconButton icon="edit" label={`Edit ${driver.name}`} onClick={() => setEditingDriver(driver)} />
                                                        <IconButton icon="lock" label={`Reset ${driver.name}'s password`} onClick={() => setResettingDriver(driver)} />
                                                        <IconButton
                                                            icon="trash"
                                                            danger
                                                            label={`Delete ${driver.name}`}
                                                            onClick={() =>
                                                                setConfirming({
                                                                    title: `Delete ${driver.name}?`,
                                                                    message: 'Their account is deleted and they can no longer sign in to the driver app. Their collection and shift history is kept.',
                                                                    label: 'Delete driver',
                                                                    onConfirm: visit('delete', `/drivers/${driver.id}`),
                                                                })
                                                            }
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
                </section>
            </div>

            <DriverDrawer
                driver={viewing}
                position={viewing?.truckId ? live[viewing.truckId] ?? trucks.find((t) => t.id === viewing.truckId) : null}
                now={now}
                onClose={() => setViewingId(null)}
                onEdit={setEditingDriver}
            />
            <ConfirmModal confirm={confirming} processing={processing} onClose={() => !processing && setConfirming(null)} />
            <ResetPasswordModal driver={resettingDriver} onClose={() => setResettingDriver(null)} />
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
